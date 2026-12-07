const DB_NAME = 'rishi_portfolio_media_db_v1';
const STORE_NAME = 'media_blobs';
const LOCAL_PORTRAIT_KEY = 'rishi_portrait_fast_v1';
const LOCAL_MEDIA_CACHE_PREFIX = 'rishi_media_item_v1:';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function getMediaFromIndexedDb(mediaId: string): Promise<string | null> {
  const db = await openMediaDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(mediaId);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveMediaToIndexedDb(mediaId: string, dataUrl: string): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(dataUrl, mediaId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function preloadAllIndexedDbMedia(mediaCache: Map<string, string>): Promise<number> {
  const db = await openMediaDb();
  if (!db) return 0;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      let loaded = 0;

      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
            if (!mediaCache.has(cursor.key)) {
              mediaCache.set(cursor.key, cursor.value);
              loaded++;
            }
          }
          cursor.continue();
        } else {
          resolve(loaded);
        }
      };
      req.onerror = () => resolve(loaded);
    } catch {
      resolve(0);
    }
  });
}

export function saveFastPortraitLocally(dataUrl: string | null): void {
  try {
    if (!dataUrl) {
      localStorage.removeItem(LOCAL_PORTRAIT_KEY);
      return;
    }
    if (dataUrl.startsWith('data:') && dataUrl.length <= 450000) {
      localStorage.setItem(LOCAL_PORTRAIT_KEY, dataUrl);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadFastPortraitLocally(): string | null {
  try {
    return localStorage.getItem(LOCAL_PORTRAIT_KEY);
  } catch {
    return null;
  }
}

export function seedLocalSmallMediaCache(mediaCache: Map<string, string>): void {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(LOCAL_MEDIA_CACHE_PREFIX)) {
        const mediaId = key.slice(LOCAL_MEDIA_CACHE_PREFIX.length);
        const val = localStorage.getItem(key);
        if (mediaId && val) {
          mediaCache.set(mediaId, val);
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
}

export function persistMediaEntryEverywhere(mediaId: string, dataUrl: string): void {
  // Always persist to IndexedDB (supports hundreds of MBs across reloads)
  void saveMediaToIndexedDb(mediaId, dataUrl);

  // Also keep small items (<160KB) in localStorage for instant frame-0 reads
  if (dataUrl.length <= 160000) {
    try {
      localStorage.setItem(`${LOCAL_MEDIA_CACHE_PREFIX}${mediaId}`, dataUrl);
    } catch {
      // If localStorage is tight, IndexedDB already holds it safely
    }
  }
}
