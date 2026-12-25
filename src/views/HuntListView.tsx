import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { uid } from '../lib/db';
import type { HuntItem } from '../types';

export const HuntListView: React.FC = () => {
  const {
    huntList,
    fandoms,
    saveHuntItem,
    deleteHuntItem,
    startEditCharacter,
    pushToast,
  } = useApp();

  const [name, setName] = useState('');
  const [fandomId, setFandomId] = useState(fandoms[0]?.id || 'original');
  const [source, setSource] = useState('');
  const [priority, setPriority] = useState<HuntItem['priority']>('sedang');
  const [notes, setNotes] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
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
    pushToast({ text: 'Target ditambahkan ke Daftar Buruan.', kind: 'success' });
  };

  const priorityColor: Record<HuntItem['priority'], string> = {
    tinggi: 'text-rose-600 dark:text-rose-400',
    sedang: 'text-amber-600 dark:text-amber-400',
    santai: 'text-slate-500 dark:text-slate-400',
  };

  return (
    <div className="space-y-6 anim-fade-up">
      <div>
        <p className="text-sm font-medium text-rose-600 dark:text-rose-400">
          Target Berikutnya
        </p>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
          Daftar Buruan
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Catat karakter yang ingin kamu temukan atau buat berikutnya, lalu ubah menjadi profil lengkap dengan 1 klik.
        </p>
      </div>

      {/* Add form */}
      <form
        onSubmit={handleAdd}
        className="p-5 rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            placeholder="Nama karakter target…"
            className="min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
          />
          <select
            value={fandomId}
            onChange={(e) => setFandomId(e.target.value)}
            className="min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
          >
            {fandoms.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
          <input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="Sumber (episode/chapter/ide)"
            className="min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as HuntItem['priority'])}
            className="min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
          >
            <option value="tinggi">Prioritas Tinggi</option>
            <option value="sedang">Prioritas Sedang</option>
            <option value="santai">Prioritas Santai</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan singkat…"
            className="flex-1 min-w-[200px] min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
          />
          <button
            type="submit"
            className="min-h-[42px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold flex items-center gap-1.5"
          >
            <Plus size={16} /> Tambah Target
          </button>
        </div>
      </form>

      {/* Hunt Items List */}
      <div className="space-y-2.5">
        {huntList.length === 0 ? (
          <div className="py-12 text-center rounded-3xl bg-white dark:bg-[#171A24] border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 text-sm">
            Belum ada target buruan.
          </div>
        ) : (
          huntList.map((item) => {
            const fm = fandoms.find((f) => f.id === item.fandomId);
            return (
              <div
                key={item.id}
                className={`p-4 rounded-2xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-3 ${
                  item.found ? 'opacity-65' : ''
                }`}
              >
                <button
                  onClick={() => saveHuntItem({ ...item, found: !item.found })}
                  className="text-slate-400 hover:text-emerald-500 shrink-0"
                  aria-label="Tandai ditemukan"
                >
                  {item.found ? (
                    <CheckCircle2 size={22} className="text-emerald-500" />
                  ) : (
                    <Circle size={22} />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div
                    className={`font-display font-bold text-base text-slate-900 dark:text-white ${
                      item.found ? 'line-through' : ''
                    }`}
                  >
                    {item.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {fm?.name || 'Orisinal'}
                    {item.source ? ` · ${item.source}` : ''}
                    {' · '}
                    <span className={`font-semibold ${priorityColor[item.priority]}`}>
                      Prioritas {item.priority}
                    </span>
                  </div>
                  {item.notes && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      {item.notes}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!item.found && (
                    <button
                      onClick={() =>
                        startEditCharacter(null, {
                          name: item.name,
                          fandomId: item.fandomId,
                          source: item.source,
                          notes: item.notes,
                        })
                      }
                      className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1"
                    >
                      Jadikan Karakter <ArrowRight size={13} />
                    </button>
                  )}
                  <button
                    onClick={() => deleteHuntItem(item.id)}
                    className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    aria-label="Hapus target"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
