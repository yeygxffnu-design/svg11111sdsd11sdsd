import type { LayerShineConfig } from './projectComposer';

export type WatermarkContentType = 'image' | 'text' | 'signature';

export type WatermarkFontWeight = 'Regular' | 'Medium' | 'Semibold' | 'Bold' | 'ExtraBold';

export type SignatureGridDensity = 'normal' | 'dense';

export interface WatermarkConfig {
  contentType: WatermarkContentType;
  text: string;
  brandTitle: string;
  brandSubtitle: string;
  showFullScreenGrid: boolean;
  gridOpacity: number; // 10 to 90 (%)
  gridAngle: number; // -75 to 75 (deg)
  gridDensity: SignatureGridDensity;
  antiAiShield: boolean;
  antiAiHardBake: boolean;
  fontFamily: string;
  fontSize: number;
  color: string;
  fontWeight: WatermarkFontWeight;
  imageDataUrl: string | null;
  imageWidth: number;
  imageHeight: number;
  x: number;
  y: number;
  scale: number; // 10 to 300 (%)
  rotation: number; // -180 to 180 (deg)
  opacity: number; // 0 to 100 (%)
  imageKey: string;
}

export interface AppliedWatermarkLayer {
  imageKey: string;
  text?: string;
  dataUrl: string;
  width: number;
  height: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  animWidth: number;
  animHeight: number;
  gridDataUrl?: string;
  gridOpacity?: number;
  antiAiShield?: boolean;
  antiAiHardBake?: boolean;
  shine?: LayerShineConfig;
}

export const WATERMARK_FONTS: { label: string; value: string }[] = [
  { label: 'PingFang / Microsoft YaHei', value: '"PingFang SC", "Microsoft YaHei", sans-serif' },
  { label: 'Inter / System UI', value: 'Inter, system-ui, -apple-system, sans-serif' },
  { label: 'Cairo / Tajawal (Arabic)', value: '"Cairo", "Tajawal", sans-serif' },
  { label: 'Arial / Helvetica', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Impact / Bold Display', value: 'Impact, "Arial Black", sans-serif' },
  { label: 'Georgia / Serif', value: 'Georgia, "Times New Roman", serif' },
  { label: 'Courier / Monospace', value: '"Courier New", monospace' },
];

export const WATERMARK_WEIGHT_MAP: Record<WatermarkFontWeight, number> = {
  Regular: 400,
  Medium: 500,
  Semibold: 600,
  Bold: 700,
  ExtraBold: 800,
};

export function createDefaultWatermarkConfig(
  animWidth = 413,
  animHeight = 413,
  existingAssets: Record<string, string> = {}
): WatermarkConfig {
  let baseKey = 'watermark';
  let idx = 1;
  while (existingAssets[baseKey]) {
    baseKey = `watermark_${idx++}`;
  }

  return {
    contentType: 'text',
    text: 'Watermark',
    brandTitle: 'أحمد للتصميم',
    brandSubtitle: 'ahmed.gifts',
    showFullScreenGrid: true,
    gridOpacity: 38,
    gridAngle: -42,
    gridDensity: 'normal',
    antiAiShield: true,
    antiAiHardBake: false,
    fontFamily: WATERMARK_FONTS[0].value,
    fontSize: 32,
    color: '#ffffff',
    fontWeight: 'Semibold',
    imageDataUrl: null,
    imageWidth: 180,
    imageHeight: 60,
    x: Math.round(animWidth * 0.5),
    y: Math.round(animHeight * 0.85),
    scale: 69,
    rotation: 0,
    opacity: 80,
    imageKey: baseKey,
  };
}

export function normalizeHexColor(input: string, fallback = '#ffffff'): string {
  const trimmed = (input || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toLowerCase()}`;
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function estimateTextDimensions(
  text: string,
  fontSize: number,
  fontWeight: WatermarkFontWeight = 'Semibold'
): { width: number; height: number } {
  const content = (text || ' ').trim() || ' ';
  const clampedSize = Math.max(8, Math.min(240, Number(fontSize) || 32));
  const weightFactor =
    fontWeight === 'ExtraBold'
      ? 1.08
      : fontWeight === 'Bold'
        ? 1.05
        : fontWeight === 'Semibold'
          ? 1.02
          : 1.0;

  let charUnits = 0;
  for (const ch of content) {
    const code = ch.charCodeAt(0);
    // CJK or wide glyphs vs Latin/Arabic
    if (code > 0x2e80) {
      charUnits += 1.0;
    } else if (ch === ' ') {
      charUnits += 0.35;
    } else {
      charUnits += 0.58;
    }
  }

  const width = Math.max(24, Math.round(charUnits * clampedSize * weightFactor + clampedSize * 0.4));
  const height = Math.max(16, Math.round(clampedSize * 1.22));
  return { width, height };
}

export function getWatermarkBaseDimensions(config: WatermarkConfig): {
  width: number;
  height: number;
} {
  if (config.contentType === 'image') {
    return {
      width: Math.max(1, Math.round(config.imageWidth || 180)),
      height: Math.max(1, Math.round(config.imageHeight || 60)),
    };
  }
  if (config.contentType === 'signature') {
    const titleDim = estimateTextDimensions(config.brandTitle || 'Brand', config.fontSize, config.fontWeight);
    const subStr = (config.brandSubtitle || '').trim();
    const subDim = subStr
      ? estimateTextDimensions(subStr, Math.round(config.fontSize * 0.68), 'Medium')
      : { width: 0, height: 0 };
    const iconW = Math.round(config.fontSize * 1.35);
    const row1W = iconW + Math.round(config.fontSize * 0.28) + titleDim.width;
    const width = Math.max(80, Math.max(row1W, subDim.width) + Math.round(config.fontSize * 0.6));
    const height = Math.max(
      40,
      Math.round(titleDim.height + (subStr ? subDim.height + config.fontSize * 0.16 : 0) + config.fontSize * 0.4)
    );
    return { width, height };
  }
  return estimateTextDimensions(config.text, config.fontSize, config.fontWeight);
}

export function computeSnapPosition(
  gridRow: 0 | 1 | 2,
  gridCol: 0 | 1 | 2,
  animWidth: number,
  animHeight: number,
  wmWidth: number,
  wmHeight: number,
  scalePct: number
): { x: number; y: number } {
  const W = Math.max(1, animWidth);
  const H = Math.max(1, animHeight);
  const s = Math.max(0.1, (Number(scalePct) || 100) / 100);
  const halfW = Math.min(W * 0.45, (wmWidth * s) / 2);
  const halfH = Math.min(H * 0.45, (wmHeight * s) / 2);
  const padX = Math.max(12, Math.round(W * 0.04));
  const padY = Math.max(12, Math.round(H * 0.04));

  const xPositions: [number, number, number] = [
    Math.round(padX + halfW),
    Math.round(W / 2),
    Math.round(W - padX - halfW),
  ];
  const yPositions: [number, number, number] = [
    Math.round(padY + halfH),
    Math.round(H / 2),
    Math.round(H - padY - halfH),
  ];

  return {
    x: Math.max(0, Math.min(W, xPositions[gridCol])),
    y: Math.max(0, Math.min(H, yPositions[gridRow])),
  };
}

export function computeAffineMatrix2D(
  centerX: number,
  centerY: number,
  width: number,
  height: number,
  scalePct: number,
  rotationDeg: number
): [number, number, number, number, number, number] {
  const s = Math.max(0.05, (Number(scalePct) || 100) / 100);
  const rad = ((Number(rotationDeg) || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const a = s * cos;
  const b = s * sin;
  const c = -s * sin;
  const d = s * cos;

  const halfW = width / 2;
  const halfH = height / 2;

  const tx = centerX - (a * halfW + c * halfH);
  const ty = centerY - (b * halfW + d * halfH);

  return [a, b, c, d, tx, ty];
}

export function validateWatermarkImageKey(
  imageKey: string,
  existingAssets: Record<string, string> = {}
): {
  valid: boolean;
  available: boolean;
  normalizedKey: string;
  status: 'available' | 'exists' | 'empty' | 'invalid';
} {
  const trimmed = (imageKey || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      available: false,
      normalizedKey: '',
      status: 'empty',
    };
  }
  if (/[\\/:*?"<>|]/.test(trimmed)) {
    return {
      valid: false,
      available: false,
      normalizedKey: trimmed,
      status: 'invalid',
    };
  }
  if (Object.prototype.hasOwnProperty.call(existingAssets, trimmed)) {
    return {
      valid: true,
      available: false,
      normalizedKey: trimmed,
      status: 'exists',
    };
  }
  return {
    valid: true,
    available: true,
    normalizedKey: trimmed,
    status: 'available',
  };
}

/**
 * Generates a deterministic non-obvious structural sprite key when Anti-AI Protection is enabled
 * so exported SVGA files do not expose an easily deleted "watermark" layer name.
 */
export function generateStealthWatermarkSpriteKey(seedKey: string, slotIndex = 0): string {
  const src = String(seedKey || 'wm_sig');
  let hash = 2166136261;
  for (let i = 0; i < src.length; i++) {
    hash ^= src.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  const prefixes = ['fx_matte_node', 'core_render_mesh', 'comp_aura_pass', 'stage_sheen_layer'];
  const prefix = prefixes[Math.abs(slotIndex) % prefixes.length];
  return `${prefix}_${hex}_${slotIndex}`;
}

/**
 * Draws the geometric origami Gift Box + Ribbon Bow emblem matching the reference style
 * (open angled gift box body with stylized ribbon wings & diagonal bevel cut).
 */
export function drawOrigamiGiftIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  fillColor = '#ffffff'
): void {
  const s = Math.max(8, size);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = fillColor;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Bottom U-shaped origami box base with diagonal center ribbon split
  // Left wall + bottom curve
  ctx.beginPath();
  ctx.moveTo(s * 0.08, s * 0.34);
  ctx.lineTo(s * 0.30, s * 0.44);
  ctx.lineTo(s * 0.30, s * 0.72);
  ctx.lineTo(s * 0.56, s * 0.85);
  ctx.lineTo(s * 0.56, s * 0.96);
  ctx.lineTo(s * 0.14, s * 0.78);
  ctx.quadraticCurveTo(s * 0.08, s * 0.74, s * 0.08, s * 0.65);
  ctx.closePath();
  ctx.fill();

  // Right angled box face + upper-right diagonal ribbon corner
  ctx.beginPath();
  ctx.moveTo(s * 0.92, s * 0.30);
  ctx.lineTo(s * 0.92, s * 0.68);
  ctx.quadraticCurveTo(s * 0.92, s * 0.77, s * 0.82, s * 0.82);
  ctx.lineTo(s * 0.54, s * 0.96);
  ctx.lineTo(s * 0.54, s * 0.79);
  ctx.lineTo(s * 0.75, s * 0.69);
  ctx.lineTo(s * 0.75, s * 0.42);
  ctx.closePath();
  ctx.fill();

  // Left dynamic ribbon wing curving upward-right
  ctx.beginPath();
  ctx.moveTo(s * 0.10, s * 0.25);
  ctx.quadraticCurveTo(s * 0.26, s * 0.06, s * 0.46, s * 0.24);
  ctx.lineTo(s * 0.50, s * 0.44);
  ctx.lineTo(s * 0.34, s * 0.37);
  ctx.quadraticCurveTo(s * 0.24, s * 0.23, s * 0.12, s * 0.30);
  ctx.closePath();
  ctx.fill();

  // Right dynamic ribbon bow wing curving from center-top to top-right
  ctx.beginPath();
  ctx.moveTo(s * 0.50, s * 0.24);
  ctx.quadraticCurveTo(s * 0.70, s * 0.05, s * 0.90, s * 0.20);
  ctx.lineTo(s * 0.82, s * 0.31);
  ctx.quadraticCurveTo(s * 0.68, s * 0.22, s * 0.54, s * 0.38);
  ctx.closePath();
  ctx.fill();

  // Subtle center ribbon diamond accent
  ctx.beginPath();
  ctx.moveTo(s * 0.50, s * 0.38);
  ctx.lineTo(s * 0.62, s * 0.48);
  ctx.lineTo(s * 0.50, s * 0.61);
  ctx.lineTo(s * 0.38, s * 0.48);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Adds deterministic high-frequency dual-polarity micro-perturbation across rendered
 * watermark alpha/luminance pixels to disrupt AI inpainting and color-threshold removal.
 */
export function applyAntiAiDefenseToBuffer(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number
): void {
  if (!rgba || width <= 0 || height <= 0) return;
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const i = (rowOffset + x) * 4;
      const a = rgba[i + 3];
      if (a < 18) continue;

      // Orthogonal checkerboard + prime-phase harmonic modulation (invisible to eyes, disrupts AI matte nets)
      const phase = ((x * 7 + y * 13) & 3) - 1.5;
      const diagWave = ((x + y) % 5 === 0) ? 1 : -1;
      const deltaLum = Math.round(phase * 2.2 * diagWave);
      const deltaAlpha = ((x ^ y) & 1) === 0 ? 3 : -3;

      rgba[i] = Math.max(0, Math.min(255, rgba[i] + deltaLum));
      rgba[i + 1] = Math.max(0, Math.min(255, rgba[i + 1] + deltaLum));
      rgba[i + 2] = Math.max(0, Math.min(255, rgba[i + 2] + deltaLum));
      if (a > 24 && a < 252) {
        rgba[i + 3] = Math.max(18, Math.min(255, a + deltaAlpha));
      }
    }
  }
}

/**
 * Renders the Brand Signature Emblem canvas ([Origami Gift Icon] + Brand Title + centered Subtitle below)
 * matching the signature badge visual template.
 */
export function renderBrandSignatureBadgeCanvas(options: {
  brandTitle: string;
  brandSubtitle: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: WatermarkFontWeight;
  color: string;
  antiAiShield: boolean;
}): { dataUrl: string; width: number; height: number } {
  if (typeof document === 'undefined') {
    return { dataUrl: '', width: 240, height: 84 };
  }

  const title = (options.brandTitle || '').trim() || 'Brand Name';
  const subtitle = (options.brandSubtitle || '').trim();
  const fontSize = Math.max(12, Math.min(220, Number(options.fontSize) || 34));
  const weightNum = WATERMARK_WEIGHT_MAP[options.fontWeight] || 700;
  const fillCol = normalizeHexColor(options.color, '#ffffff');

  const titleFont = `${weightNum} ${fontSize}px ${options.fontFamily}`;
  const subFontSize = Math.max(10, Math.round(fontSize * 0.68));
  const subFont = `600 ${subFontSize}px ${options.fontFamily}`;

  const cv = document.createElement('canvas');
  const mCtx = cv.getContext('2d');
  if (!mCtx) return { dataUrl: '', width: 240, height: 84 };

  mCtx.font = titleFont;
  const titleW = Math.ceil(mCtx.measureText(title).width);
  mCtx.font = subFont;
  const subW = subtitle ? Math.ceil(mCtx.measureText(subtitle).width) : 0;

  const iconSize = Math.round(fontSize * 1.28);
  const iconGap = Math.round(fontSize * 0.24);
  const row1W = iconSize + iconGap + titleW;

  const padX = Math.max(14, Math.round(fontSize * 0.4));
  const padY = Math.max(10, Math.round(fontSize * 0.3));
  const row1H = Math.max(iconSize, Math.round(fontSize * 1.15));
  const rowGap = subtitle ? Math.round(fontSize * 0.22) : 0;
  const row2H = subtitle ? Math.round(subFontSize * 1.18) : 0;

  const width = Math.max(96, Math.ceil(Math.max(row1W, subW) + padX * 2));
  const height = Math.max(44, Math.ceil(padY * 2 + row1H + rowGap + row2H));

  cv.width = width;
  cv.height = height;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { dataUrl: '', width, height };

  ctx.clearRect(0, 0, width, height);

  // Dual-contrast ambient drop shadow so signature remains razor-sharp on bright & dark gifts
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = Math.max(3, Math.round(fontSize * 0.16));
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.max(1, Math.round(fontSize * 0.05));

  const row1StartX = (width - row1W) / 2;
  const row1CenterY = padY + row1H / 2;

  // Draw origami Gift Box icon
  drawOrigamiGiftIcon(ctx, row1StartX, row1CenterY - iconSize / 2, iconSize, fillCol);

  // Draw main brand name right beside the icon
  ctx.font = titleFont;
  ctx.fillStyle = fillCol;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(title, row1StartX + iconSize + iconGap, row1CenterY + fontSize * 0.04);

  // Draw centered subtitle (e.g., domain / handle) beneath Row 1
  if (subtitle) {
    const row2CenterY = padY + row1H + rowGap + row2H / 2;
    ctx.font = subFont;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(subtitle, width / 2, row2CenterY);
  }

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;

  if (options.antiAiShield) {
    try {
      const imgData = ctx.getImageData(0, 0, width, height);
      applyAntiAiDefenseToBuffer(imgData.data, width, height);
      ctx.putImageData(imgData, 0, 0);
    } catch (_) {}
  }

  return {
    dataUrl: cv.toDataURL('image/png'),
    width,
    height,
  };
}

/**
 * Renders the full-screen Anti-AI Diagonal Dashed Grid overlay (- - - [Gift Icon] Label - - -)
 * matching the tiled security watermark pattern across the entire frame.
 */
export function renderDiagonalAntiAiGridCanvas(options: {
  width: number;
  height: number;
  label: string;
  fontFamily: string;
  color: string;
  angleDeg?: number;
  density?: SignatureGridDensity;
  antiAiShield?: boolean;
}): string {
  if (typeof document === 'undefined') return '';
  const W = Math.max(120, Math.min(1600, Math.round(options.width || 500)));
  const H = Math.max(120, Math.min(1600, Math.round(options.height || 500)));

  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '';

  ctx.clearRect(0, 0, W, H);

  const labelStr = (options.label || '').trim() || 'Watermark';
  const fillCol = normalizeHexColor(options.color, '#ffffff');
  const angleRad = ((Number(options.angleDeg ?? -42) || -42) * Math.PI) / 180;
  const baseUnit = Math.max(300, Math.min(W, H));
  const stampFontSize = Math.max(11, Math.min(26, Math.round(baseUnit * 0.036)));
  const stampIconSize = Math.round(stampFontSize * 1.25);
  const stampFont = `600 ${stampFontSize}px ${options.fontFamily}`;

  ctx.font = stampFont;
  const textW = Math.ceil(ctx.measureText(labelStr).width);
  const stampW = stampIconSize + 4 + textW;

  const isDense = options.density === 'dense';
  const rowSpacing = Math.max(64, Math.round(baseUnit * (isDense ? 0.22 : 0.30)));
  const colSpacing = Math.max(stampW + 52, Math.round(stampW + baseUnit * (isDense ? 0.16 : 0.25)));
  const diag = Math.ceil(Math.hypot(W, H)) + colSpacing;

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(angleRad);

  let rowIdx = 0;
  for (let y = -diag / 2; y <= diag / 2; y += rowSpacing) {
    const staggerX = (rowIdx % 2) * (colSpacing * 0.5);
    rowIdx++;

    for (let x = -diag / 2 + staggerX; x <= diag / 2; x += colSpacing) {
      // Draw dashed segment leading into the stamp
      const segStart = x - colSpacing + stampW / 2 + 10;
      const segEnd = x - stampW / 2 - 10;
      if (segEnd > segStart + 8) {
        if (options.antiAiShield) {
          // Subtle dark under-stroke breaks uniform color subtraction by AI tools
          ctx.save();
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.32)';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([7, 6]);
          ctx.beginPath();
          ctx.moveTo(segStart, y + 0.8);
          ctx.lineTo(segEnd, y + 0.8);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.strokeStyle = fillCol;
        ctx.lineWidth = 1.25;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(segStart, y);
        ctx.lineTo(segEnd, y);
        ctx.stroke();
        ctx.restore();
      }

      // Draw mini gift icon + text stamp with protective shadow
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 3;
      ctx.shadowOffsetY = 1;

      const sLeft = x - stampW / 2;
      drawOrigamiGiftIcon(ctx, sLeft, y - stampIconSize / 2, stampIconSize, fillCol);

      ctx.font = stampFont;
      ctx.fillStyle = fillCol;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelStr, sLeft + stampIconSize + 4, y + 1);
      ctx.restore();
    }
  }

  ctx.restore();

  if (options.antiAiShield) {
    try {
      const imgData = ctx.getImageData(0, 0, W, H);
      applyAntiAiDefenseToBuffer(imgData.data, W, H);
      ctx.putImageData(imgData, 0, 0);
    } catch (_) {}
  }

  return cv.toDataURL('image/png');
}
