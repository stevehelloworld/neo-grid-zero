import { BiText, Lang } from '../../engine/i18n/text';
import { RunResult, runMethodCall } from '../../engine/vm';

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

export const CAPSTONE_PLAYER_MAX_HP = 100;
export const CAPSTONE_PLAYER_MAX_ENERGY = 100;
export const CAPSTONE_PLAYER_START_ENERGY = 30;

export const CAPSTONE_BOSSES: BossTierSpec[] = [
  {
    id: 'tier-1',
    tier: 1,
    name: { en: 'Drone-01 Sentinel', zh: '訓練哨兵 DRONE-01' },
    codeName: 'DRONE-01',
    maxHp: 105,
    baseDmg: 18,
    maxTurns: 9,
    summary: {
      en: 'Hits for 18 DMG/turn with a 9-turn limit. Pure STRIKE fails — weave OVERDRIVE bursts.',
      zh: '每回合造成 18 點傷害且限 9 回合內擊破，純普攻打不贏，必須抓能量開超載！',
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
    maxTurns: 14,
    summary: {
      en: 'Fires a 50 DMG heavy beam every 3rd turn (turn % 3 == 0). Use SHIELD to block!',
      zh: '每逢 3 的倍數回合（turn % 3 == 0）會轟出 50 點毀滅重砲，不開盾必倒！',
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
    maxTurns: 18,
    summary: {
      en: 'Heavy blast every 3 turns (52 DMG) + enrages (+6 DMG) when bossHp <= 65.',
      zh: '每 3 回合轟出 52 傷害，且 bossHp <= 65 時狂暴追加 +6 傷害，考驗補血線與搶攻節奏！',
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

export function simulateCapstoneBoss(
  code: string,
  boss: BossTierSpec,
  nodes: FlowRuleNode[] = [],
): CapstoneBossResult {
  let hp = CAPSTONE_PLAYER_MAX_HP;
  let bossHp = boss.maxHp;
  let energy = CAPSTONE_PLAYER_START_ENERGY;
  let totalDamageDealt = 0;
  const logs: CapstoneTurnLog[] = [];
  let lastRun: RunResult | undefined;

  for (let turn = 1; turn <= boss.maxTurns; turn++) {
    const startHp = hp;
    const startBossHp = bossHp;
    const startEnergy = energy;
    const matchedNodeId = matchFlowchartNode(nodes, { hp, bossHp, energy, turn });

    const run = runMethodCall(code, 'decideMove', [hp, bossHp, energy, turn], {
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
    const move: CapstoneMove = VALID_MOVES.has(rawMove) ? (rawMove as CapstoneMove) : 'STRIKE';
    const validMove = VALID_MOVES.has(rawMove);

    let playerDmg = 0;
    let healed = 0;
    let shielded = false;
    let energyDelta = 0;
    let noteEn = '';
    let noteZh = '';

    if (!validMove) {
      playerDmg = 4;
      noteEn = `Unknown move "${rawMove}" -> weak fallback strike (4 DMG)`;
      noteZh = `未知指令 "${rawMove}" 降級普攻（僅 4 傷）`;
    } else if (move === 'STRIKE') {
      playerDmg = 14;
      energyDelta = 15;
      noteEn = 'STRIKE dealt 14 DMG (+15 EN)';
      noteZh = '基礎打擊造成 14 傷害（+15 能量）';
    } else if (move === 'OVERDRIVE') {
      if (energy >= 40) {
        playerDmg = 36;
        energyDelta = -40;
        noteEn = 'OVERDRIVE unleashed 36 DMG (-40 EN)';
        noteZh = '超載爆發轟出 36 傷害（-40 能量）';
      } else {
        playerDmg = 5;
        energyDelta = -energy;
        noteEn = 'OVERDRIVE lacked 40 EN -> overheated for 5 DMG!';
        noteZh = '能量不足 40 硬開大招，引擎過熱只剩 5 傷！';
      }
    } else if (move === 'SHIELD') {
      if (energy >= 15) {
        shielded = true;
        playerDmg = 10;
        energyDelta = -15;
        noteEn = 'SHIELD blocked 75% incoming & countered 10 DMG';
        noteZh = '脈衝護盾格擋 75% 傷害並反擊 10 點！';
      } else {
        playerDmg = 4;
        noteEn = 'SHIELD lacked 15 EN -> shield failed!';
        noteZh = '能量不足 15，護盾展開失敗！';
      }
    } else if (move === 'CHARGE') {
      healed = Math.min(CAPSTONE_PLAYER_MAX_HP - hp, 26);
      energyDelta = 30;
      noteEn = `CHARGE restored +${healed} HP & +30 EN`;
      noteZh = `緊急充能回復 +${healed} HP、+30 能量`;
    }

    hp = Math.min(CAPSTONE_PLAYER_MAX_HP, hp + healed);
    energy = Math.max(0, Math.min(CAPSTONE_PLAYER_MAX_ENERGY, energy + energyDelta));
    bossHp = Math.max(0, bossHp - playerDmg);
    totalDamageDealt += playerDmg;

    const heavyIncoming = Boolean(boss.heavyEvery && turn % boss.heavyEvery === 0);
    const enraged = Boolean(boss.enrageHp && bossHp <= boss.enrageHp);
    let bossIncoming = 0;
    let bossDmg = 0;

    if (bossHp > 0) {
      bossIncoming = (heavyIncoming && boss.heavyDmg ? boss.heavyDmg : boss.baseDmg) +
        (enraged && boss.enrageBonus ? boss.enrageBonus : 0);
      bossDmg = shielded ? Math.round(bossIncoming * 0.25) : bossIncoming;
      hp = Math.max(0, hp - bossDmg);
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
  const score = won
    ? Math.round(220 + hp * 1.2 + Math.max(0, boss.maxTurns - turnsUsed) * 5)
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
): CapstoneEvalReport {
  const results = CAPSTONE_BOSSES.map((boss) => simulateCapstoneBoss(code, boss, nodes));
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
): { dmg: number; heavy: boolean; enraged: boolean } {
  const heavy = Boolean(boss.heavyEvery && nextTurn % boss.heavyEvery === 0);
  const enraged = Boolean(boss.enrageHp && currentBossHp <= boss.enrageHp);
  const dmg =
    (heavy && boss.heavyDmg ? boss.heavyDmg : boss.baseDmg) +
    (enraged && boss.enrageBonus ? boss.enrageBonus : 0);
  return { dmg, heavy, enraged };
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

export interface TeacherGalleryEntry {
  id: string;
  rawPayload: string;
  project: CapstoneProject;
}

export const TEACHER_GALLERY_STORAGE_KEY = 'neo-grid-teacher-gallery-v1';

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
      id: `gal-${entries.length + 1}-${payload.slice(0, 8)}`,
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

  return [vanguard, champ].map((project, idx) => {
    const rawPayload = encodeShowcasePayload(project);
    return {
      id: `sample-${idx + 1}-${rawPayload.slice(0, 8)}`,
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
    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        'rawPayload' in item &&
        typeof (item as TeacherGalleryEntry).rawPayload === 'string'
      ) {
        const rawPayload = (item as TeacherGalleryEntry).rawPayload;
        const decoded = decodeShowcasePayload(rawPayload);
        if (decoded) {
          out.push({
            id:
              typeof (item as TeacherGalleryEntry).id === 'string'
                ? (item as TeacherGalleryEntry).id
                : `gal-${out.length + 1}-${rawPayload.slice(0, 8)}`,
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
