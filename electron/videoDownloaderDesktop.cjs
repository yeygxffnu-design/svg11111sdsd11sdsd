'use strict';
const fs = require('fs');
const https = require('https');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

module.exports = function createDesktopVideoDownloaderHandler(ctx) {
  const {
    app,
    dialog,
    shell,
    MIME_TYPES,
    desktopVlDataDir,
    desktopVlFetch,
    desktopVlJson,
    desktopVlServeMediaFile,
    getMainWindow,
  } = ctx;

// =========================================================================
// Desktop Video Downloader + Munazzil Classic Runtime (app:// protocol)
// =========================================================================
const DESKTOP_VD_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const DESKTOP_VD_ALLOWED_AUDIO = new Set(['mp3', 'm4a', 'opus', 'wav']);
const DESKTOP_VD_ALLOWED_BROWSERS = new Set(['chrome', 'edge', 'firefox', 'brave', 'opera', 'safari', 'chromium', 'vivaldi', 'none', '']);
const DESKTOP_VD_MAX_BYTES = 1024 * 1024 * 1024;
const DESKTOP_VD_HTML_CAP = 3 * 1024 * 1024;
const DESKTOP_VD_CACHE_TTL = 15 * 60 * 1000;

const desktopVdDns = require('dns');
const desktopVdHttp = require('http');
const desktopVdOs = require('os');
const desktopVdZlib = require('zlib');

function desktopVdDataRoot() {
  const dir = path.join(desktopVlDataDir(), 'video-downloader');
  try { fs.mkdirSync(dir, { recursive: true }); } catch {}
  return dir;
}

function desktopVdMunazzilRoot() {
  const dir = path.join(desktopVlDataDir(), 'munazzil-classic');
  try { fs.mkdirSync(dir, { recursive: true }); } catch {}
  return dir;
}

function desktopVdEnsureDirs() {
  const root = desktopVdDataRoot();
  const mRoot = desktopVdMunazzilRoot();
  for (const d of [
    root,
    path.join(root, 'bin'),
    path.join(root, 'downloads'),
    mRoot,
    path.join(mRoot, 'tmp'),
    path.join(mRoot, 'downloads'),
  ]) {
    try { fs.mkdirSync(d, { recursive: true }); } catch {}
  }
}

function desktopVdIsInsideDir(baseDir, candidate) {
  const b = path.resolve(baseDir);
  const c = path.resolve(candidate);
  if (process.platform === 'win32') {
    return c.toLowerCase().startsWith(b.toLowerCase() + path.sep);
  }
  return c.startsWith(b + path.sep);
}

function desktopVdFindOnPath(names) {
  const envPath = process.env.PATH || '';
  const dirs = envPath.split(path.delimiter).filter(Boolean);
  if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || '';
    const userProf = desktopVdOs.homedir() || '';
    dirs.push(
      'C:\\ffmpeg\\bin',
      'C:\\ProgramData\\chocolatey\\bin',
      path.join(localApp, 'Microsoft', 'WinGet', 'Links'),
      path.join(userProf, 'scoop', 'shims')
    );
  }
  for (const n of names) {
    for (const dir of dirs) {
      const full = path.join(dir, n);
      try {
        if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
      } catch {}
    }
  }
  return null;
}

function desktopVdResolveFfmpeg() {
  const execDir = path.dirname(process.execPath);
  const appRoot = path.join(__dirname, '..');
  const candidates = [
    process.env.FFMPEG_PATH,
    path.join(desktopVdDataRoot(), 'bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'),
    path.join(execDir, 'ffmpeg.exe'),
    path.join(execDir, 'resources', 'ffmpeg.exe'),
    path.join(execDir, 'resources', 'tools', 'ffmpeg.exe'),
    path.join(process.resourcesPath || '', 'ffmpeg.exe'),
    path.join(process.resourcesPath || '', 'tools', 'ffmpeg.exe'),
    path.join(appRoot, 'tools', 'ffmpeg.exe'),
    path.join(appRoot, 'ffmpeg.exe'),
  ].filter(Boolean);
  for (const c of candidates) {
    try { if (fs.existsSync(c) && fs.statSync(c).isFile()) return c; } catch {}
  }
  return desktopVdFindOnPath(process.platform === 'win32' ? ['ffmpeg.exe', 'ffmpeg'] : ['ffmpeg']);
}

function desktopVdResolveFfprobe() {
  const execDir = path.dirname(process.execPath);
  const appRoot = path.join(__dirname, '..');
  const candidates = [
    process.env.FFPROBE_PATH,
    path.join(desktopVdDataRoot(), 'bin', process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe'),
    path.join(execDir, 'ffprobe.exe'),
    path.join(execDir, 'resources', 'ffprobe.exe'),
    path.join(execDir, 'resources', 'tools', 'ffprobe.exe'),
    path.join(process.resourcesPath || '', 'ffprobe.exe'),
    path.join(process.resourcesPath || '', 'tools', 'ffprobe.exe'),
    path.join(appRoot, 'tools', 'ffprobe.exe'),
  ].filter(Boolean);
  for (const c of candidates) {
    try { if (fs.existsSync(c) && fs.statSync(c).isFile()) return c; } catch {}
  }
  return desktopVdFindOnPath(process.platform === 'win32' ? ['ffprobe.exe', 'ffprobe'] : ['ffprobe']);
}

function desktopVdManagedYtdlpPath() {
  return path.join(desktopVdDataRoot(), 'bin', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
}

function desktopVdResolveYtdlp() {
  const execDir = path.dirname(process.execPath);
  const appRoot = path.join(__dirname, '..');
  const binName = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
  const candidates = [
    desktopVdManagedYtdlpPath(),
    path.join(process.resourcesPath || '', 'tools', binName),
    path.join(process.resourcesPath || '', binName),
    path.join(execDir, binName),
    path.join(execDir, 'resources', 'tools', binName),
    path.join(appRoot, 'tools', binName),
    path.join(appRoot, 'VideoDownloader', 'tools', binName),
  ].filter(Boolean);
  for (const c of candidates) {
    try { if (fs.existsSync(c) && fs.statSync(c).isFile()) return c; } catch {}
  }
  return desktopVdFindOnPath(process.platform === 'win32' ? ['yt-dlp.exe', 'yt-dlp'] : ['yt-dlp']);
}

let desktopVdYtdlpVersion = '';
let desktopVdInstallPromise = null;

function desktopVdReadYtdlpVersion(binPath) {
  return new Promise((resolve) => {
    try {
      const child = spawn(binPath, ['--version'], { shell: false, windowsHide: true });
      let out = '';
      const t = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} resolve(''); }, 6000);
      child.stdout.on('data', (d) => { out += d.toString('utf8'); });
      child.on('error', () => { clearTimeout(t); resolve(''); });
      child.on('close', () => {
        clearTimeout(t);
        const v = out.trim().split(/\r?\n/)[0] || '';
        if (v) desktopVdYtdlpVersion = v;
        resolve(v);
      });
    } catch { resolve(''); }
  });
}

function desktopVdDownloadGithubBin(urlStr, destPath, depth) {
  const d = depth || 0;
  return new Promise((resolve, reject) => {
    if (d > 6) return reject(new Error('Too many redirects downloading yt-dlp'));
    let parsed;
    try { parsed = new URL(urlStr); } catch { return reject(new Error('Invalid URL')); }
    const h = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:' || (h !== 'github.com' && h !== 'objects.githubusercontent.com' && h !== 'release-assets.githubusercontent.com')) {
      return reject(new Error('Untrusted host for yt-dlp'));
    }
    const req = https.get(parsed, { headers: { 'User-Agent': 'MotionTools-VideoDownloader/1.0', Accept: 'application/octet-stream' }, timeout: 45000 }, (res) => {
      const st = res.statusCode || 0;
      if (st >= 300 && st < 400 && res.headers.location) {
        res.resume();
        const next = new URL(res.headers.location, parsed).toString();
        desktopVdDownloadGithubBin(next, destPath, d + 1).then(resolve, reject);
        return;
      }
      if (st !== 200) { res.resume(); return reject(new Error('HTTP ' + st)); }
      const tmp = destPath + '.tmp_' + Date.now();
      const ws = fs.createWriteStream(tmp);
      res.pipe(ws);
      ws.on('finish', () => {
        ws.close(() => {
          try {
            fs.renameSync(tmp, destPath);
            if (process.platform !== 'win32') fs.chmodSync(destPath, 0o755);
            resolve();
          } catch (e) { reject(e); }
        });
      });
      ws.on('error', (e) => { try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {} reject(e); });
    });
    req.on('timeout', () => req.destroy(new Error('yt-dlp download timed out')));
    req.on('error', reject);
  });
}

async function desktopVdEnsureYtdlp(force) {
  desktopVdEnsureDirs();
  if (!force) {
    const existing = desktopVdResolveYtdlp();
    if (existing) {
      const ver = desktopVdYtdlpVersion || (await desktopVdReadYtdlpVersion(existing));
      return { ok: true, binPath: existing, version: ver || 'installed' };
    }
  }
  if (desktopVdInstallPromise) {
    const r = await desktopVdInstallPromise;
    return Object.assign({}, r, { binPath: desktopVdResolveYtdlp() || undefined });
  }
  desktopVdInstallPromise = (async () => {
    try {
      const target = desktopVdManagedYtdlpPath();
      const asset = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
      await desktopVdDownloadGithubBin('https://github.com/yt-dlp/yt-dlp/releases/latest/download/' + asset, target, 0);
      const ver = await desktopVdReadYtdlpVersion(target);
      if (!ver) return { ok: false, error: 'تعذّر تشغيل yt-dlp بعد التنزيل.' };
      return { ok: true, version: ver };
    } catch (e) {
      return { ok: false, error: (e && e.message) || 'تعذّر تنزيل محرك yt-dlp تلقائياً.' };
    } finally {
      desktopVdInstallPromise = null;
    }
  })();
  const res = await desktopVdInstallPromise;
  return Object.assign({}, res, { binPath: desktopVdResolveYtdlp() || undefined });
}

function desktopVdExtractFirstUrl(raw) {
  const cleaned = String(raw || '').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '');
  const m = cleaned.match(/https?:\/\/[^\s<>"'\x60]+/i);
  if (!m) return '';
  let u = m[0].replace(/[)\]}>.,;!؟،]+$/u, '');
  try {
    const parsed = new URL(u);
    const h = parsed.hostname.toLowerCase();
    if (h === 'l.facebook.com' || h === 'lm.facebook.com' || h === 'l.instagram.com') {
      const up = parsed.searchParams.get('u');
      if (up && /^https?:\/\//i.test(up)) u = up;
    } else if ((h === 'www.google.com' || h === 'google.com') && parsed.pathname === '/url') {
      const qp = parsed.searchParams.get('q') || parsed.searchParams.get('url');
      if (qp && /^https?:\/\//i.test(qp)) u = qp;
    }
  } catch {}
  return u;
}

function desktopVdIsPrivateIp(ip) {
  const s = String(ip || '').trim().toLowerCase();
  if (!s) return true;
  if (s === '::1' || s === '::' || s.startsWith('fe80:') || s.startsWith('fc') || s.startsWith('fd')) return true;
  if (s.startsWith('::ffff:')) return desktopVdIsPrivateIp(s.slice(7));
  const m = s.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const a = +m[1], b = +m[2];
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function desktopVdIsBlockedHost(host) {
  const h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (/^\d+$/.test(h)) return true;
  return desktopVdIsPrivateIp(h);
}

async function desktopVdValidatePublicUrl(raw) {
  const trimmed = desktopVdExtractFirstUrl(raw);
  if (!trimmed) return { ok: false, error: 'يرجى لصق رابط فيديو صالح أولاً.' };
  let parsed;
  try { parsed = new URL(trimmed); } catch { return { ok: false, error: 'صيغة الرابط غير صحيحة.' }; }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'يُسمح بروابط http/https العامة فقط.' };
  }
  if (desktopVdIsBlockedHost(parsed.hostname)) {
    return { ok: false, error: 'لا يُسمح بالوصول إلى عناوين الشبكة الداخلية أو المحلية.' };
  }
  try {
    const recs = await desktopVdDns.promises.lookup(parsed.hostname, { all: true });
    if (!recs || !recs.length) return { ok: false, error: 'تعذّر العثور على خادم الرابط (DNS).' };
    for (const r of recs) {
      if (desktopVdIsPrivateIp(r.address)) return { ok: false, error: 'لا يُسمح بالوصول إلى عناوين الشبكة الخاصة.' };
    }
  } catch {
    return { ok: false, error: 'تعذّر التحقق من نطاق الرابط. تأكد من الاتصال بالإنترنت وصحة الرابط.' };
  }
  return { ok: true, url: parsed.toString() };
}

function desktopVdSafeFileName(title, ext) {
  const base = String(title || 'video')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .trim()
    .slice(0, 110) || 'video';
  const cleanExt = String(ext || 'mp4').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp4';
  return base + '.' + cleanExt;
}

function desktopVdDetectDirectExt(urlStr) {
  try {
    const ext = path.extname(new URL(urlStr).pathname).toLowerCase().replace('.', '');
    if (['mp4', 'webm', 'mov', 'm4v', 'mp3', 'm4a', 'wav', 'ogg', 'opus'].includes(ext)) return ext;
  } catch {}
  return null;
}

function desktopVdDetectBrowsers() {
  const home = desktopVdOs.homedir();
  const localApp = process.env.LOCALAPPDATA || '';
  const appData = process.env.APPDATA || '';
  const list = process.platform === 'win32'
    ? [
        { b: 'chrome', p: [path.join(localApp, 'Google', 'Chrome', 'User Data')] },
        { b: 'edge', p: [path.join(localApp, 'Microsoft', 'Edge', 'User Data')] },
        { b: 'brave', p: [path.join(localApp, 'BraveSoftware', 'Brave-Browser', 'User Data')] },
        { b: 'firefox', p: [path.join(appData, 'Mozilla', 'Firefox', 'Profiles')] },
        { b: 'opera', p: [path.join(appData, 'Opera Software', 'Opera Stable')] },
      ]
    : [
        { b: 'chrome', p: [path.join(home, '.config', 'google-chrome')] },
        { b: 'firefox', p: [path.join(home, '.mozilla', 'firefox')] },
        { b: 'edge', p: [path.join(home, '.config', 'microsoft-edge')] },
      ];
  return list.filter((it) => it.p.some((p) => p && fs.existsSync(p))).map((it) => it.b);
}

function desktopVdCookiesPath() {
  return path.join(desktopVdDataRoot(), 'cookies.txt');
}

function desktopVdHasCookiesFile() {
  const p = desktopVdCookiesPath();
  try { return fs.existsSync(p) && fs.statSync(p).size > 0; } catch { return false; }
}

function desktopVdBuildBaseArgs(browser) {
  const args = [
    '--no-warnings', '--no-playlist', '--no-check-certificates',
    '--force-ipv4', '--geo-bypass',
    '--user-agent', DESKTOP_VD_UA, '--socket-timeout', '25',
  ];
  const installed = desktopVdDetectBrowsers();
  if (browser && browser !== 'none' && installed.includes(browser)) {
    args.push('--cookies-from-browser', browser);
  } else if (desktopVdHasCookiesFile()) {
    args.push('--cookies', desktopVdCookiesPath());
  }
  return args;
}

function desktopVdIsAuthErr(stderr) {
  const l = String(stderr || '').toLowerCase();
  return l.includes('sign in') || l.includes('not a bot') || l.includes('login') || l.includes('cookies') || l.includes('403') || l.includes('429');
}

function desktopVdFriendlyError(stderr) {
  const l = String(stderr || '').toLowerCase();
  if (l.includes('drm') || l.includes('protected')) return 'هذا المحتوى محمي بحقوق DRM ولا يمكن تنزيله.';
  if (l.includes('sign in') || l.includes('login') || l.includes('cookies') || l.includes('private') || l.includes('not a bot')) {
    return 'المنصة تطلب تسجيل الدخول أو التحقق من الكوكيز لهذا الرابط. اختر متصفحك من الإعدادات أو ارفع ملف cookies.txt.';
  }
  if (l.includes('429') || l.includes('403')) return 'المنصة تفرض حدّاً مؤقتاً للطلبات. أعد المحاولة بعد قليل.';
  if (l.includes('unsupported url')) return 'لم يُعثر على فيديو مباشر داخل هذا الرابط.';
  const clean = String(stderr || '').split(/\r?\n/).map((s) => s.trim()).filter((s) => /^error:/i.test(s)).pop();
  return clean ? clean.replace(/^error:\s*/i, '') : 'تعذّر معالجة الرابط. تأكد من صحة الرابط وأنه متاح.';
}

async function desktopVdResolveFinalUrl(urlStr, depth) {
  const d = depth || 0;
  if (d > 6) return urlStr;
  const chk = await desktopVdValidatePublicUrl(urlStr);
  if (!chk.ok || !chk.url) return urlStr;
  return new Promise((resolve) => {
    const cli = chk.url.startsWith('https:') ? https : desktopVdHttp;
    const req = cli.get(chk.url, { headers: { 'User-Agent': DESKTOP_VD_UA, Accept: '*/*' }, timeout: 8000 }, (res) => {
      const st = res.statusCode || 0;
      const loc = res.headers.location;
      res.destroy();
      if (st >= 300 && st < 400 && loc) {
        try {
          const next = new URL(loc, chk.url).toString();
          const pn = new URL(next);
          const pl = pn.pathname.toLowerCase();
          if (pl.includes('/login') || pl.includes('/signin') || pn.searchParams.has('auth_gate')) {
            return resolve(chk.url.replace(/\/sent\/(\?.*)?$/i, '/'));
          }
          desktopVdResolveFinalUrl(next, d + 1).then(resolve);
          return;
        } catch {}
      }
      resolve(chk.url);
    });
    req.on('timeout', () => { req.destroy(); resolve(chk.url); });
    req.on('error', () => resolve(chk.url));
  });
}

function desktopVdUnescapeJsonUrl(raw) {
  return String(raw || '').replace(/&amp;/g, '&').replace(/\\u002F/gi, '/').replace(/\\u0026/gi, '&').replace(/\\\//g, '/').trim();
}

function desktopVdExtractMeta(html, attr, keyPat) {
  const rxA = new RegExp('<meta[^>]+' + attr + '=["\'](?:' + keyPat + ')["\'][^>]+content=["\']([^"\']+)["\']', 'i');
  const rxB = new RegExp('<meta[^>]+content=["\']([^"\']+)["\'][^>]+' + attr + '=["\'](?:' + keyPat + ')["\']', 'i');
  const mA = html.match(rxA);
  const mB = html.match(rxB);
  return ((mA && mA[1]) || (mB && mB[1]) || '').trim();
}

async function desktopVdExtractEmbeddedHtml(pageUrl, depth, customUa) {
  const d = depth || 0;
  if (d > 5) return null;
  const chk = await desktopVdValidatePublicUrl(pageUrl);
  if (!chk.ok || !chk.url) return null;
  return new Promise((resolve) => {
    const cli = chk.url.startsWith('https:') ? https : desktopVdHttp;
    const req = cli.get(chk.url, {
      headers: { 'User-Agent': customUa || DESKTOP_VD_UA, Accept: 'text/html,application/xhtml+xml,video/*,*/*;q=0.8', 'Accept-Encoding': 'gzip, deflate, br' },
      timeout: 14000,
    }, (res) => {
      const st = res.statusCode || 0;
      if (st >= 300 && st < 400 && res.headers.location) {
        res.resume();
        try {
          const next = new URL(res.headers.location, chk.url).toString();
          desktopVdExtractEmbeddedHtml(next, d + 1, customUa).then(resolve);
        } catch { resolve(null); }
        return;
      }
      if (st !== 200) { res.resume(); return resolve(null); }
      const ct = String(res.headers['content-type'] || '').toLowerCase();
      if (ct.startsWith('video/') || ct.startsWith('audio/')) {
        res.resume();
        return resolve({ mediaUrl: chk.url, title: 'Video', thumbnail: '', ext: ct.includes('webm') ? 'webm' : 'mp4', isPlaylistStream: false });
      }
      const enc = String(res.headers['content-encoding'] || '').toLowerCase();
      let stream = res;
      if (enc.includes('gzip')) stream = res.pipe(desktopVdZlib.createGunzip());
      else if (enc.includes('br')) stream = res.pipe(desktopVdZlib.createBrotliDecompress());
      else if (enc.includes('deflate')) stream = res.pipe(desktopVdZlib.createInflate());
      const chunks = [];
      let total = 0;
      stream.on('error', () => resolve(null));
      stream.on('data', (c) => { total += c.length; if (total <= DESKTOP_VD_HTML_CAP) chunks.push(c); });
      stream.on('end', async () => {
        try {
          const html = Buffer.concat(chunks).toString('utf8');
          const metaTitles = [
            desktopVdExtractMeta(html, 'property', 'og:title'),
            desktopVdExtractMeta(html, 'name', 'twitter:title'),
            (html.match(/<title[^>]*>([^<]+)<\/title>/i) || [])[1] || '',
          ];
          const rawTitle = metaTitles.find((t) => t && !/^[.\s\-_|]+$/.test(t.trim())) || 'Video';
          const title = rawTitle.replace(/\s+/g, ' ').trim().slice(0, 120) || 'Video';
          const thumb = desktopVdExtractMeta(html, 'property', 'og:image') || desktopVdExtractMeta(html, 'name', 'twitter:image') || '';
          const rawCands = [
            desktopVdExtractMeta(html, 'property', 'og:video:secure_url'),
            desktopVdExtractMeta(html, 'property', 'og:video:url'),
            desktopVdExtractMeta(html, 'property', 'og:video'),
            desktopVdExtractMeta(html, 'name', 'twitter:player:stream'),
          ].filter(Boolean);
          const rxs = [
            /"(?:playable_url_quality_hd|browser_native_hd_url|hd_src|playable_url|browser_native_sd_url|sd_src|video_url|mp4_url|contentUrl|playAddr|downloadAddr|fallback_url)"\s*:\s*"(https?:[^"]+)"/gi,
            /"url"\s*:\s*"(https?:(?:\\\/|\/){2}[^"]+\.(?:mp4|webm|mov|m3u8)(?:\?[^"]*)?)"/gi,
            /<(?:video|source)[^>]+src=["']([^"']+\.(?:mp4|webm|mov|m4v|m3u8)[^"']*)["']/gi,
            /["'](https?:(?:\\\/|\/){2}[^"'\s\\<>]+\.(?:mp4|webm|mov)(?:\?[^"'\s<>]*)?)["']/gi,
            /["'](https?:(?:\\\/|\/){2}[^"'\s\\<>]+\.m3u8(?:\?[^"'\s<>]*)?)["']/gi,
          ];
          for (const rx of rxs) {
            let m, cnt = 0;
            while ((m = rx.exec(html)) !== null && cnt < 60) { cnt++; if (m[1]) rawCands.push(m[1]); }
          }
          const mp4s = [], hls = [], seen = new Set();
          for (const c of rawCands) {
            const u = desktopVdUnescapeJsonUrl(c);
            if (!u) continue;
            try {
              const abs = new URL(u, chk.url).toString();
              if (seen.has(abs) || /\.(?:js|css|svg|png|jpe?g|gif|webp|ico|woff2?|ttf|json)$/i.test(new URL(abs).pathname)) continue;
              seen.add(abs);
              const mc = await desktopVdValidatePublicUrl(abs);
              if (!mc.ok || !mc.url) continue;
              if (/\.m3u8(?:$|\?)/i.test(mc.url)) hls.push(mc.url);
              else mp4s.push({ url: mc.url, ext: desktopVdDetectDirectExt(mc.url) || 'mp4' });
            } catch {}
          }
          if (mp4s.length) return resolve({ mediaUrl: mp4s[0].url, ext: mp4s[0].ext, title, thumbnail: thumb, isPlaylistStream: false });
          if (hls.length) return resolve({ mediaUrl: hls[0], ext: 'mp4', title, thumbnail: thumb, isPlaylistStream: true });
          const ifr = html.match(/<iframe[^>]+src=["'](https?:\/\/(?:www\.)?(?:youtube\.com\/embed\/|player\.vimeo\.com\/video\/|dailymotion\.com\/embed\/|streamable\.com\/|tiktok\.com\/embed\/)[^"']+)["']/i);
          if (ifr && ifr[1]) {
            const ec = await desktopVdValidatePublicUrl(desktopVdUnescapeJsonUrl(ifr[1]));
            if (ec.ok && ec.url) return resolve({ embedUrl: ec.url, title, thumbnail: thumb, ext: 'mp4' });
          }
          resolve(null);
        } catch { resolve(null); }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
  });
}

async function desktopVdFetchJson(urlStr) {
  const chk = await desktopVdValidatePublicUrl(urlStr);
  if (!chk.ok || !chk.url) return null;
  try {
    const res = await desktopVlFetch(chk.url, { method: 'GET', headers: { 'User-Agent': DESKTOP_VD_UA, Accept: 'application/json' } }, 9000);
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

async function desktopVdTryZeroCookieResolver(urlStr) {
  let parsed;
  try { parsed = new URL(urlStr); } catch { return null; }
  const host = parsed.hostname.toLowerCase();

  if (host === 'x.com' || host.endsWith('.x.com') || host === 'twitter.com' || host.endsWith('.twitter.com')) {
    const idm = parsed.pathname.match(/\/status\/(\d+)/i);
    if (idm && idm[1]) {
      const fx = await desktopVdFetchJson('https://api.fxtwitter.com/status/' + idm[1]);
      const v = fx && fx.tweet && fx.tweet.media && fx.tweet.media.videos && fx.tweet.media.videos[0];
      if (v && v.url) {
        const mc = await desktopVdValidatePublicUrl(v.url);
        if (mc.ok && mc.url) {
          return { mediaUrl: mc.url, title: String((fx.tweet && fx.tweet.text) || ('X Video ' + idm[1])).slice(0, 120), uploader: 'X', thumbnail: v.thumbnail_url || '', durationSec: Number(v.duration || 0), extractor: 'X / Twitter', ext: 'mp4' };
        }
      }
      const vx = await desktopVdFetchJson('https://api.vxtwitter.com/Twitter/status/' + idm[1]);
      const vm = vx && Array.isArray(vx.media_extended) && vx.media_extended.find((m) => m && (m.type === 'video' || m.type === 'gif'));
      if (vm && vm.url) {
        const mc = await desktopVdValidatePublicUrl(vm.url);
        if (mc.ok && mc.url) {
          return { mediaUrl: mc.url, title: String(vx.text || ('X Video ' + idm[1])).slice(0, 120), uploader: 'X', thumbnail: vm.thumbnail_url || '', durationSec: 0, extractor: 'X / Twitter', ext: 'mp4' };
        }
      }
    }
  }

  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    const tik = await desktopVdFetchJson('https://www.tikwm.com/api/?url=' + encodeURIComponent(urlStr) + '&hd=1');
    const d = tik && tik.data;
    const rawVid = d && (d.hdplay || d.play || d.wmplay);
    if (tik && tik.code === 0 && typeof rawVid === 'string') {
      const vc = await desktopVdValidatePublicUrl(rawVid);
      if (vc.ok && vc.url) {
        let aud;
        if (typeof d.music === 'string' && /^https?:\/\//i.test(d.music)) {
          const ac = await desktopVdValidatePublicUrl(d.music);
          if (ac.ok && ac.url) aud = ac.url;
        }
        return { mediaUrl: vc.url, audioUrl: aud, title: String(d.title || 'TikTok Video').slice(0, 120), uploader: (d.author && (d.author.nickname || d.author.unique_id)) || 'TikTok', thumbnail: d.cover || '', durationSec: Number(d.duration || 0), extractor: 'TikTok', ext: 'mp4' };
      }
    }
  }

  if (host === 'instagram.com' || host.endsWith('.instagram.com')) {
    const igm = parsed.pathname.match(/\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i);
    if (igm && igm[2]) {
      const kind = igm[1].toLowerCase() === 'p' ? 'p' : 'reel';
      const ex = await desktopVdExtractEmbeddedHtml('https://www.instagram.com/' + kind + '/' + igm[2] + '/embed/captioned/', 0);
      if (ex && ex.mediaUrl) return Object.assign({}, ex, { uploader: 'Instagram', extractor: 'Instagram', durationSec: 0 });
    }
  }

  if (host === 'facebook.com' || host.endsWith('.facebook.com') || host === 'fb.watch') {
    const mob = urlStr.replace(/^https?:\/\/(?:www\.|web\.)?facebook\.com/i, 'https://m.facebook.com');
    const ex = await desktopVdExtractEmbeddedHtml(mob, 0);
    if (ex && ex.mediaUrl) return Object.assign({}, ex, { uploader: 'Facebook', extractor: 'Facebook', durationSec: 0 });
  }

  if (host === 'reddit.com' || host.endsWith('.reddit.com')) {
    const rj = await desktopVdFetchJson('https://www.reddit.com' + parsed.pathname.replace(/\/$/, '') + '.json');
    const p = Array.isArray(rj) && rj[0] && rj[0].data && rj[0].data.children && rj[0].data.children[0] && rj[0].data.children[0].data;
    const rv = p && p.secure_media && p.secure_media.reddit_video && p.secure_media.reddit_video.fallback_url;
    if (typeof rv === 'string') {
      const vc = await desktopVdValidatePublicUrl(rv.replace(/&amp;/g, '&'));
      if (vc.ok && vc.url) return { mediaUrl: vc.url, title: String(p.title || 'Reddit Video').slice(0, 120), uploader: String(p.author || 'Reddit'), thumbnail: '', durationSec: Number(p.secure_media.reddit_video.duration || 0), extractor: 'Reddit', ext: 'mp4' };
    }
  }

  if (host === 'pinterest.com' || host.endsWith('.pinterest.com') || host === 'pin.it' || /^pinterest\.[a-z.]+$/i.test(host)) {
    const pm = parsed.pathname.match(/\/pin\/([^/]+)/i);
    const can = pm && pm[1] ? ('https://www.pinterest.com/pin/' + encodeURIComponent(pm[1]) + '/') : urlStr;
    let ex = await desktopVdExtractEmbeddedHtml(can, 0);
    if (!ex || !ex.mediaUrl) ex = await desktopVdExtractEmbeddedHtml(can, 0, 'WhatsApp/2.23.20.0 A');
    if (ex && ex.mediaUrl) return Object.assign({}, ex, { uploader: 'Pinterest', extractor: 'Pinterest', durationSec: 0 });
  }

  return null;
}

function desktopVdRunFfmpeg(ffmpegBin, args) {
  return new Promise((resolve, reject) => {
    const ch = spawn(ffmpegBin, args, { shell: false, windowsHide: true });
    let errTxt = '';
    const t = setTimeout(() => { try { ch.kill('SIGKILL'); } catch {} reject(new Error('استغرقت معالجة FFmpeg وقتاً طويلاً.')); }, 180000);
    ch.stderr.on('data', (d) => { errTxt += d.toString('utf8'); });
    ch.on('error', (e) => { clearTimeout(t); reject(e); });
    ch.on('close', (c) => {
      clearTimeout(t);
      if (c === 0) resolve();
      else reject(new Error(errTxt.split(/\r?\n/).filter(Boolean).pop() || 'فشلت معالجة FFmpeg.'));
    });
  });
}

function desktopVdProbeMedia(filePath) {
  const ffprobe = desktopVdResolveFfprobe();
  if (!ffprobe) return Promise.resolve({ ok: true, hasVideo: true, hasAudio: true, videoCodec: 'h264', audioCodec: 'aac' });
  return new Promise((resolve) => {
    const ch = spawn(ffprobe, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name', '-of', 'json', filePath], { shell: false, windowsHide: true });
    let out = '';
    const t = setTimeout(() => { try { ch.kill('SIGKILL'); } catch {} resolve({ ok: false, hasVideo: false, hasAudio: false, videoCodec: '', audioCodec: '' }); }, 10000);
    ch.stdout.on('data', (d) => { out += d.toString('utf8'); });
    ch.on('error', () => { clearTimeout(t); resolve({ ok: true, hasVideo: true, hasAudio: true, videoCodec: 'h264', audioCodec: 'aac' }); });
    ch.on('close', (c) => {
      clearTimeout(t);
      if (c !== 0 || !out.trim()) return resolve({ ok: false, hasVideo: false, hasAudio: false, videoCodec: '', audioCodec: '' });
      try {
        const j = JSON.parse(out);
        const s = Array.isArray(j.streams) ? j.streams : [];
        const vs = s.find((x) => x.codec_type === 'video');
        const as = s.find((x) => x.codec_type === 'audio');
        resolve({ ok: Boolean(vs || as), hasVideo: Boolean(vs), hasAudio: Boolean(as), videoCodec: String((vs && vs.codec_name) || '').toLowerCase(), audioCodec: String((as && as.codec_name) || '').toLowerCase() });
      } catch { resolve({ ok: false, hasVideo: false, hasAudio: false, videoCodec: '', audioCodec: '' }); }
    });
  });
}

async function desktopVdDownloadHls(ffmpegBin, hlsUrl, destPath) {
  const chk = await desktopVdValidatePublicUrl(hlsUrl);
  if (!chk.ok || !chk.url) throw new Error(chk.error || 'رابط البث غير صالح.');
  const hdrs = 'User-Agent: ' + DESKTOP_VD_UA + '\r\nReferer: ' + new URL(chk.url).origin + '/\r\n';
  try {
    await desktopVdRunFfmpeg(ffmpegBin, ['-y', '-headers', hdrs, '-i', chk.url, '-c', 'copy', '-bsf:a', 'aac_adtstoasc', '-movflags', '+faststart', destPath]);
  } catch {
    await desktopVdRunFfmpeg(ffmpegBin, ['-y', '-headers', hdrs, '-i', chk.url, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', destPath]);
  }
  if (!fs.existsSync(destPath) || fs.statSync(destPath).size < 2048) throw new Error('تعذّر تنزيل البث وتحويله إلى MP4.');
}

async function desktopVdDownloadDirectOrHls(urlStr, destPath, onProgress, depth) {
  const d = depth || 0;
  if (d > 6) throw new Error('تجاوزت إعادة التوجيه الحد المسموح.');
  const chk = await desktopVdValidatePublicUrl(urlStr);
  if (!chk.ok || !chk.url) throw new Error(chk.error || 'رابط غير صالح.');
  if (/\.m3u8(?:$|\?)/i.test(chk.url)) {
    const ff = desktopVdResolveFfmpeg();
    if (!ff) throw new Error('هذا الرابط عبارة عن بث HLS (M3U8) ويتطلب FFmpeg لتنزيله.');
    await desktopVdDownloadHls(ff, chk.url, destPath);
    return;
  }
  let nextRedir = null, m3u8Detected = null;
  await new Promise((resolve, reject) => {
    const cli = chk.url.startsWith('https:') ? https : desktopVdHttp;
    const ref = new URL(chk.url).origin + '/';
    const req = cli.get(chk.url, { headers: { 'User-Agent': DESKTOP_VD_UA, Referer: ref, Accept: '*/*' }, timeout: 30000 }, (res) => {
      const st = res.statusCode || 0;
      if (st >= 300 && st < 400 && res.headers.location) {
        res.resume();
        try { nextRedir = new URL(res.headers.location, chk.url).toString(); } catch { return reject(new Error('رابط غير صالح.')); }
        return resolve();
      }
      if (st < 200 || st >= 300) { res.resume(); return reject(new Error('HTTP ' + st)); }
      const ct = String(res.headers['content-type'] || '').toLowerCase();
      if (ct.includes('mpegurl')) { res.resume(); m3u8Detected = chk.url; return resolve(); }
      if (ct.includes('text/html') || ct.includes('application/json')) { res.resume(); return reject(new Error('استجاب الخادم بصفحة ويب بدلاً من فيديو.')); }
      const total = Number(res.headers['content-length'] || 0) || 0;
      if (total > DESKTOP_VD_MAX_BYTES) { res.resume(); return reject(new Error('الحجم أكبر من 1GB.')); }
      let got = 0;
      const ws = fs.createWriteStream(destPath);
      res.on('data', (chunk) => {
        got += chunk.length;
        if (onProgress) onProgress(got, total);
      });
      res.pipe(ws);
      ws.on('finish', () => ws.close(resolve));
      ws.on('error', reject);
      res.on('error', reject);
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('انتهت مهلة الاتصال بالخادم.')); });
    req.on('error', reject);
  });
  if (m3u8Detected) {
    const ff = desktopVdResolveFfmpeg();
    if (!ff) throw new Error('يتطلب هذا البث أداة FFmpeg لتنزيله.');
    await desktopVdDownloadHls(ff, m3u8Detected, destPath);
    return;
  }
  if (nextRedir) return desktopVdDownloadDirectOrHls(nextRedir, destPath, onProgress, d + 1);
}

function desktopVdRunYtdlpJson(binPath, targetUrl, browser, extraArgs) {
  const args = ['--dump-single-json', '--skip-download', '--no-check-formats', '--flat-playlist']
    .concat(desktopVdBuildBaseArgs(browser))
    .concat(extraArgs || [])
    .concat(['-S', 'vcodec:h264,acodec:aac,ext:mp4:m4a', '--', targetUrl]);
  return new Promise((resolve) => {
    const ch = spawn(binPath, args, { shell: false, windowsHide: true });
    let stdout = '', stderr = '';
    const t = setTimeout(() => { try { ch.kill('SIGKILL'); } catch {} resolve({ ok: false, stderr: 'انتهت مهلة الفحص.' }); }, 45000);
    ch.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
    ch.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
    ch.on('error', (e) => { clearTimeout(t); resolve({ ok: false, stderr: e.message }); });
    ch.on('close', (code) => {
      clearTimeout(t);
      const lines = stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      for (let i = lines.length - 1; i >= 0; i--) {
        if (lines[i][0] === '{') {
          try { if (code === 0) return resolve({ ok: true, raw: JSON.parse(lines[i]), stderr }); } catch {}
        }
      }
      resolve({ ok: false, stderr });
    });
  });
}

function desktopVdRunYtdlpProcess(binPath, args, onLine) {
  let childRef = null;
  const promise = new Promise((resolve, reject) => {
    const ch = spawn(binPath, args, { shell: false, windowsHide: true });
    childRef = ch;
    let stderr = '', buf = '';
    const feed = (chunk) => {
      buf += chunk.toString('utf8');
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      for (const l of lines) if (onLine) onLine(l);
    };
    ch.stdout.on('data', feed);
    ch.stderr.on('data', (d) => { stderr += d.toString('utf8'); feed(d); });
    ch.on('error', reject);
    ch.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr || ('yt-dlp exit ' + code)));
    });
  });
  return { promise, kill: () => { try { if (childRef) childRef.kill('SIGTERM'); } catch {} } };
}

function desktopVdBuildQualities(raw, hasFfmpeg) {
  const opts = [{
    id: 'best', label: 'أعلى جودة متاحة تلقائياً (MP4 H.264)',
    sublabel: hasFfmpeg ? 'فيديو + صوت مدمجان بجودة عالية' : 'أفضل جودة بصيغة MP4',
    ext: 'mp4', formatSelector: hasFfmpeg ? 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best[ext=mp4]/best' : 'best[ext=mp4]/best',
  }];
  const formats = Array.isArray(raw && raw.formats) ? raw.formats : [];
  const heights = new Set();
  for (const f of formats) {
    const h = Number(f && f.height);
    if (Number.isFinite(h) && h >= 144 && h <= 4320 && f.vcodec && f.vcodec !== 'none') heights.add(h);
  }
  Array.from(heights).sort((a, b) => b - a).slice(0, 7).forEach((h) => {
    opts.push({
      id: 'h_' + h,
      label: h >= 2160 ? (h + 'p 4K') : (h + 'p HD'),
      sublabel: 'MP4 H.264 + AAC',
      ext: 'mp4',
      formatSelector: hasFfmpeg
        ? ('bestvideo[height<=' + h + '][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=' + h + ']+bestaudio/best[height<=' + h + '][ext=mp4]/best')
        : ('best[height<=' + h + '][ext=mp4]/best[height<=' + h + ']'),
    });
  });
  return opts;
}

function desktopVdAudioOptions() {
  return [
    { id: 'mp3', label: 'MP3 — جودة عالية (320kbps)', sublabel: 'متوافق مع كل الأجهزة', ext: 'mp3' },
    { id: 'm4a', label: 'M4A — صوت أصلي نقي (AAC)', sublabel: 'حجم أصغر وجودة ممتازة', ext: 'm4a' },
    { id: 'opus', label: 'OPUS — صوت مضغوط عالي النقاء', sublabel: 'أصغر حجم ممكن', ext: 'opus' },
    { id: 'wav', label: 'WAV — صوت غير مضغوط (مونتاج)', sublabel: 'مناسب لبرامج المونتاج والهدايا', ext: 'wav' },
  ];
}

async function desktopVdNormalizeFile(inputPath, mode, targetFmt, onStage) {
  if (!fs.existsSync(inputPath) || fs.statSync(inputPath).size < 2048) throw new Error('الملف المنزّل تالف أو فارغ.');
  const probe = await desktopVdProbeMedia(inputPath);
  if (!probe.ok) throw new Error('الملف الذي تم استلامه غير صالح للتشغيل.');
  const ff = desktopVdResolveFfmpeg();
  if (!ff) return inputPath;
  const dir = path.dirname(inputPath);
  const stem = path.basename(inputPath).replace(/\.[^.]+$/, '');
  const curExt = path.extname(inputPath).toLowerCase().replace('.', '');

  if (mode === 'audio') {
    const ext = targetFmt || 'mp3';
    if (!probe.hasVideo && curExt === ext) return inputPath;
    if (onStage) onStage();
    const outPath = path.join(dir, stem + '.' + ext);
    const tmpOut = path.join(dir, stem + '.normtmp.' + ext);
    const args = ext === 'm4a' ? ['-y', '-i', inputPath, '-vn', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', tmpOut]
      : ext === 'opus' ? ['-y', '-i', inputPath, '-vn', '-c:a', 'libopus', '-b:a', '128k', tmpOut]
      : ext === 'wav' ? ['-y', '-i', inputPath, '-vn', '-c:a', 'pcm_s16le', tmpOut]
      : ['-y', '-i', inputPath, '-vn', '-c:a', 'libmp3lame', '-q:a', '2', tmpOut];
    await desktopVdRunFfmpeg(ff, args);
    if (fs.existsSync(tmpOut) && fs.statSync(tmpOut).size > 512) {
      if (inputPath !== outPath && fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
      fs.renameSync(tmpOut, outPath);
      return outPath;
    }
    return inputPath;
  }

  const isH264 = probe.videoCodec === 'h264' || probe.videoCodec === 'avc1';
  const isAac = !probe.hasAudio || probe.audioCodec === 'aac' || probe.audioCodec === 'mp3';
  if (curExt === 'mp4' && isH264 && isAac) return inputPath;
  if (onStage) onStage();
  const outMp4 = path.join(dir, stem + '.mp4');
  const tmpMp4 = path.join(dir, stem + '.normtmp.mp4');
  await desktopVdRunFfmpeg(ff, [
    '-y', '-i', inputPath, '-map', '0:v:0', '-map', '0:a?',
    '-c:v', isH264 ? 'copy' : 'libx264',
    ...(isH264 ? [] : ['-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p']),
    ...(probe.hasAudio ? ['-c:a', isAac ? 'copy' : 'aac', '-b:a', '192k'] : ['-an']),
    '-movflags', '+faststart', tmpMp4,
  ]);
  if (fs.existsSync(tmpMp4) && fs.statSync(tmpMp4).size > 2048) {
    if (inputPath !== outMp4 && fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
    fs.renameSync(tmpMp4, outMp4);
    return outMp4;
  }
  return inputPath;
}

// ---------- State for Modern /api/video-downloader/* & Classic /api/munazzil/* ----------
const desktopVdCache = new Map();
const desktopVdJobs = new Map();
const desktopVdQueue = [];
const desktopVdSseClients = new Set();
let desktopVdHistory = [];
let desktopVdConfig = { browser: '', maxConcurrent: 2 };

const desktopMzJobs = new Map();
const desktopMzQueue = [];
const desktopMzSseClients = new Set();
let desktopMzHistory = [];
let desktopMzConfig = null;
let desktopMzActiveCount = 0;

function desktopVdLoadState() {
  desktopVdEnsureDirs();
  try {
    const cf = path.join(desktopVdDataRoot(), 'config.json');
    if (fs.existsSync(cf)) {
      const p = JSON.parse(fs.readFileSync(cf, 'utf8'));
      if (p && DESKTOP_VD_ALLOWED_BROWSERS.has(p.browser || '')) desktopVdConfig.browser = p.browser || '';
      if (p && p.maxConcurrent) desktopVdConfig.maxConcurrent = Math.max(1, Math.min(3, Number(p.maxConcurrent) || 2));
    }
  } catch {}
  try {
    const hf = path.join(desktopVdDataRoot(), 'history.json');
    if (fs.existsSync(hf)) {
      const arr = JSON.parse(fs.readFileSync(hf, 'utf8'));
      if (Array.isArray(arr)) desktopVdHistory = arr.slice(0, 120);
    }
  } catch { desktopVdHistory = []; }
}

function desktopVdSaveConfig() {
  try { fs.writeFileSync(path.join(desktopVdDataRoot(), 'config.json'), JSON.stringify(desktopVdConfig, null, 2), 'utf8'); } catch {}
}
function desktopVdSaveHistory() {
  try { fs.writeFileSync(path.join(desktopVdDataRoot(), 'history.json'), JSON.stringify(desktopVdHistory.slice(0, 120), null, 2), 'utf8'); } catch {}
}

function desktopVdSnapshot() {
  const jobs = Array.from(desktopVdJobs.values()).map((r) => r.job).sort((a, b) => b.createdAt - a.createdAt);
  return {
    ok: true,
    jobs,
    history: desktopVdHistory.map((h) => h.job),
    activeCount: jobs.filter((j) => j.status === 'downloading' || j.status === 'merging').length,
    queuedCount: jobs.filter((j) => j.status === 'queued').length,
  };
}

function desktopVdBroadcast() {
  if (!desktopVdSseClients.size) return;
  const msg = 'event: state\ndata: ' + JSON.stringify(desktopVdSnapshot()) + '\n\n';
  for (const send of Array.from(desktopVdSseClients)) {
    try { send(msg); } catch { desktopVdSseClients.delete(send); }
  }
}

function desktopMzLoadConfig() {
  desktopVdEnsureDirs();
  if (desktopMzConfig) return Object.assign({}, desktopMzConfig);
  const defDir = (() => {
    try { const dl = app.getPath('downloads'); if (dl && fs.existsSync(dl)) return dl; } catch {}
    return path.join(desktopVdMunazzilRoot(), 'downloads');
  })();
  try {
    const cf = path.join(desktopVdMunazzilRoot(), 'config.json');
    if (fs.existsSync(cf)) {
      const p = JSON.parse(fs.readFileSync(cf, 'utf8'));
      const d = typeof p.downloadDir === 'string' && fs.existsSync(p.downloadDir) ? p.downloadDir : defDir;
      desktopMzConfig = { downloadDir: d, browser: p.browser || 'none' };
      return Object.assign({}, desktopMzConfig);
    }
  } catch {}
  desktopMzConfig = { downloadDir: defDir, browser: 'none' };
  return Object.assign({}, desktopMzConfig);
}

function desktopMzSaveConfig(next) {
  desktopMzConfig = Object.assign({}, next);
  try { fs.writeFileSync(path.join(desktopVdMunazzilRoot(), 'config.json'), JSON.stringify(desktopMzConfig, null, 2), 'utf8'); } catch {}
}

function desktopMzLoadHistory() {
  desktopVdEnsureDirs();
  try {
    const hf = path.join(desktopVdMunazzilRoot(), 'history.json');
    if (fs.existsSync(hf)) {
      const arr = JSON.parse(fs.readFileSync(hf, 'utf8'));
      if (Array.isArray(arr)) desktopMzHistory = arr.slice(0, 120);
    }
  } catch { desktopMzHistory = []; }
}

function desktopMzSaveHistory() {
  try { fs.writeFileSync(path.join(desktopVdMunazzilRoot(), 'history.json'), JSON.stringify(desktopMzHistory.slice(0, 120), null, 2), 'utf8'); } catch {}
}

function desktopMzSnapshot() {
  const q = Array.from(desktopMzJobs.values())
    .filter((j) => j.status === 'queued' || j.status === 'downloading' || j.status === 'processing')
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((j) => Object.assign({}, j, { proc: undefined, _kill: undefined }));
  return { ok: true, type: 'snapshot', queue: q, history: desktopMzHistory.slice(0, 120), ts: Date.now() };
}

function desktopMzBroadcast() {
  if (!desktopMzSseClients.size) return;
  const msg = 'data: ' + JSON.stringify(desktopMzSnapshot()) + '\n\n';
  for (const send of Array.from(desktopMzSseClients)) {
    try { send(msg); } catch { desktopMzSseClients.delete(send); }
  }
}

async function desktopVdUnifiedAnalyze(rawUrl, reqBrowser) {
  const chk = await desktopVdValidatePublicUrl(rawUrl);
  if (!chk.ok || !chk.url) return { ok: false, error: chk.error || 'الرابط غير صالح.' };
  const normalizedUrl = chk.url;
  const hit = desktopVdCache.get(normalizedUrl);
  if (hit && Date.now() - hit.cachedAt < DESKTOP_VD_CACHE_TTL) return { ok: true, data: hit };

  const resolvedUrl = await desktopVdResolveFinalUrl(normalizedUrl, 0);
  const directExt = desktopVdDetectDirectExt(resolvedUrl) || desktopVdDetectDirectExt(normalizedUrl);
  const eng = await desktopVdEnsureYtdlp(false);
  const ff = desktopVdResolveFfmpeg();
  const browsers = desktopVdDetectBrowsers();
  const cleanBrowser = reqBrowser && reqBrowser !== 'none' && browsers.includes(reqBrowser) ? reqBrowser : '';

  const saveHit = (keys, data) => {
    for (const k of keys) if (k) desktopVdCache.set(k, Object.assign({ cachedAt: Date.now() }, data));
    if (desktopVdCache.size > 80) desktopVdCache.delete(desktopVdCache.keys().next().value);
  };

  if (eng.ok && eng.binPath) {
    let dump = await desktopVdRunYtdlpJson(eng.binPath, resolvedUrl, cleanBrowser);
    if (!dump.ok && resolvedUrl !== normalizedUrl) dump = await desktopVdRunYtdlpJson(eng.binPath, normalizedUrl, cleanBrowser);
    if (!dump.ok && !cleanBrowser && !desktopVdHasCookiesFile() && desktopVdIsAuthErr(dump.stderr)) {
      for (const b of browsers) {
        const retry = await desktopVdRunYtdlpJson(eng.binPath, resolvedUrl, b);
        if (retry.ok && retry.raw) { dump = retry; desktopVdConfig.browser = b; desktopVdSaveConfig(); break; }
      }
    }
    if (!dump.ok && /(?:youtube\.com|youtu\.be)/i.test(resolvedUrl)) {
      const ytRetry = await desktopVdRunYtdlpJson(eng.binPath, resolvedUrl, cleanBrowser, ['--extractor-args', 'youtube:player_client=ios,android_vr,mweb']);
      if (ytRetry.ok && ytRetry.raw) dump = ytRetry;
    }
    if (dump.ok && dump.raw) {
      const r = dump.raw;
      const thumb = typeof r.thumbnail === 'string' && /^https?:\/\//i.test(r.thumbnail) ? r.thumbnail : '';
      const info = {
        url: typeof r.webpage_url === 'string' ? r.webpage_url : resolvedUrl,
        requestUrl: normalizedUrl,
        title: String(r.title || r.fulltitle || 'Video'),
        uploader: String(r.uploader || r.channel || r.extractor_key || 'Web'),
        durationSec: Number(r.duration || 0),
        thumbnail: thumb,
        extractor: String(r.extractor_key || r.extractor || 'Web'),
        isPlaylist: r._type === 'playlist' || (Array.isArray(r.entries) && r.entries.length > 0),
        playlistCount: Array.isArray(r.entries) ? r.entries.length : null,
        isLive: Boolean(r.is_live),
        heights: Array.from(new Set((Array.isArray(r.formats) ? r.formats : []).map((f) => Number(f && f.height)).filter((h) => h >= 144 && h <= 4320))).sort((a, b) => b - a).slice(0, 10),
        videoQualities: desktopVdBuildQualities(r, Boolean(ff)),
        audioOptions: desktopVdAudioOptions(),
      };
      const entry = { info, raw: r, directUrl: typeof r.url === 'string' && /^https?:\/\//i.test(r.url) ? r.url : undefined };
      saveHit([normalizedUrl, resolvedUrl, info.url], entry);
      return { ok: true, data: entry };
    }
  }

  if (directExt) {
    const p = new URL(resolvedUrl);
    const info = {
      url: resolvedUrl, requestUrl: normalizedUrl, title: decodeURIComponent(path.basename(p.pathname, '.' + directExt)) || 'Video',
      uploader: p.hostname, durationSec: 0, thumbnail: '', extractor: 'Direct URL', isDirectMedia: true, heights: [],
      videoQualities: [{ id: 'direct', label: 'أعلى جودة (' + directExt.toUpperCase() + ')', sublabel: 'MP4 متوافق مع كل الأجهزة', ext: directExt, formatSelector: 'best' }],
      audioOptions: desktopVdAudioOptions(),
    };
    const entry = { info, directUrl: resolvedUrl, directExt, isPlaylistStream: false };
    saveHit([normalizedUrl, resolvedUrl], entry);
    return { ok: true, data: entry };
  }

  const zero = await desktopVdTryZeroCookieResolver(resolvedUrl);
  if (zero && zero.mediaUrl) {
    const info = {
      url: zero.mediaUrl, requestUrl: normalizedUrl, title: zero.title || 'Video', uploader: zero.uploader || zero.extractor,
      durationSec: Number(zero.durationSec || 0), thumbnail: zero.thumbnail || '', extractor: zero.extractor, isDirectMedia: true, heights: [720],
      videoQualities: [{ id: 'direct', label: 'أعلى جودة متاحة (MP4)', sublabel: 'MP4 H.264', ext: 'mp4', formatSelector: 'best' }],
      audioOptions: desktopVdAudioOptions(),
    };
    const entry = { info, directUrl: zero.mediaUrl, directAudioUrl: zero.audioUrl, directExt: zero.ext || 'mp4', isPlaylistStream: Boolean(zero.isPlaylistStream || /\.m3u8/i.test(zero.mediaUrl)) };
    saveHit([normalizedUrl, resolvedUrl, zero.mediaUrl], entry);
    return { ok: true, data: entry };
  }

  const emb = await desktopVdExtractEmbeddedHtml(resolvedUrl, 0);
  if (emb && emb.mediaUrl) {
    const info = {
      url: emb.mediaUrl, requestUrl: normalizedUrl, title: emb.title || 'Web Video', uploader: new URL(resolvedUrl).hostname,
      durationSec: 0, thumbnail: emb.thumbnail || '', extractor: 'Web Video', isDirectMedia: true, heights: [],
      videoQualities: [{ id: 'direct', label: 'أعلى جودة متاحة (MP4)', sublabel: 'MP4 H.264', ext: 'mp4', formatSelector: 'best' }],
      audioOptions: desktopVdAudioOptions(),
    };
    const entry = { info, directUrl: emb.mediaUrl, directExt: emb.ext || 'mp4', isPlaylistStream: Boolean(emb.isPlaylistStream || /\.m3u8/i.test(emb.mediaUrl)) };
    saveHit([normalizedUrl, resolvedUrl, emb.mediaUrl], entry);
    return { ok: true, data: entry };
  }

  return { ok: false, error: 'تعذّر فحص الرابط. تأكد من أن الفيديو عام أو اختر متصفحك / أضف cookies.txt من الإعدادات.' };
}

async function desktopVdRunModernJob(rec) {
  const { job } = rec;
  const dlDir = path.join(desktopVdDataRoot(), 'downloads');
  desktopVdEnsureDirs();
  job.status = 'downloading';
  job.updatedAt = Date.now();
  desktopVdBroadcast();

  try {
    const chk = await desktopVdValidatePublicUrl(job.url);
    if (!chk.ok || !chk.url) throw new Error(chk.error || 'رابط غير صالح.');
    const resolvedUrl = await desktopVdResolveFinalUrl(chk.url, 0);
    const cached = desktopVdCache.get(chk.url) || desktopVdCache.get(resolvedUrl);
    if (cached && cached.info && cached.info.title && (!job.title || job.title === 'Video' || job.title === 'فيديو')) {
      job.title = cached.info.title;
      if (!job.thumbnail && cached.info.thumbnail) job.thumbnail = cached.info.thumbnail;
      if (!job.extractor && cached.info.extractor) job.extractor = cached.info.extractor;
      desktopVdBroadcast();
    }
    const ff = desktopVdResolveFfmpeg();
    const eng = await desktopVdEnsureYtdlp(false);
    const stem = desktopVdSafeFileName(job.title, 'tmp').replace(/\.tmp$/i, '');
    let outFile = null;

    const runYtdlp = async (target, br) => {
      if (!eng.ok || !eng.binPath) throw new Error(eng.error || 'yt-dlp غير متاح.');
      const tpl = path.join(dlDir, job.id + '__' + stem + '.%(ext)s');
      const args = ['--newline'].concat(desktopVdBuildBaseArgs(br)).concat(['-o', tpl]);
      if (ff) args.push('--ffmpeg-location', path.dirname(ff));
      if (job.mode === 'audio') {
        if (ff) args.push('-f', 'bestaudio/best', '-x', '--audio-format', job.audioFormat, '--audio-quality', '0');
        else args.push('-f', 'bestaudio[ext=m4a]/bestaudio/best');
      } else {
        const effSelector = !ff && String(job.formatSelector || '').includes('+')
          ? 'best[ext=mp4]/best'
          : (job.formatSelector || 'best[ext=mp4]/best');
        args.push('-S', 'vcodec:h264,acodec:aac,ext:mp4:m4a', '-f', effSelector);
        if (ff) args.push('--merge-output-format', 'mp4');
      }
      args.push('--', target);
      const runner = desktopVdRunYtdlpProcess(eng.binPath, args, (line) => {
        const pm = line.match(/\[download\]\s+(\d+(?:\.\d+)?)%/i);
        if (pm) { job.percent = Math.min(99, parseFloat(pm[1])); job.updatedAt = Date.now(); desktopVdBroadcast(); }
        else if (/\[(?:Merger|ExtractAudio|VideoConvertor)\]/i.test(line)) { job.status = 'merging'; job.percent = 99; desktopVdBroadcast(); }
      });
      rec.kill = runner.kill;
      await runner.promise;
      const match = fs.readdirSync(dlDir).find((f) => f.startsWith(job.id + '__') && !f.endsWith('.part') && !f.includes('.normtmp.'));
      if (!match) throw new Error('لم يُعثر على الملف بعد التنزيل.');
      outFile = path.join(dlDir, match);
    };

    try {
      await runYtdlp(resolvedUrl, rec.browser);
    } catch (e) {
      if (job.status === 'canceled') return;
      let okAuto = false;
      if (!rec.browser && !desktopVdHasCookiesFile()) {
        for (const b of desktopVdDetectBrowsers()) {
          try { await runYtdlp(resolvedUrl, b); desktopVdConfig.browser = b; desktopVdSaveConfig(); okAuto = true; break; } catch {}
        }
      }
      if (!okAuto) {
        const zero = (cached && cached.directUrl) ? null : await desktopVdTryZeroCookieResolver(resolvedUrl);
        const emb = (!cached || !cached.directUrl) && !zero ? await desktopVdExtractEmbeddedHtml(resolvedUrl, 0) : null;
        const dm = (job.mode === 'audio' && ((zero && zero.audioUrl) || (cached && cached.directAudioUrl)))
          || (cached && cached.directUrl) || (zero && zero.mediaUrl) || (emb && emb.mediaUrl) || (desktopVdDetectDirectExt(resolvedUrl) ? resolvedUrl : null);
        if (!dm) throw new Error(desktopVdFriendlyError(e && e.message));
        const dest = path.join(dlDir, job.id + '__' + stem + '.mp4');
        await desktopVdDownloadDirectOrHls(dm, dest, (got, tot) => {
          job.downloadedBytes = got;
          if (tot > 0) { job.totalBytes = tot; job.percent = Math.min(99, (got / tot) * 100); }
          desktopVdBroadcast();
        });
        outFile = dest;
      }
    }

    if (job.status === 'canceled') return;
    outFile = await desktopVdNormalizeFile(outFile, job.mode, job.audioFormat, () => { job.status = 'merging'; job.percent = 99; desktopVdBroadcast(); });
    const st = fs.statSync(outFile);
    const cleanName = path.basename(outFile).replace(job.id + '__', '');
    rec.filePath = outFile;
    job.status = 'completed';
    job.percent = 100;
    job.fileName = cleanName;
    job.fileSize = st.size;
    job.totalBytes = st.size;
    job.downloadedBytes = st.size;
    job.mimeType = MIME_TYPES[path.extname(cleanName).toLowerCase()] || 'video/mp4';
    job.downloadUrl = '/api/video-downloader/file/' + encodeURIComponent(job.id);
    job.previewUrl = '/api/video-downloader/preview/' + encodeURIComponent(job.id);
    job.completedAt = Date.now();
    job.updatedAt = Date.now();
  } catch (err) {
    if (job.status !== 'canceled') {
      job.status = 'error';
      job.error = (err && err.message) || 'فشل تنزيل الفيديو.';
      job.updatedAt = Date.now();
    }
  } finally {
    desktopVdHistory.unshift({ job: Object.assign({}, job), filePath: rec.filePath });
    desktopVdHistory = desktopVdHistory.slice(0, 120);
    desktopVdSaveHistory();
    desktopVdBroadcast();
    desktopVdPumpQueue();
  }
}

function desktopVdPumpQueue() {
  const running = Array.from(desktopVdJobs.values()).filter((r) => r.job.status === 'downloading' || r.job.status === 'merging').length;
  if (running >= (desktopVdConfig.maxConcurrent || 2)) return;
  while (desktopVdQueue.length) {
    const id = desktopVdQueue.shift();
    const rec = desktopVdJobs.get(id);
    if (rec && rec.job.status === 'queued') { void desktopVdRunModernJob(rec); break; }
  }
}

function desktopMzUniquePath(dir, fileName) {
  const ext = path.extname(fileName);
  const base = path.basename(fileName, ext);
  let p = path.join(dir, fileName), n = 1;
  while (fs.existsSync(p) && n < 5000) { p = path.join(dir, base + ' (' + n + ')' + ext); n++; }
  return p;
}

async function desktopMzRunJob(job) {
  desktopMzActiveCount++;
  job.status = 'downloading';
  job.startedAt = Date.now();
  job.stage = 'جارٍ الاتصال بالمنصة...';
  desktopMzBroadcast();
  const cfg = desktopMzLoadConfig();
  const outDir = cfg.downloadDir;
  try { fs.mkdirSync(outDir, { recursive: true }); } catch {}
  const tmpDir = path.join(desktopVdMunazzilRoot(), 'tmp', job.id);
  fs.mkdirSync(tmpDir, { recursive: true });
  const stem = desktopVdSafeFileName(job.title, 'video').replace(/\.[^.]+$/, '');

  try {
    const chk = await desktopVdValidatePublicUrl(job.url);
    if (!chk.ok || !chk.url) throw new Error(chk.error || 'الرابط غير صالح.');
    const resolvedUrl = await desktopVdResolveFinalUrl(chk.url, 0);
    const cachedMeta = desktopVdCache.get(chk.url) || desktopVdCache.get(resolvedUrl);
    if (cachedMeta && cachedMeta.info && cachedMeta.info.title && (!job.title || job.title === 'فيديو بدون عنوان' || job.title === 'Video')) {
      job.title = cachedMeta.info.title;
      if (!job.thumbnail && cachedMeta.info.thumbnail) job.thumbnail = cachedMeta.info.thumbnail;
      if (!job.extractor && cachedMeta.info.extractor) job.extractor = cachedMeta.info.extractor;
      desktopMzBroadcast();
    }
    const eng = await desktopVdEnsureYtdlp(false);
    const ff = desktopVdResolveFfmpeg();
    const runYtdlp = async (target, br) => {
      if (!eng.ok || !eng.binPath) throw new Error(eng.error || 'yt-dlp غير متاح.');
      const args = desktopVdBuildBaseArgs(br).concat([
        job.isPlaylist ? '--yes-playlist' : '--no-playlist',
        '--newline', '--no-mtime', '--no-part', '-o', path.join(tmpDir, stem + '.%(ext)s'),
      ]);
      if (ff) args.push('--ffmpeg-location', path.dirname(ff));
      if (job.mode === 'audio') {
        if (ff) args.push('-f', 'bestaudio/best', '-x', '--audio-format', job.quality === 'm4a' ? 'm4a' : 'mp3');
        else args.push('-f', 'bestaudio[ext=m4a]/bestaudio/best');
      } else {
        args.push('-S', 'vcodec:h264,acodec:aac,ext:mp4:m4a');
        const hm = String(job.quality || '').match(/^(\d{3,4})$/);
        if (ff) {
          args.push('-f', hm ? ('bv*[height<=' + hm[1] + ']+ba/b[height<=' + hm[1] + ']/bv*+ba/b') : 'bv*+ba/b');
          args.push('--merge-output-format', 'mp4');
        } else {
          args.push('-f', hm ? ('b[height<=' + hm[1] + '][ext=mp4]/b[height<=' + hm[1] + ']/b[ext=mp4]/b') : 'b[ext=mp4]/b');
        }
      }
      args.push('--', target);
      const r = desktopVdRunYtdlpProcess(eng.binPath, args, (line) => {
        const pm = line.match(/\[download\]\s+(\d+(?:\.\d+)?)%/i);
        if (pm) { job.progress = Math.min(99, parseFloat(pm[1])); job.stage = 'جارٍ التنزيل...'; desktopMzBroadcast(); }
      });
      job._kill = r.kill;
      await r.promise;
    };

    try {
      await runYtdlp(resolvedUrl, job.browser);
    } catch (e) {
      if (job.cancelRequested) throw new Error('__CANCELED__');
      let okAuto = false;
      if ((!job.browser || job.browser === 'none') && !desktopVdHasCookiesFile()) {
        for (const b of desktopVdDetectBrowsers()) {
          try { await runYtdlp(resolvedUrl, b); desktopMzSaveConfig(Object.assign({}, cfg, { browser: b })); okAuto = true; break; } catch {}
        }
      }
      if (!okAuto) {
        const cached = desktopVdCache.get(chk.url) || desktopVdCache.get(resolvedUrl);
        const zero = (cached && cached.directUrl) ? null : await desktopVdTryZeroCookieResolver(resolvedUrl);
        const emb = (!cached || !cached.directUrl) && !zero ? await desktopVdExtractEmbeddedHtml(resolvedUrl, 0) : null;
        const dm = (job.mode === 'audio' && ((zero && zero.audioUrl) || (cached && cached.directAudioUrl)))
          || (cached && cached.directUrl) || (zero && zero.mediaUrl) || (emb && emb.mediaUrl) || (desktopVdDetectDirectExt(resolvedUrl) ? resolvedUrl : null);
        if (!dm) throw new Error(desktopVdFriendlyError(e && e.message));
        await desktopVdDownloadDirectOrHls(dm, path.join(tmpDir, stem + '.mp4'), (got, tot) => {
          job.downloaded = got;
          if (tot > 0) { job.total = tot; job.progress = Math.min(99, (got / tot) * 100); }
          desktopMzBroadcast();
        });
      }
    }

    if (job.cancelRequested) throw new Error('__CANCELED__');
    const files = fs.readdirSync(tmpDir).filter((f) => !f.endsWith('.part') && !f.includes('.normtmp.')).map((f) => path.join(tmpDir, f)).filter((p) => fs.statSync(p).size > 0);
    if (!files.length) throw new Error('لم يُعثر على الملف الناتج.');
    const norm = await desktopVdNormalizeFile(files[0], job.mode, job.quality === 'm4a' ? 'm4a' : 'mp3', () => {
      job.status = 'processing'; job.stage = 'جارٍ تجهيز الملف...'; job.progress = 99; desktopMzBroadcast();
    });
    const dest = desktopMzUniquePath(outDir, desktopVdSafeFileName(stem, path.extname(norm).replace('.', '') || 'mp4'));
    try { fs.renameSync(norm, dest); } catch { fs.copyFileSync(norm, dest); }
    job.filePath = dest;
    job.fileName = path.basename(dest);
    job.fileSize = fs.statSync(dest).size;
    job.fileCount = files.length;
    job.status = 'done';
    job.progress = 100;
    job.stage = 'اكتمل التنزيل';
  } catch (err) {
    const canceled = job.cancelRequested || (err && err.message === '__CANCELED__');
    job.status = canceled ? 'canceled' : 'error';
    job.stage = canceled ? 'تم الإلغاء' : 'فشل التنزيل';
    job.error = canceled ? 'تم إلغاء التنزيل.' : ((err && err.message) || 'فشل التنزيل.');
  } finally {
    job.finishedAt = Date.now();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
    desktopMzHistory.unshift({
      id: job.id, requestUrl: job.url, title: job.title, uploader: job.uploader, thumbnail: job.thumbnail,
      duration: job.duration, platform: job.extractor, isPlaylist: job.isPlaylist, mode: job.mode,
      quality: job.quality, formatLabel: job.formatLabel, status: job.status === 'done' ? 'done' : 'error',
      error: job.status === 'done' ? null : job.error, filePath: job.filePath, fileName: job.fileName,
      fileSize: job.fileSize, fileCount: job.fileCount || 1, createdAt: job.createdAt, finishedAt: job.finishedAt,
    });
    desktopMzHistory = desktopMzHistory.slice(0, 120);
    desktopMzSaveHistory();
    desktopMzActiveCount = Math.max(0, desktopMzActiveCount - 1);
    desktopMzBroadcast();
    setTimeout(() => desktopMzJobs.delete(job.id), 30000);
    desktopMzPump();
  }
}

function desktopMzPump() {
  while (desktopMzActiveCount < 2 && desktopMzQueue.length) {
    const id = desktopMzQueue.shift();
    const j = desktopMzJobs.get(id);
    if (j && j.status === 'queued') void desktopMzRunJob(j);
  }
}

let desktopVdInitialized = false;
function desktopVdEnsureInit() {
  if (desktopVdInitialized) return;
  desktopVdInitialized = true;
  desktopVdLoadState();
  desktopMzLoadConfig();
  desktopMzLoadHistory();
}

function desktopVdSseResponse(initialPayload, clientSet) {
  let sendFn = null;
  let hb = null;
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      sendFn = (txt) => { controller.enqueue(enc.encode(txt)); };
      try { sendFn(initialPayload); } catch {}
      clientSet.add(sendFn);
      hb = setInterval(() => { try { sendFn(': ping\n\n'); } catch { clearInterval(hb); clientSet.delete(sendFn); } }, 15000);
    },
    cancel() {
      if (hb) clearInterval(hb);
      if (sendFn) clientSet.delete(sendFn);
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-cache', Connection: 'keep-alive' },
  });
}

async function handleDesktopVideoDownloaderRoute(request, parsed, pathname) {
  if (!pathname.startsWith('/api/video-downloader/') && !pathname.startsWith('/api/munazzil/')) {
    return null;
  }
  desktopVdEnsureInit();
  const method = (request.method || 'GET').toUpperCase();

  // ---- Modern /api/video-downloader/* routes ----
  if (pathname.startsWith('/api/video-downloader/')) {
    if (pathname === '/api/video-downloader/status' && method === 'GET') {
      const ytdlp = desktopVdResolveYtdlp();
      const ff = desktopVdResolveFfmpeg();
      const ver = ytdlp ? (desktopVdYtdlpVersion || (await desktopVdReadYtdlpVersion(ytdlp))) : '';
      return desktopVlJson({
        ok: true, app: 'munazzil-video-downloader', name: 'منزّل', ytdlpFound: Boolean(ytdlp),
        ytdlpVersion: ver || (ytdlp ? 'جاهز' : 'سيُثبّت تلقائياً'), ffmpegFound: Boolean(ff),
        platform: process.platform, maxConcurrent: desktopVdConfig.maxConcurrent,
        browser: desktopVdConfig.browser, installingEngine: Boolean(desktopVdInstallPromise),
        hasCookiesFile: desktopVdHasCookiesFile(),
      });
    }
    if (pathname === '/api/video-downloader/analyze' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const res = await desktopVdUnifiedAnalyze(body.url || '', body.browser ?? desktopVdConfig.browser);
      return desktopVlJson(res.ok ? { ok: true, info: res.data.info } : { ok: false, error: res.error });
    }
    if (pathname === '/api/video-downloader/download' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const chk = await desktopVdValidatePublicUrl(body.url || '');
      if (!chk.ok || !chk.url) return desktopVlJson({ ok: false, error: chk.error }, 400);
      const id = 'dl_' + Date.now().toString(36) + '_' + crypto.randomBytes(4).toString('hex');
      const mode = body.mode === 'audio' ? 'audio' : 'video';
      const audioFormat = DESKTOP_VD_ALLOWED_AUDIO.has(String(body.audioFormat || '').toLowerCase()) ? String(body.audioFormat).toLowerCase() : 'mp3';
      const job = {
        id, url: chk.url, title: String(body.title || 'Video').slice(0, 140),
        thumbnail: typeof body.thumbnail === 'string' && /^https?:\/\//i.test(body.thumbnail) ? body.thumbnail : '',
        extractor: String(body.extractor || '').slice(0, 48), mode,
        qualityLabel: String(body.qualityLabel || (mode === 'audio' ? audioFormat.toUpperCase() : 'أفضل جودة')).slice(0, 64),
        formatSelector: String(body.formatSelector || 'best[ext=mp4]/best').slice(0, 160),
        audioFormat, status: 'queued', percent: 0, speedText: '', etaText: '',
        downloadedBytes: 0, totalBytes: 0, createdAt: Date.now(), updatedAt: Date.now(),
      };
      desktopVdJobs.set(id, { job, browser: body.browser ?? desktopVdConfig.browser });
      desktopVdQueue.push(id);
      desktopVdBroadcast();
      desktopVdPumpQueue();
      return desktopVlJson({ ok: true, job });
    }
    if (pathname.startsWith('/api/video-downloader/jobs/') && pathname.endsWith('/cancel') && method === 'POST') {
      const id = decodeURIComponent(pathname.slice('/api/video-downloader/jobs/'.length, -'/cancel'.length));
      const rec = desktopVdJobs.get(id);
      if (!rec) return desktopVlJson({ ok: false, error: 'المهمة غير موجودة.' }, 404);
      rec.job.status = 'canceled';
      if (rec.kill) rec.kill();
      desktopVdBroadcast();
      return desktopVlJson({ ok: true, job: rec.job });
    }
    if (pathname === '/api/video-downloader/state' && method === 'GET') {
      return desktopVlJson(desktopVdSnapshot());
    }
    if (pathname === '/api/video-downloader/events' && method === 'GET') {
      return desktopVdSseResponse('event: state\ndata: ' + JSON.stringify(desktopVdSnapshot()) + '\n\n', desktopVdSseClients);
    }
    if (pathname.startsWith('/api/video-downloader/file/') && method === 'GET') {
      const id = decodeURIComponent(pathname.slice('/api/video-downloader/file/'.length));
      const item = desktopVdHistory.find((h) => h.job && h.job.id === id);
      const fp = item && item.filePath;
      if (!fp || !desktopVdIsInsideDir(path.join(desktopVdDataRoot(), 'downloads'), fp) || !fs.existsSync(fp)) {
        return desktopVlJson({ ok: false, error: 'الملف غير موجود.' }, 404);
      }
      const data = await fs.promises.readFile(fp);
      const fname = item.job.fileName || path.basename(fp);
      const ascii = fname.replace(/[^\x20-\x7E]/g, '_') || 'video.mp4';
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': item.job.mimeType || 'video/mp4',
          'Content-Disposition': 'attachment; filename="' + ascii + '"; filename*=UTF-8\'\'' + encodeURIComponent(fname),
          'Content-Length': String(data.length), 'Cache-Control': 'no-store',
        },
      });
    }
    if (pathname.startsWith('/api/video-downloader/preview/') && method === 'GET') {
      const id = decodeURIComponent(pathname.slice('/api/video-downloader/preview/'.length));
      const item = desktopVdHistory.find((h) => h.job && h.job.id === id);
      const fp = item && item.filePath;
      if (!fp || !desktopVdIsInsideDir(path.join(desktopVdDataRoot(), 'downloads'), fp) || !fs.existsSync(fp)) {
        return new Response('Not found', { status: 404 });
      }
      return await desktopVlServeMediaFile(request, fp, item.job.mimeType || 'video/mp4');
    }
    if (pathname === '/api/video-downloader/history' && method === 'GET') {
      return desktopVlJson({ ok: true, history: desktopVdHistory.map((h) => h.job) });
    }
    if (pathname.startsWith('/api/video-downloader/history/') && pathname.endsWith('/extract-audio') && method === 'POST') {
      const id = decodeURIComponent(pathname.slice('/api/video-downloader/history/'.length, -'/extract-audio'.length));
      const item = desktopVdHistory.find((h) => h.job && h.job.id === id);
      if (!item || !item.filePath || !fs.existsSync(item.filePath)) return desktopVlJson({ ok: false, error: 'الملف الأصلي غير موجود.' }, 404);
      const ff = desktopVdResolveFfmpeg();
      if (!ff) return desktopVlJson({ ok: false, error: 'أداة FFmpeg غير متوفرة.' }, 500);
      const body = await request.json().catch(() => ({}));
      const fmt = DESKTOP_VD_ALLOWED_AUDIO.has(String(body.audioFormat || '').toLowerCase()) ? String(body.audioFormat).toLowerCase() : 'mp3';
      const newId = 'dl_' + Date.now().toString(36) + '_' + crypto.randomBytes(4).toString('hex');
      const safeName = desktopVdSafeFileName(item.job.title, fmt);
      const outPath = path.join(desktopVdDataRoot(), 'downloads', newId + '__' + safeName);
      const cArgs = fmt === 'mp3' ? ['-vn', '-c:a', 'libmp3lame', '-q:a', '2'] : fmt === 'm4a' ? ['-vn', '-c:a', 'aac', '-b:a', '192k'] : fmt === 'opus' ? ['-vn', '-c:a', 'libopus', '-b:a', '128k'] : ['-vn', '-c:a', 'pcm_s16le'];
      await desktopVdRunFfmpeg(ff, ['-y', '-i', item.filePath].concat(cArgs).concat([outPath]));
      const st = fs.statSync(outPath);
      const newJob = {
        id: newId, url: item.job.url, title: item.job.title, thumbnail: item.job.thumbnail, extractor: item.job.extractor,
        mode: 'audio', qualityLabel: fmt.toUpperCase(), formatSelector: 'bestaudio', audioFormat: fmt,
        status: 'completed', percent: 100, speedText: '', etaText: '', downloadedBytes: st.size, totalBytes: st.size,
        fileName: safeName, fileSize: st.size, mimeType: 'audio/' + fmt,
        downloadUrl: '/api/video-downloader/file/' + encodeURIComponent(newId),
        previewUrl: '/api/video-downloader/preview/' + encodeURIComponent(newId),
        createdAt: Date.now(), updatedAt: Date.now(), completedAt: Date.now(),
      };
      desktopVdHistory.unshift({ job: newJob, filePath: outPath });
      desktopVdSaveHistory();
      desktopVdBroadcast();
      return desktopVlJson({ ok: true, job: newJob });
    }
    if (pathname.startsWith('/api/video-downloader/history/') && method === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/video-downloader/history/'.length));
      const idx = desktopVdHistory.findIndex((h) => h.job && h.job.id === id);
      if (idx < 0) return desktopVlJson({ ok: false, error: 'السجل غير موجود.' }, 404);
      const removed = desktopVdHistory.splice(idx, 1)[0];
      if (removed && removed.filePath && desktopVdIsInsideDir(path.join(desktopVdDataRoot(), 'downloads'), removed.filePath)) {
        try { if (fs.existsSync(removed.filePath)) fs.unlinkSync(removed.filePath); } catch {}
      }
      desktopVdSaveHistory();
      desktopVdBroadcast();
      return desktopVlJson({ ok: true });
    }
    if (pathname === '/api/video-downloader/history/clear' && method === 'POST') {
      for (const h of desktopVdHistory) {
        if (h.filePath && desktopVdIsInsideDir(path.join(desktopVdDataRoot(), 'downloads'), h.filePath)) {
          try { if (fs.existsSync(h.filePath)) fs.unlinkSync(h.filePath); } catch {}
        }
      }
      desktopVdHistory = [];
      desktopVdSaveHistory();
      desktopVdBroadcast();
      return desktopVlJson({ ok: true });
    }
    if (pathname === '/api/video-downloader/config') {
      if (method === 'GET') return desktopVlJson(Object.assign({ ok: true }, desktopVdConfig, { hasCookiesFile: desktopVdHasCookiesFile() }));
      if (method === 'POST') {
        const body = await request.json().catch(() => ({}));
        desktopVdConfig.browser = DESKTOP_VD_ALLOWED_BROWSERS.has(body.browser || '') ? (body.browser || '') : '';
        if (body.maxConcurrent) desktopVdConfig.maxConcurrent = Math.max(1, Math.min(3, Number(body.maxConcurrent) || 2));
        desktopVdSaveConfig();
        if (body.clearCookies === true) { try { if (fs.existsSync(desktopVdCookiesPath())) fs.unlinkSync(desktopVdCookiesPath()); } catch {} }
        else if (typeof body.cookiesText === 'string' && body.cookiesText.trim()) {
          fs.writeFileSync(desktopVdCookiesPath(), body.cookiesText.trim() + '\n', 'utf8');
        }
        return desktopVlJson(Object.assign({ ok: true }, desktopVdConfig, { hasCookiesFile: desktopVdHasCookiesFile() }));
      }
    }
    if (pathname === '/api/video-downloader/engine/update' && method === 'POST') {
      const r = await desktopVdEnsureYtdlp(true);
      return desktopVlJson(r.ok ? { ok: true, ytdlpVersion: r.version || 'updated', message: 'تم تحديث محرك yt-dlp بنجاح.' } : { ok: false, error: r.error });
    }
  }

  // ---- Classic /api/munazzil/* routes ----
  if (pathname.startsWith('/api/munazzil/')) {
    if (pathname === '/api/munazzil/status' && method === 'GET') {
      const cfg = desktopMzLoadConfig();
      const ytdlp = desktopVdResolveYtdlp();
      const ff = desktopVdResolveFfmpeg();
      const ver = ytdlp ? (desktopVdYtdlpVersion || (await desktopVdReadYtdlpVersion(ytdlp))) : '';
      return desktopVlJson({
        ok: true, app: 'munazzil-video-downloader', name: 'منزّل', version: '1.0.0',
        downloadDir: cfg.downloadDir, browser: cfg.browser, hasCookiesFile: desktopVdHasCookiesFile(),
        ytdlpPath: ytdlp || '', ytdlpExists: Boolean(ytdlp), ytdlpVersion: ver || 'تلقائي',
        ffmpegPath: ff || '', ffmpegFound: Boolean(ff), node: process.version, platform: process.platform, maxConcurrent: 2,
      });
    }
    if (pathname === '/api/munazzil/analyze' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const res = await desktopVdUnifiedAnalyze(body.url || '', body.browser ?? desktopMzLoadConfig().browser);
      if (!res.ok) return desktopVlJson({ ok: false, error: res.error });
      const i = res.data.info;
      return desktopVlJson({
        ok: true,
        info: {
          id: null, title: i.title, uploader: i.uploader, thumbnail: i.thumbnail || null,
          duration: i.durationSec || null, extractor: i.extractor, extractorName: i.extractor,
          webpageUrl: i.url, requestUrl: i.requestUrl, isPlaylist: Boolean(i.isPlaylist),
          playlistCount: i.playlistCount || null, isLive: Boolean(i.isLive), heights: i.heights || [],
        },
      });
    }
    if (pathname === '/api/munazzil/download' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const chk = await desktopVdValidatePublicUrl(body.url || '');
      if (!chk.ok || !chk.url) return desktopVlJson({ ok: false, error: chk.error }, 400);
      const mode = body.mode === 'audio' ? 'audio' : 'video';
      const quality = String(body.quality || (mode === 'audio' ? 'mp3-192' : 'best'));
      const cfg = desktopMzLoadConfig();
      const id = 'mz_' + Date.now().toString(36) + '_' + crypto.randomBytes(4).toString('hex');
      const job = {
        id, url: chk.url, title: String(body.title || 'فيديو بدون عنوان').slice(0, 260),
        uploader: body.uploader || null, thumbnail: body.thumbnail || null, duration: body.duration || null,
        extractor: body.extractor || null, isPlaylist: Boolean(body.isPlaylist), mode, quality,
        formatLabel: mode === 'audio' ? (quality === 'm4a' ? 'صوت M4A' : 'صوت MP3') : (quality === 'best' ? 'فيديو · أفضل جودة' : ('فيديو ' + quality + 'p')),
        browser: body.browser || cfg.browser || 'none', status: 'queued', stage: 'في الانتظار...',
        progress: 0, speed: null, eta: null, downloaded: 0, total: 0,
        filePath: null, fileName: null, fileSize: null, fileCount: 0, error: null, createdAt: Date.now(), cancelRequested: false,
      };
      desktopMzJobs.set(id, job);
      desktopMzQueue.push(id);
      desktopMzBroadcast();
      desktopMzPump();
      return desktopVlJson({ ok: true, job });
    }
    if (pathname.startsWith('/api/munazzil/jobs/') && pathname.endsWith('/cancel') && method === 'POST') {
      const id = decodeURIComponent(pathname.slice('/api/munazzil/jobs/'.length, -'/cancel'.length));
      const j = desktopMzJobs.get(id);
      if (!j) return desktopVlJson({ ok: false, error: 'المهمة غير موجودة.' }, 404);
      j.cancelRequested = true;
      if (j._kill) j._kill();
      desktopMzBroadcast();
      return desktopVlJson({ ok: true, job: j });
    }
    if (pathname === '/api/munazzil/state' && method === 'GET') {
      return desktopVlJson(desktopMzSnapshot());
    }
    if (pathname === '/api/munazzil/events' && method === 'GET') {
      return desktopVdSseResponse('data: ' + JSON.stringify(desktopMzSnapshot()) + '\n\n', desktopMzSseClients);
    }
    if (pathname === '/api/munazzil/config') {
      if (method === 'GET') return desktopVlJson(Object.assign({ ok: true }, desktopMzLoadConfig(), { hasCookiesFile: desktopVdHasCookiesFile() }));
      if (method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const cur = desktopMzLoadConfig();
        const next = { downloadDir: cur.downloadDir, browser: body.browser !== undefined ? String(body.browser || 'none') : cur.browser };
        if (typeof body.downloadDir === 'string' && body.downloadDir.trim()) {
          const cand = path.resolve(body.downloadDir.trim());
          try { if (!fs.existsSync(cand)) fs.mkdirSync(cand, { recursive: true }); if (fs.statSync(cand).isDirectory()) next.downloadDir = cand; } catch {}
        }
        desktopMzSaveConfig(next);
        if (body.clearCookies === true) { try { if (fs.existsSync(desktopVdCookiesPath())) fs.unlinkSync(desktopVdCookiesPath()); } catch {} }
        else if (typeof body.cookiesText === 'string' && body.cookiesText.trim()) fs.writeFileSync(desktopVdCookiesPath(), body.cookiesText.trim() + '\n', 'utf8');
        return desktopVlJson(Object.assign({ ok: true }, next, { hasCookiesFile: desktopVdHasCookiesFile() }));
      }
    }
    if (pathname === '/api/munazzil/history' && method === 'GET') {
      return desktopVlJson({ ok: true, history: desktopMzHistory });
    }
    if (pathname === '/api/munazzil/history/clear' && method === 'POST') {
      desktopMzHistory = [];
      desktopMzSaveHistory();
      desktopMzBroadcast();
      return desktopVlJson({ ok: true });
    }
    if (pathname === '/api/munazzil/open' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const cfg = desktopMzLoadConfig();
      const target = body.filePath && desktopVdIsInsideDir(cfg.downloadDir, body.filePath) && fs.existsSync(body.filePath) ? body.filePath : cfg.downloadDir;
      try {
        if (body.select && fs.existsSync(target) && fs.statSync(target).isFile()) shell.showItemInFolder(target);
        else await shell.openPath(target);
        return desktopVlJson({ ok: true });
      } catch { return desktopVlJson({ ok: false, error: 'تعذّر فتح المجلد.' }, 500); }
    }
    if (pathname === '/api/munazzil/pick-folder' && method === 'POST') {
      try {
        const win = (typeof getMainWindow === 'function' ? getMainWindow() : (typeof mainWindow !== 'undefined' ? mainWindow : undefined)) || undefined;
        const picked = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
        if (!picked.canceled && picked.filePaths && picked.filePaths[0]) {
          return desktopVlJson({ ok: true, path: picked.filePaths[0] });
        }
        return desktopVlJson({ ok: true, path: null, canceled: true });
      } catch { return desktopVlJson({ ok: false, error: 'تعذّر فتح نافذة اختيار المجلد.' }); }
    }
    if (pathname === '/api/munazzil/update' && method === 'POST') {
      const r = await desktopVdEnsureYtdlp(true);
      return desktopVlJson(r.ok ? { ok: true, ytdlpVersion: r.version || 'updated', message: 'تم تحديث المحرك بنجاح.' } : { ok: false, error: r.error });
    }
    if (pathname.startsWith('/api/munazzil/files/') && method === 'GET') {
      const id = decodeURIComponent(pathname.slice('/api/munazzil/files/'.length));
      const item = desktopMzHistory.find((h) => h.id === id);
      const fp = item && item.filePath;
      const cfg = desktopMzLoadConfig();
      if (!fp || (!desktopVdIsInsideDir(cfg.downloadDir, fp) && !desktopVdIsInsideDir(path.join(desktopVdMunazzilRoot(), 'downloads'), fp)) || !fs.existsSync(fp)) {
        return desktopVlJson({ ok: false, error: 'الملف غير موجود.' }, 404);
      }
      const data = await fs.promises.readFile(fp);
      const fname = path.basename(fp);
      const ascii = fname.replace(/[^\x20-\x7E]/g, '_') || 'video.mp4';
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': MIME_TYPES[path.extname(fp).toLowerCase()] || 'video/mp4',
          'Content-Disposition': 'attachment; filename="' + ascii + '"; filename*=UTF-8\'\'' + encodeURIComponent(fname),
          'Content-Length': String(data.length), 'Cache-Control': 'no-store',
        },
      });
    }
  }

  return null;
}

  return handleDesktopVideoDownloaderRoute;
};
