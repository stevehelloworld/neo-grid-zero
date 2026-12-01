import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, Flame, Lightbulb, RefreshCw, ShieldAlert, Wrench, Zap } from 'lucide-react';
import { sound } from '../../engine/audio/synth';
import { Lang, t } from '../../engine/i18n/text';
import { runStatements, TraceFrame } from '../../engine/vm';
import { CAMPAIGN_CHAPTERS } from '../../game/campaignData';
import {
  CH05_INFINITE_DEMO,
  CH05_LOCKS,
  CH05_STARTER_CODE,
  Ch05BattleResult,
  Ch05TrialResult,
  Ch05TrialSpec,
  evaluateSurgeBattle,
  expectedRounds,
} from '../../game/chapters/ch05Surge';
import { MISSION_BRIEFINGS } from '../../game/missionBriefings';
import { ChapterProgress, computeRank } from '../../game/store';
import { PhaseId } from '../../game/types';
import { BreachPanel } from '../BreachPanel';
import { CodeTerminal } from '../CodeTerminal';
import { CutInData } from '../CutInBanner';
import { MissionPopup } from '../MissionPopup';
import { MissionStageLayout, ReactiveFeedbackInfo } from '../MissionStageLayout';
import { CombatEventCue, LoopTowerCanvas } from '../stages/LoopTowerCanvas';

export interface Ch05MissionProps {
  lang: Lang;
  phase: PhaseId;
  onPhaseChange: (p: PhaseId) => void;
  progress: ChapterProgress;
  onUpdateProgress: (updater: (prev: ChapterProgress) => ChapterProgress) => void;
  onUnlockChip: (chipId: string) => void;
  onCutIn: (c: Omit<CutInData, 'id'>) => void;
  onOpenChapter: (chapterId: number) => void;
  onBackToMap: () => void;
  skipBriefings?: boolean;
  onToggleSkipBriefings?: (next: boolean) => void;
  guideRequestSeq?: number;
  suppressAutoBriefing?: boolean;
  chaosChargeTrigger?: { start: number; gain: number; target: number; seq: number } | null;
}

type PopupKind = null | 'briefing' | 'recon-clear' | 'breach-clear' | 'boss-clear';

export const Ch05Mission: React.FC<Ch05MissionProps> = ({
  lang,
  phase,
  onPhaseChange,
  progress,
  onUpdateProgress,
  onUnlockChip,
  onCutIn,
  onOpenChapter,
  onBackToMap,
  skipBriefings = true,
  onToggleSkipBriefings,
  guideRequestSeq = 0,
  suppressAutoBriefing = true,
  chaosChargeTrigger,
}) => {
  const meta = CAMPAIGN_CHAPTERS.find((c) => c.id === 5)!;
  const brief = MISSION_BRIEFINGS[5];

  // Phase 1: Playable Circuit Recon
  const [circuitFixed, setCircuitFixed] = useState(progress.reconDone);
  const [chargeVal, setChargeVal] = useState(progress.reconDone ? 15 : 3);
  const [roundVal, setRoundVal] = useState(progress.reconDone ? 3 : 0);
  const [reconStatus, setReconStatus] = useState<'idle' | 'ok' | 'error'>(progress.reconDone ? 'ok' : 'idle');

  // Phase 2: Breach locks
  const [solvedLocks, setSolvedLocks] = useState<boolean[]>(
    progress.breachCleared ? [true, true, true] : [false, false, false],
  );

  // Phase 3: Battle & Combat Juice
  const code = progress.codeDrafts.surge ?? CH05_STARTER_CODE;
  const [battleResult, setBattleResult] = useState<Ch05BattleResult | null>(null);
  const [inspectedTrial, setInspectedTrial] = useState<Ch05TrialResult | null>(null);
  const [chaosNote, setChaosNote] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);

  const [bossHp, setBossHp] = useState(() => (progress.rank ? 0 : 100));
  const [comboCount, setComboCount] = useState(0);
  const [pulseKey, setPulseKey] = useState(0);
  const [eventCue, setEventCue] = useState<CombatEventCue | null>(null);

  const [traceFrames, setTraceFrames] = useState<TraceFrame[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [autoPlaySeq, setAutoPlaySeq] = useState(0);
  const [feedbackBar, setFeedbackBar] = useState<ReactiveFeedbackInfo | null>(null);
  const timersRef = useRef<number[]>([]);

  // On-demand Briefing & Milestone Popups (never auto-opened when suppressAutoBriefing=true)
  const [popup, setPopup] = useState<PopupKind>(() =>
    phase !== 'debrief' && !skipBriefings && !suppressAutoBriefing ? 'briefing' : null,
  );
  const prevPhaseRef = useRef<PhaseId>(phase);
  const lastGuideSeqRef = useRef(guideRequestSeq);
  const suppressNextBriefRef = useRef(false);

  useEffect(() => {
    return () => timersRef.current.forEach((id) => window.clearTimeout(id));
  }, []);

  useEffect(() => {
    if (prevPhaseRef.current === phase) return;
    prevPhaseRef.current = phase;
    setFeedbackBar(null);
    if (phase === 'recon') {
      setBossHp(100);
      setComboCount(0);
    } else if (phase === 'breach') {
      const solved = solvedLocks.filter(Boolean).length;
      setBossHp(Math.max(15, 100 - solved * 28));
      setComboCount(0);
    } else if (phase === 'battle') {
      setBossHp(progress.rank ? 0 : 100);
      setComboCount(0);
    }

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
  }, [phase, skipBriefings, suppressAutoBriefing, progress.rank, solvedLocks]);

  useEffect(() => {
    if (guideRequestSeq !== lastGuideSeqRef.current) {
      lastGuideSeqRef.current = guideRequestSeq;
      if (phase !== 'debrief') setPopup('briefing');
    }
  }, [guideRequestSeq, phase]);

  const fireCue = (kind: CombatEventCue['kind'], label: string) => {
    setPulseKey((k) => k + 1);
    setEventCue((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind, label }));
  };

  useEffect(() => {
    if (!chaosChargeTrigger) return;
    suppressNextBriefRef.current = true;
    setPopup(null);
    onPhaseChange('battle');
    timersRef.current.forEach((id) => window.clearTimeout(id));
    const spec: Ch05TrialSpec = {
      id: `gm-${Date.now()}`,
      start: chaosChargeTrigger.start,
      gain: chaosChargeTrigger.gain,
      target: chaosChargeTrigger.target,
      expected: expectedRounds(chaosChargeTrigger.start, chaosChargeTrigger.gain, chaosChargeTrigger.target),
    };
    const res = evaluateSurgeBattle(code, spec);
    const tr = res.trials[0];
    setBattleResult(res);
    setInspectedTrial(tr);
    setTraceFrames(tr.run.frames);
    setStepIdx(0);
    setAutoPlaySeq((s) => s + 1);
    if (tr.passed) {
      sound.shieldBreak();
      fireCue('shield', `${tr.actual} HITS!`);
      setChaosNote(`Chaos (${spec.start}, +${spec.gain} -> ${spec.target}) = ${tr.actual}`);
      setFeedbackBar(null);
      onCutIn({ tag: 'CHAOS CLEAR', title: `${tr.actual} ROUNDS VERIFIED!`, tone: 'lime' });
    } else {
      sound.hitError();
      fireCue('overload', 'BREACH FAIL!');
      setChaosNote(`Chaos (${spec.start}, +${spec.gain} -> ${spec.target}): ${tr.actual ?? 'ERR'} / ${spec.expected}`);
      setFeedbackBar({
        mood: 'danger',
        text: `rounds(${spec.start}, ${spec.gain}, ${spec.target}) -> ${tr.actual ?? 'ERR'} (${spec.expected})`,
      });
      onCutIn({ tag: 'CHAOS ALERT', title: 'LOOP BREACH!', tone: 'danger' });
    }
  }, [chaosChargeTrigger]);

  // Phase 1 Actions
  const handleToggleCircuit = () => {
    const next = !circuitFixed;
    sound.click();
    setCircuitFixed(next);
    setChargeVal(3);
    setRoundVal(0);
    setReconStatus('idle');
    setComboCount(0);
    setBossHp(100);
    setFeedbackBar(null);
    if (next) {
      fireCue('hit', 'FIXED += 4');
    }
  };

  const handleTestBrokenFire = () => {
    const run = runStatements(CH05_INFINITE_DEMO, { maxSteps: 60 });
    setTraceFrames(run.frames);
    setStepIdx(Math.max(0, run.frames.length - 1));
    setChargeVal(-9);
    setRoundVal(3);
    setReconStatus('error');
    setComboCount(0);
    sound.hitError();
    fireCue('overload', '∞ OVERLOAD!');
    onCutIn({ tag: 'BREAKER TRIPPED', title: 'charge -= 4 NEVER STOPS!', tone: 'danger' });
    setFeedbackBar({
      mood: 'danger',
      text:
        lang === 'zh-Hant'
          ? 'charge -= 4 會往負數暴走，永遠跨不過 14！點「修復成 charge += 4」反擊。'
          : 'charge -= 4 drops negative forever! Flip it to charge += 4.',
    });
  };

  const handlePulse = () => {
    if (!circuitFixed) {
      handleTestBrokenFire();
      return;
    }
    if (chargeVal >= 14 && reconStatus === 'ok') return;

    const nextCharge = chargeVal + 4;
    const nextRound = roundVal + 1;
    setChargeVal(nextCharge);
    setRoundVal(nextRound);
    setComboCount(nextRound);
    setBossHp(Math.max(15, 100 - nextRound * 28));

    if (nextCharge >= 14) {
      sound.shieldBreak();
      setReconStatus('ok');
      setFeedbackBar(null);
      fireCue('shield', 'TARGET HIT!');
      onUpdateProgress((p) => ({
        ...p,
        reconDone: true,
        completedPhases: p.completedPhases.includes('recon') ? p.completedPhases : [...p.completedPhases, 'recon'],
      }));
      window.setTimeout(() => setPopup('recon-clear'), 420);
    } else {
      sound.beam();
      setReconStatus('idle');
      fireCue('hit', '+4 ⚡');
    }
  };

  // Phase 3 Actions
  const handleDeploySurge = () => {
    setChaosNote(null);
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    sound.deploy();
    setBossHp(100);
    setComboCount(0);
    setFeedbackBar(null);

    const res = evaluateSurgeBattle(code);
    setBattleResult(res);

    const totalTrials = Math.max(1, res.trials.length);

    res.trials.forEach((tr, idx) => {
      const tid = window.setTimeout(() => {
        setInspectedTrial(tr);
        setTraceFrames(tr.run.frames);
        setStepIdx(Math.max(0, tr.run.frames.length - 1));
        if (tr.passed) {
          const nextCombo = idx + 1;
          setComboCount(nextCombo);
          setBossHp(Math.max(0, Math.round(100 - (nextCombo / totalTrials) * 100)));
          if (idx % 3 === 2) {
            sound.shieldBreak();
            fireCue('shield', `SHIELD ${Math.floor(idx / 3) + 1} BREAK!`);
          } else {
            sound.beam();
            fireCue('hit', `HIT ×${nextCombo}`);
          }
        } else {
          setComboCount(0);
          sound.hitError();
          fireCue(
            'overload',
            tr.run.error?.kind === 'timeout' ? '∞ TIMEOUT!' : `${tr.actual ?? 'ERR'} ≠ ${tr.spec.expected}`,
          );
          onCutIn({
            tag: `WAVE ${tr.waveIndex + 1} MISS`,
            title:
              tr.run.error?.kind === 'timeout'
                ? 'INFINITE LOOP BREAKER!'
                : `GOT ${tr.actual ?? 'ERR'} (NEED ${tr.spec.expected})`,
            tone: 'danger',
          });
        }
      }, idx * 420);
      timersRef.current.push(tid);
    });

    const endTid = window.setTimeout(() => {
      if (res.passed) {
        const rank = computeRank(progress.breachMistakes, progress.battleMistakes);
        sound.missionClear();
        setBossHp(0);
        fireCue('victory', 'BOSS KO!');
        onUnlockChip(meta.chipId);
        setFeedbackBar(null);
        onCutIn({ tag: 'SEC-05 RESTORED', title: `INFINITE COIL KO // ${rank}-RANK`, tone: 'lime' });
        onUpdateProgress((p) => ({
          ...p,
          rank,
          completedPhases: p.completedPhases.includes('battle') ? p.completedPhases : [...p.completedPhases, 'battle'],
        }));
        window.setTimeout(() => setPopup('boss-clear'), 480);
      } else {
        onUpdateProgress((p) => ({ ...p, battleMistakes: p.battleMistakes + 1 }));
        const fail = res.failedTrial;
        setFeedbackBar({
          mood: 'danger',
          text: fail?.run.error
            ? `Line ${fail.run.error.line}: ${fail.run.error.message}`
            : `rounds(${fail?.spec.start}, ${fail?.spec.gain}, ${fail?.spec.target}) -> ${fail?.actual ?? 'ERR'} (${lang === 'zh-Hant' ? '應為' : 'need'} ${fail?.spec.expected})`,
        });
      }
    }, res.trials.length * 420);
    timersRef.current.push(endTid);
  };

  const currentFrame = traceFrames[stepIdx] ?? null;
  const battleComplete = Boolean(progress.rank || progress.completedPhases.includes('battle'));
  const stdoutShown = useMemo(
    () => (currentFrame ? currentFrame.stdout : inspectedTrial?.run.stdout ?? ''),
    [currentFrame, inspectedTrial],
  );

  const solvedCount = solvedLocks.filter(Boolean).length;
  const brokenShields =
    phase === 'recon'
      ? reconStatus === 'ok' ? 1 : 0
      : phase === 'breach'
        ? solvedCount
        : battleResult
          ? battleResult.totalWaves === 1
            ? progress.rank ? 3 : 0
            : battleResult.wavesCleared
          : progress.rank ? 3 : 0;

  const remainingPulses = Math.max(0, Math.ceil((14 - chargeVal) / 4));

  const stepBanner = useMemo(() => {
    const openGuide = () => setPopup('briefing');
    if (phase === 'recon') {
      if (!circuitFixed) {
        return {
          stepTag: 'STEP 1 / 2',
          instruction:
            lang === 'zh-Hant'
              ? '點紅色程式碼 charge -= 4 修復成 += 4（或先試射看熔斷）'
              : 'Tap red charge -= 4 to fix into += 4 (or test-fire it)',
          onOpenGuide: openGuide,
        };
      }
      if (chargeVal < 14) {
        return {
          stepTag: 'STEP 2 / 2',
          instruction:
            lang === 'zh-Hant'
              ? `連按下方「發射脈衝 (+4)」充到 14 以上！（目前 ${chargeVal} / 14）`
              : `Press FIRE PULSE (+4) to reach 14+! (Now ${chargeVal} / 14)`,
          onOpenGuide: openGuide,
        };
      }
      return {
        stepTag: 'READY!',
        instruction:
          lang === 'zh-Hant'
            ? '迴圈完成！按下方「前往破解 3 道電圈鎖」繼續'
            : 'Circuit stabilized! Proceed to Phase 2 below',
        onOpenGuide: openGuide,
      };
    }
    if (phase === 'breach') {
      return {
        stepTag: `LOCK ${solvedCount} / 3`,
        instruction:
          lang === 'zh-Hant'
            ? `破解 ${solvedCount}/3 道電圈鎖 → 選答案後按「破解此鎖」攻擊 Boss`
            : `Crack ${solvedCount}/3 locks → pick an answer & press CRACK LOCK`,
        onOpenGuide: openGuide,
      };
    }
    if (phase === 'battle') {
      return {
        stepTag: 'BOSS FIGHT',
        instruction:
          lang === 'zh-Hant'
            ? '從 start 每次 +gain 直到 >= target，回傳發射次數'
            : 'Loop from start adding gain until >= target, return shots',
        onOpenGuide: openGuide,
      };
    }
    return undefined;
  }, [phase, circuitFixed, chargeVal, solvedCount, lang]);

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
              ? lang === 'zh-Hant' ? '階段 3 · Boss 戰' : 'PHASE 3 · BOSS'
              : lang === 'zh-Hant' ? '階段 1 · 互動修電' : 'PHASE 1 · RECON',
        title: t(currentBrief.title, lang),
        steps: currentBrief.steps.map((s) => t(s, lang)),
        primaryLabel: lang === 'zh-Hant' ? '知道了，開打！' : 'GOT IT · FIGHT!',
        onPrimary: () => setPopup(null),
      };
    }
    if (popup === 'recon-clear') {
      return {
        open: true,
        variant: 'clear' as const,
        badge: lang === 'zh-Hant' ? '迴圈修復' : 'CIRCUIT FIXED',
        title: t(brief.recon.clearTitle, lang),
        subtitle: t(brief.recon.takeaway, lang),
        primaryLabel: lang === 'zh-Hant' ? '下一關：破解 3 道鎖' : 'NEXT: 3 SHIELD LOCKS',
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
        badge: lang === 'zh-Hant' ? '護盾解鎖' : 'SHIELDS EXPOSED',
        title: t(brief.breach.clearTitle, lang),
        subtitle: t(brief.breach.takeaway, lang),
        primaryLabel: lang === 'zh-Hant' ? '決戰無窮電圈王！' : 'FIGHT BOSS NOW!',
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

  const canvasCharge =
    phase === 'recon'
      ? chargeVal
      : inspectedTrial
        ? inspectedTrial.passed ? Math.max(inspectedTrial.spec.target, inspectedTrial.spec.start) : inspectedTrial.spec.start
        : 3;
  const canvasTarget = phase === 'recon' ? 14 : inspectedTrial?.spec.target ?? 14;
  const canvasGain = phase === 'recon' ? (circuitFixed ? 4 : -4) : inspectedTrial?.spec.gain ?? 4;
  const canvasRound =
    phase === 'recon'
      ? roundVal
      : inspectedTrial?.actual ?? 0;

  return (
    <MissionStageLayout
      stage={
        <LoopTowerCanvas
          mode={phase === 'battle' ? 'battle' : 'recon'}
          chargeValue={canvasCharge}
          targetValue={canvasTarget}
          roundCount={canvasRound}
          gainValue={canvasGain}
          bossHp={bossHp}
          comboCount={comboCount}
          eventCue={eventCue}
          activeFrame={currentFrame}
          bossShields={3}
          brokenShields={brokenShields}
          status={phase === 'recon' ? reconStatus : battleResult ? (battleResult.passed ? 'ok' : 'error') : 'idle'}
          pulseKey={pulseKey}
        />
      }
      bossHud={
        phase === 'battle' || phase === 'breach'
          ? { name: 'INFINITE COIL', shields: 3, broken: brokenShields }
          : undefined
      }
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
          <div className="ch05-circuit-card" aria-label="Interactive while loop circuit">
            <div className="ch05-circuit-head">
              <span className="mono">SURGE_CIRCUIT.java</span>
              <span className={`ch05-status-chip ${circuitFixed ? 'fixed' : 'broken'}`}>
                {circuitFixed
                  ? lang === 'zh-Hant' ? '✓ 已接正' : '✓ FIXED'
                  : lang === 'zh-Hant' ? '✕ 無窮迴圈' : '✕ INFINITE LOOP'}
              </span>
            </div>

            <div className="ch05-code-lines mono">
              <div className="ch05-code-row">
                <span className="ch05-ln">1</span>
                <code>int charge = 3;</code>
              </div>
              <div className="ch05-code-row">
                <span className="ch05-ln">2</span>
                <code>while (charge &lt; 14) &#123;</code>
              </div>
              <button
                type="button"
                className={`ch05-toggle-line ${circuitFixed ? 'fixed' : 'broken'}`}
                onClick={handleToggleCircuit}
              >
                <span className="ch05-ln">3</span>
                <code>{circuitFixed ? '    charge += 4;' : '    charge -= 4;'}</code>
                <span className="ch05-toggle-pill">
                  {circuitFixed
                    ? lang === 'zh-Hant' ? '✓ 正向充能' : '✓ FIXED'
                    : lang === 'zh-Hant' ? '點此修復 → += 4' : 'TAP → += 4'}
                </span>
              </button>
              <div className="ch05-code-row">
                <span className="ch05-ln">4</span>
                <code>&#125;</code>
              </div>
            </div>
          </div>

          <div className="ch05-meter-row">
            <div className="ch05-stat-pill">
              <span>{lang === 'zh-Hant' ? '目前電量' : 'CHARGE'}</span>
              <strong className="mono">{chargeVal} / 14</strong>
            </div>
            <div className="ch05-stat-pill">
              <span>{lang === 'zh-Hant' ? '已充次數' : 'SHOTS'}</span>
              <strong className="mono">{roundVal}</strong>
            </div>
            <button
              type="button"
              className="ch05-reset-chip"
              onClick={() => {
                sound.click();
                setChargeVal(3);
                setRoundVal(0);
                setReconStatus('idle');
                setComboCount(0);
                setBossHp(100);
                setFeedbackBar(null);
              }}
              aria-label="Reset recon"
            >
              <RefreshCw size={12} />
              <span>{lang === 'zh-Hant' ? '重來' : 'Reset'}</span>
            </button>
          </div>

          {!circuitFixed ? (
            <div className="ch05-cta-pair">
              <button type="button" className="tac-btn primary deck-primary-cta" onClick={handleToggleCircuit}>
                <Wrench size={15} />
                <span>{lang === 'zh-Hant' ? '修復成 charge += 4' : 'Fix line → charge += 4'}</span>
              </button>
              <button type="button" className="tac-btn crimson" onClick={handleTestBrokenFire}>
                <AlertTriangle size={14} />
                <span>{lang === 'zh-Hant' ? '試射壞迴圈' : 'Test Broken Loop'}</span>
              </button>
            </div>
          ) : chargeVal < 14 ? (
            <button type="button" className="tac-btn primary deck-primary-cta" onClick={handlePulse}>
              <Zap size={15} />
              <span>
                {lang === 'zh-Hant'
                  ? `發射脈衝 (+4)（再 ${remainingPulses} 發過關）`
                  : `FIRE PULSE (+4) · ${remainingPulses} left`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              className="tac-btn lime deck-primary-cta"
              onClick={() => {
                sound.click();
                setTraceFrames([]);
                onPhaseChange('breach');
              }}
            >
              <Check size={15} />
              <span>{lang === 'zh-Hant' ? '前往 Phase 2：破解 3 道鎖' : 'NEXT: CRACK 3 LOCKS'}</span>
              <ArrowRight size={15} />
            </button>
          )}
        </div>
      )}

      {phase === 'breach' && (
        <BreachPanel
          locks={CH05_LOCKS}
          solvedLocks={solvedLocks}
          lang={lang}
          onMistake={() => {
            setComboCount(0);
            sound.hitError();
            fireCue('overload', 'WRONG!');
            onUpdateProgress((p) => ({ ...p, breachMistakes: p.breachMistakes + 1 }));
            setFeedbackBar({
              mood: 'danger',
              text: lang === 'zh-Hant' ? '再看一次進入條件與最後一次 < / <= 邊界！' : 'Check entry guard and < vs <= boundary!',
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
            const nextSolved = next.filter(Boolean).length;
            setComboCount(nextSolved);
            setBossHp(Math.max(15, 100 - nextSolved * 28));
            fireCue(all ? 'shield' : 'hit', all ? 'SHIELDS EXPOSED!' : `LOCK ${idx + 1} HIT!`);
            if (all) {
              onCutIn({ tag: 'COIL UNLOCKED', title: 'SHIELDS EXPOSED!', tone: 'lime' });
              onUpdateProgress((p) => ({
                ...p,
                breachCleared: true,
                completedPhases: p.completedPhases.includes('breach') ? p.completedPhases : [...p.completedPhases, 'breach'],
              }));
              window.setTimeout(() => setPopup('breach-clear'), 380);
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
          {/* Instant Visual Rule Card — crystal clear with zero prose */}
          <div className="ch05-example-strip" aria-label="Mission examples">
            <div className="ch05-example-head">
              <span className="mono ch05-example-title">
                {lang === 'zh-Hant' ? '過關規則圖解：每次 +gain 直到 >= target' : 'GOAL: ADD +gain UNTIL >= target'}
              </span>
              <button
                type="button"
                className={`ch05-hint-btn ${showHint ? 'active' : ''}`}
                onClick={() => {
                  sound.click();
                  setShowHint((v) => !v);
                }}
                aria-expanded={showHint}
              >
                <Lightbulb size={13} />
                <span>{lang === 'zh-Hant' ? '提示' : 'Hint'}</span>
              </button>
            </div>

            <div className="ch05-example-rows mono">
              <div className="ch05-ex-row">
                <span className="ch05-ex-call">rounds(3, 4, 14)</span>
                <span className="ch05-ex-chain">3 → 7 → 11 → 15</span>
                <span className="ch05-ex-ans">3</span>
              </div>
              <div className="ch05-ex-row">
                <span className="ch05-ex-call">rounds(15, 4, 15)</span>
                <span className="ch05-ex-chain">{lang === 'zh-Hant' ? '15 已達標' : '15 >= 15'}</span>
                <span className="ch05-ex-ans">0</span>
              </div>
            </div>

            {showHint && (
              <pre className="ch05-hint-drawer mono">{`while (charge < target) {\n    charge += gain;\n    count++;\n}`}</pre>
            )}
          </div>

          <CodeTerminal
            value={code}
            starterCode={CH05_STARTER_CODE}
            activeLine={currentFrame?.line ?? null}
            lang={lang}
            onChange={(next) => onUpdateProgress((p) => ({ ...p, codeDrafts: { ...p.codeDrafts, surge: next } }))}
          />

          <div className="deck-actions">
            <button type="button" className="tac-btn primary deck-primary-cta" onClick={handleDeploySurge}>
              <Zap size={15} />
              <span>{lang === 'zh-Hant' ? '發射程式攻擊 BOSS' : 'FIRE CODE AT BOSS'}</span>
            </button>
            {battleComplete && (
              <button type="button" className="tac-btn lime deck-primary-cta" onClick={() => { sound.click(); onPhaseChange('debrief'); }}>
                <span>{lang === 'zh-Hant' ? '查看獎勵' : 'CLAIM REWARD'}</span>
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
                      <span>W{tr.waveIndex + 1} · ({tr.spec.start},+{tr.spec.gain}→{tr.spec.target})</span>
                      <span>{tr.passed ? `✓ ${tr.actual}` : `✕ ${tr.actual ?? 'ERR'}/${tr.spec.expected}`}</span>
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
                {lang === 'zh-Hant' ? '無窮電圈王擊破！' : 'Infinite Coil KO!'}
              </h2>
            </div>
          </div>

          <p className="deck-copy">
            {lang === 'zh-Hant'
              ? '你已掌握 while 迴圈累加與零次邊界！準備前進下一關。'
              : 'You mastered while loops across overshoot and zero-round cases!'}
          </p>

          <div className="deck-actions">
            <button type="button" className="tac-btn primary deck-primary-cta" onClick={() => { sound.deploy(); onOpenChapter(6); }}>
              <span>{lang === 'zh-Hant' ? '下一關：Ch.06 脈衝掃描' : 'NEXT: CH.06 SCANNER'}</span>
              <ArrowRight size={15} />
            </button>
            <button type="button" className="tac-btn ghost" onClick={() => { sound.click(); onBackToMap(); }}>
              {lang === 'zh-Hant' ? '返回地圖' : 'Back to Map'}
            </button>
          </div>
        </div>
      )}

      {popupConfig && (
        <MissionPopup
          open={popupConfig.open}
          variant={popupConfig.variant}
          lang={lang}
          badge={popupConfig.badge}
          title={popupConfig.title}
          subtitle={popupConfig.subtitle}
          steps={popupConfig.steps}
          primaryLabel={popupConfig.primaryLabel}
          secondaryLabel={popupConfig.secondaryLabel}
          rank={popupConfig.rank}
          skipBriefings={skipBriefings}
          onToggleSkipBriefings={onToggleSkipBriefings}
          onPrimary={popupConfig.onPrimary}
          onSecondary={popupConfig.onSecondary}
        />
      )}
    </MissionStageLayout>
  );
};
