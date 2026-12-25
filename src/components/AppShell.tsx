import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useScroll, useSpring, type PanInfo } from 'motion/react';
import {
  ArrowUp,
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
  Menu,
  Moon,
  Network,
  Plus,
  Ruler,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MENU_META, type MenuId } from '../types';
import { AmbientBackground } from './AmbientBackground';
import { FpsOverlay } from './FpsOverlay';
import { Portal, useBodyScrollLock } from './Portal';
import {
  AnimatedCheckIcon,
  LiquidGlassSurface,
  PullToRefresh,
  TactileButton,
  useMotionPrefs,
} from './TactileUI';
import { SPRING_BOUNCY, getIntensityTransition, scaleTransition } from '../lib/motionPresets';
import {
  playNav,
  playSheetClose,
  playSheetOpen,
  playToggle,
} from '../lib/sound';
import { SCROLL_CONTAINER_ID, registerScrollContainer } from '../lib/scrollContainer';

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
    selectedCharId,
    settings,
    updateSettings,
    setSearchOpen,
    toasts,
    dismissToast,
    clearToasts,
    characters,
    pushToast,
  } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchSpinKey, setSearchSpinKey] = useState(0);
  const [headerCompact, setHeaderCompact] = useState(false);
  const [barsHidden, setBarsHidden] = useState(false);
  const [dockMoving, setDockMoving] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const pendingMenuRef = useRef<MenuId | null>(null);
  const anchorScrollRef = useRef(0);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const { isHemat, speed, speedFactor } = useMotionPrefs();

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
      anchorScrollRef.current = Math.max(0, y);
      setBarsHidden(false);
      setHeaderCompact(y > 36);
      setShowBackToTop(y > 420);
    };
    sync();
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(sync);
    });
    return () => cancelAnimationFrame(raf);
  }, [activeMenu, selectedFandomId]);

  useEffect(() => {
    if (drawerOpen || selectedCharId) {
      setBarsHidden(false);
    }
  }, [drawerOpen, selectedCharId]);

  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el) return;
    let ticking = false;
    const THRESHOLD = 8;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const y = Math.max(0, el.scrollTop);
        const delta = y - anchorScrollRef.current;

        setHeaderCompact(y > 36);
        setShowBackToTop(y > 420);

        if (y <= 54 || drawerOpen || selectedCharId) {
          setBarsHidden(false);
          anchorScrollRef.current = y;
        } else if (delta <= -THRESHOLD) {
          setBarsHidden(false);
          anchorScrollRef.current = y;
        } else if (delta >= THRESHOLD) {
          setBarsHidden(true);
          anchorScrollRef.current = y;
        }
        ticking = false;
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [drawerOpen, selectedCharId]);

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

  const toggleDark = () => {
    playToggle(!isDark);
    updateSettings({ themeMode: isDark ? 'light' : 'dark' });
  };

  const navigate = (menu: MenuId) => {
    if (menu !== activeMenu || menu === 'koleksi') {
      playNav();
    }
    setActiveMenu(menu);
  };

  const openDrawer = () => {
    clearToasts();
    pendingMenuRef.current = null;
    playSheetOpen();
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    playSheetClose();
    setDrawerOpen(false);
  };

  const selectMenuFromDrawer = (menu: MenuId) => {
    playNav();
    pendingMenuRef.current = menu;
    setDrawerOpen(false);
    // Wait until drawer exit animation completes before switching view so there is no flicker
    if (isHemat) {
      setActiveMenu(menu);
      pendingMenuRef.current = null;
    }
  };

  const handleDrawerExitComplete = () => {
    if (pendingMenuRef.current) {
      const target = pendingMenuRef.current;
      pendingMenuRef.current = null;
      setActiveMenu(target);
    }
  };

  const handleDrawerDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 420) {
      closeDrawer();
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
  const mobileTabs: MenuId[] = ['beranda', 'koleksi', 'tambah', 'tinggi'];
  const mobileTabIndex = mobileTabs.indexOf(activeMenu);
  const activeSlotIndex = mobileTabIndex >= 0 ? mobileTabIndex : 4; // 4 = Menu button
  const prevSlotRef = useRef(activeSlotIndex);
  const [dropKey, setDropKey] = useState(0);

  React.useEffect(() => {
    if (prevSlotRef.current !== activeSlotIndex) {
      prevSlotRef.current = activeSlotIndex;
      setDropKey((k) => k + 1);
    }
  }, [activeSlotIndex]);

  const barTransition = isHemat
    ? { duration: 0.06 }
    : barsHidden
      ? { duration: 0.24 * speedFactor, ease: [0.22, 1, 0.36, 1] as const }
      : scaleTransition({ type: 'spring' as const, stiffness: 340, damping: 30, mass: 0.8 }, speed);

  const desktopNavTransition = isHemat
    ? { duration: 0.08 }
    : { duration: 0.24 * speedFactor, ease: [0.22, 1, 0.36, 1] as const };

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

      {/* Optional mini FPS counter overlay (toggled in Pengaturan → Performa) */}
      <FpsOverlay />

      {/* Desktop Floating Liquid Glass Sidebar */}
      <div
        className="hidden lg:block h-full p-3.5 shrink-0 z-20"
        style={!isHemat ? ({ viewTransitionName: 'kk-sidebar' } as React.CSSProperties) : undefined}
      >
        <LiquidGlassSurface
          refract={!isHemat}
          glare={!isHemat}
          moving={drawerOpen}
          className="h-full w-60 rounded-2xl liquid-glass-sheen kk-bg-blur flex flex-col px-3.5 py-5"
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

          {/* Quick Search — sheen-only glass (zero blur) */}
          <TactileButton
            rippleColor="rgba(0, 71, 255, 0.16)"
            onClick={triggerSearch}
            className="mb-4 flex items-center gap-2.5 px-3 py-2.5 rounded-xl glass-btn text-[#111318]/70 dark:text-white/75 text-sm transition-colors"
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
                          ? { scale: [1, 1.24, 0.96, 1], y: [0, -2, 0] }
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
              onClick={toggleDark}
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
        </LiquidGlassSurface>
      </div>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full overflow-hidden relative z-10">
        {/* Solid Mobile Fixed Header — slides offscreen + fades on scroll down (transform only, constant height) */}
        {!selectedCharId && (
          <motion.header
            initial={false}
            animate={{ y: barsHidden ? -80 : 0, opacity: barsHidden ? 0 : 1 }}
            transition={barTransition}
            className={`lg:hidden fixed top-0 left-0 right-0 z-30 h-[54px] px-0 pt-0 ${
              barsHidden ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
            style={!isHemat ? ({ viewTransitionName: 'kk-header' } as React.CSSProperties) : undefined}
          >
          <div
            className={`h-[54px] px-4 flex items-center justify-between bg-white dark:bg-[#14161B] border-b transition-shadow duration-200 ${
              headerCompact
                ? 'border-[#111318]/14 dark:border-white/16 shadow-lg'
                : 'border-[#111318]/10 dark:border-white/12 shadow-[0_2px_10px_rgba(17,19,24,0.06)]'
            }`}
          >
            <TactileButton
              sound="nav"
              rippleColor="rgba(0, 71, 255, 0.14)"
              onClick={() => navigate('beranda')}
              className="flex items-center gap-2 min-w-0 py-1 rounded-lg"
            >
              <span className="font-display font-extrabold text-[18px] tracking-tight text-[#111318] dark:text-white truncate">
                {activeMenu === 'beranda' ? 'Koleksi Karakter' : activeMeta.label}
              </span>
            </TactileButton>
            <div className="flex items-center gap-1.5 shrink-0">
              <TactileButton
                rippleColor="rgba(0, 71, 255, 0.16)"
                onClick={triggerSearch}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl glass-btn text-[#111318]/85 dark:text-white/85"
                aria-label="Cari"
              >
                <span key={searchSpinKey} className={!isHemat && searchSpinKey > 0 ? 'icon-search-spin inline-flex' : 'inline-flex'}>
                  <Search size={18} />
                </span>
              </TactileButton>
              <TactileButton
                sound="none"
                rippleColor="rgba(0, 71, 255, 0.16)"
                onClick={toggleDark}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl glass-btn text-[#111318]/85 dark:text-white/85"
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
                    {isDark ? <Sun size={18} /> : <Moon size={18} />}
                  </motion.span>
                </AnimatePresence>
              </TactileButton>
              </div>
            </div>
          </motion.header>
        )}

        {/* Single dedicated scroll container so mobile browser chrome stays stationary */}
        <main
          id={SCROLL_CONTAINER_ID}
          ref={setMainScrollEl}
          className="relative z-10 isolate flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y soft-scroll pt-[54px] lg:pt-0 pb-[calc(9.75rem+env(safe-area-inset-bottom))] lg:pb-12"
        >
          <PullToRefresh onRefresh={handlePullRefresh}>
            <div className="w-full max-w-[1260px] mx-auto px-4 sm:px-6 lg:px-10 pt-5 pb-4 lg:py-8">
              {children}
            </div>
          </PullToRefresh>
        </main>
      </div>

      {/* Mobile Floating Liquid Glass Bottom Dock — slides offscreen + fades on scroll down (240ms), gentle spring return on scroll up (320ms) */}
      {!selectedCharId && (
        <motion.div
          initial={false}
          animate={{ y: barsHidden ? 112 : 0, opacity: barsHidden ? 0 : 1 }}
          transition={barTransition}
          onAnimationStart={() => setDockMoving(true)}
          onAnimationComplete={() => setDockMoving(false)}
          className="lg:hidden fixed bottom-2.5 left-3 right-3 z-40 pb-safe pointer-events-none"
          style={!isHemat ? ({ viewTransitionName: 'kk-nav' } as React.CSSProperties) : undefined}
        >
          <LiquidGlassSurface
            variant="bar"
            refract={false}
            glare={!isHemat}
            moving={dockMoving || drawerOpen}
            className={`${barsHidden ? 'pointer-events-none' : 'pointer-events-auto'} h-[62px] p-1.5 rounded-[24px] liquid-glass-sheen kk-bg-blur overflow-hidden`}
          >
            {/* Deterministic sliding droplet indicator — stretches horizontally like a water drop */}
            <div className="relative w-full h-full grid grid-cols-5 items-center">
              <motion.div
                aria-hidden="true"
                initial={false}
                animate={{ x: `${activeSlotIndex * 100}%` }}
                transition={
                  isHemat
                    ? { duration: 0.08 }
                    : { duration: 0.25, ease: [0.22, 1, 0.36, 1] }
                }
                className="pointer-events-none absolute top-0 bottom-0 left-0 w-1/5 flex items-center justify-center"
              >
                <motion.span
                  key={dropKey}
                  initial={isHemat ? false : { scaleX: 1.32, scaleY: 0.84 }}
                  animate={{ scaleX: 1, scaleY: 1 }}
                  transition={
                    isHemat
                      ? { duration: 0.06 }
                      : { type: 'spring', stiffness: 420, damping: 20, mass: 0.7 }
                  }
                  className="w-full h-full rounded-[18px] bg-[#0047FF]/14 dark:bg-[#5B8CFF]/24 border border-[#0047FF]/28 dark:border-[#5B8CFF]/38 liquid-drop-pill"
                />
              </motion.div>
              {mobileTabs.map((id) => {
                const Icon = MENU_ICONS[id];
                const meta = MENU_META[id];
                const isActive = activeMenu === id;
                return (
                  <button
                    key={id}
                    onClick={() => navigate(id)}
                    className={`relative z-10 flex flex-col items-center justify-center h-full rounded-[18px] transition-colors select-none ${
                      isActive
                        ? 'text-[#0047FF] dark:text-[#7BA4FF]'
                        : 'text-[#111318]/60 dark:text-white/60'
                    }`}
                  >
                    <motion.span
                      animate={
                        isActive && !isHemat
                          ? { scale: [1, 1.26, 0.94, 1], y: [0, -3, 0] }
                          : { scale: 1, y: 0 }
                      }
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                      className="inline-flex"
                    >
                      <Icon size={20} />
                    </motion.span>
                    <span
                      className={`text-[10px] mt-0.5 leading-none truncate max-w-full px-1 ${
                        isActive ? 'font-extrabold' : 'font-semibold'
                      }`}
                    >
                      {meta.shortLabel}
                    </span>
                  </button>
                );
              })}

              <button
                onClick={openDrawer}
                className={`relative z-10 flex flex-col items-center justify-center h-full rounded-[18px] transition-colors select-none ${
                  activeSlotIndex === 4
                    ? 'text-[#0047FF] dark:text-[#7BA4FF]'
                    : 'text-[#111318]/60 dark:text-white/60'
                }`}
              >
                <Menu size={20} />
                <span className={`text-[10px] mt-0.5 leading-none ${activeSlotIndex === 4 ? 'font-extrabold' : 'font-semibold'}`}>
                  Menu
                </span>
              </button>
            </div>
          </LiquidGlassSurface>
        </motion.div>
      )}

      {/* Mobile "Indeks Menu" Sheet — backdrop & opaque panel separated so panel never goes transparent (sheet layer z-[60]/z-[61]) */}
      <Portal>
        <AnimatePresence onExitComplete={handleDrawerExitComplete}>
          {drawerOpen && (
            <motion.div
              key="menu-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="lg:hidden fixed inset-0 z-[60] bg-black/68"
              onClick={closeDrawer}
            />
          )}
          {drawerOpen && (
            <div
              key="menu-drawer-wrap"
              className="lg:hidden fixed inset-0 z-[61] flex items-end pointer-events-none"
            >
              <motion.div
                initial={isHemat ? { opacity: 0 } : { y: '100%' }}
                animate={{ y: 0, opacity: 1 }}
                exit={isHemat ? { opacity: 0 } : { y: '100%' }}
                transition={
                  isHemat
                    ? { duration: 0.1 }
                    : { duration: 0.26 * speedFactor, ease: [0.22, 1, 0.36, 1] }
                }
                drag={isHemat ? false : 'y'}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0.04, bottom: 0.5 }}
                onDragEnd={handleDrawerDragEnd}
                className="pointer-events-auto w-full max-h-[84svh] rounded-t-3xl bg-white dark:bg-[#181B23] border-t border-[#111318]/12 dark:border-white/14 shadow-[0_-18px_50px_rgba(0,0,0,0.32)] flex flex-col pb-safe overflow-hidden overscroll-contain"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="w-11 h-1.5 rounded-full bg-[#111318]/25 dark:bg-white/30 mx-auto mt-3 mb-1.5 cursor-grab active:cursor-grabbing shrink-0" />
                <div className="flex items-center justify-between px-5 py-2.5 border-b border-[#111318]/10 dark:border-white/10 shrink-0 bg-white dark:bg-[#181B23]">
                  <h2 className="font-display font-bold text-lg text-[#111318] dark:text-white">
                    Indeks Menu
                  </h2>
                  <TactileButton
                    sound="none"
                    rippleColor="rgba(17,19,24,0.12)"
                    onClick={closeDrawer}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318]/75 dark:text-white/75"
                    aria-label="Tutup menu"
                  >
                    <X size={20} />
                  </TactileButton>
                </div>
                {/* Solid menu tiles — zero bleed-through, zero colliding text */}
                <div className="p-3.5 overflow-y-auto overscroll-contain grid grid-cols-2 gap-2 bg-white dark:bg-[#181B23]">
                  {visibleMenus.map((pref) => {
                    const Icon = MENU_ICONS[pref.id];
                    const meta = MENU_META[pref.id];
                    const isActive = activeMenu === pref.id;
                    return (
                      <button
                        key={pref.id}
                        type="button"
                        onClick={() => selectMenuFromDrawer(pref.id)}
                        className={`flex items-center gap-2.5 px-3 py-3 rounded-xl min-h-[48px] min-w-0 text-left transition-colors active:scale-[0.97] ${
                          isActive
                            ? 'bg-[#0047FF] text-white font-bold liquid-drop-pill'
                            : 'bg-[#EEF1F5] dark:bg-[#1E2129] border border-[#111318]/8 dark:border-white/10 text-[#111318] dark:text-white font-semibold'
                        }`}
                      >
                        <Icon
                          size={17}
                          className={`shrink-0 ${isActive ? 'text-white' : 'text-[#0047FF] dark:text-[#7BA4FF]'}`}
                        />
                        <span className="text-sm leading-tight truncate flex-1 min-w-0">{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </Portal>

      {/* Smooth Back to Top floating button (E2 #32) */}
      <AnimatePresence>
        {showBackToTop && !selectedCharId && !drawerOpen && (
          <motion.button
            initial={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.72, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.72, y: 12 }}
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => {
              playNav();
              mainScrollRef.current?.scrollTo({ top: 0, behavior: isHemat ? 'auto' : 'smooth' });
            }}
            aria-label="Kembali ke atas"
            title="Kembali ke atas"
            className="fixed bottom-24 right-4 lg:bottom-7 lg:right-7 z-[38] w-11 h-11 rounded-full liquid-glass-heavy liquid-glass-sheen kk-bg-blur flex items-center justify-center text-[#0047FF] dark:text-[#7BA4FF] shadow-xl border border-[#111318]/10 dark:border-white/15"
          >
            <ArrowUp size={18} />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Spring Toasts with Undo — above everything (toast layer z-[100]) */}
      <Portal>
        <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 w-[92vw] max-w-md pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={isHemat ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={isHemat ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.94 }}
              transition={{ duration: 0.22 * speedFactor, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto relative overflow-hidden flex items-center justify-between gap-2.5 px-4 py-3 rounded-2xl bg-[#111318]/95 dark:bg-white/95 text-white dark:text-[#111318] border border-white/15 dark:border-[#111318]/10 shadow-2xl text-sm font-semibold"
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
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#0047FF] dark:bg-[#5B8CFF] origin-left opacity-75"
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
