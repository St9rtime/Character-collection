import { Howl } from 'howler';

const BASE = import.meta.env.BASE_URL || './';
const SOUND_PATHS = [
  `${BASE}assets/aistudio/switch35_3ce42931.ogg`,
  `${BASE}assets/aistudio/switch36_7ca886f3.ogg`,
  `${BASE}assets/aistudio/switch37_f6d6827c.ogg`,
];

let pool: Howl[] | null = null;
let soundEnabled = true;

export function setSoundEnabled(enabled: boolean) {
  soundEnabled = enabled;
}

export function isSoundEnabled() {
  return soundEnabled;
}

function ensurePool(): Howl[] {
  if (pool) return pool;
  if (typeof window === 'undefined') return [];
  pool = SOUND_PATHS.map(
    (src) =>
      new Howl({
        src: [src],
        format: ['ogg'],
        preload: true,
        volume: 0.45,
        pool: 4,
      })
  );
  return pool;
}

function playVariant(index: number, volume = 0.42, baseRate = 1, jitter = 0.08) {
  if (!soundEnabled) return;
  try {
    const list = ensurePool();
    const s = list[index % list.length];
    if (!s) return;
    const id = s.play();
    const rate = Math.max(0.6, Math.min(1.8, baseRate + (Math.random() * 2 - 1) * jitter));
    s.rate(rate, id);
    s.volume(volume, id);
  } catch {
    // Ignore playback errors in restricted autoplay contexts
  }
}

export function playClick() {
  const idx = Math.floor(Math.random() * SOUND_PATHS.length);
  playVariant(idx, 0.34, 1.0, 0.1);
}

export function playNav() {
  playVariant(0, 0.38, 1.08, 0.06);
}

export function playTick() {
  playVariant(0, 0.22, 1.38, 0.04);
}

export function playToggle(on: boolean) {
  playVariant(on ? 1 : 2, 0.42, on ? 1.18 : 0.86, 0.05);
}

export function playPop() {
  playVariant(1, 0.46, 1.24, 0.08);
}

export function playSheetOpen() {
  playVariant(2, 0.36, 0.92, 0.04);
}

export function playSheetClose() {
  playVariant(0, 0.32, 0.8, 0.04);
}

export function playRefresh() {
  playVariant(1, 0.42, 1.0, 0.04);
  setTimeout(() => playVariant(2, 0.38, 1.28, 0.04), 85);
}

export function playSuccess() {
  playVariant(0, 0.42, 1.0, 0.03);
  setTimeout(() => playVariant(1, 0.46, 1.22, 0.03), 75);
  setTimeout(() => playVariant(2, 0.44, 1.42, 0.03), 150);
}

export function playDelete() {
  playVariant(2, 0.42, 0.78, 0.04);
  setTimeout(() => playVariant(0, 0.32, 0.66, 0.04), 70);
}
