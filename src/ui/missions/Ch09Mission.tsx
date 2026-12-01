import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, GitBranch, RefreshCw, ShieldAlert, Zap } from 'lucide-react';
import { sound } from '../../engine/audio/synth';
import { Lang, t } from '../../engine/i18n/text';
import { TraceFrame } from '../../engine/vm';
import { CAMPAIGN_CHAPTERS } from '../../game/campaignData';
import {
  CH09_LOCKS,
  CH09_STARTER_CODE,
  Ch09BattleResult,
  Ch09TrialResult,
  evaluateSquadronBattle,
} from '../../game/chapters/ch09Squadron';
import { MISSION_BRIEFINGS } from '../../game/missionBriefings';
import { ChapterProgress, computeRank } from '../../game/store';
import { PhaseId } from '../../game/types';
import { BattleGoalCard } from '../BattleGoalCard';
import { BreachPanel } from '../BreachPanel';
import { CodeTerminal } from '../CodeTerminal';
import { CutInData } from '../CutInBanner';
import { MissionPopup } from '../MissionPopup';
import { CombatCue, MissionStageLayout, ReactiveFeedbackInfo } from '../MissionStageLayout';
import { SquadronCanvas } from '../stages/SquadronCanvas';

export interface Ch09MissionProps {
  lang: Lang;
  phase: PhaseId;
  onPhaseChange: (p: PhaseId) => void;
  progress: ChapterProgress;
  onUpdateProgress: (updater: (prev: ChapterProgress) => ChapterProgress) => void;
  onUnlockChip: (chipId: string) => void;
  onCutIn: (c: Omit<CutInData, 'id'>) => void;
  onBackToMap: () => void;
  skipBriefings?: boolean;
  onToggleSkipBriefings?: (next: boolean) => void;
  guideRequestSeq?: number;
  suppressAutoBriefing?: boolean;
  chaosSquadronTrigger?: { aName: string; aPower: number; bName: string; bPower: number; seq: number } | null;
}

type PopupKind = null | 'briefing' | 'recon-clear' | 'breach-clear' | 'boss-clear';

export const Ch09Mission: React.FC<Ch09MissionProps> = ({
  lang,
  phase,
  onPhaseChange,
  progress,
  onUpdateProgress,
  onUnlockChip,
  onCutIn,
  onBackToMap,
  skipBriefings = false,
  onToggleSkipBriefings,
  guideRequestSeq = 0,
  suppressAutoBriefing = false,
  chaosSquadronTrigger,
}) => {
  const meta = CAMPAIGN_CHAPTERS.find((c) => c.id === 9)!;
  const brief = MISSION_BRIEFINGS[9];

  // Phase 1: Recon
  const [aliased, setAliased] = useState(!progress.reconDone);
  const [aPower, setAPower] = useState(50);
  const [bPower, setBPower] = useState(progress.reconDone ? 70 : 50);
  const [reconStatus, setReconStatus] = useState<'idle' | 'ok' | 'error'>(progress.reconDone ? 'ok' : 'idle');
  const [pulseKey, setPulseKey] = useState(0);

  // Phase 2: Breach locks
  const [solvedLocks, setSolvedLocks] = useState<boolean[]>(
    progress.breachCleared ? [true, true, true] : [false, false, false],
  );

  // Phase 3: Battle
  const code = progress.codeDrafts.squadron ?? CH09_STARTER_CODE;
  const [battleResult, setBattleResult] = useState<Ch09BattleResult | null>(null);
  const [inspectedTrial, setInspectedTrial] = useState<Ch09TrialResult | null>(null);
  const [chaosNote, setChaosNote] = useState<string | null>(null);

  const [traceFrames, setTraceFrames] = useState<TraceFrame[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [autoPlaySeq, setAutoPlaySeq] = useState(0);
  const [feedbackBar, setFeedbackBar] = useState<ReactiveFeedbackInfo | null>(null);
  const [bossHp, setBossHp] = useState(() => (progress.rank ? 0 : 100));
  const [comboCount, setComboCount] = useState(0);
  const [combatCue, setCombatCue] = useState<CombatCue | null>(null);
  const timersRef = useRef<number[]>([]);

  const fireCue = (kind: CombatCue['kind'], label: string) => {
    setCombatCue((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind, label }));
  };

  const clearWaveTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => () => clearWaveTimers(), []);

  // Guided Popups
  const [popup, setPopup] = useState<PopupKind>(() =>
    phase !== 'debrief' && !skipBriefings && !suppressAutoBriefing ? 'briefing' : null,
  );
  const prevPhaseRef = useRef<PhaseId>(phase);
  const lastGuideSeqRef = useRef(guideRequestSeq);
  const suppressNextBriefRef = useRef(false);

  useEffect(() => {
    if (prevPhaseRef.current === phase) return;
    prevPhaseRef.current = phase;
    setFeedbackBar(null);
    if (suppressNextBriefRef.current) {
      suppressNextBriefRef.current = false;
      setPopup(null);
      return;
    }
    if (phase !== 'debrief' && !skipBriefings && !suppressAutoBriefing) {
      setPopup('briefing');
    } else {
      setPopup(null);
    }
  }, [phase, skipBriefings, suppressAutoBriefing]);

  useEffect(() => {
    if (guideRequestSeq !== lastGuideSeqRef.current) {
      lastGuideSeqRef.current = guideRequestSeq;
      if (phase !== 'debrief') setPopup('briefing');
    }
  }, [guideRequestSeq, phase]);

  useEffect(() => {
    if (!chaosSquadronTrigger) return;
    suppressNextBriefRef.current = true;
    setPopup(null);
    onPhaseChange('battle');
    const res = evaluateSquadronBattle(code, {
      aName: chaosSquadronTrigger.aName,
      aPower: chaosSquadronTrigger.aPower,
      bName: chaosSquadronTrigger.bName,
      bPower: chaosSquadronTrigger.bPower,
    });
    const tr = res.trials[0];
    setBattleResult(res);
    setInspectedTrial(tr ?? null);
    if (tr) {
      setTraceFrames(tr.run.frames);
      setStepIdx(0);
      setAutoPlaySeq((s) => s + 1);
    }
    setPulseKey((k) => k + 1);
    if (tr?.passed) {
      sound.shieldBreak();
      fireCue('shield', `${tr.spec.expected} VERIFIED ✓`);
      setChaosNote(`GM Chaos ${chaosSquadronTrigger.aName} vs ${chaosSquadronTrigger.bName} PASSED`);
      setFeedbackBar(null);
      onCutIn({ tag: 'GM CHAOS', title: 'SQUADRON LINK HELD!', tone: 'lime' });
    } else {
      sound.hitError();
      fireCue('overload', 'SQUAD MISMATCH!');
      setChaosNote(`GM Chaos ${chaosSquadronTrigger.aName} vs ${chaosSquadronTrigger.bName} failed!`);
      setFeedbackBar({
        mood: 'danger',
        text: lang === 'zh-Hant'
          ? `干擾對決 ${chaosSquadronTrigger.aName} vs ${chaosSquadronTrigger.bName} 失敗！確認未修改戰力且正確處理平手。`
          : `Chaos match ${chaosSquadronTrigger.aName} vs ${chaosSquadronTrigger.bName} failed! Check ties & immutability.`,
      });
      onCutIn({ tag: 'GM CHAOS', title: 'MIRROR TRAP!', tone: 'danger' });
    }
  }, [chaosSquadronTrigger]);

  const handleToggleAlias = () => {
    sound.click();
    const nextAliased = !aliased;
    setAliased(nextAliased);
    setAPower(50);
    setBPower(50);
    setReconStatus('idle');
    setFeedbackBar(null);
    setPulseKey((k) => k + 1);
    if (nextAliased) {
      fireCue('overload', 'ALIASED (b = a)');
    } else {
      fireCue('shield', 'NEW INSTANCE READY');
    }
  };

  const handleRunBoostRecon = () => {
    setPulseKey((k) => k + 1);
    if (aliased) {
      sound.hitError();
      setAPower(70);
      setBPower(70);
      setReconStatus('error');
      fireCue('overload', 'ALIAS TRAP! A=70');
      setFeedbackBar({
        mood: 'danger',
        text: lang === 'zh-Hant'
          ? '抓到了！因為 Squad b = a; 兩支參照指到同一台機甲，改 b 就連帶把 a 也加到 70！請點擊切換成 new Squad("B", 50)。'
          : 'Alias trap! Squad b = a; pointed both handles at the same object so b.boost(20) mutated a too!',
      });
      return;
    }

    sound.breachSuccess();
    setAPower(50);
    setBPower(70);
    setReconStatus('ok');
    fireCue('shield', 'ISOLATED! A=50 B=70');
    setFeedbackBar({
      mood: 'success',
      text: lang === 'zh-Hant'
        ? '分離成功！用 new 建立兩台獨立物件後，b.boost(20) 只影響 B，A 維持 50。'
        : 'Isolated! With new Squad("B", 50), b.boost(20) updates B (70) while A stays at 50.',
    });
    onUpdateProgress((p) => ({
      ...p,
      reconDone: true,
      completedPhases: p.completedPhases.includes('recon') ? p.completedPhases : [...p.completedPhases, 'recon'],
    }));
    setPopup('recon-clear');
  };

  const handleDeploySquadron = () => {
    clearWaveTimers();
    setChaosNote(null);
    sound.deploy();
    const res = evaluateSquadronBattle(code);
    const focus = res.failedTrial ?? res.trials[res.trials.length - 1];
    setBattleResult(res);
    setInspectedTrial(focus ?? null);
    setPulseKey((k) => k + 1);
    if (focus) {
      setTraceFrames(focus.run.frames);
      setStepIdx(0);
      setAutoPlaySeq((s) => s + 1);
    }

    if (!res.passed) {
      sound.hitError();
      setComboCount(0);
      setBossHp(Math.max(25, 100 - res.wavesCleared * 33));
      fireCue('overload', focus && !focus.unchanged ? 'MUTATION DETECTED!' : 'COMPARE FAIL!');
      onUpdateProgress((p) => ({ ...p, battleMistakes: p.battleMistakes + 1 }));
      onCutIn({
        tag: `WAVE ${res.wavesCleared + 1} FAIL`,
        title: focus?.run.error
          ? 'RUNTIME FAULT'
          : focus && !focus.unchanged
            ? 'DO NOT MUTATE SQUADS'
            : `EXPECTED ${focus?.spec.expected}`,
        tone: 'danger',
      });
      setFeedbackBar({
        mood: 'danger',
        text: focus?.run.error
          ? `Line ${focus.run.error.line}: ${focus.run.error.message}`
          : focus && !focus.unchanged
            ? lang === 'zh-Hant'
              ? '純查詢不可呼叫 boost() 改動傳入物件的戰力！'
              : 'Do not mutate a or b with boost() inside stronger()!'
            : lang === 'zh-Hant'
              ? `${focus?.spec.aName}(${focus?.spec.aPower}) vs ${focus?.spec.bName}(${focus?.spec.bPower}) 應回傳 "${focus?.spec.expected}"，實際為 "${focus?.actual}"。`
              : `${focus?.spec.aName}(${focus?.spec.aPower}) vs ${focus?.spec.bName}(${focus?.spec.bPower}) expected "${focus?.spec.expected}", got "${focus?.actual}".`,
      });
      return;
    }

    setFeedbackBar(null);
    const rank = computeRank(progress.breachMistakes, progress.battleMistakes);
    const waveCount = res.totalWaves;
    for (let w = 0; w < waveCount; w++) {
      const tid = window.setTimeout(() => {
        sound.shieldBreak();
        const remaining = Math.round(((waveCount - (w + 1)) / waveCount) * 100);
        setBossHp(remaining);
        setComboCount(w + 1);
        fireCue(w + 1 === waveCount ? 'victory' : 'hit', w + 1 === waveCount ? 'ACT III CLEAR!' : `LINK WAVE ${w + 1}!`);
        if (w + 1 === waveCount) {
          sound.missionClear();
          onUnlockChip(meta.chipId);
          onCutIn({ tag: 'ACT III COMPLETE', title: `MIRROR SPECTER DEFEATED // ${rank}-RANK`, tone: 'lime' });
          onUpdateProgress((p) => ({
            ...p,
            rank,
            completedPhases: p.completedPhases.includes('battle') ? p.completedPhases : [...p.completedPhases, 'battle'],
          }));
          setPopup('boss-clear');
        }
      }, w * 200);
      timersRef.current.push(tid);
    }
  };

  const currentFrame = traceFrames[stepIdx] ?? null;
  const battleComplete = Boolean(progress.rank || progress.completedPhases.includes('battle'));
  const stdoutShown = useMemo(
    () => (currentFrame ? currentFrame.stdout : inspectedTrial?.run.stdout ?? ''),
    [currentFrame, inspectedTrial],
  );

  const brokenShields = battleResult
    ? battleResult.totalWaves === 1
      ? progress.rank ? 3 : 0
      : battleResult.wavesCleared
    : progress.rank ? 3 : 0;

  const stepBanner = useMemo(() => {
    const openGuide = () => setPopup('briefing');
    if (phase === 'recon') {
      return {
        stepTag: 'STEP 1 / 1',
        instruction: lang === 'zh-Hant' ? '先觀察 b = a 別名現象，再切換成 new Squad("B", 50) 驗證獨立物件' : 'Observe b = a aliasing, then switch to new Squad("B", 50)',
        onOpenGuide: openGuide,
      };
    }
    if (phase === 'breach') {
      return {
        stepTag: 'PHASE 2 · BREACH',
        instruction: lang === 'zh-Hant' ? '破解物件參照、static 與純查詢的三道鎖' : 'Crack 3 locks on aliasing, static methods & pure queries',
        onOpenGuide: openGuide,
      };
    }
    if (phase === 'battle') {
      return {
        stepTag: 'BOSS BATTLE',
        instruction: lang === 'zh-Hant' ? '實作 static stronger(a, b) 比戰力（平手回傳 "TIE"）' : 'Implement stronger(Squad a, Squad b) returning name or "TIE"',
        onOpenGuide: openGuide,
      };
    }
    return undefined;
  }, [phase, lang]);

  const currentBrief =
    phase === 'breach' ? brief.breach : phase === 'battle' ? brief.battle : brief.recon;

  const popupConfig = (() => {
    if (popup === 'briefing') {
      return {
        open: true,
        variant: 'briefing' as const,
        badge:
          phase === 'breach'
            ? lang === 'zh-Hant' ? '階段 2 · 邏輯鎖' : 'PHASE 2 · BREACH'
            : phase === 'battle'
              ? lang === 'zh-Hant' ? '階段 3 · 實戰對決' : 'PHASE 3 · BOSS'
              : lang === 'zh-Hant' ? '階段 1 · 現場偵查' : 'PHASE 1 · RECON',
        title: t(currentBrief.title, lang),
        steps: currentBrief.steps.map((s) => t(s, lang)),
        primaryLabel: lang === 'zh-Hant' ? '知道了，開始！' : 'GOT IT · START',
        onPrimary: () => setPopup(null),
      };
    }
    if (popup === 'recon-clear') {
      return {
        open: true,
        variant: 'clear' as const,
        badge: lang === 'zh-Hant' ? '偵查成功' : 'PHASE 1 CLEARED',
        title: t(brief.recon.clearTitle, lang),
        subtitle: t(brief.recon.takeaway, lang),
        primaryLabel: lang === 'zh-Hant' ? '前往 Phase 2：邏輯鎖' : 'NEXT: BREACH',
        secondaryLabel: lang === 'zh-Hant' ? '留在此頁' : 'Stay here',
        onPrimary: () => {
          setPopup(null);
          setTraceFrames([]);
          onPhaseChange('breach');
        },
        onSecondary: () => setPopup(null),
      };
    }
    if (popup === 'breach-clear') {
      return {
        open: true,
        variant: 'clear' as const,
        badge: lang === 'zh-Hant' ? '參照鎖破解' : 'PHASE 2 CLEARED',
        title: t(brief.breach.clearTitle, lang),
        subtitle: t(brief.breach.takeaway, lang),
        primaryLabel: lang === 'zh-Hant' ? '迎戰關卡 Boss' : 'START BOSS BATTLE',
        secondaryLabel: lang === 'zh-Hant' ? '留在此頁' : 'Stay here',
        onPrimary: () => {
          setPopup(null);
          setTraceFrames([]);
          setBattleResult(null);
          onPhaseChange('battle');
        },
        onSecondary: () => setPopup(null),
      };
    }
    if (popup === 'boss-clear') {
      return {
        open: true,
        variant: 'clear' as const,
        badge: `${meta.chipName} · RANK ${progress.rank ?? 'S'}`,
        rank: progress.rank ?? 'S',
        title: t(brief.battle.clearTitle, lang),
        subtitle: t(brief.battle.takeaway, lang),
        primaryLabel: lang === 'zh-Hant' ? '查看最終通關結果' : 'VIEW FINAL RESULT',
        secondaryLabel: lang === 'zh-Hant' ? '留在戰場' : 'Stay here',
        onPrimary: () => {
          setPopup(null);
          onPhaseChange('debrief');
        },
        onSecondary: () => setPopup(null),
      };
    }
    return null;
  })();

  return (
    <MissionStageLayout
      stage={
        <SquadronCanvas
          mode={phase === 'recon' ? 'recon' : 'battle'}
          aliased={phase === 'recon' ? aliased : false}
          aName={phase === 'recon' ? 'A' : inspectedTrial?.spec.aName ?? 'Alpha'}
          aPower={phase === 'recon' ? aPower : inspectedTrial?.spec.aPower ?? 80}
          bName={phase === 'recon' ? (aliased ? 'A' : 'B') : inspectedTrial?.spec.bName ?? 'Beta'}
          bPower={phase === 'recon' ? bPower : inspectedTrial?.spec.bPower ?? 65}
          winnerLabel={
            phase === 'battle' && inspectedTrial
              ? `${inspectedTrial.passed ? '✓' : '✕'} ${inspectedTrial.actual}`
              : undefined
          }
          activeFrame={currentFrame}
          status={phase === 'recon' ? reconStatus : battleResult ? (battleResult.passed ? 'ok' : 'error') : 'idle'}
          pulseKey={pulseKey}
        />
      }
      bossHud={
        phase === 'battle'
          ? { name: t(meta.bossName, lang), shields: 3, broken: brokenShields, hp: bossHp, combo: comboCount }
          : undefined
      }
      combatCue={combatCue}
      feedbackBar={feedbackBar}
      stepBanner={stepBanner}
      traceFrames={traceFrames}
      stepIdx={stepIdx}
      onStepChange={setStepIdx}
      autoPlaySeq={autoPlaySeq}
      stdout={stdoutShown}
      lang={lang}
      defaultTraceCollapsed={phase === 'battle'}
    >
      {phase === 'recon' && (
        <div className="deck-stack">
          <div className="ch05-circuit-card" aria-label="Interactive object reference linker">
            <div className="ch05-circuit-head">
              <span className="mono">SQUAD_LINK.java</span>
              <span className={`ch05-status-chip ${aliased ? 'broken' : 'fixed'}`}>
                {aliased
                  ? lang === 'zh-Hant' ? '✕ 共用指標 ALIASED' : '✕ ALIASED (SAME OBJ)'
                  : lang === 'zh-Hant' ? '✓ 雙機獨立物件' : '✓ 2 DISTINCT OBJECTS'}
              </span>
            </div>

            <div className="ch05-code-lines mono">
              <div className="ch05-code-row">
                <span className="ch05-ln">1</span>
                <code>Squad a = new Squad(&quot;A&quot;, 50);</code>
              </div>
              <button
                type="button"
                className={`ch05-toggle-line ${aliased ? 'broken' : 'fixed'}`}
                onClick={handleToggleAlias}
              >
                <span className="ch05-ln">2</span>
                <code>{aliased ? 'Squad b = a;' : 'Squad b = new Squad("B", 50);'}</code>
                <span className="ch05-toggle-pill">
                  {aliased
                    ? lang === 'zh-Hant' ? '點此獨立 → new Squad' : 'TAP → new Squad'
                    : lang === 'zh-Hant' ? '✓ 已建新物件' : '✓ NEW INSTANCE'}
                </span>
              </button>
              <div className="ch05-code-row">
                <span className="ch05-ln">3</span>
                <code>b.boost(20);</code>
              </div>
            </div>
          </div>

          <div className="ch05-meter-row">
            <div className="ch05-stat-pill">
              <span>a.getPower()</span>
              <strong className="mono">{aPower}</strong>
            </div>
            <div className="ch05-stat-pill">
              <span>b.getPower()</span>
              <strong className="mono">{bPower}</strong>
            </div>
            <button
              type="button"
              className="ch05-reset-chip"
              onClick={() => {
                sound.click();
                setAliased(true);
                setAPower(50);
                setBPower(50);
                setReconStatus('idle');
                setFeedbackBar(null);
              }}
              aria-label="Reset recon"
            >
              <RefreshCw size={12} />
              <span>{lang === 'zh-Hant' ? '重來' : 'Reset'}</span>
            </button>
          </div>

          {aliased ? (
            <div className="ch05-cta-pair">
              <button type="button" className="tac-btn primary deck-primary-cta" onClick={handleToggleAlias}>
                <GitBranch size={15} />
                <span>{lang === 'zh-Hant' ? '改寫成 new Squad("B", 50)' : 'Switch → new Squad("B", 50)'}</span>
              </button>
              <button type="button" className="tac-btn crimson" onClick={handleRunBoostRecon}>
                <AlertTriangle size={14} />
                <span>{lang === 'zh-Hant' ? '實測 b.boost(20) 陷阱' : 'Run b.boost(20) Trap'}</span>
              </button>
            </div>
          ) : (
            <button type="button" className="tac-btn lime deck-primary-cta" onClick={handleRunBoostRecon}>
              <Check size={15} />
              <span>{lang === 'zh-Hant' ? '執行 b.boost(20) 驗證獨立物件' : 'Run b.boost(20) & Verify'}</span>
            </button>
          )}

          {progress.reconDone && (
            <button
              type="button"
              className="quiet-proceed-link"
              onClick={() => {
                sound.click();
                setTraceFrames([]);
                onPhaseChange('breach');
              }}
            >
              <span>{lang === 'zh-Hant' ? '前往 Phase 2：邏輯鎖' : 'Proceed to Phase 2: Breach'}</span>
              <ArrowRight size={14} />
            </button>
          )}
        </div>
      )}

      {phase === 'breach' && (
        <BreachPanel
          locks={CH09_LOCKS}
          solvedLocks={solvedLocks}
          lang={lang}
          onMistake={() => {
            fireCue('overload', 'WRONG LOCK!');
            onUpdateProgress((p) => ({ ...p, breachMistakes: p.breachMistakes + 1 }));
            setFeedbackBar({
              mood: 'danger',
              text: lang === 'zh-Hant'
                ? '回想：b = a 只是複製參照、static 用類別名呼叫、查詢不可呼叫 boost()！'
                : 'Think: b = a copies reference, static uses class name, queries never call boost()!',
            });
          }}
          onTraceLoaded={(frames) => {
            setFeedbackBar(null);
            setTraceFrames(frames);
            setStepIdx(0);
            setAutoPlaySeq((s) => s + 1);
          }}
          onSolvedLock={(idx, all) => {
            const next = [...solvedLocks];
            next[idx] = true;
            setSolvedLocks(next);
            if (all) {
              onCutIn({ tag: 'ACT III // LINK', title: 'REFERENCE LOCKS CLEARED', tone: 'lime' });
              onUpdateProgress((p) => ({
                ...p,
                breachCleared: true,
                completedPhases: p.completedPhases.includes('breach') ? p.completedPhases : [...p.completedPhases, 'breach'],
              }));
              setPopup('breach-clear');
            }
          }}
          onProceedToBattle={() => {
            setTraceFrames([]);
            setBattleResult(null);
            onPhaseChange('battle');
          }}
        />
      )}

      {phase === 'battle' && (
        <div className="deck-stack">
          <BattleGoalCard
            lang={lang}
            title={{
              en: 'GOAL: RETURN STRONGER SQUAD NAME OR "TIE" WITHOUT MUTATING',
              zh: '過關規則圖解：回傳較高戰力小隊名稱，平手回傳 "TIE"（不可修改原物件）',
            }}
            examples={[
              { call: 'stronger(Alpha:80, Beta:65)', chain: '80 > 65 → a.getName()', answer: '"Alpha"' },
              { call: 'stronger(UnitA:50, UnitB:50)', chain: '50 == 50 → tie', answer: '"TIE"' },
            ]}
            hintCode={`if (a.getPower() > b.getPower()) return a.getName();\nif (b.getPower() > a.getPower()) return b.getName();\nreturn "TIE";`}
          />

          <CodeTerminal
            value={code}
            starterCode={CH09_STARTER_CODE}
            activeLine={currentFrame?.line ?? null}
            lang={lang}
            onChange={(next) => onUpdateProgress((p) => ({ ...p, codeDrafts: { ...p.codeDrafts, squadron: next } }))}
          />

          <div className="deck-actions">
            <button type="button" className="tac-btn primary deck-primary-cta" onClick={handleDeploySquadron}>
              <Zap size={15} />
              <span>{lang === 'zh-Hant' ? '發射程式攻擊 BOSS' : 'FIRE CODE AT BOSS'}</span>
            </button>
            {battleComplete && (
              <button type="button" className="tac-btn lime deck-primary-cta" onClick={() => { sound.click(); onPhaseChange('debrief'); }}>
                <span>{lang === 'zh-Hant' ? '查看破關結算' : 'OPEN DEBRIEF'}</span>
                <ArrowRight size={15} />
              </button>
            )}
          </div>

          {chaosNote && (
            <div className="deck-feedback warn">
              <AlertTriangle size={13} /> <span>{chaosNote}</span>
            </div>
          )}

          {battleResult && (
            <div className="wave-results">
              {battleResult.failedTrial?.run.error && (
                <div className="wave-err-line mono" style={{ marginBottom: 6 }}>
                  <ShieldAlert size={12} />
                  <span>Line {battleResult.failedTrial.run.error.line}: {battleResult.failedTrial.run.error.message}</span>
                </div>
              )}
              <div className="wave-pills">
                {battleResult.trials.map((tr) => {
                  const isSel = inspectedTrial?.spec.id === tr.spec.id;
                  return (
                    <button
                      key={tr.spec.id}
                      type="button"
                      className={`wave-pill mono ${tr.passed ? 'pass' : 'fail'} ${isSel ? 'selected' : ''}`}
                      onClick={() => {
                        sound.click();
                        setInspectedTrial(tr);
                        setTraceFrames(tr.run.frames);
                        setStepIdx(0);
                        setAutoPlaySeq((s) => s + 1);
                      }}
                    >
                      <span>W{tr.waveIndex + 1} · {tr.spec.aName}:{tr.spec.aPower} vs {tr.spec.bName}:{tr.spec.bPower}</span>
                      <span>{tr.passed ? '✓ PASS' : '✕ FAIL'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {phase === 'debrief' && (
        <div className="debrief-card">
          <div className="debrief-rank-row">
            <div className="debrief-rank">{progress.rank ?? 'S'}</div>
            <div>
              <div className="debrief-chip mono">{meta.chipName} SYNCED</div>
              <h2 className="deck-heading" style={{ marginTop: 4 }}>
                {lang === 'zh-Hant' ? '雙機聯防中繼全面連線' : 'Squadron Link Synchronized'}
              </h2>
            </div>
          </div>

          <p className="deck-copy">
            {lang === 'zh-Hant'
              ? '恭喜完成 Act III（Ch.08–09）物件導向與參照單元！全 9 個戰區現已穩定上線！'
              : 'Act III Class Creation (Ch.08–09) complete! All 9 sectors across Aether-9 are now synced.'}
          </p>

          <div className="deck-actions">
            <button type="button" className="tac-btn primary deck-primary-cta" onClick={() => { sound.click(); onBackToMap(); }}>
              <span>{lang === 'zh-Hant' ? '返回 Aether-9 地圖' : 'RETURN TO MAP'}</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {popupConfig && (
        <MissionPopup
          {...popupConfig}
          lang={lang}
          skipBriefings={skipBriefings}
          onToggleSkipBriefings={onToggleSkipBriefings}
        />
      )}
    </MissionStageLayout>
  );
};
