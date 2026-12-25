import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Heart,
  Plus,
  Ruler,
  Star,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { cmToFeetInches, hexWithAlpha, readFileAsDataUrl } from '../lib/imageUtils';
import { exportCharacterCardDownload } from '../lib/exportImport';
import { uid } from '../lib/db';
import { RELATION_META, type CharacterVersion } from '../types';
import { CharImage } from '../components/CharImage';
import { RadarChart } from '../components/RadarChart';

type DetailTab = 'profil' | 'statistik' | 'cerita' | 'galeri' | 'hubungan' | 'catatan';

export const CharacterDetailView: React.FC = () => {
  const {
    selectedCharId,
    closeCharacter,
    openCharacter,
    characters,
    fandoms,
    relationships,
    toggleFavorite,
    startEditCharacter,
    trashCharacters,
    duplicateCharacter,
    jumpToHeightCompare,
    jumpToStatCompare,
    saveCharacter,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<DetailTab>('profil');
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const [newVerOpen, setNewVerOpen] = useState(false);
  const [newVerLabel, setNewVerLabel] = useState('');
  const [newVerHeight, setNewVerHeight] = useState('');
  const [newVerColor, setNewVerColor] = useState('');
  const [newVerImg, setNewVerImg] = useState('');

  // Swipe tracking for prev/next character
  const swipeStartX = useRef<number | null>(null);
  const sheetDragStartY = useRef<number | null>(null);

  const charIndex = useMemo(
    () => characters.findIndex((c) => c.id === selectedCharId),
    [characters, selectedCharId]
  );
  const character = charIndex >= 0 ? characters[charIndex] : null;

  const fandom = useMemo(
    () => fandoms.find((f) => f.id === character?.fandomId),
    [fandoms, character]
  );

  const relatedLinks = useMemo(() => {
    if (!character) return [];
    return relationships
      .filter((r) => r.sourceId === character.id || r.targetId === character.id)
      .map((r) => {
        const otherId = r.sourceId === character.id ? r.targetId : r.sourceId;
        const other = characters.find((c) => c.id === otherId);
        return other ? { link: r, other } : null;
      })
      .filter(Boolean) as { link: (typeof relationships)[number]; other: (typeof characters)[number] }[];
  }, [relationships, character, characters]);

  if (!character) return null;

  const activeVersion =
    character.versions.find((v) => v.id === activeVersionId) || null;
  const accent = activeVersion?.themeColor || character.themeColor || '#2563EB';
  const displayArt =
    activeVersion?.fullBodyUrl || character.fullBodyUrl || activeVersion?.avatarUrl || character.avatarUrl;
  const displayHeight = activeVersion?.heightCm ?? character.heightCm;

  const goPrev = () => {
    if (characters.length < 2) return;
    const nextIdx = (charIndex - 1 + characters.length) % characters.length;
    setActiveVersionId(null);
    setNoteDraft(null);
    openCharacter(characters[nextIdx].id);
  };
  const goNext = () => {
    if (characters.length < 2) return;
    const nextIdx = (charIndex + 1) % characters.length;
    setActiveVersionId(null);
    setNoteDraft(null);
    openCharacter(characters[nextIdx].id);
  };

  const handleAddGallery = async (files: FileList | null) => {
    if (!files?.length) return;
    const additions = [];
    for (const f of Array.from(files)) {
      const url = await readFileAsDataUrl(f);
      additions.push({
        id: uid('gal'),
        url,
        caption: f.name.replace(/\.[^/.]+$/, ''),
        addedAt: new Date().toISOString().slice(0, 10),
        kind: 'gallery' as const,
      });
    }
    await saveCharacter({ ...character, gallery: [...additions, ...character.gallery] });
    pushToast({ text: `${additions.length} foto ditambahkan ke galeri.`, kind: 'success' });
  };

  const handleAddVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVerLabel.trim()) return;
    const ver: CharacterVersion = {
      id: uid('ver'),
      label: newVerLabel.trim(),
      fullBodyUrl: newVerImg || character.fullBodyUrl,
      avatarUrl: newVerImg || character.avatarUrl,
      heightCm: newVerHeight ? Number(newVerHeight) : character.heightCm || undefined,
      themeColor: newVerColor || character.themeColor,
    };
    await saveCharacter({ ...character, versions: [...character.versions, ver] });
    setActiveVersionId(ver.id);
    setNewVerOpen(false);
    setNewVerLabel('');
    setNewVerHeight('');
    setNewVerColor('');
    setNewVerImg('');
    pushToast({ text: `Versi "${ver.label}" ditambahkan.`, kind: 'success' });
  };

  const handleSaveNotes = async () => {
    if (noteDraft === null) return;
    await saveCharacter({ ...character, notes: noteDraft });
    setNoteDraft(null);
    pushToast({ text: 'Catatan tersimpan.', kind: 'success' });
  };

  const tabs: { id: DetailTab; label: string }[] = [
    { id: 'profil', label: 'Profil' },
    { id: 'statistik', label: 'Statistik' },
    { id: 'cerita', label: 'Cerita' },
    { id: 'galeri', label: 'Galeri' },
    { id: 'hubungan', label: 'Hubungan' },
    { id: 'catatan', label: 'Catatan' },
  ];

  const InfoPanelContent = (
    <div className="space-y-6">
      {/* Header identity */}
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 text-xs font-semibold" style={{ color: accent }}>
              <span>{fandom?.name || 'Karakter Orisinal'}</span>
              {character.subCategory && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{character.subCategory}</span>
                </>
              )}
              {character.discoveredAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-500 dark:text-slate-400 font-normal">
                    Ditemukan {character.discoveredAt}
                  </span>
                </>
              )}
            </div>
            <h1 className="mt-1 font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white leading-tight text-balance">
              {character.name}
            </h1>
            {character.nickname && (
              <p className="text-sm sm:text-base font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                “{character.nickname}”
              </p>
            )}
          </div>
          <button
            onClick={() => toggleFavorite(character.id)}
            className="min-h-[44px] min-w-[44px] rounded-2xl flex items-center justify-center border transition-transform active:scale-95 shrink-0"
            style={{
              backgroundColor: character.isFavorite ? hexWithAlpha('#F59E0B', 0.16) : 'transparent',
              borderColor: character.isFavorite ? '#F59E0B' : 'rgba(148,163,184,0.3)',
              color: character.isFavorite ? '#D97706' : '#94A3B8',
            }}
            aria-label={character.isFavorite ? 'Hapus dari favorit' : 'Tambah ke favorit'}
          >
            <Heart size={20} fill={character.isFavorite ? 'currentColor' : 'none'} />
          </button>
        </div>

        {/* Rating + tags (clean unboxed metadata) */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-0.5" aria-label={`Rating ${character.rating} dari 5`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                size={15}
                className={n <= character.rating ? 'text-amber-500' : 'text-slate-300 dark:text-slate-700'}
                fill={n <= character.rating ? 'currentColor' : 'none'}
              />
            ))}
          </div>
          {displayHeight && (
            <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
              {displayHeight} cm ({cmToFeetInches(displayHeight)})
            </span>
          )}
          {character.tags.length > 0 && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {character.tags.map((t) => `#${t}`).join(' · ')}
            </span>
          )}
        </div>

        {/* Version switcher */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {character.versions.length > 0 &&
            character.versions.map((v, i) => {
              const isAct = activeVersionId ? activeVersionId === v.id : i === 0;
              return (
                <button
                  key={v.id}
                  onClick={() => setActiveVersionId(v.id)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: isAct ? accent : hexWithAlpha(accent, 0.1),
                    color: isAct ? '#FFFFFF' : accent,
                  }}
                >
                  {v.label}
                </button>
              );
            })}
          <button
            onClick={() => setNewVerOpen((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 flex items-center gap-1"
          >
            <Plus size={13} /> Versi
          </button>
        </div>

        {newVerOpen && (
          <form
            onSubmit={handleAddVersion}
            className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-slate-800/60 space-y-2.5"
          >
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Tambah Versi / Bentuk Alternatif
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                value={newVerLabel}
                onChange={(e) => setNewVerLabel(e.target.value)}
                placeholder="Nama versi (mis. Mode Tempur)"
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 text-sm border border-slate-200 dark:border-slate-700 sm:col-span-2"
                required
              />
              <input
                type="number"
                value={newVerHeight}
                onChange={(e) => setNewVerHeight(e.target.value)}
                placeholder="Tinggi cm"
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 text-sm border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer">
                {newVerImg ? 'Gambar Dipilih' : 'Pilih Gambar Versi'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setNewVerImg(await readFileAsDataUrl(f));
                  }}
                />
              </label>
              <input
                type="color"
                value={newVerColor || character.themeColor}
                onChange={(e) => setNewVerColor(e.target.value)}
                className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                aria-label="Warna tema versi"
              />
              <button
                type="submit"
                className="ml-auto px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white"
                style={{ backgroundColor: accent }}
              >
                Simpan Versi
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => jumpToHeightCompare([character.id])}
          className="min-h-[42px] px-4 rounded-xl text-sm font-semibold text-white flex items-center gap-2 transition-transform active:scale-95"
          style={{ backgroundColor: accent }}
        >
          <Ruler size={16} /> Bandingkan Tinggi
        </button>
        <button
          onClick={() => jumpToStatCompare([character.id])}
          className="min-h-[42px] px-3.5 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-slate-700 flex items-center gap-1.5"
        >
          <BarChart3 size={16} /> VS Stat
        </button>
        <button
          onClick={() => startEditCharacter(character.id)}
          className="min-h-[42px] px-3.5 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-slate-700 flex items-center gap-1.5"
        >
          <Edit3 size={16} /> Edit
        </button>
        <button
          onClick={async () => {
            await exportCharacterCardDownload(character, fandom);
            pushToast({ text: 'Kartu PNG diunduh.', kind: 'success' });
          }}
          className="min-h-[42px] px-3.5 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-slate-700 flex items-center gap-1.5"
        >
          <Download size={16} /> Kartu PNG
        </button>
        <button
          onClick={() => duplicateCharacter(character.id)}
          className="min-h-[42px] w-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200/80 dark:hover:bg-slate-700"
          aria-label="Duplikat karakter"
          title="Duplikat"
        >
          <Copy size={16} />
        </button>
        <button
          onClick={() => trashCharacters([character.id])}
          className="min-h-[42px] w-[42px] rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center hover:bg-rose-100 dark:hover:bg-rose-900/50"
          aria-label="Hapus karakter"
          title="Pindah ke Sampah"
        >
          <Trash2 size={16} />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto soft-scroll border-b border-slate-200 dark:border-slate-800 pb-0.5">
        {tabs.map((t) => {
          const isAct = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isAct
                  ? 'border-current'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              style={isAct ? { color: accent } : undefined}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === 'profil' && (
        <div className="space-y-5 anim-fade-up">
          {character.quote && (
            <blockquote
              className="p-4 rounded-2xl italic text-sm sm:text-base text-slate-700 dark:text-slate-200"
              style={{ backgroundColor: hexWithAlpha(accent, 0.08) }}
            >
              “{character.quote}”
            </blockquote>
          )}

          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-4">
            {[
              ['Asal', character.origin],
              ['Sumber', character.source],
              ['Gender', character.gender],
              ['Umur', character.age],
              ['Ulang Tahun', character.birthday],
              ['Tinggi', displayHeight ? `${displayHeight} cm (${cmToFeetInches(displayHeight)})` : 'Belum diisi'],
              ['Berat', character.weight],
              ['Ras', character.race],
              ['Pekerjaan', character.occupation],
            ]
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{k}</dt>
                  <dd className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">{v}</dd>
                </div>
              ))}
          </dl>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200/80 dark:border-slate-800">
            {[
              ['Kepribadian', character.personality],
              ['Suka', character.likes],
              ['Tidak Suka', character.dislikes],
              ['Kemampuan', character.abilities],
              ['Kelemahan', character.weaknesses],
            ]
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="space-y-1">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{k}</div>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{v}</p>
                </div>
              ))}
          </div>

          {character.customFields.length > 0 && (
            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                Kolom Kustom
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {character.customFields.map((cf) => (
                  <div
                    key={cf.defId}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800"
                  >
                    <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>{cf.label}</span>
                      {cf.type === 'bar' && (
                        <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                          {cf.value}/{cf.max || 100}
                        </span>
                      )}
                    </div>
                    {cf.type === 'bar' ? (
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 mt-2 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, (Number(cf.value) / (cf.max || 100)) * 100)}%`,
                            backgroundColor: accent,
                          }}
                        />
                      </div>
                    ) : (
                      <div className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                        {cf.value || '-'} {cf.unit || ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'statistik' && (
        <div className="space-y-5 anim-fade-up">
          {character.stats.length >= 3 && (
            <RadarChart
              axes={character.stats.map((s) => s.label)}
              series={[
                {
                  id: character.id,
                  label: character.name,
                  color: accent,
                  values: character.stats.map((s) => s.value),
                },
              ]}
            />
          )}
          <div className="space-y-3">
            {character.stats.map((s) => (
              <div key={s.id} className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{s.label}</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {s.value}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${s.value}%`, backgroundColor: accent }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="pt-2 text-xs text-slate-500 dark:text-slate-400">
            Total Skor:{' '}
            <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
              {character.stats.reduce((a, b) => a + b.value, 0)}
            </span>{' '}
            · Rata-rata:{' '}
            <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
              {character.stats.length
                ? Math.round(character.stats.reduce((a, b) => a + b.value, 0) / character.stats.length)
                : 0}
            </span>
          </div>
        </div>
      )}

      {tab === 'cerita' && (
        <div className="space-y-4 anim-fade-up">
          <p className="text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-line">
            {character.story || 'Belum ada cerita latar untuk karakter ini. Klik Edit untuk menambahkan.'}
          </p>
        </div>
      )}

      {tab === 'galeri' && (
        <div className="space-y-4 anim-fade-up">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
              {character.gallery.length} foto tersimpan
            </span>
            <label
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5"
              style={{ backgroundColor: accent }}
            >
              <Plus size={14} /> Tambah Banyak Foto
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handleAddGallery(e.target.files)}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {character.gallery.map((g) => (
              <button
                key={g.id}
                onClick={() => setZoomSrc(g.url)}
                className="group relative aspect-[3/4] rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700"
              >
                <CharImage src={g.url} alt={g.caption} accent={accent} className="w-full h-full" />
                <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/75 to-transparent text-left text-[11px] text-white opacity-90 group-hover:opacity-100">
                  {g.caption}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'hubungan' && (
        <div className="space-y-3 anim-fade-up">
          {relatedLinks.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Belum ada hubungan yang dicatat. Tambahkan di menu Peta Hubungan!
            </p>
          ) : (
            relatedLinks.map(({ link, other }) => {
              const rm = RELATION_META[link.type];
              return (
                <button
                  key={link.id}
                  onClick={() => {
                    setActiveVersionId(null);
                    openCharacter(other.id);
                  }}
                  className="w-full flex items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors"
                >
                  <CharImage
                    src={other.avatarUrl || other.fullBodyUrl}
                    alt={other.name}
                    accent={other.themeColor}
                    className="w-12 h-12 rounded-xl shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {other.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      <span className="font-semibold" style={{ color: rm.color }}>
                        {rm.label}
                      </span>
                      {link.label ? ` · ${link.label}` : ''}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}

      {tab === 'catatan' && (
        <div className="space-y-3 anim-fade-up">
          <textarea
            value={noteDraft ?? character.notes ?? ''}
            onChange={(e) => setNoteDraft(e.target.value)}
            rows={5}
            placeholder="Tulis catatan pribadi, fakta unik, atau ide cerita…"
            className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2"
          />
          {noteDraft !== null && (
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setNoteDraft(null)}
                className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                onClick={handleSaveNotes}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white"
                style={{ backgroundColor: accent }}
              >
                Simpan Catatan
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col lg:flex-row bg-[#F7F6F2] dark:bg-[#0F1117] anim-pop overflow-hidden"
      onTouchStart={(e) => {
        swipeStartX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (swipeStartX.current === null) return;
        const dx = e.changedTouches[0].clientX - swipeStartX.current;
        if (Math.abs(dx) > 70 && !sheetExpanded) {
          if (dx > 0) goPrev();
          else goNext();
        }
        swipeStartX.current = null;
      }}
    >
      {/* Artwork Stage (Left on Desktop, Top on Mobile) */}
      <div
        className="relative lg:w-[46%] xl:w-[44%] h-[48vh] lg:h-full shrink-0 flex items-center justify-center overflow-hidden"
        style={{
          background: `radial-gradient(circle at 50% 42%, ${hexWithAlpha(accent, 0.24)}, ${hexWithAlpha(accent, 0.04)} 70%)`,
        }}
      >
        {/* Top bar controls over stage */}
        <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between">
          <button
            onClick={closeCharacter}
            className="min-h-[42px] px-3.5 rounded-xl bg-white/85 dark:bg-slate-900/80 backdrop-blur-md text-slate-900 dark:text-white text-sm font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <ArrowLeft size={18} /> Kembali
          </button>
          <div className="flex items-center gap-1.5">
            {characters.length > 1 && (
              <>
                <button
                  onClick={goPrev}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/85 dark:bg-slate-900/80 backdrop-blur-md text-slate-800 dark:text-white flex items-center justify-center shadow-sm"
                  aria-label="Karakter sebelumnya"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  onClick={goNext}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/85 dark:bg-slate-900/80 backdrop-blur-md text-slate-800 dark:text-white flex items-center justify-center shadow-sm"
                  aria-label="Karakter berikutnya"
                >
                  <ChevronRight size={18} />
                </button>
              </>
            )}
            {displayArt && (
              <button
                onClick={() => setZoomSrc(displayArt)}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/85 dark:bg-slate-900/80 backdrop-blur-md text-slate-800 dark:text-white flex items-center justify-center shadow-sm"
                aria-label="Perbesar foto"
              >
                <ZoomIn size={18} />
              </button>
            )}
          </div>
        </div>

        {/* Full-body artwork */}
        <button
          onClick={() => displayArt && setZoomSrc(displayArt)}
          className="h-full w-full flex items-end justify-center pt-14 pb-6 lg:pb-8 px-6 cursor-zoom-in"
        >
          <CharImage
            src={displayArt}
            alt={character.name}
            accent={accent}
            fit="contain"
            position="object-bottom"
            className="h-full w-full max-h-full rounded-2xl"
          />
        </button>

        {/* Character index indicator */}
        {characters.length > 1 && (
          <div className="hidden lg:block absolute bottom-4 left-1/2 -translate-x-1/2 font-mono text-xs text-slate-600 dark:text-slate-300 bg-white/75 dark:bg-slate-900/70 backdrop-blur px-3 py-1 rounded-full">
            {charIndex + 1} / {characters.length}
          </div>
        )}
      </div>

      {/* Desktop Right Info Panel */}
      <div className="hidden lg:block flex-1 h-full overflow-y-auto soft-scroll bg-white dark:bg-[#141720] border-l border-slate-200/80 dark:border-slate-800 p-8 xl:p-10">
        <div className="max-w-2xl mx-auto">{InfoPanelContent}</div>
      </div>

      {/* Mobile Draggable Bottom Info Sheet */}
      <div
        className={`lg:hidden fixed left-0 right-0 bottom-0 z-30 rounded-t-3xl bg-white dark:bg-[#141720] border-t border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col transition-transform duration-300 ${
          sheetExpanded ? 'h-[88vh]' : 'h-[56vh]'
        }`}
      >
        <div
          className="py-3 flex flex-col items-center cursor-grab active:cursor-grabbing shrink-0 touch-none"
          onClick={() => setSheetExpanded((v) => !v)}
          onTouchStart={(e) => {
            sheetDragStartY.current = e.touches[0].clientY;
          }}
          onTouchEnd={(e) => {
            if (sheetDragStartY.current === null) return;
            const dy = e.changedTouches[0].clientY - sheetDragStartY.current;
            if (dy < -30) setSheetExpanded(true);
            else if (dy > 30) setSheetExpanded(false);
            sheetDragStartY.current = null;
          }}
        >
          <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
          <span className="text-[11px] text-slate-400 mt-1">
            {sheetExpanded ? 'Tarik turun' : 'Tarik ke atas untuk detail penuh'}
          </span>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-8">{InfoPanelContent}</div>
      </div>

      {/* Zoom Lightbox */}
      {zoomSrc && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setZoomSrc(null)}
        >
          <button
            onClick={() => setZoomSrc(null)}
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/15 text-white flex items-center justify-center"
            aria-label="Tutup pratinjau"
          >
            <X size={22} />
          </button>
          <img
            src={zoomSrc}
            alt={character.name}
            className="max-h-[90vh] max-w-[92vw] object-contain rounded-xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
