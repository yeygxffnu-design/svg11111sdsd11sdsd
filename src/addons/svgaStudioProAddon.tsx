import { useEffect, useRef, useState } from 'react';
import { reportViewResourceState } from '../utils/resourceFocusManager';

export const SVGA_STUDIO_PRO_ADDON_ID = 'svga_studio_pro' as const;
export const SVGA_STUDIO_PRO_PORTAL_URL = './svga-studio-pro/index.html';

export interface SvgaStudioProPortalProps {
  mounted: boolean;
  active: boolean;
  isAr: boolean;
  onClose?: () => void;
}

/**
 * Standalone, isolated host wrapper for the SVGA Studio Pro AI Motion Editor.
 * Runs inside an isolated iframe + Vite bundle (`dist/svga-studio-pro/`) so
 * zero modules or chunks leak into the core MotionTools bundle.
 */
export function SvgaStudioProStandalonePortal({
  mounted,
  active,
  isAr,
  onClose,
}: SvgaStudioProPortalProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const portalSrc = `${SVGA_STUDIO_PRO_PORTAL_URL}?lang=${isAr ? 'ar' : 'en'}`;

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    let cancelled = false;
    const prefetchId = 'svga-studio-pro-prefetch';
    const runPrefetch = () => {
      if (cancelled) return;
      try {
        if (!document.getElementById(prefetchId)) {
          const link = document.createElement('link');
          link.id = prefetchId;
          link.rel = 'prefetch';
          link.as = 'document';
          link.href = SVGA_STUDIO_PRO_PORTAL_URL;
          document.head.appendChild(link);
        }
        // Warm local desktop/browser HTTP cache for the editor shell + referenced bundles without mounting an active iframe.
        void fetch(SVGA_STUDIO_PRO_PORTAL_URL, { cache: 'force-cache' })
          .then((res) => (res.ok ? res.text() : ''))
          .then((html) => {
            if (cancelled || !html) return;
            const matches = html.match(/(?:\.\/)?assets\/[^"'\s)>]+\.(?:js|css)/gi) || [];
            const seen = new Set<string>();
            for (const rel of matches.slice(0, 10)) {
              const cleaned = rel.replace(/^\.\//, '');
              if (seen.has(cleaned)) continue;
              seen.add(cleaned);
              void fetch(`./svga-studio-pro/${cleaned}`, { cache: 'force-cache' }).catch(() => {});
            }
          })
          .catch(() => {});
      } catch {}
    };
    const winAny = window as Window & {
      motionToolsDesktop?: unknown;
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const delay = winAny.motionToolsDesktop ? 900 : 2200;
    const timer = window.setTimeout(() => {
      if (typeof winAny.requestIdleCallback === 'function') {
        winAny.requestIdleCallback(runPrefetch, { timeout: 2500 });
      } else {
        runPrefetch();
      }
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const win = frameRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage({ type: 'MOTIONTOOLS_VIEW_ACTIVE', viewId: 'svga-studio-pro', active }, '*');
    } catch {}
  }, [active]);

  useEffect(() => {
    if (!mounted && !active) {
      reportViewResourceState('svga-studio-pro', { activeJobs: 0, hasLoadedWork: false });
      return;
    }
    const onMessage = (ev: MessageEvent) => {
      if (ev.source !== frameRef.current?.contentWindow) return;
      const d = ev.data;
      if (!d || d.type !== 'MOTIONTOOLS_VIEW_RESOURCE_STATE') return;
      reportViewResourceState('svga-studio-pro', {
        activeJobs: Number(d.activeJobs) || 0,
        hasLoadedWork: Boolean(d.hasLoadedWork),
      });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [mounted, active]);

  const handleReload = () => {
    setIframeLoaded(false);
    setReloadNonce((n) => n + 1);
  };

  const handleToggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.()
        .then(() => setIsFullscreen(true))
        .catch(() => {});
    } else {
      document.exitFullscreen?.()
        .then(() => setIsFullscreen(false))
        .catch(() => {});
    }
  };

  return (
    <section
      ref={containerRef}
      className="view view-full"
      id="svga-studio-pro"
      style={{
        flexDirection: 'column',
        background: '#07070a',
      }}
    >
      {(mounted || active) && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            height: '100%',
            overflow: 'hidden',
            background: '#07070a',
          }}
        >
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            style={{
              height: '34px',
              minHeight: '34px',
              padding: '0 10px',
              background: '#0d0d12',
              borderBottom: '1px solid #1e1e28',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '22px',
                  height: '22px',
                  borderRadius: '6px',
                  background: 'linear-gradient(135deg, #7c5cff, #a855f7)',
                  fontSize: '12px',
                  boxShadow: '0 0 10px rgba(124, 92, 255, 0.45)',
                  flexShrink: 0,
                }}
              >
                ✨
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 800,
                  color: '#e8e8ee',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {isAr
                  ? 'استوديو مؤثرات SVGA Pro — محرر الطبقات والتوليد الذكي'
                  : 'SVGA Studio Pro — AI Motion & VFX Layer Editor'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
              <button
                type="button"
                onClick={handleReload}
                title={isAr ? 'تحديث النافذة' : 'Reload Window'}
                style={{
                  padding: '3px 9px',
                  borderRadius: '6px',
                  border: '1px solid #1e1e28',
                  background: '#13131c',
                  color: '#e8e8ee',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <span>🔄</span>
                <span>{isAr ? 'تحديث' : 'Reload'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleFullscreen}
                title={isAr ? 'ملء الشاشة' : 'Toggle Fullscreen'}
                style={{
                  padding: '3px 9px',
                  borderRadius: '6px',
                  border: '1px solid rgba(124, 92, 255, 0.5)',
                  background: 'rgba(124, 92, 255, 0.16)',
                  color: '#b79cff',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <span>{isFullscreen ? '🗗' : '⛶'}</span>
                <span>
                  {isFullscreen
                    ? isAr
                      ? 'تصغير'
                      : 'Exit Full'
                    : isAr
                      ? 'ملء الشاشة'
                      : 'Fullscreen'}
                </span>
              </button>

              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  title={isAr ? 'إغلاق والعودة' : 'Close & Return'}
                  style={{
                    padding: '3px 9px',
                    borderRadius: '6px',
                    border: '1px solid rgba(244, 63, 94, 0.45)',
                    background: 'rgba(244, 63, 94, 0.14)',
                    color: '#fecdd3',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <span>✕</span>
                  <span>{isAr ? 'إغلاق' : 'Close'}</span>
                </button>
              )}
            </div>
          </div>

          <div
            style={{
              position: 'relative',
              flex: 1,
              width: '100%',
              height: '100%',
              overflow: 'hidden',
              background: '#07070a',
            }}
          >
            {!iframeLoaded && (
              <div
                dir={isAr ? 'rtl' : 'ltr'}
                aria-busy="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 2,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '14px',
                  background:
                    'radial-gradient(circle at 50% 42%, rgba(124, 92, 255, 0.14), rgba(7, 7, 10, 0.98) 58%)',
                  pointerEvents: 'none',
                }}
              >
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '14px',
                    background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.22), rgba(168, 85, 247, 0.16))',
                    border: '1px solid rgba(124, 92, 255, 0.42)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 0 28px rgba(124, 92, 255, 0.28)',
                  }}
                >
                  <div
                    className="w-6 h-6 rounded-full border-2 border-violet-400/25 border-t-violet-400 animate-spin"
                  />
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '14px', fontWeight: 800, color: '#f4f4f8', letterSpacing: '0.01em' }}>
                    {isAr ? 'استوديو مؤثرات SVGA Pro' : 'SVGA Studio Pro'}
                  </div>
                  <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#9ca3af', marginTop: '4px' }}>
                    {isAr ? 'جاري فتح المحرر بسرعة عالية...' : 'Opening editor instantly...'}
                  </div>
                </div>
              </div>
            )}

            <iframe
              key={reloadNonce}
              ref={frameRef}
              src={portalSrc}
              id="svgaStudioProPortalFrame"
              loading="eager"
              title={isAr ? 'استوديو مؤثرات SVGA Pro' : 'SVGA Studio Pro Editor'}
              allow="clipboard-read; clipboard-write; fullscreen; autoplay"
              onLoad={(e) => {
                setIframeLoaded(true);
                try {
                  e.currentTarget.contentWindow?.postMessage(
                    { type: 'MOTIONTOOLS_VIEW_ACTIVE', viewId: 'svga-studio-pro', active },
                    '*'
                  );
                } catch {}
              }}
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
                display: 'block',
                background: '#07070a',
                opacity: iframeLoaded ? 1 : 0,
                transition: 'opacity 180ms ease-out',
              }}
            />
          </div>
        </div>
      )}
    </section>
  );
}

export default SvgaStudioProStandalonePortal;
