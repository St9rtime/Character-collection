import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { hexWithAlpha } from '../lib/imageUtils';
import type { MenuId } from '../types';

const MENU_PALETTES: Record<MenuId, [string, string, string]> = {
  beranda: ['#0047FF', '#FF6B1A', '#2BB673'],
  koleksi: ['#0047FF', '#38BDF8', '#6366F1'],
  tambah: ['#2BB673', '#0EA5E9', '#10B981'],
  favorit: ['#FF4D79', '#FF9F1C', '#F43F5E'],
  folder: ['#F59E0B', '#FB7185', '#0EA5E9'],
  tinggi: ['#0EA5E9', '#0047FF', '#14B8A6'],
  statistik: ['#7C3AED', '#0047FF', '#EC4899'],
  hubungan: ['#EC4899', '#8B5CF6', '#06B6D4'],
  galeri: ['#14B8A6', '#3B82F6', '#F97316'],
  linimasa: ['#6366F1', '#0EA5E9', '#2BB673'],
  game: ['#FF6B1A', '#8B5CF6', '#FACC15'],
  pencapaian: ['#F59E0B', '#2BB673', '#0047FF'],
  tier: ['#EF4444', '#F59E0B', '#0047FF'],
  buruan: ['#FF6B1A', '#EF4444', '#6366F1'],
  pengaturan: ['#64748B', '#0047FF', '#2BB673'],
};

/**
 * Slowly drifting ambient colorful background layer so Liquid Glass blur,
 * saturation, and rim highlights visibly react to the active menu or character.
 * Caps at 3 GPU radial orbs and pauses when tab is hidden or detail overlay covers the stage.
 */
export const AmbientBackground: React.FC = () => {
  const {
    settings,
    activeMenu,
    selectedCharId,
    quickPreviewCharId,
    searchOpen,
    selectedFandomId,
    characters,
    fandoms,
  } = useApp();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const onVis = () => setHidden(document.visibilityState === 'hidden');
    onVis();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const hasCoveringOverlay = Boolean(selectedCharId || quickPreviewCharId || searchOpen);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('kk-sheet-open', hasCoveringOverlay);
    return () => {
      document.documentElement.classList.remove('kk-sheet-open');
    };
  }, [hasCoveringOverlay]);

  const palette = useMemo<[string, string, string]>(() => {
    if (selectedCharId) {
      const ch = characters.find((c) => c.id === selectedCharId);
      if (ch?.themeColor) {
        return [ch.themeColor, '#0047FF', '#FF6B1A'];
      }
    }
    if (activeMenu === 'koleksi' && selectedFandomId && selectedFandomId !== 'all') {
      const fm = fandoms.find((f) => f.id === selectedFandomId);
      if (fm?.color) {
        return [fm.color, '#0EA5E9', '#FF6B1A'];
      }
    }
    return MENU_PALETTES[activeMenu] || MENU_PALETTES.beranda;
  }, [activeMenu, selectedCharId, selectedFandomId, characters, fandoms]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.style.setProperty(
      '--kk-universe-shadow',
      hexWithAlpha(palette[0] || '#0047FF', 0.22)
    );
  }, [palette]);

  const isAnimated =
    settings.animationsEnabled &&
    settings.motionIntensity !== 'hemat' &&
    !hidden &&
    !hasCoveringOverlay;
  const isRamai = settings.motionIntensity === 'ramai';
  const isHemat = !settings.animationsEnabled || settings.motionIntensity === 'hemat';
  const isFps30 = settings.targetFps === 30;
  const layerRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isAnimated || isFps30) return;
    let rafId: number | null = null;
    let nextX = 0;
    let nextY = 0;
    const onMove = (e: PointerEvent) => {
      if (document.documentElement.classList.contains('kk-startup-locked')) return;
      nextX = ((e.clientX / Math.max(1, window.innerWidth)) - 0.5) * (isRamai ? 26 : 14);
      nextY = ((e.clientY / Math.max(1, window.innerHeight)) - 0.5) * (isRamai ? 22 : 12);
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (layerRef.current) {
          layerRef.current.style.transform = `translate3d(${nextX.toFixed(1)}px, ${nextY.toFixed(1)}px, 0)`;
        }
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [isAnimated, isFps30, isRamai]);

  const [c1, c2, c3] = palette;

  if (isHemat) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
        style={{
          background: `radial-gradient(circle at 12% 8%, ${hexWithAlpha(c1, 0.09)}, transparent 46%), radial-gradient(circle at 90% 85%, ${hexWithAlpha(c3, 0.09)}, transparent 46%)`,
          transition: 'background 500ms ease',
        }}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      style={{ contain: 'strict', transform: 'translateZ(0)' }}
    >
      <div
        ref={layerRef}
        className="w-full h-full relative transition-transform duration-700 ease-out"
      >
        {/* Max 3 lightweight radial orbs (2 in 30 FPS mode) following active menu / character colors */}
        <div
          className={`absolute -top-28 -left-24 w-[50vw] max-w-[560px] aspect-square rounded-full ${
            isAnimated ? 'ambient-drift-a' : ''
          }`}
          style={{
            background: `radial-gradient(circle at 40% 40%, ${hexWithAlpha(c1, isFps30 ? 0.24 : 0.34)}, ${hexWithAlpha(c1, 0)} 68%)`,
            opacity: isFps30 ? 0.65 : isRamai ? 1 : 0.56,
            animationDuration: isFps30 ? '28s' : isRamai ? '13s' : '24s',
            transition: 'background 650ms ease, opacity 350ms ease',
          }}
        />
        <div
          className={`absolute top-[16%] -right-28 w-[46vw] max-w-[520px] aspect-square rounded-full ${
            isAnimated ? 'ambient-drift-b' : ''
          }`}
          style={{
            background: `radial-gradient(circle at 55% 45%, ${hexWithAlpha(c2, isFps30 ? 0.22 : 0.32)}, ${hexWithAlpha(c2, 0)} 68%)`,
            opacity: isFps30 ? 0.6 : isRamai ? 1 : 0.5,
            animationDuration: isFps30 ? '32s' : isRamai ? '16s' : '28s',
            transition: 'background 650ms ease, opacity 350ms ease',
          }}
        />
        {!isFps30 && (
          <div
            className={`absolute -bottom-32 left-[20%] w-[54vw] max-w-[600px] aspect-square rounded-full ${
              isAnimated ? 'ambient-drift-c' : ''
            }`}
            style={{
              background: `radial-gradient(circle at 50% 50%, ${hexWithAlpha(c3, 0.28)}, ${hexWithAlpha(c3, 0)} 70%)`,
              opacity: isRamai ? 1 : 0.48,
              animationDuration: isRamai ? '18s' : '30s',
              transition: 'background 650ms ease, opacity 350ms ease',
            }}
          />
        )}
      </div>
    </div>
  );
};
