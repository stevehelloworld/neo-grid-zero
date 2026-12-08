import React, { useEffect, useRef } from 'react';
import { sound } from '../../engine/audio/synth';
import { Lang } from '../../engine/i18n/text';
import {
  CAPSTONE_PLAYER_MAX_ENERGY,
  CAPSTONE_PLAYER_MAX_HP,
  CAPSTONE_PLAYER_START_ENERGY,
  CAPSTONE_PVP_MAX_TURNS,
  CapstoneAccent,
  CapstoneProject,
  CapstonePvpTurnLog,
} from '../../game/capstone/capstoneEngine';
import { ByteHeroStatus, drawArenaAtmosphere, drawByteHero } from '../stages/drawByteHero';

export interface CapstonePvpCanvasProps {
  left: CapstoneProject;
  right: CapstoneProject;
  turnLog: CapstonePvpTurnLog | null;
  winner?: 'left' | 'right' | 'draw';
  isFinalTurn?: boolean;
  pulseKey?: number;
  turnDurationMs?: number;
  playing?: boolean;
  lang: Lang;
}

const ACCENT_HEX: Record<CapstoneAccent, string> = {
  cyan: '#00F0FF',
  lime: '#B8FF3C',
  amber: '#FF9500',
  crimson: '#FF2A5F',
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'spark' | 'ring';
}

interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, f: number): number {
  return a + (b - a) * clamp(f, 0, 1);
}

function drawShieldArc(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
  facing: 1 | -1,
  alpha: number,
  color = '#38BDF8',
): void {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  if (facing === 1) {
    ctx.arc(centerX, centerY, radius, -Math.PI * 0.36, Math.PI * 0.36);
  } else {
    ctx.arc(centerX, centerY, radius, Math.PI - Math.PI * 0.36, Math.PI + Math.PI * 0.36);
  }
  ctx.stroke();
  ctx.restore();
}

export const CapstonePvpCanvas: React.FC<CapstonePvpCanvasProps> = ({
  left,
  right,
  turnLog,
  winner = 'draw',
  isFinalTurn = false,
  pulseKey = 0,
  turnDurationMs = 1250,
  playing = false,
  lang,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({
    left,
    right,
    turnLog,
    winner,
    isFinalTurn,
    turnDurationMs,
    playing,
    lang,
  });
  propsRef.current = {
    left,
    right,
    turnLog,
    winner,
    isFinalTurn,
    turnDurationMs,
    playing,
    lang,
  };

  const byteImgRef = useRef<HTMLImageElement | null>(null);
  const animRef = useRef({
    startMs: performance.now(),
    durationMs: 1100,
    triggeredFire: false,
    triggeredImpact: false,
    matchKey: `${left.mechName}__${right.mechName}`,
    lHp: CAPSTONE_PLAYER_MAX_HP,
    lEn: CAPSTONE_PLAYER_START_ENERGY,
    lGhostHp: CAPSTONE_PLAYER_MAX_HP,
    rHp: CAPSTONE_PLAYER_MAX_HP,
    rEn: CAPSTONE_PLAYER_START_ENERGY,
    rGhostHp: CAPSTONE_PLAYER_MAX_HP,
    shake: 0,
    lOffset: 0,
    rOffset: 0,
    particles: [] as Particle[],
    popups: [] as FloatingPopup[],
  });

  useEffect(() => {
    const img = new Image();
    img.src = './assets/byte-unit.png';
    img.onload = () => {
      byteImgRef.current = img;
    };
  }, []);

  useEffect(() => {
    const a = animRef.current;
    const mk = `${left.mechName}__${right.mechName}`;
    a.startMs = performance.now();
    a.durationMs = Math.max(480, turnDurationMs * 0.88);
    a.triggeredFire = false;
    a.triggeredImpact = false;

    if (a.matchKey !== mk || !turnLog) {
      a.matchKey = mk;
      a.lHp = turnLog ? turnLog.leftStartHp : CAPSTONE_PLAYER_MAX_HP;
      a.lEn = turnLog ? turnLog.leftStartEn : CAPSTONE_PLAYER_START_ENERGY;
      a.lGhostHp = a.lHp;
      a.rHp = turnLog ? turnLog.rightStartHp : CAPSTONE_PLAYER_MAX_HP;
      a.rEn = turnLog ? turnLog.rightStartEn : CAPSTONE_PLAYER_START_ENERGY;
      a.rGhostHp = a.rHp;
      a.particles = [];
      a.popups = [];
      a.shake = 0;
    } else {
      a.lHp = turnLog.leftStartHp;
      a.lEn = turnLog.leftStartEn;
      a.lGhostHp = Math.max(a.lGhostHp, turnLog.leftStartHp);
      a.rHp = turnLog.rightStartHp;
      a.rEn = turnLog.rightStartEn;
      a.rGhostHp = Math.max(a.rGhostHp, turnLog.rightStartHp);
    }
  }, [turnLog, left.mechName, right.mechName, pulseKey, turnDurationMs]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();

    const spawnBurst = (x: number, y: number, count: number, color: string, spd = 190) => {
      const a = animRef.current;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const mag = spd * (0.35 + Math.random() * 0.75);
        a.particles.push({
          x,
          y,
          vx: Math.cos(ang) * mag,
          vy: Math.sin(ang) * mag,
          life: 0,
          maxLife: 0.36 + Math.random() * 0.3,
          size: 2.5 + Math.random() * 1.4,
          color,
          kind: 'spark',
        });
      }
      if (a.particles.length > 140) a.particles.splice(0, a.particles.length - 140);
    };

    const spawnRing = (x: number, y: number, color: string, size = 56) => {
      animRef.current.particles.push({
        x,
        y,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0.4,
        size,
        color,
        kind: 'ring',
      });
    };

    const spawnPopup = (x: number, y: number, text: string, color: string) => {
      animRef.current.popups.push({
        x,
        y,
        vy: -32,
        text,
        color,
        life: 0,
        maxLife: 1.0,
      });
    };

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
      const a = animRef.current;

      const animP = p.turnLog
        ? clamp((now - a.startMs) / Math.max(420, a.durationMs), 0, 1)
        : 1;

      const compact = w < 440;
      const byteH = compact
        ? Math.min(115, Math.max(90, h * 0.4))
        : Math.min(198, Math.max(140, h * 0.5));
      const baseLx = Math.max(byteH * 0.44 + 14, w * 0.2);
      const baseRx = Math.min(w - (byteH * 0.44 + 14), w * 0.8);
      const by = Math.max(byteH * 0.5 + 64, h * 0.59);

      a.shake = Math.max(0, a.shake - dt * 24);
      a.lOffset = lerp(a.lOffset, 0, dt * 10);
      a.rOffset = lerp(a.rOffset, 0, dt * 10);

      const log = p.turnLog;
      if (log) {
        const lAfterHeal = Math.min(CAPSTONE_PLAYER_MAX_HP, log.leftStartHp + log.leftHealed);
        const rAfterHeal = Math.min(CAPSTONE_PLAYER_MAX_HP, log.rightStartHp + log.rightHealed);

        const lHpTgt =
          animP < 0.2 ? log.leftStartHp : animP < 0.48 ? lerp(log.leftStartHp, lAfterHeal, (animP - 0.2) / 0.22) : lerp(lAfterHeal, log.leftEndHp, (animP - 0.48) / 0.25);
        const rHpTgt =
          animP < 0.2 ? log.rightStartHp : animP < 0.48 ? lerp(log.rightStartHp, rAfterHeal, (animP - 0.2) / 0.22) : lerp(rAfterHeal, log.rightEndHp, (animP - 0.48) / 0.25);
        const lEnTgt = animP < 0.2 ? log.leftStartEn : lerp(log.leftStartEn, log.leftEndEn, (animP - 0.2) / 0.25);
        const rEnTgt = animP < 0.2 ? log.rightStartEn : lerp(log.rightStartEn, log.rightEndEn, (animP - 0.2) / 0.25);

        a.lHp = lerp(a.lHp, lHpTgt, dt * 16);
        a.rHp = lerp(a.rHp, rHpTgt, dt * 16);
        a.lEn = lerp(a.lEn, lEnTgt, dt * 16);
        a.rEn = lerp(a.rEn, rEnTgt, dt * 16);
        a.lGhostHp = Math.max(a.lHp, lerp(a.lGhostHp, a.lHp, dt * 2.5));
        a.rGhostHp = Math.max(a.rHp, lerp(a.rGhostHp, a.rHp, dt * 2.5));

        if (animP < 0.26) {
          if (log.leftMove === 'STRIKE' || log.leftMove === 'OVERDRIVE') {
            a.lOffset = Math.sin((animP / 0.26) * Math.PI) * 16;
          }
          if (log.rightMove === 'STRIKE' || log.rightMove === 'OVERDRIVE') {
            a.rOffset = -Math.sin((animP / 0.26) * Math.PI) * 16;
          }
        }
      } else {
        a.lHp = CAPSTONE_PLAYER_MAX_HP;
        a.rHp = CAPSTONE_PLAYER_MAX_HP;
        a.lEn = CAPSTONE_PLAYER_START_ENERGY;
        a.rEn = CAPSTONE_PLAYER_START_ENERGY;
        a.lGhostHp = CAPSTONE_PLAYER_MAX_HP;
        a.rGhostHp = CAPSTONE_PLAYER_MAX_HP;
      }

      const lx = baseLx + a.lOffset;
      const rx = baseRx + a.rOffset;
      const lShieldX = lx + byteH * 0.4;
      const rShieldX = rx - byteH * 0.4;

      if (log) {
        if (!a.triggeredFire && animP >= 0.24) {
          a.triggeredFire = true;
          if (p.playing && (log.leftMove === 'OVERDRIVE' || log.rightMove === 'OVERDRIVE' || log.leftMove === 'STRIKE' || log.rightMove === 'STRIKE')) {
            sound.beam();
          }
          if (log.leftMove === 'CHARGE') {
            spawnRing(lx, by + byteH * 0.34, '#FF9500', 54);
            spawnPopup(lx, by - byteH * 0.54, `+${log.leftHealed} HP / +30 EN`, '#fde68a');
          }
          if (log.rightMove === 'CHARGE') {
            spawnRing(rx, by + byteH * 0.34, '#FF9500', 54);
            spawnPopup(rx, by - byteH * 0.54, `+${log.rightHealed} HP / +30 EN`, '#fde68a');
          }
          // Mid-air beam clash sparks if both attack simultaneously
          if (log.leftDmgDealt > 0 && log.rightDmgDealt > 0) {
            spawnBurst((lx + rx) / 2, by - 4, 14, '#e2e8f0', 200);
          }
        }

        if (!a.triggeredImpact && animP >= 0.5) {
          a.triggeredImpact = true;
          if (log.leftDmgDealt > 0) {
            const hitX = log.rightShielded ? rShieldX : rx;
            const col = log.rightShielded ? '#38BDF8' : log.leftMove === 'OVERDRIVE' ? '#B8FF3C' : '#00F0FF';
            spawnBurst(hitX, by, log.leftMove === 'OVERDRIVE' ? 20 : 12, col, 220);
            spawnRing(hitX, by, col, log.leftMove === 'OVERDRIVE' ? 76 : 48);
            spawnPopup(
              rx,
              by - byteH * 0.56,
              log.rightShielded ? `BLOCKED -${log.leftDmgDealt}` : `-${log.leftDmgDealt} HP`,
              log.rightShielded ? '#7dd3fc' : '#fda4af',
            );
            if (!log.rightShielded) a.rOffset = 10;
          }
          if (log.rightDmgDealt > 0) {
            const hitX = log.leftShielded ? lShieldX : lx;
            const col = log.leftShielded ? '#38BDF8' : '#FF2A5F';
            spawnBurst(hitX, by, log.rightMove === 'OVERDRIVE' ? 20 : 12, col, 220);
            spawnRing(hitX, by, col, log.rightMove === 'OVERDRIVE' ? 76 : 48);
            spawnPopup(
              lx,
              by - byteH * 0.56,
              log.leftShielded ? `BLOCKED -${log.rightDmgDealt}` : `-${log.rightDmgDealt} HP`,
              log.leftShielded ? '#7dd3fc' : '#fda4af',
            );
            if (!log.leftShielded) a.lOffset = -10;
          }
          if (log.leftMove === 'OVERDRIVE' || log.rightMove === 'OVERDRIVE') {
            a.shake = 8;
          }
          if (p.playing && (log.leftDmgDealt > 0 || log.rightDmgDealt > 0)) {
            if (log.leftShielded || log.rightShielded) sound.shieldBreak();
            else sound.hitError();
          }
        }
      }

      a.particles = a.particles.filter((pt) => {
        pt.life += dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.kind === 'spark') {
          pt.vx *= 0.94;
          pt.vy *= 0.94;
        }
        return pt.life < pt.maxLife;
      });
      a.popups = a.popups.filter((pp) => {
        pp.life += dt;
        pp.y += pp.vy * dt;
        pp.vy *= 0.96;
        return pp.life < pp.maxLife;
      });

      const sx = a.shake > 0.2 ? (Math.random() - 0.5) * a.shake * 1.2 : 0;
      const sy = a.shake > 0.2 ? (Math.random() - 0.5) * a.shake * 1.2 : 0;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.translate(sx, sy);

      const leftHex = ACCENT_HEX[p.left.accent] ?? '#00F0FF';
      const rightHex = ACCENT_HEX[p.right.accent] ?? '#FF2A5F';
      drawArenaAtmosphere(ctx, w, h, leftHex);

      const lStatus: ByteHeroStatus = !log
        ? 'idle'
        : log.leftMove === 'FAULT' || (log.leftEndHp <= 0 && animP >= 0.52)
          ? 'error'
          : log.rightEndHp <= 0 && animP >= 0.52
            ? 'ok'
            : log.leftMove === 'CHARGE'
              ? 'stale'
              : 'idle';
      const rStatus: ByteHeroStatus = !log
        ? 'idle'
        : log.rightMove === 'FAULT' || (log.rightEndHp <= 0 && animP >= 0.52)
          ? 'error'
          : log.leftEndHp <= 0 && animP >= 0.52
            ? 'ok'
            : log.rightMove === 'CHARGE'
              ? 'stale'
              : 'idle';

      // Left Hero (facing right)
      const leftMetrics = drawByteHero(
        ctx,
        byteImgRef.current,
        lx,
        by,
        byteH,
        tNow,
        lStatus,
        p.left.mechName.toUpperCase(),
      );

      // Right Rival Hero (horizontally mirrored, un-flipped name beneath)
      ctx.save();
      ctx.translate(rx, by);
      ctx.scale(-1, 1);
      const rLocalMetrics = drawByteHero(
        ctx,
        byteImgRef.current,
        0,
        0,
        byteH,
        tNow + 0.9,
        rStatus,
        undefined,
      );
      ctx.restore();

      const rightLabelY = Math.min(by + byteH * 0.49 + 18, h - 6);
      ctx.fillStyle = rightHex;
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.right.mechName.toUpperCase(), rx, rightLabelY);

      const rEmitterX = rx - (rLocalMetrics.emitterX);
      const rEmitterY = by + rLocalMetrics.emitterY;

      // Shield domes
      if (log && log.leftShielded && animP < 0.9) {
        drawShieldArc(ctx, lx + 12, by, byteH * 0.44, 1, animP < 0.15 ? animP / 0.15 : 1);
      }
      if (log && log.rightShielded && animP < 0.9) {
        drawShieldArc(ctx, rx - 12, by, byteH * 0.44, -1, animP < 0.15 ? animP / 0.15 : 1, rightHex);
      }

      // Simultaneous Beams / Shots (0.20 -> 0.54)
      if (log && animP >= 0.2 && animP <= 0.56) {
        const bf = clamp((animP - 0.2) / 0.28, 0, 1);
        const rTgtX = log.rightShielded ? rShieldX : rx;
        const lTgtX = log.leftShielded ? lShieldX : lx;

        if (log.leftDmgDealt > 0) {
          const isOd = log.leftMove === 'OVERDRIVE';
          ctx.save();
          ctx.strokeStyle = isOd ? '#B8FF3C' : '#00F0FF';
          ctx.lineWidth = isOd ? 7 : 3.5;
          ctx.beginPath();
          ctx.moveTo(leftMetrics.emitterX, leftMetrics.emitterY);
          ctx.lineTo(lerp(leftMetrics.emitterX, rTgtX, bf), lerp(leftMetrics.emitterY, by - 4, bf));
          ctx.stroke();
          ctx.restore();
        }
        if (log.rightDmgDealt > 0) {
          const isOd = log.rightMove === 'OVERDRIVE';
          ctx.save();
          ctx.strokeStyle = isOd ? '#FF9500' : '#FF2A5F';
          ctx.lineWidth = isOd ? 7 : 3.5;
          ctx.beginPath();
          ctx.moveTo(rEmitterX, rEmitterY);
          ctx.lineTo(lerp(rEmitterX, lTgtX, bf), lerp(rEmitterY, by - 4, bf));
          ctx.stroke();
          ctx.restore();
        }
      }

      // Particles & Popups
      for (const pt of a.particles) {
        const f = pt.life / pt.maxLife;
        ctx.save();
        ctx.globalAlpha = clamp(1 - f, 0, 1);
        if (pt.kind === 'ring') {
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (0.2 + f * 0.8), 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (1 - f * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      for (const pp of a.popups) {
        const f = pp.life / pp.maxLife;
        ctx.save();
        ctx.globalAlpha = clamp(f > 0.72 ? (1 - f) / 0.28 : 1, 0, 1);
        ctx.fillStyle = pp.color;
        ctx.font = '800 12.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(4,9,20,0.9)';
        ctx.lineWidth = 3;
        ctx.strokeText(pp.text, pp.x, pp.y);
        ctx.fillText(pp.text, pp.x, pp.y);
        ctx.restore();
      }

      // Top Dual HUD
      const pad = 14;
      const barW = Math.min(180, w * 0.34);
      const lHpDisp = Math.round(clamp(a.lHp, 0, CAPSTONE_PLAYER_MAX_HP));
      const rHpDisp = Math.round(clamp(a.rHp, 0, CAPSTONE_PLAYER_MAX_HP));

      // Left bars
      ctx.textAlign = 'left';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#cffafe';
      ctx.fillText(`${p.left.mechName} ${lHpDisp}/100`, pad, 21);
      ctx.fillStyle = 'rgba(15,23,42,0.9)';
      ctx.fillRect(pad, 26, barW, 8);
      ctx.fillStyle = 'rgba(255,42,95,0.42)';
      ctx.fillRect(pad, 26, barW * (a.lGhostHp / 100), 8);
      ctx.fillStyle = leftHex;
      ctx.fillRect(pad, 26, barW * (a.lHp / 100), 8);

      ctx.fillStyle = '#fde68a';
      ctx.fillText(`EN ${Math.round(clamp(a.lEn, 0, 100))}/100`, pad, 48);
      ctx.fillStyle = 'rgba(15,23,42,0.9)';
      ctx.fillRect(pad, 53, barW, 6);
      ctx.fillStyle = '#FF9500';
      ctx.fillRect(pad, 53, barW * (clamp(a.lEn, 0, 100) / CAPSTONE_PLAYER_MAX_ENERGY), 6);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(pad + barW * 0.15, 51, 1.5, 10);
      ctx.fillRect(pad + barW * 0.4, 51, 1.5, 10);

      // Right bars (mirrored right-aligned)
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fecdd3';
      ctx.fillText(`${p.right.mechName} ${rHpDisp}/100`, w - pad, 21);
      ctx.fillStyle = 'rgba(15,23,42,0.9)';
      ctx.fillRect(w - pad - barW, 26, barW, 8);
      ctx.fillStyle = 'rgba(255,149,0,0.42)';
      ctx.fillRect(w - pad - barW + barW * (1 - a.rGhostHp / 100), 26, barW * (a.rGhostHp / 100), 8);
      ctx.fillStyle = rightHex;
      ctx.fillRect(w - pad - barW + barW * (1 - a.rHp / 100), 26, barW * (a.rHp / 100), 8);

      ctx.fillStyle = '#fde68a';
      ctx.fillText(`EN ${Math.round(clamp(a.rEn, 0, 100))}/100`, w - pad, 48);
      ctx.fillStyle = 'rgba(15,23,42,0.9)';
      ctx.fillRect(w - pad - barW, 53, barW, 6);
      ctx.fillStyle = '#FF9500';
      const rEnRatio = clamp(a.rEn, 0, 100) / CAPSTONE_PLAYER_MAX_ENERGY;
      ctx.fillRect(w - pad - barW + barW * (1 - rEnRatio), 53, barW * rEnRatio, 6);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(w - pad - barW * 0.15, 51, 1.5, 10);
      ctx.fillRect(w - pad - barW * 0.4, 51, 1.5, 10);

      // Center VS / Turn Banner + Sudden Death badge
      if (!compact) {
        ctx.textAlign = 'center';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillStyle = log?.suddenDeath ? '#fda4af' : '#e2e8f0';
        ctx.fillText(
          log ? `1V1 VS · TURN ${log.turn}/${CAPSTONE_PVP_MAX_TURNS}` : '1V1 ARENA READY',
          w / 2,
          21,
        );

        if (log?.suddenDeath) {
          const sdLabel =
            lang === 'zh-Hant'
              ? `🔥 死鬥加壓 · 灼傷 -${log.burnDmg} / 補血減半`
              : `🔥 SUDDEN DEATH · BURN -${log.burnDmg}`;
          ctx.font = '700 9.5px "JetBrains Mono", monospace';
          const sw = Math.max(146, ctx.measureText(sdLabel).width + 16);
          ctx.fillStyle = 'rgba(255, 42, 95, 0.2)';
          ctx.strokeStyle = 'rgba(255, 42, 95, 0.58)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(w / 2 - sw / 2, 28, sw, 18, 999);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fecdd3';
          ctx.fillText(sdLabel, w / 2, 40);
        }
      }

      // Winner Banner on final turn
      if (p.isFinalTurn && animP >= 0.92) {
        const badge =
          p.winner === 'draw'
            ? lang === 'zh-Hant'
              ? 'DRAW · 雙方平手'
              : 'DRAW'
            : `WINNER · ${p.winner === 'left' ? p.left.mechName : p.right.mechName}`;
        ctx.save();
        ctx.font = '800 12px "JetBrains Mono", monospace';
        const bw = Math.max(150, ctx.measureText(badge).width + 28);
        ctx.fillStyle = p.winner === 'right' ? 'rgba(42,12,22,0.92)' : 'rgba(20,42,16,0.92)';
        ctx.strokeStyle = p.winner === 'draw' ? '#38BDF8' : p.winner === 'right' ? '#FF2A5F' : '#B8FF3C';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(w / 2 - bw / 2, h - 38, bw, 26, 999);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.winner === 'right' ? '#fecdd3' : '#d9f99d';
        ctx.textAlign = 'center';
        ctx.fillText(badge, w / 2, h - 21);
        ctx.restore();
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
    <div className="stage-frame chamfer capstone-arena-frame">
      <canvas ref={canvasRef} className="stage-canvas" />
    </div>
  );
};
