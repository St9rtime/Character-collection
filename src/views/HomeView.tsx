import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useTransform, type PanInfo } from 'motion/react';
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
import { shadeHex } from '../lib/imageUtils';
import { CharImage } from '../components/CharImage';
import {
  AnimatedCounter,
  AnimatedTitle,
  ScrollReveal,
  useMotionPrefs,
} from '../components/TactileUI';
import { SPRING_BOUNCY, SPRING_SNAP } from '../lib/motionPresets';
import { playClick, playPop, playRefresh, playSheetOpen } from '../lib/sound';
import { useVisibleAnimation } from '../lib/frameLoop';
import { useLongPressBinder } from '../lib/useLongPress';
import { scrollContainerRef } from '../lib/scrollContainer';

export const HomeView: React.FC = () => {
  const {
    characters,
    fandoms,
    activities,
    huntList,
    settings,
    selectedCharId,
    quickPreviewCharId,
    searchOpen,
    openCharacter,
    openQuickPreview,
    setActiveMenu,
    setSelectedFandomId,
    jumpToHeightCompare,
  } = useApp();
  const { isHemat } = useMotionPrefs();
  const { bind: bindQuickPreview, consumeTriggered: consumeQuickPreview } = useLongPressBinder<string>(
    (id) => {
      playSheetOpen();
      openQuickPreview(id);
    },
    { delay: 420 }
  );
  const [shuffleCount, setShuffleCount] = useState(0);
  const [spotlightId, setSpotlightId] = useState<string | null>(null);
  const heroSectionRef = useRef<HTMLElement>(null);
  const heroArtRef = useRef<HTMLDivElement>(null);
  const heroOrbRef = useRef<HTMLDivElement>(null);
  const heroActive = useVisibleAnimation(heroSectionRef);
  const parallaxRafRef = useRef<number | null>(null);
  const pendingParallaxRef = useRef<{ x: number; y: number } | null>(null);
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroSectionRef,
    container: scrollContainerRef,
    offset: ['start start', 'end start'],
  });
  const heroScrollY = useTransform(heroScroll, [0, 1], [0, isHemat ? 0 : 28]);
  const heroScrollScale = 1;
  const heroOrbScrollY = useTransform(heroScroll, [0, 1], [0, isHemat ? 0 : -20]);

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
        heroOrbRef.current.style.transform = `translate3d(${dx * -22}px, ${dy * -18}px, 0)`;
      }
      if (heroArtRef.current) {
        heroArtRef.current.style.transform = `translate3d(${dx * 8}px, ${dy * 5}px, 0)`;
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
  const canBreathe = !isHemat && heroActive && !selectedCharId && !quickPreviewCharId && !searchOpen;

  return (
    <div className="space-y-10">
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
              <AnimatePresence mode="wait">
                <motion.section
                  ref={heroSectionRef}
                  key={featured.id}
                  initial={isHemat ? false : { opacity: 0.82, scale: 0.985 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={isHemat ? undefined : { opacity: 0.75, scale: 0.985 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  onPointerMove={handleHeroParallax}
                  onPointerLeave={resetHeroParallax}
                  className="grid grid-cols-1 md:grid-cols-12 items-stretch rounded-lg overflow-hidden bg-[#EEF1F5] dark:bg-[#1E2129]"
                >
                  {/* Left color-block artwork */}
                  <button
                    {...bindQuickPreview(featured.id)}
                    onClick={(e) => {
                      if (consumeQuickPreview()) return;
                      playClick();
                      openCharacter(featured.id, e.currentTarget.getBoundingClientRect());
                    }}
                    className="md:col-span-5 relative min-h-[290px] md:min-h-[380px] flex items-end justify-center overflow-hidden p-5 pb-0 group text-left select-none"
                    style={{
                      backgroundColor: featured.themeColor,
                      backgroundImage: `linear-gradient(165deg, ${featured.themeColor} 0%, ${shadeHex(featured.themeColor, -14)} 100%)`,
                    }}
                  >
                    <motion.div
                      style={{ y: heroOrbScrollY }}
                      className="pointer-events-none absolute -top-16 -left-16 w-56 h-56"
                    >
                      <div
                        ref={heroOrbRef}
                        className="w-full h-full rounded-full bg-white/15 transition-transform duration-300 ease-out"
                      />
                    </motion.div>
                    <motion.div
                      style={{ y: heroScrollY, scale: heroScrollScale }}
                      className="h-[280px] md:h-[360px] w-full relative z-10 origin-bottom will-change-transform"
                    >
                      <div
                        ref={heroArtRef}
                        className="h-full w-full transition-transform duration-300 ease-out"
                      >
                        <motion.div
                          className="h-full w-full origin-bottom"
                          animate={
                            canBreathe
                              ? { y: [0, -5, 0], scaleY: [1, 1.015, 1] }
                              : { y: 0, scaleY: 1 }
                          }
                          transition={
                            canBreathe
                              ? { duration: 3.8, repeat: Infinity, ease: 'easeInOut' }
                              : { duration: 0.15 }
                          }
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
                        </motion.div>
                      </div>
                    </motion.div>
                  </button>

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
                </motion.section>
              </AnimatePresence>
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
            <ScrollReveal key={w.id} direction="up">
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-6 border-y border-[#111318]/12 dark:border-white/12">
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
            </ScrollReveal>
          );
        }

        if (w.id === 'pintasan') {
          const shortcuts = [
            { label: 'Koleksi', desc: 'Portal universe', icon: Heart, onClick: () => { setSelectedFandomId(null); setActiveMenu('koleksi'); } },
            { label: 'Banding Tinggi', desc: 'Studio ukur', icon: Ruler, onClick: () => setActiveMenu('tinggi') },
            { label: 'Banding Statistik', desc: 'Grafik radar', icon: BarChart3, onClick: () => setActiveMenu('statistik') },
            { label: 'Game', desc: 'Siluet, kuis, gacha', icon: Gamepad2, onClick: () => setActiveMenu('game') },
            { label: 'Tier List', desc: 'Peringkat S–D', icon: Layers, onClick: () => setActiveMenu('tier') },
          ];
          return (
            <ScrollReveal key={w.id} direction="up" delay={0.04}>
              <section className="space-y-3">
                <h2 className="font-display font-bold text-xl text-[#111318] dark:text-white">
                  Pintasan
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {shortcuts.map((sc, idx) => {
                    const Icon = sc.icon;
                    return (
                      <ScrollReveal key={sc.label} direction="scale" delay={Math.min(8, idx) * 0.04}>
                        <motion.button
                          whileTap={isHemat ? undefined : { scale: 0.96 }}
                          transition={SPRING_SNAP}
                          onClick={() => {
                            playClick();
                            sc.onClick();
                          }}
                          className="w-full h-full p-4 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] text-left hover:bg-[#0047FF] hover:text-white dark:hover:bg-[#0047FF] transition-colors group"
                        >
                          <Icon size={18} className="mb-3 text-[#0047FF] dark:text-[#5B8CFF] group-hover:text-white" />
                          <div className="font-display font-bold text-sm">{sc.label}</div>
                          <div className="text-xs opacity-65 mt-0.5">{sc.desc}</div>
                        </motion.button>
                      </ScrollReveal>
                    );
                  })}
                </div>
              </section>
            </ScrollReveal>
          );
        }

        if (w.id === 'terbaru') {
          return (
            <ScrollReveal key={w.id} direction="up" delay={0.05}>
              <section className="space-y-4">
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
                  {newest.map((c, idx) => {
                    const fm = fandoms.find((f) => f.id === c.fandomId);
                    return (
                      <ScrollReveal key={c.id} direction="scale" delay={Math.min(8, idx) * 0.04}>
                        <motion.button
                          whileTap={isHemat ? undefined : { scale: 0.96 }}
                          transition={SPRING_SNAP}
                          {...bindQuickPreview(c.id)}
                          onClick={(e) => {
                            if (consumeQuickPreview()) return;
                            openCharacter(c.id, e.currentTarget.getBoundingClientRect());
                          }}
                          className="w-full group text-left space-y-2.5 select-none"
                        >
                          <div
                            className="aspect-[3/4] w-full rounded-lg flex items-end justify-center pt-4 overflow-hidden"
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
                              {c.heightCm ? `  ${c.heightCm} cm` : ''}
                            </div>
                          </div>
                        </motion.button>
                      </ScrollReveal>
                    );
                  })}
                </div>
              </section>
            </ScrollReveal>
          );
        }

        if (w.id === 'buruan') {
          return (
            <ScrollReveal key={w.id} direction="left" delay={0.04}>
              <section className="pt-6 border-t border-[#111318]/10 dark:border-white/10 space-y-3">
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
            </ScrollReveal>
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
            <ScrollReveal key={w.id} direction="up" delay={0.05}>
              <section className="pt-6 border-t border-[#111318]/10 dark:border-white/10 space-y-3">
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
            </ScrollReveal>
          );
        }

        return null;
      })}
    </div>
  );
};
