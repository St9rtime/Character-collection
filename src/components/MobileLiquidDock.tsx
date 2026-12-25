import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, type Transition } from 'motion/react';
import {
  Award,
  BarChart3,
  Clock,
  Crosshair,
  FolderOpen,
  Gamepad2,
  Globe2,
  Grid2x2,
  Heart,
  Home,
  Images,
  Layers,
  Menu,
  Network,
  Plus,
  Ruler,
  Settings,
  UserPlus,
} from 'lucide-react';
import { DEFAULT_DOCK_SLOTS, MENU_META, type MenuId } from '../types';
import { useApp } from '../context/AppContext';
import { useLiquidOS } from '../context/LiquidOSContext';
import { Glass } from './Glass';
import { SPRING_GLASS } from '../lib/motionPresets';
import { playTick } from '../lib/sound';

export type TambahSubAction = 'karakter' | 'universe' | 'folder' | 'buruan';

interface MobileLiquidDockProps {
  activeMenu: MenuId;
  visibleMenus: { id: MenuId }[];
  barsHidden: boolean;
  drawerOpen: boolean;
  isHemat: boolean;
  barTransition: Transition;
  onNavigate: (menu: MenuId) => void;
  onOpenMenu: () => void;
  onSelectTambahSubAction: (action: TambahSubAction) => void;
}

const DOCK_ICONS: Record<MenuId, React.ComponentType<{ size?: number; className?: string }>> = {
  beranda: Home,
  koleksi: Grid2x2,
  tambah: Plus,
  favorit: Heart,
  folder: FolderOpen,
  tinggi: Ruler,
  statistik: BarChart3,
  hubungan: Network,
  galeri: Images,
  linimasa: Clock,
  game: Gamepad2,
  pencapaian: Award,
  tier: Layers,
  buruan: Crosshair,
  pengaturan: Settings,
};

const TAMBAH_SLOT_FALLBACK: MenuId = 'tambah';

const TAMBAH_SUB_ITEMS: {
  id: TambahSubAction;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}[] = [
  { id: 'karakter', label: 'Karakter', icon: UserPlus },
  { id: 'universe', label: 'Universe', icon: Globe2 },
  { id: 'folder', label: 'Folder', icon: FolderOpen },
  { id: 'buruan', label: 'Target buruan', icon: Crosshair },
];

function vibratePulse(ms: number) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch {
      // ignore
    }
  }
}

export const MobileLiquidDock: React.FC<MobileLiquidDockProps> = ({
  activeMenu,
  visibleMenus,
  barsHidden,
  drawerOpen,
  isHemat,
  barTransition,
  onNavigate,
  onOpenMenu,
  onSelectTambahSubAction,
}) => {
  const { settings } = useApp();
  const { draggingItem, hoveredDockSlot, jiggleMode } = useLiquidOS();
  const isMenuDropActive = draggingItem?.kind === 'menu';

  const dockSlots = useMemo<{ id: MenuId | 'menu'; label: string }[]>(() => {
    const custom =
      settings.dockSlots?.length === 4 ? settings.dockSlots : DEFAULT_DOCK_SLOTS;
    return [
      ...custom.map((id) => ({ id, label: MENU_META[id]?.shortLabel || id })),
      { id: 'menu' as const, label: 'Menu' },
    ];
  }, [settings.dockSlots]);

  // -1 means active page is a sub-page not pinned in the dock (prevents stray blue bubble edge on Menu button — Bug C6)
  const dockSlotIndex = useMemo(() => {
    return dockSlots.findIndex((s) => s.id === activeMenu);
  }, [activeMenu, dockSlots]);
  const bubbleVisible = dockSlotIndex >= 0;

  const barWrapRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const bubbleBodyRef = useRef<HTMLDivElement>(null);
  const slotContentRefs = useRef<(HTMLDivElement | null)[]>([]);
  const subItemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const [scrubState, setScrubState] = useState<{
    active: boolean;
    slotIdx: number;
    cancelled: boolean;
    subPanel: 'tambah' | 'menu' | null;
    hoveredSubId: string | null;
  }>({
    active: false,
    slotIdx: dockSlotIndex,
    cancelled: false,
    subPanel: null,
    hoveredSubId: null,
  });

  // Live rAF pointer refs (zero per-frame React state updates)
  const gestureRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    startSlotIdx: number;
    downAt: number;
    holdTimer: number | null;
    isHolding: boolean;
    currentIdx: number;
    cancelled: boolean;
    subPanel: 'tambah' | 'menu' | null;
    hoveredSubId: string | null;
    rafId: number | null;
    bubblePx: number;
    velX: number;
    stretchX: number;
    stretchY: number;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    curX: 0,
    curY: 0,
    startSlotIdx: dockSlotIndex,
    downAt: 0,
    holdTimer: null,
    isHolding: false,
    currentIdx: dockSlotIndex,
    cancelled: false,
    subPanel: null,
    hoveredSubId: null,
    rafId: null,
    bubblePx: 0,
    velX: 0,
    stretchX: 1,
    stretchY: 1,
  });

  const resetSlotScales = useCallback(() => {
    slotContentRefs.current.forEach((el) => {
      if (!el) return;
      el.style.transform = '';
      el.style.color = '';
    });
  }, []);

  const stopRaf = useCallback(() => {
    const g = gestureRef.current;
    if (g.rafId !== null) {
      cancelAnimationFrame(g.rafId);
      g.rafId = null;
    }
    if (g.holdTimer !== null) {
      window.clearTimeout(g.holdTimer);
      g.holdTimer = null;
    }
    document.documentElement.classList.remove('kk-nav-scrubbing');
    resetSlotScales();
    if (bubbleBodyRef.current) {
      bubbleBodyRef.current.style.transform = '';
      bubbleBodyRef.current.style.opacity = '';
    }
    if (barWrapRef.current) {
      barWrapRef.current.style.transform = '';
    }
  }, [resetSlotScales]);

  useEffect(() => {
    return () => {
      stopRaf();
    };
  }, [stopRaf]);

  const applyIdleBubblePosition = useCallback((slotIdx: number, instant = false) => {
    const grid = gridRef.current;
    const bubble = bubbleRef.current;
    if (!grid || !bubble) return;
    if (slotIdx < 0) {
      bubble.style.opacity = '0';
      return;
    }
    const slotW = grid.clientWidth / dockSlots.length;
    if (slotW <= 0) return;
    const x = slotIdx * slotW;
    gestureRef.current.bubblePx = x;
    bubble.style.opacity = '1';
    bubble.style.transition =
      instant || isHemat
        ? 'none'
        : 'transform 320ms cubic-bezier(0.22, 1.16, 0.36, 1), opacity 160ms ease';
    bubble.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
  }, [isHemat, dockSlots.length]);

  useEffect(() => {
    if (!gestureRef.current.isHolding) {
      applyIdleBubblePosition(dockSlotIndex);
    }
  }, [dockSlotIndex, applyIdleBubblePosition]);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const ro = new ResizeObserver(() => {
      if (!gestureRef.current.isHolding) {
        applyIdleBubblePosition(dockSlotIndex, true);
      }
    });
    ro.observe(grid);
    return () => ro.disconnect();
  }, [dockSlotIndex, applyIdleBubblePosition]);

  const updateSubHover = useCallback((clientX: number, clientY: number) => {
    const g = gestureRef.current;
    if (!g.subPanel) {
      if (g.hoveredSubId !== null) {
        g.hoveredSubId = null;
        setScrubState((prev) => (prev.hoveredSubId === null ? prev : { ...prev, hoveredSubId: null }));
      }
      return;
    }
    let hitId: string | null = null;
    subItemRefs.current.forEach((btn, id) => {
      const r = btn.getBoundingClientRect();
      if (clientX >= r.left - 6 && clientX <= r.right + 6 && clientY >= r.top - 6 && clientY <= r.bottom + 6) {
        hitId = id;
      }
    });
    if (hitId !== g.hoveredSubId) {
      g.hoveredSubId = hitId;
      if (hitId !== null) {
        playTick();
        vibratePulse(5);
      }
      setScrubState((prev) => (prev.hoveredSubId === hitId ? prev : { ...prev, hoveredSubId: hitId }));
    }
  }, []);

  const tickScrubFrame = useCallback(() => {
    const g = gestureRef.current;
    const grid = gridRef.current;
    const bubble = bubbleRef.current;
    const body = bubbleBodyRef.current;
    const barWrap = barWrapRef.current;

    if (!g.isHolding || !grid || !bubble || !body) {
      g.rafId = null;
      return;
    }

    const rect = grid.getBoundingClientRect();
    const slotW = rect.width / dockSlots.length;
    const maxBubbleX = Math.max(0, rect.width - slotW);

    // Check outside bounds
    const inBarY = g.curY >= rect.top - 26 && g.curY <= rect.bottom + 36;
    const inBarX = g.curX >= rect.left - 24 && g.curX <= rect.right + 24;

    // Detect slide upward on Tambah slot or Menu slot (idx 4)
    const isTambahSlot = dockSlots[g.currentIdx]?.id === TAMBAH_SLOT_FALLBACK;
    if (!g.subPanel && (isTambahSlot || g.currentIdx === 4) && g.curY < rect.top - 16) {
      const panelKind = isTambahSlot ? 'tambah' : 'menu';
      g.subPanel = panelKind;
      g.cancelled = false;
      vibratePulse(6);
      setScrubState((prev) => ({
        ...prev,
        subPanel: panelKind,
        cancelled: false,
      }));
    } else if (g.subPanel && g.curY >= rect.top - 4 && inBarX) {
      // Finger slid back down into the dock bar
      g.subPanel = null;
      g.hoveredSubId = null;
      setScrubState((prev) => ({ ...prev, subPanel: null, hoveredSubId: null }));
    }

    if (g.subPanel) {
      updateSubHover(g.curX, g.curY);
      const isTooFarAbove = g.curY < rect.top - 420 || !inBarX;
      if (isTooFarAbove !== g.cancelled) {
        g.cancelled = isTooFarAbove;
        setScrubState((prev) => ({ ...prev, cancelled: isTooFarAbove }));
      }
      body.style.transform = g.hoveredSubId ? 'scale(0.92)' : 'scale(1.1)';
      body.style.opacity = g.hoveredSubId ? '0.65' : '0.9';
    } else {
      const cancelledNow = !inBarY || !inBarX;
      if (cancelledNow !== g.cancelled) {
        g.cancelled = cancelledNow;
        setScrubState((prev) => ({ ...prev, cancelled: cancelledNow }));
      }

      if (!cancelledNow && slotW > 0) {
        const localX = g.curX - rect.left - slotW / 2;
        const clampedX = Math.max(-10, Math.min(maxBubbleX + 10, localX));
        const dx = clampedX - g.bubblePx;
        g.bubblePx = g.bubblePx + dx * 0.42;
        g.velX = g.velX * 0.55 + dx * 0.45;

        const speedRatio = Math.min(1, Math.abs(g.velX) / 14);
        const targetStretchX = 1 + speedRatio * 0.25; // max scaleX 1.25
        const targetStretchY = 1 - speedRatio * 0.10; // min scaleY 0.90
        g.stretchX = g.stretchX + (targetStretchX - g.stretchX) * 0.35;
        g.stretchY = g.stretchY + (targetStretchY - g.stretchY) * 0.35;

        bubble.style.opacity = '1';
        bubble.style.transition = 'none';
        bubble.style.transform = `translate3d(${g.bubblePx.toFixed(2)}px, 0, 0)`;

        const liftScale = 1.18;
        body.style.opacity = '1';
        body.style.transform = `translate3d(0, -3px, 0) scale(${(liftScale * g.stretchX).toFixed(3)}, ${(liftScale * g.stretchY).toFixed(3)})`;

        if (barWrap) {
          barWrap.style.transition = 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)';
          barWrap.style.transform = 'scale(1.03)';
        }

        // Lens zoom & active highlight on slot icons/labels under bubble center
        const bubbleCenter = g.bubblePx + slotW / 2;
        const nearestIdx = Math.max(
          0,
          Math.min(dockSlots.length - 1, Math.floor(bubbleCenter / slotW))
        );
        if (nearestIdx !== g.currentIdx) {
          g.currentIdx = nearestIdx;
          playTick();
          vibratePulse(5);
          setScrubState((prev) =>
            prev.slotIdx === nearestIdx ? prev : { ...prev, slotIdx: nearestIdx }
          );
        }

        slotContentRefs.current.forEach((el, idx) => {
          if (!el) return;
          const slotCenter = (idx + 0.5) * slotW;
          const dist = Math.abs(bubbleCenter - slotCenter);
          const prox = Math.max(0, 1 - dist / (slotW * 0.95));
          const lensScale = 1 + prox * 0.18;
          el.style.transform = `translate3d(0, ${(-prox * 2).toFixed(2)}px, 0) scale(${lensScale.toFixed(3)})`;
          if (prox > 0.55) {
            el.style.color = 'var(--kk-dock-active, #0047FF)';
          } else {
            el.style.color = '';
          }
        });
      } else {
        // Outside bar: shrink bubble subtly to signal cancel
        body.style.opacity = '0.42';
        body.style.transform = 'scale(0.88)';
        if (barWrap) {
          barWrap.style.transform = 'scale(1)';
        }
        resetSlotScales();
      }
    }

    g.rafId = requestAnimationFrame(tickScrubFrame);
  }, [resetSlotScales, updateSubHover, dockSlots]);

  const enterHoldMode = useCallback(() => {
    const g = gestureRef.current;
    if (g.pointerId === null || g.isHolding) return;
    g.isHolding = true;
    g.cancelled = false;
    g.subPanel = null;
    g.hoveredSubId = null;

    const grid = gridRef.current;
    if (grid) {
      const slotW = grid.clientWidth / dockSlots.length;
      g.bubblePx = Math.max(0, g.currentIdx) * slotW;
    }

    document.documentElement.classList.add('kk-nav-scrubbing');
    vibratePulse(8);
    setScrubState({
      active: true,
      slotIdx: g.currentIdx,
      cancelled: false,
      subPanel: null,
      hoveredSubId: null,
    });

    g.rafId = requestAnimationFrame(tickScrubFrame);
  }, [tickScrubFrame, dockSlots.length]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (barsHidden || drawerOpen || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const grid = gridRef.current;
    if (!grid) return;

    try {
      grid.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture fails
    }

    const rect = grid.getBoundingClientRect();
    const slotW = rect.width / dockSlots.length;
    const hitIdx = Math.max(
      0,
      Math.min(dockSlots.length - 1, Math.floor((e.clientX - rect.left) / slotW))
    );

    const g = gestureRef.current;
    stopRaf();
    g.pointerId = e.pointerId;
    g.startX = e.clientX;
    g.startY = e.clientY;
    g.curX = e.clientX;
    g.curY = e.clientY;
    g.startSlotIdx = dockSlotIndex;
    g.currentIdx = hitIdx;
    g.downAt = performance.now();
    g.isHolding = false;
    g.cancelled = false;
    g.subPanel = null;
    g.hoveredSubId = null;
    g.velX = 0;
    g.stretchX = 1;
    g.stretchY = 1;

    if (!isHemat) {
      g.holdTimer = window.setTimeout(enterHoldMode, 180);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.pointerId !== e.pointerId) return;
    g.curX = e.clientX;
    g.curY = e.clientY;

    if (!g.isHolding && !isHemat) {
      const dx = g.curX - g.startX;
      const dy = g.curY - g.startY;
      // Scrub immediately if finger moves > 10px horizontally or slides up over Tambah/Menu
      if (Math.abs(dx) > 10 || (dy < -16 && (g.currentIdx === 2 || g.currentIdx === 4))) {
        if (g.holdTimer !== null) {
          window.clearTimeout(g.holdTimer);
          g.holdTimer = null;
        }
        enterHoldMode();
      }
    }
  };

  const finishGesture = (e: React.PointerEvent<HTMLDivElement>, abort = false) => {
    const g = gestureRef.current;
    if (g.pointerId !== e.pointerId) return;
    const grid = gridRef.current;
    if (grid) {
      try {
        if (grid.hasPointerCapture(e.pointerId)) {
          grid.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }

    const wasHolding = g.isHolding;
    const targetSub = g.subPanel;
    const hoveredSub = g.hoveredSubId;
    const cancelled = abort || g.cancelled;
    const targetSlot = dockSlots[g.currentIdx] || dockSlots[4];

    g.pointerId = null;
    g.isHolding = false;
    g.subPanel = null;
    g.hoveredSubId = null;
    g.cancelled = false;
    stopRaf();

    setScrubState({
      active: false,
      slotIdx: dockSlotIndex,
      cancelled: false,
      subPanel: null,
      hoveredSubId: null,
    });

    if (cancelled) {
      applyIdleBubblePosition(dockSlotIndex);
      return;
    }

    if (wasHolding && targetSub) {
      applyIdleBubblePosition(dockSlotIndex);
      if (hoveredSub) {
        if (targetSub === 'tambah') {
          onSelectTambahSubAction(hoveredSub as TambahSubAction);
        } else {
          onNavigate(hoveredSub as MenuId);
        }
      }
      return;
    }

    // Either instant tap (<180ms) or hold+scrub release inside dock bar
    if (targetSlot.id === 'menu') {
      applyIdleBubblePosition(dockSlotIndex);
      onOpenMenu();
    } else {
      applyIdleBubblePosition(g.currentIdx);
      onNavigate(targetSlot.id);
    }
  };

  const subMenuEntries = useMemo(() => {
    if (scrubState.subPanel === 'tambah') return [];
    return visibleMenus.slice(0, 8);
  }, [scrubState.subPanel, visibleMenus]);

  return (
    <motion.div
      initial={false}
      animate={{ y: barsHidden ? 118 : 0, opacity: barsHidden ? 0 : 1 }}
      transition={barTransition}
      className={`lg:hidden fixed bottom-0 left-0 right-0 pointer-events-none ${
        isMenuDropActive ? 'z-[72]' : 'z-40'
      }`}
      style={!isHemat ? ({ viewTransitionName: 'kk-nav' } as React.CSSProperties) : undefined}
    >
      {/* Contrast fade scrim behind bottom bar so underlying page text stays >= 4.5:1 clean */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 left-0 right-0 h-28 bg-gradient-to-t from-[#F7F9FC]/92 via-[#F7F9FC]/55 to-transparent dark:from-[#101218]/92 dark:via-[#101218]/55 dark:to-transparent"
      />

      {/* Hold-and-slide-up subpanel from Tambah or Menu */}
      <AnimatePresence>
        {scrubState.active && scrubState.subPanel && (
          <motion.div
            key={`dock-subpanel-${scrubState.subPanel}`}
            initial={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.48, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.55, y: 16 }}
            transition={isHemat ? { duration: 0.08 } : SPRING_GLASS}
            style={{
              transformOrigin: scrubState.subPanel === 'tambah' ? '50% 100%' : '86% 100%',
            }}
            className={`relative z-50 px-3 mb-2.5 flex ${
              scrubState.subPanel === 'tambah' ? 'justify-center' : 'justify-end'
            } pointer-events-none`}
          >
            <Glass
              variant="heavy"
              glare={!isHemat}
              className={`rounded-3xl p-2 ${
                scrubState.subPanel === 'tambah' ? 'w-56' : 'w-[84vw] max-w-xs'
              }`}
            >
              <div className="px-2.5 pt-1 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0047FF] dark:text-[#7BA4FF]">
                {scrubState.subPanel === 'tambah' ? 'Buat Cepat' : 'Geser ke Menu'}
              </div>

              {scrubState.subPanel === 'tambah' ? (
                <div className="space-y-1">
                  {TAMBAH_SUB_ITEMS.map((item, idx) => {
                    const SubIcon = item.icon;
                    const hovered = scrubState.hoveredSubId === item.id;
                    return (
                      <motion.button
                        key={item.id}
                        ref={(el) => {
                          if (el) subItemRefs.current.set(item.id, el);
                          else subItemRefs.current.delete(item.id);
                        }}
                        type="button"
                        initial={isHemat ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18, delay: idx * 0.025 }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-left text-xs font-bold transition-colors ${
                          hovered
                            ? 'bg-[#0047FF] text-white shadow-md scale-[1.02]'
                            : 'text-[#111318] dark:text-white bg-[#111318]/[0.04] dark:bg-white/[0.06]'
                        }`}
                      >
                        <SubIcon size={15} className={hovered ? 'text-white' : 'text-[#0047FF] dark:text-[#7BA4FF]'} />
                        <span className="truncate">{item.label}</span>
                      </motion.button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {subMenuEntries.map((pref, idx) => {
                    const MIcon = DOCK_ICONS[pref.id];
                    const meta = MENU_META[pref.id];
                    const hovered = scrubState.hoveredSubId === pref.id;
                    return (
                      <motion.button
                        key={pref.id}
                        ref={(el) => {
                          if (el) subItemRefs.current.set(pref.id, el);
                          else subItemRefs.current.delete(pref.id);
                        }}
                        type="button"
                        initial={isHemat ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18, delay: idx * 0.025 }}
                        className={`flex items-center gap-2 px-2.5 py-2.5 rounded-2xl text-left text-xs font-bold transition-colors ${
                          hovered
                            ? 'bg-[#0047FF] text-white shadow-md scale-[1.02]'
                            : 'text-[#111318] dark:text-white bg-[#111318]/[0.04] dark:bg-white/[0.06]'
                        }`}
                      >
                        <MIcon size={14} className={hovered ? 'text-white' : 'text-[#0047FF] dark:text-[#7BA4FF]'} />
                        <span className="truncate">{meta.shortLabel}</span>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </Glass>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Dock Bar */}
      <div className="relative z-40 px-3 pb-[calc(0.65rem+env(safe-area-inset-bottom))]">
        <div
          ref={barWrapRef}
          className="origin-center transition-transform duration-150 will-change-transform"
        >
          <Glass
            variant="bar"
            refract={!isHemat && !barsHidden}
            glare={!isHemat}
            moving={drawerOpen}
            className={`${barsHidden ? 'pointer-events-none' : 'pointer-events-auto'} h-[64px] p-1.5 rounded-[26px] select-none touch-none`}
            style={{ WebkitTouchCallout: 'none', userSelect: 'none', touchAction: 'none' }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div
              ref={gridRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={(e) => finishGesture(e, false)}
              onPointerCancel={(e) => finishGesture(e, true)}
              className="relative w-full h-full grid grid-cols-5 items-center touch-none select-none"
              style={{ touchAction: 'none', WebkitTouchCallout: 'none', userSelect: 'none' }}
              role="tablist"
              aria-label="Navigasi bawah"
            >
              {/* Floating Liquid Glass Bubble Indicator — hidden cleanly when on non-dock sub-page (fixes Bug C6) */}
              <div
                ref={bubbleRef}
                aria-hidden="true"
                style={{ opacity: bubbleVisible || scrubState.active ? 1 : 0 }}
                className="pointer-events-none absolute top-0 bottom-0 left-0 w-1/5 flex items-center justify-center z-0 will-change-transform transition-opacity duration-150"
              >
                <div
                  ref={bubbleBodyRef}
                  className="w-full h-full rounded-[20px] kk-glass-bubble kk-bg-blur will-change-transform transition-[opacity,background-color] duration-150"
                />
              </div>

              {dockSlots.map((slot, idx) => {
                const isMenu = slot.id === 'menu';
                const Icon = isMenu ? Menu : DOCK_ICONS[slot.id as MenuId];
                const isActive = scrubState.active
                  ? scrubState.slotIdx === idx && !scrubState.cancelled
                  : isMenu
                    ? dockSlotIndex < 0
                    : dockSlotIndex === idx;
                const isDropHover = !isMenu && hoveredDockSlot === idx;

                return (
                  <div
                    key={`${slot.id}-${idx}`}
                    role="tab"
                    aria-selected={isActive}
                    data-dock-drop-slot={!isMenu ? idx : undefined}
                    className={`relative z-10 flex flex-col items-center justify-center h-full rounded-[20px] select-none transition-all duration-150 ${
                      isDropHover
                        ? 'kk-dock-drop-hover text-[#0047FF] dark:text-[#7BA4FF]'
                        : isActive
                          ? 'text-[var(--kk-dock-active,#0047FF)]'
                          : 'text-[#111318]/72 dark:text-white/72'
                    } ${jiggleMode && !isMenu && !isHemat ? 'kk-jiggle' : ''} ${
                      isMenuDropActive && !isMenu ? 'pointer-events-auto' : 'pointer-events-none'
                    }`}
                  >
                    <div
                      ref={(el) => {
                        slotContentRefs.current[idx] = el;
                      }}
                      className="flex flex-col items-center justify-center transition-transform duration-150 will-change-transform"
                    >
                      <Icon size={20} />
                      <span
                        className={`text-[10px] mt-0.5 leading-none truncate max-w-full px-1 ${
                          isActive ? 'font-extrabold' : 'font-semibold'
                        }`}
                      >
                        {slot.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Glass>
        </div>
      </div>
    </motion.div>
  );
};
