import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Brain,
  Check,
  Dna,
  Grid3X3,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Zap,
} from 'lucide-react';
import { sound } from '../../engine/audio/synth';
import { Lang, t } from '../../engine/i18n/text';
import {
  CAPSTONE_BOSSES,
  CAPSTONE_MOVE_INFO,
  CAPSTONE_MUTATORS,
  CapstoneLoadoutSlotId,
  CapstoneMove,
  CapstoneProject,
  createCapstoneRivals,
  evaluateCapstoneAllBosses,
  FlowRuleNode,
  runClassRoundRobin,
  simulateCapstoneBoss,
  simulateCapstonePvp,
} from '../../game/capstone/capstoneEngine';
import {
  compileLinearPolicyToJava,
  computeDecisionBoundary,
  createDefaultLinearWeights,
  createInitialPopulation,
  createSeededRng,
  DECISION_EN_STEPS,
  DECISION_HP_STEPS,
  evaluateOverfittingReport,
  EvolutionGenSnapshot,
  EvolutionGenome,
  genomeToFlowNodes,
  LinearPolicyWeights,
  MlObjective,
  scoreLinearActions,
  stepEvolutionGeneration,
  stepLinearHillClimb,
} from '../../game/capstone/mlTrainer';
import { CodeTerminal } from '../CodeTerminal';

export interface MlLabViewProps {
  project: CapstoneProject;
  loadoutBar: React.ReactNode;
  slotProjects?: Array<{ id: string; label: string; project: CapstoneProject }>;
  onApplyToSlot: (
    slotId: CapstoneLoadoutSlotId,
    code: string,
    nodes?: FlowRuleNode[],
  ) => void;
  lang: Lang;
}

const TOTAL_EVO_GENS = 20;
const EVO_POP_SIZE = 16;

const MOVE_CELL_COLOR: Record<CapstoneMove | 'FAULT', { bg: string; fg: string; short: string }> = {
  STRIKE: { bg: 'rgba(0, 240, 255, 0.22)', fg: '#67e8f9', short: 'STK' },
  OVERDRIVE: { bg: 'rgba(184, 255, 60, 0.26)', fg: '#bef264', short: 'OVR' },
  SHIELD: { bg: 'rgba(56, 189, 248, 0.26)', fg: '#93c5fd', short: 'SHD' },
  CHARGE: { bg: 'rgba(255, 149, 0, 0.25)', fg: '#fdba74', short: 'CHG' },
  FAULT: { bg: 'rgba(255, 42, 95, 0.26)', fg: '#fda4af', short: 'ERR' },
};

export const MlLabView: React.FC<MlLabViewProps> = ({
  project,
  loadoutBar,
  slotProjects,
  onApplyToSlot,
  lang,
}) => {
  const [subTab, setSubTab] = useState<'evo' | 'linear' | 'boundary'>('evo');
  const [appliedMsg, setAppliedMsg] = useState<string | null>(null);

  // ── 1. Evolutionary Trainer State ──────────────────────────────────────────
  const [evoObjective, setEvoObjective] = useState<MlObjective>('generalize');
  const [mutationRate, setMutationRate] = useState(0.3);
  const rngRef = useRef<() => number>(createSeededRng(20261209));
  const [population, setPopulation] = useState<EvolutionGenome[]>(() =>
    createInitialPopulation(EVO_POP_SIZE, rngRef.current),
  );
  const [history, setHistory] = useState<EvolutionGenSnapshot[]>([]);
  const [evoRunning, setEvoRunning] = useState(false);

  const resetEvolution = (obj = evoObjective) => {
    setEvoRunning(false);
    const freshRng = createSeededRng(Date.now() ^ 0x9e3779b9);
    rngRef.current = freshRng;
    const initPop = createInitialPopulation(EVO_POP_SIZE, freshRng);
    const { nextPopulation, snapshot } = stepEvolutionGeneration(
      initPop,
      obj,
      mutationRate,
      1,
      freshRng,
    );
    setPopulation(nextPopulation);
    setHistory([snapshot]);
  };

  useEffect(() => {
    if (history.length === 0) {
      const { nextPopulation, snapshot } = stepEvolutionGeneration(
        population,
        evoObjective,
        mutationRate,
        1,
        rngRef.current,
      );
      setPopulation(nextPopulation);
      setHistory([snapshot]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!evoRunning) return;
    if (history.length >= TOTAL_EVO_GENS) {
      setEvoRunning(false);
      return;
    }
    const tid = window.setTimeout(() => {
      const nextGen = history.length + 1;
      const { nextPopulation, snapshot } = stepEvolutionGeneration(
        population,
        evoObjective,
        mutationRate,
        nextGen,
        rngRef.current,
      );
      setPopulation(nextPopulation);
      setHistory((prev) => [...prev, snapshot]);
    }, 90);
    return () => window.clearTimeout(tid);
  }, [evoRunning, history.length, population, evoObjective, mutationRate]);

  const handleInstantRun20 = () => {
    sound.deploy();
    setEvoRunning(false);
    let pop = [...population];
    const nextHist = [...history];
    while (nextHist.length < TOTAL_EVO_GENS) {
      const nextGen = nextHist.length + 1;
      const { nextPopulation, snapshot } = stepEvolutionGeneration(
        pop,
        evoObjective,
        mutationRate,
        nextGen,
        rngRef.current,
      );
      pop = nextPopulation;
      nextHist.push(snapshot);
    }
    setPopulation(pop);
    setHistory(nextHist);
  };

  const latestEvo = history[history.length - 1] ?? null;

  // ── 2. Linear Weights / Perceptron State ───────────────────────────────────
  const [weights, setWeights] = useState<LinearPolicyWeights>(createDefaultLinearWeights);
  const [linearObjective, setLinearObjective] = useState<MlObjective>('generalize');
  const [probeHp, setProbeHp] = useState(55);
  const [probeBossHp, setProbeBossHp] = useState(80);
  const [probeEn, setProbeEn] = useState(45);
  const [probeTurn, setProbeTurn] = useState(3);
  const [climbSteps, setClimbSteps] = useState(0);

  const linearCode = useMemo(() => compileLinearPolicyToJava(weights), [weights]);
  const linearVmReport = useMemo(() => evaluateCapstoneAllBosses(linearCode, []), [linearCode]);
  const linearPvpWins = useMemo(() => {
    const rivals = createCapstoneRivals('en');
    const temp: CapstoneProject = {
      ...project,
      code: linearCode,
      nodes: [],
    };
    return rivals.filter((r) => simulateCapstonePvp(temp, r).winner === 'left').length;
  }, [linearCode, project]);

  const probeScores = useMemo(
    () => scoreLinearActions(weights, probeHp, probeBossHp, probeEn, probeTurn),
    [weights, probeHp, probeBossHp, probeEn, probeTurn],
  );

  const handleRunHillClimb = () => {
    sound.deploy();
    const rng = createSeededRng(Date.now() ^ 0x517cc1b7);
    let curr = weights;
    for (let s = 0; s < 25; s++) {
      const step = stepLinearHillClimb(curr, linearObjective, rng);
      curr = step.weights;
    }
    setWeights(curr);
    setClimbSteps((c) => c + 25);
  };

  // ── 3. Decision Boundary & Overfitting Diagnosis State ─────────────────────
  const [hmTurn, setHmTurn] = useState(3);
  const [hmBossHp, setHmBossHp] = useState(80);
  const [overlayTrail, setOverlayTrail] = useState(true);

  const deferredCode = useDeferredValue(project.code);
  const activeBoundary = useMemo(
    () => computeDecisionBoundary(deferredCode, hmBossHp, hmTurn),
    [deferredCode, hmBossHp, hmTurn],
  );
  const tier2Trail = useMemo(() => {
    if (!overlayTrail) return [];
    const res = simulateCapstoneBoss(deferredCode, CAPSTONE_BOSSES[1], project.nodes, 'none');
    return res.logs.slice(0, 14).map((l) => ({
      turn: l.turn,
      hpBucket: Math.max(10, Math.min(100, Math.round(l.startHp / 10) * 10)),
      enBucket: l.startEnergy >= 90 ? 100 : Math.max(0, Math.min(80, Math.round(l.startEnergy / 10) * 10)),
    }));
  }, [deferredCode, project.nodes, overlayTrail]);

  const overfitting = useMemo(
    () => evaluateOverfittingReport({ ...project, code: deferredCode }),
    [project, deferredCode],
  );

  const triWar = useMemo(() => {
    if (!slotProjects || slotProjects.length < 2) return null;
    const entries = slotProjects.map((s) => ({
      id: s.id,
      rawPayload: s.id,
      project: { ...s.project, mechName: s.label },
    }));
    return runClassRoundRobin(entries, 'standard');
  }, [slotProjects]);

  const triggerAppliedNotice = (slotId: CapstoneLoadoutSlotId) => {
    const label = slotId === 'main' ? 'A' : slotId === 'trial' ? 'B' : 'C';
    const msg =
      lang === 'zh-Hant'
        ? `已套用至戰術槽 ${label}！可直接切回「2 實戰」或「4 1v1 擂台」開打`
        : `Applied to Slot ${label}! Jump to Step 2 or Step 4 to battle.`;
    setAppliedMsg(msg);
    window.setTimeout(() => {
      setAppliedMsg((prev) => (prev === msg ? null : prev));
    }, 3400);
  };

  // Build SVG Learning Curve coordinates
  const svgCurve = useMemo(() => {
    if (history.length === 0) return { bestPts: '', avgPts: '', minVal: 0, maxVal: 1000 };
    const vals = history.flatMap((h) => [h.bestFitness, h.avgFitness]);
    const minVal = Math.max(0, Math.min(...vals) - 40);
    const maxVal = Math.max(minVal + 100, Math.max(...vals) + 40);
    const w = 520;
    const h = 150;
    const padX = 28;
    const padY = 16;

    const toXY = (idx: number, val: number) => {
      const x =
        history.length === 1
          ? padX + w / 2
          : padX + (idx / (TOTAL_EVO_GENS - 1)) * (w - padX * 2);
      const y = h - padY - ((val - minVal) / (maxVal - minVal)) * (h - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    };

    return {
      bestPts: history.map((snap, i) => toXY(i, snap.bestFitness)).join(' '),
      avgPts: history.map((snap, i) => toXY(i, snap.avgFitness)).join(' '),
      minVal,
      maxVal,
    };
  }, [history]);

  const objectives: Array<{ id: MlObjective; label: { en: string; zh: string } }> = [
    { id: 'boss', label: { en: '🏆 Maximize Boss PTS', zh: '🏆 衝高 Boss 分數' } },
    { id: 'pvp', label: { en: '🥊 5-Rival 1v1 Winrate', zh: '🥊 1v1 道館勝率' } },
    { id: 'generalize', label: { en: '🌐 Anti-Overfit (All-Round)', zh: '🌐 全能泛化（抗突變+PvP）' } },
  ];

  const renderApplyButtons = (code: string, nodes?: FlowRuleNode[]) => (
    <div className="ml-apply-row">
      <span className="mono">{lang === 'zh-Hant' ? '⬇ 一鍵寫入戰術槽：' : '⬇ Apply to Slot:'}</span>
      {(['main', 'trial', 'pvp'] as CapstoneLoadoutSlotId[]).map((slotId) => {
        const slotTag =
          slotId === 'main'
            ? lang === 'zh-Hant'
              ? '套用到 A 主力槽'
              : 'Apply Slot A'
            : slotId === 'trial'
              ? lang === 'zh-Hant'
                ? '套用到 B 突變槽'
                : 'Apply Slot B'
              : lang === 'zh-Hant'
                ? '套用到 C 擂台槽'
                : 'Apply Slot C';
        return (
          <button
            key={slotId}
            type="button"
            className={`capstone-pb-btn mono ${slotId === 'pvp' ? 'primary' : ''}`}
            onClick={() => {
              onApplyToSlot(slotId, code, nodes);
              triggerAppliedNotice(slotId);
            }}
          >
            {slotTag}
          </button>
        );
      })}
    </div>
  );

  return (
    <main className="capstone-activities-shell ml-lab-shell">
      <div className="capstone-card ml-banner">
        <div className="capstone-card-head">
          <span className="mono">
            <Brain size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            {lang === 'zh-Hant'
              ? 'ML LAB // 用「優化搜尋、線性權重、決策邊界與 Train/Test 過擬合診斷」訓練你的機甲大腦'
              : 'ML LAB // EVOLUTIONARY SEARCH, LINEAR PERCEPTRON, DECISION BOUNDARIES & OVERFIT AUDIT'}
          </span>
        </div>

        <div className="capstone-activities-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'evo'}
            className={`capstone-act-tab ${subTab === 'evo' ? 'active' : ''}`}
            onClick={() => {
              sound.click();
              setSubTab('evo');
            }}
          >
            <Dna size={14} />
            <span>{lang === 'zh-Hant' ? '🧬 演化自動調參' : '🧬 Evolutionary Search'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'linear'}
            className={`capstone-act-tab ${subTab === 'linear' ? 'active' : ''}`}
            onClick={() => {
              sound.click();
              setSubTab('linear');
            }}
          >
            <Sliders size={14} />
            <span>{lang === 'zh-Hant' ? '⚖️ 線性權重模型' : '⚖️ Linear Weight AI'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'boundary'}
            className={`capstone-act-tab ${subTab === 'boundary' ? 'active' : ''}`}
            onClick={() => {
              sound.click();
              setSubTab('boundary');
            }}
          >
            <Grid3X3 size={14} />
            <span>{lang === 'zh-Hant' ? '🗺️ 決策邊界 & 過擬合診斷' : '🗺️ Boundary & Overfit'}</span>
          </button>
        </div>

        {appliedMsg && (
          <div className="capstone-diagnosis won" role="status">
            <Check size={14} />
            <span>{appliedMsg}</span>
          </div>
        )}
      </div>

      {/* ── SUB-TAB 1: EVOLUTIONARY HYPERPARAMETER OPTIMIZATION ───────────── */}
      {subTab === 'evo' && (
        <section className="ml-grid">
          <div className="capstone-left-pane">
            <div className="capstone-card">
              <div className="capstone-card-head">
                <span className="mono">
                  {lang === 'zh-Hant'
                    ? '1. 演化訓練參數（Fitness Function & Mutation Rate）'
                    : '1. FITNESS OBJECTIVE & MUTATION'}
                </span>
                <span className="capstone-hint-tag mono">
                  GEN {history.length} / {TOTAL_EVO_GENS}
                </span>
              </div>

              <p className="capstone-debug-text">
                {lang === 'zh-Hant'
                  ? '與其手猜 `hp <= 45` 或 `55`，讓演算法每代生出 16 組隨機參數、保留最強前 2 名（菁英保留）、交叉配對與突變，自己找出最佳閾值！'
                  : 'Instead of hand-guessing thresholds, evolve 16 candidate parameter sets over 20 generations via elitism, crossover, and mutation!'}
              </p>

              <div className="ml-obj-row" role="radiogroup" aria-label="ML objective">
                {objectives.map((obj) => (
                  <button
                    key={obj.id}
                    type="button"
                    role="radio"
                    aria-checked={evoObjective === obj.id}
                    className={`capstone-mutator-pill ${evoObjective === obj.id ? 'active' : ''}`}
                    onClick={() => {
                      sound.click();
                      setEvoObjective(obj.id);
                      resetEvolution(obj.id);
                    }}
                  >
                    <span className="mono">{t(obj.label, lang)}</span>
                  </button>
                ))}
              </div>

              <label className="ml-range-line">
                <span className="mono">
                  {lang === 'zh-Hant' ? '突變率 Mutation Rate：' : 'Mutation Rate:'}{' '}
                  <strong>{Math.round(mutationRate * 100)}%</strong>
                </span>
                <input
                  type="range"
                  min={10}
                  max={60}
                  step={5}
                  value={Math.round(mutationRate * 100)}
                  onChange={(e) => setMutationRate(Number(e.target.value) / 100)}
                />
              </label>

              <div className="capstone-debug-actions">
                <button
                  type="button"
                  className="tac-btn primary"
                  onClick={() => {
                    sound.click();
                    if (history.length >= TOTAL_EVO_GENS) resetEvolution();
                    setEvoRunning((r) => !r);
                  }}
                >
                  {evoRunning ? <Pause size={14} /> : <Play size={14} />}
                  <span>
                    {evoRunning
                      ? lang === 'zh-Hant'
                        ? '暫停演化'
                        : 'Pause'
                      : history.length >= TOTAL_EVO_GENS
                        ? lang === 'zh-Hant'
                          ? '重新演化 20 代'
                          : 'Re-Evolve 20 Gens'
                        : lang === 'zh-Hant'
                          ? '▶ 開始動畫演化'
                          : '▶ Animate Evolution'}
                  </span>
                </button>
                <button
                  type="button"
                  className="tac-btn lime"
                  onClick={handleInstantRun20}
                >
                  <Zap size={14} />
                  <span>{lang === 'zh-Hant' ? '⚡ 瞬間跑完 20 代' : '⚡ Instant 20 Gens'}</span>
                </button>
                <button
                  type="button"
                  className="tac-btn ghost"
                  onClick={() => {
                    sound.click();
                    resetEvolution();
                  }}
                >
                  <RotateCcw size={13} />
                  <span>{lang === 'zh-Hant' ? '重新初始化' : 'Reset Pop'}</span>
                </button>
              </div>
            </div>

            <div className="capstone-card">
              <div className="capstone-card-head">
                <span className="mono">
                  <Activity size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  {lang === 'zh-Hant'
                    ? '學習曲線 Learning Curve（綠實線＝冠軍分數 · 藍虛線＝全班平均）'
                    : 'LEARNING CURVE (LIME = BEST ELITE · CYAN = POP AVG)'}
                </span>
              </div>
              <div className="ml-curve-box">
                <svg viewBox="0 0 520 150" className="ml-curve-svg" role="img" aria-label="Evolutionary fitness curve">
                  <line x1="28" y1="134" x2="492" y2="134" stroke="rgba(148,179,204,0.25)" />
                  <line x1="28" y1="16" x2="28" y2="134" stroke="rgba(148,179,204,0.25)" />
                  {svgCurve.avgPts && (
                    <polyline
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="2"
                      strokeDasharray="5 4"
                      points={svgCurve.avgPts}
                    />
                  )}
                  {svgCurve.bestPts && (
                    <polyline
                      fill="none"
                      stroke="#b8ff3c"
                      strokeWidth="3"
                      points={svgCurve.bestPts}
                    />
                  )}
                  <text x="32" y="24" fill="#94b3cc" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    max {svgCurve.maxVal}
                  </text>
                  <text x="32" y="130" fill="#94b3cc" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    min {svgCurve.minVal}
                  </text>
                  <text x="454" y="146" fill="#94b3cc" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    Gen {TOTAL_EVO_GENS}
                  </text>
                </svg>
              </div>
              {latestEvo && (
                <div className="ml-metric-row mono">
                  <span>Best Fitness: <strong style={{ color: '#b8ff3c' }}>{latestEvo.bestFitness}</strong></span>
                  <span>Pop Avg: <strong style={{ color: '#38bdf8' }}>{latestEvo.avgFitness}</strong></span>
                </div>
              )}
            </div>
          </div>

          <div className="capstone-right-pane">
            {latestEvo && (
              <div className="capstone-card">
                <div className="capstone-card-head">
                  <span className="mono">
                    <Sparkles size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                    {lang === 'zh-Hant'
                      ? `第 ${latestEvo.gen} 代最強基因表現（真實 Java VM 實測）`
                      : `GEN ${latestEvo.gen} ELITE (VM-VERIFIED)`}
                  </span>
                  <div className="capstone-scout-badges">
                    <span className="sg-style-badge mono">
                      BOSS {latestEvo.bossScore} PTS ({latestEvo.bossCleared}/3)
                    </span>
                    <span className="capstone-hint-tag mono">
                      1v1 {latestEvo.pvpWins}/5
                    </span>
                  </div>
                </div>

                <div className="ml-genome-pills mono">
                  <span>finishHp ≤ {latestEvo.bestGenome.finishHp}</span>
                  <span>
                    shield: {latestEvo.bestGenome.shieldMod === 0 ? 'OFF' : `turn % ${latestEvo.bestGenome.shieldMod}`}
                  </span>
                  <span>healHp ≤ {latestEvo.bestGenome.healHp}</span>
                  <span>burstEn ≥ {latestEvo.bestGenome.burstEn}</span>
                  <span>
                    order: {latestEvo.bestGenome.shieldFirst ? 'SHIELD > CHARGE' : 'CHARGE > SHIELD'}
                  </span>
                </div>

                {renderApplyButtons(
                  latestEvo.bestCode,
                  genomeToFlowNodes(latestEvo.bestGenome, lang),
                )}

                <CodeTerminal
                  value={latestEvo.bestCode}
                  readOnly
                  lang={lang}
                  onChange={() => {}}
                />
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── SUB-TAB 2: LINEAR SCORING MODEL / PERCEPTRON ───────────────────── */}
      {subTab === 'linear' && (
        <section className="ml-grid">
          <div className="capstone-left-pane">
            <div className="capstone-card">
              <div className="capstone-card-head">
                <span className="mono">
                  {lang === 'zh-Hant'
                    ? 'Score(a) = w · x + bias → 選出最高分的動作（Argmax）'
                    : 'LINEAR WEIGHTS: SCORE(a) = w·x + b → ARGMAX'}
                </span>
                <span className="capstone-hint-tag mono">
                  {climbSteps} {lang === 'zh-Hant' ? '訓練步' : 'steps'}
                </span>
              </div>
              <p className="capstone-debug-text">
                {lang === 'zh-Hant'
                  ? '神經網路與強化學習不是寫死 `if (hp <= 50)`，而是給每個特徵（血量、能量、是否重砲回合）乘上「權重 w」，4 個動作各自算總分，誰分數最高就出誰！'
                  : 'Instead of rigid if/else thresholds, multiply state features by weights `w`, compute a score for every move, and pick the highest (argmax).'}
              </p>

              <div className="ml-obj-row">
                {objectives.map((obj) => (
                  <button
                    key={obj.id}
                    type="button"
                    className={`capstone-mutator-pill ${linearObjective === obj.id ? 'active' : ''}`}
                    onClick={() => {
                      sound.click();
                      setLinearObjective(obj.id);
                    }}
                  >
                    <span className="mono">{t(obj.label, lang)}</span>
                  </button>
                ))}
              </div>

              <div className="capstone-debug-actions">
                <button type="button" className="tac-btn lime" onClick={handleRunHillClimb}>
                  <Zap size={14} />
                  <span>
                    {lang === 'zh-Hant' ? '⚡ 爬山演算法自動訓練 25 步' : '⚡ Hill-Climb 25 Steps'}
                  </span>
                </button>
                <button
                  type="button"
                  className="tac-btn ghost"
                  onClick={() => {
                    sound.click();
                    setWeights(createDefaultLinearWeights());
                    setClimbSteps(0);
                  }}
                >
                  <RotateCcw size={13} />
                  <span>{lang === 'zh-Hant' ? '重設預設權重' : 'Reset Weights'}</span>
                </button>
                <button
                  type="button"
                  className="tac-btn ghost mono"
                  onClick={() => {
                    sound.click();
                    setWeights((w) => ({ ...w, shieldMod: w.shieldMod === 3 ? 2 : 3 }));
                  }}
                >
                  turn % {weights.shieldMod} == 0
                </button>
              </div>

              <div className="ml-slider-grid">
                {[
                  { key: 'wBurstEn' as const, label: 'w_burstEn (OVERDRIVE / EN)', min: 0, max: 6, step: 1 },
                  { key: 'wFinish' as const, label: 'w_finish (BOSS <= 36 加權)', min: 0, max: 320, step: 20 },
                  { key: 'wShieldHeavy' as const, label: 'w_shieldHeavy (重砲回合開盾)', min: 0, max: 360, step: 20 },
                  { key: 'wShieldLowHp' as const, label: 'w_shieldLowHp (殘血護盾)', min: 0, max: 4, step: 1 },
                  { key: 'wHealLowHp' as const, label: 'w_healLowHp (失血回補權重)', min: 0, max: 6, step: 1 },
                  { key: 'wHealLowEn' as const, label: 'w_healLowEn (缺能回補權重)', min: 0, max: 4, step: 1 },
                  { key: 'bCharge' as const, label: 'bias_CHARGE (補血基礎偏置)', min: -150, max: 100, step: 15 },
                  { key: 'bStrike' as const, label: 'bias_STRIKE (普攻基礎分)', min: 40, max: 220, step: 10 },
                ].map((s) => (
                  <label key={s.key} className="ml-slider-item">
                    <span className="mono">
                      {s.label}: <strong>{weights[s.key]}</strong>
                    </span>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      value={weights[s.key]}
                      onChange={(e) =>
                        setWeights((prev) => ({ ...prev, [s.key]: Number(e.target.value) }))
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="capstone-right-pane">
            <div className="capstone-card">
              <div className="capstone-card-head">
                <span className="mono">
                  {lang === 'zh-Hant' ? '即時輸入測試探針 → ARGMAX 評分長條圖' : 'LIVE PROBE → ARGMAX SCORES'}
                </span>
                <span className="sg-style-badge mono">
                  ARGMAX: {probeScores.best}
                </span>
              </div>

              <div className="ml-probe-controls mono">
                <label>
                  hp={probeHp}
                  <input type="range" min={10} max={100} step={5} value={probeHp} onChange={(e) => setProbeHp(Number(e.target.value))} />
                </label>
                <label>
                  bossHp={probeBossHp}
                  <input type="range" min={10} max={160} step={10} value={probeBossHp} onChange={(e) => setProbeBossHp(Number(e.target.value))} />
                </label>
                <label>
                  en={probeEn}
                  <input type="range" min={0} max={100} step={5} value={probeEn} onChange={(e) => setProbeEn(Number(e.target.value))} />
                </label>
                <label>
                  turn={probeTurn}
                  <input type="range" min={1} max={12} step={1} value={probeTurn} onChange={(e) => setProbeTurn(Number(e.target.value))} />
                </label>
              </div>

              <div className="ml-score-bars">
                {(['OVERDRIVE', 'SHIELD', 'CHARGE', 'STRIKE'] as CapstoneMove[]).map((mv) => {
                  const raw = probeScores[mv];
                  const pct = Math.max(4, Math.min(100, Math.round(((raw + 150) / 550) * 100)));
                  const isWin = probeScores.best === mv;
                  return (
                    <div key={mv} className={`ml-score-row ${isWin ? 'winner' : ''}`}>
                      <span className="mono ml-score-name">{mv}</span>
                      <div className="ml-score-track">
                        <div
                          className="ml-score-fill"
                          style={{ width: `${pct}%`, background: CAPSTONE_MOVE_INFO[mv].color }}
                        />
                      </div>
                      <span className="mono ml-score-val">{raw}</span>
                    </div>
                  );
                })}
              </div>

              <div className="ml-metric-row mono" style={{ marginTop: 8 }}>
                <span>
                  VM Boss: <strong>RANK {linearVmReport.rank} · {linearVmReport.totalScore} PTS ({linearVmReport.bossesCleared}/3)</strong>
                </span>
                <span>
                  1v1 AI: <strong>{linearPvpWins}/5</strong>
                </span>
              </div>

              {renderApplyButtons(linearCode)}
            </div>

            <div className="capstone-card">
              <div className="capstone-card-head">
                <span className="mono">
                  {lang === 'zh-Hant' ? '權重編譯成的純 Java 評分程式碼（Ch.01–04 語法）' : 'COMPILED LINEAR POLICY JAVA'}
                </span>
              </div>
              <CodeTerminal value={linearCode} readOnly lang={lang} onChange={() => {}} />
            </div>
          </div>
        </section>
      )}

      {/* ── SUB-TAB 3: DECISION BOUNDARY HEATMAP & TRAIN/TEST OVERFIT AUDIT ──── */}
      {subTab === 'boundary' && (
        <div className="ml-boundary-wrap">
          {loadoutBar}
          <section className="ml-grid">
            <div className="capstone-left-pane">
              <div className="capstone-card">
                <div className="capstone-card-head">
                  <span className="mono">
                    {lang === 'zh-Hant'
                      ? `10×10 決策邊界熱力圖 (${project.mechName})`
                      : `10×10 DECISION BOUNDARY (${project.mechName})`}
                  </span>
                </div>
                <p className="capstone-debug-text">
                  {lang === 'zh-Hant'
                    ? '觀察你的程式如何把「HP × Energy」二維狀態空間切割成不同決策區塊；勾選軌跡可看見第 2 關實際走過的座標點！'
                    : 'Visualize how your Java code partitions the 2D (HP x Energy) state space into decision regions.'}
                </p>

                <div className="ml-hm-controls">
                  <div className="ml-obj-row">
                    {[
                      { t: 1, label: 'T1 常規' },
                      { t: 2, label: 'T2 偶數' },
                      { t: 3, label: 'T3 ⚡重砲' },
                      { t: 6, label: 'T6 ⚡重砲' },
                    ].map((preset) => (
                      <button
                        key={preset.t}
                        type="button"
                        className={`capstone-pb-btn mono ${hmTurn === preset.t ? 'primary' : ''}`}
                        onClick={() => {
                          sound.click();
                          setHmTurn(preset.t);
                        }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="ml-probe-controls mono">
                    <label>
                      turn={hmTurn}
                      <input type="range" min={1} max={15} value={hmTurn} onChange={(e) => setHmTurn(Number(e.target.value))} />
                    </label>
                    <label>
                      bossHp={hmBossHp}
                      <input type="range" min={20} max={160} step={10} value={hmBossHp} onChange={(e) => setHmBossHp(Number(e.target.value))} />
                    </label>
                    <label className="ml-check-label">
                      <input
                        type="checkbox"
                        checked={overlayTrail}
                        onChange={(e) => setOverlayTrail(e.target.checked)}
                      />
                      <span>{lang === 'zh-Hant' ? '疊加第 2 關軌跡點' : 'Overlay Tier 2 Path'}</span>
                    </label>
                  </div>
                </div>

                <div className="ml-heatmap-wrap">
                  <div className="ml-heatmap-grid mono" role="grid" aria-label="Decision boundary heatmap">
                    {activeBoundary.grid.map((row, rIdx) => (
                      <React.Fragment key={DECISION_HP_STEPS[rIdx]}>
                        <div className="ml-hm-yaxis">{DECISION_HP_STEPS[rIdx]}</div>
                        {row.map((cell) => {
                          const sty = MOVE_CELL_COLOR[cell.move];
                          const hits = tier2Trail.filter(
                            (p) => p.hpBucket === cell.hp && p.enBucket === cell.energy,
                          );
                          return (
                            <div
                              key={`${cell.hp}-${cell.energy}`}
                              className="ml-hm-cell"
                              style={{ background: sty.bg, color: sty.fg }}
                              title={`HP=${cell.hp}, EN=${cell.energy} -> ${cell.move}`}
                            >
                              <span>{sty.short}</span>
                              {hits.length > 0 && (
                                <span className="ml-hm-dot" title={`T${hits.map((x) => x.turn).join(',T')}`}>
                                  {hits[0].turn}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </React.Fragment>
                    ))}
                    <div className="ml-hm-corner">HP\EN</div>
                    {DECISION_EN_STEPS.map((en) => (
                      <div key={en} className="ml-hm-xaxis">
                        {en}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ml-legend-strip mono">
                  {(['STRIKE', 'OVERDRIVE', 'SHIELD', 'CHARGE'] as CapstoneMove[]).map((mv) => (
                    <span key={mv} style={{ color: MOVE_CELL_COLOR[mv].fg }}>
                      ■ {mv} {activeBoundary.counts[mv]}%
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="capstone-right-pane">
              <div className="capstone-card ml-split-card">
                <div className="capstone-card-head">
                  <span className="mono">
                    {lang === 'zh-Hant' ? 'Train vs Test 泛化能力與過擬合診斷' : 'TRAIN VS TEST GENERALIZATION'}
                  </span>
                  <span
                    className={`capstone-result-badge mono ${
                      overfitting.status === 'balanced' ? 'won' : 'lost'
                    }`}
                  >
                    {overfitting.status === 'overfit'
                      ? lang === 'zh-Hant'
                        ? '⚠️ 過擬合 Overfit'
                        : '⚠️ OVERFIT'
                      : overfitting.status === 'underfit'
                        ? lang === 'zh-Hant'
                          ? '📉 欠擬合 Underfit'
                          : '📉 UNDERFIT'
                        : lang === 'zh-Hant'
                          ? '✅ 泛化優良'
                          : '✅ GENERALIZED'}
                  </span>
                </div>

                <div className="ml-split-bars">
                  <div className="ml-split-row">
                    <div className="ml-split-label mono">
                      <span>{lang === 'zh-Hant' ? '訓練集 Train（標準 3 關 Boss）' : 'Train Set (3 Standard Bosses)'}</span>
                      <strong>{overfitting.trainPct}% ({overfitting.trainScore} pts)</strong>
                    </div>
                    <div className="ml-score-track">
                      <div
                        className="ml-score-fill"
                        style={{ width: `${overfitting.trainPct}%`, background: '#00F0FF' }}
                      />
                    </div>
                  </div>
                  <div className="ml-split-row">
                    <div className="ml-split-label mono">
                      <span>{lang === 'zh-Hant' ? '測試集 Test（4 突變 + 5 AI 道館）' : 'Test Set (4 Mutators + 5 PvP)'}</span>
                      <strong>{overfitting.testPct}% ({overfitting.testMutatorsPassed + overfitting.testPvpWins}/9)</strong>
                    </div>
                    <div className="ml-score-track">
                      <div
                        className="ml-score-fill"
                        style={{
                          width: `${Math.max(4, overfitting.testPct)}%`,
                          background: overfitting.status === 'balanced' ? '#B8FF3C' : '#FF9500',
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className={`capstone-diagnosis ${overfitting.status === 'balanced' ? 'won' : 'lost'}`}>
                  {overfitting.status !== 'balanced' && <AlertTriangle size={14} />}
                  <span>{t(overfitting.diagnosis, lang)}</span>
                </div>

                <div className="sg-card-subhead mono">
                  {lang === 'zh-Hant' ? '未見過測試集明細（Test Breakdown）' : 'UNSEEN TEST BREAKDOWN'}
                </div>
                <div className="ml-test-chips mono">
                  {overfitting.mutatorDetails.map((m) => {
                    const spec = CAPSTONE_MUTATORS.find((x) => x.id === m.id);
                    return (
                      <span key={m.id} className={`ml-test-chip ${m.won ? 'pass' : 'fail'}`}>
                        {spec ? t(spec.badge, lang) : m.id} {m.won ? '✓' : '✕'}
                      </span>
                    );
                  })}
                  {overfitting.pvpDetails.map((p) => (
                    <span key={p.mechName} className={`ml-test-chip ${p.won ? 'pass' : 'fail'}`}>
                      {p.mechName} {p.won ? `✓ ${p.turnsUsed}T` : `✕`}
                    </span>
                  ))}
                </div>
              </div>

              {triWar && (
                <div className="capstone-card ml-triwar-card">
                  <div className="capstone-card-head">
                    <span className="mono">
                      {lang === 'zh-Hant'
                        ? '⚔️ 三槽 AI 內戰評比（A 手寫 vs B 突變 vs C 擂台）'
                        : '⚔️ A / B / C LOADOUT TRI-WAR (ROUND-ROBIN)'}
                    </span>
                  </div>
                  <table className="sg-rr-table ml-triwar-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>{lang === 'zh-Hant' ? '戰術槽位' : 'Slot'}</th>
                        <th>{lang === 'zh-Hant' ? '勝-平-負' : 'W-D-L'}</th>
                        <th>{lang === 'zh-Hant' ? '積分' : 'PTS'}</th>
                        <th>{lang === 'zh-Hant' ? '平均回合' : 'Avg'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {triWar.standings.map((st, idx) => (
                        <tr key={st.entryId}>
                          <td className="mono">#{idx + 1}</td>
                          <td className="mono"><strong>{st.mechName}</strong></td>
                          <td className="mono">{st.wins}-{st.draws}-{st.losses}</td>
                          <td className="mono sg-rr-pts">{st.points}</td>
                          <td className="mono">{st.avgTurns}T</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
};
