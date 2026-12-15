export interface Store<T> {
  get(key: string): Promise<T | undefined>;
  set(key: string, value: T): Promise<void>;
  clear(): Promise<void>;
}

interface Entry<T> {
  key: string;
  at: number;
  value: T;
}

const DB_NAME = "entreprises-map";
const MEMORY_ENTRIES = 2000;
const DB_VERSION = 1;
const STORES = ["pages"] as const;
export type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  dbPromise ??= new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      for (const name of STORES) if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
  return dbPromise;
}

const done = <R>(req: IDBRequest<R>) =>
  new Promise<R>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

export function createStore<T>(name: StoreName, ttlMs: number, now: () => number = Date.now): Store<T> {
  const memory = new Map<string, Entry<T>>();
  const remember = (e: Entry<T>) => {
    memory.delete(e.key);
    memory.set(e.key, e);
    if (memory.size > MEMORY_ENTRIES) memory.delete(memory.keys().next().value!);
  };
  const fresh = (e: Entry<T> | undefined) => (e && now() - e.at < ttlMs ? e : undefined);
  let purged = false;

  const purge = async (db: IDBDatabase) => {
    if (purged) return;
    purged = true;
    const store = db.transaction(name, "readwrite").objectStore(name);
    const cursorReq = store.openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (!cursor) return;
      if (!fresh(cursor.value as Entry<T>)) cursor.delete();
      cursor.continue();
    };
  };

  return {
    async get(key) {
      const hit = fresh(memory.get(key));
      if (hit) return hit.value;
      const db = await openDb();
      if (!db) return undefined;
      try {
        void purge(db);
        const e = fresh(await done<Entry<T> | undefined>(db.transaction(name).objectStore(name).get(key)));
        if (e) remember(e);
        return e?.value;
      } catch {
        return undefined;
      }
    },
    async set(key, value) {
      const e: Entry<T> = { key, at: now(), value };
      remember(e);
      const db = await openDb();
      if (!db) return;
      try {
        await done(db.transaction(name, "readwrite").objectStore(name).put(e));
      } catch {
        return;
      }
    },
    async clear() {
      memory.clear();
      const db = await openDb();
      if (!db) return;
      try {
        await done(db.transaction(name, "readwrite").objectStore(name).clear());
      } catch {
        return;
      }
    },
  };
}
