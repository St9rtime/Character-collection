import React, { useEffect, useState } from 'react';
import { UserRound } from 'lucide-react';
import { getCompressedThumbnail, hexWithAlpha, trimTransparentBounds } from '../lib/imageUtils';

interface CharImageProps {
  src?: string;
  alt: string;
  accent?: string;
  className?: string;
  imgClassName?: string;
  silhouette?: boolean;
  fit?: 'cover' | 'contain';
  position?: string;
  /** Strip solid white studio background in-memory without altering original file */
  transparentBg?: boolean;
  /** Use native lazy decoding and lighter thumbnail sizing for grids/lists */
  lazy?: boolean;
  /** Optional custom max dimension for cutout/thumbnail processing */
  maxDim?: number;
  /** Use high-contrast white/dark silhouette when sitting directly on solid accent background */
  fallbackOnAccent?: boolean;
}

const cutoutMemo = new Map<string, string>();
const loadedUrls = new Set<string>();
const failedUrls = new Set<string>();
const pendingDecode = new Map<string, Promise<string>>();

export interface ImageDecodeResult {
  ok: boolean;
  url: string;
  reason?: string;
}

/** Decode an image URL and return explicit success/failure status without throwing */
export function tryDecodeImageUrl(url: string): Promise<ImageDecodeResult> {
  if (!url) return Promise.resolve({ ok: false, url: '', reason: 'URL gambar kosong' });
  if (loadedUrls.has(url)) return Promise.resolve({ ok: true, url });
  if (failedUrls.has(url)) return Promise.resolve({ ok: false, url, reason: 'Gambar gagal dimuat' });

  return new Promise<ImageDecodeResult>((resolve) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    let finished = false;
    const succeed = () => {
      if (finished) return;
      finished = true;
      loadedUrls.add(url);
      resolve({ ok: true, url });
    };
    const fail = (reason = 'Gambar gagal dimuat') => {
      if (finished) return;
      finished = true;
      failedUrls.add(url);
      resolve({ ok: false, url, reason });
    };

    img.onload = () => {
      if (img.naturalWidth === 0) {
        fail('Dimensi gambar tidak valid');
        return;
      }
      if (typeof img.decode === 'function') {
        img.decode().then(succeed).catch(() => {
          if (img.complete && img.naturalWidth > 0) succeed();
          else fail('Gagal mendekode gambar');
        });
      } else {
        succeed();
      }
    };
    img.onerror = () => fail('Gagal mengunduh gambar');
    img.src = url;
  });
}

/** Decode an image URL into the browser cache so it renders immediately on frame 1 */
export function decodeImageUrl(url: string): Promise<string> {
  if (!url) return Promise.resolve('');
  if (loadedUrls.has(url)) return Promise.resolve(url);
  if (failedUrls.has(url)) return Promise.resolve(url);
  const existing = pendingDecode.get(url);
  if (existing) return existing;
  const p = tryDecodeImageUrl(url).then((res) => {
    pendingDecode.delete(url);
    return res.url;
  });
  pendingDecode.set(url, p);
  return p;
}

export function isImageDecoded(url?: string | null): boolean {
  return Boolean(url && loadedUrls.has(url));
}

function setCutoutMemo(key: string, val: string) {
  if (cutoutMemo.size >= 180 && !cutoutMemo.has(key)) {
    const first = cutoutMemo.keys().next().value;
    if (first) cutoutMemo.delete(first);
  }
  cutoutMemo.set(key, val);
}

/** Seed memory caches immediately when an image is uploaded so grids & details show frame 1 */
export function primeCharImageCache(
  origSrc: string,
  thumb420?: string,
  thumb200?: string
): Promise<void> {
  if (!origSrc) return Promise.resolve();
  if (thumb420) {
    setCutoutMemo(`${origSrc}|raw|420`, thumb420);
    setCutoutMemo(`${origSrc}|raw|520`, thumb420);
    void decodeImageUrl(thumb420);
  }
  if (thumb200) {
    setCutoutMemo(`${origSrc}|raw|200`, thumb200);
    void decodeImageUrl(thumb200);
  }
  setCutoutMemo(`${origSrc}|raw|820`, origSrc);
  return decodeImageUrl(origSrc).then(() => undefined);
}

/** Preload & pre-process a character image (and transparent cutout) into memory */
export function preloadCharImage(
  src?: string,
  transparentBg = false,
  targetDim = 820
): Promise<void> {
  if (!src) return Promise.resolve();
  const memoKey = `${src}|${transparentBg ? 'cut' : 'raw'}|${targetDim}`;
  const cached = cutoutMemo.get(memoKey);
  if (cached) {
    return decodeImageUrl(cached).then(() => undefined);
  }
  if (!transparentBg && src.length < 350_000) {
    setCutoutMemo(memoKey, src);
    return decodeImageUrl(src).then(() => undefined);
  }
  const job = transparentBg
    ? trimTransparentBounds(src, true, targetDim).then((r) => r.dataUrl)
    : getCompressedThumbnail(src, targetDim);
  return job
    .then((url) => {
      setCutoutMemo(memoKey, url);
      return decodeImageUrl(url);
    })
    .then(() => undefined)
    .catch(() => {
      setCutoutMemo(memoKey, src);
    });
}

function findCachedVariant(src: string, transparentBg: boolean, targetDim: number): string | undefined {
  const exact = cutoutMemo.get(`${src}|${transparentBg ? 'cut' : 'raw'}|${targetDim}`);
  if (exact) return exact;
  if (transparentBg) {
    for (const dim of [820, 520, 420]) {
      const alt = cutoutMemo.get(`${src}|cut|${dim}`);
      if (alt) return alt;
    }
  } else {
    for (const dim of [targetDim, 520, 420, 820, 200]) {
      const alt = cutoutMemo.get(`${src}|raw|${dim}`);
      if (alt) return alt;
    }
  }
  return undefined;
}

const CharImageInner: React.FC<CharImageProps> = ({
  src,
  alt,
  accent = '#2563EB',
  className = '',
  imgClassName = '',
  silhouette = false,
  fit = 'cover',
  position = 'object-top',
  transparentBg = false,
  lazy = false,
  maxDim,
  fallbackOnAccent = false,
}) => {
  const targetDim = maxDim ?? (lazy ? 520 : 820);
  const memoKey = src ? `${src}|${transparentBg ? 'cut' : 'raw'}|${targetDim}` : '';

  const [failed, setFailed] = useState(false);
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() => {
    if (!src) return null;
    const cached = findCachedVariant(src, transparentBg, targetDim);
    if (cached) return cached;
    if (!transparentBg && src.length < 350_000) return src;
    return null;
  });
  const [loaded, setLoaded] = useState(() => {
    const initial =
      (src && findCachedVariant(src, transparentBg, targetDim)) ||
      (src && !transparentBg && src.length < 350_000 ? src : null);
    return Boolean(initial && loadedUrls.has(initial));
  });

  useEffect(() => {
    setFailed(false);
    if (!src) {
      setResolvedSrc(null);
      setLoaded(false);
      return;
    }
    const cached = findCachedVariant(src, transparentBg, targetDim);
    if (cached) {
      setResolvedSrc(cached);
      if (loadedUrls.has(cached)) {
        setLoaded(true);
        return;
      }
      let alive = true;
      decodeImageUrl(cached).then(() => {
        if (alive) setLoaded(true);
      });
      return () => {
        alive = false;
      };
    }
    if (!transparentBg && src.length < 350_000) {
      setResolvedSrc(src);
      if (loadedUrls.has(src)) {
        setLoaded(true);
        return;
      }
      let alive = true;
      decodeImageUrl(src).then(() => {
        if (alive) setLoaded(true);
      });
      return () => {
        alive = false;
      };
    }
    let alive = true;
    const job = transparentBg
      ? trimTransparentBounds(src, true, targetDim).then((res) => res.dataUrl)
      : getCompressedThumbnail(src, targetDim);
    job
      .then(async (url) => {
        setCutoutMemo(memoKey, url);
        await decodeImageUrl(url);
        if (alive) {
          setResolvedSrc(url);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (alive) {
          setResolvedSrc(src);
          setLoaded(true);
        }
      });
    return () => {
      alive = false;
    };
  }, [src, transparentBg, targetDim, memoKey]);

  if (!src || failed) {
    if (fallbackOnAccent && !silhouette) {
      const cleanHex = accent.replace('#', '');
      const fullHex = cleanHex.length === 3 ? cleanHex.split('').map((c) => c + c).join('') : cleanHex;
      const num = parseInt(fullHex, 16);
      const r = Number.isNaN(num) ? 0 : (num >> 16) & 255;
      const g = Number.isNaN(num) ? 71 : (num >> 8) & 255;
      const b = Number.isNaN(num) ? 255 : num & 255;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const fg = lum > 0.66 ? '#111318' : '#FFFFFF';
      const fgMuted = lum > 0.66 ? 'rgba(17,19,24,0.12)' : 'rgba(255,255,255,0.18)';

      return (
        <div
          className={`flex flex-col items-center justify-center gap-2.5 select-none p-4 ${className}`}
          role="img"
          aria-label={alt}
        >
          <div
            className="w-24 h-24 rounded-full flex items-center justify-center border"
            style={{ backgroundColor: fgMuted, borderColor: lum > 0.66 ? 'rgba(17,19,24,0.22)' : 'rgba(255,255,255,0.38)' }}
          >
            <UserRound style={{ color: fg, opacity: 0.9 }} size={52} strokeWidth={1.6} />
          </div>
          <span
            className="max-w-full px-3 py-1 rounded-full text-center text-xs font-bold line-clamp-1"
            style={{
              color: fg,
              backgroundColor: fgMuted,
            }}
          >
            {alt}
          </span>
        </div>
      );
    }

    return (
      <div
        className={`flex flex-col items-center justify-center select-none ${className}`}
        style={{
          background: silhouette
            ? '#1E293B'
            : `linear-gradient(145deg, ${hexWithAlpha(accent, 0.14)}, ${hexWithAlpha(accent, 0.28)})`,
        }}
        role="img"
        aria-label={alt}
      >
        <UserRound
          className={silhouette ? 'text-slate-600' : ''}
          style={!silhouette ? { color: accent } : undefined}
          size={40}
          strokeWidth={1.6}
        />
        {!silhouette && (
          <span
            className="mt-2 px-2 text-center text-xs font-medium line-clamp-2"
            style={{ color: accent }}
          >
            {alt}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden ${className}`}>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 skeleton-shimmer pointer-events-none"
        />
      )}
      {resolvedSrc && (
        <img
          src={resolvedSrc}
          alt={alt}
          loading={lazy && !loaded && !resolvedSrc.startsWith('data:') ? 'lazy' : 'eager'}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => {
            loadedUrls.add(resolvedSrc);
            setLoaded(true);
          }}
          onError={() => setFailed(true)}
          className={`w-full h-full opacity-100 ${
            fit === 'contain' ? 'object-contain' : 'object-cover'
          } ${position} ${silhouette ? 'brightness-0 contrast-200 dark:invert' : ''} ${imgClassName}`}
        />
      )}
    </div>
  );
};

export const CharImage = React.memo(CharImageInner);
