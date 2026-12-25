import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  ImagePlus,
  Plus,
  Save,
  Star,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { extractDominantColor, hexWithAlpha, readFileAsDataUrl } from '../lib/imageUtils';
import { uid } from '../lib/db';
import {
  DEFAULT_STATS,
  type Character,
  type CharacterStat,
  type CustomFieldType,
  type CustomFieldValue,
  type GalleryImage,
} from '../types';
import { CharImage } from '../components/CharImage';
import { PhotoEditorModal } from '../components/PhotoEditorModal';

const STEPS = ['Foto', 'Identitas', 'Sifat', 'Statistik', 'Cerita'] as const;

function makeEmptyChar(fandomId = 'original'): Character {
  const now = new Date().toISOString();
  return {
    id: uid('char'),
    name: '',
    nickname: '',
    fandomId,
    subCategory: '',
    origin: '',
    source: '',
    gender: '',
    age: '',
    birthday: '',
    heightCm: null,
    weight: '',
    race: '',
    occupation: '',
    personality: '',
    likes: '',
    dislikes: '',
    abilities: '',
    weaknesses: '',
    quote: '',
    story: '',
    notes: '',
    tags: [],
    rating: 4,
    isFavorite: false,
    favoriteOrder: 99,
    themeColor: '#10B981',
    avatarUrl: '',
    fullBodyUrl: '',
    fullBodyTransparent: false,
    gallery: [],
    stats: DEFAULT_STATS.map((s) => ({ ...s })),
    customFields: [],
    versions: [],
    discoveredAt: now.slice(0, 10),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

export const AddCharacterWizard: React.FC = () => {
  const {
    editingCharId,
    wizardPrefill,
    clearWizardPrefill,
    allCharacters,
    characters,
    fandoms,
    templates,
    drafts,
    saveCharacter,
    saveTemplate,
    saveDraft,
    deleteDraft,
    openCharacter,
    pushToast,
  } = useApp();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Character>(() => makeEmptyChar());
  const [tagsInput, setTagsInput] = useState('');
  const [editorTarget, setEditorTarget] = useState<'avatar' | 'fullbody' | null>(null);
  const [newStatLabel, setNewStatLabel] = useState('');
  const [newCfLabel, setNewCfLabel] = useState('');
  const [newCfType, setNewCfType] = useState<CustomFieldType>('text');
  const [tplName, setTplName] = useState('');
  const [showTplSave, setShowTplSave] = useState(false);

  // Initialize form for edit / prefill / fresh
  useEffect(() => {
    if (editingCharId) {
      const target = allCharacters.find((c) => c.id === editingCharId);
      if (target) {
        setForm({ ...target, stats: target.stats.map((s) => ({ ...s })) });
        setTagsInput(target.tags.join(', '));
        setStep(0);
        return;
      }
    }
    const base = makeEmptyChar(wizardPrefill?.fandomId || 'original');
    const merged: Character = {
      ...base,
      ...wizardPrefill,
      id: base.id,
      stats: wizardPrefill?.stats || base.stats,
    };
    setForm(merged);
    setTagsInput((merged.tags || []).join(', '));
    setStep(0);
    if (wizardPrefill) clearWizardPrefill();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingCharId]);

  const activeFandom = fandoms.find((f) => f.id === form.fandomId);

  // Duplicate name warning
  const duplicateMatch = useMemo(() => {
    const nm = form.name.trim().toLowerCase();
    if (!nm) return null;
    return characters.find(
      (c) => c.id !== form.id && c.name.trim().toLowerCase() === nm
    );
  }, [form.name, form.id, characters]);

  const update = <K extends keyof Character>(key: K, val: Character[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  // Apply fandom custom field definitions when fandom changes
  const handleFandomChange = (newFandomId: string) => {
    const fm = fandoms.find((f) => f.id === newFandomId);
    const existingIds = new Set(form.customFields.map((cf) => cf.defId));
    const additions: CustomFieldValue[] = (fm?.customFields || [])
      .filter((def) => !existingIds.has(def.id))
      .map((def) => ({
        defId: def.id,
        label: def.label,
        type: def.type,
        value: def.type === 'bar' ? 50 : def.type === 'select' ? def.options?.[0] || '' : '',
        max: def.max,
        unit: def.unit,
      }));
    setForm((prev) => ({
      ...prev,
      fandomId: newFandomId,
      subCategory: fm?.subCategories?.[0] || '',
      customFields: [...prev.customFields, ...additions],
    }));
  };

  const applyTemplate = (tplId: string) => {
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) return;
    setForm((prev) => ({
      ...prev,
      fandomId: tpl.defaultFandomId || prev.fandomId,
      stats: tpl.stats.map((s) => ({ ...s })),
      customFields: tpl.customFields.map((def) => ({
        defId: def.id,
        label: def.label,
        type: def.type,
        value: def.type === 'bar' ? 50 : def.type === 'select' ? def.options?.[0] || '' : '',
        max: def.max,
      })),
    }));
    pushToast({ text: `Template "${tpl.name}" diterapkan.`, kind: 'success' });
  };

  const handleUploadImage = async (file: File | undefined, kind: 'avatar' | 'fullbody') => {
    if (!file) return;
    const url = await readFileAsDataUrl(file);
    const isPng = file.type === 'image/png';
    const color = await extractDominantColor(url);
    if (kind === 'avatar') {
      setForm((prev) => ({
        ...prev,
        avatarUrl: url,
        themeColor: prev.fullBodyUrl ? prev.themeColor : color,
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        fullBodyUrl: url,
        avatarUrl: prev.avatarUrl || url,
        fullBodyTransparent: isPng,
        themeColor: color,
      }));
    }
    pushToast({ text: `Foto diunggah. Warna tema otomatis: ${color}`, kind: 'info' });
  };

  const handleBulkGallery = async (files: FileList | null) => {
    if (!files?.length) return;
    const added: GalleryImage[] = [];
    for (const f of Array.from(files)) {
      added.push({
        id: uid('gal'),
        url: await readFileAsDataUrl(f),
        caption: f.name.replace(/\.[^/.]+$/, ''),
        addedAt: new Date().toISOString().slice(0, 10),
        kind: 'gallery',
      });
    }
    setForm((prev) => ({ ...prev, gallery: [...prev.gallery, ...added] }));
    pushToast({ text: `${added.length} foto ditambahkan ke galeri.`, kind: 'success' });
  };

  const handleSaveDraft = async () => {
    await saveDraft({
      id: uid('draft'),
      label: form.name.trim() || 'Karakter Tanpa Nama',
      step,
      data: {
        ...form,
        tags: tagsInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      },
      updatedAt: new Date().toISOString(),
    });
    pushToast({ text: 'Draf tersimpan di IndexedDB.', kind: 'success' });
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      setStep(1);
      pushToast({ text: 'Nama karakter wajib diisi!', kind: 'warning' });
      return;
    }
    const cleanTags = tagsInput
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const finalChar: Character = {
      ...form,
      name: form.name.trim(),
      tags: cleanTags,
      gallery:
        form.gallery.length > 0
          ? form.gallery
          : form.fullBodyUrl
          ? [
              {
                id: uid('gal'),
                url: form.fullBodyUrl,
                caption: `Ilustrasi ${form.name.trim()}`,
                addedAt: form.discoveredAt,
                kind: 'fullbody',
              },
            ]
          : [],
    };
    await saveCharacter(finalChar, !editingCharId);
    pushToast({
      text: editingCharId
        ? `${finalChar.name} berhasil diperbarui!`
        : `${finalChar.name} ditambahkan ke koleksi!`,
      kind: 'success',
    });
    openCharacter(finalChar.id);
  };

  const setStatVal = (idx: number, val: number) => {
    setForm((prev) => ({
      ...prev,
      stats: prev.stats.map((s, i) => (i === idx ? { ...s, value: val } : s)),
    }));
  };

  return (
    <div className="space-y-6 anim-fade-up">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
            {editingCharId ? 'Edit Profil' : 'Wizard Karakter Baru'}
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
            {editingCharId ? `Edit ${form.name || 'Karakter'}` : 'Tambah Karakter'}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleSaveDraft}
            className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center gap-1.5"
          >
            <Save size={15} /> Simpan Draf
          </button>
          <button
            onClick={handleSubmit}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-1.5"
          >
            <Check size={16} /> {editingCharId ? 'Simpan' : 'Selesai'}
          </button>
        </div>
      </div>

      {/* Templates & Drafts Quick Bar */}
      {!editingCharId && (templates.length > 0 || drafts.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {templates.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) applyTemplate(e.target.value);
                e.target.value = '';
              }}
              className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 text-xs font-semibold"
            >
              <option value="">Pakai Template…</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          {drafts.slice(0, 3).map((d) => (
            <div
              key={d.id}
              className="flex items-center gap-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-2.5 py-1.5 text-xs"
            >
              <FileText size={13} className="text-amber-600" />
              <button
                onClick={() => {
                  setForm({ ...makeEmptyChar(), ...d.data } as Character);
                  setTagsInput((d.data.tags || []).join(', '));
                  setStep(d.step || 0);
                  pushToast({ text: `Draf "${d.label}" dimuat.`, kind: 'info' });
                }}
                className="font-semibold text-amber-800 dark:text-amber-200 hover:underline"
              >
                Lanjutkan: {d.label}
              </button>
              <button
                onClick={() => deleteDraft(d.id)}
                className="text-amber-600/70 hover:text-rose-500 ml-1"
                aria-label="Hapus draf"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Stepper */}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {STEPS.map((label, i) => {
          const active = i === step;
          const done = i < step;
          return (
            <button
              key={label}
              onClick={() => setStep(i)}
              className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-all border ${
                active
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  : done
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-white dark:bg-[#171A24] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
              }`}
            >
              <span className="hidden sm:inline font-mono mr-1">{i + 1}.</span>
              {label}
            </button>
          );
        })}
      </div>

      {/* Main Split: Form + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5">
          {/* STEP 0: FOTO */}
          {step === 0 && (
            <div className="space-y-5 anim-fade-up">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Full body */}
                <div className="space-y-2">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Full Body (PNG Transparan disarankan)
                  </div>
                  <div className="relative h-64 rounded-2xl bg-checker border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center">
                    {form.fullBodyUrl ? (
                      <img
                        src={form.fullBodyUrl}
                        alt="Full body"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <div className="text-center text-xs text-slate-500 p-4">
                        <Upload size={26} className="mx-auto mb-2 opacity-60" />
                        Unggah gambar tubuh penuh untuk Studio Banding Tinggi
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <label className="flex-1 min-h-[40px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                      <ImagePlus size={14} /> Pilih Full Body
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadImage(e.target.files?.[0], 'fullbody')}
                      />
                    </label>
                    {form.fullBodyUrl && (
                      <button
                        type="button"
                        onClick={() => setEditorTarget('fullbody')}
                        className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold flex items-center gap-1"
                      >
                        <Edit3 size={14} /> Editor Foto
                      </button>
                    )}
                  </div>
                </div>

                {/* Avatar */}
                <div className="space-y-2">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Foto Wajah / Avatar
                  </div>
                  <div className="relative h-64 rounded-2xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center">
                    {form.avatarUrl ? (
                      <img
                        src={form.avatarUrl}
                        alt="Avatar"
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="text-center text-xs text-slate-500 p-4">
                        <Upload size={26} className="mx-auto mb-2 opacity-60" />
                        Opsional — otomatis memakai full body jika kosong
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <label className="flex-1 min-h-[40px] px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                      <ImagePlus size={14} /> Pilih Wajah
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadImage(e.target.files?.[0], 'avatar')}
                      />
                    </label>
                    {form.avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setEditorTarget('avatar')}
                        className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold flex items-center gap-1"
                      >
                        <Edit3 size={14} /> Edit
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Theme Color */}
              <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Warna Tema Karakter
                </span>
                <input
                  type="color"
                  value={form.themeColor}
                  onChange={(e) => update('themeColor', e.target.value)}
                  className="w-10 h-10 rounded-xl border-0 bg-transparent cursor-pointer"
                />
                <span className="font-mono text-xs text-slate-500">{form.themeColor}</span>
                {(form.fullBodyUrl || form.avatarUrl) && (
                  <button
                    type="button"
                    onClick={async () => {
                      const c = await extractDominantColor(form.fullBodyUrl || form.avatarUrl);
                      update('themeColor', c);
                      pushToast({ text: `Warna dominan terdeteksi: ${c}`, kind: 'info' });
                    }}
                    className="ml-auto px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Wand2 size={14} /> Deteksi Warna Otomatis
                  </button>
                )}
              </div>

              {/* Bulk gallery upload */}
              <div className="space-y-2.5 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    Galeri Tambahan ({form.gallery.length})
                  </span>
                  <label className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer flex items-center gap-1.5">
                    <Plus size={14} /> Impor Banyak Foto
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => handleBulkGallery(e.target.files)}
                    />
                  </label>
                </div>
                {form.gallery.length > 0 && (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {form.gallery.map((g, idx) => (
                      <div key={g.id} className="relative aspect-square rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800">
                        <img src={g.url} alt={g.caption} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              gallery: prev.gallery.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white text-xs flex items-center justify-center"
                          aria-label="Hapus foto"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 1: IDENTITAS */}
          {step === 1 && (
            <div className="space-y-4 anim-fade-up">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Nama Lengkap *
                  </span>
                  <input
                    value={form.name}
                    onChange={(e) => update('name', e.target.value)}
                    placeholder="Mis. Aria Pratama"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Julukan</span>
                  <input
                    value={form.nickname}
                    onChange={(e) => update('nickname', e.target.value)}
                    placeholder="Mis. Penjaga Senja"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
              </div>

              {duplicateMatch && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                  <AlertTriangle size={16} className="shrink-0" />
                  <span>
                    Peringatan duplikat: karakter bernama <strong>{duplicateMatch.name}</strong> sudah ada di koleksimu.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Fandom / Universe
                  </span>
                  <select
                    value={form.fandomId}
                    onChange={(e) => handleFandomChange(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  >
                    {fandoms.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Sub-Kategori (Season/Faksi/Tim)
                  </span>
                  <input
                    list="subcat-list"
                    value={form.subCategory}
                    onChange={(e) => update('subCategory', e.target.value)}
                    placeholder="Pilih atau ketik…"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                  <datalist id="subcat-list">
                    {(activeFandom?.subCategories || []).map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Asal</span>
                  <input
                    value={form.origin}
                    onChange={(e) => update('origin', e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Sumber</span>
                  <input
                    value={form.source}
                    onChange={(e) => update('source', e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Gender</span>
                  <input
                    value={form.gender}
                    onChange={(e) => update('gender', e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Umur</span>
                  <input
                    value={form.age}
                    onChange={(e) => update('age', e.target.value)}
                    placeholder="Mis. 20 tahun"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Ulang Tahun</span>
                  <input
                    value={form.birthday}
                    onChange={(e) => update('birthday', e.target.value)}
                    placeholder="Mis. 12 Mei"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tinggi (cm)</span>
                  <input
                    type="number"
                    min={10}
                    max={1500}
                    value={form.heightCm ?? ''}
                    onChange={(e) =>
                      update('heightCm', e.target.value ? Number(e.target.value) : null)
                    }
                    placeholder="170"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Berat</span>
                  <input
                    value={form.weight}
                    onChange={(e) => update('weight', e.target.value)}
                    placeholder="60 kg"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Ras</span>
                  <input
                    value={form.race}
                    onChange={(e) => update('race', e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Pekerjaan</span>
                  <input
                    value={form.occupation}
                    onChange={(e) => update('occupation', e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Tanggal Ditemukan
                  </span>
                  <input
                    type="date"
                    value={form.discoveredAt}
                    onChange={(e) => update('discoveredAt', e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                    Rating
                  </span>
                  <div className="flex items-center gap-1 min-h-[42px]">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => update('rating', n)}
                        className="p-1.5"
                      >
                        <Star
                          size={22}
                          className={n <= form.rating ? 'text-amber-500' : 'text-slate-300 dark:text-slate-700'}
                          fill={n <= form.rating ? 'currentColor' : 'none'}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: SIFAT & KOLOM KUSTOM */}
          {step === 2 && (
            <div className="space-y-4 anim-fade-up">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Kepribadian</span>
                  <textarea
                    value={form.personality}
                    onChange={(e) => update('personality', e.target.value)}
                    rows={2}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Suka</span>
                  <textarea
                    value={form.likes}
                    onChange={(e) => update('likes', e.target.value)}
                    rows={2}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tidak Suka</span>
                  <textarea
                    value={form.dislikes}
                    onChange={(e) => update('dislikes', e.target.value)}
                    rows={2}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Kemampuan</span>
                  <textarea
                    value={form.abilities}
                    onChange={(e) => update('abilities', e.target.value)}
                    rows={2}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Kelemahan</span>
                  <textarea
                    value={form.weaknesses}
                    onChange={(e) => update('weaknesses', e.target.value)}
                    rows={2}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Tag (pisahkan dengan koma)
                </span>
                <input
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="protagonis, cepat, lucu"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </label>

              {/* Custom fields */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    Kolom Buatan Sendiri ({form.customFields.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTplSave((v) => !v)}
                    className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 hover:underline"
                  >
                    <BookmarkPlus size={14} /> Simpan sebagai Template
                  </button>
                </div>

                {showTplSave && (
                  <div className="flex gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
                    <input
                      value={tplName}
                      onChange={(e) => setTplName(e.target.value)}
                      placeholder="Nama template…"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!tplName.trim()) return;
                        await saveTemplate({
                          id: uid('tpl'),
                          name: tplName.trim(),
                          description: `${form.customFields.length} kolom kustom`,
                          stats: form.stats,
                          customFields: form.customFields.map((cf) => ({
                            id: cf.defId,
                            label: cf.label,
                            type: cf.type,
                            max: cf.max,
                            unit: cf.unit,
                          })),
                          defaultFandomId: form.fandomId,
                        });
                        setTplName('');
                        setShowTplSave(false);
                        pushToast({ text: 'Template baru disimpan!', kind: 'success' });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Simpan
                    </button>
                  </div>
                )}

                {form.customFields.map((cf, i) => (
                  <div key={cf.defId} className="flex items-center gap-2">
                    <span className="w-28 text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                      {cf.label}
                    </span>
                    {cf.type === 'bar' ? (
                      <div className="flex-1 flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={cf.max || 100}
                          value={Number(cf.value) || 0}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              customFields: prev.customFields.map((x, idx) =>
                                idx === i ? { ...x, value: Number(e.target.value) } : x
                              ),
                            }))
                          }
                          className="flex-1 accent-emerald-600"
                        />
                        <span className="font-mono text-xs tabular-nums w-8 text-right">
                          {cf.value}
                        </span>
                      </div>
                    ) : (
                      <input
                        type={cf.type === 'number' ? 'number' : cf.type === 'date' ? 'date' : 'text'}
                        value={String(cf.value ?? '')}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            customFields: prev.customFields.map((x, idx) =>
                              idx === i ? { ...x, value: e.target.value } : x
                            ),
                          }))
                        }
                        className="flex-1 min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          customFields: prev.customFields.filter((_, idx) => idx !== i),
                        }))
                      }
                      className="p-2 text-rose-500"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}

                <div className="flex flex-wrap gap-2">
                  <input
                    value={newCfLabel}
                    onChange={(e) => setNewCfLabel(e.target.value)}
                    placeholder="Tambah kolom (mis. Senjata)"
                    className="flex-1 min-w-[140px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <select
                    value={newCfType}
                    onChange={(e) => setNewCfType(e.target.value as CustomFieldType)}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <option value="text">Teks</option>
                    <option value="number">Angka</option>
                    <option value="date">Tanggal</option>
                    <option value="bar">Bar</option>
                    <option value="select">Pilihan</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCfLabel.trim()) return;
                      setForm((prev) => ({
                        ...prev,
                        customFields: [
                          ...prev.customFields,
                          {
                            defId: uid('cf'),
                            label: newCfLabel.trim(),
                            type: newCfType,
                            value: newCfType === 'bar' ? 50 : '',
                            max: newCfType === 'bar' ? 100 : undefined,
                          },
                        ],
                      }));
                      setNewCfLabel('');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                  >
                    + Tambah
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: STATISTIK */}
          {step === 3 && (
            <div className="space-y-4 anim-fade-up">
              <div className="space-y-3">
                {form.stats.map((s: CharacterStat, idx) => (
                  <div key={s.id} className="flex items-center gap-3">
                    <span className="w-28 text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                      {s.label}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={s.value}
                      onChange={(e) => setStatVal(idx, Number(e.target.value))}
                      className="flex-1 accent-emerald-600"
                    />
                    <span className="w-9 text-right font-mono text-sm font-bold tabular-nums">
                      {s.value}
                    </span>
                    {form.stats.length > 3 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            stats: prev.stats.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-rose-500 p-1"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <input
                  value={newStatLabel}
                  onChange={(e) => setNewStatLabel(e.target.value)}
                  placeholder="Tambah statistik baru (mis. Sihir)"
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newStatLabel.trim()) return;
                    setForm((prev) => ({
                      ...prev,
                      stats: [
                        ...prev.stats,
                        { id: uid('st'), label: newStatLabel.trim(), value: 50 },
                      ],
                    }));
                    setNewStatLabel('');
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                >
                  + Tambah
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: CERITA */}
          {step === 4 && (
            <div className="space-y-4 anim-fade-up">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Kutipan Favorit
                </span>
                <input
                  value={form.quote}
                  onChange={(e) => update('quote', e.target.value)}
                  placeholder="Kalimat ikonik karakter ini…"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm italic"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Cerita / Latar Belakang
                </span>
                <textarea
                  value={form.story}
                  onChange={(e) => update('story', e.target.value)}
                  rows={6}
                  placeholder="Tulis kisah asal-usul, tujuan, atau momen paling berkesan…"
                  className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm leading-relaxed"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Catatan Pribadi
                </span>
                <textarea
                  value={form.notes}
                  onChange={(e) => update('notes', e.target.value)}
                  rows={3}
                  className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </label>
            </div>
          )}

          {/* Wizard Footer Nav */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold flex items-center gap-1 disabled:opacity-40"
            >
              <ChevronLeft size={16} /> Sebelumnya
            </button>
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                className="min-h-[44px] px-5 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center gap-1"
              >
                Lanjut <ChevronRight size={16} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                className="min-h-[44px] px-5 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center gap-1.5"
              >
                <Check size={16} /> Simpan Karakter
              </button>
            )}
          </div>
        </div>

        {/* Live Preview Card */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-2">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Pratinjau Langsung
          </div>
          <div className="rounded-3xl overflow-hidden bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div
              className="h-64 flex items-end justify-center pt-4 overflow-hidden"
              style={{
                background: `radial-gradient(circle at 50% 60%, ${hexWithAlpha(form.themeColor, 0.25)}, ${hexWithAlpha(form.themeColor, 0.05)})`,
              }}
            >
              <CharImage
                src={form.fullBodyUrl || form.avatarUrl}
                alt={form.name || 'Karakter Baru'}
                accent={form.themeColor}
                fit="contain"
                position="object-bottom"
                className="h-full w-full"
              />
            </div>
            <div className="p-5 space-y-2">
              <div className="text-xs font-semibold" style={{ color: form.themeColor }}>
                {activeFandom?.name || 'Karakter Orisinal'}
                {form.subCategory ? ` · ${form.subCategory}` : ''}
              </div>
              <div className="font-display font-extrabold text-xl text-slate-900 dark:text-white leading-tight">
                {form.name || 'Nama Karakter'}
              </div>
              {form.nickname && (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  “{form.nickname}”
                </div>
              )}
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                <span>{'★'.repeat(form.rating)}{'☆'.repeat(5 - form.rating)}</span>
                {form.heightCm && <span className="font-mono">{form.heightCm} cm</span>}
                {form.occupation && <span className="truncate">{form.occupation}</span>}
              </div>
              {form.quote && (
                <p className="text-xs italic text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800 line-clamp-2">
                  “{form.quote}”
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>

      {editorTarget && (
        <PhotoEditorModal
          src={editorTarget === 'fullbody' ? form.fullBodyUrl : form.avatarUrl}
          title={editorTarget === 'fullbody' ? 'Editor Full Body' : 'Editor Foto Wajah'}
          onClose={() => setEditorTarget(null)}
          onSave={async (dataUrl, removedBg) => {
            if (editorTarget === 'fullbody') {
              update('fullBodyUrl', dataUrl);
              if (removedBg) update('fullBodyTransparent', true);
            } else {
              update('avatarUrl', dataUrl);
            }
            setEditorTarget(null);
            pushToast({ text: 'Hasil edit foto diterapkan.', kind: 'success' });
          }}
        />
      )}
    </div>
  );
};
