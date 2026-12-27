import { useEffect, useRef } from 'react';
import { getFeatureFreeAttemptsStatus } from '../../utils/platformStore';
import { reportViewResourceState } from '../../utils/resourceFocusManager';

interface GiftsStudioViewProps {
  mounted: boolean;
  active: boolean;
  bgExportActive?: boolean;
  language: 'ar' | 'en';
  isAr: boolean;
  giftStudioAttemptStatus: ReturnType<typeof getFeatureFreeAttemptsStatus>;
  effectiveIsPro: boolean;
}

export function GiftsStudioView({
  mounted,
  active,
  bgExportActive = false,
  language,
  isAr,
  giftStudioAttemptStatus,
  effectiveIsPro,
}: GiftsStudioViewProps) {
  const initialLangRef = useRef(language);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    reportViewResourceState('gifts', {
      activeJobs: bgExportActive ? 1 : 0,
    });
  }, [bgExportActive]);

  useEffect(() => {
    const applyFullscreenState = (isOpen: boolean) => {
      try {
        document.body.classList.toggle('sc3d-modal-open', isOpen);
        sectionRef.current?.classList.toggle('sc3d-fullscreen-host', isOpen);
      } catch {}
    };

    const onMessage = (e: MessageEvent) => {
      const frameWin = frameRef.current?.contentWindow;
      if (!frameWin || e.source !== frameWin) return;
      const d = e.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'MOTIONTOOLS_3D_MODAL_FULLSCREEN') {
        applyFullscreenState(!!d.open);
      } else if (d.type === 'MOTIONTOOLS_3D_NATIVE_FULLSCREEN') {
        try {
          if (document.fullscreenElement) {
            void document.exitFullscreen().catch(() => {});
          } else {
            const target = sectionRef.current || document.documentElement;
            void target.requestFullscreen?.().catch(() => {});
          }
        } catch {}
      }
    };

    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      applyFullscreenState(false);
    };
  }, []);

  useEffect(() => {
    if (!active && !bgExportActive) {
      try {
        document.body.classList.remove('sc3d-modal-open');
        sectionRef.current?.classList.remove('sc3d-fullscreen-host');
      } catch {}
    }
  }, [active, bgExportActive]);

  useEffect(() => {
    if (!mounted && !active && !bgExportActive) {
      reportViewResourceState('gifts', { activeJobs: 0, hasLoadedWork: false });
      return;
    }
    const checkLoaded = () => {
      const doc = frameRef.current?.contentDocument;
      if (!doc) return;
      try {
        const hasCards = Boolean(doc.querySelector('.card'));
        reportViewResourceState('gifts', {
          activeJobs: bgExportActive ? 1 : 0,
          hasLoadedWork: hasCards,
        });
      } catch {}
    };
    checkLoaded();
    if (!active) return;
    const timer = window.setInterval(checkLoaded, 3000);
    return () => window.clearInterval(timer);
  }, [mounted, active, bgExportActive]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !frame.contentWindow) return;
    try {
      frame.contentWindow.postMessage(
        { type: 'MOTIONTOOLS_VIEW_ACTIVE', viewId: 'gifts', active: active || bgExportActive },
        '*'
      );
      if (active) {
        frame.contentWindow.postMessage({ type: 'MOTIONTOOLS_STUDIO_ACTIVATED' }, '*');
      } else if (!bgExportActive) {
        frame.contentWindow.postMessage({ type: 'MOTIONTOOLS_STUDIO_DEACTIVATED' }, '*');
      }
    } catch (err) {}
  }, [active, bgExportActive]);

  return (
    <section
      ref={sectionRef}
      className={`view view-full${bgExportActive && !active ? ' bg-export-alive' : ''}`}
      id="gifts"
    >
      {(mounted || active || bgExportActive) && (
        <iframe
          ref={frameRef}
          src={`./gifts-studio.html?v=sc3d_fix_42&lang=${initialLangRef.current}`}
          id="giftsStudioFrame"
          allow="fullscreen"
          allowFullScreen
          title={isAr ? 'استوديو الهدايا' : 'Gift Files Studio'}
          onLoad={(e) => {
            const frame = e.currentTarget;
            if (frame && frame.contentWindow) {
              try {
                frame.contentWindow.postMessage(
                  {
                    type: 'MOTIONTOOLS_LANGUAGE_CHANGE',
                    language,
                  },
                  '*'
                );
                frame.contentWindow.postMessage(
                  {
                    type: 'MOTIONTOOLS_PRO_ATTEMPTS_UPDATE',
                    featureKey: 'gifts_studio',
                    status: giftStudioAttemptStatus,
                    effectiveIsPro,
                  },
                  '*'
                );
                frame.contentWindow.postMessage(
                  {
                    type: active || bgExportActive ? 'MOTIONTOOLS_STUDIO_ACTIVATED' : 'MOTIONTOOLS_STUDIO_DEACTIVATED',
                  },
                  '*'
                );
              } catch (err) {}
            }
          }}
          style={{
            width: '100%',
            height: '100%',
            border: 'none',
            display: 'block',
            background: '#0b0e1a',
          }}
        />
      )}
    </section>
  );
}
