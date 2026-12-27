let loadingPromise: Promise<any> | null = null;

function ensureLibpagGlobal(): Promise<any> {
  const w = window as any;
  if (w.libpag?.PAGInit) return Promise.resolve(w.libpag);
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const candidates = [
      '../lib/libpag.min.js',
      '/lib/libpag.min.js',
      './lib/libpag.min.js',
      'https://cdn.jsdelivr.net/npm/libpag@4.3.45/lib/libpag.min.js',
    ];
    for (const src of candidates) {
      try {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script');
          s.src = src;
          s.async = true;
          s.onload = () => resolve();
          s.onerror = () => reject(new Error(`Failed to load ${src}`));
          document.head.appendChild(s);
        });
        if (w.libpag?.PAGInit) return w.libpag;
      } catch {}
    }
    loadingPromise = null;
    throw new Error('libpag runtime failed to load');
  })();

  return loadingPromise;
}

let cachedWasmBinary: ArrayBuffer | null = null;
let wasmFetchPromise: Promise<ArrayBuffer | null> | null = null;

async function ensurePagWasmBinary(): Promise<ArrayBuffer | null> {
  const w = window as any;
  if (w.__pagWasm instanceof ArrayBuffer) return w.__pagWasm;
  if (cachedWasmBinary) return cachedWasmBinary;
  if (wasmFetchPromise) return wasmFetchPromise;

  wasmFetchPromise = (async () => {
    const wasmCandidates = [
      '../lib/libpag.wasm',
      '/lib/libpag.wasm',
      './lib/libpag.wasm',
      'https://cdn.jsdelivr.net/npm/libpag@4.3.45/lib/libpag.wasm',
    ];
    for (const wu of wasmCandidates) {
      try {
        const res = await fetch(wu);
        if (res.ok) {
          const ab = await res.arrayBuffer();
          if (ab.byteLength > 1024) {
            cachedWasmBinary = ab;
            w.__pagWasm = ab;
            return ab;
          }
        }
      } catch {}
    }
    wasmFetchPromise = null;
    return null;
  })();

  return wasmFetchPromise;
}

export async function PAGInit(opts?: { locateFile?: (file: string) => string }) {
  const lp = await ensureLibpagGlobal();
  const wasmBinary = await ensurePagWasmBinary();
  return lp.PAGInit({
    ...(wasmBinary ? { wasmBinary } : {}),
    locateFile: (file: string) => {
      if (file.endsWith('.wasm')) {
        return opts?.locateFile ? opts.locateFile(file) : '../lib/libpag.wasm';
      }
      return opts?.locateFile ? opts.locateFile(file) : file;
    },
  });
}

export default { PAGInit };

