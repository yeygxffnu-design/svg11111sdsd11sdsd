export const MAX_EDGE_FEATHER_MARGIN_PCT = 100;

export function clampEdgeFeatherMargin(val: number): number {
  return Math.max(
    0,
    Math.min(MAX_EDGE_FEATHER_MARGIN_PCT, Number.isFinite(val) ? Math.round(val) : 0)
  );
}

export type EdgeFeatherStyle =
  | 'smooth'
  | 'fog'
  | 'smoke'
  | 'mist'
  | 'wave'
  | 'vignette'
  | 'frost'
  | 'dissolve'
  | 'clouds'
  | 'aurora'
  | 'brush'
  | 'torn'
  | 'bokeh'
  | 'radial'
  | 'diamond'
  | 'shatter'
  | 'arch'
  | 'heart'
  | 'star'
  | 'hexagon'
  | 'ripples'
  | 'petals'
  | 'silk_curtain'
  | 'diagonal_slash';

export type EdgeFeatherStyleCategory = 'fog' | 'frame' | 'artistic';

export function isApertureFeatherStyle(style?: EdgeFeatherStyle): boolean {
  return (
    style === 'vignette' ||
    style === 'radial' ||
    style === 'diamond' ||
    style === 'arch' ||
    style === 'heart' ||
    style === 'star' ||
    style === 'hexagon'
  );
}

export type EdgeFeatherFadeCurve = 'smooth' | 'soft' | 'deep';

export interface EdgeFeatherStylePreset {
  id: EdgeFeatherStyle;
  category: EdgeFeatherStyleCategory;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  defaultScale: number;
  defaultStrength: number;
  defaultSoftness: number;
  defaultCurve: EdgeFeatherFadeCurve;
}

export const EDGE_FEATHER_STYLE_PRESETS: EdgeFeatherStylePreset[] = [
  {
    id: 'smooth',
    category: 'fog',
    nameAr: 'ناعم كلاسيكي',
    nameEn: 'Smooth',
    descAr: 'تدرج مستقيم ناعم',
    descEn: 'Clean linear fade',
    defaultScale: 48,
    defaultStrength: 0,
    defaultSoftness: 55,
    defaultCurve: 'smooth',
  },
  {
    id: 'fog',
    category: 'fog',
    nameAr: 'ضباب سحابي',
    nameEn: 'Cloud Fog',
    descAr: 'ضباب ناعم مثل السحب',
    descEn: 'Soft billowing clouds',
    defaultScale: 46,
    defaultStrength: 78,
    defaultSoftness: 68,
    defaultCurve: 'smooth',
  },
  {
    id: 'smoke',
    category: 'fog',
    nameAr: 'دخان متموج',
    nameEn: 'Curly Smoke',
    descAr: 'تموجات دخانية ملتفة',
    descEn: 'Swirling smoke wisps',
    defaultScale: 52,
    defaultStrength: 86,
    defaultSoftness: 58,
    defaultCurve: 'deep',
  },
  {
    id: 'mist',
    category: 'fog',
    nameAr: 'رذاذ خفيف',
    nameEn: 'Soft Mist',
    descAr: 'ضباب أفقي متدفق',
    descEn: 'Wide airy haze',
    defaultScale: 62,
    defaultStrength: 68,
    defaultSoftness: 84,
    defaultCurve: 'soft',
  },
  {
    id: 'wave',
    category: 'artistic',
    nameAr: 'موجات حريرية',
    nameEn: 'Silk Wave',
    descAr: 'حافة مموجة انسيابية',
    descEn: 'Flowing wave edge',
    defaultScale: 50,
    defaultStrength: 74,
    defaultSoftness: 48,
    defaultCurve: 'smooth',
  },
  {
    id: 'vignette',
    category: 'frame',
    nameAr: 'هالة سينمائية',
    nameEn: 'Cinema Halo',
    descAr: 'تدرج بيضاوي فخم',
    descEn: 'Soft rounded vignette',
    defaultScale: 45,
    defaultStrength: 50,
    defaultSoftness: 75,
    defaultCurve: 'smooth',
  },
  {
    id: 'frost',
    category: 'fog',
    nameAr: 'صقيع ناعم',
    nameEn: 'Soft Frost',
    descAr: 'تفتيت ثلجي مخملي',
    descEn: 'Velvety ice grain',
    defaultScale: 24,
    defaultStrength: 76,
    defaultSoftness: 50,
    defaultCurve: 'smooth',
  },
  {
    id: 'dissolve',
    category: 'fog',
    nameAr: 'تلاشي عضوي',
    nameEn: 'Organic Puff',
    descAr: 'تلاشي سحابي متقطع',
    descEn: 'Clustered cloud fade',
    defaultScale: 38,
    defaultStrength: 90,
    defaultSoftness: 40,
    defaultCurve: 'deep',
  },
  {
    id: 'clouds',
    category: 'fog',
    nameAr: 'غيوم كثيفة',
    nameEn: 'Cumulus Clouds',
    descAr: 'كتل غيوم واضحة وكثيفة',
    descEn: 'Bold billowing clouds',
    defaultScale: 68,
    defaultStrength: 92,
    defaultSoftness: 38,
    defaultCurve: 'deep',
  },
  {
    id: 'aurora',
    category: 'artistic',
    nameAr: 'أشرطة الشفق',
    nameEn: 'Aurora Flow',
    descAr: 'تموجات مائلة انسيابية',
    descEn: 'Diagonal silky streaks',
    defaultScale: 56,
    defaultStrength: 82,
    defaultSoftness: 74,
    defaultCurve: 'soft',
  },
  {
    id: 'brush',
    category: 'artistic',
    nameAr: 'ضربة فرشاة',
    nameEn: 'Ink Brush',
    descAr: 'شعيرات فرشاة فنية ناعمة',
    descEn: 'Dry-brush stroke fade',
    defaultScale: 44,
    defaultStrength: 88,
    defaultSoftness: 36,
    defaultCurve: 'smooth',
  },
  {
    id: 'torn',
    category: 'artistic',
    nameAr: 'حافة ممزقة',
    nameEn: 'Torn Paper',
    descAr: 'تمزق ورق عضوي أنيق',
    descEn: 'Deckle ripped edge',
    defaultScale: 40,
    defaultStrength: 95,
    defaultSoftness: 20,
    defaultCurve: 'deep',
  },
  {
    id: 'bokeh',
    category: 'artistic',
    nameAr: 'فقاعات ضوئية',
    nameEn: 'Bokeh Orbs',
    descAr: 'دوائر ضوئية متداخلة ناعمة',
    descEn: 'Soft circular orbs fade',
    defaultScale: 54,
    defaultStrength: 88,
    defaultSoftness: 52,
    defaultCurve: 'smooth',
  },
  {
    id: 'radial',
    category: 'frame',
    nameAr: 'سبوت لايت',
    nameEn: 'Iris Spotlight',
    descAr: 'دائرة تركيز سينمائية صافية',
    descEn: 'Clean circular halo',
    defaultScale: 48,
    defaultStrength: 20,
    defaultSoftness: 70,
    defaultCurve: 'smooth',
  },
  {
    id: 'diamond',
    category: 'frame',
    nameAr: 'إطار ماسي',
    nameEn: 'Diamond Frame',
    descAr: 'قناع ماسي هندسي ناعم',
    descEn: 'Soft diamond aperture',
    defaultScale: 48,
    defaultStrength: 24,
    defaultSoftness: 62,
    defaultCurve: 'smooth',
  },
  {
    id: 'shatter',
    category: 'fog',
    nameAr: 'غبار متلاشي',
    nameEn: 'Pixel Dust',
    descAr: 'ذرات ناعمة تتلاشى للخارج',
    descEn: 'Stippled stardust fade',
    defaultScale: 20,
    defaultStrength: 94,
    defaultSoftness: 34,
    defaultCurve: 'deep',
  },
  {
    id: 'arch',
    category: 'frame',
    nameAr: 'قوس ملكي',
    nameEn: 'Royal Arch',
    descAr: 'إطار مقوّس فاخر بأطراف ناعمة',
    descEn: 'Rounded luxury arch window',
    defaultScale: 46,
    defaultStrength: 18,
    defaultSoftness: 64,
    defaultCurve: 'smooth',
  },
  {
    id: 'heart',
    category: 'frame',
    nameAr: 'إطار قلب',
    nameEn: 'Soft Heart',
    descAr: 'قناع قلب رومانسي متوهج',
    descEn: 'Glowing soft heart aperture',
    defaultScale: 48,
    defaultStrength: 16,
    defaultSoftness: 66,
    defaultCurve: 'soft',
  },
  {
    id: 'star',
    category: 'frame',
    nameAr: 'نجمة مضيئة',
    nameEn: 'Star Glow',
    descAr: 'إطار نجمة خماسية مشعة',
    descEn: 'Radiant 5-point star frame',
    defaultScale: 46,
    defaultStrength: 18,
    defaultSoftness: 58,
    defaultCurve: 'smooth',
  },
  {
    id: 'hexagon',
    category: 'frame',
    nameAr: 'سداسي فاخر',
    nameEn: 'Hex Frame',
    descAr: 'قناع سداسي هندسي متقن',
    descEn: 'Precision luxury hex mask',
    defaultScale: 48,
    defaultStrength: 16,
    defaultSoftness: 56,
    defaultCurve: 'smooth',
  },
  {
    id: 'ripples',
    category: 'artistic',
    nameAr: 'تموجات ماء',
    nameEn: 'Water Ripples',
    descAr: 'حلقات ماء دائرية متتالية',
    descEn: 'Concentric water ripple rings',
    defaultScale: 52,
    defaultStrength: 86,
    defaultSoftness: 54,
    defaultCurve: 'smooth',
  },
  {
    id: 'petals',
    category: 'artistic',
    nameAr: 'حافة بتلات',
    nameEn: 'Petal Bloom',
    descAr: 'أقواس زهرية ناعمة متكررة',
    descEn: 'Scalloped floral petal edge',
    defaultScale: 58,
    defaultStrength: 84,
    defaultSoftness: 46,
    defaultCurve: 'smooth',
  },
  {
    id: 'silk_curtain',
    category: 'artistic',
    nameAr: 'ستارة حرير',
    nameEn: 'Silk Curtain',
    descAr: 'طيات ستارة حريرية عمودية',
    descEn: 'Vertical draped silk folds',
    defaultScale: 56,
    defaultStrength: 88,
    defaultSoftness: 60,
    defaultCurve: 'deep',
  },
  {
    id: 'diagonal_slash',
    category: 'artistic',
    nameAr: 'مائل سينمائي',
    nameEn: 'Diagonal Sweep',
    descAr: 'شرائح تلاشي مائلة سريعة',
    descEn: 'Dynamic diagonal fade bands',
    defaultScale: 50,
    defaultStrength: 86,
    defaultSoftness: 50,
    defaultCurve: 'smooth',
  },
];

export interface EdgeFeatherConfig {
  enabled: boolean;
  topMargin: number;     // 0 - 100 (%)
  bottomMargin: number;  // 0 - 100 (%)
  leftMargin: number;    // 0 - 100 (%)
  rightMargin: number;   // 0 - 100 (%)
  featherRadius: number; // 0 - 200 (px)
  // Organic fog / smoke / atmospheric edge transparency options
  featherStyle?: EdgeFeatherStyle;
  noiseScale?: number;    // 10 - 100 (Cloud/pattern size)
  noiseStrength?: number; // 0 - 100 (Organic displacement intensity)
  noiseSoftness?: number; // 0 - 100 (Edge diffusion / softness)
  noiseSeed?: number;     // 1 - 9999 (Deterministic pattern seed)
  fadeCurve?: EdgeFeatherFadeCurve;
  // Animation duration & time trimming
  trimEnabled?: boolean;
  trimStartTime?: number;  // Start time in seconds (e.g. 0.00)
  trimEndTime?: number;    // End time in seconds (e.g. 4.00)
  trimStartFrame?: number; // Start frame index
  trimEndFrame?: number;   // End frame index
  totalDuration?: number;  // Total file duration in seconds
  totalFrames?: number;    // Total file frames
  fps?: number;            // Frames per second
}

export const INITIAL_EDGE_FEATHER: EdgeFeatherConfig = {
  enabled: false,
  topMargin: 0,
  bottomMargin: 0,
  leftMargin: 0,
  rightMargin: 0,
  featherRadius: 0,
  featherStyle: 'smooth',
  noiseScale: 46,
  noiseStrength: 78,
  noiseSoftness: 68,
  noiseSeed: 42,
  fadeCurve: 'smooth',
  trimEnabled: false,
  trimStartTime: 0,
  trimEndTime: 0,
  trimStartFrame: 0,
  trimEndFrame: 0,
  totalDuration: 0,
  totalFrames: 0,
  fps: 15,
};

const MAX_MASK_CACHE_ENTRIES = 24;
const maskCanvasCache = new Map<string, HTMLCanvasElement>();
const maskDataUrlCache = new Map<string, string>();

function setLruCache<T>(map: Map<string, T>, key: string, value: T, max = MAX_MASK_CACHE_ENTRIES): void {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  if (map.size > max) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes the 1D alpha profile (0..1) along a dimension of length `len`
 * given `startMarginPct` (0..100), `endMarginPct` (0..100), and `featherRadius` (0..200).
 */
export function compute1DFeatherProfile(
  len: number,
  startMarginPct: number,
  endMarginPct: number,
  featherRadius: number,
  allMarginsZero: boolean
): Float32Array {
  const out = new Float32Array(len);
  out.fill(1);
  if (len <= 0) return out;

  const scale = len / 300;
  const radiusPx = Math.max(0, featherRadius * scale);

  // If all 4 margins are 0% and radius > 0, apply symmetric feathering on all edges
  if (allMarginsZero) {
    if (radiusPx <= 0.5) return out;
    const band = Math.min(len * 0.45, radiusPx);
    for (let i = 0; i < len; i++) {
      const aStart = i < band ? smoothstep(0, band, i) : 1;
      const distEnd = len - 1 - i;
      const aEnd = distEnd < band ? smoothstep(0, band, distEnd) : 1;
      out[i] = aStart * aEnd;
    }
    return out;
  }

  // Start edge (Top or Left) — supports 0% up to 100%
  if (startMarginPct > 0) {
    const clampedStart = Math.max(0, Math.min(100, startMarginPct));
    if (clampedStart >= 100) {
      out.fill(0);
      return out;
    }
    const marginPx = (clampedStart / 100) * len;
    if (featherRadius <= 0) {
      for (let i = 0; i < len; i++) {
        if (i < marginPx) out[i] = 0;
      }
    } else {
      const rRatio = Math.max(0, Math.min(1, featherRadius / 200));
      const remainingRatio = Math.max(0, 1 - clampedStart / 100);
      const effMargin = Math.min(marginPx, len * 0.5);
      const rawSpan = Math.max(2, effMargin * (0.35 + 0.95 * rRatio) + radiusPx * 0.25);
      const spanScale = clampedStart <= 50 ? 1 : Math.max(0.05, remainingRatio * 1.2);
      const fadeSpan = Math.min(rawSpan * spanScale, Math.max(2, (len - marginPx) * 1.15));
      const fadeEnd = Math.min(len, marginPx + fadeSpan * 0.18 * rRatio * remainingRatio);
      const fadeStart = Math.max(0, fadeEnd - fadeSpan);
      for (let i = 0; i < len; i++) {
        if (i <= fadeStart) {
          out[i] = 0;
        } else if (i < fadeEnd) {
          out[i] *= smoothstep(fadeStart, fadeEnd, i);
        }
      }
    }
  }

  // End edge (Bottom or Right) — supports 0% up to 100%
  if (endMarginPct > 0) {
    const clampedEnd = Math.max(0, Math.min(100, endMarginPct));
    if (clampedEnd >= 100) {
      out.fill(0);
      return out;
    }
    const marginPx = (clampedEnd / 100) * len;
    if (featherRadius <= 0) {
      for (let i = 0; i < len; i++) {
        const dist = len - 1 - i;
        if (dist < marginPx) out[i] = 0;
      }
    } else {
      const rRatio = Math.max(0, Math.min(1, featherRadius / 200));
      const remainingRatio = Math.max(0, 1 - clampedEnd / 100);
      const effMargin = Math.min(marginPx, len * 0.5);
      const rawSpan = Math.max(2, effMargin * (0.35 + 0.95 * rRatio) + radiusPx * 0.25);
      const spanScale = clampedEnd <= 50 ? 1 : Math.max(0.05, remainingRatio * 1.2);
      const fadeSpan = Math.min(rawSpan * spanScale, Math.max(2, (len - marginPx) * 1.15));
      const fadeEnd = Math.min(len, marginPx + fadeSpan * 0.18 * rRatio * remainingRatio);
      const fadeStart = Math.max(0, fadeEnd - fadeSpan);
      for (let i = 0; i < len; i++) {
        const dist = len - 1 - i;
        if (dist <= fadeStart) {
          out[i] = 0;
        } else if (dist < fadeEnd) {
          out[i] *= smoothstep(fadeStart, fadeEnd, dist);
        }
      }
    }
  }

  return out;
}

function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm2D(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 101);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm; // 0..1
}

function applyFadeCurve(alpha: number, curve: EdgeFeatherFadeCurve): number {
  const a = Math.max(0, Math.min(1, alpha));
  if (curve === 'soft') return Math.pow(a, 0.72);
  if (curve === 'deep') return Math.pow(a, 1.55);
  return a;
}

/**
 * Computes a signed organic noise field in [-1..1] for fog/smoke/mist/wave/frost/dissolve styles.
 */
function sampleStyleField(
  nx: number,
  ny: number,
  style: EdgeFeatherStyle,
  scaleNorm: number, // 0.1..1.0 (higher = bigger clouds)
  seed: number
): number {
  const freq = 2.6 + (1 - Math.max(0.08, Math.min(1, scaleNorm))) * 9.5;
  switch (style) {
    case 'fog': {
      // Soft billowing multi-octave cloud puffs
      const wx = fbm2D(nx * freq * 0.7, ny * freq * 0.7, seed + 17, 2) - 0.5;
      const wy = fbm2D(nx * freq * 0.7 + 4.3, ny * freq * 0.7 + 1.9, seed + 31, 2) - 0.5;
      const cloud = fbm2D((nx + wx * 0.22) * freq, (ny + wy * 0.2) * freq, seed, 4);
      return (cloud - 0.5) * 2.15;
    }
    case 'smoke': {
      // Strong domain-warped curling smoke tendrils
      const qx = fbm2D(nx * freq * 0.8, ny * freq * 0.8, seed + 11, 3);
      const qy = fbm2D(nx * freq * 0.8 + 5.2, ny * freq * 0.8 + 1.3, seed + 53, 3);
      const plume = fbm2D(
        nx * freq + (qx - 0.5) * 2.1,
        ny * freq + (qy - 0.5) * 1.9,
        seed + 97,
        4
      );
      return (plume - 0.5) * 2.4;
    }
    case 'mist': {
      // Stretched wide horizontal atmospheric mist wisps
      const hMist = fbm2D(nx * freq * 0.55, ny * freq * 1.35, seed + 23, 3);
      const fine = valueNoise2D(nx * freq * 1.6 + 3.1, ny * freq * 2.2, seed + 79);
      return ((hMist * 0.76 + fine * 0.24) - 0.5) * 2.0;
    }
    case 'wave': {
      // Smooth silk multi-harmonic waves with gentle organic modulation
      const phase = (seed % 100) * 0.13;
      const w1 = Math.sin(nx * (freq * 1.15) * Math.PI + phase);
      const w2 = Math.sin(nx * (freq * 2.3) * Math.PI + phase * 1.7) * 0.4;
      const w3 = Math.sin(ny * (freq * 1.15) * Math.PI + phase * 0.8) * 0.35;
      const n = (valueNoise2D(nx * freq * 0.9, ny * freq * 0.9, seed + 41) - 0.5) * 0.45;
      return Math.max(-1, Math.min(1, (w1 + w2 + w3) * 0.55 + n));
    }
    case 'frost': {
      // Fine icy frosted stipple + soft cloud envelope
      const base = fbm2D(nx * freq * 0.65, ny * freq * 0.65, seed + 5, 3);
      const grain = valueNoise2D(nx * freq * 4.4, ny * freq * 4.4, seed + 131);
      return ((base * 0.52 + grain * 0.48) - 0.5) * 2.3;
    }
    case 'dissolve': {
      // Clustered soft blotch puffs dissolving smoothly
      const c1 = fbm2D(nx * freq * 1.25, ny * freq * 1.25, seed + 7, 3);
      const c2 = valueNoise2D(nx * freq * 2.8, ny * freq * 2.8, seed + 67);
      const v = c1 * 0.7 + c2 * 0.3;
      // Soft S-curve concentrates clouds into distinct organic puffs
      const puffed = v * v * (3 - 2 * v);
      return (puffed - 0.5) * 2.55;
    }
    case 'clouds': {
      // Bold high-contrast cumulus billowing cloud banks
      const q = fbm2D(nx * freq * 0.55, ny * freq * 0.55, seed + 13, 3);
      const lobe = 1 - Math.abs(fbm2D(nx * freq * 0.85 + (q - 0.5) * 0.9, ny * freq * 0.85, seed + 29, 4) * 2 - 1);
      const puff = Math.pow(Math.max(0, lobe), 1.35);
      return (puff - 0.52) * 2.65;
    }
    case 'aurora': {
      // Long diagonal flowing aurora-borealis ribbons
      const u = nx * 0.82 + ny * 0.57;
      const v = -nx * 0.57 + ny * 0.82;
      const warp = fbm2D(u * freq * 0.45, v * freq * 0.45, seed + 19, 2) - 0.5;
      const streak = Math.sin((u * freq * 1.9 + warp * 2.8 + (seed % 50) * 0.17) * Math.PI);
      const env = fbm2D(u * freq * 0.35, v * freq * 1.35, seed + 83, 3);
      return Math.max(-1, Math.min(1, streak * 0.55 + (env - 0.5) * 1.4));
    }
    case 'brush': {
      // Painterly dry-brush bristle streaks
      const fine = valueNoise2D(nx * freq * 4.8, ny * freq * 0.55, seed + 37);
      const coarse = fbm2D(nx * freq * 1.8, ny * freq * 0.45, seed + 61, 3);
      const cross = fbm2D(nx * freq * 0.45, ny * freq * 4.2, seed + 109, 2);
      const stroke = (fine * 0.42 + coarse * 0.38 + cross * 0.2) - 0.5;
      return Math.max(-1, Math.min(1, stroke * 2.6));
    }
    case 'torn': {
      // Crisp organic deckle / ripped paper fiber border
      const macro = fbm2D(nx * freq * 1.1, ny * freq * 1.1, seed + 101, 4);
      const fiber = valueNoise2D(nx * freq * 6.5, ny * freq * 6.5, seed + 149);
      const jagged = Math.abs(macro - 0.5) * 1.6 + (fiber - 0.5) * 0.65;
      return Math.max(-1, Math.min(1, (jagged - 0.32) * 2.8));
    }
    case 'bokeh': {
      // Overlapping soft circular bokeh discs
      const gx = nx * (freq * 1.25);
      const gy = ny * (freq * 1.25);
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      let best = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = ix + ox;
          const cy = iy + oy;
          const jx = cx + 0.15 + hash2(cx, cy, seed + 17) * 0.7;
          const jy = cy + 0.15 + hash2(cx, cy, seed + 47) * 0.7;
          const rad = 0.28 + hash2(cx, cy, seed + 89) * 0.44;
          const dist = Math.hypot(gx - jx, gy - jy);
          const orb = Math.max(0, 1 - dist / rad);
          const softOrb = orb * orb * (3 - 2 * orb);
          if (softOrb > best) best = softOrb;
        }
      }
      return (best - 0.45) * 2.4;
    }
    case 'shatter': {
      // Fine stippled pixel/stardust dissolution fading outward
      const px = Math.floor(nx * (48 + (1 - scaleNorm) * 44));
      const py = Math.floor(ny * (48 + (1 - scaleNorm) * 44));
      const speck = hash2(px, py, seed + 211);
      const cluster = fbm2D(nx * freq * 1.1, ny * freq * 1.1, seed + 157, 2);
      const v = speck * 0.62 + cluster * 0.38;
      return Math.max(-1, Math.min(1, (v - 0.5) * 2.8));
    }
    case 'ripples': {
      // Concentric water ripple rings radiating softly from center
      const phase = (seed % 100) * 0.19;
      const dist = Math.hypot(nx - 0.5, ny - 0.5);
      const rings = Math.sin(dist * (freq * 3.1) * Math.PI - phase);
      const wobble = (fbm2D(nx * freq * 0.85, ny * freq * 0.85, seed + 73, 2) - 0.5) * 0.45;
      return Math.max(-1, Math.min(1, rings * 0.78 + wobble));
    }
    case 'petals': {
      // Scalloped botanical petal loops along edges
      const phase = (seed % 100) * 0.11;
      const scallopsX = Math.abs(Math.sin(nx * (freq * 0.95) * Math.PI + phase));
      const scallopsY = Math.abs(Math.sin(ny * (freq * 0.95) * Math.PI + phase * 0.6));
      const petal = Math.max(scallopsX, scallopsY) * 0.7 + ((scallopsX + scallopsY) * 0.5) * 0.3;
      const subtle = (valueNoise2D(nx * freq * 1.5, ny * freq * 1.5, seed + 127) - 0.5) * 0.25;
      return Math.max(-1, Math.min(1, (petal - 0.52) * 2.2 + subtle));
    }
    case 'silk_curtain': {
      // Vertical draped silk folds creating theatrical curtain edges
      const phase = (seed % 100) * 0.15;
      const warp = (fbm2D(nx * freq * 0.5, ny * freq * 0.8, seed + 59, 2) - 0.5) * 0.35;
      const folds = Math.sin((nx + warp * 0.2) * (freq * 1.65) * Math.PI + phase);
      const sheen = Math.cos((ny * freq * 0.75 + nx * 1.1) * Math.PI + phase * 0.5) * 0.28;
      return Math.max(-1, Math.min(1, folds * 0.8 + sheen));
    }
    case 'diagonal_slash': {
      // Dynamic cinematic diagonal sweeping fade bands
      const phase = (seed % 100) * 0.23;
      const diag = nx * 0.74 - ny * 0.67;
      const slash = Math.sin(diag * (freq * 2.15) * Math.PI + phase);
      const softN = (fbm2D(nx * freq * 1.2, ny * freq * 1.2, seed + 193, 2) - 0.5) * 0.4;
      return Math.max(-1, Math.min(1, slash * 0.82 + softN));
    }
    default:
      return 0;
  }
}

function evalOrganicSingleEdge(
  distNorm: number, // distance from outer border in [0..1]
  marginPct: number,
  featherRadius: number,
  noiseVal: number,
  strength: number,
  softness: number,
  curve: EdgeFeatherFadeCurve
): number {
  if (marginPct <= 0) return 1;
  if (marginPct >= 100) return 0;

  const m = marginPct / 100;
  const rRatio = Math.max(0.08, Math.min(1, featherRadius / 200));
  const softNorm = Math.max(0.1, Math.min(1, softness / 100));

  // Total transition band widens organically with both Feather Radius and Diffusion Softness
  const band = Math.max(
    0.04,
    Math.min(0.62, m * (0.45 + 1.05 * rRatio) + (0.04 + 0.14 * rRatio) * softNorm)
  );
  // Center the billowing cloud line right near the user's margin percentage
  const center = m;
  const displaced = distNorm + noiseVal * strength * band * 0.62;
  let alpha = smoothstep(center - band * 0.56, center + band * 0.54, displaced);

  // Clean outer rim guarantee: fade very close to border to 0 so no hard edge leaks at top/bottom
  const rimGuard = Math.max(0.004, m * 0.22);
  if (distNorm < rimGuard) {
    alpha *= smoothstep(0, rimGuard, distNorm);
  }

  // Subtle internal misty wisp modulation inside the transition zone
  const transWeight = 4 * alpha * (1 - alpha); // peaks at 1.0 where alpha = 0.5
  const wispMod = 1 + noiseVal * strength * 0.14 * transWeight;
  return applyFadeCurve(alpha * wispMod, curve);
}

/**
 * Evaluates full 2D normalized alpha multiplier (0..1) at normalized canvas coordinate (nx, ny).
 * Supports smooth classic gradients, organic fog/smoke/mist/wave/frost/dissolve, and cinema vignette.
 */
export function evaluateEdgeFeather2D(
  nx: number,
  ny: number,
  cfg: EdgeFeatherConfig
): number {
  const style: EdgeFeatherStyle = cfg.featherStyle ?? 'smooth';
  const curve: EdgeFeatherFadeCurve = cfg.fadeCurve ?? 'smooth';
  const allZero =
    cfg.topMargin <= 0 &&
    cfg.bottomMargin <= 0 &&
    cfg.leftMargin <= 0 &&
    cfg.rightMargin <= 0;

  // Aperture styles: Cinema Vignette, Iris Spotlight (circular), Diamond Frame
  if (isApertureFeatherStyle(style)) {
    const tM = Math.max(0, Math.min(48, cfg.topMargin > 0 ? cfg.topMargin : 14)) / 100;
    const bM = Math.max(0, Math.min(48, cfg.bottomMargin > 0 ? cfg.bottomMargin : 14)) / 100;
    const lM = Math.max(0, Math.min(48, cfg.leftMargin > 0 ? cfg.leftMargin : 12)) / 100;
    const rM = Math.max(0, Math.min(48, cfg.rightMargin > 0 ? cfg.rightMargin : 12)) / 100;
    const cx = 0.5 + (lM - rM) * 0.5;
    const cy = 0.5 + (tM - bM) * 0.5;
    const rx = Math.max(0.14, 0.5 - (lM + rM) * 0.36);
    const ry = Math.max(0.14, 0.5 - (tM + bM) * 0.36);
    const dx = (nx - cx) / rx;
    const dy = (ny - cy) / ry;
    let d: number;
    if (style === 'diamond') {
      d = (Math.abs(dx) + Math.abs(dy)) * 0.78;
    } else if (style === 'radial') {
      const m = Math.max(rx, ry);
      d = Math.hypot((nx - cx) / m, (ny - cy) / m);
    } else if (style === 'arch') {
      // Luxury rounded-top royal arch window with flat soft bottom base
      const ax = Math.abs(dx);
      if (dy < 0) {
        d = Math.hypot(ax, dy * 1.08);
      } else {
        d = Math.max(ax * 1.03, dy * 1.06);
      }
    } else if (style === 'heart') {
      // Soft glowing symmetrical heart SDF approximation
      const hx = dx * 1.18;
      const hy = -dy * 1.12 - 0.1;
      const topCurve = Math.abs(hx) * 0.72;
      const hVal = hx * hx + Math.pow(hy - Math.sqrt(Math.max(0, topCurve)), 2);
      d = Math.sqrt(Math.max(0, hVal)) * 0.92;
    } else if (style === 'star') {
      // Soft radiant 5-point star aperture
      const angle = Math.atan2(dy, dx);
      const rad = Math.hypot(dx, dy);
      const starMod = 0.76 + 0.24 * Math.cos(5 * (angle + Math.PI / 2));
      d = rad / Math.max(0.35, starMod);
    } else if (style === 'hexagon') {
      // Precision luxury hexagonal frame
      const ax = Math.abs(dx);
      const ay = Math.abs(dy);
      d = Math.max(ax, ax * 0.5 + ay * 0.8660254) * 1.06;
    } else {
      d = Math.hypot(dx, dy);
    }
    const rRatio = Math.max(0.1, Math.min(1, cfg.featherRadius / 200));
    const soft = Math.max(0.12, Math.min(1, (cfg.noiseSoftness ?? 75) / 100));
    const spread = Math.max(0.12, 0.32 + rRatio * 0.58 * soft);
    const strength = Math.max(0, Math.min(1, (cfg.noiseStrength ?? 30) / 100));
    const scaleNorm = Math.max(0.1, Math.min(1, (cfg.noiseScale ?? 45) / 100));
    const seed = Math.round(cfg.noiseSeed ?? 42);
    const subtleNoise = strength > 0.05 ? sampleStyleField(nx, ny, 'fog', scaleNorm, seed) * strength * 0.14 : 0;
    const alpha = 1 - smoothstep(1.0 - spread * 0.65, 1.0 + spread * 0.45, d + subtleNoise);
    return applyFadeCurve(alpha, curve);
  }

  // Organic atmospheric styles (fog, smoke, mist, wave, frost, dissolve)
  if (style !== 'smooth') {
    const strength = Math.max(0, Math.min(1, (cfg.noiseStrength ?? 75) / 100));
    const softness = Math.max(10, Math.min(100, cfg.noiseSoftness ?? 65));
    const scaleNorm = Math.max(0.08, Math.min(1, (cfg.noiseScale ?? 46) / 100));
    const seed = Math.round(cfg.noiseSeed ?? 42);
    const effRadius = cfg.featherRadius > 0 ? cfg.featherRadius : 85;
    const noiseVal = sampleStyleField(nx, ny, style, scaleNorm, seed);

    if (allZero) {
      const symMargin = Math.max(4, Math.min(35, (effRadius / 200) * 26));
      const aT = evalOrganicSingleEdge(ny, symMargin, effRadius, noiseVal, strength, softness, curve);
      const aB = evalOrganicSingleEdge(1 - ny, symMargin, effRadius, noiseVal, strength, softness, curve);
      const aL = evalOrganicSingleEdge(nx, symMargin, effRadius, noiseVal, strength, softness, curve);
      const aR = evalOrganicSingleEdge(1 - nx, symMargin, effRadius, noiseVal, strength, softness, curve);
      return Math.max(0, Math.min(1, aT * aB * aL * aR));
    }

    let alpha = 1;
    if (cfg.topMargin > 0) {
      alpha *= evalOrganicSingleEdge(ny, cfg.topMargin, effRadius, noiseVal, strength, softness, curve);
    }
    if (cfg.bottomMargin > 0) {
      alpha *= evalOrganicSingleEdge(1 - ny, cfg.bottomMargin, effRadius, noiseVal, strength, softness, curve);
    }
    if (cfg.leftMargin > 0) {
      alpha *= evalOrganicSingleEdge(nx, cfg.leftMargin, effRadius, noiseVal, strength, softness, curve);
    }
    if (cfg.rightMargin > 0) {
      alpha *= evalOrganicSingleEdge(1 - nx, cfg.rightMargin, effRadius, noiseVal, strength, softness, curve);
    }
    return Math.max(0, Math.min(1, alpha));
  }

  // Fallback for direct calls in 'smooth' mode
  return 1;
}

/**
 * Generates a small crisp dataURL preview of a specific style (for preset buttons in modal).
 */
const miniMaskCache = new Map<string, string>();
export function getMiniFeatherPreviewDataUrl(style: EdgeFeatherStyle, seed = 42): string {
  const key = `${style}_${seed}`;
  const hit = miniMaskCache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return '';
  const w = 64;
  const h = 44;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const preset = EDGE_FEATHER_STYLE_PRESETS.find((p) => p.id === style) ?? EDGE_FEATHER_STYLE_PRESETS[0];
  const isAp = isApertureFeatherStyle(style);
  const cfg: EdgeFeatherConfig = {
    enabled: true,
    topMargin: isAp ? 24 : 30,
    bottomMargin: isAp ? 24 : 26,
    leftMargin: isAp ? 18 : 0,
    rightMargin: isAp ? 18 : 0,
    featherRadius: style === 'smooth' ? 120 : 110,
    featherStyle: style,
    noiseScale: preset.defaultScale,
    noiseStrength: preset.defaultStrength,
    noiseSoftness: preset.defaultSoftness,
    noiseSeed: seed,
    fadeCurve: preset.defaultCurve,
  };
  const profY = compute1DFeatherProfile(h, cfg.topMargin, cfg.bottomMargin, cfg.featherRadius, false);
  let p = 0;
  for (let y = 0; y < h; y++) {
    const ny = y / Math.max(1, h - 1);
    for (let x = 0; x < w; x++) {
      const nx = x / Math.max(1, w - 1);
      const a = style === 'smooth' ? profY[y] : evaluateEdgeFeather2D(nx, ny, cfg);
      const g = Math.round(255 * a);
      d[p] = g;
      d[p + 1] = g;
      d[p + 2] = g;
      d[p + 3] = 255;
      p += 4;
    }
  }
  ctx.putImageData(img, 0, 0);
  const url = cv.toDataURL('image/png');
  miniMaskCache.set(key, url);
  return url;
}

/**
 * Returns a cached HTMLCanvasElement containing the alpha mask for `(W, H)` and `cfg`.
 */
export function getEdgeFeatherMaskCanvas(
  W: number,
  H: number,
  cfg: EdgeFeatherConfig
): HTMLCanvasElement {
  const style: EdgeFeatherStyle = cfg.featherStyle ?? 'smooth';
  const curve: EdgeFeatherFadeCurve = cfg.fadeCurve ?? 'smooth';
  const nScale = Math.round(cfg.noiseScale ?? 46);
  const nStrength = Math.round(cfg.noiseStrength ?? 78);
  const nSoft = Math.round(cfg.noiseSoftness ?? 68);
  const nSeed = Math.round(cfg.noiseSeed ?? 42);

  // For organic noise masks, cap internal mask resolution cleanly at 200px for smooth 60fps rendering
  // (soft fog/cloud/wave gradients upscale seamlessly with bilinear filtering, ~3.2x faster than 360px)
  const maxDim = style === 'smooth' ? Math.max(1, Math.min(360, Math.round(Math.max(W, H)))) : 200;
  const origW = Math.max(1, Math.round(W));
  const origH = Math.max(1, Math.round(H));
  const scaleFactor = Math.min(1, maxDim / Math.max(origW, origH));
  const w = Math.max(1, Math.round(origW * scaleFactor));
  const h = Math.max(1, Math.round(origH * scaleFactor));

  const key = `${w}x${h}_${cfg.topMargin}_${cfg.bottomMargin}_${cfg.leftMargin}_${cfg.rightMargin}_${cfg.featherRadius}_${style}_${nScale}_${nStrength}_${nSoft}_${nSeed}_${curve}`;
  const cached = maskCanvasCache.get(key);
  if (cached) {
    // Refresh LRU position
    maskCanvasCache.delete(key);
    maskCanvasCache.set(key, cached);
    return cached;
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const imgData = ctx.createImageData(w, h);
  const data = imgData.data;

  const allZero =
    cfg.topMargin <= 0 &&
    cfg.bottomMargin <= 0 &&
    cfg.leftMargin <= 0 &&
    cfg.rightMargin <= 0;

  let p = 0;
  if (style === 'smooth') {
    const profileX = compute1DFeatherProfile(
      w,
      cfg.leftMargin,
      cfg.rightMargin,
      cfg.featherRadius,
      allZero
    );
    const profileY = compute1DFeatherProfile(
      h,
      cfg.topMargin,
      cfg.bottomMargin,
      cfg.featherRadius,
      allZero
    );
    for (let y = 0; y < h; y++) {
      const ay = profileY[y];
      for (let x = 0; x < w; x++) {
        data[p] = 255;
        data[p + 1] = 255;
        data[p + 2] = 255;
        data[p + 3] = Math.round(255 * applyFadeCurve(ay * profileX[x], curve));
        p += 4;
      }
    }
  } else {
    const invW = 1 / Math.max(1, w - 1);
    const invH = 1 / Math.max(1, h - 1);
    for (let y = 0; y < h; y++) {
      const ny = y * invH;
      for (let x = 0; x < w; x++) {
        const nx = x * invW;
        const a = evaluateEdgeFeather2D(nx, ny, cfg);
        data[p] = 255;
        data[p + 1] = 255;
        data[p + 2] = 255;
        data[p + 3] = Math.round(255 * a);
        p += 4;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  setLruCache(maskCanvasCache, key, canvas);
  return canvas;
}

/**
 * Applies the Edge Feather mask in-place to a 2D canvas context `ctx` of dimensions `(W, H)`.
 */
export function applyEdgeFeatherToContext(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  cfg: EdgeFeatherConfig
): void {
  if (!cfg || !cfg.enabled) return;
  const hasAny =
    cfg.topMargin > 0 ||
    cfg.bottomMargin > 0 ||
    cfg.leftMargin > 0 ||
    cfg.rightMargin > 0 ||
    cfg.featherRadius > 0 ||
    isApertureFeatherStyle(cfg.featherStyle);
  if (!hasAny) return;

  const mask = getEdgeFeatherMaskCanvas(W, H, cfg);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0, W, H);
  ctx.restore();
}

/**
 * Applies or clears the live CSS mask-image on the animation children inside `#view`
 * (NEVER on `#view` itself, so `#view`'s background color / checkerboard / uploaded background image
 * and border remain 100% unclipped behind the feathered animation).
 */
export function applyEdgeFeatherToStageView(cfg: EdgeFeatherConfig): void {
  const viewEl = document.getElementById('view');
  if (!viewEl) return;

  // Ensure #view itself never has mask-image applied so its background & border are never cropped
  viewEl.style.maskImage = '';
  viewEl.style.webkitMaskImage = '';
  viewEl.style.maskSize = '';
  viewEl.style.webkitMaskSize = '';
  viewEl.style.maskRepeat = '';
  viewEl.style.webkitMaskRepeat = '';

  const hasEffect =
    cfg &&
    cfg.enabled &&
    (cfg.topMargin > 0 ||
      cfg.bottomMargin > 0 ||
      cfg.leftMargin > 0 ||
      cfg.rightMargin > 0 ||
      cfg.featherRadius > 0 ||
      isApertureFeatherStyle(cfg.featherStyle));

  if (!hasEffect) {
    viewEl.classList.remove('ef-active');
    viewEl.style.removeProperty('--ef-mask-image');
    Array.from(viewEl.children).forEach((child) => {
      const el = child as HTMLElement;
      el.style.maskImage = '';
      el.style.webkitMaskImage = '';
      el.style.maskSize = '';
      el.style.webkitMaskSize = '';
      el.style.maskRepeat = '';
      el.style.webkitMaskRepeat = '';
    });
    return;
  }

  const style: EdgeFeatherStyle = cfg.featherStyle ?? 'smooth';
  const curve: EdgeFeatherFadeCurve = cfg.fadeCurve ?? 'smooth';
  const urlKey = `${cfg.topMargin}_${cfg.bottomMargin}_${cfg.leftMargin}_${cfg.rightMargin}_${cfg.featherRadius}_${style}_${Math.round(cfg.noiseScale ?? 46)}_${Math.round(cfg.noiseStrength ?? 78)}_${Math.round(cfg.noiseSoftness ?? 68)}_${Math.round(cfg.noiseSeed ?? 42)}_${curve}`;
  let dataUrl = maskDataUrlCache.get(urlKey);
  if (!dataUrl) {
    const maskCanvas = getEdgeFeatherMaskCanvas(240, 240, cfg);
    dataUrl = maskCanvas.toDataURL('image/png');
    setLruCache(maskDataUrlCache, urlKey, dataUrl);
  }
  const maskUrl = `url("${dataUrl}")`;

  viewEl.classList.add('ef-active');
  viewEl.style.setProperty('--ef-mask-image', maskUrl);

  Array.from(viewEl.children).forEach((child) => {
    const el = child as HTMLElement;
    el.style.maskImage = maskUrl;
    el.style.webkitMaskImage = maskUrl;
    el.style.maskSize = '100% 100%';
    el.style.webkitMaskSize = '100% 100%';
    el.style.maskRepeat = 'no-repeat';
    el.style.webkitMaskRepeat = 'no-repeat';
  });
}

/**
 * Formats duration in seconds to M:SS.ss or S.ss string format.
 */
export function formatDurationSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0.00s';
  if (sec >= 60) {
    const mins = Math.floor(sec / 60);
    const remainder = sec % 60;
    return `${mins}m ${remainder.toFixed(2)}s`;
  }
  return `${sec.toFixed(2)}s`;
}

/**
 * Calculates sanitized frame and second ranges based on inputs.
 */
export function calculateTrimRange(params: {
  totalDuration: number;
  totalFrames: number;
  fps: number;
  startTime?: number;
  endTime?: number;
  startFrame?: number;
  endFrame?: number;
}): {
  startTime: number;
  endTime: number;
  startFrame: number;
  endFrame: number;
  duration: number;
  frameCount: number;
} {
  const safeFps = Math.max(1, Math.round(params.fps || 15));
  const safeDuration = Math.max(0.01, params.totalDuration || (params.totalFrames ? params.totalFrames / safeFps : 4.0));
  const safeFrames = Math.max(1, params.totalFrames || Math.round(safeDuration * safeFps));

  let start = params.startTime !== undefined ? params.startTime : (params.startFrame !== undefined ? params.startFrame / safeFps : 0);
  let end = params.endTime !== undefined ? params.endTime : (params.endFrame !== undefined ? params.endFrame / safeFps : safeDuration);

  start = Math.max(0, Math.min(safeDuration - 0.01, start));
  end = Math.max(start + 0.01, Math.min(safeDuration, end));

  const startFrame = Math.max(0, Math.min(safeFrames - 1, Math.round(start * safeFps)));
  const endFrame = Math.max(startFrame + 1, Math.min(safeFrames, Math.round(end * safeFps)));
  const duration = Math.max(0.01, end - start);
  const frameCount = Math.max(1, endFrame - startFrame);

  return {
    startTime: Number(start.toFixed(2)),
    endTime: Number(end.toFixed(2)),
    startFrame,
    endFrame,
    duration: Number(duration.toFixed(2)),
    frameCount,
  };
}

/**
 * Samples the feather alpha multiplier (0..1) at canvas coordinate (cx, cy).
 */
export function getFeatherAlphaAtCoord(
  cx: number,
  cy: number,
  canvasW: number,
  canvasH: number,
  profileX: Float32Array,
  profileY: Float32Array,
  cfg: EdgeFeatherConfig
): number {
  const w = Math.max(1, canvasW);
  const h = Math.max(1, canvasH);

  let ax = 1;
  if (cx < 0) {
    ax = cfg.leftMargin > 0 ? 0 : profileX[0];
  } else if (cx >= w) {
    ax = cfg.rightMargin > 0 ? 0 : profileX[w - 1];
  } else {
    const idxX = Math.max(0, Math.min(w - 1, Math.floor(cx)));
    ax = profileX[idxX];
  }

  let ay = 1;
  if (cy < 0) {
    ay = cfg.topMargin > 0 ? 0 : profileY[0];
  } else if (cy >= h) {
    ay = cfg.bottomMargin > 0 ? 0 : profileY[h - 1];
  } else {
    const idxY = Math.max(0, Math.min(h - 1, Math.floor(cy)));
    ay = profileY[idxY];
  }

  return Math.max(0, Math.min(1, ax * ay));
}

/**
 * Applies the Edge Feather transparency mask in-place onto the raw RGBA pixels of an image layer.
 * Coordinates are mapped to canvas space using the sprite's transform matrix and bounds.
 */
export function applyFeatherToRgbaPixels(
  rgba: Uint8ClampedArray | Uint8Array,
  imgW: number,
  imgH: number,
  canvasW: number,
  canvasH: number,
  transform: [number, number, number, number, number, number] = [1, 0, 0, 1, 0, 0],
  bounds: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w: imgW, h: imgH },
  cfg: EdgeFeatherConfig
): boolean {
  const style: EdgeFeatherStyle = cfg.featherStyle ?? 'smooth';
  const curve: EdgeFeatherFadeCurve = cfg.fadeCurve ?? 'smooth';

  if (
    !cfg ||
    (cfg.topMargin <= 0 &&
      cfg.bottomMargin <= 0 &&
      cfg.leftMargin <= 0 &&
      cfg.rightMargin <= 0 &&
      cfg.featherRadius <= 0 &&
      !isApertureFeatherStyle(style))
  ) {
    return false;
  }
  const allZero =
    cfg.topMargin <= 0 &&
    cfg.bottomMargin <= 0 &&
    cfg.leftMargin <= 0 &&
    cfg.rightMargin <= 0;

  const profileX =
    style === 'smooth'
      ? compute1DFeatherProfile(canvasW, cfg.leftMargin, cfg.rightMargin, cfg.featherRadius, allZero)
      : null;
  const profileY =
    style === 'smooth'
      ? compute1DFeatherProfile(canvasH, cfg.topMargin, cfg.bottomMargin, cfg.featherRadius, allZero)
      : null;

  const [a, b, c, d, tx, ty] = transform;
  const fw = bounds.w > 0 ? bounds.w : imgW;
  const fh = bounds.h > 0 ? bounds.h : imgH;
  const fx = bounds.x || 0;
  const fy = bounds.y || 0;

  const scaleX = fw / Math.max(1, imgW);
  const scaleY = fh / Math.max(1, imgH);
  const invCW = 1 / Math.max(1, canvasW - 1);
  const invCH = 1 / Math.max(1, canvasH - 1);

  let modified = false;

  for (let y = 0; y < imgH; y++) {
    const py = fy + y * scaleY;
    const rowOffset = y * imgW * 4;
    for (let x = 0; x < imgW; x++) {
      const p = rowOffset + x * 4;
      const origAlpha = rgba[p + 3];
      if (origAlpha === 0) continue;

      const px = fx + x * scaleX;
      const cx = a * px + c * py + tx;
      const cy = b * px + d * py + ty;

      let alphaMult: number;
      if (style === 'smooth' && profileX && profileY) {
        alphaMult = applyFadeCurve(
          getFeatherAlphaAtCoord(cx, cy, canvasW, canvasH, profileX, profileY, cfg),
          curve
        );
      } else {
        const nx = Math.max(0, Math.min(1, cx * invCW));
        const ny = Math.max(0, Math.min(1, cy * invCH));
        alphaMult = evaluateEdgeFeather2D(nx, ny, cfg);
      }

      if (alphaMult < 0.999) {
        rgba[p + 3] = Math.round(origAlpha * alphaMult);
        modified = true;
      }
    }
  }

  return modified;
}

export interface BakeSvgaFeatherResult {
  updatedImages: Record<string, Uint8Array>;
  updatedBitmaps?: Record<string, any>;
  bakedCount: number;
}

/**
 * Bakes the Edge Feather transparency directly into all decomposed image layers of an SVGA movie.
 * This ensures transparency is permanently fixed to the design pixels so that moving the design
 * (e.g. upwards in Project Composer) preserves the exact transparency without distortion.
 */
export async function bakeEdgeFeatherIntoSvgaMovie(
  movie: any,
  cfg: EdgeFeatherConfig,
  existingBitmaps?: Record<string, any>
): Promise<BakeSvgaFeatherResult> {
  const canvasW = Math.max(1, Math.round(movie?.w || 300));
  const canvasH = Math.max(1, Math.round(movie?.h || 300));
  const images = movie?.im || {};
  const sprites = movie?.sp || [];

  const updatedImages: Record<string, Uint8Array> = {};
  const updatedBitmaps: Record<string, any> = {};
  let bakedCount = 0;

  for (const [key, rawBytes] of Object.entries(images as Record<string, Uint8Array>)) {
    if (!rawBytes || rawBytes.length < 8) continue;

    // Skip audio files
    const isId3 =
      rawBytes.length >= 3 && rawBytes[0] === 0x49 && rawBytes[1] === 0x44 && rawBytes[2] === 0x33;
    const isMp3Sync =
      rawBytes.length >= 4 &&
      rawBytes[0] === 0xff &&
      rawBytes[1] !== 0xd8 &&
      (rawBytes[1] & 0xe0) === 0xe0;
    if (isId3 || isMp3Sync || /^audio[_-]/i.test(key)) continue;

    // Locate sprite reference frame
    let refFrame: any = null;
    for (const sp of sprites) {
      if (sp.key === key) {
        for (const fr of sp.fr || []) {
          if ((fr.a ?? 1) > 0.01) {
            refFrame = fr;
            break;
          }
        }
        if (refFrame) break;
      }
    }

    // Decode image to ImageData
    let bmp: any = existingBitmaps?.[key] || null;
    if (!bmp && typeof createImageBitmap === 'function') {
      try {
        const mime = rawBytes[0] === 0xff && rawBytes[1] === 0xd8 ? 'image/jpeg' : 'image/png';
        bmp = await createImageBitmap(new Blob([rawBytes as unknown as BlobPart], { type: mime }));
      } catch (_) {}
    }

    if (!bmp || !bmp.width || !bmp.height) continue;

    const imgW = bmp.width;
    const imgH = bmp.height;
    if (typeof document === 'undefined') continue;

    const offCanvas = document.createElement('canvas');
    offCanvas.width = imgW;
    offCanvas.height = imgH;
    const offCtx = offCanvas.getContext('2d', { willReadFrequently: true });
    if (!offCtx) continue;

    offCtx.drawImage(bmp, 0, 0);
    const imgData = offCtx.getImageData(0, 0, imgW, imgH);

    const transform: [number, number, number, number, number, number] =
      refFrame?.t && refFrame.t.length === 6 ? refFrame.t : [1, 0, 0, 1, 0, 0];
    const bounds = {
      x: refFrame?.x || 0,
      y: refFrame?.y || 0,
      w: refFrame?.w > 0 ? refFrame.w : imgW,
      h: refFrame?.h > 0 ? refFrame.h : imgH,
    };

    const modified = applyFeatherToRgbaPixels(
      imgData.data,
      imgW,
      imgH,
      canvasW,
      canvasH,
      transform,
      bounds,
      cfg
    );

    if (modified) {
      offCtx.putImageData(imgData, 0, 0);
      const newPngBytes = await new Promise<Uint8Array>((resolve) => {
        offCanvas.toBlob((blob) => {
          if (!blob) {
            resolve(rawBytes);
            return;
          }
          blob.arrayBuffer().then((ab) => resolve(new Uint8Array(ab)));
        }, 'image/png');
      });

      updatedImages[key] = newPngBytes;
      if (typeof createImageBitmap === 'function') {
        try {
          const newBmp = await createImageBitmap(new Blob([newPngBytes as unknown as BlobPart], { type: 'image/png' }));
          updatedBitmaps[key] = newBmp;
        } catch (_) {}
      }
      bakedCount++;
    }
  }

  return { updatedImages, updatedBitmaps, bakedCount };
}


