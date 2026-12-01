import React, { useEffect, useRef } from 'react';
import { TraceFrame } from '../../engine/vm';
import { drawArenaAtmosphere, drawByteHero } from './drawByteHero';

export interface SquadronCanvasProps {
  mode: 'recon' | 'battle';
  aliased: boolean;
  aName: string;
  aPower: number;
  bName: string;
  bPower: number;
  winnerLabel?: string;
  activeFrame?: TraceFrame | null;
  status?: 'idle' | 'ok' | 'error';
  pulseKey?: number;
}

export const SquadronCanvas: React.FC<SquadronCanvasProps> = ({
  mode,
  aliased,
  aName,
  aPower,
  bName,
  bPower,
  winnerLabel = '',
  activeFrame = null,
  status = 'idle',
  pulseKey = 0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({
    mode,
    aliased,
    aName,
    aPower,
    bName,
    bPower,
    winnerLabel,
    activeFrame,
    status,
  });
  propsRef.current = {
    mode,
    aliased,
    aName,
    aPower,
    bName,
    bPower,
    winnerLabel,
    activeFrame,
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

      const accent = p.status === 'error' ? '#FF2A5F' : '#00F0FF';
      drawArenaAtmosphere(ctx, w, h, accent);

      const byteH =
        w >= 560
          ? Math.min(265, Math.max(170, h * 0.62))
          : w >= 430
            ? Math.min(176, Math.max(132, h * 0.52))
            : Math.min(126, Math.max(98, h * 0.48));
      const approxW = byteH * 0.845;
      const bx = Math.max(approxW * 0.5 + 8, w * 0.14);
      const by = Math.max(byteH * 0.5 + 26, h * 0.52);
      const byte = drawByteHero(
        ctx,
        byteImgRef.current,
        bx,
        by,
        byteH,
        t,
        p.status,
        w >= 460 ? 'UNIT-01 // LINK' : undefined,
      );

      // Reference Variables (middle-left) -> Heap Object Pods (right)
      const areaLeft = byte.rightEdge + 10;
      const varColX = areaLeft + (w < 430 ? 4 : 14);
      const podColX = w - (w < 430 ? 116 : Math.min(190, w * 0.3));
      const podW = w - podColX - 14;
      const rowA_Y = h * 0.34;
      const rowB_Y = h * 0.68;

      const drawRefBox = (label: string, y: number, color: string) => {
        ctx.fillStyle = 'rgba(8, 16, 28, 0.94)';
        ctx.fillRect(varColX, y - 16, 54, 32);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(varColX, y - 16, 54, 32);
        ctx.fillStyle = color;
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(label, varColX + 27, y + 4);
      };

      const drawPod = (objId: string, name: string, power: number, y: number, highlight: string) => {
        const ph = 54;
        ctx.fillStyle = 'rgba(8, 16, 28, 0.95)';
        ctx.fillRect(podColX, y - ph / 2, podW, ph);
        ctx.strokeStyle = highlight;
        ctx.lineWidth = 2;
        ctx.strokeRect(podColX, y - ph / 2, podW, ph);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#94B3CC';
        ctx.font = '700 9.5px "JetBrains Mono", monospace';
        ctx.fillText(objId, podColX + 9, y - 8);
        ctx.fillStyle = '#F0F6FF';
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.fillText(`${name}: ${power}`, podColX + 9, y + 12);
      };

      drawRefBox('a', rowA_Y, '#00F0FF');
      drawRefBox('b', rowB_Y, p.aliased ? '#FF2A5F' : '#B8FF3C');

      const podAY = p.aliased ? h * 0.5 : rowA_Y;
      drawPod('OBJ #1', p.aName, p.aPower, podAY, '#00F0FF');
      if (!p.aliased) {
        drawPod('OBJ #2', p.bName, p.bPower, rowB_Y, '#B8FF3C');
      }

      // Arrows
      const drawArrow = (fromY: number, toY: number, color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(varColX + 54, fromY);
        ctx.lineTo(podColX - 4, toY);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(podColX - 4, toY, 4, 0, Math.PI * 2);
        ctx.fill();
      };

      drawArrow(rowA_Y, podAY, '#00F0FF');
      drawArrow(rowB_Y, p.aliased ? podAY : rowB_Y, p.aliased ? '#FF2A5F' : '#B8FF3C');

      if (p.aliased) {
        ctx.fillStyle = '#FF8EA9';
        ctx.font = '700 10.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SHARED ALIAS (b == a)!', podColX + podW / 2, podAY + 46);
      } else if (p.winnerLabel && p.mode === 'battle') {
        ctx.fillStyle = '#B8FF3C';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`WINNER: ${p.winnerLabel}`, (podColX + varColX) / 2 + 40, h - 18);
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
    <div className={`stage-frame chamfer ${status === 'error' ? 'shake-hit' : ''}`}>
      <canvas
        ref={canvasRef}
        className="stage-canvas"
        aria-label="Squadron object reference and aliasing arena"
      />
    </div>
  );
};
