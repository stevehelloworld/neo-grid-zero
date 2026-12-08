import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bug,
  Check,
  ChevronLeft,
  ChevronRight,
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
  createCapstoneRivals,
  decodeShowcasePayload,
  evaluateCapstoneChallenges,
  evaluateDebugCase,
  parseShowcaseBatchInput,
  simulateCapstonePvp,
} from '../../game/capstone/capstoneEngine';
import { CodeTerminal } from '../CodeTerminal';
import { BattleLogPanel, PvpBattleLogPanel } from './BattleInspector';
import { CapstoneArenaCanvas } from './CapstoneArenaCanvas';
import { CapstonePvpCanvas } from './CapstonePvpCanvas';

export interface ChallengesAndDebugViewProps {
  project: CapstoneProject;
  normalReport: CapstoneEvalReport;
  clearedMutators: BossMutatorId[];
  solvedDebugIds: string[];
  onSolveDebug: (id: string) => void;
  onJumpToArenaTier: (tierIdx: number) => void;
  lang: Lang;
}

export const ChallengesAndDebugView: React.FC<ChallengesAndDebugViewProps> = ({
  project,
  normalReport,
  clearedMutators,
  solvedDebugIds,
  onSolveDebug,
  onJumpToArenaTier,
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
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [pulseKey, setPulseKey] = useState(0);

  const turnDurationMs = speed === 0.5 ? 2100 : speed === 2 ? 680 : 1250;

  const challenges = useMemo(
    () => evaluateCapstoneChallenges(project, normalReport, clearedMutators),
    [project, normalReport, clearedMutators],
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
              ? `6 項特戰勳章 (${passedCount}/6)`
              : `6 Special Medals (${passedCount}/6)`}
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
                  ? 'CAPSTONE MEDALS // 全破 Boss 後的進階限制挑戰'
                  : 'CAPSTONE MEDALS // CONSTRAINT CHALLENGES'}
              </span>
              <span className="capstone-hint-tag mono">
                {passedCount} / 6 {lang === 'zh-Hant' ? '已達成' : 'EARNED'}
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
                      {ch.passed
                        ? lang === 'zh-Hant'
                          ? '✓ 已達成'
                          : '✓ PASSED'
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
                        onJumpToArenaTier(ch.targetTierIdx);
                      }}
                    >
                      <span>{lang === 'zh-Hant' ? '前往實戰' : 'Go Arena'}</span>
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
                  setSpeed((s) => (s === 1 ? 2 : s === 2 ? 0.5 : 1));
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
  onBackToCode: () => void;
  lang: Lang;
}

export const PvpDuelView: React.FC<PvpDuelViewProps> = ({
  project,
  onBackToCode,
  lang,
}) => {
  const rivals = useMemo(() => createCapstoneRivals(lang), [lang]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [customRival, setCustomRival] = useState<CapstoneProject | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [turnIdx, setTurnIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<0.5 | 1 | 2 | 4>(1);
  const [pulseKey, setPulseKey] = useState(0);

  const turnDurationMs = speed === 0.5 ? 2100 : speed === 2 ? 680 : speed === 4 ? 260 : 1250;

  const opponents = useMemo(
    () => (customRival ? [...rivals, customRival] : rivals),
    [rivals, customRival],
  );
  const opponent = opponents[selectedIdx] ?? opponents[0];

  const duelResult = useMemo(
    () => simulateCapstonePvp(project, opponent),
    [project, opponent],
  );
  const currentLog =
    duelResult.logs[turnIdx] ?? duelResult.logs[duelResult.logs.length - 1] ?? null;

  useEffect(() => {
    setTurnIdx(0);
    setPlaying(true);
    setPulseKey((k) => k + 1);
  }, [opponent.mechName, project.code]);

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
    setSelectedIdx(rivals.length);
    setUrlInput('');
  };

  return (
    <main className="capstone-activities-shell">
      <div className="capstone-card capstone-pvp-bar">
        <div className="capstone-card-head">
          <span className="mono">
            <Swords size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            {lang === 'zh-Hant'
              ? '1V1 MECHA ARENA // 選擇 AI 對手或貼上同學 ?showcase= 網址開戰'
              : '1V1 MECHA ARENA // CHALLENGE AI RIVALS OR CLASSMATES'}
          </span>
          <button type="button" className="tac-btn ghost" onClick={onBackToCode}>
            <span>{lang === 'zh-Hant' ? '← 回寫程式調校反制' : '← Tune Counter Strategy'}</span>
          </button>
        </div>

        <div className="capstone-rival-chips" role="tablist">
          {opponents.map((opp, idx) => (
            <button
              key={`${opp.mechName}-${idx}`}
              type="button"
              role="tab"
              aria-selected={selectedIdx === idx}
              className={`capstone-case-btn ${selectedIdx === idx ? 'active' : ''}`}
              onClick={() => {
                sound.click();
                setSelectedIdx(idx);
              }}
            >
              <strong className="mono">{opp.mechName}</strong>
              <span className="capstone-rival-author">{opp.author}</span>
            </button>
          ))}
        </div>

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

      <section className="capstone-card">
        <CapstonePvpCanvas
          left={project}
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
      </section>
    </main>
  );
};
