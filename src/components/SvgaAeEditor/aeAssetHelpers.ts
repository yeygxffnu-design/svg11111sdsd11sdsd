import { pako } from '../../utils/codecs';
import type { AeMaskConfig, AeMaskShapePreset, ShapeObject } from './types';

export async function decompressDeflate(raw: Uint8Array): Promise<Uint8Array> {
  if (pako?.inflate) {
    try {
      return pako.inflate(raw);
    } catch (_) {
      try {
        if (pako.inflateRaw) return pako.inflateRaw(raw);
      } catch (_) {}
    }
  }
  const ds = new DecompressionStream('deflate');
  return new Uint8Array(
    await new Response(new Blob([raw as any]).stream().pipeThrough(ds)).arrayBuffer()
  );
}

export async function compressDeflate(raw: Uint8Array): Promise<Uint8Array> {
  if (pako?.deflate) {
    try {
      return pako.deflate(raw, { level: 9 });
    } catch (_) {}
  }
  const cs = new CompressionStream('deflate');
  return new Uint8Array(
    await new Response(new Blob([raw as any]).stream().pipeThrough(cs)).arrayBuffer()
  );
}

export async function renderShapeObjectToPngBytes(sh: ShapeObject): Promise<Uint8Array> {
  const W = Math.max(4, Math.round(sh.w || 120));
  const H = Math.max(4, Math.round(sh.h || 120));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return new Uint8Array();

  const sw = Math.max(0, sh.strokeWidth ?? 2);
  const pad = Math.ceil(sw / 2) + 2;
  ctx.fillStyle = sh.color + (sh.type === 'text' ? '' : '66');
  ctx.strokeStyle = sh.strokeColor || sh.color;
  ctx.lineWidth = sw;

  if (sh.type === 'rectangle') {
    ctx.fillRect(pad, pad, Math.max(2, W - pad * 2), Math.max(2, H - pad * 2));
    if (sw > 0) ctx.strokeRect(pad, pad, Math.max(2, W - pad * 2), Math.max(2, H - pad * 2));
  } else if (sh.type === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(
      W / 2,
      H / 2,
      Math.max(2, W / 2 - pad),
      Math.max(2, H / 2 - pad),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    if (sw > 0) ctx.stroke();
  } else if (sh.type === 'polygon') {
    ctx.beginPath();
    const cx = W / 2;
    const cy = H / 2;
    const r = Math.max(4, Math.min(W, H) / 2 - pad);
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3 - Math.PI / 2;
      const px = cx + r * Math.cos(ang);
      const py = cy + r * Math.sin(ang);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    if (sw > 0) ctx.stroke();
  } else if (sh.type === 'path' && sh.points && sh.points.length >= 2) {
    ctx.beginPath();
    sh.points.forEach((pt, idx) => {
      const lx = pt.x - sh.x;
      const ly = pt.y - sh.y;
      if (idx === 0) ctx.moveTo(lx, ly);
      else ctx.lineTo(lx, ly);
    });
    if (sh.points.length >= 3) ctx.closePath();
    ctx.fill();
    if (sw > 0) ctx.stroke();
  } else if (sh.type === 'text') {
    const fSize = sh.fontSize || 32;
    ctx.font = `bold ${fSize}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (sw > 0) {
      ctx.lineWidth = sw;
      ctx.strokeText(sh.text || sh.name, W / 2, H / 2);
    }
    ctx.fillStyle = sh.color;
    ctx.fillText(sh.text || sh.name, W / 2, H / 2);
  }

  const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
  if (!blob) return new Uint8Array();
  return new Uint8Array(await blob.arrayBuffer());
}

export function loadHtmlImageFromUrl(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = url;
  });
}

export function traceAeMaskShapePath(
  ctx: CanvasRenderingContext2D,
  preset: AeMaskShapePreset,
  W: number,
  H: number
) {
  ctx.beginPath();
  if (preset === 'circle') {
    ctx.ellipse(W / 2, H / 2, Math.max(2, W / 2 - 1), Math.max(2, H / 2 - 1), 0, 0, Math.PI * 2);
  } else if (preset === 'roundedRect') {
    const r = Math.min(W, H) * 0.22;
    ctx.roundRect(1, 1, Math.max(2, W - 2), Math.max(2, H - 2), r);
  } else if (preset === 'shield') {
    ctx.moveTo(W * 0.5, 2);
    ctx.bezierCurveTo(W * 0.85, 2, W - 2, H * 0.16, W - 2, H * 0.42);
    ctx.bezierCurveTo(W - 2, H * 0.72, W * 0.68, H * 0.9, W * 0.5, H - 2);
    ctx.bezierCurveTo(W * 0.32, H * 0.9, 2, H * 0.72, 2, H * 0.42);
    ctx.bezierCurveTo(2, H * 0.16, W * 0.15, 2, W * 0.5, 2);
  } else {
    ctx.rect(1, 1, Math.max(2, W - 2), Math.max(2, H - 2));
  }
  ctx.closePath();
}

export async function renderAeMaskCanvasAssets(opts: {
  width: number;
  height: number;
  config: AeMaskConfig;
}): Promise<{ bitmap: ImageBitmap; pngBytes: Uint8Array; dataUrl: string } | null> {
  const W = Math.max(16, Math.round(opts.width));
  const H = Math.max(16, Math.round(opts.height));
  const cfg = opts.config;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const hasCustomSil = cfg.shapePreset === 'customImage' && Boolean(cfg.maskSilhouetteDataUrl);

  const drawContent = async (targetCtx: CanvasRenderingContext2D) => {
    const isTransparentFill = !cfg.fillColor || cfg.fillColor === 'transparent' || cfg.fillColor === 'none';
    if (!isTransparentFill) {
      targetCtx.fillStyle = cfg.fillColor;
      targetCtx.fillRect(0, 0, W, H);
    } else if (!cfg.photoDataUrl && !cfg.textContent?.trim()) {
      targetCtx.fillStyle = 'rgba(168, 85, 247, 0.14)';
      targetCtx.fillRect(0, 0, W, H);
    }

    if (cfg.photoDataUrl) {
      const im = await loadHtmlImageFromUrl(cfg.photoDataUrl);
      if (im && im.naturalWidth > 0 && im.naturalHeight > 0) {
        const mode = cfg.fitMode || 'cover';
        if (mode === 'fitXY') {
          targetCtx.drawImage(im, 0, 0, W, H);
        } else {
          const sx = W / im.naturalWidth;
          const sy = H / im.naturalHeight;
          const sc = mode === 'contain' ? Math.min(sx, sy) : Math.max(sx, sy);
          const dw = im.naturalWidth * sc;
          const dh = im.naturalHeight * sc;
          targetCtx.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh);
        }
      }
    }

    if (cfg.srcType === 'txt' && cfg.textContent?.trim()) {
      const txt = cfg.textContent.trim();
      let fontSize = Math.max(14, Math.round(H * 0.48));
      targetCtx.font = `bold ${fontSize}px Cairo, Inter, system-ui, sans-serif`;
      const measured = targetCtx.measureText(txt).width;
      if (measured > W * 0.86) {
        fontSize = Math.max(11, Math.floor(fontSize * ((W * 0.86) / measured)));
        targetCtx.font = `bold ${fontSize}px Cairo, Inter, system-ui, sans-serif`;
      }
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';
      targetCtx.lineWidth = Math.max(2, Math.round(fontSize * 0.12));
      targetCtx.strokeStyle = 'rgba(0,0,0,0.65)';
      targetCtx.strokeText(txt, W / 2, H / 2);
      targetCtx.fillStyle = cfg.textColor || '#fde047';
      targetCtx.fillText(txt, W / 2, H / 2);
    }
  };

  if (hasCustomSil && cfg.maskSilhouetteDataUrl) {
    await drawContent(ctx);
    const silImg = await loadHtmlImageFromUrl(cfg.maskSilhouetteDataUrl);
    if (silImg && silImg.naturalWidth > 0 && silImg.naturalHeight > 0) {
      const silCanvas = document.createElement('canvas');
      silCanvas.width = W;
      silCanvas.height = H;
      const silCtx = silCanvas.getContext('2d');
      if (silCtx) {
        silCtx.drawImage(silImg, 0, 0, W, H);
        const imgData = silCtx.getImageData(0, 0, W, H);
        const px = imgData.data;
        let hasAlphaHoles = false;
        for (let i = 3; i < px.length; i += 4) {
          if (px[i] < 240) {
            hasAlphaHoles = true;
            break;
          }
        }
        for (let i = 0; i < px.length; i += 4) {
          const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          const maskA = hasAlphaHoles ? px[i + 3] : lum > 40 ? 255 : 0;
          px[i] = 255;
          px[i + 1] = 255;
          px[i + 2] = 255;
          px[i + 3] = maskA;
        }
        silCtx.putImageData(imgData, 0, 0);
        ctx.save();
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(silCanvas, 0, 0);
        ctx.restore();
      }
    }
  } else {
    ctx.save();
    traceAeMaskShapePath(ctx, cfg.shapePreset, W, H);
    ctx.clip();
    await drawContent(ctx);
    ctx.restore();
  }

  const pngBlob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
  if (!pngBlob) return null;
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
  const bitmap = await createImageBitmap(pngBlob);
  return { bitmap, pngBytes, dataUrl: c.toDataURL('image/png') };
}
