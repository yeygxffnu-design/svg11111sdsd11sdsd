import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const APP_VERSION = 'v3.3.0';
const BUILD_TIMESTAMP = new Date().toISOString();
const BUILD_NUMBER = `${new Date().getFullYear()}.${String(new Date().getMonth() + 1).padStart(2, '0')}.${String(new Date().getDate()).padStart(2, '0')}.${String(new Date().getHours()).padStart(2, '0')}${String(new Date().getMinutes()).padStart(2, '0')}`;
const BUILD_ID = `build-${Date.now().toString(36)}`;

function collectDistFilesRecursive(dir: string, baseDir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(baseDir, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      if (rel === 'assets/aistudio') continue;
      results.push(...collectDistFilesRecursive(full, baseDir));
    } else {
      if (rel === 'offline-manifest.json' || rel.endsWith('.map')) continue;
      if (/^assets\/ort-wasm.*\.wasm$/i.test(rel)) continue;
      results.push(rel);
    }
  }
  return results;
}

function versionPlugin(): Plugin {
  const rootDistDir = path.resolve(__dirname, '../../dist');
  return {
    name: 'version-metadata-generator',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({
          version: APP_VERSION,
          buildNumber: BUILD_NUMBER,
          buildTimestamp: BUILD_TIMESTAMP,
          buildId: BUILD_ID,
          environment: 'production'
        }, null, 2)
      });
    },
    writeBundle() {
      if (!fs.existsSync(path.join(rootDistDir, 'index.html'))) return;
      const files = collectDistFilesRecursive(rootDistDir, rootDistDir).sort();
      const manifest = {
        appName: 'MotionTools',
        version: '1.0.24',
        generatedAt: new Date().toISOString(),
        files,
      };
      fs.writeFileSync(
        path.join(rootDistDir, 'offline-manifest.json'),
        JSON.stringify(manifest, null, 2),
        'utf-8'
      );
    }
  };
}

export default defineConfig(({ mode, command }) => {
    if (command === 'build') {
      process.env.NODE_ENV = 'production';
    }
    const env = loadEnv(mode, '.', '');
    return {
      base: './',
      root: __dirname,
      cacheDir: path.resolve(__dirname, '../../node_modules/.vite-genius'),
      server: {
        port: 3000,
        host: '0.0.0.0',
        hmr: false,
        headers: {
          'Cross-Origin-Resource-Policy': 'cross-origin',
          'Access-Control-Allow-Origin': '*',
        },
      },
      plugins: [
        react(), 
        tailwindcss(), 
        versionPlugin()
      ],
      assetsInclude: ['**/*.svga', '**/*.proto', '**/*.wasm'],
      define: {
        '__APP_VERSION__': JSON.stringify(APP_VERSION),
        '__BUILD_TIMESTAMP__': JSON.stringify(BUILD_TIMESTAMP),
        '__BUILD_NUMBER__': JSON.stringify(BUILD_NUMBER),
        '__BUILD_ID__': JSON.stringify(BUILD_ID),
      },
      resolve: {
        alias: [
          {
            find: /^pako$/,
            replacement: path.resolve(__dirname, 'src/shims/pako.ts'),
          },
          {
            find: /^@mediapipe\/selfie_segmentation$/,
            replacement: path.resolve(__dirname, 'src/shims/selfieSegmentation.ts'),
          },
          {
            find: /^libpag$/,
            replacement: path.resolve(__dirname, 'src/shims/libpag.ts'),
          },
          {
            find: '@',
            replacement: path.resolve(__dirname, '.'),
          },
        ],
        dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime']
      },
      optimizeDeps: {
        include: [
          'react',
          'react-dom',
          'react-dom/client',
          'react/jsx-runtime',
          'react/jsx-dev-runtime',
          'lucide-react',
          'protobufjs',
          'pako',
          'jszip',
          'fflate',
          'motion/react'
        ]
      },
      build: {
        outDir: path.resolve(__dirname, '../../dist/svga-genius'),
        emptyOutDir: true,
        sourcemap: false,
        minify: true,
        cssMinify: true,
        cssCodeSplit: true,
        modulePreload: { polyfill: false },
        target: 'es2022',
        chunkSizeWarningLimit: 2000,
        rolldownOptions: {
          treeshake: true,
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
                  name: 'vendor-pdf',
                  test: /node_modules[\\/](jspdf|pdf-lib|pdfjs-dist)[\\/]/,
                  priority: 35,
                },
                {
                  name: 'vendor-ffmpeg',
                  test: /node_modules[\\/]@ffmpeg[\\/]/,
                  priority: 30,
                },
                {
                  name: 'vendor-firebase',
                  test: /node_modules[\\/](firebase|@firebase)[\\/]/,
                  priority: 30,
                },
                {
                  name: 'vendor-icons',
                  test: /node_modules[\\/]lucide-react[\\/]/,
                  priority: 25,
                },
                {
                  name: 'vendor-compression',
                  test: /node_modules[\\/](pako|jszip|fflate)[\\/]/,
                  priority: 25,
                },
                {
                  name: 'vendor-3d-motion',
                  test: /node_modules[\\/](motion|framer-motion)[\\/]/,
                  priority: 25,
                },
              ],
            },
          },
        },
      }
    };
});
