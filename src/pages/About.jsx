import React, { useState, useRef } from 'react';
import {
  Target,
  Compass,
  BookOpen,
  Shield,
  MapPin,
  Edit,
  Flag,
  Music,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Trophy,
  Quote,
  GraduationCap,
  UserCheck,
  Award,
  Landmark,
  CreditCard,
  Building2,
  Maximize2,
  Circle
} from 'lucide-react';
import SchoolCrest from '../components/SchoolCrest';
import EditAboutModal from '../components/EditAboutModal';
import { DEFAULT_SCHOOL_CONFIG } from '../config';
import { renderFormattedParagraphs } from '../utils/formatText';

export default function About({
  settings,
  principals,
  isAdmin,
  isEditMode,
  onOpenEditSettingsModal,
  onSaveSettings
}) {
  // Merge live settings with defaults so all 6 sections always have rich values
  const s = { ...DEFAULT_SCHOOL_CONFIG, ...(settings || {}) };

  const pastPrincipals = Array.isArray(principals)
    ? principals
    : Array.isArray(s.pastPrincipals)
    ? s.pastPrincipals
    : Array.isArray(s.principals)
    ? s.principals
    : DEFAULT_SCHOOL_CONFIG.pastPrincipals || [];

  const notableAccomplishments =
    Array.isArray(s.notableAccomplishments) && s.notableAccomplishments.length > 0
      ? s.notableAccomplishments
      : DEFAULT_SCHOOL_CONFIG.notableAccomplishments;

  // Modals & Anthem Audio Player State
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [aboutModalInitialTab, setAboutModalInitialTab] = useState('vision');
  const [anthemPlaying, setAnthemPlaying] = useState(false);
  const [anthemMuted, setAnthemMuted] = useState(false);
  const [anthemCurrentTime, setAnthemCurrentTime] = useState(0);
  const [anthemDuration, setAnthemDuration] = useState(0);
  const anthemAudioRef = useRef(null);

  const formatAudioTime = (sec) => {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const mins = Math.floor(sec / 60);
    const secs = Math.floor(sec % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleToggleAnthemPlay = () => {
    const audio = anthemAudioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  const handleToggleAnthemMute = () => {
    const audio = anthemAudioRef.current;
    if (!audio) return;
    audio.muted = !audio.muted;
    setAnthemMuted(audio.muted);
  };

  const handleAnthemSeek = (e) => {
    const audio = anthemAudioRef.current;
    const nextTime = Number(e.target.value);
    if (!audio || !Number.isFinite(nextTime)) return;
    audio.currentTime = nextTime;
    setAnthemCurrentTime(nextTime);
  };

  // Past Principals sorted chronologically (1992 – 2024)
  const sortedPrincipals = [...pastPrincipals].sort((a, b) => (a.order || 0) - (b.order || 0));

  const openSectionEditor = (tabId) => {
    setAboutModalInitialTab(tabId);
    setIsAboutModalOpen(true);
  };

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const renderEditSectionBtn = (tabId, label = 'Edit Section') => {
    if (!isAdmin || !isEditMode) return null;
    return (
      <button
        type="button"
        className="btn-section-admin-edit"
        onClick={() => openSectionEditor(tabId)}
      >
        <Edit size={14} />
        <span>{label}</span>
      </button>
    );
  };

  const renderPrincipalMessage = (rawText) => {
    if (!rawText) return null;
    const paragraphs = String(rawText)
      .split(/\r?\n\s*\r?\n/)
      .map((p) => p.replace(/\r/g, ''))
      .filter((p) => p.trim().length > 0);

    return paragraphs.map((para, idx) => {
      const lines = para.split('\n');
      return (
        <p key={idx} className="principal-msg-paragraph">
          {lines.map((line, lIdx) => {
            const leadingMatch = line.match(/^[ \t]+/);
            let formattedLine = line;

            if (leadingMatch) {
              const spaceCount = leadingMatch[0].length;
              formattedLine = '\u00A0'.repeat(spaceCount) + line.slice(spaceCount);
            } else if (lIdx === 0) {
              // Ensure 6-space paragraph indentation
              formattedLine = '\u00A0'.repeat(6) + line;
            }

            return (
              <React.Fragment key={lIdx}>
                {lIdx > 0 && <br />}
                {formattedLine}
              </React.Fragment>
            );
          })}
        </p>
      );
    });
  };

  return (
    <div className="page-about">
      {/* Page Banner with Logo before title */}
      <section className="subpage-banner about-banner">
        <div className="container subpage-banner-inner">
          <div className="subpage-title-with-logo">
            <SchoolCrest size={76} src={s.schoolLogo || '/Pictures/School Logo.png'} />
            <div>
              <span className="subpage-eyebrow">EST. {s.foundedYear || '1938'} • OUR HERITAGE & IDENTITY</span>
              <h1>About {s.schoolName || 'Thakshila College - Gampaha'}</h1>
              <p className="subpage-si-title">
                {s.motto || 'Knowledge Gives Discipline'} • {s.locationDetails || s.address}
              </p>
            </div>
          </div>

          {isAdmin && isEditMode && (
            <div className="subpage-admin-btn-box">
              <button
                type="button"
                onClick={() => openSectionEditor('vision')}
                className="btn-banner-post"
              >
                <Edit size={16} />
                <span>Edit About Page Content</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Quick Section Navigation Strip */}
      <nav className="about-quick-nav-bar" aria-label="About Page Sections">
        <div className="container about-quick-nav-inner">
          <button type="button" onClick={() => scrollToSection('sec-vision')}>
            1. Vision &amp; Mission
          </button>
          <button type="button" onClick={() => scrollToSection('sec-principal')}>
            2. Principal's Message
          </button>
          <button type="button" onClick={() => scrollToSection('sec-history')}>
            3. History &amp; Present
          </button>
          <button type="button" onClick={() => scrollToSection('sec-identity')}>
            4. School Identity
          </button>
          <button type="button" onClick={() => scrollToSection('sec-achievements')}>
            5. Achievements
          </button>
          <button type="button" onClick={() => scrollToSection('sec-profile')}>
            6. School Profile
          </button>
        </div>
      </nav>

      <div className="container about-content-wrapper">
        {/* ============================================================
            1. VISION & MISSION
           ============================================================ */}
        <section id="sec-vision" className="about-structured-section">
          <div className="about-section-top-bar">
            <div className="section-title-cluster">
              <span className="section-number-pill">01</span>
              <div>
                <span className="section-eyebrow">GUIDING PURPOSE & DIRECTION</span>
                <h2>Vision & Mission</h2>
              </div>
            </div>
            {renderEditSectionBtn('vision', 'Edit Vision & Mission')}
          </div>

          <div className="vision-mission-grid">
            <div className="vm-card vision">
              <h3 className="vm-card-title">
                <Circle size={10} fill="currentColor" strokeWidth={0} className="vm-bullet-icon" />
                <span>දැක්ම</span>
              </h3>
              <p>{s.vision}</p>
            </div>

            <div className="vm-card mission">
              <h3 className="vm-card-title">
                <Circle size={10} fill="currentColor" strokeWidth={0} className="vm-bullet-icon" />
                <span>මෙහෙවර</span>
              </h3>
              <p>{s.mission}</p>
            </div>
          </div>
        </section>

        {/* ============================================================
            2. PRINCIPAL'S MESSAGE
           ============================================================ */}
        <section id="sec-principal" className="about-structured-section">
          <div className="about-section-top-bar">
            <div className="section-title-cluster">
              <span className="section-number-pill">02</span>
              <div>
                <span className="section-eyebrow">LEADERSHIP GREETING</span>
                <h2>Principal's Message</h2>
              </div>
            </div>
            {renderEditSectionBtn('principal', "Edit Principal's Message")}
          </div>

          <div className="principal-message-card">
            <div className="principal-msg-portrait-col">
              <div className="principal-msg-photo-frame">
                <img
                  src={s.principalMessageImage || '/Pictures/principal-office-1.jpg'}
                  alt={s.principalName || 'College Principal'}
                  className="principal-msg-photo"
                />
              </div>
              <div className="principal-msg-nameplate">
                <h4>{s.principalName}</h4>
                <span>{s.principalDesignation}</span>
              </div>
            </div>

            <div className="principal-msg-content-col">
              <div className="msg-quote-badge">
                <Quote size={20} />
              </div>
              <h3>{s.principalMessageTitle}</h3>
              <div className="principal-msg-paragraphs">
                {renderPrincipalMessage(s.principalMessage)}
              </div>
              <div className="principal-msg-signature">
                <UserCheck size={16} />
                <div>
                  <strong>{s.principalName}</strong>
                  <span>{s.principalDesignation}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            3. OUR HISTORY AND PRESENT (අපගේ ඉතිහාසය සහ වර්තමානය)
           ============================================================ */}
        <section id="sec-history" className="about-structured-section history-present-section">
          <div className="about-section-top-bar">
            <div className="section-title-cluster">
              <span className="section-number-pill">03</span>
              <div>
                <span className="section-eyebrow">FOUNDING HERITAGE, EVOLUTION &amp; PRESENT EXCELLENCE</span>
                <h2>Our History and Present</h2>
              </div>
            </div>
            {renderEditSectionBtn('history', 'Edit History & Present')}
          </div>

          {/* Simplified History & Present Article: Clean Text Paragraphs with Headers & Founding Principal Photo */}
          <div className="history-simple-article-card">
            {/* Lead Overview Paragraph */}
            {s.historyIntro && (
              <p className="history-simple-lead">
                {s.historyIntro}
              </p>
            )}

            {/* Subsection 1: Our Beginning with Mr./Mrs. Yapa Dissanayake's Picture */}
            <div className="history-simple-block">
              <h3 className="history-simple-heading">
                <span className="heading-bullet" /> Our Beginning
              </h3>

              <div className="history-beginning-simple-layout">
                {/* Founding Principal Photo Box */}
                <div className="founding-principal-simple-card">
                  <div className="founding-principal-photo-wrap">
                    <img
                      src={s.firstPrincipalImage || '/Pictures/principal-office-vintage.jpg'}
                      alt={s.firstPrincipalName || 'Founding Principal'}
                      className="founding-principal-img"
                    />
                  </div>
                  <div className="founding-principal-info">
                    <h4>{s.firstPrincipalName || 'Mrs. Yapa Dissanayake'}</h4>
                    <span className="founding-principal-title">
                      {s.firstPrincipalTitle || 'Founding Principal (1992 – 2002)'}
                    </span>
                    <span className="founding-principal-tenure">
                      {s.firstPrincipalTenure || '1992.06.15 – 2002.03.14'}
                    </span>
                  </div>
                </div>

                {/* Beginning Narrative Paragraphs */}
                <div className="history-beginning-text-flow">
                  <p>
                    {s.historyBeginningText ||
                      'Gampaha Thakshila Maha Vidyalaya was inaugurated on Monday, 15th July 1992 at 10.14 am at an auspicious moment. By the year 2026, Thakshila Vidyalaya celebrates 35 years of proud history.'}
                  </p>
                  <p>
                    The school commenced under the dedicated leadership of Founding Principal{' '}
                    <strong>{s.firstPrincipalName || 'Mrs. Yapa Dissanayake'}</strong>, with a pioneering staff of{' '}
                    <strong>{s.startingStaff || '6 Teachers'}</strong> and{' '}
                    <strong>{s.startingStudents || 'nearly 60 students in three Grade 6 classes'}</strong>.
                    Through unwavering commitment, discipline, and community support, the foundation was laid for what has become one of Gampaha's most distinguished educational institutions.
                  </p>
                </div>
              </div>
            </div>

            {/* Subsection 2: Thakshila Today */}
            <div className="history-simple-block">
              <h3 className="history-simple-heading">
                <span className="heading-bullet" /> Thakshila Today
              </h3>
              <div className="history-simple-paragraphs">
                {(s.historyTodayText ||
                  'Today, Thakshila is a leading 1AB mixed school in the region, where over 2,000 students study from Grade 6 to Grade 11 and in the Advanced Level streams of Science, Mathematics, Commerce and Arts, in both Sinhala and Bilingual mediums.\n\nUnder the leadership of the present Principal, Mr. T. M. Premavansha, and with the guidance of 94 teachers, the school is committed to creating a perfect generation of students, rich in virtues and excellent personality, through a quality teaching-learning process.'
                )
                  .split(/\r?\n\s*\r?\n/)
                  .map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
              </div>
            </div>

            {/* Subsection 3: Academic Excellence */}
            <div className="history-simple-block">
              <h3 className="history-simple-heading">
                <span className="heading-bullet" /> Academic Excellence
              </h3>
              <div className="history-simple-paragraphs">
                {(s.historyAcademicText ||
                  'For several years, the school has earned a reputation among the leading schools in the Gampaha Zone through the results of the G.C.E. (Ordinary Level) and G.C.E. (Advanced Level) examinations.\n\nOur aim is to produce disciplined, law-abiding citizens who can fearlessly face future challenges through co-curricular and extracurricular activities.'
                )
                  .split(/\r?\n\s*\r?\n/)
                  .map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
              </div>
            </div>

            {/* Subsection 4: Beyond the Classroom */}
            <div className="history-simple-block">
              <h3 className="history-simple-heading">
                <span className="heading-bullet" /> Beyond the Classroom
              </h3>
              <div className="history-simple-paragraphs">
                {(s.historyBeyondText ||
                  'Our students continuously achieve national and regional victories across diverse co-curricular and extracurricular fields, building leadership, character, and team spirit.\n\nKey activity spheres include Sports, Athletics and Aesthetics (Track & Field, Stage Drama, Music, Traditional Dance, and Literary Competitions), Science, Technology & Mathematics (STEM innovations, Science Olympiads, and IT exhibitions), Social Sciences (Parliamentary Debating, Commerce Society, and United Nations Assemblies), as well as Cadetting, Astronomy, Chess, Karate, Scouting, and Environmental Pioneers.'
                )
                  .split(/\r?\n\s*\r?\n/)
                  .map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
              </div>
            </div>

            {/* Subsection 5: A Proud Achievement — National Productivity Awards */}
            <div className="history-simple-block">
              <h3 className="history-simple-heading">
                <span className="heading-bullet" /> A Proud Achievement — National Productivity Awards
              </h3>
              <div className="history-simple-paragraphs">
                <p>
                  {s.historyAchievementText ||
                    'Second Place in the Advanced Level Schools category at the National Productivity Awards Competition 2025/26, organized by the National Productivity Secretariat, for building an exemplary productivity culture within the school.'}
                </p>
              </div>
            </div>

            {/* Subsection 6: Our School Environment */}
            <div className="history-simple-block">
              <h3 className="history-simple-heading">
                <span className="heading-bullet" /> Our School Environment
              </h3>
              <div className="history-simple-paragraphs">
                {(s.historyEnvironmentText ||
                  'Though situated on a limited land close to the main city, the school provides excellent facilities including laboratories, computer units, smart classrooms, media unit, sports, aesthetics, home science and subject units.\n\nWith proper waste management and a beautifully maintained premises, Thakshila has become a pleasant place for all, supported by its teachers, parents, old students and well-wishers.\n\nGampaha Thakshila Vidyalaya, with a heritage of 35 years, shines as a proud school.'
                )
                  .split(/\r?\n\s*\r?\n/)
                  .map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
              </div>
            </div>
          </div>

          {/* ============================================================
              4. PAST PRINCIPALS (ආදි විදුහල්පතිවරුන්) - Clean, Compact Grid
             ============================================================ */}
          <div className="about-subsection-box past-principals-subsection">
            <div className="past-principals-header">
              <h3 className="past-principals-title">
                <span className="heading-bullet" /> Past Principals
              </h3>
              <span className="past-principals-subtitle">
                1992 – Present
              </span>
            </div>

            {/* Compact Principals Grid */}
            <div className="past-principals-compact-grid">
              {sortedPrincipals.map((p, idx) => (
                <div key={p.id || idx} className="past-principal-compact-card">
                  <div className="past-principal-card-head">
                    <span className="past-principal-order">#{String(p.order || idx + 1).padStart(2, '0')}</span>
                    <span className="past-principal-period">{p.period}</span>
                  </div>
                  <h4 className="past-principal-name">{p.name}</h4>
                  <div className="past-principal-meta">
                    <span className="past-principal-role">{p.designation || 'Principal'}</span>
                    <span className="past-principal-tenure">{p.tenure}</span>
                    {p.duration && <span className="past-principal-duration">({p.duration})</span>}
                  </div>
                </div>
              ))}

              {/* Current / Incumbent Principal - styled same as other parts */}
              {!sortedPrincipals.some(
                (p) =>
                  (p.name || '').toLowerCase().includes('premawansa') ||
                  (p.name || '').toLowerCase().includes('premavansha')
              ) && (
                <div className="past-principal-compact-card current-principal-compact-card">
                  <div className="past-principal-card-head">
                    <span className="past-principal-order">
                      #{String(sortedPrincipals.length + 1).padStart(2, '0')}
                    </span>
                    <span className="past-principal-period">2024 – Present</span>
                  </div>
                  <h4 className="past-principal-name">{s.principalName || 'Mr. T. M. Premawansa'}</h4>
                  <div className="past-principal-meta">
                    <span className="past-principal-role current-role">Incumbent Principal</span>
                    <span className="past-principal-tenure">2024.01.08 – Present</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ============================================================
            4. SCHOOL IDENTITY (EMBLEM, MOTTO, FLAG & COLORS, ANTHEM)
           ============================================================ */}
        <section id="sec-identity" className="about-structured-section">
          <div className="about-section-top-bar">
            <div className="section-title-cluster">
              <span className="section-number-pill">04</span>
              <div>
                <span className="section-eyebrow">EMBLEM, MOTTO, FLAG & ANTHEM</span>
                <h2>School Identity</h2>
              </div>
            </div>
            {renderEditSectionBtn('identity', 'Edit School Identity')}
          </div>

          {/* Flag Spotlight (Identical to Home Page) */}
          <div className="home-flag-card">
            <div className="home-flag-image-box">
              <img
                src={s.flagImage || '/Pictures/School Flag.jpeg'}
                alt={s.flagTitle || 'Thakshila College Flag'}
                className="home-flag-image"
                loading="lazy"
              />
              <div className="home-flag-image-badge">
                <Shield size={14} />
                <span>COLLEGE ENSIGN • MAROON &amp; GOLD</span>
              </div>
            </div>
            <div className="home-flag-content-box">
              <span className="section-eyebrow">
                <Shield size={13} /> OFFICIAL EMBLEM &amp; HERITAGE
              </span>
              <h2 className="home-flag-title">
                {s.flagTitle || 'The College Flag — Symbol of Pride & Valour'}
              </h2>
              <div className="home-flag-caption-wrap">
                {renderFormattedParagraphs(
                  s.flagCaption ||
                    'Fluttering proudly in maroon and gold, the Thakshila College flag embodies decades of academic excellence, discipline, and noble Buddhist traditions. It stands as a beacon of honor and wisdom for generations of Thakshilians.',
                  'home-flag-caption'
                )}
              </div>
            </div>
          </div>

          {/* Emblem Meaning + School Motto Two-Column Grid */}
          <div className="identity-dual-grid">
            <div className="identity-detail-card">
              <div className="emblem-display-row">
                <SchoolCrest size={82} src={s.schoolLogo || '/Pictures/School Logo.png'} />
                <div>
                  <span className="identity-mini-tag">COLLEGE CREST</span>
                  <h3>{s.emblemMeaningTitle}</h3>
                </div>
              </div>
              <p>{s.emblemMeaning}</p>
            </div>

            <div className="identity-detail-card motto-card-accent">
              <div className="motto-crest-header">
                <Shield size={28} className="motto-shield-icon" />
                <div>
                  <span className="identity-mini-tag">SCHOOL MOTTO</span>
                  <h3>&ldquo;{s.motto}&rdquo;</h3>
                </div>
              </div>
              <p>{s.mottoMeaning}</p>
              <div className="motto-pill-footer">
                <Award size={14} />
                <span>Atta Deepa Viharatha — Be a Lamp Unto the World</span>
              </div>
            </div>
          </div>

          {/* School Anthem Box */}
          <div className="school-anthem-card">
            <div className="anthem-header">
              <div className="anthem-icon-circle">
                <Music size={24} />
              </div>
              <div>
                <span className="identity-mini-tag">OFFICIAL COLLEGE SONG</span>
                <h3>{s.anthemTitle}</h3>
              </div>
            </div>
            <div
              className="anthem-audio-player-box"
              onContextMenu={(e) => e.preventDefault()}
            >
              <div className="anthem-audio-label">
                <Music size={16} />
                <span>Listen to Official College Song</span>
              </div>
              <div className="anthem-custom-controls">
                <button
                  type="button"
                  className="anthem-play-btn"
                  onClick={handleToggleAnthemPlay}
                  aria-label={anthemPlaying ? 'Pause College Song' : 'Play College Song'}
                  title={anthemPlaying ? 'Pause' : 'Play'}
                >
                  {anthemPlaying ? <Pause size={18} /> : <Play size={18} />}
                </button>
                <span className="anthem-time-text">
                  {formatAudioTime(anthemCurrentTime)} / {formatAudioTime(anthemDuration)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={anthemDuration || 0}
                  step="0.1"
                  value={anthemCurrentTime}
                  onChange={handleAnthemSeek}
                  className="anthem-seek-slider"
                  aria-label="Seek College Song"
                />
                <button
                  type="button"
                  className="anthem-mute-btn"
                  onClick={handleToggleAnthemMute}
                  aria-label={anthemMuted ? 'Unmute College Song' : 'Mute College Song'}
                  title={anthemMuted ? 'Unmute' : 'Mute'}
                >
                  {anthemMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                </button>
              </div>
              <audio
                ref={anthemAudioRef}
                preload="metadata"
                controlsList="nodownload noplaybackrate"
                src={s.anthemAudio || '/Audio/thakshila-pasal-geeya.mp3'}
                onLoadedMetadata={(e) => setAnthemDuration(e.currentTarget.duration || 0)}
                onTimeUpdate={(e) => setAnthemCurrentTime(e.currentTarget.currentTime || 0)}
                onPlay={() => setAnthemPlaying(true)}
                onPause={() => setAnthemPlaying(false)}
                onEnded={() => {
                  setAnthemPlaying(false);
                  setAnthemCurrentTime(0);
                }}
              />
            </div>
            <div className="anthem-lyrics-box">
              {(s.anthemLyrics || '').split('\n\n').map((stanza, idx) => (
                <p key={idx} className="anthem-stanza">
                  {stanza.split('\n').map((line, lIdx) => (
                    <React.Fragment key={lIdx}>
                      {line}
                      {lIdx < stanza.split('\n').length - 1 && <br />}
                    </React.Fragment>
                  ))}
                </p>
              ))}
            </div>
          </div>
        </section>

        {/* ============================================================
            5. ACHIEVEMENTS (O/L, A/L, ALL-ISLAND SPORTS, HOUSES)
           ============================================================ */}
        <section id="sec-achievements" className="about-structured-section">
          <div className="about-section-top-bar">
            <div className="section-title-cluster">
              <span className="section-number-pill">05</span>
              <div>
                <span className="section-eyebrow">NATIONAL PRODUCTIVITY & HONORS</span>
                <h2>Achievements</h2>
              </div>
            </div>
            {renderEditSectionBtn('achievements', 'Edit Achievements')}
          </div>

          {/* Award Emblem Showcase + Notable Accomplishments */}
          <div className="accomplishments-showcase-grid">
            <div className="accomplishments-photo-card">
              <div className="accomplishments-img-wrap">
                <img
                  src={s.achievementsImage || '/Pictures/Productivity Logo.png'}
                  alt={s.achievementsImageCaption || 'National Productivity Honor'}
                />
              </div>
              <p className="accomplishments-img-caption">{s.achievementsImageCaption}</p>
            </div>

            <div className="notable-accomplishments-list">
              {notableAccomplishments.map((item, idx) => (
                <div key={idx} className="accomplishment-item-card">
                  <div className="accomplishment-head">
                    <span className="accomplishment-badge">
                      <Trophy size={12} /> {item.badge}
                    </span>
                    <h4>{item.title}</h4>
                  </div>
                  <p>{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ============================================================
            6. SCHOOL PROFILE & GOVERNANCE BOUNDARIES
           ============================================================ */}
        <section id="sec-profile" className="about-structured-section">
          <div className="about-section-top-bar">
            <div className="section-title-cluster">
              <span className="section-number-pill">06</span>
              <div>
                <span className="section-eyebrow">OFFICIAL INSTITUTIONAL &amp; ADMINISTRATIVE PROFILE</span>
                <h2>School Profile &amp; Governance</h2>
              </div>
            </div>
            {renderEditSectionBtn('profile', 'Edit School Profile')}
          </div>

          <div className="about-subsection-box institutional-specs-box" style={{ marginTop: 0 }}>
            <div className="institutional-specs-header">
              <div className="specs-header-icon">
                <Landmark size={22} />
              </div>
              <div>
                <span className="subsection-eyebrow">MINISTRY OF EDUCATION &amp; ADMINISTRATIVE RECORDS</span>
                <h3 className="subsection-heading">School Details &amp; Governance Boundaries</h3>
                <p className="subsection-subtext">
                  Official classification, administrative boundaries, land records, and School Development Committee (SDC) accounts.
                </p>
              </div>
            </div>

            <div className="institutional-specs-grid">
              <div className="spec-card">
                <div className="spec-icon-box type">
                  <GraduationCap size={20} />
                </div>
                <div className="spec-content">
                  <span className="spec-label">Type of School</span>
                  <strong className="spec-value">{s.schoolType || '1AB'}</strong>
                  <span className="spec-note">Senior Secondary Collegiate School</span>
                </div>
              </div>

              <div className="spec-card account-spec-card">
                <div className="spec-icon-box account">
                  <CreditCard size={20} />
                </div>
                <div className="spec-content">
                  <span className="spec-label">School Development Account Number</span>
                  <strong className="spec-value account-number">{s.schoolDevelopmentAccount || '026100150031366'}</strong>
                  <span className="spec-note">Official School Development Committee (SDC) Account</span>
                </div>
              </div>

              <div className="spec-card">
                <div className="spec-icon-box land">
                  <Maximize2 size={20} />
                </div>
                <div className="spec-content">
                  <span className="spec-label">Land Area</span>
                  <strong className="spec-value">{s.landArea || '1 acre, 26.65 perches'}</strong>
                  <span className="spec-note">Official Campus &amp; Grounds</span>
                </div>
              </div>

              <div className="spec-card">
                <div className="spec-icon-box zone">
                  <Compass size={20} />
                </div>
                <div className="spec-content">
                  <span className="spec-label">Education Zone</span>
                  <strong className="spec-value">{s.educationZone || 'Gampaha'}</strong>
                  <span className="spec-note">Western Provincial Department of Education</span>
                </div>
              </div>

              <div className="spec-card">
                <div className="spec-icon-box division">
                  <BookOpen size={20} />
                </div>
                <div className="spec-content">
                  <span className="spec-label">Education Division</span>
                  <strong className="spec-value">{s.educationDivision || 'Gampaha'}</strong>
                  <span className="spec-note">Zonal Education Office</span>
                </div>
              </div>

              <div className="spec-card">
                <div className="spec-icon-box secretariat">
                  <Building2 size={20} />
                </div>
                <div className="spec-content">
                  <span className="spec-label">Divisional Secretariat Office</span>
                  <strong className="spec-value">{s.divisionalSecretariat || 'Gampaha'}</strong>
                  <span className="spec-note">Public Administration &amp; Divisional Secretariat</span>
                </div>
              </div>

              <div className="spec-card">
                <div className="spec-icon-box gn">
                  <MapPin size={20} />
                </div>
                <div className="spec-content">
                  <span className="spec-label">Grama Niladhari Division</span>
                  <strong className="spec-value">{s.gramaNiladhariDivision || 'Bandiyamulla'}</strong>
                  <span className="spec-note">Local Grama Niladhari Administrative Area</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Edit About Page Content & Images Modal */}
      <EditAboutModal
        isOpen={isAboutModalOpen}
        onClose={() => setIsAboutModalOpen(false)}
        settings={{
          ...s,
          pastPrincipals
        }}
        onSaveSettings={onSaveSettings}
        initialSection={aboutModalInitialTab}
      />
    </div>
  );
}
