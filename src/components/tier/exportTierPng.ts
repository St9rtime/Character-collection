import { downloadBlob } from '../../lib/imageUtils';
import type { Character, TierList } from '../../types';

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 1600);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const clean = text.trim() || 'Tier';
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      // Single very long word -> split gracefully
      let chunk = '';
      for (const ch of word) {
        if (ctx.measureText(chunk + ch).width <= maxWidth) {
          chunk += ch;
        } else {
          if (chunk) lines.push(chunk);
          chunk = ch;
        }
      }
      current = chunk;
    } else {
      lines.push(current);
      current = word;
    }
    if (lines.length >= maxLines) break;
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

/**
 * Generates a CLEAN PNG export of the tier list following custom row names, colors,
 * and hidden character filter (no water effects, cracks, ducks, or overlays).
 */
export async function exportCleanTierPng(
  tierList: TierList,
  characters: Character[],
  hiddenIds?: Set<string>
): Promise<boolean> {
  const visibleRows = tierList.rows.map((r) => ({
    ...r,
    characterIds: hiddenIds ? r.characterIds.filter((id) => !hiddenIds.has(id)) : r.characterIds,
  }));

  const maxLabelLen = Math.max(1, ...visibleRows.map((r) => r.label.trim().length));
  const labelW = maxLabelLen > 8 ? 148 : maxLabelLen > 3 ? 124 : 98;
  const maxCols = Math.max(6, ...visibleRows.map((r) => r.characterIds.length));
  const cardW = 104;
  const cardH = 112;
  const cardGap = 12;
  const rowPadX = 16;
  const rowH = 132;
  const rowGap = 10;
  const headerH = 78;
  const padOuter = 24;

  const contentW = labelW + rowPadX * 2 + maxCols * cardW + (maxCols - 1) * cardGap;
  const W = Math.max(920, contentW + padOuter * 2);
  const H =
    padOuter +
    headerH +
    visibleRows.length * rowH +
    Math.max(0, visibleRows.length - 1) * rowGap +
    padOuter;

  const canvas = document.createElement('canvas');
  canvas.width = W * 2;
  canvas.height = H * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.scale(2, 2);

  // Clean crisp background
  ctx.fillStyle = '#0F1320';
  ctx.fillRect(0, 0, W, H);

  // Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 30px "Bricolage Grotesque", "Manrope", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(tierList.name || 'Tier List', padOuter, padOuter + 28);

  const totalPlaced = visibleRows.reduce((sum, r) => sum + r.characterIds.length, 0);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
  ctx.font = '600 14px "Manrope", system-ui, sans-serif';
  ctx.fillText(`${totalPlaced} karakter`, padOuter, padOuter + 56);

  // Preload all needed portraits in parallel
  const neededIds = new Set<string>();
  visibleRows.forEach((r) => r.characterIds.forEach((id) => neededIds.add(id)));
  const charMap = new Map(characters.map((c) => [c.id, c]));
  const imageMap = new Map<string, HTMLImageElement | null>();

  await Promise.all(
    Array.from(neededIds).map(async (cid) => {
      const ch = charMap.get(cid);
      const src = ch?.avatarUrl || ch?.fullBodyUrl || '';
      imageMap.set(cid, await loadImageSafe(src));
    })
  );

  // Draw clean rows
  visibleRows.forEach((row, rIdx) => {
    const ry = padOuter + headerH + rIdx * (rowH + rowGap);

    // Row container
    drawRoundedRect(ctx, padOuter, ry, W - padOuter * 2, rowH, 16);
    ctx.fillStyle = '#181E2E';
    ctx.fill();

    // Row label badge using custom row color
    drawRoundedRect(ctx, padOuter, ry, labelW, rowH, 16);
    ctx.fillStyle = row.color || '#64748B';
    ctx.fill();
    ctx.fillRect(padOuter + labelW - 16, ry, 16, rowH);

    // Adaptive multi-line wrapped row label (never clipped!)
    const rawLabel = row.label.trim() || 'Tier';
    const fontSize =
      rawLabel.length <= 2 ? 38 : rawLabel.length <= 4 ? 28 : rawLabel.length <= 10 ? 19 : 16;
    const lineHeight = fontSize * 1.2;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${fontSize}px "Bricolage Grotesque", "Manrope", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const lines = wrapTextLines(ctx, rawLabel, labelW - 18, 4);
    const totalTextH = lines.length * lineHeight;
    const startY = ry + rowH / 2 - totalTextH / 2 + lineHeight / 2;
    lines.forEach((line, li) => {
      ctx.fillText(line, padOuter + labelW / 2, startY + li * lineHeight);
    });

    // Cards
    row.characterIds.forEach((cid, ci) => {
      const ch = charMap.get(cid);
      if (!ch) return;
      const cx = padOuter + labelW + rowPadX + ci * (cardW + cardGap);
      const cy = ry + (rowH - cardH) / 2;

      ctx.save();
      drawRoundedRect(ctx, cx, cy, cardW, cardH, 12);
      ctx.clip();

      const img = imageMap.get(cid);
      if (img && img.naturalWidth > 0) {
        const iw = img.naturalWidth;
        const ih = img.naturalHeight;
        const scale = Math.max(cardW / iw, cardH / ih);
        const sw = cardW / scale;
        const sh = cardH / scale;
        const sx = (iw - sw) / 2;
        const sy = Math.max(0, (ih - sh) * 0.16);
        ctx.drawImage(img, sx, sy, sw, sh, cx, cy, cardW, cardH);
      } else {
        ctx.fillStyle = ch.themeColor || row.color;
        ctx.fillRect(cx, cy, cardW, cardH);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 28px "Bricolage Grotesque", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ch.name.slice(0, 2).toUpperCase(), cx + cardW / 2, cy + cardH / 2 - 8);
      }

      // Clean bottom name scrim
      ctx.fillStyle = 'rgba(15, 19, 32, 0.84)';
      ctx.fillRect(cx, cy + cardH - 26, cardW, 26);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 12px "Manrope", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const firstName = ch.name.split(' ')[0];
      const clipped = firstName.length > 11 ? `${firstName.slice(0, 10)}…` : firstName;
      ctx.fillText(clipped, cx + cardW / 2, cy + cardH - 13);

      ctx.restore();
    });
  });

  const slug = (tierList.name || 'tier-list')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) {
        downloadBlob(blob, `${slug || 'tier-list'}.png`);
        resolve(true);
      } else {
        resolve(false);
      }
    }, 'image/png');
  });
}
