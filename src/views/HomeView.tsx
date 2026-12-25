import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, type PanInfo } from 'motion/react';
import {
  BarChart3,
  ChevronDown,
  Crosshair,
  Gamepad2,
  Heart,
  Layers,
  Plus,
  Ruler,
  Shuffle,
  Star,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useLiquidOS } from '../context/LiquidOSContext';
import { DEFAULT_HOME_SHORTCUT_ORDER, type MenuId } from '../types';
import { shadeHex } from '../lib/imageUtils';
import { CharImage } from '../components/CharImage';
import {
  AnimatedCounter,
  AnimatedTitle,
  SafePressButton,
  useMotionPrefs,
} from '../components/TactileUI';
import { SPRING_BOUNCY, SPRING_SNAP } from '../lib/motionPresets';
import { playClick, playPop, playRefresh } from '../lib/sound';

export const HomeView: React.FC = () => {
  const {
    characters,
    fandoms,
    activities,
    huntList,
    settings,
    updateSettings,
    openCharacter,
    startEditCharacter,
    toggleFavorite,
    trashCharacters,
    mergeCharactersToFolder,
    setActiveMenu,
    setSelectedFandomId,
    jumpToHeightCompare,
  } = useApp();
  const { jiggleMode, hoveredMergeId, bindLiquidItem } = useLiquidOS();
  const { isHemat } = useMotionPrefs();
  const [shuffleCount, setShuffleCount] = useState(0);
  const [spotlightId, setSpotlightId] = useState<string | null>(null);
  const heroSectionRef = useRef<HTMLElement>(null);
  const heroArtRef = useRef<HTMLDivElement>(null);
  const heroOrbRef = useRef<HTMLDivElement>(null);
  const parallaxRafRef = useRef<number | null>(null);
  const pendingParallaxRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    return () => {
      if (parallaxRafRef.current) cancelAnimationFrame(parallaxRafRef.current);
    };
  }, []);

  const handleHeroParallax = (e: React.PointerEvent<HTMLElement>) => {
    if (isHemat || e.pointerType === 'touch') return;
    pendingParallaxRef.current = { x: e.clientX, y: e.clientY };
    if (parallaxRafRef.current) return;
    parallaxRafRef.current = requestAnimationFrame(() => {
      parallaxRafRef.current = null;
      const p = pendingParallaxRef.current;
      const sec = heroSectionRef.current;
      if (!p || !sec) return;
      const rect = sec.getBoundingClientRect();
      const dx = (p.x - rect.left) / Math.max(1, rect.width) - 0.5;
      const dy = (p.y - rect.top) / Math.max(1, rect.height) - 0.5;
      if (heroOrbRef.current) {
        heroOrbRef.current.style.transform = `translate3d(${dx * -18}px, ${dy * -14}px, 0)`;
      }
      if (heroArtRef.current) {
        heroArtRef.current.style.transform = `translate3d(${dx * 6}px, ${dy * 4}px, 0)`;
      }
    });
  };

  const resetHeroParallax = () => {
    pendingParallaxRef.current = null;
    if (parallaxRafRef.current) {
      cancelAnimationFrame(parallaxRafRef.current);
      parallaxRafRef.current = null;
    }
    if (heroOrbRef.current) heroOrbRef.current.style.transform = 'translate3d(0, 0, 0)';
    if (heroArtRef.current) heroArtRef.current.style.transform = 'translate3d(0, 0, 0)';
  };

  const defaultFeatured = useMemo(() => {
    if (!characters.length) return null;
    const today = new Date();
    const key = today.getFullYear() * 366 + today.getMonth() * 31 + today.getDate();
    return characters[key % characters.length];
  }, [characters]);

  const featured = useMemo(() => {
    if (!characters.length) return null;
    if (spotlightId) {
      const found = characters.find((c) => c.id === spotlightId);
      if (found) return found;
    }
    return defaultFeatured;
  }, [characters, spotlightId, defaultFeatured]);

  const shuffleSpotlight = useCallback(() => {
    if (characters.length < 2) return;
    playRefresh();
    setShuffleCount((n) => n + 1);
    const pool = characters.filter((c) => c.id !== featured?.id);
    const pick = pool[Math.floor(Math.random() * pool.length)] || characters[0];
    setSpotlightId(pick.id);
  }, [characters, featured?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onShuffle = () => shuffleSpotlight();
    window.addEventListener('kk-home-shuffle', onShuffle);
    return () => window.removeEventListener('kk-home-shuffle', onShuffle);
  }, [shuffleSpotlight]);

  const newest = useMemo(
    () =>
      [...characters]
        .sort((a, b) => (b.discoveredAt || b.createdAt).localeCompare(a.discoveredAt || a.createdAt))
        .slice(0, 4),
    [characters]
  );

  const favCount = characters.filter((c) => c.isFavorite).length;
  const avgHeight = useMemo(() => {
    const withH = characters.filter((c) => c.heightCm);
    if (!withH.length) return 0;
    return Math.round(withH.reduce((s, c) => s + (c.heightCm || 0), 0) / withH.length);
  }, [characters]);

  const handleRandom = () => {
    if (!characters.length) return;
    playPop();
    setShuffleCount((n) => n + 1);
    const pool = characters.length > 1 ? characters.filter((c) => c.id !== featured?.id) : characters;
    const pick = pool[Math.floor(Math.random() * pool.length)] || characters[0];
    setSpotlightId(pick.id);
    if (!isHemat) {
      window.setTimeout(() => openCharacter(pick.id), 180);
    } else {
      openCharacter(pick.id);
    }
  };

  const handleSpotlightPullEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 36 || info.velocity.y > 260) {
      shuffleSpotlight();
    }
  };

  const orderedWidgets = [...settings.widgetPreferences]
    .sort((a, b) => a.order - b.order)
    .filter((w) => w.visible);

  const activeHunt = huntList.filter((h) => !h.found).slice(0, 4);

  const shortcutMeta: Record<MenuId, { label: string; desc: string; icon: React.ComponentType<{ size?: number; className?: string }>; onClick: () => void }> = useMemo(
    () => ({
      koleksi: { label: 'Koleksi', desc: 'Portal universe', icon: Heart, onClick: () => { setSelectedFandomId(null); setActiveMenu('koleksi'); } },
      tinggi: { label: 'Banding Tinggi', desc: 'Studio ukur', icon: Ruler, onClick: () => setActiveMenu('tinggi') },
      statistik: { label: 'Banding Statistik', desc: 'Grafik radar', icon: BarChart3, onClick: () => setActiveMenu('statistik') },
      game: { label: 'Game', desc: 'Siluet, kuis, gacha', icon: Gamepad2, onClick: () => setActiveMenu('game') },
      tier: { label: 'Tier List', desc: 'Peringkat S–D', icon: Layers, onClick: () => setActiveMenu('tier') },
      beranda: { label: 'Beranda', desc: 'Ringkasan', icon: Heart, onClick: () => setActiveMenu('beranda') },
      tambah: { label: 'Tambah', desc: 'Karakter baru', icon: Plus, onClick: () => setActiveMenu('tambah') },
      favorit: { label: 'Favorit', desc: 'Sorotan utama', icon: Star, onClick: () => setActiveMenu('favorit') },
      folder: { label: 'Folder', desc: 'Arsip 3D', icon: Layers, onClick: () => setActiveMenu('folder') },
      hubungan: { label: 'Relasi', desc: 'Peta hubungan', icon: Heart, onClick: () => setActiveMenu('hubungan') },
      galeri: { label: 'Galeri', desc: 'Semua foto', icon: Heart, onClick: () => setActiveMenu('galeri') },
      linimasa: { label: 'Linimasa', desc: 'Riwayat', icon: Heart, onClick: () => setActiveMenu('linimasa') },
      pencapaian: { label: 'Lencana', desc: 'Pencapaian', icon: Star, onClick: () => setActiveMenu('pencapaian') },
      buruan: { label: 'Buruan', desc: 'Target cari', icon: Crosshair, onClick: () => setActiveMenu('buruan') },
      pengaturan: { label: 'Atur', desc: 'Pengaturan', icon: Layers, onClick: () => setActiveMenu('pengaturan') },
    }),
    [setActiveMenu, setSelectedFandomId]
  );

  const shortcutIds = useMemo<MenuId[]>(
    () =>
      settings.homeShortcutOrder?.length
        ? settings.homeShortcutOrder
        : DEFAULT_HOME_SHORTCUT_ORDER,
    [settings.homeShortcutOrder]
  );

  const reorderShortcuts = useCallback(
    (dragId: string, overId: string) => {
      if (dragId === overId) return;
      const list = [...shortcutIds];
      const from = list.indexOf(dragId as MenuId);
      const to = list.indexOf(overId as MenuId);
      if (from < 0 || to < 0) return;
      const [moved] = list.splice(from, 1);
      list.splice(to, 0, moved);
      updateSettings({ homeShortcutOrder: list });
    },
    [shortcutIds, updateSettings]
  );

  return (
    <div className="space-y-8">
      {/* Top Masthead */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <AnimatedTitle text="Beranda" />
        <div className="flex items-center gap-2">
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            transition={SPRING_SNAP}
            onClick={handleRandom}
            disabled={!characters.length}
            className="min-h-[42px] px-4 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white text-sm font-semibold flex items-center gap-2 hover:bg-[#DFE4EC] dark:hover:bg-[#2A2E39] disabled:opacity-50"
          >
            <motion.span
              key={`dice-${shuffleCount}`}
              initial={isHemat || shuffleCount === 0 ? false : { rotate: -180, scale: 0.78 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex"
            >
              <Shuffle size={15} />
            </motion.span>
            Acak karakter
          </motion.button>
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            transition={SPRING_SNAP}
            onClick={() => {
              playClick();
              setActiveMenu('tambah');
            }}
            className="group min-h-[42px] px-4 rounded-md bg-[#2BB673] text-white text-sm font-bold flex items-center gap-1.5 hover:opacity-90"
          >
            <Plus size={16} className="transition-transform duration-200 group-hover:rotate-45" /> Tambah
          </motion.button>
        </div>
      </div>

      {/* Customizable Widgets */}
      {orderedWidgets.map((w) => {
        if (w.id === 'hari_ini' && featured) {
          const fm = fandoms.find((f) => f.id === featured.fandomId);
          return (
            <div key={w.id} className="space-y-2">
              {characters.length > 1 && (
                <motion.div
                  data-no-ptr="true"
                  drag={isHemat ? false : 'y'}
                  dragConstraints={{ top: 0, bottom: 48 }}
                  dragElastic={0.35}
                  onDragEnd={handleSpotlightPullEnd}
                  onClick={shuffleSpotlight}
                  onTouchStart={(e) => e.stopPropagation()}
                  className="mx-auto w-fit px-3.5 py-1 rounded-full bg-[#EEF1F5] dark:bg-[#1E2129] text-[11px] font-bold text-[#111318]/65 dark:text-white/65 flex items-center gap-1.5 cursor-grab active:cursor-grabbing select-none touch-none hover:text-[#0047FF] dark:hover:text-[#7BA4FF] transition-colors"
                >
                  <ChevronDown size={13} />
                  <span>Tarik untuk mengacak karakter hari ini</span>
                </motion.div>
              )}
              <section
                ref={heroSectionRef}
                key={featured.id}
                onPointerMove={handleHeroParallax}
                onPointerLeave={resetHeroParallax}
                className="grid grid-cols-1 md:grid-cols-12 items-stretch rounded-2xl overflow-hidden kk-glass-card-lite shadow-md"
              >
                {/* Left color-block artwork */}
                {(() => {
                  const heroBind = bindLiquidItem({
                    item: {
                      kind: 'char',
                      id: featured.id,
                      label: featured.name,
                      accent: featured.themeColor,
                      imageUrl: featured.avatarUrl || featured.fullBodyUrl,
                    },
                    contextMenu: {
                      title: featured.name,
                      subtitle: featured.nickname || fm?.name || 'Karakter Orisinal',
                      accent: featured.themeColor,
                      isFavorite: featured.isFavorite,
                      onOpen: () => openCharacter(featured.id),
                      onEdit: () => startEditCharacter(featured.id),
                      onToggleFavorite: () => toggleFavorite(featured.id),
                      onCompare: () => jumpToHeightCompare([featured.id]),
                      onDelete: () => trashCharacters([featured.id]),
                    },
                    disabled: isHemat,
                  });
                  return (
                    <button
                      onPointerDown={heroBind.onPointerDown}
                      onPointerMove={heroBind.onPointerMove}
                      onPointerUp={heroBind.onPointerUp}
                      onPointerCancel={heroBind.onPointerCancel}
                      onContextMenu={heroBind.onContextMenu}
                      onClick={(e) => {
                        if (heroBind.consumeLiquidAction()) return;
                        playClick();
                        openCharacter(featured.id, e.currentTarget.getBoundingClientRect());
                      }}
                      className="md:col-span-5 relative min-h-[270px] md:min-h-[360px] flex items-end justify-center overflow-hidden p-5 pb-0 group text-left select-none"
                      style={{
                        backgroundColor: featured.themeColor,
                        backgroundImage: `linear-gradient(165deg, ${featured.themeColor} 0%, ${shadeHex(featured.themeColor, -14)} 100%)`,
                      }}
                    >
                      <div
                        ref={heroOrbRef}
                        className="pointer-events-none absolute -top-16 -left-16 w-56 h-56 rounded-full bg-white/15 transition-transform duration-300 ease-out"
                      />
                      <div
                        ref={heroArtRef}
                        className="h-[260px] md:h-[340px] w-full relative z-10 origin-bottom transition-transform duration-300 ease-out"
                      >
                        <CharImage
                          src={featured.fullBodyUrl || featured.avatarUrl}
                          alt={featured.name}
                          accent={featured.themeColor}
                          fit="contain"
                          position="object-bottom"
                          transparentBg
                          className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </div>
                    </button>
                  );
                })()}

                  {/* Right editorial cover headline */}
                  <div className="md:col-span-7 p-6 sm:p-9 lg:p-11 flex flex-col justify-between gap-6">
                    <div className="space-y-3">
                      <div className="text-sm font-semibold" style={{ color: featured.themeColor }}>
                        Karakter hari ini — {fm?.name || 'Karakter Orisinal'}
                      </div>
                      <h2 className="font-display font-extrabold text-3xl sm:text-5xl tracking-[-0.025em] text-[#111318] dark:text-white leading-[0.98] text-balance">
                        {featured.name}
                      </h2>
                      {featured.nickname && (
                        <p className="text-base font-semibold text-[#111318]/75 dark:text-white/75">
                          {featured.nickname}
                        </p>
                      )}
                      <p className="text-sm sm:text-[15px] text-[#111318]/70 dark:text-white/70 max-w-[55ch] leading-relaxed line-clamp-3">
                        {featured.quote || featured.story}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <motion.button
                        whileTap={isHemat ? undefined : { scale: 0.96 }}
                        transition={SPRING_BOUNCY}
                        onClick={(e) => {
                          playClick();
                          openCharacter(featured.id, e.currentTarget.getBoundingClientRect());
                        }}
                        className="min-h-[44px] px-5 rounded-md text-white text-sm font-bold hover:opacity-90"
                        style={{ backgroundColor: '#0047FF' }}
                      >
                        Buka profil
                      </motion.button>
                      <motion.button
                        whileTap={isHemat ? undefined : { scale: 0.96 }}
                        transition={SPRING_SNAP}
                        onClick={() => {
                          playClick();
                          jumpToHeightCompare([featured.id]);
                        }}
                        className="min-h-[44px] px-4 rounded-md bg-white dark:bg-[#14161B] text-sm font-semibold text-[#111318] dark:text-white flex items-center gap-2 hover:opacity-85"
                      >
                        <Ruler size={15} /> Bandingkan tinggi
                      </motion.button>
                      <span className="ml-auto inline-flex items-center gap-1 text-[#FF6B1A] text-sm font-bold tabular-nums">
                        <Star size={15} fill="currentColor" /> {featured.rating}.0
                      </span>
                    </div>
                  </div>
                </section>
            </div>
          );
        }

        if (w.id === 'statistik') {
          const stats = [
            { label: 'Karakter', raw: characters.length, suffix: '', sub: `${favCount} favorit` },
            { label: 'Universe', raw: fandoms.length, suffix: '', sub: 'Termasuk Orisinal' },
            { label: 'Rata-rata tinggi', raw: avgHeight, suffix: avgHeight ? ' cm' : '', sub: 'Karakter terukur', isDash: !avgHeight },
            { label: 'Target buruan', raw: huntList.filter((h) => !h.found).length, suffix: '', sub: 'Belum ditemukan' },
          ];
          return (
            <section key={w.id} className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-6 border-y border-[#111318]/12 dark:border-white/12">
              {stats.map((s) => (
                <div key={s.label} className="space-y-1">
                  <div className="font-display font-extrabold text-3xl sm:text-4xl text-[#111318] dark:text-white tabular-nums leading-none">
                    {s.isDash ? (
                      '-'
                    ) : (
                      <AnimatedCounter
                        value={s.raw}
                        suffix={s.suffix}
                        skip={isHemat}
                        onceKey={`home-stat-${s.label}`}
                        animateFromZero
                      />
                    )}
                  </div>
                  <div className="text-sm font-semibold text-[#111318]/80 dark:text-white/80">
                    {s.label}
                  </div>
                  <div className="text-xs text-[#111318]/50 dark:text-white/50">
                    {s.sub}
                  </div>
                </div>
              ))}
            </section>
          );
        }

        if (w.id === 'pintasan') {
          return (
            <section key={w.id} className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display font-bold text-xl text-[#111318] dark:text-white">
                  Pintasan
                </h2>
                <span className="text-[11px] font-medium text-[#111318]/50 dark:text-white/50">
                  Tahan &amp; geser untuk urutkan
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {shortcutIds.map((scId) => {
                  const sc = shortcutMeta[scId];
                  if (!sc) return null;
                  const Icon = sc.icon;
                  const dragBind = bindLiquidItem({
                    item: {
                      kind: 'shortcut',
                      id: scId,
                      label: sc.label,
                      accent: '#0047FF',
                      menuId: scId,
                    },
                    contextMenu: {
                      title: sc.label,
                      subtitle: sc.desc,
                      accent: '#0047FF',
                      onOpen: sc.onClick,
                    },
                    onReorder: reorderShortcuts,
                    disabled: isHemat,
                  });
                  return (
                    <div
                      key={scId}
                      data-liquid-kind="shortcut"
                      data-liquid-id={scId}
                      className={jiggleMode && !isHemat ? 'kk-jiggle' : ''}
                    >
                      <SafePressButton
                        pressScale={0.97}
                        onPointerDown={dragBind.onPointerDown}
                        onPointerMove={dragBind.onPointerMove}
                        onPointerUp={dragBind.onPointerUp}
                        onPointerCancel={dragBind.onPointerCancel}
                        onContextMenu={dragBind.onContextMenu}
                        onClick={() => {
                          if (dragBind.consumeLiquidAction()) return;
                          playClick();
                          sc.onClick();
                        }}
                        className="w-full h-full p-4 rounded-xl kk-glass-card-lite text-left hover:bg-[#0047FF] hover:text-white dark:hover:bg-[#0047FF] transition-colors group"
                      >
                        <Icon size={18} className="mb-3 text-[#0047FF] dark:text-[#7BA4FF] group-hover:text-white" />
                        <div className="font-display font-bold text-sm">{sc.label}</div>
                        <div className="text-xs opacity-65 mt-0.5">{sc.desc}</div>
                      </SafePressButton>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        }

        if (w.id === 'terbaru') {
          return (
            <section key={w.id} className="space-y-4">
              <div className="flex items-baseline justify-between">
                <h2 className="font-display font-bold text-2xl text-[#111318] dark:text-white">
                  Terbaru ditemukan
                </h2>
                <button
                  onClick={() => {
                    setSelectedFandomId('all');
                    setActiveMenu('koleksi');
                  }}
                  className="text-sm font-bold text-[#0047FF] dark:text-[#5B8CFF] hover:underline"
                >
                  Lihat semua
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                {newest.map((c) => {
                  const fm = fandoms.find((f) => f.id === c.fandomId);
                  const isMergeHover = hoveredMergeId === c.id;
                  const dragBind = bindLiquidItem({
                    item: {
                      kind: 'char',
                      id: c.id,
                      label: c.name,
                      accent: c.themeColor,
                      imageUrl: c.avatarUrl || c.fullBodyUrl,
                    },
                    contextMenu: {
                      title: c.name,
                      subtitle: fm?.name || 'Karakter Orisinal',
                      accent: c.themeColor,
                      isFavorite: c.isFavorite,
                      onOpen: () => openCharacter(c.id),
                      onEdit: () => startEditCharacter(c.id),
                      onToggleFavorite: () => toggleFavorite(c.id),
                      onCompare: () => jumpToHeightCompare([c.id]),
                      onDelete: () => trashCharacters([c.id]),
                    },
                    onMergeIntoFolder: mergeCharactersToFolder,
                    disabled: isHemat,
                  });
                  return (
                    <div
                      key={c.id}
                      data-liquid-kind="char"
                      data-liquid-id={c.id}
                      className={`rounded-xl transition-transform duration-150 ${
                        isMergeHover ? 'kk-merge-target' : ''
                      } ${jiggleMode && !isHemat ? 'kk-jiggle' : ''}`}
                    >
                      <SafePressButton
                        pressScale={0.97}
                        onPointerDown={dragBind.onPointerDown}
                        onPointerMove={dragBind.onPointerMove}
                        onPointerUp={dragBind.onPointerUp}
                        onPointerCancel={dragBind.onPointerCancel}
                        onContextMenu={dragBind.onContextMenu}
                        onClick={(e) => {
                          if (dragBind.consumeLiquidAction()) return;
                          openCharacter(c.id, e.currentTarget.getBoundingClientRect());
                        }}
                        className="w-full group text-left space-y-2.5 select-none block"
                      >
                        <div
                          className="aspect-[3/4] w-full rounded-xl flex items-end justify-center pt-4 overflow-hidden shadow-sm"
                          style={{ backgroundColor: c.themeColor }}
                        >
                          <CharImage
                            src={c.fullBodyUrl || c.avatarUrl}
                            alt={c.name}
                            accent={c.themeColor}
                            fit="contain"
                            position="object-bottom"
                            transparentBg
                            lazy
                            maxDim={420}
                            className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        </div>
                        <div>
                          <div className="font-display font-bold text-base text-[#111318] dark:text-white truncate">
                            {c.name}
                          </div>
                          <div className="text-xs text-[#111318]/55 dark:text-white/55 truncate tabular-nums">
                            {fm?.name || 'Karakter Orisinal'}
                            {c.heightCm ? ` · ${c.heightCm} cm` : ''}
                          </div>
                        </div>
                      </SafePressButton>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        }

        if (w.id === 'buruan') {
          return (
            <section key={w.id} className="pt-6 border-t border-[#111318]/10 dark:border-white/10 space-y-3">
              <div className="flex items-baseline justify-between">
                <h2 className="font-display font-bold text-xl text-[#111318] dark:text-white">
                  Daftar buruan aktif
                </h2>
                <button
                  onClick={() => setActiveMenu('buruan')}
                  className="text-sm font-bold text-[#FF6B1A] hover:underline"
                >
                  Kelola
                </button>
              </div>
              {activeHunt.length === 0 ? (
                <p className="text-sm text-[#111318]/55 dark:text-white/55">
                  Semua target buruan sudah ditemukan.
                </p>
              ) : (
                <div className="divide-y divide-[#111318]/8 dark:divide-white/8">
                  {activeHunt.map((h) => (
                    <div key={h.id} className="py-3 flex items-center gap-3">
                      <Crosshair size={16} className="text-[#FF6B1A] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm text-[#111318] dark:text-white truncate">
                          {h.name}
                        </div>
                        <div className="text-xs text-[#111318]/55 dark:text-white/55 truncate">
                          {h.source || 'Belum ada sumber'} — prioritas {h.priority}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        }

        if (w.id === 'aktivitas') {
          const groupedActs: { act: (typeof activities)[number]; count: number }[] = [];
          const seenKey = new Map<string, number>();
          for (const act of activities) {
            const key =
              act.kind === 'favorite' && act.characterId
                ? `fav:${act.characterId}`
                : `${act.kind}:${act.text}`;
            const existingIdx = seenKey.get(key);
            if (existingIdx !== undefined) {
              groupedActs[existingIdx].count += 1;
            } else if (groupedActs.length < 6) {
              seenKey.set(key, groupedActs.length);
              groupedActs.push({ act, count: 1 });
            }
          }
          return (
            <section key={w.id} className="pt-6 border-t border-[#111318]/10 dark:border-white/10 space-y-3">
              <div className="flex items-baseline justify-between">
                <h2 className="font-display font-bold text-xl text-[#111318] dark:text-white">
                  Aktivitas terakhir
                </h2>
                <button
                  onClick={() => setActiveMenu('linimasa')}
                  className="text-sm font-bold text-[#0047FF] dark:text-[#5B8CFF] hover:underline"
                >
                  Buka linimasa
                </button>
              </div>
              <div className="divide-y divide-[#111318]/8 dark:divide-white/8">
                {groupedActs.map(({ act, count }) => (
                  <div key={act.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                    <button
                      disabled={!act.characterId}
                      onClick={() => act.characterId && openCharacter(act.characterId)}
                      className="text-left text-[#111318]/85 dark:text-white/85 hover:underline disabled:no-underline truncate flex items-center gap-2"
                    >
                      <span className="truncate">{act.text}</span>
                      {count > 1 && (
                        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318]/70 dark:text-white/70 shrink-0 tabular-nums">
                          ×{count}
                        </span>
                      )}
                    </button>
                    <span className="text-xs text-[#111318]/45 dark:text-white/45 whitespace-nowrap shrink-0 tabular-nums">
                      {new Date(act.createdAt).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          );
        }

        return null;
      })}
    </div>
  );
};
