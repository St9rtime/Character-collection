import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Crosshair, FolderOpen, Globe, Search, UserRound, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CharImage } from './CharImage';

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
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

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

  if (!searchOpen) return null;

  const hasAny =
    results.charHits.length ||
    results.fandomHits.length ||
    results.folderHits.length ||
    results.huntHits.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-black/50 backdrop-blur-sm"
      onClick={() => setSearchOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden anim-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">
          <Search size={20} className="text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama karakter, fandom, tag, kutipan, atau folder…"
            className="w-full bg-transparent text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none min-h-[40px]"
          />
          <button
            onClick={() => setSearchOpen(false)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Tutup pencarian"
          >
            <X size={18} />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto soft-scroll p-3 space-y-4">
          {!hasAny && (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Tidak ditemukan hasil untuk “{query}”.
            </div>
          )}

          {results.charHits.length > 0 && (
            <div className="space-y-1">
              <div className="px-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Karakter
              </div>
              {results.charHits.map((c) => {
                const fm = fandoms.find((f) => f.id === c.fandomId);
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      setSearchOpen(false);
                      openCharacter(c.id);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800/70 text-left transition-colors"
                  >
                    <CharImage
                      src={c.avatarUrl || c.fullBodyUrl}
                      alt={c.name}
                      accent={c.themeColor}
                      className="w-11 h-11 rounded-xl shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {c.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {fm?.name || 'Karakter Orisinal'}
                        {c.heightCm ? ` · ${c.heightCm} cm` : ''}
                        {c.occupation ? ` · ${c.occupation}` : ''}
                      </div>
                    </div>
                    <ArrowRight size={16} className="text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}

          {results.fandomHits.length > 0 && (
            <div className="space-y-1">
              <div className="px-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Fandom / Universe
              </div>
              {results.fandomHits.map((f) => (
                <button
                  key={f.id}
                  onClick={() => {
                    setSearchOpen(false);
                    setSelectedFandomId(f.id);
                    setActiveMenu('koleksi');
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800/70 text-left transition-colors"
                >
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: f.color }}
                  >
                    <Globe size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {f.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {characters.filter((c) => c.fandomId === f.id).length} karakter
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {results.folderHits.length > 0 && (
            <div className="space-y-1">
              <div className="px-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Folder
              </div>
              {results.folderHits.map((fd) => (
                <button
                  key={fd.id}
                  onClick={() => {
                    setSearchOpen(false);
                    setActiveMenu('folder');
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800/70 text-left"
                >
                  <FolderOpen size={18} style={{ color: fd.color }} />
                  <span className="text-sm font-medium text-slate-900 dark:text-white">{fd.name}</span>
                </button>
              ))}
            </div>
          )}

          {results.huntHits.length > 0 && (
            <div className="space-y-1">
              <div className="px-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Daftar Buruan
              </div>
              {results.huntHits.map((h) => (
                <button
                  key={h.id}
                  onClick={() => {
                    setSearchOpen(false);
                    setActiveMenu('buruan');
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800/70 text-left"
                >
                  <Crosshair size={18} className="text-rose-500" />
                  <span className="text-sm font-medium text-slate-900 dark:text-white">{h.name}</span>
                </button>
              ))}
            </div>
          )}

          {!q && (
            <div className="px-3 pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-2 text-xs text-slate-400">
              <UserRound size={14} />
              <span>Tekan Ctrl+K / Cmd+K kapan saja untuk mencari cepat.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
