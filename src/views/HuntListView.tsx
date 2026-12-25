import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Circle, Compass, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { uid } from '../lib/db';
import type { HuntItem } from '../types';
import { AnimatedCheckIcon, AnimatedTitle, EmptyStateIllustration, useMotionPrefs } from '../components/TactileUI';
import { playPop, playSuccess } from '../lib/sound';

export const HuntListView: React.FC = () => {
  const {
    huntList,
    fandoms,
    saveHuntItem,
    deleteHuntItem,
    startEditCharacter,
    pushToast,
  } = useApp();
  const { isHemat } = useMotionPrefs();

  const [name, setName] = useState('');
  const [fandomId, setFandomId] = useState(fandoms[0]?.id || 'original');
  const [source, setSource] = useState('');
  const [priority, setPriority] = useState<HuntItem['priority']>('sedang');
  const [notes, setNotes] = useState('');
  const [nameShake, setNameShake] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onNewHunt = () => {
      nameInputRef.current?.focus();
    };
    window.addEventListener('kk-open-new-hunt', onNewHunt);
    return () => window.removeEventListener('kk-open-new-hunt', onNewHunt);
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNameShake(true);
      window.setTimeout(() => setNameShake(false), 380);
      pushToast({ text: 'Isi nama karakter target terlebih dahulu.', kind: 'warning' });
      return;
    }
    await saveHuntItem({
      id: uid('hunt'),
      name: name.trim(),
      fandomId,
      source: source.trim(),
      priority,
      notes: notes.trim(),
      found: false,
      createdAt: new Date().toISOString(),
    });
    setName('');
    setSource('');
    setNotes('');
    playSuccess();
    pushToast({ text: 'Target ditambahkan ke Daftar Buruan.', kind: 'success' });
  };

  const priorityColor: Record<HuntItem['priority'], string> = {
    tinggi: 'text-[#FF6B1A]',
    sedang: 'text-[#0047FF] dark:text-[#5B8CFF]',
    santai: 'text-[#111318]/50 dark:text-white/50',
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <AnimatedTitle text="Daftar buruan" accentColor="#0047FF" />
        <p className="text-sm text-[#111318]/60 dark:text-white/60">
          Catat karakter yang ingin kamu temukan atau buat berikutnya, lalu ubah menjadi profil lengkap dengan sekali klik.
        </p>
      </div>

      {/* Add form */}
      <form
        onSubmit={handleAdd}
        noValidate
        className="p-5 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <motion.input
            ref={nameInputRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            animate={nameShake && !isHemat ? { x: [0, -7, 7, -4, 0] } : undefined}
            transition={{ duration: 0.3 }}
            placeholder="Nama karakter target…"
            className={`input-glow min-h-[42px] px-3.5 rounded-md bg-white dark:bg-[#14161B] text-sm text-[#111318] dark:text-white ${
              nameShake ? 'ring-2 ring-rose-500' : ''
            }`}
          />
          <select
            value={fandomId}
            onChange={(e) => setFandomId(e.target.value)}
            className="input-glow min-h-[42px] px-3 rounded-md bg-white dark:bg-[#14161B] text-sm text-[#111318] dark:text-white"
          >
            {fandoms.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
          <input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="Sumber (episode/chapter/ide)"
            className="input-glow min-h-[42px] px-3.5 rounded-md bg-white dark:bg-[#14161B] text-sm text-[#111318] dark:text-white"
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as HuntItem['priority'])}
            className="input-glow min-h-[42px] px-3 rounded-md bg-white dark:bg-[#14161B] text-sm text-[#111318] dark:text-white"
          >
            <option value="tinggi">Prioritas tinggi</option>
            <option value="sedang">Prioritas sedang</option>
            <option value="santai">Prioritas santai</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan singkat…"
            className="input-glow flex-1 min-w-[200px] min-h-[42px] px-3.5 rounded-md bg-white dark:bg-[#14161B] text-sm text-[#111318] dark:text-white"
          />
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            type="submit"
            className="group min-h-[42px] px-5 rounded-md bg-[#0047FF] hover:opacity-90 text-white text-sm font-bold flex items-center gap-1.5"
          >
            <Plus size={16} className="transition-transform duration-200 group-hover:rotate-45" /> Tambah target
          </motion.button>
        </div>
      </form>

      {/* Hunt Items List */}
      <div className="divide-y divide-[#111318]/10 dark:divide-white/10 border-t border-b border-[#111318]/10 dark:border-white/10">
        {huntList.length === 0 ? (
          <EmptyStateIllustration
            title="Belum ada target buruan"
            subtitle="Catat karakter yang ingin kamu cari atau buat berikutnya di formulir atas."
            icon={<Compass size={24} />}
            className="my-4"
          />
        ) : (
          <AnimatePresence mode="popLayout">
            {huntList.map((item) => {
              const fm = fandoms.find((f) => f.id === item.fandomId);
              return (
                <motion.div
                  key={item.id}
                  layout={!isHemat}
                  initial={isHemat ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: item.found ? 0.6 : 1, y: 0 }}
                  exit={isHemat ? { opacity: 0 } : { opacity: 0, x: 36, scale: 0.94 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="py-4 flex flex-wrap items-center gap-3"
                >
                  <motion.button
                    whileTap={isHemat ? undefined : { scale: 0.88 }}
                    onClick={() => {
                      playPop();
                      saveHuntItem({ ...item, found: !item.found });
                    }}
                    className="text-[#111318]/35 dark:text-white/35 hover:text-[#2BB673] shrink-0"
                    aria-label="Tandai ditemukan"
                  >
                    {item.found ? (
                      <span className="w-[22px] h-[22px] rounded-full bg-[#2BB673] text-white inline-flex items-center justify-center">
                        <AnimatedCheckIcon size={13} />
                      </span>
                    ) : (
                      <Circle size={22} />
                    )}
                  </motion.button>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`font-display font-extrabold text-base text-[#111318] dark:text-white ${
                        item.found ? 'line-through' : ''
                      }`}
                    >
                      {item.name}
                    </div>
                    <div className="text-xs text-[#111318]/60 dark:text-white/60">
                      {fm?.name || 'Orisinal'}
                      {item.source ? ` — ${item.source}` : ''}
                      {' — '}
                      <span className={`font-bold ${priorityColor[item.priority]}`}>
                        Prioritas {item.priority}
                      </span>
                    </div>
                    {item.notes && (
                      <p className="text-xs text-[#111318]/70 dark:text-white/70 mt-1">
                        {item.notes}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!item.found && (
                      <motion.button
                        whileTap={isHemat ? undefined : { scale: 0.96 }}
                        onClick={() =>
                          startEditCharacter(null, {
                            name: item.name,
                            fandomId: item.fandomId,
                            source: item.source,
                            notes: item.notes,
                          })
                        }
                        className="px-3 py-2 rounded-md bg-[#2BB673] text-white text-xs font-bold flex items-center gap-1 hover:opacity-90"
                      >
                        Jadikan karakter
                      </motion.button>
                    )}
                    <button
                      onClick={() => {
                        playPop();
                        deleteHuntItem(item.id);
                      }}
                      className="icon-trash-hover p-2 rounded-md text-rose-500 hover:bg-rose-500/10"
                      aria-label="Hapus target"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
};
