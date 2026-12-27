export interface GalleryCategory {
  id: string;
  name: string;
}

export interface GalleryVideo {
  id: string;
  name: string;
  link: string;
  thumb?: string;
  size: number;
  category: string;
  date: string;
}

export interface GalleryData {
  title: string;
  subtitle: string;
  whatsapp: string;
  accent: string;
  permanentBaseUrl?: string;
  categories: GalleryCategory[];
  videos: GalleryVideo[];
  publicId?: string;
  publicUrl?: string;
  publicSignature?: string;
  publicUpdatedAt?: string;
  publicExpiresAt?: string;
}

export function isLegacyPlainTextGalleryUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  return /^https?:\/\/files\.catbox\.moe\/[^?#]+\.html(?:[?#].*)?$/i.test(raw.trim());
}

const TEMPORARY_HOST_PATTERNS = [
  /(?:^|\.)ship\.place$/i,
  /(?:^|\.)ship\.page$/i,
  /(?:^|\.)gofile\.io$/i,
  /(?:^|\.)buzzheavier\.com$/i,
  /^litterbox\.catbox\.moe$/i,
  /(?:^|\.)tmpfiles\.org$/i,
  /(?:^|\.)file\.io$/i,
  /(?:^|\.)transfer\.sh$/i,
];

export function isTemporaryExpiringUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!isSafeHttpUrl(trimmed)) return false;
  if (isLegacyPlainTextGalleryUrl(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    return TEMPORARY_HOST_PATTERNS.some((re) => re.test(host));
  } catch {
    return false;
  }
}

export function isPermanentHostedUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!isSafeHttpUrl(trimmed)) return false;
  if (isTemporaryExpiringUrl(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host === 'files.catbox.moe' || host === 'catbox.moe') return true;
    if (host === 'pomf2.lain.la' || host === 'lain.la') return true;
    if (host === 'mega.nz' || host.endsWith('.mega.nz')) return true;
    if (/^\/g(?:\/[a-zA-Z0-9_-]{4,64})?\/?$/i.test(parsed.pathname)) return true;
    if (parsed.pathname.startsWith('/v/') && isSafeHostedVideoFilename(parsed.pathname.slice(3))) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function normalizePermanentBaseUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().replace(/\/+$/, '').slice(0, 300);
  if (!trimmed || !isSafeHttpUrl(trimmed) || isTemporaryExpiringUrl(trimmed)) {
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.origin;
  } catch {
    return undefined;
  }
}

export function needsGalleryRepublish(
  gallery: GalleryData,
  currentSignature: string,
  nowMs = Date.now()
): boolean {
  const hasContentOrExisting = gallery.videos.length > 0 || Boolean(gallery.publicUrl);
  if (!hasContentOrExisting) return false;
  if (!gallery.publicUrl || !isSafeHttpUrl(gallery.publicUrl)) return true;
  if (isLegacyPlainTextGalleryUrl(gallery.publicUrl)) return true;
  if (gallery.publicSignature !== currentSignature) return true;
  if (gallery.publicExpiresAt) {
    const expMs = Date.parse(gallery.publicExpiresAt);
    if (Number.isFinite(expMs) && expMs - nowMs < 24 * 60 * 60 * 1000) {
      return true;
    }
  }
  return false;
}

export function computeGalleryContentSignature(data: {
  title?: string;
  subtitle?: string;
  whatsapp?: string;
  accent?: string;
  categories?: GalleryCategory[];
  videos?: GalleryVideo[];
}): string {
  const cats = (data.categories || []).map((c) => `${c.id}:${c.name}`).join(',');
  const vids = (data.videos || [])
    .map((v) => `${v.id}|${v.name}|${v.link}|${v.thumb || ''}|${v.category}`)
    .join(';');
  return `v4\n${data.title || ''}\n${data.subtitle || ''}\n${data.whatsapp || ''}\n${data.accent || ''}\n${cats}\n${vids}`;
}

export interface UploadHistoryItem {
  id: string;
  name: string;
  size: number;
  link: string;
  thumb?: string;
  date: string;
}

export const DEFAULT_GALLERY_DATA: GalleryData = {
  title: 'موقع ديزاين أحمد',
  subtitle: 'معرض أعمالي — فيديوهات ومونتاج',
  whatsapp: '',
  accent: '#22d3a7',
  categories: [{ id: 'all', name: 'الكل' }],
  videos: [],
};

export const CATBOX_MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
export const POMF_MAX_UPLOAD_BYTES = 1024 * 1024 * 1024;
export const MAX_VIDEO_LINK_BYTES = Number.MAX_SAFE_INTEGER;

const SAFE_VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.mov',
  '.webm',
  '.mkv',
  '.avi',
  '.m4v',
  '.3gp',
  '.flv',
]);

const SAFE_ARCHIVE_EXTENSIONS = new Set([
  '.zip',
  '.rar',
  '.7z',
  '.tar',
  '.gz',
  '.tgz',
  '.bz2',
  '.xz',
]);

const SAFE_ANIMATED_IMAGE_EXTENSIONS = new Set([
  '.gif',
  '.webp',
  '.apng',
  '.png',
  '.jpg',
  '.jpeg',
]);

const SAFE_GIFT_VECTOR_EXTENSIONS = new Set([
  '.pag',
  '.svga',
]);

const SAFE_DIRECT_ASSET_EXTENSIONS = new Set([
  ...SAFE_ANIMATED_IMAGE_EXTENSIONS,
  ...SAFE_GIFT_VECTOR_EXTENSIONS,
]);

const SAFE_ASSET_MIME_MAP: Record<string, string> = {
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

function extractLowerExt(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().split('?')[0].split('#')[0].toLowerCase();
  const dotIdx = cleaned.lastIndexOf('.');
  if (dotIdx <= 0) return '';
  return cleaned.slice(dotIdx);
}

export function isArchiveFilename(raw: unknown): boolean {
  const ext = extractLowerExt(raw);
  return Boolean(ext) && SAFE_ARCHIVE_EXTENSIONS.has(ext);
}

export function isAnimatedImageFilename(raw: unknown): boolean {
  const ext = extractLowerExt(raw);
  return Boolean(ext) && SAFE_ANIMATED_IMAGE_EXTENSIONS.has(ext);
}

export function isGiftVectorFilename(raw: unknown): boolean {
  const ext = extractLowerExt(raw);
  return Boolean(ext) && SAFE_GIFT_VECTOR_EXTENSIONS.has(ext);
}

export function isDirectUploadAssetFilename(raw: unknown): boolean {
  const ext = extractLowerExt(raw);
  return Boolean(ext) && SAFE_DIRECT_ASSET_EXTENSIONS.has(ext);
}

export function getMediaFormatKind(
  raw: unknown
): 'archive' | 'image' | 'svga' | 'pag' | 'video' {
  const ext = extractLowerExt(raw);
  if (SAFE_ARCHIVE_EXTENSIONS.has(ext)) return 'archive';
  if (ext === '.svga') return 'svga';
  if (ext === '.pag') return 'pag';
  if (SAFE_ANIMATED_IMAGE_EXTENSIONS.has(ext)) return 'image';
  return 'video';
}

export function getSafeAssetMimeType(
  filename: string,
  fallback = 'application/octet-stream'
): string {
  const ext = extractLowerExt(filename);
  return (ext && SAFE_ASSET_MIME_MAP[ext]) || fallback;
}

export function isSafeHttpUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeHexColor(raw: unknown, fallback = '#22d3a7'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function sanitizeWhatsappNumber(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^\d+]/g, '').slice(0, 20);
}

export function buildGalleryWhatsAppHref(raw: unknown): string {
  const cleaned = sanitizeWhatsappNumber(raw).replace(/^\+/, '').replace(/^00/, '');
  if (!/^\d{6,18}$/.test(cleaned)) return '';
  return `https://wa.me/${cleaned}`;
}

export function sanitizeVideoFilename(raw: unknown, fallback = 'video.mp4'): string {
  if (typeof raw !== 'string') return fallback;
  // Normalize slashes and take basename to block directory traversal
  const normalized = raw.replace(/\\/g, '/').split('/').pop() || '';
  const stripped = normalized
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 140);
  return stripped || fallback;
}

export function getSafeVideoExtension(filename: string): string {
  const base = sanitizeVideoFilename(filename);
  const dotIdx = base.lastIndexOf('.');
  if (dotIdx <= 0) return '.mp4';
  const ext = base.slice(dotIdx).toLowerCase();
  if (
    SAFE_VIDEO_EXTENSIONS.has(ext) ||
    SAFE_ARCHIVE_EXTENSIONS.has(ext) ||
    SAFE_DIRECT_ASSET_EXTENSIONS.has(ext)
  ) {
    return ext;
  }
  return '.mp4';
}

export function isSafeHostedVideoFilename(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  return /^[a-zA-Z0-9_-]{4,80}\.(mp4|mov|webm|mkv|avi|m4v|3gp|flv|zip|rar|7z|tar|gz|tgz|bz2|xz|jpg|jpeg|png|webp|gif|apng|pag|svga)$/i.test(
    raw.trim()
  );
}

export function adaptGalleryLinksToOrigin(data: GalleryData, targetOrigin: string): GalleryData {
  const effectiveOrigin = normalizePermanentBaseUrl(data.permanentBaseUrl) || (isSafeHttpUrl(targetOrigin) ? targetOrigin : '');
  if (!effectiveOrigin) return data;
  const normalizedOrigin = effectiveOrigin.replace(/\/+$/, '');
  const rewriteHostedUrl = (urlStr?: string): string | undefined => {
    if (!urlStr) return urlStr;
    try {
      const parsed = new URL(urlStr);
      if (
        parsed.pathname.startsWith('/v/') &&
        isSafeHostedVideoFilename(parsed.pathname.slice(3)) &&
        parsed.origin !== normalizedOrigin
      ) {
        return `${normalizedOrigin}${parsed.pathname}`;
      }
    } catch {}
    return urlStr;
  };
  let adaptedPublicUrl = data.publicUrl;
  if (adaptedPublicUrl && !isTemporaryExpiringUrl(adaptedPublicUrl)) {
    try {
      const parsedPub = new URL(adaptedPublicUrl);
      if (
        /^\/g\/[a-zA-Z0-9_-]{4,64}$/.test(parsedPub.pathname) &&
        parsedPub.origin !== normalizedOrigin
      ) {
        adaptedPublicUrl = `${normalizedOrigin}${parsedPub.pathname}`;
      }
    } catch {}
  } else if (data.publicId && (!adaptedPublicUrl || isTemporaryExpiringUrl(adaptedPublicUrl))) {
    // Do not auto-mutate publicUrl inside adaptGalleryLinksToOrigin unless publicUrl was already /g/...;
    // keep existing value unless it already matched /g/ so tests for adaptGalleryLinksToOrigin remain deterministic.
  }
  return {
    ...data,
    ...(adaptedPublicUrl ? { publicUrl: adaptedPublicUrl } : {}),
    videos: data.videos.map((v) => {
      const nextLink = rewriteHostedUrl(v.link) || v.link;
      const nextThumb = v.thumb ? rewriteHostedUrl(v.thumb) : undefined;
      if (nextLink === v.link && nextThumb === v.thumb) return v;
      return {
        ...v,
        link: nextLink,
        ...(nextThumb ? { thumb: nextThumb } : {}),
      };
    }),
  };
}

export function clampCompressOptions(raw: {
  maxw?: unknown;
  crf?: unknown;
}): { maxw: number; crf: number } {
  const parsedMaxw = Number.parseInt(String(raw.maxw ?? ''), 10);
  const parsedCrf = Number.parseInt(String(raw.crf ?? ''), 10);
  const maxw = Number.isFinite(parsedMaxw)
    ? Math.min(1920, Math.max(320, parsedMaxw))
    : 720;
  const crf = Number.isFinite(parsedCrf)
    ? Math.min(35, Math.max(16, parsedCrf))
    : 29;
  return { maxw, crf };
}

export function normalizeCategories(rawCategories: unknown): GalleryCategory[] {
  const base: GalleryCategory[] = [];
  const seenIds = new Set<string>(['all']);
  if (Array.isArray(rawCategories)) {
    rawCategories.forEach((item, index) => {
      if (!item || typeof item !== 'object') return;
      const obj = item as { id?: unknown; name?: unknown };
      const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 60) : '';
      if (!name) return;
      const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
      if (rawId === 'all') return;
      let id = rawId && /^[a-zA-Z0-9_-]{1,40}$/.test(rawId)
        ? rawId
        : `cat_${index}_${Date.now().toString(36)}`;
      while (seenIds.has(id)) {
        id = `${id}_${index}`;
      }
      seenIds.add(id);
      base.push({ id, name });
    });
  }
  return [{ id: 'all', name: 'الكل' }, ...base];
}

export function normalizeGalleryData(raw: unknown): GalleryData {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_GALLERY_DATA,
      categories: [...DEFAULT_GALLERY_DATA.categories],
      videos: [],
    };
  }
  const obj = raw as Record<string, unknown>;
  const categories = normalizeCategories(obj.categories);
  const validCatIds = new Set(categories.map((c) => c.id));
  const videos: GalleryVideo[] = [];

  if (Array.isArray(obj.videos)) {
    for (const v of obj.videos) {
      if (!v || typeof v !== 'object') continue;
      const item = v as Record<string, unknown>;
      const link = typeof item.link === 'string' ? item.link.trim() : '';
      if (!isSafeHttpUrl(link)) continue;
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 64)
          : `${Date.now().toString(36)}_${videos.length}`;
      const name =
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim().slice(0, 160)
          : 'فيديو';
      const category =
        typeof item.category === 'string' && validCatIds.has(item.category)
          ? item.category
          : 'all';
      const size = Number.isFinite(Number(item.size)) ? Math.max(0, Number(item.size)) : 0;
      const date =
        typeof item.date === 'string' && item.date.trim()
          ? item.date.trim()
          : new Date().toISOString();
      const thumb =
        typeof item.thumb === 'string' && isSafeHttpUrl(item.thumb)
          ? item.thumb.trim()
          : undefined;
      videos.push({ id, name, link, ...(thumb ? { thumb } : {}), size, category, date });
    }
  }

  const rawPublicId =
    typeof obj.publicId === 'string' ? obj.publicId.trim().slice(0, 64) : '';
  const publicId = /^[a-zA-Z0-9_-]{4,64}$/.test(rawPublicId) ? rawPublicId : undefined;
  const permanentBaseUrl = normalizePermanentBaseUrl(obj.permanentBaseUrl);
  const publicUrl =
    typeof obj.publicUrl === 'string' && isSafeHttpUrl(obj.publicUrl)
      ? obj.publicUrl.trim()
      : undefined;
  const publicSignature =
    typeof obj.publicSignature === 'string' ? obj.publicSignature.slice(0, 12000) : undefined;
  const publicUpdatedAt =
    typeof obj.publicUpdatedAt === 'string' ? obj.publicUpdatedAt.trim().slice(0, 64) : undefined;
  const publicExpiresAt =
    typeof obj.publicExpiresAt === 'string' ? obj.publicExpiresAt.trim().slice(0, 64) : undefined;

  return {
    title:
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim().slice(0, 120)
        : DEFAULT_GALLERY_DATA.title,
    subtitle:
      typeof obj.subtitle === 'string'
        ? obj.subtitle.trim().slice(0, 240)
        : DEFAULT_GALLERY_DATA.subtitle,
    whatsapp: sanitizeWhatsappNumber(obj.whatsapp),
    accent: sanitizeHexColor(obj.accent, DEFAULT_GALLERY_DATA.accent),
    ...(permanentBaseUrl ? { permanentBaseUrl } : {}),
    categories,
    videos,
    ...(publicId ? { publicId } : {}),
    ...(publicUrl ? { publicUrl } : {}),
    ...(publicSignature ? { publicSignature } : {}),
    ...(publicUpdatedAt ? { publicUpdatedAt } : {}),
    ...(publicExpiresAt ? { publicExpiresAt } : {}),
  };
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function serializeJsonForInlineScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function renderPublicGalleryHtml(rawGallery: GalleryData): string {
  const data = normalizeGalleryData(rawGallery);
  const safeTitle = escapeHtml(data.title);
  const safeSubtitle = escapeHtml(data.subtitle);
  const safeAccent = sanitizeHexColor(data.accent, '#22d3a7');
  const waHref = buildGalleryWhatsAppHref(data.whatsapp);
  const payloadJson = serializeJsonForInlineScript(data);
  const totalBytes = data.videos.reduce((acc, v) => acc + (Number(v.size) || 0), 0);
  const totalSizeLabel =
    totalBytes >= 1024 * 1024 * 1024
      ? `${(totalBytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
      : totalBytes >= 1024 * 1024
        ? `${(totalBytes / (1024 * 1024)).toFixed(0)} MB`
        : totalBytes > 0
          ? `${(totalBytes / 1024).toFixed(0)} KB`
          : '—';

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="referrer" content="no-referrer" />
  <link rel="dns-prefetch" href="https://files.catbox.moe" />
  <link rel="preconnect" href="https://files.catbox.moe" crossorigin />
  <link rel="dns-prefetch" href="https://pomf2.lain.la" />
  <link rel="preconnect" href="https://pomf2.lain.la" crossorigin />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" media="print" onload="this.media='all'" />
  <title>${safeTitle}</title>
  <style>
    :root{--accent:${safeAccent};--bg:#070a0f;--bg2:#0b1018;--sf:#0e141f;--sf2:#141c2b;--bd:rgba(255,255,255,.08);--tx:#f3f6fb;--mu:#909bb0;--r:16px}
    *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
    html{scroll-behavior:smooth;-webkit-text-size-adjust:100%;max-width:100%;overflow-x:clip}
    body{margin:0;min-height:100vh;min-height:100dvh;max-width:100%;overflow-x:clip;background:radial-gradient(ellipse 80% 50% at 20% 0%,color-mix(in srgb,var(--accent) 13%,transparent),transparent 65%),radial-gradient(circle at 85% 15%,rgba(14,165,233,.07),transparent 45%),var(--bg);color:var(--tx);font-family:"Tajawal","Cairo","Plus Jakarta Sans","Segoe UI",Tahoma,system-ui,sans-serif;line-height:1.5;-webkit-font-smoothing:antialiased}
    a{color:inherit}
    button{font-family:inherit}
    .num{font-variant-numeric:tabular-nums}
    .topbar{position:sticky;top:0;z-index:80;padding-top:env(safe-area-inset-top,0px);background:rgba(7,10,15,.88);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid var(--bd)}
    .topbar-in{max-width:1440px;margin:0 auto;padding:10px 20px;display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:54px}
    .brand{display:flex;align-items:center;gap:10px;text-decoration:none;white-space:nowrap;min-width:0;flex:0 1 auto}
    .brand-mark{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:color-mix(in srgb,var(--accent) 16%,#0e141f);border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);color:var(--accent);flex-shrink:0}
    .brand-title{font-weight:800;font-size:16px;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .topnav{display:flex;align-items:center;gap:22px}
    .topnav a{text-decoration:none;font-size:13.5px;font-weight:700;color:var(--mu);padding:4px 0;border-bottom:2px solid transparent;transition:color .15s,border-color .15s;white-space:nowrap;flex-shrink:0}
    .topnav a:hover{color:var(--tx);border-bottom-color:var(--accent)}
    .top-cta-wrap{display:flex;align-items:center;gap:8px;flex-shrink:0}
    .top-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:40px;padding:8px 14px;border-radius:10px;border:1px solid var(--bd);background:var(--sf);color:var(--tx);font-size:13px;font-weight:700;cursor:pointer;text-decoration:none;white-space:nowrap;flex-shrink:0;transition:border-color .15s,transform .15s}
    .top-btn:hover{border-color:var(--accent);transform:translateY(-1px)}
    .top-btn.primary{background:var(--accent);border-color:var(--accent);color:#041510;font-weight:800}
    .shell{max-width:1440px;margin:0 auto;display:grid;grid-template-columns:256px minmax(0,1fr);gap:24px;padding:22px 20px calc(92px + env(safe-area-inset-bottom,0px));align-items:start}
    .sidebar{position:sticky;top:74px;background:var(--sf);border:1px solid var(--bd);border-radius:18px;padding:16px;display:flex;flex-direction:column;gap:12px}
    .side-head{display:flex;align-items:center;justify-content:space-between;padding-bottom:10px;border-bottom:1px solid var(--bd);font-size:13.5px;font-weight:800}
    .side-total{color:var(--accent);font-size:12.5px}
    .cat-list{display:flex;flex-direction:column;gap:4px;max-height:calc(100vh - 190px);overflow-y:auto;padding-inline-end:2px}
    .cat-item{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:40px;padding:9px 11px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--mu);font-size:13px;font-weight:700;cursor:pointer;text-align:start;transition:background .15s,color .15s,border-color .15s}
    .cat-item:hover{background:var(--sf2);color:var(--tx)}
    .cat-item.active{background:color-mix(in srgb,var(--accent) 14%,var(--sf2));border-color:color-mix(in srgb,var(--accent) 45%,transparent);color:var(--tx)}
    .cat-cnt{font-size:11.5px;color:var(--mu)}
    .cat-item.active .cat-cnt{color:var(--accent)}
    .main{min-width:0;display:flex;flex-direction:column;gap:28px}
    .hero-card{background:linear-gradient(155deg,rgba(16,24,38,.92) 0%,rgba(10,14,22,.96) 100%);border:1px solid var(--bd);border-radius:22px;padding:28px;display:flex;flex-direction:column;gap:24px}
    .hero-split{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(250px,310px);gap:28px;align-items:stretch}
    .hero-copy{display:flex;flex-direction:column;justify-content:center;gap:16px;min-width:0}
    .hero-kicker{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:var(--accent)}
    .hero-kicker span.sep{opacity:.45;color:var(--mu)}
    .hero-title{margin:0;font-size:clamp(1.7rem,3.3vw,3rem);font-weight:800;line-height:1.2;letter-spacing:-.02em;text-wrap:balance;max-width:20ch}
    .hero-sub{margin:0;color:var(--mu);font-size:15px;line-height:1.7;max-width:56ch}
    .hero-actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:4px}
    .cta-primary{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:11px 22px;border-radius:12px;background:var(--accent);color:#041510;font-size:14px;font-weight:800;border:0;cursor:pointer;text-decoration:none;white-space:nowrap;transition:transform .15s,opacity .15s}
    .cta-primary:hover{transform:translateY(-1px);opacity:.94}
    .cta-ghost{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:11px 18px;border-radius:12px;background:var(--sf2);border:1px solid var(--bd);color:var(--tx);font-size:14px;font-weight:700;cursor:pointer;text-decoration:none;white-space:nowrap;transition:border-color .15s,transform .15s}
    .cta-ghost:hover{border-color:var(--accent);transform:translateY(-1px)}
    .kpi-strip{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;padding-top:20px;border-top:1px solid var(--bd)}
    .kpi-cell{display:flex;flex-direction:column;gap:2px;min-width:0}
    .kpi-val{font-size:clamp(1.25rem,2vw,1.85rem);font-weight:800;color:var(--accent);line-height:1.2}
    .kpi-lbl{font-size:12.5px;color:var(--mu);font-weight:600}
    .hero-phone-wrap{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}
    .phone-frame{width:100%;max-width:270px;aspect-ratio:9/16.8;border-radius:36px;padding:9px;background:linear-gradient(155deg,#2d3648 0%,#121722 50%,#242c3c 100%);box-shadow:0 24px 55px rgba(0,0,0,.7),inset 0 0 0 1px rgba(255,255,255,.12);display:flex;flex-direction:column;position:relative}
    .phone-screen{position:relative;flex:1;border-radius:28px;overflow:hidden;background:radial-gradient(circle at 50% 25%,color-mix(in srgb,var(--accent) 18%,#101625),#05070c 72%);display:flex;flex-direction:column}
    .phone-notch{position:relative;z-index:5;display:flex;align-items:center;justify-content:space-between;padding:8px 14px 4px;font-size:10.5px;font-weight:700;color:rgba(255,255,255,.8);direction:ltr;pointer-events:none}
    .phone-island{width:76px;height:18px;border-radius:999px;background:#04060a;border:1px solid rgba(255,255,255,.08);margin:0 auto;display:flex;align-items:center;justify-content:flex-end;padding:0 7px}
    .phone-island i{width:6px;height:6px;border-radius:50%;background:var(--accent);display:block;opacity:.8}
    .phone-stage{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden}
    .phone-stage video{width:100%;height:100%;object-fit:contain;display:block;background:#000}
    .phone-stage img.active-vid,.phone-stage canvas.active-vid,.phone-stage .svga-stage{width:100%;height:100%;object-fit:contain;display:block;background:transparent}
    .phone-foot{position:relative;z-index:5;padding:10px 12px 12px;background:linear-gradient(180deg,transparent,rgba(5,7,12,.92) 38%);display:flex;align-items:center;justify-content:space-between;gap:8px}
    .phone-name{font-size:11.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#f8fafc;unicode-bidi:plaintext;min-width:0}
    .phone-nav{display:flex;gap:6px;flex-shrink:0}
    .icon-circle{width:34px;height:34px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(15,20,32,.88);color:#fff;display:grid;place-items:center;cursor:pointer;font-size:14px;transition:border-color .15s,background .15s}
    .icon-circle:hover{border-color:var(--accent);background:var(--accent);color:#041510}
    .sec-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
    .sec-title{margin:0;font-size:19px;font-weight:800;display:flex;align-items:center;gap:10px}
    .sec-sub{color:var(--mu);font-size:13px;margin:2px 0 0}
    .carousel-track{display:flex;gap:14px;overflow-x:auto;scroll-behavior:smooth;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;padding-bottom:8px;scrollbar-width:thin}
    .carousel-track::-webkit-scrollbar{height:6px}
    .carousel-track::-webkit-scrollbar-thumb{background:rgba(255,255,255,.12);border-radius:999px}
    .feat-card{flex:0 0 218px;scroll-snap-align:start;background:var(--sf);border:1px solid var(--bd);border-radius:16px;overflow:hidden;display:flex;flex-direction:column;transition:transform .18s cubic-bezier(.16,1,.3,1),border-color .18s}
    .feat-card:hover{border-color:var(--accent);transform:translateY(-2px)}
    .toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;background:var(--sf);border:1px solid var(--bd);border-radius:16px;margin-bottom:16px}
    .tool-group{display:flex;flex-wrap:wrap;align-items:center;gap:8px;flex:1;min-width:220px}
    .search-input,.sel-input{min-height:42px;padding:9px 13px;border-radius:10px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx);font-family:inherit;font-size:13.5px;outline:none}
    .search-input{flex:1;min-width:190px}
    .search-input:focus,.sel-input:focus{border-color:var(--accent)}
    .mob-cats{display:none;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:2px 0 8px;margin-bottom:10px}
    .mob-cats::-webkit-scrollbar{display:none}
    .mob-cat-btn{min-height:40px;padding:8px 14px;border-radius:11px;border:1px solid var(--bd);background:var(--sf);color:var(--mu);font-size:12.5px;font-weight:700;white-space:nowrap;flex-shrink:0;scroll-snap-align:start;cursor:pointer}
    .mob-cat-btn.active{border-color:var(--accent);color:var(--tx);background:color-mix(in srgb,var(--accent) 16%,var(--sf))}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(232px,1fr));gap:15px}
    .grid.compact{grid-template-columns:repeat(auto-fill,minmax(188px,1fr));gap:12px}
    .card{background:var(--sf);border:1px solid var(--bd);border-radius:16px;overflow:hidden;display:flex;flex-direction:column;min-width:0;transition:transform .18s cubic-bezier(.16,1,.3,1),border-color .18s}
    .card:hover{border-color:color-mix(in srgb,var(--accent) 65%,transparent);transform:translateY(-2px)}
    .video-wrap{position:relative;background:radial-gradient(circle at 50% 35%,#141d2e 0%,#05070c 100%);aspect-ratio:4/4.6;display:flex;align-items:center;justify-content:center;overflow:hidden}
    .video-wrap video.active-vid{width:100%;height:100%;object-fit:contain;display:block;background:#000;position:relative;z-index:4}
    .video-wrap img.active-vid,.video-wrap canvas.active-vid,.video-wrap .svga-stage{width:100%;height:100%;object-fit:contain;display:block;background:transparent;position:relative;z-index:4}
    .card-thumb{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;transition:opacity .25s ease,transform .3s cubic-bezier(.16,1,.3,1);pointer-events:none;background:#060910}
    .card:hover .card-thumb,.feat-card:hover .card-thumb{transform:scale(1.04)}
    .thumb-scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,7,12,.48) 0%,transparent 28%,transparent 65%,rgba(5,7,12,.78) 100%);pointer-events:none;z-index:2}
    .play-trigger{position:relative;z-index:3;width:100%;height:100%;border:0;padding:12px;background:transparent;color:var(--tx);display:flex;align-items:flex-end;justify-content:flex-start;cursor:pointer}
    .play-circle{width:38px;height:38px;border-radius:999px;display:grid;place-items:center;background:rgba(7,10,15,.72);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1.5px solid var(--accent);color:#fff;font-size:13px;flex-shrink:0;box-shadow:0 6px 18px rgba(0,0,0,.5);transition:transform .15s,background .15s,color .15s}
    .play-trigger:hover .play-circle{transform:scale(1.08);background:var(--accent);color:#041510}
    .play-label{margin-inline-start:8px;margin-bottom:7px;font-size:11px;font-weight:700;color:#e2e8f0;background:rgba(7,10,15,.68);backdrop-filter:blur(6px);padding:3px 9px;border-radius:8px;border:1px solid rgba(255,255,255,.1);white-space:nowrap}
    .idx-mark{position:absolute;top:9px;inset-inline-start:10px;z-index:3;font-size:11px;font-weight:700;color:rgba(248,250,252,.9);text-shadow:0 1px 4px rgba(0,0,0,.85);pointer-events:none}
    .fmt-mark{position:absolute;top:9px;inset-inline-end:10px;z-index:3;font-size:10.5px;font-weight:800;color:var(--accent);text-shadow:0 1px 4px rgba(0,0,0,.85);letter-spacing:.04em;pointer-events:none}
    .status-overlay{position:absolute;inset:0;z-index:5;background:rgba(5,7,12,.86);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:14px;text-align:center;font-size:12px;font-weight:700;color:#e5e7eb}
    .status-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
    .mini-btn{display:inline-flex;align-items:center;justify-content:center;min-height:38px;padding:7px 12px;border-radius:9px;border:1px solid var(--bd);background:var(--sf2);color:var(--tx);text-decoration:none;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}
    .mini-btn:hover{border-color:var(--accent)}
    .card-body{padding:12px 13px;display:flex;flex-direction:column;gap:8px;flex:1;min-width:0}
    .card-title{font-size:13.5px;font-weight:700;line-height:1.38;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;unicode-bidi:plaintext}
    .card-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:11.5px;color:var(--mu)}
    .card-meta .sep{opacity:.45}
    .card-btns{display:flex;gap:6px;margin-top:auto;padding-top:4px}
    .btn-sm{flex:1;display:inline-flex;align-items:center;justify-content:center;min-height:36px;text-align:center;padding:7px 9px;border-radius:9px;border:1px solid var(--bd);background:var(--sf2);color:var(--tx);text-decoration:none;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;transition:border-color .15s,background .15s,color .15s}
    .btn-sm:hover{border-color:var(--accent)}
    .btn-sm.accent{background:color-mix(in srgb,var(--accent) 16%,var(--sf2));border-color:color-mix(in srgb,var(--accent) 45%,transparent);color:var(--accent)}
    .btn-sm.picked{background:var(--accent);border-color:var(--accent);color:#041510;font-weight:800}
    .load-more-wrap{display:flex;justify-content:center;margin-top:18px}
    .empty{grid-column:1 / -1;padding:52px 20px;text-align:center;color:var(--mu);background:var(--sf);border:1px dashed var(--bd);border-radius:16px}
    .floating-dock{position:fixed;bottom:18px;inset-inline-end:18px;z-index:75;display:flex;flex-direction:column;gap:8px;align-items:flex-end}
    .fab-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:10px 16px;border-radius:12px;border:1px solid var(--bd);background:rgba(14,20,31,.94);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:var(--tx);font-size:13px;font-weight:800;text-decoration:none;cursor:pointer;white-space:nowrap;box-shadow:0 10px 28px rgba(0,0,0,.55);transition:transform .15s,border-color .15s}
    .fab-btn:hover{transform:translateY(-2px);border-color:var(--accent)}
    .fab-btn.wa{background:#16a34a;border-color:#22c55e;color:#fff}
    .theater-backdrop,.drawer-backdrop{position:fixed;inset:0;z-index:999;background:rgba(3,6,11,.88);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:none;align-items:center;justify-content:center;padding:16px}
    .theater-backdrop.open,.drawer-backdrop.open{display:flex}
    .theater-box{width:100%;max-width:960px;background:var(--sf);border:1px solid var(--bd);border-radius:22px;overflow:hidden;box-shadow:0 28px 80px rgba(0,0,0,.78);display:grid;grid-template-columns:minmax(260px,340px) minmax(0,1fr);max-height:92vh;max-height:92dvh}
    .theater-phone-col{background:radial-gradient(circle at 50% 35%,color-mix(in srgb,var(--accent) 14%,#0c121e),#05070c 80%);padding:22px;display:flex;align-items:center;justify-content:center;border-inline-end:1px solid var(--bd)}
    .theater-phone{width:100%;max-width:280px;aspect-ratio:9/16.8;border-radius:36px;padding:9px;background:linear-gradient(155deg,#2f384c 0%,#131824 52%,#262f40 100%);box-shadow:0 24px 60px rgba(0,0,0,.82),inset 0 0 0 1px rgba(255,255,255,.14);display:flex;flex-direction:column}
    .theater-screen{position:relative;flex:1;border-radius:28px;overflow:hidden;background:#05070c;display:flex;flex-direction:column}
    .theater-screen.bg-royal{background:radial-gradient(circle at 50% 25%,#4c1d95 0%,#1a1438 60%,#080912 100%)}
    .theater-screen.bg-light{background:#e5e7eb}
    .theater-screen.bg-grid{background:repeating-conic-gradient(#232836 0 25%,#121620 0 50%) 0 0/20px 20px}
    .theater-stage{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;touch-action:pan-y}
    .theater-stage video,.theater-stage img,.theater-stage canvas,.theater-stage .svga-stage{width:100%;height:100%;object-fit:contain;display:block}
    .theater-info-col{padding:22px 24px;display:flex;flex-direction:column;gap:16px;overflow-y:auto;min-width:0}
    .theater-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
    .theater-pager{display:flex;align-items:center;gap:8px}
    .theater-title{margin:0;font-size:20px;font-weight:800;line-height:1.35;word-break:break-word;unicode-bidi:plaintext}
    .meta-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:14px;border-radius:14px;background:var(--bg2);border:1px solid var(--bd)}
    .meta-cell small{display:block;font-size:11.5px;color:var(--mu)}
    .meta-cell b{font-size:13.5px;font-weight:700}
    .ctrl-strip{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
    .bg-dot{width:28px;height:28px;border-radius:999px;border:2px solid var(--bd);cursor:pointer;padding:0;flex-shrink:0}
    .bg-dot.active{border-color:var(--accent);transform:scale(1.1)}
    .drawer-box{width:100%;max-width:560px;max-height:85vh;max-height:85dvh;background:var(--sf);border:1px solid var(--bd);border-radius:20px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.78)}
    .drawer-head{display:flex;align-items:center;justify-content:space-between;padding:15px 18px;border-bottom:1px solid var(--bd)}
    .drawer-body{padding:14px 18px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;flex:1}
    .drawer-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;background:var(--bg2);border:1px solid var(--bd)}
    .drawer-foot{padding:14px 18px;border-top:1px solid var(--bd);display:flex;flex-wrap:wrap;gap:8px}
    @media (max-width:1024px){
      .shell{grid-template-columns:1fr;padding:14px 14px calc(86px + env(safe-area-inset-bottom,0px));gap:20px}
      .sidebar{display:none}
      .mob-cats{display:flex}
      .hero-split{grid-template-columns:minmax(0,1fr) 230px;gap:20px}
      .topnav{display:none}
    }
    @media (max-width:740px){
      .topbar-in{padding:8px 12px;gap:8px;min-height:50px}
      .brand-mark{width:30px;height:30px;border-radius:8px}
      .brand-title{font-size:14px;max-width:44vw}
      .top-btn{min-height:38px;padding:6px 10px;font-size:12px}
      .top-btn.primary{display:none}
      .main{gap:20px}
      .hero-card{padding:16px;border-radius:18px;gap:16px}
      .hero-split{grid-template-columns:1fr;gap:16px}
      .hero-copy{gap:10px}
      .hero-kicker{font-size:11.5px;gap:6px}
      .hero-title{font-size:clamp(1.35rem,5.8vw,1.85rem);max-width:none}
      .hero-sub{font-size:13.5px;line-height:1.58}
      .hero-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%}
      .hero-actions a,.hero-actions button{min-height:44px;padding:10px 12px;font-size:13px;width:100%}
      .hero-actions a:nth-child(3){grid-column:1 / -1}
      .phone-frame{max-width:min(226px,66vw);aspect-ratio:9/15.4;border-radius:30px;padding:7px}
      .phone-screen{border-radius:23px}
      .phone-foot{padding:8px 10px 10px}
      .kpi-strip{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding-top:14px}
      .kpi-val{font-size:clamp(1.05rem,4.4vw,1.35rem)}
      .kpi-lbl{font-size:11px}
      .sec-title{font-size:17px}
      .sec-sub{font-size:12px}
      .feat-card{flex:0 0 162px;border-radius:14px}
      .toolbar{padding:10px;border-radius:14px;display:grid;grid-template-columns:1fr 1fr;gap:8px}
      .tool-group{display:contents}
      .search-input{grid-column:1 / -1;min-width:0;width:100%;font-size:16px;min-height:44px}
      .sel-input{width:100%;min-height:42px;font-size:13px}
      .toolbar .phone-nav{width:100%}
      .toolbar .phone-nav .mini-btn{width:100%;min-height:42px;font-size:13px}
      .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      .grid.compact{grid-template-columns:1fr;gap:12px}
      .grid:not(.compact) .card{border-radius:14px}
      .grid:not(.compact) .video-wrap{aspect-ratio:4/4.5}
      .grid:not(.compact) .play-trigger{padding:8px}
      .grid:not(.compact) .play-circle{width:32px;height:32px;font-size:11px}
      .grid:not(.compact) .play-label{font-size:10px;padding:2px 7px;margin-inline-start:6px;margin-bottom:5px}
      .grid:not(.compact) .idx-mark{font-size:10px;top:7px;inset-inline-start:8px}
      .grid:not(.compact) .fmt-mark{font-size:9.5px;top:7px;inset-inline-end:8px}
      .grid:not(.compact) .card-body{padding:9px 10px;gap:6px}
      .grid:not(.compact) .card-title{font-size:12.5px}
      .grid:not(.compact) .card-meta{font-size:11px;gap:4px}
      .grid:not(.compact) .card-btns{display:grid;grid-template-columns:1fr 1fr;gap:5px;padding-top:2px}
      .grid:not(.compact) .card-btns .btn-sm{min-height:36px;padding:6px 6px;font-size:11.5px;border-radius:8px}
      .grid:not(.compact) .card-btns .btn-sm.accent{grid-column:1 / -1;min-height:38px;font-size:12px}
      .floating-dock{bottom:max(10px,env(safe-area-inset-bottom,0px));inset-inline:12px;flex-direction:row;align-items:stretch;gap:8px}
      .fab-btn{flex:1;min-height:44px;padding:9px 12px;font-size:12.5px;border-radius:12px}
      .theater-backdrop,.drawer-backdrop{padding:0;align-items:flex-end}
      .theater-box{width:100%;height:94dvh;max-height:94dvh;border-radius:22px 22px 0 0;border-bottom:0;display:flex;flex-direction:column;overflow-y:auto;-webkit-overflow-scrolling:touch}
      .theater-phone-col{padding:12px 16px;border-inline-end:0;border-bottom:1px solid var(--bd);flex-shrink:0}
      .theater-phone{max-width:min(210px,56vw);max-height:42dvh;aspect-ratio:9/16;border-radius:26px;padding:6px}
      .theater-screen{border-radius:20px}
      .theater-info-col{padding:14px 16px calc(20px + env(safe-area-inset-bottom,0px));gap:12px;overflow:visible}
      .theater-title{font-size:16.5px}
      .meta-grid{padding:10px 12px;gap:8px}
      .ctrl-strip .mini-btn{min-height:40px;padding:7px 11px;font-size:12px}
      .theater-info-col .hero-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
      .theater-info-col .hero-actions #modalPickBtn{grid-column:1 / -1}
      .drawer-box{max-width:100%;max-height:86dvh;border-radius:22px 22px 0 0;border-bottom:0}
      .drawer-foot{padding:12px 16px calc(14px + env(safe-area-inset-bottom,0px))}
    }
    @media (max-width:380px){
      .brand-title{max-width:38vw;font-size:13px}
      .grid{gap:8px}
      .grid:not(.compact) .card-body{padding:8px}
      .fab-btn{font-size:11.5px;padding:8px}
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-in">
      <a class="brand" href="#top">
        <span class="brand-mark" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="6 4 20 12 6 20 6 4"/></svg>
        </span>
        <span class="brand-title">${safeTitle}</span>
      </a>
      <nav class="topnav" aria-label="أقسام المعرض">
        <a href="#featuredSection">المختارات المميزة</a>
        <a href="#gallerySection">المعرض</a>
        <a href="#heroPhoneWrap">عرض الهاتف</a>
      </nav>
      <div class="top-cta-wrap">
        <button type="button" class="top-btn" id="openBoxBtn">صندوق المختارات (<span class="num" id="boxCountTop">0</span>)</button>
        ${waHref ? `<a class="top-btn primary" href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer">تواصل واتساب</a>` : `<button type="button" class="top-btn primary" id="copyPageBtn">مشاركة المعرض</button>`}
      </div>
    </div>
  </header>

  <div class="shell" id="top">
    <aside class="sidebar" aria-label="التصنيفات">
      <div class="side-head">
        <span>التصنيفات</span>
        <span class="side-total num" id="sideTotal">${data.videos.length}</span>
      </div>
      <div class="cat-list" id="catsSidebar"></div>
    </aside>

    <main class="main">
      <section class="hero-card">
        <div class="hero-split">
          <div class="hero-copy">
            <div class="hero-kicker">
              <span>معرض الأعمال المباشر</span>
              <span class="sep" aria-hidden="true">·</span>
              <span>معاينة فورية بجودة عالية</span>
            </div>
            <h1 class="hero-title">${safeTitle}</h1>
            <p class="hero-sub">${safeSubtitle}</p>
            <div class="hero-actions">
              <a class="cta-primary" href="#gallerySection">استكشف الأعمال</a>
              <a class="cta-ghost" href="#featuredSection">المختارات المميزة</a>
              ${waHref ? `<a class="cta-ghost" href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer">طلب تصميم خاص</a>` : ''}
            </div>
          </div>

          <div class="hero-phone-wrap" id="heroPhoneWrap">
            <div class="phone-frame">
              <div class="phone-screen">
                <div class="phone-notch">
                  <span>9:41</span>
                  <div class="phone-island"><i></i></div>
                  <span>5G</span>
                </div>
                <div class="phone-stage" id="heroPhoneStage"></div>
                <div class="phone-foot">
                  <span class="phone-name" id="heroPhoneTitle">معاينة العرض</span>
                  <div class="phone-nav">
                    <button type="button" class="icon-circle" id="heroPrevBtn" title="السابق">‹</button>
                    <button type="button" class="icon-circle" id="heroNextBtn" title="التالي">›</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="kpi-strip">
          <div class="kpi-cell">
            <span class="kpi-val num" id="kpiTotal">${data.videos.length}</span>
            <span class="kpi-lbl">عمل متاح للعرض</span>
          </div>
          <div class="kpi-cell">
            <span class="kpi-val num">${data.categories.length}</span>
            <span class="kpi-lbl">تصنيفات منظمة</span>
          </div>
          <div class="kpi-cell">
            <span class="kpi-val num">${totalSizeLabel}</span>
            <span class="kpi-lbl">إجمالي حجم المكتبة</span>
          </div>
        </div>
      </section>

      <section id="featuredSection">
        <div class="sec-head">
          <div>
            <h2 class="sec-title">المختارات المميزة</h2>
            <p class="sec-sub">أحدث الأعمال المضافة جاهزة للمعاينة الفورية</p>
          </div>
          <div class="phone-nav">
            <button type="button" class="icon-circle" id="featPrev" title="تمرير لليمين">‹</button>
            <button type="button" class="icon-circle" id="featNext" title="تمرير لليسار">›</button>
          </div>
        </div>
        <div class="carousel-track" id="featuredTrack"></div>
      </section>

      <section id="gallerySection">
        <div class="sec-head">
          <div>
            <h2 class="sec-title">المعرض <span class="num" style="color:var(--accent);font-size:15px" id="countBox">${data.videos.length}</span></h2>
            <p class="sec-sub">اضغط على أي عمل للتشغيل أو للمعاينة داخل شاشة الهاتف</p>
          </div>
        </div>
        <div class="mob-cats" id="catsMobile"></div>
        <div class="toolbar">
          <div class="tool-group">
            <input class="search-input" id="searchInput" type="search" placeholder="ابحث عن عمل بالاسم..." />
            <select class="sel-input" id="sortSelect" aria-label="الترتيب">
              <option value="newest">الأحدث أولاً</option>
              <option value="oldest">الأقدم أولاً</option>
              <option value="largest">الأكبر حجماً</option>
              <option value="name">حسب الاسم</option>
            </select>
          </div>
          <div class="phone-nav" style="gap:6px">
            <button type="button" class="mini-btn" id="densityBtn">عرض مكثف</button>
          </div>
        </div>
        <div class="grid" id="videosGrid"></div>
        <div class="load-more-wrap" id="loadMoreWrap" style="display:none">
          <button type="button" class="cta-ghost" id="loadMoreBtn">عرض المزيد</button>
        </div>
      </section>
    </main>
  </div>

  <div class="floating-dock">
    <button type="button" class="fab-btn" id="fabBoxBtn">صندوق المختارات (<span class="num" id="boxCountFab">0</span>)</button>
    ${waHref ? `<a class="fab-btn wa" href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer">تواصل واتساب</a>` : ''}
  </div>

  <div class="theater-backdrop" id="theaterModal">
    <div class="theater-box" id="theaterBox">
      <div class="theater-phone-col">
        <div class="theater-phone">
          <div class="theater-screen" id="theaterScreen">
            <div class="phone-notch">
              <span>9:41</span>
              <div class="phone-island"><i></i></div>
              <span>HD</span>
            </div>
            <div class="theater-stage" id="theaterStage"></div>
          </div>
        </div>
      </div>
      <div class="theater-info-col">
        <div class="theater-top">
          <div class="theater-pager">
            <button type="button" class="icon-circle" id="modalPrevBtn" title="السابق">‹</button>
            <span class="num" id="modalIndexLbl" style="font-size:13px;font-weight:700;color:var(--mu)">1 / 1</span>
            <button type="button" class="icon-circle" id="modalNextBtn" title="التالي">›</button>
          </div>
          <button type="button" class="mini-btn" id="theaterClose">إغلاق ✕</button>
        </div>
        <h3 class="theater-title" id="theaterTitle">معاينة العمل</h3>
        <div class="meta-grid">
          <div class="meta-cell"><small>التصنيف</small><b id="modalCat">—</b></div>
          <div class="meta-cell"><small>الحجم</small><b class="num" id="modalSize">—</b></div>
          <div class="meta-cell"><small>التاريخ</small><b class="num" id="modalDate">—</b></div>
          <div class="meta-cell"><small>الصيغة</small><b id="modalFmt">VIDEO</b></div>
        </div>
        <div class="ctrl-strip">
          <button type="button" class="mini-btn" id="modalPlayPause">تشغيل / إيقاف</button>
          <button type="button" class="mini-btn" id="modalMute">كتم / صوت</button>
          <button type="button" class="mini-btn" id="modalReplay">إعادة</button>
          <span style="flex:1"></span>
          <button type="button" class="bg-dot active" data-bg="" style="background:#05070c" title="داكن"></button>
          <button type="button" class="bg-dot" data-bg="bg-royal" style="background:#4c1d95" title="ملكي"></button>
          <button type="button" class="bg-dot" data-bg="bg-light" style="background:#e5e7eb" title="فاتح"></button>
          <button type="button" class="bg-dot" data-bg="bg-grid" style="background:repeating-conic-gradient(#444 0 25%,#222 0 50%) 0 0/10px 10px" title="شفاف"></button>
        </div>
        <div class="hero-actions" style="margin-top:auto">
          <button type="button" class="cta-primary" id="modalPickBtn" style="flex:1;justify-content:center">إضافة للصندوق</button>
          <a class="cta-ghost" id="theaterOpen" href="#" target="_blank" rel="noopener noreferrer">فتح / تحميل</a>
          <button type="button" class="cta-ghost" id="modalCopyBtn">نسخ الرابط</button>
        </div>
      </div>
    </div>
  </div>

  <div class="drawer-backdrop" id="boxModal">
    <div class="drawer-box" id="boxDialog">
      <div class="drawer-head">
        <strong style="font-size:16px">صندوق المختارات (<span class="num" id="boxCountModal">0</span>)</strong>
        <button type="button" class="mini-btn" id="boxCloseBtn">إغلاق ✕</button>
      </div>
      <div class="drawer-body" id="boxList"></div>
      <div class="drawer-foot">
        <button type="button" class="cta-ghost" id="boxCopyAll" style="flex:1;justify-content:center">نسخ جميع الروابط</button>
        <button type="button" class="cta-primary" id="boxSendWa" style="flex:1;justify-content:center">إرسال المختارات واتساب</button>
      </div>
    </div>
  </div>

  <script>
    window.__GALLERY_DATA__ = ${payloadJson};
    window.__WA_HREF__ = ${JSON.stringify(waHref)};
    (function() {
      var data = window.__GALLERY_DATA__ || { categories: [{ id: 'all', name: 'الكل' }], videos: [] };
      var waBase = window.__WA_HREF__ || '';
      var allVideos = Array.isArray(data.videos) ? data.videos : [];
      var cats = Array.isArray(data.categories) && data.categories.length ? data.categories : [{ id: 'all', name: 'الكل' }];
      var catNameMap = {};
      cats.forEach(function(c) { catNameMap[c.id] = c.name || c.id; });

      var activeCat = 'all';
      var query = '';
      var sortMode = 'newest';
      var compactGrid = false;
      var activeSlot = null;
      var heroIdx = 0;
      var modalIdx = 0;
      var filteredList = [];
      var renderedCount = 0;
      var PAGE_SIZE = 16;
      var mainLoadingCount = 0;
      var boxKey = 'mt_gallery_box_' + String(data.publicId || 'default');
      var pickedMap = {};
      try {
        var saved = JSON.parse(localStorage.getItem(boxKey) || '{}');
        if (saved && typeof saved === 'object') pickedMap = saved;
      } catch (e) {}

      var catsSidebar = document.getElementById('catsSidebar');
      var catsMobile = document.getElementById('catsMobile');
      var grid = document.getElementById('videosGrid');
      var featuredSection = document.getElementById('featuredSection');
      var featuredTrack = document.getElementById('featuredTrack');
      var searchInput = document.getElementById('searchInput');
      var sortSelect = document.getElementById('sortSelect');
      var densityBtn = document.getElementById('densityBtn');
      var countBox = document.getElementById('countBox');
      var loadMoreWrap = document.getElementById('loadMoreWrap');
      var loadMoreBtn = document.getElementById('loadMoreBtn');

      var heroPhoneStage = document.getElementById('heroPhoneStage');
      var heroPhoneTitle = document.getElementById('heroPhoneTitle');
      var heroPrevBtn = document.getElementById('heroPrevBtn');
      var heroNextBtn = document.getElementById('heroNextBtn');

      var theaterModal = document.getElementById('theaterModal');
      var theaterBox = document.getElementById('theaterBox');
      var theaterScreen = document.getElementById('theaterScreen');
      var theaterStage = document.getElementById('theaterStage');
      var theaterTitle = document.getElementById('theaterTitle');
      var theaterOpen = document.getElementById('theaterOpen');
      var theaterClose = document.getElementById('theaterClose');
      var modalPrevBtn = document.getElementById('modalPrevBtn');
      var modalNextBtn = document.getElementById('modalNextBtn');
      var modalIndexLbl = document.getElementById('modalIndexLbl');
      var modalCat = document.getElementById('modalCat');
      var modalSize = document.getElementById('modalSize');
      var modalDate = document.getElementById('modalDate');
      var modalFmt = document.getElementById('modalFmt');
      var modalPlayPause = document.getElementById('modalPlayPause');
      var modalMute = document.getElementById('modalMute');
      var modalReplay = document.getElementById('modalReplay');
      var modalPickBtn = document.getElementById('modalPickBtn');
      var modalCopyBtn = document.getElementById('modalCopyBtn');

      var boxModal = document.getElementById('boxModal');
      var boxDialog = document.getElementById('boxDialog');
      var boxList = document.getElementById('boxList');
      var boxCountTop = document.getElementById('boxCountTop');
      var boxCountFab = document.getElementById('boxCountFab');
      var boxCountModal = document.getElementById('boxCountModal');
      var copyPageBtn = document.getElementById('copyPageBtn');

      function fmtBytes(b) {
        if (!b || b <= 0) return '—';
        if (b < 1024) return b + ' B';
        if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
        return (b / 1048576).toFixed(2) + ' MB';
      }
      function isSafeUrl(u) {
        return typeof u === 'string' && /^https?:\\/\\//i.test(u.trim());
      }
      function isArchItem(v) {
        return /\\.(zip|rar|7z|tar|gz|tgz|bz2|xz)(?:[?#].*)?$/i.test(String(v.name || '') + ' ' + String(v.link || ''));
      }
      function isImgItem(v) {
        return /\\.(gif|webp|apng|png|jpe?g)(?:[?#].*)?$/i.test(String(v.name || '') + ' ' + String(v.link || ''));
      }
      function isSvgaItem(v) {
        return /\\.svga(?:[?#].*)?$/i.test(String(v.name || '') + ' ' + String(v.link || ''));
      }
      function isPagItem(v) {
        return /\\.pag(?:[?#].*)?$/i.test(String(v.name || '') + ' ' + String(v.link || ''));
      }
      function isGiftCanvasItem(v) {
        return isSvgaItem(v) || isPagItem(v);
      }
      function getExtLabel(v) {
        var m = /\\.([a-z0-9]{2,5})(?:[?#].*)?$/i.exec(String(v.name || '') || String(v.link || ''));
        return m ? m[1].toUpperCase() : 'MP4';
      }
      var scriptCache = {};
      function loadExtScript(urls, globalKey) {
        if (window[globalKey]) return Promise.resolve(window[globalKey]);
        if (scriptCache[globalKey]) return scriptCache[globalKey];
        scriptCache[globalKey] = new Promise(function(resolve, reject) {
          var idx = 0;
          function next() {
            if (window[globalKey]) return resolve(window[globalKey]);
            if (idx >= urls.length) return reject(new Error('Failed loading ' + globalKey));
            var s = document.createElement('script');
            s.src = urls[idx++];
            s.onload = function() {
              if (window[globalKey]) resolve(window[globalKey]);
              else next();
            };
            s.onerror = next;
            document.head.appendChild(s);
          }
          next();
        }).catch(function(e) {
          delete scriptCache[globalKey];
          throw e;
        });
        return scriptCache[globalKey];
      }
      var pagInstancePromise = null;
      function getGalleryLibpag() {
        if (pagInstancePromise) return pagInstancePromise;
        pagInstancePromise = loadExtScript(
          location.protocol === 'app:'
            ? ['/lib/libpag.min.js', 'https://cdn.jsdelivr.net/npm/libpag@4.4.76/lib/libpag.min.js']
            : ['https://cdn.jsdelivr.net/npm/libpag@4.4.76/lib/libpag.min.js', '/lib/libpag.min.js'],
          'libpag'
        ).then(function(lp) {
          var PAGInit = lp.PAGInit || lp.default || lp;
          return PAGInit({
            locateFile: function(file) {
              return location.protocol === 'app:'
                ? '/lib/' + file
                : 'https://cdn.jsdelivr.net/npm/libpag@4.4.76/lib/' + file;
            }
          });
        }).catch(function(err) {
          pagInstancePromise = null;
          throw err;
        });
        return pagInstancePromise;
      }
      function saveBox() {
        try { localStorage.setItem(boxKey, JSON.stringify(pickedMap)); } catch (e) {}
        var cnt = Object.keys(pickedMap).length;
        boxCountTop.textContent = cnt;
        boxCountFab.textContent = cnt;
        boxCountModal.textContent = cnt;
      }
      function togglePick(v) {
        if (!v || !v.id) return;
        if (pickedMap[v.id]) {
          delete pickedMap[v.id];
        } else {
          pickedMap[v.id] = { id: v.id, name: v.name || 'عمل', link: v.link };
        }
        saveBox();
        syncPickButtons();
      }
      function syncPickButtons() {
        var btns = document.querySelectorAll('[data-pick-id]');
        for (var i = 0; i < btns.length; i++) {
          var id = btns[i].getAttribute('data-pick-id');
          var picked = Boolean(pickedMap[id]);
          btns[i].textContent = picked ? '✓ بالصندوق' : '+ للصندوق';
          btns[i].classList.toggle('picked', picked);
        }
        var cur = filteredList[modalIdx];
        if (cur && modalPickBtn) {
          var mp = Boolean(pickedMap[cur.id]);
          modalPickBtn.textContent = mp ? '✓ تمت الإضافة للصندوق' : 'إضافة للصندوق';
        }
      }

      function stopActiveVideo(keepWrap) {
        if (activeSlot && activeSlot.wrap !== keepWrap) {
          try {
            if (activeSlot.video) {
              activeSlot.video.pause();
              activeSlot.video.removeAttribute('src');
              activeSlot.video.load();
            }
            if (activeSlot.cleanup) activeSlot.cleanup();
            if (activeSlot.resetFn) activeSlot.resetFn();
          } catch (e) {}
          activeSlot = null;
        }
        if (mainLoadingCount > 0) {
          mainLoadingCount = 0;
          pumpThumbQueue();
        }
      }
      function buildPlayableVideo(link, onStatus, autoPlay) {
        var vid = document.createElement('video');
        vid.controls = true;
        vid.playsInline = true;
        vid.loop = true;
        vid.preload = 'auto';
        vid.autoplay = Boolean(autoPlay);
        vid.setAttribute('referrerpolicy', 'no-referrer');
        var triedStream = false;
        vid.addEventListener('waiting', function() { onStatus('loading'); });
        vid.addEventListener('canplay', function() { onStatus('ready'); });
        vid.addEventListener('playing', function() { onStatus('ready'); });
        vid.addEventListener('error', function() {
          if (!triedStream && location.protocol === 'app:') {
            triedStream = true;
            vid.src = '/api/video-links/desktop-stream?url=' + encodeURIComponent(link);
            vid.load();
            var p2 = vid.play();
            if (p2 && p2.catch) p2.catch(function() {});
            return;
          }
          onStatus('error');
        });
        vid.src = link;
        if (autoPlay) {
          var p = vid.play();
          if (p && p.catch) p.catch(function() {});
        }
        return vid;
      }
      function mountVideoInto(wrap, v, resetFn) {
        stopActiveVideo(wrap);
        if (typeof livePreviewPool !== 'undefined' && Array.isArray(livePreviewPool)) {
          for (var pi = livePreviewPool.length - 1; pi >= 0; pi--) {
            if (livePreviewPool[pi].wrap === wrap) {
              var removed = livePreviewPool.splice(pi, 1)[0];
              releaseLiveThumb(removed);
            }
          }
        }
        wrap.innerHTML = '';
        var overlay = null;
        var releasedBgLock = false;
        mainLoadingCount++;
        var lockFailsafe = setTimeout(function() {
          if (!releasedBgLock) {
            releasedBgLock = true;
            mainLoadingCount = Math.max(0, mainLoadingCount - 1);
            pumpThumbQueue();
          }
        }, 6000);
        function releaseBgLock() {
          if (releasedBgLock) return;
          releasedBgLock = true;
          clearTimeout(lockFailsafe);
          mainLoadingCount = Math.max(0, mainLoadingCount - 1);
          pumpThumbQueue();
        }
        function setOverlay(state) {
          if (state === 'ready' || state === 'error') {
            releaseBgLock();
          }
          if (overlay && overlay.parentNode) {
            overlay.parentNode.removeChild(overlay);
            overlay = null;
          }
          if (state === 'ready') return;
          overlay = document.createElement('div');
          overlay.className = 'status-overlay';
          if (state === 'loading') {
            overlay.style.pointerEvents = 'none';
            overlay.style.background = 'rgba(5,7,12,.55)';
            overlay.textContent = 'جاري تحميل الفيديو...';
          } else if (state === 'error') {
            var msg = document.createElement('div');
            msg.textContent = 'تعذر التشغيل المباشر هنا';
            var acts = document.createElement('div');
            acts.className = 'status-actions';
            var rb = document.createElement('button');
            rb.type = 'button';
            rb.className = 'mini-btn';
            rb.textContent = 'إعادة المحاولة';
            rb.onclick = function() { mountVideoInto(wrap, v, resetFn); };
            var ea = document.createElement('a');
            ea.className = 'mini-btn';
            ea.href = v.link;
            ea.target = '_blank';
            ea.rel = 'noopener noreferrer';
            ea.textContent = 'فتح الرابط';
            acts.appendChild(rb);
            acts.appendChild(ea);
            overlay.appendChild(msg);
            overlay.appendChild(acts);
          }
          wrap.appendChild(overlay);
        }
        if (isImgItem(v)) {
          var imgEl = document.createElement('img');
          imgEl.className = 'active-vid';
          imgEl.alt = v.name || '';
          imgEl.setAttribute('referrerpolicy', 'no-referrer');
          imgEl.onload = function() { setOverlay('ready'); };
          imgEl.onerror = function() { setOverlay('error'); };
          imgEl.src = v.link;
          wrap.appendChild(imgEl);
          setOverlay('loading');
          activeSlot = {
            wrap: wrap,
            cleanup: function() { try { imgEl.removeAttribute('src'); } catch (e) {} },
            resetFn: function() { releaseBgLock(); if (resetFn) resetFn(); }
          };
          return;
        }
        if (isSvgaItem(v)) {
          var cancelledSvga = false;
          var svgaPlayer = null;
          var svgaBox = document.createElement('div');
          svgaBox.className = 'svga-stage';
          wrap.appendChild(svgaBox);
          setOverlay('loading');
          loadExtScript(
            location.protocol === 'app:'
              ? ['/svga.min.js', 'https://cdn.jsdelivr.net/npm/svgaplayerweb@2.3.1/build/svga.min.js']
              : ['https://cdn.jsdelivr.net/npm/svgaplayerweb@2.3.1/build/svga.min.js', '/svga.min.js'],
            'SVGA'
          ).then(function(SVGA) {
            if (cancelledSvga) return;
            var parser = new SVGA.Parser();
            svgaPlayer = new SVGA.Player(svgaBox);
            svgaPlayer.loops = 0;
            parser.load(v.link, function(videoItem) {
              if (cancelledSvga) return;
              svgaPlayer.setVideoItem(videoItem);
              svgaPlayer.startAnimation();
              setOverlay('ready');
            }, function() {
              if (!cancelledSvga) setOverlay('error');
            });
          }).catch(function() {
            if (!cancelledSvga) setOverlay('error');
          });
          activeSlot = {
            wrap: wrap,
            cleanup: function() {
              cancelledSvga = true;
              try {
                if (svgaPlayer) { svgaPlayer.stopAnimation(); svgaPlayer.clear(); }
              } catch (e) {}
            },
            resetFn: function() { releaseBgLock(); if (resetFn) resetFn(); }
          };
          return;
        }
        if (isPagItem(v)) {
          var cancelledPag = false;
          var pagView = null;
          var pagFile = null;
          var pagCanvas = document.createElement('canvas');
          pagCanvas.className = 'active-vid';
          wrap.appendChild(pagCanvas);
          setOverlay('loading');
          Promise.all([
            getGalleryLibpag(),
            fetch(v.link, { referrerPolicy: 'no-referrer' }).then(function(r) {
              if (!r.ok) throw new Error('HTTP ' + r.status);
              return r.arrayBuffer();
            })
          ]).then(function(res) {
            if (cancelledPag) return;
            var PAG = res[0];
            var ab = res[1];
            return PAG.PAGFile.load(ab).then(function(pf) {
              if (cancelledPag) { try { pf.destroy(); } catch (e) {} return; }
              pagFile = pf;
              pagCanvas.width = Math.max(1, pf.width() || 500);
              pagCanvas.height = Math.max(1, pf.height() || 500);
              return PAG.PAGView.init(pf, pagCanvas).then(function(pv) {
                if (cancelledPag) { try { pv.destroy(); pf.destroy(); } catch (e) {} return; }
                pagView = pv;
                pv.setRepeatCount(0);
                pv.play();
                setOverlay('ready');
              });
            });
          }).catch(function() {
            if (!cancelledPag) setOverlay('error');
          });
          activeSlot = {
            wrap: wrap,
            cleanup: function() {
              cancelledPag = true;
              try { if (pagView) { pagView.stop(); pagView.destroy(); } } catch (e) {}
              try { if (pagFile) pagFile.destroy(); } catch (e) {}
            },
            resetFn: function() { releaseBgLock(); if (resetFn) resetFn(); }
          };
          return;
        }
        var vid = buildPlayableVideo(v.link, setOverlay, true);
        vid.className = 'active-vid';
        wrap.appendChild(vid);
        setOverlay('loading');
        activeSlot = { wrap: wrap, video: vid, resetFn: function() { releaseBgLock(); if (resetFn) resetFn(); } };
      }

      function renderHeroPhone() {
        var playable = allVideos.filter(function(v) { return v && isSafeUrl(v.link) && !isArchItem(v); });
        if (!playable.length) {
          heroPhoneTitle.textContent = 'لا توجد معاينات بعد';
          heroPhoneStage.innerHTML = '<div style="color:var(--mu);font-size:13px;padding:18px;text-align:center">أضف فيديوهات لعرضها داخل شاشة الهاتف</div>';
          return;
        }
        heroIdx = ((heroIdx % playable.length) + playable.length) % playable.length;
        var item = playable[heroIdx];
        heroPhoneTitle.textContent = item.name || 'عمل مميز';
        function resetHero() {
          heroPhoneStage.innerHTML = '';
          heroPhoneStage.removeAttribute('data-th-mounted');
          var scrim = document.createElement('div');
          scrim.className = 'thumb-scrim';
          var tr = document.createElement('button');
          tr.type = 'button';
          tr.className = 'play-trigger';
          var cr = document.createElement('div');
          cr.className = 'play-circle';
          cr.textContent = '▶';
          var lb = document.createElement('div');
          lb.className = 'play-label';
          lb.textContent = 'تشغيل المعاينة';
          tr.appendChild(cr);
          tr.appendChild(lb);
          tr.onclick = function() { mountVideoInto(heroPhoneStage, item, resetHero); };
          heroPhoneStage.appendChild(scrim);
          heroPhoneStage.appendChild(tr);
          attachOuterVisual(heroPhoneStage, item);
        }
        resetHero();
      }
      heroPrevBtn.onclick = function() { heroIdx--; renderHeroPhone(); };
      heroNextBtn.onclick = function() { heroIdx++; renderHeroPhone(); };

      function closeTheater() {
        theaterModal.classList.remove('open');
        stopActiveVideo(null);
        var ve = theaterStage.querySelector('video');
        if (ve) {
          try { ve.pause(); ve.removeAttribute('src'); ve.load(); } catch (e) {}
        }
        theaterStage.innerHTML = '';
      }
      function showModalItem(idx) {
        if (!filteredList.length) return;
        modalIdx = ((idx % filteredList.length) + filteredList.length) % filteredList.length;
        var v = filteredList[modalIdx];
        stopActiveVideo(null);
        theaterTitle.textContent = v.name || 'فيديو';
        theaterOpen.href = v.link;
        modalIndexLbl.textContent = (modalIdx + 1) + ' / ' + filteredList.length;
        modalCat.textContent = catNameMap[v.category] || 'الكل';
        modalSize.textContent = fmtBytes(v.size);
        modalDate.textContent = v.date ? String(v.date).slice(0, 10) : '—';
        modalFmt.textContent = getExtLabel(v);
        syncPickButtons();
        if (isArchItem(v)) {
          theaterStage.innerHTML = '<div style="padding:20px;text-align:center;color:#9ef7df;font-weight:700">مجلد / ملف مضغوط جاهز للتحميل</div>';
        } else {
          mountVideoInto(theaterStage, v, closeTheater);
        }
      }
      function openTheaterByVideo(v) {
        var idx = filteredList.indexOf(v);
        if (idx < 0) idx = 0;
        theaterModal.classList.add('open');
        showModalItem(idx);
      }

      theaterClose.onclick = closeTheater;
      theaterModal.onclick = closeTheater;
      theaterBox.onclick = function(e) { e.stopPropagation(); };
      modalPrevBtn.onclick = function() { showModalItem(modalIdx - 1); };
      modalNextBtn.onclick = function() { showModalItem(modalIdx + 1); };
      modalPlayPause.onclick = function() {
        var ve = theaterStage.querySelector('video');
        if (!ve) return;
        if (ve.paused) ve.play().catch(function() {});
        else ve.pause();
      };
      modalMute.onclick = function() {
        var ve = theaterStage.querySelector('video');
        if (ve) ve.muted = !ve.muted;
      };
      modalReplay.onclick = function() {
        var ve = theaterStage.querySelector('video');
        if (ve) { ve.currentTime = 0; ve.play().catch(function() {}); }
      };
      modalPickBtn.onclick = function() {
        var cur = filteredList[modalIdx];
        if (cur) togglePick(cur);
      };
      modalCopyBtn.onclick = function() {
        var cur = filteredList[modalIdx];
        if (!cur || !navigator.clipboard) return;
        navigator.clipboard.writeText(cur.link).then(function() {
          modalCopyBtn.textContent = 'تم النسخ ✓';
          setTimeout(function() { modalCopyBtn.textContent = 'نسخ الرابط'; }, 1500);
        });
      };
      var bgDots = document.querySelectorAll('.bg-dot');
      for (var i = 0; i < bgDots.length; i++) {
        bgDots[i].onclick = function() {
          for (var j = 0; j < bgDots.length; j++) bgDots[j].classList.remove('active');
          this.classList.add('active');
          theaterScreen.className = 'theater-screen ' + (this.getAttribute('data-bg') || '');
        };
      }
      document.addEventListener('keydown', function(e) {
        if (!theaterModal.classList.contains('open')) return;
        if (e.key === 'Escape') closeTheater();
        else if (e.key === 'ArrowLeft') showModalItem(modalIdx + 1);
        else if (e.key === 'ArrowRight') showModalItem(modalIdx - 1);
      });

      function renderCats() {
        var counts = { all: 0 };
        allVideos.forEach(function(v) {
          if (!v || !isSafeUrl(v.link)) return;
          counts.all++;
          counts[v.category] = (counts[v.category] || 0) + 1;
        });
        catsSidebar.innerHTML = '';
        catsMobile.innerHTML = '';
        cats.forEach(function(c) {
          var cnt = c.id === 'all' ? counts.all : (counts[c.id] || 0);
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'cat-item' + (c.id === activeCat ? ' active' : '');
          var spName = document.createElement('span');
          spName.textContent = c.name || c.id;
          var spCnt = document.createElement('span');
          spCnt.className = 'cat-cnt num';
          spCnt.textContent = cnt;
          btn.appendChild(spName);
          btn.appendChild(spCnt);
          btn.onclick = function() { activeCat = c.id; renderCats(); applyFilter(); };
          catsSidebar.appendChild(btn);

          var mbtn = document.createElement('button');
          mbtn.type = 'button';
          mbtn.className = 'mob-cat-btn' + (c.id === activeCat ? ' active' : '');
          mbtn.textContent = (c.name || c.id) + ' (' + cnt + ')';
          mbtn.onclick = function() { activeCat = c.id; renderCats(); applyFilter(); };
          catsMobile.appendChild(mbtn);
        });
      }

      var memThumbCache = {};
      var THUMB_CACHE_KEY = 'mt_th_cache_v1';
      try {
        var cachedRaw = JSON.parse(localStorage.getItem(THUMB_CACHE_KEY) || '{}');
        if (cachedRaw && typeof cachedRaw === 'object') memThumbCache = cachedRaw;
      } catch (e) {}
      function persistThumbToCache(id, dataUrl) {
        memThumbCache[id] = dataUrl;
        try {
          var keys = Object.keys(memThumbCache);
          if (keys.length > 36) {
            delete memThumbCache[keys[0]];
          }
          localStorage.setItem(THUMB_CACHE_KEY, JSON.stringify(memThumbCache));
        } catch (e) {}
      }
      var thumbQueue = [];
      var thumbInFlight = 0;
      var MAX_TH_CONCURRENT = 2;
      var livePreviewPool = [];
      var MAX_LIVE_THUMBS = 8;
      var thumbMetaVal = 'meta' + 'data';

      function releaseLiveThumb(entry) {
        if (!entry) return;
        try {
          if (entry.vid) {
            entry.vid.pause();
            entry.vid.removeAttribute('src');
            entry.vid.load();
            if (entry.vid.parentNode) entry.vid.parentNode.removeChild(entry.vid);
          }
        } catch (e) {}
        if (entry.wrap) entry.wrap.removeAttribute('data-th-mounted');
      }

      function registerLiveThumb(wrap, vid) {
        livePreviewPool.push({ wrap: wrap, vid: vid });
        while (livePreviewPool.length > MAX_LIVE_THUMBS) {
          var oldest = livePreviewPool.shift();
          if (oldest && oldest.wrap !== wrap && !oldest.wrap.contains(document.activeElement)) {
            releaseLiveThumb(oldest);
          }
        }
      }

      function pumpThumbQueue() {
        if (mainLoadingCount > 0) return;
        while (thumbInFlight < MAX_TH_CONCURRENT && thumbQueue.length && mainLoadingCount === 0) {
          var job = thumbQueue.shift();
          if (!job || !job.wrap.isConnected || job.wrap.getAttribute('data-th-mounted') === '1') {
            continue;
          }
          startThumbHydrate(job.wrap, job.video);
        }
      }

      function startThumbHydrate(wrap, v) {
        thumbInFlight++;
        wrap.setAttribute('data-th-mounted', '1');
        var doneCalled = false;
        function finish() {
          if (doneCalled) return;
          doneCalled = true;
          thumbInFlight = Math.max(0, thumbInFlight - 1);
          pumpThumbQueue();
        }
        if (location.protocol === 'app:') {
          var dImg = document.createElement('img');
          dImg.className = 'card-thumb';
          dImg.loading = 'lazy';
          dImg.alt = v.name || '';
          dImg.onload = finish;
          dImg.onerror = function() {
            if (dImg.parentNode) dImg.parentNode.removeChild(dImg);
            wrap.removeAttribute('data-th-mounted');
            finish();
          };
          dImg.src = '/api/video-links/desktop-thumb?url=' + encodeURIComponent(v.link);
          wrap.insertBefore(dImg, wrap.firstChild);
          return;
        }
        var pv = document.createElement('video');
        pv.className = 'card-thumb';
        pv.muted = true;
        pv.playsInline = true;
        pv.controls = false;
        pv.preload = thumbMetaVal;
        pv.crossOrigin = 'anonymous';
        pv.style.opacity = '0';
        pv.setAttribute('referrerpolicy', 'no-referrer');
        var retriedNoCors = false;
        var timer = setTimeout(finish, 4000);
        function reveal() {
          clearTimeout(timer);
          try {
            if (pv.videoWidth > 0 && pv.videoHeight > 0) {
              var cw = Math.min(300, pv.videoWidth);
              var ch = Math.max(1, Math.round(cw * (pv.videoHeight / pv.videoWidth)));
              var cvs = document.createElement('canvas');
              cvs.width = cw;
              cvs.height = ch;
              var ctx = cvs.getContext('2d');
              if (ctx) {
                ctx.drawImage(pv, 0, 0, cw, ch);
                var dataUrl = cvs.toDataURL('image/jpeg', 0.68);
                if (dataUrl && dataUrl.indexOf('data:image/') === 0) {
                  persistThumbToCache(v.id, dataUrl);
                  var im = document.createElement('img');
                  im.className = 'card-thumb';
                  im.src = dataUrl;
                  im.alt = v.name || '';
                  if (pv.parentNode) pv.parentNode.replaceChild(im, pv);
                  try { pv.removeAttribute('src'); pv.load(); } catch (e) {}
                  finish();
                  return;
                }
              }
            }
          } catch (e) {}
          pv.style.opacity = '1';
          registerLiveThumb(wrap, pv);
          finish();
        }
        pv.addEventListener('loadeddata', reveal, { once: true });
        pv.addEventListener('seeked', reveal, { once: true });
        pv.addEventListener('error', function() {
          if (!retriedNoCors) {
            retriedNoCors = true;
            pv.removeAttribute('crossorigin');
            pv.crossOrigin = null;
            pv.src = v.link + (String(v.link).indexOf('#') === -1 ? '#t=0.4' : '');
            pv.load();
            return;
          }
          clearTimeout(timer);
          if (pv.parentNode) pv.parentNode.removeChild(pv);
          wrap.removeAttribute('data-th-mounted');
          finish();
        });
        var fragUrl = v.link + (String(v.link).indexOf('#') === -1 ? '#t=0.4' : '');
        pv.src = fragUrl;
        wrap.insertBefore(pv, wrap.firstChild);
      }

      var thumbObserver = ('IntersectionObserver' in window)
        ? new IntersectionObserver(function(entries) {
            for (var i = 0; i < entries.length; i++) {
              var en = entries[i];
              var w = en.target;
              if (en.isIntersecting) {
                if (w.getAttribute('data-th-mounted') === '1') continue;
                var vRef = w.__vidItem;
                if (!vRef) continue;
                if (memThumbCache[vRef.id]) {
                  w.setAttribute('data-th-mounted', '1');
                  var im = document.createElement('img');
                  im.className = 'card-thumb';
                  im.src = memThumbCache[vRef.id];
                  im.alt = vRef.name || '';
                  w.insertBefore(im, w.firstChild);
                  continue;
                }
                thumbQueue.push({ wrap: w, video: vRef });
                pumpThumbQueue();
              } else {
                var idxP = -1;
                for (var k = 0; k < livePreviewPool.length; k++) {
                  if (livePreviewPool[k].wrap === w) { idxP = k; break; }
                }
                if (idxP !== -1 && livePreviewPool.length > 10) {
                  var rem = livePreviewPool.splice(idxP, 1)[0];
                  releaseLiveThumb(rem);
                }
              }
            }
          }, { rootMargin: '220px' })
        : null;

      function attachOuterVisual(wrap, v) {
        if (isArchItem(v)) return;
        var staticThumb = isSafeUrl(v.thumb) ? v.thumb : (isImgItem(v) ? v.link : memThumbCache[v.id]);
        if (staticThumb) {
          wrap.setAttribute('data-th-mounted', '1');
          var img = document.createElement('img');
          img.className = 'card-thumb';
          img.loading = 'lazy';
          img.setAttribute('referrerpolicy', 'no-referrer');
          img.src = staticThumb;
          img.alt = v.name || 'هدية';
          wrap.insertBefore(img, wrap.firstChild);
          return;
        }
        if (isGiftCanvasItem(v)) return;
        wrap.__vidItem = v;
        if (thumbObserver) {
          thumbObserver.observe(wrap);
        } else {
          thumbQueue.push({ wrap: wrap, video: v });
          pumpThumbQueue();
        }
      }

      function renderFeatured() {
        var picks = allVideos.filter(function(v) { return v && isSafeUrl(v.link); }).slice(0, 10);
        if (!picks.length) {
          featuredSection.style.display = 'none';
          return;
        }
        featuredSection.style.display = '';
        featuredTrack.innerHTML = '';
        picks.forEach(function(v, idx) {
          var fc = document.createElement('article');
          fc.className = 'feat-card';
          var w = document.createElement('div');
          w.className = 'video-wrap';
          var scrim = document.createElement('div');
          scrim.className = 'thumb-scrim';
          var tr = document.createElement('button');
          tr.type = 'button';
          tr.className = 'play-trigger';
          tr.innerHTML = '<div class="play-circle">▶</div><div class="play-label">' + (isArchItem(v) ? 'ملف مضغوط' : 'معاينة') + '</div>';
          tr.onclick = function() { openTheaterByVideo(v); };
          var idxM = document.createElement('span');
          idxM.className = 'idx-mark num';
          idxM.textContent = '#' + (idx + 1);
          var fmtM = document.createElement('span');
          fmtM.className = 'fmt-mark';
          fmtM.textContent = getExtLabel(v);
          w.appendChild(scrim);
          w.appendChild(idxM);
          w.appendChild(fmtM);
          w.appendChild(tr);
          attachOuterVisual(w, v);

          var bd = document.createElement('div');
          bd.className = 'card-body';
          var tt = document.createElement('div');
          tt.className = 'card-title';
          tt.textContent = v.name || 'فيديو';
          var mt = document.createElement('div');
          mt.className = 'card-meta';
          mt.innerHTML = '<span class="num">' + fmtBytes(v.size) + '</span><span class="sep">·</span><span>' + escapeHtml(catNameMap[v.category] || 'الكل') + '</span>';
          var bt = document.createElement('div');
          bt.className = 'card-btns';
          var pk = document.createElement('button');
          pk.type = 'button';
          pk.className = 'btn-sm accent';
          pk.setAttribute('data-pick-id', v.id);
          pk.onclick = function() { togglePick(v); };
          bt.appendChild(pk);
          bd.appendChild(tt);
          bd.appendChild(mt);
          bd.appendChild(bt);
          fc.appendChild(w);
          fc.appendChild(bd);
          featuredTrack.appendChild(fc);
        });
      }
      document.getElementById('featPrev').onclick = function() { featuredTrack.scrollBy({ left: 320, behavior: 'smooth' }); };
      document.getElementById('featNext').onclick = function() { featuredTrack.scrollBy({ left: -320, behavior: 'smooth' }); };

      function escapeHtml(str) {
        return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }

      function createVideoCard(v, idx) {
        var card = document.createElement('article');
        card.className = 'card';
        var wrap = document.createElement('div');
        wrap.className = 'video-wrap';
        var isArch = isArchItem(v);

        function showPoster() {
          wrap.innerHTML = '';
          wrap.removeAttribute('data-th-mounted');
          var scrim = document.createElement('div');
          scrim.className = 'thumb-scrim';
          var idxM = document.createElement('span');
          idxM.className = 'idx-mark num';
          idxM.textContent = '#' + (idx + 1);
          var fmtM = document.createElement('span');
          fmtM.className = 'fmt-mark';
          fmtM.textContent = getExtLabel(v);
          wrap.appendChild(scrim);
          wrap.appendChild(idxM);
          wrap.appendChild(fmtM);
          if (isArch) {
            var arch = document.createElement('div');
            arch.style.cssText = 'position:relative;z-index:3;display:flex;align-items:center;justify-content:center;color:#9ef7df;font-size:13px;font-weight:700;padding:14px;text-align:center;';
            arch.textContent = 'مجلد / ملف مضغوط جاهز للتحميل';
            wrap.appendChild(arch);
            return;
          }
          var tr = document.createElement('button');
          tr.type = 'button';
          tr.className = 'play-trigger';
          var cr = document.createElement('div');
          cr.className = 'play-circle';
          cr.textContent = '▶';
          var lb = document.createElement('div');
          lb.className = 'play-label';
          lb.textContent = 'اضغط للتشغيل';
          tr.appendChild(cr);
          tr.appendChild(lb);
          tr.onclick = function() { mountVideoInto(wrap, v, showPoster); };
          wrap.appendChild(tr);
          attachOuterVisual(wrap, v);
        }
        showPoster();

        var body = document.createElement('div');
        body.className = 'card-body';
        var title = document.createElement('div');
        title.className = 'card-title';
        title.title = v.name || 'فيديو';
        title.textContent = v.name || 'فيديو';

        var meta = document.createElement('div');
        meta.className = 'card-meta';
        var s1 = document.createElement('span');
        s1.className = 'num';
        s1.textContent = fmtBytes(v.size);
        var sep1 = document.createElement('span');
        sep1.className = 'sep';
        sep1.textContent = '·';
        var s2 = document.createElement('span');
        s2.textContent = catNameMap[v.category] || 'الكل';
        meta.appendChild(s1);
        meta.appendChild(sep1);
        meta.appendChild(s2);

        var btns = document.createElement('div');
        btns.className = 'card-btns';
        if (!isArch) {
          var thBtn = document.createElement('button');
          thBtn.type = 'button';
          thBtn.className = 'btn-sm';
          thBtn.textContent = 'معاينة';
          thBtn.onclick = function() { openTheaterByVideo(v); };
          btns.appendChild(thBtn);
        }
        var pickBtn = document.createElement('button');
        pickBtn.type = 'button';
        pickBtn.className = 'btn-sm accent';
        pickBtn.setAttribute('data-pick-id', v.id);
        pickBtn.onclick = function() { togglePick(v); };
        btns.appendChild(pickBtn);

        var openA = document.createElement('a');
        openA.className = 'btn-sm';
        openA.href = v.link;
        openA.target = '_blank';
        openA.rel = 'noopener noreferrer';
        openA.textContent = 'فتح';
        btns.appendChild(openA);

        body.appendChild(title);
        body.appendChild(meta);
        body.appendChild(btns);
        card.appendChild(wrap);
        card.appendChild(body);
        return card;
      }

      function renderMoreBatch() {
        var nextEnd = Math.min(filteredList.length, renderedCount + PAGE_SIZE);
        var frag = document.createDocumentFragment();
        for (var i = renderedCount; i < nextEnd; i++) {
          frag.appendChild(createVideoCard(filteredList[i], i));
        }
        grid.appendChild(frag);
        renderedCount = nextEnd;
        loadMoreWrap.style.display = renderedCount < filteredList.length ? 'flex' : 'none';
        syncPickButtons();
      }
      loadMoreBtn.onclick = renderMoreBatch;

      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function(entries) {
          if (entries[0] && entries[0].isIntersecting && renderedCount < filteredList.length) {
            renderMoreBatch();
          }
        }, { rootMargin: '220px' });
        io.observe(loadMoreWrap);
      }

      function applyFilter() {
        stopActiveVideo(null);
        filteredList = allVideos.filter(function(v) {
          if (!v || !isSafeUrl(v.link)) return false;
          if (activeCat !== 'all' && v.category !== activeCat) return false;
          if (query && String(v.name || '').toLowerCase().indexOf(query) === -1) return false;
          return true;
        });
        if (sortMode === 'oldest') {
          filteredList = filteredList.slice().reverse();
        } else if (sortMode === 'largest') {
          filteredList = filteredList.slice().sort(function(a, b) { return (b.size || 0) - (a.size || 0); });
        } else if (sortMode === 'name') {
          filteredList = filteredList.slice().sort(function(a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
        }
        countBox.textContent = filteredList.length;
        grid.innerHTML = '';
        renderedCount = 0;
        if (!filteredList.length) {
          loadMoreWrap.style.display = 'none';
          var em = document.createElement('div');
          em.className = 'empty';
          em.textContent = 'لا توجد أعمال مطابقة حالياً.';
          grid.appendChild(em);
          return;
        }
        renderMoreBatch();
      }

      function openBoxDrawer() {
        boxList.innerHTML = '';
        var keys = Object.keys(pickedMap);
        if (!keys.length) {
          boxList.innerHTML = '<div style="text-align:center;padding:34px 12px;color:var(--mu)">صندوق المختارات فارغ — أضف الأعمال التي تعجبك لإرسالها دفعة واحدة.</div>';
        } else {
          keys.forEach(function(k) {
            var item = pickedMap[k];
            var row = document.createElement('div');
            row.className = 'drawer-row';
            var nm = document.createElement('div');
            nm.style.cssText = 'font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1';
            nm.textContent = item.name || 'عمل';
            var rm = document.createElement('button');
            rm.type = 'button';
            rm.className = 'mini-btn';
            rm.textContent = 'إزالة';
            rm.onclick = function() {
              delete pickedMap[k];
              saveBox();
              syncPickButtons();
              openBoxDrawer();
            };
            row.appendChild(nm);
            row.appendChild(rm);
            boxList.appendChild(row);
          });
        }
        boxModal.classList.add('open');
      }
      function closeBoxDrawer() { boxModal.classList.remove('open'); }
      document.getElementById('openBoxBtn').onclick = openBoxDrawer;
      document.getElementById('fabBoxBtn').onclick = openBoxDrawer;
      document.getElementById('boxCloseBtn').onclick = closeBoxDrawer;
      boxModal.onclick = closeBoxDrawer;
      boxDialog.onclick = function(e) { e.stopPropagation(); };

      function formatSelectionText() {
        var keys = Object.keys(pickedMap);
        if (!keys.length) return '';
        return keys.map(function(k, i) {
          return (i + 1) + '. ' + (pickedMap[k].name || 'عمل') + ' — ' + pickedMap[k].link;
        }).join('\\n');
      }
      document.getElementById('boxCopyAll').onclick = function() {
        var txt = formatSelectionText();
        if (!txt || !navigator.clipboard) return;
        navigator.clipboard.writeText(txt).then(function() {
          document.getElementById('boxCopyAll').textContent = 'تم النسخ ✓';
          setTimeout(function() { document.getElementById('boxCopyAll').textContent = 'نسخ جميع الروابط'; }, 1500);
        });
      };
      document.getElementById('boxSendWa').onclick = function() {
        var txt = formatSelectionText();
        if (!txt) return;
        if (waBase) {
          var a = document.createElement('a');
          a.href = waBase + '?text=' + encodeURIComponent('مرحباً، هذه الأعمال المختارة من المعرض:\\n' + txt);
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        } else if (navigator.clipboard) {
          navigator.clipboard.writeText(txt);
        }
      };
      if (copyPageBtn) {
        copyPageBtn.onclick = function() {
          if (!navigator.clipboard) return;
          navigator.clipboard.writeText(location.href).then(function() {
            copyPageBtn.textContent = 'تم النسخ ✓';
            setTimeout(function() { copyPageBtn.textContent = 'مشاركة المعرض'; }, 1500);
          });
        };
      }

      var touchStartX = 0;
      var touchStartY = 0;
      theaterStage.addEventListener('touchstart', function(e) {
        if (!e.touches || !e.touches[0]) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }, { passive: true });
      theaterStage.addEventListener('touchend', function(e) {
        if (!theaterModal.classList.contains('open') || !e.changedTouches || !e.changedTouches[0]) return;
        var dx = e.changedTouches[0].clientX - touchStartX;
        var dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0) showModalItem(modalIdx + 1);
          else showModalItem(modalIdx - 1);
        }
      }, { passive: true });

      function syncDensityLabel() {
        var isMob = window.innerWidth <= 740;
        if (isMob) {
          densityBtn.textContent = compactGrid ? 'عرض شبكي (2×)' : 'عرض مكبر (1×)';
        } else {
          densityBtn.textContent = compactGrid ? 'عرض عادي' : 'عرض مكثف';
        }
      }

      searchInput.addEventListener('input', function() { query = searchInput.value.trim().toLowerCase(); applyFilter(); });
      sortSelect.addEventListener('change', function() { sortMode = sortSelect.value; applyFilter(); });
      densityBtn.onclick = function() {
        compactGrid = !compactGrid;
        grid.classList.toggle('compact', compactGrid);
        syncDensityLabel();
      };
      window.addEventListener('resize', syncDensityLabel);

      syncDensityLabel();
      saveBox();
      renderHeroPhone();
      renderCats();
      renderFeatured();
      applyFilter();
    })();
  </script>
</body>
</html>`;
}
