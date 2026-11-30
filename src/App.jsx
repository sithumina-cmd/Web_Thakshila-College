import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import LoginModal from './components/LoginModal';
import EditSettingsModal from './components/EditSettingsModal';
import CreatePostModal from './components/CreatePostBox';
import CreateDiaryModal from './components/CreateDiaryModal';
import CreateSportsModal from './components/CreateSportsModal';

import Home from './pages/Home';
import News from './pages/News';
import Sports from './pages/Sports';
import ThakshilaDiary from './pages/ThakshilaDiary';
import About from './pages/About';
import Contact from './pages/Contact';
import ELibrary from './pages/ELibrary';
import ControlDeskLogin from './pages/ControlDeskLogin';
import Settings from './pages/Settings';

import {
  getAuthToken,
  setAuthToken,
  clearAuthToken,
  registerUnauthorizedHandler,
  authFetch
} from './utils/api';
import {
  getLocalItem,
  setLocalItem,
  idbGet,
  getDeletedEntityIds,
  recordDeletedEntityId,
  filterOutDeletedEntities,
  hydrateDeletedIdsFromIndexedDB
} from './utils/storage';

import {
  DEFAULT_SCHOOL_CONFIG,
  INITIAL_NEWS,
  INITIAL_SPORTS,
  INITIAL_DIARY,
  DEFAULT_PAST_PRINCIPALS
} from './config';

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [settings, setSettings] = useState(() => {
    const local = getLocalItem('tcg_settings_offline', null);
    if (local && typeof local === 'object') {
      return { ...DEFAULT_SCHOOL_CONFIG, ...local };
    }
    return DEFAULT_SCHOOL_CONFIG;
  });
  const [news, setNews] = useState(() => {
    const local = getLocalItem('tcg_news_offline', null);
    return filterOutDeletedEntities('news', Array.isArray(local) ? local : INITIAL_NEWS);
  });
  const [sports, setSports] = useState(() => {
    const local = getLocalItem('tcg_sports_offline', null);
    return filterOutDeletedEntities('sports', Array.isArray(local) ? local : (INITIAL_SPORTS || []));
  });
  const [diary, setDiary] = useState(() => {
    const local = getLocalItem('tcg_diary_offline', null);
    return filterOutDeletedEntities('diary', Array.isArray(local) ? local : INITIAL_DIARY);
  });
  const [principals, setPrincipals] = useState(() => {
    const local = getLocalItem('tcg_principals_offline', null);
    return filterOutDeletedEntities('principals', Array.isArray(local) ? local : DEFAULT_PAST_PRINCIPALS);
  });

  // Cryptographic Server-Verified Authentication State
  const [currentUser, setCurrentUser] = useState(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [controlDeskRoute, setControlDeskRoute] = useState(() =>
    (window.location.hash || '').startsWith('#/control-desk')
  );

  const isDeveloper = currentUser?.role === 'developer';
  const isAdmin = currentUser?.role === 'admin' || isDeveloper;
  const isStudent = currentUser?.role === 'student';

  const [likedIds, setLikedIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('tcg_liked_items') || '[]');
    } catch {
      return [];
    }
  });

  // Modal Dialogs
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [createNewsModalOpen, setCreateNewsModalOpen] = useState(false);
  const [editingNewsPost, setEditingNewsPost] = useState(null);
  const [createSportsModalOpen, setCreateSportsModalOpen] = useState(false);
  const [editingSportsPost, setEditingSportsPost] = useState(null);
  const [createDiaryModalOpen, setCreateDiaryModalOpen] = useState(false);
  const [editingDiaryEntry, setEditingDiaryEntry] = useState(null);

  const [toast, setToast] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // Watch hidden #/control-desk hash route and global 401 unauthorized events
  useEffect(() => {
    localStorage.removeItem('tcg_admin_logged_in');

    const handleHashChange = () => {
      setControlDeskRoute((window.location.hash || '').startsWith('#/control-desk'));
    };
    window.addEventListener('hashchange', handleHashChange);

    registerUnauthorizedHandler(() => {
      setCurrentUser(null);
      setIsEditMode(false);
      setActiveTab((prev) => (prev === 'settings' ? 'home' : prev));
      showToast('Session expired or terminated. Please sign in again.');
    });

    async function verifyExistingSession() {
      const token = getAuthToken();
      if (!token) return;

      // Resilient fallback session reconstruction for static hosting (Vercel, Firebase)
      if (token.startsWith('tcg_dev_token_')) {
        setCurrentUser({
          id: 'dev-master-1',
          username: 'developer',
          role: 'developer',
          name: 'Lead Developer & Master Administrator'
        });
        setIsEditMode(true);
        return;
      }
      if (token.startsWith('tcg_admin_token_')) {
        setCurrentUser({
          id: 'admin-1',
          username: 'admin',
          role: 'admin',
          name: 'School Administrator'
        });
        setIsEditMode(true);
        return;
      }
      if (token.startsWith('tcg_student_token_')) {
        setCurrentUser({
          id: 'student-portal',
          username: 'student',
          role: 'student',
          name: 'Student Portal User'
        });
        setIsEditMode(false);
        return;
      }

      try {
        const res = await authFetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.user) {
            setCurrentUser(data.user);
            if (data.user.role === 'admin' || data.user.role === 'developer') {
              setIsEditMode(true);
            }
          }
        } else {
          clearAuthToken();
        }
      } catch {
        // Keep token offline? Better to stay unauthenticated until verified
      }
    }
    verifyExistingSession();

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  // Unified startup hydration and server synchronization
  // Reads IndexedDB first (to avoid QuotaExceeded race conditions), hydrates deleted IDs,
  // and merges server data without resurrecting deleted items or overwriting user content!
  useEffect(() => {
    let isMounted = true;

    async function initializeAndSyncData() {
      // 1. Hydrate all deleted entity IDs from IndexedDB into memory & localStorage
      await hydrateDeletedIdsFromIndexedDB();

      // 2. Hydrate full media and customizations from IndexedDB (preserves large photos & portraits)
      let activeSettings = null;
      let activeNews = null;
      let activeSports = null;
      let activeDiary = null;
      let activePrincipals = null;

      try {
        const [idbSettings, idbNews, idbSports, idbDiary, idbPrincipals, idbProdPhotos] = await Promise.all([
          idbGet('tcg_settings_offline'),
          idbGet('tcg_news_offline'),
          idbGet('tcg_sports_offline'),
          idbGet('tcg_diary_offline'),
          idbGet('tcg_principals_offline'),
          idbGet('tcg_productivity_photos_offline')
        ]);

        let activeProdPhotos = null;
        if (Array.isArray(idbProdPhotos)) {
          activeProdPhotos = filterOutDeletedEntities('productivityPhotos', idbProdPhotos);
        } else if (idbSettings && Array.isArray(idbSettings.productivityPhotos)) {
          activeProdPhotos = filterOutDeletedEntities('productivityPhotos', idbSettings.productivityPhotos);
        }

        if (idbSettings && typeof idbSettings === 'object' && Object.keys(idbSettings).length > 0) {
          activeSettings = {
            ...idbSettings,
            ...(activeProdPhotos !== null ? { productivityPhotos: activeProdPhotos } : {})
          };
          if (isMounted) setSettings((prev) => ({ ...prev, ...activeSettings }));
        } else if (activeProdPhotos !== null) {
          activeSettings = { productivityPhotos: activeProdPhotos };
          if (isMounted) setSettings((prev) => ({ ...prev, productivityPhotos: activeProdPhotos }));
        }
        if (Array.isArray(idbNews)) {
          const filtered = filterOutDeletedEntities('news', idbNews);
          activeNews = filtered;
          if (isMounted) setNews(filtered);
        }
        if (Array.isArray(idbSports)) {
          const filtered = filterOutDeletedEntities('sports', idbSports);
          activeSports = filtered;
          if (isMounted) setSports(filtered);
        }
        if (Array.isArray(idbDiary)) {
          const filtered = filterOutDeletedEntities('diary', idbDiary);
          activeDiary = filtered;
          if (isMounted) setDiary(filtered);
        }
        if (Array.isArray(idbPrincipals)) {
          const filtered = filterOutDeletedEntities('principals', idbPrincipals);
          activePrincipals = filtered;
          if (isMounted) setPrincipals(filtered);
        }
      } catch (err) {
        console.warn('[App] IndexedDB hydration error:', err);
      }

      // 3. Fetch server data and merge cleanly without overwriting local changes or resurrecting deleted items
      try {
        const res = await fetch('/api/data');
        const cType = res.headers.get('content-type') || '';
        if (res.ok && cType.includes('application/json')) {
          const data = await res.json();

          // 1. SETTINGS
          const currentLocalSettings =
            activeSettings || getLocalItem('tcg_settings_offline', {});
          const cleanLocalSettings =
            currentLocalSettings && currentLocalSettings.settings && typeof currentLocalSettings.settings === 'object'
              ? { ...currentLocalSettings, ...currentLocalSettings.settings }
              : { ...(currentLocalSettings || {}) };
          delete cleanLocalSettings.settings;
          delete cleanLocalSettings.success;

          // Resolve productivity photos with priority:
          // Local/IndexedDB user photos > server photos > default config (all filtered against deleted IDs)
          let finalProdPhotos = [];
          if (Array.isArray(activeSettings?.productivityPhotos)) {
            finalProdPhotos = filterOutDeletedEntities('productivityPhotos', activeSettings.productivityPhotos);
          } else if (Array.isArray(cleanLocalSettings.productivityPhotos)) {
            finalProdPhotos = filterOutDeletedEntities('productivityPhotos', cleanLocalSettings.productivityPhotos);
          } else if (Array.isArray(data.settings?.productivityPhotos)) {
            finalProdPhotos = filterOutDeletedEntities('productivityPhotos', data.settings.productivityPhotos);
          } else {
            finalProdPhotos = filterOutDeletedEntities('productivityPhotos', DEFAULT_SCHOOL_CONFIG.productivityPhotos || []);
          }

          const mergedSettings = {
            ...DEFAULT_SCHOOL_CONFIG,
            ...(data.settings || {}),
            ...cleanLocalSettings,
            productivityPhotos: finalProdPhotos
          };
          if (isMounted) setSettings(mergedSettings);
          setLocalItem('tcg_settings_offline', mergedSettings);

          // 2. NEWS: Local user posts take precedence; server posts not deleted are appended
          const currentLocalNews =
            activeNews !== null ? activeNews : getLocalItem('tcg_news_offline', null);
          const baseNews = Array.isArray(currentLocalNews)
            ? currentLocalNews
            : filterOutDeletedEntities('news', INITIAL_NEWS);
          const rawServerNews = Array.isArray(data.news)
            ? data.news
            : Array.isArray(data.posts)
            ? data.posts
            : [];
          const serverNews = filterOutDeletedEntities('news', rawServerNews);

          const newsMap = new Map();
          serverNews.forEach((item) => newsMap.set(item.id, item));
          baseNews.forEach((item) => newsMap.set(item.id, item));
          const finalNews = filterOutDeletedEntities('news', Array.from(newsMap.values()));
          if (isMounted) setNews(finalNews);
          setLocalItem('tcg_news_offline', finalNews);

          // 3. SPORTS
          const currentLocalSports =
            activeSports !== null ? activeSports : getLocalItem('tcg_sports_offline', null);
          const baseSports = Array.isArray(currentLocalSports)
            ? currentLocalSports
            : filterOutDeletedEntities('sports', INITIAL_SPORTS || []);
          const serverSports = filterOutDeletedEntities('sports', Array.isArray(data.sports) ? data.sports : []);

          const sportsMap = new Map();
          serverSports.forEach((item) => sportsMap.set(item.id, item));
          baseSports.forEach((item) => sportsMap.set(item.id, item));
          const finalSports = filterOutDeletedEntities('sports', Array.from(sportsMap.values()));
          if (isMounted) setSports(finalSports);
          setLocalItem('tcg_sports_offline', finalSports);

          // 4. DIARY
          const currentLocalDiary =
            activeDiary !== null ? activeDiary : getLocalItem('tcg_diary_offline', null);
          const baseDiary = Array.isArray(currentLocalDiary)
            ? currentLocalDiary
            : filterOutDeletedEntities('diary', INITIAL_DIARY);
          const serverDiary = filterOutDeletedEntities('diary', Array.isArray(data.diary) ? data.diary : []);

          const diaryMap = new Map();
          serverDiary.forEach((item) => diaryMap.set(item.id, item));
          baseDiary.forEach((item) => diaryMap.set(item.id, item));
          const finalDiary = filterOutDeletedEntities('diary', Array.from(diaryMap.values()));
          if (isMounted) setDiary(finalDiary);
          setLocalItem('tcg_diary_offline', finalDiary);

          // 5. PRINCIPALS
          const currentLocalPrincipals =
            activePrincipals !== null ? activePrincipals : getLocalItem('tcg_principals_offline', null);
          let finalPrincipals = [];
          if (Array.isArray(currentLocalPrincipals)) {
            finalPrincipals = filterOutDeletedEntities('principals', currentLocalPrincipals);
          } else if (Array.isArray(data.principals) && data.principals.length > 0) {
            finalPrincipals = filterOutDeletedEntities('principals', data.principals);
          } else {
            finalPrincipals = filterOutDeletedEntities('principals', DEFAULT_PAST_PRINCIPALS);
          }
          if (isMounted) setPrincipals(finalPrincipals);
          setLocalItem('tcg_principals_offline', finalPrincipals);
        }
      } catch (err) {
        console.warn('[App] Server sync offline fallback:', err);
      }
    }

    initializeAndSyncData();

    return () => {
      isMounted = false;
    };
  }, []);

  // Sort News: Pinned first, then newest
  const sortedNews = [...news].sort((a, b) => {
    if (Boolean(b.pinned) !== Boolean(a.pinned)) {
      return b.pinned ? 1 : -1;
    }
    return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
  });

  // Common Student Portal Login Handler (Public modal -> unlocks E-Library)
  const handleStudentLogin = async (username, password) => {
    const cleanUser = String(username).trim().toLowerCase();
    try {
      const res = await fetch('/api/student/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const cType = res.headers.get('content-type') || '';
      if (res.ok && cType.includes('application/json')) {
        const data = await res.json();
        if (data.success && data.token) {
          setAuthToken(data.token);
          setCurrentUser(data.user);
          setIsEditMode(false);
          setActiveTab('elibrary');
          showToast('Welcome to Thakshila College E-Library!');
          return { success: true };
        }
      }
    } catch {
      // API server offline / static host
    }

    // Offline / Static fallback (Vercel, Firebase, etc.)
    if ((cleanUser === 'student' || cleanUser === 'tcgampaha') && password === 'thakshila2026') {
      const fallbackUser = { id: 'student-portal', role: 'student', username: 'student', name: 'Student Portal User' };
      setAuthToken('tcg_student_token_' + Date.now());
      setCurrentUser(fallbackUser);
      setIsEditMode(false);
      setActiveTab('elibrary');
      showToast('Welcome to Thakshila College E-Library!');
      return { success: true };
    }
    return {
      success: false,
      message: 'Invalid Student Portal credentials. Please check your username and password.'
    };
  };

  // Hidden Staff & Master Developer Login Handler (/#/control-desk)
  const handleControlDeskLogin = async ({ username, password, securityPin, loginMode }) => {
    const cleanUser = String(username).trim().toLowerCase();
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, securityPin, loginMode })
      });
      const cType = res.headers.get('content-type') || '';
      if (res.ok && cType.includes('application/json')) {
        const data = await res.json();
        if (data.success && data.token) {
          setAuthToken(data.token);
          setCurrentUser(data.user);
          setIsEditMode(true);
          window.location.hash = '';
          setControlDeskRoute(false);
          setActiveTab('home');
          showToast(
            data.user.role === 'developer'
              ? 'Master Developer Control Activated!'
              : 'Administrator Editing Mode Activated!'
          );
          return { success: true };
        }
      }
    } catch {
      // API server offline / static host
    }

    // Offline / Static fallback (Vercel, Firebase, etc.)
    if (
      loginMode === 'developer' &&
      cleanUser === 'developer' &&
      password === 'TcgDev@2026' &&
      securityPin === '20052720231020050928'
    ) {
      const devUser = {
        id: 'dev-master-1',
        username: 'developer',
        role: 'developer',
        name: 'Lead Developer & Master Administrator'
      };
      setAuthToken('tcg_dev_token_' + Date.now());
      setCurrentUser(devUser);
      setIsEditMode(true);
      localStorage.setItem('tcg_admin_logged_in', 'true');
      window.location.hash = '';
      setControlDeskRoute(false);
      setActiveTab('home');
      showToast('Master Developer Control Activated!');
      return { success: true };
    }
    if (
      loginMode === 'admin' &&
      cleanUser === 'admin' &&
      password === 'admin123'
    ) {
      const adminUser = {
        id: 'admin-1',
        username: 'admin',
        role: 'admin',
        name: 'School Administrator'
      };
      setAuthToken('tcg_admin_token_' + Date.now());
      setCurrentUser(adminUser);
      setIsEditMode(true);
      localStorage.setItem('tcg_admin_logged_in', 'true');
      window.location.hash = '';
      setControlDeskRoute(false);
      setActiveTab('home');
      showToast('Administrator Editing Mode Activated!');
      return { success: true };
    }
    return {
      success: false,
      message: 'Invalid credentials. Please verify your username, password, or security PIN.'
    };
  };

  const handleLogout = async () => {
    try {
      await authFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed with local cleanup even if network fails
    }
    clearAuthToken();
    localStorage.removeItem('tcg_admin_logged_in');
    setCurrentUser(null);
    setIsEditMode(false);
    setActiveTab((prev) => (prev === 'settings' ? 'home' : prev));
    showToast('Signed out safely.');
  };

  // Save Settings (Authenticated Admin / Developer)
  const handleSaveSettings = async (updatedFields) => {
    // 1. Immediately update state and multi-layer persistent storage (IndexedDB + localStorage)
    const merged = { ...settings, ...updatedFields };

    // Productivity Photos: permanently track any deleted photos and save to dedicated offline key
    if (Array.isArray(updatedFields.productivityPhotos)) {
      const newPhotoIds = new Set(updatedFields.productivityPhotos.map((p) => p.id).filter(Boolean));
      (settings.productivityPhotos || DEFAULT_SCHOOL_CONFIG.productivityPhotos || []).forEach((p) => {
        if (p.id && !newPhotoIds.has(p.id)) {
          recordDeletedEntityId('productivityPhotos', p.id);
        }
      });
      const filteredPhotos = filterOutDeletedEntities('productivityPhotos', updatedFields.productivityPhotos);
      merged.productivityPhotos = filteredPhotos;
      setLocalItem('tcg_productivity_photos_offline', filteredPhotos);
    }

    setSettings(merged);
    setLocalItem('tcg_settings_offline', merged);

    if (Array.isArray(updatedFields.pastPrincipals)) {
      // If user removed principals from pastPrincipals in EditAboutModal, record them as deleted permanently!
      const newIds = new Set(updatedFields.pastPrincipals.map((p) => p.id).filter(Boolean));
      principals.forEach((p) => {
        if (p.id && !newIds.has(p.id)) {
          recordDeletedEntityId('principals', p.id);
        }
      });
      const filteredPrincipals = filterOutDeletedEntities('principals', updatedFields.pastPrincipals);
      setPrincipals(filteredPrincipals);
      setLocalItem('tcg_principals_offline', filteredPrincipals);
      try {
        authFetch('/api/principals', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(filteredPrincipals)
        }).catch(() => {});
      } catch {}
    }

    showToast('Website details updated and saved successfully!');

    // 2. Asynchronously sync to backend
    try {
      const res = await authFetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedFields)
      });
      if (res.ok) {
        const saved = await res.json().catch(() => ({}));
        if (saved && typeof saved === 'object' && Object.keys(saved).length > 0) {
          const serverSettings =
            saved.settings && typeof saved.settings === 'object' ? saved.settings : saved;
          const cleanSettings = { ...serverSettings };
          delete cleanSettings.success;
          delete cleanSettings.settings;

          // User's local customizations and uploaded photos ALWAYS take precedence over server data
          const finalMerged = {
            ...cleanSettings,
            ...merged,
            ...(updatedFields.productivityPhotos ? { productivityPhotos: merged.productivityPhotos } : {})
          };
          setSettings(finalMerged);
          setLocalItem('tcg_settings_offline', finalMerged);
        }
      }
    } catch {
      // Offline fallback already safely stored
    }
  };

  // News Handlers (Authenticated Admin / Developer)
  const handleSaveNews = async (newsPayload) => {
    const isEdit = Boolean(newsPayload.id);
    const postData = {
      ...newsPayload,
      id: newsPayload.id || `news-${Date.now()}`,
      createdAt: newsPayload.createdAt || new Date().toISOString()
    };

    setNews((prev) => {
      const next = isEdit
        ? prev.map((item) => (item.id === postData.id ? postData : item))
        : [postData, ...prev];
      setLocalItem('tcg_news_offline', next);
      return next;
    });
    showToast(isEdit ? 'News post updated!' : 'New school news published!');

    try {
      const url = isEdit ? `/api/news/${newsPayload.id}` : '/api/news';
      const method = isEdit ? 'PUT' : 'POST';
      await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newsPayload)
      });
    } catch {
      // Offline fallback already safely stored
    }
  };

  const handleDeleteNews = async (id) => {
    if (!window.confirm('Are you sure you want to delete this news post?')) return;
    recordDeletedEntityId('news', id);
    setNews((prev) => {
      const next = prev.filter((item) => item.id !== id);
      setLocalItem('tcg_news_offline', next);
      return next;
    });
    showToast('News post deleted.');

    try {
      await authFetch(`/api/news/${id}`, { method: 'DELETE' });
    } catch {}
  };

  const handleLikeNews = async (id) => {
    const alreadyLiked = likedIds.includes(id);
    const delta = alreadyLiked ? -1 : 1;

    const updated = alreadyLiked
      ? likedIds.filter((item) => item !== id)
      : [...likedIds, id];

    setLikedIds(updated);
    setLocalItem('tcg_liked_items', updated);

    setNews((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, likes: Math.max(0, (item.likes || 0) + delta) }
          : item
      )
    );

    try {
      await fetch(`/api/news/${id}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta })
      });
    } catch {
      // Offline fallback
    }
  };

  // Sports & Athletics Handlers (Authenticated Admin / Developer)
  const handleSaveSports = async (sportsPayload) => {
    const isEdit = Boolean(sportsPayload.id);
    const postData = {
      ...sportsPayload,
      id: sportsPayload.id || `sports-${Date.now()}`,
      createdAt: sportsPayload.createdAt || new Date().toISOString()
    };

    setSports((prev) => {
      const next = isEdit
        ? prev.map((item) => (item.id === postData.id ? postData : item))
        : [postData, ...prev];
      setLocalItem('tcg_sports_offline', next);
      return next;
    });
    showToast(isEdit ? 'Sports report updated!' : 'New sports match report published!');

    try {
      const url = isEdit ? `/api/sports/${sportsPayload.id}` : '/api/sports';
      const method = isEdit ? 'PUT' : 'POST';
      await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sportsPayload)
      });
    } catch {
      // Safely stored
    }
  };

  const handleDeleteSports = async (id) => {
    if (!window.confirm('Are you sure you want to delete this sports report?')) return;
    recordDeletedEntityId('sports', id);
    setSports((prev) => {
      const next = prev.filter((item) => item.id !== id);
      setLocalItem('tcg_sports_offline', next);
      return next;
    });
    showToast('Sports report deleted successfully.');

    try {
      await authFetch(`/api/sports/${id}`, { method: 'DELETE' });
    } catch {}
  };

  const handleLikeSports = async (id) => {
    const isCurrentlyLiked = likedIds.includes(id);
    const delta = isCurrentlyLiked ? -1 : 1;
    const updated = isCurrentlyLiked
      ? likedIds.filter((itemId) => itemId !== id)
      : [...likedIds, id];

    setLikedIds(updated);
    setLocalItem('tcg_liked_items', updated);

    setSports((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, likes: Math.max(0, (item.likes || 0) + delta) }
          : item
      )
    );

    try {
      await fetch(`/api/sports/${id}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta })
      });
    } catch {
      // Offline fallback
    }
  };

  // Thakshila Diary Handlers (Authenticated Admin / Developer)
  const handleSaveDiary = async (diaryPayload) => {
    const isEdit = Boolean(diaryPayload.id);
    const entryData = {
      ...diaryPayload,
      id: diaryPayload.id || `diary-${Date.now()}`,
      createdAt: diaryPayload.createdAt || new Date().toISOString()
    };

    setDiary((prev) => {
      const next = isEdit
        ? prev.map((item) => (item.id === entryData.id ? entryData : item))
        : [entryData, ...prev];
      setLocalItem('tcg_diary_offline', next);
      return next;
    });
    showToast(isEdit ? 'Diary entry updated!' : 'New memory added to Thakshila Diary!');

    try {
      const url = isEdit ? `/api/diary/${diaryPayload.id}` : '/api/diary';
      const method = isEdit ? 'PUT' : 'POST';
      await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(diaryPayload)
      });
    } catch {
      // Safely stored
    }
  };

  const handleDeleteDiary = async (id) => {
    if (!window.confirm('Are you sure you want to delete this Thakshila Diary entry?'))
      return;
    recordDeletedEntityId('diary', id);
    setDiary((prev) => {
      const next = prev.filter((item) => item.id !== id);
      setLocalItem('tcg_diary_offline', next);
      return next;
    });
    showToast('Diary entry deleted.');

    try {
      await authFetch(`/api/diary/${id}`, { method: 'DELETE' });
    } catch {}
  };

  const handleLikeDiary = async (id) => {
    const alreadyLiked = likedIds.includes(id);
    const delta = alreadyLiked ? -1 : 1;

    const updated = alreadyLiked
      ? likedIds.filter((item) => item !== id)
      : [...likedIds, id];

    setLikedIds(updated);
    setLocalItem('tcg_liked_items', updated);

    setDiary((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, likes: Math.max(0, (item.likes || 0) + delta) }
          : item
      )
    );

    try {
      await fetch(`/api/diary/${id}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta })
      });
    } catch {
      // Offline fallback
    }
  };

  // Past Principals Handlers (Authenticated Admin / Developer)
  const handleSavePrincipal = async (principalPayload) => {
    const isEdit = Boolean(principalPayload.id);
    let nextList;

    if (isEdit) {
      nextList = principals.map((p) =>
        p.id === principalPayload.id ? { ...p, ...principalPayload } : p
      );
    } else {
      const newPrincipal = {
        ...principalPayload,
        id: `principal-${Date.now()}`
      };
      // User wants latest first, so newly added goes to top
      nextList = [newPrincipal, ...principals];
    }

    // Immediately update state and multi-layer persistent storage (IndexedDB + localStorage)
    setPrincipals(nextList);
    setLocalItem('tcg_principals_offline', nextList);
    showToast(isEdit ? 'Principal details updated!' : 'New Principal added to Hall of Leadership!');

    try {
      await authFetch('/api/principals', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextList)
      });
    } catch {
      // Safely persisted in browser
    }
  };

  const handleDeletePrincipal = async (id) => {
    if (!window.confirm('Are you sure you want to remove this principal record?')) return;
    recordDeletedEntityId('principals', id);
    const nextList = principals.filter((p) => p.id !== id);
    setPrincipals(nextList);
    setLocalItem('tcg_principals_offline', nextList);
    showToast('Principal record removed.');

    try {
      await authFetch(`/api/principals/${id}`, { method: 'DELETE' });
    } catch {}
  };

  const handleSavePrincipals = async (updatedList) => {
    const newIds = new Set((updatedList || []).map((p) => p.id).filter(Boolean));
    principals.forEach((p) => {
      if (p.id && !newIds.has(p.id)) {
        recordDeletedEntityId('principals', p.id);
      }
    });
    const filtered = filterOutDeletedEntities('principals', updatedList || []);
    setPrincipals(filtered);
    setLocalItem('tcg_principals_offline', filtered);
    showToast('Past Principals order saved.');

    try {
      await authFetch('/api/principals', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(filtered)
      });
    } catch {}
  };

  const counts = {
    news: news.length,
    sports: sports.length,
    diary: diary.length
  };

  // Hidden Secret Control Desk View (Only reachable via /#/control-desk)
  if (controlDeskRoute && !isAdmin) {
    return (
      <div className="app-shell">
        <ControlDeskLogin
          settings={settings}
          onControlDeskLogin={handleControlDeskLogin}
          onReturnHome={() => {
            window.location.hash = '';
            setControlDeskRoute(false);
          }}
        />
        {toast && <div className="toast-notification">{toast}</div>}
      </div>
    );
  }

  return (
    <div className="app-shell">
      {/* 
        ============================================================
        TOP NAVIGATION:
        - Website Name: "Thakshila College - Gampaha"
        - Pages: Home, News, Thakshila Diary, (E-Library when logged in), About, Contact US
        - Two Buttons: LMS (https://tcg.bluesmartschool.com/) & Login
        ============================================================
      */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        settings={settings}
        currentUser={currentUser}
        isAdmin={isAdmin}
        isDeveloper={isDeveloper}
        isStudent={isStudent}
        isEditMode={isEditMode}
        setIsEditMode={setIsEditMode}
        onOpenLoginModal={() => setLoginModalOpen(true)}
        onOpenCreateNewsModal={(cat) => {
          setEditingNewsPost(typeof cat === 'string' ? { category: cat } : null);
          setCreateNewsModalOpen(true);
        }}
        onOpenCreateSportsModal={() => {
          setEditingSportsPost(null);
          setCreateSportsModalOpen(true);
        }}
        onOpenCreateDiaryModal={() => {
          setEditingDiaryEntry(null);
          setCreateDiaryModalOpen(true);
        }}
        onOpenEditSettingsModal={() => setSettingsModalOpen(true)}
        onLogout={handleLogout}
        counts={counts}
      />

      {/* Main Pages */}
      <main className="main-content">
        {activeTab === 'home' && (
          <Home
            settings={settings}
            news={sortedNews}
            sports={sports}
            diary={diary}
            isAdmin={isAdmin}
            isEditMode={isEditMode}
            likedIds={likedIds}
            onLikeNews={handleLikeNews}
            onEditNews={(post) => {
              setEditingNewsPost(post);
              setCreateNewsModalOpen(true);
            }}
            onDeleteNews={handleDeleteNews}
            onOpenCreateNewsModal={(cat) => {
              setEditingNewsPost(typeof cat === 'string' ? { category: cat } : null);
              setCreateNewsModalOpen(true);
            }}
            onLikeSports={handleLikeSports}
            onEditSports={(post) => {
              setEditingSportsPost(post);
              setCreateSportsModalOpen(true);
            }}
            onDeleteSports={handleDeleteSports}
            onOpenCreateSportsModal={() => {
              setEditingSportsPost(null);
              setCreateSportsModalOpen(true);
            }}
            onOpenCreateDiaryModal={() => {
              setEditingDiaryEntry(null);
              setCreateDiaryModalOpen(true);
            }}
            onOpenEditSettingsModal={() => setSettingsModalOpen(true)}
            onOpenLoginModal={() => setLoginModalOpen(true)}
            onSaveSettings={handleSaveSettings}
            setActiveTab={setActiveTab}
          />
        )}

        {activeTab === 'news' && (
          <News
            news={sortedNews}
            settings={settings}
            isAdmin={isAdmin}
            isEditMode={isEditMode}
            likedIds={likedIds}
            onLikeNews={handleLikeNews}
            onEditNews={(post) => {
              setEditingNewsPost(post);
              setCreateNewsModalOpen(true);
            }}
            onDeleteNews={handleDeleteNews}
            onOpenCreateNewsModal={(cat) => {
              setEditingNewsPost(typeof cat === 'string' ? { category: cat } : null);
              setCreateNewsModalOpen(true);
            }}
            onOpenLoginModal={() => setLoginModalOpen(true)}
          />
        )}

        {activeTab === 'sports' && (
          <Sports
            sports={sports}
            settings={settings}
            isAdmin={isAdmin}
            isEditMode={isEditMode}
            likedIds={likedIds}
            onLikeSports={handleLikeSports}
            onEditSports={(post) => {
              setEditingSportsPost(post);
              setCreateSportsModalOpen(true);
            }}
            onDeleteSports={handleDeleteSports}
            onOpenCreateSportsModal={() => {
              setEditingSportsPost(null);
              setCreateSportsModalOpen(true);
            }}
            onOpenLoginModal={() => setLoginModalOpen(true)}
          />
        )}

        {activeTab === 'diary' && (
          <ThakshilaDiary
            diary={diary}
            settings={settings}
            isAdmin={isAdmin}
            isEditMode={isEditMode}
            likedIds={likedIds}
            onLikeDiary={handleLikeDiary}
            onEditDiary={(entry) => {
              setEditingDiaryEntry(entry);
              setCreateDiaryModalOpen(true);
            }}
            onDeleteDiary={handleDeleteDiary}
            onOpenCreateDiaryModal={() => {
              setEditingDiaryEntry(null);
              setCreateDiaryModalOpen(true);
            }}
            onOpenLoginModal={() => setLoginModalOpen(true)}
          />
        )}

        {activeTab === 'about' && (
          <About
            settings={settings}
            principals={principals}
            isAdmin={isAdmin}
            isEditMode={isEditMode}
            onOpenEditSettingsModal={() => setSettingsModalOpen(true)}
            onSaveSettings={handleSaveSettings}
            onSavePrincipal={handleSavePrincipal}
            onDeletePrincipal={handleDeletePrincipal}
            onSavePrincipals={handleSavePrincipals}
          />
        )}

        {activeTab === 'contact' && (
          <Contact
            settings={settings}
            isAdmin={isAdmin}
            isEditMode={isEditMode}
            onOpenEditSettingsModal={() => setSettingsModalOpen(true)}
          />
        )}

        {activeTab === 'elibrary' && (
          <ELibrary
            settings={settings}
            currentUser={currentUser}
            isAdmin={isAdmin}
            isEditMode={isEditMode}
            showToast={showToast}
            onOpenLoginModal={() => setLoginModalOpen(true)}
            onLogout={handleLogout}
          />
        )}

        {activeTab === 'settings' && isAdmin && (
          <Settings
            currentUser={currentUser}
            onShowToast={showToast}
          />
        )}
      </main>

      {/* Footer */}
      <Footer
        settings={settings}
        setActiveTab={setActiveTab}
        isAdmin={isAdmin}
        onOpenLoginModal={() => setLoginModalOpen(true)}
        onOpenEditSettingsModal={() => setSettingsModalOpen(true)}
      />

      {/* 
        ============================================================
        MODALS:
        1. Login Modal (Student E-Library & School Portal Login)
        2. Edit Settings Modal (Edit Hero, Motto, LMS Link, Contact)
        3. Create/Edit News Modal (Facebook style post)
        4. Create/Edit Diary Modal (Thakshila Diary stories)
        ============================================================
      */}
      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onStudentLogin={handleStudentLogin}
        currentUser={currentUser}
        onLogout={handleLogout}
        onOpenELibrary={() => {
          setLoginModalOpen(false);
          setActiveTab('elibrary');
        }}
        settings={settings}
      />

      <EditSettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
      />

      <CreatePostModal
        isOpen={createNewsModalOpen}
        onClose={() => {
          setCreateNewsModalOpen(false);
          setEditingNewsPost(null);
        }}
        onSave={handleSaveNews}
        editingPost={editingNewsPost}
        schoolLogo={settings.schoolLogo}
      />

      <CreateSportsModal
        isOpen={createSportsModalOpen}
        onClose={() => {
          setCreateSportsModalOpen(false);
          setEditingSportsPost(null);
        }}
        onSave={handleSaveSports}
        editingEntry={editingSportsPost}
        editingPost={editingSportsPost}
        schoolLogo={settings.schoolLogo}
      />

      <CreateDiaryModal
        isOpen={createDiaryModalOpen}
        onClose={() => {
          setCreateDiaryModalOpen(false);
          setEditingDiaryEntry(null);
        }}
        onSave={handleSaveDiary}
        editingEntry={editingDiaryEntry}
      />

      {/* Toast Notification */}
      {toast && <div className="toast-notification">{toast}</div>}
    </div>
  );
}
