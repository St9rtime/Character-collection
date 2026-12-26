/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext';
import { LiquidOSProvider } from './context/LiquidOSContext';
import { AppShell } from './components/AppShell';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { LiquidGlassFilters } from './components/LiquidGlassFilters';
import { LiquidWaterCanvas } from './components/LiquidWaterCanvas';
import { SharedCharFlight } from './components/SharedCharFlight';
import { ThemeWashOverlay } from './components/ThemeWashOverlay';
import { QuickPreviewModal } from './components/QuickPreviewModal';
import { CompareLoadingOverlay } from './components/CompareLoadingOverlay';
import { StartupBackdrop } from './components/StartupBackdrop';
import {
  BootLoadingScreen,
  GLASS_BREAKER_PENDING_KEY,
  GUEST_SESSION_KEY,
} from './components/BootLoadingScreen';
import { EntryScreen } from './components/EntryScreen';
import { GlassBreakerToast } from './components/GlassBreakerToast';
import { CharacterDetailView } from './views/CharacterDetailView';
import { HomeView } from './views/HomeView';
import { CollectionView } from './views/CollectionView';
import { AddCharacterWizard } from './views/AddCharacterWizard';
import { FavoritesView } from './views/FavoritesView';
import { FoldersView } from './views/FoldersView';
import { HeightCompareView } from './views/HeightCompareView';
import { StatCompareView } from './views/StatCompareView';
import { RelationshipMapView } from './views/RelationshipMapView';
import { GalleryView } from './views/GalleryView';
import { TimelineView } from './views/TimelineView';
import { GamesView } from './views/GamesView';
import { AchievementsView } from './views/AchievementsView';
import { TierListView } from './views/TierListView';
import { HuntListView } from './views/HuntListView';
import { SettingsView } from './views/SettingsView';
import { startBackgroundImageQueue } from './lib/startupLoader';
import { getSpeedMultiplier } from './lib/motionPresets';
import { playSuccess } from './lib/sound';
import type { MenuId } from './types';

const GLASS_BREAKER_ANNOUNCED_KEY = 'kk_glass_breaker_announced_v1';

function readStorageFlag(key: string): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeStorageFlag(key: string, value: boolean) {
  try {
    if (typeof window === 'undefined') return;
    if (value) {
      window.localStorage.setItem(key, '1');
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

const renderMenuView = (id: MenuId): React.ReactNode => {
  switch (id) {
    case 'beranda':
      return <HomeView />;
    case 'koleksi':
      return <CollectionView />;
    case 'tambah':
      return <AddCharacterWizard />;
    case 'favorit':
      return <FavoritesView />;
    case 'folder':
      return <FoldersView />;
    case 'tinggi':
      return <HeightCompareView />;
    case 'statistik':
      return <StatCompareView />;
    case 'hubungan':
      return <RelationshipMapView />;
    case 'galeri':
      return <GalleryView />;
    case 'linimasa':
      return <TimelineView />;
    case 'game':
      return <GamesView />;
    case 'pencapaian':
      return <AchievementsView />;
    case 'tier':
      return <TierListView />;
    case 'buruan':
      return <HuntListView />;
    case 'pengaturan':
      return <SettingsView />;
  }
};

class ViewErrorBoundary extends React.Component<
  { menuKey: string; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { menuKey: string; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { menuKey: string }) {
    if (this.state.hasError && prevProps.menuKey !== this.props.menuKey) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-2xl p-6 kk-glass-heavy text-center space-y-3 my-4">
          <p className="text-sm font-semibold text-[#111318] dark:text-white">
            Terjadi gangguan saat memuat tampilan ini.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="px-4 py-2 rounded-xl bg-[#0047FF] text-white text-xs font-bold cursor-pointer"
          >
            Muat ulang tampilan
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const PAGE_EASE = [0.22, 1, 0.36, 1] as const;

const FallbackSlideWrapper: React.FC<{
  isActive: boolean;
  triggerSeq: number;
  dir: 1 | -1;
  speedFactor: number;
  children: React.ReactNode;
}> = ({ isActive, triggerSeq, dir, speedFactor, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const lastSeqRef = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || !isActive || triggerSeq === 0 || triggerSeq === lastSeqRef.current) return;
    lastSeqRef.current = triggerSeq;
    if (typeof el.animate !== 'function') return;
    const anim = el.animate(
      [
        { opacity: 1, transform: `translate3d(${dir * 14}px, 0, 0)` },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      {
        duration: Math.round(220 * speedFactor),
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'none',
      }
    );
    return () => {
      anim.cancel();
    };
  }, [isActive, triggerSeq, dir, speedFactor]);

  return <div ref={ref}>{children}</div>;
};

const MainRouter: React.FC = () => {
  const {
    ready,
    activeMenu,
    setActiveMenu,
    navDirection,
    vtActive,
    selectedCharId,
    settings,
    characters,
    fandoms,
    unlockCompareEasterEgg,
  } = useApp();

  const osReducedMotion = usePrefersReducedMotion();
  const startupReduceMotion = osReducedMotion || (ready && !settings.animationsEnabled);

  // Startup sequence state: always begin at 'loading' on web open
  const [isReturningGuest] = useState<boolean>(() => readStorageFlag(GUEST_SESSION_KEY));
  const [startupStage, setStartupStage] = useState<'loading' | 'entry' | 'done'>('loading');
  const startupDoneRef = useRef(false);
  const startupStageRef = useRef(startupStage);
  startupStageRef.current = startupStage;
  const [loadingRevealingEntry, setLoadingRevealingEntry] = useState(false);
  const [backdropFading, setBackdropFading] = useState(false);
  const [showGlassBreakerToast, setShowGlassBreakerToast] = useState(false);
  const [mainMountReady, setMainMountReady] = useState(false);
  const appShellGateRef = useRef<HTMLDivElement>(null);
  const unlockPendingSaveRef = useRef(false);

  const [visitedMenus, setVisitedMenus] = useState<MenuId[]>(() => [activeMenu]);
  const [menuSlideSeq, setMenuSlideSeq] = useState<Partial<Record<MenuId, number>>>({});
  const slideSeqCounterRef = useRef(0);
  const prevMenuRef = useRef<MenuId>(activeMenu);
  const criticalImageKeysRef = useRef<Set<string>>(new Set());

  const isHemat = !settings.animationsEnabled || settings.motionIntensity === 'hemat';
  const speedFactor = isHemat ? 1 : getSpeedMultiplier(settings.motionSpeed || 'normal');

  const motionStateRef = useRef({ navDirection, isHemat, vtActive, speedFactor });
  motionStateRef.current = { navDirection, isHemat, vtActive, speedFactor };

  // Mark current history entry as 'home' so Back button from home never returns to EntryScreen
  const commitHomeHistory = React.useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      window.history.replaceState({ ...(window.history.state || {}), kkScreen: 'home' }, '', window.location.href);
    } catch {
      // Ignore history API errors in restricted sandboxed contexts
    }
  }, []);

  // Persist "Pemecah Kaca" secret badge silently once DB is ready
  const handleUnlockGlassBreaker = React.useCallback(() => {
    const alreadySaved = (settings.compareEasterEggs || []).includes('egg_glass_breaker');
    const alreadyAnnounced = readStorageFlag(GLASS_BREAKER_ANNOUNCED_KEY);
    if (!alreadySaved && !alreadyAnnounced) {
      writeStorageFlag(GLASS_BREAKER_PENDING_KEY, true);
      if (ready) {
        void unlockCompareEasterEgg('egg_glass_breaker', true);
      } else {
        unlockPendingSaveRef.current = true;
      }
    }
  }, [ready, settings.compareEasterEggs, unlockCompareEasterEgg]);

  // Flush pending badge save if DB finishes loading right after shatter
  useEffect(() => {
    if (!ready || !unlockPendingSaveRef.current) return;
    unlockPendingSaveRef.current = false;
    void unlockCompareEasterEgg('egg_glass_breaker', true);
  }, [ready, unlockCompareEasterEgg]);

  // Keep background AppShell completely inaccessible & pause its hidden animations until startup completes
  useEffect(() => {
    const locked = startupStage !== 'done';
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('kk-startup-locked', locked);
    }
    const gateEl = appShellGateRef.current;
    if (gateEl) {
      gateEl.inert = locked;
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.documentElement.classList.remove('kk-startup-locked');
      }
    };
  }, [startupStage, ready]);

  // Signal to BootLoadingScreen once main AppShell & HomeView have mounted cleanly
  useEffect(() => {
    if (!ready) return;
    setMainMountReady(true);
  }, [ready]);

  const handleCriticalImagesDone = React.useCallback((keys: Set<string>) => {
    criticalImageKeysRef.current = keys;
  }, []);

  const handleLoadingTransitionStart = React.useCallback(() => {
    if (startupDoneRef.current) return;
    setLoadingRevealingEntry(true);
    if (isReturningGuest) {
      commitHomeHistory();
      setBackdropFading(true);
    }
  }, [isReturningGuest, commitHomeHistory]);

  const handleLoadingComplete = React.useCallback(() => {
    if (startupDoneRef.current) return;
    setLoadingRevealingEntry(false);
    if (isReturningGuest) {
      startupDoneRef.current = true;
      setStartupStage('done');
      setBackdropFading(false);
      return;
    }
    setStartupStage('entry');
  }, [isReturningGuest]);

  const handleEnterAsGuest = React.useCallback(() => {
    if (startupDoneRef.current) return;
    writeStorageFlag(GUEST_SESSION_KEY, true);
    commitHomeHistory();
    setBackdropFading(true);
    window.setTimeout(() => {
      startupDoneRef.current = true;
      setStartupStage('done');
      setBackdropFading(false);
    }, startupReduceMotion ? 120 : 280);
  }, [commitHomeHistory, startupReduceMotion]);

  // Ensure Back button after entering home can never show entry screen again
  useEffect(() => {
    if (startupStage !== 'done') return;
    const onPop = () => {
      setStartupStage('done');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [startupStage]);

  // Show "Pemecah Kaca" secret badge notification once AFTER user enters home
  useEffect(() => {
    if (startupStage !== 'done' || !ready) return;
    const hasPending = readStorageFlag(GLASS_BREAKER_PENDING_KEY);
    const alreadyAnnounced = readStorageFlag(GLASS_BREAKER_ANNOUNCED_KEY);
    if (hasPending && !alreadyAnnounced) {
      writeStorageFlag(GLASS_BREAKER_ANNOUNCED_KEY, true);
      writeStorageFlag(GLASS_BREAKER_PENDING_KEY, false);
      void unlockCompareEasterEgg('egg_glass_breaker', true);
      const t = window.setTimeout(() => {
        playSuccess();
        setShowGlassBreakerToast(true);
      }, 420);
      return () => window.clearTimeout(t);
    }
  }, [startupStage, ready, unlockCompareEasterEgg]);

  useEffect(() => {
    setVisitedMenus((prev) => (prev.includes(activeMenu) ? prev : [...prev, activeMenu]));
    const prev = prevMenuRef.current;
    if (prev !== activeMenu) {
      prevMenuRef.current = activeMenu;
      const { isHemat: hemat, vtActive: vt } = motionStateRef.current;
      if (!hemat && !vt) {
        slideSeqCounterRef.current += 1;
        const seq = slideSeqCounterRef.current;
        setMenuSlideSeq((m) => ({ ...m, [activeMenu]: seq }));
      }
    }
  }, [activeMenu]);

  // Progressively load remaining non-critical images in background with lightweight thumbnails
  useEffect(() => {
    if (!ready || startupStage !== 'done') return;
    return startBackgroundImageQueue(
      characters,
      fandoms,
      criticalImageKeysRef.current,
      () => startupStageRef.current !== 'done'
    );
  }, [ready, startupStage, characters, fandoms]);

  return (
    <MotionConfig reducedMotion={settings.animationsEnabled ? 'user' : 'always'}>
      {ready && (
        <div
          ref={appShellGateRef}
          className="h-full w-full"
          aria-hidden={startupStage !== 'done'}
          data-offscreen={startupStage !== 'done' ? 'true' : undefined}
        >
          <LiquidGlassFilters />
          <AppShell>
            <div
              className="relative w-full max-w-full overflow-x-clip"
              style={vtActive && !isHemat ? ({ viewTransitionName: 'kk-page' } as React.CSSProperties) : undefined}
            >
              {visitedMenus.map((menuId) => {
                const isActive = menuId === activeMenu;
                return (
                  <div
                    key={menuId}
                    className={isActive ? 'relative z-10 block w-full' : 'hidden'}
                    aria-hidden={!isActive}
                  >
                    {isActive ? (
                      <FallbackSlideWrapper
                        isActive={isActive}
                        triggerSeq={menuSlideSeq[menuId] || 0}
                        dir={navDirection}
                        speedFactor={speedFactor}
                      >
                        <ViewErrorBoundary menuKey={menuId}>
                          {renderMenuView(menuId)}
                        </ViewErrorBoundary>
                      </FallbackSlideWrapper>
                    ) : (
                      <ViewErrorBoundary menuKey={menuId}>
                        {renderMenuView(menuId)}
                      </ViewErrorBoundary>
                    )}
                  </div>
                );
              })}
            </div>
          </AppShell>

          {/* Single shared object-pooled water ripple & splash canvas */}
          <LiquidWaterCanvas />

          {/* Fullscreen & modal overlays rendered outside AppShell and portaled to document.body */}
          <AnimatePresence>
            {selectedCharId && <CharacterDetailView key="char-detail-overlay" />}
          </AnimatePresence>
          <QuickPreviewModal />
          <SharedCharFlight />
          <ThemeWashOverlay />
          <GlobalSearchModal />
          <CompareLoadingOverlay />

          <GlassBreakerToast
            visible={showGlassBreakerToast}
            reduceMotion={startupReduceMotion}
            onDismiss={() => setShowGlassBreakerToast(false)}
            onViewAchievements={() => setActiveMenu('pencapaian')}
          />
        </div>
      )}

      {/* Seamless Startup Layer: Shared drifting dark backdrop + Loading Screen + Entry Screen */}
      {startupStage !== 'done' && (
        <div
          className="fixed inset-0 z-[200]"
          style={{
            opacity: backdropFading ? 0 : 1,
            transition: startupReduceMotion
              ? 'opacity 200ms ease'
              : 'opacity 320ms cubic-bezier(0.22, 1, 0.36, 1)',
            pointerEvents: backdropFading ? 'none' : 'auto',
          }}
        >
          <StartupBackdrop reduceMotion={startupReduceMotion} />
          {(startupStage === 'entry' ||
            (startupStage === 'loading' && loadingRevealingEntry && !isReturningGuest)) && (
            <EntryScreen
              reduceMotion={startupReduceMotion}
              onEnterAsGuest={handleEnterAsGuest}
            />
          )}
          {startupStage === 'loading' && (
            <BootLoadingScreen
              reduceMotion={startupReduceMotion}
              mainMountReady={mainMountReady}
              onCriticalImagesDone={handleCriticalImagesDone}
              onUnlockGlassBreaker={handleUnlockGlassBreaker}
              onTransitionStart={handleLoadingTransitionStart}
              onComplete={handleLoadingComplete}
            />
          )}
        </div>
      )}
    </MotionConfig>
  );
};

export default function App() {
  return (
    <AppProvider>
      <LiquidOSProvider>
        <MainRouter />
      </LiquidOSProvider>
    </AppProvider>
  );
}
