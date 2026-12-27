import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {build, defineConfig, type Plugin} from 'vite';

const configDir = path.dirname(fileURLToPath(import.meta.url));

function collectDistFiles(dir: string, baseDir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(baseDir, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      if (rel === 'assets/aistudio') continue;
      results.push(...collectDistFiles(full, baseDir));
    } else {
      if (rel === 'offline-manifest.json' || rel.endsWith('.map')) continue;
      if (/^assets\/ort-wasm.*\.wasm$/i.test(rel)) continue;
      results.push(rel);
    }
  }
  return results;
}

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function offlineManifestPlugin(): Plugin {
  const distDir = path.resolve(configDir, 'dist');
  let activeBuildPromise: Promise<void> | null = null;

  const ensureDistBuilt = async (forceRebuild = false) => {
    const manifestPath = path.join(distDir, 'offline-manifest.json');
    const geniusIndexPath = path.join(distDir, 'svga-genius', 'index.html');
    const studioProIndexPath = path.join(distDir, 'svga-studio-pro', 'index.html');
    const cutterIndexPath = path.join(distDir, 'smart-asset-cutter', 'index.html');
    const publicCutterExists = fs.existsSync(path.resolve(configDir, 'public', 'smart-asset-cutter', 'index.html'));
    let manifestComplete = false;
    const distExists =
      fs.existsSync(path.join(distDir, 'index.html')) &&
      fs.existsSync(geniusIndexPath) &&
      fs.existsSync(studioProIndexPath) &&
      (!publicCutterExists || fs.existsSync(cutterIndexPath));

    if (!forceRebuild && fs.existsSync(manifestPath) && distExists) {
      try {
        const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as { files?: string[] };
        const files = Array.isArray(parsed?.files) ? parsed.files : [];
        const hasPortals =
          files.includes('index.html') &&
          files.some((f) => f.startsWith('svga-genius/')) &&
          files.some((f) => f.startsWith('svga-studio-pro/')) &&
          (!publicCutterExists || files.some((f) => f.startsWith('smart-asset-cutter/')));
        const allExistOnDisk =
          files.length > 0 && files.every((f) => fs.existsSync(path.join(distDir, f)));
        manifestComplete = hasPortals && allExistOnDisk;
        if (hasPortals && !allExistOnDisk) {
          const freshFiles = collectDistFiles(distDir, distDir).sort();
          const refreshed = {
            appName: 'MotionTools',
            version: '1.0.24',
            generatedAt: new Date().toISOString(),
            files: freshFiles,
          };
          fs.writeFileSync(manifestPath, JSON.stringify(refreshed, null, 2), 'utf-8');
          manifestComplete =
            freshFiles.includes('index.html') &&
            freshFiles.some((f) => f.startsWith('svga-genius/')) &&
            freshFiles.some((f) => f.startsWith('svga-studio-pro/')) &&
            (!publicCutterExists || freshFiles.some((f) => f.startsWith('smart-asset-cutter/')));
        }
      } catch {
        manifestComplete = false;
      }
    }
    if (manifestComplete) {
      return;
    }
    if (!activeBuildPromise) {
      activeBuildPromise = (async () => {
        await build({
          configFile: path.resolve(configDir, 'vite.config.ts'),
          mode: 'production',
          logLevel: 'silent',
        });
        await build({
          configFile: path.resolve(configDir, 'sites/svga-genius/vite.config.ts'),
          mode: 'production',
          logLevel: 'silent',
        });
        await build({
          configFile: path.resolve(configDir, 'sites/svga-studio-pro/vite.config.ts'),
          mode: 'production',
          logLevel: 'silent',
        });
      })().finally(() => {
        activeBuildPromise = null;
      });
    }
    await activeBuildPromise;
  };

  return {
    name: 'motiontools-offline-manifest',
    writeBundle() {
      if (!fs.existsSync(distDir)) return;
      const aistudioDistDir = path.join(distDir, 'assets', 'aistudio');
      if (fs.existsSync(aistudioDistDir)) {
        fs.rmSync(aistudioDistDir, {recursive: true, force: true});
      }
      // Copy deduplicated browser runtime assets from node_modules into dist/ for static/offline builds
      const nodeAssetCopies: Array<[string[], string[]]> = [
        [['node_modules', 'libpag', 'lib', 'libpag.wasm'], ['lib', 'libpag.wasm']],
        [['node_modules', 'libpag', 'lib', 'libpag.min.js'], ['lib', 'libpag.min.js']],
        [['node_modules', 'lottie-web', 'build', 'player', 'lottie.min.js'], ['lottie.min.js']],
        [['node_modules', 'jszip', 'dist', 'jszip.min.js'], ['jszip.min.js']],
      ];
      for (const [srcParts, dstParts] of nodeAssetCopies) {
        const srcFile = path.resolve(configDir, ...srcParts);
        const dstFile = path.join(distDir, ...dstParts);
        if (fs.existsSync(srcFile)) {
          fs.mkdirSync(path.dirname(dstFile), {recursive: true});
          fs.copyFileSync(srcFile, dstFile);
        }
      }
      const files = collectDistFiles(distDir, distDir).sort();
      const manifest = {
        appName: 'MotionTools',
        version: '1.0.24',
        generatedAt: new Date().toISOString(),
        files,
      };
      fs.writeFileSync(
        path.join(distDir, 'offline-manifest.json'),
        JSON.stringify(manifest, null, 2),
        'utf-8'
      );
    },
    configureServer(server) {
      server.middlewares.use('/api/windows-offline-manifest', async (req, res) => {
        try {
          const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
          const force = urlObj.searchParams.get('rebuild') === '1';
          await ensureDistBuilt(force);
          const manifestPath = path.join(distDir, 'offline-manifest.json');
          const raw = fs.readFileSync(manifestPath, 'utf-8');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(raw);
        } catch (err: any) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({error: err?.message || 'Failed to prepare offline bundle'}));
        }
      });

      server.middlewares.use('/__offline_dist__', (req, res, next) => {
        try {
          const cleanPath = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^[/\\]+/, '');
          const resolved = path.resolve(distDir, cleanPath || 'index.html');
          if (!resolved.startsWith(distDir) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
            return next();
          }
          const ext = path.extname(resolved).toLowerCase();
          res.statusCode = 200;
          res.setHeader('Content-Type', MIME_MAP[ext] || 'application/octet-stream');
          fs.createReadStream(resolved).pipe(res);
        } catch {
          next();
        }
      });
    },
  };
}

export default defineConfig(({command}) => {
  if (command === 'build') {
    process.env.NODE_ENV = 'production';
  }
  return {
    base: './',
    plugins: [react(), tailwindcss(), offlineManifestPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(configDir, '.'),
      },
    },
    build: {
      target: 'es2022',
      minify: true,
      cssMinify: true,
      sourcemap: false,
      modulePreload: { polyfill: false },
      reportCompressedSize: true,
      chunkSizeWarningLimit: 1200,
      rolldownOptions: {
        output: {
          comments: {
            legal: false,
          },
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 40,
              },
              {
                name: 'vendor-firebase',
                test: /node_modules[\\/](firebase|@firebase)[\\/]/,
                priority: 35,
              },
              {
                name: 'vendor-codecs',
                test: /node_modules[\\/](pako|protobufjs|@protobufjs|jszip|upng-js|svga\.lite|libpag|svg-pathdata)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-ui-motion',
                test: /node_modules[\\/](lucide-react|motion|framer-motion)[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-shared',
                test: /node_modules[\\/]/,
                priority: 10,
              },
              {
                name: 'studio-ae-editor',
                test: /[\\/]src[\\/]components[\\/]SvgaAeEditor/,
                priority: 20,
              },
              {
                name: 'studio-layer-editor',
                test: /[\\/]src[\\/]components[\\/]SvgaLayerEditor/,
                priority: 20,
              },
              {
                name: 'engine-motion-tools',
                test: /[\\/]src[\\/]engine[\\/]motionTools/,
                priority: 20,
              },
            ],
          },
        },
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
