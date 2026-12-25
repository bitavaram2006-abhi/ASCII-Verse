import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  LogOut,
  Minus,
  Pause,
  Play,
  Plus,
  Terminal,
} from 'lucide-react';
import AsciiBackground from '../components/AsciiBackground';
import DownloadActions from '../components/DownloadActions';
import Footer from '../components/Footer';
import NotificationCenter from '../components/NotificationCenter';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { buildColoredAsciiHtml, imageToAscii, videoToAscii } from '../utils/ascii';
import {
  convertVideoToAsciiArtifacts,
  encodeGifFromCanvases,
  exportFramesZip,
  exportImagePng,
  exportImageTxt,
  getBaseName,
  triggerDownload,
} from '../utils/exporters';
import { loadViewerJob } from '../utils/mediaStore';

function computeFitFontSize(cols) {
  const viewportWidth = window.innerWidth;
  const horizontalPadding = viewportWidth < 640 ? 32 : 96;
  const usableWidth = Math.max(240, viewportWidth - horizontalPadding);
  const fit = usableWidth / (cols * 0.62);
  const minFont = viewportWidth < 640 ? 2.5 : 4;
  const maxFont = viewportWidth < 640 ? 10 : 14;
  return Math.max(minFont, Math.min(maxFont, Number(fit.toFixed(1))));
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function Viewer() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { notify } = useNotifications();

  const preRef = useRef(null);
  const latestPlainTextRef = useRef('');
  const latestFrameRef = useRef(null);
  const pendingFrameRef = useRef(null);
  const videoControllerRef = useRef(null);
  const manualZoomRef = useRef(false);

  const [job, setJob] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | converting | ready | empty | error
  const [errorMessage, setErrorMessage] = useState('');
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [fontSize, setFontSize] = useState(10);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasFrame, setHasFrame] = useState(false);
  const [timeInfo, setTimeInfo] = useState({ currentTime: 0, duration: 0 });
  const [fps, setFps] = useState(0);
  const [copied, setCopied] = useState(false);
  const [busyDownload, setBusyDownload] = useState('');

  const isVideo = Boolean(
    job?.fileType?.startsWith('video/') ||
      /\.(mp4|webm|mov|ogg|m4v)$/i.test(job?.fileName || '')
  );
  const settings = job?.settings || {
    cols: 120,
    charset: 'classic',
    colorMode: 'white',
    invert: false,
    includeGif: false,
    includeFrames: false,
  };
  const { cols, charset, colorMode, invert, includeGif, includeFrames } = settings;

  // Load latest job from IndexedDB on mount
  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const stored = await loadViewerJob();
        if (!active) return;

        if (!stored || !stored.file) {
          setStatus('empty');
          return;
        }

        const storedCols = stored.settings?.cols || 120;
        manualZoomRef.current = false;
        setFontSize(computeFitFontSize(storedCols));
        setJob(stored);
      } catch (err) {
        if (!active) return;
        console.error('[ASCII Verse] Failed to load viewer job:', err);
        setErrorMessage('Could not read the stored media from IndexedDB.');
        setStatus('error');
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Re-fit ASCII font size on resize / mobile rotation unless user manually zoomed
  useEffect(() => {
    const handleResize = () => {
      if (manualZoomRef.current) return;
      setFontSize(computeFitFontSize(dimensions.width || cols));
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [dimensions.width, cols]);

  // Run image or video conversion whenever job is loaded
  useEffect(() => {
    if (!job?.file) return undefined;

    let cancelled = false;
    const includeColors = colorMode === 'original';

    const paintFrame = (frame) => {
      const pre = preRef.current;
      const plainText = frame.lines.join('\n');
      latestPlainTextRef.current = plainText;
      latestFrameRef.current = frame;

      if (!pre) {
        pendingFrameRef.current = frame;
        return;
      }

      pendingFrameRef.current = null;
      if (includeColors && frame.colors) {
        pre.innerHTML = buildColoredAsciiHtml(frame.lines, frame.colors);
      } else {
        pre.textContent = plainText;
      }
    };

    if (
      job.fileType?.startsWith('video/') ||
      /\.(mp4|webm|mov|ogg|m4v)$/i.test(job.fileName || '')
    ) {
      setStatus('ready');
      setHasFrame(false);
      setIsPlaying(false);

      let framesCount = 0;
      let windowStart = performance.now();

      const controller = videoToAscii(
        job.file,
        {
          cols,
          charset,
          invert,
          includeColors,
          fps: 15,
          loop: true,
          onPlayState: (playing) => {
            if (!cancelled) setIsPlaying(playing);
          },
          onError: (err) => {
            if (cancelled) return;
            setErrorMessage(err?.message || 'Failed to decode video.');
            setStatus('error');
          },
        },
        (frame) => {
          if (cancelled) return;
          paintFrame(frame);
          setHasFrame(true);
          setDimensions((prev) =>
            prev.width === frame.width && prev.height === frame.height
              ? prev
              : { width: frame.width, height: frame.height }
          );
          setTimeInfo({ currentTime: frame.currentTime, duration: frame.duration });

          framesCount += 1;
          const now = performance.now();
          if (now - windowStart >= 600) {
            setFps(Math.round((framesCount * 1000) / (now - windowStart)));
            framesCount = 0;
            windowStart = now;
          }
        }
      );

      videoControllerRef.current = controller;

      return () => {
        cancelled = true;
        controller.stop();
        videoControllerRef.current = null;
      };
    }

    // Static image conversion
    setStatus('converting');
    setHasFrame(false);
    imageToAscii(job.file, { cols, charset, invert, includeColors })
      .then((result) => {
        if (cancelled) return;
        setDimensions({ width: result.width, height: result.height });
        paintFrame(result);
        setHasFrame(true);
        setStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('[ASCII Verse] Image conversion failed:', err);
        setErrorMessage(err?.message || 'Failed to convert image to ASCII.');
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [job, cols, charset, colorMode, invert]);

  // Flush any frame received before <pre> mounted
  useEffect(() => {
    if (status !== 'ready' || !pendingFrameRef.current || !preRef.current) return;
    const frame = pendingFrameRef.current;
    pendingFrameRef.current = null;
    if (colorMode === 'original' && frame.colors) {
      preRef.current.innerHTML = buildColoredAsciiHtml(frame.lines, frame.colors);
    } else {
      preRef.current.textContent = frame.lines.join('\n');
    }
  }, [status, colorMode]);

  const adjustZoom = (delta) => {
    manualZoomRef.current = true;
    setFontSize((s) => Math.max(2, Math.min(20, Number((s + delta).toFixed(1)))));
  };

  const resetZoom = () => {
    manualZoomRef.current = false;
    setFontSize(computeFitFontSize(dimensions.width || cols));
  };

  const handleTogglePlay = async () => {
    const controller = videoControllerRef.current;
    if (!controller) return;

    if (isPlaying) {
      controller.pause();
    } else {
      await controller.play();
    }
  };

  const handleCopy = async () => {
    const text = latestPlainTextRef.current;
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      console.error('[ASCII Verse] Copy failed:', err);
    }
  };

  const handleDownloadPng = async () => {
    if (!latestFrameRef.current) return;
    setBusyDownload('png');
    try {
      const name = await exportImagePng(latestFrameRef.current, settings, job?.fileName);
      notify(`Saved ${name}`, 'success');
    } catch (err) {
      notify(err?.message || 'Could not export PNG. Try again.', 'error');
    } finally {
      setBusyDownload('');
    }
  };

  const handleDownloadTxt = () => {
    if (!latestPlainTextRef.current) return;
    setBusyDownload('txt');
    try {
      const name = exportImageTxt(latestPlainTextRef.current, job?.fileName);
      notify(`Saved ${name}`, 'success');
    } catch (err) {
      notify(err?.message || 'Could not export TXT. Try again.', 'error');
    } finally {
      setBusyDownload('');
    }
  };

  const handleExportVideoKind = async (kind) => {
    if (!job?.file) return;
    setBusyDownload(kind);
    try {
      const artifacts = await convertVideoToAsciiArtifacts(job.file, settings, {
        fps: 12,
        captureGif: kind === 'gif',
        captureFrames: kind === 'frames',
      });

      if (kind === 'video') {
        if (!artifacts.videoBlob || artifacts.videoBlob.size === 0) {
          throw new Error('Could not encode video in this browser. Try GIF or Frames export.');
        }
        const outName = `${getBaseName(job.fileName)}-ascii.${artifacts.videoExtension}`;
        triggerDownload(artifacts.videoBlob, outName);
        notify(
          artifacts.isMp4
            ? `Saved ${outName}`
            : `Saved ${outName} (MP4 encoding unavailable in this browser)`,
          'success'
        );
      } else if (kind === 'gif') {
        const blob = encodeGifFromCanvases(
          artifacts.gifCanvases,
          settings,
          artifacts.frameDelayMs
        );
        const outName = `${getBaseName(job.fileName)}-ascii.gif`;
        triggerDownload(blob, outName);
        notify(`Saved ${outName}`, 'success');
      } else if (kind === 'frames') {
        const outName = await exportFramesZip(artifacts.zipFrames, settings, job.fileName);
        notify(`Saved ${outName}`, 'success');
      }
    } catch (err) {
      notify(err?.message || `Could not export ${kind}. Try again.`, 'error');
    } finally {
      setBusyDownload('');
    }
  };

  const handleSignOut = async () => {
    try {
      await logout();
      notify('Signed out', 'info');
      navigate('/login', { replace: true });
    } catch (err) {
      notify('Could not sign out. Try again.', 'error');
      console.error('[ASCII Verse] Logout failed:', err);
    }
  };

  const stageBg = invert ? 'bg-white' : 'bg-black';
  const stageTextColor = invert
    ? colorMode === 'green'
      ? 'text-[#15803d]'
      : 'text-black'
    : colorMode === 'green'
      ? 'text-[#4ade80]'
      : 'text-white';

  return (
    <div className="relative min-h-[100dvh] w-full flex flex-col bg-black text-white overflow-x-hidden">
      <AsciiBackground opacity={0.28} />

      {/* Top Toolbar */}
      <header className="relative z-30 w-full border-b border-outline-variant bg-black/90 backdrop-blur-md">
        <div className="max-w-full mx-auto px-gutter-sm sm:px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <Link
              to="/dashboard"
              className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 bg-surface-container-low border border-outline-variant px-3 py-1.5 text-[12px] font-medium text-on-surface-variant hover:border-accent hover:text-accent transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>

            <div className="flex items-center gap-2 min-w-0">
              <Terminal className="w-4 h-4 text-white shrink-0" aria-hidden="true" />
              <span className="text-[12px] sm:text-[13px] font-semibold text-white truncate max-w-[140px] sm:max-w-[300px]">
                {job?.fileName || 'ASCII Viewer'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {status === 'ready' && (
              <>
                <div className="inline-flex items-center border border-outline-variant bg-surface-container-low">
                  <button
                    type="button"
                    aria-label="Decrease font size"
                    onClick={() => adjustZoom(-0.5)}
                    className="min-h-[44px] sm:min-h-[36px] min-w-[38px] sm:min-w-0 inline-flex items-center justify-center px-2 py-1.5 text-on-surface-variant hover:text-white hover:bg-surface-container transition-colors cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    title="Tap to auto-fit screen width"
                    onClick={resetZoom}
                    className="min-h-[44px] sm:min-h-[36px] px-2 text-[11px] text-on-surface-variant hover:text-white tabular-nums border-x border-outline-variant cursor-pointer"
                  >
                    {fontSize}px
                  </button>
                  <button
                    type="button"
                    aria-label="Increase font size"
                    onClick={() => adjustZoom(0.5)}
                    className="min-h-[44px] sm:min-h-[36px] min-w-[38px] sm:min-w-0 inline-flex items-center justify-center px-2 py-1.5 text-on-surface-variant hover:text-white hover:bg-surface-container transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {isVideo && (
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 bg-surface-container-low text-white border border-white/40 px-3 py-1.5 text-[12px] font-medium hover:border-white transition-colors cursor-pointer"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Play</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 bg-surface-container-low border border-outline-variant px-3 py-1.5 text-[12px] text-white hover:border-accent hover:text-accent transition-colors cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Copy</span>
                    </>
                  )}
                </button>
              </>
            )}

            <NotificationCenter compactMobile />

            {user && (
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 bg-surface-container-low border border-outline-variant px-3 py-1.5 text-[12px] font-medium text-white hover:border-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Viewer Stage */}
      <main className="relative z-10 flex-1 w-full p-2 sm:p-gutter-lg flex flex-col gap-4 min-w-0">
        {status === 'loading' || status === 'converting' ? (
          <div className="flex-1 min-h-[320px] sm:min-h-[420px] border border-outline-variant bg-black/90 flex items-center justify-center">
            <p className="text-[12px] uppercase tracking-[0.2em] text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.65)]">
              {status === 'loading' ? 'Loading media...' : 'Rendering ASCII...'}
            </p>
          </div>
        ) : status === 'empty' ? (
          <div className="flex-1 min-h-[320px] sm:min-h-[420px] border border-outline-variant bg-black/90 p-gutter-lg flex flex-col items-center justify-center text-center gap-gutter-md">
            <p className="text-[15px] font-semibold text-white">
              No media queued for conversion
            </p>
            <p className="text-[12px] text-on-surface-variant max-w-md">
              Upload an image or video on the dashboard and click Convert to render it here.
            </p>
            <Link
              to="/dashboard"
              className="btn-white-bloom min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 text-[12px] font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Go to Dashboard</span>
            </Link>
          </div>
        ) : status === 'error' ? (
          <div className="flex-1 min-h-[320px] sm:min-h-[420px] border border-error/60 bg-error/10 p-gutter-lg flex flex-col items-center justify-center text-center gap-gutter-md">
            <p className="text-[14px] text-[#ffb4ae]">{errorMessage}</p>
            <Link
              to="/dashboard"
              className="min-h-[48px] inline-flex items-center gap-2 bg-surface-container-low border border-outline-variant px-4 py-2 text-[12px] text-white hover:border-accent"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Dashboard</span>
            </Link>
          </div>
        ) : (
          <>
            <div
              className={`flex-1 min-h-[320px] sm:min-h-[420px] border border-outline-variant ${stageBg} p-2 sm:p-gutter-lg flex items-center justify-start sm:justify-center overflow-x-auto overflow-y-auto transition-colors`}
            >
              <pre
                ref={preRef}
                style={{ fontSize: `${fontSize}px`, lineHeight: 1 }}
                className={`font-mono whitespace-pre select-text m-0 mx-auto ${
                  colorMode === 'original' ? '' : stageTextColor
                }`}
              />
            </div>

            {/* Download Buttons directly under result preview */}
            <DownloadActions
              isVideo={isVideo}
              onDownloadPng={handleDownloadPng}
              onDownloadTxt={handleDownloadTxt}
              onDownloadVideo={() => handleExportVideoKind('video')}
              onDownloadGif={() => handleExportVideoKind('gif')}
              onDownloadFrames={() => handleExportVideoKind('frames')}
              showGif={Boolean(includeGif)}
              showFrames={Boolean(includeFrames)}
              busyAction={busyDownload}
              videoExtension="mp4"
            />
          </>
        )}
      </main>

      {/* Status Footer */}
      <footer className="relative z-10 w-full border-t border-outline-variant bg-black/90 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-full mx-auto px-gutter-md sm:px-gutter-lg py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-on-surface-variant uppercase tracking-wider tabular-nums">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              {dimensions.width || cols} × {dimensions.height || '—'}
            </span>
            <span>{charset}</span>
            <span>{colorMode}</span>
            <span>INV: {invert ? 'ON' : 'OFF'}</span>
            {isVideo && (
              <span>
                {formatTime(timeInfo.currentTime)} / {formatTime(timeInfo.duration)}
              </span>
            )}
          </div>
          <span className="text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.65)]">
            {status === 'ready'
              ? isVideo
                ? !hasFrame
                  ? '● BUFFERING...'
                  : isPlaying
                    ? `● LIVE · ${fps || 15} FPS`
                    : '❚❚ PAUSED'
                : '● READY'
              : '● STANDBY'}
          </span>
        </div>
      </footer>
      <Footer compact />
    </div>
  );
}
