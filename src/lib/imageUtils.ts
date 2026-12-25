import type { Character, Fandom } from '../types';

export interface TrimmedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  hasAlpha: boolean;
  /** Original pixel bounds before trimming */
  origWidth: number;
  origHeight: number;
}

export interface CropRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * Flood-fill outer white/near-white background pixels starting from canvas borders,
 * preserving interior whites like shirts, eyes, or highlights.
 */
export function floodRemoveWhiteBg(
  imageData: ImageData,
  tolerance = 36
): ImageData {
  const { width, height, data } = imageData;
  const visited = new Uint8Array(width * height);
  const stack: number[] = [];

  const isBg = (idx: number) => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    if (a < 20) return true;
    const min = Math.min(r, g, b);
    const max = Math.max(r, g, b);
    const sat = max - min;
    return min >= 255 - tolerance && sat <= Math.max(18, tolerance * 0.7);
  };

  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const p = y * width + x;
    if (visited[p]) return;
    visited[p] = 1;
    if (isBg(p * 4)) {
      stack.push(p);
    }
  };

  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }

  while (stack.length) {
    const p = stack.pop()!;
    const i = p * 4;
    data[i + 3] = 0;
    const x = p % width;
    const y = (p - x) / width;
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }

  // Soft edge feathering for anti-aliased fringe pixels next to removed background
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      const i = p * 4;
      if (data[i + 3] === 0) continue;
      const touchesZero =
        data[((y - 1) * width + x) * 4 + 3] === 0 ||
        data[((y + 1) * width + x) * 4 + 3] === 0 ||
        data[(y * width + (x - 1)) * 4 + 3] === 0 ||
        data[(y * width + (x + 1)) * 4 + 3] === 0;
      if (touchesZero) {
        const min = Math.min(data[i], data[i + 1], data[i + 2]);
        if (min > 210) {
          data[i + 3] = Math.round(data[i + 3] * 0.25);
        }
      }
    }
  }

  return imageData;
}

export async function removeWhiteBackground(
  src: string,
  tolerance = 36,
  maxDim = 1200
): Promise<string> {
  const img = await loadImage(src);
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  floodRemoveWhiteBg(imgData, tolerance);
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Automatically trims transparent borders around a full-body PNG so characters
 * can be measured precisely against their true head/feet lines.
 * If the image has an opaque white background, optionally strips it first.
 */
const trimCache = new Map<string, TrimmedImageResult>();
const trimPending = new Map<string, Promise<TrimmedImageResult>>();

export async function trimTransparentBounds(
  src: string,
  autoRemoveWhite = true,
  maxDim = 720
): Promise<TrimmedImageResult> {
  const cacheKey = `${src.slice(0, 96)}|${src.length}|${autoRemoveWhite}|${maxDim}`;
  const cached = trimCache.get(cacheKey);
  if (cached) return cached;
  const inflight = trimPending.get(cacheKey);
  if (inflight) return inflight;

  const task = (async () => {
    const img = await loadImage(src);
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const { data } = imgData;

    // Check if corners already have transparency
    const cornerAlpha =
      (data[3] + data[(w - 1) * 4 + 3] + data[(h - 1) * w * 4 + 3] + data[((h - 1) * w + w - 1) * 4 + 3]) / 4;
    let hasAlpha = cornerAlpha < 200;

    if (!hasAlpha && autoRemoveWhite) {
      // Only remove white if corners look near-white
      const isCornerWhite = (x: number, y: number) => {
        const i = (y * w + x) * 4;
        return data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235;
      };
      const whiteCorners = [
        isCornerWhite(0, 0),
        isCornerWhite(w - 1, 0),
        isCornerWhite(0, h - 1),
        isCornerWhite(w - 1, h - 1),
      ].filter(Boolean).length;
      if (whiteCorners >= 3) {
        floodRemoveWhiteBg(imgData, 34);
        ctx.putImageData(imgData, 0, 0);
        hasAlpha = true;
      }
    }

    let top = h,
      bottom = -1,
      left = w,
      right = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const a = data[(y * w + x) * 4 + 3];
        if (a > 24) {
          if (y < top) top = y;
          if (y > bottom) bottom = y;
          if (x < left) left = x;
          if (x > right) right = x;
        }
      }
    }

    if (bottom < top || right < left) {
      const res: TrimmedImageResult = {
        dataUrl: canvas.toDataURL('image/png'),
        width: w,
        height: h,
        hasAlpha,
        origWidth: img.naturalWidth,
        origHeight: img.naturalHeight,
      };
      trimCache.set(cacheKey, res);
      return res;
    }

    const cw = right - left + 1;
    const ch = bottom - top + 1;
    const out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    const octx = out.getContext('2d')!;
    octx.drawImage(canvas, left, top, cw, ch, 0, 0, cw, ch);

    // Use WebP when supported and smaller for transparent cutouts (much faster decode on mobile)
    let outUrl: string;
    try {
      const webp = out.toDataURL('image/webp', 0.88);
      outUrl = webp.startsWith('data:image/webp') ? webp : out.toDataURL('image/png');
    } catch {
      outUrl = out.toDataURL('image/png');
    }

    const res: TrimmedImageResult = {
      dataUrl: outUrl,
      width: cw,
      height: ch,
      hasAlpha,
      origWidth: img.naturalWidth,
      origHeight: img.naturalHeight,
    };
    if (trimCache.size > 60) {
      const firstKey = trimCache.keys().next().value;
      if (firstKey) trimCache.delete(firstKey);
    }
    trimCache.set(cacheKey, res);
    return res;
  })();

  trimPending.set(cacheKey, task);
  try {
    return await task;
  } finally {
    trimPending.delete(cacheKey);
  }
}

const thumbCache = new Map<string, string>();
const thumbPending = new Map<string, Promise<string>>();

/**
 * Generates a lightweight compressed thumbnail data URL (cached in memory)
 * so large user-uploaded images don't lag mobile grids.
 */
export async function getCompressedThumbnail(src: string, maxDim = 420): Promise<string> {
  if (!src || src.length < 350_000) return src; // bundled/small URLs stay instant
  const key = `${src.slice(0, 96)}|${src.length}|${maxDim}`;
  const cached = thumbCache.get(key);
  if (cached) return cached;
  const inflight = thumbPending.get(key);
  if (inflight) return inflight;
  const task = compressImage(src, maxDim, 0.78, false).then((res) => {
    if (thumbCache.size > 80) {
      const firstKey = thumbCache.keys().next().value;
      if (firstKey) thumbCache.delete(firstKey);
    }
    thumbCache.set(key, res);
    return res;
  });
  thumbPending.set(key, task);
  try {
    return await task;
  } finally {
    thumbPending.delete(key);
  }
}

export interface PreparedUploadResult {
  url: string;
  thumb420: string;
  thumb200: string;
  isPng: boolean;
}

/**
 * Process an uploaded image once at upload time:
 * - Downscale oversized files (keeping PNG transparency if PNG)
 * - Generate 420px & 200px thumbnails and seed in-memory thumbCache immediately
 */
export async function prepareUploadedImage(
  file: File,
  maxDim = 1400
): Promise<PreparedUploadResult> {
  const rawUrl = await readFileAsDataUrl(file);
  const isPng = file.type === 'image/png';
  const img = await loadImage(rawUrl);

  const renderResized = (limit: number, preferPng: boolean, q: number): string => {
    const scale = Math.min(1, limit / Math.max(1, img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, w, h);
    if (preferPng) return c.toDataURL('image/png');
    return c.toDataURL('image/jpeg', q);
  };

  const needsDownscale = Math.max(img.naturalWidth, img.naturalHeight) > maxDim || rawUrl.length > 1_200_000;
  const url = needsDownscale ? renderResized(maxDim, isPng, 0.88) : rawUrl;
  const thumb420 = renderResized(420, isPng, 0.8);
  const thumb200 = renderResized(200, isPng, 0.78);

  const baseKey = `${url.slice(0, 96)}|${url.length}`;
  thumbCache.set(`${baseKey}|420`, thumb420);
  thumbCache.set(`${baseKey}|520`, thumb420);
  thumbCache.set(`${baseKey}|200`, thumb200);

  return { url, thumb420, thumb200, isPng };
}

/**
 * Extracts a vivid, harmonious dominant color hex from an image.
 */
export async function extractDominantColor(src: string): Promise<string> {
  try {
    const img = await loadImage(src);
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2],
        a = data[i + 3];
      if (a < 180) continue;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const lum = (r + g + b) / 3;
      if (lum > 235 || lum < 30 || sat < 0.25) continue;
      const key = `${Math.round(r / 32)},${Math.round(g / 32)},${Math.round(b / 32)}`;
      const bkt = buckets.get(key) || { count: 0, r: 0, g: 0, b: 0 };
      bkt.count += 1 + sat * 2;
      bkt.r += r;
      bkt.g += g;
      bkt.b += b;
      buckets.set(key, bkt);
    }

    let best: { count: number; r: number; g: number; b: number } | null = null;
    for (const v of buckets.values()) {
      if (!best || v.count > best.count) best = v;
    }
    if (!best) return '#2563EB';
    const avgR = Math.round(best.r / best.count);
    const avgG = Math.round(best.g / best.count);
    const avgB = Math.round(best.b / best.count);
    const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
    return `#${toHex(avgR)}${toHex(avgG)}${toHex(avgB)}`;
  } catch {
    return '#2563EB';
  }
}

export async function compressImage(
  src: string,
  maxDim = 800,
  quality = 0.82,
  preferPng = false
): Promise<string> {
  if (!src) return src;
  try {
    const img = await loadImage(src);
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, w, h);
    if (preferPng) {
      return canvas.toDataURL('image/png');
    }
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return src;
  }
}

export async function transformImage(
  src: string,
  opts: {
    rotate: number; // degrees 0, 90, 180, 270
    flipX: boolean;
    flipY: boolean;
    crop: CropRect;
    removeBg: boolean;
    tolerance: number;
  }
): Promise<string> {
  const img = await loadImage(src);
  const sx = Math.round(opts.crop.x * img.naturalWidth);
  const sy = Math.round(opts.crop.y * img.naturalHeight);
  const sw = Math.max(1, Math.round(opts.crop.w * img.naturalWidth));
  const sh = Math.max(1, Math.round(opts.crop.h * img.naturalHeight));

  const swap = opts.rotate % 180 !== 0;
  const maxDim = 1200;
  const baseW = swap ? sh : sw;
  const baseH = swap ? sw : sh;
  const scale = Math.min(1, maxDim / Math.max(baseW, baseH));
  const dw = Math.max(1, Math.round(baseW * scale));
  const dh = Math.max(1, Math.round(baseH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.translate(dw / 2, dh / 2);
  ctx.rotate((opts.rotate * Math.PI) / 180);
  ctx.scale(opts.flipX ? -1 : 1, opts.flipY ? -1 : 1);
  const drawW = swap ? dh : dw;
  const drawH = swap ? dw : dh;
  ctx.drawImage(img, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if (opts.removeBg) {
    const imgData = ctx.getImageData(0, 0, dw, dh);
    floodRemoveWhiteBg(imgData, opts.tolerance);
    ctx.putImageData(imgData, 0, 0);
    return canvas.toDataURL('image/png');
  }
  return src.startsWith('data:image/png') ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.92);
}

export async function generateCharacterCardPng(
  character: Character,
  fandom?: Fandom
): Promise<string> {
  const W = 760;
  const H = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const accent = character.themeColor || '#2563EB';
  // Card background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(1, hexWithAlpha(accent, 0.14));
  ctx.fillStyle = grad;
  roundRect(ctx, 0, 0, W, H, 40);
  ctx.fill();

  // Accent header band
  const hdrGrad = ctx.createLinearGradient(0, 0, W, 240);
  hdrGrad.addColorStop(0, accent);
  hdrGrad.addColorStop(1, shadeHex(accent, -25));
  ctx.fillStyle = hdrGrad;
  ctx.beginPath();
  roundRect(ctx, 28, 28, W - 56, 610, 32);
  ctx.fill();

  // Subtle decorative circles
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.arc(W - 110, 140, 160, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(140, 560, 120, 0, Math.PI * 2);
  ctx.fill();

  // Top label
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(fandom?.name || 'Karakter Orisinal', 60, 78);

  // Stars top-right
  const stars = '★'.repeat(Math.max(1, Math.min(5, character.rating))) + '☆'.repeat(Math.max(0, 5 - character.rating));
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FDE047';
  ctx.font = '700 26px sans-serif';
  ctx.fillText(stars, W - 60, 78);
  ctx.textAlign = 'left';

  // Character artwork
  const artSrc = character.fullBodyUrl || character.avatarUrl;
  if (artSrc) {
    try {
      const trimmed = await trimTransparentBounds(artSrc, true);
      const img = await loadImage(trimmed.dataUrl);
      const boxW = W - 140;
      const boxH = 510;
      const scale = Math.min(boxW / img.width, boxH / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (W - dw) / 2, 108 + (boxH - dh), dw, dh);
    } catch {
      // ignore if image fails
    }
  }

  // Name & nickname
  ctx.fillStyle = '#171923';
  ctx.font = '800 50px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(character.name, 48, 708);

  if (character.nickname) {
    ctx.fillStyle = accent;
    ctx.font = '600 24px "DM Sans", sans-serif';
    ctx.fillText(`“${character.nickname}”`, 48, 746);
  }

  // Meta row
  ctx.fillStyle = '#4B5563';
  ctx.font = '500 20px "DM Sans", sans-serif';
  const metaParts = [
    character.heightCm ? `${character.heightCm} cm` : null,
    character.age ? `${character.age}` : null,
    character.occupation || null,
    character.race || null,
  ].filter(Boolean);
  ctx.fillText(metaParts.join('  ·  '), 48, 790);

  // Divider
  ctx.strokeStyle = 'rgba(23,25,35,0.1)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, 816);
  ctx.lineTo(W - 48, 816);
  ctx.stroke();

  // Stats mini bars
  const stats = character.stats.slice(0, 6);
  const colW = (W - 120) / 2;
  stats.forEach((s, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 48 + col * (colW + 24);
    const y = 852 + row * 48;
    ctx.fillStyle = '#374151';
    ctx.font = '600 18px "DM Sans", sans-serif';
    ctx.fillText(s.label, x, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#111827';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText(String(s.value), x + colW, y);
    ctx.textAlign = 'left';

    ctx.fillStyle = 'rgba(23,25,35,0.08)';
    roundRect(ctx, x, y + 10, colW, 10, 5);
    ctx.fill();
    ctx.fillStyle = accent;
    roundRect(ctx, x, y + 10, Math.max(8, (colW * s.value) / 100), 10, 5);
    ctx.fill();
  });

  // Footer quote
  if (character.quote) {
    ctx.fillStyle = '#6B7280';
    ctx.font = 'italic 19px "DM Sans", sans-serif';
    const q = character.quote.length > 72 ? character.quote.slice(0, 72) + '…' : character.quote;
    ctx.fillText(`"${q}"`, 48, 1020);
  }

  ctx.strokeStyle = hexWithAlpha(accent, 0.35);
  ctx.lineWidth = 6;
  roundRect(ctx, 10, 10, W - 20, H - 20, 34);
  ctx.stroke();

  return canvas.toDataURL('image/png');
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 37;
  const g = parseInt(clean.slice(2, 4), 16) || 99;
  const b = parseInt(clean.slice(4, 6), 16) || 235;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function shadeHex(hex: string, percent: number): string {
  const clean = hex.replace('#', '');
  let r = parseInt(clean.slice(0, 2), 16) || 37;
  let g = parseInt(clean.slice(2, 4), 16) || 99;
  let b = parseInt(clean.slice(4, 6), 16) || 235;
  r = Math.min(255, Math.max(0, Math.round(r + (r * percent) / 100)));
  g = Math.min(255, Math.max(0, Math.round(g + (g * percent) / 100)));
  b = Math.min(255, Math.max(0, Math.round(b + (b * percent) / 100)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function cmToFeetInches(cm: number): string {
  const totalIn = cm / 2.54;
  const ft = Math.floor(totalIn / 12);
  const inch = Math.round(totalIn % 12);
  if (inch === 12) return `${ft + 1}'0"`;
  return `${ft}'${inch}"`;
}

export function downloadDataUrl(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
