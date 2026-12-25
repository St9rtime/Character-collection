import React, { useMemo } from 'react';
import { Award, CheckCircle2, Lock } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hexWithAlpha } from '../lib/imageUtils';

export const AchievementsView: React.FC = () => {
  const { characters, fandoms, folders, relationships, lineups, settings } = useApp();

  const badges = useMemo(() => {
    const favCount = characters.filter((c) => c.isFavorite).length;
    const withHeight = characters.filter((c) => Boolean(c.heightCm)).length;
    const totalWins = Object.values(settings.tournamentWins || {}).reduce((a, b) => a + b, 0);
    const totalPhotos = characters.reduce(
      (s, c) => s + c.gallery.length + (c.fullBodyUrl ? 1 : 0),
      0
    );

    return [
      { id: 'first', title: 'Kolektor Pemula', desc: 'Memiliki minimal 1 karakter.', cur: characters.length, target: 1, color: '#10B981' },
      { id: 'trio', title: 'Trio Pertama', desc: 'Mengumpulkan 3 karakter lengkap.', cur: characters.length, target: 3, color: '#2563EB' },
      { id: 'ten', title: 'Kurator Antusias', desc: 'Mengumpulkan 10 karakter di koleksimu.', cur: characters.length, target: 10, color: '#7C3AED' },
      { id: 'worlds', title: 'Penjelajah Multiverse', desc: 'Memiliki minimal 3 fandom/universe.', cur: fandoms.length, target: 3, color: '#F97316' },
      { id: 'fav', title: 'Kurator Panggung', desc: 'Menandai minimal 3 karakter favorit.', cur: favCount, target: 3, color: '#D97706' },
      { id: 'height', title: 'Pengukur Presisi', desc: 'Mengisi tinggi cm untuk 3 karakter.', cur: withHeight, target: 3, color: '#0D9488' },
      { id: 'rel', title: 'Perangkai Kisah', desc: 'Mencatat minimal 3 hubungan karakter.', cur: relationships.length, target: 3, color: '#8B5CF6' },
      { id: 'fold', title: 'Pengarsip Rapi', desc: 'Membuat minimal 2 folder 3D.', cur: folders.length, target: 2, color: '#4F46E5' },
      { id: 'lineup', title: 'Arsitek Skala', desc: 'Menyimpan susunan perbandingan tinggi.', cur: lineups.length, target: 1, color: '#0284C7' },
      { id: 'gallery', title: 'Fotografer Koleksi', desc: 'Mengarsipkan 5 foto atau lebih.', cur: totalPhotos, target: 5, color: '#0EA5E9' },
      { id: 'sil', title: 'Mata Elang', desc: 'Raih streak 3 pada Tebak Siluet.', cur: settings.silhouetteBestStreak, target: 3, color: '#DB2777' },
      { id: 'tour', title: 'Penguasa Arena', desc: 'Selesaikan 1 Turnamen Favorit.', cur: totalWins, target: 1, color: '#E11D48' },
    ];
  }, [characters, fandoms, folders, relationships, lineups, settings]);

  const unlockedCount = badges.filter((b) => b.cur >= b.target).length;

  return (
    <div className="space-y-6 anim-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-yellow-600 dark:text-yellow-400">
            Lencana Koleksi
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
            Pencapaian
          </h1>
        </div>
        <div className="font-mono text-sm font-bold tabular-nums text-slate-700 dark:text-slate-200">
          {unlockedCount} / {badges.length} terbuka
        </div>
      </div>

      {/* Overall progress */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 space-y-2.5">
        <div className="flex justify-between text-sm font-semibold">
          <span>Progres Total Lencana</span>
          <span className="font-mono tabular-nums text-yellow-600 dark:text-yellow-400">
            {Math.round((unlockedCount / badges.length) * 100)}%
          </span>
        </div>
        <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all duration-500"
            style={{ width: `${(unlockedCount / badges.length) * 100}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {badges.map((b) => {
          const unlocked = b.cur >= b.target;
          const pct = Math.min(100, Math.round((b.cur / b.target) * 100));
          return (
            <div
              key={b.id}
              className={`p-5 rounded-2xl bg-white dark:bg-[#171A24] border space-y-3 transition-all ${
                unlocked ? 'border-slate-200 dark:border-slate-700' : 'border-slate-200/60 dark:border-slate-800/70 opacity-75'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: unlocked ? hexWithAlpha(b.color, 0.16) : 'rgba(148,163,184,0.14)',
                    color: unlocked ? b.color : '#94A3B8',
                  }}
                >
                  {unlocked ? <Award size={22} /> : <Lock size={19} />}
                </div>
                {unlocked && (
                  <CheckCircle2 size={18} className="text-emerald-500 shrink-0" />
                )}
              </div>
              <div>
                <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  {b.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{b.desc}</p>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500">
                  <span>{Math.min(b.cur, b.target)} / {b.target}</span>
                  <span>{pct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: unlocked ? b.color : '#94A3B8',
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
