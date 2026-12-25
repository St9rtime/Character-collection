import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface PhotoEntry {
  id: string;
  url: string;
  caption: string;
  charId: string;
  charName: string;
  fandomId: string;
  themeColor: string;
}

export const GalleryView: React.FC = () => {
  const { characters, fandoms, openCharacter } = useApp();
  const [fandomFilter, setFandomFilter] = useState('all');
  const [lightbox, setLightbox] = useState<PhotoEntry | null>(null);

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

  return (
    <div className="space-y-6 anim-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-sky-600 dark:text-sky-400">
            Arsip Visual
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
            Galeri Masonry
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {photos.length} foto dari seluruh koleksimu.
          </p>
        </div>

        <select
          value={fandomFilter}
          onChange={(e) => setFandomFilter(e.target.value)}
          className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 text-sm font-semibold"
        >
          <option value="all">Semua Universe</option>
          {fandoms.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </div>

      {photos.length === 0 ? (
        <div className="py-16 text-center rounded-3xl bg-white dark:bg-[#171A24] border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">
          Belum ada foto yang ditampilkan.
        </div>
      ) : (
        <div className="columns-2 sm:columns-3 lg:columns-4 gap-3.5 space-y-3.5">
          {photos.map((p) => (
            <button
              key={p.id}
              onClick={() => setLightbox(p)}
              className="group break-inside-avoid block w-full rounded-2xl overflow-hidden bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 text-left relative"
            >
              <img
                src={p.url}
                alt={p.caption}
                referrerPolicy="no-referrer"
                className="w-full h-auto block transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div className="p-2.5 bg-white dark:bg-[#171A24]">
                <div className="font-display font-bold text-xs text-slate-900 dark:text-white truncate">
                  {p.charName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {p.caption}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4 gap-4"
          onClick={() => setLightbox(null)}
        >
          <button
            onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/15 text-white flex items-center justify-center"
          >
            <X size={22} />
          </button>
          <img
            src={lightbox.url}
            alt={lightbox.caption}
            className="max-h-[78vh] max-w-[92vw] object-contain rounded-xl"
            onClick={(e) => e.stopPropagation()}
          />
          <div className="flex items-center gap-3 text-white text-sm" onClick={(e) => e.stopPropagation()}>
            <span>{lightbox.caption}</span>
            <button
              onClick={() => {
                const cid = lightbox.charId;
                setLightbox(null);
                openCharacter(cid);
              }}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white"
              style={{ backgroundColor: lightbox.themeColor }}
            >
              Buka Profil
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
