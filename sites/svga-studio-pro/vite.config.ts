import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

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

function offlineManifestSyncPlugin(): Plugin {
  const rootDistDir = path.resolve(__dirname, '../../dist');
  return {
    name: 'studio-pro-offline-manifest-sync',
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
    },
  };
}

export default defineConfig(({ command }) => {
  if (command === 'build') {
    process.env.NODE_ENV = 'production';
  }
  return {
    base: './',
    root: __dirname,
    cacheDir: path.resolve(__dirname, '../../node_modules/.vite-svga-studio-pro'),
    server: {
      port: 3000,
      host: '0.0.0.0',
      hmr: false,
    },
    plugins: [react(), tailwindcss(), offlineManifestSyncPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
      dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
    },
    build: {
      outDir: path.resolve(__dirname, '../../dist/svga-studio-pro'),
      emptyOutDir: true,
      sourcemap: false,
      minify: true,
      cssMinify: true,
      modulePreload: { polyfill: false },
      target: 'es2022',
      chunkSizeWarningLimit: 1200,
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
                name: 'vendor-icons',
                test: /node_modules[\\/]lucide-react[\\/]/,
                priority: 30,
              },
            ],
          },
        },
      },
    },
  };
});
