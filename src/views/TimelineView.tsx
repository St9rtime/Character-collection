import React, { useMemo } from 'react';
import { CalendarDays } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hexWithAlpha } from '../lib/imageUtils';
import { CharImage } from '../components/CharImage';

export const TimelineView: React.FC = () => {
  const { characters, fandoms, openCharacter } = useApp();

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
    <div className="space-y-6 anim-slide">
      <div>
        <p className="text-sm font-medium text-amber-700 dark:text-amber-400">
          Jejak Penemuan
        </p>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
          Linimasa Koleksi
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Urutan kronologis karakter yang kamu temukan dan tambahkan.
        </p>
      </div>

      {grouped.length === 0 ? (
        <div className="py-16 text-center rounded-3xl bg-white dark:bg-[#171A24] border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">
          Belum ada catatan linimasa.
        </div>
      ) : (
        <div className="space-y-8 relative">
          {grouped.map((g) => (
            <section key={g.monthKey} className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-display font-bold text-amber-700 dark:text-amber-400">
                <CalendarDays size={16} />
                <span>{g.label}</span>
                <span className="text-xs font-mono font-normal text-slate-400">
                  · {g.items.length} karakter
                </span>
              </div>

              <div className="relative pl-6 sm:pl-8 space-y-3">
                <div className="absolute left-2 sm:left-3 top-2 bottom-2 w-px bg-amber-300 dark:bg-amber-800/70" />
                {g.items.map((c) => {
                  const fm = fandoms.find((f) => f.id === c.fandomId);
                  return (
                    <button
                      key={c.id}
                      onClick={() => openCharacter(c.id)}
                      className="w-full relative flex items-center gap-4 p-4 rounded-2xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 text-left hover:-translate-y-0.5 transition-all"
                    >
                      <span
                        className="absolute -left-[22px] sm:-left-[26px] w-3 h-3 rounded-full ring-4 ring-[#F7F6F2] dark:ring-[#0F1117]"
                        style={{ backgroundColor: c.themeColor }}
                      />
                      <CharImage
                        src={c.avatarUrl || c.fullBodyUrl}
                        alt={c.name}
                        accent={c.themeColor}
                        className="w-14 h-16 sm:w-16 sm:h-20 rounded-xl shrink-0"
                        fit="contain"
                        position="object-bottom"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-xs font-mono text-slate-400">{c.discoveredAt}</div>
                        <div className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white truncate">
                          {c.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {fm?.name || 'Karakter Orisinal'}
                          {c.occupation ? ` · ${c.occupation}` : ''}
                        </div>
                        {c.quote && (
                          <div
                            className="text-xs italic line-clamp-1 mt-1"
                            style={{ color: c.themeColor }}
                          >
                            “{c.quote}”
                          </div>
                        )}
                      </div>
                      <div
                        className="hidden sm:block px-3 py-1 rounded-lg text-xs font-mono font-bold shrink-0"
                        style={{
                          backgroundColor: hexWithAlpha(c.themeColor, 0.12),
                          color: c.themeColor,
                        }}
                      >
                        {c.heightCm ? `${c.heightCm} cm` : '-'}
                      </div>
                    </button>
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
