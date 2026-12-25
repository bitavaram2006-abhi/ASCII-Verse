import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const NotificationContext = createContext(null);
const STORAGE_KEY = 'av_notifications_v1';
const MAX_NOTIFICATIONS = 50;
const TOAST_DURATION_MS = 4000;

function readStoredNotifications() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStoredNotifications(items) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function formatRelativeTime(timestamp, now = Date.now()) {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState(() => readStoredNotifications());
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  // Sync notifications across tabs when localStorage changes
  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === STORAGE_KEY) {
        setNotifications(readStoredNotifications());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Clean up toast timers on unmount
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (message, type = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const entry = {
        id,
        message,
        type,
        createdAt: Date.now(),
        read: false,
      };

      setNotifications((prev) => {
        const next = [entry, ...prev].slice(0, MAX_NOTIFICATIONS);
        writeStoredNotifications(next);
        return next;
      });

      setToasts((prev) => [entry, ...prev].slice(0, 4));

      const timerId = window.setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, TOAST_DURATION_MS);
      timersRef.current.set(id, timerId);

      return entry;
    },
    []
  );

  const markAllRead = useCallback(() => {
    setNotifications((prev) => {
      const hasUnread = prev.some((n) => !n.read);
      if (!hasUnread) return prev;
      const next = prev.map((n) => (n.read ? n : { ...n, read: true }));
      writeStoredNotifications(next);
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    setNotifications([]);
    writeStoredNotifications([]);
  }, []);

  const requestBrowserPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    if (window.Notification.permission === 'default') {
      try {
        return await window.Notification.requestPermission();
      } catch {
        return 'denied';
      }
    }
    return window.Notification.permission;
  }, []);

  const sendBrowserNotification = useCallback((body) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    if (!document.hidden) return false;
    if (window.Notification.permission !== 'granted') return false;

    try {
      new window.Notification(`ASCII Verse: ${body}`, {
        tag: 'ascii-verse-conversion',
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  const unreadCount = notifications.reduce((sum, n) => sum + (n.read ? 0 : 1), 0);

  const value = {
    notifications,
    toasts,
    unreadCount,
    notify,
    markAllRead,
    clearAll,
    dismissToast,
    requestBrowserPermission,
    sendBrowserNotification,
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
}
