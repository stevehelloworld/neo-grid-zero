import { BiText, Lang } from '../../engine/i18n/text';
import { compileProgram, runCompiledMethod } from '../../engine/vm';
import {
  BossMutatorId,
  BossTierSpec,
  CAPSTONE_BOSSES,
  CAPSTONE_PLAYER_MAX_ENERGY,
  CAPSTONE_PLAYER_MAX_HP,
  CAPSTONE_PLAYER_START_ENERGY,
  CAPSTONE_PVP_MAX_TURNS,
  CapstoneMove,
  CapstoneProject,
  createCapstoneRivals,
  evaluateCapstoneAllBosses,
  FlowRuleNode,
  resolveMoveAction,
  simulateCapstoneBoss,
  simulateCapstonePvp,
} from './capstoneEngine';

export type MlObjective = 'boss' | 'pvp' | 'generalize';

/** Deterministic Mulberry32 PRNG for reproducible ML experiments & tests. */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// =============================================================================
// Shared Fast Policy Evaluators (mirrors Capstone Boss & PvP mechanics)
// =============================================================================

type PolicyFn = (hp: number, bossHp: number, energy: number, turn: number) => CapstoneMove;

function clampInt(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function fastSimBoss(
  decide: PolicyFn,
  boss: BossTierSpec,
  mutator: BossMutatorId = 'none',
): { won: boolean; turnsUsed: number; finalHp: number; score: number } {
  let hp = CAPSTONE_PLAYER_MAX_HP;
  let bossHp = boss.maxHp;
  let energy = CAPSTONE_PLAYER_START_ENERGY;
  let totalDmg = 0;
  let turnsUsed = 0;

  for (let turn = 1; turn <= boss.maxTurns; turn++) {
    turnsUsed = turn;
    const mv = decide(hp, bossHp, energy, turn);
    const act = resolveMoveAction(mv, energy, hp);
    hp = Math.min(CAPSTONE_PLAYER_MAX_HP, hp + act.healed);
    energy = Math.max(0, Math.min(CAPSTONE_PLAYER_MAX_ENERGY, energy + act.energyDelta));
    bossHp = Math.max(0, bossHp - act.playerDmg);
    totalDmg += act.playerDmg;

    if (mutator === 'mirror' && turn % 2 === 1 && act.playerDmg > 0) {
      hp = Math.max(0, hp - Math.round(act.playerDmg * 0.3));
    }

    const heavyEvery = mutator === 'rapid' ? 2 : boss.heavyEvery;
    const heavyDmg = boss.heavyDmg ?? (mutator === 'rapid' ? 34 : undefined);
    const heavyIncoming = Boolean(heavyEvery && turn % heavyEvery === 0);
    const enraged = Boolean(boss.enrageHp && bossHp <= boss.enrageHp);
    const overclockBonus =
      boss.overclockAfter && turn > boss.overclockAfter
        ? (turn - boss.overclockAfter) * 12
        : 0;

    if (bossHp > 0 && hp > 0) {
      const incoming =
        (heavyIncoming && heavyDmg ? heavyDmg : boss.baseDmg) +
        (enraged && boss.enrageBonus ? boss.enrageBonus : 0) +
        overclockBonus;
      const dealt = act.shielded ? Math.round(incoming * 0.25) : incoming;
      hp = Math.max(0, hp - dealt);

      if (mutator === 'siphon' && dealt > 0) {
        energy = Math.max(0, energy - (act.shielded ? 5 : 10));
      }
      if (mutator === 'regen' && act.playerDmg < 30) {
        bossHp = Math.min(boss.maxHp, bossHp + 5);
      }
    }

    if (bossHp <= 0 || hp <= 0) break;
  }

  const won = bossHp <= 0 && hp > 0;
  const speedCap = boss.overclockAfter ? boss.overclockAfter + 1 : boss.maxTurns;
  const score = won
    ? Math.round(220 + hp * 1.2 + Math.max(0, speedCap - turnsUsed) * 5)
    : Math.round((totalDmg / boss.maxHp) * 85);
  return { won, turnsUsed, finalHp: hp, score };
}

function fastRivalPolicy(mechName: string): PolicyFn {
  if (mechName === 'BERSERKER-X') {
    return (hp, _bHp, en) => (hp <= 25 ? 'CHARGE' : en >= 40 ? 'OVERDRIVE' : 'STRIKE');
  }
  if (mechName === 'IRON-AEGIS') {
    return (hp, _bHp, en, t) =>
      hp <= 50 ? 'CHARGE' : t % 2 === 0 && en >= 15 ? 'SHIELD' : en >= 50 ? 'OVERDRIVE' : 'STRIKE';
  }
  if (mechName === 'NOVA-PRIME') {
    return (hp, bHp, en, t) =>
      bHp <= 36 && en >= 40
        ? 'OVERDRIVE'
        : t % 3 === 0 && en >= 15
          ? 'SHIELD'
          : en >= 55
            ? 'OVERDRIVE'
            : hp <= 55
              ? 'CHARGE'
              : 'STRIKE';
  }
  if (mechName === 'MIRAGE-TURTLE') {
    return (hp, _bHp, en, t) =>
      hp <= 70 ? 'CHARGE' : t % 3 === 0 && en >= 15 ? 'SHIELD' : en >= 60 ? 'OVERDRIVE' : 'STRIKE';
  }
  return (hp, bHp, en, t) =>
    bHp <= 36 && en >= 40
      ? 'OVERDRIVE'
      : t % 4 === 0 && en >= 15
        ? 'SHIELD'
        : en >= 45
          ? 'OVERDRIVE'
          : hp <= 48
            ? 'CHARGE'
            : 'STRIKE';
}

function fastSimPvp(
  leftDecide: PolicyFn,
  rightDecide: PolicyFn,
): { winner: 'left' | 'right' | 'draw'; turnsUsed: number } {
  let lHp = CAPSTONE_PLAYER_MAX_HP;
  let rHp = CAPSTONE_PLAYER_MAX_HP;
  let lEn = CAPSTONE_PLAYER_START_ENERGY;
  let rEn = CAPSTONE_PLAYER_START_ENERGY;
  let lTotal = 0;
  let rTotal = 0;
  let turnsUsed = 0;

  for (let turn = 1; turn <= CAPSTONE_PVP_MAX_TURNS; turn++) {
    turnsUsed = turn;
    const lAct = resolveMoveAction(leftDecide(lHp, rHp, lEn, turn), lEn, lHp);
    const rAct = resolveMoveAction(rightDecide(rHp, lHp, rEn, turn), rEn, rHp);

    lHp = Math.min(CAPSTONE_PLAYER_MAX_HP, lHp + lAct.healed);
    rHp = Math.min(CAPSTONE_PLAYER_MAX_HP, rHp + rAct.healed);
    lEn = Math.max(0, Math.min(CAPSTONE_PLAYER_MAX_ENERGY, lEn + lAct.energyDelta));
    rEn = Math.max(0, Math.min(CAPSTONE_PLAYER_MAX_ENERGY, rEn + rAct.energyDelta));

    const lDmg = rAct.shielded ? Math.round(lAct.playerDmg * 0.25) : lAct.playerDmg;
    const rDmg = lAct.shielded ? Math.round(rAct.playerDmg * 0.25) : rAct.playerDmg;

    rHp = Math.max(0, rHp - lDmg);
    lHp = Math.max(0, lHp - rDmg);
    lTotal += lDmg;
    rTotal += rDmg;

    if (lHp <= 0 || rHp <= 0) break;
  }

  let winner: 'left' | 'right' | 'draw' = 'draw';
  if (lHp > 0 && rHp <= 0) winner = 'left';
  else if (rHp > 0 && lHp <= 0) winner = 'right';
  else if (lHp !== rHp) winner = lHp > rHp ? 'left' : 'right';
  else if (lTotal !== rTotal) winner = lTotal > rTotal ? 'left' : 'right';

  return { winner, turnsUsed };
}

const RIVAL_POLICIES: PolicyFn[] = [
  'BERSERKER-X',
  'IRON-AEGIS',
  'NOVA-PRIME',
  'MIRAGE-TURTLE',
  'APEX-PUNISHER',
].map(fastRivalPolicy);

const MUTATORS_LIST: BossMutatorId[] = ['rapid', 'siphon', 'mirror', 'regen'];

function evaluatePolicyFitness(decide: PolicyFn, objective: MlObjective): number {
  const stdResults = CAPSTONE_BOSSES.map((b) => fastSimBoss(decide, b, 'none'));
  const bossScore = Math.min(1000, stdResults.reduce((s, r) => s + r.score, 0));
  const pvpWins = RIVAL_POLICIES.filter((rp) => fastSimPvp(decide, rp).winner === 'left').length;

  if (objective === 'boss') {
    return bossScore;
  }
  if (objective === 'pvp') {
    const fastBonus = RIVAL_POLICIES.reduce((s, rp) => {
      const res = fastSimPvp(decide, rp);
      return s + (res.winner === 'left' ? Math.max(0, 60 - Math.min(60, res.turnsUsed)) : 0);
    }, 0);
    return pvpWins * 160 + fastBonus + Math.round(bossScore * 0.15);
  }

  const mutWins = MUTATORS_LIST.filter(
    (m) => fastSimBoss(decide, CAPSTONE_BOSSES[1], m).won,
  ).length;
  return Math.round(bossScore * 0.45 + mutWins * 95 + pvpWins * 70);
}

// =============================================================================
// 1. Evolutionary Hyperparameter Optimization
// =============================================================================

export interface EvolutionGenome {
  healHp: number;
  burstEn: number;
  finishHp: number;
  shieldMod: 0 | 2 | 3 | 4;
  shieldFirst: boolean;
}

export interface EvolutionGenSnapshot {
  gen: number;
  bestFitness: number;
  avgFitness: number;
  bestGenome: EvolutionGenome;
  bestCode: string;
  bossScore: number;
  bossCleared: number;
  pvpWins: number;
}

function runGenomeDirect(
  g: EvolutionGenome,
  hp: number,
  bossHp: number,
  energy: number,
  turn: number,
): CapstoneMove {
  if (bossHp <= g.finishHp && energy >= 40) return 'OVERDRIVE';
  if (g.shieldFirst) {
    if (g.shieldMod > 0 && turn % g.shieldMod === 0 && energy >= 15) return 'SHIELD';
    if (hp <= g.healHp) return 'CHARGE';
  } else {
    if (hp <= g.healHp) return 'CHARGE';
    if (g.shieldMod > 0 && turn % g.shieldMod === 0 && energy >= 15) return 'SHIELD';
  }
  if (energy >= g.burstEn) return 'OVERDRIVE';
  return 'STRIKE';
}

export function compileGenomeToJava(g: EvolutionGenome): string {
  const lines: string[] = [
    '// Auto-evolved thresholds (Evolutionary Hyperparameter Search)',
    'static String decideMove(int hp, int bossHp, int energy, int turn) {',
    `    if (bossHp <= ${g.finishHp} && energy >= 40) {`,
    '        return "OVERDRIVE";',
    '    }',
  ];

  const pushShield = () => {
    if (g.shieldMod > 0) {
      lines.push(`    else if (turn % ${g.shieldMod} == 0 && energy >= 15) {`);
      lines.push('        return "SHIELD";');
      lines.push('    }');
    }
  };
  const pushHeal = () => {
    lines.push(`    else if (hp <= ${g.healHp}) {`);
    lines.push('        return "CHARGE";');
    lines.push('    }');
  };

  if (g.shieldFirst) {
    pushShield();
    pushHeal();
  } else {
    pushHeal();
    pushShield();
  }

  lines.push(`    else if (energy >= ${g.burstEn}) {`);
  lines.push('        return "OVERDRIVE";');
  lines.push('    }');
  lines.push('    return "STRIKE";');
  lines.push('}');
  return lines.join('\n');
}

export function genomeToFlowNodes(g: EvolutionGenome, lang: Lang = 'zh-Hant'): FlowRuleNode[] {
  const nodes: FlowRuleNode[] = [
    {
      id: 'ev1',
      label: lang === 'zh-Hant' ? '演化斬殺線' : 'Evolved execute threshold',
      primary: { variable: 'bossHp', op: '<=', value: g.finishHp },
      combinator: '&&',
      secondary: { variable: 'energy', op: '>=', value: 40 },
      action: 'OVERDRIVE',
    },
  ];
  const shieldNode: FlowRuleNode | null =
    g.shieldMod === 3
      ? {
          id: 'ev_sh',
          label: lang === 'zh-Hant' ? '演化舉盾冷卻' : 'Evolved turn % 3 shield',
          primary: { variable: 'turnMod3', op: '==', value: 0 },
          combinator: '&&',
          secondary: { variable: 'energy', op: '>=', value: 15 },
          action: 'SHIELD',
        }
      : null;
  const healNode: FlowRuleNode = {
    id: 'ev_hp',
    label: lang === 'zh-Hant' ? '演化回血線' : 'Evolved heal line',
    primary: { variable: 'hp', op: '<=', value: g.healHp },
    combinator: 'none',
    action: 'CHARGE',
  };

  if (g.shieldFirst) {
    if (shieldNode) nodes.push(shieldNode);
    nodes.push(healNode);
  } else {
    nodes.push(healNode);
    if (shieldNode) nodes.push(shieldNode);
  }

  nodes.push({
    id: 'ev_burst',
    label: lang === 'zh-Hant' ? '演化超載門檻' : 'Evolved burst threshold',
    primary: { variable: 'energy', op: '>=', value: g.burstEn },
    combinator: 'none',
    action: 'OVERDRIVE',
  });
  return nodes;
}

const SHIELD_MOD_POOL: Array<0 | 2 | 3 | 4> = [0, 2, 3, 4];

function randomGenome(rng: () => number): EvolutionGenome {
  return {
    healHp: 20 + Math.floor(rng() * 13) * 5,
    burstEn: 40 + Math.floor(rng() * 10) * 5,
    finishHp: 20 + Math.floor(rng() * 11) * 4,
    shieldMod: SHIELD_MOD_POOL[Math.floor(rng() * SHIELD_MOD_POOL.length)],
    shieldFirst: rng() >= 0.5,
  };
}

function mutateGenome(
  g: EvolutionGenome,
  mutationRate: number,
  rng: () => number,
): EvolutionGenome {
  const step5 = (v: number, min: number, max: number) =>
    rng() < mutationRate
      ? clampInt(v + (rng() < 0.5 ? -5 : 5) * (rng() < 0.35 ? 2 : 1), min, max)
      : v;
  const step4 = (v: number, min: number, max: number) =>
    rng() < mutationRate ? clampInt(v + (rng() < 0.5 ? -4 : 4), min, max) : v;

  return {
    healHp: step5(g.healHp, 20, 80),
    burstEn: step5(g.burstEn, 40, 85),
    finishHp: step4(g.finishHp, 20, 60),
    shieldMod:
      rng() < mutationRate * 0.7
        ? SHIELD_MOD_POOL[Math.floor(rng() * SHIELD_MOD_POOL.length)]
        : g.shieldMod,
    shieldFirst: rng() < mutationRate * 0.6 ? !g.shieldFirst : g.shieldFirst,
  };
}

function crossoverGenomes(
  a: EvolutionGenome,
  b: EvolutionGenome,
  rng: () => number,
): EvolutionGenome {
  return {
    healHp: rng() < 0.5 ? a.healHp : b.healHp,
    burstEn: rng() < 0.5 ? a.burstEn : b.burstEn,
    finishHp: rng() < 0.5 ? a.finishHp : b.finishHp,
    shieldMod: rng() < 0.5 ? a.shieldMod : b.shieldMod,
    shieldFirst: rng() < 0.5 ? a.shieldFirst : b.shieldFirst,
  };
}

export function createInitialPopulation(size: number, rng: () => number): EvolutionGenome[] {
  return Array.from({ length: Math.max(4, size) }, () => randomGenome(rng));
}

export function stepEvolutionGeneration(
  population: EvolutionGenome[],
  objective: MlObjective,
  mutationRate: number,
  gen: number,
  rng: () => number,
): { nextPopulation: EvolutionGenome[]; snapshot: EvolutionGenSnapshot } {
  const scored = population.map((genome) => ({
    genome,
    fitness: evaluatePolicyFitness(
      (hp, bHp, en, t) => runGenomeDirect(genome, hp, bHp, en, t),
      objective,
    ),
  }));
  scored.sort((a, b) => b.fitness - a.fitness);

  const avgFitness = Math.round(
    scored.reduce((s, it) => s + it.fitness, 0) / Math.max(1, scored.length),
  );
  const best = scored[0];
  const bestCode = compileGenomeToJava(best.genome);

  // Verify elite through the real Java VM so reported numbers are 100% authentic
  const vmBoss = evaluateCapstoneAllBosses(bestCode, []);
  const rivals = createCapstoneRivals('en');
  const dummyProj: CapstoneProject = {
    version: 1,
    mechName: 'EVO-ELITE',
    author: 'ML',
    pitch: '',
    accent: 'lime',
    nodes: [],
    defaultAction: 'STRIKE',
    code: bestCode,
    updatedAt: 0,
  };
  const pvpWins = rivals.filter((r) => simulateCapstonePvp(dummyProj, r).winner === 'left').length;

  // Keep top 2 elites unchanged so fitness never regresses, breed the rest
  const nextPopulation: EvolutionGenome[] = [
    { ...scored[0].genome },
    { ...scored[Math.min(1, scored.length - 1)].genome },
  ];

  const pickParent = () => {
    const i1 = Math.floor(rng() * scored.length);
    const i2 = Math.floor(rng() * scored.length);
    return scored[i1].fitness >= scored[i2].fitness ? scored[i1].genome : scored[i2].genome;
  };

  while (nextPopulation.length < population.length) {
    const child = crossoverGenomes(pickParent(), pickParent(), rng);
    nextPopulation.push(mutateGenome(child, mutationRate, rng));
  }

  return {
    nextPopulation,
    snapshot: {
      gen,
      bestFitness: best.fitness,
      avgFitness,
      bestGenome: best.genome,
      bestCode,
      bossScore: vmBoss.totalScore,
      bossCleared: vmBoss.bossesCleared,
      pvpWins,
    },
  };
}

// =============================================================================
// 2. Linear Scoring Model / Perceptron (Score = w·x + b -> argmax)
// =============================================================================

export interface LinearPolicyWeights {
  wBurstEn: number;
  wFinish: number;
  wShieldHeavy: number;
  wShieldLowHp: number;
  wHealLowHp: number;
  wHealLowEn: number;
  bCharge: number;
  bStrike: number;
  shieldMod: 2 | 3;
}

export function createDefaultLinearWeights(): LinearPolicyWeights {
  return {
    wBurstEn: 2,
    wFinish: 180,
    wShieldHeavy: 220,
    wShieldLowHp: 1,
    wHealLowHp: 3,
    wHealLowEn: 1,
    bCharge: -60,
    bStrike: 95,
    shieldMod: 3,
  };
}

export function scoreLinearActions(
  w: LinearPolicyWeights,
  hp: number,
  bossHp: number,
  energy: number,
  turn: number,
): {
  OVERDRIVE: number;
  SHIELD: number;
  CHARGE: number;
  STRIKE: number;
  best: CapstoneMove;
} {
  const isHeavy = turn % w.shieldMod === 0 ? 1 : 0;
  const canOverdrive = energy >= 40 ? 1 : 0;
  const canShield = energy >= 15 ? 1 : 0;
  const lowBoss = bossHp <= 36 ? 1 : 0;

  const OVERDRIVE =
    canOverdrive * (energy * w.wBurstEn + lowBoss * w.wFinish + 40) -
    (1 - canOverdrive) * 999;
  const SHIELD =
    canShield * (isHeavy * w.wShieldHeavy + (100 - hp) * w.wShieldLowHp + 10) -
    (1 - canShield) * 999;
  const CHARGE = (100 - hp) * w.wHealLowHp + (100 - energy) * w.wHealLowEn + w.bCharge;
  const STRIKE = w.bStrike;

  // Deterministic tie-break order matches generated Java if/else chain
  let best: CapstoneMove = 'STRIKE';
  if (OVERDRIVE >= SHIELD && OVERDRIVE >= CHARGE && OVERDRIVE >= STRIKE) best = 'OVERDRIVE';
  else if (SHIELD >= CHARGE && SHIELD >= STRIKE) best = 'SHIELD';
  else if (CHARGE >= STRIKE) best = 'CHARGE';

  return { OVERDRIVE, SHIELD, CHARGE, STRIKE, best };
}

export function compileLinearPolicyToJava(w: LinearPolicyWeights): string {
  const biasTerm = w.bCharge >= 0 ? `+ ${w.bCharge}` : `- ${Math.abs(w.bCharge)}`;
  return [
    '// Linear Scoring Perceptron: Score(action) = w * features + bias -> argmax',
    'static String decideMove(int hp, int bossHp, int energy, int turn) {',
    '    int isHeavy = 0;',
    `    if (turn % ${w.shieldMod} == 0) {`,
    '        isHeavy = 1;',
    '    }',
    '    int lowBoss = 0;',
    '    if (bossHp <= 36) {',
    '        lowBoss = 1;',
    '    }',
    '    int sOver = 0 - 999;',
    '    if (energy >= 40) {',
    `        sOver = energy * ${w.wBurstEn} + lowBoss * ${w.wFinish} + 40;`,
    '    }',
    '    int sShield = 0 - 999;',
    '    if (energy >= 15) {',
    `        sShield = isHeavy * ${w.wShieldHeavy} + (100 - hp) * ${w.wShieldLowHp} + 10;`,
    '    }',
    `    int sCharge = (100 - hp) * ${w.wHealLowHp} + (100 - energy) * ${w.wHealLowEn} ${biasTerm};`,
    `    int sStrike = ${w.bStrike};`,
    '    if (sOver >= sShield && sOver >= sCharge && sOver >= sStrike) {',
    '        return "OVERDRIVE";',
    '    } else if (sShield >= sCharge && sShield >= sStrike) {',
    '        return "SHIELD";',
    '    } else if (sCharge >= sStrike) {',
    '        return "CHARGE";',
    '    }',
    '    return "STRIKE";',
    '}',
  ].join('\n');
}

export function stepLinearHillClimb(
  current: LinearPolicyWeights,
  objective: MlObjective,
  rng: () => number,
): { weights: LinearPolicyWeights; fitness: number; improved: boolean } {
  const baseFit = evaluatePolicyFitness(
    (hp, bHp, en, t) => scoreLinearActions(current, hp, bHp, en, t).best,
    objective,
  );
  let bestW = current;
  let bestFit = baseFit;

  for (let i = 0; i < 8; i++) {
    const cand: LinearPolicyWeights = {
      wBurstEn:
        rng() < 0.3 ? clampInt(current.wBurstEn + (rng() < 0.5 ? -1 : 1), 0, 6) : current.wBurstEn,
      wFinish:
        rng() < 0.3
          ? clampInt(current.wFinish + (rng() < 0.5 ? -40 : 40), 0, 320)
          : current.wFinish,
      wShieldHeavy:
        rng() < 0.3
          ? clampInt(current.wShieldHeavy + (rng() < 0.5 ? -40 : 40), 0, 360)
          : current.wShieldHeavy,
      wShieldLowHp:
        rng() < 0.25
          ? clampInt(current.wShieldLowHp + (rng() < 0.5 ? -1 : 1), 0, 4)
          : current.wShieldLowHp,
      wHealLowHp:
        rng() < 0.3
          ? clampInt(current.wHealLowHp + (rng() < 0.5 ? -1 : 1), 0, 6)
          : current.wHealLowHp,
      wHealLowEn:
        rng() < 0.25
          ? clampInt(current.wHealLowEn + (rng() < 0.5 ? -1 : 1), 0, 4)
          : current.wHealLowEn,
      bCharge:
        rng() < 0.35
          ? clampInt(current.bCharge + (rng() < 0.5 ? -25 : 25), -150, 100)
          : current.bCharge,
      bStrike:
        rng() < 0.3
          ? clampInt(current.bStrike + (rng() < 0.5 ? -15 : 15), 40, 220)
          : current.bStrike,
      shieldMod: rng() < 0.15 ? (current.shieldMod === 3 ? 2 : 3) : current.shieldMod,
    };

    const fit = evaluatePolicyFitness(
      (hp, bHp, en, t) => scoreLinearActions(cand, hp, bHp, en, t).best,
      objective,
    );
    if (fit > bestFit) {
      bestFit = fit;
      bestW = cand;
    }
  }

  return {
    weights: bestW,
    fitness: bestFit,
    improved: bestFit > baseFit,
  };
}

// =============================================================================
// 3. Decision Boundary Heatmap & Train/Test Overfitting Diagnosis
// =============================================================================

export const DECISION_HP_STEPS = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10] as const;
export const DECISION_EN_STEPS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 100] as const;

export interface DecisionGridCell {
  hp: number;
  energy: number;
  move: CapstoneMove | 'FAULT';
}

export function computeDecisionBoundary(
  code: string,
  bossHp: number,
  turn: number,
): {
  grid: DecisionGridCell[][];
  hasError: boolean;
  counts: Record<CapstoneMove | 'FAULT', number>;
} {
  const compiled = compileProgram(code);
  const counts: Record<CapstoneMove | 'FAULT', number> = {
    STRIKE: 0,
    OVERDRIVE: 0,
    SHIELD: 0,
    CHARGE: 0,
    FAULT: 0,
  };
  let hasError = false;

  const grid: DecisionGridCell[][] = DECISION_HP_STEPS.map((hp) =>
    DECISION_EN_STEPS.map((energy) => {
      const res = runCompiledMethod(compiled, 'decideMove', [hp, bossHp, energy, turn], {
        maxSteps: 600,
      });
      let move: CapstoneMove | 'FAULT' = 'FAULT';
      if (res.ok && res.returnValue?.type === 'String') {
        const raw = String(res.returnValue.value).trim().toUpperCase();
        if (raw === 'STRIKE' || raw === 'OVERDRIVE' || raw === 'SHIELD' || raw === 'CHARGE') {
          move = raw;
        } else {
          hasError = true;
        }
      } else {
        hasError = true;
      }
      counts[move]++;
      return { hp, energy, move };
    }),
  );

  return { grid, hasError, counts };
}

export interface OverfittingReport {
  trainScore: number;
  trainPct: number;
  bossesCleared: number;
  testMutatorsPassed: number;
  testPvpWins: number;
  testPct: number;
  gapPct: number;
  status: 'balanced' | 'overfit' | 'underfit';
  mutatorDetails: Array<{ id: BossMutatorId; won: boolean }>;
  pvpDetails: Array<{ mechName: string; won: boolean; turnsUsed: number }>;
  diagnosis: BiText;
}

export function evaluateOverfittingReport(
  project: CapstoneProject,
): OverfittingReport {
  const trainReport = evaluateCapstoneAllBosses(project.code, project.nodes, 'none');
  const trainPct = Math.min(100, Math.round((trainReport.totalScore / 850) * 100));

  const mutatorDetails = MUTATORS_LIST.map((id) => ({
    id,
    won: simulateCapstoneBoss(project.code, CAPSTONE_BOSSES[1], project.nodes, id).won,
  }));
  const testMutatorsPassed = mutatorDetails.filter((m) => m.won).length;

  const rivals = createCapstoneRivals('en');
  const pvpDetails = rivals.map((r) => {
    const res = simulateCapstonePvp(project, r);
    return {
      mechName: r.mechName,
      won: res.winner === 'left',
      turnsUsed: res.turnsUsed,
    };
  });
  const testPvpWins = pvpDetails.filter((p) => p.won).length;

  const testPct = Math.round(((testMutatorsPassed + testPvpWins) / 9) * 100);
  const gapPct = trainPct - testPct;

  let status: OverfittingReport['status'] = 'balanced';
  let diagnosis: BiText = {
    en: 'Well-Generalized: your strategy handles both standard Bosses and unseen Mutators/PvP rivals cleanly.',
    zh: '泛化能力優良！這套策略同時兼顧標準訓練場與未見過的突變／1v1 對戰測試集。',
  };

  if (trainPct < 50 && testPct < 45) {
    status = 'underfit';
    diagnosis = {
      en: 'Underfitting: model is still too simple on both Train and Test sets. Tune thresholds or try the Evolutionary Trainer.',
      zh: '欠擬合（Underfitting）：模型在訓練場與測試集表現都偏低，建議增加護盾／回血條件或交給「演化調參」探索！',
    };
  } else if (gapPct >= 28) {
    status = 'overfit';
    diagnosis = {
      en: `Overfitting Alert (${gapPct}% gap): memorized Standard Boss turn % 3 patterns, but struggles against unseen Mutators or 1v1 AI!`,
      zh: `過擬合警報（落差 ${gapPct}%）：這套規則「背熟」了標準 Boss 的第 3 回合重砲，卻在突變試煉或 1v1 實戰大幅掉分！`,
    };
  }

  return {
    trainScore: trainReport.totalScore,
    trainPct,
    bossesCleared: trainReport.bossesCleared,
    testMutatorsPassed,
    testPvpWins,
    testPct,
    gapPct,
    status,
    mutatorDetails,
    pvpDetails,
    diagnosis,
  };
}
