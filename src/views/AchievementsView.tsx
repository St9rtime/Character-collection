import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Award, CheckCircle2, Lock } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AnimatedCounter, AnimatedTitle, useMotionPrefs } from '../components/TactileUI';
import { SPRING_BOUNCY, SPRING_LIQUID, burstStickerConfetti } from '../lib/motionPresets';
import { playPop } from '../lib/sound';

export const AchievementsView: React.FC = () => {
  const { characters, fandoms, folders, relationships, lineups, settings } = useApp();
  const { isHemat, intensity } = useMotionPrefs();
  const [spinCounts, setSpinCounts] = useState<Record<string, number>>({});
  const [rattleId, setRattleId] = useState<string | null>(null);
  const [justUnlockedIds, setJustUnlockedIds] = useState<string[]>([]);
  const prevUnlockedRef = useRef<Set<string> | null>(null);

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
  const totalPct = Math.round((unlockedCount / badges.length) * 100);

  useEffect(() => {
    const currentUnlocked = new Set(badges.filter((b) => b.cur >= b.target).map((b) => b.id));
    if (prevUnlockedRef.current === null) {
      prevUnlockedRef.current = currentUnlocked;
      return;
    }
    const newlyOpened = Array.from(currentUnlocked).filter((id) => !prevUnlockedRef.current!.has(id));
    prevUnlockedRef.current = currentUnlocked;
    if (newlyOpened.length > 0) {
      setJustUnlockedIds(newlyOpened);
      if (!isHemat) {
        burstStickerConfetti(intensity === 'ramai' ? 'normal' : intensity, ['#2BB673', '#FFD166', '#0047FF']);
      }
      const timer = window.setTimeout(() => setJustUnlockedIds([]), 1000);
      return () => window.clearTimeout(timer);
    }
  }, [badges, intensity, isHemat]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <AnimatedTitle text="Pencapaian" accentColor="#0047FF" />
        <div className="text-sm font-bold tabular-nums text-[#111318]/70 dark:text-white/70">
          <AnimatedCounter value={unlockedCount} /> / {badges.length} terbuka
        </div>
      </div>

      {/* Overall progress */}
      <div className="p-5 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] space-y-2.5">
        <div className="flex justify-between text-sm font-bold text-[#111318] dark:text-white">
          <span>Progres total lencana</span>
          <span className="tabular-nums text-[#0047FF] dark:text-[#5B8CFF]">
            <AnimatedCounter value={totalPct} suffix="%" />
          </span>
        </div>
        <div className="h-3 rounded-sm bg-white dark:bg-[#14161B] overflow-hidden">
          <motion.div
            className="h-full w-full rounded-sm bg-[#0047FF] origin-left"
            initial={isHemat ? false : { scaleX: 0 }}
            whileInView={{ scaleX: unlockedCount / badges.length }}
            viewport={{ once: true, amount: 'some' }}
            transition={isHemat ? { duration: 0.14 } : SPRING_LIQUID}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {badges.map((b, idx) => {
          const unlocked = b.cur >= b.target;
          const pct = Math.min(100, Math.round((b.cur / b.target) * 100));
          const spins = spinCounts[b.id] || 0;
          const isNewlyUnlocked = justUnlockedIds.includes(b.id);
          const isRattling = rattleId === b.id;
          return (
            <motion.button
              key={b.id}
              type="button"
              initial={isHemat ? false : { opacity: 0.85, y: 8, scale: 0.985 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 'some', margin: '100px 0px' }}
              animate={
                isHemat
                  ? undefined
                  : isRattling
                  ? { x: [0, -5, 5, -3, 0] }
                  : isNewlyUnlocked
                  ? { scale: [1, 1.05, 1] }
                  : undefined
              }
              onClick={() => {
                if (!unlocked) {
                  playPop();
                  setRattleId(b.id);
                  window.setTimeout(() => setRattleId((cur) => (cur === b.id ? null : cur)), 300);
                  return;
                }
                playPop();
                setSpinCounts((prev) => ({ ...prev, [b.id]: (prev[b.id] || 0) + 1 }));
                if (!isHemat) {
                  burstStickerConfetti('normal', [b.color, '#FFD166', '#FFFFFF']);
                }
              }}
              whileTap={isHemat || !unlocked ? undefined : { scale: 0.96 }}
              transition={
                isHemat
                  ? { duration: 0.12 }
                  : isRattling || isNewlyUnlocked
                  ? { duration: 0.28, ease: 'easeOut' }
                  : { ...SPRING_BOUNCY, delay: Math.min(0.24, idx * 0.035) }
              }
              className={`relative overflow-hidden text-left p-5 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] space-y-3 transition-opacity group ${
                unlocked ? 'cursor-pointer' : 'opacity-70 cursor-pointer'
              }`}
            >
              {/* Glossy shimmer sweep on unlocked badges */}
              {unlocked && !isHemat && (
                <motion.span
                  key={`shine-${spins}`}
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-20 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                  initial={{ x: '0%', opacity: 0 }}
                  animate={{ x: '420%', opacity: [0, 0.85, 0] }}
                  transition={{ duration: 0.85, ease: 'easeOut' }}
                />
              )}
              <div className="flex items-start justify-between gap-3 relative z-10">
                <motion.div
                  className="w-10 h-10 rounded-md flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: unlocked ? b.color : 'rgba(17,19,24,0.12)',
                    color: unlocked ? '#FFFFFF' : '#6B7280',
                  }}
                  animate={
                    unlocked && !isHemat ? { rotateY: spins * 360 } : { rotateY: 0 }
                  }
                  whileHover={unlocked && !isHemat ? { rotateY: spins * 360 + 180 } : undefined}
                  transition={{ type: 'spring', stiffness: 210, damping: 18 }}
                >
                  {unlocked ? <Award size={20} /> : <Lock size={18} />}
                </motion.div>
                {unlocked && (
                  <CheckCircle2 size={18} className="text-[#2BB673] shrink-0" />
                )}
              </div>
              <div className="relative z-10">
                <h2 className="font-display font-extrabold text-base text-[#111318] dark:text-white">
                  {b.title}
                </h2>
                <p className="text-xs text-[#111318]/60 dark:text-white/60 mt-0.5">{b.desc}</p>
              </div>
              <div className="space-y-1 relative z-10">
                <div className="flex justify-between text-[11px] font-bold tabular-nums text-[#111318]/55 dark:text-white/55">
                  <span>{Math.min(b.cur, b.target)} / {b.target}</span>
                  <span>{pct}%</span>
                </div>
                <div className="h-1.5 rounded-sm bg-white dark:bg-[#14161B] overflow-hidden">
                  <motion.div
                    className="h-full w-full rounded-sm origin-left"
                    initial={isHemat ? false : { scaleX: 0 }}
                    whileInView={{ scaleX: pct / 100 }}
                    viewport={{ once: true, amount: 'some' }}
                    transition={
                      isHemat
                        ? { duration: 0.14 }
                        : { ...SPRING_LIQUID, delay: Math.min(0.22, idx * 0.03) }
                    }
                    style={{
                      backgroundColor: unlocked ? b.color : '#94A3B8',
                    }}
                  />
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};
