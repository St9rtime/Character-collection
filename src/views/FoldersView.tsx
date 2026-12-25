import React, { useState } from 'react';
import { Check, FolderOpen, Plus, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hexWithAlpha, shadeHex } from '../lib/imageUtils';
import { uid } from '../lib/db';
import type { CharacterFolder } from '../types';
import { CharImage } from '../components/CharImage';

export const FoldersView: React.FC = () => {
  const { folders, characters, saveFolder, deleteFolder, openCharacter, pushToast } = useApp();
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [color, setColor] = useState('#4F46E5');
  const [pickedIds, setPickedIds] = useState<string[]>([]);

  const openEditor = (fd?: CharacterFolder) => {
    if (fd) {
      setEditId(fd.id);
      setName(fd.name);
      setDesc(fd.description);
      setColor(fd.color);
      setPickedIds(fd.characterIds);
    } else {
      setEditId(null);
      setName('');
      setDesc('');
      setColor('#4F46E5');
      setPickedIds([]);
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await saveFolder({
      id: editId || uid('fold'),
      name: name.trim(),
      description: desc.trim(),
      color,
      characterIds: pickedIds,
      createdAt: new Date().toISOString(),
    });
    setModalOpen(false);
    pushToast({ text: `Folder "${name.trim()}" disimpan.`, kind: 'success' });
  };

  const openedFolder = folders.find((f) => f.id === openedId) || null;

  return (
    <div className="space-y-6 anim-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
            Arsip 3D
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
            Folder Karakter
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Ketuk folder untuk membukanya dengan efek 3D dan melihat karakter di dalamnya.
          </p>
        </div>
        <button
          onClick={() => openEditor()}
          className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center gap-2"
        >
          <Plus size={16} /> Folder Baru
        </button>
      </div>

      {/* 3D Interactive Folder Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 pt-4">
        {folders.map((fd) => {
          const isOpen = openedId === fd.id;
          const items = fd.characterIds
            .map((id) => characters.find((c) => c.id === id))
            .filter(Boolean) as typeof characters;
          return (
            <div key={fd.id} className="space-y-3">
              <div
                onClick={() => setOpenedId(isOpen ? null : fd.id)}
                className="relative h-52 cursor-pointer perspective-1000 group select-none"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setOpenedId(isOpen ? null : fd.id);
                }}
              >
                {/* Back plate + tab */}
                <div
                  className="absolute top-0 left-0 w-28 h-8 rounded-t-2xl"
                  style={{ backgroundColor: shadeHex(fd.color, -18) }}
                />
                <div
                  className="absolute inset-x-0 top-5 bottom-0 rounded-2xl rounded-tl-none shadow-lg"
                  style={{ backgroundColor: shadeHex(fd.color, -18) }}
                />

                {/* Peeking character cards inside */}
                <div className="absolute inset-x-4 top-8 bottom-4 flex items-end justify-center gap-2 overflow-visible">
                  {items.slice(0, 3).map((c, idx) => (
                    <div
                      key={c.id}
                      className="w-20 h-28 rounded-xl bg-white dark:bg-slate-900 p-1 shadow-md transition-transform duration-500 border border-slate-200"
                      style={{
                        transform: isOpen
                          ? `translateY(${idx === 1 ? -46 : -34}px) rotate(${(idx - 1) * 10}deg) scale(1.05)`
                          : `translateY(${idx === 1 ? -10 : 0}px) rotate(${(idx - 1) * 4}deg)`,
                      }}
                    >
                      <CharImage
                        src={c.avatarUrl || c.fullBodyUrl}
                        alt={c.name}
                        accent={c.themeColor}
                        className="w-full h-full rounded-lg"
                      />
                    </div>
                  ))}
                  {items.length === 0 && (
                    <div className="text-xs text-white/70 pb-8">Folder kosong</div>
                  )}
                </div>

                {/* Front 3D swinging flap */}
                <div
                  className="absolute inset-x-0 top-9 bottom-0 rounded-2xl p-5 flex flex-col justify-between text-white origin-bottom transition-transform duration-500 shadow-xl"
                  style={{
                    background: `linear-gradient(155deg, ${fd.color}, ${shadeHex(fd.color, -15)})`,
                    transform: isOpen
                      ? 'rotateX(-48deg) translateY(8px)'
                      : 'rotateX(0deg)',
                    boxShadow: isOpen ? '0 20px 30px rgba(0,0,0,0.22)' : '0 10px 24px rgba(0,0,0,0.14)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <FolderOpen size={22} className="opacity-90" />
                    <span className="font-mono text-xs font-bold opacity-85 tabular-nums">
                      {items.length} item
                    </span>
                  </div>
                  <div>
                    <div className="font-display font-extrabold text-xl leading-tight truncate">
                      {fd.name}
                    </div>
                    <div className="text-xs text-white/80 mt-0.5 line-clamp-1">
                      {fd.description || (isOpen ? 'Ketuk untuk tutup' : 'Ketuk untuk buka')}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between px-1">
                <button
                  onClick={() => openEditor(fd)}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Edit Isi
                </button>
                <button
                  onClick={async () => {
                    await deleteFolder(fd.id);
                    if (openedId === fd.id) setOpenedId(null);
                    pushToast({ text: 'Folder dihapus.', kind: 'info' });
                  }}
                  className="text-xs font-semibold text-rose-500 hover:underline flex items-center gap-1"
                >
                  <Trash2 size={13} /> Hapus
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Opened Folder Contents Panel */}
      {openedFolder && (
        <section className="rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 anim-fade-up">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                Isi Folder: {openedFolder.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {openedFolder.description || `${openedFolder.characterIds.length} karakter`}
              </p>
            </div>
            <button
              onClick={() => setOpenedId(null)}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X size={18} />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {openedFolder.characterIds
              .map((id) => characters.find((c) => c.id === id))
              .filter(Boolean)
              .map((c) => {
                if (!c) return null;
                return (
                  <button
                    key={c.id}
                    onClick={() => openCharacter(c.id)}
                    className="rounded-2xl overflow-hidden bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700 text-left group"
                  >
                    <div
                      className="h-44 flex items-end justify-center pt-2"
                      style={{ backgroundColor: hexWithAlpha(c.themeColor, 0.12) }}
                    >
                      <CharImage
                        src={c.fullBodyUrl || c.avatarUrl}
                        alt={c.name}
                        accent={c.themeColor}
                        fit="contain"
                        position="object-bottom"
                        className="h-full w-full transition-transform group-hover:scale-105"
                      />
                    </div>
                    <div className="p-3 font-display font-bold text-sm truncate text-slate-900 dark:text-white">
                      {c.name}
                    </div>
                  </button>
                );
              })}
          </div>
        </section>
      )}

      {/* Modal Add/Edit Folder */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
              {editId ? 'Edit Folder' : 'Buat Folder Baru'}
            </h2>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nama Folder</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Deskripsi</span>
              <input
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </label>
            <label className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Warna</span>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-9 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
              />
            </label>
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Pilih Karakter ({pickedIds.length})
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                {characters.map((c) => {
                  const sel = pickedIds.includes(c.id);
                  return (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() =>
                        setPickedIds((prev) =>
                          sel ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                        )
                      }
                      className={`flex items-center gap-2.5 p-2 rounded-xl border text-left text-xs font-semibold ${
                        sel
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-200'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <CharImage
                        src={c.avatarUrl || c.fullBodyUrl}
                        alt={c.name}
                        accent={c.themeColor}
                        className="w-8 h-8 rounded-lg shrink-0"
                      />
                      <span className="truncate flex-1">{c.name}</span>
                      {sel && <Check size={14} />}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl text-sm font-medium text-slate-500"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
