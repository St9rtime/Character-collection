import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import {
  AnimatedTitle,
  EmptyStateIllustration,
  JellySlider,
  JellySwitch,
  TactileButton,
  useMotionPrefs,
} from '../components/TactileUI';
import { SPRING_GLASS, SPRING_LIQUID, getIntensityTransition } from '../lib/motionPresets';
import { playPop, playSuccess, playToggle } from '../lib/sound';
import {
  buildExportPayload,
  estimateExportBytes,
  exportCharacterCardDownload,
  exportCompressedTxt,
  exportToPdf,
  exportToZip,
  formatCSV,
  formatPlainText,
  parseImportInput,
  parseZipImport,
  type ExportFormat,
} from '../lib/exportImport';
import { downloadBlob, formatBytes } from '../lib/imageUtils';
import { MENU_META, type ExportPayload, type MotionIntensity } from '../types';

type SettingsTab = 'umum' | 'ekspor' | 'template' | 'sampah';
const SETTINGS_TABS: SettingsTab[] = ['ekspor', 'umum', 'template', 'sampah'];

export const SettingsView: React.FC = () => {
  const {
    characters,
    trashedCharacters,
    fandoms,
    relationships,
    folders,
    templates,
    settings,
    updateSettings,
    restoreCharacter,
    deleteCharacterPermanently,
    emptyTrash,
    deleteTemplate,
    importPayload,
    resetLayoutDefaults,
    resetAllData,
    logActivity,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<SettingsTab>('ekspor');
  const [tabDir, setTabDir] = useState(1);
  const { intensity, isHemat } = useMotionPrefs();

  const switchTab = (next: SettingsTab) => {
    const prevIdx = SETTINGS_TABS.indexOf(tab);
    const nextIdx = SETTINGS_TABS.indexOf(next);
    setTabDir(nextIdx >= prevIdx ? 1 : -1);
    playPop();
    setTab(next);
  };

  // --- EXPORT STATE ---
  const [scope, setScope] = useState<'all' | 'fandom' | 'multi' | 'single'>('all');
  const [scopeFandomId, setScopeFandomId] = useState(fandoms[0]?.id || 'original');
  const [scopeCharId, setScopeCharId] = useState(characters[0]?.id || '');
  const [scopeMultiIds, setScopeMultiIds] = useState<string[]>([]);
  const [format, setFormat] = useState<ExportFormat>('gztxt');
  const [includeImages, setIncludeImages] = useState(true);
  const [imgQuality, setImgQuality] = useState(0.75);
  const [imgMaxDim, setImgMaxDim] = useState(720);
  const [busyExport, setBusyExport] = useState(false);
  const [generatedTxt, setGeneratedTxt] = useState('');

  // --- IMPORT STATE ---
  const [pasteInput, setPasteInput] = useState('');
  const [previewPayload, setPreviewPayload] = useState<ExportPayload | null>(null);
  const [importStrategy, setImportStrategy] = useState<'merge' | 'overwrite' | 'skip'>('merge');

  const exportChars = useMemo(() => {
    if (scope === 'single') return characters.filter((c) => c.id === scopeCharId);
    if (scope === 'fandom') return characters.filter((c) => c.fandomId === scopeFandomId);
    if (scope === 'multi') return characters.filter((c) => scopeMultiIds.includes(c.id));
    return characters;
  }, [scope, scopeCharId, scopeFandomId, scopeMultiIds, characters]);

  const estimatedBytes = useMemo(
    () => estimateExportBytes(exportChars, includeImages, imgQuality, format),
    [exportChars, includeImages, imgQuality, format]
  );

  const duplicateCount = useMemo(() => {
    if (!previewPayload) return 0;
    const ids = new Set(characters.map((c) => c.id));
    const names = new Set(characters.map((c) => c.name.trim().toLowerCase()));
    return previewPayload.characters.filter(
      (c) => ids.has(c.id) || names.has(c.name.trim().toLowerCase())
    ).length;
  }, [previewPayload, characters]);

  const runExport = async (action: 'download' | 'copy') => {
    if (!exportChars.length) {
      pushToast({ text: 'Pilih minimal 1 karakter untuk diekspor.', kind: 'warning' });
      return;
    }
    setBusyExport(true);
    try {
      const fandomMap = new Map(fandoms.map((f) => [f.id, f]));
      const scopeLabel =
        scope === 'all'
          ? 'Semua Koleksi'
          : scope === 'fandom'
          ? fandomMap.get(scopeFandomId)?.name || 'Fandom'
          : scope === 'single'
          ? exportChars[0].name
          : `${exportChars.length} Karakter`;

      if (format === 'png') {
        for (const c of exportChars) {
          await exportCharacterCardDownload(c, fandomMap.get(c.fandomId));
        }
        await logActivity(`Mengekspor ${exportChars.length} kartu PNG`, 'export');
        pushToast({ text: `${exportChars.length} kartu PNG diunduh.`, kind: 'success' });
        return;
      }

      if (format === 'txt') {
        const txt = formatPlainText(exportChars, fandomMap);
        setGeneratedTxt(txt);
        if (action === 'copy') {
          await navigator.clipboard.writeText(txt);
          pushToast({ text: 'Teks biasa disalin ke clipboard!', kind: 'success' });
        } else {
          downloadBlob(new Blob([txt], { type: 'text/plain;charset=utf-8' }), `koleksi-karakter.txt`);
        }
        await logActivity(`Mengekspor ${exportChars.length} karakter ke .txt biasa`, 'export');
        return;
      }

      if (format === 'csv') {
        const csv = formatCSV(exportChars, fandomMap);
        if (action === 'copy') {
          await navigator.clipboard.writeText(csv);
          pushToast({ text: 'CSV disalin!', kind: 'success' });
        } else {
          downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `koleksi-karakter.csv`);
        }
        await logActivity(`Mengekspor ${exportChars.length} karakter ke CSV`, 'export');
        return;
      }

      if (format === 'pdf') {
        await exportToPdf(exportChars, fandomMap, `koleksi-karakter.pdf`);
        await logActivity(`Mengekspor ${exportChars.length} karakter ke PDF`, 'export');
        pushToast({ text: 'File PDF diunduh!', kind: 'success' });
        return;
      }

      const payload = await buildExportPayload({
        characters: exportChars,
        fandoms,
        relationships,
        folders,
        templates,
        includeImages,
        imageMaxDim: imgMaxDim,
        imageQuality: imgQuality,
        scope: scopeLabel,
      });

      if (format === 'zip') {
        await exportToZip(payload, `koleksi-karakter.zip`);
        await logActivity(`Mengekspor ${exportChars.length} karakter ke ZIP`, 'export');
        pushToast({ text: 'File ZIP berhasil diunduh!', kind: 'success' });
        return;
      }

      if (format === 'json') {
        const json = JSON.stringify(payload, null, 2);
        if (action === 'copy') {
          await navigator.clipboard.writeText(json);
          pushToast({ text: 'JSON disalin ke clipboard!', kind: 'success' });
        } else {
          downloadBlob(new Blob([json], { type: 'application/json' }), `koleksi-karakter.json`);
        }
        await logActivity(`Mengekspor ${exportChars.length} karakter ke JSON`, 'export');
        return;
      }

      // Default: gzip + Base64 .txt
      const compressed = await exportCompressedTxt(payload);
      setGeneratedTxt(compressed);
      if (action === 'copy') {
        await navigator.clipboard.writeText(compressed);
        pushToast({ text: `Kode terkompres disalin (${formatBytes(compressed.length)})!`, kind: 'success' });
      } else {
        downloadBlob(
          new Blob([compressed], { type: 'text/plain;charset=utf-8' }),
          `koleksi-terkompres.txt`
        );
        pushToast({ text: `File .txt terkompres diunduh (${formatBytes(compressed.length)})!`, kind: 'success' });
      }
      await logActivity(`Mengekspor ${exportChars.length} karakter ke .txt terkompres`, 'export');
    } catch (err) {
      console.error(err);
      pushToast({ text: 'Gagal mengekspor data.', kind: 'error' });
    } finally {
      setBusyExport(false);
    }
  };

  const handleImportFile = async (file?: File) => {
    if (!file) return;
    try {
      const payload = file.name.toLowerCase().endsWith('.zip')
        ? await parseZipImport(file)
        : await parseImportInput(await file.text());
      setPreviewPayload(payload);
      pushToast({ text: 'File terbaca! Periksa pratinjau sebelum impor.', kind: 'info' });
    } catch (err) {
      pushToast({ text: (err as Error).message || 'Gagal membaca file impor.', kind: 'error' });
    }
  };

  const handleMoveMenu = (idx: number, dir: -1 | 1) => {
    const sorted = [...settings.menuPreferences].sort((a, b) => a.order - b.order);
    const target = idx + dir;
    if (target < 0 || target >= sorted.length) return;
    [sorted[idx], sorted[target]] = [sorted[target], sorted[idx]];
    updateSettings({
      menuPreferences: sorted.map((m, i) => ({ ...m, order: i })),
    });
  };

  const handleMoveWidget = (idx: number, dir: -1 | 1) => {
    const sorted = [...settings.widgetPreferences].sort((a, b) => a.order - b.order);
    const target = idx + dir;
    if (target < 0 || target >= sorted.length) return;
    [sorted[idx], sorted[target]] = [sorted[target], sorted[idx]];
    updateSettings({
      widgetPreferences: sorted.map((w, i) => ({ ...w, order: i })),
    });
  };

  return (
    <div className="space-y-6 pb-8">
      <AnimatedTitle text="Pengaturan" accentColor="#0047FF" />

      {/* Tabs: 2x2 grid on narrow phones so "Tempat sampah" is never clipped */}
      <LayoutGroup id="settings-tabs">
        <div className="relative isolate grid grid-cols-2 sm:flex sm:flex-wrap gap-1 p-1 rounded-2xl kk-glass-control">
          {([
            ['ekspor', 'Ekspor & impor'],
            ['umum', 'Tema & menu'],
            ['template', `Template (${templates.length})`],
            ['sampah', `Sampah (${trashedCharacters.length})`],
          ] as [SettingsTab, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => switchTab(id)}
              className={`relative min-h-[42px] px-2.5 sm:px-4 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-colors ${
                tab === id
                  ? 'text-[#0047FF] dark:text-white'
                  : 'text-[#111318]/65 dark:text-white/65 hover:text-[#111318] dark:hover:text-white'
              }`}
            >
              {tab === id && (
                <motion.span
                  layoutId="settings-tab-pill"
                  transition={getIntensityTransition(intensity, SPRING_GLASS)}
                  className="absolute inset-0 z-0 pointer-events-none rounded-xl bg-white dark:bg-[#0047FF] liquid-drop-pill"
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          ))}
        </div>
      </LayoutGroup>

      <motion.div
        key={tab}
        initial={isHemat ? false : { opacity: 1, x: tabDir * 14 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: isHemat ? 0.08 : 0.18, ease: [0.22, 1, 0.36, 1] }}
      >
      {/* TAB: EKSPOR & IMPOR FLEKSIBEL */}
      {tab === 'ekspor' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* EXPORT */}
          <section className="rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] p-6 space-y-4">
            <h2 className="font-display font-extrabold text-xl text-[#111318] dark:text-white">Ekspor data</h2>

            <div className="space-y-2">
              <span className="text-xs font-bold text-[#111318]/60 dark:text-white/60">Pilih cakupan</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {([
                  ['all', 'Semua'],
                  ['fandom', '1 Fandom'],
                  ['single', '1 Karakter'],
                  ['multi', 'Beberapa'],
                ] as const).map(([sc, lbl]) => (
                  <button
                    key={sc}
                    onClick={() => setScope(sc)}
                    className={`min-h-[38px] rounded-md text-xs font-bold ${
                      scope === sc ? 'bg-[#0047FF] text-white' : 'bg-white dark:bg-[#14161B] text-[#111318] dark:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {scope === 'fandom' && (
                <select
                  value={scopeFandomId}
                  onChange={(e) => setScopeFandomId(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-md bg-white dark:bg-[#14161B] text-sm text-[#111318] dark:text-white"
                >
                  {fandoms.map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              )}

              {scope === 'single' && (
                <select
                  value={scopeCharId}
                  onChange={(e) => setScopeCharId(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-md bg-white dark:bg-[#14161B] text-sm text-[#111318] dark:text-white"
                >
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}

              {scope === 'multi' && (
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-2 rounded-md bg-white dark:bg-[#14161B]">
                  {characters.map((c) => {
                    const sel = scopeMultiIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        onClick={() =>
                          setScopeMultiIds((p) => (sel ? p.filter((x) => x !== c.id) : [...p, c.id]))
                        }
                        className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                          sel ? 'bg-[#0047FF] text-white' : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white'
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#111318]/60 dark:text-white/60">Format file</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ExportFormat)}
                className="w-full min-h-[42px] px-3 rounded-md bg-white dark:bg-[#14161B] text-sm font-bold text-[#111318] dark:text-white"
              >
                <option value="gztxt">.txt Terkompres (gzip + Base64)</option>
                <option value="txt">.txt Biasa (Mudah dibaca)</option>
                <option value="json">JSON (Cadangan lengkap)</option>
                <option value="csv">CSV (Tabel spreadsheet)</option>
                <option value="zip">ZIP (Data + foto asli)</option>
                <option value="pdf">PDF (Album cetak)</option>
                <option value="png">Kartu PNG karakter</option>
              </select>
            </div>

            {['gztxt', 'json', 'zip'].includes(format) && (
              <div className="space-y-3 p-3.5 rounded-md bg-white dark:bg-[#14161B]">
                <label className="flex items-center justify-between text-sm font-bold cursor-pointer">
                  <span>Sertakan foto</span>
                  <input
                    type="checkbox"
                    checked={includeImages}
                    onChange={(e) => setIncludeImages(e.target.checked)}
                    className="w-4 h-4 accent-[#0047FF]"
                  />
                </label>
                {includeImages && (
                  <>
                    <JellySlider
                      label="Kualitas kompresi foto"
                      min={0.3}
                      max={0.95}
                      step={0.05}
                      value={imgQuality}
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={setImgQuality}
                    />
                    <JellySlider
                      label="Resolusi maksimum"
                      min={320}
                      max={1200}
                      step={80}
                      value={imgMaxDim}
                      formatValue={(v) => `${v}px`}
                      onChange={setImgMaxDim}
                    />
                  </>
                )}
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-[#111318]/60 dark:text-white/60 px-1 tabular-nums">
              <span>{exportChars.length} karakter dipilih</span>
              <span>
                Perkiraan: <strong className="text-[#111318] dark:text-white">{formatBytes(estimatedBytes)}</strong>
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                disabled={busyExport}
                onClick={() => runExport('download')}
                className="flex-1 min-h-[44px] px-4 rounded-md bg-[#2BB673] hover:opacity-90 text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Download size={16} /> {busyExport ? 'Memproses…' : 'Unduh file'}
              </button>
              {['gztxt', 'txt', 'json', 'csv'].includes(format) && (
                <button
                  disabled={busyExport}
                  onClick={() => runExport('copy')}
                  className="min-h-[44px] px-4 rounded-md bg-[#111318] dark:bg-white text-white dark:text-[#111318] text-sm font-bold flex items-center gap-1.5"
                >
                  <Copy size={15} /> Salin
                </button>
              )}
            </div>

            {generatedTxt && (
              <textarea
                readOnly
                value={generatedTxt}
                rows={4}
                className="w-full p-3 rounded-md bg-white dark:bg-[#14161B] font-mono text-[11px] text-[#111318] dark:text-white"
              />
            )}
          </section>

          {/* IMPORT */}
          <section className="rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] p-6 space-y-4">
            <h2 className="font-display font-extrabold text-xl text-[#111318] dark:text-white">Impor & restore</h2>

            <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-md border-2 border-dashed border-[#111318]/20 dark:border-white/20 cursor-pointer hover:bg-white/60 dark:hover:bg-[#14161B]/60 text-center">
              <Upload size={24} className="text-[#111318]/50 dark:text-white/50" />
              <span className="text-sm font-bold text-[#111318] dark:text-white">Pilih file backup (.txt, .json, .zip)</span>
              <span className="text-xs text-[#111318]/55 dark:text-white/55">Mendukung gzip Base64 .txt dan arsip ZIP</span>
              <input
                type="file"
                accept=".txt,.json,.zip"
                className="hidden"
                onChange={(e) => handleImportFile(e.target.files?.[0])}
              />
            </label>

            <div className="space-y-2">
              <span className="text-xs font-bold text-[#111318]/60 dark:text-white/60">
                Atau tempel kode .txt terkompres / JSON
              </span>
              <textarea
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                rows={4}
                placeholder="Tempel teks KKGZ1:... atau JSON di sini"
                className="input-glow w-full p-3 rounded-md bg-white dark:bg-[#14161B] font-mono text-xs text-[#111318] dark:text-white"
              />
              <button
                onClick={async () => {
                  try {
                    const p = await parseImportInput(pasteInput);
                    setPreviewPayload(p);
                    pushToast({ text: 'Pratinjau siap!', kind: 'info' });
                  } catch (err) {
                    pushToast({ text: (err as Error).message || 'Kode tidak valid.', kind: 'error' });
                  }
                }}
                disabled={!pasteInput.trim()}
                className="w-full min-h-[42px] rounded-md bg-[#111318] dark:bg-white text-white dark:text-[#111318] text-sm font-bold disabled:opacity-40"
              >
                Pratinjau data impor
              </button>
            </div>

            {previewPayload && (
              <div className="p-4 rounded-md bg-white dark:bg-[#14161B] border-l-4 border-[#0047FF] space-y-3 anim-pop">
                <div className="text-sm font-extrabold text-[#111318] dark:text-white">
                  Pratinjau impor ({previewPayload.characters.length} karakter, {previewPayload.fandoms.length} fandom)
                </div>
                <div className="text-xs text-[#0047FF] dark:text-[#5B8CFF] font-bold">
                  Duplikat terdeteksi: {duplicateCount}
                </div>
                <div className="max-h-28 overflow-y-auto text-xs text-[#111318]/75 dark:text-white/75 space-y-0.5">
                  {previewPayload.characters.map((c) => (
                    <div key={c.id}>{c.name} {c.heightCm ? `(${c.heightCm} cm)` : ''}</div>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs font-bold block">Jika ada duplikat:</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      ['merge', 'Gabung'],
                      ['overwrite', 'Timpa'],
                      ['skip', 'Lewati'],
                    ] as const).map(([st, lbl]) => (
                      <button
                        key={st}
                        onClick={() => setImportStrategy(st)}
                        className={`py-2 rounded-md text-xs font-bold ${
                          importStrategy === st ? 'bg-[#0047FF] text-white' : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPreviewPayload(null)}
                    className="px-3 py-2 rounded-md text-xs font-bold text-[#111318]/60 dark:text-white/60"
                  >
                    Batal
                  </button>
                  <button
                    onClick={async () => {
                      const res = await importPayload(previewPayload, importStrategy);
                      setPreviewPayload(null);
                      setPasteInput('');
                      pushToast({
                        text: `Selesai! ${res.added} baru, ${res.updated} diperbarui, ${res.skipped} dilewati.`,
                        kind: 'success',
                      });
                    }}
                    className="flex-1 py-2 rounded-md bg-[#2BB673] text-white text-xs font-bold"
                  >
                    Jalankan impor
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB: TEMA, ANIMASI, MENU & WIDGET BERANDA */}
      {tab === 'umum' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] p-6 space-y-5">
            <h2 className="font-display font-extrabold text-xl text-[#111318] dark:text-white">Tampilan & preferensi</h2>

            <div className="space-y-2">
              <span className="text-xs font-bold text-[#111318]/60 dark:text-white/60">Mode warna</span>
              <div className="grid grid-cols-3 gap-2">
                {([
                  ['light', 'Terang'],
                  ['dark', 'Gelap'],
                  ['system', 'Sistem'],
                ] as const).map(([m, lbl]) => (
                  <button
                    key={m}
                    onClick={() => updateSettings({ themeMode: m })}
                    className={`min-h-[42px] rounded-md text-sm font-bold ${
                      settings.themeMode === m
                        ? 'bg-[#0047FF] text-white'
                        : 'bg-white dark:bg-[#14161B] text-[#111318] dark:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white dark:bg-[#14161B]">
              <div>
                <div className="text-sm font-bold text-[#111318] dark:text-white">Animasi halus</div>
                <div className="text-xs text-[#111318]/55 dark:text-white/55">Otomatis mengikuti setelan &ldquo;reduce motion&rdquo; perangkat</div>
              </div>
              <JellySwitch
                checked={settings.animationsEnabled}
                onChange={(val) => updateSettings({ animationsEnabled: val })}
                label="Animasi halus"
              />
            </div>

            <div className="space-y-2 p-3.5 rounded-xl bg-white dark:bg-[#14161B]">
              <div>
                <div className="text-sm font-bold text-[#111318] dark:text-white">Intensitas animasi & efek</div>
                <div className="text-xs text-[#111318]/55 dark:text-white/55">Atur keramaian partikel, kilau kaca, dan pantulan</div>
              </div>
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {([
                  ['ramai', 'Ramai'],
                  ['normal', 'Normal'],
                  ['hemat', 'Hemat'],
                ] as [MotionIntensity, string][]).map(([mode, lbl]) => {
                  const active = (settings.motionIntensity || 'ramai') === mode;
                  return (
                    <TactileButton
                      key={mode}
                      sound="none"
                      onClick={() => {
                        playToggle(mode !== 'hemat');
                        updateSettings({ motionIntensity: mode });
                      }}
                      className={`min-h-[38px] rounded-lg text-xs font-extrabold transition-colors ${
                        active
                          ? 'bg-[#0047FF] text-white shadow-sm'
                          : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white'
                      }`}
                    >
                      {lbl}
                    </TactileButton>
                  );
                })}
              </div>
              <div className="pt-2.5 mt-1 border-t border-[#111318]/8 dark:border-white/8 space-y-1.5">
                <div className="text-xs font-bold text-[#111318] dark:text-white">Kecepatan animasi</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    ['cepat', 'Cepat'],
                    ['normal', 'Normal'],
                    ['santai', 'Santai'],
                  ] as const).map(([spd, lbl]) => {
                    const active = (settings.motionSpeed || 'normal') === spd;
                    return (
                      <TactileButton
                        key={spd}
                        sound="none"
                        onClick={() => {
                          playToggle(true);
                          updateSettings({ motionSpeed: spd });
                        }}
                        className={`min-h-[36px] rounded-lg text-xs font-extrabold transition-colors ${
                          active
                            ? 'bg-[#0047FF] text-white shadow-sm'
                            : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white'
                        }`}
                      >
                        {lbl}
                      </TactileButton>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Performa: 30 FPS (Hemat) vs 60 FPS (Mulus) + Penghitung FPS mini */}
            <div className="space-y-3 p-3.5 rounded-xl bg-white dark:bg-[#14161B]">
              <div>
                <div className="text-sm font-bold text-[#111318] dark:text-white">Performa &amp; FPS</div>
                <div className="text-xs text-[#111318]/55 dark:text-white/55">
                  30 FPS mengurangi partikel dan blur agar hemat baterai; 60 FPS menjaga loop JavaScript paling mulus (transisi CSS tetap mengikuti layar).
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {([
                  [30, '30 FPS (Hemat)'],
                  [60, '60 FPS (Mulus)'],
                ] as const).map(([fps, lbl]) => {
                  const active = (settings.targetFps || 60) === fps;
                  return (
                    <TactileButton
                      key={fps}
                      sound="none"
                      onClick={() => {
                        playToggle(fps === 60);
                        updateSettings({ targetFps: fps });
                      }}
                      className={`min-h-[38px] rounded-lg text-xs font-extrabold transition-colors ${
                        active
                          ? 'bg-[#0047FF] text-white shadow-sm'
                          : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white'
                      }`}
                    >
                      {lbl}
                    </TactileButton>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#111318]/8 dark:border-white/8">
                <div>
                  <div className="text-xs font-bold text-[#111318] dark:text-white">Penghitung FPS mini</div>
                  <div className="text-[11px] text-[#111318]/55 dark:text-white/55">Tampilkan angka FPS kecil di sudut layar untuk pengujian</div>
                </div>
                <JellySwitch
                  checked={Boolean(settings.showFpsCounter)}
                  onChange={(val) => updateSettings({ showFpsCounter: val })}
                  label="Penghitung FPS mini"
                  accentColor="#2BB673"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white dark:bg-[#14161B]">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                  <Volume2 size={15} className="text-[#0047FF] dark:text-[#5B8CFF]" />
                  <span>Efek suara (Studio Suara)</span>
                </div>
                <div className="text-xs text-[#111318]/55 dark:text-white/55">Klik mekanik halus dengan variasi nada</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <TactileButton
                  sound="none"
                  rippleColor="rgba(0,71,255,0.16)"
                  onClick={() => playSuccess()}
                  className="px-2.5 py-1.5 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] text-[11px] font-bold text-[#111318] dark:text-white"
                >
                  Tes
                </TactileButton>
                <JellySwitch
                  checked={settings.soundEnabled !== false}
                  onChange={(val) => updateSettings({ soundEnabled: val })}
                  label="Efek suara"
                  accentColor="#2BB673"
                />
              </div>
            </div>

            <label className="flex items-center justify-between p-3.5 rounded-md bg-white dark:bg-[#14161B]">
              <div>
                <div className="text-sm font-bold text-[#111318] dark:text-white">Tinggiku (cm)</div>
                <div className="text-xs text-[#111318]/55 dark:text-white/55">Dipakai sebagai pembanding di Studio Tinggi</div>
              </div>
              <input
                type="number"
                min={50}
                max={250}
                value={settings.userHeightCm}
                onChange={(e) => updateSettings({ userHeightCm: Number(e.target.value) || 168 })}
                className="w-20 px-2.5 py-2 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-sm font-bold text-center tabular-nums"
              />
            </label>

            <div className="pt-4 border-t border-[#111318]/10 dark:border-white/10 space-y-2">
              <button
                type="button"
                onClick={() => {
                  resetLayoutDefaults();
                }}
                className="w-full min-h-[42px] rounded-xl glass-btn text-[#0047FF] dark:text-[#7BA4FF] text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#0047FF]/10"
              >
                <RotateCcw size={14} /> Kembalikan tata letak menu &amp; pintasan default
              </button>
              <button
                onClick={() => {
                  resetAllData();
                }}
                className="w-full min-h-[42px] rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center gap-2 hover:bg-rose-500/20"
              >
                <RotateCcw size={14} /> Reset ke 3 karakter contoh awal
              </button>
            </div>
          </section>

          <div className="space-y-6">
            {/* Widget Beranda ordering */}
            <section className="rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] p-6 space-y-3">
              <h2 className="font-display font-extrabold text-lg text-[#111318] dark:text-white">Widget beranda</h2>
              <div className="divide-y divide-[#111318]/10 dark:divide-white/10">
                {[...settings.widgetPreferences]
                  .sort((a, b) => a.order - b.order)
                  .map((w, idx, arr) => (
                    <motion.div
                      key={w.id}
                      layout={!isHemat}
                      transition={SPRING_LIQUID}
                      className="py-2 flex items-center justify-between gap-2 text-sm"
                    >
                      <span className={w.visible ? 'font-semibold' : 'opacity-45 line-through'}>
                        {w.label}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleMoveWidget(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-md hover:bg-white dark:hover:bg-[#14161B] disabled:opacity-25"
                          aria-label="Naikkan"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          onClick={() => handleMoveWidget(idx, 1)}
                          disabled={idx === arr.length - 1}
                          className="p-1.5 rounded-md hover:bg-white dark:hover:bg-[#14161B] disabled:opacity-25"
                          aria-label="Turunkan"
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          onClick={() =>
                            updateSettings({
                              widgetPreferences: settings.widgetPreferences.map((x) =>
                                x.id === w.id ? { ...x, visible: !x.visible } : x
                              ),
                            })
                          }
                          className="p-1.5 rounded-md hover:bg-white dark:hover:bg-[#14161B]"
                          aria-label="Tampilkan atau sembunyikan"
                        >
                          {w.visible ? <Eye size={15} /> : <EyeOff size={15} className="opacity-50" />}
                        </button>
                      </div>
                    </motion.div>
                  ))}
              </div>
            </section>

            {/* Menu ordering */}
            <section className="rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] p-6 space-y-3">
              <h2 className="font-display font-extrabold text-lg text-[#111318] dark:text-white">Susunan menu</h2>
              <div className="max-h-72 overflow-y-auto soft-scroll divide-y divide-[#111318]/10 dark:divide-white/10">
                {[...settings.menuPreferences]
                  .sort((a, b) => a.order - b.order)
                  .map((m, idx, arr) => (
                    <motion.div
                      key={m.id}
                      layout={!isHemat}
                      transition={SPRING_LIQUID}
                      className="py-2 flex items-center justify-between gap-2 text-sm"
                    >
                      <span className={m.visible ? 'font-semibold' : 'opacity-45 line-through'}>
                        {MENU_META[m.id].label}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleMoveMenu(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-md hover:bg-white dark:hover:bg-[#14161B] disabled:opacity-25"
                          aria-label="Naikkan"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          onClick={() => handleMoveMenu(idx, 1)}
                          disabled={idx === arr.length - 1}
                          className="p-1.5 rounded-md hover:bg-white dark:hover:bg-[#14161B] disabled:opacity-25"
                          aria-label="Turunkan"
                        >
                          <ArrowDown size={14} />
                        </button>
                        {m.id !== 'pengaturan' && (
                          <button
                            onClick={() =>
                              updateSettings({
                                menuPreferences: settings.menuPreferences.map((x) =>
                                  x.id === m.id ? { ...x, visible: !x.visible } : x
                                ),
                              })
                            }
                            className="p-1.5 rounded-md hover:bg-white dark:hover:bg-[#14161B]"
                            aria-label="Tampilkan atau sembunyikan"
                          >
                            {m.visible ? <Eye size={15} /> : <EyeOff size={15} className="opacity-50" />}
                          </button>
                        )}
                      </div>
                    </motion.div>
                  ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB: TEMPLATE */}
      {tab === 'template' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AnimatePresence mode="popLayout">
            {templates.map((t) => (
              <motion.div
                key={t.id}
                layout={!isHemat}
                exit={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.2 }}
                className="p-5 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display font-extrabold text-base text-[#111318] dark:text-white">{t.name}</h3>
                    <p className="text-xs text-[#111318]/60 dark:text-white/60">{t.description}</p>
                  </div>
                  <button
                    onClick={() => {
                      playPop();
                      deleteTemplate(t.id);
                    }}
                    className="icon-trash-hover p-2 text-rose-500 hover:bg-rose-500/10 rounded-md"
                    aria-label="Hapus template"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="text-xs text-[#111318]/65 dark:text-white/65">
                  Statistik: {t.stats.map((s) => s.label).join(', ')}
                </div>
                <div className="text-xs text-[#111318]/65 dark:text-white/65">
                  Kolom: {t.customFields.map((c) => c.label).join(', ') || '-'}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* TAB: TEMPAT SAMPAH */}
      {tab === 'sampah' && (
        <section className="rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-extrabold text-xl text-[#111318] dark:text-white">Tempat sampah</h2>
            {trashedCharacters.length > 0 && (
              <motion.button
                whileTap={isHemat ? undefined : { scale: 0.96 }}
                onClick={() => {
                  playPop();
                  emptyTrash();
                }}
                className="px-3.5 py-2 rounded-md bg-rose-600 text-white text-xs font-bold"
              >
                Kosongkan sampah
              </motion.button>
            )}
          </div>
          {trashedCharacters.length === 0 ? (
            <EmptyStateIllustration
              title="Tempat sampah kosong"
              subtitle="Karakter yang kamu hapus sementara akan tersimpan aman di sini sebelum dihapus permanen."
              icon={<Trash2 size={24} />}
            />
          ) : (
            <div className="divide-y divide-[#111318]/10 dark:divide-white/10">
              <AnimatePresence mode="popLayout">
                {trashedCharacters.map((c) => (
                  <motion.div
                    key={c.id}
                    layout={!isHemat}
                    exit={isHemat ? { opacity: 0 } : { opacity: 0, x: 32, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm text-[#111318] dark:text-white">{c.name}</div>
                      <div className="text-xs text-[#111318]/50 dark:text-white/50">
                        Dihapus {c.deletedAt ? new Date(c.deletedAt).toLocaleString('id-ID') : ''}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <motion.button
                        whileTap={isHemat ? undefined : { scale: 0.95 }}
                        onClick={() => {
                          playSuccess();
                          restoreCharacter(c.id);
                        }}
                        className="px-3 py-1.5 rounded-md bg-[#2BB673] text-white text-xs font-bold"
                      >
                        Pulihkan
                      </motion.button>
                      <motion.button
                        whileTap={isHemat ? undefined : { scale: 0.95 }}
                        onClick={() => {
                          playPop();
                          deleteCharacterPermanently(c.id);
                        }}
                        className="px-3 py-1.5 rounded-md bg-rose-500/12 text-rose-600 dark:text-rose-400 text-xs font-bold"
                      >
                        Hapus permanen
                      </motion.button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </section>
      )}
      </motion.div>
    </div>
  );
};
