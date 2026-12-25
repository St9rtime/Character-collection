import { useEffect, useState, type RefObject } from 'react';

export type TargetFps = 30 | 60;
export type FrameCallback = (dtSec: number, nowMs: number) => void;
export type TelemetryCallback = (fps: number, frameMs: number) => void;

let targetFps: TargetFps = 60;
let rafId: number | null = null;
let lastFrameTime = 0;
let lastTickTime = 0;
let accumulatorMs = 0;
let visBound = false;

// Rolling telemetry window for the optional mini FPS overlay
let sampleStart = 0;
let sampleFrames = 0;
let lastMeasuredFps = 60;
let lastFrameMs = 16.7;

const subscribers = new Set<FrameCallback>();
const telemetrySubscribers = new Set<TelemetryCallback>();

function isDocumentVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden';
}

function stopLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function loop(now: number) {
  if (!isDocumentVisible() || (subscribers.size === 0 && telemetrySubscribers.size === 0)) {
    rafId = null;
    return;
  }

  rafId = requestAnimationFrame(loop);

  if (lastFrameTime === 0) {
    lastFrameTime = now;
    lastTickTime = now;
    sampleStart = now;
    accumulatorMs = 0;
    return;
  }

  const rawFrameMs = Math.min(100, Math.max(0, now - lastFrameTime));
  lastFrameTime = now;
  accumulatorMs += rawFrameMs;

  // Delta-time accumulator enforces both 30 FPS and 60 FPS caps even on 90Hz/120Hz displays
  const stepMs = 1000 / targetFps;
  if (accumulatorMs < stepMs - 0.8) {
    return;
  }

  accumulatorMs = Math.min(stepMs, Math.max(0, accumulatorMs - stepMs));
  const tickDtMs = now - lastTickTime;
  const clampedDtSec = Math.min(0.1, Math.max(0.001, tickDtMs / 1000));
  lastTickTime = now;

  // Dispatch to JS animation subscribers (counters, particles, charts, maps)
  subscribers.forEach((cb) => {
    try {
      cb(clampedDtSec, now);
    } catch {
      // Keep single centralized loop resilient
    }
  });

  // Update lightweight FPS telemetry roughly every 450ms (measures actual capped JS ticks/sec)
  sampleFrames += 1;
  const sampleSpan = now - sampleStart;
  if (sampleSpan >= 450) {
    lastMeasuredFps = Math.min(targetFps, Math.round((sampleFrames * 1000) / sampleSpan));
    lastFrameMs = Number((sampleSpan / Math.max(1, sampleFrames)).toFixed(1));
    sampleFrames = 0;
    sampleStart = now;
    telemetrySubscribers.forEach((cb) => cb(lastMeasuredFps, lastFrameMs));
  }
}

function ensureRunning() {
  if (typeof window === 'undefined') return;
  if (!visBound) {
    visBound = true;
    document.addEventListener('visibilitychange', () => {
      if (isDocumentVisible()) {
        if (subscribers.size > 0 || telemetrySubscribers.size > 0) {
          lastFrameTime = 0;
          lastTickTime = 0;
          accumulatorMs = 0;
          sampleStart = 0;
          sampleFrames = 0;
          ensureRunning();
        }
      } else {
        stopLoop();
      }
    });
  }
  if (rafId === null && isDocumentVisible() && (subscribers.size > 0 || telemetrySubscribers.size > 0)) {
    lastFrameTime = 0;
    lastTickTime = 0;
    accumulatorMs = 0;
    rafId = requestAnimationFrame(loop);
  }
}

export function setFrameLoopTargetFps(fps: TargetFps): void {
  targetFps = fps === 30 ? 30 : 60;
  accumulatorMs = 0;
  // Reset sample window so the FPS overlay reflects the new cap promptly
  sampleStart = performance.now();
  sampleFrames = 0;
}

export function getFrameLoopTargetFps(): TargetFps {
  return targetFps;
}

/**
 * Subscribe to the app's single centralized requestAnimationFrame loop.
 * Automatically honors the user's 30/60 FPS cap and pauses while the tab is hidden.
 */
export function subscribeFrame(cb: FrameCallback): () => void {
  subscribers.add(cb);
  ensureRunning();
  return () => {
    subscribers.delete(cb);
    if (subscribers.size === 0 && telemetrySubscribers.size === 0) {
      stopLoop();
    }
  };
}

/**
 * Subscribe to measured FPS snapshots from the same centralized RAF loop.
 */
export function subscribeFpsTelemetry(cb: TelemetryCallback): () => void {
  telemetrySubscribers.add(cb);
  cb(lastMeasuredFps, lastFrameMs);
  ensureRunning();
  return () => {
    telemetrySubscribers.delete(cb);
    if (subscribers.size === 0 && telemetrySubscribers.size === 0) {
      stopLoop();
    }
  };
}

/**
 * Returns true only when the referenced element is visible in the viewport
 * AND the browser tab is active, allowing offscreen animations to pause automatically.
 */
export function useVisibleAnimation(ref: RefObject<Element | null>, rootMargin = '80px'): boolean {
  const [visible, setVisible] = useState(true);
  const [tabVisible, setTabVisible] = useState(() => isDocumentVisible());

  useEffect(() => {
    const onVis = () => setTabVisible(isDocumentVisible());
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        setVisible(entries.some((e) => e.isIntersecting));
      },
      { rootMargin }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref, rootMargin]);

  return visible && tabVisible;
}
