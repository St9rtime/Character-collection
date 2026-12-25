import React, { useMemo, useRef } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';
import { CalendarDays } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hexWithAlpha } from '../lib/imageUtils';
import { CharImage } from '../components/CharImage';
import { AnimatedTitle, EmptyStateIllustration, useMotionPrefs } from '../components/TactileUI';
import { SPRING_BOUNCY, getIntensityTransition } from '../lib/motionPresets';
import { scrollContainerRef } from '../lib/scrollContainer';

export const TimelineView: React.FC = () => {
  const { characters, fandoms, openCharacter } = useApp();
  const { intensity, isHemat } = useMotionPrefs();
  const listRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: listRef,
    container: scrollContainerRef,
    offset: ['start 78%', 'end 68%'],
  });
  const lineScale = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 30,
    restDelta: 0.001,
  });

  const grouped = useMemo(() => {
    const sorted = [...characters].sort((a, b) =>
      (b.discoveredAt || b.createdAt).localeCompare(a.discoveredAt || a.createdAt)
    );
    const groups: { monthKey: string; label: string; items: typeof characters }[] = [];
    for (const c of sorted) {
      const raw = c.discoveredAt || c.createdAt.slice(0, 10);
      const dt = new Date(raw + (raw.length === 10 ? 'T00:00:00' : ''));
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
      let g = groups.find((x) => x.monthKey === key);
      if (!g) {
        g = { monthKey: key, label, items: [] };
        groups.push(g);
      }
      g.items.push(c);
    }
    return groups;
  }, [characters]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <AnimatedTitle text="Linimasa" accentColor="#0047FF" />
        <p className="text-sm text-[#111318]/60 dark:text-white/60">
          Urutan kronologis karakter yang kamu temukan dan tambahkan.
        </p>
      </div>

      {grouped.length === 0 ? (
        <EmptyStateIllustration
          title="Belum ada catatan linimasa"
          subtitle="Tambahkan karakter ke koleksimu untuk mulai merekam perjalanan waktunya."
          icon={<CalendarDays size={24} />}
        />
      ) : (
        <div ref={listRef} className="space-y-8 relative">
          {/* Scroll-drawn master timeline rail */}
          <div className="absolute left-[11px] sm:left-[15px] top-3 bottom-3 w-[2px] rounded-full bg-[#111318]/12 dark:bg-white/12 overflow-hidden pointer-events-none">
            {!isHemat && (
              <motion.div
                style={{ scaleY: lineScale }}
                className="w-full h-full origin-top bg-gradient-to-b from-[#0047FF] via-[#38BDF8] to-[#FF6B1A]"
              />
            )}
          </div>

          {grouped.map((g) => (
            <section key={g.monthKey} className="space-y-3 relative">
              <motion.div
                initial={isHemat ? false : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="pl-7 sm:pl-9 flex items-center gap-2 text-sm font-display font-extrabold text-[#0047FF] dark:text-[#5B8CFF]"
              >
                <CalendarDays size={16} />
                <span>{g.label}</span>
                <span className="text-xs font-bold text-[#111318]/45 dark:text-white/45 tabular-nums">
                  ({g.items.length})
                </span>
              </motion.div>

              <div className="relative pl-7 sm:pl-9 space-y-3">
                {g.items.map((c, idx) => {
                  const fm = fandoms.find((f) => f.id === c.fandomId);
                  return (
                    <motion.button
                      key={c.id}
                      initial={isHemat ? false : { opacity: 0, y: 12 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 'some' }}
                      transition={{
                        duration: 0.24,
                        ease: [0.22, 1, 0.36, 1],
                        delay: Math.min(0.18, idx * 0.035),
                      }}
                      onClick={() => openCharacter(c.id)}
                      className="group w-full relative flex items-center gap-4 p-4 rounded-xl bg-[#EEF1F5]/92 dark:bg-[#1E2129]/92 text-left hover:opacity-95 transition-opacity"
                    >
                      {/* Dot lights up when entering viewport (no scale) */}
                      <motion.span
                        initial={isHemat ? false : { opacity: 0.3 }}
                        whileInView={{ opacity: 1 }}
                        viewport={{ once: true, amount: 'some' }}
                        transition={{
                          ...getIntensityTransition(intensity, SPRING_BOUNCY),
                          delay: Math.min(0.2, idx * 0.04),
                        }}
                        className="absolute -left-[22px] sm:-left-[26px] w-3.5 h-3.5 rounded-full ring-4 ring-white dark:ring-[#101218]"
                        style={{
                          backgroundColor: c.themeColor,
                        }}
                      />
                      <CharImage
                        src={c.avatarUrl || c.fullBodyUrl}
                        alt={c.name}
                        accent={c.themeColor}
                        className="w-14 h-16 sm:w-16 sm:h-20 rounded-md shrink-0"
                        fit="contain"
                        position="object-bottom"
                        lazy
                        maxDim={240}
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-xs font-bold text-[#111318]/45 dark:text-white/45 tabular-nums">{c.discoveredAt}</div>
                        <div className="font-display font-extrabold text-base sm:text-lg text-[#111318] dark:text-white truncate">
                          {c.name}
                        </div>
                        <div className="text-xs text-[#111318]/60 dark:text-white/60 truncate">
                          {fm?.name || 'Karakter Orisinal'}
                          {c.occupation ? ` — ${c.occupation}` : ''}
                        </div>
                        {c.quote && (
                          <div
                            className="text-xs line-clamp-1 mt-1 font-medium"
                            style={{ color: c.themeColor }}
                          >
                            “{c.quote}”
                          </div>
                        )}
                      </div>
                      <div
                        className="hidden sm:block px-3 py-1 rounded-md text-xs font-bold shrink-0 tabular-nums"
                        style={{
                          backgroundColor: hexWithAlpha(c.themeColor, 0.14),
                          color: c.themeColor,
                        }}
                      >
                        {c.heightCm ? `${c.heightCm} cm` : '-'}
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
