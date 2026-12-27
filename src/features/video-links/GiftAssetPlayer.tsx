import React, { useEffect, useRef, useState } from 'react';
import { getBrowserLibpag } from '../../utils/pagEngine';
import { getMediaFormatKind } from '../../utils/videoLinksGallery';
import {
  fetchWithPersistentMediaCache,
  onPersistentCacheCleared,
} from '../../utils/desktopCacheManager';

interface GiftAssetPlayerProps {
  name: string;
  link: string;
  isAr: boolean;
  isDesktopApp?: boolean;
  onErrorFallback?: () => void;
  className?: string;
}

let svgaScriptPromise: Promise<any> | null = null;

function ensureGlobalSvga(): Promise<any> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('SVGA requires browser'));
  }
  const w = window as any;
  if (w.SVGA?.Parser && w.SVGA?.Player) {
    return Promise.resolve(w.SVGA);
  }
  if (svgaScriptPromise) return svgaScriptPromise;

  svgaScriptPromise = new Promise((resolve, reject) => {
    const candidates = ['./svga.min.js', '/svga.min.js'];
    let idx = 0;
    const tryNext = () => {
      if (w.SVGA?.Parser && w.SVGA?.Player) {
        resolve(w.SVGA);
        return;
      }
      if (idx >= candidates.length) {
        svgaScriptPromise = null;
        reject(new Error('Failed to load SVGA player'));
        return;
      }
      const script = document.createElement('script');
      script.src = candidates[idx++];
      script.onload = () => {
        if (w.SVGA?.Parser && w.SVGA?.Player) {
          resolve(w.SVGA);
        } else {
          tryNext();
        }
      };
      script.onerror = tryNext;
      document.head.appendChild(script);
    };
    tryNext();
  });

  return svgaScriptPromise;
}

export const GiftAssetPlayer: React.FC<GiftAssetPlayerProps> = ({
  name,
  link,
  isAr,
  isDesktopApp = false,
  onErrorFallback,
  className = 'h-full w-full',
}) => {
  const kind = getMediaFormatKind(name) !== 'video' ? getMediaFormatKind(name) : getMediaFormatKind(link);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [cacheEpoch, setCacheEpoch] = useState(0);
  const [desktopImageFallbackRaw, setDesktopImageFallbackRaw] = useState(false);
  const [videoStage, setVideoStage] = useState<'asset' | 'raw' | 'stream'>(() =>
    isDesktopApp && /^https?:\/\//i.test(link) ? 'asset' : 'raw'
  );
  const svgaHostRef = useRef<HTMLDivElement | null>(null);
  const pagCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const onErrorFallbackRef = useRef(onErrorFallback);

  useEffect(() => {
    onErrorFallbackRef.current = onErrorFallback;
  }, [onErrorFallback]);

  useEffect(() => {
    return onPersistentCacheCleared(() => {
      setCacheEpoch((prev) => prev + 1);
      setDesktopImageFallbackRaw(false);
      setVideoStage(isDesktopApp && /^https?:\/\//i.test(link) ? 'asset' : 'raw');
    });
  }, [isDesktopApp, link]);

  useEffect(() => {
    setStatus('loading');
    setDesktopImageFallbackRaw(false);
    setVideoStage(isDesktopApp && /^https?:\/\//i.test(link) ? 'asset' : 'raw');
  }, [link, name, isDesktopApp]);

  useEffect(() => {
    if (kind !== 'svga') return;
    let cancelled = false;
    let player: any = null;
    let blobUrl: string | null = null;

    (async () => {
      try {
        setStatus('loading');
        const [SVGA, ab] = await Promise.all([
          ensureGlobalSvga(),
          fetchWithPersistentMediaCache(link, isDesktopApp),
        ]);
        if (cancelled || !svgaHostRef.current) return;

        blobUrl = URL.createObjectURL(new Blob([ab], { type: 'application/octet-stream' }));
        const parser = new SVGA.Parser();
        const videoItem = await new Promise<any>((resolve, reject) => {
          parser.load(blobUrl, resolve, reject);
        });
        if (cancelled || !svgaHostRef.current) return;

        svgaHostRef.current.innerHTML = '';
        player = new SVGA.Player(svgaHostRef.current);
        player.loops = 0;
        player.setContentMode('AspectFit');
        player.setVideoItem(videoItem);
        player.startAnimation();
        setStatus('ready');
      } catch {
        if (!cancelled) {
          setStatus('error');
          onErrorFallbackRef.current?.();
        }
      } finally {
        if (blobUrl) {
          try {
            URL.revokeObjectURL(blobUrl);
          } catch {}
        }
      }
    })();

    return () => {
      cancelled = true;
      try {
        if (player) {
          player.stopAnimation();
          player.clear();
        }
      } catch {}
    };
  }, [kind, link, isDesktopApp, cacheEpoch]);

  useEffect(() => {
    if (kind !== 'pag') return;
    let cancelled = false;
    let pagView: any = null;
    let pagFile: any = null;

    (async () => {
      try {
        setStatus('loading');
        const [PAG, ab] = await Promise.all([
          getBrowserLibpag(),
          fetchWithPersistentMediaCache(link, isDesktopApp),
        ]);
        if (cancelled || !pagCanvasRef.current) return;

        pagFile = await PAG.PAGFile.load(ab);
        if (cancelled || !pagCanvasRef.current) {
          try {
            pagFile.destroy();
          } catch {}
          return;
        }
        const canvas = pagCanvasRef.current;
        canvas.width = Math.max(1, Math.round(pagFile.width() || 500));
        canvas.height = Math.max(1, Math.round(pagFile.height() || 500));
        pagView = await PAG.PAGView.init(pagFile, canvas);
        if (cancelled) {
          try {
            pagView.destroy();
            pagFile.destroy();
          } catch {}
          return;
        }
        pagView.setRepeatCount(0);
        await pagView.play();
        setStatus('ready');
      } catch {
        if (!cancelled) {
          setStatus('error');
          onErrorFallbackRef.current?.();
        }
      }
    })();

    return () => {
      cancelled = true;
      try {
        if (pagView) {
          pagView.stop();
          pagView.destroy();
        }
      } catch {}
      try {
        if (pagFile) {
          pagFile.destroy();
        }
      } catch {}
    };
  }, [kind, link, isDesktopApp, cacheEpoch]);

  if (kind === 'image') {
    const useDesktopCachedImage =
      isDesktopApp && /^https?:\/\//i.test(link) && !desktopImageFallbackRaw;
    const imgSrc = useDesktopCachedImage
      ? `/api/video-links/desktop-cache-asset?url=${encodeURIComponent(link)}${cacheEpoch > 0 ? `&v=${cacheEpoch}` : ''}`
      : link;

    return (
      <div className={`relative flex items-center justify-center ${className}`}>
        <img
          src={imgSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onLoad={() => setStatus('ready')}
          onError={() => {
            if (useDesktopCachedImage) {
              setDesktopImageFallbackRaw(true);
              return;
            }
            setStatus('error');
            onErrorFallback?.();
          }}
          className="h-full w-full object-contain"
        />
        {status === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 p-3 text-center text-xs font-bold text-rose-300">
            {isAr ? 'تعذر تحميل الصورة المتحركة' : 'Failed to load animated image'}
          </div>
        )}
      </div>
    );
  }

  if (kind === 'svga') {
    return (
      <div className={`relative flex items-center justify-center ${className}`}>
        <div ref={svgaHostRef} className="h-full w-full" />
        {status === 'loading' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50 text-xs font-bold text-[#9ef7df]">
            {isAr ? 'جاري تشغيل ملف SVGA...' : 'Loading SVGA...'}
          </div>
        )}
        {status === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/85 p-3 text-center text-xs font-bold text-rose-300">
            {isAr ? 'تعذر تشغيل SVGA مباشرة هنا' : 'Could not preview SVGA directly'}
          </div>
        )}
      </div>
    );
  }

  if (kind === 'pag') {
    return (
      <div className={`relative flex items-center justify-center ${className}`}>
        <canvas ref={pagCanvasRef} className="h-full w-full object-contain" />
        {status === 'loading' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50 text-xs font-bold text-[#9ef7df]">
            {isAr ? 'جاري تشغيل ملف PAG...' : 'Loading PAG...'}
          </div>
        )}
        {status === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/85 p-3 text-center text-xs font-bold text-rose-300">
            {isAr ? 'تعذر تشغيل PAG مباشرة هنا' : 'Could not preview PAG directly'}
          </div>
        )}
      </div>
    );
  }

  const epochSuffix = cacheEpoch > 0 ? `&v=${cacheEpoch}` : '';
  const videoSrc =
    videoStage === 'stream'
      ? `/api/video-links/desktop-stream?url=${encodeURIComponent(link)}${epochSuffix}`
      : videoStage === 'asset'
        ? `/api/video-links/desktop-cache-asset?url=${encodeURIComponent(link)}${epochSuffix}`
        : link;

  return (
    <video
      key={`${link}_${videoStage}_${cacheEpoch}`}
      src={videoSrc}
      controls
      autoPlay
      playsInline
      preload="auto"
      ref={(el) => {
        if (el) el.setAttribute('referrerpolicy', 'no-referrer');
      }}
      onError={() => {
        if (videoStage === 'asset') {
          setVideoStage('raw');
        } else if (isDesktopApp && videoStage !== 'stream') {
          setVideoStage('stream');
        } else {
          onErrorFallback?.();
        }
      }}
      className="h-full w-full object-contain"
    />
  );
};
