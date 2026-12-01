import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Flame, Radar, ShieldAlert, Zap } from 'lucide-react';
import { sound } from '../../engine/audio/synth';
import { Lang, t } from '../../engine/i18n/text';
import { TraceFrame } from '../../engine/vm';
import { CAMPAIGN_CHAPTERS } from '../../game/campaignData';
import {
  CH07_LOCKS,
  CH07_STARTER_CODE,
  Ch07BattleResult,
  Ch07TrialResult,
  evaluateRadarBattle,
  expectedSweep,
} from '../../game/chapters/ch07Radar';
import { MISSION_BRIEFINGS } from '../../game/missionBriefings';
import { ChapterProgress, computeRank } from '../../game/store';
import { PhaseId } from '../../game/types';
import { BattleGoalCard } from '../BattleGoalCard';
import { BreachPanel } from '../BreachPanel';
import { CodeTerminal } from '../CodeTerminal';
import { CutInData } from '../CutInBanner';
import { MissionPopup } from '../MissionPopup';
import { CombatCue, MissionStageLayout, ReactiveFeedbackInfo } from '../MissionStageLayout';
import { RadarCanvas } from '../stages/RadarCanvas';

export interface Ch07MissionProps {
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
  chaosRowsTrigger?: { rows: number; seq: number } | null;
}

type PopupKind = null | 'briefing' | 'recon-clear' | 'breach-clear' | 'boss-clear';

export const Ch07Mission: React.FC<Ch07MissionProps> = ({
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
  chaosRowsTrigger,
}) => {
  const meta = CAMPAIGN_CHAPTERS.find((c) => c.id === 7)!;
  const brief = MISSION_BRIEFINGS[7];

  // Phase 1: Recon
  const [shape, setShape] = useState<'rect' | 'triangle'>('triangle');
  const [rows, setRows] = useState(4);
  const [litCount, setLitCount] = useState(progress.reconDone ? 10 : 0);
  const [sweptRect, setSweptRect] = useState(progress.reconDone);
  const [sweptTri, setSweptTri] = useState(progress.reconDone);
  const [reconStatus, setReconStatus] = useState<'idle' | 'ok' | 'error'>(progress.reconDone ? 'ok' : 'idle');

  // Phase 2: Breach locks
  const [solvedLocks, setSolvedLocks] = useState<boolean[]>(
    progress.breachCleared ? [true, true, true] : [false, false, false],
  );

  // Phase 3: Battle
  const code = progress.codeDrafts.radar ?? CH07_STARTER_CODE;
  const [battleResult, setBattleResult] = useState<Ch07BattleResult | null>(null);
  const [inspectedTrial, setInspectedTrial] = useState<Ch07TrialResult | null>(null);
  const [chaosNote, setChaosNote] = useState<string | null>(null);

  const [traceFrames, setTraceFrames] = useState<TraceFrame[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [autoPlaySeq, setAutoPlaySeq] = useState(0);
  const [feedbackBar, setFeedbackBar] = useState<ReactiveFeedbackInfo | null>(null);
  const [bossHp, setBossHp] = useState(() => (progress.rank ? 0 : 100));
  const [comboCount, setComboCount] = useState(0);
  const [combatCue, setCombatCue] = useState<CombatCue | null>(null);
  const sweepTimerRef = useRef<number | null>(null);

  const fireCue = (kind: CombatCue['kind'], label: string) => {
    setCombatCue((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind, label }));
  };

  // Guided Popups
  const [popup, setPopup] = useState<PopupKind>(() =>
    phase !== 'debrief' && !skipBriefings && !suppressAutoBriefing ? 'briefing' : null,
  );
  const prevPhaseRef = useRef<PhaseId>(phase);
  const lastGuideSeqRef = useRef(guideRequestSeq);
  const suppressNextBriefRef = useRef(false);

  useEffect(() => {
    return () => {
      if (sweepTimerRef.current) window.clearInterval(sweepTimerRef.current);
    };
  }, []);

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
    if (!chaosRowsTrigger) return;
    suppressNextBriefRef.current = true;
    setPopup(null);
    onPhaseChange('battle');
    const res = evaluateRadarBattle(code, chaosRowsTrigger.rows);
    const tr = res.trials[0];
    setBattleResult(res);
    setInspectedTrial(tr);
    setTraceFrames(tr.run.frames);
    setStepIdx(0);
    setAutoPlaySeq((s) => s + 1);
    if (tr.passed) {
      sound.shieldBreak();
      fireCue('shield', `SWEEP(${chaosRowsTrigger.rows}) ✓`);
      setChaosNote(`GM Chaos sweep(${chaosRowsTrigger.rows}) PASSED`);
      setFeedbackBar(null);
      onCutIn({ tag: 'GM CHAOS', title: `SWEEP(${chaosRowsTrigger.rows}) VERIFIED!`, tone: 'lime' });
    } else {
      sound.hitError();
      fireCue('overload', 'PATTERN FAIL!');
      setChaosNote(`GM Chaos sweep(${chaosRowsTrigger.rows}) failed! Check bounds or trailing newline.`);
      setFeedbackBar({ mood: 'danger', text: `sweep(${chaosRowsTrigger.rows}) pattern mismatch.` });
      onCutIn({ tag: 'GM CHAOS', title: 'PATTERN MISMATCH!', tone: 'danger' });
    }
  }, [chaosRowsTrigger]);

  const handleSweepRecon = () => {
    if (sweepTimerRef.current) window.clearInterval(sweepTimerRef.current);
    const total = shape === 'rect' ? rows * rows : (rows * (rows + 1)) / 2;
    let cur = 0;
    setLitCount(0);
    sweepTimerRef.current = window.setInterval(() => {
      cur++;
      setLitCount(cur);
      sound.step();
      if (cur >= total) {
        if (sweepTimerRef.current) window.clearInterval(sweepTimerRef.current);
        sound.breachSuccess();
        setReconStatus('ok');
        const nextRect = sweptRect || shape === 'rect';
        const nextTri = sweptTri || shape === 'triangle';
        setSweptRect(nextRect);
        setSweptTri(nextTri);
        onUpdateProgress((p) => ({
          ...p,
          reconDone: true,
          completedPhases: p.completedPhases.includes('recon') ? p.completedPhases : [...p.completedPhases, 'recon'],
        }));
        setPopup('recon-clear');
      }
    }, 55);
  };

  const handleDeployRadar = () => {
    setChaosNote(null);
    sound.deploy();
    const res = evaluateRadarBattle(code);
    const focus = res.failedTrial ?? res.trials[res.trials.length - 1];
    setBattleResult(res);
    setInspectedTrial(focus ?? null);
    if (focus) {
      setTraceFrames(focus.run.frames);
      setStepIdx(0);
      setAutoPlaySeq((s) => s + 1);
    }

    if (!res.passed) {
      sound.hitError();
      setComboCount(0);
      fireCue('overload', 'PATTERN MISMATCH!');
      onUpdateProgress((p) => ({ ...p, battleMistakes: p.battleMistakes + 1 }));
      onCutIn({
        tag: `WAVE ${res.wavesCleared + 1} FAIL`,
        title: focus?.run.error ? 'RUNTIME FAULT' : `SWEEP(${focus?.spec.rows}) MISMATCH`,
        tone: 'danger',
      });
      setFeedbackBar({
        mood: 'danger',
        text: focus?.run.error
          ? `Line ${focus.run.error.line}: ${focus.run.error.message}`
          : lang === 'zh-Hant'
            ? `sweep(${focus?.spec.rows}) 格式不符！檢查最後一行是否多加 \\n 或 sweep(0) 是否回傳 ""。`
            : `sweep(${focus?.spec.rows}) mismatched! Check trailing \\n or sweep(0) -> "".`,
      });
      return;
    }

    const rank = computeRank(progress.breachMistakes, progress.battleMistakes);
    sound.missionClear();
    setBossHp(0);
    setComboCount(res.trials.length);
    fireCue('victory', 'HYDRA KO!');
    onUnlockChip(meta.chipId);
    setFeedbackBar(null);
    onCutIn({ tag: 'ACT II COMPLETE', title: `QUADRATIC HYDRA DEFEATED // ${rank}-RANK`, tone: 'lime' });
    onUpdateProgress((p) => ({
      ...p,
      rank,
      completedPhases: p.completedPhases.includes('battle') ? p.completedPhases : [...p.completedPhases, 'battle'],
    }));
    setPopup('boss-clear');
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
        instruction: lang === 'zh-Hant' ? '按 SWEEP RADAR 比較巢狀迴圈格數' : 'Press SWEEP RADAR to inspect cell visits',
        onOpenGuide: openGuide,
      };
    }
    if (phase === 'breach') {
      return {
        stepTag: 'PHASE 2 · BREACH',
        instruction: lang === 'zh-Hant' ? '計算內外層執行次數並破解三道鎖' : 'Multiply nested bounds & crack 3 locks',
        onOpenGuide: openGuide,
      };
    }
    if (phase === 'battle') {
      return {
        stepTag: 'BOSS BATTLE',
        instruction:
          lang === 'zh-Hant'
            ? '實作 sweep(rows) 三角形圖樣且最末行無 \\n'
            : 'Implement sweep(rows) triangle pattern with no trailing \\n',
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
        badge: lang === 'zh-Hant' ? '雷達解鎖' : 'PHASE 2 CLEARED',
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
        <RadarCanvas
          mode={phase === 'recon' ? 'recon' : 'battle'}
          shape={shape}
          rows={phase === 'recon' ? rows : inspectedTrial?.spec.rows ?? 3}
          cols={rows}
          litCount={litCount}
          patternText={inspectedTrial?.actual ?? ''}
          expectedText={inspectedTrial?.spec.expected ?? expectedSweep(3)}
          activeFrame={currentFrame}
          bossShields={3}
          brokenShields={brokenShields}
          status={phase === 'recon' ? reconStatus : battleResult ? (battleResult.passed ? 'ok' : 'error') : 'idle'}
        />
      }
      bossHud={
        phase === 'battle'
          ? { name: 'QUADRATIC HYDRA', shields: 3, broken: brokenShields, hp: bossHp, combo: comboCount }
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
          <div className="recon-code-preview mono">
            <div className="ch05-code-row">
              <span className="ch05-ln">1</span>
              <code>for (int r = 1; r &lt;= {rows}; r++) &#123;</code>
            </div>
            <div className="ch05-code-row">
              <span className="ch05-ln">2</span>
              <code style={{ color: '#67e8f9' }}>
                &nbsp;&nbsp;for (int c = 1; c &lt;= {shape === 'triangle' ? 'r' : rows}; c++) print(&quot;#&quot;);
              </code>
            </div>
            <div className="ch05-code-row">
              <span className="ch05-ln">3</span>
              <code style={{ color: '#a7f3d0' }}>
                // {lang === 'zh-Hant' ? '總格數' : 'total'} = {shape === 'triangle' ? (rows * (rows + 1)) / 2 : rows * rows}
              </code>
            </div>
          </div>
          <div className="encounter-tabs">
            <button
              type="button"
              className={`encounter-tab ${shape === 'triangle' ? 'active' : ''}`}
              onClick={() => {
                sound.click();
                setShape('triangle');
                setLitCount(0);
              }}
            >
              TRIANGLE (c &lt;= r)
            </button>
            <button
              type="button"
              className={`encounter-tab ${shape === 'rect' ? 'active' : ''}`}
              onClick={() => {
                sound.click();
                setShape('rect');
                setLitCount(0);
              }}
            >
              RECTANGLE ({rows}×{rows})
            </button>
          </div>

          <label className="control-tile">
            <div className="deck-row-between">
              <span className="mono" style={{ fontSize: 12, color: 'var(--cyan)' }}>
                {lang === 'zh-Hant' ? '矩陣列數 (n)' : 'Matrix Rows (n)'}
              </span>
              <strong className="mono">{rows}</strong>
            </div>
            <input
              type="range"
              min={2}
              max={6}
              value={rows}
              onChange={(e) => {
                setRows(Number(e.target.value));
                setLitCount(0);
              }}
              style={{ accentColor: 'var(--cyan)' }}
            />
          </label>

          <button type="button" className="tac-btn primary deck-primary-cta" onClick={handleSweepRecon}>
            <Radar size={15} />
            <span>{lang === 'zh-Hant' ? '啟動雷達掃描' : 'SWEEP RADAR'}</span>
          </button>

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
          locks={CH07_LOCKS}
          solvedLocks={solvedLocks}
          lang={lang}
          onMistake={() => {
            fireCue('overload', 'WRONG LOCK!');
            onUpdateProgress((p) => ({ ...p, breachMistakes: p.breachMistakes + 1 }));
            setFeedbackBar({
              mood: 'danger',
              text: lang === 'zh-Hant' ? '把外層迴圈每輪的內層執行次數展開加總或相乘！' : 'Multiply outer count by inner count carefully!',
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
              onCutIn({ tag: 'MATRIX LOCKED', title: 'NESTED LOCKS CLEARED', tone: 'lime' });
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
            title={{ en: 'GOAL: BUILD TRIANGLE OF "#" LINES WITHOUT TRAILING \\n', zh: '過關規則圖解：印出第 r 列有 r 個 # 的三角形（末行勿加換行）' }}
            examples={[
              { call: 'sweep(3)', chain: '"#\\n##\\n###"', answer: '3 lines' },
              { call: 'sweep(0)', chain: { en: '0 rows', zh: '0 列回傳空字串' }, answer: '""' },
            ]}
            hintCode={`for (int r = 1; r <= rows; r++) {\n    for (int c = 1; c <= r; c++) out += "#";\n    if (r < rows) out += "\\n";\n}`}
          />

          <CodeTerminal
            value={code}
            starterCode={CH07_STARTER_CODE}
            activeLine={currentFrame?.line ?? null}
            lang={lang}
            onChange={(next) => onUpdateProgress((p) => ({ ...p, codeDrafts: { ...p.codeDrafts, radar: next } }))}
          />

          <div className="deck-actions">
            <button type="button" className="tac-btn primary deck-primary-cta" onClick={handleDeployRadar}>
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
              <Flame size={13} /> <span>{chaosNote}</span>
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
                      <span>W{tr.waveIndex + 1} · sweep({tr.spec.rows})</span>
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
                {lang === 'zh-Hant' ? '矩陣雷達全面上線' : 'Radar Matrix Online'}
              </h2>
            </div>
          </div>

          <p className="deck-copy">
            {lang === 'zh-Hant'
              ? '恭喜！Act I（Ch.01–03）與 Act II（Ch.04–07）全部 7 個戰區已完全修復！'
              : 'All 7 sectors across Act I & Act II are now restored across Aether-9!'}
          </p>

          <div className="deck-actions">
            {onOpenChapter && (
              <button type="button" className="tac-btn primary deck-primary-cta" onClick={() => { sound.click(); onOpenChapter(8); }}>
                <span>{lang === 'zh-Hant' ? '前往第 8 章：金庫機甲工廠' : 'NEXT: CH.08 VAULT FOUNDRY'}</span>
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
