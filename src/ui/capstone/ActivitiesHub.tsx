import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bug,
  Check,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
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
  CapstoneEvalReport,
  CapstoneProject,
  classifyMechaStyle,
  createCapstoneRivals,
  decodeShowcasePayload,
  evaluateCapstoneAllBosses,
  evaluateCapstoneChallenges,
  evaluateDebugCase,
  fetchPublishedClassGallery,
  findFirstMistakeTurnIdx,
  parseShowcaseBatchInput,
  simulateCapstonePvp,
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
  initialRival,
  onBeatRivals,
  onBackToCode,
  lang,
}) => {
  const rivals = useMemo(() => createCapstoneRivals(lang), [lang]);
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

  // Live 5-Rival Gym Gauntlet evaluation
  const rivalMatchups = useMemo(
    () =>
      rivals.map((r) => ({
        rival: r,
        result: simulateCapstonePvp(simProject, r),
      })),
    [rivals, simProject],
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
    () => simulateCapstonePvp(simProject, opponent),
    [simProject, opponent],
  );
  const opponentReport = useMemo(
    () => evaluateCapstoneAllBosses(opponent.code, opponent.nodes),
    [opponent.code, opponent.nodes],
  );
  const opponentStyle = useMemo(
    () => classifyMechaStyle(opponent, opponentReport),
    [opponent, opponentReport],
  );
  const currentLog =
    duelResult.logs[turnIdx] ?? duelResult.logs[duelResult.logs.length - 1] ?? null;

  useEffect(() => {
    setTurnIdx(0);
    setPlaying(true);
    setPulseKey((k) => k + 1);
  }, [opponent.mechName, simProject.code]);

  useEffect(() => {
    setShowRivalCode(false);
  }, [opponent.mechName]);

  useEffect(() => {
    if (!playing) return;
    if (turnIdx >= duelResult.logs.length - 1) {
      setPlaying(false);
      return;
    }
    const tid = window.setTimeout(() => {
      setTurnIdx((i) => Math.min(duelResult.logs.length - 1, i + 1));
      setPulseKey((k) => k + 1);
    }, turnDurationMs);
    return () => window.clearTimeout(tid);
  }, [playing, turnIdx, duelResult.logs.length, turnDurationMs]);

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
      <div className="capstone-card capstone-pvp-bar">
        <div className="capstone-card-head">
          <span className="mono">
            <Swords size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            {lang === 'zh-Hant'
              ? `🥊 5 關 AI 道館制霸 (${beatenRivals.length}/5) // 挑戰 AI 或全班同學`
              : `🥊 5-RIVAL AI GYM (${beatenRivals.length}/5) // CHALLENGE AI OR CLASSMATES`}
          </span>
          <button type="button" className="tac-btn ghost" onClick={onBackToCode}>
            <span>{lang === 'zh-Hant' ? '← 前往 Boss 實戰' : '← Boss Arena'}</span>
          </button>
        </div>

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
                ? '貼上同學的 ?showcase=... 展示連結，直接跟他設計的機甲單挑…'
                : 'Paste a classmate ?showcase=... URL to battle their mecha...'
            }
            aria-label="Classmate showcase URL"
          />
          <button type="button" className="tac-btn primary" onClick={handleLoadUrl}>
            <UserPlus size={14} />
            <span>{lang === 'zh-Hant' ? '載入對手' : 'Load Rival'}</span>
          </button>
        </div>
        {urlError && <div className="deck-feedback danger">{urlError}</div>}
      </div>

      <div className="capstone-pvp-workspace">
        {/* Left Column: Arena Canvas + Playback + Battle Log */}
        <section className="capstone-left-pane">
          <div className="capstone-card">
            <CapstonePvpCanvas
              left={simProject}
              right={opponent}
              turnLog={currentLog}
              winner={duelResult.winner}
              isFinalTurn={turnIdx >= duelResult.logs.length - 1}
              pulseKey={pulseKey}
              turnDurationMs={turnDurationMs}
              playing={playing}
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
                    if (turnIdx >= duelResult.logs.length - 1) setTurnIdx(0);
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
                disabled={turnIdx >= duelResult.logs.length - 1}
                onClick={() => {
                  setPlaying(false);
                  setTurnIdx((i) => Math.min(duelResult.logs.length - 1, i + 1));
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
                max={Math.max(0, duelResult.logs.length - 1)}
                value={turnIdx}
                onChange={(e) => {
                  setPlaying(false);
                  setTurnIdx(Number(e.target.value));
                  setPulseKey((k) => k + 1);
                }}
                aria-label="PvP turn scrubber"
              />
              <span className="mono capstone-turn-readout">
                T{currentLog?.turn ?? 0}/{duelResult.logs.length}
              </span>
            </div>

            <PvpBattleLogPanel
              result={duelResult}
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
                  {opponent.mechName}
                </span>
                <span className="capstone-scout-sub">{opponent.author}</span>
              </div>
              <span
                className={`capstone-result-badge mono ${
                  duelResult.winner === 'left'
                    ? 'won'
                    : duelResult.winner === 'right'
                      ? 'lost'
                      : ''
                }`}
              >
                {duelResult.winner === 'left'
                  ? lang === 'zh-Hant'
                    ? `我方勝 (${duelResult.turnsUsed}T)`
                    : `YOU WIN (${duelResult.turnsUsed}T)`
                  : duelResult.winner === 'right'
                    ? lang === 'zh-Hant'
                      ? `對手勝 (${duelResult.turnsUsed}T)`
                      : `RIVAL WINS (${duelResult.turnsUsed}T)`
                    : lang === 'zh-Hant'
                      ? `平手 (${duelResult.turnsUsed}T)`
                      : `DRAW (${duelResult.turnsUsed}T)`}
              </span>
            </div>

            <div className="capstone-scout-badges">
              <span className="sg-style-badge mono">{t(opponentStyle.badge, lang)}</span>
              <span className="capstone-hint-tag mono">
                BOSS {opponentReport.rank} · {opponentReport.totalScore} PTS
              </span>
            </div>

            {opponent.pitch && <p className="capstone-debug-text">{opponent.pitch}</p>}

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
                value={opponent.code}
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
            {duelResult.leftError && (
              <div className="deck-feedback danger" style={{ marginTop: 8 }}>
                <span>
                  Line {duelResult.leftError.line}: {duelResult.leftError.message}
                </span>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
};
