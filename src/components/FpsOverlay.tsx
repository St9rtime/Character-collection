import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { subscribeFpsTelemetry } from '../lib/frameLoop';

const FPS_POS_KEY = 'kk-fps-overlay-pos-v1';

function clampPos(x: number, y: number, w: number, h: number) {
  if (typeof window === 'undefined') return { x, y };
  const maxX = Math.max(8, window.innerWidth - w - 8);
  const maxY = Math.max(8, window.innerHeight - h - 8);
  return {
    x: Math.max(8, Math.min(maxX, x)),
    y: Math.max(8, Math.min(maxY, y)),
  };
}

/**
 * Optional draggable mini FPS counter overlay for performance testing (off by default).
 * Driven strictly by the single centralized RAF loop in src/lib/frameLoop.ts.
 */
export const FpsOverlay: React.FC = () => {
  const { settings } = useApp();
  const [stats, setStats] = useState<{ fps: number; ms: number }>({
    fps: settings.targetFps || 60,
    ms: 16.7,
  });

  const badgeRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 12, y: 12 };
    try {
      const raw = window.localStorage.getItem(FPS_POS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          return clampPos(parsed.x, parsed.y, 185, 30);
        }
      }
    } catch {
      // ignore storage errors
    }
    return {
      x: window.innerWidth < 1024 ? 12 : Math.max(12, window.innerWidth - 198),
      y: window.innerWidth < 1024 ? Math.max(72, window.innerHeight - 138) : 12,
    };
  });

  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    w: number;
    h: number;
  } | null>(null);
  const livePosRef = useRef(pos);
  livePosRef.current = pos;
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!settings.showFpsCounter) return;
    return subscribeFpsTelemetry((fps, ms) => {
      setStats({ fps, ms });
    });
  }, [settings.showFpsCounter]);

  useEffect(() => {
    if (!settings.showFpsCounter) return;
    let lastWidth = window.innerWidth;
    const onResize = () => {
      if (window.innerWidth === lastWidth) return;
      lastWidth = window.innerWidth;
      const el = badgeRef.current;
      const w = el?.offsetWidth || 185;
      const h = el?.offsetHeight || 30;
      setPos((prev) => clampPos(prev.x, prev.y, w, h));
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.removeEventListener('resize', onResize);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [settings.showFpsCounter]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const el = badgeRef.current;
    if (!el) return;
    el.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: livePosRef.current.x,
      origY: livePosRef.current.y,
      w: el.offsetWidth || 185,
      h: el.offsetHeight || 30,
    };
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const next = clampPos(
      d.origX + (e.clientX - d.startClientX),
      d.origY + (e.clientY - d.startClientY),
      d.w,
      d.h
    );
    livePosRef.current = next;
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (badgeRef.current) {
        badgeRef.current.style.transform = `translate3d(${livePosRef.current.x}px, ${livePosRef.current.y}px, 0)`;
      }
    });
  }, []);

  const handlePointerEnd = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const finalPos = clampPos(livePosRef.current.x, livePosRef.current.y, d.w, d.h);
    setPos(finalPos);
    try {
      window.localStorage.setItem(FPS_POS_KEY, JSON.stringify(finalPos));
    } catch {
      // ignore storage errors
    }
  }, []);

  if (!settings.showFpsCounter) return null;

  const target = settings.targetFps === 30 ? 30 : 60;
  const healthy = stats.fps >= target * 0.85;
  const warn = !healthy && stats.fps >= target * 0.6;
  const dotClass = healthy ? 'bg-emerald-400' : warn ? 'bg-amber-400' : 'bg-rose-500';

  return (
    <div
      ref={badgeRef}
      aria-live="off"
      data-no-ptr="true"
      title="Geser penghitung FPS"
      onTouchStart={(e) => e.stopPropagation()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }}
      className="fixed top-0 left-0 z-[95] pointer-events-auto cursor-grab active:cursor-grabbing touch-none select-none flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#111318]/90 text-white border border-white/15 shadow-lg text-[11px] font-mono tabular-nums"
    >
      <span className={`w-2 h-2 rounded-full ${dotClass}`} />
      <span className="font-bold">JS {stats.fps}/{target}</span>
      <span className="text-white/60">{stats.ms}ms</span>
      <span className="text-white/45 text-[10px]">· CSS layar</span>
    </div>
  );
};
