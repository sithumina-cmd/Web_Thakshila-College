import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Trophy,
  Video,
  Upload,
  Plus,
  Trash2,
  Save,
  Image as ImageIcon,
  ExternalLink,
  CheckCircle2,
  Eye,
  ChevronUp,
  ChevronDown
} from 'lucide-react';
import { DEFAULT_SCHOOL_CONFIG } from '../config';
import { compressImageFile } from '../utils/imageHelpers';
import { getDirectImageUrl } from '../utils/driveHelpers';

export function getYouTubeEmbedUrl(url, autoplay = false) {
  if (!url) {
    const base = 'https://www.youtube.com/embed/r1cWbnvVHao';
    return autoplay ? `${base}?autoplay=1&mute=0&playsinline=1&enablejsapi=1` : `${base}?enablejsapi=1`;
  }
  const str = String(url).trim();
  let videoId = 'r1cWbnvVHao';

  const shortMatch = str.match(/youtu\.be\/([a-zA-Z0-9_-]+)/);
  if (shortMatch && shortMatch[1]) {
    videoId = shortMatch[1];
  } else {
    const watchMatch = str.match(/[?&]v=([a-zA-Z0-9_-]+)/);
    if (watchMatch && watchMatch[1]) {
      videoId = watchMatch[1];
    } else {
      const embedMatch = str.match(/\/embed\/([a-zA-Z0-9_-]+)/);
      if (embedMatch && embedMatch[1]) {
        videoId = embedMatch[1];
      }
    }
  }

  const base = `https://www.youtube.com/embed/${videoId}`;
  return autoplay ? `${base}?autoplay=1&mute=0&playsinline=1&enablejsapi=1` : `${base}?enablejsapi=1`;
}

const PHOTO_GROUPS = [
  { num: 1, label: 'Sub-Topic 1', titleKey: 'productivityGroup1Title', subtitleKey: 'productivityGroup1Subtitle' },
  { num: 2, label: 'Sub-Topic 2', titleKey: 'productivityGroup2Title', subtitleKey: 'productivityGroup2Subtitle' },
  { num: 3, label: 'Sub-Topic 3', titleKey: 'productivityGroup3Title', subtitleKey: 'productivityGroup3Subtitle' }
];

function normalizePhotoGroup(groupVal) {
  const num = Number(groupVal);
  return num === 1 || num === 2 || num === 3 ? num : 2;
}

export default function EditProductivityModal({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
  initialGroup = 2
}) {
  const [formData, setFormData] = useState({});
  const [activeGroup, setActiveGroup] = useState(normalizePhotoGroup(initialGroup));
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);
  const itemFileInputRefs = useRef({});
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !prevOpenRef.current) {
      const merged = { ...DEFAULT_SCHOOL_CONFIG, ...(settings || {}) };
      const activePhotos = Array.isArray(merged.productivityPhotos)
        ? merged.productivityPhotos
        : DEFAULT_SCHOOL_CONFIG.productivityPhotos || [];

      setActiveGroup(normalizePhotoGroup(initialGroup));
      setFormData({
        productivityTitle:
          merged.productivityTitle ||
          'National Productivity Awards — 2nd Place in Sri Lanka',
        productivitySinhalaTitle:
          merged.productivitySinhalaTitle ||
          'ජාතික ඵලදායිතා සම්මාන — සමස්ත ලංකා දෙවන ස්ථානය',
        productivitySubtitle:
          merged.productivitySubtitle ||
          'Advanced Level Schools Category | National Productivity Secretariat',
        productivityVideoUrl:
          merged.productivityVideoUrl ||
          'https://youtu.be/r1cWbnvVHao?si=qMkAmTCHn8aDzW_H',
        productivityDesc:
          merged.productivityDesc ||
          DEFAULT_SCHOOL_CONFIG.productivityDesc ||
          '',
        productivityGroup1Title:
          merged.productivityGroup1Title ?? DEFAULT_SCHOOL_CONFIG.productivityGroup1Title,
        productivityGroup1Subtitle:
          merged.productivityGroup1Subtitle ?? DEFAULT_SCHOOL_CONFIG.productivityGroup1Subtitle,
        productivityGroup2Title:
          merged.productivityGroup2Title ?? DEFAULT_SCHOOL_CONFIG.productivityGroup2Title,
        productivityGroup2Subtitle:
          merged.productivityGroup2Subtitle ?? DEFAULT_SCHOOL_CONFIG.productivityGroup2Subtitle,
        productivityGroup3Title:
          merged.productivityGroup3Title ?? DEFAULT_SCHOOL_CONFIG.productivityGroup3Title,
        productivityGroup3Subtitle:
          merged.productivityGroup3Subtitle ?? DEFAULT_SCHOOL_CONFIG.productivityGroup3Subtitle,
        productivityPhotos: activePhotos.map((p, idx) => ({
          ...p,
          id: String(p.id || `prod-photo-${Date.now()}-${idx}`),
          group: normalizePhotoGroup(p.group)
        }))
      });
    }
    prevOpenRef.current = isOpen;
  }, [isOpen, initialGroup, settings]);

  if (!isOpen) return null;

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const getPhotosByGroup = (photosList, groupNum) =>
    (photosList || []).filter((p) => normalizePhotoGroup(p.group) === groupNum);

  const rebuildFromGroups = (photosList, groupNum, updater) => {
    const groups = {
      1: getPhotosByGroup(photosList, 1),
      2: getPhotosByGroup(photosList, 2),
      3: getPhotosByGroup(photosList, 3)
    };
    groups[groupNum] = updater(groups[groupNum]);
    return [...groups[1], ...groups[2], ...groups[3]];
  };

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      const uploaded = [];
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const compressed = await compressImageFile(file, 1200, 0.85);
        if (compressed) {
          uploaded.push({
            id: `prod-photo-${Date.now()}-${i}`,
            group: activeGroup,
            url: compressed,
            title: file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '),
            caption: ''
          });
        }
      }
      if (uploaded.length > 0) {
        setFormData((prev) => ({
          ...prev,
          productivityPhotos: rebuildFromGroups(
            prev.productivityPhotos,
            activeGroup,
            (list) => [...list, ...uploaded]
          )
        }));
      }
    } finally {
      e.target.value = '';
    }
  };

  const handleReplacePhotoFile = async (photoId, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1000, 0.82);
      if (compressed) {
        setFormData((prev) => ({
          ...prev,
          productivityPhotos: (prev.productivityPhotos || []).map((p) =>
            p.id === photoId ? { ...p, url: compressed } : p
          )
        }));
      }
    } finally {
      e.target.value = '';
    }
  };

  const handleAddBlankPhoto = () => {
    const newCard = {
      id: `prod-photo-${Date.now()}`,
      group: activeGroup,
      url: '/Pictures/Front of School.jpeg',
      title: 'Productivity Highlight',
      caption: ''
    };
    setFormData((prev) => ({
      ...prev,
      productivityPhotos: rebuildFromGroups(
        prev.productivityPhotos,
        activeGroup,
        (list) => [...list, newCard]
      )
    }));
  };

  const handleMovePhoto = (photoId, direction) => {
    setFormData((prev) => ({
      ...prev,
      productivityPhotos: rebuildFromGroups(prev.productivityPhotos, activeGroup, (list) => {
        const copy = [...list];
        const idx = copy.findIndex((p) => p.id === photoId);
        const targetIdx = idx + direction;
        if (idx < 0 || targetIdx < 0 || targetIdx >= copy.length) return copy;
        const [item] = copy.splice(idx, 1);
        copy.splice(targetIdx, 0, item);
        return copy;
      })
    }));
  };

  const handleUpdatePhotoField = (photoId, field, value) => {
    setFormData((prev) => {
      const nextValue = field === 'group' ? normalizePhotoGroup(value) : value;
      const updated = (prev.productivityPhotos || []).map((p) =>
        p.id === photoId ? { ...p, [field]: nextValue } : p
      );
      if (field === 'group') {
        return {
          ...prev,
          productivityPhotos: [
            ...getPhotosByGroup(updated, 1),
            ...getPhotosByGroup(updated, 2),
            ...getPhotosByGroup(updated, 3)
          ]
        };
      }
      return { ...prev, productivityPhotos: updated };
    });
  };

  const handleDeletePhoto = (photoId) => {
    setFormData((prev) => ({
      ...prev,
      productivityPhotos: (prev.productivityPhotos || []).filter((p) => p.id !== photoId)
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const orderedPhotos = [
        ...getPhotosByGroup(formData.productivityPhotos, 1),
        ...getPhotosByGroup(formData.productivityPhotos, 2),
        ...getPhotosByGroup(formData.productivityPhotos, 3)
      ].map((p) => ({
        ...p,
        group: normalizePhotoGroup(p.group),
        url: getDirectImageUrl(p.url || '')
      }));

      const normalized = {
        ...formData,
        productivityPhotos: orderedPhotos
      };
      await onSaveSettings(normalized);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const currentEmbed = getYouTubeEmbedUrl(formData.productivityVideoUrl);
  const activeGroupMeta = PHOTO_GROUPS.find((g) => g.num === activeGroup) || PHOTO_GROUPS[1];
  const activeGroupPhotos = getPhotosByGroup(formData.productivityPhotos, activeGroup);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="fb-create-modal productivity-edit-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="fb-modal-header">
          <div className="modal-title-with-icon">
            <Trophy size={22} className="sparkle-gold" />
            <div>
              <h3>Manage Productivity Win (2nd Place in Sri Lanka)</h3>
              <p className="modal-subtitle-text">
                Update documentary video, celebration narrative, and upload victory gallery photos
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn-modal-close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="fb-modal-body">
          {/* Section 1: Award Titles & YouTube Video */}
          <div className="settings-section-card">
            <h4>
              <Video size={16} /> 1. Award Video &amp; Official Headlines
            </h4>

            <div className="fb-meta-grid">
              <div className="meta-field">
                <label>Main Title (English)</label>
                <input
                  type="text"
                  value={formData.productivityTitle || ''}
                  onChange={(e) => handleChange('productivityTitle', e.target.value)}
                  placeholder="National Productivity Awards — 2nd Place in Sri Lanka"
                />
              </div>

              <div className="meta-field">
                <label>Sinhala Heading (විශේෂ සිරස්තලය)</label>
                <input
                  type="text"
                  value={formData.productivitySinhalaTitle || ''}
                  onChange={(e) => handleChange('productivitySinhalaTitle', e.target.value)}
                  placeholder="ජාතික ඵලදායිතා සම්මාන — සමස්ත ලංකා දෙවන ස්ථානය"
                />
              </div>
            </div>

            <div className="meta-field" style={{ marginTop: '10px' }}>
              <label>Subtitle &amp; Category Details</label>
              <input
                type="text"
                value={formData.productivitySubtitle || ''}
                onChange={(e) => handleChange('productivitySubtitle', e.target.value)}
                placeholder="Advanced Level Schools Category | National Productivity Secretariat 2025/2026"
              />
            </div>

            <div className="meta-field" style={{ marginTop: '10px' }}>
              <label>
                <Video size={13} /> YouTube Video Link (යූටියුබ් වීඩියෝ සබැඳිය)
              </label>
              <input
                type="text"
                value={formData.productivityVideoUrl || ''}
                onChange={(e) => handleChange('productivityVideoUrl', e.target.value)}
                placeholder="https://youtu.be/r1cWbnvVHao?si=... or https://www.youtube.com/watch?v=..."
              />
            </div>

            {/* Live Video Embed Preview */}
            <div className="modal-video-preview-wrap" style={{ marginTop: '12px' }}>
              <span className="preview-label">Live Video Player Preview:</span>
              <div className="video-responsive-embed">
                <iframe
                  src={currentEmbed}
                  title="YouTube video player preview"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </div>

            <div className="meta-field" style={{ marginTop: '12px' }}>
              <label>Achievement Narrative &amp; Story (ජයග්‍රහණය පිළිබඳ විස්තරය)</label>
              <textarea
                rows={4}
                value={formData.productivityDesc || ''}
                onChange={(e) => handleChange('productivityDesc', e.target.value)}
                placeholder="Details of the victory, 5S culture, and national distinction..."
              />
            </div>
          </div>

          {/* Section 2: 3 Sub-Topic Photo Galleries (Upload, Organize & Reorder) */}
          <div className="settings-section-card" style={{ marginTop: '16px' }}>
            <div className="card-header-with-add">
              <div>
                <h4>
                  <ImageIcon size={16} /> 2. Photo Galleries (3 Sub-Topics)
                </h4>
                <p className="card-header-sub">
                  Manage the 3 sub-topics, upload photos to any sub-topic, and use Up/Down arrows to set display order.
                </p>
              </div>
            </div>

            {/* Sub-Topic Group Selector Tabs */}
            <div className="prod-group-tabs" role="tablist">
              {PHOTO_GROUPS.map((g) => {
                const count = getPhotosByGroup(formData.productivityPhotos, g.num).length;
                const customTitle = formData[g.titleKey];
                return (
                  <button
                    key={g.num}
                    type="button"
                    role="tab"
                    aria-selected={activeGroup === g.num}
                    className={`prod-group-tab ${activeGroup === g.num ? 'active' : ''}`}
                    onClick={() => setActiveGroup(g.num)}
                  >
                    <span className="prod-group-tab-title">
                      {g.label}
                      {customTitle ? `: ${customTitle.slice(0, 20)}${customTitle.length > 20 ? '…' : ''}` : ''}
                    </span>
                    <span className="prod-group-count-pill">{count}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Sub-Topic Heading & Upload Controls */}
            <div className="prod-group-editor-box">
              <div className="fb-meta-grid">
                <div className="meta-field">
                  <label>{activeGroupMeta.label} Heading / Sub-Topic Title</label>
                  <input
                    type="text"
                    value={formData[activeGroupMeta.titleKey] || ''}
                    onChange={(e) => handleChange(activeGroupMeta.titleKey, e.target.value)}
                    placeholder={`Enter ${activeGroupMeta.label} heading...`}
                  />
                </div>
                <div className="meta-field">
                  <label>{activeGroupMeta.label} Subtitle / Description</label>
                  <input
                    type="text"
                    value={formData[activeGroupMeta.subtitleKey] || ''}
                    onChange={(e) => handleChange(activeGroupMeta.subtitleKey, e.target.value)}
                    placeholder="Short description under this sub-topic..."
                  />
                </div>
              </div>

              <div className="card-header-btn-group" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
                <button
                  type="button"
                  className="btn-inline-add"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload one or more photos from device into this sub-topic"
                >
                  <Upload size={14} />
                  <span>Upload Photos to {activeGroupMeta.label}</span>
                </button>
                <button
                  type="button"
                  className="btn-inline-add"
                  style={{ background: '#f1f5f9', color: '#1e293b', border: '1px solid #cbd5e1' }}
                  onClick={handleAddBlankPhoto}
                  title="Add photo card by URL or preset into this sub-topic"
                >
                  <Plus size={14} />
                  <span>Add Photo Card (URL)</span>
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handlePhotoUpload}
                style={{ display: 'none' }}
              />
            </div>

            <div className="productivity-modal-photos-list" style={{ marginTop: '14px' }}>
              {activeGroupPhotos.length === 0 ? (
                <div className="empty-photos-notice">
                  <CameraPlaceholder />
                  <p>
                    No photos in <strong>{activeGroupMeta.label}</strong> yet. Click{' '}
                    <strong>Upload Photos to {activeGroupMeta.label}</strong> or{' '}
                    <strong>Add Photo Card (URL)</strong> above to add photos!
                  </p>
                </div>
              ) : (
                activeGroupPhotos.map((photo, idx) => (
                  <div key={photo.id} className="repeater-row-card prod-photo-edit-card">
                    <div className="prod-thumb-and-upload">
                      <span className="prod-photo-order-badge">#{idx + 1}</span>
                      <div className="prod-edit-thumb-wrap">
                        <img src={photo.url || '/Pictures/Front of School.jpeg'} alt={photo.title || 'Productivity Photo'} />
                      </div>
                      <button
                        type="button"
                        className="btn-replace-photo"
                        onClick={() => itemFileInputRefs.current[photo.id]?.click()}
                        title="Upload replacement image for this photo"
                      >
                        <Upload size={12} />
                        <span>Change</span>
                      </button>
                      <input
                        ref={(el) => {
                          if (el) itemFileInputRefs.current[photo.id] = el;
                          else delete itemFileInputRefs.current[photo.id];
                        }}
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={(e) => handleReplacePhotoFile(photo.id, e)}
                      />
                    </div>

                    <div className="prod-edit-fields-wrap">
                      <div className="fb-meta-grid">
                        <div className="meta-field">
                          <label>Photo Title / Moment</label>
                          <input
                            type="text"
                            value={photo.title || ''}
                            onChange={(e) => handleUpdatePhotoField(photo.id, 'title', e.target.value)}
                            placeholder="e.g. Award Ceremony at BMICH"
                          />
                        </div>
                        <div className="meta-field">
                          <label>Sub-Topic Group</label>
                          <select
                            value={normalizePhotoGroup(photo.group)}
                            onChange={(e) => handleUpdatePhotoField(photo.id, 'group', e.target.value)}
                          >
                            <option value={1}>Sub-Topic 1</option>
                            <option value={2}>Sub-Topic 2</option>
                            <option value={3}>Sub-Topic 3</option>
                          </select>
                        </div>
                      </div>
                      <div className="meta-field" style={{ marginTop: '6px' }}>
                        <label>Photo Image URL / Path</label>
                        <input
                          type="text"
                          value={photo.url || ''}
                          onChange={(e) => handleUpdatePhotoField(photo.id, 'url', e.target.value)}
                          placeholder="/Pictures/... or https://..."
                        />
                      </div>
                      <div className="meta-field" style={{ marginTop: '6px' }}>
                        <label>Caption / Short Description</label>
                        <input
                          type="text"
                          value={photo.caption || ''}
                          onChange={(e) => handleUpdatePhotoField(photo.id, 'caption', e.target.value)}
                          placeholder="e.g. Principal and teachers receiving the All-Island 2nd Place award."
                        />
                      </div>
                    </div>

                    <div className="prod-photo-action-col">
                      <button
                        type="button"
                        className="btn-inline-move"
                        disabled={idx === 0}
                        onClick={() => handleMovePhoto(photo.id, -1)}
                        title="Move Earlier (Left)"
                        style={{ opacity: idx === 0 ? 0.35 : 1, cursor: idx === 0 ? 'not-allowed' : 'pointer' }}
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn-inline-move"
                        disabled={idx === activeGroupPhotos.length - 1}
                        onClick={() => handleMovePhoto(photo.id, 1)}
                        title="Move Later (Right)"
                        style={{
                          opacity: idx === activeGroupPhotos.length - 1 ? 0.35 : 1,
                          cursor: idx === activeGroupPhotos.length - 1 ? 'not-allowed' : 'pointer'
                        }}
                      >
                        <ChevronDown size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn-inline-del"
                        onClick={() => handleDeletePhoto(photo.id)}
                        title="Delete this photo"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="fb-modal-footer">
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary-action"
              disabled={saving}
            >
              <Save size={15} />
              <span>{saving ? 'Saving...' : 'Save & Publish Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CameraPlaceholder() {
  return (
    <div style={{ textAlign: 'center', padding: '16px 0', color: '#94a3b8' }}>
      <ImageIcon size={32} style={{ margin: '0 auto 8px', opacity: 0.6 }} />
    </div>
  );
}
