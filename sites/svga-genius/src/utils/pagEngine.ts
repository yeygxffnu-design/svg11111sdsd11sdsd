import { PAGInit } from 'libpag';
import { encodeSVGA, parseSVGA } from './svgaEncoder';
import pako from 'pako';
import protobuf from 'protobufjs';
import UPNG from 'upng-js';
import { svgaSchema } from '../svga-proto';

let pagModule: any = null;
let pagInitPromise: Promise<any> | null = null;
let pagTaskTail: Promise<void> = Promise.resolve();

export function enqueuePagTask<T>(task: () => Promise<T>): Promise<T> {
  const run = pagTaskTail.then(task, task);
  pagTaskTail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function patchGeniusLibpagRuntime(PAG: any) {
  if (!PAG || PAG.__patchedBySvgaGenius) return PAG;
  PAG.__patchedBySvgaGenius = true;

  try {
    const patchRetain = (protoOrInst: any) => {
      if (!protoOrInst || typeof protoOrInst.retain !== 'function' || protoOrInst.__retainPatched) return;
      const origRetain = protoOrInst.retain;
      protoOrInst.__retainPatched = true;
      protoOrInst.retain = function (this: any) {
        const w = typeof window !== 'undefined' ? (window as any) : null;
        const origOffscreen = w ? w.OffscreenCanvas : undefined;
        const origGetCtx =
          typeof HTMLCanvasElement !== 'undefined' ? HTMLCanvasElement.prototype.getContext : null;
        try {
          if (w) w.OffscreenCanvas = undefined;
          if (origGetCtx) {
            HTMLCanvasElement.prototype.getContext = function (this: any, type: any, attrs?: any) {
              if (type === 'webgl' || type === 'webgl2') {
                attrs = Object.assign({}, attrs || {}, { preserveDrawingBuffer: true });
              }
              return origGetCtx.call(this, type, attrs);
            } as any;
          }
          return origRetain.call(this);
        } finally {
          if (origGetCtx) HTMLCanvasElement.prototype.getContext = origGetCtx;
          if (w && origOffscreen !== undefined) w.OffscreenCanvas = origOffscreen;
        }
      };
    };
    if (PAG.GlobalCanvas?.prototype) patchRetain(PAG.GlobalCanvas.prototype);
    if (PAG.globalCanvas) patchRetain(PAG.globalCanvas);

    if (PAG.tgfx && typeof PAG.tgfx.getSourceSize === 'function') {
      PAG.tgfx.getSourceSize = (el: any) => ({
        width: Number(el?.displayWidth || el?.codedWidth || el?.videoWidth || el?.width || 500) || 500,
        height: Number(el?.displayHeight || el?.codedHeight || el?.videoHeight || el?.height || 500) || 500,
      });
    }

    if (PAG.PAGFile && typeof PAG.PAGFile.loadFromBuffer === 'function') {
      const origLoad = PAG.PAGFile.load?.bind(PAG.PAGFile);
      PAG.PAGFile.load = async function (data: any) {
        try {
          const ab =
            data instanceof ArrayBuffer
              ? data
              : ArrayBuffer.isView(data)
                ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
                : await new Blob([data]).arrayBuffer();
          const localAb = new ArrayBuffer(ab.byteLength);
          new Uint8Array(localAb).set(new Uint8Array(ab));
          return PAG.PAGFile.loadFromBuffer(localAb);
        } catch {
          return origLoad ? origLoad(data) : null;
        }
      };
    }

    if (PAG.PAGView && typeof PAG.PAGView.init === 'function') {
      const origInit = PAG.PAGView.init.bind(PAG.PAGView);
      PAG.PAGView.init = async function (file: any, canvas: any, options: any) {
        const needDirectGl = !(options && options.useCanvas2D);
        const origGetCtx =
          needDirectGl && typeof HTMLCanvasElement !== 'undefined'
            ? HTMLCanvasElement.prototype.getContext
            : null;
        if (origGetCtx) {
          HTMLCanvasElement.prototype.getContext = function (this: any, type: any, attrs?: any) {
            if (type === 'webgl' || type === 'webgl2') {
              attrs = Object.assign({}, attrs || {}, {
                preserveDrawingBuffer: true,
                powerPreference: 'high-performance',
              });
            }
            return origGetCtx.call(this, type, attrs);
          } as any;
        }
        try {
          return await origInit(file, canvas, options);
        } finally {
          if (origGetCtx) HTMLCanvasElement.prototype.getContext = origGetCtx;
        }
      };
    }

    if (PAG.PAGView?.prototype && typeof PAG.PAGView.prototype.flush === 'function') {
      const origFlush = PAG.PAGView.prototype.flush;
      PAG.PAGView.prototype.flush = async function () {
        const res = await origFlush.call(this);
        if (
          !res &&
          this.pagViewOptions?.useCanvas2D &&
          PAG.globalCanvas?.canvas &&
          this.canvasElement &&
          this.canvasContext
        ) {
          try {
            const gcv = PAG.globalCanvas.canvas;
            this.canvasContext.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);
            this.canvasContext.drawImage(
              gcv,
              0,
              gcv.height - this.rawHeight,
              this.rawWidth,
              this.rawHeight,
              0,
              0,
              this.canvasElement.width,
              this.canvasElement.height
            );
          } catch {}
        }
        return res;
      };
    }

    // Ensure embedded VideoSequence MP4 readers prime in Chromium/headless/iframe environments
    const VR = PAG.VideoReader;
    if (VR?.prototype) {
      VR.prototype._syncFrameCanvas = function () {
        const v: HTMLVideoElement | null = this.videoEl;
        if (!v || v.readyState < 2 || !(v.videoWidth > 0 && v.videoHeight > 0)) return;
        const fw = Math.max(2, this.width || v.videoWidth);
        const fh = Math.max(2, this.height || v.videoHeight);
        if (!this._frameCanvas) this._frameCanvas = document.createElement('canvas');
        if (this._frameCanvas.width !== fw || this._frameCanvas.height !== fh) {
          this._frameCanvas.width = fw;
          this._frameCanvas.height = fh;
        }
        const ctx = this._frameCanvas.getContext('2d');
        if (ctx) {
          try {
            ctx.clearRect(0, 0, fw, fh);
            ctx.drawImage(v, 0, 0, fw, fh);
          } catch {}
        }
      };
      const origCreate = VR.create;
      if (typeof origCreate === 'function') {
        VR.create = async function (...args: any[]) {
          const vr = await origCreate.apply(this, args);
          const v: HTMLVideoElement | null = vr?.videoEl;
          if (v && typeof document !== 'undefined' && document.body && !v.isConnected) {
            v.muted = true;
            v.playsInline = true;
            v.style.cssText =
              'position:fixed;width:2px;height:2px;opacity:0.001;pointer-events:none;left:-9999px;top:-9999px;z-index:-1';
            document.body.appendChild(v);
            try {
              await v.play();
              await new Promise((r) => setTimeout(r, 24));
              if (!vr.isPlaying) v.pause();
            } catch {}
            vr._syncFrameCanvas?.();
          }
          return vr;
        };
      }
      const origDestroy = VR.prototype.onDestroy;
      if (typeof origDestroy === 'function') {
        VR.prototype.onDestroy = function () {
          try {
            if (this.videoEl?.parentNode) this.videoEl.remove();
          } catch {}
          return origDestroy.call(this);
        };
      }
    }

    const wrapSafe = (proto: any, methodNames: string[]) => {
      if (!proto) return;
      methodNames.forEach((m) => {
        if (typeof proto[m] === 'function') {
          const orig = proto[m];
          proto[m] = function (...args: any[]) {
            if (this.isDestroyed) return;
            try {
              return orig.apply(this, args);
            } catch (e: any) {
              if (
                e?.message?.includes('deleted object') ||
                e?.message?.includes('BindingError') ||
                e?.message?.includes('destroyed')
              ) {
                return;
              }
              throw e;
            }
          };
        }
      });
    };

    if (PAG.PAGPlayer?.prototype) {
      wrapSafe(PAG.PAGPlayer.prototype, ['flush', 'play', 'pause', 'stop', 'setProgress', 'setRepeatCount']);
    }
    if (PAG.PAGView?.prototype) {
      wrapSafe(PAG.PAGView.prototype, ['flush', 'play', 'pause', 'stop', 'setProgress', 'setRepeatCount']);
    }
  } catch {}

  return PAG;
}

export async function getPAG() {
  if (pagModule) return pagModule;
  if (pagInitPromise) return pagInitPromise;

  pagInitPromise = (async () => {
    const mod = await PAGInit({
      locateFile: (file: string) => {
        if (file.endsWith('.wasm')) return '../lib/libpag.wasm';
        return file;
      },
    });
    pagModule = patchGeniusLibpagRuntime(mod);
    return pagModule;
  })().catch((err) => {
    pagInitPromise = null;
    throw err;
  });

  return pagInitPromise;
}

export interface PagMetadata {
  width: number;
  height: number;
  durationSeconds: number;
  durationMicroseconds: number;
  fps: number;
  totalFrames: number;
  tagLevel: number;
  numImages: number;
  numTexts: number;
  numLayers: number;
  fileType: 'PAG' | 'SVGA';
  originalSize: number;
  images?: Record<string, string>; // base64 representation for UI
  colors?: string[]; // Unique hex colors used in SVGA vectors
}

/**
 * Format bytes into human readable format (B, KB, MB)
 */
export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Calculate live estimated output size based on settings
 */
export function estimateOutputSize(params: {
  originalSize: number;
  totalFrames: number;
  origFps: number;
  targetFps: number;
  quality: number; // 1 - 100
  width: number;
  height: number;
  fileType: 'PAG' | 'SVGA';
}): { bytes: number; formatted: string } {
  const { originalSize, totalFrames, origFps, targetFps, quality, width, height, fileType } = params;
  
  const frameRatio = Math.max(0.1, targetFps / Math.max(1, origFps));
  
  // Base compression factor curve based on WebP/JPEG canvas quality
  // Quality 100% -> ~0.85 of uncompressed frame data
  // Quality 50% -> ~0.35
  // Quality 10% -> ~0.10
  const qFactor = Math.pow(quality / 100, 1.25);
  
  let estimatedBytes = 0;

  if (fileType === 'SVGA') {
    // Asset-based or frame-based recompression estimate
    const basePayload = originalSize * 0.25; // header + protobuf vector metadata
    const compressedImageAssets = (originalSize - basePayload) * Math.max(0.08, qFactor);
    estimatedBytes = (basePayload + compressedImageAssets) * frameRatio;
  } else {
    // PAG to SVGA frame sequence estimate
    const rawPixelsPerFrame = width * height * 0.08; // average PNG/WebP frame bytes
    const totalRawFramesSize = totalFrames * rawPixelsPerFrame * frameRatio;
    estimatedBytes = totalRawFramesSize * Math.max(0.05, qFactor) + 12000;
  }

  // Ensure bounds
  estimatedBytes = Math.max(15000, Math.round(estimatedBytes));
  return {
    bytes: estimatedBytes,
    formatted: formatBytes(estimatedBytes)
  };
}

/**
 * Calculate optimal quality percentage (1 - 100) to hit a target file size in bytes
 */
export function calculateQualityForTarget(params: {
  targetBytes: number;
  originalSize: number;
  totalFrames: number;
  origFps: number;
  targetFps: number;
  width: number;
  height: number;
  fileType: 'PAG' | 'SVGA';
}): { quality: number; estimatedBytes: number; formatted: string } {
  const { targetBytes } = params;

  // Binary search best quality between 5% and 100%
  let low = 5;
  let high = 100;
  let bestQuality = 80;
  let closestEst = estimateOutputSize({ ...params, quality: bestQuality });

  for (let step = 0; step < 12; step++) {
    const mid = Math.round((low + high) / 2);
    const est = estimateOutputSize({ ...params, quality: mid });

    if (Math.abs(est.bytes - targetBytes) < Math.abs(closestEst.bytes - targetBytes)) {
      bestQuality = mid;
      closestEst = est;
    }

    if (est.bytes > targetBytes) {
      high = mid - 1;
    } else {
      low = mid + 1;
    }
  }

  return {
    quality: Math.max(5, Math.min(100, bestQuality)),
    estimatedBytes: closestEst.bytes,
    formatted: closestEst.formatted
  };
}

export async function parsePagFile(fileOrBuffer: File | Blob | ArrayBuffer): Promise<{ pagFile: any; metadata: PagMetadata }> {
  const PAG = await getPAG();
  const blob = fileOrBuffer instanceof Blob ? fileOrBuffer : new Blob([fileOrBuffer]);
  const pagFile = await PAG.PAGFile.load(await blob.arrayBuffer());
  
  if (!pagFile) {
    throw new Error('فشل في تحليل ملف PAG. تأكد من أن الملف سليم.');
  }

  const durationMicroseconds = pagFile.duration();
  const durationSeconds = durationMicroseconds / 1000000;
  const fps = pagFile.frameRate() || 30;
  const totalFrames = Math.max(1, Math.floor(durationSeconds * fps));

  const numImages = pagFile.numImages ? pagFile.numImages() : 0;

  const images: Record<string, string> = {};
  if (numImages > 0) {
    try {
      for (let i = 0; i < numImages; i++) {
        const layers = pagFile.getLayersByEditableIndex(i, 5); // LayerType.Image is 5
        if (layers && layers.size() > 0) {
          const layer = layers.get(0);
          if (layer.imageBytes) {
            const bytes = layer.imageBytes();
            if (bytes && bytes.length > 0) {
              let mime = 'image/png';
              if (bytes[0] === 0x52 && bytes[1] === 0x49) mime = 'image/webp'; // RIFF
              else if (bytes[0] === 0xFF && bytes[1] === 0xD8) mime = 'image/jpeg';
              
              const blob = new Blob([bytes], { type: mime });
              images[`PAG_Image_${i}`] = URL.createObjectURL(blob);
            }
          }
        }
      }
    } catch (e) {
      console.warn("Failed to extract images from PAG", e);
    }
  }

  const metadata: PagMetadata = {
    width: pagFile.width(),
    height: pagFile.height(),
    durationSeconds: parseFloat(durationSeconds.toFixed(2)),
    durationMicroseconds,
    fps: parseFloat(fps.toFixed(2)),
    totalFrames,
    tagLevel: pagFile.tagLevel ? pagFile.tagLevel() : 4,
    numImages,
    numTexts: pagFile.numTexts ? pagFile.numTexts() : 0,
    numLayers: pagFile.numLayers ? pagFile.numLayers() : 0,
    fileType: 'PAG',
    originalSize: blob.size,
    images
  };

  return { pagFile, metadata };
}

export async function parseAnimationFile(file: File): Promise<{ metadata: PagMetadata; pagFile?: any; svgaMovie?: any }> {
  const name = file.name.toLowerCase();
  
  if (name.endsWith('.svga')) {
    const svgaMovie = await parseSVGA(file);
    const width = svgaMovie.params?.viewBoxWidth || 500;
    const height = svgaMovie.params?.viewBoxHeight || 500;
    const fps = svgaMovie.params?.fps || 30;
    const totalFrames = svgaMovie.params?.frames || 30;
    const durationSeconds = parseFloat((totalFrames / fps).toFixed(2));

    const images: Record<string, string> = {};
    if (svgaMovie.images) {
      for (const [key, uint8Arr] of Object.entries(svgaMovie.images)) {
        if (uint8Arr instanceof Uint8Array) {
          let mime = 'image/png';
          if (uint8Arr[0] === 0x52 && uint8Arr[1] === 0x49) mime = 'image/webp';
          else if (uint8Arr[0] === 0xFF && uint8Arr[1] === 0xD8) mime = 'image/jpeg';
          
          const blob = new Blob([uint8Arr], { type: mime });
          images[key] = URL.createObjectURL(blob);
        }
      }
    }

    const rgbaToHex = (r: number, g: number, b: number, a: number) => {
      const toHex = (n: number) => {
        const hex = Math.round(n * 255).toString(16);
        return hex.length === 1 ? '0' + hex : hex;
      };
      // For simplicity, we just extract rgb as hex (ignore alpha for color replacement mapping to keep it simple, or include it)
      // Let's just use 6-character hex for RGB
      return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    };

    const uniqueColors = new Set<string>();
    if (svgaMovie.sprites) {
      for (const sprite of svgaMovie.sprites) {
        if (sprite.frames) {
          for (const frame of sprite.frames) {
            if (frame.shapes) {
              for (const shape of frame.shapes) {
                if (shape.styles) {
                  if (shape.styles.fill && typeof shape.styles.fill.r === 'number') {
                    const c = shape.styles.fill;
                    uniqueColors.add(rgbaToHex(c.r, c.g, c.b, c.a));
                  }
                  if (shape.styles.stroke && typeof shape.styles.stroke.r === 'number') {
                    const c = shape.styles.stroke;
                    uniqueColors.add(rgbaToHex(c.r, c.g, c.b, c.a));
                  }
                }
              }
            }
          }
        }
      }
    }

    const metadata: PagMetadata = {
      width,
      height,
      durationSeconds,
      durationMicroseconds: durationSeconds * 1000000,
      fps,
      totalFrames,
      tagLevel: 4,
      numImages: Object.keys(svgaMovie.images || {}).length,
      numTexts: 0,
      numLayers: (svgaMovie.sprites || []).length,
      fileType: 'SVGA',
      originalSize: file.size,
      images,
      colors: Array.from(uniqueColors)
    };

    return { metadata, svgaMovie };
  } else {
    const { pagFile, metadata } = await parsePagFile(file);
    return { metadata, pagFile };
  }
}

export interface ConvertPagOptions {
  targetFps?: number;
  compressionQuality?: number; // 1 - 100
  startTime?: number; // seconds
  endTime?: number; // seconds
  imageFormat?: 'webp' | 'png' | 'jpeg';
  replacedImages?: Record<string, string>; // mapping imageKey to base64 string
  replacedColors?: Record<string, string>; // mapping original hex to new hex
  onProgress?: (progress: number, logMessage: string) => void;
}

function areUint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a === b) return true;
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

async function encodeCanvasToPngBytes(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  quality: number
): Promise<Uint8Array> {
  if (quality >= 96) {
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    if (blob) {
      const ab = await blob.arrayBuffer();
      const arr = new Uint8Array(ab);
      if (arr.length >= 8 && arr[0] === 0x89 && arr[1] === 0x50 && arr[2] === 0x4e && arr[3] === 0x47) {
        return arr;
      }
    }
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    const imgData = ctx.getImageData(0, 0, width, height);
    const rgbaCopy = new Uint8Array(imgData.data.buffer.slice(0));
    const cnum = quality >= 96 ? 0 : Math.max(16, Math.round(16 + (quality / 100) * 240));
    return new Uint8Array(UPNG.encode([rgbaCopy.buffer], width, height, cnum));
  }
  const dataUrl = canvas.toDataURL('image/png');
  const base64Data = dataUrl.split(',')[1] || '';
  const binaryString = atob(base64Data);
  const bytes = new Uint8Array(binaryString.length);
  for (let j = 0; j < binaryString.length; j++) bytes[j] = binaryString.charCodeAt(j);
  return bytes;
}

export async function convertPagToSvga(
  fileOrBuffer: File | Blob | ArrayBuffer,
  options: ConvertPagOptions = {}
): Promise<{ svgaBlob: Blob; metadata: PagMetadata; finalFps: number; finalFrames: number; svgaSize: number }> {
  const { onProgress } = options;

  return enqueuePagTask(async () => {
    onProgress?.(5, 'تهيئة محرك libpag WebAssembly...');
    const PAG = await getPAG();

    onProgress?.(15, 'تحليل طبقات وملف PAG الأصلي...');
    const blob = fileOrBuffer instanceof Blob ? fileOrBuffer : new Blob([fileOrBuffer]);
    const pagFile = await PAG.PAGFile.load(await blob.arrayBuffer());
    if (!pagFile) {
      throw new Error('ملف PAG غير صالح');
    }

    const replacedPagImages: any[] = [];
    try {
      const origWidth = Math.max(1, Math.round(pagFile.width() || 500));
      const origHeight = Math.max(1, Math.round(pagFile.height() || 500));
      const origFps = Math.max(1, Number(pagFile.frameRate()) || 30);
      const durationUs = Number(pagFile.duration() || 0);
      const rawDurationSec = durationUs > 0 ? durationUs / 1_000_000 : 1 / origFps;
      const origDurationSec = Math.max(0.05, rawDurationSec);

      const targetFps = Math.max(1, Math.round(options.targetFps || origFps));
      const startTime = Math.max(0, options.startTime || 0);
      const endTime =
        typeof options.endTime === 'number' && options.endTime > startTime
          ? Math.min(origDurationSec, options.endTime)
          : origDurationSec;
      const effectiveDuration = Math.max(0.05, endTime - startTime);
      const totalFrames = Math.max(1, Math.round(effectiveDuration * targetFps));
      const quality = Math.max(0, Math.min(100, options.compressionQuality ?? 80));

      if (options.replacedImages && Object.keys(options.replacedImages).length > 0) {
        onProgress?.(20, 'تطبيق تعديلات الصور والطبقات...');
        for (const [key, base64] of Object.entries(options.replacedImages)) {
          if (key.startsWith('PAG_Image_')) {
            const index = parseInt(key.replace('PAG_Image_', ''), 10);
            if (!isNaN(index)) {
              try {
                const img = new Image();
                img.src = base64;
                await new Promise((resolve, reject) => {
                  img.onload = resolve;
                  img.onerror = reject;
                });
                const pagImage = PAG.PAGImage.fromSource(img);
                if (pagImage) {
                  pagFile.replaceImage(index, pagImage);
                  replacedPagImages.push(pagImage);
                }
              } catch (e) {
                console.warn('Failed to replace image', key, e);
              }
            }
          }
        }
      }

      onProgress?.(25, `استخراج الإطارات بجودة أصلية (${totalFrames} إطار، ${origWidth}x${origHeight}px)...`);

      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = origWidth;
      exportCanvas.height = origHeight;
      const exportCtx = exportCanvas.getContext('2d', { willReadFrequently: true });

      const renderSequence = async (useCanvas2D: boolean) => {
        const canvas = document.createElement('canvas');
        canvas.width = origWidth;
        canvas.height = origHeight;
        let pagView: any = null;
        let hasVisiblePixel = false;
        const uniqueFrames: { key: string; bytes: Uint8Array }[] = [];
        const frameKeyRefs: string[] = [];

        try {
          pagView = await PAG.PAGView.init(pagFile, canvas, {
            useScale: false,
            useCanvas2D,
            firstFrame: false,
          });
          if (!pagView) {
            return { hasVisiblePixel: false, uniqueFrames, frameKeyRefs };
          }

          for (let i = 0; i < totalFrames; i++) {
            const timeSec = startTime + (i / Math.max(1, totalFrames)) * effectiveDuration;
            const progressVal = Math.min(0.9999, Math.max(0, timeSec / origDurationSec));
            pagView.setProgress(progressVal);
            await pagView.flush();

            const progressPct = 25 + Math.floor((i / Math.max(1, totalFrames)) * 55);
            if (i % 5 === 0 || i === totalFrames - 1) {
              onProgress?.(progressPct, `ضغط ومعالجة الإطار ${i + 1} من ${totalFrames} (جودة: ${quality}%)...`);
            }

            if (exportCtx) {
              exportCtx.clearRect(0, 0, origWidth, origHeight);
              exportCtx.imageSmoothingEnabled = true;
              exportCtx.imageSmoothingQuality = 'high';
              exportCtx.drawImage(canvas, 0, 0, origWidth, origHeight);

              if (!hasVisiblePixel) {
                const imgData = exportCtx.getImageData(0, 0, origWidth, origHeight).data;
                for (let p = 3; p < imgData.length; p += 16) {
                  if (imgData[p] > 2) {
                    hasVisiblePixel = true;
                    break;
                  }
                }
              }
            } else {
              hasVisiblePixel = true;
            }

            const pngBytes = await encodeCanvasToPngBytes(exportCanvas, origWidth, origHeight, quality);
            const existing = uniqueFrames.find((uf) => areUint8ArraysEqual(uf.bytes, pngBytes));
            if (existing) {
              frameKeyRefs.push(existing.key);
            } else {
              const imgKey = `frame_img_${uniqueFrames.length}`;
              uniqueFrames.push({ key: imgKey, bytes: pngBytes });
              frameKeyRefs.push(imgKey);
            }
          }
        } catch (err) {
          console.warn(`PAG render pass (${useCanvas2D ? 'Canvas2D' : 'WebGL'}) failed:`, err);
        } finally {
          try {
            pagView?.destroy?.();
          } catch {}
          if (!useCanvas2D) {
            try {
              const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
              gl?.getExtension('WEBGL_lose_context')?.loseContext();
            } catch {}
          }
        }

        return { hasVisiblePixel, uniqueFrames, frameKeyRefs };
      };

      let rendered = await renderSequence(false);
      if (!rendered.hasVisiblePixel || rendered.frameKeyRefs.length === 0) {
        onProgress?.(30, 'تفعيل محرك Canvas2D لضمان وضوح الإطارات...');
        const fallback = await renderSequence(true);
        if (fallback.frameKeyRefs.length > 0 && (fallback.hasVisiblePixel || rendered.frameKeyRefs.length === 0)) {
          rendered = fallback;
        }
      }

      if (rendered.uniqueFrames.length === 0 || rendered.frameKeyRefs.length === 0) {
        throw new Error('تعذر استخراج إطارات مرئية من ملف PAG');
      }

      const imagesMap: Record<string, Uint8Array> = {};
      const sprites: any[] = [];
      for (const uf of rendered.uniqueFrames) {
        imagesMap[uf.key] = uf.bytes;
        const framesForSprite = [];
        for (let fIdx = 0; fIdx < totalFrames; fIdx++) {
          const isActive = rendered.frameKeyRefs[fIdx] === uf.key;
          framesForSprite.push({
            alpha: isActive ? 1.0 : 0.0,
            layout: { x: 0, y: 0, width: origWidth, height: origHeight },
            transform: { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 },
          });
        }
        sprites.push({
          imageKey: uf.key,
          frames: framesForSprite,
        });
      }

      onProgress?.(85, 'تجميع وتشفير ملف SVGA 2.0 Protobuf Deflate...');

      const movieData = {
        version: '2.0',
        params: {
          viewBoxWidth: origWidth,
          viewBoxHeight: origHeight,
          fps: targetFps,
          frames: totalFrames,
        },
        images: imagesMap,
        sprites,
      };

      const svgaBlob = await encodeSVGA(movieData, { level: quality < 100 ? 9 : 6 });

      onProgress?.(100, 'تم التحويل والضغط بنجاح!');

      const metadata: PagMetadata = {
        width: origWidth,
        height: origHeight,
        durationSeconds: parseFloat(effectiveDuration.toFixed(2)),
        durationMicroseconds: durationUs,
        fps: targetFps,
        totalFrames,
        tagLevel: pagFile.tagLevel ? pagFile.tagLevel() : 4,
        numImages: pagFile.numImages ? pagFile.numImages() : 0,
        numTexts: pagFile.numTexts ? pagFile.numTexts() : 0,
        numLayers: pagFile.numLayers ? pagFile.numLayers() : 0,
        fileType: 'PAG',
        originalSize: blob.size,
      };

      return {
        svgaBlob,
        metadata,
        finalFps: targetFps,
        finalFrames: totalFrames,
        svgaSize: svgaBlob.size,
      };
    } finally {
      for (const pi of replacedPagImages) {
        try {
          pi?.destroy?.();
        } catch {}
      }
      try {
        pagFile?.destroy?.();
      } catch {}
    }
  });
}

// Removed convertSvgaToPag since it generates invalid PAG files.

/**
 * Deep Re-compression for SVGA files directly (SVGA -> Compressed SVGA)
 * Preserves 100% of viewBox resolution and vector layers while compressing image assets!
 */
export async function compressSvgaFile(
  file: File,
  options: ConvertPagOptions = {}
): Promise<{ svgaBlob: Blob; metadata: PagMetadata; svgaSize: number }> {
  const { onProgress } = options;
  onProgress?.(10, 'فحص وتحليل ملف SVGA المخزن...');

  const svgaMovie = await parseSVGA(file);
  const origW = svgaMovie.params?.viewBoxWidth || 500;
  const origH = svgaMovie.params?.viewBoxHeight || 500;
  const origFps = svgaMovie.params?.fps || 30;
  const totalFrames = svgaMovie.params?.frames || 30;
  const quality = Math.max(0, Math.min(100, options.compressionQuality ?? 80));

  onProgress?.(25, 'إعادة ضغط الأصول والمكونات الرسومية بضغط عالي...');

  const sourceImages = svgaMovie.images || {};
  const imageKeys = Object.keys(sourceImages);
  const compressedImages: Record<string, Uint8Array> = {};

  // Do not scale down images to prevent size reduction and fog
  const scaleRatio = 1.0;

  for (let i = 0; i < imageKeys.length; i++) {
    const key = imageKeys[i];
    
    // Check if the image was replaced by the user
    const rawData = sourceImages[key];
    let isReplaced = false;
    let replacedBase64 = '';
    
    if (options.replacedImages && options.replacedImages[key]) {
      isReplaced = true;
      replacedBase64 = options.replacedImages[key];
    } else if (!rawData || rawData.length === 0) {
      continue;
    }

    onProgress?.(
      25 + Math.floor((i / Math.max(1, imageKeys.length)) * 60),
      `ضغط الأصول ${i + 1} من ${imageKeys.length}...`
    );

    let tempBlobUrl: string | null = null;
    try {
      // Load raw image bytes into HTML Image element
      let imgSrc = '';
      if (isReplaced) {
        imgSrc = replacedBase64;
      } else if (typeof rawData === 'string') {
        imgSrc = rawData.startsWith('data:') ? rawData : `data:image/png;base64,${rawData}`;
      } else {
        let mime = 'image/png';
        if (rawData[0] === 0x52 && rawData[1] === 0x49) mime = 'image/webp';
        else if (rawData[0] === 0xFF && rawData[1] === 0xD8) mime = 'image/jpeg';
        const blob = new Blob([rawData], { type: mime });
        tempBlobUrl = URL.createObjectURL(blob);
        imgSrc = tempBlobUrl;
      }

      const img = new Image();
      img.src = imgSrc;
      await new Promise((resolve) => { img.onload = resolve; img.onerror = resolve; });

      if (img.width && img.height) {
        const cw = Math.max(16, Math.round(img.width * scaleRatio));
        const ch = Math.max(16, Math.round(img.height * scaleRatio));

        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, img.width, img.height, 0, 0, cw, ch);
          compressedImages[key] = await encodeCanvasToPngBytes(canvas, cw, ch, quality);
        } else {
          compressedImages[key] = rawData;
        }
      } else {
        compressedImages[key] = rawData;
      }
    } catch (e) {
      compressedImages[key] = rawData;
    } finally {
      if (tempBlobUrl) {
        try { URL.revokeObjectURL(tempBlobUrl); } catch {}
      }
    }
  }

  const hexToRgba = (hex: string, originalA: number) => {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    return { r, g, b, a: originalA };
  };

  const rgbaToHex = (r: number, g: number, b: number, a: number) => {
    const toHex = (n: number) => {
      const hex = Math.round(n * 255).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    };
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  };

  // Replace colors in vector shapes
  if (options.replacedColors && Object.keys(options.replacedColors).length > 0 && svgaMovie.sprites) {
    for (const sprite of svgaMovie.sprites) {
      if (sprite.frames) {
        for (const frame of sprite.frames) {
          if (frame.shapes) {
            for (const shape of frame.shapes) {
              if (shape.styles) {
                if (shape.styles.fill && typeof shape.styles.fill.r === 'number') {
                  const c = shape.styles.fill;
                  const hex = rgbaToHex(c.r, c.g, c.b, c.a);
                  if (options.replacedColors[hex]) {
                    shape.styles.fill = hexToRgba(options.replacedColors[hex], c.a);
                  }
                }
                if (shape.styles.stroke && typeof shape.styles.stroke.r === 'number') {
                  const c = shape.styles.stroke;
                  const hex = rgbaToHex(c.r, c.g, c.b, c.a);
                  if (options.replacedColors[hex]) {
                    shape.styles.stroke = hexToRgba(options.replacedColors[hex], c.a);
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  onProgress?.(90, 'إعادة حزم ملف SVGA المضغوط بنجاح...');

  const newMovie = {
    ...svgaMovie,
    params: {
      ...svgaMovie.params,
      fps: options.targetFps || origFps
    },
    images: compressedImages
  };

  const svgaBlob = await encodeSVGA(newMovie);
  onProgress?.(100, 'تم اكتشاف وضغط ملف SVGA بنجاح!');

  const durationSec = parseFloat((totalFrames / (options.targetFps || origFps)).toFixed(2));
  const metadata: PagMetadata = {
    width: origW,
    height: origH,
    durationSeconds: durationSec,
    durationMicroseconds: durationSec * 1000000,
    fps: options.targetFps || origFps,
    totalFrames,
    tagLevel: 4,
    numImages: Object.keys(compressedImages).length,
    numTexts: 0,
    numLayers: (svgaMovie.sprites || []).length,
    fileType: 'SVGA',
    originalSize: file.size
  };

  return {
    svgaBlob,
    metadata,
    svgaSize: svgaBlob.size
  };
}

