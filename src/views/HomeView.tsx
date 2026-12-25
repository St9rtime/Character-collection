import React, { useMemo } from 'react';
import {
  ArrowRight,
  BarChart3,
  Crosshair,
  Gamepad2,
  Heart,
  Layers,
  Plus,
  Ruler,
  Shuffle,
  Star,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hexWithAlpha } from '../lib/imageUtils';
import { CharImage } from '../components/CharImage';

export const HomeView: React.FC = () => {
  const {
    characters,
    fandoms,
    activities,
    huntList,
    settings,
    openCharacter,
    setActiveMenu,
    setSelectedFandomId,
    jumpToHeightCompare,
  } = useApp();

  // Deterministic Character of the Day based on date
  const featured = useMemo(() => {
    if (!characters.length) return null;
    const today = new Date();
    const key = today.getFullYear() * 366 + today.getMonth() * 31 + today.getDate();
    return characters[key % characters.length];
  }, [characters]);

  const newest = useMemo(
    () =>
      [...characters]
        .sort((a, b) => (b.discoveredAt || b.createdAt).localeCompare(a.discoveredAt || a.createdAt))
        .slice(0, 4),
    [characters]
  );

  const favCount = characters.filter((c) => c.isFavorite).length;
  const avgHeight = useMemo(() => {
    const withH = characters.filter((c) => c.heightCm);
    if (!withH.length) return 0;
    return Math.round(withH.reduce((s, c) => s + (c.heightCm || 0), 0) / withH.length);
  }, [characters]);

  const handleRandom = () => {
    if (!characters.length) return;
    const pick = characters[Math.floor(Math.random() * characters.length)];
    openCharacter(pick.id);
  };

  const orderedWidgets = [...settings.widgetPreferences]
    .sort((a, b) => a.order - b.order)
    .filter((w) => w.visible);

  const activeHunt = huntList.filter((h) => !h.found).slice(0, 3);

  return (
    <div className="space-y-6 anim-fade-up">
      {/* Lobby Top Greeting */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-blue-600 dark:text-blue-400">
            Lobi Koleksi
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white text-balance">
            Selamat Datang Kembali
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleRandom}
            disabled={!characters.length}
            className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold flex items-center gap-2 hover:opacity-90 active:scale-95 transition-all disabled:opacity-50"
          >
            <Shuffle size={16} /> Acak Karakter
          </button>
          <button
            onClick={() => setActiveMenu('tambah')}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center gap-2 hover:bg-emerald-700 active:scale-95 transition-all"
          >
            <Plus size={16} /> Tambah
          </button>
        </div>
      </div>

      {/* Render customizable widgets */}
      {orderedWidgets.map((w) => {
        if (w.id === 'hari_ini' && featured) {
          const fm = fandoms.find((f) => f.id === featured.fandomId);
          return (
            <section
              key={w.id}
              className="rounded-3xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171A24] grid grid-cols-1 md:grid-cols-12 items-stretch"
            >
              <div
                className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5"
                style={{
                  background: `linear-gradient(135deg, ${hexWithAlpha(featured.themeColor, 0.14)}, transparent 65%)`,
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <span style={{ color: featured.themeColor }}>Karakter Hari Ini</span>
                    <span aria-hidden="true">·</span>
                    <span>{fm?.name || 'Karakter Orisinal'}</span>
                  </div>
                  <h2 className="font-display font-extrabold text-3xl sm:text-5xl tracking-tight text-slate-900 dark:text-white leading-[1.08] text-balance">
                    {featured.name}
                  </h2>
                  {featured.nickname && (
                    <p className="text-base font-medium" style={{ color: featured.themeColor }}>
                      “{featured.nickname}”
                    </p>
                  )}
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed line-clamp-3">
                    {featured.quote || featured.story}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => openCharacter(featured.id)}
                    className="min-h-[46px] px-5 rounded-xl text-white text-sm font-semibold flex items-center gap-2 transition-transform active:scale-95"
                    style={{ backgroundColor: featured.themeColor }}
                  >
                    Lihat Profil <ArrowRight size={16} />
                  </button>
                  <button
                    onClick={() => jumpToHeightCompare([featured.id])}
                    className="min-h-[46px] px-4 rounded-xl bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2"
                  >
                    <Ruler size={16} /> Ukur Tinggi
                  </button>
                  <div className="ml-auto flex items-center gap-1 text-amber-500 font-mono text-sm font-bold tabular-nums">
                    <Star size={16} fill="currentColor" /> {featured.rating}.0
                  </div>
                </div>
              </div>

              <button
                onClick={() => openCharacter(featured.id)}
                className="md:col-span-5 relative min-h-[260px] md:min-h-[340px] flex items-end justify-center overflow-hidden p-4 pb-0 group"
                style={{
                  background: `radial-gradient(circle at 50% 60%, ${hexWithAlpha(featured.themeColor, 0.25)}, ${hexWithAlpha(featured.themeColor, 0.05)})`,
                }}
              >
                <CharImage
                  src={featured.fullBodyUrl || featured.avatarUrl}
                  alt={featured.name}
                  accent={featured.themeColor}
                  fit="contain"
                  position="object-bottom"
                  className="h-[260px] md:h-[330px] w-full transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </button>
            </section>
          );
        }

        if (w.id === 'statistik') {
          const stats = [
            { label: 'Total Karakter', value: characters.length, sub: `${favCount} favorit` },
            { label: 'Fandom / Universe', value: fandoms.length, sub: 'Termasuk Orisinal' },
            { label: 'Rata-rata Tinggi', value: avgHeight ? `${avgHeight} cm` : '-', sub: 'Karakter terukur' },
            { label: 'Target Buruan', value: huntList.filter((h) => !h.found).length, sub: 'Belum ditemukan' },
          ];
          return (
            <section
              key={w.id}
              className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
            >
              {stats.map((s) => (
                <div
                  key={s.label}
                  className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800"
                >
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {s.label}
                  </div>
                  <div className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 dark:text-white mt-1 tabular-nums">
                    {s.value}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {s.sub}
                  </div>
                </div>
              ))}
            </section>
          );
        }

        if (w.id === 'pintasan') {
          const shortcuts = [
            { label: 'Portal Koleksi', desc: 'Pilih fandom & album kartu', color: '#F97316', icon: Heart, onClick: () => { setSelectedFandomId(null); setActiveMenu('koleksi'); } },
            { label: 'Banding Tinggi', desc: 'Studio ukur presisi', color: '#0D9488', icon: Ruler, onClick: () => setActiveMenu('tinggi') },
            { label: 'Layar VS', desc: 'Radar statistik lintas dunia', color: '#E11D48', icon: BarChart3, onClick: () => setActiveMenu('statistik') },
            { label: 'Main Game', desc: 'Siluet, kuis, gacha', color: '#DB2777', icon: Gamepad2, onClick: () => setActiveMenu('game') },
            { label: 'Tier List', desc: 'Peringkat seret-lepas', color: '#0EA5E9', icon: Layers, onClick: () => setActiveMenu('tier') },
          ];
          return (
            <section key={w.id} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {shortcuts.map((sc) => {
                const Icon = sc.icon;
                return (
                  <button
                    key={sc.label}
                    onClick={sc.onClick}
                    className="p-4 rounded-2xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 text-left hover:-translate-y-0.5 transition-all group"
                  >
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white mb-3 transition-transform group-hover:scale-105"
                      style={{ backgroundColor: sc.color }}
                    >
                      <Icon size={18} />
                    </div>
                    <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      {sc.label}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {sc.desc}
                    </div>
                  </button>
                );
              })}
            </section>
          );
        }

        if (w.id === 'terbaru') {
          return (
            <section key={w.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                  Terbaru Ditemukan
                </h2>
                <button
                  onClick={() => {
                    setSelectedFandomId('all');
                    setActiveMenu('koleksi');
                  }}
                  className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Lihat Semua
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {newest.map((c) => {
                  const fm = fandoms.find((f) => f.id === c.fandomId);
                  return (
                    <button
                      key={c.id}
                      onClick={() => openCharacter(c.id)}
                      className="group rounded-2xl overflow-hidden bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 text-left hover:-translate-y-0.5 transition-all"
                    >
                      <div
                        className="aspect-[4/5] w-full flex items-end justify-center pt-3 overflow-hidden"
                        style={{ backgroundColor: hexWithAlpha(c.themeColor, 0.1) }}
                      >
                        <CharImage
                          src={c.fullBodyUrl || c.avatarUrl}
                          alt={c.name}
                          accent={c.themeColor}
                          fit="contain"
                          position="object-bottom"
                          className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="p-3.5">
                        <div className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                          {c.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {fm?.name || 'Orisinal'}
                          {c.heightCm ? ` · ${c.heightCm} cm` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        }

        if (w.id === 'buruan') {
          return (
            <section
              key={w.id}
              className="rounded-2xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  Daftar Buruan Aktif
                </h2>
                <button
                  onClick={() => setActiveMenu('buruan')}
                  className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                >
                  Kelola
                </button>
              </div>
              {activeHunt.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Semua target buruan sudah ditemukan!
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeHunt.map((h) => (
                    <div key={h.id} className="py-2.5 flex items-center gap-3">
                      <Crosshair size={16} className="text-rose-500 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {h.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {h.source || 'Belum ada sumber'} · Prioritas {h.priority}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        }

        if (w.id === 'aktivitas') {
          return (
            <section
              key={w.id}
              className="rounded-2xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  Aktivitas Terakhir
                </h2>
                <button
                  onClick={() => setActiveMenu('linimasa')}
                  className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                >
                  Buka Linimasa
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activities.slice(0, 6).map((act) => (
                  <div key={act.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <button
                      disabled={!act.characterId}
                      onClick={() => act.characterId && openCharacter(act.characterId)}
                      className="text-left text-slate-700 dark:text-slate-200 hover:underline disabled:no-underline truncate"
                    >
                      {act.text}
                    </button>
                    <span className="text-xs font-mono text-slate-400 whitespace-nowrap shrink-0">
                      {new Date(act.createdAt).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          );
        }

        return null;
      })}
    </div>
  );
};
