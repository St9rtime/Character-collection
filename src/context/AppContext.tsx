import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  clearStore,
  deleteOne,
  loadFullDB,
  putMany,
  putOne,
  setKV,
  uid,
} from '../lib/db';
import { setSoundEnabled } from '../lib/sound';
import { setFrameLoopTargetFps } from '../lib/frameLoop';
import { getScrollTop, setScrollTop } from '../lib/scrollContainer';
import { recordStartupError, STEP_TIMEOUT_MS, withStepTimeout } from '../lib/startupLoader';
import {
  SEED_ACTIVITIES,
  SEED_CHARACTERS,
  SEED_FANDOMS,
  SEED_FOLDERS,
  SEED_HUNT_LIST,
  SEED_LINEUPS,
  SEED_RELATIONSHIPS,
  SEED_TEMPLATES,
  SEED_TIER_LISTS,
} from '../lib/seedData';
import {
  DEFAULT_DOCK_SLOTS,
  DEFAULT_HOME_SHORTCUT_ORDER,
  DEFAULT_SETTINGS,
  type ActivityItem,
  type AppSettings,
  type Character,
  type CharacterDraft,
  type CharacterFolder,
  type CharacterTemplate,
  type CompareEasterEggId,
  type ExportPayload,
  type Fandom,
  type HeightLineup,
  type HuntItem,
  type MenuId,
  type RelationshipLink,
  type TierList,
} from '../types';

export interface ToastMessage {
  id: string;
  text: string;
  kind?: 'info' | 'success' | 'warning' | 'error';
  undoLabel?: string;
  onUndo?: () => void;
  updatedAt?: number;
}

export interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ThemeWashState {
  key: number;
  color: string;
  origin?: { x: number; y: number };
}

export interface CharFlightState {
  key: number;
  charId: string;
  src: string;
  accent: string;
  from: RectBox;
  to: RectBox | null;
  mode: 'open' | 'close';
}

export interface CompareLoadingState {
  key: number;
  mode: 'tinggi' | 'statistik';
  charIds: string[];
  originX: number;
  originY: number;
  whaleChanceHit: boolean;
}

interface AppContextValue {
  ready: boolean;
  activeMenu: MenuId;
  navDirection: 1 | -1;
  vtActive: boolean;
  setActiveMenu: (menu: MenuId) => void;
  selectedFandomId: string | null; // null = portal selection screen, 'all' = semua universe, 'original' = orisinal, or fandom.id
  setSelectedFandomId: (id: string | null) => void;
  selectedCharId: string | null;
  quickPreviewCharId: string | null;
  openQuickPreview: (id: string) => void;
  closeQuickPreview: () => void;
  charOriginRect: RectBox | null;
  themeWash: ThemeWashState | null;
  triggerThemeWash: (color: string, origin?: { x: number; y: number }) => void;
  charFlight: CharFlightState | null;
  clearCharFlight: (key: number) => void;
  openCharacter: (id: string, originRect?: RectBox | null) => void;
  closeCharacter: () => void;
  editingCharId: string | null;
  startEditCharacter: (id: string | null, prefill?: Partial<Character>) => void;
  wizardPrefill: Partial<Character> | null;
  clearWizardPrefill: () => void;
  heightPreloadIds: string[];
  jumpToHeightCompare: (ids: string[]) => void;
  clearHeightPreload: () => void;
  statPreloadIds: string[];
  jumpToStatCompare: (ids: string[]) => void;
  clearStatPreload: () => void;
  compareLoading: CompareLoadingState | null;
  dismissCompareLoading: () => void;
  setComparePickedIds: (mode: 'tinggi' | 'statistik', ids: string[]) => void;
  unlockCompareEasterEgg: (id: CompareEasterEggId, silent?: boolean) => Promise<void>;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;

  // Data collections
  characters: Character[]; // non-deleted
  trashedCharacters: Character[];
  allCharacters: Character[];
  fandoms: Fandom[];
  folders: CharacterFolder[];
  relationships: RelationshipLink[];
  templates: CharacterTemplate[];
  lineups: HeightLineup[];
  huntList: HuntItem[];
  tierLists: TierList[];
  activities: ActivityItem[];
  drafts: CharacterDraft[];
  settings: AppSettings;

  // Toasts
  toasts: ToastMessage[];
  pushToast: (msg: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  clearToasts: () => void;

  // Character mutations
  saveCharacter: (char: Character, isNew?: boolean) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  trashCharacters: (ids: string[]) => Promise<void>;
  restoreCharacter: (id: string) => Promise<void>;
  deleteCharacterPermanently: (id: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  bulkUpdateCharacters: (ids: string[], updater: (c: Character) => Character, logText: string) => Promise<void>;
  reorderFavorites: (orderedIds: string[]) => Promise<void>;
  duplicateCharacter: (id: string) => Promise<Character | undefined>;

  // Fandom mutations
  saveFandom: (fandom: Fandom, isNew?: boolean) => Promise<void>;
  deleteFandom: (id: string) => Promise<void>;
  reorderFandoms: (orderedIds: string[]) => Promise<void>;

  // Folder mutations
  saveFolder: (folder: CharacterFolder) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;

  // Relationship mutations
  saveRelationship: (rel: RelationshipLink) => Promise<void>;
  deleteRelationship: (id: string) => Promise<void>;

  // Template mutations
  saveTemplate: (tpl: CharacterTemplate) => Promise<void>;
  deleteTemplate: (id: string) => Promise<void>;

  // Lineup mutations
  saveLineup: (lineup: HeightLineup) => Promise<void>;
  deleteLineup: (id: string) => Promise<void>;

  // Hunt mutations
  saveHuntItem: (item: HuntItem) => Promise<void>;
  deleteHuntItem: (id: string) => Promise<void>;

  // TierList mutations
  saveTierList: (tl: TierList) => Promise<void>;
  deleteTierList: (id: string) => Promise<void>;

  // Draft mutations
  saveDraft: (draft: CharacterDraft) => Promise<void>;
  deleteDraft: (id: string) => Promise<void>;

  // Settings & activity
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  toggleThemeWithWave: (origin?: { x: number; y: number }, targetMode?: AppSettings['themeMode']) => void;
  logActivity: (text: string, kind: ActivityItem['kind'], characterId?: string) => Promise<void>;
  importPayload: (payload: ExportPayload, strategy: 'merge' | 'overwrite' | 'skip') => Promise<{ added: number; updated: number; skipped: number }>;
  mergeCharactersToFolder: (sourceId: string, targetId: string) => Promise<void>;
  resetLayoutDefaults: () => Promise<void>;
  resetAllData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [activeMenu, setActiveMenu] = useState<MenuId>('beranda');
  const [navDirection, setNavDirection] = useState<1 | -1>(1);
  const [vtActive, setVtActive] = useState(false);
  const [selectedFandomId, setSelectedFandomIdState] = useState<string | null>(null);
  const [selectedCharId, setSelectedCharId] = useState<string | null>(null);
  const [quickPreviewCharId, setQuickPreviewCharId] = useState<string | null>(null);
  const [charOriginRect, setCharOriginRect] = useState<RectBox | null>(null);
  const [themeWash, setThemeWash] = useState<ThemeWashState | null>(null);
  const [charFlight, setCharFlight] = useState<CharFlightState | null>(null);
  const savedScrollYRef = useRef<number>(0);
  const scrollPositionsRef = useRef<Record<string, number>>({});
  const lastOriginRectsRef = useRef<Record<string, RectBox>>({});
  const washTimerRef = useRef<number | null>(null);
  const washKeyRef = useRef(0);
  const flightKeyRef = useRef(0);
  const vtSupportedRef = useRef<boolean>(false);
  const [editingCharId, setEditingCharId] = useState<string | null>(null);
  const [wizardPrefill, setWizardPrefill] = useState<Partial<Character> | null>(null);
  const [heightPreloadIds, setHeightPreloadIds] = useState<string[]>([]);
  const [statPreloadIds, setStatPreloadIds] = useState<string[]>([]);
  const [compareLoading, setCompareLoading] = useState<CompareLoadingState | null>(null);
  const compareKeyRef = useRef(0);
  const lastPointerPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    return () => window.removeEventListener('pointerdown', onPointerDown, { capture: true });
  }, []);

  const [allCharacters, setAllCharacters] = useState<Character[]>([]);
  const [fandoms, setFandoms] = useState<Fandom[]>([]);
  const [folders, setFolders] = useState<CharacterFolder[]>([]);
  const [relationships, setRelationships] = useState<RelationshipLink[]>([]);
  const [templates, setTemplates] = useState<CharacterTemplate[]>([]);
  const [lineups, setLineups] = useState<HeightLineup[]>([]);
  const [huntList, setHuntList] = useState<HuntItem[]>([]);
  const [tierLists, setTierLists] = useState<TierList[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [drafts, setDrafts] = useState<CharacterDraft[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);
  settingsRef.current = settings;
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastsRef = useRef<ToastMessage[]>([]);
  toastsRef.current = toasts;
  const toastTimersRef = useRef<Map<string, number>>(new Map());

  const clearToasts = useCallback(() => {
    toastTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    toastTimersRef.current.clear();
    toastsRef.current = [];
    setToasts([]);
  }, []);

  useEffect(() => {
    return () => {
      toastTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      toastTimersRef.current.clear();
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    const existingTimer = toastTimersRef.current.get(id);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => {
      const next = prev.filter((t) => t.id !== id);
      toastsRef.current = next;
      return next;
    });
  }, []);

  const pushToast = useCallback(
    (msg: Omit<ToastMessage, 'id'>) => {
      const normalizedText = msg.text.trim();
      const normalizedKind = msg.kind || 'info';
      const now = Date.now();
      const current = toastsRef.current;
      const existingMatch = current.find(
        (t) => t.text.trim() === normalizedText && (t.kind || 'info') === normalizedKind
      );
      const targetId = existingMatch ? existingMatch.id : uid('toast');

      let nextList: ToastMessage[];
      if (existingMatch) {
        nextList = current.map((t) =>
          t.id === existingMatch.id ? { ...t, ...msg, updatedAt: now } : t
        );
      } else {
        const added: ToastMessage = { ...msg, id: targetId, updatedAt: now };
        const combined = [...current, added];
        if (combined.length > 3) {
          const evicted = combined.slice(0, combined.length - 3);
          evicted.forEach((ev) => {
            const tm = toastTimersRef.current.get(ev.id);
            if (tm !== undefined) {
              window.clearTimeout(tm);
              toastTimersRef.current.delete(ev.id);
            }
          });
          nextList = combined.slice(-3);
        } else {
          nextList = combined;
        }
      }

      toastsRef.current = nextList;
      setToasts(nextList);

      const oldTimer = toastTimersRef.current.get(targetId);
      if (oldTimer !== undefined) {
        window.clearTimeout(oldTimer);
      }
      const timerId = window.setTimeout(() => {
        toastTimersRef.current.delete(targetId);
        setToasts((prev) => {
          const filtered = prev.filter((t) => t.id !== targetId);
          toastsRef.current = filtered;
          return filtered;
        });
      }, 3000);
      toastTimersRef.current.set(targetId, timerId);
    },
    []
  );

  // Load IndexedDB on boot and seed initial 3 original characters if empty (8s timeout guard)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const dbRes = await withStepTimeout(
          loadFullDB(),
          'Memuat koleksi karakter',
          STEP_TIMEOUT_MS,
          'IndexedDB'
        );
        if (!dbRes.ok || !dbRes.value) {
          throw dbRes.error || new Error('Database tidak merespons tepat waktu');
        }
        const db = dbRes.value;
        if (!db.seeded) {
          await Promise.all([
            putMany('fandoms', SEED_FANDOMS),
            putMany('characters', SEED_CHARACTERS),
            putMany('relationships', SEED_RELATIONSHIPS),
            putMany('folders', SEED_FOLDERS),
            putMany('templates', SEED_TEMPLATES),
            putMany('lineups', SEED_LINEUPS),
            putMany('huntList', SEED_HUNT_LIST),
            putMany('tierLists', SEED_TIER_LISTS),
            putMany('activities', SEED_ACTIVITIES),
            setKV('settings', DEFAULT_SETTINGS),
            setKV('seeded_v1', true),
          ]);
          if (!mounted) return;
          setFandoms(SEED_FANDOMS);
          setAllCharacters(SEED_CHARACTERS);
          setRelationships(SEED_RELATIONSHIPS);
          setFolders(SEED_FOLDERS);
          setTemplates(SEED_TEMPLATES);
          setLineups(SEED_LINEUPS);
          setHuntList(SEED_HUNT_LIST);
          setTierLists(SEED_TIER_LISTS);
          setActivities(SEED_ACTIVITIES);
          setSettings(DEFAULT_SETTINGS);
        } else {
          if (!mounted) return;
          // Ensure built-in 'original' fandom exists
          let loadedFandoms = db.fandoms;
          if (!loadedFandoms.some((f) => f.id === 'original')) {
            loadedFandoms = [SEED_FANDOMS[0], ...loadedFandoms];
            await putOne('fandoms', SEED_FANDOMS[0]);
          }
          setFandoms([...loadedFandoms].sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.order - b.order));
          setAllCharacters(
            db.characters.map((c) => ({
              ...c,
              isFavorite: Boolean(c.isFavorite),
              favoriteOrder: typeof c.favoriteOrder === 'number' ? c.favoriteOrder : 99,
            }))
          );
          setRelationships(db.relationships);
          setFolders(db.folders);
          setTemplates(db.templates.length ? db.templates : SEED_TEMPLATES);
          setLineups(db.lineups);
          setHuntList(db.huntList);
          setTierLists(db.tierLists.length ? db.tierLists : SEED_TIER_LISTS);
          setActivities([...db.activities].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
          setDrafts([...db.drafts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
          // Merge menu/widget prefs cleanly in case new menus added
          const mergedSettings: AppSettings = {
            ...DEFAULT_SETTINGS,
            ...(db.settings || {}),
            menuPreferences:
              db.settings?.menuPreferences?.length
                ? [
                    ...db.settings.menuPreferences,
                    ...DEFAULT_SETTINGS.menuPreferences.filter(
                      (dp) => !db.settings!.menuPreferences.some((mp) => mp.id === dp.id)
                    ),
                  ]
                : DEFAULT_SETTINGS.menuPreferences,
            widgetPreferences:
              db.settings?.widgetPreferences?.length
                ? db.settings.widgetPreferences
                : DEFAULT_SETTINGS.widgetPreferences,
            dockSlots:
              db.settings?.dockSlots?.length === 4
                ? db.settings.dockSlots
                : [...DEFAULT_DOCK_SLOTS],
            homeShortcutOrder:
              db.settings?.homeShortcutOrder?.length
                ? db.settings.homeShortcutOrder
                : [...DEFAULT_HOME_SHORTCUT_ORDER],
            characterOrder: Array.isArray(db.settings?.characterOrder) ? db.settings.characterOrder : [],
            folderOrder: Array.isArray(db.settings?.folderOrder) ? db.settings.folderOrder : [],
            compareEasterEggs: Array.isArray(db.settings?.compareEasterEggs)
              ? db.settings.compareEasterEggs
              : [],
          };
          setSettings(mergedSettings);
        }
      } catch (err) {
        recordStartupError('Memuat koleksi karakter', err, 'Fallback ke data bawaan');
        if (!mounted) return;
        setFandoms(SEED_FANDOMS);
        setAllCharacters(SEED_CHARACTERS);
        setRelationships(SEED_RELATIONSHIPS);
        setFolders(SEED_FOLDERS);
        setTemplates(SEED_TEMPLATES);
        setLineups(SEED_LINEUPS);
        setHuntList(SEED_HUNT_LIST);
        setTierLists(SEED_TIER_LISTS);
        setActivities(SEED_ACTIVITIES);
      } finally {
        if (mounted) setReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Sync dark mode, animation preference & speed on <html>
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const wantsDark =
        settings.themeMode === 'dark' ||
        (settings.themeMode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      root.classList.toggle('dark', wantsDark);
      root.classList.toggle('no-anim', !settings.animationsEnabled);
      root.classList.toggle('fps-30', settings.targetFps === 30);
      const speed = settings.motionSpeed || 'normal';
      root.classList.remove('speed-cepat', 'speed-normal', 'speed-santai');
      root.classList.add(`speed-${speed}`);
      const mult = speed === 'cepat' ? '0.6' : speed === 'santai' ? '1.55' : '1';
      root.style.setProperty('--kk-speed', mult);
      setFrameLoopTargetFps(settings.targetFps === 30 ? 30 : 60);
      setSoundEnabled(settings.soundEnabled !== false);
    };
    apply();
    if (settings.themeMode === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [settings.themeMode, settings.animationsEnabled, settings.motionSpeed, settings.soundEnabled, settings.targetFps]);

  // Global Cmd/Ctrl+K shortcut for search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const allCharactersRef = useRef<Character[]>(allCharacters);
  allCharactersRef.current = allCharacters;

  const characters = useMemo(
    () => allCharacters.filter((c) => !c.deletedAt),
    [allCharacters]
  );

  const trashedCharacters = useMemo(
    () => allCharacters.filter((c) => Boolean(c.deletedAt)),
    [allCharacters]
  );

  const logActivity = useCallback(async (text: string, kind: ActivityItem['kind'], characterId?: string) => {
    const item: ActivityItem = {
      id: uid('act'),
      text,
      kind,
      characterId,
      createdAt: new Date().toISOString(),
    };
    setActivities((prev) => {
      const cleaned =
        kind === 'favorite' && characterId
          ? prev.filter((a) => !(a.kind === 'favorite' && a.characterId === characterId))
          : prev;
      return [item, ...cleaned].slice(0, 60);
    });
    await putOne('activities', item);
  }, []);

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      setKV('settings', next).catch(console.error);
      return next;
    });
  }, []);

  const saveCharacter = useCallback(
    async (char: Character, isNew = false) => {
      const latestExisting = allCharactersRef.current.find((c) => c.id === char.id);
      const stamped: Character = {
        ...char,
        isFavorite:
          typeof char.isFavorite === 'boolean'
            ? char.isFavorite
            : Boolean(latestExisting?.isFavorite),
        favoriteOrder:
          typeof char.favoriteOrder === 'number'
            ? char.favoriteOrder
            : latestExisting?.favoriteOrder ?? 99,
        updatedAt: new Date().toISOString(),
        createdAt: isNew ? new Date().toISOString() : char.createdAt || new Date().toISOString(),
      };
      setAllCharacters((prev) => {
        const exists = prev.some((c) => c.id === stamped.id);
        const next = exists ? prev.map((c) => (c.id === stamped.id ? stamped : c)) : [stamped, ...prev];
        allCharactersRef.current = next;
        return next;
      });
      await putOne('characters', stamped);
      const fandomName = fandoms.find((f) => f.id === stamped.fandomId)?.name || 'Karakter Orisinal';
      await logActivity(
        isNew ? `Menambahkan ${stamped.name} ke ${fandomName}` : `Memperbarui profil ${stamped.name}`,
        isNew ? 'add' : 'edit',
        stamped.id
      );
    },
    [fandoms, logActivity]
  );

  const toggleFavorite = useCallback(
    async (id: string) => {
      const currentList = allCharactersRef.current;
      const target = currentList.find((c) => c.id === id);
      if (!target) return;
      const nextFav = !target.isFavorite;
      const maxOrder = currentList.reduce((m, c) => Math.max(m, c.favoriteOrder || 0), 0);
      const updated: Character = {
        ...target,
        isFavorite: nextFav,
        favoriteOrder: nextFav ? maxOrder + 1 : target.favoriteOrder,
        updatedAt: new Date().toISOString(),
      };
      setAllCharacters((prev) => {
        const next = prev.map((c) => (c.id === id ? updated : c));
        allCharactersRef.current = next;
        return next;
      });
      await putOne('characters', updated);
      await logActivity(
        nextFav ? `Menandai ${target.name} sebagai Favorit` : `Menghapus ${target.name} dari Favorit`,
        'favorite',
        id
      );
    },
    [logActivity]
  );

  const restoreCharacter = useCallback(
    async (id: string) => {
      const target = allCharacters.find((c) => c.id === id);
      if (!target) return;
      const updated: Character = { ...target, deletedAt: null, updatedAt: new Date().toISOString() };
      setAllCharacters((prev) => prev.map((c) => (c.id === id ? updated : c)));
      await putOne('characters', updated);
      await logActivity(`Memulihkan ${target.name} dari Sampah`, 'restore', id);
      pushToast({ text: `${target.name} dipulihkan.`, kind: 'success' });
    },
    [allCharacters, logActivity, pushToast]
  );

  const trashCharacters = useCallback(
    async (ids: string[]) => {
      if (!ids.length) return;
      const now = new Date().toISOString();
      const targets = allCharacters.filter((c) => ids.includes(c.id));
      const updated = targets.map((c) => ({ ...c, deletedAt: now }));
      setAllCharacters((prev) => prev.map((c) => (ids.includes(c.id) ? { ...c, deletedAt: now } : c)));
      await putMany('characters', updated);
      if (selectedCharId && ids.includes(selectedCharId)) setSelectedCharId(null);
      setCharFlight(null);
      const label = targets.length === 1 ? targets[0].name : `${targets.length} karakter`;
      await logActivity(`Memindahkan ${label} ke Sampah`, 'delete');
      pushToast({
        text: `${label} dipindahkan ke Tempat Sampah.`,
        kind: 'info',
        undoLabel: 'Urungkan',
        onUndo: async () => {
          const restored = targets.map((c) => ({ ...c, deletedAt: null }));
          setAllCharacters((prev) => prev.map((c) => (ids.includes(c.id) ? { ...c, deletedAt: null } : c)));
          await putMany('characters', restored);
          await logActivity(`Membatalkan hapus ${label}`, 'restore');
        },
      });
    },
    [allCharacters, selectedCharId, logActivity, pushToast]
  );

  const deleteCharacterPermanently = useCallback(
    async (id: string) => {
      const snapshot = allCharacters.find((c) => c.id === id);
      setAllCharacters((prev) => prev.filter((c) => c.id !== id));
      await deleteOne('characters', id);
      pushToast({
        text: snapshot ? `${snapshot.name} dihapus permanen.` : 'Karakter dihapus permanen.',
        kind: 'info',
        undoLabel: snapshot ? 'Urungkan' : undefined,
        onUndo: snapshot
          ? async () => {
              setAllCharacters((prev) => (prev.some((c) => c.id === snapshot.id) ? prev : [snapshot, ...prev]));
              await putOne('characters', snapshot);
            }
          : undefined,
      });
    },
    [allCharacters, pushToast]
  );

  const emptyTrash = useCallback(async () => {
    const ids = trashedCharacters.map((c) => c.id);
    setAllCharacters((prev) => prev.filter((c) => !c.deletedAt));
    for (const id of ids) await deleteOne('characters', id);
    pushToast({ text: 'Tempat sampah dikosongkan.', kind: 'success' });
  }, [trashedCharacters, pushToast]);

  const bulkUpdateCharacters = useCallback(
    async (ids: string[], updater: (c: Character) => Character, logText: string) => {
      const nextList: Character[] = [];
      setAllCharacters((prev) =>
        prev.map((c) => {
          if (!ids.includes(c.id)) return c;
          const u = { ...updater(c), updatedAt: new Date().toISOString() };
          nextList.push(u);
          return u;
        })
      );
      await putMany('characters', nextList);
      await logActivity(logText, 'edit');
      pushToast({ text: logText, kind: 'success' });
    },
    [logActivity, pushToast]
  );

  const reorderFavorites = useCallback(async (orderedIds: string[]) => {
    const updates: Character[] = [];
    setAllCharacters((prev) =>
      prev.map((c) => {
        const idx = orderedIds.indexOf(c.id);
        if (idx === -1) return c;
        const u = { ...c, favoriteOrder: idx };
        updates.push(u);
        return u;
      })
    );
    await putMany('characters', updates);
  }, []);

  const duplicateCharacter = useCallback(
    async (id: string) => {
      const src = allCharacters.find((c) => c.id === id);
      if (!src) return undefined;
      const copy: Character = {
        ...src,
        id: uid('char'),
        name: `${src.name} (Salinan)`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        deletedAt: null,
      };
      await saveCharacter(copy, true);
      pushToast({ text: `Duplikat "${copy.name}" dibuat.`, kind: 'success' });
      return copy;
    },
    [allCharacters, saveCharacter, pushToast]
  );

  const saveFandom = useCallback(
    async (fandom: Fandom, isNew = false) => {
      setFandoms((prev) => {
        const exists = prev.some((f) => f.id === fandom.id);
        const list = exists ? prev.map((f) => (f.id === fandom.id ? fandom : f)) : [...prev, fandom];
        return list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.order - b.order);
      });
      await putOne('fandoms', fandom);
      await logActivity(
        isNew ? `Membuat universe ${fandom.name}` : `Memperbarui universe ${fandom.name}`,
        'fandom'
      );
    },
    [logActivity]
  );

  const deleteFandom = useCallback(
    async (id: string) => {
      if (id === 'original') return;
      const target = fandoms.find((f) => f.id === id);
      const prevFandomSelected = selectedFandomId === id;
      const affectedChars = allCharacters.filter((c) => c.fandomId === id);
      const orphans = affectedChars.map((c) => ({ ...c, fandomId: 'original', subCategory: '' }));
      if (orphans.length) {
        setAllCharacters((prev) => prev.map((c) => (c.fandomId === id ? { ...c, fandomId: 'original', subCategory: '' } : c)));
        await putMany('characters', orphans);
      }
      setFandoms((prev) => prev.filter((f) => f.id !== id));
      await deleteOne('fandoms', id);
      if (prevFandomSelected) setSelectedFandomIdState(null);
      if (target) {
        pushToast({
          text: `Universe ${target.name} dihapus. Karakter dipindah ke Karakter Orisinal.`,
          kind: 'info',
          undoLabel: 'Urungkan',
          onUndo: async () => {
            setFandoms((prev) =>
              [...prev, target].sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.order - b.order)
            );
            await putOne('fandoms', target);
            if (affectedChars.length) {
              const affectedMap = new Map(affectedChars.map((c) => [c.id, c]));
              setAllCharacters((prev) => prev.map((c) => affectedMap.get(c.id) || c));
              await putMany('characters', affectedChars);
            }
          },
        });
      }
    },
    [fandoms, allCharacters, selectedFandomId, pushToast]
  );

  const reorderFandoms = useCallback(async (orderedIds: string[]) => {
    const updates: Fandom[] = [];
    setFandoms((prev) => {
      const next = prev.map((f) => {
        const idx = orderedIds.indexOf(f.id);
        const u = idx === -1 ? f : { ...f, order: idx };
        updates.push(u);
        return u;
      });
      return next.sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.order - b.order);
    });
    await putMany('fandoms', updates);
  }, []);

  const saveFolder = useCallback(async (folder: CharacterFolder) => {
    setFolders((prev) => {
      const exists = prev.some((f) => f.id === folder.id);
      return exists ? prev.map((f) => (f.id === folder.id ? folder : f)) : [folder, ...prev];
    });
    await putOne('folders', folder);
  }, []);

  const deleteFolder = useCallback(
    async (id: string) => {
      const snapshot = folders.find((f) => f.id === id);
      setFolders((prev) => prev.filter((f) => f.id !== id));
      await deleteOne('folders', id);
      pushToast({
        text: snapshot ? `Folder "${snapshot.name}" dihapus.` : 'Folder dihapus.',
        kind: 'info',
        undoLabel: snapshot ? 'Urungkan' : undefined,
        onUndo: snapshot
          ? async () => {
              setFolders((prev) => (prev.some((f) => f.id === snapshot.id) ? prev : [snapshot, ...prev]));
              await putOne('folders', snapshot);
            }
          : undefined,
      });
    },
    [folders, pushToast]
  );

  const saveRelationship = useCallback(async (rel: RelationshipLink) => {
    setRelationships((prev) => {
      const exists = prev.some((r) => r.id === rel.id);
      return exists ? prev.map((r) => (r.id === rel.id ? rel : r)) : [...prev, rel];
    });
    await putOne('relationships', rel);
  }, []);

  const deleteRelationship = useCallback(
    async (id: string) => {
      const snapshot = relationships.find((r) => r.id === id);
      setRelationships((prev) => prev.filter((r) => r.id !== id));
      await deleteOne('relationships', id);
      pushToast({
        text: 'Hubungan karakter dihapus.',
        kind: 'info',
        undoLabel: snapshot ? 'Urungkan' : undefined,
        onUndo: snapshot
          ? async () => {
              setRelationships((prev) => (prev.some((r) => r.id === snapshot.id) ? prev : [...prev, snapshot]));
              await putOne('relationships', snapshot);
            }
          : undefined,
      });
    },
    [relationships, pushToast]
  );

  const saveTemplate = useCallback(async (tpl: CharacterTemplate) => {
    setTemplates((prev) => {
      const exists = prev.some((t) => t.id === tpl.id);
      return exists ? prev.map((t) => (t.id === tpl.id ? tpl : t)) : [...prev, tpl];
    });
    await putOne('templates', tpl);
  }, []);

  const deleteTemplate = useCallback(
    async (id: string) => {
      const snapshot = templates.find((t) => t.id === id);
      setTemplates((prev) => prev.filter((t) => t.id !== id));
      await deleteOne('templates', id);
      pushToast({
        text: snapshot ? `Template "${snapshot.name}" dihapus.` : 'Template dihapus.',
        kind: 'info',
        undoLabel: snapshot ? 'Urungkan' : undefined,
        onUndo: snapshot
          ? async () => {
              setTemplates((prev) => (prev.some((t) => t.id === snapshot.id) ? prev : [...prev, snapshot]));
              await putOne('templates', snapshot);
            }
          : undefined,
      });
    },
    [templates, pushToast]
  );

  const saveLineup = useCallback(async (lineup: HeightLineup) => {
    setLineups((prev) => {
      const exists = prev.some((l) => l.id === lineup.id);
      return exists ? prev.map((l) => (l.id === lineup.id ? lineup : l)) : [lineup, ...prev];
    });
    await putOne('lineups', lineup);
  }, []);

  const deleteLineup = useCallback(
    async (id: string) => {
      const snapshot = lineups.find((l) => l.id === id);
      setLineups((prev) => prev.filter((l) => l.id !== id));
      await deleteOne('lineups', id);
      pushToast({
        text: snapshot ? `Susunan "${snapshot.name}" dihapus.` : 'Susunan dihapus.',
        kind: 'info',
        undoLabel: snapshot ? 'Urungkan' : undefined,
        onUndo: snapshot
          ? async () => {
              setLineups((prev) => (prev.some((l) => l.id === snapshot.id) ? prev : [snapshot, ...prev]));
              await putOne('lineups', snapshot);
            }
          : undefined,
      });
    },
    [lineups, pushToast]
  );

  const saveHuntItem = useCallback(async (item: HuntItem) => {
    setHuntList((prev) => {
      const exists = prev.some((h) => h.id === item.id);
      return exists ? prev.map((h) => (h.id === item.id ? item : h)) : [item, ...prev];
    });
    await putOne('huntList', item);
  }, []);

  const deleteHuntItem = useCallback(
    async (id: string) => {
      const snapshot = huntList.find((h) => h.id === id);
      setHuntList((prev) => prev.filter((h) => h.id !== id));
      await deleteOne('huntList', id);
      pushToast({
        text: snapshot ? `"${snapshot.name}" dihapus dari buruan.` : 'Item buruan dihapus.',
        kind: 'info',
        undoLabel: snapshot ? 'Urungkan' : undefined,
        onUndo: snapshot
          ? async () => {
              setHuntList((prev) => (prev.some((h) => h.id === snapshot.id) ? prev : [snapshot, ...prev]));
              await putOne('huntList', snapshot);
            }
          : undefined,
      });
    },
    [huntList, pushToast]
  );

  const saveTierList = useCallback(async (tl: TierList) => {
    setTierLists((prev) => {
      const exists = prev.some((t) => t.id === tl.id);
      return exists ? prev.map((t) => (t.id === tl.id ? tl : t)) : [...prev, tl];
    });
    await putOne('tierLists', tl);
  }, []);

  const deleteTierList = useCallback(async (id: string) => {
    setTierLists((prev) => prev.filter((t) => t.id !== id));
    await deleteOne('tierLists', id);
  }, []);

  const saveDraft = useCallback(async (draft: CharacterDraft) => {
    setDrafts((prev) => {
      const exists = prev.some((d) => d.id === draft.id);
      const next = exists ? prev.map((d) => (d.id === draft.id ? draft : d)) : [draft, ...prev];
      return next.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    });
    await putOne('drafts', draft);
  }, []);

  const deleteDraft = useCallback(
    async (id: string) => {
      const snapshot = drafts.find((d) => d.id === id);
      setDrafts((prev) => prev.filter((d) => d.id !== id));
      await deleteOne('drafts', id);
      pushToast({
        text: snapshot ? `Draf "${snapshot.label}" dihapus.` : 'Draf dihapus.',
        kind: 'info',
        undoLabel: snapshot ? 'Urungkan' : undefined,
        onUndo: snapshot
          ? async () => {
              setDrafts((prev) =>
                (prev.some((d) => d.id === snapshot.id) ? prev : [snapshot, ...prev]).sort((a, b) =>
                  b.updatedAt.localeCompare(a.updatedAt)
                )
              );
              await putOne('drafts', snapshot);
            }
          : undefined,
      });
    },
    [drafts, pushToast]
  );

  const importPayload = useCallback(
    async (payload: ExportPayload, strategy: 'merge' | 'overwrite' | 'skip') => {
      // Import fandoms first
      const existingFandomIds = new Set(fandoms.map((f) => f.id));
      const newFandoms = payload.fandoms.filter((f) => !existingFandomIds.has(f.id));
      if (newFandoms.length) {
        setFandoms((prev) => [...prev, ...newFandoms]);
        await putMany('fandoms', newFandoms);
      }

      const existingById = new Map(allCharacters.map((c) => [c.id, c]));
      const existingByName = new Map(allCharacters.map((c) => [c.name.trim().toLowerCase(), c]));
      let added = 0;
      let updated = 0;
      let skipped = 0;
      const toSave: Character[] = [];

      for (const incoming of payload.characters) {
        const dup = existingById.get(incoming.id) || existingByName.get(incoming.name.trim().toLowerCase());
        if (!dup) {
          toSave.push({ ...incoming, deletedAt: null });
          added++;
        } else if (strategy === 'skip') {
          skipped++;
        } else if (strategy === 'overwrite') {
          toSave.push({ ...incoming, id: dup.id, deletedAt: null, updatedAt: new Date().toISOString() });
          updated++;
        } else {
          // merge: keep existing images if incoming empty, update text fields
          toSave.push({
            ...dup,
            ...incoming,
            id: dup.id,
            avatarUrl: incoming.avatarUrl || dup.avatarUrl,
            fullBodyUrl: incoming.fullBodyUrl || dup.fullBodyUrl,
            gallery: incoming.gallery?.length ? incoming.gallery : dup.gallery,
            tags: Array.from(new Set([...dup.tags, ...(incoming.tags || [])])),
            deletedAt: null,
            updatedAt: new Date().toISOString(),
          });
          updated++;
        }
      }

      if (toSave.length) {
        await putMany('characters', toSave);
        setAllCharacters((prev) => {
          const map = new Map(prev.map((c) => [c.id, c]));
          for (const s of toSave) map.set(s.id, s);
          return Array.from(map.values());
        });
      }

      if (payload.relationships?.length) {
        const relMap = new Map(relationships.map((r) => [r.id, r]));
        for (const r of payload.relationships) relMap.set(r.id, r);
        const relList = Array.from(relMap.values());
        setRelationships(relList);
        await putMany('relationships', relList);
      }

      if (payload.templates?.length) {
        const tplMap = new Map(templates.map((t) => [t.id, t]));
        for (const t of payload.templates) tplMap.set(t.id, t);
        const tplList = Array.from(tplMap.values());
        setTemplates(tplList);
        await putMany('templates', tplList);
      }

      await logActivity(
        `Impor selesai: ${added} baru, ${updated} diperbarui, ${skipped} dilewati`,
        'import'
      );
      return { added, updated, skipped };
    },
    [allCharacters, fandoms, relationships, templates, logActivity]
  );

  const resetAllData = useCallback(async () => {
    await Promise.all([
      clearStore('characters'),
      clearStore('fandoms'),
      clearStore('folders'),
      clearStore('relationships'),
      clearStore('templates'),
      clearStore('lineups'),
      clearStore('huntList'),
      clearStore('tierLists'),
      clearStore('activities'),
      clearStore('drafts'),
    ]);
    await Promise.all([
      putMany('fandoms', SEED_FANDOMS),
      putMany('characters', SEED_CHARACTERS),
      putMany('relationships', SEED_RELATIONSHIPS),
      putMany('folders', SEED_FOLDERS),
      putMany('templates', SEED_TEMPLATES),
      putMany('lineups', SEED_LINEUPS),
      putMany('huntList', SEED_HUNT_LIST),
      putMany('tierLists', SEED_TIER_LISTS),
      putMany('activities', SEED_ACTIVITIES),
      setKV('settings', DEFAULT_SETTINGS),
      setKV('seeded_v1', true),
    ]);
    setFandoms(SEED_FANDOMS);
    setAllCharacters(SEED_CHARACTERS);
    setRelationships(SEED_RELATIONSHIPS);
    setFolders(SEED_FOLDERS);
    setTemplates(SEED_TEMPLATES);
    setLineups(SEED_LINEUPS);
    setHuntList(SEED_HUNT_LIST);
    setTierLists(SEED_TIER_LISTS);
    setActivities(SEED_ACTIVITIES);
    setDrafts([]);
    setSettings(DEFAULT_SETTINGS);
    setSelectedCharId(null);
    setCharFlight(null);
    setSelectedFandomIdState(null);
    pushToast({ text: 'Data direset ke 3 karakter contoh awal.', kind: 'success' });
  }, [pushToast]);

  const triggerThemeWash = useCallback(
    (color: string, origin?: { x: number; y: number }) => {
      if (!settings.animationsEnabled || settings.motionIntensity === 'hemat') return;
      if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      washKeyRef.current += 1;
      const k = washKeyRef.current;
      setThemeWash({ key: k, color: color || '#0047FF', origin });
      if (washTimerRef.current) window.clearTimeout(washTimerRef.current);
      washTimerRef.current = window.setTimeout(() => {
        setThemeWash((prev) => (prev?.key === k ? null : prev));
      }, 360);
    },
    [settings.animationsEnabled, settings.motionIntensity]
  );

  const toggleThemeWithWave = useCallback(
    (origin?: { x: number; y: number }, targetMode?: AppSettings['themeMode']) => {
      const currentIsDark =
        settings.themeMode === 'dark' ||
        (settings.themeMode === 'system' &&
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches);
      const nextMode: AppSettings['themeMode'] = targetMode ?? (currentIsDark ? 'light' : 'dark');
      const nextIsDark =
        nextMode === 'dark' ||
        (nextMode === 'system' &&
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches);

      const allowMotion =
        settings.animationsEnabled &&
        settings.motionIntensity !== 'hemat' &&
        typeof window !== 'undefined' &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const ox = origin?.x ?? (typeof window !== 'undefined' ? window.innerWidth - 36 : 200);
      const oy = origin?.y ?? 28;

      const doc =
        typeof document !== 'undefined'
          ? (document as Document & {
              startViewTransition?: (cb: () => void) => {
                ready: Promise<void>;
                finished: Promise<void>;
              };
            })
          : null;

      if (allowMotion && doc && typeof doc.startViewTransition === 'function') {
        const maxRadius = Math.hypot(
          Math.max(ox, window.innerWidth - ox),
          Math.max(oy, window.innerHeight - oy)
        );
        document.documentElement.dataset.themeWave = '1';
        try {
          const transition = doc.startViewTransition(() => {
            document.documentElement.classList.toggle('dark', nextIsDark);
            flushSync(() => {
              setSettings((prev) => {
                const next = { ...prev, themeMode: nextMode };
                setKV('settings', next).catch(console.error);
                return next;
              });
            });
          });
          transition.ready
            .then(() => {
              document.documentElement.animate(
                {
                  clipPath: [
                    `circle(0px at ${ox}px ${oy}px)`,
                    `circle(${maxRadius}px at ${ox}px ${oy}px)`,
                  ],
                },
                {
                  duration: 380,
                  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                  pseudoElement: '::view-transition-new(root)',
                }
              );
            })
            .catch(() => {});
          transition.finished.finally(() => {
            delete document.documentElement.dataset.themeWave;
          });
          return;
        } catch {
          delete document.documentElement.dataset.themeWave;
        }
      }

      updateSettings({ themeMode: nextMode });
      if (allowMotion) {
        triggerThemeWash(nextIsDark ? '#14161B' : '#38BDF8', { x: ox, y: oy });
      }
    },
    [settings.themeMode, settings.animationsEnabled, settings.motionIntensity, updateSettings, triggerThemeWash]
  );

  const clearCharFlight = useCallback((key: number) => {
    setCharFlight((prev) => (prev?.key === key ? null : prev));
  }, []);

  const getScrollKey = useCallback((menu: MenuId, fandomId: string | null) => {
    return menu === 'koleksi' ? `koleksi:${fandomId ?? 'portal'}` : menu;
  }, []);

  const restoreScrollY = useCallback((y: number) => {
    if (typeof window === 'undefined') return;
    setScrollTop(y, 'instant' as ScrollBehavior);
    requestAnimationFrame(() => {
      setScrollTop(y, 'instant' as ScrollBehavior);
      requestAnimationFrame(() => {
        setScrollTop(y, 'instant' as ScrollBehavior);
      });
    });
  }, []);

  const openQuickPreview = useCallback((id: string) => {
    clearToasts();
    setCharFlight(null);
    setQuickPreviewCharId(id);
  }, [clearToasts]);

  const closeQuickPreview = useCallback(() => {
    setQuickPreviewCharId(null);
  }, []);

  const setSelectedFandomId = useCallback(
    (id: string | null) => {
      clearToasts();
      setCharFlight(null);
      if (typeof window !== 'undefined') {
        const curKey = getScrollKey('koleksi', selectedFandomId);
        scrollPositionsRef.current[curKey] = getScrollTop();
      }
      if (id && id !== selectedFandomId) {
        const fm = fandoms.find((f) => f.id === id);
        triggerThemeWash(fm?.color || '#0047FF');
      }
      setSelectedFandomIdState(id);
      const nextKey = getScrollKey('koleksi', id);
      const saved = scrollPositionsRef.current[nextKey] ?? 0;
      restoreScrollY(saved);
    },
    [selectedFandomId, fandoms, triggerThemeWash, getScrollKey, restoreScrollY, clearToasts]
  );

  const openCharacter = useCallback(
    (id: string, originRect?: RectBox | null) => {
      clearToasts();
      const wasClosed = !selectedCharId;
      if (wasClosed && typeof window !== 'undefined') {
        const curTop = getScrollTop();
        savedScrollYRef.current = curTop;
        const curKey = getScrollKey(activeMenu, selectedFandomId);
        scrollPositionsRef.current[curKey] = curTop;
      }
      setQuickPreviewCharId(null);
      const validRect =
        originRect && originRect.width > 12 && originRect.height > 12 ? originRect : null;
      if (validRect) {
        lastOriginRectsRef.current[id] = validRect;
        setCharOriginRect(validRect);
      } else if (originRect === null || wasClosed) {
        setCharOriginRect(null);
      }

      const target = allCharacters.find((c) => c.id === id);
      if (target) {
        triggerThemeWash(
          target.themeColor || '#0047FF',
          validRect
            ? { x: validRect.left + validRect.width / 2, y: validRect.top + validRect.height / 2 }
            : undefined
        );
        const allowMotion =
          settings.animationsEnabled &&
          settings.motionIntensity !== 'hemat' &&
          (typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        const art = target.fullBodyUrl || target.avatarUrl;
        if (wasClosed && validRect && art && allowMotion) {
          flightKeyRef.current += 1;
          setCharFlight({
            key: flightKeyRef.current,
            charId: id,
            src: art,
            accent: target.themeColor || '#0047FF',
            from: validRect,
            to: null,
            mode: 'open',
          });
        } else {
          setCharFlight(null);
        }
      } else {
        setCharFlight(null);
      }

      setSelectedCharId(id);
    },
    [selectedCharId, allCharacters, triggerThemeWash, settings.animationsEnabled, settings.motionIntensity, activeMenu, selectedFandomId, getScrollKey, clearToasts]
  );

  const closeCharacter = useCallback(() => {
    clearToasts();
    const closingId = selectedCharId;
    const allowMotion =
      settings.animationsEnabled &&
      settings.motionIntensity !== 'hemat' &&
      (typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    if (closingId && allowMotion && typeof document !== 'undefined') {
      const target = allCharacters.find((c) => c.id === closingId);
      const savedRect = lastOriginRectsRef.current[closingId] || charOriginRect;
      const stageEl = document.querySelector('[data-detail-hero-stage]');
      const art = target?.fullBodyUrl || target?.avatarUrl;
      if (stageEl && savedRect && art) {
        const sr = stageEl.getBoundingClientRect();
        const inView =
          savedRect.top + savedRect.height > -40 &&
          savedRect.top < window.innerHeight + 40 &&
          savedRect.left + savedRect.width > -40 &&
          savedRect.left < window.innerWidth + 40;
        if (sr.width > 16 && sr.height > 16 && inView) {
          flightKeyRef.current += 1;
          setCharFlight({
            key: flightKeyRef.current,
            charId: closingId,
            src: art,
            accent: target?.themeColor || '#0047FF',
            from: { left: sr.left, top: sr.top, width: sr.width, height: sr.height },
            to: savedRect,
            mode: 'close',
          });
        }
      }
    }

    setSelectedCharId(null);
    restoreScrollY(savedScrollYRef.current);
  }, [selectedCharId, allCharacters, charOriginRect, settings.animationsEnabled, settings.motionIntensity, restoreScrollY, clearToasts]);

  const handleSetActiveMenu = useCallback(
    (menu: MenuId) => {
      clearToasts();
      setCharFlight(null);
      if (typeof window !== 'undefined') {
        const curKey = getScrollKey(activeMenu, selectedFandomId);
        scrollPositionsRef.current[curKey] = getScrollTop();
      }

      if (menu === activeMenu) {
        if (menu === 'koleksi') {
          setSelectedFandomIdState(null); // tapping Koleksi again returns to fandom portal
          const portalSaved = scrollPositionsRef.current[getScrollKey('koleksi', null)] ?? 0;
          restoreScrollY(portalSaved);
        }
        return;
      }

      const nextSaved = scrollPositionsRef.current[getScrollKey(menu, selectedFandomId)] ?? 0;

      const orderedIds = settings.menuPreferences?.length
        ? [...settings.menuPreferences].sort((a, b) => a.order - b.order).map((p) => p.id)
        : [];
      const fromIdx = orderedIds.indexOf(activeMenu);
      const toIdx = orderedIds.indexOf(menu);
      const dir: 1 | -1 = fromIdx >= 0 && toIdx >= 0 && toIdx < fromIdx ? -1 : 1;

      const allowMotion =
        settings.animationsEnabled &&
        settings.motionIntensity !== 'hemat' &&
        (typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches);

      const applySwitch = () => {
        setNavDirection(dir);
        setActiveMenu(menu);
        if (menu !== 'tambah') {
          setEditingCharId(null);
        }
      };

      const doc = typeof document !== 'undefined'
        ? (document as Document & {
            startViewTransition?: (cb: () => void) => { finished: Promise<void> };
          })
        : null;

      const triggerCompareOverlay = (mode: 'tinggi' | 'statistik', charIds: string[]) => {
        compareKeyRef.current += 1;
        const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
        const lp = lastPointerPosRef.current;
        setCompareLoading({
          key: compareKeyRef.current,
          mode,
          charIds,
          originX: lp.x > 0 ? lp.x : vw / 2,
          originY: lp.y > 0 ? lp.y : vh * 0.85,
          whaleChanceHit: Math.random() < 0.01,
        });
      };

      const isCompareTarget = menu === 'tinggi' || menu === 'statistik';
      if (isCompareTarget) {
        triggerCompareOverlay(menu, []);
        setVtActive(false);
        applySwitch();
        restoreScrollY(nextSaved);
        return;
      }

      if (allowMotion && doc && typeof doc.startViewTransition === 'function') {
        document.documentElement.dataset.navDir = dir > 0 ? 'fwd' : 'back';
        vtSupportedRef.current = true;
        setVtActive(true);
        try {
          const vt = doc.startViewTransition(() => {
            flushSync(applySwitch);
            setScrollTop(nextSaved, 'instant' as ScrollBehavior);
          });
          vt.finished.finally(() => {
            setVtActive(false);
          });
          return;
        } catch {
          vtSupportedRef.current = false;
          setVtActive(false);
        }
      }

      setVtActive(false);
      applySwitch();
      restoreScrollY(nextSaved);
    },
    [activeMenu, selectedFandomId, settings.menuPreferences, settings.animationsEnabled, settings.motionIntensity, getScrollKey, restoreScrollY, clearToasts]
  );

  const dismissCompareLoading = useCallback(() => {
    setCompareLoading(null);
  }, []);

  const setComparePickedIds = useCallback((mode: 'tinggi' | 'statistik', ids: string[]) => {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (mode === 'tinggi') {
      setHeightPreloadIds(unique);
    } else {
      setStatPreloadIds(unique);
    }
  }, []);

  const unlockCompareEasterEgg = useCallback(async (eggId: CompareEasterEggId, silent = false) => {
    const existing = settingsRef.current.compareEasterEggs || [];
    if (existing.includes(eggId)) return;
    setSettings((prev) => {
      const cur = prev.compareEasterEggs || [];
      if (cur.includes(eggId)) return prev;
      const next: AppSettings = {
        ...prev,
        compareEasterEggs: [...cur, eggId],
        achievementsUnlockedAt: {
          ...prev.achievementsUnlockedAt,
          [eggId]: new Date().toISOString(),
        },
      };
      settingsRef.current = next;
      setKV('settings', next).catch(console.error);
      return next;
    });
    if (!silent) {
      pushToast({ text: 'Lencana rahasia terbuka!', kind: 'success' });
    }
  }, [pushToast]);

  const startEditCharacter = useCallback((id: string | null, prefill?: Partial<Character>) => {
    setEditingCharId(id);
    setWizardPrefill(prefill || null);
    setCharFlight(null);
    setSelectedCharId(null);
    setQuickPreviewCharId(null);
    handleSetActiveMenu('tambah');
  }, [handleSetActiveMenu]);

  const jumpToHeightCompare = useCallback((ids: string[]) => {
    setHeightPreloadIds(ids);
    setCharFlight(null);
    setSelectedCharId(null);
    setQuickPreviewCharId(null);
    clearToasts();
    compareKeyRef.current += 1;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
    const lp = lastPointerPosRef.current;
    setCompareLoading({
      key: compareKeyRef.current,
      mode: 'tinggi',
      charIds: ids,
      originX: lp.x > 0 ? lp.x : vw / 2,
      originY: lp.y > 0 ? lp.y : vh * 0.85,
      whaleChanceHit: Math.random() < 0.01,
    });
    setVtActive(false);
    setActiveMenu('tinggi');
  }, [clearToasts]);

  const jumpToStatCompare = useCallback((ids: string[]) => {
    setStatPreloadIds(ids);
    setCharFlight(null);
    setSelectedCharId(null);
    setQuickPreviewCharId(null);
    clearToasts();
    compareKeyRef.current += 1;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
    const lp = lastPointerPosRef.current;
    setCompareLoading({
      key: compareKeyRef.current,
      mode: 'statistik',
      charIds: ids,
      originX: lp.x > 0 ? lp.x : vw / 2,
      originY: lp.y > 0 ? lp.y : vh * 0.85,
      whaleChanceHit: Math.random() < 0.01,
    });
    setVtActive(false);
    setActiveMenu('statistik');
  }, [clearToasts]);

  const clearWizardPrefill = useCallback(() => setWizardPrefill(null), []);
  const clearHeightPreload = useCallback(() => setHeightPreloadIds([]), []);
  const clearStatPreload = useCallback(() => setStatPreloadIds([]), []);

  const mergeCharactersToFolder = useCallback(
    async (sourceId: string, targetId: string) => {
      if (!sourceId || !targetId || sourceId === targetId) return;
      const a = allCharacters.find((c) => c.id === sourceId);
      const b = allCharacters.find((c) => c.id === targetId);
      if (!a || !b) return;
      const newFolder: CharacterFolder = {
        id: uid('fold'),
        name: `${b.name.split(' ')[0]} & ${a.name.split(' ')[0]}`,
        description: `Folder gabungan dari ${b.name} dan ${a.name}`,
        color: b.themeColor || a.themeColor || '#0047FF',
        characterIds: [b.id, a.id],
        createdAt: new Date().toISOString(),
      };
      await putOne('folders', newFolder);
      setFolders((prev) => [newFolder, ...prev]);
      pushToast({ text: `Digabung jadi folder "${newFolder.name}"!`, kind: 'success' });
    },
    [allCharacters, pushToast]
  );

  const resetLayoutDefaults = useCallback(async () => {
    await updateSettings({
      menuPreferences: DEFAULT_SETTINGS.menuPreferences,
      dockSlots: [...DEFAULT_DOCK_SLOTS],
      homeShortcutOrder: [...DEFAULT_HOME_SHORTCUT_ORDER],
      characterOrder: [],
      folderOrder: [],
      nodePositions: {},
    });
    pushToast({ text: 'Tata letak menu & pintasan dikembalikan ke default.', kind: 'success' });
  }, [updateSettings, pushToast]);

  const value: AppContextValue = useMemo(
    () => ({
      ready,
      activeMenu,
      navDirection,
      vtActive,
      setActiveMenu: handleSetActiveMenu,
      selectedFandomId,
      setSelectedFandomId,
      selectedCharId,
      quickPreviewCharId,
      openQuickPreview,
      closeQuickPreview,
      charOriginRect,
      themeWash,
      triggerThemeWash,
      charFlight,
      clearCharFlight,
      openCharacter,
      closeCharacter,
      editingCharId,
      startEditCharacter,
      wizardPrefill,
      clearWizardPrefill,
      heightPreloadIds,
      jumpToHeightCompare,
      clearHeightPreload,
      statPreloadIds,
      jumpToStatCompare,
      clearStatPreload,
      compareLoading,
      dismissCompareLoading,
      setComparePickedIds,
      unlockCompareEasterEgg,
      searchOpen,
      setSearchOpen,
      characters,
      trashedCharacters,
      allCharacters,
      fandoms,
      folders,
      relationships,
      templates,
      lineups,
      huntList,
      tierLists,
      activities,
      drafts,
      settings,
      toasts,
      pushToast,
      dismissToast,
      clearToasts,
      saveCharacter,
      toggleFavorite,
      trashCharacters,
      restoreCharacter,
      deleteCharacterPermanently,
      emptyTrash,
      bulkUpdateCharacters,
      reorderFavorites,
      duplicateCharacter,
      saveFandom,
      deleteFandom,
      reorderFandoms,
      saveFolder,
      deleteFolder,
      saveRelationship,
      deleteRelationship,
      saveTemplate,
      deleteTemplate,
      saveLineup,
      deleteLineup,
      saveHuntItem,
      deleteHuntItem,
      saveTierList,
      deleteTierList,
      saveDraft,
      deleteDraft,
      updateSettings,
      toggleThemeWithWave,
      logActivity,
      importPayload,
      mergeCharactersToFolder,
      resetLayoutDefaults,
      resetAllData,
    }),
    [
      ready,
      activeMenu,
      navDirection,
      vtActive,
      handleSetActiveMenu,
      selectedFandomId,
      setSelectedFandomId,
      selectedCharId,
      quickPreviewCharId,
      openQuickPreview,
      closeQuickPreview,
      charOriginRect,
      themeWash,
      triggerThemeWash,
      charFlight,
      clearCharFlight,
      openCharacter,
      closeCharacter,
      editingCharId,
      startEditCharacter,
      wizardPrefill,
      clearWizardPrefill,
      heightPreloadIds,
      jumpToHeightCompare,
      clearHeightPreload,
      statPreloadIds,
      jumpToStatCompare,
      clearStatPreload,
      compareLoading,
      dismissCompareLoading,
      setComparePickedIds,
      unlockCompareEasterEgg,
      searchOpen,
      characters,
      trashedCharacters,
      allCharacters,
      fandoms,
      folders,
      relationships,
      templates,
      lineups,
      huntList,
      tierLists,
      activities,
      drafts,
      settings,
      toasts,
      pushToast,
      dismissToast,
      clearToasts,
      saveCharacter,
      toggleFavorite,
      trashCharacters,
      restoreCharacter,
      deleteCharacterPermanently,
      emptyTrash,
      bulkUpdateCharacters,
      reorderFavorites,
      duplicateCharacter,
      saveFandom,
      deleteFandom,
      reorderFandoms,
      saveFolder,
      deleteFolder,
      saveRelationship,
      deleteRelationship,
      saveTemplate,
      deleteTemplate,
      saveLineup,
      deleteLineup,
      saveHuntItem,
      deleteHuntItem,
      saveTierList,
      deleteTierList,
      saveDraft,
      deleteDraft,
      updateSettings,
      toggleThemeWithWave,
      logActivity,
      importPayload,
      mergeCharactersToFolder,
      resetLayoutDefaults,
      resetAllData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus dipakai di dalam AppProvider');
  return ctx;
}
