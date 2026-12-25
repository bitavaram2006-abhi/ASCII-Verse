import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';

export default function ToastContainer() {
  const { toasts, dismissToast } = useNotifications();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed top-3 inset-x-3 sm:top-4 sm:right-4 sm:left-auto sm:w-[360px] z-[70] flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const isError = toast.type === 'error';
        const isSuccess = toast.type === 'success';

        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            className={`av-toast-enter pointer-events-auto flex items-start gap-2.5 border px-3.5 py-3 text-[12px] leading-5 backdrop-blur-md shadow-[0_12px_36px_rgba(0,0,0,0.85)] ${
              isError
                ? 'border-error/85 bg-[#1b0908]/95 text-[#ffd5d2]'
                : isSuccess
                  ? 'border-white/70 bg-black/95 text-white shadow-[0_0_24px_rgba(255,255,255,0.16)]'
                  : 'border-white/25 bg-black/92 text-white'
            }`}
          >
            {isError ? (
              <AlertCircle className="w-4 h-4 text-error shrink-0 mt-0.5" aria-hidden="true" />
            ) : isSuccess ? (
              <CheckCircle2 className="w-4 h-4 text-white shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <Info className="w-4 h-4 text-on-surface-variant shrink-0 mt-0.5" aria-hidden="true" />
            )}

            <p className="flex-1 min-w-0 break-words">{toast.message}</p>

            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className={`shrink-0 inline-flex items-center justify-center w-6 h-6 transition-colors cursor-pointer ${
                isError
                  ? 'text-[#ffb4ae] hover:text-white'
                  : 'text-on-surface-variant hover:text-white'
              }`}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
