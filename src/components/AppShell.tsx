import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
  type PanInfo,
} from 'motion/react';
import {
  ArrowUp,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useLiquidOS } from '../context/LiquidOSContext';
import { DEFAULT_DOCK_SLOTS, MENU_META, type MenuId } from '../types';
import { AmbientBackground } from './AmbientBackground';
import { FpsOverlay } from './FpsOverlay';
import { Glass } from './Glass';
import { LiquidWaveEdge } from './LiquidEffects';
import { MobileLiquidDock, type TambahSubAction } from './MobileLiquidDock';
import { Portal, useBodyScrollLock } from './Portal';
import {
  AnimatedCheckIcon,
  PullToRefresh,
  SafePressButton,
  TactileButton,
  useMotionPrefs,
} from './TactileUI';
import { SPRING_GLASS, scaleTransition } from '../lib/motionPresets';
import {
  playNav,
  playSheetClose,
  playSheetOpen,
  playToggle,
} from '../lib/sound';
import { SCROLL_CONTAINER_ID, registerScrollContainer } from '../lib/scrollContainer';

import {
  Award,
  BarChart3,
  Clock,
  Crosshair,
  FolderOpen,
  Gamepad2,
  Grid2x2,
  Heart,
  Home,
  Images,
  Layers,
  Network,
  Plus,
  Ruler,
  Settings,
} from 'lucide-react';

export const MENU_ICONS: Record<MenuId, React.ComponentType<{ size?: number; className?: string }>> = {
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

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeMenu,
    setActiveMenu,
    selectedFandomId,
    setSelectedFandomId,
    selectedCharId,
    editingCharId,
    startEditCharacter,
    settings,
    updateSettings,
    resetLayoutDefaults,
    toggleThemeWithWave,
    setSearchOpen,
    toasts,
    dismissToast,
    clearToasts,
    characters,
    pushToast,
  } = useApp();
  const { jiggleMode, setJiggleMode, draggingItem, bindLiquidItem } = useLiquidOS();
  const isMenuDropActive = draggingItem?.kind === 'menu';
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerPanelRef = useRef<HTMLDivElement>(null);
  const [searchSpinKey, setSearchSpinKey] = useState(0);
  const [headerCompact, setHeaderCompact] = useState(false);
  const barsHidden = false;
  const [showBackToTop, setShowBackToTop] = useState(false);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const headerTapTimerRef = useRef<number | null>(null);
  const { isHemat, speed } = useMotionPrefs();

  // Drag-reactive bottom sheet corner radius
  const sheetDragY = useMotionValue(0);
  const sheetCornerRadius = useTransform(sheetDragY, [0, 220], [26, 40]);

  const setMainScrollEl = React.useCallback((el: HTMLElement | null) => {
    mainScrollRef.current = el;
    registerScrollContainer(el);
  }, []);

  useBodyScrollLock(drawerOpen);

  const { scrollYProgress } = useScroll({ container: mainScrollRef });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  useEffect(() => {
    const sync = () => {
      const y = mainScrollRef.current ? mainScrollRef.current.scrollTop : 0;
      setHeaderCompact(y > 6);
      setShowBackToTop(y > 420);
    };
    sync();
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(sync);
    });
    return () => cancelAnimationFrame(raf);
  }, [activeMenu, selectedFandomId]);

  useEffect(() => {
    if (drawerOpen) sheetDragY.set(0);
  }, [drawerOpen, sheetDragY]);

  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el) return;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const y = Math.max(0, el.scrollTop);
        if (!isHemat) {
          const specX = 24 + ((Math.sin(y * 0.006) + 1) * 0.5) * 48;
          const specY = 10 + ((Math.cos(y * 0.004) + 1) * 0.5) * 28;
          document.documentElement.style.setProperty('--kk-scroll-spec-x', `${specX.toFixed(1)}%`);
          document.documentElement.style.setProperty('--kk-scroll-spec-y', `${specY.toFixed(1)}%`);
        }
        setHeaderCompact(y > 6);
        setShowBackToTop(y > 420);
        ticking = false;
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [isHemat]);

  const triggerSearch = () => {
    setSearchSpinKey((k) => k + 1);
    setSearchOpen(true);
  };

  const visibleMenus = [...settings.menuPreferences]
    .sort((a, b) => a.order - b.order)
    .filter((m) => m.visible || m.id === 'pengaturan');

  const isDark =
    settings.themeMode === 'dark' ||
    (settings.themeMode === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const handleToggleDark = (e: React.MouseEvent<HTMLButtonElement>) => {
    playToggle(!isDark);
    const rect = e.currentTarget.getBoundingClientRect();
    toggleThemeWithWave({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
  };

  const navigate = (menu: MenuId) => {
    if (menu !== activeMenu || menu === 'koleksi') {
      playNav();
    }
    setActiveMenu(menu);
  };

  const handleTambahSubAction = (action: TambahSubAction) => {
    playNav();
    if (action === 'karakter') {
      startEditCharacter(null);
      return;
    }
    if (action === 'universe') {
      if (activeMenu !== 'koleksi') setActiveMenu('koleksi');
      setSelectedFandomId(null);
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('kk-open-new-fandom'));
      }, 90);
      return;
    }
    if (action === 'folder') {
      if (activeMenu !== 'folder') setActiveMenu('folder');
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('kk-open-new-folder'));
      }, 90);
      return;
    }
    if (action === 'buruan') {
      if (activeMenu !== 'buruan') setActiveMenu('buruan');
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('kk-open-new-hunt'));
      }, 90);
    }
  };

  const openDrawer = () => {
    clearToasts();
    playSheetOpen();
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    playSheetClose();
    setDrawerOpen(false);
  };

  const selectMenuFromDrawer = (menu: MenuId) => {
    playNav();
    setDrawerOpen(false);
    setActiveMenu(menu);
  };

  const reorderMenuPreferences = React.useCallback(
    (dragId: string, overId: string) => {
      if (dragId === overId) return;
      const ordered = [...settings.menuPreferences].sort((a, b) => a.order - b.order);
      const fromIdx = ordered.findIndex((m) => m.id === dragId);
      const toIdx = ordered.findIndex((m) => m.id === overId);
      if (fromIdx < 0 || toIdx < 0) return;
      const [moved] = ordered.splice(fromIdx, 1);
      ordered.splice(toIdx, 0, moved);
      updateSettings({
        menuPreferences: ordered.map((m, idx) => ({ ...m, order: idx })),
      });
    },
    [settings.menuPreferences, updateSettings]
  );

  const assignDockSlot = React.useCallback(
    (slotIdx: number, menuId: MenuId) => {
      const current =
        settings.dockSlots?.length === 4 ? [...settings.dockSlots] : [...DEFAULT_DOCK_SLOTS];
      const existingIdx = current.indexOf(menuId);
      if (existingIdx >= 0 && existingIdx !== slotIdx) {
        current[existingIdx] = current[slotIdx];
      }
      current[slotIdx] = menuId;
      updateSettings({ dockSlots: current });
      pushToast({
        text: `"${MENU_META[menuId].shortLabel}" dipasang di navigasi bawah.`,
        kind: 'success',
      });
    },
    [settings.dockSlots, updateSettings, pushToast]
  );

  const handleDrawerDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 85 || info.velocity.y > 400) {
      closeDrawer();
    } else {
      sheetDragY.set(0);
    }
  };

  const handlePullRefresh = async () => {
    if (activeMenu === 'beranda' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kk-home-shuffle'));
      pushToast({ text: 'Karakter hari ini diacak!', kind: 'success' });
      return;
    }
    pushToast({ text: 'Koleksi disegarkan!', kind: 'success' });
  };

  const activeMeta = MENU_META[activeMenu];
  const mobileHeaderTitle =
    activeMenu === 'beranda'
      ? 'Koleksi Karakter'
      : activeMenu === 'tambah' && editingCharId
        ? 'Edit Karakter'
        : activeMeta.label;

  const barTransition = useMemo(
    () => (isHemat ? { duration: 0.06 } : scaleTransition(SPRING_GLASS, speed)),
    [isHemat, speed]
  );

  const desktopNavTransition = useMemo(
    () => (isHemat ? { duration: 0.08 } : SPRING_GLASS),
    [isHemat]
  );

  const drawerTransition = useMemo(
    () => (isHemat ? { duration: 0.08 } : SPRING_GLASS),
    [isHemat]
  );

  return (
    <div className="h-full w-full overflow-hidden flex bg-[#F7F9FC] dark:bg-[#101218] text-[#111318] dark:text-[#F3F5F8] relative">
      {/* Top Scroll Progress Bar (GPU scaleX only, header layer z-[35]) */}
      {!isHemat && (
        <motion.div
          aria-hidden="true"
          style={{ scaleX: smoothProgress }}
          className="fixed top-0 left-0 right-0 h-[3px] z-[35] origin-left bg-gradient-to-r from-[#0047FF] via-[#38BDF8] to-[#FF6B1A] pointer-events-none"
        />
      )}

      {/* Moving colorful ambient backdrop behind liquid glass */}
      <AmbientBackground />

      {/* Optional mini FPS counter overlay */}
      <FpsOverlay />

      {/* Desktop Floating Liquid Glass Sidebar */}
      <div
        className="hidden lg:block h-full p-3.5 shrink-0 z-20"
        style={!isHemat ? ({ viewTransitionName: 'kk-sidebar' } as React.CSSProperties) : undefined}
      >
        <Glass
          variant="bar"
          glare={!isHemat}
          moving={drawerOpen}
          className="h-full w-60 rounded-2xl kk-bg-blur flex flex-col px-3.5 py-5"
        >
          <TactileButton
            sound="nav"
            rippleColor="rgba(0, 71, 255, 0.16)"
            onClick={() => navigate('beranda')}
            className="px-2.5 py-1 mb-5 text-left rounded-xl"
          >
            <span className="font-display font-extrabold text-[22px] tracking-tight leading-none text-[#111318] dark:text-white block">
              Koleksi
            </span>
            <span className="font-display font-extrabold text-[22px] tracking-tight leading-none text-[#0047FF] dark:text-[#5B8CFF] block">
              Karakter
            </span>
          </TactileButton>

          <TactileButton
            rippleColor="rgba(0, 71, 255, 0.16)"
            onClick={triggerSearch}
            className="mb-4 flex items-center gap-2.5 px-3 py-2.5 rounded-xl glass-btn text-[#111318]/80 dark:text-white/80 text-sm transition-colors"
          >
            <span key={searchSpinKey} className={!isHemat && searchSpinKey > 0 ? 'icon-search-spin inline-flex' : 'inline-flex'}>
              <Search size={15} />
            </span>
            <span className="flex-1 text-left truncate">Cari karakter</span>
            <span className="text-[11px] opacity-60">Ctrl+K</span>
          </TactileButton>

          <LayoutGroup id="desktop-sidebar-nav">
            <nav className="relative isolate flex-1 overflow-y-auto soft-scroll space-y-0.5 pr-0.5" aria-label="Menu utama">
              {visibleMenus.map((pref) => {
                const Icon = MENU_ICONS[pref.id];
                const meta = MENU_META[pref.id];
                const isActive = activeMenu === pref.id;
                return (
                  <button
                    key={pref.id}
                    type="button"
                    onClick={() => navigate(pref.id)}
                    className={`relative w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm min-h-[40px] transition-colors ${
                      isActive
                        ? 'text-white font-semibold'
                        : 'text-[#111318]/80 dark:text-white/80 font-medium hover:text-[#111318] dark:hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="desktop-nav-pill"
                        transition={desktopNavTransition}
                        className="absolute inset-0 z-0 pointer-events-none rounded-xl bg-[#0047FF] liquid-drop-pill"
                      />
                    )}
                    <motion.span
                      animate={
                        isActive && !isHemat
                          ? { scale: [1, 1.2, 0.96, 1], y: [0, -1.5, 0] }
                          : { scale: 1, y: 0 }
                      }
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                      className="relative z-10 inline-flex"
                    >
                      <Icon size={17} className={isActive ? 'text-white' : 'opacity-75'} />
                    </motion.span>
                    <span className="relative z-10 flex-1 text-left truncate">{meta.label}</span>
                    {pref.id === 'koleksi' && (
                      <span
                        className={`relative z-10 text-xs tabular-nums ${
                          isActive ? 'text-white/85' : 'text-[#111318]/50 dark:text-white/50'
                        }`}
                      >
                        {characters.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </LayoutGroup>

          <div className="pt-3.5 mt-3.5 border-t border-[#111318]/10 dark:border-white/10">
            <TactileButton
              sound="none"
              rippleColor={isDark ? 'rgba(255,255,255,0.22)' : 'rgba(0,71,255,0.16)'}
              onClick={handleToggleDark}
              className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-xl glass-btn text-[#111318] dark:text-white text-xs font-bold transition-colors"
              aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={isDark ? 'sun' : 'moon'}
                  initial={isHemat ? false : { rotate: -90, scale: 0.55, opacity: 0 }}
                  animate={{ rotate: 0, scale: 1, opacity: 1 }}
                  exit={isHemat ? { opacity: 0 } : { rotate: 90, scale: 0.55, opacity: 0 }}
                  transition={{ duration: isHemat ? 0.08 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-center"
                >
                  {isDark ? <Sun size={15} /> : <Moon size={15} />}
                </motion.span>
              </AnimatePresence>
              <span>{isDark ? 'Mode Terang' : 'Mode Gelap'}</span>
            </TactileButton>
          </div>
        </Glass>
      </div>

      {/* Main Column */}
      <div className="flex-1 flex flex-col w-full min-w-0 min-h-0 h-full overflow-hidden relative z-10">
        {/* Stable floating Liquid Glass mobile header (never hides/flickers on scroll — Bug C1) */}
        {!selectedCharId && (
          <header
            className="lg:hidden fixed top-0 left-0 right-0 z-30 h-[56px] px-2.5 pt-1.5 pointer-events-none"
            style={!isHemat ? ({ viewTransitionName: 'kk-header' } as React.CSSProperties) : undefined}
          >
            <div
              data-moving={drawerOpen ? 'true' : undefined}
              className={`pointer-events-auto h-[48px] px-3 rounded-2xl kk-glass-bar kk-bg-blur flex items-center justify-between gap-2 transition-shadow duration-200 ${
                headerCompact ? 'shadow-md' : 'shadow-sm'
              }`}
            >
              <TactileButton
                sound="nav"
                rippleColor="rgba(0, 71, 255, 0.14)"
                onClick={() => {
                  if (activeMenu === 'tier') {
                    if (headerTapTimerRef.current !== null) {
                      window.clearTimeout(headerTapTimerRef.current);
                      headerTapTimerRef.current = null;
                      window.dispatchEvent(new CustomEvent('kk-tier-title-dblclick'));
                      return;
                    }
                    headerTapTimerRef.current = window.setTimeout(() => {
                      headerTapTimerRef.current = null;
                      navigate('beranda');
                    }, 260);
                    return;
                  }
                  navigate('beranda');
                }}
                className="flex items-center gap-2 min-w-0 py-1 px-1 rounded-lg overflow-hidden"
              >
                <motion.span
                  key={mobileHeaderTitle}
                  initial={isHemat ? false : { opacity: 0.6, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="font-display font-extrabold text-[17px] tracking-tight text-[#111318] dark:text-white truncate"
                >
                  {mobileHeaderTitle}
                </motion.span>
              </TactileButton>
              <div className="flex items-center gap-1.5 shrink-0">
                {jiggleMode && (
                  <button
                    type="button"
                    onClick={() => {
                      playToggle(false);
                      setJiggleMode(false);
                    }}
                    className="min-h-[34px] px-3 rounded-xl bg-[#0047FF] text-white text-xs font-extrabold shadow-sm"
                  >
                    Selesai
                  </button>
                )}
                <TactileButton
                  rippleColor="rgba(0, 71, 255, 0.16)"
                  onClick={triggerSearch}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl glass-btn text-[#111318]/85 dark:text-white/85"
                  aria-label="Cari"
                >
                  <span key={searchSpinKey} className={!isHemat && searchSpinKey > 0 ? 'icon-search-spin inline-flex' : 'inline-flex'}>
                    <Search size={17} />
                  </span>
                </TactileButton>
                <TactileButton
                  sound="none"
                  rippleColor="rgba(0, 71, 255, 0.16)"
                  onClick={handleToggleDark}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl glass-btn text-[#111318]/85 dark:text-white/85"
                  aria-label="Ganti tema"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={isDark ? 'm-sun' : 'm-moon'}
                      initial={isHemat ? false : { rotate: -90, scale: 0.55, opacity: 0 }}
                      animate={{ rotate: 0, scale: 1, opacity: 1 }}
                      exit={isHemat ? { opacity: 0 } : { rotate: 90, scale: 0.55, opacity: 0 }}
                      transition={{ duration: isHemat ? 0.08 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="inline-flex items-center"
                    >
                      {isDark ? <Sun size={17} /> : <Moon size={17} />}
                    </motion.span>
                  </AnimatePresence>
                </TactileButton>
              </div>
            </div>
          </header>
        )}

        {/* Single dedicated scroll container (width 100%, overflow-x: hidden, touch-pan-y, zero transform) */}
        <main
          id={SCROLL_CONTAINER_ID}
          ref={setMainScrollEl}
          className="relative z-10 isolate flex-1 w-full max-w-full min-w-0 min-h-0 overflow-y-auto overflow-x-hidden overscroll-none touch-pan-y soft-scroll pt-[62px] lg:pt-0 pb-[calc(9.75rem+env(safe-area-inset-bottom))] lg:pb-12"
        >
          <PullToRefresh onRefresh={handlePullRefresh}>
            <div className="w-full max-w-[1260px] mx-auto px-4 sm:px-6 lg:px-10 pt-5 pb-4 lg:py-8">
              {children}
            </div>
          </PullToRefresh>
        </main>
      </div>

      {/* Stage 2: iOS 26 Hold-and-Scrub Mobile Liquid Glass Bottom Dock */}
      {!selectedCharId && (
        <MobileLiquidDock
          activeMenu={activeMenu}
          visibleMenus={visibleMenus}
          barsHidden={barsHidden}
          drawerOpen={drawerOpen}
          isHemat={isHemat}
          barTransition={barTransition}
          onNavigate={navigate}
          onOpenMenu={openDrawer}
          onSelectTambahSubAction={handleTambahSubAction}
        />
      )}

      {/* Mobile "Indeks Menu" — single coordinated AnimatePresence wrapper (fixes Bug C5) + drag-to-dock customization (Stage A) */}
      <Portal>
        <AnimatePresence>
          {drawerOpen && (
            <motion.div
              key="menu-drawer-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: isHemat ? 0.08 : 0.16 }}
              onClick={closeDrawer}
              className={`lg:hidden fixed inset-0 z-[65] flex items-end justify-center px-2 transition-colors duration-150 ${
                isMenuDropActive
                  ? 'bg-black/22 pb-[calc(5.2rem+env(safe-area-inset-bottom))]'
                  : 'bg-black/52 pb-[calc(0.5rem+env(safe-area-inset-bottom))]'
              }`}
            >
              <motion.div
                ref={drawerPanelRef}
                initial={isHemat ? { opacity: 0 } : { opacity: 0, y: 42, scale: 0.94 }}
                animate={{ opacity: isMenuDropActive ? 0.88 : 1, y: 0, scale: isMenuDropActive ? 0.97 : 1 }}
                exit={isHemat ? { opacity: 0 } : { opacity: 0, y: 38, scale: 0.95 }}
                transition={drawerTransition}
                onAnimationStart={() => {
                  drawerPanelRef.current?.setAttribute('data-moving', 'true');
                }}
                onAnimationComplete={() => {
                  drawerPanelRef.current?.removeAttribute('data-moving');
                }}
                drag={isHemat || isMenuDropActive ? false : 'y'}
                dragConstraints={{ top: 0, bottom: 260 }}
                dragElastic={{ top: 0.04, bottom: 0.45 }}
                onDragEnd={handleDrawerDragEnd}
                style={{
                  transformOrigin: '80% 100%',
                  y: sheetDragY,
                  borderRadius: isHemat ? 26 : sheetCornerRadius,
                }}
                className={`pointer-events-auto w-full max-w-lg kk-glass-heavy flex flex-col overflow-hidden overscroll-contain shadow-2xl ${
                  isMenuDropActive ? 'max-h-[70svh]' : 'max-h-[82svh]'
                }`}
                onClick={(e) => e.stopPropagation()}
              >
                <LiquidWaveEdge />
                <div className="w-11 h-1.5 rounded-full bg-[#111318]/25 dark:bg-white/30 mx-auto mt-1 mb-1 cursor-grab active:cursor-grabbing shrink-0" />
                <div className="flex items-center justify-between gap-2 px-5 py-2 border-b border-[#111318]/10 dark:border-white/10 shrink-0">
                  <div className="min-w-0">
                    <h2 className="font-display font-bold text-lg text-[#111318] dark:text-white leading-tight">
                      Indeks Menu
                    </h2>
                    <p className="text-[11px] text-[#111318]/55 dark:text-white/55 truncate">
                      Tahan & geser untuk urutkan atau pasang ke bawah
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        playToggle(false);
                        resetLayoutDefaults();
                      }}
                      className="min-h-[34px] px-2.5 rounded-xl glass-btn text-[11px] font-bold text-[#0047FF] dark:text-[#7BA4FF] whitespace-nowrap"
                    >
                      Default
                    </button>
                    <TactileButton
                      sound="none"
                      rippleColor="rgba(17,19,24,0.12)"
                      onClick={closeDrawer}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl glass-btn text-[#111318]/80 dark:text-white/80"
                      aria-label="Tutup menu"
                    >
                      <X size={18} />
                    </TactileButton>
                  </div>
                </div>
                <div className="p-3.5 overflow-y-auto overscroll-contain grid grid-cols-2 gap-2">
                  {visibleMenus.map((pref) => {
                    const Icon = MENU_ICONS[pref.id];
                    const meta = MENU_META[pref.id];
                    const isActive = activeMenu === pref.id;
                    const dragBind = bindLiquidItem({
                      item: {
                        kind: 'menu',
                        id: pref.id,
                        label: meta.shortLabel,
                        accent: meta.accent,
                        menuId: pref.id,
                      },
                      contextMenu: {
                        title: meta.label,
                        subtitle: meta.description,
                        accent: meta.accent,
                        onOpen: () => selectMenuFromDrawer(pref.id),
                      },
                      onReorder: reorderMenuPreferences,
                      onDropToDock: assignDockSlot,
                      disabled: isHemat,
                    });
                    return (
                      <div
                        key={pref.id}
                        data-liquid-kind="menu"
                        data-liquid-id={pref.id}
                        className={jiggleMode && !isHemat ? 'kk-jiggle' : ''}
                      >
                        <SafePressButton
                          type="button"
                          onPointerDown={dragBind.onPointerDown}
                          onPointerMove={dragBind.onPointerMove}
                          onPointerUp={dragBind.onPointerUp}
                          onPointerCancel={dragBind.onPointerCancel}
                          onContextMenu={dragBind.onContextMenu}
                          onClick={() => {
                            if (dragBind.consumeLiquidAction()) return;
                            selectMenuFromDrawer(pref.id);
                          }}
                          className={`w-full flex items-center gap-2.5 px-3 py-3 rounded-xl min-h-[48px] min-w-0 text-left transition-colors ${
                            isActive
                              ? 'bg-[#0047FF] text-white font-bold liquid-drop-pill'
                              : 'bg-[#111318]/[0.05] dark:bg-white/[0.08] border border-[#111318]/10 dark:border-white/12 text-[#111318] dark:text-white font-semibold'
                          }`}
                        >
                          <Icon
                            size={17}
                            className={`shrink-0 ${isActive ? 'text-white' : 'text-[#0047FF] dark:text-[#7BA4FF]'}`}
                          />
                          <span className="text-sm leading-tight truncate flex-1 min-w-0">{meta.label}</span>
                        </SafePressButton>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </Portal>

      {/* Smooth Back to Top floating Liquid Glass button */}
      <AnimatePresence>
        {showBackToTop && !selectedCharId && !drawerOpen && (
          <motion.button
            initial={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.72, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.72, y: 12 }}
            whileTap={isHemat ? undefined : { scale: 0.95 }}
            transition={isHemat ? { duration: 0.08 } : SPRING_GLASS}
            onClick={() => {
              playNav();
              mainScrollRef.current?.scrollTo({ top: 0, behavior: isHemat ? 'auto' : 'smooth' });
            }}
            aria-label="Kembali ke atas"
            title="Kembali ke atas"
            className="fixed bottom-24 right-4 lg:bottom-7 lg:right-7 z-[38] w-11 h-11 rounded-full kk-glass-control flex items-center justify-center text-[#0047FF] dark:text-[#7BA4FF]"
          >
            <ArrowUp size={18} />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Stage 4.9: Droplet Top-Drop Toasts with 3s auto-dismiss */}
      <Portal>
        <div className="fixed top-16 lg:top-5 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 w-[92vw] max-w-md pointer-events-none">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                layout
                initial={
                  isHemat
                    ? { opacity: 0 }
                    : { opacity: 0, y: -22, scaleX: 0.45, scaleY: 1.16 }
                }
                animate={{ opacity: 1, y: 0, scaleX: 1, scaleY: 1 }}
                exit={
                  isHemat
                    ? { opacity: 0 }
                    : { opacity: 0, y: -14, scaleX: 0.65, scaleY: 0.92 }
                }
                transition={isHemat ? { duration: 0.1 } : SPRING_GLASS}
                className="pointer-events-auto relative overflow-hidden flex items-center justify-between gap-2.5 px-4 py-3 rounded-2xl kk-glass-toast kk-bg-blur text-[#111318] dark:text-white text-sm font-semibold"
              >
                {t.kind === 'success' && (
                  <span className="w-5 h-5 rounded-full bg-[#2BB673] text-white flex items-center justify-center shrink-0">
                    <AnimatedCheckIcon size={12} />
                  </span>
                )}
                <span className="flex-1">{t.text}</span>
                {t.onUndo && (
                  <TactileButton
                    sound="pop"
                    onClick={() => {
                      t.onUndo?.();
                      dismissToast(t.id);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#FF6B1A] text-white text-xs font-extrabold whitespace-nowrap"
                  >
                    {t.undoLabel || 'Urungkan'}
                  </TactileButton>
                )}
                <button
                  onClick={() => dismissToast(t.id)}
                  className="opacity-70 hover:opacity-100 p-1"
                  aria-label="Tutup notifikasi"
                >
                  <X size={15} />
                </button>
                {!isHemat && (
                  <motion.span
                    key={t.updatedAt ?? t.id}
                    aria-hidden="true"
                    initial={{ scaleX: 1 }}
                    animate={{ scaleX: 0 }}
                    transition={{ duration: 3, ease: 'linear' }}
                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#0047FF] dark:bg-[#5B8CFF] origin-left opacity-80"
                  />
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </Portal>
    </div>
  );
};

