import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronDown,
  Film,
  LogOut,
  Menu,
  SlidersHorizontal,
  Upload,
  User,
  X,
} from 'lucide-react';
import AsciiBackground from '../components/AsciiBackground';
import Footer from '../components/Footer';
import { useAuth } from '../context/AuthContext';
import { saveViewerJob } from '../utils/mediaStore';

const COLOR_MODES = [
  { id: 'green', label: 'Green' },
  { id: 'white', label: 'White' },
  { id: 'original', label: 'Original' },
];

const CHARSET_LABELS = {
  classic: 'Classic',
  blocks: 'Blocks',
  binary: 'Binary',
};

const MEDIA_EXTENSION_RE = /\.(jpe?g|png|gif|webp|bmp|svg|mp4|webm|mov|ogg|m4v)$/i;
const VIDEO_EXTENSION_RE = /\.(mp4|webm|mov|ogg|m4v)$/i;

function isSupportedMediaFile(file) {
  if (!file) return false;
  if (file.type?.startsWith('image/') || file.type?.startsWith('video/')) {
    return true;
  }
  return !file.type && MEDIA_EXTENSION_RE.test(file.name || '');
}

function isVideoFile(file) {
  if (!file) return false;
  return file.type?.startsWith('video/') || VIDEO_EXTENSION_RE.test(file.name || '');
}

function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const fileInputRef = useRef(null);
  const menuRef = useRef(null);

  const [avatarError, setAvatarError] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false); // Collapsed by default on mobile (<640px)
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileError, setFileError] = useState('');
  const [converting, setConverting] = useState(false);
  const [convertError, setConvertError] = useState('');

  // Conversion settings
  const [width, setWidth] = useState(120);
  const [charset, setCharset] = useState('classic');
  const [colorMode, setColorMode] = useState('white');
  const [invert, setInvert] = useState(false);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.photoURL]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Close mobile hamburger menu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return undefined;

    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const handleFile = (file) => {
    if (!file) return;

    if (!isSupportedMediaFile(file)) {
      setFileError('Unsupported file type. Please choose an image/* or video/* file.');
      return;
    }

    setFileError('');
    setConvertError('');
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const clearFile = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl('');
    setSelectedFile(null);
    setFileError('');
    setConvertError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setIsDragging(false);
    }
  };

  const persistJob = async () => {
    if (!selectedFile) {
      setConvertError('Please select an image or video first.');
      return false;
    }

    setConvertError('');
    setConverting(true);
    try {
      await saveViewerJob({
        file: selectedFile,
        settings: {
          cols: width,
          charset,
          colorMode,
          invert,
        },
      });
      return true;
    } catch (err) {
      console.error('[ASCII Verse] Failed to save job:', err);
      setConvertError('Could not save your file to local storage (IndexedDB). Please try again.');
      return false;
    } finally {
      setConverting(false);
    }
  };

  const handleOpenViewer = async () => {
    if (!selectedFile) {
      setConvertError('Please select an image or video first.');
      return;
    }

    // Open blank tab synchronously inside the click gesture so popup blockers allow it
    const popup = window.open('about:blank', '_blank');
    if (popup && popup.document) {
      popup.document.title = 'Loading — ASCII Verse';
      popup.document.body.style.cssText =
        'margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#000;color:#fff;font-family:monospace;letter-spacing:0.16em;font-size:12px;';
      popup.document.body.textContent = 'LOADING ASCII VIEWER...';
    }

    const saved = await persistJob();
    if (!saved) {
      if (popup && !popup.closed) popup.close();
      return;
    }

    if (popup && !popup.closed) {
      popup.location.href = '/viewer';
    } else {
      setConvertError('Popup blocked by your browser. Allow popups or tap "Open /viewer in this tab".');
    }
  };

  const handleOpenViewerHere = async () => {
    const saved = await persistJob();
    if (!saved) return;
    navigate('/viewer');
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      console.error('[ASCII Verse] Logout failed:', err);
    } finally {
      setLoggingOut(false);
    }
  };

  const isVideo = isVideoFile(selectedFile);
  const displayIdentity = user?.email || user?.displayName || 'operator';

  const renderAvatar = (sizeClass) =>
    user?.photoURL && !avatarError ? (
      <img
        src={user.photoURL}
        alt={displayIdentity}
        onError={() => setAvatarError(true)}
        referrerPolicy="no-referrer"
        className={`${sizeClass} border border-outline-variant object-cover`}
      />
    ) : (
      <div
        aria-hidden="true"
        className={`${sizeClass} flex items-center justify-center bg-surface-container border border-outline-variant text-accent`}
      >
        <User className="w-4 h-4" />
      </div>
    );

  return (
    <div className="relative min-h-[100dvh] w-full flex flex-col overflow-x-hidden bg-black">
      <AsciiBackground opacity={0.78} />

      {/* Top Navbar: Hamburger menu on mobile (<640px), full menu on tablet/desktop (sm:+) */}
      <header className="relative z-20 w-full border-b border-outline-variant bg-black/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-sm sm:py-gutter-md flex items-center justify-between gap-gutter-sm">
          {/* Logo */}
          <Link
            to="/dashboard"
            className="min-h-[48px] sm:min-h-0 flex items-center gap-gutter-sm group focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent"
          >
            <span
              aria-hidden="true"
              className="inline-flex items-center justify-center border border-accent bg-surface-container-low px-gutter-sm py-gutter-xs text-[12px] font-semibold text-accent shadow-[0_0_14px_rgba(255,255,255,0.38)]"
            >
              &gt;_
            </span>
            <span className="text-[15px] font-semibold text-white tracking-wider group-hover:text-accent transition-colors">
              ASCII VERSE
            </span>
          </Link>

          {/* Mobile Hamburger Menu (<640px) */}
          <div ref={menuRef} className="relative sm:hidden">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Close account menu' : 'Open account menu'}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="min-h-[48px] inline-flex items-center gap-gutter-sm border border-outline-variant bg-surface-container-low px-gutter-sm py-gutter-xs hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent transition-colors cursor-pointer"
            >
              {renderAvatar('w-7 h-7')}
              {menuOpen ? (
                <X className="w-5 h-5 text-white" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5 text-white" aria-hidden="true" />
              )}
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-gutter-xs w-60 bg-surface-container-low border border-outline-variant shadow-[0_0_24px_rgba(0,0,0,0.95)] p-gutter-sm flex flex-col gap-gutter-xs z-30"
              >
                <div className="px-gutter-sm py-gutter-sm border-b border-outline-variant">
                  <p className="text-[12px] text-on-surface-variant truncate">{displayIdentity}</p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  disabled={loggingOut}
                  onClick={handleLogout}
                  className="min-h-[48px] w-full inline-flex items-center justify-between px-gutter-sm py-gutter-sm text-[13px] font-medium text-white hover:bg-surface-container hover:text-accent focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span>{loggingOut ? 'Logging out...' : 'Logout'}</span>
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* Tablet & Desktop Full Navbar (640px+) */}
          <div className="hidden sm:flex items-center gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              {renderAvatar('w-8 h-8')}
              <span className="text-[12px] text-on-surface-variant max-w-[220px] truncate">
                {displayIdentity}
              </span>
            </div>

            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              className="inline-flex items-center justify-center gap-1.5 bg-surface-container-low text-white border border-outline-variant px-gutter-md py-gutter-sm text-[12px] font-medium transition-colors duration-100 hover:border-accent hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent cursor-pointer disabled:opacity-60"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{loggingOut ? 'Logging out...' : 'Logout'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="relative z-10 flex-1 w-full max-w-[900px] mx-auto px-gutter-md sm:px-gutter-lg py-gutter-lg sm:py-gutter-xl lg:py-section flex flex-col gap-gutter-lg lg:gap-gutter-xl">
        {/* Upload Zone (Tap to upload on mobile, Drag-and-drop on tablet/desktop) */}
        <section aria-label="Media upload" className="flex flex-col gap-gutter-md">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            onChange={(e) => handleFile(e.target.files?.[0])}
            className="sr-only"
          />

          <div
            role="button"
            tabIndex={0}
            aria-label="Upload an image or video"
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`w-full min-h-[180px] sm:min-h-[230px] lg:min-h-[260px] backdrop-blur-sm border border-dashed p-gutter-lg sm:p-gutter-xl transition-colors duration-100 cursor-pointer flex flex-col items-center justify-center text-center gap-gutter-sm sm:gap-gutter-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
              isDragging
                ? 'border-accent bg-accent/10 shadow-[0_0_28px_rgba(255,255,255,0.24)]'
                : 'border-outline bg-surface-container-lowest/85 hover:border-accent hover:bg-surface-container-low/85 active:border-accent'
            }`}
          >
            <Upload
              className={`w-8 h-8 sm:w-9 sm:h-9 transition-colors ${
                isDragging
                  ? 'text-accent drop-shadow-[0_0_14px_rgba(255,255,255,0.85)]'
                  : 'text-accent drop-shadow-[0_0_10px_rgba(255,255,255,0.55)]'
              }`}
              aria-hidden="true"
            />
            <div className="flex flex-col gap-1.5 max-w-md">
              <h1 className="sm:hidden text-[15px] leading-5 font-semibold text-white">
                Tap to upload image or video
              </h1>
              <h1 className="hidden sm:block text-[18px] leading-6 font-semibold text-white">
                Drop an image or video here, or click to browse
              </h1>
              <p className="text-[12px] text-on-surface-variant tracking-wider">
                JPG, PNG, GIF, WEBP, MP4, WEBM
              </p>
            </div>
          </div>

          {fileError && (
            <p
              role="alert"
              className="text-[12px] text-error border border-error/50 bg-error/10 px-gutter-md py-gutter-sm"
            >
              {fileError}
            </p>
          )}

          {/* Uploaded File Preview Card */}
          {selectedFile && (
            <article className="w-full bg-surface-container-low/90 backdrop-blur-sm border border-outline-variant p-gutter-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-md min-w-0 flex-1">
                {isVideo ? (
                  <div className="relative w-20 h-14 sm:w-28 sm:h-16 border border-outline-variant bg-surface-container-lowest shrink-0 overflow-hidden">
                    <video
                      src={previewUrl}
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 right-1 bg-black/80 px-1 py-0.5 text-[10px] text-accent flex items-center gap-1">
                      <Film className="w-3 h-3" aria-hidden="true" />
                      VID
                    </span>
                  </div>
                ) : (
                  <img
                    src={previewUrl}
                    alt={`Preview of ${selectedFile.name}`}
                    className="w-20 h-14 sm:w-28 sm:h-16 object-cover border border-outline-variant shrink-0 bg-surface-container-lowest"
                  />
                )}

                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <div className="flex items-center justify-between sm:justify-start gap-gutter-sm">
                    <span className="text-[14px] sm:text-[15px] font-semibold text-white truncate">
                      {selectedFile.name}
                    </span>
                    <span className="text-[11px] font-medium text-accent border border-accent px-1.5 py-0.5 shrink-0 tracking-wider shadow-[0_0_10px_rgba(255,255,255,0.28)]">
                      READY
                    </span>
                  </div>
                  <p className="text-[12px] text-on-surface-variant tabular-nums">
                    {selectedFile.type || 'media'} · {formatFileSize(selectedFile.size)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={clearFile}
                className="w-full sm:w-auto min-h-[48px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 bg-surface-container-lowest text-white sm:text-on-surface-variant border border-outline-variant px-gutter-md py-gutter-xs text-[12px] font-medium transition-colors duration-100 hover:border-accent hover:text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                <span>Remove</span>
              </button>
            </article>
          )}
        </section>

        {/* Settings Panel: Collapsible (<640px), 2-col grid (640-1023px), 1 row (1024px+) */}
        <section
          aria-label="ASCII conversion settings"
          className="bg-surface-container-low/90 backdrop-blur-sm border border-outline-variant"
        >
          {/* Mobile Accordion Toggle */}
          <button
            type="button"
            aria-expanded={settingsOpen}
            aria-controls="settings-grid"
            onClick={() => setSettingsOpen((prev) => !prev)}
            className="sm:hidden w-full min-h-[48px] px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-md text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent cursor-pointer"
          >
            <div className="flex items-center gap-gutter-sm">
              <SlidersHorizontal className="w-4 h-4 text-accent" aria-hidden="true" />
              <span className="text-[15px] font-semibold text-white">Settings</span>
            </div>
            <div className="flex items-center gap-gutter-sm">
              <span className="text-[12px] text-on-surface-variant tabular-nums">
                {width} cols · {CHARSET_LABELS[charset]}
              </span>
              <ChevronDown
                className={`w-5 h-5 text-on-surface-variant transition-transform duration-150 ${
                  settingsOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </div>
          </button>

          {/* Responsive Settings Grid */}
          <div
            id="settings-grid"
            className={`${
              settingsOpen ? 'grid' : 'hidden'
            } sm:grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.45fr_0.9fr] gap-gutter-lg items-end p-gutter-md sm:p-gutter-lg border-t sm:border-t-0 border-outline-variant`}
          >
            {/* 1. Width Slider */}
            <label className="flex flex-col gap-gutter-sm w-full">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="text-[12px] font-medium text-on-surface-variant uppercase tracking-wider">
                  Width
                </span>
                <span className="text-[12px] font-semibold text-accent tabular-nums">
                  {width} cols
                </span>
              </div>
              <div className="min-h-[48px] sm:min-h-[36px] flex items-center">
                <input
                  type="range"
                  min={40}
                  max={240}
                  step={4}
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  className="ascii-slider"
                />
              </div>
            </label>

            {/* 2. Charset Select */}
            <label className="flex flex-col gap-1.5 w-full">
              <span className="text-[12px] font-medium text-on-surface-variant uppercase tracking-wider">
                Character Set
              </span>
              <select
                value={charset}
                onChange={(e) => setCharset(e.target.value)}
                className="w-full min-h-[48px] sm:min-h-[38px] bg-surface-container-lowest text-white border border-outline-variant px-3 py-2 text-[13px] focus:border-accent focus:outline-none transition-colors duration-100 cursor-pointer"
              >
                <option value="classic">Classic</option>
                <option value="blocks">Blocks</option>
                <option value="binary">Binary</option>
              </select>
            </label>

            {/* 3. Color Mode Toggle */}
            <div className="flex flex-col gap-1.5 w-full">
              <span className="text-[12px] font-medium text-on-surface-variant uppercase tracking-wider">
                Color Mode
              </span>
              <div
                role="radiogroup"
                aria-label="Color Mode"
                className="grid grid-cols-3 border border-outline-variant bg-surface-container-lowest"
              >
                {COLOR_MODES.map((mode, idx) => {
                  const isSelected = colorMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setColorMode(mode.id)}
                      className={`min-h-[48px] sm:min-h-[38px] py-2 px-1.5 text-[12px] transition-colors duration-100 focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent cursor-pointer ${
                        idx < COLOR_MODES.length - 1 ? 'border-r border-outline-variant' : ''
                      } ${
                        isSelected
                          ? 'bg-white text-black font-semibold shadow-[0_0_12px_rgba(255,255,255,0.35)]'
                          : 'text-on-surface-variant hover:text-white'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Invert Toggle */}
            <div className="flex items-center justify-between min-h-[48px] sm:min-h-[38px] border border-outline-variant bg-surface-container-lowest px-gutter-md py-1.5 w-full">
              <span
                id="invert-label"
                className="text-[12px] font-medium text-on-surface-variant uppercase tracking-wider"
              >
                Invert
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={invert}
                aria-labelledby="invert-label"
                onClick={() => setInvert((prev) => !prev)}
                className={`relative inline-flex h-7 w-12 sm:h-6 sm:w-11 shrink-0 items-center border transition-colors duration-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent cursor-pointer ${
                  invert
                    ? 'bg-accent border-accent shadow-[0_0_12px_rgba(255,255,255,0.4)]'
                    : 'bg-surface-container border-outline-variant'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 sm:h-4 sm:w-4 transition-transform duration-100 ${
                    invert ? 'translate-x-6 bg-black' : 'translate-x-1 bg-on-surface-variant'
                  }`}
                />
              </button>
            </div>
          </div>
        </section>

        {/* Inline error + mobile fallback shown above sticky footer on mobile and above button on desktop */}
        {convertError && (
          <div
            role="alert"
            className="w-full text-[12px] text-error border border-error/50 bg-error/10 px-gutter-md py-gutter-sm flex flex-col items-center gap-2 text-center"
          >
            <p>{convertError}</p>
            {selectedFile && (
              <button
                type="button"
                disabled={converting}
                onClick={handleOpenViewerHere}
                className="sm:hidden min-h-[44px] px-4 border border-error/60 text-white hover:bg-error/20 transition-colors cursor-pointer"
              >
                Open /viewer in this tab
              </button>
            )}
          </div>
        )}

        {/* Tablet & Desktop inline Convert CTA */}
        <div className="hidden sm:flex flex-col items-center gap-3">
          <button
            type="button"
            disabled={converting}
            onClick={handleOpenViewer}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 bg-accent text-black border border-accent px-gutter-xl py-3.5 text-[14px] font-semibold tracking-wide transition-colors duration-100 hover:bg-[#e4e4e7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 shadow-[0_0_28px_rgba(255,255,255,0.35)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span>{converting ? 'Preparing viewer...' : 'Convert → Open in new tab'}</span>
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={converting}
            onClick={handleOpenViewerHere}
            className="text-[12px] text-on-surface-variant hover:text-accent underline underline-offset-4 transition-colors cursor-pointer disabled:opacity-60"
          >
            Or open /viewer in this tab
          </button>
        </div>
      </main>

      {/* Mobile Sticky Bottom Convert Bar (<640px) */}
      <footer className="sm:hidden sticky bottom-0 z-20 w-full border-t border-outline-variant bg-black/95 backdrop-blur-md px-gutter-md py-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <button
          type="button"
          disabled={converting}
          onClick={handleOpenViewer}
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 bg-accent text-black border border-accent px-gutter-lg py-gutter-sm text-[14px] font-semibold tracking-wide transition-colors duration-100 hover:bg-[#e4e4e7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 shadow-[0_0_24px_rgba(255,255,255,0.32)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <span>{converting ? 'Preparing viewer...' : 'Convert → Open'}</span>
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </footer>
      <Footer />
    </div>
  );
}
