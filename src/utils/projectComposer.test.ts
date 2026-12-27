import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ProjectComposerState,
  DEFAULT_LAYER_TRANSFORM,
  moveOverlayLayerUp,
  moveOverlayLayerDown,
  moveOverlayLayerToTop,
  moveOverlayLayerToBottom,
  getUnifiedVisualLayerStack,
  composeDecomposedSvgaMovie,
  hasAnimatedMotion,
  isDefaultLayerTransform,
  clampTransformValues,
  interpolateTransformAtFrame,
  computePrimaryStagePreviewLayout,
  buildPrimaryProjectAffineMatrix,
  AnimationPreset,
  DEFAULT_LAYER_SHINE_CONFIG,
  clampShineConfig,
  computeShineSweepProgress,
  computeUnifiedShineBeamDimensions,
  computeUnifiedShineBeamFrameTransform,
  convertPngBytesToLightweightWhiteAlphaMatte,
  extractStandaloneShineOnlySvgaMovie,
  computeComposedMovieTotalFrames,
  computeTrimmedFeatheredMaskRgba,
  buildAutoProShineConfig,
} from './projectComposer.ts';
import { UPNG } from './codecs.ts';

test('moveOverlayLayerUp promotes top below layer to above main project', () => {
  const state: ProjectComposerState = {
    primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
    activeTargetId: 'layer1',
    directDragEnabled: true,
    overlays: [
      {
        id: 'layer1',
        name: 'Layer 1',
        format: 'PNG',
        width: 100,
        height: 100,
        fps: 30,
        frames: 1,
        duration: 1,
        zOrder: 'below',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: { ...DEFAULT_LAYER_TRANSFORM },
      },
    ],
  };

  const next = moveOverlayLayerUp(state, 'layer1');
  assert.equal(next.overlays[0].zOrder, 'above');
});

test('moveOverlayLayerDown demotes lowest above layer to below main project', () => {
  const state: ProjectComposerState = {
    primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
    activeTargetId: 'layer1',
    directDragEnabled: true,
    overlays: [
      {
        id: 'layer1',
        name: 'Layer 1',
        format: 'PNG',
        width: 100,
        height: 100,
        fps: 30,
        frames: 1,
        duration: 1,
        zOrder: 'above',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: { ...DEFAULT_LAYER_TRANSFORM },
      },
    ],
  };

  const next = moveOverlayLayerDown(state, 'layer1');
  assert.equal(next.overlays[0].zOrder, 'below');
});

test('moveOverlayLayerToTop & moveOverlayLayerToBottom reorders stack correctly', () => {
  const state: ProjectComposerState = {
    primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
    activeTargetId: 'layer1',
    directDragEnabled: true,
    overlays: [
      {
        id: 'l1',
        name: 'L1',
        format: 'PNG',
        width: 100,
        height: 100,
        fps: 30,
        frames: 1,
        duration: 1,
        zOrder: 'below',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: { ...DEFAULT_LAYER_TRANSFORM },
      },
      {
        id: 'l2',
        name: 'L2',
        format: 'PNG',
        width: 100,
        height: 100,
        fps: 30,
        frames: 1,
        duration: 1,
        zOrder: 'above',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: { ...DEFAULT_LAYER_TRANSFORM },
      },
    ],
  };

  const topState = moveOverlayLayerToTop(state, 'l1');
  assert.equal(topState.overlays[1].id, 'l1');
  assert.equal(topState.overlays[1].zOrder, 'above');

  const bottomState = moveOverlayLayerToBottom(state, 'l2');
  assert.equal(bottomState.overlays[0].id, 'l2');
  assert.equal(bottomState.overlays[0].zOrder, 'below');
});

test('getUnifiedVisualLayerStack lists items in visual rendering sequence from top to bottom', () => {
  const state: ProjectComposerState = {
    primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
    activeTargetId: 'primary',
    directDragEnabled: true,
    overlays: [
      {
        id: 'under',
        name: 'Underlay Layer',
        format: 'PNG',
        width: 100,
        height: 100,
        fps: 30,
        frames: 1,
        duration: 1,
        zOrder: 'below',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: { ...DEFAULT_LAYER_TRANSFORM },
      },
      {
        id: 'over',
        name: 'Overlay Layer',
        format: 'PNG',
        width: 100,
        height: 100,
        fps: 30,
        frames: 1,
        duration: 1,
        zOrder: 'above',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: { ...DEFAULT_LAYER_TRANSFORM },
      },
    ],
  };

  const stack = getUnifiedVisualLayerStack(state, 'Primary Movie');
  assert.equal(stack.length, 3);
  assert.equal(stack[0].id, 'over'); // Topmost layer
  assert.equal(stack[1].id, 'primary'); // Middle primary project
  assert.equal(stack[2].id, 'under'); // Bottommost layer
});

test('composeDecomposedSvgaMovie orders 4-tier maskSprites cleanly around underlay, primary gift, and added above frame overlays', () => {
  const primaryMovie = {
    w: 400,
    h: 400,
    fps: 24,
    n: 2,
    im: { main_gift: new Uint8Array([1, 2, 3]) },
    sp: [
      {
        key: 'main_gift',
        fr: [
          { a: 1, x: 0, y: 0, w: 400, h: 400, t: [1, 0, 0, 1, 0, 0] },
          { a: 1, x: 0, y: 0, w: 400, h: 400, t: [1, 0, 0, 1, 0, 0] },
        ],
      },
    ],
  };

  const state: ProjectComposerState = {
    primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
    activeTargetId: 'frame_top',
    directDragEnabled: true,
    overlays: [
      {
        id: 'under_bg',
        name: 'Underlay Frame',
        format: 'PNG',
        width: 400,
        height: 400,
        fps: 24,
        frames: 1,
        duration: 1,
        zOrder: 'below',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: { ...DEFAULT_LAYER_TRANSFORM },
      },
      {
        id: 'frame_top',
        name: 'Top Added Frame',
        format: 'PNG',
        width: 400,
        height: 400,
        fps: 24,
        frames: 1,
        duration: 1,
        zOrder: 'above',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: { ...DEFAULT_LAYER_TRANSFORM },
      },
    ],
  };

  const overlayRenderedFrames = new Map<string, { width: number; height: number; frames: Uint8Array[] }>([
    ['under_bg', { width: 400, height: 400, frames: [new Uint8Array([10])] }],
    ['frame_top', { width: 400, height: 400, frames: [new Uint8Array([11])] }],
  ]);

  const out = composeDecomposedSvgaMovie(primaryMovie, state, {
    targetW: 400,
    targetH: 400,
    targetFps: 24,
    globalScalePercent: 100,
    globalMirror: 'none',
    overlayRenderedFrames,
    maskSprites: [
      { id: 'all_back', x: 10, y: 10, w: 50, h: 50, z: -2, zLayer: 'belowOverlays', pngBytes: new Uint8Array([20]) },
      { id: 'behind_gift', x: 10, y: 10, w: 50, h: 50, z: -1, zLayer: 'behindPrimary', pngBytes: new Uint8Array([21]) },
      { id: 'behind_frame', x: 10, y: 10, w: 50, h: 50, z: 0, zLayer: 'abovePrimary', pngBytes: new Uint8Array([22]) },
      { id: 'all_front', x: 10, y: 10, w: 50, h: 50, z: 1, zLayer: 'aboveOverlays', pngBytes: new Uint8Array([23]) },
    ],
  });

  const keys = out.sp.map((s: any) => s.key);
  assert.deepEqual(keys, [
    'vapmask_all_back',
    'ov_under_bg_f0',
    'vapmask_behind_gift',
    'main_gift',
    'vapmask_behind_frame',
    'ov_frame_top_f0',
    'vapmask_all_front',
  ]);
});

test('composeDecomposedSvgaMovie preserves clipPath on maskSprites and expands static primary to match animated SVGA overlay length', () => {
  const staticPrimaryMovie = {
    w: 400,
    h: 400,
    fps: 24,
    n: 1,
    im: { bg_img: new Uint8Array([1, 2, 3]) },
    sp: [
      {
        key: 'bg_img',
        fr: [{ a: 1, x: 0, y: 0, w: 400, h: 400, t: [1, 0, 0, 1, 0, 0] }],
      },
    ],
  };

  const animOverlayMovie = {
    w: 400,
    h: 400,
    fps: 24,
    n: 5,
    im: { rose_frame: new Uint8Array([9, 9, 9]) },
    sp: [
      {
        key: 'rose_frame',
        fr: Array.from({ length: 5 }, (_, idx) => ({
          a: 1,
          x: idx,
          y: 0,
          w: 400,
          h: 400,
          t: [1, 0, 0, 1, 0, 0],
        })),
      },
    ],
  };

  const state: ProjectComposerState = {
    primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
    activeTargetId: 'svga_frame',
    directDragEnabled: true,
    overlays: [
      {
        id: 'svga_frame',
        name: 'Rose Frame SVGA',
        format: 'SVGA',
        width: 400,
        height: 400,
        fps: 24,
        frames: 5,
        duration: 5 / 24,
        zOrder: 'above',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: { ...DEFAULT_LAYER_TRANSFORM },
      },
    ],
  };

  const clipPath = 'M 50 0 C 77.61 0 100 22.39 100 50 Z';
  const out = composeDecomposedSvgaMovie(staticPrimaryMovie, state, {
    targetW: 400,
    targetH: 400,
    targetFps: 24,
    globalScalePercent: 100,
    globalMirror: 'none',
    overlayMovies: new Map([['svga_frame', animOverlayMovie]]),
    maskSprites: [
      {
        id: '0_avatar1',
        x: 150,
        y: 150,
        w: 100,
        h: 100,
        z: -1,
        zLayer: 'behindPrimary',
        clipPath,
        pngBytes: new Uint8Array([7]),
      },
    ],
  });

  assert.equal(out.n, 5, 'Static primary should expand to animated overlay frame count (5)');
  const maskIdx = out.sp.findIndex((s: any) => s.key === 'vapmask_0_avatar1');
  const frameIdx = out.sp.findIndex((s: any) => String(s.key).includes('rose_frame'));
  assert.ok(maskIdx >= 0 && frameIdx > maskIdx, 'Mask sprite must stay strictly behind added SVGA frame');
  assert.equal(out.sp[maskIdx].fr.length, 5);
  assert.equal(out.sp[maskIdx].fr[0].clipPath, clipPath, 'clipPath must persist on mask frames for SVGA replacement');
});

test('hasAnimatedMotion, isDefaultLayerTransform, and clampTransformValues preserve presets and waypoints', () => {
  const withPreset = clampTransformValues(
    {
      ...DEFAULT_LAYER_TRANSFORM,
      animationPreset: 'flyInLeft',
      startFrame: 2,
      endFrame: 20,
      linkFrameAndLayer: true,
    },
    420,
    420
  );
  assert.equal(hasAnimatedMotion(withPreset), true);
  assert.equal(isDefaultLayerTransform(withPreset), false);
  assert.equal(withPreset.animationPreset, 'flyInLeft');
  assert.equal(withPreset.startFrame, 2);
  assert.equal(withPreset.endFrame, 20);
  assert.equal(withPreset.linkFrameAndLayer, true);

  const withWaypoints = clampTransformValues(
    {
      ...DEFAULT_LAYER_TRANSFORM,
      motionWaypoints: [
        { frame: 0, offsetX: -100, offsetY: 0, scale: 50, rotation: -30, opacity: 20 },
        { frame: 10, offsetX: 80, offsetY: -40, scale: 120, rotation: 360, opacity: 100 },
      ],
    },
    420,
    420
  );
  assert.equal(hasAnimatedMotion(withWaypoints), true);
  assert.equal(isDefaultLayerTransform(withWaypoints), false);
  assert.equal(withWaypoints.motionWaypoints?.length, 2);
  assert.equal(withWaypoints.motionWaypoints?.[1].rotation, 360);

  const mid = interpolateTransformAtFrame(withWaypoints, 5, 15, 420, 420);
  assert.equal(Math.round(mid.offsetX), -10);
  assert.equal(Math.round(mid.offsetY), -20);
  assert.equal(Math.round(mid.opacity), 60);
});

test('composeDecomposedSvgaMovie animates primary and linked overlay per frame when preset or waypoints are set', () => {
  const primaryMovie = {
    w: 400,
    h: 400,
    fps: 15,
    n: 11,
    im: { main_gift: new Uint8Array([1, 2, 3]) },
    sp: [
      {
        key: 'main_gift',
        fr: Array.from({ length: 11 }, () => ({
          a: 1,
          x: 0,
          y: 0,
          w: 400,
          h: 400,
          t: [1, 0, 0, 1, 0, 0],
        })),
      },
    ],
  };

  const state: ProjectComposerState = {
    primaryTransform: {
      ...DEFAULT_LAYER_TRANSFORM,
      animationPreset: 'zoomIn',
      startFrame: 0,
      endFrame: 10,
      linkFrameAndLayer: true,
    },
    activeTargetId: 'primary',
    directDragEnabled: true,
    overlays: [
      {
        id: 'badge',
        name: 'Badge',
        format: 'PNG',
        width: 100,
        height: 100,
        fps: 15,
        frames: 1,
        duration: 1,
        zOrder: 'above',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: { ...DEFAULT_LAYER_TRANSFORM },
      },
    ],
  };

  const out = composeDecomposedSvgaMovie(primaryMovie, state, {
    targetW: 400,
    targetH: 400,
    targetFps: 15,
    overlayRenderedFrames: new Map([['badge', { width: 100, height: 100, frames: [new Uint8Array([8])] }]]),
  });

  const mainSp = out.sp.find((s: any) => s.key === 'main_gift');
  const badgeSp = out.sp.find((s: any) => s.key === 'ov_badge_f0');
  assert.ok(mainSp && badgeSp);
  assert.equal(mainSp.fr[0].a, 0, 'At frame 0 zoomIn starts at opacity 0');
  assert.ok(mainSp.fr[5].a > 0.3 && mainSp.fr[5].a < 0.7, 'At midpoint frame 5 opacity interpolates smoothly');
  assert.equal(mainSp.fr[10].a, 1, 'At endFrame 10 opacity reaches 1');
  assert.ok(mainSp.fr[5].t[0] < mainSp.fr[10].t[0], 'Scale increases over frames');
  assert.equal(badgeSp.fr[0].a, 0, 'Linked overlay follows primary animation opacity at frame 0');
  assert.equal(badgeSp.fr[10].a, 1, 'Linked overlay reaches full opacity at frame 10');
});

test('visibilityEnabled hides layers outside [visibilityStartFrame, visibilityEndFrame] and aligns entrance timing', () => {
  const winTransform = clampTransformValues(
    {
      ...DEFAULT_LAYER_TRANSFORM,
      animationPreset: 'flyInRight',
      startFrame: 0,
      endFrame: 10,
      visibilityEnabled: true,
      visibilityStartFrame: 5,
      visibilityEndFrame: 20,
    },
    400,
    400
  );
  assert.equal(hasAnimatedMotion(winTransform), true);

  const f2 = interpolateTransformAtFrame(winTransform, 2, 30, 400, 400);
  assert.equal(f2.visible, false, 'Must be hidden before visibilityStartFrame');
  assert.equal(f2.opacity, 0);

  const f5 = interpolateTransformAtFrame(winTransform, 5, 30, 400, 400);
  assert.equal(f5.visible, true, 'Appears at visibilityStartFrame');
  assert.equal(f5.opacity, 0, 'flyInRight begins at frame 5 (effStartF = 5) with opacity 0');
  assert.ok(f5.offsetX > 300, 'flyInRight starts off-screen right');

  const f15 = interpolateTransformAtFrame(winTransform, 15, 30, 400, 400);
  assert.equal(f15.visible, true);
  assert.equal(f15.opacity, 100);
  assert.equal(Math.round(f15.offsetX), 0);

  const f22 = interpolateTransformAtFrame(winTransform, 22, 30, 400, 400);
  assert.equal(f22.visible, false, 'Hidden after visibilityEndFrame');
  assert.equal(f22.opacity, 0);
});

test('new professional animation presets produce expected spatial/scale/rotation motion curves', () => {
  const bounce = { ...DEFAULT_LAYER_TRANSFORM, animationPreset: 'elasticBounce' as const, startFrame: 0, endFrame: 20 };
  assert.equal(interpolateTransformAtFrame(bounce, 0, 30, 400, 400).opacity, 0);
  assert.ok(interpolateTransformAtFrame(bounce, 20, 30, 400, 400).scale >= 99);

  const drop = { ...DEFAULT_LAYER_TRANSFORM, animationPreset: 'dropFromTop' as const, startFrame: 0, endFrame: 15 };
  assert.ok(interpolateTransformAtFrame(drop, 0, 30, 400, 400).offsetY < -200);
  assert.equal(Math.round(interpolateTransformAtFrame(drop, 15, 30, 400, 400).offsetY), 0);

  const hb = { ...DEFAULT_LAYER_TRANSFORM, animationPreset: 'heartbeatPulse' as const, startFrame: 0, endFrame: 20 };
  assert.ok(interpolateTransformAtFrame(hb, 5, 30, 400, 400).scale > 100);

  const hover = { ...DEFAULT_LAYER_TRANSFORM, animationPreset: 'floatingHover' as const, startFrame: 0, endFrame: 20 };
  const h1 = interpolateTransformAtFrame(hover, 6, 30, 400, 400).offsetY;
  const h2 = interpolateTransformAtFrame(hover, 18, 30, 400, 400).offsetY;
  assert.notEqual(Math.round(h1 * 10), Math.round(h2 * 10));

  for (const preset of ['spiralZoom', 'flip3DReveal', 'swingPendulum', 'shakeImpact', 'glowFlashReveal'] as const) {
    const tr = { ...DEFAULT_LAYER_TRANSFORM, animationPreset: preset, startFrame: 0, endFrame: 20 };
    const endRes = interpolateTransformAtFrame(tr, 20, 30, 400, 400);
    assert.equal(endRes.opacity, 100, `${preset} settles to opacity 100 at endFrame`);
    assert.equal(Math.round(endRes.scale), 100, `${preset} settles to scale 100 at endFrame`);
  }
});

test('composeDecomposedSvgaMovie animates maskSprites with motionTransform and visibilityEnabled window', () => {
  const primaryMovie = {
    w: 400,
    h: 400,
    fps: 15,
    n: 12,
    im: { bg: new Uint8Array([1, 2]) },
    sp: [
      {
        key: 'bg',
        fr: Array.from({ length: 12 }, () => ({ a: 1, x: 0, y: 0, w: 400, h: 400, t: [1, 0, 0, 1, 0, 0] })),
      },
    ],
  };

  const state: ProjectComposerState = {
    primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
    activeTargetId: 'primary',
    directDragEnabled: true,
    overlays: [],
  };

  const out = composeDecomposedSvgaMovie(primaryMovie, state, {
    targetW: 400,
    targetH: 400,
    targetFps: 15,
    maskSprites: [
      {
        id: '0_avatar1',
        x: 150,
        y: 150,
        w: 100,
        h: 100,
        z: 1,
        zLayer: 'abovePrimary',
        pngBytes: new Uint8Array([7]),
        motionTransform: {
          ...DEFAULT_LAYER_TRANSFORM,
          animationPreset: 'zoomIn',
          startFrame: 0,
          endFrame: 8,
          visibilityEnabled: true,
          visibilityStartFrame: 3,
          visibilityEndFrame: 9,
        },
      },
    ],
  });

  const maskSp = out.sp.find((s: any) => s.key === 'vapmask_0_avatar1');
  assert.ok(maskSp);
  assert.equal(maskSp.fr.length, 12);
  assert.equal(maskSp.fr[1].a, 0, 'Mask hidden before visibilityStartFrame');
  assert.ok(maskSp.fr[6].a > 0.2, 'Mask visible and animating mid-window');
  assert.equal(maskSp.fr[11].a, 0, 'Mask hidden after visibilityEndFrame');
});

test('directional left/right sway, wind breeze, glide passes, and new professional presets animate smoothly', () => {
  const flyL = { ...DEFAULT_LAYER_TRANSFORM, animationPreset: 'flyInLeft' as const, startFrame: 0, endFrame: 20 };
  const flyR = { ...DEFAULT_LAYER_TRANSFORM, animationPreset: 'flyInRight' as const, startFrame: 0, endFrame: 20 };
  assert.ok(interpolateTransformAtFrame(flyL, 0, 30, 400, 400).offsetX < -300, 'flyInLeft begins off-screen left');
  assert.ok(interpolateTransformAtFrame(flyR, 0, 30, 400, 400).offsetX > 300, 'flyInRight begins off-screen right');
  assert.equal(Math.round(interpolateTransformAtFrame(flyL, 20, 30, 400, 400).offsetX), 0);
  assert.equal(Math.round(interpolateTransformAtFrame(flyR, 20, 30, 400, 400).offsetX), 0);

  const sway = { ...DEFAULT_LAYER_TRANSFORM, animationPreset: 'swayRightLeft' as const, startFrame: 0, endFrame: 30 };
  const swayPos = interpolateTransformAtFrame(sway, 6, 40, 400, 400).offsetX;
  const swayNeg = interpolateTransformAtFrame(sway, 19, 40, 400, 400).offsetX;
  assert.ok(swayPos > 15 && swayNeg < -15, 'swayRightLeft oscillates smoothly both right and left');

  const wind = { ...DEFAULT_LAYER_TRANSFORM, animationPreset: 'windBreeze' as const, startFrame: 0, endFrame: 30 };
  const windF6 = interpolateTransformAtFrame(wind, 6, 40, 400, 400);
  const windF20 = interpolateTransformAtFrame(wind, 20, 40, 400, 400);
  assert.notEqual(Math.round(windF6.offsetX), Math.round(windF20.offsetX));
  assert.notEqual(Math.round(windF6.rotation * 10), Math.round(windF20.rotation * 10));

  const passRL = { ...DEFAULT_LAYER_TRANSFORM, animationPreset: 'glideRightToLeft' as const, startFrame: 0, endFrame: 20 };
  assert.ok(interpolateTransformAtFrame(passRL, 2, 30, 400, 400).offsetX > 0);
  assert.ok(interpolateTransformAtFrame(passRL, 18, 30, 400, 400).offsetX < 0);
  assert.equal(interpolateTransformAtFrame(passRL, 20, 30, 400, 400).visible, false);

  const passLR = { ...DEFAULT_LAYER_TRANSFORM, animationPreset: 'glideLeftToRight' as const, startFrame: 0, endFrame: 20 };
  assert.ok(interpolateTransformAtFrame(passLR, 2, 30, 400, 400).offsetX < 0);
  assert.ok(interpolateTransformAtFrame(passLR, 18, 30, 400, 400).offsetX > 0);

  for (const preset of ['slideBounceRightLeft', 'riseFromBottom', 'royalEntrance', 'rubberSnap'] as const) {
    const res = interpolateTransformAtFrame(
      { ...DEFAULT_LAYER_TRANSFORM, animationPreset: preset, startFrame: 0, endFrame: 20 },
      20,
      30,
      400,
      400
    );
    assert.equal(res.opacity, 100);
    assert.equal(Math.round(res.scale), 100);
    assert.equal(Math.round(res.offsetX), 0);
    assert.equal(Math.round(res.offsetY), 0);
  }

  for (const loopPreset of ['breathingAura', 'orbitFloat', 'neonStrobe'] as const) {
    const a = interpolateTransformAtFrame(
      { ...DEFAULT_LAYER_TRANSFORM, animationPreset: loopPreset, startFrame: 0, endFrame: 30 },
      4,
      40,
      400,
      400
    );
    const b = interpolateTransformAtFrame(
      { ...DEFAULT_LAYER_TRANSFORM, animationPreset: loopPreset, startFrame: 0, endFrame: 30 },
      11,
      40,
      400,
      400
    );
    assert.ok(a.opacity > 0 && b.opacity > 0);
    assert.notEqual(
      `${a.offsetX.toFixed(1)},${a.scale.toFixed(1)},${a.opacity.toFixed(1)}`,
      `${b.offsetX.toFixed(1)},${b.scale.toFixed(1)},${b.opacity.toFixed(1)}`
    );
  }
});

test('composeDecomposedSvgaMovie embeds watermarkSprites as top-level sprites with matching images and transforms', () => {
  const baseMovie = {
    w: 300,
    h: 300,
    fps: 20,
    n: 5,
    im: { img_0: new Uint8Array([1, 2, 3]) },
    sp: [
      {
        key: 'img_0',
        fr: Array.from({ length: 5 }, () => ({ a: 1, x: 0, y: 0, w: 300, h: 300, t: [1, 0, 0, 1, 0, 0] })),
      },
    ],
  };
  const state: ProjectComposerState = {
    primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
    activeTargetId: 'primary',
    directDragEnabled: true,
    overlays: [],
  };
  const wmBytes = new Uint8Array([137, 80, 78, 71]);
  const composed = composeDecomposedSvgaMovie(baseMovie, state, {
    targetW: 300,
    targetH: 300,
    targetFps: 20,
    watermarkSprites: [
      {
        imageKey: 'watermark_1',
        x: 150,
        y: 250,
        width: 120,
        height: 40,
        scale: 100,
        rotation: 0,
        opacity: 80,
        animWidth: 300,
        animHeight: 300,
        pngBytes: wmBytes,
      },
    ],
  });

  assert.ok(composed.im['watermark_1'], 'watermark image bytes must be present in composed movie images');
  assert.equal(composed.sp.length, 2, 'must have primary sprite + watermark sprite');
  const wmSprite = composed.sp[1];
  assert.equal(wmSprite.key, 'watermark_1');
  assert.equal(wmSprite.fr.length, 5);
  assert.equal(wmSprite.fr[0].a, 0.8);
  assert.deepEqual(wmSprite.fr[0].t, [1, 0, 0, 1, 90, 230]);
});

test('computePrimaryStagePreviewLayout matches contentDraw & buildPrimaryProjectAffineMatrix 1:1 on custom resized dimensions', () => {
  const transform = {
    ...DEFAULT_LAYER_TRANSFORM,
    offsetX: 60,
    offsetY: -434,
    scale: 110,
    rotation: 15,
    flipH: true,
    opacity: 85,
  };

  // Stretch mode: 1080x1920 source resized into 300x300 target stage, displayed at 400x400
  const stretchLayout = computePrimaryStagePreviewLayout({
    baseW: 1080,
    baseH: 1920,
    targetW: 300,
    targetH: 300,
    displayW: 400,
    displayH: 400,
    fitMode: 'stretch',
    transform,
    globalScalePercent: 90,
    globalMirror: 'vertical',
  });
  assert.equal(Math.round(stretchLayout.elemDisplayW), 400);
  assert.equal(Math.round(stretchLayout.elemDisplayH), 400);
  assert.ok(Math.abs(stretchLayout.dxDisplay - (60 / 1080) * 400) < 0.01);
  assert.ok(Math.abs(stretchLayout.dyDisplay - (-434 / 1920) * 400) < 0.01);
  assert.ok(Math.abs(stretchLayout.scaleX - (-1.1 * 0.9)) < 0.0001);
  assert.ok(Math.abs(stretchLayout.scaleY - (-1.1 * 0.9)) < 0.0001);
  assert.equal(stretchLayout.rotationDeg, 15);
  assert.equal(stretchLayout.opacity, '0.85');

  // Contain mode: 1080x1920 source in 300x300 target -> fitW = 168.75, fitH = 300
  const containLayout = computePrimaryStagePreviewLayout({
    baseW: 1080,
    baseH: 1920,
    targetW: 300,
    targetH: 300,
    displayW: 300,
    displayH: 300,
    fitMode: 'contain',
    transform: { ...DEFAULT_LAYER_TRANSFORM, offsetY: -434 },
  });
  assert.ok(Math.abs(containLayout.elemDisplayW - 168.75) < 0.01);
  assert.ok(Math.abs(containLayout.elemDisplayH - 300) < 0.01);
  assert.ok(Math.abs(containLayout.dyDisplay - (-434 / 1920) * 300) < 0.01);

  // Cover mode: 1080x1920 source in 300x300 target -> fitW = 300, fitH = 533.33
  const coverLayout = computePrimaryStagePreviewLayout({
    baseW: 1080,
    baseH: 1920,
    targetW: 300,
    targetH: 300,
    displayW: 300,
    displayH: 300,
    fitMode: 'cover',
    transform: DEFAULT_LAYER_TRANSFORM,
  });
  assert.ok(Math.abs(coverLayout.elemDisplayW - 300) < 0.01);
  assert.ok(Math.abs(coverLayout.elemDisplayH - (1920 * 300) / 1080) < 0.05);

  // Verify buildPrimaryProjectAffineMatrix respects contain/cover fitMode while mapping stage offset identically
  const containMat = buildPrimaryProjectAffineMatrix(
    1080,
    1920,
    300,
    300,
    { ...DEFAULT_LAYER_TRANSFORM, offsetY: -434 },
    100,
    'none',
    'contain'
  );
  const rContain = 300 / 1920;
  assert.ok(Math.abs(containMat[0] - rContain) < 0.0001);
  assert.ok(Math.abs(containMat[3] - rContain) < 0.0001);
  // Center of source (540, 960) maps to (150, 150 + (-434 * 300 / 1920))
  const mappedCenterY = containMat[1] * 540 + containMat[3] * 960 + containMat[5];
  assert.ok(Math.abs(mappedCenterY - (150 + (-434 * 300) / 1920)) < 0.05);
});

test('composeDecomposedSvgaMovie hides Anti-AI watermark keys and embeds full-screen grid behind signature badge', () => {
  const primaryMovie = {
    w: 400,
    h: 400,
    fps: 24,
    n: 4,
    im: { main_gift: new Uint8Array([1, 2, 3]) },
    sp: [
      {
        key: 'main_gift',
        fr: Array.from({ length: 4 }, () => ({
          a: 1,
          x: 0,
          y: 0,
          w: 400,
          h: 400,
          t: [1, 0, 0, 1, 0, 0],
        })),
      },
    ],
  };
  const state: ProjectComposerState = {
    primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
    activeTargetId: 'primary',
    directDragEnabled: true,
    overlays: [],
  };
  const out = composeDecomposedSvgaMovie(primaryMovie, state, {
    targetW: 400,
    targetH: 400,
    targetFps: 24,
    globalScalePercent: 100,
    globalMirror: 'none',
    watermarkSprites: [
      {
        imageKey: 'watermark',
        x: 200,
        y: 340,
        width: 180,
        height: 60,
        scale: 85,
        rotation: 0,
        opacity: 90,
        animWidth: 400,
        animHeight: 400,
        pngBytes: new Uint8Array([9, 8, 7]),
        gridPngBytes: new Uint8Array([4, 5, 6]),
        gridOpacity: 40,
        antiAiShield: true,
      },
    ],
  });

  const keys = out.sp.map((s: any) => s.key);
  assert.equal(keys.length, 3);
  assert.equal(keys[0], 'main_gift');
  // Neither the grid sprite nor the signature badge should expose 'watermark' in key
  assert.equal(keys[1].toLowerCase().includes('watermark'), false);
  assert.equal(keys[2].toLowerCase().includes('watermark'), false);
  assert.ok(out.im[keys[1]]);
  assert.ok(out.im[keys[2]]);
  // Anti-AI harmonic alpha variation ensures frames don't share uniform flat alpha
  const badgeSprite = out.sp[2];
  assert.notEqual(badgeSprite.fr[0].a, badgeSprite.fr[1].a);
});

test('PRO animation presets animate non-trivially and settle cleanly onto target coordinates', () => {
  const proPresets: AnimationPreset[] = [
    'cinematicSlam',
    'diagonalSwoosh',
    'meteorDashRight',
    'meteorDashLeft',
    'curtainRevealCenter',
    'spiralOrbitLand',
    'shimmerWaveLoop',
    'figureEightOrbit',
    'luxuryCrownBob',
    'vortexSpinSlow',
    'glitchNeonPulse',
    'heroShowcaseLoop',
  ];

  for (const preset of proPresets) {
    const baseTransform = {
      ...DEFAULT_LAYER_TRANSFORM,
      offsetX: 25,
      offsetY: -15,
      scale: 110,
      rotation: 5,
      opacity: 90,
      animationPreset: preset,
    };
    const samples = [0, 6, 12, 18, 24, 30, 35].map((f) =>
      interpolateTransformAtFrame(baseTransform, f, 36, 500, 500)
    );
    const hasMotion = samples.some(
      (s) =>
        Math.abs((s.offsetX || 0) - 25) > 1 ||
        Math.abs((s.offsetY || 0) + 15) > 1 ||
        Math.abs((s.scale || 110) - 110) > 1 ||
        Math.abs((s.rotation || 5) - 5) > 1 ||
        Math.abs((s.opacity ?? 90) - 90) > 1
    );
    assert.equal(hasMotion, true, `Preset ${preset} should produce animated motion`);

    // Visibility window gating still hides layer outside [startFrame, endFrame]
    const gated = interpolateTransformAtFrame(
      { ...baseTransform, visibilityEnabled: true, visibilityStartFrame: 10, visibilityEndFrame: 25 },
      0,
      36,
      500,
      500
    );
    assert.equal(gated.opacity, 0);
  }
});

test('clampShineConfig, hasAnimatedMotion, clampTransformValues, and computeShineSweepProgress', () => {
  const clamped = clampShineConfig({
    enabled: true,
    preset: 'gold',
    color: '#ffaa00',
    angleDeg: 180,
    speed: 9,
    widthPct: 2,
    intensity: 200,
    frequency: 'pulse',
    doubleBeam: false,
  });
  assert.equal(clamped.enabled, true);
  assert.equal(clamped.angleDeg, 65);
  assert.equal(clamped.speed, 3.5);
  assert.equal(clamped.widthPct, 8);
  assert.equal(clamped.intensity, 100);
  assert.equal(clamped.frequency, 'pulse');
  assert.equal(clamped.doubleBeam, false);

  // hasAnimatedMotion detects enabled shine even on static transform
  assert.equal(
    hasAnimatedMotion({
      ...DEFAULT_LAYER_TRANSFORM,
      shine: { ...DEFAULT_LAYER_SHINE_CONFIG, enabled: true },
    }),
    true
  );
  assert.equal(
    hasAnimatedMotion({
      ...DEFAULT_LAYER_TRANSFORM,
      shine: { ...DEFAULT_LAYER_SHINE_CONFIG, enabled: false },
    }),
    false
  );

  // clampTransformValues preserves clamped shine
  const tClamped = clampTransformValues({
    ...DEFAULT_LAYER_TRANSFORM,
    shine: { ...DEFAULT_LAYER_SHINE_CONFIG, enabled: true, preset: 'diamond', intensity: 999 },
  });
  assert.equal(tClamped.shine?.enabled, true);
  assert.equal(tClamped.shine?.preset, 'diamond');
  assert.equal(tClamped.shine?.intensity, 100);

  // computeShineSweepProgress across modes
  const sweepOnceLate = computeShineSweepProgress(30, 36, {
    ...DEFAULT_LAYER_SHINE_CONFIG,
    enabled: true,
    frequency: 'sweepOnce',
  });
  assert.equal(sweepOnceLate.active, false);

  const sweepOnceEarly = computeShineSweepProgress(4, 36, {
    ...DEFAULT_LAYER_SHINE_CONFIG,
    enabled: true,
    frequency: 'sweepOnce',
  });
  assert.equal(sweepOnceEarly.active, true);
  assert.ok(sweepOnceEarly.envelope > 0);

  // Manual repeatCount clamping & computeShineSweepProgress('repeat')
  const clampedRepeat = clampShineConfig({
    enabled: true,
    frequency: 'repeat',
    repeatCount: 120,
  });
  assert.equal(clampedRepeat.frequency, 'repeat');
  assert.equal(clampedRepeat.repeatCount, 50);

  // Over 120 frames with repeatCount = 4 (30 frames per slot), shine peaks 4 times
  let activeTransitions = 0;
  let wasActive = false;
  for (let f = 0; f < 120; f++) {
    const res = computeShineSweepProgress(f, 120, {
      ...DEFAULT_LAYER_SHINE_CONFIG,
      enabled: true,
      frequency: 'repeat',
      repeatCount: 4,
      speed: 1.25,
    });
    if (res.active && !wasActive) activeTransitions++;
    wasActive = res.active;
  }
  assert.equal(activeTransitions, 4);
});

test('composeDecomposedSvgaMovie embeds primaryShineFrames, overlayShineFrames, and maskShineFrames', () => {
  const staticPrimary = {
    w: 300,
    h: 300,
    fps: 12,
    n: 1,
    im: { main_gift: new Uint8Array([1, 2, 3]) },
    sp: [
      {
        key: 'main_gift',
        fr: [{ a: 1, x: 0, y: 0, w: 300, h: 300, t: [1, 0, 0, 1, 0, 0] }],
      },
    ],
  };

  const primaryShineBytes = [new Uint8Array([10]), new Uint8Array([11]), new Uint8Array([12])];
  const overlayFramesBytes = [new Uint8Array([5, 6]), new Uint8Array([5, 6]), new Uint8Array([5, 6])];
  const overlayShineBytes = [new Uint8Array([20]), new Uint8Array([21]), new Uint8Array([22])];
  const maskShineBytes = [new Uint8Array([30]), new Uint8Array([31]), new Uint8Array([32])];

  const state: ProjectComposerState = {
    primaryTransform: {
      ...DEFAULT_LAYER_TRANSFORM,
      shine: { ...DEFAULT_LAYER_SHINE_CONFIG, enabled: true, preset: 'gold' },
    },
    activeTargetId: 'primary',
    directDragEnabled: true,
    overlays: [
      {
        id: 'ov1',
        name: 'Crown',
        format: 'PNG',
        width: 120,
        height: 120,
        fps: 12,
        frames: 1,
        duration: 1,
        zOrder: 'above',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: {
          ...DEFAULT_LAYER_TRANSFORM,
          shine: { ...DEFAULT_LAYER_SHINE_CONFIG, enabled: true, preset: 'cyan' },
        },
      },
    ],
  };

  const out = composeDecomposedSvgaMovie(staticPrimary, state, {
    targetW: 300,
    targetH: 300,
    targetFps: 12,
    globalScalePercent: 100,
    globalMirror: 'none',
    primaryShineFrames: primaryShineBytes,
    overlayMovies: new Map([
      [
        'ov1',
        {
          w: 120,
          h: 120,
          fps: 12,
          n: 3,
          im: { crown_part: new Uint8Array([5, 6]) },
          sp: [
            {
              key: 'crown_part',
              fr: [
                { a: 1, x: 0, y: 0, w: 120, h: 120, t: [1, 0, 0, 1, 0, 0] },
                { a: 1, x: 0, y: 0, w: 120, h: 120, t: [1, 0, 0, 1, 0, 0] },
                { a: 1, x: 0, y: 0, w: 120, h: 120, t: [1, 0, 0, 1, 0, 0] },
              ],
            },
          ],
        },
      ],
    ]),
    overlayShineFrames: new Map([
      ['ov1', { width: 300, height: 300, frames: overlayShineBytes }],
    ]),
    maskSprites: [
      {
        id: 'm1',
        x: 50,
        y: 50,
        w: 80,
        h: 80,
        z: 1,
        pngBytes: new Uint8Array([7, 8]),
        perFrameRects: [
          { visible: true, frame: [50, 50, 80, 80] },
          { visible: true, frame: [50, 50, 80, 80] },
          { visible: true, frame: [50, 50, 80, 80] },
        ],
      },
    ],
    maskShineFrames: new Map([['m1', maskShineBytes]]),
  });

  void overlayFramesBytes;
  // Static primary expanded because primaryTransform.shine.enabled is true
  assert.ok(out.n >= 30);
  const keys: string[] = out.sp.map((s: any) => String(s.key || ''));
  assert.ok(keys.some((k) => k.startsWith('prim_shine_f')));
  assert.ok(keys.some((k) => k.startsWith('ov_shine_ov1_f')));
  assert.ok(keys.some((k) => k.startsWith('vapmask_shine_m1_f')));
});

test('1-Piece UnifiedShineSpec: embeds 1 beam sprite + 1 .matte across primary, asset, overlay, mask, and watermark without per-frame PNG clones', () => {
  const beamPng = new Uint8Array([137, 80, 78, 71, 1, 1]);
  const mattePng = new Uint8Array([137, 80, 78, 71, 2, 2]);
  const shineCfg = { ...DEFAULT_LAYER_SHINE_CONFIG, enabled: true, preset: 'gold' as const, frequency: 'continuous' as const };

  const dims = computeUnifiedShineBeamDimensions(200, 100, shineCfg);
  assert.ok(dims.beamW > 20 && dims.beamH > 200);
  const btEarly = computeUnifiedShineBeamFrameTransform(200, 100, 2, 36, shineCfg);
  const btMid = computeUnifiedShineBeamFrameTransform(200, 100, 18, 36, shineCfg);
  assert.equal(btEarly.active, true);
  assert.equal(btMid.active, true);
  assert.notDeepEqual(btEarly.matrix, btMid.matrix, 'Single beam matrix animates smoothly across sweep');

  const baseMovie = {
    w: 400,
    h: 400,
    fps: 24,
    n: 1,
    im: {
      main_gift: new Uint8Array([1, 2, 3]),
      sub_gem: new Uint8Array([4, 5, 6]),
    },
    sp: [
      {
        key: 'main_gift',
        fr: [{ a: 1, x: 0, y: 0, w: 400, h: 400, t: [1, 0, 0, 1, 0, 0] }],
      },
      {
        key: 'sub_gem',
        fr: [{ a: 1, x: 50, y: 50, w: 100, h: 100, t: [1, 0, 0, 1, 0, 0] }],
      },
    ],
  };

  const state: ProjectComposerState = {
    primaryTransform: { ...DEFAULT_LAYER_TRANSFORM, shine: shineCfg },
    activeTargetId: 'primary',
    directDragEnabled: true,
    overlays: [
      {
        id: 'ov_static',
        name: 'Badge',
        format: 'PNG',
        width: 120,
        height: 80,
        fps: 24,
        frames: 1,
        duration: 1,
        zOrder: 'above',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: { ...DEFAULT_LAYER_TRANSFORM, shine: shineCfg },
      },
      {
        id: 'ov_svga',
        name: 'CrownSVGA',
        format: 'SVGA',
        width: 160,
        height: 160,
        fps: 24,
        frames: 36,
        duration: 1.5,
        zOrder: 'above',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: { ...DEFAULT_LAYER_TRANSFORM, shine: shineCfg },
      },
    ],
  };

  const out = composeDecomposedSvgaMovie(baseMovie, state, {
    targetW: 400,
    targetH: 400,
    targetFps: 24,
    primaryShineSpec: {
      config: shineCfg,
      targetW: 400,
      targetH: 400,
      beamPngBytes: beamPng,
      beamW: dims.beamW,
      beamH: dims.beamH,
      mattePngBytes: mattePng,
      matteW: 400,
      matteH: 400,
      totalShineFrames: 36,
    },
    assetShineSpecs: new Map([
      [
        'sub_gem',
        {
          config: shineCfg,
          targetW: 100,
          targetH: 100,
          beamPngBytes: beamPng,
          beamW: dims.beamW,
          beamH: dims.beamH,
          totalShineFrames: 36,
        },
      ],
    ]),
    overlayMovies: new Map([
      [
        'ov_svga',
        {
          w: 160,
          h: 160,
          fps: 24,
          n: 36,
          im: { crown_p: new Uint8Array([7, 8]) },
          sp: [
            {
              key: 'crown_p',
              fr: Array.from({ length: 36 }, () => ({ a: 1, x: 0, y: 0, w: 160, h: 160, t: [1, 0, 0, 1, 0, 0] })),
            },
          ],
        },
      ],
    ]),
    overlayRenderedFrames: new Map([
      ['ov_static', { width: 120, height: 80, frames: [new Uint8Array([9, 9])] }],
    ]),
    overlayShineSpecs: new Map([
      [
        'ov_static',
        {
          config: shineCfg,
          targetW: 120,
          targetH: 80,
          beamPngBytes: beamPng,
          beamW: dims.beamW,
          beamH: dims.beamH,
          totalShineFrames: 36,
        },
      ],
      [
        'ov_svga',
        {
          config: shineCfg,
          targetW: 160,
          targetH: 160,
          beamPngBytes: beamPng,
          beamW: dims.beamW,
          beamH: dims.beamH,
          totalShineFrames: 36,
        },
      ],
    ]),
    maskSprites: [
      {
        id: 'm_avatar',
        x: 20,
        y: 20,
        w: 90,
        h: 90,
        z: 1,
        pngBytes: new Uint8Array([3, 3]),
      },
    ],
    maskShineSpecs: new Map([
      [
        'm_avatar',
        {
          config: shineCfg,
          targetW: 90,
          targetH: 90,
          beamPngBytes: beamPng,
          beamW: dims.beamW,
          beamH: dims.beamH,
          totalShineFrames: 36,
        },
      ],
    ]),
    watermarkSprites: [
      {
        imageKey: 'wm_brand',
        x: 200,
        y: 350,
        width: 140,
        height: 40,
        scale: 100,
        rotation: 0,
        opacity: 90,
        pngBytes: new Uint8Array([6, 6]),
      },
    ],
    watermarkShineSpecs: new Map([
      [
        'wm_brand',
        {
          config: shineCfg,
          targetW: 140,
          targetH: 40,
          beamPngBytes: beamPng,
          beamW: dims.beamW,
          beamH: dims.beamH,
          totalShineFrames: 36,
        },
      ],
    ]),
  });

  assert.equal(out.n, 36);
  const keys: string[] = out.sp.map((s: any) => String(s.key || ''));
  const imKeys = Object.keys(out.im);

  // Strictly zero per-frame f0..f35 shine sprite duplication
  assert.equal(
    keys.some((k) => /shine.*_f\d+$/.test(k) || /_sh_f\d+$/.test(k)),
    false,
    'UnifiedShineSpec must produce 0 per-frame shine sprite copies'
  );
  assert.equal(
    imKeys.some((k) => /shine.*_f\d+$/.test(k) || /_sh_f\d+$/.test(k)),
    false,
    'UnifiedShineSpec must produce 0 per-frame shine image assets'
  );

  // Every shine layer appears once as child beam referencing its paired .matte sprite
  for (const [shineKey, expectedMatte] of [
    ['prim_shine', 'prim_shine__matte.matte'],
    ['asset_shine_sub_gem', 'sub_gem.matte'],
    ['ov_shine_ov_static', 'ov_ov_static_f0.matte'],
    ['ov_shine_ov_svga', 'ov_ov_svga_crown_p.matte'],
    ['vapmask_shine_m_avatar', 'vapmask_m_avatar.matte'],
    ['wm_brand_sh', 'wm_brand.matte'],
  ]) {
    const matteIdx = out.sp.findIndex((s: any) => s.key === expectedMatte && !s.mk);
    const shineIdx = out.sp.findIndex((s: any) => s.key === shineKey && s.mk === expectedMatte);
    assert.ok(matteIdx >= 0, `Missing matte sprite ${expectedMatte}`);
    assert.equal(shineIdx, matteIdx + 1, `Shine sprite ${shineKey} must follow ${expectedMatte} immediately`);
    assert.equal(out.sp[shineIdx].fr.length, 36);
  }
});

test('Multi-sprite AE SVGA preferPerSpriteMatte tracks animated sprites and syncs repeatCount over full totalFrames', () => {
  const beamPng = new Uint8Array([137, 80, 78, 71, 7, 7]);
  const shineCfg = {
    ...DEFAULT_LAYER_SHINE_CONFIG,
    enabled: true,
    preset: 'gold' as const,
    frequency: 'repeat' as const,
    repeatCount: 4,
    speed: 1.25,
    intensity: 100,
  };
  const dims = computeUnifiedShineBeamDimensions(400, 400, shineCfg);

  const animatedPrimary = {
    w: 400,
    h: 400,
    fps: 24,
    n: 120,
    im: {
      layer_crown: new Uint8Array([1, 2, 3]),
      layer_sparkle: new Uint8Array([4, 5, 6]),
    },
    sp: [
      {
        key: 'layer_crown',
        fr: Array.from({ length: 120 }, (_, fi) => ({
          a: 0.5,
          x: 0,
          y: 0,
          w: 200,
          h: 200,
          t: [1, 0, 0, 1, 50 + fi, 100],
        })),
      },
      {
        key: 'layer_sparkle',
        fr: Array.from({ length: 120 }, (_, fi) => ({
          a: fi >= 40 ? 1 : 0,
          x: 0,
          y: 0,
          w: 100,
          h: 100,
          t: [1, 0, 0, 1, 220, 80],
        })),
      },
    ],
  };

  const state: ProjectComposerState = {
    primaryTransform: { ...DEFAULT_LAYER_TRANSFORM, shine: shineCfg },
    activeTargetId: 'primary',
    directDragEnabled: true,
    overlays: [],
  };

  const out = composeDecomposedSvgaMovie(animatedPrimary, state, {
    targetW: 400,
    targetH: 400,
    targetFps: 24,
    primaryShineSpec: {
      config: shineCfg,
      targetW: 400,
      targetH: 400,
      beamPngBytes: beamPng,
      beamW: dims.beamW,
      beamH: dims.beamH,
      preferPerSpriteMatte: true,
      totalShineFrames: 36,
    },
  });

  assert.equal(out.n, 120);
  // Uses animated per-sprite .matte tracking instead of frozen static matte
  const crownMatteIdx = out.sp.findIndex((s: any) => s.key === 'layer_crown.matte' && !s.mk);
  const crownShineIdx = out.sp.findIndex((s: any) => s.key === 'prim_shine' && s.mk === 'layer_crown.matte');
  const sparkleMatteIdx = out.sp.findIndex((s: any) => s.key === 'layer_sparkle.matte' && !s.mk);
  const sparkleShineIdx = out.sp.findIndex((s: any) => s.key === 'prim_shine' && s.mk === 'layer_sparkle.matte');

  assert.ok(crownMatteIdx >= 0 && crownShineIdx === crownMatteIdx + 1);
  assert.ok(sparkleMatteIdx >= 0 && sparkleShineIdx === sparkleMatteIdx + 1);
  assert.equal(out.sp.some((s: any) => s.key === 'prim_shine__matte.matte'), false);

  // Per-sprite matte preserves exact animated position & avoids squaring alpha on beam
  assert.equal(out.sp[crownMatteIdx].fr[10].t[4], 60);
  assert.equal(out.sp[crownMatteIdx].fr[10].a, 0.5);
  const bt10 = computeUnifiedShineBeamFrameTransform(400, 400, 10, 120, shineCfg);
  assert.ok(Math.abs(out.sp[crownShineIdx].fr[10].a - bt10.alpha) < 0.002);

  // Hidden frames on layer_sparkle suppress shine cleanly, active after frame 40
  assert.equal(out.sp[sparkleShineIdx].fr[5].a, 0);

  // Repeats exactly 4 sweeps over 120 frames on layer_crown even though totalShineFrames was 36
  let sweeps = 0;
  let wasOn = false;
  for (let f = 0; f < 120; f++) {
    const on = out.sp[crownShineIdx].fr[f].a > 0.001;
    if (on && !wasOn) sweeps++;
    wasOn = on;
  }
  assert.equal(sweeps, 4);
});

test('Standalone lightweight shine (texW x 8) scales accurately, covers mk-masked AE sprites, and keeps multi-frame overlays unbaked', () => {
  const compactBeamPng = new Uint8Array([137, 80, 78, 71, 9, 9]);
  const shineCfg = {
    ...DEFAULT_LAYER_SHINE_CONFIG,
    enabled: true,
    preset: 'diamond' as const,
    frequency: 'repeat' as const,
    repeatCount: 2,
    intensity: 90,
  };
  const dims = computeUnifiedShineBeamDimensions(400, 400, shineCfg);
  const texW = 160;
  const texH = 8;

  const primaryWithMaskedLayer = {
    w: 400,
    h: 400,
    fps: 24,
    n: 20,
    im: {
      base_body: new Uint8Array([1, 2]),
      ribbon_fill: new Uint8Array([3, 4]),
      ribbon_shape: new Uint8Array([5, 6]),
    },
    sp: [
      {
        key: 'ribbon_shape.matte',
        fr: Array.from({ length: 20 }, () => ({ a: 1, x: 0, y: 0, w: 400, h: 400, t: [1, 0, 0, 1, 0, 0] })),
      },
      {
        key: 'ribbon_fill',
        mk: 'ribbon_shape.matte',
        fr: Array.from({ length: 20 }, () => ({ a: 1, x: 0, y: 0, w: 400, h: 400, t: [1, 0, 0, 1, 0, 0] })),
      },
      {
        key: 'base_body',
        fr: Array.from({ length: 20 }, () => ({ a: 1, x: 0, y: 0, w: 400, h: 400, t: [1, 0, 0, 1, 0, 0] })),
      },
    ],
  };

  const state: ProjectComposerState = {
    primaryTransform: { ...DEFAULT_LAYER_TRANSFORM, shine: shineCfg },
    activeTargetId: 'primary',
    directDragEnabled: true,
    overlays: [
      {
        id: 'ov_vid',
        name: 'AnimatedFrame',
        format: 'PAG',
        width: 200,
        height: 200,
        fps: 24,
        frames: 4,
        duration: 0.2,
        zOrder: 'above',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: { ...DEFAULT_LAYER_TRANSFORM, shine: shineCfg },
      },
    ],
  };

  const out = composeDecomposedSvgaMovie(primaryWithMaskedLayer, state, {
    targetW: 400,
    targetH: 400,
    targetFps: 24,
    primaryShineSpec: {
      config: shineCfg,
      targetW: 400,
      targetH: 400,
      beamPngBytes: compactBeamPng,
      beamW: texW,
      beamH: texH,
      worldBeamW: dims.beamW,
      worldBeamH: dims.beamH,
      preferPerSpriteMatte: true,
      totalShineFrames: 20,
    },
    overlayRenderedFrames: new Map([
      [
        'ov_vid',
        {
          width: 200,
          height: 200,
          frames: [
            new Uint8Array([10]),
            new Uint8Array([11]),
            new Uint8Array([12]),
            new Uint8Array([13]),
          ],
        },
      ],
    ]),
    overlayShineSpecs: new Map([
      [
        'ov_vid',
        {
          config: shineCfg,
          targetW: 200,
          targetH: 200,
          beamPngBytes: compactBeamPng,
          beamW: texW,
          beamH: texH,
          worldBeamW: dims.beamW,
          worldBeamH: dims.beamH,
          totalShineFrames: 20,
        },
      ],
    ]),
  });

  // 1. Both masked sprite (ribbon_fill -> ribbon_shape.matte) and normal sprite (base_body -> base_body.matte) get prim_shine
  const ribbonShine = out.sp.find((s: any) => s.key === 'prim_shine' && s.mk === 'ribbon_shape.matte');
  const bodyShine = out.sp.find((s: any) => s.key === 'prim_shine' && s.mk === 'base_body.matte');
  assert.ok(ribbonShine, 'Masked AE sprite keeps exact AE matteKey on prim_shine');
  assert.ok(bodyShine, 'Unmatted sprite gets animated .matte');

  // 2. Compact texW x 8 sprite stores compact w/h while affine matrix scales column vectors cleanly by world/tex ratio
  const activeFr = bodyShine.fr.find((f: any) => f.a > 0.01);
  assert.ok(activeFr);
  assert.equal(activeFr.w, texW);
  assert.equal(activeFr.h, texH);
  const colXNorm = Math.hypot(activeFr.t[0], activeFr.t[1]);
  const colYNorm = Math.hypot(activeFr.t[2], activeFr.t[3]);
  assert.ok(Math.abs(colXNorm - dims.beamW / texW) < 0.01);
  assert.ok(Math.abs(colYNorm - dims.beamH / texH) < 0.01);

  // 3. Multi-frame overlay exports 1 shared ov_shine_ov_vid image + per-frame .matte without extra frame PNGs
  assert.ok(out.im['ov_shine_ov_vid']);
  assert.equal(Object.keys(out.im).filter((k) => k.startsWith('ov_ov_vid_f')).length, 4);
  for (let fi = 0; fi < 4; fi++) {
    const mSp = out.sp.find((s: any) => s.key === `ov_ov_vid_f${fi}.matte` && !s.mk);
    const shSp = out.sp.find((s: any) => s.key === 'ov_shine_ov_vid' && s.mk === `ov_ov_vid_f${fi}.matte`);
    assert.ok(mSp && shSp, `Frame ${fi} of animated overlay has paired .matte and standalone ov_shine`);
    assert.equal(shSp.fr[(fi + 1) % 4].a, 0, 'Inactive overlay frame keeps shine alpha 0');
  }
});

test('convertPngBytesToLightweightWhiteAlphaMatte preserves hollow ring alpha edges cleanly at tiny byte size', () => {
  const W = 128;
  const H = 128;
  const rgba = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const r = Math.hypot(x - W / 2, y - H / 2);
      // Hollow ring with anti-aliased inner/outer borders and vivid multicolored gradient inside
      let a = 0;
      if (r >= 24 && r <= 56) {
        if (r < 26) a = Math.round(((r - 24) / 2) * 255);
        else if (r > 54) a = Math.round(((56 - r) / 2) * 255);
        else a = 255;
      }
      rgba[idx] = (x * 7 + y * 3) & 255;
      rgba[idx + 1] = (y * 9) & 255;
      rgba[idx + 2] = (200 - x) & 255;
      rgba[idx + 3] = Math.max(0, Math.min(255, a));
    }
  }
  const origPng = new Uint8Array((UPNG as any).encode([rgba.buffer], W, H, 0, [], true));
  const lightMatte = convertPngBytesToLightweightWhiteAlphaMatte(origPng, 4);

  assert.ok(lightMatte.byteLength < origPng.byteLength * 0.35, 'White-alpha matte must be drastically smaller than RGB PNG');
  const dec = UPNG.decode(lightMatte.buffer.slice(lightMatte.byteOffset, lightMatte.byteOffset + lightMatte.byteLength));
  assert.equal(dec.width, W);
  assert.equal(dec.height, H);
  const outRgba = new Uint8Array(UPNG.toRGBA8(dec)[0]);
  // Center hollow hole stays 100% transparent
  const centerOff = (64 * W + 64) * 4;
  assert.equal(outRgba[centerOff + 3], 0);
  // Ring body is pure white opaque
  const ringOff = (64 * W + 104) * 4;
  assert.equal(outRgba[ringOff], 255);
  assert.equal(outRgba[ringOff + 1], 255);
  assert.equal(outRgba[ringOff + 2], 255);
  assert.equal(outRgba[ringOff + 3], 255);
});

test('Multi-frame video skips inactive frame mattes and extractStandaloneShineOnlySvgaMovie isolates ultra-light shine', () => {
  // Build 128x128 rich PNG artwork with hollow center
  const W = 128;
  const H = 128;
  const rgba = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const dist = Math.hypot(x - 64, y - 64);
      const a = dist >= 18 && dist <= 52 ? 255 : 0;
      rgba[idx] = (x * 5) & 255;
      rgba[idx + 1] = (y * 5) & 255;
      rgba[idx + 2] = 180;
      rgba[idx + 3] = a;
    }
  }
  const richFramePng = new Uint8Array((UPNG as any).encode([rgba.buffer], W, H, 0, [], true));
  const beamPng = new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]);

  const N = 24;
  const shineCfg = {
    ...DEFAULT_LAYER_SHINE_CONFIG,
    enabled: true,
    preset: 'gold' as const,
    frequency: 'sweepOnce' as const,
    speed: 2.0,
    intensity: 100,
  };
  const dims = computeUnifiedShineBeamDimensions(W, H, shineCfg);

  const videoIm: Record<string, Uint8Array> = {};
  const videoSp: any[] = [];
  for (let k = 0; k < N; k++) {
    const key = `primary_f${k}`;
    videoIm[key] = richFramePng;
    videoSp.push({
      key,
      fr: Array.from({ length: N }, (_, fi) => ({
        a: fi === k ? 1 : 0,
        x: 0,
        y: 0,
        w: W,
        h: H,
        t: [1, 0, 0, 1, 0, 0],
      })),
    });
  }

  const composed = composeDecomposedSvgaMovie(
    {
      w: W,
      h: H,
      fps: 24,
      n: N,
      im: videoIm,
      sp: videoSp,
      audiosRaw: [new Uint8Array([9, 9, 9])],
    },
    {
      primaryTransform: { ...DEFAULT_LAYER_TRANSFORM, shine: shineCfg },
      activeTargetId: 'primary',
      directDragEnabled: true,
      overlays: [],
    },
    {
      targetW: W,
      targetH: H,
      targetFps: 24,
      primaryShineSpec: {
        config: shineCfg,
        targetW: W,
        targetH: H,
        beamPngBytes: beamPng,
        beamW: 120,
        beamH: 8,
        worldBeamW: dims.beamW,
        worldBeamH: dims.beamH,
        preferPerSpriteMatte: true,
        totalShineFrames: N,
      },
    }
  );

  // Inactive late frames must NOT receive wasted .matte + prim_shine pairs
  const primShineSprites = composed.sp.filter((s: any) => s.key === 'prim_shine');
  assert.ok(primShineSprites.length > 0 && primShineSprites.length < N);
  assert.equal(composed.sp.some((s: any) => s.key === `primary_f${N - 1}.matte`), false);

  // Standalone extraction strips all base primary_f* RGB frames and audio, keeps only shine + lightweight white-alpha matte(s)
  const standalone = extractStandaloneShineOnlySvgaMovie(composed, {
    targetKind: 'primary',
    lightweightWhiteAlpha: true,
  });

  assert.equal(standalone.w, W);
  assert.equal(standalone.h, H);
  assert.equal(standalone.n, N);
  assert.equal(standalone.audiosRaw, undefined);
  assert.equal(Object.keys(standalone.im).some((k) => /^primary_f\d+$/.test(k)), false);
  assert.ok(standalone.im['prim_shine']);
  assert.ok(standalone.sp.some((s: any) => s.key === 'prim_shine' && String(s.mk || '').endsWith('.matte')));
  // Identical static-silhouette active frames merge cleanly down to 1 single (matte, shine) pair
  assert.equal(standalone.sp.length, 2);
  const matteImgKey = standalone.sp[0].key;
  assert.ok(standalone.im[matteImgKey].byteLength < richFramePng.byteLength);
  const decMatte = UPNG.decode(
    standalone.im[matteImgKey].buffer.slice(
      standalone.im[matteImgKey].byteOffset,
      standalone.im[matteImgKey].byteOffset + standalone.im[matteImgKey].byteLength
    )
  );
  const matteRgba = new Uint8Array(UPNG.toRGBA8(decMatte)[0]);
  assert.equal(matteRgba[(64 * W + 64) * 4 + 3], 0);
  assert.equal(matteRgba[(64 * W + 100) * 4], 255);
  assert.equal(matteRgba[(64 * W + 100) * 4 + 1], 255);
  assert.equal(matteRgba[(64 * W + 100) * 4 + 2], 255);
});

test('composeDecomposedSvgaMovie + extractStandaloneShineOnlySvgaMovie render pre-clipped CroppedShineFrameItem PNG-8 images with zero .matte and exact transforms', () => {
  // Two distinct 8x8 PNG-8 images (plus one repeated to verify crc32 deduplication)
  const mkCropPng = (r: number, g: number, b: number) => {
    const buf = new Uint8Array(8 * 8 * 4);
    for (let i = 0; i < buf.length; i += 4) {
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
      buf[i + 3] = 200;
    }
    return new Uint8Array((UPNG as any).encode([buf.buffer], 8, 8, 64));
  };
  const cropA = mkCropPng(255, 215, 0);
  const cropB = mkCropPng(180, 245, 255);

  const primaryMovie = {
    w: 200,
    h: 200,
    fps: 24,
    n: 4,
    im: {
      base_ring: mkCropPng(200, 40, 40),
      gem_asset: mkCropPng(40, 180, 255),
    },
    sp: [
      {
        key: 'base_ring',
        fr: Array.from({ length: 4 }, () => ({ a: 1, x: 0, y: 0, w: 200, h: 200, t: [1, 0, 0, 1, 0, 0] })),
      },
      {
        key: 'gem_asset',
        fr: Array.from({ length: 4 }, () => ({ a: 1, x: 0, y: 0, w: 80, h: 80, t: [1, 0, 0, 1, 20, 30] })),
      },
    ],
    audiosRaw: [new Uint8Array([1, 2, 3])],
  };

  const state: ProjectComposerState = {
    primaryTransform: {
      ...DEFAULT_LAYER_TRANSFORM,
      offsetX: 10,
      offsetY: -5,
      shine: { ...DEFAULT_LAYER_SHINE_CONFIG, enabled: true, preset: 'gold' },
    },
    activeTargetId: 'primary',
    directDragEnabled: true,
    overlays: [
      {
        id: 'ov_crown',
        name: 'Crown',
        format: 'PNG',
        width: 100,
        height: 100,
        fps: 24,
        frames: 1,
        duration: 1,
        zOrder: 'above',
        fitMode: 'contain',
        alphaMode: 'auto',
        transform: {
          ...DEFAULT_LAYER_TRANSFORM,
          offsetX: 25,
          shine: { ...DEFAULT_LAYER_SHINE_CONFIG, enabled: true, preset: 'cyan' },
        },
      },
    ],
  };

  // Frame 0 & 2 reuse cropA (should deduplicate into 1 image key & 1 sprite!), Frame 1 uses cropB, Frame 3 null (pruned)
  const composed = composeDecomposedSvgaMovie(primaryMovie, state, {
    targetW: 400,
    targetH: 400,
    targetFps: 24,
    primaryShineCroppedFrames: [
      { pngBytes: cropA, x: 30, y: 40, w: 8, h: 8 },
      { pngBytes: cropB, x: 50, y: 60, w: 8, h: 8 },
      { pngBytes: cropA, x: 70, y: 80, w: 8, h: 8 },
      null,
    ],
    assetShineCroppedFrames: new Map([
      [
        'gem_asset',
        [
          { pngBytes: cropA, x: 10, y: 12, w: 8, h: 8, sourceW: 80, sourceH: 80 },
          null,
          null,
          null,
        ],
      ],
    ]),
    overlayRenderedFrames: new Map([
      ['ov_crown', { width: 100, height: 100, frames: [mkCropPng(10, 200, 120)] }],
    ]),
    overlayShineCroppedFrames: new Map([
      [
        'ov_crown',
        [
          null,
          { pngBytes: cropB, x: 15, y: 20, w: 8, h: 8 },
          null,
          null,
        ],
      ],
    ]),
    maskSprites: [
      {
        id: 'mask1',
        x: 40,
        y: 50,
        w: 60,
        h: 60,
        z: 1,
        pngBytes: mkCropPng(255, 255, 255),
      },
    ],
    maskShineCroppedFrames: new Map([
      [
        'mask1',
        [
          null,
          null,
          { pngBytes: cropA, x: 5, y: 6, w: 8, h: 8 },
          null,
        ],
      ],
    ]),
    watermarkSprites: [
      {
        imageKey: 'wm1',
        x: 100,
        y: 100,
        width: 50,
        height: 50,
        scale: 100,
        rotation: 0,
        opacity: 100,
        pngBytes: mkCropPng(200, 200, 200),
      },
    ],
    watermarkShineCroppedFrames: new Map([
      [
        'wm1',
        [
          null,
          null,
          null,
          { pngBytes: cropB, x: 4, y: 8, w: 8, h: 8 },
        ],
      ],
    ]),
  });

  // Zero .matte sprites generated
  assert.equal(composed.sp.some((s: any) => Boolean(s.mk)), false);
  // Two unique crop PNGs for primary (cropA shared at frames 0 & 2 -> 1 sprite, cropB at frame 1 -> 1 sprite)
  const primSprites = composed.sp.filter((s: any) => String(s.key).startsWith('prim_shine_f'));
  assert.equal(primSprites.length, 2);
  const sharedPrimSp = primSprites.find((s: any) => s.fr[0].a > 0 && s.fr[2].a > 0);
  assert.ok(sharedPrimSp, 'Frames 0 & 2 with identical PNG hash reuse same sprite track & key');
  assert.equal(sharedPrimSp.fr[1].a, 0);
  assert.equal(sharedPrimSp.fr[3].a, 0);
  // Check stage scaling (400/200 = 2x) + primary offset (10, -5 -> 20, -10 on 400x400) + cropped x/y (30, 40 -> 60, 80)
  assert.ok(Math.abs(sharedPrimSp.fr[0].t[0] - 2) < 1e-4);
  assert.ok(Math.abs(sharedPrimSp.fr[0].t[4] - (30 * 2 + 10 * 2)) < 1e-2);
  assert.ok(Math.abs(sharedPrimSp.fr[0].t[5] - (40 * 2 - 5 * 2)) < 1e-2);

  // Extract primary standalone shine: strips base RGB artwork, overlays, masks, watermarks & audio, keeps ONLY prim_shine_f*
  const standalonePrim = extractStandaloneShineOnlySvgaMovie(composed, { targetKind: 'primary' });
  assert.equal(standalonePrim.audiosRaw, undefined);
  assert.equal(standalonePrim.matte, undefined);
  assert.equal(standalonePrim.sp.length, 2);
  assert.ok(standalonePrim.sp.every((s: any) => String(s.key).startsWith('prim_shine_f') && !s.mk));
  assert.equal(Object.keys(standalonePrim.im).length, 2);
  assert.equal(standalonePrim.im['base_ring'], undefined);
  assert.equal(standalonePrim.im['gem_asset'], undefined);

  // Extract watermark standalone shine specifically
  const standaloneWm = extractStandaloneShineOnlySvgaMovie(composed, {
    targetKind: 'watermark',
    targetId: 'wm1',
  });
  assert.equal(standaloneWm.sp.length, 1);
  assert.ok(String(standaloneWm.sp[0].key).startsWith('wm1_sh_f'));
});

test('clampShineConfig & computeUnifiedShineBeamDimensions support extended widthPct, edgeSoftnessPct, and edgeTrimPx', () => {
  const def = clampShineConfig({ enabled: true });
  assert.equal(def.edgeSoftnessPct, 75);
  assert.equal(def.edgeTrimPx, 0);

  const narrowSharp = clampShineConfig({
    enabled: true,
    widthPct: 2,
    edgeSoftnessPct: -15,
    edgeTrimPx: 3.3,
  });
  assert.equal(narrowSharp.widthPct, 8);
  assert.equal(narrowSharp.edgeSoftnessPct, 0);
  assert.equal(narrowSharp.edgeTrimPx, 3.5);

  const wideSoft = clampShineConfig({
    enabled: true,
    widthPct: 120,
    edgeSoftnessPct: 150,
    edgeTrimPx: 32,
  });
  assert.equal(wideSoft.widthPct, 90);
  assert.equal(wideSoft.edgeSoftnessPct, 100);
  assert.equal(wideSoft.edgeTrimPx, 20);

  const narrowDims = computeUnifiedShineBeamDimensions(200, 200, narrowSharp);
  const wideDims = computeUnifiedShineBeamDimensions(200, 200, wideSoft);
  assert.ok(wideDims.primaryWidth > narrowDims.primaryWidth);
  assert.ok(wideDims.beamW > narrowDims.beamW);
});

test('composeDecomposedSvgaMovie aligns matte-masked & clipPath asset shine immediately after base sprite without shining matte definitions', () => {
  const mkCropPng = (r: number, g: number, b: number) => {
    const buf = new Uint8Array(8 * 8 * 4);
    for (let i = 0; i < buf.length; i += 4) {
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
      buf[i + 3] = 220;
    }
    return new Uint8Array((UPNG as any).encode([buf.buffer], 8, 8, 64));
  };
  const shineCrop = mkCropPng(255, 230, 120);

  const primaryMovie = {
    w: 200,
    h: 200,
    fps: 24,
    n: 2,
    im: {
      'mask.matte': mkCropPng(255, 255, 255),
      gem_masked: mkCropPng(80, 160, 255),
      ribbon_clip: mkCropPng(255, 90, 120),
    },
    sp: [
      {
        key: 'mask.matte',
        fr: [
          { a: 1, x: 0, y: 0, w: 100, h: 100, t: [1, 0, 0, 1, 50, 40] },
          { a: 1, x: 0, y: 0, w: 100, h: 100, t: [1, 0, 0, 1, 50, 40] },
        ],
      },
      {
        key: 'gem_masked',
        mk: 'mask.matte',
        fr: [
          { a: 1, x: 0, y: 0, w: 100, h: 100, t: [1, 0, 0, 1, 50, 40], clipPath: 'M 10 20 L 90 80 Z' },
          { a: 0, x: 0, y: 0, w: 100, h: 100, t: [1, 0, 0, 1, 50, 40] },
        ],
      },
      {
        key: 'ribbon_clip',
        fr: [
          { a: 1, x: 10, y: 20, w: 80, h: 40, t: [1, 0, 0, 1, 0, 0], clipPath: 'M 20 30 L 60 50 Z' },
          { a: 1, x: 10, y: 20, w: 80, h: 40, t: [1, 0, 0, 1, 0, 0], clipPath: 'M 20 30 L 60 50 Z' },
        ],
      },
    ],
  };

  const state: ProjectComposerState = {
    primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
    activeTargetId: 'primary',
    directDragEnabled: true,
    overlays: [],
  };

  const composed = composeDecomposedSvgaMovie(primaryMovie, state, {
    targetW: 200,
    targetH: 200,
    targetFps: 24,
    assetShineCroppedFrames: new Map([
      // Even if a caller mistakenly passed matte key, matte definition sprite must not get a shine sprite
      ['mask.matte', [{ pngBytes: shineCrop, x: 0, y: 0, w: 8, h: 8, sourceW: 100, sourceH: 100 }, null]],
      ['gem_masked', [{ pngBytes: shineCrop, x: 10, y: 20, w: 8, h: 8, sourceW: 100, sourceH: 100 }, null]],
      ['ribbon_clip', [{ pngBytes: shineCrop, x: 4, y: 8, w: 8, h: 8, sourceW: 40, sourceH: 20 }, null]],
    ]),
  });

  // Matte definition sprite must never get asset_shine_mask.matte*
  assert.equal(
    composed.sp.some((s: any) => String(s.key).startsWith('asset_shine_mask.matte')),
    false
  );

  // gem_masked shine must sit immediately after gem_masked and preserve mk: 'mask.matte'
  const gemIdx = composed.sp.findIndex((s: any) => s.key === 'gem_masked');
  const gemShineIdx = composed.sp.findIndex((s: any) => String(s.key).startsWith('asset_shine_gem_masked'));
  assert.ok(gemIdx >= 0 && gemShineIdx === gemIdx + 1);
  const gemShineSp = composed.sp[gemShineIdx];
  assert.equal(gemShineSp.mk, 'mask.matte');
  // Cropped at (10,20) inside (100x100) placed at t=[1,0,0,1,50,40] -> final translation (60, 60)
  assert.ok(Math.abs(gemShineSp.fr[0].t[4] - 60) < 1e-4);
  assert.ok(Math.abs(gemShineSp.fr[0].t[5] - 60) < 1e-4);
  // M 10 20 -> translated back by (-10, -20) => M 0 0
  assert.ok(String(gemShineSp.fr[0].clipPath || '').startsWith('M 0 0 '));

  // ribbon_clip has fr=(x:10,y:20,w:80,h:40) vs source=(40,20) => fw/aw=2, fh/ah=2
  const ribbonIdx = composed.sp.findIndex((s: any) => s.key === 'ribbon_clip');
  const ribbonShineIdx = composed.sp.findIndex((s: any) => String(s.key).startsWith('asset_shine_ribbon_clip'));
  assert.ok(ribbonIdx >= 0 && ribbonShineIdx === ribbonIdx + 1);
  const ribbonShineSp = composed.sp[ribbonShineIdx];
  assert.ok(Math.abs(ribbonShineSp.fr[0].t[0] - 2) < 1e-4);
  assert.ok(Math.abs(ribbonShineSp.fr[0].t[3] - 2) < 1e-4);
  // tx = 10 + 2*4 = 18, ty = 20 + 2*8 = 36
  assert.ok(Math.abs(ribbonShineSp.fr[0].t[4] - 18) < 1e-4);
  assert.ok(Math.abs(ribbonShineSp.fr[0].t[5] - 36) < 1e-4);
  // clipPath M 20 30 -> (20 - 18)/2 = 1, (30 - 36)/2 = -3
  assert.ok(String(ribbonShineSp.fr[0].clipPath || '').includes('M 1 -3 '));
});

test('computeComposedMovieTotalFrames keeps multi-frame primary duration and expands static primary for overlays/shine', () => {
  // Multi-frame primary always keeps its exact duration
  assert.equal(
    computeComposedMovieTotalFrames({
      primaryFramesCount: 40,
      hasAnyStaticShine: true,
      overlayTotalFramesList: [80],
    }),
    40
  );

  // Static 1-frame primary expands to fit animated shine (>= 36) or longer animated overlays
  assert.equal(
    computeComposedMovieTotalFrames({
      primaryFramesCount: 1,
      primaryShineSpec: {
        targetW: 200,
        targetH: 200,
        beamW: 120,
        beamH: 200,
        beamPngBytes: new Uint8Array([1, 2, 3]),
        totalShineFrames: 48,
        config: { ...DEFAULT_LAYER_SHINE_CONFIG, enabled: true },
      },
    }),
    48
  );

  assert.equal(
    computeComposedMovieTotalFrames({
      primaryFramesCount: 1,
      hasAnyStaticShine: true,
      overlayTotalFramesList: [60],
    }),
    60
  );
});

test('extractStandaloneShineOnlySvgaMovie preserves Z-order across buckets/direct pairs and avoids prefix key collisions', () => {
  const mkCropPng = (r: number, g: number, b: number) => {
    const buf = new Uint8Array(4 * 4 * 4);
    for (let i = 0; i < buf.length; i += 4) {
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
      buf[i + 3] = 200;
    }
    return new Uint8Array((UPNG as any).encode([buf.buffer], 4, 4, 64));
  };
  const beamImg = mkCropPng(255, 255, 200);
  const matteImgA = mkCropPng(100, 120, 255);
  const matteImgB = mkCropPng(255, 100, 120);
  const mkFr = (activeIdx: number[], total: number) =>
    Array.from({ length: total }, (_, i) => ({
      a: activeIdx.includes(i) ? 1 : 0,
      x: 0,
      y: 0,
      w: 40,
      h: 40,
      t: [1, 0, 0, 1, 0, 0],
    }));

  const mockComposed = {
    w: 200,
    h: 200,
    fps: 24,
    n: 4,
    im: {
      'mA.matte': matteImgA,
      'mB.matte': matteImgB,
      asset_shine_img_1: beamImg,
      asset_shine_img_1_glow: beamImg,
      wm1_sh: beamImg,
      wm10_sh: beamImg,
    },
    sp: [
      // Pair 1 (mergeable: <= 2 active frames of 4)
      { key: 'mA.matte', fr: mkFr([0], 4) },
      { key: 'asset_shine_img_1', mk: 'mA.matte', fr: mkFr([0], 4) },
      // Pair 2 (direct: 3 active frames > 50% of 4, sits in the middle!)
      { key: 'mB.matte', fr: mkFr([0, 1, 2], 4) },
      { key: 'asset_shine_img_1_glow', mk: 'mB.matte', fr: mkFr([0, 1, 2], 4) },
      // Pair 3 (watermark direct)
      { key: 'wm1_sh', fr: mkFr([0, 1, 2], 4) },
      { key: 'wm10_sh', fr: mkFr([0, 1, 2], 4) },
    ],
  };

  // Z-order across all targets: img_1 (bucket) BEFORE img_1_glow (direct) BEFORE wm1_sh
  const allStandalone = extractStandaloneShineOnlySvgaMovie(mockComposed, { targetKind: 'all' });
  const keys = allStandalone.sp.map((s: any) => s.key);
  assert.ok(keys.indexOf('asset_shine_img_1') < keys.indexOf('asset_shine_img_1_glow'));
  assert.ok(keys.indexOf('asset_shine_img_1_glow') < keys.indexOf('wm1_sh'));

  // Exact prefix isolation: targeting 'img_1' must NOT include 'asset_shine_img_1_glow'
  const onlyImg1 = extractStandaloneShineOnlySvgaMovie(mockComposed, {
    targetKind: 'asset',
    targetId: 'img_1',
  });
  assert.deepEqual(
    onlyImg1.sp.filter((s: any) => String(s.key).startsWith('asset_shine_')).map((s: any) => s.key),
    ['asset_shine_img_1']
  );

  // Exact prefix isolation: targeting watermark 'wm1' must NOT include 'wm10'
  const onlyWm1 = extractStandaloneShineOnlySvgaMovie(mockComposed, {
    targetKind: 'watermark',
    targetId: 'wm1',
  });
  assert.deepEqual(onlyWm1.sp.map((s: any) => s.key), ['wm1_sh']);
});

test('computeTrimmedFeatheredMaskRgba performs smooth isotropic edge trimming, softness feathering, and halo suppression', () => {
  const W = 80;
  const H = 80;
  const cx = 40;
  const cy = 40;
  const radius = 28;
  const srcRgba = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const dist = Math.hypot(x - cx, y - cy);
      let a = 0;
      if (dist <= radius - 2) {
        a = 255;
      } else if (dist <= radius + 2) {
        // Soft anti-aliased outer glow halo around the perimeter
        a = Math.round(((radius + 2 - dist) / 4) * 180);
      }
      srcRgba[idx] = 100;
      srcRgba[idx + 1] = 200;
      srcRgba[idx + 2] = 255;
      srcRgba[idx + 3] = Math.max(0, Math.min(255, a));
    }
  }

  // 1) Inward trim pulls boundary inward isotropically while keeping interior center opaque
  const trimmed = computeTrimmedFeatheredMaskRgba(srcRgba, W, H, 6, 75);
  assert.equal(trimmed[(cy * W + cx) * 4 + 3], 255, 'Center remains full alpha');
  assert.equal(trimmed[(cy * W + cx) * 4], 255, 'Output matte RGB is pure white');
  // Outer pixels within <= 6px of boundary must be trimmed to 0 both on axis and diagonal
  assert.equal(trimmed[(cy * W + (cx + radius - 3)) * 4 + 3], 0, 'Axis rim trimmed cleanly');
  const diagRimOffset = Math.round((radius - 3) / Math.SQRT2);
  assert.equal(trimmed[((cy + diagRimOffset) * W + (cx + diagRimOffset)) * 4 + 3], 0, 'Diagonal rim trimmed isotropically');

  // 2) Edge softness slider strictly controls perimeter feather transition width on silhouette edges
  const sharpRgba = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const dist = Math.hypot(x - cx, y - cy);
      sharpRgba[idx] = 255;
      sharpRgba[idx + 1] = 255;
      sharpRgba[idx + 2] = 255;
      sharpRgba[idx + 3] = dist <= radius ? 255 : 0;
    }
  }
  const crispEdge = computeTrimmedFeatheredMaskRgba(sharpRgba, W, H, 0, 0);
  const softEdge = computeTrimmedFeatheredMaskRgba(sharpRgba, W, H, 0, 100);
  let crispSemiCount = 0;
  let softSemiCount = 0;
  for (let i = 3; i < sharpRgba.length; i += 4) {
    if (crispEdge[i] > 5 && crispEdge[i] < 245) crispSemiCount++;
    if (softEdge[i] > 5 && softEdge[i] < 245) softSemiCount++;
  }
  assert.ok(softSemiCount > crispSemiCount, '100% edge softness creates wider smooth perimeter transition than 0%');

  // 3) Outer semi-transparent glow halo (origA ~ 90 at rim) is suppressed below original alpha
  const softHaloOut = computeTrimmedFeatheredMaskRgba(srcRgba, W, H, 0, 100);
  const haloX = cx + radius + 1;
  const origHaloA = srcRgba[(cy * W + haloX) * 4 + 3];
  const outHaloA = softHaloOut[(cy * W + haloX) * 4 + 3];
  assert.ok(origHaloA > 20 && outHaloA < origHaloA * 0.5, 'Semi-transparent outer glow crust is suppressed');
});

test('computeShineSweepProgress aligns continuous & pulse sweeps seamlessly to multi-frame end of duration', () => {
  const continuousCfg = {
    ...DEFAULT_LAYER_SHINE_CONFIG,
    enabled: true,
    frequency: 'continuous' as const,
    speed: 1.3,
    edgeSoftnessPct: 75,
  };
  const endFrame = computeShineSweepProgress(39, 40, continuousCfg);
  assert.equal(endFrame.active, false, 'Continuous sweep finishes cleanly before end-of-duration frame 39/40');
  assert.equal(endFrame.envelope, 0);

  // Mid-sweep envelope peaks smoothly > 0.7 and enters/exits cleanly from/to near 0
  let peakEnv = 0;
  for (let f = 0; f < 40; f++) {
    const res = computeShineSweepProgress(f, 40, continuousCfg);
    if (res.envelope > peakEnv) peakEnv = res.envelope;
  }
  assert.ok(peakEnv > 0.85, 'Continuous sweep reaches full smooth peak mid-duration');

  const pulseCfg = {
    ...DEFAULT_LAYER_SHINE_CONFIG,
    enabled: true,
    frequency: 'pulse' as const,
    speed: 1.3,
  };
  const pulseEnd = computeShineSweepProgress(39, 40, pulseCfg);
  assert.equal(pulseEnd.active, false, 'Pulse sweep also finishes cleanly before end-of-duration frame');
  assert.equal(pulseEnd.envelope, 0);
});

test('doubleBeam unified beam dimensions are strictly mirror-symmetric (start equals end) and buildAutoProShineConfig calibrates per project size', () => {
  const symDims = computeUnifiedShineBeamDimensions(450, 450, {
    ...DEFAULT_LAYER_SHINE_CONFIG,
    enabled: true,
    doubleBeam: true,
    widthPct: 34,
  });
  assert.equal(symDims.glintOffset, 0, 'No asymmetric trailing offset behind the beam');
  assert.ok(Math.abs(symDims.uMin + symDims.uMax) < 1e-6, 'Leading & trailing bounds are exact mirror images');
  assert.ok(Math.abs(symDims.cxLocal - symDims.beamW / 2) < 1, 'Beam center aligns cleanly at midpoint');

  const smallPro = buildAutoProShineConfig(
    { preset: 'cyan', color: '#38bdf8' },
    { width: 140, height: 140, totalFrames: 24, fps: 24 }
  );
  assert.equal(smallPro.enabled, true);
  assert.equal(smallPro.preset, 'cyan');
  assert.equal(smallPro.edgeSoftnessPct, 88);
  assert.equal(smallPro.edgeTrimPx, 1.0);
  assert.equal(smallPro.frequency, 'continuous');

  const medPro = buildAutoProShineConfig(
    { preset: 'gold' },
    { width: 450, height: 450, totalFrames: 40, fps: 20 }
  );
  assert.equal(medPro.edgeTrimPx, 2.0);
  assert.equal(medPro.widthPct, 34);
  assert.equal(medPro.intensity, 78);
});











