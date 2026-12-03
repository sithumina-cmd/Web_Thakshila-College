import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  increment
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import {
  DEFAULT_SCHOOL_CONFIG,
  DEFAULT_PAST_PRINCIPALS,
  INITIAL_RESOURCES
} from '../config';

const COLLECTIONS = {
  CONFIG: 'portal_config',
  MEDIA: 'portal_media',
  NEWS: 'portal_news',
  SPORTS: 'portal_sports',
  DIARY: 'portal_diary',
  PRINCIPALS: 'portal_principals',
  PRODUCTIVITY_PHOTOS: 'portal_productivity_photos',
  RESOURCES: 'portal_resources'
};

const SETTINGS_MEDIA_FIELDS = [
  'heroImage',
  'schoolLogo',
  'productivityLogo',
  'flagImage',
  'aboutIntroImage',
  'principalMessageImage',
  'historyImage',
  'firstPrincipalImage',
  'achievementsImage'
];

const MEDIA_REF_PREFIX = '__cloud_media__:';

let seedPromise = null;

/**
 * Strip undefined values before writing to Firestore (Firestore rejects undefined).
 */
function cleanForFirestore(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(cleanForFirestore);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = typeof v === 'object' && v !== null ? cleanForFirestore(v) : v;
    }
  }
  return out;
}

/**
 * Check if Firestore has been initialized once; if brand-new & empty,
 * seed default school settings, principals, gallery photos, and starter E-Library metadata once.
 * Because meta.seeded is set to true in Firestore, deleted items NEVER resurrect afterward!
 */
export async function ensureCloudSeeded() {
  if (!isFirebaseConfigured() || !db) return false;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const metaRef = doc(db, COLLECTIONS.CONFIG, 'meta');
      const metaSnap = await getDoc(metaRef);
      if (metaSnap.exists() && metaSnap.data()?.seeded) {
        return true;
      }

      const settingsRef = doc(db, COLLECTIONS.CONFIG, 'settings');
      const settingsSnap = await getDoc(settingsRef);

      const batch = writeBatch(db);

      if (!settingsSnap.exists()) {
        const {
          pastPrincipals: _omitPrincipals,
          productivityPhotos: _omitPhotos,
          ...baseSettings
        } = DEFAULT_SCHOOL_CONFIG;
        batch.set(settingsRef, cleanForFirestore({
          ...baseSettings,
          updatedAt: new Date().toISOString()
        }));
      }

      const principalsSnap = await getDocs(collection(db, COLLECTIONS.PRINCIPALS));
      if (principalsSnap.empty) {
        DEFAULT_PAST_PRINCIPALS.forEach((p, idx) => {
          const id = String(p.id || `p${idx + 1}`);
          batch.set(
            doc(db, COLLECTIONS.PRINCIPALS, id),
            cleanForFirestore({ ...p, id, order: p.order ?? idx + 1 })
          );
        });
      }

      const photosSnap = await getDocs(collection(db, COLLECTIONS.PRODUCTIVITY_PHOTOS));
      if (photosSnap.empty) {
        (DEFAULT_SCHOOL_CONFIG.productivityPhotos || []).forEach((photo, idx) => {
          const id = String(photo.id || `prod-photo-${idx + 1}`);
          batch.set(
            doc(db, COLLECTIONS.PRODUCTIVITY_PHOTOS, id),
            cleanForFirestore({ ...photo, id, order: idx })
          );
        });
      }

      const resourcesSnap = await getDocs(collection(db, COLLECTIONS.RESOURCES));
      if (resourcesSnap.empty) {
        INITIAL_RESOURCES.forEach((resItem) => {
          const id = String(resItem.id);
          batch.set(
            doc(db, COLLECTIONS.RESOURCES, id),
            cleanForFirestore({ ...resItem, id })
          );
        });
      }

      batch.set(metaRef, {
        seeded: true,
        seededAt: new Date().toISOString()
      });

      await batch.commit();
      return true;
    } catch (err) {
      console.warn('[CloudDB] Initial seed skipped or failed:', err?.message || err);
      seedPromise = null;
      return false;
    }
  })();

  return seedPromise;
}

/**
 * Subscribe in real time to Settings + offloaded Media + Productivity Photos + Past Principals
 */
export function subscribeCloudCore({
  onSettings,
  onPrincipals,
  onProductivityPhotos,
  onReady,
  onError
}) {
  if (!isFirebaseConfigured() || !db) {
    if (onReady) onReady();
    return () => {};
  }

  let latestRawSettings = {};
  let latestMediaMap = {};
  let hasSettingsSnap = false;
  let hasMediaSnap = false;
  let hasPrincipalsSnap = false;
  let hasProdPhotosSnap = false;
  let readyNotified = false;

  const checkCoreReady = () => {
    if (
      !readyNotified &&
      hasSettingsSnap &&
      hasMediaSnap &&
      hasPrincipalsSnap &&
      hasProdPhotosSnap
    ) {
      readyNotified = true;
      if (onReady) onReady();
    }
  };

  const emitCombinedSettings = () => {
    if (!hasSettingsSnap || !hasMediaSnap) return;
    const resolved = { ...DEFAULT_SCHOOL_CONFIG, ...latestRawSettings };
    for (const field of SETTINGS_MEDIA_FIELDS) {
      const val = resolved[field];
      if (typeof val === 'string' && val.startsWith(MEDIA_REF_PREFIX)) {
        const mediaId = val.slice(MEDIA_REF_PREFIX.length);
        resolved[field] = latestMediaMap[mediaId] || DEFAULT_SCHOOL_CONFIG[field] || '';
      }
    }
    delete resolved.pastPrincipals;
    delete resolved.productivityPhotos;
    onSettings(resolved);
    checkCoreReady();
  };

  const unsubSettings = onSnapshot(
    doc(db, COLLECTIONS.CONFIG, 'settings'),
    (snap) => {
      if (snap.exists()) {
        latestRawSettings = snap.data() || {};
        hasSettingsSnap = true;
        emitCombinedSettings();
      } else {
        ensureCloudSeeded().finally(() => {
          if (!hasSettingsSnap) {
            hasSettingsSnap = true;
            emitCombinedSettings();
          }
        });
      }
    },
    (err) => {
      hasSettingsSnap = true;
      emitCombinedSettings();
      if (onError) onError(err);
    }
  );

  const unsubMedia = onSnapshot(
    collection(db, COLLECTIONS.MEDIA),
    (snap) => {
      const nextMap = {};
      snap.forEach((d) => {
        const data = d.data();
        if (data && data.url) nextMap[d.id] = data.url;
      });
      latestMediaMap = nextMap;
      hasMediaSnap = true;
      emitCombinedSettings();
    },
    (err) => {
      hasMediaSnap = true;
      emitCombinedSettings();
      if (onError) onError(err);
    }
  );

  const unsubPrincipals = onSnapshot(
    collection(db, COLLECTIONS.PRINCIPALS),
    (snap) => {
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => (a.order || 0) - (b.order || 0));
      hasPrincipalsSnap = true;
      onPrincipals(list);
      checkCoreReady();
    },
    (err) => {
      hasPrincipalsSnap = true;
      checkCoreReady();
      if (onError) onError(err);
    }
  );

  const unsubProdPhotos = onSnapshot(
    collection(db, COLLECTIONS.PRODUCTIVITY_PHOTOS),
    (snap) => {
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      hasProdPhotosSnap = true;
      onProductivityPhotos(list);
      checkCoreReady();
    },
    (err) => {
      hasProdPhotosSnap = true;
      checkCoreReady();
      if (onError) onError(err);
    }
  );

  return () => {
    unsubSettings();
    unsubMedia();
    unsubPrincipals();
    unsubProdPhotos();
  };
}

/**
 * Subscribe in real time to a Firestore collection (News, Sports, Diary, Resources)
 */
export function subscribeCloudCollection(collectionName, onData, onError) {
  if (!isFirebaseConfigured() || !db) return () => {};
  return onSnapshot(
    collection(db, collectionName),
    (snap) => {
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      onData(list);
    },
    (err) => onError && onError(err)
  );
}

/**
 * Save settings to Firestore (automatically offloading heavy images to portal_media
 * and syncing portal_productivity_photos & portal_principals collections when edited).
 */
export async function saveCloudSettings(updatedFields) {
  if (!isFirebaseConfigured() || !db) {
    throw new Error('Firebase is not configured.');
  }

  const { pastPrincipals, productivityPhotos, ...scalarFields } = updatedFields || {};
  const batch = writeBatch(db);
  const cleanedSettingsPatch = {};

  for (const [key, val] of Object.entries(scalarFields)) {
    if (key === 'success' || key === 'settings' || val === undefined) continue;

    if (
      SETTINGS_MEDIA_FIELDS.includes(key) &&
      typeof val === 'string' &&
      val.startsWith('data:') &&
      val.length > 80000
    ) {
      batch.set(doc(db, COLLECTIONS.MEDIA, key), {
        url: val,
        updatedAt: new Date().toISOString()
      });
      cleanedSettingsPatch[key] = `${MEDIA_REF_PREFIX}${key}`;
    } else {
      cleanedSettingsPatch[key] = cleanForFirestore(val);
    }
  }

  cleanedSettingsPatch.updatedAt = new Date().toISOString();

  batch.set(
    doc(db, COLLECTIONS.CONFIG, 'settings'),
    cleanedSettingsPatch,
    { merge: true }
  );

  // Sync Productivity Victory Photo Gallery collection if included
  if (Array.isArray(productivityPhotos)) {
    const existingSnap = await getDocs(collection(db, COLLECTIONS.PRODUCTIVITY_PHOTOS));
    const keepIds = new Set();
    productivityPhotos.forEach((photo, idx) => {
      const id = String(photo.id || `prod-photo-${Date.now()}-${idx}`);
      keepIds.add(id);
      batch.set(
        doc(db, COLLECTIONS.PRODUCTIVITY_PHOTOS, id),
        cleanForFirestore({ ...photo, id, order: idx })
      );
    });
    existingSnap.forEach((existingDoc) => {
      if (!keepIds.has(existingDoc.id)) {
        batch.delete(existingDoc.ref);
      }
    });
  }

  // Sync Past Principals collection if included
  if (Array.isArray(pastPrincipals)) {
    const existingSnap = await getDocs(collection(db, COLLECTIONS.PRINCIPALS));
    const keepIds = new Set();
    pastPrincipals.forEach((p, idx) => {
      const id = String(p.id || `principal-${Date.now()}-${idx}`);
      keepIds.add(id);
      batch.set(
        doc(db, COLLECTIONS.PRINCIPALS, id),
        cleanForFirestore({ ...p, id, order: p.order ?? idx + 1 })
      );
    });
    existingSnap.forEach((existingDoc) => {
      if (!keepIds.has(existingDoc.id)) {
        batch.delete(existingDoc.ref);
      }
    });
  }

  batch.set(
    doc(db, COLLECTIONS.CONFIG, 'meta'),
    { seeded: true, updatedAt: new Date().toISOString() },
    { merge: true }
  );

  await batch.commit();
}

export async function saveCloudPrincipalsList(list) {
  if (!isFirebaseConfigured() || !db) throw new Error('Firebase is not configured.');
  const batch = writeBatch(db);
  const existingSnap = await getDocs(collection(db, COLLECTIONS.PRINCIPALS));
  const keepIds = new Set();

  (list || []).forEach((p, idx) => {
    const id = String(p.id || `principal-${Date.now()}-${idx}`);
    keepIds.add(id);
    batch.set(
      doc(db, COLLECTIONS.PRINCIPALS, id),
      cleanForFirestore({ ...p, id, order: p.order ?? idx + 1 })
    );
  });

  existingSnap.forEach((existingDoc) => {
    if (!keepIds.has(existingDoc.id)) {
      batch.delete(existingDoc.ref);
    }
  });

  await batch.commit();
}

export async function saveCloudEntity(collectionName, item) {
  if (!isFirebaseConfigured() || !db) throw new Error('Firebase is not configured.');
  const id = String(item.id);
  await setDoc(
    doc(db, collectionName, id),
    cleanForFirestore({ ...item, id }),
    { merge: true }
  );
}

export async function deleteCloudEntity(collectionName, id) {
  if (!isFirebaseConfigured() || !db) throw new Error('Firebase is not configured.');
  await deleteDoc(doc(db, collectionName, String(id)));
}

export async function incrementCloudCounter(collectionName, id, fieldName, delta = 1) {
  if (!isFirebaseConfigured() || !db) return;
  try {
    await updateDoc(doc(db, collectionName, String(id)), {
      [fieldName]: increment(delta)
    });
  } catch {
    // Ignore counter failure if doc doesn't exist
  }
}

export { COLLECTIONS };
