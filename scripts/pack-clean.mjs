import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const CLEAN_ONLY = args.includes('--clean-only');
const ULTRA = args.includes('--ultra');
const outArg = args.find((a) => a.startsWith('--out='));

const CLEAN_DIRS = [
  'node_modules/.vite',
  'node_modules/.vite-genius',
  'node_modules/.vite-svga-studio-pro',
  'node_modules/.vite-temp',
  'data/munazzil-classic/tmp',
  'uploads/export_jobs/inputs',
  'uploads/export_jobs/outputs',
  'uploads/telegram_queue',
  'uploads_videos',
  '.tmp_video_links',
  'release',
];

const EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  'release',
  'release-pack',
  '.git',
  '.aistudio',
  '.playwright-cli',
  '.vercel',
  'data',
  'uploads',
  'uploads_videos',
  '.tmp_video_links',
]);

const EXCLUDED_FILES = new Set([
  '.env',
  '.env.local',
  '.telegram-config.json',
  'bun.lock',
  '.DS_Store',
  'Thumbs.db',
]);

const REQUIRED_JSON_FILES = [
  'package.json',
  'tsconfig.json',
  'metadata.json',
  'firebase-applet-config.json',
  'vercel.json',
  'sites/svga-genius/tsconfig.json',
  'sites/svga-studio-pro/tsconfig.json',
];

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function cleanTempDirs() {
  let removed = 0;
  for (const rel of CLEAN_DIRS) {
    const full = path.join(ROOT, rel);
    if (fs.existsSync(full)) {
      fs.rmSync(full, { recursive: true, force: true });
      removed++;
    }
  }
  console.log(`[clean] Cleared ${removed} temporary/cache directory(s).`);
}

function validateJsonConfigs() {
  for (const rel of REQUIRED_JSON_FILES) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) {
      throw new Error(`Missing required config file: ${rel}`);
    }
    try {
      JSON.parse(fs.readFileSync(full, 'utf8'));
    } catch (err) {
      throw new Error(`Invalid JSON in ${rel}: ${err.message}`);
    }
  }
  console.log(`[verify] Validated ${REQUIRED_JSON_FILES.length} core JSON configs successfully.`);
}

function shouldSkipFile(relPath) {
  const normalized = relPath.replace(/\\/g, '/');
  const base = path.basename(normalized);
  if (EXCLUDED_FILES.has(base)) return true;
  if (/^\.env\..+\.local$/i.test(base)) return true;
  if (/\.(log|zip|tar\.gz|tgz)$/i.test(base)) return true;
  if (/\.part\d+$/i.test(base)) return true;
  if (/yt-dlp\.exe$/i.test(base)) return true;
  if (ULTRA) {
    if (normalized === 'server/bin/yt-dlp') return true;
    if (normalized.endsWith('.test.ts')) return true;
  }
  return false;
}

function collectFiles(dir, baseDir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(baseDir, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      if (rel === 'public/assets/aistudio') continue;
      collectFiles(full, baseDir, out);
    } else if (entry.isFile()) {
      if (shouldSkipFile(rel)) continue;
      out.push({ full, rel });
    }
  }
  return out;
}

async function run() {
  cleanTempDirs();
  validateJsonConfigs();

  if (CLEAN_ONLY) {
    console.log('[done] Workspace cleanup complete.');
    return;
  }

  const files = collectFiles(ROOT, ROOT).sort((a, b) => a.rel.localeCompare(b.rel));
  const zip = new JSZip();
  let rawTotal = 0;

  for (const { full, rel } of files) {
    const buf = fs.readFileSync(full);
    rawTotal += buf.length;
    zip.file(rel, buf, {
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    });
  }

  const modeTag = ULTRA ? 'ultra' : 'clean';
  const defaultOutDir = path.join(ROOT, 'release-pack');
  const defaultOutFile = path.join(defaultOutDir, `MotionTools-${modeTag}.zip`);
  const targetOut = outArg ? path.resolve(ROOT, outArg.slice('--out='.length)) : defaultOutFile;
  fs.mkdirSync(path.dirname(targetOut), { recursive: true });

  const compressed = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
    streamFiles: false,
  });

  fs.writeFileSync(targetOut, compressed);

  const ratio = rawTotal > 0 ? ((1 - compressed.length / rawTotal) * 100).toFixed(1) : '0.0';
  console.log('');
  console.log('=== MotionTools Upload-Ready Archive ===');
  console.log(`Mode:       ${ULTRA ? 'ULTRA (excludes server/bin/yt-dlp & *.test.ts)' : 'CLEAN (complete source)'}`);
  console.log(`Files:      ${files.length}`);
  console.log(`Raw size:   ${formatBytes(rawTotal)}`);
  console.log(`ZIP size:   ${formatBytes(compressed.length)} (-${ratio}% compressed)`);
  console.log(`Output:     ${targetOut}`);
  console.log('Excluded:   node_modules, dist, release, data, uploads, .env, .telegram-config.json, bun.lock, yt-dlp.exe');
  console.log('Ready to re-upload cleanly to AI Studio / GitHub!');
}

run().catch((err) => {
  console.error('[pack-clean] FAILED:', err.message);
  process.exit(1);
});
