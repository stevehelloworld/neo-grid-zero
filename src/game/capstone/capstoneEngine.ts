import { BiText, Lang } from '../../engine/i18n/text';
import { compileProgram, runCompiledMethod, RunResult } from '../../engine/vm';

export type CapstoneMove = 'STRIKE' | 'OVERDRIVE' | 'SHIELD' | 'CHARGE';
export type CapstoneVar = 'hp' | 'bossHp' | 'energy' | 'turn' | 'turnMod3';
export type CapstoneOp = '==' | '<=' | '<' | '>=' | '>';
export type CapstoneCombinator = 'none' | '&&' | '||';
export type CapstoneAccent = 'cyan' | 'lime' | 'amber' | 'crimson';

export interface FlowCondition {
  variable: CapstoneVar;
  op: CapstoneOp;
  value: number;
}

export interface FlowRuleNode {
  id: string;
  label: string;
  primary: FlowCondition;
  combinator: CapstoneCombinator;
  secondary?: FlowCondition;
  action: CapstoneMove;
}

export interface CapstoneProject {
  version: 1;
  mechName: string;
  author: string;
  pitch: string;
  accent: CapstoneAccent;
  nodes: FlowRuleNode[];
  defaultAction: CapstoneMove;
  code: string;
  updatedAt: number;
  medals?: string[];
}

export interface BossTierSpec {
  id: string;
  tier: number;
  name: BiText;
  codeName: string;
  maxHp: number;
  baseDmg: number;
  heavyEvery?: number;
  heavyDmg?: number;
  enrageHp?: number;
  enrageBonus?: number;
  overclockAfter?: number;
  maxTurns: number;
  summary: BiText;
}

export interface CapstoneTurnLog {
  turn: number;
  startHp: number;
  startBossHp: number;
  startEnergy: number;
  move: CapstoneMove | 'FAULT';
  validMove: boolean;
  playerDmg: number;
  bossDmg: number;
  bossIncoming: number;
  heavyIncoming: boolean;
  enraged: boolean;
  healed: number;
  energyDelta: number;
  endHp: number;
  endBossHp: number;
  endEnergy: number;
  matchedNodeId: string | 'default' | null;
  note: BiText;
}

export interface CapstoneBossResult {
  boss: BossTierSpec;
  won: boolean;
  turnsUsed: number;
  finalHp: number;
  finalBossHp: number;
  totalDamageDealt: number;
  score: number;
  logs: CapstoneTurnLog[];
  error?: { line: number; message: string };
  lastRun?: RunResult;
}

export interface CapstoneEvalReport {
  ok: boolean;
  bossesCleared: number;
  totalScore: number;
  rank: 'S' | 'A' | 'B' | 'C';
  results: CapstoneBossResult[];
  syntaxError?: { line: number; message: string };
}

export const CAPSTONE_STORAGE_KEY = 'neo-grid-capstone-v2';
export const CAPSTONE_PROGRESS_KEY = 'neo-grid-capstone-progress-v1';
export const CAPSTONE_LOADOUTS_KEY = 'neo-grid-capstone-loadouts-v1';

export type CapstoneLoadoutSlotId = 'main' | 'trial' | 'pvp';

export interface CapstoneLoadoutSlot {
  code: string;
  nodes: FlowRuleNode[];
  defaultAction: CapstoneMove;
  savedAt: number;
}

export interface CapstoneLoadoutState {
  activeSlot: CapstoneLoadoutSlotId;
  slots: Record<CapstoneLoadoutSlotId, CapstoneLoadoutSlot>;
}

export const CAPSTONE_PLAYER_MAX_HP = 100;
export const CAPSTONE_PLAYER_MAX_ENERGY = 100;
export const CAPSTONE_PLAYER_START_ENERGY = 30;

export type BossMutatorId = 'none' | 'rapid' | 'siphon' | 'mirror' | 'regen';

export interface BossMutatorSpec {
  id: BossMutatorId;
  name: BiText;
  badge: BiText;
  ruleCode: string;
  desc: BiText;
}

export const CAPSTONE_MUTATORS: BossMutatorSpec[] = [
  {
    id: 'none',
    name: { en: 'Standard Mode', zh: '標準實戰模式' },
    badge: { en: 'STD', zh: '標準' },
    ruleCode: 'normal rules',
    desc: {
      en: 'Official Demo Day rules (counts toward 1000-pt ranking).',
      zh: '期末計分標準規則（計入 1000 分總榜與 RANK 評等）。',
    },
  },
  {
    id: 'rapid',
    name: { en: 'Rapid Artillery', zh: '高頻重砲突變' },
    badge: { en: '⚡ 重砲頻率+1', zh: '⚡ 高頻重砲' },
    ruleCode: 'turn % 2 == 0: 75% rapid heavy (+3T overclock)',
    desc: {
      en: 'Boss fires 75%-caliber rapid heavy cannon every 2 turns (turn % 2 == 0: 32 / 38 / 39 DMG; Overclock delayed +3T).',
      zh: 'Boss 改為每 2 回合連發輕量化重砲（turn % 2 == 0：32 / 38 / 39 傷，暴走延後 3 回合）！',
    },
  },
  {
    id: 'siphon',
    name: { en: 'Energy Siphon', zh: '能源汲取突變' },
    badge: { en: '🔋 汲取能量', zh: '🔋 能源汲取' },
    ruleCode: 'onHit: energy -= shielded ? 5 : 10',
    desc: {
      en: 'Every Boss hit drains -10 EN (cut to -5 EN when SHIELD succeeds).',
      zh: 'Boss 每次命中額外吸走 -10 能量（成功開盾可減半為 -5 能量）！',
    },
  },
  {
    id: 'mirror',
    name: { en: 'Odd-Turn Mirror Armor', zh: '奇數反傷裝甲' },
    badge: { en: '🪞 奇數反傷', zh: '🪞 奇偶反傷' },
    ruleCode: 'if (turn % 2 == 1) reflect 30%',
    desc: {
      en: 'On odd turns (turn % 2 == 1), 30% of your attack damage reflects back to you!',
      zh: '單數回合（turn % 2 == 1）反彈你 30% 攻擊傷害，逼你抓偶數回合再開大招！',
    },
  },
  {
    id: 'regen',
    name: { en: 'Armor Regeneration', zh: '裝甲再生突變' },
    badge: { en: '🧬 Armor Regen', zh: '🧬 裝甲再生' },
    ruleCode: 'dmg >= 30 ? +8 Armor Break : bossHp += 5',
    desc: {
      en: 'Boss repairs +5 HP if hit < 30 DMG, but OVERDRIVE (>=30 DMG) triggers Armor Break (+8 bonus DMG & blocks regen)!',
      zh: '未達 30 傷時 Boss 回 +5 HP；但 OVERDRIVE 觸發弱點破甲（額外 +8 傷並阻斷再生）！',
    },
  },
];

export const CAPSTONE_BOSSES: BossTierSpec[] = [
  {
    id: 'tier-1',
    tier: 1,
    name: { en: 'Drone-01 Sentinel', zh: '訓練哨兵 DRONE-01' },
    codeName: 'DRONE-01',
    maxHp: 105,
    baseDmg: 18,
    overclockAfter: 8,
    maxTurns: 20,
    summary: {
      en: 'Hits for 18 DMG/turn and Overclocks (+12/turn) after Turn 8 until KO! Weave OVERDRIVE bursts.',
      zh: '每回合造成 18 點傷害，第 9 回合起進入高壓暴走（每回合+12 傷）直打到倒下為止！',
    },
  },
  {
    id: 'tier-2',
    tier: 2,
    name: { en: 'Pulse Titan', zh: '脈衝泰坦 TITAN-X' },
    codeName: 'PULSE TITAN',
    maxHp: 135,
    baseDmg: 14,
    heavyEvery: 3,
    heavyDmg: 50,
    overclockAfter: 13,
    maxTurns: 24,
    summary: {
      en: 'Fires 50 DMG heavy beam on turn % 3 == 0, and Overclocks (+12/turn) after Turn 13!',
      zh: '每逢 3 的倍數回合（turn % 3 == 0）轟 50 重砲，第 14 回合起進入超載暴走！',
    },
  },
  {
    id: 'tier-3',
    tier: 3,
    name: { en: 'Aether Overlord', zh: '虛空主宰 OVERLORD' },
    codeName: 'OVERLORD',
    maxHp: 162,
    baseDmg: 16,
    heavyEvery: 3,
    heavyDmg: 52,
    enrageHp: 65,
    enrageBonus: 6,
    overclockAfter: 17,
    maxTurns: 28,
    summary: {
      en: 'Heavy blast every 3 turns (52 DMG), enrages (+6) at <=65 HP, Overclocks after Turn 17!',
      zh: '每 3 回合轟出 52 傷害、bossHp <= 65 時狂暴 +6 傷，第 18 回合起進入超載暴走！',
    },
  },
];

export const CAPSTONE_MOVE_INFO: Record<
  CapstoneMove,
  { label: BiText; cost: number; desc: BiText; color: string }
> = {
  STRIKE: {
    label: { en: 'STRIKE', zh: '基礎打擊 STRIKE' },
    cost: 0,
    desc: { en: '14 DMG, +15 Energy', zh: '14 傷害，+15 能量' },
    color: '#00F0FF',
  },
  OVERDRIVE: {
    label: { en: 'OVERDRIVE', zh: '超載爆發 OVERDRIVE' },
    cost: 40,
    desc: { en: 'Needs >=40 EN: 36 DMG (else 5 DMG overheat)', zh: '耗 40 能量：36 傷害（能量不足僅 5 傷）' },
    color: '#B8FF3C',
  },
  SHIELD: {
    label: { en: 'SHIELD', zh: '脈衝護盾 SHIELD' },
    cost: 15,
    desc: { en: 'Needs >=15 EN: -75% DMG + 10 counter DMG', zh: '耗 15 能量：減傷 75% 並反彈 10 傷害' },
    color: '#38BDF8',
  },
  CHARGE: {
    label: { en: 'CHARGE', zh: '緊急充能 CHARGE' },
    cost: 0,
    desc: { en: '+26 HP & +30 Energy', zh: '回復 +26 HP 並補充 +30 能量' },
    color: '#FF9500',
  },
};

export function formatConditionExpr(cond: FlowCondition): string {
  const lhs = cond.variable === 'turnMod3' ? 'turn % 3' : cond.variable;
  return `${lhs} ${cond.op} ${cond.value}`;
}

export function formatRuleExpression(rule: FlowRuleNode): string {
  const p = formatConditionExpr(rule.primary);
  if (rule.combinator === 'none' || !rule.secondary) {
    return p;
  }
  return `${p} ${rule.combinator} ${formatConditionExpr(rule.secondary)}`;
}

function evalCond(
  cond: FlowCondition,
  st: { hp: number; bossHp: number; energy: number; turn: number },
): boolean {
  const lhs = cond.variable === 'turnMod3' ? st.turn % 3 : st[cond.variable];
  const rhs = cond.value;
  switch (cond.op) {
    case '==':
      return lhs === rhs;
    case '<=':
      return lhs <= rhs;
    case '<':
      return lhs < rhs;
    case '>=':
      return lhs >= rhs;
    case '>':
      return lhs > rhs;
  }
}

export function matchFlowchartNode(
  nodes: FlowRuleNode[],
  st: { hp: number; bossHp: number; energy: number; turn: number },
): string | 'default' {
  for (const node of nodes) {
    const first = evalCond(node.primary, st);
    if (node.combinator === 'none' || !node.secondary) {
      if (first) return node.id;
    } else if (node.combinator === '&&') {
      if (first && evalCond(node.secondary, st)) return node.id;
    } else if (first || evalCond(node.secondary, st)) {
      return node.id;
    }
  }
  return 'default';
}

export function compileFlowchartToJava(
  nodes: FlowRuleNode[],
  defaultAction: CapstoneMove,
): string {
  const lines: string[] = [
    '// Return one of: "STRIKE", "OVERDRIVE", "SHIELD", "CHARGE"',
    'static String decideMove(int hp, int bossHp, int energy, int turn) {',
  ];

  nodes.forEach((node, idx) => {
    const expr = formatRuleExpression(node);
    const keyword = idx === 0 ? 'if' : 'else if';
    const cleanLabel = node.label.replace(/[\r\n]/g, ' ').trim();
    if (cleanLabel) {
      lines.push(`    // ${idx + 1}. ${cleanLabel}`);
    }
    lines.push(`    ${keyword} (${expr}) {`);
    lines.push(`        return "${node.action}";`);
    lines.push('    }');
  });

  lines.push(`    return "${defaultAction}";`);
  lines.push('}');
  return lines.join('\n');
}

export function createDefaultCapstoneProject(lang: Lang = 'zh-Hant'): CapstoneProject {
  const nodes: FlowRuleNode[] = [
    {
      id: 'r1',
      label: lang === 'zh-Hant' ? '血量見底先緊急補血' : 'Emergency recharge when critically low',
      primary: { variable: 'hp', op: '<=', value: 30 },
      combinator: 'none',
      action: 'CHARGE',
    },
  ];
  const defaultAction: CapstoneMove = 'STRIKE';
  return {
    version: 1,
    mechName: 'MK-01 ROOKIE',
    author: lang === 'zh-Hant' ? '新手駕駛' : 'Pilot',
    pitch:
      lang === 'zh-Hant'
        ? '只裝了基礎保命迴圈的新手機甲，連哨兵都過不了！請親自設計超載爆發與舉盾時機。'
        : 'Starter frame with only a basic emergency heal loop — upgrade its decision tree to beat all 3 bosses!',
    accent: 'cyan',
    nodes,
    defaultAction,
    code: compileFlowchartToJava(nodes, defaultAction),
    updatedAt: Date.now(),
  };
}

const VALID_MOVES = new Set<string>(['STRIKE', 'OVERDRIVE', 'SHIELD', 'CHARGE']);

export interface ResolvedAction {
  move: CapstoneMove;
  validMove: boolean;
  playerDmg: number;
  healed: number;
  shielded: boolean;
  energyDelta: number;
  noteEn: string;
  noteZh: string;
}

export function resolveMoveAction(rawMove: string, energy: number, hp: number): ResolvedAction {
  const validMove = VALID_MOVES.has(rawMove);
  const move: CapstoneMove = validMove ? (rawMove as CapstoneMove) : 'STRIKE';

  if (!validMove) {
    return {
      move,
      validMove: false,
      playerDmg: 4,
      healed: 0,
      shielded: false,
      energyDelta: 0,
      noteEn: `Unknown move "${rawMove}" -> weak fallback strike (4 DMG)`,
      noteZh: `未知指令 "${rawMove}" 降級普攻（僅 4 傷）`,
    };
  }
  if (move === 'STRIKE') {
    return {
      move,
      validMove: true,
      playerDmg: 14,
      healed: 0,
      shielded: false,
      energyDelta: 15,
      noteEn: 'STRIKE dealt 14 DMG (+15 EN)',
      noteZh: '基礎打擊造成 14 傷害（+15 能量）',
    };
  }
  if (move === 'OVERDRIVE') {
    if (energy >= 40) {
      return {
        move,
        validMove: true,
        playerDmg: 36,
        healed: 0,
        shielded: false,
        energyDelta: -40,
        noteEn: 'OVERDRIVE unleashed 36 DMG (-40 EN)',
        noteZh: '超載爆發轟出 36 傷害（-40 能量）',
      };
    }
    return {
      move,
      validMove: true,
      playerDmg: 5,
      healed: 0,
      shielded: false,
      energyDelta: -energy,
      noteEn: 'OVERDRIVE lacked 40 EN -> overheated for 5 DMG!',
      noteZh: '能量不足 40 硬開大招，引擎過熱只剩 5 傷！',
    };
  }
  if (move === 'SHIELD') {
    if (energy >= 15) {
      return {
        move,
        validMove: true,
        playerDmg: 10,
        healed: 0,
        shielded: true,
        energyDelta: -15,
        noteEn: 'SHIELD blocked 75% incoming & countered 10 DMG',
        noteZh: '脈衝護盾格擋 75% 傷害並反擊 10 點！',
      };
    }
    return {
      move,
      validMove: true,
      playerDmg: 4,
      healed: 0,
      shielded: false,
      energyDelta: 0,
      noteEn: 'SHIELD lacked 15 EN -> shield failed!',
      noteZh: '能量不足 15，護盾展開失敗！',
    };
  }
  const healed = Math.min(CAPSTONE_PLAYER_MAX_HP - hp, 26);
  return {
    move: 'CHARGE',
    validMove: true,
    playerDmg: 0,
    healed,
    shielded: false,
    energyDelta: 30,
    noteEn: `CHARGE restored +${healed} HP & +30 EN`,
    noteZh: `緊急充能回復 +${healed} HP、+30 能量`,
  };
}

function resolveEffectiveBossSchedule(
  boss: BossTierSpec,
  mutator: BossMutatorId = 'none',
): { heavyEvery?: number; heavyDmg?: number; overclockAfter?: number } {
  const heavyEvery = mutator === 'rapid' ? 2 : boss.heavyEvery;
  const heavyDmg =
    mutator === 'rapid'
      ? boss.heavyDmg
        ? Math.round(boss.heavyDmg * 0.75)
        : 32
      : boss.heavyDmg;
  const overclockAfter = boss.overclockAfter
    ? boss.overclockAfter + (mutator === 'rapid' ? 3 : 0)
    : undefined;
  return { heavyEvery, heavyDmg, overclockAfter };
}

export function simulateCapstoneBoss(
  code: string,
  boss: BossTierSpec,
  nodes: FlowRuleNode[] = [],
  mutator: BossMutatorId = 'none',
): CapstoneBossResult {
  let hp = CAPSTONE_PLAYER_MAX_HP;
  let bossHp = boss.maxHp;
  let energy = CAPSTONE_PLAYER_START_ENERGY;
  let totalDamageDealt = 0;
  const logs: CapstoneTurnLog[] = [];
  let lastRun: RunResult | undefined;
  const compiled = compileProgram(code);

  for (let turn = 1; turn <= boss.maxTurns; turn++) {
    const startHp = hp;
    const startBossHp = bossHp;
    const startEnergy = energy;
    const matchedNodeId = matchFlowchartNode(nodes, { hp, bossHp, energy, turn });

    const run = runCompiledMethod(compiled, 'decideMove', [hp, bossHp, energy, turn], {
      maxSteps: 600,
    });
    lastRun = run;

    if (!run.ok || run.returnValue?.type !== 'String') {
      const errMsg = run.error?.message ?? 'decideMove must return a String move';
      const errLine = run.error?.line ?? 1;
      logs.push({
        turn,
        startHp,
        startBossHp,
        startEnergy,
        move: 'FAULT',
        validMove: false,
        playerDmg: 0,
        bossDmg: 0,
        bossIncoming: 0,
        heavyIncoming: false,
        enraged: false,
        healed: 0,
        energyDelta: 0,
        endHp: startHp,
        endBossHp: startBossHp,
        endEnergy: startEnergy,
        matchedNodeId,
        note: { en: `Error L${errLine}: ${errMsg}`, zh: `第 ${errLine} 行錯誤：${errMsg}` },
      });
      return {
        boss,
        won: false,
        turnsUsed: turn,
        finalHp: hp,
        finalBossHp: bossHp,
        totalDamageDealt,
        score: 0,
        logs,
        error: { line: errLine, message: errMsg },
        lastRun: run,
      };
    }

    const rawMove = String(run.returnValue.value).trim().toUpperCase();
    const resolved = resolveMoveAction(rawMove, energy, hp);
    const { move, validMove, healed, shielded, energyDelta } = resolved;
    let { playerDmg, noteEn, noteZh } = resolved;

    if (mutator === 'regen' && playerDmg >= 30) {
      playerDmg += 8;
      noteEn += ' | Armor Break +8 DMG (No Regen)';
      noteZh += '｜超載破甲 +8 傷（阻斷再生）';
    }

    hp = Math.min(CAPSTONE_PLAYER_MAX_HP, hp + healed);
    energy = Math.max(0, Math.min(CAPSTONE_PLAYER_MAX_ENERGY, energy + energyDelta));
    bossHp = Math.max(0, bossHp - playerDmg);
    totalDamageDealt += playerDmg;

    // Mirror armor reflects 30% on odd turns
    if (mutator === 'mirror' && turn % 2 === 1 && playerDmg > 0) {
      const reflected = Math.round(playerDmg * 0.3);
      hp = Math.max(0, hp - reflected);
      noteEn += ` | Mirror -${reflected} HP`;
      noteZh += `｜奇數反傷 -${reflected} HP`;
    }

    const schedule = resolveEffectiveBossSchedule(boss, mutator);
    const heavyIncoming = Boolean(schedule.heavyEvery && turn % schedule.heavyEvery === 0);
    const enraged = Boolean(boss.enrageHp && bossHp <= boss.enrageHp);
    const overclockBonus =
      schedule.overclockAfter && turn > schedule.overclockAfter
        ? (turn - schedule.overclockAfter) * 12
        : 0;
    let bossIncoming = 0;
    let bossDmg = 0;

    if (bossHp > 0 && hp > 0) {
      bossIncoming =
        (heavyIncoming && schedule.heavyDmg ? schedule.heavyDmg : boss.baseDmg) +
        (enraged && boss.enrageBonus ? boss.enrageBonus : 0) +
        overclockBonus;
      bossDmg = shielded ? Math.round(bossIncoming * 0.25) : bossIncoming;
      hp = Math.max(0, hp - bossDmg);

      if (overclockBonus > 0) {
        noteEn += ` | Overclock +${overclockBonus}`;
        noteZh += `｜超載暴走 +${overclockBonus}`;
      }

      if (mutator === 'siphon' && bossDmg > 0) {
        const drain = shielded ? 5 : 10;
        energy = Math.max(0, energy - drain);
        noteEn += ` | Siphon -${drain} EN`;
        noteZh += `｜能源汲取 -${drain} EN`;
      }

      if (mutator === 'regen' && playerDmg < 30) {
        const regenAmt = Math.min(5, boss.maxHp - bossHp);
        if (regenAmt > 0) {
          bossHp += regenAmt;
          noteEn += ` | Regen +${regenAmt} HP`;
          noteZh += `｜裝甲再生 +${regenAmt} HP`;
        }
      }
    }

    logs.push({
      turn,
      startHp,
      startBossHp,
      startEnergy,
      move,
      validMove,
      playerDmg,
      bossDmg,
      bossIncoming,
      heavyIncoming,
      enraged,
      healed,
      energyDelta,
      endHp: hp,
      endBossHp: bossHp,
      endEnergy: energy,
      matchedNodeId,
      note: { en: noteEn, zh: noteZh },
    });

    if (bossHp <= 0 || hp <= 0) {
      break;
    }
  }

  const won = bossHp <= 0 && hp > 0;
  const turnsUsed = logs.length;
  const speedCap = boss.overclockAfter ? boss.overclockAfter + 1 : boss.maxTurns;
  const score = won
    ? Math.round(220 + hp * 1.2 + Math.max(0, speedCap - turnsUsed) * 5)
    : Math.round((totalDamageDealt / boss.maxHp) * 85);

  return {
    boss,
    won,
    turnsUsed,
    finalHp: hp,
    finalBossHp: bossHp,
    totalDamageDealt,
    score,
    logs,
    lastRun,
  };
}

export function evaluateCapstoneAllBosses(
  code: string,
  nodes: FlowRuleNode[] = [],
  mutator: BossMutatorId = 'none',
): CapstoneEvalReport {
  const results = CAPSTONE_BOSSES.map((boss) => simulateCapstoneBoss(code, boss, nodes, mutator));
  const syntaxError = results.find((r) => r.error)?.error;
  const bossesCleared = results.filter((r) => r.won).length;
  const totalScore = Math.min(
    1000,
    results.reduce((acc, r) => acc + r.score, 0),
  );
  const rank: 'S' | 'A' | 'B' | 'C' =
    bossesCleared === 3 && totalScore >= 780
      ? 'S'
      : bossesCleared >= 2
        ? 'A'
        : bossesCleared >= 1
          ? 'B'
          : 'C';

  return {
    ok: !syntaxError,
    bossesCleared,
    totalScore,
    rank,
    results,
    syntaxError,
  };
}

export function predictBossNextAttack(
  boss: BossTierSpec,
  nextTurn: number,
  currentBossHp: number,
  mutator: BossMutatorId = 'none',
): { dmg: number; heavy: boolean; enraged: boolean; overclock: boolean } {
  const schedule = resolveEffectiveBossSchedule(boss, mutator);
  const heavy = Boolean(schedule.heavyEvery && nextTurn % schedule.heavyEvery === 0);
  const enraged = Boolean(boss.enrageHp && currentBossHp <= boss.enrageHp);
  const overclockBonus =
    schedule.overclockAfter && nextTurn > schedule.overclockAfter
      ? (nextTurn - schedule.overclockAfter) * 12
      : 0;
  const dmg =
    (heavy && schedule.heavyDmg ? schedule.heavyDmg : boss.baseDmg) +
    (enraged && boss.enrageBonus ? boss.enrageBonus : 0) +
    overclockBonus;
  return { dmg, heavy, enraged, overclock: overclockBonus > 0 };
}

export function diagnoseBattleResult(result: CapstoneBossResult, lang: Lang): string {
  if (result.error) {
    return lang === 'zh-Hant'
      ? `第 ${result.error.line} 行語法／執行錯誤：${result.error.message}`
      : `Line ${result.error.line} error: ${result.error.message}`;
  }

  if (result.won) {
    return lang === 'zh-Hant'
      ? `第 ${result.turnsUsed} 回合擊破！剩餘 ${result.finalHp} HP，總輸出 ${result.totalDamageDealt} 點`
      : `Cleared in ${result.turnsUsed} turns! ${result.finalHp} HP left, ${result.totalDamageDealt} total DMG.`;
  }

  if (result.finalHp <= 0) {
    const heavyThreshold = (result.boss.heavyDmg ?? 999) * 0.5;
    const unshieldedHeavies = result.logs.filter(
      (l) => l.heavyIncoming && l.bossDmg >= heavyThreshold,
    );
    const overheats = result.logs.filter((l) => l.move === 'OVERDRIVE' && l.playerDmg <= 5);
    const lastLog = result.logs[result.logs.length - 1];

    if (unshieldedHeavies.length > 0) {
      const heavyTotal = unshieldedHeavies.reduce((acc, l) => acc + l.bossDmg, 0);
      return lang === 'zh-Hant'
        ? `第 ${result.turnsUsed} 回合陣亡：有 ${unshieldedHeavies.length} 次重砲未用 SHIELD 格擋（重砲累計傷害 ${heavyTotal}）`
        : `Defeated T${result.turnsUsed}: ${unshieldedHeavies.length} unshielded heavy blast(s) (${heavyTotal} DMG) — add SHIELD on turn % ${result.boss.heavyEvery} == 0.`;
    }

    if (overheats.length > 0) {
      return lang === 'zh-Hant'
        ? `第 ${result.turnsUsed} 回合陣亡：觸發 ${overheats.length} 次能量不足過熱（OVERDRIVE 需 energy >= 40）`
        : `Defeated T${result.turnsUsed}: ${overheats.length} OVERDRIVE overheat(s) (requires energy >= 40).`;
    }

    if (lastLog?.enraged) {
      return lang === 'zh-Hant'
        ? `第 ${result.turnsUsed} 回合於狂暴階段陣亡（Boss 僅剩 ${result.finalBossHp} HP），建議提早補血或搶爆發`
        : `Defeated T${result.turnsUsed} during Boss enrage (${result.finalBossHp} Boss HP left) — raise CHARGE threshold or burst earlier.`;
    }

    if (result.boss.overclockAfter && result.turnsUsed > result.boss.overclockAfter) {
      return lang === 'zh-Hant'
        ? `第 ${result.turnsUsed} 回合遭超載暴走擊毀（Boss 尚餘 ${result.finalBossHp} HP），拖太久會觸發高壓暴走，建議增加 OVERDRIVE 輸出`
        : `Defeated T${result.turnsUsed} by Boss Overclock (${result.finalBossHp} Boss HP left) — end fights earlier with OVERDRIVE.`;
    }

    return lang === 'zh-Hant'
      ? `第 ${result.turnsUsed} 回合陣亡（Boss 尚餘 ${result.finalBossHp} HP），建議檢查補血線與控能節奏`
      : `Defeated T${result.turnsUsed} with ${result.finalBossHp} Boss HP left — tune healing threshold and energy pacing.`;
  }

  return lang === 'zh-Hant'
    ? `超過 ${result.boss.maxTurns} 回合上限：Boss 尚餘 ${result.finalBossHp} HP，建議增加 OVERDRIVE 輸出頻率`
    : `Timed out after ${result.boss.maxTurns} turns (${result.finalBossHp} Boss HP left) — add more OVERDRIVE bursts.`;
}

interface CompactProjectV1 {
  v: 1;
  m: string;
  a: string;
  p: string;
  ac: CapstoneAccent;
  d: CapstoneMove;
  c: string;
  bd?: string[];
  n: Array<{
    id: string;
    l: string;
    v1: CapstoneVar;
    o1: CapstoneOp;
    x1: number;
    cb: CapstoneCombinator;
    v2?: CapstoneVar;
    o2?: CapstoneOp;
    x2?: number;
    act: CapstoneMove;
  }>;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function encodeShowcasePayload(project: CapstoneProject): string {
  const compact: CompactProjectV1 = {
    v: 1,
    m: project.mechName.slice(0, 28),
    a: project.author.slice(0, 24),
    p: project.pitch.slice(0, 90),
    ac: project.accent,
    d: project.defaultAction,
    c: project.code,
    ...(project.medals && project.medals.length > 0 ? { bd: project.medals.slice(0, 12) } : {}),
    n: project.nodes.slice(0, 6).map((node) => ({
      id: node.id,
      l: node.label.slice(0, 48),
      v1: node.primary.variable,
      o1: node.primary.op,
      x1: node.primary.value,
      cb: node.combinator,
      ...(node.combinator !== 'none' && node.secondary
        ? {
            v2: node.secondary.variable,
            o2: node.secondary.op,
            x2: node.secondary.value,
          }
        : {}),
      act: node.action,
    })),
  };
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

const VALID_VARS = new Set<string>(['hp', 'bossHp', 'energy', 'turn', 'turnMod3']);
const VALID_OPS = new Set<string>(['==', '<=', '<', '>=', '>']);
const VALID_COMBINATORS = new Set<string>(['none', '&&', '||']);
const VALID_ACCENTS = new Set<string>(['cyan', 'lime', 'amber', 'crimson']);

export function decodeShowcasePayload(encoded: string): CapstoneProject | null {
  try {
    if (!encoded || encoded.length > 16000) return null;
    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<CompactProjectV1>;
    if (!parsed || parsed.v !== 1 || typeof parsed.c !== 'string' || !Array.isArray(parsed.n)) {
      return null;
    }

    const defaultAction: CapstoneMove = VALID_MOVES.has(String(parsed.d))
      ? (parsed.d as CapstoneMove)
      : 'STRIKE';
    const accent: CapstoneAccent = VALID_ACCENTS.has(String(parsed.ac))
      ? (parsed.ac as CapstoneAccent)
      : 'cyan';

    const nodes: FlowRuleNode[] = parsed.n.slice(0, 6).map((item, idx) => {
      const v1: CapstoneVar = VALID_VARS.has(String(item.v1)) ? item.v1 : 'hp';
      const o1: CapstoneOp = VALID_OPS.has(String(item.o1)) ? item.o1 : '<=';
      const x1 = Number.isFinite(Number(item.x1)) ? Number(item.x1) : 50;
      const cb: CapstoneCombinator = VALID_COMBINATORS.has(String(item.cb)) ? item.cb : 'none';
      const act: CapstoneMove = VALID_MOVES.has(String(item.act)) ? item.act : 'STRIKE';
      const secondary =
        cb !== 'none'
          ? {
              variable: (VALID_VARS.has(String(item.v2)) ? item.v2 : 'energy') as CapstoneVar,
              op: (VALID_OPS.has(String(item.o2)) ? item.o2 : '>=') as CapstoneOp,
              value: Number.isFinite(Number(item.x2)) ? Number(item.x2) : 20,
            }
          : undefined;
      return {
        id: typeof item.id === 'string' && item.id ? item.id : `r${idx + 1}`,
        label: typeof item.l === 'string' ? item.l : '',
        primary: { variable: v1, op: o1, value: x1 },
        combinator: cb,
        secondary,
        action: act,
      };
    });

    return {
      version: 1,
      mechName: typeof parsed.m === 'string' && parsed.m.trim() ? parsed.m.trim() : 'BYTE-MECH',
      author: typeof parsed.a === 'string' && parsed.a.trim() ? parsed.a.trim() : 'Pilot',
      pitch: typeof parsed.p === 'string' ? parsed.p : '',
      accent,
      nodes,
      defaultAction,
      code: parsed.c,
      updatedAt: Date.now(),
      ...(Array.isArray(parsed.bd)
        ? { medals: parsed.bd.filter((x): x is string => typeof x === 'string') }
        : {}),
    };
  } catch {
    return null;
  }
}

export function buildShowcaseUrl(
  project: CapstoneProject,
  origin?: string,
  pathname?: string,
): string {
  const payload = encodeShowcasePayload(project);
  const resolvedOrigin =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : 'https://example.com');
  const resolvedPath =
    pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  return `${resolvedOrigin}${resolvedPath}?showcase=${encodeURIComponent(payload)}`;
}

export function loadCapstoneProject(lang: Lang = 'zh-Hant'): CapstoneProject {
  if (typeof localStorage === 'undefined') {
    return createDefaultCapstoneProject(lang);
  }
  try {
    const raw = localStorage.getItem(CAPSTONE_STORAGE_KEY);
    if (!raw) return createDefaultCapstoneProject(lang);
    const parsed = JSON.parse(raw) as Partial<CapstoneProject>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.nodes) ||
      typeof parsed.code !== 'string'
    ) {
      return createDefaultCapstoneProject(lang);
    }
    return {
      ...createDefaultCapstoneProject(lang),
      ...parsed,
      version: 1,
    };
  } catch {
    return createDefaultCapstoneProject(lang);
  }
}

export function saveCapstoneProject(project: CapstoneProject): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CAPSTONE_STORAGE_KEY, JSON.stringify(project));
  } catch {
    // Ignore storage quota errors
  }
}

function makeSlotFromProject(p: CapstoneProject): CapstoneLoadoutSlot {
  return {
    code: p.code,
    nodes: p.nodes,
    defaultAction: p.defaultAction,
    savedAt: p.updatedAt || Date.now(),
  };
}

export function loadCapstoneLoadouts(fallbackProject: CapstoneProject): CapstoneLoadoutState {
  const baseSlot = makeSlotFromProject(fallbackProject);
  const defaultState: CapstoneLoadoutState = {
    activeSlot: 'main',
    slots: {
      main: baseSlot,
      trial: { ...baseSlot },
      pvp: { ...baseSlot },
    },
  };
  if (typeof localStorage === 'undefined') return defaultState;
  try {
    const raw = localStorage.getItem(CAPSTONE_LOADOUTS_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as Partial<CapstoneLoadoutState>;
    const activeSlot: CapstoneLoadoutSlotId =
      parsed.activeSlot === 'trial' || parsed.activeSlot === 'pvp' ? parsed.activeSlot : 'main';
    const slots = parsed.slots ?? ({} as Record<CapstoneLoadoutSlotId, CapstoneLoadoutSlot>);
    const normalizeSlot = (s: Partial<CapstoneLoadoutSlot> | undefined): CapstoneLoadoutSlot =>
      s && typeof s.code === 'string' && Array.isArray(s.nodes)
        ? {
            code: s.code,
            nodes: s.nodes,
            defaultAction: VALID_MOVES.has(String(s.defaultAction))
              ? (s.defaultAction as CapstoneMove)
              : fallbackProject.defaultAction,
            savedAt: typeof s.savedAt === 'number' ? s.savedAt : Date.now(),
          }
        : { ...baseSlot };

    return {
      activeSlot,
      slots: {
        main: normalizeSlot(slots.main),
        trial: normalizeSlot(slots.trial),
        pvp: normalizeSlot(slots.pvp),
      },
    };
  } catch {
    return defaultState;
  }
}

export function saveCapstoneLoadouts(state: CapstoneLoadoutState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CAPSTONE_LOADOUTS_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export interface TeacherGalleryEntry {
  id: string;
  rawPayload: string;
  project: CapstoneProject;
}

export const TEACHER_GALLERY_STORAGE_KEY = 'neo-grid-teacher-gallery-v1';

export function makeGalleryEntryId(rawPayload: string): string {
  let h1 = 2166136261;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < rawPayload.length; i++) {
    const c = rawPayload.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 16777619) >>> 0;
    h2 = (Math.imul(h2 ^ c, 2246822519) + i) >>> 0;
  }
  return `gal-${h1.toString(36)}-${h2.toString(36)}-${rawPayload.length}`;
}

export function parseShowcaseBatchInput(rawText: string): {
  entries: TeacherGalleryEntry[];
  invalidCount: number;
} {
  const tokens = rawText
    .split(/[\s,;"'<>]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const entries: TeacherGalleryEntry[] = [];
  const seen = new Set<string>();
  let invalidCount = 0;

  for (const token of tokens) {
    let payload = '';
    const match = token.match(/[?&]showcase=([A-Za-z0-9_-]+)/);
    if (match?.[1]) {
      payload = decodeURIComponent(match[1]);
    } else if (/^[A-Za-z0-9_-]{16,}$/.test(token)) {
      payload = token;
    } else {
      invalidCount++;
      continue;
    }

    if (seen.has(payload)) continue;
    const project = decodeShowcasePayload(payload);
    if (!project) {
      invalidCount++;
      continue;
    }
    seen.add(payload);
    entries.push({
      id: makeGalleryEntryId(payload),
      rawPayload: payload,
      project,
    });
  }

  return { entries, invalidCount };
}

export function createSampleGalleryProjects(lang: Lang = 'zh-Hant'): TeacherGalleryEntry[] {
  const sharedFront: FlowRuleNode[] = [
    {
      id: 'v1',
      label: lang === 'zh-Hant' ? 'BOSS 殘血直接爆發收頭' : 'Burst finisher when boss low',
      primary: { variable: 'bossHp', op: '<=', value: 36 },
      combinator: '&&',
      secondary: { variable: 'energy', op: '>=', value: 40 },
      action: 'OVERDRIVE',
    },
    {
      id: 'v2',
      label: lang === 'zh-Hant' ? '第 3 的倍數回合開盾擋重砲' : 'Block every 3rd-turn heavy beam',
      primary: { variable: 'turnMod3', op: '==', value: 0 },
      combinator: '&&',
      secondary: { variable: 'energy', op: '>=', value: 15 },
      action: 'SHIELD',
    },
    {
      id: 'v3',
      label: lang === 'zh-Hant' ? '能量充沛先放超載爆發' : 'Spend excess energy early',
      primary: { variable: 'energy', op: '>=', value: 55 },
      combinator: 'none',
      action: 'OVERDRIVE',
    },
  ];

  const vanguardNodes: FlowRuleNode[] = [
    ...sharedFront,
    {
      id: 'v4',
      label: lang === 'zh-Hant' ? '血量偏低時緊急回血充能' : 'Recover HP & energy when low',
      primary: { variable: 'hp', op: '<=', value: 45 },
      combinator: 'none',
      action: 'CHARGE',
    },
  ];

  const vanguard: CapstoneProject = {
    version: 1,
    mechName: 'BYTE-VANGUARD',
    author: lang === 'zh-Hant' ? '示範小隊 A組' : 'Vanguard A-Tier',
    pitch:
      lang === 'zh-Hant'
        ? '四規則攻防切換：第 3 回合開盾抗重砲，能穩定擊破前兩關（惜敗狂暴線）！'
        : 'Solid 4-rule build that clears Tiers 1-2, falls just short against Overlord enrage.',
    accent: 'cyan',
    nodes: vanguardNodes,
    defaultAction: 'STRIKE',
    code: compileFlowchartToJava(vanguardNodes, 'STRIKE'),
    updatedAt: Date.now(),
  };

  const champNodes: FlowRuleNode[] = [
    ...sharedFront.map((n, idx) => ({ ...n, id: `c${idx + 1}` })),
    {
      id: 'c4',
      label: lang === 'zh-Hant' ? '半血以下補血確保進狂暴線' : 'Heal at <=55 to survive enrage',
      primary: { variable: 'hp', op: '<=', value: 55 },
      combinator: 'none',
      action: 'CHARGE',
    },
  ];

  const champ: CapstoneProject = {
    version: 1,
    mechName: 'AEGIS-NOVA',
    author: lang === 'zh-Hant' ? '冠軍範例 S組' : 'Champion S-Tier',
    pitch:
      lang === 'zh-Hant'
        ? '四規則精密控能：雙段爆發打穿虛空主宰、第 3 回合穩定開盾！'
        : 'Four-rule energy loop: punish Overlord between Turn-3 heavy beams!',
    accent: 'lime',
    nodes: champNodes,
    defaultAction: 'STRIKE',
    code: compileFlowchartToJava(champNodes, 'STRIKE'),
    updatedAt: Date.now(),
  };

  return [vanguard, champ].map((project) => {
    const rawPayload = encodeShowcasePayload(project);
    return {
      id: makeGalleryEntryId(rawPayload),
      rawPayload,
      project,
    };
  });
}

export function exportGalleryCsv(
  items: Array<{ project: CapstoneProject; report: CapstoneEvalReport }>,
): string {
  const sorted = [...items].sort((a, b) => {
    if (b.report.totalScore !== a.report.totalScore) {
      return b.report.totalScore - a.report.totalScore;
    }
    return b.report.bossesCleared - a.report.bossesCleared;
  });

  const escapeCsv = (val: string | number) => {
    const s = String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const header = [
    'Rank',
    'Author',
    'MechName',
    'TotalScore',
    'BossesCleared',
    'Grade',
    'T1_Score',
    'T2_Score',
    'T3_Score',
    'RulesCount',
  ];

  const rows = sorted.map((item, idx) => {
    const [t1, t2, t3] = item.report.results;
    return [
      idx + 1,
      item.project.author,
      item.project.mechName,
      item.report.totalScore,
      item.report.bossesCleared,
      item.report.rank,
      t1?.score ?? 0,
      t2?.score ?? 0,
      t3?.score ?? 0,
      item.project.nodes.length,
    ]
      .map(escapeCsv)
      .join(',');
  });

  return [header.join(','), ...rows].join('\n');
}

export function loadTeacherGallery(): TeacherGalleryEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(TEACHER_GALLERY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown[];
    if (!Array.isArray(parsed)) return [];
    const out: TeacherGalleryEntry[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        'rawPayload' in item &&
        typeof (item as TeacherGalleryEntry).rawPayload === 'string'
      ) {
        const rawPayload = (item as TeacherGalleryEntry).rawPayload;
        if (seen.has(rawPayload)) continue;
        const decoded = decodeShowcasePayload(rawPayload);
        if (decoded) {
          seen.add(rawPayload);
          out.push({
            id: makeGalleryEntryId(rawPayload),
            rawPayload,
            project: decoded,
          });
        }
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function saveTeacherGallery(entries: TeacherGalleryEntry[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      TEACHER_GALLERY_STORAGE_KEY,
      JSON.stringify(entries.map((e) => ({ id: e.id, rawPayload: e.rawPayload }))),
    );
  } catch {
    // Ignore quota errors
  }
}

export interface PublishedClassGallery {
  version: 1;
  className: string;
  updatedAt: string;
  entries: Array<{
    id?: string;
    mechName?: string;
    author?: string;
    rawPayload: string;
  }>;
}

export function serializeClassGalleryJson(
  entries: TeacherGalleryEntry[],
  className = 'AP CSA Capstone Showcase',
): string {
  const payload: PublishedClassGallery = {
    version: 1,
    className,
    updatedAt: new Date().toISOString(),
    entries: entries.map((e) => ({
      id: e.id,
      mechName: e.project.mechName,
      author: e.project.author,
      rawPayload: e.rawPayload,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseClassGalleryJson(rawText: string): {
  entries: TeacherGalleryEntry[];
  className?: string;
  invalidCount: number;
} {
  const trimmed = rawText.trim();
  if (!trimmed) return { entries: [], invalidCount: 0 };

  try {
    const parsed = JSON.parse(trimmed) as unknown;
    const rawList = Array.isArray(parsed)
      ? parsed
      : parsed &&
          typeof parsed === 'object' &&
          'entries' in parsed &&
          Array.isArray((parsed as PublishedClassGallery).entries)
        ? (parsed as PublishedClassGallery).entries
        : null;

    if (rawList) {
      const className =
        parsed &&
        typeof parsed === 'object' &&
        'className' in parsed &&
        typeof (parsed as PublishedClassGallery).className === 'string'
          ? (parsed as PublishedClassGallery).className
          : undefined;

      const out: TeacherGalleryEntry[] = [];
      const seen = new Set<string>();
      let invalidCount = 0;

      for (const item of rawList) {
        const candidate =
          typeof item === 'string'
            ? item
            : item &&
                typeof item === 'object' &&
                'rawPayload' in item &&
                typeof (item as { rawPayload?: unknown }).rawPayload === 'string'
              ? (item as { rawPayload: string }).rawPayload
              : '';
        if (!candidate) {
          invalidCount++;
          continue;
        }
        const match = candidate.match(/[?&]showcase=([A-Za-z0-9_-]+)/);
        const rawPayload = match?.[1] ? decodeURIComponent(match[1]) : candidate.trim();
        if (!rawPayload || seen.has(rawPayload)) continue;
        const decoded = decodeShowcasePayload(rawPayload);
        if (!decoded) {
          invalidCount++;
          continue;
        }
        seen.add(rawPayload);
        out.push({
          id: makeGalleryEntryId(rawPayload),
          rawPayload,
          project: decoded,
        });
      }
      return { entries: out, className, invalidCount };
    }
  } catch {
    // Fallback to raw showcase URL / token batch parser
  }

  const batch = parseShowcaseBatchInput(rawText);
  return { entries: batch.entries, invalidCount: batch.invalidCount };
}

export async function fetchPublishedClassGallery(
  url = './class-gallery.json',
): Promise<{ entries: TeacherGalleryEntry[]; className?: string }> {
  if (typeof fetch === 'undefined') return { entries: [] };
  try {
    const sep = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${sep}t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return { entries: [] };
    const text = await res.text();
    const parsed = parseClassGalleryJson(text);
    return { entries: parsed.entries, className: parsed.className };
  } catch {
    return { entries: [] };
  }
}

// =============================================================================
// Extended Classroom Activities: 6 Challenges, 4 Debug Cases, 1v1 PvP & Rivals
// =============================================================================

export interface CapstoneChallengeResult {
  id: string;
  title: BiText;
  desc: BiText;
  passed: boolean;
  passedNow: boolean;
  progress: BiText;
  targetTierIdx: number;
  targetStep?: 'arena' | 'pvp';
  targetMutator?: BossMutatorId;
}

const CHALLENGE_MUTATORS: BossMutatorId[] = ['rapid', 'siphon', 'mirror', 'regen'];

export function evaluateCapstoneChallenges(
  project: CapstoneProject,
  normalReport: CapstoneEvalReport,
  clearedMutators: BossMutatorId[] = [],
  earnedMedalIds: string[] = [],
  pvpWinsCount = 0,
): CapstoneChallengeResult[] {
  const [t1, t2, t3] = normalReport.results;
  const t2Charges = t2 ? t2.logs.filter((l) => l.move === 'CHARGE').length : 0;
  const faultOps = normalReport.results.reduce(
    (sum, r) =>
      sum +
      r.logs.filter(
        (l) =>
          (l.move === 'OVERDRIVE' && l.playerDmg <= 5) ||
          (l.move === 'SHIELD' && l.validMove && l.energyDelta === 0) ||
          l.move === 'FAULT',
      ).length,
    0,
  );
  const ifCount = (project.code.match(/\bif\s*\(/g) ?? []).length;

  const clearedSet = new Set<BossMutatorId>(clearedMutators.filter((m) => m !== 'none'));
  for (const m of CHALLENGE_MUTATORS) {
    if (
      !clearedSet.has(m) &&
      (simulateCapstoneBoss(project.code, CAPSTONE_BOSSES[1], project.nodes, m).won ||
        simulateCapstoneBoss(project.code, CAPSTONE_BOSSES[2], project.nodes, m).won)
    ) {
      clearedSet.add(m);
    }
  }
  const firstUnclearedMutator = CHALLENGE_MUTATORS.find((m) => !clearedSet.has(m)) ?? 'rapid';
  const earnedSet = new Set(earnedMedalIds);

  const mkMedal = (
    id: string,
    title: BiText,
    desc: BiText,
    passedNow: boolean,
    progress: BiText,
    targetTierIdx: number,
    targetStep: 'arena' | 'pvp' = 'arena',
    targetMutator?: BossMutatorId,
  ): CapstoneChallengeResult => ({
    id,
    title,
    desc,
    passedNow,
    passed: passedNow || earnedSet.has(id),
    progress,
    targetTierIdx,
    targetStep,
    targetMutator,
  });

  return [
    mkMedal(
      'speedrun',
      { en: 'Lightning Blitz', zh: '⚡ 7 回合速通哨兵' },
      {
        en: 'Clear Tier 1 DRONE-01 in 7 turns or fewer.',
        zh: '在 7 回合（含）內擊破第 1 關訓練哨兵，展現爆發火力配比。',
      },
      Boolean(t1?.won && t1.turnsUsed <= 7),
      t1?.won
        ? { en: `Cleared in ${t1.turnsUsed}T (goal <=7T)`, zh: `目前 ${t1.turnsUsed} 回合過關（目標 <=7）` }
        : { en: 'Not cleared yet', zh: '尚未擊破第 1 關' },
      0,
    ),
    mkMedal(
      'ironwall',
      { en: 'Titanium Wall', zh: '🛡️ 70% 血線輾壓泰坦' },
      {
        en: 'Clear Tier 2 PULSE TITAN while ending with >= 70 HP.',
        zh: '擊破第 2 關脈衝泰坦時，機甲剩餘血量 >= 70 HP。',
      },
      Boolean(t2?.won && t2.finalHp >= 70),
      t2?.won
        ? { en: `Ended at ${t2.finalHp} HP (goal >=70)`, zh: `通關剩餘 ${t2.finalHp} HP（目標 >=70）` }
        : { en: 'Not cleared yet', zh: '尚未擊破第 2 關' },
      1,
    ),
    mkMedal(
      'noheal',
      { en: 'Low-Repair Titan Kill', zh: '⚡ 最多 1 補破泰坦' },
      {
        en: 'Defeat Tier 2 PULSE TITAN using at most 1 CHARGE.',
        zh: '最多只用 1 次 CHARGE 回血，靠精準盾擋與爆發擊破第 2 關泰坦。',
      },
      Boolean(t2?.won && t2Charges <= 1),
      t2?.won
        ? {
            en: `Used ${t2Charges} CHARGE(s) (goal <=1)`,
            zh: `第 2 關使用 CHARGE ${t2Charges} 次（目標 <=1）`,
          }
        : { en: 'Not cleared yet', zh: '尚未擊破第 2 關' },
      1,
    ),
    mkMedal(
      'zero-err',
      { en: 'Zero-Fault Pilot', zh: '💎 全場零過熱零失誤' },
      {
        en: 'Clear all 3 bosses with 0 OVERDRIVE overheats and 0 failed SHIELDs.',
        zh: '全破 3 關且全場 0 次能量不足過熱、0 次空盾失誤。',
      },
      normalReport.bossesCleared === 3 && faultOps === 0,
      {
        en: `${normalReport.bossesCleared}/3 bosses · ${faultOps} mistake(s)`,
        zh: `${normalReport.bossesCleared}/3 關 · 失誤 ${faultOps} 次`,
      },
      2,
    ),
    mkMedal(
      'golf',
      { en: '3-Branch Minimalist', zh: '✂️ 極簡 3 判斷全破' },
      {
        en: 'Defeat Tier 3 OVERLORD using <= 3 `if` statements in Java code.',
        zh: '只用最多 3 個 `if` 條件判斷就打穿第 3 關虛空主宰（考驗條件合併）！',
      },
      Boolean(t3?.won && ifCount <= 3),
      {
        en: `${ifCount} if-branches · Overlord ${t3?.won ? 'WON' : 'LOST'}`,
        zh: `目前 ${ifCount} 個 if · 第 3 關${t3?.won ? '已過' : '未過'}`,
      },
      2,
    ),
    mkMedal(
      'mutator',
      { en: 'Mutator Conqueror', zh: '☣️ 突變試煉通關者' },
      {
        en: 'Defeat Tier 2 or Tier 3 with any Boss Mutator enabled (Rapid / Siphon / Mirror / Regen).',
        zh: '開啟任一突變詞綴（高頻／汲取／反傷／再生）擊破第 2 或第 3 關！',
      },
      clearedSet.size > 0,
      clearedSet.size > 0
        ? { en: `Cleared ${clearedSet.size}/4 mutators`, zh: `已突破 ${clearedSet.size}/4 種突變！` }
        : { en: 'Enable a mutator in Step 2', zh: '前往「2 實戰 & 突變」開啟詞綴挑戰' },
      1,
      'arena',
      'rapid',
    ),
    mkMedal(
      'mutator-all',
      { en: 'All-Mutator Master', zh: '👑 四重突變制霸者' },
      {
        en: 'Defeat Tier 2 or Tier 3 under all 4 mutators: Rapid, Siphon, Mirror, and Armor Regen.',
        zh: '用同一套或專用特戰配置，制霸全部 4 種突變詞綴（高頻、汲取、反傷、再生）！',
      },
      clearedSet.size >= CHALLENGE_MUTATORS.length,
      {
        en: `${clearedSet.size}/4 mutators conquered`,
        zh: `已制霸 ${clearedSet.size} / 4 項突變詞綴`,
      },
      1,
      'arena',
      firstUnclearedMutator,
    ),
    mkMedal(
      'pvp-gym',
      { en: '5-Rival Gym Champion', zh: '🥊 1v1 五關道館制霸' },
      {
        en: 'Tune your 1v1 counter-AI in Step 4 and defeat all 5 built-in AI gym rivals!',
        zh: '在「4 1v1 擂台」調校反制邏輯，正面擊敗全部 5 位內建 AI 道館對手！',
      },
      pvpWinsCount >= 5,
      {
        en: `${Math.min(5, pvpWinsCount)}/5 AI rivals defeated`,
        zh: `已擊敗 ${Math.min(5, pvpWinsCount)} / 5 位 AI 對手`,
      },
      0,
      'pvp',
    ),
  ];
}

export interface CapstoneDebugCase {
  id: string;
  num: string;
  title: BiText;
  symptom: BiText;
  goal: BiText;
  hint: BiText;
  bossTierIdx: number;
  mutator?: BossMutatorId;
  requireZeroOverheat?: boolean;
  buggyCode: string;
}

export const CAPSTONE_DEBUG_CASES: CapstoneDebugCase[] = [
  {
    id: 'dbg-01',
    num: 'BUG 01',
    title: { en: 'Shadowed Top Branch', zh: '條件順序覆蓋（Order Shadowing）' },
    symptom: {
      en: 'From Turn 2 onward, the mech spams STRIKE even on Turn 3 & 6 heavy beams!',
      zh: '第 2 回合起機甲無限只出 STRIKE，完全無視第 3 回合重砲與補血判斷！',
    },
    goal: {
      en: 'Fix the branch order / condition so it defeats Tier 2 PULSE TITAN.',
      zh: '修復被寬鬆條件「搶先攔截」的 bug，成功擊破第 2 關脈衝泰坦！',
    },
    hint: {
      en: 'Check line 2: `if (hp <= 90)` is always true after Turn 1, blocking SHIELD and OVERDRIVE below!',
      zh: '看第 2 行的 `if (hp <= 90)`：第 1 回合挨打後血量就永遠 <= 90，把底下的 SHIELD 與 OVERDRIVE 全數遮蓋了。移除或移到最底！',
    },
    bossTierIdx: 1,
    buggyCode: `static String decideMove(int hp, int bossHp, int energy, int turn) {
  if (hp <= 90) {
    return "STRIKE";
  }
  if (turn % 3 == 0 && energy >= 15) {
    return "SHIELD";
  }
  if (energy >= 50) {
    return "OVERDRIVE";
  }
  if (hp <= 45) {
    return "CHARGE";
  }
  return "STRIKE";
}`,
  },
  {
    id: 'dbg-02',
    num: 'BUG 02',
    title: { en: 'Engine Overheat Trap', zh: '爆發門檻錯設（無限過熱）' },
    symptom: {
      en: 'OVERDRIVE misfires for only 5 DMG and wipes all energy on Turn 1!',
      zh: '第 1 回合剛開場就引擎過熱、只打 5 點還清空能量，打不贏最簡單的哨兵！',
    },
    goal: {
      en: 'Fix the OVERDRIVE threshold to defeat Tier 1 DRONE-01 with 0 overheats.',
      zh: '修正 OVERDRIVE 的能量門檻，以 0 次過熱擊破第 1 關訓練哨兵！',
    },
    hint: {
      en: 'OVERDRIVE requires `energy >= 40`, not `25`.',
      zh: '手冊規定 OVERDRIVE 需要 `energy >= 40` 才不會過熱，把 `25` 改成 `40`（含以上）即可。',
    },
    bossTierIdx: 0,
    requireZeroOverheat: true,
    buggyCode: `static String decideMove(int hp, int bossHp, int energy, int turn) {
  if (energy >= 25) {
    return "OVERDRIVE";
  }
  return "STRIKE";
}`,
  },
  {
    id: 'dbg-03',
    num: 'BUG 03',
    title: { en: 'Boolean Operator Swap (|| vs &&)', zh: '布林運算子誤用（|| 與 &&）' },
    symptom: {
      en: 'The mech keeps raising SHIELD on regular turns, running out of turns against Titan!',
      zh: '機甲每回合都在舉盾刮痧，導致回合耗盡打不贏第 2 關泰坦！',
    },
    goal: {
      en: 'Fix the boolean operator so SHIELD only triggers on Turn-3 heavy beams when affordable.',
      zh: '修正布林邏輯運算子，讓機甲只在「第 3 的倍數回合且能量足夠」時開盾，擊破泰坦！',
    },
    hint: {
      en: 'Look at `||` in line 2: whenever `energy >= 15` (almost every turn!), it returns SHIELD.',
      zh: '第 2 行用了「或 `||`」，只要有 15 能量不管第幾回合都會舉盾！改成「且 `&&`」即可。',
    },
    bossTierIdx: 1,
    buggyCode: `static String decideMove(int hp, int bossHp, int energy, int turn) {
  if (turn % 3 == 0 || energy >= 15) {
    return "SHIELD";
  }
  if (energy >= 50) {
    return "OVERDRIVE";
  }
  if (hp <= 45) {
    return "CHARGE";
  }
  return "STRIKE";
}`,
  },
  {
    id: 'dbg-04',
    num: 'BUG 04',
    title: { en: 'Too-Late Enrage Heal', zh: '狂暴期補血門檻過低' },
    symptom: {
      en: 'Everything goes great until OVERLORD enters <= 65 HP enrage and one-shots the mech!',
      zh: '前期打得順風順水，但一進虛空主宰狂暴階段就被連招直接帶走！',
    },
    goal: {
      en: 'Adjust the heal threshold so the mech survives enrage and beats Tier 3 OVERLORD.',
      zh: '調校 CHARGE 補血安全線，確保扛過狂暴期並擊破第 3 關虛空主宰！',
    },
    hint: {
      en: '`hp <= 25` triggers too late when enraged normal hits deal 22 DMG and heavy hits deal 58. Raise it around `55`.',
      zh: '狂暴後普攻高達 22、重砲破盾也有 15，`hp <= 25` 根本來不及補！把 `25` 調高到 `55` 左右試試看。',
    },
    bossTierIdx: 2,
    buggyCode: `static String decideMove(int hp, int bossHp, int energy, int turn) {
  if (bossHp <= 36 && energy >= 40) {
    return "OVERDRIVE";
  }
  if (turn % 3 == 0 && energy >= 15) {
    return "SHIELD";
  }
  if (energy >= 55) {
    return "OVERDRIVE";
  }
  if (hp <= 25) {
    return "CHARGE";
  }
  return "STRIKE";
}`,
  },
  {
    id: 'dbg-05',
    num: 'BUG 05',
    title: { en: 'Rapid Heavy Mis-Timing', zh: '高頻重砲對拍失誤' },
    symptom: {
      en: 'Under ⚡ Rapid Artillery (heavy cannon every 2 turns), SHIELD still activates on turn % 3 == 0 and eats 38 DMG on Turn 2 & 4!',
      zh: '在「⚡ 高頻重砲」突變（每 2 回合轟重砲）下，程式還照抄 `turn % 3 == 0` 開盾，第 2、4 回合直接吃滿 38 傷慘敗！',
    },
    goal: {
      en: 'Retune the modulo shield check so it blocks every 2-turn Rapid Artillery beam and defeats Tier 2 Titan.',
      zh: '改寫餘數週期判斷，精準擋下每 2 回合重砲並擊破「高頻重砲」脈衝泰坦！',
    },
    hint: {
      en: 'Look at `turn % 3 == 0`: Rapid Artillery fires when `turn % 2 == 0`. Change `3` to `2`!',
      zh: '重砲週期已變成「偶數回合」了，把 `turn % 3 == 0` 改成 `turn % 2 == 0` 再跑一次看看！',
    },
    bossTierIdx: 1,
    mutator: 'rapid',
    buggyCode: `static String decideMove(int hp, int bossHp, int energy, int turn) {
  if (bossHp <= 36 && energy >= 40) {
    return "OVERDRIVE";
  }
  if (turn % 3 == 0 && energy >= 15) {
    return "SHIELD";
  }
  if (energy >= 55) {
    return "OVERDRIVE";
  }
  if (hp <= 55) {
    return "CHARGE";
  }
  return "STRIKE";
}`,
  },
  {
    id: 'dbg-06',
    num: 'BUG 06',
    title: { en: 'Odd-Turn Mirror Self-KO', zh: '奇數反傷自爆陷阱' },
    symptom: {
      en: 'Under 🪞 Mirror Armor (reflects 30% on odd turns), this mech keeps firing OVERDRIVE on Turn 1, 3, 5 and reflects 11 DMG back onto itself!',
      zh: '在「🪞 奇偶反傷」突變下，這台機甲專門挑單數回合轟大招，把自己反彈扣血打進殘血線！',
    },
    goal: {
      en: 'Change the OVERDRIVE burst timing to even turns only (avoiding Mirror Armor) and defeat Tier 2 Titan.',
      zh: '修正 OVERDRIVE 的奇偶時機判斷，只在偶數安全回合爆發並擊破第 2 關泰坦！',
    },
    hint: {
      en: 'Look at line 5: `turn % 2 == 1` fires OVERDRIVE right into odd-turn reflection! Change `1` to `0`.',
      zh: '第 5 行寫成 `turn % 2 == 1`（單數回合開大直接自爆）！把 `1` 改成 `0` 只在偶數回合安全爆發。',
    },
    bossTierIdx: 1,
    mutator: 'mirror',
    buggyCode: `static String decideMove(int hp, int bossHp, int energy, int turn) {
  if (turn % 3 == 0 && energy >= 15) {
    return "SHIELD";
  }
  if (turn % 2 == 1 && energy >= 40) {
    return "OVERDRIVE";
  }
  if (hp <= 45) {
    return "CHARGE";
  }
  return "STRIKE";
}`,
  },
  {
    id: 'dbg-07',
    num: 'BUG 07',
    title: { en: 'Regen Armor Stall', zh: '裝甲再生刮痧死局' },
    symptom: {
      en: 'Under 🧬 Armor Regen (+5 HP whenever playerDmg < 30), waiting until energy >= 75 and hp <= 35 lets Titan out-heal you!',
      zh: '在「🧬 裝甲再生」突變下，等 `energy >= 75` 才放大招且 `hp <= 35` 才回補，結果被 Boss 邊打邊再生耗死！',
    },
    goal: {
      en: 'Lower the OVERDRIVE burst threshold to 55 (or raise CHARGE to 55) to break Armor Regen and defeat Tier 2 Titan.',
      zh: '調低 OVERDRIVE 門檻至 55（或調高 CHARGE 安全線）破除再生並擊破第 2 關泰坦！',
    },
    hint: {
      en: 'Change `energy >= 75` to `energy >= 55` (or raise `hp <= 35` to `55`) so Armor Break fires often enough!',
      zh: '把 `energy >= 75` 改成 `energy >= 55`（或把 `hp <= 35` 調高到 `55`），就能順利打穿第 2 關再生泰坦！',
    },
    bossTierIdx: 1,
    mutator: 'regen',
    buggyCode: `static String decideMove(int hp, int bossHp, int energy, int turn) {
  if (bossHp <= 36 && energy >= 40) {
    return "OVERDRIVE";
  }
  if (turn % 3 == 0 && energy >= 15) {
    return "SHIELD";
  }
  if (energy >= 75) {
    return "OVERDRIVE";
  }
  if (hp <= 35) {
    return "CHARGE";
  }
  return "STRIKE";
}`,
  },
  {
    id: 'dbg-08',
    num: 'BUG 08',
    title: { en: 'Energy Siphon Starvation', zh: '能源汲取乾涸陷阱' },
    symptom: {
      en: 'Under 🔋 Energy Siphon (-10 EN per hit) against Tier 3 OVERLORD, waiting until energy >= 95 locks OVERDRIVE out forever!',
      zh: '在「🔋 能源汲取」突變下對戰第 3 關虛空主宰，要求存滿 `95` 能量導致大招放不出來！',
    },
    goal: {
      en: 'Lower the OVERDRIVE burst threshold from 95 to 55 so energy spends before Siphon drains it away.',
      zh: '將 `energy >= 95` 調降至 `55`，趁能量被吸乾前打出爆發並擊破第 3 關虛空主宰！',
    },
    hint: {
      en: 'Every hit steals 10 EN, so you rarely reach 95. Lower `energy >= 95` to `energy >= 55`!',
      zh: '每次挨打都會被吸走 10 能量根本存不到 95！把 `energy >= 95` 改成 `energy >= 55` 即可破關。',
    },
    bossTierIdx: 2,
    mutator: 'siphon',
    buggyCode: `static String decideMove(int hp, int bossHp, int energy, int turn) {
  if (bossHp <= 36 && energy >= 40) {
    return "OVERDRIVE";
  }
  if (turn % 3 == 0 && energy >= 15) {
    return "SHIELD";
  }
  if (energy >= 95) {
    return "OVERDRIVE";
  }
  if (hp <= 55) {
    return "CHARGE";
  }
  return "STRIKE";
}`,
  },
];

export function evaluateDebugCase(
  debugCase: CapstoneDebugCase,
  code: string,
): { passed: boolean; result: CapstoneBossResult; overheats: number } {
  const boss = CAPSTONE_BOSSES[debugCase.bossTierIdx] ?? CAPSTONE_BOSSES[0];
  const result = simulateCapstoneBoss(code, boss, [], debugCase.mutator ?? 'none');
  const overheats = result.logs.filter(
    (l) => l.move === 'OVERDRIVE' && l.playerDmg <= 5,
  ).length;
  const passed =
    result.won && (!debugCase.requireZeroOverheat || overheats === 0);
  return { passed, result, overheats };
}

export function findFirstMistakeTurnIdx(result: CapstoneBossResult): number {
  if (result.logs.length === 0) return 0;
  for (let i = 0; i < result.logs.length; i++) {
    const log = result.logs[i];
    if (log.move === 'FAULT') return i;
    if (log.move === 'OVERDRIVE' && log.playerDmg <= 5) return i;
    if (log.heavyIncoming && !(log.move === 'SHIELD' && log.validMove && log.energyDelta < 0)) {
      return i;
    }
    if (log.move === 'SHIELD' && log.energyDelta === 0) return i;
    if (log.endHp <= 0) return i;
  }
  return Math.max(0, result.logs.length - 1);
}

// =============================================================================
// 1v1 Mecha PvP Simulator & Built-In AI Rivals
// =============================================================================

export const CAPSTONE_PVP_MAX_TURNS = 999;

export type PvpRuleId = 'standard' | 'no-heal' | 'max-energy' | 'thorns';

export interface PvpRuleSpec {
  id: PvpRuleId;
  name: BiText;
  badge: BiText;
  desc: BiText;
}

export const CAPSTONE_PVP_RULES: PvpRuleSpec[] = [
  {
    id: 'standard',
    name: { en: 'Standard 1v1', zh: '標準 1v1' },
    badge: { en: '⚔️ Standard', zh: '⚔️ 標準 1v1' },
    desc: {
      en: 'Pure 999-turn duel: 30 start EN, CHARGE +26 HP, SHIELD 10 counter.',
      zh: '純淨 999 回合對決：30 初始能量、CHARGE 回 +26 HP、SHIELD 反彈 10。',
    },
  },
  {
    id: 'no-heal',
    name: { en: 'No-Heal Deathmatch', zh: '禁補血死戰' },
    badge: { en: '🚫 No-Heal', zh: '🚫 禁補血死戰' },
    desc: {
      en: 'CHARGE grants +30 EN only (0 HP healed) — zero infinite stalling!',
      zh: 'CHARGE 只補能量（+0 HP 治療），徹底打破龜盾無限回血僵局！',
    },
  },
  {
    id: 'max-energy',
    name: { en: 'Max Energy Start', zh: '滿能開局' },
    badge: { en: '⚡ Max 100 EN', zh: '⚡ 滿能開局' },
    desc: {
      en: 'Both fighters start with 100 Energy — Turn 1 OVERDRIVE vs SHIELD mind-game!',
      zh: '雙方開局直接 100 滿能量！第 1 回合就上演大招 vs 護盾心理博弈！',
    },
  },
  {
    id: 'thorns',
    name: { en: 'Thorns Counter 20', zh: '強化盾反 20' },
    badge: { en: '🪞 Thorns 20', zh: '🪞 強化盾反' },
    desc: {
      en: 'SHIELD counters for 20 raw DMG (instead of 10), punishing predictable attack spam!',
      zh: 'SHIELD 反擊傷害倍增至 20（原 10），專門懲罰無腦狂攻對手！',
    },
  },
];

export interface CapstonePvpTurnLog {
  turn: number;
  leftStartHp: number;
  leftEndHp: number;
  leftStartEn: number;
  leftEndEn: number;
  leftMove: CapstoneMove | 'FAULT';
  leftValid: boolean;
  leftDmgDealt: number;
  leftHealed: number;
  leftShielded: boolean;
  rightStartHp: number;
  rightEndHp: number;
  rightStartEn: number;
  rightEndEn: number;
  rightMove: CapstoneMove | 'FAULT';
  rightValid: boolean;
  rightDmgDealt: number;
  rightHealed: number;
  rightShielded: boolean;
  note: BiText;
}

export interface CapstonePvpResult {
  leftName: string;
  rightName: string;
  winner: 'left' | 'right' | 'draw';
  reason: BiText;
  turnsUsed: number;
  leftFinalHp: number;
  rightFinalHp: number;
  leftTotalDmg: number;
  rightTotalDmg: number;
  logs: CapstonePvpTurnLog[];
  rule: PvpRuleId;
  leftError?: { line: number; message: string };
  rightError?: { line: number; message: string };
}

export interface SimulatePvpOptions {
  rule?: PvpRuleId;
  leftStartHp?: number;
  rightStartHp?: number;
}

export function simulateCapstonePvp(
  left: CapstoneProject,
  right: CapstoneProject,
  options: SimulatePvpOptions = {},
): CapstonePvpResult {
  const rule: PvpRuleId = options.rule ?? 'standard';
  let leftHp = options.leftStartHp ?? CAPSTONE_PLAYER_MAX_HP;
  let rightHp = options.rightStartHp ?? CAPSTONE_PLAYER_MAX_HP;
  const startEn =
    rule === 'max-energy' ? CAPSTONE_PLAYER_MAX_ENERGY : CAPSTONE_PLAYER_START_ENERGY;
  let leftEn = startEn;
  let rightEn = startEn;
  let leftTotalDmg = 0;
  let rightTotalDmg = 0;
  let leftError: { line: number; message: string } | undefined;
  let rightError: { line: number; message: string } | undefined;
  const logs: CapstonePvpTurnLog[] = [];
  const leftCompiled = compileProgram(left.code);
  const rightCompiled = compileProgram(right.code);

  for (let turn = 1; turn <= CAPSTONE_PVP_MAX_TURNS; turn++) {
    const lStartHp = leftHp;
    const rStartHp = rightHp;
    const lStartEn = leftEn;
    const rStartEn = rightEn;

    const lRun = runCompiledMethod(leftCompiled, 'decideMove', [leftHp, rightHp, leftEn, turn], {
      maxSteps: 600,
    });
    const rRun = runCompiledMethod(rightCompiled, 'decideMove', [rightHp, leftHp, rightEn, turn], {
      maxSteps: 600,
    });

    const lFault = !lRun.ok || lRun.returnValue?.type !== 'String';
    const rFault = !rRun.ok || rRun.returnValue?.type !== 'String';

    if (lFault && !leftError) {
      leftError = {
        line: lRun.error?.line ?? 1,
        message: lRun.error?.message ?? 'decideMove must return String',
      };
    }
    if (rFault && !rightError) {
      rightError = {
        line: rRun.error?.line ?? 1,
        message: rRun.error?.message ?? 'decideMove must return String',
      };
    }

    const lAct: ResolvedAction | null = lFault
      ? null
      : resolveMoveAction(String(lRun.returnValue!.value).trim().toUpperCase(), leftEn, leftHp);
    const rAct: ResolvedAction | null = rFault
      ? null
      : resolveMoveAction(String(rRun.returnValue!.value).trim().toUpperCase(), rightEn, rightHp);

    const lHealed = rule === 'no-heal' ? 0 : (lAct?.healed ?? 0);
    const rHealed = rule === 'no-heal' ? 0 : (rAct?.healed ?? 0);
    leftHp = Math.min(CAPSTONE_PLAYER_MAX_HP, leftHp + lHealed);
    rightHp = Math.min(CAPSTONE_PLAYER_MAX_HP, rightHp + rHealed);
    leftEn = Math.max(0, Math.min(CAPSTONE_PLAYER_MAX_ENERGY, leftEn + (lAct?.energyDelta ?? 0)));
    rightEn = Math.max(0, Math.min(CAPSTONE_PLAYER_MAX_ENERGY, rightEn + (rAct?.energyDelta ?? 0)));

    const lShielded = Boolean(lAct?.shielded);
    const rShielded = Boolean(rAct?.shielded);
    const lRawDmg =
      rule === 'thorns' && lShielded ? 20 : (lAct?.playerDmg ?? 0);
    const rRawDmg =
      rule === 'thorns' && rShielded ? 20 : (rAct?.playerDmg ?? 0);

    const leftDmgDealt = rShielded ? Math.round(lRawDmg * 0.25) : lRawDmg;
    const rightDmgDealt = lShielded ? Math.round(rRawDmg * 0.25) : rRawDmg;

    rightHp = Math.max(0, rightHp - leftDmgDealt);
    leftHp = Math.max(0, leftHp - rightDmgDealt);
    leftTotalDmg += leftDmgDealt;
    rightTotalDmg += rightDmgDealt;

    const lMove = lFault ? 'FAULT' : lAct!.move;
    const rMove = rFault ? 'FAULT' : rAct!.move;

    logs.push({
      turn,
      leftStartHp: lStartHp,
      leftEndHp: leftHp,
      leftStartEn: lStartEn,
      leftEndEn: leftEn,
      leftMove: lMove,
      leftValid: !lFault && Boolean(lAct?.validMove),
      leftDmgDealt,
      leftHealed: lHealed,
      leftShielded: lShielded,
      rightStartHp: rStartHp,
      rightEndHp: rightHp,
      rightStartEn: rStartEn,
      rightEndEn: rightEn,
      rightMove: rMove,
      rightValid: !rFault && Boolean(rAct?.validMove),
      rightDmgDealt,
      rightHealed: rHealed,
      rightShielded: rShielded,
      note: {
        en: `${left.mechName}: ${lMove} (${leftDmgDealt} dmg) vs ${right.mechName}: ${rMove} (${rightDmgDealt} dmg)`,
        zh: `${left.mechName}【${lMove}】(${leftDmgDealt} 傷) VS ${right.mechName}【${rMove}】(${rightDmgDealt} 傷)`,
      },
    });

    if (leftHp <= 0 || rightHp <= 0) {
      break;
    }
  }

  let winner: 'left' | 'right' | 'draw' = 'draw';
  let reason: BiText =
    leftHp <= 0 && rightHp <= 0
      ? {
          en: `Double KO on Turn ${logs.length}!`,
          zh: `雙方於第 ${logs.length} 回合同歸於盡！`,
        }
      : {
          en: `Draw after ${CAPSTONE_PVP_MAX_TURNS} turns (${leftHp} HP vs ${rightHp} HP)!`,
          zh: `激戰 ${CAPSTONE_PVP_MAX_TURNS} 回合雙方平手（${leftHp} vs ${rightHp} HP）！`,
        };

  if (leftHp > 0 && rightHp <= 0) {
    winner = 'left';
    reason = {
      en: `${left.mechName} knocked out ${right.mechName} on Turn ${logs.length} (${leftHp} HP left)!`,
      zh: `${left.mechName} 於第 ${logs.length} 回合擊倒 ${right.mechName}（剩餘 ${leftHp} HP）！`,
    };
  } else if (rightHp > 0 && leftHp <= 0) {
    winner = 'right';
    reason = {
      en: `${right.mechName} knocked out ${left.mechName} on Turn ${logs.length} (${rightHp} HP left)!`,
      zh: `${right.mechName} 於第 ${logs.length} 回合擊倒 ${left.mechName}（剩餘 ${rightHp} HP）！`,
    };
  } else if (leftHp !== rightHp) {
    winner = leftHp > rightHp ? 'left' : 'right';
    const winName = winner === 'left' ? left.mechName : right.mechName;
    reason = {
      en: `${winName} won on higher HP at Turn ${logs.length} (${leftHp} vs ${rightHp}).`,
      zh: `第 ${logs.length} 回合判定：${winName} 以更高血量（${leftHp} vs ${rightHp}）獲勝！`,
    };
  } else if (leftTotalDmg !== rightTotalDmg) {
    winner = leftTotalDmg > rightTotalDmg ? 'left' : 'right';
    const winName = winner === 'left' ? left.mechName : right.mechName;
    reason = {
      en: `${winName} won by total damage tiebreaker (${leftTotalDmg} vs ${rightTotalDmg}).`,
      zh: `同血量比總輸出：${winName}（${leftTotalDmg} vs ${rightTotalDmg}）獲勝！`,
    };
  }

  return {
    leftName: left.mechName,
    rightName: right.mechName,
    winner,
    reason,
    turnsUsed: logs.length,
    leftFinalHp: leftHp,
    rightFinalHp: rightHp,
    leftTotalDmg,
    rightTotalDmg,
    logs,
    rule,
    leftError,
    rightError,
  };
}

export function createCapstoneRivals(lang: Lang = 'zh-Hant'): CapstoneProject[] {
  const buildRival = (
    mechName: string,
    author: string,
    pitch: string,
    accent: CapstoneAccent,
    nodes: FlowRuleNode[],
  ): CapstoneProject => ({
    version: 1,
    mechName,
    author,
    pitch,
    accent,
    nodes,
    defaultAction: 'STRIKE',
    code: compileFlowchartToJava(nodes, 'STRIKE'),
    updatedAt: 0,
  });

  return [
    buildRival(
      'BERSERKER-X',
      lang === 'zh-Hant' ? 'Lv.1 AI 對手（狂戰士）' : 'Lv.1 AI Rival (Berserker)',
      lang === 'zh-Hant'
        ? '從不舉盾的純猛攻機甲：存滿 40 能量就轟超載，殘血 <= 25 才回補！'
        : 'All-out offense with zero shields: fires OVERDRIVE at >=40 EN and heals only at <=25 HP.',
      'crimson',
      [
        {
          id: 'bx1',
          label: lang === 'zh-Hant' ? '極限殘血才回充' : 'Heal at critical HP',
          primary: { variable: 'hp', op: '<=', value: 25 },
          combinator: 'none',
          action: 'CHARGE',
        },
        {
          id: 'bx2',
          label: lang === 'zh-Hant' ? '滿 40 能量直接開大' : 'OVERDRIVE at 40 EN',
          primary: { variable: 'energy', op: '>=', value: 40 },
          combinator: 'none',
          action: 'OVERDRIVE',
        },
      ],
    ),
    {
      ...buildRival(
        'IRON-AEGIS',
        lang === 'zh-Hant' ? 'Lv.2 AI 對手（雙數防盾）' : 'Lv.2 AI Rival (Iron Wall)',
        lang === 'zh-Hant'
          ? '偶數回合穩定舉盾、半血必補、抓 50 能量反擊爆發！'
          : 'Shields every even turn, heals at <=50 HP, and Overdrives at >=50 EN.',
        'amber',
        [
          {
            id: 'ia1',
            label: lang === 'zh-Hant' ? '半血優先保命' : 'Heal when <=50 HP',
            primary: { variable: 'hp', op: '<=', value: 50 },
            combinator: 'none',
            action: 'CHARGE',
          },
          {
            id: 'ia2',
            label: lang === 'zh-Hant' ? '雙數回合開盾反制' : 'Shield on even turns',
            primary: { variable: 'turn', op: '==', value: 2 },
            combinator: '||',
            secondary: { variable: 'turn', op: '==', value: 4 },
            action: 'SHIELD',
          },
          {
            id: 'ia3',
            label: lang === 'zh-Hant' ? '高能超載轟擊' : 'OVERDRIVE at 50 EN',
            primary: { variable: 'energy', op: '>=', value: 50 },
            combinator: 'none',
            action: 'OVERDRIVE',
          },
        ],
      ),
      code: `static String decideMove(int hp, int bossHp, int energy, int turn) {
  if (hp <= 50) {
    return "CHARGE";
  }
  if (turn % 2 == 0 && energy >= 15) {
    return "SHIELD";
  }
  if (energy >= 50) {
    return "OVERDRIVE";
  }
  return "STRIKE";
}`,
    },
    buildRival(
      'NOVA-PRIME',
      lang === 'zh-Hant' ? 'Lv.3 魔王 AI（AEGIS-NOVA 同款）' : 'Lv.3 AI Champion (Nova Prime)',
      lang === 'zh-Hant'
        ? '四規則冠軍配置：殘血斬殺 + 每 3 回合開盾 + 雙段控能！'
        : 'Four-rule S-Rank setup: lethal burst, turn % 3 shield, and 55-HP heal threshold.',
      'lime',
      [
        {
          id: 'np1',
          label: lang === 'zh-Hant' ? '對手殘血超載斬殺' : 'Finisher at <=36 HP',
          primary: { variable: 'bossHp', op: '<=', value: 36 },
          combinator: '&&',
          secondary: { variable: 'energy', op: '>=', value: 40 },
          action: 'OVERDRIVE',
        },
        {
          id: 'np2',
          label: lang === 'zh-Hant' ? '第 3 的倍數回合舉盾' : 'Shield every 3rd turn',
          primary: { variable: 'turnMod3', op: '==', value: 0 },
          combinator: '&&',
          secondary: { variable: 'energy', op: '>=', value: 15 },
          action: 'SHIELD',
        },
        {
          id: 'np3',
          label: lang === 'zh-Hant' ? '能量充足主動壓迫' : 'Burst at 55 EN',
          primary: { variable: 'energy', op: '>=', value: 55 },
          combinator: 'none',
          action: 'OVERDRIVE',
        },
        {
          id: 'np4',
          label: lang === 'zh-Hant' ? '半血線穩定續航' : 'Heal at <=55 HP',
          primary: { variable: 'hp', op: '<=', value: 55 },
          combinator: 'none',
          action: 'CHARGE',
        },
      ],
    ),
    {
      ...buildRival(
        'MIRAGE-TURTLE',
        lang === 'zh-Hant' ? 'Lv.4 AI 對手（高續航龜盾）' : 'Lv.4 AI Rival (Sustain Turtle)',
        lang === 'zh-Hant'
          ? '高血線防禦機器：hp <= 70 就狂回血、滿 60 才轟大招，專剋爆發不足的機甲！'
          : 'High-sustain turtle: heals whenever HP <= 70, shields every 3 turns, bursts at >=60 EN.',
        'cyan',
        [
          {
            id: 'mt1',
            label: lang === 'zh-Hant' ? '高血線拉滿續航' : 'Heal at <=70 HP',
            primary: { variable: 'hp', op: '<=', value: 70 },
            combinator: 'none',
            action: 'CHARGE',
          },
          {
            id: 'mt2',
            label: lang === 'zh-Hant' ? '第 3 回合開盾保血' : 'Shield every 3 turns',
            primary: { variable: 'turnMod3', op: '==', value: 0 },
            combinator: '&&',
            secondary: { variable: 'energy', op: '>=', value: 15 },
            action: 'SHIELD',
          },
          {
            id: 'mt3',
            label: lang === 'zh-Hant' ? '存滿 60 能量重擊' : 'OVERDRIVE at 60 EN',
            primary: { variable: 'energy', op: '>=', value: 60 },
            combinator: 'none',
            action: 'OVERDRIVE',
          },
        ],
      ),
    },
    {
      ...buildRival(
        'APEX-PUNISHER',
        lang === 'zh-Hant' ? 'Lv.5 宗師 AI（反制處決者）' : 'Lv.5 AI Master (Apex Punisher)',
        lang === 'zh-Hant'
          ? '針對 1v1 優化：36 血線直接斬殺、偶雙倍回合防盾反彈，逼出對戰專用改寫！'
          : '1v1 specialist: executes at <=36 HP, shields turn % 4, bursts at 45 EN, heals at <=48 HP.',
        'crimson',
        [
          {
            id: 'ap1',
            label: lang === 'zh-Hant' ? '殘血直接斬殺' : 'Execute <=36 HP',
            primary: { variable: 'bossHp', op: '<=', value: 36 },
            combinator: '&&',
            secondary: { variable: 'energy', op: '>=', value: 40 },
            action: 'OVERDRIVE',
          },
          {
            id: 'ap2',
            label: lang === 'zh-Hant' ? '4 回合節奏防盾' : 'Shield on turn % 4',
            primary: { variable: 'turn', op: '==', value: 4 },
            combinator: 'none',
            action: 'SHIELD',
          },
          {
            id: 'ap3',
            label: lang === 'zh-Hant' ? '45 能量快攻壓迫' : 'Burst at 45 EN',
            primary: { variable: 'energy', op: '>=', value: 45 },
            combinator: 'none',
            action: 'OVERDRIVE',
          },
          {
            id: 'ap4',
            label: lang === 'zh-Hant' ? '半血穩定回防' : 'Heal at <=48 HP',
            primary: { variable: 'hp', op: '<=', value: 48 },
            combinator: 'none',
            action: 'CHARGE',
          },
        ],
      ),
      code: `static String decideMove(int hp, int bossHp, int energy, int turn) {
  if (bossHp <= 36 && energy >= 40) {
    return "OVERDRIVE";
  }
  if (turn % 4 == 0 && energy >= 15) {
    return "SHIELD";
  }
  if (energy >= 45) {
    return "OVERDRIVE";
  }
  if (hp <= 48) {
    return "CHARGE";
  }
  return "STRIKE";
}`,
    },
  ];
}

// =============================================================================
// Week 3 Classroom Additions: Playstyle Classifier & Round-Robin / Knockout
// =============================================================================

export interface MechaStyleTag {
  id: 'shield' | 'burst' | 'sustain' | 'balanced';
  badge: BiText;
  summary: BiText;
}

export function classifyMechaStyle(
  _project: CapstoneProject,
  report: CapstoneEvalReport,
): MechaStyleTag {
  let shields = 0;
  let overdrives = 0;
  let charges = 0;
  let total = 0;

  for (const res of report.results) {
    for (const log of res.logs) {
      total++;
      if (log.move === 'SHIELD' && log.validMove) shields++;
      else if (log.move === 'OVERDRIVE' && log.playerDmg >= 20) overdrives++;
      else if (log.move === 'CHARGE') charges++;
    }
  }

  const denom = Math.max(1, total);
  if (shields / denom >= 0.24) {
    return {
      id: 'shield',
      badge: { en: '🛡️ Iron Bastion', zh: '🛡️ 鐵壁盾反流' },
      summary: { en: 'Heavy shield timing & counter DMG', zh: '高比例舉盾擋重砲＋反彈壓迫' },
    };
  }
  if (overdrives / denom >= 0.28) {
    return {
      id: 'burst',
      badge: { en: '⚡ Hyper Burst', zh: '⚡ 極速爆發流' },
      summary: { en: 'Frequent OVERDRIVE aggression', zh: '高頻超載大招搶攻壓血線' },
    };
  }
  if (charges / denom >= 0.26) {
    return {
      id: 'sustain',
      badge: { en: '💚 Endurance Core', zh: '💚 續航反打流' },
      summary: { en: 'High CHARGE uptime & outlasting', zh: '密集充能回血拖垮敵方能量' },
    };
  }
  return {
    id: 'balanced',
    badge: { en: '⚔️ Tactical All-Round', zh: '⚔️ 均衡戰術流' },
    summary: { en: 'Balanced attack, shield & sustain mix', zh: '攻防回血配比均衡的全能配置' },
  };
}

export interface RoundRobinStanding {
  entryId: string;
  mechName: string;
  author: string;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  totalDmg: number;
  matches: number;
  avgTurns: number;
}

export interface RoundRobinMatchCell {
  leftId: string;
  rightId: string;
  outcome: 'left' | 'right' | 'draw';
  turnsUsed: number;
  leftHp: number;
  rightHp: number;
}

export interface ClassRoundRobinResult {
  standings: RoundRobinStanding[];
  cells: Record<string, RoundRobinMatchCell>;
}

export function runClassRoundRobin(
  entries: TeacherGalleryEntry[],
  rule: PvpRuleId = 'standard',
): ClassRoundRobinResult {
  const stats = new Map<string, RoundRobinStanding & { turnsSum: number }>();
  for (const e of entries) {
    stats.set(e.id, {
      entryId: e.id,
      mechName: e.project.mechName,
      author: e.project.author,
      wins: 0,
      draws: 0,
      losses: 0,
      points: 0,
      totalDmg: 0,
      matches: 0,
      avgTurns: 0,
      turnsSum: 0,
    });
  }

  const cells: Record<string, RoundRobinMatchCell> = {};

  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const a = entries[i];
      const b = entries[j];
      const res = simulateCapstonePvp(a.project, b.project, { rule });
      const stA = stats.get(a.id)!;
      const stB = stats.get(b.id)!;
      stA.matches++;
      stB.matches++;
      stA.turnsSum += res.turnsUsed;
      stB.turnsSum += res.turnsUsed;
      stA.totalDmg += res.leftTotalDmg;
      stB.totalDmg += res.rightTotalDmg;

      if (res.winner === 'left') {
        stA.wins++;
        stA.points += 3;
        stB.losses++;
      } else if (res.winner === 'right') {
        stB.wins++;
        stB.points += 3;
        stA.losses++;
      } else {
        stA.draws++;
        stB.draws++;
        stA.points += 1;
        stB.points += 1;
      }

      cells[`${a.id}__${b.id}`] = {
        leftId: a.id,
        rightId: b.id,
        outcome: res.winner,
        turnsUsed: res.turnsUsed,
        leftHp: res.leftFinalHp,
        rightHp: res.rightFinalHp,
      };
      cells[`${b.id}__${a.id}`] = {
        leftId: b.id,
        rightId: a.id,
        outcome: res.winner === 'left' ? 'right' : res.winner === 'right' ? 'left' : 'draw',
        turnsUsed: res.turnsUsed,
        leftHp: res.rightFinalHp,
        rightHp: res.leftFinalHp,
      };
    }
  }

  const standings: RoundRobinStanding[] = Array.from(stats.values()).map(({ turnsSum, ...s }) => ({
    ...s,
    avgTurns: s.matches > 0 ? Math.round(turnsSum / s.matches) : 0,
  }));

  standings.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return b.totalDmg - a.totalDmg;
  });

  return { standings, cells };
}

export interface KnockoutMatch {
  id: string;
  roundIdx: number;
  matchIdx: number;
  leftId: string | null;
  rightId: string | null;
  winnerId: string | null;
  status: 'pending' | 'ready' | 'done';
  summary?: string;
}

export interface KnockoutBracket {
  size: number;
  rounds: KnockoutMatch[][];
  championId: string | null;
}

function generateSeedOrder(size: number): number[] {
  let order = [0, 1];
  while (order.length < size) {
    const nextLen = order.length * 2;
    const expanded: number[] = [];
    for (const s of order) {
      expanded.push(s, nextLen - 1 - s);
    }
    order = expanded;
  }
  return order;
}

function propagateWinner(
  rounds: KnockoutMatch[][],
  roundIdx: number,
  matchIdx: number,
  winnerId: string,
): void {
  if (roundIdx + 1 >= rounds.length) return;
  const nextMatch = rounds[roundIdx + 1][Math.floor(matchIdx / 2)];
  if (!nextMatch) return;
  if (matchIdx % 2 === 0) {
    nextMatch.leftId = winnerId;
  } else {
    nextMatch.rightId = winnerId;
  }
  if (nextMatch.leftId && nextMatch.rightId && nextMatch.status === 'pending') {
    nextMatch.status = 'ready';
  }
}

export function buildKnockoutBracket(
  rankedEntries: TeacherGalleryEntry[],
  maxSize: 4 | 8 | 16 = 8,
): KnockoutBracket {
  const capped = rankedEntries.slice(0, maxSize);
  let size = 2;
  while (size < capped.length && size < maxSize) {
    size *= 2;
  }
  const totalRounds = Math.max(1, Math.round(Math.log2(size)));
  const rounds: KnockoutMatch[][] = [];

  for (let r = 0; r < totalRounds; r++) {
    const count = size / Math.pow(2, r + 1);
    const roundMatches: KnockoutMatch[] = [];
    for (let m = 0; m < count; m++) {
      roundMatches.push({
        id: `r${r}-m${m}`,
        roundIdx: r,
        matchIdx: m,
        leftId: null,
        rightId: null,
        winnerId: null,
        status: 'pending',
      });
    }
    rounds.push(roundMatches);
  }

  const seedOrder = generateSeedOrder(size);
  for (let m = 0; m < rounds[0].length; m++) {
    const leftEntry = capped[seedOrder[m * 2]] ?? null;
    const rightEntry = capped[seedOrder[m * 2 + 1]] ?? null;
    const match = rounds[0][m];
    match.leftId = leftEntry?.id ?? null;
    match.rightId = rightEntry?.id ?? null;

    if (match.leftId && !match.rightId) {
      match.winnerId = match.leftId;
      match.status = 'done';
      match.summary = 'BYE';
      propagateWinner(rounds, 0, m, match.leftId);
    } else if (!match.leftId && match.rightId) {
      match.winnerId = match.rightId;
      match.status = 'done';
      match.summary = 'BYE';
      propagateWinner(rounds, 0, m, match.rightId);
    } else if (match.leftId && match.rightId) {
      match.status = 'ready';
    }
  }

  const finalMatch = rounds[rounds.length - 1]?.[0];
  return {
    size,
    rounds,
    championId: finalMatch?.winnerId ?? null,
  };
}

export function advanceKnockoutMatch(
  bracket: KnockoutBracket,
  matchId: string,
  winnerId: string,
  summary: string,
): KnockoutBracket {
  const rounds: KnockoutMatch[][] = bracket.rounds.map((r) => r.map((m) => ({ ...m })));
  for (let r = 0; r < rounds.length; r++) {
    for (let m = 0; m < rounds[r].length; m++) {
      const match = rounds[r][m];
      if (match.id === matchId) {
        match.winnerId = winnerId;
        match.status = 'done';
        match.summary = summary;
        propagateWinner(rounds, r, m, winnerId);
      }
    }
  }
  const finalMatch = rounds[rounds.length - 1]?.[0];
  return {
    ...bracket,
    rounds,
    championId: finalMatch?.winnerId ?? bracket.championId,
  };
}

// =============================================================================
// 3v3 Squad Relay (KOF Winner-Stays-On) & 5-AI League Gallery Helper
// =============================================================================

export interface SquadRelayBout {
  boutIndex: number;
  leftSlotIdx: number;
  rightSlotIdx: number;
  leftStartHp: number;
  rightStartHp: number;
  result: CapstonePvpResult;
}

export interface SquadRelayResult {
  winner: 'left' | 'right' | 'draw';
  leftRemaining: number;
  rightRemaining: number;
  bouts: SquadRelayBout[];
  rule: PvpRuleId;
}

export function simulateSquadRelay(
  leftSquad: CapstoneProject[],
  rightSquad: CapstoneProject[],
  rule: PvpRuleId = 'standard',
): SquadRelayResult {
  const bouts: SquadRelayBout[] = [];
  let li = 0;
  let ri = 0;
  let lHp = CAPSTONE_PLAYER_MAX_HP;
  let rHp = CAPSTONE_PLAYER_MAX_HP;

  const pitHeal = rule === 'no-heal' ? 0 : 15;

  while (li < leftSquad.length && ri < rightSquad.length && bouts.length < 9) {
    const startLHp = lHp;
    const startRHp = rHp;
    const res = simulateCapstonePvp(leftSquad[li], rightSquad[ri], {
      rule,
      leftStartHp: startLHp,
      rightStartHp: startRHp,
    });

    bouts.push({
      boutIndex: bouts.length,
      leftSlotIdx: li,
      rightSlotIdx: ri,
      leftStartHp: startLHp,
      rightStartHp: startRHp,
      result: res,
    });

    if (res.winner === 'left') {
      lHp = Math.min(CAPSTONE_PLAYER_MAX_HP, Math.max(1, res.leftFinalHp) + pitHeal);
      ri++;
      rHp = CAPSTONE_PLAYER_MAX_HP;
    } else if (res.winner === 'right') {
      rHp = Math.min(CAPSTONE_PLAYER_MAX_HP, Math.max(1, res.rightFinalHp) + pitHeal);
      li++;
      lHp = CAPSTONE_PLAYER_MAX_HP;
    } else {
      li++;
      ri++;
      lHp = CAPSTONE_PLAYER_MAX_HP;
      rHp = CAPSTONE_PLAYER_MAX_HP;
    }
  }

  const leftRemaining = Math.max(0, leftSquad.length - li);
  const rightRemaining = Math.max(0, rightSquad.length - ri);
  const winner: SquadRelayResult['winner'] =
    leftRemaining > 0 && rightRemaining === 0
      ? 'left'
      : rightRemaining > 0 && leftRemaining === 0
        ? 'right'
        : leftRemaining > rightRemaining
          ? 'left'
          : rightRemaining > leftRemaining
            ? 'right'
            : 'draw';

  return {
    winner,
    leftRemaining,
    rightRemaining,
    bouts,
    rule,
  };
}

export function createRelayAiSquads(
  lang: Lang = 'zh-Hant',
): Array<{ id: string; name: BiText; desc: BiText; squad: CapstoneProject[] }> {
  const rivals = createCapstoneRivals(lang);
  return [
    {
      id: 'iron-line',
      name: { en: '🛡️ Iron Lineup', zh: '🛡️ 鋼鐵防線戰隊' },
      desc: {
        en: 'BERSERKER-X → IRON-AEGIS → NOVA-PRIME',
        zh: '狂戰士先鋒搶血 → 雙數防盾中堅 → NOVA-PRIME 壓軸！',
      },
      squad: [rivals[0], rivals[1], rivals[2]],
    },
    {
      id: 'apex-stars',
      name: { en: '👑 Apex All-Stars', zh: '👑 魔王全明星戰隊' },
      desc: {
        en: 'IRON-AEGIS → MIRAGE-TURTLE → APEX-PUNISHER',
        zh: '防盾消耗 → 高續航龜盾拖局 → 宗師處決者收官！',
      },
      squad: [rivals[1], rivals[3], rivals[4]],
    },
  ];
}

export function createLeagueAiGalleryEntries(lang: Lang = 'zh-Hant'): TeacherGalleryEntry[] {
  return createCapstoneRivals(lang).map((project) => {
    const rawPayload = encodeShowcasePayload(project);
    return {
      id: makeGalleryEntryId(rawPayload),
      rawPayload,
      project,
    };
  });
}
