import type {
  CanvasToolMode,
  EditorLayer,
  FlameColorStyle,
  FlameEffectConfig,
  FlameEmberStyle,
  FlameMotionMode,
  FlamePath,
  FlameShapeStyle,
  FlashEffectConfig,
  GlitchEffectConfig,
  OtherEffectsConfig,
  Point2D,
} from '../types/svga';
import type { DeformedMeshGrid } from './meshDeformEngine';
import { createDefaultSaberConfig, renderSaberPathWebGL } from './saberShaderEngine';

export type FlamePlacementFilter = 'front' | 'behind' | 'all';

export interface FlameDeformOptions {
  deformedGrid?: DeformedMeshGrid | null;
  waveActive?: boolean;
}

export interface FlamePalette {
  id: FlameColorStyle;
  core: string;
  inner: string;
  mid: string;
  outer: string;
  glow: string;
  ember: string;
  labelAr: string;
  labelZh: string;
  labelEn: string;
}

export const FLAME_PALETTES: Record<Exclude<FlameColorStyle, 'custom'>, FlamePalette> = {
  crimson_gold: {
    id: 'crimson_gold',
    core: '#fffef2',
    inner: '#ffe052',
    mid: '#ff5200',
    outer: '#c40808',
    glow: '#ff1f00',
    ember: '#ff3614',
    labelAr: 'قرمزي وذهبي',
    labelZh: '赤金王焰',
    labelEn: 'Crimson Gold',
  },
  classic: {
    id: 'classic',
    core: '#fffdf2',
    inner: '#ffe46a',
    mid: '#ff8a1e',
    outer: '#e6330a',
    glow: '#ff6a00',
    ember: '#ffd257',
    labelAr: 'نار طبيعية',
    labelZh: '经典火焰',
    labelEn: 'Classic Fire',
  },
  gold: {
    id: 'gold',
    core: '#ffffff',
    inner: '#fff1a6',
    mid: '#f5b82e',
    outer: '#c96f0a',
    glow: '#f59e0b',
    ember: '#fef08a',
    labelAr: 'ذهب ملكي',
    labelZh: '皇家金焰',
    labelEn: 'Royal Gold',
  },
  blue: {
    id: 'blue',
    core: '#f8feff',
    inner: '#8ef6ff',
    mid: '#22a3ff',
    outer: '#1d4ed8',
    glow: '#0ea5e9',
    ember: '#bae6fd',
    labelAr: 'بلازما زرقاء',
    labelZh: '幽蓝冥火',
    labelEn: 'Blue Plasma',
  },
  violet: {
    id: 'violet',
    core: '#fff7ff',
    inner: '#f0abfc',
    mid: '#a855f7',
    outer: '#6d28d9',
    glow: '#9333ea',
    ember: '#f5d0fe',
    labelAr: 'لهب بنفسجي',
    labelZh: '紫魅灵火',
    labelEn: 'Violet Spirit',
  },
  emerald: {
    id: 'emerald',
    core: '#f4fff8',
    inner: '#86efac',
    mid: '#10b981',
    outer: '#047857',
    glow: '#059669',
    ember: '#bbf7d0',
    labelAr: 'لهب أخضر',
    labelZh: '翠绿鬼火',
    labelEn: 'Emerald Fel',
  },
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#ff7700').trim().replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 255,
      parseInt(clean[1] + clean[1], 16) || 120,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  return [
    parseInt(clean.slice(0, 2), 16) || 255,
    parseInt(clean.slice(2, 4), 16) || 120,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

export function resolveFlamePalette(path: Pick<FlamePath, 'colorStyle' | 'customColor'>): FlamePalette {
  if (path.colorStyle !== 'custom') {
    return FLAME_PALETTES[path.colorStyle] ?? FLAME_PALETTES.classic;
  }
  const base = path.customColor || '#ff6d1a';
  return {
    id: 'custom',
    core: mixHex(base, '#ffffff', 0.92),
    inner: mixHex(base, '#fff3a8', 0.56),
    mid: base,
    outer: mixHex(base, '#450a0a', 0.48),
    glow: base,
    ember: mixHex(base, '#fff7cc', 0.65),
    labelAr: 'مخصص',
    labelZh: '自定义',
    labelEn: 'Custom',
  };
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function createDefaultFlamePath(name: string, seed = 101): FlamePath {
  return {
    id: `flame_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    points: [],
    closed: false,
    hidden: false,
    completed: false,
    height: 50,
    width: 80,
    spacing: 26,
    curvatureAdapt: 50,
    pathOffset: 0,
    growthDirection: 0,
    bend: 0,
    turbulence: 34,
    additiveGlow: true,
    glowIntensity: 82,
    heatwaveEnabled: true,
    heatwaveStrength: 6,
    edgeFeather: 50,
    speed: 1.0,
    spread: 35,
    emberDensity: 55,
    colorStyle: 'classic',
    customColor: '#ff6a1a',
    placement: 'front',
    engine: 'saber',
    saber: createDefaultSaberConfig('fire'),
    flameStyle: 'vip_inferno',
    motionMode: 'flicker',
    clarity: 68,
    detachedWisps: 45,
    flickerAmount: 42,
    trailEnabled: false,
    trailSpeed: 1.0,
    trailColor: '#ffe382',
    emberStyle: 'mixed',
    emberSize: 100,
    seed,
  };
}

export interface FlameShapeMeta {
  id: FlameShapeStyle;
  labelAr: string;
  labelZh: string;
  labelEn: string;
}

export const FLAME_SHAPES: FlameShapeMeta[] = [
  { id: 'vip_inferno', labelAr: 'ملكي VIP7', labelZh: '赤金王焰', labelEn: 'VIP7 Inferno' },
  { id: 'liquid_pure', labelAr: 'نار نقية حادة', labelZh: '净透烈焰', labelEn: 'Pure Liquid' },
  { id: 'crimson_embers', labelAr: 'جمر أحمر ناعم', labelZh: '暗红余烬', labelEn: 'Red Embers' },
  { id: 'realistic', labelAr: 'واقعي', labelZh: '写实火焰', labelEn: 'Realistic' },
  { id: 'silk', labelAr: 'حريري ناعم', labelZh: '柔丝微焰', labelEn: 'Silk' },
  { id: 'wisps', labelAr: 'ألسنة رشيقة', labelZh: '灵动火舌', labelEn: 'Wisps' },
  { id: 'stylized', labelAr: 'جرافيك حاد', labelZh: '卡通烈焰', labelEn: 'Stylized' },
  { id: 'aura', labelAr: 'هالة هادئة', labelZh: '柔和光晕', labelEn: 'Aura' },
  { id: 'plasma', labelAr: 'طاقة كهربائية', labelZh: '电浆烈焰', labelEn: 'Plasma' },
];

export const FLAME_MOTION_MODES: Array<{
  id: FlameMotionMode;
  labelAr: string;
  labelZh: string;
  labelEn: string;
}> = [
  { id: 'rise', labelAr: 'صعود', labelZh: '上涌', labelEn: 'Rise' },
  { id: 'flicker', labelAr: 'خفقان', labelZh: '跳动', labelEn: 'Flicker' },
  { id: 'pulse', labelAr: 'نبض', labelZh: '呼吸', labelEn: 'Pulse' },
  { id: 'surge', labelAr: 'موجة', labelZh: '流涌', labelEn: 'Surge' },
  { id: 'swirl', labelAr: 'التفاف', labelZh: '卷动', labelEn: 'Swirl' },
];

export const FLAME_EMBER_STYLES: Array<{
  id: FlameEmberStyle;
  labelAr: string;
  labelZh: string;
  labelEn: string;
}> = [
  { id: 'mixed', labelAr: 'مزيج', labelZh: '混合', labelEn: 'Mixed' },
  { id: 'bokeh', labelAr: 'أحمر ناعم', labelZh: '柔光红点', labelEn: 'Red Bokeh' },
  { id: 'gold_dust', labelAr: 'غبار ذهبي', labelZh: '金尘闪烁', labelEn: 'Gold Dust' },
  { id: 'streaks', labelAr: 'شرر حاد', labelZh: '飞散火花', labelEn: 'Sparks' },
];

export type AutoFlameLayoutId = 'vip7' | 'wings' | 'base' | 'ring' | 'crown' | 'embers_only';

export function buildAutoFlameLayout(
  layoutId: AutoFlameLayoutId,
  labels: {
    leftWing: string;
    rightWing: string;
    base: string;
    ring: string;
    crown: string;
    embers: string;
  },
  baseSeed = 101
): FlamePath[] {
  const mk = (name: string, seedOffset: number, patch: Partial<FlamePath>): FlamePath => {
    const base = createDefaultFlamePath(name, baseSeed + seedOffset * 37);
    return {
      ...base,
      completed: true,
      ...patch,
    };
  };

  if (layoutId === 'vip7') {
    return [
      mk(labels.leftWing, 1, {
        points: [
          { x: 0.15, y: 0.84 },
          { x: 0.08, y: 0.62 },
          { x: 0.07, y: 0.42 },
          { x: 0.15, y: 0.2 },
        ],
        closed: false,
        placement: 'behind',
        engine: 'saber',
        saber: { ...createDefaultSaberConfig('vip_inferno'), windDirection: -24 },
        flameStyle: 'vip_inferno',
        colorStyle: 'crimson_gold',
        height: 82,
        width: 84,
        spacing: 16,
        curvatureAdapt: 0,
        growthDirection: -38,
        bend: -24,
        turbulence: 44,
        spread: 54,
        edgeFeather: 36,
        clarity: 78,
        detachedWisps: 50,
        flickerAmount: 50,
        glowIntensity: 96,
        speed: 1.2,
        motionMode: 'swirl',
        trailEnabled: true,
        trailSpeed: 1.0,
        trailColor: '#ffe382',
        emberStyle: 'mixed',
        emberDensity: 70,
        emberSize: 110,
        heatwaveEnabled: false,
        heatwaveStrength: 0,
        additiveGlow: true,
      }),
      mk(labels.rightWing, 2, {
        points: [
          { x: 0.85, y: 0.84 },
          { x: 0.92, y: 0.62 },
          { x: 0.93, y: 0.42 },
          { x: 0.85, y: 0.2 },
        ],
        closed: false,
        placement: 'behind',
        engine: 'saber',
        saber: { ...createDefaultSaberConfig('vip_inferno'), windDirection: 24 },
        flameStyle: 'vip_inferno',
        colorStyle: 'crimson_gold',
        height: 82,
        width: 84,
        spacing: 16,
        curvatureAdapt: 0,
        growthDirection: 38,
        bend: 24,
        turbulence: 44,
        spread: 54,
        edgeFeather: 36,
        clarity: 78,
        detachedWisps: 50,
        flickerAmount: 50,
        glowIntensity: 96,
        speed: 1.2,
        motionMode: 'swirl',
        trailEnabled: true,
        trailSpeed: 1.0,
        trailColor: '#ffe382',
        emberStyle: 'mixed',
        emberDensity: 70,
        emberSize: 110,
        heatwaveEnabled: false,
        heatwaveStrength: 0,
        additiveGlow: true,
      }),
      mk(labels.base, 3, {
        points: [
          { x: 0.14, y: 0.9 },
          { x: 0.5, y: 0.94 },
          { x: 0.86, y: 0.9 },
        ],
        closed: false,
        placement: 'behind',
        engine: 'saber',
        saber: { ...createDefaultSaberConfig('energy_gold'), flameReach: 44, evolutionSpeed: 2.0 },
        flameStyle: 'vip_inferno',
        colorStyle: 'crimson_gold',
        height: 38,
        width: 92,
        spacing: 18,
        curvatureAdapt: 0,
        growthDirection: 0,
        bend: 0,
        turbulence: 34,
        spread: 46,
        edgeFeather: 42,
        clarity: 76,
        detachedWisps: 30,
        flickerAmount: 42,
        glowIntensity: 92,
        speed: 1.2,
        motionMode: 'pulse',
        trailEnabled: true,
        trailSpeed: 2.0,
        trailColor: '#fff0a8',
        emberStyle: 'gold_dust',
        emberDensity: 75,
        emberSize: 115,
        heatwaveEnabled: false,
        heatwaveStrength: 0,
        additiveGlow: true,
      }),
      mk(labels.embers, 4, {
        points: [
          { x: 0.08, y: 0.86 },
          { x: 0.5, y: 0.82 },
          { x: 0.92, y: 0.86 },
        ],
        closed: false,
        placement: 'front',
        engine: 'classic',
        flameStyle: 'crimson_embers',
        colorStyle: 'crimson_gold',
        height: 115,
        width: 75,
        spacing: 34,
        curvatureAdapt: 0,
        growthDirection: 0,
        bend: 6,
        turbulence: 48,
        spread: 70,
        edgeFeather: 92,
        clarity: 30,
        detachedWisps: 0,
        flickerAmount: 35,
        glowIntensity: 88,
        speed: 0.8,
        motionMode: 'pulse',
        trailEnabled: false,
        emberStyle: 'bokeh',
        emberDensity: 82,
        emberSize: 155,
        heatwaveEnabled: false,
        heatwaveStrength: 0,
        additiveGlow: true,
      }),
    ];
  }

  if (layoutId === 'wings') {
    return [
      mk(labels.leftWing, 1, {
        points: [
          { x: 0.16, y: 0.82 },
          { x: 0.09, y: 0.58 },
          { x: 0.09, y: 0.36 },
          { x: 0.18, y: 0.18 },
        ],
        closed: false,
        placement: 'behind',
        engine: 'saber',
        saber: { ...createDefaultSaberConfig('vip_inferno'), windDirection: -24 },
        flameStyle: 'vip_inferno',
        colorStyle: 'crimson_gold',
        height: 80,
        width: 82,
        spacing: 16,
        curvatureAdapt: 0,
        growthDirection: -38,
        bend: -24,
        turbulence: 44,
        spread: 50,
        edgeFeather: 36,
        clarity: 76,
        detachedWisps: 52,
        flickerAmount: 48,
        glowIntensity: 92,
        speed: 1.2,
        motionMode: 'swirl',
        trailEnabled: true,
        trailSpeed: 1.0,
        trailColor: '#ffe382',
        emberStyle: 'mixed',
        emberDensity: 60,
        emberSize: 110,
        heatwaveEnabled: false,
        heatwaveStrength: 0,
      }),
      mk(labels.rightWing, 2, {
        points: [
          { x: 0.84, y: 0.82 },
          { x: 0.91, y: 0.58 },
          { x: 0.91, y: 0.36 },
          { x: 0.82, y: 0.18 },
        ],
        closed: false,
        placement: 'behind',
        engine: 'saber',
        saber: { ...createDefaultSaberConfig('vip_inferno'), windDirection: 24 },
        flameStyle: 'vip_inferno',
        colorStyle: 'crimson_gold',
        height: 80,
        width: 82,
        spacing: 16,
        curvatureAdapt: 0,
        growthDirection: 38,
        bend: 24,
        turbulence: 44,
        spread: 50,
        edgeFeather: 36,
        clarity: 76,
        detachedWisps: 52,
        flickerAmount: 48,
        glowIntensity: 92,
        speed: 1.2,
        motionMode: 'swirl',
        trailEnabled: true,
        trailSpeed: 1.0,
        trailColor: '#ffe382',
        emberStyle: 'mixed',
        emberDensity: 60,
        emberSize: 110,
        heatwaveEnabled: false,
        heatwaveStrength: 0,
      }),
    ];
  }

  if (layoutId === 'base') {
    return [
      mk(labels.base, 3, {
        points: [
          { x: 0.12, y: 0.9 },
          { x: 0.36, y: 0.93 },
          { x: 0.64, y: 0.93 },
          { x: 0.88, y: 0.9 },
        ],
        closed: false,
        placement: 'front',
        engine: 'saber',
        saber: createDefaultSaberConfig('neon_fire'),
        flameStyle: 'liquid_pure',
        colorStyle: 'classic',
        height: 62,
        width: 86,
        spacing: 18,
        curvatureAdapt: 30,
        growthDirection: 0,
        bend: 0,
        turbulence: 46,
        spread: 48,
        edgeFeather: 22,
        clarity: 88,
        detachedWisps: 76,
        flickerAmount: 52,
        glowIntensity: 94,
        speed: 1.2,
        motionMode: 'flicker',
        trailEnabled: true,
        trailSpeed: 1.5,
        trailColor: '#ffe478',
        emberStyle: 'mixed',
        emberDensity: 68,
        emberSize: 115,
        heatwaveEnabled: true,
        heatwaveStrength: 5,
      }),
    ];
  }

  if (layoutId === 'ring') {
    const pts: Point2D[] = [];
    const count = 16;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 - Math.PI / 2;
      pts.push({
        x: Number((0.5 + Math.cos(a) * 0.42).toFixed(4)),
        y: Number((0.5 + Math.sin(a) * 0.42).toFixed(4)),
      });
    }
    return [
      mk(labels.ring, 5, {
        points: pts,
        closed: true,
        placement: 'behind',
        engine: 'saber',
        saber: createDefaultSaberConfig('vip_inferno'),
        flameStyle: 'vip_inferno',
        colorStyle: 'crimson_gold',
        height: 44,
        width: 88,
        spacing: 22,
        curvatureAdapt: 100,
        growthDirection: 0,
        bend: 18,
        turbulence: 42,
        spread: 44,
        edgeFeather: 34,
        clarity: 76,
        detachedWisps: 50,
        flickerAmount: 45,
        glowIntensity: 92,
        speed: 1.1,
        motionMode: 'surge',
        trailEnabled: true,
        trailSpeed: 1.0,
        trailColor: '#ffe794',
        emberStyle: 'gold_dust',
        emberDensity: 65,
        emberSize: 110,
        heatwaveEnabled: false,
        heatwaveStrength: 0,
      }),
    ];
  }

  if (layoutId === 'crown') {
    return [
      mk(labels.crown, 6, {
        points: [
          { x: 0.14, y: 0.3 },
          { x: 0.3, y: 0.14 },
          { x: 0.5, y: 0.1 },
          { x: 0.7, y: 0.14 },
          { x: 0.86, y: 0.3 },
        ],
        closed: false,
        placement: 'behind',
        engine: 'saber',
        saber: createDefaultSaberConfig('solar'),
        flameStyle: 'vip_inferno',
        colorStyle: 'gold',
        height: 58,
        width: 82,
        spacing: 20,
        curvatureAdapt: 70,
        growthDirection: 0,
        bend: 0,
        turbulence: 38,
        spread: 44,
        edgeFeather: 38,
        clarity: 72,
        detachedWisps: 55,
        flickerAmount: 42,
        glowIntensity: 94,
        speed: 1.0,
        motionMode: 'pulse',
        trailEnabled: true,
        trailSpeed: 1.0,
        trailColor: '#fff2aa',
        emberStyle: 'gold_dust',
        emberDensity: 72,
        emberSize: 105,
        heatwaveEnabled: false,
        heatwaveStrength: 0,
      }),
    ];
  }

  // embers_only (Video 2 crimson glowing blurred embers!)
  return [
    mk(labels.embers, 7, {
      points: [
        { x: 0.08, y: 0.9 },
        { x: 0.36, y: 0.92 },
        { x: 0.64, y: 0.92 },
        { x: 0.92, y: 0.9 },
      ],
      closed: false,
      placement: 'front',
      engine: 'classic',
      flameStyle: 'crimson_embers',
      colorStyle: 'crimson_gold',
      height: 125,
      width: 80,
      spacing: 32,
      curvatureAdapt: 0,
      growthDirection: 0,
      bend: 0,
      turbulence: 52,
      spread: 75,
      edgeFeather: 92,
      clarity: 28,
      detachedWisps: 0,
      flickerAmount: 40,
      glowIntensity: 92,
      speed: 0.8,
      motionMode: 'pulse',
      trailEnabled: false,
      emberStyle: 'bokeh',
      emberDensity: 90,
      emberSize: 175,
      heatwaveEnabled: false,
      heatwaveStrength: 0,
    }),
  ];
}

export interface FlamePreset {
  id: string;
  labelAr: string;
  labelZh: string;
  labelEn: string;
  swatch: [string, string];
  patch: Partial<FlamePath>;
}

export const FLAME_PRESETS: FlamePreset[] = [
  {
    id: 'vip7',
    labelAr: 'VIP7 ملكي',
    labelZh: 'VIP7王焰',
    labelEn: 'VIP7 Royal',
    swatch: ['#ffe46a', '#c40808'],
    patch: {
      flameStyle: 'vip_inferno',
      colorStyle: 'crimson_gold',
      motionMode: 'swirl',
      height: 72,
      width: 84,
      spacing: 18,
      edgeFeather: 34,
      clarity: 76,
      detachedWisps: 62,
      flickerAmount: 52,
      glowIntensity: 94,
      turbulence: 46,
      spread: 50,
      speed: 1.2,
      emberStyle: 'mixed',
      emberDensity: 72,
      emberSize: 115,
      trailEnabled: true,
      trailSpeed: 1.0,
      trailColor: '#ffe382',
      bend: 16,
      heatwaveEnabled: false,
      heatwaveStrength: 0,
      additiveGlow: true,
    },
  },
  {
    id: 'liquid_pure',
    labelAr: 'نار نقية حادة',
    labelZh: '净透液火',
    labelEn: 'Pure Liquid',
    swatch: ['#fff8c4', '#ff5200'],
    patch: {
      flameStyle: 'liquid_pure',
      colorStyle: 'classic',
      motionMode: 'flicker',
      height: 62,
      width: 86,
      spacing: 18,
      edgeFeather: 16,
      clarity: 92,
      detachedWisps: 84,
      flickerAmount: 58,
      glowIntensity: 96,
      turbulence: 48,
      spread: 42,
      speed: 1.2,
      emberStyle: 'mixed',
      emberDensity: 56,
      emberSize: 105,
      trailEnabled: false,
      bend: 10,
      heatwaveEnabled: true,
      heatwaveStrength: 4,
      additiveGlow: true,
    },
  },
  {
    id: 'crimson_bokeh',
    labelAr: 'جمر أحمر ناعم',
    labelZh: '暗红余烬',
    labelEn: 'Red Embers',
    swatch: ['#ff5a36', '#7f0606'],
    patch: {
      flameStyle: 'crimson_embers',
      colorStyle: 'crimson_gold',
      motionMode: 'pulse',
      height: 118,
      width: 80,
      spacing: 32,
      edgeFeather: 92,
      clarity: 28,
      detachedWisps: 0,
      flickerAmount: 36,
      glowIntensity: 90,
      turbulence: 48,
      spread: 75,
      speed: 0.8,
      emberStyle: 'bokeh',
      emberDensity: 90,
      emberSize: 175,
      trailEnabled: false,
      bend: 0,
      heatwaveEnabled: false,
      heatwaveStrength: 0,
      additiveGlow: true,
    },
  },
  {
    id: 'calm',
    labelAr: 'هادئة ناعمة',
    labelZh: '温柔微焰',
    labelEn: 'Calm Silk',
    swatch: ['#ffe9a8', '#e85d22'],
    patch: {
      flameStyle: 'silk',
      colorStyle: 'classic',
      height: 36,
      width: 92,
      spacing: 28,
      edgeFeather: 86,
      glowIntensity: 74,
      turbulence: 18,
      spread: 26,
      speed: 0.6,
      emberDensity: 18,
      bend: 6,
      heatwaveEnabled: false,
      heatwaveStrength: 0,
      additiveGlow: true,
    },
  },
  {
    id: 'aura',
    labelAr: 'هالة فخمة',
    labelZh: '流光金晕',
    labelEn: 'Royal Aura',
    swatch: ['#fff3b0', '#c97a16'],
    patch: {
      flameStyle: 'aura',
      colorStyle: 'gold',
      height: 28,
      width: 112,
      spacing: 32,
      edgeFeather: 94,
      glowIntensity: 80,
      turbulence: 12,
      spread: 40,
      speed: 0.5,
      emberDensity: 10,
      bend: 0,
      heatwaveEnabled: false,
      heatwaveStrength: 0,
      additiveGlow: true,
    },
  },
  {
    id: 'classic',
    labelAr: 'لهب حيوي',
    labelZh: '经典烈焰',
    labelEn: 'Classic Fire',
    swatch: ['#ffe46a', '#e6330a'],
    patch: {
      flameStyle: 'realistic',
      colorStyle: 'classic',
      height: 48,
      width: 82,
      spacing: 22,
      edgeFeather: 58,
      glowIntensity: 84,
      turbulence: 36,
      spread: 36,
      speed: 1.0,
      emberDensity: 45,
      bend: 0,
      heatwaveEnabled: true,
      heatwaveStrength: 4,
      additiveGlow: true,
    },
  },
  {
    id: 'wisps',
    labelAr: 'ألسنة أنيقة',
    labelZh: '飘逸火舌',
    labelEn: 'Tall Wisps',
    swatch: ['#ffd77a', '#d9381e'],
    patch: {
      flameStyle: 'wisps',
      colorStyle: 'classic',
      height: 68,
      width: 70,
      spacing: 20,
      edgeFeather: 46,
      glowIntensity: 86,
      turbulence: 52,
      spread: 28,
      speed: 1.1,
      emberDensity: 55,
      bend: 22,
      heatwaveEnabled: true,
      heatwaveStrength: 5,
      additiveGlow: true,
    },
  },
  {
    id: 'stylized',
    labelAr: 'أنمي جرافيك',
    labelZh: '动漫烈焰',
    labelEn: 'Anime Cel',
    swatch: ['#fff07c', '#ff5400'],
    patch: {
      flameStyle: 'stylized',
      colorStyle: 'classic',
      height: 54,
      width: 86,
      spacing: 24,
      edgeFeather: 20,
      glowIntensity: 90,
      turbulence: 30,
      spread: 32,
      speed: 1.2,
      emberDensity: 35,
      bend: 8,
      heatwaveEnabled: false,
      heatwaveStrength: 0,
      additiveGlow: false,
    },
  },
  {
    id: 'plasma',
    labelAr: 'طاقة زرقاء',
    labelZh: '幽蓝电浆',
    labelEn: 'Blue Plasma',
    swatch: ['#a5f3fc', '#1d4ed8'],
    patch: {
      flameStyle: 'plasma',
      colorStyle: 'blue',
      height: 54,
      width: 76,
      spacing: 18,
      edgeFeather: 48,
      glowIntensity: 92,
      turbulence: 60,
      spread: 42,
      speed: 1.5,
      emberDensity: 65,
      bend: 0,
      heatwaveEnabled: true,
      heatwaveStrength: 4.5,
      additiveGlow: true,
    },
  },
];

export function createDefaultFlashEffect(): FlashEffectConfig {
  return {
    enabled: false,
    mode: 'pulse',
    color: '#fff4c4',
    intensity: 65,
    frequency: 2,
    blendMode: 'screen',
  };
}

export function createDefaultGlitchEffect(): GlitchEffectConfig {
  return {
    enabled: false,
    intensity: 55,
    rgbSplit: 6,
    sliceCount: 8,
    frequency: 2,
    scanlineAlpha: 22,
  };
}

export function createDefaultFlameEffect(): FlameEffectConfig {
  return {
    enabled: false,
    paths: [],
    activePathId: null,
    showGuides: true,
  };
}

export function createDefaultOtherEffects(): OtherEffectsConfig {
  return {
    activeSubTab: 'flame',
    flame: createDefaultFlameEffect(),
    flash: createDefaultFlashEffect(),
    glitch: createDefaultGlitchEffect(),
  };
}

export function cloneOtherEffects(other?: OtherEffectsConfig): OtherEffectsConfig | undefined {
  if (!other) return undefined;
  return {
    activeSubTab: other.activeSubTab,
    flame: {
      ...other.flame,
      paths: other.flame.paths.map((p) => ({
        ...p,
        saber: p.saber ? { ...p.saber } : undefined,
        points: p.points.map((pt) => ({ ...pt })),
      })),
    },
    flash: { ...other.flash },
    glitch: { ...other.glitch },
  };
}

export function hasActiveFlameEffects(
  layer: Pick<EditorLayer, 'other'>,
  placementFilter: FlamePlacementFilter = 'all'
): boolean {
  const flame = layer.other?.flame;
  if (!flame?.enabled) return false;
  return flame.paths.some((p) => {
    if (p.hidden || p.points.length < 2) return false;
    if (placementFilter === 'all') return true;
    const pPlace = p.placement ?? 'front';
    return pPlace === placementFilter;
  });
}

export function hasActiveHeatwave(layer: Pick<EditorLayer, 'other'>): boolean {
  const flame = layer.other?.flame;
  return Boolean(
    flame?.enabled &&
      flame.paths.some(
        (p) => !p.hidden && p.points.length >= 2 && p.heatwaveEnabled && p.heatwaveStrength > 0.2
      )
  );
}

export function hasActiveOtherEffects(layer: Pick<EditorLayer, 'other'>): boolean {
  const other = layer.other;
  if (!other) return false;
  return Boolean(hasActiveFlameEffects(layer) || other.flash.enabled || other.glitch.enabled);
}

export interface SplineSample {
  point: Point2D;
  tangent: Point2D;
  normal: Point2D;
  distance: number;
  t: number;
}

function catmullRomPoint(p0: Point2D, p1: Point2D, p2: Point2D, p3: Point2D, u: number): Point2D {
  const u2 = u * u;
  const u3 = u2 * u;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * u +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * u +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3),
  };
}

/**
 * Generates arc-length-accurate samples along an open or closed Catmull-Rom path in pixel space.
 */
export function buildFlameSplineSamples(
  pointsPx: Point2D[],
  closed: boolean,
  denseStepsPerSeg = 14
): { samples: SplineSample[]; totalLength: number } {
  const n = pointsPx.length;
  if (n < 2) return { samples: [], totalLength: 0 };

  const segCount = closed ? n : n - 1;
  const rawPts: Point2D[] = [];

  for (let s = 0; s < segCount; s++) {
    const p1 = pointsPx[s];
    const p2 = pointsPx[(s + 1) % n];
    const p0 = closed ? pointsPx[(s - 1 + n) % n] : pointsPx[Math.max(0, s - 1)];
    const p3 = closed ? pointsPx[(s + 2) % n] : pointsPx[Math.min(n - 1, s + 2)];
    const steps = s === segCount - 1 && !closed ? denseStepsPerSeg : denseStepsPerSeg;
    for (let i = 0; i < steps; i++) {
      rawPts.push(catmullRomPoint(p0, p1, p2, p3, i / steps));
    }
  }
  if (!closed) {
    rawPts.push({ ...pointsPx[n - 1] });
  } else {
    rawPts.push({ ...rawPts[0] });
  }

  let totalLength = 0;
  const cumLens: number[] = [0];
  for (let i = 1; i < rawPts.length; i++) {
    totalLength += Math.hypot(rawPts[i].x - rawPts[i - 1].x, rawPts[i].y - rawPts[i - 1].y);
    cumLens.push(totalLength);
  }
  if (totalLength < 0.5) return { samples: [], totalLength: 0 };

  const samples: SplineSample[] = rawPts.map((pt, i) => {
    const prev = rawPts[Math.max(0, i - 1)];
    const next = rawPts[Math.min(rawPts.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    // Choose upward-biased outward normal when curve is mostly horizontal
    let nx = -ty;
    let ny = tx;
    if (ny > 0 && !closed) {
      nx = -nx;
      ny = -ny;
    }
    return {
      point: pt,
      tangent: { x: tx, y: ty },
      normal: { x: nx, y: ny },
      distance: cumLens[i],
      t: cumLens[i] / totalLength,
    };
  });

  return { samples, totalLength };
}

function interpolateSplineAtDist(samples: SplineSample[], dist: number): SplineSample {
  if (samples.length === 0) {
    return {
      point: { x: 0, y: 0 },
      tangent: { x: 1, y: 0 },
      normal: { x: 0, y: -1 },
      distance: 0,
      t: 0,
    };
  }
  if (dist <= 0) return samples[0];
  const last = samples[samples.length - 1];
  if (dist >= last.distance) return last;

  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].distance <= dist) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(0.0001, b.distance - a.distance);
  const u = (dist - a.distance) / span;
  const tx = a.tangent.x + (b.tangent.x - a.tangent.x) * u;
  const ty = a.tangent.y + (b.tangent.y - a.tangent.y) * u;
  const tLen = Math.hypot(tx, ty) || 1;
  const nx = a.normal.x + (b.normal.x - a.normal.x) * u;
  const ny = a.normal.y + (b.normal.y - a.normal.y) * u;
  const nLen = Math.hypot(nx, ny) || 1;
  return {
    point: {
      x: a.point.x + (b.point.x - a.point.x) * u,
      y: a.point.y + (b.point.y - a.point.y) * u,
    },
    tangent: { x: tx / tLen, y: ty / tLen },
    normal: { x: nx / nLen, y: ny / nLen },
    distance: dist,
    t: a.t + (b.t - a.t) * u,
  };
}

// ---------------------------------------------------------------------------
// VOLUMETRIC PERIODIC FBM FIRE ENGINE (cinematic VFX, 100% seamless looping)
// ---------------------------------------------------------------------------

const NOISE_TILE = 256;
const NOISE_MASK = NOISE_TILE - 1;
let cachedNoiseTile: Float32Array | null = null;
let cachedSimCanvas: HTMLCanvasElement | null = null;
let cachedSimCtx: CanvasRenderingContext2D | null = null;
let cachedSimImageData: ImageData | null = null;
let cachedVecCanvas: HTMLCanvasElement | null = null;
let cachedVecCtx: CanvasRenderingContext2D | null = null;
const lutCache = new Map<string, Uint8ClampedArray>();

function tileHash(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  const n = Math.sin(px * 127.1 + py * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function periodicValueNoise(x: number, y: number, periodX: number, periodY: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);

  const px0 = ((xi % periodX) + periodX) % periodX;
  const px1 = ((xi + 1) % periodX + periodX) % periodX;
  const py0 = ((yi % periodY) + periodY) % periodY;
  const py1 = ((yi + 1) % periodY + periodY) % periodY;

  const h = (px: number, py: number) => {
    const n = Math.sin(px * 127.1 + py * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  };

  const a = h(px0, py0);
  const b = h(px1, py0);
  const c = h(px0, py1);
  const d = h(px1, py1);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/**
 * Generates a high-resolution 256×256 seamlessly tileable anisotropic multi-octave flame noise field
 * (taller vertical stretch for sleek organic rising fire plumes instead of square blobs).
 */
function getNoiseTile(): Float32Array {
  if (cachedNoiseTile) return cachedNoiseTile;
  const field = new Float32Array(NOISE_TILE * NOISE_TILE);
  let minV = Infinity;
  let maxV = -Infinity;

  for (let y = 0; y < NOISE_TILE; y++) {
    const ny = y / NOISE_TILE;
    for (let x = 0; x < NOISE_TILE; x++) {
      const nx = x / NOISE_TILE;
      // Anisotropic periods (taller along Y) -> sleek sweeping vertical tongues!
      const val =
        periodicValueNoise(nx * 6, ny * 3, 6, 3, 1.7) * 0.48 +
        periodicValueNoise(nx * 12, ny * 6, 12, 6, 13.3) * 0.28 +
        periodicValueNoise(nx * 24, ny * 12, 24, 12, 29.1) * 0.16 +
        periodicValueNoise(nx * 48, ny * 24, 48, 24, 53.9) * 0.08;
      field[y * NOISE_TILE + x] = val;
      if (val < minV) minV = val;
      if (val > maxV) maxV = val;
    }
  }
  const span = Math.max(0.0001, maxV - minV);
  for (let i = 0; i < field.length; i++) {
    field[i] = (field[i] - minV) / span;
  }
  cachedNoiseTile = field;
  return field;
}

function getVectorSurface(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  try {
    if (!cachedVecCanvas) {
      cachedVecCanvas = document.createElement('canvas');
    }
    if (cachedVecCanvas.width !== w || cachedVecCanvas.height !== h) {
      cachedVecCanvas.width = w;
      cachedVecCanvas.height = h;
      cachedVecCtx = null;
    }
    if (!cachedVecCtx) {
      cachedVecCtx = cachedVecCanvas.getContext('2d');
      if (!cachedVecCtx) return null;
    }
    cachedVecCtx.clearRect(0, 0, w, h);
    return { canvas: cachedVecCanvas, ctx: cachedVecCtx };
  } catch {
    return null;
  }
}

function sampleTileBilinear(tile: Float32Array, u: number, v: number): number {
  const x = u * NOISE_TILE;
  const y = v * NOISE_TILE;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const x0 = xi & NOISE_MASK;
  const x1 = (xi + 1) & NOISE_MASK;
  const y0 = (yi & NOISE_MASK) * NOISE_TILE;
  const y1 = ((yi + 1) & NOISE_MASK) * NOISE_TILE;

  const a = tile[y0 + x0];
  const b = tile[y0 + x1];
  const c = tile[y1 + x0];
  const d = tile[y1 + x1];

  return (a + (b - a) * xf) * (1 - yf) + (c + (d - c) * xf) * yf;
}

/**
 * Builds a 256-entry RGBA blackbody fire gradient LUT per palette & feather/additive setting.
 */
function getFlameColorLUT(
  palette: FlamePalette,
  additive: boolean,
  featherFactor: number,
  flameStyle: FlameShapeStyle = 'realistic',
  clarityFactor = 0.65
): Uint8ClampedArray {
  const key = `${palette.id}|${palette.mid}|${additive ? 1 : 0}|${Math.round(featherFactor * 10)}|${flameStyle}|${Math.round(clarityFactor * 10)}`;
  const existing = lutCache.get(key);
  if (existing) return existing;

  const lut = new Uint8ClampedArray(256 * 4);
  const [cr, cg, cb] = hexToRgb(palette.core);
  const [ir, ig, ib] = hexToRgb(palette.inner);
  const [mr, mg, mb] = hexToRgb(palette.mid);
  const [or, og, ob] = hexToRgb(palette.outer);
  // Deep smoky crimson-ember fringe for realistic physical flame falloff
  const sr = Math.round(or * 0.42);
  const sg = Math.round(og * 0.14);
  const sb = Math.round(ob * 0.1);

  const smooth = (t: number) => t * t * (3 - 2 * t);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const alphaExp =
    flameStyle === 'silk' || flameStyle === 'aura'
      ? 1.15 + featherFactor * 0.75
      : flameStyle === 'liquid_pure'
      ? 0.35 + (1 - clarityFactor) * 0.55
      : 0.55 + featherFactor * 0.75;

  for (let i = 0; i < 256; i++) {
    const h = i / 255;
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;

    if (flameStyle === 'crimson_embers') {
      // Soft atmospheric deep-crimson aura so Video 2 bokeh embers pop cleanly
      if (h < 0.12) {
        r = sr; g = sg; b = sb; a = 0;
      } else {
        const t = smooth((h - 0.12) / 0.88);
        r = lerp(sr, or, Math.min(1, t * 1.1));
        g = lerp(sg, og * 0.8, t);
        b = lerp(sb, ob * 0.6, t);
        a = Math.pow(t, 1.55) * 0.32;
      }
    } else if (flameStyle === 'liquid_pure') {
      // Exact Video 3 look: razor-pure incandescent blackbody fire licks!
      const cut = 0.08 + clarityFactor * 0.12;
      const edgeBand = 0.045 + (1 - clarityFactor) * 0.085;
      if (h < cut) {
        r = or; g = og; b = ob; a = 0;
      } else if (h < cut + edgeBand) {
        const t = smooth((h - cut) / edgeBand);
        r = lerp(or * 0.88, or, t);
        g = lerp(og * 0.5, og, t);
        b = lerp(ob * 0.35, ob, t);
        a = Math.pow(t, alphaExp) * 0.96;
      } else if (h < 0.52) {
        const t = smooth((h - (cut + edgeBand)) / Math.max(0.05, 0.52 - (cut + edgeBand)));
        r = lerp(or, mr, t);
        g = lerp(og, mg, t);
        b = lerp(ob, mb, t);
        a = lerp(0.96, 1.0, t);
      } else if (h < 0.78) {
        const t = smooth((h - 0.52) / 0.26);
        r = lerp(mr, ir, t);
        g = lerp(mg, ig, t);
        b = lerp(mb, ib, t);
        a = 1.0;
      } else {
        const t = smooth((h - 0.78) / 0.22);
        r = lerp(ir, cr, t);
        g = lerp(ig, cg, t);
        b = lerp(ib, cb, t);
        a = 1.0;
      }
    } else if (flameStyle === 'vip_inferno') {
      // Exact Video 1 (VIP7) look: rich crimson outer glow halo -> fiery orange silk -> bright gold -> white-gold core!
      if (h < 0.03) {
        r = sr; g = sg; b = sb; a = 0;
      } else if (h < 0.28) {
        const t = smooth((h - 0.03) / 0.25);
        r = lerp(sr, or, t);
        g = lerp(sg, og, t);
        b = lerp(sb, ob, t);
        a = Math.pow(t, 0.72 + (1 - clarityFactor) * 0.5) * 0.88;
      } else if (h < 0.56) {
        const t = smooth((h - 0.28) / 0.28);
        r = lerp(or, mr, t);
        g = lerp(og, mg, t);
        b = lerp(ob, mb, t);
        a = lerp(0.88, 0.99, t);
      } else if (h < 0.8) {
        const t = smooth((h - 0.56) / 0.24);
        r = lerp(mr, ir, t);
        g = lerp(mg, ig, t);
        b = lerp(mb, ib, t);
        a = 1.0;
      } else {
        const t = smooth((h - 0.8) / 0.2);
        r = lerp(ir, cr, t);
        g = lerp(ig, cg, t);
        b = lerp(ib, cb, t);
        a = 1.0;
      }
    } else if (flameStyle === 'stylized') {
      // Crisp cel-shaded anime / graphic VFX fire bands
      if (h < 0.16) {
        r = sr; g = sg; b = sb; a = 0;
      } else if (h < 0.34) {
        const edge = smooth((h - 0.16) / 0.06);
        r = or; g = og; b = ob; a = Math.min(1, edge * 0.96);
      } else if (h < 0.62) {
        const edge = smooth((h - 0.34) / 0.05);
        r = lerp(or, mr, edge); g = lerp(og, mg, edge); b = lerp(ob, mb, edge); a = 0.98;
      } else if (h < 0.84) {
        const edge = smooth((h - 0.62) / 0.05);
        r = lerp(mr, ir, edge); g = lerp(mg, ig, edge); b = lerp(mb, ib, edge); a = 1.0;
      } else {
        const edge = smooth((h - 0.84) / 0.05);
        r = lerp(ir, cr, edge); g = lerp(ig, cg, edge); b = lerp(ib, cb, edge); a = 1.0;
      }
    } else if (h < 0.04) {
      r = sr;
      g = sg;
      b = sb;
      a = 0;
    } else if (h < 0.24) {
      const t = smooth((h - 0.04) / 0.2);
      r = lerp(sr, or, t);
      g = lerp(sg, og, t);
      b = lerp(sb, ob, t);
      const maxA = flameStyle === 'aura' ? 0.56 : flameStyle === 'silk' ? 0.64 : additive ? 0.72 : 0.88;
      a = Math.pow(t, alphaExp) * maxA;
    } else if (h < 0.52) {
      const t = smooth((h - 0.24) / 0.28);
      r = lerp(or, mr, t);
      g = lerp(og, mg, t);
      b = lerp(ob, mb, t);
      const loA = flameStyle === 'aura' ? 0.56 : flameStyle === 'silk' ? 0.64 : additive ? 0.72 : 0.88;
      const hiA = flameStyle === 'aura' ? 0.84 : flameStyle === 'silk' ? 0.9 : 0.96;
      a = lerp(loA, hiA, t);
    } else if (h < 0.78) {
      const t = smooth((h - 0.52) / 0.26);
      r = lerp(mr, ir, t);
      g = lerp(mg, ig, t);
      b = lerp(mb, ib, t);
      a = lerp(flameStyle === 'aura' ? 0.84 : 0.96, 1.0, t);
    } else {
      const t = smooth((h - 0.78) / 0.22);
      r = lerp(ir, cr, t);
      g = lerp(ig, cg, t);
      b = lerp(ib, cb, t);
      a = 1.0;
    }

    // Subtle edge lift for non-additive mode so fire stays vivid over bright/white backgrounds
    if (!additive && flameStyle !== 'stylized' && flameStyle !== 'crimson_embers' && h >= 0.04 && h < 0.35) {
      const boost = 1 - (h - 0.04) / 0.31;
      a = Math.min(1, a + boost * 0.14);
    }

    const idx = i * 4;
    lut[idx] = Math.max(0, Math.min(255, Math.round(r)));
    lut[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
    lut[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
    lut[idx + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
  }

  if (lutCache.size > 48) lutCache.clear();
  lutCache.set(key, lut);
  return lut;
}

function getSimSurface(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imageData: ImageData;
} | null {
  if (typeof document === 'undefined') return null;
  try {
    if (!cachedSimCanvas) {
      cachedSimCanvas = document.createElement('canvas');
    }
    if (cachedSimCanvas.width !== w || cachedSimCanvas.height !== h) {
      cachedSimCanvas.width = w;
      cachedSimCanvas.height = h;
      cachedSimCtx = null;
      cachedSimImageData = null;
    }
    if (!cachedSimCtx) {
      cachedSimCtx = cachedSimCanvas.getContext('2d');
      if (!cachedSimCtx || typeof cachedSimCtx.createImageData !== 'function') return null;
    }
    if (!cachedSimImageData || cachedSimImageData.width !== w || cachedSimImageData.height !== h) {
      cachedSimImageData = cachedSimCtx.createImageData(w, h);
    }
    return { canvas: cachedSimCanvas, ctx: cachedSimCtx, imageData: cachedSimImageData };
  } catch {
    return null;
  }
}

/**
 * Bilinearly remaps a layer-local pixel coordinate through an active DeformedMeshGrid
 * (2D skeleton / hair-flow) so flame contours bend and dance in pixel lockstep with artwork.
 */
function sampleDeformedGridPoint(
  grid: DeformedMeshGrid,
  x: number,
  y: number,
  layerWidth: number,
  layerHeight: number
): Point2D {
  const gx = Math.max(0, Math.min(grid.cols - 0.0001, (x / Math.max(1, layerWidth)) * grid.cols));
  const gy = Math.max(0, Math.min(grid.rows - 0.0001, (y / Math.max(1, layerHeight)) * grid.rows));
  const c0 = Math.floor(gx);
  const r0 = Math.floor(gy);
  const c1 = Math.min(grid.cols, c0 + 1);
  const r1 = Math.min(grid.rows, r0 + 1);
  const fx = gx - c0;
  const fy = gy - r0;
  const stride = grid.cols + 1;

  const i00 = r0 * stride + c0;
  const i10 = r0 * stride + c1;
  const i01 = r1 * stride + c0;
  const i11 = r1 * stride + c1;

  const topX = grid.xs[i00] + (grid.xs[i10] - grid.xs[i00]) * fx;
  const botX = grid.xs[i01] + (grid.xs[i11] - grid.xs[i01]) * fx;
  const topY = grid.ys[i00] + (grid.ys[i10] - grid.ys[i00]) * fx;
  const botY = grid.ys[i01] + (grid.ys[i11] - grid.ys[i01]) * fx;

  return {
    x: topX + (botX - topX) * fy,
    y: topY + (botY - topY) * fy,
  };
}

/**
 * Remaps normalized flame path points into deformed layer-local pixel coordinates,
 * matching skeleton/hair-flow mesh deformation and displacement wave exactly.
 */
export function remapFlamePoints(
  points: Point2D[],
  layer: EditorLayer,
  timeSec: number,
  durationSec: number,
  deformOpts?: FlameDeformOptions
): Point2D[] {
  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const grid = deformOpts?.deformedGrid;
  const waveActive = Boolean(deformOpts?.waveActive && !grid);
  const waveCycles = waveActive
    ? Math.max(1, Math.round(safeDur * Math.max(0.2, layer.displacement.speed) * 0.5))
    : 1;

  return points.map((pt) => {
    const px = pt.x * layer.width;
    const py = pt.y * layer.height;
    if (grid) {
      return sampleDeformedGridPoint(grid, px, py, layer.width, layer.height);
    }
    if (waveActive) {
      const waveOffset =
        Math.sin(
          (py / Math.max(1, layer.height)) * Math.PI * 2 * layer.displacement.frequency -
            loopProgress * Math.PI * 2 * waveCycles
        ) * layer.displacement.amplitude;
      return { x: px + waveOffset, y: py };
    }
    return { x: px, y: py };
  });
}

function rasterizeHeatTriangle(
  heatBuf: Float32Array,
  simW: number,
  simH: number,
  x0: number,
  y0: number,
  u0: number,
  v0: number,
  fade0: number,
  x1: number,
  y1: number,
  u1: number,
  v1: number,
  fade1: number,
  x2: number,
  y2: number,
  u2: number,
  v2: number,
  fade2: number,
  tile: Float32Array,
  flow1: number,
  flow2: number,
  seedOffU: number,
  seedOffV: number,
  freqU: number,
  turbFactor: number,
  featherFactor: number,
  spreadFactor: number,
  heightBoost: number,
  phaseBase: number,
  closed: boolean,
  flameStyle: FlameShapeStyle = 'realistic',
  clarityFactor = 0.65,
  flickerFactor = 0.42,
  motionMode: FlameMotionMode = 'flicker'
) {
  const denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  if (Math.abs(denom) < 0.0001) return;
  const invDenom = 1 / denom;

  const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
  const maxX = Math.min(simW - 1, Math.ceil(Math.max(x0, x1, x2)));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
  const maxY = Math.min(simH - 1, Math.ceil(Math.max(y0, y1, y2)));
  if (minX > maxX || minY > maxY) return;

  const styleWarpScale =
    flameStyle === 'silk'
      ? 0.42
      : flameStyle === 'aura'
      ? 0.25
      : flameStyle === 'crimson_embers'
      ? 0.2
      : flameStyle === 'vip_inferno'
      ? 1.18
      : flameStyle === 'liquid_pure'
      ? 1.28
      : flameStyle === 'wisps'
      ? 1.32
      : flameStyle === 'plasma'
      ? 1.45
      : flameStyle === 'stylized'
      ? 0.72
      : 1.0;

  const warpAmtU = ((0.34 + turbFactor * 0.56) * styleWarpScale) / Math.max(0.65, freqU * 0.55);
  const warpAmtV = (0.22 + turbFactor * 0.36) * styleWarpScale;
  const sharpness =
    flameStyle === 'silk' || flameStyle === 'aura'
      ? 1.02 + (1 - featherFactor) * 0.32
      : flameStyle === 'stylized' || flameStyle === 'liquid_pure'
      ? Math.max(0.75, 1.05 - clarityFactor * 0.22)
      : flameStyle === 'vip_inferno'
      ? 1.18 - clarityFactor * 0.34
      : 1.48 - featherFactor * 0.72;
  const baseThresholdShift = (1 - heightBoost) * 0.22;
  const tau = Math.PI * 2;
  const edgeEps = -0.025; // slight overlap prevents hairline gaps between adjacent ribbon quads

  for (let py = minY; py <= maxY; py++) {
    const cy = py + 0.5;
    const rowOff = py * simW;
    for (let px = minX; px <= maxX; px++) {
      const cx = px + 0.5;
      const w0 = ((y1 - y2) * (cx - x2) + (x2 - x1) * (cy - y2)) * invDenom;
      if (w0 < edgeEps) continue;
      const w1 = ((y2 - y0) * (cx - x2) + (x0 - x2) * (cy - y2)) * invDenom;
      if (w1 < edgeEps) continue;
      const w2 = 1 - w0 - w1;
      if (w2 < edgeEps) continue;

      const u = u0 * w0 + u1 * w1 + u2 * w2;
      const v = v0 * w0 + v1 * w1 + v2 * w2; // -0.15 .. 1.0 (0 = contour base, 1 = tip)
      const endFade = closed ? 1.0 : Math.max(0, Math.min(1, fade0 * w0 + fade1 * w1 + fade2 * w2));
      if (endFade <= 0.01) continue;

      const vClamped = Math.max(0, Math.min(1.15, v));
      const vGrowth = Math.pow(vClamped, 0.78);
      const baseHold = v < 0 ? Math.max(0, 1 + v / 0.15) : 1.0;

      // Gentle upward-advected domain warp — 100% periodic along tile Y!
      const nW1 = sampleTileBilinear(
        tile,
        u * 0.55 + seedOffU,
        vClamped * 0.52 - flow1 + seedOffV
      );
      const nW2 = sampleTileBilinear(
        tile,
        u * 1.1 + seedOffU + 0.37,
        vClamped * 0.85 - flow2 + seedOffV + 0.61
      );

      const swirlAdd =
        motionMode === 'swirl'
          ? Math.sin(vClamped * tau * 0.9 - phaseBase) * 0.24 * vGrowth
          : 0;
      const wu =
        u +
        swirlAdd +
        (nW1 - 0.5) * warpAmtU * (0.28 + vGrowth * 0.95) +
        (nW2 - 0.5) * warpAmtU * 0.38 * vGrowth;
      const wv = vClamped + (nW2 - 0.5) * warpAmtV * vGrowth;

      // Motion-mode energy modulation (100% seamless over loop!)
      const uWave = u * tau * Math.max(1, Math.round(freqU * 0.6));
      let flicker = 1;
      if (motionMode === 'flicker') {
        flicker =
          1 -
          flickerFactor * 0.18 +
          flickerFactor *
            (0.14 * Math.sin(phaseBase * 2 + uWave) +
              0.08 * Math.cos(phaseBase * 3 - uWave * 1.7));
      } else if (motionMode === 'pulse') {
        flicker = 1 - flickerFactor * 0.22 + flickerFactor * 0.3 * (0.5 + 0.5 * Math.sin(phaseBase));
      } else if (motionMode === 'surge') {
        const surgeBand = 0.5 + 0.5 * Math.sin(uWave - phaseBase * 1.0);
        flicker = 0.72 + (0.28 + flickerFactor * 0.34) * Math.pow(surgeBand, 1.5);
      } else {
        flicker = 0.94 + flickerFactor * 0.12 * Math.sin(phaseBase + uWave);
      }

      // Shape-specific fire field synthesis!
      let rawHeat = 0;

      if (flameStyle === 'vip_inferno') {
        // Video 1 (VIP7) look: sweeping silky crimson tongues with incandescent golden ridge filaments!
        const nSilk = sampleTileBilinear(tile, wu * freqU * 0.95 + seedOffU, wv * 0.5 - flow1 + seedOffV);
        const nStreak = sampleTileBilinear(
          tile,
          wu * freqU * 2.15 + seedOffU + 0.23,
          wv * 0.88 - flow2 + seedOffV + 0.41
        );
        const ridge = 1 - Math.abs(nStreak * 2 - 1);
        const filament = Math.pow(Math.max(0, ridge), 1.9);
        const tongue = Math.pow(Math.max(0, nSilk * 0.62 + filament * 0.56), 1.12);
        const vFade = v < 0 ? baseHold * 0.96 : Math.max(0, 1 - Math.pow(vClamped, 0.96));
        rawHeat =
          (vFade * (0.34 + tongue * 1.24) + filament * (1 - vClamped) * 0.24 - vClamped * 0.08) *
          flicker *
          baseHold *
          endFade;
      } else if (flameStyle === 'liquid_pure') {
        // Video 3 look: razor-sharp organic S-curved liquid fire licks with white-hot pure centers!
        const nA = sampleTileBilinear(tile, wu * freqU * 1.08 + seedOffU, wv * 0.58 - flow1 + seedOffV);
        const nB = sampleTileBilinear(
          tile,
          wu * freqU * 2.05 + seedOffU + 0.31,
          wv * 1.02 - flow2 + seedOffV + 0.59
        );
        const lobe = Math.pow(Math.max(0, nA * 0.66 + nB * 0.34), 1.18);
        const vFade = v < 0 ? baseHold * 0.98 : Math.max(0, 1 - Math.pow(vClamped, 0.86));
        const pureBody = vFade * (0.36 + lobe * 1.38) - vClamped * (0.16 + baseThresholdShift * 0.6);
        rawHeat = pureBody * flicker * baseHold * endFade;
      } else if (flameStyle === 'crimson_embers') {
        // Video 2 look: whisper-soft dark crimson heat bed so glowing blurred red embers shine cleanly
        const nAmb = sampleTileBilinear(tile, u * freqU * 0.5 + seedOffU, vClamped * 0.34 - flow1 + seedOffV);
        const vFade = v < 0 ? baseHold * 0.6 : Math.exp(-vClamped * 2.6);
        rawHeat = vFade * (0.38 + nAmb * 0.35) * flicker * baseHold * endFade;
      } else if (flameStyle === 'silk') {
        // Ultra-calm, velvety, smooth laminar ribbon fire with gentle scalloped crests
        const nSilk = sampleTileBilinear(tile, wu * freqU * 0.72 + seedOffU, wv * 0.44 - flow1 + seedOffV);
        const wave = 0.5 + 0.5 * Math.sin(wu * tau * Math.max(1, Math.round(freqU * 0.8)) + phaseBase);
        const softCrest = nSilk * 0.68 + wave * 0.32;
        const vFade = v < 0 ? baseHold * 0.92 : Math.pow(Math.max(0, 1 - vClamped), 1.32);
        rawHeat = (vFade * (0.68 + softCrest * 0.76) - vClamped * 0.08) * flicker * baseHold * endFade;
      } else if (flameStyle === 'aura') {
        // Dreamy smooth radiant halo wrapping evenly along edges
        const nGlow = sampleTileBilinear(tile, u * freqU * 0.55 + seedOffU, vClamped * 0.38 - flow1 + seedOffV);
        const breathe = 0.88 + 0.12 * Math.sin(phaseBase + u * tau * 0.5);
        const vFade = v < 0 ? baseHold * 0.88 : Math.exp(-vClamped * 2.15) * (1 - vClamped * 0.32);
        rawHeat = vFade * (0.76 + nGlow * 0.42) * breathe * baseHold * endFade;
      } else if (flameStyle === 'wisps') {
        // Tall slender curling flame tongues carved cleanly with dramatic dark gaps
        const nMain = sampleTileBilinear(tile, wu * freqU * 1.18 + seedOffU, wv * 0.72 - flow1 + seedOffV);
        const nFine = sampleTileBilinear(tile, wu * freqU * 2.2 + seedOffU + 0.19, wv * 1.28 - flow2 + seedOffV + 0.43);
        const plume = Math.pow(Math.max(0, nMain * 0.64 + nFine * 0.36), 1.52);
        const vFade = v < 0 ? baseHold * 0.94 : Math.max(0, 1 - Math.pow(vClamped, 0.94));
        rawHeat = (vFade * (0.28 + plume * 1.52) - vClamped * (0.14 + baseThresholdShift)) * flicker * baseHold * endFade;
      } else if (flameStyle === 'stylized') {
        // Crisp bold anime / graphic flame peaks
        const nMain = sampleTileBilinear(tile, wu * freqU * 0.95 + seedOffU, wv * 0.62 - flow1 + seedOffV);
        const wave = 0.5 + 0.5 * Math.sin(wu * tau * freqU + Math.sin(phaseBase + vClamped * 2.4) * 0.45);
        const body = nMain * 0.58 + wave * 0.42;
        const vFade = v < 0 ? baseHold * 0.98 : Math.max(0, 1 - Math.pow(vClamped, 0.84));
        rawHeat = (vFade * (0.48 + body * 1.04) - vClamped * 0.1) * baseHold * endFade;
      } else if (flameStyle === 'plasma') {
        // Electric crackling ridged plasma-fire tendrils
        const nA = sampleTileBilinear(tile, wu * freqU * 1.25 + seedOffU, wv * 0.78 - flow1 + seedOffV);
        const nB = sampleTileBilinear(tile, wu * freqU * 2.4 + seedOffU + 0.27, wv * 1.45 - flow2 + seedOffV + 0.53);
        const ridgeA = 1 - Math.abs(nA * 2 - 1);
        const ridgeB = 1 - Math.abs(nB * 2 - 1);
        const arc = Math.pow(ridgeA, 2.2) * 0.68 + Math.pow(ridgeB, 2.6) * 0.52;
        const vFade = v < 0 ? baseHold * 0.96 : Math.max(0, 1 - Math.pow(vClamped, 0.9));
        rawHeat = (vFade * (0.34 + arc * 1.18) - vClamped * 0.08) * flicker * baseHold * endFade;
      } else {
        // Default: Realistic volumetric billowing blackbody fire
        const nMain = sampleTileBilinear(
          tile,
          wu * freqU + seedOffU,
          wv * 0.66 - flow1 + seedOffV
        );
        const nFine = sampleTileBilinear(
          tile,
          wu * freqU * 2.0 + seedOffU + 0.19,
          wv * 1.18 - flow2 + seedOffV + 0.43
        );
        const nBreak = sampleTileBilinear(
          tile,
          wu * freqU * 3.0 + seedOffU + 0.73,
          wv * 1.65 - flow2 * 2 + seedOffV + 0.11
        );
        const plume = nMain * 0.62 + nFine * 0.27 + nBreak * 0.11;
        const ridged = Math.pow(Math.max(0, plume), 0.92 + (1 - spreadFactor) * 0.22);
        const vFade = v < 0 ? baseHold * 0.94 : Math.max(0, 1 - Math.pow(vClamped, 0.86));
        rawHeat =
          (vFade * (0.42 + ridged * 1.12) - vClamped * (0.14 + baseThresholdShift)) *
          flicker *
          baseHold *
          endFade;
      }

      if (rawHeat <= 0.015) continue;

      // Sharpen edges slightly while preserving rich hot core gradient
      const normalized = Math.max(0, Math.min(1, Math.pow(rawHeat, sharpness)));
      const idx = rowOff + px;
      if (normalized > heatBuf[idx]) {
        heatBuf[idx] = normalized;
      }
    }
  }
}

/**
 * Builds a closed organic S-curved flame tongue polygon using smooth mid-point quadratic Beziers.
 */
function traceSmoothFlameTongue(
  targetCtx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  dirX: number,
  dirY: number,
  reach: number,
  halfWidth: number,
  bendPx: number,
  phaseBase: number,
  tonguePhase: number,
  turbFactor: number,
  motionMode: FlameMotionMode,
  widthMul = 1,
  heightMul = 1,
  tipOffset = 0
) {
  const perpX = -dirY;
  const perpY = dirX;
  const effReach = reach * heightMul;
  const effHalfW = halfWidth * widthMul;
  const steps = 11;
  const tau = Math.PI * 2;

  const leftPts: Point2D[] = [];
  const rightPts: Point2D[] = [];

  for (let sIdx = 0; sIdx <= steps; sIdx++) {
    const s = sIdx / steps;
    const waveBoost =
      motionMode === 'swirl' ? 1.38 : motionMode === 'surge' ? 1.2 : motionMode === 'flicker' ? 1.08 : 0.85;
    const w1 = Math.sin(s * 5.2 - phaseBase + tonguePhase);
    const w2 = Math.sin(s * 9.4 - phaseBase * 2 + tonguePhase * 1.7);
    const lat =
      (w1 * 0.34 + w2 * 0.14) *
        effHalfW *
        waveBoost *
        (0.2 + Math.pow(s, 0.72) * 1.1) *
        (0.45 + turbFactor * 0.85) +
      bendPx * Math.pow(s, 1.55) * heightMul +
      tipOffset * s;

    // Waist pinch travels upward smoothly, giving organic liquid flame hourglass silhouette
    const pinch =
      1 -
      0.24 * (0.5 + 0.5 * Math.sin(s * 6.4 - phaseBase + tonguePhase * 2.1)) * Math.sin(s * Math.PI);
    const bell =
      s < 0.22 ? 0.72 + (s / 0.22) * 0.34 : 1.06 * Math.pow(Math.max(0, 1 - (s - 0.22) / 0.78), 0.76);
    const hw = Math.max(0.2, effHalfW * bell * pinch);

    const cx = bx + dirX * (effReach * s) + perpX * lat;
    const cy = by + dirY * (effReach * s) + perpY * lat;

    leftPts.push({ x: cx - perpX * hw, y: cy - perpY * hw });
    rightPts.push({ x: cx + perpX * hw, y: cy + perpY * hw });
  }

  const tipCenter = {
    x: (leftPts[steps].x + rightPts[steps].x) * 0.5,
    y: (leftPts[steps].y + rightPts[steps].y) * 0.5,
  };

  targetCtx.beginPath();
  // Smooth rounded bottom bulb slightly below base anchor
  const baseBackX = bx - dirX * effHalfW * 0.42;
  const baseBackY = by - dirY * effHalfW * 0.42;
  targetCtx.moveTo(leftPts[0].x, leftPts[0].y);

  for (let i = 1; i < steps; i++) {
    const xc = (leftPts[i].x + leftPts[i + 1].x) * 0.5;
    const yc = (leftPts[i].y + leftPts[i + 1].y) * 0.5;
    targetCtx.quadraticCurveTo(leftPts[i].x, leftPts[i].y, xc, yc);
  }
  targetCtx.quadraticCurveTo(leftPts[steps].x, leftPts[steps].y, tipCenter.x, tipCenter.y);

  for (let i = steps; i >= 1; i--) {
    const prev = rightPts[i - 1];
    const xc = (rightPts[i].x + prev.x) * 0.5;
    const yc = (rightPts[i].y + prev.y) * 0.5;
    targetCtx.quadraticCurveTo(rightPts[i].x, rightPts[i].y, xc, yc);
  }
  targetCtx.quadraticCurveTo(baseBackX, baseBackY, leftPts[0].x, leftPts[0].y);
  targetCtx.closePath();
  void tau;
}

/**
 * VIDEO 3 ENGINE: Ultra-crisp pure incandescent liquid vector fire licks with 3 nested seamless blackbody layers,
 * smooth rising swirling negative-space cutouts, and curved crescent detached droplets. Zero pixel noise!
 */
function drawLiquidPureVectorFlame(
  ctx: CanvasRenderingContext2D,
  samples: SplineSample[],
  totalLength: number,
  path: FlamePath,
  palette: FlamePalette,
  baseHeight: number,
  baseWidth: number,
  growthRad: number,
  adapt: number,
  bendFactor: number,
  turbFactor: number,
  spreadFactor: number,
  featherFactor: number,
  clarityFactor: number,
  flickerFactor: number,
  wispsFactor: number,
  baseAlpha: number,
  phaseBase: number,
  loopProgress: number,
  cycles: number,
  motionMode: FlameMotionMode
) {
  const tau = Math.PI * 2;
  const tongueSpan = Math.max(10, Math.min(72, 11 + (path.spacing / 180) * 44));
  const tongueCount = Math.min(34, Math.max(5, Math.round(totalLength / tongueSpan) + 2));

  interface TongueDesc {
    bx: number;
    by: number;
    dirX: number;
    dirY: number;
    reach: number;
    halfW: number;
    bendPx: number;
    tPhase: number;
    seed: number;
  }

  const tongues: TongueDesc[] = [];
  let bbMinX = Infinity;
  let bbMinY = Infinity;
  let bbMaxX = -Infinity;
  let bbMaxY = -Infinity;

  const growBB = (x: number, y: number, r = 0) => {
    if (x - r < bbMinX) bbMinX = x - r;
    if (x + r > bbMaxX) bbMaxX = x + r;
    if (y - r < bbMinY) bbMinY = y - r;
    if (y + r > bbMaxY) bbMaxY = y + r;
  };

  for (let i = 0; i < tongueCount; i++) {
    const u = path.closed ? i / tongueCount : (i + 0.5) / tongueCount;
    const sm = interpolateSplineAtDist(samples, u * totalLength);
    const normalAngle = Math.atan2(sm.normal.y, sm.normal.x);
    let diff = normalAngle - growthRad;
    while (diff > Math.PI) diff -= tau;
    while (diff < -Math.PI) diff += tau;
    const finalDir = growthRad + diff * adapt;

    const dirX = Math.cos(finalDir);
    const dirY = Math.sin(finalDir);
    const rA = hash01(path.seed + i * 19.3);
    const rB = hash01(path.seed + i * 41.7);
    const rC = hash01(path.seed + i * 73.1);

    const endScale = path.closed ? 1 : Math.min(1, 0.42 + Math.sin(u * Math.PI) * 0.72);
    const ampMod = 1 + Math.sin(phaseBase + u * tau * 2 + rA * tau) * (0.1 + flickerFactor * 0.16);
    const reach =
      baseHeight * (0.68 + rA * 0.62 + spreadFactor * 0.32) * endScale * ampMod;
    const halfW = Math.max(4, baseWidth * (0.48 + rB * 0.44) * (0.75 + spreadFactor * 0.35));

    const bx = sm.point.x + sm.normal.x * path.pathOffset;
    const by = sm.point.y + sm.normal.y * path.pathOffset;
    const bendPx = bendFactor * reach * 0.52 + (rC - 0.5) * halfW * 1.1;

    growBB(bx, by, halfW * 1.6);
    growBB(bx + dirX * reach - dirY * bendPx, by + dirY * reach + dirX * bendPx, halfW * 1.8);

    tongues.push({
      bx,
      by,
      dirX,
      dirY,
      reach,
      halfW,
      bendPx,
      tPhase: rA * tau + i * 1.4,
      seed: path.seed + i * 17.3,
    });
  }

  const bbPad = Math.max(24, baseWidth * 1.3);
  bbMinX -= bbPad;
  bbMinY -= bbPad;
  bbMaxX += bbPad;
  bbMaxY += bbPad;
  const bbW = Math.max(16, bbMaxX - bbMinX);
  const bbH = Math.max(16, bbMaxY - bbMinY);

  // Full 1:1 native pixel resolution offscreen buffer (up to 640x640) -> razor crisp vector quality!
  const scale = Math.min(1.25, 640 / Math.max(bbW, bbH));
  const surfW = Math.max(32, Math.ceil(bbW * scale));
  const surfH = Math.max(32, Math.ceil(bbH * scale));
  const vecSurf = getVectorSurface(surfW, surfH);
  const targetCtx = vecSurf ? vecSurf.ctx : ctx;

  targetCtx.save();
  if (vecSurf) {
    targetCtx.scale(scale, scale);
    targetCtx.translate(-bbMinX, -bbMinY);
  }

  // Pass 1: Outer vibrant fiery crimson-orange liquid envelope (all tongues fuse seamlessly!)
  for (const tg of tongues) {
    const tipX = tg.bx + tg.dirX * tg.reach - tg.dirY * tg.bendPx;
    const tipY = tg.by + tg.dirY * tg.reach + tg.dirX * tg.bendPx;
    const gOuter = targetCtx.createLinearGradient(tg.bx, tg.by, tipX, tipY);
    gOuter.addColorStop(0, palette.mid);
    gOuter.addColorStop(0.55, mixHex(palette.mid, palette.outer, 0.55));
    gOuter.addColorStop(1, palette.outer);
    targetCtx.fillStyle = gOuter;
    traceSmoothFlameTongue(
      targetCtx,
      tg.bx,
      tg.by,
      tg.dirX,
      tg.dirY,
      tg.reach,
      tg.halfW,
      tg.bendPx,
      phaseBase,
      tg.tPhase,
      turbFactor,
      motionMode,
      1.0,
      1.0
    );
    targetCtx.fill();
  }

  // Pass 2: Mid luminous golden-amber flame body (nested cleanly inside fused outer silhouettes)
  for (const tg of tongues) {
    const tipX = tg.bx + tg.dirX * tg.reach * 0.84;
    const tipY = tg.by + tg.dirY * tg.reach * 0.84;
    const gMid = targetCtx.createLinearGradient(tg.bx, tg.by, tipX, tipY);
    gMid.addColorStop(0, palette.inner);
    gMid.addColorStop(0.65, mixHex(palette.inner, palette.mid, 0.5));
    gMid.addColorStop(1, palette.mid);
    targetCtx.fillStyle = gMid;
    traceSmoothFlameTongue(
      targetCtx,
      tg.bx + tg.dirX * tg.reach * 0.02,
      tg.by + tg.dirY * tg.reach * 0.02,
      tg.dirX,
      tg.dirY,
      tg.reach,
      tg.halfW,
      tg.bendPx,
      phaseBase,
      tg.tPhase,
      turbFactor,
      motionMode,
      0.7,
      0.83
    );
    targetCtx.fill();
  }

  // Pass 3: Pure blinding white-yellow incandescent core (exact Video 3 inner purity!)
  for (const tg of tongues) {
    const tipX = tg.bx + tg.dirX * tg.reach * 0.56;
    const tipY = tg.by + tg.dirY * tg.reach * 0.56;
    const gCore = targetCtx.createLinearGradient(tg.bx, tg.by, tipX, tipY);
    gCore.addColorStop(0, '#ffffff');
    gCore.addColorStop(0.42, palette.core);
    gCore.addColorStop(1, palette.inner);
    targetCtx.fillStyle = gCore;
    traceSmoothFlameTongue(
      targetCtx,
      tg.bx + tg.dirX * tg.reach * 0.04,
      tg.by + tg.dirY * tg.reach * 0.04,
      tg.dirX,
      tg.dirY,
      tg.reach,
      tg.halfW,
      tg.bendPx,
      phaseBase,
      tg.tPhase,
      turbFactor,
      motionMode,
      0.38 + (1 - clarityFactor) * 0.06,
      0.55
    );
    targetCtx.fill();
  }

  // Pass 4: Swirling rising negative-space eddies carved cleanly out of flame body (like Video 3!)
  if (vecSurf) {
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'destination-out';
    const cutoutCount = Math.min(28, Math.round(tongues.length * (0.85 + turbFactor * 0.55)));
    for (let i = 0; i < cutoutCount; i++) {
      const tg = tongues[i % tongues.length];
      const r1 = hash01(tg.seed + 31 + i * 7.1);
      const r2 = hash01(tg.seed + 53 + i * 11.3);
      const life = (loopProgress * cycles + r1) % 1;
      const dist = tg.reach * (0.34 + life * 0.62);
      const side = i % 2 === 0 ? 1 : -1;
      const perpX = -tg.dirY;
      const perpY = tg.dirX;
      const lat =
        side * tg.halfW * (0.48 + r2 * 0.45) +
        Math.sin(life * tau * 1.4 + tg.tPhase) * tg.halfW * 0.25 +
        tg.bendPx * Math.pow(dist / Math.max(1, tg.reach), 1.55);
      const cx = tg.bx + tg.dirX * dist + perpX * lat;
      const cy = tg.by + tg.dirY * dist + perpY * lat;
      const rx = Math.max(2, tg.halfW * (0.28 + r2 * 0.26) * Math.sin(life * Math.PI));
      const ry = rx * (1.35 + r1 * 0.6);
      if (rx <= 0.5) continue;
      targetCtx.save();
      targetCtx.translate(cx, cy);
      targetCtx.rotate(Math.atan2(tg.dirY, tg.dirX) + side * 0.35);
      targetCtx.beginPath();
      targetCtx.ellipse(0, 0, ry, rx, 0, 0, tau);
      targetCtx.fill();
      targetCtx.restore();
    }
    targetCtx.restore();
  }

  targetCtx.restore();

  if (vecSurf) {
    ctx.save();
    ctx.globalCompositeOperation = path.additiveGlow ? 'screen' : 'source-over';
    // Subtle radiant bloom underneath so the razor-sharp liquid flame glows naturally
    if (path.glowIntensity > 12) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = baseAlpha * (0.14 + (1 - clarityFactor) * 0.16 + featherFactor * 0.12);
      ctx.filter = `blur(${Math.max(2, Math.round(3 + (1 - clarityFactor) * 5 + featherFactor * 4))}px)`;
      ctx.drawImage(vecSurf.canvas, 0, 0, surfW, surfH, bbMinX, bbMinY, bbW, bbH);
      ctx.filter = 'none';
      ctx.restore();
    }
    // Crisp pure vector liquid flame composite
    ctx.globalAlpha = Math.min(1, baseAlpha * (0.9 + clarityFactor * 0.1));
    ctx.drawImage(vecSurf.canvas, 0, 0, surfW, surfH, bbMinX, bbMinY, bbW, bbH);
    ctx.restore();
  }

  // Pass 5: Curved crescent detached wisps & droplets peeling organically off tips (exact Video 3 top curls!)
  if (wispsFactor > 0.04) {
    const wispCount = Math.min(28, Math.max(5, Math.round(wispsFactor * tongues.length * 1.15)));
    ctx.save();
    ctx.globalCompositeOperation = path.additiveGlow ? 'screen' : 'source-over';
    for (let i = 0; i < wispCount; i++) {
      const tg = tongues[i % tongues.length];
      const wSeed = path.seed + 911 + i * 29.7;
      const r1 = hash01(wSeed);
      const r2 = hash01(wSeed + 5.1);
      const r3 = hash01(wSeed + 13.7);
      const life = (loopProgress * cycles + r2) % 1;
      const fade = Math.sin(life * Math.PI);
      if (fade <= 0.08) continue;

      const perpX = -tg.dirY;
      const perpY = tg.dirX;
      const dist = tg.reach * (0.58 + life * (0.64 + spreadFactor * 0.35));
      const arcBend =
        (r1 > 0.5 ? 1 : -1) * (4 + r3 * 10 + turbFactor * 12) +
        tg.bendPx * (0.55 + life * 0.45);
      const wx = tg.bx + tg.dirX * dist + perpX * arcBend;
      const wy = tg.by + tg.dirY * dist + perpY * arcBend;

      const len = Math.max(6, tg.halfW * (0.7 + r3 * 0.9) * (1 - life * 0.38));
      const thick = Math.max(2, len * 0.34);
      const ang = Math.atan2(tg.dirY, tg.dirX) + (r1 - 0.5) * 0.85 + Math.sin(life * tau) * 0.35;
      const curl = (r1 > 0.5 ? 1 : -1) * len * 0.42;

      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(ang);
      ctx.globalAlpha = fade * baseAlpha;

      // Outer orange-crimson crescent tongue
      ctx.fillStyle = palette.mid;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.quadraticCurveTo(0, curl - thick, len * 0.55, curl * 0.25);
      ctx.quadraticCurveTo(0, curl + thick * 0.45, -len * 0.5, 0);
      ctx.closePath();
      ctx.fill();

      // Bright yellow-white pure crescent core
      ctx.fillStyle = palette.core;
      ctx.beginPath();
      ctx.moveTo(-len * 0.32, 0);
      ctx.quadraticCurveTo(0, curl * 0.85 - thick * 0.46, len * 0.32, curl * 0.16);
      ctx.quadraticCurveTo(0, curl * 0.85 + thick * 0.18, -len * 0.32, 0);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
    ctx.restore();
  }
}

/**
 * VIDEO 1 (VIP7) ENGINE: Majestic layered sweeping crimson-to-gold silk flame plumes
 * with razor-sharp incandescent golden-white ridge filaments and soft crimson radiance!
 */
function drawVipInfernoSilkFlame(
  ctx: CanvasRenderingContext2D,
  samples: SplineSample[],
  totalLength: number,
  path: FlamePath,
  palette: FlamePalette,
  baseHeight: number,
  baseWidth: number,
  growthRad: number,
  adapt: number,
  bendFactor: number,
  turbFactor: number,
  spreadFactor: number,
  featherFactor: number,
  clarityFactor: number,
  flickerFactor: number,
  baseAlpha: number,
  phaseBase: number,
  motionMode: FlameMotionMode
) {
  const tau = Math.PI * 2;
  const plumeSpan = Math.max(8, Math.min(48, 8 + (path.spacing / 180) * 28));
  const plumeCount = Math.min(42, Math.max(8, Math.round(totalLength / plumeSpan) * 2));

  ctx.save();
  // 1. Wide soft crimson atmospheric bed (no ugly hard pipe!)
  ctx.globalCompositeOperation = path.additiveGlow ? 'screen' : 'source-over';
  const bedCount = Math.min(12, Math.max(3, Math.ceil(totalLength / 40)));
  for (let i = 0; i < bedCount; i++) {
    const u = path.closed ? i / bedCount : (i + 0.5) / bedCount;
    const sm = interpolateSplineAtDist(samples, u * totalLength);
    const normalAngle = Math.atan2(sm.normal.y, sm.normal.x);
    let diff = normalAngle - growthRad;
    while (diff > Math.PI) diff -= tau;
    while (diff < -Math.PI) diff += tau;
    const dir = growthRad + diff * adapt;
    const gx = sm.point.x + sm.normal.x * path.pathOffset + Math.cos(dir) * baseHeight * 0.34;
    const gy = sm.point.y + sm.normal.y * path.pathOffset + Math.sin(dir) * baseHeight * 0.34;
    const gr = Math.max(18, baseHeight * (0.7 + spreadFactor * 0.28));
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
    g.addColorStop(0, rgba(palette.glow, baseAlpha * 0.22));
    g.addColorStop(0.55, rgba(palette.outer, baseAlpha * 0.1));
    g.addColorStop(1, rgba(palette.outer, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, tau);
    ctx.fill();
  }

  // 2. Layered sweeping silk flame plumes (translucent crimson -> bright fiery orange -> gold core)
  ctx.globalCompositeOperation = path.additiveGlow ? 'lighter' : 'screen';
  const stepCount = 12;

  for (let i = 0; i < plumeCount; i++) {
    const u = path.closed ? i / plumeCount : (i + 0.5) / plumeCount;
    const sm = interpolateSplineAtDist(samples, u * totalLength);
    const normalAngle = Math.atan2(sm.normal.y, sm.normal.x);
    let diff = normalAngle - growthRad;
    while (diff > Math.PI) diff -= tau;
    while (diff < -Math.PI) diff += tau;
    const finalDir = growthRad + diff * adapt;
    const dirX = Math.cos(finalDir);
    const dirY = Math.sin(finalDir);
    const perpX = -dirY;
    const perpY = dirX;

    const r1 = hash01(path.seed + i * 23.1);
    const r2 = hash01(path.seed + i * 57.7);
    const r3 = hash01(path.seed + i * 91.3);
    const pPhase = r1 * tau + i * 1.15;

    const endFade = path.closed ? 1 : Math.min(1, 0.48 + Math.sin(u * Math.PI) * 0.65);
    const ampMod = 1 + Math.sin(phaseBase + pPhase) * (0.08 + flickerFactor * 0.16);
    const reach = baseHeight * (0.72 + r1 * 0.68 + spreadFactor * 0.36) * endFade * ampMod;
    const halfW = Math.max(5, baseWidth * (0.45 + r2 * 0.52) * (0.75 + featherFactor * 0.35));
    const bx = sm.point.x + sm.normal.x * path.pathOffset;
    const by = sm.point.y + sm.normal.y * path.pathOffset;
    const bendPx = bendFactor * reach * 0.62 + (r3 - 0.5) * reach * 0.22;

    const spine: Point2D[] = [];
    const leftPts: Point2D[] = [];
    const rightPts: Point2D[] = [];
    for (let sIdx = 0; sIdx <= stepCount; sIdx++) {
      const s = sIdx / stepCount;
      const swayMult = motionMode === 'swirl' ? 1.45 : motionMode === 'surge' ? 1.25 : 1.0;
      const sway =
        (Math.sin(s * 4.6 - phaseBase + pPhase) * 0.28 +
          Math.sin(s * 8.4 - phaseBase * 2 + pPhase * 1.6) * 0.12) *
          halfW *
          swayMult *
          (0.2 + s * 1.15) *
          (0.45 + turbFactor * 0.85) +
        bendPx * Math.pow(s, 1.55);
      const cx = bx + dirX * reach * s + perpX * sway;
      const cy = by + dirY * reach * s + perpY * sway;
      const wEnv =
        s < 0.18
          ? 0.68 + (s / 0.18) * 0.38
          : 1.06 * Math.pow(Math.max(0, 1 - (s - 0.18) / 0.82), 0.78);
      const hw = Math.max(0.2, halfW * wEnv);
      spine.push({ x: cx, y: cy });
      leftPts.push({ x: cx - perpX * hw, y: cy - perpY * hw });
      rightPts.push({ x: cx + perpX * hw, y: cy + perpY * hw });
    }

    const tipPt = spine[stepCount];
    const gSilk = ctx.createLinearGradient(bx, by, tipPt.x, tipPt.y);
    const silkAlpha = baseAlpha * (0.2 + clarityFactor * 0.14) * endFade;
    gSilk.addColorStop(0, rgba(palette.inner, silkAlpha * 0.88));
    gSilk.addColorStop(0.28, rgba(palette.mid, silkAlpha * 0.95));
    gSilk.addColorStop(0.72, rgba(palette.outer, silkAlpha * 0.62));
    gSilk.addColorStop(1, rgba(palette.outer, 0));

    ctx.fillStyle = gSilk;
    ctx.beginPath();
    ctx.moveTo(leftPts[0].x, leftPts[0].y);
    for (let k = 1; k < stepCount; k++) {
      ctx.quadraticCurveTo(
        leftPts[k].x,
        leftPts[k].y,
        (leftPts[k].x + leftPts[k + 1].x) * 0.5,
        (leftPts[k].y + leftPts[k + 1].y) * 0.5
      );
    }
    ctx.lineTo(tipPt.x, tipPt.y);
    for (let k = stepCount; k >= 1; k--) {
      ctx.quadraticCurveTo(
        rightPts[k].x,
        rightPts[k].y,
        (rightPts[k].x + rightPts[k - 1].x) * 0.5,
        (rightPts[k].y + rightPts[k - 1].y) * 0.5
      );
    }
    ctx.closePath();
    ctx.fill();

    // 3. Incandescent razor-fine white-gold silk filament vein curving inside alternating plumes!
    if (i % 2 === 0 || clarityFactor > 0.55) {
      const vAlpha = baseAlpha * (0.38 + clarityFactor * 0.42) * endFade;
      const gVein = ctx.createLinearGradient(bx, by, tipPt.x, tipPt.y);
      gVein.addColorStop(0, rgba(palette.core, vAlpha));
      gVein.addColorStop(0.45, rgba(palette.inner, vAlpha * 0.85));
      gVein.addColorStop(0.85, rgba(palette.mid, vAlpha * 0.25));
      gVein.addColorStop(1, rgba(palette.outer, 0));

      ctx.strokeStyle = gVein;
      ctx.lineWidth = Math.max(0.9, 1.1 + clarityFactor * 1.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(spine[0].x, spine[0].y);
      for (let k = 1; k < stepCount; k++) {
        ctx.quadraticCurveTo(
          spine[k].x,
          spine[k].y,
          (spine[k].x + spine[k + 1].x) * 0.5,
          (spine[k].y + spine[k + 1].y) * 0.5
        );
      }
      ctx.lineTo(tipPt.x, tipPt.y);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * VIDEO 1 (VIP7) CONTINUOUS GOLDEN ENERGY RIBBON TRAIL:
 * One unbroken tapered ribbon polygon with smooth along-path gold-to-white glow and 4-point star flare head
 * (zero segmented circle joints!).
 */
function drawSeamlessEnergyTrail(
  ctx: CanvasRenderingContext2D,
  samples: SplineSample[],
  totalLength: number,
  path: FlamePath,
  palette: FlamePalette,
  refSize: number,
  widthScale: number,
  phaseBase: number,
  loopProgress: number,
  safeDur: number
) {
  const tCycles = Math.max(1, Math.round(safeDur * Math.max(0.5, path.trailSpeed ?? 1.0)));
  const headProgress = (loopProgress * tCycles + hash01(path.seed + 33)) % 1;
  const trailFrac = 0.34;
  const trailSteps = 28;
  const tColor = path.trailColor || '#ffe382';

  const centerPts: Point2D[] = [];
  const leftOuter: Point2D[] = [];
  const rightOuter: Point2D[] = [];
  const leftCore: Point2D[] = [];
  const rightCore: Point2D[] = [];

  const outerMaxW = Math.max(3.5, (5.5 + widthScale * 3.5) * 0.85);
  const coreMaxW = Math.max(1.2, 1.8 + widthScale * 0.9);

  for (let s = 0; s <= trailSteps; s++) {
    const u = s / trailSteps;
    const pT = headProgress - (1 - u) * trailFrac;
    if (!path.closed && (pT < 0 || pT > 1)) continue;
    const w = path.closed ? ((pT % 1) + 1) % 1 : pT;
    const sm = interpolateSplineAtDist(samples, w * totalLength);
    const off = path.pathOffset + Math.sin(u * Math.PI * 2.5 + phaseBase) * 3.2;
    const cx = sm.point.x + sm.normal.x * off;
    const cy = sm.point.y + sm.normal.y * off;

    // Taper smoothly: needle tail (u=0) -> fullest luminous waist (u=0.82) -> tapered tip (u=1)
    const widthProfile = Math.pow(u, 1.35) * (u > 0.85 ? 1 - ((u - 0.85) / 0.15) * 0.45 : 1);
    const hwOut = outerMaxW * widthProfile;
    const hwCore = coreMaxW * widthProfile;

    centerPts.push({ x: cx, y: cy });
    leftOuter.push({ x: cx - sm.normal.x * hwOut, y: cy - sm.normal.y * hwOut });
    rightOuter.push({ x: cx + sm.normal.x * hwOut, y: cy + sm.normal.y * hwOut });
    leftCore.push({ x: cx - sm.normal.x * hwCore, y: cy - sm.normal.y * hwCore });
    rightCore.push({ x: cx + sm.normal.x * hwCore, y: cy + sm.normal.y * hwCore });
  }

  if (centerPts.length < 3) return;
  const tailPt = centerPts[0];
  const headPt = centerPts[centerPts.length - 1];

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. Continuous outer fiery golden aura ribbon (single closed polygon!)
  const gAura = ctx.createLinearGradient(tailPt.x, tailPt.y, headPt.x, headPt.y);
  gAura.addColorStop(0, rgba(palette.mid, 0));
  gAura.addColorStop(0.35, rgba(palette.mid, 0.28));
  gAura.addColorStop(0.85, rgba(tColor, 0.62));
  gAura.addColorStop(1, rgba('#ffffff', 0.85));

  ctx.fillStyle = gAura;
  ctx.beginPath();
  ctx.moveTo(leftOuter[0].x, leftOuter[0].y);
  for (let i = 1; i < leftOuter.length; i++) ctx.lineTo(leftOuter[i].x, leftOuter[i].y);
  for (let i = rightOuter.length - 1; i >= 0; i--) ctx.lineTo(rightOuter[i].x, rightOuter[i].y);
  ctx.closePath();
  ctx.fill();

  // 2. Continuous razor-hot white-gold core ribbon (single closed polygon!)
  const gCore = ctx.createLinearGradient(tailPt.x, tailPt.y, headPt.x, headPt.y);
  gCore.addColorStop(0, rgba(tColor, 0));
  gCore.addColorStop(0.45, rgba(tColor, 0.65));
  gCore.addColorStop(1, rgba('#ffffff', 0.98));

  ctx.fillStyle = gCore;
  ctx.beginPath();
  ctx.moveTo(leftCore[0].x, leftCore[0].y);
  for (let i = 1; i < leftCore.length; i++) ctx.lineTo(leftCore[i].x, leftCore[i].y);
  for (let i = rightCore.length - 1; i >= 0; i--) ctx.lineTo(rightCore[i].x, rightCore[i].y);
  ctx.closePath();
  ctx.fill();

  // 3. Radiant leading star glint + soft bloom at tip
  const starR = Math.max(9, refSize * 0.065);
  const gStar = ctx.createRadialGradient(headPt.x, headPt.y, 0, headPt.x, headPt.y, starR);
  gStar.addColorStop(0, 'rgba(255,255,255,0.98)');
  gStar.addColorStop(0.28, rgba(tColor, 0.78));
  gStar.addColorStop(1, rgba(palette.glow, 0));
  ctx.fillStyle = gStar;
  ctx.beginPath();
  ctx.arc(headPt.x, headPt.y, starR, 0, Math.PI * 2);
  ctx.fill();

  // 4-point star flare
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(headPt.x - starR * 0.85, headPt.y);
  ctx.lineTo(headPt.x + starR * 0.85, headPt.y);
  ctx.moveTo(headPt.x, headPt.y - starR * 0.85);
  ctx.lineTo(headPt.x, headPt.y + starR * 0.85);
  ctx.stroke();

  ctx.restore();
}

/**
 * Renders all visible Flame Paths on a layer using crisp full-resolution vector liquid fire,
 * royal silk flame plumes with white-gold filaments, glowing bokeh embers, or volumetric FBM fire.
 * Follows layer transforms, parent rigs, flip, skeleton/hair-flow mesh, and displacement wave.
 */
export function drawFlamePathEffects(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  timeSec: number,
  durationSec: number,
  placementFilter: FlamePlacementFilter = 'all',
  deformOpts?: FlameDeformOptions
) {
  const flameCfg = layer.other?.flame;
  if (!flameCfg || !flameCfg.enabled || flameCfg.paths.length === 0) return;

  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const tau = Math.PI * 2;
  // Balanced size metric so thin banners/badges and full frames both produce majestic visible flames
  const refSize = Math.max(
    115,
    Math.sqrt(Math.max(1, layer.width * layer.height)) * 0.92
  );
  const tile = getNoiseTile();

  for (const path of flameCfg.paths) {
    if (path.hidden || path.points.length < 2) continue;
    const pPlacement = path.placement ?? 'front';
    if (placementFilter !== 'all' && pPlacement !== placementFilter) continue;

    // Remap path nodes through active skeleton / hair-flow / wave deformation!
    const ptsPx = remapFlamePoints(path.points, layer, timeSec, safeDur, deformOpts);
    const { samples, totalLength } = buildFlameSplineSamples(ptsPx, path.closed, 10);
    if (samples.length < 2 || totalLength < 2) continue;

    const palette = resolveFlamePalette(path);
    const flameStyle: FlameShapeStyle = path.flameStyle ?? 'realistic';
    const motionMode: FlameMotionMode = path.motionMode ?? 'flicker';
    const clarityFactor = Math.max(0, Math.min(1, (path.clarity ?? 68) / 100));
    const flickerFactor = Math.max(0, Math.min(1, (path.flickerAmount ?? 42) / 100));
    const wispsFactor = Math.max(0, Math.min(1, (path.detachedWisps ?? 45) / 100));
    const emberStyle: FlameEmberStyle = path.emberStyle ?? 'mixed';
    const emberSizeScale = Math.max(0.5, Math.min(2.5, (path.emberSize ?? 100) / 100));

    const cycles = Math.max(1, Math.round(safeDur * Math.max(0.25, path.speed)));
    const phaseBase = loopProgress * tau * cycles;
    const flow1 = loopProgress * cycles;
    const flow2 = loopProgress * cycles * 2;

    const pulseScale =
      motionMode === 'pulse'
        ? 1 + Math.sin(phaseBase) * 0.14 * (0.35 + flickerFactor * 0.65)
        : 1;
    const heightScale = Math.max(0.12, path.height / 100) * pulseScale;
    const widthScale = Math.max(0.2, path.width / 100);
    const baseHeight = Math.max(20, refSize * 0.34 * heightScale);
    const baseWidth = Math.max(11, refSize * 0.1 * widthScale);

    const adapt = Math.max(0, Math.min(1, path.curvatureAdapt / 100));
    const growthRad = ((path.growthDirection - 90) * Math.PI) / 180;
    const bendFactor = path.bend / 100;
    const turbFactor = Math.max(0, Math.min(1, path.turbulence / 100));
    const featherFactor = Math.max(0, Math.min(1, path.edgeFeather / 100));
    const spreadFactor = Math.max(0, Math.min(1, path.spread / 100));
    const glowAlpha = Math.max(0.18, Math.min(1, (path.glowIntensity / 100) * 1.12));
    const baseAlpha = path.additiveGlow ? glowAlpha : Math.min(0.98, 0.56 + glowAlpha * 0.42);

    ctx.save();

    const useSaber = path.engine === 'saber';
    const saberRendered = useSaber
      ? renderSaberPathWebGL({
          ctx,
          samples,
          totalLength,
          closed: path.closed,
          pathOffset: path.pathOffset,
          speed: path.speed,
          additiveGlow: path.additiveGlow,
          seed: path.seed,
          refSize,
          saber: path.saber ?? createDefaultSaberConfig('fire'),
          loopProgress,
          durationSec: safeDur,
        })
      : false;

    if (saberRendered) {
      // WebGL Saber / Path Energizer rendered cleanly! Skip classic body rasterization;
      // fall through cleanly to optional energy trail & embers/bokeh overlays below.
    } else if (flameStyle === 'liquid_pure') {
      // Video 3 dedicated crisp pure vector liquid flame pipeline (ZERO blurry noise!)
      drawLiquidPureVectorFlame(
        ctx,
        samples,
        totalLength,
        path,
        palette,
        baseHeight,
        baseWidth,
        growthRad,
        adapt,
        bendFactor,
        turbFactor,
        spreadFactor,
        featherFactor,
        clarityFactor,
        flickerFactor,
        wispsFactor,
        baseAlpha,
        phaseBase,
        loopProgress,
        cycles,
        motionMode
      );
    } else if (flameStyle === 'vip_inferno') {
      // Video 1 dedicated royal sweeping crimson-gold silk plumes + luminous filaments!
      drawVipInfernoSilkFlame(
        ctx,
        samples,
        totalLength,
        path,
        palette,
        baseHeight,
        baseWidth,
        growthRad,
        adapt,
        bendFactor,
        turbFactor,
        spreadFactor,
        featherFactor,
        clarityFactor,
        flickerFactor,
        baseAlpha,
        phaseBase,
        motionMode
      );
    } else if (flameStyle === 'crimson_embers') {
      // Video 2: whisper-soft ruby atmospheric radiance only (the glowing bokeh orbs carry the look!)
      if (path.glowIntensity > 20) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const auraCount = Math.min(6, Math.max(2, Math.ceil(totalLength / 70)));
        for (let i = 0; i < auraCount; i++) {
          const u = path.closed ? i / auraCount : (i + 0.5) / auraCount;
          const sm = interpolateSplineAtDist(samples, u * totalLength);
          const gr = Math.max(24, baseHeight * 0.65);
          const g = ctx.createRadialGradient(sm.point.x, sm.point.y, 0, sm.point.x, sm.point.y, gr);
          g.addColorStop(0, rgba(palette.glow, baseAlpha * 0.1));
          g.addColorStop(1, rgba(palette.outer, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sm.point.x, sm.point.y, gr, 0, tau);
          ctx.fill();
        }
        ctx.restore();
      }
    } else {
      // High-res upgraded volumetric periodic FBM fire for realistic / silk / wisps / stylized / aura / plasma
      const tongueSpan = Math.max(18, Math.min(115, 22 + (path.spacing / 180) * 68));
      const rawPeriods = Math.max(1, totalLength / tongueSpan);
      const uPeriods = path.closed ? Math.max(2, Math.round(rawPeriods)) : rawPeriods;
      const freqU = path.closed ? 1.0 : Math.max(0.65, 1.05 - (widthScale - 1) * 0.25);

      const seedOffU = hash01(path.seed + 1.3);
      const seedOffV = hash01(path.seed + 9.7);

      const nodeCount = Math.min(40, Math.max(10, Math.ceil(totalLength / 14)));
      const nodes: Array<{
        bx: number;
        by: number;
        mx: number;
        my: number;
        tx: number;
        ty: number;
        dirX: number;
        dirY: number;
        u: number;
        endFade: number;
        nx: number;
        ny: number;
      }> = [];

      const maxReach = baseHeight * (1.12 + spreadFactor * 0.34);
      const minBandV = -0.15;

      let bbMinX = Infinity;
      let bbMinY = Infinity;
      let bbMaxX = -Infinity;
      let bbMaxY = -Infinity;

      const expandBB = (x: number, y: number) => {
        if (x < bbMinX) bbMinX = x;
        if (x > bbMaxX) bbMaxX = x;
        if (y < bbMinY) bbMinY = y;
        if (y > bbMaxY) bbMaxY = y;
      };

      for (let i = 0; i <= nodeCount; i++) {
        const t = i / nodeCount;
        const sm =
          path.closed && i === nodeCount
            ? samples[0]
            : interpolateSplineAtDist(samples, t * totalLength);
        const normalAngle = Math.atan2(sm.normal.y, sm.normal.x);
        let diff = normalAngle - growthRad;
        while (diff > Math.PI) diff -= tau;
        while (diff < -Math.PI) diff += tau;
        const finalDir = growthRad + diff * adapt;

        const dirX = Math.cos(finalDir);
        const dirY = Math.sin(finalDir);
        const perpX = -dirY;
        const perpY = dirX;

        const reach = maxReach * (0.94 + 0.06 * Math.sin(t * tau * 3 + path.seed));
        const bx0 = sm.point.x + sm.normal.x * path.pathOffset;
        const by0 = sm.point.y + sm.normal.y * path.pathOffset;

        const skirtX = bx0 + dirX * reach * minBandV;
        const skirtY = by0 + dirY * reach * minBandV;

        const midBend = bendFactor * reach * 0.22;
        const tipBend = bendFactor * reach * 0.68;

        const swayM =
          Math.sin(phaseBase + t * tau * 2 + seedOffU * tau) * reach * 0.035 * (0.3 + turbFactor * 0.7);
        const swayT =
          Math.sin(phaseBase * 2 + t * tau * 3 + seedOffV * tau) * reach * 0.095 * (0.25 + turbFactor * 0.85);

        const mx = bx0 + dirX * reach * 0.5 + perpX * (midBend + swayM);
        const my = by0 + dirY * reach * 0.5 + perpY * (midBend + swayM);
        const tx = bx0 + dirX * reach + perpX * (tipBend + swayT);
        const ty = by0 + dirY * reach + perpY * (tipBend + swayT);

        let endFade = 1.0;
        if (!path.closed) {
          const edgeDist = Math.min(t, 1 - t);
          endFade = Math.min(1, 0.22 + Math.pow(edgeDist / 0.18, 0.75) * 0.78);
        }

        expandBB(skirtX, skirtY);
        expandBB(bx0, by0);
        expandBB(mx, my);
        expandBB(tx, ty);

        nodes.push({
          bx: bx0,
          by: by0,
          mx,
          my,
          tx,
          ty,
          dirX,
          dirY,
          u: t * uPeriods,
          endFade,
          nx: sm.normal.x,
          ny: sm.normal.y,
        });
      }

      const bbPad = Math.max(18, baseWidth * 0.85);
      bbMinX -= bbPad;
      bbMinY -= bbPad;
      bbMaxX += bbPad;
      bbMaxY += bbPad;

      const bbW = Math.max(8, bbMaxX - bbMinX);
      const bbH = Math.max(8, bbMaxY - bbMinY);

      const maxDim = 290;
      const maxArea = 64000;
      let simScale = Math.min(0.95, maxDim / Math.max(bbW, bbH));
      if (bbW * bbH * simScale * simScale > maxArea) {
        simScale = Math.sqrt(maxArea / (bbW * bbH));
      }
      simScale = Math.max(0.25, Math.min(1.0, simScale));

      const simW = Math.max(24, Math.min(300, Math.ceil(bbW * simScale)));
      const simH = Math.max(24, Math.min(300, Math.ceil(bbH * simScale)));
      const sx = (x: number) => (x - bbMinX) * (simW / bbW);
      const sy = (y: number) => (y - bbMinY) * (simH / bbH);

      ctx.globalCompositeOperation = path.additiveGlow ? 'screen' : 'source-over';

      const sim = getSimSurface(simW, simH);
      if (sim) {
        const heatBuf = new Float32Array(simW * simH);
        const heightBoost = Math.min(1.15, 0.76 + spreadFactor * 0.36);
        const padHalfW = Math.max(2, baseWidth * 0.42) * (simW / bbW);

        for (let i = 0; i < nodeCount; i++) {
          const n0 = nodes[i];
          const n1 = i === nodeCount - 1 && path.closed ? nodes[0] : nodes[i + 1];
          const u0 = n0.u;
          const u1 = i === nodeCount - 1 && path.closed ? uPeriods : n1.u;

          const ext0 = i === 0 && !path.closed ? -padHalfW * 0.35 : 0;
          const ext1 = i === nodeCount - 1 && !path.closed ? padHalfW * 0.35 : 0;

          const s0x = sx(n0.bx + n0.dirX * maxReach * minBandV) + n0.ny * -ext0;
          const s0y = sy(n0.by + n0.dirY * maxReach * minBandV) + n0.nx * ext0;
          const s1x = sx(n1.bx + n1.dirX * maxReach * minBandV) + n1.ny * -ext1;
          const s1y = sy(n1.by + n1.dirY * maxReach * minBandV) + n1.nx * ext1;

          const m0x = sx(n0.mx);
          const m0y = sy(n0.my);
          const m1x = sx(n1.mx);
          const m1y = sy(n1.my);

          const t0x = sx(n0.tx);
          const t0y = sy(n0.ty);
          const t1x = sx(n1.tx);
          const t1y = sy(n1.ty);

          rasterizeHeatTriangle(
            heatBuf, simW, simH,
            s0x, s0y, u0, minBandV, n0.endFade,
            s1x, s1y, u1, minBandV, n1.endFade,
            m1x, m1y, u1, 0.5, n1.endFade,
            tile, flow1, flow2, seedOffU, seedOffV, freqU,
            turbFactor, featherFactor, spreadFactor, heightBoost, phaseBase, path.closed, flameStyle,
            clarityFactor, flickerFactor, motionMode
          );
          rasterizeHeatTriangle(
            heatBuf, simW, simH,
            s0x, s0y, u0, minBandV, n0.endFade,
            m1x, m1y, u1, 0.5, n1.endFade,
            m0x, m0y, u0, 0.5, n0.endFade,
            tile, flow1, flow2, seedOffU, seedOffV, freqU,
            turbFactor, featherFactor, spreadFactor, heightBoost, phaseBase, path.closed, flameStyle,
            clarityFactor, flickerFactor, motionMode
          );

          rasterizeHeatTriangle(
            heatBuf, simW, simH,
            m0x, m0y, u0, 0.5, n0.endFade,
            m1x, m1y, u1, 0.5, n1.endFade,
            t1x, t1y, u1, 1.0, n1.endFade,
            tile, flow1, flow2, seedOffU, seedOffV, freqU,
            turbFactor, featherFactor, spreadFactor, heightBoost, phaseBase, path.closed, flameStyle,
            clarityFactor, flickerFactor, motionMode
          );
          rasterizeHeatTriangle(
            heatBuf, simW, simH,
            m0x, m0y, u0, 0.5, n0.endFade,
            t1x, t1y, u1, 1.0, n1.endFade,
            t0x, t0y, u0, 1.0, n0.endFade,
            tile, flow1, flow2, seedOffU, seedOffV, freqU,
            turbFactor, featherFactor, spreadFactor, heightBoost, phaseBase, path.closed, flameStyle,
            clarityFactor, flickerFactor, motionMode
          );
        }

        const lut = getFlameColorLUT(palette, path.additiveGlow, featherFactor, flameStyle, clarityFactor);
        const data = sim.imageData.data;
        const alphaScale = Math.max(0.1, Math.min(1, baseAlpha));
        const len = simW * simH;
        for (let i = 0; i < len; i++) {
          const h = heatBuf[i];
          const o = i * 4;
          if (h <= 0.01) {
            data[o] = 0;
            data[o + 1] = 0;
            data[o + 2] = 0;
            data[o + 3] = 0;
            continue;
          }
          const li = Math.min(255, Math.round(h * 255)) * 4;
          data[o] = lut[li];
          data[o + 1] = lut[li + 1];
          data[o + 2] = lut[li + 2];
          data[o + 3] = Math.round(lut[li + 3] * alphaScale);
        }

        sim.ctx.putImageData(sim.imageData, 0, 0);

        const prevSmooth = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(sim.canvas, 0, 0, simW, simH, bbMinX, bbMinY, bbW, bbH);
        ctx.imageSmoothingEnabled = prevSmooth;
      }

      // Soft additive incandescent bloom along flame cores when additiveGlow is enabled
      if (path.additiveGlow && path.glowIntensity > 24) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const bloomCount = Math.min(14, Math.max(4, Math.ceil(totalLength / 52)));
        for (let i = 0; i < bloomCount; i++) {
          const u = path.closed ? i / bloomCount : (i + 0.5) / bloomCount;
          const sm = interpolateSplineAtDist(samples, u * totalLength);
          const r1 = hash01(path.seed + i * 31.4);
          const pulse = 0.72 + 0.28 * Math.sin(phaseBase * 2 + r1 * tau);
          const normalAngle = Math.atan2(sm.normal.y, sm.normal.x);
          let diff = normalAngle - growthRad;
          while (diff > Math.PI) diff -= tau;
          while (diff < -Math.PI) diff += tau;
          const dir = growthRad + diff * adapt;
          const gx = sm.point.x + sm.normal.x * path.pathOffset + Math.cos(dir) * baseHeight * 0.28;
          const gy = sm.point.y + sm.normal.y * path.pathOffset + Math.sin(dir) * baseHeight * 0.28;
          const gr = Math.max(14, baseHeight * 0.55 * pulse);
          const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
          g.addColorStop(0, rgba(palette.inner, (path.glowIntensity / 100) * 0.16 * pulse));
          g.addColorStop(0.5, rgba(palette.glow, (path.glowIntensity / 100) * 0.08 * pulse));
          g.addColorStop(1, rgba(palette.glow, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(gx, gy, gr, 0, tau);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Continuous seamless golden energy ribbon trail (Video 1 VIP7 signature!)
    if (path.trailEnabled && samples.length >= 2) {
      drawSeamlessEnergyTrail(
        ctx,
        samples,
        totalLength,
        path,
        palette,
        refSize,
        widthScale,
        phaseBase,
        loopProgress,
        safeDur
      );
    }

    // Embers & Bokeh (Video 2 soft crimson radial bokeh / VIP7 golden dust / sharp spark streaks)
    if (path.emberDensity > 0) {
      const emberMult = flameStyle === 'crimson_embers' ? 1.55 : 1.1;
      const emberCount = Math.min(
        70,
        Math.round((path.emberDensity / 100) * Math.max(18, (totalLength / 14) * emberMult))
      );
      ctx.save();
      ctx.globalCompositeOperation = path.additiveGlow ? 'lighter' : 'screen';
      ctx.lineCap = 'round';

      for (let i = 0; i < emberCount; i++) {
        const eSeed = path.seed + 500 + i * 23.7;
        const r1 = hash01(eSeed);
        const r2 = hash01(eSeed + 4.3);
        const r3 = hash01(eSeed + 9.1);
        const r4 = hash01(eSeed + 15.2);
        const sm = interpolateSplineAtDist(samples, r1 * totalLength);
        const life = (loopProgress * cycles + r2) % 1;
        const prevLife = Math.max(0, life - 0.055);

        const normalAngle = Math.atan2(sm.normal.y, sm.normal.x);
        let diff = normalAngle - growthRad;
        while (diff > Math.PI) diff -= tau;
        while (diff < -Math.PI) diff += tau;
        const finalDir = growthRad + diff * adapt;

        const dirX = Math.cos(finalDir);
        const dirY = Math.sin(finalDir);
        const perpX = -dirY;
        const perpY = dirX;

        const maxTravel = baseHeight * (1.05 + spreadFactor * 1.15 + r3 * 0.65);
        const swayAt = (lf: number) =>
          Math.sin(lf * tau * (1.4 + Math.floor(r4 * 2)) + r1 * tau) *
            (6 + turbFactor * 24) *
            (0.28 + lf * 0.92) +
          bendFactor * lf * maxTravel * 0.55;

        const tNow = life * maxTravel;
        const tPrev = prevLife * maxTravel;
        const sNow = swayAt(life);
        const sPrev = swayAt(prevLife);

        const bx = sm.point.x + sm.normal.x * path.pathOffset;
        const by = sm.point.y + sm.normal.y * path.pathOffset;
        const ex = bx + dirX * tNow + perpX * sNow;
        const ey = by + dirY * tNow + perpY * sNow;
        const px = bx + dirX * tPrev + perpX * sPrev;
        const py = by + dirY * tPrev + perpY * sPrev;

        const eAlpha = Math.sin(life * Math.PI) * baseAlpha * (0.64 + r2 * 0.36);
        if (eAlpha <= 0.03) continue;

        const kind: 'bokeh' | 'gold_dust' | 'streaks' =
          emberStyle === 'mixed'
            ? i % 3 === 0
              ? 'bokeh'
              : i % 3 === 1
              ? 'gold_dust'
              : 'streaks'
            : emberStyle;

        if (kind === 'bokeh') {
          // Exact Video 2 signature: soft glowing crimson-red radial embers drifting cleanly upward!
          const radius = Math.max(4.5, (6.5 + r3 * 13) * emberSizeScale * (0.72 + (1 - life) * 0.36));
          const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, radius);
          g.addColorStop(0, rgba(palette.mid, eAlpha * 0.96));
          g.addColorStop(0.24, rgba(palette.outer, eAlpha * 0.78));
          g.addColorStop(0.62, rgba(palette.glow, eAlpha * 0.3));
          g.addColorStop(1, rgba(palette.outer, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(ex, ey, radius, 0, tau);
          ctx.fill();
        } else if (kind === 'gold_dust') {
          // Exact Video 1 (VIP7) floating bright gold dust & 4-point diamond glints!
          const rad = Math.max(1.2, (1.8 + r3 * 2.8) * emberSizeScale * (0.55 + Math.sin(life * Math.PI) * 0.55));
          const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, rad * 2.5);
          g.addColorStop(0, rgba('#ffffff', eAlpha));
          g.addColorStop(0.38, rgba(palette.inner, eAlpha * 0.68));
          g.addColorStop(1, rgba(palette.mid, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(ex, ey, rad * 2.5, 0, tau);
          ctx.fill();

          if (i % 2 === 0) {
            ctx.strokeStyle = rgba(palette.core, eAlpha * 0.85);
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(ex - rad * 2.0, ey);
            ctx.lineTo(ex + rad * 2.0, ey);
            ctx.moveTo(ex, ey - rad * 2.0);
            ctx.lineTo(ex, ey + rad * 2.0);
            ctx.stroke();
          }
        } else {
          const thickness = (1.1 + r3 * 2.1) * emberSizeScale * (1 - life * 0.52);
          ctx.strokeStyle = rgba(palette.mid, eAlpha * 0.68);
          ctx.lineWidth = thickness * 1.9;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          ctx.fillStyle = rgba(palette.core, eAlpha * 0.95);
          ctx.beginPath();
          ctx.arc(ex, ey, Math.max(0.75, thickness * 0.85), 0, tau);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    ctx.restore();
  }
}

/**
 * Applies realistic heat-haze displacement shimmer over the artwork directly around/above active flame paths.
 */
export function drawFlameHeatwaveDistortion(
  targetCtx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  layer: EditorLayer,
  timeSec: number,
  durationSec: number,
  padPx = 0,
  deformOpts?: FlameDeformOptions
) {
  const flameCfg = layer.other?.flame;
  if (!flameCfg || !flameCfg.enabled) return;
  const activeHeatPaths = flameCfg.paths.filter(
    (p) => !p.hidden && p.points.length >= 2 && p.heatwaveEnabled && p.heatwaveStrength > 0.2
  );
  if (activeHeatPaths.length === 0) return;

  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const tau = Math.PI * 2;

  for (const path of activeHeatPaths) {
    const deformed = remapFlamePoints(path.points, layer, timeSec, safeDur, deformOpts);
    const ptsPx = deformed.map((pt) => ({
      x: pt.x + padPx,
      y: pt.y + padPx,
    }));
    const { samples } = buildFlameSplineSamples(ptsPx, path.closed, 10);
    if (samples.length < 2) continue;

    // Bounding band around and slightly above the flame path where heat rises
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const bandHeight = Math.max(40, Math.min(layer.width, layer.height) * 0.38 * (path.height / 100 + 0.45));
    const margin = Math.max(18, path.heatwaveStrength * 3.5);
    for (const sm of samples) {
      minX = Math.min(minX, sm.point.x - margin);
      maxX = Math.max(maxX, sm.point.x + margin);
      minY = Math.min(minY, sm.point.y - bandHeight);
      maxY = Math.max(maxY, sm.point.y + margin * 0.65);
    }

    const bx = Math.max(0, Math.floor(minX));
    const by = Math.max(0, Math.floor(minY));
    const bw = Math.min(sourceCanvas.width - bx, Math.ceil(maxX - bx));
    const bh = Math.min(sourceCanvas.height - by, Math.ceil(maxY - by));
    if (bw < 6 || bh < 6) continue;

    const cycles = Math.max(1, Math.round(safeDur * Math.max(0.3, path.speed) * 1.4));
    const phase = loopProgress * tau * cycles;
    const amp = path.heatwaveStrength * 0.72;
    const slices = Math.min(28, Math.max(10, Math.round(bh / 5)));
    const sliceH = bh / slices;

    targetCtx.save();
    // Soft rounded clip path so heat distortion blends invisibly into calm artwork
    targetCtx.beginPath();
    targetCtx.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2);
    targetCtx.clip();

    for (let s = 0; s < slices; s++) {
      const sy = by + s * sliceH;
      const vNorm = s / Math.max(1, slices - 1); // 0 top, 1 bottom
      const envelope = Math.sin(vNorm * Math.PI);
      const dx =
        (Math.sin(vNorm * tau * 3.5 + phase) * 0.7 +
          Math.cos(vNorm * tau * 6.0 - phase * 2) * 0.3) *
        amp *
        envelope;
      targetCtx.drawImage(
        sourceCanvas,
        bx,
        sy,
        bw,
        sliceH + 0.8,
        bx - padPx + dx,
        sy - padPx,
        bw,
        sliceH + 0.8
      );
    }
    targetCtx.restore();
  }
}

/**
 * Renders an animated Flash / Strobe overlay alpha-clipped to the layer silhouette.
 */
export function drawFlashEffect(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  layer: EditorLayer,
  timeSec: number,
  durationSec: number,
  padPx = 0
) {
  const flash = layer.other?.flash;
  if (!flash || !flash.enabled) return;

  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const cycles = Math.max(1, Math.round(flash.frequency));
  const ph = (loopProgress * cycles) % 1;

  let strength = 0;
  if (flash.mode === 'strobe') {
    strength = ph < 0.16 ? 1 - ph / 0.16 : 0;
  } else if (flash.mode === 'double') {
    if (ph < 0.1) strength = Math.sin((ph / 0.1) * Math.PI);
    else if (ph > 0.18 && ph < 0.28) strength = Math.sin(((ph - 0.18) / 0.1) * Math.PI) * 0.85;
  } else {
    // smooth luminous pulse
    strength = Math.pow(0.5 + 0.5 * Math.sin(ph * Math.PI * 2), 2.2);
  }

  const alpha = Math.max(0, Math.min(1, strength * (flash.intensity / 100)));
  if (alpha <= 0.01) return;

  // Create tinted silhouette via tiny offscreen canvas so transparency stays 100% crisp
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const tintCanvas = document.createElement('canvas');
  tintCanvas.width = w;
  tintCanvas.height = h;
  const tctx = tintCanvas.getContext('2d')!;
  tctx.drawImage(sourceCanvas, 0, 0);
  tctx.globalCompositeOperation = 'source-in';
  tctx.fillStyle = flash.color || '#fff4c4';
  tctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = flash.blendMode === 'lighter' ? 'lighter' : 'screen';
  ctx.globalAlpha = alpha;
  ctx.drawImage(tintCanvas, -padPx, -padPx);
  ctx.restore();
}

/**
 * Renders RGB chromatic aberration split + horizontal scanline glitch displacement.
 */
export function drawGlitchEffect(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  layer: EditorLayer,
  timeSec: number,
  durationSec: number,
  padPx = 0
) {
  const glitch = layer.other?.glitch;
  if (!glitch || !glitch.enabled) return;

  const safeDur = Math.max(0.2, durationSec);
  const loopProgress = (((timeSec % safeDur) + safeDur) % safeDur) / safeDur;
  const cycles = Math.max(1, Math.round(glitch.frequency));
  const ph = (loopProgress * cycles) % 1;

  // Burst envelope so glitch strikes sharply & cleanly like video 0:11
  const burst =
    (ph > 0.08 && ph < 0.24) || (ph > 0.56 && ph < 0.68) || (ph > 0.85 && ph < 0.94)
      ? 1.0
      : 0.22;
  const ampScale = (glitch.intensity / 100) * burst;
  if (ampScale <= 0.03) return;

  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const stepSeed = Math.floor(loopProgress * safeDur * 18);
  const shiftX = Math.max(1, glitch.rgbSplit) * ampScale * (hash01(stepSeed + 1.3) > 0.5 ? 1 : -1);

  // Subtle cyan & magenta tinted silhouette splits
  const makeChannel = (color: string) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const cctx = c.getContext('2d')!;
    cctx.drawImage(sourceCanvas, 0, 0);
    cctx.globalCompositeOperation = 'source-in';
    cctx.fillStyle = color;
    cctx.fillRect(0, 0, w, h);
    return c;
  };

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = Math.min(0.65, 0.5 * ampScale);
  ctx.drawImage(makeChannel('#00f0ff'), -padPx - shiftX, -padPx);
  ctx.drawImage(makeChannel('#ff1e6b'), -padPx + shiftX, -padPx);
  ctx.restore();

  // Horizontal displaced glitch slices
  const sliceCount = Math.max(2, Math.min(20, Math.round(glitch.sliceCount)));
  ctx.save();
  for (let i = 0; i < sliceCount; i++) {
    const r = hash01(stepSeed * 7.1 + i * 19.3);
    if (r < 0.45 && burst < 0.5) continue;
    const sy = Math.floor(hash01(stepSeed * 11.7 + i * 37.9) * h);
    const sh = Math.max(3, Math.floor((0.025 + hash01(i * 13.1 + stepSeed) * 0.08) * h));
    const dx = (hash01(stepSeed * 3.7 + i * 29.1) - 0.5) * 2 * (8 + glitch.rgbSplit * 2.2) * ampScale;
    ctx.drawImage(
      sourceCanvas,
      0,
      sy,
      w,
      Math.min(sh, h - sy),
      -padPx + dx,
      -padPx + sy,
      w,
      Math.min(sh, h - sy)
    );
  }
  ctx.restore();

  // Faint CRT scanline overlay clipped to artwork
  if (glitch.scanlineAlpha > 2) {
    ctx.save();
    ctx.globalAlpha = (glitch.scanlineAlpha / 100) * Math.min(1, ampScale + 0.25);
    ctx.fillStyle = '#000000';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(-padPx, -padPx + y, w, 1.2);
    }
    ctx.restore();
  }
}

/**
 * Draws interactive Pen-Path Flame curves and draggable control nodes onto the editor canvas.
 * Matches the crisp blue-ringed dark-centered dots & smooth guide curve from the reference video.
 */
export function drawFlamePathOverlays(
  ctx: CanvasRenderingContext2D,
  layer: EditorLayer,
  tool: CanvasToolMode,
  invScale: number
) {
  const flame = layer.other?.flame;
  if (!flame) return;
  const isDrawingFlame = tool === 'flame-path';
  if (!flame.showGuides && !isDrawingFlame) return;
  if (flame.paths.length === 0) return;

  flame.paths.forEach((path, pIdx) => {
    if (path.hidden && !isDrawingFlame) return;
    if (path.points.length === 0) return;

    const isActive = path.id === flame.activePathId;
    const ptsPx = path.points.map((pt) => ({
      x: pt.x * layer.width,
      y: pt.y * layer.height,
    }));

    ctx.save();

    // Smooth spline curve guide line
    if (ptsPx.length >= 2) {
      const { samples } = buildFlameSplineSamples(ptsPx, path.closed, 12);
      ctx.beginPath();
      samples.forEach((sm, idx) => {
        if (idx === 0) ctx.moveTo(sm.point.x, sm.point.y);
        else ctx.lineTo(sm.point.x, sm.point.y);
      });
      if (path.closed) ctx.closePath();

      // Subtle dark backing stroke for contrast over bright glowing flames
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.lineWidth = (isActive ? 3.2 : 2.2) * invScale;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.strokeStyle = isActive ? '#e0e7ff' : 'rgba(148, 163, 184, 0.65)';
      ctx.lineWidth = (isActive ? 1.6 : 1.1) * invScale;
      if (!path.completed && isDrawingFlame && isActive) {
        ctx.setLineDash([4 * invScale, 3 * invScale]);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Draggable waypoint dots (matching the video's sleek black-filled, blue-rimmed dots!)
    ptsPx.forEach((pt, idx) => {
      const isFirst = idx === 0;
      const isLast = idx === ptsPx.length - 1;
      const radius = (isActive ? (isFirst || isLast ? 4.8 : 4.1) : 3.2) * invScale;

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = isActive
        ? isLast && isDrawingFlame
          ? '#60a5fa'
          : '#090d16'
        : '#1e293b';
      ctx.fill();
      ctx.strokeStyle = isActive
        ? isFirst && !path.closed && isDrawingFlame && ptsPx.length >= 3
          ? '#facc15'
          : '#3b82f6'
        : 'rgba(96, 165, 250, 0.65)';
      ctx.lineWidth = (isActive ? 1.9 : 1.3) * invScale;
      ctx.stroke();
    });

    // Small subtle path badge near first node when multiple paths exist
    if (flame.paths.length > 1 && isActive && ptsPx.length > 0) {
      const label = `#${pIdx + 1}`;
      ctx.font = `bold ${Math.round(9 * invScale)}px sans-serif`;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(ptsPx[0].x + 6 * invScale, ptsPx[0].y - 16 * invScale, 16 * invScale, 12 * invScale);
      ctx.fillStyle = '#93c5fd';
      ctx.fillText(label, ptsPx[0].x + 8.5 * invScale, ptsPx[0].y - 7 * invScale);
    }

    ctx.restore();
  });
}

// ---------------------------------------------------------------------------
// AUTOMATIC LAYER OUTER-CONTOUR TRACER (Alpha Silhouette + Solid BG Fallback)
// ---------------------------------------------------------------------------

function perpDistance(pt: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  return Math.hypot(pt.x - (a.x + dx * t), pt.y - (a.y + dy * t));
}

function rdpOpen(pts: Point2D[], eps: number): Point2D[] {
  if (pts.length <= 2) return pts;
  const first = pts[0];
  const last = pts[pts.length - 1];
  let maxDist = -1;
  let maxIdx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpDistance(pts[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }
  if (maxDist > eps) {
    const left = rdpOpen(pts.slice(0, maxIdx + 1), eps);
    const right = rdpOpen(pts.slice(maxIdx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function simplifyClosedContour(raw: Point2D[], maxDim: number, maxNodes = 64): Point2D[] {
  if (raw.length <= 4) return raw;
  // Find point farthest from raw[0] to split closed loop cleanly into two open arcs
  let farIdx = Math.floor(raw.length / 2);
  let maxD = -1;
  for (let i = 1; i < raw.length; i++) {
    const d = Math.hypot(raw[i].x - raw[0].x, raw[i].y - raw[0].y);
    if (d > maxD) {
      maxD = d;
      farIdx = i;
    }
  }
  const chainA = raw.slice(0, farIdx + 1);
  const chainB = [...raw.slice(farIdx), raw[0]];

  let eps = Math.max(0.9, maxDim * 0.0085);
  let simplified: Point2D[] = [];
  for (let attempt = 0; attempt < 8; attempt++) {
    const a = rdpOpen(chainA, eps);
    const b = rdpOpen(chainB, eps);
    simplified = [...a.slice(0, -1), ...b.slice(0, -1)];
    if (simplified.length > maxNodes) {
      eps *= 1.32;
    } else if (simplified.length < 8 && eps > 0.55) {
      eps *= 0.68;
    } else {
      break;
    }
  }
  // Ensure we don't drop below a valid closed triangle
  if (simplified.length < 3) {
    const step = Math.max(1, Math.floor(raw.length / 8));
    simplified = raw.filter((_, idx) => idx % step === 0).slice(0, 12);
  }
  return simplified;
}

function traceMooreContour(
  mask: Uint8Array,
  gridW: number,
  gridH: number,
  startX: number,
  startY: number
): Point2D[] {
  // 8-neighbor CW offsets in screen coordinates (Y pointing down)
  const dx = [0, 1, 1, 1, 0, -1, -1, -1];
  const dy = [-1, -1, 0, 1, 1, 1, 0, -1];

  const contour: Point2D[] = [{ x: startX, y: startY }];
  let cx = startX;
  let cy = startY;
  // Since start is topmost-leftmost pixel, West neighbor (dir 6) is guaranteed empty
  let prevEmptyDir = 6;
  const maxSteps = Math.max(64, gridW * gridH * 4);

  // Track first step after start for Jacob's stopping criterion
  let firstNextX = -1;
  let firstNextY = -1;

  for (let step = 0; step < maxSteps; step++) {
    let found = false;
    let nextDir = 0;
    let nx = cx;
    let ny = cy;
    // Search CW starting right after previous empty neighbor
    for (let k = 1; k <= 8; k++) {
      const dir = (prevEmptyDir + k) & 7;
      const tx = cx + dx[dir];
      const ty = cy + dy[dir];
      if (tx >= 0 && tx < gridW && ty >= 0 && ty < gridH && mask[ty * gridW + tx] === 1) {
        nx = tx;
        ny = ty;
        nextDir = dir;
        found = true;
        break;
      }
    }
    if (!found) break;

    if (step === 0) {
      firstNextX = nx;
      firstNextY = ny;
    } else if (cx === startX && cy === startY && nx === firstNextX && ny === firstNextY) {
      break;
    }

    contour.push({ x: nx, y: ny });
    // Previous empty pixel relative to new pixel (nx, ny) is opposite of step + 1
    prevEmptyDir = (nextDir + 5) & 7;
    cx = nx;
    cy = ny;
  }

  return contour;
}

/**
 * Extracts accurate normalized outer contour polygons ([0..1, 0..1]) from an RGBA image buffer.
 * Supports transparent PNG silhouettes and opaque images with a uniform border background.
 * Enforces CCW winding in screen space so `buildFlameSplineSamples` normals ALWAYS point outward!
 */
export function traceOuterContoursFromRgba(
  rgbaData: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  options?: { alphaThreshold?: number; maxContours?: number; maxNodes?: number }
): Point2D[][] {
  if (width < 2 || height < 2) return [];
  const alphaThreshold = options?.alphaThreshold ?? 32;
  const maxContours = options?.maxContours ?? 3;
  const maxNodes = options?.maxNodes ?? 64;

  const pad = 2;
  const gw = width + pad * 2;
  const gh = height + pad * 2;
  const mask = new Uint8Array(gw * gh);

  // Detect whether image has meaningful transparency
  let transparentCount = 0;
  const totalPx = width * height;
  for (let i = 3; i < totalPx * 4; i += 4) {
    if (rgbaData[i] < alphaThreshold) transparentCount++;
  }

  if (transparentCount > totalPx * 0.01) {
    // Standard transparent PNG artwork silhouette
    for (let y = 0; y < height; y++) {
      const dstRow = (y + pad) * gw + pad;
      const srcRow = y * width * 4;
      for (let x = 0; x < width; x++) {
        if (rgbaData[srcRow + x * 4 + 3] >= alphaThreshold) {
          mask[dstRow + x] = 1;
        }
      }
    }
  } else {
    // Opaque image: check if all 4 corners share a uniform background color
    const sample = (x: number, y: number): [number, number, number] => {
      const idx = (y * width + x) * 4;
      return [rgbaData[idx], rgbaData[idx + 1], rgbaData[idx + 2]];
    };
    const c0 = sample(0, 0);
    const c1 = sample(width - 1, 0);
    const c2 = sample(0, height - 1);
    const c3 = sample(width - 1, height - 1);
    const avg: [number, number, number] = [
      (c0[0] + c1[0] + c2[0] + c3[0]) / 4,
      (c0[1] + c1[1] + c2[1] + c3[1]) / 4,
      (c0[2] + c1[2] + c2[2] + c3[2]) / 4,
    ];
    const dist = (rgb: [number, number, number]) =>
      Math.hypot(rgb[0] - avg[0], rgb[1] - avg[1], rgb[2] - avg[2]);

    const hasUniformBg =
      dist(c0) < 38 && dist(c1) < 38 && dist(c2) < 38 && dist(c3) < 38;

    if (!hasUniformBg) {
      // Full-bleed opaque layer: trace the crisp outer border perimeter (CCW)
      return [
        [
          { x: 0.01, y: 0.01 },
          { x: 0.01, y: 0.5 },
          { x: 0.01, y: 0.99 },
          { x: 0.5, y: 0.99 },
          { x: 0.99, y: 0.99 },
          { x: 0.99, y: 0.5 },
          { x: 0.99, y: 0.01 },
          { x: 0.5, y: 0.01 },
        ],
      ];
    }

    // Flood-fill uniform background from edges so interior matching colors stay solid
    const bgVisited = new Uint8Array(totalPx);
    const queue = new Int32Array(totalPx);
    let head = 0;
    let tail = 0;
    const tryPush = (x: number, y: number) => {
      const idx = y * width + x;
      if (bgVisited[idx]) return;
      const o = idx * 4;
      const d = Math.hypot(
        rgbaData[o] - avg[0],
        rgbaData[o + 1] - avg[1],
        rgbaData[o + 2] - avg[2]
      );
      if (d <= 44) {
        bgVisited[idx] = 1;
        queue[tail++] = idx;
      }
    };
    for (let x = 0; x < width; x++) {
      tryPush(x, 0);
      tryPush(x, height - 1);
    }
    for (let y = 1; y < height - 1; y++) {
      tryPush(0, y);
      tryPush(width - 1, y);
    }
    while (head < tail) {
      const idx = queue[head++];
      const x = idx % width;
      const y = (idx - x) / width;
      if (x > 0) tryPush(x - 1, y);
      if (x + 1 < width) tryPush(x + 1, y);
      if (y > 0) tryPush(x, y - 1);
      if (y + 1 < height) tryPush(x, y + 1);
    }
    for (let y = 0; y < height; y++) {
      const dstRow = (y + pad) * gw + pad;
      for (let x = 0; x < width; x++) {
        if (!bgVisited[y * width + x]) mask[dstRow + x] = 1;
      }
    }
  }

  // Label connected components to ignore tiny stray specks and support multi-part silhouettes
  const labels = new Int32Array(gw * gh);
  const components: Array<{ label: number; area: number; startX: number; startY: number }> = [];
  const bfsQueue = new Int32Array(gw * gh);
  let currentLabel = 0;

  for (let y = 1; y < gh - 1; y++) {
    for (let x = 1; x < gw - 1; x++) {
      const idx = y * gw + x;
      if (mask[idx] !== 1 || labels[idx] !== 0) continue;
      currentLabel++;
      let area = 0;
      let head = 0;
      let tail = 0;
      labels[idx] = currentLabel;
      bfsQueue[tail++] = idx;
      while (head < tail) {
        const cur = bfsQueue[head++];
        area++;
        const cx = cur % gw;
        const cy = (cur - cx) / gw;
        const neighbors = [
          cur - 1,
          cur + 1,
          cur - gw,
          cur + gw,
          cur - gw - 1,
          cur - gw + 1,
          cur + gw - 1,
          cur + gw + 1,
        ];
        for (let n = 0; n < 8; n++) {
          const ni = neighbors[n];
          if (mask[ni] === 1 && labels[ni] === 0) {
            labels[ni] = currentLabel;
            bfsQueue[tail++] = ni;
          }
        }
        // Keep TS happy about bounds (2px zero pad guarantees safe neighbor access)
        void cx;
        void cy;
      }
      components.push({ label: currentLabel, area, startX: x, startY: y });
    }
  }

  if (components.length === 0) return [];
  components.sort((a, b) => b.area - a.area);
  const largestArea = components[0].area;
  const minKeepArea = Math.max(20, largestArea * 0.14);
  const chosen = components.filter((c) => c.area >= minKeepArea).slice(0, maxContours);

  const compMask = new Uint8Array(gw * gh);
  const results: Point2D[][] = [];
  const normDenomX = Math.max(1, width - 1);
  const normDenomY = Math.max(1, height - 1);
  const maxDim = Math.max(width, height);

  for (const comp of chosen) {
    compMask.fill(0);
    for (let i = 0; i < labels.length; i++) {
      if (labels[i] === comp.label) compMask[i] = 1;
    }

    const raw = traceMooreContour(compMask, gw, gh, comp.startX, comp.startY);
    if (raw.length < 4) continue;

    // Normalize into [0..1, 0..1] inside original image bounds
    const simplified = simplifyClosedContour(raw, maxDim, maxNodes).map((p) => ({
      x: Math.max(0, Math.min(1, (p.x - pad) / normDenomX)),
      y: Math.max(0, Math.min(1, (p.y - pad) / normDenomY)),
    }));

    if (simplified.length < 3) continue;

    // Enforce CCW winding in screen coords (Y down -> signedArea < 0) so normals point OUTWARD
    let signedArea = 0;
    for (let i = 0; i < simplified.length; i++) {
      const a = simplified[i];
      const b = simplified[(i + 1) % simplified.length];
      signedArea += a.x * b.y - b.x * a.y;
    }
    if (signedArea > 0) {
      simplified.reverse();
    }

    results.push(simplified);
  }

  return results;
}

/**
 * Loads a layer's image source onto an offscreen canvas and extracts accurate outer contour paths
 * ready to be turned into glowing closed FlamePath objects.
 */
export async function loadAndTraceLayerContours(
  imageSrc: string,
  options?: { maxDim?: number; alphaThreshold?: number; maxContours?: number; maxNodes?: number }
): Promise<Point2D[][]> {
  if (typeof document === 'undefined' || !imageSrc) return [];

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load layer image'));
    el.src = imageSrc;
  });

  const natW = Math.max(1, img.naturalWidth || img.width);
  const natH = Math.max(1, img.naturalHeight || img.height);
  const maxDim = options?.maxDim ?? 180;
  const scale = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(8, Math.round(natW * scale));
  const h = Math.max(8, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  return traceOuterContoursFromRgba(imgData.data, w, h, options);
}

