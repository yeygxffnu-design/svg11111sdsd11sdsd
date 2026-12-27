export type LayerType = 'image' | 'particle' | 'sequence' | 'light' | 'lightning';

export type EffectTab =
  | 'basic'
  | 'sweep'
  | 'glow'
  | 'skeleton'
  | 'displacement'
  | 'sequence'
  | 'particle'
  | 'light'
  | 'lightning'
  | 'other'
  | 'animate'
  | 'parts';

export type CanvasToolMode =
  | 'select'
  | 'draw-path'
  | 'pick-anchor'
  | 'pick-light'
  | 'skeleton-draw'
  | 'skeleton-branch'
  | 'skeleton-new-chain'
  | 'skeleton-weight'
  | 'hair-mask'
  | 'hair-path'
  | 'lightning-draw'
  | 'flame-path'
  | 'region-draw'
  | 'region-smart'
  | 'region-pin';

export type PlayMode = 'loop' | 'pingpong' | 'once';

export type CanvasBgMode = 'checker' | 'black' | 'white';

export type ExportQualityMode = 'high' | 'balanced' | 'compact';

export type Locale = 'zh' | 'ar' | 'en';

export interface Point2D {
  x: number;
  y: number;
}

export interface BasicAnimationConfig {
  floatEnabled: boolean;
  floatSpeed: number;
  floatAmplitude: number;
  floatDirection: number; // degrees
  floatOffset: number; // 0-100%

  swayEnabled: boolean;
  swaySpeed: number;
  swayAmplitude: number; // degrees
  swayOffset: number; // 0-100%
  swayInvert?: boolean; // mirror opposite sway direction

  scaleEnabled: boolean;
  scaleSpeed: number;
  scaleAmplitude: number; // 0.05 - 0.5
  scaleOffset: number; // 0-100%

  rotateEnabled: boolean;
  rotateSpeed: number;
  rotateDirection: 1 | -1;

  wingEnabled?: boolean;
  wingSpeed?: number;
  wingAmplitude?: number; // degrees
  wingSoftness?: number; // 0 - 100% relaxed feather flex/shear
  wingOffset?: number; // 0 - 100% phase offset
  wingInvert?: boolean; // mirror opposite wing beat direction

  playMode: PlayMode;
}

export type SweepShape = 'line' | 'arc' | 'circle' | 'vortex' | 'custom';

export interface SweepLightConfig {
  enabled: boolean;
  clipped: boolean; // 缝切扫光
  shape: SweepShape;
  color: string;
  speed: number; // 0.2 - 3.0
  duration: number; // 0.05 - 1.0
  interval: number; // 10 - 150
  feather: number; // 0 - 100
  width: number; // 10 - 100 (%)
  angle: number; // -90 to 90 deg
  hardness: number; // 0.1 - 2.0
  blendMode: 'normal' | 'screen';
  brighten: boolean;
  sparkleGrain: boolean;
  rimGleam1px: boolean;
  fourAngle: boolean;
  reverse?: boolean; // mirror opposite sweep travel direction
}

export interface OuterGlowConfig {
  enabled: boolean;
  colorMode: 'solid' | 'gradient';
  primaryColor: string;
  secondaryColor: string;
  haloCount: number; // 10 - 100
  intensity: number; // 0.1 - 3.0
  edgeClarity: number; // 0.1 - 2.0
  innerGlowStrength: number; // 0 - 1.5
  rayCount: number; // 0 - 36
  rayLength: number; // 0 - 100%
  laserInnerOffset: number; // 0 - 100%
  laserLength: number; // 0 - 100%
  flickerSpeed: number; // 0 - 3.0
  haloWidth: number; // 0.5 - 10
  startOffset: number; // -20 to 20px
  innerRange: number; // 0 - 20px
  spotRange: number; // 0 - 50%
  randomArrange: number; // 0 - 10
  particleSize: number; // 0.2 - 3.0
  particleLife: number; // 10 - 100%
  particleSpeed: number; // 0.2 - 3.0
  particleRandom: number; // 0 - 1.0
  blendMode: 'screen' | 'lighter';
  dynamicFlicker: boolean;
}

export type ParticleDynamicMode =
  | 'fall'
  | 'emit'
  | 'flame'
  | 'wave'
  | 'vortex'
  | 'twinkle';

export type ParticleShape =
  | 'snowflake'
  | 'star'
  | 'sparkle'
  | 'dot'
  | 'bubble'
  | 'heart'
  | 'custom';

export interface ParticleConfig {
  mode: ParticleDynamicMode;
  fieldStrength: number; // 0 - 100%
  influenceRange: number; // 5 - 100%
  sourceLayerId: string | null; // 从图层发射
  guidePath: Point2D[]; // 自定义牵引路径 in canvas coords (0..canvasWidth)
  showGuidePath: boolean;
  emitAngle: number; // 0 - 360
  spreadAngle: number; // 0 - 360
  spreadRange: number; // 0 - 100%
  shape: ParticleShape;
  customImageSrc?: string; // data URL when shape === 'custom'
  color: string;
  count: number; // 5 - 120
  size: number; // 2 - 24px
  speed: number; // 0.2 - 4.0
  randomness: number; // 0 - 1.0
  lifeCycle: number; // 0.2 - 3.0
  fadeOut: number; // 0 - 1.0
  twinkleFreq: number; // 0 - 5.0
  seed: number;
}

export interface TyndallLightConfig {
  originX: number; // 0 - 100 (%)
  originY: number; // 0 - 100 (%)
  rayCount: number; // 1 - 12
  raySpacing: number; // 50 - 400%
  length: number; // 60 - 800 px
  direction: number; // 0 - 360 deg
  spreadAngle: number; // 5 - 180 deg
  falloffCurve: 'smooth' | 'linear' | 'exponential';
  softness: number; // 0 - 100%
  intensity: number; // 0 - 100%
  dynamicEnabled: boolean;
  dynamicSpeed: number; // 0.2 - 3.0
  swayAmplitude: number; // 0 - 30 deg
  decaySpeed: number; // 0 - 100%
  nearColor: string;
  farColor: string;
}

export interface SequenceConfig {
  presetId: string;
  frameCount: number;
  speed: number; // 0.2 - 3.0
  opacity: number; // 0 - 100%
  hue: number; // -180 to 180
  brightness: number; // 50 - 200%
  playMode: PlayMode;
  placement: 'front' | 'back';
  blendMode?: 'screen' | 'normal';
  customFrames?: string[];
}

export type SkeletonTemplate = 'custom' | 'character' | 'hand';

export type SkeletonMotionPreset =
  | 'still'
  | 'sway'
  | 'bend'
  | 'grip'
  | 'wave'
  | 'breathe'
  | 'pulse'
  | 'bounce'
  | 'custom';

export interface SkeletonJoint {
  id: string;
  parentId: string | null;
  branchId: string;
  x: number; // normalized [0..1] in layer local space
  y: number; // normalized [0..1] in layer local space
}

export interface SkeletonBranch {
  id: string;
  name: string;
  motionPreset: SkeletonMotionPreset;
  amplitude: number; // 0 - 200 (%)
  speed: number; // 0.2 - 4.0
  phase: number; // 0 - 360 deg
  weightPolygon: Point2D[]; // normalized [0..1] editable weight range polygon
  featherPx: number; // 0 - 30 px edge feathering
  customWeightEdited?: boolean;
}

export interface SkeletonConfig {
  enabled: boolean;
  template: SkeletonTemplate;
  joints: SkeletonJoint[];
  branches: SkeletonBranch[];
  activeBranchId: string | null;
  activeJointId: string | null;
  meshDensity: number; // 12 - 32 grid subdivisions
  showBones: boolean;
  showWeights: boolean;
}

export interface HairFlowPath {
  id: string;
  name: string;
  points: Point2D[]; // normalized [0..1] in layer local space (root -> tip)
  amplitude: number; // 1 - 30 px
  wavelength: number; // 0.2 - 2.0
  speed: number; // 0.2 - 4.0
  radius: number; // 0.08 - 0.65 normalized influence radius
}

export interface HairFlowConfig {
  enabled: boolean;
  staticMaskEnabled: boolean;
  staticMaskPoints: Point2D[]; // normalized [0..1] closed freeze polygon
  paths: HairFlowPath[];
  activePathId: string | null;
  softness: number; // 2 - 30 px mask edge feather
  showGuides: boolean;
}

export type DisplacementWaveType =
  | 'ripple'
  | 'flag'
  | 'flag_flutter'
  | 'breeze'
  | 'banner'
  | 'wind_gust'
  | 'silk'
  | 'energy'
  | 'heat';

export type DisplacementPinEdge = 'none' | 'left' | 'right' | 'top' | 'bottom';

export interface DisplacementConfig {
  enabled: boolean;
  mode?: 'wave' | 'hair';
  waveType: DisplacementWaveType;
  amplitude: number; // 0 - 25
  frequency: number; // 1 - 12
  speed: number; // 0.2 - 4.0
  direction: number; // 0 - 360
  pinEdge?: DisplacementPinEdge; // fixed pole edge for realistic flag/ribbon waving
  phaseOffset?: number; // 0 - 360 deg (keeps left/right flags waving naturally out-of-sync)
  presetId?: string;
  hairFlow?: HairFlowConfig;
}

export interface LightningChannel {
  id: string;
  name: string;
  start: Point2D; // stage canvas pixels
  end: Point2D; // stage canvas pixels
  color: string;
  glowColor: string;
  width: number; // 1 - 8 px
  branchEnabled: boolean;
  branchDensity: number; // 0 - 100 (%)
  jaggedness: number; // 5 - 60 px
  speed: number; // 0.5 - 4.0
  opacity: number; // 10 - 100 (%)
  flicker: number; // 0 - 100 (%)
  seed: number;
}

export interface LightningConfig {
  channels: LightningChannel[];
  activeChannelId: string | null;
  showHandles: boolean;
}

export type FlameColorStyle =
  | 'crimson_gold'
  | 'classic'
  | 'gold'
  | 'blue'
  | 'violet'
  | 'emerald'
  | 'custom';

export type FlameShapeStyle =
  | 'vip_inferno'
  | 'liquid_pure'
  | 'crimson_embers'
  | 'realistic'
  | 'silk'
  | 'wisps'
  | 'stylized'
  | 'aura'
  | 'plasma';

export type FlameMotionMode = 'rise' | 'flicker' | 'pulse' | 'surge' | 'swirl';
export type FlameEmberStyle = 'streaks' | 'bokeh' | 'gold_dust' | 'mixed';

export type SaberPresetId =
  | 'fire'
  | 'vip_inferno'
  | 'neon_fire'
  | 'lightning'
  | 'energy_gold'
  | 'plasma'
  | 'solar'
  | 'smoke'
  | 'neon_saber'
  | 'crimson_void';

export type SaberNoiseType = 'fire' | 'electric' | 'plasma' | 'neon' | 'smoke';

export interface SaberPathConfig {
  presetId?: SaberPresetId;
  noiseType: SaberNoiseType;
  glowColor: string;
  coreColor: string;
  coreSize: number; // 0.5 - 8.0
  glowIntensity: number; // 10 - 150 (%)
  glowSpread: number; // 0.05 - 1.0
  glowBias: number; // 0.05 - 1.0
  distortion: number; // 0 - 100 (%)
  noiseScale: number; // 1.0 - 10.0
  flameReach: number; // 0 - 100 (%) — upward plume height / wind stretch
  flickerIntensity: number; // 0 - 100 (%)
  windSpeed: number; // 0 - 100 (%)
  windDirection: number; // -180 - 180 (deg, 0 = up)
  startOffset: number; // 0 - 100 (%)
  endOffset: number; // 0 - 100 (%)
  evolutionEnabled: boolean; // animated chase along path (Mask Evolution)
  evolutionSpeed: number; // 0.2 - 4.0 cycles/loop
  evolutionLength: number; // 10 - 100 (%)
  taperEnds: number; // 0 - 100 (%)
  exposure: number; // 0.5 - 2.5 HDR tone-map brightness
}

export interface FlamePath {
  id: string;
  name: string;
  points: Point2D[]; // normalized [0..1] in layer local space
  closed: boolean;
  hidden: boolean;
  completed: boolean;
  placement?: 'front' | 'behind';
  engine?: 'saber' | 'classic';
  saber?: SaberPathConfig;
  flameStyle?: FlameShapeStyle;
  // Shape (形状)
  height: number; // 10 - 150 (%)
  width: number; // 20 - 180 (%)
  spacing: number; // 4 - 180 (px)
  curvatureAdapt: number; // 0 - 100 (%)
  pathOffset: number; // -40 to 40 (px)
  growthDirection: number; // -180 to 180 (deg)
  bend: number; // -100 to 100 (%)
  turbulence: number; // 0 - 100 (%)
  // Blend & Heatwave (混合与热浪)
  additiveGlow: boolean;
  glowIntensity: number; // 0 - 100 (%)
  heatwaveEnabled: boolean;
  heatwaveStrength: number; // 0 - 16 (px)
  edgeFeather: number; // 0 - 100 (%)
  // Spread & Color (蔓延)
  speed: number; // 0.2 - 3.0
  spread: number; // 0 - 100 (%)
  emberDensity: number; // 0 - 100 (%)
  colorStyle: FlameColorStyle;
  customColor: string;
  // Pro purity, motion choreography, detached wisps, energy ribbon & ember controls
  motionMode?: FlameMotionMode;
  clarity?: number; // 0 - 100 (%) — sharp pure incandescent edges (Video 3 look)
  detachedWisps?: number; // 0 - 100 (%) — curling detached fire licks & droplets
  flickerAmount?: number; // 0 - 100 (%) — dynamic flame breathing / licking variation
  trailEnabled?: boolean; // glowing energy ribbon racing along path (Video 1 VIP7 look)
  trailSpeed?: number; // 0.5 - 4.0 cycles per loop
  trailColor?: string;
  emberStyle?: FlameEmberStyle; // soft crimson bokeh (Video 2), gold dust, streaks, mixed
  emberSize?: number; // 50 - 250 (%)
  seed: number;
}

export interface FlameEffectConfig {
  enabled: boolean;
  paths: FlamePath[];
  activePathId: string | null;
  showGuides: boolean;
}

export interface FlashEffectConfig {
  enabled: boolean;
  mode: 'pulse' | 'strobe' | 'double';
  color: string;
  intensity: number; // 0 - 100 (%)
  frequency: number; // 1 - 6 cycles/loop
  blendMode: 'screen' | 'lighter';
}

export interface GlitchEffectConfig {
  enabled: boolean;
  intensity: number; // 0 - 100 (%)
  rgbSplit: number; // 0 - 20 px
  sliceCount: number; // 2 - 18
  frequency: number; // 1 - 5 bursts/loop
  scanlineAlpha: number; // 0 - 60 (%)
}

export interface OtherEffectsConfig {
  activeSubTab: 'flash' | 'glitch' | 'flame';
  flame: FlameEffectConfig;
  flash: FlashEffectConfig;
  glitch: GlitchEffectConfig;
}

export type FxMotionMode =
  | 'fire-flow'
  | 'swirl'
  | 'electric'
  | 'burst'
  | 'liquid-wave'
  | 'spin-pulse'
  | 'shimmer';

export type FxMotionBlendMode = 'normal' | 'screen' | 'lighter';
export type FxRigType = 'auto' | 'spine' | 'wings' | 'ring' | 'radial';

export interface FxMotionConfig {
  enabled: boolean;
  mode: FxMotionMode;
  intensity: number; // 0 - 100 (%)
  speed: number; // 0.2 - 3.0 (x)
  smoothness: number; // 0 - 100 (%)
  glowPulse: number; // 0 - 100 (%)
  reverse: boolean;
  removeDarkBg: boolean; // Convert black/dark backgrounds into true transparent alpha
  blendMode: FxMotionBlendMode;
  sparksEnabled: boolean;
  sparkColor: string;
  sparkDensity: number; // 0 - 100 (%)
  flicker: number; // 0 - 100 (%)
  scaleBreathe: number; // 0 - 30 (%)
  hueShift: number; // -180 to 180 deg
  detectedLabel?: string;
  // Pro multi-layer spectral decomposition & procedural auto-rigging
  decomposeLayers?: boolean;
  autoRig?: boolean;
  rigType?: FxRigType;
  coreIntensity?: number; // 0 - 100 (%)
  auraIntensity?: number; // 0 - 100 (%)
  secondaryMotion?: number; // 0 - 100 (%)
  chromaSplit?: number; // 0 - 100 (%)
  showRigOverlay?: boolean;
}

export type RegionMotionMode = 'flap' | 'pulse' | 'float' | 'sway' | 'rotate' | 'pin-wave';

export type RegionPinRole = 'anchor' | 'motion';

export interface RegionPartEffects {
  // Color & tone
  opacity?: number; // 0 - 1 (default 1)
  brightness?: number; // 50 - 200 (%) (default 100)
  saturation?: number; // 0 - 200 (%) (default 100)
  hueShift?: number; // -180 to 180 deg (default 0)
  // Outer glow on just this cut part
  glowEnabled?: boolean;
  glowColor?: string;
  glowStrength?: number; // 0 - 100 (%)
  glowBlur?: number; // 4 - 36 px
  // Metallic sweep sheen clipped strictly to this cut part
  sweepEnabled?: boolean;
  sweepColor?: string;
  sweepSpeed?: number; // 0.5 - 3.0 cycles
  // Flash strobe / rhythmic gleam
  flashEnabled?: boolean;
  flashColor?: string;
  flashSpeed?: number; // 1 - 6 cycles
  // Twinkling sparkles strictly around/inside this part
  sparkleEnabled?: boolean;
  sparkleColor?: string;
  sparkleDensity?: number; // 1 - 12 glints
  // RGB split / glitch jitter on this part only
  glitchEnabled?: boolean;
  glitchIntensity?: number; // 0 - 100 (%)
}

export interface RegionMotionPin {
  id: string;
  x: number; // normalized [0..1] in layer local space
  y: number; // normalized [0..1] in layer local space
  role: RegionPinRole;
  offsetX?: number; // px directional push X for pin-wave / float vector
  offsetY?: number; // px directional push Y for pin-wave / float vector
  radius: number; // normalized influence radius [0.06..0.6]
}

export interface MotionRegionPart {
  id: string;
  name: string;
  color: string;
  points: Point2D[]; // normalized [0..1] closed polygon outlining the part
  closed: boolean;
  hidden: boolean;
  mode: RegionMotionMode;
  keepIntactBase: boolean; // keep original frame pixels underneath (zero holes behind gems/decorations)
  cutSourceHole: boolean; // softly erase original pixels inside polygon before moving it (clean wing separation)
  featherPx: number; // 0 - 16 px soft mask feather
  amplitude: number; // 0 - 40 (deg / px / % depending on mode)
  speed: number; // 0.2 - 3.0 cycles multiplier (rounded to integer cycles for seamless loops)
  phase: number; // 0 - 360 deg phase offset
  reverse: boolean; // invert motion direction
  flipX?: boolean; // mirror cut part horizontally in place around its pivot
  flipY?: boolean; // mirror cut part vertically in place around its pivot
  pivot: Point2D; // normalized [0..1] hinge/center anchor
  pins: RegionMotionPin[];
  effects?: RegionPartEffects;
}

export interface RegionPartsConfig {
  enabled: boolean;
  parts: MotionRegionPart[];
  activePartId: string | null;
  showGuides: boolean;
  activePinRole: RegionPinRole;
  smartTolerance?: number; // 10 - 90 color similarity tolerance for Smart Select click
}

export interface SvgaNativeFrame {
  alpha: number;
  x: number;
  y: number;
  width: number;
  height: number;
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
  clipPath?: string;
}

export interface SvgaNativeBasePose {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  opacity: number;
}

export interface EditorLayer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  parentId?: string | null; // optional parent layer ID for parent-child transform inheritance
  assetKey?: string; // built-in generated artwork key
  imageSrc?: string; // data URL for image layers
  svgaSourceFrames?: SvgaNativeFrame[];
  svgaNativeFps?: number;
  svgaNativeFrameCount?: number;
  svgaNativeTexWidth?: number;
  svgaNativeTexHeight?: number;
  svgaNativeImageKey?: string;
  svgaBasePose?: SvgaNativeBasePose;
  x: number; // top-left X in canvas coords
  y: number; // top-left Y in canvas coords
  width: number;
  height: number;
  scale: number; // 1.0 = 100%
  rotation: number; // degrees
  flipX: boolean;
  flipY: boolean;
  opacity: number; // 0 - 1
  anchorX: number; // 0 - 100 (%)
  anchorY: number; // 0 - 100 (%)
  basic: BasicAnimationConfig;
  sweep: SweepLightConfig;
  glow: OuterGlowConfig;
  displacement: DisplacementConfig;
  skeleton?: SkeletonConfig;
  particle?: ParticleConfig;
  light?: TyndallLightConfig;
  sequence?: SequenceConfig;
  lightning?: LightningConfig;
  other?: OtherEffectsConfig;
  fxMotion?: FxMotionConfig;
  regionParts?: RegionPartsConfig;
}

export interface SequenceLibraryItem {
  id: string;
  name: string;
  nameAr?: string;
  category?: string;
  frameCount: number;
  previewFrames: string[]; // data URLs
  defaultSize: number;
  blendMode?: 'screen' | 'normal';
}

export interface ActivityLogEntry {
  id: string;
  time: string;
  message: string;
}

export interface CopiedEffectBundle {
  sourceName: string;
  basic: BasicAnimationConfig;
  sweep: SweepLightConfig;
  glow: OuterGlowConfig;
  displacement: DisplacementConfig;
  skeleton?: SkeletonConfig;
  other?: OtherEffectsConfig;
  fxMotion?: FxMotionConfig;
  regionParts?: RegionPartsConfig;
}

export interface ProjectConfig {
  canvasName: string;
  canvasWidth: number;
  canvasHeight: number;
  fps: number;
  durationSec: number;
  layers: EditorLayer[];
}

export interface SvgaExportSummary {
  filename: string;
  fileSizeBytes: number;
  memoryEstimateMB: number;
  fps: number;
  frames: number;
  width: number;
  height: number;
  blob: Blob;
  spriteBreakdown: Array<{ key: string; width: number; height: number; memoryKB: number }>;
  metadataJson: string;
}
