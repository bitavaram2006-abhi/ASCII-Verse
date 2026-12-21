const DB_NAME = 'ascii-verse-db';
const DB_VERSION = 1;
const STORE_NAME = 'viewer-jobs';
const LATEST_KEY = 'latest';

function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB.'));
  });
}

/**
 * Store the selected media file and conversion settings in IndexedDB for /viewer.
 */
export async function saveViewerJob({ file, settings }) {
  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(
        {
          file,
          fileName: file?.name || 'untitled_media',
          fileType: file?.type || '',
          fileSize: file?.size || 0,
          settings,
          createdAt: Date.now(),
        },
        LATEST_KEY
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to save job to IndexedDB.'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted.'));
    });
  } finally {
    db.close();
  }
}

/**
 * Read the latest stored media file and conversion settings from IndexedDB.
 */
export async function loadViewerJob() {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(LATEST_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('Failed to read job from IndexedDB.'));
    });
  } finally {
    db.close();
  }
}
