import { frameToAscii } from './ascii';

const CHAR_ASPECT_CORRECTION = 0.5;
const MONO_FONT = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

export function getBaseName(fileName = 'ascii-art') {
  const withoutExt = String(fileName).replace(/\.[^/.]+$/, '').trim();
  const sanitized = withoutExt.replace(/[<>:"/\\|?*]+/g, '-').replace(/\s+/g, '-');
  return sanitized || 'ascii-art';
}

export function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Determine the best supported MediaRecorder MIME type, preferring MP4.
 */
export function getPreferredVideoMime() {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', extension: 'mp4', isMp4: false };
  }

  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E', extension: 'mp4', isMp4: true },
    { mimeType: 'video/mp4;codecs=avc1', extension: 'mp4', isMp4: true },
    { mimeType: 'video/mp4', extension: 'mp4', isMp4: true },
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm', isMp4: false },
    { mimeType: 'video/webm;codecs=vp8', extension: 'webm', isMp4: false },
    { mimeType: 'video/webm', extension: 'webm', isMp4: false },
  ];

  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
      return candidate;
    }
  }

  return { mimeType: '', extension: 'webm', isMp4: false };
}

/**
 * Draw an ASCII frame onto a canvas (even dimensions for video encoder compatibility).
 */
export function renderAsciiFrameToCanvas(
  frame,
  { colorMode = 'white', invert = false } = {},
  { targetCanvas = null, maxWidth = 1280, padding = 16 } = {}
) {
  const cols = frame.width || (frame.lines[0]?.length ?? 1);
  const rows = frame.height || frame.lines.length || 1;

  // Choose clean font size fitting within maxWidth
  const availWidth = Math.max(240, maxWidth - padding * 2);
  const rawFontSize = availWidth / (cols * 0.6);
  const fontSize = Math.max(5, Math.min(18, Math.floor(rawFontSize)));
  const charWidth = fontSize * 0.6;
  const lineHeight = fontSize;

  let canvasWidth = Math.ceil(cols * charWidth + padding * 2);
  let canvasHeight = Math.ceil(rows * lineHeight + padding * 2);
  // Ensure even dimensions for MP4/WebM encoders
  if (canvasWidth % 2 !== 0) canvasWidth += 1;
  if (canvasHeight % 2 !== 0) canvasHeight += 1;

  const canvas = targetCanvas || document.createElement('canvas');
  if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not acquire 2D canvas context for export.');

  // Background
  ctx.fillStyle = invert ? '#ffffff' : '#000000';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  ctx.font = `${fontSize}px ${MONO_FONT}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  const defaultFg = invert
    ? colorMode === 'green'
      ? '#15803d'
      : '#000000'
    : colorMode === 'green'
      ? '#4ade80'
      : '#ffffff';

  const useColors = colorMode === 'original' && Array.isArray(frame.colors);

  for (let y = 0; y < frame.lines.length; y += 1) {
    const line = frame.lines[y];
    const py = padding + y * lineHeight;

    if (!useColors) {
      ctx.fillStyle = defaultFg;
      ctx.fillText(line, padding, py);
    } else {
      const colorRow = frame.colors[y];
      let runColor = colorRow?.[0] || defaultFg;
      let runStart = 0;
      let runText = '';

      for (let x = 0; x < line.length; x += 1) {
        const color = colorRow?.[x] || defaultFg;
        if (color === runColor) {
          runText += line[x];
        } else {
          ctx.fillStyle = runColor;
          ctx.fillText(runText, padding + runStart * charWidth, py);
          runColor = color;
          runStart = x;
          runText = line[x];
        }
      }

      if (runText) {
        ctx.fillStyle = runColor;
        ctx.fillText(runText, padding + runStart * charWidth, py);
      }
    }
  }

  return canvas;
}

export async function exportImagePng(frame, settings, fileName) {
  const canvas = renderAsciiFrameToCanvas(frame, settings, { maxWidth: 1600, padding: 24 });
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not generate PNG file.'))),
      'image/png'
    );
  });
  const outName = `${getBaseName(fileName)}-ascii.png`;
  triggerDownload(blob, outName);
  return outName;
}

export function exportImageTxt(lines, fileName) {
  const text = Array.isArray(lines) ? lines.join('\n') : String(lines || '');
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const outName = `${getBaseName(fileName)}-ascii.txt`;
  triggerDownload(blob, outName);
  return outName;
}

/**
 * Convert a video file into an encoded ASCII video (MP4 preferred, WebM fallback)
 * while firing progress milestones (25, 50, 75) and optionally sampling ASCII frames
 * for GIF / ZIP-frames export.
 */
export async function convertVideoToAsciiArtifacts(
  file,
  settings,
  {
    fps = 12,
    maxDurationSec = 20,
    maxGifFrames = 36,
    maxZipFrames = 40,
    captureGif = false,
    captureFrames = false,
    onProgress,
    onPreviewFrame,
    _forceWebm = false,
  } = {}
) {
  const { cols = 100, charset = 'classic', invert = false, colorMode = 'white' } = settings;
  const includeColors = colorMode === 'original';
  const targetCols = Math.max(24, Math.min(240, Math.round(cols)));

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.style.position = 'fixed';
  video.style.width = '1px';
  video.style.height = '1px';
  video.style.opacity = '0';
  video.style.left = '-9999px';
  video.style.pointerEvents = 'none';
  document.body.appendChild(video);

  const sampleCanvas = document.createElement('canvas');
  const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  const renderCanvas = document.createElement('canvas');

  let recorder = null;
  let rafId = null;

  const cleanup = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    try {
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
    } catch {
      // Ignore already-stopped recorder
    }
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (video.parentNode) {
      video.parentNode.removeChild(video);
    }
    URL.revokeObjectURL(objectUrl);
  };

  try {
    await new Promise((resolve, reject) => {
      const onLoaded = () => {
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onErr);
        resolve();
      };
      const onErr = () => {
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onErr);
        reject(new Error('Could not decode this video file. Try an MP4 (H.264) or WebM video.'));
      };
      if (video.readyState >= 2) {
        resolve();
        return;
      }
      video.addEventListener('loadeddata', onLoaded);
      video.addEventListener('error', onErr);
    });

    const aspect = video.videoHeight && video.videoWidth
      ? video.videoHeight / video.videoWidth
      : 9 / 16;
    const targetRows = Math.max(1, Math.round(targetCols * aspect * CHAR_ASPECT_CORRECTION));
    sampleCanvas.width = targetCols;
    sampleCanvas.height = targetRows;

    const totalDuration =
      Number.isFinite(video.duration) && video.duration > 0
        ? Math.min(video.duration, maxDurationSec)
        : 4;

    const drawAsciiFrame = () => {
      sampleCtx.drawImage(video, 0, 0, targetCols, targetRows);
      const asciiFrame = frameToAscii(sampleCtx, targetCols, targetRows, {
        charset,
        invert,
        includeColors,
      });
      renderAsciiFrameToCanvas(
        asciiFrame,
        { colorMode, invert },
        { targetCanvas: renderCanvas, maxWidth: 960, padding: 14 }
      );
      return asciiFrame;
    };

    // Draw initial frame before starting MediaRecorder so canvas dimensions are finalized
    const firstFrame = drawAsciiFrame();
    if (typeof onPreviewFrame === 'function') {
      onPreviewFrame(firstFrame);
    }

    const mimeChoice = _forceWebm
      ? {
          mimeType:
            typeof MediaRecorder !== 'undefined' &&
            MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
              ? 'video/webm;codecs=vp8'
              : 'video/webm',
          extension: 'webm',
          isMp4: false,
        }
      : getPreferredVideoMime();
    const canRecord = typeof MediaRecorder !== 'undefined' && typeof renderCanvas.captureStream === 'function';
    const chunks = [];
    let recordingDone = Promise.resolve();

    if (canRecord) {
      const stream = renderCanvas.captureStream(fps);
      const options = mimeChoice.mimeType
        ? { mimeType: mimeChoice.mimeType, videoBitsPerSecond: 1_800_000 }
        : { videoBitsPerSecond: 1_800_000 };
      recorder = new MediaRecorder(stream, options);
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };
      recordingDone = new Promise((resolve) => {
        recorder.onstop = resolve;
      });
      recorder.start(120);
    }

    const capturedGifCanvases = [];
    const capturedZipFrames = [];
    const gifIntervalSec = totalDuration / Math.max(1, maxGifFrames);
    const zipIntervalSec = totalDuration / Math.max(1, maxZipFrames);
    let nextGifTime = 0;
    let nextZipTime = 0;

    const captureExtrasIfNeeded = (currentTime, asciiFrame) => {
      if (captureGif && capturedGifCanvases.length < maxGifFrames && currentTime >= nextGifTime) {
        const gCanvas = document.createElement('canvas');
        const scale = Math.min(1, 480 / renderCanvas.width);
        gCanvas.width = Math.max(2, Math.round(renderCanvas.width * scale));
        gCanvas.height = Math.max(2, Math.round(renderCanvas.height * scale));
        gCanvas.getContext('2d').drawImage(renderCanvas, 0, 0, gCanvas.width, gCanvas.height);
        capturedGifCanvases.push(gCanvas);
        nextGifTime += gifIntervalSec;
      }
      if (captureFrames && capturedZipFrames.length < maxZipFrames && currentTime >= nextZipTime) {
        capturedZipFrames.push(asciiFrame);
        nextZipTime += zipIntervalSec;
      }
    };

    captureExtrasIfNeeded(0, firstFrame);

    const emittedMilestones = new Set();
    const emitMilestones = (pct) => {
      for (const m of [25, 50, 75]) {
        if (pct >= m && !emittedMilestones.has(m)) {
          emittedMilestones.add(m);
          if (typeof onProgress === 'function') {
            onProgress(m);
          }
        }
      }
    };

    const frameIntervalMs = 1000 / Math.max(1, fps);
    let lastDrawMs = 0;
    let finished = false;

    try {
      await video.play();
    } catch {
      // Fallback: step manually if autoplay fails
      const steps = Math.max(1, Math.min(48, Math.round(totalDuration * fps)));
      for (let i = 1; i <= steps; i += 1) {
        const targetTime = (totalDuration * i) / steps;
        await new Promise((resolve) => {
          const onSeeked = () => {
            video.removeEventListener('seeked', onSeeked);
            resolve();
          };
          video.addEventListener('seeked', onSeeked);
          video.currentTime = Math.min(targetTime, Math.max(0, totalDuration - 0.01));
        });
        const frame = drawAsciiFrame();
        captureExtrasIfNeeded(targetTime, frame);
        if (typeof onPreviewFrame === 'function') onPreviewFrame(frame);
        emitMilestones((i / steps) * 100);
        await new Promise((r) => setTimeout(r, Math.max(20, frameIntervalMs)));
      }
      finished = true;
    }

    if (!finished) {
      await new Promise((resolve) => {
        const done = () => {
          if (finished) return;
          finished = true;
          video.removeEventListener('ended', done);
          resolve();
        };
        video.addEventListener('ended', done);

        const loop = (now) => {
          if (finished) return;
          if (video.currentTime >= totalDuration || video.ended) {
            emitMilestones(75);
            done();
            return;
          }

          if (now - lastDrawMs >= frameIntervalMs) {
            lastDrawMs = now;
            const frame = drawAsciiFrame();
            captureExtrasIfNeeded(video.currentTime, frame);
            if (typeof onPreviewFrame === 'function') {
              onPreviewFrame(frame);
            }
            const pct = (video.currentTime / totalDuration) * 100;
            emitMilestones(pct);
          }

          rafId = window.requestAnimationFrame(loop);
        };

        rafId = window.requestAnimationFrame(loop);
      });
    }

    // Ensure 25/50/75 milestones fired even on ultra-short clips
    emitMilestones(75);

    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
      await recordingDone;
    }

    const finalMime = recorder?.mimeType || mimeChoice.mimeType || 'video/webm';
    const isMp4 = finalMime.includes('mp4');
    const videoExtension = isMp4 ? 'mp4' : 'webm';
    const videoBlob = new Blob(chunks, { type: finalMime });

    // Some Chromium builds report video/mp4 as supported but emit 0 bytes; fall back to WebM.
    if (canRecord && videoBlob.size === 0 && isMp4 && !_forceWebm) {
      cleanup();
      return convertVideoToAsciiArtifacts(file, settings, {
        fps,
        maxDurationSec,
        maxGifFrames,
        maxZipFrames,
        captureGif,
        captureFrames,
        onProgress,
        onPreviewFrame,
        _forceWebm: true,
      });
    }

    return {
      videoBlob,
      videoExtension,
      mimeType: finalMime,
      isMp4,
      gifCanvases: capturedGifCanvases,
      zipFrames: capturedZipFrames,
      frameDelayMs: Math.max(50, Math.round(gifIntervalSec * 1000)),
      width: firstFrame.width,
      height: firstFrame.height,
      duration: totalDuration,
    };
  } finally {
    cleanup();
  }
}

/* ============================================================================
 * Pure-JS GIF89a Encoder (zero external dependencies)
 * ========================================================================== */

function buildPalette(mode) {
  const palette = new Uint8Array(256 * 3);
  if (mode === 'original') {
    // 6x6x6 web-safe RGB cube (216 colors) + grayscale fill
    let idx = 0;
    for (let r = 0; r < 6; r += 1) {
      for (let g = 0; g < 6; g += 1) {
        for (let b = 0; b < 6; b += 1) {
          palette[idx++] = Math.round((r * 255) / 5);
          palette[idx++] = Math.round((g * 255) / 5);
          palette[idx++] = Math.round((b * 255) / 5);
        }
      }
    }
    return palette;
  }

  for (let i = 0; i < 256; i += 1) {
    if (mode === 'green') {
      palette[i * 3] = Math.round(i * 0.29);
      palette[i * 3 + 1] = i;
      palette[i * 3 + 2] = Math.round(i * 0.5);
    } else {
      palette[i * 3] = i;
      palette[i * 3 + 1] = i;
      palette[i * 3 + 2] = i;
    }
  }
  return palette;
}

function mapPixelToPalette(r, g, b, mode) {
  if (mode === 'original') {
    const ri = Math.round((r * 5) / 255);
    const gi = Math.round((g * 5) / 255);
    const bi = Math.round((b * 5) / 255);
    return ri * 36 + gi * 6 + bi;
  }
  if (mode === 'green') {
    return g;
  }
  return Math.round(0.299 * r + 0.587 * g + 0.114 * b);
}

function lzwEncode(indices, minCodeSize = 8) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const output = [];

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let dict = new Map();

  let bitBuffer = 0;
  let bitCount = 0;

  const writeBits = (value, size) => {
    bitBuffer |= value << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      output.push(bitBuffer & 0xff);
      bitBuffer >>= 8;
      bitCount -= 8;
    }
  };

  const resetDict = () => {
    dict = new Map();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  writeBits(clearCode, codeSize);

  let prefix = indices[0];
  for (let i = 1; i < indices.length; i += 1) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    if (dict.has(key)) {
      prefix = dict.get(key);
    } else {
      writeBits(prefix, codeSize);
      if (nextCode < 4096) {
        dict.set(key, nextCode);
        nextCode += 1;
        if (nextCode > (1 << codeSize) && codeSize < 12) {
          codeSize += 1;
        }
      } else {
        writeBits(clearCode, codeSize);
        resetDict();
      }
      prefix = k;
    }
  }

  writeBits(prefix, codeSize);
  writeBits(eoiCode, codeSize);

  if (bitCount > 0) {
    output.push(bitBuffer & 0xff);
  }
  return output;
}

export function encodeGifFromCanvases(canvases, { colorMode = 'white' } = {}, delayMs = 100) {
  if (!canvases || canvases.length === 0) {
    throw new Error('No frames available to build a GIF.');
  }

  const width = canvases[0].width;
  const height = canvases[0].height;
  const palette = buildPalette(colorMode);
  const bytes = [];

  const pushStr = (s) => {
    for (let i = 0; i < s.length; i += 1) bytes.push(s.charCodeAt(i));
  };
  const pushU16 = (v) => {
    bytes.push(v & 0xff, (v >> 8) & 0xff);
  };

  // GIF89a header
  pushStr('GIF89a');
  pushU16(width);
  pushU16(height);
  bytes.push(0xf7, 0x00, 0x00); // Global color table, 256 colors (8-bit)
  for (let i = 0; i < palette.length; i += 1) bytes.push(palette[i]);

  // Netscape 2.0 loop extension (infinite loop)
  bytes.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  const delayCs = Math.max(2, Math.round(delayMs / 10));

  for (const canvas of canvases) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, width, height).data;
    const indices = new Uint8Array(width * height);
    for (let i = 0, p = 0; i < indices.length; i += 1, p += 4) {
      indices[i] = mapPixelToPalette(imgData[p], imgData[p + 1], imgData[p + 2], colorMode);
    }

    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04, 0x04);
    pushU16(delayCs);
    bytes.push(0x00, 0x00);

    // Image Descriptor
    bytes.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(width);
    pushU16(height);
    bytes.push(0x00);

    // Image Data
    const minCodeSize = 8;
    bytes.push(minCodeSize);
    const lzwData = lzwEncode(indices, minCodeSize);
    for (let i = 0; i < lzwData.length; i += 255) {
      const chunkLen = Math.min(255, lzwData.length - i);
      bytes.push(chunkLen);
      for (let j = 0; j < chunkLen; j += 1) {
        bytes.push(lzwData[i + j]);
      }
    }
    bytes.push(0x00); // Block terminator
  }

  bytes.push(0x3b); // Trailer
  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
}

/* ============================================================================
 * Pure-JS STORE-mode ZIP Builder (CRC32 + local/central headers)
 * ========================================================================== */

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    c = CRC32_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export async function exportFramesZip(frames, settings, fileName) {
  if (!frames || frames.length === 0) {
    throw new Error('No frames available to export.');
  }

  const baseName = getBaseName(fileName);
  const encoder = new TextEncoder();
  const entries = [];
  let offset = 0;
  const parts = [];

  for (let i = 0; i < frames.length; i += 1) {
    const canvas = renderAsciiFrameToCanvas(frames[i], settings, { maxWidth: 960, padding: 14 });
    const pngBlob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode frame PNG.'))),
        'image/png'
      );
    });
    const data = new Uint8Array(await pngBlob.arrayBuffer());
    const nameBytes = encoder.encode(`${baseName}-frame-${String(i + 1).padStart(4, '0')}.png`);
    const crc = crc32(data);

    // Local file header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    parts.push(localHeader, data);
    entries.push({ nameBytes, crc, size: data.length, offset });
    offset += localHeader.length + data.length;
  }

  const centralStart = offset;
  let centralSize = 0;

  for (const entry of entries) {
    const cd = new Uint8Array(46 + entry.nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, entry.crc, true);
    cv.setUint32(20, entry.size, true);
    cv.setUint32(24, entry.size, true);
    cv.setUint16(28, entry.nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, entry.offset, true);
    cd.set(entry.nameBytes, 46);
    parts.push(cd);
    centralSize += cd.length;
  }

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, centralStart, true);
  ev.setUint16(20, 0, true);
  parts.push(eocd);

  const zipBlob = new Blob(parts, { type: 'application/zip' });
  const outName = `${baseName}-ascii-frames.zip`;
  triggerDownload(zipBlob, outName);
  return outName;
}
