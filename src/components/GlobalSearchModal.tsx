import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Crosshair, FolderOpen, Globe, Search, UserRound, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CharImage } from './CharImage';
import { Portal, useBodyScrollLock } from './Portal';
import { EmptyStateIllustration, useMotionPrefs } from './TactileUI';
import { SPRING_BOUNCY, SPRING_SNAP, getIntensityTransition } from '../lib/motionPresets';
import { playClick, playSheetClose } from '../lib/sound';

export const GlobalSearchModal: React.FC = () => {
  const {
    searchOpen,
    setSearchOpen,
    characters,
    fandoms,
    folders,
    huntList,
    openCharacter,
    setActiveMenu,
    setSelectedFandomId,
  } = useApp();
  const [query, setQuery] = useState('');
  const [viewportStyle, setViewportStyle] = useState<{ top: number; height: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { intensity, isHemat } = useMotionPrefs();

  useBodyScrollLock(searchOpen);

  useEffect(() => {
    if (!searchOpen) return;
    setQuery('');
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);

    const vv = window.visualViewport;
    let lastWidth = window.innerWidth;
    let lastTop = -1;
    let lastH = -1;
    const syncViewport = (fromWindowResize = false) => {
      if (fromWindowResize && !vv && window.innerWidth === lastWidth) {
        return;
      }
      lastWidth = window.innerWidth;
      const nextTop = vv ? vv.offsetTop : 0;
      const nextH = vv ? vv.height : window.innerHeight;
      if (nextTop === lastTop && nextH === lastH) return;
      lastTop = nextTop;
      lastH = nextH;
      setViewportStyle({ top: nextTop, height: nextH });
    };
    const onVvChange = () => syncViewport(false);
    const onWinResize = () => syncViewport(true);
    syncViewport(false);
    vv?.addEventListener('resize', onVvChange);
    vv?.addEventListener('scroll', onVvChange);
    window.addEventListener('resize', onWinResize, { passive: true });
    return () => {
      window.clearTimeout(timer);
      vv?.removeEventListener('resize', onVvChange);
      vv?.removeEventListener('scroll', onVvChange);
      window.removeEventListener('resize', onWinResize);
    };
  }, [searchOpen]);

  const close = () => {
    playSheetClose();
    setSearchOpen(false);
  };

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    const match = (text?: string) => (text || '').toLowerCase().includes(q);
    const charHits = q
      ? characters.filter(
          (c) =>
            match(c.name) ||
            match(c.nickname) ||
            match(c.origin) ||
            match(c.source) ||
            match(c.occupation) ||
            match(c.quote) ||
            c.tags.some((t) => match(t))
        )
      : characters.slice(0, 5);
    const fandomHits = q
      ? fandoms.filter((f) => match(f.name) || match(f.description))
      : fandoms.slice(0, 3);
    const folderHits = q ? folders.filter((f) => match(f.name) || match(f.description)) : [];
    const huntHits = q ? huntList.filter((h) => match(h.name) || match(h.notes)) : [];
    return { charHits, fandomHits, folderHits, huntHits };
  }, [q, characters, fandoms, folders, huntList]);

  const hasAny =
    results.charHits.length ||
    results.fandomHits.length ||
    results.folderHits.length ||
    results.huntHits.length;

  return (
    <Portal>
      <AnimatePresence>
        {searchOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          style={
            viewportStyle
              ? { top: `${viewportStyle.top}px`, height: `${viewportStyle.height}px` }
              : undefined
          }
          className="fixed inset-x-0 top-0 bottom-0 z-[88] flex items-start justify-center pt-4 sm:pt-[8svh] pb-4 px-3 sm:px-4 bg-black/55"
          onClick={close}
        >
          <motion.div
            initial={isHemat ? { opacity: 0 } : { opacity: 0, y: -18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={isHemat ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.96 }}
            transition={getIntensityTransition(intensity, SPRING_BOUNCY)}
            className="w-full max-w-xl max-h-full flex flex-col min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full max-h-full flex flex-col min-h-0 rounded-2xl liquid-glass-heavy liquid-glass-sheen overflow-hidden shadow-2xl">
              <div className="shrink-0 relative z-10 flex items-center gap-3 px-4 py-3 border-b border-[#111318]/10 dark:border-white/12 bg-white/75 dark:bg-[#141720]/75">
                <motion.span
                  key={q.length ? 'typing' : 'idle'}
                  initial={isHemat ? false : { rotate: -24, scale: 0.9 }}
                  animate={{ rotate: 0, scale: 1 }}
                  transition={getIntensityTransition(intensity, SPRING_BOUNCY)}
                  className="text-[#0047FF] dark:text-[#7BA4FF] shrink-0 inline-flex"
                >
                  <Search size={20} />
                </motion.span>
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari nama karakter, fandom, tag, kutipan, atau folder…"
                  className="w-full rounded-xl px-2.5 bg-transparent text-base text-[#111318] dark:text-white placeholder:text-[#111318]/45 dark:placeholder:text-white/45 border border-transparent input-glow min-h-[40px]"
                />
                <button
                  onClick={close}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl glass-btn text-[#111318]/70 dark:text-white/70 transition-colors"
                  aria-label="Tutup pencarian"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain soft-scroll p-3 pb-5 space-y-4">
                {!hasAny && (
                  <EmptyStateIllustration
                    icon={<Search size={22} />}
                    title={`Tidak ada hasil untuk “${query}”`}
                    subtitle="Coba kata kunci lain seperti nama, tag, atau asal universe."
                    className="py-10 bg-transparent dark:bg-transparent"
                  />
                )}

                {results.charHits.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-3 text-xs font-bold text-[#111318]/55 dark:text-white/55">
                      Karakter
                    </div>
                    {results.charHits.map((c, idx) => {
                      const fm = fandoms.find((f) => f.id === c.fandomId);
                      return (
                        <motion.button
                          key={c.id}
                          initial={isHemat ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ ...SPRING_SNAP, delay: idx * 0.025 }}
                          whileTap={isHemat ? undefined : { scale: 0.98 }}
                          onClick={() => {
                            playClick();
                            setSearchOpen(false);
                            openCharacter(c.id);
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/70 dark:hover:bg-white/10 text-left transition-colors"
                        >
                          <CharImage
                            src={c.avatarUrl || c.fullBodyUrl}
                            alt={c.name}
                            accent={c.themeColor}
                            className="w-11 h-11 rounded-lg shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-sm text-[#111318] dark:text-white truncate">
                              {c.name}
                            </div>
                            <div className="text-xs text-[#111318]/60 dark:text-white/60 truncate">
                              {fm?.name || 'Karakter Orisinal'}
                              {c.heightCm ? ` — ${c.heightCm} cm` : ''}
                              {c.occupation ? ` — ${c.occupation}` : ''}
                            </div>
                          </div>
                          <ArrowRight size={16} className="text-[#111318]/40 dark:text-white/40 shrink-0" />
                        </motion.button>
                      );
                    })}
                  </div>
                )}

                {results.fandomHits.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-3 text-xs font-bold text-[#111318]/55 dark:text-white/55">
                      Fandom / universe
                    </div>
                    {results.fandomHits.map((f) => (
                      <motion.button
                        key={f.id}
                        whileTap={isHemat ? undefined : { scale: 0.98 }}
                        onClick={() => {
                          playClick();
                          setSearchOpen(false);
                          setSelectedFandomId(f.id);
                          setActiveMenu('koleksi');
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/70 dark:hover:bg-white/10 text-left transition-colors"
                      >
                        <div
                          className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0 shadow-sm"
                          style={{ backgroundColor: f.color }}
                        >
                          <Globe size={18} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-sm text-[#111318] dark:text-white truncate">
                            {f.name}
                          </div>
                          <div className="text-xs text-[#111318]/60 dark:text-white/60 truncate tabular-nums">
                            {characters.filter((c) => c.fandomId === f.id).length} karakter
                          </div>
                        </div>
                      </motion.button>
                    ))}
                  </div>
                )}

                {results.folderHits.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-3 text-xs font-bold text-[#111318]/55 dark:text-white/55">
                      Folder
                    </div>
                    {results.folderHits.map((fd) => (
                      <button
                        key={fd.id}
                        onClick={() => {
                          playClick();
                          setSearchOpen(false);
                          setActiveMenu('folder');
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/70 dark:hover:bg-white/10 text-left transition-colors"
                      >
                        <FolderOpen size={18} style={{ color: fd.color }} />
                        <span className="text-sm font-bold text-[#111318] dark:text-white">{fd.name}</span>
                      </button>
                    ))}
                  </div>
                )}

                {results.huntHits.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-3 text-xs font-bold text-[#111318]/55 dark:text-white/55">
                      Daftar buruan
                    </div>
                    {results.huntHits.map((h) => (
                      <button
                        key={h.id}
                        onClick={() => {
                          playClick();
                          setSearchOpen(false);
                          setActiveMenu('buruan');
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/70 dark:hover:bg-white/10 text-left transition-colors"
                      >
                        <Crosshair size={18} className="text-[#FF6B1A]" />
                        <span className="text-sm font-bold text-[#111318] dark:text-white">{h.name}</span>
                      </button>
                    ))}
                  </div>
                )}

                {!q && (
                  <div className="px-3 pt-2 border-t border-[#111318]/10 dark:border-white/12 flex items-center gap-2 text-xs text-[#111318]/55 dark:text-white/55">
                    <UserRound size={14} />
                    <span>Tekan Ctrl+K / Cmd+K kapan saja untuk mencari cepat.</span>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </Portal>
  );
};
