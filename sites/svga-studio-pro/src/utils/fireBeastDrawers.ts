import { mulberry32 } from './math';

export type FireBeastArchetype =
  | 'fireFalcon'
  | 'fireLion'
  | 'fireDragon'
  | 'fireWolf'
  | 'firePhoenix'
  | 'fireTiger'
  | 'fireWings'
  | 'fireCrown'
  | 'fireSwords'
  | 'fireTornado'
  | 'fireSkull'
  | 'fireHeart'
  | 'fireShield'
  | 'fireMeteor'
  | 'fireButterfly'
  | 'thunderEagle'
  | 'fireTrident'
  | 'fireStallion'
  | 'fireDiamond'
  | 'fireClawSlash';

export interface BeastDrawPalette {
  c1: string; // hot core (white-yellow)
  c2: string; // mid fire (gold-orange)
  c3: string; // outer flame (crimson-deep)
  seed: number;
}

const TAU = Math.PI * 2;

function drawGlowBackdrop(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  c2: string,
  c3: string,
  alpha = 0.55
) {
  const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
  g.addColorStop(0, c2);
  g.addColorStop(0.5, c3);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawFlameTongue(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  len: number,
  width: number,
  wobble: number,
  c1: string,
  c2: string,
  c3: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const g = ctx.createLinearGradient(0, 0, len, 0);
  g.addColorStop(0, c1);
  g.addColorStop(0.45, c2);
  g.addColorStop(0.85, c3);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -width * 0.45);
  ctx.quadraticCurveTo(len * 0.45, -width * 0.65 + wobble, len, wobble * 0.6);
  ctx.quadraticCurveTo(len * 0.45, width * 0.65 + wobble, 0, width * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRisingEmbers(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spread: number,
  t: number,
  count: number,
  pal: BeastDrawPalette
) {
  const rng = mulberry32(pal.seed + 911);
  for (let i = 0; i < count; i++) {
    const ph = (t + rng()) % 1;
    const baseX = cx + (rng() - 0.5) * spread * 1.6;
    const x = baseX + Math.sin(ph * TAU * 2 + rng() * 6) * spread * 0.14;
    const y = cy + spread * 0.55 - ph * spread * 1.45;
    const r = (1.2 + rng() * 2.4) * (1 - ph * 0.5);
    const a = Math.sin(ph * Math.PI);
    ctx.save();
    ctx.globalAlpha = a * 0.92;
    ctx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? pal.c1 : pal.c2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawJaggedBolt(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  jitter: number,
  seed: number,
  c1: string,
  c2: string
) {
  const rng = mulberry32(seed);
  const steps = 6;
  const pts: Array<[number, number]> = [[x1, y1]];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (let s = 1; s < steps; s++) {
    const f = s / steps;
    const off = (rng() - 0.5) * jitter;
    pts.push([x1 + dx * f + nx * off, y1 + dy * f + ny * off]);
  }
  pts.push([x2, y2]);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = c2;
  ctx.lineWidth = 4.2;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();

  ctx.strokeStyle = c1;
  ctx.lineWidth = 1.8;
  ctx.globalAlpha = 0.98;
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders 20 genuinely distinct, bespoke luxury fiery beast & epic VFX silhouettes.
 * All motion uses exact integer multiples of TAU * t (t in [0, 1)) for 100% seamless SVGA looping!
 */
export function drawFireBeastFrame(
  ctx: CanvasRenderingContext2D,
  archetype: FireBeastArchetype,
  size: number,
  t: number,
  pal: BeastDrawPalette
) {
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.44;
  const wave1 = Math.sin(t * TAU);
  const wave2 = Math.sin(t * TAU * 2);
  const cos1 = Math.cos(t * TAU);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  switch (archetype) {
    case 'fireFalcon': {
      // صقر ناري — Soaring Blazing Falcon with flapping feathered flame wings & fierce golden eyes
      drawGlowBackdrop(ctx, cx, cy, R * 1.05, pal.c2, pal.c3, 0.45 + 0.1 * wave1);
      const flap = wave1 * 0.14;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx + side * R * 0.08, cy + R * 0.04);
        ctx.scale(side, 1);
        ctx.rotate(-0.12 + flap);

        // 6 sweeping layered flame wing feathers
        for (let f = 0; f < 6; f++) {
          const frac = f / 5;
          const ang = -0.78 + frac * 1.08 + Math.sin(t * TAU + f) * 0.04;
          const len = R * (0.98 - frac * 0.34);
          const wid = R * (0.24 - frac * 0.025);
          drawFlameTongue(ctx, 0, frac * R * 0.16, ang, len, wid, Math.sin(t * TAU * 2 + f) * R * 0.06, pal.c1, pal.c2, pal.c3);
        }

        // Crisp upper wing leading edge
        const wg = ctx.createLinearGradient(0, -R * 0.5, R * 0.9, -R * 0.2);
        wg.addColorStop(0, '#ffffff');
        wg.addColorStop(0.4, pal.c1);
        wg.addColorStop(1, pal.c3);
        ctx.strokeStyle = wg;
        ctx.lineWidth = Math.max(2, R * 0.055);
        ctx.beginPath();
        ctx.moveTo(0, -R * 0.06);
        ctx.quadraticCurveTo(R * 0.45, -R * 0.65, R * 0.95, -R * 0.52);
        ctx.stroke();
        ctx.restore();
      }

      // Tail feathers fan
      for (let k = -2; k <= 2; k++) {
        drawFlameTongue(
          ctx,
          cx + k * R * 0.05,
          cy + R * 0.24,
          Math.PI / 2 + k * 0.18,
          R * (0.58 - Math.abs(k) * 0.07),
          R * 0.14,
          Math.sin(t * TAU + k) * R * 0.04,
          pal.c1,
          pal.c2,
          pal.c3
        );
      }

      // Sculpted Falcon Torso & Fierce Raptor Head
      const bg = ctx.createRadialGradient(cx, cy - R * 0.15, R * 0.04, cx, cy, R * 0.45);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.45, pal.c1);
      bg.addColorStop(1, pal.c3);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(cx, cy - R * 0.46); // crown
      ctx.quadraticCurveTo(cx + R * 0.18, cy - R * 0.36, cx + R * 0.14, cy - R * 0.14);
      ctx.lineTo(cx + R * 0.18, cy + R * 0.22);
      ctx.lineTo(cx, cy + R * 0.36);
      ctx.lineTo(cx - R * 0.18, cy + R * 0.22);
      ctx.lineTo(cx - R * 0.14, cy - R * 0.14);
      ctx.quadraticCurveTo(cx - R * 0.18, cy - R * 0.36, cx, cy - R * 0.46);
      ctx.closePath();
      ctx.fill();

      // Hooked Falcon Beak + Blazing Eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx - R * 0.06, cy - R * 0.26);
      ctx.lineTo(cx + R * 0.06, cy - R * 0.26);
      ctx.lineTo(cx, cy - R * 0.1);
      ctx.closePath();
      ctx.fill();

      for (const s of [-1, 1]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(cx + s * R * 0.04, cy - R * 0.3);
        ctx.lineTo(cx + s * R * 0.13, cy - R * 0.34);
        ctx.lineTo(cx + s * R * 0.1, cy - R * 0.27);
        ctx.closePath();
        ctx.fill();
      }
      drawRisingEmbers(ctx, cx, cy, R, t, 14, pal);
      break;
    }

    case 'fireLion': {
      // أسد ناري — Roaring Royal Fire Lion with undulating blazing flame mane
      drawGlowBackdrop(ctx, cx, cy, R * 1.08, pal.c2, pal.c3, 0.55);

      // 20 radiating undulating flame mane locks
      const locks = 20;
      for (let i = 0; i < locks; i++) {
        const ang = (i / locks) * TAU;
        const pulse = 0.85 + 0.18 * Math.sin(t * TAU * 2 + i * 1.1);
        const len = R * (0.98 + (i % 2) * 0.12) * pulse;
        const wob = Math.sin(t * TAU + i * 0.9) * R * 0.09;
        drawFlameTongue(
          ctx,
          cx + Math.cos(ang) * R * 0.22,
          cy + Math.sin(ang) * R * 0.22,
          ang,
          len * 0.78,
          R * 0.24,
          wob,
          pal.c1,
          pal.c2,
          pal.c3
        );
      }

      // Lion Head Silhouette & Ears
      const hg = ctx.createRadialGradient(cx, cy - R * 0.05, R * 0.06, cx, cy, R * 0.55);
      hg.addColorStop(0, '#ffffff');
      hg.addColorStop(0.5, pal.c2);
      hg.addColorStop(1, pal.c3);
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.moveTo(cx - R * 0.32, cy - R * 0.36); // left ear
      ctx.lineTo(cx - R * 0.14, cy - R * 0.34);
      ctx.quadraticCurveTo(cx, cy - R * 0.42, cx + R * 0.14, cy - R * 0.34);
      ctx.lineTo(cx + R * 0.32, cy - R * 0.36); // right ear
      ctx.lineTo(cx + R * 0.36, cy - R * 0.04);
      ctx.quadraticCurveTo(cx + R * 0.3, cy + R * 0.32, cx, cy + R * 0.42); // jaw
      ctx.quadraticCurveTo(cx - R * 0.3, cy + R * 0.32, cx - R * 0.36, cy - R * 0.04);
      ctx.closePath();
      ctx.fill();

      // Fierce Brow & Glowing Slanted Lion Eyes
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.8, R * 0.045);
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(cx + s * R * 0.07, cy - R * 0.04);
        ctx.lineTo(cx + s * R * 0.24, cy - R * 0.12);
        ctx.lineTo(cx + s * R * 0.18, cy - R * 0.01);
        ctx.closePath();
        ctx.fill();
      }
      // Snout bridge + Nose + Roaring Fangs
      ctx.fillStyle = pal.c1;
      ctx.beginPath();
      ctx.moveTo(cx - R * 0.11, cy + R * 0.09);
      ctx.lineTo(cx + R * 0.11, cy + R * 0.09);
      ctx.lineTo(cx, cy + R * 0.21);
      ctx.closePath();
      ctx.fill();
      // Glowing roar breath ring
      ctx.strokeStyle = pal.c1;
      ctx.lineWidth = Math.max(1.5, R * 0.035);
      ctx.globalAlpha = 0.65 + 0.3 * wave2;
      ctx.beginPath();
      ctx.arc(cx, cy + R * 0.27, R * (0.09 + 0.02 * wave1), 0, TAU);
      ctx.stroke();
      drawRisingEmbers(ctx, cx, cy, R, t, 14, pal);
      break;
    }

    case 'fireDragon': {
      // تنين ناري — Coiling Royal Inferno Dragon with curved flame body, horns & fire breath
      drawGlowBackdrop(ctx, cx, cy, R * 1.05, pal.c2, pal.c3, 0.48);

      // Coiling S-shaped dragon spine with glowing fiery dorsal spikes
      const segs = 22;
      const spine: Array<[number, number, number]> = [];
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const ang = -Math.PI * 0.7 + f * Math.PI * 1.85;
        const rad = R * (0.74 - f * 0.22) + Math.sin(t * TAU + f * 5) * R * 0.05;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad * 0.88;
        spine.push([px, py, ang]);
      }

      // Draw blazing body segments & fiery dorsal spines
      for (let i = segs; i >= 1; i--) {
        const [x, y, ang] = spine[i];
        const f = i / segs;
        const segR = R * (0.07 + Math.sin(f * Math.PI) * 0.13);
        const g = ctx.createRadialGradient(x, y, 0, x, y, segR * 1.4);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.45, pal.c2);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, segR * 1.35, 0, TAU);
        ctx.fill();

        if (i % 2 === 0) {
          drawFlameTongue(
            ctx,
            x,
            y,
            ang - Math.PI * 0.2,
            R * 0.28,
            R * 0.1,
            Math.sin(t * TAU * 2 + i) * R * 0.04,
            pal.c1,
            pal.c2,
            pal.c3
          );
        }
      }

      // Horned Dragon Head at spine[0] breathing roaring fire!
      const [hx, hy] = spine[0];
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(0.25 + wave1 * 0.08);
      // Fire Breath Cone
      for (let b = -1; b <= 1; b++) {
        drawFlameTongue(
          ctx,
          R * 0.12,
          0,
          b * 0.18,
          R * (0.65 + 0.15 * wave2),
          R * 0.2,
          Math.sin(t * TAU * 2 + b) * R * 0.06,
          '#ffffff',
          pal.c1,
          pal.c3
        );
      }
      // Sculpted Dragon Head + Swept Horns
      ctx.fillStyle = pal.c1;
      ctx.beginPath();
      ctx.moveTo(R * 0.22, -R * 0.02);
      ctx.lineTo(-R * 0.06, -R * 0.14);
      ctx.lineTo(-R * 0.28, -R * 0.26); // top horn
      ctx.lineTo(-R * 0.14, -R * 0.06);
      ctx.lineTo(-R * 0.22, R * 0.12); // lower jaw spike
      ctx.lineTo(R * 0.16, R * 0.1);
      ctx.closePath();
      ctx.fill();
      // Blazing dragon eye
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(R * 0.02, -R * 0.04, R * 0.045, 0, TAU);
      ctx.fill();
      ctx.restore();
      drawRisingEmbers(ctx, cx, cy, R, t, 14, pal);
      break;
    }

    case 'fireWolf': {
      // ذئب ناري — Howling Blazing Wolf silhouette with fiery mane streams
      drawGlowBackdrop(ctx, cx, cy, R * 1.02, pal.c2, pal.c3, 0.48);

      // Billowing flame mane streaks behind neck
      for (let i = 0; i < 9; i++) {
        const frac = i / 8;
        const yOff = -R * 0.35 + frac * R * 0.82;
        drawFlameTongue(
          ctx,
          cx - R * 0.1,
          cy + yOff,
          Math.PI + (frac - 0.5) * 0.55,
          R * (0.68 + 0.14 * Math.sin(t * TAU + i)),
          R * 0.17,
          Math.sin(t * TAU * 2 + i) * R * 0.06,
          pal.c1,
          pal.c2,
          pal.c3
        );
      }

      // Howling Wolf Profile Silhouette
      const wg = ctx.createLinearGradient(cx - R * 0.4, cy + R * 0.4, cx + R * 0.4, cy - R * 0.5);
      wg.addColorStop(0, pal.c3);
      wg.addColorStop(0.5, pal.c2);
      wg.addColorStop(1, '#ffffff');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.moveTo(cx - R * 0.36, cy + R * 0.52); // chest base
      ctx.quadraticCurveTo(cx - R * 0.42, cy - R * 0.08, cx - R * 0.18, cy - R * 0.34); // nape
      ctx.lineTo(cx - R * 0.22, cy - R * 0.66); // back ear tip
      ctx.lineTo(cx - R * 0.05, cy - R * 0.44);
      ctx.lineTo(cx + R * 0.06, cy - R * 0.62); // front ear tip
      ctx.lineTo(cx + R * 0.16, cy - R * 0.36); // forehead
      ctx.lineTo(cx + R * 0.54, cy - R * 0.48 + wave1 * R * 0.03); // howling snout tip
      ctx.lineTo(cx + R * 0.44, cy - R * 0.28); // upper jaw
      ctx.lineTo(cx + R * 0.26, cy - R * 0.22); // mouth interior
      ctx.lineTo(cx + R * 0.46, cy - R * 0.14); // lower jaw
      ctx.quadraticCurveTo(cx + R * 0.18, cy + R * 0.12, cx + R * 0.24, cy + R * 0.52); // throat
      ctx.closePath();
      ctx.fill();

      // Blazing wolf eye & howling energy wave
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx + R * 0.16, cy - R * 0.34, R * 0.065, R * 0.032, -0.35, 0, TAU);
      ctx.fill();
      for (let w = 0; w < 2; w++) {
        const ph = (t + w * 0.5) % 1;
        ctx.strokeStyle = pal.c1;
        ctx.lineWidth = 2;
        ctx.globalAlpha = (1 - ph) * 0.8;
        ctx.beginPath();
        ctx.arc(cx + R * 0.52, cy - R * 0.32, R * (0.1 + ph * 0.35), -0.9, 0.5);
        ctx.stroke();
      }
      drawRisingEmbers(ctx, cx, cy, R, t, 12, pal);
      break;
    }

    case 'firePhoenix': {
      // عنقاء نارية — Rising Mythical Phoenix with arched fire wings & flowing golden tail plumes
      drawGlowBackdrop(ctx, cx, cy, R * 1.1, pal.c2, pal.c3, 0.52);
      const wingLift = wave1 * 0.16;

      // Sweeping grand phoenix wings
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx, cy - R * 0.05);
        ctx.scale(side, 1);
        ctx.rotate(-0.35 + wingLift);
        for (let f = 0; f < 7; f++) {
          const ang = -1.05 + f * 0.26;
          const len = R * (1.06 - f * 0.08);
          drawFlameTongue(ctx, 0, 0, ang, len, R * 0.22, Math.sin(t * TAU * 2 + f) * R * 0.07, pal.c1, pal.c2, pal.c3);
        }
        ctx.restore();
      }

      // 3 Flowing S-curve golden tail ribbons
      for (let r = -1; r <= 1; r++) {
        ctx.save();
        ctx.strokeStyle = r === 0 ? '#ffffff' : pal.c2;
        ctx.lineWidth = Math.max(2.5, R * (r === 0 ? 0.08 : 0.06));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, cy + R * 0.12);
        ctx.bezierCurveTo(
          cx + r * R * 0.35 + wave1 * R * 0.1,
          cy + R * 0.45,
          cx - r * R * 0.25 - wave1 * R * 0.1,
          cy + R * 0.72,
          cx + r * R * 0.22,
          cy + R * 0.94
        );
        ctx.stroke();
        ctx.restore();
      }

      // Phoenix Graceful Neck & Triple Crown Plume
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx, cy - R * 0.08, R * 0.13, R * 0.28, 0, 0, TAU);
      ctx.fill();
      for (let c = -1; c <= 1; c++) {
        drawFlameTongue(ctx, cx, cy - R * 0.36, -Math.PI / 2 + c * 0.28, R * 0.42, R * 0.11, wave2 * R * 0.04, '#ffffff', pal.c1, pal.c2);
      }
      drawRisingEmbers(ctx, cx, cy, R, t, 16, pal);
      break;
    }

    case 'fireTiger': {
      // نمر ناري — Fierce Blazing Fire Tiger crest with glowing forehead flame stripes
      drawGlowBackdrop(ctx, cx, cy, R * 1.05, pal.c2, pal.c3, 0.5);
      // Cheek flame tufts
      for (const s of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          drawFlameTongue(
            ctx,
            cx + s * R * 0.28,
            cy - R * 0.05 + k * R * 0.12,
            s === 1 ? -0.2 + k * 0.24 : Math.PI + 0.2 - k * 0.24,
            R * 0.56,
            R * 0.18,
            Math.sin(t * TAU * 2 + k) * R * 0.05,
            pal.c1,
            pal.c2,
            pal.c3
          );
        }
      }
      // Tiger head outline
      ctx.strokeStyle = pal.c1;
      ctx.lineWidth = Math.max(2.5, R * 0.065);
      ctx.fillStyle = `${pal.c3}cc`;
      ctx.beginPath();
      ctx.moveTo(cx - R * 0.42, cy - R * 0.48); // left ear
      ctx.lineTo(cx - R * 0.16, cy - R * 0.36);
      ctx.lineTo(cx + R * 0.16, cy - R * 0.36);
      ctx.lineTo(cx + R * 0.42, cy - R * 0.48); // right ear
      ctx.lineTo(cx + R * 0.48, cy + R * 0.05);
      ctx.lineTo(cx + R * 0.24, cy + R * 0.44);
      ctx.lineTo(cx, cy + R * 0.52);
      ctx.lineTo(cx - R * 0.24, cy + R * 0.44);
      ctx.lineTo(cx - R * 0.48, cy + R * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Iconic King (王) glowing tiger forehead flame stripes
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, R * 0.055);
      ctx.beginPath();
      ctx.moveTo(cx, cy - R * 0.34);
      ctx.lineTo(cx, cy - R * 0.08);
      for (const yy of [-0.28, -0.2, -0.12]) {
        ctx.moveTo(cx - R * 0.16, cy + yy * R);
        ctx.lineTo(cx + R * 0.16, cy + yy * R);
      }
      ctx.stroke();

      // Piercing slanted glowing eyes + fangs
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(cx + s * R * 0.08, cy + R * 0.02);
        ctx.lineTo(cx + s * R * 0.3, cy - R * 0.08);
        ctx.lineTo(cx + s * R * 0.24, cy + R * 0.06);
        ctx.closePath();
        ctx.fill();
        // Fang
        ctx.beginPath();
        ctx.moveTo(cx + s * R * 0.12, cy + R * 0.26);
        ctx.lineTo(cx + s * R * 0.08, cy + R * 0.42);
        ctx.lineTo(cx + s * R * 0.16, cy + R * 0.28);
        ctx.closePath();
        ctx.fill();
      }
      drawRisingEmbers(ctx, cx, cy, R, t, 12, pal);
      break;
    }

    case 'fireWings': {
      // أجنحة نارية ملكية — Grand Symmetrical Flaming Angel/Imperial Wings (ideal for avatar frames)
      drawGlowBackdrop(ctx, cx, cy, R * 1.05, pal.c2, pal.c3, 0.38);
      const flap = wave1 * 0.13;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx + side * R * 0.16, cy + R * 0.12);
        ctx.scale(side, 1);
        ctx.rotate(flap);
        for (let tier = 0; tier < 2; tier++) {
          const count = tier === 0 ? 7 : 5;
          for (let f = 0; f < count; f++) {
            const frac = f / (count - 1);
            const ang = -1.15 + frac * 1.75;
            const len = R * (tier === 0 ? 0.94 - frac * 0.26 : 0.62 - frac * 0.18);
            const wid = R * (tier === 0 ? 0.22 : 0.16);
            drawFlameTongue(
              ctx,
              tier * R * 0.05,
              frac * R * 0.18,
              ang,
              len,
              wid,
              Math.sin(t * TAU * 2 + f) * R * 0.05,
              tier === 1 ? '#ffffff' : pal.c1,
              pal.c2,
              pal.c3
            );
          }
        }
        ctx.restore();
      }
      drawRisingEmbers(ctx, cx, cy, R, t, 16, pal);
      break;
    }

    case 'fireCrown': {
      // تاج ناري ملكي — Luxury Floating 5-Spire Inferno Crown with blazing tips & gem
      drawGlowBackdrop(ctx, cx, cy, R * 0.95, pal.c2, pal.c3, 0.5);
      const hoverY = cy + wave1 * R * 0.06;

      // Flame plumes erupting from all 5 crown spires
      const spires: Array<[number, number]> = [
        [-0.58, -0.22],
        [-0.32, -0.44],
        [0, -0.62],
        [0.32, -0.44],
        [0.58, -0.22],
      ];
      spires.forEach(([sx, sy], idx) => {
        drawFlameTongue(
          ctx,
          cx + sx * R,
          hoverY + sy * R,
          -Math.PI / 2 + sx * 0.25,
          R * (0.42 + (idx === 2 ? 0.18 : 0)),
          R * 0.16,
          Math.sin(t * TAU * 2 + idx) * R * 0.05,
          '#ffffff',
          pal.c1,
          pal.c3
        );
      });

      // Crown metallic fiery silhouette
      const cg = ctx.createLinearGradient(cx, hoverY - R * 0.6, cx, hoverY + R * 0.4);
      cg.addColorStop(0, '#ffffff');
      cg.addColorStop(0.45, pal.c1);
      cg.addColorStop(1, pal.c3);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(cx - R * 0.54, hoverY + R * 0.34);
      ctx.lineTo(cx - R * 0.62, hoverY - R * 0.22);
      ctx.lineTo(cx - R * 0.34, hoverY + R * 0.04);
      ctx.lineTo(cx - R * 0.32, hoverY - R * 0.44);
      ctx.lineTo(cx - R * 0.12, hoverY - R * 0.04);
      ctx.lineTo(cx, hoverY - R * 0.62);
      ctx.lineTo(cx + R * 0.12, hoverY - R * 0.04);
      ctx.lineTo(cx + R * 0.32, hoverY - R * 0.44);
      ctx.lineTo(cx + R * 0.34, hoverY + R * 0.04);
      ctx.lineTo(cx + R * 0.62, hoverY - R * 0.22);
      ctx.lineTo(cx + R * 0.54, hoverY + R * 0.34);
      ctx.closePath();
      ctx.fill();

      // Glowing center royal gem
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx, hoverY - R * 0.04);
      ctx.lineTo(cx + R * 0.11, hoverY + R * 0.12);
      ctx.lineTo(cx, hoverY + R * 0.28);
      ctx.lineTo(cx - R * 0.11, hoverY + R * 0.12);
      ctx.closePath();
      ctx.fill();
      drawRisingEmbers(ctx, cx, hoverY, R, t, 14, pal);
      break;
    }

    case 'fireSwords': {
      // سيوف نارية متقاطعة — Crossed Blazing Royal Swords with fire licking up the blades
      drawGlowBackdrop(ctx, cx, cy, R * 1.0, pal.c2, pal.c3, 0.48);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(side * (0.72 + wave1 * 0.04));

        // Flames licking upward along the blade
        for (let k = 0; k < 6; k++) {
          const yPos = R * 0.28 - k * R * 0.19;
          drawFlameTongue(
            ctx,
            0,
            yPos,
            -Math.PI / 2 + (k % 2 === 0 ? 0.22 : -0.22),
            R * 0.38,
            R * 0.16,
            Math.sin(t * TAU * 2 + k + side) * R * 0.05,
            pal.c1,
            pal.c2,
            pal.c3
          );
        }

        // Sharp Glowing Blade
        const bg = ctx.createLinearGradient(0, R * 0.45, 0, -R * 0.92);
        bg.addColorStop(0, pal.c3);
        bg.addColorStop(0.5, pal.c1);
        bg.addColorStop(1, '#ffffff');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(0, -R * 0.94);
        ctx.lineTo(R * 0.085, -R * 0.68);
        ctx.lineTo(R * 0.06, R * 0.42);
        ctx.lineTo(-R * 0.06, R * 0.42);
        ctx.lineTo(-R * 0.085, -R * 0.68);
        ctx.closePath();
        ctx.fill();

        // Crossguard & Pommel
        ctx.fillStyle = pal.c2;
        ctx.fillRect(-R * 0.24, R * 0.38, R * 0.48, R * 0.09);
        ctx.fillRect(-R * 0.04, R * 0.46, R * 0.08, R * 0.28);
        ctx.beginPath();
        ctx.arc(0, R * 0.78, R * 0.085, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      // Clash flare at center
      drawGlowBackdrop(ctx, cx, cy, R * (0.34 + 0.08 * wave2), '#ffffff', pal.c1, 0.95);
      drawRisingEmbers(ctx, cx, cy, R, t, 14, pal);
      break;
    }

    case 'fireTornado': {
      // إعصار ناري — Spiraling Roaring Fire Vortex Funnel
      drawGlowBackdrop(ctx, cx, cy, R * 1.0, pal.c2, pal.c3, 0.45);
      const rings = 14;
      for (let i = 0; i < rings; i++) {
        const f = i / (rings - 1); // 0 bottom -> 1 top
        const y = cy + R * 0.78 - f * R * 1.56;
        const rx = R * (0.12 + f * 0.62);
        const ry = rx * 0.3;
        const shiftX = Math.sin(t * TAU + f * 4.5) * R * 0.1;
        ctx.save();
        ctx.strokeStyle = i % 2 === 0 ? pal.c1 : pal.c2;
        ctx.lineWidth = Math.max(2.5, R * (0.06 + f * 0.06));
        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(f * Math.PI);
        ctx.beginPath();
        const startA = t * TAU * 2 + f * 5;
        ctx.ellipse(cx + shiftX, y, rx, ry, 0, startA, startA + Math.PI * 1.45);
        ctx.stroke();
        ctx.restore();
      }
      // Inner molten pillar
      drawFlameTongue(ctx, cx, cy + R * 0.8, -Math.PI / 2, R * 1.65, R * 0.42, wave1 * R * 0.14, '#ffffff', pal.c1, pal.c3);
      drawRisingEmbers(ctx, cx, cy, R, t, 18, pal);
      break;
    }

    case 'fireSkull': {
      // جمجمة نارية — Ghost Inferno Skull with burning eyes & surging flame hair
      drawGlowBackdrop(ctx, cx, cy, R * 1.04, pal.c2, pal.c3, 0.5);
      // Wild surging flame hair crowning the skull
      for (let i = 0; i < 11; i++) {
        const frac = i / 10 - 0.5;
        const ang = -Math.PI / 2 + frac * 1.45;
        drawFlameTongue(
          ctx,
          cx + frac * R * 0.65,
          cy - R * 0.18,
          ang,
          R * (0.72 - Math.abs(frac) * 0.25 + 0.1 * Math.sin(t * TAU * 2 + i)),
          R * 0.22,
          Math.sin(t * TAU * 2 + i) * R * 0.06,
          pal.c1,
          pal.c2,
          pal.c3
        );
      }
      // Cranium & Jaw
      const sg = ctx.createRadialGradient(cx, cy - R * 0.06, R * 0.05, cx, cy, R * 0.56);
      sg.addColorStop(0, '#ffffff');
      sg.addColorStop(0.55, pal.c1);
      sg.addColorStop(1, pal.c3);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(cx, cy - R * 0.08, R * 0.42, Math.PI * 0.85, Math.PI * 0.15, false);
      ctx.lineTo(cx + R * 0.26, cy + R * 0.44);
      ctx.lineTo(cx - R * 0.26, cy + R * 0.44);
      ctx.closePath();
      ctx.fill();

      // Blazing dark-rimmed fiery eye sockets & teeth slits
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#1c0505';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(cx + s * R * 0.16, cy - R * 0.02, R * 0.11, R * 0.12, s * 0.2, 0, TAU);
        ctx.fill();
      }
      // Nose triangle
      ctx.beginPath();
      ctx.moveTo(cx, cy + R * 0.08);
      ctx.lineTo(cx + R * 0.06, cy + R * 0.2);
      ctx.lineTo(cx - R * 0.06, cy + R * 0.2);
      ctx.closePath();
      ctx.fill();
      // Teeth lines
      ctx.strokeStyle = '#1c0505';
      ctx.lineWidth = Math.max(1.8, R * 0.04);
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(cx + k * R * 0.08, cy + R * 0.28);
        ctx.lineTo(cx + k * R * 0.08, cy + R * 0.44);
        ctx.stroke();
      }
      ctx.restore();

      // Burning pupils inside sockets
      for (const s of [-1, 1]) {
        drawGlowBackdrop(ctx, cx + s * R * 0.16, cy - R * 0.02, R * (0.1 + 0.025 * wave2), '#ffffff', pal.c2, 0.95);
      }
      drawRisingEmbers(ctx, cx, cy, R, t, 14, pal);
      break;
    }

    case 'fireHeart': {
      // قلب ناري مشتعل — Pulsing Sculpted Heart wrapped in dancing flame tongues
      const pulse = 1 + wave1 * 0.08;
      drawGlowBackdrop(ctx, cx, cy, R * 1.05 * pulse, pal.c2, pal.c3, 0.52);
      // Flame crown rising from heart lobes
      for (let i = 0; i < 9; i++) {
        const frac = i / 8 - 0.5;
        drawFlameTongue(
          ctx,
          cx + frac * R * 0.92,
          cy - R * 0.18 + Math.abs(frac) * R * 0.2,
          -Math.PI / 2 + frac * 0.4,
          R * (0.68 - Math.abs(frac) * 0.35),
          R * 0.2,
          Math.sin(t * TAU * 2 + i) * R * 0.06,
          pal.c1,
          pal.c2,
          pal.c3
        );
      }
      ctx.save();
      ctx.translate(cx, cy + R * 0.08);
      ctx.scale(pulse, pulse);
      const hg = ctx.createRadialGradient(0, -R * 0.1, R * 0.05, 0, 0, R * 0.65);
      hg.addColorStop(0, '#ffffff');
      hg.addColorStop(0.45, pal.c1);
      hg.addColorStop(1, pal.c3);
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.moveTo(0, R * 0.52);
      ctx.bezierCurveTo(-R * 0.88, R * 0.04, -R * 0.72, -R * 0.64, 0, -R * 0.22);
      ctx.bezierCurveTo(R * 0.72, -R * 0.64, R * 0.88, R * 0.04, 0, R * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      drawRisingEmbers(ctx, cx, cy, R, t, 14, pal);
      break;
    }

    case 'fireShield': {
      // درع ناري VIP — Molten Heraldic Shield rimmed in roaring flames
      drawGlowBackdrop(ctx, cx, cy, R * 1.02, pal.c2, pal.c3, 0.48);
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * TAU;
        drawFlameTongue(
          ctx,
          cx + Math.cos(ang) * R * 0.42,
          cy + Math.sin(ang) * R * 0.48,
          ang,
          R * 0.44,
          R * 0.2,
          Math.sin(t * TAU * 2 + i) * R * 0.05,
          pal.c1,
          pal.c2,
          pal.c3
        );
      }
      const shg = ctx.createLinearGradient(cx - R * 0.5, cy - R * 0.5, cx + R * 0.5, cy + R * 0.6);
      shg.addColorStop(0, '#ffffff');
      shg.addColorStop(0.4, pal.c2);
      shg.addColorStop(1, pal.c3);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2.5, R * 0.065);
      ctx.fillStyle = shg;
      ctx.beginPath();
      ctx.moveTo(cx, cy - R * 0.64);
      ctx.lineTo(cx + R * 0.54, cy - R * 0.44);
      ctx.quadraticCurveTo(cx + R * 0.52, cy + R * 0.24, cx, cy + R * 0.68);
      ctx.quadraticCurveTo(cx - R * 0.52, cy + R * 0.24, cx - R * 0.54, cy - R * 0.44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner blazing emblem cross/V
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, R * 0.06);
      ctx.beginPath();
      ctx.moveTo(cx - R * 0.24, cy - R * 0.16);
      ctx.lineTo(cx, cy + R * 0.22);
      ctx.lineTo(cx + R * 0.24, cy - R * 0.16);
      ctx.stroke();
      drawRisingEmbers(ctx, cx, cy, R, t, 12, pal);
      break;
    }

    case 'fireMeteor': {
      // نيزك ناري — Blazing Comet Meteor streaking across with glowing magma core & tail
      const shift = wave1 * R * 0.12;
      const mx = cx - R * 0.32 + shift;
      const my = cy + R * 0.32 - shift;
      // Multi-layered fiery comet tail
      for (let k = -2; k <= 2; k++) {
        drawFlameTongue(
          ctx,
          mx,
          my,
          -Math.PI * 0.25 + k * 0.1,
          R * (1.35 - Math.abs(k) * 0.16),
          R * (0.32 - Math.abs(k) * 0.05),
          Math.sin(t * TAU * 2 + k) * R * 0.06,
          k === 0 ? '#ffffff' : pal.c1,
          pal.c2,
          pal.c3
        );
      }
      // Blazing magma meteor head
      drawGlowBackdrop(ctx, mx, my, R * 0.46, '#ffffff', pal.c2, 0.95);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(mx, my, R * 0.2, 0, TAU);
      ctx.fill();
      drawRisingEmbers(ctx, cx, cy, R, t, 18, pal);
      break;
    }

    case 'fireButterfly': {
      // فراشة نارية — Glowing Fiery Monarch Butterfly flapping smoothly
      const flapScale = 0.62 + 0.38 * Math.abs(Math.cos(t * TAU));
      drawGlowBackdrop(ctx, cx, cy, R * 0.95, pal.c2, pal.c3, 0.45);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(side * flapScale, 1);

        // Upper wing
        const ug = ctx.createRadialGradient(R * 0.38, -R * 0.25, R * 0.04, R * 0.42, -R * 0.2, R * 0.62);
        ug.addColorStop(0, '#ffffff');
        ug.addColorStop(0.45, pal.c1);
        ug.addColorStop(1, pal.c3);
        ctx.fillStyle = ug;
        ctx.beginPath();
        ctx.moveTo(0, -R * 0.05);
        ctx.bezierCurveTo(R * 0.45, -R * 0.88, R * 1.05, -R * 0.56, R * 0.78, R * 0.06);
        ctx.quadraticCurveTo(R * 0.36, R * 0.12, 0, R * 0.06);
        ctx.closePath();
        ctx.fill();

        // Lower wing
        ctx.beginPath();
        ctx.moveTo(0, R * 0.05);
        ctx.bezierCurveTo(R * 0.68, R * 0.08, R * 0.72, R * 0.72, R * 0.26, R * 0.64);
        ctx.quadraticCurveTo(R * 0.06, R * 0.44, 0, R * 0.14);
        ctx.closePath();
        ctx.fill();

        // Flame wisps off wing tips
        drawFlameTongue(ctx, R * 0.76, -R * 0.32, -0.4, R * 0.32, R * 0.12, wave2 * R * 0.04, pal.c1, pal.c2, pal.c3);
        ctx.restore();
      }
      // Body + Antennae
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx, cy + R * 0.04, R * 0.05, R * 0.28, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = pal.c1;
      ctx.lineWidth = 1.8;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy - R * 0.22);
        ctx.quadraticCurveTo(cx + s * R * 0.14, cy - R * 0.48, cx + s * R * 0.24, cy - R * 0.46);
        ctx.stroke();
      }
      drawRisingEmbers(ctx, cx, cy, R, t, 14, pal);
      break;
    }

    case 'thunderEagle': {
      // عقاب برقي ناري — Soaring Storm Eagle crackling with high-voltage lightning bolts
      drawGlowBackdrop(ctx, cx, cy, R * 1.05, pal.c2, pal.c3, 0.46);
      const flap = wave1 * 0.14;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(side, 1);
        ctx.rotate(flap);
        for (let f = 0; f < 5; f++) {
          const ang = -0.82 + f * 0.3;
          drawFlameTongue(ctx, R * 0.06, 0, ang, R * (0.94 - f * 0.1), R * 0.2, 0, pal.c1, pal.c2, pal.c3);
        }
        // Jagged electric lightning crackling across the wings
        drawJaggedBolt(ctx, R * 0.05, -R * 0.1, R * 0.92, -R * 0.56, R * 0.22, pal.seed + Math.floor(t * 10) * 19 + side * 7, '#ffffff', pal.c2);
        drawJaggedBolt(ctx, R * 0.12, R * 0.04, R * 0.82, R * 0.18, R * 0.18, pal.seed + Math.floor(t * 10) * 31 + side * 13, '#ffffff', pal.c1);
        ctx.restore();
      }
      // Central Storm Eagle Crest
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx, cy - R * 0.44);
      ctx.lineTo(cx + R * 0.16, cy - R * 0.12);
      ctx.lineTo(cx, cy + R * 0.42);
      ctx.lineTo(cx - R * 0.16, cy - R * 0.12);
      ctx.closePath();
      ctx.fill();
      drawRisingEmbers(ctx, cx, cy, R, t, 12, pal);
      break;
    }

    case 'fireTrident': {
      // رمح برق ناري — Imperial 3-Pronged Blazing Storm Trident
      drawGlowBackdrop(ctx, cx, cy, R * 0.96, pal.c2, pal.c3, 0.48);
      const pulse = wave1 * R * 0.05;
      // Central Shaft + 3 Sharp Prongs
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2.5, R * 0.065);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy + R * 0.86);
      ctx.lineTo(cx, cy - R * 0.78 + pulse);
      ctx.stroke();

      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + R * 0.08 + pulse);
        ctx.quadraticCurveTo(cx + s * R * 0.44, cy + R * 0.04 + pulse, cx + s * R * 0.38, cy - R * 0.62 + pulse);
        ctx.stroke();
        // Lightning arcing between prongs
        drawJaggedBolt(
          ctx,
          cx,
          cy - R * 0.54 + pulse,
          cx + s * R * 0.38,
          cy - R * 0.56 + pulse,
          R * 0.16,
          pal.seed + Math.floor(t * 10) * 23 + s * 5,
          '#ffffff',
          pal.c2
        );
      }
      // Flames blazing at all 3 tips
      drawFlameTongue(ctx, cx, cy - R * 0.68 + pulse, -Math.PI / 2, R * 0.45, R * 0.18, wave2 * R * 0.05, '#ffffff', pal.c1, pal.c3);
      for (const s of [-1, 1]) {
        drawFlameTongue(ctx, cx + s * R * 0.38, cy - R * 0.55 + pulse, -Math.PI / 2 + s * 0.16, R * 0.36, R * 0.14, -wave2 * R * 0.04, pal.c1, pal.c2, pal.c3);
      }
      drawRisingEmbers(ctx, cx, cy, R, t, 14, pal);
      break;
    }

    case 'fireStallion': {
      // حصان ناري — Noble Rearing Fire Stallion Head with Blazing Flowing Mane
      drawGlowBackdrop(ctx, cx, cy, R * 1.02, pal.c2, pal.c3, 0.48);
      // 10 sweeping blazing mane locks streaming back
      for (let i = 0; i < 10; i++) {
        const f = i / 9;
        drawFlameTongue(
          ctx,
          cx - R * 0.04 - f * R * 0.18,
          cy - R * 0.48 + f * R * 0.92,
          Math.PI - 0.15 + f * 0.35,
          R * (0.72 + 0.12 * Math.sin(t * TAU * 2 + i)),
          R * 0.18,
          Math.sin(t * TAU * 2 + i) * R * 0.06,
          pal.c1,
          pal.c2,
          pal.c3
        );
      }
      // Sculpted Stallion Head & Arched Neck
      const sg = ctx.createLinearGradient(cx - R * 0.4, cy + R * 0.4, cx + R * 0.5, cy - R * 0.5);
      sg.addColorStop(0, pal.c3);
      sg.addColorStop(0.55, pal.c1);
      sg.addColorStop(1, '#ffffff');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(cx - R * 0.32, cy + R * 0.54);
      ctx.quadraticCurveTo(cx - R * 0.24, cy - R * 0.28, cx + R * 0.02, cy - R * 0.52);
      ctx.lineTo(cx + R * 0.06, cy - R * 0.72); // ear
      ctx.lineTo(cx + R * 0.18, cy - R * 0.46); // forehead
      ctx.lineTo(cx + R * 0.54, cy - R * 0.04 + wave1 * R * 0.03); // nose
      ctx.lineTo(cx + R * 0.44, cy + R * 0.12); // muzzle
      ctx.lineTo(cx + R * 0.16, cy + R * 0.02); // jaw
      ctx.quadraticCurveTo(cx + R * 0.08, cy + R * 0.28, cx + R * 0.22, cy + R * 0.54);
      ctx.closePath();
      ctx.fill();
      // Glowing stallion eye
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + R * 0.2, cy - R * 0.28, R * 0.045, 0, TAU);
      ctx.fill();
      drawRisingEmbers(ctx, cx, cy, R, t, 14, pal);
      break;
    }

    case 'fireDiamond': {
      // ماسة نارية متوهجة — Faceted Royal Diamond wrapped in orbiting flame arcs
      drawGlowBackdrop(ctx, cx, cy, R * 1.0, pal.c2, pal.c3, 0.5);
      // Orbiting flame ribbons around the diamond
      for (let k = 0; k < 2; k++) {
        const ang = t * TAU + k * Math.PI;
        drawFlameTongue(
          ctx,
          cx + Math.cos(ang) * R * 0.52,
          cy + Math.sin(ang) * R * 0.52,
          ang + Math.PI * 0.5,
          R * 0.65,
          R * 0.18,
          wave2 * R * 0.05,
          pal.c1,
          pal.c2,
          pal.c3
        );
      }
      // Faceted Diamond Crown & Pavilion
      const dg = ctx.createLinearGradient(cx - R * 0.5, cy - R * 0.5, cx + R * 0.5, cy + R * 0.6);
      dg.addColorStop(0, '#ffffff');
      dg.addColorStop(0.4, pal.c1);
      dg.addColorStop(1, pal.c3);
      ctx.fillStyle = dg;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.8, R * 0.045);
      ctx.beginPath();
      ctx.moveTo(cx - R * 0.34, cy - R * 0.44);
      ctx.lineTo(cx + R * 0.34, cy - R * 0.44);
      ctx.lineTo(cx + R * 0.58, cy - R * 0.12);
      ctx.lineTo(cx, cy + R * 0.62);
      ctx.lineTo(cx - R * 0.58, cy - R * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner facet lines
      ctx.beginPath();
      ctx.moveTo(cx - R * 0.58, cy - R * 0.12);
      ctx.lineTo(cx + R * 0.58, cy - R * 0.12);
      ctx.moveTo(cx - R * 0.22, cy - R * 0.12);
      ctx.lineTo(cx, cy + R * 0.62);
      ctx.lineTo(cx + R * 0.22, cy - R * 0.12);
      ctx.stroke();
      drawRisingEmbers(ctx, cx, cy, R, t, 14, pal);
      break;
    }

    case 'fireClawSlash': {
      // مخالب نارية — 3 Ferocious Diagonal Blazing Beast Claw Slashes
      const slashProg = Math.sin(t * Math.PI); // 0 -> 1 -> 0 seamlessly!
      drawGlowBackdrop(ctx, cx, cy, R * (0.7 + 0.35 * slashProg), pal.c2, pal.c3, 0.45 * slashProg + 0.15);
      for (let i = -1; i <= 1; i++) {
        const off = i * R * 0.3;
        const len = R * (0.85 - Math.abs(i) * 0.12) * (0.65 + 0.35 * slashProg);
        ctx.save();
        ctx.translate(cx + off * 0.7, cy + off * 0.7);
        ctx.rotate(-Math.PI * 0.25);

        const cg = ctx.createLinearGradient(-len, 0, len, 0);
        cg.addColorStop(0, 'rgba(0,0,0,0)');
        cg.addColorStop(0.25, pal.c3);
        cg.addColorStop(0.5, '#ffffff');
        cg.addColorStop(0.75, pal.c2);
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.quadraticCurveTo(0, -R * (0.14 + 0.05 * cos1), len, 0);
        ctx.quadraticCurveTo(0, R * (0.14 + 0.05 * cos1), -len, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      drawRisingEmbers(ctx, cx, cy, R, t, 18, pal);
      break;
    }
  }

  ctx.restore();
}
