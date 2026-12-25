import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import type {
  Character,
  CharacterFolder,
  CharacterTemplate,
  ExportPayload,
  Fandom,
  RelationshipLink,
} from '../types';
import { compressImage, downloadBlob, generateCharacterCardPng } from './imageUtils';

export type ExportFormat = 'gztxt' | 'txt' | 'json' | 'csv' | 'zip' | 'pdf' | 'png';

export async function gzipStringToBase64(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(text);
  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('gzip');
    const stream = new Blob([bytes]).stream().pipeThrough(cs);
    const buffer = await new Response(stream).arrayBuffer();
    return uint8ToBase64(new Uint8Array(buffer));
  }
  // Fallback if browser lacks CompressionStream: plain UTF-8 base64 marker
  return 'RAW:' + uint8ToBase64(bytes);
}

export async function gunzipBase64ToString(b64: string): Promise<string> {
  const clean = b64.trim();
  if (clean.startsWith('KKGZ1:')) {
    const inner = clean.slice(6).trim();
    return gunzipBase64ToString(inner);
  }
  if (clean.startsWith('RAW:')) {
    const bytes = base64ToUint8(clean.slice(4));
    return new TextDecoder().decode(bytes);
  }
  const bytes = base64ToUint8(clean);
  if (typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([bytes.buffer as ArrayBuffer]).stream().pipeThrough(ds);
    return await new Response(stream).text();
  }
  return new TextDecoder().decode(bytes);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64.replace(/\s+/g, ''));
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function buildExportPayload(opts: {
  characters: Character[];
  fandoms: Fandom[];
  relationships: RelationshipLink[];
  folders: CharacterFolder[];
  templates: CharacterTemplate[];
  includeImages: boolean;
  imageMaxDim: number;
  imageQuality: number;
  scope: string;
}): Promise<ExportPayload> {
  const charIds = new Set(opts.characters.map((c) => c.id));
  const fandomIds = new Set(opts.characters.map((c) => c.fandomId));

  const processedChars: Character[] = [];
  for (const c of opts.characters) {
    if (!opts.includeImages) {
      processedChars.push({
        ...c,
        avatarUrl: '',
        fullBodyUrl: '',
        gallery: [],
        versions: c.versions.map((v) => ({ ...v, avatarUrl: '', fullBodyUrl: '' })),
      });
    } else {
      const [avatarUrl, fullBodyUrl] = await Promise.all([
        c.avatarUrl ? compressImage(c.avatarUrl, opts.imageMaxDim, opts.imageQuality, c.fullBodyTransparent) : '',
        c.fullBodyUrl ? compressImage(c.fullBodyUrl, opts.imageMaxDim, opts.imageQuality, true) : '',
      ]);
      const gallery = [];
      for (const g of c.gallery.slice(0, 12)) {
        gallery.push({
          ...g,
          url: await compressImage(g.url, opts.imageMaxDim, opts.imageQuality, false),
        });
      }
      processedChars.push({ ...c, avatarUrl, fullBodyUrl, gallery });
    }
  }

  const processedFandoms: Fandom[] = [];
  for (const f of opts.fandoms.filter((fm) => fandomIds.has(fm.id) || opts.scope === 'Semua Koleksi')) {
    processedFandoms.push({
      ...f,
      coverUrl:
        opts.includeImages && f.coverUrl
          ? await compressImage(f.coverUrl, opts.imageMaxDim, opts.imageQuality, false)
          : '',
    });
  }

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    appName: 'Koleksi Karakter',
    scope: opts.scope,
    includeImages: opts.includeImages,
    fandoms: processedFandoms,
    characters: processedChars,
    relationships: opts.relationships.filter((r) => charIds.has(r.sourceId) && charIds.has(r.targetId)),
    folders: opts.folders,
    templates: opts.templates,
  };
}

export function estimateExportBytes(
  characters: Character[],
  includeImages: boolean,
  imageQuality: number,
  format: ExportFormat
): number {
  const textBytes = JSON.stringify(
    characters.map((c) => ({
      ...c,
      avatarUrl: '',
      fullBodyUrl: '',
      gallery: [],
    }))
  ).length;
  let imgBytes = 0;
  if (includeImages) {
    for (const c of characters) {
      imgBytes += (c.avatarUrl?.length || 0) * 0.75;
      imgBytes += (c.fullBodyUrl?.length || 0) * 0.75;
      for (const g of c.gallery) imgBytes += (g.url?.length || 0) * 0.75;
    }
    imgBytes *= Math.max(0.25, imageQuality * 0.9);
  }
  const base = textBytes + imgBytes;
  if (format === 'gztxt') return Math.round(base * 0.55);
  if (format === 'txt' || format === 'csv') return Math.round(textBytes * 0.65);
  if (format === 'zip') return Math.round(base * 0.78);
  if (format === 'pdf') return Math.round(base * 0.85 + characters.length * 14000);
  if (format === 'png') return Math.round(320000 * Math.max(1, characters.length));
  return Math.round(base);
}

export function formatPlainText(characters: Character[], fandomMap: Map<string, Fandom>): string {
  const lines: string[] = [
    '=== KOLEKSI KARAKTER ===',
    `Diekspor pada: ${new Date().toLocaleString('id-ID')}`,
    `Total karakter: ${characters.length}`,
    '',
  ];
  characters.forEach((c, idx) => {
    const fandomName = fandomMap.get(c.fandomId)?.name || 'Karakter Orisinal';
    lines.push(`----------------------------------------`);
    lines.push(`${idx + 1}. ${c.name}${c.nickname ? ` ("${c.nickname}")` : ''}`);
    lines.push(`Universe   : ${fandomName}${c.subCategory ? ` · ${c.subCategory}` : ''}`);
    lines.push(`Rating     : ${'★'.repeat(c.rating)}${'☆'.repeat(5 - c.rating)} (${c.rating}/5)`);
    if (c.origin || c.source) lines.push(`Asal/Sumber: ${[c.origin, c.source].filter(Boolean).join(' · ')}`);
    if (c.heightCm) lines.push(`Tinggi     : ${c.heightCm} cm`);
    if (c.weight) lines.push(`Berat      : ${c.weight}`);
    if (c.gender || c.age || c.birthday)
      lines.push(`Profil     : ${[c.gender, c.age, c.birthday].filter(Boolean).join(' · ')}`);
    if (c.race || c.occupation)
      lines.push(`Peran      : ${[c.race, c.occupation].filter(Boolean).join(' · ')}`);
    if (c.personality) lines.push(`Sifat      : ${c.personality}`);
    if (c.likes) lines.push(`Suka       : ${c.likes}`);
    if (c.dislikes) lines.push(`Tidak Suka : ${c.dislikes}`);
    if (c.abilities) lines.push(`Kemampuan  : ${c.abilities}`);
    if (c.weaknesses) lines.push(`Kelemahan  : ${c.weaknesses}`);
    if (c.tags.length) lines.push(`Tag        : ${c.tags.join(', ')}`);
    if (c.quote) lines.push(`Kutipan    : "${c.quote}"`);
    if (c.stats.length) lines.push(`Statistik  : ${c.stats.map((s) => `${s.label} ${s.value}`).join(', ')}`);
    if (c.story) lines.push(`Cerita     : ${c.story}`);
    if (c.discoveredAt) lines.push(`Ditemukan  : ${c.discoveredAt}`);
    lines.push('');
  });
  return lines.join('\n');
}

function csvEscape(v: unknown): string {
  const s = String(v ?? '').replace(/\r?\n/g, ' ');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function formatCSV(characters: Character[], fandomMap: Map<string, Fandom>): string {
  const headers = [
    'ID',
    'Nama',
    'Julukan',
    'Universe',
    'Sub-Kategori',
    'Asal',
    'Sumber',
    'Gender',
    'Umur',
    'Ulang Tahun',
    'Tinggi (cm)',
    'Berat',
    'Ras',
    'Pekerjaan',
    'Rating',
    'Favorit',
    'Tag',
    'Kutipan',
    'Tanggal Ditemukan',
  ];
  const rows = [headers.join(',')];
  for (const c of characters) {
    rows.push(
      [
        c.id,
        c.name,
        c.nickname,
        fandomMap.get(c.fandomId)?.name || 'Karakter Orisinal',
        c.subCategory,
        c.origin,
        c.source,
        c.gender,
        c.age,
        c.birthday,
        c.heightCm ?? '',
        c.weight,
        c.race,
        c.occupation,
        c.rating,
        c.isFavorite ? 'Ya' : 'Tidak',
        c.tags.join('; '),
        c.quote,
        c.discoveredAt,
      ]
        .map(csvEscape)
        .join(',')
    );
  }
  return rows.join('\n');
}

export async function exportCompressedTxt(payload: ExportPayload): Promise<string> {
  const json = JSON.stringify(payload);
  const b64 = await gzipStringToBase64(json);
  return `KKGZ1:${b64}`;
}

export async function exportToZip(payload: ExportPayload, filename: string): Promise<void> {
  const zip = new JSZip();
  const safeName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'item';

  const manifestChars = payload.characters.map((c) => {
    const folder = zip.folder(`foto/${safeName(c.name)}-${c.id.slice(-4)}`)!;
    if (c.avatarUrl?.startsWith('data:')) {
      const b64 = c.avatarUrl.split(',')[1];
      folder.file('wajah.jpg', b64, { base64: true });
    }
    if (c.fullBodyUrl?.startsWith('data:')) {
      const b64 = c.fullBodyUrl.split(',')[1];
      folder.file('fullbody.png', b64, { base64: true });
    }
    c.gallery.forEach((g, idx) => {
      if (g.url?.startsWith('data:')) {
        folder.file(`galeri-${idx + 1}.jpg`, g.url.split(',')[1], { base64: true });
      }
    });
    return c;
  });

  zip.file('data.json', JSON.stringify({ ...payload, characters: manifestChars }, null, 2));
  const fandomMap = new Map(payload.fandoms.map((f) => [f.id, f]));
  zip.file('ringkasan.txt', formatPlainText(payload.characters, fandomMap));

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  downloadBlob(blob, filename);
}

export async function exportToPdf(
  characters: Character[],
  fandomMap: Map<string, Fandom>,
  filename: string
): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  characters.forEach((c, idx) => {
    if (idx > 0) doc.addPage();
    const fandomName = fandomMap.get(c.fandomId)?.name || 'Karakter Orisinal';

    doc.setFillColor(247, 246, 242);
    doc.rect(0, 0, 210, 297, 'F');

    // Top accent bar
    const hex = (c.themeColor || '#2563EB').replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16) || 37;
    const g = parseInt(hex.slice(2, 4), 16) || 99;
    const b = parseInt(hex.slice(4, 6), 16) || 235;
    doc.setFillColor(r, g, b);
    doc.rect(0, 0, 210, 32, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.text(`${fandomName}${c.subCategory ? ' · ' + c.subCategory : ''}`, 16, 13);
    doc.setFontSize(22);
    doc.text(c.name, 16, 25);

    doc.setTextColor(23, 25, 35);
    let y = 46;
    if (c.nickname) {
      doc.setFontSize(12);
      doc.setTextColor(r, g, b);
      doc.text(`"${c.nickname}"`, 16, y);
      y += 9;
    }

    doc.setTextColor(55, 65, 81);
    doc.setFontSize(10);
    const infoLines: [string, string][] = [
      ['Tinggi', c.heightCm ? `${c.heightCm} cm` : '-'],
      ['Berat', c.weight || '-'],
      ['Gender / Umur', [c.gender, c.age].filter(Boolean).join(' · ') || '-'],
      ['Ulang Tahun', c.birthday || '-'],
      ['Ras / Pekerjaan', [c.race, c.occupation].filter(Boolean).join(' · ') || '-'],
      ['Asal / Sumber', [c.origin, c.source].filter(Boolean).join(' · ') || '-'],
      ['Rating', `${c.rating}/5`],
      ['Ditemukan', c.discoveredAt || '-'],
      ['Tag', c.tags.join(', ') || '-'],
    ];
    for (const [k, v] of infoLines) {
      doc.setFont('helvetica', 'bold');
      doc.text(`${k}:`, 16, y);
      doc.setFont('helvetica', 'normal');
      doc.text(v, 54, y);
      y += 7;
    }

    if (c.quote) {
      y += 4;
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(75, 85, 99);
      const qLines = doc.splitTextToSize(`"${c.quote}"`, 178);
      doc.text(qLines, 16, y);
      y += qLines.length * 6 + 4;
    }

    if (c.stats.length) {
      y += 4;
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(23, 25, 35);
      doc.setFontSize(12);
      doc.text('Statistik', 16, y);
      y += 7;
      for (const s of c.stats) {
        doc.setFontSize(9.5);
        doc.setFont('helvetica', 'normal');
        doc.text(`${s.label}`, 16, y);
        doc.setFillColor(229, 231, 235);
        doc.rect(56, y - 3.5, 110, 4, 'F');
        doc.setFillColor(r, g, b);
        doc.rect(56, y - 3.5, (110 * Math.min(100, Math.max(0, s.value))) / 100, 4, 'F');
        doc.text(String(s.value), 172, y);
        y += 7;
      }
    }

    if (c.story) {
      y += 6;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('Cerita', 16, y);
      y += 7;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      const storyLines = doc.splitTextToSize(c.story, 178);
      doc.text(storyLines.slice(0, 14), 16, y);
    }

    doc.setFontSize(8.5);
    doc.setTextColor(156, 163, 175);
    doc.text('Koleksi Karakter — Laporan Koleksi', 16, 286);
  });

  doc.save(filename);
}

export async function exportCharacterCardDownload(character: Character, fandom?: Fandom) {
  const url = await generateCharacterCardPng(character, fandom);
  const res = await fetch(url);
  const blob = await res.blob();
  const safe = character.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadBlob(blob, `kartu-${safe}.png`);
}

export async function parseImportInput(rawText: string): Promise<ExportPayload> {
  const trimmed = rawText.trim();
  if (!trimmed) throw new Error('Data impor kosong.');

  let jsonStr = trimmed;
  if (trimmed.startsWith('KKGZ1:') || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    jsonStr = await gunzipBase64ToString(trimmed);
  }
  const parsed = JSON.parse(jsonStr);
  if (!parsed || !Array.isArray(parsed.characters)) {
    throw new Error('Format file tidak dikenali sebagai data Koleksi Karakter.');
  }
  return {
    version: parsed.version || 1,
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    appName: 'Koleksi Karakter',
    scope: parsed.scope || 'Impor',
    includeImages: Boolean(parsed.includeImages),
    fandoms: Array.isArray(parsed.fandoms) ? parsed.fandoms : [],
    characters: parsed.characters,
    relationships: Array.isArray(parsed.relationships) ? parsed.relationships : [],
    folders: Array.isArray(parsed.folders) ? parsed.folders : [],
    templates: Array.isArray(parsed.templates) ? parsed.templates : [],
  };
}

export async function parseZipImport(file: File): Promise<ExportPayload> {
  const zip = await JSZip.loadAsync(file);
  const dataFile = zip.file('data.json');
  if (!dataFile) throw new Error('File ZIP tidak berisi data.json.');
  const jsonText = await dataFile.async('string');
  return parseImportInput(jsonText);
}
