import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  FileCode2,
  FlipHorizontal2,
  ImagePlus,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  Redo2,
  Upload,
  Wand2,
  X,
  AlertCircle,
  Check,
  Palette,
} from 'lucide-react';
import type { EditorLayer, Locale, SequenceLibraryItem } from '../types/svga';
import {
  buildEditorLayersFromPlannedEffects,
  decodeAnimatedRasterToFrames,
  detectSvgAnimationFormat,
  extractDominantPalette,
  normalizeServerAiPlan,
  parsePromptLocally,
  rasterizeAnimatedSvgToFrames,
  rasterizeLottieJsonToFrames,
  sanitizeSvgMarkup,
  searchLibraryPresetsForQuery,
  type AiEffectPalette,
  type AiPlannedEffectItem,
} from '../utils/aiEffectsEngine';
import {
  VFX_CATALOG,
  getVfxDisplayName,
  materializeVfxPreset,
} from '../utils/vfxLibrary';

export interface AiEffectsApplyPayload {
  frontLayers: EditorLayer[];
  backLayers: EditorLayer[];
  newSequenceItems: SequenceLibraryItem[];
  summary: string;
}

interface AiEffectsAssistantModalProps {
  locale: Locale;
  layers: EditorLayer[];
  selectedLayerId: string | null;
  canvasWidth: number;
  canvasHeight: number;
  durationSec: number;
  canvasSnapshotDataUrl: string | null;
  onClose: () => void;
  onApplyEffects: (payload: AiEffectsApplyPayload) => void;
  onImportSvgaFile?: (file: File) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
}

interface FrameCacheEntry {
  key: string;
  images: HTMLImageElement[];
  loading: boolean;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawLightningArc(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  accent: string,
  seed: number,
  phase: number
) {
  const segs = 9;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const nx = -dy / Math.max(1, Math.hypot(dx, dy));
  const ny = dx / Math.max(1, Math.hypot(dx, dy));

  const buildPath = () => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const jitter =
        Math.sin(t * 17.3 + seed * 1.9 + phase * 11) *
        Math.cos(t * 9.7 - seed + phase * 7) *
        14;
      ctx.lineTo(x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter);
    }
    ctx.lineTo(x2, y2);
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.2;
  buildPath();
  ctx.stroke();

  ctx.shadowBlur = 4;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.4;
  buildPath();
  ctx.stroke();
  ctx.restore();
}

export const AiEffectsAssistantModal: React.FC<AiEffectsAssistantModalProps> = ({
  locale,
  layers,
  selectedLayerId,
  canvasWidth,
  canvasHeight,
  durationSec,
  canvasSnapshotDataUrl,
  onClose,
  onApplyEffects,
  onImportSvgaFile,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
}) => {
  const isAr = locale === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';

  const [prompt, setPrompt] = useState('');
  const [targetLayerId, setTargetLayerId] = useState<string>(selectedLayerId || '');
  const [showSvgInput, setShowSvgInput] = useState(false);
  const [customSvgHint, setCustomSvgHint] = useState('');
  const [palette, setPalette] = useState<AiEffectPalette>({
    primary: '#fbbf24',
    secondary: '#f97316',
    accent: '#fef08a',
  });
  const [items, setItems] = useState<AiPlannedEffectItem[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [planSummary, setPlanSummary] = useState<string>('');
  const [planSource, setPlanSource] = useState<'gemini' | 'local' | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [isImportingAsset, setIsImportingAsset] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotImgRef = useRef<HTMLImageElement | null>(null);
  const frameCacheRef = useRef<Map<string, FrameCacheEntry>>(new Map());
  const svgFileInputRef = useRef<HTMLInputElement | null>(null);
  const lottieFileInputRef = useRef<HTMLInputElement | null>(null);
  const animRasterInputRef = useRef<HTMLInputElement | null>(null);
  const pngSeqInputRef = useRef<HTMLInputElement | null>(null);
  const svgaInputRef = useRef<HTMLInputElement | null>(null);

  // Extract dominant palette from live design snapshot on open
  useEffect(() => {
    let active = true;
    void extractDominantPalette(canvasSnapshotDataUrl).then((pal) => {
      if (active) setPalette(pal);
    });
    if (canvasSnapshotDataUrl) {
      void loadImage(canvasSnapshotDataUrl).then((img) => {
        if (active) snapshotImgRef.current = img;
      });
    } else {
      snapshotImgRef.current = null;
    }
    return () => {
      active = false;
    };
  }, [canvasSnapshotDataUrl]);

  // Cache animated frames for every planned item so the live preview stays smooth at 60fps
  const ensureItemFrames = useCallback(
    async (item: AiPlannedEffectItem) => {
      const cacheKey = `${item.id}|${item.presetId ?? ''}|${item.customSvg ? item.customSvg.length : 0}|${item.customFrames?.length ?? 0}`;
      const existing = frameCacheRef.current.get(item.id);
      if (existing && existing.key === cacheKey) return;

      frameCacheRef.current.set(item.id, { key: cacheKey, images: existing?.images ?? [], loading: true });

      let urls: string[] = [];
      try {
        if (item.customFrames && item.customFrames.length > 0) {
          urls = item.customFrames;
        } else if (item.customSvg) {
          const raster = await rasterizeAnimatedSvgToFrames(item.customSvg, {
            frameCount: 14,
            size: 160,
            durationSec,
          });
          urls = raster.frames;
        } else if (item.presetId) {
          const preset = VFX_CATALOG.find((p) => p.id === item.presetId);
          if (preset) {
            urls = materializeVfxPreset(preset, locale).previewFrames;
          }
        }
      } catch {
        urls = [];
      }

      if (urls.length === 0) {
        frameCacheRef.current.set(item.id, { key: cacheKey, images: [], loading: false });
        return;
      }

      const loaded = (await Promise.all(urls.map(loadImage))).filter(
        (im): im is HTMLImageElement => im !== null
      );
      // Only commit if key is still latest
      if (frameCacheRef.current.get(item.id)?.key === cacheKey) {
        frameCacheRef.current.set(item.id, { key: cacheKey, images: loaded, loading: false });
      }
    },
    [durationSec, locale]
  );

  useEffect(() => {
    items.forEach((item) => {
      if (item.kind === 'wings_pair' || item.kind === 'sequence' || item.kind === 'custom_svg') {
        void ensureItemFrames(item);
      }
    });
  }, [items, ensureItemFrames]);

  // Real-time animated preview loop
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startTs = performance.now();

    const drawItem = (item: AiPlannedEffectItem, tSec: number, pw: number, ph: number) => {
      if (!item.enabled) return;

      const anchorLayer =
        (item.targetLayerId && layers.find((l) => l.id === item.targetLayerId)) || null;
      const scaleX = pw / Math.max(1, canvasWidth);
      const scaleY = ph / Math.max(1, canvasHeight);
      const anchor = anchorLayer
        ? {
            x: (anchorLayer.x + anchorLayer.width / 2 - (anchorLayer.width * (anchorLayer.scale || 1)) / 2) * scaleX,
            y: (anchorLayer.y + anchorLayer.height / 2 - (anchorLayer.height * (anchorLayer.scale || 1)) / 2) * scaleY,
            w: Math.max(24, anchorLayer.width * (anchorLayer.scale || 1) * scaleX),
            h: Math.max(24, anchorLayer.height * (anchorLayer.scale || 1) * scaleY),
            cx: (anchorLayer.x + anchorLayer.width / 2) * scaleX,
            cy: (anchorLayer.y + anchorLayer.height / 2) * scaleY,
            minDim: Math.min(
              Math.max(24, anchorLayer.width * (anchorLayer.scale || 1) * scaleX),
              Math.max(24, anchorLayer.height * (anchorLayer.scale || 1) * scaleY)
            ),
          }
        : {
            x: 0,
            y: 0,
            w: pw,
            h: ph,
            cx: pw / 2,
            cy: ph / 2,
            minDim: Math.min(pw, ph),
          };

      const speed = Math.max(0.25, item.speed || 1);
      const progress = (((tSec * speed) / Math.max(0.5, durationSec)) % 1 + 1) % 1;
      const animProgress = item.reverse ? 1 - progress : progress;

      ctx.save();
      ctx.globalAlpha = Math.max(0.05, Math.min(1, item.opacity));

      if (item.kind === 'wings_pair') {
        const imgs = frameCacheRef.current.get(item.id)?.images ?? [];
        const wingSize = Math.max(40, Math.min(pw * 0.56, anchor.minDim * item.sizeRatio * 0.62));
        const spread = anchor.w * 0.36;
        const baseCy = anchor.cy + item.offsetYRatio * ph;
        const rightCx = anchor.cx + spread + wingSize * 0.25 + item.offsetXRatio * pw;
        const leftCx = anchor.cx - spread - wingSize * 0.25 + item.offsetXRatio * pw;
        const flap = Math.sin(animProgress * Math.PI * 2) * 0.14;
        const frameImg = imgs.length > 0 ? imgs[Math.floor(animProgress * imgs.length) % imgs.length] : null;

        const drawWing = (cx: number, isLeft: boolean) => {
          ctx.save();
          ctx.translate(cx, baseCy);
          ctx.rotate(((isLeft ? -item.rotation : item.rotation) * Math.PI) / 180 + (isLeft ? -flap : flap));
          const fx = (isLeft ? !item.flipX : item.flipX) ? -1 : 1;
          ctx.scale(fx, 1);
          if (frameImg) {
            ctx.drawImage(frameImg, -wingSize / 2, -wingSize / 2, wingSize, wingSize);
          } else {
            ctx.fillStyle = item.primaryColor;
            ctx.beginPath();
            ctx.ellipse(wingSize * 0.18, 0, wingSize * 0.42, wingSize * 0.2, -0.35, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        };

        drawWing(rightCx, false);
        drawWing(leftCx, true);
      } else if (item.kind === 'particle') {
        const count = Math.max(8, Math.min(48, item.particleCount ?? 26));
        const rBase = anchor.minDim * item.sizeRatio * 0.44;
        const cx = anchor.cx + item.offsetXRatio * pw;
        const cy = anchor.cy + item.offsetYRatio * ph;
        for (let i = 0; i < count; i++) {
          const seed = i * 1.6180339;
          const angle =
            item.particleMode === 'vortex'
              ? seed * 6.283 + animProgress * Math.PI * 2
              : seed * 12.9898;
          const rad =
            item.particleMode === 'vortex'
              ? rBase * (0.7 + 0.3 * Math.sin(seed * 4))
              : rBase * (0.28 + ((seed * 3.17) % 0.85));
          const px = cx + Math.cos(angle) * rad;
          const py =
            item.particleMode === 'fall'
              ? ((cy - rBase + ((seed * 97 + animProgress * rBase * 2) % (rBase * 2))))
              : cy + Math.sin(angle) * rad;
          const twinkle = 0.3 + 0.7 * Math.abs(Math.sin(animProgress * Math.PI * 2 + seed * 5));
          const sz = Math.max(2.5, anchor.minDim * 0.022) * (0.65 + 0.7 * twinkle);

          ctx.save();
          ctx.translate(px, py);
          ctx.globalAlpha = item.opacity * twinkle;
          ctx.fillStyle = i % 3 === 0 ? item.accentColor : item.primaryColor;
          ctx.shadowColor = item.primaryColor;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          if (item.particleShape === 'heart') {
            ctx.arc(-sz * 0.35, -sz * 0.2, sz * 0.45, 0, Math.PI * 2);
            ctx.arc(sz * 0.35, -sz * 0.2, sz * 0.45, 0, Math.PI * 2);
            ctx.moveTo(-sz * 0.75, 0);
            ctx.lineTo(0, sz * 0.9);
            ctx.lineTo(sz * 0.75, 0);
          } else if (item.particleShape === 'dot') {
            ctx.arc(0, 0, sz * 0.65, 0, Math.PI * 2);
          } else {
            // 4-point sparkling star
            ctx.moveTo(0, -sz * 1.25);
            ctx.lineTo(sz * 0.28, -sz * 0.28);
            ctx.lineTo(sz * 1.25, 0);
            ctx.lineTo(sz * 0.28, sz * 0.28);
            ctx.lineTo(0, sz * 1.25);
            ctx.lineTo(-sz * 0.28, sz * 0.28);
            ctx.lineTo(-sz * 1.25, 0);
            ctx.lineTo(-sz * 0.28, -sz * 0.28);
            ctx.closePath();
          }
          ctx.fill();
          ctx.restore();
        }
      } else if (item.kind === 'lightning') {
        const cx = anchor.cx + item.offsetXRatio * pw;
        const cy = anchor.cy + item.offsetYRatio * ph;
        const r = anchor.minDim * item.sizeRatio * 0.46;
        for (let i = 0; i < 4; i++) {
          const a1 = (i * Math.PI) / 2 + (item.rotation * Math.PI) / 180;
          const a2 = a1 + Math.PI / 2;
          drawLightningArc(
            ctx,
            cx + Math.cos(a1) * r,
            cy + Math.sin(a1) * r,
            cx + Math.cos(a2) * r,
            cy + Math.sin(a2) * r,
            item.primaryColor,
            item.accentColor,
            i + 1,
            tSec * speed
          );
        }
      } else if (item.kind === 'light') {
        const ox = anchor.cx + item.offsetXRatio * pw;
        const oy = anchor.cy + item.offsetYRatio * ph;
        const len = Math.max(pw, ph) * 0.72 * item.sizeRatio;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate((item.rotation * Math.PI) / 180 + animProgress * Math.PI * 2);
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < 6; i++) {
          ctx.rotate((Math.PI * 2) / 6);
          const grad = ctx.createLinearGradient(0, 0, len, 0);
          grad.addColorStop(0, item.accentColor);
          grad.addColorStop(0.5, `${item.primaryColor}88`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, -3);
          ctx.lineTo(len, -22);
          ctx.lineTo(len, 22);
          ctx.lineTo(0, 3);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else {
        // sequence / custom_svg / flame_path
        const imgs = frameCacheRef.current.get(item.id)?.images ?? [];
        const baseSz = Math.max(44, anchor.minDim * item.sizeRatio);
        const asp = item.aspectRatio && item.aspectRatio > 0.2 && item.aspectRatio < 5 ? item.aspectRatio : 1;
        const w = asp >= 1 ? baseSz : baseSz * asp;
        const h = asp >= 1 ? baseSz / asp : baseSz;
        let cx = anchor.cx;
        let cy = anchor.cy;
        if (item.placement === 'bottom') cy = anchor.y + anchor.h * 0.88;
        else if (item.placement === 'top') cy = anchor.y + anchor.h * 0.14;
        else if (item.placement === 'left') cx = anchor.x + anchor.w * 0.12;
        else if (item.placement === 'right') cx = anchor.x + anchor.w * 0.88;
        cx += item.offsetXRatio * pw;
        cy += item.offsetYRatio * ph;

        ctx.translate(cx, cy);
        ctx.rotate((item.rotation * Math.PI) / 180);
        if (item.flipX) ctx.scale(-1, 1);

        if (imgs.length > 0) {
          const frame = imgs[Math.floor(animProgress * imgs.length) % imgs.length];
          ctx.drawImage(frame, -w / 2, -h / 2, w, h);
        } else {
          // Subtle pulse indicator while frames are rasterizing
          const g = ctx.createRadialGradient(0, 0, 2, 0, 0, w * 0.42);
          g.addColorStop(0, `${item.accentColor}cc`);
          g.addColorStop(0.55, `${item.primaryColor}66`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, w * (0.36 + 0.08 * Math.sin(tSec * 5)), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    };

    const renderFrame = (now: number) => {
      const tSec = (now - startTs) / 1000;
      const pw = canvas.width;
      const ph = canvas.height;
      ctx.clearRect(0, 0, pw, ph);

      // Subtle checkerboard for transparency clarity
      const sq = 12;
      for (let y = 0; y < ph; y += sq) {
        for (let x = 0; x < pw; x += sq) {
          ctx.fillStyle = ((x / sq + y / sq) & 1) === 0 ? '#111119' : '#181823';
          ctx.fillRect(x, y, sq, sq);
        }
      }

      // 1. Back effects behind design
      items.filter((it) => it.layerOrder === 'back').forEach((it) => drawItem(it, tSec, pw, ph));

      // 2. Original project snapshot (preserved!)
      if (snapshotImgRef.current) {
        ctx.drawImage(snapshotImgRef.current, 0, 0, pw, ph);
      }

      // 3. Front effects over design
      items.filter((it) => it.layerOrder === 'front').forEach((it) => drawItem(it, tSec, pw, ph));

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [items, layers, canvasWidth, canvasHeight, durationSec]);

  const handleRunAiAssistant = useCallback(async () => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      setErrorMsg(
        isAr
          ? 'اكتب وصف التأثيرات المطلوبة أولاً (مثال: أضف جناحين ذهبيين على الجانبين ولهب أسفل التصميم).'
          : 'Please enter a description of the animated effects you want first.'
      );
      return;
    }

    setErrorMsg(null);
    setStatusNote(null);
    setIsAnalyzing(true);

    try {
      const snapshotBase64 =
        canvasSnapshotDataUrl && canvasSnapshotDataUrl.includes(',')
          ? canvasSnapshotDataUrl.split(',')[1]
          : undefined;
      const snapshotMime =
        canvasSnapshotDataUrl?.startsWith('data:image/jpeg')
          ? 'image/jpeg'
          : canvasSnapshotDataUrl?.startsWith('data:image/webp')
          ? 'image/webp'
          : 'image/png';

      const res = await fetch('/api/ai/effects-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          locale,
          canvasWidth,
          canvasHeight,
          durationSec,
          targetLayerId: targetLayerId || null,
          canvasSnapshotBase64: snapshotBase64,
          canvasSnapshotMime: snapshotMime,
          customSvgHint: showSvgInput && customSvgHint.trim() ? customSvgHint.trim() : undefined,
          layers: layers.slice(0, 20).map((l) => ({
            id: l.id,
            name: l.name,
            type: l.type,
            x: l.x,
            y: l.y,
            width: l.width,
            height: l.height,
          })),
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        summary?: string;
        palette?: Partial<AiEffectPalette>;
        items?: Array<Record<string, unknown>>;
      };

      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      const plan = normalizeServerAiPlan(data, palette, locale, durationSec, targetLayerId || null);
      setPalette(plan.palette);
      setItems(plan.items);
      setSelectedItemId(plan.items[0]?.id ?? null);
      setPlanSummary(plan.summary);
      setPlanSource('gemini');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        isAr
          ? `تعذر الاتصال بمحرك الذكاء الاصطناعي: ${message}. يمكنك استخدام زر «بحث فوري من المكتبة» للبحث والتطبيق الفوري بدون إنترنت.`
          : `AI assistant request failed: ${message}. You can use "Instant Library Search" to match presets immediately offline.`
      );
    } finally {
      setIsAnalyzing(false);
    }
  }, [
    prompt,
    isAr,
    canvasSnapshotDataUrl,
    locale,
    canvasWidth,
    canvasHeight,
    durationSec,
    targetLayerId,
    showSvgInput,
    customSvgHint,
    layers,
    palette,
  ]);

  const handleInstantLibrarySearch = useCallback(() => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      setErrorMsg(
        isAr
          ? 'اكتب وصف التأثير المطلوب أولاً للبحث في المكتبة.'
          : 'Please enter a prompt first to search the effects library.'
      );
      return;
    }
    setErrorMsg(null);
    setStatusNote(null);
    const plan = parsePromptLocally(trimmed, palette, locale, durationSec, targetLayerId || null);
    setItems(plan.items);
    setSelectedItemId(plan.items[0]?.id ?? null);
    setPlanSummary(plan.summary);
    setPlanSource('local');
  }, [prompt, isAr, palette, locale, durationSec, targetLayerId]);

  // Multi-format asset importers (SVG SMIL/CSS, Lottie JSON, GIF/WebP, PNG Sequence, SVGA)
  const handleImportSvgMarkupOrFile = useCallback(
    async (rawSvg: string, nameLabel: string) => {
      const clean = sanitizeSvgMarkup(rawSvg);
      if (!clean) {
        setErrorMsg(isAr ? 'ملف أو كود SVG غير صالح.' : 'Invalid SVG markup or file.');
        return;
      }
      setIsImportingAsset(true);
      setErrorMsg(null);
      try {
        const format = detectSvgAnimationFormat(clean);
        const raster = await rasterizeAnimatedSvgToFrames(clean, {
          frameCount: 18,
          size: 180,
          durationSec,
        });
        const newItem: AiPlannedEffectItem = {
          id: `imp-svg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          enabled: true,
          kind: 'custom_svg',
          label: nameLabel,
          category: 'magic',
          query: nameLabel,
          placement: 'center',
          layerOrder: 'front',
          targetLayerId: targetLayerId || null,
          sourceFormat: format,
          sizeRatio: 0.85,
          offsetXRatio: 0,
          offsetYRatio: 0,
          opacity: 0.95,
          speed: 1,
          rotation: 0,
          reverse: false,
          flipX: false,
          primaryColor: palette.primary,
          secondaryColor: palette.secondary,
          accentColor: palette.accent,
          customSvg: clean,
          customFrames: raster.frames,
          frameCount: raster.frames.length,
          aspectRatio: raster.width / Math.max(1, raster.height),
        };
        setItems((prev) => [...prev, newItem]);
        setSelectedItemId(newItem.id);
        setStatusNote(
          isAr
            ? `تم استيراد SVG متحرك (${format === 'svg-smil' ? 'SMIL' : 'CSS'}) كـ ${raster.frames.length} إطار شفاف.`
            : `Imported animated SVG (${format}) as ${raster.frames.length} transparent frames.`
        );
      } catch {
        setErrorMsg(isAr ? 'تعذر تحويل ملف SVG إلى إطارات متحركة.' : 'Failed to rasterize SVG animation.');
      } finally {
        setIsImportingAsset(false);
      }
    },
    [durationSec, isAr, palette, targetLayerId]
  );

  const handleImportLottieFile = useCallback(
    async (file: File) => {
      setIsImportingAsset(true);
      setErrorMsg(null);
      try {
        const text = await file.text();
        const res = await rasterizeLottieJsonToFrames(text, { frameCount: 18, size: 180 });
        const newItem: AiPlannedEffectItem = {
          id: `imp-lottie-${Date.now()}`,
          enabled: true,
          kind: 'sequence',
          label: res.name || file.name.replace(/\.json$/i, ''),
          category: 'magic',
          query: 'lottie',
          placement: 'center',
          layerOrder: 'front',
          targetLayerId: targetLayerId || null,
          sourceFormat: 'lottie',
          sizeRatio: 0.85,
          offsetXRatio: 0,
          offsetYRatio: 0,
          opacity: 0.95,
          speed: 1,
          rotation: 0,
          reverse: false,
          flipX: false,
          primaryColor: palette.primary,
          secondaryColor: palette.secondary,
          accentColor: palette.accent,
          customFrames: res.frames,
          frameCount: res.frames.length,
          aspectRatio: res.width / Math.max(1, res.height),
        };
        setItems((prev) => [...prev, newItem]);
        setSelectedItemId(newItem.id);
        setStatusNote(
          isAr
            ? `تم استيراد أنيميشن Lottie (${res.frames.length} إطار شفاف).`
            : `Imported Lottie animation (${res.frames.length} transparent frames).`
        );
      } catch {
        setErrorMsg(isAr ? 'ملف Lottie JSON غير صالح أو تعذر قراءته.' : 'Invalid Lottie JSON file.');
      } finally {
        setIsImportingAsset(false);
      }
    },
    [isAr, palette, targetLayerId]
  );

  const handleImportAnimatedRaster = useCallback(
    async (file: File) => {
      setIsImportingAsset(true);
      setErrorMsg(null);
      try {
        const res = await decodeAnimatedRasterToFrames(file, 24);
        const newItem: AiPlannedEffectItem = {
          id: `imp-raster-${Date.now()}`,
          enabled: true,
          kind: 'sequence',
          label: file.name.replace(/\.[^.]+$/, ''),
          category: 'sparkle',
          query: file.name,
          placement: 'center',
          layerOrder: 'front',
          targetLayerId: targetLayerId || null,
          sourceFormat: 'gif-webp',
          sizeRatio: 0.82,
          offsetXRatio: 0,
          offsetYRatio: 0,
          opacity: 0.95,
          speed: 1,
          rotation: 0,
          reverse: false,
          flipX: false,
          primaryColor: palette.primary,
          secondaryColor: palette.secondary,
          accentColor: palette.accent,
          customFrames: res.frames,
          frameCount: res.frames.length,
          aspectRatio: res.width / Math.max(1, res.height),
        };
        setItems((prev) => [...prev, newItem]);
        setSelectedItemId(newItem.id);
        setStatusNote(
          isAr
            ? `تم استيراد «${file.name}» (${res.frames.length} إطار).`
            : `Imported "${file.name}" (${res.frames.length} frame(s)).`
        );
      } catch {
        setErrorMsg(isAr ? 'تعذر قراءة ملف GIF / WebP.' : 'Failed to decode GIF / WebP file.');
      } finally {
        setIsImportingAsset(false);
      }
    },
    [isAr, palette, targetLayerId]
  );

  const handleImportPngSequence = useCallback(
    async (files: FileList) => {
      const sorted = Array.from(files)
        .filter((f) => /image\//i.test(f.type) || /\.(png|webp)$/i.test(f.name))
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(0, 36);
      if (sorted.length === 0) return;

      setIsImportingAsset(true);
      setErrorMsg(null);
      try {
        const frames = await Promise.all(
          sorted.map(
            (f) =>
              new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => resolve('');
                reader.readAsDataURL(f);
              })
          )
        );
        const valid = frames.filter(Boolean);
        if (valid.length === 0) throw new Error('EMPTY');
        const newItem: AiPlannedEffectItem = {
          id: `imp-seq-${Date.now()}`,
          enabled: true,
          kind: 'sequence',
          label: `${sorted[0].name.replace(/\.[^.]+$/, '')} (${valid.length})`,
          category: 'sparkle',
          query: 'png sequence',
          placement: 'center',
          layerOrder: 'front',
          targetLayerId: targetLayerId || null,
          sourceFormat: 'png-sequence',
          sizeRatio: 0.85,
          offsetXRatio: 0,
          offsetYRatio: 0,
          opacity: 0.95,
          speed: 1,
          rotation: 0,
          reverse: false,
          flipX: false,
          primaryColor: palette.primary,
          secondaryColor: palette.secondary,
          accentColor: palette.accent,
          customFrames: valid,
          frameCount: valid.length,
        };
        setItems((prev) => [...prev, newItem]);
        setSelectedItemId(newItem.id);
        setStatusNote(
          isAr
            ? `تم استيراد تسلسل PNG (${valid.length} إطار شفاف).`
            : `Imported PNG sequence (${valid.length} frames).`
        );
      } catch {
        setErrorMsg(isAr ? 'تعذر استيراد تسلسل PNG.' : 'Failed to import PNG sequence.');
      } finally {
        setIsImportingAsset(false);
      }
    },
    [isAr, palette, targetLayerId]
  );

  // Item CRUD helpers
  const updateItem = (id: string, patch: Partial<AiPlannedEffectItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
    frameCacheRef.current.delete(id);
    if (selectedItemId === id) setSelectedItemId(null);
  };

  const duplicateItem = (id: string) => {
    const src = items.find((it) => it.id === id);
    if (!src) return;
    const copy: AiPlannedEffectItem = {
      ...src,
      id: `${src.id}-copy-${Date.now()}`,
      label: `${src.label} ${isAr ? '(نسخة)' : '(Copy)'}`,
      offsetXRatio: Math.max(-0.5, Math.min(0.5, src.offsetXRatio + 0.05)),
    };
    setItems((prev) => [...prev, copy]);
    setSelectedItemId(copy.id);
  };

  const moveItemOrder = (id: string, dirMove: 'up' | 'down') => {
    setItems((prev) => {
      const idx = prev.findIndex((it) => it.id === id);
      if (idx === -1) return prev;
      const nextIdx = dirMove === 'up' ? idx - 1 : idx + 1;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(nextIdx, 0, moved);
      return next;
    });
  };

  const handleApplyToProject = async () => {
    const enabledCount = items.filter((it) => it.enabled).length;
    if (enabledCount === 0) return;
    setIsApplying(true);
    setErrorMsg(null);
    try {
      const built = await buildEditorLayersFromPlannedEffects({
        items,
        existingLayers: layers,
        canvasWidth,
        canvasHeight,
        durationSec,
        locale,
      });
      onApplyEffects({
        ...built,
        summary:
          planSummary ||
          (isAr
            ? `تم إضافة ${built.frontLayers.length + built.backLayers.length} طبقة تأثير متحرك إلى المشروع.`
            : `Added ${built.frontLayers.length + built.backLayers.length} animated effect layer(s).`),
      });
    } catch (err) {
      setErrorMsg(
        isAr
          ? `حدث خطأ أثناء تطبيق التأثيرات: ${err instanceof Error ? err.message : String(err)}`
          : `Failed to apply effects: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setIsApplying(false);
    }
  };

  const selectedItem = useMemo(
    () => items.find((it) => it.id === selectedItemId) ?? items[0] ?? null,
    [items, selectedItemId]
  );

  const swapCandidates = useMemo(() => {
    if (!selectedItem) return [];
    return searchLibraryPresetsForQuery(selectedItem.query || selectedItem.category, selectedItem.category, selectedItem.primaryColor, 10);
  }, [selectedItem]);

  const examplePrompts = isAr
    ? [
        'أضف جناحين ذهبيين متحركين على جانبي الإطار ولهب ناري أسفل التصميم ونجوم لامعة حوله',
        'اجلب تأثيرات نارية مناسبة لهذا التصميم أسفل الإطار',
        'أضف نجومًا لامعة وجزيئات ضوئية حول الإطار',
        'أضف تأثير برق متحرك حول العنصر الرئيسي',
        'اجلب تأثيرات دخان متحرك تتناسب مع ألوان التصميم',
      ]
    : [
        'Add golden animated wings on both sides, fire below the frame, and twinkling stars around',
        'Bring fire effects suitable for this design at the bottom',
        'Add twinkling stars and light particles around the frame',
        'Add animated lightning aura around the main element',
        'Add animated smoke harmonized with the design colors',
      ];

  const enabledTotal = items.filter((it) => it.enabled).length;

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'مساعد التأثيرات الذكية (AI Effects)' : 'AI Effects Assistant'}
    >
      <div className="w-full max-w-[1160px] h-[90vh] max-h-[820px] rounded-xl bg-[#0d0d12] border border-[#242434] shadow-2xl shadow-black/80 flex flex-col overflow-hidden text-slate-100">
        {/* Header */}
        <div className="shrink-0 h-13 px-4 bg-[#12121a] border-b border-[#1f1f2d] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#7c5cff] to-[#a855f7] flex items-center justify-center shadow-md shadow-purple-950/60 shrink-0">
              <Wand2 className="w-4 h-4 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[14px] font-bold text-white truncate">
                {isAr ? 'إضافة التأثيرات الذكية (AI Effects)' : 'AI Effects Assistant'}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {isAr
                  ? 'يبحث في 967 تأثيرًا متحركًا أو يولّد SVG متحرك جديد ويضيفها كطبقات مستقلة بدون تغيير التصميم الأصلي'
                  : 'Searches 967 animated presets or generates new SMIL SVGs and adds them as independent editable layers'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#171722] border border-[#252536]">
              <Palette className="w-3 h-3 text-slate-400" />
              <span className="text-[10.5px] text-slate-400">{isAr ? 'ألوان التصميم:' : 'Palette:'}</span>
              {[palette.primary, palette.secondary, palette.accent].map((hex, i) => (
                <span
                  key={`${hex}-${i}`}
                  className="w-3 h-3 rounded-full border border-white/30"
                  style={{ backgroundColor: hex }}
                  title={hex}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-[#1a1a26] hover:bg-[#272738] border border-[#2a2a3b] flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
              aria-label={isAr ? 'إغلاق' : 'Close'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Column 1: Prompt + Library + Multi-Format Importers */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-e border-[#1f1f2d] bg-[#101017] p-3.5 overflow-y-auto flex flex-col gap-3">
            {/* Target Element */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#a855f7]" />
                {isAr ? 'العنصر المستهدف' : 'Target Element'}
              </label>
              <select
                value={targetLayerId}
                onChange={(e) => setTargetLayerId(e.target.value)}
                className="w-full h-8 px-2.5 rounded-md bg-[#161620] border border-[#262638] text-[12px] text-slate-100 focus:outline-none focus:border-[#7c5cff]"
              >
                <option value="">{isAr ? 'التصميم / الإطار بالكامل' : 'Entire Canvas / Frame'}</option>
                {layers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.width}×{l.height})
                  </option>
                ))}
              </select>
            </div>

            {/* Prompt Box */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-semibold text-slate-300">
                  {isAr ? 'اكتب طلبك (عربي أو إنجليزي — يدعم عدة أوامر معاً)' : 'Describe effects (Arabic or English, multi-command)'}
                </label>
                <button
                  type="button"
                  onClick={() => setShowSvgInput((v) => !v)}
                  className="text-[10.5px] text-purple-300 hover:text-purple-200 flex items-center gap-1 cursor-pointer"
                >
                  <FileCode2 className="w-3 h-3" />
                  {isAr ? 'مسار / كود SVG' : 'SVG Code / Path'}
                </button>
              </div>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={4}
                placeholder={
                  isAr
                    ? 'مثال: أضف جناحين ذهبيين متحركين على جانبي الإطار ولهبًا ناريًا أسفل التصميم ونجومًا لامعة حوله متناسقة مع ألوان التصميم...'
                    : 'e.g. Add golden animated wings on both sides, fire below the frame, and twinkling stars around...'
                }
                className="w-full rounded-lg bg-[#161620] border border-[#28283b] focus:border-[#7c5cff] focus:outline-none p-2.5 text-[12px] leading-relaxed text-white placeholder:text-slate-500 resize-none"
              />
              {showSvgInput && (
                <textarea
                  value={customSvgHint}
                  onChange={(e) => setCustomSvgHint(e.target.value)}
                  rows={3}
                  dir="ltr"
                  placeholder="<svg viewBox='0 0 200 200'>...</svg> or /path/to/icon.svg"
                  className="mt-2 w-full rounded-lg bg-[#13131b] border border-purple-500/35 focus:border-[#7c5cff] focus:outline-none p-2 text-[11px] font-mono text-purple-100 placeholder:text-slate-500 resize-none"
                />
              )}
              {showSvgInput && customSvgHint.trim().startsWith('<svg') && (
                <button
                  type="button"
                  onClick={() => void handleImportSvgMarkupOrFile(customSvgHint, isAr ? 'SVG متحرك مخصص' : 'Custom Animated SVG')}
                  disabled={isImportingAsset}
                  className="mt-1.5 w-full h-7 rounded-md bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/45 text-[11px] font-semibold text-purple-100 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {isAr ? 'إضافة هذا الـ SVG كطبقة متحركة' : 'Add this SVG as animated layer'}
                </button>
              )}
            </div>

            {/* Action Buttons: Gemini AI + Instant Local Search */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleRunAiAssistant()}
                disabled={isAnalyzing}
                className="h-9 px-3 rounded-lg bg-gradient-to-r from-[#7c5cff] to-[#a855f7] hover:brightness-110 disabled:opacity-60 text-[12px] font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-purple-950/50"
              >
                {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{isAnalyzing ? (isAr ? 'جارٍ التحليل...' : 'Analyzing...') : isAr ? 'تحليل وتوليد ذكي (AI)' : 'AI Generate'}</span>
              </button>

              <button
                type="button"
                onClick={handleInstantLibrarySearch}
                disabled={isAnalyzing}
                className="h-9 px-3 rounded-lg bg-[#191926] hover:bg-[#242437] border border-[#2f2f46] text-[12px] font-semibold text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-sky-400" />
                <span>{isAr ? 'بحث فوري من المكتبة' : 'Library Search'}</span>
              </button>
            </div>

            {/* Quick Example Chips */}
            <div>
              <div className="text-[10.5px] font-semibold text-slate-400 mb-1.5">
                {isAr ? 'أمثلة سريعة:' : 'Quick Examples:'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {examplePrompts.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setPrompt(ex)}
                    className="text-start px-2 py-1 rounded-md bg-[#171723] hover:bg-[#222233] border border-[#262638] text-[10.5px] text-slate-300 hover:text-white transition cursor-pointer"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>

            {/* Multi-format Animated Asset Importers */}
            <div className="pt-2 border-t border-[#1f1f2d]">
              <div className="text-[11px] font-semibold text-slate-300 mb-2 flex items-center justify-between">
                <span>{isAr ? 'استيراد مؤثر متحرك مباشر' : 'Import Animated Asset'}</span>
                {isImportingAsset && <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-400" />}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <input
                  ref={svgFileInputRef}
                  type="file"
                  accept=".svg,image/svg+xml"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void f.text().then((txt) => handleImportSvgMarkupOrFile(txt, f.name.replace(/\.svg$/i, '')));
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => svgFileInputRef.current?.click()}
                  className="h-8 px-2 rounded-md bg-[#161621] hover:bg-[#202030] border border-[#28283b] text-[10.5px] font-medium text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>SVG (SMIL / CSS)</span>
                </button>

                <input
                  ref={lottieFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImportLottieFile(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => lottieFileInputRef.current?.click()}
                  className="h-8 px-2 rounded-md bg-[#161621] hover:bg-[#202030] border border-[#28283b] text-[10.5px] font-medium text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Lottie (.json)</span>
                </button>

                <input
                  ref={animRasterInputRef}
                  type="file"
                  accept=".gif,.webp,image/gif,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImportAnimatedRaster(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => animRasterInputRef.current?.click()}
                  className="h-8 px-2 rounded-md bg-[#161621] hover:bg-[#202030] border border-[#28283b] text-[10.5px] font-medium text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-sky-400" />
                  <span>GIF / WebP</span>
                </button>

                <input
                  ref={pngSeqInputRef}
                  type="file"
                  accept=".png,.webp,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) void handleImportPngSequence(e.target.files);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => pngSeqInputRef.current?.click()}
                  className="h-8 px-2 rounded-md bg-[#161621] hover:bg-[#202030] border border-[#28283b] text-[10.5px] font-medium text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-pink-400" />
                  <span>PNG Sequence</span>
                </button>

                {onImportSvgaFile && (
                  <>
                    <input
                      ref={svgaInputRef}
                      type="file"
                      accept=".svga,.json,.svg,.gif,.webp,.png"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          onImportSvgaFile(f);
                        }
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => svgaInputRef.current?.click()}
                      className="col-span-2 h-9 px-2 rounded-md bg-gradient-to-r from-sky-600/35 to-purple-600/35 hover:from-sky-500/50 hover:to-purple-500/50 border border-sky-400/50 text-[11px] font-bold text-sky-100 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-sky-300" />
                      <span>
                        {isAr
                          ? 'فتح ملف بجانب المشروع لاختيار طبقاته وإضافتها كطبقة واحدة'
                          : 'Open Source File Side-by-Side to Pick Layers'}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-500/45 text-[11.5px] text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}
            {statusNote && !errorMsg && (
              <div className="p-2 rounded-lg bg-emerald-950/40 border border-emerald-500/40 text-[11px] text-emerald-200 flex items-center gap-2">
                <Check className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                <span>{statusNote}</span>
              </div>
            )}
          </div>

          {/* Column 2: Live Animated Preview */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-e border-[#1f1f2d] bg-[#0a0a0f] p-3.5 flex flex-col items-center justify-center gap-3 overflow-y-auto">
            <div className="w-full flex items-center justify-between text-[11px] text-slate-400">
              <span className="font-semibold text-slate-200">
                {isAr ? 'المعاينة الحية قبل التطبيق' : 'Live Preview Before Apply'}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#181824] border border-[#28283b] text-[10.5px] font-mono text-slate-300">
                {canvasWidth}×{canvasHeight} • {durationSec}s
              </span>
            </div>

            <div className="relative rounded-xl overflow-hidden border border-[#2b2b40] shadow-xl shadow-black/70 bg-[#0f0f17] flex items-center justify-center">
              <canvas
                ref={previewCanvasRef}
                width={320}
                height={Math.max(180, Math.min(380, Math.round((320 * canvasHeight) / Math.max(1, canvasWidth))))}
                className="block max-w-full h-auto"
              />
              {items.length === 0 && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 p-4 text-center pointer-events-none">
                  <Sparkles className="w-7 h-7 text-purple-400 mb-2 opacity-80" />
                  <p className="text-[12px] font-medium text-slate-200">
                    {isAr ? 'اكتب طلبك أو استورد مؤثراً لتشاهد الحركة الحية هنا' : 'Enter a prompt or import an asset to preview animation live'}
                  </p>
                </div>
              )}
            </div>

            {planSummary && (
              <div className="w-full p-2.5 rounded-lg bg-[#14141f] border border-[#242438] text-[11.5px] text-slate-200 leading-relaxed">
                <div className="flex items-center gap-1.5 mb-1">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase ${
                      planSource === 'gemini'
                        ? 'bg-purple-600/35 text-purple-200 border border-purple-500/40'
                        : 'bg-sky-600/25 text-sky-200 border border-sky-500/40'
                    }`}
                  >
                    {planSource === 'gemini' ? 'AI' : isAr ? 'المكتبة' : 'Library'}
                  </span>
                  <span className="text-[10.5px] text-slate-400">
                    {isAr ? `${enabledTotal} تأثير مُفعّل` : `${enabledTotal} active effect(s)`}
                  </span>
                </div>
                {planSummary}
              </div>
            )}
          </div>

          {/* Column 3: Effect Stack & Interactive Controls */}
          <div className="lg:col-span-4 bg-[#101017] p-3.5 overflow-y-auto flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-slate-200">
                {isAr ? `التأثيرات المقترحة (${items.length})` : `Planned Effects (${items.length})`}
              </span>
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setItems([]);
                    setSelectedItemId(null);
                    setPlanSummary('');
                  }}
                  className="text-[10.5px] text-rose-300 hover:text-rose-200 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  {isAr ? 'مسح الكل' : 'Clear'}
                </button>
              )}
            </div>

            {items.length === 0 ? (
              <div className="flex-1 min-h-[160px] rounded-lg border border-dashed border-[#2a2a3d] flex items-center justify-center p-4 text-center text-[11.5px] text-slate-500">
                {isAr
                  ? 'ستظهر هنا كل طبقة تأثير مع أدوات التحكم الكاملة (الحجم، الموضع، السرعة، الشفافية، الترتيب، العكس، التبديل).'
                  : 'Each effect layer will appear here with full controls (size, position, speed, opacity, order, reverse, swap).'}
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-1.5">
                  {items.map((item, idx) => {
                    const isSel = selectedItem?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedItemId(item.id)}
                        className={`rounded-lg p-2 border transition cursor-pointer ${
                          isSel
                            ? 'bg-[#1a1730] border-[#7c5cff]'
                            : 'bg-[#151520] border-[#242436] hover:border-[#34344d]'
                        } ${!item.enabled ? 'opacity-55' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.primaryColor }}
                            />
                            <div className="min-w-0">
                              <div className="text-[11.5px] font-semibold text-white truncate">
                                {item.label}
                              </div>
                              <div className="text-[9.5px] text-slate-400 truncate">
                                {item.sourceFormat} • {item.layerOrder === 'back' ? (isAr ? 'خلف' : 'Back') : isAr ? 'أمام' : 'Front'} • {item.placement}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => moveItemOrder(item.id, 'up')}
                              disabled={idx === 0}
                              title={isAr ? 'رفع لأعلى' : 'Move up'}
                              className="p-1 rounded bg-[#202030] hover:bg-[#2a2a40] disabled:opacity-35 text-slate-300 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveItemOrder(item.id, 'down')}
                              disabled={idx === items.length - 1}
                              title={isAr ? 'خفض لأسفل' : 'Move down'}
                              className="p-1 rounded bg-[#202030] hover:bg-[#2a2a40] disabled:opacity-35 text-slate-300 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateItem(item.id, { enabled: !item.enabled })}
                              title={item.enabled ? (isAr ? 'إخفاء' : 'Hide') : isAr ? 'إظهار' : 'Show'}
                              className="p-1 rounded bg-[#202030] hover:bg-[#2a2a40] text-slate-200 cursor-pointer"
                            >
                              {item.enabled ? <Eye className="w-3 h-3 text-emerald-400" /> : <EyeOff className="w-3 h-3 text-slate-500" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateItem(item.id)}
                              title={isAr ? 'تكرار' : 'Duplicate'}
                              className="p-1 rounded bg-[#202030] hover:bg-[#2a2a40] text-slate-300 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              title={isAr ? 'حذف' : 'Delete'}
                              className="p-1 rounded bg-[#2b1a22] hover:bg-rose-900/60 text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Selected Item Detailed Controls */}
                {selectedItem && (
                  <div className="mt-1 p-3 rounded-lg bg-[#14141f] border border-[#26263a] flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-purple-200 truncate">
                        {isAr ? `تحكم: ${selectedItem.label}` : `Adjust: ${selectedItem.label}`}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(selectedItem.id, {
                              layerOrder: selectedItem.layerOrder === 'back' ? 'front' : 'back',
                            })
                          }
                          className="h-6 px-2 rounded bg-[#202030] hover:bg-[#2a2a40] border border-[#303048] text-[10px] font-semibold text-slate-200 cursor-pointer"
                        >
                          {selectedItem.layerOrder === 'back'
                            ? isAr ? 'خلف التصميم' : 'Behind'
                            : isAr ? 'أمام التصميم' : 'In Front'}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateItem(selectedItem.id, { flipX: !selectedItem.flipX })}
                          title={isAr ? 'عكس أفقي' : 'Flip Horizontal'}
                          className={`h-6 px-1.5 rounded border cursor-pointer ${
                            selectedItem.flipX
                              ? 'bg-purple-600/35 border-purple-500 text-purple-100'
                              : 'bg-[#202030] border-[#303048] text-slate-300'
                          }`}
                        >
                          <FlipHorizontal2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateItem(selectedItem.id, { reverse: !selectedItem.reverse })}
                          title={isAr ? 'عكس اتجاه الحركة' : 'Reverse Motion'}
                          className={`h-6 px-1.5 rounded border cursor-pointer ${
                            selectedItem.reverse
                              ? 'bg-amber-600/35 border-amber-500 text-amber-100'
                              : 'bg-[#202030] border-[#303048] text-slate-300'
                          }`}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Sliders */}
                    <div className="grid grid-cols-1 gap-2 text-[11px]">
                      <label className="flex flex-col gap-1">
                        <div className="flex justify-between text-slate-300">
                          <span>{isAr ? 'الحجم (Scale)' : 'Scale'}</span>
                          <span className="font-mono text-purple-300">{Math.round(selectedItem.sizeRatio * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.25}
                          max={1.35}
                          step={0.05}
                          value={selectedItem.sizeRatio}
                          onChange={(e) => updateItem(selectedItem.id, { sizeRatio: Number(e.target.value) })}
                          className="accent-[#7c5cff] h-1.5 cursor-pointer"
                        />
                      </label>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1">
                          <div className="flex justify-between text-slate-300">
                            <span>{isAr ? 'إزاحة X' : 'Offset X'}</span>
                            <span className="font-mono text-slate-400">{Math.round(selectedItem.offsetXRatio * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={-0.5}
                            max={0.5}
                            step={0.02}
                            value={selectedItem.offsetXRatio}
                            onChange={(e) => updateItem(selectedItem.id, { offsetXRatio: Number(e.target.value) })}
                            className="accent-[#7c5cff] h-1.5 cursor-pointer"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <div className="flex justify-between text-slate-300">
                            <span>{isAr ? 'إزاحة Y' : 'Offset Y'}</span>
                            <span className="font-mono text-slate-400">{Math.round(selectedItem.offsetYRatio * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={-0.5}
                            max={0.5}
                            step={0.02}
                            value={selectedItem.offsetYRatio}
                            onChange={(e) => updateItem(selectedItem.id, { offsetYRatio: Number(e.target.value) })}
                            className="accent-[#7c5cff] h-1.5 cursor-pointer"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1">
                          <div className="flex justify-between text-slate-300">
                            <span>{isAr ? 'السرعة' : 'Speed'}</span>
                            <span className="font-mono text-sky-300">{selectedItem.speed.toFixed(1)}x</span>
                          </div>
                          <input
                            type="range"
                            min={0.4}
                            max={2.6}
                            step={0.1}
                            value={selectedItem.speed}
                            onChange={(e) => updateItem(selectedItem.id, { speed: Number(e.target.value) })}
                            className="accent-sky-400 h-1.5 cursor-pointer"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <div className="flex justify-between text-slate-300">
                            <span>{isAr ? 'الشفافية' : 'Opacity'}</span>
                            <span className="font-mono text-emerald-300">{Math.round(selectedItem.opacity * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0.15}
                            max={1}
                            step={0.05}
                            value={selectedItem.opacity}
                            onChange={(e) => updateItem(selectedItem.id, { opacity: Number(e.target.value) })}
                            className="accent-emerald-400 h-1.5 cursor-pointer"
                          />
                        </label>
                      </div>

                      {/* Preset Swapper from 967-effect library */}
                      {(selectedItem.kind === 'sequence' || selectedItem.kind === 'wings_pair') &&
                        swapCandidates.length > 0 && (
                          <div className="pt-1.5 border-t border-[#242438]">
                            <label className="block text-[10.5px] text-slate-400 mb-1 flex items-center gap-1">
                              <RefreshCw className="w-3 h-3 text-purple-400" />
                              {isAr ? 'استبدال بمؤثر آخر من المكتبة (967)' : 'Swap preset from library (967)'}
                            </label>
                            <select
                              value={selectedItem.presetId ?? ''}
                              onChange={(e) => {
                                const preset = VFX_CATALOG.find((p) => p.id === e.target.value);
                                if (!preset) return;
                                updateItem(selectedItem.id, {
                                  presetId: preset.id,
                                  presetName: getVfxDisplayName(preset, locale),
                                  label:
                                    selectedItem.kind === 'wings_pair'
                                      ? selectedItem.label
                                      : getVfxDisplayName(preset, locale),
                                  sourceFormat: 'vfx-library',
                                  customSvg: undefined,
                                  customFrames: undefined,
                                  primaryColor: preset.primaryColor,
                                  secondaryColor: preset.secondaryColor,
                                  accentColor: preset.accentColor,
                                });
                              }}
                              className="w-full h-7 px-2 rounded bg-[#1a1a28] border border-[#2d2d44] text-[11px] text-slate-100 focus:outline-none focus:border-[#7c5cff]"
                            >
                              {!selectedItem.presetId && (
                                <option value="">{isAr ? 'اختر بديلاً من المكتبة...' : 'Choose library preset...'}</option>
                              )}
                              {swapCandidates.map((cand) => (
                                <option key={cand.id} value={cand.id}>
                                  {getVfxDisplayName(cand, locale)}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 h-14 px-4 bg-[#12121a] border-t border-[#1f1f2d] flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {onUndo && (
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                className="h-8 px-2.5 rounded-md bg-[#191926] hover:bg-[#232334] disabled:opacity-40 border border-[#2b2b3e] text-[11.5px] text-slate-200 flex items-center gap-1 cursor-pointer"
                title="Ctrl+Z"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'تراجع' : 'Undo'}</span>
              </button>
            )}
            {onRedo && (
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                className="h-8 px-2.5 rounded-md bg-[#191926] hover:bg-[#232334] disabled:opacity-40 border border-[#2b2b3e] text-[11.5px] text-slate-200 flex items-center gap-1 cursor-pointer"
                title="Ctrl+Y"
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'إعادة' : 'Redo'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-lg bg-[#1a1a26] hover:bg-[#252536] border border-[#2b2b3e] text-[12px] font-medium text-slate-200 cursor-pointer"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="button"
              data-testid="ai-effects-apply-btn"
              onClick={() => void handleApplyToProject()}
              disabled={enabledTotal === 0 || isApplying}
              className="h-9 px-4 rounded-lg bg-gradient-to-r from-[#7c5cff] to-[#a855f7] hover:brightness-110 disabled:opacity-45 text-[12.5px] font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-md shadow-purple-950/60"
            >
              {isApplying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>
                {isApplying
                  ? isAr ? 'جارٍ الإضافة...' : 'Adding...'
                  : isAr ? `إضافة التأثيرات إلى المشروع (${enabledTotal})` : `Apply Effects to Project (${enabledTotal})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
