/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { LiquidGlassFilters } from './components/LiquidGlassFilters';
import { SharedCharFlight } from './components/SharedCharFlight';
import { ThemeWashOverlay } from './components/ThemeWashOverlay';
import { QuickPreviewModal } from './components/QuickPreviewModal';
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
import { decodeImageUrl, preloadCharImage } from './components/CharImage';
import { getSpeedMultiplier } from './lib/motionPresets';
import type { MenuId } from './types';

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
    navDirection,
    vtActive,
    selectedCharId,
    settings,
    characters,
    fandoms,
  } = useApp();
  const [visitedMenus, setVisitedMenus] = useState<MenuId[]>(() => [activeMenu]);
  const [exitingMenu, setExitingMenu] = useState<{ id: MenuId; dir: 1 | -1; key: number } | null>(null);
  const [menuSlideSeq, setMenuSlideSeq] = useState<Partial<Record<MenuId, number>>>({});
  const slideSeqCounterRef = useRef(0);
  const prevMenuRef = useRef<MenuId>(activeMenu);
  const exitTimerRef = useRef<number | null>(null);
  const preloadedUrlsRef = useRef(new Set<string>());

  const isHemat = !settings.animationsEnabled || settings.motionIntensity === 'hemat';
  const speedFactor = isHemat ? 1 : getSpeedMultiplier(settings.motionSpeed || 'normal');

  const motionStateRef = useRef({ navDirection, isHemat, vtActive, speedFactor });
  motionStateRef.current = { navDirection, isHemat, vtActive, speedFactor };

  useEffect(() => {
    setVisitedMenus((prev) => (prev.includes(activeMenu) ? prev : [...prev, activeMenu]));
    const prev = prevMenuRef.current;
    if (prev !== activeMenu) {
      prevMenuRef.current = activeMenu;
      const { navDirection: dir, isHemat: hemat, vtActive: vt, speedFactor: sf } = motionStateRef.current;
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      if (!hemat && !vt) {
        slideSeqCounterRef.current += 1;
        const seq = slideSeqCounterRef.current;
        setExitingMenu({ id: prev, dir, key: Date.now() });
        setMenuSlideSeq((m) => ({ ...m, [activeMenu]: seq }));
        exitTimerRef.current = window.setTimeout(() => {
          setExitingMenu(null);
          exitTimerRef.current = null;
        }, Math.round(115 * sf));
      } else {
        setExitingMenu(null);
      }
    }
  }, [activeMenu]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    };
  }, []);

  // Warm image/cutout caches for all characters and universe covers during idle time
  useEffect(() => {
    if (!ready) return;
    const run = () => {
      const seen = preloadedUrlsRef.current;
      fandoms.forEach((fm) => {
        if (fm.coverUrl && !seen.has(fm.coverUrl)) {
          seen.add(fm.coverUrl);
          decodeImageUrl(fm.coverUrl).catch(() => {});
        }
      });
      characters.forEach((c) => {
        const src = c.fullBodyUrl || c.avatarUrl;
        if (src && !seen.has(`char:${src}`)) {
          seen.add(`char:${src}`);
          preloadCharImage(src, true, 820).catch(() => {});
          preloadCharImage(src, true, 420).catch(() => {});
          decodeImageUrl(src).catch(() => {});
        }
        if (c.avatarUrl && c.avatarUrl !== c.fullBodyUrl && !seen.has(`av:${c.avatarUrl}`)) {
          seen.add(`av:${c.avatarUrl}`);
          preloadCharImage(c.avatarUrl, false, 420).catch(() => {});
          decodeImageUrl(c.avatarUrl).catch(() => {});
        }
        c.gallery.forEach((g) => {
          if (g.url && !seen.has(`gal:${g.url}`)) {
            seen.add(`gal:${g.url}`);
            decodeImageUrl(g.url).catch(() => {});
          }
        });
      });
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(run, { timeout: 200 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(run, 16);
    return () => window.clearTimeout(t);
  }, [ready, characters, fandoms]);

  if (!ready) {
    return (
      <div className="h-full flex flex-col items-center justify-center bg-white dark:bg-[#14161B] text-[#111318] dark:text-[#F3F5F8] gap-3">
        <div className="w-12 h-12 rounded-xl bg-[#0047FF] text-white font-display font-extrabold text-lg flex items-center justify-center shadow-lg">
          KK
        </div>
        <div className="text-sm font-bold">Memuat koleksi karakter…</div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion={settings.animationsEnabled ? 'user' : 'always'}>
      <LiquidGlassFilters />
      <AppShell>
        <div
          className="relative w-full max-w-full overflow-x-hidden"
          style={vtActive && !isHemat ? ({ viewTransitionName: 'kk-page' } as React.CSSProperties) : undefined}
        >
          {visitedMenus.map((menuId) => {
            const isActive = menuId === activeMenu;
            const isExiting = !isHemat && exitingMenu?.id === menuId && !isActive;
            const wrapperClass = isActive
              ? 'relative z-10 block w-full'
              : isExiting
                ? 'block w-full absolute inset-x-0 top-0 z-0 pointer-events-none'
                : 'hidden';

            return (
              <div
                key={menuId}
                className={wrapperClass}
                aria-hidden={!isActive}
              >
                {isActive ? (
                  <FallbackSlideWrapper
                    isActive={isActive}
                    triggerSeq={menuSlideSeq[menuId] || 0}
                    dir={navDirection}
                    speedFactor={speedFactor}
                  >
                    {renderMenuView(menuId)}
                  </FallbackSlideWrapper>
                ) : isExiting && exitingMenu ? (
                  <motion.div
                    key={`exit-${menuId}-${exitingMenu.key}`}
                    initial={{ opacity: 1, x: 0 }}
                    animate={{ opacity: 0, x: -exitingMenu.dir * 12 }}
                    transition={{ duration: 0.11 * speedFactor, ease: PAGE_EASE }}
                    className="w-full"
                  >
                    {renderMenuView(menuId)}
                  </motion.div>
                ) : (
                  renderMenuView(menuId)
                )}
              </div>
            );
          })}
        </div>
      </AppShell>

      {/* Fullscreen & modal overlays rendered outside AppShell and portaled to document.body */}
      <AnimatePresence>
        {selectedCharId && <CharacterDetailView key="char-detail-overlay" />}
      </AnimatePresence>
      <QuickPreviewModal />
      <SharedCharFlight />
      <ThemeWashOverlay />
      <GlobalSearchModal />
    </MotionConfig>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainRouter />
    </AppProvider>
  );
}
