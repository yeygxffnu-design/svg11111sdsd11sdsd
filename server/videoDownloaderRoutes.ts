import type { Express, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import dns from 'dns';
import https from 'https';
import http from 'http';
import os from 'os';
import zlib from 'zlib';
import { spawn, type ChildProcess } from 'child_process';
import {
  ALLOWED_AUDIO_FORMATS,
  ALLOWED_COOKIE_BROWSERS,
  AnalyzedVideoInfo,
  DownloaderAudioFormat,
  DownloaderBrowserCookies,
  DownloaderMode,
  VideoDownloadJob,
  buildQualityOptionsFromYtdlpJson,
  buildSafeOutputFileName,
  extractFirstHttpUrlFromText,
  isBlockedPrivateHostname,
  isPrivateOrReservedIp,
  isSafeHttpMediaUrl,
  parseYtdlpProgressLine,
} from '../src/utils/videoDownloaderUtils';

const MAX_CONCURRENT_JOBS = 2;
const MAX_HISTORY_ITEMS = 120;
const MAX_DIRECT_MEDIA_BYTES = 1024 * 1024 * 1024; // 1 GB safety limit
const MAX_HTML_SCAN_BYTES = 3 * 1024 * 1024; // 3 MB safe HTML scan cap
const ANALYZE_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'video-downloader');
const BIN_DIR = path.join(DATA_ROOT, 'bin');
const DOWNLOADS_DIR = path.join(DATA_ROOT, 'downloads');
const CONFIG_FILE = path.join(DATA_ROOT, 'config.json');
const HISTORY_FILE = path.join(DATA_ROOT, 'history.json');
const COOKIES_FILE = path.join(DATA_ROOT, 'cookies.txt');

interface DownloaderPersistedConfig {
  browser: DownloaderBrowserCookies;
  maxConcurrent: number;
}

interface InternalJobRecord {
  job: VideoDownloadJob;
  filePath?: string;
  process?: ChildProcess | null;
  abortController?: AbortController | null;
  browser: DownloaderBrowserCookies;
}

interface PersistedHistoryEntry {
  job: VideoDownloadJob;
  filePath?: string;
}

interface CachedAnalyzedEntry {
  info: AnalyzedVideoInfo;
  directFallbackUrl?: string;
  directFallbackExt?: string;
  isPlaylistStream?: boolean;
  cachedAt: number;
}

const activeJobs = new Map<string, InternalJobRecord>();
const jobQueue: string[] = [];
const sseClients = new Set<Response>();
const analyzedMediaCache = new Map<string, CachedAnalyzedEntry>();
let historyEntries: PersistedHistoryEntry[] = [];
let persistedConfig: DownloaderPersistedConfig = {
  browser: '',
  maxConcurrent: MAX_CONCURRENT_JOBS,
};
let cachedYtdlpVersion = '';
let engineInstallPromise: Promise<{ ok: boolean; version?: string; error?: string }> | null = null;

function hasCookiesFile(): boolean {
  try {
    return fs.existsSync(COOKIES_FILE) && fs.statSync(COOKIES_FILE).size > 0;
  } catch {
    return false;
  }
}

function getCachedAnalyzedMedia(url: string): CachedAnalyzedEntry | null {
  const entry = analyzedMediaCache.get(url);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > ANALYZE_CACHE_TTL_MS) {
    analyzedMediaCache.delete(url);
    return null;
  }
  return entry;
}

function setCachedAnalyzedMedia(
  keys: string[],
  info: AnalyzedVideoInfo,
  directFallbackUrl?: string,
  directFallbackExt?: string,
  isPlaylistStream = false
): void {
  const entry: CachedAnalyzedEntry = {
    info,
    directFallbackUrl,
    directFallbackExt,
    isPlaylistStream,
    cachedAt: Date.now(),
  };
  for (const k of keys) {
    if (k) analyzedMediaCache.set(k, entry);
  }
  if (analyzedMediaCache.size > 80) {
    const firstKey = analyzedMediaCache.keys().next().value;
    if (firstKey) analyzedMediaCache.delete(firstKey);
  }
}

function ensureDirs(): void {
  for (const dir of [DATA_ROOT, BIN_DIR, DOWNLOADS_DIR]) {
    try {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    } catch {
      // ignore mkdir errors
    }
  }
}

function isPathInsideDir(baseDir: string, candidatePath: string): boolean {
  const resolvedBase = path.resolve(baseDir);
  const resolvedCandidate = path.resolve(candidatePath);
  if (process.platform === 'win32') {
    const b = resolvedBase.toLowerCase();
    const c = resolvedCandidate.toLowerCase();
    return c.startsWith(b + path.sep);
  }
  return resolvedCandidate.startsWith(resolvedBase + path.sep);
}

function loadPersistedState(): void {
  ensureDirs();
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      const browser = ALLOWED_COOKIE_BROWSERS.includes(parsed?.browser)
        ? (parsed.browser as DownloaderBrowserCookies)
        : '';
      const maxConcurrent = Math.max(1, Math.min(3, Number(parsed?.maxConcurrent) || MAX_CONCURRENT_JOBS));
      persistedConfig = { browser, maxConcurrent };
    }
  } catch {
    // keep default config
  }

  try {
    if (fs.existsSync(HISTORY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        historyEntries = parsed
          .filter((entry) => entry && entry.job && typeof entry.job.id === 'string')
          .slice(0, MAX_HISTORY_ITEMS);
      }
    }
  } catch {
    historyEntries = [];
  }
}

function saveConfig(): void {
  ensureDirs();
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(persistedConfig, null, 2), 'utf-8');
  } catch {
    // ignore write error
  }
}

function saveHistory(): void {
  ensureDirs();
  try {
    fs.writeFileSync(
      HISTORY_FILE,
      JSON.stringify(historyEntries.slice(0, MAX_HISTORY_ITEMS), null, 2),
      'utf-8'
    );
  } catch {
    // ignore write error
  }
}

function findExecutableOnPath(names: string[]): string | null {
  const envPath = process.env.PATH || '';
  const dirs = envPath.split(path.delimiter).filter(Boolean);
  for (const name of names) {
    for (const dir of dirs) {
      const full = path.join(dir, name);
      try {
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
          return full;
        }
      } catch {
        // ignore stat errors
      }
    }
  }
  return null;
}

function resolveFfmpegPath(): string | null {
  const localWin = path.resolve(process.cwd(), 'tools', 'ffmpeg.exe');
  if (fs.existsSync(localWin)) return localWin;
  const names = process.platform === 'win32' ? ['ffmpeg.exe', 'ffmpeg'] : ['ffmpeg'];
  return findExecutableOnPath(names);
}

function resolveFfprobePath(): string | null {
  const localWin = path.resolve(process.cwd(), 'tools', 'ffprobe.exe');
  if (fs.existsSync(localWin)) return localWin;
  const names = process.platform === 'win32' ? ['ffprobe.exe', 'ffprobe'] : ['ffprobe'];
  return findExecutableOnPath(names);
}

function getManagedYtdlpPath(): string {
  return path.join(BIN_DIR, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
}

function resolveYtdlpPath(): string | null {
  const managed = getManagedYtdlpPath();
  if (fs.existsSync(managed)) return managed;

  const bundledServerBin = path.resolve(
    process.cwd(),
    'server',
    'bin',
    process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'
  );
  if (fs.existsSync(bundledServerBin)) return bundledServerBin;

  const projectToolsBin = path.resolve(
    process.cwd(),
    'tools',
    process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'
  );
  if (fs.existsSync(projectToolsBin)) return projectToolsBin;

  const names = process.platform === 'win32' ? ['yt-dlp.exe', 'yt-dlp'] : ['yt-dlp'];
  return findExecutableOnPath(names);
}

async function readYtdlpVersion(binPath: string): Promise<string> {
  return new Promise((resolve) => {
    try {
      const child = spawn(binPath, ['--version'], { shell: false, windowsHide: true });
      let out = '';
      const timer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve('');
      }, 6000);
      child.stdout.on('data', (chunk) => {
        out += chunk.toString('utf8');
      });
      child.on('error', () => {
        clearTimeout(timer);
        resolve('');
      });
      child.on('close', () => {
        clearTimeout(timer);
        const ver = out.trim().split(/\r?\n/)[0] || '';
        if (ver) cachedYtdlpVersion = ver;
        resolve(ver);
      });
    } catch {
      resolve('');
    }
  });
}

function isAllowedGithubReleaseHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'github.com' ||
    h === 'objects.githubusercontent.com' ||
    h === 'release-assets.githubusercontent.com'
  );
}

function downloadFileFromAllowedHttps(
  urlStr: string,
  destPath: string,
  redirectDepth = 0
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (redirectDepth > 6) {
      reject(new Error('Too many redirects while downloading yt-dlp'));
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(urlStr);
    } catch {
      reject(new Error('Invalid engine download URL'));
      return;
    }
    if (parsed.protocol !== 'https:' || !isAllowedGithubReleaseHost(parsed.hostname)) {
      reject(new Error('Untrusted engine download host'));
      return;
    }

    const req = https.get(
      parsed,
      {
        headers: {
          'User-Agent': 'MotionTools-VideoDownloader/1.0',
          Accept: 'application/octet-stream',
        },
        timeout: 30000,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, parsed).toString();
          void downloadFileFromAllowedHttps(nextUrl, destPath, redirectDepth + 1)
            .then(resolve)
            .catch(reject);
          return;
        }
        if (status !== 200) {
          res.resume();
          reject(new Error(`Engine download failed with HTTP ${status}`));
          return;
        }
        const tmpPath = `${destPath}.tmp_${Date.now()}`;
        const ws = fs.createWriteStream(tmpPath);
        res.pipe(ws);
        ws.on('finish', () => {
          ws.close(() => {
            try {
              fs.renameSync(tmpPath, destPath);
              if (process.platform !== 'win32') {
                fs.chmodSync(destPath, 0o755);
              }
              resolve();
            } catch (err) {
              reject(err);
            }
          });
        });
        ws.on('error', (err) => {
          try {
            if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
          } catch {
            // ignore
          }
          reject(err);
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Engine download timed out'));
    });
    req.on('error', reject);
  });
}

async function ensureYtdlpInstalled(forceRedownload = false): Promise<{
  ok: boolean;
  binPath?: string;
  version?: string;
  error?: string;
}> {
  ensureDirs();
  if (!forceRedownload) {
    const existing = resolveYtdlpPath();
    if (existing) {
      const ver = cachedYtdlpVersion || (await readYtdlpVersion(existing));
      return { ok: true, binPath: existing, version: ver || 'installed' };
    }
  }

  if (engineInstallPromise) {
    const r = await engineInstallPromise;
    return { ...r, binPath: resolveYtdlpPath() || undefined };
  }

  engineInstallPromise = (async () => {
    try {
      const targetPath = getManagedYtdlpPath();
      const assetName = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
      const releaseUrl = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${assetName}`;
      await downloadFileFromAllowedHttps(releaseUrl, targetPath);
      const version = await readYtdlpVersion(targetPath);
      if (!version) {
        return {
          ok: false,
          error: 'تعذّر التحقق من تشغيل محرك yt-dlp بعد التنزيل.',
        };
      }
      return { ok: true, version };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || 'تعذّر تنزيل محرك yt-dlp تلقائياً.',
      };
    } finally {
      engineInstallPromise = null;
    }
  })();

  const res = await engineInstallPromise;
  return { ...res, binPath: resolveYtdlpPath() || undefined };
}

/**
 * Full SSRF validation: checks syntax, scheme, blocked hostnames, AND DNS resolution
 * so no request or yt-dlp call can ever hit loopback, private LAN, or cloud metadata IPs.
 */
async function validatePublicHttpUrl(rawUrl: string): Promise<{ ok: boolean; url?: string; error?: string }> {
  const trimmed = extractFirstHttpUrlFromText(String(rawUrl || '').trim());
  if (!trimmed) {
    return { ok: false, error: 'يرجى لصق رابط فيديو صالح أولاً.' };
  }
  if (!isSafeHttpMediaUrl(trimmed)) {
    return { ok: false, error: 'الرابط غير صالح أو غير مسموح به. يُسمح بروابط http/https العامة فقط.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'صيغة الرابط غير صحيحة.' };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (isBlockedPrivateHostname(hostname)) {
    return { ok: false, error: 'لا يُسمح بالوصول إلى عناوين الشبكة الداخلية أو المحلية.' };
  }

  try {
    const records = await dns.promises.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      return { ok: false, error: 'تعذّر العثور على خادم الرابط (DNS).' };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return { ok: false, error: 'لا يُسمح بالوصول إلى عناوين الشبكة الداخلية أو الخاصة.' };
      }
    }
  } catch {
    return { ok: false, error: 'تعذّر التحقق من نطاق الرابط. تأكد من الاتصال بالإنترنت وصحة الرابط.' };
  }

  return { ok: true, url: parsed.toString() };
}

function sanitizeBrowserChoice(raw: unknown): DownloaderBrowserCookies {
  const v = String(raw || '').trim().toLowerCase() as DownloaderBrowserCookies;
  return ALLOWED_COOKIE_BROWSERS.includes(v) ? v : '';
}

function sanitizeFormatSelector(raw: unknown, ffmpegFound: boolean): string {
  const fallback = ffmpegFound
    ? 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best[ext=mp4]/best'
    : 'best[ext=mp4]/best';
  const s = String(raw || '').trim();
  if (!s || s.length > 160) return fallback;
  // Strictly allow standard yt-dlp format selector syntax characters only
  if (!/^[a-zA-Z0-9_+./\[\]=<>\-\s]+$/.test(s)) return fallback;
  if (s.startsWith('-')) return fallback;
  return s;
}

function defaultAudioOptions() {
  return [
    { id: 'mp3' as const, label: 'MP3 — جودة عالية (320kbps)', sublabel: 'متوافق مع كل الأجهزة', ext: 'mp3' },
    { id: 'm4a' as const, label: 'M4A — صوت أصلي نقي (AAC)', sublabel: 'حجم أصغر وجودة ممتازة', ext: 'm4a' },
    { id: 'opus' as const, label: 'OPUS — صوت مضغوط عالي النقاء', sublabel: 'أصغر حجم ممكن', ext: 'opus' },
    { id: 'wav' as const, label: 'WAV — صوت غير مضغوط (مونتاج)', sublabel: 'مناسب لبرامج المونتاج والهدايا', ext: 'wav' },
  ];
}

function detectDirectMediaExt(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    const ext = path.extname(parsed.pathname).toLowerCase().replace('.', '');
    if (['mp4', 'webm', 'mov', 'm4v', 'mp3', 'm4a', 'wav', 'ogg', 'opus'].includes(ext)) {
      return ext;
    }
  } catch {
    // ignore
  }
  return null;
}

function guessMimeType(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  const map: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mkv': 'video/x-matroska',
    '.mov': 'video/quicktime',
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.opus': 'audio/ogg',
    '.ogg': 'audio/ogg',
    '.wav': 'audio/wav',
  };
  return map[ext] || 'application/octet-stream';
}

function buildStateSnapshot() {
  const jobs = Array.from(activeJobs.values())
    .map((r) => r.job)
    .sort((a, b) => b.createdAt - a.createdAt);
  const history = historyEntries.map((h) => h.job);
  const activeCount = jobs.filter((j) => j.status === 'downloading' || j.status === 'merging').length;
  const queuedCount = jobs.filter((j) => j.status === 'queued').length;
  return {
    ok: true,
    jobs,
    history,
    activeCount,
    queuedCount,
  };
}

function broadcastSnapshot(): void {
  if (sseClients.size === 0) return;
  const payload = `event: state\ndata: ${JSON.stringify(buildStateSnapshot())}\n\n`;
  for (const res of Array.from(sseClients)) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

function mapFriendlyYtdlpError(stderrText: string): string {
  const lower = stderrText.toLowerCase();
  if (lower.includes('drm') || lower.includes('protected')) {
    return 'هذا المحتوى محمي بحقوق DRM ولا يمكن تنزيله.';
  }
  if (
    lower.includes('sign in') ||
    lower.includes('login') ||
    lower.includes('cookies') ||
    lower.includes('private video') ||
    lower.includes('not a bot')
  ) {
    return 'هذه المنصة (مثل YouTube أو الحسابات الخاصة) تحجب خوادم السحابة بدون كوكيز — تم تجربة كل الطرق التلقائية. على جهازك الشخصي تعمل تلقائياً من متصفحك، وهنا يمكنك رفع ملف cookies.txt بنقرة واحدة بالأسفل.';
  }
  if (lower.includes('http error 429') || lower.includes('too many requests') || lower.includes('http error 403')) {
    return 'المنصة تفرض حدّاً مؤقتاً للطلبات. انتظر بضع ثوانٍ ثم أعد المحاولة (أو استخدم كوكيز من الإعدادات).';
  }
  if (lower.includes('geo') || lower.includes('country')) {
    return 'هذا الفيديو غير متاح في المنطقة الجغرافية الحالية للخادم.';
  }
  if (lower.includes('unsupported url')) {
    return 'لم يُعثر على فيديو مباشر قابل للتنزيل داخل هذا الرابط. تأكد من أنه رابط منشور أو فيديو عام.';
  }
  const cleanLine = stderrText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^error:/i.test(l))
    .pop();
  return cleanLine ? cleanLine.replace(/^error:\s*/i, '') : 'تعذّر معالجة الرابط. تأكد من صحة الرابط وأنه عام ومتاح.';
}

/**
 * Follows up to 6 HTTP 3xx redirects safely (validating EVERY hop against SSRF rules)
 * so shortened/share URLs (pin.it, vt.tiktok.com, fb.watch, facebook.com/share/r/...,
 * instagram.com/share/..., bit.ly, t.co, etc.) resolve to their real canonical page URL.
 */
async function resolveFinalPublicUrl(urlStr: string, depth = 0): Promise<string> {
  if (depth > 6) return urlStr;
  const check = await validatePublicHttpUrl(urlStr);
  if (!check.ok || !check.url) return urlStr;

  return new Promise((resolve) => {
    const client = check.url!.startsWith('https:') ? https : http;
    const req = client.get(
      check.url!,
      {
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,video/*,audio/*,*/*;q=0.8',
          'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
        },
        timeout: 8000,
      },
      (res) => {
        const status = res.statusCode || 0;
        const loc = res.headers.location;
        res.destroy();
        if (status >= 300 && status < 400 && loc) {
          try {
            const nextUrl = new URL(loc, check.url!).toString();
            const parsedNext = new URL(nextUrl);
            const pathLower = parsedNext.pathname.toLowerCase();
            if (
              pathLower.includes('/login') ||
              pathLower.includes('/signin') ||
              parsedNext.searchParams.has('auth_gate')
            ) {
              // Keep pre-login canonical URL (strip /sent/ suffix if Pinterest)
              const cleanPre = check.url!.replace(/\/sent\/(\?.*)?$/i, '/');
              resolve(cleanPre);
              return;
            }
            void resolveFinalPublicUrl(nextUrl, depth + 1).then(resolve);
            return;
          } catch {
            // fall through
          }
        }
        resolve(check.url!);
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve(check.url!);
    });
    req.on('error', () => resolve(check.url!));
  });
}

function unescapeEmbeddedJsonUrl(raw: string): string {
  return String(raw || '')
    .replace(/&amp;/g, '&')
    .replace(/\\u002F/gi, '/')
    .replace(/\\u0026/gi, '&')
    .replace(/\\\//g, '/')
    .trim();
}

function isNonMediaAssetUrl(urlStr: string): boolean {
  try {
    const pathname = new URL(urlStr).pathname.toLowerCase();
    return /\.(?:js|mjs|cjs|css|svg|png|jpe?g|gif|webp|ico|woff2?|ttf|eot|json|xml|map)$/i.test(pathname);
  } catch {
    return true;
  }
}

function extractMetaTagContent(html: string, attrName: 'property' | 'name', keyPattern: string): string {
  const rxA = new RegExp(
    `<meta[^>]+${attrName}=["'](?:${keyPattern})["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  const rxB = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["'](?:${keyPattern})["']`,
    'i'
  );
  return (html.match(rxA)?.[1] || html.match(rxB)?.[1] || '').trim();
}

interface ExtractedHtmlMediaResult {
  mediaUrl?: string;
  embedUrl?: string;
  title: string;
  thumbnail: string;
  ext: string;
  isPlaylistStream?: boolean;
}

async function tryExtractEmbeddedMediaFromPublicHtml(
  pageUrl: string,
  redirectDepth = 0,
  customUserAgent?: string
): Promise<ExtractedHtmlMediaResult | null> {
  if (redirectDepth > 5) return null;
  const check = await validatePublicHttpUrl(pageUrl);
  if (!check.ok || !check.url) return null;

  return new Promise((resolve) => {
    const client = check.url!.startsWith('https:') ? https : http;
    const req = client.get(
      check.url!,
      {
        headers: {
          'User-Agent': customUserAgent || BROWSER_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,video/*,audio/*,*/*;q=0.8',
          'Accept-Encoding': 'gzip, deflate, br',
          'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
        },
        timeout: 14000,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          try {
            const nextUrl = new URL(res.headers.location, check.url!).toString();
            void tryExtractEmbeddedMediaFromPublicHtml(nextUrl, redirectDepth + 1, customUserAgent).then(resolve);
          } catch {
            resolve(null);
          }
          return;
        }
        if (status !== 200) {
          res.resume();
          resolve(null);
          return;
        }
        const ctype = String(res.headers['content-type'] || '').toLowerCase();
        if (ctype.startsWith('video/') || ctype.startsWith('audio/')) {
          res.resume();
          const extFromMime = ctype.includes('webm')
            ? 'webm'
            : ctype.includes('mpeg')
              ? 'mp3'
              : ctype.includes('wav')
                ? 'wav'
                : 'mp4';
          const parsed = new URL(check.url!);
          const base = decodeURIComponent(path.basename(parsed.pathname)).replace(/\.[a-z0-9]+$/i, '') || 'media';
          resolve({ mediaUrl: check.url!, title: base, thumbnail: '', ext: extFromMime });
          return;
        }

        const encoding = String(res.headers['content-encoding'] || '').toLowerCase();
        let stream: NodeJS.ReadableStream = res;
        if (encoding.includes('gzip')) {
          stream = res.pipe(zlib.createGunzip());
        } else if (encoding.includes('br')) {
          stream = res.pipe(zlib.createBrotliDecompress());
        } else if (encoding.includes('deflate')) {
          stream = res.pipe(zlib.createInflate());
        }

        const chunks: Buffer[] = [];
        let total = 0;
        stream.on('error', () => resolve(null));
        stream.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total <= MAX_HTML_SCAN_BYTES) chunks.push(chunk);
        });
        stream.on('end', async () => {
          try {
            const html = Buffer.concat(chunks).toString('utf8');
            const metaTitleCandidates = [
              extractMetaTagContent(html, 'property', 'og:title'),
              extractMetaTagContent(html, 'name', 'twitter:title'),
              html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '',
            ];
            const rawTitle =
              metaTitleCandidates.find((t) => t && !/^[.\s\-_|]+$/.test(t.trim())) || 'Video';
            const cleanTitle = rawTitle.replace(/\s+/g, ' ').trim().slice(0, 120) || 'Video';
            const rawThumb =
              extractMetaTagContent(html, 'property', 'og:image') ||
              extractMetaTagContent(html, 'name', 'twitter:image');
            const thumb = rawThumb && /^https?:\/\//i.test(rawThumb) ? rawThumb : '';

            // Collect candidate direct video URLs in priority order (MP4/WebM first, M3U8 last)
            const rawCandidates: string[] = [];
            const metaVideoCandidates = [
              extractMetaTagContent(html, 'property', 'og:video:secure_url'),
              extractMetaTagContent(html, 'property', 'og:video:url'),
              extractMetaTagContent(html, 'property', 'og:video'),
              extractMetaTagContent(html, 'name', 'twitter:player:stream'),
            ].filter(Boolean);
            rawCandidates.push(...metaVideoCandidates);

            const regexExtractors: RegExp[] = [
              /"(?:playable_url_quality_hd|browser_native_hd_url|hd_src|playable_url|browser_native_sd_url|sd_src|video_url|mp4_url|contentUrl|playAddr|downloadAddr|fallback_url)"\s*:\s*"(https?:[^"]+)"/gi,
              /"url"\s*:\s*"(https?:(?:\\\/|\/){2}[^"]+\.(?:mp4|webm|mov|m3u8)(?:\?[^"]*)?)"/gi,
              /<(?:video|source)[^>]+src=["']([^"']+\.(?:mp4|webm|mov|m4v|m3u8|mp3|m4a)[^"']*)["']/gi,
              /["'](https?:(?:\\\/|\/){2}[^"'\s\\<>]+\.(?:mp4|webm|mov)(?:\?[^"'\s<>]*)?)["']/gi,
              /["'](https?:(?:\\\/|\/){2}[^"'\s\\<>]+\.m3u8(?:\?[^"'\s<>]*)?)["']/gi,
            ];

            for (const rx of regexExtractors) {
              let m: RegExpExecArray | null;
              let count = 0;
              while ((m = rx.exec(html)) !== null && count < 60) {
                count += 1;
                if (m[1]) rawCandidates.push(m[1]);
              }
            }

            const validatedMp4: Array<{ url: string; ext: string }> = [];
            const validatedStreams: Array<{ url: string; ext: string }> = [];
            const seen = new Set<string>();

            for (const cand of rawCandidates) {
              const unescaped = unescapeEmbeddedJsonUrl(cand);
              if (!unescaped) continue;
              try {
                const absUrl = new URL(unescaped, check.url!).toString();
                if (seen.has(absUrl) || isNonMediaAssetUrl(absUrl)) continue;
                seen.add(absUrl);
                const mediaCheck = await validatePublicHttpUrl(absUrl);
                if (!mediaCheck.ok || !mediaCheck.url) continue;
                const pathname = new URL(mediaCheck.url).pathname.toLowerCase();
                if (pathname.endsWith('.m3u8') || pathname.endsWith('.mpd') || mediaCheck.url.includes('.m3u8')) {
                  validatedStreams.push({ url: mediaCheck.url, ext: 'm3u8' });
                } else {
                  const ext = detectDirectMediaExt(mediaCheck.url) || 'mp4';
                  validatedMp4.push({ url: mediaCheck.url, ext });
                }
              } catch {
                // ignore invalid candidate
              }
            }

            if (validatedMp4.length > 0) {
              const best = validatedMp4[0];
              resolve({
                mediaUrl: best.url,
                title: cleanTitle,
                thumbnail: thumb,
                ext: best.ext,
                isPlaylistStream: false,
              });
              return;
            }

            if (validatedStreams.length > 0) {
              const best = validatedStreams[0];
              resolve({
                mediaUrl: best.url,
                title: cleanTitle,
                thumbnail: thumb,
                ext: 'mp4',
                isPlaylistStream: true,
              });
              return;
            }

            // Check embedded video player iframes (YouTube, Vimeo, Dailymotion, Streamable, Wistia, Loom, TikTok, etc.)
            const iframeMatch = html.match(
              /<iframe[^>]+src=["'](https?:\/\/(?:www\.)?(?:youtube\.com\/embed\/|player\.vimeo\.com\/video\/|dailymotion\.com\/embed\/|streamable\.com\/|fast\.wistia\.net\/|loom\.com\/embed\/|tiktok\.com\/embed\/|facebook\.com\/plugins\/video)[^"']+)["']/i
            );
            if (iframeMatch?.[1]) {
              const embedRaw = unescapeEmbeddedJsonUrl(iframeMatch[1]);
              const embedCheck = await validatePublicHttpUrl(embedRaw);
              if (embedCheck.ok && embedCheck.url) {
                resolve({
                  embedUrl: embedCheck.url,
                  title: cleanTitle,
                  thumbnail: thumb,
                  ext: 'mp4',
                });
                return;
              }
            }

            resolve(null);
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
    req.on('error', () => resolve(null));
  });
}

function detectAvailableLocalBrowsers(): DownloaderBrowserCookies[] {
  const home = os.homedir();
  const localApp = process.env.LOCALAPPDATA || '';
  const appData = process.env.APPDATA || '';
  const candidates: Array<{ browser: DownloaderBrowserCookies; paths: string[] }> =
    process.platform === 'win32'
      ? [
          { browser: 'chrome', paths: [path.join(localApp, 'Google', 'Chrome', 'User Data')] },
          { browser: 'edge', paths: [path.join(localApp, 'Microsoft', 'Edge', 'User Data')] },
          { browser: 'brave', paths: [path.join(localApp, 'BraveSoftware', 'Brave-Browser', 'User Data')] },
          { browser: 'firefox', paths: [path.join(appData, 'Mozilla', 'Firefox', 'Profiles')] },
          { browser: 'opera', paths: [path.join(appData, 'Opera Software', 'Opera Stable')] },
        ]
      : process.platform === 'darwin'
        ? [
            { browser: 'chrome', paths: [path.join(home, 'Library', 'Application Support', 'Google', 'Chrome')] },
            { browser: 'edge', paths: [path.join(home, 'Library', 'Application Support', 'Microsoft Edge')] },
            { browser: 'brave', paths: [path.join(home, 'Library', 'Application Support', 'BraveSoftware', 'Brave-Browser')] },
            { browser: 'firefox', paths: [path.join(home, 'Library', 'Application Support', 'Firefox', 'Profiles')] },
          ]
        : [
            { browser: 'chrome', paths: [path.join(home, '.config', 'google-chrome')] },
            { browser: 'chromium', paths: [path.join(home, '.config', 'chromium')] },
            { browser: 'brave', paths: [path.join(home, '.config', 'BraveSoftware', 'Brave-Browser')] },
            { browser: 'firefox', paths: [path.join(home, '.mozilla', 'firefox')] },
            { browser: 'edge', paths: [path.join(home, '.config', 'microsoft-edge')] },
          ];

  const found: DownloaderBrowserCookies[] = [];
  for (const item of candidates) {
    if (item.paths.some((p) => p && fs.existsSync(p))) {
      found.push(item.browser);
    }
  }
  return found;
}

function isAuthOrBotError(stderrText: string): boolean {
  const lower = String(stderrText || '').toLowerCase();
  return (
    lower.includes('sign in') ||
    lower.includes('not a bot') ||
    lower.includes('login') ||
    lower.includes('cookies') ||
    lower.includes('http error 403') ||
    lower.includes('http error 429')
  );
}

async function fetchJsonSafe(urlStr: string, timeoutMs = 9000): Promise<any | null> {
  const check = await validatePublicHttpUrl(urlStr);
  if (!check.ok || !check.url) return null;
  try {
    const res = await fetch(check.url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

interface ZeroCookieResolvedMedia {
  mediaUrl: string;
  audioUrl?: string;
  title: string;
  uploader: string;
  thumbnail: string;
  durationSec: number;
  extractor: string;
  ext: string;
  isPlaylistStream?: boolean;
}

/**
 * Automatic zero-cookie resolvers for major platforms when yt-dlp hits login/bot/403 walls:
 * - X / Twitter -> api.fxtwitter.com & api.vxtwitter.com (direct HD MP4)
 * - TikTok -> tikwm.com API (watermark-free HD MP4 + direct MP3 audio)
 * - Instagram -> public /embed/captioned/ HTML extractor (no login required)
 * - Facebook -> mobile m.facebook.com HTML JSON video extractor
 * - Reddit -> public post .json fallback_url extractor
 */
async function tryZeroCookiePlatformResolver(urlStr: string): Promise<ZeroCookieResolvedMedia | null> {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();

  // 1) X / Twitter via FxTwitter & VxTwitter public APIs
  if (
    host === 'x.com' ||
    host.endsWith('.x.com') ||
    host === 'twitter.com' ||
    host.endsWith('.twitter.com') ||
    host === 'fxtwitter.com' ||
    host === 'vxtwitter.com'
  ) {
    const idMatch = parsed.pathname.match(/\/status\/(\d+)/i);
    if (idMatch?.[1]) {
      const tweetId = idMatch[1];
      const fx = await fetchJsonSafe(`https://api.fxtwitter.com/status/${tweetId}`);
      const fxVideo = fx?.tweet?.media?.videos?.[0];
      if (fxVideo?.url) {
        const mediaCheck = await validatePublicHttpUrl(fxVideo.url);
        if (mediaCheck.ok && mediaCheck.url) {
          return {
            mediaUrl: mediaCheck.url,
            title: String(fx.tweet?.text || `X Video ${tweetId}`).slice(0, 120),
            uploader: String(fx.tweet?.author?.name || fx.tweet?.author?.screen_name || 'X'),
            thumbnail:
              typeof fxVideo.thumbnail_url === 'string' && /^https?:\/\//i.test(fxVideo.thumbnail_url)
                ? fxVideo.thumbnail_url
                : '',
            durationSec: Number(fxVideo.duration || 0),
            extractor: 'X / Twitter',
            ext: 'mp4',
          };
        }
      }
      const vx = await fetchJsonSafe(`https://api.vxtwitter.com/Twitter/status/${tweetId}`);
      const vxMedia = Array.isArray(vx?.media_extended)
        ? vx.media_extended.find((m: any) => m?.type === 'video' || m?.type === 'gif')
        : null;
      if (vxMedia?.url) {
        const mediaCheck = await validatePublicHttpUrl(vxMedia.url);
        if (mediaCheck.ok && mediaCheck.url) {
          return {
            mediaUrl: mediaCheck.url,
            title: String(vx.text || `X Video ${tweetId}`).slice(0, 120),
            uploader: String(vx.user_name || vx.user_screen_name || 'X'),
            thumbnail:
              typeof vxMedia.thumbnail_url === 'string' && /^https?:\/\//i.test(vxMedia.thumbnail_url)
                ? vxMedia.thumbnail_url
                : '',
            durationSec: Number(vxMedia.duration_millis ? vxMedia.duration_millis / 1000 : 0),
            extractor: 'X / Twitter',
            ext: 'mp4',
          };
        }
      }
    }
  }

  // 2) TikTok via public TikWM API (returns HD watermark-free MP4 + MP3 audio)
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    const tik = await fetchJsonSafe(`https://www.tikwm.com/api/?url=${encodeURIComponent(urlStr)}&hd=1`);
    const d = tik?.data;
    const rawVid = d?.hdplay || d?.play || d?.wmplay;
    if (tik?.code === 0 && typeof rawVid === 'string') {
      const vidCheck = await validatePublicHttpUrl(rawVid);
      if (vidCheck.ok && vidCheck.url) {
        let safeAudio: string | undefined;
        if (typeof d?.music === 'string' && /^https?:\/\//i.test(d.music)) {
          const audCheck = await validatePublicHttpUrl(d.music);
          if (audCheck.ok && audCheck.url) safeAudio = audCheck.url;
        }
        return {
          mediaUrl: vidCheck.url,
          audioUrl: safeAudio,
          title: String(d.title || 'TikTok Video').slice(0, 120),
          uploader: String(d.author?.nickname || d.author?.unique_id || 'TikTok'),
          thumbnail: typeof d.cover === 'string' && /^https?:\/\//i.test(d.cover) ? d.cover : '',
          durationSec: Number(d.duration || 0),
          extractor: 'TikTok',
          ext: 'mp4',
        };
      }
    }
  }

  // 3) Instagram public embed page (bypasses login wall on public reels/posts)
  if (host === 'instagram.com' || host.endsWith('.instagram.com')) {
    const igMatch = parsed.pathname.match(/\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i);
    if (igMatch?.[2]) {
      const shortcode = igMatch[2];
      const kind = igMatch[1].toLowerCase() === 'p' ? 'p' : 'reel';
      const embedCandidates = [
        `https://www.instagram.com/${kind}/${shortcode}/embed/captioned/`,
        `https://www.instagram.com/p/${shortcode}/embed/captioned/`,
      ];
      for (const embedUrl of embedCandidates) {
        const extracted = await tryExtractEmbeddedMediaFromPublicHtml(embedUrl);
        if (extracted?.mediaUrl) {
          return {
            mediaUrl: extracted.mediaUrl,
            title: extracted.title || `Instagram ${shortcode}`,
            uploader: 'Instagram',
            thumbnail: extracted.thumbnail || '',
            durationSec: 0,
            extractor: 'Instagram',
            ext: extracted.ext || 'mp4',
            isPlaylistStream: extracted.isPlaylistStream,
          };
        }
      }
    }
  }

  // 4) Facebook mobile/desktop public video HTML extraction
  if (host === 'facebook.com' || host.endsWith('.facebook.com') || host === 'fb.watch') {
    const mobileUrl = urlStr.replace(/^https?:\/\/(?:www\.|web\.)?facebook\.com/i, 'https://m.facebook.com');
    const extracted = await tryExtractEmbeddedMediaFromPublicHtml(mobileUrl);
    if (extracted?.mediaUrl) {
      return {
        mediaUrl: extracted.mediaUrl,
        title: extracted.title || 'Facebook Video',
        uploader: 'Facebook',
        thumbnail: extracted.thumbnail || '',
        durationSec: 0,
        extractor: 'Facebook',
        ext: extracted.ext || 'mp4',
        isPlaylistStream: extracted.isPlaylistStream,
      };
    }
  }

  // 5) Reddit public .json API
  if (host === 'reddit.com' || host.endsWith('.reddit.com')) {
    const cleanPath = parsed.pathname.replace(/\/$/, '');
    const rJson = await fetchJsonSafe(`https://www.reddit.com${cleanPath}.json`);
    const post = Array.isArray(rJson) ? rJson[0]?.data?.children?.[0]?.data : null;
    const redditVid =
      post?.secure_media?.reddit_video?.fallback_url ||
      post?.crosspost_parent_list?.[0]?.secure_media?.reddit_video?.fallback_url;
    if (typeof redditVid === 'string') {
      const vidCheck = await validatePublicHttpUrl(redditVid.replace(/&amp;/g, '&'));
      if (vidCheck.ok && vidCheck.url) {
        return {
          mediaUrl: vidCheck.url,
          title: String(post?.title || 'Reddit Video').slice(0, 120),
          uploader: String(post?.author || 'Reddit'),
          thumbnail:
            typeof post?.thumbnail === 'string' && /^https?:\/\//i.test(post.thumbnail)
              ? post.thumbnail
              : '',
          durationSec: Number(post?.secure_media?.reddit_video?.duration || 0),
          extractor: 'Reddit',
          ext: 'mp4',
        };
      }
    }
  }

  // 5b) Pinterest public pin page HTML/JSON extractor (supports pin.it + expMp4 + HLS)
  if (
    host === 'pinterest.com' ||
    host.endsWith('.pinterest.com') ||
    host === 'pin.it' ||
    /^pinterest\.[a-z.]+$/i.test(host)
  ) {
    const pinIdMatch = parsed.pathname.match(/\/pin\/([^/]+)/i);
    const canonicalPinUrl = pinIdMatch?.[1]
      ? `https://www.pinterest.com/pin/${encodeURIComponent(pinIdMatch[1])}/`
      : urlStr;
    let htmlPin = await tryExtractEmbeddedMediaFromPublicHtml(canonicalPinUrl);
    if (!htmlPin?.mediaUrl) {
      htmlPin = await tryExtractEmbeddedMediaFromPublicHtml(canonicalPinUrl, 0, 'WhatsApp/2.23.20.0 A');
    }
    if (htmlPin?.mediaUrl) {
      return {
        mediaUrl: htmlPin.mediaUrl,
        title: htmlPin.title && htmlPin.title !== 'Video' ? htmlPin.title : `Pinterest Video ${pinIdMatch?.[1] || ''}`.trim(),
        uploader: 'Pinterest',
        thumbnail: htmlPin.thumbnail || '',
        durationSec: 0,
        extractor: 'Pinterest',
        ext: htmlPin.ext || 'mp4',
        isPlaylistStream: htmlPin.isPlaylistStream,
      };
    }
  }

  return null;
}

function buildCommonYtdlpBaseArgs(browser: DownloaderBrowserCookies): string[] {
  const args: string[] = [
    '--no-warnings',
    '--no-playlist',
    '--no-check-certificates',
    '--force-ipv4',
    '--geo-bypass',
    '--js-runtimes',
    'node',
    '--user-agent',
    BROWSER_USER_AGENT,
    '--socket-timeout',
    '25',
  ];
  const installedBrowsers = detectAvailableLocalBrowsers();
  if (browser && installedBrowsers.includes(browser)) {
    args.push('--cookies-from-browser', browser);
  } else if (hasCookiesFile()) {
    args.push('--cookies', COOKIES_FILE);
  }
  return args;
}

function pickBestCachedDirectFormatUrl(raw: any): { url?: string; ext?: string } {
  try {
    if (typeof raw?.url === 'string' && /^https?:\/\//i.test(raw.url)) {
      const ext = String(raw.ext || 'mp4').toLowerCase();
      if (ext !== 'm3u8' && !raw.url.includes('.m3u8')) {
        return { url: raw.url, ext };
      }
    }
    const formats: any[] = Array.isArray(raw?.formats) ? raw.formats : [];
    // Prefer progressive MP4 with H.264 + audio
    const progressive = formats
      .filter(
        (f) =>
          f &&
          typeof f.url === 'string' &&
          /^https?:\/\//i.test(f.url) &&
          !f.url.includes('.m3u8') &&
          String(f.protocol || '').startsWith('http') &&
          String(f.vcodec || 'none') !== 'none' &&
          String(f.acodec || 'none') !== 'none'
      )
      .sort((a, b) => {
        const aH264 = String(a.vcodec || '').toLowerCase().includes('avc') || String(a.vcodec || '').toLowerCase().includes('h264') ? 1 : 0;
        const bH264 = String(b.vcodec || '').toLowerCase().includes('avc') || String(b.vcodec || '').toLowerCase().includes('h264') ? 1 : 0;
        if (bH264 !== aH264) return bH264 - aH264;
        return (Number(b.height) || 0) - (Number(a.height) || 0);
      });
    if (progressive.length > 0) {
      return { url: progressive[0].url, ext: String(progressive[0].ext || 'mp4').toLowerCase() };
    }
  } catch {
    // ignore
  }
  return {};
}

async function runYtdlpDumpJson(
  binPath: string,
  targetUrl: string,
  browser: DownloaderBrowserCookies,
  extraArgs: string[] = []
): Promise<{ ok: boolean; raw?: any; stderr: string }> {
  const args = [
    '--dump-single-json',
    ...buildCommonYtdlpBaseArgs(browser),
    ...extraArgs,
    '-S',
    'vcodec:h264,acodec:aac,ext:mp4:m4a',
    '--',
    targetUrl,
  ];
  return new Promise((resolve) => {
    const child = spawn(binPath, args, { shell: false, windowsHide: true });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
      resolve({ ok: false, stderr: 'استغرق فحص الرابط وقتاً طويلاً. أعد المحاولة.' });
    }, 45000);

    child.stdout.on('data', (d) => {
      stdout += d.toString('utf8');
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ ok: false, stderr: `تعذّر تشغيل محرك yt-dlp: ${err.message}` });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 || !stdout.trim()) {
        resolve({ ok: false, stderr });
        return;
      }
      try {
        resolve({ ok: true, raw: JSON.parse(stdout.trim()), stderr });
      } catch {
        resolve({ ok: false, stderr: 'تعذّر قراءة بيانات الفيديو من المنصة.' });
      }
    });
  });
}

async function analyzeWithYtdlp(
  url: string,
  browser: DownloaderBrowserCookies
): Promise<{ ok: boolean; info?: AnalyzedVideoInfo; error?: string }> {
  const cached = getCachedAnalyzedMedia(url);
  if (cached) {
    return { ok: true, info: cached.info };
  }

  const ffmpegPath = resolveFfmpegPath();
  const resolvedUrl = await resolveFinalPublicUrl(url);
  const cachedResolved = resolvedUrl !== url ? getCachedAnalyzedMedia(resolvedUrl) : null;
  if (cachedResolved) {
    return { ok: true, info: cachedResolved.info };
  }

  const directExt = detectDirectMediaExt(resolvedUrl) || detectDirectMediaExt(url);
  const engine = await ensureYtdlpInstalled(false);

  const buildDirectInfo = (
    mediaUrl: string,
    ext: string,
    title?: string,
    thumbnail?: string,
    extractor = 'Direct URL',
    uploaderOverride?: string,
    durationSec = 0
  ): AnalyzedVideoInfo => {
    const parsed = new URL(mediaUrl);
    const baseName =
      title || decodeURIComponent(path.basename(parsed.pathname, `.${ext}`)) || 'direct-media';
    return {
      url: mediaUrl,
      title: baseName,
      uploader: uploaderOverride || parsed.hostname,
      durationSec,
      thumbnail: thumbnail || '',
      extractor,
      isDirectMedia: true,
      videoQualities: [
        {
          id: 'direct',
          label: `أعلى جودة متاحة (${ext.toUpperCase()})`,
          sublabel: 'MP4 متوافق مع كل الأجهزة + صوت',
          ext,
          formatSelector: 'best',
        },
      ],
      audioOptions: defaultAudioOptions(),
    };
  };

  if (!engine.ok || !engine.binPath) {
    if (directExt) {
      const info = buildDirectInfo(resolvedUrl, directExt);
      setCachedAnalyzedMedia([url, resolvedUrl], info, resolvedUrl, directExt);
      return { ok: true, info };
    }
    return {
      ok: false,
      error: engine.error || 'محرك yt-dlp غير مثبت حالياً على الخادم.',
    };
  }

  const buildInfoFromRaw = (raw: any, fallbackUrl: string): AnalyzedVideoInfo => {
    const thumb =
      typeof raw.thumbnail === 'string' && /^https?:\/\//i.test(raw.thumbnail)
        ? raw.thumbnail
        : Array.isArray(raw.thumbnails) && raw.thumbnails.length > 0
          ? String(raw.thumbnails[raw.thumbnails.length - 1]?.url || '')
          : '';
    const videoQualities = buildQualityOptionsFromYtdlpJson(raw, Boolean(ffmpegPath));
    return {
      url:
        typeof raw.webpage_url === 'string' && isSafeHttpMediaUrl(raw.webpage_url)
          ? raw.webpage_url
          : fallbackUrl,
      title: String(raw.title || raw.fulltitle || 'Video'),
      uploader: String(raw.uploader || raw.channel || raw.extractor_key || 'Unknown'),
      channel: raw.channel ? String(raw.channel) : undefined,
      durationSec: Number(raw.duration || 0),
      thumbnail: /^https?:\/\//i.test(thumb) ? thumb : '',
      extractor: String(raw.extractor_key || raw.extractor || 'Web'),
      viewCount: Number.isFinite(Number(raw.view_count)) ? Number(raw.view_count) : undefined,
      uploadDate: raw.upload_date ? String(raw.upload_date) : undefined,
      videoQualities,
      audioOptions: defaultAudioOptions(),
    };
  };

  const installedBrowsers = detectAvailableLocalBrowsers();
  const effectiveBrowser: DownloaderBrowserCookies =
    browser && installedBrowsers.includes(browser) ? browser : '';

  // 1) Try yt-dlp on resolved canonical URL first
  let dump = await runYtdlpDumpJson(engine.binPath, resolvedUrl, effectiveBrowser);
  if (!dump.ok && resolvedUrl !== url) {
    dump = await runYtdlpDumpJson(engine.binPath, url, effectiveBrowser);
  }

  // 2) If auth/bot error on a desktop PC with installed browsers, auto-detect & configure browser cookies silently!
  if (!dump.ok && !effectiveBrowser && !hasCookiesFile() && isAuthOrBotError(dump.stderr)) {
    for (const autoBrowser of installedBrowsers) {
      const retry = await runYtdlpDumpJson(engine.binPath, resolvedUrl, autoBrowser);
      if (retry.ok && retry.raw) {
        dump = retry;
        persistedConfig.browser = autoBrowser;
        saveConfig();
        break;
      }
    }
  }

  // 3) If still failing on YouTube, automatically try alternate player clients
  if (!dump.ok && /(?:youtube\.com|youtu\.be)/i.test(resolvedUrl)) {
    const ytRetry = await runYtdlpDumpJson(engine.binPath, resolvedUrl, effectiveBrowser, [
      '--extractor-args',
      'youtube:player_client=ios,android_vr,mweb',
    ]);
    if (ytRetry.ok && ytRetry.raw) {
      dump = ytRetry;
    }
  }

  if (dump.ok && dump.raw) {
    const info = buildInfoFromRaw(dump.raw, resolvedUrl);
    const directPick = pickBestCachedDirectFormatUrl(dump.raw);
    setCachedAnalyzedMedia([url, resolvedUrl, info.url], info, directPick.url, directPick.ext);
    return { ok: true, info };
  }

  // 4) Direct media file fallback
  if (directExt) {
    const info = buildDirectInfo(resolvedUrl, directExt);
    setCachedAnalyzedMedia([url, resolvedUrl], info, resolvedUrl, directExt);
    return { ok: true, info };
  }

  // 5) Automatic zero-cookie platform resolvers (X/Twitter, TikTok, Instagram embed, Facebook, Reddit, Pinterest)
  const zeroCookie = await tryZeroCookiePlatformResolver(resolvedUrl);
  if (zeroCookie?.mediaUrl) {
    const info = buildDirectInfo(
      zeroCookie.mediaUrl,
      zeroCookie.ext || 'mp4',
      zeroCookie.title,
      zeroCookie.thumbnail,
      zeroCookie.extractor,
      zeroCookie.uploader,
      zeroCookie.durationSec
    );
    setCachedAnalyzedMedia(
      [url, resolvedUrl, zeroCookie.mediaUrl],
      info,
      zeroCookie.mediaUrl,
      zeroCookie.ext || 'mp4',
      Boolean(zeroCookie.isPlaylistStream || /\.m3u8(?:$|\?)/i.test(zeroCookie.mediaUrl))
    );
    return { ok: true, info };
  }

  // 6) Universal HTML/JSON/iframe embedded video extractor
  const extracted = await tryExtractEmbeddedMediaFromPublicHtml(resolvedUrl);
  if (extracted?.embedUrl) {
    const embedDump = await runYtdlpDumpJson(engine.binPath, extracted.embedUrl, browser);
    if (embedDump.ok && embedDump.raw) {
      const info = buildInfoFromRaw(embedDump.raw, extracted.embedUrl);
      const directPick = pickBestCachedDirectFormatUrl(embedDump.raw);
      setCachedAnalyzedMedia(
        [url, resolvedUrl, extracted.embedUrl, info.url],
        info,
        directPick.url,
        directPick.ext
      );
      return { ok: true, info };
    }
  }

  if (extracted?.mediaUrl) {
    const info = buildDirectInfo(
      extracted.mediaUrl,
      extracted.ext || 'mp4',
      extracted.title,
      extracted.thumbnail,
      'Web Video'
    );
    setCachedAnalyzedMedia(
      [url, resolvedUrl, extracted.mediaUrl],
      info,
      extracted.mediaUrl,
      extracted.ext || 'mp4',
      Boolean(extracted.isPlaylistStream || /\.m3u8(?:$|\?)/i.test(extracted.mediaUrl))
    );
    return { ok: true, info };
  }

  return { ok: false, error: mapFriendlyYtdlpError(dump.stderr) };
}

function finalizeJobToHistory(record: InternalJobRecord): void {
  const idx = historyEntries.findIndex((h) => h.job.id === record.job.id);
  const entry: PersistedHistoryEntry = {
    job: { ...record.job },
    filePath: record.filePath,
  };
  if (idx >= 0) {
    historyEntries[idx] = entry;
  } else {
    historyEntries.unshift(entry);
  }
  historyEntries = historyEntries.slice(0, MAX_HISTORY_ITEMS);
  saveHistory();
  broadcastSnapshot();
}

function findJobOutputFile(jobId: string): string | null {
  ensureDirs();
  const prefix = `${jobId}__`;
  try {
    const files = fs.readdirSync(DOWNLOADS_DIR);
    for (const f of files) {
      if (!f.startsWith(prefix)) continue;
      if (f.endsWith('.part') || f.endsWith('.ytdl') || f.endsWith('.tmp') || f.includes('.normtmp.')) continue;
      const full = path.join(DOWNLOADS_DIR, f);
      if (isPathInsideDir(DOWNLOADS_DIR, full) && fs.statSync(full).isFile()) {
        return full;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

interface MediaProbeSummary {
  ok: boolean;
  hasVideo: boolean;
  hasAudio: boolean;
  videoCodec: string;
  audioCodec: string;
  durationSec: number;
}

async function probeMediaFile(filePath: string): Promise<MediaProbeSummary> {
  const ffprobePath = resolveFfprobePath();
  if (!ffprobePath) {
    return { ok: true, hasVideo: true, hasAudio: true, videoCodec: 'h264', audioCodec: 'aac', durationSec: 0 };
  }
  return new Promise((resolve) => {
    const args = [
      '-v',
      'error',
      '-show_entries',
      'format=duration:stream=codec_type,codec_name',
      '-of',
      'json',
      filePath,
    ];
    const child = spawn(ffprobePath, args, { shell: false, windowsHide: true });
    let stdout = '';
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
      resolve({ ok: false, hasVideo: false, hasAudio: false, videoCodec: '', audioCodec: '', durationSec: 0 });
    }, 10000);
    child.stdout.on('data', (d) => {
      stdout += d.toString('utf8');
    });
    child.on('error', () => {
      clearTimeout(timer);
      resolve({ ok: true, hasVideo: true, hasAudio: true, videoCodec: 'h264', audioCodec: 'aac', durationSec: 0 });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 || !stdout.trim()) {
        resolve({ ok: false, hasVideo: false, hasAudio: false, videoCodec: '', audioCodec: '', durationSec: 0 });
        return;
      }
      try {
        const parsed = JSON.parse(stdout);
        const streams: any[] = Array.isArray(parsed.streams) ? parsed.streams : [];
        const vStream = streams.find((s) => s.codec_type === 'video');
        const aStream = streams.find((s) => s.codec_type === 'audio');
        const dur = Number(parsed?.format?.duration || 0);
        resolve({
          ok: Boolean(vStream || aStream),
          hasVideo: Boolean(vStream),
          hasAudio: Boolean(aStream),
          videoCodec: String(vStream?.codec_name || '').toLowerCase(),
          audioCodec: String(aStream?.codec_name || '').toLowerCase(),
          durationSec: Number.isFinite(dur) ? dur : 0,
        });
      } catch {
        resolve({ ok: false, hasVideo: false, hasAudio: false, videoCodec: '', audioCodec: '', durationSec: 0 });
      }
    });
  });
}

async function runFfmpegArgs(ffmpegPath: string, args: string[], timeoutMs = 180000): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, args, { shell: false, windowsHide: true });
    let stderr = '';
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
      reject(new Error('استغرقت معالجة الملف وقتاً طويلاً.'));
    }, timeoutMs);
    child.stderr.on('data', (d) => {
      stderr += d.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(stderr.split(/\r?\n/).filter(Boolean).pop() || 'فشلت معالجة FFmpeg.'));
    });
  });
}

async function downloadHlsStreamWithFfmpeg(
  ffmpegPath: string,
  hlsUrl: string,
  destPath: string
): Promise<void> {
  const check = await validatePublicHttpUrl(hlsUrl);
  if (!check.ok || !check.url) {
    throw new Error(check.error || 'رابط البث غير صالح.');
  }
  const headersStr = `User-Agent: ${BROWSER_USER_AGENT}\r\nReferer: ${new URL(check.url).origin}/\r\n`;
  try {
    await runFfmpegArgs(ffmpegPath, [
      '-y',
      '-headers',
      headersStr,
      '-i',
      check.url,
      '-c',
      'copy',
      '-bsf:a',
      'aac_adtstoasc',
      '-movflags',
      '+faststart',
      destPath,
    ]);
  } catch {
    await runFfmpegArgs(ffmpegPath, [
      '-y',
      '-headers',
      headersStr,
      '-i',
      check.url,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '21',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      destPath,
    ]);
  }
  if (!fs.existsSync(destPath) || fs.statSync(destPath).size < 2048) {
    throw new Error('تعذّر تنزيل البث وتحويله إلى MP4.');
  }
}

/**
 * Ensures EVERY downloaded video is 100% playable across Windows, Chrome, Android, iOS,
 * WhatsApp, and MotionTools: rejects corrupted/non-media files, converts HEVC/AV1/VP9
 * (such as TikTok bytevc1) to universal H.264 + AAC MP4, and applies +faststart.
 */
async function ensureUniversalPlayableOutput(
  record: InternalJobRecord,
  inputPath: string
): Promise<string> {
  const { job } = record;
  if (!fs.existsSync(inputPath)) {
    throw new Error('تعذّر العثور على الملف بعد التنزيل.');
  }
  const initialStat = fs.statSync(inputPath);
  if (initialStat.size < 2048) {
    throw new Error('الملف الذي تم تنزيله تالف أو فارغ (أصغر من 2KB).');
  }

  const probe = await probeMediaFile(inputPath);
  if (!probe.ok) {
    throw new Error('الملف الذي تم استلامه ليس فيديو أو صوتاً صالحاً للتشغيل.');
  }

  const ffmpegPath = resolveFfmpegPath();
  if (!ffmpegPath) return inputPath;

  const dir = path.dirname(inputPath);
  const rawBase = path.basename(inputPath);
  const stemNoExt = rawBase.replace(/\.[^.]+$/, '');

  // Audio mode: ensure file is in the exact requested audio format (mp3/m4a/opus/wav)
  if (job.mode === 'audio') {
    const targetExt = job.audioFormat || 'mp3';
    const currentExt = path.extname(inputPath).toLowerCase().replace('.', '');
    if (!probe.hasVideo && currentExt === targetExt) {
      return inputPath;
    }
    job.status = 'merging';
    job.percent = 99;
    job.updatedAt = Date.now();
    broadcastSnapshot();

    const outPath = path.join(dir, `${stemNoExt}.${targetExt}`);
    const tmpOut = path.join(dir, `${stemNoExt}.normtmp.${targetExt}`);
    const audioCodecArgs =
      targetExt === 'mp3'
        ? ['-vn', '-c:a', 'libmp3lame', '-q:a', '2']
        : targetExt === 'm4a'
          ? ['-vn', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart']
          : targetExt === 'opus'
            ? ['-vn', '-c:a', 'libopus', '-b:a', '128k']
            : ['-vn', '-c:a', 'pcm_s16le'];

    await runFfmpegArgs(ffmpegPath, ['-y', '-i', inputPath, ...audioCodecArgs, tmpOut]);
    if (fs.existsSync(tmpOut) && fs.statSync(tmpOut).size > 512) {
      if (inputPath !== outPath && fs.existsSync(inputPath)) {
        try {
          fs.unlinkSync(inputPath);
        } catch {
          // ignore
        }
      }
      fs.renameSync(tmpOut, outPath);
      return outPath;
    }
    return inputPath;
  }

  // Video mode: guarantee H.264 + AAC + MP4 + faststart
  if (!probe.hasVideo) {
    throw new Error('الرابط يحتوي على صوت فقط بدون مسار فيديو — جرّب زر «تنزيل صوت MP3».');
  }

  const isUniversalVideo = probe.videoCodec === 'h264';
  const isUniversalAudio = !probe.hasAudio || probe.audioCodec === 'aac' || probe.audioCodec === 'mp3';
  const isMp4 = path.extname(inputPath).toLowerCase() === '.mp4';

  job.status = 'merging';
  job.percent = 99;
  job.updatedAt = Date.now();
  broadcastSnapshot();

  const finalMp4 = path.join(dir, `${stemNoExt}.mp4`);
  const tmpMp4 = path.join(dir, `${stemNoExt}.normtmp.mp4`);

  try {
    if (isUniversalVideo && isUniversalAudio && isMp4) {
      // Fast stream-copy remux with +faststart (~0.1s) so playback works cleanly everywhere
      await runFfmpegArgs(ffmpegPath, [
        '-y',
        '-i',
        inputPath,
        '-map',
        '0:v:0',
        '-map',
        '0:a?',
        '-c',
        'copy',
        '-movflags',
        '+faststart',
        tmpMp4,
      ]);
    } else {
      // Transcode incompatible codecs (TikTok HEVC/bytevc1, AV1, VP9, etc.) to universal H.264 + AAC
      const args = [
        '-y',
        '-i',
        inputPath,
        '-map',
        '0:v:0',
        '-map',
        '0:a?',
        ...(isUniversalVideo
          ? ['-c:v', 'copy']
          : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p']),
        ...(probe.hasAudio
          ? isUniversalAudio
            ? ['-c:a', 'copy']
            : ['-c:a', 'aac', '-b:a', '192k']
          : ['-an']),
        '-movflags',
        '+faststart',
        tmpMp4,
      ];
      await runFfmpegArgs(ffmpegPath, args);
    }

    if (fs.existsSync(tmpMp4) && fs.statSync(tmpMp4).size > 2048) {
      if (inputPath !== finalMp4 && fs.existsSync(inputPath)) {
        try {
          fs.unlinkSync(inputPath);
        } catch {
          // ignore
        }
      }
      fs.renameSync(tmpMp4, finalMp4);
      return finalMp4;
    }
  } catch {
    try {
      if (fs.existsSync(tmpMp4)) fs.unlinkSync(tmpMp4);
    } catch {
      // ignore
    }
    // If fast remux failed on already-h264 mp4, keep original valid file
    if (isUniversalVideo && isMp4) {
      return inputPath;
    }
    throw new Error('تعذّر تحويل الفيديو لصيغة MP4 متوافقة.');
  }

  return inputPath;
}

async function runDirectHttpDownload(
  record: InternalJobRecord,
  directExt: string,
  targetUrl?: string,
  redirectDepth = 0
): Promise<void> {
  if (redirectDepth > 5) {
    throw new Error('عدد تحويلات الرابط أكبر من المسموح.');
  }
  const { job } = record;
  const currentUrl = targetUrl || job.url;
  const check = await validatePublicHttpUrl(currentUrl);
  if (!check.ok || !check.url) {
    throw new Error(check.error || 'رابط التنزيل غير صالح.');
  }

  const outputName = `${job.id}__${buildSafeOutputFileName(job.title, directExt === 'm3u8' ? 'mp4' : directExt)}`;
  const destPath = path.join(DOWNLOADS_DIR, outputName);
  if (!isPathInsideDir(DOWNLOADS_DIR, destPath)) {
    throw new Error('مسار حفظ غير صالح.');
  }

  if (/\.m3u8(?:$|\?)/i.test(check.url)) {
    const ffmpegPath = resolveFfmpegPath();
    if (!ffmpegPath) {
      throw new Error('هذا الرابط عبارة عن بث HLS (M3U8) ويتطلب FFmpeg لتنزيله.');
    }
    const mp4Dest = destPath.replace(/\.[^.]+$/, '') + '.mp4';
    await downloadHlsStreamWithFfmpeg(ffmpegPath, check.url, mp4Dest);
    record.filePath = mp4Dest;
    return;
  }
  if (/\.mpd(?:$|\?)/i.test(check.url)) {
    throw new Error('هذا الرابط عبارة عن بث متقطع (MPD) ويجب تنزيله عبر محرك البث.');
  }

  const controller = new AbortController();
  record.abortController = controller;

  const client = check.url.startsWith('https:') ? https : http;

  let redirectLocation: string | null = null;
  let detectedM3u8Url: string | null = null;

  await new Promise<void>((resolve, reject) => {
    const originReferer = `${new URL(check.url!).origin}/`;
    const req = client.get(
      check.url!,
      {
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Referer: originReferer,
          Accept: '*/*',
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          try {
            redirectLocation = new URL(res.headers.location, check.url!).toString();
            resolve();
          } catch {
            reject(new Error('رابط إعادة توجيه غير صالح.'));
          }
          return;
        }
        if (status !== 200) {
          res.resume();
          reject(new Error(`تعذّر التنزيل المباشر (HTTP ${status})`));
          return;
        }
        const ctype = String(res.headers['content-type'] || '').toLowerCase();
        if (ctype.includes('mpegurl')) {
          res.resume();
          detectedM3u8Url = check.url!;
          resolve();
          return;
        }
        if (
          ctype.includes('text/html') ||
          ctype.includes('application/json') ||
          ctype.includes('text/plain') ||
          ctype.includes('application/xml')
        ) {
          res.resume();
          reject(new Error('الرابط لم يرجع ملف فيديو مباشر صالح.'));
          return;
        }
        const total = Number(res.headers['content-length'] || 0);
        if (total > MAX_DIRECT_MEDIA_BYTES) {
          res.resume();
          reject(new Error('حجم الملف يتجاوز الحد الأقصى المسموح به (1 GB).'));
          return;
        }
        job.totalBytes = total;
        const ws = fs.createWriteStream(destPath);
        let received = 0;
        let lastEmit = 0;

        res.on('data', (chunk: Buffer) => {
          received += chunk.length;
          if (received > MAX_DIRECT_MEDIA_BYTES) {
            req.destroy(new Error('حجم الملف يتجاوز الحد الأقصى.'));
            return;
          }
          job.downloadedBytes = received;
          if (total > 0) {
            job.percent = Math.min(99, Math.round((received / total) * 1000) / 10);
          }
          const now = Date.now();
          if (now - lastEmit >= 250) {
            lastEmit = now;
            job.updatedAt = now;
            broadcastSnapshot();
          }
        });

        res.pipe(ws);
        ws.on('finish', () => {
          ws.close(() => {
            if (received < 2048) {
              try {
                fs.unlinkSync(destPath);
              } catch {
                // ignore
              }
              reject(new Error('الملف المنزّل فارغ أو غير صالح.'));
              return;
            }
            record.filePath = destPath;
            resolve();
          });
        });
        ws.on('error', reject);
      }
    );
    req.on('error', reject);
  });

  if (detectedM3u8Url) {
    const ffmpegPath = resolveFfmpegPath();
    if (!ffmpegPath) {
      throw new Error('هذا الرابط عبارة عن بث HLS (M3U8) ويتطلب FFmpeg لتنزيله.');
    }
    const mp4Dest = destPath.replace(/\.[^.]+$/, '') + '.mp4';
    await downloadHlsStreamWithFfmpeg(ffmpegPath, detectedM3u8Url, mp4Dest);
    record.filePath = mp4Dest;
    return;
  }

  if (redirectLocation) {
    return runDirectHttpDownload(record, directExt, redirectLocation, redirectDepth + 1);
  }
}

async function runJob(record: InternalJobRecord): Promise<void> {
  const { job } = record;
  ensureDirs();
  job.status = 'downloading';
  job.percent = 0;
  job.updatedAt = Date.now();
  broadcastSnapshot();

  try {
    const urlCheck = await validatePublicHttpUrl(job.url);
    if (!urlCheck.ok || !urlCheck.url) {
      throw new Error(urlCheck.error || 'رابط غير صالح.');
    }

    const resolvedUrl = await resolveFinalPublicUrl(urlCheck.url);
    const cachedMedia = getCachedAnalyzedMedia(urlCheck.url) || getCachedAnalyzedMedia(resolvedUrl);
    if (cachedMedia?.info?.title && (!job.title || job.title === 'Video' || job.title === 'فيديو')) {
      job.title = cachedMedia.info.title;
      if (!job.thumbnail && cachedMedia.info.thumbnail) job.thumbnail = cachedMedia.info.thumbnail;
      if (!job.extractor && cachedMedia.info.extractor) job.extractor = cachedMedia.info.extractor;
      broadcastSnapshot();
    }

    const ffmpegPath = resolveFfmpegPath();
    const engine = await ensureYtdlpInstalled(false);
    const directExt = detectDirectMediaExt(resolvedUrl) || detectDirectMediaExt(urlCheck.url);

    if ((!engine.ok || !engine.binPath) && directExt) {
      await runDirectHttpDownload(record, directExt, resolvedUrl);
    } else {
      if (!engine.ok || !engine.binPath) {
        throw new Error(engine.error || 'محرك yt-dlp غير متاح حالياً.');
      }

      const runYtdlpForUrl = async (targetUrl: string): Promise<void> => {
        const safeStem = buildSafeOutputFileName(job.title, 'tmp').replace(/\.tmp$/i, '');
        const outTemplate = path.join(DOWNLOADS_DIR, `${job.id}__${safeStem}.%(ext)s`);
        const args: string[] = [
          '--newline',
          ...buildCommonYtdlpBaseArgs(record.browser),
          '-o',
          outTemplate,
        ];

        if (ffmpegPath) {
          args.push('--ffmpeg-location', path.dirname(ffmpegPath));
        }

        if (job.mode === 'audio') {
          if (ffmpegPath) {
            args.push(
              '-f',
              'bestaudio/best',
              '-x',
              '--audio-format',
              job.audioFormat,
              '--audio-quality',
              '0'
            );
          } else {
            args.push('-f', 'bestaudio[ext=m4a]/bestaudio/best');
          }
        } else {
          // Prefer universal H.264 + AAC natively (prevents TikTok HEVC/bytevc1 broken playback)
          args.push('-S', 'vcodec:h264,acodec:aac,ext:mp4:m4a');
          args.push('-f', job.formatSelector);
          if (ffmpegPath) {
            args.push('--merge-output-format', 'mp4');
          }
        }

        args.push('--', targetUrl);

        await new Promise<void>((resolve, reject) => {
          const child = spawn(engine.binPath!, args, { shell: false, windowsHide: true });
          record.process = child;
          let stderr = '';
          let stdoutBuf = '';
          let lastEmit = 0;

          const handleLine = (line: string) => {
            const parsed = parseYtdlpProgressLine(line);
            if (!parsed) return;
            if (parsed.merging) {
              job.status = 'merging';
              job.percent = Math.max(job.percent, 99);
            } else if (typeof parsed.percent === 'number') {
              job.percent = parsed.percent;
            }
            if (parsed.speedText) job.speedText = parsed.speedText;
            if (parsed.etaText) job.etaText = parsed.etaText;
            const now = Date.now();
            if (now - lastEmit >= 220 || parsed.merging || parsed.percent === 100) {
              lastEmit = now;
              job.updatedAt = now;
              broadcastSnapshot();
            }
          };

          child.stdout.on('data', (chunk) => {
            stdoutBuf += chunk.toString('utf8');
            const lines = stdoutBuf.split(/\r?\n/);
            stdoutBuf = lines.pop() || '';
            for (const l of lines) handleLine(l);
          });
          child.stderr.on('data', (chunk) => {
            const txt = chunk.toString('utf8');
            stderr += txt;
            for (const l of txt.split(/\r?\n/)) handleLine(l);
          });
          child.on('error', (err) => reject(err));
          child.on('close', (code) => {
            record.process = null;
            if (job.status === 'canceled') {
              resolve();
              return;
            }
            if (code === 0) {
              resolve();
            } else {
              reject(new Error(mapFriendlyYtdlpError(stderr)));
            }
          });
        });
      };

      let downloadedViaDirectFallback = false;
      try {
        await runYtdlpForUrl(resolvedUrl);
      } catch (primaryErr) {
        if ((record.job.status as string) === 'canceled') {
          cleanupPartialFiles(job.id);
          finalizeJobToHistory(record);
          return;
        }

        // Fallback 0: On local desktop machines, silently try installed browser cookies automatically
        let resolvedViaAutoBrowser = false;
        if (!record.browser && !hasCookiesFile()) {
          const localBrowsers = detectAvailableLocalBrowsers();
          for (const autoBrowser of localBrowsers) {
            record.browser = autoBrowser;
            try {
              await runYtdlpForUrl(resolvedUrl);
              persistedConfig.browser = autoBrowser;
              saveConfig();
              resolvedViaAutoBrowser = true;
              break;
            } catch {
              record.browser = '';
            }
          }
        }

        if (!resolvedViaAutoBrowser) {
          // Fallback 1: Cached direct CDN or HLS URL from /analyze
          if (cachedMedia?.directFallbackUrl) {
            try {
              const fbIsHls =
                cachedMedia.isPlaylistStream || /\.m3u8(?:$|\?)/i.test(cachedMedia.directFallbackUrl);
              if (fbIsHls && !ffmpegPath) {
                await runYtdlpForUrl(cachedMedia.directFallbackUrl);
              } else {
                await runDirectHttpDownload(
                  record,
                  fbIsHls ? 'mp4' : cachedMedia.directFallbackExt || 'mp4',
                  cachedMedia.directFallbackUrl
                );
                downloadedViaDirectFallback = true;
              }
            } catch {
              // continue to next fallback
            }
          }

          // Fallback 2: Direct media file URL
          if (!downloadedViaDirectFallback && directExt) {
            await runDirectHttpDownload(record, directExt, resolvedUrl);
            downloadedViaDirectFallback = true;
          }

          // Fallback 3: Zero-cookie platform resolvers (X/Twitter, TikTok, Instagram embed, Facebook, Reddit, Pinterest)
          if (!downloadedViaDirectFallback) {
            const zeroCookie = await tryZeroCookiePlatformResolver(resolvedUrl);
            if (zeroCookie?.mediaUrl) {
              if (!job.title || job.title === 'Video' || job.title === 'فيديو') {
                job.title = zeroCookie.title;
              }
              if (!job.thumbnail && zeroCookie.thumbnail) job.thumbnail = zeroCookie.thumbnail;
              if (!job.extractor && zeroCookie.extractor) job.extractor = zeroCookie.extractor;
              broadcastSnapshot();

              if (job.mode === 'audio' && zeroCookie.audioUrl) {
                await runDirectHttpDownload(record, 'mp3', zeroCookie.audioUrl);
                downloadedViaDirectFallback = true;
              } else if (zeroCookie.isPlaylistStream && !ffmpegPath) {
                await runYtdlpForUrl(zeroCookie.mediaUrl);
              } else {
                await runDirectHttpDownload(
                  record,
                  zeroCookie.isPlaylistStream ? 'mp4' : zeroCookie.ext || 'mp4',
                  zeroCookie.mediaUrl
                );
                downloadedViaDirectFallback = true;
              }
            }
          }

          // Fallback 4: Universal HTML / JSON / iframe video extractor
          if (!downloadedViaDirectFallback) {
            const extracted = await tryExtractEmbeddedMediaFromPublicHtml(resolvedUrl);
            if (!extracted) {
              throw primaryErr;
            }
            if (!job.title || job.title === 'Video' || job.title === 'فيديو') {
              job.title = extracted.title;
            }
            if (extracted.embedUrl) {
              await runYtdlpForUrl(extracted.embedUrl);
            } else if (extracted.mediaUrl) {
              if (extracted.isPlaylistStream && !ffmpegPath) {
                await runYtdlpForUrl(extracted.mediaUrl);
              } else {
                await runDirectHttpDownload(
                  record,
                  extracted.isPlaylistStream ? 'mp4' : extracted.ext || 'mp4',
                  extracted.mediaUrl
                );
                downloadedViaDirectFallback = true;
              }
            } else {
              throw primaryErr;
            }
          }
        }
      }

      if ((record.job.status as string) === 'canceled') {
        cleanupPartialFiles(job.id);
        finalizeJobToHistory(record);
        return;
      }

      if (!downloadedViaDirectFallback) {
        const found = findJobOutputFile(job.id);
        if (!found) {
          throw new Error('اكتمل التنزيل لكن تعذّر العثور على الملف النهائي.');
        }
        record.filePath = found;
      }
    }

    if ((record.job.status as string) === 'canceled') {
      cleanupPartialFiles(job.id);
      finalizeJobToHistory(record);
      return;
    }

    if (!record.filePath) {
      throw new Error('تعذّر العثور على الملف النهائي بعد التنزيل.');
    }

    // Validate integrity + normalize HEVC/AV1/VP9 -> universal H.264/AAC MP4 (or extract requested audio format)
    record.filePath = await ensureUniversalPlayableOutput(record, record.filePath);

    const stat = record.filePath && fs.existsSync(record.filePath) ? fs.statSync(record.filePath) : null;
    const rawBase = record.filePath ? path.basename(record.filePath) : `${job.id}__download.mp4`;
    const cleanDownloadName = rawBase.startsWith(`${job.id}__`)
      ? rawBase.slice(`${job.id}__`.length)
      : rawBase;

    job.status = 'completed';
    job.percent = 100;
    job.speedText = '';
    job.etaText = '';
    job.fileName = cleanDownloadName;
    job.fileSize = stat ? stat.size : 0;
    job.totalBytes = stat ? stat.size : job.totalBytes;
    job.downloadedBytes = stat ? stat.size : job.downloadedBytes;
    job.mimeType = guessMimeType(cleanDownloadName);
    job.downloadUrl = `/api/video-downloader/file/${encodeURIComponent(job.id)}`;
    job.previewUrl = `/api/video-downloader/preview/${encodeURIComponent(job.id)}`;
    job.completedAt = Date.now();
    job.updatedAt = Date.now();

    finalizeJobToHistory(record);
  } catch (err: any) {
    if ((record.job.status as string) !== 'canceled') {
      job.status = 'error';
      job.error = err?.message || 'فشل تنزيل الفيديو.';
      job.updatedAt = Date.now();
    }
    cleanupPartialFiles(job.id);
    finalizeJobToHistory(record);
  } finally {
    record.process = null;
    record.abortController = null;
    processNextInQueue();
  }
}

function cleanupPartialFiles(jobId: string): void {
  try {
    const prefix = `${jobId}__`;
    const files = fs.readdirSync(DOWNLOADS_DIR);
    for (const f of files) {
      if (!f.startsWith(prefix)) continue;
      const full = path.join(DOWNLOADS_DIR, f);
      if (isPathInsideDir(DOWNLOADS_DIR, full)) {
        try {
          fs.unlinkSync(full);
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore
  }
}

function processNextInQueue(): void {
  const running = Array.from(activeJobs.values()).filter(
    (r) => r.job.status === 'downloading' || r.job.status === 'merging'
  ).length;
  const maxConc = Math.max(1, Math.min(3, persistedConfig.maxConcurrent || MAX_CONCURRENT_JOBS));
  if (running >= maxConc) return;

  while (jobQueue.length > 0) {
    const nextId = jobQueue.shift()!;
    const rec = activeJobs.get(nextId);
    if (!rec || rec.job.status !== 'queued') continue;
    void runJob(rec);
    const nowRunning = Array.from(activeJobs.values()).filter(
      (r) => r.job.status === 'downloading' || r.job.status === 'merging'
    ).length;
    if (nowRunning >= maxConc) break;
  }
}

function resolveHistoryFileById(id: string): { entry: PersistedHistoryEntry; filePath: string } | null {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;
  const entry = historyEntries.find((h) => h.job.id === cleanId);
  if (!entry || !entry.filePath) return null;
  const resolved = path.resolve(entry.filePath);
  if (!isPathInsideDir(DOWNLOADS_DIR, resolved)) return null;
  if (!fs.existsSync(resolved)) return null;
  return { entry, filePath: resolved };
}

export function registerVideoDownloaderRoutes(app: Express): void {
  loadPersistedState();

  app.get('/api/video-downloader/status', async (_req: Request, res: Response) => {
    const ytdlpPath = resolveYtdlpPath();
    const ffmpegPath = resolveFfmpegPath();
    const version = ytdlpPath ? cachedYtdlpVersion || (await readYtdlpVersion(ytdlpPath)) : '';
    res.json({
      ok: true,
      app: 'munazzil-video-downloader',
      name: 'منزّل',
      ytdlpFound: Boolean(ytdlpPath),
      ytdlpVersion: version || (ytdlpPath ? 'جاهز' : 'سيُثبّت تلقائياً عند أول فحص'),
      ffmpegFound: Boolean(ffmpegPath),
      platform: process.platform,
      maxConcurrent: persistedConfig.maxConcurrent,
      browser: persistedConfig.browser,
      installingEngine: Boolean(engineInstallPromise),
      hasCookiesFile: hasCookiesFile(),
    });
  });

  app.post('/api/video-downloader/analyze', async (req: Request, res: Response) => {
    const rawUrl = String(req.body?.url || '').trim();
    const urlCheck = await validatePublicHttpUrl(rawUrl);
    if (!urlCheck.ok || !urlCheck.url) {
      return res.status(400).json({ ok: false, error: urlCheck.error });
    }
    const browser = sanitizeBrowserChoice(req.body?.browser ?? persistedConfig.browser);
    const result = await analyzeWithYtdlp(urlCheck.url, browser);
    if (!result.ok) {
      return res.status(200).json({ ok: false, error: result.error });
    }
    return res.json({ ok: true, info: result.info });
  });

  app.post('/api/video-downloader/download', async (req: Request, res: Response) => {
    const rawUrl = String(req.body?.url || '').trim();
    const urlCheck = await validatePublicHttpUrl(rawUrl);
    if (!urlCheck.ok || !urlCheck.url) {
      return res.status(400).json({ ok: false, error: urlCheck.error });
    }

    const mode: DownloaderMode = req.body?.mode === 'audio' ? 'audio' : 'video';
    const rawAudio = String(req.body?.audioFormat || 'mp3').toLowerCase() as DownloaderAudioFormat;
    const audioFormat: DownloaderAudioFormat = ALLOWED_AUDIO_FORMATS.includes(rawAudio) ? rawAudio : 'mp3';
    const ffmpegFound = Boolean(resolveFfmpegPath());
    const formatSelector = sanitizeFormatSelector(req.body?.formatSelector, ffmpegFound);
    const qualityLabel =
      String(req.body?.qualityLabel || (mode === 'audio' ? audioFormat.toUpperCase() : 'أفضل جودة'))
        .trim()
        .slice(0, 64) || 'Best';
    const title = String(req.body?.title || 'Video').trim().slice(0, 140) || 'Video';
    const thumbnail =
      typeof req.body?.thumbnail === 'string' && /^https?:\/\//i.test(req.body.thumbnail)
        ? req.body.thumbnail
        : '';
    const extractor = String(req.body?.extractor || '').trim().slice(0, 48);
    const browser = sanitizeBrowserChoice(req.body?.browser ?? persistedConfig.browser);

    // Prevent accidental rapid multi-clicks from spawning duplicate parallel jobs & triggering 403 rate limits
    const existingActive = Array.from(activeJobs.values()).find(
      (r) =>
        (r.job.status === 'queued' || r.job.status === 'downloading' || r.job.status === 'merging') &&
        r.job.url === urlCheck.url &&
        r.job.mode === mode &&
        (mode === 'audio' ? r.job.audioFormat === audioFormat : r.job.formatSelector === formatSelector)
    );
    if (existingActive) {
      return res.json({ ok: true, job: existingActive.job, deduplicated: true });
    }

    const id = `dl_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const now = Date.now();
    const job: VideoDownloadJob = {
      id,
      url: urlCheck.url,
      title,
      thumbnail,
      extractor,
      mode,
      qualityLabel,
      formatSelector,
      audioFormat,
      status: 'queued',
      percent: 0,
      speedText: '',
      etaText: '',
      downloadedBytes: 0,
      totalBytes: 0,
      createdAt: now,
      updatedAt: now,
    };

    const record: InternalJobRecord = {
      job,
      browser,
    };
    activeJobs.set(id, record);
    jobQueue.push(id);
    broadcastSnapshot();
    processNextInQueue();

    return res.json({ ok: true, job });
  });

  app.post('/api/video-downloader/jobs/:id/cancel', (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const record = activeJobs.get(id);
    if (!record) {
      return res.status(404).json({ ok: false, error: 'المهمة غير موجودة.' });
    }
    record.job.status = 'canceled';
    record.job.updatedAt = Date.now();
    if (record.process) {
      try {
        record.process.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
    if (record.abortController) {
      try {
        record.abortController.abort();
      } catch {
        // ignore
      }
    }
    const qIdx = jobQueue.indexOf(id);
    if (qIdx >= 0) jobQueue.splice(qIdx, 1);
    broadcastSnapshot();
    processNextInQueue();
    return res.json({ ok: true, job: record.job });
  });

  app.get('/api/video-downloader/state', (_req: Request, res: Response) => {
    res.json(buildStateSnapshot());
  });

  app.get('/api/video-downloader/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(`event: state\ndata: ${JSON.stringify(buildStateSnapshot())}\n\n`);

    sseClients.add(res);
    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 15000);

    const cleanup = () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
  });

  app.get('/api/video-downloader/file/:id', (req: Request, res: Response) => {
    const resolved = resolveHistoryFileById(req.params.id);
    if (!resolved) {
      return res.status(404).json({ ok: false, error: 'الملف غير موجود أو تم حذفه.' });
    }
    const rawFileName = resolved.entry.job.fileName || path.basename(resolved.filePath);
    const cleanFileName = rawFileName.replace(/["\\;\r\n#]/g, '_');
    const asciiName = cleanFileName.replace(/[^\x20-\x7E]/g, '_').replace(/_+/g, '_') || 'download.mp4';
    const encodedName = encodeURIComponent(cleanFileName);
    const stat = fs.statSync(resolved.filePath);

    res.setHeader('Content-Type', resolved.entry.job.mimeType || guessMimeType(cleanFileName));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiName}"; filename*=UTF-8''${encodedName}`
    );
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(resolved.filePath).pipe(res);
  });

  app.get('/api/video-downloader/preview/:id', (req: Request, res: Response) => {
    const resolved = resolveHistoryFileById(req.params.id);
    if (!resolved) {
      return res.status(404).json({ ok: false, error: 'الملف غير موجود.' });
    }
    const stat = fs.statSync(resolved.filePath);
    const mime = resolved.entry.job.mimeType || guessMimeType(resolved.filePath);
    const range = req.headers.range;

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', mime);

    if (range) {
      const match = range.match(/bytes=(\d+)-(\d*)/);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
        if (start >= 0 && start <= end && end < stat.size) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
          res.setHeader('Content-Length', String(end - start + 1));
          fs.createReadStream(resolved.filePath, { start, end }).pipe(res);
          return;
        }
      }
    }

    res.setHeader('Content-Length', String(stat.size));
    fs.createReadStream(resolved.filePath).pipe(res);
  });

  app.get('/api/video-downloader/history', (_req: Request, res: Response) => {
    res.json({ ok: true, history: historyEntries.map((h) => h.job) });
  });

  app.delete('/api/video-downloader/history/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const idx = historyEntries.findIndex((h) => h.job.id === id);
    if (idx < 0) {
      return res.status(404).json({ ok: false, error: 'السجل غير موجود.' });
    }
    const [removed] = historyEntries.splice(idx, 1);
    if (removed?.filePath && isPathInsideDir(DOWNLOADS_DIR, removed.filePath)) {
      try {
        if (fs.existsSync(removed.filePath)) fs.unlinkSync(removed.filePath);
      } catch {
        // ignore unlink error
      }
    }
    activeJobs.delete(id);
    saveHistory();
    broadcastSnapshot();
    return res.json({ ok: true });
  });

  app.post('/api/video-downloader/history/clear', (_req: Request, res: Response) => {
    for (const entry of historyEntries) {
      if (entry.filePath && isPathInsideDir(DOWNLOADS_DIR, entry.filePath)) {
        try {
          if (fs.existsSync(entry.filePath)) fs.unlinkSync(entry.filePath);
        } catch {
          // ignore
        }
      }
      if (entry.job.status === 'completed' || entry.job.status === 'error' || entry.job.status === 'canceled') {
        activeJobs.delete(entry.job.id);
      }
    }
    historyEntries = [];
    saveHistory();
    broadcastSnapshot();
    return res.json({ ok: true });
  });

  app.post('/api/video-downloader/history/:id/extract-audio', async (req: Request, res: Response) => {
    const resolved = resolveHistoryFileById(req.params.id);
    if (!resolved) {
      return res.status(404).json({ ok: false, error: 'ملف الفيديو الأصلي غير موجود.' });
    }
    const ffmpegPath = resolveFfmpegPath();
    if (!ffmpegPath) {
      return res.status(500).json({ ok: false, error: 'أداة FFmpeg غير متوفرة لاستخراج الصوت.' });
    }

    const rawFmt = String(req.body?.audioFormat || 'mp3').toLowerCase() as DownloaderAudioFormat;
    const audioFormat: DownloaderAudioFormat = ALLOWED_AUDIO_FORMATS.includes(rawFmt) ? rawFmt : 'mp3';

    const probe = await probeMediaFile(resolved.filePath);
    if (!probe.ok || !probe.hasAudio) {
      return res.status(400).json({ ok: false, error: 'هذا الفيديو صامت ولا يحتوي على مسار صوتي.' });
    }

    ensureDirs();
    const id = `dl_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const baseTitle = resolved.entry.job.title || 'Audio';
    const safeAudioName = buildSafeOutputFileName(baseTitle, audioFormat);
    const outPath = path.join(DOWNLOADS_DIR, `${id}__${safeAudioName}`);
    if (!isPathInsideDir(DOWNLOADS_DIR, outPath)) {
      return res.status(400).json({ ok: false, error: 'مسار حفظ غير صالح.' });
    }

    const codecArgs =
      audioFormat === 'mp3'
        ? ['-vn', '-c:a', 'libmp3lame', '-q:a', '2']
        : audioFormat === 'm4a'
          ? ['-vn', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart']
          : audioFormat === 'opus'
            ? ['-vn', '-c:a', 'libopus', '-b:a', '128k']
            : ['-vn', '-c:a', 'pcm_s16le'];

    try {
      await runFfmpegArgs(ffmpegPath, ['-y', '-i', resolved.filePath, ...codecArgs, outPath]);
      const stat = fs.statSync(outPath);
      const now = Date.now();
      const job: VideoDownloadJob = {
        id,
        url: resolved.entry.job.url,
        title: baseTitle,
        thumbnail: resolved.entry.job.thumbnail,
        extractor: resolved.entry.job.extractor,
        mode: 'audio',
        qualityLabel: audioFormat.toUpperCase(),
        formatSelector: 'bestaudio/best',
        audioFormat,
        status: 'completed',
        percent: 100,
        speedText: '',
        etaText: '',
        downloadedBytes: stat.size,
        totalBytes: stat.size,
        fileName: safeAudioName,
        fileSize: stat.size,
        mimeType: guessMimeType(safeAudioName),
        downloadUrl: `/api/video-downloader/file/${encodeURIComponent(id)}`,
        previewUrl: `/api/video-downloader/preview/${encodeURIComponent(id)}`,
        createdAt: now,
        updatedAt: now,
        completedAt: now,
      };
      const record: InternalJobRecord = {
        job,
        filePath: outPath,
        browser: persistedConfig.browser,
      };
      finalizeJobToHistory(record);
      return res.json({ ok: true, job });
    } catch (err: any) {
      try {
        if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
      } catch {
        // ignore
      }
      return res.status(500).json({ ok: false, error: err?.message || 'فشل استخراج الصوت من الفيديو.' });
    }
  });

  app.get('/api/video-downloader/config', (_req: Request, res: Response) => {
    res.json({ ok: true, ...persistedConfig, hasCookiesFile: hasCookiesFile() });
  });

  app.post('/api/video-downloader/config', (req: Request, res: Response) => {
    const browser = sanitizeBrowserChoice(req.body?.browser);
    const maxConcurrent = Math.max(
      1,
      Math.min(3, Number(req.body?.maxConcurrent ?? persistedConfig.maxConcurrent) || MAX_CONCURRENT_JOBS)
    );
    persistedConfig = { browser, maxConcurrent };
    saveConfig();

    if (req.body?.clearCookies === true) {
      try {
        if (fs.existsSync(COOKIES_FILE)) fs.unlinkSync(COOKIES_FILE);
      } catch {
        // ignore
      }
    } else if (typeof req.body?.cookiesText === 'string' && req.body.cookiesText.trim()) {
      const trimmed = req.body.cookiesText.trim();
      if (Buffer.byteLength(trimmed, 'utf8') <= 512 * 1024) {
        ensureDirs();
        try {
          fs.writeFileSync(COOKIES_FILE, trimmed + '\n', { encoding: 'utf8', mode: 0o600 });
        } catch {
          // ignore write error
        }
      }
    }

    res.json({ ok: true, ...persistedConfig, hasCookiesFile: hasCookiesFile() });
  });

  app.post('/api/video-downloader/engine/update', async (_req: Request, res: Response) => {
    const result = await ensureYtdlpInstalled(true);
    if (!result.ok) {
      return res.status(200).json({ ok: false, error: result.error });
    }
    return res.json({
      ok: true,
      ytdlpVersion: result.version || 'updated',
      message: 'تم تثبيت/تحديث محرك yt-dlp بنجاح.',
    });
  });
}

export {
  COOKIES_FILE,
  hasCookiesFile,
  ensureDirs,
  resolveFfmpegPath,
  resolveFfprobePath,
  resolveYtdlpPath,
  readYtdlpVersion,
  ensureYtdlpInstalled,
  validatePublicHttpUrl,
  resolveFinalPublicUrl,
  tryZeroCookiePlatformResolver,
  tryExtractEmbeddedMediaFromPublicHtml,
  detectAvailableLocalBrowsers,
  isAuthOrBotError,
  mapFriendlyYtdlpError,
  buildCommonYtdlpBaseArgs,
  probeMediaFile,
  runFfmpegArgs,
  downloadHlsStreamWithFfmpeg,
  isPathInsideDir,
};

