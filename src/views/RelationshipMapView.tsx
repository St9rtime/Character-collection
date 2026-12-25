import React, { useMemo, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { uid } from '../lib/db';
import { RELATION_META, type RelationType } from '../types';
import { CharImage } from '../components/CharImage';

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

  const [filterType, setFilterType] = useState<RelationType | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [sourceId, setSourceId] = useState(characters[0]?.id || '');
  const [targetId, setTargetId] = useState(characters[1]?.id || '');
  const [relType, setRelType] = useState<RelationType>('sahabat');
  const [relLabel, setRelLabel] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const W = 860;
  const H = 480;

  // Deterministic circular fallback layout
  const positions = useMemo(() => {
    const map: Record<string, { x: number; y: number }> = {};
    const n = Math.max(1, characters.length);
    characters.forEach((c, i) => {
      const saved = settings.nodePositions?.[c.id];
      if (saved) {
        map[c.id] = saved;
      } else {
        const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
        map[c.id] = {
          x: W / 2 + Math.cos(angle) * Math.min(260, n * 65),
          y: H / 2 + Math.sin(angle) * Math.min(165, n * 48),
        };
      }
    });
    return map;
  }, [characters, settings.nodePositions]);

  const visibleLinks = useMemo(
    () =>
      relationships.filter((r) => {
        if (filterType !== 'all' && r.type !== filterType) return false;
        return Boolean(positions[r.sourceId] && positions[r.targetId]);
      }),
    [relationships, filterType, positions]
  );

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingId || !boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const x = Math.max(54, Math.min(W - 54, ((e.clientX - rect.left) / rect.width) * W));
    const y = Math.max(54, Math.min(H - 54, ((e.clientY - rect.top) / rect.height) * H));
    updateSettings({
      nodePositions: {
        ...settings.nodePositions,
        [draggingId]: { x, y },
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
    <div className="space-y-5 anim-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-violet-600 dark:text-violet-400">
            Jaring Interaktif
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
            Peta Hubungan
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Seret karakter untuk mengatur jaring. Klik dua kali untuk membuka profil.
          </p>
        </div>
        <button
          onClick={() => {
            setSourceId(characters[0]?.id || '');
            setTargetId(characters[1]?.id || characters[0]?.id || '');
            setModalOpen(true);
          }}
          className="min-h-[42px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold flex items-center gap-1.5"
        >
          <Plus size={16} /> Tambah Relasi
        </button>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap gap-1.5">
        <button
          onClick={() => setFilterType('all')}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
            filterType === 'all' ? 'bg-violet-600 text-white' : 'bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800'
          }`}
        >
          Semua ({relationships.length})
        </button>
        {(Object.keys(RELATION_META) as RelationType[]).map((rt) => {
          const meta = RELATION_META[rt];
          const active = filterType === rt;
          return (
            <button
              key={rt}
              onClick={() => setFilterType(rt)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors"
              style={{
                backgroundColor: active ? meta.color : 'transparent',
                color: active ? '#FFFFFF' : meta.color,
                borderColor: meta.color,
              }}
            >
              {meta.label}
            </button>
          );
        })}
      </div>

      {/* Interactive Node Board */}
      <div
        ref={boardRef}
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDraggingId(null)}
        onPointerLeave={() => setDraggingId(null)}
        className="relative w-full aspect-[860/480] min-h-[340px] rounded-3xl bg-white dark:bg-[#141720] border border-slate-200/80 dark:border-slate-800 overflow-hidden select-none touch-none"
        style={{
          backgroundImage: 'radial-gradient(rgba(148,163,184,0.22) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full pointer-events-none">
          {visibleLinks.map((lnk) => {
            const p1 = positions[lnk.sourceId];
            const p2 = positions[lnk.targetId];
            const meta = RELATION_META[lnk.type];
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;
            return (
              <g key={lnk.id}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={meta.color}
                  strokeWidth={2.5}
                  strokeOpacity={0.75}
                />
                <rect
                  x={mx - 44}
                  y={my - 11}
                  width={88}
                  height={22}
                  rx={8}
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
              </g>
            );
          })}
        </svg>

        {/* Character Nodes */}
        {characters.map((c) => {
          const p = positions[c.id];
          if (!p) return null;
          return (
            <div
              key={c.id}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingId(c.id);
              }}
              onDoubleClick={() => openCharacter(c.id)}
              style={{
                left: `${(p.x / W) * 100}%`,
                top: `${(p.y / H) * 100}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing z-10"
            >
              <div
                className="w-14 h-14 sm:w-18 sm:h-18 rounded-2xl p-0.5 shadow-lg bg-white dark:bg-slate-900 border-2"
                style={{ borderColor: c.themeColor }}
              >
                <CharImage
                  src={c.avatarUrl || c.fullBodyUrl}
                  alt={c.name}
                  accent={c.themeColor}
                  className="w-full h-full rounded-[14px]"
                />
              </div>
              <span className="mt-1 px-2 py-0.5 rounded-md bg-white/95 dark:bg-slate-900/95 shadow text-[11px] font-bold text-slate-900 dark:text-white whitespace-nowrap">
                {c.name.split(' ')[0]}
              </span>
            </div>
          );
        })}
      </div>

      {/* Links List */}
      <div className="rounded-2xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
        {visibleLinks.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            Belum ada relasi pada filter ini.
          </div>
        ) : (
          visibleLinks.map((lnk) => {
            const a = characters.find((c) => c.id === lnk.sourceId);
            const b = characters.find((c) => c.id === lnk.targetId);
            const meta = RELATION_META[lnk.type];
            return (
              <div key={lnk.id} className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {a?.name} <span style={{ color: meta.color }}>— {meta.label} —</span> {b?.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {lnk.label}
                  </div>
                </div>
                <button
                  onClick={() => deleteRelationship(lnk.id)}
                  className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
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
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleAddLink}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-xl">Tambah Hubungan</h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-500">Karakter A</span>
                <select
                  value={sourceId}
                  onChange={(e) => setSourceId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                >
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-500">Karakter B</span>
                <select
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                >
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">Jenis Relasi</span>
              <select
                value={relType}
                onChange={(e) => setRelType(e.target.value as RelationType)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              >
                {(Object.keys(RELATION_META) as RelationType[]).map((rt) => (
                  <option key={rt} value={rt}>{RELATION_META[rt].label}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">Keterangan</span>
              <input
                value={relLabel}
                onChange={(e) => setRelLabel(e.target.value)}
                placeholder="Mis. Partner sejak kecil"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm text-slate-500">
                Batal
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold">
                Simpan Relasi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
