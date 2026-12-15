import React, { useEffect, useMemo, useRef } from 'react';
import { Flame, ShieldAlert, Skull, Sparkles, Swords, Zap } from 'lucide-react';
import { Lang, t } from '../../engine/i18n/text';
import {
  BossMutatorId,
  BossTierSpec,
  CAPSTONE_MOVE_INFO,
  CAPSTONE_MUTATORS,
  CapstoneBossResult,
  CapstoneMove,
  CapstonePvpResult,
  CapstoneTurnLog,
  diagnoseBattleResult,
  FlowRuleNode,
  predictBossNextAttack,
} from '../../game/capstone/capstoneEngine';

const MOVE_LIST: CapstoneMove[] = ['OVERDRIVE', 'SHIELD', 'CHARGE', 'STRIKE'];

export interface BossStrategyCardProps {
  boss: BossTierSpec;
  activeResult: CapstoneBossResult;
  currentTurn: number;
  onSelectTurn?: (turnIdx: number) => void;
  mutator?: BossMutatorId;
  lang: Lang;
  compact?: boolean;
  showMoves?: boolean;
}

export const BossStrategyCard: React.FC<BossStrategyCardProps> = ({
  boss,
  activeResult,
  currentTurn,
  onSelectTurn,
  mutator = 'none',
  lang,
  compact = false,
  showMoves = false,
}) => {
  const mutSpec = mutator !== 'none' ? CAPSTONE_MUTATORS.find((m) => m.id === mutator) : undefined;
  const effHeavyEvery = mutator === 'rapid' ? 2 : boss.heavyEvery;
  const effHeavyDmg =
    mutator === 'rapid' ? (boss.heavyDmg ? Math.round(boss.heavyDmg * 0.75) : 32) : boss.heavyDmg;

  const forecast = useMemo(() => {
    const chips: Array<{
      turn: number;
      dmg: number;
      heavy: boolean;
      enraged: boolean;
      played: boolean;
      endedHere: 'win' | 'loss' | null;
      shielded: boolean;
    }> = [];

    for (let turn = 1; turn <= boss.maxTurns; turn++) {
      const log = activeResult.logs[turn - 1];
      const bossHpRef = log
        ? log.endBossHp > 0
          ? log.endBossHp
          : log.startBossHp
        : activeResult.finalBossHp > 0 && turn > activeResult.logs.length
          ? activeResult.finalBossHp
          : boss.maxHp;

      const pred = log
        ? {
            dmg:
              log.bossIncoming > 0
                ? log.bossIncoming
                : predictBossNextAttack(boss, turn, bossHpRef, mutator).dmg,
            heavy: log.heavyIncoming,
            enraged: log.enraged,
          }
        : predictBossNextAttack(boss, turn, bossHpRef, mutator);

      let endedHere: 'win' | 'loss' | null = null;
      if (log) {
        if (log.endBossHp <= 0) endedHere = 'win';
        else if (log.endHp <= 0 || turn === boss.maxTurns) endedHere = 'loss';
      }

      chips.push({
        turn,
        dmg: pred.dmg,
        heavy: pred.heavy,
        enraged: pred.enraged || Boolean('overclock' in pred && pred.overclock),
        played: Boolean(log),
        endedHere,
        shielded: Boolean(log && log.move === 'SHIELD' && log.validMove && log.energyDelta < 0),
      });
    }
    return chips;
  }, [boss, activeResult, mutator]);

  const shieldedHeavyDmg = effHeavyDmg ? Math.round(effHeavyDmg * 0.25) : null;

  return (
    <div className={`capstone-card capstone-strategy-card ${compact ? 'compact' : ''}`}>
      <div className="capstone-card-head">
        <div className="capstone-strategy-title">
          <span className="mono">0{boss.tier} · {t(boss.name, lang)}</span>
          <span className="capstone-hint-tag mono">
            {boss.maxHp} HP ·{' '}
            {boss.overclockAfter
              ? lang === 'zh-Hant'
                ? `第 ${boss.overclockAfter + 1} 回合起暴走（上限 ${boss.maxTurns}T）`
                : `Overclock T${boss.overclockAfter + 1}+ (max ${boss.maxTurns}T)`
              : `${boss.maxTurns} ${lang === 'zh-Hant' ? '回合上限' : 'TURNS MAX'}`}
          </span>
        </div>
        <span className={`capstone-result-badge mono ${activeResult.won ? 'won' : 'lost'}`}>
          {activeResult.won
            ? lang === 'zh-Hant'
              ? `擊破 (${activeResult.turnsUsed}T)`
              : `WIN (${activeResult.turnsUsed}T)`
            : lang === 'zh-Hant'
              ? `未過關 (${activeResult.turnsUsed}T)`
              : `LOST (${activeResult.turnsUsed}T)`}
        </span>
      </div>

      {/* Boss AI Decision Rules */}
      <div className="capstone-strategy-rules">
        <div className="capstone-strategy-sub mono">
          <Swords size={12} />
          <span>{lang === 'zh-Hant' ? 'BOSS 攻擊策略（AI 決策規則）' : 'BOSS ATTACK PATTERN'}</span>
        </div>

        <ul className="capstone-ai-list">
          {mutSpec && (
            <li className="is-heavy">
              <code className="mono">{mutSpec.ruleCode}</code>
              <span>
                [{t(mutSpec.badge, lang)}] {t(mutSpec.desc, lang)}
              </span>
            </li>
          )}
          {effHeavyEvery && effHeavyDmg ? (
            <li className="is-heavy">
              <code className="mono">if (turn % {effHeavyEvery} == 0)</code>
              <span>
                {lang === 'zh-Hant'
                  ? `發射 ${effHeavyDmg} DMG 重砲（開 SHIELD 減傷 75% → 只吃 ${shieldedHeavyDmg} DMG）`
                  : `Fires ${effHeavyDmg} DMG heavy beam (SHIELD cuts 75% → ${shieldedHeavyDmg} DMG)`}
              </span>
            </li>
          ) : (
            <li>
              <code className="mono">always</code>
              <span>
                {lang === 'zh-Hant'
                  ? `無重砲冷卻，每回合固定壓迫；若拖入第 ${(boss.overclockAfter ?? boss.maxTurns) + 1} 回合會暴走`
                  : `No heavy blast — steady pressure until Overclock on Turn ${(boss.overclockAfter ?? boss.maxTurns) + 1}+`}
              </span>
            </li>
          )}

          {boss.overclockAfter && (
            <li className="is-enrage">
              <code className="mono">if (turn &gt; {boss.overclockAfter})</code>
              <span>
                {lang === 'zh-Hant'
                  ? `超載暴走：每超時 1 回合追加 +12 DMG，戰到一方倒下為止！`
                  : `Overclock Escalation: +12 DMG per turn past T${boss.overclockAfter} until KO!`}
              </span>
            </li>
          )}

          {boss.enrageHp && boss.enrageBonus && (
            <li className="is-enrage">
              <code className="mono">if (bossHp &lt;= {boss.enrageHp})</code>
              <span>
                {lang === 'zh-Hant'
                  ? `進入狂暴追加 +${boss.enrageBonus} DMG（普攻 ${boss.baseDmg + boss.enrageBonus} / 重砲 ${(effHeavyDmg ?? boss.baseDmg) + boss.enrageBonus}）`
                  : `Enrages for +${boss.enrageBonus} DMG (base ${boss.baseDmg + boss.enrageBonus} / heavy ${(effHeavyDmg ?? boss.baseDmg) + boss.enrageBonus})`}
              </span>
            </li>
          )}

          <li>
            <code className="mono">else</code>
            <span>
              {lang === 'zh-Hant'
                ? `常規脈衝射擊：每回合固定造成 ${boss.baseDmg} DMG`
                : `Standard pulse attack: deals ${boss.baseDmg} DMG every other turn`}
            </span>
          </li>
        </ul>
      </div>

      {/* Turn-by-Turn Attack Rhythm Forecast */}
      <div className="capstone-forecast-wrap">
        <div className="capstone-strategy-sub mono">
          <Zap size={12} />
          <span>
            {lang === 'zh-Hant'
              ? '回合攻擊節奏預覽（點擊已執行回合可直接跳轉）'
              : 'TURN FORECAST STRIP (CLICK PLAYED TURNS TO JUMP)'}
          </span>
        </div>
        <div className="capstone-forecast-strip">
          {forecast.map((chip) => {
            const clickable = chip.played && Boolean(onSelectTurn);
            const active = chip.turn === currentTurn;
            return (
              <button
                key={chip.turn}
                type="button"
                disabled={!clickable}
                className={[
                  'capstone-fc-chip',
                  'mono',
                  chip.heavy ? 'heavy' : '',
                  chip.enraged ? 'enraged' : '',
                  chip.played ? 'played' : 'future',
                  active ? 'active' : '',
                  chip.shielded ? 'shielded' : '',
                  chip.endedHere ? `end-${chip.endedHere}` : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => clickable && onSelectTurn?.(chip.turn - 1)}
                title={`T${chip.turn}: ${chip.dmg} DMG${chip.heavy ? ' (HEAVY)' : ''}`}
              >
                <span className="fc-turn">
                  T{chip.turn}
                  {chip.endedHere === 'win' ? ' ✓' : chip.endedHere === 'loss' ? ' ✕' : ''}
                </span>
                <span className="fc-dmg">
                  {chip.heavy ? '⚡' : ''}
                  {chip.dmg}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {showMoves && (
        <div className="capstone-moves-grid">
          {MOVE_LIST.map((mv) => (
            <div key={mv} className="capstone-move-chip">
              <strong className="mono" style={{ color: CAPSTONE_MOVE_INFO[mv].color }}>
                {mv}
              </strong>
              <span>{t(CAPSTONE_MOVE_INFO[mv].desc, lang)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export interface BattleLogPanelProps {
  result: CapstoneBossResult;
  nodes: FlowRuleNode[];
  turnIdx: number;
  onSelectTurn: (idx: number) => void;
  lang: Lang;
}

function getRuleBadge(
  matchedNodeId: CapstoneTurnLog['matchedNodeId'],
  nodes: FlowRuleNode[],
  lang: Lang,
): string {
  if (matchedNodeId === 'default') return 'ELSE';
  if (!matchedNodeId) return lang === 'zh-Hant' ? '自訂' : 'CODE';
  const idx = nodes.findIndex((n) => n.id === matchedNodeId);
  if (idx < 0) return lang === 'zh-Hant' ? '自訂' : 'CODE';
  return idx === 0 ? 'IF #1' : `ELIF #${idx + 1}`;
}

function formatPlayerEffect(log: CapstoneTurnLog, lang: Lang): string {
  if (log.move === 'FAULT') {
    return lang === 'zh-Hant' ? '語法異常' : 'Fault';
  }
  if (log.move === 'CHARGE') {
    return `+${log.healed} HP / +30 EN`;
  }
  if (log.move === 'SHIELD') {
    if (!log.validMove || log.energyDelta === 0) {
      return lang === 'zh-Hant' ? '能量不足 (-4)' : 'No EN (-4)';
    }
    return lang === 'zh-Hant' ? `盾 75% & -${log.playerDmg}` : `Shield & -${log.playerDmg}`;
  }
  if (log.move === 'OVERDRIVE' && log.playerDmg <= 5) {
    return lang === 'zh-Hant' ? `過熱 -${log.playerDmg}` : `Overheat -${log.playerDmg}`;
  }
  return `-${log.playerDmg} BOSS`;
}

function formatBossEffect(log: CapstoneTurnLog, lang: Lang): string {
  if (log.endBossHp <= 0) {
    return lang === 'zh-Hant' ? '已擊破' : 'DOWN';
  }
  const shielded = log.move === 'SHIELD' && log.validMove && log.energyDelta < 0;
  if (log.heavyIncoming) {
    return shielded
      ? lang === 'zh-Hant'
        ? `重砲 ${log.bossIncoming}→${log.bossDmg}`
        : `HEAVY ${log.bossIncoming}→${log.bossDmg}`
      : lang === 'zh-Hant'
        ? `重砲 -${log.bossDmg}`
        : `HEAVY -${log.bossDmg}`;
  }
  return shielded
    ? `${log.bossIncoming}→${log.bossDmg}`
    : lang === 'zh-Hant'
      ? `普攻 -${log.bossDmg}`
      : `ATK -${log.bossDmg}`;
}

export const BattleLogPanel: React.FC<BattleLogPanelProps> = ({
  result,
  nodes,
  turnIdx,
  onSelectTurn,
  lang,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const diagnosis = useMemo(() => diagnoseBattleResult(result, lang), [result, lang]);

  useEffect(() => {
    const container = scrollRef.current;
    const row = rowRefs.current[turnIdx];
    if (!container || !row) return;
    const rowTop = row.offsetTop;
    const rowBottom = rowTop + row.offsetHeight;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;
    if (rowTop < viewTop + 4) {
      container.scrollTop = Math.max(0, rowTop - 4);
    } else if (rowBottom > viewBottom - 4) {
      container.scrollTop = rowBottom - container.clientHeight + 4;
    }
  }, [turnIdx, result.boss.id]);

  return (
    <div className="capstone-card capstone-log-panel">
      <div className="capstone-card-head">
        <span className="mono">
          {lang === 'zh-Hant'
            ? `完整對戰過程（共 ${result.logs.length} 回合）`
            : `FULL BATTLE LOG (${result.logs.length} TURNS)`}
        </span>
        <span className="capstone-hint-tag mono">
          {lang === 'zh-Hant' ? '點擊任意回合檢視' : 'CLICK TURN TO INSPECT'}
        </span>
      </div>

      <div className={`capstone-diagnosis ${result.won ? 'won' : 'lost'}`}>
        {result.won ? <Sparkles size={14} /> : <Skull size={14} />}
        <span>{diagnosis}</span>
      </div>

      <div className="capstone-log-scroll" ref={scrollRef} role="list" aria-label="Turn-by-turn battle log">
        {result.logs.map((log, idx) => {
          const isActive = idx === turnIdx;
          const overheat = log.move === 'OVERDRIVE' && log.playerDmg <= 5;
          const shieldFail = log.move === 'SHIELD' && log.validMove && log.energyDelta === 0;
          const moveColor =
            log.move === 'FAULT' ? '#FF2A5F' : CAPSTONE_MOVE_INFO[log.move].color;
          const ruleLabel = getRuleBadge(log.matchedNodeId, nodes, lang);

          return (
            <button
              key={`${result.boss.id}-t${log.turn}`}
              ref={(el) => {
                rowRefs.current[idx] = el;
              }}
              type="button"
              role="listitem"
              className={[
                'capstone-log-row',
                isActive ? 'active' : '',
                log.heavyIncoming ? 'is-heavy' : '',
                log.endHp <= 0 ? 'is-ko' : '',
                log.endBossHp <= 0 ? 'is-win' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => onSelectTurn(idx)}
            >
              <div className="capstone-log-top">
                <div className="capstone-log-left">
                  <span className="capstone-log-turn mono">T{log.turn}</span>
                  <span className="capstone-log-rule mono">{ruleLabel}</span>
                  <span
                    className="capstone-log-move mono"
                    style={{ borderColor: `${moveColor}66`, color: moveColor }}
                  >
                    {log.move}
                  </span>
                  <span className="capstone-log-eff">{formatPlayerEffect(log, lang)}</span>
                </div>

                <div className="capstone-log-tags">
                  {log.heavyIncoming && log.endBossHp > 0 && (
                    <span className="capstone-tag heavy mono">
                      <ShieldAlert size={11} />
                      <span>{lang === 'zh-Hant' ? '重砲' : 'HEAVY'}</span>
                    </span>
                  )}
                  {log.enraged && log.endBossHp > 0 && (
                    <span className="capstone-tag enrage mono">
                      <Flame size={11} />
                      <span>{lang === 'zh-Hant' ? '狂暴' : 'ENRAGE'}</span>
                    </span>
                  )}
                  {(overheat || shieldFail) && (
                    <span className="capstone-tag warn mono">
                      {overheat
                        ? lang === 'zh-Hant'
                          ? '過熱'
                          : 'OVERHEAT'
                        : lang === 'zh-Hant'
                          ? '盾失敗'
                          : 'NO EN'}
                    </span>
                  )}
                </div>
              </div>

              <div className="capstone-log-bot mono">
                <span className="capstone-log-boss">{formatBossEffect(log, lang)}</span>
                <span className="capstone-log-stats">
                  HP {log.startHp}→<strong>{log.endHp}</strong> · EN {log.startEnergy}→
                  <strong>{log.endEnergy}</strong> · BOSS {log.startBossHp}→
                  <strong>{log.endBossHp}</strong>
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export interface PvpBattleLogPanelProps {
  result: CapstonePvpResult;
  turnIdx: number;
  onSelectTurn: (idx: number) => void;
  lang: Lang;
}

export const PvpBattleLogPanel: React.FC<PvpBattleLogPanelProps> = ({
  result,
  turnIdx,
  onSelectTurn,
  lang,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const container = scrollRef.current;
    const row = rowRefs.current[turnIdx];
    if (!container || !row) return;
    const rowTop = row.offsetTop;
    const rowBottom = rowTop + row.offsetHeight;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;
    if (rowTop < viewTop + 4) {
      container.scrollTop = Math.max(0, rowTop - 4);
    } else if (rowBottom > viewBottom - 4) {
      container.scrollTop = rowBottom - container.clientHeight + 4;
    }
  }, [turnIdx, result.leftName, result.rightName]);

  const winStart =
    result.logs.length > 150
      ? Math.max(0, Math.min(result.logs.length - 60, turnIdx - 30))
      : 0;
  const winEnd =
    result.logs.length > 150
      ? Math.min(result.logs.length, winStart + 60)
      : result.logs.length;
  const visibleLogs = result.logs.slice(winStart, winEnd);

  return (
    <div className="capstone-card capstone-log-panel">
      <div className="capstone-card-head">
        <span className="mono">
          {lang === 'zh-Hant'
            ? `1v1 擂台完整交鋒（共 ${result.turnsUsed} 回合）`
            : `1V1 DUEL LOG (${result.turnsUsed} TURNS)`}
        </span>
        <div className="capstone-log-head-right">
          {result.logs.length > 12 && (
            <div className="capstone-log-jumps">
              <button
                type="button"
                className="capstone-pb-btn mono"
                onClick={() => onSelectTurn(0)}
              >
                T1
              </button>
              <button
                type="button"
                className="capstone-pb-btn mono"
                onClick={() => onSelectTurn(result.logs.length - 1)}
              >
                {lang === 'zh-Hant' ? `終局 T${result.turnsUsed}` : `End T${result.turnsUsed}`}
              </button>
            </div>
          )}
          <span className="capstone-hint-tag mono">
            {result.leftTotalDmg} vs {result.rightTotalDmg} DMG
          </span>
        </div>
      </div>

      <div className={`capstone-diagnosis ${result.winner === 'right' ? 'lost' : 'won'}`}>
        {result.winner === 'right' ? <Skull size={14} /> : <Sparkles size={14} />}
        <span>{t(result.reason, lang)}</span>
      </div>

      {result.logs.length > 150 && (
        <div className="capstone-window-note mono">
          {lang === 'zh-Hant'
            ? `顯示第 ${winStart + 1}～${winEnd} 回合（共 ${result.logs.length} 回合，拖曳進度條可切換視窗）`
            : `Showing T${winStart + 1}–T${winEnd} of ${result.logs.length} turns (use scrubber to jump)`}
        </div>
      )}

      <div className="capstone-log-scroll" ref={scrollRef} role="list" aria-label="PvP turn log">
        {visibleLogs.map((log, offset) => {
          const idx = winStart + offset;
          const isActive = idx === turnIdx;
          const lCol = log.leftMove === 'FAULT' ? '#FF2A5F' : CAPSTONE_MOVE_INFO[log.leftMove].color;
          const rCol = log.rightMove === 'FAULT' ? '#FF2A5F' : CAPSTONE_MOVE_INFO[log.rightMove].color;
          return (
            <button
              key={`pvp-t${log.turn}`}
              ref={(el) => {
                rowRefs.current[idx] = el;
              }}
              type="button"
              role="listitem"
              className={`capstone-log-row ${isActive ? 'active' : ''}`}
              onClick={() => onSelectTurn(idx)}
            >
              <div className="capstone-log-top">
                <div className="capstone-log-left">
                  <span className="capstone-log-turn mono">T{log.turn}</span>
                  <span className="capstone-log-move mono" style={{ borderColor: `${lCol}66`, color: lCol }}>
                    {log.leftMove}
                  </span>
                  <span className="capstone-log-eff">
                    {log.leftDmgDealt > 0 ? `-${log.leftDmgDealt}` : log.leftHealed > 0 ? `+${log.leftHealed}HP` : '0'}
                  </span>
                  <span className="mono" style={{ fontSize: 10.5, color: '#64748b' }}>vs</span>
                  <span className="capstone-log-move mono" style={{ borderColor: `${rCol}66`, color: rCol }}>
                    {log.rightMove}
                  </span>
                  <span className="capstone-log-eff">
                    {log.rightDmgDealt > 0 ? `-${log.rightDmgDealt}` : log.rightHealed > 0 ? `+${log.rightHealed}HP` : '0'}
                  </span>
                </div>

                <div className="capstone-log-tags">
                  {log.leftShielded && (
                    <span className="capstone-tag mono" style={{ background: 'rgba(56,189,248,0.16)', color: '#7dd3fc', border: '1px solid rgba(56,189,248,0.4)' }}>
                      {lang === 'zh-Hant' ? '藍盾' : 'L-SHD'}
                    </span>
                  )}
                  {log.rightShielded && (
                    <span className="capstone-tag heavy mono">
                      {lang === 'zh-Hant' ? '紅盾' : 'R-SHD'}
                    </span>
                  )}
                </div>
              </div>

              <div className="capstone-log-bot mono">
                <span style={{ color: '#67e8f9' }}>
                  {result.leftName}: HP {log.leftStartHp}→<strong>{log.leftEndHp}</strong> EN {log.leftEndEn}
                </span>
                <span style={{ color: '#fda4af' }}>
                  {result.rightName}: HP {log.rightStartHp}→<strong>{log.rightEndHp}</strong> EN {log.rightEndEn}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
