import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Trophy, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CharImage } from '../components/CharImage';
import { RadarChart } from '../components/RadarChart';
import { AnimatedCounter, AnimatedTitle, EmptyStateIllustration, useMotionPrefs } from '../components/TactileUI';
import { SPRING_BOUNCY, SPRING_LIQUID } from '../lib/motionPresets';
import { playPop } from '../lib/sound';

export const StatCompareView: React.FC = () => {
  const { characters, fandoms, statPreloadIds, clearStatPreload } = useApp();
  const { isHemat } = useMotionPrefs();
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    characters.slice(0, 2).map((c) => c.id)
  );

  useEffect(() => {
    if (!statPreloadIds.length) return;
    setSelectedIds((prev) => {
      const merged = Array.from(new Set([...statPreloadIds, ...prev])).slice(0, 4);
      return merged;
    });
    clearStatPreload();
  }, [statPreloadIds, clearStatPreload]);

  const fighters = useMemo(
    () =>
      selectedIds
        .map((id) => characters.find((c) => c.id === id))
        .filter(Boolean) as typeof characters,
    [selectedIds, characters]
  );

  const axes = useMemo(() => {
    const labels: string[] = [];
    const seen = new Set<string>();
    for (const c of fighters) {
      for (const s of c.stats) {
        if (!seen.has(s.label)) {
          seen.add(s.label);
          labels.push(s.label);
        }
      }
    }
    return labels.length ? labels : ['Kekuatan', 'Kecepatan', 'Kecerdasan'];
  }, [fighters]);

  const CONTRAST_PALETTE = ['#0047FF', '#FF6B1A', '#10B981', '#E11D48'];
  const colorMap = useMemo(() => {
    const parseRgb = (hex: string) => {
      const h = hex.replace('#', '');
      const full = h.length === 3 ? h.split('').map((ch) => ch + ch).join('') : h;
      const n = parseInt(full, 16);
      if (Number.isNaN(n)) return [0, 71, 255];
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    const dist = (a: string, b: string) => {
      const [r1, g1, b1] = parseRgb(a);
      const [r2, g2, b2] = parseRgb(b);
      return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
    };
    const assigned = new Map<string, string>();
    const used: string[] = [];
    fighters.forEach((c, idx) => {
      let chosen = c.themeColor || CONTRAST_PALETTE[idx % CONTRAST_PALETTE.length];
      if (used.some((u) => dist(u, chosen) < 110)) {
        chosen =
          CONTRAST_PALETTE.find((cand) => used.every((u) => dist(u, cand) >= 110)) ||
          CONTRAST_PALETTE[idx % CONTRAST_PALETTE.length];
      }
      assigned.set(c.id, chosen);
      used.push(chosen);
    });
    return assigned;
  }, [fighters]);

  const series = fighters.map((c, idx) => ({
    id: c.id,
    label: c.name,
    color: colorMap.get(c.id) || CONTRAST_PALETTE[idx % CONTRAST_PALETTE.length],
    dash: idx === 0 ? undefined : ['8 4', '3 3', '10 3 2 3'][(idx - 1) % 3],
    values: axes.map((ax) => c.stats.find((s) => s.label === ax)?.value ?? 0),
  }));

  const totals = fighters.map((c) => ({
    char: c,
    total: axes.reduce((acc, ax) => acc + (c.stats.find((s) => s.label === ax)?.value ?? 0), 0),
  }));
  const winner = [...totals].sort((a, b) => b.total - a.total)[0];

  const toggleChar = (id: string) => {
    playPop();
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <AnimatedTitle text="Banding statistik" accentColor="#0047FF" />
        <p className="text-sm text-[#111318]/60 dark:text-white/60">
          Pilih hingga 4 karakter lintas universe untuk diadu pada grafik radar.
        </p>
      </div>

      {/* Selector Row */}
      <div className="flex flex-wrap gap-2">
        {characters.map((c) => {
          const active = selectedIds.includes(c.id);
          const fm = fandoms.find((f) => f.id === c.fandomId);
          return (
            <motion.button
              key={c.id}
              whileTap={isHemat ? undefined : { scale: 0.94 }}
              animate={isHemat ? undefined : active ? { scale: [1, 1.07, 1] } : { scale: 1 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              onClick={() => toggleChar(c.id)}
              className={`min-h-[40px] px-3.5 rounded-md text-xs font-bold flex items-center gap-2 transition-colors ${
                active ? 'text-white' : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white hover:opacity-85'
              }`}
              style={active ? { backgroundColor: c.themeColor } : undefined}
            >
              <span>{c.name}</span>
              <span className="opacity-70 font-medium hidden sm:inline">{fm?.name || 'Orisinal'}</span>
              {active && <X size={13} />}
            </motion.button>
          );
        })}
      </div>

      {fighters.length === 0 ? (
        <EmptyStateIllustration
          title="Belum ada karakter dipilih"
          subtitle="Pilih minimal 1 karakter di atas untuk menampilkan grafik radar dan adu atribut."
          icon={<Trophy size={24} />}
        />
      ) : (
        <>
          {/* VS Banner */}
          <div className="rounded-lg overflow-hidden bg-[#111318] text-white p-6 sm:p-8 relative">
            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-center gap-5 sm:gap-8">
              {fighters.map((c, idx) => (
                <React.Fragment key={c.id}>
                  <motion.div
                    initial={isHemat ? false : { x: idx % 2 === 0 ? -16 : 16, opacity: 1, scale: 0.96 }}
                    animate={{ x: 0, opacity: 1, scale: 1 }}
                    transition={isHemat ? { duration: 0.14 } : SPRING_BOUNCY}
                    className="flex flex-col items-center text-center gap-2.5"
                  >
                    <div
                      className="w-24 h-28 sm:w-32 sm:h-40 rounded-md p-1 flex items-end justify-center relative overflow-hidden"
                      style={{
                        backgroundColor: c.themeColor,
                      }}
                    >
                      <CharImage
                        src={c.fullBodyUrl || c.avatarUrl}
                        alt={c.name}
                        accent={c.themeColor}
                        fit="contain"
                        position="object-bottom"
                        transparentBg
                        className="w-full h-full"
                      />
                    </div>
                    <div>
                      <div className="font-display font-extrabold text-sm sm:text-base">{c.name}</div>
                      <div className="text-xs font-bold tabular-nums text-white/70">
                        Total <AnimatedCounter value={totals[idx].total} />
                      </div>
                    </div>
                  </motion.div>
                  {idx < fighters.length - 1 && (
                    <motion.div
                      key={`vs-${fighters.map((f) => f.id).join('-')}-${idx}`}
                      initial={isHemat ? false : { scale: 1.4, rotate: -8, opacity: 1 }}
                      animate={{ scale: 1, rotate: 0, opacity: 1 }}
                      transition={isHemat ? { duration: 0.14 } : SPRING_BOUNCY}
                      className="hidden sm:flex font-display font-extrabold text-3xl text-[#FF6B1A] select-none"
                    >
                      VS
                    </motion.div>
                  )}
                </React.Fragment>
              ))}
            </div>
            {winner && fighters.length > 1 && (
              <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-[#FF6B1A]">
                <Trophy size={16} /> Unggul total statistik: {winner.char.name} (<AnimatedCounter value={winner.total} suffix=" poin" />)
              </div>
            )}
          </div>

          {/* Radar + Bar Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] p-6 space-y-4">
              <h2 className="font-display font-extrabold text-lg text-[#111318] dark:text-white text-center">
                Grafik radar
              </h2>
              <RadarChart axes={axes} series={series} size={320} />
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                {fighters.map((c, idx) => {
                  const col = colorMap.get(c.id) || c.themeColor;
                  return (
                    <div key={c.id} className="flex items-center gap-1.5 text-xs font-bold">
                      <span
                        className="w-5 h-0.5 rounded-full inline-block"
                        style={{
                          backgroundColor: idx === 0 ? col : 'transparent',
                          borderTop: `3px ${idx === 0 ? 'solid' : idx === 1 ? 'dashed' : 'dotted'} ${col}`,
                        }}
                      />
                      <span>{c.name}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] p-6 space-y-5">
              <h2 className="font-display font-extrabold text-lg text-[#111318] dark:text-white">
                Perbandingan per atribut
              </h2>
              <div className="space-y-4">
                {axes.map((ax) => {
                  const vals = fighters.map((c) => ({
                    c,
                    v: c.stats.find((s) => s.label === ax)?.value ?? 0,
                  }));
                  const maxV = Math.max(...vals.map((x) => x.v));
                  return (
                    <div key={ax} className="space-y-1.5">
                      <div className="text-xs font-bold text-[#111318] dark:text-white">{ax}</div>
                      {vals.map(({ c, v }) => (
                        <div key={c.id} className="flex items-center gap-2.5 text-xs">
                          <span className="w-24 truncate text-[#111318]/60 dark:text-white/60">
                            {c.name.split(' ')[0]}
                          </span>
                          <div className="flex-1 h-2.5 rounded-sm bg-white dark:bg-[#14161B] overflow-hidden">
                            <motion.div
                              className="h-full w-full rounded-sm origin-left"
                              initial={false}
                              animate={{ scaleX: Math.max(0, Math.min(1, v / 100)) }}
                              transition={isHemat ? { duration: 0.12 } : SPRING_LIQUID}
                              style={{ backgroundColor: colorMap.get(c.id) || c.themeColor }}
                            />
                          </div>
                          <span
                            className={`w-8 text-right tabular-nums font-bold ${
                              fighters.length > 1 && v === maxV ? 'text-[#111318] dark:text-white' : 'text-[#111318]/45 dark:text-white/45'
                            }`}
                          >
                            {v}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
