import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bug,
  Check,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Dices,
  Eye,
  EyeOff,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Swords,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { sound } from '../../engine/audio/synth';
import { Lang, t } from '../../engine/i18n/text';
import {
  BossMutatorId,
  CAPSTONE_BOSSES,
  CAPSTONE_DEBUG_CASES,
  CAPSTONE_PVP_RULES,
  CapstoneEvalReport,
  CapstoneLoadoutSlotId,
  CapstoneProject,
  classifyMechaStyle,
  createCapstoneRivals,
  createRelayAiSquads,
  decodeShowcasePayload,
  evaluateCapstoneAllBosses,
  evaluateCapstoneChallenges,
  evaluateDebugCase,
  fetchPublishedClassGallery,
  findFirstMistakeTurnIdx,
  parseShowcaseBatchInput,
  PvpRuleId,
  simulateCapstonePvp,
  simulateSquadRelay,
} from '../../game/capstone/capstoneEngine';
import { CodeTerminal } from '../CodeTerminal';
import { BattleLogPanel, BossStrategyCard, PvpBattleLogPanel } from './BattleInspector';
import { CapstoneArenaCanvas } from './CapstoneArenaCanvas';
import { CapstonePvpCanvas } from './CapstonePvpCanvas';

export interface ChallengesAndDebugViewProps {
  project: CapstoneProject;
  normalReport: CapstoneEvalReport;
  clearedMutators: BossMutatorId[];
  earnedMedalIds: string[];
  pvpWinsCount: number;
  solvedDebugIds: string[];
  onSolveDebug: (id: string) => void;
  onJumpToArenaTier: (tierIdx: number, mutator?: BossMutatorId) => void;
  onJumpToPvp: () => void;
  lang: Lang;
}

export const ChallengesAndDebugView: React.FC<ChallengesAndDebugViewProps> = ({
  project,
  normalReport,
  clearedMutators,
  earnedMedalIds,
  pvpWinsCount,
  solvedDebugIds,
  onSolveDebug,
  onJumpToArenaTier,
  onJumpToPvp,
  lang,
}) => {
  const [subTab, setSubTab] = useState<'challenges' | 'debug'>('challenges');
  const [caseIdx, setCaseIdx] = useState(0);
  const [codeByCase, setCodeByCase] = useState<Record<string, string>>(() =>
    Object.fromEntries(CAPSTONE_DEBUG_CASES.map((c) => [c.id, c.buggyCode])),
  );
  const [showHint, setShowHint] = useState(false);
  const [turnIdx, setTurnIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2 | 4>(1);
  const [pulseKey, setPulseKey] = useState(0);

  const turnDurationMs =
    speed === 0.5 ? 2100 : speed === 2 ? 680 : speed === 4 ? 260 : 1250;

  const challenges = useMemo(
    () =>
      evaluateCapstoneChallenges(
        project,
        normalReport,
        clearedMutators,
        earnedMedalIds,
        pvpWinsCount,
      ),
    [project, normalReport, clearedMutators, earnedMedalIds, pvpWinsCount],
  );
  const passedCount = challenges.filter((c) => c.passed).length;

  const activeCase = CAPSTONE_DEBUG_CASES[caseIdx] ?? CAPSTONE_DEBUG_CASES[0];
  const rawDebugCode = codeByCase[activeCase.id] ?? activeCase.buggyCode;
  const deferredDebugCode = useDeferredValue(rawDebugCode);
  const debugEval = useMemo(
    () => evaluateDebugCase(activeCase, deferredDebugCode),
    [activeCase, deferredDebugCode],
  );
  const activeBoss = CAPSTONE_BOSSES[activeCase.bossTierIdx] ?? CAPSTONE_BOSSES[0];
  const currentLog =
    debugEval.result.logs[turnIdx] ??
    debugEval.result.logs[debugEval.result.logs.length - 1] ??
    null;

  useEffect(() => {
    if (debugEval.passed && !solvedDebugIds.includes(activeCase.id)) {
      sound.missionClear();
      onSolveDebug(activeCase.id);
    }
  }, [debugEval.passed, activeCase.id, solvedDebugIds, onSolveDebug]);

  useEffect(() => {
    setTurnIdx(0);
    setPlaying(false);
    setShowHint(false);
  }, [activeCase.id]);

  useEffect(() => {
    setTurnIdx((i) => Math.min(i, Math.max(0, debugEval.result.logs.length - 1)));
  }, [debugEval.result.logs.length]);

  useEffect(() => {
    if (!playing) return;
    if (turnIdx >= debugEval.result.logs.length - 1) {
      setPlaying(false);
      return;
    }
    const tid = window.setTimeout(() => {
      setTurnIdx((i) => Math.min(debugEval.result.logs.length - 1, i + 1));
      setPulseKey((k) => k + 1);
    }, turnDurationMs);
    return () => window.clearTimeout(tid);
  }, [playing, turnIdx, debugEval.result.logs.length, turnDurationMs]);

  return (
    <main className="capstone-activities-shell">
      <div className="capstone-activities-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'challenges'}
          className={`capstone-act-tab ${subTab === 'challenges' ? 'active' : ''}`}
          onClick={() => {
            sound.click();
            setSubTab('challenges');
          }}
        >
          <Trophy size={14} />
          <span>
            {lang === 'zh-Hant'
              ? `8 項特戰勳章 (${passedCount}/8)`
              : `8 Special Medals (${passedCount}/8)`}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'debug'}
          className={`capstone-act-tab ${subTab === 'debug' ? 'active' : ''}`}
          onClick={() => {
            sound.click();
            setSubTab('debug');
          }}
        >
          <Bug size={14} />
          <span>
            {lang === 'zh-Hant'
              ? `抓蟲診所 (${solvedDebugIds.length}/${CAPSTONE_DEBUG_CASES.length})`
              : `Debug Clinic (${solvedDebugIds.length}/${CAPSTONE_DEBUG_CASES.length})`}
          </span>
        </button>
      </div>

      {subTab === 'challenges' ? (
        <section className="capstone-challenges-panel">
          <div className="capstone-card">
            <div className="capstone-card-head">
              <span className="mono">
                {lang === 'zh-Hant'
                  ? 'CAPSTONE MEDALS // 永久解鎖，切換戰術槽也不會消失'
                  : 'CAPSTONE MEDALS // PERMANENT ACCOUNT BADGES'}
              </span>
              <span className="capstone-hint-tag mono">
                {passedCount} / 8 {lang === 'zh-Hant' ? '已達成' : 'EARNED'}
              </span>
            </div>

            <div className="capstone-challenge-grid">
              {challenges.map((ch) => (
                <article
                  key={ch.id}
                  className={`capstone-challenge-card ${ch.passed ? 'passed' : ''}`}
                >
                  <div className="capstone-ch-head">
                    <strong>{t(ch.title, lang)}</strong>
                    <span className={`capstone-result-badge mono ${ch.passed ? 'won' : 'lost'}`}>
                      {ch.passedNow
                        ? lang === 'zh-Hant'
                          ? '✓ 已達成'
                          : '✓ PASSED'
                        : ch.passed
                          ? lang === 'zh-Hant'
                            ? '✓ 已永久解鎖'
                            : '✓ UNLOCKED'
                          : lang === 'zh-Hant'
                            ? '未完成'
                            : 'LOCKED'}
                    </span>
                  </div>
                  <p>{t(ch.desc, lang)}</p>
                  <div className="capstone-ch-foot">
                    <span className="mono capstone-ch-prog">{t(ch.progress, lang)}</span>
                    <button
                      type="button"
                      className="capstone-pb-btn"
                      onClick={() => {
                        sound.click();
                        if (ch.targetStep === 'pvp') {
                          onJumpToPvp();
                        } else {
                          onJumpToArenaTier(ch.targetTierIdx, ch.targetMutator);
                        }
                      }}
                    >
                      <span>
                        {ch.targetStep === 'pvp'
                          ? lang === 'zh-Hant'
                            ? '前往 1v1 擂台'
                            : 'Go 1v1 Arena'
                          : lang === 'zh-Hant'
                            ? '前往實戰'
                            : 'Go Arena'}
                      </span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <section className="capstone-debug-grid">
          <div className="capstone-left-pane">
            <div className="capstone-case-tabs" role="tablist">
              {CAPSTONE_DEBUG_CASES.map((c, idx) => {
                const isSolved = solvedDebugIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={caseIdx === idx}
                    className={`capstone-case-btn mono ${caseIdx === idx ? 'active' : ''} ${isSolved ? 'solved' : ''}`}
                    onClick={() => {
                      sound.click();
                      setCaseIdx(idx);
                    }}
                  >
                    <span>{c.num}</span>
                    {isSolved && <Check size={13} />}
                  </button>
                );
              })}
            </div>

            <CapstoneArenaCanvas
              mechName={activeCase.num}
              accent={debugEval.passed ? 'lime' : 'amber'}
              boss={activeBoss}
              turnLog={currentLog}
              won={debugEval.result.won && turnIdx >= debugEval.result.logs.length - 1}
              pulseKey={pulseKey}
              turnDurationMs={turnDurationMs}
              playing={playing}
              mutator={activeCase.mutator ?? 'none'}
              lang={lang}
            />

            <div className="capstone-playback-bar">
              <button
                type="button"
                className="capstone-pb-btn"
                disabled={turnIdx <= 0}
                onClick={() => {
                  setPlaying(false);
                  setTurnIdx((i) => Math.max(0, i - 1));
                  setPulseKey((k) => k + 1);
                }}
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                className="capstone-pb-btn primary"
                onClick={() => {
                  if (playing) setPlaying(false);
                  else {
                    if (turnIdx >= debugEval.result.logs.length - 1) setTurnIdx(0);
                    setPlaying(true);
                    setPulseKey((k) => k + 1);
                  }
                }}
              >
                {playing ? <Pause size={14} /> : <Play size={14} />}
                <span>
                  {playing
                    ? lang === 'zh-Hant'
                      ? '暫停'
                      : 'Pause'
                    : lang === 'zh-Hant'
                      ? '播放實戰驗證'
                      : 'Play Check'}
                </span>
              </button>
              <button
                type="button"
                className="capstone-pb-btn"
                disabled={turnIdx >= debugEval.result.logs.length - 1}
                onClick={() => {
                  setPlaying(false);
                  setTurnIdx((i) => Math.min(debugEval.result.logs.length - 1, i + 1));
                  setPulseKey((k) => k + 1);
                }}
              >
                <ChevronRight size={15} />
              </button>
              <button
                type="button"
                className="capstone-pb-btn capstone-speed-btn mono"
                onClick={() => {
                  sound.click();
                  setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : s === 4 ? 0.5 : 1));
                }}
              >
                {speed}x
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0, debugEval.result.logs.length - 1)}
                value={turnIdx}
                onChange={(e) => {
                  setPlaying(false);
                  setTurnIdx(Number(e.target.value));
                  setPulseKey((k) => k + 1);
                }}
                aria-label="Debug turn scrubber"
              />
              <span className="mono capstone-turn-readout">
                T{currentLog?.turn ?? 0}/{debugEval.result.logs.length}
              </span>
            </div>

            <BattleLogPanel
              result={debugEval.result}
              nodes={[]}
              turnIdx={turnIdx}
              onSelectTurn={(idx) => {
                sound.click();
                setPlaying(false);
                setTurnIdx(idx);
                setPulseKey((k) => k + 1);
              }}
              lang={lang}
            />

            <BossStrategyCard
              boss={activeBoss}
              activeResult={debugEval.result}
              currentTurn={currentLog?.turn ?? 1}
              onSelectTurn={(idx) => {
                sound.click();
                setPlaying(false);
                setTurnIdx(idx);
                setPulseKey((k) => k + 1);
              }}
              mutator={activeCase.mutator ?? 'none'}
              lang={lang}
              compact
            />
          </div>

          <div className="capstone-right-pane">
            <div className="capstone-card">
              <div className="capstone-card-head">
                <span className="mono">{activeCase.num} · {t(activeCase.title, lang)}</span>
                <span className={`capstone-result-badge mono ${debugEval.passed ? 'won' : 'lost'}`}>
                  {debugEval.passed
                    ? lang === 'zh-Hant'
                      ? '✓ 修復通過'
                      : '✓ FIXED'
                    : lang === 'zh-Hant'
                      ? '待修復'
                      : 'NEEDS FIX'}
                </span>
              </div>
              <p className="capstone-debug-text">
                <strong>{lang === 'zh-Hant' ? '症狀：' : 'Symptom: '}</strong>
                {t(activeCase.symptom, lang)}
              </p>
              <p className="capstone-debug-text">
                <strong>{lang === 'zh-Hant' ? '通關目標：' : 'Goal: '}</strong>
                {t(activeCase.goal, lang)}
              </p>

              <div className="capstone-debug-actions">
                <button
                  type="button"
                  className="tac-btn ghost"
                  onClick={() => {
                    sound.click();
                    setCodeByCase((prev) => ({
                      ...prev,
                      [activeCase.id]: activeCase.buggyCode,
                    }));
                    setTurnIdx(0);
                    setPulseKey((k) => k + 1);
                  }}
                >
                  <RotateCcw size={13} />
                  <span>{lang === 'zh-Hant' ? '重設壞掉程式碼' : 'Reset Buggy Code'}</span>
                </button>
                <button
                  type="button"
                  className="tac-btn ghost"
                  onClick={() => {
                    sound.click();
                    setPlaying(false);
                    setTurnIdx(findFirstMistakeTurnIdx(debugEval.result));
                    setPulseKey((k) => k + 1);
                  }}
                >
                  <Crosshair size={13} />
                  <span>{lang === 'zh-Hant' ? '🎯 跳到翻車點' : '🎯 Jump to Mistake'}</span>
                </button>
                <button
                  type="button"
                  className="tac-btn ghost"
                  onClick={() => {
                    sound.click();
                    setShowHint((h) => !h);
                  }}
                >
                  <HelpCircle size={13} />
                  <span>{showHint ? (lang === 'zh-Hant' ? '隱藏提示' : 'Hide Hint') : lang === 'zh-Hant' ? '查看提示' : 'Show Hint'}</span>
                </button>
              </div>

              {showHint && (
                <div className="capstone-diagnosis won">
                  <span>{t(activeCase.hint, lang)}</span>
                </div>
              )}

              {debugEval.result.error && (
                <div className="deck-feedback danger">
                  <span>
                    Line {debugEval.result.error.line}: {debugEval.result.error.message}
                  </span>
                </div>
              )}
            </div>

            <CodeTerminal
              value={rawDebugCode}
              starterCode={activeCase.buggyCode}
              lang={lang}
              onChange={(next) =>
                setCodeByCase((prev) => ({
                  ...prev,
                  [activeCase.id]: next,
                }))
              }
            />
          </div>
        </section>
      )}
    </main>
  );
};

export interface PvpDuelViewProps {
  project: CapstoneProject;
  onChangeCode: (nextCode: string) => void;
  starterCode: string;
  loadoutBar?: React.ReactNode;
  squadProjects?: Array<{
    slotId: CapstoneLoadoutSlotId;
    label: string;
    project: CapstoneProject;
  }>;
  initialRival?: CapstoneProject | null;
  onBeatRivals?: (beatenNames: string[]) => void;
  onBackToCode: () => void;
  lang: Lang;
}

export const PvpDuelView: React.FC<PvpDuelViewProps> = ({
  project,
  onChangeCode,
  starterCode,
  loadoutBar,
  squadProjects,
  initialRival,
  onBeatRivals,
  onBackToCode,
  lang,
}) => {
  const rivals = useMemo(() => createCapstoneRivals(lang), [lang]);
  const relayAiSquads = useMemo(() => createRelayAiSquads(lang), [lang]);
  const [pvpMode, setPvpMode] = useState<'duel' | 'relay'>('duel');
  const [pvpRule, setPvpRule] = useState<PvpRuleId>('standard');
  const [classmates, setClassmates] = useState<CapstoneProject[]>([]);
  const [customRival, setCustomRival] = useState<CapstoneProject | null>(initialRival ?? null);
  const [selectedIdx, setSelectedIdx] = useState(() => (initialRival ? rivals.length : 0));
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [turnIdx, setTurnIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<0.5 | 1 | 2 | 4>(1);
  const [pulseKey, setPulseKey] = useState(0);
  const [showRivalCode, setShowRivalCode] = useState(false);

  // 3v3 Squad Relay State
  const [squadOrder, setSquadOrder] = useState<CapstoneLoadoutSlotId[]>(['main', 'trial', 'pvp']);
  const [relayEnemyId, setRelayEnemyId] = useState<string>('iron-line');
  const [customEnemyText, setCustomEnemyText] = useState('');
  const [customEnemySquad, setCustomEnemySquad] = useState<CapstoneProject[] | null>(null);
  const [relayBoutIdx, setRelayBoutIdx] = useState(0);

  const turnDurationMs = speed === 0.5 ? 2100 : speed === 2 ? 680 : speed === 4 ? 260 : 1250;

  useEffect(() => {
    let active = true;
    fetchPublishedClassGallery().then((pub) => {
      if (!active || pub.entries.length === 0) return;
      setClassmates(pub.entries.map((e) => e.project));
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!initialRival) return;
    setCustomRival(initialRival);
    setSelectedIdx(rivals.length + classmates.length);
  }, [initialRival, rivals.length, classmates.length]);

  const deferredCode = useDeferredValue(project.code);
  const simProject = useMemo(
    () => (deferredCode === project.code ? project : { ...project, code: deferredCode }),
    [project, deferredCode],
  );

  // Live 5-Rival Gym Gauntlet evaluation (honors active PvP rule)
  const rivalMatchups = useMemo(
    () =>
      rivals.map((r) => ({
        rival: r,
        result: simulateCapstonePvp(simProject, r, { rule: pvpRule }),
      })),
    [rivals, simProject, pvpRule],
  );
  const beatenRivals = useMemo(
    () => rivalMatchups.filter((m) => m.result.winner === 'left').map((m) => m.rival.mechName),
    [rivalMatchups],
  );
  const lastReportedRef = useRef('');
  useEffect(() => {
    const sig = beatenRivals.join(',');
    if (sig && sig !== lastReportedRef.current) {
      lastReportedRef.current = sig;
      onBeatRivals?.(beatenRivals);
    }
  }, [beatenRivals, onBeatRivals]);

  const opponents = useMemo(
    () => [
      ...rivals,
      ...classmates,
      ...(customRival ? [customRival] : []),
    ],
    [rivals, classmates, customRival],
  );
  const opponent = opponents[selectedIdx] ?? opponents[0];

  const duelResult = useMemo(
    () => simulateCapstonePvp(simProject, opponent, { rule: pvpRule }),
    [simProject, opponent, pvpRule],
  );

  // 3v3 Squad Relay Calculation
  const orderedBlueSquad = useMemo(() => {
    const fallback: Array<{ slotId: CapstoneLoadoutSlotId; label: string; project: CapstoneProject }> = [
      { slotId: 'main', label: 'A', project: simProject },
      { slotId: 'trial', label: 'B', project: simProject },
      { slotId: 'pvp', label: 'C', project: simProject },
    ];
    const source = squadProjects && squadProjects.length === 3 ? squadProjects : fallback;
    const byId = new Map(source.map((s) => [s.slotId, s]));
    return squadOrder
      .map((id) => byId.get(id) ?? source[0])
      .map((item) => ({
        ...item,
        project: {
          ...item.project,
          mechName: `${item.project.mechName} [${item.slotId === 'main' ? 'A' : item.slotId === 'trial' ? 'B' : 'C'}]`,
        },
      }));
  }, [squadProjects, squadOrder, simProject]);

  const activeRedSquad = useMemo(() => {
    if (relayEnemyId === 'custom' && customEnemySquad && customEnemySquad.length > 0) {
      return customEnemySquad;
    }
    return (
      relayAiSquads.find((s) => s.id === relayEnemyId)?.squad ??
      relayAiSquads[0].squad
    );
  }, [relayEnemyId, customEnemySquad, relayAiSquads]);

  const relayResult = useMemo(
    () =>
      simulateSquadRelay(
        orderedBlueSquad.map((s) => s.project),
        activeRedSquad,
        pvpRule,
      ),
    [orderedBlueSquad, activeRedSquad, pvpRule],
  );

  const activeRelayBout =
    relayResult.bouts[relayBoutIdx] ?? relayResult.bouts[0] ?? null;
  const displayedLeft =
    pvpMode === 'relay' && activeRelayBout
      ? orderedBlueSquad[activeRelayBout.leftSlotIdx]?.project ?? simProject
      : simProject;
  const displayedRight =
    pvpMode === 'relay' && activeRelayBout
      ? activeRedSquad[activeRelayBout.rightSlotIdx] ?? opponent
      : opponent;
  const displayedResult =
    pvpMode === 'relay' && activeRelayBout ? activeRelayBout.result : duelResult;

  const opponentReport = useMemo(
    () => evaluateCapstoneAllBosses(opponent.code, opponent.nodes),
    [opponent.code, opponent.nodes],
  );
  const opponentStyle = useMemo(
    () => classifyMechaStyle(opponent, opponentReport),
    [opponent, opponentReport],
  );
  const currentLog =
    displayedResult.logs[turnIdx] ??
    displayedResult.logs[displayedResult.logs.length - 1] ??
    null;

  useEffect(() => {
    setTurnIdx(0);
    setPlaying(true);
    setPulseKey((k) => k + 1);
  }, [opponent.mechName, simProject.code, pvpRule, pvpMode, relayBoutIdx, relayEnemyId]);

  useEffect(() => {
    setRelayBoutIdx(0);
  }, [squadOrder, relayEnemyId, pvpRule]);

  useEffect(() => {
    setShowRivalCode(false);
  }, [opponent.mechName]);

  useEffect(() => {
    if (!playing) return;
    if (turnIdx >= displayedResult.logs.length - 1) {
      setPlaying(false);
      return;
    }
    const tid = window.setTimeout(() => {
      setTurnIdx((i) => Math.min(displayedResult.logs.length - 1, i + 1));
      setPulseKey((k) => k + 1);
    }, turnDurationMs);
    return () => window.clearTimeout(tid);
  }, [playing, turnIdx, displayedResult.logs.length, turnDurationMs]);

  const handleMoveSquad = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= squadOrder.length) return;
    sound.click();
    const copy = [...squadOrder];
    const [picked] = copy.splice(idx, 1);
    copy.splice(target, 0, picked);
    setSquadOrder(copy);
  };

  const handleLoadRelaySquad = () => {
    const parsed = parseShowcaseBatchInput(customEnemyText);
    if (parsed.entries.length === 0) {
      sound.hitError();
      return;
    }
    sound.breachSuccess();
    setCustomEnemySquad(parsed.entries.slice(0, 3).map((e) => e.project));
    setRelayEnemyId('custom');
    setRelayBoutIdx(0);
  };

  const handleRandomRule = () => {
    sound.click();
    const others = CAPSTONE_PVP_RULES.filter((r) => r.id !== pvpRule);
    const pick = others[Math.floor(Math.random() * others.length)] ?? CAPSTONE_PVP_RULES[0];
    setPvpRule(pick.id);
  };

  const handleLoadUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    const batch = parseShowcaseBatchInput(trimmed);
    const decoded = batch.entries[0]?.project ?? decodeShowcasePayload(trimmed);
    if (!decoded) {
      sound.hitError();
      setUrlError(
        lang === 'zh-Hant'
          ? '無法解析該 ?showcase= 展示連結，請確認複製完整網址。'
          : 'Could not decode ?showcase= link.',
      );
      return;
    }
    sound.breachSuccess();
    setUrlError(null);
    setCustomRival(decoded);
    setSelectedIdx(rivals.length + classmates.length);
    setUrlInput('');
  };

  return (
    <main className="capstone-activities-shell">
      <div className="capstone-activities-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={pvpMode === 'duel'}
          className={`capstone-act-tab ${pvpMode === 'duel' ? 'active' : ''}`}
          onClick={() => {
            sound.click();
            setPvpMode('duel');
          }}
        >
          <Swords size={14} />
          <span>{lang === 'zh-Hant' ? '⚔️ 1v1 單挑 (5 AI 道館)' : '⚔️ 1v1 Duel (5 AI Gym)'}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={pvpMode === 'relay'}
          className={`capstone-act-tab ${pvpMode === 'relay' ? 'active' : ''}`}
          onClick={() => {
            sound.click();
            setPvpMode('relay');
          }}
        >
          <Shield size={14} />
          <span>{lang === 'zh-Hant' ? '🛡️ 3v3 戰隊車輪戰' : '🛡️ 3v3 Squad Relay'}</span>
        </button>
      </div>

      {/* 4 PvP Rule Variant Bar + Random Dice */}
      <div className="capstone-card capstone-pvp-bar">
        <div className="capstone-card-head">
          <span className="mono">
            <Swords size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            {pvpMode === 'relay'
              ? lang === 'zh-Hant'
                ? '3V3 KOF SQUAD RELAY // 勝者留場 (+15 HP 維修) · 派 A/B/C 三槽出征！'
                : '3V3 KOF SQUAD RELAY // WINNER STAYS ON (+15 HP PIT REPAIR)'
              : lang === 'zh-Hant'
                ? `🥊 5 關 AI 道館制霸 (${beatenRivals.length}/5) // 挑戰 AI 或老師同學`
                : `🥊 5-RIVAL AI GYM (${beatenRivals.length}/5) // CHALLENGE AI OR CLASSMATES`}
          </span>
          <button type="button" className="tac-btn ghost" onClick={onBackToCode}>
            <span>{lang === 'zh-Hant' ? '← 前往 Boss 實戰' : '← Boss Arena'}</span>
          </button>
        </div>

        <div className="capstone-rule-bar" role="radiogroup" aria-label="PvP combat rules">
          <span className="capstone-sublabel mono">
            {lang === 'zh-Hant' ? '賽制變化：' : 'RULE:'}
          </span>
          {CAPSTONE_PVP_RULES.map((ruleSpec) => (
            <button
              key={ruleSpec.id}
              type="button"
              role="radio"
              aria-checked={pvpRule === ruleSpec.id}
              className={`capstone-mutator-pill ${pvpRule === ruleSpec.id ? 'active' : ''}`}
              onClick={() => {
                sound.click();
                setPvpRule(ruleSpec.id);
              }}
              title={t(ruleSpec.desc, lang)}
            >
              <span className="mono">{t(ruleSpec.badge, lang)}</span>
            </button>
          ))}
          <button
            type="button"
            className="capstone-pb-btn mono"
            onClick={handleRandomRule}
            title={lang === 'zh-Hant' ? '隨機抽一種對戰賽制！' : 'Roll random PvP rule'}
          >
            <Dices size={13} />
            <span>{lang === 'zh-Hant' ? '🎲 隨機抽規則' : '🎲 Roll Rule'}</span>
          </button>
        </div>

        {pvpMode === 'duel' ? (
          <>
            {/* 5 AI Gym Rivals */}
            <div className="capstone-rival-chips" role="tablist" aria-label="AI Gym Rivals">
              {rivalMatchups.map(({ rival, result }, idx) => {
                const verdict =
                  result.winner === 'left'
                    ? 'win'
                    : result.winner === 'right'
                      ? 'loss'
                      : 'draw';
                return (
                  <button
                    key={`${rival.mechName}-${idx}`}
                    type="button"
                    role="tab"
                    aria-selected={selectedIdx === idx}
                    className={`capstone-case-btn capstone-gym-chip ${selectedIdx === idx ? 'active' : ''} ${verdict}`}
                    onClick={() => {
                      sound.click();
                      setSelectedIdx(idx);
                    }}
                  >
                    <div className="capstone-gym-top">
                      <strong className="mono">{rival.mechName}</strong>
                      <span className={`capstone-gym-pill mono ${verdict}`}>
                        {verdict === 'win'
                          ? lang === 'zh-Hant'
                            ? `勝 ${result.turnsUsed}T`
                            : `W ${result.turnsUsed}T`
                          : verdict === 'loss'
                            ? lang === 'zh-Hant'
                              ? `敗 ${result.turnsUsed}T`
                              : `L ${result.turnsUsed}T`
                            : lang === 'zh-Hant'
                              ? `平 ${result.turnsUsed}T`
                              : `D ${result.turnsUsed}T`}
                      </span>
                    </div>
                    <span className="capstone-rival-author">{rival.author}</span>
                  </button>
                );
              })}
            </div>

            {/* Published Classmates (when available) + Custom Rival */}
            {(classmates.length > 0 || customRival) && (
              <div className="capstone-classmates-row">
                <span className="mono capstone-sublabel">
                  {lang === 'zh-Hant' ? '🎓 班級公開名單 / 自訂對手：' : '🎓 Classmates / Custom:'}
                </span>
                <div className="capstone-rival-chips">
                  {classmates.map((cm, cIdx) => {
                    const idx = rivals.length + cIdx;
                    return (
                      <button
                        key={`${cm.mechName}-cm-${cIdx}`}
                        type="button"
                        className={`capstone-case-btn ${selectedIdx === idx ? 'active' : ''}`}
                        onClick={() => {
                          sound.click();
                          setSelectedIdx(idx);
                        }}
                      >
                        <strong className="mono">{cm.mechName}</strong>
                        <span className="capstone-rival-author">{cm.author}</span>
                      </button>
                    );
                  })}
                  {customRival && (
                    <button
                      type="button"
                      className={`capstone-case-btn ${selectedIdx === rivals.length + classmates.length ? 'active' : ''}`}
                      onClick={() => {
                        sound.click();
                        setSelectedIdx(rivals.length + classmates.length);
                      }}
                    >
                      <strong className="mono">{customRival.mechName}</strong>
                      <span className="capstone-rival-author">{customRival.author}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="capstone-url-row">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder={
                  lang === 'zh-Hant'
                    ? '貼上同學或老師的 ?showcase=... 展示連結，直接單挑…'
                    : 'Paste a teacher or classmate ?showcase=... URL to battle...'
                }
                aria-label="Classmate showcase URL"
              />
              <button type="button" className="tac-btn primary" onClick={handleLoadUrl}>
                <UserPlus size={14} />
                <span>{lang === 'zh-Hant' ? '載入對手' : 'Load Rival'}</span>
              </button>
            </div>
            {urlError && <div className="deck-feedback danger">{urlError}</div>}
          </>
        ) : (
          <div className="relay-setup-grid">
            <div className="relay-squad-col">
              <span className="mono capstone-sublabel">
                {lang === 'zh-Hant'
                  ? '🔵 我方出戰順序（由 A/B/C 三個戰術槽組成，↑↓ 調整棒次）：'
                  : '🔵 Blue Squad Order (from Loadout Slots A/B/C):'}
              </span>
              <div className="relay-order-list">
                {orderedBlueSquad.map((item, idx) => (
                  <div key={item.slotId} className="relay-order-row mono">
                    <span className="relay-seed">#{idx + 1}</span>
                    <strong>{item.label}</strong>
                    <span className="capstone-rival-author">{item.project.mechName}</span>
                    <div className="relay-order-btns">
                      <button
                        type="button"
                        className="capstone-pb-btn"
                        disabled={idx === 0}
                        onClick={() => handleMoveSquad(idx, -1)}
                        aria-label="Move earlier"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        className="capstone-pb-btn"
                        disabled={idx === orderedBlueSquad.length - 1}
                        onClick={() => handleMoveSquad(idx, 1)}
                        aria-label="Move later"
                      >
                        <ArrowDown size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="relay-squad-col">
              <span className="mono capstone-sublabel">
                {lang === 'zh-Hant'
                  ? '🔴 選擇對手戰隊（內建 AI 聯隊，或貼 1～3 份老師 ?showcase= 網址）：'
                  : '🔴 Red Squad (AI Teams or paste 1–3 showcase URLs):'}
              </span>
              <div className="capstone-rival-chips">
                {relayAiSquads.map((sq) => (
                  <button
                    key={sq.id}
                    type="button"
                    className={`capstone-case-btn ${relayEnemyId === sq.id ? 'active' : ''}`}
                    onClick={() => {
                      sound.click();
                      setRelayEnemyId(sq.id);
                    }}
                  >
                    <strong className="mono">{t(sq.name, lang)}</strong>
                    <span className="capstone-rival-author">{t(sq.desc, lang)}</span>
                  </button>
                ))}
                {customEnemySquad && (
                  <button
                    type="button"
                    className={`capstone-case-btn ${relayEnemyId === 'custom' ? 'active' : ''}`}
                    onClick={() => {
                      sound.click();
                      setRelayEnemyId('custom');
                    }}
                  >
                    <strong className="mono">
                      {lang === 'zh-Hant' ? '自訂對手戰隊' : 'Custom Squad'} ({customEnemySquad.length})
                    </strong>
                    <span className="capstone-rival-author">
                      {customEnemySquad.map((c) => c.mechName).join(' → ')}
                    </span>
                  </button>
                )}
              </div>
              <div className="capstone-url-row">
                <input
                  type="text"
                  value={customEnemyText}
                  onChange={(e) => setCustomEnemyText(e.target.value)}
                  placeholder={
                    lang === 'zh-Hant'
                      ? '貼上 1～3 條 ?showcase=... 連結（空白或逗號隔開）打師生 3v3！'
                      : 'Paste 1-3 ?showcase=... URLs (space-separated) for custom 3v3...'
                  }
                  aria-label="Custom enemy squad URLs"
                />
                <button type="button" className="tac-btn primary" onClick={handleLoadRelaySquad}>
                  <UserPlus size={14} />
                  <span>{lang === 'zh-Hant' ? '載入 3v3 對手' : 'Load Squad'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {pvpMode === 'relay' && (
        <section className="capstone-card relay-summary-card">
          <div className="capstone-card-head">
            <span className="mono">
              {relayResult.winner === 'left'
                ? lang === 'zh-Hant'
                  ? `🏆 我方 3v3 戰隊獲勝！（我方剩餘 ${relayResult.leftRemaining} 台機甲）`
                  : `🏆 BLUE SQUAD WINS! (${relayResult.leftRemaining} mech(s) left)`
                : relayResult.winner === 'right'
                  ? lang === 'zh-Hant'
                    ? `💀 敵方 3v3 戰隊獲勝（敵方剩餘 ${relayResult.rightRemaining} 台機甲）`
                    : `💀 RED SQUAD WINS (${relayResult.rightRemaining} mech(s) left)`
                  : lang === 'zh-Hant'
                    ? '⚖️ 雙方戰隊全部倒下平手！'
                    : '⚖️ SQUAD DRAW!'}
            </span>
            <span className="capstone-hint-tag mono">
              {relayResult.bouts.length} {lang === 'zh-Hant' ? '場交鋒' : 'BOUTS'}
            </span>
          </div>

          <div className="relay-bouts-row">
            {relayResult.bouts.map((b) => (
              <button
                key={b.boutIndex}
                type="button"
                className={`relay-bout-card ${relayBoutIdx === b.boutIndex ? 'active' : ''}`}
                onClick={() => {
                  sound.click();
                  setRelayBoutIdx(b.boutIndex);
                  setTurnIdx(0);
                  setPlaying(true);
                }}
              >
                <div className="relay-bout-top mono">
                  <span>BOUT #{b.boutIndex + 1}</span>
                  <span>{b.result.turnsUsed}T</span>
                </div>
                <div className="relay-bout-names mono">
                  <span className={b.result.winner === 'left' ? 'win' : ''}>
                    {b.result.leftName} ({b.leftStartHp}→{b.result.leftFinalHp})
                  </span>
                  <span className={b.result.winner === 'right' ? 'win' : ''}>
                    {b.result.rightName} ({b.rightStartHp}→{b.result.rightFinalHp})
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="capstone-pvp-workspace">
        {/* Left Column: Arena Canvas + Playback + Battle Log */}
        <section className="capstone-left-pane">
          <div className="capstone-card">
            <CapstonePvpCanvas
              left={displayedLeft}
              right={displayedRight}
              turnLog={currentLog}
              winner={displayedResult.winner}
              isFinalTurn={turnIdx >= displayedResult.logs.length - 1}
              pulseKey={pulseKey}
              turnDurationMs={turnDurationMs}
              playing={playing}
              rule={pvpRule}
              lang={lang}
            />

            <div className="capstone-playback-bar">
              <button
                type="button"
                className="capstone-pb-btn"
                disabled={turnIdx <= 0}
                onClick={() => {
                  setPlaying(false);
                  setTurnIdx((i) => Math.max(0, i - 1));
                  setPulseKey((k) => k + 1);
                }}
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                className="capstone-pb-btn primary"
                onClick={() => {
                  if (playing) setPlaying(false);
                  else {
                    if (turnIdx >= displayedResult.logs.length - 1) setTurnIdx(0);
                    setPlaying(true);
                    setPulseKey((k) => k + 1);
                  }
                }}
              >
                {playing ? <Pause size={14} /> : <Play size={14} />}
                <span>
                  {playing
                    ? lang === 'zh-Hant'
                      ? '暫停'
                      : 'Pause'
                    : lang === 'zh-Hant'
                      ? '播放 1v1 對決'
                      : 'Play 1v1'}
                </span>
              </button>
              <button
                type="button"
                className="capstone-pb-btn"
                disabled={turnIdx >= displayedResult.logs.length - 1}
                onClick={() => {
                  setPlaying(false);
                  setTurnIdx((i) => Math.min(displayedResult.logs.length - 1, i + 1));
                  setPulseKey((k) => k + 1);
                }}
              >
                <ChevronRight size={15} />
              </button>
              <button
                type="button"
                className="capstone-pb-btn capstone-speed-btn mono"
                onClick={() => {
                  sound.click();
                  setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : s === 4 ? 0.5 : 1));
                }}
              >
                {speed}x
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0, displayedResult.logs.length - 1)}
                value={turnIdx}
                onChange={(e) => {
                  setPlaying(false);
                  setTurnIdx(Number(e.target.value));
                  setPulseKey((k) => k + 1);
                }}
                aria-label="PvP turn scrubber"
              />
              <span className="mono capstone-turn-readout">
                T{currentLog?.turn ?? 0}/{displayedResult.logs.length}
              </span>
            </div>

            <PvpBattleLogPanel
              result={displayedResult}
              turnIdx={turnIdx}
              onSelectTurn={(idx) => {
                sound.click();
                setPlaying(false);
                setTurnIdx(idx);
                setPulseKey((k) => k + 1);
              }}
              lang={lang}
            />
          </div>
        </section>

        {/* Right Column: Opponent Scout Card + Live Counter CodeTerminal */}
        <section className="capstone-right-pane">
          <div className="capstone-card capstone-scout-card">
            <div className="capstone-card-head">
              <div>
                <span className="mono" style={{ color: '#f0f6ff', fontWeight: 700 }}>
                  {displayedRight.mechName}
                </span>
                <span className="capstone-scout-sub">{displayedRight.author}</span>
              </div>
              <span
                className={`capstone-result-badge mono ${
                  displayedResult.winner === 'left'
                    ? 'won'
                    : displayedResult.winner === 'right'
                      ? 'lost'
                      : ''
                }`}
              >
                {displayedResult.winner === 'left'
                  ? lang === 'zh-Hant'
                    ? `我方勝 (${displayedResult.turnsUsed}T)`
                    : `YOU WIN (${displayedResult.turnsUsed}T)`
                  : displayedResult.winner === 'right'
                    ? lang === 'zh-Hant'
                      ? `對手勝 (${displayedResult.turnsUsed}T)`
                      : `RIVAL WINS (${displayedResult.turnsUsed}T)`
                    : lang === 'zh-Hant'
                      ? `平手 (${displayedResult.turnsUsed}T)`
                      : `DRAW (${displayedResult.turnsUsed}T)`}
              </span>
            </div>

            <div className="capstone-scout-badges">
              <span className="sg-style-badge mono">{t(opponentStyle.badge, lang)}</span>
              <span className="capstone-hint-tag mono">
                BOSS {opponentReport.rank} · {opponentReport.totalScore} PTS
              </span>
            </div>

            {displayedRight.pitch && <p className="capstone-debug-text">{displayedRight.pitch}</p>}

            <div className="capstone-debug-actions">
              <button
                type="button"
                className="tac-btn ghost"
                onClick={() => {
                  sound.click();
                  setShowRivalCode((s) => !s);
                }}
              >
                {showRivalCode ? <EyeOff size={13} /> : <Eye size={13} />}
                <span>
                  {showRivalCode
                    ? lang === 'zh-Hant'
                      ? '隱藏對手程式碼'
                      : 'Hide Rival Java'
                    : lang === 'zh-Hant'
                      ? '🔍 檢視對手 Java 邏輯'
                      : '🔍 Inspect Rival Java'}
                </span>
              </button>
            </div>

            {showRivalCode && (
              <CodeTerminal
                value={displayedRight.code}
                readOnly
                lang={lang}
                onChange={() => {}}
              />
            )}
          </div>

          {loadoutBar}

          <div className="capstone-card">
            <div className="capstone-card-head">
              <span className="mono">
                {lang === 'zh-Hant'
                  ? '即時改寫 1v1 反制程式（左側戰局與 5 道館同步重算）'
                  : 'LIVE 1V1 COUNTER EDITOR'}
              </span>
            </div>
            <CodeTerminal
              value={project.code}
              starterCode={starterCode}
              lang={lang}
              onChange={onChangeCode}
            />
            {displayedResult.leftError && (
              <div className="deck-feedback danger" style={{ marginTop: 8 }}>
                <span>
                  Line {displayedResult.leftError.line}: {displayedResult.leftError.message}
                </span>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
};
