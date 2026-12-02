import React, { useState, useEffect, useRef } from 'react';
import {
  BookOpen,
  Download,
  FileText,
  Search,
  Plus,
  Trash2,
  X,
  Upload,
  Link2,
  GraduationCap,
  Calendar,
  Tag,
  CheckCircle2,
  FolderOpen,
  LogIn,
  Lock,
  LogOut
} from 'lucide-react';
import SchoolCrest from '../components/SchoolCrest';
import { authFetch } from '../utils/api';
import { INITIAL_RESOURCES } from '../config';
import { generatePastPaperPdf } from '../utils/pdfGenerator';
import { isFirebaseConfigured } from '../firebase';
import {
  COLLECTIONS,
  ensureCloudSeeded,
  subscribeCloudCollection,
  saveCloudEntity,
  deleteCloudEntity,
  incrementCloudCounter
} from '../services/cloudDb';
import { getDirectDownloadUrl, isGoogleDriveUrl } from '../utils/driveHelpers';

const CATEGORIES = ['All', 'Past Papers', 'Term Test Papers', 'Model Papers', 'Study Notes'];
const GRADES = [
  'All Grades',
  'Grade 6 – 9',
  'G.C.E. O/L (Grade 10-11)',
  'G.C.E. A/L (Grade 12-13)',
  'General'
];

export default function ELibrary({
  settings,
  currentUser,
  isAdmin,
  isEditMode,
  showToast,
  onOpenLoginModal,
  onLogout
}) {
  const cloudEnabled = isFirebaseConfigured();
  const [resources, setResources] = useState(() => (cloudEnabled ? [] : INITIAL_RESOURCES));
  const [loading, setLoading] = useState(cloudEnabled);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedGrade, setSelectedGrade] = useState('All Grades');
  const [searchQuery, setSearchQuery] = useState('');

  // Admin Upload Modal State
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'Past Papers',
    grade: 'G.C.E. O/L (Grade 10-11)',
    subject: '',
    year: String(new Date().getFullYear()),
    description: '',
    externalUrl: '',
    fileName: '',
    fileBase64: '',
    mimeType: 'application/pdf'
  });

  const fileInputRef = useRef(null);

  // Real-time Cloud Firestore listener (or Express API fallback when unconfigured locally)
  useEffect(() => {
    let isMounted = true;
    let unsubscribe = () => {};

    if (cloudEnabled) {
      ensureCloudSeeded();
      unsubscribe = subscribeCloudCollection(
        COLLECTIONS.RESOURCES,
        (list) => {
          if (isMounted) {
            setResources(list);
            setLoading(false);
          }
        },
        (err) => {
          console.warn('[ELibrary] Cloud Firestore error:', err?.message || err);
          if (isMounted) setLoading(false);
        }
      );
      return () => {
        isMounted = false;
        unsubscribe();
      };
    }

    async function loadFromExpressApi() {
      try {
        const res = await authFetch('/api/resources');
        const cType = res.headers.get('content-type') || '';
        if (res.ok && cType.includes('application/json')) {
          const serverData = await res.json();
          if (Array.isArray(serverData) && isMounted) {
            setResources(serverData);
          }
        }
      } catch {
        // Keep initial resources in local preview without temp disk caches
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadFromExpressApi();
    return () => {
      isMounted = false;
    };
  }, [cloudEnabled]);

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (cloudEnabled && file.size > 650 * 1024) {
      if (showToast) {
        showToast('For PDFs over 650 KB, upload to Google Drive and paste the link below for instant direct download!');
      }
      e.target.value = '';
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      if (showToast) showToast('Maximum file size is 15 MB.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({
          ...prev,
          fileName: file.name,
          mimeType: file.type || 'application/pdf',
          fileBase64: reader.result
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePublishResource = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    if (!form.fileBase64 && !form.externalUrl.trim()) {
      if (showToast) showToast('Please paste a Google Drive link or attach a small PDF file.');
      return;
    }

    setUploading(true);
    try {
      const cleanExternalUrl = form.externalUrl.trim();
      const finalFileName = form.fileName
        ? form.fileName
        : `${form.title.trim().replace(/\s+/g, '_')}.pdf`;

      if (cloudEnabled) {
        const id = `res-${Date.now()}`;
        const newResource = {
          id,
          title: form.title.trim(),
          category: form.category || 'Past Papers',
          grade: form.grade || 'General',
          subject: form.subject.trim() || 'General',
          year: String(form.year || new Date().getFullYear()).trim(),
          description: form.description.trim(),
          fileName: finalFileName,
          fileBase64: form.fileBase64 || '',
          mimeType: form.mimeType || 'application/pdf',
          fileSize: form.fileBase64
            ? `${Math.max(1, Math.round((form.fileBase64.length * 0.75) / 1024))} KB`
            : isGoogleDriveUrl(cleanExternalUrl)
            ? 'Google Drive PDF'
            : 'Cloud PDF',
          externalUrl: cleanExternalUrl,
          uploadedBy: currentUser?.name || currentUser?.username || 'Administrator',
          downloads: 0,
          createdAt: new Date().toISOString()
        };

        await saveCloudEntity(COLLECTIONS.RESOURCES, newResource);
        setUploadModalOpen(false);
        setForm({
          title: '',
          category: 'Past Papers',
          grade: 'G.C.E. O/L (Grade 10-11)',
          subject: '',
          year: String(new Date().getFullYear()),
          description: '',
          externalUrl: '',
          fileName: '',
          fileBase64: '',
          mimeType: 'application/pdf'
        });
        if (showToast) showToast('Resource published live to Cloud E-Library!');
        return;
      }

      // Express local API fallback when Firebase env vars are not set
      const res = await authFetch('/api/resources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      const cType = res.headers.get('content-type') || '';
      if (res.ok && cType.includes('application/json')) {
        const createdResource = await res.json();
        setResources((prev) => [createdResource, ...prev.filter((r) => r.id !== createdResource.id)]);
        setUploadModalOpen(false);
        setForm({
          title: '',
          category: 'Past Papers',
          grade: 'G.C.E. O/L (Grade 10-11)',
          subject: '',
          year: String(new Date().getFullYear()),
          description: '',
          externalUrl: '',
          fileName: '',
          fileBase64: '',
          mimeType: 'application/pdf'
        });
        if (showToast) showToast('Resource published to E-Library!');
      } else {
        if (showToast) showToast('Failed to save resource. Connect Firebase to save live online.');
      }
    } catch (err) {
      console.error('[ELibrary] Publish error:', err);
      if (showToast) showToast(`Could not publish resource: ${err?.message || 'Check permissions'}`);
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteResource = async (id) => {
    if (!window.confirm('Are you sure you want to remove this resource from the E-Library?')) return;
    try {
      if (cloudEnabled) {
        await deleteCloudEntity(COLLECTIONS.RESOURCES, id);
        if (showToast) showToast('Resource permanently removed for all users.');
        return;
      }

      await authFetch(`/api/resources/${id}`, { method: 'DELETE' });
      setResources((prev) => prev.filter((r) => r.id !== id));
      if (showToast) showToast('Resource removed from E-Library.');
    } catch (err) {
      console.error('[ELibrary] Delete error:', err);
      if (showToast) showToast('Could not delete resource. Please check connection.');
    }
  };

  const handleDownload = async (resource) => {
    // If not signed in, prompt student login
    if (!currentUser) {
      if (onOpenLoginModal) {
        onOpenLoginModal();
        if (showToast) showToast('Please sign in to Student Portal to download academic resources.');
      }
      return;
    }

    const recordDownloadHit = () => {
      if (cloudEnabled) {
        incrementCloudCounter(COLLECTIONS.RESOURCES, resource.id, 'downloads', 1);
      } else {
        setResources((prev) =>
          prev.map((r) =>
            r.id === resource.id ? { ...r, downloads: (r.downloads || 0) + 1 } : r
          )
        );
      }
    };

    // 1. Direct Download for Google Drive / External Cloud Links (does NOT open Drive preview UI)
    if (resource.externalUrl && !resource.fileBase64) {
      const directUrl = getDirectDownloadUrl(resource.externalUrl);
      const a = document.createElement('a');
      a.href = directUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.download = resource.fileName || `${resource.title || 'document'}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();

      recordDownloadHit();
      if (showToast) showToast(`Starting direct PDF download for "${resource.title}"...`);
      return;
    }

    const triggerBlobDownload = (blob, fileName) => {
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);

      recordDownloadHit();
      if (showToast) showToast(`Downloading "${fileName}"...`);
    };

    // 2. Embedded small PDF base64 stored in Cloud Firestore
    if (resource.fileBase64) {
      try {
        const base64Part = String(resource.fileBase64).includes(',')
          ? String(resource.fileBase64).split(',')[1]
          : String(resource.fileBase64);
        const byteChars = atob(base64Part);
        const byteNumbers = new Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) {
          byteNumbers[i] = byteChars.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: resource.mimeType || 'application/pdf' });
        triggerBlobDownload(blob, resource.fileName || `${resource.title}.pdf`);
        return;
      } catch (err) {
        console.error('Error decoding base64 PDF:', err);
      }
    }

    // 3. Try local server endpoint if available
    if (!cloudEnabled) {
      try {
        const res = await authFetch(`/api/resources/${resource.id}/download`);
        const cType = res.headers.get('content-type') || '';
        if (res.ok && !cType.includes('text/html')) {
          const blob = await res.blob();
          triggerBlobDownload(blob, resource.fileName || `${resource.title}.pdf`);
          return;
        }
      } catch {}
    }

    // 4. Client-side PDF synthesis fallback for sample structured papers
    try {
      const pdfBlob = generatePastPaperPdf(resource);
      triggerBlobDownload(pdfBlob, resource.fileName || `${resource.title}.pdf`);
    } catch {
      if (showToast) showToast('Could not generate PDF document.');
    }
  };

  const filteredResources = resources.filter((r) => {
    const matchCat = selectedCategory === 'All' || r.category === selectedCategory;
    const matchGrade = selectedGrade === 'All Grades' || r.grade === selectedGrade;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      (r.title || '').toLowerCase().includes(q) ||
      (r.subject || '').toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q) ||
      (r.year || '').toLowerCase().includes(q);
    return matchCat && matchGrade && matchSearch;
  });

  return (
    <div className="page-elibrary">
      {/* Banner */}
      <section className="subpage-banner elibrary-banner">
        <div className="container subpage-banner-inner">
          <div className="subpage-title-with-logo">
            <SchoolCrest size={72} src={settings?.schoolLogo || '/Pictures/School Logo.png'} />
            <div>
              <span className="subpage-eyebrow">STUDENT ACADEMIC REPOSITORY</span>
              <h1>Thakshila E-Library</h1>
              {currentUser ? (
                <p className="subpage-si-title">
                  Official Past Papers, Term Test Papers, Model Papers & Study Guides • Signed in as{' '}
                  <strong>{currentUser?.name || currentUser?.username}</strong> ({currentUser?.role})
                </p>
              ) : (
                <p className="subpage-si-title">
                  Official Past Papers, Term Test Papers, Model Papers & Study Guides
                </p>
              )}
            </div>
          </div>

          <div className="subpage-admin-btn-box">
            {isAdmin && isEditMode && (
              <button
                type="button"
                onClick={() => setUploadModalOpen(true)}
                className="btn-banner-post"
              >
                <Plus size={16} />
                <span>Upload Past Paper / Resource</span>
              </button>
            )}

            {!currentUser && onOpenLoginModal ? (
              <button
                type="button"
                onClick={onOpenLoginModal}
                className="btn-banner-post"
                style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)' }}
              >
                <LogIn size={16} />
                <span>Student Sign In</span>
              </button>
            ) : currentUser && onLogout ? (
              <button
                type="button"
                onClick={onLogout}
                className="btn-banner-post"
                style={{ background: 'linear-gradient(135deg, #b91c1c 0%, #991b1b 100%)' }}
                title="Sign out of E-Library"
              >
                <LogOut size={16} />
                <span>Log Out</span>
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {currentUser ? (
        <div className="container elibrary-wrapper">
          {/* Filter & Search Bar */}
          <div className="elibrary-filter-panel">
            <div className="elibrary-search-box">
              <Search size={18} />
              <input
                type="text"
                placeholder="Search past papers by subject, grade, year, or keyword..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="elibrary-controls-row">
              <div className="elibrary-cat-pills">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`elib-cat-pill ${selectedCategory === cat ? 'active' : ''}`}
                    onClick={() => setSelectedCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="elibrary-grade-select">
                <GraduationCap size={16} />
                <select
                  value={selectedGrade}
                  onChange={(e) => setSelectedGrade(e.target.value)}
                  aria-label="Filter by Grade"
                >
                  {GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Resource Grid */}
          {loading ? (
            <div className="elibrary-empty-state">
              <BookOpen size={36} />
              <p>Loading official past papers & study resources...</p>
            </div>
          ) : filteredResources.length === 0 ? (
            <div className="elibrary-empty-state">
              <FolderOpen size={42} />
              <h3>No Study Resources Found</h3>
              <p>Try adjusting your search keywords, category, or grade filter.</p>
            </div>
          ) : (
            <div className="elibrary-grid">
              {filteredResources.map((item) => (
                <article key={item.id} className="elibrary-card">
                  <div className="elibrary-card-top">
                    <span className="elib-category-badge">
                      <Tag size={12} /> {item.category}
                    </span>
                    <span className="elib-year-badge">
                      <Calendar size={12} /> {item.year}
                    </span>
                  </div>

                  <div className="elibrary-card-body">
                    <div className="elib-icon-title">
                      <div className="elib-pdf-icon">
                        <FileText size={22} />
                      </div>
                      <div>
                        <span className="elib-meta-sub">
                          {item.grade} • <strong>{item.subject}</strong>
                        </span>
                        <h3>{item.title}</h3>
                      </div>
                    </div>
                    <p className="elib-desc">{item.description || 'Official college academic resource.'}</p>
                  </div>

                  <div className="elibrary-card-footer">
                    <div className="elib-file-meta">
                      <span>{item.fileSize || 'PDF Document'}</span>
                      <span>•</span>
                      <span>{item.downloads || 0} Downloads</span>
                    </div>

                    <div className="elib-card-actions">
                      {isAdmin && isEditMode && (
                        <button
                          type="button"
                          className="btn-elib-delete"
                          onClick={() => handleDeleteResource(item.id)}
                          title="Delete Resource from E-Library"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-elib-download"
                        onClick={() => handleDownload(item)}
                        title={currentUser ? 'Download PDF Paper' : 'Sign In to Download'}
                      >
                        <Download size={15} />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* If unauthenticated: Display locked gateway with Login button (do not show username & password fields directly) */
        <div className="container elibrary-auth-gate-wrapper">
          <div className="elibrary-auth-gate-card">
            <div className="elib-lock-badge">
              <Lock size={32} />
            </div>
            <h2>Student Sign In Required</h2>
            <p className="elib-lock-subtitle">
              The Thakshila College E-Library repository is restricted to authenticated students, teachers, and staff.
              Please sign in with your credentials to access and download official past papers, term test papers, and model papers.
            </p>

            <div className="elib-lock-features-list">
              <div className="elib-lock-feature">
                <BookOpen size={18} className="feature-icon" />
                <div>
                  <strong>Grade 6 to 13 Repository</strong>
                  <span>Past papers, term test papers &amp; marking schemes</span>
                </div>
              </div>
              <div className="elib-lock-feature">
                <Download size={18} className="feature-icon" />
                <div>
                  <strong>Instant PDF Downloads</strong>
                  <span>High-speed offline access to study resources</span>
                </div>
              </div>
              <div className="elib-lock-feature">
                <CheckCircle2 size={18} className="feature-icon" />
                <div>
                  <strong>Free for All Students</strong>
                  <span>Provided by Thakshila College Gampaha</span>
                </div>
              </div>
            </div>

            <div className="elib-lock-action-box">
              <button
                type="button"
                onClick={onOpenLoginModal}
                className="btn-elib-main-login"
              >
                <LogIn size={18} />
                <span>Login to Access E-Library</span>
              </button>
              <p className="elib-lock-help-text">
                Clicking the button will open the login window. Do not share your student credentials with anyone.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Admin Upload Resource Modal */}
      {uploadModalOpen && (
        <div className="modal-backdrop" onClick={() => setUploadModalOpen(false)}>
          <div className="fb-create-modal" onClick={(e) => e.stopPropagation()}>
            <div className="fb-modal-header">
              <div className="modal-title-with-icon">
                <BookOpen size={20} className="sparkle-gold" />
                <h3>Upload Past Paper or Study Resource</h3>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="modal-close-btn"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handlePublishResource} className="fb-modal-form">
              <div className="form-group-card">
                <label>Resource Title *</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Grade 11 Mathematics 2025 Term 3 Paper"
                  required
                  autoFocus
                />
              </div>

              <div className="fb-form-row">
                <div className="form-group-card flex-1">
                  <label>Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group-card flex-1">
                  <label>Grade / Level</label>
                  <select
                    value={form.grade}
                    onChange={(e) => setForm({ ...form, grade: e.target.value })}
                  >
                    {GRADES.filter((g) => g !== 'All Grades').map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="fb-form-row">
                <div className="form-group-card flex-1">
                  <label>Subject *</label>
                  <input
                    type="text"
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    placeholder="e.g. Mathematics, Science, ICT"
                    required
                  />
                </div>
                <div className="form-group-card flex-1">
                  <label>Year</label>
                  <input
                    type="text"
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: e.target.value })}
                    placeholder="2026"
                  />
                </div>
              </div>

              <div className="form-group-card">
                <label>Brief Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Optional details (marking scheme included, term, medium)..."
                />
              </div>

              <div className="form-group-card">
                <label>
                  <Link2 size={13} /> Google Drive / Cloud PDF Link (Direct Download Recommended)
                </label>
                <input
                  type="url"
                  value={form.externalUrl}
                  onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                  placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                />
                <small style={{ display: 'block', marginTop: '5px', color: 'var(--slate-500)', fontSize: '0.78rem' }}>
                  Paste any Google Drive share link (set to &quot;Anyone with the link&quot;). Clicking Download will automatically download the PDF directly without opening Drive.
                </small>

                <label style={{ marginTop: '12px', display: 'block' }}>
                  Or Attach Small PDF / Document Directly ({cloudEnabled ? 'Max 650 KB' : 'Max 15 MB'})
                </label>
                <div className="upload-file-row">
                  <button
                    type="button"
                    className="btn-upload-trigger"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={15} />
                    <span>{form.fileName ? `Selected: ${form.fileName}` : 'Choose PDF / Document'}</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.txt"
                    onChange={handleFilePick}
                    style={{ display: 'none' }}
                  />
                  {form.fileBase64 && (
                    <span className="file-ready-badge">
                      <CheckCircle2 size={14} /> Ready to publish
                    </span>
                  )}
                </div>
              </div>

              <div className="fb-modal-footer">
                <button
                  type="button"
                  className="btn-modal-cancel"
                  onClick={() => setUploadModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" disabled={uploading} className="btn-fb-publish">
                  <Plus size={16} />
                  <span>{uploading ? 'Publishing...' : 'Publish Resource'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
