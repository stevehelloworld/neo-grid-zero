import React, { useEffect, useRef } from 'react';
import { sound } from '../../engine/audio/synth';
import { Lang, t } from '../../engine/i18n/text';
import {
  BossMutatorId,
  BossTierSpec,
  CAPSTONE_MUTATORS,
  CAPSTONE_PLAYER_MAX_ENERGY,
  CAPSTONE_PLAYER_MAX_HP,
  CAPSTONE_PLAYER_START_ENERGY,
  CapstoneAccent,
  CapstoneTurnLog,
  predictBossNextAttack,
} from '../../game/capstone/capstoneEngine';
import { ByteHeroStatus, drawByteHero } from '../stages/drawByteHero';

export interface CapstoneArenaCanvasProps {
  mechName: string;
  accent: CapstoneAccent;
  boss: BossTierSpec;
  turnLog: CapstoneTurnLog | null;
  won?: boolean;
  pulseKey?: number;
  turnDurationMs?: number;
  playing?: boolean;
  mutator?: BossMutatorId;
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
  kind: 'spark' | 'ring' | 'orb';
}

interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface AmbientMote {
  xFrac: number;
  yFrac: number;
  speed: number;
  size: number;
  phase: number;
}

const AMBIENT_MOTES: AmbientMote[] = Array.from({ length: 18 }, (_, i) => ({
  xFrac: ((i * 73 + 17) % 100) / 100,
  yFrac: ((i * 41 + 23) % 85) / 100,
  speed: 0.014 + (i % 5) * 0.004,
  size: 1 + (i % 3) * 0.7,
  phase: i * 1.1,
}));

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function lerp(a: number, b: number, f: number): number {
  return a + (b - a) * clamp(f, 0, 1);
}

function drawPerspectiveArenaBg(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  accentHex: string,
  tNow: number,
  dangerAlpha: number,
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#040914');
  sky.addColorStop(0.62, '#071324');
  sky.addColorStop(1, '#040710');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Horizon floor grid
  const horizonY = h * 0.64;
  const floorGlow = ctx.createRadialGradient(w * 0.5, horizonY, 10, w * 0.5, horizonY, w * 0.55);
  floorGlow.addColorStop(0, 'rgba(0, 240, 255, 0.11)');
  floorGlow.addColorStop(0.55, 'rgba(56, 189, 248, 0.04)');
  floorGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = floorGlow;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.09)';
  ctx.lineWidth = 1;
  // Converging radial depth lines
  const vpX = w * 0.5;
  const vpY = horizonY - h * 0.18;
  for (let i = -8; i <= 8; i++) {
    const botX = vpX + i * (w * 0.13);
    const ratio = (horizonY - vpY) / (h - vpY);
    const topX = vpX + (botX - vpX) * ratio;
    ctx.beginPath();
    ctx.moveTo(topX, horizonY);
    ctx.lineTo(botX, h);
    ctx.stroke();
  }
  // Horizontal perspective lines
  for (let r = 0; r < 6; r++) {
    const f = Math.pow((r + ((tNow * 0.35) % 1)) / 6, 1.8);
    const y = lerp(horizonY, h, f);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Horizon baseline
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(16, horizonY);
  ctx.lineTo(w - 16, horizonY);
  ctx.stroke();

  // Floating cyber motes
  for (const m of AMBIENT_MOTES) {
    const mx = ((m.xFrac + tNow * m.speed) % 1) * w;
    const my = m.yFrac * h + Math.sin(tNow * 1.4 + m.phase) * 6;
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.14 + Math.sin(tNow * 2 + m.phase) * 0.08;
    ctx.beginPath();
    ctx.arc(mx, my, m.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // Corner reticle frame
  ctx.globalAlpha = 0.3;
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 1.4;
  const b = 12;
  const pad = 8;
  for (const [cx, cy, sx, sy] of [
    [pad, pad, 1, 1],
    [w - pad, pad, -1, 1],
    [pad, h - pad, 1, -1],
    [w - pad, h - pad, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * b);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * b, cy);
    ctx.stroke();
  }

  // Subtle red danger vignette on heavy hit
  if (dangerAlpha > 0.01) {
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'transparent');
    vig.addColorStop(1, `rgba(255, 42, 95, ${clamp(dangerAlpha * 0.48, 0, 0.48)})`);
    ctx.globalAlpha = 1;
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

function drawBossUnit(
  ctx: CanvasRenderingContext2D,
  tier: number,
  cx: number,
  cy: number,
  r: number,
  tNow: number,
  opts: {
    defeated: boolean;
    enraged: boolean;
    heavyCharging: boolean;
    hitFlash: number;
  },
): { muzzleX: number; muzzleY: number } {
  const { defeated, enraged, heavyCharging, hitFlash } = opts;
  const coreColor = defeated
    ? '#475569'
    : enraged
      ? '#FF2A5F'
      : heavyCharging
        ? '#FF9500'
        : tier === 1
          ? '#38BDF8'
          : tier === 2
            ? '#FB7185'
            : '#C084FC';

  ctx.save();
  ctx.translate(cx, cy);
  if (defeated) {
    ctx.globalAlpha = 0.45;
    ctx.rotate(0.18);
  }

  // Aura
  const aura = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.8);
  aura.addColorStop(0, defeated ? 'rgba(71, 85, 105, 0.2)' : enraged ? 'rgba(255, 42, 95, 0.34)' : 'rgba(244, 63, 94, 0.24)');
  aura.addColorStop(1, 'transparent');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Heavy charge aura rings
  if (heavyCharging && !defeated) {
    ctx.strokeStyle = '#FF9500';
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.55 + Math.sin(tNow * 16) * 0.3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.28 + Math.sin(tNow * 12) * 0.08), tNow * 3, tNow * 3 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  if (tier === 1) {
    // Tier 1: DRONE-01 Interceptor
    const wingSpan = r * 1.18;
    // Rear thruster cones
    if (!defeated) {
      const flame = 10 + Math.sin(tNow * 24) * 4;
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(r * 0.55, -r * 0.28);
      ctx.lineTo(r * 0.55 + flame, -r * 0.2);
      ctx.lineTo(r * 0.55, -r * 0.12);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.55, r * 0.12);
      ctx.lineTo(r * 0.55 + flame, r * 0.2);
      ctx.lineTo(r * 0.55, r * 0.28);
      ctx.fill();
    }

    // Swept wings
    ctx.fillStyle = '#132036';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-r * 0.92, 0);
    ctx.lineTo(-r * 0.15, -wingSpan * 0.78);
    ctx.lineTo(r * 0.72, -r * 0.5);
    ctx.lineTo(r * 0.52, 0);
    ctx.lineTo(r * 0.72, r * 0.5);
    ctx.lineTo(-r * 0.15, wingSpan * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Underslung twin cannons
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-r * 0.96, r * 0.18, r * 0.52, r * 0.14);
    ctx.strokeRect(-r * 0.96, r * 0.18, r * 0.52, r * 0.14);
    ctx.fillRect(-r * 0.96, -r * 0.32, r * 0.52, r * 0.14);
    ctx.strokeRect(-r * 0.96, -r * 0.32, r * 0.52, r * 0.14);

    // Cyclops eye visor
    ctx.fillStyle = '#090e1a';
    ctx.beginPath();
    ctx.ellipse(-r * 0.24, 0, r * 0.26, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = defeated ? '#64748b' : '#FF2A5F';
    ctx.beginPath();
    ctx.arc(-r * 0.28, Math.sin(tNow * 2.2) * r * 0.08, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (tier === 2) {
    // Tier 2: PULSE TITAN Assault Mech-Turret
    // Shoulder twin railguns
    ctx.fillStyle = '#1e1b2e';
    ctx.strokeStyle = heavyCharging ? '#FF9500' : '#fb7185';
    ctx.lineWidth = heavyCharging ? 2.4 : 1.6;
    ctx.fillRect(-r * 1.05, -r * 0.86, r * 1.1, r * 0.26);
    ctx.strokeRect(-r * 1.05, -r * 0.86, r * 1.1, r * 0.26);
    ctx.fillRect(-r * 1.05, r * 0.6, r * 1.1, r * 0.26);
    ctx.strokeRect(-r * 1.05, r * 0.6, r * 1.1, r * 0.26);

    // Heavy octagonal chassis
    ctx.fillStyle = '#161124';
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, -r * 0.42);
    ctx.lineTo(-r * 0.28, -r * 0.9);
    ctx.lineTo(r * 0.68, -r * 0.78);
    ctx.lineTo(r * 0.92, 0);
    ctx.lineTo(r * 0.68, r * 0.78);
    ctx.lineTo(-r * 0.28, r * 0.9);
    ctx.lineTo(-r * 0.72, r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ribcage armor plates
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
    ctx.lineWidth = 1.4;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.48, k * r * 0.26);
      ctx.lineTo(r * 0.42, k * r * 0.26);
      ctx.stroke();
    }

    // Exposed reactor core
    ctx.fillStyle = heavyCharging ? '#FF9500' : '#FF2A5F';
    ctx.globalAlpha = defeated ? 0.4 : 0.85 + Math.sin(tNow * 6) * 0.15;
    ctx.beginPath();
    ctx.arc(-r * 0.08, 0, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff1f2';
    ctx.beginPath();
    ctx.arc(-r * 0.08, 0, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = defeated ? 0.45 : 1;
  } else {
    // Tier 3: AETHER OVERLORD Cyber-Citadel + 4 Funnels
    if (enraged && !defeated) {
      // Crackling crimson energy wings
      ctx.strokeStyle = '#FF2A5F';
      ctx.lineWidth = 2.2;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(r * 0.2, s * r * 0.3);
        ctx.lineTo(r * 0.75, s * r * (0.95 + Math.sin(tNow * 22) * 0.12));
        ctx.lineTo(r * 1.15, s * r * 0.55);
        ctx.lineTo(r * 1.32, s * r * (1.1 + Math.cos(tNow * 19) * 0.1));
        ctx.stroke();
      }
    }

    // Counter-rotating tech rings
    ctx.save();
    ctx.rotate(tNow * (enraged ? 1.8 : 0.75));
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(-tNow * (enraged ? 2.1 : 1.0));
    ctx.strokeStyle = heavyCharging ? '#FF9500' : '#f43f5e';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Obsidian diamond citadel core
    ctx.fillStyle = '#12081e';
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, 0);
    ctx.lineTo(0, -r * 0.68);
    ctx.lineTo(r * 0.62, 0);
    ctx.lineTo(0, r * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner eye
    ctx.fillStyle = enraged ? '#FF2A5F' : '#e879f9';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.09, 0, Math.PI * 2);
    ctx.fill();

    // 4 Orbiting funnels
    if (!defeated) {
      for (let i = 0; i < 4; i++) {
        const ang = tNow * (enraged ? 1.7 : 0.9) + (i * Math.PI) / 2;
        const fx = Math.cos(ang) * r * 1.15;
        const fy = Math.sin(ang) * r * 1.15;
        ctx.fillStyle = '#1e1035';
        ctx.strokeStyle = heavyCharging ? '#FF9500' : '#c084fc';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(fx - 7, fy);
        ctx.lineTo(fx, fy - 6);
        ctx.lineTo(fx + 7, fy);
        ctx.lineTo(fx, fy + 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  // White hit-flash overlay
  if (hitFlash > 0.02) {
    ctx.globalAlpha = clamp(hitFlash * 0.75, 0, 0.75);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return { muzzleX: cx - r * 0.88, muzzleY: cy };
}

function drawShieldBarrier(
  ctx: CanvasRenderingContext2D,
  x: number,
  cy: number,
  rad: number,
  openFrac: number,
  color = '#38BDF8',
): void {
  if (openFrac <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = clamp(openFrac, 0, 1);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(x - rad * 0.28, cy, rad, -Math.PI * 0.36, Math.PI * 0.36);
  ctx.stroke();

  // Inner hex ribs
  ctx.lineWidth = 1.3;
  ctx.globalAlpha = clamp(openFrac * 0.45, 0, 0.45);
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.16;
    const px = x - rad * 0.28 + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    ctx.beginPath();
    ctx.moveTo(px - 10, py);
    ctx.lineTo(px, py - 6);
    ctx.lineTo(px + 4, py);
    ctx.lineTo(px, py + 6);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

export const CapstoneArenaCanvas: React.FC<CapstoneArenaCanvasProps> = ({
  mechName,
  accent,
  boss,
  turnLog,
  won = false,
  pulseKey = 0,
  turnDurationMs = 1250,
  playing = false,
  mutator = 'none',
  lang,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({
    mechName,
    accent,
    boss,
    turnLog,
    won,
    turnDurationMs,
    playing,
    mutator,
    lang,
  });
  propsRef.current = {
    mechName,
    accent,
    boss,
    turnLog,
    won,
    turnDurationMs,
    playing,
    mutator,
    lang,
  };

  const byteImgRef = useRef<HTMLImageElement | null>(null);
  const animRef = useRef({
    startMs: performance.now(),
    durationMs: 1100,
    hitA: false,
    hitB: false,
    lastBossId: boss.id,
    displayHp: CAPSTONE_PLAYER_MAX_HP,
    displayEn: CAPSTONE_PLAYER_START_ENERGY,
    displayBossHp: boss.maxHp,
    ghostHp: CAPSTONE_PLAYER_MAX_HP,
    ghostBossHp: boss.maxHp,
    shake: 0,
    bossFlash: 0,
    playerFlash: 0,
    bossRecoil: 0,
    playerOffset: 0,
    dangerAlpha: 0,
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
    a.startMs = performance.now();
    a.durationMs = Math.max(480, turnDurationMs * 0.88);
    a.hitA = false;
    a.hitB = false;

    if (a.lastBossId !== boss.id || !turnLog) {
      a.lastBossId = boss.id;
      a.displayHp = turnLog ? turnLog.startHp : CAPSTONE_PLAYER_MAX_HP;
      a.displayEn = turnLog ? turnLog.startEnergy : CAPSTONE_PLAYER_START_ENERGY;
      a.displayBossHp = turnLog ? turnLog.startBossHp : boss.maxHp;
      a.ghostHp = a.displayHp;
      a.ghostBossHp = a.displayBossHp;
      a.particles = [];
      a.popups = [];
      a.shake = 0;
    } else {
      a.displayHp = turnLog.startHp;
      a.displayEn = turnLog.startEnergy;
      a.displayBossHp = turnLog.startBossHp;
      a.ghostHp = Math.max(a.ghostHp, turnLog.startHp);
      a.ghostBossHp = Math.max(a.ghostBossHp, turnLog.startBossHp);
    }
  }, [turnLog, boss.id, boss.maxHp, pulseKey, turnDurationMs]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();

    const spawnBurst = (
      x: number,
      y: number,
      count: number,
      color: string,
      speed = 180,
      size = 2.6,
    ) => {
      const a = animRef.current;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const mag = speed * (0.35 + Math.random() * 0.75);
        a.particles.push({
          x,
          y,
          vx: Math.cos(ang) * mag,
          vy: Math.sin(ang) * mag,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.35,
          size: size * (0.7 + Math.random() * 0.7),
          color,
          kind: 'spark',
        });
      }
      if (a.particles.length > 140) {
        a.particles.splice(0, a.particles.length - 140);
      }
    };

    const spawnRing = (x: number, y: number, color: string, size = 65) => {
      animRef.current.particles.push({
        x,
        y,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0.42,
        size,
        color,
        kind: 'ring',
      });
    };

    const spawnPopup = (x: number, y: number, text: string, color: string, scale = 1) => {
      animRef.current.popups.push({
        x,
        y,
        vy: -34,
        text,
        color,
        life: 0,
        maxLife: 1.05,
        scale,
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

      const accentHex = ACCENT_HEX[p.accent] ?? '#00F0FF';
      const compact = w < 440;
      const byteH = compact
        ? Math.min(118, Math.max(92, h * 0.4))
        : Math.min(205, Math.max(145, h * 0.52));
      const baseBx = Math.max(byteH * 0.44 + 16, w * 0.21);
      const baseBy = Math.max(byteH * 0.5 + 62, h * 0.59);
      const baseBossCx = Math.min(w - (compact ? 64 : 112), w * 0.78);
      const baseBossCy = baseBy - 6 + Math.sin(tNow * 1.9) * 4;
      const bossR = compact ? 34 : 50;

      // Decay kinetic states
      a.shake = Math.max(0, a.shake - dt * 26);
      a.bossFlash = Math.max(0, a.bossFlash - dt * 3.8);
      a.playerFlash = Math.max(0, a.playerFlash - dt * 3.8);
      a.bossRecoil = lerp(a.bossRecoil, 0, dt * 11);
      a.playerOffset = lerp(a.playerOffset, 0, dt * 10);
      a.dangerAlpha = Math.max(0, a.dangerAlpha - dt * 1.6);

      // Update display HUD values smoothly across Phase A & Phase B
      const log = p.turnLog;
      if (log) {
        const afterHealHp = Math.min(CAPSTONE_PLAYER_MAX_HP, log.startHp + log.healed);
        const bossTargetHp =
          animP < 0.24 ? log.startBossHp : lerp(log.startBossHp, log.endBossHp, (animP - 0.24) / 0.16);
        const enTarget =
          animP < 0.16 ? log.startEnergy : lerp(log.startEnergy, log.endEnergy, (animP - 0.16) / 0.2);

        let hpTarget = log.startHp;
        if (log.healed > 0 && animP >= 0.15 && animP < 0.76) {
          hpTarget = lerp(log.startHp, afterHealHp, (animP - 0.15) / 0.22);
        } else if (animP >= 0.76) {
          hpTarget = lerp(afterHealHp, log.endHp, (animP - 0.76) / 0.16);
        }

        a.displayBossHp = lerp(a.displayBossHp, bossTargetHp, dt * 18);
        a.displayEn = lerp(a.displayEn, enTarget, dt * 16);
        a.displayHp = lerp(a.displayHp, hpTarget, dt * 18);
        a.ghostBossHp = Math.max(a.displayBossHp, lerp(a.ghostBossHp, a.displayBossHp, dt * 2.5));
        a.ghostHp = Math.max(a.displayHp, lerp(a.ghostHp, a.displayHp, dt * 2.5));

        // Phase A lunge offset
        if (animP < 0.28 && (log.move === 'STRIKE' || (log.move === 'OVERDRIVE' && log.playerDmg >= 20))) {
          a.playerOffset = Math.sin((animP / 0.28) * Math.PI) * 20;
        }
      } else {
        a.displayHp = CAPSTONE_PLAYER_MAX_HP;
        a.displayEn = CAPSTONE_PLAYER_START_ENERGY;
        a.displayBossHp = p.boss.maxHp;
        a.ghostHp = CAPSTONE_PLAYER_MAX_HP;
        a.ghostBossHp = p.boss.maxHp;
      }

      const bx = baseBx + a.playerOffset;
      const by = baseBy;
      const bossCx = baseBossCx + a.bossRecoil;
      const bossCy = baseBossCy;

      const bossHitX = bossCx - bossR * 0.7;
      const shieldRadius = byteH * 0.45;
      const shieldFrontX = bx + byteH * 0.44;

      // Trigger Phase A & B discrete VFX + SFX once per turn
      if (log) {
        const hitAThresh = log.move === 'OVERDRIVE' ? 0.17 : 0.22;
        if (!a.hitA && animP >= hitAThresh) {
          a.hitA = true;
          if (log.move === 'STRIKE') {
            spawnBurst(bossHitX, bossCy, 14, '#00F0FF', 190, 2.5);
            spawnRing(bossHitX, bossCy, '#00F0FF', 52);
            spawnPopup(bossCx, bossCy - bossR - 14, `-${log.playerDmg}`, '#67e8f9', 1.05);
            a.bossFlash = 0.9;
            a.bossRecoil = 9;
            a.shake = 4;
            if (p.playing) sound.beam();
          } else if (log.move === 'OVERDRIVE') {
            if (log.playerDmg >= 20) {
              spawnBurst(bossHitX, bossCy, 24, '#B8FF3C', 280, 3.2);
              spawnRing(bossHitX, bossCy, '#B8FF3C', 86);
              spawnRing(bossHitX, bossCy, '#ffffff', 54);
              spawnPopup(bossCx, bossCy - bossR - 16, `-${log.playerDmg} OVERDRIVE!`, '#d9f99d', 1.25);
              a.bossFlash = 1;
              a.bossRecoil = 18;
              a.shake = 10;
              if (p.playing) sound.beam();
            } else {
              spawnBurst(bx + byteH * 0.25, by - 10, 12, '#FF9500', 110, 3);
              spawnPopup(bx, by - byteH * 0.55, `OVERHEAT -${log.playerDmg}`, '#fdba74', 0.95);
              if (p.playing) sound.hitError();
            }
          } else if (log.move === 'SHIELD') {
            if (log.validMove && log.energyDelta < 0) {
              spawnBurst(bossHitX, bossCy, 8, '#38BDF8', 130, 2.2);
              spawnPopup(bossCx, bossCy - bossR - 14, `-${log.playerDmg}`, '#7dd3fc', 0.95);
              a.bossFlash = 0.5;
              a.bossRecoil = 5;
            } else {
              spawnBurst(shieldFrontX, by, 10, '#FF2A5F', 120, 2.5);
              spawnPopup(bx + 12, by - byteH * 0.52, 'SHIELD FAIL', '#fda4af', 0.95);
            }
          } else if (log.move === 'CHARGE') {
            for (let i = 0; i < 14; i++) {
              a.particles.push({
                x: bx + (Math.random() - 0.5) * byteH * 0.55,
                y: by + byteH * 0.3,
                vx: (Math.random() - 0.5) * 28,
                vy: -55 - Math.random() * 55,
                life: 0,
                maxLife: 0.55 + Math.random() * 0.3,
                size: 2.8,
                color: i % 2 === 0 ? '#FF9500' : '#B8FF3C',
                kind: 'orb',
              });
            }
            spawnRing(bx, by + byteH * 0.36, '#FF9500', 60);
            spawnPopup(bx, by - byteH * 0.54, `+${log.healed} HP / +30 EN`, '#fde68a', 1.05);
          } else if (log.move === 'FAULT') {
            spawnBurst(bx, by, 14, '#FF2A5F', 160, 2.8);
            spawnPopup(bx, by - byteH * 0.52, 'SYNTAX FAULT', '#fda4af', 1.05);
            if (p.playing) sound.hitError();
          }
        }

        // Phase B trigger: Boss meltdown or counterattack
        const hitBThresh = log.endBossHp <= 0 ? 0.46 : log.heavyIncoming ? 0.66 : 0.78;
        if (!a.hitB && animP >= hitBThresh) {
          a.hitB = true;
          if (log.endBossHp <= 0) {
            spawnBurst(bossCx, bossCy, 32, '#B8FF3C', 300, 3.6);
            spawnBurst(bossCx, bossCy, 22, '#FF9500', 220, 3.0);
            spawnRing(bossCx, bossCy, '#ffffff', 105);
            spawnRing(bossCx, bossCy, '#B8FF3C', 80);
            a.shake = 12;
            if (p.playing) sound.breachSuccess();
          } else if (log.bossDmg > 0) {
            const shielded = log.move === 'SHIELD' && log.validMove && log.energyDelta < 0;
            const impactX = shielded ? shieldFrontX + 4 : bx + byteH * 0.16;
            if (shielded) {
              spawnBurst(impactX, by, 20, '#38BDF8', 220, 2.8);
              spawnRing(impactX, by, '#7dd3fc', 54);
              spawnPopup(
                bx + 12,
                by - byteH * 0.56,
                `BLOCKED -75% (-${log.bossDmg})`,
                '#7dd3fc',
                1.05,
              );
              a.shake = log.heavyIncoming ? 5 : 2.5;
              if (p.playing) sound.shieldBreak();
            } else {
              spawnBurst(impactX, by, log.heavyIncoming ? 24 : 14, '#FF2A5F', 240, 3);
              spawnRing(impactX, by, '#FF9500', log.heavyIncoming ? 78 : 48);
              spawnPopup(
                bx,
                by - byteH * 0.56,
                `${log.heavyIncoming ? 'HEAVY ' : ''}-${log.bossDmg} HP`,
                '#fda4af',
                log.heavyIncoming ? 1.25 : 1.02,
              );
              a.playerFlash = 0.9;
              a.playerOffset = log.heavyIncoming ? -16 : -9;
              a.shake = log.heavyIncoming ? 13 : 6;
              if (log.heavyIncoming) a.dangerAlpha = 1;
              if (p.playing) sound.hitError();
            }
          }
        }
      }

      // Step particles & floating popups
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

      const shakeX = a.shake > 0.2 ? (Math.random() - 0.5) * a.shake * 1.4 : 0;
      const shakeY = a.shake > 0.2 ? (Math.random() - 0.5) * a.shake * 1.4 : 0;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.translate(shakeX, shakeY);

      drawPerspectiveArenaBg(ctx, w, h, accentHex, tNow, a.dangerAlpha);

      const defeated = (log ? log.endBossHp <= 0 && animP >= 0.45 : false);
      const byteStatus: ByteHeroStatus = !log
        ? 'idle'
        : log.move === 'FAULT' || (log.endHp <= 0 && animP >= 0.78)
          ? 'error'
          : defeated || p.won
            ? 'ok'
            : log.move === 'CHARGE'
              ? 'stale'
              : 'idle';

      // Draw BYTE Hero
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

      // Player red flash overlay if hit unshielded
      if (a.playerFlash > 0.02) {
        ctx.save();
        ctx.globalAlpha = clamp(a.playerFlash * 0.42, 0, 0.42);
        ctx.fillStyle = '#FF2A5F';
        ctx.beginPath();
        ctx.arc(bx, by, byteH * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Active SHIELD dome (when shield move is active and didn't fail)
      const hasValidShield = Boolean(log && log.move === 'SHIELD' && log.validMove && log.energyDelta < 0);
      if (hasValidShield && animP < 0.94) {
        const openFrac = animP < 0.14 ? animP / 0.14 : animP > 0.84 ? (0.94 - animP) / 0.1 : 1;
        drawShieldBarrier(ctx, shieldFrontX, by, shieldRadius, openFrac);
      }

      // Draw Custom Boss Sprite
      const heavyCharging = Boolean(
        log && log.heavyIncoming && log.endBossHp > 0 && animP >= 0.45 && animP <= 0.88,
      );
      const enragedNow = Boolean(log?.enraged && !defeated);
      const bossMetrics = drawBossUnit(ctx, p.boss.tier, bossCx, bossCy, bossR, tNow, {
        defeated,
        enraged: enragedNow,
        heavyCharging,
        hitFlash: a.bossFlash,
      });

      // Boss Name & Next-Turn Attack Telegraph beneath Boss
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = defeated ? '#64748b' : '#e2e8f0';
      ctx.fillText(
        defeated ? `${p.boss.codeName} [DOWN]` : `${p.boss.codeName}${enragedNow ? ' · ENRAGED' : ''}`,
        bossCx,
        bossCy + bossR + 18,
      );

      if (!defeated && (!log || (log.turn < p.boss.maxTurns && log.endBossHp > 0))) {
        const nextTurnNum = log ? log.turn + 1 : 1;
        const currBossHpForNext = log ? log.endBossHp : p.boss.maxHp;
        const nextAtk = predictBossNextAttack(p.boss, nextTurnNum, currBossHpForNext, p.mutator);
        const teleText =
          lang === 'zh-Hant'
            ? nextAtk.heavy
              ? `下回合 T${nextTurnNum}：⚡重砲 ${nextAtk.dmg} 傷`
              : `下回合 T${nextTurnNum}：普攻 ${nextAtk.dmg} 傷`
            : nextAtk.heavy
              ? `NEXT T${nextTurnNum}: ⚡ HEAVY ${nextAtk.dmg} DMG`
              : `NEXT T${nextTurnNum}: ${nextAtk.dmg} DMG`;

        ctx.font = '700 10px "JetBrains Mono", monospace';
        const pillW = Math.max(118, ctx.measureText(teleText).width + 16);
        const pillX = clamp(bossCx - pillW / 2, 10, w - pillW - 10);
        const pillY = bossCy + bossR + 24;
        ctx.fillStyle = nextAtk.heavy ? 'rgba(255, 149, 0, 0.18)' : 'rgba(15, 23, 42, 0.85)';
        ctx.strokeStyle = nextAtk.heavy ? '#FF9500' : 'rgba(148, 179, 204, 0.38)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, 19, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = nextAtk.heavy ? '#fde68a' : '#cbd5e1';
        ctx.fillText(teleText, pillX + pillW / 2, pillY + 13);
      }
      ctx.restore();

      // Phase A Projectiles / Beams
      if (log) {
        if (log.move === 'STRIKE' && animP >= 0.05 && animP <= 0.3) {
          const frac = clamp((animP - 0.05) / 0.17, 0, 1);
          const px = lerp(byte.emitterX, bossHitX, frac);
          const py = lerp(byte.emitterY, bossCy, frac);
          ctx.save();
          ctx.strokeStyle = '#00F0FF';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(lerp(byte.emitterX, bossHitX, Math.max(0, frac - 0.35)), lerp(byte.emitterY, bossCy, Math.max(0, frac - 0.35)));
          ctx.lineTo(px, py);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (log.move === 'OVERDRIVE' && log.playerDmg >= 20) {
          if (animP < 0.17) {
            // Charge-in sphere & contracting rings
            const cf = animP / 0.17;
            ctx.save();
            ctx.strokeStyle = '#B8FF3C';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(byte.emitterX, byte.emitterY, 26 * (1 - cf * 0.7), 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(byte.emitterX, byte.emitterY, 4 + cf * 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else if (animP <= 0.45) {
            const fade = animP > 0.34 ? (0.45 - animP) / 0.11 : 1;
            ctx.save();
            ctx.globalAlpha = clamp(fade, 0, 1);
            // Outer beam glow
            ctx.strokeStyle = 'rgba(184, 255, 60, 0.35)';
            ctx.lineWidth = 18;
            ctx.beginPath();
            ctx.moveTo(byte.emitterX, byte.emitterY);
            ctx.lineTo(bossHitX, bossCy);
            ctx.stroke();
            // Core lime beam
            ctx.strokeStyle = '#B8FF3C';
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.moveTo(byte.emitterX, byte.emitterY);
            ctx.lineTo(bossHitX, bossCy);
            ctx.stroke();
            // Inner white laser
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(byte.emitterX, byte.emitterY);
            ctx.lineTo(bossHitX, bossCy);
            ctx.stroke();
            // Helix rings along the beam
            for (let k = 0; k < 3; k++) {
              const tf = ((animP * 4 + k * 0.33) % 1);
              const rx = lerp(byte.emitterX, bossHitX, tf);
              const ry = lerp(byte.emitterY, bossCy, tf);
              ctx.strokeStyle = '#ecfccb';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.ellipse(rx, ry, 5, 13, 0, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          }
        } else if (log.move === 'SHIELD' && log.validMove && log.energyDelta < 0 && animP >= 0.14 && animP <= 0.32) {
          const frac = clamp((animP - 0.14) / 0.12, 0, 1);
          const px = lerp(shieldFrontX, bossHitX, frac);
          const py = lerp(by, bossCy, frac);
          ctx.save();
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(lerp(shieldFrontX, bossHitX, Math.max(0, frac - 0.3)), lerp(by, bossCy, Math.max(0, frac - 0.3)));
          ctx.lineTo(px, py);
          ctx.stroke();
          ctx.restore();
        }

        // Phase B Boss Projectiles / Heavy Obliteration Beam
        if (log.endBossHp > 0 && log.bossDmg > 0) {
          const targetX = hasValidShield ? shieldFrontX + 4 : bx + byteH * 0.16;
          if (!log.heavyIncoming && animP >= 0.6 && animP <= 0.8) {
            const frac = clamp((animP - 0.6) / 0.18, 0, 1);
            for (const dy of [-10, 10]) {
              const px = lerp(bossMetrics.muzzleX, targetX, frac);
              const py = lerp(bossMetrics.muzzleY + dy, by + dy * 0.5, frac);
              ctx.save();
              ctx.strokeStyle = '#FF2A5F';
              ctx.lineWidth = 3.2;
              ctx.beginPath();
              ctx.moveTo(lerp(bossMetrics.muzzleX, targetX, Math.max(0, frac - 0.3)), lerp(bossMetrics.muzzleY + dy, by + dy * 0.5, Math.max(0, frac - 0.3)));
              ctx.lineTo(px, py);
              ctx.stroke();
              ctx.fillStyle = '#fecdd3';
              ctx.beginPath();
              ctx.arc(px, py, 3.8, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          } else if (log.heavyIncoming) {
            if (animP >= 0.48 && animP < 0.64) {
              // Lock-on reticle over BYTE
              const lf = (animP - 0.48) / 0.16;
              const retR = lerp(48, 26, lf);
              ctx.save();
              ctx.strokeStyle = lf > 0.5 ? '#FF2A5F' : '#FF9500';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(bx, by, retR, tNow * 4, tNow * 4 + Math.PI * 1.5);
              ctx.stroke();
              for (const [sx, sy] of [
                [-1, -1],
                [1, -1],
                [-1, 1],
                [1, 1],
              ]) {
                ctx.beginPath();
                ctx.moveTo(bx + sx * (retR + 6), by + sy * (retR - 4));
                ctx.lineTo(bx + sx * (retR + 6), by + sy * (retR + 6));
                ctx.lineTo(bx + sx * (retR - 4), by + sy * (retR + 6));
                ctx.stroke();
              }
              ctx.restore();
            } else if (animP >= 0.64 && animP <= 0.9) {
              const fade = animP > 0.8 ? (0.9 - animP) / 0.1 : 1;
              ctx.save();
              ctx.globalAlpha = clamp(fade, 0, 1);
              ctx.strokeStyle = 'rgba(255, 149, 0, 0.38)';
              ctx.lineWidth = 22;
              ctx.beginPath();
              ctx.moveTo(bossMetrics.muzzleX, bossCy);
              ctx.lineTo(targetX, by);
              ctx.stroke();

              ctx.strokeStyle = '#FF2A5F';
              ctx.lineWidth = 9;
              ctx.beginPath();
              ctx.moveTo(bossMetrics.muzzleX, bossCy);
              ctx.lineTo(targetX, by);
              ctx.stroke();

              ctx.strokeStyle = '#fde68a';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(bossMetrics.muzzleX, bossCy);
              ctx.lineTo(targetX, by);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }

      // Draw Particles & Rings
      for (const pt of a.particles) {
        const lifeFrac = pt.life / pt.maxLife;
        ctx.save();
        ctx.globalAlpha = clamp(1 - lifeFrac, 0, 1);
        if (pt.kind === 'ring') {
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 2.4 * (1 - lifeFrac * 0.6);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (0.2 + lifeFrac * 0.8), 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (1 - lifeFrac * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw Floating Popups
      for (const pp of a.popups) {
        const lifeFrac = pp.life / pp.maxLife;
        ctx.save();
        ctx.globalAlpha = clamp(lifeFrac > 0.72 ? (1 - lifeFrac) / 0.28 : 1, 0, 1);
        ctx.fillStyle = pp.color;
        ctx.font = `800 ${Math.round(13 * pp.scale)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(4, 9, 20, 0.9)';
        ctx.lineWidth = 3;
        ctx.strokeText(pp.text, pp.x, pp.y);
        ctx.fillText(pp.text, pp.x, pp.y);
        ctx.restore();
      }

      // Top HUD Bars with Damage Ghost Trails + Threshold Ticks
      const pad = 14;
      const barW = Math.min(184, w * 0.35);
      const dispHp = Math.round(clamp(a.displayHp, 0, CAPSTONE_PLAYER_MAX_HP));
      const dispEn = Math.round(clamp(a.displayEn, 0, CAPSTONE_PLAYER_MAX_ENERGY));
      const dispBossHp = Math.round(clamp(a.displayBossHp, 0, p.boss.maxHp));

      // Player HP
      ctx.textAlign = 'left';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#cffafe';
      ctx.fillText(`HP ${dispHp}/${CAPSTONE_PLAYER_MAX_HP}`, pad, 21);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(pad, 26, barW, 8);
      ctx.fillStyle = 'rgba(255, 42, 95, 0.45)';
      ctx.fillRect(pad, 26, barW * (clamp(a.ghostHp, 0, CAPSTONE_PLAYER_MAX_HP) / CAPSTONE_PLAYER_MAX_HP), 8);
      ctx.fillStyle = dispHp > 35 ? accentHex : '#FF2A5F';
      ctx.fillRect(pad, 26, barW * (a.displayHp / CAPSTONE_PLAYER_MAX_HP), 8);

      // Player Energy + 15/40 Ticks
      ctx.fillStyle = '#fde68a';
      ctx.fillText(`EN ${dispEn}/${CAPSTONE_PLAYER_MAX_ENERGY}`, pad, 48);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(pad, 53, barW, 6);
      ctx.fillStyle = '#FF9500';
      ctx.fillRect(pad, 53, barW * (a.displayEn / CAPSTONE_PLAYER_MAX_ENERGY), 6);
      // 15 EN (SHIELD) & 40 EN (OD) markers
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.fillRect(pad + barW * 0.15, 51, 1.5, 10);
      ctx.fillRect(pad + barW * 0.4, 51, 1.5, 10);

      // Boss HP + Enrage Threshold Tick
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fecdd3';
      ctx.fillText(`${t(p.boss.name, p.lang)} ${dispBossHp}/${p.boss.maxHp}`, w - pad, 21);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(w - pad - barW, 26, barW, 8);
      const ghostBossRatio = clamp(a.ghostBossHp, 0, p.boss.maxHp) / p.boss.maxHp;
      ctx.fillStyle = 'rgba(255, 149, 0, 0.45)';
      ctx.fillRect(w - pad - barW + barW * (1 - ghostBossRatio), 26, barW * ghostBossRatio, 8);
      const bossRatio = clamp(a.displayBossHp, 0, p.boss.maxHp) / p.boss.maxHp;
      ctx.fillStyle = enragedNow ? '#FF2A5F' : '#f43f5e';
      ctx.fillRect(w - pad - barW + barW * (1 - bossRatio), 26, barW * bossRatio, 8);
      if (p.boss.enrageHp) {
        const enrageX = w - pad - barW + barW * (1 - p.boss.enrageHp / p.boss.maxHp);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(enrageX, 24, 2, 12);
      }

      // Top-center Live Phase Banner
      if (!compact) {
        ctx.textAlign = 'center';
        ctx.font = '700 10.5px "JetBrains Mono", monospace';
        let phaseLabel = `READY · ${p.boss.maxTurns} TURNS MAX`;
        let phaseColor = '#94b3cc';
        if (log) {
          if (log.endBossHp <= 0 && animP >= 0.45) {
            phaseLabel = lang === 'zh-Hant' ? `TURN ${log.turn} · 目標擊破！` : `TURN ${log.turn} · TARGET ELIMINATED!`;
            phaseColor = '#B8FF3C';
          } else if (animP < 0.48) {
            phaseLabel = `TURN ${log.turn}/${p.boss.maxTurns} · ${log.move}`;
            phaseColor = '#00F0FF';
          } else if (log.heavyIncoming) {
            phaseLabel = lang === 'zh-Hant' ? `TURN ${log.turn} · ⚠ BOSS 重砲發動！` : `TURN ${log.turn} · ⚠ HEAVY BEAM!`;
            phaseColor = '#FF9500';
          } else {
            phaseLabel = lang === 'zh-Hant' ? `TURN ${log.turn} · BOSS 反擊` : `TURN ${log.turn} · BOSS COUNTER`;
            phaseColor = '#fda4af';
          }
        }
        ctx.fillStyle = phaseColor;
        ctx.fillText(phaseLabel, w / 2, 21);

        if (p.mutator !== 'none') {
          const mutSpec = CAPSTONE_MUTATORS.find((m) => m.id === p.mutator);
          if (mutSpec) {
            const mutLabel = `MUTATOR: ${t(mutSpec.badge, p.lang)}`;
            ctx.font = '700 9.5px "JetBrains Mono", monospace';
            const mw = Math.max(106, ctx.measureText(mutLabel).width + 16);
            ctx.fillStyle = 'rgba(255, 149, 0, 0.16)';
            ctx.strokeStyle = 'rgba(255, 149, 0, 0.52)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(w / 2 - mw / 2, 28, mw, 18, 999);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#fde68a';
            ctx.fillText(mutLabel, w / 2, 40);
          }
        }
      }

      // Subtle Victory / Defeat Pill after turn animation settles
      if (log && animP >= 0.94 && (p.won || log.endHp <= 0 || log.endBossHp <= 0 || log.turn >= p.boss.maxTurns)) {
        const isWin = p.won || log.endBossHp <= 0;
        const badgeText = isWin
          ? lang === 'zh-Hant'
            ? `VICTORY · ${log.turn} 回合擊破`
            : `VICTORY · ${log.turn}T`
          : log.endHp > 0
            ? lang === 'zh-Hant'
              ? 'TIME UP · 回合耗盡'
              : 'TIME UP'
            : lang === 'zh-Hant'
              ? 'DEFEATED · 機甲墜毀'
              : 'DEFEATED';
        ctx.save();
        ctx.font = '800 12px "JetBrains Mono", monospace';
        const bw = Math.max(150, ctx.measureText(badgeText).width + 26);
        const bxPos = w / 2 - bw / 2;
        const byPos = h - 38;
        ctx.fillStyle = isWin ? 'rgba(20, 42, 16, 0.92)' : 'rgba(42, 12, 22, 0.92)';
        ctx.strokeStyle = isWin ? '#B8FF3C' : '#FF2A5F';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(bxPos, byPos, bw, 26, 999);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isWin ? '#d9f99d' : '#fecdd3';
        ctx.textAlign = 'center';
        ctx.fillText(badgeText, w / 2, byPos + 17);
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
