import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Image, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { decodeImageUrl, isImageDecoded } from '../components/CharImage';
import { Glass } from '../components/Glass';
import { Portal, useBodyScrollLock } from '../components/Portal';
import { AnimatedTitle, EmptyStateIllustration, SafePressButton, useMotionPrefs } from '../components/TactileUI';
import { SPRING_GLASS, SPRING_LIQUID } from '../lib/motionPresets';
import { playClick, playSheetClose, playSheetOpen } from '../lib/sound';

interface PhotoEntry {
  id: string;
  url: string;
  caption: string;
  charId: string;
  charName: string;
  fandomId: string;
  themeColor: string;
}

const GalleryTile: React.FC<{
  photo: PhotoEntry;
  idx: number;
  isHemat: boolean;
  onOpen: (p: PhotoEntry) => void;
}> = React.memo(({ photo, idx, isHemat, onOpen }) => {
  return (
    <motion.div
      initial={isHemat ? false : { opacity: 1, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        isHemat
          ? { duration: 0.1 }
          : { duration: 0.22, delay: Math.min(6, idx) * 0.025, ease: [0.22, 1, 0.36, 1] }
      }
      className="break-inside-avoid"
    >
      <SafePressButton
        pressScale={0.97}
        onClick={() => onOpen(photo)}
        className="group block w-full rounded-lg overflow-hidden kk-glass-card-lite text-left relative"
      >
        <div className="relative w-full overflow-hidden">
          <img
            src={photo.url}
            alt={photo.caption}
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-auto block transition-transform duration-200 group-hover:scale-[1.03] opacity-100"
          />
        </div>
        <div className="p-3 bg-[#EEF1F5]/75 dark:bg-[#1E2129]/80">
          <div className="font-display font-bold text-xs text-[#111318] dark:text-white truncate">
            {photo.charName}
          </div>
          <div className="text-[11px] text-[#111318]/60 dark:text-white/60 truncate">
            {photo.caption}
          </div>
        </div>
      </SafePressButton>
    </motion.div>
  );
});

export const GalleryView: React.FC = () => {
  const { characters, fandoms, openCharacter } = useApp();
  const { isHemat } = useMotionPrefs();
  const [fandomFilter, setFandomFilter] = useState('all');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [lightbox, setLightbox] = useState<PhotoEntry | null>(null);
  useBodyScrollLock(Boolean(lightbox) || filterSheetOpen);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const pinchRef = useRef<{ dist: number; startScale: number } | null>(null);
  const panRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const lastTapRef = useRef(0);

  const openPhoto = (p: PhotoEntry) => {
    playClick();
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setLightbox(p);
  };

  const closePhoto = () => {
    playSheetClose();
    setLightbox(null);
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = { dist: Math.hypot(dx, dy), startScale: scale };
      panRef.current = null;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        setScale((s) => (s > 1.2 ? 1 : 2.1));
        setOffset({ x: 0, y: 0 });
      }
      lastTapRef.current = now;
      panRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        origX: offset.x,
        origY: offset.y,
      };
    }
  };

  const touchRafRef = useRef<number | null>(null);
  const pendingTouchRef = useRef<{ scale?: number; offset?: { x: number; y: number } }>({});

  useEffect(() => {
    return () => {
      if (touchRafRef.current !== null) cancelAnimationFrame(touchRafRef.current);
    };
  }, []);

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const next = Math.max(1, Math.min(3.5, (dist / Math.max(1, pinchRef.current.dist)) * pinchRef.current.startScale));
      pendingTouchRef.current.scale = next;
      if (next <= 1.02) pendingTouchRef.current.offset = { x: 0, y: 0 };
    } else if (e.touches.length === 1 && panRef.current) {
      const dx = e.touches[0].clientX - panRef.current.x;
      const dy = e.touches[0].clientY - panRef.current.y;
      if (scale > 1.05) {
        pendingTouchRef.current.offset = { x: panRef.current.origX + dx, y: panRef.current.origY + dy };
      } else if (dy > 0) {
        pendingTouchRef.current.offset = { x: 0, y: dy };
      }
    } else {
      return;
    }

    if (touchRafRef.current !== null) return;
    touchRafRef.current = requestAnimationFrame(() => {
      touchRafRef.current = null;
      const p = pendingTouchRef.current;
      pendingTouchRef.current = {};
      if (p.scale !== undefined) setScale(p.scale);
      if (p.offset !== undefined) setOffset(p.offset);
    });
  };

  const handleTouchEnd = () => {
    if (touchRafRef.current !== null) {
      cancelAnimationFrame(touchRafRef.current);
      touchRafRef.current = null;
    }
    const pendingOffset = pendingTouchRef.current.offset || offset;
    const pendingScale = pendingTouchRef.current.scale ?? scale;
    pendingTouchRef.current = {};
    pinchRef.current = null;
    if (pendingScale <= 1.05 && pendingOffset.y > 110) {
      closePhoto();
    } else if (pendingScale <= 1.05) {
      setOffset({ x: 0, y: 0 });
    }
    panRef.current = null;
  };

  const photos = useMemo<PhotoEntry[]>(() => {
    const out: PhotoEntry[] = [];
    const seen = new Set<string>();
    for (const c of characters) {
      if (fandomFilter !== 'all' && c.fandomId !== fandomFilter) continue;
      const pushUnique = (id: string, url: string, caption: string) => {
        if (!url) return;
        const key = `${c.id}|${url.slice(0, 64)}|${url.length}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push({
          id,
          url,
          caption,
          charId: c.id,
          charName: c.name,
          fandomId: c.fandomId,
          themeColor: c.themeColor,
        });
      };
      if (c.fullBodyUrl) pushUnique(`${c.id}_fb`, c.fullBodyUrl, `Full Body · ${c.name}`);
      if (c.avatarUrl && c.avatarUrl !== c.fullBodyUrl) {
        pushUnique(`${c.id}_av`, c.avatarUrl, `Potret · ${c.name}`);
      }
      for (const g of c.gallery) {
        pushUnique(g.id, g.url, g.caption || c.name);
      }
    }
    return out;
  }, [characters, fandomFilter]);

  const PAGE_SIZE = 24;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [fandomFilter]);

  useEffect(() => {
    if (visibleCount >= photos.length) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(photos.length, prev + PAGE_SIZE));
        }
      },
      { rootMargin: '280px 0px' }
    );
    io.observe(node);
    return () => io.disconnect();
  }, [visibleCount, photos.length]);

  const visiblePhotos = useMemo(() => photos.slice(0, visibleCount), [photos, visibleCount]);

  useEffect(() => {
    visiblePhotos.forEach((p) => {
      if (!isImageDecoded(p.url)) {
        decodeImageUrl(p.url).catch(() => {});
      }
    });
  }, [visiblePhotos]);

  return (
    <div className="space-y-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] lg:pb-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <AnimatedTitle text="Galeri" accentColor="#0047FF" />
          <p className="text-sm text-[#111318]/60 dark:text-white/60 tabular-nums">
            {photos.length} foto dari seluruh koleksimu.
          </p>
        </div>

        <SafePressButton
          pressScale={0.96}
          type="button"
          onClick={() => {
            playSheetOpen();
            setFilterSheetOpen(true);
          }}
          className="min-h-[42px] px-4 rounded-xl glass-btn text-sm font-bold text-[#111318] dark:text-white inline-flex items-center gap-2 max-w-[220px]"
          aria-haspopup="listbox"
          aria-expanded={filterSheetOpen}
        >
          {fandomFilter !== 'all' && (
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{
                backgroundColor: fandoms.find((f) => f.id === fandomFilter)?.color || '#0047FF',
              }}
            />
          )}
          <span className="truncate">
            {fandomFilter === 'all'
              ? 'Semua universe'
              : fandoms.find((f) => f.id === fandomFilter)?.name || 'Semua universe'}
          </span>
          <ChevronDown size={16} className="opacity-70 shrink-0" />
        </SafePressButton>
      </div>

      {photos.length === 0 ? (
        <EmptyStateIllustration
          title="Belum ada foto yang ditampilkan"
          subtitle="Unggah potret, full body, atau foto galeri pada karakter untuk dilihat di sini."
          icon={<Image size={24} />}
        />
      ) : (
        <>
          <div className="columns-2 sm:columns-3 lg:columns-4 gap-4 space-y-4">
            {visiblePhotos.map((p, idx) => (
              <GalleryTile
                key={p.id}
                photo={p}
                idx={idx}
                isHemat={isHemat}
                onOpen={openPhoto}
              />
            ))}
          </div>
          {photos.length > visibleCount && (
            <div ref={loadMoreRef} className="flex justify-center pt-2">
              <button
                onClick={() => setVisibleCount((prev) => Math.min(photos.length, prev + PAGE_SIZE))}
                className="min-h-[42px] px-5 rounded-xl bg-[#EEF1F5] dark:bg-[#1E2129] text-sm font-bold text-[#111318] dark:text-white hover:bg-[#0047FF] hover:text-white transition-colors tabular-nums"
              >
                Muat lebih banyak ({photos.length - visibleCount} tersisa)
              </button>
            </div>
          )}
        </>
      )}

      <Portal>
        <AnimatePresence>
          {lightbox && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: Math.max(0.35, 1 - Math.max(0, offset.y) / 260) }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-[86] bg-black/92 flex flex-col items-center justify-center p-4 gap-4 touch-none overscroll-contain"
            onClick={closePhoto}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            <div className="absolute top-4 right-4 flex items-center gap-2 z-10" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => setScale((s) => Math.max(1, Number((s - 0.4).toFixed(2))))}
                className="min-h-[42px] min-w-[42px] rounded-xl bg-white/15 text-white flex items-center justify-center"
                aria-label="Perkecil foto"
              >
                <ZoomOut size={18} />
              </button>
              <button
                onClick={() => setScale((s) => Math.min(3.5, Number((s + 0.4).toFixed(2))))}
                className="min-h-[42px] min-w-[42px] rounded-xl bg-white/15 text-white flex items-center justify-center"
                aria-label="Perbesar foto"
              >
                <ZoomIn size={18} />
              </button>
              <button
                onClick={closePhoto}
                className="min-h-[42px] min-w-[42px] rounded-xl bg-white/15 text-white flex items-center justify-center"
                aria-label="Tutup lightbox"
              >
                <X size={20} />
              </button>
            </div>
            <motion.img
              key={lightbox.id}
              src={lightbox.url}
              alt={lightbox.caption}
              initial={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.82, y: 24 }}
              animate={{ opacity: 1, scale, x: offset.x, y: offset.y }}
              exit={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.88 }}
              transition={panRef.current || pinchRef.current ? { duration: 0 } : SPRING_LIQUID}
              className="max-h-[75svh] max-w-[92vw] object-contain rounded-md select-none"
              draggable={false}
              onClick={(e) => e.stopPropagation()}
            />
            <div className="flex flex-wrap items-center justify-center gap-3 text-white text-sm" onClick={(e) => e.stopPropagation()}>
              <span>{lightbox.caption}</span>
              <button
                onClick={() => {
                  const cid = lightbox.charId;
                  closePhoto();
                  openCharacter(cid);
                }}
                className="px-3.5 py-1.5 rounded-md text-xs font-bold text-white"
                style={{ backgroundColor: lightbox.themeColor }}
              >
                Buka profil
              </button>
            </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Portal>

      {/* Stage 5.2: Liquid Glass Universe Filter Bottom Sheet / Picker */}
      <Portal>
        <AnimatePresence>
          {filterSheetOpen && (
            <motion.div
              key="gallery-filter-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => {
                playSheetClose();
                setFilterSheetOpen(false);
              }}
              className="fixed inset-0 z-[82] bg-black/50 flex items-end sm:items-center justify-center p-2 sm:p-4"
            >
              <motion.div
                initial={isHemat ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={isHemat ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.96 }}
                transition={isHemat ? { duration: 0.1 } : SPRING_GLASS}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm"
                role="listbox"
                aria-label="Filter universe"
              >
                <Glass variant="heavy" glare={!isHemat} className="rounded-[26px] p-4 space-y-3 kk-bg-blur max-h-[75svh] flex flex-col">
                  <div className="w-10 h-1 rounded-full bg-[#111318]/20 dark:bg-white/25 mx-auto sm:hidden" />
                  <div className="flex items-center justify-between px-1">
                    <h2 className="font-display font-extrabold text-base text-[#111318] dark:text-white">
                      Filter Universe
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        playSheetClose();
                        setFilterSheetOpen(false);
                      }}
                      className="w-8 h-8 rounded-xl glass-btn flex items-center justify-center text-[#111318]/75 dark:text-white/75"
                      aria-label="Tutup filter"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="space-y-1.5 overflow-y-auto overscroll-contain pr-0.5">
                    <button
                      type="button"
                      role="option"
                      aria-selected={fandomFilter === 'all'}
                      onClick={() => {
                        playClick();
                        setFandomFilter('all');
                        setFilterSheetOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-colors ${
                        fandomFilter === 'all'
                          ? 'bg-[#0047FF] text-white shadow-sm'
                          : 'text-[#111318] dark:text-white hover:bg-[#111318]/[0.06] dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      <span>Semua universe</span>
                      {fandomFilter === 'all' && <Check size={16} />}
                    </button>
                    {fandoms.map((f) => {
                      const active = fandomFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            playClick();
                            setFandomFilter(f.id);
                            setFilterSheetOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-colors ${
                            active
                              ? 'bg-[#0047FF] text-white shadow-sm'
                              : 'text-[#111318] dark:text-white hover:bg-[#111318]/[0.06] dark:hover:bg-white/[0.08]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full shrink-0 ring-1 ring-white/40"
                              style={{ backgroundColor: f.color }}
                            />
                            <span className="truncate">{f.name}</span>
                          </span>
                          {active && <Check size={16} className="shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </Glass>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </Portal>
    </div>
  );
};
