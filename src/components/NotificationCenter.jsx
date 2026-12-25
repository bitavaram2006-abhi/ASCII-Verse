import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Trash2, X } from 'lucide-react';
import { formatRelativeTime, useNotifications } from '../context/NotificationContext';

export default function NotificationCenter({ compactMobile = false }) {
  const { notifications, unreadCount, markAllRead, clearAll } = useNotifications();
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const containerRef = useRef(null);
  const mobileSheetRef = useRef(null);

  // Refresh relative timestamps while panel is open
  useEffect(() => {
    if (!open) return undefined;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, [open]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return undefined;

    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleOutside = (e) => {
      const inTriggerOrDropdown = containerRef.current?.contains(e.target);
      const inMobileSheet = mobileSheetRef.current?.contains(e.target);
      if (!inTriggerOrDropdown && !inMobileSheet) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [open]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      markAllRead();
    }
  };

  const badgeText = unreadCount > 0 ? `(${unreadCount})` : '';

  const panelContent = (
    <>
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-outline-variant">
        <div className="flex items-center gap-2">
          <span className="text-[12px] font-semibold uppercase tracking-wider text-white">
            Notifications
          </span>
          {notifications.length > 0 && (
            <span className="text-[11px] text-on-surface-variant tabular-nums">
              {notifications.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={notifications.length === 0}
            onClick={clearAll}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 text-[11px] font-medium uppercase tracking-wider text-on-surface-variant border border-outline-variant hover:border-white hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3 h-3" aria-hidden="true" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close notifications"
            className="sm:hidden min-h-[36px] min-w-[36px] inline-flex items-center justify-center border border-outline-variant text-on-surface-variant hover:border-white hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="overflow-y-auto max-h-[58dvh] sm:max-h-[360px] divide-y divide-outline-variant">
        {notifications.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-[12px] text-on-surface-variant leading-5">
              Nothing yet. Conversion updates appear here.
            </p>
          </div>
        ) : (
          notifications.map((item) => {
            const isError = item.type === 'error';
            const isSuccess = item.type === 'success';
            return (
              <div
                key={item.id}
                className={`px-4 py-3 flex items-start gap-2.5 text-[12px] ${
                  isError ? 'bg-error/5' : ''
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-1.5 w-1.5 h-1.5 shrink-0 ${
                    isError
                      ? 'bg-error'
                      : isSuccess
                        ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]'
                        : 'bg-outline'
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <p className={`leading-5 break-words ${isError ? 'text-[#ffb4ae]' : 'text-white'}`}>
                    {item.message}
                  </p>
                  <p className="mt-0.5 text-[11px] text-on-surface-variant tabular-nums">
                    {formatRelativeTime(item.createdAt, now)}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        className={`min-h-[48px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 border px-2.5 sm:px-3 py-1.5 text-[12px] font-medium transition-colors duration-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white cursor-pointer ${
          open
            ? 'border-white bg-surface-container text-white shadow-[0_0_12px_rgba(255,255,255,0.2)]'
            : 'border-outline-variant bg-surface-container-low text-white hover:border-white hover:bg-surface-container'
        }`}
      >
        <Bell className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
        <span className={compactMobile ? 'hidden sm:inline' : 'inline'}>Notifications</span>
        {badgeText && (
          <span
            data-testid="unread-badge"
            className="text-white font-semibold tabular-nums drop-shadow-[0_0_6px_rgba(255,255,255,0.7)]"
          >
            {badgeText}
          </span>
        )}
      </button>

      {/* Desktop Dropdown (sm:+) */}
      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="hidden sm:flex flex-col absolute right-0 mt-2 w-[360px] bg-black/95 backdrop-blur-xl border border-white/25 shadow-[0_16px_48px_rgba(0,0,0,0.95),0_0_24px_rgba(255,255,255,0.06)] z-50"
        >
          {panelContent}
        </div>
      )}

      {/* Mobile Bottom Sheet (<640px) — portaled to document.body to escape header backdrop-filter containing block */}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="sm:hidden fixed inset-0 z-[80] flex flex-col justify-end">
            <div
              aria-hidden="true"
              onClick={() => setOpen(false)}
              className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            />
            <div
              ref={mobileSheetRef}
              role="dialog"
              aria-label="Notifications"
              className="av-sheet-enter relative w-full max-h-[78dvh] flex flex-col bg-[#080808] border-t border-white/30 pb-[max(12px,env(safe-area-inset-bottom))] shadow-[0_-16px_48px_rgba(0,0,0,0.95)]"
            >
              <div className="flex justify-center pt-2.5 pb-1">
                <span aria-hidden="true" className="w-10 h-1 bg-outline/70" />
              </div>
              {panelContent}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
