import {Component, type ErrorInfo, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {ensurePersistentStorageQuota} from './utils/desktopCacheManager';

void ensurePersistentStorageQuota();

const isEmbedConvertPage =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('embed') === 'convert';

// Register Chromium/Edge PWA File Handling launchQueue consumer IMMEDIATELY at boot
// (before React mounts) so cold-start & warm-start double-clicks on .svga / media files
// on Windows & Android are NEVER missed.
if (typeof window !== 'undefined' && !isEmbedConvertPage) {
  const w = window as any;
  w.__EARLY_LAUNCH_FILES__ = w.__EARLY_LAUNCH_FILES__ || [];
  if (w.launchQueue && typeof w.launchQueue.setConsumer === 'function') {
    try {
      w.launchQueue.setConsumer(async (launchParams: any) => {
        if (!launchParams?.files || launchParams.files.length === 0) return;
        try {
          window.focus();
        } catch {
          // ignore
        }
        for (const handle of launchParams.files) {
          if (!handle || typeof handle.getFile !== 'function') continue;
          try {
            const file = await handle.getFile();
            if (!file) continue;
            if (typeof w.__openExternalMotionFile === 'function') {
              await w.__openExternalMotionFile(file);
            } else {
              w.__EARLY_LAUNCH_FILES__.push(file);
            }
            break;
          } catch (err) {
            console.warn('[PWA LaunchQueue] Failed reading launched file:', err);
          }
        }
      });
    } catch (err) {
      console.warn('[PWA LaunchQueue] Registration skipped:', err);
    }
  }
}

class RootErrorBoundary extends Component<
  {children: ReactNode},
  {hasError: boolean; message: string}
> {
  state = {hasError: false, message: ''};

  static getDerivedStateFromError(error: Error) {
    return {hasError: true, message: error?.message || String(error)};
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[App ErrorBoundary]', error, info);
  }

  handleRecover = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore cleanup errors
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="h-screen w-screen bg-[#07070a] text-[#e8e8ee] flex flex-col items-center justify-center p-6 text-center gap-4"
        >
          <div className="text-lg font-bold">حدث خطأ أثناء تشغيل الواجهة</div>
          <div className="max-w-lg text-xs text-slate-400 break-words font-mono bg-[#11121a] border border-[#232636] rounded-lg px-4 py-3">
            {this.state.message}
          </div>
          <button
            type="button"
            onClick={() => void this.handleRecover()}
            className="px-5 py-2.5 rounded-lg bg-[#7c5cff] hover:bg-[#6a48f5] text-white text-sm font-bold cursor-pointer"
          >
            تحديث وإعادة التشغيل
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
);

// Register PWA Service Worker only in production builds (windows & Android Chrome/Edge).
// In Vite dev mode, actively unregister any stale SW so dev restarts never serve outdated chunks.
if (
  typeof window !== 'undefined' &&
  !isEmbedConvertPage &&
  'serviceWorker' in navigator &&
  !(window as any).__DESKTOP_APP__?.isElectron &&
  window.location.protocol !== 'file:'
) {
  if (import.meta.env.DEV) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .then(() =>
        'caches' in window
          ? caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
          : undefined
      )
      .catch(() => {});
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', {scope: './'})
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch((err) => {
          console.warn('[PWA] Service Worker registration skipped:', err);
        });
    });
  }
}
