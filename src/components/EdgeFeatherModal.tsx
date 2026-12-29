import { useEffect, useMemo, useRef, useState } from 'react';
import {
  EDGE_FEATHER_STYLE_PRESETS,
  EdgeFeatherConfig,
  EdgeFeatherFadeCurve,
  EdgeFeatherStyle,
  EdgeFeatherStyleCategory,
  MAX_EDGE_FEATHER_MARGIN_PCT,
  clampEdgeFeatherMargin,
  applyEdgeFeatherToContext,
  formatDurationSec,
  getEdgeFeatherMaskCanvas,
  getMiniFeatherPreviewDataUrl,
  isApertureFeatherStyle,
} from '../utils/edgeFeather';

interface EdgeFeatherModalProps {
  open: boolean;
  config: EdgeFeatherConfig;
  isAr?: boolean;
  onClose: () => void;
  onApply: (nextConfig: EdgeFeatherConfig) => void;
}

type DragSide = 'top' | 'bottom' | 'left' | 'right' | null;

export default function EdgeFeatherModal({
  open,
  config,
  isAr = true,
  onClose,
  onApply,
}: EdgeFeatherModalProps) {
  // Margin & Feather state (disabled by default until user explicitly uses/enables it)
  const [featherEnabled, setFeatherEnabled] = useState<boolean>(Boolean(config.enabled));
  const [topMargin, setTopMargin] = useState<number>(config.enabled ? config.topMargin : 0);
  const [bottomMargin, setBottomMargin] = useState<number>(config.enabled ? config.bottomMargin : 0);
  const [leftMargin, setLeftMargin] = useState<number>(config.enabled ? config.leftMargin : 0);
  const [rightMargin, setRightMargin] = useState<number>(config.enabled ? config.rightMargin : 0);
  const [featherRadius, setFeatherRadius] = useState<number>(config.enabled ? config.featherRadius : 0);
  const [featherStyle, setFeatherStyle] = useState<EdgeFeatherStyle>(config.featherStyle ?? 'smooth');
  const [noiseScale, setNoiseScale] = useState<number>(config.noiseScale ?? 46);
  const [noiseStrength, setNoiseStrength] = useState<number>(config.noiseStrength ?? 78);
  const [noiseSoftness, setNoiseSoftness] = useState<number>(config.noiseSoftness ?? 68);
  const [noiseSeed, setNoiseSeed] = useState<number>(config.noiseSeed ?? 42);
  const [fadeCurve, setFadeCurve] = useState<EdgeFeatherFadeCurve>(config.fadeCurve ?? 'smooth');
  const [previewMaskMode, setPreviewMaskMode] = useState<'normal' | 'split' | 'mask'>('normal');
  const [styleCategory, setStyleCategory] = useState<'all' | EdgeFeatherStyleCategory>('all');
  const [draggingSide, setDraggingSide] = useState<DragSide>(null);
  const [isBaking, setIsBaking] = useState<boolean>(false);

  // Time & Duration Trim state
  const [trimEnabled, setTrimEnabled] = useState<boolean>(Boolean(config.trimEnabled));
  const [totalDuration, setTotalDuration] = useState<number>(config.totalDuration || 4.0);
  const [totalFrames, setTotalFrames] = useState<number>(config.totalFrames || 60);
  const [fps, setFps] = useState<number>(config.fps || 15);
  const [trimStartTime, setTrimStartTime] = useState<number>(config.trimStartTime ?? 0);
  const [trimEndTime, setTrimEndTime] = useState<number>(config.trimEndTime ?? 4.0);
  const [playbackTime, setPlaybackTime] = useState<number>(0);
  const [isPlayingTrim, setIsPlayingTrim] = useState<boolean>(true);
  const [draggingThumb, setDraggingThumb] = useState<'start' | 'end' | null>(null);
  const [filmstripThumbs, setFilmstripThumbs] = useState<string[]>([]);

  const [aspectSize, setAspectSize] = useState<{ w: number; h: number }>({ w: 420, h: 420 });
  const [bgState, setBgState] = useState<{ type: 'chk' | 'color' | 'image'; val: string }>({
    type: 'chk',
    val: 'chk',
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewBoxRef = useRef<HTMLDivElement | null>(null);
  const timelineTrackRef = useRef<HTMLDivElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);
  const trimDragStateRef = useRef<{ totalDuration: number; trimStartTime: number; trimEndTime: number }>({
    totalDuration: 4.0,
    trimStartTime: 0,
    trimEndTime: 4.0,
  });
  trimDragStateRef.current = { totalDuration, trimStartTime, trimEndTime };

  const livePreviewStateRef = useRef<{
    featherEnabled: boolean;
    topMargin: number;
    bottomMargin: number;
    leftMargin: number;
    rightMargin: number;
    featherRadius: number;
    featherStyle: EdgeFeatherStyle;
    noiseScale: number;
    noiseStrength: number;
    noiseSoftness: number;
    noiseSeed: number;
    fadeCurve: EdgeFeatherFadeCurve;
    previewMaskMode: 'normal' | 'split' | 'mask';
    trimEnabled: boolean;
    trimStartTime: number;
    trimEndTime: number;
    isPlayingTrim: boolean;
    draggingThumb: 'start' | 'end' | null;
  }>({
    featherEnabled,
    topMargin,
    bottomMargin,
    leftMargin,
    rightMargin,
    featherRadius,
    featherStyle,
    noiseScale,
    noiseStrength,
    noiseSoftness,
    noiseSeed,
    fadeCurve,
    previewMaskMode,
    trimEnabled,
    trimStartTime,
    trimEndTime,
    isPlayingTrim,
    draggingThumb,
  });
  livePreviewStateRef.current = {
    featherEnabled,
    topMargin,
    bottomMargin,
    leftMargin,
    rightMargin,
    featherRadius,
    featherStyle,
    noiseScale,
    noiseStrength,
    noiseSoftness,
    noiseSeed,
    fadeCurve,
    previewMaskMode,
    trimEnabled,
    trimStartTime,
    trimEndTime,
    isPlayingTrim,
    draggingThumb,
  };

  const selectPreviewBg = (val: string, isImage = false) => {
    if (isImage) {
      setBgState({ type: 'image', val });
      (window as any).__applyGiftBg?.(val, true);
    } else if (val === 'chk') {
      setBgState({ type: 'chk', val: 'chk' });
      (window as any).__applyGiftBg?.('chk', false);
    } else {
      setBgState({ type: 'color', val });
      (window as any).__applyGiftBg?.(val, false);
    }
  };

  // Detect loaded animation information only when modal transitions closed -> open
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    let detectedDuration = 4.0;
    let detectedFrames = 60;
    let detectedFps = 15;

    // 1. Try from motion engine state (prefer original natural duration so users can adjust/widen an existing trim)
    if (typeof (window as any).__getMotionAnimationState === 'function') {
      const state = (window as any).__getMotionAnimationState();
      if (state) {
        const useFps = state.naturalFps && state.naturalFps > 0 ? state.naturalFps : state.fps;
        const useN = state.naturalFrames && state.naturalFrames > 0 ? state.naturalFrames : state.n;
        const useDur =
          state.naturalDuration && state.naturalDuration > 0 ? state.naturalDuration : state.duration;
        if (useFps && useFps > 0) detectedFps = Math.round(useFps);
        if (useN && useN > 0) detectedFrames = useN;
        if (useDur && useDur > 0) detectedDuration = Number(useDur.toFixed(2));
        else if (detectedFrames > 0 && detectedFps > 0) {
          detectedDuration = Number((detectedFrames / detectedFps).toFixed(2));
        }
      }
    }

    // 2. Try from DOM elements in #view (video or canvas)
    const viewVideo = document.querySelector('#view video') as HTMLVideoElement | null;
    if (viewVideo && viewVideo.duration > 0 && Number.isFinite(viewVideo.duration)) {
      detectedDuration = Number(viewVideo.duration.toFixed(2));
      detectedFrames = Math.max(1, Math.round(detectedDuration * detectedFps));
    } else {
      // 3. Fallback to #info block when no live engine/video duration is present
      const infoText = document.getElementById('info')?.innerText || '';
      const durMatch = infoText.match(/Duration:\s*([\d.]+)\s*S/i);
      if (durMatch && durMatch[1]) {
        const parsedDur = parseFloat(durMatch[1]);
        if (parsedDur > 0) detectedDuration = Number(parsedDur.toFixed(2));
      }
      const fpsMatch = infoText.match(/Frame Rate:\s*([\d.]+)\s*FPS/i);
      if (fpsMatch && fpsMatch[1]) {
        const parsedFps = parseFloat(fpsMatch[1]);
        if (parsedFps > 0) detectedFps = Math.round(parsedFps);
      }
      const framesMatch = infoText.match(/Frames:\s*(\d+)/i) || infoText.match(/Image Count:\s*(\d+)/i);
      if (framesMatch && framesMatch[1]) {
        const parsedFrames = parseInt(framesMatch[1], 10);
        if (parsedFrames > 0) detectedFrames = parsedFrames;
      }
    }

    // 4. Try from #trim inputs if user had already entered values
    const domTrimChecked = (document.getElementById('trim') as HTMLInputElement | null)?.checked;
    const domTrimStart = parseFloat((document.getElementById('trimStart') as HTMLInputElement | null)?.value || '');
    const domTrimEnd = parseFloat((document.getElementById('trimEnd') as HTMLInputElement | null)?.value || '');

    setTotalDuration(detectedDuration);
    setTotalFrames(detectedFrames);
    setFps(detectedFps);

    // Initial trim values
    if (config.trimEnabled && config.trimEndTime !== undefined && config.trimEndTime > 0) {
      const s = Math.max(0, Math.min(detectedDuration - 0.05, config.trimStartTime || 0));
      const e = Math.max(s + 0.05, Math.min(detectedDuration, config.trimEndTime));
      setTrimEnabled(true);
      setTrimStartTime(Number(s.toFixed(2)));
      setTrimEndTime(Number(e.toFixed(2)));
      setPlaybackTime(s);
    } else if (domTrimChecked && domTrimEnd > 0) {
      const s = Math.max(0, Math.min(detectedDuration - 0.05, domTrimStart || 0));
      const e = Math.max(s + 0.05, Math.min(detectedDuration, domTrimEnd));
      setTrimEnabled(true);
      setTrimStartTime(Number(s.toFixed(2)));
      setTrimEndTime(Number(e.toFixed(2)));
      setPlaybackTime(s);
    } else {
      setTrimEnabled(Boolean(config.trimEnabled));
      setTrimStartTime(0);
      setTrimEndTime(detectedDuration);
      setPlaybackTime(viewVideo && Number.isFinite(viewVideo.currentTime) ? viewVideo.currentTime : 0);
    }

    // Background preview syncing
    const stageBg = (window as any).__getGiftBg?.();
    if (stageBg && stageBg.type) {
      setBgState({
        type: stageBg.type,
        val: stageBg.type === 'chk' ? 'chk' : stageBg.val,
      });
    }

    // Margins and feather radius — NEVER auto-activate when config.enabled is false
    setFeatherStyle(config.featherStyle ?? 'smooth');
    setNoiseScale(config.noiseScale ?? 46);
    setNoiseStrength(config.noiseStrength ?? 78);
    setNoiseSoftness(config.noiseSoftness ?? 68);
    setNoiseSeed(config.noiseSeed ?? 42);
    setFadeCurve(config.fadeCurve ?? 'smooth');
    if (config.enabled) {
      setFeatherEnabled(true);
      setTopMargin(config.topMargin);
      setBottomMargin(config.bottomMargin);
      setLeftMargin(config.leftMargin);
      setRightMargin(config.rightMargin);
      setFeatherRadius(config.featherRadius);
    } else {
      setFeatherEnabled(false);
      setTopMargin(0);
      setBottomMargin(0);
      setLeftMargin(0);
      setRightMargin(0);
      setFeatherRadius(0);
    }
  }, [open, config]);

  // Extract video/animation frame snapshots for the timeline track filmstrip
  useEffect(() => {
    if (!open) {
      setFilmstripThumbs([]);
      return;
    }
    let isCancelled = false;

    const extractSnapshots = async () => {
      // 1. Try video element snapshot sampling
      const viewVideo = document.querySelector('#view video') as HTMLVideoElement | null;
      if (viewVideo && (viewVideo.currentSrc || viewVideo.src) && totalDuration > 0) {
        const tempVid = document.createElement('video');
        tempVid.crossOrigin = 'anonymous';
        tempVid.muted = true;
        tempVid.playsInline = true;
        tempVid.src = viewVideo.currentSrc || viewVideo.src;

        await new Promise((res) => {
          const onLoaded = () => res(true);
          tempVid.addEventListener('loadeddata', onLoaded, { once: true });
          tempVid.addEventListener('error', () => res(false), { once: true });
          setTimeout(() => res(false), 900);
        });

        const count = 10;
        const thumbs: string[] = [];
        const offCanvas = document.createElement('canvas');
        offCanvas.width = 90;
        offCanvas.height = 54;
        const offCtx = offCanvas.getContext('2d');

        for (let i = 0; i < count; i++) {
          if (isCancelled) break;
          const targetTime = Math.min(totalDuration - 0.01, (i / (count - 1)) * totalDuration);
          try {
            tempVid.currentTime = Math.max(0, targetTime);
          } catch (_) {}

          await new Promise((res) => {
            const onSeek = () => {
              tempVid.removeEventListener('seeked', onSeek);
              res(true);
            };
            tempVid.addEventListener('seeked', onSeek);
            setTimeout(res, 180);
          });

          if (offCtx && tempVid.videoWidth > 0 && tempVid.videoHeight > 0) {
            offCtx.clearRect(0, 0, 90, 54);
            try {
              offCtx.drawImage(tempVid, 0, 0, 90, 54);
              thumbs.push(offCanvas.toDataURL('image/jpeg', 0.65));
            } catch (_) {}
          }
        }

        if (!isCancelled && thumbs.length > 0) {
          setFilmstripThumbs(thumbs);
          return;
        }
      }

      // 2. Fallback: canvas element snapshot sampling
      const stageCanvas = document.querySelector('#view canvas') as HTMLCanvasElement | null;
      if (stageCanvas && stageCanvas.width > 0 && stageCanvas.height > 0 && totalDuration > 0) {
        const initialPlaybackTime = (document.querySelector('#view video') as HTMLVideoElement | null)?.currentTime || 0;
        const count = 10;
        const thumbs: string[] = [];
        const offCanvas = document.createElement('canvas');
        offCanvas.width = 90;
        offCanvas.height = 54;
        const offCtx = offCanvas.getContext('2d');

        for (let i = 0; i < count; i++) {
          if (isCancelled) break;
          const targetTime = Math.min(totalDuration, (i / (count - 1)) * totalDuration);
          if (typeof (window as any).__seekMotionFrameOrTime === 'function') {
            (window as any).__seekMotionFrameOrTime(targetTime);
          }
          if (offCtx) {
            offCtx.clearRect(0, 0, 90, 54);
            try {
              offCtx.drawImage(stageCanvas, 0, 0, 90, 54);
              thumbs.push(offCanvas.toDataURL('image/jpeg', 0.65));
            } catch (_) {}
          }
        }

        // Restore initial animation timestamp
        if (typeof (window as any).__seekMotionFrameOrTime === 'function') {
          (window as any).__seekMotionFrameOrTime(initialPlaybackTime);
        }

        if (!isCancelled && thumbs.length > 0) {
          setFilmstripThumbs(thumbs);
        }
      }
    };

    extractSnapshots();
    return () => {
      isCancelled = true;
    };
  }, [open, totalDuration]);

  // Pointer drag handling for the 4 edge handles
  useEffect(() => {
    if (!draggingSide) return;

    const handlePointerMove = (e: PointerEvent) => {
      const box = previewBoxRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      let nextTop = topMargin;
      let nextBottom = bottomMargin;
      let nextLeft = leftMargin;
      let nextRight = rightMargin;

      if (draggingSide === 'top') {
        const pct = Math.round(((e.clientY - rect.top) / rect.height) * 100);
        nextTop = clampEdgeFeatherMargin(pct);
        setTopMargin(nextTop);
      } else if (draggingSide === 'bottom') {
        const pct = Math.round(((rect.bottom - e.clientY) / rect.height) * 100);
        nextBottom = clampEdgeFeatherMargin(pct);
        setBottomMargin(nextBottom);
      } else if (draggingSide === 'left') {
        const pct = Math.round(((e.clientX - rect.left) / rect.width) * 100);
        nextLeft = clampEdgeFeatherMargin(pct);
        setLeftMargin(nextLeft);
      } else if (draggingSide === 'right') {
        const pct = Math.round(((rect.right - e.clientX) / rect.width) * 100);
        nextRight = clampEdgeFeatherMargin(pct);
        setRightMargin(nextRight);
      }

      const anyPositive = nextTop > 0 || nextBottom > 0 || nextLeft > 0 || nextRight > 0;
      if (anyPositive) {
        setFeatherEnabled(true);
        setFeatherRadius((prev) => (prev > 0 ? prev : 50));
      } else {
        setFeatherRadius(0);
        setFeatherEnabled(false);
      }
    };

    const handlePointerUp = () => {
      setDraggingSide(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [draggingSide, topMargin, bottomMargin, leftMargin, rightMargin]);

  const seekStagePreviewTo = (sec: number) => {
    const viewVid = document.querySelector('#view video') as HTMLVideoElement | null;
    if (viewVid && Number.isFinite(viewVid.duration) && viewVid.duration > 0) {
      try {
        viewVid.currentTime = Math.max(0, Math.min(viewVid.duration - 0.01, sec));
      } catch (_) {}
    } else if (typeof (window as any).__seekMotionFrameOrTime === 'function') {
      (window as any).__seekMotionFrameOrTime(sec);
    }
  };

  // Smooth uninterrupted pointer drag handling for Timeline Start/End thumbs
  useEffect(() => {
    if (!draggingThumb) return;

    const handleTimelinePointerMove = (e: PointerEvent) => {
      const track = timelineTrackRef.current;
      const { totalDuration: dur, trimStartTime: curStart, trimEndTime: curEnd } = trimDragStateRef.current;
      if (!track || dur <= 0) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;

      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const sec = Number((ratio * dur).toFixed(2));

      if (draggingThumb === 'start') {
        const newStart = Number(Math.max(0, Math.min(curEnd - 0.05, sec)).toFixed(2));
        trimDragStateRef.current.trimStartTime = newStart;
        setTrimStartTime(newStart);
        setPlaybackTime(newStart);
        seekStagePreviewTo(newStart);
      } else if (draggingThumb === 'end') {
        const newEnd = Number(Math.max(curStart + 0.05, Math.min(dur, sec)).toFixed(2));
        trimDragStateRef.current.trimEndTime = newEnd;
        setTrimEndTime(newEnd);
        setPlaybackTime(newEnd);
        seekStagePreviewTo(newEnd);
      }
    };

    const handleTimelinePointerUp = () => {
      const restartAt = trimDragStateRef.current.trimStartTime;
      setDraggingThumb(null);
      setPlaybackTime(restartAt);
      seekStagePreviewTo(restartAt);
    };

    window.addEventListener('pointermove', handleTimelinePointerMove);
    window.addEventListener('pointerup', handleTimelinePointerUp);
    window.addEventListener('pointercancel', handleTimelinePointerUp);
    return () => {
      window.removeEventListener('pointermove', handleTimelinePointerMove);
      window.removeEventListener('pointerup', handleTimelinePointerUp);
      window.removeEventListener('pointercancel', handleTimelinePointerUp);
    };
  }, [draggingThumb]);

  // Keep stage video paused/playing in sync with modal Play/Pause Loop toggle
  useEffect(() => {
    if (!open || !trimEnabled) return;
    const viewVid = document.querySelector('#view video') as HTMLVideoElement | null;
    if (!viewVid || !(viewVid.duration > 0)) return;
    if (draggingThumb) {
      if (!viewVid.paused) {
        try {
          viewVid.pause();
        } catch (_) {}
      }
      return;
    }
    if (isPlayingTrim) {
      if (viewVid.paused) {
        viewVid.play().catch(() => {});
      }
    } else if (!viewVid.paused) {
      try {
        viewVid.pause();
      } catch (_) {}
    }
  }, [open, trimEnabled, isPlayingTrim, draggingThumb]);

  // Sync preview trim range with global background monitor while modal is open
  useEffect(() => {
    if (open) {
      (window as any).__previewTrimRange = {
        active: trimEnabled,
        start: trimStartTime,
        end: trimEndTime,
      };
    } else {
      (window as any).__previewTrimRange = null;
    }
    return () => {
      (window as any).__previewTrimRange = null;
    };
  }, [open, trimEnabled, trimStartTime, trimEndTime]);

  // Live animation preview loop — mounted ONCE while modal is open so sliders/styles never stall or jump playback
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    const loopStartTime = performance.now();

    let cachedSrc: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement | null = null;
    let cachedVideoEl: HTMLVideoElement | null = null;
    let lastSrcQueryAt = 0;

    const findStageSource = (now: number): {
      src: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement | null;
      videoEl: HTMLVideoElement | null;
    } => {
      const srcValid =
        cachedSrc &&
        cachedSrc.isConnected &&
        ((cachedSrc instanceof HTMLCanvasElement && cachedSrc.width > 0 && cachedSrc.height > 0 && cachedSrc.style.display !== 'none') ||
          (cachedSrc instanceof HTMLVideoElement && cachedSrc.videoWidth > 0) ||
          (cachedSrc instanceof HTMLImageElement && cachedSrc.naturalWidth > 0));
      if (srcValid && now - lastSrcQueryAt < 500) {
        return {
          src: cachedSrc,
          videoEl: cachedVideoEl && cachedVideoEl.isConnected ? cachedVideoEl : null,
        };
      }
      lastSrcQueryAt = now;
      const viewEl = document.getElementById('view');
      if (!viewEl) {
        cachedSrc = null;
        cachedVideoEl = null;
        return { src: null, videoEl: null };
      }
      const vid = viewEl.querySelector('video') as HTMLVideoElement | null;
      cachedVideoEl = vid;
      const canvases = viewEl.querySelectorAll('canvas');
      let visibleCanvas: HTMLCanvasElement | null = null;
      for (let i = 0; i < canvases.length; i++) {
        const c = canvases[i];
        if (c.width > 0 && c.height > 0 && c.style.display !== 'none') {
          visibleCanvas = c;
          break;
        }
      }
      if (!visibleCanvas && canvases.length > 0 && canvases[0].width > 0 && canvases[0].height > 0) {
        visibleCanvas = canvases[0];
      }
      if (visibleCanvas) {
        cachedSrc = visibleCanvas;
        return { src: visibleCanvas, videoEl: vid };
      }
      if (vid && vid.videoWidth > 0 && vid.videoHeight > 0) {
        cachedSrc = vid;
        return { src: vid, videoEl: vid };
      }
      const img = viewEl.querySelector('img');
      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        cachedSrc = img;
        return { src: img, videoEl: vid };
      }
      cachedSrc = null;
      return { src: null, videoEl: vid };
    };

    const drawFallbackEmblem = (ctx: CanvasRenderingContext2D, W: number, H: number) => {
      const cx = W / 2;
      const cy = H / 2;
      const r = Math.min(W, H) * 0.44;

      const grad = ctx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r * 1.05);
      grad.addColorStop(0, 'rgba(245, 158, 11, 0)');
      grad.addColorStop(0.55, 'rgba(251, 191, 36, 0.35)');
      grad.addColorStop(0.8, 'rgba(217, 119, 6, 0.95)');
      grad.addColorStop(0.95, 'rgba(254, 240, 138, 1)');
      grad.addColorStop(1, 'rgba(180, 83, 9, 0.9)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.04, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.65);
        ctx.lineTo(r * 0.14, -r * 1.12);
        ctx.lineTo(0, -r * 1.02);
        ctx.lineTo(-r * 0.14, -r * 1.12);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#d97706';
        ctx.fill();
        ctx.restore();
      }
    };

    let lastDrawAt = 0;
    let lastTimeUiAt = 0;
    let lastReportedTime = -1;
    let lastAspectW = 0;
    let lastAspectH = 0;
    let timerId = 0;
    let cancelled = false;
    const reportPlaybackTime = (t: number, now: number) => {
      if (now - lastTimeUiAt < 280) return;
      if (Math.abs(t - lastReportedTime) < 0.06) return;
      lastTimeUiAt = now;
      lastReportedTime = t;
      setPlaybackTime(t);
    };
    const renderLoop = (now: number) => {
      if (cancelled) return;
      if (document.hidden) {
        timerId = window.setTimeout(() => {
          if (!cancelled) rafId = requestAnimationFrame(renderLoop);
        }, 250);
        return;
      }
      if (lastDrawAt === 0 || now - lastDrawAt >= 42) {
        lastDrawAt = now;
        const cv = canvasRef.current;
        if (cv) {
          const st = livePreviewStateRef.current;
          const isFeatherActive =
            st.featherEnabled &&
            (st.topMargin > 0 ||
              st.bottomMargin > 0 ||
              st.leftMargin > 0 ||
              st.rightMargin > 0 ||
              st.featherRadius > 0 ||
              isApertureFeatherStyle(st.featherStyle));

          const draftCfg: EdgeFeatherConfig = {
            enabled: isFeatherActive,
            topMargin: st.topMargin,
            bottomMargin: st.bottomMargin,
            leftMargin: st.leftMargin,
            rightMargin: st.rightMargin,
            featherRadius: st.featherRadius,
            featherStyle: st.featherStyle,
            noiseScale: st.noiseScale,
            noiseStrength: st.noiseStrength,
            noiseSoftness: st.noiseSoftness,
            noiseSeed: st.noiseSeed,
            fadeCurve: st.fadeCurve,
            trimEnabled: st.trimEnabled,
            trimStartTime: st.trimStartTime,
            trimEndTime: st.trimEndTime,
          };

          const { src, videoEl } = findStageSource(now);
          const hasLiveVideo = Boolean(videoEl && Number.isFinite(videoEl.duration) && videoEl.duration > 0);

          // Duration Trim loop sync
          if (st.trimEnabled && st.trimEndTime > st.trimStartTime && st.isPlayingTrim && !st.draggingThumb) {
            if (hasLiveVideo && videoEl) {
              reportPlaybackTime(videoEl.currentTime, now);
              if (videoEl.currentTime < st.trimStartTime - 0.05 || videoEl.currentTime >= st.trimEndTime - 0.04) {
                try {
                  videoEl.currentTime = st.trimStartTime;
                } catch (_) {}
              }
            } else {
              const trimSpan = Math.max(0.1, st.trimEndTime - st.trimStartTime);
              const elapsedSec = (performance.now() - loopStartTime) / 1000;
              const currentRelTime = st.trimStartTime + (elapsedSec % trimSpan);
              reportPlaybackTime(currentRelTime, now);
              if (typeof (window as any).__seekMotionFrameOrTime === 'function') {
                (window as any).__seekMotionFrameOrTime(currentRelTime);
              }
            }
          } else if (hasLiveVideo && videoEl && !st.draggingThumb) {
            reportPlaybackTime(videoEl.currentTime, now);
          }

          let srcW = 350;
          let srcH = 350;
          if (src instanceof HTMLCanvasElement) {
            srcW = src.width || 350;
            srcH = src.height || 350;
          } else if (src instanceof HTMLVideoElement) {
            srcW = src.videoWidth || 350;
            srcH = src.videoHeight || 350;
          } else if (src instanceof HTMLImageElement) {
            srcW = src.naturalWidth || 350;
            srcH = src.naturalHeight || 350;
          }

          const maxDisplayBox = 460;
          const displayScale = Math.min(maxDisplayBox / srcW, maxDisplayBox / srcH);
          const dispW = Math.max(140, Math.round(srcW * displayScale));
          const dispH = Math.max(140, Math.round(srcH * displayScale));

          if (lastAspectW !== dispW || lastAspectH !== dispH) {
            lastAspectW = dispW;
            lastAspectH = dispH;
            setAspectSize({ w: dispW, h: dispH });
          }

          // Keep internal canvas backing buffer lightweight for smooth real-time playback
          const maxBuf = 360;
          const bufScale = Math.min(1, maxBuf / Math.max(dispW, dispH));
          const bufW = Math.max(120, Math.round(dispW * bufScale));
          const bufH = Math.max(120, Math.round(dispH * bufScale));

          if (cv.width !== bufW || cv.height !== bufH) {
            cv.width = bufW;
            cv.height = bufH;
          }

          const ctx = cv.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, bufW, bufH);
            if (st.previewMaskMode === 'mask') {
              ctx.fillStyle = '#000000';
              ctx.fillRect(0, 0, bufW, bufH);
              if (isFeatherActive) {
                const mCv = getEdgeFeatherMaskCanvas(bufW, bufH, draftCfg);
                ctx.save();
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'medium';
                ctx.drawImage(mCv, 0, 0, bufW, bufH);
                ctx.restore();
              } else {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, bufW, bufH);
              }
            } else if (st.previewMaskMode === 'split') {
              const half = Math.floor(bufW / 2);
              // Left half: feathered color preview
              ctx.save();
              ctx.beginPath();
              ctx.rect(0, 0, half, bufH);
              ctx.clip();
              if (src) {
                try {
                  ctx.drawImage(src, 0, 0, bufW, bufH);
                } catch {
                  drawFallbackEmblem(ctx, bufW, bufH);
                }
              } else {
                drawFallbackEmblem(ctx, bufW, bufH);
              }
              applyEdgeFeatherToContext(ctx, bufW, bufH, draftCfg);
              ctx.restore();
              // Right half: pure black->white alpha mask (exact MP4 dual-channel view!)
              ctx.save();
              ctx.beginPath();
              ctx.rect(half, 0, bufW - half, bufH);
              ctx.clip();
              ctx.fillStyle = '#000000';
              ctx.fillRect(half, 0, bufW - half, bufH);
              if (isFeatherActive) {
                const mCv = getEdgeFeatherMaskCanvas(bufW, bufH, draftCfg);
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'medium';
                ctx.drawImage(mCv, 0, 0, bufW, bufH);
              } else {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(half, 0, bufW - half, bufH);
              }
              ctx.restore();
              // Crisp center divider line
              ctx.fillStyle = 'rgba(167,139,250,0.85)';
              ctx.fillRect(half - 1, 0, 2, bufH);
            } else {
              if (src) {
                try {
                  ctx.drawImage(src, 0, 0, bufW, bufH);
                } catch {
                  drawFallbackEmblem(ctx, bufW, bufH);
                }
              } else {
                drawFallbackEmblem(ctx, bufW, bufH);
              }
              applyEdgeFeatherToContext(ctx, bufW, bufH, draftCfg);
            }
          }
        }
      }
      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (timerId) clearTimeout(timerId);
    };
  }, [open]);

  // Fixed seed (42) for style selector thumbnails so shuffling or opening the modal is instantaneous
  const miniThumbs = useMemo(() => {
    if (!open) return {} as Record<string, string>;
    const map: Record<string, string> = {};
    for (const preset of EDGE_FEATHER_STYLE_PRESETS) {
      map[preset.id] = getMiniFeatherPreviewDataUrl(preset.id, 42);
    }
    return map;
  }, [open]);

  if (!open) return null;

  const clampMargin = (val: number) => clampEdgeFeatherMargin(val);
  const clampRadius = (val: number) =>
    Math.max(0, Math.min(200, Number.isFinite(val) ? Math.round(val) : 0));

  const sliderPct = Math.max(0, Math.min(100, (featherRadius / 200) * 100));

  // Trim timeline percentage helpers
  const safeTotalDur = Math.max(0.1, totalDuration);
  const startPct = Math.max(0, Math.min(100, (trimStartTime / safeTotalDur) * 100));
  const endPct = Math.max(0, Math.min(100, (trimEndTime / safeTotalDur) * 100));
  const playheadPct = Math.max(0, Math.min(100, (playbackTime / safeTotalDur) * 100));
  const selectedSpanSec = Math.max(0.01, trimEndTime - trimStartTime);
  const selectedSpanFrames = Math.max(1, Math.round(selectedSpanSec * fps));

  const triggerToast = (msg: string) => {
    if (typeof (window as any).toast === 'function') {
      (window as any).toast(msg);
    } else {
      const t = document.getElementById('toast');
      if (t) {
        t.textContent = msg;
        t.classList.add('on');
        setTimeout(() => t.classList.remove('on'), 2200);
      }
    }
  };

  const updateMarginValue = (side: 'top' | 'bottom' | 'left' | 'right', rawVal: number) => {
    const clamped = clampMargin(rawVal);
    const nextTop = side === 'top' ? clamped : topMargin;
    const nextBottom = side === 'bottom' ? clamped : bottomMargin;
    const nextLeft = side === 'left' ? clamped : leftMargin;
    const nextRight = side === 'right' ? clamped : rightMargin;

    if (side === 'top') setTopMargin(clamped);
    if (side === 'bottom') setBottomMargin(clamped);
    if (side === 'left') setLeftMargin(clamped);
    if (side === 'right') setRightMargin(clamped);

    const anyPositive = nextTop > 0 || nextBottom > 0 || nextLeft > 0 || nextRight > 0;
    if (anyPositive) {
      setFeatherEnabled(true);
      setFeatherRadius((prev) => (prev > 0 ? prev : 50));
    } else {
      setFeatherRadius(0);
      setFeatherEnabled(false);
    }
  };

  const updateFeatherRadiusValue = (rawVal: number) => {
    const clamped = clampRadius(rawVal);
    setFeatherRadius(clamped);
    const anyMargin = topMargin > 0 || bottomMargin > 0 || leftMargin > 0 || rightMargin > 0;
    if (clamped > 0 || anyMargin) {
      setFeatherEnabled(true);
    } else {
      setFeatherEnabled(false);
    }
  };

  const isFeatherCurrentlyActive =
    featherEnabled &&
    (topMargin > 0 ||
      bottomMargin > 0 ||
      leftMargin > 0 ||
      rightMargin > 0 ||
      featherRadius > 0 ||
      isApertureFeatherStyle(featherStyle));

  const applyStylePreset = (styleId: EdgeFeatherStyle) => {
    const preset = EDGE_FEATHER_STYLE_PRESETS.find((p) => p.id === styleId);
    setFeatherStyle(styleId);
    setFeatherEnabled(true);
    if (preset) {
      setNoiseScale(preset.defaultScale);
      setNoiseStrength(preset.defaultStrength);
      setNoiseSoftness(preset.defaultSoftness);
      setFadeCurve(preset.defaultCurve);
    }
    if (topMargin === 0 && bottomMargin === 0 && leftMargin === 0 && rightMargin === 0) {
      if (isApertureFeatherStyle(styleId)) {
        setTopMargin(18);
        setBottomMargin(18);
        setLeftMargin(14);
        setRightMargin(14);
        setFeatherRadius(110);
      } else {
        setTopMargin(16);
        setBottomMargin(12);
        setFeatherRadius(styleId === 'smooth' ? 75 : 95);
      }
    } else if (featherRadius === 0) {
      setFeatherRadius(styleId === 'smooth' ? 60 : 95);
    }
  };

  const applyQuickEdges = (mode: 'top' | 'topBottom' | 'all' | 'cinema') => {
    setFeatherEnabled(true);
    if (mode === 'top') {
      setTopMargin(22);
      setBottomMargin(0);
      setLeftMargin(0);
      setRightMargin(0);
      setFeatherRadius((r) => Math.max(r, 95));
      if (featherStyle === 'smooth') applyStylePreset('fog');
    } else if (mode === 'topBottom') {
      setTopMargin(16);
      setBottomMargin(12);
      setLeftMargin(0);
      setRightMargin(0);
      setFeatherRadius((r) => Math.max(r, 95));
      if (featherStyle === 'smooth') applyStylePreset('fog');
    } else if (mode === 'all') {
      setTopMargin(14);
      setBottomMargin(14);
      setLeftMargin(12);
      setRightMargin(12);
      setFeatherRadius((r) => Math.max(r, 85));
    } else {
      setTopMargin(18);
      setBottomMargin(18);
      setLeftMargin(14);
      setRightMargin(14);
      setFeatherRadius(120);
      applyStylePreset('vignette');
    }
  };

  const applyStrengthPreset = (level: 'soft' | 'medium' | 'strong' | 'deep') => {
    setFeatherEnabled(true);
    const isAp = isApertureFeatherStyle(featherStyle);
    if (level === 'soft') {
      setTopMargin(isAp ? 10 : 12);
      setBottomMargin(isAp ? 10 : 10);
      setLeftMargin(isAp ? 8 : 0);
      setRightMargin(isAp ? 8 : 0);
      setFeatherRadius(65);
      setNoiseSoftness(72);
      setFadeCurve('soft');
    } else if (level === 'medium') {
      setTopMargin(isAp ? 16 : 18);
      setBottomMargin(isAp ? 16 : 16);
      setLeftMargin(isAp ? 12 : 8);
      setRightMargin(isAp ? 12 : 8);
      setFeatherRadius(105);
      setNoiseSoftness(64);
      setFadeCurve('smooth');
    } else if (level === 'strong') {
      setTopMargin(isAp ? 22 : 26);
      setBottomMargin(isAp ? 22 : 24);
      setLeftMargin(isAp ? 18 : 14);
      setRightMargin(isAp ? 18 : 14);
      setFeatherRadius(145);
      setNoiseSoftness(56);
      setFadeCurve('deep');
    } else {
      setTopMargin(isAp ? 28 : 34);
      setBottomMargin(isAp ? 28 : 30);
      setLeftMargin(isAp ? 24 : 20);
      setRightMargin(isAp ? 24 : 20);
      setFeatherRadius(185);
      setNoiseSoftness(76);
      setFadeCurve('deep');
    }
    if (featherStyle === 'smooth') {
      setFeatherStyle('fog');
      setNoiseStrength(78);
    }
  };

  const handleBakeTransparency = async () => {
    if (!isFeatherCurrentlyActive) {
      triggerToast(
        isAr
          ? '⚠️ يرجى تحديد هوامش الشفافية أو تفعيل تنعيم الحواف أولاً قبل التثبيت.'
          : '⚠️ Please enable or set edge feather margins first before baking.'
      );
      return;
    }

    const nextCfg: EdgeFeatherConfig = {
      enabled: true,
      topMargin,
      bottomMargin,
      leftMargin,
      rightMargin,
      featherRadius,
      featherStyle,
      noiseScale,
      noiseStrength,
      noiseSoftness,
      noiseSeed,
      fadeCurve,
      trimEnabled,
      trimStartTime: Number(trimStartTime.toFixed(2)),
      trimEndTime: Number(trimEndTime.toFixed(2)),
      trimStartFrame: Math.round(trimStartTime * fps),
      trimEndFrame: Math.round(trimEndTime * fps),
      totalDuration: Number(totalDuration.toFixed(2)),
      totalFrames,
      fps,
    };

    setIsBaking(true);
    try {
      if (typeof (window as any).__bakeEdgeFeatherIntoLayers === 'function') {
        const count = await (window as any).__bakeEdgeFeatherIntoLayers(nextCfg);
        if (count > 0) {
          triggerToast(
            isAr
              ? `✅ تم حفظ وتثبيت الشفافية في ${count} من طبقات الصور الأساسية بنجاح! الآن عند تحريك التصميم لأعلى أو لأسفل ستظل الشفافية ثابتة على التصميم.`
              : `✅ Successfully baked transparency into ${count} primary image layers!`
          );
          // Transparency is now permanently embedded in image layer pixels
          onApply({ ...nextCfg, enabled: false });
          onClose();
          return;
        }
      }
      onApply(nextCfg);
      onClose();
    } catch (err) {
      console.error('Failed to bake feather transparency into layers:', err);
      onApply(nextCfg);
      onClose();
    } finally {
      setIsBaking(false);
    }
  };

  const handleApplyClick = async () => {
    const nextCfg: EdgeFeatherConfig = {
      enabled: isFeatherCurrentlyActive,
      topMargin: isFeatherCurrentlyActive ? topMargin : 0,
      bottomMargin: isFeatherCurrentlyActive ? bottomMargin : 0,
      leftMargin: isFeatherCurrentlyActive ? leftMargin : 0,
      rightMargin: isFeatherCurrentlyActive ? rightMargin : 0,
      featherRadius: isFeatherCurrentlyActive ? featherRadius : 0,
      featherStyle,
      noiseScale,
      noiseStrength,
      noiseSoftness,
      noiseSeed,
      fadeCurve,
      trimEnabled,
      trimStartTime: Number(trimStartTime.toFixed(2)),
      trimEndTime: Number(trimEndTime.toFixed(2)),
      trimStartFrame: Math.round(trimStartTime * fps),
      trimEndFrame: Math.round(trimEndTime * fps),
      totalDuration: Number(totalDuration.toFixed(2)),
      totalFrames,
      fps,
    };

    // Only auto-bake into SVGA layers if the user actually enabled/used Edge Feather!
    const sv = (window as any).SV;
    if (
      isFeatherCurrentlyActive &&
      sv &&
      sv.m &&
      sv.m.im &&
      Object.keys(sv.m.im).length > 0 &&
      typeof (window as any).__bakeEdgeFeatherIntoLayers === 'function'
    ) {
      setIsBaking(true);
      try {
        const count = await (window as any).__bakeEdgeFeatherIntoLayers(nextCfg);
        if (count > 0) {
          triggerToast(
            isAr
              ? `✅ تم حفظ وتثبيت الشفافية في ${count} من طبقات الصور وتطبيق الإعدادات بنجاح!`
              : `✅ Successfully applied & baked transparency into ${count} image layers!`
          );
          onApply({ ...nextCfg, enabled: false });
          onClose();
          return;
        }
      } catch (e) {
        console.warn('Auto bake skipped or encountered error:', e);
      } finally {
        setIsBaking(false);
      }
    }

    onApply(nextCfg);
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(6, 6, 11, 0.92)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Edge Feather & Duration Trim"
        dir="ltr"
        className="ef-studio-modal"
        style={{
          background: '#131318',
          border: '1px solid #2b2b38',
          borderRadius: '14px',
          width: 'min(1480px, 97vw)',
          height: 'min(94vh, 980px)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 28px 90px rgba(0, 0, 0, 0.92), 0 0 0 1px rgba(139, 92, 246, 0.14)',
          color: '#f4f4f6',
          position: 'relative',
          fontFamily: 'Inter, "Cairo", "Segoe UI", system-ui, sans-serif',
        }}
      >
        {/* Fixed Compact Studio Header */}
        <div
          style={{
            flexShrink: 0,
            padding: '14px 22px',
            borderBottom: '1px solid #262634',
            background: 'linear-gradient(180deg, #191922 0%, #14141b 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '14px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2
                style={{
                  margin: 0,
                  fontSize: '17px',
                  fontWeight: 700,
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <span>Edge Feather & Duration Trim</span>
              </h2>
              <span
                style={{
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: '#6ee7b7',
                  background: 'rgba(16, 185, 129, 0.14)',
                  padding: '2px 9px',
                  borderRadius: '99px',
                  border: '1px solid rgba(16, 185, 129, 0.32)',
                }}
              >
                {isAr ? 'قص مدة العرض + هوامش الشفافية' : 'Trim & Soft Margins'}
              </span>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: '#c4b5fd',
                  background: 'rgba(139, 92, 246, 0.16)',
                  padding: '2px 9px',
                  borderRadius: '99px',
                  border: '1px solid rgba(139, 92, 246, 0.35)',
                }}
              >
                {isAr ? `${EDGE_FEATHER_STYLE_PRESETS.length} شكل شفافية` : `${EDGE_FEATHER_STYLE_PRESETS.length} Styles`}
              </span>
            </div>
            <p
              style={{
                margin: '3px 0 0 0',
                fontSize: '11.5px',
                color: '#9ca3af',
                lineHeight: 1.4,
              }}
            >
              {isAr
                ? 'معاينة كاملة وثابتة على اليسار مع تمرير سلس للأدوات على اليمين لاختيار شكل الشفافية والقص بسهولة'
                : 'Fixed full-stage live preview on the left with scrollable precision controls on the right'}
            </p>
          </div>

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              flexShrink: 0,
              width: '38px',
              height: '32px',
              borderRadius: '7px',
              background: '#1e1e26',
              border: '1px solid #30303d',
              color: '#f87171',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Main Split 2-Column Body */}
        <div
          className="mobile-stack-grid ef-studio-body"
          style={{
            flex: 1,
            minHeight: 0,
            overflow: 'hidden',
            display: 'grid',
            gridTemplateColumns: 'minmax(400px, 1.04fr) minmax(480px, 1.26fr)',
            gap: 0,
          }}
        >
          {/* Left Column: Always-Visible Centered Preview Studio */}
          <div
            className="ef-studio-preview"
            style={{
              background: 'radial-gradient(circle at 50% 42%, #1f1f2b 0%, #15151c 72%, #111117 100%)',
              borderRight: '1px solid #262634',
              minHeight: 0,
              overflow: 'hidden',
              padding: '20px 22px 16px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '14px',
              userSelect: 'none',
            }}
          >
            <div
              style={{
                flex: 1,
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div
                ref={previewBoxRef}
                data-testid="ef-preview-box"
                style={{
                  width: `${aspectSize.w}px`,
                  height: `${aspectSize.h}px`,
                  position: 'relative',
                  borderRadius: '4px',
                  ...(bgState.type === 'image'
                    ? {
                        backgroundColor: '#0c0d14',
                        backgroundImage: `url("${bgState.val}")`,
                        backgroundSize: '100% 100%',
                        backgroundPosition: 'center',
                        backgroundRepeat: 'no-repeat',
                      }
                    : bgState.type === 'color'
                    ? {
                        background: bgState.val,
                      }
                    : {
                        background:
                          'repeating-conic-gradient(#d4d4d8 0 25%, #ffffff 0 50%) 0 0 / 16px 16px',
                      }),
                  boxShadow: '0 4px 20px rgba(0, 0, 0, 0.45)',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  overflow: 'visible',
                }}
              >
                <canvas
                  ref={canvasRef}
                  width={360}
                  height={360}
                  style={{
                    width: '100%',
                    height: '100%',
                    display: 'block',
                    borderRadius: '4px',
                    background: 'transparent',
                  }}
                />

                {/* Top Margin Guide Line & Handle */}
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: `${topMargin}%`,
                    height: '1px',
                    background:
                      topMargin > 0 || draggingSide === 'top'
                        ? 'rgba(16, 185, 129, 0.75)'
                        : 'transparent',
                    pointerEvents: 'none',
                  }}
                />
                <div
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setDraggingSide('top');
                  }}
                  title={`Top Margin: ${topMargin}%`}
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: `${topMargin}%`,
                    transform: 'translate(-50%, -50%)',
                    width: '32px',
                    height: '7px',
                    borderRadius: '99px',
                    background: draggingSide === 'top' ? '#10b981' : '#9ca3af',
                    border: '1px solid rgba(0,0,0,0.35)',
                    cursor: 'ns-resize',
                    zIndex: 5,
                  }}
                />

                {/* Bottom Margin Guide Line & Handle */}
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: `${bottomMargin}%`,
                    height: '1px',
                    background:
                      bottomMargin > 0 || draggingSide === 'bottom'
                        ? 'rgba(16, 185, 129, 0.75)'
                        : 'transparent',
                    pointerEvents: 'none',
                  }}
                />
                <div
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setDraggingSide('bottom');
                  }}
                  title={`Bottom Margin: ${bottomMargin}%`}
                  style={{
                    position: 'absolute',
                    left: '50%',
                    bottom: `${bottomMargin}%`,
                    transform: 'translate(-50%, 50%)',
                    width: '32px',
                    height: '7px',
                    borderRadius: '99px',
                    background: draggingSide === 'bottom' ? '#10b981' : '#9ca3af',
                    border: '1px solid rgba(0,0,0,0.35)',
                    cursor: 'ns-resize',
                    zIndex: 5,
                  }}
                />

                {/* Left Margin Guide Line & Handle */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: `${leftMargin}%`,
                    width: '1px',
                    background:
                      leftMargin > 0 || draggingSide === 'left'
                        ? 'rgba(16, 185, 129, 0.75)'
                        : 'transparent',
                    pointerEvents: 'none',
                  }}
                />
                <div
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setDraggingSide('left');
                  }}
                  title={`Left Margin: ${leftMargin}%`}
                  style={{
                    position: 'absolute',
                    top: '50%',
                    left: `${leftMargin}%`,
                    transform: 'translate(-50%, -50%)',
                    width: '7px',
                    height: '32px',
                    borderRadius: '99px',
                    background: draggingSide === 'left' ? '#10b981' : '#9ca3af',
                    border: '1px solid rgba(0,0,0,0.35)',
                    cursor: 'ew-resize',
                    zIndex: 5,
                  }}
                />

                {/* Right Margin Guide Line & Handle */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    right: `${rightMargin}%`,
                    width: '1px',
                    background:
                      rightMargin > 0 || draggingSide === 'right'
                        ? 'rgba(16, 185, 129, 0.75)'
                        : 'transparent',
                    pointerEvents: 'none',
                  }}
                />
                <div
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setDraggingSide('right');
                  }}
                  title={`Right Margin: ${rightMargin}%`}
                  style={{
                    position: 'absolute',
                    top: '50%',
                    right: `${rightMargin}%`,
                    transform: 'translate(50%, -50%)',
                    width: '7px',
                    height: '32px',
                    borderRadius: '99px',
                    background: draggingSide === 'right' ? '#10b981' : '#9ca3af',
                    border: '1px solid rgba(0,0,0,0.35)',
                    cursor: 'ew-resize',
                    zIndex: 5,
                  }}
                />
              </div>
            </div>

            {/* Background Preview Switcher (Upload BG + Color Dots + Custom Color Picker) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                background: 'rgba(16, 16, 22, 0.9)',
                border: '1px solid #2e2e3a',
                borderRadius: '99px',
                padding: '5px 12px',
              }}
            >
              <button
                type="button"
                id="efUploadBgBtn"
                onClick={() => bgFileInputRef.current?.click()}
                title={isAr ? 'رفع صورة خلفية لمعاينة الشفافية' : 'Upload custom background image'}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '3px 9px',
                  borderRadius: '99px',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: bgState.type === 'image' ? '#10b981' : '#23232e',
                  color: '#ffffff',
                  border:
                    bgState.type === 'image'
                      ? '1px solid #34d399'
                      : '1px solid rgba(255,255,255,0.2)',
                }}
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <path d="m21 15-5-5L6 21" />
                </svg>
                <span>{isAr ? 'رفع خلفية' : 'Upload BG'}</span>
              </button>
              <input
                ref={bgFileInputRef}
                type="file"
                id="efBgFileInput"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = (ev) => {
                    if (ev.target?.result) {
                      selectPreviewBg(ev.target.result as string, true);
                    }
                  };
                  reader.readAsDataURL(file);
                  e.target.value = '';
                }}
              />
              {bgState.type === 'image' && (
                <button
                  type="button"
                  id="efClearBgBtn"
                  onClick={() => selectPreviewBg('chk', false)}
                  title={isAr ? 'حذف صورة الخلفية' : 'Clear background image'}
                  style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    background: '#ef4444',
                    color: '#fff',
                    border: 'none',
                    fontSize: '12px',
                    lineHeight: 1,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                  }}
                >
                  ×
                </button>
              )}

              {[
                { key: '#000000', label: 'Black (#000000)', bg: '#000000' },
                { key: '#ffffff', label: 'White (#ffffff)', bg: '#ffffff' },
                { key: '#00ff00', label: 'Green (#00ff00)', bg: '#00ff00' },
                { key: '#7c3aed', label: 'Purple (#7c3aed)', bg: '#7c3aed' },
                { key: '#3b82f6', label: 'Blue (#3b82f6)', bg: '#3b82f6' },
                { key: '#ef4444', label: 'Red (#ef4444)', bg: '#ef4444' },
              ].map((sw) => {
                const isSelected =
                  bgState.type === 'color' && bgState.val.toLowerCase() === sw.key;
                return (
                  <button
                    key={sw.key}
                    type="button"
                    aria-label={sw.label}
                    title={sw.label}
                    onClick={() => selectPreviewBg(sw.key, false)}
                    style={{
                      width: '16px',
                      height: '16px',
                      borderRadius: '50%',
                      background: sw.bg,
                      border: '1px solid rgba(255,255,255,0.35)',
                      outline: isSelected ? '2px solid #10b981' : 'none',
                      outlineOffset: '1px',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  />
                );
              })}

              {/* Custom Color Picker */}
              <label
                title={isAr ? 'اختر لون خلفية مخصص' : 'Custom background color'}
                style={{
                  width: '16px',
                  height: '16px',
                  borderRadius: '50%',
                  background:
                    'conic-gradient(#ef4444, #f59e0b, #10b981, #3b82f6, #8b5cf6, #ec4899, #ef4444)',
                  border: '1px solid rgba(255,255,255,0.45)',
                  cursor: 'pointer',
                  display: 'inline-block',
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                <input
                  type="color"
                  id="efCustomColorInput"
                  aria-label="Custom preview background color"
                  value={
                    bgState.type === 'color' && /^#[0-9a-f]{6}$/i.test(bgState.val)
                      ? bgState.val
                      : '#ff0055'
                  }
                  onChange={(e) => selectPreviewBg(e.target.value, false)}
                  style={{
                    opacity: 0,
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    cursor: 'pointer',
                    border: 0,
                    padding: 0,
                  }}
                />
              </label>

              {/* Checkerboard Swatch */}
              <button
                type="button"
                aria-label="Transparency Checkerboard"
                title="Transparency Checkerboard"
                onClick={() => selectPreviewBg('chk', false)}
                style={{
                  width: '16px',
                  height: '16px',
                  borderRadius: '50%',
                  background:
                    'repeating-conic-gradient(#888 0 25%, #ddd 0 50%) 0 0 / 6px 6px',
                  border: '1px solid rgba(255,255,255,0.35)',
                  outline: bgState.type === 'chk' ? '2px solid #10b981' : 'none',
                  outlineOffset: '1px',
                  cursor: 'pointer',
                  padding: 0,
                }}
              />
            </div>

            {/* Alpha Mask View Toggle (Normal / Split Color|Mask / Pure B&W Mask) */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                background: 'rgba(16, 16, 22, 0.9)',
                border: '1px solid #2e2e3a',
                borderRadius: '99px',
                padding: '3px 4px',
              }}
            >
              {(
                [
                  { id: 'normal', ar: 'معاينة عادية', en: 'Color' },
                  { id: 'split', ar: 'مقارنة الماسك', en: 'Split Mask' },
                  { id: 'mask', ar: 'ماسك الشفافية', en: 'Alpha Mask' },
                ] as const
              ).map((m) => {
                const active = previewMaskMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-testid={`ef-mask-mode-${m.id}`}
                    onClick={() => setPreviewMaskMode(m.id)}
                    style={{
                      padding: '3px 10px',
                      borderRadius: '99px',
                      border: active ? '1px solid #a78bfa' : '1px solid transparent',
                      background: active ? 'rgba(124, 92, 255, 0.28)' : 'transparent',
                      color: active ? '#f5f3ff' : '#9ca3af',
                      fontSize: '11px',
                      fontWeight: active ? 700 : 500,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {isAr ? m.ar : m.en}
                  </button>
                );
              })}
            </div>
            {/* Live Status Summary Pill */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                flexWrap: 'wrap',
                padding: '6px 12px',
                borderRadius: '99px',
                background: isFeatherCurrentlyActive
                  ? 'rgba(124, 92, 255, 0.14)'
                  : 'rgba(255, 255, 255, 0.04)',
                border: isFeatherCurrentlyActive
                  ? '1px solid rgba(167, 139, 250, 0.38)'
                  : '1px solid #2a2a36',
                fontSize: '11px',
                color: isFeatherCurrentlyActive ? '#ddd6fe' : '#94a3b8',
              }}
            >
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  background: isFeatherCurrentlyActive ? '#a78bfa' : '#52525b',
                  boxShadow: isFeatherCurrentlyActive ? '0 0 8px #a78bfa' : 'none',
                }}
              />
              <span style={{ fontWeight: 700, color: isFeatherCurrentlyActive ? '#f5f3ff' : '#cbd5e1' }}>
                {isAr
                  ? EDGE_FEATHER_STYLE_PRESETS.find((p) => p.id === featherStyle)?.nameAr ?? featherStyle
                  : EDGE_FEATHER_STYLE_PRESETS.find((p) => p.id === featherStyle)?.nameEn ?? featherStyle}
              </span>
              <span style={{ color: '#64748b' }}>•</span>
              <span style={{ fontFamily: 'monospace' }}>
                {isFeatherCurrentlyActive
                  ? `${featherRadius}px | T:${topMargin}% B:${bottomMargin}% L:${leftMargin}% R:${rightMargin}%`
                  : (isAr ? 'الشفافية غير مفعلة — اختر أي شكل للتطبيق الفوري' : 'Off — click any style to preview')}
              </span>
            </div>
          </div>

          {/* Right Parameters Column — Independently Scrollable with Dark-Violet Scrollbar */}
          <div
            className="mt-ef-scroll ef-studio-controls"
            style={{
              minHeight: 0,
              overflowY: 'auto',
              padding: '16px 20px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            {/* 1. DURATION & TIME TRIMMING SYSTEM (Where the user's arrow points) */}
            <div
              id="efTrimDurationSection"
              style={{
                background: 'linear-gradient(180deg, #181822 0%, #15151e 100%)',
                border: trimEnabled
                  ? '1px solid rgba(16, 185, 129, 0.45)'
                  : '1px solid #282835',
                borderRadius: '10px',
                padding: '16px 18px',
                boxShadow: trimEnabled ? '0 4px 20px rgba(16, 185, 129, 0.08)' : 'none',
                transition: 'border-color 0.2s ease',
              }}
            >
              {/* Trim Section Header with Toggle */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '14px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '16px' }}>✂️</span>
                  <div>
                    <h3
                      style={{
                        margin: 0,
                        fontSize: '14px',
                        fontWeight: 700,
                        color: trimEnabled ? '#6ee7b7' : '#ffffff',
                      }}
                    >
                      {isAr ? 'قص مدة معينة من الملف' : 'Trim Playback Duration'}
                    </h3>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                      {isAr ? 'تحديد مقطع زمني محدد لعرضه وتصديره' : 'Select a specific slice to render and export'}
                    </div>
                  </div>
                </div>

                {/* Custom Green Switch Toggle Button */}
                <button
                  type="button"
                  id="efTrimToggleBtn"
                  role="switch"
                  aria-checked={trimEnabled}
                  onClick={() => {
                    setTrimEnabled((prev) => {
                      const next = !prev;
                      if (next && trimEndTime <= trimStartTime) {
                        setTrimEndTime(totalDuration);
                      }
                      return next;
                    });
                  }}
                  style={{
                    width: '44px',
                    height: '24px',
                    borderRadius: '99px',
                    background: trimEnabled ? '#10b981' : '#272733',
                    border: trimEnabled ? '1px solid #34d399' : '1px solid #3b3b4a',
                    position: 'relative',
                    cursor: 'pointer',
                    padding: 0,
                    transition: 'all 0.2s ease',
                  }}
                  title={isAr ? 'تفعيل / إلغاء تفعيل قص المدة' : 'Toggle Trim Duration'}
                >
                  <div
                    style={{
                      width: '18px',
                      height: '18px',
                      borderRadius: '50%',
                      background: '#ffffff',
                      position: 'absolute',
                      top: '2px',
                      left: trimEnabled ? '22px' : '2px',
                      transition: 'left 0.2s ease',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
                    }}
                  />
                </button>
              </div>

              {/* Status & Media Info Bar */}
              <div
                style={{
                  background: '#111117',
                  border: '1px solid #242432',
                  borderRadius: '8px',
                  padding: '8px 12px',
                  marginBottom: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                  fontSize: '12px',
                }}
              >
                <div dir={isAr ? 'rtl' : 'ltr'}>
                  <span style={{ color: '#94a3b8' }}>{isAr ? 'المدة الإجمالية: ' : 'Total: '}</span>
                  <b dir="ltr" style={{ color: '#ffffff', fontFamily: 'monospace', unicodeBidi: 'isolate' }}>
                    {formatDurationSec(totalDuration)}
                  </b>
                  <span dir="ltr" style={{ color: '#64748b', fontSize: '11px', margin: '0 6px', unicodeBidi: 'isolate' }}>
                    ({totalFrames} {isAr ? 'إطار' : 'fr'} • {fps} FPS)
                  </span>
                </div>

                <div
                  dir={isAr ? 'rtl' : 'ltr'}
                  style={{
                    background: trimEnabled ? 'rgba(16, 185, 129, 0.18)' : 'rgba(255, 255, 255, 0.05)',
                    color: trimEnabled ? '#34d399' : '#94a3b8',
                    border: trimEnabled ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid #333342',
                    padding: '3px 9px',
                    borderRadius: '6px',
                    fontWeight: 700,
                    fontSize: '11.5px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {isAr ? 'الجزء المحدد: ' : 'Trimmed: '}
                  <b dir="ltr" style={{ unicodeBidi: 'isolate' }}>{formatDurationSec(selectedSpanSec)}</b>
                  <span style={{ fontSize: '10.5px', opacity: 0.85, marginInlineStart: '4px' }}>
                    ({selectedSpanFrames} {isAr ? 'إطار' : 'fr'})
                  </span>
                </div>
              </div>

              {/* Dual Range Timeline Track */}
              <div style={{ marginBottom: '16px' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '11px',
                    color: '#94a3b8',
                    marginBottom: '6px',
                    fontFamily: 'monospace',
                  }}
                >
                  <span>0.00s</span>
                  <span style={{ color: '#6ee7b7', fontWeight: 600 }}>
                    {isAr ? 'المخطط الزمني للسحب والتحديد' : 'Interactive Timeline'}
                  </span>
                  <span>{formatDurationSec(totalDuration)}</span>
                </div>

                {/* Timeline Visual Track (outer container overflow visible so Start/End handles are never clipped) */}
                <div
                  ref={timelineTrackRef}
                  id="efTimelineTrack"
                  style={{
                    position: 'relative',
                    height: '40px',
                    margin: '0 7px',
                    background: '#1d1d27',
                    border: '1px solid #363646',
                    borderRadius: '6px',
                    cursor: trimEnabled ? 'pointer' : 'default',
                    overflow: 'visible',
                    userSelect: 'none',
                    touchAction: 'none',
                    opacity: trimEnabled ? 1 : 0.6,
                  }}
                  onPointerDown={(e) => {
                    if (!trimEnabled || totalDuration <= 0) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (rect.width <= 0) return;
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    const clickSec = Number((ratio * totalDuration).toFixed(2));
                    const distToStart = Math.abs(clickSec - trimStartTime);
                    const distToEnd = Math.abs(clickSec - trimEndTime);
                    if (distToStart <= distToEnd) {
                      const nextStart = Number(Math.max(0, Math.min(trimEndTime - 0.05, clickSec)).toFixed(2));
                      trimDragStateRef.current.trimStartTime = nextStart;
                      setDraggingThumb('start');
                      setTrimStartTime(nextStart);
                      setPlaybackTime(nextStart);
                      seekStagePreviewTo(nextStart);
                    } else {
                      const nextEnd = Number(Math.max(trimStartTime + 0.05, Math.min(totalDuration, clickSec)).toFixed(2));
                      trimDragStateRef.current.trimEndTime = nextEnd;
                      setDraggingThumb('end');
                      setTrimEndTime(nextEnd);
                      setPlaybackTime(nextEnd);
                      seekStagePreviewTo(nextEnd);
                    }
                  }}
                >
                  {/* Inner Clipped Filmstrip & Selection Track */}
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: '100%',
                      borderRadius: '5px',
                      overflow: 'hidden',
                      pointerEvents: 'none',
                    }}
                  >
                    {/* Background Filmstrip Thumbnails Layer */}
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        overflow: 'hidden',
                        zIndex: 1,
                        opacity: 0.88,
                        pointerEvents: 'none',
                      }}
                    >
                      {filmstripThumbs.length > 0 ? (
                        filmstripThumbs.map((thumb, idx) => (
                          <img
                            key={idx}
                            src={thumb}
                            alt={`frame-${idx}`}
                            draggable={false}
                            style={{
                              flex: 1,
                              height: '100%',
                              objectFit: 'cover',
                              borderRight: '1px solid rgba(0,0,0,0.3)',
                              pointerEvents: 'none',
                            }}
                          />
                        ))
                      ) : (
                        <div
                          style={{
                            width: '100%',
                            height: '100%',
                            background:
                              'repeating-linear-gradient(90deg, #1f1f2e 0, #1f1f2e 24px, #2a2a3c 24px, #2a2a3c 48px)',
                            opacity: 0.7,
                          }}
                        />
                      )}
                    </div>

                    {/* Left inactive unselected area overlay */}
                    <div
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        bottom: 0,
                        width: `${startPct}%`,
                        background: 'rgba(0, 0, 0, 0.7)',
                        zIndex: 2,
                        pointerEvents: 'none',
                      }}
                    />

                    {/* Active selected slice (Glowing Emerald Bar) */}
                    <div
                      style={{
                        position: 'absolute',
                        left: `${startPct}%`,
                        width: `${Math.max(0, endPct - startPct)}%`,
                        top: 0,
                        bottom: 0,
                        background: trimEnabled
                          ? 'linear-gradient(90deg, rgba(16, 185, 129, 0.24) 0%, rgba(5, 150, 105, 0.36) 100%)'
                          : 'rgba(75, 85, 99, 0.35)',
                        borderTop: trimEnabled ? '2px solid #10b981' : '2px solid #6b7280',
                        borderBottom: trimEnabled ? '2px solid #10b981' : '2px solid #6b7280',
                        zIndex: 2,
                        pointerEvents: 'none',
                      }}
                    />

                    {/* Right inactive unselected area overlay */}
                    <div
                      style={{
                        position: 'absolute',
                        left: `${endPct}%`,
                        right: 0,
                        top: 0,
                        bottom: 0,
                        background: 'rgba(0, 0, 0, 0.7)',
                        zIndex: 2,
                        pointerEvents: 'none',
                      }}
                    />

                    {/* Live Playhead Indicator */}
                    <div
                      style={{
                        position: 'absolute',
                        left: `${playheadPct}%`,
                        top: 0,
                        bottom: 0,
                        width: '2px',
                        background: '#fbbf24',
                        zIndex: 3,
                        boxShadow: '0 0 8px rgba(251, 191, 36, 0.8)',
                        pointerEvents: 'none',
                      }}
                    />
                  </div>

                  {/* Start Draggable Handle */}
                  {trimEnabled && (
                    <div
                      data-testid="ef-trim-start-handle"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        setDraggingThumb('start');
                      }}
                      title={`Start Time: ${trimStartTime.toFixed(2)}s`}
                      style={{
                        position: 'absolute',
                        left: `${startPct}%`,
                        top: '-3px',
                        bottom: '-3px',
                        width: '14px',
                        transform: 'translateX(-50%)',
                        background: draggingThumb === 'start' ? '#34d399' : '#10b981',
                        border: '1.5px solid #ffffff',
                        borderRadius: '4px',
                        cursor: 'ew-resize',
                        zIndex: 5,
                        touchAction: 'none',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.65)',
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      <div style={{ width: '2px', height: '16px', background: '#ffffff', borderRadius: '1px' }} />
                    </div>
                  )}

                  {/* End Draggable Handle */}
                  {trimEnabled && (
                    <div
                      data-testid="ef-trim-end-handle"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        setDraggingThumb('end');
                      }}
                      title={`End Time: ${trimEndTime.toFixed(2)}s`}
                      style={{
                        position: 'absolute',
                        left: `${endPct}%`,
                        top: '-3px',
                        bottom: '-3px',
                        width: '14px',
                        transform: 'translateX(-50%)',
                        background: draggingThumb === 'end' ? '#34d399' : '#10b981',
                        border: '1.5px solid #ffffff',
                        borderRadius: '4px',
                        cursor: 'ew-resize',
                        zIndex: 5,
                        touchAction: 'none',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.65)',
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      <div style={{ width: '2px', height: '16px', background: '#ffffff', borderRadius: '1px' }} />
                    </div>
                  )}
                </div>
              </div>

              {/* Exact Number Inputs for Start and End Times */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '12px',
                  marginBottom: '14px',
                  opacity: trimEnabled ? 1 : 0.6,
                  pointerEvents: trimEnabled ? 'auto' : 'none',
                }}
              >
                {/* Start Time Box */}
                <div
                  style={{
                    background: '#13131c',
                    border: '1px solid #2c2c3b',
                    borderRadius: '8px',
                    padding: '8px 12px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '4px',
                    }}
                  >
                    <label
                      htmlFor="efTrimStartInput"
                      style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600 }}
                    >
                      {isAr ? 'وقت البداية (Start)' : 'Start Time'}
                    </label>
                    <span
                      style={{
                        fontSize: '10.5px',
                        color: '#6ee7b7',
                        fontFamily: 'monospace',
                        background: 'rgba(16, 185, 129, 0.1)',
                        padding: '1px 5px',
                        borderRadius: '4px',
                      }}
                    >
                      {isAr ? 'إطار: ' : 'Fr: '}
                      {Math.round(trimStartTime * fps)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      id="efTrimStartInput"
                      type="number"
                      min={0}
                      max={Math.max(0, trimEndTime - 0.05)}
                      step={0.05}
                      value={trimStartTime}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        if (Number.isFinite(val)) {
                          const next = Number(Math.max(0, Math.min(trimEndTime - 0.05, val)).toFixed(2));
                          setTrimStartTime(next);
                          setPlaybackTime(next);
                          seekStagePreviewTo(next);
                        }
                      }}
                      style={{
                        width: '100%',
                        height: '30px',
                        background: '#1e1e28',
                        border: '1px solid #3d3d4e',
                        borderRadius: '6px',
                        color: '#ffffff',
                        textAlign: 'center',
                        fontSize: '13px',
                        fontFamily: 'monospace',
                        outline: 'none',
                      }}
                    />
                    <span style={{ fontSize: '12px', color: '#94a3b8', width: '12px' }}>s</span>
                  </div>
                </div>

                {/* End Time Box */}
                <div
                  style={{
                    background: '#13131c',
                    border: '1px solid #2c2c3b',
                    borderRadius: '8px',
                    padding: '8px 12px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '4px',
                    }}
                  >
                    <label
                      htmlFor="efTrimEndInput"
                      style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600 }}
                    >
                      {isAr ? 'وقت النهاية (End)' : 'End Time'}
                    </label>
                    <span
                      style={{
                        fontSize: '10.5px',
                        color: '#6ee7b7',
                        fontFamily: 'monospace',
                        background: 'rgba(16, 185, 129, 0.1)',
                        padding: '1px 5px',
                        borderRadius: '4px',
                      }}
                    >
                      {isAr ? 'إطار: ' : 'Fr: '}
                      {Math.round(trimEndTime * fps)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      id="efTrimEndInput"
                      type="number"
                      min={Math.max(0.05, trimStartTime + 0.05)}
                      max={totalDuration}
                      step={0.05}
                      value={trimEndTime}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        if (Number.isFinite(val)) {
                          const next = Number(Math.max(trimStartTime + 0.05, Math.min(totalDuration, val)).toFixed(2));
                          setTrimEndTime(next);
                          setPlaybackTime(next);
                          seekStagePreviewTo(next);
                        }
                      }}
                      style={{
                        width: '100%',
                        height: '30px',
                        background: '#1e1e28',
                        border: '1px solid #3d3d4e',
                        borderRadius: '6px',
                        color: '#ffffff',
                        textAlign: 'center',
                        fontSize: '13px',
                        fontFamily: 'monospace',
                        outline: 'none',
                      }}
                    />
                    <span style={{ fontSize: '12px', color: '#94a3b8', width: '12px' }}>s</span>
                  </div>
                </div>
              </div>

              {/* Quick Preset Buttons & Playback Toggle */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                  opacity: trimEnabled ? 1 : 0.6,
                  pointerEvents: trimEnabled ? 'auto' : 'none',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setTrimStartTime(0);
                      setTrimEndTime(totalDuration);
                      setPlaybackTime(0);
                      seekStagePreviewTo(0);
                    }}
                    style={{
                      padding: '4px 8px',
                      borderRadius: '6px',
                      background: '#1e1e28',
                      border: '1px solid #373747',
                      color: '#cbd5e1',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {isAr ? 'الملف كامل (100%)' : 'Full File (100%)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTrimStartTime(0);
                      setTrimEndTime(Number((totalDuration * 0.5).toFixed(2)));
                      setPlaybackTime(0);
                      seekStagePreviewTo(0);
                    }}
                    style={{
                      padding: '4px 8px',
                      borderRadius: '6px',
                      background: '#1e1e28',
                      border: '1px solid #373747',
                      color: '#cbd5e1',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {isAr ? 'النصف الأول (50%)' : 'First Half (50%)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const mid = Number((totalDuration * 0.5).toFixed(2));
                      setTrimStartTime(mid);
                      setTrimEndTime(totalDuration);
                      setPlaybackTime(mid);
                      seekStagePreviewTo(mid);
                    }}
                    style={{
                      padding: '4px 8px',
                      borderRadius: '6px',
                      background: '#1e1e28',
                      border: '1px solid #373747',
                      color: '#cbd5e1',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {isAr ? 'النصف الثاني (50%)' : 'Second Half (50%)'}
                  </button>
                  {totalDuration > 2.0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setTrimStartTime(0);
                        setTrimEndTime(2.0);
                        setPlaybackTime(0);
                        seekStagePreviewTo(0);
                      }}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        background: '#1e1e28',
                        border: '1px solid #373747',
                        color: '#cbd5e1',
                        fontSize: '11px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {isAr ? 'أول 2 ثواني' : 'First 2s'}
                    </button>
                  )}
                </div>

                {/* Preview Play/Pause Button */}
                <button
                  type="button"
                  id="efTogglePlayTrimBtn"
                  onClick={() => setIsPlayingTrim((p) => !p)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '6px',
                    background: isPlayingTrim ? 'rgba(16, 185, 129, 0.2)' : '#272738',
                    border: isPlayingTrim
                      ? '1px solid rgba(16, 185, 129, 0.5)'
                      : '1px solid #3e3e52',
                    color: isPlayingTrim ? '#6ee7b7' : '#ffffff',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <span>{isPlayingTrim ? '⏸' : '▶'}</span>
                  <span>{isPlayingTrim ? (isAr ? 'إيقاف المعاينة' : 'Pause Loop') : (isAr ? 'معاينة المقطع' : 'Play Loop')}</span>
                </button>
              </div>
            </div>

            {/* 2. EDGE MARGINS & FEATHER RADIUS SECTION */}
            <div
              id="efEdgeParametersSection"
              style={{
                background: 'linear-gradient(180deg, #181822 0%, #15151e 100%)',
                border: isFeatherCurrentlyActive
                  ? '1px solid rgba(124, 92, 255, 0.45)'
                  : '1px solid #282835',
                borderRadius: '10px',
                padding: '16px 18px',
                boxShadow: isFeatherCurrentlyActive ? '0 4px 20px rgba(124, 92, 255, 0.08)' : 'none',
                transition: 'border-color 0.2s ease',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '14px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '15px' }}>📐</span>
                  <div>
                    <h3
                      style={{
                        margin: 0,
                        fontSize: '14px',
                        fontWeight: 700,
                        color: isFeatherCurrentlyActive ? '#c4b5fd' : '#e4e4e7',
                      }}
                    >
                      {isAr ? 'هوامش ونصف قطر التدرج (Edge Parameters)' : 'Edge Parameters & Margins'}
                    </h3>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                      {isAr
                        ? 'لا يتفعل نظام الشفافية إلا عند تفعيله أو تحريك الهوامش يدوياً'
                        : 'Transparency activates only when toggled on or when margins are adjusted'}
                    </div>
                  </div>
                </div>

                {/* Toggle Switch for Edge Feather */}
                <button
                  type="button"
                  id="efFeatherToggleBtn"
                  role="switch"
                  aria-checked={isFeatherCurrentlyActive}
                  onClick={() => {
                    if (isFeatherCurrentlyActive) {
                      setFeatherEnabled(false);
                      setTopMargin(0);
                      setBottomMargin(0);
                      setLeftMargin(0);
                      setRightMargin(0);
                      setFeatherRadius(0);
                    } else {
                      setFeatherEnabled(true);
                      if (
                        topMargin === 0 &&
                        bottomMargin === 0 &&
                        leftMargin === 0 &&
                        rightMargin === 0 &&
                        featherRadius === 0
                      ) {
                        setFeatherRadius(50);
                      }
                    }
                  }}
                  style={{
                    width: '44px',
                    height: '24px',
                    borderRadius: '99px',
                    background: isFeatherCurrentlyActive ? '#7c5cff' : '#272733',
                    border: isFeatherCurrentlyActive ? '1px solid #a78bfa' : '1px solid #3b3b4a',
                    position: 'relative',
                    cursor: 'pointer',
                    padding: 0,
                    transition: 'all 0.2s ease',
                  }}
                  title={isAr ? 'تفعيل / إيقاف نظام شفافية الحواف' : 'Toggle Edge Feather Transparency'}
                >
                  <div
                    style={{
                      width: '18px',
                      height: '18px',
                      borderRadius: '50%',
                      background: '#ffffff',
                      position: 'absolute',
                      top: '2px',
                      left: isFeatherCurrentlyActive ? '22px' : '2px',
                      transition: 'left 0.2s ease',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
                    }}
                  />
                </button>
              </div>

              {/* Fog & Atmospheric Edge Style Presets (Categorized Studio Grid) */}
              <div style={{ marginBottom: '14px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    flexWrap: 'wrap',
                    marginBottom: '8px',
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#ddd6fe' }}>
                    {isAr ? '☁️ أشكال وتأثيرات الشفافية والحواف' : '☁️ Transparency Edge Styles'}
                  </span>
                  <span style={{ fontSize: '10.5px', color: '#a5b4fc' }}>
                    {isAr
                      ? EDGE_FEATHER_STYLE_PRESETS.find((p) => p.id === featherStyle)?.descAr
                      : EDGE_FEATHER_STYLE_PRESETS.find((p) => p.id === featherStyle)?.descEn}
                  </span>
                </div>

                {/* Category Filter Tabs */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    flexWrap: 'wrap',
                    marginBottom: '9px',
                  }}
                >
                  {(
                    [
                      { id: 'all', ar: `الكل (${EDGE_FEATHER_STYLE_PRESETS.length})`, en: `All (${EDGE_FEATHER_STYLE_PRESETS.length})` },
                      {
                        id: 'fog',
                        ar: `ضباب ودخان (${EDGE_FEATHER_STYLE_PRESETS.filter((p) => p.category === 'fog').length})`,
                        en: 'Fog & Mist',
                      },
                      {
                        id: 'frame',
                        ar: `إطارات وأشكال (${EDGE_FEATHER_STYLE_PRESETS.filter((p) => p.category === 'frame').length})`,
                        en: 'Frames & Shapes',
                      },
                      {
                        id: 'artistic',
                        ar: `فنية وتموجات (${EDGE_FEATHER_STYLE_PRESETS.filter((p) => p.category === 'artistic').length})`,
                        en: 'Artistic & Waves',
                      },
                    ] as const
                  ).map((cat) => {
                    const active = styleCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        data-testid={`ef-cat-${cat.id}`}
                        onClick={() => setStyleCategory(cat.id)}
                        style={{
                          padding: '4px 11px',
                          borderRadius: '99px',
                          fontSize: '11px',
                          fontWeight: active ? 700 : 500,
                          background: active ? 'rgba(124, 92, 255, 0.28)' : '#1a1a24',
                          border: active ? '1px solid #a78bfa' : '1px solid #2d2d3d',
                          color: active ? '#f5f3ff' : '#94a3b8',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        {isAr ? cat.ar : cat.en}
                      </button>
                    );
                  })}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))',
                    gap: '8px',
                  }}
                >
                  {EDGE_FEATHER_STYLE_PRESETS.filter((p) => styleCategory === 'all' || p.category === styleCategory).map((preset) => {
                    const isSelected = featherStyle === preset.id;
                    const thumbUrl = miniThumbs[preset.id] || '';
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`ef-style-${preset.id}`}
                        onClick={() => applyStylePreset(preset.id)}
                        title={isAr ? preset.descAr : preset.descEn}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '6px 6px 7px',
                          borderRadius: '9px',
                          background: isSelected
                            ? 'linear-gradient(180deg, rgba(124,92,255,0.3) 0%, rgba(109,40,217,0.18) 100%)'
                            : '#1b1b26',
                          border: isSelected
                            ? '1.5px solid #a78bfa'
                            : '1px solid #2d2d3e',
                          boxShadow: isSelected ? '0 0 14px rgba(124,92,255,0.28)' : 'none',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <div
                          style={{
                            width: '100%',
                            height: '42px',
                            borderRadius: '6px',
                            overflow: 'hidden',
                            background: '#09090d',
                            border: isSelected ? '1px solid rgba(196,181,253,0.4)' : '1px solid rgba(255,255,255,0.08)',
                          }}
                        >
                          {thumbUrl && (
                            <img
                              src={thumbUrl}
                              alt={preset.nameEn}
                              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                            />
                          )}
                        </div>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: isSelected ? 700 : 500,
                            color: isSelected ? '#ffffff' : '#cbd5e1',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: '100%',
                          }}
                        >
                          {isAr ? preset.nameAr : preset.nameEn}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Quick Edge Target Buttons */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                    gap: '6px',
                    marginTop: '10px',
                  }}
                >
                  {(
                    [
                      { id: 'top', ar: 'أعلى فقط', en: 'Top Only' },
                      { id: 'topBottom', ar: 'أعلى وأسفل', en: 'Top & Bottom' },
                      { id: 'all', ar: 'كل الحواف', en: 'All Edges' },
                      { id: 'cinema', ar: 'إطار سينمائي', en: 'Cinema Frame' },
                    ] as const
                  ).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      data-testid={`ef-quick-${q.id}`}
                      onClick={() => applyQuickEdges(q.id)}
                      style={{
                        padding: '6px 4px',
                        borderRadius: '6px',
                        background: '#20202c',
                        border: '1px solid #323244',
                        color: '#e2e8f0',
                        fontSize: '10.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {isAr ? q.ar : q.en}
                    </button>
                  ))}
                </div>

                {/* Quick Transparency Strength Presets */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    marginTop: '8px',
                    padding: '6px 8px',
                    borderRadius: '8px',
                    background: 'rgba(139, 92, 246, 0.06)',
                    border: '1px solid rgba(139, 92, 246, 0.18)',
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#c4b5fd' }}>
                    {isAr ? 'قوة الشفافية السريعة:' : 'Quick Opacity Fade:'}
                  </span>
                  <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                    {(
                      [
                        { id: 'soft', ar: 'خفيف', en: 'Light' },
                        { id: 'medium', ar: 'متوسط', en: 'Medium' },
                        { id: 'strong', ar: 'قوي', en: 'Strong' },
                        { id: 'deep', ar: 'عميق جداً', en: 'Deep' },
                      ] as const
                    ).map((lv) => (
                      <button
                        key={lv.id}
                        type="button"
                        data-testid={`ef-strength-${lv.id}`}
                        onClick={() => applyStrengthPreset(lv.id)}
                        style={{
                          padding: '3px 10px',
                          borderRadius: '6px',
                          background: '#221f35',
                          border: '1px solid rgba(167, 139, 250, 0.35)',
                          color: '#ede9fe',
                          fontSize: '10.5px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {isAr ? lv.ar : lv.en}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Organic Fog Fine-Tuning Controls (Shown when any non-smooth style is selected) */}
              {featherStyle !== 'smooth' && (
                <div
                  style={{
                    background: 'rgba(124, 92, 255, 0.06)',
                    border: '1px solid rgba(167, 139, 250, 0.25)',
                    borderRadius: '8px',
                    padding: '11px 12px',
                    marginBottom: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#c4b5fd' }}>
                      {isAr ? '🎛️ ضبط تفاصيل الضباب والتموج' : '🎛️ Organic Fog Fine-Tuning'}
                    </span>
                    <button
                      type="button"
                      data-testid="ef-shuffle-seed-btn"
                      onClick={() => {
                        setFeatherEnabled(true);
                        setNoiseSeed(Math.floor(Math.random() * 9000) + 1);
                      }}
                      style={{
                        padding: '3px 9px',
                        borderRadius: '6px',
                        background: 'rgba(124, 92, 255, 0.22)',
                        border: '1px solid rgba(167, 139, 250, 0.45)',
                        color: '#f5f3ff',
                        fontSize: '10.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {isAr ? `🎲 تبديل الشكل (#${noiseSeed})` : `🎲 Shuffle (#${noiseSeed})`}
                    </button>
                  </div>

                  {/* Cloud / Pattern Scale */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: '#cbd5e1', marginBottom: '4px' }}>
                      <span>{isAr ? 'حجم السحب / الضباب' : 'Cloud Scale'}</span>
                      <span style={{ fontFamily: 'monospace', color: '#c4b5fd' }}>{noiseScale}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={noiseScale}
                      onChange={(e) => {
                        setFeatherEnabled(true);
                        setNoiseScale(Number(e.target.value));
                      }}
                      style={{
                        width: '100%',
                        height: '5px',
                        borderRadius: '99px',
                        appearance: 'none',
                        WebkitAppearance: 'none',
                        background: `linear-gradient(90deg, #8b5cf6 ${((noiseScale - 10) / 90) * 100}%, #272730 ${((noiseScale - 10) / 90) * 100}%)`,
                        accentColor: '#8b5cf6',
                        cursor: 'pointer',
                      }}
                    />
                  </div>

                  {/* Organic Strength */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: '#cbd5e1', marginBottom: '4px' }}>
                      <span>{isAr ? 'قوة التموج والتداخل' : 'Fog Irregularity'}</span>
                      <span style={{ fontFamily: 'monospace', color: '#c4b5fd' }}>{noiseStrength}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={noiseStrength}
                      onChange={(e) => {
                        setFeatherEnabled(true);
                        setNoiseStrength(Number(e.target.value));
                      }}
                      style={{
                        width: '100%',
                        height: '5px',
                        borderRadius: '99px',
                        appearance: 'none',
                        WebkitAppearance: 'none',
                        background: `linear-gradient(90deg, #8b5cf6 ${noiseStrength}%, #272730 ${noiseStrength}%)`,
                        accentColor: '#8b5cf6',
                        cursor: 'pointer',
                      }}
                    />
                  </div>

                  {/* Diffusion Softness */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: '#cbd5e1', marginBottom: '4px' }}>
                      <span>{isAr ? 'نعومة الانتشار الضبابي' : 'Diffusion Softness'}</span>
                      <span style={{ fontFamily: 'monospace', color: '#c4b5fd' }}>{noiseSoftness}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={noiseSoftness}
                      onChange={(e) => {
                        setFeatherEnabled(true);
                        setNoiseSoftness(Number(e.target.value));
                      }}
                      style={{
                        width: '100%',
                        height: '5px',
                        borderRadius: '99px',
                        appearance: 'none',
                        WebkitAppearance: 'none',
                        background: `linear-gradient(90deg, #8b5cf6 ${((noiseSoftness - 10) / 90) * 100}%, #272730 ${((noiseSoftness - 10) / 90) * 100}%)`,
                        accentColor: '#8b5cf6',
                        cursor: 'pointer',
                      }}
                    />
                  </div>

                  {/* Fade Curve Selector */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', paddingTop: '2px' }}>
                    <span style={{ fontSize: '11.5px', color: '#cbd5e1' }}>
                      {isAr ? 'كثافة التلاشي' : 'Falloff Curve'}
                    </span>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      {(
                        [
                          { id: 'soft', ar: 'خفيف هوائي', en: 'Airy' },
                          { id: 'smooth', ar: 'متوازن', en: 'Balanced' },
                          { id: 'deep', ar: 'عميق مخملي', en: 'Deep' },
                        ] as const
                      ).map((cv) => (
                        <button
                          key={cv.id}
                          type="button"
                          onClick={() => {
                            setFeatherEnabled(true);
                            setFadeCurve(cv.id);
                          }}
                          style={{
                            padding: '3px 9px',
                            borderRadius: '5px',
                            fontSize: '10.5px',
                            fontWeight: fadeCurve === cv.id ? 700 : 500,
                            background: fadeCurve === cv.id ? '#7c5cff' : '#1e1e2a',
                            border: fadeCurve === cv.id ? '1px solid #a78bfa' : '1px solid #323244',
                            color: fadeCurve === cv.id ? '#ffffff' : '#cbd5e1',
                            cursor: 'pointer',
                          }}
                        >
                          {isAr ? cv.ar : cv.en}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 4 Margin Inputs in compact 2×2 studio grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '10px 14px',
                }}
              >
                {[
                  { label: isAr ? 'الهامش العلوي' : 'Top Margin', val: topMargin, side: 'top' as const, id: 'efTopMargin' },
                  { label: isAr ? 'الهامش السفلي' : 'Bottom Margin', val: bottomMargin, side: 'bottom' as const, id: 'efBottomMargin' },
                  { label: isAr ? 'الهامش الأيسر' : 'Left Margin', val: leftMargin, side: 'left' as const, id: 'efLeftMargin' },
                  { label: isAr ? 'الهامش الأيمن' : 'Right Margin', val: rightMargin, side: 'right' as const, id: 'efRightMargin' },
                ].map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      padding: '6px 10px',
                      background: '#181822',
                      border: '1px solid #282838',
                      borderRadius: '7px',
                    }}
                  >
                    <label
                      htmlFor={item.id}
                      style={{
                        fontSize: '12px',
                        color: '#cbd5e1',
                        fontWeight: 500,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.label}
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <input
                        id={item.id}
                        type="number"
                        min={0}
                        max={MAX_EDGE_FEATHER_MARGIN_PCT}
                        value={item.val}
                        onChange={(e) => updateMarginValue(item.side, Number(e.target.value))}
                        style={{
                          width: '56px',
                          height: '29px',
                          background: '#121218',
                          border: '1px solid #353542',
                          borderRadius: '6px',
                          color: '#ffffff',
                          textAlign: 'center',
                          fontSize: '12.5px',
                          fontFamily: 'monospace',
                          outline: 'none',
                        }}
                      />
                      <span style={{ fontSize: '12px', color: '#9ca3af' }}>%</span>
                    </div>
                  </div>
                ))}
              </div>

              <div
                style={{
                  height: '1px',
                  background: '#262630',
                  margin: '18px 0',
                }}
              />

              {/* Feather Radius */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '12px',
                }}
              >
                <label
                  htmlFor="efFeatherRadius"
                  style={{
                    fontSize: '13px',
                    color: '#cbd5e1',
                    fontWeight: 500,
                  }}
                >
                  {isAr ? 'نصف قطر التدرج (Feather Radius)' : 'Feather Radius'}
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    id="efFeatherRadius"
                    type="number"
                    min={0}
                    max={200}
                    value={featherRadius}
                    onChange={(e) => updateFeatherRadiusValue(Number(e.target.value))}
                    style={{
                      width: '66px',
                      height: '32px',
                      background: '#1c1c22',
                      border: '1px solid #353542',
                      borderRadius: '6px',
                      color: '#ffffff',
                      textAlign: 'center',
                      fontSize: '13px',
                      fontFamily: 'monospace',
                      outline: 'none',
                    }}
                  />
                  <span style={{ fontSize: '13px', color: '#9ca3af', width: '18px' }}>px</span>
                </div>
              </div>

              {/* Purple Range Slider */}
              <div style={{ padding: '2px 0 4px' }}>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={featherRadius}
                  onChange={(e) => updateFeatherRadiusValue(Number(e.target.value))}
                  style={{
                    width: '100%',
                    height: '6px',
                    borderRadius: '99px',
                    appearance: 'none',
                    WebkitAppearance: 'none',
                    background: `linear-gradient(90deg, #7c5cff ${sliderPct}%, #272730 ${sliderPct}%)`,
                    accentColor: '#7c5cff',
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Fixed Sticky Studio Footer — Always Visible */}
        <div
          style={{
            flexShrink: 0,
            borderTop: '1px solid #262634',
            background: '#101016',
            padding: '11px 22px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          {/* Compact Info notice about baking transparency */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 11px',
              background: 'rgba(139, 92, 246, 0.08)',
              border: '1px solid rgba(139, 92, 246, 0.24)',
              borderRadius: '7px',
              fontSize: '11.5px',
              color: '#ddd6fe',
              lineHeight: 1.4,
            }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ flexShrink: 0, color: '#a78bfa' }}
            >
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
              <polyline points="17 21 17 13 7 13 7 21" />
              <polyline points="7 3 7 8 15 8" />
            </svg>
            <span>
              {isAr
                ? 'عند النقر على "حفظ وتثبيت الشفافية"، يتم دمج تدرج الشفافية مباشرة داخل بكسلات طبقات الصور الأساسية لتثبيتها عند التحريك أو التصدير.'
                : 'Baking transparency embeds the gradient directly into primary layer image pixels so shifting preserves the shape on export.'}
            </span>
          </div>

          {/* Footer Action Buttons */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              id="efCancelBtn"
              onClick={onClose}
              disabled={isBaking}
              style={{
                padding: '9px 18px',
                borderRadius: '7px',
                background: '#1c1c24',
                border: '1px solid #383845',
                color: '#e4e4e7',
                fontSize: '13px',
                fontWeight: 500,
                cursor: isBaking ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                opacity: isBaking ? 0.6 : 1,
              }}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
              <span>{isAr ? 'إلغاء' : 'Cancel'}</span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                id="efBakeBtn"
                onClick={handleBakeTransparency}
                disabled={isBaking}
                title={
                  isAr
                    ? 'تثبيت وحفظ تدرج الشفافية مباشرة داخل طبقات الصور الأساسية للمشروع'
                    : 'Bake transparency directly into primary layer image pixels'
                }
                style={{
                  padding: '9px 18px',
                  borderRadius: '7px',
                  background: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
                  border: '1px solid #a78bfa',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: isBaking ? 'wait' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  boxShadow: '0 4px 14px rgba(139, 92, 246, 0.35)',
                  opacity: isBaking ? 0.75 : 1,
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                  <polyline points="17 21 17 13 7 13 7 21" />
                  <polyline points="7 3 7 8 15 8" />
                </svg>
                <span>
                  {isBaking
                    ? (isAr ? 'جارٍ الحفظ في الطبقات...' : 'Baking into layers...')
                    : (isAr
                        ? 'حفظ وتثبيت الشفافية في طبقات الصور الأساسية'
                        : 'Bake into Primary Layer Images')}
                </span>
              </button>

              <button
                type="button"
                id="efApplyBtn"
                onClick={handleApplyClick}
                disabled={isBaking}
                style={{
                  padding: '9px 20px',
                  borderRadius: '7px',
                  background: 'linear-gradient(135deg, #7c5cff 0%, #4f46e5 100%)',
                  border: '1px solid #a78bfa',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: isBaking ? 'wait' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  boxShadow: '0 4px 14px rgba(124, 92, 255, 0.35)',
                  opacity: isBaking ? 0.75 : 1,
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>{isAr ? 'تطبيق وقص العرض' : 'Apply Settings'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
