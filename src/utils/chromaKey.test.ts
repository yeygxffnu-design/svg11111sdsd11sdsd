import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_CHROMA_KEY,
  ChromaKeyConfig,
  parseHexColor,
  rgbToHex,
  autoDetectChromaKeyColor,
  applyChromaKeyToRgbaBuffer,
} from './chromaKey';

describe('Chroma Key (Universal Multi-Color Studio) Removal Engine', () => {
  it('parses and formats hex colors accurately', () => {
    assert.deepEqual(parseHexColor('#00ff00'), { r: 0, g: 255, b: 0 });
    assert.deepEqual(parseHexColor('#0f0'), { r: 0, g: 255, b: 0 });
    assert.equal(rgbToHex(0, 255, 0), '#00ff00');
    assert.equal(rgbToHex(0, 177, 64), '#00b140');
  });

  it('removes pure green, studio green, and shaded green while preserving gold, white, and purple gift pixels', () => {
    const rgba = new Uint8ClampedArray([
      0, 255, 0, 255,      // 0: Pure Green
      0, 177, 64, 255,     // 1: Studio Green
      12, 122, 30, 255,    // 2: Shaded Dark Green
      251, 191, 36, 255,   // 3: Royal Gold
      234, 179, 8, 255,    // 4: Bright Yellow-Gold
      124, 58, 237, 255,   // 5: Royal Purple
    ]);

    const cfg: ChromaKeyConfig = {
      ...INITIAL_CHROMA_KEY,
      enabled: true,
      keyColor: '#00ff00',
      similarity: 44,
      smoothness: 14,
      spillSuppression: 65,
      edgeChoke: 1,
    };

    const modified = applyChromaKeyToRgbaBuffer(rgba, 6, 1, cfg);
    assert.ok(modified >= 3);

    assert.equal(rgba[3], 0, 'Pure green alpha should be 0');
    assert.equal(rgba[7], 0, 'Studio green alpha should be 0');
    assert.equal(rgba[11], 0, 'Shaded green alpha should be 0');

    assert.equal(rgba[15], 255, 'Royal gold alpha must remain 255');
    assert.equal(rgba[12], 251, 'Royal gold R must remain intact');
    assert.equal(rgba[13], 191, 'Royal gold G must remain intact');
    assert.equal(rgba[19], 255, 'Bright yellow-gold alpha must remain 255');
    assert.equal(rgba[23], 255, 'Royal purple alpha must remain 255');
  });

  it('removes ANY arbitrary chroma color (Red, Cyan, Blue, Magenta, Black, White) cleanly without harming contrasting artwork', () => {
    // Red chroma key
    const redBuf = new Uint8ClampedArray([
      255, 0, 0, 255,      // Pure red -> removed
      150, 12, 12, 255,    // Dark red shadow -> removed
      56, 189, 248, 255,   // Cyan firework -> preserved
      255, 255, 255, 255,  // White gem -> preserved
    ]);
    applyChromaKeyToRgbaBuffer(redBuf, 4, 1, {
      ...INITIAL_CHROMA_KEY,
      enabled: true,
      keyColor: '#ff0000',
      similarity: 42,
      smoothness: 12,
    });
    assert.equal(redBuf[3], 0, 'Red screen should be removed');
    assert.equal(redBuf[7], 0, 'Dark red shadow should be removed');
    assert.equal(redBuf[11], 255, 'Cyan foreground must remain opaque');
    assert.equal(redBuf[15], 255, 'White gem must remain opaque');

    // Cyan chroma key
    const cyanBuf = new Uint8ClampedArray([
      0, 255, 255, 255,    // Cyan -> removed
      15, 165, 175, 255,   // Shaded cyan -> removed
      251, 191, 36, 255,   // Gold -> preserved
    ]);
    applyChromaKeyToRgbaBuffer(cyanBuf, 3, 1, {
      ...INITIAL_CHROMA_KEY,
      enabled: true,
      keyColor: '#00ffff',
      similarity: 42,
      smoothness: 12,
    });
    assert.equal(cyanBuf[3], 0, 'Cyan screen should be removed');
    assert.equal(cyanBuf[7], 0, 'Shaded cyan should be removed');
    assert.equal(cyanBuf[11], 255, 'Gold must remain opaque on cyan key');

    // Magenta chroma key
    const magBuf = new Uint8ClampedArray([
      255, 0, 255, 255,    // Magenta -> removed
      140, 10, 140, 255,   // Shaded magenta -> removed
      34, 197, 94, 255,    // Emerald -> preserved
    ]);
    applyChromaKeyToRgbaBuffer(magBuf, 3, 1, {
      ...INITIAL_CHROMA_KEY,
      enabled: true,
      keyColor: '#ff00ff',
      similarity: 42,
      smoothness: 12,
    });
    assert.equal(magBuf[3], 0, 'Magenta screen should be removed');
    assert.equal(magBuf[7], 0, 'Shaded magenta should be removed');
    assert.equal(magBuf[11], 255, 'Emerald must remain opaque on magenta key');

    // Black chroma key
    const blackBuf = new Uint8ClampedArray([
      0, 0, 0, 255,        // Pure black -> removed
      14, 14, 16, 255,     // Near black -> removed
      251, 191, 36, 255,   // Bright gold -> preserved
    ]);
    applyChromaKeyToRgbaBuffer(blackBuf, 3, 1, {
      ...INITIAL_CHROMA_KEY,
      enabled: true,
      keyColor: '#000000',
      similarity: 35,
      smoothness: 14,
    });
    assert.equal(blackBuf[3], 0, 'Pure black should be removed');
    assert.equal(blackBuf[7], 0, 'Near black should be removed');
    assert.equal(blackBuf[11], 255, 'Bright gold must remain opaque on black key');
  });

  it('suppresses green AND non-green (magenta/blue) spill on semi-transparent edge pixels', () => {
    // Green spill
    const rgba = new Uint8ClampedArray([150, 210, 150, 255]);
    applyChromaKeyToRgbaBuffer(rgba, 1, 1, {
      ...INITIAL_CHROMA_KEY,
      enabled: true,
      keyColor: '#00ff00',
      similarity: 28,
      smoothness: 25,
      spillSuppression: 85,
      edgeChoke: 0,
    });
    assert.ok(rgba[1] < 175, `Expected suppressed G < 175, got ${rgba[1]}`);

    // Magenta spill on neutral edge pixel (R=205, G=140, B=205)
    const magSpill = new Uint8ClampedArray([205, 140, 205, 255]);
    applyChromaKeyToRgbaBuffer(magSpill, 1, 1, {
      ...INITIAL_CHROMA_KEY,
      enabled: true,
      keyColor: '#ff00ff',
      similarity: 25,
      smoothness: 25,
      spillSuppression: 90,
      edgeChoke: 0,
    });
    assert.ok(magSpill[0] < 180 && magSpill[2] < 180, `Expected magenta spill suppression, got ${Array.from(magSpill)}`);
  });

  it('decontaminates semi-transparent halo pixels blended against green screen', () => {
    // Blue firework edge blended 45% over green screen (#00ff00):
    // 0.45 * (60, 170, 255) + 0.55 * (0, 255, 0) = (27, 217, 115)
    const edgePx = new Uint8ClampedArray([27, 217, 115, 255]);
    applyChromaKeyToRgbaBuffer(edgePx, 1, 1, {
      ...INITIAL_CHROMA_KEY,
      enabled: true,
      keyColor: '#00ff00',
      similarity: 26,
      smoothness: 38,
      spillSuppression: 85,
      edgeChoke: 0,
      decontaminate: 95,
    });
    // Should survive with partial alpha and recover blue > green instead of green halo
    assert.ok(edgePx[3] > 0 && edgePx[3] < 255, `Expected semi-transparent edge alpha, got ${edgePx[3]}`);
    assert.ok(edgePx[2] > edgePx[1], `Expected recovered blue (${edgePx[2]}) > green (${edgePx[1]})`);
  });

  it('auto-detects green, blue, red, or any dominant border backdrop color', () => {
    const w = 4;
    const h = 4;
    const green = new Uint8ClampedArray(w * h * 4);
    const blue = new Uint8ClampedArray(w * h * 4);
    const magenta = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      green[i * 4] = 10; green[i * 4 + 1] = 215; green[i * 4 + 2] = 35; green[i * 4 + 3] = 255;
      blue[i * 4] = 0; blue[i * 4 + 1] = 71; blue[i * 4 + 2] = 187; blue[i * 4 + 3] = 255;
      magenta[i * 4] = 240; magenta[i * 4 + 1] = 20; magenta[i * 4 + 2] = 240; magenta[i * 4 + 3] = 255;
    }
    assert.equal(autoDetectChromaKeyColor(green, w, h), '#0ad723');
    assert.equal(autoDetectChromaKeyColor(blue, w, h), '#0047bb');
    assert.equal(autoDetectChromaKeyColor(magenta, w, h), '#f014f0');
  });

  it('is a no-op when enabled is false', () => {
    const rgba = new Uint8ClampedArray([0, 255, 0, 255]);
    const count = applyChromaKeyToRgbaBuffer(rgba, 1, 1, {
      ...INITIAL_CHROMA_KEY,
      enabled: false,
    });
    assert.equal(count, 0);
    assert.equal(rgba[3], 255);
  });
});
