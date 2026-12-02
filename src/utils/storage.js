/**
 * Thakshila College - Gampaha | Lightweight Browser Storage Utility
 * ---------------------------------------------------------------------
 * Cloud Firestore is now the primary, real-time source of truth across
 * all devices. Browser storage is kept strictly minimal (no IndexedDB
 * temp bloat or stale offline caches).
 */

const LEGACY_TEMP_KEYS = [
  'tcg_settings_offline',
  'tcg_news_offline',
  'tcg_sports_offline',
  'tcg_diary_offline',
  'tcg_principals_offline',
  'tcg_resources_offline',
  'tcg_productivity_photos_offline',
  'tcg_deleted_news_ids',
  'tcg_deleted_sports_ids',
  'tcg_deleted_diary_ids',
  'tcg_deleted_principals_ids',
  'tcg_deleted_resource_ids',
  'tcg_deleted_productivity_photo_ids'
];

const LEGACY_IDB_NAME = 'tcg_school_web_portal_db';

/**
 * Clean up legacy local/IndexedDB temp caches when Cloud Firestore is active
 * so the device stores minimal temp files and never serves stale local data.
 */
export function purgeLegacyBrowserTempStorage() {
  if (typeof window === 'undefined') return;
  try {
    LEGACY_TEMP_KEYS.forEach((key) => {
      try {
        localStorage.removeItem(key);
      } catch {}
    });
  } catch {}

  try {
    if (window.indexedDB && typeof window.indexedDB.deleteDatabase === 'function') {
      window.indexedDB.deleteDatabase(LEGACY_IDB_NAME);
    }
  } catch {}
}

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

export function setLocalItem(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues for lightweight prefs
  }
}
