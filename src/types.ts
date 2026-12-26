export type MenuId =
  | 'beranda'
  | 'koleksi'
  | 'tambah'
  | 'favorit'
  | 'folder'
  | 'tinggi'
  | 'statistik'
  | 'hubungan'
  | 'galeri'
  | 'linimasa'
  | 'game'
  | 'pencapaian'
  | 'tier'
  | 'buruan'
  | 'pengaturan';

export type CustomFieldType = 'text' | 'number' | 'select' | 'date' | 'bar';

export interface CustomFieldDef {
  id: string;
  label: string;
  type: CustomFieldType;
  options?: string[]; // for select
  max?: number; // for bar
  unit?: string;
}

export interface CustomFieldValue {
  defId: string;
  label: string;
  type: CustomFieldType;
  value: string | number;
  max?: number;
  unit?: string;
}

export interface CharacterStat {
  id: string;
  label: string;
  value: number; // 0-100
}

export interface GalleryImage {
  id: string;
  url: string; // data URL or bundled asset path
  caption: string;
  addedAt: string;
  kind?: 'avatar' | 'fullbody' | 'gallery';
}

export interface CharacterVersion {
  id: string;
  label: string; // e.g., "Mode Tempur", "Musim Dingin", "Chibi"
  avatarUrl?: string;
  fullBodyUrl?: string;
  heightCm?: number;
  themeColor?: string;
  note?: string;
}

export interface Character {
  id: string;
  name: string;
  nickname: string;
  fandomId: string; // 'original' or fandom.id
  /** Optional free-text fandom label; falls back to "Tanpa fandom" when unassigned */
  fandom?: string;
  subCategory: string;
  origin: string;
  source: string;
  gender: string;
  age: string;
  birthday: string;
  heightCm: number | null;
  weight: string;
  race: string;
  occupation: string;
  personality: string;
  likes: string;
  dislikes: string;
  abilities: string;
  weaknesses: string;
  quote: string;
  story: string;
  notes: string;
  tags: string[];
  rating: number; // 1-5
  isFavorite: boolean;
  favoriteOrder: number;
  themeColor: string;
  avatarUrl: string;
  fullBodyUrl: string;
  /** True if fullBodyUrl background has already been stripped or uploaded as transparent PNG */
  fullBodyTransparent?: boolean;
  gallery: GalleryImage[];
  stats: CharacterStat[];
  customFields: CustomFieldValue[];
  versions: CharacterVersion[];
  discoveredAt: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null; // soft delete for Trash
}

export interface Fandom {
  id: string;
  name: string;
  description: string;
  coverUrl: string;
  logoText: string; // 1-2 char emblem or icon name
  color: string;
  subCategories: string[];
  customFields: CustomFieldDef[];
  pinned: boolean;
  order: number;
  isSystem?: boolean; // for 'original'
  createdAt: string;
}

export interface CharacterFolder {
  id: string;
  name: string;
  description: string;
  color: string;
  characterIds: string[];
  createdAt: string;
}

export type RelationType =
  | 'sahabat'
  | 'rival'
  | 'keluarga'
  | 'romansa'
  | 'rekan'
  | 'mentor'
  | 'musuh';

export interface RelationshipLink {
  id: string;
  sourceId: string;
  targetId: string;
  type: RelationType;
  label: string;
  strength: number; // 1-5
}

export interface CharacterTemplate {
  id: string;
  name: string;
  description: string;
  stats: CharacterStat[];
  customFields: CustomFieldDef[];
  defaultFandomId?: string;
}

export interface LineupCharEntry {
  characterId: string;
  /** Fraction 0..1 of the trimmed image from top where the true head top is */
  headLine: number;
  /** Fraction 0..1 of the trimmed image from top where the true feet bottom is */
  footLine: number;
  flipX: boolean;
  labelOffsetY?: number;
}

export interface HeightLineup {
  id: string;
  name: string;
  entries: LineupCharEntry[];
  backdrop: 'grid' | 'sky' | 'night' | 'wood' | 'plain';
  showAverageHuman: boolean;
  showDoor: boolean;
  showMyHeight: boolean;
  unit: 'cm' | 'ft' | 'both';
  createdAt: string;
}

export interface HuntItem {
  id: string;
  name: string;
  fandomId: string;
  source: string;
  priority: 'tinggi' | 'sedang' | 'santai';
  notes: string;
  imageUrl?: string;
  found: boolean;
  createdAt: string;
}

export interface TierRow {
  id: string;
  label: string;
  color: string;
  characterIds: string[];
}

export interface TierList {
  id: string;
  name: string;
  rows: TierRow[];
  updatedAt: string;
  isBuiltin?: boolean;
  builtinKey?: 'sd' | 'sssd' | 'egb';
  hiddenCharacterIds?: string[];
}

export interface ActivityItem {
  id: string;
  text: string;
  characterId?: string;
  kind: 'add' | 'edit' | 'favorite' | 'delete' | 'restore' | 'game' | 'export' | 'import' | 'fandom';
  createdAt: string;
}

export interface CharacterDraft {
  id: string;
  label: string;
  step: number;
  data: Partial<Character>;
  updatedAt: string;
}

export interface MenuPreference {
  id: MenuId;
  visible: boolean;
  order: number;
}

export interface WidgetPreference {
  id: 'hari_ini' | 'statistik' | 'terbaru' | 'aktivitas' | 'buruan' | 'pintasan';
  label: string;
  visible: boolean;
  order: number;
}

export type MotionIntensity = 'ramai' | 'normal' | 'hemat';
export type MotionSpeed = 'cepat' | 'normal' | 'santai';
export type CompareEasterEggId =
  | 'egg_duck'
  | 'egg_fusion'
  | 'egg_vortex'
  | 'egg_whale'
  | 'egg_glass_breaker'
  | 'egg_water_master';

export interface AppSettings {
  themeMode: 'light' | 'dark' | 'system';
  animationsEnabled: boolean;
  motionIntensity: MotionIntensity;
  motionSpeed: MotionSpeed;
  targetFps: 30 | 60;
  showFpsCounter: boolean;
  soundEnabled: boolean;
  userHeightCm: number;
  lastGachaDate: string | null;
  lastGachaCharId: string | null;
  gachaStreak: number;
  silhouetteBestStreak: number;
  quizBestScore: number;
  tournamentWins: Record<string, number>;
  menuPreferences: MenuPreference[];
  widgetPreferences: WidgetPreference[];
  nodePositions: Record<string, { x: number; y: number }>;
  achievementsUnlockedAt: Record<string, string>;
  dockSlots?: MenuId[];
  homeShortcutOrder?: MenuId[];
  characterOrder?: string[];
  folderOrder?: string[];
  compareEasterEggs?: CompareEasterEggId[];
  activeTierListId?: string;
}

export interface ExportPayload {
  version: number;
  exportedAt: string;
  appName: 'Koleksi Karakter';
  scope: string;
  includeImages: boolean;
  fandoms: Fandom[];
  characters: Character[];
  relationships: RelationshipLink[];
  folders: CharacterFolder[];
  templates: CharacterTemplate[];
}

export const RELATION_META: Record<RelationType, { label: string; color: string }> = {
  sahabat: { label: 'Sahabat', color: '#10B981' },
  rival: { label: 'Rival', color: '#F97316' },
  keluarga: { label: 'Keluarga', color: '#3B82F6' },
  romansa: { label: 'Romansa', color: '#EC4899' },
  rekan: { label: 'Rekan', color: '#06B6D4' },
  mentor: { label: 'Mentor', color: '#8B5CF6' },
  musuh: { label: 'Musuh', color: '#EF4444' },
};

export const MENU_META: Record<
  MenuId,
  { label: string; shortLabel: string; accent: string; description: string }
> = {
  beranda: { label: 'Beranda', shortLabel: 'Beranda', accent: '#0047FF', description: 'Sampul utama dan ringkasan koleksi' },
  koleksi: { label: 'Koleksi', shortLabel: 'Koleksi', accent: '#0047FF', description: 'Indeks universe dan album karakter' },
  tambah: { label: 'Tambah Karakter', shortLabel: 'Tambah', accent: '#2BB673', description: 'Formulir bertahap karakter baru' },
  favorit: { label: 'Favorit', shortLabel: 'Favorit', accent: '#FF6B1A', description: 'Panggung karakter pilihan utama' },
  folder: { label: 'Folder', shortLabel: 'Folder', accent: '#0047FF', description: 'Arsip folder 3D interaktif' },
  tinggi: { label: 'Banding Tinggi', shortLabel: 'Tinggi', accent: '#0047FF', description: 'Studio pengukuran tinggi presisi' },
  statistik: { label: 'Banding Statistik', shortLabel: 'VS Stat', accent: '#FF6B1A', description: 'Layar perbandingan dengan grafik radar' },
  hubungan: { label: 'Peta Hubungan', shortLabel: 'Relasi', accent: '#0047FF', description: 'Jaring relasi antar karakter' },
  galeri: { label: 'Galeri', shortLabel: 'Galeri', accent: '#111318', description: 'Semua foto dalam susunan masonry' },
  linimasa: { label: 'Linimasa', shortLabel: 'Linimasa', accent: '#FF6B1A', description: 'Urutan waktu penemuan karakter' },
  game: { label: 'Game', shortLabel: 'Game', accent: '#FF6B1A', description: 'Tebak siluet, kuis, turnamen, gacha' },
  pencapaian: { label: 'Pencapaian', shortLabel: 'Lencana', accent: '#2BB673', description: 'Lencana dan target koleksi' },
  tier: { label: 'Tier List', shortLabel: 'Tier List', accent: '#0047FF', description: 'Peringkat seret-lepas S sampai D' },
  buruan: { label: 'Daftar Buruan', shortLabel: 'Buruan', accent: '#FF6B1A', description: 'Target karakter yang dicari' },
  pengaturan: { label: 'Pengaturan', shortLabel: 'Atur', accent: '#111318', description: 'Tema, ekspor/impor, dan sampah' },
};

export const DEFAULT_STATS: CharacterStat[] = [
  { id: 'kekuatan', label: 'Kekuatan', value: 60 },
  { id: 'kecepatan', label: 'Kecepatan', value: 60 },
  { id: 'kecerdasan', label: 'Kecerdasan', value: 60 },
  { id: 'daya_tahan', label: 'Daya Tahan', value: 60 },
  { id: 'karisma', label: 'Karisma', value: 60 },
  { id: 'keberuntungan', label: 'Keberuntungan', value: 60 },
];

export const DEFAULT_MENU_ORDER: MenuId[] = [
  'beranda',
  'koleksi',
  'tambah',
  'favorit',
  'folder',
  'tinggi',
  'statistik',
  'hubungan',
  'galeri',
  'linimasa',
  'game',
  'tier',
  'buruan',
  'pencapaian',
  'pengaturan',
];

export const DEFAULT_DOCK_SLOTS: MenuId[] = ['beranda', 'koleksi', 'tambah', 'tinggi'];
export const DEFAULT_HOME_SHORTCUT_ORDER: MenuId[] = ['koleksi', 'tinggi', 'statistik', 'game', 'tier'];

export const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'light',
  animationsEnabled: true,
  motionIntensity: 'ramai',
  motionSpeed: 'normal',
  targetFps: 60,
  showFpsCounter: false,
  soundEnabled: true,
  userHeightCm: 168,
  lastGachaDate: null,
  lastGachaCharId: null,
  gachaStreak: 0,
  silhouetteBestStreak: 0,
  quizBestScore: 0,
  tournamentWins: {},
  menuPreferences: DEFAULT_MENU_ORDER.map((id, idx) => ({ id, visible: true, order: idx })),
  widgetPreferences: [
    { id: 'hari_ini', label: 'Karakter Hari Ini', visible: true, order: 0 },
    { id: 'statistik', label: 'Ringkasan Statistik', visible: true, order: 1 },
    { id: 'pintasan', label: 'Pintasan Cepat', visible: true, order: 2 },
    { id: 'terbaru', label: 'Terbaru Ditambahkan', visible: true, order: 3 },
    { id: 'buruan', label: 'Daftar Buruan', visible: true, order: 4 },
    { id: 'aktivitas', label: 'Aktivitas Terakhir', visible: true, order: 5 },
  ],
  nodePositions: {},
  achievementsUnlockedAt: {},
  dockSlots: [...DEFAULT_DOCK_SLOTS],
  homeShortcutOrder: [...DEFAULT_HOME_SHORTCUT_ORDER],
  characterOrder: [],
  folderOrder: [],
  compareEasterEggs: [],
};
