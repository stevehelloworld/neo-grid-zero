import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, Lock, RefreshCw, ShieldAlert, Unlock, Zap } from 'lucide-react';
import { sound } from '../../engine/audio/synth';
import { Lang, t } from '../../engine/i18n/text';
import { TraceFrame } from '../../engine/vm';
import { CAMPAIGN_CHAPTERS } from '../../game/campaignData';
import {
  CH08_LOCKS,
  CH08_STARTER_CODE,
  Ch08BattleResult,
  Ch08TrialResult,
  evaluateVaultBattle,
} from '../../game/chapters/ch08Vault';
import { MISSION_BRIEFINGS } from '../../game/missionBriefings';
import { ChapterProgress, computeRank } from '../../game/store';
import { PhaseId } from '../../game/types';
import { BattleGoalCard } from '../BattleGoalCard';
import { BreachPanel } from '../BreachPanel';
import { CodeTerminal } from '../CodeTerminal';
import { CutInData } from '../CutInBanner';
import { MissionPopup } from '../MissionPopup';
import { CombatCue, MissionStageLayout, ReactiveFeedbackInfo } from '../MissionStageLayout';
import { VaultFoundryCanvas } from '../stages/VaultFoundryCanvas';

export interface Ch08MissionProps {
  lang: Lang;
  phase: PhaseId;
  onPhaseChange: (p: PhaseId) => void;
  progress: ChapterProgress;
  onUpdateProgress: (updater: (prev: ChapterProgress) => ChapterProgress) => void;
  onUnlockChip: (chipId: string) => void;
  onCutIn: (c: Omit<CutInData, 'id'>) => void;
  onBackToMap: () => void;
  onOpenChapter?: (chapterId: number) => void;
  skipBriefings?: boolean;
  onToggleSkipBriefings?: (next: boolean) => void;
  guideRequestSeq?: number;
  suppressAutoBriefing?: boolean;
  chaosVaultTrigger?: { id: string; startEnergy: number; drainAmount: number; seq: number } | null;
}

type PopupKind = null | 'briefing' | 'recon-clear' | 'breach-clear' | 'boss-clear';

export const Ch08Mission: React.FC<Ch08MissionProps> = ({
  lang,
  phase,
  onPhaseChange,
  progress,
  onUpdateProgress,
  onUnlockChip,
  onCutIn,
  onBackToMap,
  onOpenChapter,
  skipBriefings = false,
  onToggleSkipBriefings,
  guideRequestSeq = 0,
  suppressAutoBriefing = false,
  chaosVaultTrigger,
}) => {
  const meta = CAMPAIGN_CHAPTERS.find((c) => c.id === 8)!;
  const brief = MISSION_BRIEFINGS[8];

  // Phase 1: Recon
  const [isPrivate, setIsPrivate] = useState(progress.reconDone);
  const [reconEnergy, setReconEnergy] = useState(progress.reconDone ? 60 : 100);
  const [hackAttempted, setHackAttempted] = useState(false);
  const [reconStatus, setReconStatus] = useState<'idle' | 'ok' | 'error'>(progress.reconDone ? 'ok' : 'idle');
  const [pulseKey, setPulseKey] = useState(0);

  // Phase 2: Breach locks
  const [solvedLocks, setSolvedLocks] = useState<boolean[]>(
    progress.breachCleared ? [true, true, true] : [false, false, false],
  );

  // Phase 3: Battle
  const code = progress.codeDrafts.vault ?? CH08_STARTER_CODE;
  const [battleResult, setBattleResult] = useState<Ch08BattleResult | null>(null);
  const [inspectedTrial, setInspectedTrial] = useState<Ch08TrialResult | null>(null);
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
    if (!chaosVaultTrigger) return;
    suppressNextBriefRef.current = true;
    setPopup(null);
    onPhaseChange('battle');
    const res = evaluateVaultBattle(code, {
      id: chaosVaultTrigger.id,
      startEnergy: chaosVaultTrigger.startEnergy,
      drainAmount: chaosVaultTrigger.drainAmount,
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
      fireCue('shield', `${chaosVaultTrigger.id} VAULT SECURE ✓`);
      setChaosNote(`GM Chaos ${chaosVaultTrigger.id}(${chaosVaultTrigger.startEnergy}) PASSED`);
      setFeedbackBar(null);
      onCutIn({ tag: 'GM CHAOS', title: 'VAULT INVARIANT HELD!', tone: 'lime' });
    } else {
      sound.hitError();
      fireCue('overload', 'VAULT BREACHED!');
      setChaosNote(`GM Chaos ${chaosVaultTrigger.id}(${chaosVaultTrigger.startEnergy}) failed! Check private fields & bounds.`);
      setFeedbackBar({
        mood: 'danger',
        text: lang === 'zh-Hant'
          ? `干擾機甲 ${chaosVaultTrigger.id} 驗證失敗！檢查欄位是否皆為 private、負電量是否歸零。`
          : `Chaos Vault ${chaosVaultTrigger.id} failed! Ensure private fields and clamped energy.`,
      });
      onCutIn({ tag: 'GM CHAOS', title: 'ENCAPSULATION LEAK!', tone: 'danger' });
    }
  }, [chaosVaultTrigger]);

  const handleTogglePrivacy = () => {
    sound.click();
    const next = !isPrivate;
    setIsPrivate(next);
    setReconEnergy(100);
    setHackAttempted(false);
    setReconStatus('idle');
    setFeedbackBar(null);
    setPulseKey((k) => k + 1);
    if (next) {
      fireCue('shield', 'PRIVATE GUARD ON');
    } else {
      fireCue('overload', 'EXPOSED PUBLIC!');
    }
  };

  const handleTestHack = () => {
    setPulseKey((k) => k + 1);
    if (!isPrivate) {
      sound.hitError();
      setHackAttempted(true);
      setReconEnergy(-999);
      setReconStatus('error');
      fireCue('overload', 'LEAKED -999!');
      setFeedbackBar({
        mood: 'danger',
        text: lang === 'zh-Hant'
          ? '警報！energy 是 public，外部直接寫入 u.energy = -999 繞過檢查，金庫能量變成負數！'
          : 'Alert! public energy let external code write u.energy = -999 directly!',
      });
    } else {
      sound.shieldBreak();
      setHackAttempted(false);
      fireCue('shield', 'ACCESS DENIED');
      setFeedbackBar({
        mood: 'success',
        text: lang === 'zh-Hant'
          ? '編譯攔截成功！private 阻止了 u.energy = -999，現在按下「測試 u.drain(40)」完成驗證！'
          : 'Blocked by private! External u.energy = -999 fails to compile. Now test u.drain(40)!',
      });
    }
  };

  const handleTestDrain = () => {
    if (!isPrivate) return;
    sound.breachSuccess();
    setHackAttempted(false);
    setReconEnergy(60);
    setReconStatus('ok');
    setPulseKey((k) => k + 1);
    fireCue('shield', 'DRAIN 40 → 60');
    setFeedbackBar({
      mood: 'success',
      text: lang === 'zh-Hant'
        ? '安全扣款成功！只能透過 u.drain(40) 合法調整電量（100 → 60）。'
        : 'Safe drain verified! Only valid method calls like u.drain(40) can update energy (100 → 60).',
    });
    onUpdateProgress((p) => ({
      ...p,
      reconDone: true,
      completedPhases: p.completedPhases.includes('recon') ? p.completedPhases : [...p.completedPhases, 'recon'],
    }));
    setPopup('recon-clear');
  };

  const handleDeployVault = () => {
    clearWaveTimers();
    setChaosNote(null);
    sound.deploy();
    const res = evaluateVaultBattle(code);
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
      fireCue('overload', focus && !focus.privateOk ? 'MISSING PRIVATE!' : 'VAULT BREACH FAIL!');
      onUpdateProgress((p) => ({ ...p, battleMistakes: p.battleMistakes + 1 }));
      onCutIn({
        tag: `WAVE ${res.wavesCleared + 1} FAIL`,
        title: focus?.run.error
          ? 'RUNTIME FAULT'
          : focus && !focus.privateOk
            ? 'FIELDS MUST BE PRIVATE'
            : `EXPECTED ${focus?.expected}`,
        tone: 'danger',
      });
      setFeedbackBar({
        mood: 'danger',
        text: focus?.run.error
          ? `Line ${focus.run.error.line}: ${focus.run.error.message}`
          : focus && !focus.privateOk
            ? lang === 'zh-Hant'
              ? '請將 id 與 energy 兩個欄位都宣告為 private！'
              : 'Both id and energy fields must be declared private!'
            : lang === 'zh-Hant'
              ? `期望輸出 ${focus?.expected}，實際得到 ${focus?.actual}。檢查建構子負值歸零與 drain 邊界條件！`
              : `Expected ${focus?.expected}, got ${focus?.actual}. Check startEnergy < 0 clamping and drain bounds!`,
      });
      return;
    }

    setFeedbackBar(null);
    const rank = computeRank(progress.breachMistakes, progress.battleMistakes);
    res.trials.forEach((_, idx) => {
      const tid = window.setTimeout(() => {
        sound.shieldBreak();
        const remaining = Math.round(((res.trials.length - (idx + 1)) / res.trials.length) * 100);
        setBossHp(remaining);
        setComboCount(idx + 1);
        fireCue(idx + 1 === res.trials.length ? 'victory' : 'hit', idx + 1 === res.trials.length ? 'CHASSIS SEALED!' : `HIT x${idx + 1}!`);
        if (idx + 1 === res.trials.length) {
          sound.missionClear();
          onUnlockChip(meta.chipId);
          onCutIn({ tag: 'ACT III // SEC-08', title: `LEAKED CHASSIS SEALED // ${rank}-RANK`, tone: 'lime' });
          onUpdateProgress((p) => ({
            ...p,
            rank,
            completedPhases: p.completedPhases.includes('battle') ? p.completedPhases : [...p.completedPhases, 'battle'],
          }));
          setPopup('boss-clear');
        }
      }, idx * 180);
      timersRef.current.push(tid);
    });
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
        instruction: lang === 'zh-Hant' ? '切換 private 阻擋入侵，並用 drain(40) 合法扣款' : 'Switch to private to block hacks & verify drain(40)',
        onOpenGuide: openGuide,
      };
    }
    if (phase === 'breach') {
      return {
        stepTag: 'PHASE 2 · BREACH',
        instruction: lang === 'zh-Hant' ? '掌握 private、this 與建構子規則並破解三道鎖' : 'Master private, this & constructors to crack 3 locks',
        onOpenGuide: openGuide,
      };
    }
    if (phase === 'battle') {
      return {
        stepTag: 'BOSS BATTLE',
        instruction: lang === 'zh-Hant' ? '實作 VaultUnit 建構子歸零防護與 drain(amount) 驗證' : 'Implement VaultUnit(id, startEnergy) clamping & drain(amount)',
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
        badge: lang === 'zh-Hant' ? '金庫鎖破解' : 'PHASE 2 CLEARED',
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
        primaryLabel: lang === 'zh-Hant' ? '領取晶片獎勵' : 'CLAIM CHIP REWARD',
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

  const canvasUnitId = phase === 'recon' ? 'V0' : inspectedTrial?.unitId ?? 'V1';
  const canvasEnergy = phase === 'recon' ? reconEnergy : inspectedTrial?.finalEnergy ?? 100;
  const canvasPrivate = phase === 'recon' ? isPrivate : inspectedTrial ? inspectedTrial.privateOk : true;

  return (
    <MissionStageLayout
      stage={
        <VaultFoundryCanvas
          mode={phase === 'recon' ? 'recon' : 'battle'}
          unitId={canvasUnitId}
          energyValue={canvasEnergy}
          isPrivate={canvasPrivate}
          hackAttempted={phase === 'recon' ? hackAttempted : false}
          activeFrame={currentFrame}
          bossShields={3}
          brokenShields={brokenShields}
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
          <div className="ch05-circuit-card" aria-label="Interactive encapsulation vault">
            <div className="ch05-circuit-head">
              <span className="mono">VAULT_UNIT.java</span>
              <span className={`ch05-status-chip ${isPrivate ? 'fixed' : 'broken'}`}>
                {isPrivate
                  ? lang === 'zh-Hant' ? '✓ 已封裝 private' : '✓ PRIVATE GUARD'
                  : lang === 'zh-Hant' ? '✕ 公開外洩 public' : '✕ EXPOSED PUBLIC'}
              </span>
            </div>

            <div className="ch05-code-lines mono">
              <div className="ch05-code-row">
                <span className="ch05-ln">1</span>
                <code>class VaultUnit &#123;</code>
              </div>
              <button
                type="button"
                className={`ch05-toggle-line ${isPrivate ? 'fixed' : 'broken'}`}
                onClick={handleTogglePrivacy}
              >
                <span className="ch05-ln">2</span>
                <code>{isPrivate ? '    private int energy = 100;' : '    public int energy = 100;'}</code>
                <span className="ch05-toggle-pill">
                  {isPrivate
                    ? lang === 'zh-Hant' ? '✓ private 已鎖定' : '✓ PRIVATE'
                    : lang === 'zh-Hant' ? '點此鎖定 → private' : 'TAP → private'}
                </span>
              </button>
              <div className="ch05-code-row">
                <span className="ch05-ln">3</span>
                <code>    boolean drain(int amount) &#123; ... &#125;</code>
              </div>
              <div className="ch05-code-row">
                <span className="ch05-ln">4</span>
                <code>&#125;</code>
              </div>
            </div>
          </div>

          <div className="ch05-meter-row">
            <div className="ch05-stat-pill">
              <span>{lang === 'zh-Hant' ? '金庫電量' : 'ENERGY'}</span>
              <strong className="mono">{reconEnergy}</strong>
            </div>
            <div className="ch05-stat-pill">
              <span>{lang === 'zh-Hant' ? '存取權限' : 'ACCESS'}</span>
              <strong className="mono">{isPrivate ? 'PRIVATE' : 'PUBLIC'}</strong>
            </div>
            <button
              type="button"
              className="ch05-reset-chip"
              onClick={() => {
                sound.click();
                setIsPrivate(false);
                setReconEnergy(100);
                setHackAttempted(false);
                setReconStatus('idle');
                setFeedbackBar(null);
              }}
              aria-label="Reset recon"
            >
              <RefreshCw size={12} />
              <span>{lang === 'zh-Hant' ? '重來' : 'Reset'}</span>
            </button>
          </div>

          {!isPrivate ? (
            <div className="ch05-cta-pair">
              <button type="button" className="tac-btn primary deck-primary-cta" onClick={handleTogglePrivacy}>
                <Lock size={15} />
                <span>{lang === 'zh-Hant' ? '切換成 private int energy' : 'Switch → private int energy'}</span>
              </button>
              <button type="button" className="tac-btn crimson" onClick={handleTestHack}>
                <AlertTriangle size={14} />
                <span>{lang === 'zh-Hant' ? '試著入侵 u.energy = -999' : 'Try u.energy = -999'}</span>
              </button>
            </div>
          ) : (
            <div className="ch05-cta-pair">
              <button type="button" className="tac-btn lime deck-primary-cta" onClick={handleTestDrain}>
                <Zap size={15} />
                <span>{lang === 'zh-Hant' ? '測試 u.drain(40) 合法扣款' : 'Test u.drain(40)'}</span>
              </button>
              <button type="button" className="tac-btn ghost" onClick={handleTestHack}>
                <Unlock size={14} />
                <span>{lang === 'zh-Hant' ? '再試 u.energy = -999' : 'Retry u.energy = -999'}</span>
              </button>
            </div>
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
          locks={CH08_LOCKS}
          solvedLocks={solvedLocks}
          lang={lang}
          onMistake={() => {
            fireCue('overload', 'WRONG LOCK!');
            onUpdateProgress((p) => ({ ...p, breachMistakes: p.breachMistakes + 1 }));
            setFeedbackBar({
              mood: 'danger',
              text: lang === 'zh-Hant'
                ? '再想一次：private 防護欄位、this 區分同名參數、建構子不可寫 void！'
                : 'Recall: private hides fields, this resolves shadowing, constructors have no return type!',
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
              onCutIn({ tag: 'VAULT SEALED', title: 'ENCAPSULATION LOCKS CLEARED', tone: 'lime' });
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
              en: 'GOAL: PRIVATE FIELDS + SAFE CONSTRUCTOR & drain(amount)',
              zh: '過關規則圖解：private 欄位 + 建構子負值歸零 + drain 驗證扣款',
            }}
            examples={[
              {
                call: 'new VaultUnit("V3", -25)',
                chain: { en: 'startEnergy < 0 → clamp 0', zh: '負初始電量 → 自動歸 0' },
                answer: 'energy = 0',
              },
              {
                call: 'unit(100).drain(40)',
                chain: { en: '0 <= 40 <= 100', zh: '合法扣款 → energy = 60' },
                answer: 'true (60)',
              },
              {
                call: 'unit(50).drain(-10)',
                chain: { en: 'amount < 0 → reject', zh: '負數扣款 → 拒絕不改動' },
                answer: 'false (50)',
              },
            ]}
            hintCode={`VaultUnit(String id, int startEnergy) {\n    this.id = id;\n    if (startEnergy < 0) this.energy = 0;\n    else this.energy = startEnergy;\n}\nboolean drain(int amount) {\n    if (amount < 0 || amount > energy) return false;\n    energy -= amount;\n    return true;\n}`}
          />

          <CodeTerminal
            value={code}
            starterCode={CH08_STARTER_CODE}
            activeLine={currentFrame?.line ?? null}
            lang={lang}
            onChange={(next) => onUpdateProgress((p) => ({ ...p, codeDrafts: { ...p.codeDrafts, vault: next } }))}
          />

          <div className="deck-actions">
            <button type="button" className="tac-btn primary deck-primary-cta" onClick={handleDeployVault}>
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
              <FlameIcon /> <span>{chaosNote}</span>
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
                  const isSel = inspectedTrial?.label === tr.label;
                  return (
                    <button
                      key={tr.label}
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
                      <span>W{tr.waveIndex + 1} · {tr.label}</span>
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
                {lang === 'zh-Hant' ? '金庫封裝規格建立完成' : 'Vault Encapsulation Online'}
              </h2>
            </div>
          </div>

          <p className="deck-copy">
            {lang === 'zh-Hant'
              ? '你已替機甲工廠鎖上 private 防護牆，接著前往第 9 章處理「雙物件參照與 static」！'
              : 'Your VaultUnit invariants hold under hostile inputs. Next: Chapter 09 Squadron Link.'}
          </p>

          <div className="deck-actions">
            {onOpenChapter && (
              <button type="button" className="tac-btn primary deck-primary-cta" onClick={() => { sound.click(); onOpenChapter(9); }}>
                <span>{lang === 'zh-Hant' ? '前往第 9 章：雙機聯防中繼' : 'NEXT: CH.09 SQUADRON LINK'}</span>
                <ArrowRight size={15} />
              </button>
            )}
            <button type="button" className="tac-btn ghost" onClick={() => { sound.click(); onBackToMap(); }}>
              <span>{lang === 'zh-Hant' ? '返回 Aether-9 地圖' : 'RETURN TO MAP'}</span>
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

const FlameIcon: React.FC = () => <AlertTriangle size={13} />;
