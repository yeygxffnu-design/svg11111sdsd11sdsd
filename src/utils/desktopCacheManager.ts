export interface DesktopElectronCacheStats {
  ok: boolean;
  totalBytes: number;
  persistentCacheBytes?: number;
  chromiumCacheBytes?: number;
  tempCacheBytes?: number;
  diskCacheBytes?: number;
  httpCacheBytes?: number;
  fileCount: number;
  cacheDir?: string;
}

export interface CachedUploadedFileMeta {
  id: string;
  name: string;
  format: string;
  mimeType: string;
  size: number;
  cachedAt: number;
  nativePath?: string;
  hasDiskCopy?: boolean;
  hasIdbBlob?: boolean;
}

export interface PersistentCacheStats {
  totalBytes: number;
  desktopDiskBytes: number;
  chromiumDiskBytes: number;
  indexedDbBytes: number;
  cacheStorageBytes: number;
  localCacheKeysCount: number;
  fileCount: number;
  isDesktopApp: boolean;
  cacheDir?: string;
}

export interface ClearPersistentCacheResult {
  ok: boolean;
  freedBytes: number;
  deletedItems: number;
  isDesktopApp: boolean;
  error?: string;
}

const PERSISTENT_CACHE_DB_NAME = 'mt_persistent_cache_v1';
const PERSISTENT_CACHE_DB_VERSION = 2;
const THUMB_STORE = 'thumbs';
const MEDIA_STORE = 'media';
const UPLOADED_FILES_STORE = 'uploaded_files';
const BROWSER_CACHE_NAME = 'mt-persistent-media-cache-v1';
const CACHE_CLEARED_EVENT = 'motiontools:cache-cleared';
const UPLOADED_FILES_CHANGED_EVENT = 'motiontools:uploaded-files-changed';

const MEMORY_MEDIA_CACHE = new Map<string, ArrayBuffer>();
const MEMORY_THUMB_CACHE = new Map<string, string>();
const MEMORY_UPLOADED_FILE_CACHE = new Map<string, File>();
let dbOpenPromise: Promise<IDBDatabase | null> | null = null;

interface DesktopBridgeCacheApi {
  isElectron?: boolean;
  getPathForFile?: (file: File) => string;
  getCacheStats?: () => Promise<DesktopElectronCacheStats>;
  clearAllCachedData?: () => Promise<{
    ok: boolean;
    freedBytes?: number;
    deletedFiles?: number;
    error?: string;
  }>;
  cacheUploadedFile?: (payload: {
    key: string;
    name?: string;
    mimeType?: string;
    data?: ArrayBuffer | Uint8Array;
    sourcePath?: string;
  }) => Promise<{ ok: boolean; bytes?: number; stored?: boolean; key?: string }>;
  readCachedUploadedFile?: (payload: {
    key: string;
    nativePath?: string;
  }) => Promise<{ ok: boolean; data?: Uint8Array | ArrayBuffer; size?: number }>;
  removeCachedUploadedFile?: (key: string) => Promise<{ ok: boolean }>;
}

function getElectronCacheBridge(): DesktopBridgeCacheApi | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { __DESKTOP_APP__?: DesktopBridgeCacheApi }).__DESKTOP_APP__;
  return bridge && bridge.isElectron ? bridge : null;
}

export function formatCacheByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Identifies ONLY disposable cache keys inside localStorage.
 * User accounts, permanent branding, Catbox userhash, gallery items, history,
 * and studio settings are NEVER matched here and remain 100% untouched.
 */
export function isCacheLocalStorageKey(key: string): boolean {
  if (!key) return false;
  if (key === 'mt_th_cache_v1') return true;
  if (key.startsWith('mt_cache_')) return true;
  if (key.startsWith('motiontools_cache_')) return true;
  return false;
}

export function clearSelectiveCacheStorageKeys(storage: Pick<Storage, 'length' | 'key' | 'removeItem'> | null | undefined): number {
  if (!storage) return 0;
  const toDelete: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && isCacheLocalStorageKey(k)) {
      toDelete.push(k);
    }
  }
  for (const k of toDelete) {
    try {
      storage.removeItem(k);
    } catch {
      // ignore storage errors
    }
  }
  return toDelete.length;
}

export function countSelectiveCacheStorageKeys(storage: Pick<Storage, 'length' | 'key' | 'getItem'> | null | undefined): {
  count: number;
  bytes: number;
} {
  if (!storage) return { count: 0, bytes: 0 };
  let count = 0;
  let bytes = 0;
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && isCacheLocalStorageKey(k)) {
      count++;
      try {
        const val = storage.getItem(k);
        if (val) bytes += val.length * 2;
      } catch {
        // ignore
      }
    }
  }
  return { count, bytes };
}

export async function ensurePersistentStorageQuota(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      const already =
        typeof navigator.storage.persisted === 'function'
          ? await navigator.storage.persisted().catch(() => false)
          : false;
      if (already) return true;
      return await navigator.storage.persist().catch(() => false);
    }
  } catch {
    // ignore
  }
  return false;
}

function openPersistentCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbOpenPromise) return dbOpenPromise;

  dbOpenPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(PERSISTENT_CACHE_DB_NAME, PERSISTENT_CACHE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(THUMB_STORE)) {
          db.createObjectStore(THUMB_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(MEDIA_STORE)) {
          db.createObjectStore(MEDIA_STORE, { keyPath: 'url' });
        }
        if (!db.objectStoreNames.contains(UPLOADED_FILES_STORE)) {
          db.createObjectStore(UPLOADED_FILES_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          try {
            db.close();
          } catch {
            // ignore
          }
          dbOpenPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbOpenPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbOpenPromise = null;
      resolve(null);
    }
  });

  return dbOpenPromise;
}

export async function getCachedThumb(id: string): Promise<string | null> {
  if (!id) return null;
  const mem = MEMORY_THUMB_CACHE.get(id);
  if (mem) return mem;

  const db = await openPersistentCacheDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(THUMB_STORE, 'readonly');
      const store = tx.objectStore(THUMB_STORE);
      const req = store.get(id);
      req.onsuccess = () => {
        const rec = req.result as { id: string; dataUrl?: string } | undefined;
        if (rec?.dataUrl) {
          MEMORY_THUMB_CACHE.set(id, rec.dataUrl);
          resolve(rec.dataUrl);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setCachedThumb(id: string, dataUrl: string): Promise<void> {
  if (!id || !dataUrl || !dataUrl.startsWith('data:image/')) return;
  MEMORY_THUMB_CACHE.set(id, dataUrl);

  const db = await openPersistentCacheDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(THUMB_STORE, 'readwrite');
      const store = tx.objectStore(THUMB_STORE);
      store.put({ id, dataUrl, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function getIdbCachedMedia(url: string): Promise<ArrayBuffer | null> {
  const db = await openPersistentCacheDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const store = tx.objectStore(MEDIA_STORE);
      const req = store.get(url);
      req.onsuccess = () => {
        const rec = req.result as { buffer?: ArrayBuffer } | undefined;
        if (rec?.buffer instanceof ArrayBuffer && rec.buffer.byteLength > 0) {
          resolve(rec.buffer);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putIdbCachedMedia(url: string, buffer: ArrayBuffer, mimeType: string): Promise<void> {
  // Keep single-entry IndexedDB binary ceiling reasonable (<= 48 MB); larger files still live in Electron's disk cache
  if (!url || !buffer || buffer.byteLength <= 0 || buffer.byteLength > 48 * 1024 * 1024) return;
  const db = await openPersistentCacheDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE);
      store.put({
        url,
        buffer: buffer.slice(0),
        mimeType: mimeType || 'application/octet-stream',
        size: buffer.byteLength,
        updatedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function getCacheStorageMedia(url: string): Promise<ArrayBuffer | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(BROWSER_CACHE_NAME);
    const match = await cache.match(url);
    if (match && match.ok) {
      const ab = await match.arrayBuffer();
      if (ab.byteLength > 0) return ab;
    }
  } catch {
    // ignore CacheStorage unavailability
  }
  return null;
}

async function putCacheStorageMedia(url: string, buffer: ArrayBuffer, mimeType: string): Promise<void> {
  if (typeof caches === 'undefined' || !url || buffer.byteLength <= 0) return;
  if (!/^https?:/i.test(url)) return;
  try {
    const cache = await caches.open(BROWSER_CACHE_NAME);
    const resp = new Response(buffer.slice(0), {
      status: 200,
      headers: {
        'Content-Type': mimeType || 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000',
      },
    });
    await cache.put(url, resp);
  } catch {
    // ignore CacheStorage quota or opaque URL failures
  }
}

/**
 * Fetches binary gifts/animations (.svga, .pag, .webp, .gif, etc.) using a multi-tier persistent cache:
 * 1. In-memory map
 * 2. IndexedDB (`mt_persistent_cache_v1`)
 * 3. Browser CacheStorage (`mt-persistent-media-cache-v1`)
 * 4. In Electron Windows Desktop: `/api/video-links/desktop-cache-asset?url=...` (persisted on disk in %APPDATA%)
 * 5. Direct network fetch (or `/api/video-links/asset-proxy` on web)
 */
export async function fetchWithPersistentMediaCache(
  url: string,
  isDesktopApp: boolean
): Promise<ArrayBuffer> {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) throw new Error('Missing media URL');

  const inMem = MEMORY_MEDIA_CACHE.get(cleanUrl);
  if (inMem && inMem.byteLength > 0) {
    return inMem.slice(0);
  }

  const fromIdb = await getIdbCachedMedia(cleanUrl);
  if (fromIdb && fromIdb.byteLength > 0) {
    MEMORY_MEDIA_CACHE.set(cleanUrl, fromIdb);
    return fromIdb.slice(0);
  }

  const fromCacheStorage = await getCacheStorageMedia(cleanUrl);
  if (fromCacheStorage && fromCacheStorage.byteLength > 0) {
    MEMORY_MEDIA_CACHE.set(cleanUrl, fromCacheStorage);
    void putIdbCachedMedia(cleanUrl, fromCacheStorage, 'application/octet-stream');
    return fromCacheStorage.slice(0);
  }

  const saveAndReturn = (ab: ArrayBuffer, mimeType: string): ArrayBuffer => {
    MEMORY_MEDIA_CACHE.set(cleanUrl, ab);
    void putIdbCachedMedia(cleanUrl, ab, mimeType);
    void putCacheStorageMedia(cleanUrl, ab, mimeType);
    return ab.slice(0);
  };

  if (isDesktopApp && /^https?:\/\//i.test(cleanUrl)) {
    try {
      const desktopRes = await fetch(
        `/api/video-links/desktop-cache-asset?url=${encodeURIComponent(cleanUrl)}`
      );
      if (desktopRes.ok) {
        const mimeType = desktopRes.headers.get('content-type') || 'application/octet-stream';
        const ab = await desktopRes.arrayBuffer();
        if (ab.byteLength > 0) {
          return saveAndReturn(ab, mimeType);
        }
      }
    } catch {
      // fall through to direct fetch
    }
  }

  try {
    const direct = await fetch(cleanUrl, { referrerPolicy: 'no-referrer' });
    if (direct.ok) {
      const mimeType = direct.headers.get('content-type') || 'application/octet-stream';
      const ab = await direct.arrayBuffer();
      if (ab.byteLength > 0) {
        return saveAndReturn(ab, mimeType);
      }
    }
  } catch {
    // Fall back to server proxy on CORS failure
  }

  if (!isDesktopApp && /^https?:\/\//i.test(cleanUrl)) {
    const proxied = await fetch(`/api/video-links/asset-proxy?url=${encodeURIComponent(cleanUrl)}`);
    if (proxied.ok) {
      const mimeType = proxied.headers.get('content-type') || 'application/octet-stream';
      const ab = await proxied.arrayBuffer();
      if (ab.byteLength > 0) {
        return saveAndReturn(ab, mimeType);
      }
    }
  }

  throw new Error('Asset fetch failed');
}

interface StoredUploadedFileRecord extends CachedUploadedFileMeta {
  blob?: Blob;
}

function getUploadedFileNativePath(file: File): string | undefined {
  if (!file) return undefined;
  try {
    const bridge = getElectronCacheBridge();
    if (bridge && typeof bridge.getPathForFile === 'function') {
      const p = bridge.getPathForFile(file);
      if (typeof p === 'string' && p.trim().length > 0) return p.trim();
    }
  } catch {
    // ignore
  }
  const legacyPath = (file as unknown as { path?: string }).path;
  if (typeof legacyPath === 'string' && legacyPath.trim().length > 0) {
    return legacyPath.trim();
  }
  return undefined;
}

function inferUploadedFileFormat(name: string): string {
  const lower = String(name || '').toLowerCase();
  if (lower.endsWith('.motiontools')) return 'PROJECT';
  const dot = lower.lastIndexOf('.');
  if (dot < 0 || dot >= lower.length - 1) return 'FILE';
  const ext = lower.slice(dot + 1);
  if (ext === 'json') return 'LOTTIE';
  return ext.toUpperCase();
}

function buildUploadedFileCacheId(file: File): string {
  const cleanName = String(file.name || 'file').trim().toLowerCase();
  return `uf_${cleanName}_${file.size}_${file.lastModified || 0}`;
}

function emitUploadedFilesChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(UPLOADED_FILES_CHANGED_EVENT));
  }
}

export function onUploadedFilesCacheChanged(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(UPLOADED_FILES_CHANGED_EVENT, listener);
  return () => window.removeEventListener(UPLOADED_FILES_CHANGED_EVENT, listener);
}

/**
 * Permanently caches any file uploaded by the user into the converter (persists across
 * app closes and Windows restarts until the user explicitly clears the cache).
 */
export async function cacheUploadedMotionFile(file: File): Promise<CachedUploadedFileMeta | null> {
  if (!file || typeof file.name !== 'string' || file.size <= 0) return null;

  void ensurePersistentStorageQuota();

  const id = buildUploadedFileCacheId(file);
  const nativePath = getUploadedFileNativePath(file);
  const cachedAt = Date.now();
  const format = inferUploadedFileFormat(file.name);
  const mimeType = file.type || 'application/octet-stream';

  MEMORY_UPLOADED_FILE_CACHE.set(id, file);

  const bridge = getElectronCacheBridge();
  let hasDiskCopy = false;

  if (bridge && typeof bridge.cacheUploadedFile === 'function') {
    try {
      if (nativePath && file.size <= 350 * 1024 * 1024) {
        const res = await bridge.cacheUploadedFile({
          key: id,
          name: file.name,
          mimeType,
          sourcePath: nativePath,
        });
        if (res?.ok && res.stored) hasDiskCopy = true;
      } else if (file.size <= 220 * 1024 * 1024) {
        const ab = await file.arrayBuffer();
        const res = await bridge.cacheUploadedFile({
          key: id,
          name: file.name,
          mimeType,
          data: new Uint8Array(ab),
        });
        if (res?.ok && res.stored) hasDiskCopy = true;
      }
    } catch {
      // fall through to IndexedDB storage
    }
  }

  const shouldStoreBlobInIdb = !hasDiskCopy && file.size <= 160 * 1024 * 1024;
  const record: StoredUploadedFileRecord = {
    id,
    name: file.name,
    format,
    mimeType,
    size: file.size,
    cachedAt,
    nativePath,
    hasDiskCopy,
    hasIdbBlob: shouldStoreBlobInIdb,
    ...(shouldStoreBlobInIdb ? { blob: file } : {}),
  };

  const db = await openPersistentCacheDb();
  if (db && db.objectStoreNames.contains(UPLOADED_FILES_STORE)) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(UPLOADED_FILES_STORE, 'readwrite');
        tx.objectStore(UPLOADED_FILES_STORE).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  emitUploadedFilesChanged();
  return {
    id: record.id,
    name: record.name,
    format: record.format,
    mimeType: record.mimeType,
    size: record.size,
    cachedAt: record.cachedAt,
    nativePath: record.nativePath,
    hasDiskCopy: record.hasDiskCopy,
    hasIdbBlob: record.hasIdbBlob,
  };
}

export async function listCachedUploadedMotionFiles(): Promise<CachedUploadedFileMeta[]> {
  const db = await openPersistentCacheDb();
  if (!db || !db.objectStoreNames.contains(UPLOADED_FILES_STORE)) {
    return Array.from(MEMORY_UPLOADED_FILE_CACHE.entries())
      .map(([id, file]) => ({
        id,
        name: file.name,
        format: inferUploadedFileFormat(file.name),
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        cachedAt: file.lastModified || Date.now(),
      }))
      .sort((a, b) => b.cachedAt - a.cachedAt);
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(UPLOADED_FILES_STORE, 'readonly');
      const req = tx.objectStore(UPLOADED_FILES_STORE).getAll();
      req.onsuccess = () => {
        const raw = Array.isArray(req.result) ? (req.result as StoredUploadedFileRecord[]) : [];
        const list: CachedUploadedFileMeta[] = raw
          .filter((r) => r && typeof r.id === 'string' && typeof r.name === 'string')
          .map((r) => ({
            id: r.id,
            name: r.name,
            format: r.format || inferUploadedFileFormat(r.name),
            mimeType: r.mimeType || 'application/octet-stream',
            size: Number(r.size || 0),
            cachedAt: Number(r.cachedAt || 0),
            nativePath: r.nativePath,
            hasDiskCopy: Boolean(r.hasDiskCopy),
            hasIdbBlob: Boolean(r.hasIdbBlob || r.blob),
          }))
          .sort((a, b) => b.cachedAt - a.cachedAt);
        resolve(list);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function restoreCachedUploadedMotionFile(id: string): Promise<File | null> {
  if (!id) return null;
  const mem = MEMORY_UPLOADED_FILE_CACHE.get(id);
  if (mem) {
    (mem as unknown as { __fromPersistentCacheRestore?: boolean }).__fromPersistentCacheRestore = true;
    return mem;
  }

  const db = await openPersistentCacheDb();
  if (!db || !db.objectStoreNames.contains(UPLOADED_FILES_STORE)) return null;

  const rec = await new Promise<StoredUploadedFileRecord | null>((resolve) => {
    try {
      const tx = db.transaction(UPLOADED_FILES_STORE, 'readonly');
      const req = tx.objectStore(UPLOADED_FILES_STORE).get(id);
      req.onsuccess = () => resolve((req.result as StoredUploadedFileRecord) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  if (!rec) return null;

  if (rec.blob instanceof Blob && rec.blob.size > 0) {
    const file = new File([rec.blob], rec.name, {
      type: rec.mimeType || rec.blob.type || 'application/octet-stream',
      lastModified: rec.cachedAt || Date.now(),
    });
    (file as unknown as { __fromPersistentCacheRestore?: boolean }).__fromPersistentCacheRestore = true;
    MEMORY_UPLOADED_FILE_CACHE.set(id, file);
    return file;
  }

  const bridge = getElectronCacheBridge();
  if (bridge && typeof bridge.readCachedUploadedFile === 'function') {
    try {
      const res = await bridge.readCachedUploadedFile({
        key: rec.id,
        nativePath: rec.nativePath,
      });
      if (res?.ok && res.data) {
        const rawBytes = res.data instanceof Uint8Array ? res.data : new Uint8Array(res.data);
        if (rawBytes.byteLength > 0) {
          const copied = new Uint8Array(rawBytes.byteLength);
          copied.set(rawBytes);
          const file = new File([copied.buffer], rec.name, {
            type: rec.mimeType || 'application/octet-stream',
            lastModified: rec.cachedAt || Date.now(),
          });
          (file as unknown as { __fromPersistentCacheRestore?: boolean }).__fromPersistentCacheRestore = true;
          MEMORY_UPLOADED_FILE_CACHE.set(id, file);
          return file;
        }
      }
    } catch {
      // ignore read failure
    }
  }

  return null;
}

export async function removeCachedUploadedMotionFile(id: string): Promise<void> {
  if (!id) return;
  MEMORY_UPLOADED_FILE_CACHE.delete(id);

  const db = await openPersistentCacheDb();
  if (db && db.objectStoreNames.contains(UPLOADED_FILES_STORE)) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(UPLOADED_FILES_STORE, 'readwrite');
        tx.objectStore(UPLOADED_FILES_STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  const bridge = getElectronCacheBridge();
  if (bridge && typeof bridge.removeCachedUploadedFile === 'function') {
    await bridge.removeCachedUploadedFile(id).catch(() => {});
  }

  emitUploadedFilesChanged();
}

async function measurePersistentIdbStats(): Promise<{ bytes: number; count: number }> {
  const db = await openPersistentCacheDb();
  if (!db) return { bytes: 0, count: 0 };

  const measureStore = (storeName: string): Promise<{ bytes: number; count: number }> =>
    new Promise((resolve) => {
      try {
        if (!db.objectStoreNames.contains(storeName)) {
          resolve({ bytes: 0, count: 0 });
          return;
        }
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.openCursor();
        let bytes = 0;
        let count = 0;
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            resolve({ bytes, count });
            return;
          }
          count++;
          const val = cursor.value as {
            dataUrl?: string;
            size?: number;
            buffer?: ArrayBuffer;
            blob?: Blob;
            hasDiskCopy?: boolean;
          };
          if (storeName === UPLOADED_FILES_STORE) {
            // Only count IDB blob bytes when stored in IDB (avoid double-counting Electron disk files)
            if (val?.blob instanceof Blob) {
              bytes += val.blob.size;
            }
          } else if (typeof val?.size === 'number') {
            bytes += val.size;
          } else if (val?.buffer instanceof ArrayBuffer) {
            bytes += val.buffer.byteLength;
          } else if (typeof val?.dataUrl === 'string') {
            bytes += val.dataUrl.length;
          }
          cursor.continue();
        };
        req.onerror = () => resolve({ bytes, count });
      } catch {
        resolve({ bytes: 0, count: 0 });
      }
    });

  const [thumbs, media, uploaded] = await Promise.all([
    measureStore(THUMB_STORE),
    measureStore(MEDIA_STORE),
    measureStore(UPLOADED_FILES_STORE),
  ]);
  return {
    bytes: thumbs.bytes + media.bytes + uploaded.bytes,
    count: thumbs.count + media.count + uploaded.count,
  };
}

async function measureCacheStorageBytes(): Promise<{ bytes: number; count: number }> {
  if (typeof caches === 'undefined') return { bytes: 0, count: 0 };
  try {
    const cacheNames = await caches.keys();
    let bytes = 0;
    let count = 0;
    for (const name of cacheNames) {
      const cache = await caches.open(name);
      const keys = await cache.keys();
      count += keys.length;
      for (const req of keys) {
        try {
          const res = await cache.match(req);
          if (!res) continue;
          const cl = Number(res.headers.get('content-length') || 0);
          if (cl > 0) {
            bytes += cl;
          } else {
            const buf = await res.clone().arrayBuffer();
            bytes += buf.byteLength;
          }
        } catch {
          // ignore opaque entry
        }
      }
    }
    return { bytes, count };
  } catch {
    return { bytes: 0, count: 0 };
  }
}

export async function getPersistentCacheStats(): Promise<PersistentCacheStats> {
  const bridge = getElectronCacheBridge();
  const isDesktopApp = Boolean(bridge);

  const [electronStats, idbStats, cacheStorageStats] = await Promise.all([
    bridge?.getCacheStats
      ? bridge.getCacheStats().catch(() => null)
      : Promise.resolve(null),
    measurePersistentIdbStats(),
    measureCacheStorageBytes(),
  ]);

  const localStats =
    typeof window !== 'undefined'
      ? countSelectiveCacheStorageKeys(window.localStorage)
      : { count: 0, bytes: 0 };

  const desktopDiskBytes = Number(
    electronStats?.persistentCacheBytes ?? electronStats?.diskCacheBytes ?? 0
  );
  const chromiumDiskBytes =
    Number(electronStats?.chromiumCacheBytes ?? electronStats?.httpCacheBytes ?? 0) +
    Number(electronStats?.tempCacheBytes || 0);

  const totalBytes =
    desktopDiskBytes +
    chromiumDiskBytes +
    idbStats.bytes +
    cacheStorageStats.bytes +
    localStats.bytes;

  return {
    totalBytes,
    desktopDiskBytes,
    chromiumDiskBytes,
    indexedDbBytes: idbStats.bytes,
    cacheStorageBytes: cacheStorageStats.bytes,
    localCacheKeysCount: localStats.count,
    fileCount:
      Number(electronStats?.fileCount || 0) +
      idbStats.count +
      cacheStorageStats.count +
      localStats.count,
    isDesktopApp,
    cacheDir: electronStats?.cacheDir,
  };
}

export function onPersistentCacheCleared(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(CACHE_CLEARED_EVENT, listener);
  return () => window.removeEventListener(CACHE_CLEARED_EVENT, listener);
}

/**
 * Deletes ALL cached data (Electron HTTP/Media/Shader/Code cache, %APPDATA%/persistent_cache,
 * mt_persistent_cache_v1 IndexedDB, CacheStorage, and disposable mt_th_cache_v1/mt_cache_* keys)
 * while strictly preserving user accounts, gallery JSON, upload history, permanent links, and settings.
 */
export async function clearAllPersistentCaches(): Promise<ClearPersistentCacheResult> {
  const bridge = getElectronCacheBridge();
  const isDesktopApp = Boolean(bridge);
  let freedBytes = 0;
  let deletedItems = 0;

  try {
    const beforeStats = await getPersistentCacheStats().catch(() => null);
    if (beforeStats) {
      freedBytes = beforeStats.totalBytes;
    }

    // 1. In-memory caches
    deletedItems +=
      MEMORY_MEDIA_CACHE.size + MEMORY_THUMB_CACHE.size + MEMORY_UPLOADED_FILE_CACHE.size;
    MEMORY_MEDIA_CACHE.clear();
    MEMORY_THUMB_CACHE.clear();
    MEMORY_UPLOADED_FILE_CACHE.clear();

    // 2. Selective cache-only localStorage keys
    if (typeof window !== 'undefined') {
      deletedItems += clearSelectiveCacheStorageKeys(window.localStorage);
    }

    // 3. Dedicated IndexedDB cache stores (does NOT touch MotionToolsLocalGiftIndexV1 or platform state)
    const db = await openPersistentCacheDb();
    if (db) {
      await Promise.all([
        new Promise<void>((resolve) => {
          try {
            const tx = db.transaction(THUMB_STORE, 'readwrite');
            tx.objectStore(THUMB_STORE).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
          } catch {
            resolve();
          }
        }),
        new Promise<void>((resolve) => {
          try {
            const tx = db.transaction(MEDIA_STORE, 'readwrite');
            tx.objectStore(MEDIA_STORE).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
          } catch {
            resolve();
          }
        }),
        new Promise<void>((resolve) => {
          try {
            if (!db.objectStoreNames.contains(UPLOADED_FILES_STORE)) {
              resolve();
              return;
            }
            const tx = db.transaction(UPLOADED_FILES_STORE, 'readwrite');
            tx.objectStore(UPLOADED_FILES_STORE).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
          } catch {
            resolve();
          }
        }),
      ]);
      deletedItems += 1;
    }

    // 4. Browser CacheStorage
    if (typeof caches !== 'undefined') {
      try {
        const names = await caches.keys();
        for (const name of names) {
          const ok = await caches.delete(name).catch(() => false);
          if (ok) deletedItems += 1;
        }
      } catch {
        // ignore
      }
    }

    // 5. Electron native Windows disk cache (ChromiumDiskCache, persistent_cache, CodeCache, CacheStorage)
    if (bridge?.clearAllCachedData) {
      const res = await bridge.clearAllCachedData();
      if (res && typeof res.freedBytes === 'number' && res.freedBytes > freedBytes) {
        freedBytes = res.freedBytes;
      }
      if (res && typeof res.deletedFiles === 'number') {
        deletedItems += res.deletedFiles;
      }
    }

    // 6. Notify mounted React studios to drop in-memory thumbnail maps & refresh media URLs
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CACHE_CLEARED_EVENT));
      window.dispatchEvent(new CustomEvent(UPLOADED_FILES_CHANGED_EVENT));
    }

    return {
      ok: true,
      freedBytes,
      deletedItems,
      isDesktopApp,
    };
  } catch (err) {
    return {
      ok: false,
      freedBytes,
      deletedItems,
      isDesktopApp,
      error: err instanceof Error ? err.message : 'Cache clear failed',
    };
  }
}
