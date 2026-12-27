import type {
  EditorLayer,
  FxMotionConfig,
  FxMotionMode,
  FxRigType,
  Point2D,
  SkeletonBranch,
  SkeletonConfig,
  SkeletonJoint,
} from '../types/svga';
import { computeDefaultBranchWeightPolygon } from './meshDeformEngine';

export interface FxMotionModeMeta {
  id: FxMotionMode;
  labelAr: string;
  labelZh: string;
  labelEn: string;
  hintAr: string;
  hintZh: string;
  hintEn: string;
  accent: string;
}

export const FX_MOTION_MODES: FxMotionModeMeta[] = [
  {
    id: 'fire-flow',
    labelAr: 'تدفق ناري',
    labelZh: '烈焰升腾',
    labelEn: 'Fire Flow',
    hintAr: 'مثالي للّهب والعنقاء وأعمدة النار',
    hintZh: '适合火焰、凤凰与火柱',
    hintEn: 'Best for fire plumes & rising flames',
    accent: '#fb923c',
  },
  {
    id: 'swirl',
    labelAr: 'دوامة إعصار',
    labelZh: '旋涡风暴',
    labelEn: 'Swirl Vortex',
    hintAr: 'مثالي للحلقات الدوارة والأعاصير',
    hintZh: '适合旋涡圆环与飓风特效',
    hintEn: 'Best for vortex rings & cyclones',
    accent: '#38bdf8',
  },
  {
    id: 'electric',
    labelAr: 'كهرباء وبرق',
    labelZh: '雷电闪烁',
    labelEn: 'Electric Arc',
    hintAr: 'مثالي للصواعق وحلقات البرق والطاقة',
    hintZh: '适合雷电环、闪电与电浆',
    hintEn: 'Best for lightning rings & bolts',
    accent: '#a78bfa',
  },
  {
    id: 'burst',
    labelAr: 'نبض طاقة',
    labelZh: '能量脉冲',
    labelEn: 'Energy Burst',
    hintAr: 'مثالي للانفجارات والنجوم المضيئة',
    hintZh: '适合能量爆发与星芒',
    hintEn: 'Best for radial energy bursts',
    accent: '#e879f9',
  },
  {
    id: 'liquid-wave',
    labelAr: 'موج ودخان',
    labelZh: '流雾波纹',
    labelEn: 'Liquid Wave',
    hintAr: 'مثالي للدخان والماء والسحب الهادئة',
    hintZh: '适合烟雾、水流与柔和丝带',
    hintEn: 'Best for smoke, water & soft flow',
    accent: '#2dd4bf',
  },
  {
    id: 'spin-pulse',
    labelAr: 'دوران ونبض',
    labelZh: '旋转呼吸',
    labelEn: 'Spin & Pulse',
    hintAr: 'دوران كامل 360° ناعم مع تنفس ضوئي',
    hintZh: '平滑360°旋转叠加呼吸光晕',
    hintEn: 'Smooth 360° spin with breathing pulse',
    accent: '#facc15',
  },
  {
    id: 'shimmer',
    labelAr: 'تنفس هادئ',
    labelZh: '柔和微光',
    labelEn: 'Soft Shimmer',
    hintAr: 'حركة هادئة راقية للهالات والتيجان',
    hintZh: '适合光环与皇冠的柔和呼吸',
    hintEn: 'Calm breathing glow for halos & icons',
    accent: '#f472b6',
  },
];

export interface FxRigTypeMeta {
  id: FxRigType;
  labelAr: string;
  labelZh: string;
  labelEn: string;
}

export const FX_RIG_TYPES: FxRigTypeMeta[] = [
  { id: 'auto', labelAr: 'تلقائي', labelZh: '自动识别', labelEn: 'Auto' },
  { id: 'spine', labelAr: 'عمود فقري', labelZh: '脊柱链', labelEn: 'Spine' },
  { id: 'wings', labelAr: 'أجنحة متماثلة', labelZh: '双翼对称', labelEn: 'Wings' },
  { id: 'ring', labelAr: 'حلقة / دوامة', labelZh: '环形骨架', labelEn: 'Ring' },
  { id: 'radial', labelAr: 'شعاعي / انفجار', labelZh: '放射骨架', labelEn: 'Radial' },
];

export function createDefaultFxMotionConfig(): FxMotionConfig {
  return {
    enabled: false,
    mode: 'fire-flow',
    intensity: 62,
    speed: 1.0,
    smoothness: 68,
    glowPulse: 52,
    reverse: false,
    removeDarkBg: false,
    blendMode: 'normal',
    sparksEnabled: true,
    sparkColor: '#ffd26a',
    sparkDensity: 45,
    flicker: 20,
    scaleBreathe: 4,
    hueShift: 0,
    decomposeLayers: true,
    autoRig: true,
    rigType: 'auto',
    coreIntensity: 68,
    auraIntensity: 54,
    secondaryMotion: 64,
    chromaSplit: 18,
    showRigOverlay: false,
  };
}

export function cloneFxMotionConfig(cfg?: FxMotionConfig): FxMotionConfig | undefined {
  if (!cfg) return undefined;
  return { ...cfg };
}

export function hasActiveFxMotion(layer: Pick<EditorLayer, 'fxMotion'>): boolean {
  return Boolean(layer.fxMotion?.enabled);
}

// ---------------------------------------------------------------------------
// SEAMLESS PERIODIC NOISE TILE (100% loopable UV flow advection)
// ---------------------------------------------------------------------------

const FX_TILE = 128;
const FX_MASK = FX_TILE - 1;
let cachedFxTile: Float32Array | null = null;

function hashTile(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  const n = Math.sin(px * 127.1 + py * 311.7 + seed * 91.3) * 43758.5453123;
  return n - Math.floor(n);
}

function periodicNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const a = hashTile(xi, yi, period, seed);
  const b = hashTile(xi + 1, yi, period, seed);
  const c = hashTile(xi, yi + 1, period, seed);
  const d = hashTile(xi + 1, yi + 1, period, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function getFxNoiseTile(): Float32Array {
  if (cachedFxTile) return cachedFxTile;
  const arr = new Float32Array(FX_TILE * FX_TILE);
  let minV = Infinity;
  let maxV = -Infinity;
  for (let y = 0; y < FX_TILE; y++) {
    const ny = y / FX_TILE;
    for (let x = 0; x < FX_TILE; x++) {
      const nx = x / FX_TILE;
      const val =
        periodicNoise(nx * 4, ny * 4, 4, 2.1) * 0.52 +
        periodicNoise(nx * 8, ny * 8, 8, 17.7) * 0.3 +
        periodicNoise(nx * 16, ny * 16, 16, 41.3) * 0.18;
      arr[y * FX_TILE + x] = val;
      if (val < minV) minV = val;
      if (val > maxV) maxV = val;
    }
  }
  const span = Math.max(0.0001, maxV - minV);
  for (let i = 0; i < arr.length; i++) {
    arr[i] = (arr[i] - minV) / span;
  }
  cachedFxTile = arr;
  return arr;
}

function sampleTile(tile: Float32Array, u: number, v: number): number {
  const x = u * FX_TILE;
  const y = v * FX_TILE;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const x0 = xi & FX_MASK;
  const x1 = (xi + 1) & FX_MASK;
  const y0 = (yi & FX_MASK) * FX_TILE;
  const y1 = ((yi + 1) & FX_MASK) * FX_TILE;
  const a = tile[y0 + x0];
  const b = tile[y0 + x1];
  const c = tile[y1 + x0];
  const d = tile[y1 + x1];
  return (a + (b - a) * xf) * (1 - yf) + (c + (d - c) * xf) * yf;
}

function hash01(seed: number): number {
  const n = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function rgbToHex(r: number, g: number, b: number): string {
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${cl(r)}${cl(g)}${cl(b)}`;
}

// ---------------------------------------------------------------------------
// SMART IMAGE ANALYZER (Detects ring/vortex, fire plume, bolt, burst, dark BG)
// ---------------------------------------------------------------------------

export interface FxRigTopology {
  rigType: Exclude<FxRigType, 'auto'>;
  centroid: Point2D;
  anchor: Point2D;
  leftTip: Point2D;
  rightTip: Point2D;
  topTip: Point2D;
  bottomTip: Point2D;
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
}

export interface FxMotionAnalysisResult {
  recommended: Partial<FxMotionConfig>;
  detectedAr: string;
  detectedZh: string;
  detectedEn: string;
  dominantColor: string;
  hasDarkBg: boolean;
  topology: FxRigTopology;
}

function defaultTopology(): FxRigTopology {
  return {
    rigType: 'spine',
    centroid: { x: 0.5, y: 0.5 },
    anchor: { x: 0.5, y: 0.85 },
    leftTip: { x: 0.16, y: 0.45 },
    rightTip: { x: 0.84, y: 0.45 },
    topTip: { x: 0.5, y: 0.14 },
    bottomTip: { x: 0.5, y: 0.86 },
    bbox: { minX: 0.15, minY: 0.14, maxX: 0.85, maxY: 0.86 },
  };
}

/**
 * Pure structural analyzer that inspects silhouette mass, bilateral symmetry, hollow center,
 * and aspect ratio to detect the ideal rig skeleton (spine / wings / ring / radial).
 */
export function analyzeRgbaRigTopology(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): FxRigTopology {
  if (width < 4 || height < 4) return defaultTopology();

  const corners: Array<[number, number]> = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];
  let darkCorners = 0;
  let transparentCount = 0;
  for (const [cx, cy] of corners) {
    const o = (cy * width + cx) * 4;
    const lum = rgba[o] * 0.299 + rgba[o + 1] * 0.587 + rgba[o + 2] * 0.114;
    if (rgba[o + 3] > 200 && lum < 24) darkCorners++;
  }
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 28) transparentCount++;
  }
  const treatDarkAsBg = transparentCount < width * height * 0.08 && darkCorners >= 3;

  let minX = width, maxX = 0, minY = height, maxY = 0;
  let wSum = 0, xSum = 0, ySum = 0;
  let leftMass = 0, rightMass = 0;
  let leftX = 0, leftY = 0, rightX = 0, rightY = 0;
  let centerActive = 0, centerTotal = 0;
  let outerSpanL = 0, outerSpanR = 0;
  const midX = width * 0.5;
  const midY = height * 0.5;
  const innerR = Math.min(width, height) * 0.2;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const a = rgba[o + 3];
      const lum = rgba[o] * 0.299 + rgba[o + 1] * 0.587 + rgba[o + 2] * 0.114;
      const active = a >= 28 && (!treatDarkAsBg || lum >= 26);

      if (Math.hypot(x - midX, y - midY) <= innerR) {
        centerTotal++;
        if (active) centerActive++;
      }
      if (!active) continue;

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const wt = (a / 255) * (0.4 + lum / 425);
      wSum += wt;
      xSum += x * wt;
      ySum += y * wt;

      if (x < midX) {
        leftMass += wt;
        const d = midX - x;
        if (d > outerSpanL) { outerSpanL = d; leftX = x; leftY = y; }
      } else {
        rightMass += wt;
        const d = x - midX;
        if (d > outerSpanR) { outerSpanR = d; rightX = x; rightY = y; }
      }
    }
  }

  if (wSum < 0.1) return defaultTopology();

  const bw = Math.max(1, maxX - minX + 1);
  const bh = Math.max(1, maxY - minY + 1);
  const aspect = bh / bw;
  const centerFill = centerTotal > 0 ? centerActive / centerTotal : 1;
  const symmetry =
    Math.min(leftMass, rightMass) / Math.max(0.001, Math.max(leftMass, rightMass));

  let rigType: Exclude<FxRigType, 'auto'> = 'spine';
  if (centerFill < 0.28 && aspect >= 0.7 && aspect <= 1.45) {
    rigType = 'ring';
  } else if (aspect <= 0.92 && symmetry > 0.58) {
    rigType = 'wings';
  } else if (aspect >= 1.18) {
    rigType = 'spine';
  } else {
    rigType = 'radial';
  }

  const cX = xSum / wSum / width;
  const cY = ySum / wSum / height;
  const nx0 = minX / width;
  const ny0 = minY / height;
  const nx1 = (maxX + 1) / width;
  const ny1 = (maxY + 1) / height;

  return {
    rigType,
    centroid: { x: cX, y: cY },
    anchor: rigType === 'spine' ? { x: cX, y: ny1 - 0.04 } : { x: cX, y: cY },
    leftTip: { x: Math.max(0.05, leftX / width), y: Math.min(0.95, Math.max(0.05, leftY / height)) },
    rightTip: { x: Math.min(0.95, rightX / width), y: Math.min(0.95, Math.max(0.05, rightY / height)) },
    topTip: { x: cX, y: Math.max(0.05, ny0 + 0.03) },
    bottomTip: { x: cX, y: Math.min(0.95, ny1 - 0.03) },
    bbox: { minX: nx0, minY: ny0, maxX: nx1, maxY: ny1 },
  };
}

/**
 * Generates a REAL editable 2D SkeletonConfig (joints + branches + feathered weight polygons)
 * tailored directly to the analyzed image geometry!
 */
export function buildAutoSkeletonConfig(
  topology: FxRigTopology,
  overrideType?: FxRigType,
  mode: FxMotionMode = 'fire-flow'
): SkeletonConfig {
  const rigType: Exclude<FxRigType, 'auto'> =
    overrideType && overrideType !== 'auto' ? overrideType : topology.rigType;
  const cl = (v: number) => Math.max(0.03, Math.min(0.97, Number(v.toFixed(3))));
  const cx = cl(topology.centroid.x);
  const cy = cl(topology.centroid.y);
  const { minX, minY, maxX, maxY } = topology.bbox;
  const bw = Math.max(0.18, maxX - minX);
  const bh = Math.max(0.18, maxY - minY);

  let joints: SkeletonJoint[] = [];
  let branches: SkeletonBranch[] = [];

  if (rigType === 'wings') {
    const midY = cl((minY + maxY) * 0.52);
    const lTipX = cl(topology.leftTip.x);
    const lTipY = cl(topology.leftTip.y);
    const rTipX = cl(topology.rightTip.x);
    const rTipY = cl(topology.rightTip.y);
    joints = [
      { id: 'fx_root', parentId: null, branchId: 'main', x: cx, y: cl(maxY - bh * 0.14) },
      { id: 'fx_core', parentId: 'fx_root', branchId: 'main', x: cx, y: midY },
      { id: 'fx_top', parentId: 'fx_core', branchId: 'main', x: cx, y: cl(minY + bh * 0.16) },
      { id: 'fx_l1', parentId: 'fx_core', branchId: 'wing_l', x: cl((cx + lTipX) * 0.5), y: cl((midY + lTipY) * 0.5) },
      { id: 'fx_l2', parentId: 'fx_l1', branchId: 'wing_l', x: lTipX, y: lTipY },
      { id: 'fx_r1', parentId: 'fx_core', branchId: 'wing_r', x: cl((cx + rTipX) * 0.5), y: cl((midY + rTipY) * 0.5) },
      { id: 'fx_r2', parentId: 'fx_r1', branchId: 'wing_r', x: rTipX, y: rTipY },
    ];
    branches = [
      {
        id: 'main',
        name: 'العمود الأساسي',
        motionPreset: 'breathe',
        amplitude: 50,
        speed: 1.0,
        phase: 0,
        weightPolygon: computeDefaultBranchWeightPolygon('main', joints, 0.14),
        featherPx: 12,
      },
      {
        id: 'wing_l',
        name: 'الجناح الأيسر',
        motionPreset: 'wave',
        amplitude: 85,
        speed: 1.0,
        phase: 0,
        weightPolygon: computeDefaultBranchWeightPolygon('wing_l', joints, 0.14),
        featherPx: 10,
      },
      {
        id: 'wing_r',
        name: 'الجناح الأيمن',
        motionPreset: 'wave',
        amplitude: 85,
        speed: 1.0,
        phase: 180,
        weightPolygon: computeDefaultBranchWeightPolygon('wing_r', joints, 0.14),
        featherPx: 10,
      },
    ];
  } else if (rigType === 'ring' || rigType === 'radial') {
    const rX = Math.max(0.16, Math.min(0.4, bw * 0.42));
    const rY = Math.max(0.16, Math.min(0.4, bh * 0.42));
    const diag = rigType === 'radial' ? 0.72 : 0;
    const dirs: Array<[string, string, number, number, number]> =
      rigType === 'ring'
        ? [
            ['arc_n', 'قوس علوي', 0, -rY, 0],
            ['arc_e', 'قوس أيمن', rX, 0, 90],
            ['arc_s', 'قوس سفلي', 0, rY, 180],
            ['arc_w', 'قوس أيسر', -rX, 0, 270],
          ]
        : [
            ['ray_ne', 'شعاع 1', rX * diag, -rY * diag, 0],
            ['ray_se', 'شعاع 2', rX * diag, rY * diag, 90],
            ['ray_sw', 'شعاع 3', -rX * diag, rY * diag, 180],
            ['ray_nw', 'شعاع 4', -rX * diag, -rY * diag, 270],
          ];
    joints = [{ id: 'fx_hub', parentId: null, branchId: 'main', x: cx, y: cy }];
    branches = [
      {
        id: 'main',
        name: 'مركز الطاقة',
        motionPreset: 'breathe',
        amplitude: mode === 'burst' ? 75 : 42,
        speed: 1.0,
        phase: 0,
        weightPolygon: computeDefaultBranchWeightPolygon('main', joints, 0.16),
        featherPx: 12,
      },
    ];
    for (const [bid, bname, dx, dy, phase] of dirs) {
      joints.push({
        id: `fx_${bid}`,
        parentId: 'fx_hub',
        branchId: bid,
        x: cl(cx + dx),
        y: cl(cy + dy),
      });
      branches.push({
        id: bid,
        name: bname,
        motionPreset: rigType === 'ring' ? 'sway' : 'grip',
        amplitude: mode === 'electric' ? 92 : 68,
        speed: 1.0,
        phase,
        weightPolygon: computeDefaultBranchWeightPolygon(bid, joints, 0.12),
        featherPx: 10,
      });
    }
  } else {
    // Articulated 4-joint spine chain with natural rising whip (ideal for flames, phoenix, bolts, characters)
    const y0 = cl(maxY - bh * 0.08);
    const y1 = cl(maxY - bh * 0.36);
    const y2 = cl(minY + bh * 0.34);
    const y3 = cl(minY + bh * 0.08);
    joints = [
      { id: 'fx_s0', parentId: null, branchId: 'main', x: cx, y: y0 },
      { id: 'fx_s1', parentId: 'fx_s0', branchId: 'main', x: cx, y: y1 },
      { id: 'fx_s2', parentId: 'fx_s1', branchId: 'tip', x: cx, y: y2 },
      { id: 'fx_s3', parentId: 'fx_s2', branchId: 'tip', x: cx, y: y3 },
    ];
    branches = [
      {
        id: 'main',
        name: 'القاعدة والجذع',
        motionPreset: 'breathe',
        amplitude: 42,
        speed: 1.0,
        phase: 0,
        weightPolygon: computeDefaultBranchWeightPolygon('main', joints, 0.18),
        featherPx: 12,
      },
      {
        id: 'tip',
        name: 'الأطراف العلوية',
        motionPreset: mode === 'electric' ? 'wave' : 'sway',
        amplitude: mode === 'fire-flow' ? 90 : 75,
        speed: mode === 'electric' ? 2.0 : 1.0,
        phase: 40,
        weightPolygon: computeDefaultBranchWeightPolygon('tip', joints, 0.16),
        featherPx: 11,
      },
    ];
  }

  return {
    enabled: true,
    template: rigType === 'wings' ? 'character' : 'custom',
    joints,
    branches,
    activeBranchId: branches[0]?.id ?? null,
    activeJointId: joints[0]?.id ?? null,
    showWeights: false,
    showBones: true,
    meshDensity: 20,
  };
}

/**
 * Pure pixel analyzer that inspects geometry (hollow ring vs tall plume vs thin bolt vs burst),
 * dominant emissive color, and black background presence to pick the best VFX animation automatically!
 */
export function analyzeRgbaForFxMotion(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): FxMotionAnalysisResult {
  const total = width * height;
  if (total < 16) {
    return {
      recommended: createDefaultFxMotionConfig(),
      detectedAr: 'تأثير عام',
      detectedZh: '通用特效',
      detectedEn: 'General FX',
      dominantColor: '#ffd26a',
      hasDarkBg: false,
      topology: defaultTopology(),
    };
  }

  let transparentPx = 0;
  let darkOpaquePx = 0;
  let activePx = 0;
  let centerActive = 0;
  let centerTotal = 0;
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let colorWeight = 0;
  let sharpEdgeHits = 0;
  let highBluePurple = 0;
  let highWarm = 0;

  // Check if corners are black/dark opaque (typical VFX stock images)
  const cornerCoords: Array<[number, number]> = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];
  let darkCorners = 0;
  for (const [cx, cy] of cornerCoords) {
    const o = (cy * width + cx) * 4;
    const lum = rgba[o] * 0.299 + rgba[o + 1] * 0.587 + rgba[o + 2] * 0.114;
    if (rgba[o + 3] > 200 && lum < 24) darkCorners++;
  }

  const cxMid = width * 0.5;
  const cyMid = height * 0.5;
  const innerR = Math.min(width, height) * 0.2;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const o = i * 4;
      const r = rgba[o];
      const g = rgba[o + 1];
      const b = rgba[o + 2];
      const a = rgba[o + 3];
      const lum = r * 0.299 + g * 0.587 + b * 0.114;

      if (a < 28) transparentPx++;
      else if (lum < 22) darkOpaquePx++;

      // Consider pixel part of the glowing effect if visible and not pure black bg
      const isEffect = a >= 28 && (transparentPx > 0 || darkCorners < 3 || lum >= 26);
      if (isEffect && lum >= 18) {
        activePx++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        // Weight color sampling toward vibrant bright pixels
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum > 70 && sat > 20) {
          const w = (lum / 255) * (sat / 255);
          rSum += r * w;
          gSum += g * w;
          bSum += b * w;
          colorWeight += w;
        }

        if (b > r + 28 && b > 120) highBluePurple++;
        if (r > b + 35 && r > 150) highWarm++;

        if (x + 1 < width) {
          const oR = o + 4;
          const lumR = rgba[oR] * 0.299 + rgba[oR + 1] * 0.587 + rgba[oR + 2] * 0.114;
          if (Math.abs(lum - lumR) > 75) sharpEdgeHits++;
        }
      }

      if (Math.hypot(x - cxMid, y - cyMid) <= innerR) {
        centerTotal++;
        if (isEffect && lum >= 24) centerActive++;
      }
    }
  }

  const hasDarkBg = transparentPx < total * 0.08 && darkCorners >= 3 && darkOpaquePx > total * 0.12;
  const subW = Math.max(1, maxX - minX + 1);
  const subH = Math.max(1, maxY - minY + 1);
  const aspect = subH / subW;
  const centerFill = centerTotal > 0 ? centerActive / centerTotal : 1;
  const fillRatio = activePx / Math.max(1, subW * subH);
  const sharpRatio = sharpEdgeHits / Math.max(1, activePx);
  const isCool = highBluePurple > highWarm * 1.1;

  const domColor =
    colorWeight > 0.1
      ? rgbToHex(rSum / colorWeight, gSum / colorWeight, bSum / colorWeight)
      : isCool
      ? '#67e8f9'
      : '#ffd26a';

  const topology = analyzeRgbaRigTopology(rgba, width, height);
  const proDefaults: Partial<FxMotionConfig> = {
    decomposeLayers: true,
    autoRig: true,
    rigType: topology.rigType,
    coreIntensity: 72,
    auraIntensity: 56,
    secondaryMotion: 68,
    chromaSplit: isCool ? 24 : 16,
  };

  // Classification tailored cleanly to rings, vortices, fire plumes, bolts, bursts & halos
  if (centerFill < 0.28 && aspect >= 0.7 && aspect <= 1.45) {
    if (sharpRatio > 0.16 && isCool) {
      return {
        recommended: {
          ...proDefaults,
          enabled: true,
          mode: 'electric',
          intensity: 58,
          speed: 1.4,
          smoothness: 38,
          glowPulse: 68,
          flicker: 44,
          scaleBreathe: 3,
          removeDarkBg: hasDarkBg,
          blendMode: hasDarkBg ? 'screen' : 'normal',
          sparksEnabled: true,
          sparkColor: domColor,
          sparkDensity: 48,
          coreIntensity: 84,
          chromaSplit: 32,
          detectedLabel: 'حلقة برق',
        },
        detectedAr: 'حلقة برق / طاقة كهربائية',
        detectedZh: '雷电能量环',
        detectedEn: 'Electric Ring',
        dominantColor: domColor,
        hasDarkBg,
        topology,
      };
    }
    return {
      recommended: {
        ...proDefaults,
        enabled: true,
        mode: 'swirl',
        intensity: 64,
        speed: 1.0,
        smoothness: 76,
        glowPulse: 54,
        flicker: 14,
        scaleBreathe: 4,
        removeDarkBg: hasDarkBg,
        blendMode: hasDarkBg ? 'screen' : 'normal',
        sparksEnabled: true,
        sparkColor: domColor,
        sparkDensity: 42,
        coreIntensity: 70,
        detectedLabel: 'دوامة / حلقة',
      },
      detectedAr: 'دوامة / إعصار دائري',
      detectedZh: '旋涡圆环',
      detectedEn: 'Vortex Ring',
      dominantColor: domColor,
      hasDarkBg,
      topology,
    };
  }

  if ((aspect >= 2.0 && fillRatio < 0.48) || (aspect >= 3.2 && fillRatio < 0.6)) {
    return {
      recommended: {
        ...proDefaults,
        enabled: true,
        mode: 'electric',
        intensity: 64,
        speed: 1.6,
        smoothness: 30,
        glowPulse: 74,
        flicker: 52,
        scaleBreathe: 2,
        removeDarkBg: hasDarkBg,
        blendMode: hasDarkBg ? 'screen' : 'normal',
        sparksEnabled: true,
        sparkColor: domColor,
        sparkDensity: 52,
        coreIntensity: 88,
        chromaSplit: 34,
        detectedLabel: 'صاعقة برق',
      },
      detectedAr: 'صاعقة / عمود برق',
      detectedZh: '垂直闪电',
      detectedEn: 'Lightning Bolt',
      dominantColor: domColor,
      hasDarkBg,
      topology,
    };
  }

  if (aspect >= 1.28) {
    return {
      recommended: {
        ...proDefaults,
        enabled: true,
        mode: 'fire-flow',
        intensity: 64,
        speed: 1.1,
        smoothness: 68,
        glowPulse: 58,
        flicker: 24,
        scaleBreathe: 3,
        removeDarkBg: hasDarkBg,
        blendMode: hasDarkBg ? 'screen' : 'normal',
        sparksEnabled: true,
        sparkColor: domColor,
        sparkDensity: 52,
        coreIntensity: 78,
        secondaryMotion: 76,
        detectedLabel: 'لهب صاعد',
      },
      detectedAr: 'تأثير ناري / شعلة صاعدة',
      detectedZh: '升腾烈焰',
      detectedEn: 'Rising Flame Plume',
      dominantColor: domColor,
      hasDarkBg,
      topology,
    };
  }

  if (sharpRatio > 0.14 && isCool) {
    return {
      recommended: {
        ...proDefaults,
        enabled: true,
        mode: 'burst',
        intensity: 60,
        speed: 1.2,
        smoothness: 52,
        glowPulse: 72,
        flicker: 34,
        scaleBreathe: 8,
        removeDarkBg: hasDarkBg,
        blendMode: hasDarkBg ? 'screen' : 'normal',
        sparksEnabled: true,
        sparkColor: domColor,
        sparkDensity: 56,
        coreIntensity: 86,
        chromaSplit: 36,
        detectedLabel: 'انفجار طاقة',
      },
      detectedAr: 'نبض وانفجار طاقة',
      detectedZh: '能量爆发',
      detectedEn: 'Energy Burst',
      dominantColor: domColor,
      hasDarkBg,
      topology,
    };
  }

  return {
    recommended: {
      ...proDefaults,
      enabled: true,
      mode: highWarm > highBluePurple ? 'fire-flow' : 'liquid-wave',
      intensity: 56,
      speed: 0.9,
      smoothness: 78,
      glowPulse: 48,
      flicker: 14,
      scaleBreathe: 4,
      removeDarkBg: hasDarkBg,
      blendMode: hasDarkBg ? 'screen' : 'normal',
      sparksEnabled: true,
      sparkColor: domColor,
      sparkDensity: 34,
      detectedLabel: highWarm > highBluePurple ? 'لهب مرن' : 'انسياب سائل',
    },
    detectedAr: highWarm > highBluePurple ? 'لهب / طاقة دافئة' : 'تأثير سائل / هالة',
    detectedZh: highWarm > highBluePurple ? '火焰特效' : '流光特效',
    detectedEn: highWarm > highBluePurple ? 'Flame FX' : 'Flow FX',
    dominantColor: domColor,
    hasDarkBg,
    topology,
  };
}

export async function analyzeImageForFxMotion(imageSrc: string): Promise<FxMotionAnalysisResult> {
  if (typeof document === 'undefined' || !imageSrc) {
    return {
      recommended: createDefaultFxMotionConfig(),
      detectedAr: 'تأثير عام',
      detectedZh: '通用特效',
      detectedEn: 'General FX',
      dominantColor: '#ffd26a',
      hasDarkBg: false,
      topology: defaultTopology(),
    };
  }
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load image'));
    el.src = imageSrc;
  });

  const natW = Math.max(1, img.naturalWidth || img.width);
  const natH = Math.max(1, img.naturalHeight || img.height);
  const maxDim = 96;
  const sc = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(8, Math.round(natW * sc));
  const h = Math.max(8, Math.round(natH * sc));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  return analyzeRgbaForFxMotion(data, w, h);
}

// ---------------------------------------------------------------------------
// REAL-TIME SEAMLESS PIXEL-FLOW FX RENDERER
// ---------------------------------------------------------------------------

interface CachedSourcePixels {
  key: string;
  w: number;
  h: number;
  data: Uint8ClampedArray;
  core: Uint8ClampedArray; // High-luminance inner energy veins & hot core
  aura: Uint8ClampedArray; // Soft blurred atmospheric outer glow
  topology: FxRigTopology;
}

const srcPixelCache = new Map<string, CachedSourcePixels>();
let fxOutCanvas: HTMLCanvasElement | null = null;
let fxOutCtx: CanvasRenderingContext2D | null = null;
let fxOutImgData: ImageData | null = null;
let fxCoreCanvas: HTMLCanvasElement | null = null;
let fxCoreCtx: CanvasRenderingContext2D | null = null;
let fxCoreImgData: ImageData | null = null;
let fxAuraCanvas: HTMLCanvasElement | null = null;
let fxAuraCtx: CanvasRenderingContext2D | null = null;
let fxAuraImgData: ImageData | null = null;

/**
 * Pure separable spectral decomposition: splits any RGBA buffer into:
 * 1. Clean Body RGBA (optionally stripping dark/black backgrounds into real alpha)
 * 2. Hot Inner Core / Energy Veins RGBA (bright emissive ridges isolated smoothly)
 * 3. Soft Deep Ambient Aura RGBA (multi-pass blurred atmospheric glow)
 */
export function decomposeRgbaBuffers(
  input: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  removeDarkBg: boolean
): {
  body: Uint8ClampedArray;
  core: Uint8ClampedArray;
  aura: Uint8ClampedArray;
} {
  const body = new Uint8ClampedArray(input);

  // Smooth luminance-to-alpha black background removal for genuine transparent SVGA export!
  if (removeDarkBg) {
    for (let i = 0; i < body.length; i += 4) {
      const r = body[i];
      const g = body[i + 1];
      const b = body[i + 2];
      const a = body[i + 3];
      if (a === 0) continue;
      const maxC = Math.max(r, g, b);
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      const strength = Math.max(maxC * 0.72, lum);
      if (strength < 10) {
        body[i + 3] = 0;
      } else if (strength < 68) {
        const t = (strength - 10) / 58;
        const smooth = t * t * (3 - 2 * t);
        body[i + 3] = Math.round(a * smooth);
      }
    }
  }

  // Extract Hot Inner Core & Luminous Energy Veins
  const core = new Uint8ClampedArray(body.length);
  for (let i = 0; i < body.length; i += 4) {
    const a = body[i + 3];
    if (a < 10) continue;
    const r = body[i];
    const g = body[i + 1];
    const b = body[i + 2];
    const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
    const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    const energy = lum * 0.82 + sat * 0.28;
    if (energy <= 0.42) continue;
    const t = Math.min(1, (energy - 0.42) / 0.44);
    const smooth = t * t * (3 - 2 * t);
    // Boost hot core slightly toward crisp incandescence
    core[i] = Math.min(255, Math.round(r * (1.08 + smooth * 0.22)));
    core[i + 1] = Math.min(255, Math.round(g * (1.08 + smooth * 0.2)));
    core[i + 2] = Math.min(255, Math.round(b * (1.08 + smooth * 0.22)));
    core[i + 3] = Math.round(a * smooth);
  }

  // Extract Soft Blurred Ambient Aura via fast separable box blur (radius = 4px)
  const tmp = new Uint8ClampedArray(body.length);
  const aura = new Uint8ClampedArray(body.length);
  const rad = 4;
  // Horizontal pass
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let rs = 0, gs = 0, bs = 0, as = 0, cnt = 0;
      const x0 = Math.max(0, x - rad);
      const x1 = Math.min(w - 1, x + rad);
      for (let kx = x0; kx <= x1; kx++) {
        const o = (row + kx) * 4;
        const a = body[o + 3];
        if (a > 0) {
          rs += body[o] * a;
          gs += body[o + 1] * a;
          bs += body[o + 2] * a;
          as += a;
        }
        cnt++;
      }
      const out = (row + x) * 4;
      if (as > 0) {
        tmp[out] = Math.round(rs / as);
        tmp[out + 1] = Math.round(gs / as);
        tmp[out + 2] = Math.round(bs / as);
        tmp[out + 3] = Math.round(as / cnt);
      }
    }
  }
  // Vertical pass
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - rad);
    const y1 = Math.min(h - 1, y + rad);
    for (let x = 0; x < w; x++) {
      let rs = 0, gs = 0, bs = 0, as = 0, cnt = 0;
      for (let ky = y0; ky <= y1; ky++) {
        const o = (ky * w + x) * 4;
        const a = tmp[o + 3];
        if (a > 0) {
          rs += tmp[o] * a;
          gs += tmp[o + 1] * a;
          bs += tmp[o + 2] * a;
          as += a;
        }
        cnt++;
      }
      const out = (y * w + x) * 4;
      if (as > 0) {
        aura[out] = Math.min(255, Math.round((rs / as) * 1.15));
        aura[out + 1] = Math.min(255, Math.round((gs / as) * 1.12));
        aura[out + 2] = Math.min(255, Math.round((bs / as) * 1.18));
        aura[out + 3] = Math.round((as / cnt) * 0.92);
      }
    }
  }

  return { body, core, aura };
}

export interface DecomposedImageLayersResult {
  bodyDataUrl: string;
  coreDataUrl: string;
  auraDataUrl: string;
  skeleton: SkeletonConfig;
  analysis: FxMotionAnalysisResult;
}

/**
 * Physically splits an uploaded image into 3 real transparent PNG layers (Aura, Rigged Body, Hot Core)
 * plus a genuine editable 2D SkeletonConfig ready to insert directly into the layer stack!
 */
export async function decomposeImageToLayers(
  imageSrc: string,
  opts?: { removeDarkBg?: boolean; rigType?: FxRigType; mode?: FxMotionMode }
): Promise<DecomposedImageLayersResult> {
  if (typeof document === 'undefined' || !imageSrc) {
    throw new Error('Image decomposition requires browser canvas');
  }
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load image'));
    el.src = imageSrc;
  });

  const natW = Math.max(16, img.naturalWidth || img.width);
  const natH = Math.max(16, img.naturalHeight || img.height);
  const maxDim = 320;
  const sc = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(16, Math.round(natW * sc));
  const h = Math.max(16, Math.round(natH * sc));

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, 0, 0, w, h);
  const raw = ctx.getImageData(0, 0, w, h).data;

  const analysis = analyzeRgbaForFxMotion(raw, w, h);
  const stripDark = opts?.removeDarkBg ?? analysis.hasDarkBg;
  const buffers = decomposeRgbaBuffers(raw, w, h, stripDark);

  const toPng = (arr: Uint8ClampedArray) => {
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const octx = out.getContext('2d')!;
    const im = octx.createImageData(w, h);
    im.data.set(arr);
    octx.putImageData(im, 0, 0);
    return out.toDataURL('image/png');
  };

  const skeleton = buildAutoSkeletonConfig(
    analysis.topology,
    opts?.rigType,
    opts?.mode ?? analysis.recommended.mode ?? 'fire-flow'
  );

  return {
    bodyDataUrl: toPng(buffers.body),
    coreDataUrl: toPng(buffers.core),
    auraDataUrl: toPng(buffers.aura),
    skeleton,
    analysis,
  };
}

function getSourcePixels(
  img: HTMLImageElement,
  cacheKey: string,
  targetW: number,
  targetH: number,
  removeDarkBg: boolean
): CachedSourcePixels | null {
  if (typeof document === 'undefined') return null;
  const fullKey = `${cacheKey}|${targetW}x${targetH}|${removeDarkBg ? 1 : 0}`;
  const hit = srcPixelCache.get(fullKey);
  if (hit) return hit;

  try {
    const c = document.createElement('canvas');
    c.width = targetW;
    c.height = targetH;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx || typeof ctx.getImageData !== 'function') return null;
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    const buffers = decomposeRgbaBuffers(imgData.data, targetW, targetH, removeDarkBg);
    const topology = analyzeRgbaRigTopology(buffers.body, targetW, targetH);

    const entry: CachedSourcePixels = {
      key: fullKey,
      w: targetW,
      h: targetH,
      data: buffers.body,
      core: buffers.core,
      aura: buffers.aura,
      topology,
    };
    if (srcPixelCache.size > 10) {
      const firstKey = srcPixelCache.keys().next().value;
      if (firstKey) srcPixelCache.delete(firstKey);
    }
    srcPixelCache.set(fullKey, entry);
    return entry;
  } catch {
    return null;
  }
}

function ensureSurface(
  slot: 'out' | 'core' | 'aura',
  w: number,
  h: number
): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imageData: ImageData;
} | null {
  if (typeof document === 'undefined') return null;
  try {
    let canvas = slot === 'out' ? fxOutCanvas : slot === 'core' ? fxCoreCanvas : fxAuraCanvas;
    let ctx = slot === 'out' ? fxOutCtx : slot === 'core' ? fxCoreCtx : fxAuraCtx;
    let imageData = slot === 'out' ? fxOutImgData : slot === 'core' ? fxCoreImgData : fxAuraImgData;

    if (!canvas) canvas = document.createElement('canvas');
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      ctx = null;
      imageData = null;
    }
    if (!ctx) {
      ctx = canvas.getContext('2d');
      if (!ctx || typeof ctx.createImageData !== 'function') return null;
    }
    if (!imageData || imageData.width !== w || imageData.height !== h) {
      imageData = ctx.createImageData(w, h);
    }

    if (slot === 'out') { fxOutCanvas = canvas; fxOutCtx = ctx; fxOutImgData = imageData; }
    else if (slot === 'core') { fxCoreCanvas = canvas; fxCoreCtx = ctx; fxCoreImgData = imageData; }
    else { fxAuraCanvas = canvas; fxAuraCtx = ctx; fxAuraImgData = imageData; }

    return { canvas, ctx, imageData };
  } catch {
    return null;
  }
}

function sampleRgbaBilinear(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  sx: number,
  sy: number,
  out: [number, number, number, number]
) {
  if (sx < -0.5 || sx >= w - 0.5 || sy < -0.5 || sy >= h - 0.5) {
    out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0;
    return;
  }
  const cx = Math.max(0, Math.min(w - 1.0001, sx));
  const cy = Math.max(0, Math.min(h - 1.0001, sy));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = cx - x0;
  const fy = cy - y0;

  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;

  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  out[0] = src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11;
  out[1] = src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11;
  out[2] = src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11;
  out[3] = src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11;
}

/**
 * Computes live articulated follow-through bone-chain displacement for any UV pixel.
 * Gives handcrafted overlapping action (root stays grounded while wing tips & flame crests whip smoothly!).
 */
function sampleRigFollowThrough(
  rigType: Exclude<FxRigType, 'auto'>,
  u: number,
  v: number,
  phase: number,
  amp: number,
  secAmt: number,
  w: number,
  h: number
): [number, number] {
  if (secAmt <= 0.01) return [0, 0];
  const strength = amp * secAmt;
  if (rigType === 'wings') {
    // Symmetric mirrored wing flap + feather-tip lag around center spine (u = 0.5)
    const wingDist = Math.abs(u - 0.5) * 2; // 0 at body spine -> 1 at outer wing tips
    const bend = wingDist * wingDist;
    const flap = Math.sin(phase - wingDist * 1.45) * h * 0.075 * strength * bend;
    const tuck = Math.cos(phase - wingDist * 1.1) * (u < 0.5 ? 1 : -1) * w * 0.032 * strength * bend;
    return [tuck, flap];
  }
  if (rigType === 'ring') {
    // Harmonic elliptical breathing + counter-rotating shear wave
    const dx = u - 0.5;
    const dy = v - 0.5;
    const r = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const oval = Math.sin(ang * 2 - phase) * 0.045 * strength * (0.4 + r);
    const shear = Math.sin(r * Math.PI * 3 + phase) * 0.025 * strength;
    return [
      (Math.cos(ang) * oval - Math.sin(ang) * shear) * w,
      (Math.sin(ang) * oval + Math.cos(ang) * shear) * h,
    ];
  }
  if (rigType === 'radial') {
    const dx = u - 0.5;
    const dy = v - 0.5;
    const r = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const surge = Math.sin(ang * 4 - phase * 2) * r * 0.075 * strength;
    return [Math.cos(ang) * surge * w, Math.sin(ang) * surge * h];
  }
  // 'spine': anchored base -> smooth cubic overlapping whip toward upper tips!
  const hFactor = Math.pow(Math.max(0, 1 - v), 1.45);
  const whipX = Math.sin(phase - (1 - v) * 2.1) * w * 0.068 * strength * hFactor;
  const stretchY = Math.cos(phase * 2 - (1 - v) * 1.6) * h * 0.024 * strength * hFactor;
  return [whipX, stretchY];
}

/**
 * Pure per-pixel seamless FX warp kernel (also directly unit-testable in Node!).
 * Accepts optional resolved rigType & secondaryMotion phase offset for multi-layer spectral passes.
 */
export function warpFxPixels(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  w: number,
  h: number,
  cfg: FxMotionConfig,
  timeSec: number,
  durationSec: number,
  rigTypeOverride?: Exclude<FxRigType, 'auto'>,
  phaseScale = 1,
  phaseOffsetRad = 0
) {
  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const dir = cfg.reverse ? -1 : 1;
  const baseCycles = Math.max(1, Math.round(safeDur * Math.max(0.25, cfg.speed)));
  const cycles = Math.max(1, Math.round(baseCycles * Math.max(1, phaseScale)));
  const tau = Math.PI * 2;
  const phase = loopProgress * tau * cycles * dir + phaseOffsetRad;
  const flow = loopProgress * cycles * dir + phaseOffsetRad / tau; // exact integer wrap -> 0 seam!

  const amp = Math.max(0, Math.min(1, cfg.intensity / 100));
  const smooth = Math.max(0, Math.min(1, cfg.smoothness / 100));
  const useRig = cfg.autoRig !== false;
  const secAmt = useRig ? Math.max(0, Math.min(1, (cfg.secondaryMotion ?? 64) / 100)) : 0;
  const resolvedRig: Exclude<FxRigType, 'auto'> =
    rigTypeOverride ?? (cfg.rigType && cfg.rigType !== 'auto' ? cfg.rigType : 'spine');

  const glowBoost = (cfg.glowPulse / 100) * (0.5 + 0.5 * Math.sin(phase * 2));
  const flickAmt = cfg.flicker / 100;
  const breatheScale = 1 + (cfg.scaleBreathe / 100) * Math.sin(phase);
  const tile = getFxNoiseTile();

  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.max(1, Math.min(w, h) * 0.5);
  const sampleBuf: [number, number, number, number] = [0, 0, 0, 0];

  // Quantized electric jitter index modulo exact integer steps per loop (100% seamless!)
  const elecSteps = Math.max(4, cycles * 10);
  const elecSeed = Math.floor(loopProgress * elecSteps) % elecSteps;
  const elecFlick =
    cfg.mode === 'electric'
      ? 0.86 + 0.3 * hash01(elecSeed * 19.7 + 3.1) * flickAmt + glowBoost * 0.3
      : 1 + Math.sin(phase * 3) * 0.14 * flickAmt + glowBoost * 0.24;

  const cosSpin = Math.cos(phase);
  const sinSpin = Math.sin(phase);
  const invBreathe = 1 / Math.max(0.5, breatheScale);

  for (let y = 0; y < h; y++) {
    const v = y / Math.max(1, h - 1);
    const dy = (y - cy) * invBreathe;
    const rowOff = y * w * 4;

    for (let x = 0; x < w; x++) {
      const u = x / Math.max(1, w - 1);
      const dx = (x - cx) * invBreathe;
      let sx = cx + dx;
      let sy = cy + dy;

      if (cfg.mode === 'fire-flow') {
        const liftWeight = 0.2 + Math.pow(1 - v, 0.72) * 0.8;
        const freq = 1.6 + (1 - smooth) * 1.4;
        const nx = sampleTile(tile, u * freq, v * freq + flow) - 0.5;
        const ny = sampleTile(tile, u * freq + 0.37, v * freq * 1.2 + flow * 2) - 0.5;
        const swayX = Math.sin(v * tau * 1.6 - phase) * 0.4;
        sx = cx + dx + (nx * 0.82 + swayX * 0.35) * w * 0.085 * amp * liftWeight;
        sy = cy + dy + ny * h * 0.055 * amp * liftWeight;
      } else if (cfg.mode === 'swirl') {
        const r = Math.hypot(dx, dy);
        const rNorm = Math.min(1.5, r / maxR);
        const baseTheta = Math.atan2(dy, dx);
        const swirlWave = Math.sin(rNorm * tau * 1.25 - phase) * 0.28 * amp * (1 - rNorm * 0.32);
        const wobble =
          (sampleTile(tile, u * 1.4 + flow * 0.5, v * 1.4 - flow * 0.5) - 0.5) *
          0.16 *
          amp *
          (1 - smooth * 0.5);
        const theta = baseTheta - phase + swirlWave;
        const rWarp = r * (1 + wobble * 0.32);
        sx = cx + Math.cos(theta) * rWarp;
        sy = cy + Math.sin(theta) * rWarp;
      } else if (cfg.mode === 'electric') {
        const r = Math.hypot(dx, dy);
        const rNorm = Math.min(1.4, r / maxR);
        const jitterBandX =
          (hash01(Math.floor(v * (8 + (1 - smooth) * 14)) * 7.3 + elecSeed * 31.1) - 0.5) *
          w *
          0.055 *
          amp;
        const jitterBandY =
          (hash01(Math.floor(u * (8 + (1 - smooth) * 14)) * 11.7 + elecSeed * 17.9) - 0.5) *
          h *
          0.045 *
          amp;
        const nArc = sampleTile(tile, u * 2.8 + elecSeed * 0.13, v * 2.8 - flow) - 0.5;
        const arcPush = nArc * maxR * 0.08 * amp * (0.4 + rNorm * 0.6);
        const ang = Math.atan2(dy, dx);
        sx = cx + dx + jitterBandX + Math.cos(ang) * arcPush;
        sy = cy + dy + jitterBandY + Math.sin(ang) * arcPush;
      } else if (cfg.mode === 'burst') {
        const r = Math.hypot(dx, dy);
        const rNorm = r / maxR;
        const ang = Math.atan2(dy, dx);
        const shock = Math.sin(rNorm * tau * 1.8 - phase) * 0.095 * amp;
        const starWobble = Math.sin(ang * 5 + phase) * 0.035 * amp * (1 - smooth * 0.45);
        const rNext = r * (1 - shock + starWobble);
        sx = cx + Math.cos(ang) * rNext;
        sy = cy + Math.sin(ang) * rNext;
      } else if (cfg.mode === 'liquid-wave') {
        const freq = 1.2 + (1 - smooth) * 1.0;
        const n1 = sampleTile(tile, u * freq + flow, v * freq) - 0.5;
        const n2 = sampleTile(tile, u * freq, v * freq - flow) - 0.5;
        sx = cx + dx + n1 * w * 0.075 * amp;
        sy = cy + dy + n2 * h * 0.075 * amp;
      } else if (cfg.mode === 'spin-pulse') {
        sx = cx + dx * cosSpin + dy * sinSpin;
        sy = cy - dx * sinSpin + dy * cosSpin;
      } else {
        const wave = Math.sin(v * tau + phase) * w * 0.014 * amp;
        sx = cx + dx + wave;
        sy = cy + dy;
      }

      // Layer articulated follow-through bone-chain secondary motion on top of flow warp
      if (useRig && secAmt > 0.01 && cfg.mode !== 'spin-pulse') {
        const [rx, ry] = sampleRigFollowThrough(resolvedRig, u, v, phase, amp, secAmt, w, h);
        sx += rx;
        sy += ry;
      }

      sampleRgbaBilinear(src, w, h, sx, sy, sampleBuf);
      const o = rowOff + x * 4;
      const a = sampleBuf[3];
      if (a <= 1) {
        dst[o] = 0; dst[o + 1] = 0; dst[o + 2] = 0; dst[o + 3] = 0;
        continue;
      }

      const bright = Math.max(0.4, elecFlick);
      dst[o] = Math.min(255, Math.round(sampleBuf[0] * bright));
      dst[o + 1] = Math.min(255, Math.round(sampleBuf[1] * bright));
      dst[o + 2] = Math.min(255, Math.round(sampleBuf[2] * bright));
      dst[o + 3] = Math.min(255, Math.round(a));
    }
  }
}

/**
 * Draws a translucent live skeleton/rig guide overlay matching the procedural follow-through motion.
 */
function drawLiveRigOverlay(
  ctx: CanvasRenderingContext2D,
  topology: FxRigTopology,
  cfg: FxMotionConfig,
  layerW: number,
  layerH: number,
  timeSec: number,
  durationSec: number
) {
  const skel = buildAutoSkeletonConfig(topology, cfg.rigType, cfg.mode);
  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const dir = cfg.reverse ? -1 : 1;
  const cycles = Math.max(1, Math.round(safeDur * Math.max(0.25, cfg.speed)));
  const phase = loopProgress * Math.PI * 2 * cycles * dir;
  const amp = Math.max(0, Math.min(1, cfg.intensity / 100));
  const secAmt = Math.max(0, Math.min(1, (cfg.secondaryMotion ?? 64) / 100));
  const resolvedRig: Exclude<FxRigType, 'auto'> =
    cfg.rigType && cfg.rigType !== 'auto' ? cfg.rigType : topology.rigType;

  const posMap = new Map<string, Point2D>();
  for (const j of skel.joints) {
    const [dx, dy] = sampleRigFollowThrough(resolvedRig, j.x, j.y, phase, amp, secAmt, 1, 1);
    posMap.set(j.id, {
      x: (j.x - dx) * layerW,
      y: (j.y - dy) * layerH,
    });
  }

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.setLineDash([4, 3]);
  for (const j of skel.joints) {
    if (!j.parentId) continue;
    const a = posMap.get(j.parentId);
    const b = posMap.get(j.id);
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const j of skel.joints) {
    const p = posMap.get(j.id);
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, j.parentId ? 4 : 5.5, 0, Math.PI * 2);
    ctx.fillStyle = j.parentId ? 'rgba(167, 139, 250, 0.92)' : 'rgba(52, 211, 153, 0.95)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Renders an image layer with Pro 4-Layer Spectral Decomposition + Procedural Auto-Rigging:
 * 1) Lagged Soft Deep Ambient Aura
 * 2) Articulated Main Body Structure
 * 3) Optional Chromatic RGB Energy Split on Surge Peaks
 * 4) Independent Fast-Phase Additive Hot Core / Energy Veins
 * 5) Motion-Streaked Directional Sparks
 * 6) Optional Live Skeleton Rig Guide Overlay
 */
export function renderFxMotionLayer(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  img: HTMLImageElement,
  timeSec: number,
  durationSec: number,
  allowRigOverlay = true
): boolean {
  const cfg = layer.fxMotion;
  if (!cfg || !cfg.enabled) return false;

  const w = Math.max(8, Math.round(layer.width));
  const h = Math.max(8, Math.round(layer.height));
  const maxDim = 240;
  const sc = Math.min(1, maxDim / Math.max(w, h));
  const simW = Math.max(12, Math.round(w * sc));
  const simH = Math.max(12, Math.round(h * sc));

  const src = getSourcePixels(img, layer.imageSrc || layer.id, simW, simH, cfg.removeDarkBg);
  const out = ensureSurface('out', simW, simH);
  if (!src || !out) return false;

  const resolvedRig: Exclude<FxRigType, 'auto'> =
    cfg.rigType && cfg.rigType !== 'auto' ? cfg.rigType : src.topology.rigType;
  const useDecomp = cfg.decomposeLayers !== false;
  const auraStrength = useDecomp ? Math.max(0, Math.min(1, (cfg.auraIntensity ?? 54) / 100)) : 0;
  const coreStrength = useDecomp ? Math.max(0, Math.min(1, (cfg.coreIntensity ?? 68) / 100)) : 0;
  const chromaAmt = useDecomp ? Math.max(0, Math.min(1, (cfg.chromaSplit ?? 18) / 100)) : 0;

  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const cycles = Math.max(1, Math.round(safeDur * Math.max(0.25, cfg.speed)));
  const tau = Math.PI * 2;
  const pulse = 0.5 + 0.5 * Math.sin(loopProgress * tau * cycles * 2);

  // Warp main body structure
  warpFxPixels(src.data, out.imageData.data, simW, simH, cfg, timeSec, durationSec, resolvedRig, 1, 0);
  out.ctx.putImageData(out.imageData, 0, 0);

  ctx.save();
  if (cfg.hueShift !== 0) {
    ctx.filter = `hue-rotate(${cfg.hueShift}deg)`;
  }
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;

  // PASS 1: Deep Ambient Aura (lagged behind the core for rich parallax depth!)
  if (auraStrength > 0.04) {
    const auraSurf = ensureSurface('aura', simW, simH);
    if (auraSurf) {
      warpFxPixels(
        src.aura,
        auraSurf.imageData.data,
        simW,
        simH,
        { ...cfg, intensity: cfg.intensity * 0.72 },
        timeSec,
        durationSec,
        resolvedRig,
        1,
        -0.55
      );
      auraSurf.ctx.putImageData(auraSurf.imageData, 0, 0);
      const auraScale = 1.04 + pulse * 0.06 * auraStrength;
      const aw = layer.width * auraScale;
      const ah = layer.height * auraScale;
      ctx.save();
      ctx.globalCompositeOperation = cfg.blendMode === 'normal' ? 'screen' : 'lighter';
      ctx.globalAlpha = Math.min(0.85, auraStrength * (0.42 + pulse * 0.28));
      ctx.drawImage(
        auraSurf.canvas,
        0,
        0,
        simW,
        simH,
        (layer.width - aw) * 0.5,
        (layer.height - ah) * 0.5,
        aw,
        ah
      );
      ctx.restore();
    }
  }

  // PASS 2: Articulated Main Body
  ctx.globalCompositeOperation =
    cfg.blendMode === 'lighter'
      ? 'lighter'
      : cfg.blendMode === 'screen'
      ? 'screen'
      : 'source-over';
  ctx.globalAlpha = 1;
  ctx.drawImage(out.canvas, 0, 0, simW, simH, 0, 0, layer.width, layer.height);

  // PASS 3: Subtle Chromatic Energy Edge Split on Peak Surges
  if (chromaAmt > 0.05) {
    const splitPx = (2 + pulse * 4.5) * chromaAmt * (cfg.intensity / 65);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(0.28, chromaAmt * (0.12 + pulse * 0.14));
    ctx.drawImage(out.canvas, 0, 0, simW, simH, splitPx, -splitPx * 0.35, layer.width, layer.height);
    ctx.drawImage(out.canvas, 0, 0, simW, simH, -splitPx, splitPx * 0.35, layer.width, layer.height);
    ctx.restore();
  }

  // PASS 4: Independent Surging Hot Core / Energy Veins (faster 2x harmonic phase + additive glow!)
  if (coreStrength > 0.04) {
    const coreSurf = ensureSurface('core', simW, simH);
    if (coreSurf) {
      warpFxPixels(
        src.core,
        coreSurf.imageData.data,
        simW,
        simH,
        { ...cfg, intensity: Math.min(100, cfg.intensity * 1.18) },
        timeSec,
        durationSec,
        resolvedRig,
        2,
        1.1
      );
      coreSurf.ctx.putImageData(coreSurf.imageData, 0, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.92, coreStrength * (0.45 + pulse * 0.42));
      ctx.drawImage(coreSurf.canvas, 0, 0, simW, simH, 0, 0, layer.width, layer.height);
      ctx.restore();
    }
  }

  ctx.filter = 'none';

  // Soft additive breathing bloom pass for extra cinematic glow punch
  if (cfg.glowPulse > 12) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(0.42, (cfg.glowPulse / 100) * (0.1 + pulse * 0.2));
    ctx.drawImage(out.canvas, 0, 0, simW, simH, 0, 0, layer.width, layer.height);
    ctx.restore();
  }

  // PASS 5: Motion-Streaked Directional Sparks & Ember Trails
  if (cfg.sparksEnabled && cfg.sparkDensity > 0) {
    const count = Math.min(40, Math.max(8, Math.round((cfg.sparkDensity / 100) * 38)));
    const isRadial = cfg.mode === 'swirl' || cfg.mode === 'burst' || cfg.mode === 'spin-pulse';
    const cx = layer.width * 0.5;
    const cy = layer.height * 0.5;
    const maxR = Math.min(layer.width, layer.height) * 0.5;
    const rev = cfg.reverse ? -1 : 1;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const sparkColor = cfg.sparkColor || '#ffd26a';

    for (let i = 0; i < count; i++) {
      const s = i * 29.3 + 7.1;
      const r1 = hash01(s);
      const r2 = hash01(s + 3.7);
      const r3 = hash01(s + 9.9);
      const life = (loopProgress * cycles + r2) % 1;
      const alpha = Math.sin(life * Math.PI) * (0.55 + r3 * 0.45);
      if (alpha < 0.05) continue;

      let px = 0, py = 0, vx = 0, vy = -1;
      if (isRadial) {
        const ang = r1 * tau + (cfg.mode === 'swirl' ? life * 2.4 * rev : 0);
        const rad = maxR * (cfg.mode === 'burst' ? 0.14 + life * 0.94 : 0.38 + life * 0.58);
        px = cx + Math.cos(ang) * rad;
        py = cy + Math.sin(ang) * rad;
        const tx = cfg.mode === 'swirl' ? -Math.sin(ang) * rev : Math.cos(ang);
        const ty = cfg.mode === 'swirl' ? Math.cos(ang) * rev : Math.sin(ang);
        vx = tx * (5 + r3 * 10);
        vy = ty * (5 + r3 * 10);
      } else {
        const swayAmp = 12 + r3 * 10;
        px = layer.width * (0.16 + r1 * 0.68) + Math.sin(life * tau * 2 + r1 * tau) * swayAmp;
        py = layer.height * (0.86 - life * 0.8);
        vx = Math.cos(life * tau * 2 + r1 * tau) * 4.5;
        vy = -(6 + r3 * 10);
      }

      const width = (1.1 + r3 * 2.1) * (1 - life * 0.4);
      // Tapered luminous trail
      ctx.globalAlpha = alpha * 0.72;
      ctx.strokeStyle = sparkColor;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(px - vx, py - vy);
      ctx.lineTo(px, py);
      ctx.stroke();

      // Hot white-tinted spark head
      ctx.globalAlpha = Math.min(1, alpha * 1.1);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, width * 0.72, 0, tau);
      ctx.fill();
    }
    ctx.restore();
  }

  // PASS 6: Live Procedural Rig Skeleton Overlay (preview only, never baked into SVGA export)
  if (allowRigOverlay && cfg.showRigOverlay) {
    drawLiveRigOverlay(ctx, src.topology, cfg, layer.width, layer.height, timeSec, durationSec);
  }

  ctx.imageSmoothingEnabled = prevSmooth;
  ctx.restore();
  return true;
}
