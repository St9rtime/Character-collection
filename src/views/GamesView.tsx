import React, { useMemo, useState } from 'react';
import { Crown, Gift, HelpCircle, RotateCcw, Sparkles, Trophy, UserRound } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hexWithAlpha } from '../lib/imageUtils';
import { CharImage } from '../components/CharImage';

type GameTab = 'siluet' | 'kuis' | 'turnamen' | 'gacha';

export const GamesView: React.FC = () => {
  const { characters, fandoms, settings, updateSettings, openCharacter, logActivity } = useApp();
  const [tab, setTab] = useState<GameTab>('siluet');

  // --- 1. TEBAK SILUET ---
  const [silIdx, setSilIdx] = useState(0);
  const [silRevealed, setSilRevealed] = useState(false);
  const [silHint, setSilHint] = useState(false);
  const [silStreak, setSilStreak] = useState(0);
  const [silFeedback, setSilFeedback] = useState<'ok' | 'no' | null>(null);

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
    setSilRevealed(true);
    if (id === silTarget.id) {
      const next = silStreak + 1;
      setSilStreak(next);
      setSilFeedback('ok');
      if (next > settings.silhouetteBestStreak) {
        await updateSettings({ silhouetteBestStreak: next });
      }
    } else {
      setSilStreak(0);
      setSilFeedback('no');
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
        await updateSettings({
          tournamentWins: {
            ...settings.tournamentWins,
            [updatedNext[0]]: (settings.tournamentWins?.[updatedNext[0]] || 0) + 1,
          },
        });
        if (winner) await logActivity(`${winner.name} menjuarai Turnamen Favorit`, 'game', winner.id);
      } else {
        setBracket(updatedNext);
        setNextRound([]);
      }
    } else {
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

  const runGacha = async (forceBonus = false) => {
    if (!characters.length) return;
    if (alreadyPulledToday && !forceBonus) return;
    setGachaSpinning(true);
    setTimeout(async () => {
      const pick = characters[Math.floor(Math.random() * characters.length)];
      setGachaResultId(pick.id);
      setGachaSpinning(false);
      await updateSettings({
        lastGachaDate: todayStr,
        lastGachaCharId: pick.id,
        gachaStreak: alreadyPulledToday ? settings.gachaStreak : (settings.gachaStreak || 0) + 1,
      });
      await logActivity(`Mendapat ${pick.name} dari Gacha Harian`, 'game', pick.id);
    }, 950);
  };

  const gachaChar = characters.find((c) => c.id === gachaResultId);

  const tabs: { id: GameTab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
    { id: 'siluet', label: 'Tebak Siluet', icon: UserRound },
    { id: 'kuis', label: 'Kuis Karakter', icon: HelpCircle },
    { id: 'turnamen', label: 'Turnamen', icon: Trophy },
    { id: 'gacha', label: 'Gacha Harian', icon: Gift },
  ];

  return (
    <div className="space-y-6 anim-pop">
      <div>
        <p className="text-sm font-medium text-pink-600 dark:text-pink-400">
          Ruang Bermain
        </p>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
          Mini-Game Koleksi
        </h1>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const act = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors ${
                act
                  ? 'bg-pink-600 text-white'
                  : 'bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Icon size={16} /> {t.label}
            </button>
          );
        })}
      </div>

      {!characters.length ? (
        <div className="p-12 text-center rounded-3xl bg-white dark:bg-[#171A24] text-slate-500">
          Tambahkan minimal 1 karakter untuk bermain.
        </div>
      ) : tab === 'siluet' && silTarget ? (
        <div className="rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 max-w-2xl mx-auto text-center space-y-5">
          <div className="flex justify-between text-xs font-mono text-slate-500">
            <span>Streak: <strong className="text-pink-600">{silStreak}</strong></span>
            <span>Rekor: <strong>{settings.silhouetteBestStreak}</strong></span>
          </div>
          <div className="h-72 rounded-2xl bg-slate-100 dark:bg-slate-900 flex items-center justify-center p-4">
            <CharImage
              src={silTarget.fullBodyUrl || silTarget.avatarUrl}
              alt={silRevealed ? silTarget.name : 'Siluet misterius'}
              accent={silTarget.themeColor}
              fit="contain"
              position="object-bottom"
              silhouette={!silRevealed}
              className="h-full w-full"
            />
          </div>
          {silHint && !silRevealed && (
            <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">
              Petunjuk: {silTarget.occupation || silTarget.origin}
              {silTarget.heightCm ? ` · ${silTarget.heightCm} cm` : ''}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            {silOptions.map((opt) => {
              const isCorrect = opt.id === silTarget.id;
              let cls = 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-pink-50 dark:hover:bg-pink-950/40';
              if (silRevealed) {
                cls = isCorrect
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 opacity-50';
              }
              return (
                <button
                  key={opt.id}
                  disabled={silRevealed}
                  onClick={() => handleSilGuess(opt.id)}
                  className={`min-h-[46px] px-3 rounded-xl text-sm font-semibold transition-colors ${cls}`}
                >
                  {opt.name}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-center gap-3">
            {!silRevealed && (
              <button
                onClick={() => setSilHint(true)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-amber-700 bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300"
              >
                Lihat Petunjuk
              </button>
            )}
            {silRevealed && (
              <>
                <span className={`text-sm font-bold ${silFeedback === 'ok' ? 'text-emerald-600' : 'text-rose-500'}`}>
                  {silFeedback === 'ok' ? 'Benar!' : `Salah! Itu ${silTarget.name}.`}
                </span>
                <button
                  onClick={() => {
                    setSilIdx((i) => i + 1);
                    setSilRevealed(false);
                    setSilHint(false);
                    setSilFeedback(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-pink-600 text-white text-xs font-semibold"
                >
                  Lanjut
                </button>
              </>
            )}
          </div>
        </div>
      ) : tab === 'kuis' && quizQuestion ? (
        <div className="rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 max-w-2xl mx-auto space-y-5">
          <div className="flex justify-between text-xs font-mono text-slate-500">
            <span>Skor: <strong className="text-pink-600">{quizScore}</strong></span>
            <span>Rekor Terbaik: <strong>{settings.quizBestScore}</strong></span>
          </div>
          <h2 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white text-center text-balance">
            {quizQuestion.prompt}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {quizQuestion.options.map((opt) => {
              const answered = quizPicked !== null;
              const correct = opt === quizQuestion.answer;
              let cls = 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white hover:bg-pink-50 dark:hover:bg-pink-950/30';
              if (answered) {
                if (correct) cls = 'bg-emerald-600 text-white';
                else if (opt === quizPicked) cls = 'bg-rose-600 text-white';
                else cls = 'bg-slate-100 dark:bg-slate-800 opacity-50';
              }
              return (
                <button
                  key={opt}
                  disabled={answered}
                  onClick={async () => {
                    setQuizPicked(opt);
                    if (opt === quizQuestion.answer) {
                      const ns = quizScore + 10;
                      setQuizScore(ns);
                      if (ns > settings.quizBestScore) {
                        await updateSettings({ quizBestScore: ns });
                      }
                    }
                  }}
                  className={`min-h-[50px] px-4 rounded-xl text-sm font-semibold transition-colors ${cls}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          {quizPicked !== null && (
            <div className="flex justify-center">
              <button
                onClick={() => {
                  setQuizRound((r) => r + 1);
                  setQuizPicked(null);
                }}
                className="px-5 py-2.5 rounded-xl bg-pink-600 text-white text-sm font-semibold"
              >
                Pertanyaan Berikutnya
              </button>
            </div>
          )}
        </div>
      ) : tab === 'turnamen' ? (
        <div className="rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 text-center space-y-6">
          {championId ? (
            (() => {
              const champ = characters.find((c) => c.id === championId);
              return (
                <div className="space-y-4 max-w-sm mx-auto">
                  <div className="inline-flex items-center gap-2 text-amber-500 font-display font-bold text-lg">
                    <Crown size={22} /> Juara Turnamen!
                  </div>
                  {champ && (
                    <>
                      <div className="h-64 rounded-2xl p-3 flex items-end justify-center" style={{ backgroundColor: hexWithAlpha(champ.themeColor, 0.14) }}>
                        <CharImage src={champ.fullBodyUrl || champ.avatarUrl} alt={champ.name} accent={champ.themeColor} fit="contain" position="object-bottom" className="h-full w-full" />
                      </div>
                      <h2 className="font-display font-extrabold text-2xl">{champ.name}</h2>
                    </>
                  )}
                  <button
                    onClick={startTournament}
                    className="px-5 py-2.5 rounded-xl bg-pink-600 text-white text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <RotateCcw size={15} /> Main Lagi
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
                  <div className="text-sm font-semibold text-slate-500">
                    Pilih Favoritmu! ({bracket.length + nextRound.length} tersisa)
                  </div>
                  <div className="grid grid-cols-2 gap-4 sm:gap-8 max-w-2xl mx-auto">
                    {[a, b].map((fighter) => (
                      <button
                        key={fighter.id}
                        onClick={() => pickWinner(fighter.id)}
                        className="group rounded-3xl p-4 border-2 border-slate-200 dark:border-slate-700 hover:border-pink-500 transition-all hover:-translate-y-1 space-y-3"
                      >
                        <div className="h-56 flex items-end justify-center rounded-2xl pt-2" style={{ backgroundColor: hexWithAlpha(fighter.themeColor, 0.12) }}>
                          <CharImage
                            src={fighter.fullBodyUrl || fighter.avatarUrl}
                            alt={fighter.name}
                            accent={fighter.themeColor}
                            fit="contain"
                            position="object-bottom"
                            className="h-full w-full"
                          />
                        </div>
                        <div className="font-display font-extrabold text-base sm:text-lg truncate">
                          {fighter.name}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="py-8 space-y-4">
              <Trophy size={40} className="mx-auto text-amber-500" />
              <h2 className="font-display font-bold text-xl">Turnamen Favorit</h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Adu seluruh koleksimu satu lawan satu hingga tersisa satu juara mutlak.
              </p>
              <button
                disabled={characters.length < 2}
                onClick={startTournament}
                className="px-6 py-3 rounded-xl bg-pink-600 text-white font-semibold disabled:opacity-50"
              >
                Mulai Turnamen ({characters.length} Karakter)
              </button>
            </div>
          )}
        </div>
      ) : (
        /* GACHA HARIAN */
        <div className="rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-6 sm:p-10 max-w-lg mx-auto text-center space-y-5">
          <div className="text-xs font-mono text-slate-500">
            Streak Harian: <strong className="text-pink-600">{settings.gachaStreak || 0} hari</strong>
          </div>

          <div
            className="relative h-72 rounded-3xl overflow-hidden flex items-end justify-center p-4 border-2"
            style={{
              borderColor: gachaChar ? gachaChar.themeColor : 'rgba(219,39,119,0.25)',
              background: gachaChar
                ? `radial-gradient(circle at 50% 45%, ${hexWithAlpha(gachaChar.themeColor, 0.25)}, transparent 75%)`
                : 'linear-gradient(135deg, rgba(219,39,119,0.08), rgba(124,58,237,0.08))',
            }}
          >
            {gachaSpinning ? (
              <div className="self-center space-y-2">
                <Sparkles size={40} className="mx-auto text-pink-500 animate-spin" />
                <div className="font-display font-bold text-pink-600">Mengundi…</div>
              </div>
            ) : gachaChar ? (
              <button onClick={() => openCharacter(gachaChar.id)} className="h-full w-full flex flex-col items-center justify-end">
                <CharImage
                  src={gachaChar.fullBodyUrl || gachaChar.avatarUrl}
                  alt={gachaChar.name}
                  accent={gachaChar.themeColor}
                  fit="contain"
                  position="object-bottom"
                  className="h-56 w-full"
                />
                <div className="font-display font-extrabold text-lg mt-1 text-slate-900 dark:text-white">
                  {gachaChar.name} · {'★'.repeat(gachaChar.rating)}
                </div>
              </button>
            ) : (
              <div className="self-center space-y-2 text-slate-500">
                <Gift size={48} className="mx-auto text-pink-500" />
                <div className="text-sm font-medium">Siap tarik gacha harianmu?</div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-center gap-2.5">
            {!alreadyPulledToday ? (
              <button
                onClick={() => runGacha(false)}
                disabled={gachaSpinning}
                className="min-h-[46px] px-6 rounded-xl bg-pink-600 hover:bg-pink-700 text-white font-semibold"
              >
                Tarik Gacha Hari Ini
              </button>
            ) : (
              <>
                <span className="text-xs text-slate-500 w-full">
                  Gacha harian sudah ditarik hari ini!
                </span>
                <button
                  onClick={() => runGacha(true)}
                  disabled={gachaSpinning}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                >
                  Coba Tarik Bonus
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
