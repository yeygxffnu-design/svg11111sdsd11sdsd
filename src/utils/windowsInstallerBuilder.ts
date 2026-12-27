import JSZip from 'jszip';
import { generateEmbeddedDesktopVideoDownloaderRuntimeJs } from './desktopVideoDownloaderRuntime.ts';

export const WINDOWS_APP_VERSION = '1.0.24';
export const ELECTRON_RUNTIME_VERSION = '33.3.1';
export const ELECTRON_RUNTIME_ZIP_NAME = `electron-v${ELECTRON_RUNTIME_VERSION}-win32-x64.zip`;
export const WINDOWS_INSTALLER_ZIP_NAME = 'MotionTools-Windows-x64-Setup.zip';
export const WINDOWS_SETUP_BAT_NAME = 'Setup-MotionTools.bat';
export const DEFAULT_WINDOWS_INSTALL_PATH =
  'C:\\Users\\%USERNAME%\\AppData\\Local\\Programs\\MotionTools-v1.0.24';

export const WINDOWS_PRIMARY_OWNED_EXTENSIONS = ['.svga', '.motiontools'] as const;
export const WINDOWS_OPEN_WITH_EXTENSIONS = [
  '.svga',
  '.vap',
  '.yyeva',
  '.pag',
  '.lottie',
  '.dotlottie',
  '.mp4',
  '.mov',
  '.webm',
  '.gif',
  '.webp',
  '.apng',
  '.png',
  '.jpg',
  '.jpeg',
  '.svg',
  '.json',
  '.zip',
  '.motiontools',
] as const;

export interface WindowsInstallerBuildOptions {
  brandTitle: string;
  appName: string;
  logoUrl?: string;
  /** Custom logo embedded inside the offline desktop app itself (navbar, favicon, window icon) */
  appLogoUrl?: string;
  /** Custom logo converted to app-icon.ico for Windows Desktop/StartMenu shortcuts & window icon */
  windowsIconLogoUrl?: string;
  /** Custom logo displayed inside the dark native Windows Installer GUI header */
  installerUiLogoUrl?: string;
  /** Dedicated File Icon Logo (svga-file-icon.ico) displayed on .svga files in Windows Explorer (separate from site/app logo) */
  svgaFileIconLogoUrl?: string;
  subtitle?: string;
  /** Optional unique suffix so even two builds with the exact same name & version stay isolated */
  instanceTag?: string;
  installDir?: string;
  createDesktopShortcut?: boolean;
  launchAfterInstall?: boolean;
  /** Associate .svga & supported formats with the app icon and instant double-click open */
  associateFiles?: boolean;
  version?: string;
  onProgress?: (percent: number, messageAr: string, messageEn: string) => void;
}

export interface OfflineManifest {
  appName: string;
  version: string;
  generatedAt: string;
  files: string[];
}

function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapePsSingle(input: string): string {
  return String(input || '').replace(/'/g, "''");
}

function fnv1aHex(str: string): string {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function sanitizeWindowsAppName(name: string, fallback = 'MotionTools'): string {
  const cleaned = String(name || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
  return cleaned || fallback;
}

export function sanitizeWindowsVersion(version: string, fallback = WINDOWS_APP_VERSION): string {
  const cleaned = String(version || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 32);
  return cleaned || fallback;
}

export function sanitizeWindowsAsciiSlug(input: string, fallback = 'MotionTools'): string {
  const raw = String(input || '').trim();
  const ascii = raw
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '');
  if (ascii.length >= 2) return ascii.slice(0, 40);
  if (!raw) return fallback;
  return `App-${fnv1aHex(raw).slice(0, 6)}`;
}

export function formatWindowsExeName(appName: string): string {
  const safeName = sanitizeWindowsAppName(appName, 'MotionTools');
  const slug = sanitizeWindowsAsciiSlug(safeName, 'MotionTools');
  return `${slug}.exe`;
}

export function computeWindowsAppInstanceId(
  appName: string,
  version: string,
  instanceTag?: string
): string {
  const safeName = sanitizeWindowsAppName(appName);
  const safeVer = sanitizeWindowsVersion(version);
  const appSlug = sanitizeWindowsAsciiSlug(safeName, 'MotionTools');
  const verSlug = safeVer.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || '1-0-24';
  const hasNonAscii = /[^\x20-\x7e]/.test(safeName);
  const suffix = hasNonAscii ? `-${fnv1aHex(safeName).slice(0, 4)}` : '';
  const tagSlug = instanceTag ? sanitizeWindowsAsciiSlug(instanceTag, '') : '';
  return tagSlug ? `${appSlug}${suffix}-v${verSlug}-${tagSlug}` : `${appSlug}${suffix}-v${verSlug}`;
}

export function computePreferredLoopbackPort(instanceId: string): number {
  const hex = fnv1aHex(instanceId || 'MotionTools-v1-0-24');
  const num = parseInt(hex, 16);
  return 47821 + (num % 1178);
}

export function getDefaultWindowsInstallPath(
  appName: string,
  version: string,
  instanceTag?: string
): string {
  const safeFolder = sanitizeWindowsAppName(appName, 'MotionTools');
  const safeVer = sanitizeWindowsVersion(version, WINDOWS_APP_VERSION);
  const tagSlug = instanceTag ? sanitizeWindowsAsciiSlug(instanceTag, '') : '';
  const dirName = tagSlug ? `${safeFolder}-v${safeVer}-${tagSlug}` : `${safeFolder}-v${safeVer}`;
  return `C:\\Users\\%USERNAME%\\AppData\\Local\\Programs\\${dirName}`;
}

export function formatWindowsInstallerZipName(
  appName: string,
  version: string,
  instanceTag?: string
): string {
  const safeName = sanitizeWindowsAppName(appName, 'MotionTools');
  const safeVer = sanitizeWindowsVersion(version, WINDOWS_APP_VERSION);
  const appSlug = sanitizeWindowsAsciiSlug(safeName, 'MotionTools');
  const tagSlug = instanceTag ? sanitizeWindowsAsciiSlug(instanceTag, '') : '';
  if (appSlug === 'MotionTools' && safeVer === WINDOWS_APP_VERSION && !tagSlug) {
    return WINDOWS_INSTALLER_ZIP_NAME;
  }
  const verSlug = safeVer.replace(/[^A-Za-z0-9._-]+/g, '-');
  return tagSlug
    ? `${appSlug}-v${verSlug}-${tagSlug}-Windows-x64-Setup.zip`
    : `${appSlug}-v${verSlug}-Windows-x64-Setup.zip`;
}

export function formatWindowsSetupBatName(appName: string): string {
  const safeName = sanitizeWindowsAppName(appName, 'MotionTools');
  const appSlug = sanitizeWindowsAsciiSlug(safeName, 'MotionTools');
  if (appSlug === 'MotionTools') {
    return WINDOWS_SETUP_BAT_NAME;
  }
  return `Setup-${appSlug}.bat`;
}

/**
 * Encodes text as UTF-8 with BOM (0xEF 0xBB 0xBF) so Windows PowerShell 5.1
 * always parses Arabic & Unicode strings reliably regardless of system codepage.
 */
export function encodeUtf8WithBom(content: string): Uint8Array {
  const clean = content.startsWith('\uFEFF') ? content : `\uFEFF${content}`;
  return new TextEncoder().encode(clean);
}

/**
 * Strips external Google Fonts / CDN <link> and <script> references when bundling HTML
 * for the standalone offline Windows desktop app so it makes zero external browser requests.
 */
export function stripExternalLinksForDesktopHtml(rawHtml: string): string {
  let html = String(rawHtml || '');
  html = html.replace(/<link[^>]+href=["']https?:\/\/[^"']+["'][^>]*>\s*/gi, '');
  html = html.replace(
    /<script[^>]+src=["']https?:\/\/[^"']+["'][^>]*>\s*<\/script>\s*/gi,
    ''
  );
  return html;
}

/**
 * Converts a PNG byte buffer (256x256 recommended) into a valid Windows .ico file
 * using the PNG-in-ICO specification supported natively on Windows 7 / 10 / 11.
 */
export function createIcoFromPngBytes(pngBytes: Uint8Array): Uint8Array {
  const header = new Uint8Array(22 + pngBytes.length);
  const view = new DataView(header.buffer);
  view.setUint16(0, 0, true); // Reserved
  view.setUint16(2, 1, true); // Type: 1 = ICO
  view.setUint16(4, 1, true); // Image count: 1
  header[6] = 0; // Width: 0 => 256px
  header[7] = 0; // Height: 0 => 256px
  header[8] = 0; // Color palette
  header[9] = 0; // Reserved
  view.setUint16(10, 1, true); // Color planes
  view.setUint16(12, 32, true); // Bits per pixel
  view.setUint32(14, pngBytes.length, true); // Size of PNG payload
  view.setUint32(18, 22, true); // Offset to PNG payload
  header.set(pngBytes, 22);
  return header;
}

async function resolveLogoPngAndIco(
  primaryUrl?: string,
  fallbackUrl?: string
): Promise<{
  pngBytes: Uint8Array | null;
  icoBytes: Uint8Array | null;
}> {
  const candidates = [
    primaryUrl && primaryUrl.trim() ? primaryUrl.trim() : '',
    fallbackUrl && fallbackUrl.trim() ? fallbackUrl.trim() : '',
    './logo.png',
    './pwa-512x512.png',
    './pwa-192x192.png',
  ].filter(Boolean);

  for (const src of candidates) {
    try {
      const pngBytes = await renderImageSourceTo256Png(src);
      if (pngBytes && pngBytes.length > 0) {
        return {
          pngBytes,
          icoBytes: createIcoFromPngBytes(pngBytes),
        };
      }
    } catch {
      // Try next candidate
    }
  }
  return { pngBytes: null, icoBytes: null };
}

function renderImageSourceTo256Png(src: string): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = (val: Uint8Array | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => finish(null), 4000);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.clearRect(0, 0, size, size);
        const w = img.naturalWidth || img.width || size;
        const h = img.naturalHeight || img.height || size;
        const scale = Math.min(size / w, size / h);
        const dw = Math.round(w * scale);
        const dh = Math.round(h * scale);
        const dx = Math.round((size - dw) / 2);
        const dy = Math.round((size - dh) / 2);
        ctx.drawImage(img, dx, dy, dw, dh);
        canvas.toBlob((blob) => {
          if (!blob) {
            finish(null);
            return;
          }
          blob
            .arrayBuffer()
            .then((buf) => finish(new Uint8Array(buf)))
            .catch(() => finish(null));
        }, 'image/png');
      } catch {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = src;
  });
}

function generateEmbeddedDesktopVideoLinksRuntimeJs(): string {
  return String.raw`
const DESKTOP_VL_DEFAULT_GALLERY = {
  title: 'موقع ديزاين أحمد',
  subtitle: 'معرض أعمالي — فيديوهات ومونتاج',
  whatsapp: '',
  accent: '#22d3a7',
  categories: [{ id: 'all', name: 'الكل' }],
  videos: [],
};
const DESKTOP_VL_CATBOX_MAX_BYTES = 200 * 1024 * 1024;
const DESKTOP_VL_POMF_MAX_BYTES = 1024 * 1024 * 1024;
const DESKTOP_VL_MAX_BYTES = Number.MAX_SAFE_INTEGER;
const desktopVlTempDownloads = new Map();
const desktopVlUploadProgressMap = new Map();

function desktopVlSafeHttpUrl(raw) {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (!/^https?:\/\//i.test(s)) return false;
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function desktopVlNormalizeBaseUrl(raw) {
  if (typeof raw !== 'string') return undefined;
  const s = raw.trim();
  if (!desktopVlSafeHttpUrl(s)) return undefined;
  try {
    const u = new URL(s);
    const host = (u.hostname || '').toLowerCase();
    if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1') return undefined;
    return u.origin.replace(/\/+$/, '');
  } catch {
    return undefined;
  }
}

function desktopVlSanitizeFilename(raw, fallback) {
  const base = String(raw || '').replace(/\\/g, '/').split('/').pop() || '';
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_').replace(/^\.+/, '').trim().slice(0, 140);
  return cleaned || fallback || 'video.mp4';
}

const DESKTOP_VL_VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm', '.mkv', '.avi', '.m4v', '.3gp', '.flv']);
const DESKTOP_VL_ARCHIVE_EXTS = new Set(['.zip', '.rar', '.7z', '.tar', '.gz', '.tgz', '.bz2', '.xz']);
const DESKTOP_VL_IMAGE_EXTS = new Set(['.gif', '.webp', '.apng', '.png', '.jpg', '.jpeg']);
const DESKTOP_VL_GIFT_VECTOR_EXTS = new Set(['.pag', '.svga']);
const DESKTOP_VL_DIRECT_ASSET_EXTS = new Set([...DESKTOP_VL_IMAGE_EXTS, ...DESKTOP_VL_GIFT_VECTOR_EXTS]);
const DESKTOP_VL_MIME_MAP = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.m4v': 'video/mp4',
  '.3gp': 'video/3gpp',
  '.flv': 'video/x-flv',
  '.zip': 'application/zip',
  '.rar': 'application/vnd.rar',
  '.7z': 'application/x-7z-compressed',
  '.tar': 'application/x-tar',
  '.gz': 'application/gzip',
  '.tgz': 'application/gzip',
  '.bz2': 'application/x-bzip2',
  '.xz': 'application/x-xz',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.apng': 'image/apng',
  '.pag': 'application/octet-stream',
  '.svga': 'application/octet-stream',
};

function desktopVlExtractExt(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().split('?')[0].split('#')[0].toLowerCase();
  const idx = cleaned.lastIndexOf('.');
  return idx > 0 ? cleaned.slice(idx) : '';
}

function desktopVlIsArchive(raw) {
  const ext = desktopVlExtractExt(raw);
  return Boolean(ext) && DESKTOP_VL_ARCHIVE_EXTS.has(ext);
}

function desktopVlIsDirectAsset(raw) {
  const ext = desktopVlExtractExt(raw);
  return Boolean(ext) && DESKTOP_VL_DIRECT_ASSET_EXTS.has(ext);
}

function desktopVlMimeForName(filename, fallback) {
  const ext = desktopVlExtractExt(filename);
  return (ext && DESKTOP_VL_MIME_MAP[ext]) || fallback || 'application/octet-stream';
}

function desktopVlSafeExt(filename) {
  const base = desktopVlSanitizeFilename(filename, 'video.mp4');
  const idx = base.lastIndexOf('.');
  if (idx <= 0) return '.mp4';
  const ext = base.slice(idx).toLowerCase();
  return (DESKTOP_VL_VIDEO_EXTS.has(ext) || DESKTOP_VL_ARCHIVE_EXTS.has(ext) || DESKTOP_VL_DIRECT_ASSET_EXTS.has(ext)) ? ext : '.mp4';
}

function desktopVlDataDir() {
  try {
    const dir = app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  } catch {
    return path.join(__dirname, '..');
  }
}

function desktopVlPersistentCacheDir(subDir) {
  const base = path.join(desktopVlDataDir(), 'persistent_cache');
  const full = subDir ? path.join(base, subDir) : base;
  try { fs.mkdirSync(full, { recursive: true }); } catch {}
  return full;
}

function desktopVlTmpDir() {
  const dir = path.join(app.getPath('temp'), 'mt_video_links');
  try { fs.mkdirSync(dir, { recursive: true }); } catch {}
  return dir;
}

function desktopMeasureDirStats(dirPath) {
  let files = 0;
  let bytes = 0;
  try {
    if (!dirPath || !fs.existsSync(dirPath)) return { files: 0, bytes: 0 };
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(dirPath, ent.name);
      if (ent.isDirectory()) {
        const sub = desktopMeasureDirStats(full);
        files += sub.files;
        bytes += sub.bytes;
      } else if (ent.isFile()) {
        try {
          const st = fs.statSync(full);
          files += 1;
          bytes += st.size || 0;
        } catch {}
      }
    }
  } catch {}
  return { files, bytes };
}

function desktopClearDirContents(dirPath, filterFn) {
  let deletedFiles = 0;
  let freedBytes = 0;
  try {
    if (!dirPath || !fs.existsSync(dirPath)) return { deletedFiles: 0, freedBytes: 0 };
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(dirPath, ent.name);
      if (ent.isDirectory()) {
        const sub = desktopClearDirContents(full, filterFn);
        deletedFiles += sub.deletedFiles;
        freedBytes += sub.freedBytes;
        try {
          if (!filterFn && fs.readdirSync(full).length === 0) {
            fs.rmdirSync(full);
          }
        } catch {}
      } else if (ent.isFile()) {
        if (typeof filterFn === 'function' && !filterFn(ent.name, full)) continue;
        try {
          const st = fs.statSync(full);
          fs.unlinkSync(full);
          deletedFiles += 1;
          freedBytes += st.size || 0;
        } catch {}
      }
    }
  } catch {}
  return { deletedFiles, freedBytes };
}

function desktopVlSeedFile(targetPath, rootFull, seedNames) {
  if (fs.existsSync(targetPath)) return;
  for (const name of seedNames) {
    const candidates = [
      path.join(rootFull, name),
      path.join(__dirname, '..', name),
      path.join(path.dirname(process.execPath), name),
    ];
    for (const c of candidates) {
      try {
        if (c && fs.existsSync(c) && fs.statSync(c).isFile()) {
          fs.copyFileSync(c, targetPath);
          return;
        }
      } catch {}
    }
  }
}

function desktopVlNormalizeGallery(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const cats = [{ id: 'all', name: 'الكل' }];
  const seen = new Set(['all']);
  if (Array.isArray(src.categories)) {
    src.categories.forEach((c, idx) => {
      if (!c || typeof c !== 'object') return;
      const name = typeof c.name === 'string' ? c.name.trim().slice(0, 60) : '';
      if (!name) return;
      const rawId = typeof c.id === 'string' ? c.id.trim() : '';
      if (rawId === 'all') return;
      const id = /^[a-zA-Z0-9_-]{1,40}$/.test(rawId) ? rawId : ('cat_' + idx + '_' + Date.now().toString(36));
      if (!seen.has(id)) {
        seen.add(id);
        cats.push({ id, name });
      }
    });
  }
  const videos = [];
  if (Array.isArray(src.videos)) {
    src.videos.forEach((v, idx) => {
      if (!v || typeof v !== 'object' || !desktopVlSafeHttpUrl(v.link)) return;
      const vObj = {
        id: typeof v.id === 'string' && v.id.trim() ? v.id.trim().slice(0, 64) : ('v_' + Date.now().toString(36) + '_' + idx),
        name: typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 160) : 'فيديو',
        link: String(v.link).trim(),
        size: Number.isFinite(Number(v.size)) ? Math.max(0, Number(v.size)) : 0,
        category: typeof v.category === 'string' && seen.has(v.category) ? v.category : 'all',
        date: typeof v.date === 'string' && v.date.trim() ? v.date.trim() : new Date().toISOString(),
      };
      if (typeof v.thumb === 'string' && desktopVlSafeHttpUrl(v.thumb)) {
        vObj.thumb = String(v.thumb).trim();
      }
      videos.push(vObj);
    });
  }
  const accent = typeof src.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(src.accent.trim()) ? src.accent.trim().toLowerCase() : '#22d3a7';
  const rawPublicId = typeof src.publicId === 'string' ? src.publicId.trim().slice(0, 64) : '';
  const publicId = /^[a-zA-Z0-9_-]{4,64}$/.test(rawPublicId) ? rawPublicId : undefined;
  const publicUrl = typeof src.publicUrl === 'string' && desktopVlSafeHttpUrl(src.publicUrl) ? src.publicUrl.trim() : undefined;
  const publicSignature = typeof src.publicSignature === 'string' ? src.publicSignature.slice(0, 12000) : undefined;
  const publicUpdatedAt = typeof src.publicUpdatedAt === 'string' ? src.publicUpdatedAt.trim().slice(0, 64) : undefined;
  const publicExpiresAt = typeof src.publicExpiresAt === 'string' ? src.publicExpiresAt.trim().slice(0, 64) : undefined;
  const permanentBaseUrl = desktopVlNormalizeBaseUrl(src.permanentBaseUrl);
  const out = {
    title: typeof src.title === 'string' && src.title.trim() ? src.title.trim().slice(0, 120) : DESKTOP_VL_DEFAULT_GALLERY.title,
    subtitle: typeof src.subtitle === 'string' ? src.subtitle.trim().slice(0, 240) : DESKTOP_VL_DEFAULT_GALLERY.subtitle,
    whatsapp: typeof src.whatsapp === 'string' ? src.whatsapp.replace(/[^\d+]/g, '').slice(0, 20) : '',
    accent,
    categories: cats,
    videos,
  };
  if (publicId) out.publicId = publicId;
  if (publicUrl) out.publicUrl = publicUrl;
  if (publicSignature) out.publicSignature = publicSignature;
  if (publicUpdatedAt) out.publicUpdatedAt = publicUpdatedAt;
  if (publicExpiresAt) out.publicExpiresAt = publicExpiresAt;
  if (permanentBaseUrl) out.permanentBaseUrl = permanentBaseUrl;
  return out;
}

function desktopVlContentSignature(data) {
  const d = data && typeof data === 'object' ? data : {};
  const cats = (Array.isArray(d.categories) ? d.categories : []).map((c) => (c.id || '') + ':' + (c.name || '')).join(',');
  const vids = (Array.isArray(d.videos) ? d.videos : []).map((v) => (v.id || '') + '|' + (v.name || '') + '|' + (v.link || '') + '|' + (v.thumb || '') + '|' + (v.category || '')).join(';');
  return 'v4\n' + (d.title || '') + '\n' + (d.subtitle || '') + '\n' + (d.whatsapp || '') + '\n' + (d.accent || '') + '\n' + cats + '\n' + vids;
}

function desktopVlReadGallery(rootFull) {
  const file = path.join(desktopVlDataDir(), 'video-links-gallery.json');
  desktopVlSeedFile(file, rootFull, ['video-links-gallery.json', 'gallery.json']);
  try {
    return desktopVlNormalizeGallery(JSON.parse(fs.readFileSync(file, 'utf-8')));
  } catch {
    return desktopVlNormalizeGallery(DESKTOP_VL_DEFAULT_GALLERY);
  }
}

function desktopVlWriteGallery(data) {
  const file = path.join(desktopVlDataDir(), 'video-links-gallery.json');
  const norm = desktopVlNormalizeGallery(data);
  fs.writeFileSync(file, JSON.stringify(norm, null, 2), 'utf-8');
  return norm;
}

function desktopVlReadHistory(rootFull) {
  const file = path.join(desktopVlDataDir(), 'video-links-history.json');
  desktopVlSeedFile(file, rootFull, ['video-links-history.json', 'history.json']);
  try {
    const arr = JSON.parse(fs.readFileSync(file, 'utf-8'));
    if (!Array.isArray(arr)) return [];
    return arr.filter((x) => x && typeof x === 'object' && desktopVlSafeHttpUrl(x.link)).slice(0, 500);
  } catch {
    return [];
  }
}

function desktopVlWriteHistory(list) {
  const file = path.join(desktopVlDataDir(), 'video-links-history.json');
  fs.writeFileSync(file, JSON.stringify((Array.isArray(list) ? list : []).slice(0, 500), null, 2), 'utf-8');
}

function desktopVlEscapeHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function desktopVlRenderGalleryHtml(rawGallery) {
  const data = desktopVlNormalizeGallery(rawGallery);
  const safeTitle = desktopVlEscapeHtml(data.title);
  const safeSub = desktopVlEscapeHtml(data.subtitle);
  const waDigits = String(data.whatsapp || '').replace(/[^\d]/g, '').replace(/^00/, '');
  const waHref = /^\d{6,18}$/.test(waDigits) ? ('https://wa.me/' + waDigits) : '';
  const totalBytes = (Array.isArray(data.videos) ? data.videos : []).reduce((acc, v) => acc + (Number(v.size) || 0), 0);
  const totalSizeLabel = totalBytes >= 1073741824
    ? ((totalBytes / 1073741824).toFixed(2) + ' GB')
    : totalBytes >= 1048576
      ? ((totalBytes / 1048576).toFixed(0) + ' MB')
      : totalBytes > 0
        ? ((totalBytes / 1024).toFixed(0) + ' KB')
        : '—';
  const bs = String.fromCharCode(92);
  const payload = JSON.stringify(data)
    .replace(/</g, bs + 'u003c')
    .replace(/>/g, bs + 'u003e')
    .replace(/&/g, bs + 'u0026')
    .replace(/\u2028/g, bs + 'u2028')
    .replace(/\u2029/g, bs + 'u2029');
  const css =
    ':root{--accent:' + data.accent + ';--bg:#070a0f;--bg2:#0b1018;--sf:#0e141f;--sf2:#141c2b;--bd:rgba(255,255,255,.08);--tx:#f3f6fb;--mu:#909bb0}' +
    '*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;min-height:100vh;background:radial-gradient(ellipse 80% 50% at 20% 0%,color-mix(in srgb,var(--accent) 13%,transparent),transparent 65%),radial-gradient(circle at 85% 15%,rgba(14,165,233,.07),transparent 45%),var(--bg);color:var(--tx);font-family:"Tajawal","Cairo","Segoe UI",Tahoma,system-ui,sans-serif;line-height:1.5;-webkit-font-smoothing:antialiased;overflow-x:hidden}' +
    'a{color:inherit}button{font-family:inherit}.num{font-variant-numeric:tabular-nums}' +
    '.topbar{position:sticky;top:0;z-index:80;background:rgba(7,10,15,.86);backdrop-filter:blur(14px);border-bottom:1px solid var(--bd)}' +
    '.topbar-in{max-width:1440px;margin:0 auto;padding:11px 20px;display:flex;align-items:center;justify-content:space-between;gap:24px}' +
    '.brand{display:flex;align-items:center;gap:10px;text-decoration:none;white-space:nowrap;flex-shrink:0}' +
    '.brand-mark{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:color-mix(in srgb,var(--accent) 16%,#0e141f);border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);color:var(--accent);flex-shrink:0}' +
    '.brand-title{font-weight:800;font-size:16px;white-space:nowrap}' +
    '.topnav{display:flex;align-items:center;gap:22px}.topnav a{text-decoration:none;font-size:13.5px;font-weight:700;color:var(--mu);padding:4px 0;border-bottom:2px solid transparent;white-space:nowrap}.topnav a:hover{color:var(--tx);border-bottom-color:var(--accent)}' +
    '.top-cta-wrap{display:flex;align-items:center;gap:10px;flex-shrink:0}.top-btn{display:inline-flex;align-items:center;gap:7px;padding:8px 15px;border-radius:10px;border:1px solid var(--bd);background:var(--sf);color:var(--tx);font-size:13px;font-weight:700;cursor:pointer;text-decoration:none;white-space:nowrap}.top-btn:hover{border-color:var(--accent)}.top-btn.primary{background:var(--accent);border-color:var(--accent);color:#041510;font-weight:800}' +
    '.shell{max-width:1440px;margin:0 auto;display:grid;grid-template-columns:256px minmax(0,1fr);gap:24px;padding:22px 20px 84px;align-items:start}' +
    '.sidebar{position:sticky;top:74px;background:var(--sf);border:1px solid var(--bd);border-radius:18px;padding:16px;display:flex;flex-direction:column;gap:12px}' +
    '.side-head{display:flex;align-items:center;justify-content:space-between;padding-bottom:10px;border-bottom:1px solid var(--bd);font-size:13.5px;font-weight:800}.side-total{color:var(--accent);font-size:12.5px}' +
    '.cat-list{display:flex;flex-direction:column;gap:4px;max-height:calc(100vh - 190px);overflow-y:auto}' +
    '.cat-item{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--mu);font-size:13px;font-weight:700;cursor:pointer;text-align:start}.cat-item:hover{background:var(--sf2);color:var(--tx)}.cat-item.active{background:color-mix(in srgb,var(--accent) 14%,var(--sf2));border-color:color-mix(in srgb,var(--accent) 45%,transparent);color:var(--tx)}.cat-cnt{font-size:11.5px;color:var(--mu)}.cat-item.active .cat-cnt{color:var(--accent)}' +
    '.main{min-width:0;display:flex;flex-direction:column;gap:28px}' +
    '.hero-card{background:linear-gradient(155deg,rgba(16,24,38,.92) 0%,rgba(10,14,22,.96) 100%);border:1px solid var(--bd);border-radius:22px;padding:28px;display:flex;flex-direction:column;gap:24px}' +
    '.hero-split{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(250px,310px);gap:28px;align-items:stretch}' +
    '.hero-copy{display:flex;flex-direction:column;justify-content:center;gap:16px}.hero-kicker{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:var(--accent)}.hero-kicker .sep{opacity:.45;color:var(--mu)}' +
    '.hero-title{margin:0;font-size:clamp(1.85rem,3.3vw,3rem);font-weight:800;line-height:1.18;max-width:18ch}.hero-sub{margin:0;color:var(--mu);font-size:15px;line-height:1.7;max-width:56ch}' +
    '.hero-actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:4px}.cta-primary{display:inline-flex;align-items:center;gap:8px;padding:11px 22px;border-radius:12px;background:var(--accent);color:#041510;font-size:14px;font-weight:800;border:0;cursor:pointer;text-decoration:none;white-space:nowrap}.cta-ghost{display:inline-flex;align-items:center;gap:8px;padding:11px 18px;border-radius:12px;background:var(--sf2);border:1px solid var(--bd);color:var(--tx);font-size:14px;font-weight:700;cursor:pointer;text-decoration:none;white-space:nowrap}' +
    '.kpi-strip{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;padding-top:20px;border-top:1px solid var(--bd)}.kpi-cell{display:flex;flex-direction:column;gap:2px}.kpi-val{font-size:clamp(1.35rem,2vw,1.85rem);font-weight:800;color:var(--accent)}.kpi-lbl{font-size:12.5px;color:var(--mu);font-weight:600}' +
    '.hero-phone-wrap{display:flex;flex-direction:column;align-items:center;justify-content:center}.phone-frame{width:100%;max-width:270px;aspect-ratio:9/16.8;border-radius:36px;padding:9px;background:linear-gradient(155deg,#2d3648 0%,#121722 50%,#242c3c 100%);box-shadow:0 24px 55px rgba(0,0,0,.7),inset 0 0 0 1px rgba(255,255,255,.12);display:flex;flex-direction:column}' +
    '.phone-screen{position:relative;flex:1;border-radius:28px;overflow:hidden;background:radial-gradient(circle at 50% 25%,color-mix(in srgb,var(--accent) 18%,#101625),#05070c 72%);display:flex;flex-direction:column}' +
    '.phone-notch{position:relative;z-index:5;display:flex;align-items:center;justify-content:space-between;padding:8px 14px 4px;font-size:10.5px;font-weight:700;color:rgba(255,255,255,.8);direction:ltr;pointer-events:none}' +
    '.phone-island{width:76px;height:18px;border-radius:999px;background:#04060a;border:1px solid rgba(255,255,255,.08);margin:0 auto;display:flex;align-items:center;justify-content:flex-end;padding:0 7px}.phone-island i{width:6px;height:6px;border-radius:50%;background:var(--accent);display:block;opacity:.8}' +
    '.phone-stage{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden}.phone-stage video{width:100%;height:100%;object-fit:contain;display:block;background:#000}' +
    '.phone-foot{position:relative;z-index:5;padding:10px 12px 12px;background:linear-gradient(180deg,transparent,rgba(5,7,12,.92) 38%);display:flex;align-items:center;justify-content:space-between;gap:8px}.phone-name{font-size:11.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#f8fafc}.phone-nav{display:flex;gap:5px;flex-shrink:0}' +
    '.icon-circle{width:28px;height:28px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(15,20,32,.85);color:#fff;display:grid;place-items:center;cursor:pointer;font-size:12px}.icon-circle:hover{border-color:var(--accent);background:var(--accent);color:#041510}' +
    '.sec-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}.sec-title{margin:0;font-size:19px;font-weight:800;display:flex;align-items:center;gap:10px}.sec-sub{color:var(--mu);font-size:13px;margin:2px 0 0}' +
    '.carousel-track{display:flex;gap:14px;overflow-x:auto;scroll-behavior:smooth;padding-bottom:8px;scrollbar-width:thin}.feat-card{flex:0 0 218px;background:var(--sf);border:1px solid var(--bd);border-radius:16px;overflow:hidden;display:flex;flex-direction:column}' +
    '.toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;background:var(--sf);border:1px solid var(--bd);border-radius:16px;margin-bottom:16px}.tool-group{display:flex;flex-wrap:wrap;align-items:center;gap:8px;flex:1;min-width:220px}.search-input,.sel-input{padding:9px 13px;border-radius:10px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx);font-family:inherit;font-size:13px;outline:none}.search-input{flex:1;min-width:190px}' +
    '.mob-cats{display:none;gap:8px;overflow-x:auto;padding-bottom:6px;margin-bottom:12px}.mob-cat-btn{padding:8px 14px;border-radius:10px;border:1px solid var(--bd);background:var(--sf);color:var(--mu);font-size:12.5px;font-weight:700;white-space:nowrap;cursor:pointer}.mob-cat-btn.active{border-color:var(--accent);color:var(--tx)}' +
    '.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(232px,1fr));gap:15px}.grid.compact{grid-template-columns:repeat(auto-fill,minmax(188px,1fr));gap:12px}' +
    '.card{background:var(--sf);border:1px solid var(--bd);border-radius:16px;overflow:hidden;display:flex;flex-direction:column}.card:hover,.feat-card:hover{border-color:var(--accent)}' +
    '.video-wrap{position:relative;background:radial-gradient(circle at 50% 35%,#141d2e 0%,#05070c 100%);aspect-ratio:4/4.6;display:flex;align-items:center;justify-content:center;overflow:hidden}.video-wrap video.active-vid{width:100%;height:100%;object-fit:contain;display:block;background:#000;position:relative;z-index:4}' +
    '.card-thumb{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;transition:opacity .25s ease,transform .3s cubic-bezier(.16,1,.3,1);pointer-events:none;background:#060910}.card:hover .card-thumb,.feat-card:hover .card-thumb{transform:scale(1.04)}' +
    '.thumb-scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,7,12,.48) 0%,transparent 28%,transparent 65%,rgba(5,7,12,.78) 100%);pointer-events:none;z-index:2}' +
    '.play-trigger{position:relative;z-index:3;width:100%;height:100%;border:0;padding:12px;background:transparent;color:var(--tx);display:flex;align-items:flex-end;justify-content:flex-start;cursor:pointer}.play-circle{width:38px;height:38px;border-radius:999px;display:grid;place-items:center;background:rgba(7,10,15,.72);backdrop-filter:blur(8px);border:1.5px solid var(--accent);color:#fff;font-size:13px;box-shadow:0 6px 18px rgba(0,0,0,.5)}.play-label{margin-inline-start:8px;margin-bottom:7px;font-size:11px;font-weight:700;color:#e2e8f0;background:rgba(7,10,15,.68);padding:3px 9px;border-radius:8px;border:1px solid rgba(255,255,255,.1)}' +
    '.idx-mark{position:absolute;top:9px;inset-inline-start:10px;z-index:3;font-size:11px;font-weight:700;color:rgba(248,250,252,.9);text-shadow:0 1px 4px rgba(0,0,0,.85);pointer-events:none}.fmt-mark{position:absolute;top:9px;inset-inline-end:10px;z-index:3;font-size:10.5px;font-weight:800;color:var(--accent);text-shadow:0 1px 4px rgba(0,0,0,.85);pointer-events:none}' +
    '.status-overlay{position:absolute;inset:0;z-index:5;background:rgba(5,7,12,.86);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:14px;text-align:center;font-size:12px;font-weight:700;color:#e5e7eb}.status-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}' +
    '.mini-btn{padding:6px 12px;border-radius:8px;border:1px solid var(--bd);background:var(--sf2);color:var(--tx);text-decoration:none;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}' +
    '.card-body{padding:12px 13px;display:flex;flex-direction:column;gap:8px;flex:1}.card-title{font-size:13.5px;font-weight:700;line-height:1.38;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.card-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:11.5px;color:var(--mu)}.card-meta .sep{opacity:.45}' +
    '.card-btns{display:flex;gap:6px;margin-top:auto;padding-top:4px}.btn-sm{flex:1;text-align:center;padding:7px 9px;border-radius:9px;border:1px solid var(--bd);background:var(--sf2);color:var(--tx);text-decoration:none;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}.btn-sm.accent{background:color-mix(in srgb,var(--accent) 16%,var(--sf2));border-color:color-mix(in srgb,var(--accent) 45%,transparent);color:var(--accent)}.btn-sm.picked{background:var(--accent);border-color:var(--accent);color:#041510;font-weight:800}' +
    '.load-more-wrap{display:flex;justify-content:center;margin-top:18px}.empty{padding:52px 20px;text-align:center;color:var(--mu);background:var(--sf);border:1px dashed var(--bd);border-radius:16px}' +
    '.floating-dock{position:fixed;bottom:18px;inset-inline-end:18px;z-index:75;display:flex;flex-direction:column;gap:8px;align-items:flex-end}.fab-btn{display:inline-flex;align-items:center;gap:8px;padding:10px 16px;border-radius:12px;border:1px solid var(--bd);background:rgba(14,20,31,.94);color:var(--tx);font-size:13px;font-weight:800;text-decoration:none;cursor:pointer;box-shadow:0 10px 28px rgba(0,0,0,.55)}.fab-btn.wa{background:#16a34a;border-color:#22c55e;color:#fff}' +
    '.theater-backdrop,.drawer-backdrop{position:fixed;inset:0;z-index:999;background:rgba(3,6,11,.88);backdrop-filter:blur(10px);display:none;align-items:center;justify-content:center;padding:16px}.theater-backdrop.open,.drawer-backdrop.open{display:flex}' +
    '.theater-box{width:100%;max-width:960px;background:var(--sf);border:1px solid var(--bd);border-radius:22px;overflow:hidden;box-shadow:0 28px 80px rgba(0,0,0,.78);display:grid;grid-template-columns:minmax(260px,340px) minmax(0,1fr);max-height:92vh}' +
    '.theater-phone-col{background:radial-gradient(circle at 50% 35%,color-mix(in srgb,var(--accent) 14%,#0c121e),#05070c 80%);padding:22px;display:flex;align-items:center;justify-content:center;border-inline-end:1px solid var(--bd)}' +
    '.theater-phone{width:100%;max-width:280px;aspect-ratio:9/16.8;border-radius:36px;padding:9px;background:linear-gradient(155deg,#2f384c 0%,#131824 52%,#262f40 100%);display:flex;flex-direction:column}.theater-screen{position:relative;flex:1;border-radius:28px;overflow:hidden;background:#05070c;display:flex;flex-direction:column}' +
    '.theater-screen.bg-royal{background:radial-gradient(circle at 50% 25%,#4c1d95 0%,#1a1438 60%,#080912 100%)}.theater-screen.bg-light{background:#e5e7eb}.theater-screen.bg-grid{background:repeating-conic-gradient(#232836 0 25%,#121620 0 50%) 0 0/20px 20px}' +
    '.theater-stage{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center}.theater-stage video{width:100%;height:100%;object-fit:contain;display:block}' +
    '.theater-info-col{padding:22px 24px;display:flex;flex-direction:column;gap:16px;overflow-y:auto}.theater-top{display:flex;align-items:center;justify-content:space-between;gap:10px}.theater-pager{display:flex;align-items:center;gap:8px}.theater-title{margin:0;font-size:20px;font-weight:800;line-height:1.35;word-break:break-word}' +
    '.meta-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:14px;border-radius:14px;background:var(--bg2);border:1px solid var(--bd)}.meta-cell small{display:block;font-size:11.5px;color:var(--mu)}.meta-cell b{font-size:13.5px;font-weight:700}' +
    '.ctrl-strip{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.bg-dot{width:24px;height:24px;border-radius:999px;border:2px solid var(--bd);cursor:pointer;padding:0}.bg-dot.active{border-color:var(--accent);transform:scale(1.1)}' +
    '.drawer-box{width:100%;max-width:560px;max-height:85vh;background:var(--sf);border:1px solid var(--bd);border-radius:20px;display:flex;flex-direction:column;overflow:hidden}.drawer-head{display:flex;align-items:center;justify-content:space-between;padding:15px 18px;border-bottom:1px solid var(--bd)}.drawer-body{padding:14px 18px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;flex:1}.drawer-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;background:var(--bg2);border:1px solid var(--bd)}.drawer-foot{padding:14px 18px;border-top:1px solid var(--bd);display:flex;flex-wrap:wrap;gap:8px}' +
    '@media (max-width:1024px){.shell{grid-template-columns:1fr;padding:16px 14px 90px}.sidebar{display:none}.mob-cats{display:flex}.hero-split{grid-template-columns:1fr}.topnav{display:none}}' +
    '@media (max-width:740px){.theater-box{grid-template-columns:1fr;max-height:94vh}.theater-phone-col{padding:14px;border-inline-end:0;border-bottom:1px solid var(--bd)}.theater-phone{max-width:210px}}';

  const body =
    '<header class="topbar"><div class="topbar-in">' +
      '<a class="brand" href="#top"><span class="brand-mark"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="6 4 20 12 6 20 6 4"/></svg></span><span class="brand-title">' + safeTitle + '</span></a>' +
      '<nav class="topnav"><a href="#featuredSection">المختارات المميزة</a><a href="#gallerySection">المعرض</a><a href="#heroPhoneWrap">عرض الهاتف</a></nav>' +
      '<div class="top-cta-wrap"><button type="button" class="top-btn" id="openBoxBtn">صندوق المختارات (<span class="num" id="boxCountTop">0</span>)</button>' +
      (waHref ? ('<a class="top-btn primary" href="' + desktopVlEscapeHtml(waHref) + '" target="_blank" rel="noopener noreferrer">تواصل واتساب</a>') : '<button type="button" class="top-btn primary" id="copyPageBtn">مشاركة المعرض</button>') +
      '</div></div></header>' +
    '<div class="shell" id="top">' +
      '<aside class="sidebar"><div class="side-head"><span>التصنيفات</span><span class="side-total num" id="sideTotal">' + data.videos.length + '</span></div><div class="cat-list" id="catsSidebar"></div></aside>' +
      '<main class="main">' +
        '<section class="hero-card"><div class="hero-split"><div class="hero-copy">' +
          '<div class="hero-kicker"><span>معرض الأعمال المباشر</span><span class="sep">·</span><span>معاينة فورية بجودة عالية</span></div>' +
          '<h1 class="hero-title">' + safeTitle + '</h1>' +
          '<p class="hero-sub">' + safeSub + '</p>' +
          '<div class="hero-actions"><a class="cta-primary" href="#gallerySection">استكشف الأعمال</a><a class="cta-ghost" href="#featuredSection">المختارات المميزة</a>' +
          (waHref ? ('<a class="cta-ghost" href="' + desktopVlEscapeHtml(waHref) + '" target="_blank" rel="noopener noreferrer">طلب تصميم خاص</a>') : '') +
          '</div></div>' +
          '<div class="hero-phone-wrap" id="heroPhoneWrap"><div class="phone-frame"><div class="phone-screen"><div class="phone-notch"><span>9:41</span><div class="phone-island"><i></i></div><span>5G</span></div><div class="phone-stage" id="heroPhoneStage"></div><div class="phone-foot"><span class="phone-name" id="heroPhoneTitle">معاينة العرض</span><div class="phone-nav"><button type="button" class="icon-circle" id="heroPrevBtn">‹</button><button type="button" class="icon-circle" id="heroNextBtn">›</button></div></div></div></div></div>' +
        '</div>' +
        '<div class="kpi-strip"><div class="kpi-cell"><span class="kpi-val num">' + data.videos.length + '</span><span class="kpi-lbl">عمل متاح للعرض</span></div><div class="kpi-cell"><span class="kpi-val num">' + data.categories.length + '</span><span class="kpi-lbl">تصنيفات منظمة</span></div><div class="kpi-cell"><span class="kpi-val num">' + totalSizeLabel + '</span><span class="kpi-lbl">إجمالي حجم المكتبة</span></div></div>' +
        '</section>' +
        '<section id="featuredSection"><div class="sec-head"><div><h2 class="sec-title">المختارات المميزة</h2><p class="sec-sub">أحدث الأعمال المضافة جاهزة للمعاينة الفورية</p></div><div class="phone-nav"><button type="button" class="icon-circle" id="featPrev">‹</button><button type="button" class="icon-circle" id="featNext">›</button></div></div><div class="carousel-track" id="featuredTrack"></div></section>' +
        '<section id="gallerySection"><div class="sec-head"><div><h2 class="sec-title">المعرض <span class="num" style="color:var(--accent);font-size:15px" id="countBox">' + data.videos.length + '</span></h2><p class="sec-sub">اضغط على أي عمل للتشغيل أو للمعاينة داخل شاشة الهاتف</p></div></div>' +
          '<div class="mob-cats" id="catsMobile"></div>' +
          '<div class="toolbar"><div class="tool-group"><input class="search-input" id="searchInput" type="search" placeholder="ابحث عن عمل بالاسم..."/><select class="sel-input" id="sortSelect"><option value="newest">الأحدث أولاً</option><option value="oldest">الأقدم أولاً</option><option value="largest">الأكبر حجماً</option><option value="name">حسب الاسم</option></select></div><div class="phone-nav"><button type="button" class="mini-btn" id="densityBtn">عرض مكثف</button></div></div>' +
          '<div class="grid" id="videosGrid"></div>' +
          '<div class="load-more-wrap" id="loadMoreWrap" style="display:none"><button type="button" class="cta-ghost" id="loadMoreBtn">عرض المزيد</button></div>' +
        '</section>' +
      '</main>' +
    '</div>' +
    '<div class="floating-dock"><button type="button" class="fab-btn" id="fabBoxBtn">صندوق المختارات (<span class="num" id="boxCountFab">0</span>)</button>' +
    (waHref ? ('<a class="fab-btn wa" href="' + desktopVlEscapeHtml(waHref) + '" target="_blank" rel="noopener noreferrer">تواصل واتساب</a>') : '') +
    '</div>' +
    '<div class="theater-backdrop" id="theaterModal"><div class="theater-box" id="theaterBox">' +
      '<div class="theater-phone-col"><div class="theater-phone"><div class="theater-screen" id="theaterScreen"><div class="phone-notch"><span>9:41</span><div class="phone-island"><i></i></div><span>HD</span></div><div class="theater-stage" id="theaterStage"></div></div></div></div>' +
      '<div class="theater-info-col"><div class="theater-top"><div class="theater-pager"><button type="button" class="icon-circle" id="modalPrevBtn">‹</button><span class="num" id="modalIndexLbl" style="font-size:13px;font-weight:700;color:var(--mu)">1 / 1</span><button type="button" class="icon-circle" id="modalNextBtn">›</button></div><button type="button" class="mini-btn" id="theaterClose">إغلاق ✕</button></div>' +
      '<h3 class="theater-title" id="theaterTitle">معاينة العمل</h3>' +
      '<div class="meta-grid"><div class="meta-cell"><small>التصنيف</small><b id="modalCat">—</b></div><div class="meta-cell"><small>الحجم</small><b class="num" id="modalSize">—</b></div><div class="meta-cell"><small>التاريخ</small><b class="num" id="modalDate">—</b></div><div class="meta-cell"><small>الصيغة</small><b id="modalFmt">MP4</b></div></div>' +
      '<div class="ctrl-strip"><button type="button" class="mini-btn" id="modalPlayPause">تشغيل / إيقاف</button><button type="button" class="mini-btn" id="modalMute">كتم / صوت</button><button type="button" class="mini-btn" id="modalReplay">إعادة</button><span style="flex:1"></span><button type="button" class="bg-dot active" data-bg="" style="background:#05070c"></button><button type="button" class="bg-dot" data-bg="bg-royal" style="background:#4c1d95"></button><button type="button" class="bg-dot" data-bg="bg-light" style="background:#e5e7eb"></button><button type="button" class="bg-dot" data-bg="bg-grid" style="background:repeating-conic-gradient(#444 0 25%,#222 0 50%) 0 0/10px 10px"></button></div>' +
      '<div class="hero-actions" style="margin-top:auto"><button type="button" class="cta-primary" id="modalPickBtn" style="flex:1;justify-content:center">إضافة للصندوق</button><a class="cta-ghost" id="theaterOpen" href="#" target="_blank" rel="noopener noreferrer">فتح / تحميل</a><button type="button" class="cta-ghost" id="modalCopyBtn">نسخ الرابط</button></div>' +
      '</div></div></div>' +
    '<div class="drawer-backdrop" id="boxModal"><div class="drawer-box" id="boxDialog"><div class="drawer-head"><strong style="font-size:16px">صندوق المختارات (<span class="num" id="boxCountModal">0</span>)</strong><button type="button" class="mini-btn" id="boxCloseBtn">إغلاق ✕</button></div><div class="drawer-body" id="boxList"></div><div class="drawer-foot"><button type="button" class="cta-ghost" id="boxCopyAll" style="flex:1;justify-content:center">نسخ جميع الروابط</button><button type="button" class="cta-primary" id="boxSendWa" style="flex:1;justify-content:center">إرسال المختارات واتساب</button></div></div></div>';

  const script =
    '(function(){' +
    'var d=window.__GALLERY_DATA__||{categories:[{id:"all",name:"الكل"}],videos:[]};' +
    'var wa=window.__WA_HREF__||"";' +
    'var allV=Array.isArray(d.videos)?d.videos:[];' +
    'var cats=Array.isArray(d.categories)&&d.categories.length?d.categories:[{id:"all",name:"الكل"}];' +
    'var cm={};cats.forEach(function(c){cm[c.id]=c.name||c.id;});' +
    'var ac="all",q="",sm="newest",cp=false,as=null,hi=0,mi=0,fl=[],rcnt=0,PS=16,mlc=0;' +
    'var bk="mt_gallery_box_"+String(d.publicId||"default"),pm={};' +
    'try{var sv=JSON.parse(localStorage.getItem(bk)||"{}");if(sv&&typeof sv==="object")pm=sv;}catch(e){}' +
    'var urlRe=new RegExp("^https?://","i"),archRe=new RegExp("[.](zip|rar|7z|tar|gz|tgz|bz2|xz)(?:[?#].*)?$","i"),extRe=new RegExp("[.]([a-z0-9]{2,5})(?:[?#].*)?$","i");' +
    'var cs=document.getElementById("catsSidebar"),cmob=document.getElementById("catsMobile"),gr=document.getElementById("videosGrid"),fsec=document.getElementById("featuredSection"),ftrk=document.getElementById("featuredTrack"),si=document.getElementById("searchInput"),ss=document.getElementById("sortSelect"),db=document.getElementById("densityBtn"),ct=document.getElementById("countBox"),lmw=document.getElementById("loadMoreWrap"),lmb=document.getElementById("loadMoreBtn");' +
    'var hps=document.getElementById("heroPhoneStage"),hpt=document.getElementById("heroPhoneTitle"),hpb=document.getElementById("heroPrevBtn"),hnb=document.getElementById("heroNextBtn");' +
    'var tm=document.getElementById("theaterModal"),tb=document.getElementById("theaterBox"),tsc=document.getElementById("theaterScreen"),ts=document.getElementById("theaterStage"),tt=document.getElementById("theaterTitle"),to=document.getElementById("theaterOpen"),tc=document.getElementById("theaterClose"),mpb=document.getElementById("modalPrevBtn"),mnb=document.getElementById("modalNextBtn"),mil=document.getElementById("modalIndexLbl"),mc=document.getElementById("modalCat"),ms=document.getElementById("modalSize"),md=document.getElementById("modalDate"),mf=document.getElementById("modalFmt"),mpp=document.getElementById("modalPlayPause"),mm=document.getElementById("modalMute"),mr=document.getElementById("modalReplay"),mpk=document.getElementById("modalPickBtn"),mcp=document.getElementById("modalCopyBtn");' +
    'var bm=document.getElementById("boxModal"),bdlg=document.getElementById("boxDialog"),bls=document.getElementById("boxList"),bct=document.getElementById("boxCountTop"),bcf=document.getElementById("boxCountFab"),bcm=document.getElementById("boxCountModal"),cpb=document.getElementById("copyPageBtn");' +
    'function fb(b){if(!b||b<=0)return"—";if(b<1024)return b+" B";if(b<1048576)return(b/1024).toFixed(1)+" KB";return(b/1048576).toFixed(2)+" MB";}' +
    'function exl(v){var m=extRe.exec(String(v.name||"")||String(v.link||""));return m?m[1].toUpperCase():"MP4";}' +
    'function esc(s){return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}' +
    'function saveB(){try{localStorage.setItem(bk,JSON.stringify(pm));}catch(e){}var n=Object.keys(pm).length;bct.textContent=n;bcf.textContent=n;bcm.textContent=n;}' +
    'function syncP(){var bs=document.querySelectorAll("[data-pick-id]");for(var i=0;i<bs.length;i++){var id=bs[i].getAttribute("data-pick-id"),p=Boolean(pm[id]);bs[i].textContent=p?"✓ بالصندوق":"+ للصندوق";bs[i].classList.toggle("picked",p);}var c=fl[mi];if(c&&mpk){mpk.textContent=pm[c.id]?"✓ تمت الإضافة للصندوق":"إضافة للصندوق";}}' +
    'function togP(v){if(!v||!v.id)return;if(pm[v.id])delete pm[v.id];else pm[v.id]={id:v.id,name:v.name||"عمل",link:v.link};saveB();syncP();}' +
    'function stopActive(kw){if(as&&as.wrap!==kw){try{if(as.video){as.video.pause();as.video.removeAttribute("src");as.video.load();}if(as.reset)as.reset();}catch(e){}as=null;}if(mlc>0){mlc=0;pumpTh();}}' +
    'function mkVid(link,onSt,ap){var vd=document.createElement("video");vd.controls=true;vd.playsInline=true;vd.loop=true;vd.preload="auto";vd.autoplay=Boolean(ap);vd.setAttribute("referrerpolicy","no-referrer");var triedStream=false;vd.addEventListener("waiting",function(){onSt("loading");});vd.addEventListener("canplay",function(){onSt("ready");});vd.addEventListener("playing",function(){onSt("ready");});vd.addEventListener("error",function(){if(!triedStream&&location.protocol==="app:"){triedStream=true;vd.src="/api/video-links/desktop-stream?url="+encodeURIComponent(link);vd.load();var p2=vd.play();if(p2&&p2.catch)p2.catch(function(){});return;}onSt("error");});vd.src=link;if(ap){var p=vd.play();if(p&&p.catch)p.catch(function(){});}return vd;}' +
    'var thC={},THK="mt_th_cache_v1",thQ=[],thAct=0,thMax=2,thPool=[],thMaxPool=8,thMeta="meta"+"data";' +
    'try{var cr=JSON.parse(localStorage.getItem(THK)||"{}");if(cr&&typeof cr==="object")thC=cr;}catch(e){}' +
    'function saveThC(id,du){thC[id]=du;try{var ks=Object.keys(thC);if(ks.length>36)delete thC[ks[0]];localStorage.setItem(THK,JSON.stringify(thC));}catch(e){}}' +
    'function relTh(e){if(!e)return;try{if(e.vid){e.vid.pause();e.vid.removeAttribute("src");e.vid.load();if(e.vid.parentNode)e.vid.parentNode.removeChild(e.vid);}}catch(ex){}if(e.wrap)e.wrap.removeAttribute("data-th-mounted");}' +
    'function regTh(w,pv){thPool.push({wrap:w,vid:pv});while(thPool.length>thMaxPool){var old=thPool.shift();if(old&&old.wrap!==w&&!old.wrap.contains(document.activeElement))relTh(old);}}' +
    'function pumpTh(){if(mlc>0)return;while(thAct<thMax&&thQ.length&&mlc===0){var j=thQ.shift();if(!j||!j.wrap.isConnected||j.wrap.getAttribute("data-th-mounted")==="1")continue;hydTh(j.wrap,j.video);}}' +
    'function hydTh(w,v){thAct++;w.setAttribute("data-th-mounted","1");var dn=false;function fin(){if(dn)return;dn=true;thAct=Math.max(0,thAct-1);pumpTh();}if(location.protocol==="app:"){var di=document.createElement("img");di.className="card-thumb";di.loading="lazy";di.alt=v.name||"";di.onload=fin;di.onerror=function(){if(di.parentNode)di.parentNode.removeChild(di);w.removeAttribute("data-th-mounted");fin();};di.src="/api/video-links/desktop-thumb?url="+encodeURIComponent(v.link);w.insertBefore(di,w.firstChild);return;}var pv=document.createElement("video");pv.className="card-thumb";pv.muted=true;pv.playsInline=true;pv.controls=false;pv.preload=thMeta;pv.crossOrigin="anonymous";pv.style.opacity="0";pv.setAttribute("referrerpolicy","no-referrer");var rtNC=false,tmr=setTimeout(fin,4000);function rev(){clearTimeout(tmr);try{if(pv.videoWidth>0&&pv.videoHeight>0){var cw=Math.min(300,pv.videoWidth),ch=Math.max(1,Math.round(cw*(pv.videoHeight/pv.videoWidth))),cv=document.createElement("canvas");cv.width=cw;cv.height=ch;var cx=cv.getContext("2d");if(cx){cx.drawImage(pv,0,0,cw,ch);var du=cv.toDataURL("image/jpeg",0.68);if(du&&du.indexOf("data:image/")===0){saveThC(v.id,du);var im=document.createElement("img");im.className="card-thumb";im.src=du;im.alt=v.name||"";if(pv.parentNode)pv.parentNode.replaceChild(im,pv);try{pv.removeAttribute("src");pv.load();}catch(ex){}fin();return;}}}}catch(ex){}pv.style.opacity="1";regTh(w,pv);fin();}pv.addEventListener("loadeddata",rev,{once:true});pv.addEventListener("seeked",rev,{once:true});pv.addEventListener("error",function(){if(!rtNC){rtNC=true;pv.removeAttribute("crossorigin");pv.crossOrigin=null;pv.src=v.link+(String(v.link).indexOf("#")===-1?"#t=0.4":"");pv.load();return;}clearTimeout(tmr);if(pv.parentNode)pv.parentNode.removeChild(pv);w.removeAttribute("data-th-mounted");fin();});pv.src=v.link+(String(v.link).indexOf("#")===-1?"#t=0.4":"");w.insertBefore(pv,w.firstChild);}' +
    'var thIo=("IntersectionObserver" in window)?new IntersectionObserver(function(es){for(var i=0;i<es.length;i++){var en=es[i],w=en.target;if(en.isIntersecting){if(w.getAttribute("data-th-mounted")==="1")continue;var vr=w.__vidItem;if(!vr)continue;if(thC[vr.id]){w.setAttribute("data-th-mounted","1");var im=document.createElement("img");im.className="card-thumb";im.src=thC[vr.id];im.alt=vr.name||"";w.insertBefore(im,w.firstChild);continue;}thQ.push({wrap:w,video:vr});pumpTh();}else{var ip=-1;for(var k=0;k<thPool.length;k++){if(thPool[k].wrap===w){ip=k;break;}}if(ip!==-1&&thPool.length>6){relTh(thPool.splice(ip,1)[0]);}}}},{rootMargin:"200px"}):null;' +
    'function attachOuter(w,v){if(archRe.test(String(v.name||"")+" "+String(v.link||"")))return;var st=(typeof v.thumb==="string"&&urlRe.test(v.thumb))?v.thumb:thC[v.id];if(st){w.setAttribute("data-th-mounted","1");var im=document.createElement("img");im.className="card-thumb";im.loading="lazy";im.setAttribute("referrerpolicy","no-referrer");im.src=st;im.alt=v.name||"";w.insertBefore(im,w.firstChild);return;}w.__vidItem=v;if(thIo)thIo.observe(w);else{thQ.push({wrap:w,video:v});pumpTh();}}' +
    'function mountVid(wrap,v,rf){stopActive(wrap);for(var pi=thPool.length-1;pi>=0;pi--){if(thPool[pi].wrap===wrap)relTh(thPool.splice(pi,1)[0]);}wrap.innerHTML="";var ov=null,rl=false;mlc++;var lfs=setTimeout(function(){relLk();},6000);function relLk(){if(rl)return;rl=true;clearTimeout(lfs);mlc=Math.max(0,mlc-1);pumpTh();}function setOv(st){if(st==="ready"||st==="error")relLk();if(ov&&ov.parentNode){ov.parentNode.removeChild(ov);ov=null;}if(st==="ready")return;ov=document.createElement("div");ov.className="status-overlay";if(st==="loading"){ov.style.pointerEvents="none";ov.style.background="rgba(5,7,12,0.55)";ov.textContent="جاري تحميل الفيديو...";}else if(st==="error"){var mg=document.createElement("div");mg.textContent="تعذر تشغيل الفيديو مباشرة هنا";var sa=document.createElement("div");sa.className="status-actions";var rb=document.createElement("button");rb.type="button";rb.className="mini-btn";rb.textContent="إعادة المحاولة";rb.onclick=function(){mountVid(wrap,v,rf);};var ea=document.createElement("a");ea.className="mini-btn";ea.href=v.link;ea.target="_blank";ea.rel="noopener noreferrer";ea.textContent="فتح الرابط";sa.appendChild(rb);sa.appendChild(ea);ov.appendChild(mg);ov.appendChild(sa);}wrap.appendChild(ov);}var vd=mkVid(v.link,setOv,true);vd.className="active-vid";wrap.appendChild(vd);setOv("loading");as={wrap:wrap,video:vd,reset:function(){relLk();if(rf)rf();}};}' +
    'function renderHero(){var pl=allV.filter(function(v){return v&&urlRe.test(String(v.link||""))&&!archRe.test(String(v.name||"")+" "+String(v.link||""));});if(!pl.length){hpt.textContent="لا توجد معاينات بعد";hps.innerHTML="<div style=\\"color:var(--mu);font-size:13px;padding:18px;text-align:center\\">أضف فيديوهات لعرضها داخل شاشة الهاتف</div>";return;}hi=((hi%pl.length)+pl.length)%pl.length;var it=pl[hi];hpt.textContent=it.name||"عمل مميز";function rsH(){hps.innerHTML="";hps.removeAttribute("data-th-mounted");var sc=document.createElement("div");sc.className="thumb-scrim";var tr=document.createElement("button");tr.type="button";tr.className="play-trigger";tr.innerHTML="<div class=\\"play-circle\\">▶</div><div class=\\"play-label\\">تشغيل المعاينة</div>";tr.onclick=function(){mountVid(hps,it,rsH);};hps.appendChild(sc);hps.appendChild(tr);attachOuter(hps,it);}rsH();}' +
    'hpb.onclick=function(){hi--;renderHero();};hnb.onclick=function(){hi++;renderHero();};' +
    'function closeTh(){tm.classList.remove("open");var ve=ts.querySelector("video");if(ve){try{ve.pause();ve.removeAttribute("src");ve.load();}catch(e){}}ts.innerHTML="";}' +
    'function showM(idx){if(!fl.length)return;mi=((idx%fl.length)+fl.length)%fl.length;var v=fl[mi];stopActive(null);tt.textContent=v.name||"فيديو";to.href=v.link;mil.textContent=(mi+1)+" / "+fl.length;mc.textContent=cm[v.category]||"الكل";ms.textContent=fb(v.size);md.textContent=v.date?String(v.date).slice(0,10):"—";mf.textContent=exl(v);syncP();if(archRe.test(String(v.name||"")+" "+String(v.link||""))){ts.innerHTML="<div style=\\"padding:20px;text-align:center;color:#9ef7df;font-weight:700\\">مجلد / ملف مضغوط جاهز للتحميل</div>";}else{mountVid(ts,v,closeTh);}}' +
    'function openTh(v){var i=fl.indexOf(v);if(i<0)i=0;tm.classList.add("open");showM(i);}' +
    'tc.onclick=closeTh;tm.onclick=closeTh;tb.onclick=function(e){e.stopPropagation();};mpb.onclick=function(){showM(mi-1);};mnb.onclick=function(){showM(mi+1);};' +
    'mpp.onclick=function(){var v=ts.querySelector("video");if(!v)return;if(v.paused)v.play().catch(function(){});else v.pause();};' +
    'mm.onclick=function(){var v=ts.querySelector("video");if(v)v.muted=!v.muted;};' +
    'mr.onclick=function(){var v=ts.querySelector("video");if(v){v.currentTime=0;v.play().catch(function(){});}};' +
    'mpk.onclick=function(){var c=fl[mi];if(c)togP(c);};' +
    'mcp.onclick=function(){var c=fl[mi];if(!c||!navigator.clipboard)return;navigator.clipboard.writeText(c.link).then(function(){mcp.textContent="تم النسخ ✓";setTimeout(function(){mcp.textContent="نسخ الرابط";},1500);});};' +
    'var bds=document.querySelectorAll(".bg-dot");for(var i=0;i<bds.length;i++){bds[i].onclick=function(){for(var j=0;j<bds.length;j++)bds[j].classList.remove("active");this.classList.add("active");tsc.className="theater-screen "+(this.getAttribute("data-bg")||"");};}' +
    'document.addEventListener("keydown",function(e){if(!tm.classList.contains("open"))return;if(e.key==="Escape")closeTh();else if(e.key==="ArrowLeft")showM(mi+1);else if(e.key==="ArrowRight")showM(mi-1);});' +
    'function rc(){var cnts={all:0};allV.forEach(function(v){if(!v||!urlRe.test(String(v.link||"")))return;cnts.all++;cnts[v.category]=(cnts[v.category]||0)+1;});cs.innerHTML="";cmob.innerHTML="";cats.forEach(function(c){var n=c.id==="all"?cnts.all:(cnts[c.id]||0);var b=document.createElement("button");b.type="button";b.className="cat-item"+(c.id===ac?" active":"");b.innerHTML="<span>"+esc(c.name||c.id)+"</span><span class=\\"cat-cnt num\\">"+n+"</span>";b.onclick=function(){ac=c.id;rc();rv();};cs.appendChild(b);var mb=document.createElement("button");mb.type="button";mb.className="mob-cat-btn"+(c.id===ac?" active":"");mb.textContent=(c.name||c.id)+" ("+n+")";mb.onclick=function(){ac=c.id;rc();rv();};cmob.appendChild(mb);});}' +
    'function rfeat(){var pks=allV.filter(function(v){return v&&urlRe.test(String(v.link||""));}).slice(0,10);if(!pks.length){fsec.style.display="none";return;}fsec.style.display="";ftrk.innerHTML="";pks.forEach(function(v,idx){var fc=document.createElement("article");fc.className="feat-card";var w=document.createElement("div");w.className="video-wrap";var isA=archRe.test(String(v.name||"")+" "+String(v.link||""));w.innerHTML="<div class=\\"thumb-scrim\\"></div><span class=\\"idx-mark num\\">#"+(idx+1)+"</span><span class=\\"fmt-mark\\">"+exl(v)+"</span>";var tr=document.createElement("button");tr.type="button";tr.className="play-trigger";tr.innerHTML="<div class=\\"play-circle\\">▶</div><div class=\\"play-label\\">"+(isA?"ملف مضغوط":"معاينة")+"</div>";tr.onclick=function(){openTh(v);};w.appendChild(tr);attachOuter(w,v);var bd=document.createElement("div");bd.className="card-body";var tt=document.createElement("div");tt.className="card-title";tt.textContent=v.name||"فيديو";var mt=document.createElement("div");mt.className="card-meta";mt.innerHTML="<span class=\\"num\\">"+fb(v.size)+"</span><span class=\\"sep\\">·</span><span>"+esc(cm[v.category]||"الكل")+"</span>";var bt=document.createElement("div");bt.className="card-btns";var pk=document.createElement("button");pk.type="button";pk.className="btn-sm accent";pk.setAttribute("data-pick-id",v.id);pk.onclick=function(){togP(v);};bt.appendChild(pk);bd.appendChild(tt);bd.appendChild(mt);bd.appendChild(bt);fc.appendChild(w);fc.appendChild(bd);ftrk.appendChild(fc);});}' +
    'document.getElementById("featPrev").onclick=function(){ftrk.scrollBy({left:320,behavior:"smooth"});};document.getElementById("featNext").onclick=function(){ftrk.scrollBy({left:-320,behavior:"smooth"});};' +
    'function mkCard(v,idx){var cd=document.createElement("article");cd.className="card";var w=document.createElement("div");w.className="video-wrap";var isA=archRe.test(String(v.name||"")+" "+String(v.link||""));function showP(){w.innerHTML="";w.removeAttribute("data-th-mounted");var sc=document.createElement("div");sc.className="thumb-scrim";var iM=document.createElement("span");iM.className="idx-mark num";iM.textContent="#"+(idx+1);var fM=document.createElement("span");fM.className="fmt-mark";fM.textContent=exl(v);w.appendChild(sc);w.appendChild(iM);w.appendChild(fM);if(isA){var ar=document.createElement("div");ar.style.cssText="position:relative;z-index:3;display:flex;align-items:center;justify-content:center;color:#9ef7df;font-size:13px;font-weight:700;padding:14px;text-align:center;";ar.textContent="مجلد / ملف مضغوط جاهز للتحميل";w.appendChild(ar);return;}var tr=document.createElement("button");tr.type="button";tr.className="play-trigger";tr.innerHTML="<div class=\\"play-circle\\">▶</div><div class=\\"play-label\\">اضغط للتشغيل</div>";tr.onclick=function(){mountVid(w,v,showP);};w.appendChild(tr);attachOuter(w,v);}showP();var bd=document.createElement("div");bd.className="card-body";var t=document.createElement("div");t.className="card-title";t.textContent=v.name||"فيديو";var mt=document.createElement("div");mt.className="card-meta";mt.innerHTML="<span class=\\"num\\">"+fb(v.size)+"</span><span class=\\"sep\\">·</span><span>"+esc(cm[v.category]||"الكل")+"</span>";var bt=document.createElement("div");bt.className="card-btns";if(!isA){var pl=document.createElement("button");pl.type="button";pl.className="btn-sm";pl.textContent="معاينة";pl.onclick=function(){openTh(v);};bt.appendChild(pl);}var pk=document.createElement("button");pk.type="button";pk.className="btn-sm accent";pk.setAttribute("data-pick-id",v.id);pk.onclick=function(){togP(v);};bt.appendChild(pk);var op=document.createElement("a");op.className="btn-sm";op.href=v.link;op.target="_blank";op.rel="noopener noreferrer";op.textContent="فتح";bt.appendChild(op);bd.appendChild(t);bd.appendChild(mt);bd.appendChild(bt);cd.appendChild(w);cd.appendChild(bd);return cd;}' +
    'function batch(){var ne=Math.min(fl.length,rcnt+PS),fr=document.createDocumentFragment();for(var i=rcnt;i<ne;i++)fr.appendChild(mkCard(fl[i],i));gr.appendChild(fr);rcnt=ne;lmw.style.display=rcnt<fl.length?"flex":"none";syncP();}' +
    'lmb.onclick=batch;if("IntersectionObserver" in window){var io=new IntersectionObserver(function(es){if(es[0]&&es[0].isIntersecting&&rcnt<fl.length)batch();},{rootMargin:"220px"});io.observe(lmw);}' +
    'function rv(){stopActive(null);fl=allV.filter(function(v){if(!v||!urlRe.test(String(v.link||"")))return false;if(ac!=="all"&&v.category!==ac)return false;if(q&&String(v.name||"").toLowerCase().indexOf(q)===-1)return false;return true;});if(sm==="oldest")fl=fl.slice().reverse();else if(sm==="largest")fl=fl.slice().sort(function(a,b){return(b.size||0)-(a.size||0);});else if(sm==="name")fl=fl.slice().sort(function(a,b){return String(a.name||"").localeCompare(String(b.name||""));});ct.textContent=fl.length;gr.innerHTML="";rcnt=0;if(!fl.length){lmw.style.display="none";var em=document.createElement("div");em.className="empty";em.textContent="لا توجد أعمال مطابقة حالياً.";gr.appendChild(em);return;}batch();}' +
    'function openB(){bls.innerHTML="";var ks=Object.keys(pm);if(!ks.length){bls.innerHTML="<div style=\\"text-align:center;padding:34px 12px;color:var(--mu)\\">صندوق المختارات فارغ — أضف الأعمال التي تعجبك لإرسالها دفعة واحدة.</div>";}else{ks.forEach(function(k){var it=pm[k],row=document.createElement("div");row.className="drawer-row";var nm=document.createElement("div");nm.style.cssText="font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1";nm.textContent=it.name||"عمل";var rm=document.createElement("button");rm.type="button";rm.className="mini-btn";rm.textContent="إزالة";rm.onclick=function(){delete pm[k];saveB();syncP();openB();};row.appendChild(nm);row.appendChild(rm);bls.appendChild(row);});}bm.classList.add("open");}' +
    'function closeB(){bm.classList.remove("open");}document.getElementById("openBoxBtn").onclick=openB;document.getElementById("fabBoxBtn").onclick=openB;document.getElementById("boxCloseBtn").onclick=closeB;bm.onclick=closeB;bdlg.onclick=function(e){e.stopPropagation();};' +
    'function fmtSel(){var ks=Object.keys(pm);if(!ks.length)return"";return ks.map(function(k,i){return(i+1)+". "+(pm[k].name||"عمل")+" — "+pm[k].link;}).join("\\n");}' +
    'document.getElementById("boxCopyAll").onclick=function(){var t=fmtSel();if(!t||!navigator.clipboard)return;navigator.clipboard.writeText(t).then(function(){document.getElementById("boxCopyAll").textContent="تم النسخ ✓";setTimeout(function(){document.getElementById("boxCopyAll").textContent="نسخ جميع الروابط";},1500);});};' +
    'document.getElementById("boxSendWa").onclick=function(){var t=fmtSel();if(!t)return;if(wa){var a=document.createElement("a");a.href=wa+"?text="+encodeURIComponent("مرحباً، هذه الأعمال المختارة من المعرض:\\n"+t);a.target="_blank";a.rel="noopener noreferrer";document.body.appendChild(a);a.click();document.body.removeChild(a);}else if(navigator.clipboard){navigator.clipboard.writeText(t);}};' +
    'if(cpb){cpb.onclick=function(){if(!navigator.clipboard)return;navigator.clipboard.writeText(location.href).then(function(){cpb.textContent="تم النسخ ✓";setTimeout(function(){cpb.textContent="مشاركة المعرض";},1500);});};}' +
    'si.addEventListener("input",function(){q=si.value.trim().toLowerCase();rv();});ss.addEventListener("change",function(){sm=ss.value;rv();});db.onclick=function(){cp=!cp;gr.classList.toggle("compact",cp);db.textContent=cp?"عرض عادي":"عرض مكثف";};' +
    'saveB();renderHero();rc();rfeat();rv();' +
    '})();';

  return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><meta name="referrer" content="no-referrer"/><link rel="dns-prefetch" href="https://files.catbox.moe"/><link rel="preconnect" href="https://files.catbox.moe" crossorigin/><link rel="dns-prefetch" href="https://pomf2.lain.la"/><link rel="preconnect" href="https://pomf2.lain.la" crossorigin/><title>' +
    safeTitle +
    '</title><style>' + css + '</style></head><body>' + body + '<script>window.__GALLERY_DATA__=' + payload + ';window.__WA_HREF__=' + JSON.stringify(waHref) + ';' + script + '</script></body></html>';
}

function desktopVlFindFfmpeg() {
  const candidates = [
    process.env.FFMPEG_PATH,
    path.join(path.dirname(process.execPath), 'ffmpeg.exe'),
    path.join(path.dirname(process.execPath), 'resources', 'ffmpeg.exe'),
    path.join(__dirname, '..', 'ffmpeg.exe'),
    'C:\\ffmpeg\\bin\\ffmpeg.exe',
    'ffmpeg',
  ].filter(Boolean);
  for (const cand of candidates) {
    if (cand === 'ffmpeg' || fs.existsSync(cand)) return cand;
  }
  return 'ffmpeg';
}

function desktopVlCompressFfmpeg(inputPath, outputPath, maxw, crf) {
  return new Promise((resolve, reject) => {
    const ffmpegBin = desktopVlFindFfmpeg();
    const args = [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-i', inputPath,
      '-vf', 'scale=\'min(iw,' + maxw + ')\':-2',
      '-c:v', 'libx264', '-preset', 'veryfast',
      '-profile:v', 'main', '-level', '4.0',
      '-crf', String(crf),
      '-pix_fmt', 'yuv420p',
      '-g', '48', '-keyint_min', '24',
    ];
    if (crf >= 28) {
      const maxRate = maxw <= 600 ? '500k' : maxw <= 760 ? '750k' : '1100k';
      const bufSize = maxw <= 600 ? '1000k' : maxw <= 760 ? '1500k' : '2200k';
      args.push('-maxrate', maxRate, '-bufsize', bufSize);
    }
    args.push('-c:a', 'aac', '-b:a', '64k', '-ac', '2', '-map_metadata', '-1', '-movflags', '+faststart', outputPath);
    const child = spawn(ffmpegBin, args, { windowsHide: true });
    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (err) => {
      reject(Object.assign(new Error('ffmpeg غير متوفر: ' + err.message), { code: err && err.code }));
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error('فشل الضغط: ' + (stderr.slice(-260) || ('كود ' + code))));
    });
  });
}

function desktopVlExtractThumbFfmpeg(inputPath, outputJpgPath) {
  return new Promise((resolve, reject) => {
    const ffmpegBin = desktopVlFindFfmpeg();
    const runAt = (seekSec) => new Promise((res, rej) => {
      const child = spawn(ffmpegBin, [
        '-y', '-hide_banner', '-loglevel', 'error',
        '-ss', String(seekSec),
        '-i', inputPath,
        '-frames:v', '1',
        '-vf', 'scale=\'min(iw,360)\':-2',
        '-q:v', '6',
        outputJpgPath,
      ], { windowsHide: true });
      child.on('error', rej);
      child.on('exit', (code) => {
        if (code === 0 && fs.existsSync(outputJpgPath) && fs.statSync(outputJpgPath).size > 0) res();
        else rej(new Error('thumb_failed'));
      });
    });
    runAt('0.45').then(resolve).catch(() => runAt('0').then(resolve).catch(reject));
  });
}

async function desktopVlFetch(url, options, timeoutMs) {
  const ms = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 120000;
  const attempts = [];
  if (net && typeof net.fetch === 'function') {
    attempts.push((sig) => net.fetch(url, Object.assign({}, options, { signal: sig })));
  }
  attempts.push((sig) => fetch(url, Object.assign({}, options, { signal: sig })));

  let lastErr = null;
  for (const runFetch of attempts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      const res = await runFetch(controller.signal);
      clearTimeout(timer);
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
    }
  }
  throw lastErr || new Error('تعذر الاتصال بالخادم.');
}

function desktopVlBuildMultipart(fields, fileField) {
  const boundary = '----MotionToolsForm' + crypto.randomBytes(12).toString('hex');
  const chunks = [];
  const entries = fields && typeof fields === 'object' ? Object.entries(fields) : [];
  for (const [k, v] of entries) {
    if (v === undefined || v === null || v === '') continue;
    chunks.push(Buffer.from('--' + boundary + '\r\nContent-Disposition: form-data; name="' + k + '"\r\n\r\n' + String(v) + '\r\n', 'utf8'));
  }
  const safeName = desktopVlSanitizeFilename(fileField.filename, 'video.mp4').replace(/"/g, '_');
  chunks.push(
    Buffer.from(
      '--' + boundary + '\r\nContent-Disposition: form-data; name="' + fileField.fieldName + '"; filename="' + safeName + '"\r\nContent-Type: ' + (fileField.contentType || 'application/octet-stream') + '\r\n\r\n',
      'utf8'
    )
  );
  chunks.push(fileField.buf);
  chunks.push(Buffer.from('\r\n--' + boundary + '--\r\n', 'utf8'));
  return {
    body: Buffer.concat(chunks),
    contentType: 'multipart/form-data; boundary=' + boundary,
  };
}

function desktopVlStreamMultipartUpload(params) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(params.url);
    } catch {
      return reject(new Error('Invalid upload URL'));
    }

    const boundary = '----MotionToolsStream' + crypto.randomBytes(12).toString('hex');
    const safeName = desktopVlSanitizeFilename(params.filename, 'video.mp4').replace(/"/g, '_');
    const preParts = [];
    const entries = params.fields && typeof params.fields === 'object' ? Object.entries(params.fields) : [];
    for (const [k, v] of entries) {
      if (v === undefined || v === null || v === '') continue;
      preParts.push(Buffer.from('--' + boundary + '\r\nContent-Disposition: form-data; name="' + k + '"\r\n\r\n' + String(v) + '\r\n', 'utf8'));
    }
    preParts.push(
      Buffer.from(
        '--' + boundary + '\r\nContent-Disposition: form-data; name="' + params.fileFieldName + '"; filename="' + safeName + '"\r\nContent-Type: ' + (params.mime || 'application/octet-stream') + '\r\n\r\n',
        'utf8'
      )
    );
    const preamble = Buffer.concat(preParts);
    const epilogue = Buffer.from('\r\n--' + boundary + '--\r\n', 'utf8');
    const totalLength = preamble.length + params.fileSize + epilogue.length;

    let settled = false;
    let fileStream = null;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      try { if (fileStream) fileStream.destroy(); } catch {}
      try { req.destroy(); } catch {}
      reject(err);
    };

    const req = https.request({
      protocol: parsedUrl.protocol,
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || 443,
      path: parsedUrl.pathname + parsedUrl.search,
      method: 'POST',
      headers: {
        'Content-Type': 'multipart/form-data; boundary=' + boundary,
        'Content-Length': String(totalLength),
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        'Connection': 'keep-alive',
      },
    }, (res) => {
      const chunks = [];
      let resLen = 0;
      res.on('data', (chunk) => {
        resLen += chunk.length;
        if (resLen <= 1024 * 1024) chunks.push(chunk);
      });
      res.on('end', () => {
        if (settled) return;
        settled = true;
        resolve({
          status: res.statusCode || 0,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
      res.on('error', fail);
    });

    req.setTimeout(120000, () => {
      fail(new Error('انتهت مهلة عدم النشاط أثناء الرفع'));
    });
    req.on('error', fail);

    let sentBytes = 0;
    req.write(preamble);
    fileStream = fs.createReadStream(params.filePath, { highWaterMark: 256 * 1024 });
    fileStream.on('data', (chunk) => {
      sentBytes += chunk.length;
      if (typeof params.onProgress === 'function') {
        params.onProgress(sentBytes, params.fileSize);
      }
      if (!req.write(chunk)) {
        fileStream.pause();
        req.once('drain', () => {
          if (!settled) fileStream.resume();
        });
      }
    });
    fileStream.on('end', () => {
      if (!settled) req.end(epilogue);
    });
    fileStream.on('error', fail);
  });
}

function desktopVlStreamPutUpload(params) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(params.url);
    } catch {
      return reject(new Error('Invalid upload URL'));
    }

    let settled = false;
    let fileStream = null;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      try { if (fileStream) fileStream.destroy(); } catch {}
      try { req.destroy(); } catch {}
      reject(err);
    };

    const req = https.request({
      protocol: parsedUrl.protocol,
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || 443,
      path: parsedUrl.pathname + parsedUrl.search,
      method: 'PUT',
      headers: {
        'Content-Type': params.mime || 'application/octet-stream',
        'Content-Length': String(params.fileSize),
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        'Connection': 'keep-alive',
      },
    }, (res) => {
      const chunks = [];
      let resLen = 0;
      res.on('data', (chunk) => {
        resLen += chunk.length;
        if (resLen <= 1024 * 1024) chunks.push(chunk);
      });
      res.on('end', () => {
        if (settled) return;
        settled = true;
        resolve({
          status: res.statusCode || 0,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
      res.on('error', fail);
    });

    req.setTimeout(120000, () => {
      fail(new Error('انتهت مهلة عدم النشاط أثناء الرفع'));
    });
    req.on('error', fail);

    let sentBytes = 0;
    fileStream = fs.createReadStream(params.filePath, { highWaterMark: 256 * 1024 });
    fileStream.on('data', (chunk) => {
      sentBytes += chunk.length;
      if (typeof params.onProgress === 'function') {
        params.onProgress(sentBytes, params.fileSize);
      }
      if (!req.write(chunk)) {
        fileStream.pause();
        req.once('drain', () => {
          if (!settled) fileStream.resume();
        });
      }
    });
    fileStream.on('end', () => {
      if (!settled) req.end();
    });
    fileStream.on('error', fail);
  });
}

async function desktopVlUploadToCatbox(buf, filename, mime, userhash) {
  const safeName = desktopVlSanitizeFilename(filename, 'video.mp4');
  const fields = { reqtype: 'fileupload' };
  if (userhash) fields.userhash = userhash;
  const mp = desktopVlBuildMultipart(fields, {
    fieldName: 'fileToUpload',
    filename: safeName,
    contentType: mime || 'video/mp4',
    buf,
  });
  const scaledTimeout = Math.max(180000, Math.ceil(buf.length / (32 * 1024)) * 1000);
  const response = await desktopVlFetch('https://catbox.moe/user/api.php', {
    method: 'POST',
    body: new Uint8Array(mp.body),
    headers: {
      'Content-Type': mp.contentType,
      'Content-Length': String(mp.body.length),
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    },
  }, scaledTimeout);
  const text = (await response.text()).trim();
  if (!response.ok || !desktopVlSafeHttpUrl(text)) {
    if (/not signed in|invalid userhash|userhash/i.test(text)) {
      throw Object.assign(new Error('كود حساب Catbox (userhash) غير صحيح أو منتهي الصلاحية.'), { isUserhashError: true });
    }
    throw new Error('فشل الرفع إلى Catbox (' + response.status + '): ' + (text || 'تأكد من الاتصال بالإنترنت'));
  }
  return text;
}

async function desktopVlUploadToPomf(buf, filename, mime) {
  const safeName = desktopVlSanitizeFilename(filename, 'video.mp4');
  const mp = desktopVlBuildMultipart({}, {
    fieldName: 'files[]',
    filename: safeName,
    contentType: mime || 'video/mp4',
    buf,
  });
  const scaledTimeout = Math.max(180000, Math.ceil(buf.length / (32 * 1024)) * 1000);
  const response = await desktopVlFetch('https://pomf2.lain.la/upload.php', {
    method: 'POST',
    body: new Uint8Array(mp.body),
    headers: {
      'Content-Type': mp.contentType,
      'Content-Length': String(mp.body.length),
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    },
  }, scaledTimeout);
  const data = await response.json().catch(() => null);
  const url = data && data.success && Array.isArray(data.files) && data.files[0] && typeof data.files[0].url === 'string'
    ? data.files[0].url.trim()
    : '';
  if (!response.ok || !desktopVlSafeHttpUrl(url)) {
    throw new Error('فشل الرفع الاحتياطي (' + response.status + ')');
  }
  return url;
}

async function desktopVlUploadFileToCatbox(filePath, fileSize, filename, mime, userhash, onProgress) {
  const safeName = desktopVlSanitizeFilename(filename, 'video.mp4');
  const fields = { reqtype: 'fileupload' };
  if (userhash) fields.userhash = userhash;
  try {
    const res = await desktopVlStreamMultipartUpload({
      url: 'https://catbox.moe/user/api.php',
      fields,
      fileFieldName: 'fileToUpload',
      filePath,
      fileSize,
      filename: safeName,
      mime: mime || 'application/octet-stream',
      onProgress,
    });
    const text = res.body.trim();
    if (res.status < 200 || res.status >= 300 || !desktopVlSafeHttpUrl(text)) {
      if (/not signed in|invalid userhash|userhash/i.test(text)) {
        throw Object.assign(new Error('كود حساب Catbox (userhash) غير صحيح أو منتهي الصلاحية.'), { isUserhashError: true });
      }
      throw new Error('فشل Catbox (' + res.status + '): ' + (text || 'تأكد من الاتصال بالإنترنت'));
    }
    return text;
  } catch (err) {
    if (err && err.isUserhashError) throw err;
    if (fileSize <= DESKTOP_VL_CATBOX_MAX_BYTES) {
      const buf = await fs.promises.readFile(filePath);
      return await desktopVlUploadToCatbox(buf, safeName, mime, userhash);
    }
    throw err;
  }
}

async function desktopVlUploadFileToPomf(filePath, fileSize, filename, mime, onProgress) {
  const safeName = desktopVlSanitizeFilename(filename, 'video.mp4');
  try {
    const res = await desktopVlStreamMultipartUpload({
      url: 'https://pomf2.lain.la/upload.php',
      fields: {},
      fileFieldName: 'files[]',
      filePath,
      fileSize,
      filename: safeName,
      mime: mime || 'application/octet-stream',
      onProgress,
    });
    let data = null;
    try { data = JSON.parse(res.body); } catch {}
    const url = data && data.success && Array.isArray(data.files) && data.files[0] && typeof data.files[0].url === 'string'
      ? data.files[0].url.trim()
      : '';
    if (res.status < 200 || res.status >= 300 || !desktopVlSafeHttpUrl(url)) {
      throw new Error('فشل Pomf2 (' + res.status + ')');
    }
    return url;
  } catch (err) {
    if (fileSize <= 250 * 1024 * 1024) {
      const buf = await fs.promises.readFile(filePath);
      return await desktopVlUploadToPomf(buf, safeName, mime);
    }
    throw err;
  }
}

async function desktopVlUploadFileToBuzzheavier(filePath, fileSize, filename, mime, onProgress) {
  const safeName = desktopVlSanitizeFilename(filename, 'archive.zip');
  const res = await desktopVlStreamPutUpload({
    url: 'https://w.buzzheavier.com/' + encodeURIComponent(safeName),
    filePath,
    fileSize,
    mime: mime || 'application/octet-stream',
    onProgress,
  });
  let data = null;
  try { data = JSON.parse(res.body); } catch {}
  const id = data && data.data && typeof data.data.id === 'string' ? data.data.id.trim() : '';
  const url = /^[a-zA-Z0-9_-]{3,40}$/.test(id) ? ('https://buzzheavier.com/' + id) : '';
  if (res.status < 200 || res.status >= 300 || !desktopVlSafeHttpUrl(url)) {
    throw new Error('فشل Buzzheavier (' + res.status + ')');
  }
  return url;
}

async function desktopVlUploadFileToGofile(filePath, fileSize, filename, mime, onProgress) {
  const srvRes = await desktopVlFetch('https://api.gofile.io/servers', {
    method: 'GET',
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
  }, 30000);
  const srvData = await srvRes.json().catch(() => null);
  const rawName = srvData && srvData.data && Array.isArray(srvData.data.servers) && srvData.data.servers[0] && typeof srvData.data.servers[0].name === 'string'
    ? srvData.data.servers[0].name
    : '';
  if (!srvRes.ok || !/^[a-zA-Z0-9-]+$/.test(rawName)) {
    throw new Error('خادم Gofile غير متاح حالياً');
  }
  const safeName = desktopVlSanitizeFilename(filename, 'archive.zip');
  const res = await desktopVlStreamMultipartUpload({
    url: 'https://' + rawName + '.gofile.io/contents/uploadfile',
    fields: {},
    fileFieldName: 'file',
    filePath,
    fileSize,
    filename: safeName,
    mime: mime || 'application/octet-stream',
    onProgress,
  });
  let data = null;
  try { data = JSON.parse(res.body); } catch {}
  const url = data && data.data && typeof data.data.downloadPage === 'string' ? data.data.downloadPage.trim() : '';
  if (res.status < 200 || res.status >= 300 || !desktopVlSafeHttpUrl(url)) {
    throw new Error('فشل Gofile (' + res.status + ')');
  }
  return url;
}

async function desktopVlUploadFile(filePath, filename, mime, userhash, onProgress) {
  const stat = await fs.promises.stat(filePath);
  const fileSize = stat.size;
  const errors = [];

  if (fileSize <= DESKTOP_VL_CATBOX_MAX_BYTES) {
    try {
      const link = await desktopVlUploadFileToCatbox(
        filePath, fileSize, filename, mime, userhash,
        (up, tot) => { if (typeof onProgress === 'function') onProgress('catbox', up, tot); }
      );
      return { link, provider: 'catbox' };
    } catch (catErr) {
      if (catErr && catErr.isUserhashError) throw catErr;
      errors.push(catErr && catErr.message ? catErr.message : 'فشل Catbox');
    }
  }

  if (fileSize <= DESKTOP_VL_POMF_MAX_BYTES) {
    try {
      const link = await desktopVlUploadFileToPomf(
        filePath, fileSize, filename, mime,
        (up, tot) => { if (typeof onProgress === 'function') onProgress('pomf', up, tot); }
      );
      return { link, provider: 'pomf' };
    } catch (pomfErr) {
      errors.push(pomfErr && pomfErr.message ? pomfErr.message : 'فشل Pomf2');
    }
  }

  try {
    const link = await desktopVlUploadFileToBuzzheavier(
      filePath, fileSize, filename, mime,
      (up, tot) => { if (typeof onProgress === 'function') onProgress('buzzheavier', up, tot); }
    );
    return { link, provider: 'buzzheavier' };
  } catch (buzzErr) {
    errors.push(buzzErr && buzzErr.message ? buzzErr.message : 'فشل Buzzheavier');
  }

  try {
    const link = await desktopVlUploadFileToGofile(
      filePath, fileSize, filename, mime,
      (up, tot) => { if (typeof onProgress === 'function') onProgress('gofile', up, tot); }
    );
    return { link, provider: 'gofile' };
  } catch (goErr) {
    errors.push(goErr && goErr.message ? goErr.message : 'فشل Gofile');
  }

  throw new Error(errors.join(' — ') || 'تعذر رفع الملف إلى الخوادم المتاحة');
}

async function desktopVlUploadToRemoteServer(baseUrl, filePath, fileSize, filename, mime, userhash, onProgress) {
  const cleanOrigin = desktopVlNormalizeBaseUrl(baseUrl);
  if (!cleanOrigin) return null;
  const remoteUploadId = 'ru_' + Date.now().toString(36) + '_' + crypto.randomBytes(4).toString('hex');
  const CHUNK_BYTES = 8 * 1024 * 1024;
  const totalChunks = Math.max(1, Math.ceil(fileSize / CHUNK_BYTES));
  const handle = await fs.promises.open(filePath, 'r');
  try {
    let sent = 0;
    for (let idx = 0; idx < totalChunks; idx++) {
      const start = idx * CHUNK_BYTES;
      const len = Math.min(CHUNK_BYTES, fileSize - start);
      const buf = Buffer.allocUnsafe(len);
      await handle.read(buf, 0, len, start);
      const chunkRes = await desktopVlFetch(
        cleanOrigin + '/api/video-links/chunk?uploadId=' + encodeURIComponent(remoteUploadId) + '&index=' + idx,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: new Uint8Array(buf),
        },
        90000
      );
      if (!chunkRes.ok) return null;
      sent += len;
      if (typeof onProgress === 'function') onProgress('server', sent, fileSize);
    }
  } finally {
    try { await handle.close(); } catch {}
  }

  const procHeaders = { 'Content-Type': 'application/json' };
  if (userhash) procHeaders['x-catbox-userhash'] = userhash;
  const procRes = await desktopVlFetch(
    cleanOrigin + '/api/video-links/process',
    {
      method: 'POST',
      headers: procHeaders,
      body: JSON.stringify({
        uploadId: remoteUploadId,
        name: filename,
        mime: mime || 'video/mp4',
        mode: 'upload-only',
        hostMode: 'server',
        userhash: userhash || '',
      }),
    },
    180000
  );
  if (!procRes.ok) return null;
  const data = await procRes.json().catch(() => null);
  const entry = data && data.entry;
  const primaryLink = entry && typeof entry.link === 'string' ? entry.link.trim() : '';
  if (!data || !data.ok || !desktopVlSafeHttpUrl(primaryLink)) return null;

  try {
    const probe = await desktopVlFetch(primaryLink, { method: 'HEAD' }, 10000);
    if (!probe.ok || (probe.url && /accounts\.google\.com/i.test(probe.url))) {
      return null;
    }
  } catch {
    return null;
  }

  return {
    link: primaryLink,
    provider: data.provider || 'server',
    backupUrl: typeof data.backupUrl === 'string' && desktopVlSafeHttpUrl(data.backupUrl) ? data.backupUrl.trim() : undefined,
    isPermanent: Boolean(data.isPermanent || data.backupUrl),
    thumb: (entry && typeof entry.thumb === 'string' && desktopVlSafeHttpUrl(entry.thumb))
      ? entry.thumb.trim()
      : (typeof data.thumb === 'string' && desktopVlSafeHttpUrl(data.thumb) ? data.thumb.trim() : undefined),
  };
}

async function desktopVlUploadVideo(buf, filename, mime, userhash) {
  try {
    const link = await desktopVlUploadToCatbox(buf, filename, mime, userhash);
    return { link, provider: 'catbox' };
  } catch (catErr) {
    if (catErr && catErr.isUserhashError) {
      throw catErr;
    }
    try {
      const link = await desktopVlUploadToPomf(buf, filename, mime);
      return { link, provider: 'pomf' };
    } catch (pomfErr) {
      const m1 = catErr && catErr.message ? catErr.message : 'فشل Catbox';
      const m2 = pomfErr && pomfErr.message ? pomfErr.message : 'فشل الخادم الاحتياطي';
      throw new Error(m1 + ' — ' + m2);
    }
  }
}

async function desktopVlPublishToShipPage(html) {
  const payloadBuf = Buffer.from(String(html || ''), 'utf8');
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await desktopVlFetch('https://ship.page/deploy', {
        method: 'POST',
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': String(payloadBuf.length),
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        },
        body: new Uint8Array(payloadBuf),
      }, 25000);
      const data = await response.json().catch(() => null);
      const url = data && typeof data.url === 'string' ? data.url.trim() : '';
      if (response.ok && desktopVlSafeHttpUrl(url)) {
        return {
          url,
          expiresAt: data && typeof data.expires_at === 'string' ? data.expires_at.trim() : undefined,
        };
      }
      lastError = new Error((data && data.error) || ('فشل نشر المعرض (' + response.status + ')'));
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('تعذر نشر رابط المعرض المباشر، تأكد من الاتصال بالإنترنت.');
}

const desktopVlStreamJobs = new Map();
const desktopVlThumbJobs = new Map();
const desktopVlAssetCacheJobs = new Map();

async function desktopVlServeMediaFile(request, filePath, mime) {
  const stat = await fs.promises.stat(filePath);
  const totalSize = stat.size;
  const rangeHeader = request.headers.get('range') || request.headers.get('Range');
  if (rangeHeader && totalSize > 0) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(totalSize - 1, parseInt(match[2], 10)) : totalSize - 1;
      if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end && start < totalSize) {
        const chunkLen = end - start + 1;
        const handle = await fs.promises.open(filePath, 'r');
        const buf = Buffer.allocUnsafe(chunkLen);
        await handle.read(buf, 0, chunkLen, start);
        await handle.close();
        return new Response(buf, {
          status: 206,
          headers: {
            'Content-Type': mime,
            'Content-Range': 'bytes ' + start + '-' + end + '/' + totalSize,
            'Accept-Ranges': 'bytes',
            'Content-Length': String(chunkLen),
            'Cache-Control': 'public, max-age=31536000',
          },
        });
      }
    }
  }
  const data = await fs.promises.readFile(filePath);
  return new Response(data, {
    status: 200,
    headers: {
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(data.length),
      'Cache-Control': 'public, max-age=31536000',
    },
  });
}

async function desktopVlExtractThumbForUrl(targetUrl) {
  const hash = crypto.createHash('sha1').update(targetUrl).digest('hex').slice(0, 20);
  const dir = desktopVlPersistentCacheDir('thumbs');
  const outJpg = path.join(dir, 'thumb_' + hash + '.jpg');
  if (fs.existsSync(outJpg) && fs.statSync(outJpg).size > 200) {
    return outJpg;
  }
  const legacyJpg = path.join(desktopVlTmpDir(), 'thumb_' + hash + '.jpg');
  if (fs.existsSync(legacyJpg) && fs.statSync(legacyJpg).size > 200) {
    try {
      fs.copyFileSync(legacyJpg, outJpg);
      return outJpg;
    } catch {}
    return legacyJpg;
  }
  if (desktopVlThumbJobs.has(hash)) {
    return desktopVlThumbJobs.get(hash);
  }
  const jobPromise = (async () => {
    const tmpJpg = path.join(dir, 'thumb_' + hash + '.tmp.jpg');
    const inPath = path.join(dir, 'thumb_' + hash + '.in');
    try {
      let ok = false;
      try {
        await desktopVlExtractThumbFfmpeg(targetUrl, tmpJpg);
        ok = fs.existsSync(tmpJpg) && fs.statSync(tmpJpg).size > 200;
      } catch {}
      if (!ok) {
        const res = await desktopVlFetch(targetUrl, {
          method: 'GET',
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        }, 30000);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const ab = await res.arrayBuffer();
        const buf = Buffer.from(ab);
        if (!buf.length) throw new Error('empty');
        fs.writeFileSync(inPath, buf);
        await desktopVlExtractThumbFfmpeg(inPath, tmpJpg);
      }
      fs.renameSync(tmpJpg, outJpg);
      return outJpg;
    } finally {
      try { if (fs.existsSync(inPath)) fs.unlinkSync(inPath); } catch {}
      try { if (fs.existsSync(tmpJpg)) fs.unlinkSync(tmpJpg); } catch {}
      desktopVlThumbJobs.delete(hash);
    }
  })();
  desktopVlThumbJobs.set(hash, jobPromise);
  return jobPromise;
}

async function desktopVlTranscodeForStream(targetUrl) {
  const hash = crypto.createHash('sha1').update(targetUrl).digest('hex').slice(0, 20);
  const dir = desktopVlPersistentCacheDir('streams');
  const outWebm = path.join(dir, 'stream_' + hash + '.webm');
  if (fs.existsSync(outWebm) && fs.statSync(outWebm).size > 0) {
    return outWebm;
  }
  const legacyWebm = path.join(desktopVlTmpDir(), 'stream_' + hash + '.webm');
  if (fs.existsSync(legacyWebm) && fs.statSync(legacyWebm).size > 0) {
    try {
      fs.copyFileSync(legacyWebm, outWebm);
      return outWebm;
    } catch {}
    return legacyWebm;
  }
  if (desktopVlStreamJobs.has(hash)) {
    return desktopVlStreamJobs.get(hash);
  }
  const jobPromise = (async () => {
    const inPath = path.join(dir, 'stream_' + hash + '.in');
    const tmpOut = path.join(dir, 'stream_' + hash + '.tmp.webm');
    try {
      const res = await desktopVlFetch(targetUrl, {
        method: 'GET',
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      }, 45000);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const ab = await res.arrayBuffer();
      const buf = Buffer.from(ab);
      if (!buf.length) throw new Error('ملف الفيديو فارغ.');
      fs.writeFileSync(inPath, buf);
      if (/\.webm(?:[?#].*)?$/i.test(targetUrl)) {
        fs.renameSync(inPath, outWebm);
        return outWebm;
      }
      await new Promise((resolve, reject) => {
        const ffmpegBin = desktopVlFindFfmpeg();
        const child = spawn(ffmpegBin, [
          '-y', '-hide_banner', '-loglevel', 'error',
          '-i', inPath,
          '-vf', 'scale=\'min(iw,640)\':-2',
          '-threads', '0',
          '-c:v', 'libvpx', '-crf', '31', '-b:v', '700k', '-deadline', 'realtime', '-cpu-used', '8',
          '-c:a', 'libvorbis', '-b:a', '64k', '-ac', '2',
          tmpOut,
        ], { windowsHide: true });
        let stderr = '';
        child.stderr.on('data', (d) => { stderr += d.toString(); });
        child.on('error', (err) => reject(err));
        child.on('exit', (code) => {
          if (code === 0) resolve();
          else reject(new Error(stderr.slice(-220) || ('كود ' + code)));
        });
      });
      if (!fs.existsSync(tmpOut) || fs.statSync(tmpOut).size <= 0) {
        throw new Error('فشل تجهيز الفيديو للتشغيل المحلي.');
      }
      fs.renameSync(tmpOut, outWebm);
      return outWebm;
    } finally {
      try { if (fs.existsSync(inPath)) fs.unlinkSync(inPath); } catch {}
      try { if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut); } catch {}
      desktopVlStreamJobs.delete(hash);
    }
  })();
  desktopVlStreamJobs.set(hash, jobPromise);
  return jobPromise;
}

async function desktopVlCacheAssetForUrl(targetUrl) {
  const hash = crypto.createHash('sha1').update(targetUrl).digest('hex').slice(0, 24);
  const dir = desktopVlPersistentCacheDir('assets');
  const binPath = path.join(dir, 'asset_' + hash + '.bin');
  const metaPath = path.join(dir, 'asset_' + hash + '.json');
  const readCachedMeta = () => {
    try {
      if (fs.existsSync(metaPath)) {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
        if (meta && typeof meta.mime === 'string' && meta.mime.trim()) {
          return meta.mime.trim();
        }
      }
    } catch {}
    return desktopVlMimeForName(targetUrl, 'application/octet-stream');
  };
  if (fs.existsSync(binPath) && fs.statSync(binPath).size > 0) {
    return { filePath: binPath, mime: readCachedMeta() };
  }
  if (desktopVlAssetCacheJobs.has(hash)) {
    return desktopVlAssetCacheJobs.get(hash);
  }
  const jobPromise = (async () => {
    const tmpBin = path.join(dir, 'asset_' + hash + '.tmp.bin');
    try {
      const res = await desktopVlFetch(targetUrl, {
        method: 'GET',
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      }, 60000);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const ab = await res.arrayBuffer();
      const buf = Buffer.from(ab);
      if (!buf.length) throw new Error('empty');
      const rawContentType = String(res.headers.get('content-type') || '').split(';')[0].trim();
      const mime = rawContentType || desktopVlMimeForName(targetUrl, 'application/octet-stream');
      fs.writeFileSync(tmpBin, buf);
      fs.renameSync(tmpBin, binPath);
      fs.writeFileSync(metaPath, JSON.stringify({
        url: targetUrl,
        mime,
        size: buf.length,
        cachedAt: new Date().toISOString(),
      }), 'utf-8');
      return { filePath: binPath, mime };
    } finally {
      try { if (fs.existsSync(tmpBin)) fs.unlinkSync(tmpBin); } catch {}
      desktopVlAssetCacheJobs.delete(hash);
    }
  })();
  desktopVlAssetCacheJobs.set(hash, jobPromise);
  return jobPromise;
}

async function desktopVlSeedPersistentAssetCache(targetUrl, sourceFilePath, mime) {
  try {
    if (!desktopVlSafeHttpUrl(targetUrl) || !sourceFilePath || !fs.existsSync(sourceFilePath)) return;
    const st = await fs.promises.stat(sourceFilePath);
    if (!st.size || st.size > 250 * 1024 * 1024) return;
    const hash = crypto.createHash('sha1').update(targetUrl).digest('hex').slice(0, 24);
    const dir = desktopVlPersistentCacheDir('assets');
    const binPath = path.join(dir, 'asset_' + hash + '.bin');
    const metaPath = path.join(dir, 'asset_' + hash + '.json');
    if (fs.existsSync(binPath) && fs.statSync(binPath).size === st.size) return;
    const tmpBin = path.join(dir, 'asset_' + hash + '.seed.bin');
    await fs.promises.copyFile(sourceFilePath, tmpBin);
    fs.renameSync(tmpBin, binPath);
    fs.writeFileSync(metaPath, JSON.stringify({
      url: targetUrl,
      mime: mime || desktopVlMimeForName(targetUrl, 'application/octet-stream'),
      size: st.size,
      cachedAt: new Date().toISOString(),
    }), 'utf-8');
  } catch {}
}

function desktopVlJson(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function handleDesktopVideoLinksRoute(request, parsed, pathname, rootFull) {
  const method = (request.method || 'GET').toUpperCase();

  if (method === 'GET' && (pathname === '/g' || pathname === '/gallery' || pathname === '/g/' || pathname === '/gallery/')) {
    return new Response(desktopVlRenderGalleryHtml(desktopVlReadGallery(rootFull)), {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  if (pathname === '/api/video-links/desktop-thumb' && method === 'GET') {
    const targetUrl = String(parsed.searchParams.get('url') || '').trim();
    if (!desktopVlSafeHttpUrl(targetUrl)) {
      return new Response('Bad URL', { status: 400 });
    }
    try {
      const jpgPath = await desktopVlExtractThumbForUrl(targetUrl);
      const jpgBuf = await fs.promises.readFile(jpgPath);
      return new Response(jpgBuf, {
        status: 200,
        headers: {
          'Content-Type': 'image/jpeg',
          'Content-Length': String(jpgBuf.length),
          'Cache-Control': 'public, max-age=31536000',
        },
      });
    } catch {
      return new Response('Thumb unavailable', { status: 404 });
    }
  }

  if (pathname === '/api/video-links/desktop-stream' && method === 'GET') {
    const targetUrl = String(parsed.searchParams.get('url') || '').trim();
    if (!desktopVlSafeHttpUrl(targetUrl)) {
      return desktopVlJson({ error: 'رابط الفيديو غير صالح.' }, 400);
    }
    try {
      const webmPath = await desktopVlTranscodeForStream(targetUrl);
      return await desktopVlServeMediaFile(request, webmPath, 'video/webm');
    } catch (err) {
      return desktopVlJson({ error: err && err.message ? err.message : 'تعذر تشغيل الفيديو محلياً.' }, 422);
    }
  }

  if (pathname === '/api/video-links/desktop-cache-asset' && method === 'GET') {
    const targetUrl = String(parsed.searchParams.get('url') || '').trim();
    if (!desktopVlSafeHttpUrl(targetUrl)) {
      return new Response('Bad URL', { status: 400 });
    }
    try {
      const cached = await desktopVlCacheAssetForUrl(targetUrl);
      return await desktopVlServeMediaFile(request, cached.filePath, cached.mime);
    } catch {
      return new Response('Asset unavailable', { status: 404 });
    }
  }

  if (pathname === '/api/video-links/status' && method === 'GET') {
    const g = desktopVlReadGallery(rootFull);
    const h = desktopVlReadHistory(rootFull);
    return desktopVlJson({ ok: true, desktop: true, galleryCount: g.videos.length, historyCount: h.length });
  }

  if (pathname === '/api/video-links/history' && method === 'GET') {
    return desktopVlJson(desktopVlReadHistory(rootFull));
  }

  if (pathname === '/api/video-links/history/clear' && method === 'POST') {
    desktopVlWriteHistory([]);
    return desktopVlJson({ ok: true });
  }

  if (pathname === '/api/video-links/gallery' && method === 'GET') {
    return desktopVlJson(desktopVlReadGallery(rootFull));
  }

  if (pathname === '/api/video-links/gallery' && method === 'POST') {
    const patch = await request.json().catch(() => ({}));
    const current = desktopVlReadGallery(rootFull);
    if (typeof patch.title === 'string' && patch.title.trim()) current.title = patch.title.trim().slice(0, 120);
    if (typeof patch.subtitle === 'string') current.subtitle = patch.subtitle.trim().slice(0, 240);
    if (typeof patch.whatsapp === 'string') current.whatsapp = patch.whatsapp.replace(/[^\d+]/g, '').slice(0, 20);
    if (typeof patch.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(patch.accent.trim())) current.accent = patch.accent.trim().toLowerCase();
    if (typeof patch.permanentBaseUrl === 'string') {
      const nextBase = desktopVlNormalizeBaseUrl(patch.permanentBaseUrl);
      if (nextBase) current.permanentBaseUrl = nextBase;
      else delete current.permanentBaseUrl;
    }
    if (Array.isArray(patch.categories)) current.categories = patch.categories;
    return desktopVlJson(desktopVlWriteGallery(current));
  }

  if (pathname === '/api/video-links/gallery/add' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const link = typeof body.link === 'string' ? body.link.trim() : '';
    if (!desktopVlSafeHttpUrl(link)) {
      return desktopVlJson({ error: 'رابط الفيديو غير صالح (يجب أن يبدأ بـ http أو https).' }, 400);
    }
    const current = desktopVlReadGallery(rootFull);
    const validIds = new Set(current.categories.map((c) => c.id));
    const thumb = typeof body.thumb === 'string' && desktopVlSafeHttpUrl(body.thumb) ? body.thumb.trim() : undefined;
    const video = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 160) : 'فيديو',
      link,
      size: Number.isFinite(Number(body.size)) ? Math.max(0, Number(body.size)) : 0,
      category: typeof body.category === 'string' && validIds.has(body.category) ? body.category : 'all',
      date: new Date().toISOString(),
    };
    if (thumb) video.thumb = thumb;
    current.videos.unshift(video);
    desktopVlWriteGallery(current);
    return desktopVlJson(video);
  }

  if (pathname === '/api/video-links/gallery/generate-thumbs' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const userhash = String(request.headers.get('x-catbox-userhash') || body.userhash || '').trim().slice(0, 120);
    const reqLimit = Number.parseInt(String(body.limit || '12'), 10);
    const batchLimit = Number.isFinite(reqLimit) ? Math.min(18, Math.max(1, reqLimit)) : 12;
    const current = desktopVlReadGallery(rootFull);
    const pending = current.videos.filter((v) => !v.thumb && desktopVlSafeHttpUrl(v.link) && !desktopVlIsArchive(v.name) && !desktopVlIsArchive(v.link) && !desktopVlIsDirectAsset(v.name) && !desktopVlIsDirectAsset(v.link));
    const batch = pending.slice(0, batchLimit);
    let updatedCount = 0;
    for (const vid of batch) {
      try {
        const jpgPath = await desktopVlExtractThumbForUrl(vid.link);
        const buf = await fs.promises.readFile(jpgPath);
        if (buf.length > 0) {
          const up = await desktopVlUploadVideo(buf, desktopVlSanitizeFilename(vid.name, 'gift').replace(/\.[^.]+$/, '') + '_cover.jpg', 'image/jpeg', userhash);
          if (desktopVlSafeHttpUrl(up.link)) {
            vid.thumb = up.link;
            updatedCount++;
          }
        }
      } catch {}
    }
    if (updatedCount > 0) {
      desktopVlWriteGallery(current);
    }
    return desktopVlJson({
      ok: true,
      updatedCount,
      remainingCount: Math.max(0, pending.length - batch.length),
      gallery: desktopVlReadGallery(rootFull),
    });
  }

  if (pathname === '/api/video-links/gallery/remove' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const targetId = typeof body.id === 'string' ? body.id.trim() : '';
    const current = desktopVlReadGallery(rootFull);
    current.videos = current.videos.filter((v) => v.id !== targetId);
    desktopVlWriteGallery(current);
    return desktopVlJson({ ok: true });
  }

  if (pathname === '/api/video-links/gallery/clear' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const cat = typeof body.category === 'string' ? body.category.trim() : 'all';
    const current = desktopVlReadGallery(rootFull);
    if (!cat || cat === 'all') {
      current.videos = [];
    } else {
      current.videos = current.videos.filter((v) => v.category !== cat);
    }
    const saved = desktopVlWriteGallery(current);
    return desktopVlJson({ ok: true, gallery: saved });
  }

  if (pathname === '/api/video-links/gallery/move' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const targetId = typeof body.id === 'string' ? body.id.trim() : '';
    const targetCat = typeof body.category === 'string' ? body.category.trim() : '';
    const current = desktopVlReadGallery(rootFull);
    const vid = current.videos.find((v) => v.id === targetId);
    if (!vid) return desktopVlJson({ error: 'الفيديو غير موجود في المعرض.' }, 404);
    if (!current.categories.some((c) => c.id === targetCat)) return desktopVlJson({ error: 'التصنيف غير موجود.' }, 400);
    vid.category = targetCat;
    desktopVlWriteGallery(current);
    return desktopVlJson({ ok: true });
  }

  if (pathname === '/api/video-links/gallery/publish' && method === 'POST') {
    const current = desktopVlReadGallery(rootFull);
    const publicId = current.publicId && /^[a-zA-Z0-9_-]{4,64}$/.test(current.publicId)
      ? current.publicId
      : ('mt_' + crypto.randomBytes(4).toString('hex'));
    const signature = desktopVlContentSignature(current);
    const html = desktopVlRenderGalleryHtml(current);
    try {
      const deployed = await desktopVlPublishToShipPage(html);
      current.publicId = publicId;
      current.publicUrl = deployed.url;
      current.publicSignature = signature;
      current.publicUpdatedAt = new Date().toISOString();
      if (deployed.expiresAt) current.publicExpiresAt = deployed.expiresAt;
      else delete current.publicExpiresAt;
      const saved = desktopVlWriteGallery(current);
      return desktopVlJson({ ok: true, publicId, publicUrl: deployed.url, publicExpiresAt: deployed.expiresAt, provider: 'ship', gallery: saved });
    } catch (err) {
      return desktopVlJson({ error: err && err.message ? err.message : 'تعذر نشر رابط المعرض المباشر، تأكد من الاتصال بالإنترنت.' }, 502);
    }
  }

  if (pathname === '/api/video-links/gallery/export' && method === 'GET') {
    const html = desktopVlRenderGalleryHtml(desktopVlReadGallery(rootFull));
    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': 'attachment; filename="gallery.html"',
        'Cache-Control': 'no-store',
      },
    });
  }

  if (pathname.startsWith('/api/video-links/temp-download/') && method === 'GET') {
    const token = pathname.slice('/api/video-links/temp-download/'.length).trim();
    const item = desktopVlTempDownloads.get(token);
    if (!item || !fs.existsSync(item.filePath)) {
      return new Response('Compressed file expired', { status: 404 });
    }
    const buf = await fs.promises.readFile(item.filePath);
    return new Response(buf, {
      status: 200,
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Disposition': 'attachment; filename="' + desktopVlSanitizeFilename(item.filename, 'compressed.mp4') + '"',
        'Cache-Control': 'no-store',
      },
    });
  }

  if (pathname === '/api/video-links/progress' && method === 'GET') {
    const uploadId = String(parsed.searchParams.get('uploadId') || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(uploadId)) {
      return desktopVlJson({ error: 'معرّف الرفع غير صالح.' }, 400);
    }
    const st = desktopVlUploadProgressMap.get(uploadId);
    if (!st) {
      return desktopVlJson({ ok: true, stage: 'preparing', uploadedBytes: 0, totalBytes: 0, pct: 0 });
    }
    return desktopVlJson(Object.assign({ ok: true }, st));
  }

  if (pathname === '/api/video-links/chunk' && method === 'POST') {
    const uploadId = String(parsed.searchParams.get('uploadId') || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(uploadId)) {
      return desktopVlJson({ error: 'معرّف الرفع غير صالح.' }, 400);
    }
    const idx = Number.parseInt(parsed.searchParams.get('index') || '0', 10);
    const ab = await request.arrayBuffer();
    const buf = Buffer.from(ab);
    if (!buf.length) return desktopVlJson({ error: 'الجزء المرفوع فارغ.' }, 400);

    const tmpRoot = path.resolve(desktopVlTmpDir());
    const partPath = path.resolve(tmpRoot, uploadId + '.part');
    if (!partPath.startsWith(tmpRoot + path.sep)) {
      return desktopVlJson({ error: 'مسار غير مسموح به.' }, 403);
    }
    if (idx === 0 && fs.existsSync(partPath)) {
      try { fs.unlinkSync(partPath); } catch {}
    }
    fs.appendFileSync(partPath, buf);
    const curSize = fs.existsSync(partPath) ? fs.statSync(partPath).size : buf.length;
    return desktopVlJson({ ok: true, receivedBytes: curSize });
  }

  if (pathname === '/api/video-links/process' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const uploadId = String(body.uploadId || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(uploadId)) {
      return desktopVlJson({ error: 'معرّف الرفع غير صالح.' }, 400);
    }
    const tmpDir = path.resolve(desktopVlTmpDir());
    const partPath = path.resolve(tmpDir, uploadId + '.part');
    if (!partPath.startsWith(tmpDir + path.sep)) {
      return desktopVlJson({ error: 'مسار غير مسموح به.' }, 403);
    }
    if (!fs.existsSync(partPath)) {
      return desktopVlJson({ error: 'ملف الرفع المؤقت غير موجود.' }, 404);
    }
    const safeName = desktopVlSanitizeFilename(body.name, 'video.mp4');
    const mime = typeof body.mime === 'string' && body.mime.trim() ? body.mime.trim() : 'video/mp4';
    const mode = body.mode === 'upload-only' || body.mode === 'compress-only' ? body.mode : 'compress-upload';
    const hostMode = (body.hostMode === 'catbox' || body.hostMode === 'server') ? body.hostMode : 'auto';
    const maxw = Math.min(1920, Math.max(320, Number.parseInt(String(body.maxw || '720'), 10) || 720));
    const crf = Math.min(35, Math.max(16, Number.parseInt(String(body.crf || '29'), 10) || 29));
    const userhash = String(request.headers.get('x-catbox-userhash') || body.userhash || '').trim().slice(0, 120);

    const isArchive = desktopVlIsArchive(safeName);
    const isDirectAsset = desktopVlIsDirectAsset(safeName);
    if ((isArchive || isDirectAsset) && mode === 'compress-only') {
      try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath); } catch {}
      return desktopVlJson({ error: 'هذا الملف يتم رفعه كرابط مباشر ولا يحتاج لضغط فيديو.' }, 400);
    }

    const ext = desktopVlSafeExt(safeName);
    const inFile = path.join(tmpDir, uploadId + '-in' + ext);
    const outFile = path.join(tmpDir, uploadId + '-out.mp4');
    const outFile2 = path.join(tmpDir, uploadId + '-out2.mp4');

    try {
      fs.renameSync(partPath, inFile);
      const originalSize = fs.statSync(inFile).size;
      let finalFile = inFile;
      let finalName = safeName;

      if (!isArchive && !isDirectAsset && (mode === 'compress-upload' || mode === 'compress-only')) {
        desktopVlUploadProgressMap.set(uploadId, {
          stage: 'compressing',
          uploadedBytes: 0,
          totalBytes: originalSize,
          pct: 0,
          updatedAt: Date.now(),
        });
        try {
          await desktopVlCompressFfmpeg(inFile, outFile, maxw, crf);
          const compSize = fs.existsSync(outFile) ? fs.statSync(outFile).size : 0;
          if (compSize > 0 && (compSize < originalSize || ext !== '.mp4')) {
            finalFile = outFile;
            if (!finalName.toLowerCase().endsWith('.mp4')) {
              finalName = finalName.replace(/\.[^.]+$/, '') + '.mp4';
            }
          }
          const firstPassSize = fs.statSync(finalFile).size;
          if (mode === 'compress-upload' && hostMode !== 'server' && firstPassSize > DESKTOP_VL_CATBOX_MAX_BYTES) {
            const tightMaxw = Math.min(maxw, 540);
            const tightCrf = Math.max(crf, 33);
            await desktopVlCompressFfmpeg(inFile, outFile2, tightMaxw, tightCrf).catch(() => {});
            const tightSize = fs.existsSync(outFile2) ? fs.statSync(outFile2).size : 0;
            if (tightSize > 0 && tightSize < firstPassSize) {
              finalFile = outFile2;
              if (!finalName.toLowerCase().endsWith('.mp4')) {
                finalName = finalName.replace(/\.[^.]+$/, '') + '.mp4';
              }
            }
          }
        } catch (compErr) {
          if (mode === 'compress-only') throw compErr;
        }
      }

      const finalSize = fs.statSync(finalFile).size;
      if (mode === 'compress-only') {
        const dlToken = crypto.randomBytes(12).toString('hex');
        const savedTemp = path.join(tmpDir, 'dl_' + dlToken + '.mp4');
        fs.copyFileSync(finalFile, savedTemp);
        desktopVlTempDownloads.set(dlToken, {
          filePath: savedTemp,
          filename: finalName.toLowerCase().endsWith('.mp4') ? finalName : (finalName.replace(/\.[^.]+$/, '') + '.mp4'),
        });
        return desktopVlJson({
          ok: true,
          originalSize,
          finalSize,
          downloadUrl: '/api/video-links/temp-download/' + dlToken,
        });
      }

      const effectiveMime = desktopVlMimeForName(finalName, mime);
      desktopVlUploadProgressMap.set(uploadId, {
        stage: 'uploading',
        uploadedBytes: 0,
        totalBytes: finalSize,
        pct: 0,
        updatedAt: Date.now(),
      });
      const updateUploadProg = (prov, uploadedBytes, totalBytes) => {
        const pct = totalBytes > 0 ? Math.min(99, Math.round((uploadedBytes / totalBytes) * 100)) : 0;
        desktopVlUploadProgressMap.set(uploadId, {
          stage: 'uploading',
          provider: prov,
          uploadedBytes,
          totalBytes,
          pct,
          updatedAt: Date.now(),
        });
      };

      const currentGallery = desktopVlReadGallery(rootFull);
      const remoteServerOrigin =
        desktopVlNormalizeBaseUrl(body.serverBaseUrl) ||
        desktopVlNormalizeBaseUrl(currentGallery && currentGallery.permanentBaseUrl) ||
        desktopVlNormalizeBaseUrl(DESKTOP_CONFIG && DESKTOP_CONFIG.serverBaseUrl);

      let finalLink = '';
      let finalProvider = 'catbox';
      let finalBackupUrl;
      let finalIsPermanent = false;
      let thumbLink;

      if (hostMode === 'server' && remoteServerOrigin) {
        const remoteRes = await desktopVlUploadToRemoteServer(
          remoteServerOrigin,
          finalFile,
          finalSize,
          finalName,
          effectiveMime,
          userhash,
          updateUploadProg
        ).catch(() => null);
        if (remoteRes && desktopVlSafeHttpUrl(remoteRes.link)) {
          finalLink = remoteRes.link;
          finalProvider = remoteRes.provider || 'server';
          finalBackupUrl = remoteRes.backupUrl;
          finalIsPermanent = Boolean(remoteRes.isPermanent || remoteRes.backupUrl);
          thumbLink = remoteRes.thumb;
        }
      }

      if (!finalLink) {
        let thumbPromise = Promise.resolve(undefined);
        const thumbPath = path.join(tmpDir, uploadId + '-thumb.jpg');
        if (!isArchive && !isDirectAsset) {
          thumbPromise = (async () => {
            try {
              await desktopVlExtractThumbFfmpeg(finalFile, thumbPath);
              const tBuf = await fs.promises.readFile(thumbPath);
              if (!tBuf.length) return undefined;
              const tUp = await desktopVlUploadVideo(tBuf, finalName.replace(/\.[^.]+$/, '') + '_cover.jpg', 'image/jpeg', userhash);
              return tUp.link;
            } catch {
              return undefined;
            } finally {
              try { if (fs.existsSync(thumbPath)) fs.unlinkSync(thumbPath); } catch {}
            }
          })();
        }
        const [uploaded, genThumb] = await Promise.all([
          desktopVlUploadFile(finalFile, finalName, effectiveMime, userhash, updateUploadProg),
          thumbPromise,
        ]);
        finalLink = uploaded.link;
        finalProvider = uploaded.provider;
        finalBackupUrl = uploaded.link;
        finalIsPermanent = uploaded.provider === 'catbox' || uploaded.provider === 'pomf';
        thumbLink = genThumb;
      }

      await desktopVlSeedPersistentAssetCache(finalLink, finalFile, effectiveMime);

      desktopVlUploadProgressMap.set(uploadId, {
        stage: 'done',
        provider: finalProvider,
        uploadedBytes: finalSize,
        totalBytes: finalSize,
        pct: 100,
        updatedAt: Date.now(),
      });
      const entry = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        name: finalName,
        size: finalSize,
        link: finalLink,
        date: new Date().toISOString(),
      };
      if (thumbLink) entry.thumb = thumbLink;
      const hist = desktopVlReadHistory(rootFull);
      hist.unshift(entry);
      desktopVlWriteHistory(hist);
      return desktopVlJson({
        ok: true,
        entry,
        originalSize,
        finalSize,
        provider: finalProvider,
        ...(finalBackupUrl ? { backupUrl: finalBackupUrl } : {}),
        isPermanent: finalIsPermanent,
        ...(thumbLink ? { thumb: thumbLink } : {}),
      });
    } catch (err) {
      desktopVlUploadProgressMap.set(uploadId, {
        stage: 'error',
        uploadedBytes: 0,
        totalBytes: 0,
        pct: 0,
        updatedAt: Date.now(),
      });
      return desktopVlJson({ error: err && err.message ? err.message : 'فشلت معالجة أو رفع الفيديو في نسخة الويندوز.' }, 502);
    } finally {
      setTimeout(() => desktopVlUploadProgressMap.delete(uploadId), 15000);
      try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath); } catch {}
      try { if (fs.existsSync(inFile)) fs.unlinkSync(inFile); } catch {}
      try { if (fs.existsSync(outFile)) fs.unlinkSync(outFile); } catch {}
      try { if (fs.existsSync(outFile2)) fs.unlinkSync(outFile2); } catch {}
    }
  }

  return null;
}
`;
}

/**
 * Generates the embedded browser-free Electron main.cjs placed inside
 * `<InstallDir>/resources/app/electron/main.cjs`.
 * Uses native `app://motiontools/` protocol (zero http://127.0.0.1 server),
 * embeds its own private Chromium engine inside `<AppName>.exe` (zero Edge/Chrome
 * dependency), and strictly blocks all external browser links.
 */
export function generateEmbeddedElectronMainCjs(opts: {
  brandTitle: string;
  appName: string;
  version: string;
  appId: string;
}): string {
  const cfgJson = JSON.stringify({
    appName: sanitizeWindowsAppName(opts.appName, 'MotionTools'),
    brandTitle: sanitizeWindowsAppName(opts.brandTitle, 'Ahmed Pro SVGA'),
    version: sanitizeWindowsVersion(opts.version, WINDOWS_APP_VERSION),
    appId: opts.appId,
    browserFree: true,
  });

  return `// Standalone Native Windows Desktop App Entry Point (100% Browser-Free)
// Zero dependency on Edge/Chrome/Firefox and zero external browser links.
const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session, shell } = require('electron');
const fs = require('fs');
const https = require('https');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');

const APP_SCHEME = 'app';
const APP_HOST = 'motiontools';
const APP_ORIGIN = APP_SCHEME + '://' + APP_HOST;
const DEFAULT_DESKTOP_CONFIG = ${cfgJson};

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.apng': 'image/png',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.svga': 'application/octet-stream',
  '.vap': 'video/mp4',
  '.yyeva': 'video/mp4',
  '.pag': 'application/octet-stream',
  '.lottie': 'application/zip',
  '.dotlottie': 'application/zip',
  '.zip': 'application/zip',
  '.motiontools': 'application/octet-stream',
};

const SUPPORTED_OPEN_EXTS = new Set([
  ${WINDOWS_OPEN_WITH_EXTENSIONS.map((e) => `'${e}'`).join(', ')}
]);

let mainWindow = null;
const openedFileTokens = new Map();
let pendingOpenPayload = null;

function loadDesktopConfig() {
  const candidates = [
    path.join(__dirname, '..', 'desktop-config.json'),
    path.join(app.getAppPath(), 'desktop-config.json'),
    path.join(path.dirname(process.execPath), 'desktop-config.json'),
  ];
  for (const cfgPath of candidates) {
    try {
      if (cfgPath && fs.existsSync(cfgPath)) {
        return Object.assign({}, DEFAULT_DESKTOP_CONFIG, JSON.parse(fs.readFileSync(cfgPath, 'utf-8')));
      }
    } catch (_) {}
  }
  return DEFAULT_DESKTOP_CONFIG;
}

const DESKTOP_CONFIG = loadDesktopConfig();

try { app.setName(String(DESKTOP_CONFIG.appName || 'MotionTools')); } catch (_) {}
if (process.platform === 'win32' && DESKTOP_CONFIG.appId) {
  try { app.setAppUserModelId(String(DESKTOP_CONFIG.appId)); } catch (_) {}
}

function configurePersistentDesktopStorage() {
  try {
    const baseAppData = app.getPath('appData');
    const safeFolder = String(DESKTOP_CONFIG.appName || 'MotionTools')
      .replace(/[<>:"/\\\\|?*]/g, ' ')
      .replace(/[\\u0000-\\u001f]+/g, '')
      .trim() || 'MotionTools';
    const persistentUserDir = path.join(baseAppData, safeFolder);
    const persistentCacheDir = path.join(persistentUserDir, 'ChromiumDiskCache');
    fs.mkdirSync(persistentUserDir, { recursive: true });
    fs.mkdirSync(persistentCacheDir, { recursive: true });
    app.setPath('userData', persistentUserDir);
    app.setPath('cache', persistentCacheDir);
    app.commandLine.appendSwitch('disk-cache-dir', persistentCacheDir);
    app.commandLine.appendSwitch('disk-cache-size', String(1536 * 1024 * 1024));
    app.commandLine.appendSwitch('media-cache-size', String(1024 * 1024 * 1024));
    app.commandLine.appendSwitch('enable-gpu-rasterization');
    app.commandLine.appendSwitch('enable-gpu-compositing');
    app.commandLine.appendSwitch('ignore-gpu-blocklist');
    app.commandLine.appendSwitch('enable-zero-copy');
    app.commandLine.appendSwitch('enable-accelerated-2d-canvas');
    app.commandLine.appendSwitch('enable-accelerated-mjpeg-decode');
    app.commandLine.appendSwitch('enable-parallel-downloading');
    app.commandLine.appendSwitch('enable-features', 'CanvasOopRasterization');
    app.commandLine.appendSwitch('force_high_performance_gpu');
    app.commandLine.appendSwitch('js-flags', '--max-old-space-size=4096');
  } catch (_) {}
}
configurePersistentDesktopStorage();

function extractSupportedFileFromArgv(argv) {
  if (!Array.isArray(argv)) return null;
  for (let i = 1; i < argv.length; i++) {
    const raw = argv[i];
    if (!raw || raw.startsWith('-')) continue;
    const cleaned = raw.replace(/^"+|"+$/g, '');
    const ext = path.extname(cleaned).toLowerCase();
    if (!SUPPORTED_OPEN_EXTS.has(ext)) continue;
    try {
      if (fs.existsSync(cleaned) && fs.statSync(cleaned).isFile()) return cleaned;
    } catch (_) {}
  }
  return null;
}

function bringMainWindowToFront() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.setAlwaysOnTop(true);
    mainWindow.moveTop();
    mainWindow.focus();
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setAlwaysOnTop(false);
    }, 180);
  } catch (_) {}
}

function registerExternalFileForRenderer(filePath) {
  if (!filePath) return null;
  try {
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return null;
    const token = crypto.randomBytes(12).toString('hex');
    const fileName = path.basename(filePath);
    openedFileTokens.set(token, { filePath, fileName });
    if (openedFileTokens.size > 30) {
      const oldestKey = openedFileTokens.keys().next().value;
      if (oldestKey) openedFileTokens.delete(oldestKey);
    }
    const payload = { token, fileName };
    pendingOpenPayload = payload;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('os-open-file', payload);
      bringMainWindowToFront();
    }
    return payload;
  } catch (_) {
    return null;
  }
}

function resolveDistDir() {
  const candidates = [
    path.join(__dirname, '..', 'dist'),
    path.join(app.getAppPath(), 'dist'),
    path.join(process.resourcesPath || '', 'app', 'dist'),
    path.join(process.resourcesPath || '', 'dist'),
  ];
  for (const dir of candidates) {
    if (dir && fs.existsSync(path.join(dir, 'index.html'))) return dir;
  }
  return path.join(__dirname, '..', 'dist');
}

function resolveAppIcon(distDir) {
  const candidates = [
    path.join(path.dirname(process.execPath), 'app-icon.ico'),
    path.join(__dirname, '..', 'app-icon.ico'),
    path.join(distDir, 'favicon.ico'),
    path.join(distDir, 'desktop-app-logo.png'),
    path.join(distDir, 'pwa-512x512.png'),
    path.join(distDir, 'logo.png'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return undefined;
}

${generateEmbeddedDesktopVideoLinksRuntimeJs()}
${generateEmbeddedDesktopVideoDownloaderRuntimeJs()}

function registerNativeAppProtocol(distDir) {
  const rootFull = path.resolve(distDir);
  const resolvedPathCache = new Map();
  const staticFileCache = new Map();
  const MAX_CACHE_BYTES = 64 * 1024 * 1024;
  const MAX_CACHE_ENTRY_BYTES = 4 * 1024 * 1024;
  let cachedBytes = 0;

  async function statFileIfExists(p) {
    try {
      const s = await fs.promises.stat(p);
      return s.isFile() ? s : null;
    } catch (_) {
      return null;
    }
  }

  async function statDirIfExists(p) {
    try {
      const s = await fs.promises.stat(p);
      return s.isDirectory() ? s : null;
    } catch (_) {
      return null;
    }
  }

  function getCachedBuffer(filePath) {
    const entry = staticFileCache.get(filePath);
    if (!entry) return null;
    staticFileCache.delete(filePath);
    staticFileCache.set(filePath, entry);
    return entry;
  }

  function setCachedBuffer(filePath, buf, mime, cacheControl) {
    if (!buf || buf.length === 0 || buf.length > MAX_CACHE_ENTRY_BYTES) return;
    if (staticFileCache.has(filePath)) {
      cachedBytes -= staticFileCache.get(filePath).buf.length;
      staticFileCache.delete(filePath);
    }
    while (cachedBytes + buf.length > MAX_CACHE_BYTES && staticFileCache.size > 0) {
      const oldestKey = staticFileCache.keys().next().value;
      const oldest = staticFileCache.get(oldestKey);
      staticFileCache.delete(oldestKey);
      if (oldest) cachedBytes -= oldest.buf.length;
    }
    staticFileCache.set(filePath, { buf, mime, cacheControl });
    cachedBytes += buf.length;
  }

  setImmediate(() => {
    const warmTargets = [
      'index.html',
      path.join('svga-studio-pro', 'index.html'),
      path.join('svga-genius', 'index.html'),
    ];
    for (const rel of warmTargets) {
      const full = path.resolve(rootFull, rel);
      if (!full.startsWith(rootFull)) continue;
      fs.promises
        .readFile(full)
        .then((buf) => {
          const ext = path.extname(full).toLowerCase();
          setCachedBuffer(full, buf, MIME_TYPES[ext] || 'text/html; charset=utf-8', 'no-cache');
          resolvedPathCache.set(rel.replace(/\\\\/g, '/'), full);
          if (rel.includes('svga-studio-pro')) {
            const html = buf.toString('utf8');
            const matches = html.match(/(?:\\.\\/)?assets\\/[^"'\\s)>]+\\.(?:js|css)/gi) || [];
            const baseDir = path.dirname(full);
            for (const m of matches.slice(0, 10)) {
              const assetRel = m.replace(/^\\.\\//, '');
              const assetFull = path.resolve(baseDir, assetRel);
              if (!assetFull.startsWith(rootFull)) continue;
              fs.promises
                .readFile(assetFull)
                .then((abuf) => {
                  const aext = path.extname(assetFull).toLowerCase();
                  setCachedBuffer(
                    assetFull,
                    abuf,
                    MIME_TYPES[aext] || 'application/octet-stream',
                    'public, max-age=31536000, immutable'
                  );
                  resolvedPathCache.set(('svga-studio-pro/' + assetRel).replace(/\\\\/g, '/'), assetFull);
                })
                .catch(() => {});
            }
          }
        })
        .catch(() => {});
    }
  });

  protocol.handle(APP_SCHEME, async (request) => {
    try {
      const parsed = new URL(request.url);
      let pathname = decodeURIComponent(parsed.pathname || '/');
      const isApiRoute = pathname.startsWith('/api/');
      const isGalleryRoute =
        pathname === '/g' || pathname === '/gallery' || pathname === '/g/' || pathname === '/gallery/';

      if (isApiRoute || isGalleryRoute) {
        if (pathname === '/api/health') {
          return new Response(
            JSON.stringify({
              status: 'ok',
              runtime: 'electron-native-desktop',
              browserFree: true,
              appId: DESKTOP_CONFIG.appId,
              version: DESKTOP_CONFIG.version,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }
          );
        }

        if (pathname === '/api/ip') {
          return new Response(JSON.stringify({ ip: '127.0.0.1' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
          });
        }

        if (pathname === '/api/open-file') {
          const token = parsed.searchParams.get('token') || '';
          const entry = openedFileTokens.get(token);
          if (!entry || !fs.existsSync(entry.filePath)) {
            return new Response(JSON.stringify({ error: 'File not found' }), {
              status: 404,
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            });
          }
          const ext = path.extname(entry.filePath).toLowerCase();
          const data = await fs.promises.readFile(entry.filePath);
          return new Response(data, {
            status: 200,
            headers: {
              'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
              'X-File-Name': encodeURIComponent(entry.fileName),
              'Access-Control-Expose-Headers': 'X-File-Name',
              'Cache-Control': 'no-store',
            },
          });
        }

        if (pathname === '/api/maintenance/status' || pathname === '/api/maintenance/sync') {
          return new Response(JSON.stringify({ isMaintenanceMode: false, ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
          });
        }

        if (pathname === '/api/version' || pathname === '/api/version/verify') {
          return new Response(
            JSON.stringify({ ok: true, allowed: true, version: DESKTOP_CONFIG.version }),
            { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }
          );
        }

        if (pathname === '/api/pending-file') {
          return new Response(JSON.stringify({ hasFile: false }), {
            status: 200,
            headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
          });
        }

        if (isGalleryRoute || pathname.startsWith('/api/video-links/')) {
          const desktopGalleryRes = await handleDesktopVideoLinksRoute(request, parsed, pathname, rootFull);
          if (desktopGalleryRes) {
            return desktopGalleryRes;
          }
        }

        if (pathname.startsWith('/api/video-downloader/') || pathname.startsWith('/api/munazzil/')) {
          const desktopVdRes = await handleDesktopVideoDownloaderRoute(request, parsed, pathname);
          if (desktopVdRes) {
            return desktopVdRes;
          }
        }

        if (isApiRoute) {
          return new Response(JSON.stringify({ ok: false, offline: true, error: 'Offline desktop mode' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
          });
        }
      }

      if (pathname === '/' || pathname === '') pathname = '/index.html';
      const safeRel = path.normalize(pathname).replace(/^(\\.\\.[/\\\\])+/, '').replace(/^[/\\\\]+/, '');
      const normalizedRelKey = safeRel.replace(/\\\\/g, '/');
      let filePath = resolvedPathCache.get(normalizedRelKey) || null;
      const rangeHeader = request.headers.get('range') || request.headers.get('Range');

      if (filePath && !rangeHeader) {
        const cached = getCachedBuffer(filePath);
        if (cached) {
          return new Response(cached.buf, {
            status: 200,
            headers: {
              'Content-Type': cached.mime,
              'Accept-Ranges': 'bytes',
              'Content-Length': String(cached.buf.length),
              'Cache-Control': cached.cacheControl,
            },
          });
        }
      }

      if (!filePath) {
        filePath = path.resolve(rootFull, safeRel);
        if (!filePath.startsWith(rootFull)) {
          return new Response('Forbidden', { status: 403 });
        }
        let fileStat = await statFileIfExists(filePath);
        if (!fileStat && /^svga-genius[/\\\\]/i.test(safeRel)) {
          const subRel = safeRel.replace(/^svga-genius[/\\\\](?:vendor[/\\\\])?/i, '');
          const sharedCandidate = path.resolve(rootFull, subRel);
          if (sharedCandidate.startsWith(rootFull)) {
            const candidateStat = await statFileIfExists(sharedCandidate);
            if (candidateStat) {
              filePath = sharedCandidate;
              fileStat = candidateStat;
            }
          }
        }
        if (!fileStat && /^svga-studio-pro[/\\\\]icon\\.svg$/i.test(safeRel)) {
          const sharedIcon = path.resolve(rootFull, 'icon.svg');
          const iconStat = await statFileIfExists(sharedIcon);
          if (iconStat) {
            filePath = sharedIcon;
            fileStat = iconStat;
          }
        }
        if (!fileStat && (await statDirIfExists(filePath))) {
          const dirIndex = path.join(filePath, 'index.html');
          const dirIndexStat = await statFileIfExists(dirIndex);
          if (dirIndexStat) {
            filePath = dirIndex;
            fileStat = dirIndexStat;
          }
        }
        if (!fileStat) {
          if (
            /(?:^|\\/)assets\\//i.test(normalizedRelKey) ||
            /\\.(?:js|mjs|cjs|css|wasm|json|png|jpe?g|webp|gif|apng|ico|svg|mp4|webm|mov|mp3|wav|woff2?|ttf|map)$/i.test(normalizedRelKey)
          ) {
            return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
          }
          if (/^svga-studio-pro(?:\\/|$)/i.test(normalizedRelKey)) {
            const studioProIndex = path.join(rootFull, 'svga-studio-pro', 'index.html');
            filePath = (await statFileIfExists(studioProIndex)) ? studioProIndex : path.join(rootFull, 'index.html');
          } else if (/^svga-genius(?:\\/|$)/i.test(normalizedRelKey)) {
            const geniusIndex = path.join(rootFull, 'svga-genius', 'index.html');
            filePath = (await statFileIfExists(geniusIndex)) ? geniusIndex : path.join(rootFull, 'index.html');
          } else if (/^smart-asset-cutter(?:\\/|$)/i.test(normalizedRelKey)) {
            const cutterIndex = path.join(rootFull, 'smart-asset-cutter', 'index.html');
            filePath = (await statFileIfExists(cutterIndex)) ? cutterIndex : path.join(rootFull, 'index.html');
          } else {
            filePath = path.join(rootFull, 'index.html');
          }
        }
        if (resolvedPathCache.size > 4096) resolvedPathCache.clear();
        resolvedPathCache.set(normalizedRelKey, filePath);
      }

      const ext = path.extname(filePath).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      const isImmutable =
        ext !== '.html' &&
        (/(?:^|\\/)assets\\//i.test(normalizedRelKey) ||
          /\\.(?:js|mjs|cjs|css|wasm|woff2?|ttf|png|jpe?g|webp|svg|ico)$/i.test(ext));
      const cacheControl =
        ext === '.html' ? 'no-cache' : isImmutable ? 'public, max-age=31536000, immutable' : 'public, max-age=31536000';

      if (!rangeHeader) {
        const cached = getCachedBuffer(filePath);
        if (cached) {
          return new Response(cached.buf, {
            status: 200,
            headers: {
              'Content-Type': cached.mime,
              'Accept-Ranges': 'bytes',
              'Content-Length': String(cached.buf.length),
              'Cache-Control': cached.cacheControl,
            },
          });
        }
      }

      const stat = await fs.promises.stat(filePath);
      const totalSize = stat.size;

      if (rangeHeader && totalSize > 0) {
        const match = /^bytes=(\\d*)-(\\d*)$/i.exec(rangeHeader.trim());
        if (match) {
          const start = match[1] ? parseInt(match[1], 10) : 0;
          const end = match[2] ? Math.min(totalSize - 1, parseInt(match[2], 10)) : totalSize - 1;
          if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end && start < totalSize) {
            const chunkLen = end - start + 1;
            const handle = await fs.promises.open(filePath, 'r');
            const buf = Buffer.allocUnsafe(chunkLen);
            await handle.read(buf, 0, chunkLen, start);
            await handle.close();
            return new Response(buf, {
              status: 206,
              headers: {
                'Content-Type': mime,
                'Content-Range': 'bytes ' + start + '-' + end + '/' + totalSize,
                'Accept-Ranges': 'bytes',
                'Content-Length': String(chunkLen),
                'Cache-Control': cacheControl,
              },
            });
          }
        }
      }

      const data = await fs.promises.readFile(filePath);
      setCachedBuffer(filePath, data, mime, cacheControl);
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': mime,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(data.length),
          'Cache-Control': cacheControl,
        },
      });
    } catch (_) {
      return new Response('Internal app error', { status: 500 });
    }
  });
}

const activeDownloadPaths = new Set();
const recentDownloads = [];
const MAX_RECENT_DOWNLOADS = 30;

function recordAndEmitDownloadUpdate(payload) {
  const existingIdx = recentDownloads.findIndex((d) => d.id === payload.id);
  if (existingIdx >= 0) {
    recentDownloads[existingIdx] = Object.assign({}, recentDownloads[existingIdx], payload);
  } else {
    recentDownloads.unshift(payload);
    if (recentDownloads.length > MAX_RECENT_DOWNLOADS) {
      recentDownloads.length = MAX_RECENT_DOWNLOADS;
    }
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send('desktop-download-update', payload);
    } catch (_) {}
  }
}

function sanitizeDownloadFilename(rawName) {
  const base = path.basename(String(rawName || '').trim()) || ('export_' + Date.now());
  const cleaned = base.replace(/[<>:"/\\\\|?*\\x00-\\x1f]/g, '_').trim();
  return cleaned || ('export_' + Date.now());
}

function getUniqueDownloadPath(downloadsDir, filename) {
  const safeName = sanitizeDownloadFilename(filename);
  const ext = path.extname(safeName);
  const stem = ext ? safeName.slice(0, -ext.length) : safeName;
  let candidate = path.join(downloadsDir, safeName);
  let counter = 1;
  while (fs.existsSync(candidate) || activeDownloadPaths.has(candidate.toLowerCase())) {
    candidate = path.join(downloadsDir, stem + ' (' + counter + ')' + ext);
    counter++;
  }
  activeDownloadPaths.add(candidate.toLowerCase());
  return candidate;
}

const configuredDownloadSessions = new WeakSet();

function attachSilentAutoDownloadHandler(sess) {
  if (!sess || configuredDownloadSessions.has(sess)) return;
  configuredDownloadSessions.add(sess);

  sess.on('will-download', (_event, item) => {
    try {
      const downloadsDir = app.getPath('downloads');
      if (!fs.existsSync(downloadsDir)) {
        fs.mkdirSync(downloadsDir, { recursive: true });
      }
      const savePath = getUniqueDownloadPath(downloadsDir, item.getFilename());
      const fileName = path.basename(savePath);
      const downloadId = 'dl_' + Date.now() + '_' + crypto.randomBytes(4).toString('hex');
      item.setSavePath(savePath);

      recordAndEmitDownloadUpdate({
        id: downloadId,
        fileName,
        savePath,
        receivedBytes: item.getReceivedBytes() || 0,
        totalBytes: item.getTotalBytes() || 0,
        state: 'progressing',
        timestamp: Date.now(),
      });

      let lastEmit = 0;
      item.on('updated', (_ev, state) => {
        const now = Date.now();
        if (now - lastEmit < 140 && state === 'progressing') return;
        lastEmit = now;
        recordAndEmitDownloadUpdate({
          id: downloadId,
          fileName,
          savePath,
          receivedBytes: item.getReceivedBytes() || 0,
          totalBytes: item.getTotalBytes() || 0,
          state: state === 'interrupted' ? 'interrupted' : 'progressing',
          timestamp: now,
        });
      });

      item.once('done', (_ev, state) => {
        activeDownloadPaths.delete(savePath.toLowerCase());
        let finalBytes = item.getReceivedBytes() || item.getTotalBytes() || 0;
        try {
          if (fs.existsSync(savePath)) {
            finalBytes = fs.statSync(savePath).size;
          }
        } catch (_) {}
        recordAndEmitDownloadUpdate({
          id: downloadId,
          fileName,
          savePath,
          receivedBytes: finalBytes,
          totalBytes: finalBytes,
          state: state === 'completed' ? 'completed' : 'interrupted',
          timestamp: Date.now(),
        });
      });
    } catch (_) {}
  });
}

function attachStrictNoBrowserGuards(contents) {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (event, navUrl) => {
    if (
      !navUrl.startsWith(APP_ORIGIN + '/') &&
      navUrl !== APP_ORIGIN &&
      !navUrl.startsWith('blob:') &&
      !navUrl.startsWith('data:')
    ) {
      event.preventDefault();
    }
  });
}

async function createMainWindow() {
  const distDir = resolveDistDir();
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    dialog.showErrorBox('App Missing', 'Application files (dist/index.html) are missing.');
    app.quit();
    return;
  }
  registerNativeAppProtocol(distDir);

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#07070a',
    title: DESKTOP_CONFIG.brandTitle + ' · ' + DESKTOP_CONFIG.appName + ' v' + DESKTOP_CONFIG.version,
    icon: resolveAppIcon(distDir),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
      spellcheck: false,
      backgroundThrottling: true,
    },
  });

  Menu.setApplicationMenu(null);
  attachStrictNoBrowserGuards(mainWindow.webContents);

  let windowShown = false;
  const showWindowSafely = () => {
    if (windowShown || !mainWindow || mainWindow.isDestroyed()) return;
    windowShown = true;
    mainWindow.maximize();
    mainWindow.show();
  };
  const showFallbackTimer = setTimeout(showWindowSafely, 1400);
  mainWindow.once('ready-to-show', () => {
    clearTimeout(showFallbackTimer);
    showWindowSafely();
  });
  mainWindow.webContents.once('did-finish-load', () => {
    clearTimeout(showFallbackTimer);
    showWindowSafely();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const initialFile = extractSupportedFileFromArgv(process.argv);
  const initialPayload = initialFile ? registerExternalFileForRenderer(initialFile) : null;
  const targetUrl = initialPayload
    ? APP_ORIGIN + '/index.html?openFileToken=' + encodeURIComponent(initialPayload.token)
    : APP_ORIGIN + '/index.html';

  await mainWindow.loadURL(targetUrl);
}

ipcMain.handle('get-pending-open-file', () => {
  const current = pendingOpenPayload;
  pendingOpenPayload = null;
  return current;
});

ipcMain.handle('read-open-file', async (_event, token) => {
  const entry = openedFileTokens.get(String(token || ''));
  if (!entry || !fs.existsSync(entry.filePath)) return null;
  try {
    const buf = await fs.promises.readFile(entry.filePath);
    const ext = path.extname(entry.filePath).toLowerCase();
    return {
      fileName: entry.fileName,
      mimeType: MIME_TYPES[ext] || 'application/octet-stream',
      bytes: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    };
  } catch (_) {
    return null;
  }
});

ipcMain.handle('get-recent-downloads', () => {
  return recentDownloads.slice();
});

ipcMain.handle('open-downloaded-file', async (_event, targetPath) => {
  const cleanPath = String(targetPath || '').trim();
  if (!cleanPath || !fs.existsSync(cleanPath)) return { ok: false, error: 'File not found' };
  try {
    const errMsg = await shell.openPath(cleanPath);
    return { ok: !errMsg, error: errMsg || '' };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

ipcMain.handle('show-downloaded-in-folder', (_event, targetPath) => {
  const cleanPath = String(targetPath || '').trim();
  if (!cleanPath || !fs.existsSync(cleanPath)) {
    try {
      const downloadsDir = app.getPath('downloads');
      shell.openPath(downloadsDir);
      return { ok: true };
    } catch (_) {
      return { ok: false };
    }
  }
  try {
    shell.showItemInFolder(cleanPath);
    return { ok: true };
  } catch (_) {
    return { ok: false };
  }
});

ipcMain.handle('open-downloads-folder', async () => {
  try {
    const downloadsDir = app.getPath('downloads');
    const errMsg = await shell.openPath(downloadsDir);
    return { ok: !errMsg, error: errMsg || '' };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

function desktopGiftFinderCacheDir() {
  const dir = path.join(desktopVlDataDir(), 'gift_finder_cache');
  try { fs.mkdirSync(dir, { recursive: true }); } catch {}
  return dir;
}

function desktopHashCacheKey(rawKey) {
  return crypto.createHash('sha256').update(String(rawKey || '')).digest('hex');
}

function desktopToNodeBuffer(bytes) {
  if (!bytes) return null;
  if (Buffer.isBuffer(bytes)) return bytes;
  if (ArrayBuffer.isView(bytes)) {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  if (bytes instanceof ArrayBuffer) {
    return Buffer.from(bytes);
  }
  return null;
}

async function getDesktopCacheStatsSummary() {
  let httpCacheBytes = 0;
  try {
    if (session.defaultSession && typeof session.defaultSession.getCacheSize === 'function') {
      httpCacheBytes = Number(await session.defaultSession.getCacheSize()) || 0;
    }
  } catch {}
  const persistentRoot = desktopVlPersistentCacheDir();
  const diskMediaStats = desktopMeasureDirStats(persistentRoot);
  const chromiumDiskStats = desktopMeasureDirStats(path.join(desktopVlDataDir(), 'ChromiumDiskCache'));
  const diskHttpBytes = Math.max(httpCacheBytes, chromiumDiskStats.bytes);
  return {
    ok: true,
    persistent: true,
    cacheDir: persistentRoot,
    fileCount: diskMediaStats.files + chromiumDiskStats.files,
    diskCacheBytes: diskMediaStats.bytes,
    persistentCacheBytes: diskMediaStats.bytes,
    httpCacheBytes: diskHttpBytes,
    chromiumCacheBytes: diskHttpBytes,
    tempCacheBytes: 0,
    totalBytes: diskMediaStats.bytes + diskHttpBytes,
  };
}

async function clearDesktopAllCachedData() {
  const before = await getDesktopCacheStatsSummary().catch(() => ({
    totalBytes: 0,
    fileCount: 0,
  }));
  let deletedFiles = 0;
  let freedBytes = 0;

  try {
    await session.defaultSession.clearCache();
  } catch {}
  try {
    if (typeof session.defaultSession.clearCodeCaches === 'function') {
      await session.defaultSession.clearCodeCaches({});
    }
  } catch {}
  try {
    await session.defaultSession.clearStorageData({
      storages: ['cachestorage', 'shadercache', 'serviceworkers'],
    });
  } catch {}

  const persistentRoot = desktopVlPersistentCacheDir();
  const res1 = desktopClearDirContents(persistentRoot);
  deletedFiles += res1.deletedFiles;
  freedBytes += res1.freedBytes;

  const tmpRes = desktopClearDirContents(desktopVlTmpDir(), (name) => {
    return /^(thumb_|stream_|dl_)/.test(name);
  });
  deletedFiles += tmpRes.deletedFiles;
  freedBytes += tmpRes.freedBytes;

  const chromiumDir = path.join(desktopVlDataDir(), 'ChromiumDiskCache');
  const res2 = desktopClearDirContents(chromiumDir);
  deletedFiles += res2.deletedFiles;
  freedBytes += res2.freedBytes;

  desktopVlThumbJobs.clear();
  desktopVlStreamJobs.clear();
  desktopVlAssetCacheJobs.clear();

  desktopVlPersistentCacheDir('thumbs');
  desktopVlPersistentCacheDir('streams');
  desktopVlPersistentCacheDir('assets');
  desktopVlPersistentCacheDir('uploaded_files');

  return {
    ok: true,
    deletedFiles: Math.max(deletedFiles, before.fileCount || 0),
    freedBytes: Math.max(freedBytes, before.totalBytes || 0),
  };
}

ipcMain.handle('get-cache-stats', async () => {
  return await getDesktopCacheStatsSummary();
});

ipcMain.handle('clear-all-cached-data', async () => {
  return await clearDesktopAllCachedData();
});

ipcMain.handle('cache-gift-finder-file', async (_event, payload) => {
  try {
    const itemId = String(payload && payload.itemId ? payload.itemId : '').trim();
    const fileName = String(payload && payload.fileName ? payload.fileName : 'gift.bin').trim();
    const mimeType = String(payload && payload.mimeType ? payload.mimeType : '').trim();
    const buf = desktopToNodeBuffer(payload && payload.bytes);
    if (!itemId || !buf || buf.length <= 0 || buf.length > 260 * 1024 * 1024) {
      return { ok: false };
    }
    const dir = desktopGiftFinderCacheDir();
    const hash = desktopHashCacheKey(itemId);
    const binPath = path.join(dir, hash + '.bin');
    const metaPath = path.join(dir, hash + '.json');
    await fs.promises.writeFile(binPath, buf);
    await fs.promises.writeFile(
      metaPath,
      JSON.stringify({
        itemId,
        fileName,
        mimeType: mimeType || MIME_TYPES[path.extname(fileName).toLowerCase()] || 'application/octet-stream',
        size: buf.length,
        cachedAt: Date.now(),
      }),
      'utf-8'
    );
    return { ok: true, bytes: buf.length };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

ipcMain.handle('cache-gift-finder-file-from-path', async (_event, payload) => {
  try {
    const itemId = String(payload && payload.itemId ? payload.itemId : '').trim();
    const nativePath = String(payload && payload.nativePath ? payload.nativePath : '').trim();
    const fileName = String(payload && payload.fileName ? payload.fileName : path.basename(nativePath || 'gift.bin')).trim();
    const mimeType = String(payload && payload.mimeType ? payload.mimeType : '').trim();
    if (!itemId || !nativePath || !path.isAbsolute(nativePath)) return { ok: false };
    const st = await fs.promises.stat(nativePath).catch(() => null);
    if (!st || !st.isFile() || st.size <= 0 || st.size > 260 * 1024 * 1024) {
      return { ok: false };
    }
    const dir = desktopGiftFinderCacheDir();
    const hash = desktopHashCacheKey(itemId);
    const binPath = path.join(dir, hash + '.bin');
    const metaPath = path.join(dir, hash + '.json');
    const existing = await fs.promises.stat(binPath).catch(() => null);
    if (existing && existing.isFile() && existing.size === st.size) {
      return { ok: true, bytes: existing.size, skipped: true };
    }
    await fs.promises.copyFile(nativePath, binPath);
    await fs.promises.writeFile(
      metaPath,
      JSON.stringify({
        itemId,
        fileName,
        mimeType: mimeType || MIME_TYPES[path.extname(fileName).toLowerCase()] || 'application/octet-stream',
        size: st.size,
        cachedAt: Date.now(),
      }),
      'utf-8'
    );
    return { ok: true, bytes: st.size };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

ipcMain.handle('read-gift-finder-file', async (_event, payload) => {
  try {
    const itemId = String(payload && payload.itemId ? payload.itemId : '').trim();
    const nativePath = String(payload && payload.nativePath ? payload.nativePath : '').trim();
    const fallbackName = String(payload && payload.fileName ? payload.fileName : '').trim();

    if (itemId) {
      const dir = desktopGiftFinderCacheDir();
      const hash = desktopHashCacheKey(itemId);
      const binPath = path.join(dir, hash + '.bin');
      const metaPath = path.join(dir, hash + '.json');
      const st = await fs.promises.stat(binPath).catch(() => null);
      if (st && st.isFile() && st.size > 0 && st.size <= 512 * 1024 * 1024) {
        let meta = null;
        try {
          meta = JSON.parse(await fs.promises.readFile(metaPath, 'utf-8'));
        } catch {}
        const buf = await fs.promises.readFile(binPath);
        const outName = (meta && meta.fileName) || fallbackName || path.basename(nativePath || 'gift.bin');
        const ext = path.extname(outName).toLowerCase();
        return {
          ok: true,
          source: 'disk-cache',
          fileName: outName,
          mimeType: (meta && meta.mimeType) || MIME_TYPES[ext] || 'application/octet-stream',
          bytes: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        };
      }
    }

    if (nativePath && path.isAbsolute(nativePath)) {
      const st = await fs.promises.stat(nativePath).catch(() => null);
      if (st && st.isFile() && st.size > 0 && st.size <= 512 * 1024 * 1024) {
        const buf = await fs.promises.readFile(nativePath);
        const outName = fallbackName || path.basename(nativePath);
        const ext = path.extname(outName).toLowerCase();
        return {
          ok: true,
          source: 'native-path',
          fileName: outName,
          mimeType: MIME_TYPES[ext] || 'application/octet-stream',
          bytes: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        };
      }
    }

    return { ok: false };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

ipcMain.handle('remove-gift-finder-cache-items', async (_event, itemIds) => {
  try {
    if (!Array.isArray(itemIds) || itemIds.length === 0) return { ok: true, deletedFiles: 0 };
    const dir = desktopGiftFinderCacheDir();
    let deletedFiles = 0;
    for (const rawId of itemIds) {
      const hash = desktopHashCacheKey(rawId);
      for (const suffix of ['.bin', '.json']) {
        const p = path.join(dir, hash + suffix);
        try {
          if (fs.existsSync(p)) {
            fs.unlinkSync(p);
            if (suffix === '.bin') deletedFiles++;
          }
        } catch {}
      }
    }
    return { ok: true, deletedFiles };
  } catch {
    return { ok: false, deletedFiles: 0 };
  }
});

ipcMain.handle('get-gift-finder-disk-cache-stats', async () => {
  const dir = desktopGiftFinderCacheDir();
  const stats = desktopMeasureDirStats(dir);
  let binCount = 0;
  try {
    const entries = fs.readdirSync(dir);
    for (const name of entries) {
      if (name.endsWith('.bin')) binCount++;
    }
  } catch {}
  return {
    ok: true,
    cacheDir: dir,
    fileCount: binCount,
    bytes: stats.bytes,
  };
});

ipcMain.handle('clear-gift-finder-disk-cache', async () => {
  const dir = desktopGiftFinderCacheDir();
  const res = desktopClearDirContents(dir);
  desktopGiftFinderCacheDir();
  return {
    ok: true,
    deletedFiles: res.deletedFiles,
    freedBytes: res.freedBytes,
  };
});

ipcMain.handle('cache-uploaded-file', async (_event, payload) => {
  try {
    const id = String(payload && payload.id ? payload.id : '').trim();
    const fileName = String(payload && payload.fileName ? payload.fileName : 'file.bin').trim();
    const mimeType = String(payload && payload.mimeType ? payload.mimeType : '').trim();
    const nativePath = String(payload && payload.nativePath ? payload.nativePath : '').trim();
    if (!id) return { ok: false };
    const dir = desktopVlPersistentCacheDir('uploaded_files');
    const hash = desktopHashCacheKey(id);
    const binPath = path.join(dir, hash + '.bin');
    const metaPath = path.join(dir, hash + '.json');

    let finalSize = 0;
    const buf = desktopToNodeBuffer(payload && payload.bytes);
    if (buf && buf.length > 0 && buf.length <= 260 * 1024 * 1024) {
      await fs.promises.writeFile(binPath, buf);
      finalSize = buf.length;
    } else if (nativePath && path.isAbsolute(nativePath)) {
      const st = await fs.promises.stat(nativePath).catch(() => null);
      if (st && st.isFile() && st.size > 0 && st.size <= 260 * 1024 * 1024) {
        await fs.promises.copyFile(nativePath, binPath);
        finalSize = st.size;
      }
    }

    if (finalSize <= 0) return { ok: false };
    await fs.promises.writeFile(
      metaPath,
      JSON.stringify({
        id,
        fileName,
        mimeType: mimeType || MIME_TYPES[path.extname(fileName).toLowerCase()] || 'application/octet-stream',
        nativePath: nativePath || '',
        size: finalSize,
        cachedAt: Date.now(),
      }),
      'utf-8'
    );
    return { ok: true, bytes: finalSize };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

ipcMain.handle('read-cached-uploaded-file', async (_event, payload) => {
  try {
    const id = String(payload && payload.id ? payload.id : '').trim();
    const nativePath = String(payload && payload.nativePath ? payload.nativePath : '').trim();
    const fallbackName = String(payload && payload.fileName ? payload.fileName : '').trim();

    if (id) {
      const dir = desktopVlPersistentCacheDir('uploaded_files');
      const hash = desktopHashCacheKey(id);
      const binPath = path.join(dir, hash + '.bin');
      const metaPath = path.join(dir, hash + '.json');
      const st = await fs.promises.stat(binPath).catch(() => null);
      if (st && st.isFile() && st.size > 0 && st.size <= 512 * 1024 * 1024) {
        let meta = null;
        try {
          meta = JSON.parse(await fs.promises.readFile(metaPath, 'utf-8'));
        } catch {}
        const buf = await fs.promises.readFile(binPath);
        const outName = (meta && meta.fileName) || fallbackName || 'file.bin';
        const ext = path.extname(outName).toLowerCase();
        return {
          ok: true,
          fileName: outName,
          mimeType: (meta && meta.mimeType) || MIME_TYPES[ext] || 'application/octet-stream',
          bytes: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        };
      }
    }

    if (nativePath && path.isAbsolute(nativePath)) {
      const st = await fs.promises.stat(nativePath).catch(() => null);
      if (st && st.isFile() && st.size > 0 && st.size <= 512 * 1024 * 1024) {
        const buf = await fs.promises.readFile(nativePath);
        const outName = fallbackName || path.basename(nativePath);
        const ext = path.extname(outName).toLowerCase();
        return {
          ok: true,
          fileName: outName,
          mimeType: MIME_TYPES[ext] || 'application/octet-stream',
          bytes: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        };
      }
    }

    return { ok: false };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

ipcMain.handle('remove-cached-uploaded-file', async (_event, id) => {
  try {
    const cleanId = String(id || '').trim();
    if (!cleanId) return { ok: false };
    const dir = desktopVlPersistentCacheDir('uploaded_files');
    const hash = desktopHashCacheKey(cleanId);
    for (const suffix of ['.bin', '.json']) {
      const p = path.join(dir, hash + suffix);
      try {
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } catch {}
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
});

ipcMain.handle('reload-app', async () => {
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.reload();
      return { ok: true };
    }
    return { ok: false };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

let currentDesktopFocusedFeature = 'convert';
ipcMain.handle('focus-feature', async (_event, payload) => {
  try {
    const featureId = String(payload && payload.featureId ? payload.featureId : 'convert').trim() || 'convert';
    const activeJobs = Math.max(0, Number(payload && payload.activeJobs ? payload.activeJobs : 0) || 0);
    const evictedCount = Math.max(0, Number(payload && payload.evictedCount ? payload.evictedCount : 0) || 0);
    currentDesktopFocusedFeature = featureId;

    if (mainWindow && !mainWindow.isDestroyed()) {
      try {
        mainWindow.webContents.setBackgroundThrottling(activeJobs <= 0);
      } catch (_) {}
    }

    if (typeof os.setPriority === 'function' && os.constants && os.constants.priority) {
      try {
        const targetPrio = activeJobs > 0
          ? os.constants.priority.PRIORITY_ABOVE_NORMAL
          : os.constants.priority.PRIORITY_NORMAL;
        os.setPriority(process.pid, targetPrio);
      } catch (_) {}
    }

    return {
      ok: true,
      featureId: currentDesktopFocusedFeature,
      activeJobs,
      evictedCount,
    };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('web-contents-created', (_event, contents) => {
    attachStrictNoBrowserGuards(contents);
  });
  app.on('second-instance', (_event, commandLine) => {
    const filePath = extractSupportedFileFromArgv(commandLine);
    if (filePath) registerExternalFileForRenderer(filePath);
    else bringMainWindowToFront();
  });
  app.whenReady().then(() => {
    if (session.defaultSession && typeof session.defaultSession.setPermissionRequestHandler === 'function') {
      session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
        if (permission === 'persistent-storage' || permission === 'storage-access') {
          callback(true);
          return;
        }
        callback(true);
      });
    }
    desktopVlPersistentCacheDir('thumbs');
    desktopVlPersistentCacheDir('streams');
    desktopVlPersistentCacheDir('assets');
    desktopVlPersistentCacheDir('uploaded_files');
    desktopGiftFinderCacheDir();
    attachSilentAutoDownloadHandler(session.defaultSession);
    createMainWindow().catch((err) => {
      dialog.showErrorBox('Startup Error', String(err && err.message ? err.message : err));
      app.quit();
    });
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
`;
}

export function generateEmbeddedElectronPreloadCjs(): string {
  return `const { contextBridge, ipcRenderer, webFrame, webUtils } = require('electron');

contextBridge.exposeInMainWorld('__DESKTOP_APP__', {
  isElectron: true,
  browserFree: true,
  protocol: 'app:',
  platform: process.platform,
  getPathForFile: (file) => {
    try {
      if (webUtils && typeof webUtils.getPathForFile === 'function') {
        const p = webUtils.getPathForFile(file);
        if (typeof p === 'string' && p.trim()) return p;
      }
    } catch (_) {}
    try {
      if (file && typeof file.path === 'string' && file.path.trim()) return file.path;
    } catch (_) {}
    return '';
  },
  getPendingOpenFile: () => ipcRenderer.invoke('get-pending-open-file'),
  readOpenFile: (token) => ipcRenderer.invoke('read-open-file', token),
  onOpenFile: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('os-open-file', handler);
    return () => ipcRenderer.removeListener('os-open-file', handler);
  },
  getRecentDownloads: () => ipcRenderer.invoke('get-recent-downloads'),
  openDownloadedFile: (savePath) => ipcRenderer.invoke('open-downloaded-file', savePath),
  showDownloadedInFolder: (savePath) => ipcRenderer.invoke('show-downloaded-in-folder', savePath),
  openDownloadsFolder: () => ipcRenderer.invoke('open-downloads-folder'),
  reloadApp: () => ipcRenderer.invoke('reload-app'),
  getCacheStats: () => ipcRenderer.invoke('get-cache-stats'),
  clearAllCachedData: () => ipcRenderer.invoke('clear-all-cached-data'),
  cacheGiftFinderFile: (payload) => ipcRenderer.invoke('cache-gift-finder-file', payload),
  cacheGiftFinderFileFromPath: (payload) => ipcRenderer.invoke('cache-gift-finder-file-from-path', payload),
  readGiftFinderFile: (payload) => ipcRenderer.invoke('read-gift-finder-file', payload),
  removeGiftFinderCacheItems: (itemIds) => ipcRenderer.invoke('remove-gift-finder-cache-items', itemIds),
  getGiftFinderDiskCacheStats: () => ipcRenderer.invoke('get-gift-finder-disk-cache-stats'),
  clearGiftFinderDiskCache: () => ipcRenderer.invoke('clear-gift-finder-disk-cache'),
  cacheUploadedFile: (payload) => ipcRenderer.invoke('cache-uploaded-file', payload),
  readCachedUploadedFile: (payload) => ipcRenderer.invoke('read-cached-uploaded-file', payload),
  removeCachedUploadedFile: (id) => ipcRenderer.invoke('remove-cached-uploaded-file', id),
  focusFeature: (payload) => ipcRenderer.invoke('focus-feature', payload),
  trimMemoryCache: () => {
    try {
      if (webFrame && typeof webFrame.clearCache === 'function') {
        webFrame.clearCache();
        return true;
      }
    } catch (_) {}
    return false;
  },
  onDownloadUpdate: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('desktop-download-update', handler);
    return () => ipcRenderer.removeListener('desktop-download-update', handler);
  },
});
`;
}

/**
 * Generates an optional redistributable electron-builder.yml inside the downloaded
 * Windows package so the Admin can also compile a single-file NSIS Setup.exe.
 */
export function generatePackageElectronBuilderYml(opts: {
  brandTitle: string;
  appName: string;
  version: string;
  appId: string;
}): string {
  const safeApp = sanitizeWindowsAppName(opts.appName, 'MotionTools');
  const safeBrand = sanitizeWindowsAppName(opts.brandTitle, 'Ahmed Pro SVGA');
  const safeAppId = `com.motiontools.${sanitizeWindowsAsciiSlug(opts.appId, 'app').toLowerCase()}`;
  return `appId: ${safeAppId}
productName: ${safeApp}
copyright: Copyright © 2026 ${safeBrand}
directories:
  output: release
asar: true
files:
  - dist/**/*
  - electron/**/*
  - desktop-config.json
  - app-icon.ico
  - svga-file-icon.ico
  - package.json
fileAssociations:
  - ext: svga
    name: SVGA Animation File
    description: ${safeBrand} · ${safeApp} Animation
    icon: svga-file-icon.ico
    role: Viewer
  - ext: motiontools
    name: ${safeApp} Project
    icon: svga-file-icon.ico
    role: Editor
win:
  icon: app-icon.ico
  target:
    - target: nsis
      arch:
        - x64
    - target: portable
      arch:
        - x64
nsis:
  oneClick: false
  allowToChangeInstallationDirectory: true
  createDesktopShortcut: true
  createStartMenuShortcut: true
  shortcutName: ${safeApp}
  deleteAppDataOnUninstall: false
portable:
  artifactName: "${safeApp}-Portable-${opts.version}.exe"
`;
}

/**
 * Generates a 100% Native Windows WinForms GUI Installer (installer-gui.ps1).
 * ZERO browser dependency — NEVER launches Edge, Chrome, Firefox, or any web browser.
 * Installs a genuine standalone native Windows executable (`<AppName>.exe`) powered by
 * an embedded Chromium/Electron desktop runtime, sets Desktop & Start Menu shortcuts
 * directly to `<AppName>.exe`, registers `.svga` file associations directly to
 * `"<AppName>.exe" "%1"` with dedicated `svga-file-icon.ico`, and launches `<AppName>.exe`.
 */
export function generateNativeWindowsInstallerPs1(opts: {
  brandTitle: string;
  appName: string;
  subtitle?: string;
  version: string;
  appId?: string;
  instanceTag?: string;
  createDesktopShortcut?: boolean;
  launchAfterInstall?: boolean;
  associateFiles?: boolean;
}): string {
  const cleanApp = sanitizeWindowsAppName(opts.appName, 'MotionTools');
  const cleanBrand = sanitizeWindowsAppName(opts.brandTitle, 'Ahmed Pro SVGA');
  const cleanSubtitle = String(opts.subtitle || 'تطبيق ويندوز مستقل حقيقي بدون متصفحات');
  const cleanVer = sanitizeWindowsVersion(opts.version || WINDOWS_APP_VERSION, WINDOWS_APP_VERSION);
  const tagSlug = opts.instanceTag ? sanitizeWindowsAsciiSlug(opts.instanceTag, '') : '';
  const appId = opts.appId || computeWindowsAppInstanceId(cleanApp, cleanVer, opts.instanceTag);
  const exeName = formatWindowsExeName(cleanApp);
  const defaultFolderName = tagSlug ? `${cleanApp}-v${cleanVer}-${tagSlug}` : `${cleanApp}-v${cleanVer}`;
  const shortcutFileName = tagSlug
    ? `${cleanApp} v${cleanVer} (${tagSlug}).lnk`
    : `${cleanApp} v${cleanVer}.lnk`;

  const psApp = escapePsSingle(cleanApp);
  const psBrand = escapePsSingle(cleanBrand);
  const psSubtitle = escapePsSingle(cleanSubtitle);
  const psVer = escapePsSingle(cleanVer);
  const psAppId = escapePsSingle(appId);
  const psExe = escapePsSingle(exeName);
  const psFolder = escapePsSingle(defaultFolderName);
  const psShortcut = escapePsSingle(shortcutFileName);

  return `# ${psBrand} · ${psApp} v${psVer} — Native Standalone Windows Desktop Installer
# 100% Browser-Free WinForms GUI Installer -> Installs real standalone ${psExe}
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.Windows.Forms.Application]::EnableVisualStyles()

$logFile = Join-Path $env:TEMP '${psAppId}-NativeSetup.log'
$runtimeVer = '${ELECTRON_RUNTIME_VERSION}'
$runtimeZipName = '${ELECTRON_RUNTIME_ZIP_NAME}'
$runtimeMirrors = @(
  "https://github.com/electron/electron/releases/download/v$runtimeVer/$runtimeZipName",
  "https://cdn.npmmirror.com/binaries/electron/$runtimeVer/$runtimeZipName",
  "https://npmmirror.com/mirrors/electron/v$runtimeVer/$runtimeZipName"
)

# Pure C# 5.0 background worker helper (non-blocking ThreadPool, ZERO UI freeze)
$nativeHelperCode = @'
using System;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Threading;

public class MtNativeSetupWorker {
  public volatile bool IsDone;
  public volatile bool CancelRequested;
  public volatile int Percent;
  public long BytesReceived;
  public long TotalBytes;
  public string StatusDetail;
  public string ErrorMessage;

  public void Reset() {
    IsDone = false;
    CancelRequested = false;
    Percent = 0;
    Interlocked.Exchange(ref BytesReceived, 0);
    Interlocked.Exchange(ref TotalBytes, 0);
    StatusDetail = "";
    ErrorMessage = "";
  }

  public void StartDownload(string[] urls, string destPath) {
    Reset();
    ThreadPool.QueueUserWorkItem(delegate {
      try {
        try {
          ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072 | (SecurityProtocolType)12288;
        } catch {
          ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072;
        }
        ServicePointManager.Expect100Continue = false;
        ServicePointManager.DefaultConnectionLimit = 8;

        string partPath = destPath + ".part";
        Exception lastErr = null;
        bool succeeded = false;

        for (int u = 0; u < urls.Length; u++) {
          if (CancelRequested) throw new OperationCanceledException("تم إلغاء التثبيت.");
          string url = urls[u];
          StatusDetail = "Mirror " + (u + 1) + "/" + urls.Length;
          try {
            if (File.Exists(partPath)) { try { File.Delete(partPath); } catch {} }
            HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
            req.Method = "GET";
            req.AllowAutoRedirect = true;
            req.MaximumAutomaticRedirections = 10;
            req.Timeout = 45000;
            req.ReadWriteTimeout = 60000;
            req.UserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) MotionToolsSetup/1.0";
            req.AutomaticDecompression = DecompressionMethods.None;

            using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse()) {
              long total = resp.ContentLength;
              Interlocked.Exchange(ref TotalBytes, total > 0 ? total : 0);
              Interlocked.Exchange(ref BytesReceived, 0);

              using (Stream src = resp.GetResponseStream())
              using (FileStream dst = new FileStream(partPath, FileMode.Create, FileAccess.Write, FileShare.None, 65536)) {
                byte[] buf = new byte[65536];
                long received = 0;
                int read;
                while ((read = src.Read(buf, 0, buf.Length)) > 0) {
                  if (CancelRequested) throw new OperationCanceledException("تم إلغاء التثبيت.");
                  dst.Write(buf, 0, read);
                  received += read;
                  Interlocked.Exchange(ref BytesReceived, received);
                  if (total > 0) {
                    int pct = (int)((received * 100L) / total);
                    if (pct > 100) pct = 100;
                    Percent = pct;
                  }
                }
              }
            }

            FileInfo fi = new FileInfo(partPath);
            if (!fi.Exists || fi.Length < 10 * 1024 * 1024) {
              throw new IOException("Downloaded runtime archive is incomplete.");
            }
            using (ZipArchive verifyArc = ZipFile.OpenRead(partPath)) {
              if (verifyArc.Entries.Count < 20) {
                throw new IOException("Downloaded ZIP archive is missing runtime entries.");
              }
            }
            if (File.Exists(destPath)) { File.Delete(destPath); }
            File.Move(partPath, destPath);
            Percent = 100;
            succeeded = true;
            break;
          } catch (Exception ex) {
            lastErr = ex;
            if (File.Exists(partPath)) { try { File.Delete(partPath); } catch {} }
            if (CancelRequested) break;
          }
        }

        if (!succeeded) {
          throw (lastErr != null ? lastErr : new Exception("تعذر تنزيل محرك التطبيق المستقل."));
        }
      } catch (Exception ex) {
        ErrorMessage = ex.Message;
      } finally {
        IsDone = true;
      }
    });
  }

  public void StartExtractZip(string zipPath, string destDir) {
    Reset();
    ThreadPool.QueueUserWorkItem(delegate {
      try {
        string fullDest = Path.GetFullPath(destDir);
        if (!fullDest.EndsWith(Path.DirectorySeparatorChar.ToString())) {
          fullDest += Path.DirectorySeparatorChar;
        }
        Directory.CreateDirectory(fullDest);
        using (ZipArchive archive = ZipFile.OpenRead(zipPath)) {
          int total = archive.Entries.Count;
          int idx = 0;
          foreach (ZipArchiveEntry entry in archive.Entries) {
            if (CancelRequested) throw new OperationCanceledException("تم إلغاء التثبيت.");
            idx++;
            string targetPath = Path.GetFullPath(Path.Combine(fullDest, entry.FullName));
            if (!targetPath.StartsWith(fullDest, StringComparison.OrdinalIgnoreCase)) continue;
            if (string.IsNullOrEmpty(entry.Name)) {
              Directory.CreateDirectory(targetPath);
            } else {
              string parentDir = Path.GetDirectoryName(targetPath);
              if (!string.IsNullOrEmpty(parentDir)) Directory.CreateDirectory(parentDir);
              entry.ExtractToFile(targetPath, true);
            }
            if (total > 0) {
              Percent = (idx * 100) / total;
            }
          }
        }
        Percent = 100;
      } catch (Exception ex) {
        ErrorMessage = ex.Message;
      } finally {
        IsDone = true;
      }
    });
  }

  public void StartCopyDirectory(string srcDir, string dstDir) {
    Reset();
    ThreadPool.QueueUserWorkItem(delegate {
      try {
        string fullSrc = Path.GetFullPath(srcDir).TrimEnd('\\\\', '/');
        string fullDst = Path.GetFullPath(dstDir).TrimEnd('\\\\', '/');
        Directory.CreateDirectory(fullDst);
        string[] allFiles = Directory.GetFiles(fullSrc, "*", SearchOption.AllDirectories);
        int total = allFiles.Length;
        for (int i = 0; i < total; i++) {
          if (CancelRequested) throw new OperationCanceledException("تم إلغاء التثبيت.");
          string srcFile = allFiles[i];
          string rel = srcFile.Substring(fullSrc.Length).TrimStart('\\\\', '/');
          string dstFile = Path.Combine(fullDst, rel);
          string parent = Path.GetDirectoryName(dstFile);
          if (!string.IsNullOrEmpty(parent)) Directory.CreateDirectory(parent);
          for (int attempt = 0; attempt < 5; attempt++) {
            try {
              File.Copy(srcFile, dstFile, true);
              break;
            } catch (IOException) {
              if (attempt == 4) throw;
              Thread.Sleep(250 * (attempt + 1));
            } catch (UnauthorizedAccessException) {
              if (attempt == 4) throw;
              try { File.SetAttributes(dstFile, FileAttributes.Normal); } catch {}
              Thread.Sleep(250 * (attempt + 1));
            }
          }
          if (total > 0) {
            Percent = ((i + 1) * 100) / total;
          }
        }
        Percent = 100;
      } catch (Exception ex) {
        ErrorMessage = ex.Message;
      } finally {
        IsDone = true;
      }
    });
  }
}
'@

try {
  $script:useNativeWorker = $false
  try {
    if (-not ([System.Management.Automation.PSTypeName]'MtNativeSetupWorker').Type) {
      $refAssemblies = @(
        [System.IO.Compression.ZipArchive].Assembly.Location,
        [System.IO.Compression.ZipFile].Assembly.Location
      )
      Add-Type -TypeDefinition $nativeHelperCode -ReferencedAssemblies $refAssemblies -ErrorAction Stop
    }
    $script:useNativeWorker = $true
  } catch {
    $script:useNativeWorker = $false
  }

  $appBannerTitle = '${psBrand} · ${psApp}'
  $installerDir = Split-Path -Parent $MyInvocation.MyCommand.Path
  $packageRoot = Split-Path -Parent $installerDir
  $sourceAppDir = Join-Path $packageRoot 'app'
  $sourceElectronDir = Join-Path $packageRoot 'electron'
  $defaultInstallDir = Join-Path $env:LOCALAPPDATA ('Programs\\' + '${psFolder}')
  $runtimeCacheRoot = Join-Path $env:LOCALAPPDATA 'MotionTools-NativeRuntime'
  $runtimeCacheDir = Join-Path $runtimeCacheRoot ("electron-v$runtimeVer-win32-x64")

  if (-not (Test-Path -LiteralPath $sourceAppDir)) {
    [System.Windows.Forms.MessageBox]::Show("لم يتم العثور على ملفات التطبيق (app) داخل الحزمة. يرجى فك ضغط الملف بالكامل أولاً.\`r\`n$sourceAppDir", $appBannerTitle, 0, 16) | Out-Null
    exit 1
  }

  $script:customFileLogoPath = ''
  $script:customRuntimeZipPath = ''
  $script:activeWorker = $null
  $script:activeProc = $null
  $script:cancelRequested = $false
  $script:isInstalling = $false

  function Test-ValidRuntimeDir([string]$dir) {
    if (-not $dir -or -not (Test-Path -LiteralPath $dir)) { return $false }
    return (
      (Test-Path -LiteralPath (Join-Path $dir 'electron.exe')) -and
      (Test-Path -LiteralPath (Join-Path $dir 'icudtl.dat')) -and
      (Test-Path -LiteralPath (Join-Path $dir 'ffmpeg.dll'))
    )
  }

  function Test-ValidZipFile([string]$zipPath) {
    if (-not $zipPath -or -not (Test-Path -LiteralPath $zipPath)) { return $false }
    try {
      $fi = Get-Item -LiteralPath $zipPath -ErrorAction Stop
      if ($fi.Length -lt 10MB) { return $false }
      $arc = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
      try {
        return ($arc.Entries.Count -gt 20)
      } finally {
        $arc.Dispose()
      }
    } catch {
      return $false
    }
  }

  function Write-IcoFromImageFile([string]$imgPath, [string]$outIcoPath) {
    if (-not $imgPath -or -not (Test-Path -LiteralPath $imgPath)) { return $false }
    $srcImg = [System.Drawing.Image]::FromFile($imgPath)
    $bmp = New-Object System.Drawing.Bitmap(256, 256)
    try {
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      try {
        $g.Clear([System.Drawing.Color]::Transparent)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $scale = [Math]::Min(256.0 / [Math]::Max(1, $srcImg.Width), 256.0 / [Math]::Max(1, $srcImg.Height))
        $dw = [int][Math]::Round($srcImg.Width * $scale)
        $dh = [int][Math]::Round($srcImg.Height * $scale)
        $dx = [int][Math]::Round((256 - $dw) / 2)
        $dy = [int][Math]::Round((256 - $dh) / 2)
        $g.DrawImage($srcImg, $dx, $dy, $dw, $dh)
      } finally { $g.Dispose() }
      $ms = New-Object System.IO.MemoryStream
      try {
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
        $pngBytes = $ms.ToArray()
      } finally { $ms.Dispose() }
      $header = New-Object byte[] (22 + $pngBytes.Length)
      $header[2] = 1
      $header[4] = 1
      $header[10] = 1
      $header[12] = 32
      $lenBytes = [System.BitConverter]::GetBytes([uint32]$pngBytes.Length)
      [Array]::Copy($lenBytes, 0, $header, 14, 4)
      $header[18] = 22
      [Array]::Copy($pngBytes, 0, $header, 22, $pngBytes.Length)
      [System.IO.File]::WriteAllBytes($outIcoPath, $header)
      return $true
    } finally {
      $bmp.Dispose()
      $srcImg.Dispose()
    }
  }

  function Expand-InstallPath([string]$raw) {
    if ([string]::IsNullOrWhiteSpace($raw)) { return $defaultInstallDir }
    $expanded = [System.Environment]::ExpandEnvironmentVariables($raw.Trim())
    $expanded = $expanded -replace '^C:\\\\Users\\\\%USERNAME%', $env:USERPROFILE
    return $expanded
  }

  # ── Build Native Dark Arabic Windows Installer Form (Zero Browser!) ──
  $bgDark = [System.Drawing.Color]::FromArgb(12, 11, 20)
  $bgCard = [System.Drawing.Color]::FromArgb(24, 21, 38)
  $goldColor = [System.Drawing.Color]::FromArgb(251, 191, 36)
  $purpleAccent = [System.Drawing.Color]::FromArgb(124, 92, 255)
  $textLight = [System.Drawing.Color]::FromArgb(248, 250, 252)
  $textMuted = [System.Drawing.Color]::FromArgb(203, 213, 225)
  $statusPurple = [System.Drawing.Color]::FromArgb(196, 181, 253)

  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'تثبيت التطبيق — ${psBrand} · ${psApp} (v${psVer})'
  $form.Size = New-Object System.Drawing.Size(700, 620)
  $form.StartPosition = 'CenterScreen'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.BackColor = $bgDark
  $form.ForeColor = $textLight
  $form.Font = New-Object System.Drawing.Font('Segoe UI', 9.5)

  $winIconPath = Join-Path $installerDir 'app-icon.ico'
  if (Test-Path -LiteralPath $winIconPath) {
    try { $form.Icon = New-Object System.Drawing.Icon($winIconPath) } catch {}
  }

  $lblBrand = New-Object System.Windows.Forms.Label
  $lblBrand.Text = '${psBrand}'
  $lblBrand.Location = New-Object System.Drawing.Point(26, 22)
  $lblBrand.Size = New-Object System.Drawing.Size(460, 32)
  $lblBrand.ForeColor = $goldColor
  $lblBrand.Font = New-Object System.Drawing.Font('Segoe UI', 15, [System.Drawing.FontStyle]::Bold)
  $form.Controls.Add($lblBrand)

  $lblApp = New-Object System.Windows.Forms.Label
  $lblApp.Text = '${psApp}'
  $lblApp.Location = New-Object System.Drawing.Point(26, 56)
  $lblApp.Size = New-Object System.Drawing.Size(460, 44)
  $lblApp.ForeColor = [System.Drawing.Color]::White
  $lblApp.Font = New-Object System.Drawing.Font('Segoe UI', 22, [System.Drawing.FontStyle]::Bold)
  $form.Controls.Add($lblApp)

  $lblSub = New-Object System.Windows.Forms.Label
  $lblSub.Text = '${psSubtitle}'
  $lblSub.Location = New-Object System.Drawing.Point(26, 104)
  $lblSub.Size = New-Object System.Drawing.Size(460, 28)
  $lblSub.ForeColor = $textMuted
  $lblSub.Font = New-Object System.Drawing.Font('Segoe UI', 11)
  $form.Controls.Add($lblSub)

  $lblBadge = New-Object System.Windows.Forms.Label
  $lblBadge.Text = 'تطبيق ويندوز مستقل حقيقي (${psExe}) • بدون متصفحات أو روابط خارجية'
  $lblBadge.Location = New-Object System.Drawing.Point(26, 134)
  $lblBadge.Size = New-Object System.Drawing.Size(470, 24)
  $lblBadge.ForeColor = [System.Drawing.Color]::FromArgb(110, 231, 183)
  $lblBadge.Font = New-Object System.Drawing.Font('Segoe UI', 9, [System.Drawing.FontStyle]::Bold)
  $form.Controls.Add($lblBadge)

  $picLogo = New-Object System.Windows.Forms.PictureBox
  $picLogo.Location = New-Object System.Drawing.Point(524, 18)
  $picLogo.Size = New-Object System.Drawing.Size(136, 136)
  $picLogo.SizeMode = 'Zoom'
  $picLogo.BackColor = [System.Drawing.Color]::FromArgb(6, 6, 12)
  $picLogo.BorderStyle = 'FixedSingle'
  $logoPng = Join-Path $installerDir 'logo.png'
  if (Test-Path -LiteralPath $logoPng) {
    try { $picLogo.Image = [System.Drawing.Image]::FromFile($logoPng) } catch {}
  }
  $form.Controls.Add($picLogo)

  # Install Folder Section
  $lblPath = New-Object System.Windows.Forms.Label
  $lblPath.Text = 'مجلد التثبيت'
  $lblPath.Location = New-Object System.Drawing.Point(26, 174)
  $lblPath.Size = New-Object System.Drawing.Size(634, 24)
  $lblPath.TextAlign = 'MiddleRight'
  $lblPath.RightToLeft = 'Yes'
  $lblPath.Font = New-Object System.Drawing.Font('Segoe UI', 10, [System.Drawing.FontStyle]::Bold)
  $form.Controls.Add($lblPath)

  $txtPath = New-Object System.Windows.Forms.TextBox
  $txtPath.Text = $defaultInstallDir
  $txtPath.Location = New-Object System.Drawing.Point(26, 202)
  $txtPath.Size = New-Object System.Drawing.Size(526, 30)
  $txtPath.BackColor = [System.Drawing.Color]::White
  $txtPath.ForeColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
  $txtPath.Font = New-Object System.Drawing.Font('Consolas', 10, [System.Drawing.FontStyle]::Bold)
  $form.Controls.Add($txtPath)

  $btnBrowse = New-Object System.Windows.Forms.Button
  $btnBrowse.Text = 'تغيير'
  $btnBrowse.Location = New-Object System.Drawing.Point(562, 200)
  $btnBrowse.Size = New-Object System.Drawing.Size(98, 30)
  $btnBrowse.FlatStyle = 'Flat'
  $btnBrowse.BackColor = $bgDark
  $btnBrowse.ForeColor = $textLight
  $btnBrowse.FlatAppearance.BorderColor = $textMuted
  $btnBrowse.Font = New-Object System.Drawing.Font('Segoe UI', 10, [System.Drawing.FontStyle]::Bold)
  $form.Controls.Add($btnBrowse)

  # Dedicated SVGA File Icon Logo Picker Card (independent of app/site logo)
  $pnlFileLogo = New-Object System.Windows.Forms.Panel
  $pnlFileLogo.Location = New-Object System.Drawing.Point(26, 244)
  $pnlFileLogo.Size = New-Object System.Drawing.Size(634, 64)
  $pnlFileLogo.BackColor = $bgCard
  $pnlFileLogo.BorderStyle = 'FixedSingle'
  $form.Controls.Add($pnlFileLogo)

  $picFileLogo = New-Object System.Windows.Forms.PictureBox
  $picFileLogo.Location = New-Object System.Drawing.Point(578, 9)
  $picFileLogo.Size = New-Object System.Drawing.Size(44, 44)
  $picFileLogo.SizeMode = 'Zoom'
  $picFileLogo.BackColor = [System.Drawing.Color]::FromArgb(6, 6, 12)
  $fileLogoPng = Join-Path $installerDir 'file-logo.png'
  if (-not (Test-Path -LiteralPath $fileLogoPng)) { $fileLogoPng = $logoPng }
  if (Test-Path -LiteralPath $fileLogoPng) {
    try { $picFileLogo.Image = [System.Drawing.Image]::FromFile($fileLogoPng) } catch {}
  }
  $pnlFileLogo.Controls.Add($picFileLogo)

  $lblFileLogoTitle = New-Object System.Windows.Forms.Label
  $lblFileLogoTitle.Text = 'لوجو ملفات SVGA (أيقونة الملفات على الويندوز)'
  $lblFileLogoTitle.Location = New-Object System.Drawing.Point(164, 8)
  $lblFileLogoTitle.Size = New-Object System.Drawing.Size(404, 22)
  $lblFileLogoTitle.TextAlign = 'MiddleRight'
  $lblFileLogoTitle.RightToLeft = 'Yes'
  $lblFileLogoTitle.ForeColor = [System.Drawing.Color]::FromArgb(253, 230, 138)
  $lblFileLogoTitle.Font = New-Object System.Drawing.Font('Segoe UI', 9.5, [System.Drawing.FontStyle]::Bold)
  $pnlFileLogo.Controls.Add($lblFileLogoTitle)

  $lblFileLogoHint = New-Object System.Windows.Forms.Label
  $lblFileLogoHint.Text = 'مستقل عن لوجو التطبيق — يظهر مباشرةً على ملفات .svga في الويندوز'
  $lblFileLogoHint.Location = New-Object System.Drawing.Point(164, 32)
  $lblFileLogoHint.Size = New-Object System.Drawing.Size(404, 22)
  $lblFileLogoHint.TextAlign = 'MiddleRight'
  $lblFileLogoHint.RightToLeft = 'Yes'
  $lblFileLogoHint.ForeColor = $textMuted
  $lblFileLogoHint.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
  $pnlFileLogo.Controls.Add($lblFileLogoHint)

  $btnPickFileLogo = New-Object System.Windows.Forms.Button
  $btnPickFileLogo.Text = 'رفع لوجو للملف'
  $btnPickFileLogo.Location = New-Object System.Drawing.Point(12, 15)
  $btnPickFileLogo.Size = New-Object System.Drawing.Size(140, 32)
  $btnPickFileLogo.FlatStyle = 'Flat'
  $btnPickFileLogo.BackColor = [System.Drawing.Color]::FromArgb(46, 36, 18)
  $btnPickFileLogo.ForeColor = [System.Drawing.Color]::FromArgb(253, 230, 138)
  $btnPickFileLogo.FlatAppearance.BorderColor = $goldColor
  $btnPickFileLogo.Font = New-Object System.Drawing.Font('Segoe UI', 9, [System.Drawing.FontStyle]::Bold)
  $pnlFileLogo.Controls.Add($btnPickFileLogo)

  # Checkboxes
  $chkDesktop = New-Object System.Windows.Forms.CheckBox
  $chkDesktop.Text = 'إضافة اختصار على سطح المكتب'
  $chkDesktop.Checked = $${opts.createDesktopShortcut !== false ? 'true' : 'false'}
  $chkDesktop.Location = New-Object System.Drawing.Point(26, 322)
  $chkDesktop.Size = New-Object System.Drawing.Size(634, 26)
  $chkDesktop.RightToLeft = 'Yes'
  $chkDesktop.ForeColor = $textLight
  $chkDesktop.Font = New-Object System.Drawing.Font('Segoe UI', 10, [System.Drawing.FontStyle]::Bold)
  $form.Controls.Add($chkDesktop)

  $chkLaunch = New-Object System.Windows.Forms.CheckBox
  $chkLaunch.Text = 'تشغيل التطبيق بعد التثبيت'
  $chkLaunch.Checked = $${opts.launchAfterInstall !== false ? 'true' : 'false'}
  $chkLaunch.Location = New-Object System.Drawing.Point(26, 352)
  $chkLaunch.Size = New-Object System.Drawing.Size(634, 26)
  $chkLaunch.RightToLeft = 'Yes'
  $chkLaunch.ForeColor = $textLight
  $chkLaunch.Font = New-Object System.Drawing.Font('Segoe UI', 10, [System.Drawing.FontStyle]::Bold)
  $form.Controls.Add($chkLaunch)

  $chkAssoc = New-Object System.Windows.Forms.CheckBox
  $chkAssoc.Text = 'ربط ملفات SVGA والصيغ المدعومة بـ ${psExe} وتغيير أيقونتها بلوجو الملف'
  $chkAssoc.Checked = $${opts.associateFiles !== false ? 'true' : 'false'}
  $chkAssoc.Location = New-Object System.Drawing.Point(26, 382)
  $chkAssoc.Size = New-Object System.Drawing.Size(634, 26)
  $chkAssoc.RightToLeft = 'Yes'
  $chkAssoc.ForeColor = [System.Drawing.Color]::FromArgb(253, 230, 138)
  $chkAssoc.Font = New-Object System.Drawing.Font('Segoe UI', 9.5, [System.Drawing.FontStyle]::Bold)
  $form.Controls.Add($chkAssoc)

  # Progress Bar & Meta Row
  $progress = New-Object System.Windows.Forms.ProgressBar
  $progress.Location = New-Object System.Drawing.Point(26, 422)
  $progress.Size = New-Object System.Drawing.Size(634, 22)
  $progress.Minimum = 0
  $progress.Maximum = 100
  $progress.Value = 0
  $form.Controls.Add($progress)

  $lblMeta = New-Object System.Windows.Forms.Label
  $lblMeta.Text = 'Windows x64 • الإصدار ${psVer} • Native EXE'
  $lblMeta.Location = New-Object System.Drawing.Point(26, 452)
  $lblMeta.Size = New-Object System.Drawing.Size(250, 24)
  $lblMeta.ForeColor = [System.Drawing.Color]::FromArgb(148, 163, 184)
  $lblMeta.Font = New-Object System.Drawing.Font('Segoe UI', 9)
  $form.Controls.Add($lblMeta)

  $lblStatus = New-Object System.Windows.Forms.Label
  $lblStatus.Text = 'جاهز لتثبيت التطبيق المستقل (بدون أي متصفحات)'
  $lblStatus.Location = New-Object System.Drawing.Point(276, 452)
  $lblStatus.Size = New-Object System.Drawing.Size(384, 24)
  $lblStatus.TextAlign = 'MiddleRight'
  $lblStatus.RightToLeft = 'Yes'
  $lblStatus.ForeColor = $statusPurple
  $lblStatus.Font = New-Object System.Drawing.Font('Segoe UI', 9, [System.Drawing.FontStyle]::Bold)
  $form.Controls.Add($lblStatus)

  # Footer Buttons
  $btnInstall = New-Object System.Windows.Forms.Button
  $btnInstall.Text = 'تثبيت التطبيق'
  $btnInstall.Location = New-Object System.Drawing.Point(26, 504)
  $btnInstall.Size = New-Object System.Drawing.Size(210, 44)
  $btnInstall.FlatStyle = 'Flat'
  $btnInstall.BackColor = $purpleAccent
  $btnInstall.ForeColor = [System.Drawing.Color]::White
  $btnInstall.FlatAppearance.BorderSize = 0
  $btnInstall.Font = New-Object System.Drawing.Font('Segoe UI', 11.5, [System.Drawing.FontStyle]::Bold)
  $form.Controls.Add($btnInstall)

  $btnOfflineRuntime = New-Object System.Windows.Forms.Button
  $btnOfflineRuntime.Text = 'محرك أوفلاين (.zip)'
  $btnOfflineRuntime.Location = New-Object System.Drawing.Point(248, 504)
  $btnOfflineRuntime.Size = New-Object System.Drawing.Size(172, 44)
  $btnOfflineRuntime.FlatStyle = 'Flat'
  $btnOfflineRuntime.BackColor = $bgCard
  $btnOfflineRuntime.ForeColor = $textMuted
  $btnOfflineRuntime.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(71, 85, 105)
  $btnOfflineRuntime.Font = New-Object System.Drawing.Font('Segoe UI', 9.5, [System.Drawing.FontStyle]::Bold)
  $form.Controls.Add($btnOfflineRuntime)

  $btnClose = New-Object System.Windows.Forms.Button
  $btnClose.Text = 'إغلاق'
  $btnClose.Location = New-Object System.Drawing.Point(540, 504)
  $btnClose.Size = New-Object System.Drawing.Size(120, 44)
  $btnClose.FlatStyle = 'Flat'
  $btnClose.BackColor = $bgDark
  $btnClose.ForeColor = $textLight
  $btnClose.FlatAppearance.BorderColor = $textMuted
  $btnClose.Font = New-Object System.Drawing.Font('Segoe UI', 11, [System.Drawing.FontStyle]::Bold)
  $form.Controls.Add($btnClose)

  function Set-UiStatus([int]$pct, [string]$msg) {
    $clamped = [Math]::Max(0, [Math]::Min(100, $pct))
    $progress.Value = $clamped
    $lblStatus.Text = $msg
    [System.Windows.Forms.Application]::DoEvents()
  }

  $form.Add_FormClosing({
    $script:cancelRequested = $true
    if ($script:activeWorker) {
      $script:activeWorker.CancelRequested = $true
    }
    if ($script:activeProc -and -not $script:activeProc.HasExited) {
      try { $script:activeProc.Kill() } catch {}
    }
  })

  $btnBrowse.Add_Click({
    $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
    $dlg.Description = 'اختر مجلد التثبيت'
    $dlg.ShowNewFolderButton = $true
    $cur = Expand-InstallPath $txtPath.Text
    if (Test-Path -LiteralPath $cur) { $dlg.SelectedPath = $cur }
    if ($dlg.ShowDialog($form) -eq [System.Windows.Forms.DialogResult]::OK) {
      $chosen = $dlg.SelectedPath
      if (-not $chosen.EndsWith('${psFolder}', [System.StringComparison]::OrdinalIgnoreCase)) {
        $chosen = Join-Path $chosen '${psFolder}'
      }
      $txtPath.Text = $chosen
    }
    $dlg.Dispose()
  })

  $btnPickFileLogo.Add_Click({
    $ofd = New-Object System.Windows.Forms.OpenFileDialog
    $ofd.Title = 'اختر صورة لوجو ملفات SVGA'
    $ofd.Filter = 'Images (*.png;*.jpg;*.jpeg;*.webp;*.ico)|*.png;*.jpg;*.jpeg;*.webp;*.ico|All Files (*.*)|*.*'
    if ($ofd.ShowDialog($form) -eq [System.Windows.Forms.DialogResult]::OK) {
      $script:customFileLogoPath = $ofd.FileName
      try { $picFileLogo.Image = [System.Drawing.Image]::FromFile($ofd.FileName) } catch {}
      $lblFileLogoHint.Text = 'تم اختيار لوجو الملف: ' + [System.IO.Path]::GetFileName($ofd.FileName)
    }
    $ofd.Dispose()
  })

  $btnOfflineRuntime.Add_Click({
    $ofd = New-Object System.Windows.Forms.OpenFileDialog
    $ofd.Title = 'اختر ملف المحرك المستقل أوفلاين (electron-win32-x64.zip)'
    $ofd.Filter = 'Runtime ZIP (*.zip)|*.zip'
    if ($ofd.ShowDialog($form) -eq [System.Windows.Forms.DialogResult]::OK) {
      $script:customRuntimeZipPath = $ofd.FileName
      Set-UiStatus 0 ('تم تحديد ملف المحرك الأوفلاين: ' + [System.IO.Path]::GetFileName($ofd.FileName))
    }
    $ofd.Dispose()
  })

  $btnClose.Add_Click({
    $script:cancelRequested = $true
    if ($script:activeWorker) { $script:activeWorker.CancelRequested = $true }
    if ($script:activeProc -and -not $script:activeProc.HasExited) {
      try { $script:activeProc.Kill() } catch {}
    }
    $form.Close()
  })

  function Wait-Worker($worker, [int]$basePct, [int]$spanPct, [string]$labelPrefix, [bool]$showMb = $false) {
    $script:activeWorker = $worker
    try {
      while (-not $worker.IsDone) {
        if ($script:cancelRequested) { $worker.CancelRequested = $true }
        $p = $worker.Percent
        $mapped = $basePct + [int][Math]::Round(($p / 100.0) * $spanPct)
        if ($showMb) {
          $recvMb = [Math]::Round($worker.BytesReceived / 1MB, 1)
          if ($worker.TotalBytes -gt 0) {
            $totMb = [Math]::Round($worker.TotalBytes / 1MB, 1)
            Set-UiStatus $mapped ("$labelPrefix ($recvMb / $totMb MB - $p%)...")
          } else {
            $detail = if ($worker.StatusDetail) { " [$($worker.StatusDetail)]" } else { '' }
            Set-UiStatus $mapped ("$labelPrefix ($recvMb MB$detail)...")
          }
        } else {
          Set-UiStatus $mapped ("$labelPrefix ($p%)...")
        }
        Start-Sleep -Milliseconds 60
      }
      if ($worker.ErrorMessage) {
        throw $worker.ErrorMessage
      }
    } finally {
      $script:activeWorker = $null
    }
  }

  function Download-WithCurlFallback([string[]]$urls, [string]$destPath, [int]$basePct, [int]$spanPct) {
    $curlExe = Join-Path $env:SystemRoot 'System32\\curl.exe'
    if (-not (Test-Path -LiteralPath $curlExe)) { return $false }
    $partPath = $destPath + '.part'
    foreach ($url in $urls) {
      if ($script:cancelRequested) { throw 'تم إلغاء التثبيت.' }
      if (Test-Path -LiteralPath $partPath) { try { Remove-Item -LiteralPath $partPath -Force } catch {} }
      $psi = New-Object System.Diagnostics.ProcessStartInfo
      $psi.FileName = $curlExe
      $psi.Arguments = "-fL --ssl-no-revoke --retry 3 --retry-delay 2 --connect-timeout 30 -A \`"MotionToolsSetup/1.0\`" -o \`"$partPath\`" \`"$url\`""
      $psi.UseShellExecute = $false
      $psi.CreateNoWindow = $true
      $proc = [System.Diagnostics.Process]::Start($psi)
      $script:activeProc = $proc
      try {
        while (-not $proc.HasExited) {
          if ($script:cancelRequested) {
            try { $proc.Kill() } catch {}
            throw 'تم إلغاء التثبيت.'
          }
          $mb = 0
          if (Test-Path -LiteralPath $partPath) {
            try { $mb = [Math]::Round((Get-Item -LiteralPath $partPath).Length / 1MB, 1) } catch {}
          }
          $estPct = [Math]::Min(99, [int][Math]::Round(($mb / 110.0) * 100.0))
          $mapped = $basePct + [int][Math]::Round(($estPct / 100.0) * $spanPct)
          Set-UiStatus $mapped ("جاري تنزيل محرك التطبيق المستقل ($mb MB)...")
          Start-Sleep -Milliseconds 120
        }
        if ($proc.ExitCode -eq 0 -and (Test-ValidZipFile $partPath)) {
          if (Test-Path -LiteralPath $destPath) { Remove-Item -LiteralPath $destPath -Force }
          Move-Item -LiteralPath $partPath -Destination $destPath -Force
          return $true
        }
      } finally {
        $script:activeProc = $null
        try { $proc.Dispose() } catch {}
      }
      if (Test-Path -LiteralPath $partPath) { try { Remove-Item -LiteralPath $partPath -Force } catch {} }
    }
    return $false
  }

  function Copy-DirectoryClean([string]$srcDir, [string]$dstDir, [int]$basePct, [int]$spanPct, [string]$labelPrefix) {
    if ($script:useNativeWorker) {
      $cw = New-Object MtNativeSetupWorker
      $cw.StartCopyDirectory($srcDir, $dstDir)
      Wait-Worker $cw $basePct $spanPct $labelPrefix $false
      return
    }
    $fullSrc = [System.IO.Path]::GetFullPath($srcDir).TrimEnd('\\', '/')
    $fullDst = [System.IO.Path]::GetFullPath($dstDir).TrimEnd('\\', '/')
    [System.IO.Directory]::CreateDirectory($fullDst) | Out-Null
    $allFiles = [System.IO.Directory]::GetFiles($fullSrc, '*', [System.IO.SearchOption]::AllDirectories)
    $total = [Math]::Max(1, $allFiles.Length)
    for ($i = 0; $i -lt $allFiles.Length; $i++) {
      if ($script:cancelRequested) { throw 'تم إلغاء التثبيت.' }
      $sf = $allFiles[$i]
      $rel = $sf.Substring($fullSrc.Length).TrimStart('\\', '/')
      $df = [System.IO.Path]::Combine($fullDst, $rel)
      $parent = [System.IO.Path]::GetDirectoryName($df)
      if ($parent) { [System.IO.Directory]::CreateDirectory($parent) | Out-Null }
      for ($attempt = 0; $attempt -lt 5; $attempt++) {
        try {
          [System.IO.File]::Copy($sf, $df, $true)
          break
        } catch {
          if ($attempt -eq 4) { throw }
          try { if (Test-Path -LiteralPath $df) { [System.IO.File]::SetAttributes($df, [System.IO.FileAttributes]::Normal) } } catch {}
          Start-Sleep -Milliseconds (250 * ($attempt + 1))
        }
      }
      if (($i % 15) -eq 0 -or $i -eq ($allFiles.Length - 1)) {
        $p = [int]((($i + 1) * 100) / $total)
        $mapped = $basePct + [int][Math]::Round(($p / 100.0) * $spanPct)
        Set-UiStatus $mapped ("$labelPrefix ($p%)...")
      }
    }
  }

  function Extract-ZipClean([string]$zipPath, [string]$destDir, [int]$basePct, [int]$spanPct, [string]$labelPrefix) {
    if ($script:useNativeWorker) {
      $ew = New-Object MtNativeSetupWorker
      $ew.StartExtractZip($zipPath, $destDir)
      Wait-Worker $ew $basePct $spanPct $labelPrefix $false
      return
    }
    $fullDest = [System.IO.Path]::GetFullPath($destDir)
    if (-not $fullDest.EndsWith([System.IO.Path]::DirectorySeparatorChar.ToString())) {
      $fullDest += [System.IO.Path]::DirectorySeparatorChar
    }
    [System.IO.Directory]::CreateDirectory($fullDest) | Out-Null
    $arc = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
    try {
      $total = [Math]::Max(1, $arc.Entries.Count)
      $idx = 0
      foreach ($entry in $arc.Entries) {
        if ($script:cancelRequested) { throw 'تم إلغاء التثبيت.' }
        $idx++
        $targetPath = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($fullDest, $entry.FullName))
        if (-not $targetPath.StartsWith($fullDest, [System.StringComparison]::OrdinalIgnoreCase)) { continue }
        if ([string]::IsNullOrEmpty($entry.Name)) {
          [System.IO.Directory]::CreateDirectory($targetPath) | Out-Null
        } else {
          $parentDir = [System.IO.Path]::GetDirectoryName($targetPath)
          if ($parentDir) { [System.IO.Directory]::CreateDirectory($parentDir) | Out-Null }
          [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $targetPath, $true)
        }
        if (($idx % 10) -eq 0 -or $idx -eq $total) {
          $p = [int](($idx * 100) / $total)
          $mapped = $basePct + [int][Math]::Round(($p / 100.0) * $spanPct)
          Set-UiStatus $mapped ("$labelPrefix ($p%)...")
        }
      }
    } finally {
      $arc.Dispose()
    }
  }

  function Ensure-NativeDesktopRuntime {
    # 1. Pre-bundled extracted runtime inside package
    $bundledDir = Join-Path $packageRoot 'runtime'
    if (Test-ValidRuntimeDir $bundledDir) {
      return $bundledDir
    }
    # 2. Already cached standalone runtime on this Windows PC (100% offline reuse)
    $readyFlag = Join-Path $runtimeCacheDir 'runtime-ready.txt'
    if ((Test-Path -LiteralPath $readyFlag) -and (Test-ValidRuntimeDir $runtimeCacheDir)) {
      return $runtimeCacheDir
    }
    # 3. Local ZIP (user-selected, bundled in runtime/, or valid cached ZIP; auto-purges corrupt previous downloads)
    $zipToExtract = ''
    $cachedZip = Join-Path $runtimeCacheRoot $runtimeZipName
    if ($script:customRuntimeZipPath -and (Test-Path -LiteralPath $script:customRuntimeZipPath)) {
      if (-not (Test-ValidZipFile $script:customRuntimeZipPath)) {
        throw 'ملف المحرك الأوفلاين المختار تالف أو غير مكتمل. يرجى اختيار ملف .zip سليم.'
      }
      $zipToExtract = $script:customRuntimeZipPath
    } elseif (Test-ValidZipFile (Join-Path $bundledDir $runtimeZipName)) {
      $zipToExtract = Join-Path $bundledDir $runtimeZipName
    } elseif (Test-ValidZipFile (Join-Path $bundledDir 'electron-win32-x64.zip')) {
      $zipToExtract = Join-Path $bundledDir 'electron-win32-x64.zip'
    } elseif (Test-Path -LiteralPath $cachedZip) {
      if (Test-ValidZipFile $cachedZip) {
        $zipToExtract = $cachedZip
      } else {
        try { Remove-Item -LiteralPath $cachedZip -Force } catch {}
      }
    }

    if (-not $zipToExtract) {
      if (-not (Test-Path -LiteralPath $runtimeCacheRoot)) { New-Item -ItemType Directory -Path $runtimeCacheRoot -Force | Out-Null }
      Set-UiStatus 8 'جاري الاتصال لتنزيل محرك الويندوز المستقل (مرة واحدة فقط)...'
      $downloaded = $false
      $lastDlErr = ''
      if ($script:useNativeWorker) {
        try {
          $dlWorker = New-Object MtNativeSetupWorker
          $dlWorker.StartDownload([string[]]$runtimeMirrors, $cachedZip)
          Wait-Worker $dlWorker 8 46 'جاري تنزيل محرك التطبيق المستقل' $true
          if (Test-ValidZipFile $cachedZip) { $downloaded = $true }
        } catch {
          $lastDlErr = $_.Exception.Message
          if ($script:cancelRequested) { throw $lastDlErr }
        }
      }
      if (-not $downloaded) {
        Set-UiStatus 10 'جاري تجربة التنزيل السريع البديل لمحرك الويندوز المستقل...'
        $downloaded = Download-WithCurlFallback $runtimeMirrors $cachedZip 10 44
      }
      if (-not $downloaded) {
        foreach ($mirrorUrl in $runtimeMirrors) {
          if ($script:cancelRequested) { throw 'تم إلغاء التثبيت.' }
          try {
            Set-UiStatus 12 'جاري تنزيل محرك التطبيق المستقل عبر PowerShell...'
            [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
            Invoke-WebRequest -Uri $mirrorUrl -OutFile $cachedZip -UseBasicParsing -TimeoutSec 120
            if (Test-ValidZipFile $cachedZip) {
              $downloaded = $true
              break
            }
          } catch {
            $lastDlErr = $_.Exception.Message
            if (Test-Path -LiteralPath $cachedZip) { try { Remove-Item -LiteralPath $cachedZip -Force } catch {} }
          }
        }
      }
      if (-not $downloaded) {
        if ($lastDlErr) { throw $lastDlErr }
        throw 'تعذر تنزيل محرك التطبيق المستقل من الإنترنت. تحقق من الاتصال أو استخدم زر "محرك أوفلاين (.zip)".'
      }
      $zipToExtract = $cachedZip
    }

    $tmpExtractDir = $runtimeCacheDir + '_tmp'
    if (Test-Path -LiteralPath $tmpExtractDir) { Remove-Item -LiteralPath $tmpExtractDir -Recurse -Force }
    Extract-ZipClean $zipToExtract $tmpExtractDir 54 16 'جاري فك محرك التطبيق المستقل'

    if (-not (Test-ValidRuntimeDir $tmpExtractDir)) {
      try { Remove-Item -LiteralPath $tmpExtractDir -Recurse -Force } catch {}
      if ($zipToExtract -eq $cachedZip) { try { Remove-Item -LiteralPath $cachedZip -Force } catch {} }
      throw 'ملف المحرك غير صالح أو ناقص (electron.exe / icudtl.dat غير موجود).'
    }
    if (Test-Path -LiteralPath $runtimeCacheDir) {
      for ($rmTry = 0; $rmTry -lt 4; $rmTry++) {
        try {
          Remove-Item -LiteralPath $runtimeCacheDir -Recurse -Force -ErrorAction Stop
          break
        } catch {
          if ($rmTry -eq 3) { throw }
          Start-Sleep -Milliseconds (300 * ($rmTry + 1))
        }
      }
    }
    try {
      Move-Item -LiteralPath $tmpExtractDir -Destination $runtimeCacheDir -Force -ErrorAction Stop
    } catch {
      Copy-DirectoryClean $tmpExtractDir $runtimeCacheDir 68 3 'جاري إتمام تجهيز محرك التطبيق'
      try { Remove-Item -LiteralPath $tmpExtractDir -Recurse -Force -ErrorAction SilentlyContinue } catch {}
    }
    'OK' | Out-File -LiteralPath $readyFlag -Encoding ASCII -Force
    return $runtimeCacheDir
  }

  $btnInstall.Add_Click({
    if ($script:isInstalling) { return }
    $script:isInstalling = $true
    $script:cancelRequested = $false
    $btnInstall.Enabled = $false
    $btnBrowse.Enabled = $false
    $btnPickFileLogo.Enabled = $false
    $btnOfflineRuntime.Enabled = $false
    [System.Windows.Forms.Application]::DoEvents()
    try {
      $targetDir = Expand-InstallPath $txtPath.Text
      Set-UiStatus 4 'جاري التحقق من صلاحيات مجلد التثبيت...'
      try {
        if (-not (Test-Path -LiteralPath $targetDir)) { New-Item -ItemType Directory -Path $targetDir -Force | Out-Null }
        $probeFile = Join-Path $targetDir '.write-test.tmp'
        'ok' | Out-File -LiteralPath $probeFile -Encoding ASCII -Force
        Remove-Item -LiteralPath $probeFile -Force -ErrorAction SilentlyContinue
      } catch {
        throw "لا توجد صلاحية كتابة في مجلد التثبيت ($targetDir). يرجى اختيار مجلد داخل AppData\\Local\\Programs أو تشغيل المثبّت كمسؤول."
      }

      $runtimeSrcDir = Ensure-NativeDesktopRuntime

      Set-UiStatus 71 'جاري إغلاق أي نسخة مفتوحة وتجهيز ${psExe}...'
      if (-not (Test-Path -LiteralPath $targetDir)) { New-Item -ItemType Directory -Path $targetDir -Force | Out-Null }

      $exeBase = [System.IO.Path]::GetFileNameWithoutExtension('${psExe}')
      Get-Process -Name $exeBase -ErrorAction SilentlyContinue | ForEach-Object {
        try {
          $_.CloseMainWindow() | Out-Null
          if (-not $_.WaitForExit(1500)) {
            $_.Kill()
            $_.WaitForExit(3000) | Out-Null
          }
        } catch {}
      }
      Start-Sleep -Milliseconds 300

      # Clean background copy of native runtime into targetDir (never nests folders)
      Copy-DirectoryClean $runtimeSrcDir $targetDir 72 10 'جاري نسخ محرك الويندوز المستقل'

      # Rename standalone engine binary to branded native app executable
      $rawExe = Join-Path $targetDir 'electron.exe'
      $brandedExe = Join-Path $targetDir '${psExe}'
      if ((Test-Path -LiteralPath $rawExe) -and ($rawExe -ne $brandedExe)) {
        for ($rnTry = 0; $rnTry -lt 5; $rnTry++) {
          try {
            if (Test-Path -LiteralPath $brandedExe) { Remove-Item -LiteralPath $brandedExe -Force -ErrorAction Stop }
            Rename-Item -LiteralPath $rawExe -NewName '${psExe}' -Force -ErrorAction Stop
            break
          } catch {
            if ($rnTry -eq 4) { throw }
            Start-Sleep -Milliseconds (300 * ($rnTry + 1))
          }
        }
      }

      Set-UiStatus 83 'جاري دمج ملفات التطبيق الأوفلاين واللوجوهات المخصصة...'
      $resourcesDir = Join-Path $targetDir 'resources'
      $defaultAsar = Join-Path $resourcesDir 'default_app.asar'
      if (Test-Path -LiteralPath $defaultAsar) { Remove-Item -LiteralPath $defaultAsar -Force -ErrorAction SilentlyContinue }

      $resAppDir = Join-Path $resourcesDir 'app'
      if (Test-Path -LiteralPath $resAppDir) {
        for ($raTry = 0; $raTry -lt 4; $raTry++) {
          try {
            Remove-Item -LiteralPath $resAppDir -Recurse -Force -ErrorAction Stop
            break
          } catch {
            if ($raTry -eq 3) { throw }
            Start-Sleep -Milliseconds (250 * ($raTry + 1))
          }
        }
      }
      New-Item -ItemType Directory -Path $resAppDir -Force | Out-Null

      Copy-DirectoryClean $sourceAppDir (Join-Path $resAppDir 'dist') 83 7 'جاري نسخ ملفات التطبيق الأوفلاين'
      Copy-DirectoryClean $sourceElectronDir (Join-Path $resAppDir 'electron') 90 2 'جاري تجهيز ملفات التشغيل'

      $pkgJsonSrc = Join-Path $packageRoot 'package.json'
      $cfgJsonSrc = Join-Path $packageRoot 'desktop-config.json'
      if (-not (Test-Path -LiteralPath $pkgJsonSrc) -or -not (Test-Path -LiteralPath $cfgJsonSrc)) {
        throw 'ملفات إعداد الحزمة ناقصة (package.json / desktop-config.json). يرجى فك ضغط الملف بالكامل ثم إعادة المحاولة.'
      }
      Copy-Item -LiteralPath $pkgJsonSrc -Destination (Join-Path $resAppDir 'package.json') -Force
      Copy-Item -LiteralPath $cfgJsonSrc -Destination (Join-Path $resAppDir 'desktop-config.json') -Force
      $uninstSrc = Join-Path $installerDir 'Uninstall-MotionTools.bat'
      if (Test-Path -LiteralPath $uninstSrc) {
        Copy-Item -LiteralPath $uninstSrc -Destination (Join-Path $targetDir 'Uninstall-MotionTools.bat') -Force
      }

      $iconSrc = Join-Path $installerDir 'app-icon.ico'
      $iconDst = Join-Path $targetDir 'app-icon.ico'
      if (Test-Path -LiteralPath $iconSrc) {
        Copy-Item -LiteralPath $iconSrc -Destination $iconDst -Force
        Copy-Item -LiteralPath $iconSrc -Destination (Join-Path $resAppDir 'app-icon.ico') -Force
      }

      # Dedicated SVGA File Icon (separate from app/site logo)
      $fileIconSrc = Join-Path $installerDir 'svga-file-icon.ico'
      $fileIconDst = Join-Path $targetDir 'svga-file-icon.ico'
      if ($script:customFileLogoPath -and (Test-Path -LiteralPath $script:customFileLogoPath)) {
        try { Write-IcoFromImageFile $script:customFileLogoPath $fileIconDst | Out-Null } catch {}
      }
      if (-not (Test-Path -LiteralPath $fileIconDst)) {
        if (Test-Path -LiteralPath $fileIconSrc) { Copy-Item -LiteralPath $fileIconSrc -Destination $fileIconDst -Force }
        elseif (Test-Path -LiteralPath $iconDst) { Copy-Item -LiteralPath $iconDst -Destination $fileIconDst -Force }
      }

      Set-UiStatus 94 'جاري إنشاء اختصارات الويندوز وربط ملفات SVGA بالتطبيق المستقل...'
      $wsShell = New-Object -ComObject WScript.Shell

      # Start Menu Shortcut pointing DIRECTLY to ${psExe}
      $startMenuDir = Join-Path $env:APPDATA 'Microsoft\\Windows\\Start Menu\\Programs'
      if (-not (Test-Path $startMenuDir)) { New-Item -ItemType Directory -Path $startMenuDir -Force | Out-Null }
      $smShortcut = $wsShell.CreateShortcut((Join-Path $startMenuDir '${psShortcut}'))
      $smShortcut.TargetPath = $brandedExe
      $smShortcut.WorkingDirectory = $targetDir
      $smShortcut.Description = '${psBrand} - ${psApp} (v${psVer})'
      if (Test-Path -LiteralPath $iconDst) { $smShortcut.IconLocation = "$iconDst,0" }
      $smShortcut.Save()

      # Desktop Shortcut pointing DIRECTLY to ${psExe}
      if ($chkDesktop.Checked) {
        $desktopDir = [Environment]::GetFolderPath('Desktop')
        $deskShortcut = $wsShell.CreateShortcut((Join-Path $desktopDir '${psShortcut}'))
        $deskShortcut.TargetPath = $brandedExe
        $deskShortcut.WorkingDirectory = $targetDir
        $deskShortcut.Description = '${psBrand} - ${psApp} (v${psVer})'
        if (Test-Path -LiteralPath $iconDst) { $deskShortcut.IconLocation = "$iconDst,0" }
        $deskShortcut.Save()
      }

      # Register in Windows Add/Remove Programs (HKCU)
      $regPath = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${psAppId}'
      if (-not (Test-Path $regPath)) { New-Item -Path $regPath -Force | Out-Null }
      $uninstallBatPath = Join-Path $targetDir 'Uninstall-MotionTools.bat'
      Set-ItemProperty -Path $regPath -Name 'DisplayName' -Value '${psBrand} · ${psApp} (v${psVer})'
      Set-ItemProperty -Path $regPath -Name 'DisplayVersion' -Value '${psVer}'
      Set-ItemProperty -Path $regPath -Name 'Publisher' -Value '${psBrand}'
      Set-ItemProperty -Path $regPath -Name 'InstallLocation' -Value $targetDir
      Set-ItemProperty -Path $regPath -Name 'UninstallString' -Value ('"' + $uninstallBatPath + '"')
      if (Test-Path -LiteralPath $iconDst) { Set-ItemProperty -Path $regPath -Name 'DisplayIcon' -Value $iconDst }

      # Register Windows File Associations directly to "${psExe}" "%1"
      if ($chkAssoc.Checked) {
        try {
          $progId = '${psAppId}.File'
          $classesRoot = 'HKCU:\\Software\\Classes'
          $progKey = Join-Path $classesRoot $progId
          $openCmd = ('"' + $brandedExe + '" "%1"')
          $activeFileIcon = if (Test-Path -LiteralPath $fileIconDst) { $fileIconDst } else { $iconDst }

          New-Item -Path $progKey -Force | Out-Null
          Set-ItemProperty -Path $progKey -Name '(default)' -Value '${psBrand} · ${psApp} Animation'
          Set-ItemProperty -Path $progKey -Name 'FriendlyTypeName' -Value '${psBrand} · ${psApp}'

          $appMetaKey = Join-Path $progKey 'Application'
          New-Item -Path $appMetaKey -Force | Out-Null
          Set-ItemProperty -Path $appMetaKey -Name 'ApplicationName' -Value '${psBrand} · ${psApp}'
          Set-ItemProperty -Path $appMetaKey -Name 'ApplicationDescription' -Value 'تطبيق ويندوز مستقل لتشغيل ومعالجة ملفات SVGA والرسوم المتحركة'
          if (Test-Path -LiteralPath $activeFileIcon) {
            Set-ItemProperty -Path $appMetaKey -Name 'ApplicationIcon' -Value "$activeFileIcon,0"
            $defIconKey = Join-Path $progKey 'DefaultIcon'
            New-Item -Path $defIconKey -Force | Out-Null
            Set-ItemProperty -Path $defIconKey -Name '(default)' -Value "$activeFileIcon,0"
          }

          $shellOpenKey = Join-Path $progKey 'shell\\open'
          New-Item -Path $shellOpenKey -Force | Out-Null
          Set-ItemProperty -Path $shellOpenKey -Name '(default)' -Value 'فتح في ${psApp}'
          if (Test-Path -LiteralPath $activeFileIcon) { Set-ItemProperty -Path $shellOpenKey -Name 'Icon' -Value "$activeFileIcon,0" }
          $cmdKey = Join-Path $shellOpenKey 'command'
          New-Item -Path $cmdKey -Force | Out-Null
          Set-ItemProperty -Path $cmdKey -Name '(default)' -Value $openCmd

          foreach ($primaryExt in @(${WINDOWS_PRIMARY_OWNED_EXTENSIONS.map((e) => `'${e}'`).join(', ')})) {
            $extKey = Join-Path $classesRoot $primaryExt
            New-Item -Path $extKey -Force | Out-Null
            Set-ItemProperty -Path $extKey -Name '(default)' -Value $progId
            if (Test-Path -LiteralPath $activeFileIcon) {
              $extIconKey = Join-Path $extKey 'DefaultIcon'
              New-Item -Path $extIconKey -Force | Out-Null
              Set-ItemProperty -Path $extIconKey -Name '(default)' -Value "$activeFileIcon,0"
            }
            $owpKey = Join-Path $extKey 'OpenWithProgids'
            New-Item -Path $owpKey -Force | Out-Null
            New-ItemProperty -Path $owpKey -Name $progId -Value '' -PropertyType String -Force | Out-Null
          }

          foreach ($anyExt in @(${WINDOWS_OPEN_WITH_EXTENSIONS.map((e) => `'${e}'`).join(', ')})) {
            $extKey = Join-Path $classesRoot $anyExt
            $owpKey = Join-Path $extKey 'OpenWithProgids'
            New-Item -Path $owpKey -Force | Out-Null
            New-ItemProperty -Path $owpKey -Name $progId -Value '' -PropertyType String -Force | Out-Null
          }

          if (-not ([System.Management.Automation.PSTypeName]'Win32ShellNotify.Native').Type) {
            Add-Type -Namespace Win32ShellNotify -Name Native -MemberDefinition '[System.Runtime.InteropServices.DllImport("shell32.dll")] public static extern void SHChangeNotify(uint wEventId, uint uFlags, System.IntPtr dwItem1, System.IntPtr dwItem2);' -ErrorAction SilentlyContinue
          }
          [Win32ShellNotify.Native]::SHChangeNotify(0x08000000, 0x0000, [IntPtr]::Zero, [IntPtr]::Zero)
        } catch {}
      }

      Set-UiStatus 100 'تم التثبيت بنجاح! التطبيق المستقل (${psExe}) جاهز بدون متصفحات'
      $btnInstall.Text = 'تم التثبيت ✓'
      $script:isInstalling = $false

      if ($chkLaunch.Checked -and (Test-Path -LiteralPath $brandedExe)) {
        try {
          Start-Process -FilePath $brandedExe -WorkingDirectory $targetDir
        } catch {}
        Start-Sleep -Milliseconds 600
        $form.Close()
      }
    } catch {
      $script:isInstalling = $false
      $errMsg = $_.Exception.Message
      try { $_.Exception.ToString() | Out-File -FilePath $logFile -Encoding UTF8 } catch {}
      Set-UiStatus 0 ('خطأ أثناء التثبيت: ' + $errMsg)
      [System.Windows.Forms.MessageBox]::Show("تعذر إكمال التثبيت:\`r\`n$errMsg\`r\`n\`r\`nإذا كان الجهاز بدون إنترنت، يمكنك اختيار ملف $runtimeZipName عبر زر 'محرك أوفلاين (.zip)'.\`r\`nLog: $logFile", $appBannerTitle, 0, 16) | Out-Null
      $btnInstall.Enabled = $true
      $btnBrowse.Enabled = $true
      $btnPickFileLogo.Enabled = $true
      $btnOfflineRuntime.Enabled = $true
    }
  })

  $form.Add_Shown({
    try {
      $form.TopMost = $true
      $form.Activate()
      $form.BringToFront()
      $form.TopMost = $false
    } catch {}
  })

  [void]$form.ShowDialog()
} catch {
  $errText = $_.Exception.ToString()
  try { $errText | Out-File -FilePath $logFile -Encoding UTF8 } catch {}
  [System.Windows.Forms.MessageBox]::Show("تعذر فتح مثبّت التطبيق:\`r\`n$($_.Exception.Message)\`r\`nLog: $logFile", '${psBrand} · ${psApp}', 0, 16) | Out-Null
}
`;
}

/**
 * Generates an optional single-file redistributable Windows EXE builder script
 * (`Build-Standalone-EXE.bat`) inside the downloaded package so Admins can compile
 * a single-file NSIS Setup.exe + Portable.exe using electron-builder.
 */
export function generateStandaloneExeBuilderBat(opts: {
  appName: string;
  version: string;
}): string {
  const safeApp = sanitizeWindowsAppName(opts.appName, 'MotionTools');
  const slug = sanitizeWindowsAsciiSlug(safeApp, 'MotionTools');
  return (
    '@echo off\r\n' +
    'chcp 65001 >nul\r\n' +
    'setlocal\r\n' +
    `echo ========================================================\r\n` +
    `echo   ${slug} v${opts.version} - Standalone Windows Setup.exe Builder\r\n` +
    `echo   100%% Browser-Free Native Electron Desktop App\r\n` +
    `echo ========================================================\r\n` +
    'where node >nul 2>nul\r\n' +
    'if errorlevel 1 (\r\n' +
    '  echo [INFO] Node.js is only required to compile a single-file Setup.exe.\r\n' +
    '  echo [INFO] To install directly right now without Node.js, run Setup-' +
    slug +
    '.bat instead.\r\n' +
    '  pause\r\n' +
    '  exit /b 1\r\n' +
    ')\r\n' +
    'if not exist "dist\\index.html" (\r\n' +
    '  xcopy /E /I /Y "app" "dist" >nul\r\n' +
    ')\r\n' +
    'if exist "installer\\app-icon.ico" copy /Y "installer\\app-icon.ico" "app-icon.ico" >nul\r\n' +
    'if exist "installer\\svga-file-icon.ico" copy /Y "installer\\svga-file-icon.ico" "svga-file-icon.ico" >nul\r\n' +
    'call npm install --no-audit --no-fund\r\n' +
    'if errorlevel 1 ( pause & exit /b 1 )\r\n' +
    'call npx electron-builder --win --config electron-builder.yml\r\n' +
    'if errorlevel 1 ( pause & exit /b 1 )\r\n' +
    'echo.\r\n' +
    'echo [OK] Standalone Windows Setup.exe created in: %cd%\\release\r\n' +
    'explorer "%cd%\\release"\r\n' +
    'pause\r\n'
  );
}

/**
 * Backwards-compatible helper: returns the pure native WinForms installer script.
 */
export function generateWindowsInstallerServerPs1(opts: {
  brandTitle: string;
  appName: string;
  version: string;
  appId?: string;
  instanceTag?: string;
}): string {
  return generateNativeWindowsInstallerPs1(opts);
}

export interface OfflineRuntimeOptions {
  appName: string;
  version?: string;
  appId?: string;
  preferredPort?: number;
}

/**
 * Backwards-compatible native desktop launcher script (100% browser-free:
 * directly launches the installed `<AppName>.exe` with optional file argument).
 */
export function generateOfflineRuntimePs1(input: string | OfflineRuntimeOptions): string {
  const opts = typeof input === 'string' ? { appName: input } : input;
  const cleanName = sanitizeWindowsAppName(opts.appName, 'MotionTools');
  const cleanVer = sanitizeWindowsVersion(opts.version || WINDOWS_APP_VERSION, WINDOWS_APP_VERSION);
  const appId = escapePsSingle(opts.appId || computeWindowsAppInstanceId(cleanName, cleanVer));
  const exeName = escapePsSingle(formatWindowsExeName(cleanName));
  const safeName = escapePsSingle(cleanName);
  const safeVer = escapePsSingle(cleanVer);

  return `# ${safeName} v${safeVer} — Native Standalone Windows Desktop Launcher (100% Browser-Free)
param(
  [string]$OpenFile = ''
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$expectedAppId = '${appId}'
$installRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$nativeExe = Join-Path $installRoot '${exeName}'

if (-not (Test-Path -LiteralPath $nativeExe)) {
  [System.Windows.Forms.MessageBox]::Show("لم يتم العثور على التطبيق المستقل: $nativeExe", "${safeName} v${safeVer}", 0, 16) | Out-Null
  exit 1
}

if (-not [string]::IsNullOrWhiteSpace($OpenFile)) {
  $trimmed = $OpenFile.Trim().Trim('"')
  Start-Process -FilePath $nativeExe -ArgumentList """$trimmed""" -WorkingDirectory $installRoot
} else {
  Start-Process -FilePath $nativeExe -WorkingDirectory $installRoot
}
`;
}

/**
 * Backwards-compatible static reference HTML preview of the installer layout.
 * Note: The actual Windows installer now opens as a 100% Native WinForms Form (zero browser).
 */
export function generateWindowsInstallerHtml(opts: {
  brandTitle: string;
  appName: string;
  subtitle?: string;
  installDir: string;
  createDesktopShortcut: boolean;
  launchAfterInstall: boolean;
  associateFiles?: boolean;
  version: string;
  hasLogo: boolean;
  hasFileLogo?: boolean;
  hasIcon?: boolean;
}): string {
  const safeBrand = escapeHtml(opts.brandTitle || 'Ahmed Pro SVGA');
  const safeApp = escapeHtml(opts.appName || 'MotionTools');
  const safeSubtitle = escapeHtml(opts.subtitle || 'تطبيق ويندوز مستقل حقيقي بدون متصفحات');
  const safeVersion = escapeHtml(opts.version || WINDOWS_APP_VERSION);
  const safeDir = escapeHtml(opts.installDir || DEFAULT_WINDOWS_INSTALL_PATH);
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>تثبيت التطبيق — ${safeBrand} · ${safeApp} (v${safeVersion})</title>
  ${opts.hasIcon ? '<link rel="icon" href="./app-icon.ico" />' : ''}
</head>
<body style="background:#0c0b14;color:#f8fafc;font-family:'Segoe UI',Tahoma,sans-serif;padding:24px;">
  <h1 style="color:#fbbf24;margin:0">${safeBrand}</h1>
  <h2 style="margin:6px 0">${safeApp}</h2>
  <p>${safeSubtitle}</p>
  <p>مجلد التثبيت: <code dir="ltr">${safeDir}</code></p>
  <ul>
    <li>إضافة اختصار على سطح المكتب: ${opts.createDesktopShortcut ? 'نعم' : 'لا'}</li>
    <li>تشغيل التطبيق بعد التثبيت: ${opts.launchAfterInstall ? 'نعم' : 'لا'}</li>
    <li>ربط ملفات SVGA: ${opts.associateFiles !== false ? 'نعم' : 'لا'}</li>
  </ul>
</body>
</html>`;
}

export function generateSetupBatchScript(opts?: {
  zipFileName?: string;
  batFileName?: string;
  appName?: string;
}): string {
  const zipName = opts?.zipFileName || WINDOWS_INSTALLER_ZIP_NAME;
  const batName = opts?.batFileName || WINDOWS_SETUP_BAT_NAME;
  const appLabel = sanitizeWindowsAsciiSlug(opts?.appName || 'MotionTools', 'MotionTools');
  return (
    '@echo off\r\n' +
    'setlocal\r\n' +
    'chcp 65001 >nul\r\n' +
    'set "ROOT_DIR=%~dp0"\r\n' +
    'set "PS_SCRIPT=%ROOT_DIR%installer\\installer-gui.ps1"\r\n' +
    'set "PS_EXE=%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"\r\n' +
    'if not exist "%PS_EXE%" set "PS_EXE=powershell.exe"\r\n' +
    'if not exist "%PS_SCRIPT%" (\r\n' +
    `  echo [${appLabel}] Error: Please extract ${zipName} completely before running ${batName}.\r\n` +
    '  pause\r\n' +
    '  exit /b 1\r\n' +
    ')\r\n' +
    `echo [${appLabel}] Opening Windows Installer, please wait...\r\n` +
    '"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "if ($env:PS_SCRIPT -and (Test-Path -LiteralPath $env:PS_SCRIPT)) { Unblock-File -LiteralPath $env:PS_SCRIPT -ErrorAction SilentlyContinue }" >nul 2>nul\r\n' +
    '"%PS_EXE%" -STA -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%PS_SCRIPT%"\r\n' +
    'if errorlevel 1 (\r\n' +
    `  echo [${appLabel}] Installer could not launch (exit code %errorlevel%).\r\n` +
    '  pause\r\n' +
    '  exit /b %errorlevel%\r\n' +
    ')\r\n'
  );
}

async function fetchOfflineBundleManifest(): Promise<{
  manifest: OfflineManifest;
  basePrefix: string;
}> {
  try {
    let devRes = await fetch('/api/windows-offline-manifest', { cache: 'no-store' });
    if (devRes.ok) {
      const contentType = devRes.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        let data = (await devRes.json()) as OfflineManifest;
        const hasStudioPro =
          Array.isArray(data?.files) && data.files.some((f) => f.startsWith('svga-studio-pro/'));
        const hasGenius =
          Array.isArray(data?.files) && data.files.some((f) => f.startsWith('svga-genius/'));
        const hasSmartAssetCutter =
          Array.isArray(data?.files) && data.files.some((f) => f.startsWith('smart-asset-cutter/'));
        if (!hasStudioPro || !hasGenius || !hasSmartAssetCutter) {
          const rebuilt = await fetch('/api/windows-offline-manifest?rebuild=1', { cache: 'no-store' }).catch(
            () => null
          );
          if (rebuilt?.ok) {
            data = (await rebuilt.json()) as OfflineManifest;
          }
        }
        if (data && Array.isArray(data.files) && data.files.length > 0) {
          return { manifest: data, basePrefix: '/__offline_dist__/' };
        }
      }
    }
  } catch {
    // Fall through to production manifest
  }

  const prodRes = await fetch('./offline-manifest.json', { cache: 'no-store' });
  if (prodRes.ok) {
    const data = (await prodRes.json()) as OfflineManifest;
    if (data && Array.isArray(data.files) && data.files.length > 0) {
      return { manifest: data, basePrefix: './' };
    }
  }

  throw new Error('Could not load offline application manifest.');
}

function injectOfflineBrandingIntoIndexHtml(
  rawHtml: string,
  branding: {
    appName: string;
    brandTitle: string;
    version: string;
    hasCustomAppLogo: boolean;
    appLogoPath: string;
  }
): string {
  const safeTitle = `${escapeHtml(branding.appName)} v${escapeHtml(branding.version)} — ${escapeHtml(branding.brandTitle)}`;
  let html = stripExternalLinksForDesktopHtml(rawHtml);
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  const payloadJson = JSON.stringify({ ...branding, browserFree: true }).replace(/</g, '\\u003c');
  const scriptTag = `<script>window.__MOTIONTOOLS_DESKTOP_BRANDING__=${payloadJson};</script>`;
  if (html.includes('</head>')) {
    html = html.replace('</head>', `  ${scriptTag}\n</head>`);
  } else {
    html = `${scriptTag}\n${html}`;
  }
  return html;
}

/**
 * Packages the complete MotionTools Native Standalone Windows Desktop Application
 * (100% browser-free: native WinForms GUI installer + standalone Electron desktop engine
 * + embedded app:// protocol + zero external browser links + custom logos & SVGA file icon).
 */
export async function buildAndDownloadWindowsInstallerPackage(
  options: WindowsInstallerBuildOptions
): Promise<{ fileName: string; setupBatName: string; fileCount: number; downloadUrl?: string }> {
  const {
    brandTitle = 'Ahmed Pro SVGA',
    appName = 'MotionTools',
    logoUrl,
    appLogoUrl,
    windowsIconLogoUrl,
    installerUiLogoUrl,
    svgaFileIconLogoUrl,
    subtitle,
    instanceTag,
    createDesktopShortcut = true,
    launchAfterInstall = true,
    associateFiles = true,
    version = WINDOWS_APP_VERSION,
    onProgress,
  } = options;

  const cleanAppName = sanitizeWindowsAppName(appName, 'MotionTools');
  const cleanBrandTitle = sanitizeWindowsAppName(brandTitle, 'Ahmed Pro SVGA');
  const cleanVersion = sanitizeWindowsVersion(version, WINDOWS_APP_VERSION);
  const cleanTag = instanceTag ? sanitizeWindowsAsciiSlug(instanceTag, '') : '';
  const appId = computeWindowsAppInstanceId(cleanAppName, cleanVersion, cleanTag);
  const exeName = formatWindowsExeName(cleanAppName);
  const zipFileName = formatWindowsInstallerZipName(cleanAppName, cleanVersion, cleanTag);
  const setupBatName = formatWindowsSetupBatName(cleanAppName);
  const shortcutFileName = cleanTag
    ? `${cleanAppName} v${cleanVersion} (${cleanTag}).lnk`
    : `${cleanAppName} v${cleanVersion}.lnk`;

  onProgress?.(
    6,
    'جاري تحضير حزمة تطبيق الويندوز المستقل (بدون متصفحات)...',
    'Preparing standalone browser-free Windows desktop bundle...'
  );

  const { manifest, basePrefix } = await fetchOfflineBundleManifest();
  const zip = new JSZip();

  onProgress?.(
    14,
    'جاري تجهيز أيقونة التطبيق المستقل ولوجو ملفات SVGA...',
    'Generating standalone app icon & SVGA file icon...'
  );
  const [uiLogoResolved, winIconResolved, appLogoResolved, fileIconResolved] = await Promise.all([
    resolveLogoPngAndIco(installerUiLogoUrl, logoUrl),
    resolveLogoPngAndIco(windowsIconLogoUrl, installerUiLogoUrl || logoUrl),
    resolveLogoPngAndIco(appLogoUrl, installerUiLogoUrl || logoUrl),
    resolveLogoPngAndIco(svgaFileIconLogoUrl, windowsIconLogoUrl || installerUiLogoUrl || logoUrl),
  ]);

  const hasCustomAppLogo = Boolean(
    (appLogoUrl && appLogoUrl.trim()) ||
      (logoUrl && logoUrl.trim() && logoUrl.trim() !== './logo.png')
  );

  // 1. Native WinForms Installer (100% browser-free) + Uninstaller + Icons
  const installerFolder = zip.folder('installer')!;
  installerFolder.file(
    'installer-gui.ps1',
    encodeUtf8WithBom(
      generateNativeWindowsInstallerPs1({
        brandTitle: cleanBrandTitle,
        appName: cleanAppName,
        subtitle,
        version: cleanVersion,
        appId,
        instanceTag: cleanTag,
        createDesktopShortcut,
        launchAfterInstall,
        associateFiles,
      })
    )
  );
  installerFolder.file(
    'Uninstall-MotionTools.bat',
    '@echo off\r\n' +
      'chcp 65001 >nul\r\n' +
      `echo Uninstalling "${cleanAppName} v${cleanVersion}"...\r\n` +
      `taskkill /F /IM "${exeName}" >nul 2>nul\r\n` +
      `del /f /q "%USERPROFILE%\\Desktop\\${shortcutFileName}" 2>nul\r\n` +
      `del /f /q "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\${shortcutFileName}" 2>nul\r\n` +
      `reg delete "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${appId}" /f 2>nul\r\n` +
      `reg delete "HKCU\\Software\\Classes\\${appId}.File" /f 2>nul\r\n` +
      WINDOWS_OPEN_WITH_EXTENSIONS.map(
        (ext) =>
          `reg delete "HKCU\\Software\\Classes\\${ext}\\OpenWithProgids" /v "${appId}.File" /f 2>nul\r\n`
      ).join('') +
      'set "APP_DIR=%~dp0"\r\n' +
      'if "%APP_DIR:~-1%"=="\\" set "APP_DIR=%APP_DIR:~0,-1%"\r\n' +
      `echo "${cleanAppName} v${cleanVersion}" uninstalled successfully.\r\n` +
      'cd /d "%TEMP%"\r\n' +
      'start "" /b cmd /c ""ping -n 3 127.0.0.1 >nul & rmdir /s /q "%APP_DIR%"""\r\n'
  );

  if (uiLogoResolved.pngBytes) installerFolder.file('logo.png', uiLogoResolved.pngBytes);
  if (winIconResolved.icoBytes) installerFolder.file('app-icon.ico', winIconResolved.icoBytes);
  if (fileIconResolved.pngBytes) installerFolder.file('file-logo.png', fileIconResolved.pngBytes);
  if (fileIconResolved.icoBytes) {
    installerFolder.file('svga-file-icon.ico', fileIconResolved.icoBytes);
  }

  // 2. Embedded Standalone Electron Native Desktop Engine (app:// protocol, zero external links)
  const electronFolder = zip.folder('electron')!;
  electronFolder.file(
    'main.cjs',
    generateEmbeddedElectronMainCjs({
      brandTitle: cleanBrandTitle,
      appName: cleanAppName,
      version: cleanVersion,
      appId,
    })
  );
  electronFolder.file('preload.cjs', generateEmbeddedElectronPreloadCjs());

  const defaultServerBaseUrl =
    typeof window !== 'undefined' &&
    /^https:/i.test(window.location.origin) &&
    !/^https:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(window.location.origin)
      ? window.location.origin.replace(/^(https:\/\/)ais-dev-/i, '$1ais-pre-').replace(/\/+$/, '')
      : undefined;

  zip.file(
    'desktop-config.json',
    JSON.stringify(
      {
        appName: cleanAppName,
        brandTitle: cleanBrandTitle,
        version: cleanVersion,
        appId,
        exeName,
        browserFree: true,
        ...(defaultServerBaseUrl ? { serverBaseUrl: defaultServerBaseUrl } : {}),
      },
      null,
      2
    )
  );
  zip.file(
    'package.json',
    JSON.stringify(
      {
        name: sanitizeWindowsAsciiSlug(cleanAppName, 'motiontools').toLowerCase(),
        version: /^\d+\.\d+\.\d+/.test(cleanVersion) ? cleanVersion : WINDOWS_APP_VERSION,
        private: true,
        description: `${cleanBrandTitle} · ${cleanAppName} Standalone Windows Desktop App`,
        main: 'electron/main.cjs',
        devDependencies: {
          electron: `^${ELECTRON_RUNTIME_VERSION}`,
          'electron-builder': '^25.1.8',
        },
      },
      null,
      2
    )
  );
  zip.file(
    'electron-builder.yml',
    generatePackageElectronBuilderYml({
      brandTitle: cleanBrandTitle,
      appName: cleanAppName,
      version: cleanVersion,
      appId,
    })
  );

  // 3. Root one-click Windows Setup Launcher + Optional Single-File EXE Builder
  const setupBatContent = generateSetupBatchScript({
    zipFileName,
    batFileName: setupBatName,
    appName: cleanAppName,
  });
  zip.file(setupBatName, setupBatContent);
  zip.file(
    'Build-Standalone-EXE.bat',
    generateStandaloneExeBuilderBat({
      appName: cleanAppName,
      version: cleanVersion,
    })
  );
  zip.file(
    'README-WINDOWS.txt',
    `====================================================================\r\n` +
      `  ${cleanBrandTitle} · ${cleanAppName} (Native Windows x64 v${cleanVersion})\r\n` +
      `  Executable: ${exeName} | 100% Browser-Free | Zero External Links\r\n` +
      `====================================================================\r\n\r\n` +
      `1. Extract this entire ZIP folder (${zipFileName}) anywhere on your PC.\r\n` +
      `2. Double-click "${setupBatName}" to open the native Windows Installer.\r\n` +
      `   (Does NOT use Edge, Chrome, Firefox, or any web browser!)\r\n` +
      `3. Click "تثبيت التطبيق" — installs real standalone "${exeName}" with\r\n` +
      `   Desktop & Start Menu shortcuts and direct .svga file associations.\r\n` +
      `4. (Optional) To compile a single-file redistributable Setup.exe,\r\n` +
      `   run "Build-Standalone-EXE.bat".\r\n`
  );

  // 4. Bundle all built offline web app files inside app/ (stripping external CDN links)
  const appFolder = zip.folder('app')!;
  const files = manifest.files.filter((f) => f && !/^assets\/ort-wasm.*\.wasm$/i.test(f));
  let completed = 0;

  const customLogoTargetFiles = new Set([
    'logo.png',
    'pwa-192x192.png',
    'pwa-512x512.png',
    'pwa-maskable-512x512.png',
    'favicon-32x32.png',
    'apple-touch-icon.png',
  ]);

  // Per-file compression: STORE already-compressed media/binaries instantly and use fast DEFLATE level 1
  // for compressible text/code/wasm assets (cuts ZIP build time from minutes to a few seconds).
  const getZipEntryOpts = (entryPath: string): JSZip.JSZipFileOptions =>
    /\.(?:png|jpe?g|webp|gif|apng|ico|mp4|webm|mov|mp3|ogg|wav|woff2?|zip|gz|br|svga)$/i.test(entryPath)
      ? { compression: 'STORE' }
      : { compression: 'DEFLATE', compressionOptions: { level: 1 } };

  if (appLogoResolved.pngBytes) {
    appFolder.file('desktop-app-logo.png', appLogoResolved.pngBytes, getZipEntryOpts('desktop-app-logo.png'));
  }
  if (winIconResolved.icoBytes) {
    appFolder.file('favicon.ico', winIconResolved.icoBytes, getZipEntryOpts('favicon.ico'));
  }

  const fetchAssetWithRetry = async (url: string): Promise<Response> => {
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (res.ok) return res;
        lastErr = new Error(`HTTP ${res.status}`);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Failed to fetch asset');
  };

  const batchSize = 14;
  let lastProgressAt = 0;
  for (let i = 0; i < files.length; i += batchSize) {
    const batch = files.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (relPath) => {
        const cleanRel = relPath.replace(/^\/+/, '');
        if (cleanRel === 'index.html') {
          const res = await fetchAssetWithRetry(`${basePrefix}${cleanRel}`).catch(() => {
            throw new Error(`Failed to bundle asset: ${cleanRel}`);
          });
          const rawHtml = await res.text();
          const brandedHtml = injectOfflineBrandingIntoIndexHtml(rawHtml, {
            appName: cleanAppName,
            brandTitle: cleanBrandTitle,
            version: cleanVersion,
            hasCustomAppLogo: Boolean(appLogoResolved.pngBytes && hasCustomAppLogo),
            appLogoPath: './desktop-app-logo.png',
          });
          appFolder.file(cleanRel, brandedHtml, getZipEntryOpts(cleanRel));
        } else if (cleanRel.endsWith('.html')) {
          const res = await fetchAssetWithRetry(`${basePrefix}${cleanRel}`).catch(() => {
            throw new Error(`Failed to bundle asset: ${cleanRel}`);
          });
          const rawHtml = await res.text();
          appFolder.file(cleanRel, stripExternalLinksForDesktopHtml(rawHtml), getZipEntryOpts(cleanRel));
        } else if (
          hasCustomAppLogo &&
          appLogoResolved.pngBytes &&
          customLogoTargetFiles.has(cleanRel)
        ) {
          appFolder.file(cleanRel, appLogoResolved.pngBytes, getZipEntryOpts(cleanRel));
        } else {
          const res = await fetchAssetWithRetry(`${basePrefix}${cleanRel}`).catch(() => {
            throw new Error(`Failed to bundle asset: ${cleanRel}`);
          });
          const ctype = (res.headers.get('content-type') || '').toLowerCase();
          if (
            ctype.includes('text/html') &&
            /\.(?:js|mjs|css|wasm|json|png|jpe?g|webp|gif|ico|svg)$/i.test(cleanRel)
          ) {
            throw new Error(`Invalid HTML response for static asset: ${cleanRel}`);
          }
          const buf = await res.arrayBuffer();
          appFolder.file(cleanRel, buf, getZipEntryOpts(cleanRel));
        }

        completed++;
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (completed === files.length || now - lastProgressAt >= 60) {
          lastProgressAt = now;
          const pct = 18 + Math.round((completed / files.length) * 62);
          onProgress?.(
            pct,
            `جاري تجميع ملفات التطبيق المستقل (${completed}/${files.length})...`,
            `Bundling standalone desktop files (${completed}/${files.length})...`
          );
        }
      })
    );
  }

  // Pre-seed current Video Links gallery & upload history into the desktop bundle if available
  try {
    const [gallerySeedRes, historySeedRes] = await Promise.all([
      fetch('/api/video-links/gallery', { cache: 'no-store' }).catch(() => null),
      fetch('/api/video-links/history', { cache: 'no-store' }).catch(() => null),
    ]);
    if (gallerySeedRes && gallerySeedRes.ok) {
      const galleryJson = await gallerySeedRes.json().catch(() => null);
      if (galleryJson && typeof galleryJson === 'object') {
        appFolder.file(
          'video-links-gallery.json',
          JSON.stringify(galleryJson, null, 2),
          getZipEntryOpts('video-links-gallery.json')
        );
      }
    }
    if (historySeedRes && historySeedRes.ok) {
      const historyJson = await historySeedRes.json().catch(() => null);
      if (Array.isArray(historyJson)) {
        appFolder.file(
          'video-links-history.json',
          JSON.stringify(historyJson, null, 2),
          getZipEntryOpts('video-links-history.json')
        );
      }
    }
  } catch {
    // Non-fatal: desktop app initializes clean defaults if seeds are unavailable
  }

  onProgress?.(
    85,
    'جاري ضغط حزمة المثبّت المستقل للويندوز (.zip)...',
    'Compressing standalone Windows setup package...'
  );
  let lastZipPct = -1;
  const blob = await zip.generateAsync(
    {
      type: 'blob',
    },
    (meta) => {
      const rounded = Math.round(meta.percent);
      if (rounded === lastZipPct && rounded < 100) return;
      lastZipPct = rounded;
      const pct = 85 + Math.round((meta.percent / 100) * 14);
      onProgress?.(
        Math.min(99, pct),
        `جاري إنشاء حزمة التثبيت (${rounded}%)...`,
        `Creating installer archive (${rounded}%)...`
      );
    }
  );

  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = zipFileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 300000);

  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent('motiontools:file-downloaded', {
          detail: {
            fileName: zipFileName,
            size: blob.size,
            blobUrl,
            mimeType: 'application/zip',
          },
        })
      );
    } catch {}
  }

  onProgress?.(
    100,
    '✅ تم تنزيل حزمة تطبيق الويندوز المستقل (بدون متصفحات) بنجاح!',
    '✅ Standalone browser-free Windows desktop installer downloaded!'
  );

  return { fileName: zipFileName, setupBatName, fileCount: files.length, downloadUrl: blobUrl };
}
