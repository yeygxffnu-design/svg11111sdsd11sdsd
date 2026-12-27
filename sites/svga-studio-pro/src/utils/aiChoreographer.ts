import type {
  EditorLayer,
  ParticleDynamicMode,
  ParticleShape,
  SequenceLibraryItem,
  SweepShape,
} from '../types/svga';
import {
  createDefaultBasic,
  createDefaultDisplacement,
  createDefaultGlow,
  createDefaultParticle,
  createDefaultSweep,
  createDefaultTyndallLight,
} from './math';

export interface AiLayerPlanItem {
  layerId: string;
  recognizedAs: string;
  rationale?: string;
  anchorX?: number;
  anchorY?: number;
  basic: {
    floatEnabled: boolean;
    floatSpeed?: number;
    floatAmplitude?: number;
    floatDirection?: number;
    swayEnabled: boolean;
    swaySpeed?: number;
    swayAmplitude?: number;
    scaleEnabled: boolean;
    scaleSpeed?: number;
    scaleAmplitude?: number;
    rotateEnabled: boolean;
    rotateSpeed?: number;
    rotateDirection?: number;
    wingEnabled?: boolean;
    wingSpeed?: number;
    wingAmplitude?: number;
    wingSoftness?: number;
  };
  sweep: {
    enabled: boolean;
    clipped?: boolean;
    shape?: string;
    color?: string;
    speed?: number;
    width?: number;
    angle?: number;
    feather?: number;
    brighten?: boolean;
    sparkleGrain?: boolean;
  };
  glow: {
    enabled: boolean;
    primaryColor?: string;
    intensity?: number;
    rayCount?: number;
    rayLength?: number;
    dynamicFlicker?: boolean;
  };
  displacement: {
    enabled: boolean;
    waveType?: string;
    amplitude?: number;
    frequency?: number;
    speed?: number;
  };
}

export interface AiAnimationPlan {
  themeSummary: string;
  layerPlans: AiLayerPlanItem[];
  particles?: Array<{
    name: string;
    sourceLayerId?: string;
    mode: string;
    shape: string;
    color: string;
    count: number;
    size?: number;
    speed?: number;
    guidePath?: Array<{ x: number; y: number }>;
  }>;
  tyndallLight?: {
    enabled: boolean;
    originX?: number;
    originY?: number;
    rayCount?: number;
    length?: number;
    direction?: number;
    spreadAngle?: number;
    intensity?: number;
    nearColor?: string;
    farColor?: string;
  };
  sequences?: Array<{
    presetId: string;
    x: number;
    y: number;
    size: number;
    rotation?: number;
    opacity?: number;
  }>;
}

const VALID_SWEEP_SHAPES = new Set<SweepShape>(['line', 'arc', 'circle', 'vortex', 'custom']);
const VALID_PARTICLE_MODES = new Set<ParticleDynamicMode>([
  'fall',
  'emit',
  'flame',
  'wave',
  'vortex',
  'twinkle',
]);
const VALID_PARTICLE_SHAPES = new Set<ParticleShape>([
  'snowflake',
  'star',
  'sparkle',
  'dot',
  'bubble',
  'heart',
]);

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function safeHex(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  return /^#[0-9a-fA-F]{6}$/.test(color.trim()) ? color.trim() : fallback;
}

/**
 * Purely applies an AI-generated choreography plan onto existing image layers and constructs
 * curated particle, Tyndall light, and sequence accent layers.
 */
export function applyAiAnimationPlan(
  existingLayers: EditorLayer[],
  plan: AiAnimationPlan,
  sequenceLibrary: SequenceLibraryItem[],
  canvasWidth: number,
  canvasHeight: number
): { layers: EditorLayer[]; recognitions: Array<{ layerName: string; recognizedAs: string }> } {
  const imageLayers = existingLayers.filter((l) => l.type === 'image');
  const planById = new Map(plan.layerPlans.map((p) => [p.layerId, p]));
  const recognitions: Array<{ layerName: string; recognizedAs: string }> = [];

  const updatedImageLayers = imageLayers.map((layer) => {
    const lp = planById.get(layer.id);
    if (!lp) return layer;

    recognitions.push({ layerName: layer.name, recognizedAs: lp.recognizedAs });

    const sweepShape: SweepShape = VALID_SWEEP_SHAPES.has(lp.sweep.shape as SweepShape)
      ? (lp.sweep.shape as SweepShape)
      : 'arc';

    const waveType: 'ripple' | 'flag' | 'energy' | 'heat' =
      lp.displacement.waveType === 'flag' ||
      lp.displacement.waveType === 'energy' ||
      lp.displacement.waveType === 'heat'
        ? lp.displacement.waveType
        : 'ripple';

    // Strictly lock the layer's original placement & anchor on the canvas so AI Auto-Animate
    // NEVER moves, drifts, or shifts any piece away from its original position.
    // All animation & visual effects (in-place sway/pulse/spin, clipped sweep, outer glow,
    // displacement shimmer) run strictly in place at the layer's exact spot.
    return {
      ...layer,
      x: layer.x,
      y: layer.y,
      width: layer.width,
      height: layer.height,
      scale: layer.scale,
      rotation: layer.rotation,
      flipX: layer.flipX,
      flipY: layer.flipY,
      anchorX: layer.anchorX,
      anchorY: layer.anchorY,
      basic: {
        ...createDefaultBasic(),
        floatEnabled: false,
        floatSpeed: 1.0,
        floatAmplitude: 0,
        floatDirection: 90,
        swayEnabled: Boolean(lp.basic.swayEnabled),
        swaySpeed: clamp(lp.basic.swaySpeed ?? 1.0, 0.2, 2.5),
        swayAmplitude: clamp(lp.basic.swayAmplitude ?? 4, 1, 7),
        scaleEnabled: Boolean(lp.basic.scaleEnabled),
        scaleSpeed: clamp(lp.basic.scaleSpeed ?? 1.0, 0.2, 2.5),
        scaleAmplitude: clamp(lp.basic.scaleAmplitude ?? 0.04, 0.02, 0.08),
        rotateEnabled: Boolean(lp.basic.rotateEnabled),
        rotateSpeed: clamp(lp.basic.rotateSpeed ?? 0.4, 0.1, 2.0),
        rotateDirection: (lp.basic.rotateDirection === -1 ? -1 : 1) as 1 | -1,
        wingEnabled: Boolean(lp.basic.wingEnabled),
        wingSpeed: clamp(lp.basic.wingSpeed ?? 1.2, 0.3, 2.5),
        wingAmplitude: clamp(lp.basic.wingAmplitude ?? 8, 2, 18),
        wingSoftness: clamp(lp.basic.wingSoftness ?? 65, 20, 95),
        wingInvert: layer.flipX,
      },
      sweep: {
        ...createDefaultSweep(),
        enabled: Boolean(lp.sweep.enabled),
        clipped: lp.sweep.clipped ?? true,
        shape: sweepShape,
        color: safeHex(lp.sweep.color, '#fff6d6'),
        speed: clamp(lp.sweep.speed ?? 1.0, 0.3, 2.5),
        width: clamp(lp.sweep.width ?? 50, 15, 90),
        angle: clamp(lp.sweep.angle ?? -25, -85, 85),
        feather: clamp(lp.sweep.feather ?? 16, 4, 60),
        brighten: lp.sweep.brighten ?? true,
        sparkleGrain: Boolean(lp.sweep.sparkleGrain),
      },
      glow: {
        ...createDefaultGlow(),
        enabled: Boolean(lp.glow.enabled),
        primaryColor: safeHex(lp.glow.primaryColor, '#ffe9a8'),
        intensity: clamp(lp.glow.intensity ?? 1.15, 0.3, 2.0),
        rayCount: Math.round(clamp(lp.glow.rayCount ?? 10, 0, 24)),
        rayLength: clamp(lp.glow.rayLength ?? 25, 0, 75),
        dynamicFlicker: lp.glow.dynamicFlicker ?? true,
      },
      displacement: {
        ...createDefaultDisplacement(),
        enabled: Boolean(lp.displacement.enabled),
        waveType,
        amplitude: clamp(lp.displacement.amplitude ?? 5, 1, 15),
        frequency: clamp(lp.displacement.frequency ?? 4, 1, 10),
        speed: clamp(lp.displacement.speed ?? 1.2, 0.3, 3.0),
      },
    };
  });

  const addedFxLayers: EditorLayer[] = [];
  const validImageIds = new Set(updatedImageLayers.map((l) => l.id));

  // Add AI Sequence accents on top
  (plan.sequences ?? []).slice(0, 2).forEach((seqPlan, idx) => {
    const preset = sequenceLibrary.find((s) => s.id === seqPlan.presetId) ?? sequenceLibrary.find((s) => s.id === 'star1');
    if (!preset) return;
    const sz = Math.round(clamp(seqPlan.size || preset.defaultSize, 56, 200));
    addedFxLayers.push({
      id: `layer-ai-seq-${idx}-${Date.now()}`,
      name: preset.name,
      type: 'sequence',
      visible: true,
      x: Math.round(clamp(seqPlan.x, 0, canvasWidth - sz)),
      y: Math.round(clamp(seqPlan.y, 0, canvasHeight - sz)),
      width: sz,
      height: sz,
      scale: 1,
      rotation: Math.round(clamp(seqPlan.rotation ?? 0, -180, 180)),
      flipX: false,
      flipY: false,
      opacity: clamp((seqPlan.opacity ?? 90) / 100, 0.3, 1),
      anchorX: 50,
      anchorY: 50,
      basic: createDefaultBasic(),
      sweep: createDefaultSweep(),
      glow: createDefaultGlow(),
      displacement: createDefaultDisplacement(),
      sequence: {
        presetId: preset.id,
        frameCount: preset.frameCount,
        speed: 1.0,
        opacity: Math.round(clamp(seqPlan.opacity ?? 90, 30, 100)),
        hue: 0,
        brightness: 100,
        playMode: 'loop',
        placement: 'front',
        customFrames: preset.previewFrames,
      },
    });
  });

  // Add AI Tyndall Light Beam
  if (plan.tyndallLight?.enabled) {
    const tl = plan.tyndallLight;
    addedFxLayers.push({
      id: `layer-ai-light-${Date.now()}`,
      name: '光源',
      type: 'light',
      visible: true,
      x: 0,
      y: 0,
      width: canvasWidth,
      height: canvasHeight,
      scale: 1,
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      anchorX: 50,
      anchorY: 50,
      basic: createDefaultBasic(),
      sweep: createDefaultSweep(),
      glow: createDefaultGlow(),
      displacement: createDefaultDisplacement(),
      light: {
        ...createDefaultTyndallLight(
          Number(clamp(tl.originX ?? 32, 5, 95).toFixed(1)),
          Number(clamp(tl.originY ?? 28, 5, 95).toFixed(1))
        ),
        rayCount: Math.round(clamp(tl.rayCount ?? 4, 2, 8)),
        length: Math.round(clamp(tl.length ?? 320, 120, 560)),
        direction: Math.round(clamp(tl.direction ?? 55, 0, 360)),
        spreadAngle: Math.round(clamp(tl.spreadAngle ?? 55, 15, 120)),
        intensity: Math.round(clamp(tl.intensity ?? 80, 30, 95)),
        nearColor: safeHex(tl.nearColor, '#fff6d6'),
        farColor: safeHex(tl.farColor, '#f5b942'),
      },
    });
  }

  // Add AI Particle streams
  (plan.particles ?? []).slice(0, 2).forEach((pPlan, idx) => {
    const mode: ParticleDynamicMode = VALID_PARTICLE_MODES.has(pPlan.mode as ParticleDynamicMode)
      ? (pPlan.mode as ParticleDynamicMode)
      : 'emit';
    const shape: ParticleShape = VALID_PARTICLE_SHAPES.has(pPlan.shape as ParticleShape)
      ? (pPlan.shape as ParticleShape)
      : 'sparkle';
    const sourceLayerId =
      pPlan.sourceLayerId && validImageIds.has(pPlan.sourceLayerId)
        ? pPlan.sourceLayerId
        : updatedImageLayers[0]?.id ?? null;

    const guidePath = (pPlan.guidePath ?? [])
      .slice(0, 6)
      .map((pt) => ({
        x: Math.round(clamp(pt.x, 8, canvasWidth - 8)),
        y: Math.round(clamp(pt.y, 8, canvasHeight - 8)),
      }));

    addedFxLayers.push({
      id: `layer-ai-particle-${idx}-${Date.now()}`,
      name: pPlan.name || `粒子 ${idx + 1}`,
      type: 'particle',
      visible: true,
      x: 0,
      y: 0,
      width: canvasWidth,
      height: canvasHeight,
      scale: 1,
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      anchorX: 50,
      anchorY: 50,
      basic: createDefaultBasic(),
      sweep: createDefaultSweep(),
      glow: createDefaultGlow(),
      displacement: createDefaultDisplacement(),
      particle: {
        ...createDefaultParticle(sourceLayerId),
        mode,
        shape,
        color: safeHex(pPlan.color, '#fff2c2'),
        count: Math.round(clamp(pPlan.count ?? 26, 8, 65)),
        size: Math.round(clamp(pPlan.size ?? 7, 3, 14)),
        speed: clamp(pPlan.speed ?? 1.0, 0.4, 2.2),
        guidePath,
        showGuidePath: false,
        seed: Math.floor(Math.random() * 80000) + 10000 + idx * 7919,
      },
    });
  });

  return {
    layers: [...addedFxLayers, ...updatedImageLayers],
    recognitions,
  };
}
