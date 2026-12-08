import React, { useEffect, useRef } from 'react';
import { Lang, t } from '../../engine/i18n/text';
import {
  BossTierSpec,
  CAPSTONE_PLAYER_MAX_ENERGY,
  CAPSTONE_PLAYER_MAX_HP,
  CAPSTONE_PLAYER_START_ENERGY,
  CapstoneAccent,
  CapstoneTurnLog,
} from '../../game/capstone/capstoneEngine';
import { ByteHeroStatus, drawArenaAtmosphere, drawByteHero } from '../stages/drawByteHero';

export interface CapstoneArenaCanvasProps {
  mechName: string;
  accent: CapstoneAccent;
  boss: BossTierSpec;
  turnLog: CapstoneTurnLog | null;
  won?: boolean;
  pulseKey?: number;
  lang: Lang;
}

const ACCENT_HEX: Record<CapstoneAccent, string> = {
  cyan: '#00F0FF',
  lime: '#B8FF3C',
  amber: '#FF9500',
  crimson: '#FF2A5F',
};

export const CapstoneArenaCanvas: React.FC<CapstoneArenaCanvasProps> = ({
  mechName,
  accent,
  boss,
  turnLog,
  won = false,
  pulseKey = 0,
  lang,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ mechName, accent, boss, turnLog, won, lang });
  propsRef.current = { mechName, accent, boss, turnLog, won, lang };

  const pulseRef = useRef(0);
  const byteImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.src = './assets/byte-unit.png';
    img.onload = () => {
      byteImgRef.current = img;
    };
  }, []);

  useEffect(() => {
    if (pulseKey > 0) pulseRef.current = 1;
  }, [pulseKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.max(300, Math.round(rect.width * dpr));
      const th = Math.max(220, Math.round(rect.height * dpr));
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
    };
    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);
    syncSize();

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const tNow = now / 1000;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const p = propsRef.current;
      pulseRef.current = Math.max(0, pulseRef.current - dt * 1.4);

      const accentHex = ACCENT_HEX[p.accent] ?? '#00F0FF';
      const playerHp = p.turnLog ? p.turnLog.endHp : CAPSTONE_PLAYER_MAX_HP;
      const playerEn = p.turnLog ? p.turnLog.endEnergy : CAPSTONE_PLAYER_START_ENERGY;
      const bossHp = p.turnLog ? p.turnLog.endBossHp : p.boss.maxHp;

      const byteStatus: ByteHeroStatus = !p.turnLog
        ? 'idle'
        : p.turnLog.move === 'FAULT' || playerHp <= 0
          ? 'error'
          : bossHp <= 0 || p.won
            ? 'ok'
            : p.turnLog.move === 'CHARGE'
              ? 'stale'
              : 'idle';

      ctx.save();
      ctx.scale(dpr, dpr);
      drawArenaAtmosphere(ctx, w, h, accentHex);

      // Player Sprite
      const compact = w < 440;
      const byteH = compact
        ? Math.min(120, Math.max(96, h * 0.44))
        : Math.min(230, Math.max(150, h * 0.56));
      const bx = Math.max(byteH * 0.44 + 14, w * 0.21);
      const by = Math.max(byteH * 0.5 + 48, h * 0.57);
      const byte = drawByteHero(
        ctx,
        byteImgRef.current,
        bx,
        by,
        byteH,
        tNow,
        byteStatus,
        compact ? undefined : p.mechName.toUpperCase(),
      );

      // Boss Core on Right
      const bossCx = Math.min(w - (compact ? 64 : 112), w * 0.78);
      const bossCy = by - 4;
      const bossR = compact ? 36 : 54;
      const defeated = bossHp <= 0;
      const enraged = Boolean(p.turnLog?.enraged && !defeated);
      const heavy = Boolean(p.turnLog?.heavyIncoming && !defeated);
      const bossColor = defeated
        ? '#475569'
        : enraged
          ? '#FF2A5F'
          : heavy
            ? '#FF9500'
            : '#f43f5e';

      ctx.save();
      const bGlow = ctx.createRadialGradient(bossCx, bossCy, 4, bossCx, bossCy, bossR * 1.9);
      bGlow.addColorStop(0, defeated ? 'rgba(71, 85, 105, 0.25)' : 'rgba(244, 63, 94, 0.28)');
      bGlow.addColorStop(1, 'transparent');
      ctx.fillStyle = bGlow;
      ctx.beginPath();
      ctx.arc(bossCx, bossCy, bossR * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Rotating outer octagon / ring
      ctx.translate(bossCx, bossCy);
      ctx.rotate(defeated ? 0.2 : tNow * (enraged ? 1.4 : 0.6));
      ctx.strokeStyle = bossColor;
      ctx.lineWidth = heavy ? 2.8 : 2;
      ctx.beginPath();
      const sides = p.boss.tier + 5;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const px = Math.cos(a) * bossR;
        const py = Math.sin(a) * bossR;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = defeated ? 'rgba(15, 23, 42, 0.7)' : 'rgba(24, 12, 28, 0.85)';
      ctx.fill();
      ctx.stroke();

      // Inner core
      ctx.rotate(defeated ? 0 : -tNow * 1.1);
      ctx.fillStyle = defeated ? '#64748b' : bossColor;
      ctx.globalAlpha = defeated ? 0.45 : 0.85 + Math.sin(tNow * 4) * 0.12;
      ctx.beginPath();
      ctx.arc(0, 0, bossR * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(defeated ? `${p.boss.codeName} [DOWN]` : p.boss.codeName, bossCx, bossCy + bossR + 18);

      // Combat VFX for active turnLog
      const log = p.turnLog;
      if (log) {
        const pulse = Math.max(0.25, pulseRef.current);
        if (log.move === 'OVERDRIVE' || log.move === 'STRIKE') {
          const beamColor = log.move === 'OVERDRIVE' ? '#B8FF3C' : '#00F0FF';
          ctx.save();
          ctx.strokeStyle = beamColor;
          ctx.lineWidth = (log.move === 'OVERDRIVE' ? 6 : 3) * (0.7 + pulse * 0.6);
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.moveTo(byte.emitterX, byte.emitterY);
          ctx.lineTo(bossCx - bossR * 0.75, bossCy);
          ctx.stroke();
          ctx.fillStyle = beamColor;
          ctx.font = '700 13px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`-${log.playerDmg}`, bossCx, bossCy - bossR - 10);
          ctx.restore();
        } else if (log.move === 'SHIELD') {
          ctx.save();
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(bx + 18, by, byteH * 0.48, -Math.PI * 0.38, Math.PI * 0.38);
          ctx.stroke();
          ctx.setLineDash([5, 5]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(byte.rightEdge + 8, by);
          ctx.lineTo(bossCx - bossR * 0.75, bossCy);
          ctx.stroke();
          ctx.fillStyle = '#7dd3fc';
          ctx.font = '700 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`-75% / -${log.playerDmg}`, bossCx, bossCy - bossR - 10);
          ctx.restore();
        } else if (log.move === 'CHARGE') {
          ctx.save();
          ctx.strokeStyle = '#FF9500';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(bx, by, byteH * 0.44, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#fde68a';
          ctx.font = '700 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`+${log.healed} HP / +30 EN`, bx, by - byteH * 0.54);
          ctx.restore();
        }

        if (log.bossDmg > 0) {
          ctx.save();
          ctx.strokeStyle = log.heavyIncoming ? '#FF9500' : '#FF2A5F';
          ctx.lineWidth = log.heavyIncoming ? 3.5 : 2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(bossCx - bossR * 0.85, bossCy + 14);
          ctx.lineTo(byte.rightEdge, by + 12);
          ctx.stroke();
          ctx.fillStyle = '#fda4af';
          ctx.font = '700 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            `${log.heavyIncoming ? 'HEAVY ' : ''}-${log.bossDmg} HP`,
            (bx + bossCx) / 2,
            Math.max(58, by - 46),
          );
          ctx.restore();
        }
      }

      // Top HUD bars inside canvas
      const pad = 14;
      const barW = Math.min(180, w * 0.36);

      // Player Bars (left)
      ctx.textAlign = 'left';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#cffafe';
      ctx.fillText(`HP ${playerHp}/${CAPSTONE_PLAYER_MAX_HP}`, pad, 22);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(pad, 27, barW, 8);
      ctx.fillStyle = playerHp > 35 ? accentHex : '#FF2A5F';
      ctx.fillRect(pad, 27, barW * (playerHp / CAPSTONE_PLAYER_MAX_HP), 8);

      ctx.fillStyle = '#fde68a';
      ctx.fillText(`EN ${playerEn}/${CAPSTONE_PLAYER_MAX_ENERGY}`, pad, 49);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(pad, 54, barW, 6);
      ctx.fillStyle = '#FF9500';
      ctx.fillRect(pad, 54, barW * (playerEn / CAPSTONE_PLAYER_MAX_ENERGY), 6);

      // Boss Bar (right)
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fecdd3';
      ctx.fillText(
        `${t(p.boss.name, p.lang)} ${bossHp}/${p.boss.maxHp}`,
        w - pad,
        22,
      );
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(w - pad - barW, 27, barW, 8);
      ctx.fillStyle = '#FF2A5F';
      ctx.fillRect(
        w - pad - barW + barW * (1 - bossHp / p.boss.maxHp),
        27,
        barW * (bossHp / p.boss.maxHp),
        8,
      );

      // Turn badge top-center if wide enough
      if (w >= 480) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#94b3cc';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        const turnText = log ? `TURN ${log.turn} · ${log.move}` : `READY · ${p.boss.maxTurns} TURNS MAX`;
        ctx.fillText(turnText, w / 2, 22);
      }

      ctx.restore();
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="stage-frame chamfer">
      <canvas ref={canvasRef} className="stage-canvas" />
    </div>
  );
};
