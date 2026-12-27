import type { Locale } from '../types/svga';

export interface SiteThemeConfig {
  id: string;
  bg: string;
  surface: string;
  elevated: string;
  border: string;
  accent: string;
  text: string;
}

export interface SiteThemePreset extends SiteThemeConfig {
  label: Record<Locale, string>;
}

export const SITE_THEME_STORAGE_KEY = 'svga_studio_pro_theme_v2';

export const DEFAULT_SITE_THEME: SiteThemeConfig = {
  id: 'motiontools-violet',
  bg: '#07070a',
  surface: '#0d0d12',
  elevated: '#14141c',
  border: '#1e1e28',
  accent: '#7c5cff',
  text: '#e8e8ee',
};

export const SITE_THEME_PRESETS: SiteThemePreset[] = [
  {
    ...DEFAULT_SITE_THEME,
    label: {
      ar: 'بنفسجي MotionTools (الأساسي)',
      en: 'MotionTools Violet (Default)',
      zh: 'MotionTools 深紫（默认）',
    },
  },
  {
    id: 'royal-gold',
    bg: '#0a090d',
    surface: '#14111a',
    elevated: '#1e1a28',
    border: '#382f47',
    accent: '#f5b82e',
    text: '#f8f4e8',
    label: {
      ar: 'ذهبي ملكي فاخر',
      en: 'Royal Gold',
      zh: '皇家黑金',
    },
  },
  {
    id: 'cyber-violet',
    bg: '#090714',
    surface: '#120e24',
    elevated: '#1c1636',
    border: '#32275c',
    accent: '#8b5cf6',
    text: '#f1eeff',
    label: {
      ar: 'بنفسجي نيون',
      en: 'Cyber Violet',
      zh: '赛博紫霓',
    },
  },
  {
    id: 'crimson-ember',
    bg: '#10080b',
    surface: '#1a0e13',
    elevated: '#26151c',
    border: '#452432',
    accent: '#f43f5e',
    text: '#fff1f3',
    label: {
      ar: 'لهب قرمزي',
      en: 'Crimson Ember',
      zh: '炽焰绯红',
    },
  },
  {
    id: 'emerald-matrix',
    bg: '#07100e',
    surface: '#0d1b18',
    elevated: '#142924',
    border: '#23443c',
    accent: '#10b981',
    text: '#ecfdf5',
    label: {
      ar: 'زمردي تقني',
      en: 'Emerald Matrix',
      zh: '翡翠极客',
    },
  },
  {
    id: 'deep-ocean',
    bg: '#060d18',
    surface: '#0c1729',
    elevated: '#13233d',
    border: '#213a61',
    accent: '#06b6d4',
    text: '#ecfeff',
    label: {
      ar: 'أزرق محيطي',
      en: 'Deep Ocean',
      zh: '深海青蓝',
    },
  },
  {
    id: 'sunset-rose',
    bg: '#120a14',
    surface: '#1d1121',
    elevated: '#2b1931',
    border: '#482b54',
    accent: '#ec4899',
    text: '#fdf2f8',
    label: {
      ar: 'وردي غروب',
      en: 'Sunset Rose',
      zh: '落日玫粉',
    },
  },
  {
    id: 'arctic-daylight',
    bg: '#e9eef6',
    surface: '#ffffff',
    elevated: '#f3f6fb',
    border: '#cbd5e1',
    accent: '#2563eb',
    text: '#0f172a',
    label: {
      ar: 'نهاري فاتح',
      en: 'Arctic Light',
      zh: '极地浅色',
    },
  },
];

export const QUICK_ACCENT_SWATCHES = [
  '#7c5cff',
  '#a855f7',
  '#3b82f6',
  '#f5b82e',
  '#f43f5e',
  '#10b981',
  '#06b6d4',
  '#f97316',
  '#ec4899',
  '#6366f1',
];

export function isValidHexColor(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(hex.trim());
}

export function normalizeHexColor(input: string, fallback: string): string {
  const clean = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toLowerCase()}`;
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const safe = normalizeHexColor(hex, '#000000').slice(1);
  return {
    r: parseInt(safe.slice(0, 2), 16),
    g: parseInt(safe.slice(2, 4), 16),
    b: parseInt(safe.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t
  );
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function isLightColor(hex: string): boolean {
  return getRelativeLuminance(hex) > 0.42;
}

export function isDefaultSiteTheme(theme: SiteThemeConfig): boolean {
  return (
    theme.bg.toLowerCase() === DEFAULT_SITE_THEME.bg &&
    theme.surface.toLowerCase() === DEFAULT_SITE_THEME.surface &&
    theme.elevated.toLowerCase() === DEFAULT_SITE_THEME.elevated &&
    theme.border.toLowerCase() === DEFAULT_SITE_THEME.border &&
    theme.accent.toLowerCase() === DEFAULT_SITE_THEME.accent &&
    theme.text.toLowerCase() === DEFAULT_SITE_THEME.text
  );
}

export function computeThemeCssVars(theme: SiteThemeConfig): Record<string, string> {
  const bg = normalizeHexColor(theme.bg, DEFAULT_SITE_THEME.bg);
  const surface = normalizeHexColor(theme.surface, DEFAULT_SITE_THEME.surface);
  const elevated = normalizeHexColor(theme.elevated, DEFAULT_SITE_THEME.elevated);
  const border = normalizeHexColor(theme.border, DEFAULT_SITE_THEME.border);
  const accent = normalizeHexColor(theme.accent, DEFAULT_SITE_THEME.accent);
  const text = normalizeHexColor(theme.text, DEFAULT_SITE_THEME.text);

  const lightMode = isLightColor(surface);
  const accentRgb = hexToRgb(accent);
  const accentFg = isLightColor(accent) ? '#0f172a' : '#ffffff';
  const accentHover = lightMode ? mixHex(accent, '#000000', 0.14) : mixHex(accent, '#ffffff', 0.14);
  const control = lightMode ? mixHex(elevated, '#0f172a', 0.07) : mixHex(elevated, '#ffffff', 0.07);
  const textMuted = mixHex(text, surface, 0.38);
  const textDim = mixHex(text, surface, 0.54);

  return {
    '--theme-bg': bg,
    '--theme-surface': surface,
    '--theme-elevated': elevated,
    '--theme-control': control,
    '--theme-border': border,
    '--theme-accent': accent,
    '--theme-accent-hover': accentHover,
    '--theme-accent-fg': accentFg,
    '--theme-accent-rgb': `${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}`,
    '--theme-accent-soft': `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, ${lightMode ? 0.14 : 0.2})`,
    '--theme-text': text,
    '--theme-text-muted': textMuted,
    '--theme-text-dim': textDim,
    '--theme-mode': lightMode ? 'light' : 'dark',
  };
}

function hslToHex(h: number, s: number, l: number): string {
  const sn = s / 100;
  const ln = l / 100;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = ln - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color);
  };
  return rgbToHex(f(0), f(8), f(4));
}

export function generateHarmoniousRandomTheme(seed?: number): SiteThemeConfig {
  const rand = typeof seed === 'number' ? Math.abs(Math.sin(seed * 9301 + 49297)) : Math.random();
  const baseHue = Math.floor(rand * 360);
  const accentHue = (baseHue + 28 + Math.floor(((rand * 137) % 1) * 45)) % 360;

  return {
    id: `custom-${Date.now()}`,
    bg: hslToHex(baseHue, 28, 5),
    surface: hslToHex(baseHue, 25, 9),
    elevated: hslToHex(baseHue, 24, 14),
    border: hslToHex(baseHue, 24, 24),
    accent: hslToHex(accentHue, 86, 58),
    text: hslToHex(baseHue, 20, 94),
  };
}

export function loadSavedSiteTheme(): SiteThemeConfig {
  try {
    const raw = window.localStorage.getItem(SITE_THEME_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SITE_THEME };
    const parsed = JSON.parse(raw) as Partial<SiteThemeConfig>;
    return {
      id: typeof parsed.id === 'string' ? parsed.id : 'custom',
      bg: normalizeHexColor(parsed.bg || '', DEFAULT_SITE_THEME.bg),
      surface: normalizeHexColor(parsed.surface || '', DEFAULT_SITE_THEME.surface),
      elevated: normalizeHexColor(parsed.elevated || '', DEFAULT_SITE_THEME.elevated),
      border: normalizeHexColor(parsed.border || '', DEFAULT_SITE_THEME.border),
      accent: normalizeHexColor(parsed.accent || '', DEFAULT_SITE_THEME.accent),
      text: normalizeHexColor(parsed.text || '', DEFAULT_SITE_THEME.text),
    };
  } catch {
    return { ...DEFAULT_SITE_THEME };
  }
}

export function applySiteTheme(theme: SiteThemeConfig): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const vars = computeThemeCssVars(theme);
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }

  root.setAttribute('data-custom-theme', 'true');
  root.setAttribute('data-theme-mode', vars['--theme-mode']);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', vars['--theme-surface']);
  }

  try {
    window.localStorage.setItem(SITE_THEME_STORAGE_KEY, JSON.stringify(theme));
  } catch {
    // Ignore storage quota errors
  }
}
