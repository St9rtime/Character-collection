import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Award, CheckCircle2, HelpCircle, Lock } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AnimatedCounter, AnimatedTitle, useMotionPrefs } from '../components/TactileUI';
import { LiquidProgressTube } from '../components/LiquidEffects';
import { SPRING_BOUNCY, burstStickerConfetti } from '../lib/motionPresets';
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

    const foundEggs = new Set(settings.compareEasterEggs || []);

    return [
      { id: 'first', title: 'Kolektor Pemula', desc: 'Memiliki minimal 1 karakter.', cur: characters.length, target: 1, color: '#10B981', secret: false },
      { id: 'trio', title: 'Trio Pertama', desc: 'Mengumpulkan 3 karakter lengkap.', cur: characters.length, target: 3, color: '#2563EB', secret: false },
      { id: 'ten', title: 'Kurator Antusias', desc: 'Mengumpulkan 10 karakter di koleksimu.', cur: characters.length, target: 10, color: '#7C3AED', secret: false },
      { id: 'worlds', title: 'Penjelajah Multiverse', desc: 'Memiliki minimal 3 fandom/universe.', cur: fandoms.length, target: 3, color: '#F97316', secret: false },
      { id: 'fav', title: 'Kurator Panggung', desc: 'Menandai minimal 3 karakter favorit.', cur: favCount, target: 3, color: '#D97706', secret: false },
      { id: 'height', title: 'Pengukur Presisi', desc: 'Mengisi tinggi cm untuk 3 karakter.', cur: withHeight, target: 3, color: '#0D9488', secret: false },
      { id: 'rel', title: 'Perangkai Kisah', desc: 'Mencatat minimal 3 hubungan karakter.', cur: relationships.length, target: 3, color: '#8B5CF6', secret: false },
      { id: 'fold', title: 'Pengarsip Rapi', desc: 'Membuat minimal 2 folder 3D.', cur: folders.length, target: 2, color: '#4F46E5', secret: false },
      { id: 'lineup', title: 'Arsitek Skala', desc: 'Menyimpan susunan perbandingan tinggi.', cur: lineups.length, target: 1, color: '#0284C7', secret: false },
      { id: 'gallery', title: 'Fotografer Koleksi', desc: 'Mengarsipkan 5 foto atau lebih.', cur: totalPhotos, target: 5, color: '#0EA5E9', secret: false },
      { id: 'sil', title: 'Mata Elang', desc: 'Raih streak 3 pada Tebak Siluet.', cur: settings.silhouetteBestStreak, target: 3, color: '#DB2777', secret: false },
      { id: 'tour', title: 'Penguasa Arena', desc: 'Selesaikan 1 Turnamen Favorit.', cur: totalWins, target: 1, color: '#E11D48', secret: false },
      { id: 'egg_duck', title: 'Sahabat Bebek', desc: 'Menemukan bebek karet yang bisa dilempar di layar perbandingan.', cur: foundEggs.has('egg_duck') ? 1 : 0, target: 1, color: '#F59E0B', secret: true },
      { id: 'egg_fusion', title: 'Fusi Kosmik', desc: 'Menyatukan dua karakter menjadi gabungan lucu.', cur: foundEggs.has('egg_fusion') ? 1 : 0, target: 1, color: '#EC4899', secret: true },
      { id: 'egg_vortex', title: 'Pengendali Pusaran', desc: 'Menciptakan pusaran air dengan lingkaran jari.', cur: foundEggs.has('egg_vortex') ? 1 : 0, target: 1, color: '#06B6D4', secret: true },
      { id: 'egg_whale', title: 'Saksi Paus Raksasa', desc: 'Beruntung melihat paus raksasa melintas di balik air.', cur: foundEggs.has('egg_whale') ? 1 : 0, target: 1, color: '#3B82F6', secret: true },
      { id: 'egg_glass_breaker', title: 'Pemecah Kaca', desc: 'Memecahkan gelembung kaca cair di layar pembuka.', cur: foundEggs.has('egg_glass_breaker') ? 1 : 0, target: 1, color: '#38BDF8', secret: true },
      { id: 'egg_water_master', title: 'Master Air', desc: 'Menemukan seluruh rahasia air di halaman Tier List.', cur: foundEggs.has('egg_water_master') ? 1 : 0, target: 1, color: '#0EA5E9', secret: true },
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
        <LiquidProgressTube
          value={totalPct}
          color="#0047FF"
          heightClass="h-3.5"
          animated={!isHemat}
        />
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
              initial={isHemat ? false : { opacity: 0.7, y: 8 }}
              animate={
                isHemat
                  ? { opacity: 1, y: 0 }
                  : isRattling
                  ? { opacity: 1, y: 0, x: [0, -5, 5, -3, 0] }
                  : isNewlyUnlocked
                  ? { opacity: 1, y: 0, scale: [1, 1.04, 1] }
                  : { opacity: 1, y: 0 }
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
              transition={
                isHemat
                  ? { duration: 0.12 }
                  : isRattling || isNewlyUnlocked
                  ? { duration: 0.28, ease: 'easeOut' }
                  : { ...SPRING_BOUNCY, delay: Math.min(0.24, idx * 0.035) }
              }
              className={`relative overflow-hidden text-left p-5 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] space-y-3 transition-opacity group ${
                unlocked
                  ? 'cursor-pointer'
                  : b.secret
                  ? 'opacity-75 cursor-pointer border border-dashed border-[#111318]/20 dark:border-white/20'
                  : 'opacity-70 cursor-pointer'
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
                  {unlocked ? <Award size={20} /> : b.secret ? <HelpCircle size={18} /> : <Lock size={18} />}
                </motion.div>
                {unlocked && (
                  <CheckCircle2 size={18} className="text-[#2BB673] shrink-0" />
                )}
              </div>
              <div className="relative z-10">
                <h2 className="font-display font-extrabold text-base text-[#111318] dark:text-white">
                  {b.secret && !unlocked ? '???' : b.title}
                </h2>
                <p className="text-xs text-[#111318]/60 dark:text-white/60 mt-0.5">
                  {b.secret && !unlocked ? '???' : b.desc}
                </p>
              </div>
              <div className="space-y-1 relative z-10">
                <div className="flex justify-between text-[11px] font-bold tabular-nums text-[#111318]/55 dark:text-white/55">
                  <span>{Math.min(b.cur, b.target)} / {b.target}</span>
                  <span>{pct}%</span>
                </div>
                <LiquidProgressTube
                  value={pct}
                  color={unlocked ? b.color : '#64748B'}
                  heightClass="h-2.5"
                  animated={!isHemat}
                />
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};
