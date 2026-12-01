import React, { useEffect, useRef } from 'react';
import { TraceFrame } from '../../engine/vm';
import { drawArenaAtmosphere, drawByteHero } from './drawByteHero';

export interface CombatEventCue {
  seq: number;
  kind: 'hit' | 'shield' | 'overload' | 'victory';
  label: string;
}

export interface LoopTowerCanvasProps {
  mode: 'recon' | 'battle';
  chargeValue: number;
  targetValue: number;
  roundCount: number;
  gainValue?: number;
  bossHp?: number;
  comboCount?: number;
  eventCue?: CombatEventCue | null;
  activeFrame?: TraceFrame | null;
  bossShields?: number;
  brokenShields?: number;
  status?: 'idle' | 'ok' | 'error';
  pulseKey?: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingCallout {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  scale: number;
}

export const LoopTowerCanvas: React.FC<LoopTowerCanvasProps> = ({
  mode,
  chargeValue,
  targetValue,
  roundCount,
  gainValue = 4,
  bossHp = 100,
  comboCount = 0,
  eventCue = null,
  activeFrame = null,
  bossShields = 3,
  brokenShields = 0,
  status = 'idle',
  pulseKey = 0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({
    mode,
    chargeValue,
    targetValue,
    roundCount,
    gainValue,
    bossHp,
    comboCount,
    activeFrame,
    bossShields,
    brokenShields,
    status,
  });
  propsRef.current = {
    mode,
    chargeValue,
    targetValue,
    roundCount,
    gainValue,
    bossHp,
    comboCount,
    activeFrame,
    bossShields,
    brokenShields,
    status,
  };

  const arcFlashRef = useRef(0);
  const recoilRef = useRef(0);
  const shakeRef = useRef(0);
  const bossHitFlashRef = useRef(0);
  const beamColorRef = useRef('#00F0FF');
  const displayHpRef = useRef(bossHp);
  const particlesRef = useRef<SparkParticle[]>([]);
  const floatsRef = useRef<FloatingCallout[]>([]);
  const lastSizeRef = useRef({ w: 680, h: 320 });
  const byteImgRef = useRef<HTMLImageElement | null>(null);
  const lastCueSeqRef = useRef<number>(-1);

  useEffect(() => {
    const img = new Image();
    img.src = './assets/byte-unit.png';
    img.onload = () => {
      byteImgRef.current = img;
    };
  }, []);

  useEffect(() => {
    if (pulseKey > 0) {
      arcFlashRef.current = 1;
      recoilRef.current = 1;
    }
  }, [pulseKey]);

  useEffect(() => {
    if (!eventCue || eventCue.seq === lastCueSeqRef.current) return;
    lastCueSeqRef.current = eventCue.seq;

    const { w, h } = lastSizeRef.current;
    const bossX = w * 0.78;
    const bossY = h * 0.45;
    const isError = eventCue.kind === 'overload';
    const isShieldOrWin = eventCue.kind === 'shield' || eventCue.kind === 'victory';

    arcFlashRef.current = 1;
    recoilRef.current = isError ? -0.6 : 1;
    bossHitFlashRef.current = 1;
    beamColorRef.current = isError
      ? '#FF2A5F'
      : isShieldOrWin
        ? '#B8FF3C'
        : '#00F0FF';

    if (isError) {
      shakeRef.current = 11;
    } else if (isShieldOrWin) {
      shakeRef.current = 8;
    } else {
      shakeRef.current = 3;
    }

    const count = isShieldOrWin ? 26 : isError ? 20 : 14;
    const originX = isError ? w * 0.46 : bossX;
    const originY = isError ? h * 0.48 : bossY;
    const palette = isError
      ? ['#FF2A5F', '#FF9500', '#FFD166']
      : isShieldOrWin
        ? ['#B8FF3C', '#00F0FF', '#FFFFFF']
        : ['#00F0FF', '#7DF9FF', '#B8FF3C'];

    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = (isShieldOrWin ? 140 : 95) + Math.random() * 145;
      particlesRef.current.push({
        x: originX,
        y: originY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        color: palette[i % palette.length],
        size: isShieldOrWin ? 3.5 : 2.5,
      });
    }

    floatsRef.current.push({
      x: isError ? w * 0.48 : bossX - 10,
      y: bossY - 36,
      vy: -36,
      life: 1.05,
      maxLife: 1.05,
      text: eventCue.label,
      color: isError ? '#FF6B90' : isShieldOrWin ? '#B8FF3C' : '#00F0FF',
      scale: isShieldOrWin ? 1.2 : 1,
    });
  }, [eventCue]);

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
      const th = Math.max(200, Math.round(rect.height * dpr));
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
      const t = now / 1000;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      lastSizeRef.current = { w, h };
      const p = propsRef.current;

      arcFlashRef.current = Math.max(0, arcFlashRef.current - dt * 2.2);
      recoilRef.current *= Math.pow(0.02, dt);
      shakeRef.current = Math.max(0, shakeRef.current - dt * 26);
      bossHitFlashRef.current = Math.max(0, bossHitFlashRef.current - dt * 3.4);
      displayHpRef.current += (p.bossHp - displayHpRef.current) * Math.min(1, dt * 10);

      particlesRef.current = particlesRef.current.filter((sp) => {
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.94;
        sp.vy *= 0.94;
        sp.life -= dt;
        return sp.life > 0;
      });
      floatsRef.current = floatsRef.current.filter((fl) => {
        fl.y += fl.vy * dt;
        fl.life -= dt;
        return fl.life > 0;
      });

      const shakeX = shakeRef.current > 0.2 ? (Math.random() - 0.5) * shakeRef.current * 1.4 : 0;
      const shakeY = shakeRef.current > 0.2 ? (Math.random() - 0.5) * shakeRef.current : 0;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.translate(shakeX, shakeY);

      drawArenaAtmosphere(ctx, w, h, p.status === 'error' ? '#FF2A5F' : '#00F0FF');

      const locals = p.activeFrame?.locals ?? {};
      const chargeSlot = locals.charge ?? locals.start;
      const liveCharge = chargeSlot !== undefined ? Number(chargeSlot.value) : p.chargeValue;
      const liveTarget = locals.target !== undefined ? Number(locals.target.value) : p.targetValue;
      const liveCount =
        locals.count !== undefined
          ? Number(locals.count.value)
          : locals.i !== undefined
            ? Number(locals.i.value)
            : p.roundCount;

      // Zone 1 (Left): Enlarged BYTE Hero with firing recoil
      const byteH =
        w >= 560
          ? Math.min(280, Math.max(175, h * 0.64))
          : w >= 430
            ? Math.min(180, Math.max(136, h * 0.54))
            : Math.min(132, Math.max(102, h * 0.5));
      const approxW = byteH * 0.845;
      const bx = Math.max(approxW * 0.5 + 6, w * 0.145) - recoilRef.current * 8;
      const by = Math.max(byteH * 0.5 + 26, h * 0.51);
      const byte = drawByteHero(
        ctx,
        byteImgRef.current,
        bx,
        by,
        byteH,
        t,
        p.status,
        w >= 460 ? 'UNIT-01 // BYTE' : undefined,
      );

      // Zone 2 (Center): Vertical Plasma Capacitor Gauge
      const towerW = w < 430 ? 46 : Math.min(82, w * 0.13);
      const towerX = Math.max(byte.rightEdge + 8, w * 0.41 - towerW / 2);
      const towerTop = Math.max(48, h * 0.15);
      const towerH = Math.max(104, h - towerTop - 44);
      const maxScale = Math.max(20, liveTarget * 1.28, liveCharge);
      const fillRatio = Math.max(0, Math.min(1, liveCharge / maxScale));
      const targetRatio = Math.max(0, Math.min(1, liveTarget / maxScale));

      // Gauge Frame & Fill
      ctx.fillStyle = 'rgba(10, 18, 30, 0.94)';
      ctx.fillRect(towerX, towerTop, towerW, towerH);
      ctx.strokeStyle = p.status === 'error' ? '#FF2A5F' : 'rgba(0, 240, 255, 0.65)';
      ctx.lineWidth = 2;
      ctx.strokeRect(towerX, towerTop, towerW, towerH);

      const fillH = towerH * fillRatio;
      const fillColor =
        p.status === 'error' || liveCharge < 0
          ? '#FF2A5F'
          : liveCharge >= liveTarget
            ? '#B8FF3C'
            : '#00F0FF';
      const grad = ctx.createLinearGradient(0, towerTop + towerH - fillH, 0, towerTop + towerH);
      grad.addColorStop(0, fillColor);
      grad.addColorStop(1, 'rgba(0, 240, 255, 0.22)');
      ctx.fillStyle = grad;
      ctx.fillRect(towerX + 3, towerTop + towerH - fillH, towerW - 6, Math.max(0, fillH));

      // Target Threshold Line + Readout
      const targetY = towerTop + towerH * (1 - targetRatio);
      ctx.strokeStyle = '#FF9500';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(towerX - 8, targetY);
      ctx.lineTo(towerX + towerW + 8, targetY);
      ctx.stroke();
      ctx.setLineDash([]);

      const tagW = Math.max(towerW + 10, 74);
      ctx.fillStyle = 'rgba(6, 11, 18, 0.94)';
      ctx.fillRect(towerX + towerW / 2 - tagW / 2, targetY - 17, tagW, 14);
      ctx.fillStyle = '#FFB84D';
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`GOAL ≥ ${liveTarget}`, towerX + towerW / 2, targetY - 7);

      // Numeric charge pill above gauge
      ctx.fillStyle = liveCharge < 0 ? '#FF6B90' : liveCharge >= liveTarget ? '#B8FF3C' : '#00F0FF';
      ctx.font = `700 ${w < 430 ? 14 : 18}px "JetBrains Mono", monospace`;
      ctx.fillText(`${liveCharge}`, towerX + towerW / 2, towerTop - 10);

      // Zone 3 (Right): INFINITE COIL BOSS
      const bossX = Math.max(towerX + towerW + (w < 430 ? 48 : 82), w * 0.77);
      const baseR = w < 430 ? 26 : Math.min(50, w * 0.082);
      const bossY = Math.min(h * 0.4, h - baseR - 72);
      const hpPct = Math.max(0, Math.min(100, displayHpRef.current));
      const bossDead = hpPct <= 0.5 && p.mode === 'battle' && p.brokenShields >= p.bossShields;

      // Laser beam BYTE -> Gauge -> Coil Boss
      if (arcFlashRef.current > 0.04 || p.activeFrame?.kind === 'loop') {
        const beamAlpha = Math.max(0.45, arcFlashRef.current);
        const col = beamColorRef.current;
        const targetBeamX = p.status === 'error' ? towerX + towerW / 2 : bossX;
        const targetBeamY = p.status === 'error' ? towerTop + towerH * 0.65 : bossY;

        ctx.save();
        ctx.globalAlpha = beamAlpha * 0.35;
        ctx.strokeStyle = col;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(byte.emitterX, byte.emitterY);
        ctx.lineTo(towerX + towerW / 2, towerTop + towerH * (1 - fillRatio));
        ctx.lineTo(targetBeamX, targetBeamY);
        ctx.stroke();

        ctx.globalAlpha = beamAlpha;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(byte.emitterX, byte.emitterY);
        ctx.lineTo(towerX + towerW / 2, towerTop + towerH * (1 - fillRatio));
        ctx.lineTo(targetBeamX, targetBeamY);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.22)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(byte.emitterX, byte.emitterY);
        ctx.lineTo(towerX, towerTop + towerH * (1 - fillRatio));
        ctx.stroke();
      }

      // Draw Coil Boss Shields & Core
      const bossColor = bossDead
        ? '#B8FF3C'
        : p.status === 'error'
          ? '#FF2A5F'
          : bossHitFlashRef.current > 0.2
            ? '#FFFFFF'
            : '#FF2A5F';

      // Outer 3 Shield Arcs
      for (let s = 0; s < p.bossShields; s++) {
        const isBroken = s < p.brokenShields;
        const ringR = baseR + 10 + s * (w < 430 ? 5 : 8);
        const rot = t * (s % 2 === 0 ? 1.1 : -1.4) + s * 1.1;
        ctx.save();
        ctx.beginPath();
        ctx.arc(bossX, bossY, ringR, rot, rot + (isBroken ? Math.PI * 0.65 : Math.PI * 1.65));
        ctx.strokeStyle = isBroken ? 'rgba(184, 255, 60, 0.35)' : 'rgba(255, 42, 95, 0.82)';
        ctx.lineWidth = isBroken ? 1.5 : 2.6;
        if (isBroken) ctx.setLineDash([4, 6]);
        ctx.stroke();
        ctx.restore();
      }

      // Rotating Infinity Coil Core
      ctx.save();
      ctx.translate(bossX, bossY);
      ctx.rotate(t * (bossDead ? 0.3 : 1.8));
      ctx.strokeStyle = bossColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let a = 0; a < 6; a++) {
        const ang = (Math.PI * 2 * a) / 6;
        const rx = Math.cos(ang) * baseR;
        const ry = Math.sin(ang) * baseR;
        if (a === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.fillStyle = bossDead
        ? 'rgba(184, 255, 60, 0.16)'
        : bossHitFlashRef.current > 0.3
          ? 'rgba(255, 255, 255, 0.32)'
          : 'rgba(255, 42, 95, 0.16)';
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Core Infinity Symbol & Eye
      ctx.fillStyle = bossColor;
      ctx.font = `700 ${w < 430 ? 18 : 26}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bossDead ? '✓' : '∞', bossX, bossY);
      ctx.textBaseline = 'alphabetic';

      // Boss HP Bar
      const hpBarW = w < 430 ? 84 : 132;
      const hpBarX = bossX - hpBarW / 2;
      const hpBarY = bossY + baseR + (w < 430 ? 20 : 32);
      ctx.fillStyle = 'rgba(6, 11, 18, 0.92)';
      ctx.fillRect(hpBarX, hpBarY, hpBarW, 9);
      ctx.strokeStyle = 'rgba(255, 42, 95, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(hpBarX, hpBarY, hpBarW, 9);
      ctx.fillStyle = bossDead ? '#B8FF3C' : hpPct > 40 ? '#FF2A5F' : '#FF9500';
      ctx.fillRect(hpBarX + 1.5, hpBarY + 1.5, Math.max(0, (hpBarW - 3) * (hpPct / 100)), 6);

      ctx.fillStyle = '#CBD8EA';
      ctx.font = '700 9.5px "JetBrains Mono", monospace';
      ctx.fillText(
        `COIL HP ${Math.round(hpPct)}%`,
        bossX,
        hpBarY + 20,
      );

      // Top-Right Combo Counter
      if (p.comboCount >= 2) {
        const badgeW = 92;
        const badgeX = w - badgeW - 14;
        const badgeY = p.mode === 'battle' ? 46 : 16;
        ctx.fillStyle = 'rgba(184, 255, 60, 0.16)';
        ctx.fillRect(badgeX, badgeY, badgeW, 24);
        ctx.strokeStyle = '#B8FF3C';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(badgeX, badgeY, badgeW, 24);
        ctx.fillStyle = '#B8FF3C';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`COMBO ×${p.comboCount}`, badgeX + badgeW / 2, badgeY + 16);
      }

      // Sparks & Floating Callouts
      for (const sp of particlesRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const fl of floatsRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, fl.life / fl.maxLife);
        ctx.fillStyle = fl.color;
        ctx.font = `700 ${Math.round(13 * fl.scale)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(fl.text, fl.x, fl.y);
        ctx.restore();
      }

      // Bottom Live Equation Strip (makes step rule instantly clear on canvas!)
      const stripH = 24;
      const stripY = h - stripH - 6;
      ctx.fillStyle = 'rgba(6, 11, 18, 0.88)';
      ctx.fillRect(10, stripY, w - 20, stripH);
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(10, stripY, w - 20, stripH);

      const hitsShown = Math.max(0, liveCount);
      const gainStr = `${p.gainValue >= 0 ? '+' : ''}${p.gainValue}`;
      ctx.fillStyle = p.status === 'error' ? '#FF6B90' : '#94B3CC';
      ctx.font = `600 ${w < 430 ? 9.5 : 11}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(
        `CHARGE ${liveCharge}  |  STEP ${gainStr}  |  GOAL ≥ ${liveTarget}  |  HITS: ${hitsShown}`,
        w / 2,
        stripY + 16,
      );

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
    <div className={`stage-frame chamfer ${status === 'error' ? 'shake-hit' : ''}`}>
      <canvas
        ref={canvasRef}
        className="stage-canvas"
        aria-label="Surge loop capacitor and Infinite Coil boss battle arena"
      />
    </div>
  );
};
