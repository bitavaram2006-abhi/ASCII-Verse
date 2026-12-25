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
import DownloadActions from '../components/DownloadActions';
import Footer from '../components/Footer';
import NotificationCenter from '../components/NotificationCenter';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { buildColoredAsciiHtml, imageToAscii } from '../utils/ascii';
import {
  convertVideoToAsciiArtifacts,
  encodeGifFromCanvases,
  exportFramesZip,
  exportImagePng,
  exportImageTxt,
  getBaseName,
  triggerDownload,
} from '../utils/exporters';
import { saveViewerJob } from '../utils/mediaStore';

const MAX_FILE_SIZE_BYTES = 30 * 1024 * 1024; // 30 MB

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

function computePreviewFontSize(cols) {
  const w = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const maxStage = w < 640 ? w - 56 : Math.min(840, w - 112);
  const fit = maxStage / (Math.max(1, cols) * 0.62);
  const minFont = w < 640 ? 2.5 : 4;
  const maxFont = w < 640 ? 9 : 11;
  return Math.max(minFont, Math.min(maxFont, Number(fit.toFixed(1))));
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { notify, requestBrowserPermission, sendBrowserNotification } = useNotifications();

  const fileInputRef = useRef(null);
  const menuRef = useRef(null);
  const resultSectionRef = useRef(null);
  const previewPreRef = useRef(null);

  const [avatarError, setAvatarError] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false); // Collapsed by default on mobile (<640px)
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileError, setFileError] = useState('');

  // Conversion settings
  const [width, setWidth] = useState(120);
  const [charset, setCharset] = useState('classic');
  const [colorMode, setColorMode] = useState('white');
  const [invert, setInvert] = useState(false);
  const [includeGif, setIncludeGif] = useState(false);
  const [includeFrames, setIncludeFrames] = useState(false);

  // Conversion & result state
  const [converting, setConverting] = useState(false);
  const [convertError, setConvertError] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [result, setResult] = useState(null);
  const [resultVideoUrl, setResultVideoUrl] = useState('');
  const [busyDownload, setBusyDownload] = useState('');

  useEffect(() => {
    setAvatarError(false);
  }, [user?.photoURL]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (resultVideoUrl) URL.revokeObjectURL(resultVideoUrl);
    };
  }, [resultVideoUrl]);

  // Paint static image preview onto <pre> whenever image result updates
  useEffect(() => {
    if (!result || result.kind !== 'image' || !previewPreRef.current) return;
    if (result.settings.colorMode === 'original' && result.frame.colors) {
      previewPreRef.current.innerHTML = buildColoredAsciiHtml(
        result.frame.lines,
        result.frame.colors
      );
    } else {
      previewPreRef.current.textContent = result.frame.lines.join('\n');
    }
  }, [result]);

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

  const resetResult = () => {
    if (resultVideoUrl) {
      URL.revokeObjectURL(resultVideoUrl);
      setResultVideoUrl('');
    }
    setResult(null);
    setProgressPct(0);
    setConvertError('');
  };

  const handleFile = (file) => {
    if (!file) return;

    if (!isSupportedMediaFile(file)) {
      const msg = 'Unsupported file type. Choose an image (JPG, PNG, GIF, WEBP) or video (MP4, WEBM).';
      setFileError(msg);
      notify(msg, 'error');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      const msg = 'File is over 30 MB. Choose a smaller file.';
      setFileError(msg);
      notify(msg, 'error');
      return;
    }

    setFileError('');
    resetResult();
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));

    const kindLabel = isVideoFile(file) ? 'video' : 'image';
    notify(`Loaded ${file.name} (${kindLabel})`, 'info');
  };

  const clearFile = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl('');
    setSelectedFile(null);
    setFileError('');
    resetResult();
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

  const currentSettings = () => ({
    cols: width,
    charset,
    colorMode,
    invert,
    includeGif: isVideoFile(selectedFile) ? includeGif : false,
    includeFrames: isVideoFile(selectedFile) ? includeFrames : false,
  });

  const handleConvert = async () => {
    if (!selectedFile) {
      const msg = 'No file selected. Choose an image or video first.';
      setConvertError(msg);
      notify(msg, 'error');
      return;
    }

    // Request browser notification permission ONLY when pressing Convert
    requestBrowserPermission();

    const settings = currentSettings();
    const fileIsVideo = isVideoFile(selectedFile);

    resetResult();
    setConverting(true);
    setProgressPct(fileIsVideo ? 5 : 40);
    notify(`Conversion started for ${selectedFile.name}`, 'info');

    // Save to IndexedDB in background so full-screen /viewer stays synced
    saveViewerJob({ file: selectedFile, settings }).catch((err) => {
      console.warn('[ASCII Verse] IndexedDB sync skipped:', err);
    });

    try {
      if (!fileIsVideo) {
        const frame = await imageToAscii(selectedFile, {
          cols: settings.cols,
          charset: settings.charset,
          invert: settings.invert,
          includeColors: settings.colorMode === 'original',
        });

        setProgressPct(100);
        setResult({
          kind: 'image',
          fileName: selectedFile.name,
          settings,
          frame,
        });

        notify('Your PNG is ready', 'success');
        sendBrowserNotification('Your PNG is ready');
      } else {
        const artifacts = await convertVideoToAsciiArtifacts(selectedFile, settings, {
          fps: 12,
          captureGif: settings.includeGif,
          captureFrames: settings.includeFrames,
          onProgress: (milestone) => {
            setProgressPct(milestone);
            notify(`Video conversion ${milestone}% complete`, 'progress');
          },
          onPreviewFrame: (liveFrame) => {
            if (previewPreRef.current && !resultVideoUrl) {
              previewPreRef.current.textContent = liveFrame.lines.join('\n');
            }
          },
        });

        const url = artifacts.videoBlob.size > 0
          ? URL.createObjectURL(artifacts.videoBlob)
          : '';
        setResultVideoUrl(url);
        setProgressPct(100);
        setResult({
          kind: 'video',
          fileName: selectedFile.name,
          settings,
          artifacts,
        });

        notify('Your video is ready', 'success');
        sendBrowserNotification('Your video is ready');
      }

      window.setTimeout(() => {
        resultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 100);
    } catch (err) {
      const msg =
        err?.message ||
        'Conversion failed. Try a smaller file or a standard JPG, PNG, MP4, or WebM.';
      setConvertError(msg);
      notify(msg, 'error');
    } finally {
      setConverting(false);
    }
  };

  const handleOpenViewer = async () => {
    if (!selectedFile) return;
    try {
      await saveViewerJob({ file: selectedFile, settings: currentSettings() });
      navigate('/viewer');
    } catch (err) {
      notify('Could not open viewer. Please try again.', 'error');
      console.error('[ASCII Verse] Viewer navigation failed:', err);
    }
  };

  const handleDownloadPng = async () => {
    if (!result || result.kind !== 'image') return;
    setBusyDownload('png');
    try {
      const name = await exportImagePng(result.frame, result.settings, result.fileName);
      notify(`Saved ${name}`, 'success');
    } catch (err) {
      notify(err?.message || 'Could not export PNG. Try again.', 'error');
    } finally {
      setBusyDownload('');
    }
  };

  const handleDownloadTxt = () => {
    if (!result || result.kind !== 'image') return;
    setBusyDownload('txt');
    try {
      const name = exportImageTxt(result.frame.lines, result.fileName);
      notify(`Saved ${name}`, 'success');
    } catch (err) {
      notify(err?.message || 'Could not export TXT. Try again.', 'error');
    } finally {
      setBusyDownload('');
    }
  };

  const handleDownloadVideo = () => {
    if (!result || result.kind !== 'video') return;
    const { videoBlob, videoExtension, isMp4 } = result.artifacts;
    if (!videoBlob || videoBlob.size === 0) {
      notify('Video recording is empty in this browser. Try Chrome or Safari.', 'error');
      return;
    }
    setBusyDownload('video');
    try {
      const outName = `${getBaseName(result.fileName)}-ascii.${videoExtension}`;
      triggerDownload(videoBlob, outName);
      notify(
        isMp4
          ? `Saved ${outName}`
          : `Saved ${outName} (MP4 encoding unavailable in this browser)`,
        'success'
      );
    } finally {
      setBusyDownload('');
    }
  };

  const handleDownloadGif = () => {
    if (!result || result.kind !== 'video') return;
    setBusyDownload('gif');
    try {
      const blob = encodeGifFromCanvases(
        result.artifacts.gifCanvases,
        result.settings,
        result.artifacts.frameDelayMs
      );
      const outName = `${getBaseName(result.fileName)}-ascii.gif`;
      triggerDownload(blob, outName);
      notify(`Saved ${outName}`, 'success');
    } catch (err) {
      notify(err?.message || 'Could not generate GIF. Try a shorter video.', 'error');
    } finally {
      setBusyDownload('');
    }
  };

  const handleDownloadFrames = async () => {
    if (!result || result.kind !== 'video') return;
    setBusyDownload('frames');
    try {
      const outName = await exportFramesZip(
        result.artifacts.zipFrames,
        result.settings,
        result.fileName
      );
      notify(`Saved ${outName}`, 'success');
    } catch (err) {
      notify(err?.message || 'Could not export frames archive. Try again.', 'error');
    } finally {
      setBusyDownload('');
    }
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    setLoggingOut(true);
    try {
      await logout();
      notify('Signed out', 'info');
      navigate('/login', { replace: true });
    } catch (err) {
      notify('Could not sign out. Check your connection and try again.', 'error');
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

  const stageBg = result?.settings?.invert ? 'bg-white' : 'bg-black';
  const stageTextColor = result?.settings?.invert
    ? result?.settings?.colorMode === 'green'
      ? 'text-[#15803d]'
      : 'text-black'
    : result?.settings?.colorMode === 'green'
      ? 'text-[#4ade80]'
      : 'text-white';

  return (
    <div className="relative min-h-[100dvh] w-full flex flex-col overflow-x-hidden bg-black">
      <AsciiBackground opacity={0.78} />

      {/* Top Navbar */}
      <header className="relative z-30 w-full border-b border-outline-variant bg-black/90 backdrop-blur-md">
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
            <span className="text-[14px] sm:text-[15px] font-semibold text-white tracking-wider group-hover:text-accent transition-colors whitespace-nowrap">
              ASCII VERSE
            </span>
          </Link>

          {/* Mobile: Notifications (compact) + Hamburger Menu */}
          <div className="flex sm:hidden items-center gap-2">
            <NotificationCenter compactMobile />

            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label={menuOpen ? 'Close account menu' : 'Open account menu'}
                onClick={() => setMenuOpen((prev) => !prev)}
                className="min-h-[48px] inline-flex items-center gap-2 border border-outline-variant bg-surface-container-low px-2.5 py-gutter-xs hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent transition-colors cursor-pointer"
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
                  className="absolute right-0 mt-gutter-xs w-60 bg-surface-container-low border border-outline-variant shadow-[0_0_24px_rgba(0,0,0,0.95)] p-gutter-sm flex flex-col gap-gutter-xs z-40"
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
                    <span>{loggingOut ? 'Signing out...' : 'Sign out'}</span>
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Tablet & Desktop Full Navbar (640px+) */}
          <div className="hidden sm:flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2.5 pr-1">
              {renderAvatar('w-8 h-8')}
              <span className="text-[12px] text-on-surface-variant max-w-[180px] truncate">
                {displayIdentity}
              </span>
            </div>

            <NotificationCenter />

            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              className="min-h-[36px] inline-flex items-center justify-center gap-1.5 bg-surface-container-low text-white border border-outline-variant px-3 py-1.5 text-[12px] font-medium transition-colors duration-100 hover:border-accent hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{loggingOut ? 'Signing out...' : 'Sign out'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="relative z-10 flex-1 w-full max-w-[900px] mx-auto px-gutter-md sm:px-gutter-lg py-gutter-lg sm:py-gutter-xl lg:py-section flex flex-col gap-gutter-lg lg:gap-gutter-xl">
        {/* Upload Zone */}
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
            className={`w-full min-h-[180px] sm:min-h-[220px] lg:min-h-[240px] backdrop-blur-sm border border-dashed p-gutter-lg sm:p-gutter-xl transition-colors duration-100 cursor-pointer flex flex-col items-center justify-center text-center gap-gutter-sm sm:gap-gutter-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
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
                JPG, PNG, GIF, WEBP, MP4, WEBM · max 30 MB
              </p>
            </div>
          </div>

          {fileError && (
            <p
              role="alert"
              className="text-[12px] text-[#ffb4ae] border border-error/70 bg-[#1b0908]/90 px-gutter-md py-gutter-sm"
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
                    {selectedFile.type || (isVideo ? 'video' : 'image')} · {formatFileSize(selectedFile.size)}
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

        {/* Settings Panel */}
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

          <div
            id="settings-grid"
            className={`${
              settingsOpen ? 'flex' : 'hidden'
            } sm:flex flex-col gap-gutter-md p-gutter-md sm:p-gutter-lg border-t sm:border-t-0 border-outline-variant`}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.45fr_0.9fr] gap-gutter-lg items-end">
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

            {/* Extra Video Export Options */}
            {isVideo && (
              <div className="pt-gutter-md border-t border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-[12px] text-on-surface-variant uppercase tracking-wider">
                  Extra Video Exports (MP4 included)
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-2 border border-outline-variant bg-surface-container-lowest px-3.5 text-[12px] text-white cursor-pointer hover:border-white/70 transition-colors">
                    <input
                      type="checkbox"
                      checked={includeGif}
                      onChange={(e) => setIncludeGif(e.target.checked)}
                      className="accent-white w-4 h-4 cursor-pointer"
                    />
                    <span>GIF</span>
                  </label>
                  <label className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-2 border border-outline-variant bg-surface-container-lowest px-3.5 text-[12px] text-white cursor-pointer hover:border-white/70 transition-colors">
                    <input
                      type="checkbox"
                      checked={includeFrames}
                      onChange={(e) => setIncludeFrames(e.target.checked)}
                      className="accent-white w-4 h-4 cursor-pointer"
                    />
                    <span>Frames (ZIP)</span>
                  </label>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Inline error */}
        {convertError && (
          <div
            role="alert"
            className="w-full text-[12px] text-[#ffb4ae] border border-error/70 bg-[#1b0908]/90 px-gutter-md py-gutter-sm text-center"
          >
            {convertError}
          </div>
        )}

        {/* Tablet & Desktop Convert Button */}
        <div className="hidden sm:flex flex-col items-center gap-3">
          <button
            type="button"
            disabled={converting}
            onClick={handleConvert}
            className="btn-white-bloom w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-gutter-xl py-3.5 text-[14px] font-semibold tracking-wide cursor-pointer"
          >
            <span>
              {converting
                ? isVideo
                  ? `Converting video... ${progressPct}%`
                  : 'Converting image...'
                : 'Convert'}
            </span>
          </button>
        </div>

        {/* Live Progress / Converted Result Preview + Download Actions */}
        {(converting || result) && (
          <section
            ref={resultSectionRef}
            aria-label="Conversion result"
            className="flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[12px] uppercase tracking-[0.16em] text-on-surface-variant">
                  {converting ? 'Rendering' : 'Result Preview'}
                </span>
                {result && (
                  <span className="text-[11px] text-white border border-white/40 px-1.5 py-0.5 tabular-nums">
                    {result.kind === 'image'
                      ? `${result.frame.width} × ${result.frame.height}`
                      : `${result.artifacts.width} × ${result.artifacts.height} · ${result.artifacts.videoExtension.toUpperCase()}`}
                  </span>
                )}
              </div>

              {result && (
                <button
                  type="button"
                  onClick={handleOpenViewer}
                  className="inline-flex items-center gap-1 text-[12px] text-on-surface-variant hover:text-white transition-colors cursor-pointer"
                >
                  <span>Full viewer</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {converting && (
              <div className="w-full h-1.5 bg-surface-container-highest border border-outline-variant overflow-hidden">
                <div
                  className="h-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.8)] transition-all duration-200"
                  style={{ width: `${Math.max(4, progressPct)}%` }}
                />
              </div>
            )}

            {/* Preview Surface */}
            <div
              className={`w-full border border-outline-variant ${
                result ? stageBg : 'bg-black/95'
              } p-3 sm:p-5 overflow-x-auto flex items-center justify-start sm:justify-center min-h-[220px]`}
            >
              {result?.kind === 'video' && resultVideoUrl ? (
                <video
                  src={resultVideoUrl}
                  controls
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="max-w-full max-h-[60dvh] border border-white/10"
                />
              ) : (
                <pre
                  ref={previewPreRef}
                  style={{
                    fontSize: `${computePreviewFontSize(
                      result?.frame?.width || width
                    )}px`,
                    lineHeight: 1,
                  }}
                  className={`font-mono whitespace-pre m-0 mx-auto ${
                    result?.settings?.colorMode === 'original' ? '' : stageTextColor
                  }`}
                >
                  {converting ? 'Rendering ASCII frames...' : ''}
                </pre>
              )}
            </div>

            {/* Download Buttons directly under result preview */}
            {result && !converting && (
              <DownloadActions
                isVideo={result.kind === 'video'}
                onDownloadPng={handleDownloadPng}
                onDownloadTxt={handleDownloadTxt}
                onDownloadVideo={handleDownloadVideo}
                onDownloadGif={handleDownloadGif}
                onDownloadFrames={handleDownloadFrames}
                showGif={Boolean(result.settings?.includeGif && result.artifacts?.gifCanvases?.length)}
                showFrames={Boolean(result.settings?.includeFrames && result.artifacts?.zipFrames?.length)}
                busyAction={busyDownload}
                videoExtension={result.artifacts?.videoExtension || 'mp4'}
              />
            )}
          </section>
        )}
      </main>

      {/* Mobile Sticky Bottom Convert Bar (<640px) */}
      <footer className="sm:hidden sticky bottom-0 z-20 w-full border-t border-outline-variant bg-black/95 backdrop-blur-md px-gutter-md py-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <button
          type="button"
          disabled={converting}
          onClick={handleConvert}
          className="btn-white-bloom w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-gutter-lg py-gutter-sm text-[14px] font-semibold tracking-wide cursor-pointer"
        >
          <span>
            {converting
              ? isVideo
                ? `Converting... ${progressPct}%`
                : 'Converting...'
              : 'Convert'}
          </span>
        </button>
      </footer>
      <Footer />
    </div>
  );
}
