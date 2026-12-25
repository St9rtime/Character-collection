import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { Crown, Gift, HelpCircle, RotateCcw, Scissors, Sparkles, Trophy, UserRound } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CharImage } from '../components/CharImage';
import {
  AnimatedCheckIcon,
  AnimatedCounter,
  AnimatedTitle,
  EmptyStateIllustration,
  useMotionPrefs,
} from '../components/TactileUI';
import { SPRING_BOUNCY, SPRING_LIQUID, SPRING_SNAP, burstStickerConfetti } from '../lib/motionPresets';
import { playClick, playPop, playSuccess } from '../lib/sound';

type GameTab = 'siluet' | 'kuis' | 'turnamen' | 'gacha';
const GAME_TAB_ORDER: GameTab[] = ['siluet', 'kuis', 'turnamen', 'gacha'];

export const GamesView: React.FC = () => {
  const { characters, fandoms, settings, updateSettings, openCharacter, logActivity } = useApp();
  const { isHemat, intensity } = useMotionPrefs();
  const [tab, setTab] = useState<GameTab>('siluet');
  const [tabDir, setTabDir] = useState(1);

  const switchTab = (next: GameTab) => {
    const prevIdx = GAME_TAB_ORDER.indexOf(tab);
    const nextIdx = GAME_TAB_ORDER.indexOf(next);
    setTabDir(nextIdx >= prevIdx ? 1 : -1);
    playClick();
    setTab(next);
  };

  // --- 1. TEBAK SILUET ---
  const [silIdx, setSilIdx] = useState(0);
  const [silRevealed, setSilRevealed] = useState(false);
  const [silHint, setSilHint] = useState(false);
  const [silStreak, setSilStreak] = useState(0);
  const [silFeedback, setSilFeedback] = useState<'ok' | 'no' | null>(null);
  const [silPickedId, setSilPickedId] = useState<string | null>(null);

  const silTarget = characters[silIdx % Math.max(1, characters.length)];
  const silOptions = useMemo(() => {
    if (!silTarget) return [];
    const others = characters
      .filter((c) => c.id !== silTarget.id)
      .sort(() => 0.5 - Math.random())
      .slice(0, 3);
    return [silTarget, ...others].sort(() => 0.5 - Math.random());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [silIdx, characters.length]);

  const handleSilGuess = async (id: string) => {
    if (!silTarget || silRevealed) return;
    setSilPickedId(id);
    setSilRevealed(true);
    if (id === silTarget.id) {
      const next = silStreak + 1;
      setSilStreak(next);
      setSilFeedback('ok');
      playSuccess();
      burstStickerConfetti(intensity, [silTarget.themeColor, '#2BB673', '#FFD166']);
      if (next > settings.silhouetteBestStreak) {
        await updateSettings({ silhouetteBestStreak: next });
      }
    } else {
      setSilStreak(0);
      setSilFeedback('no');
      playPop();
    }
  };

  // --- 2. KUIS KARAKTER ---
  const [quizRound, setQuizRound] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizPicked, setQuizPicked] = useState<string | null>(null);

  const quizQuestion = useMemo(() => {
    if (!characters.length) return null;
    const target = characters[quizRound % characters.length];
    const mode = quizRound % 4;
    let prompt = '';
    let answer = '';
    let opts: string[] = [];

    if (mode === 0 && target.heightCm) {
      prompt = `Berapa tinggi badan ${target.name}?`;
      answer = `${target.heightCm} cm`;
      opts = [answer, `${target.heightCm + 6} cm`, `${target.heightCm - 5} cm`, `${target.heightCm + 13} cm`];
    } else if (mode === 1 && target.occupation) {
      prompt = `Apa pekerjaan atau peran utama ${target.name}?`;
      answer = target.occupation;
      opts = Array.from(
        new Set([answer, ...characters.map((c) => c.occupation).filter(Boolean), 'Pedagang Awan', 'Pemburu Bayangan'])
      ).slice(0, 4);
    } else if (mode === 2 && target.quote) {
      prompt = `Siapa pemilik kutipan: "${target.quote}"?`;
      answer = target.name;
      opts = Array.from(new Set([answer, ...characters.map((c) => c.name)])).slice(0, 4);
    } else {
      const fm = fandoms.find((f) => f.id === target.fandomId);
      prompt = `${target.name} berasal dari universe mana?`;
      answer = fm?.name || 'Karakter Orisinal';
      opts = Array.from(new Set([answer, ...fandoms.map((f) => f.name)])).slice(0, 4);
    }
    return {
      prompt,
      answer,
      options: opts.sort(() => 0.5 - Math.random()),
      target,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizRound, characters.length, fandoms.length]);

  // --- 3. TURNAMEN FAVORIT ---
  const [bracket, setBracket] = useState<string[]>([]);
  const [nextRound, setNextRound] = useState<string[]>([]);
  const [championId, setChampionId] = useState<string | null>(null);

  const startTournament = () => {
    const shuffled = [...characters].sort(() => 0.5 - Math.random()).map((c) => c.id);
    setBracket(shuffled);
    setNextRound([]);
    setChampionId(null);
  };

  const pickWinner = async (winId: string) => {
    const updatedNext = [...nextRound, winId];
    const remaining = bracket.slice(2);
    if (remaining.length === 1) {
      updatedNext.push(remaining[0]);
      remaining.length = 0;
    }
    if (remaining.length === 0) {
      if (updatedNext.length === 1) {
        setChampionId(updatedNext[0]);
        setBracket([]);
        setNextRound([]);
        const winner = characters.find((c) => c.id === updatedNext[0]);
        playSuccess();
        burstStickerConfetti(intensity, [winner?.themeColor || '#FF6B1A', '#FFD166', '#0047FF', '#FFFFFF']);
        await updateSettings({
          tournamentWins: {
            ...settings.tournamentWins,
            [updatedNext[0]]: (settings.tournamentWins?.[updatedNext[0]] || 0) + 1,
          },
        });
        if (winner) await logActivity(`${winner.name} menjuarai Turnamen Favorit`, 'game', winner.id);
      } else {
        playPop();
        setBracket(updatedNext);
        setNextRound([]);
      }
    } else {
      playPop();
      setBracket(remaining);
      setNextRound(updatedNext);
    }
  };

  // --- 4. GACHA HARIAN ---
  const todayStr = new Date().toISOString().slice(0, 10);
  const alreadyPulledToday = settings.lastGachaDate === todayStr && settings.lastGachaCharId;
  const [gachaSpinning, setGachaSpinning] = useState(false);
  const [gachaResultId, setGachaResultId] = useState<string | null>(
    alreadyPulledToday ? settings.lastGachaCharId : null
  );
  const [gachaSealed, setGachaSealed] = useState(false);
  const gachaTimerRef = useRef<number | null>(null);

  const finalizeGachaPick = async (forceSkipSeal = false) => {
    if (!characters.length) return;
    const pick = characters[Math.floor(Math.random() * characters.length)];
    setGachaResultId(pick.id);
    setGachaSpinning(false);
    setGachaSealed(!isHemat && !forceSkipSeal);
    playPop();
    if (isHemat || forceSkipSeal) {
      playSuccess();
    }
    await updateSettings({
      lastGachaDate: todayStr,
      lastGachaCharId: pick.id,
      gachaStreak: alreadyPulledToday ? settings.gachaStreak : (settings.gachaStreak || 0) + 1,
    });
    await logActivity(`Mendapat ${pick.name} dari Gacha Harian`, 'game', pick.id);
  };

  const runGacha = async (forceBonus = false) => {
    if (!characters.length) return;
    if (alreadyPulledToday && !forceBonus) return;
    if (gachaTimerRef.current) window.clearTimeout(gachaTimerRef.current);
    playClick();
    setGachaSpinning(true);
    setGachaSealed(false);
    gachaTimerRef.current = window.setTimeout(() => {
      gachaTimerRef.current = null;
      void finalizeGachaPick(false);
    }, isHemat ? 180 : 620);
  };

  const skipGachaAnim = () => {
    if (gachaTimerRef.current) {
      window.clearTimeout(gachaTimerRef.current);
      gachaTimerRef.current = null;
      void finalizeGachaPick(true);
      return;
    }
    if (gachaSealed) {
      handleTearPack();
    }
  };

  const gachaChar = characters.find((c) => c.id === gachaResultId);
  const rarityMeta = useMemo(() => {
    const r = gachaChar?.rating || 3;
    if (r >= 5) return { label: 'LEGENDARIS ★★★★★', glow: 'linear-gradient(135deg, #FFD166 0%, #FF6B1A 50%, #FFD166 100%)', colors: ['#FFD166', '#FF6B1A', '#FFFFFF', '#FFF3B0'] };
    if (r === 4) return { label: 'LANGKA ★★★★', glow: 'linear-gradient(135deg, #0047FF 0%, #5B8CFF 50%, #00C2FF 100%)', colors: ['#0047FF', '#5B8CFF', '#FFFFFF'] };
    return { label: `KOLEKSI ${'★'.repeat(r)}`, glow: 'linear-gradient(135deg, #2BB673 0%, #6EE7B7 100%)', colors: ['#2BB673', '#6EE7B7', '#FFFFFF'] };
  }, [gachaChar?.rating]);

  const handleTearPack = () => {
    if (!gachaSealed) return;
    setGachaSealed(false);
    playSuccess();
    burstStickerConfetti(intensity, rarityMeta.colors);
  };

  const tabs: { id: GameTab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
    { id: 'siluet', label: 'Tebak Siluet', icon: UserRound },
    { id: 'kuis', label: 'Kuis Karakter', icon: HelpCircle },
    { id: 'turnamen', label: 'Turnamen', icon: Trophy },
    { id: 'gacha', label: 'Gacha Harian', icon: Gift },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <AnimatedTitle text="Mini-game" accentColor="#0047FF" />
        <p className="text-sm text-[#111318]/60 dark:text-white/60">
          Tebak siluet, kuis, turnamen favorit, dan gacha harian dari koleksimu.
        </p>
      </div>

      {/* Mode Switcher — 2x2 on narrow phones so "Gacha Harian" never clips */}
      <LayoutGroup id="games-tabs">
        <div className="relative isolate grid grid-cols-2 sm:flex sm:flex-wrap gap-1 p-1 rounded-2xl bg-[#EEF1F5] dark:bg-[#1E2129] border border-[#111318]/8 dark:border-white/10">
          {tabs.map((t) => {
            const Icon = t.icon;
            const act = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => switchTab(t.id)}
                className={`relative min-h-[42px] px-2.5 sm:px-4 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors ${
                  act
                    ? 'text-[#0047FF] dark:text-white'
                    : 'text-[#111318]/60 dark:text-white/60 hover:text-[#111318] dark:hover:text-white'
                }`}
              >
                {act && (
                  <motion.span
                    layoutId="game-tab-line"
                    transition={isHemat ? { duration: 0.14 } : SPRING_LIQUID}
                    className="absolute inset-0 z-0 pointer-events-none rounded-xl bg-white dark:bg-[#0047FF] shadow-sm"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <Icon size={15} /> {t.label}
                </span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      {!characters.length ? (
        <EmptyStateIllustration
          title="Belum ada karakter untuk dimainkan"
          subtitle="Tambahkan minimal 1 karakter agar kamu bisa menebak siluet, kuis, turnamen, dan gacha harian."
          icon={<Trophy size={24} />}
        />
      ) : (
        <motion.div
          key={tab}
          initial={isHemat ? false : { opacity: 1, x: tabDir * 14 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: isHemat ? 0.08 : 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
      {tab === 'siluet' && silTarget ? (
        <div className="rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] p-6 sm:p-8 max-w-2xl mx-auto text-center space-y-5">
          <div className="flex justify-between text-xs font-bold text-[#111318]/60 dark:text-white/60 tabular-nums">
            <span>Streak: <strong className="text-[#0047FF] dark:text-[#5B8CFF]"><AnimatedCounter value={silStreak} /></strong></span>
            <span>Rekor: <strong>{settings.silhouetteBestStreak}</strong></span>
          </div>
          <div className="h-72 rounded-md bg-white dark:bg-[#14161B] flex items-center justify-center p-4">
            <CharImage
              src={silTarget.fullBodyUrl || silTarget.avatarUrl}
              alt={silRevealed ? silTarget.name : 'Siluet misterius'}
              accent={silTarget.themeColor}
              fit="contain"
              position="object-bottom"
              transparentBg
              silhouette={!silRevealed}
              className="h-full w-full"
            />
          </div>
          {silHint && !silRevealed && (
            <p className="text-xs text-[#FF6B1A] font-bold">
              Petunjuk: {silTarget.occupation || silTarget.origin}
              {silTarget.heightCm ? ` (${silTarget.heightCm} cm)` : ''}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            {silOptions.map((opt) => {
              const isCorrect = opt.id === silTarget.id;
              const isWrongPicked = silRevealed && silPickedId === opt.id && !isCorrect;
              let cls = 'bg-white dark:bg-[#14161B] text-[#111318] dark:text-white hover:bg-[#0047FF] hover:text-white';
              if (silRevealed) {
                cls = isCorrect
                  ? 'bg-[#2BB673] text-white'
                  : isWrongPicked
                  ? 'bg-rose-600 text-white'
                  : 'bg-white dark:bg-[#14161B] opacity-45';
              }
              return (
                <motion.button
                  key={opt.id}
                  disabled={silRevealed}
                  whileTap={silRevealed || isHemat ? undefined : { scale: 0.96 }}
                  animate={
                    isHemat
                      ? undefined
                      : isWrongPicked
                      ? { x: [0, -7, 7, -4, 0] }
                      : silRevealed && isCorrect
                      ? { scale: [1, 1.05, 1] }
                      : undefined
                  }
                  transition={{ duration: 0.28, ease: 'easeOut' }}
                  onClick={() => handleSilGuess(opt.id)}
                  className={`min-h-[46px] px-3 rounded-md text-sm font-bold transition-colors flex items-center justify-center gap-1.5 ${cls}`}
                >
                  {silRevealed && isCorrect && <AnimatedCheckIcon size={15} />}
                  <span className="truncate">{opt.name}</span>
                </motion.button>
              );
            })}
          </div>
          <div className="flex items-center justify-center gap-3">
            {!silRevealed && (
              <motion.button
                whileTap={isHemat ? undefined : { scale: 0.96 }}
                onClick={() => setSilHint(true)}
                className="px-4 py-2 rounded-md text-xs font-bold text-white bg-[#FF6B1A]"
              >
                Lihat petunjuk
              </motion.button>
            )}
            {silRevealed && (
              <>
                <span className={`text-sm font-bold ${silFeedback === 'ok' ? 'text-[#2BB673]' : 'text-rose-500'}`}>
                  {silFeedback === 'ok' ? 'Benar!' : `Salah! Itu ${silTarget.name}.`}
                </span>
                <motion.button
                  whileTap={isHemat ? undefined : { scale: 0.96 }}
                  onClick={() => {
                    setSilIdx((i) => i + 1);
                    setSilRevealed(false);
                    setSilHint(false);
                    setSilFeedback(null);
                    setSilPickedId(null);
                  }}
                  className="px-4 py-2 rounded-md bg-[#0047FF] text-white text-xs font-bold"
                >
                  Lanjut
                </motion.button>
              </>
            )}
          </div>
        </div>
      ) : tab === 'kuis' && quizQuestion ? (
        <div className="rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] p-6 sm:p-8 max-w-2xl mx-auto space-y-5">
          <div className="flex justify-between text-xs font-bold text-[#111318]/60 dark:text-white/60 tabular-nums">
            <span className="flex items-center gap-1.5">
              Skor: <strong className="text-[#0047FF] dark:text-[#5B8CFF]"><AnimatedCounter value={quizScore} /></strong>
              {quizPicked === quizQuestion.answer && !isHemat && (
                <motion.span
                  key={`plus-${quizRound}`}
                  initial={{ opacity: 0, y: 6, scale: 0.8 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className="text-[#2BB673] font-extrabold"
                >
                  +10
                </motion.span>
              )}
            </span>
            <span>Rekor terbaik: <strong>{settings.quizBestScore}</strong></span>
          </div>
          <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#111318] dark:text-white text-center text-balance">
            {quizQuestion.prompt}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {quizQuestion.options.map((opt) => {
              const answered = quizPicked !== null;
              const correct = opt === quizQuestion.answer;
              const wrongPicked = answered && opt === quizPicked && !correct;
              let cls = 'bg-white dark:bg-[#14161B] text-[#111318] dark:text-white hover:bg-[#0047FF] hover:text-white';
              if (answered) {
                if (correct) cls = 'bg-[#2BB673] text-white';
                else if (opt === quizPicked) cls = 'bg-rose-600 text-white';
                else cls = 'bg-white dark:bg-[#14161B] opacity-45';
              }
              return (
                <motion.button
                  key={opt}
                  disabled={answered}
                  whileTap={answered || isHemat ? undefined : { scale: 0.96 }}
                  animate={
                    isHemat
                      ? undefined
                      : wrongPicked
                      ? { x: [0, -7, 7, -4, 0] }
                      : answered && correct
                      ? { scale: [1, 1.05, 1] }
                      : undefined
                  }
                  transition={{ duration: 0.28, ease: 'easeOut' }}
                  onClick={async () => {
                    setQuizPicked(opt);
                    if (opt === quizQuestion.answer) {
                      const ns = quizScore + 10;
                      setQuizScore(ns);
                      playSuccess();
                      burstStickerConfetti(intensity, ['#2BB673', '#0047FF', '#FFD166']);
                      if (ns > settings.quizBestScore) {
                        await updateSettings({ quizBestScore: ns });
                      }
                    } else {
                      playPop();
                    }
                  }}
                  className={`min-h-[50px] px-4 rounded-md text-sm font-bold transition-colors flex items-center justify-center gap-1.5 ${cls}`}
                >
                  {answered && correct && <AnimatedCheckIcon size={15} />}
                  <span>{opt}</span>
                </motion.button>
              );
            })}
          </div>
          {quizPicked !== null && (
            <div className="flex justify-center">
              <motion.button
                whileTap={isHemat ? undefined : { scale: 0.96 }}
                onClick={() => {
                  setQuizRound((r) => r + 1);
                  setQuizPicked(null);
                }}
                className="px-5 py-2.5 rounded-md bg-[#0047FF] text-white text-sm font-bold"
              >
                Pertanyaan berikutnya
              </motion.button>
            </div>
          )}
        </div>
      ) : tab === 'turnamen' ? (
        <div className="rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] p-6 sm:p-8 text-center space-y-6">
          {championId ? (
            (() => {
              const champ = characters.find((c) => c.id === championId);
              return (
                <div className="space-y-4 max-w-sm mx-auto">
                  <div className="inline-flex items-center gap-2 text-[#FF6B1A] font-display font-extrabold text-lg">
                    <Crown size={22} /> Juara turnamen
                  </div>
                  {champ && (
                    <>
                      <div className="h-64 rounded-md p-3 flex items-end justify-center" style={{ backgroundColor: champ.themeColor }}>
                        <CharImage src={champ.fullBodyUrl || champ.avatarUrl} alt={champ.name} accent={champ.themeColor} fit="contain" position="object-bottom" transparentBg className="h-full w-full" />
                      </div>
                      <h2 className="font-display font-extrabold text-2xl text-[#111318] dark:text-white">{champ.name}</h2>
                    </>
                  )}
                  <button
                    onClick={startTournament}
                    className="px-5 py-2.5 rounded-md bg-[#0047FF] text-white text-sm font-bold inline-flex items-center gap-2"
                  >
                    <RotateCcw size={15} /> Main lagi
                  </button>
                </div>
              );
            })()
          ) : bracket.length >= 2 ? (
            (() => {
              const a = characters.find((c) => c.id === bracket[0]);
              const b = characters.find((c) => c.id === bracket[1]);
              if (!a || !b) return null;
              return (
                <div className="space-y-5">
                  <div className="text-sm font-bold text-[#111318]/65 dark:text-white/65 tabular-nums">
                    Pilih favoritmu ({bracket.length + nextRound.length} tersisa)
                  </div>
                  <div className="grid grid-cols-2 gap-4 sm:gap-8 max-w-2xl mx-auto">
                    {[a, b].map((fighter) => (
                      <motion.button
                        key={fighter.id}
                        whileTap={isHemat ? undefined : { scale: 0.94 }}
                        transition={SPRING_BOUNCY}
                        onClick={() => pickWinner(fighter.id)}
                        className="group rounded-lg overflow-hidden bg-white dark:bg-[#14161B] hover:ring-2 hover:ring-[#0047FF] transition-all text-center"
                      >
                        <div className="h-56 flex items-end justify-center pt-2" style={{ backgroundColor: fighter.themeColor }}>
                          <CharImage
                            src={fighter.fullBodyUrl || fighter.avatarUrl}
                            alt={fighter.name}
                            accent={fighter.themeColor}
                            fit="contain"
                            position="object-bottom"
                            transparentBg
                            className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="p-3.5 font-display font-extrabold text-base sm:text-lg truncate text-[#111318] dark:text-white">
                          {fighter.name}
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="py-8 space-y-4">
              <Trophy size={40} className="mx-auto text-[#FF6B1A]" />
              <h2 className="font-display font-extrabold text-xl text-[#111318] dark:text-white">Turnamen favorit</h2>
              <p className="text-sm text-[#111318]/60 dark:text-white/60 max-w-md mx-auto">
                Adu seluruh koleksimu satu lawan satu hingga tersisa satu juara mutlak.
              </p>
              <button
                disabled={characters.length < 2}
                onClick={startTournament}
                className="px-6 py-3 rounded-md bg-[#0047FF] text-white font-bold disabled:opacity-50"
              >
                Mulai turnamen ({characters.length} karakter)
              </button>
            </div>
          )}
        </div>
      ) : (
        /* GACHA HARIAN */
        <div className="rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] p-6 sm:p-10 max-w-lg mx-auto text-center space-y-5">
          <div className="text-xs font-bold text-[#111318]/60 dark:text-white/60 tabular-nums">
            Streak harian: <strong className="text-[#0047FF] dark:text-[#5B8CFF]">{settings.gachaStreak || 0} hari</strong>
          </div>

          <div
            className="relative h-80 rounded-xl overflow-hidden flex items-end justify-center p-4"
            style={{
              backgroundColor: gachaChar && !gachaSealed ? gachaChar.themeColor : '#111318',
            }}
          >
            <AnimatePresence mode="wait">
              {gachaSpinning ? (
                <motion.div
                  key="spinning"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.1 }}
                  className="self-center space-y-3 text-white"
                >
                  <Sparkles size={42} className="mx-auto text-[#FF6B1A] animate-spin" />
                  <div className="font-display font-extrabold">Mengocok paket…</div>
                  <button
                    type="button"
                    onClick={skipGachaAnim}
                    className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-bold text-white transition-colors"
                  >
                    Lewati
                  </button>
                </motion.div>
              ) : gachaChar && gachaSealed ? (
                <motion.button
                  key="sealed-pack"
                  type="button"
                  initial={{ opacity: 0, scale: 0.85, rotate: -6 }}
                  animate={{ opacity: 1, scale: 1, rotate: [0, -2, 2, 0] }}
                  exit={{ opacity: 0, scale: 1.25 }}
                  transition={{
                    default: SPRING_BOUNCY,
                    rotate: { duration: 0.42, ease: 'easeInOut' },
                  }}
                  onClick={handleTearPack}
                  className="relative w-52 h-68 self-center rounded-xl overflow-hidden shadow-2xl flex flex-col justify-between text-white border-2 border-white/60 cursor-pointer"
                  style={{ background: rarityMeta.glow }}
                >
                  {/* Perforated tear strip */}
                  <div className="w-full py-2.5 px-3 border-b-2 border-dashed border-white/75 bg-black/15 flex items-center justify-center gap-1.5 text-[11px] font-extrabold tracking-wide">
                    <Scissors size={14} /> KETUK UNTUK SOBEK
                  </div>
                  <div className="flex-1 flex flex-col items-center justify-center p-4 space-y-2">
                    <Sparkles size={38} className="drop-shadow" />
                    <div className="font-display font-extrabold text-sm tracking-wide">
                      {rarityMeta.label}
                    </div>
                  </div>
                  <div className="py-2 text-[10px] font-bold bg-black/15 tracking-widest uppercase">
                    Koleksi Karakter
                  </div>
                </motion.button>
              ) : gachaChar ? (
                <motion.button
                  key={`revealed-${gachaChar.id}`}
                  initial={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.65, y: 24 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={isHemat ? { duration: 0.14 } : SPRING_BOUNCY}
                  onClick={(e) => openCharacter(gachaChar.id, e.currentTarget.getBoundingClientRect())}
                  className="relative h-full w-full flex flex-col items-center justify-end"
                >
                  {!isHemat && (
                    <span
                      className="pointer-events-none absolute top-2 px-3 py-1 rounded-full text-[10px] font-extrabold text-white shadow"
                      style={{ background: rarityMeta.glow }}
                    >
                      {rarityMeta.label}
                    </span>
                  )}
                  <CharImage
                    src={gachaChar.fullBodyUrl || gachaChar.avatarUrl}
                    alt={gachaChar.name}
                    accent={gachaChar.themeColor}
                    fit="contain"
                    position="object-bottom"
                    transparentBg
                    className="h-56 w-full"
                  />
                  <div className="font-display font-extrabold text-lg mt-1 text-white">
                    {gachaChar.name} <span className="text-[#FFD166]">{'★'.repeat(gachaChar.rating)}</span>
                  </div>
                </motion.button>
              ) : (
                <motion.div
                  key="idle"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="self-center space-y-2 text-white/85"
                >
                  <Gift size={48} className="mx-auto text-[#FF6B1A]" />
                  <div className="text-sm font-bold">Siap tarik gacha harianmu?</div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="flex flex-wrap justify-center gap-2.5">
            {gachaChar && gachaSealed ? (
              <motion.button
                whileTap={isHemat ? undefined : { scale: 0.94 }}
                transition={SPRING_SNAP}
                onClick={handleTearPack}
                className="min-h-[46px] px-6 rounded-md bg-[#FF6B1A] hover:opacity-90 text-white font-bold inline-flex items-center gap-2"
              >
                <Scissors size={16} /> Sobek kartu gacha
              </motion.button>
            ) : !alreadyPulledToday ? (
              <motion.button
                whileTap={isHemat ? undefined : { scale: 0.94 }}
                transition={SPRING_SNAP}
                onClick={() => runGacha(false)}
                disabled={gachaSpinning}
                className="min-h-[46px] px-6 rounded-md bg-[#0047FF] hover:opacity-90 text-white font-bold"
              >
                Tarik gacha hari ini
              </motion.button>
            ) : (
              <>
                <span className="text-xs text-[#111318]/60 dark:text-white/60 w-full">
                  Gacha harian sudah ditarik hari ini.
                </span>
                <motion.button
                  whileTap={isHemat ? undefined : { scale: 0.94 }}
                  transition={SPRING_SNAP}
                  onClick={() => runGacha(true)}
                  disabled={gachaSpinning}
                  className="min-h-[42px] px-4 rounded-md bg-[#111318] dark:bg-white text-white dark:text-[#111318] text-xs font-bold"
                >
                  Coba tarik bonus
                </motion.button>
              </>
            )}
          </div>
        </div>
      )}
        </motion.div>
      )}
    </div>
  );
};
