import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FlipHorizontal2,
  Maximize2,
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
import type { Character, HeightLineup, LineupCharEntry } from '../types';
import { Portal, useBodyScrollLock } from '../components/Portal';
import { ActionMorphButton, AnimatedTitle, JellySlider, useMotionPrefs } from '../components/TactileUI';
import { SPRING_BOUNCY, SPRING_LIQUID } from '../lib/motionPresets';
import { playClick, playPop } from '../lib/sound';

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

const MIN_BODY_SPAN = 0.45;

const HeightStageCharSlot = React.memo<{
  char: Character;
  entry: LineupCharEntry;
  trimmed?: TrimmedImageResult;
  idx: number;
  isActive: boolean;
  isHemat: boolean;
  panMode: boolean;
  unit: 'cm' | 'ft' | 'both';
  stageHeightPx: number;
  floorOffsetPx: number;
  slotWidth: number;
  renderedH: number;
  targetBodyPx: number;
  bottomOffset: number;
  onToggleActive: (charId: string) => void;
  onStartLineDrag: (charId: string, line: 'head' | 'foot', startY: number, startVal: number, renderedH: number) => void;
}>(({
  char,
  entry,
  trimmed,
  idx,
  isActive,
  isHemat,
  panMode,
  unit,
  stageHeightPx,
  floorOffsetPx,
  slotWidth,
  renderedH,
  targetBodyPx,
  bottomOffset,
  onToggleActive,
  onStartLineDrag,
}) => {
  const hasHeight = Boolean(char.heightCm);
  return (
    <motion.div
      exit={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.72, y: 22 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="relative flex flex-col items-center shrink-0 group"
      style={{
        width: `${slotWidth}px`,
        height: `${stageHeightPx}px`,
      }}
      onClick={() => {
        if (!panMode) {
          playPop();
          onToggleActive(char.id);
        }
      }}
    >
      {/* True height indicator line at top of head */}
      <motion.div
        initial={isHemat ? false : { scaleX: 0.4, opacity: 1 }}
        animate={{ scaleX: 1, opacity: 1 }}
        transition={
          isHemat
            ? { duration: 0.1 }
            : { ...SPRING_LIQUID, delay: Math.min(0.18, idx * 0.04) }
        }
        className="absolute inset-x-0 border-t-2 border-dotted pointer-events-none z-10 origin-center"
        style={{
          bottom: `${floorOffsetPx + targetBodyPx}px`,
          borderColor: char.themeColor,
        }}
      >
        <span
          className={`absolute left-1/2 -translate-x-1/2 ${
            idx % 2 === 0 ? '-top-5' : '-top-10'
          } px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-white whitespace-nowrap shadow-sm ${
            isActive ? 'ring-2 ring-white/90' : ''
          }`}
          style={{ backgroundColor: char.themeColor }}
        >
          {hasHeight ? `${char.heightCm} cm` : 'Isi tinggi!'}
        </span>
      </motion.div>

      {/* Artwork container positioned so footLine rests EXACTLY on floor line */}
      <motion.div
        initial={isHemat ? false : { y: -16, scaleY: 1.02, scaleX: 0.98, opacity: 1 }}
        animate={{ y: 0, scaleY: 1, scaleX: 1, opacity: 1 }}
        transition={
          isHemat
            ? { duration: 0.12 }
            : { ...SPRING_BOUNCY, delay: Math.min(0.16, idx * 0.04) }
        }
        className="absolute left-1/2 -translate-x-1/2 cursor-pointer origin-bottom"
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
              data-no-ptr="true"
              className="absolute inset-x-0 h-5 -translate-y-1/2 flex items-center cursor-ns-resize z-30 touch-none"
              style={{ top: `${entry.headLine * 100}%` }}
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onPointerDown={(e) => {
                e.stopPropagation();
                onStartLineDrag(char.id, 'head', e.clientY, entry.headLine, renderedH);
              }}
            >
              <div className="w-full border-t-2 border-rose-500" />
              <span className="absolute right-0 -top-4 px-1.5 py-0.5 rounded bg-rose-500 text-white text-[9px] font-bold whitespace-nowrap shadow-sm">
                Kepala
              </span>
            </div>

            <div
              data-no-ptr="true"
              className="absolute inset-x-0 h-5 -translate-y-1/2 flex items-center cursor-ns-resize z-30 touch-none"
              style={{ top: `${entry.footLine * 100}%` }}
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onPointerDown={(e) => {
                e.stopPropagation();
                onStartLineDrag(char.id, 'foot', e.clientY, entry.footLine, renderedH);
              }}
            >
              <div className="w-full border-t-2 border-blue-500" />
              <span className="absolute right-0 -bottom-4 px-1.5 py-0.5 rounded bg-blue-500 text-white text-[9px] font-bold whitespace-nowrap shadow-sm">
                Kaki
              </span>
            </div>
          </>
        )}
      </motion.div>

      {/* Label under floor — aligned identically with reference items */}
      <div className="absolute bottom-2 inset-x-0 h-[36px] flex flex-col items-center justify-center text-center pointer-events-none">
        <div className="text-[11px] font-display font-bold leading-tight truncate max-w-full px-1">
          {char.name.split(' ')[0]}
        </div>
        <div className="text-[10px] font-mono leading-tight opacity-75 whitespace-nowrap tabular-nums">
          {hasHeight ? (
            <>
              {unit !== 'ft' && `${char.heightCm} cm`}
              {unit === 'both' && ' · '}
              {unit !== 'cm' && cmToFeetInches(char.heightCm!)}
            </>
          ) : (
            '?'
          )}
        </div>
      </div>
    </motion.div>
  );
});

const HeightCalibrationCard = React.memo<{
  char: Character;
  entry: LineupCharEntry;
  idx: number;
  total: number;
  isActive: boolean;
  isHemat: boolean;
  heightDraft: string;
  onToggleActive: (charId: string) => void;
  onMove: (idx: number, dir: -1 | 1) => void;
  onUpdateEntry: (charId: string, partial: Partial<LineupCharEntry>) => void;
  onRemove: (charId: string) => void;
  onHeightDraftChange: (charId: string, val: string) => void;
  onSaveHeight: (char: Character, val: number) => Promise<void>;
}>(({
  char,
  entry,
  idx,
  total,
  isActive,
  isHemat,
  heightDraft,
  onToggleActive,
  onMove,
  onUpdateEntry,
  onRemove,
  onHeightDraftChange,
  onSaveHeight,
}) => (
  <motion.div
    initial={isHemat ? false : { opacity: 1, y: 8, scale: 0.985 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    exit={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: -8 }}
    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
    className={`p-4 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] space-y-2.5 ${
      isActive ? 'ring-2 ring-[#0047FF]' : ''
    }`}
  >
    <div className="flex items-center justify-between gap-2">
      <button
        onClick={() => onToggleActive(char.id)}
        className="font-display font-bold text-sm text-left truncate flex items-center gap-2 text-[#111318] dark:text-white"
      >
        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: char.themeColor }} />
        {char.name}
      </button>
      <div className="flex items-center gap-0.5">
        <button
          onClick={() => onMove(idx, -1)}
          disabled={idx === 0}
          className="p-1.5 rounded-md hover:bg-white dark:hover:bg-[#14161B] disabled:opacity-30"
          aria-label="Geser kiri"
        >
          <ChevronLeft size={14} />
        </button>
        <button
          onClick={() => onMove(idx, 1)}
          disabled={idx === total - 1}
          className="p-1.5 rounded-md hover:bg-white dark:hover:bg-[#14161B] disabled:opacity-30"
          aria-label="Geser kanan"
        >
          <ChevronRight size={14} />
        </button>
        <button
          onClick={() => onUpdateEntry(char.id, { flipX: !entry.flipX })}
          className={`p-1.5 rounded-md ${entry.flipX ? 'bg-[#0047FF] text-white' : 'hover:bg-white dark:hover:bg-[#14161B]'}`}
          title="Balik arah"
          aria-label="Balik arah"
        >
          <FlipHorizontal2 size={14} />
        </button>
        <button
          onClick={() => {
            playPop();
            onRemove(char.id);
          }}
          className="icon-trash-hover p-1.5 rounded-md text-rose-500 hover:bg-rose-500/10"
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
          value={heightDraft}
          onChange={(e) => onHeightDraftChange(char.id, e.target.value)}
          className="flex-1 px-2.5 py-1.5 rounded-md bg-white dark:bg-[#14161B] text-xs tabular-nums"
        />
        <button
          onClick={async () => {
            const val = Number(heightDraft);
            if (!val) return;
            await onSaveHeight(char, val);
          }}
          className="px-2.5 py-1.5 rounded-md bg-[#FF6B1A] text-white text-xs font-bold"
        >
          Simpan
        </button>
      </div>
    ) : (
      <div className="grid grid-cols-2 gap-3">
        <JellySlider
          label="Garis kepala"
          min={0}
          max={35}
          value={Math.round(entry.headLine * 100)}
          formatValue={(v) => `${v}%`}
          accentColor="#F43F5E"
          onChange={(num) => {
            const v = num / 100;
            onUpdateEntry(char.id, { headLine: Math.max(0, Math.min(v, entry.footLine - MIN_BODY_SPAN)) });
          }}
        />
        <JellySlider
          label="Garis kaki"
          min={65}
          max={100}
          value={Math.round(entry.footLine * 100)}
          formatValue={(v) => `${v}%`}
          accentColor="#0047FF"
          onChange={(num) => {
            const v = num / 100;
            onUpdateEntry(char.id, { footLine: Math.min(1, Math.max(v, entry.headLine + MIN_BODY_SPAN)) });
          }}
        />
      </div>
    )}
  </motion.div>
));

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
  const { isHemat } = useMotionPrefs();

  const ACTIVE_LINEUP_KEY = 'kk-active-lineup-v1';

  const [entries, setEntries] = useState<LineupCharEntry[]>(() => {
    try {
      const saved = window.localStorage.getItem(ACTIVE_LINEUP_KEY);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    if (lineups[0]?.entries?.length) return lineups[0].entries;
    return characters.slice(0, 3).map((c) => ({
      characterId: c.id,
      headLine: 0.01,
      footLine: 0.99,
      flipX: false,
    }));
  });

  // Persist working lineup (including empty 0/10) so switching menus never restores deleted defaults
  useEffect(() => {
    try {
      window.localStorage.setItem(ACTIVE_LINEUP_KEY, JSON.stringify(entries));
    } catch {
      // ignore storage errors
    }
  }, [entries]);

  const [backdrop, setBackdrop] = useState<HeightLineup['backdrop']>('grid');
  const [showAvgHuman, setShowAvgHuman] = useState(true);
  const [showDoor, setShowDoor] = useState(true);
  const [showMyHeight, setShowMyHeight] = useState(false);
  const [unit, setUnit] = useState<'cm' | 'ft' | 'both'>('both');
  const [unitSheetOpen, setUnitSheetOpen] = useState(false);
  const [backdropSheetOpen, setBackdropSheetOpen] = useState(false);
  useBodyScrollLock(unitSheetOpen || backdropSheetOpen);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panMode, setPanMode] = useState(false);
  const [trimmedMap, setTrimmedMap] = useState<Record<string, TrimmedImageResult>>({});
  const [activeEditId, setActiveEditId] = useState<string | null>(null);
  const [lineupName, setLineupName] = useState('');
  const [showSaveBar, setShowSaveBar] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [heightInputMap, setHeightInputMap] = useState<Record<string, string>>({});
  const [stageWidth, setStageWidth] = useState(() =>
    typeof window !== 'undefined' ? Math.min(960, Math.max(300, window.innerWidth - 36)) : 360
  );
  const autoFittedRef = useRef(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragLineRef = useRef<{
    charId: string;
    line: 'head' | 'foot';
    startY: number;
    startVal: number;
    renderedH: number;
  } | null>(null);
  const panDragRef = useRef<{ startX: number; origPan: number } | null>(null);
  const pointerRafRef = useRef<number | null>(null);
  const pendingPointerRef = useRef<{ clientX: number; clientY: number } | null>(null);

  useEffect(() => {
    return () => {
      if (pointerRafRef.current) cancelAnimationFrame(pointerRafRef.current);
    };
  }, []);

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

  // Determine vertical scale (px per cm) with tighter headroom so characters fill the stage boldly
  const maxHeightCm = useMemo(() => {
    let m = 180;
    for (const r of resolved) {
      if (r.char.heightCm && r.char.heightCm > m) m = r.char.heightCm;
    }
    if (showDoor && 200 > m) m = 200;
    if (showMyHeight && settings.userHeightCm > m) m = settings.userHeightCm;
    return Math.ceil((m + 8) / 10) * 10;
  }, [resolved, showDoor, showMyHeight, settings.userHeightCm]);

  const isNarrowStage = stageWidth > 0 && stageWidth < 520;
  const stageHeightPx = isNarrowStage ? 450 : 470;
  const floorOffsetPx = 54;
  const usableHeightPx = stageHeightPx - floorOffsetPx - 18;
  const basePxPerCm = usableHeightPx / maxHeightCm;
  const pxPerCm = basePxPerCm * zoom;

  const getSafeBodySpan = (headLine: number, footLine: number) =>
    Math.max(MIN_BODY_SPAN, Math.min(1, footLine - headLine));

  const getCharSlotWidth = (
    cm: number,
    headLine: number,
    footLine: number,
    trimmed?: TrimmedImageResult,
    scale = 1
  ) => {
    const bodySpan = getSafeBodySpan(headLine, footLine);
    const rawH = ((cm * basePxPerCm) / bodySpan) * scale;
    const renderedH = Math.min(usableHeightPx * 1.38 * scale, rawH);
    const ratio = trimmed ? Math.max(0.3, Math.min(0.66, trimmed.width / trimmed.height)) : 0.42;
    return Math.max(isNarrowStage ? 42 : 56, Math.min(200, renderedH * ratio));
  };

  const computeFitZoom = useMemo(() => {
    return (availW: number) => {
      if (availW <= 0) return 1;
      const isNarrow = availW < 520;
      const sidePad = isNarrow ? 30 : 88;
      const gap = isNarrow ? 6 : 20;
      const slots: number[] = [];
      if (showDoor) slots.push(Math.max(28, 78 * basePxPerCm));
      if (showAvgHuman) slots.push(Math.max(22, 48 * basePxPerCm));
      for (const r of resolved) {
        const cm = r.char.heightCm || 170;
        const bodySpan = getSafeBodySpan(r.entry.headLine, r.entry.footLine);
        const h1 = Math.min(usableHeightPx * 1.38, (cm * basePxPerCm) / bodySpan);
        const ratio = r.trimmed ? Math.max(0.3, Math.min(0.66, r.trimmed.width / r.trimmed.height)) : 0.42;
        slots.push(Math.max(isNarrow ? 40 : 52, h1 * ratio));
      }
      if (!slots.length) return 1;
      const contentAt1 = slots.reduce((a, b) => a + b, 0) + gap * Math.max(0, slots.length - 1);
      const fit = (availW - sidePad) / Math.max(1, contentAt1);
      // Bold vertical fill on phones & desktop without excessive headroom
      return Math.max(0.68, Math.min(1.42, Number(fit.toFixed(2))));
    };
  }, [basePxPerCm, usableHeightPx, resolved, showDoor, showAvgHuman]);

  // Track stage container width synchronously on mount and on resize
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const w = el.clientWidth;
    if (w > 0) setStageWidth(w);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastW = el.clientWidth;
    const ro = new ResizeObserver((roEntries) => {
      const w = Math.round(roEntries[0]?.contentRect?.width || 0);
      if (w > 0 && w !== lastW) {
        lastW = w;
        setStageWidth(w);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fitSignature = `${entries.map((e) => e.characterId).join(',')}|${showDoor ? 1 : 0}|${showAvgHuman ? 1 : 0}|${Object.keys(trimmedMap).length}`;
  const lastFitSigRef = useRef('');

  useEffect(() => {
    if (stageWidth <= 0 || !resolved.length) return;
    if (!autoFittedRef.current || lastFitSigRef.current !== fitSignature) {
      autoFittedRef.current = true;
      lastFitSigRef.current = fitSignature;
      setZoom(computeFitZoom(stageWidth));
      setPanX(0);
    }
  }, [stageWidth, resolved.length, fitSignature, computeFitZoom]);

  const handleFitToScreen = () => {
    playClick();
    const w = stageRef.current?.clientWidth || stageWidth;
    if (w > 0) {
      setZoom(computeFitZoom(w));
      setPanX(0);
      if (stageRef.current) stageRef.current.scrollLeft = 0;
    }
  };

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

  const updateEntry = useCallback((charId: string, partial: Partial<LineupCharEntry>) => {
    setEntries((prev) =>
      prev.map((e) => (e.characterId === charId ? { ...e, ...partial } : e))
    );
  }, []);

  const moveEntry = useCallback((idx: number, dir: -1 | 1) => {
    setEntries((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  }, []);

  const toggleActiveEdit = useCallback((charId: string) => {
    setActiveEditId((prev) => (prev === charId ? null : charId));
  }, []);

  const removeEntry = useCallback((charId: string) => {
    setEntries((prev) => prev.filter((e) => e.characterId !== charId));
  }, []);

  const startLineDrag = useCallback(
    (charId: string, line: 'head' | 'foot', startY: number, startVal: number, renderedH: number) => {
      dragLineRef.current = { charId, line, startY, startVal, renderedH };
    },
    []
  );

  const handleHeightDraftChange = useCallback((charId: string, val: string) => {
    setHeightInputMap((p) => ({ ...p, [charId]: val }));
  }, []);

  const handleQuickSaveHeight = useCallback(
    async (char: Character, val: number) => {
      await saveCharacter({ ...char, heightCm: val });
      pushToast({ text: `Tinggi ${char.name} diatur ${val} cm.`, kind: 'success' });
    },
    [saveCharacter, pushToast]
  );

  // Pointer listeners for dragging head/foot line (RAF-coalesced: max 1 setState per frame)
  const handleStagePointerMove = (e: React.PointerEvent) => {
    if (!dragLineRef.current && !panDragRef.current) return;
    pendingPointerRef.current = { clientX: e.clientX, clientY: e.clientY };
    if (pointerRafRef.current) return;
    pointerRafRef.current = requestAnimationFrame(() => {
      pointerRafRef.current = null;
      const pos = pendingPointerRef.current;
      if (!pos) return;
      if (dragLineRef.current) {
        const { charId, line, startY, startVal, renderedH } = dragLineRef.current;
        const dy = pos.clientY - startY;
        const fracDelta = dy / Math.max(40, renderedH);
        const nextVal = Math.max(0, Math.min(1, startVal + fracDelta));
        setEntries((prev) =>
          prev.map((cur) => {
            if (cur.characterId !== charId) return cur;
            return line === 'head'
              ? { ...cur, headLine: Math.max(0, Math.min(nextVal, cur.footLine - MIN_BODY_SPAN)) }
              : { ...cur, footLine: Math.min(1, Math.max(nextVal, cur.headLine + MIN_BODY_SPAN)) };
          })
        );
        return;
      }
      if (panDragRef.current) {
        setPanX(panDragRef.current.origPan + (pos.clientX - panDragRef.current.startX));
      }
    });
  };

  const handleStagePointerUp = () => {
    dragLineRef.current = null;
    panDragRef.current = null;
    pendingPointerRef.current = null;
    if (pointerRafRef.current) {
      cancelAnimationFrame(pointerRafRef.current);
      pointerRafRef.current = null;
    }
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
    <div className="space-y-5 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <AnimatedTitle text="Banding tinggi" accentColor="#0047FF" />
          <p className="text-sm text-[#111318]/60 dark:text-white/60">
            Skala otomatis presisi lintas universe (maks. 10). Klik karakter untuk menggeser garis kepala dan kaki.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            onClick={() => setAddOpen((v) => !v)}
            disabled={entries.length >= 10}
            className="min-h-[42px] px-4 rounded-md bg-[#0047FF] hover:opacity-90 text-white text-sm font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            <motion.span
              animate={{ rotate: addOpen ? 45 : 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex"
            >
              <Plus size={16} />
            </motion.span>{' '}
            Tambah ({entries.length}/10)
          </motion.button>
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            onClick={() => setShowSaveBar((v) => !v)}
            className="min-h-[42px] px-3.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-xs font-bold flex items-center gap-1.5"
          >
            <Save size={15} /> Simpan
          </motion.button>
          <ActionMorphButton
            sound="none"
            onAction={handleDownloadPng}
            icon={<Download size={15} />}
            label="Unduh PNG"
            doneLabel="Diunduh!"
            className="min-h-[42px] px-3.5 rounded-xl bg-[#111318] dark:bg-white text-white dark:text-[#111318] text-xs font-bold flex items-center gap-1.5"
          />
        </div>
      </div>

      {/* Add Character Picker */}
      <AnimatePresence>
        {addOpen && (
          <motion.div
            initial={isHemat ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={isHemat ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="p-4 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] space-y-2.5"
          >
            <div className="flex items-center justify-between text-sm font-bold text-[#111318] dark:text-white">
              <span>Pilih karakter untuk ditambahkan</span>
              <button onClick={() => setAddOpen(false)} className="p-1">
                <X size={16} />
              </button>
            </div>
            {availableToAdd.length === 0 ? (
              <p className="text-xs text-[#111318]/55 dark:text-white/55">Semua karakter sudah ada di panggung ukur.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {availableToAdd.map((c) => (
                  <motion.button
                    whileTap={isHemat ? undefined : { scale: 0.94 }}
                    key={c.id}
                    onClick={() => {
                      if (entries.length >= 10) return;
                      playPop();
                      setEntries((prev) => [
                        ...prev,
                        { characterId: c.id, headLine: 0.01, footLine: 0.99, flipX: false },
                      ]);
                    }}
                    className="px-3 py-2 rounded-md bg-white dark:bg-[#14161B] text-xs font-bold flex items-center gap-2 hover:bg-[#0047FF] hover:text-white transition-colors"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: c.themeColor }}
                    />
                    {c.name} ({c.heightCm ? `${c.heightCm} cm` : 'belum diisi'})
                  </motion.button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Save Lineup Bar */}
      <AnimatePresence>
        {showSaveBar && (
          <motion.div
            initial={isHemat ? { opacity: 0 } : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={isHemat ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-wrap items-center gap-2 p-3.5 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129]"
          >
            <input
              value={lineupName}
              onChange={(e) => setLineupName(e.target.value)}
              placeholder="Nama susunan (mis. Tim Ekspedisi)…"
              className="input-glow flex-1 min-w-[200px] px-3 py-2 rounded-md bg-white dark:bg-[#14161B] text-sm text-[#111318] dark:text-white"
            />
            <ActionMorphButton
              sound="none"
              onAction={handleSaveLineup}
              icon={<Save size={14} />}
              label="Simpan susunan"
              doneLabel="Tersimpan!"
              className="px-4 py-2 rounded-xl bg-[#2BB673] text-white text-xs font-bold"
            />
            {lineups.map((lu) => (
              <div
                key={lu.id}
                className="flex items-center gap-1 bg-white dark:bg-[#14161B] px-2.5 py-1.5 rounded-md text-xs"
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
                  className="font-bold hover:underline"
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
          </motion.div>
        )}
      </AnimatePresence>

      {/* Studio Controls Toolbar */}
      <div className="flex flex-wrap items-center gap-2 py-2.5 border-y border-[#111318]/10 dark:border-white/10">
        <button
          type="button"
          onClick={() => {
            playClick();
            setBackdropSheetOpen(true);
          }}
          className="min-h-[38px] px-3 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] text-xs font-bold text-[#111318] dark:text-white inline-flex items-center gap-1.5"
        >
          <span>Latar: {BACKDROPS[backdrop].label}</span>
          <ChevronDown size={14} className="opacity-65" />
        </button>

        <button
          type="button"
          onClick={() => {
            playClick();
            setUnitSheetOpen(true);
          }}
          className="min-h-[38px] px-3 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] text-xs font-bold text-[#111318] dark:text-white inline-flex items-center gap-1.5"
        >
          <span>
            {unit === 'both' ? 'cm & kaki/inci' : unit === 'cm' ? 'Hanya cm' : 'Hanya kaki/inci'}
          </span>
          <ChevronDown size={14} className="opacity-65" />
        </button>

        <button
          onClick={() => setShowAvgHuman((v) => !v)}
          className={`min-h-[38px] px-3 rounded-md text-xs font-bold transition-colors ${
            showAvgHuman ? 'bg-[#0047FF] text-white' : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318]/75 dark:text-white/75'
          }`}
        >
          Manusia (170)
        </button>
        <button
          onClick={() => setShowDoor((v) => !v)}
          className={`min-h-[38px] px-3 rounded-md text-xs font-bold transition-colors ${
            showDoor ? 'bg-[#0047FF] text-white' : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318]/75 dark:text-white/75'
          }`}
        >
          Pintu (200)
        </button>
        <button
          onClick={() => setShowMyHeight((v) => !v)}
          className={`min-h-[38px] px-3 rounded-md text-xs font-bold transition-colors ${
            showMyHeight ? 'bg-[#0047FF] text-white' : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318]/75 dark:text-white/75'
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
            className="w-16 min-h-[38px] px-2 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] font-mono text-xs font-bold text-center tabular-nums"
            aria-label="Tinggiku dalam cm"
          />
        )}

        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => setPanMode((v) => !v)}
            className={`min-h-[38px] min-w-[38px] rounded-md flex items-center justify-center ${
              panMode ? 'bg-[#111318] dark:bg-white text-white dark:text-[#111318]' : 'bg-[#EEF1F5] dark:bg-[#1E2129]'
            }`}
            title="Mode geser kanvas"
            aria-label="Mode geser kanvas"
          >
            <Move size={15} />
          </button>
          <button
            onClick={handleFitToScreen}
            className="min-h-[38px] px-2.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] hover:bg-[#0047FF] hover:text-white transition-colors text-xs font-bold flex items-center gap-1"
            title="Pas layar"
            aria-label="Pas layar"
          >
            <Maximize2 size={13} />
            <span className="hidden sm:inline">Pas layar</span>
          </button>
          <button
            onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
            className="min-h-[38px] min-w-[38px] rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] flex items-center justify-center"
            aria-label="Perkecil"
          >
            <ZoomOut size={15} />
          </button>
          <span className="font-mono text-xs font-bold w-11 text-center tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
            className="min-h-[38px] min-w-[38px] rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] flex items-center justify-center"
            aria-label="Perbesar"
          >
            <ZoomIn size={15} />
          </button>
        </div>
      </div>

      {/* Main Measurement Canvas */}
      <div
        ref={stageRef}
        data-no-ptr={panMode ? 'true' : undefined}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerLeave={handleStagePointerUp}
        onPointerDown={(e) => {
          if (panMode) {
            panDragRef.current = { startX: e.clientX, origPan: panX };
          }
        }}
        className={`relative rounded-xl overflow-x-auto overflow-y-hidden scrollbar-none overscroll-x-contain border border-[#111318]/10 dark:border-white/10 select-none ${
          panMode ? 'cursor-grab active:cursor-grabbing touch-none' : 'touch-pan-x touch-pan-y'
        }`}
        style={{
          background: bd.bg,
          color: bd.fg,
          height: `${stageHeightPx}px`,
        }}
      >
        {/* Horizontal Ruler Grid */}
        {rulerMarks.map((cm, idx) => {
          const bottomPx = floorOffsetPx + cm * pxPerCm;
          if (bottomPx > stageHeightPx + 10) return null;
          return (
            <div
              key={cm}
              className="absolute left-0 right-0 pointer-events-none flex items-end"
              style={{ bottom: `${bottomPx}px` }}
            >
              <motion.div
                className="w-full origin-left"
                initial={false}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.14 }}
                style={{
                  borderBottom: cm === 0 ? `2px solid ${bd.fg}` : `1px dashed ${bd.grid}`,
                }}
              />
              <span
                className="absolute left-1.5 bottom-0.5 px-1 rounded bg-white/55 dark:bg-black/35 text-[9px] sm:text-[10px] font-mono tabular-nums font-semibold opacity-85 whitespace-nowrap"
                style={{ color: bd.fg }}
              >
                {unit !== 'ft' && `${cm}`}
                {unit === 'cm' && <span className="hidden sm:inline">cm</span>}
                {unit === 'both' && <span className="hidden sm:inline">cm / </span>}
                {unit === 'both' && <span className="sm:hidden">·</span>}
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
            <div className="w-full border-t-2 border-dashed border-[#0047FF]" />
            <span className="absolute right-3 -top-5 px-2 py-0.5 rounded bg-[#0047FF] text-white text-[10px] font-bold font-mono tabular-nums">
              Tinggiku {settings.userHeightCm} cm
            </span>
          </div>
        )}

        {/* Standing lineup row */}
        <div
          className="absolute left-0 bottom-0 flex items-end justify-center gap-3 sm:gap-7 pl-12 pr-6 sm:px-14"
          style={{
            height: `${stageHeightPx}px`,
            transform: `translateX(${panX}px)`,
            minWidth: '100%',
            width: 'max-content',
          }}
        >
          {/* Door reference */}
          {showDoor && (
            <div className="relative flex flex-col items-center shrink-0" style={{ height: `${stageHeightPx}px` }}>
              <div
                className="absolute left-1/2 -translate-x-1/2 border-2 border-amber-800/60 bg-amber-900/10 rounded-t-md"
                style={{
                  bottom: `${floorOffsetPx}px`,
                  height: `${200 * pxPerCm}px`,
                  width: `${Math.max(28, 78 * pxPerCm)}px`,
                }}
              >
                <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-amber-800/70 absolute right-1.5 sm:right-2 top-1/2" />
              </div>
              <div
                className="absolute bottom-2 inset-x-0 h-[36px] flex flex-col items-center justify-center text-center pointer-events-none"
                style={{ minWidth: '58px' }}
              >
                <div className="text-[11px] font-display font-bold leading-tight whitespace-nowrap opacity-85">
                  Pintu
                </div>
                <div className="text-[10px] font-mono leading-tight opacity-65 whitespace-nowrap tabular-nums">
                  200 cm
                </div>
              </div>
            </div>
          )}

          {/* Average human reference */}
          {showAvgHuman && (
            <div className="relative flex flex-col items-center shrink-0" style={{ height: `${stageHeightPx}px`, width: `${Math.max(46, 52 * pxPerCm)}px` }}>
              <div
                className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center opacity-35"
                style={{
                  bottom: `${floorOffsetPx}px`,
                  height: `${170 * pxPerCm}px`,
                  width: `${Math.max(22, 48 * pxPerCm)}px`,
                }}
              >
                <div className="rounded-full bg-current" style={{ width: '40%', height: '14%' }} />
                <div className="rounded-t-xl bg-current mt-1" style={{ width: '68%', height: '42%' }} />
                <div className="flex gap-1 w-[58%] h-[44%]">
                  <div className="flex-1 bg-current rounded-b-md" />
                  <div className="flex-1 bg-current rounded-b-md" />
                </div>
              </div>
              <div className="absolute bottom-2 inset-x-0 h-[36px] flex flex-col items-center justify-center text-center pointer-events-none">
                <div className="text-[11px] font-display font-bold leading-tight whitespace-nowrap opacity-85">
                  Manusia
                </div>
                <div className="text-[10px] font-mono leading-tight opacity-65 whitespace-nowrap tabular-nums">
                  170 cm
                </div>
              </div>
            </div>
          )}

          {/* Characters */}
          <AnimatePresence>
          {resolved.map(({ entry, char, trimmed }, idx) => {
            const cm = char.heightCm || 170;
            const bodySpan = getSafeBodySpan(entry.headLine, entry.footLine);
            const targetBodyPx = cm * pxPerCm;
            const maxAllowedH = usableHeightPx * 1.38 * Math.max(1, zoom);
            const renderedH = Math.min(maxAllowedH, targetBodyPx / bodySpan);
            const bottomOffset = floorOffsetPx - renderedH * (1 - entry.footLine);
            const slotWidth = getCharSlotWidth(cm, entry.headLine, entry.footLine, trimmed, zoom);

            return (
              <HeightStageCharSlot
                key={char.id}
                char={char}
                entry={entry}
                trimmed={trimmed}
                idx={idx}
                isActive={activeEditId === char.id}
                isHemat={isHemat}
                panMode={panMode}
                unit={unit}
                stageHeightPx={stageHeightPx}
                floorOffsetPx={floorOffsetPx}
                slotWidth={slotWidth}
                renderedH={renderedH}
                targetBodyPx={targetBodyPx}
                bottomOffset={bottomOffset}
                onToggleActive={toggleActiveEdit}
                onStartLineDrag={startLineDrag}
              />
            );
          })}
          </AnimatePresence>
        </div>
      </div>

      {/* Difference Summary */}
      {diffs && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] text-sm">
          <div>
            Tertinggi: <strong>{diffs.tallest.char.name}</strong> ({diffs.tallest.char.heightCm} cm)
            <span className="mx-2 text-[#111318]/25 dark:text-white/25">/</span>
            Terpendek: <strong>{diffs.shortest.char.name}</strong> ({diffs.shortest.char.heightCm} cm)
          </div>
          <div className="font-bold text-[#0047FF] dark:text-[#5B8CFF] tabular-nums">
            Selisih: {diffs.gap} cm ({cmToFeetInches(diffs.gap)})
          </div>
        </div>
      )}

      {/* Per-character Calibration & Order Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        <AnimatePresence>
          {resolved.map(({ entry, char }, idx) => (
            <HeightCalibrationCard
              key={char.id}
              char={char}
              entry={entry}
              idx={idx}
              total={resolved.length}
              isActive={activeEditId === char.id}
              isHemat={isHemat}
              heightDraft={heightInputMap[char.id] || ''}
              onToggleActive={toggleActiveEdit}
              onMove={moveEntry}
              onUpdateEntry={updateEntry}
              onRemove={removeEntry}
              onHeightDraftChange={handleHeightDraftChange}
              onSaveHeight={handleQuickSaveHeight}
            />
          ))}
        </AnimatePresence>
      </div>

      {/* Themed Bottom Sheet: Unit Picker (replaces native OS select) */}
      <Portal>
        <AnimatePresence>
          {unitSheetOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setUnitSheetOpen(false)}
            className="fixed inset-0 z-[66] bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              drag={isHemat ? false : 'y'}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.04, bottom: 0.45 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 80 || info.velocity.y > 360) {
                  setUnitSheetOpen(false);
                }
              }}
              initial={isHemat ? { opacity: 0 } : { y: '100%' }}
              animate={{ y: 0, opacity: 1 }}
              exit={isHemat ? { opacity: 0 } : { y: '100%' }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#181B23] border-t sm:border border-[#111318]/12 dark:border-white/14 shadow-2xl p-5 pb-safe space-y-3 touch-pan-x"
            >
              <div className="w-10 h-1.5 rounded-full bg-[#111318]/20 dark:bg-white/25 mx-auto sm:hidden cursor-grab" />
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg text-[#111318] dark:text-white">
                  Satuan penggaris
                </h3>
                <button
                  onClick={() => setUnitSheetOpen(false)}
                  className="p-2 rounded-lg hover:bg-[#EEF1F5] dark:hover:bg-[#1E2129]"
                  aria-label="Tutup"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="space-y-1.5">
                {([
                  ['both', 'cm & kaki/inci', 'Tampilkan kedua satuan berdampingan'],
                  ['cm', 'Hanya cm', 'Sentimeter saja (lebih ringkas)'],
                  ['ft', 'Hanya kaki/inci', 'Standar kaki & inci (ft/in)'],
                ] as const).map(([val, lbl, desc]) => {
                  const act = unit === val;
                  return (
                    <button
                      key={val}
                      onClick={() => {
                        playPop();
                        setUnit(val);
                        setUnitSheetOpen(false);
                      }}
                      className={`w-full px-4 py-3 rounded-xl text-left flex items-center justify-between gap-3 transition-colors ${
                        act
                          ? 'bg-[#0047FF] text-white'
                          : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-bold">{lbl}</div>
                        <div className={`text-xs ${act ? 'text-white/80' : 'opacity-60'}`}>{desc}</div>
                      </div>
                      {act && <Check size={18} />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </Portal>

      {/* Themed Bottom Sheet: Backdrop Picker */}
      <Portal>
        <AnimatePresence>
          {backdropSheetOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setBackdropSheetOpen(false)}
              className="fixed inset-0 z-[66] bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
            >
              <motion.div
                drag={isHemat ? false : 'y'}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0.04, bottom: 0.45 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 80 || info.velocity.y > 360) {
                    setBackdropSheetOpen(false);
                  }
                }}
                initial={isHemat ? { opacity: 0 } : { y: '100%' }}
                animate={{ y: 0, opacity: 1 }}
                exit={isHemat ? { opacity: 0 } : { y: '100%' }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#181B23] border-t sm:border border-[#111318]/12 dark:border-white/14 shadow-2xl p-5 pb-safe space-y-3 touch-pan-x"
              >
                <div className="w-10 h-1.5 rounded-full bg-[#111318]/20 dark:bg-white/25 mx-auto sm:hidden cursor-grab" />
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-lg text-[#111318] dark:text-white">
                    Latar panggung ukur
                  </h3>
                  <button
                    onClick={() => setBackdropSheetOpen(false)}
                    className="p-2 rounded-lg hover:bg-[#EEF1F5] dark:hover:bg-[#1E2129]"
                    aria-label="Tutup"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {(Object.entries(BACKDROPS) as [HeightLineup['backdrop'], (typeof BACKDROPS)['grid']][]).map(
                    ([key, meta]) => {
                      const act = backdrop === key;
                      return (
                        <button
                          key={key}
                          onClick={() => {
                            playPop();
                            setBackdrop(key);
                            setBackdropSheetOpen(false);
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors ${
                            act
                              ? 'bg-[#0047FF] text-white'
                              : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white'
                          }`}
                        >
                          <span
                            className="w-9 h-7 rounded-md border border-black/15 shrink-0"
                            style={{ background: meta.bg }}
                          />
                          <span className="flex-1 text-sm font-bold">{meta.label}</span>
                          {act && <Check size={17} />}
                        </button>
                      );
                    }
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </Portal>
    </div>
  );
};
