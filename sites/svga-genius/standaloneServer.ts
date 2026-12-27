import express, { type Express } from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import audioRouter from './src/server/audioRouter';
import exportJobsRouter from './src/server/exportJobsRouter';
import storageRouter from './src/server/storageRouter';
import telegramRouter from './src/server/telegramRouter';
import windowsInstallerRouter from './src/server/windowsInstallerRouter';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const SHARED_PUBLIC_FILES = new Set([
  'logo.png',
  'pwa-512x512.png',
  'pwa-maskable-512x512.png',
  'pwa-192x192.png',
  'apple-touch-icon.png',
  'favicon-32x32.png',
  'icon.svg',
  'gif.worker.js',
  'gif.js',
  'howler.min.js',
  'jszip.min.js',
  'pako.min.js',
  'protobuf.min.js',
  'svga.min.js',
  'UPNG.min.js',
  'webm-muxer.min.js',
]);

function resolveSharedAssetPath(relPath: string, sharedBaseDir: string): string | null {
  const clean = relPath.replace(/^\/+/, '');
  const candidateName = clean.startsWith('vendor/') ? clean.slice('vendor/'.length) : clean;
  if (!SHARED_PUBLIC_FILES.has(candidateName)) return null;
  const full = path.join(sharedBaseDir, candidateName);
  if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
  if (candidateName === 'jszip.min.js') {
    const nm = path.join(ROOT_DIR, 'node_modules', 'jszip', 'dist', 'jszip.min.js');
    if (fs.existsSync(nm) && fs.statSync(nm).isFile()) return nm;
  }
  return null;
}

/**
 * Registers the standalone SVGA Genius Studio addon on the Express server:
 * - Backend API routes (`/api/audio`, `/api/export-jobs`, `/api/storage`, `/api/telegram`, `/api/windows-installer`)
 * - Dev Vite middleware at `/svga-genius/` (eliminating prebuilt `public/svga-genius/` bloat)
 * - Prod static serving from `dist/svga-genius/`
 */
export async function registerSvgaGeniusAddon(app: Express, isProduction: boolean): Promise<void> {
  // 1. Standalone backend API routes for SVGA Genius
  app.use('/api/audio', audioRouter);
  app.use('/api/export-jobs', exportJobsRouter);
  app.use('/api/storage', storageRouter);
  app.use('/api/telegram', telegramRouter);
  app.use('/api/windows-installer', windowsInstallerRouter);

  // Redirect bare /svga-genius (without trailing slash) -> /svga-genius/
  app.use((req, res, next) => {
    const cleanUrl = (req.originalUrl || '').split('?')[0];
    if (cleanUrl === '/svga-genius') {
      const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
      return res.redirect(302, `/svga-genius/${qs}`);
    }
    next();
  });

  const sharedBaseDir = isProduction
    ? path.join(ROOT_DIR, 'dist')
    : path.join(ROOT_DIR, 'public');

  // Serve deduplicated shared icons/vendor scripts if requested under /svga-genius/
  app.use('/svga-genius', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const sharedFile = resolveSharedAssetPath(req.path, sharedBaseDir);
    if (sharedFile) {
      return res.sendFile(sharedFile);
    }
    next();
  });

  if (isProduction) {
    const prodGeniusDir = path.join(ROOT_DIR, 'dist', 'svga-genius');
    if (fs.existsSync(prodGeniusDir)) {
      app.use('/svga-genius', express.static(prodGeniusDir));
      app.get('/svga-genius/*', (req, res) => {
        if (
          req.path.includes('/assets/') ||
          /\.(?:js|mjs|css|wasm|json|png|jpe?g|webp|gif|ico|svg|mp4|webm|woff2?|ttf|map)$/i.test(
            req.path
          )
        ) {
          return res.status(404).send('Not found');
        }
        res.sendFile(path.join(prodGeniusDir, 'index.html'));
      });
    }
    return;
  }

  // Dev mode: serve SVGA Genius directly from `sites/svga-genius/` via an isolated Vite middleware
  const geniusVite = await createViteServer({
    configFile: path.join(__dirname, 'vite.config.ts'),
    base: '/svga-genius/',
    server: {
      middlewareMode: true,
      hmr: false,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    appType: 'spa',
  });

  app.use((req, res, next) => {
    if (req.path === '/svga-genius/' || req.path.startsWith('/svga-genius/')) {
      return geniusVite.middlewares(req, res, next);
    }
    next();
  });
}
