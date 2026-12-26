import type { Character, Fandom, TierList, TierRow } from '../../types';

export const TIER_COLOR_PRESETS: string[] = [
  '#BE123C', // Crimson
  '#E11D48', // Rose
  '#F97316', // Orange
  '#F59E0B', // Amber
  '#EAB308', // Gold
  '#84CC16', // Lime
  '#10B981', // Emerald
  '#14B8A6', // Teal
  '#06B6D4', // Cyan
  '#38BDF8', // Sky
  '#3B82F6', // Blue
  '#6366F1', // Indigo
  '#8B5CF6', // Violet
  '#D946EF', // Fuchsia
  '#EC4899', // Pink
  '#64748B', // Slate
];

export const BUILTIN_SD_ID = 'tier_main';
export const BUILTIN_SSSD_ID = 'tier_tpl_sssd';
export const BUILTIN_EGB_ID = 'tier_tpl_egb';

export const NO_FANDOM_KEY = '__tanpa_fandom__';
export const NO_FANDOM_LABEL = 'Tanpa fandom';

export function makeRowId(prefix = 'tr'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function makeTierListId(): string {
  return `tier_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function getBuiltinTemplates(): TierList[] {
  const now = new Date().toISOString();
  return [
    {
      id: BUILTIN_SD_ID,
      name: 'S–D',
      builtinKey: 'sd',
      isBuiltin: true,
      hiddenCharacterIds: [],
      rows: [
        { id: 't_s', label: 'S', color: '#E11D48', characterIds: [] },
        { id: 't_a', label: 'A', color: '#F97316', characterIds: [] },
        { id: 't_b', label: 'B', color: '#EAB308', characterIds: [] },
        { id: 't_c', label: 'C', color: '#10B981', characterIds: [] },
        { id: 't_d', label: 'D', color: '#64748B', characterIds: [] },
      ],
      updatedAt: now,
    },
    {
      id: BUILTIN_SSSD_ID,
      name: 'SSS–D',
      builtinKey: 'sssd',
      isBuiltin: true,
      hiddenCharacterIds: [],
      rows: [
        { id: 'sssd_sss', label: 'SSS', color: '#BE123C', characterIds: [] },
        { id: 'sssd_ss', label: 'SS', color: '#E11D48', characterIds: [] },
        { id: 'sssd_s', label: 'S', color: '#EC4899', characterIds: [] },
        { id: 'sssd_a', label: 'A', color: '#F97316', characterIds: [] },
        { id: 'sssd_b', label: 'B', color: '#EAB308', characterIds: [] },
        { id: 'sssd_c', label: 'C', color: '#10B981', characterIds: [] },
        { id: 'sssd_d', label: 'D', color: '#64748B', characterIds: [] },
      ],
      updatedAt: now,
    },
    {
      id: BUILTIN_EGB_ID,
      name: 'Extremely Good / Good / Bad',
      builtinKey: 'egb',
      isBuiltin: true,
      hiddenCharacterIds: [],
      rows: [
        { id: 'egb_ex', label: 'Extremely Good', color: '#10B981', characterIds: [] },
        { id: 'egb_good', label: 'Good', color: '#38BDF8', characterIds: [] },
        { id: 'egb_bad', label: 'Bad', color: '#64748B', characterIds: [] },
      ],
      updatedAt: now,
    },
  ];
}

function sanitizeRows(rows: unknown, fallbackRows: TierRow[]): TierRow[] {
  if (!Array.isArray(rows) || rows.length === 0) {
    return fallbackRows.map((r) => ({ ...r, characterIds: [...r.characterIds] }));
  }
  return rows.map((raw, idx) => {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<TierRow>;
    return {
      id: typeof r.id === 'string' && r.id ? r.id : makeRowId(`r${idx}`),
      label: typeof r.label === 'string' ? r.label : `Tier ${idx + 1}`,
      color: typeof r.color === 'string' && r.color ? r.color : TIER_COLOR_PRESETS[idx % TIER_COLOR_PRESETS.length],
      characterIds: Array.isArray(r.characterIds)
        ? r.characterIds.filter((id): id is string => typeof id === 'string')
        : [],
    };
  });
}

/**
 * Ensures the 3 built-in templates exist while strictly preserving any legacy tier list
 * placements inside the S–D template and keeping all user-created templates intact.
 */
export function resolveTierTemplates(existing: TierList[]): {
  all: TierList[];
  toSeed: TierList[];
} {
  const safeExisting = Array.isArray(existing) ? existing.filter((t) => t && typeof t.id === 'string') : [];
  const defaults = getBuiltinTemplates();
  const byId = new Map(safeExisting.map((t) => [t.id, t]));
  const toSeed: TierList[] = [];

  // Map legacy single tier list (if not 'tier_main') into built-in S-D slot
  const sdSource =
    safeExisting.find((t) => t.builtinKey === 'sd' || t.id === BUILTIN_SD_ID) ||
    safeExisting.find((t) => !t.builtinKey && !t.id.startsWith('tier_tpl_'));

  const sdTemplate: TierList = sdSource
    ? {
        ...sdSource,
        name:
          sdSource.name === 'Tier Kesayangan' || !sdSource.name?.trim()
            ? 'S–D'
            : sdSource.name,
        isBuiltin: true,
        builtinKey: 'sd',
        rows: sanitizeRows(sdSource.rows, defaults[0].rows),
        hiddenCharacterIds: Array.isArray(sdSource.hiddenCharacterIds)
          ? sdSource.hiddenCharacterIds
          : [],
      }
    : defaults[0];

  if (!sdSource || !sdSource.isBuiltin || sdSource.builtinKey !== 'sd') {
    toSeed.push(sdTemplate);
  }

  const sssdSource =
    safeExisting.find((t) => t.builtinKey === 'sssd' || t.id === BUILTIN_SSSD_ID) ||
    byId.get(BUILTIN_SSSD_ID);
  const sssdTemplate: TierList = sssdSource
    ? {
        ...sssdSource,
        name: sssdSource.name?.trim() ? sssdSource.name : defaults[1].name,
        isBuiltin: true,
        builtinKey: 'sssd',
        rows: sanitizeRows(sssdSource.rows, defaults[1].rows),
        hiddenCharacterIds: Array.isArray(sssdSource.hiddenCharacterIds)
          ? sssdSource.hiddenCharacterIds
          : [],
      }
    : defaults[1];
  if (!sssdSource) toSeed.push(sssdTemplate);

  const egbSource =
    safeExisting.find((t) => t.builtinKey === 'egb' || t.id === BUILTIN_EGB_ID) ||
    byId.get(BUILTIN_EGB_ID);
  const egbTemplate: TierList = egbSource
    ? {
        ...egbSource,
        name: egbSource.name?.trim() ? egbSource.name : defaults[2].name,
        isBuiltin: true,
        builtinKey: 'egb',
        rows: sanitizeRows(egbSource.rows, defaults[2].rows),
        hiddenCharacterIds: Array.isArray(egbSource.hiddenCharacterIds)
          ? egbSource.hiddenCharacterIds
          : [],
      }
    : defaults[2];
  if (!egbSource) toSeed.push(egbTemplate);

  const usedIds = new Set([sdTemplate.id, sssdTemplate.id, egbTemplate.id]);
  const custom = safeExisting
    .filter((t) => !usedIds.has(t.id) && !t.isBuiltin)
    .map((t) => ({
      ...t,
      name: t.name?.trim() ? t.name : 'Template Kustom',
      rows: sanitizeRows(t.rows, defaults[0].rows),
      hiddenCharacterIds: Array.isArray(t.hiddenCharacterIds) ? t.hiddenCharacterIds : [],
    }));

  return {
    all: [sdTemplate, sssdTemplate, egbTemplate, ...custom],
    toSeed,
  };
}

export function cloneRowsForNewTemplate(rows: TierRow[], keepPlacements: boolean): TierRow[] {
  return rows.map((r, i) => ({
    id: makeRowId(`r${i}`),
    label: r.label,
    color: r.color,
    characterIds: keepPlacements ? [...r.characterIds] : [],
  }));
}

export interface FandomGroup {
  key: string;
  label: string;
  color: string;
  characters: Character[];
}

/**
 * Groups characters by fandom. Characters without an assigned fandom (or unknown id)
 * fall back to optional `char.fandom` text or "Tanpa fandom".
 */
export function groupCharactersByFandom(
  characters: Character[],
  fandoms: Fandom[]
): FandomGroup[] {
  const fandomMap = new Map(fandoms.map((f) => [f.id, f]));
  const groups = new Map<string, FandomGroup>();

  for (const ch of characters) {
    const fm = ch.fandomId ? fandomMap.get(ch.fandomId) : undefined;
    let key: string;
    let label: string;
    let color: string;

    if (fm) {
      key = fm.id;
      label = fm.name;
      color = fm.color || '#38BDF8';
    } else if (ch.fandom && ch.fandom.trim()) {
      const normalized = ch.fandom.trim();
      key = `custom_f_${normalized.toLowerCase()}`;
      label = normalized;
      color = ch.themeColor || '#64748B';
    } else {
      key = NO_FANDOM_KEY;
      label = NO_FANDOM_LABEL;
      color = '#64748B';
    }

    const existing = groups.get(key);
    if (existing) {
      existing.characters.push(ch);
    } else {
      groups.set(key, { key, label, color, characters: [ch] });
    }
  }

  return Array.from(groups.values()).sort((a, b) => {
    if (a.key === NO_FANDOM_KEY) return 1;
    if (b.key === NO_FANDOM_KEY) return -1;
    return a.label.localeCompare(b.label, 'id');
  });
}

/**
 * Returns adaptive Tailwind font size classes for a tier row label so long labels
 * wrap gracefully and shrink instead of clipping or overflowing.
 */
export function getTierLabelSizeClass(label: string): string {
  const len = label.trim().length;
  if (len <= 2) return 'text-2xl sm:text-3xl leading-none';
  if (len <= 4) return 'text-lg sm:text-xl leading-tight';
  if (len <= 8) return 'text-xs sm:text-sm leading-tight';
  return 'text-[11px] sm:text-xs leading-snug';
}
