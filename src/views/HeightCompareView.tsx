import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FlipHorizontal2,
  Move,
  Plus,
  Save,
  Trash2,
  UserRound,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  cmToFeetInches,
  downloadBlob,
  hexWithAlpha,
  loadImage,
  trimTransparentBounds,
  type TrimmedImageResult,
} from '../lib/imageUtils';
import { uid } from '../lib/db';
import type { HeightLineup, LineupCharEntry } from '../types';

const BACKDROPS: Record<HeightLineup['backdrop'], { label: string; bg: string; fg: string; grid: string }> = {
  grid: {
    label: 'Kisi Studio',
    bg: 'linear-gradient(180deg, #F8FAFC 0%, #EEF2F6 100%)',
    fg: '#1E293B',
    grid: 'rgba(15, 23, 42, 0.08)',
  },
  sky: {
    label: 'Langit Pagi',
    bg: 'linear-gradient(180deg, #BAE6FD 0%, #E0F2FE 70%, #FEF3C7 100%)',
    fg: '#0F172A',
    grid: 'rgba(15, 23, 42, 0.1)',
  },
  night: {
    label: 'Studio Malam',
    bg: 'linear-gradient(180deg, #0F172A 0%, #1E293B 100%)',
    fg: '#F1F5F9',
    grid: 'rgba(241, 245, 249, 0.12)',
  },
  wood: {
    label: 'Galeri Hangat',
    bg: 'linear-gradient(180deg, #F5EFE6 0%, #E7DCCB 100%)',
    fg: '#292524',
    grid: 'rgba(41, 37, 36, 0.09)',
  },
  plain: {
    label: 'Putih Polos',
    bg: '#FFFFFF',
    fg: '#171923',
    grid: 'rgba(23, 25, 35, 0.06)',
  },
};

export const HeightCompareView: React.FC = () => {
  const {
    characters,
    lineups,
    heightPreloadIds,
    clearHeightPreload,
    settings,
    updateSettings,
    saveLineup,
    deleteLineup,
    saveCharacter,
    pushToast,
  } = useApp();

  const [entries, setEntries] = useState<LineupCharEntry[]>(() => {
    if (lineups[0]?.entries?.length) return lineups[0].entries;
    return characters.slice(0, 3).map((c) => ({
      characterId: c.id,
      headLine: 0.01,
      footLine: 0.99,
      flipX: false,
    }));
  });
  const [backdrop, setBackdrop] = useState<HeightLineup['backdrop']>('grid');
  const [showAvgHuman, setShowAvgHuman] = useState(true);
  const [showDoor, setShowDoor] = useState(true);
  const [showMyHeight, setShowMyHeight] = useState(false);
  const [unit, setUnit] = useState<'cm' | 'ft' | 'both'>('both');
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panMode, setPanMode] = useState(false);
  const [trimmedMap, setTrimmedMap] = useState<Record<string, TrimmedImageResult>>({});
  const [activeEditId, setActiveEditId] = useState<string | null>(null);
  const [lineupName, setLineupName] = useState('');
  const [showSaveBar, setShowSaveBar] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [heightInputMap, setHeightInputMap] = useState<Record<string, string>>({});

  const stageRef = useRef<HTMLDivElement>(null);
  const dragLineRef = useRef<{
    charId: string;
    line: 'head' | 'foot';
    startY: number;
    startVal: number;
    renderedH: number;
  } | null>(null);
  const panDragRef = useRef<{ startX: number; origPan: number } | null>(null);

  // Handle preload jump from CharacterDetailView
  useEffect(() => {
    if (!heightPreloadIds.length) return;
    setEntries((prev) => {
      const next = [...prev];
      for (const id of heightPreloadIds) {
        if (!next.some((e) => e.characterId === id) && next.length < 10) {
          next.push({ characterId: id, headLine: 0.01, footLine: 0.99, flipX: false });
        }
      }
      return next;
    });
    clearHeightPreload();
  }, [heightPreloadIds, clearHeightPreload]);

  // Auto-trim transparent PNGs (and strip pure white studio BG) for entries
  useEffect(() => {
    let active = true;
    (async () => {
      const next: Record<string, TrimmedImageResult> = {};
      for (const e of entries) {
        const c = characters.find((x) => x.id === e.characterId);
        const src = c?.fullBodyUrl;
        if (!c || !src) continue;
        if (trimmedMap[c.id]) {
          next[c.id] = trimmedMap[c.id];
          continue;
        }
        try {
          const res = await trimTransparentBounds(src, true);
          next[c.id] = res;
        } catch (err) {
          console.error('Trim failed:', err);
        }
      }
      if (active && Object.keys(next).length) {
        setTrimmedMap((prev) => ({ ...prev, ...next }));
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, characters]);

  // Resolve entries with character data
  const resolved = useMemo(() => {
    return entries
      .map((entry) => {
        const char = characters.find((c) => c.id === entry.characterId);
        return char ? { entry, char, trimmed: trimmedMap[char.id] } : null;
      })
      .filter(Boolean) as {
      entry: LineupCharEntry;
      char: (typeof characters)[number];
      trimmed?: TrimmedImageResult;
    }[];
  }, [entries, characters, trimmedMap]);

  // Determine vertical scale (px per cm)
  const maxHeightCm = useMemo(() => {
    let m = 190;
    for (const r of resolved) {
      if (r.char.heightCm && r.char.heightCm > m) m = r.char.heightCm;
    }
    if (showDoor && 205 > m) m = 205;
    if (showMyHeight && settings.userHeightCm > m) m = settings.userHeightCm;
    return Math.ceil((m + 20) / 10) * 10;
  }, [resolved, showDoor, showMyHeight, settings.userHeightCm]);

  const stageHeightPx = 420;
  const floorOffsetPx = 56;
  const usableHeightPx = stageHeightPx - floorOffsetPx - 36;
  const pxPerCm = (usableHeightPx / maxHeightCm) * zoom;

  // Height differences summary
  const diffs = useMemo(() => {
    const withH = resolved.filter((r) => r.char.heightCm);
    if (withH.length < 2) return null;
    const sorted = [...withH].sort((a, b) => (b.char.heightCm || 0) - (a.char.heightCm || 0));
    const tallest = sorted[0];
    const shortest = sorted[sorted.length - 1];
    return {
      tallest,
      shortest,
      gap: (tallest.char.heightCm || 0) - (shortest.char.heightCm || 0),
    };
  }, [resolved]);

  const rulerStep = maxHeightCm > 300 ? 50 : maxHeightCm > 220 ? 25 : 20;
  const rulerMarks: number[] = [];
  for (let cm = 0; cm <= maxHeightCm; cm += rulerStep) rulerMarks.push(cm);

  const updateEntry = (charId: string, partial: Partial<LineupCharEntry>) => {
    setEntries((prev) =>
      prev.map((e) => (e.characterId === charId ? { ...e, ...partial } : e))
    );
  };

  const moveEntry = (idx: number, dir: -1 | 1) => {
    const next = [...entries];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setEntries(next);
  };

  // Pointer listeners for dragging head/foot line
  const handleStagePointerMove = (e: React.PointerEvent) => {
    if (dragLineRef.current) {
      const { charId, line, startY, startVal, renderedH } = dragLineRef.current;
      const dy = e.clientY - startY;
      const fracDelta = dy / Math.max(40, renderedH);
      const nextVal = Math.max(0, Math.min(1, startVal + fracDelta));
      const cur = entries.find((x) => x.characterId === charId);
      if (!cur) return;
      if (line === 'head') {
        updateEntry(charId, { headLine: Math.min(nextVal, cur.footLine - 0.15) });
      } else {
        updateEntry(charId, { footLine: Math.max(nextVal, cur.headLine + 0.15) });
      }
      return;
    }
    if (panDragRef.current) {
      setPanX(panDragRef.current.origPan + (e.clientX - panDragRef.current.startX));
    }
  };

  const handleStagePointerUp = () => {
    dragLineRef.current = null;
    panDragRef.current = null;
  };

  const handleSaveLineup = async () => {
    const nm = lineupName.trim() || `Susunan ${new Date().toLocaleDateString('id-ID')}`;
    await saveLineup({
      id: uid('lineup'),
      name: nm,
      entries,
      backdrop,
      showAverageHuman: showAvgHuman,
      showDoor,
      showMyHeight,
      unit,
      createdAt: new Date().toISOString(),
    });
    setLineupName('');
    setShowSaveBar(false);
    pushToast({ text: `Susunan "${nm}" tersimpan!`, kind: 'success' });
  };

  // Render high-resolution PNG export on Canvas
  const handleDownloadPng = async () => {
    const count = resolved.length + (showAvgHuman ? 1 : 0) + (showDoor ? 1 : 0) + (showMyHeight ? 1 : 0);
    const W = Math.max(1000, count * 210 + 180);
    const H = 820;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;

    // Backdrop
    const isNight = backdrop === 'night';
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    if (isNight) {
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(1, '#1E293B');
    } else if (backdrop === 'sky') {
      grad.addColorStop(0, '#BAE6FD');
      grad.addColorStop(1, '#FEF3C7');
    } else if (backdrop === 'wood') {
      grad.addColorStop(0, '#F5EFE6');
      grad.addColorStop(1, '#E7DCCB');
    } else {
      grad.addColorStop(0, '#F8FAFC');
      grad.addColorStop(1, '#EEF2F6');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const floorY = H - 110;
    const topPad = 100;
    const localPxPerCm = (floorY - topPad) / maxHeightCm;

    // Horizontal ruler lines
    ctx.strokeStyle = isNight ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.1)';
    ctx.fillStyle = isNight ? '#CBD5E1' : '#475569';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    for (const cm of rulerMarks) {
      const y = floorY - cm * localPxPerCm;
      ctx.beginPath();
      ctx.moveTo(80, y);
      ctx.lineTo(W - 40, y);
      ctx.stroke();
      ctx.fillText(`${cm}`, 24, y + 6);
    }

    // Floor line
    ctx.strokeStyle = isNight ? '#F8FAFC' : '#0F172A';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(80, floorY);
    ctx.lineTo(W - 40, floorY);
    ctx.stroke();

    // Title
    ctx.fillStyle = isNight ? '#FFFFFF' : '#0F172A';
    ctx.font = '800 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Studio Perbandingan Tinggi — Koleksi Karakter', 86, 52);

    // Draw references & characters
    let curX = 120;
    const slotW = Math.min(200, (W - 200) / Math.max(1, count));

    if (showDoor) {
      const dh = 200 * localPxPerCm;
      const dw = Math.min(slotW * 0.72, 92 * localPxPerCm);
      ctx.fillStyle = isNight ? 'rgba(148,163,184,0.22)' : 'rgba(120,53,15,0.12)';
      ctx.strokeStyle = isNight ? '#94A3B8' : '#78350F';
      ctx.lineWidth = 2;
      ctx.fillRect(curX, floorY - dh, dw, dh);
      ctx.strokeRect(curX, floorY - dh, dw, dh);
      ctx.fillStyle = isNight ? '#E2E8F0' : '#78350F';
      ctx.font = '600 15px "DM Sans", sans-serif';
      ctx.fillText('Pintu 200 cm', curX, floorY + 28);
      curX += slotW;
    }

    if (showAvgHuman) {
      const hh = 170 * localPxPerCm;
      ctx.fillStyle = isNight ? 'rgba(148,163,184,0.35)' : 'rgba(71,85,105,0.22)';
      ctx.beginPath();
      ctx.arc(curX + slotW * 0.35, floorY - hh + 24, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(curX + slotW * 0.35 - 24, floorY - hh + 48, 48, hh - 48);
      ctx.fillStyle = isNight ? '#E2E8F0' : '#334155';
      ctx.font = '600 15px "DM Sans", sans-serif';
      ctx.fillText('Rata-rata 170 cm', curX, floorY + 28);
      curX += slotW;
    }

    if (showMyHeight) {
      const mh = settings.userHeightCm * localPxPerCm;
      ctx.strokeStyle = '#0D9488';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(80, floorY - mh);
      ctx.lineTo(W - 40, floorY - mh);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#0D9488';
      ctx.font = '700 16px "DM Sans", sans-serif';
      ctx.fillText(`Tinggiku ${settings.userHeightCm} cm`, W - 210, floorY - mh - 10);
    }

    for (const r of resolved) {
      const cm = r.char.heightCm || 170;
      const bodySpan = Math.max(0.15, r.entry.footLine - r.entry.headLine);
      const targetBodyPx = cm * localPxPerCm;
      const renderedH = targetBodyPx / bodySpan;
      const topOfImage = floorY - renderedH * r.entry.footLine;
      const cx = curX + slotW * 0.45;

      // Height guide tick
      ctx.strokeStyle = hexWithAlpha(r.char.themeColor, 0.55);
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(cx - 42, floorY - targetBodyPx);
      ctx.lineTo(cx + 42, floorY - targetBodyPx);
      ctx.stroke();
      ctx.setLineDash([]);

      if (r.trimmed) {
        try {
          const img = await loadImage(r.trimmed.dataUrl);
          const renderedW = renderedH * (img.width / img.height);
          ctx.save();
          if (r.entry.flipX) {
            ctx.translate(cx, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(img, -renderedW / 2, topOfImage, renderedW, renderedH);
          } else {
            ctx.drawImage(img, cx - renderedW / 2, topOfImage, renderedW, renderedH);
          }
          ctx.restore();
        } catch {
          // ignore
        }
      }

      ctx.fillStyle = isNight ? '#FFFFFF' : '#0F172A';
      ctx.textAlign = 'center';
      ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(r.char.name.split(' ')[0], cx, floorY + 28);
      ctx.fillStyle = r.char.themeColor;
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.fillText(r.char.heightCm ? `${r.char.heightCm} cm` : '?', cx, floorY + 50);
      ctx.textAlign = 'left';

      curX += slotW;
    }

    canvas.toBlob((blob) => {
      if (blob) {
        downloadBlob(blob, `perbandingan-tinggi-${Date.now()}.png`);
        pushToast({ text: 'Gambar perbandingan tinggi diunduh!', kind: 'success' });
      }
    }, 'image/png');
  };

  const bd = BACKDROPS[backdrop];
  const availableToAdd = characters.filter(
    (c) => !entries.some((e) => e.characterId === c.id)
  );

  return (
    <div className="space-y-5 anim-fade-up">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-teal-600 dark:text-teal-400">
            Studio Pengukuran
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
            Banding Tinggi
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Skala otomatis presisi lintas universe (maks. 10). Klik karakter untuk menggeser garis kepala/kaki.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setAddOpen((v) => !v)}
            disabled={entries.length >= 10}
            className="min-h-[42px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus size={16} /> Tambah ({entries.length}/10)
          </button>
          <button
            onClick={() => setShowSaveBar((v) => !v)}
            className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center gap-1.5"
          >
            <Save size={15} /> Simpan
          </button>
          <button
            onClick={handleDownloadPng}
            className="min-h-[42px] px-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5"
          >
            <Download size={15} /> Unduh PNG
          </button>
        </div>
      </div>

      {/* Add Character Picker */}
      {addOpen && (
        <div className="p-4 rounded-2xl bg-white dark:bg-[#171A24] border border-teal-300 dark:border-teal-800 space-y-2.5 anim-pop">
          <div className="flex items-center justify-between text-sm font-bold">
            <span>Pilih Karakter untuk Ditambahkan</span>
            <button onClick={() => setAddOpen(false)} className="p-1">
              <X size={16} />
            </button>
          </div>
          {availableToAdd.length === 0 ? (
            <p className="text-xs text-slate-500">Semua karakter sudah ada di panggung ukur.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {availableToAdd.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    if (entries.length >= 10) return;
                    setEntries((prev) => [
                      ...prev,
                      { characterId: c.id, headLine: 0.01, footLine: 0.99, flipX: false },
                    ]);
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold flex items-center gap-2 hover:bg-teal-100 dark:hover:bg-teal-900/40"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: c.themeColor }}
                  />
                  {c.name} ({c.heightCm ? `${c.heightCm} cm` : 'belum diisi'})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Save Lineup Bar */}
      {showSaveBar && (
        <div className="flex flex-wrap items-center gap-2 p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800">
          <input
            value={lineupName}
            onChange={(e) => setLineupName(e.target.value)}
            placeholder="Nama susunan (mis. Tim Ekspedisi)…"
            className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
          />
          <button
            onClick={handleSaveLineup}
            className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold"
          >
            Simpan Susunan
          </button>
          {lineups.map((lu) => (
            <div
              key={lu.id}
              className="flex items-center gap-1 bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700"
            >
              <button
                onClick={() => {
                  setEntries(lu.entries);
                  setBackdrop(lu.backdrop);
                  setShowAvgHuman(lu.showAverageHuman);
                  setShowDoor(lu.showDoor);
                  setShowMyHeight(lu.showMyHeight);
                  setUnit(lu.unit);
                  pushToast({ text: `Susunan "${lu.name}" dimuat.`, kind: 'info' });
                }}
                className="font-semibold hover:underline"
              >
                {lu.name}
              </button>
              <button
                onClick={() => deleteLineup(lu.id)}
                className="text-rose-500 ml-1"
                aria-label="Hapus susunan"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Studio Controls Toolbar */}
      <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800">
        <select
          value={backdrop}
          onChange={(e) => setBackdrop(e.target.value as HeightLineup['backdrop'])}
          className="min-h-[38px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
        >
          {Object.entries(BACKDROPS).map(([k, v]) => (
            <option key={k} value={k}>
              Latar: {v.label}
            </option>
          ))}
        </select>

        <select
          value={unit}
          onChange={(e) => setUnit(e.target.value as 'cm' | 'ft' | 'both')}
          className="min-h-[38px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
        >
          <option value="both">cm & kaki/inci</option>
          <option value="cm">Hanya cm</option>
          <option value="ft">Hanya kaki/inci</option>
        </select>

        <button
          onClick={() => setShowAvgHuman((v) => !v)}
          className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold transition-colors ${
            showAvgHuman ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          Manusia (170)
        </button>
        <button
          onClick={() => setShowDoor((v) => !v)}
          className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold transition-colors ${
            showDoor ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          Pintu (200)
        </button>
        <button
          onClick={() => setShowMyHeight((v) => !v)}
          className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold transition-colors ${
            showMyHeight ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          Tinggiku
        </button>
        {showMyHeight && (
          <input
            type="number"
            min={50}
            max={250}
            value={settings.userHeightCm}
            onChange={(e) => updateSettings({ userHeightCm: Number(e.target.value) || 168 })}
            className="w-16 min-h-[38px] px-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold text-center"
            aria-label="Tinggiku dalam cm"
          />
        )}

        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => setPanMode((v) => !v)}
            className={`min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center ${
              panMode ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'
            }`}
            title="Mode geser kanvas"
            aria-label="Mode geser kanvas"
          >
            <Move size={15} />
          </button>
          <button
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center"
            aria-label="Perkecil"
          >
            <ZoomOut size={15} />
          </button>
          <span className="font-mono text-xs font-semibold w-11 text-center tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center"
            aria-label="Perbesar"
          >
            <ZoomIn size={15} />
          </button>
        </div>
      </div>

      {/* Main Measurement Canvas */}
      <div
        ref={stageRef}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerLeave={handleStagePointerUp}
        onPointerDown={(e) => {
          if (panMode) {
            panDragRef.current = { startX: e.clientX, origPan: panX };
          }
        }}
        className={`relative rounded-3xl overflow-x-auto overflow-y-hidden border border-slate-200/80 dark:border-slate-800 select-none ${
          panMode ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
        style={{
          background: bd.bg,
          color: bd.fg,
          height: `${stageHeightPx}px`,
        }}
      >
        {/* Horizontal Ruler Grid */}
        {rulerMarks.map((cm) => {
          const bottomPx = floorOffsetPx + cm * pxPerCm;
          if (bottomPx > stageHeightPx + 10) return null;
          return (
            <div
              key={cm}
              className="absolute left-0 right-0 pointer-events-none flex items-end"
              style={{ bottom: `${bottomPx}px` }}
            >
              <div
                className="w-full"
                style={{
                  borderBottom: cm === 0 ? `2px solid ${bd.fg}` : `1px dashed ${bd.grid}`,
                }}
              />
              <span
                className="absolute left-2 bottom-0.5 text-[10px] font-mono tabular-nums font-semibold opacity-75 whitespace-nowrap"
                style={{ color: bd.fg }}
              >
                {unit !== 'ft' && `${cm}cm`}
                {unit === 'both' && ' / '}
                {unit !== 'cm' && cmToFeetInches(cm)}
              </span>
            </div>
          );
        })}

        {/* User's own height reference line */}
        {showMyHeight && (
          <div
            className="absolute left-0 right-0 pointer-events-none z-20"
            style={{ bottom: `${floorOffsetPx + settings.userHeightCm * pxPerCm}px` }}
          >
            <div className="w-full border-t-2 border-dashed border-teal-500" />
            <span className="absolute right-3 -top-5 px-2 py-0.5 rounded bg-teal-600 text-white text-[10px] font-bold font-mono">
              Tinggiku · {settings.userHeightCm} cm
            </span>
          </div>
        )}

        {/* Standing lineup row */}
        <div
          className="absolute inset-x-0 bottom-0 flex items-end gap-5 sm:gap-8 px-16 sm:px-24"
          style={{
            height: `${stageHeightPx}px`,
            transform: `translateX(${panX}px)`,
            minWidth: 'max-content',
          }}
        >
          {/* Door reference */}
          {showDoor && (
            <div className="relative flex flex-col items-center shrink-0" style={{ paddingBottom: `${floorOffsetPx}px` }}>
              <div
                className="border-2 border-amber-800/60 bg-amber-900/10 rounded-t-md relative"
                style={{
                  height: `${200 * pxPerCm}px`,
                  width: `${Math.max(46, 86 * pxPerCm)}px`,
                }}
              >
                <div className="w-2 h-2 rounded-full bg-amber-800/70 absolute right-2 top-1/2" />
              </div>
              <span className="absolute bottom-4 text-[11px] font-semibold opacity-75 whitespace-nowrap">
                Pintu 200 cm
              </span>
            </div>
          )}

          {/* Average human reference */}
          {showAvgHuman && (
            <div className="relative flex flex-col items-center shrink-0" style={{ paddingBottom: `${floorOffsetPx}px` }}>
              <div
                className="flex flex-col items-center opacity-35"
                style={{ height: `${170 * pxPerCm}px`, width: `${Math.max(36, 54 * pxPerCm)}px` }}
              >
                <div className="rounded-full bg-current" style={{ width: '40%', height: '14%' }} />
                <div className="rounded-t-xl bg-current mt-1" style={{ width: '68%', height: '42%' }} />
                <div className="flex gap-1.5 w-[58%] h-[44%]">
                  <div className="flex-1 bg-current rounded-b-md" />
                  <div className="flex-1 bg-current rounded-b-md" />
                </div>
              </div>
              <span className="absolute bottom-4 text-[11px] font-semibold opacity-75 whitespace-nowrap">
                Rata-rata 170 cm
              </span>
            </div>
          )}

          {/* Characters */}
          {resolved.map(({ entry, char, trimmed }) => {
            const hasHeight = Boolean(char.heightCm);
            const cm = char.heightCm || 170;
            const bodySpan = Math.max(0.15, entry.footLine - entry.headLine);
            const targetBodyPx = cm * pxPerCm;
            const renderedH = targetBodyPx / bodySpan;
            const bottomOffset = floorOffsetPx - renderedH * (1 - entry.footLine);
            const isActive = activeEditId === char.id;

            return (
              <div
                key={char.id}
                className="relative flex flex-col items-center shrink-0 group"
                style={{
                  width: `${Math.max(88, Math.min(180, renderedH * 0.56))}px`,
                  height: `${stageHeightPx}px`,
                }}
                onClick={() => !panMode && setActiveEditId(isActive ? null : char.id)}
              >
                {/* True height indicator line at top of head */}
                <div
                  className="absolute inset-x-0 border-t-2 border-dotted pointer-events-none z-10"
                  style={{
                    bottom: `${floorOffsetPx + targetBodyPx}px`,
                    borderColor: char.themeColor,
                  }}
                >
                  <span
                    className="absolute left-1/2 -translate-x-1/2 -top-5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-white whitespace-nowrap shadow-sm"
                    style={{ backgroundColor: char.themeColor }}
                  >
                    {hasHeight ? `${char.heightCm} cm` : 'Isi tinggi!'}
                  </span>
                </div>

                {/* Artwork container positioned so footLine rests EXACTLY on floor line */}
                <div
                  className="absolute left-1/2 -translate-x-1/2 cursor-pointer"
                  style={{
                    bottom: `${bottomOffset}px`,
                    height: `${renderedH}px`,
                    width: trimmed ? `${renderedH * (trimmed.width / trimmed.height)}px` : '70px',
                    maxWidth: '280px',
                  }}
                >
                  {char.fullBodyUrl ? (
                    <img
                      src={trimmed?.dataUrl || char.fullBodyUrl}
                      alt={char.name}
                      draggable={false}
                      className="w-full h-full object-contain pointer-events-none"
                      style={{
                        transform: entry.flipX ? 'scaleX(-1)' : undefined,
                        filter: isActive ? `drop-shadow(0 0 6px ${hexWithAlpha(char.themeColor, 0.7)})` : undefined,
                      }}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-end opacity-65 text-slate-500">
                      <UserRound size={Math.max(40, renderedH * 0.6)} strokeWidth={1.3} />
                    </div>
                  )}

                  {/* Draggable Head Line & Foot Line when active */}
                  {isActive && (
                    <>
                      <div
                        className="absolute left-[-16px] right-[-16px] h-5 -translate-y-1/2 flex items-center cursor-ns-resize z-30 touch-none"
                        style={{ top: `${entry.headLine * 100}%` }}
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          dragLineRef.current = {
                            charId: char.id,
                            line: 'head',
                            startY: e.clientY,
                            startVal: entry.headLine,
                            renderedH,
                          };
                        }}
                      >
                        <div className="w-full border-t-2 border-rose-500" />
                        <span className="absolute -right-12 px-1.5 py-0.5 rounded bg-rose-500 text-white text-[9px] font-bold whitespace-nowrap">
                          Kepala
                        </span>
                      </div>

                      <div
                        className="absolute left-[-16px] right-[-16px] h-5 -translate-y-1/2 flex items-center cursor-ns-resize z-30 touch-none"
                        style={{ top: `${entry.footLine * 100}%` }}
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          dragLineRef.current = {
                            charId: char.id,
                            line: 'foot',
                            startY: e.clientY,
                            startVal: entry.footLine,
                            renderedH,
                          };
                        }}
                      >
                        <div className="w-full border-t-2 border-blue-500" />
                        <span className="absolute -right-10 px-1.5 py-0.5 rounded bg-blue-500 text-white text-[9px] font-bold whitespace-nowrap">
                          Kaki
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* Label under floor */}
                <div className="absolute bottom-2 inset-x-0 text-center pointer-events-none">
                  <div className="text-xs font-display font-bold truncate px-1">{char.name.split(' ')[0]}</div>
                  <div className="text-[10px] font-mono opacity-75">
                    {hasHeight ? (
                      <>
                        {unit !== 'ft' && `${char.heightCm}cm`}
                        {unit === 'both' && ' · '}
                        {unit !== 'cm' && cmToFeetInches(char.heightCm!)}
                      </>
                    ) : (
                      '?'
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Difference Summary */}
      {diffs && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white dark:bg-[#171A24] border border-slate-200/80 dark:border-slate-800 text-sm">
          <div>
            Tertinggi: <strong>{diffs.tallest.char.name}</strong> ({diffs.tallest.char.heightCm} cm)
            <span className="mx-2 text-slate-300">·</span>
            Terpendek: <strong>{diffs.shortest.char.name}</strong> ({diffs.shortest.char.heightCm} cm)
          </div>
          <div className="font-mono font-bold text-teal-600 dark:text-teal-400 tabular-nums">
            Selisih: {diffs.gap} cm ({cmToFeetInches(diffs.gap)})
          </div>
        </div>
      )}

      {/* Per-character Calibration & Order Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {resolved.map(({ entry, char }, idx) => {
          const isAct = activeEditId === char.id;
          return (
            <div
              key={char.id}
              className={`p-3.5 rounded-2xl bg-white dark:bg-[#171A24] border space-y-2.5 ${
                isAct ? 'border-teal-500 ring-2 ring-teal-500/20' : 'border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => setActiveEditId(isAct ? null : char.id)}
                  className="font-display font-bold text-sm text-left truncate flex items-center gap-2"
                >
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: char.themeColor }} />
                  {char.name}
                </button>
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={() => moveEntry(idx, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                    aria-label="Geser kiri"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    onClick={() => moveEntry(idx, 1)}
                    disabled={idx === resolved.length - 1}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                    aria-label="Geser kanan"
                  >
                    <ChevronRight size={14} />
                  </button>
                  <button
                    onClick={() => updateEntry(char.id, { flipX: !entry.flipX })}
                    className={`p-1.5 rounded-lg ${entry.flipX ? 'bg-teal-100 dark:bg-teal-900/50 text-teal-600' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                    title="Balik arah"
                    aria-label="Balik arah"
                  >
                    <FlipHorizontal2 size={14} />
                  </button>
                  <button
                    onClick={() => setEntries((prev) => prev.filter((e) => e.characterId !== char.id))}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    aria-label="Keluarkan"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {!char.heightCm ? (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    placeholder="Isi tinggi (cm)…"
                    value={heightInputMap[char.id] || ''}
                    onChange={(e) => setHeightInputMap((p) => ({ ...p, [char.id]: e.target.value }))}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 text-xs font-mono"
                  />
                  <button
                    onClick={async () => {
                      const val = Number(heightInputMap[char.id]);
                      if (!val) return;
                      await saveCharacter({ ...char, heightCm: val });
                      pushToast({ text: `Tinggi ${char.name} diatur ${val} cm.`, kind: 'success' });
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-semibold"
                  >
                    Simpan
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <label className="space-y-0.5">
                    <span>Garis Kepala: {Math.round(entry.headLine * 100)}%</span>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      value={Math.round(entry.headLine * 100)}
                      onChange={(e) => {
                        const v = Number(e.target.value) / 100;
                        updateEntry(char.id, { headLine: Math.min(v, entry.footLine - 0.15) });
                      }}
                      className="w-full accent-rose-500"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span>Garis Kaki: {Math.round(entry.footLine * 100)}%</span>
                    <input
                      type="range"
                      min={40}
                      max={100}
                      value={Math.round(entry.footLine * 100)}
                      onChange={(e) => {
                        const v = Number(e.target.value) / 100;
                        updateEntry(char.id, { footLine: Math.max(v, entry.headLine + 0.15) });
                      }}
                      className="w-full accent-blue-500"
                    />
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
