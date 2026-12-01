import React, { useEffect, useRef } from 'react';
import { TraceFrame } from '../../engine/vm';
import { drawArenaAtmosphere, drawByteHero } from './drawByteHero';

export interface VaultFoundryCanvasProps {
  mode: 'recon' | 'battle';
  unitId: string;
  energyValue: number;
  isPrivate: boolean;
  hackAttempted?: boolean;
  activeFrame?: TraceFrame | null;
  bossShields?: number;
  brokenShields?: number;
  status?: 'idle' | 'ok' | 'error';
  pulseKey?: number;
}

export const VaultFoundryCanvas: React.FC<VaultFoundryCanvasProps> = ({
  mode,
  unitId,
  energyValue,
  isPrivate,
  hackAttempted = false,
  activeFrame = null,
  bossShields = 3,
  brokenShields = 0,
  status = 'idle',
  pulseKey = 0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({
    mode,
    unitId,
    energyValue,
    isPrivate,
    hackAttempted,
    activeFrame,
    bossShields,
    brokenShields,
    status,
  });
  propsRef.current = {
    mode,
    unitId,
    energyValue,
    isPrivate,
    hackAttempted,
    activeFrame,
    bossShields,
    brokenShields,
    status,
  };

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
      const p = propsRef.current;
      pulseRef.current = Math.max(0, pulseRef.current - dt * 1.8);

      ctx.save();
      ctx.scale(dpr, dpr);

      const accent = p.status === 'error' ? '#FF2A5F' : p.isPrivate ? '#00F0FF' : '#FF9500';
      drawArenaAtmosphere(ctx, w, h, accent);

      const locals = p.activeFrame?.locals ?? {};
      const liveEnergy =
        locals.e2 !== undefined
          ? Number(locals.e2.value)
          : locals.energy !== undefined
            ? Number(locals.energy.value)
            : p.energyValue;

      const byteH =
        w >= 560
          ? Math.min(275, Math.max(175, h * 0.64))
          : w >= 430
            ? Math.min(180, Math.max(134, h * 0.54))
            : Math.min(132, Math.max(102, h * 0.5));
      const approxW = byteH * 0.845;
      const bx = Math.max(approxW * 0.5 + 8, w * 0.16);
      const by = Math.max(byteH * 0.5 + 26, h * 0.52);
      const byte = drawByteHero(
        ctx,
        byteImgRef.current,
        bx,
        by,
        byteH,
        t,
        p.status,
        w >= 450 ? 'UNIT-01 // FORGE' : undefined,
      );

      // Center-Right Encapsulated Vault Pod
      const rightStart = byte.rightEdge + 12;
      const rightW = w - rightStart - 16;
      const podW = Math.min(250, Math.max(160, rightW * 0.78));
      const podH = Math.min(156, Math.max(118, h * 0.46));
      const podX = rightStart + Math.max(8, (rightW - podW) / 2);
      const podY = (h - podH) / 2;

      // Link beam from BYTE
      ctx.strokeStyle = p.status === 'error' ? '#FF2A5F' : p.isPrivate ? '#B8FF3C' : '#FF9500';
      ctx.lineWidth = pulseRef.current > 0.2 ? 3 : 1.6;
      ctx.beginPath();
      ctx.moveTo(byte.emitterX, byte.emitterY);
      ctx.lineTo(podX, podY + podH / 2);
      ctx.stroke();

      // Encapsulation shield around Vault Pod
      if (p.isPrivate) {
        ctx.save();
        ctx.strokeStyle = '#B8FF3C';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(podX - 8, podY - 8, podW + 16, podH + 16);
        ctx.restore();
      } else {
        ctx.save();
        ctx.strokeStyle = '#FF2A5F';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.strokeRect(podX - 8, podY - 8, podW + 16, podH + 16);
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(8, 16, 28, 0.94)';
      ctx.fillRect(podX, podY, podW, podH);
      ctx.strokeStyle = p.isPrivate ? '#00F0FF' : '#FF9500';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(podX, podY, podW, podH);

      ctx.textAlign = 'center';
      ctx.fillStyle = p.isPrivate ? '#B8FF3C' : '#FF6B90';
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.fillText(
        p.isPrivate ? '🔒 ENCAPSULATED (private)' : '🔓 EXPOSED (public field)',
        podX + podW / 2,
        podY + 22,
      );

      ctx.fillStyle = '#93C5FD';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText(`VaultUnit "${p.unitId}"`, podX + podW / 2, podY + 46);

      ctx.fillStyle = liveEnergy < 0 ? '#FF2A5F' : '#00F0FF';
      ctx.font = `700 ${w < 430 ? 24 : 32}px "JetBrains Mono", monospace`;
      ctx.fillText(`energy: ${liveEnergy}`, podX + podW / 2, podY + 90);

      ctx.fillStyle = p.status === 'error' ? '#FF8EA9' : '#CBD8EA';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText(
        p.hackAttempted && !p.isPrivate
          ? 'BREACH: u.energy = -999!'
          : p.mode === 'battle'
            ? `SHIELDS CLEARED ${p.brokenShields}/${p.bossShields}`
            : 'this.id · this.energy · drain()',
        podX + podW / 2,
        podY + podH - 16,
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
        aria-label="Vault Foundry encapsulation and constructor battle arena"
      />
    </div>
  );
};
