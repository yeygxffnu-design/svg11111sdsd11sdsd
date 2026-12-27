import { useEffect, useRef, useState } from 'react';
import { reportViewResourceState } from '../utils/resourceFocusManager';

export const SMART_ASSET_CUTTER_ADDON_ID = 'smart_asset_cutter' as const;
export const SMART_ASSET_CUTTER_PORTAL_URL = './smart-asset-cutter/index.html';

export interface SmartAssetCutterPortalProps {
  mounted: boolean;
  active: boolean;
  isAr: boolean;
  onClose?: () => void;
}

/**
 * Standalone, isolated host wrapper for Smart Asset Cutter.
 * Serves the exact uploaded HTML/CSS/JS + jszip.min.js untouched inside an iframe
 * (`public/smart-asset-cutter/`) so its design, engine, and library stay 100% intact.
 */
export function SmartAssetCutterStandalonePortal({
  mounted,
  active,
  isAr,
  onClose,
}: SmartAssetCutterPortalProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const win = frameRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage({ type: 'MOTIONTOOLS_VIEW_ACTIVE', viewId: 'smart-asset-cutter', active }, '*');
    } catch {}
  }, [active]);

  useEffect(() => {
    if (!mounted && !active) {
      reportViewResourceState('smart-asset-cutter', { activeJobs: 0, hasLoadedWork: false });
    }
  }, [mounted, active]);

  const handleReload = () => {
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
      id="smart-asset-cutter"
      style={{
        flexDirection: 'column',
        background: '#111620',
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
            background: '#111620',
          }}
        >
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            style={{
              height: '34px',
              minHeight: '34px',
              padding: '0 10px',
              background: '#171d27',
              borderBottom: '1px solid #293342',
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
                  background: '#202838',
                  border: '1px solid #3a4658',
                  color: '#e6cf9c',
                  fontSize: '12px',
                  flexShrink: 0,
                }}
              >
                ✂
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 800,
                  color: '#dfe6ef',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {isAr
                  ? 'Smart Asset Cutter — القص الذكي للعناصر'
                  : 'Smart Asset Cutter — Intelligent Asset Extraction'}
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
                  border: '1px solid #293342',
                  background: '#1c2330',
                  color: '#dfe6ef',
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
                  border: '1px solid #5c5a45',
                  background: '#23251f',
                  color: '#e6cf9c',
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

          <iframe
            key={reloadNonce}
            ref={frameRef}
            src={SMART_ASSET_CUTTER_PORTAL_URL}
            id="smartAssetCutterPortalFrame"
            title="Smart Asset Cutter — القص الذكي للعناصر"
            allow="clipboard-read; clipboard-write; fullscreen"
            onLoad={(e) => {
              try {
                e.currentTarget.contentWindow?.postMessage(
                  { type: 'MOTIONTOOLS_VIEW_ACTIVE', viewId: 'smart-asset-cutter', active },
                  '*'
                );
              } catch {}
            }}
            style={{
              flex: 1,
              width: '100%',
              height: '100%',
              border: 'none',
              display: 'block',
              background: '#111620',
            }}
          />
        </div>
      )}
    </section>
  );
}

export default SmartAssetCutterStandalonePortal;
