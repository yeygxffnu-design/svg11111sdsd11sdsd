import type {
  DisplacementConfig,
  DisplacementPinEdge,
  HairFlowConfig,
  LightningChannel,
  LightningConfig,
  Point2D,
  SkeletonBranch,
  SkeletonConfig,
  SkeletonJoint,
  SkeletonMotionPreset,
  SkeletonTemplate,
} from '../types/svga';
import { mulberry32, snapLoopCycles } from '../utils/math';

export interface AnimatedJointState {
  id: string;
  parentId: string | null;
  branchId: string;
  bindX: number;
  bindY: number;
  x: number;
  y: number;
  angleDeltaRad: number;
  scaleMult: number;
}

export interface DeformedMeshGrid {
  cols: number;
  rows: number;
  /** Flattened array of length (cols+1)*(rows+1) in layer local pixels [0..width, 0..height] */
  xs: Float32Array;
  ys: Float32Array;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Distance from point p to line segment (a, b), plus projection parameter t in [0, 1].
 */
export function pointToSegmentDist(
  p: Point2D,
  a: Point2D,
  b: Point2D
): { dist: number; t: number; closest: Point2D } {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-8) {
    return { dist: Math.hypot(p.x - a.x, p.y - a.y), t: 0, closest: { ...a } };
  }
  const t = clamp(((p.x - a.x) * vx + (p.y - a.y) * vy) / lenSq, 0, 1);
  const cx = a.x + vx * t;
  const cy = a.y + vy * t;
  return {
    dist: Math.hypot(p.x - cx, p.y - cy),
    t,
    closest: { x: cx, y: cy },
  };
}

/**
 * Ray-casting point-in-polygon check.
 */
export function isPointInPolygon(pt: Point2D, polygon: Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Minimum Euclidean distance from point to any edge of a closed polygon.
 */
export function distanceToPolygonEdge(pt: Point2D, polygon: Point2D[]): number {
  if (polygon.length < 2) return Infinity;
  let minDist = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const { dist } = pointToSegmentDist(pt, a, b);
    if (dist < minDist) minDist = dist;
  }
  return minDist;
}

/**
 * Returns smooth feathered polygon weight in [0, 1].
 * 1.0 inside polygon; falls off smoothly to 0.0 outside over `featherNorm`.
 */
export function evaluatePolygonWeight(
  pt: Point2D,
  polygon: Point2D[],
  featherNorm: number
): number {
  if (polygon.length < 3) return 0;
  const safeFeather = Math.max(0.002, featherNorm);
  const inside = isPointInPolygon(pt, polygon);
  const edgeDist = distanceToPolygonEdge(pt, polygon);
  if (inside) {
    // Keep full 1.0 inside, softening just near the outer boundary for smooth transitions
    return 0.65 + 0.35 * smoothstep(0, safeFeather * 0.45, edgeDist);
  }
  if (edgeDist >= safeFeather) return 0;
  return 0.65 * (1 - smoothstep(0, safeFeather, edgeDist));
}

/**
 * Auto-generates an intuitive editable weight polygon around all joints belonging to a branch
 * (plus the branch root's parent joint) in normalized [0..1] coordinates.
 */
export function computeDefaultBranchWeightPolygon(
  branchId: string,
  joints: SkeletonJoint[],
  padding = 0.14
): Point2D[] {
  const byId = new Map(joints.map((j) => [j.id, j]));
  const branchJoints = joints.filter((j) => j.branchId === branchId);
  if (branchJoints.length === 0) return [];

  const pts: Point2D[] = [];
  for (const j of branchJoints) {
    pts.push({ x: j.x, y: j.y });
    if (j.parentId) {
      const parent = byId.get(j.parentId);
      if (parent && parent.branchId !== branchId) {
        pts.push({ x: (parent.x + j.x) * 0.5, y: (parent.y + j.y) * 0.5 });
      }
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const hw = Math.max(padding, (maxX - minX) * 0.5 + padding);
  const hh = Math.max(padding, (maxY - minY) * 0.5 + padding);

  // Build an 8-point rounded octagon so users can sculpt organic limbs/claws easily
  const diag = 0.78;
  return [
    { x: clamp(cx - hw * diag, -0.1, 1.1), y: clamp(cy - hh * diag, -0.1, 1.1) },
    { x: clamp(cx, -0.1, 1.1), y: clamp(cy - hh, -0.1, 1.1) },
    { x: clamp(cx + hw * diag, -0.1, 1.1), y: clamp(cy - hh * diag, -0.1, 1.1) },
    { x: clamp(cx + hw, -0.1, 1.1), y: clamp(cy, -0.1, 1.1) },
    { x: clamp(cx + hw * diag, -0.1, 1.1), y: clamp(cy + hh * diag, -0.1, 1.1) },
    { x: clamp(cx, -0.1, 1.1), y: clamp(cy + hh, -0.1, 1.1) },
    { x: clamp(cx - hw * diag, -0.1, 1.1), y: clamp(cy + hh * diag, -0.1, 1.1) },
    { x: clamp(cx - hw, -0.1, 1.1), y: clamp(cy, -0.1, 1.1) },
  ];
}

/**
 * Generates ready-to-use skeleton templates matching the Figma SVGA Editor presets:
 * - 'custom': empty rig ready for click-to-draw
 * - 'hand': palm spine + 3 claw/finger branches (like wolf claw in video!)
 * - 'character': central torso/head spine + left & right arm branches
 */
export function buildSkeletonTemplate(template: SkeletonTemplate): {
  joints: SkeletonJoint[];
  branches: SkeletonBranch[];
  activeBranchId: string | null;
  activeJointId: string | null;
} {
  if (template === 'hand') {
    const joints: SkeletonJoint[] = [
      { id: 'j_root', parentId: null, branchId: 'main', x: 0.45, y: 0.22 },
      { id: 'j_palm', parentId: 'j_root', branchId: 'main', x: 0.48, y: 0.46 },
      // Claw / Finger 1 (left)
      { id: 'j_b1_1', parentId: 'j_palm', branchId: 'branch_1', x: 0.26, y: 0.62 },
      { id: 'j_b1_2', parentId: 'j_b1_1', branchId: 'branch_1', x: 0.18, y: 0.82 },
      // Claw / Finger 2 (center)
      { id: 'j_b2_1', parentId: 'j_palm', branchId: 'branch_2', x: 0.50, y: 0.68 },
      { id: 'j_b2_2', parentId: 'j_b2_1', branchId: 'branch_2', x: 0.48, y: 0.88 },
      // Claw / Finger 3 (right)
      { id: 'j_b3_1', parentId: 'j_palm', branchId: 'branch_3', x: 0.72, y: 0.62 },
      { id: 'j_b3_2', parentId: 'j_b3_1', branchId: 'branch_3', x: 0.80, y: 0.80 },
    ];
    const branches: SkeletonBranch[] = [
      {
        id: 'main',
        name: '骨干',
        motionPreset: 'sway',
        amplitude: 45,
        speed: 1.0,
        phase: 0,
        weightPolygon: computeDefaultBranchWeightPolygon('main', joints, 0.16),
        featherPx: 10,
      },
      {
        id: 'branch_1',
        name: '分支 1',
        motionPreset: 'grip',
        amplitude: 100,
        speed: 1.0,
        phase: 0,
        weightPolygon: computeDefaultBranchWeightPolygon('branch_1', joints, 0.13),
        featherPx: 8,
      },
      {
        id: 'branch_2',
        name: '分支 2',
        motionPreset: 'grip',
        amplitude: 100,
        speed: 1.0,
        phase: 45,
        weightPolygon: computeDefaultBranchWeightPolygon('branch_2', joints, 0.13),
        featherPx: 8,
      },
      {
        id: 'branch_3',
        name: '分支 3',
        motionPreset: 'grip',
        amplitude: 100,
        speed: 1.0,
        phase: 90,
        weightPolygon: computeDefaultBranchWeightPolygon('branch_3', joints, 0.13),
        featherPx: 8,
      },
    ];
    return { joints, branches, activeBranchId: 'branch_1', activeJointId: 'j_palm' };
  }

  if (template === 'character') {
    const joints: SkeletonJoint[] = [
      { id: 'j_hips', parentId: null, branchId: 'main', x: 0.5, y: 0.78 },
      { id: 'j_chest', parentId: 'j_hips', branchId: 'main', x: 0.5, y: 0.48 },
      { id: 'j_head', parentId: 'j_chest', branchId: 'main', x: 0.5, y: 0.20 },
      { id: 'j_l_arm', parentId: 'j_chest', branchId: 'branch_1', x: 0.28, y: 0.52 },
      { id: 'j_l_hand', parentId: 'j_l_arm', branchId: 'branch_1', x: 0.16, y: 0.66 },
      { id: 'j_r_arm', parentId: 'j_chest', branchId: 'branch_2', x: 0.72, y: 0.52 },
      { id: 'j_r_hand', parentId: 'j_r_arm', branchId: 'branch_2', x: 0.84, y: 0.66 },
    ];
    const branches: SkeletonBranch[] = [
      {
        id: 'main',
        name: '骨干',
        motionPreset: 'breathe',
        amplitude: 65,
        speed: 1.0,
        phase: 0,
        weightPolygon: computeDefaultBranchWeightPolygon('main', joints, 0.18),
        featherPx: 12,
      },
      {
        id: 'branch_1',
        name: '分支 1',
        motionPreset: 'sway',
        amplitude: 85,
        speed: 1.0,
        phase: 0,
        weightPolygon: computeDefaultBranchWeightPolygon('branch_1', joints, 0.14),
        featherPx: 9,
      },
      {
        id: 'branch_2',
        name: '分支 2',
        motionPreset: 'sway',
        amplitude: 85,
        speed: 1.0,
        phase: 180,
        weightPolygon: computeDefaultBranchWeightPolygon('branch_2', joints, 0.14),
        featherPx: 9,
      },
    ];
    return { joints, branches, activeBranchId: 'main', activeJointId: 'j_chest' };
  }

  return { joints: [], branches: [], activeBranchId: null, activeJointId: null };
}

/**
 * Evaluates local bone rotation delta (radians) & length scale for a given motion preset,
 * quantized to exact integer cycles over `durationSec` for seamless SVGA looping.
 * Normalized by `branchLen` so multi-joint chains (e.g. 6–8 wing points) curve gracefully
 * without over-accumulating angles or folding/distorting the artwork.
 */
function evaluatePresetDelta(
  preset: SkeletonMotionPreset,
  amplitudePct: number,
  speed: number,
  phaseDeg: number,
  chainDepth: number,
  branchBoneIdx: number,
  branchLen: number,
  loopProgress: number,
  branchSign: number
): { angleDeltaRad: number; scaleMult: number } {
  if (preset === 'still' || amplitudePct <= 0.01) {
    return { angleDeltaRad: 0, scaleMult: 1 };
  }

  const cycles = snapLoopCycles(speed);
  const amp = clamp(amplitudePct / 100, 0, 2.5);
  const phaseRad = (phaseDeg * Math.PI) / 180;
  const tau = Math.PI * 2;
  const basePhase = loopProgress * tau * cycles + phaseRad;

  const safeLen = Math.max(1, branchLen);
  const frac = safeLen <= 1 ? 1 : (branchBoneIdx + 1) / safeLen; // (0..1] root->tip
  // Keep total tip angle consistent whether the user drew 2 joints or 8 joints
  const chainNorm = 1 / Math.pow(safeLen, 0.72);
  const profileWeight = 0.58 + 0.62 * frac;
  const waveLag = frac * 0.85;

  switch (preset) {
    case 'sway': {
      const deg = Math.sin(basePhase - waveLag) * 16 * amp * chainNorm * profileWeight;
      return { angleDeltaRad: (deg * Math.PI) / 180, scaleMult: 1 };
    }
    case 'bend': {
      const wave = 0.5 - 0.5 * Math.cos(basePhase - waveLag * 0.5);
      const deg = (wave * 24 - 6) * amp * chainNorm * profileWeight * branchSign;
      return {
        angleDeltaRad: (deg * Math.PI) / 180,
        scaleMult: clamp(1 - wave * 0.025 * amp * chainNorm, 0.88, 1.12),
      };
    }
    case 'grip': {
      // Claw / finger inward-outward grasping curl
      const curl = Math.pow(0.5 - 0.5 * Math.cos(basePhase), 1.2);
      const deg = curl * 28 * amp * chainNorm * (0.65 + 0.65 * frac) * branchSign;
      const shrink = 1 - curl * 0.04 * amp * chainNorm;
      return { angleDeltaRad: (deg * Math.PI) / 180, scaleMult: clamp(shrink, 0.85, 1.15) };
    }
    case 'wave': {
      const deg = Math.sin(basePhase - frac * 2.1) * 20 * amp * chainNorm * (0.6 + 0.65 * frac);
      return { angleDeltaRad: (deg * Math.PI) / 180, scaleMult: 1 };
    }
    case 'breathe': {
      const s = Math.sin(basePhase);
      const deg = s * 4.5 * amp * chainNorm;
      return {
        angleDeltaRad: (deg * Math.PI) / 180,
        scaleMult: clamp(1 + s * 0.055 * amp * Math.max(0.45, chainNorm), 0.88, 1.15),
      };
    }
    case 'pulse': {
      const s = Math.sin(basePhase);
      return {
        angleDeltaRad: 0,
        scaleMult: clamp(1 + s * 0.095 * amp * Math.max(0.5, chainNorm), 0.82, 1.22),
      };
    }
    case 'bounce': {
      const b = Math.sin(basePhase - waveLag * 0.6) + 0.22 * Math.sin(basePhase * 2 - waveLag);
      const deg = b * 13 * amp * chainNorm * profileWeight;
      return {
        angleDeltaRad: (deg * Math.PI) / 180,
        scaleMult: clamp(1 + Math.cos(basePhase) * 0.035 * amp * chainNorm, 0.88, 1.15),
      };
    }
    case 'custom':
    default: {
      const deg = Math.sin(basePhase - waveLag * 0.85) * 16 * amp * chainNorm * profileWeight;
      const sc = 1 + Math.cos(basePhase) * 0.03 * amp * chainNorm;
      return { angleDeltaRad: (deg * Math.PI) / 180, scaleMult: clamp(sc, 0.88, 1.15) };
    }
  }
}

/**
 * Forward-kinematics solver returning animated joint positions & accumulated rotations
 * in normalized [0..1] layer coordinates.
 * Pass `layerWidth` and `layerHeight` so rotations are computed in true isotropic pixel space
 * (zero aspect-ratio stretching or shearing on non-square layers!).
 */
export function evaluateAnimatedJoints(
  skeleton: SkeletonConfig,
  timeSec: number,
  durationSec: number,
  layerWidth = 1,
  layerHeight = 1
): AnimatedJointState[] {
  if (!skeleton.joints || skeleton.joints.length === 0) return [];

  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const safeW = Math.max(1e-3, layerWidth);
  const safeH = Math.max(1e-3, layerHeight);

  const branchMap = new Map<string, SkeletonBranch>();
  skeleton.branches.forEach((b) => branchMap.set(b.id, b));

  const jointById = new Map<string, SkeletonJoint>();
  skeleton.joints.forEach((j) => jointById.set(j.id, j));

  // Topological sort (roots first, then children)
  const depthCache = new Map<string, number>();
  const getDepth = (id: string, guard = 0): number => {
    if (depthCache.has(id)) return depthCache.get(id)!;
    if (guard > 32) return 0;
    const j = jointById.get(id);
    if (!j || !j.parentId || !jointById.has(j.parentId)) {
      depthCache.set(id, 0);
      return 0;
    }
    const d = getDepth(j.parentId, guard + 1) + 1;
    depthCache.set(id, d);
    return d;
  };

  const ordered = [...skeleton.joints].sort((a, b) => getDepth(a.id) - getDepth(b.id));

  // Precompute per-branch bone counts, sequential indices, and ONE consistent bend sign per branch
  const rootJoint = ordered[0];
  const branchBoneCounts = new Map<string, number>();
  const branchBoneIndexMap = new Map<string, number>();
  const branchTipXMap = new Map<string, number>();
  for (const j of ordered) {
    if (j.parentId && jointById.has(j.parentId)) {
      const idx = branchBoneCounts.get(j.branchId) ?? 0;
      branchBoneIndexMap.set(j.id, idx);
      branchBoneCounts.set(j.branchId, idx + 1);
    }
    branchTipXMap.set(j.branchId, j.x);
  }
  const branchSignMap = new Map<string, number>();
  for (const [bId, tipX] of branchTipXMap.entries()) {
    const refX = rootJoint ? rootJoint.x : 0.5;
    branchSignMap.set(bId, tipX < refX - 0.02 ? -1 : 1);
  }

  const resultMap = new Map<string, AnimatedJointState>();
  const results: AnimatedJointState[] = [];

  for (const j of ordered) {
    const branch = branchMap.get(j.branchId);
    const parentAnim = j.parentId ? resultMap.get(j.parentId) : undefined;
    const depth = getDepth(j.id);
    const branchLen = Math.max(1, branchBoneCounts.get(j.branchId) ?? 1);
    const branchBoneIdx = branchBoneIndexMap.get(j.id) ?? 0;
    const branchSign = branchSignMap.get(j.branchId) ?? 1;

    const localDelta =
      skeleton.enabled && branch
        ? evaluatePresetDelta(
            branch.motionPreset,
            branch.amplitude,
            branch.speed,
            branch.phase,
            depth,
            branchBoneIdx,
            branchLen,
            loopProgress,
            branchSign
          )
        : { angleDeltaRad: 0, scaleMult: 1 };

    if (!parentAnim) {
      // Anchor root gently so icon base stays planted without jittering away from attachment point
      const rootDamp =
        branch && (branch.motionPreset === 'grip' || branch.motionPreset === 'bend') ? 0.12 : 0.25;
      const state: AnimatedJointState = {
        id: j.id,
        parentId: j.parentId,
        branchId: j.branchId,
        bindX: j.x,
        bindY: j.y,
        x: j.x,
        y: j.y,
        angleDeltaRad: localDelta.angleDeltaRad * rootDamp,
        scaleMult: localDelta.scaleMult,
      };
      resultMap.set(j.id, state);
      results.push(state);
    } else {
      const accAngle = parentAnim.angleDeltaRad + localDelta.angleDeltaRad;
      // Rotate in isotropic pixel space so non-square icons NEVER shear or stretch!
      const dxPx = (j.x - parentAnim.bindX) * safeW;
      const dyPx = (j.y - parentAnim.bindY) * safeH;
      const cos = Math.cos(accAngle);
      const sin = Math.sin(accAngle);
      const rotDxPx = (dxPx * cos - dyPx * sin) * localDelta.scaleMult;
      const rotDyPx = (dxPx * sin + dyPx * cos) * localDelta.scaleMult;
      const nx = parentAnim.x + rotDxPx / safeW;
      const ny = parentAnim.y + rotDyPx / safeH;
      const state: AnimatedJointState = {
        id: j.id,
        parentId: j.parentId,
        branchId: j.branchId,
        bindX: j.x,
        bindY: j.y,
        x: nx,
        y: ny,
        angleDeltaRad: accAngle,
        scaleMult: localDelta.scaleMult,
      };
      resultMap.set(j.id, state);
      results.push(state);
    }
  }

  return results;
}

/**
 * Evaluates a single branch's pixel influence weight at normalized layer coordinate `uv` in [0..1].
 * Used both for Linear Blend Skinning and for rendering the glowing red weight mask overlay!
 */
export function evaluateBranchWeightAtUV(
  uv: Point2D,
  branch: SkeletonBranch,
  joints: SkeletonJoint[],
  layerW: number,
  layerH: number
): number {
  const minDim = Math.max(32, Math.min(layerW, layerH));
  const featherNorm = Math.max(0.015, (branch.featherPx || 8) / minDim);

  // 1. If branch has a weight polygon, use smooth feathered polygon mask
  if (branch.weightPolygon && branch.weightPolygon.length >= 3) {
    return evaluatePolygonWeight(uv, branch.weightPolygon, featherNorm);
  }

  // 2. Fallback: capsule distance to the branch's bone segments
  const byId = new Map(joints.map((j) => [j.id, j]));
  let minDist = Infinity;
  for (const j of joints) {
    if (j.branchId !== branch.id) continue;
    const parent = j.parentId ? byId.get(j.parentId) : undefined;
    if (parent) {
      const { dist } = pointToSegmentDist(uv, parent, j);
      if (dist < minDist) minDist = dist;
    } else {
      const d = Math.hypot(uv.x - j.x, uv.y - j.y);
      if (d < minDist) minDist = d;
    }
  }
  const radius = 0.16 + featherNorm;
  return 1 - smoothstep(0.04, radius, minDist);
}

/**
 * Computes deformed mesh vertices for an image layer using isotropic pixel-space 2D Skinning
 * (zero aspect-ratio shear, cohesive zero-tear bone weights, anti-pinch Laplacian relaxation)
 * and/or Hair/Fur Flow spline deformation with Static Freeze Mask!
 */
export function computeDeformedMeshGrid(params: {
  width: number;
  height: number;
  timeSec: number;
  durationSec: number;
  skeleton?: SkeletonConfig;
  hairFlow?: HairFlowConfig;
  densityOverride?: number;
}): DeformedMeshGrid {
  const { width, height, timeSec, durationSec, skeleton, hairFlow, densityOverride } = params;
  const skelActive = Boolean(skeleton?.enabled && skeleton.joints.length >= 2);
  const hairActive = Boolean(
    hairFlow?.enabled && hairFlow.paths.some((p) => p.points.length >= 2)
  );

  const cols = clamp(
    Math.round(densityOverride ?? (skelActive ? skeleton!.meshDensity || 26 : 24)),
    12,
    36
  );
  const rows = cols;
  const stride = cols + 1;
  const totalVerts = stride * (rows + 1);
  const xs = new Float32Array(totalVerts);
  const ys = new Float32Array(totalVerts);

  // Initialize bind pose vertices in layer pixel coords
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const idx = r * stride + c;
      xs[idx] = u * width;
      ys[idx] = v * height;
    }
  }

  // Pass 1: Isotropic Pixel-Space 2D Skeletal Skinning (zero aspect distortion, zero tearing!)
  if (skelActive && skeleton) {
    const animated = evaluateAnimatedJoints(skeleton, timeSec, durationSec, width, height);
    const animById = new Map(animated.map((j) => [j.id, j]));
    const branchById = new Map(skeleton.branches.map((b) => [b.id, b]));
    const anyCustomWeightEdited = skeleton.branches.some(
      (b) => b.customWeightEdited && b.weightPolygon.length >= 3
    );
    const rootCount = skeleton.joints.filter((j) => !j.parentId).length;
    const isMultiRootRig = rootCount >= 2;

    interface BoneTransformPx {
      bindA: Point2D;
      bindB: Point2D;
      animA: Point2D;
      cos: number;
      sin: number;
      scale: number;
      lenPx: number;
      branch: SkeletonBranch | undefined;
      branchId: string;
    }

    const bones: BoneTransformPx[] = [];
    let sumBoneLenPx = 0;
    for (const j of animated) {
      if (!j.parentId) continue;
      const parent = animById.get(j.parentId);
      if (!parent) continue;

      const bindAx = parent.bindX * width;
      const bindAy = parent.bindY * height;
      const bindBx = j.bindX * width;
      const bindBy = j.bindY * height;
      const bdx = bindBx - bindAx;
      const bdy = bindBy - bindAy;
      const bLen = Math.hypot(bdx, bdy);
      if (bLen < 1e-3) continue;

      const animAx = parent.x * width;
      const animAy = parent.y * height;
      const animBx = j.x * width;
      const animBy = j.y * height;
      const adx = animBx - animAx;
      const ady = animBy - animAy;
      const aLen = Math.hypot(adx, ady);

      const bindAngle = Math.atan2(bdy, bdx);
      const animAngle = Math.atan2(ady, adx);
      const dAngle = animAngle - bindAngle;
      const scale = clamp(aLen / bLen, 0.78, 1.25);

      sumBoneLenPx += bLen;
      bones.push({
        bindA: { x: bindAx, y: bindAy },
        bindB: { x: bindBx, y: bindBy },
        animA: { x: animAx, y: animAy },
        cos: Math.cos(dAngle),
        sin: Math.sin(dAngle),
        scale,
        lenPx: bLen,
        branch: branchById.get(j.branchId),
        branchId: j.branchId,
      });
    }

    if (bones.length > 0) {
      const minDim = Math.max(32, Math.min(width, height));
      const diagPx = Math.max(32, Math.hypot(width, height));
      const avgBoneLenPx = sumBoneLenPx / bones.length;
      // Generous isotropic Gaussian kernel ensures C-infinity smooth blending between adjacent bones.
      // For multi-root independent chains (e.g. left mane + right mane), use a tighter localized kernel
      // plus smooth proximity falloff so unrigged center regions (e.g. face) stay crisp and steady!
      const sigmaPx = isMultiRootRig
        ? Math.max(diagPx * 0.095, avgBoneLenPx * 0.72, 16)
        : Math.max(diagPx * 0.14, avgBoneLenPx * 0.85, 22);
      const twoSigmaSq = 2 * sigmaPx * sigmaPx;
      const invNormScale = isMultiRootRig
        ? Math.max(12, diagPx * 0.06)
        : Math.max(16, diagPx * 0.085);
      const envInnerPx = Math.max(diagPx * 0.065, avgBoneLenPx * 0.55, 14);
      const envOuterPx = Math.max(diagPx * 0.175, avgBoneLenPx * 1.35, envInnerPx + 22);

      const dispX = new Float32Array(totalVerts);
      const dispY = new Float32Array(totalVerts);

      for (let r = 0; r <= rows; r++) {
        const v = r / rows;
        const py = v * height;
        for (let c = 0; c <= cols; c++) {
          const u = c / cols;
          const px = u * width;
          const uv = { x: u, y: v };
          const ptPx = { x: px, y: py };
          const idx = r * stride + c;

          let totalW = 0;
          let sumX = 0;
          let sumY = 0;
          let maxMaskInfluence = anyCustomWeightEdited ? 0 : 1;
          let minBoneDistPx = Infinity;

          for (const bone of bones) {
            const { dist: distPx } = pointToSegmentDist(ptPx, bone.bindA, bone.bindB);
            if (distPx < minBoneDistPx) minBoneDistPx = distPx;

            const gauss = Math.exp(-(distPx * distPx) / twoSigmaSq);
            const inv = 1 / Math.pow(distPx / invNormScale + 0.68, isMultiRootRig ? 2.6 : 2.15);
            const distWeight = isMultiRootRig ? gauss * 0.82 + inv * 0.18 : gauss * 0.68 + inv * 0.32;

            let maskWeight = 1.0;
            if (bone.branch?.customWeightEdited && bone.branch.weightPolygon.length >= 3) {
              const featherNorm = Math.max(0.035, (bone.branch.featherPx || 10) / minDim);
              maskWeight = evaluatePolygonWeight(uv, bone.branch.weightPolygon, featherNorm);
            }

            if (anyCustomWeightEdited && maskWeight > maxMaskInfluence) {
              maxMaskInfluence = maskWeight;
            }

            const w = distWeight * maskWeight;
            if (w <= 1e-6) continue;

            // Rigid isotropic pixel-space transform around bone origin (ZERO aspect shearing!)
            const rx = px - bone.bindA.x;
            const ry = py - bone.bindA.y;
            const tx = bone.animA.x + (rx * bone.cos - ry * bone.sin) * bone.scale;
            const ty = bone.animA.y + (rx * bone.sin + ry * bone.cos) * bone.scale;

            sumX += tx * w;
            sumY += ty * w;
            totalW += w;
          }

          if (totalW > 1e-6) {
            const skinnedX = sumX / totalW;
            const skinnedY = sumY / totalW;
            let blend = anyCustomWeightEdited ? clamp(maxMaskInfluence, 0, 1) : 1.0;
            if (isMultiRootRig && !anyCustomWeightEdited) {
              // Smoothly isolate independent chains so unrigged center regions stay rock-steady
              blend = 1 - smoothstep(envInnerPx, envOuterPx, minBoneDistPx);
            }
            dispX[idx] = (skinnedX - px) * blend;
            dispY[idx] = (skinnedY - py) * blend;
          }
        }
      }

      // Single light Laplacian relaxation on the displacement field guarantees ZERO creases or triangle folds
      const smoothDx = new Float32Array(dispX);
      const smoothDy = new Float32Array(dispY);
      const relaxAlpha = 0.22;
      for (let r = 1; r < rows; r++) {
        for (let c = 1; c < cols; c++) {
          const idx = r * stride + c;
          const avgDx =
            (dispX[idx - 1] + dispX[idx + 1] + dispX[idx - stride] + dispX[idx + stride]) * 0.25;
          const avgDy =
            (dispY[idx - 1] + dispY[idx + 1] + dispY[idx - stride] + dispY[idx + stride]) * 0.25;
          smoothDx[idx] = dispX[idx] + (avgDx - dispX[idx]) * relaxAlpha;
          smoothDy[idx] = dispY[idx] + (avgDy - dispY[idx]) * relaxAlpha;
        }
      }

      for (let i = 0; i < totalVerts; i++) {
        xs[i] += smoothDx[i];
        ys[i] += smoothDy[i];
      }
    }
  }

  // Pass 2: Hair / Fur Flow Spline Deformation + Static Mask Pinning
  if (hairActive && hairFlow) {
    const safeDur = Math.max(0.2, durationSec);
    const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
    const minDim = Math.max(32, Math.min(width, height));
    const maskFeatherNorm = Math.max(0.015, (hairFlow.softness || 10) / minDim);
    const hasMask = hairFlow.staticMaskEnabled && hairFlow.staticMaskPoints.length >= 3;

    // Precompute cumulative arc lengths along each hair path
    const compiledPaths = hairFlow.paths
      .filter((p) => p.points.length >= 2)
      .map((path) => {
        const segLens: number[] = [];
        let totalLen = 0;
        for (let i = 0; i < path.points.length - 1; i++) {
          const d = Math.hypot(
            path.points[i + 1].x - path.points[i].x,
            path.points[i + 1].y - path.points[i].y
          );
          segLens.push(d);
          totalLen += d;
        }
        return {
          path,
          segLens,
          totalLen: Math.max(1e-4, totalLen),
          cycles: snapLoopCycles(path.speed),
        };
      });

    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const uv = { x: u, y: v };
        const idx = r * stride + c;

        // Static freeze mask locks selected region (e.g., wolf face/armor) to zero deformation
        let mobility = 1.0;
        if (hasMask) {
          const maskWeight = evaluatePolygonWeight(uv, hairFlow.staticMaskPoints, maskFeatherNorm);
          mobility = 1 - maskWeight;
          if (mobility <= 0.002) continue;
        }

        let offsetPxX = 0;
        let offsetPxY = 0;

        for (const cp of compiledPaths) {
          const pts = cp.path.points;
          let bestDist = Infinity;
          let bestS = 0;
          let bestTx = 1;
          let bestTy = 0;
          let accumLen = 0;

          for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i];
            const b = pts[i + 1];
            const segLen = cp.segLens[i];
            const hit = pointToSegmentDist(uv, a, b);
            if (hit.dist < bestDist) {
              bestDist = hit.dist;
              bestS = (accumLen + hit.t * segLen) / cp.totalLen;
              if (segLen > 1e-5) {
                bestTx = (b.x - a.x) / segLen;
                bestTy = (b.y - a.y) / segLen;
              }
            }
            accumLen += segLen;
          }

          const radius = clamp(cp.path.radius || 0.24, 0.05, 0.8);
          if (bestDist >= radius) continue;

          // Smooth radial attenuation + root pinned at s=0, tip free at s=1
          const radialWeight = 1 - smoothstep(0, radius, bestDist);
          const rootEnv = Math.pow(clamp(bestS, 0, 1), 1.3);
          const wavelength = Math.max(0.18, cp.path.wavelength || 0.8);
          const phase =
            (bestS / wavelength) * Math.PI * 2 - loopProgress * Math.PI * 2 * cp.cycles;
          const wave = Math.sin(phase);
          const flutter = 0.22 * Math.sin(phase * 2 + 0.9);
          const disp = (wave + flutter) * (cp.path.amplitude || 8) * radialWeight * rootEnv * mobility;

          // Normal perpendicular to hair strand + slight tangent ripple
          const nx = -bestTy;
          const ny = bestTx;
          offsetPxX += nx * disp + bestTx * disp * 0.24;
          offsetPxY += ny * disp + bestTy * disp * 0.24;
        }

        xs[idx] += offsetPxX;
        ys[idx] += offsetPxY;
      }
    }
  }

  return { cols, rows, xs, ys };
}

/**
 * Draws a single textured triangle onto Canvas2D using an exact affine transform,
 * with tiny outward bleed (0.45px) from triangle centroid to eliminate subpixel seams cleanly.
 */
function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  u2: number,
  v2: number
) {
  const denom = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
  if (Math.abs(denom) < 1e-6) return;

  const a = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) / denom;
  const b = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) / denom;
  const c = ((u1 - u0) * (x2 - x0) - (u2 - u0) * (x1 - x0)) / denom;
  const d = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / denom;
  const e = x0 - a * u0 - c * v0;
  const f = y0 - b * u0 - d * v0;

  // Micro-expand clip triangle (0.08px) only used as fallback if offscreen ImageData is unavailable
  const cx = (x0 + x1 + x2) / 3;
  const cy = (y0 + y1 + y2) / 3;
  const bleed = 0.08;
  const expand = (px: number, py: number): [number, number] => {
    const dx = px - cx;
    const dy = py - cy;
    const len = Math.hypot(dx, dy) || 1;
    return [px + (dx / len) * bleed, py + (dy / len) * bleed];
  };
  const [ex0, ey0] = expand(x0, y0);
  const [ex1, ey1] = expand(x1, y1);
  const [ex2, ey2] = expand(x2, y2);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ex0, ey0);
  ctx.lineTo(ex1, ey1);
  ctx.lineTo(ex2, ey2);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

interface MeshRasterSource {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

const meshImgSrcCache = new WeakMap<HTMLImageElement, MeshRasterSource>();
let meshSrcCanvas: HTMLCanvasElement | null = null;
let meshSrcCtx: CanvasRenderingContext2D | null = null;
let meshOutCanvas: HTMLCanvasElement | null = null;
let meshOutCtx: CanvasRenderingContext2D | null = null;
let meshOutImageData: ImageData | null = null;

function readMeshSourcePixels(img: HTMLImageElement | HTMLCanvasElement): MeshRasterSource | null {
  if (typeof document === 'undefined') return null;
  try {
    const isHtmlImg = typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement;
    if (isHtmlImg) {
      const cached = meshImgSrcCache.get(img);
      if (cached) return cached;
    }

    const rawW = isHtmlImg ? img.naturalWidth || img.width : img.width;
    const rawH = isHtmlImg ? img.naturalHeight || img.height : img.height;
    if (rawW <= 0 || rawH <= 0) return null;

    const maxSrc = 768;
    const sc = Math.min(1, maxSrc / Math.max(rawW, rawH));
    const w = Math.max(2, Math.round(rawW * sc));
    const h = Math.max(2, Math.round(rawH * sc));

    if (!isHtmlImg) {
      const directCtx = (img as HTMLCanvasElement).getContext('2d', { willReadFrequently: true });
      if (directCtx && sc === 1) {
        return { w, h, data: directCtx.getImageData(0, 0, w, h).data };
      }
    }

    if (!meshSrcCanvas) meshSrcCanvas = document.createElement('canvas');
    if (meshSrcCanvas.width !== w || meshSrcCanvas.height !== h) {
      meshSrcCanvas.width = w;
      meshSrcCanvas.height = h;
      meshSrcCtx = null;
    }
    if (!meshSrcCtx) {
      meshSrcCtx = meshSrcCanvas.getContext('2d', { willReadFrequently: true });
      if (!meshSrcCtx) return null;
    }
    meshSrcCtx.clearRect(0, 0, w, h);
    meshSrcCtx.drawImage(img, 0, 0, w, h);
    const data = new Uint8ClampedArray(meshSrcCtx.getImageData(0, 0, w, h).data);
    const entry: MeshRasterSource = { w, h, data };
    if (isHtmlImg) {
      meshImgSrcCache.set(img, entry);
    }
    return entry;
  } catch {
    return null;
  }
}

/**
 * Exact Top-Left Fill-Rule triangle rasterizer with smooth bilinear sampling.
 * Every pixel inside the deformed mesh is written EXACTLY ONCE — zero overlapping seams,
 * zero diagonal/square grid artifacts, and zero subpixel cracks even on glowing transparent FX!
 */
function rasterizeSeamlessTriangle(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dst: Uint8ClampedArray,
  dstW: number,
  dstH: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  au: number,
  av: number,
  bu: number,
  bv: number,
  cu: number,
  cv: number
) {
  let area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 1e-5) return;
  if (area < 0) {
    // Flip winding to positive signed area in Y-down screen space
    let t = bx; bx = cx; cx = t;
    t = by; by = cy; cy = t;
    t = bu; bu = cu; cu = t;
    t = bv; bv = cv; cv = t;
    area = -area;
  }

  const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
  const maxX = Math.min(dstW - 1, Math.ceil(Math.max(ax, bx, cx)));
  const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
  const maxY = Math.min(dstH - 1, Math.ceil(Math.max(ay, by, cy)));
  if (minX > maxX || minY > maxY) return;

  const isTopLeft = (dx: number, dy: number) => (dy === 0 && dx > 0) || dy < 0;
  const bias0 = isTopLeft(cx - bx, cy - by) ? 0 : -1e-5; // edge B->C (for w0 / A)
  const bias1 = isTopLeft(ax - cx, ay - cy) ? 0 : -1e-5; // edge C->A (for w1 / B)
  const bias2 = isTopLeft(bx - ax, by - ay) ? 0 : -1e-5; // edge A->B (for w2 / C)

  const invArea = 1 / area;
  const d0x = -(cy - by);
  const d1x = -(ay - cy);
  const d2x = -(by - ay);

  const maxU = srcW - 1.0001;
  const maxV = srcH - 1.0001;

  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5;
    const px0 = minX + 0.5;
    let e0 = (cx - bx) * (py - by) - (cy - by) * (px0 - bx);
    let e1 = (ax - cx) * (py - cy) - (ay - cy) * (px0 - cx);
    let e2 = (bx - ax) * (py - ay) - (by - ay) * (px0 - ax);
    const rowOff = y * dstW * 4;

    for (let x = minX; x <= maxX; x++) {
      if (e0 + bias0 >= 0 && e1 + bias1 >= 0 && e2 + bias2 >= 0) {
        const w0 = e0 * invArea;
        const w1 = e1 * invArea;
        const w2 = 1 - w0 - w1;
        const su = w0 * au + w1 * bu + w2 * cu;
        const sv = w0 * av + w1 * bv + w2 * cv;

        const uClamped = su < 0 ? 0 : su > maxU ? maxU : su;
        const vClamped = sv < 0 ? 0 : sv > maxV ? maxV : sv;
        const ix0 = Math.floor(uClamped);
        const iy0 = Math.floor(vClamped);
        const ix1 = ix0 + 1 < srcW ? ix0 + 1 : ix0;
        const iy1 = iy0 + 1 < srcH ? iy0 + 1 : iy0;
        const fx = uClamped - ix0;
        const fy = vClamped - iy0;

        const i00 = (iy0 * srcW + ix0) * 4;
        const i10 = (iy0 * srcW + ix1) * 4;
        const i01 = (iy1 * srcW + ix0) * 4;
        const i11 = (iy1 * srcW + ix1) * 4;

        const k00 = (1 - fx) * (1 - fy);
        const k10 = fx * (1 - fy);
        const k01 = (1 - fx) * fy;
        const k11 = fx * fy;

        const a00 = src[i00 + 3] * k00;
        const a10 = src[i10 + 3] * k10;
        const a01 = src[i01 + 3] * k01;
        const a11 = src[i11 + 3] * k11;
        const a = a00 + a10 + a01 + a11;
        if (a > 0.5) {
          const invA = 1 / a;
          const out = rowOff + x * 4;
          dst[out] = (src[i00] * a00 + src[i10] * a10 + src[i01] * a01 + src[i11] * a11) * invA;
          dst[out + 1] =
            (src[i00 + 1] * a00 + src[i10 + 1] * a10 + src[i01 + 1] * a01 + src[i11 + 1] * a11) * invA;
          dst[out + 2] =
            (src[i00 + 2] * a00 + src[i10 + 2] * a10 + src[i01 + 2] * a01 + src[i11 + 2] * a11) * invA;
          dst[out + 3] = a;
        }
      }
      e0 += d0x;
      e1 += d1x;
      e2 += d2x;
    }
  }
}

function resolveEffectivePinEdge(disp: DisplacementConfig): DisplacementPinEdge {
  if (disp.pinEdge) return disp.pinEdge;
  switch (disp.waveType) {
    case 'flag':
    case 'flag_flutter':
    case 'breeze':
    case 'wind_gust':
    case 'silk':
      return 'left';
    case 'banner':
      return 'top';
    default:
      return 'none';
  }
}

function evalPinWeight(nx: number, ny: number, pinEdge: DisplacementPinEdge): number {
  switch (pinEdge) {
    case 'left':
      return Math.pow(clamp(nx, 0, 1), 0.78);
    case 'right':
      return Math.pow(clamp(1 - nx, 0, 1), 0.78);
    case 'top':
      return Math.pow(clamp(ny, 0, 1), 0.78);
    case 'bottom':
      return Math.pow(clamp(1 - ny, 0, 1), 0.78);
    default:
      return 1;
  }
}

/**
 * Applies silky-smooth, 100% seamlessly loopable physical 2D wave & cloth/flag deformation
 * directly onto a vertex mesh grid (ZERO horizontal slices, ZERO seams, ZERO black squares).
 */
export function applyWaveDisplacementToGrid(
  grid: DeformedMeshGrid,
  width: number,
  height: number,
  disp: DisplacementConfig,
  timeSec: number,
  durationSec: number
): void {
  const amp = disp.amplitude;
  if (!disp.enabled || disp.mode === 'hair' || amp <= 0.1) return;

  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const tau = Math.PI * 2;
  const speed = Math.max(0.2, disp.speed);
  const baseCycles = Math.max(1, Math.round(safeDur * speed * 0.75));
  const phase = loopProgress * tau * baseCycles + ((disp.phaseOffset ?? 0) * Math.PI) / 180;
  const freq = Math.max(0.6, disp.frequency * 0.34);
  const pinEdge = resolveEffectivePinEdge(disp);
  const dirRad = ((disp.direction ?? 0) * Math.PI) / 180;
  const dirCos = Math.cos(dirRad);
  const dirSin = Math.sin(dirRad);

  const { cols, rows, xs, ys } = grid;
  const stride = cols + 1;

  for (let r = 0; r <= rows; r++) {
    const ny = r / rows;
    for (let c = 0; c <= cols; c++) {
      const nx = c / cols;
      const idx = r * stride + c;
      const pin = evalPinWeight(nx, ny, pinEdge);
      if (pin <= 0.001) continue;

      let dx = 0;
      let dy = 0;

      // Directional coordinate for arbitrary wind/wave angle
      const uRot = (nx - 0.5) * dirCos + (ny - 0.5) * dirSin;
      const vRot = -(nx - 0.5) * dirSin + (ny - 0.5) * dirCos;

      switch (disp.waveType) {
        case 'flag': {
          const along = pinEdge === 'top' || pinEdge === 'bottom' ? ny : pinEdge === 'right' ? 1 - nx : nx;
          const across = pinEdge === 'top' || pinEdge === 'bottom' ? nx : ny;
          const p1 = along * tau * freq - phase;
          const p2 = along * tau * (freq * 1.95) - phase * 2 + across * 1.1;
          const mainWave = Math.sin(p1) + 0.24 * Math.sin(p2);
          const foreshorten = -(1 - Math.cos(p1)) * amp * 0.14 * pin;
          if (pinEdge === 'top' || pinEdge === 'bottom') {
            dx = mainWave * amp * pin;
            dy = (pinEdge === 'bottom' ? -1 : 1) * foreshorten;
          } else {
            dy = mainWave * amp * pin;
            dx = (pinEdge === 'right' ? -1 : 1) * foreshorten;
          }
          break;
        }
        case 'flag_flutter': {
          const along = pinEdge === 'top' || pinEdge === 'bottom' ? ny : pinEdge === 'right' ? 1 - nx : nx;
          const across = pinEdge === 'top' || pinEdge === 'bottom' ? nx : ny;
          const p1 = along * tau * (freq * 1.25) - phase;
          const p2 = along * tau * (freq * 2.4) - phase * 2 + across * 2.1;
          const p3 = along * tau * (freq * 3.6) - phase * 3 - across * 1.5;
          const flutter = Math.sin(p1) * 0.72 + Math.sin(p2) * 0.34 + Math.sin(p3) * 0.14;
          const snap = Math.cos(p1 * 1.5 - phase) * amp * 0.16 * pin * along;
          if (pinEdge === 'top' || pinEdge === 'bottom') {
            dx = flutter * amp * 1.05 * pin;
            dy = snap * (pinEdge === 'bottom' ? -1 : 1);
          } else {
            dy = flutter * amp * 1.05 * pin;
            dx = snap * (pinEdge === 'right' ? -1 : 1);
          }
          break;
        }
        case 'breeze': {
          const along = pinEdge === 'top' || pinEdge === 'bottom' ? ny : pinEdge === 'right' ? 1 - nx : nx;
          const across = pinEdge === 'top' || pinEdge === 'bottom' ? nx : ny;
          const p = along * tau * Math.max(0.55, freq * 0.65) - phase;
          const sway = Math.sin(p) * 0.85 + Math.sin(p * 0.5 + across * 1.6) * 0.25;
          const breathe = Math.cos(p) * amp * 0.08 * pin;
          if (pinEdge === 'top' || pinEdge === 'bottom') {
            dx = sway * amp * 0.82 * pin;
            dy = breathe * (pinEdge === 'bottom' ? -1 : 1);
          } else {
            dy = sway * amp * 0.82 * pin;
            dx = breathe * (pinEdge === 'right' ? -1 : 1);
          }
          break;
        }
        case 'banner': {
          const along = pinEdge === 'right' || pinEdge === 'left' ? (pinEdge === 'right' ? 1 - nx : nx) : pinEdge === 'bottom' ? 1 - ny : ny;
          const across = pinEdge === 'right' || pinEdge === 'left' ? ny : nx;
          const p1 = along * tau * (freq * 0.9) - phase;
          const fold = Math.sin(p1) * 0.78 + Math.sin(p1 * 1.7 + across * 2.2 - phase) * 0.22;
          const lift = -Math.abs(Math.sin(p1 * 0.5)) * amp * 0.14 * pin;
          if (pinEdge === 'left' || pinEdge === 'right') {
            dy = fold * amp * pin;
            dx = lift * (pinEdge === 'right' ? -1 : 1);
          } else {
            dx = fold * amp * pin;
            dy = lift * (pinEdge === 'bottom' ? -1 : 1);
          }
          break;
        }
        case 'wind_gust': {
          const along = pinEdge === 'top' || pinEdge === 'bottom' ? ny : pinEdge === 'right' ? 1 - nx : nx;
          const across = pinEdge === 'top' || pinEdge === 'bottom' ? nx : ny;
          // Seamless pulsing wind gust envelope (0.45 .. 1.35)
          const gust = 0.78 + 0.52 * Math.sin(loopProgress * tau - 0.6);
          const p1 = along * tau * (freq * 1.35) - phase;
          const p2 = along * tau * (freq * 2.7) - phase * 2 + across * 1.8;
          const whip = (Math.sin(p1) + 0.36 * Math.sin(p2)) * gust;
          const stretch = Math.sin(p1 - 0.5) * amp * 0.2 * pin * gust;
          if (pinEdge === 'top' || pinEdge === 'bottom') {
            dx = whip * amp * pin;
            dy = stretch * (pinEdge === 'bottom' ? -1 : 1);
          } else {
            dy = whip * amp * pin;
            dx = stretch * (pinEdge === 'right' ? -1 : 1);
          }
          break;
        }
        case 'silk': {
          const along = pinEdge === 'top' || pinEdge === 'bottom' ? ny : pinEdge === 'right' ? 1 - nx : nx;
          const across = pinEdge === 'top' || pinEdge === 'bottom' ? nx : ny;
          const sWave = Math.sin(along * tau * Math.max(0.7, freq * 0.8) - phase + across * 1.25);
          const sCross = Math.cos(along * tau * Math.max(0.7, freq * 0.8) - phase + across * 0.8) * 0.32;
          if (pinEdge === 'top' || pinEdge === 'bottom') {
            dx = sWave * amp * pin;
            dy = sCross * amp * pin * 0.65;
          } else {
            dy = sWave * amp * pin;
            dx = sCross * amp * pin * 0.65;
          }
          break;
        }
        case 'energy': {
          const w1 = Math.sin(uRot * tau * (freq * 1.6) - phase);
          const w2 = Math.cos(vRot * tau * (freq * 1.8) + phase * 2);
          const w3 = Math.sin((uRot + vRot) * tau * (freq * 2.4) - phase);
          dx = (w2 * 0.55 + w3 * 0.35) * amp * 0.8 * pin;
          dy = (w1 * 0.55 - w3 * 0.35) * amp * 0.8 * pin;
          break;
        }
        case 'heat': {
          // Rising shimmering thermal air wave (smooth zero-tearing 2D mesh!)
          const riseBase = pinEdge === 'none' ? smoothstep(0.0, 0.2, 1 - ny) : pin;
          const h1 = Math.sin(ny * tau * (freq * 1.4) + phase);
          const h2 = Math.sin(nx * tau * (freq * 1.1) - phase + ny * 3.1);
          const h3 = Math.cos(ny * tau * (freq * 2.3) + phase * 2 + nx * 2.4);
          dx = (h1 * 0.62 + h2 * 0.28 + h3 * 0.16) * amp * 0.78 * riseBase;
          dy = (h2 * 0.24 - Math.abs(h3) * 0.16) * amp * 0.65 * riseBase;
          break;
        }
        case 'ripple':
        default: {
          // Smooth liquid water ripple with subtle directional travel
          const rDist = Math.hypot(nx - 0.5, ny - 0.5);
          const radial = Math.sin(rDist * tau * (freq * 1.15) - phase);
          const dirWave = Math.sin(uRot * tau * freq - phase);
          const combined = radial * 0.55 + dirWave * 0.45;
          const len = Math.max(0.001, rDist);
          const rx = (nx - 0.5) / len;
          const ry = (ny - 0.5) / len;
          dx = (rx * radial * 0.42 + -dirSin * dirWave * 0.52) * amp * 0.85 * pin;
          dy = (ry * radial * 0.42 + dirCos * dirWave * 0.52 + combined * 0.12) * amp * 0.85 * pin;
          break;
        }
      }

      // Clamp maximum displacement safely relative to layer size so triangles never fold/invert
      const maxD = Math.min(width, height) * 0.42 + 24;
      xs[idx] += clamp(dx, -maxD, maxD);
      ys[idx] += clamp(dy, -maxD, maxD);
    }
  }
}

/**
 * Generates a high-resolution, seamless 2D wave/flag deformed mesh grid for any image layer.
 */
export function computeWaveDeformedMeshGrid(params: {
  width: number;
  height: number;
  displacement: DisplacementConfig;
  timeSec: number;
  durationSec: number;
  cols?: number;
  rows?: number;
}): DeformedMeshGrid {
  const { width, height, displacement, timeSec, durationSec } = params;
  const cols = params.cols ?? 22;
  const rows = params.rows ?? 18;
  const count = (cols + 1) * (rows + 1);
  const xs = new Float32Array(count);
  const ys = new Float32Array(count);

  const stride = cols + 1;
  for (let r = 0; r <= rows; r++) {
    const py = (r / rows) * height;
    for (let c = 0; c <= cols; c++) {
      const px = (c / cols) * width;
      const idx = r * stride + c;
      xs[idx] = px;
      ys[idx] = py;
    }
  }

  const grid: DeformedMeshGrid = { cols, rows, xs, ys };
  applyWaveDisplacementToGrid(grid, width, height, displacement, timeSec, durationSec);
  return grid;
}

/**
 * Renders an image or offscreen effect canvas (such as alpha-clipped Sweep Light)
 * warped through the exact same deformed 2D mesh grid.
 */
export function drawDeformedImageMesh(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  grid: DeformedMeshGrid
) {
  const srcW =
    typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement
      ? img.naturalWidth || img.width
      : img.width;
  const srcH =
    typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement
      ? img.naturalHeight || img.height
      : img.height;
  if (srcW <= 0 || srcH <= 0) return;

  const prevSmooth = ctx.imageSmoothingEnabled;
  const prevQuality = ctx.imageSmoothingQuality;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const { cols, rows, xs, ys } = grid;
  const stride = cols + 1;

  // Primary path: exact single-write Top-Left Fill-Rule software bilinear rasterizer
  // (100% eliminates square/diamond grid lines on glowing & semi-transparent VFX!)
  const srcPixels = readMeshSourcePixels(img);
  if (srcPixels) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < xs.length; i++) {
      if (xs[i] < minX) minX = xs[i];
      if (xs[i] > maxX) maxX = xs[i];
      if (ys[i] < minY) minY = ys[i];
      if (ys[i] > maxY) maxY = ys[i];
    }
    const pad = 2;
    const boxX = Math.floor(minX) - pad;
    const boxY = Math.floor(minY) - pad;
    const boxW = Math.max(4, Math.ceil(maxX) + pad - boxX);
    const boxH = Math.max(4, Math.ceil(maxY) + pad - boxY);
    const maxOutDim = 768;
    const outScale = Math.min(1, maxOutDim / Math.max(boxW, boxH));
    const dstW = Math.max(4, Math.round(boxW * outScale));
    const dstH = Math.max(4, Math.round(boxH * outScale));

    if (!meshOutCanvas) meshOutCanvas = document.createElement('canvas');
    if (meshOutCanvas.width !== dstW || meshOutCanvas.height !== dstH) {
      meshOutCanvas.width = dstW;
      meshOutCanvas.height = dstH;
      meshOutCtx = null;
      meshOutImageData = null;
    }
    if (!meshOutCtx) {
      meshOutCtx = meshOutCanvas.getContext('2d');
    }
    if (meshOutCtx) {
      if (!meshOutImageData || meshOutImageData.width !== dstW || meshOutImageData.height !== dstH) {
        meshOutImageData = meshOutCtx.createImageData(dstW, dstH);
      }
      const dst = meshOutImageData.data;
      dst.fill(0);

      const sW = srcPixels.w;
      const sH = srcPixels.h;
      const sData = srcPixels.data;
      for (let r = 0; r < rows; r++) {
        const v0 = (r / rows) * (sH - 1);
        const v1 = ((r + 1) / rows) * (sH - 1);
        for (let c = 0; c < cols; c++) {
          const u0 = (c / cols) * (sW - 1);
          const u1 = ((c + 1) / cols) * (sW - 1);
          const i00 = r * stride + c;
          const i10 = i00 + 1;
          const i01 = i00 + stride;
          const i11 = i01 + 1;

          const x00 = (xs[i00] - boxX) * outScale;
          const y00 = (ys[i00] - boxY) * outScale;
          const x10 = (xs[i10] - boxX) * outScale;
          const y10 = (ys[i10] - boxY) * outScale;
          const x01 = (xs[i01] - boxX) * outScale;
          const y01 = (ys[i01] - boxY) * outScale;
          const x11 = (xs[i11] - boxX) * outScale;
          const y11 = (ys[i11] - boxY) * outScale;

          rasterizeSeamlessTriangle(sData, sW, sH, dst, dstW, dstH, x00, y00, x10, y10, x11, y11, u0, v0, u1, v0, u1, v1);
          rasterizeSeamlessTriangle(sData, sW, sH, dst, dstW, dstH, x00, y00, x11, y11, x01, y01, u0, v0, u1, v1, u0, v1);
        }
      }

      meshOutCtx.putImageData(meshOutImageData, 0, 0);
      ctx.drawImage(meshOutCanvas, 0, 0, dstW, dstH, boxX, boxY, boxW, boxH);
      ctx.imageSmoothingEnabled = prevSmooth;
      ctx.imageSmoothingQuality = prevQuality;
      return;
    }
  }

  for (let r = 0; r < rows; r++) {
    const v0 = (r / rows) * srcH;
    const v1 = ((r + 1) / rows) * srcH;
    for (let c = 0; c < cols; c++) {
      const u0 = (c / cols) * srcW;
      const u1 = ((c + 1) / cols) * srcW;

      const i00 = r * stride + c;
      const i10 = i00 + 1;
      const i01 = i00 + stride;
      const i11 = i01 + 1;

      drawTexturedTriangle(
        ctx,
        img,
        xs[i00],
        ys[i00],
        xs[i10],
        ys[i10],
        xs[i11],
        ys[i11],
        u0,
        v0,
        u1,
        v0,
        u1,
        v1
      );
      drawTexturedTriangle(
        ctx,
        img,
        xs[i00],
        ys[i00],
        xs[i11],
        ys[i11],
        xs[i01],
        ys[i01],
        u0,
        v0,
        u1,
        v1,
        u0,
        v1
      );
    }
  }

  ctx.imageSmoothingEnabled = prevSmooth;
  ctx.imageSmoothingQuality = prevQuality;
}

let weightScratchCanvas: HTMLCanvasElement | null = null;

/**
 * Renders the translucent glowing RED weight range overlay clipped strictly to the layer's opaque artwork pixels
 * (exact match to Figma SVGA Editor skeleton weight visualization!).
 */
export function drawSkeletonWeightOverlay(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  skeleton: SkeletonConfig
) {
  const branch =
    skeleton.branches.find((b) => b.id === skeleton.activeBranchId) ?? skeleton.branches[0];
  if (!branch) return;

  const w = Math.max(16, Math.min(256, Math.round(width)));
  const h = Math.max(16, Math.min(256, Math.round(height)));
  if (!weightScratchCanvas) weightScratchCanvas = document.createElement('canvas');
  if (weightScratchCanvas.width !== w || weightScratchCanvas.height !== h) {
    weightScratchCanvas.width = w;
    weightScratchCanvas.height = h;
  }
  const sctx = weightScratchCanvas.getContext('2d')!;
  sctx.clearRect(0, 0, w, h);

  // Paint red weight field at crisp preview resolution (step=2 for speed)
  const imgData = sctx.createImageData(w, h);
  const data = imgData.data;
  const step = 2;
  for (let py = 0; py < h; py += step) {
    const v = (py + 0.5) / h;
    for (let px = 0; px < w; px += step) {
      const u = (px + 0.5) / w;
      const wt = evaluateBranchWeightAtUV({ x: u, y: v }, branch, skeleton.joints, width, height);
      if (wt <= 0.02) continue;
      const alpha = Math.round(clamp(wt * 165, 0, 175));
      for (let dy = 0; dy < step && py + dy < h; dy++) {
        for (let dx = 0; dx < step && px + dx < w; dx++) {
          const off = ((py + dy) * w + (px + dx)) * 4;
          data[off] = 255;
          data[off + 1] = 34;
          data[off + 2] = 68;
          data[off + 3] = alpha;
        }
      }
    }
  }
  sctx.putImageData(imgData, 0, 0);

  // Mask strictly to artwork alpha so transparent background stays completely clean!
  sctx.globalCompositeOperation = 'destination-in';
  sctx.drawImage(img, 0, 0, w, h);
  sctx.globalCompositeOperation = 'source-over';

  ctx.save();
  ctx.drawImage(weightScratchCanvas, 0, 0, width, height);
  ctx.restore();
}

/**
 * Generates jagged midpoint-displacement polyline points between start & end.
 */
function buildLightningBoltPolyline(
  start: Point2D,
  end: Point2D,
  jaggedness: number,
  rng: () => number,
  generations = 4
): Point2D[] {
  let pts: Point2D[] = [start, end];
  let disp = jaggedness;
  for (let g = 0; g < generations; g++) {
    const next: Point2D[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const offset = (rng() - 0.5) * 2 * disp;
      next.push({ x: mx + nx * offset, y: my + ny * offset });
      next.push(b);
    }
    pts = next;
    disp *= 0.52;
  }
  return pts;
}

/**
 * Renders procedural multi-branch animated point-to-point electric lightning channels
 * with seamless looping periodicity.
 */
export function drawLightningChannels(
  ctx: CanvasRenderingContext2D,
  config: LightningConfig,
  timeSec: number,
  durationSec: number,
  layerOpacity: number
) {
  if (!config.channels || config.channels.length === 0) return;
  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let idx = 0; idx < config.channels.length; idx++) {
    const ch: LightningChannel = config.channels[idx];
    const dist = Math.hypot(ch.end.x - ch.start.x, ch.end.y - ch.start.y);
    if (dist < 4) continue;

    // Quantize lightning strikes to integer steps per loop so t=0 === t=durationSec!
    const stepsPerLoop = Math.max(6, Math.round(safeDur * 10 * Math.max(0.4, ch.speed)));
    const stepIdx = Math.floor(loopProgress * stepsPerLoop) % stepsPerLoop;
    const rng = mulberry32((ch.seed || 7331) + idx * 997 + stepIdx * 131);

    const flickerAmt = clamp(ch.flicker / 100, 0, 1);
    const flickerFactor = 1 - flickerAmt * 0.55 * rng();
    const alpha = clamp((ch.opacity / 100) * layerOpacity * flickerFactor, 0, 1);
    if (alpha <= 0.02) continue;

    const mainBolt = buildLightningBoltPolyline(ch.start, ch.end, ch.jaggedness, rng, 4);

    // Optional forked sub-branches
    const branches: Point2D[][] = [];
    if (ch.branchEnabled && ch.branchDensity > 0) {
      const branchCount = Math.max(1, Math.round((ch.branchDensity / 100) * 5));
      for (let b = 0; b < branchCount; b++) {
        const pickIdx = Math.max(
          2,
          Math.min(mainBolt.length - 3, Math.floor(rng() * (mainBolt.length - 4)) + 2)
        );
        const origin = mainBolt[pickIdx];
        const baseAngle = Math.atan2(ch.end.y - ch.start.y, ch.end.x - ch.start.x);
        const forkAngle = baseAngle + (rng() > 0.5 ? 1 : -1) * (0.35 + rng() * 0.65);
        const forkLen = dist * (0.16 + rng() * 0.24);
        const forkEnd = {
          x: origin.x + Math.cos(forkAngle) * forkLen,
          y: origin.y + Math.sin(forkAngle) * forkLen,
        };
        branches.push(buildLightningBoltPolyline(origin, forkEnd, ch.jaggedness * 0.55, rng, 3));
      }
    }

    const strokePolyline = (pts: Point2D[]) => {
      if (pts.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
    };

    const w = Math.max(1, ch.width);

    // 1. Wide outer electric bloom
    ctx.strokeStyle = ch.glowColor || ch.color;
    ctx.globalAlpha = alpha * 0.28;
    ctx.lineWidth = w * 4.8;
    strokePolyline(mainBolt);
    ctx.lineWidth = w * 2.8;
    for (const br of branches) strokePolyline(br);

    // 2. Intense neon mid-halo
    ctx.strokeStyle = ch.color;
    ctx.globalAlpha = alpha * 0.72;
    ctx.lineWidth = w * 2.1;
    strokePolyline(mainBolt);
    ctx.lineWidth = w * 1.25;
    for (const br of branches) strokePolyline(br);

    // 3. White-hot plasma core
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = alpha * 0.96;
    ctx.lineWidth = Math.max(0.9, w * 0.72);
    strokePolyline(mainBolt);
    ctx.lineWidth = Math.max(0.6, w * 0.42);
    for (const br of branches) strokePolyline(br);

    // 4. Endpoint plasma sparks
    for (const ep of [ch.start, ch.end]) {
      const r = w * 3.2;
      const g = ctx.createRadialGradient(ep.x, ep.y, 0, ep.x, ep.y, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.4, ch.color);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = alpha * 0.75;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
