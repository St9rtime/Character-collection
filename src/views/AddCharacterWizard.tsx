import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
import { Portal } from '../components/Portal';
import { extractDominantColor, hexWithAlpha, prepareUploadedImage } from '../lib/imageUtils';
import { uid } from '../lib/db';
import {
  DEFAULT_STATS,
  type Character,
  type CharacterStat,
  type CustomFieldType,
  type CustomFieldValue,
  type GalleryImage,
} from '../types';
import { CharImage, primeCharImageCache } from '../components/CharImage';
import { PhotoEditorModal } from '../components/PhotoEditorModal';
import { AnimatedTitle, JellySlider, useMotionPrefs } from '../components/TactileUI';
import { SPRING_BOUNCY, SPRING_LIQUID, SPRING_SNAP, burstStickerConfetti } from '../lib/motionPresets';
import { playClick, playPop, playSuccess } from '../lib/sound';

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
    themeColor: '#0047FF',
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
  const { isHemat, intensity } = useMotionPrefs();

  const [step, setStep] = useState(0);
  const [stepDir, setStepDir] = useState<1 | -1>(1);
  const [nameShake, setNameShake] = useState(0);
  const [form, setForm] = useState<Character>(() => makeEmptyChar());
  const [tagsInput, setTagsInput] = useState('');
  const [editorTarget, setEditorTarget] = useState<'avatar' | 'fullbody' | null>(null);
  const [newStatLabel, setNewStatLabel] = useState('');
  const [newCfLabel, setNewCfLabel] = useState('');
  const [newCfType, setNewCfType] = useState<CustomFieldType>('text');
  const [tplName, setTplName] = useState('');
  const [showTplSave, setShowTplSave] = useState(false);
  const [stickerSlap, setStickerSlap] = useState<{ name: string; color: string } | null>(null);

  const goStep = (next: number) => {
    const clamped = Math.max(0, Math.min(STEPS.length - 1, next));
    setStepDir(clamped >= step ? 1 : -1);
    setStep(clamped);
  };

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
    const { url, thumb420, thumb200, isPng } = await prepareUploadedImage(file);
    await primeCharImageCache(url, thumb420, thumb200);
    const color = await extractDominantColor(thumb200);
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
      const { url, thumb420, thumb200 } = await prepareUploadedImage(f);
      void primeCharImageCache(url, thumb420, thumb200);
      added.push({
        id: uid('gal'),
        url,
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
    playPop();
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      goStep(1);
      setNameShake((n) => n + 1);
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
    playSuccess();
    burstStickerConfetti(intensity, [
      finalChar.themeColor,
      '#0047FF',
      '#FF6B1A',
      '#2BB673',
      '#FFFFFF',
    ]);
    pushToast({
      text: editingCharId
        ? `${finalChar.name} berhasil diperbarui!`
        : `${finalChar.name} ditambahkan ke koleksi!`,
      kind: 'success',
    });
    if (!isHemat) {
      setStickerSlap({ name: finalChar.name, color: finalChar.themeColor });
      window.setTimeout(() => {
        setStickerSlap(null);
        openCharacter(finalChar.id);
      }, 600);
    } else {
      openCharacter(finalChar.id);
    }
  };

  const setStatVal = (idx: number, val: number) => {
    setForm((prev) => ({
      ...prev,
      stats: prev.stats.map((s, i) => (i === idx ? { ...s, value: val } : s)),
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <AnimatedTitle
          text={editingCharId ? `Edit ${form.name || 'karakter'}` : 'Tambah karakter'}
          accentColor={form.themeColor}
        />
        <div className="flex items-center gap-2">
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            onClick={handleSaveDraft}
            className="min-h-[42px] px-3.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-xs font-bold flex items-center gap-1.5"
          >
            <Save size={15} /> Simpan draf
          </motion.button>
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            onClick={handleSubmit}
            className="min-h-[42px] px-5 rounded-md bg-[#2BB673] hover:opacity-90 text-white text-sm font-bold flex items-center gap-1.5"
          >
            <Check size={16} /> {editingCharId ? 'Simpan' : 'Simpan karakter'}
          </motion.button>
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
              className="min-h-[38px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-xs font-bold text-[#111318] dark:text-white"
            >
              <option value="">Pakai template…</option>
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
              className="flex items-center gap-1.5 rounded-md bg-[#FF6B1A]/12 dark:bg-[#FF6B1A]/20 px-2.5 py-1.5 text-xs"
            >
              <FileText size={13} className="text-[#FF6B1A]" />
              <button
                onClick={() => {
                  setForm({ ...makeEmptyChar(), ...d.data } as Character);
                  setTagsInput((d.data.tags || []).join(', '));
                  setStep(d.step || 0);
                  pushToast({ text: `Draf "${d.label}" dimuat.`, kind: 'info' });
                }}
                className="font-bold text-[#111318] dark:text-white hover:underline"
              >
                Lanjutkan: {d.label}
              </button>
              <button
                onClick={() => deleteDraft(d.id)}
                className="text-[#111318]/50 dark:text-white/50 hover:text-rose-500 ml-1"
                aria-label="Hapus draf"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Stepper + Liquid Progress Fill */}
      <div className="space-y-0">
        <div className="flex gap-1.5 overflow-x-auto soft-scroll">
          {STEPS.map((label, i) => {
            const active = i === step;
            const done = i < step;
            return (
              <button
                key={label}
                onClick={() => {
                  playClick();
                  goStep(i);
                }}
                className={`min-h-[44px] px-3 sm:px-4 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-[#0047FF] dark:text-[#5B8CFF]'
                    : done
                    ? 'text-[#111318] dark:text-white'
                    : 'text-[#111318]/45 dark:text-white/45 hover:text-[#111318] dark:hover:text-white'
                }`}
              >
                <span className="tabular-nums mr-1.5">{i + 1}.</span>
                {label}
              </button>
            );
          })}
        </div>
        <div className="relative h-2 rounded-full bg-[#EEF1F5] dark:bg-[#1E2129] overflow-hidden">
          <motion.div
            className="absolute inset-y-0 left-0 w-full origin-left rounded-full"
            style={{
              background: `linear-gradient(90deg, #0047FF 0%, ${form.themeColor || '#2BB673'} 100%)`,
            }}
            initial={false}
            animate={{ scaleX: (step + 1) / STEPS.length }}
            transition={isHemat ? { duration: 0.14 } : SPRING_LIQUID}
          />
          {!isHemat && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 w-full rounded-full opacity-40"
              style={{
                background: 'linear-gradient(180deg, rgba(255,255,255,0.65) 0%, transparent 60%)',
              }}
            />
          )}
        </div>
      </div>

      {/* Main Split: Form + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-5">
          <AnimatePresence mode="wait" initial={false}>
          {/* STEP 0: FOTO */}
          {step === 0 && (
            <motion.div
              key="wiz-step-0"
              initial={isHemat ? { opacity: 0.8 } : { opacity: 0, x: stepDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={isHemat ? { opacity: 0.8 } : { opacity: 0, x: -stepDir * 20 }}
              transition={{ duration: isHemat ? 0.08 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {/* Full body */}
                <div className="space-y-2.5">
                  <div className="text-sm font-bold text-[#111318] dark:text-white">
                    Full body (PNG transparan disarankan)
                  </div>
                  <div className="relative h-64 rounded-lg bg-checker overflow-hidden flex items-center justify-center">
                    {form.fullBodyUrl ? (
                      <img
                        src={form.fullBodyUrl}
                        alt="Full body"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <div className="text-center text-xs text-[#111318]/55 dark:text-white/55 p-4">
                        <Upload size={26} className="mx-auto mb-2 opacity-60" />
                        Unggah gambar tubuh penuh untuk Studio Banding Tinggi
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <label className="flex-1 min-h-[42px] px-3 rounded-md bg-[#0047FF] hover:opacity-90 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                      <ImagePlus size={14} /> Pilih full body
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
                        className="min-h-[42px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-xs font-bold flex items-center gap-1"
                      >
                        <Edit3 size={14} /> Editor foto
                      </button>
                    )}
                  </div>
                </div>

                {/* Avatar */}
                <div className="space-y-2.5">
                  <div className="text-sm font-bold text-[#111318] dark:text-white">
                    Foto wajah / avatar
                  </div>
                  <div className="relative h-64 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] overflow-hidden flex items-center justify-center">
                    {form.avatarUrl ? (
                      <img
                        src={form.avatarUrl}
                        alt="Avatar"
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="text-center text-xs text-[#111318]/55 dark:text-white/55 p-4">
                        <Upload size={26} className="mx-auto mb-2 opacity-60" />
                        Opsional — otomatis memakai full body jika kosong
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <label className="flex-1 min-h-[42px] px-3 rounded-md bg-[#111318] dark:bg-white text-white dark:text-[#111318] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                      <ImagePlus size={14} /> Pilih wajah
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
                        className="min-h-[42px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-xs font-bold flex items-center gap-1"
                      >
                        <Edit3 size={14} /> Edit
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Theme Color */}
              <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#111318]/10 dark:border-white/10">
                <span className="text-sm font-bold text-[#111318] dark:text-white">
                  Warna tema karakter
                </span>
                <input
                  type="color"
                  value={form.themeColor}
                  onChange={(e) => update('themeColor', e.target.value)}
                  className="w-10 h-10 rounded-md border-0 bg-transparent cursor-pointer"
                />
                <span className="text-xs font-semibold tabular-nums uppercase text-[#111318]/55 dark:text-white/55">
                  {form.themeColor}
                </span>
                {(form.fullBodyUrl || form.avatarUrl) && (
                  <button
                    type="button"
                    onClick={async () => {
                      const c = await extractDominantColor(form.fullBodyUrl || form.avatarUrl);
                      update('themeColor', c);
                      pushToast({ text: `Warna dominan terdeteksi: ${c}`, kind: 'info' });
                    }}
                    className="ml-auto px-3 py-2 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-xs font-bold flex items-center gap-1.5"
                  >
                    <Wand2 size={14} /> Deteksi warna otomatis
                  </button>
                )}
              </div>

              {/* Bulk gallery upload */}
              <div className="space-y-3 pt-4 border-t border-[#111318]/10 dark:border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#111318] dark:text-white">
                    Galeri tambahan ({form.gallery.length})
                  </span>
                  <label className="px-3 py-2 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-xs font-bold cursor-pointer flex items-center gap-1.5">
                    <Plus size={14} /> Impor banyak foto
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
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
                    {form.gallery.map((g, idx) => (
                      <div key={g.id} className="relative aspect-square rounded-md overflow-hidden bg-[#EEF1F5] dark:bg-[#1E2129]">
                        <img src={g.url} alt={g.caption} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              gallery: prev.gallery.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute top-1 right-1 w-5 h-5 rounded-md bg-black/75 text-white text-xs flex items-center justify-center"
                          aria-label="Hapus foto"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* STEP 1: IDENTITAS */}
          {step === 1 && (
            <motion.div
              key="wiz-step-1"
              initial={isHemat ? { opacity: 0.8 } : { opacity: 0, x: stepDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={isHemat ? { opacity: 0.8 } : { opacity: 0, x: -stepDir * 20 }}
              transition={{ duration: isHemat ? 0.08 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">
                    Nama lengkap *
                  </span>
                  <input
                    key={`wiz-name-${nameShake}`}
                    value={form.name}
                    onChange={(e) => update('name', e.target.value)}
                    placeholder="Mis. Aria Pratama"
                    className={`w-full min-h-[42px] px-3.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] border border-transparent input-glow text-sm text-[#111318] dark:text-white placeholder:text-[#111318]/35 dark:placeholder:text-white/35 ${
                      nameShake > 0 && !form.name.trim() ? 'input-shake' : ''
                    }`}
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Julukan</span>
                  <input
                    value={form.nickname}
                    onChange={(e) => update('nickname', e.target.value)}
                    placeholder="Mis. Penjaga Senja"
                    className="w-full min-h-[42px] px-3.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] border border-transparent input-glow text-sm text-[#111318] dark:text-white placeholder:text-[#111318]/35 dark:placeholder:text-white/35"
                  />
                </label>
              </div>

              {duplicateMatch && (
                <div className="p-3 rounded-md bg-[#FF6B1A]/12 dark:bg-[#FF6B1A]/20 flex items-center gap-2.5 text-xs text-[#111318] dark:text-white">
                  <AlertTriangle size={16} className="shrink-0 text-[#FF6B1A]" />
                  <span>
                    Peringatan duplikat: karakter bernama <strong>{duplicateMatch.name}</strong> sudah ada di koleksimu.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">
                    Fandom / universe
                  </span>
                  <select
                    value={form.fandomId}
                    onChange={(e) => handleFandomChange(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  >
                    {fandoms.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">
                    Sub-kategori (season/faksi/tim)
                  </span>
                  <input
                    list="subcat-list"
                    value={form.subCategory}
                    onChange={(e) => update('subCategory', e.target.value)}
                    placeholder="Pilih atau ketik…"
                    className="w-full min-h-[42px] px-3.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white placeholder:text-[#111318]/35 dark:placeholder:text-white/35"
                  />
                  <datalist id="subcat-list">
                    {(activeFandom?.subCategories || []).map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Asal</span>
                  <input
                    value={form.origin}
                    onChange={(e) => update('origin', e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Sumber</span>
                  <input
                    value={form.source}
                    onChange={(e) => update('source', e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Gender</span>
                  <input
                    value={form.gender}
                    onChange={(e) => update('gender', e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Umur</span>
                  <input
                    value={form.age}
                    onChange={(e) => update('age', e.target.value)}
                    placeholder="Mis. 20 tahun"
                    className="w-full min-h-[42px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white placeholder:text-[#111318]/35 dark:placeholder:text-white/35"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Ulang tahun</span>
                  <input
                    value={form.birthday}
                    onChange={(e) => update('birthday', e.target.value)}
                    placeholder="Mis. 12 Mei"
                    className="w-full min-h-[42px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white placeholder:text-[#111318]/35 dark:placeholder:text-white/35"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Tinggi (cm)</span>
                  <input
                    type="number"
                    min={10}
                    max={1500}
                    value={form.heightCm ?? ''}
                    onChange={(e) =>
                      update('heightCm', e.target.value ? Number(e.target.value) : null)
                    }
                    placeholder="170"
                    className="w-full min-h-[42px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm tabular-nums text-[#111318] dark:text-white placeholder:text-[#111318]/35 dark:placeholder:text-white/35"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Berat</span>
                  <input
                    value={form.weight}
                    onChange={(e) => update('weight', e.target.value)}
                    placeholder="60 kg"
                    className="w-full min-h-[42px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white placeholder:text-[#111318]/35 dark:placeholder:text-white/35"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Ras</span>
                  <input
                    value={form.race}
                    onChange={(e) => update('race', e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Pekerjaan</span>
                  <input
                    value={form.occupation}
                    onChange={(e) => update('occupation', e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">
                    Tanggal ditemukan
                  </span>
                  <input
                    type="date"
                    value={form.discoveredAt}
                    onChange={(e) => update('discoveredAt', e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  />
                </label>
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65 block">
                    Rating
                  </span>
                  <div className="flex items-center gap-1 min-h-[42px]">
                    {[1, 2, 3, 4, 5].map((n) => {
                      const filled = n <= form.rating;
                      return (
                        <motion.button
                          key={n}
                          type="button"
                          whileTap={isHemat ? undefined : { scale: 0.8 }}
                          animate={
                            filled && !isHemat
                              ? { scale: 1.08, rotate: 0 }
                              : { scale: 1, rotate: 0 }
                          }
                          transition={
                            isHemat
                              ? { duration: 0.08 }
                              : { ...SPRING_BOUNCY, delay: filled ? n * 0.035 : 0 }
                          }
                          onClick={() => {
                            playPop();
                            update('rating', n);
                          }}
                          className="p-1.5"
                        >
                          <Star
                            size={22}
                            className={filled ? 'text-[#FF6B1A]' : 'text-[#111318]/20 dark:text-white/20'}
                            fill={filled ? 'currentColor' : 'none'}
                          />
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP 2: SIFAT & KOLOM KUSTOM */}
          {step === 2 && (
            <motion.div
              key="wiz-step-2"
              initial={isHemat ? { opacity: 0.8 } : { opacity: 0, x: stepDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={isHemat ? { opacity: 0.8 } : { opacity: 0, x: -stepDir * 20 }}
              transition={{ duration: isHemat ? 0.08 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Kepribadian</span>
                  <textarea
                    value={form.personality}
                    onChange={(e) => update('personality', e.target.value)}
                    rows={2}
                    className="w-full p-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Suka</span>
                  <textarea
                    value={form.likes}
                    onChange={(e) => update('likes', e.target.value)}
                    rows={2}
                    className="w-full p-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Tidak suka</span>
                  <textarea
                    value={form.dislikes}
                    onChange={(e) => update('dislikes', e.target.value)}
                    rows={2}
                    className="w-full p-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Kemampuan</span>
                  <textarea
                    value={form.abilities}
                    onChange={(e) => update('abilities', e.target.value)}
                    rows={2}
                    className="w-full p-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">Kelemahan</span>
                  <textarea
                    value={form.weaknesses}
                    onChange={(e) => update('weaknesses', e.target.value)}
                    rows={2}
                    className="w-full p-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">
                  Tag (pisahkan dengan koma)
                </span>
                <input
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="protagonis, cepat, lucu"
                  className="w-full min-h-[42px] px-3.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white placeholder:text-[#111318]/35 dark:placeholder:text-white/35"
                />
              </label>

              {/* Custom fields */}
              <div className="pt-4 border-t border-[#111318]/10 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#111318] dark:text-white">
                    Kolom buatan sendiri ({form.customFields.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTplSave((v) => !v)}
                    className="text-xs font-bold text-[#0047FF] dark:text-[#5B8CFF] flex items-center gap-1 hover:underline"
                  >
                    <BookmarkPlus size={14} /> Simpan sebagai template
                  </button>
                </div>

                {showTplSave && (
                  <div className="flex gap-2 p-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129]">
                    <input
                      value={tplName}
                      onChange={(e) => setTplName(e.target.value)}
                      placeholder="Nama template…"
                      className="flex-1 px-3 py-1.5 rounded-md bg-white dark:bg-[#14161B] text-xs text-[#111318] dark:text-white"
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
                      className="px-3 py-1.5 rounded-md bg-[#2BB673] text-white text-xs font-bold"
                    >
                      Simpan
                    </button>
                  </div>
                )}

                {form.customFields.map((cf, i) => (
                  <div key={cf.defId} className="flex items-center gap-2">
                    <span className="w-28 text-xs font-bold text-[#111318]/70 dark:text-white/70 truncate">
                      {cf.label}
                    </span>
                    {cf.type === 'bar' ? (
                      <JellySlider
                        className="flex-1"
                        min={0}
                        max={cf.max || 100}
                        value={Number(cf.value) || 0}
                        formatValue={(v) => String(v)}
                        accentColor={form.themeColor || '#0047FF'}
                        onChange={(num) =>
                          setForm((prev) => ({
                            ...prev,
                            customFields: prev.customFields.map((x, idx) =>
                              idx === i ? { ...x, value: num } : x
                            ),
                          }))
                        }
                      />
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
                        className="flex-1 min-h-[38px] px-3 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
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
                    className="flex-1 min-w-[140px] px-3 py-2 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-xs text-[#111318] dark:text-white placeholder:text-[#111318]/40 dark:placeholder:text-white/40"
                  />
                  <select
                    value={newCfType}
                    onChange={(e) => setNewCfType(e.target.value as CustomFieldType)}
                    className="px-3 py-2 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-xs text-[#111318] dark:text-white"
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
                    className="px-3.5 py-2 rounded-md bg-[#111318] dark:bg-white text-white dark:text-[#111318] text-xs font-bold"
                  >
                    Tambah
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP 3: STATISTIK */}
          {step === 3 && (
            <motion.div
              key="wiz-step-3"
              initial={isHemat ? { opacity: 0.8 } : { opacity: 0, x: stepDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={isHemat ? { opacity: 0.8 } : { opacity: 0, x: -stepDir * 20 }}
              transition={{ duration: isHemat ? 0.08 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              <div className="space-y-3">
                {form.stats.map((s: CharacterStat, idx) => (
                  <div key={s.id} className="flex items-center gap-3">
                    <JellySlider
                      className="flex-1"
                      label={s.label}
                      min={0}
                      max={100}
                      value={s.value}
                      formatValue={(v) => String(v)}
                      accentColor={form.themeColor || '#0047FF'}
                      onChange={(num) => setStatVal(idx, num)}
                    />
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
              <div className="flex gap-2 pt-4 border-t border-[#111318]/10 dark:border-white/10">
                <input
                  value={newStatLabel}
                  onChange={(e) => setNewStatLabel(e.target.value)}
                  placeholder="Tambah statistik baru (mis. Sihir)"
                  className="flex-1 px-3 py-2 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white placeholder:text-[#111318]/40 dark:placeholder:text-white/40"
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
                  className="px-4 py-2 rounded-md bg-[#0047FF] text-white text-xs font-bold"
                >
                  Tambah
                </button>
              </div>
            </motion.div>
          )}

          {/* STEP 4: CERITA */}
          {step === 4 && (
            <motion.div
              key="wiz-step-4"
              initial={isHemat ? { opacity: 0.8 } : { opacity: 0, x: stepDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={isHemat ? { opacity: 0.8 } : { opacity: 0, x: -stepDir * 20 }}
              transition={{ duration: isHemat ? 0.08 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">
                  Kutipan favorit
                </span>
                <input
                  value={form.quote}
                  onChange={(e) => update('quote', e.target.value)}
                  placeholder="Kalimat ikonik karakter ini…"
                  className="w-full min-h-[42px] px-3.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white placeholder:text-[#111318]/35 dark:placeholder:text-white/35"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">
                  Cerita / latar belakang
                </span>
                <textarea
                  value={form.story}
                  onChange={(e) => update('story', e.target.value)}
                  rows={6}
                  placeholder="Tulis kisah asal-usul, tujuan, atau momen paling berkesan…"
                  className="w-full p-3.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm leading-relaxed text-[#111318] dark:text-white placeholder:text-[#111318]/35 dark:placeholder:text-white/35"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#111318]/65 dark:text-white/65">
                  Catatan pribadi
                </span>
                <textarea
                  value={form.notes}
                  onChange={(e) => update('notes', e.target.value)}
                  rows={3}
                  className="w-full p-3.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm text-[#111318] dark:text-white"
                />
              </label>
            </motion.div>
          )}
          </AnimatePresence>

          {/* Wizard Footer Nav */}
          <div className="flex items-center justify-between pt-5 border-t border-[#111318]/10 dark:border-white/10">
            <motion.button
              type="button"
              whileTap={isHemat ? undefined : { scale: 0.96 }}
              transition={SPRING_SNAP}
              disabled={step === 0}
              onClick={() => goStep(step - 1)}
              className="min-h-[44px] px-4 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm font-bold flex items-center gap-1 disabled:opacity-40"
            >
              <ChevronLeft size={16} /> Sebelumnya
            </motion.button>
            {step < STEPS.length - 1 ? (
              <motion.button
                type="button"
                whileTap={isHemat ? undefined : { scale: 0.96 }}
                transition={SPRING_SNAP}
                onClick={() => goStep(step + 1)}
                className="min-h-[44px] px-5 rounded-md bg-[#0047FF] hover:opacity-90 text-white text-sm font-bold flex items-center gap-1"
              >
                Lanjut <ChevronRight size={16} />
              </motion.button>
            ) : (
              <motion.button
                type="button"
                whileTap={isHemat ? undefined : { scale: 0.96 }}
                transition={SPRING_SNAP}
                onClick={handleSubmit}
                className="min-h-[44px] px-5 rounded-md bg-[#2BB673] hover:opacity-90 text-white text-sm font-bold flex items-center gap-1.5"
              >
                <Check size={16} /> Simpan karakter
              </motion.button>
            )}
          </div>
        </div>

        {/* Live Preview Magazine Plate */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-2.5">
          <div className="text-xs font-bold text-[#111318]/55 dark:text-white/55">
            Pratinjau langsung
          </div>
          <div className="rounded-lg overflow-hidden bg-[#EEF1F5] dark:bg-[#1E2129]">
            <div
              className="h-72 flex items-end justify-center pt-5 overflow-hidden"
              style={{ backgroundColor: form.themeColor }}
            >
              <CharImage
                src={form.fullBodyUrl || form.avatarUrl}
                alt={form.name.trim() || 'Nama karakter'}
                accent={form.themeColor}
                fit="contain"
                position="object-bottom"
                transparentBg
                fallbackOnAccent
                className="h-full w-full"
              />
            </div>
            <div className="p-5 space-y-1.5">
              <div className="text-xs font-bold" style={{ color: form.themeColor }}>
                {activeFandom?.name || 'Karakter Orisinal'}
                {form.subCategory ? ` — ${form.subCategory}` : ''}
              </div>
              <div className="font-display font-extrabold text-2xl tracking-tight text-[#111318] dark:text-white leading-tight">
                {form.name || 'Nama karakter'}
              </div>
              {form.nickname && (
                <div className="text-xs font-semibold text-[#111318]/65 dark:text-white/65">
                  {form.nickname}
                </div>
              )}
              <div className="flex items-center gap-3 text-xs text-[#111318]/60 dark:text-white/60 pt-1 tabular-nums">
                <span className="text-[#FF6B1A]">{'★'.repeat(form.rating)}{'☆'.repeat(5 - form.rating)}</span>
                {form.heightCm && <span>{form.heightCm} cm</span>}
              </div>
              {form.quote && (
                <p className="text-xs text-[#111318]/65 dark:text-white/65 pt-2 border-t border-[#111318]/10 dark:border-white/10 line-clamp-2">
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
      <Portal>
        <AnimatePresence>
          {stickerSlap && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[90] pointer-events-none flex items-center justify-center p-4 bg-black/25"
            >
              <motion.div
                initial={{ scale: 2.1, rotate: -14, opacity: 0 }}
                animate={{ scale: 1, rotate: -4, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                transition={SPRING_BOUNCY}
                className="px-7 py-4 rounded-2xl border-4 border-white text-white shadow-2xl text-center"
                style={{ backgroundColor: stickerSlap.color }}
              >
                <div className="text-xs font-extrabold uppercase tracking-wider opacity-90">
                  Stiker menempel ke album!
                </div>
                <div className="font-display font-extrabold text-2xl sm:text-3xl mt-0.5">
                  {stickerSlap.name}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </Portal>
    </div>
  );
};
