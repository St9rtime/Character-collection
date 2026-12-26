import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pointer } from 'lucide-react';
import {
  playGlassCrack,
  playGlassReform,
  playGlassShatter,
  playPop,
  playWaterSplash,
  playWaveWhoosh,
} from '../lib/sound';
import {
  getCriticalHomeImages,
  prepareCriticalImageTask,
  prepareTierListData,
  recordStartupError,
  STEP_TIMEOUT_MS,
  withStepTimeout,
} from '../lib/startupLoader';
import { useApp } from '../context/AppContext';

export const GUEST_SESSION_KEY = 'kk_guest_session_v1';
export const GLASS_BREAKER_PENDING_KEY = 'kk_glass_breaker_pending_v1';

interface CrackLine {
  id: string;
  d: string;
  width: number;
  opacity: number;
}

interface ShatterParticle {
  id: string;
  kind: 'shard' | 'drop';
  x0: number;
  y0: number;
  tx: number;
  ty: number;
  rot: number;
  rotEnd: number;
  size: number;
  points?: string;
  gradientAngle?: number;
  delay: number;
}

interface EntryDropParticle {
  id: string;
  tx: number;
  ty: number;
  size: number;
  delay: number;
}

const BUBBLE_VIEWBOX = 240;
const BUBBLE_R = BUBBLE_VIEWBOX / 2;
const MAX_SHARDS = 20; // 20 shards + 10 droplets = 30 max elements strictly
const MAX_DROPS = 10;
const ENTRY_DROP_COUNT = 14;

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates organic branching SVG crack paths radiating from the exact tap point (ox, oy)
 * inside the 240×240 bubble coordinate system.
 */
function generateCrackCluster(ox: number, oy: number, tapStep: number, seed: number): CrackLine[] {
  const rand = seededRand(seed);
  const lines: CrackLine[] = [];
  const mainCount = 3 + tapStep;
  const maxLen = 36 + tapStep * 22;

  for (let i = 0; i < mainCount; i++) {
    const baseAngle = (Math.PI * 2 * i) / mainCount + (rand() - 0.5) * 0.65;
    const segments = 3 + Math.floor(rand() * 2);
    const stepLen = maxLen / segments;
    let cx = ox;
    let cy = oy;
    let d = `M ${cx.toFixed(1)} ${cy.toFixed(1)}`;
    let angle = baseAngle;

    for (let s = 1; s <= segments; s++) {
      angle += (rand() - 0.5) * 0.58;
      const len = stepLen * (0.72 + rand() * 0.56);
      const nx = cx + Math.cos(angle) * len;
      const ny = cy + Math.sin(angle) * len;
      d += ` L ${nx.toFixed(1)} ${ny.toFixed(1)}`;

      if (s >= 1 && s < segments && rand() > 0.35 - tapStep * 0.08) {
        const forkAngle = angle + (rand() > 0.5 ? 1 : -1) * (0.45 + rand() * 0.5);
        const fLen = len * (0.55 + rand() * 0.65);
        const fx = nx + Math.cos(forkAngle) * fLen;
        const fy = ny + Math.sin(forkAngle) * fLen;
        lines.push({
          id: `c-${tapStep}-${i}-f-${s}`,
          d: `M ${nx.toFixed(1)} ${ny.toFixed(1)} L ${fx.toFixed(1)} ${fy.toFixed(1)}`,
          width: 0.9 + rand() * 0.55,
          opacity: 0.58 + rand() * 0.25,
        });
      }

      cx = nx;
      cy = ny;
    }

    lines.push({
      id: `c-${tapStep}-${i}`,
      d,
      width: 1.15 + tapStep * 0.16,
      opacity: 0.78 + rand() * 0.18,
    });
  }

  return lines;
}

/**
 * Generates strictly <= 30 particles (20 reflective glass shards + 10 water droplets)
 * animated purely with transform & opacity.
 */
function generateShatterParticles(ox: number, oy: number): ShatterParticle[] {
  const rand = seededRand(Date.now());
  const particles: ShatterParticle[] = [];

  for (let i = 0; i < MAX_SHARDS; i++) {
    const angle = (Math.PI * 2 * i) / MAX_SHARDS + (rand() - 0.5) * 0.24;
    const ring = i % 2 === 0 ? 0.38 : 0.72;
    const startR = ring * BUBBLE_R * (0.78 + rand() * 0.3);
    const x0 = Math.cos(angle) * startR;
    const y0 = Math.sin(angle) * startR;

    const dx = x0 - (ox - BUBBLE_R);
    const dy = y0 - (oy - BUBBLE_R);
    const dLen = Math.max(1, Math.hypot(dx, dy));
    const push = 90 + rand() * 135;
    const tx = (dx / dLen) * push + (rand() - 0.5) * 42;
    const ty = (dy / dLen) * push + 44 + rand() * 60;

    const size = 26 + rand() * 24;
    const a1 = rand() * 0.6;
    const p1x = Math.cos(a1) * size * 0.55;
    const p1y = Math.sin(a1) * size * 0.55;
    const p2x = Math.cos(a1 + 1.85 + rand() * 0.45) * size * 0.6;
    const p2y = Math.sin(a1 + 1.85 + rand() * 0.45) * size * 0.6;
    const p3x = Math.cos(a1 + 3.9 + rand() * 0.45) * size * 0.52;
    const p3y = Math.sin(a1 + 3.9 + rand() * 0.45) * size * 0.52;
    const hasQuad = rand() > 0.42;
    const points = hasQuad
      ? `${(p1x + size).toFixed(1)},${(p1y + size).toFixed(1)} ${(p2x + size).toFixed(1)},${(p2y + size).toFixed(1)} ${(-p1x * 0.5 + size).toFixed(1)},${(p3y * 0.8 + size).toFixed(1)} ${(p3x + size).toFixed(1)},${(p3y + size).toFixed(1)}`
      : `${(p1x + size).toFixed(1)},${(p1y + size).toFixed(1)} ${(p2x + size).toFixed(1)},${(p2y + size).toFixed(1)} ${(p3x + size).toFixed(1)},${(p3y + size).toFixed(1)}`;

    particles.push({
      id: `shard-${i}`,
      kind: 'shard',
      x0,
      y0,
      tx,
      ty,
      rot: (rand() - 0.5) * 40,
      rotEnd: (rand() > 0.5 ? 1 : -1) * (160 + rand() * 210),
      size,
      points,
      gradientAngle: Math.round(rand() * 360),
      delay: Math.round(rand() * 35),
    });
  }

  for (let i = 0; i < MAX_DROPS; i++) {
    const angle = (Math.PI * 2 * i) / MAX_DROPS + (rand() - 0.5) * 0.55;
    const startR = 14 + rand() * 40;
    const x0 = Math.cos(angle) * startR;
    const y0 = Math.sin(angle) * startR;
    const push = 100 + rand() * 125;
    const tx = Math.cos(angle) * push;
    const ty = Math.sin(angle) * push + 64 + rand() * 52;
    particles.push({
      id: `drop-${i}`,
      kind: 'drop',
      x0,
      y0,
      tx,
      ty,
      rot: 0,
      rotEnd: 0,
      size: 7 + rand() * 7,
      delay: Math.round(rand() * 45),
    });
  }

  return particles;
}

function generateEntryBurstDrops(): EntryDropParticle[] {
  const rand = seededRand(Date.now() + 137);
  const drops: EntryDropParticle[] = [];
  for (let i = 0; i < ENTRY_DROP_COUNT; i++) {
    const angle = (Math.PI * 2 * i) / ENTRY_DROP_COUNT + (rand() - 0.5) * 0.36;
    const dist = 64 + rand() * 110;
    drops.push({
      id: `ed-${i}`,
      tx: Math.cos(angle) * dist,
      ty: Math.sin(angle) * dist - 22 + rand() * 36,
      size: 7 + rand() * 9,
      delay: Math.round(rand() * 40),
    });
  }
  return drops;
}

interface BootLoadingScreenProps {
  reduceMotion: boolean;
  mainMountReady: boolean;
  onCriticalImagesDone?: (preparedKeys: Set<string>) => void;
  onUnlockGlassBreaker: () => void;
  onTransitionStart?: () => void;
  onComplete: () => void;
}

export const BootLoadingScreen: React.FC<BootLoadingScreenProps> = ({
  reduceMotion,
  mainMountReady,
  onCriticalImagesDone,
  onUnlockGlassBreaker,
  onTransitionStart,
  onComplete,
}) => {
  const { ready, characters, fandoms, tierLists } = useApp();

  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('Memuat koleksi karakter');
  const [readyToEnter, setReadyToEnter] = useState(false);
  const [enteringState, setEnteringState] = useState<'idle' | 'splash' | 'fade'>('idle');
  const [tabHidden, setTabHidden] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  );

  // Big bubble 5-tap glass-breaker easter egg state (kept completely separate from entry bubble)
  const [tapCount, setTapCount] = useState(0);
  const [cracks, setCracks] = useState<CrackLine[]>([]);
  const [shakeKey, setShakeKey] = useState(0);
  const [shatterActive, setShatterActive] = useState(false);
  const [shatterParticles, setShatterParticles] = useState<ShatterParticle[] | null>(null);
  const [reformKey, setReformKey] = useState(0);
  const [bubbleHidden, setBubbleHidden] = useState(false);

  // Entry bubble splash particles
  const [entryDrops, setEntryDrops] = useState<EntryDropParticle[] | null>(null);

  const realTargetRef = useRef(6);
  const displayPctRef = useRef(0);
  const pipelineDoneRef = useRef(false);
  const pipelineStartedRef = useRef(false);
  const readyRef = useRef(ready);
  const mainMountReadyRef = useRef(mainMountReady);
  const reduceMotionRef = useRef(reduceMotion);
  const onCriticalImagesDoneRef = useRef(onCriticalImagesDone);
  const onTransitionStartRef = useRef(onTransitionStart);
  const onCompleteRef = useRef(onComplete);
  const tapCountRef = useRef(0);
  const shatterActiveRef = useRef(false);
  const enteringRef = useRef(false);
  const unlockCalledRef = useRef(false);
  const pointerTapHandledRef = useRef(false);

  const bubbleRef = useRef<HTMLButtonElement>(null);
  const entryBubbleRef = useRef<HTMLButtonElement>(null);
  const particleRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const entryDropRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const timersRef = useRef<number[]>([]);
  const activeAnimsRef = useRef<Animation[]>([]);

  readyRef.current = ready;
  mainMountReadyRef.current = mainMountReady;
  reduceMotionRef.current = reduceMotion;
  onCriticalImagesDoneRef.current = onCriticalImagesDone;
  onTransitionStartRef.current = onTransitionStart;
  onCompleteRef.current = onComplete;
  tapCountRef.current = tapCount;
  shatterActiveRef.current = shatterActive;

  // Pause animations & RAF cleanly when tab is hidden; clean up all timers/animations on unmount
  useEffect(() => {
    const onVis = () => {
      setTabHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
      activeAnimsRef.current.forEach((anim) => {
        try {
          anim.cancel();
        } catch {
          // Ignore already cancelled animations
        }
      });
      activeAnimsRef.current = [];
      particleRefs.current.clear();
      entryDropRefs.current.clear();
    };
  }, []);

  // Real data, font, critical image, Tier List, home component, and animation warm-up pipeline
  useEffect(() => {
    if (!ready) {
      realTargetRef.current = Math.max(realTargetRef.current, 10);
      setStatusText('Memuat koleksi karakter');
      return;
    }
    if (pipelineStartedRef.current) return;
    pipelineStartedRef.current = true;

    let cancelled = false;

    const waitTwoFrames = () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });

    const waitForMainMount = () => {
      if (mainMountReadyRef.current) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const start = performance.now();
        const check = () => {
          if (cancelled || mainMountReadyRef.current || performance.now() - start >= STEP_TIMEOUT_MS) {
            resolve();
            return;
          }
          requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      });
    };

    const runPipeline = async () => {
      // 1. Database ready -> 25%
      realTargetRef.current = 25;

      // 2. Load fonts (real document.fonts check, 8s timeout guard) -> 40%
      if (!cancelled) setStatusText('Memuat font');
      if (typeof document !== 'undefined' && document.fonts) {
        await withStepTimeout(
          Promise.allSettled([
            document.fonts.ready,
            document.fonts.load('700 16px "Bricolage Grotesque"'),
            document.fonts.load('500 16px "Manrope"'),
          ]),
          'Memuat font',
          STEP_TIMEOUT_MS
        );
      }
      if (cancelled) return;
      realTargetRef.current = 40;

      // 3. Prepare & decode only immediate HomeView images -> 40..72%
      setStatusText('Menyiapkan gambar');
      const criticalTasks = getCriticalHomeImages(characters, fandoms);
      const preparedKeys = new Set<string>();

      if (criticalTasks.length === 0) {
        realTargetRef.current = 72;
      } else {
        let doneImages = 0;
        const concurrency = 3;
        let cursor = 0;

        const worker = async () => {
          while (!cancelled && cursor < criticalTasks.length) {
            const idx = cursor++;
            const task = criticalTasks[idx];
            await prepareCriticalImageTask(task);
            preparedKeys.add(task.key);
            doneImages += 1;
            if (!cancelled) {
              const frac = doneImages / criticalTasks.length;
              realTargetRef.current = Math.round(40 + frac * 32);
            }
          }
        };

        await Promise.all(
          Array.from({ length: Math.min(concurrency, criticalTasks.length) }, () => worker())
        );
      }
      if (cancelled) return;
      onCriticalImagesDoneRef.current?.(preparedKeys);
      realTargetRef.current = 72;

      // 4. Compile & verify Tier List templates + fandom groupings -> 85%
      setStatusText('Menyusun Tier List');
      await withStepTimeout(
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            try {
              prepareTierListData(tierLists, characters, fandoms);
            } catch (err) {
              recordStartupError('Menyusun Tier List', err);
            }
            resolve();
          });
        }),
        'Menyusun Tier List',
        STEP_TIMEOUT_MS
      );
      if (cancelled) return;
      realTargetRef.current = 85;

      // 5. Prepare main page components -> 92%
      setStatusText('Menyiapkan halaman utama');
      await withStepTimeout(waitForMainMount(), 'Menyiapkan halaman utama', STEP_TIMEOUT_MS);
      if (cancelled) return;
      realTargetRef.current = 92;

      // 6. Warm up animations & glass filter layers -> 100%
      setStatusText('Memanaskan animasi');
      await withStepTimeout(waitTwoFrames(), 'Memanaskan animasi', STEP_TIMEOUT_MS);
      if (cancelled) return;

      pipelineDoneRef.current = true;
      realTargetRef.current = 100;
    };

    void runPipeline();

    return () => {
      cancelled = true;
    };
  }, [ready, characters, fandoms, tierLists]);

  // Smooth RAF visual progress catching up strictly to realTargetRef (never faking ahead)
  useEffect(() => {
    if (readyToEnter || tabHidden) return;
    let rafId = 0;

    const tick = () => {
      const target = realTargetRef.current;
      let cur = displayPctRef.current;

      if (cur < target) {
        const diff = target - cur;
        const step = Math.max(0.45, diff * 0.22);
        cur = Math.min(target, cur + step);
        if (pipelineDoneRef.current && target === 100 && cur >= 99.4) {
          cur = 100;
        }
        displayPctRef.current = cur;
        const rounded = Math.min(100, Math.round(cur));
        setProgress((prev) => (prev === rounded ? prev : rounded));
      }

      if (pipelineDoneRef.current && displayPctRef.current >= 100) {
        setProgress(100);
        setStatusText('Siap masuk');
        setReadyToEnter(true);
        return; // Stop rAF loop completely once at 100%
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [readyToEnter, tabHidden]);

  // Focus entry bubble gently when 100% completes (if user isn't mid-tap on the big easter egg bubble)
  useEffect(() => {
    if (!readyToEnter) return;
    const active = document.activeElement;
    if (!active || active === document.body || active === document.documentElement) {
      const t = window.setTimeout(() => {
        entryBubbleRef.current?.focus({ preventScroll: true });
      }, 60);
      timersRef.current.push(t);
    }
  }, [readyToEnter]);

  // Animate big-bubble shatter shards & water droplets purely with transform & opacity
  useEffect(() => {
    if (!shatterParticles || reduceMotion) return;

    const anims: Animation[] = [];
    for (const p of shatterParticles) {
      const el = particleRefs.current.get(p.id);
      if (!el || typeof el.animate !== 'function') continue;

      if (p.kind === 'shard') {
        const anim = el.animate(
          [
            {
              opacity: 0.98,
              transform: `translate3d(${p.x0}px, ${p.y0}px, 0) rotate(${p.rot}deg) scale3d(1, 1, 1)`,
            },
            {
              opacity: 0.95,
              transform: `translate3d(${p.tx}px, ${p.ty}px, 0) rotate(${p.rotEnd}deg) scale3d(0.92, 0.92, 1)`,
              offset: 0.44,
            },
            {
              opacity: 0.72,
              transform: `translate3d(${(p.tx * 0.62).toFixed(1)}px, ${(p.ty * 0.56).toFixed(1)}px, 0) rotate(${(p.rotEnd * 0.42).toFixed(1)}deg) scale3d(0.76, 0.76, 1)`,
              offset: 0.68,
            },
            {
              opacity: 0,
              transform: 'translate3d(0px, 0px, 0) rotate(0deg) scale3d(0.18, 0.18, 1)',
            },
          ],
          {
            duration: 1450,
            delay: p.delay,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'forwards',
          }
        );
        anims.push(anim);
      } else {
        const anim = el.animate(
          [
            {
              opacity: 0.92,
              transform: `translate3d(${p.x0}px, ${p.y0}px, 0) scale3d(0.85, 0.85, 1)`,
            },
            {
              opacity: 0.86,
              transform: `translate3d(${p.tx * 0.78}px, ${p.ty * 0.64}px, 0) scale3d(1.12, 1.12, 1)`,
              offset: 0.38,
            },
            {
              opacity: 0,
              transform: `translate3d(${p.tx}px, ${p.ty + 26}px, 0) scale3d(0.3, 0.3, 1)`,
            },
          ],
          {
            duration: 860,
            delay: p.delay,
            easing: 'cubic-bezier(0.18, 0.88, 0.32, 1)',
            fill: 'forwards',
          }
        );
        anims.push(anim);
      }
    }

    activeAnimsRef.current.push(...anims);
    return () => {
      anims.forEach((a) => a.cancel());
    };
  }, [shatterParticles, reduceMotion]);

  // Animate entry-bubble burst droplets purely with transform & opacity
  useEffect(() => {
    if (!entryDrops || reduceMotion) return;

    const anims: Animation[] = [];
    for (const d of entryDrops) {
      const el = entryDropRefs.current.get(d.id);
      if (!el || typeof el.animate !== 'function') continue;

      const anim = el.animate(
        [
          { opacity: 0.95, transform: 'translate3d(0px, 0px, 0) scale3d(0.7, 0.7, 1)' },
          {
            opacity: 0.9,
            transform: `translate3d(${(d.tx * 0.68).toFixed(1)}px, ${(d.ty * 0.62).toFixed(1)}px, 0) scale3d(1.15, 1.15, 1)`,
            offset: 0.42,
          },
          {
            opacity: 0,
            transform: `translate3d(${d.tx.toFixed(1)}px, ${(d.ty + 34).toFixed(1)}px, 0) scale3d(0.25, 0.25, 1)`,
          },
        ],
        {
          duration: 540,
          delay: d.delay,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards',
        }
      );
      anims.push(anim);
    }

    activeAnimsRef.current.push(...anims);
    return () => {
      anims.forEach((a) => a.cancel());
    };
  }, [entryDrops, reduceMotion]);

  const triggerBigBubbleCrack = useCallback(
    (localX: number, localY: number) => {
      if (enteringRef.current || shatterActiveRef.current) return;

      const nextTap = tapCountRef.current + 1;
      setTapCount(nextTap);

      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(nextTap >= 5 ? [22, 35, 16] : 14);
        }
      } catch {
        // Ignore unsupported vibrate
      }

      if (nextTap < 5) {
        playGlassCrack(nextTap);
        const newLines = generateCrackCluster(
          localX,
          localY,
          nextTap,
          nextTap * 7919 + Math.round(localX * 31 + localY * 17)
        );
        setCracks((prev) => [...prev, ...newLines]);
        if (!reduceMotion) {
          setShakeKey((k) => k + 1);
        }
        return;
      }

      // 5th tap: shatter -> splash -> melt -> reform -> award secret badge "Pemecah Kaca"
      shatterActiveRef.current = true;
      setShatterActive(true);
      playGlassShatter();

      if (!unlockCalledRef.current) {
        unlockCalledRef.current = true;
        onUnlockGlassBreaker();
      }

      if (reduceMotion) {
        setBubbleHidden(true);
        const t1 = window.setTimeout(() => {
          setCracks([]);
          setBubbleHidden(false);
          playGlassReform();
        }, 320);
        const t2 = window.setTimeout(() => {
          shatterActiveRef.current = false;
          setShatterActive(false);
          setTapCount(0);
        }, 720);
        timersRef.current.push(t1, t2);
        return;
      }

      const generated = generateShatterParticles(localX, localY);
      setShatterParticles(generated);
      setBubbleHidden(true);

      const tReform = window.setTimeout(() => {
        setCracks([]);
        setBubbleHidden(false);
        setReformKey((k) => k + 1);
        playGlassReform();
      }, 1220);

      const tCleanup = window.setTimeout(() => {
        setShatterParticles(null);
        particleRefs.current.clear();
        shatterActiveRef.current = false;
        setShatterActive(false);
        setTapCount(0);
      }, 1780);

      timersRef.current.push(tReform, tCleanup);
    },
    [reduceMotion, onUnlockGlassBreaker]
  );

  const handleBigBubblePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      pointerTapHandledRef.current = true;
      const btn = bubbleRef.current;
      let localX = BUBBLE_R;
      let localY = BUBBLE_R;
      if (btn) {
        const rect = btn.getBoundingClientRect();
        localX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * BUBBLE_VIEWBOX;
        localY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * BUBBLE_VIEWBOX;
      }
      localX = Math.max(24, Math.min(BUBBLE_VIEWBOX - 24, localX));
      localY = Math.max(24, Math.min(BUBBLE_VIEWBOX - 24, localY));
      triggerBigBubbleCrack(localX, localY);
    },
    [triggerBigBubbleCrack]
  );

  const handleBigBubbleClick = useCallback(() => {
    if (pointerTapHandledRef.current) {
      pointerTapHandledRef.current = false;
      return;
    }
    // Keyboard Enter/Space activation
    triggerBigBubbleCrack(BUBBLE_R, BUBBLE_R);
  }, [triggerBigBubbleCrack]);

  // Pop the separate Entry Bubble ("Pecahkan gelembung untuk masuk")
  const handleEntryBubblePop = useCallback(() => {
    if (!readyToEnter || enteringRef.current) return;
    enteringRef.current = true;

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([16, 24, 14]);
      }
    } catch {
      // Ignore unsupported vibrate
    }

    playPop();

    if (reduceMotionRef.current) {
      setEnteringState('fade');
      const tStart = window.setTimeout(() => {
        onTransitionStartRef.current?.();
      }, 60);
      const tDone = window.setTimeout(() => {
        onCompleteRef.current();
      }, 260);
      timersRef.current.push(tStart, tDone);
      return;
    }

    playWaterSplash();
    playWaveWhoosh();
    setEntryDrops(generateEntryBurstDrops());
    setEnteringState('splash');

    // At peak water sweep coverage (~250ms), prepare target screen underneath
    const tStart = window.setTimeout(() => {
      onTransitionStartRef.current?.();
    }, 250);

    // Clean up & finish once water sweep leaves the viewport (~630ms)
    const tDone = window.setTimeout(() => {
      setEntryDrops(null);
      entryDropRefs.current.clear();
      onCompleteRef.current();
    }, 630);

    timersRef.current.push(tStart, tDone);
  }, [readyToEnter]);

  // Big bubble rising water transform (0% = bottom, 100% = full)
  const waterTranslateY = useMemo(() => {
    const pct = Math.max(0, Math.min(100, progress));
    return (1 - pct / 100) * 94 + (pct === 100 ? -6 : 0);
  }, [progress]);

  // Horizontal water tube translation (-100% = 0%, 0% = 100%)
  const tubeTranslateX = useMemo(() => {
    const pct = Math.max(0, Math.min(100, progress));
    return pct - 100;
  }, [progress]);

  const isSplashing = enteringState === 'splash';
  const isFading = enteringState === 'fade';
  const pauseIdleWaves = tabHidden || enteringState !== 'idle';

  return (
    <div
      data-boot-paused={pauseIdleWaves ? 'true' : undefined}
      className="fixed inset-0 z-[210] flex flex-col items-center justify-center px-5 py-6 select-none overflow-hidden"
      style={{
        opacity: isFading ? 0 : isSplashing ? 0.99 : 1,
        transition: isFading
          ? 'opacity 220ms ease'
          : isSplashing
            ? 'opacity 260ms ease 280ms'
            : 'none',
        pointerEvents: enteringState !== 'idle' ? 'none' : 'auto',
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="kk-boot-title"
      aria-describedby="kk-boot-status"
    >
      {/* Main centered vertical stack */}
      <div
        className="relative z-10 w-full max-w-[380px] flex flex-col items-center"
        style={{
          opacity: isSplashing ? 0 : 1,
          transform: isSplashing && !reduceMotion ? 'scale3d(0.96, 0.96, 1)' : 'scale3d(1, 1, 1)',
          transition: isSplashing
            ? 'opacity 200ms ease, transform 240ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'none',
        }}
      >
        {/* 1. Big Liquid Glass Bubble (5-tap Glass Breaker Easter Egg, separate from entry bubble) */}
        <div
          className="relative flex items-center justify-center"
          style={{
            width: 'clamp(156px, 24vh, 212px)',
            height: 'clamp(156px, 24vh, 212px)',
          }}
        >
          {/* Soft ambient glow behind big bubble */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-10 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(56, 189, 248, 0.24) 0%, rgba(0, 71, 255, 0.14) 44%, transparent 72%)',
              opacity: bubbleHidden ? 0.25 : 1,
              transition: 'opacity 280ms ease',
            }}
          />

          <div
            key={shakeKey}
            className={`w-full h-full ${shakeKey > 0 && !reduceMotion ? 'kk-crack-shake' : ''}`}
          >
            <button
              ref={bubbleRef}
              key={reformKey}
              type="button"
              onPointerDown={handleBigBubblePointerDown}
              onClick={handleBigBubbleClick}
              aria-label="Gelembung kaca besar, ketuk lima kali untuk memecahkan kaca"
              className={`relative block w-full h-full rounded-full overflow-hidden focus-visible:outline-2 focus-visible:outline-sky-300 focus-visible:outline-offset-4 cursor-pointer touch-manipulation ${
                reduceMotion
                  ? ''
                  : reformKey > 0
                    ? 'kk-bubble-reform'
                    : 'kk-droplet-pulse'
              }`}
              style={{
                opacity: bubbleHidden ? 0 : 1,
                transition: reduceMotion ? 'opacity 220ms ease' : 'opacity 140ms ease',
                background:
                  'radial-gradient(circle at 30% 24%, rgba(255, 255, 255, 0.24) 0%, rgba(125, 211, 252, 0.08) 46%, rgba(15, 23, 42, 0.36) 100%)',
                boxShadow:
                  'inset 0 2px 10px rgba(255, 255, 255, 0.56), inset 0 -10px 26px rgba(56, 189, 248, 0.22), inset 8px 0 18px rgba(147, 197, 253, 0.12), inset -8px 0 18px rgba(0, 71, 255, 0.16), 0 22px 60px -14px rgba(0, 71, 255, 0.45)',
                border: '1.5px solid rgba(255, 255, 255, 0.42)',
                WebkitTapHighlightColor: 'transparent',
              }}
            >
              {/* Static subtle refraction tint */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{
                  background:
                    'conic-gradient(from 210deg at 50% 50%, rgba(255,255,255,0.16), rgba(56,189,248,0.06), rgba(0,71,255,0.14), rgba(165,243,252,0.18), rgba(255,255,255,0.16))',
                  opacity: 0.45,
                }}
              />

              {/* Rising water inside big bubble */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
              >
                <div
                  className="absolute inset-0"
                  style={{
                    transform: `translate3d(0, ${waterTranslateY.toFixed(2)}%, 0)`,
                    willChange: readyToEnter ? 'auto' : 'transform',
                  }}
                >
                  {!readyToEnter && (
                    <>
                      <svg
                        viewBox="0 0 480 48"
                        preserveAspectRatio="none"
                        className={`absolute -top-[20px] left-0 h-[26px] w-[200%] ${
                          reduceMotion ? '' : 'kk-bubble-wave-back'
                        }`}
                        style={{ opacity: 0.55 }}
                      >
                        <path
                          d="M0,26 C60,8 120,40 180,22 C240,4 300,38 360,22 C420,6 450,24 480,26 L480,48 L0,48 Z"
                          fill="rgba(125, 211, 252, 0.72)"
                        />
                      </svg>
                      <svg
                        viewBox="0 0 480 48"
                        preserveAspectRatio="none"
                        className={`absolute -top-[16px] left-0 h-[24px] w-[200%] ${
                          reduceMotion ? '' : 'kk-bubble-wave-front'
                        }`}
                      >
                        <path
                          d="M0,22 C60,40 120,6 180,24 C240,42 300,8 360,24 C420,40 450,20 480,22 L480,48 L0,48 Z"
                          fill="rgba(56, 189, 248, 0.76)"
                        />
                        <path
                          d="M0,22 C60,40 120,6 180,24 C240,42 300,8 360,24 C420,40 450,20 480,22"
                          fill="none"
                          stroke="rgba(255,255,255,0.75)"
                          strokeWidth="2"
                        />
                      </svg>
                    </>
                  )}

                  <div
                    className="absolute inset-x-0 top-0 h-[120%]"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(56, 189, 248, 0.76) 0%, rgba(14, 116, 224, 0.84) 44%, rgba(0, 56, 196, 0.92) 100%)',
                    }}
                  />
                </div>
              </div>

              {/* Specular highlights */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[9%] left-[14%] w-[44%] h-[22%] rounded-full"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(255, 255, 255, 0.78) 0%, rgba(255, 255, 255, 0.08) 100%)',
                  transform: 'rotate(-26deg)',
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[28%] left-[11%] w-[9px] h-[9px] rounded-full bg-white/75"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-[6%] left-[20%] right-[20%] h-[16%] rounded-full"
                style={{
                  background:
                    'radial-gradient(ellipse at center, rgba(186, 230, 253, 0.56) 0%, transparent 72%)',
                }}
              />

              {/* Progressive glass crack SVG overlay */}
              {cracks.length > 0 && (
                <svg
                  aria-hidden="true"
                  viewBox={`0 0 ${BUBBLE_VIEWBOX} ${BUBBLE_VIEWBOX}`}
                  className="pointer-events-none absolute inset-0 w-full h-full"
                >
                  {cracks.map((c) => (
                    <g key={c.id}>
                      <path
                        d={c.d}
                        fill="none"
                        stroke="rgba(12, 74, 110, 0.5)"
                        strokeWidth={c.width + 1.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={c.opacity * 0.7}
                      />
                      <path
                        d={c.d}
                        fill="none"
                        stroke="rgba(255, 255, 255, 0.94)"
                        strokeWidth={c.width}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={c.opacity}
                      />
                    </g>
                  ))}
                </svg>
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{
                  border: '1px solid rgba(255, 255, 255, 0.35)',
                  boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.78)',
                }}
              />
            </button>
          </div>

          {/* Big-bubble shatter shards & water splash droplets */}
          {shatterParticles && !reduceMotion && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
            >
              {shatterParticles.map((p) => (
                <div
                  key={p.id}
                  ref={(node) => {
                    if (node) particleRefs.current.set(p.id, node);
                    else particleRefs.current.delete(p.id);
                  }}
                  className="absolute"
                  style={{
                    width: p.kind === 'shard' ? p.size * 2 : p.size,
                    height: p.kind === 'shard' ? p.size * 2 : p.size,
                    willChange: 'transform, opacity',
                  }}
                >
                  {p.kind === 'shard' ? (
                    <svg
                      viewBox={`0 0 ${p.size * 2} ${p.size * 2}`}
                      className="w-full h-full overflow-visible"
                    >
                      <defs>
                        <linearGradient
                          id={`sg-${p.id}`}
                          x1="0%"
                          y1="0%"
                          x2="100%"
                          y2="100%"
                          gradientTransform={`rotate(${p.gradientAngle || 0} 0.5 0.5)`}
                        >
                          <stop offset="0%" stopColor="rgba(255,255,255,0.92)" />
                          <stop offset="48%" stopColor="rgba(186,230,253,0.48)" />
                          <stop offset="100%" stopColor="rgba(56,189,248,0.68)" />
                        </linearGradient>
                      </defs>
                      <polygon
                        points={p.points}
                        fill={`url(#sg-${p.id})`}
                        stroke="rgba(255,255,255,0.9)"
                        strokeWidth="1.2"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : (
                    <div
                      className="w-full h-full rounded-full"
                      style={{
                        background:
                          'radial-gradient(circle at 32% 30%, rgba(255,255,255,0.95) 0%, rgba(125,211,252,0.85) 55%, rgba(14,165,233,0.72) 100%)',
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Wordmark */}
        <h1
          id="kk-boot-title"
          className="mt-5 font-display font-bold tracking-tight text-[clamp(1.5rem,4.6vw,2rem)] text-white text-center text-balance"
        >
          Koleksi Karakter
        </h1>

        {/* 3. Glass Tube Water Progress Bar + Real Process Status */}
        <div className="mt-4 w-full max-w-[336px] flex flex-col items-center">
          <div
            role="progressbar"
            aria-label="Progres pemuatan aplikasi"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            aria-valuetext={`${progress}% — ${statusText}`}
            className="relative w-full h-8 rounded-full overflow-hidden"
            style={{
              background:
                'linear-gradient(180deg, rgba(15, 23, 42, 0.72) 0%, rgba(15, 23, 42, 0.56) 100%)',
              borderTop: '1.5px solid rgba(255, 255, 255, 0.55)',
              borderLeft: '1px solid rgba(255, 255, 255, 0.36)',
              borderRight: '1px solid rgba(255, 255, 255, 0.16)',
              borderBottom: '1px solid rgba(0, 0, 0, 0.45)',
              boxShadow:
                'inset 0 2px 6px rgba(0, 0, 0, 0.42), inset 0 -1px 2px rgba(255, 255, 255, 0.18), 0 12px 28px -10px rgba(0, 71, 255, 0.42)',
            }}
          >
            {/* Water fill inside the glass tube (compositor translate3d ONLY) */}
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full overflow-hidden"
              style={{
                transform: `translate3d(${tubeTranslateX.toFixed(2)}%, 0, 0)`,
                willChange: readyToEnter ? 'auto' : 'transform',
              }}
            >
              <div
                className="relative w-full h-full"
                style={{
                  background:
                    'linear-gradient(90deg, #003BD1 0%, #0057FF 45%, #0284C7 86%, #38BDF8 100%)',
                  boxShadow: 'inset 0 2px 4px rgba(186, 230, 253, 0.48)',
                }}
              >
                {/* Animated water caustic strip while loading */}
                {!reduceMotion && !readyToEnter && progress > 1 && (
                  <span
                    aria-hidden="true"
                    className="kk-liquid-wave-strip absolute inset-0 opacity-35 pointer-events-none"
                  />
                )}
                {/* Meniscus highlight along the top of water */}
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[42%] bg-gradient-to-b from-white/55 to-transparent pointer-events-none"
                />
                {/* Bright curved water front glow */}
                {progress > 2 && progress < 100 && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 top-0 bottom-0 w-3 bg-gradient-to-l from-sky-200/80 to-transparent pointer-events-none"
                  />
                )}
              </div>
            </div>

            {/* Crisp glass tube specular reflection streak */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 top-[3px] h-[5px] rounded-full"
              style={{
                background:
                  'linear-gradient(90deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.58) 50%, rgba(255,255,255,0.12) 100%)',
              }}
            />

            {/* Percentage readout centered in glass tube */}
            <span
              className="relative z-10 w-full h-full flex items-center justify-center font-mono text-xs font-bold tabular-nums tracking-wider text-white"
              style={{ textShadow: '0 1px 3px rgba(2, 6, 23, 0.72)' }}
            >
              {progress}%
            </span>
          </div>

          {/* Running process text directly under the bar */}
          <p
            id="kk-boot-status"
            aria-live="polite"
            aria-atomic="true"
            className="mt-2.5 min-h-[20px] text-[13px] font-medium text-sky-100/85 text-center truncate max-w-full"
          >
            {statusText}
          </p>
        </div>

        {/* 4. Separate Entry Bubble below bar (appears ONLY after 100%, no auto-transition) */}
        <div className="mt-5 min-h-[118px] flex flex-col items-center justify-start">
          {readyToEnter && (
            <button
              ref={entryBubbleRef}
              type="button"
              onClick={handleEntryBubblePop}
              aria-label="Pecahkan gelembung untuk masuk"
              className={`group relative flex flex-col items-center gap-2.5 px-4 py-1.5 rounded-2xl cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-sky-300 focus-visible:outline-offset-4 ${
                reduceMotion ? '' : 'kk-entry-bubble-appear'
              }`}
              style={{ WebkitTapHighlightColor: 'transparent' }}
            >
              <div className="relative flex items-center justify-center w-[76px] h-[76px]">
                {/* Expanding tap ring hint */}
                {!reduceMotion && (
                  <span
                    aria-hidden="true"
                    className="kk-tap-ring-pulse pointer-events-none absolute inset-0 rounded-full border border-sky-300/60"
                  />
                )}

                {/* Liquid Glass entry bubble sphere */}
                <span
                  aria-hidden="true"
                  className="relative w-full h-full rounded-full flex items-center justify-center overflow-hidden transition-transform duration-150 group-hover:scale-105 group-active:scale-90"
                  style={{
                    background:
                      'radial-gradient(circle at 32% 24%, rgba(255, 255, 255, 0.34) 0%, rgba(56, 189, 248, 0.24) 48%, rgba(0, 71, 255, 0.56) 100%)',
                    borderTop: '1.5px solid rgba(255, 255, 255, 0.82)',
                    borderLeft: '1.5px solid rgba(255, 255, 255, 0.58)',
                    borderRight: '1px solid rgba(125, 211, 252, 0.38)',
                    borderBottom: '1px solid rgba(0, 71, 255, 0.55)',
                    boxShadow:
                      'inset 0 2px 6px rgba(255, 255, 255, 0.65), inset 0 -6px 14px rgba(0, 71, 255, 0.36), 0 14px 32px -8px rgba(14, 165, 233, 0.65)',
                  }}
                >
                  {/* Specular highlight */}
                  <span
                    className="pointer-events-none absolute top-[10%] left-[16%] w-[42%] h-[20%] rounded-full"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(255,255,255,0.78) 0%, rgba(255,255,255,0.06) 100%)',
                      transform: 'rotate(-24deg)',
                    }}
                  />
                  {/* Tapping finger icon */}
                  <Pointer
                    size={26}
                    strokeWidth={2}
                    className={`relative z-10 text-white drop-shadow-[0_2px_6px_rgba(2,6,23,0.45)] ${
                      reduceMotion ? '' : 'kk-finger-tap-hint'
                    }`}
                  />
                </span>

                {/* Entry bubble burst droplets */}
                {entryDrops && !reduceMotion && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
                  >
                    {entryDrops.map((d) => (
                      <div
                        key={d.id}
                        ref={(node) => {
                          if (node) entryDropRefs.current.set(d.id, node);
                          else entryDropRefs.current.delete(d.id);
                        }}
                        className="absolute rounded-full"
                        style={{
                          width: d.size,
                          height: d.size,
                          background:
                            'radial-gradient(circle at 32% 30%, rgba(255,255,255,0.96) 0%, rgba(125,211,252,0.88) 55%, rgba(0,71,255,0.75) 100%)',
                          willChange: 'transform, opacity',
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Unboxed instruction caption */}
              <span className="text-[13.5px] font-semibold tracking-tight text-white/95 group-hover:text-sky-200 transition-colors">
                Pecahkan gelembung untuk masuk
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Screen-sweeping water splash wave when entry bubble is popped (skipped on reduceMotion -> fade) */}
      {isSplashing && !reduceMotion && (
        <div
          aria-hidden="true"
          className="kk-entry-water-sweep pointer-events-none fixed inset-x-0 -top-[28vh] h-[156vh] z-30"
          style={{ willChange: 'transform, opacity' }}
        >
          {/* Curved liquid top crest */}
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="w-full h-[96px] block"
          >
            <path
              d="M0,78 C180,18 360,118 580,54 C790,-4 990,104 1200,44 L1200,120 L0,120 Z"
              fill="rgba(56, 189, 248, 0.88)"
            />
            <path
              d="M0,78 C180,18 360,118 580,54 C790,-4 990,104 1200,44"
              fill="none"
              stroke="rgba(255, 255, 255, 0.9)"
              strokeWidth="4"
            />
          </svg>
          {/* Sweeping liquid water body */}
          <div
            className="w-full flex-1 h-[calc(100%-96px)]"
            style={{
              background:
                'linear-gradient(180deg, rgba(56, 189, 248, 0.88) 0%, rgba(14, 165, 233, 0.84) 32%, rgba(0, 71, 255, 0.86) 72%, rgba(13, 27, 62, 0.92) 100%)',
            }}
          />
        </div>
      )}
    </div>
  );
};
