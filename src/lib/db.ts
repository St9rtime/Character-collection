import type {
  ActivityItem,
  AppSettings,
  Character,
  CharacterDraft,
  CharacterFolder,
  CharacterTemplate,
  Fandom,
  HeightLineup,
  HuntItem,
  RelationshipLink,
  TierList,
} from '../types';

const DB_NAME = 'koleksi-karakter-db';
const DB_VERSION = 1;

export type StoreName =
  | 'characters'
  | 'fandoms'
  | 'folders'
  | 'relationships'
  | 'templates'
  | 'lineups'
  | 'huntList'
  | 'tierLists'
  | 'activities'
  | 'drafts'
  | 'kv';

const STORES: StoreName[] = [
  'characters',
  'fandoms',
  'folders',
  'relationships',
  'templates',
  'lineups',
  'huntList',
  'tierLists',
  'activities',
  'drafts',
  'kv',
];

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: 'id' });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function wrapReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAll<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  return wrapReq<T[]>(store.getAll());
}

export async function getById<T>(storeName: StoreName, id: string): Promise<T | undefined> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  return wrapReq<T | undefined>(store.get(id));
}

export async function putOne<T extends { id: string }>(storeName: StoreName, value: T): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).put(value);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function putMany<T extends { id: string }>(storeName: StoreName, values: T[]): Promise<void> {
  if (!values.length) return;
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  for (const val of values) {
    store.put(val);
  }
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteOne(storeName: StoreName, id: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearStore(storeName: StoreName): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).clear();
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getKV<T>(key: string): Promise<T | undefined> {
  const rec = await getById<{ id: string; value: T }>('kv', key);
  return rec?.value;
}

export async function setKV<T>(key: string, value: T): Promise<void> {
  await putOne('kv', { id: key, value });
}

export interface FullDBState {
  characters: Character[];
  fandoms: Fandom[];
  folders: CharacterFolder[];
  relationships: RelationshipLink[];
  templates: CharacterTemplate[];
  lineups: HeightLineup[];
  huntList: HuntItem[];
  tierLists: TierList[];
  activities: ActivityItem[];
  drafts: CharacterDraft[];
  settings?: AppSettings;
  seeded: boolean;
}

export async function loadFullDB(): Promise<FullDBState> {
  const [
    characters,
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
    seeded,
  ] = await Promise.all([
    getAll<Character>('characters'),
    getAll<Fandom>('fandoms'),
    getAll<CharacterFolder>('folders'),
    getAll<RelationshipLink>('relationships'),
    getAll<CharacterTemplate>('templates'),
    getAll<HeightLineup>('lineups'),
    getAll<HuntItem>('huntList'),
    getAll<TierList>('tierLists'),
    getAll<ActivityItem>('activities'),
    getAll<CharacterDraft>('drafts'),
    getKV<AppSettings>('settings'),
    getKV<boolean>('seeded_v1'),
  ]);
  return {
    characters,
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
    seeded: Boolean(seeded),
  };
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
