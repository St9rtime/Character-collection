import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Plus, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Portal } from './Portal';
import { LiquidProgressTube, LiquidWaveEdge } from './LiquidEffects';
import { SPRING_GLASS } from '../lib/motionPresets';
import { playPop, playSheetClose, playSheetOpen, playSuccess, playTick } from '../lib/sound';
import type { Character } from '../types';

const HEIGHT_MESSAGES = [
  'Mengukur sampai ujung rambut…',
  'Menyelaraskan garis lantai…',
  'Menghitung selisih sentimeter…',
  'Menyiapkan penggaris kaca…',
  'Memastikan posisi sepatu…',
];

const STAT_MESSAGES = [
  'Menimbang kekuatan…',
  'Mengalibrasi grafik radar…',
  'Menghitung skor total…',
  'Membandingkan kecepatan…',
  'Menyiapkan arena duel…',
];

const MAX_AMBIENT_BUBBLES = 18;
const MAX_PARTICLES = 120;
const BASE_LOAD_MS = 1550;
const WAITING_CAP_FRAC = 0.88;
const EXIT_MS = 380;
const ROULETTE_INTERVAL_SEC = 0.6;
const MORPH_DURATION_SEC = 0.34;
const HOLD_PICKER_MS = 360;
const TAP_MOVE_LIMIT_PX = 10;

interface AmbientBubble {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  wobblePhase: number;
  hue: string;
}

interface WaterParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  color: string;
}

interface RippleRing {
  active: boolean;
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface GuideDroplet {
  active: boolean;
  targetSlot: 0 | 1;
  startX: number;
  startY: number;
  x: number;
  y: number;
  t: number;
  duration: number;
  size: number;
}

interface LiquidHintState {
  text: string;
  prevText: string;
  morphT: number;
  enterT: number;
  meltT: number;
  melting: boolean;
  hidden: boolean;
  bounce: number;
  dropletTimer: number;
  nextDropSlot: 0 | 1;
  idleTimer: number;
}

interface CharFaceSnapshot {
  id: string;
  name: string;
  color: string;
  img: HTMLImageElement | null;
  isAvatar: boolean;
}

interface CharBubbleState {
  selected: boolean;
  emptyAdd: boolean;
  id: string | null;
  name: string;
  color: string;
  img: HTMLImageElement | null;
  isAvatar: boolean;
  prev: CharFaceSnapshot | null;
  morphT: number; // 0..1 cross-fade morph progress
  rouletteTimer: number;
  glowPulse: number; // 0..1 bright ring flash when locked in
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  baseX: number;
  baseY: number;
  scale: number;
  draggingBy: number | null;
  dragOffX: number;
  dragOffY: number;
  downX: number;
  downY: number;
  grabStartedAt: number;
  movedFar: boolean;
  squash: number;
}

interface DuckState {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  vAngle: number;
  draggingBy: number | null;
  dragOffX: number;
  dragOffY: number;
  lastX: number;
  lastY: number;
  lastT: number;
  quackPulse: number;
}

interface FusionState {
  active: boolean;
  timer: number;
  x: number;
  y: number;
  r: number;
  colorA: string;
  colorB: string;
  mashName: string;
  blinkTimer: number;
}

interface VortexState {
  active: boolean;
  timer: number;
  cx: number;
  cy: number;
  angle: number;
  strength: number;
}

interface WhaleState {
  active: boolean;
  x: number;
  y: number;
  speed: number;
  dir: 1 | -1;
  phase: number;
  scale: number;
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function makeMashName(a: string, b: string): string {
  const cleanA = (a || '').trim().split(/\s+/)[0] || '';
  const cleanB = (b || '').trim().split(/\s+/)[0] || '';
  if (!cleanA && !cleanB) return 'Misteri-X!';
  if (!cleanA) return `${cleanB.slice(0, 4)}Bot!`;
  if (!cleanB) return `${cleanA.slice(0, 4)}X!`;
  const left = cleanA.slice(0, Math.max(2, Math.ceil(cleanA.length * 0.55)));
  const right = cleanB.slice(Math.floor(cleanB.length * 0.45));
  return `${left}${right.toLowerCase()}!`;
}

function detectCircleGesture(points: { x: number; y: number }[]): { cx: number; cy: number; r: number } | null {
  if (points.length < 14) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    sumX += p.x;
    sumY += p.y;
  }
  const bw = maxX - minX;
  const bh = maxY - minY;
  if (bw < 58 || bh < 58) return null;
  const aspect = Math.min(bw, bh) / Math.max(bw, bh);
  if (aspect < 0.45) return null;

  const cx = sumX / points.length;
  const cy = sumY / points.length;
  let meanR = 0;
  for (let i = 0; i < points.length; i++) {
    meanR += Math.hypot(points[i].x - cx, points[i].y - cy);
  }
  meanR /= points.length;
  if (meanR < 26) return null;

  let variance = 0;
  for (let i = 0; i < points.length; i++) {
    const d = Math.hypot(points[i].x - cx, points[i].y - cy) - meanR;
    variance += d * d;
  }
  const stdDev = Math.sqrt(variance / points.length);
  if (stdDev / meanR > 0.44) return null;

  let totalAngle = 0;
  for (let i = 1; i < points.length; i++) {
    const a1 = Math.atan2(points[i - 1].y - cy, points[i - 1].x - cx);
    const a2 = Math.atan2(points[i].y - cy, points[i].x - cx);
    let da = a2 - a1;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    totalAngle += da;
  }
  if (Math.abs(totalAngle) < Math.PI * 1.55) return null;
  return { cx, cy, r: meanR };
}

function drawFaceOrInitials(
  ctx: CanvasRenderingContext2D,
  innerR: number,
  name: string,
  accent: string,
  img: HTMLImageElement | null,
  isAvatar: boolean,
  alpha: number,
  scaleBoost = 1
) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.scale(scaleBoost, scaleBoost);

  if (img && img.complete && img.naturalWidth > 0) {
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    let sx = 0;
    let sy = 0;
    let side = 0;
    if (isAvatar) {
      // Face-centered crop for avatar photos with slight upper bias on tall portraits
      side = Math.min(iw, ih);
      sx = (iw - side) * 0.5;
      sy = ih > iw ? (ih - side) * 0.16 : (ih - side) * 0.5;
    } else {
      // Strong upper-head crop when falling back to full-body art
      side = Math.min(iw, ih * 0.44);
      sx = (iw - side) * 0.5;
      sy = Math.max(0, Math.min(ih - side, ih * 0.04));
    }
    ctx.drawImage(img, sx, sy, side, side, -innerR, -innerR, innerR * 2, innerR * 2);
  } else {
    // Liquid gradient initials badge when character has no photo
    const bg = ctx.createLinearGradient(-innerR, -innerR, innerR, innerR);
    bg.addColorStop(0, accent || '#0047FF');
    bg.addColorStop(1, '#0F172A');
    ctx.fillStyle = bg;
    ctx.fillRect(-innerR, -innerR, innerR * 2, innerR * 2);

    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.font = `800 ${Math.round(innerR * 0.72)}px "Bricolage Grotesque", "Manrope", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getInitials(name), 0, 2);
  }

  ctx.restore();
}

function drawRoundedGlassBubble(
  ctx: CanvasRenderingContext2D,
  cb: CharBubbleState,
  isDark: boolean,
  wobbleAngle: number,
  tSec: number
) {
  const r = cb.r * cb.scale;
  if (r <= 1) return;

  ctx.save();
  ctx.translate(cb.x, cb.y);
  ctx.rotate(wobbleAngle);

  const isMorphing = !cb.selected && !cb.emptyAdd && cb.morphT < 1 && cb.prev !== null;
  const morphEase = isMorphing ? 1 - Math.pow(1 - cb.morphT, 3) : 1;
  const morphWobble = isMorphing ? Math.sin(cb.morphT * Math.PI) * 0.1 : 0;

  const sx = 1 + cb.squash * 0.16 + morphWobble;
  const sy = 1 - cb.squash * 0.14 - morphWobble * 0.85;
  const invitePulse =
    !cb.selected && !cb.emptyAdd
      ? 1 + Math.pow(Math.max(0, Math.sin(tSec * 3.1 + (cb.baseX < 200 ? 0 : 1.35))), 2) * 0.075
      : 1;
  ctx.scale(sx * invitePulse, sy * (1 + (invitePulse - 1) * 0.65));

  // Soft outer drop shadow / water refraction halo
  ctx.beginPath();
  ctx.arc(0, 6, r * 1.03, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? 'rgba(0,0,0,0.34)' : 'rgba(0,71,255,0.16)';
  ctx.fill();

  // Selected luminous glowing aura (distinct visual cue with zero extra text)
  if (cb.selected) {
    const breath = 0.5 + 0.5 * Math.sin(tSec * 3.2);
    const haloR = r * (1.28 + breath * 0.08 + cb.glowPulse * 0.22);
    const glow = ctx.createRadialGradient(0, 0, r * 0.72, 0, 0, haloR);
    glow.addColorStop(0, 'rgba(255,255,255,0.82)');
    glow.addColorStop(0.45, `${cb.color}77`);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, Math.PI * 2);
    ctx.fillStyle = glow;
    ctx.fill();
  }

  // Outer glass sphere tint
  const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
  grad.addColorStop(0, cb.selected ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.48)');
  grad.addColorStop(0.55, cb.emptyAdd ? 'rgba(255,255,255,0.22)' : `${cb.color}${cb.selected ? '55' : '2A'}`);
  grad.addColorStop(1, cb.emptyAdd ? 'rgba(255,255,255,0.36)' : `${cb.color}${cb.selected ? '99' : '50'}`);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Inner clipped face avatar / initials / "+" icon
  const innerR = r * 0.86;
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, innerR, 0, Math.PI * 2);
  ctx.clip();

  if (cb.emptyAdd) {
    ctx.fillStyle = isDark ? 'rgba(15,23,42,0.5)' : 'rgba(255,255,255,0.32)';
    ctx.fillRect(-innerR, -innerR, innerR * 2, innerR * 2);

    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = Math.max(3.5, r * 0.085);
    ctx.lineCap = 'round';
    const arm = r * 0.28;
    ctx.beginPath();
    ctx.moveTo(-arm, 0);
    ctx.lineTo(arm, 0);
    ctx.moveTo(0, -arm);
    ctx.lineTo(0, arm);
    ctx.stroke();
  } else {
    ctx.fillStyle = isDark ? 'rgba(20,25,38,0.68)' : 'rgba(235,243,255,0.55)';
    ctx.fillRect(-innerR, -innerR, innerR * 2, innerR * 2);

    const baseAlpha = cb.selected ? 1 : 0.56;
    if (isMorphing && cb.prev) {
      drawFaceOrInitials(
        ctx,
        innerR,
        cb.prev.name,
        cb.prev.color,
        cb.prev.img,
        cb.prev.isAvatar,
        baseAlpha * (1 - morphEase),
        1 + morphEase * 0.12
      );
      drawFaceOrInitials(
        ctx,
        innerR,
        cb.name,
        cb.color,
        cb.img,
        cb.isAvatar,
        baseAlpha * morphEase,
        0.88 + morphEase * 0.12
      );
    } else {
      drawFaceOrInitials(
        ctx,
        innerR,
        cb.name,
        cb.color,
        cb.img,
        cb.isAvatar,
        baseAlpha,
        1
      );
    }

    // Subtle frosted veil while still spinning (makes selected state unmistakably clear without text)
    if (!cb.selected) {
      ctx.fillStyle = isDark ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.18)';
      ctx.fillRect(-innerR, -innerR, innerR * 2, innerR * 2);
    }
  }
  ctx.restore();

  // Glass specular highlight arc (top-left)
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, -r * 0.38, r * 0.28, r * 0.13, -0.68, 0, Math.PI * 2);
  ctx.fillStyle = cb.selected ? 'rgba(255,255,255,0.78)' : 'rgba(255,255,255,0.52)';
  ctx.fill();

  // Small crisp secondary highlight dot
  ctx.beginPath();
  ctx.arc(r * 0.36, r * 0.36, r * 0.08, 0, Math.PI * 2);
  ctx.fillStyle = cb.selected ? 'rgba(255,255,255,0.62)' : 'rgba(255,255,255,0.38)';
  ctx.fill();

  // Refractive rim border (bright & glowing when selected, softer dashed tint while randomizing)
  if (cb.selected) {
    ctx.save();
    ctx.shadowColor = '#FFFFFF';
    ctx.shadowBlur = 12 + cb.glowPulse * 14;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.96)';
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(0, 0, r - 3, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = `${cb.color}CC`;
    ctx.stroke();
  } else {
    ctx.save();
    if (!cb.emptyAdd) {
      ctx.setLineDash([7, 6]);
      ctx.lineDashOffset = -tSec * 14;
    }
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.58)';
    ctx.stroke();
    ctx.restore();
  }

  // Name pill ONLY when character is confirmed/selected (zero "Pilih lawan" / "Belum dipilih" text)
  if (cb.selected && cb.id && cb.name) {
    ctx.font = `800 12px "Manrope", system-ui, sans-serif`;
    const clipped = cb.name.length > 14 ? `${cb.name.slice(0, 13)}…` : cb.name;
    const tw = Math.min(r * 2.25, ctx.measureText(clipped).width + 20);
    const py = r + 15;
    ctx.fillStyle = isDark ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.roundRect(-tw / 2, py - 11, tw, 22, 11);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = isDark ? '#FFFFFF' : '#0F172A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clipped, 0, py);
  }

  ctx.restore();
}

function drawRubberDuck(ctx: CanvasRenderingContext2D, duck: DuckState) {
  ctx.save();
  ctx.translate(duck.x, duck.y);
  ctx.rotate(duck.angle);
  const s = duck.r / 32;
  ctx.scale(s * (1 + duck.quackPulse * 0.14), s * (1 - duck.quackPulse * 0.1));

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 26, 26, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Body
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.ellipse(0, 8, 28, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#EAB308';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Tail flick
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.moveTo(-22, 2);
  ctx.quadraticCurveTo(-34, -8, -28, -14);
  ctx.quadraticCurveTo(-20, -4, -14, -2);
  ctx.closePath();
  ctx.fill();

  // Head
  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.arc(12, -14, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#EAB308';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Cute glossy highlight on head
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.beginPath();
  ctx.ellipse(7, -22, 6, 3.2, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // Orange beak
  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.ellipse(27, -12, 8.5, 5, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FB923C';
  ctx.beginPath();
  ctx.ellipse(27, -13.5, 5.5, 2.2, 0.08, 0, Math.PI * 2);
  ctx.fill();

  // Eye
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(16, -16, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(17.2, -17.3, 1.2, 0, Math.PI * 2);
  ctx.fill();

  // Wing
  ctx.fillStyle = '#EAB308';
  ctx.beginPath();
  ctx.ellipse(-4, 10, 12, 7.5, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.ellipse(-5, 8, 8, 4.2, -0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawWhale(ctx: CanvasRenderingContext2D, whale: WhaleState, isDark: boolean) {
  ctx.save();
  ctx.translate(whale.x, whale.y);
  ctx.scale(whale.dir * whale.scale, whale.scale);

  const tailSwing = Math.sin(whale.phase * 1.9) * 14;
  ctx.fillStyle = isDark ? 'rgba(96,165,250,0.22)' : 'rgba(15,52,140,0.22)';

  ctx.beginPath();
  ctx.moveTo(120, 0);
  ctx.bezierCurveTo(120, -48, 30, -68, -60, -28);
  ctx.bezierCurveTo(-115, -4, -150, -6, -178, -2 + tailSwing * 0.45);
  ctx.quadraticCurveTo(-208, -42 + tailSwing, -226, -34 + tailSwing);
  ctx.quadraticCurveTo(-202, -4 + tailSwing, -186, 4 + tailSwing * 0.45);
  ctx.quadraticCurveTo(-202, 16 + tailSwing, -224, 42 + tailSwing);
  ctx.quadraticCurveTo(-194, 42 + tailSwing, -172, 14 + tailSwing * 0.35);
  ctx.bezierCurveTo(-110, 26, -20, 48, 52, 42);
  ctx.bezierCurveTo(96, 38, 120, 24, 120, 0);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(22, 24);
  ctx.quadraticCurveTo(-4, 62, -34, 58);
  ctx.quadraticCurveTo(-10, 38, -2, 20);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = isDark ? 'rgba(191,219,254,0.34)' : 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(112, -12);
  ctx.bezierCurveTo(75, -52, 10, -56, -54, -24);
  ctx.stroke();

  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.arc(86, 6, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawFusionBubble(
  ctx: CanvasRenderingContext2D,
  fusion: FusionState,
  t: number
) {
  ctx.save();
  ctx.translate(fusion.x, fusion.y);
  const pulse = 1 + Math.sin(t * 10) * 0.045;
  ctx.scale(pulse, 1 / pulse);

  const halo = ctx.createRadialGradient(0, 0, fusion.r * 0.4, 0, 0, fusion.r * 1.45);
  halo.addColorStop(0, 'rgba(255,255,255,0.9)');
  halo.addColorStop(0.55, `${fusion.colorA}66`);
  halo.addColorStop(1, 'rgba(236,72,153,0)');
  ctx.beginPath();
  ctx.arc(0, 0, fusion.r * 1.45, 0, Math.PI * 2);
  ctx.fillStyle = halo;
  ctx.fill();

  const body = ctx.createLinearGradient(-fusion.r, -fusion.r, fusion.r, fusion.r);
  body.addColorStop(0, fusion.colorA);
  body.addColorStop(1, fusion.colorB);
  ctx.beginPath();
  ctx.arc(0, 0, fusion.r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.stroke();

  ctx.strokeStyle = '#4ADE80';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -fusion.r + 4);
  ctx.quadraticCurveTo(4, -fusion.r - 18, 12, -fusion.r - 20);
  ctx.stroke();
  ctx.fillStyle = '#4ADE80';
  ctx.beginPath();
  ctx.ellipse(16, -fusion.r - 20, 8, 4.5, -0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(244,114,182,0.72)';
  ctx.beginPath();
  ctx.ellipse(-fusion.r * 0.44, 12, 12, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(fusion.r * 0.44, 12, 12, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  const blink = Math.sin(t * 2.8) > 0.94;
  [-22, 22].forEach((ex, i) => {
    if (blink) {
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ex - 9, -6);
      ctx.lineTo(ex + 9, -6);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex, -8, 13 + (i === 0 ? 1 : -1), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex + Math.sin(t * 4) * 3, -8 + Math.cos(t * 3) * 2, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 2, -11, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 8, 14, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.ellipse(-fusion.r * 0.36, -fusion.r * 0.36, fusion.r * 0.25, fusion.r * 0.11, -0.68, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawWaterStreamBridge(
  ctx: CanvasRenderingContext2D,
  b0: CharBubbleState,
  b1: CharBubbleState,
  bridgeT: number,
  tSec: number
) {
  if (bridgeT <= 0.01) return;
  const ease = 1 - Math.pow(1 - Math.min(1, bridgeT), 3);
  const dx = b1.x - b0.x;
  const dy = b1.y - b0.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 10) return;

  const nx = dx / dist;
  const ny = dy / dist;
  const px = -ny;
  const py = nx;

  const x0 = b0.x + nx * (b0.r * 0.72);
  const y0 = b0.y + ny * (b0.r * 0.72);
  const targetX1 = b1.x - nx * (b1.r * 0.72);
  const targetY1 = b1.y - ny * (b1.r * 0.72);
  const x1 = x0 + (targetX1 - x0) * ease;
  const y1 = y0 + (targetY1 - y0) * ease;
  const mx = (x0 + x1) * 0.5 + px * Math.sin(tSec * 5.2) * 5;
  const my = (y0 + y1) * 0.5 + py * Math.sin(tSec * 5.2) * 5;

  const endHalf = 22 * Math.min(1, ease * 1.1);
  const midHalf = (11 + Math.sin(tSec * 6.5) * 2.5) * ease;

  ctx.save();
  // Soft outer glow stream
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, `${b0.color}CC`);
  grad.addColorStop(0.5, 'rgba(186,230,253,0.92)');
  grad.addColorStop(1, `${b1.color}CC`);

  ctx.beginPath();
  ctx.moveTo(x0 + px * endHalf, y0 + py * endHalf);
  ctx.quadraticCurveTo(mx + px * midHalf, my + py * midHalf, x1 + px * endHalf * 0.9, y1 + py * endHalf * 0.9);
  ctx.lineTo(x1 - px * endHalf * 0.9, y1 - py * endHalf * 0.9);
  ctx.quadraticCurveTo(mx - px * midHalf, my - py * midHalf, x0 - px * endHalf, y0 - py * endHalf);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.78)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner shimmering liquid highlight line
  ctx.beginPath();
  ctx.moveTo(x0 + px * 3, y0 + py * 3);
  ctx.quadraticCurveTo(mx + px * 2, my + py * 2, x1 + px * 3, y1 + py * 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.72)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Tiny drifting water beads inside stream
  for (let k = 0; k < 4; k++) {
    const u = ((tSec * 0.95 + k * 0.25) % 1) * ease;
    const inv = 1 - u;
    const bx = inv * inv * x0 + 2 * inv * u * mx + u * u * x1;
    const by = inv * inv * y0 + 2 * inv * u * my + u * u * y1;
    ctx.beginPath();
    ctx.arc(bx, by, 3.2 - (k % 2) * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fill();
  }
  ctx.restore();
}

function drawGuideDroplet(ctx: CanvasRenderingContext2D, d: GuideDroplet) {
  if (!d.active) return;
  const s = d.size;
  const alpha = d.t < 0.15 ? d.t / 0.15 : d.t > 0.88 ? (1 - d.t) / 0.12 : 1;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(d.x, d.y);
  // Subtle tilt toward horizontal travel direction
  const tilt = Math.max(-0.35, Math.min(0.35, ((d.x - d.startX) / 140) * -0.45));
  ctx.rotate(tilt);

  // Glossy teardrop pointing downward
  const grad = ctx.createRadialGradient(-s * 0.25, s * 0.18, s * 0.1, 0, 0, s * 1.4);
  grad.addColorStop(0, 'rgba(255,255,255,0.96)');
  grad.addColorStop(0.55, 'rgba(186,230,253,0.92)');
  grad.addColorStop(1, 'rgba(56,189,248,0.85)');

  ctx.beginPath();
  ctx.moveTo(0, -s * 1.45);
  ctx.bezierCurveTo(s * 0.45, -s * 0.55, s * 0.92, s * 0.15, s * 0.72, s * 0.68);
  ctx.arc(0, s * 0.62, s * 0.72, 0.08, Math.PI - 0.08, false);
  ctx.bezierCurveTo(-s * 0.92, s * 0.15, -s * 0.45, -s * 0.55, 0, -s * 1.45);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Crisp highlight dot
  ctx.beginPath();
  ctx.ellipse(-s * 0.24, s * 0.42, s * 0.18, s * 0.3, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();
  ctx.restore();
}

function drawLiquidHintText(
  ctx: CanvasRenderingContext2D,
  text: string,
  y: number,
  color: string,
  tSec: number,
  alpha: number,
  scaleFactor = 1
) {
  if (!text || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.scale(scaleFactor, scaleFactor);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalW = widths.reduce((a, b) => a + b, 0);
  let cursorX = -totalW / 2;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const cw = widths[i];
    const waveY = Math.sin(tSec * 3.8 + i * 0.52) * 1.8;
    ctx.fillText(ch, cursorX + cw * 0.5, y + waveY);
    cursorX += cw;
  }
  ctx.restore();
}

function drawLiquidHint(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  maxWidth: number,
  hint: LiquidHintState,
  isDark: boolean,
  tSec: number
) {
  if (hint.hidden) return;
  const enterEase = 1 - Math.pow(1 - Math.min(1, hint.enterT), 3);
  const meltEase = Math.min(1, hint.meltT);
  const alpha = enterEase * (1 - meltEase);
  if (alpha <= 0.02) return;

  const fontSize = Math.max(14, Math.min(17, Math.round(maxWidth * 0.048)));
  ctx.save();
  ctx.font = `800 ${fontSize}px "Bricolage Grotesque", "Manrope", system-ui, sans-serif`;

  const curTextW = ctx.measureText(hint.text).width;
  const prevTextW = hint.morphT < 1 && hint.prevText ? ctx.measureText(hint.prevText).width : curTextW;
  const morphEase = 1 - Math.pow(1 - Math.min(1, hint.morphT), 3);
  const textW = prevTextW + (curTextW - prevTextW) * morphEase;

  const pillW = Math.min(maxWidth - 28, Math.max(132, textW + 44));
  const pillH = Math.max(46, fontSize + 30);

  const bobY = Math.sin(tSec * 2.5) * 4;
  const meltDropY = meltEase * meltEase * 32;
  const enterOffsetY = (1 - enterEase) * 18;
  const sway = Math.sin(tSec * 1.75) * 0.026;
  const bouncePulse = Math.sin(hint.bounce * Math.PI) * 0.12;
  const morphSquash = hint.morphT < 1 ? Math.sin(hint.morphT * Math.PI) * 0.14 : 0;

  ctx.translate(cx, cy + bobY + meltDropY + enterOffsetY);
  ctx.rotate(sway);
  ctx.scale(
    (0.7 + 0.3 * enterEase) * (1 + bouncePulse + morphSquash - meltEase * 0.18),
    (0.65 + 0.35 * enterEase) * (1 - bouncePulse * 0.65 - morphSquash * 0.72 + meltEase * 0.42)
  );
  ctx.globalAlpha = alpha;

  // Soft outer water glow shadow
  ctx.save();
  ctx.shadowColor = isDark ? 'rgba(56,189,248,0.45)' : 'rgba(0,71,255,0.28)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;

  // Organic liquid droplet capsule shape (wobbly top & bottom meniscus)
  const hw = pillW * 0.5;
  const hh = pillH * 0.5;
  const wobbleTop = Math.sin(tSec * 3.1) * 2.2;
  const wobbleBot = Math.cos(tSec * 2.9) * 2.4 + meltEase * 7;

  ctx.beginPath();
  ctx.moveTo(-hw + hh, -hh);
  ctx.quadraticCurveTo(0, -hh - 4 + wobbleTop, hw - hh, -hh);
  ctx.bezierCurveTo(hw + 4, -hh, hw + 4, hh, hw - hh, hh);
  ctx.quadraticCurveTo(0, hh + 5 + wobbleBot, -hw + hh, hh);
  ctx.bezierCurveTo(-hw - 4, hh, -hw - 4, -hh, -hw + hh, -hh);
  ctx.closePath();

  // High-contrast frosted liquid glass fill for both light & dark mode
  const fillGrad = ctx.createLinearGradient(0, -hh, 0, hh);
  if (isDark) {
    fillGrad.addColorStop(0, 'rgba(18,38,76,0.92)');
    fillGrad.addColorStop(0.5, 'rgba(12,26,56,0.88)');
    fillGrad.addColorStop(1, 'rgba(14,116,144,0.86)');
  } else {
    fillGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
    fillGrad.addColorStop(0.58, 'rgba(232,244,255,0.92)');
    fillGrad.addColorStop(1, 'rgba(186,230,253,0.9)');
  }
  ctx.fillStyle = fillGrad;
  ctx.fill();
  ctx.restore();

  // Crisp refractive border rim
  ctx.beginPath();
  ctx.moveTo(-hw + hh, -hh);
  ctx.quadraticCurveTo(0, -hh - 4 + wobbleTop, hw - hh, -hh);
  ctx.bezierCurveTo(hw + 4, -hh, hw + 4, hh, hw - hh, hh);
  ctx.quadraticCurveTo(0, hh + 5 + wobbleBot, -hw + hh, hh);
  ctx.bezierCurveTo(-hw - 4, hh, -hw - 4, -hh, -hw + hh, -hh);
  ctx.closePath();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = isDark ? 'rgba(125,211,252,0.88)' : 'rgba(255,255,255,0.96)';
  ctx.stroke();

  // Glossy top specular streak
  ctx.beginPath();
  ctx.ellipse(-hw * 0.16, -hh * 0.56, hw * 0.52, hh * 0.19, -0.02, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.88)';
  ctx.fill();

  // Little hanging water meniscus bead at bottom center
  const beadY = hh + 5 + wobbleBot + Math.sin(tSec * 4.2) * 1.4;
  ctx.beginPath();
  ctx.ellipse(0, beadY, 6 + meltEase * 3, 4.2 + meltEase * 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? 'rgba(125,211,252,0.72)' : 'rgba(255,255,255,0.92)';
  ctx.fill();

  // Wavy liquid lettering inside the glass droplet
  const textColor = isDark ? '#FFFFFF' : '#0B256B';
  if (hint.morphT < 1 && hint.prevText) {
    drawLiquidHintText(ctx, hint.prevText, 1, textColor, tSec, 1 - morphEase, 1 + morphEase * 0.1);
    drawLiquidHintText(ctx, hint.text, 1, textColor, tSec, morphEase, 0.88 + morphEase * 0.12);
  } else {
    drawLiquidHintText(ctx, hint.text, 1, textColor, tSec, 1, 1);
  }

  ctx.restore();
}

function getCharFaceSrc(c: Character): { src: string; isAvatar: boolean } | null {
  if (c.avatarUrl) return { src: c.avatarUrl, isAvatar: true };
  if (c.fullBodyUrl) return { src: c.fullBodyUrl, isAvatar: false };
  return null;
}

export const CompareLoadingOverlay: React.FC = () => {
  const {
    compareLoading,
    dismissCompareLoading,
    setComparePickedIds,
    startEditCharacter,
    characters,
    settings,
    unlockCompareEasterEgg,
  } = useApp();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [progress, setProgress] = useState(0);
  const [showContinueBtn, setShowContinueBtn] = useState(false);
  const [bothSelected, setBothSelected] = useState(false);
  const [fusionBanner, setFusionBanner] = useState<string | null>(null);
  const [vortexSpinning, setVortexSpinning] = useState(false);
  const [reducedFadeOut, setReducedFadeOut] = useState(false);
  const [pickerSlot, setPickerSlot] = useState<0 | 1 | null>(null);
  const [slotViews, setSlotViews] = useState<[
    { selected: boolean; char: Character | null; emptyAdd: boolean },
    { selected: boolean; char: Character | null; emptyAdd: boolean },
  ]>([
    { selected: false, char: null, emptyAdd: false },
    { selected: false, char: null, emptyAdd: false },
  ]);

  const reducedMotion = useMemo(() => {
    if (!settings.animationsEnabled || settings.motionIntensity === 'hemat') return true;
    if (typeof window !== 'undefined') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  }, [settings.animationsEnabled, settings.motionIntensity]);

  const isDark =
    settings.themeMode === 'dark' ||
    (settings.themeMode === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const charactersRef = useRef(characters);
  charactersRef.current = characters;
  const compareLoadingRef = useRef(compareLoading);
  compareLoadingRef.current = compareLoading;
  const pickerSlotRef = useRef<0 | 1 | null>(null);
  pickerSlotRef.current = pickerSlot;

  const message = useMemo(() => {
    if (!compareLoading) return '';
    const pool = compareLoading.mode === 'tinggi' ? HEIGHT_MESSAGES : STAT_MESSAGES;
    return pool[Math.floor(Math.random() * pool.length)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compareLoading?.key]);

  // Mutable animation engine refs (zero per-frame React state updates)
  const phaseRef = useRef<'enter' | 'active' | 'exit'>('enter');
  const elapsedRef = useRef(0);
  const exitElapsedRef = useRef(0);
  const activeTouchCountRef = useRef(0);
  const poppedCountRef = useRef(0);
  const easterEggActiveRef = useRef(false);
  const finishRequestedRef = useRef(false);
  const bothSelectedRef = useRef(false);
  const strokeRef = useRef<{ x: number; y: number }[]>([]);
  const pointerModesRef = useRef<Map<number, 'char0' | 'char1' | 'duck' | 'stroke'>>(new Map());
  const applyManualPickRef = useRef<((slotIdx: 0 | 1, char: Character) => void) | null>(null);
  const reducedHoldTimerRef = useRef<number | null>(null);
  const reducedHoldFiredRef = useRef(false);

  const unlockEggRef = useRef(unlockCompareEasterEgg);
  unlockEggRef.current = unlockCompareEasterEgg;
  const dismissRef = useRef(dismissCompareLoading);
  dismissRef.current = dismissCompareLoading;
  const setPickedIdsRef = useRef(setComparePickedIds);
  setPickedIdsRef.current = setComparePickedIds;
  const startAddCharRef = useRef(startEditCharacter);
  startAddCharRef.current = startEditCharacter;

  const loadingKey = compareLoading?.key ?? null;

  const triggerExit = useCallback(() => {
    if (!bothSelectedRef.current) return;
    if (phaseRef.current === 'exit') return;
    playSheetClose();
    if (reducedMotion) {
      setReducedFadeOut(true);
      window.setTimeout(() => dismissRef.current(), 220);
      return;
    }
    phaseRef.current = 'exit';
    exitElapsedRef.current = 0;
    finishRequestedRef.current = true;
  }, [reducedMotion]);
  const triggerExitRef = useRef(triggerExit);
  triggerExitRef.current = triggerExit;

  const openPickerForSlot = useCallback((slot: 0 | 1) => {
    playSheetOpen();
    setPickerSlot(slot);
  }, []);

  const closePicker = useCallback(() => {
    playSheetClose();
    setPickerSlot(null);
  }, []);

  const goAddCharacter = useCallback(() => {
    playPop();
    setPickerSlot(null);
    dismissRef.current();
    startAddCharRef.current(null);
  }, []);

  // Pre-seed slot views whenever a new compare loading session opens
  useEffect(() => {
    if (loadingKey === null) {
      setPickerSlot(null);
      return;
    }
    const loading = compareLoadingRef.current;
    if (!loading) return;
    const all = charactersRef.current;
    const picked0 = loading.charIds[0] ? all.find((c) => c.id === loading.charIds[0]) || null : null;
    const picked1 =
      loading.charIds[1] && loading.charIds[1] !== picked0?.id
        ? all.find((c) => c.id === loading.charIds[1]) || null
        : null;

    const poolFor = (otherId: string | null) =>
      otherId ? all.filter((c) => c.id !== otherId) : [...all];

    let s0Char = picked0;
    let s0Selected = Boolean(picked0);
    let s0EmptyAdd = false;
    if (!s0Selected) {
      const p = poolFor(picked1?.id || null);
      if (p.length === 0) {
        s0EmptyAdd = true;
      } else {
        s0Char = p[Math.floor(Math.random() * p.length)];
      }
    }

    let s1Char = picked1;
    let s1Selected = Boolean(picked1);
    let s1EmptyAdd = false;
    if (!s1Selected) {
      const avoid = s0Selected ? s0Char?.id || null : null;
      let p = poolFor(avoid);
      if (!s0Selected && s0Char && p.length > 1) {
        p = p.filter((c) => c.id !== s0Char!.id);
      }
      if (p.length === 0) {
        s1EmptyAdd = true;
      } else {
        s1Char = p[Math.floor(Math.random() * p.length)];
      }
    }

    bothSelectedRef.current = s0Selected && s1Selected;
    setBothSelected(s0Selected && s1Selected);
    setSlotViews([
      { selected: s0Selected, char: s0Char, emptyAdd: s0EmptyAdd },
      { selected: s1Selected, char: s1Char, emptyAdd: s1EmptyAdd },
    ]);
    setPickerSlot(null);
  }, [loadingKey]);

  // Close picker on Escape key
  useEffect(() => {
    if (pickerSlot === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePicker();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickerSlot, closePicker]);

  // Reduced-motion short path with interactive roulette, tap-to-lock, hold-to-pick, and "+" support
  useEffect(() => {
    if (loadingKey === null || !reducedMotion) return;
    setReducedFadeOut(false);
    setProgress(bothSelectedRef.current ? 25 : 88);

    const interval = window.setInterval(() => {
      if (pickerSlotRef.current !== null || bothSelectedRef.current) return;
      const all = charactersRef.current;
      setSlotViews((prev) => {
        const next: typeof prev = [{ ...prev[0] }, { ...prev[1] }];
        let changed = false;
        for (const i of [0, 1] as const) {
          if (next[i].selected) continue;
          const other = next[i === 0 ? 1 : 0];
          let pool = other.selected && other.char ? all.filter((c) => c.id !== other.char!.id) : [...all];
          if (pool.length === 0) {
            if (!next[i].emptyAdd) {
              next[i] = { selected: false, char: null, emptyAdd: true };
              changed = true;
            }
            continue;
          }
          if (next[i].char && pool.length > 1) {
            pool = pool.filter((c) => c.id !== next[i].char!.id);
          }
          if (!other.selected && other.char && pool.length > 1) {
            const distinct = pool.filter((c) => c.id !== other.char!.id);
            if (distinct.length > 0) pool = distinct;
          }
          const pick = pool[Math.floor(Math.random() * pool.length)];
          next[i] = { selected: false, char: pick, emptyAdd: false };
          changed = true;
        }
        return changed ? next : prev;
      });
    }, Math.round(ROULETTE_INTERVAL_SEC * 1000));

    return () => {
      window.clearInterval(interval);
      if (reducedHoldTimerRef.current !== null) {
        window.clearTimeout(reducedHoldTimerRef.current);
        reducedHoldTimerRef.current = null;
      }
    };
  }, [loadingKey, reducedMotion]);

  // Auto-advance reduced-motion mode ONLY once both characters are selected
  useEffect(() => {
    if (loadingKey === null || !reducedMotion || !bothSelected) return;
    const t1 = window.setTimeout(() => setProgress(100), 120);
    const t2 = window.setTimeout(() => triggerExitRef.current(), 720);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [loadingKey, reducedMotion, bothSelected]);

  // Reduced-motion manual picker handler
  useEffect(() => {
    if (!reducedMotion) return;
    applyManualPickRef.current = (slotIdx, char) => {
      const loading = compareLoadingRef.current;
      if (!loading) return;
      setSlotViews((prev) => {
        const next: typeof prev = [{ ...prev[0] }, { ...prev[1] }];
        next[slotIdx] = { selected: true, char, emptyAdd: false };
        const otherIdx = slotIdx === 0 ? 1 : 0;
        const other = next[otherIdx];
        if (!other.selected && other.char?.id === char.id) {
          const rest = charactersRef.current.filter((c) => c.id !== char.id);
          next[otherIdx] =
            rest.length === 0
              ? { selected: false, char: null, emptyAdd: true }
              : { selected: false, char: rest[Math.floor(Math.random() * rest.length)], emptyAdd: false };
        }
        const ids = [
          next[0].selected ? next[0].char?.id || '' : '',
          next[1].selected ? next[1].char?.id || '' : '',
        ].filter(Boolean);
        setPickedIdsRef.current(loading.mode, ids);
        const ready = next[0].selected && next[1].selected;
        bothSelectedRef.current = ready;
        setBothSelected(ready);
        return next;
      });
      playSuccess();
      setPickerSlot(null);
    };
  }, [reducedMotion]);

  // Main Single-Canvas Liquid OS Water, Roulette Bubbles & Easter Eggs Loop
  useEffect(() => {
    const loading = compareLoadingRef.current;
    if (loadingKey === null || !loading || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const allChars = charactersRef.current;

    // Preload ALL character face images up-front so roulette never flickers
    const imgCache = new Map<string, { img: HTMLImageElement | null; isAvatar: boolean }>();
    for (const c of allChars) {
      const meta = getCharFaceSrc(c);
      if (!meta) {
        imgCache.set(c.id, { img: null, isAvatar: false });
        continue;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = meta.src;
      imgCache.set(c.id, { img, isAvatar: meta.isAvatar });
    }

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = window.innerWidth;
    let h = window.innerHeight;
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    phaseRef.current = 'enter';
    elapsedRef.current = 0;
    exitElapsedRef.current = 0;
    activeTouchCountRef.current = 0;
    poppedCountRef.current = 0;
    easterEggActiveRef.current = false;
    finishRequestedRef.current = false;
    strokeRef.current = [];
    pointerModesRef.current.clear();
    setProgress(0);
    setShowContinueBtn(false);
    setFusionBanner(null);
    setVortexSpinning(false);

    const originX = loading.originX || w / 2;
    const originY = loading.originY || h * 0.85;
    const bubbleRadius = Math.max(46, Math.min(64, w * 0.15));
    const centerY = h * 0.44;
    const pairGap = Math.max(bubbleRadius * 1.48, Math.min(122, w * 0.255));

    const getCachedFace = (c: Character | null) => {
      if (!c) return { img: null, isAvatar: false };
      return imgCache.get(c.id) || { img: null, isAvatar: false };
    };

    const picked0 = loading.charIds[0] ? allChars.find((c) => c.id === loading.charIds[0]) || null : null;
    const picked1 =
      loading.charIds[1] && loading.charIds[1] !== picked0?.id
        ? allChars.find((c) => c.id === loading.charIds[1]) || null
        : null;

    const makeBubble = (idx: 0 | 1, char: Character | null, selected: boolean): CharBubbleState => {
      const face = getCachedFace(char);
      return {
        selected,
        emptyAdd: false,
        id: char?.id || null,
        name: char?.name || '',
        color: char?.themeColor || (idx === 0 ? '#0047FF' : '#FF6B1A'),
        img: face.img,
        isAvatar: face.isAvatar,
        prev: null,
        morphT: 1,
        rouletteTimer: idx === 1 ? 0.18 : 0, // Slight stagger when both spin
        glowPulse: 0,
        x: idx === 0 ? Math.max(bubbleRadius + 16, w / 2 - pairGap - 48) : Math.min(w - bubbleRadius - 16, w / 2 + pairGap + 48),
        y: centerY,
        vx: 0,
        vy: 0,
        r: bubbleRadius,
        baseX: idx === 0 ? w / 2 - pairGap : w / 2 + pairGap,
        baseY: centerY,
        scale: 0.42,
        draggingBy: null,
        dragOffX: 0,
        dragOffY: 0,
        downX: 0,
        downY: 0,
        grabStartedAt: 0,
        movedFar: false,
        squash: 0,
      };
    };

    const charBubbles: [CharBubbleState, CharBubbleState] = [
      makeBubble(0, picked0, Boolean(picked0)),
      makeBubble(1, picked1, Boolean(picked1)),
    ];

    const getEligiblePool = (slotIdx: 0 | 1): Character[] => {
      const other = charBubbles[slotIdx === 0 ? 1 : 0];
      const excludeId = other.selected && other.id ? other.id : null;
      return excludeId ? allChars.filter((c) => c.id !== excludeId) : [...allChars];
    };

    const assignBubbleFace = (slotIdx: 0 | 1, char: Character | null, withMorph: boolean) => {
      const cb = charBubbles[slotIdx];
      if (!char) {
        cb.id = null;
        cb.name = '';
        cb.img = null;
        cb.isAvatar = false;
        cb.prev = null;
        cb.morphT = 1;
        cb.emptyAdd = true;
        cb.selected = false;
        return;
      }
      if (withMorph && cb.id && cb.id !== char.id) {
        cb.prev = {
          id: cb.id,
          name: cb.name,
          color: cb.color,
          img: cb.img,
          isAvatar: cb.isAvatar,
        };
        cb.morphT = 0;
      } else {
        cb.prev = null;
        cb.morphT = 1;
      }
      const face = getCachedFace(char);
      cb.emptyAdd = false;
      cb.id = char.id;
      cb.name = char.name;
      cb.color = char.themeColor || (slotIdx === 0 ? '#0047FF' : '#FF6B1A');
      cb.img = face.img;
      cb.isAvatar = face.isAvatar;
    };

    const pickRandomForSlot = (slotIdx: 0 | 1, withMorph: boolean) => {
      const cb = charBubbles[slotIdx];
      const other = charBubbles[slotIdx === 0 ? 1 : 0];
      let pool = getEligiblePool(slotIdx);
      if (pool.length === 0) {
        assignBubbleFace(slotIdx, null, false);
        return;
      }
      if (cb.id && pool.length > 1) {
        const diff = pool.filter((c) => c.id !== cb.id);
        if (diff.length > 0) pool = diff;
      }
      if (!other.selected && other.id && pool.length > 1) {
        const diffOther = pool.filter((c) => c.id !== other.id);
        if (diffOther.length > 0) pool = diffOther;
      }
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      assignBubbleFace(slotIdx, chosen, withMorph);
    };

    // Initial faces for empty bubble(s) — zero delay, zero flicker
    if (!charBubbles[0].selected) pickRandomForSlot(0, false);
    if (!charBubbles[1].selected) pickRandomForSlot(1, false);

    const syncReactSelection = () => {
      const ids = [
        charBubbles[0].selected ? charBubbles[0].id || '' : '',
        charBubbles[1].selected ? charBubbles[1].id || '' : '',
      ].filter(Boolean);
      setPickedIdsRef.current(loading.mode, ids);
      const ready = charBubbles[0].selected && charBubbles[1].selected;
      bothSelectedRef.current = ready;
      setBothSelected(ready);
      setSlotViews([
        {
          selected: charBubbles[0].selected,
          char: allChars.find((c) => c.id === charBubbles[0].id) || null,
          emptyAdd: charBubbles[0].emptyAdd,
        },
        {
          selected: charBubbles[1].selected,
          char: allChars.find((c) => c.id === charBubbles[1].id) || null,
          emptyAdd: charBubbles[1].emptyAdd,
        },
      ]);
    };
    bothSelectedRef.current = charBubbles[0].selected && charBubbles[1].selected;
    setBothSelected(bothSelectedRef.current);

    const ripples: RippleRing[] = Array.from({ length: 24 }, () => ({
      active: false,
      x: 0,
      y: 0,
      r: 0,
      maxR: 120,
      life: 0,
      maxLife: 0.65,
      color: '#FFFFFF',
      lineWidth: 2,
    }));

    const spawnRipple = (x: number, y: number, startR: number, maxR: number, color = '#FFFFFF', lineWidth = 2.5, maxLife = 0.62) => {
      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        if (!rp.active) {
          rp.active = true;
          rp.x = x;
          rp.y = y;
          rp.r = startR;
          rp.maxR = maxR;
          rp.life = 0;
          rp.maxLife = maxLife;
          rp.color = color;
          rp.lineWidth = lineWidth;
          return;
        }
      }
    };

    const ambientHues = ['#FFFFFF', '#BAE6FD', '#7DD3FC', '#C7D2FE', '#FED7AA'];
    const bubbles: AmbientBubble[] = Array.from({ length: MAX_AMBIENT_BUBBLES }, (_, i) => ({
      active: true,
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 18,
      vy: -(24 + Math.random() * 38),
      r: 12 + Math.random() * 20,
      wobblePhase: i * 1.13 + Math.random() * 4,
      hue: ambientHues[i % ambientHues.length],
    }));

    const particles: WaterParticle[] = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      r: 3,
      life: 0,
      maxLife: 0.5,
      color: '#FFFFFF',
    }));

    const spawnSplash = (x: number, y: number, color: string, count: number, speedMult = 1) => {
      let spawned = 0;
      for (let i = 0; i < particles.length && spawned < count; i++) {
        const p = particles[i];
        if (!p.active) {
          const ang = Math.random() * Math.PI * 2;
          const spd = (55 + Math.random() * 195) * speedMult;
          p.active = true;
          p.x = x;
          p.y = y;
          p.vx = Math.cos(ang) * spd;
          p.vy = Math.sin(ang) * spd - 65;
          p.r = 2.5 + Math.random() * 4.5;
          p.life = 0;
          p.maxLife = 0.42 + Math.random() * 0.4;
          p.color = color;
          spawned++;
        }
      }
    };

    const getUnselectedSlots = (): (0 | 1)[] => {
      const list: (0 | 1)[] = [];
      if (!charBubbles[0].selected) list.push(0);
      if (!charBubbles[1].selected) list.push(1);
      return list;
    };

    const initialUnselected = getUnselectedSlots().length;
    const hint: LiquidHintState = {
      text: initialUnselected === 2 ? 'Ketuk dua gelembung ini' : 'Satu lagi!',
      prevText: '',
      morphT: 1,
      enterT: 0,
      meltT: 0,
      melting: false,
      hidden: initialUnselected === 0,
      bounce: 0.9,
      dropletTimer: 0.28,
      nextDropSlot: charBubbles[0].selected ? 1 : 0,
      idleTimer: 0,
    };

    const hintYPos = () => Math.max(66, centerY - bubbleRadius - 72);

    const guideDroplets: GuideDroplet[] = Array.from({ length: 6 }, () => ({
      active: false,
      targetSlot: 0,
      startX: 0,
      startY: 0,
      x: 0,
      y: 0,
      t: 0,
      duration: 0.56,
      size: 7.5,
    }));

    const launchGuideDroplet = (slotIdx: 0 | 1) => {
      const cb = charBubbles[slotIdx];
      for (let i = 0; i < guideDroplets.length; i++) {
        const gd = guideDroplets[i];
        if (!gd.active) {
          const spreadOffset = slotIdx === 0 ? -36 : 36;
          gd.active = true;
          gd.targetSlot = slotIdx;
          gd.startX = w / 2 + spreadOffset;
          gd.startY = hintYPos() + 26;
          gd.x = gd.startX;
          gd.y = gd.startY;
          gd.t = 0;
          gd.duration = 0.58;
          gd.size = 7.5;
          spawnSplash(gd.startX, gd.startY, 'rgba(255,255,255,0.85)', 3, 0.32);
          return;
        }
      }
      // Fallback subtle ripple directly on bubble if pool full
      spawnRipple(cb.x, cb.y, cb.r * 0.88, cb.r * 1.55, '#FFFFFF', 2, 0.48);
    };

    const triggerHintSplashRepeat = () => {
      const remaining = getUnselectedSlots();
      if (remaining.length === 0 || hint.melting || hint.hidden) return;
      hint.bounce = 1;
      const hy = hintYPos();
      spawnSplash(w / 2 - 42, hy, '#FFFFFF', 5, 0.48);
      spawnSplash(w / 2 + 42, hy, '#BAE6FD', 5, 0.48);
      for (const s of remaining) {
        launchGuideDroplet(s);
      }
    };

    let bridgeActive = initialUnselected === 0;
    let bridgeT = initialUnselected === 0 ? 1 : 0;

    // Initial water splash behind hint droplet
    if (!hint.hidden) {
      const hy = hintYPos();
      spawnSplash(w / 2, hy, '#FFFFFF', 14, 0.72);
      spawnSplash(w / 2, hy, '#BAE6FD', 10, 0.62);
    }

    const lockCharacterIntoSlot = (slotIdx: 0 | 1, char: Character) => {
      const cb = charBubbles[slotIdx];
      assignBubbleFace(slotIdx, char, false);
      cb.selected = true;
      cb.emptyAdd = false;
      cb.glowPulse = 1;
      cb.squash = 1.05;
      cb.rouletteTimer = 0;
      hint.idleTimer = 0;

      // Ensure the other bubble isn't showing the exact same character
      const otherIdx = slotIdx === 0 ? 1 : 0;
      const other = charBubbles[otherIdx];
      if (!other.selected && other.id === char.id) {
        pickRandomForSlot(otherIdx, true);
      }

      const remaining = getUnselectedSlots();
      if (remaining.length === 1) {
        // Transition hint liquid-morph to "Satu lagi!" pointing at the remaining bubble
        hint.prevText = hint.text;
        hint.text = 'Satu lagi!';
        hint.morphT = 0;
        hint.bounce = 1;
        hint.dropletTimer = 0.22;
        hint.nextDropSlot = remaining[0];
        const hy = hintYPos();
        spawnSplash(w / 2, hy, '#FFFFFF', 10, 0.6);
        spawnSplash(w / 2, hy, '#7DD3FC', 8, 0.55);
      } else if (remaining.length === 0) {
        // Both locked! Melt hint away, stream water bridge, and burst VS from splash
        hint.melting = true;
        hint.meltT = 0;
        hint.bounce = 0.8;
        bridgeActive = true;
        bridgeT = 0;
        const hy = hintYPos();
        spawnSplash(w / 2, hy + 10, '#FFFFFF', 16, 0.75);
        spawnSplash(w / 2, centerY, '#FFFFFF', 26, 1.35);
        spawnSplash(w / 2, centerY, '#7DD3FC', 18, 1.15);
        spawnRipple(w / 2, centerY, 18, Math.max(120, pairGap * 1.1), '#FFFFFF', 4, 0.78);
        spawnRipple(w / 2, centerY, 10, pairGap * 0.85, '#38BDF8', 3, 0.62);
      }

      playSuccess();
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try {
          navigator.vibrate(10);
        } catch {
          // ignore
        }
      }
      spawnSplash(cb.x, cb.y, char.themeColor || '#FFFFFF', 16, 1.15);
      spawnSplash(cb.x, cb.y, '#FFFFFF', 12, 0.95);
      spawnRipple(cb.x, cb.y, cb.r * 0.9, cb.r * 2.05, '#FFFFFF', 3.5, 0.72);
      spawnRipple(cb.x, cb.y, cb.r * 0.85, cb.r * 1.65, char.themeColor || '#7DD3FC', 2.8, 0.56);

      syncReactSelection();
    };

    applyManualPickRef.current = (slotIdx, char) => {
      lockCharacterIntoSlot(slotIdx, char);
      setPickerSlot(null);
    };

    const duck: DuckState = {
      active: false,
      x: w * 0.5,
      y: -48,
      vx: 85,
      vy: 0,
      r: 34,
      angle: 0,
      vAngle: 0,
      draggingBy: null,
      dragOffX: 0,
      dragOffY: 0,
      lastX: 0,
      lastY: 0,
      lastT: 0,
      quackPulse: 0,
    };

    const fusion: FusionState = {
      active: false,
      timer: 0,
      x: w / 2,
      y: centerY,
      r: bubbleRadius * 1.18,
      colorA: charBubbles[0].color,
      colorB: charBubbles[1].color,
      mashName: makeMashName(charBubbles[0].name, charBubbles[1].name),
      blinkTimer: 0,
    };

    const vortex: VortexState = {
      active: false,
      timer: 0,
      cx: w / 2,
      cy: h / 2,
      angle: 0,
      strength: 0,
    };

    const whale: WhaleState = {
      active: loading.whaleChanceHit,
      x: -240,
      y: h * 0.58,
      speed: 88,
      dir: 1,
      phase: 0,
      scale: Math.max(0.85, Math.min(1.4, w / 420)),
    };

    if (whale.active) {
      easterEggActiveRef.current = true;
      setShowContinueBtn(true);
      void unlockEggRef.current('egg_whale');
    }

    const markEggActive = () => {
      if (!easterEggActiveRef.current) {
        easterEggActiveRef.current = true;
        setShowContinueBtn(true);
      }
    };

    // Initial wave surge splash at button origin
    spawnSplash(originX, originY, '#FFFFFF', 18, 1.15);

    const holdTimers: [number | null, number | null] = [null, null];
    const clearHoldTimer = (idx: 0 | 1) => {
      if (holdTimers[idx] !== null) {
        window.clearTimeout(holdTimers[idx]!);
        holdTimers[idx] = null;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (pickerSlotRef.current !== null) return;
      if ((e.target as HTMLElement | null)?.closest('button')) return;
      hint.idleTimer = 0;
      activeTouchCountRef.current += 1;
      if (bothSelectedRef.current) {
        setShowContinueBtn(true);
      }
      const px = e.clientX;
      const py = e.clientY;

      // 1) Grab rubber duck if active & hit
      if (duck.active && Math.hypot(px - duck.x, py - duck.y) <= duck.r + 16) {
        duck.draggingBy = e.pointerId;
        duck.dragOffX = px - duck.x;
        duck.dragOffY = py - duck.y;
        duck.lastX = px;
        duck.lastY = py;
        duck.lastT = performance.now();
        duck.quackPulse = 1;
        playPop();
        spawnSplash(duck.x, duck.y, '#FACC15', 8, 0.8);
        pointerModesRef.current.set(e.pointerId, 'duck');
        return;
      }

      // 2) Grab / Tap / Hold either character bubble
      if (!fusion.active) {
        for (const i of [0, 1] as const) {
          const cb = charBubbles[i];
          if (cb.draggingBy === null && Math.hypot(px - cb.x, py - cb.y) <= cb.r + 16) {
            cb.draggingBy = e.pointerId;
            cb.dragOffX = px - cb.x;
            cb.dragOffY = py - cb.y;
            cb.downX = px;
            cb.downY = py;
            cb.grabStartedAt = performance.now();
            cb.movedFar = false;
            cb.squash = 0.85;
            playTick();
            spawnSplash(px, py, '#FFFFFF', 7, 0.65);
            spawnRipple(cb.x, cb.y, cb.r * 0.9, cb.r * 1.45, '#FFFFFF', 2, 0.45);
            pointerModesRef.current.set(e.pointerId, i === 0 ? 'char0' : 'char1');

            clearHoldTimer(i);
            holdTimers[i] = window.setTimeout(() => {
              holdTimers[i] = null;
              if (cb.draggingBy === e.pointerId && !cb.movedFar) {
                cb.draggingBy = null;
                pointerModesRef.current.delete(e.pointerId);
                activeTouchCountRef.current = Math.max(0, activeTouchCountRef.current - 1);
                syncReactSelection();
                openPickerForSlot(i);
              }
            }, HOLD_PICKER_MS);
            return;
          }
        }
      }

      // 3) Pop ambient bubble on tap
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        if (b.active && Math.hypot(px - b.x, py - b.y) <= b.r + 14) {
          b.active = false;
          playPop();
          spawnSplash(b.x, b.y, b.hue, 12, 0.9);
          spawnRipple(b.x, b.y, b.r * 0.6, b.r * 2.2, '#FFFFFF', 2, 0.42);
          poppedCountRef.current += 1;
          if (typeof navigator !== 'undefined' && navigator.vibrate) {
            try {
              navigator.vibrate(6);
            } catch {
              // ignore
            }
          }
          window.setTimeout(() => {
            b.active = true;
            b.x = Math.random() * w;
            b.y = h + b.r + Math.random() * 40;
          }, 950);

          if (poppedCountRef.current >= 5 && !duck.active) {
            duck.active = true;
            duck.x = Math.max(60, Math.min(w - 60, px));
            duck.y = Math.max(60, py - 40);
            duck.vx = (Math.random() > 0.5 ? 1 : -1) * 140;
            duck.vy = -210;
            duck.quackPulse = 1;
            markEggActive();
            playSuccess();
            spawnSplash(duck.x, duck.y, '#FDE047', 22, 1.25);
            void unlockEggRef.current('egg_duck');
          }
          return;
        }
      }

      // 4) Otherwise track circle gesture + water ripple
      strokeRef.current = [{ x: px, y: py }];
      spawnSplash(px, py, 'rgba(255,255,255,0.85)', 6, 0.5);
      pointerModesRef.current.set(e.pointerId, 'stroke');
    };

    const onPointerMove = (e: PointerEvent) => {
      const mode = pointerModesRef.current.get(e.pointerId);
      const px = e.clientX;
      const py = e.clientY;
      if (!mode) return;

      if (mode === 'duck' && duck.draggingBy === e.pointerId) {
        const now = performance.now();
        const dt = Math.max(8, now - duck.lastT) / 1000;
        duck.vx = (px - duck.lastX) / dt;
        duck.vy = (py - duck.lastY) / dt;
        duck.x = px - duck.dragOffX;
        duck.y = py - duck.dragOffY;
        duck.lastX = px;
        duck.lastY = py;
        duck.lastT = now;
        return;
      }

      if (mode === 'char0' || mode === 'char1') {
        const idx: 0 | 1 = mode === 'char0' ? 0 : 1;
        const cb = charBubbles[idx];
        if (cb.draggingBy === e.pointerId) {
          if (!cb.movedFar && Math.hypot(px - cb.downX, py - cb.downY) > TAP_MOVE_LIMIT_PX) {
            cb.movedFar = true;
            clearHoldTimer(idx);
          }
          if (cb.movedFar) {
            cb.x = px - cb.dragOffX;
            cb.y = py - cb.dragOffY;
          }
          // Check collision between two character bubbles -> Easter Egg #2 (Fusion)!
          if (!fusion.active && !charBubbles[0].emptyAdd && !charBubbles[1].emptyAdd) {
            const dist = Math.hypot(
              charBubbles[0].x - charBubbles[1].x,
              charBubbles[0].y - charBubbles[1].y
            );
            if (dist < (charBubbles[0].r + charBubbles[1].r) * 0.72) {
              clearHoldTimer(0);
              clearHoldTimer(1);
              fusion.active = true;
              fusion.timer = 0;
              fusion.x = (charBubbles[0].x + charBubbles[1].x) / 2;
              fusion.y = (charBubbles[0].y + charBubbles[1].y) / 2;
              fusion.colorA = charBubbles[0].color;
              fusion.colorB = charBubbles[1].color;
              fusion.mashName = makeMashName(charBubbles[0].name, charBubbles[1].name);
              charBubbles[0].draggingBy = null;
              charBubbles[1].draggingBy = null;
              setFusionBanner(fusion.mashName);
              markEggActive();
              playSuccess();
              spawnSplash(fusion.x, fusion.y, fusion.colorA, 20, 1.35);
              spawnSplash(fusion.x, fusion.y, fusion.colorB, 20, 1.35);
              void unlockEggRef.current('egg_fusion');
            }
          }
        }
        return;
      }

      if (mode === 'stroke') {
        strokeRef.current.push({ x: px, y: py });
        if (strokeRef.current.length > 64) strokeRef.current.shift();
        if (!vortex.active) {
          const detected = detectCircleGesture(strokeRef.current);
          if (detected) {
            vortex.active = true;
            vortex.timer = 0;
            vortex.cx = detected.cx;
            vortex.cy = detected.cy;
            vortex.strength = 1;
            strokeRef.current = [];
            setVortexSpinning(true);
            markEggActive();
            playSuccess();
            spawnSplash(vortex.cx, vortex.cy, '#7DD3FC', 28, 1.4);
            void unlockEggRef.current('egg_vortex');
          }
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const mode = pointerModesRef.current.get(e.pointerId);
      if (mode) {
        activeTouchCountRef.current = Math.max(0, activeTouchCountRef.current - 1);
      }
      pointerModesRef.current.delete(e.pointerId);

      if (mode === 'duck' && duck.draggingBy === e.pointerId) {
        duck.draggingBy = null;
        duck.vx = Math.max(-720, Math.min(720, duck.vx));
        duck.vy = Math.max(-720, Math.min(720, duck.vy));
        duck.vAngle = (duck.vx / 240) * 3.5;
      }

      if (mode === 'char0' || mode === 'char1') {
        const idx: 0 | 1 = mode === 'char0' ? 0 : 1;
        const cb = charBubbles[idx];
        clearHoldTimer(idx);
        const wasTap = cb.draggingBy === e.pointerId && !cb.movedFar && performance.now() - cb.grabStartedAt < HOLD_PICKER_MS;
        cb.draggingBy = null;

        if (wasTap) {
          if (cb.emptyAdd) {
            spawnSplash(cb.x, cb.y, '#FFFFFF', 16, 1.1);
            goAddCharacter();
            return;
          }
          if (!cb.selected && cb.id) {
            const pickedChar = allChars.find((c) => c.id === cb.id);
            if (pickedChar) {
              lockCharacterIntoSlot(idx, pickedChar);
            }
          } else {
            cb.squash = 0.72;
            spawnRipple(cb.x, cb.y, cb.r * 0.9, cb.r * 1.55, '#FFFFFF', 2, 0.44);
          }
        }
      }

      if (mode === 'stroke') strokeRef.current = [];
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    let rafId = 0;
    let lastTs = performance.now();
    let lastProgressReport = -1;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const tSec = now / 1000;

      // Update roulette timer, liquid morph transitions, hint droplet & idle 4s repeat
      if (phaseRef.current !== 'exit' && pickerSlotRef.current === null && !fusion.active) {
        for (const i of [0, 1] as const) {
          const cb = charBubbles[i];
          cb.glowPulse = Math.max(0, cb.glowPulse - dt * 2.2);
          if (cb.morphT < 1) {
            cb.morphT = Math.min(1, cb.morphT + dt / MORPH_DURATION_SEC);
          }
          if (!cb.selected && !cb.emptyAdd) {
            cb.rouletteTimer += dt;
            if (cb.rouletteTimer >= ROULETTE_INTERVAL_SEC) {
              cb.rouletteTimer -= ROULETTE_INTERVAL_SEC;
              const prevId = cb.id;
              pickRandomForSlot(i, true);
              if (cb.id && cb.id !== prevId) {
                cb.squash = 0.36;
                spawnRipple(cb.x, cb.y, cb.r * 0.88, cb.r * 1.62, 'rgba(255,255,255,0.85)', 2.2, 0.56);
                spawnSplash(cb.x, cb.y, cb.color, 4, 0.42);
              }
            }
          }
        }

        // Update liquid hint states
        if (!hint.hidden) {
          if (hint.enterT < 1) hint.enterT = Math.min(1, hint.enterT + dt / 0.42);
          if (hint.morphT < 1) hint.morphT = Math.min(1, hint.morphT + dt / 0.36);
          hint.bounce = Math.max(0, hint.bounce - dt * 2.8);

          if (hint.melting) {
            hint.meltT = Math.min(1, hint.meltT + dt / 0.52);
            if (hint.meltT >= 1) {
              hint.hidden = true;
            }
          } else {
            const remaining = getUnselectedSlots();
            if (remaining.length > 0) {
              // Alternating falling guide droplets toward unselected bubble(s)
              hint.dropletTimer -= dt;
              if (hint.dropletTimer <= 0) {
                const target = remaining.includes(hint.nextDropSlot)
                  ? hint.nextDropSlot
                  : remaining[0];
                launchGuideDroplet(target);
                hint.nextDropSlot = target === 0 ? 1 : 0;
                hint.dropletTimer = remaining.length === 2 ? 0.92 : 1.05;
              }
              // Repeat splash cue every 4 seconds of idle time
              hint.idleTimer += dt;
              if (hint.idleTimer >= 4.0) {
                hint.idleTimer = 0;
                triggerHintSplashRepeat();
              }
            }
          }
        }
      } else {
        for (const i of [0, 1] as const) {
          charBubbles[i].glowPulse = Math.max(0, charBubbles[i].glowPulse - dt * 2.2);
          if (charBubbles[i].morphT < 1) {
            charBubbles[i].morphT = Math.min(1, charBubbles[i].morphT + dt / MORPH_DURATION_SEC);
          }
        }
        if (!hint.hidden && hint.melting) {
          hint.meltT = Math.min(1, hint.meltT + dt / 0.52);
          if (hint.meltT >= 1) hint.hidden = true;
        }
      }

      if (bridgeActive && bridgeT < 1) {
        bridgeT = Math.min(1, bridgeT + dt / 0.58);
      }

      // Advance falling guide droplets toward target bubble top rim
      for (let i = 0; i < guideDroplets.length; i++) {
        const gd = guideDroplets[i];
        if (!gd.active) continue;
        gd.t += dt / gd.duration;
        if (gd.t >= 1) {
          gd.active = false;
          const tb = charBubbles[gd.targetSlot];
          if (!tb.selected) {
            const hitX = tb.x;
            const hitY = tb.y - tb.r * 0.86;
            tb.squash = Math.max(tb.squash, 0.42);
            spawnRipple(hitX, hitY, 6, tb.r * 0.95, 'rgba(255,255,255,0.9)', 2.4, 0.52);
            spawnSplash(hitX, hitY, '#FFFFFF', 5, 0.44);
          }
          continue;
        }
        const tb = charBubbles[gd.targetSlot];
        const ease = gd.t * gd.t; // Natural gravity acceleration
        const targetX = tb.x;
        const targetY = tb.y - tb.r * 0.86;
        gd.x = gd.startX + (targetX - gd.startX) * Math.min(1, gd.t * 1.05);
        gd.y = gd.startY + (targetY - gd.startY) * ease;
      }

      // Update phases & progress
      if (phaseRef.current !== 'exit') {
        const waitingForOpponent = !bothSelectedRef.current;
        const paused =
          waitingForOpponent ||
          activeTouchCountRef.current > 0 ||
          easterEggActiveRef.current ||
          pickerSlotRef.current !== null;

        if (!paused) {
          elapsedRef.current += dt * 1000;
        } else if (elapsedRef.current < BASE_LOAD_MS * WAITING_CAP_FRAC) {
          elapsedRef.current = Math.min(
            BASE_LOAD_MS * WAITING_CAP_FRAC,
            elapsedRef.current + dt * 780
          );
        }

        if (elapsedRef.current >= 380 && phaseRef.current === 'enter') {
          phaseRef.current = 'active';
        }
        const rawPct = Math.round((elapsedRef.current / BASE_LOAD_MS) * 100);
        const pct = waitingForOpponent ? Math.min(88, rawPct) : Math.min(100, rawPct);
        if (pct !== lastProgressReport && (Math.abs(pct - lastProgressReport) >= 2 || pct === 100 || pct === 88)) {
          lastProgressReport = pct;
          setProgress(pct);
        }

        if (elapsedRef.current >= BASE_LOAD_MS && !paused && !finishRequestedRef.current) {
          finishRequestedRef.current = true;
          phaseRef.current = 'exit';
          exitElapsedRef.current = 0;
          spawnSplash(w / 2, h * 0.45, '#FFFFFF', 26, 1.3);
        }
      } else {
        exitElapsedRef.current += dt * 1000;
        if (exitElapsedRef.current >= EXIT_MS) {
          dismissRef.current();
          return;
        }
      }

      // Compute water level (rises from button origin, recedes on exit)
      let fillFrac = 1;
      let waveAmp = 14;
      if (phaseRef.current === 'enter') {
        const p = Math.min(1, elapsedRef.current / 380);
        fillFrac = 1 - Math.pow(1 - p, 3);
        waveAmp = 24 * (1 - p * 0.45);
      } else if (phaseRef.current === 'exit') {
        const p = Math.min(1, exitElapsedRef.current / EXIT_MS);
        fillFrac = 1 - Math.pow(p, 2);
        waveAmp = 28 * (1 - p);
      }

      const waterTopY = h * (1 - fillFrac);

      ctx.clearRect(0, 0, w, h);

      // 1) Draw liquid ocean backdrop clipped beneath wavy surface crest
      ctx.save();
      ctx.beginPath();
      if (phaseRef.current === 'enter' && fillFrac < 0.72) {
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 24) {
          const distRatio = Math.abs(x - originX) / Math.max(1, w);
          const mound = Math.max(0, 1 - distRatio * 1.4) * (1 - fillFrac) * 90;
          const wy =
            waterTopY -
            mound +
            Math.sin(x * 0.018 + tSec * 7.2) * waveAmp +
            Math.cos(x * 0.009 - tSec * 4.5) * (waveAmp * 0.45);
          ctx.lineTo(x, wy);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
      } else if (fillFrac < 0.995) {
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 24) {
          const wy =
            waterTopY +
            Math.sin(x * 0.016 + tSec * 6.5) * waveAmp +
            Math.cos(x * 0.01 - tSec * 3.8) * (waveAmp * 0.4);
          ctx.lineTo(x, wy);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
      } else {
        ctx.rect(0, 0, w, h);
      }
      ctx.clip();

      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      if (isDark) {
        bgGrad.addColorStop(0, '#0B1633');
        bgGrad.addColorStop(0.45, '#0F2A6B');
        bgGrad.addColorStop(1, '#083344');
      } else if (loading.mode === 'statistik') {
        bgGrad.addColorStop(0, '#0284C7');
        bgGrad.addColorStop(0.5, '#0EA5E9');
        bgGrad.addColorStop(1, '#1D4ED8');
      } else {
        bgGrad.addColorStop(0, '#0047FF');
        bgGrad.addColorStop(0.52, '#0284C7');
        bgGrad.addColorStop(1, '#06B6D4');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Soft refractive caustic light beams
      ctx.save();
      ctx.globalAlpha = isDark ? 0.12 : 0.18;
      for (let i = 0; i < 3; i++) {
        const bx = w * (0.2 + i * 0.3) + Math.sin(tSec * 0.8 + i * 2) * 32;
        const beam = ctx.createLinearGradient(bx, 0, bx + 40, h * 0.85);
        beam.addColorStop(0, '#FFFFFF');
        beam.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(bx - 55, 0);
        ctx.lineTo(bx + 55, 0);
        ctx.lineTo(bx + 120, h);
        ctx.lineTo(bx - 15, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 2) Easter Egg #4: Giant Whale silhouette swimming behind bubbles
      if (whale.active) {
        whale.phase += dt;
        whale.x += whale.speed * whale.dir * dt;
        if (whale.dir === 1 && whale.x > w + 280) {
          whale.dir = -1;
          whale.y = h * (0.28 + Math.random() * 0.44);
        } else if (whale.dir === -1 && whale.x < -280) {
          whale.dir = 1;
          whale.y = h * (0.28 + Math.random() * 0.44);
        }
        drawWhale(ctx, whale, isDark);
      }

      // 3) Easter Egg #3: Swirling Vortex Water Rings
      if (vortex.active) {
        vortex.timer += dt;
        vortex.angle += dt * 7.8;
        ctx.save();
        ctx.translate(vortex.cx, vortex.cy);
        ctx.rotate(vortex.angle);
        for (let ring = 0; ring < 5; ring++) {
          const rr = 38 + ring * 34;
          ctx.beginPath();
          ctx.arc(0, 0, rr, ring * 0.7, ring * 0.7 + Math.PI * 1.45);
          ctx.strokeStyle = `rgba(255,255,255,${0.48 - ring * 0.07})`;
          ctx.lineWidth = 4 - ring * 0.5;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4) Ambient poppable floating glass bubbles
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        if (!b.active) continue;
        if (vortex.active) {
          const dx = b.x - vortex.cx;
          const dy = b.y - vortex.cy;
          const dist = Math.max(24, Math.hypot(dx, dy));
          const ang = Math.atan2(dy, dx) + dt * (210 / dist);
          const nextR = Math.max(28, dist + (120 - dist) * dt * 0.8);
          b.x = vortex.cx + Math.cos(ang) * nextR;
          b.y = vortex.cy + Math.sin(ang) * nextR;
        } else {
          b.y += b.vy * dt;
          b.x += (b.vx + Math.sin(tSec * 2 + b.wobblePhase) * 14) * dt;
          if (b.y < -b.r - 12) {
            b.y = h + b.r + Math.random() * 30;
            b.x = Math.random() * w;
          }
          if (b.x < -b.r) b.x = w + b.r;
          if (b.x > w + b.r) b.x = -b.r;
        }

        ctx.save();
        const bGrad = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.35, 1, b.x, b.y, b.r);
        bGrad.addColorStop(0, 'rgba(255,255,255,0.62)');
        bGrad.addColorStop(0.65, 'rgba(255,255,255,0.12)');
        bGrad.addColorStop(1, 'rgba(255,255,255,0.42)');
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.58)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }

      // 4b) Expanding water ripples (roulette morph & tap lock-in)
      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        if (!rp.active) continue;
        rp.life += dt;
        if (rp.life >= rp.maxLife) {
          rp.active = false;
          continue;
        }
        const p = rp.life / rp.maxLife;
        const ease = 1 - Math.pow(1 - p, 3);
        const curR = rp.r + (rp.maxR - rp.r) * ease;
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.82;
        ctx.strokeStyle = rp.color;
        ctx.lineWidth = Math.max(0.6, rp.lineWidth * (1 - p * 0.72));
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, curR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 5) Character VS bubbles (or fused goofy mashup bubble)
      const visualFade =
        phaseRef.current === 'exit'
          ? Math.max(0, 1 - exitElapsedRef.current / (EXIT_MS * 0.65))
          : Math.min(1, elapsedRef.current / 260);
      ctx.save();
      ctx.globalAlpha = visualFade;

      if (fusion.active) {
        fusion.timer += dt;
        fusion.y = centerY + Math.sin(tSec * 3.5) * 10;
        if (vortex.active) {
          fusion.x = w / 2 + Math.cos(vortex.angle * 0.6) * 28;
          fusion.y = centerY + Math.sin(vortex.angle * 0.6) * 22;
        }
        drawFusionBubble(ctx, fusion, tSec);
        if (fusion.timer > 3.2) {
          fusion.active = false;
          setFusionBanner(null);
          charBubbles[0].x = w / 2 - pairGap;
          charBubbles[0].y = centerY;
          charBubbles[1].x = w / 2 + pairGap;
          charBubbles[1].y = centerY;
          spawnSplash(fusion.x, fusion.y, '#FFFFFF', 18, 1.1);
        }
      } else {
        // Flowing water stream connecting the two locked bubbles (behind glass rims)
        if (bridgeActive && !vortex.active) {
          drawWaterStreamBridge(ctx, charBubbles[0], charBubbles[1], bridgeT, tSec);
        }

        for (const i of [0, 1] as const) {
          const cb = charBubbles[i];
          cb.scale += (1 - cb.scale) * Math.min(1, dt * 8);
          cb.squash = Math.max(0, cb.squash - dt * 3.8);

          if (cb.draggingBy === null || !cb.movedFar) {
            if (vortex.active) {
              const orbitAng = vortex.angle * 0.85 + i * Math.PI;
              const orbitR = Math.min(pairGap, 96);
              cb.x += (vortex.cx + Math.cos(orbitAng) * orbitR - cb.x) * Math.min(1, dt * 6);
              cb.y += (vortex.cy + Math.sin(orbitAng) * orbitR - cb.y) * Math.min(1, dt * 6);
            } else {
              const approach = bothSelectedRef.current ? Math.min(1, elapsedRef.current / 1200) : 0.35;
              const targetX = cb.baseX + (i === 0 ? 12 : -12) * approach;
              const targetY = cb.baseY + Math.sin(tSec * 2.4 + i * 2.1) * 10;
              cb.x += (targetX - cb.x) * Math.min(1, dt * 4.5);
              cb.y += (targetY - cb.y) * Math.min(1, dt * 4.5);
            }
          }

          drawRoundedGlassBubble(
            ctx,
            cb,
            isDark,
            vortex.active ? vortex.angle * 0.9 : Math.sin(tSec * 1.9 + i) * 0.04,
            tSec
          );
        }
      }

      // Alternating falling guide droplets + Liquid Glass droplet hint above bubbles
      if (!fusion.active) {
        for (let i = 0; i < guideDroplets.length; i++) {
          if (guideDroplets[i].active) {
            drawGuideDroplet(ctx, guideDroplets[i]);
          }
        }
        if (!hint.hidden) {
          drawLiquidHint(ctx, w / 2, hintYPos(), w, hint, isDark, tSec);
        }
      }
      ctx.restore();

      // 6) Easter Egg #1: Throwable Rubber Duck physics
      if (duck.active) {
        duck.quackPulse = Math.max(0, duck.quackPulse - dt * 4.2);
        if (duck.draggingBy === null) {
          duck.vy += 680 * dt;
          duck.x += duck.vx * dt;
          duck.y += duck.vy * dt;
          duck.angle += duck.vAngle * dt;
          duck.vAngle *= Math.pow(0.25, dt);

          const floorY = h - 108;
          if (duck.x < duck.r + 8) {
            duck.x = duck.r + 8;
            duck.vx = Math.abs(duck.vx) * 0.72;
            spawnSplash(duck.x, duck.y, '#FFFFFF', 6, 0.7);
          } else if (duck.x > w - duck.r - 8) {
            duck.x = w - duck.r - 8;
            duck.vx = -Math.abs(duck.vx) * 0.72;
            spawnSplash(duck.x, duck.y, '#FFFFFF', 6, 0.7);
          }
          if (duck.y < duck.r + 12) {
            duck.y = duck.r + 12;
            duck.vy = Math.abs(duck.vy) * 0.65;
          } else if (duck.y > floorY) {
            duck.y = floorY;
            if (Math.abs(duck.vy) > 95) {
              duck.vy = -duck.vy * 0.52;
              duck.vx *= 0.88;
              duck.quackPulse = 0.65;
              spawnSplash(duck.x, duck.y + 18, '#FFFFFF', 8, 0.75);
            } else {
              duck.vy = 0;
              duck.vx *= Math.pow(0.18, dt);
              duck.angle += (Math.sin(tSec * 4) * 0.1 - duck.angle) * Math.min(1, dt * 6);
            }
          }
        }
        drawRubberDuck(ctx, duck);
      }

      // 7) Water trail preview for finger stroke
      if (strokeRef.current.length > 2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(strokeRef.current[0].x, strokeRef.current[0].y);
        for (let i = 1; i < strokeRef.current.length; i++) {
          ctx.lineTo(strokeRef.current[i].x, strokeRef.current[i].y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // White foam highlight line along the water surface crest
      if (fillFrac < 0.995) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 24) {
          const distRatio = phaseRef.current === 'enter' && fillFrac < 0.72 ? Math.abs(x - originX) / Math.max(1, w) : 1;
          const mound = phaseRef.current === 'enter' && fillFrac < 0.72 ? Math.max(0, 1 - distRatio * 1.4) * (1 - fillFrac) * 90 : 0;
          const wy =
            waterTopY -
            mound +
            Math.sin(x * 0.018 + tSec * 7.2) * waveAmp +
            Math.cos(x * 0.009 - tSec * 4.5) * (waveAmp * 0.45);
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.88)';
        ctx.lineWidth = 5;
        ctx.stroke();
      }

      ctx.restore();

      // 8) Splash droplets
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        p.vy += 420 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const alpha = 1 - p.life / p.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * alpha + 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      clearHoldTimer(0);
      clearHoldTimer(1);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [loadingKey, reducedMotion, isDark, openPickerForSlot, goAddCharacter]);

  // Eligible characters for manual picker sheet (excludes the character already selected on the other side)
  const pickerCandidates = useMemo(() => {
    if (pickerSlot === null) return [];
    const otherSlot = slotViews[pickerSlot === 0 ? 1 : 0];
    const excludeId = otherSlot.selected && otherSlot.char ? otherSlot.char.id : null;
    return excludeId ? characters.filter((c) => c.id !== excludeId) : characters;
  }, [pickerSlot, slotViews, characters]);

  const handleReducedBubbleDown = (idx: 0 | 1) => {
    reducedHoldFiredRef.current = false;
    if (reducedHoldTimerRef.current !== null) {
      window.clearTimeout(reducedHoldTimerRef.current);
    }
    reducedHoldTimerRef.current = window.setTimeout(() => {
      reducedHoldTimerRef.current = null;
      reducedHoldFiredRef.current = true;
      openPickerForSlot(idx);
    }, HOLD_PICKER_MS);
  };

  const handleReducedBubbleUp = (idx: 0 | 1) => {
    if (reducedHoldTimerRef.current !== null) {
      window.clearTimeout(reducedHoldTimerRef.current);
      reducedHoldTimerRef.current = null;
    }
    if (reducedHoldFiredRef.current) return;
    const slot = slotViews[idx];
    if (slot.emptyAdd) {
      goAddCharacter();
      return;
    }
    if (!slot.selected && slot.char) {
      applyManualPickRef.current?.(idx, slot.char);
    }
  };

  const cancelReducedHold = () => {
    if (reducedHoldTimerRef.current !== null) {
      window.clearTimeout(reducedHoldTimerRef.current);
      reducedHoldTimerRef.current = null;
    }
  };

  return (
    <Portal>
      <AnimatePresence>
        {compareLoading && (
          <motion.div
            key={`cmp-loading-${compareLoading.key}`}
            initial={{ opacity: reducedMotion ? 0 : 1 }}
            animate={{ opacity: reducedFadeOut ? 0 : 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.2 : 0.14 }}
            className="fixed inset-0 z-[110] overflow-hidden select-none"
            role="status"
            aria-live="polite"
          >
            {reducedMotion ? (
              <div className="absolute inset-0 bg-gradient-to-b from-[#0047FF] via-[#0284C7] to-[#06B6D4] flex flex-col items-center justify-center gap-6 px-6">
                {!bothSelected && (
                  <div
                    className={`px-5 py-2.5 rounded-full text-sm font-extrabold border-2 shadow-lg ${
                      isDark
                        ? 'bg-[#0C1A38]/90 text-white border-[#7DD3FC]/80'
                        : 'bg-white/94 text-[#0B256B] border-white'
                    }`}
                  >
                    {!slotViews[0].selected && !slotViews[1].selected
                      ? 'Ketuk dua gelembung ini'
                      : 'Satu lagi!'}
                  </div>
                )}
                <div className="flex items-center justify-center gap-5">
                  {([0, 1] as const).map((idx) => {
                    const slot = slotViews[idx];
                    const c = slot.char;
                    const face = c ? getCharFaceSrc(c) : null;
                    return (
                      <React.Fragment key={idx}>
                        <div className="flex flex-col items-center gap-2">
                          <button
                            type="button"
                            onPointerDown={() => handleReducedBubbleDown(idx)}
                            onPointerUp={() => handleReducedBubbleUp(idx)}
                            onPointerLeave={cancelReducedHold}
                            onPointerCancel={cancelReducedHold}
                            onContextMenu={(e) => e.preventDefault()}
                            aria-label={
                              slot.emptyAdd
                                ? 'Tambah karakter'
                                : c
                                  ? c.name
                                  : 'Karakter'
                            }
                            className={`relative w-24 h-24 rounded-full overflow-hidden border-2 flex items-center justify-center transition-all duration-200 ${
                              slot.selected
                                ? 'border-white shadow-[0_0_24px_rgba(255,255,255,0.8)] opacity-100 scale-105'
                                : 'border-dashed border-white/60 opacity-65'
                            }`}
                            style={{
                              backgroundColor: slot.emptyAdd
                                ? 'rgba(255,255,255,0.2)'
                                : c?.themeColor || '#0047FF',
                            }}
                          >
                            {slot.emptyAdd ? (
                              <Plus size={36} className="text-white" />
                            ) : face ? (
                              <img
                                src={face.src}
                                alt={c?.name || ''}
                                className={`w-full h-full object-cover ${
                                  face.isAvatar ? 'object-[50%_18%]' : 'object-[50%_8%] scale-125'
                                }`}
                              />
                            ) : (
                              <span className="font-display font-extrabold text-2xl text-white">
                                {c ? getInitials(c.name) : '?'}
                              </span>
                            )}
                          </button>
                          {slot.selected && c && (
                            <span className="px-3 py-0.5 rounded-full bg-white/92 text-[#0F172A] text-xs font-extrabold max-w-[116px] truncate shadow">
                              {c.name}
                            </span>
                          )}
                        </div>
                        {idx === 0 && (
                          <div className="font-display font-extrabold text-3xl text-white drop-shadow">
                            VS
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
                <div className="w-full max-w-xs space-y-2.5 text-center">
                  <div className="text-sm font-bold text-white/95">{message}</div>
                  <LiquidProgressTube value={progress} color="#FFFFFF" heightClass="h-3.5" animated={false} />
                </div>
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                className="fixed inset-0 w-full h-full touch-none cursor-grab active:cursor-grabbing"
              />
            )}

            {/* Top-right Lewati / Lanjut button — hidden until BOTH characters are selected */}
            {bothSelected && (
              <div className="fixed top-[max(1rem,env(safe-area-inset-top))] right-4 z-[112]">
                <button
                  type="button"
                  onClick={triggerExit}
                  className="min-h-[40px] px-4 rounded-full bg-white/24 hover:bg-white/36 backdrop-blur-md border border-white/55 text-white text-xs font-extrabold tracking-wide shadow-lg transition-transform active:scale-95"
                >
                  {showContinueBtn ? 'Lanjut' : 'Lewati'}
                </button>
              </div>
            )}

            {/* Center VS emblem or Fusion goofy name banner (zero easter egg hints) */}
            {!reducedMotion && (
              <div className="pointer-events-none fixed inset-x-0 top-[44%] -translate-y-1/2 flex items-center justify-center z-[111]">
                {fusionBanner ? (
                  <motion.div
                    initial={{ scale: 0.4, opacity: 0, y: 24 }}
                    animate={{ scale: 1, opacity: 1, y: 68, rotate: vortexSpinning ? 360 : 0 }}
                    transition={vortexSpinning ? { rotate: { repeat: Infinity, duration: 1.4, ease: 'linear' } } : undefined}
                    className="px-5 py-2 rounded-full bg-white/90 text-[#0F172A] font-display font-extrabold text-xl shadow-2xl border border-white"
                  >
                    {fusionBanner}
                  </motion.div>
                ) : bothSelected ? (
                  <motion.span
                    key="vs-ready-burst"
                    initial={{ scale: 0.2, opacity: 0 }}
                    animate={{ rotate: vortexSpinning ? 360 : 0, scale: vortexSpinning ? [1, 1.15, 1] : 1, opacity: 1 }}
                    transition={
                      vortexSpinning
                        ? { rotate: { repeat: Infinity, duration: 1.2, ease: 'linear' }, scale: { repeat: Infinity, duration: 1.2 } }
                        : SPRING_GLASS
                    }
                    className="font-display font-black text-4xl sm:text-5xl tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.38)] inline-block"
                  >
                    VS
                  </motion.span>
                ) : null}
              </div>
            )}

            {/* Bottom Liquid Glass tube progress bar & fun random message */}
            {!reducedMotion && (
              <div className="pointer-events-none fixed inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] flex justify-center px-5 z-[111]">
                <motion.div
                  animate={vortexSpinning ? { rotate: [-2.5, 2.5, -2.5] } : { rotate: 0 }}
                  transition={vortexSpinning ? { repeat: Infinity, duration: 0.9, ease: 'easeInOut' } : { duration: 0.2 }}
                  className="w-full max-w-xs rounded-[24px] bg-white/18 backdrop-blur-md border border-white/45 px-4 py-3.5 shadow-2xl space-y-2"
                >
                  <div className="text-center text-xs sm:text-sm font-bold text-white drop-shadow-sm">
                    {message}
                  </div>
                  <LiquidProgressTube
                    value={progress}
                    color="#38BDF8"
                    heightClass="h-3.5"
                    animated
                  />
                </motion.div>
              </div>
            )}

            {/* Hold-to-pick Liquid Glass Character Picker Sheet */}
            <AnimatePresence>
              {pickerSlot !== null && (
                <motion.div
                  key="cmp-picker-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  onClick={closePicker}
                  className="fixed inset-0 z-[120] bg-black/48 flex items-end justify-center px-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
                >
                  <motion.div
                    initial={{ opacity: 0, y: 42, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 36, scale: 0.96 }}
                    transition={reducedMotion ? { duration: 0.12 } : SPRING_GLASS}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-md max-h-[70svh] rounded-[28px] kk-glass-heavy flex flex-col overflow-hidden shadow-2xl"
                  >
                    <LiquidWaveEdge />
                    <div className="flex items-center justify-between gap-2 px-5 py-2.5 border-b border-[#111318]/10 dark:border-white/10 shrink-0">
                      <h3 className="font-display font-extrabold text-base text-[#111318] dark:text-white">
                        Pilih karakter
                      </h3>
                      <button
                        type="button"
                        onClick={closePicker}
                        aria-label="Tutup"
                        className="min-h-[36px] min-w-[36px] rounded-xl glass-btn flex items-center justify-center text-[#111318]/80 dark:text-white/80"
                      >
                        <X size={17} />
                      </button>
                    </div>
                    <div className="p-4 overflow-y-auto grid grid-cols-3 gap-3">
                      {pickerCandidates.map((c) => {
                        const face = getCharFaceSrc(c);
                        const isCurrent = slotViews[pickerSlot].selected && slotViews[pickerSlot].char?.id === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => applyManualPickRef.current?.(pickerSlot, c)}
                            className={`flex flex-col items-center gap-1.5 p-2.5 rounded-2xl transition-all active:scale-95 ${
                              isCurrent
                                ? 'bg-[#0047FF]/14 ring-2 ring-[#0047FF]'
                                : 'bg-[#111318]/[0.04] dark:bg-white/[0.06] hover:bg-[#111318]/[0.08] dark:hover:bg-white/[0.12]'
                            }`}
                          >
                            <div
                              className="w-16 h-16 rounded-full overflow-hidden border-2 border-white/85 shadow-md flex items-center justify-center shrink-0"
                              style={{ backgroundColor: c.themeColor || '#0047FF' }}
                            >
                              {face ? (
                                <img
                                  src={face.src}
                                  alt={c.name}
                                  className={`w-full h-full object-cover ${
                                    face.isAvatar ? 'object-[50%_18%]' : 'object-[50%_8%] scale-125'
                                  }`}
                                />
                              ) : (
                                <span className="font-display font-extrabold text-lg text-white">
                                  {getInitials(c.name)}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-bold text-[#111318] dark:text-white line-clamp-1 max-w-full">
                              {c.name}
                            </span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={goAddCharacter}
                        className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl bg-[#111318]/[0.04] dark:bg-white/[0.06] hover:bg-[#111318]/[0.08] dark:hover:bg-white/[0.12] border border-dashed border-[#111318]/25 dark:border-white/25 transition-all active:scale-95"
                      >
                        <div className="w-16 h-16 rounded-full flex items-center justify-center bg-[#0047FF]/12 text-[#0047FF] dark:text-[#7BA4FF] shrink-0">
                          <Plus size={26} />
                        </div>
                        <span className="text-[11px] font-bold text-[#111318]/80 dark:text-white/80">
                          Tambah
                        </span>
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
};
