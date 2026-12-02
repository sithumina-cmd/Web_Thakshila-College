/**
 * Google Drive & External Link Helpers
 * ---------------------------------------------------------------------
 * Converts standard Google Drive / Google Docs sharing URLs into direct
 * PDF download URLs so clicking Download starts the download immediately
 * without opening the Google Drive preview webpage.
 */

export function extractGoogleDriveFileId(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();

  // Matches /file/d/<ID>/..., /document/d/<ID>/..., /spreadsheets/d/<ID>/..., /presentation/d/<ID>/...
  const pathMatch = trimmed.match(/\/(?:file|document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]{10,})/);
  if (pathMatch && pathMatch[1]) {
    return pathMatch[1];
  }

  // Matches ?id=<ID> or &id=<ID> (e.g. drive.google.com/open?id=... or drive.google.com/uc?id=...)
  try {
    const parsed = new URL(trimmed);
    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) {
      return idParam;
    }
  } catch {
    const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
    if (queryMatch && queryMatch[1]) {
      return queryMatch[1];
    }
  }

  return '';
}

export function isGoogleDriveUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return /(?:drive\.google\.com|docs\.google\.com)/i.test(url);
}

/**
 * Convert any Google Drive / Docs share link into a direct download URL.
 * Non-Drive URLs are returned unchanged.
 */
export function getDirectDownloadUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  const fileId = extractGoogleDriveFileId(trimmed);
  if (!fileId) return trimmed;

  if (/docs\.google\.com\/document\//i.test(trimmed)) {
    return `https://docs.google.com/document/d/${fileId}/export?format=pdf`;
  }
  if (/docs\.google\.com\/spreadsheets\//i.test(trimmed)) {
    return `https://docs.google.com/spreadsheets/d/${fileId}/export?format=pdf`;
  }
  if (/docs\.google\.com\/presentation\//i.test(trimmed)) {
    return `https://docs.google.com/presentation/d/${fileId}/export/pdf`;
  }

  if (isGoogleDriveUrl(trimmed)) {
    return `https://drive.google.com/uc?export=download&id=${fileId}`;
  }

  return trimmed;
}

/**
 * Convert a Google Drive image sharing URL into an embeddable image URL
 * so admins can also paste Drive image links directly if desired.
 */
export function getDirectImageUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('/')) return trimmed;

  const fileId = extractGoogleDriveFileId(trimmed);
  if (fileId && isGoogleDriveUrl(trimmed)) {
    return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`;
  }
  return trimmed;
}
