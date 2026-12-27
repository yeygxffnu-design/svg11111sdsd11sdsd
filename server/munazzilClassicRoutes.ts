import type { Express, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import os from 'os';
import http from 'http';
import https from 'https';
import { randomUUID } from 'crypto';
import { spawn, type ChildProcess } from 'child_process';
import {
  COOKIES_FILE,
  buildCommonYtdlpBaseArgs,
  detectAvailableLocalBrowsers,
  downloadHlsStreamWithFfmpeg,
  ensureDirs as ensureSharedDownloaderDirs,
  ensureYtdlpInstalled,
  hasCookiesFile,
  isAuthOrBotError,
  isPathInsideDir,
  mapFriendlyYtdlpError,
  probeMediaFile,
  readYtdlpVersion,
  resolveFinalPublicUrl,
  resolveFfmpegPath,
  resolveYtdlpPath,
  runFfmpegArgs,
  tryExtractEmbeddedMediaFromPublicHtml,
  tryZeroCookiePlatformResolver,
  validatePublicHttpUrl,
} from './videoDownloaderRoutes';
import {
  type DownloaderBrowserCookies,
  buildSafeOutputFileName,
  isSafeHttpMediaUrl,
} from '../src/utils/videoDownloaderUtils';

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'munazzil-classic');
const CONFIG_PATH = path.join(DATA_ROOT, 'config.json');
const HISTORY_PATH = path.join(DATA_ROOT, 'history.json');
const TMP_DIR = path.join(DATA_ROOT, 'tmp');
const DEFAULT_DOWNLOAD_DIR = path.join(DATA_ROOT, 'downloads');
const MAX_CONCURRENT = 2;
const HISTORY_LIMIT = 120;
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

type MunazzilBrowser =
  | 'none'
  | 'chrome'
  | 'edge'
  | 'firefox'
  | 'brave'
  | 'opera'
  | 'vivaldi'
  | 'chromium';

const ALLOWED_BROWSERS = new Set<MunazzilBrowser>([
  'none',
  'chrome',
  'edge',
  'firefox',
  'brave',
  'opera',
  'vivaldi',
  'chromium',
]);

interface ClassicConfig {
  downloadDir: string;
  browser: MunazzilBrowser;
}

interface ClassicHistoryItem {
  id: string;
  requestUrl: string;
  title: string;
  uploader: string | null;
  thumbnail: string | null;
  duration: number | null;
  platform: string | null;
  isPlaylist: boolean;
  mode: 'video' | 'audio';
  quality: string;
  formatLabel: string;
  status: 'done' | 'error';
  error: string | null;
  errorRaw: string | null;
  filePath: string | null;
  fileName: string | null;
  fileSize: number | null;
  fileCount: number;
  createdAt: number;
  finishedAt: number;
}

interface ClassicInternalJob {
  id: string;
  url: string;
  title: string;
  uploader: string | null;
  thumbnail: string | null;
  duration: number | null;
  extractor: string | null;
  isPlaylist: boolean;
  mode: 'video' | 'audio';
  quality: string;
  formatLabel: string;
  browser: MunazzilBrowser;
  status: 'queued' | 'downloading' | 'processing' | 'done' | 'error' | 'canceled';
  stage: string;
  progress: number;
  speed: number | null;
  eta: number | null;
  downloaded: number;
  total: number;
  filePath: string | null;
  fileName: string | null;
  fileSize: number | null;
  fileCount: number;
  error: string | null;
  errorRaw: string | null;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  proc: ChildProcess | null;
  tmpDir: string | null;
  cancelRequested: boolean;
  _percent: number | null;
  _lastEmit: number;
}

interface AnalyzedClassicCache {
  info: Record<string, any>;
  directMediaUrl?: string;
  directAudioUrl?: string;
  directExt?: string;
  isPlaylistStream?: boolean;
  cachedAt: number;
}

const jobs = new Map<string, ClassicInternalJob>();
const queue: string[] = [];
const sseClients = new Set<Response>();
const analyzeCache = new Map<string, AnalyzedClassicCache>();
let activeCount = 0;
let history: ClassicHistoryItem[] = [];
let cachedConfig: ClassicConfig | null = null;

function ensureMunazzilDirs(): void {
  for (const d of [DATA_ROOT, TMP_DIR, DEFAULT_DOWNLOAD_DIR]) {
    try {
      if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
    } catch {
      // ignore
    }
  }
}

function normalizeBrowser(value: unknown): MunazzilBrowser {
  const v = String(value || 'none').toLowerCase().trim() as MunazzilBrowser;
  return ALLOWED_BROWSERS.has(v) ? v : 'none';
}

function toYtdlpBrowser(b: MunazzilBrowser): DownloaderBrowserCookies {
  if (b === 'chrome' || b === 'edge' || b === 'firefox' || b === 'brave' || b === 'opera' || b === 'chromium') {
    return b;
  }
  return '';
}

function defaultDownloadDir(): string {
  if (process.platform === 'win32') {
    const winDownloads = path.join(os.homedir(), 'Downloads');
    try {
      if (fs.existsSync(winDownloads) && fs.statSync(winDownloads).isDirectory()) {
        return winDownloads;
      }
    } catch {
      // ignore
    }
  }
  ensureMunazzilDirs();
  return DEFAULT_DOWNLOAD_DIR;
}

function loadConfig(): ClassicConfig {
  ensureMunazzilDirs();
  if (cachedConfig) return { ...cachedConfig };
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      const rawDir = typeof raw?.downloadDir === 'string' ? raw.downloadDir.trim() : '';
      const validDir =
        rawDir && fs.existsSync(rawDir)
          ? rawDir
          : defaultDownloadDir();
      cachedConfig = {
        downloadDir: validDir,
        browser: normalizeBrowser(raw?.browser),
      };
      return { ...cachedConfig };
    }
  } catch {
    // ignore
  }
  cachedConfig = {
    downloadDir: defaultDownloadDir(),
    browser: 'none',
  };
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(cachedConfig, null, 2), 'utf8');
  } catch {
    // ignore
  }
  return { ...cachedConfig };
}

function saveConfig(next: ClassicConfig): void {
  ensureMunazzilDirs();
  cachedConfig = { ...next };
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(cachedConfig, null, 2), 'utf8');
  } catch {
    // ignore
  }
}

function loadHistory(): void {
  ensureMunazzilDirs();
  try {
    if (fs.existsSync(HISTORY_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
      if (Array.isArray(parsed)) {
        history = parsed.slice(0, HISTORY_LIMIT);
      }
    }
  } catch {
    history = [];
  }
}

function saveHistory(): void {
  ensureMunazzilDirs();
  try {
    fs.writeFileSync(HISTORY_PATH, JSON.stringify(history.slice(0, HISTORY_LIMIT), null, 2), 'utf8');
  } catch {
    // ignore
  }
}

function resolveClassicYtdlpPath(): string | null {
  if (process.platform === 'win32') {
    const uploadedWinExe = path.resolve(process.cwd(), 'VideoDownloader', 'tools', 'yt-dlp.exe');
    if (fs.existsSync(uploadedWinExe)) return uploadedWinExe;
    const altWinExe = path.resolve(process.cwd(), 'VideoDownloader\\tools\\yt-dlp.exe');
    if (fs.existsSync(altWinExe)) return altWinExe;
  }
  return resolveYtdlpPath();
}

function publicJob(j: ClassicInternalJob) {
  return {
    id: j.id,
    url: j.url,
    title: j.title,
    uploader: j.uploader,
    thumbnail: j.thumbnail,
    duration: j.duration,
    extractor: j.extractor,
    isPlaylist: j.isPlaylist,
    mode: j.mode,
    quality: j.quality,
    formatLabel: j.formatLabel,
    status: j.status,
    stage: j.stage,
    progress: j.progress,
    speed: j.speed,
    eta: j.eta,
    downloaded: j.downloaded,
    total: j.total,
    filePath: j.filePath,
    fileName: j.fileName,
    fileSize: j.fileSize,
    fileCount: j.fileCount,
    error: j.error,
    errorRaw: j.errorRaw,
    createdAt: j.createdAt,
    startedAt: j.startedAt,
    finishedAt: j.finishedAt,
  };
}

function buildSnapshot() {
  const active = Array.from(jobs.values())
    .filter((j) => j.status === 'queued' || j.status === 'downloading' || j.status === 'processing')
    .sort((a, b) => {
      const order: Record<string, number> = { downloading: 0, processing: 1, queued: 2 };
      return (order[a.status] ?? 9) - (order[b.status] ?? 9) || a.createdAt - b.createdAt;
    })
    .map(publicJob);

  return {
    ok: true,
    type: 'snapshot',
    queue: active,
    history: history.slice(0, HISTORY_LIMIT),
    ts: Date.now(),
  };
}

function emitSnapshot(): void {
  if (sseClients.size === 0) return;
  const payload = `data: ${JSON.stringify(buildSnapshot())}\n\n`;
  for (const res of Array.from(sseClients)) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

function formatLabel(mode: 'video' | 'audio', quality: string): string {
  if (mode === 'audio') {
    if (quality === 'm4a') return 'صوت M4A';
    const m = String(quality || '').match(/(\d{2,3})/);
    return `صوت MP3 ${m ? m[1] : '192'}kbps`;
  }
  if (!quality || quality === 'best') return 'فيديو · أفضل جودة';
  const m = String(quality).match(/(\d{3,4})/);
  return m ? `فيديو ${m[1]}p` : 'فيديو';
}

function cleanErrorText(text: unknown): string {
  if (!text) return '';
  return String(text)
    .replace(/\x1b\[[0-9;]*m/g, '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => !/^(WARNING:|\[debug\])/i.test(s))
    .slice(-8)
    .join('\n')
    .slice(0, 1500);
}

function parseJsonLines(stdout: string): any | null {
  const lines = String(stdout || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i][0] !== '{') continue;
    try {
      return JSON.parse(lines[i]);
    } catch {
      // keep trying
    }
  }
  return null;
}

function pickHeights(info: any): number[] {
  const formats: any[] = Array.isArray(info?.formats) ? info.formats : [];
  const set = new Set<number>();
  for (const f of formats) {
    const h = Number(f?.height);
    if (!Number.isFinite(h) || h < 144 || h > 4320) continue;
    if (f?.vcodec === 'images' || f?.ext === 'mhtml') continue;
    if (f?.vcodec && f.vcodec !== 'none') set.add(h);
  }
  return Array.from(set)
    .sort((a, b) => b - a)
    .slice(0, 12);
}

function detectDirectExt(urlStr: string): string | null {
  try {
    const ext = path.extname(new URL(urlStr).pathname).toLowerCase().replace('.', '');
    if (['mp4', 'webm', 'mov', 'm4v', 'mp3', 'm4a', 'wav', 'ogg', 'opus'].includes(ext)) {
      return ext;
    }
  } catch {
    // ignore
  }
  return null;
}

function runYtdlpJson(
  binPath: string,
  targetUrl: string,
  browser: DownloaderBrowserCookies,
  extraArgs: string[] = []
): Promise<{ ok: boolean; raw?: any; stderr: string }> {
  const args = [
    '--dump-single-json',
    '--skip-download',
    '--no-check-formats',
    '--flat-playlist',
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
      resolve({ ok: false, stderr: 'انتهت مهلة فحص الرابط.' });
    }, 45000);
    child.stdout.on('data', (d) => {
      stdout += d.toString('utf8');
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ ok: false, stderr: err.message });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const parsed = parseJsonLines(stdout);
      if (code === 0 && parsed) {
        resolve({ ok: true, raw: parsed, stderr });
      } else {
        resolve({ ok: false, stderr });
      }
    });
  });
}

async function analyzeClassicUrl(
  rawUrl: string,
  browserOverride?: unknown
): Promise<{ ok: boolean; info?: Record<string, any>; error?: string; details?: string | null }> {
  const check = await validatePublicHttpUrl(rawUrl);
  if (!check.ok || !check.url) {
    return {
      ok: false,
      error: check.error || 'الرابط غير صالح. تأكد من إدخال رابط صحيح يبدأ بـ http أو https.',
    };
  }

  const normalizedUrl = check.url;
  const cached = analyzeCache.get(normalizedUrl);
  if (cached && Date.now() - cached.cachedAt < 15 * 60 * 1000) {
    return { ok: true, info: cached.info };
  }

  const resolvedUrl = await resolveFinalPublicUrl(normalizedUrl);
  const directExt = detectDirectExt(resolvedUrl) || detectDirectExt(normalizedUrl);

  let binPath = resolveClassicYtdlpPath();
  if (!binPath || !fs.existsSync(binPath)) {
    const installed = await ensureYtdlpInstalled(false);
    binPath = installed.binPath || resolveClassicYtdlpPath();
  }

  const cfg = loadConfig();
  const reqBrowser = normalizeBrowser(browserOverride ?? cfg.browser);
  const installedBrowsers = detectAvailableLocalBrowsers();
  const ytdlpBrowser = toYtdlpBrowser(reqBrowser);
  const effectiveBrowser: DownloaderBrowserCookies =
    ytdlpBrowser && installedBrowsers.includes(ytdlpBrowser) ? ytdlpBrowser : '';

  const cacheResult = (
    keys: string[],
    info: Record<string, any>,
    directMediaUrl?: string,
    directAudioUrl?: string,
    directExtVal?: string,
    isPlaylistStream = false
  ) => {
    const entry: AnalyzedClassicCache = {
      info,
      directMediaUrl,
      directAudioUrl,
      directExt: directExtVal,
      isPlaylistStream,
      cachedAt: Date.now(),
    };
    for (const k of keys) {
      if (k) analyzeCache.set(k, entry);
    }
    if (analyzeCache.size > 80) {
      const first = analyzeCache.keys().next().value;
      if (first) analyzeCache.delete(first);
    }
  };

  if (binPath && fs.existsSync(binPath)) {
    let dump = await runYtdlpJson(binPath, resolvedUrl, effectiveBrowser);
    if (!dump.ok && resolvedUrl !== normalizedUrl) {
      dump = await runYtdlpJson(binPath, normalizedUrl, effectiveBrowser);
    }

    if (!dump.ok && !effectiveBrowser && !hasCookiesFile() && isAuthOrBotError(dump.stderr)) {
      for (const b of installedBrowsers) {
        const retry = await runYtdlpJson(binPath, resolvedUrl, b);
        if (retry.ok && retry.raw) {
          dump = retry;
          saveConfig({ ...cfg, browser: normalizeBrowser(b) });
          break;
        }
      }
    }

    if (!dump.ok && /(?:youtube\.com|youtu\.be)/i.test(resolvedUrl)) {
      const ytRetry = await runYtdlpJson(binPath, resolvedUrl, effectiveBrowser, [
        '--extractor-args',
        'youtube:player_client=ios,android_vr,mweb',
      ]);
      if (ytRetry.ok && ytRetry.raw) {
        dump = ytRetry;
      }
    }

    if (dump.ok && dump.raw) {
      const infoRaw = dump.raw;
      const entryCount = Array.isArray(infoRaw.entries) ? infoRaw.entries.length : null;
      const isPlaylist =
        infoRaw._type === 'playlist' || (Array.isArray(infoRaw.entries) && infoRaw.entries.length > 0);
      const info = {
        id: infoRaw.id || null,
        title: infoRaw.title || infoRaw.fulltitle || (isPlaylist ? 'قائمة تشغيل' : 'فيديو بدون عنوان'),
        uploader: infoRaw.uploader || infoRaw.channel || infoRaw.creator || infoRaw.uploader_id || null,
        thumbnail:
          (typeof infoRaw.thumbnail === 'string' && infoRaw.thumbnail) ||
          (Array.isArray(infoRaw.thumbnails) && infoRaw.thumbnails.length
            ? infoRaw.thumbnails[infoRaw.thumbnails.length - 1]?.url || null
            : null),
        duration: Number.isFinite(Number(infoRaw.duration)) ? Number(infoRaw.duration) : null,
        extractor: infoRaw.extractor_key || infoRaw.extractor || null,
        extractorName: infoRaw.extractor || infoRaw.extractor_key || null,
        webpageUrl:
          typeof infoRaw.webpage_url === 'string' && isSafeHttpMediaUrl(infoRaw.webpage_url)
            ? infoRaw.webpage_url
            : resolvedUrl,
        requestUrl: normalizedUrl,
        isPlaylist,
        playlistCount: entryCount,
        isLive: Boolean(infoRaw.is_live),
        heights: pickHeights(infoRaw),
      };
      cacheResult([normalizedUrl, resolvedUrl, info.webpageUrl], info);
      return { ok: true, info };
    }

    // Fallback 1: direct media link
    if (directExt) {
      const parsed = new URL(resolvedUrl);
      const info = {
        id: null,
        title: decodeURIComponent(path.basename(parsed.pathname, `.${directExt}`)) || 'فيديو مباشر',
        uploader: parsed.hostname,
        thumbnail: null,
        duration: null,
        extractor: 'generic',
        extractorName: 'رابط مباشر',
        webpageUrl: resolvedUrl,
        requestUrl: normalizedUrl,
        isPlaylist: false,
        playlistCount: null,
        isLive: false,
        heights: [],
      };
      cacheResult([normalizedUrl, resolvedUrl], info, resolvedUrl, undefined, directExt);
      return { ok: true, info };
    }

    // Fallback 2: zero-cookie platform resolvers (TikTok, X, Instagram embed, Facebook, Reddit, Pinterest)
    const zero = await tryZeroCookiePlatformResolver(resolvedUrl);
    if (zero?.mediaUrl) {
      const info = {
        id: null,
        title: zero.title || 'فيديو',
        uploader: zero.uploader || null,
        thumbnail: zero.thumbnail || null,
        duration: zero.durationSec || null,
        extractor: zero.extractor,
        extractorName: zero.extractor,
        webpageUrl: resolvedUrl,
        requestUrl: normalizedUrl,
        isPlaylist: false,
        playlistCount: null,
        isLive: false,
        heights: [720],
      };
      cacheResult(
        [normalizedUrl, resolvedUrl, zero.mediaUrl],
        info,
        zero.mediaUrl,
        zero.audioUrl,
        zero.ext || 'mp4',
        Boolean(zero.isPlaylistStream || /\.m3u8(?:$|\?)/i.test(zero.mediaUrl))
      );
      return { ok: true, info };
    }

    // Fallback 3: HTML / JSON / iframe video extractor
    const embedded = await tryExtractEmbeddedMediaFromPublicHtml(resolvedUrl);
    if (embedded?.embedUrl) {
      const embedDump = await runYtdlpJson(binPath, embedded.embedUrl, effectiveBrowser);
      if (embedDump.ok && embedDump.raw) {
        const er = embedDump.raw;
        const info = {
          id: er.id || null,
          title: er.title || embedded.title || 'فيديو',
          uploader: er.uploader || er.channel || null,
          thumbnail: er.thumbnail || embedded.thumbnail || null,
          duration: Number.isFinite(Number(er.duration)) ? Number(er.duration) : null,
          extractor: er.extractor_key || er.extractor || 'Web',
          extractorName: er.extractor || 'Web',
          webpageUrl: embedded.embedUrl,
          requestUrl: normalizedUrl,
          isPlaylist: false,
          playlistCount: null,
          isLive: false,
          heights: pickHeights(er),
        };
        cacheResult([normalizedUrl, resolvedUrl, embedded.embedUrl], info);
        return { ok: true, info };
      }
    }
    if (embedded?.mediaUrl) {
      const info = {
        id: null,
        title: embedded.title || 'فيديو من صفحة ويب',
        uploader: new URL(resolvedUrl).hostname,
        thumbnail: embedded.thumbnail || null,
        duration: null,
        extractor: 'Web',
        extractorName: 'رابط مباشر',
        webpageUrl: resolvedUrl,
        requestUrl: normalizedUrl,
        isPlaylist: false,
        playlistCount: null,
        isLive: false,
        heights: [],
      };
      cacheResult(
        [normalizedUrl, resolvedUrl, embedded.mediaUrl],
        info,
        embedded.mediaUrl,
        undefined,
        embedded.ext || 'mp4',
        Boolean(embedded.isPlaylistStream || /\.m3u8(?:$|\?)/i.test(embedded.mediaUrl))
      );
      return { ok: true, info };
    }

    return {
      ok: false,
      error: mapFriendlyYtdlpError(dump.stderr),
      details: cleanErrorText(dump.stderr) || null,
    };
  }

  return {
    ok: false,
    error: 'محرك yt-dlp غير مثبت حالياً. اضغط تحديث المحرك من الإعدادات.',
  };
}

function parseSize(str: string): number | null {
  if (!str) return null;
  const s = String(str).trim().replace(/~/g, '').replace(/iB$/i, 'B').replace(/\s+/g, ' ');
  const m = s.match(/^([0-9]+(?:\.[0-9]+)?)\s*([KMGTPE]?B)$/i);
  if (!m) return null;
  const num = parseFloat(m[1]);
  const mult: Record<string, number> = {
    B: 1,
    KB: 1024,
    MB: 1024 ** 2,
    GB: 1024 ** 3,
    TB: 1024 ** 4,
    PB: 1024 ** 5,
  };
  const f = mult[m[2].toUpperCase()];
  return f ? Math.round(num * f) : null;
}

function parseSpeed(str: string): number | null {
  if (!str || str === 'N/A') return null;
  const m = String(str).trim().match(/^([0-9]+(?:\.[0-9]+)?)\s*([KMGTPE]?i?B)\/s$/i);
  if (!m) return null;
  const mult: Record<string, number> = {
    B: 1,
    KB: 1024,
    MB: 1024 ** 2,
    GB: 1024 ** 3,
    TB: 1024 ** 4,
  };
  const f = mult[m[2].toUpperCase().replace('IB', 'B')];
  return f ? parseFloat(m[1]) * f : null;
}

function parseEta(str: string): number | null {
  if (!str || str === 'N/A') return null;
  const parts = str.trim().split(':').map((n) => Number(n));
  if (parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return null;
}

function parsePercent(str: string): number | null {
  const m = String(str || '').match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null;
}

function uniqueDestPath(dir: string, fileName: string): string {
  const ext = path.extname(fileName);
  const base = path.basename(fileName, ext);
  let candidate = path.join(dir, fileName);
  let n = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base} (${n})${ext}`);
    n += 1;
    if (n > 5000) {
      candidate = path.join(dir, `${base}-${Date.now()}${ext}`);
      break;
    }
  }
  return candidate;
}

function moveFileSync(src: string, dest: string): void {
  try {
    fs.renameSync(src, dest);
  } catch {
    fs.copyFileSync(src, dest);
    try {
      fs.unlinkSync(src);
    } catch {
      // ignore
    }
  }
}

async function normalizeClassicOutputFile(
  job: ClassicInternalJob,
  inputPath: string
): Promise<string> {
  if (!fs.existsSync(inputPath)) {
    throw new Error('تعذّر العثور على الملف بعد التنزيل.');
  }
  const st = fs.statSync(inputPath);
  if (st.size < 2048) {
    throw new Error('الملف الذي تم تنزيله تالف أو فارغ.');
  }
  const probe = await probeMediaFile(inputPath);
  if (!probe.ok) {
    throw new Error('الملف الذي تم استلامه غير صالح للتشغيل.');
  }
  const ffmpegPath = resolveFfmpegPath();
  if (!ffmpegPath) return inputPath;

  const dir = path.dirname(inputPath);
  const stem = path.basename(inputPath).replace(/\.[^.]+$/, '');

  if (job.mode === 'audio') {
    const targetExt = job.quality === 'm4a' ? 'm4a' : 'mp3';
    const currentExt = path.extname(inputPath).toLowerCase().replace('.', '');
    if (!probe.hasVideo && currentExt === targetExt) return inputPath;
    job.status = 'processing';
    job.stage = 'جارٍ استخراج الصوت وتجهيزه...';
    job.progress = 99;
    emitSnapshot();

    const m = String(job.quality || '').match(/(\d{2,3})/);
    const bitrate = m ? `${m[1]}k` : '192k';
    const outPath = path.join(dir, `${stem}.${targetExt}`);
    const tmpOut = path.join(dir, `${stem}.normtmp.${targetExt}`);
    const args =
      targetExt === 'm4a'
        ? ['-y', '-i', inputPath, '-vn', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', tmpOut]
        : ['-y', '-i', inputPath, '-vn', '-c:a', 'libmp3lame', '-b:a', bitrate, tmpOut];
    await runFfmpegArgs(ffmpegPath, args);
    if (fs.existsSync(tmpOut) && fs.statSync(tmpOut).size > 1024) {
      if (inputPath !== outPath && fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
      fs.renameSync(tmpOut, outPath);
      return outPath;
    }
    return inputPath;
  }

  // Video mode: guarantee H.264 + AAC + MP4 faststart so playback works on all devices
  const currentExt = path.extname(inputPath).toLowerCase();
  const isH264 = probe.videoCodec === 'h264' || probe.videoCodec === 'avc1';
  const isAacOrNoAudio = !probe.hasAudio || probe.audioCodec === 'aac' || probe.audioCodec === 'mp3';
  if (currentExt === '.mp4' && isH264 && isAacOrNoAudio) return inputPath;

  job.status = 'processing';
  job.stage = 'جارٍ تحويل الفيديو لصيغة MP4 متوافقة...';
  job.progress = 99;
  emitSnapshot();

  const outPath = path.join(dir, `${stem}.mp4`);
  const tmpOut = path.join(dir, `${stem}.normtmp.mp4`);
  await runFfmpegArgs(ffmpegPath, [
    '-y',
    '-i',
    inputPath,
    '-c:v',
    isH264 ? 'copy' : 'libx264',
    ...(isH264 ? [] : ['-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p']),
    ...(probe.hasAudio ? ['-c:a', isAacOrNoAudio ? 'copy' : 'aac', '-b:a', '192k'] : ['-an']),
    '-movflags',
    '+faststart',
    tmpOut,
  ]);
  if (fs.existsSync(tmpOut) && fs.statSync(tmpOut).size > 2048) {
    if (inputPath !== outPath && fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
    fs.renameSync(tmpOut, outPath);
    return outPath;
  }
  return inputPath;
}

async function downloadDirectStreamToPath(
  job: ClassicInternalJob,
  mediaUrl: string,
  destPath: string,
  redirectDepth = 0
): Promise<void> {
  if (redirectDepth > 6) throw new Error('تجاوزت إعادة التوجيه الحد المسموح.');
  const check = await validatePublicHttpUrl(mediaUrl);
  if (!check.ok || !check.url) throw new Error(check.error || 'الرابط غير آمن.');

  if (/\.m3u8(?:$|\?)/i.test(check.url)) {
    const ffmpegPath = resolveFfmpegPath();
    if (!ffmpegPath) {
      throw new Error('هذا الرابط عبارة عن بث HLS (M3U8) ويتطلب FFmpeg لتنزيله.');
    }
    job.stage = 'جارٍ تنزيل وتجميع البث...';
    job.progress = 35;
    emitSnapshot();
    await downloadHlsStreamWithFfmpeg(ffmpegPath, check.url, destPath);
    return;
  }

  let nextRedirect: string | null = null;
  let detectedM3u8Url: string | null = null;
  await new Promise<void>((resolve, reject) => {
    const client = check.url!.startsWith('https:') ? https : http;
    const originReferer = `${new URL(check.url!).origin}/`;
    const req = client.get(
      check.url!,
      {
        headers: {
          'User-Agent': BROWSER_UA,
          Referer: originReferer,
          Accept: '*/*',
        },
        timeout: 30000,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          try {
            nextRedirect = new URL(res.headers.location, check.url!).toString();
          } catch {
            reject(new Error('رابط إعادة توجيه غير صالح.'));
            return;
          }
          resolve();
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`تعذّر تنزيل الوسائط (HTTP ${status}).`));
          return;
        }
        const ct = String(res.headers['content-type'] || '').toLowerCase();
        if (ct.includes('mpegurl')) {
          res.resume();
          detectedM3u8Url = check.url!;
          resolve();
          return;
        }
        if (ct.includes('text/html')) {
          res.resume();
          reject(new Error('استجاب الخادم بصفحة HTML بدلاً من ملف فيديو.'));
          return;
        }
        const total = Number(res.headers['content-length'] || 0) || 0;
        if (total > 0) job.total = total;
        let received = 0;
        const ws = fs.createWriteStream(destPath);
        res.on('data', (chunk: Buffer) => {
          if (job.cancelRequested) {
            req.destroy();
            ws.destroy();
            return;
          }
          received += chunk.length;
          job.downloaded = received;
          if (total > 0) {
            job.progress = Math.min(99, (received / total) * 100);
          }
          const nowTs = Date.now();
          if (nowTs - job._lastEmit > 350) {
            job._lastEmit = nowTs;
            emitSnapshot();
          }
        });
        res.pipe(ws);
        ws.on('finish', () => {
          ws.close(() => resolve());
        });
        ws.on('error', (err) => reject(err));
        res.on('error', (err) => reject(err));
      }
    );
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('انتهت مهلة الاتصال بالخادم.'));
    });
    req.on('error', (err) => reject(err));
  });

  if (detectedM3u8Url) {
    const ffmpegPath = resolveFfmpegPath();
    if (!ffmpegPath) {
      throw new Error('هذا الرابط عبارة عن بث HLS (M3U8) ويتطلب FFmpeg لتنزيله.');
    }
    await downloadHlsStreamWithFfmpeg(ffmpegPath, detectedM3u8Url, destPath);
    return;
  }

  if (nextRedirect) {
    return downloadDirectStreamToPath(job, nextRedirect, destPath, redirectDepth + 1);
  }
}

function finalizeClassicJob(
  job: ClassicInternalJob,
  status: 'done' | 'error' | 'canceled',
  error: string | null,
  errorRaw: string | null
): void {
  job.status = status;
  job.finishedAt = Date.now();
  job.proc = null;
  if (status === 'done') {
    job.progress = 100;
    job.stage = 'اكتمل التنزيل';
    job.error = null;
    job.errorRaw = null;
  } else if (status === 'canceled') {
    job.stage = 'تم الإلغاء';
    job.error = error || 'تم إلغاء التنزيل.';
  } else {
    job.stage = 'فشل التنزيل';
    job.error = error || 'فشل التنزيل.';
    job.errorRaw = errorRaw;
  }

  const entry: ClassicHistoryItem = {
    id: job.id,
    requestUrl: job.url,
    title: job.title,
    uploader: job.uploader,
    thumbnail: job.thumbnail,
    duration: job.duration,
    platform: job.extractor,
    isPlaylist: job.isPlaylist,
    mode: job.mode,
    quality: job.quality,
    formatLabel: job.formatLabel,
    status: status === 'done' ? 'done' : 'error',
    error: status === 'done' ? null : job.error,
    errorRaw: status === 'done' ? null : job.errorRaw,
    filePath: job.filePath,
    fileName: job.fileName,
    fileSize: job.fileSize,
    fileCount: job.fileCount || (job.filePath ? 1 : 0),
    createdAt: job.createdAt,
    finishedAt: job.finishedAt,
  };

  history.unshift(entry);
  history = history.slice(0, HISTORY_LIMIT);
  saveHistory();

  if (job.tmpDir) {
    try {
      fs.rmSync(job.tmpDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
  emitSnapshot();
}

function pumpQueue(): void {
  while (activeCount < MAX_CONCURRENT && queue.length > 0) {
    const id = queue.shift()!;
    const job = jobs.get(id);
    if (!job || job.status !== 'queued') continue;
    void startClassicJob(job);
  }
}

async function startClassicJob(job: ClassicInternalJob): Promise<void> {
  activeCount += 1;
  job.status = 'downloading';
  job.startedAt = Date.now();
  job.stage = 'جارٍ الاتصال بالمنصة...';
  job.progress = 0;
  emitSnapshot();

  const cfg = loadConfig();
  const baseDir = cfg.downloadDir || DEFAULT_DOWNLOAD_DIR;
  try {
    fs.mkdirSync(baseDir, { recursive: true });
  } catch {
    // ignore
  }

  const safeStem = buildSafeOutputFileName(job.title, 'video').replace(/\.[^.]+$/, '');
  const tmpDir = path.join(TMP_DIR, job.id);
  fs.mkdirSync(tmpDir, { recursive: true });
  job.tmpDir = tmpDir;

  try {
    const urlCheck = await validatePublicHttpUrl(job.url);
    if (!urlCheck.ok || !urlCheck.url) {
      throw new Error(urlCheck.error || 'الرابط غير صالح.');
    }

    const resolvedUrl = await resolveFinalPublicUrl(urlCheck.url);
    let binPath = resolveClassicYtdlpPath();
    if (!binPath || !fs.existsSync(binPath)) {
      const installed = await ensureYtdlpInstalled(false);
      binPath = installed.binPath || resolveClassicYtdlpPath();
    }
    const ffmpegPath = resolveFfmpegPath();
    const installedBrowsers = detectAvailableLocalBrowsers();
    const reqYtdlpBrowser = toYtdlpBrowser(job.browser);
    const effectiveBrowser: DownloaderBrowserCookies =
      reqYtdlpBrowser && installedBrowsers.includes(reqYtdlpBrowser) ? reqYtdlpBrowser : '';

    const runYtdlpDownloadForUrl = async (targetUrl: string): Promise<void> => {
      if (!binPath || !fs.existsSync(binPath)) {
        throw new Error('محرك yt-dlp غير متاح حالياً.');
      }
      const outTpl = path.join(tmpDir, `${safeStem}.%(ext)s`);
      const args: string[] = [
        ...buildCommonYtdlpBaseArgs(effectiveBrowser),
        ...(job.isPlaylist ? ['--yes-playlist'] : ['--no-playlist']),
        '--newline',
        '--no-mtime',
        '--no-part',
        '--concurrent-fragments',
        '4',
        '--retries',
        '8',
        '--socket-timeout',
        '25',
        ...(ffmpegPath ? ['--ffmpeg-location', path.dirname(ffmpegPath)] : []),
        '-o',
        outTpl,
      ];

      if (job.mode === 'audio') {
        if (ffmpegPath) {
          args.push('-f', 'bestaudio/best', '-x');
          if (job.quality === 'm4a') {
            args.push('--audio-format', 'm4a');
          } else {
            const m = String(job.quality || '').match(/(\d{2,3})/);
            args.push('--audio-format', 'mp3', '--audio-quality', `${m ? m[1] : '192'}K`);
          }
        } else {
          args.push('-f', 'bestaudio[ext=m4a]/bestaudio/best');
        }
      } else {
        args.push('-S', 'vcodec:h264,acodec:aac,ext:mp4:m4a');
        const h = String(job.quality || '').match(/^(\d{3,4})$/) ? job.quality : null;
        if (h) {
          args.push('-f', `bv*[height<=${h}]+ba/b[height<=${h}]/bv*+ba/b`);
        } else {
          args.push('-f', 'bv*+ba/b');
        }
        if (ffmpegPath) {
          args.push('--merge-output-format', 'mp4');
        }
      }

      args.push(
        '--progress-template',
        'dl:VDL|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(progress._total_bytes_str)s|%(progress._total_bytes_estimate_str)s|%(progress._downloaded_bytes_str)s',
        '--progress-template',
        'postprocess:VDLPP|%(progress.postprocessor)s|%(progress.status)s',
        '--',
        targetUrl
      );

      await new Promise<void>((resolve, reject) => {
        const child = spawn(binPath!, args, { shell: false, windowsHide: true });
        job.proc = child;
        let stderr = '';
        let lineBuf = '';
        const handleChunk = (chunk: Buffer) => {
          lineBuf += chunk.toString('utf8');
          const lines = lineBuf.split(/\r?\n/);
          lineBuf = lines.pop() || '';
          for (const line of lines) {
            const s = line.trim();
            if (!s) continue;
            if (s.startsWith('VDLPP|')) {
              job.status = 'processing';
              job.stage = 'جارٍ المعالجة النهائية...';
              job.progress = Math.max(job.progress, 99);
              emitSnapshot();
              continue;
            }
            if (!s.startsWith('VDL|')) continue;
            const parts = s.split('|');
            const pct = parsePercent(parts[1]);
            const spd = parseSpeed(parts[2]);
            const eta = parseEta(parts[3]);
            const tot = parseSize(parts[4]) || parseSize(parts[5]);
            const dl = parseSize(parts[6]);
            if (pct !== null) job._percent = pct;
            if (spd !== null) job.speed = spd;
            if (eta !== null) job.eta = eta;
            if (tot !== null) job.total = tot;
            if (dl !== null) job.downloaded = dl;
            job.progress =
              job.total > 0 && job.downloaded >= 0
                ? Math.max(0, Math.min(99.5, (job.downloaded / job.total) * 100))
                : job._percent !== null
                  ? Math.min(99.5, job._percent)
                  : job.progress;
            job.stage = 'جارٍ التنزيل...';
            const nowTs = Date.now();
            if (nowTs - job._lastEmit > 350) {
              job._lastEmit = nowTs;
              emitSnapshot();
            }
          }
        };
        child.stdout.on('data', handleChunk);
        child.stderr.on('data', (d) => {
          const text = d.toString('utf8');
          stderr += text;
          handleChunk(d);
        });
        child.on('error', (err) => reject(err));
        child.on('close', (code) => {
          if (job.cancelRequested) {
            reject(new Error('__CANCELED__'));
          } else if (code === 0) {
            resolve();
          } else {
            reject(new Error(stderr || `yt-dlp exited with code ${code}`));
          }
        });
      });
    };

    let ytdlpOk = false;
    let lastErr: any = null;
    if (binPath && fs.existsSync(binPath)) {
      try {
        await runYtdlpDownloadForUrl(resolvedUrl);
        ytdlpOk = true;
      } catch (err: any) {
        lastErr = err;
        if (job.cancelRequested || err?.message === '__CANCELED__') {
          finalizeClassicJob(job, 'canceled', 'تم إلغاء التنزيل.', null);
          return;
        }
      }
    }

    if (!ytdlpOk) {
      // Try cached direct/HLS URL, zero-cookie platform resolver, or universal HTML extractor
      const cached = analyzeCache.get(urlCheck.url) || analyzeCache.get(resolvedUrl);
      const zero = cached?.directMediaUrl ? null : await tryZeroCookiePlatformResolver(resolvedUrl);
      const embedded = !cached?.directMediaUrl && !zero?.mediaUrl
        ? await tryExtractEmbeddedMediaFromPublicHtml(resolvedUrl)
        : null;

      if (embedded?.embedUrl && binPath && fs.existsSync(binPath)) {
        try {
          await runYtdlpDownloadForUrl(embedded.embedUrl);
          ytdlpOk = true;
        } catch {
          // fall through to direct/HLS
        }
      }

      if (!ytdlpOk) {
        const directMedia =
          (job.mode === 'audio' && (zero?.audioUrl || cached?.directAudioUrl)) ||
          cached?.directMediaUrl ||
          zero?.mediaUrl ||
          embedded?.mediaUrl ||
          (detectDirectExt(resolvedUrl) ? resolvedUrl : undefined);

        if (directMedia) {
          const isHls =
            /\.m3u8(?:$|\?)/i.test(directMedia) ||
            cached?.isPlaylistStream ||
            zero?.isPlaylistStream ||
            embedded?.isPlaylistStream;
          const ext =
            job.mode === 'audio' && (zero?.audioUrl || cached?.directAudioUrl)
              ? 'mp3'
              : isHls
                ? 'mp4'
                : cached?.directExt || zero?.ext || embedded?.ext || detectDirectExt(directMedia) || 'mp4';
          const directTmp = path.join(tmpDir, `${safeStem}.${ext}`);
          await downloadDirectStreamToPath(job, directMedia, directTmp);
        } else {
          throw lastErr || new Error('فشل تنزيل الفيديو.');
        }
      }
    }

    if (job.cancelRequested) {
      finalizeClassicJob(job, 'canceled', 'تم إلغاء التنزيل.', null);
      return;
    }

    const entries = fs
      .readdirSync(tmpDir)
      .filter((f) => !f.endsWith('.part') && !f.endsWith('.ytdl') && !f.endsWith('.tmp') && !f.includes('.normtmp.'))
      .map((f) => path.join(tmpDir, f))
      .filter((p) => fs.existsSync(p) && fs.statSync(p).isFile() && fs.statSync(p).size > 0)
      .sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);

    if (entries.length === 0) {
      throw new Error('اكتمل التنزيل لكن لم يتم العثور على الملف الناتج.');
    }

    const normalizedFirst = await normalizeClassicOutputFile(job, entries[0]);
    const finalFileName = buildSafeOutputFileName(
      safeStem,
      path.extname(normalizedFirst).replace('.', '') || (job.mode === 'audio' ? 'mp3' : 'mp4')
    );
    const dest = uniqueDestPath(baseDir, finalFileName);
    moveFileSync(normalizedFirst, dest);

    job.filePath = dest;
    job.fileName = path.basename(dest);
    job.fileCount = entries.length;
    try {
      job.fileSize = fs.statSync(dest).size;
    } catch {
      job.fileSize = null;
    }
    finalizeClassicJob(job, 'done', null, null);
  } catch (err: any) {
    if (job.cancelRequested || err?.message === '__CANCELED__') {
      finalizeClassicJob(job, 'canceled', 'تم إلغاء التنزيل.', null);
      return;
    }
    const raw = cleanErrorText(err?.message || '');
    const friendly = mapFriendlyYtdlpError(raw || '');
    finalizeClassicJob(job, 'error', friendly, raw || null);
  } finally {
    activeCount = Math.max(0, activeCount - 1);
    setTimeout(() => {
      const cur = jobs.get(job.id);
      if (cur && ['done', 'error', 'canceled'].includes(cur.status)) {
        jobs.delete(job.id);
      }
    }, 30000);
    pumpQueue();
  }
}

function findDownloadFileById(id: string): string | null {
  const safeId = String(id || '').trim();
  if (!safeId) return null;
  const active = jobs.get(safeId);
  if (active?.filePath && fs.existsSync(active.filePath)) return active.filePath;
  const hist = history.find((h) => h.id === safeId);
  if (hist?.filePath && fs.existsSync(hist.filePath)) return hist.filePath;
  return null;
}

export function registerMunazzilClassicRoutes(app: Express): void {
  ensureMunazzilDirs();
  ensureSharedDownloaderDirs();
  loadConfig();
  loadHistory();

  app.get('/api/munazzil/status', async (_req: Request, res: Response) => {
    const cfg = loadConfig();
    const binPath = resolveClassicYtdlpPath();
    const ytdlpExists = Boolean(binPath && fs.existsSync(binPath));
    const version = ytdlpExists && binPath ? await readYtdlpVersion(binPath) : '';
    const ffmpegPath = resolveFfmpegPath();
    res.json({
      ok: true,
      app: 'munazzil-video-downloader',
      name: 'منزّل',
      version: '1.0.0',
      host: '127.0.0.1',
      port: Number(process.env.PORT || 3000),
      downloadDir: cfg.downloadDir,
      browser: cfg.browser,
      hasCookiesFile: hasCookiesFile(),
      ytdlpPath: binPath || '',
      ytdlpExists,
      ytdlpVersion: version || 'تلقائي',
      ffmpegPath: ffmpegPath || '',
      ffmpegFound: Boolean(ffmpegPath),
      node: process.version,
      platform: process.platform,
      maxConcurrent: MAX_CONCURRENT,
    });
  });

  app.post('/api/munazzil/analyze', async (req: Request, res: Response) => {
    const url = typeof req.body?.url === 'string' ? req.body.url : '';
    const browser = req.body?.browser;
    const result = await analyzeClassicUrl(url, browser);
    return res.status(200).json(result);
  });

  app.post('/api/munazzil/download', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const check = await validatePublicHttpUrl(rawUrl);
    if (!check.ok || !check.url) {
      return res.status(400).json({ ok: false, error: check.error || 'الرابط غير صالح.' });
    }
    const mode = req.body?.mode === 'audio' ? 'audio' : 'video';
    let quality = String(req.body?.quality || (mode === 'audio' ? 'mp3-192' : 'best'));
    if (mode === 'video') {
      if (quality !== 'best' && !/^\d{3,4}$/.test(quality)) quality = 'best';
    } else if (!/^(mp3-128|mp3-192|mp3-320|m4a)$/.test(quality)) {
      quality = 'mp3-192';
    }
    const cfg = loadConfig();
    const id = (() => {
      try {
        return randomUUID();
      } catch {
        return `m_${Date.now()}_${Math.random().toString(16).slice(2)}`;
      }
    })();

    const job: ClassicInternalJob = {
      id,
      url: check.url,
      title: String(req.body?.title || 'فيديو بدون عنوان').slice(0, 260),
      uploader: req.body?.uploader ? String(req.body.uploader).slice(0, 160) : null,
      thumbnail:
        typeof req.body?.thumbnail === 'string' && isSafeHttpMediaUrl(req.body.thumbnail)
          ? req.body.thumbnail.slice(0, 1500)
          : null,
      duration: Number.isFinite(Number(req.body?.duration)) ? Number(req.body.duration) : null,
      extractor: req.body?.extractor ? String(req.body.extractor).slice(0, 80) : null,
      isPlaylist: Boolean(req.body?.isPlaylist),
      mode,
      quality,
      formatLabel: formatLabel(mode, quality),
      browser: normalizeBrowser(req.body?.browser || cfg.browser),
      status: 'queued',
      stage: 'في الانتظار...',
      progress: 0,
      speed: null,
      eta: null,
      downloaded: 0,
      total: 0,
      filePath: null,
      fileName: null,
      fileSize: null,
      fileCount: 0,
      error: null,
      errorRaw: null,
      createdAt: Date.now(),
      startedAt: null,
      finishedAt: null,
      proc: null,
      tmpDir: null,
      cancelRequested: false,
      _percent: null,
      _lastEmit: 0,
    };

    jobs.set(job.id, job);
    queue.push(job.id);
    emitSnapshot();
    pumpQueue();
    return res.json({ ok: true, job: publicJob(job) });
  });

  app.post('/api/munazzil/jobs/:id/cancel', (req: Request, res: Response) => {
    const id = decodeURIComponent(req.params.id || '');
    const job = jobs.get(id);
    if (!job) return res.status(404).json({ ok: false, error: 'المهمة غير موجودة.' });
    if (['done', 'error', 'canceled'].includes(job.status)) {
      return res.json({ ok: true, job: publicJob(job) });
    }
    job.cancelRequested = true;
    job.stage = 'جارٍ الإلغاء...';
    if (job.status === 'queued') {
      const idx = queue.indexOf(job.id);
      if (idx >= 0) queue.splice(idx, 1);
      finalizeClassicJob(job, 'canceled', 'تم إلغاء التنزيل.', null);
    } else if (job.proc) {
      try {
        job.proc.kill('SIGTERM');
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          if (job.proc && !job.proc.killed) job.proc.kill('SIGKILL');
        } catch {
          // ignore
        }
      }, 2500);
    }
    emitSnapshot();
    return res.json({ ok: true, job: publicJob(job) });
  });

  app.get('/api/munazzil/state', (_req: Request, res: Response) => {
    res.json(buildSnapshot());
  });

  app.get('/api/munazzil/events', (req: Request, res: Response) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 2000\n');
    res.write(`data: ${JSON.stringify(buildSnapshot())}\n\n`);
    sseClients.add(res);
    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        sseClients.delete(res);
      }
    }, 15000);
    const cleanup = () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    };
    req.on('close', cleanup);
    req.on('aborted', cleanup);
    res.on('close', cleanup);
  });

  app.get('/api/munazzil/config', (_req: Request, res: Response) => {
    res.json({ ok: true, ...loadConfig(), hasCookiesFile: hasCookiesFile() });
  });

  app.post('/api/munazzil/config', (req: Request, res: Response) => {
    const cur = loadConfig();
    const next: ClassicConfig = {
      downloadDir: cur.downloadDir,
      browser: req.body?.browser !== undefined ? normalizeBrowser(req.body.browser) : cur.browser,
    };

    if (typeof req.body?.downloadDir === 'string' && req.body.downloadDir.trim()) {
      const candidate = path.resolve(req.body.downloadDir.trim());
      if (
        process.platform !== 'win32' &&
        candidate !== path.resolve(DEFAULT_DOWNLOAD_DIR) &&
        !isPathInsideDir(DEFAULT_DOWNLOAD_DIR, candidate)
      ) {
        return res.status(400).json({
          ok: false,
          error: 'على الخادم السحابي يجب أن يكون مجلد الحفظ داخل مجلد التنزيلات المخصص للتطبيق.',
        });
      }
      try {
        if (!fs.existsSync(candidate)) fs.mkdirSync(candidate, { recursive: true });
        if (fs.statSync(candidate).isDirectory()) {
          next.downloadDir = candidate;
        }
      } catch {
        return res.status(400).json({ ok: false, error: 'تعذّر الوصول إلى مجلد الحفظ المحدد.' });
      }
    }

    saveConfig(next);

    if (req.body?.clearCookies === true) {
      try {
        if (fs.existsSync(COOKIES_FILE)) fs.unlinkSync(COOKIES_FILE);
      } catch {
        // ignore
      }
    } else if (typeof req.body?.cookiesText === 'string' && req.body.cookiesText.trim()) {
      const trimmed = req.body.cookiesText.trim();
      if (Buffer.byteLength(trimmed, 'utf8') > 512 * 1024) {
        return res.status(400).json({ ok: false, error: 'حجم ملف cookies.txt كبير جداً.' });
      }
      ensureSharedDownloaderDirs();
      try {
        fs.writeFileSync(COOKIES_FILE, trimmed + '\n', { encoding: 'utf8', mode: 0o600 });
      } catch {
        return res.status(500).json({ ok: false, error: 'تعذّر حفظ ملف cookies.txt.' });
      }
    }

    return res.json({ ok: true, ...next, hasCookiesFile: hasCookiesFile() });
  });

  app.get('/api/munazzil/history', (_req: Request, res: Response) => {
    res.json({ ok: true, history });
  });

  app.post('/api/munazzil/history/clear', (_req: Request, res: Response) => {
    history = [];
    saveHistory();
    emitSnapshot();
    res.json({ ok: true });
  });

  app.post('/api/munazzil/open', (req: Request, res: Response) => {
    if (process.platform !== 'win32' && process.platform !== 'darwin') {
      return res.json({ ok: true });
    }
    const cfg = loadConfig();
    const downloadDir = cfg.downloadDir || DEFAULT_DOWNLOAD_DIR;
    const reqPath = typeof req.body?.filePath === 'string' ? req.body.filePath.trim() : '';
    const target =
      reqPath && isPathInsideDir(downloadDir, reqPath) && fs.existsSync(reqPath)
        ? reqPath
        : downloadDir;
    try {
      if (process.platform === 'win32') {
        if (req.body?.select && fs.statSync(target).isFile()) {
          spawn('explorer.exe', ['/select,', target], { detached: true, stdio: 'ignore' }).unref();
        } else {
          const dir = fs.statSync(target).isDirectory() ? target : path.dirname(target);
          spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore' }).unref();
        }
      } else {
        spawn('open', [target], { detached: true, stdio: 'ignore' }).unref();
      }
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'تعذّر فتح المجلد.' });
    }
  });

  app.post('/api/munazzil/pick-folder', (_req: Request, res: Response) => {
    if (process.platform !== 'win32') {
      return res.json({
        ok: false,
        error: 'على السحابة يتم تنزيل الملفات تلقائياً إلى جهازك مباشرة عبر المتصفح.',
      });
    }
    const psScript = [
      'Add-Type -AssemblyName System.Windows.Forms | Out-Null',
      '$dlg = New-Object System.Windows.Forms.FolderBrowserDialog',
      "$dlg.Description = 'اختر مجلد حفظ التنزيلات'",
      '$dlg.ShowNewFolderButton = $true',
      "$dlg.RootFolder = 'MyComputer'",
      '$result = $dlg.ShowDialog()',
      'if ($result -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dlg.SelectedPath }',
    ].join('; ');
    const child = spawn('powershell.exe', ['-NoProfile', '-STA', '-Command', psScript], {
      windowsHide: true,
    });
    let out = '';
    child.stdout.on('data', (d) => {
      out += d.toString();
    });
    child.on('error', () => {
      res.json({ ok: false, error: 'تعذّر فتح نافذة اختيار المجلد.' });
    });
    child.on('close', (code) => {
      const selected = out.trim().split(/\r?\n/).map((s) => s.trim()).filter(Boolean).pop() || '';
      if (code === 0 && selected) res.json({ ok: true, path: selected });
      else res.json({ ok: true, path: null, canceled: true });
    });
  });

  app.post('/api/munazzil/update', async (_req: Request, res: Response) => {
    const result = await ensureYtdlpInstalled(true);
    if (!result.ok) {
      return res.json({ ok: false, error: result.error });
    }
    return res.json({
      ok: true,
      ytdlpVersion: result.version || 'updated',
      message: result.version ? `تم تحديث المحرك إلى الإصدار ${result.version}.` : 'تم تحديث المحرك بنجاح.',
    });
  });

  app.get('/api/munazzil/files/:id', (req: Request, res: Response) => {
    const filePath = findDownloadFileById(req.params.id || '');
    const cfg = loadConfig();
    if (
      !filePath ||
      (!isPathInsideDir(cfg.downloadDir || DEFAULT_DOWNLOAD_DIR, filePath) &&
        !isPathInsideDir(DEFAULT_DOWNLOAD_DIR, filePath))
    ) {
      return res.status(404).json({ ok: false, error: 'الملف غير موجود أو انتهت صلاحيته.' });
    }
    const fileName = path.basename(filePath);
    const asciiFallback = fileName.replace(/[^\x20-\x7E]/g, '_') || 'video.mp4';
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
    );
    return res.sendFile(path.resolve(filePath));
  });
}
