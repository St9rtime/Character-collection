import type { Character, Fandom, TierList } from '../types';
import { resolveTierTemplates, groupCharactersByFandom } from '../components/tier/tierTemplates';
import { preloadCharImage, tryDecodeImageUrl } from '../components/CharImage';

export const STEP_TIMEOUT_MS = 8000;

export interface StartupErrorRecord {
  step: string;
  detail: string;
  message: string;
  timestamp: string;
}

const startupErrors: StartupErrorRecord[] = [];

export function recordStartupError(step: string, err: unknown, detail = ''): StartupErrorRecord {
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : 'Proses gagal atau melewati batas waktu';
  const entry: StartupErrorRecord = {
    step,
    detail,
    message,
    timestamp: new Date().toISOString(),
  };
  startupErrors.push(entry);
  if (startupErrors.length > 50) {
    startupErrors.shift();
  }
  console.warn(`[StartupLoader] Lewati "${step}"${detail ? ` (${detail})` : ''}:`, message);
  return entry;
}

export function getStartupErrors(): readonly StartupErrorRecord[] {
  return startupErrors;
}

export function clearStartupErrors(): void {
  startupErrors.length = 0;
}

export async function withStepTimeout<T>(
  promise: Promise<T>,
  stepName: string,
  timeoutMs = STEP_TIMEOUT_MS,
  detail = ''
): Promise<{ ok: boolean; value?: T; timedOut?: boolean; error?: unknown }> {
  let timerId = 0;
  let settled = false;

  const timeoutPromise = new Promise<{ ok: false; timedOut: true; error: Error }>((resolve) => {
    timerId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      const err = new Error(`Melewati batas waktu ${Math.round(timeoutMs / 1000)} detik`);
      recordStartupError(stepName, err, detail);
      resolve({ ok: false, timedOut: true, error: err });
    }, timeoutMs);
  });

  const workPromise = promise
    .then((value) => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timerId);
      }
      return { ok: true as const, value };
    })
    .catch((error) => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timerId);
        recordStartupError(stepName, error, detail);
      }
      return { ok: false as const, error };
    });

  return Promise.race([workPromise, timeoutPromise]);
}

export interface CriticalImageTask {
  key: string;
  url: string;
  transparentBg: boolean;
  maxDim: number;
  label: string;
}

/**
 * Selects only the images that appear immediately on the initial Home screen
 * (today's featured spotlight + the 4 newest character cards + top universe cover).
 */
export function getCriticalHomeImages(
  characters: Character[],
  fandoms: Fandom[]
): CriticalImageTask[] {
  const tasks: CriticalImageTask[] = [];
  const seen = new Set<string>();

  const pushTask = (
    url: string | undefined,
    transparentBg: boolean,
    maxDim: number,
    label: string
  ) => {
    if (!url) return;
    const key = `${url}|${transparentBg ? 'cut' : 'raw'}|${maxDim}`;
    if (seen.has(key)) return;
    seen.add(key);
    tasks.push({ key, url, transparentBg, maxDim, label });
  };

  if (characters.length > 0) {
    const today = new Date();
    const dayKey = today.getFullYear() * 366 + today.getMonth() * 31 + today.getDate();
    const featured = characters[dayKey % characters.length];
    if (featured) {
      pushTask(
        featured.fullBodyUrl || featured.avatarUrl,
        true,
        820,
        featured.name
      );
    }

    const newest = [...characters]
      .sort((a, b) =>
        (b.discoveredAt || b.createdAt).localeCompare(a.discoveredAt || a.createdAt)
      )
      .slice(0, 4);

    for (const c of newest) {
      pushTask(c.fullBodyUrl || c.avatarUrl, true, 420, c.name);
    }
  }

  // Also ensure the top pinned universe cover is ready for fast switch to Koleksi
  const topFandom = fandoms.find((f) => Boolean(f.coverUrl));
  if (topFandom?.coverUrl) {
    pushTask(topFandom.coverUrl, false, 420, topFandom.name);
  }

  return tasks;
}

/**
 * Prepares a single critical image (lightweight thumbnail + browser decode)
 * with an 8-second cap so broken/slow images never stall startup.
 */
export async function prepareCriticalImageTask(task: CriticalImageTask): Promise<void> {
  const work = async () => {
    const decoded = await tryDecodeImageUrl(task.url);
    if (!decoded.ok) {
      throw new Error(decoded.reason || 'Gambar gagal dimuat');
    }
    await preloadCharImage(task.url, task.transparentBg, task.maxDim);
  };

  await withStepTimeout(work(), 'Menyiapkan gambar', STEP_TIMEOUT_MS, task.label || task.url);
}

export interface PreparedTierSummary {
  templateCount: number;
  fandomGroupCount: number;
  totalAssigned: number;
}

/**
 * Performs real Tier List normalization and character-by-fandom indexing
 * so switching to Tier List or Koleksi renders without calculation hitch.
 */
export function prepareTierListData(
  tierLists: TierList[],
  characters: Character[],
  fandoms: Fandom[]
): PreparedTierSummary {
  const resolved = resolveTierTemplates(tierLists);
  const groups = groupCharactersByFandom(characters, fandoms);
  const validIds = new Set(characters.map((c) => c.id));
  let totalAssigned = 0;
  for (const tl of resolved.all) {
    for (const row of tl.rows) {
      for (const cid of row.characterIds) {
        if (validIds.has(cid)) totalAssigned += 1;
      }
    }
  }
  return {
    templateCount: resolved.all.length,
    fandomGroupCount: groups.length,
    totalAssigned,
  };
}

interface BackgroundQueueItem {
  url: string;
  transparentBg: boolean;
  maxDim: number;
  label: string;
}

/**
 * Loads non-critical images gradually in the background using lightweight thumbnails
 * so mobile memory and main-thread frame pacing stay smooth.
 */
export function startBackgroundImageQueue(
  characters: Character[],
  fandoms: Fandom[],
  alreadyPreparedKeys: Set<string>,
  isPaused: () => boolean
): () => void {
  const queue: BackgroundQueueItem[] = [];
  const queuedKeys = new Set<string>(alreadyPreparedKeys);

  const enqueue = (
    url: string | undefined,
    transparentBg: boolean,
    maxDim: number,
    label: string
  ) => {
    if (!url) return;
    const key = `${url}|${transparentBg ? 'cut' : 'raw'}|${maxDim}`;
    if (queuedKeys.has(key)) return;
    queuedKeys.add(key);
    queue.push({ url, transparentBg, maxDim, label });
  };

  for (const fm of fandoms) {
    enqueue(fm.coverUrl, false, 420, fm.name);
  }
  for (const c of characters) {
    const primary = c.fullBodyUrl || c.avatarUrl;
    enqueue(primary, true, 420, c.name);
    if (c.avatarUrl && c.avatarUrl !== primary) {
      enqueue(c.avatarUrl, false, 200, `${c.name} avatar`);
    }
  }
  for (const c of characters) {
    for (const g of c.gallery) {
      enqueue(g.url, false, 420, `${c.name} galeri`);
    }
  }

  let cancelled = false;
  let timerId: number | null = null;
  let idleId: number | null = null;
  let cursor = 0;

  const w = window as unknown as {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  const scheduleNext = (delayMs = 140) => {
    if (cancelled || cursor >= queue.length) return;
    timerId = window.setTimeout(() => {
      timerId = null;
      if (cancelled) return;
      if (typeof w.requestIdleCallback === 'function') {
        idleId = w.requestIdleCallback(runBatch, { timeout: 600 });
      } else {
        void runBatch();
      }
    }, delayMs);
  };

  const runBatch = async () => {
    idleId = null;
    if (cancelled || cursor >= queue.length) return;
    if (isPaused() || document.visibilityState === 'hidden') {
      scheduleNext(450);
      return;
    }

    // Process 2 lightweight thumbnails per idle batch
    const batch = queue.slice(cursor, cursor + 2);
    cursor += batch.length;

    await Promise.all(
      batch.map((item) =>
        withStepTimeout(
          tryDecodeImageUrl(item.url).then((res) => {
            if (!res.ok) {
              throw new Error(res.reason || 'Gambar latar gagal dimuat');
            }
            return preloadCharImage(item.url, item.transparentBg, item.maxDim);
          }),
          'Memuat gambar latar',
          STEP_TIMEOUT_MS,
          item.label
        )
      )
    );

    if (!cancelled && cursor < queue.length) {
      scheduleNext(150);
    }
  };

  scheduleNext(260);

  return () => {
    cancelled = true;
    if (timerId !== null) window.clearTimeout(timerId);
    if (idleId !== null && typeof w.cancelIdleCallback === 'function') {
      w.cancelIdleCallback(idleId);
    }
  };
}
