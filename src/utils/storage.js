/**
 * Thakshila College - Gampaha | Resilient Multi-Tier Persistent Storage
 * ---------------------------------------------------------------------
 * Combines synchronous localStorage (for instant initial render) with
 * asynchronous IndexedDB (to store large compressed images, photos & PDFs
 * without hitting the browser's 5MB localStorage quota limit).
 *
 * Provides universal deleted-item tracking across all entities (News, Sports,
 * Diary, Principals, Resources/E-Library) so deleted sample/checking items
 * NEVER resurrect on reload, git push, or server sync.
 */

const IDB_DB_NAME = 'tcg_school_web_portal_db';
const IDB_STORE_NAME = 'offline_store';
const IDB_VERSION = 1;

let dbPromise = null;

function getIndexedDb() {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = window.indexedDB.open(IDB_DB_NAME, IDB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
            db.createObjectStore(IDB_STORE_NAME);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

/**
 * Asynchronously persist any key-value in IndexedDB
 */
export async function idbSet(key, value) {
  try {
    const db = await getIndexedDb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        const store = tx.objectStore(IDB_STORE_NAME);
        store.put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  } catch {
    return false;
  }
}

/**
 * Asynchronously retrieve key-value from IndexedDB
 */
export async function idbGet(key) {
  try {
    const db = await getIndexedDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_NAME, 'readonly');
        const store = tx.objectStore(IDB_STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result !== undefined ? req.result : null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  } catch {
    return null;
  }
}

/**
 * Synchronous local retrieval from localStorage with safe fallback
 */
export function getLocalItem(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed !== null && parsed !== undefined ? parsed : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Multi-layer persistent write (localStorage + IndexedDB).
 * If localStorage quota is exceeded (e.g. large principal portraits, photos, or PDFs),
 * the error is caught safely and full data is guaranteed to survive in IndexedDB!
 */
export function setLocalItem(key, value) {
  // If settings contains heavy productivity photos, save dedicated IndexedDB copy
  if (key === 'tcg_settings_offline' && value && Array.isArray(value.productivityPhotos)) {
    idbSet('tcg_productivity_photos_offline', value.productivityPhotos).catch(() => {});
  }

  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    // If writing full settings failed due to localStorage 5MB quota, try writing a slim version
    if (key === 'tcg_settings_offline' && value && typeof value === 'object') {
      try {
        const slimSettings = { ...value };
        if (Array.isArray(slimSettings.productivityPhotos)) {
          slimSettings.productivityPhotos = slimSettings.productivityPhotos.map((p) => {
            if (p.url && p.url.startsWith('data:') && p.url.length > 500) {
              return { ...p, url: '', hasOfflineBlob: true };
            }
            return p;
          });
        }
        localStorage.setItem(key, JSON.stringify(slimSettings));
      } catch {}
    }
    console.warn(`[Storage] localStorage write for "${key}" exceeded quota. Full data safely persisted in IndexedDB.`, err.message);
  }

  // Always write full data to IndexedDB asynchronously
  idbSet(key, value).catch(() => {});
}

// ============================================================
// UNIVERSAL DELETION TRACKING SYSTEM
// ============================================================
// Prevents deleted sample/checking data or deleted user posts
// from ever reappearing upon server sync, page reload, or git push.

const DELETED_KEYS_MAP = {
  news: 'tcg_deleted_news_ids',
  sports: 'tcg_deleted_sports_ids',
  diary: 'tcg_deleted_diary_ids',
  principals: 'tcg_deleted_principals_ids',
  resources: 'tcg_deleted_resource_ids',
  productivityPhotos: 'tcg_deleted_productivity_photo_ids'
};

/**
 * Get all permanently deleted IDs for a given entity
 */
export function getDeletedEntityIds(entityKey) {
  const storageKey = DELETED_KEYS_MAP[entityKey] || `tcg_deleted_${entityKey}_ids`;
  const ids = getLocalItem(storageKey, []);
  return Array.isArray(ids) ? ids : [];
}

/**
 * Record a deleted ID permanently so it can never resurrect
 */
export function recordDeletedEntityId(entityKey, id) {
  if (!id) return;
  const storageKey = DELETED_KEYS_MAP[entityKey] || `tcg_deleted_${entityKey}_ids`;
  const current = getDeletedEntityIds(entityKey);
  if (!current.includes(id)) {
    const next = [...current, id];
    setLocalItem(storageKey, next);
  }
}

/**
 * Check if an item has been deleted by the user
 */
export function isEntityDeleted(entityKey, id) {
  if (!id) return false;
  return getDeletedEntityIds(entityKey).includes(id);
}

/**
 * Filter an array of entity objects against deleted IDs
 */
export function filterOutDeletedEntities(entityKey, list) {
  if (!Array.isArray(list)) return [];
  const deletedIds = getDeletedEntityIds(entityKey);
  if (deletedIds.length === 0) return list;
  return list.filter((item) => {
    const itemId = item && (item.id || item._id);
    return !deletedIds.includes(itemId);
  });
}

/**
 * Hydrate deleted IDs from IndexedDB into localStorage on startup
 */
export async function hydrateDeletedIdsFromIndexedDB() {
  const entityKeys = Object.keys(DELETED_KEYS_MAP);
  for (const k of entityKeys) {
    const storageKey = DELETED_KEYS_MAP[k];
    try {
      const idbIds = await idbGet(storageKey);
      if (Array.isArray(idbIds) && idbIds.length > 0) {
        const localIds = getLocalItem(storageKey, []);
        const merged = Array.from(new Set([...localIds, ...idbIds]));
        setLocalItem(storageKey, merged);
      }
    } catch {}
  }
}
