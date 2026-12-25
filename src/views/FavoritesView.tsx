import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowUp, GripVertical, Heart, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useLiquidOS } from '../context/LiquidOSContext';
import { CharImage } from '../components/CharImage';
import { AnimatedTitle, EmptyStateIllustration, useMotionPrefs } from '../components/TactileUI';
import { SPRING_BOUNCY, SPRING_LIQUID } from '../lib/motionPresets';
import { playClick, playPop, playSheetOpen } from '../lib/sound';
import { useVisibleAnimation } from '../lib/frameLoop';
import { useLongPressBinder } from '../lib/useLongPress';

const SPARKLES = [
  { left: '10%', top: '16%', size: 5, delay: 0 },
  { left: '24%', top: '34%', size: 4, delay: 0.8 },
  { left: '38%', top: '12%', size: 6, delay: 1.5 },
  { left: '54%', top: '26%', size: 4, delay: 0.4 },
  { left: '72%', top: '14%', size: 5, delay: 1.9 },
  { left: '88%', top: '30%', size: 6, delay: 1.1 },
  { left: '16%', top: '62%', size: 4, delay: 2.2 },
  { left: '82%', top: '58%', size: 4, delay: 0.6 },
];

export const FavoritesView: React.FC = () => {
  const {
    characters,
    fandoms,
    settings,
    selectedCharId,
    quickPreviewCharId,
    searchOpen,
    openCharacter,
    openQuickPreview,
    startEditCharacter,
    jumpToHeightCompare,
    trashCharacters,
    toggleFavorite,
    reorderFavorites,
  } = useApp();
  const { jiggleMode, bindLiquidItem } = useLiquidOS();
  const { isHemat } = useMotionPrefs();
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const spotRef = useRef<HTMLDivElement>(null);
  const podiumRef = useRef<HTMLDivElement>(null);
  const podiumVisible = useVisibleAnimation(podiumRef);
  const podiumActive = podiumVisible && !selectedCharId && !quickPreviewCharId && !searchOpen;
  const spotRafRef = useRef<number | null>(null);
  const pendingSpotRef = useRef<{ x: number; y: number } | null>(null);
  const isFps30 = settings.targetFps === 30;
  const visibleSparkles = isFps30 ? SPARKLES.slice(0, 3) : SPARKLES;

  useEffect(() => {
    return () => {
      if (spotRafRef.current) cancelAnimationFrame(spotRafRef.current);
    };
  }, []);
  const { bind: bindQuickPreview, consumeTriggered: consumeQuickPreview } = useLongPressBinder<string>(
    (id) => {
      playSheetOpen();
      openQuickPreview(id);
    },
    { delay: 420 }
  );

  const favs = useMemo(
    () =>
      characters
        .filter((c) => c.isFavorite)
        .sort((a, b) => (a.favoriteOrder ?? 99) - (b.favoriteOrder ?? 99)),
    [characters]
  );

  const moveItem = async (from: number, to: number) => {
    if (to < 0 || to >= favs.length || from === to) return;
    playPop();
    const list = [...favs];
    const [picked] = list.splice(from, 1);
    list.splice(to, 0, picked);
    await reorderFavorites(list.map((c) => c.id));
  };

  const handleSpotlightMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isHemat || !spotRef.current) return;
    pendingSpotRef.current = { x: e.clientX, y: e.clientY };
    if (spotRafRef.current) return;
    spotRafRef.current = requestAnimationFrame(() => {
      spotRafRef.current = null;
      const p = pendingSpotRef.current;
      const pod = podiumRef.current;
      const spot = spotRef.current;
      if (!p || !pod || !spot) return;
      const rect = pod.getBoundingClientRect();
      const x = p.x - rect.left;
      const y = p.y - rect.top;
      spot.style.transform = `translate3d(${x - 160}px, ${y - 160}px, 0)`;
      spot.style.opacity = '1';
    });
  };

  const handleSpotlightLeave = () => {
    pendingSpotRef.current = null;
    if (spotRafRef.current) {
      cancelAnimationFrame(spotRafRef.current);
      spotRafRef.current = null;
    }
    if (!spotRef.current) return;
    spotRef.current.style.opacity = '0.45';
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <AnimatedTitle text="Favorit" accentColor="#FF6B1A" />
        <p className="text-sm text-[#111318]/60 dark:text-white/60">
          Seret baris atau pakai tombol panah untuk mengatur urutan panggung sorotan.
        </p>
      </div>

      {favs.length === 0 ? (
        <EmptyStateIllustration
          title="Belum ada karakter favorit"
          subtitle="Tekan ikon hati pada karakter untuk menampilkannya di panggung sorotan ini."
          icon={<Heart size={24} />}
        />
      ) : (
        <>
          {/* Magazine Podium Spread — always 2-1-3 side by side on one screen */}
          <div
            ref={podiumRef}
            data-offscreen={!podiumActive ? 'true' : undefined}
            onPointerMove={handleSpotlightMove}
            onPointerLeave={handleSpotlightLeave}
            className="rounded-lg overflow-hidden bg-[#111318] text-white px-2.5 pt-4 pb-3 sm:p-8 relative"
          >
            {/* Interactive pointer-tracking spotlight */}
            {!isHemat && (
              <div
                ref={spotRef}
                className="pointer-events-none absolute top-0 left-0 w-80 h-80 rounded-full opacity-45 transition-opacity duration-300"
                style={{
                  transform: 'translate3d(40px, 10px, 0)',
                  background:
                    'radial-gradient(circle, rgba(255,190,110,0.34) 0%, rgba(255,107,26,0.14) 38%, transparent 72%)',
                }}
              />
            )}
            <div
              className="pointer-events-none absolute -top-20 left-1/4 w-64 h-[460px] origin-top anim-spotlight"
              style={{
                background:
                  'conic-gradient(from 165deg at 50% 0%, rgba(255,107,26,0.28), transparent 32deg)',
              }}
            />
            <div
              className="pointer-events-none absolute -top-20 right-1/4 w-64 h-[460px] origin-top anim-spotlight"
              style={{
                animationDelay: '-3s',
                background:
                  'conic-gradient(from 165deg at 50% 0%, rgba(0,71,255,0.26), transparent 32deg)',
              }}
            />
            {/* Twinkling star particles (reduced in 30 FPS mode, paused when offscreen) */}
            {!isHemat &&
              podiumActive &&
              visibleSparkles.map((sp, i) => (
                <motion.span
                  key={i}
                  className="pointer-events-none absolute rounded-full bg-white"
                  style={{
                    left: sp.left,
                    top: sp.top,
                    width: sp.size,
                    height: sp.size,
                  }}
                  animate={{ opacity: [0.15, 0.9, 0.15], scale: [0.7, 1.35, 0.7] }}
                  transition={{
                    duration: isFps30 ? 3.8 + (i % 2) * 0.8 : 2.6 + (i % 3) * 0.7,
                    repeat: Infinity,
                    delay: sp.delay,
                    ease: 'easeInOut',
                  }}
                />
              ))}

            <div className="relative z-10 grid grid-cols-3 gap-2 sm:gap-5 items-end">
              {favs.slice(0, 3).map((c, idx) => {
                const orderClass =
                  idx === 0 ? 'order-2' : idx === 1 ? 'order-1' : 'order-3';
                const heightClass =
                  idx === 0 ? 'h-44 sm:h-72' : idx === 1 ? 'h-32 sm:h-60' : 'h-28 sm:h-52';
                const pedHeight =
                  idx === 0 ? 'py-2.5 sm:py-3.5' : idx === 1 ? 'py-2 sm:py-3' : 'py-1.5 sm:py-2.5';
                return (
                  <motion.button
                    key={c.id}
                    initial={isHemat ? false : { opacity: 1, y: 10, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={
                      isHemat
                        ? { duration: 0.12 }
                        : { duration: 0.24, delay: idx * 0.04, ease: [0.22, 1, 0.36, 1] }
                    }
                    {...bindQuickPreview(c.id)}
                    onClick={(e) => {
                      if (consumeQuickPreview()) return;
                      openCharacter(c.id, e.currentTarget.getBoundingClientRect());
                    }}
                    className={`${orderClass} min-w-0 group flex flex-col items-center text-center select-none`}
                  >
                    <div className={`w-full ${heightClass} flex items-end justify-center`}>
                      <CharImage
                        src={c.fullBodyUrl || c.avatarUrl}
                        alt={c.name}
                        accent={c.themeColor}
                        fit="contain"
                        position="object-bottom"
                        transparentBg
                        className="h-full w-full transition-transform duration-300 group-hover:-translate-y-1.5"
                      />
                    </div>
                    <div
                      className={`w-full mt-1.5 ${pedHeight} px-1.5 sm:px-3 rounded-md text-white min-w-0`}
                      style={{ backgroundColor: c.themeColor }}
                    >
                      <div className="text-[10px] sm:text-xs font-bold text-white/90 tabular-nums">
                        #{idx + 1}
                      </div>
                      <div className="font-display font-extrabold text-xs sm:text-lg truncate">
                        {c.name.split(' ')[0]}
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Reorderable Index */}
          <div className="divide-y divide-[#111318]/10 dark:divide-white/10 border-y border-[#111318]/10 dark:border-white/10">
            <AnimatePresence initial={false}>
              {favs.map((c, idx) => {
                const fm = fandoms.find((f) => f.id === c.fandomId);
                const dragBind = bindLiquidItem({
                  item: {
                    kind: 'favorite',
                    id: c.id,
                    label: c.name,
                    accent: c.themeColor,
                    imageUrl: c.avatarUrl || c.fullBodyUrl,
                  },
                  contextMenu: {
                    title: c.name,
                    subtitle: fm?.name || 'Karakter Orisinal',
                    accent: c.themeColor,
                    isFavorite: true,
                    onOpen: () => openCharacter(c.id),
                    onEdit: () => startEditCharacter(c.id),
                    onToggleFavorite: () => toggleFavorite(c.id),
                    onCompare: () => jumpToHeightCompare([c.id]),
                    onDelete: () => trashCharacters([c.id]),
                  },
                  onReorder: async (dragId, overId) => {
                    const from = favs.findIndex((f) => f.id === dragId);
                    const to = favs.findIndex((f) => f.id === overId);
                    if (from >= 0 && to >= 0) await moveItem(from, to);
                  },
                  disabled: isHemat,
                });
                return (
                  <motion.div
                    key={c.id}
                    data-liquid-kind="favorite"
                    data-liquid-id={c.id}
                    exit={isHemat ? { opacity: 0 } : { opacity: 0, x: -24 }}
                    transition={SPRING_LIQUID}
                    draggable
                    onDragStart={() => {
                      playClick();
                      setDragIdx(idx);
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={async () => {
                      if (dragIdx !== null) await moveItem(dragIdx, idx);
                      setDragIdx(null);
                    }}
                    onPointerDown={dragBind.onPointerDown}
                    onPointerMove={dragBind.onPointerMove}
                    onPointerUp={dragBind.onPointerUp}
                    onPointerCancel={dragBind.onPointerCancel}
                    onContextMenu={dragBind.onContextMenu}
                    className={`flex items-center gap-3 py-3 px-2 transition-opacity ${
                      dragIdx === idx ? 'opacity-45' : ''
                    } ${jiggleMode && !isHemat ? 'kk-jiggle' : ''}`}
                  >
                    <div className="cursor-grab text-[#111318]/35 dark:text-white/35 hidden sm:block">
                      <GripVertical size={18} />
                    </div>
                    <div className="w-7 font-display font-extrabold text-lg text-[#FF6B1A] tabular-nums">
                      {idx + 1}
                    </div>
                    <button
                      onClick={(e) => {
                        if (dragBind.consumeLiquidAction()) return;
                        openCharacter(c.id, e.currentTarget.getBoundingClientRect());
                      }}
                      className="flex items-center gap-3.5 flex-1 min-w-0 text-left select-none"
                    >
                      <CharImage
                        src={c.avatarUrl || c.fullBodyUrl}
                        alt={c.name}
                        accent={c.themeColor}
                        lazy
                        className="w-12 h-12 rounded-md shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-base text-[#111318] dark:text-white truncate">
                          {c.name}
                        </div>
                        <div className="text-xs text-[#111318]/55 dark:text-white/55 truncate">
                          {fm?.name || 'Karakter Orisinal'}
                        </div>
                      </div>
                    </button>
                    <div className="hidden sm:inline-flex items-center gap-1 text-[#FF6B1A] text-xs font-bold mr-2 tabular-nums">
                      <Star size={13} fill="currentColor" /> {c.rating}
                    </div>
                    <div className="flex items-center gap-1">
                      <motion.button
                        whileTap={isHemat || idx === 0 ? undefined : { scale: 0.92 }}
                        onClick={() => moveItem(idx, idx - 1)}
                        disabled={idx === 0}
                        className="min-h-[38px] min-w-[38px] rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] flex items-center justify-center disabled:opacity-25"
                        aria-label="Naikkan urutan"
                      >
                        <ArrowUp size={15} />
                      </motion.button>
                      <motion.button
                        whileTap={isHemat || idx === favs.length - 1 ? undefined : { scale: 0.92 }}
                        onClick={() => moveItem(idx, idx + 1)}
                        disabled={idx === favs.length - 1}
                        className="min-h-[38px] min-w-[38px] rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] flex items-center justify-center disabled:opacity-25"
                        aria-label="Turunkan urutan"
                      >
                        <ArrowDown size={15} />
                      </motion.button>
                      <motion.button
                        whileTap={isHemat ? undefined : { scale: 0.85 }}
                        transition={SPRING_BOUNCY}
                        onClick={() => {
                          playPop();
                          toggleFavorite(c.id);
                        }}
                        className="min-h-[38px] min-w-[38px] rounded-md text-[#FF6B1A] hover:bg-[#EEF1F5] dark:hover:bg-[#1E2129] flex items-center justify-center"
                        aria-label="Hapus dari favorit"
                      >
                        <Heart size={16} fill="currentColor" />
                      </motion.button>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </>
      )}
    </div>
  );
};
