import { Download, FileText, Film, Image as ImageIcon, Layers } from 'lucide-react';

export default function DownloadActions({
  isVideo,
  onDownloadPng,
  onDownloadTxt,
  onDownloadVideo,
  onDownloadGif,
  onDownloadFrames,
  showGif = false,
  showFrames = false,
  busyAction = '',
  videoExtension = 'mp4',
}) {
  if (!isVideo) {
    return (
      <div className="flex flex-wrap items-center gap-3 w-full">
        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={onDownloadPng}
          className="btn-white-bloom w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-[13px] font-semibold tracking-wide cursor-pointer"
        >
          <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{busyAction === 'png' ? 'Exporting PNG...' : 'Download PNG'}</span>
        </button>

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={onDownloadTxt}
          className="btn-outline-glass min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 text-[12px] sm:text-[13px] font-medium whitespace-nowrap cursor-pointer"
        >
          <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{busyAction === 'txt' ? 'Saving TXT...' : 'Download TXT'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3 w-full">
      <button
        type="button"
        disabled={Boolean(busyAction)}
        onClick={onDownloadVideo}
        className="btn-white-bloom w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-[13px] font-semibold tracking-wide cursor-pointer"
      >
        <Film className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>
          {busyAction === 'video' ? 'Preparing video...' : 'Download video'}
          {busyAction !== 'video' && (
            <span className="ml-1 text-[11px] opacity-65 uppercase">
              {videoExtension}
            </span>
          )}
        </span>
      </button>

      {showGif && (
        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={onDownloadGif}
          className="btn-outline-glass min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 text-[12px] sm:text-[13px] font-medium whitespace-nowrap cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{busyAction === 'gif' ? 'Building GIF...' : 'Download GIF'}</span>
        </button>
      )}

      {showFrames && (
        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={onDownloadFrames}
          className="btn-outline-glass min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 text-[12px] sm:text-[13px] font-medium whitespace-nowrap cursor-pointer"
        >
          <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{busyAction === 'frames' ? 'Zipping frames...' : 'Download frames'}</span>
        </button>
      )}
    </div>
  );
}
