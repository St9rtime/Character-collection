import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, HelpCircle, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Character, TierList, TierRow } from '../types';
import { CharImage } from '../components/CharImage';
import { Portal, useBodyScrollLock } from '../components/Portal';
import { getScrollContainer, getScrollTop, setScrollTop } from '../lib/scrollContainer';
import {
  playDuckQuack,
  playGlassCrack,
  playGlassShatter,
  playGoldChime,
  playIceFreeze,
  playPop,
  playRainbowChord,
  playSuccess,
  playWaterSplash,
  playWaterWobble,
  playWaveWhoosh,
  playWhaleSong,
} from '../lib/sound';
import { exportCleanTierPng } from '../components/tier/exportTierPng';
import { LiquidGlassWipe } from '../components/tier/LiquidGlassWipe';
import { TierSettingsSheet } from '../components/tier/TierSettingsSheet';
import {
  BUILTIN_SD_ID,
  cloneRowsForNewTemplate,
  getTierLabelSizeClass,
  makeTierListId,
  resolveTierTemplates,
} from '../components/tier/tierTemplates';
import {
  RubberDuckSprite,
  TierEasterEggOverlay,
  WhaleBehindGlass,
  detectTierCircleGesture,
  type SplashParticle,
  type TrailPoint,
} from '../components/tier/TierEasterEggEffects';

const TIER_EGGS_STORAGE_KEY = 'kk_tier_easter_eggs_v1';

type TierEggId =
  | 'gold_rain'
  | 'ice_freeze'
  | 'vortex'
  | 'tidal_wave'
  | 'whale'
  | 'pinch_bubbles'
  | 'rubber_duck'
  | 'master_air';

const BASE_EGGS: TierEggId[] = [
  'gold_rain',
  'ice_freeze',
  'vortex',
  'tidal_wave',
  'whale',
  'pinch_bubbles',
  'rubber_duck',
];

function loadFoundEggs(): TierEggId[] {
  try {
    const raw = window.localStorage.getItem(TIER_EGGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveFoundEggs(ids: TierEggId[]) {
  try {
    window.localStorage.setItem(TIER_EGGS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore privacy/quota errors
  }
}

interface RippleState {
  id: string;
  x: number;
  y: number;
}

interface ActiveDragState {
  charId: string;
  originRowId: string | 'pool';
  startX: number;
  startY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hoverRowId: string | 'pool' | null;
}

interface TierCardProps {
  char: Character;
  selected: boolean;
  isDraggingThis: boolean;
  isJellyBouncing: boolean;
  isBubbleMode: boolean;
  reduceMotion: boolean;
  onCardPointerDown: (e: React.PointerEvent<HTMLButtonElement>, char: Character) => void;
  onOpenChar: (id: string) => void;
}

const TierCharCard: React.FC<TierCardProps> = ({
  char,
  selected,
  isDraggingThis,
  isJellyBouncing,
  isBubbleMode,
  reduceMotion,
  onCardPointerDown,
  onOpenChar,
}) => {
  const [ripple, setRipple] = useState<RippleState | null>(null);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; px: number; py: number } | null>(null);
  const cardRef = useRef<HTMLButtonElement>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const el = cardRef.current;
    if (el && !reduceMotion) {
      const r = el.getBoundingClientRect();
      setRipple({
        id: `${Date.now()}`,
        x: e.clientX - r.left,
        y: e.clientY - r.top,
      });
      window.setTimeout(() => setRipple(null), 520);
    }
    onCardPointerDown(e, char);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (reduceMotion || isBubbleMode || isDraggingThis) return;
    if (e.pointerType === 'touch') return; // Keep touch scroll buttery smooth
    const el = cardRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    const ny = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
    setTilt({
      rx: -ny * 10,
      ry: nx * 10,
      px: nx * 4,
      py: ny * 3,
    });
  };

  const handlePointerLeave = () => setTilt(null);

  const tiltTransform =
    tilt && !reduceMotion && !isBubbleMode
      ? `perspective(520px) rotateX(${tilt.rx.toFixed(1)}deg) rotateY(${tilt.ry.toFixed(1)}deg) translate3d(0, -2px, 0)`
      : 'perspective(520px) rotateX(0deg) rotateY(0deg)';

  return (
    <button
      ref={cardRef}
      type="button"
      data-tier-card="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onOpenChar(char.id);
      }}
      title={`${char.name} — ketuk untuk pilih, tahan & seret untuk pindah, ketuk ganda untuk profil`}
      className={`group relative select-none touch-pan-y cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-[#0047FF] focus-visible:outline-offset-2 transition-transform duration-200 ${
        isBubbleMode
          ? 'w-[74px] h-[74px] rounded-full kk-tier-bubble-float'
          : 'w-[72px] h-[82px] sm:w-[80px] sm:h-[90px] rounded-2xl'
      } ${isJellyBouncing && !reduceMotion ? 'kk-tier-jelly' : ''}`}
      style={{
        opacity: isDraggingThis ? 0.25 : 1,
        transform: isDraggingThis ? 'scale3d(0.92, 0.92, 1)' : tiltTransform,
        willChange: 'transform, opacity',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
    >
      {/* Layered glass card base */}
      <div
        className={`relative w-full h-full ${
          isBubbleMode
            ? 'rounded-full border border-white/80 dark:border-white/40'
            : 'rounded-2xl bg-white/85 dark:bg-[#1B2234]/88 border border-white/80 dark:border-white/20'
        } overflow-visible`}
        style={{
          background: isBubbleMode
            ? `radial-gradient(circle at 30% 24%, rgba(255,255,255,0.75) 0%, ${char.themeColor}55 58%, ${char.themeColor}88 100%)`
            : undefined,
          boxShadow: selected
            ? `0 0 0 2.5px #0047FF, 0 12px 24px -8px rgba(0,71,255,0.48), inset 0 1px 0 rgba(255,255,255,0.75)`
            : '0 8px 18px -8px rgba(15,23,42,0.34), 0 2px 5px rgba(15,23,42,0.12), inset 0 1px 0 rgba(255,255,255,0.45)',
        }}
      >
        {/* Parallax popped-out character portrait */}
        <div
          className={`absolute overflow-hidden ${
            isBubbleMode
              ? 'inset-1 rounded-full'
              : 'inset-x-0.5 -top-2.5 bottom-4 rounded-xl'
          }`}
          style={{
            transform:
              tilt && !reduceMotion && !isBubbleMode
                ? `translate3d(${tilt.px.toFixed(1)}px, ${tilt.py.toFixed(1)}px, 0)`
                : undefined,
            transition: 'transform 160ms ease-out',
            boxShadow: '0 6px 12px -6px rgba(15,23,42,0.38)',
          }}
        >
          <CharImage
            src={char.avatarUrl || char.fullBodyUrl}
            alt={char.name}
            accent={char.themeColor}
            className="w-full h-full pointer-events-none"
          />
          {/* Specular corner sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(135deg, rgba(255,255,255,0.36) 0%, transparent 45%)',
            }}
          />
        </div>

        {/* Name strip (hidden in bubble mode for pure glossy orb look) */}
        {!isBubbleMode && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[19px] rounded-b-2xl bg-white/85 dark:bg-[#141824]/88 flex items-center justify-center px-1 border-t border-white/40 dark:border-white/10">
            <span className="text-[10px] font-bold text-[#111318] dark:text-white truncate leading-none">
              {char.name.split(' ')[0]}
            </span>
          </div>
        )}

        {/* Touch-origin ripple ring */}
        {ripple && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ${
              isBubbleMode ? 'rounded-full' : 'rounded-2xl'
            } overflow-hidden`}
          >
            <span
              key={ripple.id}
              className="kk-tier-ripple absolute rounded-full border-2 border-white/90"
              style={{
                left: ripple.x,
                top: ripple.y,
                width: 48,
                height: 48,
                backgroundColor: 'rgba(56, 189, 248, 0.35)',
              }}
            />
          </div>
        )}
      </div>
    </button>
  );
};

export const TierListView: React.FC = () => {
  const {
    activeMenu,
    tierLists,
    characters,
    fandoms,
    saveTierList,
    deleteTierList,
    updateSettings,
    openCharacter,
    pushToast,
    settings,
    unlockCompareEasterEgg,
  } = useApp();

  const osReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const reduceMotion = osReduced || !settings.animationsEnabled;

  // Ensure the 3 built-in templates exist while keeping legacy placements in S–D
  const resolved = useMemo(() => resolveTierTemplates(tierLists), [tierLists]);
  const allTemplates = resolved.all;
  const allTemplatesRef = useRef(allTemplates);
  allTemplatesRef.current = allTemplates;
  const seededOnceRef = useRef(false);

  useEffect(() => {
    if (seededOnceRef.current || resolved.toSeed.length === 0) return;
    seededOnceRef.current = true;
    resolved.toSeed.forEach((tpl) => {
      void saveTierList(tpl);
    });
  }, [resolved.toSeed, saveTierList]);

  const [activeTierId, setActiveTierId] = useState<string>(
    () => settings.activeTierListId || BUILTIN_SD_ID
  );
  const pendingSwitchIdRef = useRef<string | null>(null);

  // Sync active template choice when settings load from IndexedDB without racing local switches
  useEffect(() => {
    const targetId = settings.activeTierListId;
    if (!targetId) return;
    if (pendingSwitchIdRef.current && pendingSwitchIdRef.current !== targetId) {
      return;
    }
    if (pendingSwitchIdRef.current === targetId) {
      pendingSwitchIdRef.current = null;
    }
    if (allTemplatesRef.current.some((t) => t.id === targetId)) {
      setActiveTierId((prev) => (prev === targetId ? prev : targetId));
    }
  }, [settings.activeTierListId]);

  const activeTier: TierList = useMemo(() => {
    return (
      allTemplates.find((t) => t.id === activeTierId) ||
      allTemplates[0]
    );
  }, [allTemplates, activeTierId]);

  const hiddenSet = useMemo(
    () => new Set(activeTier.hiddenCharacterIds || []),
    [activeTier.hiddenCharacterIds]
  );

  const hasLongRowLabel = useMemo(
    () => activeTier.rows.some((r) => r.label.trim().length > 4),
    [activeTier.rows]
  );

  // Brief <= 0.6s Liquid Glass Wipe strictly over Tier List area; auto-unmounts after completion
  const [wipeState, setWipeState] = useState<{ key: number; active: boolean }>({
    key: 0,
    active: false,
  });
  const wipeTimerRef = useRef<number | null>(null);
  const wipeTokenRef = useRef(0);

  const triggerGlassWipe = useCallback(
    (pendingWork?: Promise<unknown>) => {
      wipeTokenRef.current += 1;
      const token = wipeTokenRef.current;
      if (wipeTimerRef.current !== null) {
        window.clearTimeout(wipeTimerRef.current);
        wipeTimerRef.current = null;
      }
      setWipeState((prev) => ({ key: prev.key + 1, active: true }));

      const sweepMs = reduceMotion ? 280 : 560;
      const sweepDone = new Promise<void>((resolve) => {
        wipeTimerRef.current = window.setTimeout(() => {
          wipeTimerRef.current = null;
          resolve();
        }, sweepMs);
      });

      const workDone = pendingWork
        ? Promise.resolve(pendingWork).catch(() => undefined)
        : Promise.resolve();

      void Promise.all([sweepDone, workDone]).then(() => {
        if (wipeTokenRef.current !== token) return;
        setWipeState((prev) => (prev.active ? { ...prev, active: false } : prev));
      });
    },
    [reduceMotion]
  );

  const isTierMenuActive = activeMenu === 'tier';
  useEffect(() => {
    if (isTierMenuActive) {
      triggerGlassWipe();
    }
  }, [isTierMenuActive, triggerGlassWipe]);

  useEffect(() => {
    return () => {
      if (wipeTimerRef.current !== null) {
        window.clearTimeout(wipeTimerRef.current);
        wipeTimerRef.current = null;
      }
    };
  }, []);

  const preserveScrollPosition = useCallback(() => {
    const savedY = getScrollTop();
    if (savedY <= 0) return;
    requestAnimationFrame(() => {
      setScrollTop(savedY, 'instant' as ScrollBehavior);
      requestAnimationFrame(() => {
        setScrollTop(savedY, 'instant' as ScrollBehavior);
      });
    });
  }, []);

  // UI & classic selection state
  const [selectedCharId, setSelectedCharId] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  useBodyScrollLock(helpOpen);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dlState, setDlState] = useState<'idle' | 'dropping' | 'done'>('idle');
  const [drainingReset, setDrainingReset] = useState(false);
  const [sloshRow, setSloshRow] = useState<{ id: string; key: number } | null>(null);
  const [jellyCharId, setJellyCharId] = useState<string | null>(null);
  const [scrollTilt, setScrollTilt] = useState(0);

  // Dragging state (hold-to-lift -> bubble -> droplet stretch + trail)
  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
  const activeDragRef = useRef<ActiveDragState | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const pendingTapRef = useRef<{
    pointerId: number;
    charId: string;
    originRowId: string | 'pool';
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastT: number;
    canceledForScroll: boolean;
  } | null>(null);
  const suppressClickUntilRef = useRef<number>(0);
  const trailCounterRef = useRef(0);
  const [trail, setTrail] = useState<TrailPoint[]>([]);
  const [splashes, setSplashes] = useState<SplashParticle[]>([]);
  const lastTrailAtRef = useRef(0);

  // 8 Easter Eggs state
  const [foundEggs, setFoundEggs] = useState<TierEggId[]>(() => loadFoundEggs());
  const foundEggsRef = useRef<TierEggId[]>(foundEggs);
  foundEggsRef.current = foundEggs;
  const sTapRef = useRef<{ count: number; lastAt: number }>({ count: 0, lastAt: 0 });
  const dTapRef = useRef<{ count: number; lastAt: number }>({ count: 0, lastAt: 0 });
  const [goldRainKey, setGoldRainKey] = useState(0);
  const [dFrozen, setDFrozen] = useState(false);
  const [iceBreakKey, setIceBreakKey] = useState(0);
  const [vortex, setVortex] = useState<{ key: number; x: number; y: number } | null>(null);
  const [waveKey, setWaveKey] = useState(0);
  const [whaleKey, setWhaleKey] = useState(0);
  const [pinchBubbleMode, setPinchBubbleMode] = useState(false);
  const [duckKey, setDuckKey] = useState(0);
  const [masterAirKey, setMasterAirKey] = useState(0);
  const [showMasterBanner, setShowMasterBanner] = useState(false);

  // Gesture detection refs on empty area & two-finger pinch
  const emptyStrokeRef = useRef<{ x: number; y: number; t: number }[]>([]);
  const emptyHoldTimerRef = useRef<number | null>(null);
  const emptyStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipeFlipRef = useRef<{ lastDir: number; flips: number; lastX: number; lastAt: number }>({
    lastDir: 0,
    flips: 0,
    lastX: 0,
    lastAt: 0,
  });
  const pinchStartDistRef = useRef<number | null>(null);

  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const poolRef = useRef<HTMLDivElement>(null);

  const placedSet = useMemo(() => {
    const s = new Set<string>();
    activeTier.rows.forEach((r) => r.characterIds.forEach((id) => s.add(id)));
    return s;
  }, [activeTier]);

  const unplaced = useMemo(
    () => characters.filter((c) => !placedSet.has(c.id) && !hiddenSet.has(c.id)),
    [characters, placedSet, hiddenSet]
  );

  const charMap = useMemo(() => new Map(characters.map((c) => [c.id, c])), [characters]);

  // Register Easter Egg discovery & trigger Master Air (#8) once all 7 base eggs are found!
  const unlockTierEgg = useCallback(
    (eggId: TierEggId) => {
      const current = foundEggsRef.current;
      if (current.includes(eggId)) return;
      const next = [...current, eggId];
      foundEggsRef.current = next;
      setFoundEggs(next);
      saveFoundEggs(next);

      if (eggId !== 'master_air') {
        const allSevenFound = BASE_EGGS.every((id) => next.includes(id));
        if (allSevenFound && !next.includes('master_air')) {
          window.setTimeout(() => {
            const withMaster: TierEggId[] = [...foundEggsRef.current, 'master_air'];
            foundEggsRef.current = withMaster;
            setFoundEggs(withMaster);
            saveFoundEggs(withMaster);
            void unlockCompareEasterEgg('egg_water_master', true);
            playGlassShatter();
            window.setTimeout(() => playRainbowChord(), 180);
            setMasterAirKey((k) => k + 1);
            setShowMasterBanner(true);
            window.setTimeout(() => setMasterAirKey(0), 3750);
            window.setTimeout(() => setShowMasterBanner(false), 6500);
          }, 680);
        }
      }
    },
    [unlockCompareEasterEgg]
  );

  const triggerGoldRain = useCallback(() => {
    playGoldChime();
    setGoldRainKey((k) => k + 1);
    unlockTierEgg('gold_rain');
  }, [unlockTierEgg]);

  const triggerIceToggle = useCallback(() => {
    if (dFrozen) {
      playGlassShatter();
      setDFrozen(false);
      setIceBreakKey((k) => k + 1);
      window.setTimeout(() => setIceBreakKey(0), 680);
      return;
    }
    playIceFreeze();
    setDFrozen(true);
    unlockTierEgg('ice_freeze');
  }, [dFrozen, unlockTierEgg]);

  const triggerDuck = useCallback(() => {
    playDuckQuack();
    setDuckKey((k) => k + 1);
    unlockTierEgg('rubber_duck');
  }, [unlockTierEgg]);

  // Listen to double-tap on mobile AppShell header title "Tier List"
  useEffect(() => {
    const onHeaderDbl = () => triggerDuck();
    window.addEventListener('kk-tier-title-dblclick', onHeaderDbl);
    return () => window.removeEventListener('kk-tier-title-dblclick', onHeaderDbl);
  }, [triggerDuck]);

  // Scroll-direction water tilt inside tubes
  useEffect(() => {
    if (reduceMotion) return;
    const scroller = getScrollContainer();
    if (!scroller) return;
    let lastTop = scroller.scrollTop;
    let decayTimer: number | null = null;

    const onScroll = () => {
      const cur = scroller.scrollTop;
      const delta = cur - lastTop;
      lastTop = cur;
      const clamped = Math.max(-5.5, Math.min(5.5, delta * 0.18));
      if (Math.abs(clamped) > 0.25) {
        setScrollTilt(clamped);
        if (decayTimer !== null) window.clearTimeout(decayTimer);
        decayTimer = window.setTimeout(() => setScrollTilt(0), 150);
      }
    };

    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      if (decayTimer !== null) window.clearTimeout(decayTimer);
    };
  }, [reduceMotion]);

  const spawnSplash = useCallback(
    (x: number, y: number, color: string) => {
      if (reduceMotion) return;
      const now = Date.now();
      const burst: SplashParticle[] = Array.from({ length: 10 }, (_, i) => {
        const angle = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.4;
        const dist = 24 + Math.random() * 34;
        return {
          id: `sp-${now}-${i}`,
          x,
          y,
          sx: Math.round(Math.cos(angle) * dist),
          sy: Math.round(Math.sin(angle) * dist - 14),
          size: 5 + Math.round(Math.random() * 6),
          color,
        };
      });
      setSplashes((prev) => [...prev.slice(-16), ...burst]);
      window.setTimeout(() => {
        const ids = new Set(burst.map((b) => b.id));
        setSplashes((prev) => prev.filter((p) => !ids.has(p.id)));
      }, 520);
    },
    [reduceMotion]
  );

  const moveToRow = useCallback(
    async (
      charId: string,
      targetRowId: string | 'pool',
      dropPoint?: { x: number; y: number }
    ) => {
      const targetRow = activeTier.rows.find((r) => r.id === targetRowId);
      const nextRows = activeTier.rows.map((r) => ({
        ...r,
        characterIds: r.characterIds.filter((id) => id !== charId),
      }));
      if (targetRowId !== 'pool') {
        const dest = nextRows.find((r) => r.id === targetRowId);
        if (dest) dest.characterIds.push(charId);
        playWaterSplash();
        if (!reduceMotion) {
          setSloshRow({ id: targetRowId, key: Date.now() });
          if (dropPoint) {
            spawnSplash(dropPoint.x, dropPoint.y, targetRow?.color || '#38BDF8');
          } else {
            const el = rowRefs.current.get(targetRowId);
            if (el) {
              const r = el.getBoundingClientRect();
              spawnSplash(r.left + r.width * 0.45, r.top + r.height * 0.5, targetRow?.color || '#38BDF8');
            }
          }
        }
      } else {
        playPop();
      }
      await saveTierList({
        ...activeTier,
        rows: nextRows,
        updatedAt: new Date().toISOString(),
      });
      setSelectedCharId(null);
    },
    [activeTier, reduceMotion, saveTierList, spawnSplash]
  );

  const findRowUnderPoint = (x: number, y: number): string | 'pool' | null => {
    for (const [id, el] of rowRefs.current.entries()) {
      const r = el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
        return id;
      }
    }
    if (poolRef.current) {
      const pr = poolRef.current.getBoundingClientRect();
      if (x >= pr.left && x <= pr.right && y >= pr.top && y <= pr.bottom) {
        return 'pool';
      }
    }
    return null;
  };

  // Global pointer tracking for lifted drag & zero-scroll-conflict lock
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const pend = pendingTapRef.current;
      if (pend && e.pointerId === pend.pointerId && !activeDragRef.current) {
        const dist = Math.hypot(e.clientX - pend.startX, e.clientY - pend.startY);
        if (dist > 9 && !pend.canceledForScroll) {
          // User is scrolling! Cancel hold lift immediately so scroll wins cleanly.
          pend.canceledForScroll = true;
          if (holdTimerRef.current !== null) {
            window.clearTimeout(holdTimerRef.current);
            holdTimerRef.current = null;
          }
        }
        return;
      }

      const drag = activeDragRef.current;
      if (!drag) return;
      const now = performance.now();
      const dt = Math.max(8, now - (pend?.lastT || now - 16));
      const vx = (e.clientX - drag.x) / (dt / 16);
      const vy = (e.clientY - drag.y) / (dt / 16);
      const hover = findRowUnderPoint(e.clientX, e.clientY);

      const nextDrag: ActiveDragState = {
        ...drag,
        x: e.clientX,
        y: e.clientY,
        vx: Math.max(-28, Math.min(28, vx)),
        vy: Math.max(-28, Math.min(28, vy)),
        hoverRowId: hover,
      };
      activeDragRef.current = nextDrag;
      setActiveDrag(nextDrag);
      if (pend) {
        pend.lastX = e.clientX;
        pend.lastY = e.clientY;
        pend.lastT = now;
      }

      if (!reduceMotion && now - lastTrailAtRef.current > 28) {
        lastTrailAtRef.current = now;
        const ch = charMap.get(drag.charId);
        trailCounterRef.current += 1;
        const tid = `tr-${trailCounterRef.current}`;
        setTrail((prev) => [
          ...prev.slice(-14),
          {
            id: tid,
            x: e.clientX,
            y: e.clientY,
            size: 10 + (trailCounterRef.current % 3) * 3,
            color: ch?.themeColor ? `${ch.themeColor}99` : 'rgba(56,189,248,0.6)',
          },
        ]);
        window.setTimeout(() => {
          setTrail((prev) => prev.filter((p) => p.id !== tid));
        }, 380);
      }
    };

    const onUp = (e: PointerEvent) => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }

      const drag = activeDragRef.current;
      const pend = pendingTapRef.current;
      pendingTapRef.current = null;

      if (drag) {
        activeDragRef.current = null;
        setActiveDrag(null);
        suppressClickUntilRef.current = Date.now() + 260;

        const target = findRowUnderPoint(e.clientX, e.clientY);
        if (target && target !== drag.originRowId) {
          void moveToRow(drag.charId, target, { x: e.clientX, y: e.clientY });
        } else {
          // Dropped outside any new row -> jelly bounce back!
          playWaterWobble();
          if (!reduceMotion) {
            setJellyCharId(drag.charId);
            window.setTimeout(() => setJellyCharId((c) => (c === drag.charId ? null : c)), 500);
          }
        }
        return;
      }

      // Quick tap (< 220ms, not scrolled) -> classic select/deselect workflow!
      if (pend && !pend.canceledForScroll && e.pointerId === pend.pointerId) {
        const dist = Math.hypot(e.clientX - pend.startX, e.clientY - pend.startY);
        if (dist <= 9) {
          playPop();
          setSelectedCharId((cur) => (cur === pend.charId ? null : pend.charId));
        }
      }
    };

    const onTouchMoveLock = (e: TouchEvent) => {
      if (activeDragRef.current) {
        e.preventDefault();
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onUp, { passive: true });
    document.addEventListener('touchmove', onTouchMoveLock, { passive: false });

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.removeEventListener('touchmove', onTouchMoveLock);
    };
  }, [charMap, moveToRow, reduceMotion]);

  const handleCardPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, char: Character) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const originRow =
        activeTier.rows.find((r) => r.characterIds.includes(char.id))?.id || 'pool';

      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);

      const startX = e.clientX;
      const startY = e.clientY;
      pendingTapRef.current = {
        pointerId: e.pointerId,
        charId: char.id,
        originRowId: originRow,
        startX,
        startY,
        lastX: startX,
        lastY: startY,
        lastT: performance.now(),
        canceledForScroll: false,
      };

      // Hold ~210ms lifts card into a floating glossy glass bubble for dragging
      holdTimerRef.current = window.setTimeout(() => {
        const pend = pendingTapRef.current;
        if (!pend || pend.canceledForScroll) return;
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(14);
          }
        } catch {
          // Ignore unsupported vibrate
        }
        playPop();
        const drag: ActiveDragState = {
          charId: char.id,
          originRowId: originRow,
          startX: pend.startX,
          startY: pend.startY,
          x: pend.lastX,
          y: pend.lastY,
          vx: 0,
          vy: 0,
          hoverRowId: findRowUnderPoint(pend.lastX, pend.lastY),
        };
        activeDragRef.current = drag;
        setActiveDrag(drag);
        setSelectedCharId(null);
      }, 210);
    },
    [activeTier.rows]
  );

  // Two-finger pinch detection -> Easter Egg #6 (all cards float as glass bubbles!)
  const handleTouchStartPinch = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
    }
  };

  const handleTouchMovePinch = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartDistRef.current !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (Math.abs(dist - pinchStartDistRef.current) > 34) {
        pinchStartDistRef.current = null;
        if (!pinchBubbleMode) {
          playPop();
          setPinchBubbleMode(true);
          unlockTierEgg('pinch_bubbles');
          window.setTimeout(() => setPinchBubbleMode(false), 3800);
        }
      }
    }
  };

  const handleTouchEndPinch = () => {
    pinchStartDistRef.current = null;
  };

  // Empty area gestures: circle (#3), rapid back-and-forth swipe (#4), 3s hold whale (#5)
  const handleEmptyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-tier-card="true"]') || target.closest('button')) return;

    emptyStrokeRef.current = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
    emptyStartRef.current = { x: e.clientX, y: e.clientY };
    swipeFlipRef.current = { lastDir: 0, flips: 0, lastX: e.clientX, lastAt: performance.now() };

    if (emptyHoldTimerRef.current !== null) window.clearTimeout(emptyHoldTimerRef.current);
    emptyHoldTimerRef.current = window.setTimeout(() => {
      playWhaleSong();
      setWhaleKey((k) => k + 1);
      unlockTierEgg('whale');
    }, 3000);
  };

  const handleEmptyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = emptyStartRef.current;
    if (!start) return;
    const now = performance.now();

    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) {
      if (emptyHoldTimerRef.current !== null) {
        window.clearTimeout(emptyHoldTimerRef.current);
        emptyHoldTimerRef.current = null;
      }
    }

    // Track circle gesture points
    const pts = emptyStrokeRef.current;
    if (pts.length < 90) {
      pts.push({ x: e.clientX, y: e.clientY, t: now });
    }

    // Detect rapid back-and-forth horizontal swipe (#4)
    const sf = swipeFlipRef.current;
    const dx = e.clientX - sf.lastX;
    if (Math.abs(dx) > 28) {
      const dir = dx > 0 ? 1 : -1;
      if (now - sf.lastAt > 650) {
        sf.flips = 0;
        sf.lastDir = dir;
      } else if (sf.lastDir !== 0 && dir !== sf.lastDir) {
        sf.flips += 1;
        sf.lastDir = dir;
        if (sf.flips >= 2) {
          sf.flips = 0;
          playWaveWhoosh();
          setWaveKey((k) => k + 1);
          unlockTierEgg('tidal_wave');
        }
      } else {
        sf.lastDir = dir;
      }
      sf.lastX = e.clientX;
      sf.lastAt = now;
    }
  };

  const handleEmptyPointerUp = () => {
    if (emptyHoldTimerRef.current !== null) {
      window.clearTimeout(emptyHoldTimerRef.current);
      emptyHoldTimerRef.current = null;
    }
    const pts = emptyStrokeRef.current;
    emptyStrokeRef.current = [];
    emptyStartRef.current = null;

    if (pts.length >= 14) {
      const circle = detectTierCircleGesture(pts);
      if (circle) {
        playWaterWobble();
        setVortex({ key: Date.now(), x: circle.cx, y: circle.cy });
        unlockTierEgg('vortex');
        window.setTimeout(() => setVortex(null), 2900);
      }
    }
  };

  // Easter eggs now follow position: top row = golden rain (#1), bottom row = freeze ice (#2)
  const handleTierLabelTap = (rowIdx: number, totalRows: number) => {
    const now = Date.now();
    const isTop = rowIdx === 0;
    const isBottom = totalRows > 1 && rowIdx === totalRows - 1;

    if (isTop) {
      const s = sTapRef.current;
      s.count = now - s.lastAt < 900 ? s.count + 1 : 1;
      s.lastAt = now;
      playGlassCrack(Math.min(4, s.count));
      if (s.count >= 5) {
        s.count = 0;
        triggerGoldRain();
      }
      return;
    }

    if (isBottom) {
      if (dFrozen) {
        triggerIceToggle();
        return;
      }
      const d = dTapRef.current;
      d.count = now - d.lastAt < 900 ? d.count + 1 : 1;
      d.lastAt = now;
      playGlassCrack(Math.min(4, d.count));
      if (d.count >= 5) {
        d.count = 0;
        triggerIceToggle();
      }
      return;
    }

    playPop();
  };

  // Template & custom row handlers
  const handleSwitchTemplate = (tplId: string) => {
    if (tplId === activeTier.id) return;
    setSelectedCharId(null);
    setDFrozen(false);
    pendingSwitchIdRef.current = tplId;
    setActiveTierId(tplId);
    const work = updateSettings({ activeTierListId: tplId });
    triggerGlassWipe(work);
    preserveScrollPosition();
  };

  const handleSaveAsNewTemplate = async (name: string, keepPlacements: boolean) => {
    const newTpl: TierList = {
      id: makeTierListId(),
      name,
      isBuiltin: false,
      hiddenCharacterIds: [...(activeTier.hiddenCharacterIds || [])],
      rows: cloneRowsForNewTemplate(activeTier.rows, keepPlacements),
      updatedAt: new Date().toISOString(),
    };
    setSelectedCharId(null);
    setDFrozen(false);
    pendingSwitchIdRef.current = newTpl.id;
    setActiveTierId(newTpl.id);
    const work = Promise.all([
      saveTierList(newTpl),
      updateSettings({ activeTierListId: newTpl.id }),
    ]);
    triggerGlassWipe(work);
    preserveScrollPosition();
    await work;
    pushToast({ text: `Template "${name}" tersimpan.`, kind: 'success' });
  };

  const handleRenameTemplate = async (tplId: string, newName: string) => {
    const target = allTemplates.find((t) => t.id === tplId);
    if (!target || target.isBuiltin) return;
    await saveTierList({
      ...target,
      name: newName,
      updatedAt: new Date().toISOString(),
    });
    pushToast({ text: `Template diganti menjadi "${newName}".`, kind: 'success' });
  };

  const handleDuplicateTemplate = async (tplId: string) => {
    const source = allTemplates.find((t) => t.id === tplId);
    if (!source) return;
    const copy: TierList = {
      id: makeTierListId(),
      name: `${source.name} (Salinan)`,
      isBuiltin: false,
      hiddenCharacterIds: [...(source.hiddenCharacterIds || [])],
      rows: cloneRowsForNewTemplate(source.rows, true),
      updatedAt: new Date().toISOString(),
    };
    await saveTierList(copy);
    pushToast({ text: `Template "${copy.name}" dibuat.`, kind: 'success' });
  };

  const handleDeleteTemplate = async (tplId: string) => {
    const snapshot = allTemplates.find((t) => t.id === tplId);
    if (!snapshot || snapshot.isBuiltin) return;
    const wasActive = activeTier.id === tplId;
    const fallbackSdId =
      allTemplates.find((t) => t.builtinKey === 'sd')?.id ||
      allTemplates.find((t) => t.id !== tplId)?.id ||
      BUILTIN_SD_ID;
    if (wasActive) {
      setSelectedCharId(null);
      setDFrozen(false);
      pendingSwitchIdRef.current = fallbackSdId;
      setActiveTierId(fallbackSdId);
      const work = Promise.all([
        deleteTierList(tplId),
        updateSettings({ activeTierListId: fallbackSdId }),
      ]);
      triggerGlassWipe(work);
      preserveScrollPosition();
      await work;
    } else {
      await deleteTierList(tplId);
    }
    pushToast({
      text: `Template "${snapshot.name}" dihapus.`,
      kind: 'info',
      undoLabel: 'Urungkan',
      onUndo: async () => {
        pendingSwitchIdRef.current = snapshot.id;
        setActiveTierId(snapshot.id);
        const undoWork = Promise.all([
          saveTierList(snapshot),
          updateSettings({ activeTierListId: snapshot.id }),
        ]);
        triggerGlassWipe(undoWork);
        preserveScrollPosition();
        await undoWork;
      },
    });
  };

  const handleUpdateRows = async (
    nextRows: TierRow[],
    undoSnapshot?: { label: string; rows: TierRow[] }
  ) => {
    const targetTier = activeTier;
    await saveTierList({
      ...targetTier,
      rows: nextRows,
      updatedAt: new Date().toISOString(),
    });
    if (undoSnapshot) {
      pushToast({
        text: undoSnapshot.label,
        kind: 'info',
        undoLabel: 'Urungkan',
        onUndo: async () => {
          playWaterSplash();
          await saveTierList({
            ...targetTier,
            rows: undoSnapshot.rows,
            updatedAt: new Date().toISOString(),
          });
        },
      });
    }
  };

  const handleUpdateHiddenCharacters = async (hiddenIds: string[]) => {
    await saveTierList({
      ...activeTier,
      hiddenCharacterIds: hiddenIds,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleReset = async () => {
    if (drainingReset) return;
    const prevRows = activeTier.rows.map((r) => ({
      ...r,
      characterIds: [...r.characterIds],
    }));
    const hadAnyVisible = prevRows.some((r) =>
      r.characterIds.some((id) => !hiddenSet.has(id))
    );
    if (!hadAnyVisible) {
      playWaterWobble();
      pushToast({ text: 'Semua baris sudah kosong.', kind: 'info' });
      return;
    }

    playWaveWhoosh();
    if (!reduceMotion) {
      setDrainingReset(true);
      await new Promise<void>((resolve) => window.setTimeout(resolve, 640));
    }

    // Preserve hidden characters' saved positions during reset
    await saveTierList({
      ...activeTier,
      rows: activeTier.rows.map((r) => ({
        ...r,
        characterIds: r.characterIds.filter((id) => hiddenSet.has(id)),
      })),
      updatedAt: new Date().toISOString(),
    });
    setSelectedCharId(null);
    setDrainingReset(false);

    pushToast({
      text: 'Semua baris dikosongkan.',
      kind: 'info',
      undoLabel: 'Urungkan',
      onUndo: async () => {
        playWaterSplash();
        await saveTierList({
          ...activeTier,
          rows: prevRows,
          updatedAt: new Date().toISOString(),
        });
      },
    });
  };

  const handleDownloadPng = async () => {
    if (dlState !== 'idle') return;
    playPop();
    setDlState('dropping');
    const [ok] = await Promise.all([
      exportCleanTierPng(activeTier, characters, hiddenSet),
      new Promise<void>((resolve) => window.setTimeout(resolve, reduceMotion ? 160 : 480)),
    ]);
    if (ok) {
      playSuccess();
      setDlState('done');
      pushToast({ text: 'Tier list bersih diunduh sebagai PNG!', kind: 'success' });
      window.setTimeout(() => setDlState('idle'), 1750);
    } else {
      setDlState('idle');
      pushToast({ text: 'Gagal membuat PNG.', kind: 'error' });
    }
  };

  const draggedChar = activeDrag ? charMap.get(activeDrag.charId) || null : null;
  const maxRowCount = Math.max(
    1,
    ...activeTier.rows.map((r) => r.characterIds.filter((id) => !hiddenSet.has(id)).length)
  );

  // Stretch dragged bubble smoothly like a falling water droplet based on velocity
  const dragSpeed = activeDrag ? Math.min(24, Math.hypot(activeDrag.vx, activeDrag.vy)) : 0;
  const dragStretch = 1 + dragSpeed * 0.015;
  const dragSquash = 1 / dragStretch;
  const dragAngle = activeDrag
    ? Math.atan2(activeDrag.vy, activeDrag.vx) * (180 / Math.PI)
    : 0;

  return (
    <div
      className="relative space-y-5 pb-24 lg:pb-12 select-none"
      onTouchStart={handleTouchStartPinch}
      onTouchMove={handleTouchMovePinch}
      onTouchEnd={handleTouchEndPinch}
      onPointerDown={handleEmptyPointerDown}
      onPointerMove={handleEmptyPointerMove}
      onPointerUp={handleEmptyPointerUp}
      onPointerCancel={handleEmptyPointerUp}
    >
      {/* Whale swimming softly BEHIND the frosted glass tubes */}
      <WhaleBehindGlass whaleKey={whaleKey} reduceMotion={reduceMotion} />

      {/* Minimalist Top Bar: single "Tier List" title on desktop only (mobile uses AppShell header) */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <h1
          onDoubleClick={triggerDuck}
          className="hidden lg:block font-display font-extrabold text-3xl tracking-tight text-[#111318] dark:text-white cursor-pointer select-none"
          title="Tier List"
        >
          Tier List
        </h1>

        {/* Right-aligned minimalist liquid glass icon bubbles */}
        <div className="flex items-center gap-2 ml-auto">
          {foundEggs.length > 0 && (
            <span
              className="px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums text-[#0369A1] dark:text-sky-200 bg-sky-500/12 dark:bg-sky-400/16 border border-sky-500/20 dark:border-sky-300/20"
              aria-label={`Rahasia air ditemukan: ${foundEggs.length} dari 8`}
            >
              {foundEggs.length}/8
            </span>
          )}

          {/* Unified minimalist "Atur" glass bubble */}
          <button
            type="button"
            onClick={() => {
              playPop();
              setSettingsOpen(true);
            }}
            aria-label="Atur template, baris, dan karakter"
            title="Atur"
            className="h-10 px-3.5 rounded-full kk-glass-bubble inline-flex items-center gap-1.5 text-xs font-bold text-[#111318] dark:text-white active:scale-95 transition-transform cursor-pointer"
          >
            <SlidersHorizontal size={15} />
            <span>Atur</span>
          </button>

          {/* Small "?" help icon button */}
          <button
            type="button"
            onClick={() => {
              playPop();
              setHelpOpen((v) => !v);
            }}
            aria-label="Bantuan penggunaan Tier List"
            title="Panduan"
            className="w-10 h-10 rounded-full kk-glass-bubble flex items-center justify-center text-[#111318]/80 dark:text-white/85 active:scale-95 transition-transform cursor-pointer"
          >
            <HelpCircle size={18} />
          </button>

          {/* Circular Glass Bubble: Reset (with Undo) */}
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset semua baris Tier List"
            title="Reset"
            className="w-11 h-11 rounded-full kk-glass-bubble flex items-center justify-center text-[#111318] dark:text-white active:scale-90 transition-transform cursor-pointer"
          >
            <RotateCcw
              size={18}
              className={drainingReset && !reduceMotion ? 'animate-spin' : ''}
            />
          </button>

          {/* Circular Glass Bubble: Download clean PNG (droplet falls -> turns into checkmark) */}
          <button
            type="button"
            onClick={handleDownloadPng}
            aria-label="Unduh Tier List sebagai PNG"
            title="Unduh PNG"
            className="relative w-11 h-11 rounded-full flex items-center justify-center text-white active:scale-90 transition-transform cursor-pointer overflow-visible"
            style={{
              background:
                dlState === 'done'
                  ? 'linear-gradient(145deg, #2BB673 0%, #059669 100%)'
                  : 'linear-gradient(145deg, #2563EB 0%, #0284C7 65%, #0047FF 100%)',
              boxShadow:
                dlState === 'done'
                  ? '0 10px 24px -8px rgba(43,182,115,0.6), inset 0 1px 0 rgba(255,255,255,0.65)'
                  : '0 10px 24px -8px rgba(0,71,255,0.58), inset 0 1px 0 rgba(255,255,255,0.65)',
              border: '1px solid rgba(255,255,255,0.5)',
            }}
          >
            {dlState === 'dropping' && !reduceMotion && (
              <span
                aria-hidden="true"
                className="kk-tier-dl-drop pointer-events-none absolute -top-2 w-3 h-4 rounded-full bg-sky-200 shadow-sm"
              />
            )}
            {dlState === 'done' ? <Check size={19} strokeWidth={2.8} /> : <Download size={18} />}
          </button>
        </div>
      </div>

      {/* Subtle active template & hidden-count caption (only shows template name or hidden count) */}
      {(allTemplates.length > 1 || hiddenSet.size > 0) && (
        <div className="relative z-10 -mt-2 flex items-center justify-between gap-2 px-1 text-[11px] font-semibold text-[#111318]/55 dark:text-white/55">
          <span className="truncate">{activeTier.name}</span>
          {hiddenSet.size > 0 && (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="text-[#0047FF] dark:text-sky-300 hover:underline shrink-0 cursor-pointer tabular-nums"
            >
              {hiddenSet.size} disembunyikan
            </button>
          )}
        </div>
      )}

      {/* Liquid Glass Tubes (unlimited custom rows) */}
      <div className="relative z-10 space-y-3.5">
        {activeTier.rows.map((row, rowIdx) => {
          const isDropTarget = activeDrag?.hoverRowId === row.id;
          const isTop = rowIdx === 0;
          const isBottom = activeTier.rows.length > 1 && rowIdx === activeTier.rows.length - 1;
          const isSloshing = sloshRow?.id === row.id && !reduceMotion;
          const visibleIds = row.characterIds.filter((id) => !hiddenSet.has(id));
          // Water level rises cleanly following visible character count
          const countRatio = visibleIds.length / Math.max(2, maxRowCount);
          const waterFillPct = visibleIds.length === 0 ? 12 : Math.min(92, 26 + countRatio * 66);
          const translateY = drainingReset ? 105 : 100 - waterFillPct;

          return (
            <div
              key={row.id}
              ref={(node) => {
                if (node) rowRefs.current.set(row.id, node);
                else rowRefs.current.delete(row.id);
              }}
              onClick={() => {
                if (Date.now() < suppressClickUntilRef.current) return;
                if (selectedCharId) {
                  void moveToRow(selectedCharId, row.id);
                }
              }}
              className={`relative flex min-h-[104px] rounded-[24px] overflow-visible bg-white/55 dark:bg-[#161C2C]/62 border-t border-l border-white/85 dark:border-white/22 border-r border-b border-r-black/10 border-b-black/14 dark:border-r-black/45 dark:border-b-black/50 transition-transform duration-150 ${
                selectedCharId
                  ? 'ring-2 ring-dashed ring-[#0047FF]/75 cursor-pointer'
                  : isDropTarget
                  ? 'scale-[1.015] ring-2 ring-sky-400'
                  : ''
              }`}
              style={{
                boxShadow:
                  '0 14px 30px -16px rgba(15,23,42,0.28), inset 0 1.5px 3px rgba(255,255,255,0.32), inset 0 -2px 6px rgba(15,23,42,0.12)',
                backdropFilter: 'blur(14px) saturate(145%)',
                WebkitBackdropFilter: 'blur(14px) saturate(145%)',
              }}
            >
              {/* Colored water chamber inside glass tube (compositor translate3d + rotate only!) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[23px] overflow-hidden"
              >
                <div
                  className="absolute -inset-x-4 bottom-0 h-[120%]"
                  style={{
                    transform: drainingReset
                      ? undefined
                      : `translate3d(0, ${translateY.toFixed(1)}%, 0) rotate(${scrollTilt.toFixed(2)}deg)`,
                    transition: drainingReset
                      ? 'none'
                      : 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1)',
                    willChange: 'transform',
                  }}
                >
                  <div
                    key={isSloshing ? `sl-${sloshRow.key}` : drainingReset ? 'drain' : 'calm'}
                    className={`relative w-full h-full ${
                      drainingReset && !reduceMotion
                        ? 'kk-tier-swirl-drain'
                        : isSloshing
                        ? 'kk-tier-slosh'
                        : ''
                    }`}
                    style={{ willChange: 'transform, opacity' }}
                  >
                    {/* Soft wave surface line */}
                    <svg
                      viewBox="0 0 400 20"
                      preserveAspectRatio="none"
                      className={`absolute -top-[10px] left-0 h-[14px] w-[200%] ${
                        reduceMotion || (isBottom && dFrozen) ? '' : 'kk-bubble-wave-front'
                      }`}
                    >
                      <path
                        d="M0,10 C50,2 100,18 150,10 C200,2 250,18 300,10 C350,2 400,10 400,10 L400,20 L0,20 Z"
                        fill={row.color}
                        fillOpacity="0.42"
                      />
                      <path
                        d="M0,10 C50,2 100,18 150,10 C200,2 250,18 300,10 C350,2 400,10 400,10"
                        fill="none"
                        stroke="rgba(255,255,255,0.72)"
                        strokeWidth="1.8"
                      />
                    </svg>

                    {/* Water body tinted to match tier color */}
                    <div
                      className="w-full h-full"
                      style={{
                        background: `linear-gradient(180deg, ${row.color}66 0%, ${row.color}42 46%, ${row.color}70 100%)`,
                      }}
                    />
                  </div>
                </div>

                {/* Tube top specular reflection streak */}
                <div
                  className="absolute inset-x-4 top-0 h-[36%] rounded-full"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(255,255,255,0.46) 0%, transparent 100%)',
                  }}
                />

                {/* Easter Egg #2: Frozen Ice Layer on bottom row */}
                {isBottom && dFrozen && (
                  <div
                    className="absolute inset-0 rounded-[23px] overflow-hidden"
                    style={{
                      background:
                        'linear-gradient(135deg, rgba(224,242,254,0.82) 0%, rgba(186,230,253,0.68) 45%, rgba(125,211,252,0.76) 100%)',
                    }}
                  >
                    <svg viewBox="0 0 360 110" preserveAspectRatio="none" className="w-full h-full opacity-80">
                      <g fill="none" stroke="rgba(255,255,255,0.92)" strokeWidth="2">
                        <path d="M40 0 L72 48 L35 110" />
                        <path d="M72 48 L128 60 L165 0" />
                        <path d="M220 110 L248 54 L310 20" />
                        <path d="M248 54 L290 88" />
                      </g>
                    </svg>
                  </div>
                )}

                {/* Ice shatter burst when tapping frozen bottom row */}
                {isBottom && iceBreakKey > 0 && !reduceMotion && (
                  <div key={`ice-${iceBreakKey}`} className="absolute inset-0 pointer-events-none">
                    {Array.from({ length: 12 }, (_, i) => (
                      <span
                        key={i}
                        className="kk-tier-ice-shard absolute w-5 h-5 bg-sky-100/90 border border-white"
                        style={
                          {
                            left: `${12 + (i % 6) * 14}%`,
                            top: `${24 + Math.floor(i / 6) * 32}%`,
                            clipPath: 'polygon(50% 0%, 100% 60%, 30% 100%, 0% 35%)',
                            '--ix': `${(i % 2 === 0 ? 1 : -1) * (35 + i * 5)}px`,
                            '--iy': `${(i % 3 === 0 ? -1 : 1) * (28 + i * 3)}px`,
                            '--ir': `${(i % 2 === 0 ? 1 : -1) * 140}deg`,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Easter Egg #7: Floating rubber ducky on top row */}
              {isTop && duckKey > 0 && (
                <RubberDuckSprite key={`duck-${duckKey}`} reduceMotion={reduceMotion} />
              )}

              {/* Left glossy glass tier label cube (wraps long names & never clips!) */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleTierLabelTap(rowIdx, activeTier.rows.length);
                }}
                aria-label={`Baris ${row.label}`}
                className={`relative z-10 ${
                  hasLongRowLabel ? 'w-[86px] sm:w-[110px]' : 'w-16 sm:w-[74px]'
                } shrink-0 rounded-l-[23px] flex flex-col items-center justify-center px-1.5 py-2.5 font-display font-extrabold text-white select-none cursor-pointer active:scale-95 transition-transform text-center`}
                style={{
                  background: `linear-gradient(155deg, ${row.color} 0%, ${row.color}dd 100%)`,
                  boxShadow:
                    'inset 0 2px 0 rgba(255,255,255,0.48), inset -1px 0 0 rgba(255,255,255,0.22), 4px 0 14px -6px rgba(15,23,42,0.34)',
                }}
              >
                <span className={`drop-shadow-sm break-words whitespace-normal w-full ${getTierLabelSizeClass(row.label)}`}>
                  {row.label || 'Tier'}
                </span>
                {visibleIds.length > 0 && (
                  <span className="text-[10px] font-sans font-bold tabular-nums text-white/80 leading-none mt-1">
                    {visibleIds.length}
                  </span>
                )}
              </button>

              {/* Cards container inside the tube */}
              <div className="relative z-10 flex-1 flex flex-wrap items-center gap-3 px-3.5 py-4">
                {visibleIds.map((cid) => {
                  const ch = charMap.get(cid);
                  if (!ch) return null;
                  return (
                    <TierCharCard
                      key={ch.id}
                      char={ch}
                      selected={selectedCharId === ch.id}
                      isDraggingThis={activeDrag?.charId === ch.id}
                      isJellyBouncing={jellyCharId === ch.id}
                      isBubbleMode={pinchBubbleMode}
                      reduceMotion={reduceMotion}
                      onCardPointerDown={handleCardPointerDown}
                      onOpenChar={openCharacter}
                    />
                  );
                })}
                {visibleIds.length === 0 && (
                  <span className="text-xs font-medium text-[#111318]/40 dark:text-white/40 select-none">
                    {selectedCharId ? 'Ketuk untuk menaruh di sini' : ''}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Unplaced Characters Glass Pool */}
      <div
        ref={poolRef}
        onClick={() => {
          if (Date.now() < suppressClickUntilRef.current) return;
          if (selectedCharId) {
            void moveToRow(selectedCharId, 'pool');
          }
        }}
        className={`relative z-10 rounded-[26px] p-4 sm:p-5 space-y-3 bg-white/60 dark:bg-[#161C2C]/65 border-t border-l border-white/85 dark:border-white/22 border-r border-b border-r-black/10 border-b-black/12 dark:border-r-black/45 dark:border-b-black/50 transition-transform duration-150 ${
          activeDrag?.hoverRowId === 'pool' ? 'ring-2 ring-sky-400 scale-[1.01]' : ''
        }`}
        style={{
          boxShadow:
            '0 14px 32px -18px rgba(15,23,42,0.32), inset 0 1px 0 rgba(255,255,255,0.34)',
          backdropFilter: 'blur(14px) saturate(145%)',
          WebkitBackdropFilter: 'blur(14px) saturate(145%)',
        }}
      >
        <div className="flex items-center justify-between text-xs font-semibold text-[#111318]/65 dark:text-white/65">
          <span>Belum masuk tier · {unplaced.length}</span>
          {selectedCharId && (
            <span className="text-[#0047FF] dark:text-[#7BA4FF]">
              Ketuk baris tujuan
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-3 min-h-[96px] pt-2 items-center">
          {unplaced.map((ch) => (
            <TierCharCard
              key={ch.id}
              char={ch}
              selected={selectedCharId === ch.id}
              isDraggingThis={activeDrag?.charId === ch.id}
              isJellyBouncing={jellyCharId === ch.id}
              isBubbleMode={pinchBubbleMode}
              reduceMotion={reduceMotion}
              onCardPointerDown={handleCardPointerDown}
              onOpenChar={openCharacter}
            />
          ))}
          {unplaced.length === 0 && (
            <p className="text-xs text-[#111318]/48 dark:text-white/48">
              Semua karakter sudah masuk peringkat.
            </p>
          )}
        </div>
      </div>

      {/* Floating Lifted Bubble Ghost while dragging (stretches like a water droplet!) */}
      {activeDrag && draggedChar && (
        <Portal>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed left-0 top-0 z-[145] w-[82px] h-[82px] rounded-full overflow-hidden shadow-2xl"
            style={{
              transform: `translate3d(${activeDrag.x - 41}px, ${activeDrag.y - 41}px, 0) rotate(${dragAngle.toFixed(1)}deg) scale3d(${dragStretch.toFixed(2)}, ${dragSquash.toFixed(2)}, 1)`,
              border: '2px solid rgba(255,255,255,0.9)',
              boxShadow: `0 18px 40px -10px ${draggedChar.themeColor}AA, inset 0 2px 6px rgba(255,255,255,0.85)`,
              willChange: 'transform',
            }}
          >
            <div
              className="w-full h-full"
              style={{ transform: `rotate(${(-dragAngle).toFixed(1)}deg)` }}
            >
              <CharImage
                src={draggedChar.avatarUrl || draggedChar.fullBodyUrl}
                alt={draggedChar.name}
                accent={draggedChar.themeColor}
                className="w-full h-full"
              />
            </div>
            <div
              className="pointer-events-none absolute top-[10%] left-[18%] w-[44%] h-[22%] rounded-full"
              style={{
                background: 'linear-gradient(180deg, rgba(255,255,255,0.75), transparent)',
                transform: 'rotate(-24deg)',
              }}
            />
          </div>
        </Portal>
      )}

      {/* Minimalist "?" Help Glass Popover */}
      <Portal>
        {helpOpen && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              setHelpOpen(false);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerMove={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onPointerCancel={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onTouchCancel={(e) => e.stopPropagation()}
            className="fixed inset-0 z-[160] bg-black/32 flex items-center justify-center p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Panduan Tier List"
              className="w-full max-w-[340px] rounded-[28px] p-5 kk-glass-heavy space-y-3.5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-[#111318] dark:text-white">
                  Cara pakai
                </h2>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  aria-label="Tutup panduan"
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/8 dark:hover:bg-white/10 text-[#111318]/75 dark:text-white/75 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <ul className="space-y-2 text-[13px] leading-relaxed text-[#111318]/80 dark:text-white/80">
                <li>• <strong>Ketuk kartu</strong> lalu ketuk baris untuk memindahkan.</li>
                <li>• <strong>Tahan sebentar</strong> lalu seret kartu sebagai gelembung air.</li>
                <li>• Buka <strong>Atur</strong> untuk tambah/edit baris, template, dan pilih fandom/karakter.</li>
                <li>• <strong>Ketuk ganda</strong> kartu untuk membuka profil karakter.</li>
                <li>• Ada <strong>8 rahasia air</strong> tersembunyi di halaman ini.</li>
              </ul>
            </div>
          </div>
        )}
      </Portal>

      {/* Unified "Atur" Glass Sheet (Template, Baris, Pilih Karakter) */}
      <TierSettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        templates={allTemplates}
        activeTier={activeTier}
        characters={characters}
        fandoms={fandoms}
        onSwitchTemplate={handleSwitchTemplate}
        onSaveAsNewTemplate={handleSaveAsNewTemplate}
        onRenameTemplate={handleRenameTemplate}
        onDuplicateTemplate={handleDuplicateTemplate}
        onDeleteTemplate={handleDeleteTemplate}
        onUpdateRows={handleUpdateRows}
        onUpdateHiddenCharacters={handleUpdateHiddenCharacters}
      />

      {/* Brief <= 0.6s Liquid Glass Wipe strictly over Tier List area */}
      <LiquidGlassWipe
        wipeKey={wipeState.key}
        active={wipeState.active}
        reduceMotion={reduceMotion}
      />

      {/* Easter Eggs #1, #3, #4, #8 + drag trails & drop splashes */}
      <TierEasterEggOverlay
        reduceMotion={reduceMotion}
        goldRainKey={goldRainKey}
        vortex={vortex}
        waveKey={waveKey}
        masterAirKey={masterAirKey}
        showMasterBanner={showMasterBanner}
        onDismissMasterBanner={() => setShowMasterBanner(false)}
        splashes={splashes}
        trail={trail}
      />
    </div>
  );
};
