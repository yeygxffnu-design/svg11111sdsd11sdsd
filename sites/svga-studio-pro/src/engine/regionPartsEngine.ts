import {
  CanvasToolMode,
  EditorLayer,
  MotionRegionPart,
  Point2D,
  RegionMotionMode,
  RegionMotionPin,
  RegionPartEffects,
  RegionPartsConfig,
} from '../types/svga';
import { DeformedMeshGrid, drawDeformedImageMesh } from './meshDeformEngine';

const PART_COLORS = ['#22c55e', '#38bdf8', '#f472b6', '#facc15', '#a78bfa', '#fb923c'];

export function pickRegionPartColor(index: number): string {
  return PART_COLORS[index % PART_COLORS.length];
}

export function createDefaultRegionPartsConfig(): RegionPartsConfig {
  return {
    enabled: true,
    parts: [],
    activePartId: null,
    showGuides: true,
    activePinRole: 'motion',
    smartTolerance: 42,
  };
}

export function computePolygonCentroid(points: Point2D[]): Point2D {
  if (points.length === 0) return { x: 0.5, y: 0.5 };
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

export function autoComputePartPivot(points: Point2D[], mode: RegionMotionMode): Point2D {
  if (points.length === 0) return { x: 0.5, y: 0.5 };
  if (mode === 'flap' || mode === 'sway') {
    let best = points[0];
    let bestDist = Infinity;
    for (const p of points) {
      const d = Math.hypot(p.x - 0.5, p.y - 0.5);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return { x: best.x, y: best.y };
  }
  return computePolygonCentroid(points);
}

export function getEffectivePartPivot(part: MotionRegionPart): Point2D {
  const anchors = part.pins.filter((p) => p.role === 'anchor');
  if (anchors.length > 0) {
    let sx = 0;
    let sy = 0;
    for (const a of anchors) {
      sx += a.x;
      sy += a.y;
    }
    return { x: sx / anchors.length, y: sy / anchors.length };
  }
  return part.pivot;
}

export function createRegionPart(
  name: string,
  points: Point2D[],
  colorIndex: number,
  mode: RegionMotionMode = 'flap'
): MotionRegionPart {
  return {
    id: `rpart_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    color: pickRegionPartColor(colorIndex),
    points,
    closed: points.length >= 3,
    hidden: false,
    mode,
    keepIntactBase: true,
    cutSourceHole: false,
    featherPx: 3,
    amplitude: mode === 'pulse' ? 12 : mode === 'float' ? 10 : mode === 'pin-wave' ? 14 : 11,
    speed: 1,
    phase: 0,
    reverse: false,
    flipX: false,
    flipY: false,
    pivot: autoComputePartPivot(points, mode),
    pins: [],
    effects: {},
  };
}

export function mirrorMotionRegionPart(
  part: MotionRegionPart,
  newName: string,
  colorIndex: number
): MotionRegionPart {
  return {
    ...part,
    id: `rpart_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: newName,
    color: pickRegionPartColor(colorIndex),
    points: part.points.map((p) => ({ x: 1 - p.x, y: p.y })),
    pivot: { x: 1 - part.pivot.x, y: part.pivot.y },
    reverse: !part.reverse,
    flipX: !part.flipX,
    pins: part.pins.map((pin) => ({
      ...pin,
      id: `rpin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      x: 1 - pin.x,
      y: pin.y,
      offsetX: pin.offsetX !== undefined ? -pin.offsetX : undefined,
    })),
    effects: part.effects ? { ...part.effects } : {},
  };
}

/**
 * Simplifies dense freehand lasso points using radial distance filtering.
 */
export function simplifyLassoPoints(points: Point2D[], minStep = 0.018): Point2D[] {
  if (points.length <= 3) return points;
  const out: Point2D[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = out[out.length - 1];
    const curr = points[i];
    if (Math.hypot(curr.x - prev.x, curr.y - prev.y) >= minStep) {
      out.push(curr);
    }
  }
  if (out.length > 2) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.hypot(last.x - first.x, last.y - first.y) < minStep * 0.6) {
      out.pop();
    }
  }
  return out;
}

/**
 * Chaikin corner-cutting smoothing for silky closed freehand outlines.
 */
export function smoothPolygonChaikin(points: Point2D[], iterations = 1): Point2D[] {
  let curr = points;
  for (let it = 0; it < iterations; it++) {
    if (curr.length < 4) return curr;
    const next: Point2D[] = [];
    for (let i = 0; i < curr.length; i++) {
      const a = curr[i];
      const b = curr[(i + 1) % curr.length];
      next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
      next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    curr = next;
  }
  return curr;
}

/**
 * Caps polygon node count cleanly so vertices remain effortless to drag-edit.
 */
export function resampleClosedPolygon(points: Point2D[], maxNodes = 26): Point2D[] {
  if (points.length <= maxNodes) return points;
  const step = points.length / maxNodes;
  const out: Point2D[] = [];
  for (let i = 0; i < maxNodes; i++) {
    out.push(points[Math.floor(i * step) % points.length]);
  }
  return out;
}

export function isPointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function hasActiveRegionParts(layer: EditorLayer): boolean {
  const rp = layer.regionParts;
  if (!rp || !rp.enabled) return false;
  return rp.parts.some((p) => !p.hidden && p.closed && p.points.length >= 3);
}

/**
 * Pure algorithmic Smart Select (Magic Flood-Fill + Outer Contour Tracer):
 * Click directly on ANY gem, wing, crown, or ornament and get a crisp, smooth
 * closed polygon hugging its exact edges!
 */
const smartSnapCache = new WeakMap<
  HTMLImageElement,
  { w: number; h: number; data: Uint8ClampedArray }
>();

function readSmartPixels(img: HTMLImageElement): { w: number; h: number; data: Uint8ClampedArray } | null {
  if (typeof document === 'undefined') return null;
  const cached = smartSnapCache.get(img);
  if (cached) return cached;
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (natW <= 0 || natH <= 0) return null;
  const maxDim = 160;
  const sc = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(16, Math.round(natW * sc));
  const h = Math.max(16, Math.round(natH * sc));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  const data = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);
  const entry = { w, h, data };
  smartSnapCache.set(img, entry);
  return entry;
}

function perceptualDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db);
}

/**
 * Traces the outer contour around a binary mask by ordering boundary pixels
 * smoothly using Moore-Neighbor boundary following (with radial hull fallback).
 */
export function traceBinaryMaskContour(
  mask: Uint8Array,
  w: number,
  h: number
): Point2D[] {
  // Find first foreground pixel (topmost-leftmost)
  let startX = -1;
  let startY = -1;
  outer: for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) {
        startX = x;
        startY = y;
        break outer;
      }
    }
  }
  if (startX < 0) return [];

  // 8-neighbor clockwise offsets starting from West (-1, 0)
  const dx = [-1, -1, 0, 1, 1, 1, 0, -1];
  const dy = [0, -1, -1, -1, 0, 1, 1, 1];
  const contour: Point2D[] = [];

  let cx = startX;
  let cy = startY;
  let dir = 0; // start checking from West
  const maxSteps = Math.max(400, w * h * 2);

  for (let step = 0; step < maxSteps; step++) {
    contour.push({ x: (cx + 0.5) / w, y: (cy + 0.5) / h });
    let found = false;
    for (let k = 0; k < 8; k++) {
      const nd = (dir + k) % 8;
      const nx = cx + dx[nd];
      const ny = cy + dy[nd];
      if (nx >= 0 && nx < w && ny >= 0 && ny < h && mask[ny * w + nx]) {
        cx = nx;
        cy = ny;
        // Backtrack direction to keep hugging the exterior
        dir = (nd + 5) % 8;
        found = true;
        break;
      }
    }
    if (!found) break;
    if (cx === startX && cy === startY && step > 2) break;
  }

  if (contour.length >= 6) {
    const simplified = simplifyLassoPoints(contour, 0.022);
    const smoothed = smoothPolygonChaikin(simplified, 1);
    return resampleClosedPolygon(smoothed, 28);
  }
  return [];
}

/**
 * Smart Select algorithm callable on both browser HTMLImageElement and raw pixel buffers.
 */
export function smartSelectFromPixels(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  normPt: Point2D,
  tolerance = 42
): Point2D[] | null {
  let sx = Math.max(0, Math.min(w - 1, Math.floor(normPt.x * w)));
  let sy = Math.max(0, Math.min(h - 1, Math.floor(normPt.y * h)));

  // If user clicked slightly outside on transparent alpha, snap within 6px radius
  let si = (sy * w + sx) * 4;
  if (data[si + 3] < 24) {
    let bestD = Infinity;
    let foundX = sx;
    let foundY = sy;
    for (let oy = -6; oy <= 6; oy++) {
      for (let ox = -6; ox <= 6; ox++) {
        const nx = sx + ox;
        const ny = sy + oy;
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        const ni = (ny * w + nx) * 4;
        if (data[ni + 3] >= 40) {
          const d = ox * ox + oy * oy;
          if (d < bestD) {
            bestD = d;
            foundX = nx;
            foundY = ny;
          }
        }
      }
    }
    if (bestD === Infinity) return null;
    sx = foundX;
    sy = foundY;
    si = (sy * w + sx) * 4;
  }

  const seedR = data[si];
  const seedG = data[si + 1];
  const seedB = data[si + 2];
  const seedA = data[si + 3];
  const tol = Math.max(10, Math.min(115, tolerance));
  const localTol = tol * 0.72;
  const maxPixels = Math.round(w * h * 0.42); // prevent accidentally selecting entire background/frame

  const mask = new Uint8Array(w * h);
  const visited = new Uint8Array(w * h);
  const queueX = new Int16Array(w * h);
  const queueY = new Int16Array(w * h);
  let head = 0;
  let tail = 0;

  const startIdx = sy * w + sx;
  visited[startIdx] = 1;
  mask[startIdx] = 1;
  queueX[tail] = sx;
  queueY[tail] = sy;
  tail++;
  let count = 1;

  const dirsX = [1, -1, 0, 0];
  const dirsY = [0, 0, 1, -1];

  while (head < tail && count < maxPixels) {
    const cx = queueX[head];
    const cy = queueY[head];
    head++;
    const ci = (cy * w + cx) * 4;
    const cR = data[ci];
    const cG = data[ci + 1];
    const cB = data[ci + 2];

    for (let d = 0; d < 4; d++) {
      const nx = cx + dirsX[d];
      const ny = cy + dirsY[d];
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const nIdx = ny * w + nx;
      if (visited[nIdx]) continue;
      visited[nIdx] = 1;

      const ni = nIdx * 4;
      const nA = data[ni + 3];
      if (seedA >= 30 && nA < 22) continue;

      const nR = data[ni];
      const nG = data[ni + 1];
      const nB = data[ni + 2];

      const dSeed = perceptualDist(seedR, seedG, seedB, nR, nG, nB);
      const dLocal = perceptualDist(cR, cG, cB, nR, nG, nB);

      if (dSeed <= tol || (dLocal <= localTol * 0.45 && dSeed <= tol * 1.45)) {
        mask[nIdx] = 1;
        queueX[tail] = nx;
        queueY[tail] = ny;
        tail++;
        count++;
      }
    }
  }

  // Fallback smooth ellipse around clicked point if region was tiny (e.g. crisp 2px glint)
  if (count < 10) {
    const pts: Point2D[] = [];
    const rx = 0.08;
    const ry = 0.08;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pts.push({
        x: Math.max(0.01, Math.min(0.99, normPt.x + Math.cos(a) * rx)),
        y: Math.max(0.01, Math.min(0.99, normPt.y + Math.sin(a) * ry)),
      });
    }
    return pts;
  }

  // Light 1px morphological close/dilate to smoothly enclose tiny internal sparkles
  const dilated = new Uint8Array(mask);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (!mask[idx]) {
        const neighbors =
          mask[idx - 1] + mask[idx + 1] + mask[idx - w] + mask[idx + w];
        if (neighbors >= 2) dilated[idx] = 1;
      }
    }
  }

  const contour = traceBinaryMaskContour(dilated, w, h);
  return contour.length >= 3 ? contour : null;
}

export function smartSelectRegionContour(
  img: HTMLImageElement,
  normPt: Point2D,
  tolerance = 42
): Point2D[] | null {
  try {
    const snap = readSmartPixels(img);
    if (!snap) return null;
    return smartSelectFromPixels(snap.data, snap.w, snap.h, normPt, tolerance);
  } catch {
    return null;
  }
}

/**
 * Extracts a cut region part as a crisp cropped transparent PNG data URL
 * so the user can optionally pop it out as a standalone layer and use ALL 12 studio tabs on it!
 */
export function extractPartAsLayerImage(
  img: HTMLImageElement,
  part: MotionRegionPart,
  layerW: number,
  layerH: number
): { dataUrl: string; offsetX: number; offsetY: number; width: number; height: number } | null {
  if (typeof document === 'undefined' || part.points.length < 3) return null;
  const w = Math.max(4, Math.round(layerW));
  const h = Math.max(4, Math.round(layerH));

  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (const p of part.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const padPx = Math.ceil(Math.max(4, part.featherPx + 4));
  const bx = Math.max(0, Math.floor(minX * w) - padPx);
  const by = Math.max(0, Math.floor(minY * h) - padPx);
  const bw = Math.min(w - bx, Math.max(8, Math.ceil(maxX * w) + padPx - bx));
  const bh = Math.min(h - by, Math.max(8, Math.ceil(maxY * h) + padPx - by));

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = w;
  fullCanvas.height = h;
  const fCtx = fullCanvas.getContext('2d');
  if (!fCtx) return null;

  const mCanvas = document.createElement('canvas');
  mCanvas.width = w;
  mCanvas.height = h;
  const mCtx = mCanvas.getContext('2d');
  if (!mCtx) return null;

  if (part.featherPx > 0.25) {
    mCtx.filter = `blur(${Math.min(18, part.featherPx * 0.85).toFixed(2)}px)`;
  }
  mCtx.fillStyle = '#ffffff';
  drawPolygonPath(mCtx, part.points, w, h);
  mCtx.fill();

  fCtx.drawImage(img, 0, 0, w, h);
  fCtx.globalCompositeOperation = 'destination-in';
  fCtx.drawImage(mCanvas, 0, 0, w, h);
  fCtx.globalCompositeOperation = 'source-over';

  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = bw;
  cropCanvas.height = bh;
  const cCtx = cropCanvas.getContext('2d');
  if (!cCtx) return null;
  cCtx.drawImage(fullCanvas, bx, by, bw, bh, 0, 0, bw, bh);

  return {
    dataUrl: cropCanvas.toDataURL('image/png'),
    offsetX: bx,
    offsetY: by,
    width: bw,
    height: bh,
  };
}

// Reusable scratch canvases for crisp zero-leak isolated compositing
let maskCanvas: HTMLCanvasElement | null = null;
let maskCtx: CanvasRenderingContext2D | null = null;
let partCanvas: HTMLCanvasElement | null = null;
let partCtx: CanvasRenderingContext2D | null = null;
let holeCanvas: HTMLCanvasElement | null = null;
let holeCtx: CanvasRenderingContext2D | null = null;
let fxCanvas: HTMLCanvasElement | null = null;
let fxCtx: CanvasRenderingContext2D | null = null;

function ensureScratch(
  slot: 'mask' | 'part' | 'hole' | 'fx',
  w: number,
  h: number
): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  let c =
    slot === 'mask'
      ? maskCanvas
      : slot === 'part'
      ? partCanvas
      : slot === 'hole'
      ? holeCanvas
      : fxCanvas;
  if (!c) {
    c = document.createElement('canvas');
    if (slot === 'mask') maskCanvas = c;
    else if (slot === 'part') partCanvas = c;
    else if (slot === 'hole') holeCanvas = c;
    else fxCanvas = c;
  }
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
    if (slot === 'mask') maskCtx = null;
    else if (slot === 'part') partCtx = null;
    else if (slot === 'hole') holeCtx = null;
    else fxCtx = null;
  }
  let ctx =
    slot === 'mask'
      ? maskCtx
      : slot === 'part'
      ? partCtx
      : slot === 'hole'
      ? holeCtx
      : fxCtx;
  if (!ctx) {
    ctx = c.getContext('2d');
    if (slot === 'mask') maskCtx = ctx;
    else if (slot === 'part') partCtx = ctx;
    else if (slot === 'hole') holeCtx = ctx;
    else fxCtx = ctx;
  }
  if (!ctx) return null;
  ctx.clearRect(0, 0, w, h);
  return [c, ctx];
}

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  points: Point2D[],
  w: number,
  h: number,
  offsetX = 0,
  offsetY = 0
) {
  if (points.length < 3) return;
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const px = offsetX + points[i].x * w;
    const py = offsetY + points[i].y * h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function buildPartMask(
  w: number,
  h: number,
  part: MotionRegionPart,
  slot: 'mask' | 'hole' = 'mask'
): HTMLCanvasElement | null {
  const res = ensureScratch(slot, w, h);
  if (!res) return null;
  const [canvas, ctx] = res;
  ctx.save();
  if (part.featherPx > 0.25) {
    ctx.filter = `blur(${Math.min(18, part.featherPx * 0.85).toFixed(2)}px)`;
  }
  ctx.fillStyle = '#ffffff';
  drawPolygonPath(ctx, part.points, w, h);
  ctx.fill();
  ctx.restore();
  return canvas;
}

export function computeRegionPinDeformedGrid(
  part: MotionRegionPart,
  width: number,
  height: number,
  phaseRad: number
): DeformedMeshGrid {
  const cols = 18;
  const rows = 18;
  const stride = cols + 1;
  const xs = new Float32Array(stride * (rows + 1));
  const ys = new Float32Array(stride * (rows + 1));

  const dirSign = part.reverse ? -1 : 1;
  const wave = Math.sin(phaseRad) * dirSign;
  const wave2 = Math.cos(phaseRad) * dirSign;
  const amp = Math.max(0, part.amplitude);
  const pivot = getEffectivePartPivot(part);

  const anchors = part.pins.filter((p) => p.role === 'anchor');
  const movers = part.pins.filter((p) => p.role === 'motion');

  let fallbackMover: { x: number; y: number; dx: number; dy: number; r: number } | null = null;
  if (movers.length === 0 && part.points.length >= 3) {
    let farPt = part.points[0];
    let farDist = -1;
    for (const p of part.points) {
      const d = Math.hypot(p.x - pivot.x, p.y - pivot.y);
      if (d > farDist) {
        farDist = d;
        farPt = p;
      }
    }
    const nx = -(farPt.y - pivot.y);
    const ny = farPt.x - pivot.x;
    const nLen = Math.hypot(nx, ny) || 1;
    fallbackMover = {
      x: farPt.x,
      y: farPt.y,
      dx: (nx / nLen) * amp,
      dy: (ny / nLen) * amp,
      r: Math.max(0.28, farDist * 1.15),
    };
  }

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const idx = r * stride + c;
      let ox = 0;
      let oy = 0;

      let anchorLock = 1;
      for (const a of anchors) {
        const d = Math.hypot(u - a.x, v - a.y);
        const rad = Math.max(0.05, a.radius);
        if (d < rad * 0.45) {
          anchorLock = 0;
          break;
        }
        const t = Math.max(0, Math.min(1, (d - rad * 0.45) / (rad * 0.9)));
        const smooth = t * t * (3 - 2 * t);
        if (smooth < anchorLock) anchorLock = smooth;
      }

      if (anchorLock > 0.001) {
        if (movers.length > 0) {
          for (let mi = 0; mi < movers.length; mi++) {
            const m = movers[mi];
            const d = Math.hypot(u - m.x, v - m.y);
            const rad = Math.max(0.08, m.radius);
            if (d >= rad) continue;
            const t = 1 - d / rad;
            const falloff = t * t * (3 - 2 * t);

            let dx = 0;
            let dy = 0;
            if (
              m.offsetX !== undefined &&
              m.offsetY !== undefined &&
              Math.hypot(m.offsetX, m.offsetY) > 1.5
            ) {
              dx = m.offsetX * wave;
              dy = m.offsetY * wave;
            } else {
              const rx = m.x - pivot.x;
              const ry = m.y - pivot.y;
              const rLen = Math.hypot(rx, ry);
              if (rLen > 0.02) {
                const tx = -ry / rLen;
                const ty = rx / rLen;
                const mPhase = phaseRad + mi * 0.7;
                const mw = Math.sin(mPhase) * dirSign;
                const mOut = Math.cos(mPhase) * dirSign;
                dx = tx * amp * mw + (rx / rLen) * amp * 0.28 * mOut;
                dy = ty * amp * mw + (ry / rLen) * amp * 0.28 * mOut;
              } else {
                dx = Math.sin(phaseRad + mi * 0.9) * dirSign * amp * 0.35;
                dy = Math.cos(phaseRad + mi * 0.9) * dirSign * amp;
              }
            }
            ox += dx * falloff;
            oy += dy * falloff;
          }
        } else if (fallbackMover) {
          const d = Math.hypot(u - fallbackMover.x, v - fallbackMover.y);
          if (d < fallbackMover.r) {
            const t = 1 - d / fallbackMover.r;
            const falloff = t * t * (3 - 2 * t);
            ox = fallbackMover.dx * wave * falloff;
            oy = fallbackMover.dy * (wave + 0.15 * wave2) * falloff;
          }
        }
      }

      xs[idx] = u * width + ox * anchorLock;
      ys[idx] = v * height + oy * anchorLock;
    }
  }

  return { cols, rows, xs, ys };
}

function buildPartColorFilter(fx?: RegionPartEffects): string {
  if (!fx) return 'none';
  const parts: string[] = [];
  if (fx.brightness !== undefined && fx.brightness !== 100) {
    parts.push(`brightness(${fx.brightness}%)`);
  }
  if (fx.saturation !== undefined && fx.saturation !== 100) {
    parts.push(`saturate(${fx.saturation}%)`);
  }
  if (fx.hueShift !== undefined && fx.hueShift !== 0) {
    parts.push(`hue-rotate(${fx.hueShift}deg)`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

function applyPartSurfaceEffects(
  pCanvas: HTMLCanvasElement,
  pCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  part: MotionRegionPart,
  loopProgress: number,
  safeDur: number
) {
  const fx = part.effects;
  if (!fx) return;

  // Sweep sheen clipped strictly to the cut part silhouette
  if (fx.sweepEnabled) {
    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;
    for (const p of part.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const cx0 = minX * w;
    const cy0 = minY * h;
    const bw = Math.max(12, (maxX - minX) * w);
    const bh = Math.max(12, (maxY - minY) * h);
    const cycles = Math.max(1, Math.round(fx.sweepSpeed ?? 1));
    const p = (loopProgress * cycles) % 1;
    const sweepPos = cx0 - bw * 0.45 + p * (bw * 1.9);
    const bandW = Math.max(10, bw * 0.28);
    const color = fx.sweepColor || '#fff4c4';

    pCtx.save();
    pCtx.globalCompositeOperation = 'source-atop';
    const g = pCtx.createLinearGradient(
      sweepPos - bandW,
      cy0,
      sweepPos + bandW,
      cy0 + bh * 0.45
    );
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    pCtx.globalAlpha = 0.72 * Math.sin(p * Math.PI);
    pCtx.fillStyle = g;
    pCtx.fillRect(0, 0, w, h);
    pCtx.restore();
  }

  // Rhythmic Flash Gleam strictly clipped to part silhouette
  if (fx.flashEnabled) {
    const cycles = Math.max(1, Math.round((fx.flashSpeed ?? 2) * (safeDur / 3)));
    const wave = Math.max(0, Math.sin(loopProgress * Math.PI * 2 * cycles));
    const pulse = Math.pow(wave, 2.2);
    if (pulse > 0.04) {
      pCtx.save();
      pCtx.globalCompositeOperation = 'source-atop';
      pCtx.globalAlpha = pulse * 0.65;
      pCtx.fillStyle = fx.flashColor || '#ffffff';
      pCtx.fillRect(0, 0, w, h);
      pCtx.restore();
    }
  }

  // Glitch RGB Split strictly on this cut part
  if (fx.glitchEnabled && (fx.glitchIntensity ?? 50) > 2) {
    const amt = ((fx.glitchIntensity ?? 50) / 100) * 10;
    const burst = Math.sin(loopProgress * Math.PI * 8);
    if (Math.abs(burst) > 0.35) {
      const fxRes = ensureScratch('fx', w, h);
      if (fxRes) {
        const [fCanvas, fCtx] = fxRes;
        fCtx.drawImage(pCanvas, 0, 0);
        const shift = burst * amt;
        pCtx.save();
        pCtx.globalCompositeOperation = 'screen';
        pCtx.globalAlpha = 0.55;
        pCtx.drawImage(fCanvas, shift, 0);
        pCtx.globalAlpha = 0.35;
        pCtx.drawImage(fCanvas, -shift * 0.8, shift * 0.2);
        pCtx.restore();
      }
    }
  }
}

function drawPartSparkles(
  ctx: CanvasRenderingContext2D,
  part: MotionRegionPart,
  w: number,
  h: number,
  loopProgress: number
) {
  const fx = part.effects;
  if (!fx?.sparkleEnabled) return;
  const count = Math.max(2, Math.min(12, Math.round(fx.sparkleDensity ?? 5)));
  const color = fx.sparkleColor || '#fff7cc';
  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (const p of part.points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const seed = i * 19.37 + part.points.length * 3.1;
    const u = minX + ((Math.sin(seed * 12.9898) * 43758.5453) % 1 + 1) % 1 * (maxX - minX);
    const v = minY + ((Math.sin(seed * 78.233) * 43758.5453) % 1 + 1) % 1 * (maxY - minY);
    if (!isPointInPolygon({ x: u, y: v }, part.points)) continue;
    const twinkle = Math.pow(
      0.5 + 0.5 * Math.sin(loopProgress * Math.PI * 2 * (1 + (i % 3)) + seed),
      3.5
    );
    if (twinkle < 0.08) continue;
    const sx = u * w;
    const sy = v * h;
    const size = (4 + (i % 3) * 2.8) * twinkle;

    ctx.globalAlpha = twinkle * 0.92;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(sx, sy - size * 1.4);
    ctx.lineTo(sx + size * 0.28, sy - size * 0.28);
    ctx.lineTo(sx + size * 1.4, sy);
    ctx.lineTo(sx + size * 0.28, sy + size * 0.28);
    ctx.lineTo(sx, sy + size * 1.4);
    ctx.lineTo(sx - size * 0.28, sy + size * 0.28);
    ctx.lineTo(sx - size * 1.4, sy);
    ctx.lineTo(sx - size * 0.28, sy - size * 0.28);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Renders an artwork layer with ALL active isolated region-part animations,
 * flipX/flipY mirroring, and per-part effects (Glow, Sweep, Flash, Sparkles, Glitch, Tone)
 * on ONE single layer — ZERO distortion outside the selected polygons!
 */
export function renderLayerWithRegionParts(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  baseSource: HTMLImageElement | HTMLCanvasElement,
  timeSec: number,
  durationSec: number
): boolean {
  const rp = layer.regionParts;
  if (!rp || !rp.enabled) return false;
  const activeParts = rp.parts.filter((p) => !p.hidden && p.closed && p.points.length >= 3);
  if (activeParts.length === 0) return false;

  const w = Math.max(1, Math.round(layer.width));
  const h = Math.max(1, Math.round(layer.height));
  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;

  // Step 1: Draw the intact base frame (optionally punching soft holes for cutSourceHole parts)
  const holes = activeParts.filter((p) => p.cutSourceHole || !p.keepIntactBase);
  if (holes.length === 0) {
    ctx.drawImage(baseSource, 0, 0, layer.width, layer.height);
  } else {
    const baseRes = ensureScratch('hole', w, h);
    if (baseRes) {
      const [baseCanvas, baseCtx] = baseRes;
      baseCtx.drawImage(baseSource, 0, 0, w, h);
      baseCtx.globalCompositeOperation = 'destination-out';
      for (const hp of holes) {
        const mask = buildPartMask(w, h, hp, 'mask');
        if (mask) baseCtx.drawImage(mask, 0, 0, w, h);
      }
      baseCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(baseCanvas, 0, 0, layer.width, layer.height);
    } else {
      ctx.drawImage(baseSource, 0, 0, layer.width, layer.height);
    }
  }

  // Step 2: Render each isolated part strictly clipped by its feathered polygon mask
  for (const part of activeParts) {
    const mask = buildPartMask(w, h, part, 'mask');
    const partRes = ensureScratch('part', w, h);
    if (!mask || !partRes) continue;
    const [pCanvas, pCtx] = partRes;

    pCtx.drawImage(baseSource, 0, 0, w, h);
    pCtx.globalCompositeOperation = 'destination-in';
    pCtx.drawImage(mask, 0, 0, w, h);
    pCtx.globalCompositeOperation = 'source-over';

    // Apply on-surface effects (Sweep, Flash, Glitch) right inside the cut part silhouette
    applyPartSurfaceEffects(pCanvas, pCtx, w, h, part, loopProgress, safeDur);

    const cycles = Math.max(1, Math.round(safeDur * Math.max(0.2, part.speed) * 0.65));
    const phaseRad = loopProgress * Math.PI * 2 * cycles + (part.phase * Math.PI) / 180;
    const dirSign = part.reverse ? -1 : 1;
    const s = Math.sin(phaseRad) * dirSign;
    const c = Math.cos(phaseRad) * dirSign;
    const amp = Math.max(0, part.amplitude);

    const pivot = getEffectivePartPivot(part);
    const px = pivot.x * layer.width;
    const py = pivot.y * layer.height;
    const fx = part.effects;
    const partAlpha = Math.max(0, Math.min(1, fx?.opacity ?? 1));
    const colorFilter = buildPartColorFilter(fx);
    const glowActive = Boolean(fx?.glowEnabled && (fx.glowStrength ?? 65) > 2);

    ctx.save();
    ctx.globalAlpha = partAlpha;
    if (colorFilter !== 'none') {
      ctx.filter = colorFilter;
    }

    if (glowActive) {
      ctx.shadowColor = fx!.glowColor || '#facc15';
      ctx.shadowBlur = Math.max(2, fx!.glowBlur ?? 18) * ((fx!.glowStrength ?? 65) / 65);
    }

    // Apply optional Flip X / Flip Y directly around the part's pivot
    const flipSX = part.flipX ? -1 : 1;
    const flipSY = part.flipY ? -1 : 1;

    if (part.mode === 'pin-wave') {
      const grid = computeRegionPinDeformedGrid(part, layer.width, layer.height, phaseRad);
      ctx.translate(px, py);
      ctx.scale(flipSX, flipSY);
      ctx.translate(-px, -py);
      drawDeformedImageMesh(ctx, pCanvas, grid);
      drawPartSparkles(ctx, part, layer.width, layer.height, loopProgress);
      ctx.restore();
      continue;
    }

    ctx.translate(px, py);
    ctx.scale(flipSX, flipSY);

    if (part.mode === 'flap') {
      const rotRad = (s * Math.min(28, amp * 0.85) * Math.PI) / 180;
      const sx =
        1 +
        (0.5 + 0.5 * s) * Math.min(0.18, amp * 0.0045) -
        Math.abs(s) * Math.min(0.08, amp * 0.0022);
      const sy = 1 + c * Math.min(0.06, amp * 0.002);
      const skewY = s * Math.min(0.16, amp * 0.0048);
      ctx.transform(sx, skewY, 0, sy, 0, 0);
      ctx.rotate(rotRad);
    } else if (part.mode === 'pulse') {
      const scale = 1 + s * Math.min(0.32, amp * 0.0085);
      ctx.scale(scale, scale);
    } else if (part.mode === 'float') {
      const mover = part.pins.find((p) => p.role === 'motion');
      let ux = 0;
      let uy = -1;
      if (mover) {
        const dx = mover.offsetX ?? (mover.x - pivot.x) * layer.width;
        const dy = mover.offsetY ?? (mover.y - pivot.y) * layer.height;
        const len = Math.hypot(dx, dy);
        if (len > 4) {
          ux = dx / len;
          uy = dy / len;
        }
      }
      const dist = s * Math.min(34, amp * 0.85);
      ctx.translate(ux * dist, uy * dist);
    } else if (part.mode === 'sway') {
      const rotRad = (s * Math.min(24, amp * 0.72) * Math.PI) / 180;
      ctx.rotate(rotRad);
    } else if (part.mode === 'rotate') {
      const rotRad = (s * Math.min(36, amp * 1.15) * Math.PI) / 180;
      ctx.rotate(rotRad);
    }

    ctx.translate(-px, -py);
    ctx.drawImage(pCanvas, 0, 0, layer.width, layer.height);

    // Extra additive glow reinforcement for vivid luminous gems
    if (glowActive && (fx!.glowStrength ?? 65) > 35) {
      ctx.save();
      ctx.filter = 'none';
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.45, ((fx!.glowStrength ?? 65) / 100) * 0.42);
      ctx.drawImage(pCanvas, 0, 0, layer.width, layer.height);
      ctx.restore();
    }

    if (part.mode === 'pulse' && s > 0.15) {
      ctx.save();
      ctx.filter = 'none';
      ctx.shadowBlur = 0;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.38, s * 0.24 * Math.min(1.5, amp / 12));
      ctx.drawImage(pCanvas, 0, 0, layer.width, layer.height);
      ctx.restore();
    }

    // Sparkles travel cleanly in lockstep with the cut part!
    ctx.shadowBlur = 0;
    ctx.filter = 'none';
    drawPartSparkles(ctx, part, layer.width, layer.height, loopProgress);

    ctx.restore();
  }

  return true;
}

export function drawRegionPartsOverlays(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  tool: CanvasToolMode,
  invScale: number,
  draftPoints?: Point2D[] | null
) {
  const rp = layer.regionParts;
  const isRegionTool =
    tool === 'region-draw' || tool === 'region-smart' || tool === 'region-pin';
  const shouldShow =
    Boolean(rp && (rp.showGuides || isRegionTool)) || (draftPoints && draftPoints.length > 0);
  if (!shouldShow) return;

  const w = layer.width;
  const h = layer.height;

  if (rp) {
    for (const part of rp.parts) {
      if (part.hidden || part.points.length === 0) continue;
      const isActive = part.id === rp.activePartId;
      ctx.save();

      drawPolygonPath(ctx, part.points, w, h);
      if (part.closed && part.points.length >= 3) {
        ctx.fillStyle = isActive ? `${part.color}22` : `${part.color}10`;
        ctx.fill();
      }
      ctx.strokeStyle = part.color;
      ctx.lineWidth = (isActive ? 2.4 : 1.5) * invScale;
      ctx.setLineDash(isActive ? [6 * invScale, 4 * invScale] : [4 * invScale, 4 * invScale]);
      ctx.stroke();
      ctx.setLineDash([]);

      if (isActive) {
        const nodeStep = part.points.length > 26 ? 2 : 1;
        for (let i = 0; i < part.points.length; i += nodeStep) {
          const pt = part.points[i];
          ctx.beginPath();
          ctx.arc(pt.x * w, pt.y * h, 4.0 * invScale, 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.fill();
          ctx.strokeStyle = part.color;
          ctx.lineWidth = 1.8 * invScale;
          ctx.stroke();
        }
      }

      // Effective pivot / hinge marker (⊕)
      const pivot = getEffectivePartPivot(part);
      const px = pivot.x * w;
      const py = pivot.y * h;
      ctx.beginPath();
      ctx.arc(px, py, 7.5 * invScale, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2 * invScale;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px - 4.5 * invScale, py);
      ctx.lineTo(px + 4.5 * invScale, py);
      ctx.moveTo(px, py - 4.5 * invScale);
      ctx.lineTo(px, py + 4.5 * invScale);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.5 * invScale;
      ctx.stroke();

      for (const pin of part.pins) {
        const x = pin.x * w;
        const y = pin.y * h;
        const isAnchor = pin.role === 'anchor';
        const pinColor = isAnchor ? '#f59e0b' : '#22d3ee';

        if (isActive && (tool === 'region-pin' || part.mode === 'pin-wave')) {
          ctx.beginPath();
          ctx.arc(x, y, pin.radius * Math.min(w, h) * 0.55, 0, Math.PI * 2);
          ctx.strokeStyle = `${pinColor}45`;
          ctx.lineWidth = 1.1 * invScale;
          ctx.setLineDash([3 * invScale, 3 * invScale]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.beginPath();
        ctx.arc(x, y, (isActive ? 6.4 : 4.8) * invScale, 0, Math.PI * 2);
        ctx.fillStyle = pinColor;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8 * invScale;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(x, y, 2 * invScale, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
      }

      ctx.restore();
    }
  }

  // Smooth translucent green live lasso stroke while drawing
  if (draftPoints && draftPoints.length > 0) {
    ctx.save();
    ctx.beginPath();
    draftPoints.forEach((pt, i) => {
      const px = pt.x * w;
      const py = pt.y * h;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    if (draftPoints.length >= 3) {
      ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
      ctx.fill();
    }
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 3 * invScale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (draftPoints.length >= 2) {
      const first = draftPoints[0];
      const last = draftPoints[draftPoints.length - 1];
      ctx.beginPath();
      ctx.moveTo(last.x * w, last.y * h);
      ctx.lineTo(first.x * w, first.y * h);
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.65)';
      ctx.lineWidth = 1.6 * invScale;
      ctx.setLineDash([4 * invScale, 4 * invScale]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.beginPath();
    ctx.arc(draftPoints[0].x * w, draftPoints[0].y * h, 6.5 * invScale, 0, Math.PI * 2);
    ctx.fillStyle = '#22c55e';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2 * invScale;
    ctx.stroke();
    ctx.restore();
  }
}

export function findRegionPartAtPoint(
  layer: EditorLayer,
  normPt: Point2D
): MotionRegionPart | null {
  const rp = layer.regionParts;
  if (!rp) return null;
  for (let i = rp.parts.length - 1; i >= 0; i--) {
    const p = rp.parts[i];
    if (!p.hidden && p.closed && isPointInPolygon(normPt, p.points)) return p;
  }
  return null;
}

export function createRegionPin(normPt: Point2D, role: RegionMotionPin['role']): RegionMotionPin {
  return {
    id: `rpin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    x: normPt.x,
    y: normPt.y,
    role,
    radius: role === 'anchor' ? 0.14 : 0.28,
  };
}
