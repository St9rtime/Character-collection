import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, FolderOpen, Plus, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useLiquidOS } from '../context/LiquidOSContext';
import { shadeHex } from '../lib/imageUtils';
import { uid } from '../lib/db';
import type { CharacterFolder } from '../types';
import { CharImage } from '../components/CharImage';
import { Glass } from '../components/Glass';
import { Portal, useBodyScrollLock } from '../components/Portal';
import { AnimatedTitle, EmptyStateIllustration, SafePressButton, useMotionPrefs } from '../components/TactileUI';
import { SPRING_BOUNCY, SPRING_GLASS } from '../lib/motionPresets';
import { playClick, playSheetClose, playSheetOpen, playSuccess } from '../lib/sound';

export const FoldersView: React.FC = () => {
  const { folders, characters, settings, updateSettings, saveFolder, deleteFolder, openCharacter, pushToast } = useApp();
  const { jiggleMode, bindLiquidItem } = useLiquidOS();
  const { isHemat } = useMotionPrefs();
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const orderedFolders = useMemo(() => {
    const order = settings.folderOrder || [];
    if (!order.length) return folders;
    return [...folders].sort((a, b) => {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      if (ia === -1 && ib === -1) return 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  }, [folders, settings.folderOrder]);

  const reorderFolders = useCallback(
    (dragId: string, overId: string) => {
      if (dragId === overId) return;
      const ids = orderedFolders.map((f) => f.id);
      const from = ids.indexOf(dragId);
      const to = ids.indexOf(overId);
      if (from < 0 || to < 0) return;
      const [moved] = ids.splice(from, 1);
      ids.splice(to, 0, moved);
      updateSettings({ folderOrder: ids });
    },
    [orderedFolders, updateSettings]
  );
  useBodyScrollLock(modalOpen);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [color, setColor] = useState('#0047FF');
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [nameShake, setNameShake] = useState(false);

  const openEditor = useCallback((fd?: CharacterFolder) => {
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
      setColor('#0047FF');
      setPickedIds([]);
    }
    setModalOpen(true);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onNewFolder = () => openEditor();
    window.addEventListener('kk-open-new-folder', onNewFolder);
    return () => window.removeEventListener('kk-open-new-folder', onNewFolder);
  }, [openEditor]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNameShake(true);
      window.setTimeout(() => setNameShake(false), 380);
      return;
    }
    await saveFolder({
      id: editId || uid('fold'),
      name: name.trim(),
      description: desc.trim(),
      color,
      characterIds: pickedIds,
      createdAt: new Date().toISOString(),
    });
    setModalOpen(false);
    playSuccess();
    pushToast({ text: `Folder "${name.trim()}" disimpan.`, kind: 'success' });
  };

  return (
    <div className="space-y-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] lg:pb-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <AnimatedTitle text="Folder" accentColor="#0047FF" />
          <p className="text-sm text-[#111318]/60 dark:text-white/60">
            Ketuk folder untuk membukanya secara 3D dan melihat karakter di dalamnya.
          </p>
        </div>
        <motion.button
          whileTap={isHemat ? undefined : { scale: 0.96 }}
          onClick={() => openEditor()}
          className="group min-h-[42px] px-4 rounded-md bg-[#0047FF] hover:opacity-90 text-white text-sm font-bold flex items-center gap-1.5"
        >
          <Plus size={16} className="transition-transform duration-200 group-hover:rotate-45" /> Folder baru
        </motion.button>
      </div>

      {/* 3D Interactive Folder Grid */}
      {folders.length === 0 ? (
        <EmptyStateIllustration
          title="Belum ada folder"
          subtitle="Buat folder 3D untuk mengelompokkan karakter favoritmu."
          icon={<FolderOpen size={24} />}
        />
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 pt-4 items-start">
        {orderedFolders.map((fd, fIdx) => {
          const isOpen = openedId === fd.id;
          const items = fd.characterIds
            .map((id) => characters.find((c) => c.id === id))
            .filter(Boolean) as typeof characters;
          const dragBind = bindLiquidItem({
            item: { kind: 'folder', id: fd.id, label: fd.name, accent: fd.color },
            contextMenu: {
              title: fd.name,
              subtitle: `${items.length} karakter`,
              accent: fd.color,
              onOpen: () => setOpenedId(isOpen ? null : fd.id),
              onEdit: () => openEditor(fd),
              onDelete: async () => {
                await deleteFolder(fd.id);
                if (openedId === fd.id) setOpenedId(null);
              },
            },
            onReorder: reorderFolders,
            disabled: isHemat,
          });
          return (
            <motion.div
              key={fd.id}
              data-liquid-kind="folder"
              data-liquid-id={fd.id}
              initial={isHemat ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                isHemat
                  ? { duration: 0.1 }
                  : { duration: 0.28, delay: Math.min(8, fIdx) * 0.04, ease: [0.22, 1, 0.36, 1] }
              }
              className={`space-y-3 relative ${isOpen ? 'z-20' : 'z-0'} ${
                jiggleMode && !isHemat ? 'kk-jiggle' : ''
              }`}
            >
              <div
                onPointerDown={dragBind.onPointerDown}
                onPointerMove={dragBind.onPointerMove}
                onPointerUp={dragBind.onPointerUp}
                onPointerCancel={dragBind.onPointerCancel}
                onContextMenu={dragBind.onContextMenu}
                onClick={() => {
                  if (dragBind.consumeLiquidAction()) return;
                  if (isOpen) playSheetClose();
                  else playSheetOpen();
                  setOpenedId(isOpen ? null : fd.id);
                }}
                className="relative h-52 cursor-pointer perspective-1000 transform-style-3d group select-none"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    if (isOpen) playSheetClose();
                    else playSheetOpen();
                    setOpenedId(isOpen ? null : fd.id);
                  }
                }}
              >
                {/* Back plate + tab (z-0) */}
                <div
                  className="absolute top-0 left-0 w-28 h-8 rounded-t-lg z-0"
                  style={{ backgroundColor: shadeHex(fd.color, -18) }}
                />
                <div
                  className="absolute inset-x-0 top-5 bottom-0 rounded-lg rounded-tl-none z-0"
                  style={{ backgroundColor: shadeHex(fd.color, -18) }}
                />

                {/* Peeking character cards inside (z-10, bounded safely within folder tile) */}
                <div className="absolute inset-x-4 top-2 bottom-4 z-10 flex items-end justify-center gap-2 overflow-hidden pointer-events-none">
                  {items.slice(0, 3).map((c, idx) => (
                    <motion.div
                      key={c.id}
                      className="w-20 h-28 rounded-md bg-white dark:bg-[#1E2129] p-1 shadow-md"
                      animate={{
                        y: isOpen ? (idx === 1 ? -24 : -16) : idx === 1 ? -6 : 0,
                        rotate: isOpen ? (idx - 1) * 7 : (idx - 1) * 3,
                        scale: isOpen ? 1.02 : 1,
                      }}
                      transition={
                        isHemat
                          ? { duration: 0.14 }
                          : { ...SPRING_BOUNCY, delay: isOpen ? idx * 0.045 : 0 }
                      }
                    >
                      <CharImage
                        src={c.avatarUrl || c.fullBodyUrl}
                        alt={c.name}
                        accent={c.themeColor}
                        className="w-full h-full rounded-sm"
                      />
                    </motion.div>
                  ))}
                  {items.length === 0 && (
                    <div className="text-xs text-white/75 pb-8">Folder kosong</div>
                  )}
                </div>

                {/* Front 3D swinging flap (z-20, positive rotateX opens forward toward viewer) */}
                <motion.div
                  className="absolute inset-x-0 top-10 bottom-0 z-20 rounded-lg p-5 flex flex-col justify-between text-white origin-bottom backface-hidden shadow-lg"
                  style={{
                    backgroundColor: fd.color,
                    transformPerspective: 900,
                  }}
                  animate={{
                    rotateX: isOpen ? 28 : 0,
                    y: isOpen ? 6 : 0,
                  }}
                  transition={isHemat ? { duration: 0.14 } : SPRING_BOUNCY}
                >
                  <div className="flex items-center justify-between">
                    <FolderOpen size={20} className="opacity-90" />
                    <span className="text-xs font-bold opacity-85 tabular-nums">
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
                </motion.div>
              </div>

              <div className="flex items-center justify-between px-1">
                <button
                  onClick={() => openEditor(fd)}
                  className="text-xs font-bold text-[#0047FF] dark:text-[#5B8CFF] hover:underline"
                >
                  Edit isi
                </button>
                <button
                  onClick={async () => {
                    await deleteFolder(fd.id);
                    if (openedId === fd.id) setOpenedId(null);
                  }}
                  className="icon-trash-hover text-xs font-bold text-rose-500 hover:underline flex items-center gap-1"
                >
                  <Trash2 size={13} /> Hapus
                </button>
              </div>

              {/* Stage 5.1: Inline expandable contents directly beneath the clicked folder (zero jump, zero gap) */}
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    key={`inline-${fd.id}`}
                    initial={isHemat ? { opacity: 0 } : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={isHemat ? { opacity: 0 } : { opacity: 0, height: 0 }}
                    transition={isHemat ? { duration: 0.1 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden"
                  >
                    <Glass
                      variant="card-lite"
                      sheen={false}
                      className="rounded-xl p-4 space-y-3 mt-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="font-display font-extrabold text-base text-[#111318] dark:text-white truncate">
                            {fd.name}
                          </h2>
                          <p className="text-xs text-[#111318]/60 dark:text-white/60 truncate">
                            {fd.description || `${items.length} karakter`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            playSheetClose();
                            setOpenedId(null);
                          }}
                          className="p-1.5 rounded-lg glass-btn text-[#111318]/75 dark:text-white/75 shrink-0"
                          aria-label="Tutup panel"
                        >
                          <X size={16} />
                        </button>
                      </div>
                      {items.length === 0 ? (
                        <div className="py-6 text-center text-xs text-[#111318]/55 dark:text-white/55">
                          Belum ada karakter di folder ini. Ketuk &ldquo;Edit isi&rdquo; untuk menambahkan.
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-3">
                          {items.map((c, idx) => (
                            <motion.div
                              key={c.id}
                              initial={isHemat ? false : { opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={isHemat ? { duration: 0.1 } : { ...SPRING_GLASS, delay: Math.min(0.18, idx * 0.03) }}
                            >
                              <SafePressButton
                                pressScale={0.97}
                                onClick={(e) => {
                                  playClick();
                                  openCharacter(c.id, e.currentTarget.getBoundingClientRect());
                                }}
                                className="w-full rounded-lg overflow-hidden bg-white dark:bg-[#14161B] text-left group block shadow-sm"
                              >
                                <div
                                  className="h-36 flex items-end justify-center pt-2 overflow-hidden"
                                  style={{ backgroundColor: c.themeColor }}
                                >
                                  <CharImage
                                    src={c.fullBodyUrl || c.avatarUrl}
                                    alt={c.name}
                                    accent={c.themeColor}
                                    fit="contain"
                                    position="object-bottom"
                                    transparentBg
                                    lazy
                                    maxDim={420}
                                    className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                                  />
                                </div>
                                <div className="p-2.5 font-display font-bold text-xs truncate text-[#111318] dark:text-white">
                                  {c.name}
                                </div>
                              </SafePressButton>
                            </motion.div>
                          ))}
                        </div>
                      )}
                    </Glass>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
      )}

      {/* Modal Add/Edit Folder */}
      <Portal>
        <AnimatePresence>
          {modalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/55"
              onClick={() => setModalOpen(false)}
            >
            <motion.form
              initial={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onSubmit={handleSave}
              noValidate
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-xl bg-white dark:bg-[#1A1D24] p-6 space-y-4 shadow-2xl max-h-[90svh] overflow-y-auto"
            >
              <h2 className="font-display font-extrabold text-xl text-[#111318] dark:text-white">
                {editId ? 'Edit folder' : 'Buat folder baru'}
              </h2>
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Nama folder</span>
                <motion.input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  animate={nameShake && !isHemat ? { x: [0, -7, 7, -4, 0] } : undefined}
                  transition={{ duration: 0.3 }}
                  className={`input-glow w-full px-3.5 py-2.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white ${
                    nameShake ? 'ring-2 ring-rose-500' : ''
                  }`}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Deskripsi</span>
                <input
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  className="input-glow w-full px-3.5 py-2.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                />
              </label>
              <label className="flex items-center gap-3">
                <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Warna</span>
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-9 h-9 rounded-md border-0 bg-transparent cursor-pointer"
                />
              </label>
              <div className="space-y-2">
                <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">
                  Pilih karakter ({pickedIds.length})
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                  {characters.map((c) => {
                    const sel = pickedIds.includes(c.id);
                    return (
                      <motion.button
                        whileTap={isHemat ? undefined : { scale: 0.96 }}
                        type="button"
                        key={c.id}
                        onClick={() =>
                          setPickedIds((prev) =>
                            sel ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                          )
                        }
                        className={`flex items-center gap-2.5 p-2 rounded-md text-left text-xs font-bold ${
                          sel
                            ? 'bg-[#0047FF] text-white'
                            : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white'
                        }`}
                      >
                        <CharImage
                          src={c.avatarUrl || c.fullBodyUrl}
                          alt={c.name}
                          accent={c.themeColor}
                          className="w-8 h-8 rounded-sm shrink-0"
                        />
                        <span className="truncate flex-1">{c.name}</span>
                        {sel && <Check size={14} />}
                      </motion.button>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-md text-sm font-bold text-[#111318]/60 dark:text-white/60"
                >
                  Batal
                </button>
                <motion.button
                  whileTap={isHemat ? undefined : { scale: 0.96 }}
                  type="submit"
                  className="px-5 py-2 rounded-md bg-[#0047FF] text-white text-sm font-bold"
                >
                  Simpan
                </motion.button>
              </div>
            </motion.form>
            </motion.div>
          )}
        </AnimatePresence>
      </Portal>
    </div>
  );
};
