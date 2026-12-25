import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Network, Plus, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { uid } from '../lib/db';
import { RELATION_META, type RelationType } from '../types';
import { CharImage } from '../components/CharImage';
import { Portal, useBodyScrollLock } from '../components/Portal';
import { AnimatedTitle, EmptyStateIllustration, useMotionPrefs } from '../components/TactileUI';
import { playClick, playPop } from '../lib/sound';
import { useVisibleAnimation } from '../lib/frameLoop';

export const RelationshipMapView: React.FC = () => {
  const {
    characters,
    relationships,
    settings,
    updateSettings,
    saveRelationship,
    deleteRelationship,
    openCharacter,
    pushToast,
  } = useApp();
  const { isHemat } = useMotionPrefs();

  const [filterType, setFilterType] = useState<RelationType | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  useBodyScrollLock(modalOpen);
  const [sourceId, setSourceId] = useState(characters[0]?.id || '');
  const [targetId, setTargetId] = useState(characters[1]?.id || '');
  const [relType, setRelType] = useState<RelationType>('sahabat');
  const [relLabel, setRelLabel] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [livePos, setLivePos] = useState<Record<string, { x: number; y: number }>>({});
  const boardRef = useRef<HTMLDivElement>(null);
  const boardActive = useVisibleAnimation(boardRef);
  const isFps30 = settings.targetFps === 30;
  const velRef = useRef<{ vx: number; vy: number; lastX: number; lastY: number; lastT: number }>({
    vx: 0,
    vy: 0,
    lastX: 0,
    lastY: 0,
    lastT: 0,
  });

  const W = 860;
  const H = 480;

  // Deterministic circular fallback layout + live drag override
  const positions = useMemo(() => {
    const map: Record<string, { x: number; y: number }> = {};
    const n = Math.max(1, characters.length);
    characters.forEach((c, i) => {
      const live = livePos[c.id];
      if (live) {
        map[c.id] = live;
        return;
      }
      const saved = settings.nodePositions?.[c.id];
      if (saved) {
        map[c.id] = saved;
      } else {
        const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
        const rx = Math.min(310, Math.max(170, n * 62));
        const ry = Math.min(160, Math.max(105, n * 38));
        map[c.id] = {
          x: Math.max(88, Math.min(W - 88, W / 2 + Math.cos(angle) * rx)),
          y: Math.max(72, Math.min(H - 96, H / 2 + Math.sin(angle) * ry)),
        };
      }
    });
    return map;
  }, [characters, settings.nodePositions, livePos]);

  const visibleLinks = useMemo(
    () =>
      relationships.filter((r) => {
        if (filterType !== 'all' && r.type !== filterType) return false;
        return Boolean(positions[r.sourceId] && positions[r.targetId]);
      }),
    [relationships, filterType, positions]
  );

  const clampPos = (x: number, y: number) => ({
    x: Math.max(88, Math.min(W - 88, x)),
    y: Math.max(72, Math.min(H - 96, y)),
  });

  const dragRafRef = useRef<number | null>(null);
  const pendingDragPosRef = useRef<{ id: string; next: { x: number; y: number } } | null>(null);

  useEffect(() => {
    return () => {
      if (dragRafRef.current !== null) cancelAnimationFrame(dragRafRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingId || !boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const next = clampPos(
      ((e.clientX - rect.left) / Math.max(1, rect.width)) * W,
      ((e.clientY - rect.top) / Math.max(1, rect.height)) * H
    );
    const now = performance.now();
    const dt = Math.max(8, now - velRef.current.lastT);
    velRef.current = {
      vx: (next.x - velRef.current.lastX) / dt,
      vy: (next.y - velRef.current.lastY) / dt,
      lastX: next.x,
      lastY: next.y,
      lastT: now,
    };
    pendingDragPosRef.current = { id: draggingId, next };
    if (dragRafRef.current !== null) return;
    dragRafRef.current = requestAnimationFrame(() => {
      dragRafRef.current = null;
      const item = pendingDragPosRef.current;
      pendingDragPosRef.current = null;
      if (item) {
        setLivePos((prev) => ({ ...prev, [item.id]: item.next }));
      }
    });
  };

  const commitDrag = () => {
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    const flushed = pendingDragPosRef.current;
    pendingDragPosRef.current = null;
    if (!draggingId) return;
    const id = draggingId;
    const current = (flushed?.id === id ? flushed.next : null) || livePos[id] || positions[id];
    setDraggingId(null);
    if (!current) return;
    // Apply subtle inertia throw capped for clean feel
    const throwX = isHemat ? 0 : Math.max(-90, Math.min(90, velRef.current.vx * 120));
    const throwY = isHemat ? 0 : Math.max(-70, Math.min(70, velRef.current.vy * 120));
    const target = clampPos(current.x + throwX, current.y + throwY);
    playPop();
    setLivePos((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    updateSettings({
      nodePositions: {
        ...settings.nodePositions,
        [id]: target,
      },
    });
  };

  const handleAddLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceId || !targetId || sourceId === targetId) {
      pushToast({ text: 'Pilih dua karakter yang berbeda.', kind: 'warning' });
      return;
    }
    await saveRelationship({
      id: uid('rel'),
      sourceId,
      targetId,
      type: relType,
      label: relLabel.trim() || RELATION_META[relType].label,
      strength: 4,
    });
    setModalOpen(false);
    setRelLabel('');
    pushToast({ text: 'Hubungan ditambahkan!', kind: 'success' });
  };

  return (
    <div className="space-y-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] lg:pb-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <AnimatedTitle text="Peta hubungan" accentColor="#0047FF" />
          <p className="text-sm text-[#111318]/60 dark:text-white/60">
            Seret karakter untuk mengatur jaring. Klik dua kali untuk membuka profil.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {Object.keys(settings.nodePositions || {}).length > 0 && (
            <button
              type="button"
              onClick={() => {
                playPop();
                updateSettings({ nodePositions: {} });
                pushToast({ text: 'Posisi node dirapikan otomatis.', kind: 'info' });
              }}
              className="min-h-[42px] px-3.5 rounded-md glass-btn text-xs font-bold text-[#111318] dark:text-white"
            >
              Rapikan
            </button>
          )}
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            onClick={() => {
              setSourceId(characters[0]?.id || '');
              setTargetId(characters[1]?.id || characters[0]?.id || '');
              setModalOpen(true);
            }}
            className="group min-h-[42px] px-4 rounded-md bg-[#0047FF] hover:opacity-90 text-white text-sm font-bold flex items-center gap-1.5"
          >
            <Plus size={16} className="transition-transform duration-200 group-hover:rotate-45" /> Tambah relasi
          </motion.button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap gap-1.5">
        <motion.button
          whileTap={isHemat ? undefined : { scale: 0.94 }}
          animate={isHemat ? undefined : filterType === 'all' ? { scale: [1, 1.07, 1] } : { scale: 1 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          onClick={() => setFilterType('all')}
          className={`px-3 py-1.5 rounded-md text-xs font-bold ${
            filterType === 'all' ? 'bg-[#0047FF] text-white' : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white'
          }`}
        >
          Semua ({relationships.length})
        </motion.button>
        {(Object.keys(RELATION_META) as RelationType[]).map((rt) => {
          const meta = RELATION_META[rt];
          const active = filterType === rt;
          return (
            <motion.button
              key={rt}
              whileTap={isHemat ? undefined : { scale: 0.94 }}
              animate={isHemat ? undefined : active ? { scale: [1, 1.07, 1] } : { scale: 1 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              onClick={() => setFilterType(rt)}
              className="px-3 py-1.5 rounded-md text-xs font-bold border transition-colors"
              style={{
                backgroundColor: active ? meta.color : 'transparent',
                color: active ? '#FFFFFF' : meta.color,
                borderColor: meta.color,
              }}
            >
              {meta.label}
            </motion.button>
          );
        })}
      </div>

      {/* Interactive Node Board */}
      <div
        ref={boardRef}
        data-no-ptr="true"
        onTouchStart={(e) => e.stopPropagation()}
        onPointerMove={handlePointerMove}
        onPointerUp={commitDrag}
        onPointerLeave={commitDrag}
        onPointerCancel={commitDrag}
        className="relative isolate z-0 w-full aspect-[860/480] min-h-[340px] rounded-xl bg-[#EEF1F5] dark:bg-[#1A1D24] border border-[#111318]/10 dark:border-white/10 overflow-hidden select-none touch-none overscroll-none"
        style={{
          backgroundImage: 'radial-gradient(rgba(17,19,24,0.12) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full pointer-events-none z-0">
          {visibleLinks.map((lnk, lIdx) => {
            const p1 = positions[lnk.sourceId];
            const p2 = positions[lnk.targetId];
            const meta = RELATION_META[lnk.type];
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2 + (lIdx % 2 === 0 ? -8 : 10);
            const pillW = Math.max(58, meta.label.length * 7.2 + 18);
            return (
              <g key={`${lnk.id}-${filterType}`}>
                <motion.line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={meta.color}
                  strokeWidth={2.5}
                  strokeOpacity={0.82}
                  initial={false}
                  animate={{ pathLength: 1, opacity: 0.85 }}
                  transition={{ duration: 0.14 }}
                />
                <motion.g
                  initial={false}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.14 }}
                  style={{ transformOrigin: `${mx}px ${my}px` }}
                >
                  <rect
                    x={mx - pillW / 2}
                    y={my - 11}
                    width={pillW}
                    height={22}
                    rx={11}
                    fill={meta.color}
                  />
                  <text
                    x={mx}
                    y={my + 4}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize={10.5}
                    fontWeight={700}
                  >
                    {meta.label}
                  </text>
                </motion.g>
              </g>
            );
          })}
        </svg>

        {/* Character Nodes */}
        {characters.map((c, idx) => {
          const p = positions[c.id];
          if (!p) return null;
          const isDragging = draggingId === c.id;
          return (
            <div
              key={c.id}
              data-no-ptr="true"
              onTouchStart={(e) => e.stopPropagation()}
              onPointerDown={(e) => {
                e.stopPropagation();
                playClick();
                velRef.current = {
                  vx: 0,
                  vy: 0,
                  lastX: p.x,
                  lastY: p.y,
                  lastT: performance.now(),
                };
                setLivePos((prev) => ({ ...prev, [c.id]: p }));
                setDraggingId(c.id);
              }}
              onDoubleClick={() => openCharacter(c.id)}
              style={{
                left: `${((p.x / W) * 100).toFixed(2)}%`,
                top: `${((p.y / H) * 100).toFixed(2)}%`,
                transform: 'translate3d(-50%, -50%, 0)',
                transition: isDragging || isHemat ? 'none' : 'left 0.28s cubic-bezier(0.22,1,0.36,1), top 0.28s cubic-bezier(0.22,1,0.36,1)',
              }}
              className={`absolute flex flex-col items-center cursor-grab active:cursor-grabbing ${
                isDragging ? 'z-20' : 'z-10'
              }`}
            >
              <motion.div
                className="flex flex-col items-center"
                animate={
                  isDragging
                    ? { scale: 1.12, y: 0 }
                    : isHemat || isFps30 || !boardActive || modalOpen
                    ? { scale: 1, y: 0 }
                    : { scale: 1, y: [0, idx % 2 === 0 ? -5 : 5, 0] }
                }
                transition={
                  isDragging || isHemat || isFps30 || !boardActive || modalOpen
                    ? { duration: 0.14 }
                    : {
                        y: {
                          duration: 3.2 + (idx % 3) * 0.7,
                          repeat: Infinity,
                          ease: 'easeInOut',
                          delay: idx * 0.35,
                        },
                        scale: { duration: 0.18 },
                      }
                }
              >
                <div
                  className="w-14 h-14 sm:w-18 sm:h-18 rounded-md p-0.5 shadow-md bg-white dark:bg-[#14161B] border-2"
                  style={{ borderColor: c.themeColor }}
                >
                  <CharImage
                    src={c.avatarUrl || c.fullBodyUrl}
                    alt={c.name}
                    accent={c.themeColor}
                    className="w-full h-full rounded-sm"
                  />
                </div>
                <span className="mt-1 px-2 py-0.5 rounded-sm bg-[#111318] dark:bg-white text-[11px] font-bold text-white dark:text-[#111318] whitespace-nowrap">
                  {c.name.split(' ')[0]}
                </span>
              </motion.div>
            </div>
          );
        })}
      </div>

      {/* Links List */}
      <div className="divide-y divide-[#111318]/10 dark:divide-white/10 border-t border-b border-[#111318]/10 dark:border-white/10">
        {visibleLinks.length === 0 ? (
          <EmptyStateIllustration
            title="Belum ada relasi pada filter ini"
            subtitle="Tambahkan hubungan baru untuk melihat garis interaksi antar karakter."
            icon={<Network size={24} />}
            className="my-4"
          />
        ) : (
          visibleLinks.map((lnk) => {
            const a = characters.find((c) => c.id === lnk.sourceId);
            const b = characters.find((c) => c.id === lnk.targetId);
            const meta = RELATION_META[lnk.type];
            return (
              <div key={lnk.id} className="py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#111318] dark:text-white truncate">
                    {a?.name} <span style={{ color: meta.color }}>— {meta.label} —</span> {b?.name}
                  </div>
                  <div className="text-xs text-[#111318]/60 dark:text-white/60 truncate">
                    {lnk.label}
                  </div>
                </div>
                <button
                  onClick={() => deleteRelationship(lnk.id)}
                  className="icon-trash-hover p-2 rounded-md text-rose-500 hover:bg-rose-500/10 shrink-0"
                  aria-label="Hapus hubungan"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Add Relationship Modal */}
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
              onSubmit={handleAddLink}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-xl bg-white dark:bg-[#1A1D24] p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-extrabold text-xl text-[#111318] dark:text-white">Tambah hubungan</h2>
                <button type="button" onClick={() => setModalOpen(false)} aria-label="Tutup">
                  <X size={18} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/60 dark:text-white/60">Karakter A</span>
                  <select
                    value={sourceId}
                    onChange={(e) => setSourceId(e.target.value)}
                    className="input-glow w-full px-3 py-2.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  >
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/60 dark:text-white/60">Karakter B</span>
                  <select
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    className="input-glow w-full px-3 py-2.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  >
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#111318]/60 dark:text-white/60">Jenis relasi</span>
                <select
                  value={relType}
                  onChange={(e) => setRelType(e.target.value as RelationType)}
                  className="input-glow w-full px-3 py-2.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                >
                  {(Object.keys(RELATION_META) as RelationType[]).map((rt) => (
                    <option key={rt} value={rt}>{RELATION_META[rt].label}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#111318]/60 dark:text-white/60">Keterangan</span>
                <input
                  value={relLabel}
                  onChange={(e) => setRelLabel(e.target.value)}
                  placeholder="Mis. Partner sejak kecil"
                  className="input-glow w-full px-3.5 py-2.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-bold text-[#111318]/60 dark:text-white/60">
                  Batal
                </button>
                <motion.button
                  whileTap={isHemat ? undefined : { scale: 0.96 }}
                  type="submit"
                  className="px-5 py-2 rounded-md bg-[#0047FF] text-white text-sm font-bold"
                >
                  Simpan relasi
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
