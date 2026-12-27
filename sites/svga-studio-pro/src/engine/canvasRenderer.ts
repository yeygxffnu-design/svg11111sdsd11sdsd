import type {
  CanvasToolMode,
  EditorLayer,
  ParticleConfig,
  Point2D,
  SequenceLibraryItem,
  SweepLightConfig,
  TyndallLightConfig,
} from '../types/svga';
import { evaluateWorldTransform, mulberry32, sampleGuidePath } from '../utils/math';
import { computeSvgaNativeFrameWithDelta, sampleSvgaNativeFrame } from '../utils/svgaNativeFrames';
import {
  applyWaveDisplacementToGrid,
  computeDeformedMeshGrid,
  computeWaveDeformedMeshGrid,
  drawDeformedImageMesh,
  drawLightningChannels,
  drawSkeletonWeightOverlay,
  evaluateAnimatedJoints,
  type DeformedMeshGrid,
} from './meshDeformEngine';
import {
  drawFlameHeatwaveDistortion,
  drawFlamePathEffects,
  drawFlamePathOverlays,
  drawFlashEffect,
  drawGlitchEffect,
  hasActiveFlameEffects,
  hasActiveHeatwave,
  type FlamePlacementFilter,
} from './flamePathEngine';
import { hasActiveFxMotion, renderFxMotionLayer } from './fxMotionEngine';
import {
  drawRegionPartsOverlays,
  hasActiveRegionParts,
  renderLayerWithRegionParts,
} from './regionPartsEngine';

export interface RenderOptions {
  layers: EditorLayer[];
  canvasWidth: number;
  canvasHeight: number;
  timeSec: number;
  durationSec: number;
  selectedLayerId: string | null;
  showOverlays: boolean;
  isDrawingPath: boolean;
  isPickingAnchor: boolean;
  isPickingLight: boolean;
  canvasTool?: CanvasToolMode;
  lightningDraftStart?: Point2D | null;
  regionDraftPoints?: Point2D[] | null;
  imageCache: Map<string, HTMLImageElement>;
  sequenceLibrary: SequenceLibraryItem[];
  frozenLayerId?: string | null;
  snapGuides?: { vCenter?: boolean; hCenter?: boolean } | null;
}

let scratchCanvasA: HTMLCanvasElement | null = null;
let scratchCanvasB: HTMLCanvasElement | null = null;

function getScratch(slot: 'A' | 'B', w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const existing = slot === 'A' ? scratchCanvasA : scratchCanvasB;
  const c = existing ?? document.createElement('canvas');
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  if (slot === 'A') scratchCanvasA = c;
  else scratchCanvasB = c;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  return [c, ctx];
}

function drawSparkleGlyph(
  ctx: CanvasRenderingContext2D,
  shape: ParticleConfig['shape'],
  x: number,
  y: number,
  size: number,
  color: string,
  alpha: number,
  rot: number
) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = Math.min(1, Math.max(0, alpha));

  if (shape === 'dot') {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.4, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'bubble') {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, size * 0.18);
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.75, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(-size * 0.25, -size * 0.25, size * 0.18, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'star') {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? size : size * 0.42;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (shape === 'snowflake') {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, size * 0.16);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size);
      ctx.stroke();
    }
  } else if (shape === 'heart') {
    const s = size * 0.55;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, s);
    ctx.bezierCurveTo(-s * 1.6, 0, -s * 1.4, -s * 1.2, 0, -s * 0.35);
    ctx.bezierCurveTo(s * 1.4, -s * 1.2, s * 1.6, 0, 0, s);
    ctx.fill();
  } else {
    // 'sparkle' - crisp 4-point diamond flare
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.1);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, size * 1.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? size * 1.25 : size * 0.22;
      const a = (i * Math.PI) / 4;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function computeSweepTiming(
  sweep: SweepLightConfig,
  timeSec: number,
  durationSec: number
): { active: boolean; rawP: number; easedP: number; edgeFade: number } {
  if (!sweep.enabled) {
    return { active: false, rawP: 0, easedP: 0, edgeFade: 0 };
  }
  const safeDur = Math.max(0.2, durationSec);
  const cyclesPerLoop = Math.max(1, Math.round(Math.abs(sweep.speed)));
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const rawPhase = (loopProgress * cyclesPerLoop) % 1;
  const intervalFactor = Math.max(0.24, Math.min(0.96, 1 - (sweep.interval - 20) / 210));
  const durFactor = Math.max(0.25, Math.min(1.0, 0.35 + Math.max(0.05, Math.min(1.0, sweep.duration)) * 0.65));
  const activeRatio = Math.max(0.18, Math.min(0.96, intervalFactor * durFactor));
  if (rawPhase > activeRatio) {
    return { active: false, rawP: 0, easedP: 0, edgeFade: 0 };
  }
  const rawP = rawPhase / activeRatio; // 0 -> 1
  // Smooth metallic S-curve acceleration (65% sine-eased + 35% linear) for luxury gleam motion
  const sineEase = 0.5 - 0.5 * Math.cos(rawP * Math.PI);
  const eased = sineEase * 0.65 + rawP * 0.35;
  const easedP = sweep.reverse ? 1 - eased : eased;
  // Silky fade-in and fade-out at sweep entry/exit (zero hard pop)
  const edgeFade = Math.pow(Math.max(0, Math.sin(rawP * Math.PI)), 0.42);
  return { active: true, rawP, easedP, edgeFade };
}

export function isSweepActiveAtTime(
  sweep: SweepLightConfig,
  timeSec: number,
  durationSec: number
): boolean {
  return computeSweepTiming(sweep, timeSec, durationSec).active;
}

export interface StaticSweepSprite {
  canvas: HTMLCanvasElement;
  logicalW: number;
  logicalH: number;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '#ffffff').trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  } else if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return [255, 240, 196];
}

/**
 * Populates a CanvasGradient with a 25-stop C-infinity smooth GGX metallic specular bell curve.
 * Guarantees zero banding, zero hard edges, zero detached stripes, and pure color-matched rgba(r,g,b,0) fadeout.
 */
function populateSmoothMetallicStops(
  grad: CanvasGradient,
  colorHex: string,
  feather: number,
  peakAlpha: number,
  crispCrest: boolean
) {
  const [cr, cg, cb] = parseHexRgb(colorHex);
  const f = Math.max(0.08, Math.min(1, feather));
  const wideK = 2.1 + (1 - f) * 1.9;
  const coreK = (crispCrest ? 14.5 : 6.8) + (1 - f) * (crispCrest ? 10.0 : 6.5);
  const steps = 28;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0..1
    const u = t * 2 - 1; // -1..1
    const u2 = u * u;
    // Smooth window guarantees exact 0.0 alpha and zero derivative at edges (no rectangular clipping edge!)
    const win = Math.pow(Math.max(0, 1 - u2), 1.8);
    const lobeWide = Math.exp(-u2 * wideK);
    const lobeCore = Math.exp(-u2 * coreK);
    const energy = win * (0.54 * lobeWide + 0.46 * lobeCore);
    const alpha = Math.max(0, Math.min(1, energy * peakAlpha));
    // Smoothly shift color temperature from rich saturated sweep.color at shoulders to luminous silk-white at crest
    const hotMix = Math.pow(lobeCore, crispCrest ? 0.78 : 1.0) * (crispCrest ? 0.85 : 0.68);
    const r = Math.round(cr + (255 - cr) * hotMix);
    const g = Math.round(cg + (255 - cg) * hotMix);
    const b = Math.round(cb + (255 - cb) * hotMix);
    grad.addColorStop(t, `rgba(${r},${g},${b},${alpha.toFixed(4)})`);
  }
}

/**
 * Renders ONE single compact static sweep light-beam/arc/ring/vortex texture (zero per-frame baking!)
 * identical to professional ultra-lightweight SVGA 2.0 flare assets (e.g. single light strip moved by Transform).
 */
export function renderStaticSweepBeamTexture(
  sweep: SweepLightConfig,
  layerW: number,
  layerH: number,
  scaleFactor = 0.6
): StaticSweepSprite {
  const diag = Math.hypot(layerW, layerH);
  const bandW = Math.max(10, (sweep.width / 100) * Math.max(layerW, layerH) * 0.42);
  const feather = Math.max(0.08, sweep.feather / 100);

  let logicalW = Math.max(32, Math.ceil(bandW * (2.6 + feather * 1.1)));
  let logicalH = Math.max(32, Math.ceil(diag * 1.15));

  if (sweep.shape === 'circle' || sweep.shape === 'vortex') {
    const sz = Math.max(48, Math.ceil(diag * 1.1));
    logicalW = sz;
    logicalH = sz;
  } else if (sweep.shape === 'arc') {
    logicalW = Math.max(40, Math.ceil(bandW * 3.0 + Math.max(layerW, layerH) * 0.28));
    logicalH = Math.max(48, Math.ceil(diag * 1.15));
  }

  const texW = Math.max(24, Math.min(512, Math.round(logicalW * scaleFactor)));
  const texH = Math.max(24, Math.min(512, Math.round(logicalH * scaleFactor)));
  const canvas = document.createElement('canvas');
  canvas.width = texW;
  canvas.height = texH;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(texW / logicalW, texH / logicalH);

  const cx = logicalW / 2;
  const cy = logicalH / 2;

  if (sweep.shape === 'circle') {
    const r = logicalW * 0.36;
    const halfSpan = bandW * (0.85 + feather * 0.45);
    const g = ctx.createRadialGradient(cx, cy, Math.max(0, r - halfSpan), cx, cy, r + halfSpan);
    populateSmoothMetallicStops(g, sweep.color, feather, 0.9, sweep.rimGleam1px);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, logicalW, logicalH);
  } else if (sweep.shape === 'vortex') {
    ctx.save();
    ctx.translate(cx, cy);
    const armHalf = bandW * (0.7 + feather * 0.4);
    for (let arm = 0; arm < 3; arm++) {
      ctx.rotate((Math.PI * 2) / 3);
      const g = ctx.createLinearGradient(0, -armHalf, 0, armHalf);
      populateSmoothMetallicStops(g, sweep.color, feather, 0.82, sweep.rimGleam1px);
      ctx.fillStyle = g;
      ctx.fillRect(0, -armHalf, logicalW * 0.48, armHalf * 2);
    }
    ctx.restore();
  } else if (sweep.shape === 'arc') {
    const arcRadius = Math.max(layerW, layerH) * 0.88;
    const halfSpan = bandW * (0.95 + feather * 0.55);
    const ax = cx - arcRadius;
    const g = ctx.createRadialGradient(ax, cy, Math.max(1, arcRadius - halfSpan), ax, cy, arcRadius + halfSpan);
    populateSmoothMetallicStops(g, sweep.color, feather, 0.9, sweep.rimGleam1px);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, logicalW, logicalH);
  } else {
    const g = ctx.createLinearGradient(0, 0, logicalW, 0);
    populateSmoothMetallicStops(g, sweep.color, feather, 0.92, sweep.rimGleam1px);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, logicalW, logicalH);
  }

  return { canvas, logicalW, logicalH };
}

export interface SweepFrameMotion {
  active: boolean;
  localOffsetX: number;
  localOffsetY: number;
  localRotationRad: number;
  localScale: number;
  alpha: number;
}

/**
 * Evaluates pure affine motion of the 1 single sweep light sprite in layer-local space (zero frame baking!).
 */
export function evaluateSweepMotionAtTime(
  sweep: SweepLightConfig,
  layerW: number,
  layerH: number,
  timeSec: number,
  durationSec: number
): SweepFrameMotion {
  const timing = computeSweepTiming(sweep, timeSec, durationSec);
  if (!timing.active) {
    return { active: false, localOffsetX: 0, localOffsetY: 0, localRotationRad: 0, localScale: 1, alpha: 0 };
  }

  const { rawP, easedP: p, edgeFade } = timing;
  const rad = (sweep.angle * Math.PI) / 180;
  const diag = Math.hypot(layerW, layerH);
  const baseAlpha = Math.min(1, (sweep.brighten ? 0.94 : 0.74) * sweep.hardness) * edgeFade;

  if (sweep.shape === 'circle') {
    const scale = 0.1 + p * 1.22;
    return {
      active: true,
      localOffsetX: 0,
      localOffsetY: 0,
      localRotationRad: 0,
      localScale: scale,
      alpha: Math.min(1, baseAlpha * Math.sin(rawP * Math.PI)),
    };
  }

  if (sweep.shape === 'vortex') {
    return {
      active: true,
      localOffsetX: 0,
      localOffsetY: 0,
      localRotationRad: p * Math.PI * 2 + rad,
      localScale: 1,
      alpha: baseAlpha * 0.85,
    };
  }

  const travel = (p * 2 - 1) * (diag * 0.68);
  return {
    active: true,
    localOffsetX: Math.cos(rad) * travel,
    localOffsetY: Math.sin(rad) * travel,
    localRotationRad: rad,
    localScale: 1,
    alpha: baseAlpha,
  };
}

/**
 * Studio-grade seamless GGX metallic Sweep Light shader:
 * Single continuous 25-stop optical specular gradient (zero hard lines, zero detached stripes,
 * zero Mach banding, pure color-matched fadeout) with optional beam-locked diamond micro-glints.
 */
function drawSweepLightOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sweep: SweepLightConfig,
  timeSec: number,
  durationSec: number
) {
  const timing = computeSweepTiming(sweep, timeSec, durationSec);
  if (!timing.active) return;

  const { rawP, easedP: p, edgeFade } = timing;
  const bandW = Math.max(10, (sweep.width / 100) * Math.max(w, h) * 0.42);
  const feather = Math.max(0.08, Math.min(1, sweep.feather / 100));
  const rad = (sweep.angle * Math.PI) / 180;
  const diag = Math.hypot(w, h);
  const peakAlpha = Math.min(0.96, (sweep.brighten ? 0.92 : 0.72) * sweep.hardness * edgeFade);
  const travel = (p * 2 - 1) * (diag * 0.72);

  const drawSmoothBeam = (beamTravel: number, scaleWidth: number, alphaScale: number) => {
    const halfSpan = Math.max(8, bandW * scaleWidth * (1.05 + feather * 0.75));
    const g = ctx.createLinearGradient(beamTravel - halfSpan, 0, beamTravel + halfSpan, 0);
    populateSmoothMetallicStops(g, sweep.color, feather, peakAlpha * alphaScale, sweep.rimGleam1px);
    ctx.fillStyle = g;
    ctx.fillRect(beamTravel - halfSpan, -diag * 1.4, halfSpan * 2, diag * 2.8);
  };

  ctx.save();
  ctx.translate(w / 2, h / 2);

  if (sweep.shape === 'circle') {
    const maxR = diag * 0.68;
    const r = Math.max(2, p * maxR);
    const halfSpan = bandW * (0.9 + feather * 0.6);
    const outerR = r + halfSpan;
    const innerR = Math.max(0, r - halfSpan);
    const g = ctx.createRadialGradient(0, 0, innerR, 0, 0, outerR);
    populateSmoothMetallicStops(g, sweep.color, feather, peakAlpha * Math.sin(rawP * Math.PI), sweep.rimGleam1px);
    ctx.fillStyle = g;
    ctx.fillRect(-diag, -diag, diag * 2, diag * 2);
  } else if (sweep.shape === 'vortex') {
    ctx.rotate(p * Math.PI * 2 + rad);
    const armHalf = bandW * (0.85 + feather * 0.55);
    for (let arm = 0; arm < 3; arm++) {
      ctx.rotate((Math.PI * 2) / 3);
      const g = ctx.createLinearGradient(0, -armHalf, 0, armHalf);
      populateSmoothMetallicStops(g, sweep.color, feather, peakAlpha * 0.85, sweep.rimGleam1px);
      ctx.fillStyle = g;
      ctx.fillRect(0, -armHalf, diag * 0.85, armHalf * 2);
    }
  } else if (sweep.shape === 'arc') {
    ctx.rotate(rad);
    const arcRadius = Math.max(w, h) * 0.96;
    const cxArc = travel - arcRadius;
    const halfSpan = bandW * (1.05 + feather * 0.72);
    const innerR = Math.max(1, arcRadius - halfSpan);
    const outerR = arcRadius + halfSpan;
    // Pure continuous curved radial GGX band — zero stepped stroke rings, zero hard edges!
    const g = ctx.createRadialGradient(cxArc, 0, innerR, cxArc, 0, outerR);
    populateSmoothMetallicStops(g, sweep.color, feather, peakAlpha, sweep.rimGleam1px);
    ctx.fillStyle = g;
    ctx.fillRect(-diag * 1.4, -diag * 1.4, diag * 2.8, diag * 2.8);
  } else {
    // 'line' or 'custom'
    ctx.rotate(rad);
    drawSmoothBeam(travel, 1.0, 1.0);

    if (sweep.fourAngle) {
      ctx.save();
      ctx.rotate(Math.PI / 2);
      drawSmoothBeam(travel * 0.85, 0.76, 0.52);
      ctx.restore();
    }
  }

  // Optional beam-locked twinkling diamond micro-glints (only when user enables sparkleGrain)
  if (sweep.sparkleGrain) {
    const rng = mulberry32(9317);
    const isLinear = sweep.shape === 'line' || sweep.shape === 'custom' || sweep.shape === 'arc';
    const glintCount = 8;
    for (let i = 0; i < glintCount; i++) {
      const along = (rng() - 0.5) * diag * 0.72;
      const jitter = (rng() - 0.5) * bandW * 0.45;
      const twinklePhase = rawP * Math.PI * 3 + rng() * Math.PI * 2;
      const twinkle = Math.pow(0.5 + 0.5 * Math.sin(twinklePhase), 1.6) * edgeFade;
      const sz = (2.4 + rng() * 4.0) * (0.65 + 0.35 * twinkle);
      if (isLinear) {
        drawSparkleGlyph(ctx, 'sparkle', travel + jitter, along, sz, '#ffffff', twinkle * 0.92, rawP * 0.8);
      } else {
        const a = rng() * Math.PI * 2;
        const rr = Math.max(6, p * diag * 0.55 + jitter);
        drawSparkleGlyph(
          ctx,
          'sparkle',
          Math.cos(a) * rr,
          Math.sin(a) * rr,
          sz,
          '#ffffff',
          twinkle * 0.92,
          rawP * 0.8
        );
      }
    }
  }

  ctx.restore();
}

function drawOuterGlow(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  layer: EditorLayer,
  timeSec: number,
  durationSec = 3.0,
  deformedGrid?: DeformedMeshGrid | null
) {
  const glow = layer.glow;
  if (!glow.enabled) return;

  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const flickerCycles = Math.max(1, Math.round(safeDur * Math.max(0.2, glow.flickerSpeed) * 0.5));
  const flicker = glow.dynamicFlicker
    ? 0.78 + Math.sin(loopProgress * Math.PI * 2 * flickerCycles) * 0.22
    : 1.0;

  ctx.save();
  ctx.globalCompositeOperation = glow.blendMode === 'lighter' ? 'lighter' : 'screen';

  // Fast radial aura halo + single crisp contour glow pass
  const cx = w / 2;
  const cy = h / 2;
  const auraR = Math.max(w, h) * 0.56 + glow.haloWidth * 2.5;
  const auraGrad = ctx.createRadialGradient(cx, cy, auraR * 0.25, cx, cy, auraR);
  auraGrad.addColorStop(0, `${glow.primaryColor}66`);
  auraGrad.addColorStop(0.55, `${glow.colorMode === 'gradient' ? glow.secondaryColor : glow.primaryColor}33`);
  auraGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = Math.min(0.9, 0.55 * glow.intensity * flicker);
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Single silhouette inner/rim brighten pass — rendered to offscreen source-over canvas first when deformed
  // so additive/screen blending NEVER creates bright triangle-mesh wireframe seam lines!
  ctx.save();
  ctx.globalAlpha = Math.min(0.55, 0.24 * glow.intensity * flicker);
  if (deformedGrid) {
    const pad = Math.ceil(Math.max(w, h) * 0.22);
    const [scA, sCtxA] = getScratch('A', Math.max(1, Math.round(w)) + pad * 2, Math.max(1, Math.round(h)) + pad * 2);
    sCtxA.save();
    sCtxA.translate(pad, pad);
    drawDeformedImageMesh(sCtxA, img, deformedGrid);
    sCtxA.restore();
    ctx.drawImage(scA, -pad, -pad);
  } else {
    ctx.drawImage(img, -1, -1, w + 2, h + 2);
  }
  ctx.restore();

  // Radial light rays emanating from layer center
  if (glow.rayCount > 0 && glow.rayLength > 0) {
    const baseR = Math.min(w, h) * 0.42 + glow.startOffset;
    const maxLen = Math.max(w, h) * (glow.rayLength / 100) * 0.55;
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < glow.rayCount; i++) {
      const raySpinCycles = Math.max(1, Math.round(glow.flickerSpeed));
      const angle = (i / glow.rayCount) * Math.PI * 2 + loopProgress * Math.PI * 2 * (1 / Math.max(1, glow.rayCount)) * raySpinCycles;
      const pulse = 0.65 + Math.sin(loopProgress * Math.PI * 2 * flickerCycles + i * 1.7) * 0.35;
      const len = maxLen * pulse;
      const g = ctx.createLinearGradient(
        Math.cos(angle) * baseR,
        Math.sin(angle) * baseR,
        Math.cos(angle) * (baseR + len),
        Math.sin(angle) * (baseR + len)
      );
      g.addColorStop(0, glow.primaryColor);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = Math.max(1.2, glow.haloWidth * 0.48);
      ctx.globalAlpha = Math.min(0.85, 0.48 * glow.intensity * flicker);
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * baseR, Math.sin(angle) * baseR);
      ctx.lineTo(Math.cos(angle) * (baseR + len), Math.sin(angle) * (baseR + len));
      ctx.stroke();
    }
    ctx.restore();
  }

  // Orbiting glow dust specks around silhouette (100% seamless loop periodicity)
  if (glow.haloCount > 0 && glow.spotRange > 0) {
    const count = Math.min(20, Math.max(4, Math.round(glow.haloCount / 3)));
    const rng = mulberry32(4119);
    const rBase = Math.min(w, h) * 0.46;
    for (let i = 0; i < count; i++) {
      const baseA = rng() * Math.PI * 2;
      const dustCycles = Math.max(1, Math.round((0.5 + rng() * 0.8) * glow.particleSpeed));
      const life = (loopProgress * dustCycles + rng()) % 1;
      const a = baseA + life * 0.6;
      const rad = rBase + life * (glow.spotRange * 1.1) * (0.5 + rng() * 0.8);
      const alpha = Math.sin(life * Math.PI) * 0.85 * flicker;
      drawSparkleGlyph(
        ctx,
        'sparkle',
        cx + Math.cos(a) * rad,
        cy + Math.sin(a) * rad,
        2.5 * glow.particleSize,
        glow.primaryColor,
        alpha,
        0
      );
    }
  }

  ctx.restore();
}

function drawTyndallLightLayer(
  ctx: CanvasRenderingContext2D,
  light: TyndallLightConfig,
  canvasWidth: number,
  canvasHeight: number,
  timeSec: number,
  opacity: number,
  durationSec = 3.0
) {
  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const swayCycles = Math.max(1, Math.round(safeDur * 0.4 * Math.max(0.2, light.dynamicSpeed)));
  const shimmerCycles = Math.max(1, Math.round(safeDur * 0.7 * Math.max(0.2, light.dynamicSpeed)));

  const ox = (light.originX / 100) * canvasWidth;
  const oy = (light.originY / 100) * canvasHeight;
  const sway = light.dynamicEnabled
    ? Math.sin(loopProgress * Math.PI * 2 * swayCycles) * light.swayAmplitude
    : 0;
  const baseDirRad = ((light.direction + sway) * Math.PI) / 180;
  const totalSpreadRad = (light.spreadAngle * Math.PI) / 180;
  const count = Math.max(1, Math.round(light.rayCount));

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = Math.min(1, (light.intensity / 100) * opacity);

  // Soft volumetric core flare at origin
  const coreRadius = Math.max(22, light.length * 0.16);
  const coreGrad = ctx.createRadialGradient(ox, oy, 1, ox, oy, coreRadius);
  coreGrad.addColorStop(0, light.nearColor);
  coreGrad.addColorStop(0.45, `${light.farColor}66`);
  coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(ox, oy, coreRadius, 0, Math.PI * 2);
  ctx.fill();

  // Multi-layered soft feathered Tyndall cones (zero software blur filter)
  const softScale = 1 + (light.softness / 100) * 0.85;
  for (let i = 0; i < count; i++) {
    const frac = count === 1 ? 0 : i / (count - 1) - 0.5;
    const spacingFactor = light.raySpacing / 200;
    const rayAngle = baseDirRad + frac * totalSpreadRad * Math.min(1.6, spacingFactor);
    const shimmer = light.dynamicEnabled
      ? 0.72 + Math.sin(loopProgress * Math.PI * 2 * shimmerCycles + i * 1.9) * 0.28
      : 1;
    const rayLen = light.length * (0.78 + (i % 2) * 0.22);
    const coneHalfWidth = Math.max(0.032, (totalSpreadRad / Math.max(3, count * 2.5)) * 0.85);

    const ex = ox + Math.cos(rayAngle) * rayLen;
    const ey = oy + Math.sin(rayAngle) * rayLen;
    const midStop =
      light.falloffCurve === 'exponential' ? 0.32 : light.falloffCurve === 'linear' ? 0.58 : 0.46;

    // Outer soft feather cone + inner crisp beam core
    for (const layerPass of [
      { widthMult: 1.55 * softScale, alphaMult: 0.22 },
      { widthMult: 1.0, alphaMult: 0.36 },
      { widthMult: 0.42, alphaMult: 0.32 },
    ]) {
      const grad = ctx.createLinearGradient(ox, oy, ex, ey);
      grad.addColorStop(0, light.nearColor);
      grad.addColorStop(midStop, `${light.farColor}88`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');

      const hw = coneHalfWidth * layerPass.widthMult;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (light.intensity / 100) * opacity * shimmer * layerPass.alphaMult);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(rayAngle - hw) * rayLen, oy + Math.sin(rayAngle - hw) * rayLen);
      ctx.lineTo(ox + Math.cos(rayAngle + hw) * rayLen, oy + Math.sin(rayAngle + hw) * rayLen);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

export interface EvaluatedParticleInstance {
  x: number;
  y: number;
  size: number;
  alpha: number;
  rotationRad: number;
}

/**
 * Pure deterministic evaluator for every particle in a particle layer at timeSec.
 * Shared by both live Canvas2D playback and SVGA 2.0 native sprite instancing!
 */
export function evaluateParticleInstances(
  layer: EditorLayer,
  allLayers: EditorLayer[],
  canvasWidth: number,
  canvasHeight: number,
  timeSec: number,
  durationSec: number
): EvaluatedParticleInstance[] {
  const p = layer.particle;
  if (!p) return [];

  const sourceLayer = p.sourceLayerId ? allLayers.find((l) => l.id === p.sourceLayerId) : null;
  const originX = sourceLayer ? sourceLayer.x + sourceLayer.width / 2 : canvasWidth / 2;
  const originY = sourceLayer ? sourceLayer.y + sourceLayer.height / 2 : canvasHeight / 2;
  const emitRadius = sourceLayer ? Math.min(sourceLayer.width, sourceLayer.height) * 0.35 : 65;

  const rng = mulberry32(p.seed || 104729);
  const count = Math.max(1, Math.min(150, Math.round(p.count)));
  const hasPath = p.guidePath.length >= 2;
  const results: EvaluatedParticleInstance[] = [];

  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const twinkleCycles = Math.max(1, Math.round(safeDur * Math.max(0.2, p.twinkleFreq) * 0.5));

  for (let i = 0; i < count; i++) {
    const phaseOffset = rng();
    const rand1 = rng();
    const rand2 = rng();
    const rand3 = rng();

    // Quantize particle life cycles to an exact integer per project loop => ZERO teleportation at loop seam!
    const speedFactor = Math.max(0.2, p.speed * (1 - p.randomness * 0.35 + rand1 * p.randomness * 0.7));
    const cyclesPerLoop = Math.max(1, Math.round(speedFactor / Math.max(0.25, p.lifeCycle)));
    const t = (loopProgress * cyclesPerLoop + phaseOffset) % 1;

    let x = originX;
    let y = originY;

    if (hasPath) {
      const sample = sampleGuidePath(p.guidePath, t);
      const normalX = -sample.tangent.y;
      const normalY = sample.tangent.x;
      const spreadPx = (p.spreadRange / 100) * 68 * (0.35 + t * 0.65);
      const lateral = (rand2 - 0.5) * 2 * spreadPx * (0.4 + p.randomness * 0.9);
      const waveWobble = Math.sin(t * Math.PI * 4 + rand3 * 6.28) * (p.fieldStrength / 100) * 9;
      x = sample.point.x + normalX * (lateral + waveWobble);
      y = sample.point.y + normalY * (lateral + waveWobble);
    } else if (p.mode === 'fall') {
      x = ((rand1 * canvasWidth) + Math.sin(t * Math.PI * 2 + rand2 * 6) * 24) % canvasWidth;
      y = ((t * (canvasHeight + 40)) - 20);
    } else if (p.mode === 'flame') {
      const spreadX = (rand1 - 0.5) * emitRadius * 1.4;
      x = originX + spreadX * (1 - t * 0.5) + Math.sin(t * Math.PI * 4 + rand2 * 6) * 8;
      y = originY + emitRadius * 0.3 - t * (110 + (p.influenceRange / 100) * 140);
    } else if (p.mode === 'vortex') {
      const maxR = emitRadius + (p.influenceRange / 100) * 110;
      const r = maxR * (1 - t * 0.82);
      const a = rand1 * Math.PI * 2 + t * Math.PI * 4 * (0.5 + p.fieldStrength / 100);
      x = originX + Math.cos(a) * r;
      y = originY + Math.sin(a) * r;
    } else if (p.mode === 'wave') {
      x = originX - emitRadius + t * (emitRadius * 2.4 + (p.influenceRange / 100) * 100);
      y = originY + (rand1 - 0.5) * 70 + Math.sin(t * Math.PI * 4 + rand2 * 6) * (12 + p.fieldStrength * 0.3);
    } else if (p.mode === 'twinkle') {
      const a = rand1 * Math.PI * 2;
      const r = Math.sqrt(rand2) * (emitRadius + (p.influenceRange / 100) * 110);
      x = originX + Math.cos(a) * r;
      y = originY + Math.sin(a) * r;
    } else {
      const baseAngle = (p.emitAngle * Math.PI) / 180;
      const spreadRad = (p.spreadAngle * Math.PI) / 180;
      const angle = baseAngle + (rand1 - 0.5) * spreadRad;
      const startR = rand2 * emitRadius * 0.65;
      const travel = t * (80 + (p.influenceRange / 100) * 180);
      x = originX + Math.cos(angle) * (startR + travel);
      y = originY + Math.sin(angle) * (startR + travel);
    }

    let alpha = 1;
    if (t < 0.14) alpha = t / 0.14;
    const fadeStart = Math.max(0.2, 1 - p.fadeOut);
    if (t > fadeStart) {
      alpha *= Math.max(0, 1 - (t - fadeStart) / Math.max(0.05, 1 - fadeStart));
    }
    if (p.twinkleFreq > 0) {
      alpha *= 0.45 + 0.55 * Math.abs(Math.sin(loopProgress * Math.PI * 2 * twinkleCycles + rand3 * 12));
    }

    const sz = Math.max(1.5, p.size * (0.45 + rand3 * 0.85) * (1 - t * 0.25));
    results.push({
      x,
      y,
      size: sz,
      alpha: Math.max(0, Math.min(1, alpha * layer.opacity)),
      rotationRad: rand2 * Math.PI,
    });
  }

  return results;
}

/**
 * Renders ONE compact transparent particle glyph texture (e.g. 32x32) for SVGA 2.0 instancing.
 */
export function renderParticleGlyphTexture(
  shape: ParticleConfig['shape'],
  color: string,
  texSize = 32,
  customImg?: HTMLImageElement | null
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = texSize;
  c.height = texSize;
  const ctx = c.getContext('2d')!;
  if (shape === 'custom' && customImg && customImg.complete && (customImg.naturalWidth || customImg.width) > 0) {
    const drawSz = texSize * 0.88;
    const off = (texSize - drawSz) / 2;
    ctx.drawImage(customImg, off, off, drawSz, drawSz);
    return c;
  }
  drawSparkleGlyph(ctx, shape, texSize / 2, texSize / 2, texSize * 0.36, color, 1, 0);
  return c;
}

function drawParticleLayer(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  allLayers: EditorLayer[],
  canvasWidth: number,
  canvasHeight: number,
  timeSec: number,
  durationSec: number,
  imageCache?: Map<string, HTMLImageElement>
) {
  const p = layer.particle;
  if (!p) return;

  const instances = evaluateParticleInstances(
    layer,
    allLayers,
    canvasWidth,
    canvasHeight,
    timeSec,
    durationSec
  );

  const customImg =
    p.shape === 'custom' && p.customImageSrc && imageCache
      ? imageCache.get(p.customImageSrc) ?? null
      : null;

  ctx.save();
  if (customImg && customImg.complete && (customImg.naturalWidth || customImg.width) > 0) {
    ctx.globalCompositeOperation = 'source-over';
    for (const inst of instances) {
      if (inst.alpha <= 0.01) continue;
      const d = inst.size * 2.2;
      ctx.save();
      ctx.translate(inst.x, inst.y);
      ctx.rotate(inst.rotationRad);
      ctx.globalAlpha = Math.min(1, Math.max(0, inst.alpha));
      ctx.drawImage(customImg, -d / 2, -d / 2, d, d);
      ctx.restore();
    }
  } else {
    ctx.globalCompositeOperation = 'screen';
    for (const inst of instances) {
      drawSparkleGlyph(ctx, p.shape, inst.x, inst.y, inst.size, p.color, inst.alpha, inst.rotationRad);
    }
  }
  ctx.restore();
}

function drawSequenceLayer(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  timeSec: number,
  durationSec: number,
  imageCache: Map<string, HTMLImageElement>,
  sequenceLibrary: SequenceLibraryItem[]
) {
  const seq = layer.sequence;
  if (!seq) return;

  const frames =
    seq.customFrames && seq.customFrames.length > 0
      ? seq.customFrames
      : sequenceLibrary.find((item) => item.id === seq.presetId)?.previewFrames ?? [];

  if (frames.length === 0) return;

  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  let frameIdx = 0;

  if (seq.playMode === 'once') {
    const fps = 12 * Math.max(0.2, seq.speed);
    frameIdx = Math.min(frames.length - 1, Math.floor(timeSec * fps));
  } else if (seq.playMode === 'pingpong' && frames.length > 1) {
    const span = (frames.length - 1) * 2;
    const cycles = Math.max(1, Math.round((safeDur * 12 * Math.max(0.2, seq.speed)) / span));
    const rawIndex = Math.floor(loopProgress * cycles * span) % span;
    frameIdx = rawIndex < frames.length ? rawIndex : span - rawIndex;
  } else {
    // Quantize exact integer sequence cycles over project durationSec => zero loop jump!
    const cycles = Math.max(1, Math.round((safeDur * 12 * Math.max(0.2, seq.speed)) / frames.length));
    frameIdx = Math.floor(loopProgress * cycles * frames.length) % frames.length;
  }

  const frameSrc = frames[frameIdx];
  const img = imageCache.get(frameSrc);
  if (!img || !img.complete) return;

  ctx.save();
  const filters: string[] = [];
  if (seq.hue !== 0) filters.push(`hue-rotate(${seq.hue}deg)`);
  if (seq.brightness !== 100) filters.push(`brightness(${seq.brightness}%)`);
  if (filters.length > 0) ctx.filter = filters.join(' ');
  ctx.globalCompositeOperation = seq.blendMode === 'normal' ? 'source-over' : 'screen';
  ctx.globalAlpha = Math.max(0, Math.min(1, (seq.opacity / 100) * layer.opacity));
  ctx.drawImage(img, 0, 0, layer.width, layer.height);
  ctx.filter = 'none';
  ctx.restore();
}

export function renderSingleTyndallLayer(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  canvasWidth: number,
  canvasHeight: number,
  timeSec: number,
  durationSec = 3.0
) {
  if (!layer.light) return;
  drawTyndallLightLayer(ctx, layer.light, canvasWidth, canvasHeight, timeSec, layer.opacity, durationSec);
}

/**
 * Renders a static neutral Tyndall beam once so SVGA 2.0 can animate its sway via pure protobuf transform.
 */
export function renderStaticTyndallBeam(
  ctx: CanvasRenderingContext2D,
  light: TyndallLightConfig,
  canvasWidth: number,
  canvasHeight: number,
  opacity: number
) {
  drawTyndallLightLayer(
    ctx,
    { ...light, dynamicEnabled: false },
    canvasWidth,
    canvasHeight,
    0,
    opacity
  );
}

/**
 * Builds ONE spotless, unbroken offscreen Sweep Light canvas masked cleanly to the live
 * deformed (skeletal / hair-flow / wave) artwork silhouette.
 * Because the shine itself is NEVER sliced into triangles or horizontal wave strips,
 * additive/screen compositing has ZERO triangle-mesh seam lines and ZERO horizontal stripe artifacts!
 */
function buildCleanMaskedSweepCanvas(
  layer: EditorLayer,
  img: HTMLImageElement,
  timeSec: number,
  durationSec: number,
  deformedGrid: DeformedMeshGrid | null,
  waveActive: boolean
): { canvas: HTMLCanvasElement; pad: number } | null {
  if (!layer.sweep.enabled || !isSweepActiveAtTime(layer.sweep, timeSec, durationSec)) {
    return null;
  }
  const w = Math.max(1, Math.round(layer.width));
  const h = Math.max(1, Math.round(layer.height));
  const pad = deformedGrid || waveActive ? Math.ceil(Math.max(w, h) * 0.24) : 0;
  const fullW = w + pad * 2;
  const fullH = h + pad * 2;

  // 1. Render live deformed silhouette onto scratch A using pure 'source-over' (zero additive seam lines!)
  const [scA, sCtxA] = getScratch('A', fullW, fullH);
  sCtxA.save();
  sCtxA.translate(pad, pad);
  if (deformedGrid) {
    drawDeformedImageMesh(sCtxA, img, deformedGrid);
  } else {
    sCtxA.drawImage(img, 0, 0, layer.width, layer.height);
  }
  sCtxA.restore();

  // 2. Render ONE continuous, unbroken GGX optical Sweep Light beam onto scratch B
  const [scB, sCtxB] = getScratch('B', fullW, fullH);
  sCtxB.save();
  sCtxB.translate(pad, pad);
  drawSweepLightOverlay(sCtxB, layer.width, layer.height, layer.sweep, timeSec, durationSec);
  sCtxB.restore();

  // 3. Alpha-clip cleanly to the live deformed silhouette
  if (layer.sweep.clipped) {
    sCtxB.globalCompositeOperation = 'destination-in';
    sCtxB.drawImage(scA, 0, 0);
    sCtxB.globalCompositeOperation = 'source-over';
  }

  return { canvas: scB, pad };
}

/**
 * Renders ONLY the transparent sweep light gleam overlay (never draws the base artwork!),
 * alpha-clipped to the layer's live deformed silhouette with zero mesh seam lines.
 */
export function renderSweepOverlayOnly(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  img: HTMLImageElement,
  timeSec: number,
  durationSec: number,
  padPx = 0
) {
  if (!layer.sweep.enabled) return;

  const skelActive = Boolean(layer.skeleton?.enabled && layer.skeleton.joints.length >= 2);
  const hairActive = Boolean(
    layer.displacement.hairFlow?.enabled &&
      layer.displacement.hairFlow.paths.some((p) => p.points.length >= 2)
  );
  const waveActive =
    layer.displacement.enabled &&
    layer.displacement.mode !== 'hair' &&
    layer.displacement.amplitude > 0.2;

  let deformedGrid: DeformedMeshGrid | null =
    skelActive || hairActive
      ? computeDeformedMeshGrid({
          width: layer.width,
          height: layer.height,
          timeSec,
          durationSec,
          skeleton: skelActive ? layer.skeleton : undefined,
          hairFlow: hairActive ? layer.displacement.hairFlow : undefined,
        })
      : null;
  if (waveActive) {
    if (deformedGrid) {
      applyWaveDisplacementToGrid(
        deformedGrid,
        layer.width,
        layer.height,
        layer.displacement,
        timeSec,
        durationSec
      );
    } else {
      deformedGrid = computeWaveDeformedMeshGrid({
        width: layer.width,
        height: layer.height,
        displacement: layer.displacement,
        timeSec,
        durationSec,
      });
    }
  }

  const built = buildCleanMaskedSweepCanvas(layer, img, timeSec, durationSec, deformedGrid, waveActive);
  if (!built) return;

  ctx.save();
  if (padPx !== 0) {
    ctx.translate(padPx, padPx);
  }
  ctx.drawImage(built.canvas, -built.pad, -built.pad);
  ctx.restore();
}

/**
 * Renders ONLY the transparent outer glow halo + rays (never draws the base artwork!).
 */
export function renderOuterGlowOnly(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  img: HTMLImageElement,
  timeSec: number,
  padPx: number
) {
  if (!layer.glow.enabled) return;
  ctx.save();
  ctx.translate(padPx, padPx);
  drawOuterGlow(ctx, img, layer.width, layer.height, layer, timeSec);
  ctx.restore();
}

export function renderSingleParticleLayer(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  allLayers: EditorLayer[],
  canvasWidth: number,
  canvasHeight: number,
  timeSec: number,
  durationSec: number,
  imageCache?: Map<string, HTMLImageElement>
) {
  drawParticleLayer(ctx, layer, allLayers, canvasWidth, canvasHeight, timeSec, durationSec, imageCache);
}

export function renderSingleLightningLayer(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  timeSec: number,
  durationSec: number
) {
  if (!layer.lightning) return;
  drawLightningChannels(ctx, layer.lightning, timeSec, durationSec, layer.opacity);
}

/**
 * Renders ONLY the transparent animated flame tongues + embers overlay (no base artwork),
 * padded by padPx so tall flames never clip during SVGA overlay export.
 */
export function renderFlameOverlayOnly(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  timeSec: number,
  durationSec: number,
  padPx = 0,
  placementFilter: FlamePlacementFilter = 'all'
) {
  if (!hasActiveFlameEffects(layer, placementFilter)) return;
  ctx.save();
  if (padPx !== 0) {
    ctx.translate(padPx, padPx);
  }
  drawFlamePathEffects(ctx, layer, timeSec, durationSec, placementFilter);
  ctx.restore();
}

/**
 * Renders a single image layer with all its local visual effects (outer glow, 2D skeleton / hair-flow
 * triangle mesh deformation, displacement wave, and alpha-clipped metallic sweep light locked 100%
 * to the exact same mesh/wave deformation!) into target ctx.
 */
export function renderImageLayerWithEffects(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  img: HTMLImageElement,
  timeSec: number,
  durationSec: number,
  padPx = 0,
  scaleFactor = 1,
  freezeDeform = false,
  allowRigOverlay = true
) {
  ctx.save();
  if (scaleFactor !== 1) {
    ctx.scale(scaleFactor, scaleFactor);
  }
  if (padPx !== 0) {
    ctx.translate(padPx, padPx);
  }

  const skelActive =
    !freezeDeform && Boolean(layer.skeleton?.enabled && layer.skeleton.joints.length >= 2);
  const hairActive =
    !freezeDeform &&
    Boolean(
      layer.displacement.hairFlow?.enabled &&
        layer.displacement.hairFlow.paths.some((p) => p.points.length >= 2)
    );
  const waveActive =
    !freezeDeform &&
    layer.displacement.enabled &&
    layer.displacement.mode !== 'hair' &&
    layer.displacement.amplitude > 0.2;

  // Compute deformed mesh grid ONCE per frame so artwork, outer glow silhouette, wave/flag motion,
  // and sweep light all warp in 100% pixel-perfect lockstep with zero horizontal slice seams!
  let deformedGrid: DeformedMeshGrid | null =
    skelActive || hairActive
      ? computeDeformedMeshGrid({
          width: layer.width,
          height: layer.height,
          timeSec,
          durationSec,
          skeleton: skelActive ? layer.skeleton : undefined,
          hairFlow: hairActive ? layer.displacement.hairFlow : undefined,
        })
      : null;
  if (waveActive) {
    if (deformedGrid) {
      applyWaveDisplacementToGrid(
        deformedGrid,
        layer.width,
        layer.height,
        layer.displacement,
        timeSec,
        durationSec
      );
    } else {
      deformedGrid = computeWaveDeformedMeshGrid({
        width: layer.width,
        height: layer.height,
        displacement: layer.displacement,
        timeSec,
        durationSec,
      });
    }
  }

  // Outer contour glow underneath/around image
  if (layer.glow.enabled) {
    drawOuterGlow(ctx, img, layer.width, layer.height, layer, timeSec, durationSec, deformedGrid);
  }

  const hasHeatwave = !freezeDeform && hasActiveHeatwave(layer);
  const hasFlash = Boolean(layer.other?.flash.enabled);
  const hasGlitch = Boolean(layer.other?.glitch.enabled);
  const hasFxMotion = !freezeDeform && hasActiveFxMotion(layer);
  const hasBackFlame = hasActiveFlameEffects(layer, 'behind');
  const hasFrontFlame = hasActiveFlameEffects(layer, 'front');
  const flameDeformOpts = { deformedGrid, waveActive };
  const needsSourceCapture = hasHeatwave || hasFlash || hasGlitch;

  // Pen-Path Flame tongues placed BEHIND the layer artwork (still following all transforms & mesh deformation)
  if (hasBackFlame) {
    drawFlamePathEffects(ctx, layer, timeSec, durationSec, 'behind', flameDeformOpts);
  }

  // Helper that draws base artwork with seamless 4-layer FX decomposition AND skeleton/wave deformation
  // running together in lockstep on ONE single layer!
  const drawBaseArtwork = (targetCtx: CanvasRenderingContext2D, preserveBlend: boolean) => {
    const fxLayer =
      preserveBlend || !layer.fxMotion
        ? layer
        : { ...layer, fxMotion: { ...layer.fxMotion, blendMode: 'normal' as const } };

    if (deformedGrid || waveActive) {
      let meshSource: HTMLImageElement | HTMLCanvasElement = img;
      let fxPad = 0;
      if (hasFxMotion) {
        const fw = Math.max(1, Math.round(layer.width));
        const fh = Math.max(1, Math.round(layer.height));
        const [fxCanvas, fxCtx] = getScratch('B', fw, fh);
        const ok = renderFxMotionLayer(
          fxCtx,
          {
            ...layer,
            fxMotion: layer.fxMotion ? { ...layer.fxMotion, blendMode: 'normal' } : undefined,
          },
          img,
          timeSec,
          durationSec,
          false
        );
        if (ok) {
          meshSource = fxCanvas;
          fxPad = 0;
        }
      }

      const applyBlend =
        preserveBlend && hasFxMotion && layer.fxMotion && layer.fxMotion.blendMode !== 'normal';
      const drawMeshTarget = (destCtx: CanvasRenderingContext2D) => {
        if (deformedGrid) {
          drawDeformedImageMesh(destCtx, meshSource, deformedGrid);
        }
      };

      if (applyBlend) {
        const fw = Math.max(1, Math.round(layer.width));
        const fh = Math.max(1, Math.round(layer.height));
        const pad = Math.ceil(Math.max(fw, fh) * 0.24);
        const [blendCanvas, blendCtx] = getScratch('A', fw + pad * 2, fh + pad * 2);
        blendCtx.save();
        blendCtx.translate(pad, pad);
        drawMeshTarget(blendCtx);
        blendCtx.restore();

        targetCtx.save();
        targetCtx.globalCompositeOperation =
          layer.fxMotion!.blendMode === 'lighter' ? 'lighter' : 'screen';
        targetCtx.drawImage(blendCanvas, -pad, -pad);
        targetCtx.restore();
      } else {
        drawMeshTarget(targetCtx);
      }
      return;
    }

    const hasRegionParts = !freezeDeform && hasActiveRegionParts(layer);
    if (hasRegionParts && !deformedGrid && !waveActive) {
      let baseSrc: HTMLImageElement | HTMLCanvasElement = img;
      if (hasFxMotion) {
        const fw = Math.max(1, Math.round(layer.width));
        const fh = Math.max(1, Math.round(layer.height));
        const [fxCanvas, fxCtx] = getScratch('B', fw, fh);
        if (
          renderFxMotionLayer(
            fxCtx,
            fxLayer,
            img,
            timeSec,
            durationSec,
            false
          )
        ) {
          baseSrc = fxCanvas;
        }
      }
      if (renderLayerWithRegionParts(targetCtx, layer, baseSrc, timeSec, durationSec)) {
        return;
      }
    }

    if (hasFxMotion && renderFxMotionLayer(targetCtx, fxLayer, img, timeSec, durationSec, allowRigOverlay)) {
      return;
    }
    targetCtx.drawImage(img, 0, 0, layer.width, layer.height);
  };

  if (needsSourceCapture) {
    const capW = Math.max(1, Math.round(layer.width));
    const capH = Math.max(1, Math.round(layer.height));
    const capPad = hasGlitch ? Math.max(24, Math.ceil(Math.max(capW, capH) * 0.14)) : Math.ceil(Math.max(capW, capH) * 0.12);
    const [capCanvas, capCtx] = getScratch('A', capW + capPad * 2, capH + capPad * 2);
    capCtx.save();
    capCtx.translate(capPad, capPad);
    drawBaseArtwork(capCtx, false);
    capCtx.restore();

    // Base artwork (preserve Smart FX blend mode when active)
    if (hasFxMotion && layer.fxMotion && layer.fxMotion.blendMode !== 'normal') {
      ctx.save();
      ctx.globalCompositeOperation = layer.fxMotion.blendMode === 'lighter' ? 'lighter' : 'screen';
      ctx.drawImage(capCanvas, -capPad, -capPad);
      ctx.restore();
    } else {
      ctx.drawImage(capCanvas, -capPad, -capPad);
    }

    // Rising heatwave distortion right above active flame contours
    if (hasHeatwave) {
      drawFlameHeatwaveDistortion(
        ctx,
        capCanvas,
        layer,
        timeSec,
        durationSec,
        capPad,
        flameDeformOpts
      );
    }

    // Glitch RGB chromatic split + displaced slices
    if (hasGlitch) {
      drawGlitchEffect(ctx, capCanvas, layer, timeSec, durationSec, capPad);
    }

    // Luminous flash strobe overlay clipped to artwork silhouette
    if (hasFlash) {
      drawFlashEffect(ctx, capCanvas, layer, timeSec, durationSec, capPad);
    }
  } else {
    drawBaseArtwork(ctx, true);
  }

  // Sweep light: ONE continuous seamless GGX beam masked cleanly to the live deformed silhouette
  // (zero triangle-mesh wireframe lines, zero wave-slice seams, pure liquid metallic sheen!)
  if (layer.sweep.enabled) {
    const built = buildCleanMaskedSweepCanvas(layer, img, timeSec, durationSec, deformedGrid, waveActive);
    if (built) {
      ctx.save();
      if (layer.sweep.blendMode === 'screen') {
        // Silky, serene 'screen' metallic reflection + gentle subtle specular lift when brighten is on
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.88;
        ctx.drawImage(built.canvas, -built.pad, -built.pad);
        if (layer.sweep.brighten) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.16;
          ctx.drawImage(built.canvas, -built.pad, -built.pad);
        }
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(built.canvas, -built.pad, -built.pad);
      }
      ctx.restore();
    }
  }

  // Pen-Path Flame tongues placed IN FRONT of the artwork (follows all transforms & mesh deformation)
  if (hasFrontFlame) {
    drawFlamePathEffects(ctx, layer, timeSec, durationSec, 'front', flameDeformOpts);
  }

  ctx.restore();
}

/**
 * Renders the full SVGA composition onto the target 2D canvas context.
 */
export function renderComposition(ctx: CanvasRenderingContext2D, opts: RenderOptions) {
  const { layers, canvasWidth, canvasHeight, timeSec, durationSec, imageCache, sequenceLibrary } = opts;

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Layers array is top-to-bottom (index 0 = topmost), so render bottom-to-top
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (!layer.visible) continue;

    if (layer.type === 'light' && layer.light) {
      drawTyndallLightLayer(ctx, layer.light, canvasWidth, canvasHeight, timeSec, layer.opacity, durationSec);
      continue;
    }

    if (layer.type === 'particle') {
      drawParticleLayer(ctx, layer, layers, canvasWidth, canvasHeight, timeSec, durationSec, imageCache);
      continue;
    }

    if (layer.type === 'lightning' && layer.lightning) {
      drawLightningChannels(ctx, layer.lightning, timeSec, durationSec, layer.opacity);
      continue;
    }

    const anim = evaluateWorldTransform(layer, layers, timeSec, durationSec, opts.frozenLayerId);
    const ax = (layer.anchorX / 100) * layer.width;
    const ay = (layer.anchorY / 100) * layer.height;

    // Pause mesh deformation on the selected layer while actively sculpting bones/weights/hair mask
    const isEditingSelectedRig =
      opts.selectedLayerId === layer.id &&
      (opts.canvasTool === 'skeleton-draw' ||
        opts.canvasTool === 'skeleton-branch' ||
        opts.canvasTool === 'skeleton-new-chain' ||
        opts.canvasTool === 'skeleton-weight' ||
        opts.canvasTool === 'hair-mask' ||
        opts.canvasTool === 'hair-path' ||
        opts.canvasTool === 'flame-path');

    // Imported SVGA sprite with authentic frame-by-frame timeline (exact matrix, alpha, visibility & clipPath)
    if (layer.type === 'image' && layer.imageSrc && layer.svgaSourceFrames?.length) {
      const img = imageCache.get(layer.imageSrc);
      if (!img || !img.complete) continue;
      const nativeFr = sampleSvgaNativeFrame(layer, timeSec, durationSec);
      if (!nativeFr) continue;
      const evaluated = computeSvgaNativeFrameWithDelta(layer, nativeFr, anim);
      if (evaluated.alpha <= 0.001) continue;

      const drawW =
        evaluated.width > 0 && img.naturalWidth > 0 && Math.abs(evaluated.width - img.naturalWidth) > 1.5
          ? evaluated.width
          : img.naturalWidth || layer.width;
      const drawH =
        evaluated.height > 0 && img.naturalHeight > 0 && Math.abs(evaluated.height - img.naturalHeight) > 1.5
          ? evaluated.height
          : img.naturalHeight || layer.height;

      const hasExtraEffects =
        layer.glow.enabled ||
        layer.sweep.enabled ||
        layer.displacement.enabled ||
        Boolean(layer.skeleton?.enabled && layer.skeleton.joints.length >= 2) ||
        Boolean(layer.other?.flame.paths.some((p) => !p.hidden && p.points.length >= 2)) ||
        Boolean(layer.other?.flash.enabled || layer.other?.glitch.enabled);

      ctx.save();
      if (evaluated.clipPath && typeof Path2D !== 'undefined') {
        try {
          ctx.clip(new Path2D(evaluated.clipPath));
        } catch {}
      }
      ctx.globalAlpha = evaluated.alpha;
      ctx.transform(
        evaluated.mat.a,
        evaluated.mat.b,
        evaluated.mat.c,
        evaluated.mat.d,
        evaluated.mat.tx,
        evaluated.mat.ty
      );
      if (!hasExtraEffects) {
        if (evaluated.width > 0 && evaluated.height > 0) {
          ctx.drawImage(img, evaluated.x, evaluated.y, drawW, drawH);
        } else {
          ctx.drawImage(img, evaluated.x, evaluated.y);
        }
      } else {
        // Render layer effects inside exact sprite coordinate frame
        ctx.translate(evaluated.x, evaluated.y);
        ctx.scale(drawW / Math.max(1, layer.width), drawH / Math.max(1, layer.height));
        renderImageLayerWithEffects(
          ctx,
          layer,
          img,
          timeSec,
          durationSec,
          0,
          1,
          isEditingSelectedRig
        );
      }
      ctx.restore();
      continue;
    }

    ctx.save();
    ctx.translate(anim.tx + ax, anim.ty + ay);
    ctx.rotate((anim.rotationDeg * Math.PI) / 180);
    if (anim.skewXDeg !== 0 || anim.skewYDeg !== 0) {
      ctx.transform(
        1,
        Math.tan((anim.skewYDeg * Math.PI) / 180),
        Math.tan((anim.skewXDeg * Math.PI) / 180),
        1,
        0,
        0
      );
    }
    ctx.scale(anim.scaleX, anim.scaleY);
    ctx.translate(-ax, -ay);
    // Flip artwork in-place inside [0..width, 0..height] so mirrored anchor pivots stay 100% exact
    if (layer.flipX || layer.flipY) {
      ctx.translate(layer.flipX ? layer.width : 0, layer.flipY ? layer.height : 0);
      ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
    }
    ctx.globalAlpha = anim.opacity;

    if (layer.type === 'sequence') {
      drawSequenceLayer(ctx, layer, timeSec, durationSec, imageCache, sequenceLibrary);
    } else if (layer.imageSrc) {
      const img = imageCache.get(layer.imageSrc);
      if (img && img.complete) {
        renderImageLayerWithEffects(
          ctx,
          layer,
          img,
          timeSec,
          durationSec,
          0,
          1,
          isEditingSelectedRig
        );
      }
    }

    ctx.restore();
  }

  // Subtle center alignment snap guides while dragging a layer
  if (opts.snapGuides && (opts.snapGuides.vCenter || opts.snapGuides.hCenter)) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    if (opts.snapGuides.vCenter) {
      ctx.beginPath();
      ctx.moveTo(canvasWidth / 2, 0);
      ctx.lineTo(canvasWidth / 2, canvasHeight);
      ctx.stroke();
    }
    if (opts.snapGuides.hCenter) {
      ctx.beginPath();
      ctx.moveTo(0, canvasHeight / 2);
      ctx.lineTo(canvasWidth, canvasHeight / 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Interactive Editor Overlays (Selection bounding box, anchor crosshair, particle guide paths, light handle)
  if (opts.showOverlays && opts.selectedLayerId) {
    const selected = layers.find((l) => l.id === opts.selectedLayerId);
    if (selected && selected.visible) {
      drawEditorOverlays(ctx, selected, opts);
    }
  }
}

function drawEditorOverlays(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  opts: RenderOptions
) {
  // 1. Particle guide path curve overlay
  if (layer.type === 'particle' && layer.particle && (layer.particle.showGuidePath || opts.isDrawingPath)) {
    const pts = layer.particle.guidePath;
    if (pts.length > 0) {
      ctx.save();
      if (pts.length >= 2) {
        ctx.strokeStyle = '#8b5cf6';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        const samples = Math.max(24, pts.length * 16);
        for (let i = 0; i <= samples; i++) {
          const { point } = sampleGuidePath(pts, i / samples);
          if (i === 0) ctx.moveTo(point.x, point.y);
          else ctx.lineTo(point.x, point.y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Draw waypoints
      pts.forEach((pt: Point2D, idx: number) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, idx === 0 ? 5.5 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle = idx === 0 ? '#a855f7' : '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#7c3aed';
        ctx.lineWidth = 2;
        ctx.stroke();
      });
      ctx.restore();
    }
    return;
  }

  // 2. Light source crosshair overlay
  if (layer.type === 'light' && layer.light) {
    const ox = (layer.light.originX / 100) * opts.canvasWidth;
    const oy = (layer.light.originY / 100) * opts.canvasHeight;
    ctx.save();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ox, oy, 10, 0, Math.PI * 2);
    ctx.moveTo(ox - 16, oy);
    ctx.lineTo(ox + 16, oy);
    ctx.moveTo(ox, oy - 16);
    ctx.lineTo(ox, oy + 16);
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(ox, oy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // 2b. Lightning start/end endpoint handles & draft preview
  if (layer.type === 'lightning' && layer.lightning) {
    const cfg = layer.lightning;
    ctx.save();
    if (cfg.showHandles || opts.canvasTool === 'lightning-draw') {
      cfg.channels.forEach((ch) => {
        const isActive = ch.id === cfg.activeChannelId;
        ctx.strokeStyle = isActive ? '#38bdf8' : 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = isActive ? 1.5 : 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(ch.start.x, ch.start.y);
        ctx.lineTo(ch.end.x, ch.end.y);
        ctx.stroke();
        ctx.setLineDash([]);

        [ch.start, ch.end].forEach((pt, endIdx) => {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, isActive ? 6.5 : 5, 0, Math.PI * 2);
          ctx.fillStyle = endIdx === 0 ? '#38bdf8' : '#f43f5e';
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        });
      });
    }
    if (opts.canvasTool === 'lightning-draw' && opts.lightningDraftStart) {
      const sp = opts.lightningDraftStart;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // 3. Bounding box + corner handles + anchor crosshair + skeleton/hair overlays for image & sequence layers
  const anim = evaluateWorldTransform(layer, opts.layers, opts.timeSec, opts.durationSec, opts.frozenLayerId);
  const ax = (layer.anchorX / 100) * layer.width;
  const ay = (layer.anchorY / 100) * layer.height;

  ctx.save();
  ctx.translate(anim.tx + ax, anim.ty + ay);
  ctx.rotate((anim.rotationDeg * Math.PI) / 180);
  if (anim.skewXDeg !== 0 || anim.skewYDeg !== 0) {
    ctx.transform(
      1,
      Math.tan((anim.skewYDeg * Math.PI) / 180),
      Math.tan((anim.skewXDeg * Math.PI) / 180),
      1,
      0,
      0
    );
  }
  ctx.scale(anim.scaleX, anim.scaleY);
  ctx.translate(-ax, -ay);

  // Blue Figma/SVGA selection box
  ctx.strokeStyle = '#4f7cff';
  ctx.lineWidth = 1.5 / anim.scale;
  ctx.strokeRect(0, 0, layer.width, layer.height);

  // Corner handles (proportional scale)
  const hs = 7 / anim.scale;
  const corners: Array<[number, number]> = [
    [0, 0],
    [layer.width, 0],
    [layer.width, layer.height],
    [0, layer.height],
  ];
  corners.forEach(([cx, cy]) => {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#4f7cff';
    ctx.lineWidth = 1.5 / anim.scale;
    ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
    ctx.strokeRect(cx - hs / 2, cy - hs / 2, hs, hs);
  });

  // Edge midpoint pill handles (free independent width / height stretch & compress)
  const pillLongV = Math.min(13 / anim.scale, Math.max(4 / anim.scale, layer.height * 0.4));
  const pillLongH = Math.min(13 / anim.scale, Math.max(4 / anim.scale, layer.width * 0.4));
  const pillThick = 4.6 / anim.scale;
  const pillR = pillThick / 2;
  const drawEdgePill = (cx: number, cy: number, pw: number, ph: number) => {
    const rx = cx - pw / 2;
    const ry = cy - ph / 2;
    ctx.beginPath();
    ctx.moveTo(rx + pillR, ry);
    ctx.lineTo(rx + pw - pillR, ry);
    ctx.quadraticCurveTo(rx + pw, ry, rx + pw, ry + pillR);
    ctx.lineTo(rx + pw, ry + ph - pillR);
    ctx.quadraticCurveTo(rx + pw, ry + ph, rx + pw - pillR, ry + ph);
    ctx.lineTo(rx + pillR, ry + ph);
    ctx.quadraticCurveTo(rx, ry + ph, rx, ry + ph - pillR);
    ctx.lineTo(rx, ry + pillR);
    ctx.quadraticCurveTo(rx, ry, rx + pillR, ry);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#4f7cff';
    ctx.lineWidth = 1.4 / anim.scale;
    ctx.fill();
    ctx.stroke();
  };
  drawEdgePill(layer.width / 2, 0, pillLongH, pillThick); // Top
  drawEdgePill(layer.width / 2, layer.height, pillLongH, pillThick); // Bottom
  drawEdgePill(0, layer.height / 2, pillThick, pillLongV); // Left
  drawEdgePill(layer.width, layer.height / 2, pillThick, pillLongV); // Right

  // Top rotation lollipop handle
  const rotY = -20 / anim.scale;
  ctx.beginPath();
  ctx.moveTo(layer.width / 2, 0);
  ctx.lineTo(layer.width / 2, rotY);
  ctx.strokeStyle = '#4f7cff';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(layer.width / 2, rotY, 4.5 / anim.scale, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.stroke();

  // Anchor point crosshair
  ctx.strokeStyle = opts.isPickingAnchor ? '#f43f5e' : '#60a5fa';
  ctx.lineWidth = 1.4 / anim.scale;
  const cr = 7 / anim.scale;
  ctx.beginPath();
  ctx.arc(ax, ay, cr * 0.65, 0, Math.PI * 2);
  ctx.moveTo(ax - cr, ay);
  ctx.lineTo(ax + cr, ay);
  ctx.moveTo(ax, ay - cr);
  ctx.lineTo(ax, ay + cr);
  ctx.stroke();

  // Apply flipX/flipY for local-space Skeleton & Hair Flow overlays so they align 100% with mirrored artwork
  if (layer.flipX || layer.flipY) {
    ctx.translate(layer.flipX ? layer.width : 0, layer.flipY ? layer.height : 0);
    ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
  }

  const tool = opts.canvasTool ?? 'select';
  const img = layer.imageSrc ? opts.imageCache.get(layer.imageSrc) : undefined;
  const invScale = 1 / Math.max(0.15, anim.scale);

  // 3a. SKELETON WEIGHT OVERLAY + BONE RIG OVERLAY
  const skel = layer.skeleton;
  const isSkelTool =
    tool === 'skeleton-draw' ||
    tool === 'skeleton-branch' ||
    tool === 'skeleton-new-chain' ||
    tool === 'skeleton-weight';
  if (skel && (skel.showBones || skel.showWeights || isSkelTool)) {
    const showRedWeights =
      (skel.showWeights || tool === 'skeleton-weight') &&
      skel.branches.length > 0 &&
      img &&
      img.complete;

    if (showRedWeights && img) {
      drawSkeletonWeightOverlay(ctx, img, layer.width, layer.height, skel);
    }

    // Editable cyan weight polygon when editing weight range
    if (tool === 'skeleton-weight' && skel.branches.length > 0) {
      const activeBranch =
        skel.branches.find((b) => b.id === skel.activeBranchId) ?? skel.branches[0];
      if (activeBranch && activeBranch.weightPolygon.length >= 3) {
        const poly = activeBranch.weightPolygon;
        ctx.save();
        ctx.beginPath();
        poly.forEach((pt, idx) => {
          const px = pt.x * layer.width;
          const py = pt.y * layer.height;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 1.8 * invScale;
        ctx.setLineDash([5 * invScale, 3 * invScale]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Draggable polygon corner vertices
        poly.forEach((pt) => {
          const px = pt.x * layer.width;
          const py = pt.y * layer.height;
          ctx.beginPath();
          ctx.arc(px, py, 5 * invScale, 0, Math.PI * 2);
          ctx.fillStyle = '#06b6d4';
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.6 * invScale;
          ctx.stroke();
        });
        ctx.restore();
      }
    }

    // Draw bones & joints (color-coded per independent chain/branch so separate sides are instantly clear!)
    if (skel.joints.length > 0) {
      const chainPalette = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#2dd4bf'];
      const branchColorMap = new Map<string, string>();
      skel.branches.forEach((b, idx) => {
        branchColorMap.set(b.id, chainPalette[idx % chainPalette.length]);
      });

      const animJoints =
        isSkelTool || !skel.enabled
          ? skel.joints.map((j) => ({ ...j, bindX: j.x, bindY: j.y, angleDeltaRad: 0, scaleMult: 1 }))
          : evaluateAnimatedJoints(skel, opts.timeSec, opts.durationSec, layer.width, layer.height);
      const byId = new Map(animJoints.map((j) => [j.id, j]));

      // Draw tapered diamond bone shapes
      for (const j of animJoints) {
        if (!j.parentId) continue;
        const p = byId.get(j.parentId);
        if (!p) continue;
        const x1 = p.x * layer.width;
        const y1 = p.y * layer.height;
        const x2 = j.x * layer.width;
        const y2 = j.y * layer.height;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        if (len < 1) continue;

        const isActiveBranch = j.branchId === skel.activeBranchId;
        const chainColor = branchColorMap.get(j.branchId) ?? '#38bdf8';
        const ux = dx / len;
        const uy = dy / len;
        const nx = -uy;
        const ny = ux;
        const bulge = Math.min(8 * invScale, len * 0.14);
        const mx = x1 + dx * 0.22;
        const my = y1 + dy * 0.22;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(mx + nx * bulge, my + ny * bulge);
        ctx.lineTo(x2, y2);
        ctx.lineTo(mx - nx * bulge, my - ny * bulge);
        ctx.closePath();
        ctx.fillStyle = isActiveBranch ? `${chainColor}60` : `${chainColor}30`;
        ctx.fill();
        ctx.strokeStyle = isActiveBranch ? chainColor : `${chainColor}cc`;
        ctx.lineWidth = (isActiveBranch ? 2.1 : 1.4) * invScale;
        ctx.stroke();
        ctx.restore();
      }

      // Draw circular joint nodes (distinct golden halo ring marks each independent chain root!)
      for (const j of animJoints) {
        const px = j.x * layer.width;
        const py = j.y * layer.height;
        const isRoot = !j.parentId;
        const isActiveJoint = j.id === skel.activeJointId;
        const chainColor = branchColorMap.get(j.branchId) ?? '#38bdf8';
        const r = (isRoot ? 6.5 : isActiveJoint ? 5.8 : 4.6) * invScale;

        ctx.save();
        if (isRoot) {
          ctx.beginPath();
          ctx.arc(px, py, r + 3 * invScale, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
          ctx.lineWidth = 1.6 * invScale;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = isActiveJoint
          ? '#f43f5e'
          : isRoot
          ? '#facc15'
          : chainColor;
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.8 * invScale;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // 3b. HAIR / FUR FLOW OVERLAYS (Static Freeze Mask Polygon + Hair Flow Directional Splines)
  const hair = layer.displacement.hairFlow;
  const isHairTool = tool === 'hair-mask' || tool === 'hair-path';
  if (hair && (hair.showGuides || isHairTool) && (hair.enabled || isHairTool || hair.staticMaskPoints.length > 0 || hair.paths.length > 0)) {
    // Cyan Static Freeze Mask polygon
    if (hair.staticMaskPoints.length > 0) {
      const mpts = hair.staticMaskPoints;
      ctx.save();
      ctx.beginPath();
      mpts.forEach((pt, idx) => {
        const px = pt.x * layer.width;
        const py = pt.y * layer.height;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      if (mpts.length >= 3) {
        ctx.closePath();
        ctx.fillStyle = hair.staticMaskEnabled
          ? 'rgba(34, 211, 238, 0.24)'
          : 'rgba(148, 163, 184, 0.12)';
        ctx.fill();
      }
      ctx.strokeStyle = hair.staticMaskEnabled ? '#22d3ee' : '#94a3b8';
      ctx.lineWidth = 1.8 * invScale;
      ctx.setLineDash([5 * invScale, 4 * invScale]);
      ctx.stroke();
      ctx.setLineDash([]);

      mpts.forEach((pt) => {
        ctx.beginPath();
        ctx.arc(pt.x * layer.width, pt.y * layer.height, 4.2 * invScale, 0, Math.PI * 2);
        ctx.fillStyle = '#22d3ee';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.3 * invScale;
        ctx.stroke();
      });
      ctx.restore();
    }

    // Purple / Pink Hair Flow Curves with directional arrowheads
    hair.paths.forEach((path) => {
      if (path.points.length === 0) return;
      const isActive = path.id === hair.activePathId;
      ctx.save();
      if (path.points.length >= 2) {
        ctx.beginPath();
        path.points.forEach((pt, idx) => {
          const px = pt.x * layer.width;
          const py = pt.y * layer.height;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.strokeStyle = isActive ? '#ec4899' : '#c084fc';
        ctx.lineWidth = (isActive ? 2.8 : 2.0) * invScale;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Directional arrowhead at tip
        const prev = path.points[path.points.length - 2];
        const tip = path.points[path.points.length - 1];
        const ang = Math.atan2(
          (tip.y - prev.y) * layer.height,
          (tip.x - prev.x) * layer.width
        );
        const arrowLen = 9 * invScale;
        const tx = tip.x * layer.width;
        const ty = tip.y * layer.height;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(
          tx - Math.cos(ang - 0.5) * arrowLen,
          ty - Math.sin(ang - 0.5) * arrowLen
        );
        ctx.moveTo(tx, ty);
        ctx.lineTo(
          tx - Math.cos(ang + 0.5) * arrowLen,
          ty - Math.sin(ang + 0.5) * arrowLen
        );
        ctx.stroke();
      }

      // Root & waypoints
      path.points.forEach((pt, idx) => {
        ctx.beginPath();
        ctx.arc(
          pt.x * layer.width,
          pt.y * layer.height,
          (idx === 0 ? 5.2 : 3.8) * invScale,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = idx === 0 ? '#ec4899' : '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 1.5 * invScale;
        ctx.stroke();
      });
      ctx.restore();
    });
  }

  // 3c. INTERACTIVE PEN-PATH FLAME OVERLAYS
  if (layer.other?.flame) {
    drawFlamePathOverlays(ctx, layer, tool, invScale);
  }

  // 3d. INTERACTIVE ISOLATED REGION-PART POLYGONS, PIVOTS & MOTION PINS
  drawRegionPartsOverlays(ctx, layer, tool, invScale, opts.regionDraftPoints);

  ctx.restore();
}
