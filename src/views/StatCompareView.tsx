import React, { useEffect, useMemo, useState } from 'react';
import { Trophy, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hexWithAlpha } from '../lib/imageUtils';
import { CharImage } from '../components/CharImage';
import { RadarChart } from '../components/RadarChart';

export const StatCompareView: React.FC = () => {
  const { characters, fandoms, statPreloadIds, clearStatPreload } = useApp();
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

  const series = fighters.map((c) => ({
    id: c.id,
    label: c.name,
    color: c.themeColor,
    values: axes.map((ax) => c.stats.find((s) => s.label === ax)?.value ?? 0),
  }));

  const totals = fighters.map((c) => ({
    char: c,
    total: axes.reduce((acc, ax) => acc + (c.stats.find((s) => s.label === ax)?.value ?? 0), 0),
  }));
  const winner = [...totals].sort((a, b) => b.total - a.total)[0];

  const toggleChar = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  return (
    <div className="space-y-6 anim-pop">
      <div>
        <p className="text-sm font-medium text-rose-600 dark:text-rose-400">
          Layar VS
        </p>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
          Banding Statistik
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Pilih hingga 4 karakter dari universe mana saja untuk dibandingkan dengan grafik radar.
        </p>
      </div>

      {/* Selector Row */}
      <div className="flex flex-wrap gap-2">
        {characters.map((c) => {
          const active = selectedIds.includes(c.id);
          const fm = fandoms.find((f) => f.id === c.fandomId);
          return (
            <button
              key={c.id}
              onClick={() => toggleChar(c.id)}
              className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold border flex items-center gap-2 transition-all ${
                active ? 'text-white border-transparent shadow-sm' : 'bg-white dark:bg-[#171A24] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
              }`}
              style={active ? { backgroundColor: c.themeColor } : undefined}
            >
              <span>{c.name}</span>
              <span className="opacity-75 font-normal hidden sm:inline">· {fm?.name || 'Orisinal'}</span>
              {active && <X size={13} />}
            </button>
          );
        })}
      </div>

      {fighters.length === 0 ? (
        <div className="py-16 text-center rounded-3xl bg-white dark:bg-[#171A24] border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">
          Pilih minimal 1 karakter di atas untuk menampilkan grafik radar.
        </div>
      ) : (
        <>
          {/* VS Banner */}
          <div className="rounded-3xl overflow-hidden bg-slate-950 text-white p-5 sm:p-8 relative">
            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-center gap-4 sm:gap-8">
              {fighters.map((c, idx) => (
                <React.Fragment key={c.id}>
                  <div className="flex flex-col items-center text-center gap-2">
                    <div
                      className="w-24 h-28 sm:w-32 sm:h-40 rounded-2xl p-1 flex items-end justify-center relative overflow-hidden border-2"
                      style={{
                        borderColor: c.themeColor,
                        backgroundColor: hexWithAlpha(c.themeColor, 0.2),
                      }}
                    >
                      <CharImage
                        src={c.fullBodyUrl || c.avatarUrl}
                        alt={c.name}
                        accent={c.themeColor}
                        fit="contain"
                        position="object-bottom"
                        className="w-full h-full"
                      />
                    </div>
                    <div>
                      <div className="font-display font-extrabold text-sm sm:text-base">{c.name}</div>
                      <div className="font-mono text-xs tabular-nums" style={{ color: c.themeColor }}>
                        Total {totals[idx].total}
                      </div>
                    </div>
                  </div>
                  {idx < fighters.length - 1 && (
                    <div className="hidden sm:flex font-display font-extrabold text-3xl text-rose-500 italic select-none">
                      VS
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>
            {winner && fighters.length > 1 && (
              <div className="mt-6 flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-amber-300">
                <Trophy size={16} /> Unggul Total Statistik: {winner.char.name} ({winner.total} poin)
              </div>
            )}
          </div>

          {/* Radar + Bar Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white text-center">
                Grafik Radar
              </h2>
              <RadarChart axes={axes} series={series} size={320} />
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                {fighters.map((c) => (
                  <div key={c.id} className="flex items-center gap-1.5 text-xs font-semibold">
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.themeColor }} />
                    <span>{c.name}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-6 space-y-5">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Perbandingan per Atribut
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
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-200">{ax}</div>
                      {vals.map(({ c, v }) => (
                        <div key={c.id} className="flex items-center gap-2.5 text-xs">
                          <span className="w-24 truncate text-slate-500 dark:text-slate-400">
                            {c.name.split(' ')[0]}
                          </span>
                          <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{ width: `${v}%`, backgroundColor: c.themeColor }}
                            />
                          </div>
                          <span
                            className={`w-8 text-right font-mono tabular-nums font-bold ${
                              fighters.length > 1 && v === maxV ? 'text-slate-900 dark:text-white' : 'text-slate-400'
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
