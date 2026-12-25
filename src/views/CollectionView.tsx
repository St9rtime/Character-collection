import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  CheckSquare,
  Edit3,
  Globe,
  Grid,
  Heart,
  LayoutList,
  Library,
  Pin,
  Plus,
  Search,
  Square,
  Star,
  Tag,
  Trash2,
  X,
  FolderInput,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hexWithAlpha, readFileAsDataUrl } from '../lib/imageUtils';
import { uid } from '../lib/db';
import type { CustomFieldDef, CustomFieldType, Fandom } from '../types';
import { CharImage } from '../components/CharImage';

type ViewMode = 'grid' | 'list' | 'shelf';
type SortMode = 'newest' | 'name' | 'rating' | 'height_desc' | 'height_asc';

export const CollectionView: React.FC = () => {
  const {
    characters,
    fandoms,
    selectedFandomId,
    setSelectedFandomId,
    openCharacter,
    toggleFavorite,
    trashCharacters,
    bulkUpdateCharacters,
    saveFandom,
    deleteFandom,
    reorderFandoms,
    startEditCharacter,
    pushToast,
  } = useApp();

  // Album controls
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [query, setQuery] = useState('');
  const [subFilter, setSubFilter] = useState('all');
  const [favOnly, setFavOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>('newest');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTag, setBulkTag] = useState('');
  const [bulkTargetFandom, setBulkTargetFandom] = useState('');

  // Fandom modal state
  const [fandomModalOpen, setFandomModalOpen] = useState(false);
  const [editingFandom, setEditingFandom] = useState<Fandom | null>(null);
  const [fmName, setFmName] = useState('');
  const [fmDesc, setFmDesc] = useState('');
  const [fmLogo, setFmLogo] = useState('');
  const [fmColor, setFmColor] = useState('#0D9488');
  const [fmCover, setFmCover] = useState('');
  const [fmSubs, setFmSubs] = useState('');
  const [fmFields, setFmFields] = useState<CustomFieldDef[]>([]);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<CustomFieldType>('text');
  const [newFieldOpts, setNewFieldOpts] = useState('');

  const openFandomEditor = (fm?: Fandom) => {
    if (fm) {
      setEditingFandom(fm);
      setFmName(fm.name);
      setFmDesc(fm.description);
      setFmLogo(fm.logoText);
      setFmColor(fm.color);
      setFmCover(fm.coverUrl);
      setFmSubs(fm.subCategories.join(', '));
      setFmFields(fm.customFields || []);
    } else {
      setEditingFandom(null);
      setFmName('');
      setFmDesc('');
      setFmLogo('');
      setFmColor('#F97316');
      setFmCover('');
      setFmSubs('Season 1, Faksi Utama');
      setFmFields([]);
    }
    setFandomModalOpen(true);
  };

  const handleSaveFandom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fmName.trim()) return;
    const isNew = !editingFandom;
    const obj: Fandom = {
      id: editingFandom?.id || uid('fandom'),
      name: fmName.trim(),
      description: fmDesc.trim(),
      coverUrl: fmCover,
      logoText: (fmLogo.trim() || fmName.trim().slice(0, 2)).toUpperCase().slice(0, 3),
      color: fmColor,
      subCategories: fmSubs
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      customFields: fmFields,
      pinned: editingFandom?.pinned || false,
      order: editingFandom?.order ?? fandoms.length,
      isSystem: editingFandom?.isSystem,
      createdAt: editingFandom?.createdAt || new Date().toISOString(),
    };
    await saveFandom(obj, isNew);
    setFandomModalOpen(false);
    pushToast({ text: isNew ? `Universe "${obj.name}" dibuat.` : `Universe "${obj.name}" diperbarui.`, kind: 'success' });
  };

  const moveFandomOrder = async (idx: number, dir: -1 | 1) => {
    const list = [...fandoms];
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    const tmp = list[idx];
    list[idx] = list[target];
    list[target] = tmp;
    await reorderFandoms(list.map((f) => f.id));
  };

  // Current fandom inside album view
  const activeFandom =
    selectedFandomId && selectedFandomId !== 'all'
      ? fandoms.find((f) => f.id === selectedFandomId) || null
      : null;

  const filteredChars = useMemo(() => {
    const base =
      selectedFandomId === 'all'
        ? characters
        : characters.filter((c) => c.fandomId === selectedFandomId);
    const q = query.trim().toLowerCase();
    const list = base.filter((c) => {
      if (favOnly && !c.isFavorite) return false;
      if (subFilter !== 'all' && c.subCategory !== subFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.nickname.toLowerCase().includes(q) ||
        c.occupation.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'height_desc') return (b.heightCm || 0) - (a.heightCm || 0);
      if (sortBy === 'height_asc') return (a.heightCm || 9999) - (b.heightCm || 9999);
      return (b.discoveredAt || b.createdAt).localeCompare(a.discoveredAt || a.createdAt);
    });
  }, [characters, selectedFandomId, query, subFilter, favOnly, sortBy]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // Fandom modal JSX shared
  const FandomModal = fandomModalOpen ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
      onClick={() => setFandomModalOpen(false)}
    >
      <form
        onSubmit={handleSaveFandom}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
            {editingFandom ? 'Edit Fandom / Universe' : 'Tambah Fandom / Universe'}
          </h2>
          <button
            type="button"
            onClick={() => setFandomModalOpen(false)}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label className="sm:col-span-3 space-y-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nama Universe</span>
            <input
              value={fmName}
              onChange={(e) => setFmName(e.target.value)}
              required
              placeholder="Mis. Aksara Langit"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Logo (2-3)</span>
            <input
              value={fmLogo}
              onChange={(e) => setFmLogo(e.target.value)}
              maxLength={3}
              placeholder="AL"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm uppercase font-bold text-center"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Deskripsi Singkat</span>
          <textarea
            value={fmDesc}
            onChange={(e) => setFmDesc(e.target.value)}
            rows={2}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Warna Tema</span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={fmColor}
                onChange={(e) => setFmColor(e.target.value)}
                className="w-10 h-10 rounded-lg border-0 bg-transparent cursor-pointer"
              />
              <input
                value={fmColor}
                onChange={(e) => setFmColor(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono"
              />
            </div>
          </label>
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">Sampul Universe</span>
            <label className="flex items-center justify-center min-h-[42px] px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              {fmCover ? 'Ganti Gambar Sampul' : 'Unggah Gambar Sampul'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setFmCover(await readFileAsDataUrl(f));
                }}
              />
            </label>
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Sub-Kategori (pisahkan dengan koma — mis. Season 1, Faksi Timur, Tim A)
          </span>
          <input
            value={fmSubs}
            onChange={(e) => setFmSubs(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
          />
        </label>

        {/* Per-fandom custom fields */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
            Kolom Khusus Universe (mis. Elemen, Pangkat)
          </div>
          {fmFields.map((fd, i) => (
            <div key={fd.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-sm">
              <span className="font-medium truncate">
                {fd.label}{' '}
                <span className="text-xs text-slate-400">
                  ({fd.type}{fd.options?.length ? `: ${fd.options.join(', ')}` : ''})
                </span>
              </span>
              <button
                type="button"
                onClick={() => setFmFields((prev) => prev.filter((_, idx) => idx !== i))}
                className="text-rose-500 p-1"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              value={newFieldLabel}
              onChange={(e) => setNewFieldLabel(e.target.value)}
              placeholder="Nama kolom"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <select
              value={newFieldType}
              onChange={(e) => setNewFieldType(e.target.value as CustomFieldType)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            >
              <option value="text">Teks</option>
              <option value="number">Angka</option>
              <option value="select">Pilihan</option>
              <option value="date">Tanggal</option>
              <option value="bar">Bar (0-100)</option>
            </select>
            <button
              type="button"
              onClick={() => {
                if (!newFieldLabel.trim()) return;
                setFmFields((prev) => [
                  ...prev,
                  {
                    id: uid('fld'),
                    label: newFieldLabel.trim(),
                    type: newFieldType,
                    options:
                      newFieldType === 'select'
                        ? newFieldOpts
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean)
                        : undefined,
                    max: newFieldType === 'bar' ? 100 : undefined,
                  },
                ]);
                setNewFieldLabel('');
                setNewFieldOpts('');
              }}
              className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
            >
              + Tambah Kolom
            </button>
          </div>
          {newFieldType === 'select' && (
            <input
              value={newFieldOpts}
              onChange={(e) => setNewFieldOpts(e.target.value)}
              placeholder="Opsi pilihan (pisahkan koma, mis. Api, Air, Angin)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            />
          )}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setFandomModalOpen(false)}
            className="min-h-[42px] px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            Batal
          </button>
          <button
            type="submit"
            className="min-h-[42px] px-5 rounded-xl text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700"
          >
            Simpan Universe
          </button>
        </div>
      </form>
    </div>
  ) : null;

  // === PORTAL SELECTION SCREEN (Mandatory entry!) ===
  if (selectedFandomId === null) {
    return (
      <div className="space-y-6 anim-pop">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-orange-600 dark:text-orange-400">
              Portal Universe
            </p>
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white text-balance">
              Pilih Fandom atau Universe
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Setiap universe memiliki tema warna, sub-kategori, dan kolom khusus sendiri.
            </p>
          </div>
          <button
            onClick={() => openFandomEditor()}
            className="min-h-[44px] px-4 rounded-xl bg-orange-600 text-white text-sm font-semibold flex items-center gap-2 hover:bg-orange-700 active:scale-95 transition-all"
          >
            <Plus size={16} /> Tambah Fandom
          </button>
        </div>

        {/* All Universe Portal Banner */}
        <button
          onClick={() => {
            setSubFilter('all');
            setSelectedFandomId('all');
          }}
          className="w-full rounded-3xl p-6 sm:p-7 text-left text-white relative overflow-hidden group transition-transform hover:-translate-y-0.5"
          style={{
            background: 'linear-gradient(125deg, #1E293B 0%, #334155 55%, #0F766E 100%)',
          }}
        >
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white/80">
                <Globe size={15} />
                <span>Lintas Dunia</span>
              </div>
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
                Semua Universe
              </h2>
              <p className="text-sm text-white/80 max-w-lg">
                Jelajahi, cari, dan filter seluruh karakter dari semua fandom sekaligus dalam satu album.
              </p>
            </div>
            <div className="text-right">
              <div className="font-display font-extrabold text-4xl tabular-nums">
                {characters.length}
              </div>
              <div className="text-xs text-white/80">Total Karakter</div>
            </div>
          </div>
        </button>

        {/* Individual Fandom Portal Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {fandoms.map((fm, idx) => {
            const count = characters.filter((c) => c.fandomId === fm.id).length;
            return (
              <article
                key={fm.id}
                className="group rounded-3xl overflow-hidden bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 flex flex-col hover:-translate-y-0.5 transition-all"
              >
                <button
                  onClick={() => {
                    setSubFilter('all');
                    setSelectedFandomId(fm.id);
                  }}
                  className="relative h-44 w-full overflow-hidden text-left"
                  style={{
                    background: `linear-gradient(135deg, ${fm.color}, ${hexWithAlpha(fm.color, 0.7)})`,
                  }}
                >
                  {fm.coverUrl && (
                    <img
                      src={fm.coverUrl}
                      alt={fm.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <div
                      className="w-11 h-11 rounded-2xl flex items-center justify-center font-display font-extrabold text-sm text-white shadow-lg border border-white/25"
                      style={{ backgroundColor: fm.color }}
                    >
                      {fm.logoText}
                    </div>
                  </div>
                  <div className="absolute bottom-3.5 left-4 right-4 text-white">
                    <div className="text-xs text-white/80 font-medium">
                      {count} karakter
                      {fm.pinned ? ' · Disematkan' : ''}
                    </div>
                    <h3 className="font-display font-extrabold text-2xl tracking-tight leading-tight">
                      {fm.name}
                    </h3>
                  </div>
                </button>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                      {fm.description || 'Belum ada deskripsi universe.'}
                    </p>
                    {fm.subCategories.length > 0 && (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {fm.subCategories.join(' · ')}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => {
                        setSubFilter('all');
                        setSelectedFandomId(fm.id);
                      }}
                      className="text-sm font-bold hover:underline"
                      style={{ color: fm.color }}
                    >
                      Masuk Portal →
                    </button>
                    <div className="flex items-center gap-0.5">
                      <button
                        onClick={() => saveFandom({ ...fm, pinned: !fm.pinned })}
                        className={`p-2 rounded-lg transition-colors ${
                          fm.pinned ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                        title={fm.pinned ? 'Lepas sematan' : 'Sematkan'}
                        aria-label="Sematkan fandom"
                      >
                        <Pin size={14} />
                      </button>
                      <button
                        onClick={() => moveFandomOrder(idx, -1)}
                        disabled={idx === 0}
                        className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        aria-label="Geser naik"
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        onClick={() => moveFandomOrder(idx, 1)}
                        disabled={idx === fandoms.length - 1}
                        className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        aria-label="Geser turun"
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button
                        onClick={() => openFandomEditor(fm)}
                        className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label="Edit fandom"
                      >
                        <Edit3 size={14} />
                      </button>
                      {!fm.isSystem && (
                        <button
                          onClick={() => deleteFandom(fm.id)}
                          className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          aria-label="Hapus fandom"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {FandomModal}
      </div>
    );
  }

  // === CHARACTER ALBUM VIEW ===
  const accent = activeFandom?.color || '#F97316';
  return (
    <div className="space-y-5 anim-slide">
      {/* Album Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => {
              setSelectedFandomId(null);
              setSelectMode(false);
              setSelectedIds([]);
            }}
            className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 text-sm font-semibold flex items-center gap-1.5 shrink-0"
          >
            <ArrowLeft size={16} /> Portal
          </button>
          <div className="min-w-0">
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white truncate">
              {activeFandom ? activeFandom.name : 'Semua Universe'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {filteredChars.length} karakter ditampilkan
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeFandom && (
            <button
              onClick={() => openFandomEditor(activeFandom)}
              className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center gap-1.5"
            >
              <Edit3 size={14} /> Tema Fandom
            </button>
          )}
          <button
            onClick={() =>
              startEditCharacter(null, activeFandom ? { fandomId: activeFandom.id } : undefined)
            }
            className="min-h-[42px] px-4 rounded-xl text-white text-sm font-semibold flex items-center gap-1.5"
            style={{ backgroundColor: accent }}
          >
            <Plus size={16} /> Tambah
          </button>
        </div>
      </div>

      {/* Sub-category filter bar */}
      {activeFandom && activeFandom.subCategories.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto soft-scroll pb-1">
          <button
            onClick={() => setSubFilter('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              subFilter === 'all' ? 'text-white' : 'bg-white dark:bg-[#171A24] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
            style={subFilter === 'all' ? { backgroundColor: accent } : undefined}
          >
            Semua
          </button>
          {activeFandom.subCategories.map((sub) => (
            <button
              key={sub}
              onClick={() => setSubFilter(sub)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                subFilter === sub ? 'text-white' : 'bg-white dark:bg-[#171A24] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
              }`}
              style={subFilter === sub ? { backgroundColor: accent } : undefined}
            >
              {sub}
            </button>
          ))}
        </div>
      )}

      {/* Search, Sort, View Mode & Multi-Select Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex-1 min-w-[200px] relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, julukan, tag…"
            className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 text-sm focus:outline-none"
          />
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortMode)}
          className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 text-xs font-semibold"
        >
          <option value="newest">Terbaru</option>
          <option value="name">Nama (A-Z)</option>
          <option value="rating">Rating Tertinggi</option>
          <option value="height_desc">Tertinggi</option>
          <option value="height_asc">Terpendek</option>
        </select>

        <button
          onClick={() => setFavOnly((v) => !v)}
          className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
            favOnly
              ? 'bg-amber-500 text-white border-amber-500'
              : 'bg-white dark:bg-[#171A24] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          <Heart size={14} fill={favOnly ? 'currentColor' : 'none'} /> Favorit
        </button>

        <button
          onClick={() => {
            setSelectMode((v) => !v);
            setSelectedIds([]);
          }}
          className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
            selectMode
              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
              : 'bg-white dark:bg-[#171A24] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          <CheckSquare size={14} /> Pilih
        </button>

        <div className="flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
          {([
            ['grid', Grid, 'Grid'],
            ['list', LayoutList, 'Daftar'],
            ['shelf', Library, 'Rak'],
          ] as const).map(([m, Icon, lbl]) => (
            <button
              key={m}
              onClick={() => setViewMode(m)}
              className={`min-h-[34px] px-2.5 rounded-lg flex items-center gap-1 text-xs font-semibold transition-colors ${
                viewMode === m
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
              aria-label={`Tampilan ${lbl}`}
              title={lbl}
            >
              <Icon size={15} />
            </button>
          ))}
        </div>
      </div>

      {/* Bulk Edit Bar */}
      {selectMode && selectedIds.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-bold mr-1">
            {selectedIds.length} dipilih
          </span>
          <div className="flex items-center gap-1.5">
            <select
              value={bulkTargetFandom}
              onChange={(e) => setBulkTargetFandom(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-900 text-xs text-white border border-slate-700"
            >
              <option value="">Pindah ke Fandom…</option>
              {fandoms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <button
              disabled={!bulkTargetFandom}
              onClick={async () => {
                await bulkUpdateCharacters(
                  selectedIds,
                  (c) => ({ ...c, fandomId: bulkTargetFandom, subCategory: '' }),
                  `Memindahkan ${selectedIds.length} karakter ke fandom lain`
                );
                setBulkTargetFandom('');
                setSelectedIds([]);
                setSelectMode(false);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-blue-500 text-xs font-semibold disabled:opacity-40 flex items-center gap-1"
            >
              <FolderInput size={13} /> Pindah
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              value={bulkTag}
              onChange={(e) => setBulkTag(e.target.value)}
              placeholder="Tambah tag…"
              className="w-28 px-2.5 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-900 text-xs text-white border border-slate-700"
            />
            <button
              disabled={!bulkTag.trim()}
              onClick={async () => {
                const t = bulkTag.trim().toLowerCase();
                await bulkUpdateCharacters(
                  selectedIds,
                  (c) => ({ ...c, tags: Array.from(new Set([...c.tags, t])) }),
                  `Menambah tag #${t} ke ${selectedIds.length} karakter`
                );
                setBulkTag('');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-xs font-semibold disabled:opacity-40 flex items-center gap-1"
            >
              <Tag size={13} /> Tambah
            </button>
          </div>
          <button
            onClick={async () => {
              await trashCharacters(selectedIds);
              setSelectedIds([]);
              setSelectMode(false);
            }}
            className="ml-auto px-3 py-1.5 rounded-lg bg-rose-600 text-xs font-semibold flex items-center gap-1"
          >
            <Trash2 size={13} /> Hapus
          </button>
        </div>
      )}

      {/* Character Listing */}
      {filteredChars.length === 0 ? (
        <div className="py-16 text-center rounded-3xl bg-white dark:bg-[#171A24] border border-dashed border-slate-300 dark:border-slate-700 space-y-3">
          <p className="text-slate-600 dark:text-slate-300 font-medium">
            Belum ada karakter di tampilan ini.
          </p>
          <button
            onClick={() =>
              startEditCharacter(null, activeFandom ? { fandomId: activeFandom.id } : undefined)
            }
            className="px-4 py-2.5 rounded-xl text-white text-sm font-semibold"
            style={{ backgroundColor: accent }}
          >
            + Tambah Karakter Pertama
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {filteredChars.map((c) => {
            const fm = fandoms.find((f) => f.id === c.fandomId);
            const checked = selectedIds.includes(c.id);
            return (
              <div
                key={c.id}
                onClick={() => (selectMode ? toggleSelect(c.id) : openCharacter(c.id))}
                className={`group relative rounded-2xl overflow-hidden bg-white dark:bg-[#171A24] border cursor-pointer transition-all hover:-translate-y-0.5 ${
                  checked
                    ? 'border-blue-500 ring-2 ring-blue-500/30'
                    : 'border-slate-200/80 dark:border-slate-800'
                }`}
              >
                <div
                  className="aspect-[3/4] w-full flex items-end justify-center pt-3 overflow-hidden relative"
                  style={{
                    background: `linear-gradient(180deg, ${hexWithAlpha(c.themeColor, 0.08)}, ${hexWithAlpha(c.themeColor, 0.2)})`,
                  }}
                >
                  <CharImage
                    src={c.fullBodyUrl || c.avatarUrl}
                    alt={c.name}
                    accent={c.themeColor}
                    fit="contain"
                    position="object-bottom"
                    className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                  />
                  {selectMode && (
                    <div className="absolute top-2.5 left-2.5 w-7 h-7 rounded-lg bg-white/90 dark:bg-slate-900/90 flex items-center justify-center text-blue-600 shadow">
                      {checked ? <CheckSquare size={18} /> : <Square size={18} className="text-slate-400" />}
                    </div>
                  )}
                  {!selectMode && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(c.id);
                      }}
                      className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-xl backdrop-blur-md flex items-center justify-center transition-colors ${
                        c.isFavorite ? 'bg-amber-400/90 text-slate-950' : 'bg-white/75 dark:bg-slate-900/70 text-slate-500'
                      }`}
                      aria-label="Favorit"
                    >
                      <Heart size={15} fill={c.isFavorite ? 'currentColor' : 'none'} />
                    </button>
                  )}
                </div>
                <div className="p-3.5 space-y-1">
                  <div className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                    {c.name}
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">{fm?.name || 'Orisinal'}</span>
                    <span className="flex items-center gap-0.5 font-mono tabular-nums text-amber-500 shrink-0 ml-1">
                      <Star size={12} fill="currentColor" /> {c.rating}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {c.heightCm ? `${c.heightCm} cm` : 'Tinggi belum diisi'}
                    {c.subCategory ? ` · ${c.subCategory}` : ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'list' ? (
        <div className="rounded-2xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {filteredChars.map((c) => {
            const fm = fandoms.find((f) => f.id === c.fandomId);
            const checked = selectedIds.includes(c.id);
            return (
              <div
                key={c.id}
                onClick={() => (selectMode ? toggleSelect(c.id) : openCharacter(c.id))}
                className="flex items-center gap-3.5 p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
              >
                {selectMode && (
                  <div className="text-blue-600">
                    {checked ? <CheckSquare size={18} /> : <Square size={18} className="text-slate-400" />}
                  </div>
                )}
                <CharImage
                  src={c.avatarUrl || c.fullBodyUrl}
                  alt={c.name}
                  accent={c.themeColor}
                  className="w-12 h-12 rounded-xl shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                    {c.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {fm?.name || 'Orisinal'}
                    {c.occupation ? ` · ${c.occupation}` : ''}
                    {c.subCategory ? ` · ${c.subCategory}` : ''}
                  </div>
                </div>
                <div className="hidden sm:block text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {c.heightCm ? `${c.heightCm} cm` : '-'}
                </div>
                <div className="flex items-center gap-0.5 text-amber-500 font-mono text-xs font-bold tabular-nums">
                  <Star size={13} fill="currentColor" /> {c.rating}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Shelf View (Rak Koleksi) */
        <div className="space-y-8 pt-2">
          {Array.from({ length: Math.ceil(filteredChars.length / 4) }).map((_, rowIdx) => {
            const slice = filteredChars.slice(rowIdx * 4, rowIdx * 4 + 4);
            return (
              <div key={rowIdx} className="relative">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 px-3 items-end">
                  {slice.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => openCharacter(c.id)}
                      className="group flex flex-col items-center pb-1"
                    >
                      <div className="h-44 sm:h-56 w-full flex items-end justify-center">
                        <CharImage
                          src={c.fullBodyUrl || c.avatarUrl}
                          alt={c.name}
                          accent={c.themeColor}
                          fit="contain"
                          position="object-bottom"
                          className="h-full w-full drop-shadow-md transition-transform duration-300 group-hover:-translate-y-1.5"
                        />
                      </div>
                      <span className="mt-1 px-2.5 py-0.5 rounded-md bg-white/90 dark:bg-slate-900/90 text-xs font-bold text-slate-900 dark:text-white shadow-sm truncate max-w-full">
                        {c.name}
                      </span>
                    </button>
                  ))}
                </div>
                {/* Wooden shelf plank */}
                <div className="h-4 rounded-lg bg-gradient-to-b from-amber-700/80 to-amber-900/90 dark:from-amber-900/80 dark:to-stone-950 shadow-lg mt-0.5" />
              </div>
            );
          })}
        </div>
      )}

      {FandomModal}
    </div>
  );
};
