import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Heart, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hexWithAlpha } from '../lib/imageUtils';
import { CharImage } from '../components/CharImage';

export const FavoritesView: React.FC = () => {
  const { characters, fandoms, openCharacter, toggleFavorite, reorderFavorites } = useApp();
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const favs = useMemo(
    () =>
      characters
        .filter((c) => c.isFavorite)
        .sort((a, b) => (a.favoriteOrder ?? 99) - (b.favoriteOrder ?? 99)),
    [characters]
  );

  const moveItem = async (from: number, to: number) => {
    if (to < 0 || to >= favs.length || from === to) return;
    const list = [...favs];
    const [picked] = list.splice(from, 1);
    list.splice(to, 0, picked);
    await reorderFavorites(list.map((c) => c.id));
  };

  return (
    <div className="space-y-6 anim-pop">
      <div>
        <p className="text-sm font-medium text-amber-600 dark:text-amber-400">
          Panggung Sorotan
        </p>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
          Karakter Favorit
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Seret kartu atau gunakan panah untuk mengatur urutan panggung favoritmu.
        </p>
      </div>

      {favs.length === 0 ? (
        <div className="py-20 text-center rounded-3xl bg-white dark:bg-[#171A24] border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">
          Belum ada karakter favorit. Ketuk ikon hati pada karakter mana saja untuk menampilkannya di panggung ini.
        </div>
      ) : (
        <>
          {/* Spotlight Stage */}
          <div className="relative rounded-3xl overflow-hidden bg-slate-950 text-white p-6 sm:p-10 min-h-[340px]">
            {/* Warm spotlight cones */}
            <div
              className="pointer-events-none absolute -top-20 left-1/4 w-64 h-[460px] origin-top anim-spotlight"
              style={{
                background:
                  'conic-gradient(from 165deg at 50% 0%, rgba(251,191,36,0.28), transparent 32deg)',
              }}
            />
            <div
              className="pointer-events-none absolute -top-20 right-1/4 w-64 h-[460px] origin-top anim-spotlight"
              style={{
                animationDelay: '-2.5s',
                background:
                  'conic-gradient(from 165deg at 50% 0%, rgba(245,158,11,0.22), transparent 32deg)',
              }}
            />

            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-6 items-end">
              {favs.slice(0, 3).map((c, idx) => {
                // Visual podium order: #2 left, #1 center, #3 right on desktop
                const orderClass =
                  idx === 0 ? 'sm:order-2' : idx === 1 ? 'sm:order-1' : 'sm:order-3';
                const heightClass = idx === 0 ? 'h-64 sm:h-80' : 'h-52 sm:h-64';
                return (
                  <button
                    key={c.id}
                    onClick={() => openCharacter(c.id)}
                    className={`${orderClass} group flex flex-col items-center text-center`}
                  >
                    <div
                      className={`w-full ${heightClass} flex items-end justify-center relative`}
                    >
                      <div
                        className="absolute bottom-0 w-36 h-10 rounded-full blur-2xl opacity-60"
                        style={{ backgroundColor: c.themeColor }}
                      />
                      <CharImage
                        src={c.fullBodyUrl || c.avatarUrl}
                        alt={c.name}
                        accent={c.themeColor}
                        fit="contain"
                        position="object-bottom"
                        className="h-full w-full relative z-10 transition-transform duration-300 group-hover:-translate-y-2"
                      />
                    </div>
                    <div
                      className="w-full mt-2 pt-3 pb-2 rounded-t-2xl border-t border-white/15"
                      style={{
                        background: `linear-gradient(180deg, ${hexWithAlpha(c.themeColor, 0.35)}, rgba(15,23,42,0.85))`,
                      }}
                    >
                      <div className="font-mono text-xs text-amber-300 font-bold">
                        #{idx + 1}
                      </div>
                      <div className="font-display font-bold text-base truncate px-2">
                        {c.name}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reorderable list */}
          <div className="space-y-2">
            {favs.map((c, idx) => {
              const fm = fandoms.find((f) => f.id === c.fandomId);
              return (
                <div
                  key={c.id}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={async () => {
                    if (dragIdx !== null) await moveItem(dragIdx, idx);
                    setDragIdx(null);
                  }}
                  className={`flex items-center gap-3 p-3 rounded-2xl bg-white dark:bg-[#171A24] border transition-all ${
                    dragIdx === idx
                      ? 'border-amber-500 opacity-60 scale-[0.99]'
                      : 'border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  <div className="cursor-grab text-slate-400 p-1 hidden sm:block">
                    <GripVertical size={18} />
                  </div>
                  <div className="w-8 font-mono font-bold text-sm text-amber-600 dark:text-amber-400 text-center tabular-nums">
                    {idx + 1}
                  </div>
                  <button
                    onClick={() => openCharacter(c.id)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left"
                  >
                    <CharImage
                      src={c.avatarUrl || c.fullBodyUrl}
                      alt={c.name}
                      accent={c.themeColor}
                      className="w-12 h-12 rounded-xl shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                        {c.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {fm?.name || 'Orisinal'}
                        {c.nickname ? ` · ${c.nickname}` : ''}
                      </div>
                    </div>
                  </button>
                  <div className="hidden sm:flex items-center gap-0.5 text-amber-500 text-xs font-mono font-bold mr-2">
                    <Star size={13} fill="currentColor" /> {c.rating}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => moveItem(idx, idx - 1)}
                      disabled={idx === 0}
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center disabled:opacity-30"
                      aria-label="Naikkan urutan"
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      onClick={() => moveItem(idx, idx + 1)}
                      disabled={idx === favs.length - 1}
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center disabled:opacity-30"
                      aria-label="Turunkan urutan"
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      onClick={() => toggleFavorite(c.id)}
                      className="min-h-[38px] min-w-[38px] rounded-xl text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center justify-center"
                      aria-label="Hapus dari favorit"
                    >
                      <Heart size={16} fill="currentColor" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
