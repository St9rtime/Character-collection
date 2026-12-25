import confetti from 'canvas-confetti';
import type { Transition } from 'motion/react';
import type { MotionIntensity, MotionSpeed } from '../types';

export const SPRING_SNAP: Transition = {
  type: 'spring',
  stiffness: 560,
  damping: 36,
  mass: 0.65,
};

export const SPRING_GLASS: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 30,
  mass: 0.85,
};

export const SPRING_BOUNCY: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 16,
  mass: 0.85,
};

export const SPRING_LIQUID: Transition = {
  type: 'spring',
  stiffness: 330,
  damping: 22,
  mass: 0.88,
};

export const SPRING_GENTLE: Transition = {
  type: 'spring',
  stiffness: 240,
  damping: 26,
  mass: 0.92,
};

export const FAST_TRANSITION: Transition = {
  duration: 0.1,
  ease: 'easeOut',
};

export const NORMAL_TRANSITION: Transition = {
  duration: 0.24,
  ease: [0.22, 1, 0.36, 1],
};

export function getSpeedMultiplier(speed: MotionSpeed = 'normal'): number {
  if (speed === 'cepat') return 0.6;
  if (speed === 'santai') return 1.55;
  return 1;
}

export function scaleTransition(t: Transition, speed: MotionSpeed = 'normal'): Transition {
  const mult = getSpeedMultiplier(speed);
  if (mult === 1) return t;
  const record = t as Record<string, unknown>;
  const next: Record<string, unknown> = { ...record };

  if (typeof record.delay === 'number') {
    next.delay = Number((record.delay * mult).toFixed(3));
  }

  if (record.type === 'spring') {
    // Shorter mult => higher stiffness, slightly higher damping; slower mult => softer stiffness, heavier mass
    const baseStiff = typeof record.stiffness === 'number' ? record.stiffness : 320;
    const baseDamp = typeof record.damping === 'number' ? record.damping : 24;
    const inv = 1 / mult;
    next.stiffness = Math.round(baseStiff * Math.pow(inv, 1.35));
    next.damping = Math.round(baseDamp * Math.pow(inv, 0.65));
    return next as Transition;
  }

  if (typeof record.duration === 'number') {
    next.duration = Number(Math.max(0.05, record.duration * mult).toFixed(3));
  }
  return next as Transition;
}

export function getIntensityTransition(
  intensity: MotionIntensity,
  preferred: Transition = SPRING_LIQUID,
  speed: MotionSpeed = 'normal'
): Transition {
  if (intensity === 'hemat') return FAST_TRANSITION;
  if (intensity === 'normal') return scaleTransition(NORMAL_TRANSITION, speed);
  return scaleTransition(preferred, speed);
}

export function getIntensityDuration(
  intensity: MotionIntensity,
  tier: 'short' | 'medium' | 'long',
  speed: MotionSpeed = 'normal'
): number {
  if (intensity === 'hemat') return tier === 'short' ? 0.08 : tier === 'medium' ? 0.12 : 0.2;
  const mult = getSpeedMultiplier(speed);
  if (intensity === 'normal') {
    const base = tier === 'short' ? 0.14 : tier === 'medium' ? 0.3 : 0.9;
    return Number((base * mult).toFixed(3));
  }
  const base = tier === 'short' ? 0.18 : tier === 'medium' ? 0.45 : 1.5;
  return Number((base * mult).toFixed(3));
}

export function burstStickerConfetti(intensity: MotionIntensity = 'ramai', colors?: string[]) {
  if (intensity === 'hemat' || typeof window === 'undefined') return;
  const palette = colors?.length ? colors : ['#0047FF', '#FF6B1A', '#2BB673', '#FFD166', '#FFFFFF'];
  const count = intensity === 'ramai' ? 76 : 26;
  confetti({
    particleCount: count,
    spread: intensity === 'ramai' ? 84 : 46,
    origin: { y: 0.65 },
    colors: palette,
    ticks: intensity === 'ramai' ? 200 : 120,
    scalar: intensity === 'ramai' ? 1.08 : 0.82,
    disableForReducedMotion: true,
  });
}

export function burstHeartConfetti(x = 0.5, y = 0.5, intensity: MotionIntensity = 'ramai') {
  if (intensity === 'hemat' || typeof window === 'undefined') return;
  confetti({
    particleCount: intensity === 'ramai' ? 32 : 10,
    spread: intensity === 'ramai' ? 68 : 42,
    startVelocity: intensity === 'ramai' ? 28 : 20,
    origin: { x, y },
    colors: ['#FF4D79', '#FF6B1A', '#FFB3C6', '#FFFFFF'],
    scalar: intensity === 'ramai' ? 0.92 : 0.72,
    ticks: intensity === 'ramai' ? 140 : 90,
    disableForReducedMotion: true,
  });
}
