export type DownloaderMode = 'video' | 'audio';
export type DownloaderAudioFormat = 'mp3' | 'm4a' | 'opus' | 'wav';
export type DownloaderBrowserCookies =
  | ''
  | 'chrome'
  | 'edge'
  | 'firefox'
  | 'brave'
  | 'opera'
  | 'chromium'
  | 'vivaldi'
  | 'safari';

export type DownloaderJobStatus =
  | 'queued'
  | 'downloading'
  | 'merging'
  | 'completed'
  | 'error'
  | 'canceled';

export interface VideoQualityOption {
  id: string;
  label: string;
  sublabel?: string;
  height?: number;
  fps?: number;
  ext: string;
  filesizeApprox?: number;
  hasAudio?: boolean;
  formatSelector: string;
}

export interface AnalyzedVideoInfo {
  url: string;
  title: string;
  uploader: string;
  channel?: string;
  durationSec: number;
  thumbnail: string;
  extractor: string;
  viewCount?: number;
  uploadDate?: string;
  isDirectMedia?: boolean;
  videoQualities: VideoQualityOption[];
  audioOptions: Array<{
    id: DownloaderAudioFormat;
    label: string;
    sublabel: string;
    ext: string;
  }>;
}

export interface VideoDownloadJob {
  id: string;
  url: string;
  title: string;
  thumbnail?: string;
  extractor?: string;
  mode: DownloaderMode;
  qualityLabel: string;
  formatSelector: string;
  audioFormat: DownloaderAudioFormat;
  status: DownloaderJobStatus;
  percent: number;
  speedText: string;
  etaText: string;
  downloadedBytes: number;
  totalBytes: number;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  downloadUrl?: string;
  previewUrl?: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
}

export interface VideoDownloaderStatusResponse {
  ok: boolean;
  app: string;
  name: string;
  ytdlpFound: boolean;
  ytdlpVersion: string;
  ffmpegFound: boolean;
  platform: string;
  maxConcurrent: number;
  browser: DownloaderBrowserCookies;
  installingEngine?: boolean;
  hasCookiesFile?: boolean;
}

export const ALLOWED_COOKIE_BROWSERS: readonly DownloaderBrowserCookies[] = [
  '',
  'chrome',
  'edge',
  'firefox',
  'brave',
  'opera',
  'chromium',
  'vivaldi',
  'safari',
] as const;

export const ALLOWED_AUDIO_FORMATS: readonly DownloaderAudioFormat[] = [
  'mp3',
  'm4a',
  'opus',
  'wav',
] as const;

const INVISIBLE_BIDI_REGEX = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

export function unwrapRedirectWrapperUrl(urlStr: string): string {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    // Facebook / Instagram link shim: l.facebook.com/l.php?u=..., l.instagram.com/?u=...
    if (
      host === 'l.facebook.com' ||
      host === 'lm.facebook.com' ||
      host === 'l.instagram.com'
    ) {
      const target = parsed.searchParams.get('u');
      if (target && /^https?:\/\//i.test(target)) {
        return target.replace(INVISIBLE_BIDI_REGEX, '').trim();
      }
    }
    // Google redirect wrapper: www.google.com/url?q=... or ?url=...
    if ((host === 'www.google.com' || host === 'google.com') && parsed.pathname === '/url') {
      const target = parsed.searchParams.get('q') || parsed.searchParams.get('url');
      if (target && /^https?:\/\//i.test(target)) {
        return target.replace(INVISIBLE_BIDI_REGEX, '').trim();
      }
    }
  } catch {
    // ignore malformed URL
  }
  return urlStr;
}

export function extractFirstHttpUrlFromText(raw: string): string {
  const text = String(raw || '').replace(INVISIBLE_BIDI_REGEX, '').trim();
  if (!text) return '';
  const match = text.match(/https?:\/\/[^\s<>"'`\u0000-\u001F]+/i);
  if (!match) return text;
  // Trim trailing punctuation commonly attached when copying from chat/captions
  const cleaned = match[0].replace(/[),.;!?\]}»«"'،؛]+$/g, '');
  return unwrapRedirectWrapperUrl(cleaned);
}

export function sanitizeDownloaderUrlForDisplay(raw: string): string {
  const trimmed = extractFirstHttpUrlFromText(raw);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function isSafeHttpMediaUrl(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.length > 2048 || /[\r\n\t\s]/.test(trimmed)) return false;
  if (trimmed.startsWith('-')) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || isBlockedPrivateHostname(host)) return false;
    return true;
  } catch {
    return false;
  }
}

export function isBlockedPrivateHostname(hostname: string): boolean {
  const h = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '::' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal'
  ) {
    return true;
  }
  return isPrivateOrReservedIp(h);
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = String(ip || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!cleaned) return true;

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (cleaned.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(cleaned.slice('::ffff:'.length));
  }

  // IPv4 check
  const ipv4Match = cleaned.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    const c = Number(ipv4Match[3]);
    const d = Number(ipv4Match[4]);
    if ([a, b, c, d].some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  // IPv6 check
  if (cleaned.includes(':')) {
    if (
      cleaned === '::1' ||
      cleaned === '::' ||
      cleaned.startsWith('fc') ||
      cleaned.startsWith('fd') ||
      cleaned.startsWith('fe8') ||
      cleaned.startsWith('fe9') ||
      cleaned.startsWith('fea') ||
      cleaned.startsWith('feb') ||
      cleaned.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }

  return false;
}

export function formatDownloaderDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function formatDownloaderBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function parseYtdlpProgressLine(line: string): {
  percent?: number;
  speedText?: string;
  etaText?: string;
  totalText?: string;
  merging?: boolean;
} | null {
  const text = String(line || '').trim();
  if (!text) return null;

  if (/^\[(?:Merger|ExtractAudio|Fixup|ffmpeg)\]/i.test(text)) {
    return { merging: true, percent: 99 };
  }

  const pctMatch = text.match(/\[download\]\s+(\d{1,3}(?:\.\d+)?)%/i);
  if (!pctMatch) return null;

  const percent = Math.max(0, Math.min(100, Number(pctMatch[1]) || 0));
  const totalMatch = text.match(/of\s+~?([\d.]+\s*[KMGTP]?i?B)/i);
  const speedMatch = text.match(/at\s+([\d.]+\s*[KMGTP]?i?B\/s)/i);
  const etaMatch = text.match(/ETA\s+([0-9:]+|Unknown)/i);

  return {
    percent,
    totalText: totalMatch ? totalMatch[1] : undefined,
    speedText: speedMatch ? speedMatch[1] : undefined,
    etaText: etaMatch && etaMatch[1] !== 'Unknown' ? etaMatch[1] : undefined,
  };
}

export function buildSafeOutputFileName(title: string, ext: string): string {
  const cleanTitle = String(title || 'video')
    .replace(INVISIBLE_BIDI_REGEX, '')
    .replace(/[<>:"/\\|?*#%&;'\x00-\x1F]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .trim()
    .slice(0, 96);
  const safeExt = String(ext || 'mp4')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 8) || 'mp4';
  return `${cleanTitle || 'video'}.${safeExt}`;
}

export function buildQualityOptionsFromYtdlpJson(rawInfo: any, ffmpegFound: boolean): VideoQualityOption[] {
  const formats: any[] = Array.isArray(rawInfo?.formats) ? rawInfo.formats : [];
  const heightsMap = new Map<number, { height: number; fps: number; filesize: number; hasDirectAudio: boolean }>();

  for (const f of formats) {
    if (!f || typeof f !== 'object') continue;
    const vcodec = String(f.vcodec || '');
    if (vcodec === 'none') continue;
    const height = Number(f.height || 0);
    if (!Number.isFinite(height) || height < 144) continue;
    const fps = Number(f.fps || 0);
    const size = Number(f.filesize || f.filesize_approx || 0);
    const hasAudio = String(f.acodec || 'none') !== 'none';

    const prev = heightsMap.get(height);
    if (!prev || size > prev.filesize || (hasAudio && !prev.hasDirectAudio)) {
      heightsMap.set(height, {
        height,
        fps: Math.max(fps, prev?.fps || 0),
        filesize: Math.max(size, prev?.filesize || 0),
        hasDirectAudio: prev?.hasDirectAudio || hasAudio,
      });
    }
  }

  const sortedHeights = Array.from(heightsMap.values()).sort((a, b) => b.height - a.height);
  const options: VideoQualityOption[] = [
    {
      id: 'best',
      label: 'أفضل جودة متاحة (تلقائي)',
      sublabel: ffmpegFound ? 'MP4 • أعلى دقة + صوت' : 'أفضل جودة مباشرة',
      ext: 'mp4',
      formatSelector: ffmpegFound
        ? 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best[ext=mp4]/best'
        : 'best[ext=mp4]/best',
    },
  ];

  const seenStandard = new Set<number>();
  for (const item of sortedHeights) {
    const bucket = item.height;
    if (seenStandard.has(bucket)) continue;
    seenStandard.add(bucket);
    const tag =
      bucket >= 2160
        ? '4K'
        : bucket >= 1440
          ? '2K'
          : bucket >= 1080
            ? 'Full HD'
            : bucket >= 720
              ? 'HD'
              : 'SD';
    const fpsNote = item.fps >= 50 ? ` • ${Math.round(item.fps)}fps` : '';
    const sizeNote = item.filesize > 0 ? ` • ~${formatDownloaderBytes(item.filesize)}` : '';
    options.push({
      id: `h_${bucket}`,
      label: `${bucket}p (${tag})`,
      sublabel: `MP4${fpsNote}${sizeNote}`,
      height: bucket,
      fps: item.fps || undefined,
      ext: 'mp4',
      filesizeApprox: item.filesize || undefined,
      hasAudio: item.hasDirectAudio,
      formatSelector: ffmpegFound
        ? `bestvideo[height<=${bucket}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=${bucket}]+bestaudio/best[height<=${bucket}]/best`
        : `best[height<=${bucket}][ext=mp4]/best[height<=${bucket}]/best`,
    });
    if (options.length >= 8) break;
  }

  return options;
}
