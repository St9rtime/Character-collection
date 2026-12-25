import React, { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';

type WaterParticleKind = 'ripple' | 'drop';

interface WaterParticle {
  active: boolean;
  kind: WaterParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  maxR: number;
  alpha: number;
  age: number;
  life: number;
  color: string;
}

const MAX_PARTICLES = 96;

const pool: WaterParticle[] = Array.from({ length: MAX_PARTICLES }, () => ({
  active: false,
  kind: 'ripple',
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  r: 0,
  maxR: 0,
  alpha: 0,
  age: 0,
  life: 0,
  color: '#0047FF',
}));

type IntensityMode = 'ramai' | 'normal' | 'hemat';
let globalIntensity: IntensityMode = 'ramai';
let globalWake: (() => void) | null = null;
let lastTrailAt = 0;

function allocParticle(): WaterParticle | null {
  for (let i = 0; i < MAX_PARTICLES; i++) {
    if (!pool[i].active) return pool[i];
  }
  // Recycle oldest active particle if pool is saturated
  let oldest = pool[0];
  for (let i = 1; i < MAX_PARTICLES; i++) {
    if (pool[i].age > oldest.age) oldest = pool[i];
  }
  return oldest;
}

export function emitWaterRipple(x: number, y: number, color = '#38BDF8', scale = 1) {
  if (globalIntensity === 'hemat') return;
  const p = allocParticle();
  if (!p) return;
  const mult = globalIntensity === 'ramai' ? 1.15 : 0.88;
  p.active = true;
  p.kind = 'ripple';
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.r = 4;
  p.maxR = Math.round(54 * scale * mult);
  p.alpha = globalIntensity === 'ramai' ? 0.42 : 0.28;
  p.age = 0;
  p.life = 0.46;
  p.color = color;

  // Secondary micro ring in Ramai mode for true liquid feel
  if (globalIntensity === 'ramai' && scale >= 0.9) {
    const p2 = allocParticle();
    if (p2) {
      p2.active = true;
      p2.kind = 'ripple';
      p2.x = x;
      p2.y = y;
      p2.vx = 0;
      p2.vy = 0;
      p2.r = 2;
      p2.maxR = Math.round(32 * scale);
      p2.alpha = 0.34;
      p2.age = -0.05;
      p2.life = 0.38;
      p2.color = '#FFFFFF';
    }
  }
  globalWake?.();
}

export function emitWaterSplash(x: number, y: number, color = '#0047FF', count = 10) {
  if (globalIntensity === 'hemat') return;
  emitWaterRipple(x, y, color, 1.25);
  const actualCount = globalIntensity === 'ramai' ? count : Math.max(4, Math.round(count * 0.55));
  for (let i = 0; i < actualCount; i++) {
    const p = allocParticle();
    if (!p) break;
    const angle = (Math.PI * 2 * i) / actualCount + (Math.random() - 0.5) * 0.45;
    const speed = 75 + Math.random() * 145;
    p.active = true;
    p.kind = 'drop';
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed - 40;
    p.r = 2.4 + Math.random() * 3.4;
    p.maxR = p.r;
    p.alpha = 0.85;
    p.age = 0;
    p.life = 0.38 + Math.random() * 0.24;
    p.color = i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? '#38BDF8' : color;
  }
  globalWake?.();
}

export function emitWaterTrail(x: number, y: number, color = '#38BDF8') {
  if (globalIntensity === 'hemat') return;
  const now = performance.now();
  const minInterval = globalIntensity === 'ramai' ? 32 : 60;
  if (now - lastTrailAt < minInterval) return;
  lastTrailAt = now;
  const p = allocParticle();
  if (!p) return;
  p.active = true;
  p.kind = 'drop';
  p.x = x + (Math.random() - 0.5) * 14;
  p.y = y + (Math.random() - 0.5) * 14;
  p.vx = (Math.random() - 0.5) * 24;
  p.vy = 20 + Math.random() * 30;
  p.r = 2 + Math.random() * 2.5;
  p.maxR = p.r;
  p.alpha = 0.65;
  p.age = 0;
  p.life = 0.28 + Math.random() * 0.14;
  p.color = Math.random() > 0.35 ? color : '#FFFFFF';
  globalWake?.();
}

function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '56, 189, 248';
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return '56, 189, 248';
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

/**
 * Single shared full-screen pooled Canvas overlay for tap water ripples,
 * splash droplets, and drag trails. Completely stops rAF when idle or hidden.
 */
export const LiquidWaterCanvas: React.FC = () => {
  const { settings } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const intensity: IntensityMode =
    !settings.animationsEnabled || settings.motionIntensity === 'hemat'
      ? 'hemat'
      : settings.motionIntensity === 'ramai'
        ? 'ramai'
        : 'normal';

  useEffect(() => {
    globalIntensity = intensity;
  }, [intensity]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let dpr = 1;
    let width = 0;
    let height = 0;
    let rafId: number | null = null;
    let lastTs = 0;
    let hidden = document.visibilityState === 'hidden';

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const step = (ts: number) => {
      if (hidden) {
        rafId = null;
        return;
      }
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;

      ctx.clearRect(0, 0, width, height);
      let aliveCount = 0;

      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = pool[i];
        if (!p.active) continue;

        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          continue;
        }
        aliveCount++;
        if (p.age < 0) continue;

        const t = p.age / p.life;
        const easeOut = 1 - Math.pow(1 - t, 3);
        const rgb = hexToRgb(p.color);

        if (p.kind === 'ripple') {
          const rad = p.r + (p.maxR - p.r) * easeOut;
          const a = p.alpha * (1 - t);
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
          ctx.lineWidth = Math.max(1, 2.4 * (1 - t * 0.65));
          ctx.stroke();

          // Subtle glossy meniscus fill on early frames
          if (t < 0.55) {
            const fillA = a * 0.22 * (1 - t / 0.55);
            ctx.fillStyle = `rgba(${rgb}, ${fillA.toFixed(3)})`;
            ctx.fill();
          }
        } else {
          p.vy += 380 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const a = p.alpha * (1 - t);
          const rad = Math.max(0.8, p.r * (1 - t * 0.55));
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
          ctx.fill();

          // Specular highlight dot on droplet
          if (rad > 1.8) {
            ctx.beginPath();
            ctx.arc(p.x - rad * 0.28, p.y - rad * 0.28, rad * 0.32, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${(a * 0.85).toFixed(3)})`;
            ctx.fill();
          }
        }
      }

      if (aliveCount > 0) {
        rafId = requestAnimationFrame(step);
      } else {
        rafId = null;
        lastTs = 0;
        ctx.clearRect(0, 0, width, height);
      }
    };

    const wake = () => {
      if (hidden || rafId !== null) return;
      lastTs = 0;
      rafId = requestAnimationFrame(step);
    };
    globalWake = wake;

    const onPointerDown = (e: PointerEvent) => {
      if (globalIntensity === 'hemat' || hidden) return;
      const accent =
        document.documentElement.style.getPropertyValue('--kk-accent-ripple').trim() ||
        (document.documentElement.classList.contains('dark') ? '#7BA4FF' : '#0047FF');
      emitWaterRipple(e.clientX, e.clientY, accent, e.pointerType === 'touch' ? 1.05 : 0.88);
    };

    const onVisChange = () => {
      hidden = document.visibilityState === 'hidden';
      if (hidden && rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!hidden) {
        wake();
      }
    };

    let lastW = window.innerWidth;
    const onResize = () => {
      if (Math.abs(window.innerWidth - lastW) < 2) return;
      lastW = window.innerWidth;
      resize();
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      globalWake = null;
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[92] pointer-events-none select-none"
    />
  );
};
