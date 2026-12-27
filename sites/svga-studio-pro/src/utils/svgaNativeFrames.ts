import type { EditorLayer, SvgaNativeFrame } from '../types/svga';
import { mulMat2D, type Mat2D } from './svgaEncoder';

/**
 * Evaluates the exact native SVGA frame at `timeSec` for an imported SVGA sprite layer.
 * Preserves authentic frame index timing, fade-in/out alpha, exact affine matrix, and clipPath.
 */
export function sampleSvgaNativeFrame(
  layer: EditorLayer,
  timeSec: number,
  durationSec: number
): SvgaNativeFrame | null {
  const frames = layer.svgaSourceFrames;
  if (!frames || frames.length === 0) return null;
  const safeDur = Math.max(0.05, durationSec);
  const loopProgress = ((timeSec % safeDur) + safeDur) % safeDur / safeDur;
  const idx = Math.min(frames.length - 1, Math.floor(loopProgress * frames.length));
  const fr = frames[idx];
  if (!fr || fr.alpha <= 0.0005) return null;
  return fr;
}

/**
 * Evaluates the exact native SVGA frame by integer frame index (for exact 1:1 re-export).
 */
export function sampleSvgaNativeFrameByIndex(
  layer: EditorLayer,
  frameIndex: number,
  totalFrames: number
): SvgaNativeFrame | null {
  const frames = layer.svgaSourceFrames;
  if (!frames || frames.length === 0) return null;
  const safeTotal = Math.max(1, totalFrames);
  const idx =
    frames.length === safeTotal
      ? ((frameIndex % frames.length) + frames.length) % frames.length
      : Math.min(frames.length - 1, Math.floor((((frameIndex % safeTotal) + safeTotal) % safeTotal) / safeTotal * frames.length));
  const fr = frames[idx];
  if (!fr || fr.alpha <= 0.0005) return null;
  return fr;
}

function transformSvgPathLinear(clipPath: string, mat: Mat2D): string {
  // Fast safe affine rewrite for simple M/L/Z polygonal SVGA clipPaths.
  if (!clipPath || !/^[MLZmlz0-9.,\s+\-]+$/.test(clipPath)) return clipPath;
  const tokens = clipPath.match(/[MLZmlz]|-?\d*\.?\d+/g);
  if (!tokens) return clipPath;
  const out: string[] = [];
  let cmd = '';
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/[MLZmlz]/.test(t)) {
      cmd = t;
      out.push(t);
      continue;
    }
    if ((cmd === 'M' || cmd === 'L') && i + 1 < tokens.length && !/[MLZmlz]/.test(tokens[i + 1])) {
      const px = parseFloat(t);
      const py = parseFloat(tokens[i + 1]);
      if (Number.isFinite(px) && Number.isFinite(py)) {
        const nx = (mat.a * px + mat.c * py + mat.tx).toFixed(1);
        const ny = (mat.b * px + mat.d * py + mat.ty).toFixed(1);
        out.push(nx, ny);
        i++;
        continue;
      }
    }
    out.push(t);
  }
  return out.join(' ');
}

export interface EvaluatedNativeDelta {
  alpha: number;
  x: number;
  y: number;
  width: number;
  height: number;
  mat: Mat2D;
  clipPath?: string;
}

/**
 * Composes an imported SVGA sprite's exact native frame with any user edits
 * (drag offset, resize, rotation, flip, opacity, or basic animation motion).
 * When untouched, returns the EXACT original frame matrix and alpha with zero drift.
 */
export function computeSvgaNativeFrameWithDelta(
  layer: EditorLayer,
  baseFrame: SvgaNativeFrame,
  anim: {
    tx: number;
    ty: number;
    scaleX: number;
    scaleY: number;
    skewXDeg: number;
    skewYDeg: number;
    rotationDeg: number;
    opacity: number;
  }
): EvaluatedNativeDelta {
  const pose = layer.svgaBasePose;
  const baseMat: Mat2D = {
    a: baseFrame.a,
    b: baseFrame.b,
    c: baseFrame.c,
    d: baseFrame.d,
    tx: baseFrame.tx,
    ty: baseFrame.ty,
  };

  if (!pose) {
    return {
      alpha: Math.max(0, Math.min(1, baseFrame.alpha * anim.opacity)),
      x: baseFrame.x,
      y: baseFrame.y,
      width: baseFrame.width,
      height: baseFrame.height,
      mat: baseMat,
      clipPath: baseFrame.clipPath,
    };
  }

  const baseCx = pose.x + pose.width * 0.5;
  const baseCy = pose.y + pose.height * 0.5;
  const curCx = anim.tx + layer.width * 0.5;
  const curCy = anim.ty + layer.height * 0.5;
  const dTx = curCx - baseCx;
  const dTy = curCy - baseCy;
  const dRotDeg = anim.rotationDeg - pose.rotation;
  const sx = (layer.width / Math.max(1, pose.width)) * anim.scaleX;
  const sy = (layer.height / Math.max(1, pose.height)) * anim.scaleY;
  const flipDeltaX = layer.flipX !== pose.flipX;
  const flipDeltaY = layer.flipY !== pose.flipY;
  const opRatio = pose.opacity > 0.001 ? anim.opacity / pose.opacity : anim.opacity;
  const finalAlpha = Math.max(0, Math.min(1, baseFrame.alpha * opRatio));

  const isUntouched =
    Math.abs(dTx) < 0.01 &&
    Math.abs(dTy) < 0.01 &&
    Math.abs(dRotDeg) < 0.01 &&
    Math.abs(sx - 1) < 0.001 &&
    Math.abs(sy - 1) < 0.001 &&
    Math.abs(anim.skewXDeg) < 0.01 &&
    Math.abs(anim.skewYDeg) < 0.01 &&
    !flipDeltaX &&
    !flipDeltaY;

  if (isUntouched) {
    return {
      alpha: finalAlpha,
      x: baseFrame.x,
      y: baseFrame.y,
      width: baseFrame.width,
      height: baseFrame.height,
      mat: baseMat,
      clipPath: baseFrame.clipPath,
    };
  }

  // Delta = T(curCx, curCy) * R(dRot) * Skew * S(flip*sx, flip*sy) * T(-baseCx, -baseCy)
  const rad = (dRotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  let delta: Mat2D = { a: cos, b: sin, c: -sin, d: cos, tx: curCx, ty: curCy };
  if (anim.skewXDeg !== 0 || anim.skewYDeg !== 0) {
    delta = mulMat2D(delta, {
      a: 1,
      b: Math.tan((anim.skewYDeg * Math.PI) / 180),
      c: Math.tan((anim.skewXDeg * Math.PI) / 180),
      d: 1,
      tx: 0,
      ty: 0,
    });
  }
  delta = mulMat2D(delta, {
    a: flipDeltaX ? -sx : sx,
    b: 0,
    c: 0,
    d: flipDeltaY ? -sy : sy,
    tx: 0,
    ty: 0,
  });
  delta = mulMat2D(delta, { a: 1, b: 0, c: 0, d: 1, tx: -baseCx, ty: -baseCy });

  return {
    alpha: finalAlpha,
    x: baseFrame.x,
    y: baseFrame.y,
    width: baseFrame.width,
    height: baseFrame.height,
    mat: mulMat2D(delta, baseMat),
    clipPath: baseFrame.clipPath ? transformSvgPathLinear(baseFrame.clipPath, delta) : undefined,
  };
}
