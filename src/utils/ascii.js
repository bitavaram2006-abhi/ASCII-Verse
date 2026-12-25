export const CHARSETS = {
  classic: ' .:-=+*#%@',
  blocks: ' ░▒▓█',
  binary: '01',
};

const CHAR_ASPECT_CORRECTION = 0.5;
const DEFAULT_VIDEO_FPS = 15;

function resolveRamp(charset) {
  if (typeof charset === 'string' && CHARSETS[charset]) {
    return CHARSETS[charset];
  }
  if (typeof charset === 'string' && charset.length >= 2) {
    return charset;
  }
  return CHARSETS.classic;
}

function escapeHtml(ch) {
  if (ch === '&') return '&amp;';
  if (ch === '<') return '&lt;';
  if (ch === '>') return '&gt;';
  return ch;
}

/**
 * Convert an already-drawn canvas frame into ASCII lines (and optional per-pixel colors).
 */
export function frameToAscii(ctx, width, height, { charset = 'classic', invert = false, includeColors = false } = {}) {
  const ramp = resolveRamp(charset);
  const maxIndex = ramp.length - 1;
  const { data } = ctx.getImageData(0, 0, width, height);

  const lines = new Array(height);
  const colors = includeColors ? new Array(height) : null;

  for (let y = 0; y < height; y += 1) {
    let line = '';
    const colorRow = includeColors ? new Array(width) : null;
    const rowOffset = y * width * 4;

    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3] / 255;

      // Composite transparent pixels over black for consistent brightness
      const cr = r * a;
      const cg = g * a;
      const cb = b * a;

      // Perceptual luminance
      const luminance = 0.299 * cr + 0.587 * cg + 0.114 * cb;
      let normalized = luminance / 255;
      if (invert) {
        normalized = 1 - normalized;
      }

      const charIdx = Math.min(maxIndex, Math.max(0, Math.round(normalized * maxIndex)));
      line += ramp[charIdx];

      if (includeColors) {
        colorRow[x] = `rgb(${Math.round(cr)},${Math.round(cg)},${Math.round(cb)})`;
      }
    }

    lines[y] = line;
    if (includeColors) {
      colors[y] = colorRow;
    }
  }

  return { lines, colors, width, height };
}

/**
 * Render ASCII lines + per-pixel colors into an HTML string with adjacent same-color spans merged.
 */
export function buildColoredAsciiHtml(lines, colors) {
  if (!colors || colors.length === 0) {
    return lines.map((line) => [...line].map(escapeHtml).join('')).join('\n');
  }

  const htmlRows = new Array(lines.length);

  for (let y = 0; y < lines.length; y += 1) {
    const line = lines[y];
    const colorRow = colors[y];
    let rowHtml = '';
    let runColor = colorRow[0];
    let runText = '';

    for (let x = 0; x < line.length; x += 1) {
      const ch = line[x];
      const color = colorRow[x];
      if (color === runColor) {
        runText += escapeHtml(ch);
      } else {
        rowHtml += `<span style="color:${runColor}">${runText}</span>`;
        runColor = color;
        runText = escapeHtml(ch);
      }
    }

    if (runText) {
      rowHtml += `<span style="color:${runColor}">${runText}</span>`;
    }
    htmlRows[y] = rowHtml;
  }

  return htmlRows.join('\n');
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for ASCII conversion.'));
    img.src = src;
  });
}

/**
 * Convert an image File/Blob to ASCII art.
 *
 * @param {File|Blob} file
 * @param {{ cols?: number, charset?: string, invert?: boolean, includeColors?: boolean }} options
 * @returns {Promise<{ lines: string[], colors: string[][] | null, width: number, height: number }>}
 */
export async function imageToAscii(
  file,
  { cols = 120, charset = 'classic', invert = false, includeColors = false } = {}
) {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const targetCols = Math.max(10, Math.min(320, Math.round(cols)));
    const aspect = img.naturalHeight / img.naturalWidth;
    const targetRows = Math.max(1, Math.round(targetCols * aspect * CHAR_ASPECT_CORRECTION));

    const canvas = document.createElement('canvas');
    canvas.width = targetCols;
    canvas.height = targetRows;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas context.');
    }

    ctx.drawImage(img, 0, 0, targetCols, targetRows);
    return frameToAscii(ctx, targetCols, targetRows, { charset, invert, includeColors });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Stream a video File/Blob as live ASCII frames (~15 fps) using a hidden <video> element.
 *
 * @param {File|Blob} file
 * @param {{ cols?: number, charset?: string, invert?: boolean, includeColors?: boolean, fps?: number, loop?: boolean }} options
 * @param {(frame: { lines: string[], colors: string[][] | null, width: number, height: number, currentTime: number, duration: number }) => void} onFrame
 * @returns {{ play: () => Promise<void>, pause: () => void, stop: () => void, video: HTMLVideoElement }}
 */
export function videoToAscii(file, options = {}, onFrame) {
  const {
    cols = 120,
    charset = 'classic',
    invert = false,
    includeColors = false,
    fps = DEFAULT_VIDEO_FPS,
    loop = true,
    onError,
    onPlayState,
  } = options;

  const targetCols = Math.max(10, Math.min(320, Math.round(cols)));
  const frameInterval = 1000 / Math.max(1, fps);

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.muted = true;
  video.playsInline = true;
  video.loop = loop;
  video.preload = 'auto';
  video.style.position = 'fixed';
  video.style.width = '1px';
  video.style.height = '1px';
  video.style.opacity = '0';
  video.style.pointerEvents = 'none';
  video.style.left = '-9999px';
  document.body.appendChild(video);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  let rafId = null;
  let lastFrameTime = 0;
  let stopped = false;

  const renderCurrentFrame = () => {
    if (!ctx || video.videoWidth === 0 || video.videoHeight === 0) return;

    const aspect = video.videoHeight / video.videoWidth;
    const targetRows = Math.max(1, Math.round(targetCols * aspect * CHAR_ASPECT_CORRECTION));

    if (canvas.width !== targetCols || canvas.height !== targetRows) {
      canvas.width = targetCols;
      canvas.height = targetRows;
    }

    ctx.drawImage(video, 0, 0, targetCols, targetRows);
    const frame = frameToAscii(ctx, targetCols, targetRows, {
      charset,
      invert,
      includeColors,
    });

    if (typeof onFrame === 'function') {
      onFrame({
        ...frame,
        currentTime: video.currentTime,
        duration: video.duration || 0,
      });
    }
  };

  const tick = (now) => {
    if (stopped) return;

    if (!video.paused && !video.ended && video.readyState >= 2) {
      if (now - lastFrameTime >= frameInterval) {
        lastFrameTime = now;
        renderCurrentFrame();
      }
    }

    rafId = window.requestAnimationFrame(tick);
  };

  const handleLoadedData = () => {
    if (stopped) return;
    renderCurrentFrame();
  };

  const handleError = () => {
    if (stopped) return;
    if (typeof onError === 'function') {
      onError(new Error('Could not decode this video file. Try an MP4 (H.264) or WebM video.'));
    }
  };

  const handlePlay = () => {
    if (!stopped && typeof onPlayState === 'function') onPlayState(true);
  };

  const handlePause = () => {
    if (!stopped && typeof onPlayState === 'function') onPlayState(false);
  };

  video.addEventListener('loadeddata', handleLoadedData);
  video.addEventListener('error', handleError);
  video.addEventListener('play', handlePlay);
  video.addEventListener('pause', handlePause);

  const play = async () => {
    if (stopped) return false;
    let started = false;
    try {
      await video.play();
      started = true;
    } catch {
      // Browser autoplay policy may require explicit user gesture
      if (typeof onPlayState === 'function') onPlayState(false);
    }
    if (rafId === null && !stopped) {
      lastFrameTime = 0;
      rafId = window.requestAnimationFrame(tick);
    }
    return started;
  };

  const pause = () => {
    video.pause();
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    video.removeEventListener('loadeddata', handleLoadedData);
    video.removeEventListener('error', handleError);
    video.removeEventListener('play', handlePlay);
    video.removeEventListener('pause', handlePause);
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (video.parentNode) {
      video.parentNode.removeChild(video);
    }
    URL.revokeObjectURL(objectUrl);
  };

  play();

  return { play, pause, stop, video };
}
