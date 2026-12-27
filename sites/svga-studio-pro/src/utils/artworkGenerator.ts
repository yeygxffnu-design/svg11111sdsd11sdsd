import type { SequenceLibraryItem } from '../types/svga';

export interface GeneratedArtBundle {
  layers: Record<'avatar' | 'frame' | 'planet' | 'wing' | 'badge', { src: string; width: number; height: number }>;
  sequences: SequenceLibraryItem[];
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function createGoldGradient(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#fff6cc');
  g.addColorStop(0.22, '#f4c553');
  g.addColorStop(0.45, '#b6731a');
  g.addColorStop(0.68, '#ffe794');
  g.addColorStop(0.86, '#c88420');
  g.addColorStop(1, '#6f420a');
  return g;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/**
 * 1. Stylized Avatar Portrait (头像) - circular portrait with sunglasses and warm rim light
 */
function generateAvatarAsset(): { src: string; width: number; height: number } {
  const w = 236;
  const h = 236;
  const [c, ctx] = makeCanvas(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const r = 112;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Warm crimson-amber studio background matching the video
  const bg = ctx.createRadialGradient(cx, cy - 20, 12, cx, cy, r + 10);
  bg.addColorStop(0, '#9b2419');
  bg.addColorStop(0.55, '#59110d');
  bg.addColorStop(1, '#190607');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle background bokeh sparks
  for (let i = 0; i < 14; i++) {
    const bx = 26 + ((i * 37) % 184);
    const by = 22 + ((i * 53) % 160);
    const br = 3 + (i % 5) * 2.5;
    const bgSpark = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    bgSpark.addColorStop(0, 'rgba(255, 195, 110, 0.35)');
    bgSpark.addColorStop(1, 'rgba(255, 140, 60, 0)');
    ctx.fillStyle = bgSpark;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shoulders / dark jacket
  const coatGrad = ctx.createLinearGradient(cx - 80, cy + 50, cx + 80, cy + 125);
  coatGrad.addColorStop(0, '#2a1612');
  coatGrad.addColorStop(0.5, '#140c0d');
  coatGrad.addColorStop(1, '#2f1a10');
  ctx.fillStyle = coatGrad;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 108, 92, 54, 0, Math.PI, 0, false);
  ctx.lineTo(cx + 95, h);
  ctx.lineTo(cx - 95, h);
  ctx.closePath();
  ctx.fill();

  // Collar V-neck shirt
  ctx.fillStyle = '#20171a';
  ctx.beginPath();
  ctx.moveTo(cx - 28, cy + 68);
  ctx.lineTo(cx, cy + 114);
  ctx.lineTo(cx + 28, cy + 68);
  ctx.closePath();
  ctx.fill();

  // Neck
  const neckGrad = ctx.createLinearGradient(cx - 24, cy + 44, cx + 24, cy + 88);
  neckGrad.addColorStop(0, '#b56e4c');
  neckGrad.addColorStop(0.5, '#d58c63');
  neckGrad.addColorStop(1, '#7c432b');
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.roundRect(cx - 22, cy + 46, 44, 46, 12);
  ctx.fill();

  // Neck shadow under chin
  ctx.fillStyle = 'rgba(42, 16, 10, 0.55)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 58, 22, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ears
  ctx.fillStyle = '#c87e58';
  ctx.beginPath();
  ctx.ellipse(cx - 46, cy + 8, 9, 17, -0.1, 0, Math.PI * 2);
  ctx.ellipse(cx + 46, cy + 8, 9, 17, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Face oval with warm studio sculpting
  const faceGrad = ctx.createRadialGradient(cx - 10, cy - 8, 8, cx, cy + 4, 62);
  faceGrad.addColorStop(0, '#efb187');
  faceGrad.addColorStop(0.55, '#d1875e');
  faceGrad.addColorStop(0.88, '#965134');
  faceGrad.addColorStop(1, '#612d1d');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 45, cy - 20);
  ctx.bezierCurveTo(cx - 46, cy + 28, cx - 32, cy + 56, cx, cy + 60);
  ctx.bezierCurveTo(cx + 32, cy + 56, cx + 46, cy + 28, cx + 45, cy - 20);
  ctx.bezierCurveTo(cx + 44, cy - 58, cx - 44, cy - 58, cx - 45, cy - 20);
  ctx.closePath();
  ctx.fill();

  // Light stubble & jaw contour
  const beardGrad = ctx.createLinearGradient(cx, cy + 24, cx, cy + 62);
  beardGrad.addColorStop(0, 'rgba(32, 18, 15, 0)');
  beardGrad.addColorStop(0.55, 'rgba(26, 14, 12, 0.42)');
  beardGrad.addColorStop(1, 'rgba(20, 10, 10, 0.72)');
  ctx.fillStyle = beardGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 42, cy + 16);
  ctx.bezierCurveTo(cx - 38, cy + 48, cx - 22, cy + 58, cx, cy + 60);
  ctx.bezierCurveTo(cx + 22, cy + 58, cx + 38, cy + 48, cx + 42, cy + 16);
  ctx.bezierCurveTo(cx + 24, cy + 36, cx - 24, cy + 36, cx - 42, cy + 16);
  ctx.closePath();
  ctx.fill();

  // Nose bridge & highlight
  ctx.strokeStyle = 'rgba(255, 224, 194, 0.42)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 1, cy - 2);
  ctx.lineTo(cx - 2, cy + 18);
  ctx.stroke();

  ctx.fillStyle = 'rgba(72, 32, 20, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 22, 10, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Mustache & mouth
  ctx.fillStyle = 'rgba(24, 14, 12, 0.72)';
  ctx.beginPath();
  ctx.moveTo(cx - 19, cy + 33);
  ctx.quadraticCurveTo(cx, cy + 25, cx + 19, cy + 33);
  ctx.quadraticCurveTo(cx, cy + 31, cx - 19, cy + 33);
  ctx.fill();

  ctx.strokeStyle = '#6c3228';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy + 36);
  ctx.quadraticCurveTo(cx, cy + 40, cx + 14, cy + 35);
  ctx.stroke();

  ctx.fillStyle = 'rgba(235, 165, 138, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 40, 8, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dark textured hair crown
  const hairGrad = ctx.createLinearGradient(cx - 50, cy - 82, cx + 52, cy - 12);
  hairGrad.addColorStop(0, '#2a2224');
  hairGrad.addColorStop(0.45, '#120e11');
  hairGrad.addColorStop(1, '#261b19');
  ctx.fillStyle = hairGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 48, cy - 4);
  ctx.bezierCurveTo(cx - 56, cy - 44, cx - 36, cy - 78, cx + 4, cy - 78);
  ctx.bezierCurveTo(cx + 42, cy - 76, cx + 58, cy - 44, cx + 48, cy - 4);
  ctx.bezierCurveTo(cx + 42, cy - 26, cx + 28, cy - 38, cx + 12, cy - 34);
  ctx.bezierCurveTo(cx - 4, cy - 44, cx - 26, cy - 36, cx - 40, cy - 22);
  ctx.closePath();
  ctx.fill();

  // Hair tuft strands
  ctx.strokeStyle = '#3b2d2a';
  ctx.lineWidth = 2.2;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 11, cy - 68 + Math.abs(i) * 4);
    ctx.quadraticCurveTo(cx + i * 13 + 6, cy - 50, cx + i * 10 - 3, cy - 34);
    ctx.stroke();
  }

  // Iconic Designer Dark Sunglasses (matching video)
  ctx.save();
  // Frame bridge & arms
  ctx.strokeStyle = '#0c0c10';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 47, cy - 4);
  ctx.lineTo(cx - 39, cy - 5);
  ctx.moveTo(cx + 39, cy - 5);
  ctx.lineTo(cx + 47, cy - 4);
  ctx.moveTo(cx - 7, cy - 5);
  ctx.quadraticCurveTo(cx, cy - 8, cx + 7, cy - 5);
  ctx.stroke();

  const drawLens = (lx: number) => {
    const lensGrad = ctx.createLinearGradient(lx - 18, cy - 14, lx + 18, cy + 16);
    lensGrad.addColorStop(0, '#2a2d36');
    lensGrad.addColorStop(0.35, '#0c0e13');
    lensGrad.addColorStop(1, '#1a1618');
    ctx.fillStyle = lensGrad;
    ctx.strokeStyle = '#09090c';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.roundRect(lx - 18, cy - 12, 36, 25, [7, 7, 13, 13]);
    ctx.fill();
    ctx.stroke();

    // Diagonal glass reflection
    ctx.fillStyle = 'rgba(255, 240, 210, 0.22)';
    ctx.beginPath();
    ctx.moveTo(lx - 13, cy - 9);
    ctx.lineTo(lx - 3, cy - 9);
    ctx.lineTo(lx - 12, cy + 8);
    ctx.lineTo(lx - 16, cy + 4);
    ctx.closePath();
    ctx.fill();
  };

  drawLens(cx - 21);
  drawLens(cx + 21);
  ctx.restore();

  // Golden inner rim vignette
  const rim = ctx.createRadialGradient(cx, cy, r - 18, cx, cy, r);
  rim.addColorStop(0, 'rgba(0,0,0,0)');
  rim.addColorStop(0.8, 'rgba(18, 8, 6, 0.45)');
  rim.addColorStop(1, 'rgba(255, 200, 95, 0.45)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, w, h);

  ctx.restore();
  return { src: c.toDataURL('image/png'), width: w, height: h };
}

/**
 * 2. Ornate Gold Filigree Base Frame (底框)
 */
function generateFrameAsset(): { src: string; width: number; height: number } {
  const w = 368;
  const h = 368;
  const [c, ctx] = makeCanvas(w, h);
  const cx = w / 2;
  const cy = h / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 10;

  // Main double metallic ring
  const ringGrad = createGoldGradient(ctx, 30, 30, w - 30, h - 30);
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, 124, 0, Math.PI * 2);
  ctx.stroke();

  // Inner dark metallic groove
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#331d07';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 117, 0, Math.PI * 2);
  ctx.stroke();

  // Inner bright platinum/gold trim
  ctx.strokeStyle = '#fff1b8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.stroke();

  // Outer sweeping baroque filigree scrolls (8 symmetrical flourishes)
  const scrollAngles = [-2.55, -2.05, -1.25, -0.55, 0.35, 1.05, 1.9, 2.55];
  scrollAngles.forEach((angle, idx) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Sculpted gold crest arc
    const g = createGoldGradient(ctx, 115, -35, 168, 35);
    ctx.strokeStyle = g;
    ctx.lineWidth = idx % 2 === 0 ? 7.5 : 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(123, -24);
    ctx.bezierCurveTo(154, -22, 165, -2, 146, 16);
    ctx.bezierCurveTo(135, 26, 122, 18, 126, 6);
    ctx.stroke();

    // Inner bright highlight filigree
    ctx.strokeStyle = '#fff5d0';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(126, -21);
    ctx.bezierCurveTo(150, -18, 158, -1, 143, 13);
    ctx.stroke();

    // Small golden pearl stud
    ctx.fillStyle = '#fff2be';
    ctx.beginPath();
    ctx.arc(146, -18, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Lower ornate cradle flourishes (matching bottom curves of the frame in video)
  ctx.save();
  ctx.translate(cx, cy);
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.scale(dir, 1);
    const g = createGoldGradient(ctx, 0, 100, 150, 175);
    ctx.strokeStyle = g;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(124, 24);
    ctx.bezierCurveTo(156, 78, 142, 146, 68, 154);
    ctx.bezierCurveTo(36, 158, 16, 142, 0, 134);
    ctx.stroke();

    // Secondary silver-white inner ribbon
    const silverGrad = ctx.createLinearGradient(0, 110, 135, 160);
    silverGrad.addColorStop(0, '#ffffff');
    silverGrad.addColorStop(0.5, '#cbd5e1');
    silverGrad.addColorStop(1, '#f8d679');
    ctx.strokeStyle = silverGrad;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(118, 42);
    ctx.bezierCurveTo(138, 86, 124, 134, 62, 142);
    ctx.stroke();

    // Bottom corner curl
    ctx.strokeStyle = g;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(126, 98);
    ctx.bezierCurveTo(155, 112, 158, 142, 132, 156);
    ctx.bezierCurveTo(112, 166, 98, 152, 106, 136);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Top crown arch
  ctx.save();
  ctx.translate(cx, cy);
  const topG = createGoldGradient(ctx, -90, -160, 90, -110);
  ctx.strokeStyle = topG;
  ctx.lineWidth = 8.5;
  ctx.beginPath();
  ctx.moveTo(-76, -116);
  ctx.bezierCurveTo(-36, -158, 36, -158, 76, -116);
  ctx.stroke();
  ctx.strokeStyle = '#fff6cf';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-66, -120);
  ctx.bezierCurveTo(-30, -152, 30, -152, 66, -120);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
  return { src: c.toDataURL('image/png'), width: w, height: h };
}

/**
 * 3. Golden Ringed Purple-Sapphire Crystal Planet (星球)
 */
function generatePlanetAsset(): { src: string; width: number; height: number } {
  const w = 186;
  const h = 186;
  const [c, ctx] = makeCanvas(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const r = 48;

  // Back half of orbital gold ring
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.46);
  ctx.strokeStyle = createGoldGradient(ctx, -84, -26, 84, 26);
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(0, 0, 80, 27, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#fff6d6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 76, 23, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Outer golden bezel cage around the planet
  ctx.save();
  const cageGrad = createGoldGradient(ctx, cx - r - 8, cy - r - 8, cx + r + 8, cy + r + 8);
  ctx.fillStyle = cageGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 9, 0, Math.PI * 2);
  ctx.fill();

  // Faceted crown claws around bezel
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.2;
    ctx.fillStyle = '#ffe99f';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * (r + 7), cy + Math.sin(a) * (r + 7), 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep sapphire-amethyst crystal core
  const coreGrad = ctx.createRadialGradient(cx - 14, cy - 16, 4, cx, cy, r);
  coreGrad.addColorStop(0, '#eef2ff');
  coreGrad.addColorStop(0.22, '#9385ff');
  coreGrad.addColorStop(0.55, '#4b37b8');
  coreGrad.addColorStop(0.84, '#211369');
  coreGrad.addColorStop(1, '#0d072f');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Diamond crystal facets inside the orb
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
  ctx.clip();

  for (let i = 0; i < 12; i++) {
    const a1 = (i * Math.PI) / 6;
    const a2 = ((i + 1) * Math.PI) / 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r);
    ctx.lineTo(cx + Math.cos(a2) * r, cy + Math.sin(a2) * r);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(180, 168, 255, 0.24)' : 'rgba(20, 12, 72, 0.26)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 232, 255, 0.28)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // Inner faceted octagon
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const x = cx + Math.cos(a) * (r * 0.52);
    const y = cy + Math.sin(a) * (r * 0.52);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(220, 215, 255, 0.22)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Central brilliant sparkle star
  drawFourPointStar(ctx, cx - 10, cy - 12, 16, 3.2, '#ffffff');
  drawFourPointStar(ctx, cx + 14, cy + 10, 9, 2, '#d8c8ff');
  ctx.restore();

  // Golden ring inner rim
  ctx.strokeStyle = '#ffefad';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Front half of orbital gold ring (crosses over the crystal orb!)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.46);
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 6;
  ctx.strokeStyle = createGoldGradient(ctx, -84, 0, 84, 28);
  ctx.lineWidth = 11.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(0, 0, 80, 27, 0, 0.05, Math.PI - 0.05);
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#fff8dc';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, 76, 23, 0, 0.12, Math.PI - 0.12);
  ctx.stroke();

  // Embedded diamonds along the front orbital band
  const gemPositions = [-58, -32, -8, 18, 44, 64];
  gemPositions.forEach((gx) => {
    const gy = Math.sqrt(Math.max(0, 1 - (gx / 78) ** 2)) * 25;
    drawFourPointStar(ctx, gx, gy, 5.2, 1.8, '#ffffff');
  });
  ctx.restore();

  return { src: c.toDataURL('image/png'), width: w, height: h };
}

/**
 * 4. Ornate Golden Wing with Silver Crystal Feathers (翅膀)
 */
function generateWingAsset(): { src: string; width: number; height: number } {
  const w = 152;
  const h = 264;
  const [c, ctx] = makeCanvas(w, h);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
  ctx.shadowBlur = 8;

  const feathers = [
    // Upper tall sweeping primary plume
    { sx: 36, sy: 224, c1x: 112, c1y: 162, c2x: 84, c2y: 66, ex: 34, ey: 14, width: 22 },
    { sx: 46, sy: 226, c1x: 128, c1y: 170, c2x: 122, c2y: 92, ex: 74, ey: 50, width: 20 },
    { sx: 54, sy: 228, c1x: 136, c1y: 184, c2x: 144, c2y: 126, ex: 108, ey: 96, width: 18 },
    { sx: 58, sy: 230, c1x: 130, c1y: 204, c2x: 138, c2y: 162, ex: 118, ey: 142, width: 15 },
    { sx: 54, sy: 234, c1x: 114, c1y: 220, c2x: 122, c2y: 192, ex: 104, ey: 182, width: 13 },
  ];

  feathers.forEach((f, idx) => {
    const goldG = createGoldGradient(ctx, f.sx, f.sy, f.ex, f.ey);
    ctx.beginPath();
    ctx.moveTo(f.sx, f.sy);
    ctx.bezierCurveTo(f.c1x, f.c1y, f.c2x, f.c2y, f.ex, f.ey);
    ctx.bezierCurveTo(f.c2x - f.width * 1.4, f.c2y + 10, f.c1x - f.width * 1.6, f.c1y + 6, f.sx - 8, f.sy - 8);
    ctx.closePath();
    ctx.fillStyle = goldG;
    ctx.fill();
    ctx.strokeStyle = '#5c3306';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Inner silver-diamond crystal feather inlay
    const crystalG = ctx.createLinearGradient(f.sx, f.sy, f.ex, f.ey);
    crystalG.addColorStop(0, '#fde68a');
    crystalG.addColorStop(0.45, '#ffffff');
    crystalG.addColorStop(0.75, '#bfdbfe');
    crystalG.addColorStop(1, '#fff7cc');
    ctx.beginPath();
    ctx.moveTo(f.sx + 2, f.sy - 14);
    ctx.bezierCurveTo(
      f.c1x - f.width * 0.45,
      f.c1y - 2,
      f.c2x - f.width * 0.4,
      f.c2y + 4,
      f.ex + 4,
      f.ey + 12
    );
    ctx.bezierCurveTo(
      f.c2x - f.width * 0.95,
      f.c2y + 8,
      f.c1x - f.width * 1.05,
      f.c1y + 4,
      f.sx - 4,
      f.sy - 14
    );
    ctx.closePath();
    ctx.fillStyle = crystalG;
    ctx.fill();

    // Center golden spine ridge
    ctx.strokeStyle = '#fff5cc';
    ctx.lineWidth = idx === 0 ? 2.4 : 1.8;
    ctx.beginPath();
    ctx.moveTo(f.sx, f.sy - 6);
    ctx.bezierCurveTo(
      f.c1x - f.width * 0.6,
      f.c1y,
      f.c2x - f.width * 0.55,
      f.c2y + 4,
      f.ex + 2,
      f.ey + 6
    );
    ctx.stroke();
  });

  // Sculpted sleek golden wing shoulder filigree scroll
  const baseGrad = createGoldGradient(ctx, 22, 188, 76, 250);
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.moveTo(26, 244);
  ctx.bezierCurveTo(32, 212, 50, 188, 72, 198);
  ctx.bezierCurveTo(84, 204, 78, 228, 56, 238);
  ctx.bezierCurveTo(44, 244, 34, 248, 26, 244);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#fff3be';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Inner dark metallic inset groove on wing clasp
  ctx.strokeStyle = '#5c3306';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(34, 238);
  ctx.bezierCurveTo(42, 218, 54, 204, 66, 206);
  ctx.stroke();

  // Brilliant diamond stud on wing crest
  drawFourPointStar(ctx, 56, 216, 8.5, 2.4, '#ffffff');
  drawFourPointStar(ctx, 84, 134, 7.5, 2, '#ffffff');
  ctx.restore();

  return { src: c.toDataURL('image/png'), width: w, height: h };
}

/**
 * 5. Luxury Metallic VIP5 Nameplate Badge (铭牌)
 */
function generateBadgeAsset(): { src: string; width: number; height: number } {
  const w = 196;
  const h = 66;
  const [c, ctx] = makeCanvas(w, h);

  const traceOctagon = (pad: number, bevel: number) => {
    ctx.beginPath();
    ctx.moveTo(pad + bevel, pad);
    ctx.lineTo(w - pad - bevel, pad);
    ctx.lineTo(w - pad, pad + bevel);
    ctx.lineTo(w - pad, h - pad - bevel);
    ctx.lineTo(w - pad - bevel, h - pad);
    ctx.lineTo(pad + bevel, h - pad);
    ctx.lineTo(pad, h - pad - bevel);
    ctx.lineTo(pad, pad + bevel);
    ctx.closePath();
  };

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 10;

  // Outer gold chrome frame
  traceOctagon(3, 14);
  ctx.fillStyle = createGoldGradient(ctx, 0, 0, w, h);
  ctx.fill();

  // Inner dark metallic bevel
  ctx.shadowBlur = 0;
  traceOctagon(8, 11);
  const innerBg = ctx.createLinearGradient(0, 8, 0, h - 8);
  innerBg.addColorStop(0, '#2a2219');
  innerBg.addColorStop(0.45, '#120e0b');
  innerBg.addColorStop(1, '#22170e');
  ctx.fillStyle = innerBg;
  ctx.fill();

  // Subtle horizontal chrome edge accents
  traceOctagon(10, 10);
  ctx.strokeStyle = 'rgba(255, 224, 138, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Corner wing-like metallic ticks
  ctx.fillStyle = '#fff1b8';
  ctx.fillRect(18, 7, 26, 2.5);
  ctx.fillRect(w - 44, 7, 26, 2.5);
  ctx.fillRect(18, h - 9.5, 26, 2.5);
  ctx.fillRect(w - 44, h - 9.5, 26, 2.5);

  // Embossed 3D "VIP5" gold typography
  ctx.font = 'italic 900 38px "Plus Jakarta Sans", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Deep shadow extrusion
  ctx.fillStyle = '#3b1d03';
  ctx.fillText('VIP5', w / 2 + 2, h / 2 + 4);

  // Outer dark gold stroke
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#6b3b06';
  ctx.strokeText('VIP5', w / 2, h / 2 + 1);

  // Gleaming metallic gradient fill
  const textGrad = ctx.createLinearGradient(0, 14, 0, h - 14);
  textGrad.addColorStop(0, '#ffffff');
  textGrad.addColorStop(0.24, '#ffe89c');
  textGrad.addColorStop(0.52, '#f1b233');
  textGrad.addColorStop(0.74, '#9c5b0b');
  textGrad.addColorStop(1, '#ffdf85');
  ctx.fillStyle = textGrad;
  ctx.fillText('VIP5', w / 2, h / 2 + 1);

  // Crisp top highlight sheen
  ctx.strokeStyle = 'rgba(255, 250, 225, 0.7)';
  ctx.lineWidth = 0.8;
  ctx.strokeText('VIP5', w / 2, h / 2 + 0.5);

  ctx.restore();
  return { src: c.toDataURL('image/png'), width: w, height: h };
}

/**
 * Procedural Sequence Frame Generators (matching video 1:09-1:15 library)
 */
function generateSequenceLibrary(): SequenceLibraryItem[] {
  const size = 128;

  // 1. 烟1 (24 frames) - curling golden-amber smoke wisp
  const smokeFrames: string[] = [];
  for (let i = 0; i < 24; i++) {
    const [c, ctx] = makeCanvas(size, size);
    const p = i / 24;
    for (let k = 0; k < 6; k++) {
      const t = (p + k / 6) % 1;
      const y = size - 14 - t * (size - 28);
      const x = size / 2 + Math.sin(t * Math.PI * 3 + k) * (14 + t * 14);
      const rad = 10 + t * 24;
      const alpha = Math.sin(t * Math.PI) * 0.48;
      const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
      g.addColorStop(0, `rgba(255, 210, 145, ${alpha})`);
      g.addColorStop(0.55, `rgba(210, 130, 75, ${alpha * 0.55})`);
      g.addColorStop(1, 'rgba(120, 60, 30, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    smokeFrames.push(c.toDataURL('image/png'));
  }

  // 2. 烟花1 (16 frames) - warm starburst firework ring
  const fireworkFrames: string[] = [];
  for (let i = 0; i < 16; i++) {
    const [c, ctx] = makeCanvas(size, size);
    const p = i / 15;
    const rays = 18;
    const cx = size / 2;
    const cy = size / 2;
    for (let r = 0; r < rays; r++) {
      const a = (r / rays) * Math.PI * 2 + (r % 2) * 0.08;
      const dist = 6 + p * 46 * (0.75 + (r % 3) * 0.14);
      const tail = Math.max(2, dist - 14 * (1 - p * 0.4));
      const alpha = Math.max(0, 1 - p * 0.85);
      ctx.strokeStyle = r % 2 === 0 ? `rgba(255, 224, 130, ${alpha})` : `rgba(255, 115, 70, ${alpha})`;
      ctx.lineWidth = 2.2 * (1 - p * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * tail, cy + Math.sin(a) * tail);
      ctx.lineTo(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 250, 220, ${alpha})`;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, 2.2 * (1 - p * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    fireworkFrames.push(c.toDataURL('image/png'));
  }

  // 3. burst_white_6f (6 frames) - crisp white energy ring burst
  const burstFrames: string[] = [];
  for (let i = 0; i < 6; i++) {
    const [c, ctx] = makeCanvas(size, size);
    const p = (i + 0.5) / 6;
    const cx = size / 2;
    const cy = size / 2;
    const rad = 12 + p * 44;
    const alpha = Math.sin(p * Math.PI);
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.9})`;
    ctx.lineWidth = 4 * (1 - p * 0.6);
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + p * 0.4;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * (rad + 4), cy + Math.sin(a) * (rad + 4), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    burstFrames.push(c.toDataURL('image/png'));
  }

  // 4. star1 (12 frames) - radiant golden 4-point lens flare star (seen in video 0:00 & 1:32)
  const starFrames: string[] = [];
  for (let i = 0; i < 12; i++) {
    const [c, ctx] = makeCanvas(size, size);
    const p = i / 12;
    const pulse = 0.55 + Math.sin(p * Math.PI * 2) * 0.45;
    const cx = size / 2;
    const cy = size / 2;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 48 * pulse + 8);
    glow.addColorStop(0, `rgba(255, 255, 240, ${0.95 * pulse})`);
    glow.addColorStop(0.25, `rgba(255, 206, 95, ${0.72 * pulse})`);
    glow.addColorStop(0.6, `rgba(245, 140, 35, ${0.28 * pulse})`);
    glow.addColorStop(1, 'rgba(245, 140, 35, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p * Math.PI * 0.25);
    drawFourPointStar(ctx, 0, 0, 52 * pulse + 6, 4.5 * pulse + 1.5, '#fff9de');
    drawFourPointStar(ctx, 0, 0, 34 * pulse + 4, 3, '#ffffff');
    ctx.restore();
    starFrames.push(c.toDataURL('image/png'));
  }

  // 5. 火1 (10 frames) - vibrant flame burst
  const fireFrames: string[] = [];
  for (let i = 0; i < 10; i++) {
    const [c, ctx] = makeCanvas(size, size);
    const p = i / 10;
    const cx = size / 2;
    const cy = size / 2 + 10;
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k - 2) * 0.26 + Math.sin(p * Math.PI * 2 + k) * 0.12;
      const len = 34 + Math.sin(p * Math.PI * 2 + k * 1.4) * 14;
      const fx = cx + Math.cos(a) * len;
      const fy = cy + Math.sin(a) * len;
      const fg = ctx.createRadialGradient(cx, cy, 3, fx, fy, 26);
      fg.addColorStop(0, 'rgba(255, 248, 190, 0.95)');
      fg.addColorStop(0.45, 'rgba(255, 140, 30, 0.78)');
      fg.addColorStop(1, 'rgba(220, 40, 10, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy + 12);
      ctx.quadraticCurveTo(cx + (k - 2) * 16, cy - 12, fx, fy);
      ctx.quadraticCurveTo(cx + (k - 2) * 8 + 14, cy + 2, cx + 14, cy + 12);
      ctx.closePath();
      ctx.fill();
    }
    fireFrames.push(c.toDataURL('image/png'));
  }

  // 6. blue_water_16f (16 frames) - cyan-blue glowing energy splash
  const waterFrames: string[] = [];
  for (let i = 0; i < 16; i++) {
    const [c, ctx] = makeCanvas(size, size);
    const p = i / 16;
    const cx = size / 2;
    const cy = size / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p * Math.PI * 2);
    for (let k = 0; k < 3; k++) {
      ctx.rotate((Math.PI * 2) / 3);
      const wg = ctx.createLinearGradient(-30, -10, 42, 10);
      wg.addColorStop(0, 'rgba(56, 189, 248, 0)');
      wg.addColorStop(0.5, 'rgba(125, 211, 252, 0.92)');
      wg.addColorStop(1, 'rgba(224, 242, 254, 0)');
      ctx.strokeStyle = wg;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 28 + Math.sin(p * Math.PI * 2 + k) * 6, -0.4, 1.3);
      ctx.stroke();
    }
    ctx.restore();
    waterFrames.push(c.toDataURL('image/png'));
  }

  // 7. 闪电1 (8 frames) - electric plasma lightning arc (seen in video 1:11-1:32)
  const lightningFrames: string[] = [];
  for (let i = 0; i < 8; i++) {
    const [c, ctx] = makeCanvas(size, size);
    const seed = (i + 1) * 97;
    const pts: Array<[number, number]> = [];
    const steps = 8;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = 14 + t * (size - 28);
      const jitter = s === 0 || s === steps ? 0 : Math.sin(seed + s * 3.7) * 20;
      const y = size / 2 + jitter;
      pts.push([x, y]);
    }
    // Outer electric blue-white halo
    ctx.save();
    ctx.shadowColor = '#93c5fd';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.88)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();

    // Inner white bolt core
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Small fork branch
    const mid = pts[3];
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(mid[0], mid[1]);
    ctx.lineTo(mid[0] + 16, mid[1] - 18 + (i % 2) * 36);
    ctx.lineTo(mid[0] + 30, mid[1] - 12 + (i % 2) * 26);
    ctx.stroke();
    ctx.restore();
    lightningFrames.push(c.toDataURL('image/png'));
  }

  return [
    { id: 'smoke1', name: '烟1', frameCount: 24, previewFrames: smokeFrames, defaultSize: 140 },
    { id: 'firework1', name: '烟花1', frameCount: 16, previewFrames: fireworkFrames, defaultSize: 140 },
    { id: 'burst_white_6f', name: 'burst_white_6f', frameCount: 6, previewFrames: burstFrames, defaultSize: 130 },
    { id: 'star1', name: 'star1', frameCount: 12, previewFrames: starFrames, defaultSize: 110 },
    { id: 'fire1', name: '火1', frameCount: 10, previewFrames: fireFrames, defaultSize: 130 },
    { id: 'blue_water_16f', name: 'blue_water_16f', frameCount: 16, previewFrames: waterFrames, defaultSize: 135 },
    { id: 'lightning1', name: '闪电1', frameCount: 8, previewFrames: lightningFrames, defaultSize: 160 },
  ];
}

let cachedBundle: GeneratedArtBundle | null = null;

export function getGeneratedArtBundle(): GeneratedArtBundle {
  if (cachedBundle) return cachedBundle;
  cachedBundle = {
    layers: {
      avatar: generateAvatarAsset(),
      frame: generateFrameAsset(),
      planet: generatePlanetAsset(),
      wing: generateWingAsset(),
      badge: generateBadgeAsset(),
    },
    sequences: generateSequenceLibrary(),
  };
  return cachedBundle;
}
