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
} from 'lucide-react';
import { useApp } from '../context/AppContext';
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
import { MENU_META, type ExportPayload } from '../types';

type SettingsTab = 'umum' | 'ekspor' | 'template' | 'sampah';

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
    resetAllData,
    logActivity,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<SettingsTab>('ekspor');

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
    <div className="space-y-6 anim-fade-up">
      <div>
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Kontrol Aplikasi
        </p>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
          Pengaturan
        </h1>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {([
          ['ekspor', 'Ekspor & Impor'],
          ['umum', 'Tema & Menu'],
          ['template', `Template (${templates.length})`],
          ['sampah', `Tempat Sampah (${trashedCharacters.length})`],
        ] as [SettingsTab, string][]).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`min-h-[42px] px-4 rounded-xl text-sm font-semibold transition-colors ${
              tab === id
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                : 'bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB: EKSPOR & IMPOR FLEKSIBEL */}
      {tab === 'ekspor' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* EXPORT */}
          <section className="rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
            <h2 className="font-display font-bold text-xl">Ekspor Data</h2>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-500">Pilih Cakupan</span>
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
                    className={`min-h-[38px] rounded-xl text-xs font-semibold border ${
                      scope === sc ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-700'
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
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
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
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                >
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}

              {scope === 'multi' && (
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-2 rounded-xl bg-slate-50 dark:bg-slate-900">
                  {characters.map((c) => {
                    const sel = scopeMultiIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        onClick={() =>
                          setScopeMultiIds((p) => (sel ? p.filter((x) => x !== c.id) : [...p, c.id]))
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                          sel ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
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
              <span className="text-xs font-semibold text-slate-500">Format File</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ExportFormat)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-semibold"
              >
                <option value="gztxt">.txt Terkompres (gzip + Base64)</option>
                <option value="txt">.txt Biasa (Mudah Dibaca)</option>
                <option value="json">JSON (Cadangan Lengkap)</option>
                <option value="csv">CSV (Tabel Spreadsheet)</option>
                <option value="zip">ZIP (Data + Foto Asli)</option>
                <option value="pdf">PDF (Album Cetak)</option>
                <option value="png">Kartu PNG Karakter</option>
              </select>
            </div>

            {['gztxt', 'json', 'zip'].includes(format) && (
              <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70">
                <label className="flex items-center justify-between text-sm font-medium cursor-pointer">
                  <span>Sertakan Foto</span>
                  <input
                    type="checkbox"
                    checked={includeImages}
                    onChange={(e) => setIncludeImages(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
                {includeImages && (
                  <>
                    <label className="block space-y-1 text-xs text-slate-500">
                      <div className="flex justify-between">
                        <span>Kualitas Kompresi Foto</span>
                        <span className="font-mono">{Math.round(imgQuality * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.3}
                        max={0.95}
                        step={0.05}
                        value={imgQuality}
                        onChange={(e) => setImgQuality(Number(e.target.value))}
                        className="w-full accent-emerald-600"
                      />
                    </label>
                    <label className="block space-y-1 text-xs text-slate-500">
                      <div className="flex justify-between">
                        <span>Resolusi Maksimum</span>
                        <span className="font-mono">{imgMaxDim}px</span>
                      </div>
                      <input
                        type="range"
                        min={320}
                        max={1200}
                        step={80}
                        value={imgMaxDim}
                        onChange={(e) => setImgMaxDim(Number(e.target.value))}
                        className="w-full accent-emerald-600"
                      />
                    </label>
                  </>
                )}
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-slate-500 px-1">
              <span>{exportChars.length} karakter dipilih</span>
              <span className="font-mono tabular-nums">
                Perkiraan: <strong>{formatBytes(estimatedBytes)}</strong>
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                disabled={busyExport}
                onClick={() => runExport('download')}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Download size={16} /> {busyExport ? 'Memproses…' : 'Unduh File'}
              </button>
              {['gztxt', 'txt', 'json', 'csv'].includes(format) && (
                <button
                  disabled={busyExport}
                  onClick={() => runExport('copy')}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold flex items-center gap-1.5"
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
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px]"
              />
            )}
          </section>

          {/* IMPORT */}
          <section className="rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
            <h2 className="font-display font-bold text-xl">Impor & Restore</h2>

            <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 text-center">
              <Upload size={24} className="text-slate-500" />
              <span className="text-sm font-semibold">Pilih File Backup (.txt, .json, .zip)</span>
              <span className="text-xs text-slate-400">Mendukung gzip Base64 .txt dan arsip ZIP</span>
              <input
                type="file"
                accept=".txt,.json,.zip"
                className="hidden"
                onChange={(e) => handleImportFile(e.target.files?.[0])}
              />
            </label>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-500">
                Atau Tempel Kode .txt Terkompres / JSON
              </span>
              <textarea
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                rows={4}
                placeholder="Tempel teks KKGZ1:... atau JSON di sini"
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs"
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
                className="w-full min-h-[42px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold disabled:opacity-40"
              >
                Pratinjau Data Impor
              </button>
            </div>

            {previewPayload && (
              <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-3 anim-pop">
                <div className="text-sm font-bold text-blue-900 dark:text-blue-200">
                  Pratinjau Impor ({previewPayload.characters.length} karakter, {previewPayload.fandoms.length} fandom)
                </div>
                <div className="text-xs text-blue-700 dark:text-blue-300">
                  Duplikat terdeteksi: <strong>{duplicateCount}</strong>
                </div>
                <div className="max-h-28 overflow-y-auto text-xs text-slate-700 dark:text-slate-200 space-y-0.5">
                  {previewPayload.characters.map((c) => (
                    <div key={c.id}>· {c.name} {c.heightCm ? `(${c.heightCm} cm)` : ''}</div>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold block">Jika ada duplikat:</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      ['merge', 'Gabung'],
                      ['overwrite', 'Timpa'],
                      ['skip', 'Lewati'],
                    ] as const).map(([st, lbl]) => (
                      <button
                        key={st}
                        onClick={() => setImportStrategy(st)}
                        className={`py-2 rounded-lg text-xs font-semibold ${
                          importStrategy === st ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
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
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600"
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
                    className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
                  >
                    Jalankan Impor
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
          <section className="rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-6 space-y-5">
            <h2 className="font-display font-bold text-xl">Tampilan & Preferensi</h2>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-500">Mode Warna</span>
              <div className="grid grid-cols-3 gap-2">
                {([
                  ['light', 'Terang'],
                  ['dark', 'Gelap'],
                  ['system', 'Sistem'],
                ] as const).map(([m, lbl]) => (
                  <button
                    key={m}
                    onClick={() => updateSettings({ themeMode: m })}
                    className={`min-h-[42px] rounded-xl text-sm font-semibold border ${
                      settings.themeMode === m
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 cursor-pointer">
              <div>
                <div className="text-sm font-semibold">Animasi Halus</div>
                <div className="text-xs text-slate-500">Matikan jika ingin transisi instan</div>
              </div>
              <input
                type="checkbox"
                checked={settings.animationsEnabled}
                onChange={(e) => updateSettings({ animationsEnabled: e.target.checked })}
                className="w-5 h-5 accent-emerald-600"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70">
              <div>
                <div className="text-sm font-semibold">Tinggiku (cm)</div>
                <div className="text-xs text-slate-500">Dipakai sebagai pembanding di Studio Tinggi</div>
              </div>
              <input
                type="number"
                min={50}
                max={250}
                value={settings.userHeightCm}
                onChange={(e) => updateSettings({ userHeightCm: Number(e.target.value) || 168 })}
                className="w-20 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-sm font-bold text-center"
              />
            </label>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => {
                  resetAllData();
                }}
                className="w-full min-h-[42px] rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center gap-2"
              >
                <RotateCcw size={14} /> Reset ke 3 Karakter Contoh Awal
              </button>
            </div>
          </section>

          <div className="space-y-6">
            {/* Widget Beranda ordering */}
            <section className="rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-6 space-y-3">
              <h2 className="font-display font-bold text-lg">Widget Beranda</h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {[...settings.widgetPreferences]
                  .sort((a, b) => a.order - b.order)
                  .map((w, idx, arr) => (
                    <div key={w.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                      <span className={w.visible ? 'font-medium' : 'opacity-45 line-through'}>
                        {w.label}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleMoveWidget(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-25"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          onClick={() => handleMoveWidget(idx, 1)}
                          disabled={idx === arr.length - 1}
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-25"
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
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {w.visible ? <Eye size={15} /> : <EyeOff size={15} className="opacity-50" />}
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </section>

            {/* Menu ordering */}
            <section className="rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-6 space-y-3">
              <h2 className="font-display font-bold text-lg">Susunan Menu</h2>
              <div className="max-h-72 overflow-y-auto soft-scroll divide-y divide-slate-100 dark:divide-slate-800">
                {[...settings.menuPreferences]
                  .sort((a, b) => a.order - b.order)
                  .map((m, idx, arr) => (
                    <div key={m.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                      <span className={m.visible ? 'font-medium' : 'opacity-45 line-through'}>
                        {MENU_META[m.id].label}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleMoveMenu(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-25"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          onClick={() => handleMoveMenu(idx, 1)}
                          disabled={idx === arr.length - 1}
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-25"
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
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {m.visible ? <Eye size={15} /> : <EyeOff size={15} className="opacity-50" />}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB: TEMPLATE */}
      {tab === 'template' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((t) => (
            <div
              key={t.id}
              className="p-5 rounded-2xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-base">{t.name}</h3>
                  <p className="text-xs text-slate-500">{t.description}</p>
                </div>
                <button
                  onClick={() => deleteTemplate(t.id)}
                  className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <div className="text-xs text-slate-500">
                Statistik: {t.stats.map((s) => s.label).join(', ')}
              </div>
              <div className="text-xs text-slate-500">
                Kolom: {t.customFields.map((c) => c.label).join(', ') || '-'}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB: TEMPAT SAMPAH */}
      {tab === 'sampah' && (
        <section className="rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-xl">Tempat Sampah</h2>
            {trashedCharacters.length > 0 && (
              <button
                onClick={emptyTrash}
                className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
              >
                Kosongkan Sampah
              </button>
            )}
          </div>
          {trashedCharacters.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">Tempat sampah kosong.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {trashedCharacters.map((c) => (
                <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-sm">{c.name}</div>
                    <div className="text-xs text-slate-400">
                      Dihapus {c.deletedAt ? new Date(c.deletedAt).toLocaleString('id-ID') : ''}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => restoreCharacter(c.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                    >
                      Pulihkan
                    </button>
                    <button
                      onClick={() => deleteCharacterPermanently(c.id)}
                      className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-semibold"
                    >
                      Hapus Permanen
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
