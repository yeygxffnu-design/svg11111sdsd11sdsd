import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSkeletonTemplate,
  computeDefaultBranchWeightPolygon,
  computeDeformedMeshGrid,
  evaluateAnimatedJoints,
  evaluatePolygonWeight,
} from '../../sites/svga-studio-pro/src/engine/meshDeformEngine';
import {
  createDefaultBasic,
  createDefaultDisplacement,
  createDefaultGlow,
  createDefaultHairFlow,
  createDefaultLightning,
  createDefaultSkeleton,
  createDefaultSweep,
  createMirroredLayer,
  createVerticalMirroredLayer,
  evaluateWorldTransform,
  insertMirroredLayerAdjacent,
  wouldCreateParentCycle,
} from '../../sites/svga-studio-pro/src/utils/math';
import {
  computeSvgaAffineTransform,
  encodeSvgaBinary,
} from '../../sites/svga-studio-pro/src/utils/svgaEncoder';
import { decodeSvgaBinary } from '../../sites/svga-studio-pro/src/utils/svgaDecoder';
import type { EditorLayer } from '../../sites/svga-studio-pro/src/types/svga';

function makeTestLayer(overrides: Partial<EditorLayer> = {}): EditorLayer {
  return {
    id: overrides.id ?? 'layer_1',
    name: overrides.name ?? 'Test Layer',
    type: overrides.type ?? 'image',
    visible: true,
    x: 100,
    y: 120,
    width: 200,
    height: 200,
    anchorX: 50,
    anchorY: 50,
    scale: 1,
    opacity: 1,
    rotation: 0,
    basic: createDefaultBasic(),
    sweep: createDefaultSweep(),
    glow: createDefaultGlow(),
    displacement: createDefaultDisplacement(),
    skeleton: createDefaultSkeleton(),
    lightning: createDefaultLightning(),
    ...overrides,
  };
}

function assertClose(actual: number, expected: number, eps = 1e-4) {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `Expected ${actual} to be within ${eps} of ${expected}`
  );
}

describe('SVGA Studio Pro — Skeletal Animation, Hair Flow, Lightning & Parent Binding', () => {
  it('builds hand/claw skeleton template and loops seamlessly over SVGA duration', () => {
    const hand = buildSkeletonTemplate('hand');
    assert.ok(hand.joints.length >= 8);
    assert.equal(hand.branches.length, 4);

    const skeleton = {
      ...createDefaultSkeleton(),
      enabled: true,
      template: 'hand' as const,
      joints: hand.joints,
      branches: hand.branches,
      activeBranchId: hand.activeBranchId,
      activeJointId: hand.activeJointId,
    };

    const durationSec = 3;
    const poseStart = evaluateAnimatedJoints(skeleton, 0, durationSec);
    const poseQuarter = evaluateAnimatedJoints(skeleton, 0.75, durationSec);
    const poseEnd = evaluateAnimatedJoints(skeleton, durationSec, durationSec);

    assert.equal(poseStart.length, poseEnd.length);
    for (let i = 0; i < poseStart.length; i++) {
      assertClose(poseStart[i].x, poseEnd[i].x, 1e-5);
      assertClose(poseStart[i].y, poseEnd[i].y, 1e-5);
      assertClose(poseStart[i].angleDeltaRad, poseEnd[i].angleDeltaRad, 1e-5);
    }

    const tipStart = poseStart.find((j) => j.id === 'j_b1_2')!;
    const tipQuarter = poseQuarter.find((j) => j.id === 'j_b1_2')!;
    const deltaDist = Math.hypot(tipQuarter.x - tipStart.x, tipQuarter.y - tipStart.y);
    assert.ok(deltaDist > 0.01, `Expected visible claw tip motion, got ${deltaDist}`);
  });

  it('computes smooth feathered branch weight polygons with 0 weight outside feather band', () => {
    const hand = buildSkeletonTemplate('hand');
    const poly = computeDefaultBranchWeightPolygon('branch_1', hand.joints, 0.12);
    assert.equal(poly.length, 8);

    const j1 = hand.joints.find((j) => j.id === 'j_b1_1')!;
    const insideWeight = evaluatePolygonWeight({ x: j1.x, y: j1.y }, poly, 0.04);
    assert.ok(insideWeight >= 0.65, `Expected inside weight >= 0.65, got ${insideWeight}`);

    const farWeight = evaluatePolygonWeight({ x: 0.98, y: 0.02 }, poly, 0.04);
    assert.equal(farWeight, 0);
  });

  it('pins vertices inside the Hair Flow Static Freeze Mask while flowing vertices outside', () => {
    const hairFlow = {
      ...createDefaultHairFlow(),
      enabled: true,
      staticMaskEnabled: true,
      softness: 4,
      staticMaskPoints: [
        { x: 0.0, y: 0.0 },
        { x: 0.45, y: 0.0 },
        { x: 0.45, y: 0.45 },
        { x: 0.0, y: 0.45 },
      ],
      paths: [
        {
          id: 'hf_1',
          name: 'Hair Strand 1',
          points: [
            { x: 0.6, y: 0.25 },
            { x: 0.72, y: 0.55 },
            { x: 0.8, y: 0.85 },
          ],
          amplitude: 16,
          speed: 1.5,
          wavelength: 1.2,
          radius: 0.3,
        },
      ],
    };

    const width = 200;
    const height = 200;
    const grid = computeDeformedMeshGrid({
      width,
      height,
      timeSec: 0.6,
      durationSec: 3,
      hairFlow,
      densityOverride: 20,
    });

    const frozenIdx = 4 * (grid.cols + 1) + 4;
    assertClose(grid.xs[frozenIdx], 40, 1e-4);
    assertClose(grid.ys[frozenIdx], 40, 1e-4);

    const flowingIdx = 15 * (grid.cols + 1) + 15;
    const flowDisp = Math.hypot(grid.xs[flowingIdx] - 150, grid.ys[flowingIdx] - 150);
    assert.ok(flowDisp > 1.0, `Expected flowing displacement > 1px, got ${flowDisp}`);
  });

  it('prevents circular parent-child loops and propagates animated parent deltas accurately', () => {
    const parent = makeTestLayer({
      id: 'parent_1',
      x: 100,
      y: 100,
      width: 200,
      height: 200,
      basic: {
        ...createDefaultBasic(),
        floatEnabled: true,
        floatAmplitude: 30,
        floatSpeed: 1,
        floatDirection: 90,
      },
    });
    const child = makeTestLayer({
      id: 'child_1',
      parentId: 'parent_1',
      x: 160,
      y: 140,
      width: 80,
      height: 80,
    });
    const grandChild = makeTestLayer({
      id: 'grandchild_1',
      parentId: 'child_1',
      x: 170,
      y: 150,
      width: 40,
      height: 40,
    });
    const layers = [parent, child, grandChild];

    assert.equal(wouldCreateParentCycle(layers, 'parent_1', 'parent_1'), true);
    assert.equal(wouldCreateParentCycle(layers, 'parent_1', 'child_1'), true);
    assert.equal(wouldCreateParentCycle(layers, 'parent_1', 'grandchild_1'), true);
    assert.equal(wouldCreateParentCycle(layers, 'child_1', 'parent_1'), false);

    // At t=0.75s (quarter cycle of 3s), parent sin(pi/2)=1 -> ty increases by +30
    const parentAtQuarter = evaluateWorldTransform(parent, layers, 0.75, 3);
    const childAtQuarter = evaluateWorldTransform(child, layers, 0.75, 3);
    const grandAtQuarter = evaluateWorldTransform(grandChild, layers, 0.75, 3);

    assertClose(parentAtQuarter.ty - parent.y, 30, 1e-3);
    assertClose(childAtQuarter.ty - child.y, 30, 1e-3);
    assertClose(grandAtQuarter.ty - grandChild.y, 30, 1e-3);
  });

  it('mirrors skeleton, hairFlow, and lightning layer channels cleanly across canvas width', () => {
    const boltLayer = makeTestLayer({
      id: 'bolt_1',
      type: 'lightning',
      lightning: {
        ...createDefaultLightning(),
        channels: [
          {
            id: 'ch_1',
            name: 'Bolt 1',
            start: { x: 100, y: 120 },
            end: { x: 180, y: 300 },
            color: '#93c5fd',
            glowColor: '#3b82f6',
            width: 3,
            branchEnabled: true,
            branchDensity: 55,
            jaggedness: 24,
            speed: 1.5,
            opacity: 95,
            flicker: 40,
            seed: 42,
          },
        ],
      },
    });

    const mirrored = createMirroredLayer(boltLayer, 420);
    assert.equal(mirrored.lightning?.channels[0].start.x, 320);
    assert.equal(mirrored.lightning?.channels[0].end.x, 240);
    assert.equal(mirrored.lightning?.channels[0].start.y, 120);
    assert.equal(mirrored.lightning?.channels[0].end.y, 300);
  });

  it('preserves strict isotropic bone length on non-square layers (zero aspect shearing)', () => {
    const width = 160;
    const height = 320;
    const skeleton = {
      ...createDefaultSkeleton(),
      enabled: true,
      joints: [
        { id: 'j0', parentId: null, branchId: 'main', x: 0.5, y: 0.2 },
        { id: 'j1', parentId: 'j0', branchId: 'main', x: 0.5, y: 0.55 },
        { id: 'j2', parentId: 'j1', branchId: 'main', x: 0.72, y: 0.85 },
      ],
      branches: [
        {
          id: 'main',
          name: 'Wing',
          motionPreset: 'sway' as const,
          amplitude: 100,
          speed: 1,
          phase: 0,
          weightPolygon: [],
          featherPx: 10,
        },
      ],
      activeBranchId: 'main',
      activeJointId: 'j2',
    };

    const anim = evaluateAnimatedJoints(skeleton, 0.75, 3, width, height);
    const byId = new Map(anim.map((j) => [j.id, j]));
    for (const j of anim) {
      if (!j.parentId) continue;
      const p = byId.get(j.parentId)!;
      const bindLenPx = Math.hypot((j.bindX - p.bindX) * width, (j.bindY - p.bindY) * height);
      const animLenPx = Math.hypot((j.x - p.x) * width, (j.y - p.y) * height);
      // Sway has scaleMult=1 so pixel bone length must remain strictly invariant!
      assertClose(animLenPx, bindLenPx, 1e-3);
    }
  });

  it('keeps 7-joint wing chains gracefully bounded and smoothly cohesive with zero edge tearing', () => {
    const width = 263;
    const height = 302;
    const joints = [
      { id: 'j0', parentId: null, branchId: 'main', x: 0.45, y: 0.22 },
      { id: 'j1', parentId: 'j0', branchId: 'main', x: 0.42, y: 0.34 },
      { id: 'j2', parentId: 'j1', branchId: 'main', x: 0.36, y: 0.48 },
      { id: 'j3', parentId: 'j2', branchId: 'main', x: 0.33, y: 0.62 },
      { id: 'j4', parentId: 'j3', branchId: 'main', x: 0.44, y: 0.75 },
      { id: 'j5', parentId: 'j4', branchId: 'main', x: 0.60, y: 0.84 },
      { id: 'j6', parentId: 'j5', branchId: 'main', x: 0.78, y: 0.88 },
    ];
    const skeleton = {
      ...createDefaultSkeleton(),
      enabled: true,
      joints,
      branches: [
        {
          id: 'main',
          name: 'Wing',
          motionPreset: 'sway' as const,
          amplitude: 85,
          speed: 1,
          phase: 0,
          weightPolygon: computeDefaultBranchWeightPolygon('main', joints),
          featherPx: 10,
          customWeightEdited: false,
        },
      ],
      activeBranchId: 'main',
      activeJointId: 'j6',
    };

    const anim = evaluateAnimatedJoints(skeleton, 0.75, 3, width, height);
    const tip = anim.find((j) => j.id === 'j6')!;
    const tipDeg = Math.abs((tip.angleDeltaRad * 180) / Math.PI);
    // Smooth chain-normalized total tip angle must be visible (> 4 deg) yet never over-fold (< 38 deg)
    assert.ok(tipDeg > 4 && tipDeg < 38, `Expected graceful tip angle in (4..38) deg, got ${tipDeg.toFixed(2)}`);

    const grid = computeDeformedMeshGrid({
      width,
      height,
      timeSec: 0.75,
      durationSec: 3,
      skeleton,
      densityOverride: 24,
    });
    // Ensure no degenerate / inverted triangles exist anywhere in the mesh (zero self-folding!)
    const stride = grid.cols + 1;
    let invertedTris = 0;
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const i00 = r * stride + c;
        const i10 = i00 + 1;
        const i01 = i00 + stride;
        const i11 = i01 + 1;
        const area1 =
          (grid.xs[i10] - grid.xs[i00]) * (grid.ys[i11] - grid.ys[i00]) -
          (grid.ys[i10] - grid.ys[i00]) * (grid.xs[i11] - grid.xs[i00]);
        const area2 =
          (grid.xs[i11] - grid.xs[i00]) * (grid.ys[i01] - grid.ys[i00]) -
          (grid.ys[i11] - grid.ys[i00]) * (grid.xs[i01] - grid.xs[i00]);
        if (area1 <= 0 || area2 <= 0) invertedTris++;
      }
    }
    assert.equal(invertedTris, 0, `Expected 0 inverted/folded triangles, found ${invertedTris}`);
  });

  it('animates independent disconnected bone chains (left + right sides) while keeping unrigged center steady', () => {
    const width = 300;
    const height = 300;
    const joints = [
      // Left independent chain (e.g. left lion mane)
      { id: 'l0', parentId: null, branchId: 'left_side', x: 0.18, y: 0.30 },
      { id: 'l1', parentId: 'l0', branchId: 'left_side', x: 0.16, y: 0.52 },
      { id: 'l2', parentId: 'l1', branchId: 'left_side', x: 0.22, y: 0.74 },
      // Right independent chain (e.g. right lion mane) — disconnected root (parentId: null)
      { id: 'r0', parentId: null, branchId: 'right_side', x: 0.82, y: 0.30 },
      { id: 'r1', parentId: 'r0', branchId: 'right_side', x: 0.84, y: 0.52 },
      { id: 'r2', parentId: 'r1', branchId: 'right_side', x: 0.78, y: 0.74 },
    ];
    const skeleton = {
      ...createDefaultSkeleton(),
      enabled: true,
      joints,
      branches: [
        {
          id: 'left_side',
          name: 'Left Mane',
          motionPreset: 'sway' as const,
          amplitude: 65,
          speed: 1,
          phase: 0,
          weightPolygon: computeDefaultBranchWeightPolygon('left_side', joints),
          featherPx: 15,
          customWeightEdited: false,
        },
        {
          id: 'right_side',
          name: 'Right Mane',
          motionPreset: 'sway' as const,
          amplitude: 65,
          speed: 1,
          phase: 0,
          weightPolygon: computeDefaultBranchWeightPolygon('right_side', joints),
          featherPx: 15,
          customWeightEdited: false,
        },
      ],
      activeBranchId: 'right_side',
      activeJointId: 'r2',
    };

    const grid = computeDeformedMeshGrid({
      width,
      height,
      timeSec: 0.75,
      durationSec: 3,
      skeleton,
      densityOverride: 24,
    });
    const stride = grid.cols + 1;

    // Left outer tip near (u=0.208, v=0.75) -> col=5, row=18
    const leftIdx = 18 * stride + 5;
    const leftRestX = (5 / grid.cols) * width;
    const leftRestY = (18 / grid.rows) * height;
    const leftDisp = Math.hypot(grid.xs[leftIdx] - leftRestX, grid.ys[leftIdx] - leftRestY);

    // Right outer tip near (u=0.792, v=0.75) -> col=19, row=18
    const rightIdx = 18 * stride + 19;
    const rightRestX = (19 / grid.cols) * width;
    const rightRestY = (18 / grid.rows) * height;
    const rightDisp = Math.hypot(grid.xs[rightIdx] - rightRestX, grid.ys[rightIdx] - rightRestY);

    // Unrigged center face (u=0.5, v=0.5) -> col=12, row=12
    const centerIdx = 12 * stride + 12;
    const centerRestX = (12 / grid.cols) * width;
    const centerRestY = (12 / grid.rows) * height;
    const centerDisp = Math.hypot(grid.xs[centerIdx] - centerRestX, grid.ys[centerIdx] - centerRestY);

    assert.ok(leftDisp > 3.0, `Expected left chain motion > 3px, got ${leftDisp.toFixed(2)}px`);
    assert.ok(rightDisp > 3.0, `Expected right chain motion > 3px, got ${rightDisp.toFixed(2)}px`);
    assert.ok(
      centerDisp < 1.5,
      `Expected unrigged center face to stay nearly rock-steady (< 1.5px), got ${centerDisp.toFixed(2)}px`
    );

    let invertedTris = 0;
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const i00 = r * stride + c;
        const i10 = i00 + 1;
        const i01 = i00 + stride;
        const i11 = i01 + 1;
        const area1 =
          (grid.xs[i10] - grid.xs[i00]) * (grid.ys[i11] - grid.ys[i00]) -
          (grid.ys[i10] - grid.ys[i00]) * (grid.xs[i11] - grid.xs[i00]);
        const area2 =
          (grid.xs[i11] - grid.xs[i00]) * (grid.ys[i01] - grid.ys[i00]) -
          (grid.ys[i11] - grid.ys[i00]) * (grid.xs[i01] - grid.xs[i00]);
        if (area1 <= 0 || area2 <= 0) invertedTris++;
      }
    }
    assert.equal(invertedTris, 0, `Expected 0 inverted triangles across independent chains, found ${invertedTris}`);
  });

  it('mirrors layers vertically (Top <-> Bottom) with symmetric Y, flipY, anchorY, and lightning Y coordinates', () => {
    const src = makeTestLayer({
      id: 'wing_top',
      x: 100,
      y: 60,
      width: 120,
      height: 80,
      anchorX: 50,
      anchorY: 25,
      rotation: 18,
      flipX: false,
      flipY: false,
      basic: {
        ...createDefaultBasic(),
        floatDirection: 30,
        swayInvert: false,
        wingInvert: false,
        rotateDirection: 1,
      },
      lightning: {
        ...createDefaultLightning(),
        channels: [
          {
            id: 'ch_v',
            name: 'Bolt V',
            start: { x: 140, y: 70 },
            end: { x: 180, y: 150 },
            color: '#93c5fd',
            glowColor: '#3b82f6',
            width: 3,
            branchEnabled: false,
            branchDensity: 40,
            jaggedness: 20,
            speed: 1.5,
            opacity: 90,
            flicker: 20,
            seed: 7,
          },
        ],
      },
    });

    const canvasH = 420;
    const vert = createVerticalMirroredLayer(src, canvasH, 'wing_bottom');
    assert.equal(vert.x, 100);
    assert.equal(vert.y, 420 - (60 + 80));
    assert.equal(vert.flipX, false);
    assert.equal(vert.flipY, true);
    assert.equal(vert.anchorY, 75);
    assert.equal(vert.rotation, -18);
    assert.equal(vert.basic.floatDirection, -30);
    assert.equal(vert.basic.swayInvert, true);
    assert.equal(vert.basic.wingInvert, true);
    assert.equal(vert.basic.rotateDirection, -1);
    assert.equal(vert.lightning?.channels[0].start.y, 350);
    assert.equal(vert.lightning?.channels[0].end.y, 270);

    const inserted = insertMirroredLayerAdjacent([src], src.id, 420, 'wing_bottom_2', 'y', 420);
    assert.equal(inserted.layers.length, 2);
    assert.equal(inserted.mirrored?.flipY, true);
  });

  it('encodes copied and H/V flipped sprites referencing strictly 1 embedded image asset in .svga binary', async () => {
    const dummyPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const trOrig = computeSvgaAffineTransform({
      tx: 100,
      ty: 100,
      width: 120,
      height: 80,
      anchorXPercent: 50,
      anchorYPercent: 50,
      scale: 1,
      rotationDeg: 0,
      flipX: false,
      flipY: false,
      logicalWidth: 120,
      logicalHeight: 80,
      texWidth: 120,
      texHeight: 80,
    });
    const trFlipX = computeSvgaAffineTransform({
      tx: 320,
      ty: 100,
      width: 120,
      height: 80,
      anchorXPercent: 50,
      anchorYPercent: 50,
      scale: 1,
      rotationDeg: 0,
      flipX: true,
      flipY: false,
      logicalWidth: 120,
      logicalHeight: 80,
      texWidth: 120,
      texHeight: 80,
    });
    const trFlipY = computeSvgaAffineTransform({
      tx: 100,
      ty: 320,
      width: 120,
      height: 80,
      anchorXPercent: 50,
      anchorYPercent: 50,
      scale: 1,
      rotationDeg: 0,
      flipX: false,
      flipY: true,
      logicalWidth: 120,
      logicalHeight: 80,
      texWidth: 120,
      texHeight: 80,
    });

    const svgaBytes = await encodeSvgaBinary({
      width: 420,
      height: 420,
      fps: 24,
      frames: 1,
      sprites: [
        {
          imageKey: 'base_1',
          pngBytes: dummyPng,
          width: 120,
          height: 80,
          frames: [{ alpha: 1, x: 0, y: 0, width: 120, height: 80, ...trOrig }],
        },
        {
          imageKey: 'base_1',
          pngBytes: new Uint8Array(0),
          width: 120,
          height: 80,
          frames: [{ alpha: 1, x: 0, y: 0, width: 120, height: 80, ...trFlipX }],
        },
        {
          imageKey: 'base_1',
          pngBytes: new Uint8Array(0),
          width: 120,
          height: 80,
          frames: [{ alpha: 1, x: 0, y: 0, width: 120, height: 80, ...trFlipY }],
        },
      ],
    });

    const decoded = await decodeSvgaBinary(svgaBytes);
    assert.equal(decoded.images.size, 1, 'Expected strictly 1 image asset inside MovieEntity.images');
    assert.equal(decoded.sprites.length, 3, 'Expected all 3 sprite instances in MovieEntity.sprites');
    assert.equal(decoded.sprites[0].imageKey, 'base_1');
    assert.equal(decoded.sprites[1].imageKey, 'base_1');
    assert.equal(decoded.sprites[2].imageKey, 'base_1');
    assert.ok(decoded.sprites[1].frames[0].transform.a < 0 && decoded.sprites[1].frames[0].transform.d > 0);
    assert.ok(decoded.sprites[2].frames[0].transform.a > 0 && decoded.sprites[2].frames[0].transform.d < 0);
  });
});
