import type {
  BasicAnimationConfig,
  CopiedEffectBundle,
  DisplacementConfig,
  EditorLayer,
  HairFlowConfig,
  LightningConfig,
  OuterGlowConfig,
  ParticleConfig,
  Point2D,
  RegionPartsConfig,
  SkeletonConfig,
  SweepLightConfig,
  TyndallLightConfig,
} from '../types/svga';
import { cloneOtherEffects } from '../engine/flamePathEngine';
import { cloneFxMotionConfig } from '../engine/fxMotionEngine';

export interface AnimatedTransform {
  tx: number;
  ty: number;
  scale: number;
  scaleX: number;
  scaleY: number;
  skewXDeg: number;
  skewYDeg: number;
  rotationDeg: number;
  opacity: number;
}

export function createDefaultBasic(): BasicAnimationConfig {
  return {
    floatEnabled: false,
    floatSpeed: 1.0,
    floatAmplitude: 12,
    floatDirection: 90,
    floatOffset: 0,
    swayEnabled: false,
    swaySpeed: 1.0,
    swayAmplitude: 8,
    swayOffset: 0,
    scaleEnabled: false,
    scaleSpeed: 1.0,
    scaleAmplitude: 0.1,
    scaleOffset: 0,
    rotateEnabled: false,
    rotateSpeed: 0.5,
    rotateDirection: 1,
    wingEnabled: false,
    wingSpeed: 1.0,
    wingAmplitude: 9,
    wingSoftness: 65,
    wingOffset: 0,
    wingInvert: false,
    playMode: 'loop',
  };
}

export function createDefaultSweep(): SweepLightConfig {
  return {
    enabled: false,
    clipped: true,
    shape: 'line',
    color: '#ffebb0',
    speed: 1.0,
    duration: 0.6,
    interval: 72,
    feather: 44,
    width: 36,
    angle: 30,
    hardness: 1.0,
    blendMode: 'screen',
    brighten: true,
    sparkleGrain: false,
    rimGleam1px: false,
    fourAngle: false,
  };
}

export function createDefaultGlow(): OuterGlowConfig {
  return {
    enabled: false,
    colorMode: 'solid',
    primaryColor: '#ffe7a0',
    secondaryColor: '#9f7aea',
    haloCount: 50,
    intensity: 1.15,
    edgeClarity: 0.85,
    innerGlowStrength: 0.57,
    rayCount: 12,
    rayLength: 25,
    laserInnerOffset: 28,
    laserLength: 32,
    flickerSpeed: 1.0,
    haloWidth: 4.2,
    startOffset: -6,
    innerRange: 1,
    spotRange: 10,
    randomArrange: 0,
    particleSize: 1.25,
    particleLife: 70,
    particleSpeed: 1.2,
    particleRandom: 0.65,
    blendMode: 'screen',
    dynamicFlicker: true,
  };
}

export function createDefaultHairFlow(): HairFlowConfig {
  return {
    enabled: false,
    staticMaskEnabled: false,
    staticMaskPoints: [],
    paths: [],
    activePathId: null,
    softness: 10,
    showGuides: true,
  };
}

export function createDefaultSkeleton(): SkeletonConfig {
  return {
    enabled: false,
    template: 'custom',
    joints: [],
    branches: [],
    activeBranchId: null,
    activeJointId: null,
    meshDensity: 26,
    showBones: true,
    showWeights: false,
  };
}

export function createDefaultLightning(canvasWidth = 420, canvasHeight = 420): LightningConfig {
  const id = `bolt_${Date.now().toString(36)}`;
  return {
    channels: [
      {
        id,
        name: '闪电通道 1',
        start: { x: Math.round(canvasWidth * 0.28), y: Math.round(canvasHeight * 0.25) },
        end: { x: Math.round(canvasWidth * 0.72), y: Math.round(canvasHeight * 0.75) },
        color: '#60a5fa',
        glowColor: '#38bdf8',
        width: 2.6,
        branchEnabled: true,
        branchDensity: 55,
        jaggedness: 24,
        speed: 1.6,
        opacity: 95,
        flicker: 45,
        seed: 7331,
      },
    ],
    activeChannelId: id,
    showHandles: true,
  };
}

export function createDefaultDisplacement(): DisplacementConfig {
  return {
    enabled: false,
    mode: 'wave',
    waveType: 'ripple',
    amplitude: 6,
    frequency: 4,
    speed: 1.2,
    direction: 0,
    hairFlow: createDefaultHairFlow(),
  };
}

export function createDefaultParticle(sourceLayerId: string | null = null): ParticleConfig {
  return {
    mode: 'emit',
    fieldStrength: 45,
    influenceRange: 33,
    sourceLayerId,
    guidePath: [],
    showGuidePath: true,
    emitAngle: 270,
    spreadAngle: 45,
    spreadRange: 20,
    shape: 'sparkle',
    color: '#fff4cc',
    count: 30,
    size: 8,
    speed: 1.0,
    randomness: 0.55,
    lifeCycle: 1.0,
    fadeOut: 0.3,
    twinkleFreq: 2.0,
    seed: 104729,
  };
}

export function createDefaultTyndallLight(originX = 34, originY = 27.2): TyndallLightConfig {
  return {
    originX,
    originY,
    rayCount: 4,
    raySpacing: 230,
    length: 343,
    direction: 55,
    spreadAngle: 57,
    falloffCurve: 'smooth',
    softness: 45,
    intensity: 90,
    dynamicEnabled: true,
    dynamicSpeed: 1.0,
    swayAmplitude: 3.0,
    decaySpeed: 100,
    nearColor: '#fff6d6',
    farColor: '#f5b942',
  };
}

/**
 * Snaps a speed multiplier to a positive integer number of full cycles over one project loop
 * so that animation state and velocity at t=0 ALWAYS match t=loopDurationSec seamlessly (zero loop cuts).
 */
export function snapLoopCycles(speed: number): number {
  return Math.max(1, Math.round(Math.abs(speed)));
}

/**
 * Computes deterministic, 100% seamlessly looping layer transform at timeSec (seconds).
 * Guarantees state(0) === state(loopDurationSec) so SVGA loops smoothly with zero stutter or jump.
 */
export function evaluateBasicTransform(
  layer: Pick<EditorLayer, 'x' | 'y' | 'scale' | 'rotation' | 'opacity' | 'basic'>,
  timeSec: number,
  loopDurationSec = 3.0
): AnimatedTransform {
  let tx = layer.x;
  let ty = layer.y;
  let scale = layer.scale;
  let scaleX = layer.scale;
  let scaleY = layer.scale;
  let skewXDeg = 0;
  let skewYDeg = 0;
  let rotationDeg = layer.rotation;
  const opacity = layer.opacity;
  const b = layer.basic;

  const safeDur = Math.max(0.2, loopDurationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur; // [0, 1)
  const tau = Math.PI * 2;

  if (b.floatEnabled) {
    const cycles = snapLoopCycles(b.floatSpeed);
    const phase = loopProgress * tau * cycles + (b.floatOffset / 100) * tau;
    const wave = Math.sin(phase);
    const rad = (b.floatDirection * Math.PI) / 180;
    tx += Math.cos(rad) * wave * b.floatAmplitude;
    ty += Math.sin(rad) * wave * b.floatAmplitude;
  }

  if (b.swayEnabled) {
    const cycles = snapLoopCycles(b.swaySpeed);
    const phase = loopProgress * tau * cycles + (b.swayOffset / 100) * tau;
    const sign = b.swayInvert ? -1 : 1;
    rotationDeg += Math.sin(phase) * b.swayAmplitude * sign;
  }

  if (b.scaleEnabled) {
    const cycles = snapLoopCycles(b.scaleSpeed);
    const phase = loopProgress * tau * cycles + (b.scaleOffset / 100) * tau;
    const mult = 1 + Math.sin(phase) * b.scaleAmplitude;
    scale *= mult;
    scaleX *= mult;
    scaleY *= mult;
  }

  if (b.rotateEnabled) {
    const cycles = snapLoopCycles(b.rotateSpeed);
    rotationDeg += loopProgress * 360 * cycles * b.rotateDirection;
  }

  // Relaxed / Soft Wing Flap (100% pure 2D affine matrix: root pivot + organic beat + phase-lagged feather shear + elastic breath)
  // Exported natively as SVGA 2.0 Transform(a,b,c,d,tx,ty) with ZERO frame baking!
  if (b.wingEnabled) {
    const cycles = snapLoopCycles(b.wingSpeed ?? 1.0);
    const phase = loopProgress * tau * cycles + ((b.wingOffset ?? 0) / 100) * tau;
    const amp = b.wingAmplitude ?? 9;
    const softness = Math.max(0, Math.min(100, b.wingSoftness ?? 65)) / 100;
    const sign = b.wingInvert ? -1 : 1;

    // Organic relaxed wing stroke: smooth glide with slight lingering apex & gentle recovery
    const flapWave = (Math.sin(phase) + 0.16 * Math.sin(2 * phase)) / 1.12;
    rotationDeg += flapWave * amp * sign;

    // Phase-lagged feather flex (2D shear/skew) creates silky, weightless "relaxed wing" bend
    const lagPhase = phase - 1.25;
    const flexFactor = softness * Math.max(0.35, amp / 10);
    skewYDeg += Math.sin(lagPhase) * flexFactor * 7.2 * sign;
    skewXDeg += Math.cos(lagPhase) * flexFactor * 3.0 * sign;

    // Gentle non-uniform elastic breath around the root anchor (span unfolds on downstroke, softens on lift)
    const stretch = Math.sin(phase - 0.55) * softness * 0.08;
    scaleX *= 1 + stretch;
    scaleY *= 1 - stretch * 0.42;
  }

  return {
    tx,
    ty,
    scale: Math.max(0.05, scale),
    scaleX: Math.max(0.05, scaleX),
    scaleY: Math.max(0.05, scaleY),
    skewXDeg,
    skewYDeg,
    rotationDeg,
    opacity,
  };
}

/**
 * Checks whether setting `childId.parentId = candidateParentId` would introduce a circular parent reference.
 */
export function wouldCreateParentCycle(
  layers: Array<Pick<EditorLayer, 'id' | 'parentId'>>,
  childId: string,
  candidateParentId: string | null | undefined
): boolean {
  if (!candidateParentId) return false;
  if (candidateParentId === childId) return true;
  const byId = new Map(layers.map((l) => [l.id, l]));
  const visited = new Set<string>([childId]);
  let curr: string | null | undefined = candidateParentId;
  while (curr) {
    if (visited.has(curr)) return true;
    visited.add(curr);
    curr = byId.get(curr)?.parentId ?? null;
  }
  return false;
}

/**
 * Evaluates a layer's animated transform INCLUDING inherited animated motion from its parent chain
 * (`绑定父子集` / Parent-Child Binding).
 *
 * Uses parent's animated DELTA relative to its static rest pose so linking layers in-place
 * never shifts their static composition, while floating/swaying/scaling/rotating the parent
 * smoothly carries all bound children rigidly with it!
 */
export function evaluateWorldTransform(
  layer: EditorLayer,
  allLayers: EditorLayer[],
  timeSec: number,
  loopDurationSec = 3.0,
  frozenLayerId?: string | null
): AnimatedTransform {
  const baseAnim: AnimatedTransform =
    frozenLayerId && layer.id === frozenLayerId
      ? {
          tx: layer.x,
          ty: layer.y,
          scale: Math.max(0.05, layer.scale),
          scaleX: Math.max(0.05, layer.scale),
          scaleY: Math.max(0.05, layer.scale),
          skewXDeg: 0,
          skewYDeg: 0,
          rotationDeg: layer.rotation,
          opacity: layer.opacity,
        }
      : evaluateBasicTransform(layer, timeSec, loopDurationSec);

  if (!layer.parentId) return baseAnim;

  const byId = new Map(allLayers.map((l) => [l.id, l]));
  // Build ancestor chain from immediate parent up to root (cycle-safe)
  const chain: EditorLayer[] = [];
  const visited = new Set<string>([layer.id]);
  let pid: string | null | undefined = layer.parentId;
  while (pid && !visited.has(pid)) {
    visited.add(pid);
    const parent = byId.get(pid);
    if (!parent) break;
    chain.push(parent);
    pid = parent.parentId;
  }
  if (chain.length === 0) return baseAnim;

  let tx = baseAnim.tx;
  let ty = baseAnim.ty;
  let scale = baseAnim.scale;
  let scaleX = baseAnim.scaleX;
  let scaleY = baseAnim.scaleY;
  let rotationDeg = baseAnim.rotationDeg;
  let opacity = baseAnim.opacity;

  const childAx = ((layer.anchorX ?? 50) / 100) * layer.width;
  const childAy = ((layer.anchorY ?? 50) / 100) * layer.height;

  // Apply each ancestor's animated delta around that ancestor's rest pivot
  for (const parent of chain) {
    const pAnim =
      frozenLayerId && parent.id === frozenLayerId
        ? {
            tx: parent.x,
            ty: parent.y,
            scale: Math.max(0.05, parent.scale),
            scaleX: Math.max(0.05, parent.scale),
            scaleY: Math.max(0.05, parent.scale),
            skewXDeg: 0,
            skewYDeg: 0,
            rotationDeg: parent.rotation,
            opacity: parent.opacity,
          }
        : evaluateBasicTransform(parent, timeSec, loopDurationSec);

    const pAx = ((parent.anchorX ?? 50) / 100) * parent.width;
    const pAy = ((parent.anchorY ?? 50) / 100) * parent.height;
    const pRestPivotX = parent.x + pAx;
    const pRestPivotY = parent.y + pAy;
    const pAnimPivotX = pAnim.tx + pAx;
    const pAnimPivotY = pAnim.ty + pAy;

    const pSafeBaseScale = Math.max(0.05, parent.scale);
    const dScaleX = pAnim.scaleX / pSafeBaseScale;
    const dScaleY = pAnim.scaleY / pSafeBaseScale;
    const dScale = pAnim.scale / pSafeBaseScale;
    const dRotDeg = pAnim.rotationDeg - parent.rotation;
    const dRad = (dRotDeg * Math.PI) / 180;
    const cos = Math.cos(dRad);
    const sin = Math.sin(dRad);

    // Orbit child pivot around parent pivot by parent's delta scale + delta rotation + delta translation
    const childPivotX = tx + childAx;
    const childPivotY = ty + childAy;
    const relX = (childPivotX - pRestPivotX) * dScaleX;
    const relY = (childPivotY - pRestPivotY) * dScaleY;
    const rotRelX = relX * cos - relY * sin;
    const rotRelY = relX * sin + relY * cos;

    tx = pAnimPivotX + rotRelX - childAx;
    ty = pAnimPivotY + rotRelY - childAy;
    scale *= dScale;
    scaleX *= dScaleX;
    scaleY *= dScaleY;
    rotationDeg += dRotDeg;
    opacity *= Math.max(0, Math.min(1, pAnim.opacity / Math.max(0.01, parent.opacity)));
  }

  return {
    tx,
    ty,
    scale: Math.max(0.05, scale),
    scaleX: Math.max(0.05, scaleX),
    scaleY: Math.max(0.05, scaleY),
    skewXDeg: baseAnim.skewXDeg,
    skewYDeg: baseAnim.skewYDeg,
    rotationDeg,
    opacity: Math.max(0, Math.min(1, opacity)),
  };
}

/**
 * Samples a smooth Catmull-Rom point along a polyline guide path at normalized progress t in [0, 1].
 */
export function sampleGuidePath(points: Point2D[], t: number): { point: Point2D; tangent: Point2D } {
  if (points.length === 0) {
    return { point: { x: 0, y: 0 }, tangent: { x: 1, y: 0 } };
  }
  if (points.length === 1) {
    return { point: { ...points[0] }, tangent: { x: 1, y: 0 } };
  }

  const clamped = Math.max(0, Math.min(1, t));
  const segCount = points.length - 1;
  const scaled = clamped * segCount;
  const segIndex = Math.min(segCount - 1, Math.floor(scaled));
  const u = scaled - segIndex;

  const p0 = points[Math.max(0, segIndex - 1)];
  const p1 = points[segIndex];
  const p2 = points[Math.min(points.length - 1, segIndex + 1)];
  const p3 = points[Math.min(points.length - 1, segIndex + 2)];

  const u2 = u * u;
  const u3 = u2 * u;

  const x =
    0.5 *
    (2 * p1.x +
      (-p0.x + p2.x) * u +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3);

  const y =
    0.5 *
    (2 * p1.y +
      (-p0.y + p2.y) * u +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3);

  const dx =
    0.5 *
    ((-p0.x + p2.x) +
      2 * (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u +
      3 * (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u2);

  const dy =
    0.5 *
    ((-p0.y + p2.y) +
      2 * (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u +
      3 * (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u2);

  const len = Math.hypot(dx, dy) || 1;
  return {
    point: { x, y },
    tangent: { x: dx / len, y: dy / len },
  };
}

/**
 * Deterministic PRNG (Mulberry32) for consistent particle layouts and previews.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds the human-readable Chinese effect subtitle shown under each layer in the left sidebar.
 */
export function formatLayerSubtitle(layer: EditorLayer): string {
  if (layer.type === 'particle' && layer.particle) {
    const modeMap: Record<ParticleConfig['mode'], string> = {
      fall: '飘落',
      emit: '发射',
      flame: '火焰升腾',
      wave: '波浪流动',
      vortex: '漩涡融合',
      twinkle: '闪烁星星',
    };
    return `粒子 / ${modeMap[layer.particle.mode]}`;
  }

  if (layer.type === 'sequence' && layer.sequence) {
    return `序列帧 / ${layer.sequence.frameCount} 帧 / ${layer.sequence.speed.toFixed(1)}x`;
  }

  if (layer.type === 'light' && layer.light) {
    return `光源 / ${layer.light.rayCount} 光片 / ${Math.round(layer.light.spreadAngle)}°`;
  }

  if (layer.type === 'lightning' && layer.lightning) {
    return `闪电 / ${layer.lightning.channels.length} 通道`;
  }

  const tags: string[] = [];
  if (layer.skeleton?.enabled && layer.skeleton.joints.length >= 2) tags.push('骨骼');
  if (layer.displacement.hairFlow?.enabled && layer.displacement.hairFlow.paths.length > 0) {
    tags.push('毛发飘动');
  }
  if (layer.basic.wingEnabled) tags.push('羽翼柔动');
  if (layer.basic.swayEnabled) tags.push('左右摇摆');
  if (layer.basic.floatEnabled) tags.push('上下浮动');
  if (layer.basic.scaleEnabled) tags.push('呼吸缩放');
  if (layer.basic.rotateEnabled) tags.push('持续旋转');
  if (layer.sweep.enabled) tags.push('扫光');
  if (layer.glow.enabled) tags.push('发光');
  if (layer.displacement.enabled) tags.push('置换');
  if (layer.other?.flame.enabled && layer.other.flame.paths.some((p) => !p.hidden && p.points.length >= 2)) {
    tags.push('火焰路径');
  }
  if (layer.other?.flash.enabled) tags.push('闪光');
  if (layer.other?.glitch.enabled) tags.push('故障风');
  if (layer.fxMotion?.enabled) tags.push('智能动效');
  if (layer.regionParts?.enabled && layer.regionParts.parts.some((p) => !p.hidden && p.closed)) {
    tags.push('局部动效');
  }

  if (tags.length === 0) {
    return '图片 / 无动效';
  }
  return `图片 / ${tags.join(' + ')}`;
}

function cloneSkeletonConfig(skel?: SkeletonConfig): SkeletonConfig | undefined {
  if (!skel) return undefined;
  return {
    ...skel,
    joints: skel.joints.map((j) => ({ ...j })),
    branches: skel.branches.map((b) => ({
      ...b,
      weightPolygon: b.weightPolygon.map((pt) => ({ ...pt })),
    })),
  };
}

function cloneHairFlowConfig(hair?: HairFlowConfig): HairFlowConfig | undefined {
  if (!hair) return undefined;
  return {
    ...hair,
    staticMaskPoints: hair.staticMaskPoints.map((pt) => ({ ...pt })),
    paths: hair.paths.map((p) => ({
      ...p,
      points: p.points.map((pt) => ({ ...pt })),
    })),
  };
}

function cloneRegionPartsConfig(rp?: RegionPartsConfig): RegionPartsConfig | undefined {
  if (!rp) return undefined;
  return {
    ...rp,
    parts: rp.parts.map((p) => ({
      ...p,
      points: p.points.map((pt) => ({ ...pt })),
      pivot: { ...p.pivot },
      pins: p.pins.map((pin) => ({ ...pin })),
      effects: p.effects ? { ...p.effects } : undefined,
    })),
  };
}

/**
 * Copies effect configs from a source layer.
 */
export function extractEffectBundle(layer: EditorLayer): CopiedEffectBundle {
  return {
    sourceName: layer.name,
    basic: { ...layer.basic },
    sweep: { ...layer.sweep },
    glow: { ...layer.glow },
    displacement: {
      ...layer.displacement,
      hairFlow: cloneHairFlowConfig(layer.displacement.hairFlow),
    },
    skeleton: cloneSkeletonConfig(layer.skeleton),
    other: cloneOtherEffects(layer.other),
    fxMotion: cloneFxMotionConfig(layer.fxMotion),
    regionParts: cloneRegionPartsConfig(layer.regionParts),
  };
}

/**
 * Applies a copied effect bundle onto a target layer immutably.
 */
export function applyEffectBundle(layer: EditorLayer, bundle: CopiedEffectBundle): EditorLayer {
  return {
    ...layer,
    basic: { ...bundle.basic },
    sweep: { ...bundle.sweep },
    glow: { ...bundle.glow },
    displacement: {
      ...bundle.displacement,
      hairFlow: cloneHairFlowConfig(bundle.displacement.hairFlow),
    },
    skeleton: bundle.skeleton ? cloneSkeletonConfig(bundle.skeleton) : layer.skeleton,
    other: bundle.other ? cloneOtherEffects(bundle.other) : layer.other,
    fxMotion: bundle.fxMotion ? cloneFxMotionConfig(bundle.fxMotion) : layer.fxMotion,
    regionParts: bundle.regionParts ? cloneRegionPartsConfig(bundle.regionParts) : layer.regionParts,
  };
}

/**
 * Resets all effects on a layer back to defaults.
 */
export function resetLayerEffects(layer: EditorLayer): EditorLayer {
  return {
    ...layer,
    basic: createDefaultBasic(),
    sweep: createDefaultSweep(),
    glow: createDefaultGlow(),
    displacement: createDefaultDisplacement(),
    skeleton: createDefaultSkeleton(),
    other: undefined,
    fxMotion: undefined,
    regionParts: undefined,
    particle: layer.type === 'particle' ? createDefaultParticle(layer.particle?.sourceLayerId ?? null) : layer.particle,
    light: layer.type === 'light' ? createDefaultTyndallLight() : layer.light,
  };
}

function normalizeDeg180(deg: number): number {
  let d = deg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/**
 * Creates a horizontally (X: Left <-> Right) or vertically (Y: Top <-> Bottom) mirrored clone
 * of a layer across the canvas center axis with symmetrical opposite motion and shared artwork asset.
 */
export function createMirroredLayer(
  layer: EditorLayer,
  canvasWidth: number,
  newId = `layer-mirror-${Date.now()}`,
  axis: 'x' | 'y' = 'x',
  canvasHeight: number = canvasWidth
): EditorLayer {
  const isVertical = axis === 'y';
  const mirroredX = isVertical ? layer.x : Math.round(canvasWidth - (layer.x + layer.width));
  const mirroredY = isVertical ? Math.round(canvasHeight - (layer.y + layer.height)) : layer.y;
  const mirroredFloatDir = isVertical
    ? normalizeDeg180(-layer.basic.floatDirection)
    : normalizeDeg180(180 - layer.basic.floatDirection);

  return {
    ...layer,
    id: newId,
    name: `${layer.name} (${isVertical ? '镜像Y' : '镜像'})`,
    x:
      layer.type === 'particle' || layer.type === 'light' || layer.type === 'lightning'
        ? layer.x
        : mirroredX,
    y:
      layer.type === 'particle' || layer.type === 'light' || layer.type === 'lightning'
        ? layer.y
        : mirroredY,
    flipX: isVertical ? layer.flipX : !layer.flipX,
    flipY: isVertical ? !layer.flipY : layer.flipY,
    anchorX: isVertical ? layer.anchorX : Number((100 - layer.anchorX).toFixed(1)),
    anchorY: isVertical ? Number((100 - layer.anchorY).toFixed(1)) : layer.anchorY,
    rotation: -layer.rotation,
    basic: {
      ...layer.basic,
      floatDirection: mirroredFloatDir,
      swayInvert: !layer.basic.swayInvert,
      wingInvert: !layer.basic.wingInvert,
      rotateDirection: (layer.basic.rotateDirection === 1 ? -1 : 1) as 1 | -1,
    },
    // Because flipX/flipY mirrors the layer's local coordinate space (artwork, skeleton & hair flow),
    // keeping local skeleton/hair coords identical while toggling flipX or flipY mirrors them symmetrically!
    sweep: {
      ...layer.sweep,
    },
    glow: { ...layer.glow },
    displacement: {
      ...layer.displacement,
      direction: isVertical
        ? (360 - (layer.displacement.direction % 360)) % 360
        : (180 - layer.displacement.direction + 360) % 360,
      hairFlow: cloneHairFlowConfig(layer.displacement.hairFlow),
    },
    skeleton: cloneSkeletonConfig(layer.skeleton),
    other: cloneOtherEffects(layer.other),
    fxMotion: cloneFxMotionConfig(layer.fxMotion),
    regionParts: cloneRegionPartsConfig(layer.regionParts),
    light: layer.light
      ? {
          ...layer.light,
          originX: isVertical ? layer.light.originX : Number((100 - layer.light.originX).toFixed(1)),
          originY: isVertical ? Number((100 - layer.light.originY).toFixed(1)) : layer.light.originY,
          direction: isVertical
            ? (360 - (layer.light.direction % 360)) % 360
            : (180 - layer.light.direction + 360) % 360,
        }
      : undefined,
    lightning: layer.lightning
      ? {
          ...layer.lightning,
          channels: layer.lightning.channels.map((ch) => ({
            ...ch,
            start: {
              x: isVertical ? ch.start.x : Math.round(canvasWidth - ch.start.x),
              y: isVertical ? Math.round(canvasHeight - ch.start.y) : ch.start.y,
            },
            end: {
              x: isVertical ? ch.end.x : Math.round(canvasWidth - ch.end.x),
              y: isVertical ? Math.round(canvasHeight - ch.end.y) : ch.end.y,
            },
          })),
        }
      : undefined,
    particle: layer.particle
      ? {
          ...layer.particle,
          emitAngle: isVertical
            ? (360 - (layer.particle.emitAngle % 360)) % 360
            : (180 - layer.particle.emitAngle + 360) % 360,
          guidePath: layer.particle.guidePath.map((pt) => ({
            x: isVertical ? pt.x : Math.round(canvasWidth - pt.x),
            y: isVertical ? Math.round(canvasHeight - pt.y) : pt.y,
          })),
        }
      : undefined,
    sequence: layer.sequence ? { ...layer.sequence } : undefined,
  };
}

/**
 * Convenience helper for vertically mirrored clones (Top <-> Bottom).
 */
export function createVerticalMirroredLayer(
  layer: EditorLayer,
  canvasHeight: number,
  newId?: string
): EditorLayer {
  return createMirroredLayer(layer, canvasHeight, newId, 'y', canvasHeight);
}

/**
 * Inserts a horizontally or vertically mirrored clone immediately adjacent to the source layer in Z-order
 * rather than jumping to the top of the layer stack.
 */
export function insertMirroredLayerAdjacent(
  layers: EditorLayer[],
  sourceId: string,
  canvasWidth: number,
  newId: string,
  axis: 'x' | 'y' = 'x',
  canvasHeight: number = canvasWidth
): { layers: EditorLayer[]; mirrored: EditorLayer | null } {
  const idx = layers.findIndex((l) => l.id === sourceId);
  if (idx === -1) return { layers, mirrored: null };
  const mirrored = createMirroredLayer(layers[idx], canvasWidth, newId, axis, canvasHeight);
  const next = [...layers];
  next.splice(idx + 1, 0, mirrored);
  return { layers: next, mirrored };
}

/**
 * Duplicates a layer in place at the exact same position, vertical level, and adjacent Z-order.
 */
export function insertDuplicatedLayerAdjacent(
  layers: EditorLayer[],
  sourceId: string,
  newId: string
): { layers: EditorLayer[]; duplicated: EditorLayer | null } {
  const idx = layers.findIndex((l) => l.id === sourceId);
  if (idx === -1) return { layers, duplicated: null };
  const source = layers[idx];
  const duplicated: EditorLayer = {
    ...source,
    id: newId,
    name: `${source.name} (副本)`,
    basic: { ...source.basic },
    sweep: { ...source.sweep },
    glow: { ...source.glow },
    displacement: {
      ...source.displacement,
      hairFlow: cloneHairFlowConfig(source.displacement.hairFlow),
    },
    skeleton: cloneSkeletonConfig(source.skeleton),
    other: cloneOtherEffects(source.other),
    fxMotion: cloneFxMotionConfig(source.fxMotion),
    regionParts: cloneRegionPartsConfig(source.regionParts),
    light: source.light ? { ...source.light } : undefined,
    lightning: source.lightning
      ? {
          ...source.lightning,
          channels: source.lightning.channels.map((ch) => ({
            ...ch,
            start: { ...ch.start },
            end: { ...ch.end },
          })),
        }
      : undefined,
    particle: source.particle
      ? {
          ...source.particle,
          guidePath: source.particle.guidePath.map((pt) => ({ ...pt })),
        }
      : undefined,
    sequence: source.sequence
      ? {
          ...source.sequence,
          customFrames: source.sequence.customFrames ? [...source.sequence.customFrames] : undefined,
        }
      : undefined,
  };
  const next = [...layers];
  next.splice(idx + 1, 0, duplicated);
  return { layers: next, duplicated };
}

/**
 * Estimates decoded GPU/RAM bitmap texture memory in MB (RGBA 4 bytes per pixel).
 */
export function estimateSvgaMemoryMB(
  sprites: Array<{ width: number; height: number }>
): number {
  const totalBytes = sprites.reduce((acc, s) => acc + Math.max(1, s.width) * Math.max(1, s.height) * 4, 0);
  return Number((totalBytes / (1024 * 1024)).toFixed(2));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getTimestamp(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `[${hh}:${mm}:${ss}]`;
}

/**
 * Resizes or re-centers all canvas layers when the project canvas dimensions change.
 * - scaleContent=true: scales positions, layer sizes, and particle guide paths uniformly while centering.
 * - scaleContent=false: preserves layer pixel dimensions and shifts layers so the composition stays centered.
 */
export function resizeLayersForCanvas(
  layers: EditorLayer[],
  oldWidth: number,
  oldHeight: number,
  newWidth: number,
  newHeight: number,
  scaleContent: boolean
): EditorLayer[] {
  const safeOldW = Math.max(1, oldWidth);
  const safeOldH = Math.max(1, oldHeight);
  const safeNewW = Math.max(100, Math.round(newWidth));
  const safeNewH = Math.max(100, Math.round(newHeight));

  const scale = scaleContent ? Math.min(safeNewW / safeOldW, safeNewH / safeOldH) : 1;
  const offsetX = (safeNewW - safeOldW * scale) / 2;
  const offsetY = (safeNewH - safeOldH * scale) / 2;

  return layers.map((layer) => {
    if (layer.type === 'light') {
      return {
        ...layer,
        x: 0,
        y: 0,
        width: safeNewW,
        height: safeNewH,
      };
    }

    if (layer.type === 'particle') {
      return {
        ...layer,
        x: 0,
        y: 0,
        width: safeNewW,
        height: safeNewH,
        particle: layer.particle
          ? {
              ...layer.particle,
              guidePath: layer.particle.guidePath.map((pt) => ({
                x: Math.round(pt.x * scale + offsetX),
                y: Math.round(pt.y * scale + offsetY),
              })),
            }
          : layer.particle,
      };
    }

    if (layer.type === 'lightning') {
      return {
        ...layer,
        x: 0,
        y: 0,
        width: safeNewW,
        height: safeNewH,
        lightning: layer.lightning
          ? {
              ...layer.lightning,
              channels: layer.lightning.channels.map((ch) => ({
                ...ch,
                start: {
                  x: Math.round(ch.start.x * scale + offsetX),
                  y: Math.round(ch.start.y * scale + offsetY),
                },
                end: {
                  x: Math.round(ch.end.x * scale + offsetX),
                  y: Math.round(ch.end.y * scale + offsetY),
                },
              })),
            }
          : layer.lightning,
      };
    }

    return {
      ...layer,
      x: Math.round(layer.x * scale + offsetX),
      y: Math.round(layer.y * scale + offsetY),
      width: Math.max(8, Math.round(layer.width * scale)),
      height: Math.max(8, Math.round(layer.height * scale)),
    };
  });
}

/**
 * Reorders a layer immutably by moving sourceId immediately before ('before') or after ('after') targetId.
 * Top of list (index 0) is frontmost z-order; bottom of list is backmost.
 */
export function reorderLayer(
  layers: EditorLayer[],
  sourceId: string,
  targetId: string,
  position: 'before' | 'after'
): EditorLayer[] {
  if (sourceId === targetId) return layers;
  const sourceIdx = layers.findIndex((l) => l.id === sourceId);
  const targetIdx = layers.findIndex((l) => l.id === targetId);
  if (sourceIdx === -1 || targetIdx === -1) return layers;

  const next = [...layers];
  const [moved] = next.splice(sourceIdx, 1);
  const adjustedTargetIdx = next.findIndex((l) => l.id === targetId);
  if (adjustedTargetIdx === -1) return layers;

  const insertIdx = position === 'before' ? adjustedTargetIdx : adjustedTargetIdx + 1;
  next.splice(insertIdx, 0, moved);
  return next;
}

export interface LayerTransformGeometry {
  pivot: Point2D;
  corners: [Point2D, Point2D, Point2D, Point2D];
  rotHandle: Point2D;
  center: Point2D;
}

/**
 * Computes exact stage-space pivot, transformed corners, center, and top rotation handle
 * for a layer taking into account x, y, width, height, anchorX/Y, scale, and rotation.
 */
export function getLayerTransformGeometry(
  layer: Pick<EditorLayer, 'x' | 'y' | 'width' | 'height' | 'scale' | 'rotation' | 'anchorX' | 'anchorY'>
): LayerTransformGeometry {
  const ax = (layer.anchorX / 100) * layer.width;
  const ay = (layer.anchorY / 100) * layer.height;
  const pivotX = layer.x + ax;
  const pivotY = layer.y + ay;
  const scale = Math.max(0.05, layer.scale);
  const rad = (layer.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const toStage = (lx: number, ly: number): Point2D => {
    const sx = (lx - ax) * scale;
    const sy = (ly - ay) * scale;
    return {
      x: pivotX + sx * cos - sy * sin,
      y: pivotY + sx * sin + sy * cos,
    };
  };

  return {
    pivot: { x: pivotX, y: pivotY },
    corners: [
      toStage(0, 0),
      toStage(layer.width, 0),
      toStage(layer.width, layer.height),
      toStage(0, layer.height),
    ],
    rotHandle: toStage(layer.width / 2, -20 / scale),
    center: toStage(layer.width / 2, layer.height / 2),
  };
}

/**
 * Exact inverse-transformed point hit test against a layer's bounding box
 * (accurately handles arbitrary scale, rotation, and custom anchor points).
 */
export function hitTestLayerPoint(
  layer: Pick<EditorLayer, 'x' | 'y' | 'width' | 'height' | 'scale' | 'rotation' | 'anchorX' | 'anchorY'>,
  pt: Point2D,
  paddingPx = 0
): boolean {
  const ax = (layer.anchorX / 100) * layer.width;
  const ay = (layer.anchorY / 100) * layer.height;
  const pivotX = layer.x + ax;
  const pivotY = layer.y + ay;
  const scale = Math.max(0.05, layer.scale);
  const rad = (-layer.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const dx = pt.x - pivotX;
  const dy = pt.y - pivotY;
  const lx = (dx * cos - dy * sin) / scale + ax;
  const ly = (dx * sin + dy * cos) / scale + ay;
  const localPad = paddingPx / scale;

  return (
    lx >= -localPad &&
    lx <= layer.width + localPad &&
    ly >= -localPad &&
    ly <= layer.height + localPad
  );
}


