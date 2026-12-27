import type {
  EditorLayer,
  Locale,
  ParticleDynamicMode,
  ParticleShape,
  SequenceLibraryItem,
} from '../types/svga';
import {
  createDefaultBasic,
  createDefaultDisplacement,
  createDefaultGlow,
  createDefaultLightning,
  createDefaultParticle,
  createDefaultSweep,
  createDefaultTyndallLight,
} from './math';
import {
  VFX_CATALOG,
  getVfxDisplayName,
  materializeVfxPreset,
  type VfxCategoryId,
  type VfxPresetDescriptor,
} from './vfxLibrary';

export type AiEffectKind =
  | 'wings_pair'
  | 'sequence'
  | 'particle'
  | 'lightning'
  | 'flame_path'
  | 'light'
  | 'custom_svg';

export type AiEffectPlacement =
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'around'
  | 'center'
  | 'behind'
  | 'front';

export interface AiEffectPalette {
  primary: string;
  secondary: string;
  accent: string;
}

export interface AiPlannedEffectItem {
  id: string;
  enabled: boolean;
  kind: AiEffectKind;
  label: string;
  category: Exclude<VfxCategoryId, 'all'>;
  query: string;
  placement: AiEffectPlacement;
  layerOrder: 'front' | 'back';
  targetLayerId?: string | null;
  presetId?: string;
  presetName?: string;
  sourceFormat:
    | 'vfx-library'
    | 'svg-smil'
    | 'svg-css'
    | 'lottie'
    | 'svga'
    | 'gif-webp'
    | 'png-sequence'
    | 'procedural-particle'
    | 'procedural-lightning'
    | 'procedural-light';
  sizeRatio: number; // relative to anchor min dimension
  offsetXRatio: number; // -0.6..0.6
  offsetYRatio: number; // -0.6..0.6
  opacity: number; // 0.1..1
  speed: number; // 0.3..3.0
  rotation: number; // -180..180
  reverse: boolean;
  flipX: boolean;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  particleMode?: ParticleDynamicMode;
  particleShape?: ParticleShape;
  particleCount?: number;
  customSvg?: string;
  customFrames?: string[];
  frameCount?: number;
  aspectRatio?: number; // w / h
}

export interface AiEffectsPlanResult {
  summary: string;
  palette: AiEffectPalette;
  items: AiPlannedEffectItem[];
  source: 'gemini' | 'local';
}

const VALID_CATEGORIES = new Set<Exclude<VfxCategoryId, 'all'>>([
  'mythic',
  'fire',
  'lightning',
  'magic',
  'sparkle',
  'fireworks',
  'water',
  'smoke',
  'hearts',
  'royal',
  'cosmic',
  'neon',
  'petals',
]);

const VALID_PLACEMENTS = new Set<AiEffectPlacement>([
  'top',
  'bottom',
  'left',
  'right',
  'around',
  'center',
  'behind',
  'front',
]);

const VALID_KINDS = new Set<AiEffectKind>([
  'wings_pair',
  'sequence',
  'particle',
  'lightning',
  'flame_path',
  'light',
  'custom_svg',
]);

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function safeHexColor(val: string | undefined, fallback: string): string {
  if (!val) return fallback;
  const trimmed = val.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

/**
 * Strips potentially unsafe nodes/attributes from user-supplied or AI-generated SVG markup
 * while keeping shapes, gradients, filters, SMIL animations, and CSS @keyframes intact.
 */
export function sanitizeSvgMarkup(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  let svg = raw.trim();
  if (!/<svg[\s>]/i.test(svg)) return '';
  if (svg.length > 150_000) svg = svg.slice(0, 150_000);
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<script[^>]*\/>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[^>]*>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '')
    .replace(/(?:href|xlink:href)\s*=\s*(?:"\s*data:text\/html[^"]*"|'\s*data:text\/html[^']*')/gi, '');
  if (!/xmlns\s*=/i.test(svg)) {
    svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return svg;
}

export function detectSvgAnimationFormat(svg: string): 'svg-smil' | 'svg-css' {
  if (/<animate(?:Transform|Motion|Color)?\b|<set\b/i.test(svg)) return 'svg-smil';
  return 'svg-css';
}

/**
 * Generates clean, looping, transparent animated SVG (SMIL) markup when the user requests
 * a custom animated motif or when no exact library asset fits.
 */
export function generateProceduralAnimatedSvg(
  motif: 'wing' | 'flame' | 'stars' | 'smoke' | 'magic-ring' | 'lightning-ring',
  palette: AiEffectPalette,
  durationSec = 3
): string {
  const dur = Math.max(1, Math.min(8, Number(durationSec) || 3)).toFixed(2);
  const c1 = safeHexColor(palette.primary, '#fbbf24');
  const c2 = safeHexColor(palette.secondary, '#f97316');
  const c3 = safeHexColor(palette.accent, '#fef08a');

  if (motif === 'wing') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220" width="220" height="220">
  <defs>
    <linearGradient id="wgMain" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c3}" stop-opacity="0.98"/>
      <stop offset="48%" stop-color="${c1}" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="${c2}" stop-opacity="0.72"/>
    </linearGradient>
    <linearGradient id="wgTip" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${c3}" stop-opacity="1"/>
      <stop offset="100%" stop-color="${c1}" stop-opacity="0.25"/>
    </linearGradient>
    <filter id="wgGlow" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="3.5" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <g filter="url(#wgGlow)">
    <g>
      <animateTransform attributeName="transform" type="rotate" values="0 28 135; -11 28 135; 0 28 135; 6 28 135; 0 28 135" dur="${dur}s" repeatCount="indefinite"/>
      <path d="M26 136 C60 88, 125 38, 198 18 C176 58, 134 86, 86 112 C128 96, 170 76, 206 60 C178 96, 136 122, 82 138 C126 130, 162 118, 192 106 C158 138, 110 156, 60 158 Z" fill="url(#wgMain)" stroke="${c3}" stroke-width="1.5"/>
      <path d="M36 138 C76 116, 128 84, 180 42" stroke="url(#wgTip)" stroke-width="2.6" fill="none" stroke-linecap="round" opacity="0.9">
        <animate attributeName="opacity" values="0.6;1;0.6" dur="${dur}s" repeatCount="indefinite"/>
      </path>
      <path d="M44 146 C86 132, 136 108, 182 80" stroke="url(#wgTip)" stroke-width="2.1" fill="none" stroke-linecap="round" opacity="0.8"/>
      <path d="M52 154 C94 146, 138 132, 174 114" stroke="${c3}" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="0.72"/>
      <path d="M32 142 C46 168, 86 184, 136 178 C110 168, 82 162, 60 156 Z" fill="${c2}" opacity="0.68"/>
      <circle cx="192" cy="24" r="3" fill="${c3}">
        <animate attributeName="r" values="1.5;4.2;1.5" dur="${(Number(dur) / 2).toFixed(2)}s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0.3;1;0.3" dur="${(Number(dur) / 2).toFixed(2)}s" repeatCount="indefinite"/>
      </circle>
      <circle cx="184" cy="96" r="2.2" fill="#ffffff">
        <animate attributeName="r" values="0.8;3.2;0.8" dur="${(Number(dur) / 1.5).toFixed(2)}s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0.2;0.95;0.2" dur="${(Number(dur) / 1.5).toFixed(2)}s" repeatCount="indefinite"/>
      </circle>
    </g>
  </g>
</svg>`;
  }

  if (motif === 'flame') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">
  <defs>
    <linearGradient id="flOuter" x1="0%" y1="100%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="${c2}" stop-opacity="0.95"/>
      <stop offset="55%" stop-color="${c1}" stop-opacity="0.9"/>
      <stop offset="100%" stop-color="${c3}" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="flInner" x1="0%" y1="100%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
      <stop offset="60%" stop-color="${c3}" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="${c1}" stop-opacity="0"/>
    </linearGradient>
    <filter id="flGlow" x="-20%" y="-30%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="4" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <g filter="url(#flGlow)">
    <path d="M20 150 Q45 78 68 106 Q92 38 120 82 Q148 30 172 104 Q198 70 220 150 Z" fill="url(#flOuter)">
      <animate attributeName="d" dur="${dur}s" repeatCount="indefinite"
        values="M20 150 Q45 78 68 106 Q92 38 120 82 Q148 30 172 104 Q198 70 220 150 Z;
                M20 150 Q40 52 72 96 Q98 18 122 70 Q152 46 176 92 Q204 54 220 150 Z;
                M20 150 Q45 78 68 106 Q92 38 120 82 Q148 30 172 104 Q198 70 220 150 Z"/>
    </path>
    <path d="M58 150 Q80 96 100 112 Q120 58 142 110 Q162 90 182 150 Z" fill="url(#flInner)" opacity="0.9">
      <animate attributeName="d" dur="${(Number(dur) * 0.75).toFixed(2)}s" repeatCount="indefinite"
        values="M58 150 Q80 96 100 112 Q120 58 142 110 Q162 90 182 150 Z;
                M58 150 Q76 74 102 102 Q122 40 144 98 Q166 72 182 150 Z;
                M58 150 Q80 96 100 112 Q120 58 142 110 Q162 90 182 150 Z"/>
    </path>
    <circle cx="88" cy="110" r="3" fill="${c3}">
      <animate attributeName="cy" values="130;35;130" dur="${dur}s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="0;1;0" dur="${dur}s" repeatCount="indefinite"/>
    </circle>
    <circle cx="152" cy="120" r="2.6" fill="#fff">
      <animate attributeName="cy" values="138;28;138" dur="${(Number(dur) * 0.85).toFixed(2)}s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="0;0.95;0" dur="${(Number(dur) * 0.85).toFixed(2)}s" repeatCount="indefinite"/>
    </circle>
  </g>
</svg>`;
  }

  if (motif === 'smoke') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220" width="220" height="220">
  <defs>
    <radialGradient id="smG1" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${c3}" stop-opacity="0.46"/>
      <stop offset="55%" stop-color="${c1}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${c2}" stop-opacity="0"/>
    </radialGradient>
    <filter id="smBlur"><feGaussianBlur stdDeviation="8"/></filter>
  </defs>
  <g filter="url(#smBlur)">
    <ellipse cx="90" cy="148" rx="60" ry="38" fill="url(#smG1)">
      <animate attributeName="cx" values="70;110;70" dur="${dur}s" repeatCount="indefinite"/>
      <animate attributeName="cy" values="156;96;156" dur="${dur}s" repeatCount="indefinite"/>
      <animate attributeName="rx" values="52;74;52" dur="${dur}s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="0.2;0.75;0.2" dur="${dur}s" repeatCount="indefinite"/>
    </ellipse>
    <ellipse cx="140" cy="134" rx="54" ry="36" fill="url(#smG1)">
      <animate attributeName="cx" values="150;105;150" dur="${(Number(dur) * 1.1).toFixed(2)}s" repeatCount="indefinite"/>
      <animate attributeName="cy" values="148;78;148" dur="${(Number(dur) * 1.1).toFixed(2)}s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="0.28;0.8;0.28" dur="${(Number(dur) * 1.1).toFixed(2)}s" repeatCount="indefinite"/>
    </ellipse>
    <ellipse cx="110" cy="112" rx="68" ry="44" fill="url(#smG1)">
      <animateTransform attributeName="transform" type="rotate" values="0 110 112; 360 110 112" dur="${(Number(dur) * 2).toFixed(2)}s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="0.18;0.52;0.18" dur="${dur}s" repeatCount="indefinite"/>
    </ellipse>
  </g>
</svg>`;
  }

  if (motif === 'lightning-ring') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220" width="220" height="220">
  <defs>
    <filter id="ltG" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="3" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <g filter="url(#ltG)" fill="none" stroke-linecap="round">
    <circle cx="110" cy="110" r="82" stroke="${c2}" stroke-width="2" stroke-dasharray="18 14 8 12" opacity="0.72">
      <animateTransform attributeName="transform" type="rotate" from="0 110 110" to="360 110 110" dur="${dur}s" repeatCount="indefinite"/>
    </circle>
    <polyline points="26,110 42,96 38,80 58,64 68,48 90,34 110,24" stroke="${c3}" stroke-width="2.6">
      <animate attributeName="opacity" values="0.15;1;0.2;0.95;0.15" dur="${(Number(dur) * 0.5).toFixed(2)}s" repeatCount="indefinite"/>
    </polyline>
    <polyline points="194,110 180,126 184,142 162,158 148,176 126,184 110,196" stroke="${c1}" stroke-width="2.8">
      <animate attributeName="opacity" values="0.9;0.12;1;0.22;0.9" dur="${(Number(dur) * 0.5).toFixed(2)}s" repeatCount="indefinite"/>
    </polyline>
    <polyline points="110,24 134,36 146,52 168,58 178,78 194,104" stroke="${c3}" stroke-width="2.2">
      <animate attributeName="opacity" values="0.2;0.95;0.1;0.85;0.2" dur="${(Number(dur) * 0.6).toFixed(2)}s" repeatCount="indefinite"/>
    </polyline>
  </g>
</svg>`;
  }

  if (motif === 'stars') {
    const pts = [
      { cx: 38, cy: 48, r: 10, d: 0 },
      { cx: 182, cy: 52, r: 12, d: 0.4 },
      { cx: 112, cy: 22, r: 9, d: 0.8 },
      { cx: 192, cy: 128, r: 8, d: 0.2 },
      { cx: 30, cy: 138, r: 11, d: 0.6 },
      { cx: 110, cy: 196, r: 10, d: 1.0 },
    ];
    const stars = pts
      .map(
        (p, idx) => `<g transform="translate(${p.cx} ${p.cy})">
      <path d="M0 ${-p.r} L${p.r * 0.22} ${-p.r * 0.22} L${p.r} 0 L${p.r * 0.22} ${p.r * 0.22} L0 ${p.r} L${-p.r * 0.22} ${p.r * 0.22} L${-p.r} 0 L${-p.r * 0.22} ${-p.r * 0.22} Z" fill="${idx % 2 === 0 ? c3 : c1}">
        <animateTransform attributeName="transform" type="scale" values="0.25;1.2;0.25" dur="${(Number(dur) * (0.65 + (idx % 3) * 0.15)).toFixed(2)}s" begin="${p.d}s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0.15;1;0.15" dur="${(Number(dur) * (0.65 + (idx % 3) * 0.15)).toFixed(2)}s" begin="${p.d}s" repeatCount="indefinite"/>
      </path>
    </g>`
      )
      .join('\n  ');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220" width="220" height="220">
  <defs><filter id="stG"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
  <g filter="url(#stG)">${stars}</g>
</svg>`;
  }

  // magic-ring default
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220" width="220" height="220">
  <defs>
    <filter id="mrG" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="2.8" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <g filter="url(#mrG)" fill="none">
    <circle cx="110" cy="110" r="88" stroke="${c1}" stroke-width="2.2" stroke-dasharray="12 8">
      <animateTransform attributeName="transform" type="rotate" from="0 110 110" to="360 110 110" dur="${dur}s" repeatCount="indefinite"/>
    </circle>
    <circle cx="110" cy="110" r="70" stroke="${c2}" stroke-width="1.6" stroke-dasharray="6 10">
      <animateTransform attributeName="transform" type="rotate" from="360 110 110" to="0 110 110" dur="${dur}s" repeatCount="indefinite"/>
    </circle>
    <polygon points="110,30 179,150 41,150" stroke="${c3}" stroke-width="1.4" opacity="0.7">
      <animateTransform attributeName="transform" type="rotate" from="0 110 110" to="360 110 110" dur="${(Number(dur) * 1.5).toFixed(2)}s" repeatCount="indefinite"/>
    </polygon>
  </g>
</svg>`;
}

/**
 * Extracts a harmonious dominant palette from an image data URL or live canvas snapshot.
 */
export async function extractDominantPalette(dataUrl: string | null): Promise<AiEffectPalette> {
  const fallback: AiEffectPalette = {
    primary: '#fbbf24',
    secondary: '#f97316',
    accent: '#fef08a',
  };
  if (!dataUrl || typeof document === 'undefined') return fallback;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('load failed'));
      el.src = dataUrl;
    });
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 48;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fallback;
    ctx.drawImage(img, 0, 0, 48, 48);
    const data = ctx.getImageData(0, 0, 48, 48).data;

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let weightSum = 0;
    let bestSatR = 251;
    let bestSatG = 191;
    let bestSatB = 36;
    let bestSat = -1;

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 40) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const lum = (mx + mn) / 2;
      if (lum < 25 || lum > 245) continue;
      const sat = mx - mn;
      const w = (sat + 12) * (a / 255);
      rSum += r * w;
      gSum += g * w;
      bSum += b * w;
      weightSum += w;
      if (sat > bestSat) {
        bestSat = sat;
        bestSatR = r;
        bestSatG = g;
        bestSatB = b;
      }
    }

    if (weightSum < 1) return fallback;
    const toHex = (n: number) =>
      Math.max(0, Math.min(255, Math.round(n)))
        .toString(16)
        .padStart(2, '0');
    const primary = `#${toHex(bestSatR)}${toHex(bestSatG)}${toHex(bestSatB)}`;
    const avgR = rSum / weightSum;
    const avgG = gSum / weightSum;
    const avgB = bSum / weightSum;
    const secondary = `#${toHex(avgR * 0.85)}${toHex(avgG * 0.85)}${toHex(avgB * 0.85)}`;
    const accent = `#${toHex(bestSatR + (255 - bestSatR) * 0.62)}${toHex(
      bestSatG + (255 - bestSatG) * 0.62
    )}${toHex(bestSatB + (255 - bestSatB) * 0.62)}`;
    return { primary, secondary, accent };
  } catch {
    return fallback;
  }
}

/**
 * Rasterizes any sanitized animated SVG (SMIL <animate> / <animateTransform> OR CSS @keyframes)
 * into transparent PNG frames so animations play identically in preview & SVGA 2.0 export.
 */
export async function rasterizeAnimatedSvgToFrames(
  rawSvg: string,
  options: { frameCount?: number; size?: number; durationSec?: number } = {}
): Promise<{ frames: string[]; format: 'svg-smil' | 'svg-css'; width: number; height: number }> {
  const sanitized = sanitizeSvgMarkup(rawSvg);
  if (!sanitized) {
    throw new Error('INVALID_SVG');
  }
  const format = detectSvgAnimationFormat(sanitized);
  const frameCount = Math.max(8, Math.min(28, options.frameCount ?? 18));
  const outSize = Math.max(96, Math.min(320, options.size ?? 180));
  const durationSec = Math.max(0.5, Math.min(12, options.durationSec ?? 3));

  // Parse viewBox to preserve aspect ratio
  let vw = 200;
  let vh = 200;
  const vbMatch = sanitized.match(/viewBox\s*=\s*["']\s*([-\d.]+)\s+([-\d.]+)\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  if (vbMatch) {
    vw = Math.max(1, parseFloat(vbMatch[3]) || 200);
    vh = Math.max(1, parseFloat(vbMatch[4]) || 200);
  }
  const maxSide = Math.max(vw, vh);
  const width = Math.max(64, Math.round((vw / maxSide) * outSize));
  const height = Math.max(64, Math.round((vh / maxSide) * outSize));

  const injectFrameTimeSvg = (src: string, tSec: number): string => {
    // Freeze CSS animations at exact negative delay -tSec so every browser snapshot hits the right keyframe
    let frameSvg = src;
    if (format === 'svg-css') {
      const freezeStyle = `<style>*{animation-delay:-${tSec.toFixed(3)}s!important;animation-play-state:paused!important;}</style>`;
      frameSvg = frameSvg.replace(/<svg\b([^>]*)>/i, `<svg$1>${freezeStyle}`);
    } else {
      // Shift SMIL begin/currentTime via explicit SVG timeline clone on live DOM or negative begin
      frameSvg = frameSvg.replace(
        /<(animate|animateTransform|animateMotion)\b([^>]*)>/gi,
        (_m, tag: string, attrs: string) => {
          const clean = attrs.replace(/\s+begin\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
          const origBeginMatch = attrs.match(/\bbegin\s*=\s*["']\s*([-\d.]+)s?\s*["']/i);
          const origBegin = origBeginMatch ? parseFloat(origBeginMatch[1]) || 0 : 0;
          const shifted = origBegin - tSec;
          return `<${tag}${clean} begin="${shifted.toFixed(3)}s">`;
        }
      );
    }
    return frameSvg;
  };

  // Try real SVG DOM timeline stepping first when available (most accurate for SMIL)
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const frames: string[] = [];

  for (let i = 0; i < frameCount; i++) {
    const tSec = (i / frameCount) * durationSec;
    const frameMarkup = injectFrameTimeSvg(sanitized, tSec);
    const blob = new Blob([frameMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('SVG_RENDER_ERR'));
        el.src = url;
      });
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      frames.push(canvas.toDataURL('image/png'));
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return { frames, format, width, height };
}

/**
 * Renders a Lottie JSON file into transparent PNG sequence frames using lottie-web.
 */
export async function rasterizeLottieJsonToFrames(
  jsonText: string,
  options: { frameCount?: number; size?: number } = {}
): Promise<{ frames: string[]; width: number; height: number; name: string }> {
  const animationData = JSON.parse(jsonText) as {
    w?: number;
    h?: number;
    fr?: number;
    ip?: number;
    op?: number;
    nm?: string;
  };
  if (!animationData || typeof animationData !== 'object') {
    throw new Error('INVALID_LOTTIE');
  }
  const lottieModule = await import('lottie-web');
  const lottie = lottieModule.default || lottieModule;

  const srcW = Math.max(1, Number(animationData.w) || 200);
  const srcH = Math.max(1, Number(animationData.h) || 200);
  const maxDim = Math.max(srcW, srcH);
  const targetMax = Math.max(96, Math.min(280, options.size ?? 180));
  const width = Math.max(64, Math.round((srcW / maxDim) * targetMax));
  const height = Math.max(64, Math.round((srcH / maxDim) * targetMax));

  const container = document.createElement('div');
  container.style.cssText = `position:fixed;left:-9999px;top:-9999px;width:${width}px;height:${height}px;pointer-events:none;opacity:0;`;
  document.body.appendChild(container);

  const anim = lottie.loadAnimation({
    container,
    renderer: 'canvas',
    loop: false,
    autoplay: false,
    animationData: structuredClone(animationData),
    rendererSettings: {
      clearCanvas: true,
      preserveAspectRatio: 'xMidYMid meet',
    },
  });

  try {
    const totalFrames = Math.max(1, anim.totalFrames || Math.round((animationData.op || 30) - (animationData.ip || 0)));
    const stepCount = Math.max(8, Math.min(24, options.frameCount ?? 18));
    const lottieCanvas = container.querySelector('canvas') as HTMLCanvasElement | null;
    if (!lottieCanvas) throw new Error('LOTTIE_CANVAS_ERR');

    const frames: string[] = [];
    for (let i = 0; i < stepCount; i++) {
      const f = (i / stepCount) * (totalFrames - 1);
      anim.goToAndStop(f, true);
      frames.push(lottieCanvas.toDataURL('image/png'));
    }
    return {
      frames,
      width,
      height,
      name: animationData.nm || 'Lottie Animation',
    };
  } finally {
    anim.destroy();
    document.body.removeChild(container);
  }
}

/**
 * Decodes GIF / WebP / PNG file(s) into sequence frames via canvas (supports WebCodecs ImageDecoder when available).
 */
export async function decodeAnimatedRasterToFrames(
  file: File,
  maxFrames = 24
): Promise<{ frames: string[]; width: number; height: number; isAnimated: boolean }> {
  // Attempt native ImageDecoder for real animated GIF/WebP frame extraction
  const DecoderCtor = (window as unknown as {
    ImageDecoder?: new (init: { data: BufferSource; type: string }) => {
      tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
      decode: (opts: { frameIndex: number }) => Promise<{ image: VideoFrame & { close: () => void } }>;
      close: () => void;
    };
  }).ImageDecoder;

  if (DecoderCtor && /image\/(gif|webp)/i.test(file.type || '')) {
    try {
      const buf = await file.arrayBuffer();
      const dec = new DecoderCtor({ data: buf, type: file.type });
      await dec.tracks.ready;
      const trackCount = dec.tracks.selectedTrack?.frameCount ?? 1;
      if (trackCount > 1) {
        const take = Math.min(maxFrames, trackCount);
        const c = document.createElement('canvas');
        let w = 180;
        let h = 180;
        const frames: string[] = [];
        for (let i = 0; i < take; i++) {
          const idx = Math.floor((i / take) * trackCount);
          const { image } = await dec.decode({ frameIndex: idx });
          if (i === 0) {
            const natW = image.displayWidth || 180;
            const natH = image.displayHeight || 180;
            const sc = Math.min(1, 220 / Math.max(natW, natH));
            w = Math.max(32, Math.round(natW * sc));
            h = Math.max(32, Math.round(natH * sc));
            c.width = w;
            c.height = h;
          }
          const ctx = c.getContext('2d')!;
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(image, 0, 0, w, h);
          image.close();
          frames.push(c.toDataURL('image/png'));
        }
        dec.close();
        return { frames, width: w, height: h, isAnimated: true };
      }
      dec.close();
    } catch {
      // Fallback to single-frame image load below
    }
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('READ_ERR'));
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('IMG_ERR'));
    el.src = dataUrl;
  });
  return {
    frames: [dataUrl],
    width: Math.max(32, img.naturalWidth || 180),
    height: Math.max(32, img.naturalHeight || 180),
    isAnimated: false,
  };
}

/**
 * Bilingual Arabic/English keyword scoring search across all 967 real VFX_CATALOG presets.
 */
const BILINGUAL_KEYWORDS: Array<{
  words: string[];
  category?: Exclude<VfxCategoryId, 'all'>;
  tokens?: string[];
  colorHint?: string;
}> = [
  { words: ['نار', 'ناري', 'نارية', 'لهب', 'شعلة', 'حريق', 'fire', 'flame', 'inferno', 'burn', 'ember'], category: 'fire', tokens: ['fire', 'flame', 'inferno', 'ember'] },
  { words: ['جناح', 'جناحين', 'أجنحة', 'اجنحة', 'ريش', 'wing', 'wings', 'feather'], category: 'mythic', tokens: ['wing', 'phoenix', 'falcon', 'eagle'] },
  { words: ['برق', 'صاعقة', 'صواعق', 'رعد', 'كهرباء', 'lightning', 'thunder', 'electric', 'bolt', 'plasma'], category: 'lightning', tokens: ['lightning', 'thunder', 'plasma'] },
  { words: ['نجمة', 'نجوم', 'لمعان', 'بريق', 'شرار', 'شرارة', 'مضيئة', 'star', 'stars', 'sparkle', 'glitter', 'twinkle', 'shimmer'], category: 'sparkle', tokens: ['star', 'sparkle', 'glint', 'meteor'] },
  { words: ['دخان', 'ضباب', 'بخار', 'غبار', 'سحاب', 'smoke', 'fog', 'mist', 'cloud', 'vapor'], category: 'smoke', tokens: ['smoke', 'cloud'] },
  { words: ['سحر', 'سحري', 'دائرة', 'هالة', 'طاقة', 'magic', 'arcane', 'circle', 'aura', 'rune', 'halo'], category: 'magic', tokens: ['magic', 'arcane', 'rune'] },
  { words: ['ماء', 'جليد', 'ثلج', 'مطر', 'صقيع', 'water', 'ice', 'frost', 'snow', 'crystal'], category: 'water', tokens: ['water', 'ice', 'crystal'] },
  { words: ['قلب', 'قلوب', 'حب', 'رومانسي', 'heart', 'hearts', 'love', 'romantic'], category: 'hearts', tokens: ['heart'] },
  { words: ['انفجار', 'العاب نارية', 'ألعاب نارية', 'فرقعات', 'firework', 'burst', 'explosion', 'shockwave'], category: 'fireworks', tokens: ['firework', 'burst', 'shockwave'] },
  { words: ['بتلات', 'ورود', 'ورد', 'زهور', 'ساكورا', 'petal', 'petals', 'rose', 'flower', 'sakura'], category: 'petals', tokens: ['petal'] },
  { words: ['ملكي', 'تاج', 'فخم', 'أشعة', 'اشعة', 'vip', 'royal', 'crown', 'rays'], category: 'royal', tokens: ['royal', 'crown', 'rays'] },
  { words: ['كون', 'مجرة', 'فضاء', 'كواكب', 'cosmic', 'galaxy', 'nebula', 'space'], category: 'cosmic', tokens: ['galaxy', 'cosmic'] },
  { words: ['نيون', 'سايبر', 'مستقبلي', 'neon', 'cyber', 'scanner', 'hud', 'glitch'], category: 'neon', tokens: ['cyber', 'scanner', 'neon'] },
  { words: ['صقر', 'أسد', 'اسد', 'تنين', 'ذئب', 'عنقاء', 'dragon', 'lion', 'wolf', 'phoenix', 'falcon'], category: 'mythic', tokens: ['dragon', 'lion', 'wolf', 'phoenix', 'falcon'] },
];

const COLOR_MAP: Array<{ words: string[]; primary: string; secondary: string; accent: string; match: string[] }> = [
  { words: ['ذهب', 'ذهبي', 'ذهبية', 'ذهبيين', 'gold', 'golden', 'amber'], primary: '#fbbf24', secondary: '#ea580c', accent: '#fff6c2', match: ['gold', 'solar', 'amber'] },
  { words: ['أزرق', 'ازرق', 'سماوي', 'جليدي', 'blue', 'azure', 'cyan', 'ice'], primary: '#38bdf8', secondary: '#2563eb', accent: '#e0f2fe', match: ['azure', 'cyan', 'frost', 'blue'] },
  { words: ['أحمر', 'احمر', 'قرمزي', 'دموي', 'red', 'crimson', 'ruby'], primary: '#f97316', secondary: '#dc2626', accent: '#fef08a', match: ['inferno', 'crimson', 'red'] },
  { words: ['بنفسجي', 'أرجواني', 'ارجواني', 'purple', 'violet', 'amethyst', 'plasma'], primary: '#c084fc', secondary: '#7c3aed', accent: '#f5d0fe', match: ['plasma', 'amethyst', 'violet'] },
  { words: ['أخضر', 'اخضر', 'زمردي', 'green', 'emerald', 'jade'], primary: '#34d399', secondary: '#059669', accent: '#d1fae5', match: ['emerald', 'lime'] },
  { words: ['وردي', 'زهري', 'بينك', 'pink', 'rose', 'magenta'], primary: '#fb7185', secondary: '#db2777', accent: '#ffe4e6', match: ['sakura', 'magenta', 'coral'] },
  { words: ['أبيض', 'ابيض', 'فضي', 'ماسي', 'white', 'silver', 'pearl', 'diamond'], primary: '#e2e8f0', secondary: '#94a3b8', accent: '#ffffff', match: ['pearl', 'frost', 'white'] },
];

export function searchLibraryPresetsForQuery(
  query: string,
  category?: VfxCategoryId,
  colorHint?: string,
  limit = 12
): VfxPresetDescriptor[] {
  const q = query.toLowerCase();
  const colorObj = colorHint
    ? COLOR_MAP.find((c) => c.words.some((w) => colorHint.toLowerCase().includes(w)))
    : COLOR_MAP.find((c) => c.words.some((w) => q.includes(w)));

  const matchedRule = BILINGUAL_KEYWORDS.find((r) => r.words.some((w) => q.includes(w)));
  const targetCat = category && category !== 'all' ? category : matchedRule?.category;

  const scored = VFX_CATALOG.map((preset) => {
    let score = 0;
    const text = `${preset.name} ${preset.nameAr} ${preset.nameZh} ${preset.category} ${preset.secondaryCategory ?? ''} ${preset.archetype}`.toLowerCase();

    if (targetCat && (preset.category === targetCat || preset.secondaryCategory === targetCat)) {
      score += 40;
    }
    if (matchedRule?.tokens) {
      for (const tok of matchedRule.tokens) {
        if (text.includes(tok)) score += 18;
      }
    }
    if (colorObj) {
      for (const m of colorObj.match) {
        if (text.includes(m)) score += 15;
      }
    }
    for (const part of q.split(/[\s,،+]+/)) {
      if (part.length >= 2 && text.includes(part)) score += 12;
    }
    // Slight deterministic tie-break favor higher visual density
    score += preset.density * 0.05;
    return { preset, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.preset);
}

function detectPlacement(clause: string, fallback: AiEffectPlacement): AiEffectPlacement {
  const s = clause.toLowerCase();
  if (/أسفل|اسفل|تحت|بالأسفل|بالاسفل|bottom|below|under/i.test(s)) return 'bottom';
  if (/أعلى|اعلى|فوق|تاج|top|above/i.test(s)) return 'top';
  if (/جانبي|الجانبين|جوانب|sides|both sides|flank/i.test(s)) return 'around';
  if (/يمين|right/i.test(s)) return 'right';
  if (/يسار|شمال|left/i.test(s)) return 'left';
  if (/خلف|وراء|behind|back/i.test(s)) return 'behind';
  if (/حول|محيط|around|surround/i.test(s)) return 'around';
  if (/وسط|مركز|center|front|أمام|امام/i.test(s)) return 'center';
  return fallback;
}

/**
 * Deterministic instant multi-command Arabic/English analyzer (works 100% offline!).
 * Splits complex user prompts into separate independent animated layers matching the 967-effect library
 * + procedural animated SVGs.
 */
export function parsePromptLocally(
  prompt: string,
  palette: AiEffectPalette,
  locale: Locale,
  durationSec = 3,
  targetLayerId: string | null = null
): AiEffectsPlanResult {
  const rawClauses = prompt
    .split(/(?:\s*[،,;+•\n]+\s*|\s+(?:و(?:أضف|اضف|اجلب|ضع|اجعل)?|ثم|and(?:\s+add)?|also|with|plus)\s+)/i)
    .map((c) => c.trim())
    .filter((c) => c.length >= 2);

  const clauses = rawClauses.length > 0 ? rawClauses : [prompt.trim()];
  const items: AiPlannedEffectItem[] = [];
  const usedKinds = new Set<string>();

  const pickColor = (text: string): AiEffectPalette => {
    const low = text.toLowerCase();
    const matched = COLOR_MAP.find((c) => c.words.some((w) => low.includes(w)));
    if (matched) return { primary: matched.primary, secondary: matched.secondary, accent: matched.accent };
    return palette;
  };

  const makeItemId = (suffix: string) =>
    `ai-fx-${suffix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  for (const clause of clauses) {
    const low = clause.toLowerCase();
    const colors = pickColor(clause);

    // 1. Wings (always paired left + right mirrored!)
    if (/جناح|جناحين|أجنحة|اجنحة|wing|wings/i.test(low)) {
      if (usedKinds.has('wings_pair')) continue;
      usedKinds.add('wings_pair');
      const preset = searchLibraryPresetsForQuery('wings ' + low, 'mythic', undefined, 1)[0];
      items.push({
        id: makeItemId('wings'),
        enabled: true,
        kind: 'wings_pair',
        label: locale === 'ar' ? 'جناحان متحركان (يمين + يسار)' : 'Animated Wings Pair (L + R)',
        category: 'mythic',
        query: 'wings golden',
        placement: 'around',
        layerOrder: 'back',
        targetLayerId,
        presetId: preset?.id,
        presetName: preset ? getVfxDisplayName(preset, locale) : undefined,
        sourceFormat: 'svg-smil',
        sizeRatio: 0.72,
        offsetXRatio: 0,
        offsetYRatio: -0.04,
        opacity: 0.96,
        speed: 1,
        rotation: 0,
        reverse: false,
        flipX: false,
        primaryColor: colors.primary,
        secondaryColor: colors.secondary,
        accentColor: colors.accent,
        customSvg: generateProceduralAnimatedSvg('wing', colors, durationSec),
        frameCount: 18,
      });
      continue;
    }

    // 2. Fire / Flames
    if (/نار|ناري|نارية|لهب|شعلة|fire|flame|inferno|burn/i.test(low)) {
      const placement = detectPlacement(low, 'bottom');
      const preset = searchLibraryPresetsForQuery('fire flame ' + low, 'fire', low, 1)[0];
      const useCustomSvg = /svg|vector|متجه/i.test(low);
      items.push({
        id: makeItemId('fire'),
        enabled: true,
        kind: useCustomSvg ? 'custom_svg' : 'sequence',
        label:
          placement === 'bottom'
            ? locale === 'ar'
              ? 'لهب ناري متحرك (أسفل التصميم)'
              : 'Animated Flame (Bottom)'
            : locale === 'ar'
            ? 'تأثير نار متحرك'
            : 'Animated Fire Effect',
        category: 'fire',
        query: 'fire flame ' + low,
        placement,
        layerOrder: placement === 'bottom' ? 'front' : 'back',
        targetLayerId,
        presetId: useCustomSvg ? undefined : preset?.id,
        presetName: !useCustomSvg && preset ? getVfxDisplayName(preset, locale) : undefined,
        sourceFormat: useCustomSvg ? 'svg-smil' : 'vfx-library',
        sizeRatio: placement === 'bottom' ? 0.85 : 0.95,
        offsetXRatio: 0,
        offsetYRatio: placement === 'bottom' ? 0.34 : 0,
        opacity: 0.92,
        speed: 1.15,
        rotation: 0,
        reverse: false,
        flipX: false,
        primaryColor: colors.primary,
        secondaryColor: colors.secondary,
        accentColor: colors.accent,
        customSvg: useCustomSvg ? generateProceduralAnimatedSvg('flame', colors, durationSec) : undefined,
        frameCount: preset?.frameCount ?? 18,
      });
      continue;
    }

    // 3. Stars / Sparkles / Twinkling Particles
    if (/نجم|نجوم|لمعان|بريق|شرار|جزيئات|star|stars|sparkle|glitter|particle|twinkle/i.test(low)) {
      const placement = detectPlacement(low, 'around');
      const isHeart = /قلب|قلوب|heart/i.test(low);
      const isSnow = /ثلج|جليد|snow|ice/i.test(low);
      items.push({
        id: makeItemId('stars'),
        enabled: true,
        kind: 'particle',
        label: locale === 'ar' ? 'نجوم لامعة وجزيئات ضوئية' : 'Twinkling Stars & Sparkles',
        category: 'sparkle',
        query: 'star sparkle',
        placement,
        layerOrder: 'front',
        targetLayerId,
        sourceFormat: 'procedural-particle',
        sizeRatio: 0.95,
        offsetXRatio: 0,
        offsetYRatio: 0,
        opacity: 0.95,
        speed: 1.1,
        rotation: 0,
        reverse: false,
        flipX: false,
        primaryColor: colors.primary,
        secondaryColor: colors.secondary,
        accentColor: colors.accent,
        particleMode: /دوران|حول|around|orbit|vortex/i.test(low) ? 'vortex' : 'twinkle',
        particleShape: isHeart ? 'heart' : isSnow ? 'snowflake' : /لمعان|sparkle/i.test(low) ? 'sparkle' : 'star',
        particleCount: 28,
      });
      continue;
    }

    // 4. Lightning / Thunder
    if (/برق|صاعقة|صواعق|رعد|كهرباء|lightning|thunder|electric|bolt/i.test(low)) {
      const placement = detectPlacement(low, 'around');
      const lightningColors =
        colors === palette && !/ذهب|gold|أحمر|red/i.test(low)
          ? { primary: '#38bdf8', secondary: '#a855f7', accent: '#e0f2fe' }
          : colors;
      items.push({
        id: makeItemId('lightning'),
        enabled: true,
        kind: 'lightning',
        label: locale === 'ar' ? 'برق متحرك حول العنصر' : 'Animated Lightning Aura',
        category: 'lightning',
        query: 'lightning thunder',
        placement,
        layerOrder: 'front',
        targetLayerId,
        sourceFormat: 'procedural-lightning',
        sizeRatio: 0.92,
        offsetXRatio: 0,
        offsetYRatio: 0,
        opacity: 0.95,
        speed: 1.4,
        rotation: 0,
        reverse: false,
        flipX: false,
        primaryColor: lightningColors.primary,
        secondaryColor: lightningColors.secondary,
        accentColor: lightningColors.accent,
      });
      continue;
    }

    // 5. Smoke / Mist / Fog
    if (/دخان|ضباب|بخار|سحاب|smoke|fog|mist|cloud/i.test(low)) {
      const placement = detectPlacement(low, 'behind');
      const preset = searchLibraryPresetsForQuery('smoke cloud ' + low, 'smoke', low, 1)[0];
      items.push({
        id: makeItemId('smoke'),
        enabled: true,
        kind: 'sequence',
        label: locale === 'ar' ? 'دخان متحرك متناسق مع الألوان' : 'Harmonized Animated Smoke',
        category: 'smoke',
        query: 'smoke cloud',
        placement,
        layerOrder: 'back',
        targetLayerId,
        presetId: preset?.id,
        presetName: preset ? getVfxDisplayName(preset, locale) : undefined,
        sourceFormat: preset ? 'vfx-library' : 'svg-smil',
        sizeRatio: 1.05,
        offsetXRatio: 0,
        offsetYRatio: placement === 'bottom' ? 0.25 : 0.05,
        opacity: 0.68,
        speed: 0.85,
        rotation: 0,
        reverse: false,
        flipX: false,
        primaryColor: colors.primary,
        secondaryColor: colors.secondary,
        accentColor: colors.accent,
        customSvg: !preset ? generateProceduralAnimatedSvg('smoke', colors, durationSec) : undefined,
        frameCount: preset?.frameCount ?? 18,
      });
      continue;
    }

    // 6. General Library Fallback Search + Magic Ring / Hearts / Petals / Water / Cosmic / Neon
    const bestMatches = searchLibraryPresetsForQuery(low, undefined, low, 3);
    const top = bestMatches[0];
    if (top) {
      items.push({
        id: makeItemId('lib'),
        enabled: true,
        kind: 'sequence',
        label: getVfxDisplayName(top, locale),
        category: top.category,
        query: low,
        placement: detectPlacement(low, 'center'),
        layerOrder: top.category === 'magic' || top.category === 'royal' ? 'back' : 'front',
        targetLayerId,
        presetId: top.id,
        presetName: getVfxDisplayName(top, locale),
        sourceFormat: 'vfx-library',
        sizeRatio: 0.88,
        offsetXRatio: 0,
        offsetYRatio: 0,
        opacity: 0.9,
        speed: 1,
        rotation: 0,
        reverse: false,
        flipX: false,
        primaryColor: top.primaryColor,
        secondaryColor: top.secondaryColor,
        accentColor: top.accentColor,
        frameCount: top.frameCount,
      });
    }
  }

  // Fallback if prompt only had filler words like "متناسق"
  if (items.length === 0) {
    items.push({
      id: makeItemId('magic'),
      enabled: true,
      kind: 'custom_svg',
      label: locale === 'ar' ? 'هالة سحرية متحركة (SVG)' : 'Animated Magic Halo (SVG)',
      category: 'magic',
      query: 'magic circle',
      placement: 'center',
      layerOrder: 'back',
      targetLayerId,
      sourceFormat: 'svg-smil',
      sizeRatio: 0.92,
      offsetXRatio: 0,
      offsetYRatio: 0,
      opacity: 0.88,
      speed: 1,
      rotation: 0,
      reverse: false,
      flipX: false,
      primaryColor: palette.primary,
      secondaryColor: palette.secondary,
      accentColor: palette.accent,
      customSvg: generateProceduralAnimatedSvg('magic-ring', palette, durationSec),
      frameCount: 18,
    });
  }

  return {
    summary:
      locale === 'ar'
        ? `تم تحليل طلبك محلياً وتجهيز ${items.length} تأثير متحرك متناسق مع ألوان التصميم.`
        : `Parsed prompt locally and prepared ${items.length} animated effect layer(s).`,
    palette,
    items,
    source: 'local',
  };
}

/**
 * Normalizes raw JSON output from Gemini /api/ai/effects-assistant into safe typed items
 * wired to real VFX_CATALOG presets or real animated SVGs.
 */
export function normalizeServerAiPlan(
  raw: {
    summary?: string;
    palette?: Partial<AiEffectPalette>;
    items?: Array<Record<string, unknown>>;
  },
  fallbackPalette: AiEffectPalette,
  locale: Locale,
  durationSec: number,
  defaultTargetLayerId: string | null
): AiEffectsPlanResult {
  const palette: AiEffectPalette = {
    primary: safeHexColor(raw.palette?.primary, fallbackPalette.primary),
    secondary: safeHexColor(raw.palette?.secondary, fallbackPalette.secondary),
    accent: safeHexColor(raw.palette?.accent, fallbackPalette.accent),
  };

  const items: AiPlannedEffectItem[] = [];
  const rawItems = Array.isArray(raw.items) ? raw.items.slice(0, 6) : [];

  rawItems.forEach((r, idx) => {
    const kindStr = String(r.kind || 'sequence') as AiEffectKind;
    const kind: AiEffectKind = VALID_KINDS.has(kindStr) ? kindStr : 'sequence';
    const catStr = String(r.category || 'sparkle') as Exclude<VfxCategoryId, 'all'>;
    const category: Exclude<VfxCategoryId, 'all'> = VALID_CATEGORIES.has(catStr) ? catStr : 'sparkle';
    const placeStr = String(r.placement || 'center') as AiEffectPlacement;
    const placement: AiEffectPlacement = VALID_PLACEMENTS.has(placeStr) ? placeStr : 'center';
    const layerOrder: 'front' | 'back' = r.layerOrder === 'back' ? 'back' : 'front';
    const query = typeof r.query === 'string' && r.query.trim() ? r.query.trim() : category;
    const primaryColor = safeHexColor(typeof r.primaryColor === 'string' ? r.primaryColor : undefined, palette.primary);
    const secondaryColor = safeHexColor(typeof r.secondaryColor === 'string' ? r.secondaryColor : undefined, palette.secondary);
    const accentColor = safeHexColor(typeof r.accentColor === 'string' ? r.accentColor : undefined, palette.accent);

    const preset =
      kind === 'sequence' || kind === 'wings_pair'
        ? searchLibraryPresetsForQuery(query, category, primaryColor, 1)[0]
        : undefined;

    let customSvg = typeof r.customSvg === 'string' ? sanitizeSvgMarkup(r.customSvg) : undefined;
    if (kind === 'wings_pair' && !customSvg) {
      customSvg = generateProceduralAnimatedSvg('wing', { primary: primaryColor, secondary: secondaryColor, accent: accentColor }, durationSec);
    } else if (kind === 'custom_svg' && !customSvg) {
      const motif =
        category === 'fire'
          ? 'flame'
          : category === 'smoke'
          ? 'smoke'
          : category === 'lightning'
          ? 'lightning-ring'
          : category === 'sparkle'
          ? 'stars'
          : 'magic-ring';
      customSvg = generateProceduralAnimatedSvg(motif, { primary: primaryColor, secondary: secondaryColor, accent: accentColor }, durationSec);
    }

    const sourceFormat: AiPlannedEffectItem['sourceFormat'] =
      kind === 'particle'
        ? 'procedural-particle'
        : kind === 'lightning'
        ? 'procedural-lightning'
        : kind === 'light'
        ? 'procedural-light'
        : customSvg
        ? detectSvgAnimationFormat(customSvg)
        : 'vfx-library';

    const pMode = String(r.particleMode || 'twinkle') as ParticleDynamicMode;
    const pShape = String(r.particleShape || 'star') as ParticleShape;

    items.push({
      id: `ai-gem-${idx}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      enabled: true,
      kind,
      label:
        typeof r.label === 'string' && r.label.trim()
          ? r.label.trim()
          : preset
          ? getVfxDisplayName(preset, locale)
          : category,
      category,
      query,
      placement,
      layerOrder,
      targetLayerId:
        typeof r.targetLayerId === 'string' && r.targetLayerId.trim()
          ? r.targetLayerId.trim()
          : defaultTargetLayerId,
      presetId: preset?.id,
      presetName: preset ? getVfxDisplayName(preset, locale) : undefined,
      sourceFormat,
      sizeRatio: clamp(Number(r.sizeRatio) || 0.85, 0.2, 1.4),
      offsetXRatio: clamp(Number(r.offsetXRatio) || 0, -0.5, 0.5),
      offsetYRatio: clamp(Number(r.offsetYRatio) || 0, -0.5, 0.5),
      opacity: clamp(Number(r.opacity) || 0.92, 0.12, 1),
      speed: clamp(Number(r.speed) || 1, 0.35, 3),
      rotation: clamp(Number(r.rotation) || 0, -180, 180),
      reverse: Boolean(r.reverse),
      flipX: false,
      primaryColor,
      secondaryColor,
      accentColor,
      particleMode: ['fall', 'emit', 'flame', 'wave', 'vortex', 'twinkle'].includes(pMode)
        ? pMode
        : 'twinkle',
      particleShape: ['star', 'sparkle', 'dot', 'bubble', 'heart', 'snowflake'].includes(pShape)
        ? pShape
        : 'star',
      particleCount: clamp(Math.round(Number(r.particleCount) || 26), 6, 80),
      customSvg,
      frameCount: preset?.frameCount ?? 18,
    });
  });

  return {
    summary:
      typeof raw.summary === 'string' && raw.summary.trim()
        ? raw.summary.trim()
        : locale === 'ar'
        ? `تم إنشاء ${items.length} تأثير متحرك بالذكاء الاصطناعي.`
        : `Generated ${items.length} AI animated effect(s).`,
    palette,
    items,
    source: 'gemini',
  };
}

function getAnchorBox(
  targetLayer: EditorLayer | null,
  canvasWidth: number,
  canvasHeight: number
): { x: number; y: number; w: number; h: number; cx: number; cy: number; minDim: number } {
  if (targetLayer) {
    const w = Math.max(40, targetLayer.width * (targetLayer.scale || 1));
    const h = Math.max(40, targetLayer.height * (targetLayer.scale || 1));
    const cx = targetLayer.x + targetLayer.width / 2;
    const cy = targetLayer.y + targetLayer.height / 2;
    return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy, minDim: Math.min(w, h) };
  }
  return {
    x: 0,
    y: 0,
    w: canvasWidth,
    h: canvasHeight,
    cx: canvasWidth / 2,
    cy: canvasHeight / 2,
    minDim: Math.min(canvasWidth, canvasHeight),
  };
}

function computeCenterForPlacement(
  placement: AiEffectPlacement,
  anchor: { x: number; y: number; w: number; h: number; cx: number; cy: number },
  effectW: number,
  effectH: number,
  offsetXRatio: number,
  offsetYRatio: number,
  canvasWidth: number,
  canvasHeight: number
): { x: number; y: number } {
  let cx = anchor.cx;
  let cy = anchor.cy;
  if (placement === 'bottom') {
    cy = anchor.y + anchor.h * 0.88;
  } else if (placement === 'top') {
    cy = anchor.y + anchor.h * 0.14;
  } else if (placement === 'left') {
    cx = anchor.x + anchor.w * 0.12;
  } else if (placement === 'right') {
    cx = anchor.x + anchor.w * 0.88;
  }
  cx += offsetXRatio * canvasWidth;
  cy += offsetYRatio * canvasHeight;
  return {
    x: Math.round(cx - effectW / 2),
    y: Math.round(cy - effectH / 2),
  };
}

/**
 * Converts all enabled planned AI effect items into real native EditorLayer & SequenceLibraryItem objects
 * that play seamlessly inside the editor canvas AND export cleanly into SVGA 2.0.
 */
export async function buildEditorLayersFromPlannedEffects(params: {
  items: AiPlannedEffectItem[];
  existingLayers: EditorLayer[];
  canvasWidth: number;
  canvasHeight: number;
  durationSec: number;
  locale: Locale;
}): Promise<{
  frontLayers: EditorLayer[];
  backLayers: EditorLayer[];
  newSequenceItems: SequenceLibraryItem[];
}> {
  const { items, existingLayers, canvasWidth, canvasHeight, durationSec, locale } = params;
  const frontLayers: EditorLayer[] = [];
  const backLayers: EditorLayer[] = [];
  const newSequenceItems: SequenceLibraryItem[] = [];

  for (const item of items) {
    if (!item.enabled) continue;
    const anchorLayer =
      (item.targetLayerId && existingLayers.find((l) => l.id === item.targetLayerId)) || null;
    const anchor = getAnchorBox(anchorLayer, canvasWidth, canvasHeight);
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const targetBucket = item.layerOrder === 'back' ? backLayers : frontLayers;

    // 1. Symmetric Wings Pair (Right + Left mirrored with opposing wing flap!)
    if (item.kind === 'wings_pair') {
      let frames: string[] | undefined = item.customFrames;
      if ((!frames || frames.length === 0) && item.customSvg) {
        try {
          const raster = await rasterizeAnimatedSvgToFrames(item.customSvg, {
            frameCount: 16,
            size: 180,
            durationSec,
          });
          frames = raster.frames;
        } catch {
          // fallback to library preset below
        }
      }
      if ((!frames || frames.length === 0) && item.presetId) {
        const preset = VFX_CATALOG.find((p) => p.id === item.presetId);
        if (preset) {
          const mat = materializeVfxPreset(preset, locale);
          frames = mat.previewFrames;
        }
      }
      if (!frames || frames.length === 0) {
        const svg = generateProceduralAnimatedSvg(
          'wing',
          { primary: item.primaryColor, secondary: item.secondaryColor, accent: item.accentColor },
          durationSec
        );
        const raster = await rasterizeAnimatedSvgToFrames(svg, {
          frameCount: 16,
          size: 180,
          durationSec,
        });
        frames = raster.frames;
      }

      const seqId = `ai-wings-seq-${uid}`;
      const wingSize = Math.round(clamp(anchor.minDim * item.sizeRatio * 0.62, 68, canvasWidth * 0.56));
      newSequenceItems.push({
        id: seqId,
        name: item.label,
        nameAr: item.label,
        category: 'mythic',
        frameCount: frames.length,
        previewFrames: frames,
        defaultSize: wingSize,
      });

      const wingSpread = anchor.w * 0.36;
      const baseY = Math.round(anchor.cy - wingSize / 2 + item.offsetYRatio * canvasHeight);
      const rightX = Math.round(anchor.cx + wingSpread - wingSize * 0.25 + item.offsetXRatio * canvasWidth);
      const leftX = Math.round(anchor.cx - wingSpread - wingSize * 0.75 + item.offsetXRatio * canvasWidth);

      const makeWingBasic = (invert: boolean) => ({
        ...createDefaultBasic(),
        wingEnabled: true,
        wingSpeed: Math.max(1, Math.round(item.speed)),
        wingAmplitude: 8,
        wingSoftness: 65,
        wingInvert: item.reverse ? !invert : invert,
      });

      const rightLayer: EditorLayer = {
        id: `layer-ai-wing-r-${uid}`,
        name: locale === 'ar' ? `${item.label} (يمين)` : `${item.label} (R)`,
        type: 'sequence',
        visible: true,
        x: rightX,
        y: baseY,
        width: wingSize,
        height: wingSize,
        scale: 1,
        rotation: item.rotation,
        flipX: item.flipX,
        flipY: false,
        opacity: item.opacity,
        anchorX: 18,
        anchorY: 58,
        basic: makeWingBasic(false),
        sweep: createDefaultSweep(),
        glow: {
          ...createDefaultGlow(),
          enabled: true,
          primaryColor: item.primaryColor,
          intensity: 0.75,
        },
        displacement: createDefaultDisplacement(),
        sequence: {
          presetId: seqId,
          frameCount: frames.length,
          speed: item.speed,
          opacity: Math.round(item.opacity * 100),
          hue: 0,
          brightness: 108,
          playMode: 'loop',
          placement: item.layerOrder,
          customFrames: frames,
        },
      };

      const leftLayer: EditorLayer = {
        ...rightLayer,
        id: `layer-ai-wing-l-${uid}`,
        name: locale === 'ar' ? `${item.label} (يسار)` : `${item.label} (L)`,
        x: leftX,
        rotation: -item.rotation,
        flipX: !item.flipX,
        anchorX: 82,
        basic: makeWingBasic(true),
      };

      targetBucket.push(rightLayer, leftLayer);
      continue;
    }

    // 2. Particle Layer (Stars / Sparkles / Hearts / Snowflakes / Embers)
    if (item.kind === 'particle') {
      const sz = Math.round(clamp(anchor.minDim * item.sizeRatio, 90, Math.max(canvasWidth, canvasHeight) * 1.15));
      const pos = computeCenterForPlacement(
        item.placement,
        anchor,
        sz,
        sz,
        item.offsetXRatio,
        item.offsetYRatio,
        canvasWidth,
        canvasHeight
      );
      const radius = sz * 0.42;
      const cx = anchor.cx + item.offsetXRatio * canvasWidth;
      const cy = anchor.cy + item.offsetYRatio * canvasHeight;
      const guidePath = Array.from({ length: 8 }, (_, k) => {
        const angle = ((item.reverse ? -1 : 1) * k * Math.PI * 2) / 8;
        return {
          x: Math.round(clamp(cx + Math.cos(angle) * radius, 8, canvasWidth - 8)),
          y: Math.round(clamp(cy + Math.sin(angle) * radius, 8, canvasHeight - 8)),
        };
      });
      const pLayer: EditorLayer = {
        id: `layer-ai-part-${uid}`,
        name: item.label,
        type: 'particle',
        visible: true,
        x: pos.x,
        y: pos.y,
        width: sz,
        height: sz,
        scale: 1,
        rotation: item.rotation,
        flipX: item.flipX,
        flipY: false,
        opacity: item.opacity,
        anchorX: 50,
        anchorY: 50,
        basic: createDefaultBasic(),
        sweep: createDefaultSweep(),
        glow: createDefaultGlow(),
        displacement: createDefaultDisplacement(),
        particle: {
          ...createDefaultParticle(anchorLayer?.id ?? null),
          mode: item.particleMode ?? 'twinkle',
          shape: item.particleShape ?? 'star',
          color: item.primaryColor,
          count: item.particleCount ?? 28,
          size: Math.max(4, Math.round(sz * 0.032)),
          speed: item.speed,
          twinkleFreq: 2.2,
          guidePath,
          showGuidePath: false,
          seed: Math.floor(Math.random() * 99999),
        },
      };
      targetBucket.push(pLayer);
      continue;
    }

    // 3. Lightning Aura Wrapping Around Target Element / Frame
    if (item.kind === 'lightning') {
      const cfg = createDefaultLightning(canvasWidth, canvasHeight);
      const pad = anchor.minDim * 0.04;
      const r = anchor.minDim * item.sizeRatio * 0.46;
      const cx = anchor.cx + item.offsetXRatio * canvasWidth;
      const cy = anchor.cy + item.offsetYRatio * canvasHeight;
      const channels = Array.from({ length: 4 }, (_, i) => {
        const a1 = (i * Math.PI) / 2 + (item.rotation * Math.PI) / 180;
        const a2 = a1 + Math.PI / 2;
        return {
          id: `ai-lt-${uid}-${i}`,
          name: `Arc ${i + 1}`,
          start: {
            x: Math.round(clamp(cx + Math.cos(a1) * (r + pad), 4, canvasWidth - 4)),
            y: Math.round(clamp(cy + Math.sin(a1) * (r + pad), 4, canvasHeight - 4)),
          },
          end: {
            x: Math.round(clamp(cx + Math.cos(a2) * (r + pad), 4, canvasWidth - 4)),
            y: Math.round(clamp(cy + Math.sin(a2) * (r + pad), 4, canvasHeight - 4)),
          },
          color: item.accentColor || '#e0f2fe',
          glowColor: item.primaryColor || '#38bdf8',
          width: 2.5,
          branchEnabled: true,
          branchDensity: 60,
          jaggedness: 20,
          speed: item.speed,
          opacity: Math.round(item.opacity * 100),
          flicker: 65,
          seed: 100 + i * 37 + Math.floor(Math.random() * 500),
        };
      });
      targetBucket.push({
        id: `layer-ai-lt-${uid}`,
        name: item.label,
        type: 'lightning',
        visible: true,
        x: 0,
        y: 0,
        width: canvasWidth,
        height: canvasHeight,
        scale: 1,
        rotation: 0,
        flipX: item.flipX,
        flipY: false,
        opacity: item.opacity,
        anchorX: 50,
        anchorY: 50,
        basic: createDefaultBasic(),
        sweep: createDefaultSweep(),
        glow: createDefaultGlow(),
        displacement: createDefaultDisplacement(),
        lightning: {
          ...cfg,
          channels,
          activeChannelId: channels[0]?.id ?? null,
          showHandles: false,
        },
      });
      continue;
    }

    // 4. Tyndall Volumetric Light Layer
    if (item.kind === 'light') {
      const originX = clamp((anchor.cx / canvasWidth) * 100 + item.offsetXRatio * 100, 0, 100);
      const originY = clamp((anchor.cy / canvasHeight) * 100 + item.offsetYRatio * 100, 0, 100);
      targetBucket.push({
        id: `layer-ai-light-${uid}`,
        name: item.label,
        type: 'light',
        visible: true,
        x: 0,
        y: 0,
        width: canvasWidth,
        height: canvasHeight,
        scale: 1,
        rotation: item.rotation,
        flipX: item.flipX,
        flipY: false,
        opacity: item.opacity,
        anchorX: 50,
        anchorY: 50,
        basic: createDefaultBasic(),
        sweep: createDefaultSweep(),
        glow: createDefaultGlow(),
        displacement: createDefaultDisplacement(),
        light: {
          ...createDefaultTyndallLight(originX, originY),
          rayCount: 6,
          intensity: Math.round(item.opacity * 75),
          dynamicSpeed: item.speed,
          nearColor: item.accentColor,
          farColor: item.primaryColor,
        },
      });
      continue;
    }

    // 5. Sequence / Custom Animated SVG / Lottie / GIF / WebP / PNG-Sequence
    let frames = item.customFrames;
    if ((!frames || frames.length === 0) && item.customSvg) {
      const raster = await rasterizeAnimatedSvgToFrames(item.customSvg, {
        frameCount: item.frameCount ?? 18,
        size: 180,
        durationSec,
      });
      frames = raster.frames;
    } else if ((!frames || frames.length === 0) && item.presetId) {
      const preset = VFX_CATALOG.find((p) => p.id === item.presetId);
      if (preset) {
        const mat = materializeVfxPreset(preset, locale);
        frames = mat.previewFrames;
      }
    }

    if (!frames || frames.length === 0) continue;

    const seqId = `ai-seq-${uid}`;
    const baseSize = Math.round(clamp(anchor.minDim * item.sizeRatio, 64, Math.max(canvasWidth, canvasHeight) * 1.25));
    const aspect = item.aspectRatio && item.aspectRatio > 0.2 && item.aspectRatio < 5 ? item.aspectRatio : 1;
    const width = aspect >= 1 ? baseSize : Math.round(baseSize * aspect);
    const height = aspect >= 1 ? Math.round(baseSize / aspect) : baseSize;
    const pos = computeCenterForPlacement(
      item.placement,
      anchor,
      width,
      height,
      item.offsetXRatio,
      item.offsetYRatio,
      canvasWidth,
      canvasHeight
    );

    const orderedFrames = item.reverse ? [...frames].reverse() : frames;
    newSequenceItems.push({
      id: seqId,
      name: item.label,
      nameAr: item.label,
      category: item.category,
      frameCount: orderedFrames.length,
      previewFrames: orderedFrames,
      defaultSize: baseSize,
    });

    targetBucket.push({
      id: `layer-ai-seq-${uid}`,
      name: item.label,
      type: 'sequence',
      visible: true,
      x: pos.x,
      y: pos.y,
      width,
      height,
      scale: 1,
      rotation: item.rotation,
      flipX: item.flipX,
      flipY: false,
      opacity: item.opacity,
      anchorX: 50,
      anchorY: 50,
      basic: createDefaultBasic(),
      sweep: createDefaultSweep(),
      glow: createDefaultGlow(),
      displacement: createDefaultDisplacement(),
      sequence: {
        presetId: seqId,
        frameCount: orderedFrames.length,
        speed: item.speed,
        opacity: Math.round(item.opacity * 100),
        hue: 0,
        brightness: 105,
        playMode: 'loop',
        placement: item.layerOrder,
        customFrames: orderedFrames,
      },
    });
  }

  return { frontLayers, backLayers, newSequenceItems };
}
