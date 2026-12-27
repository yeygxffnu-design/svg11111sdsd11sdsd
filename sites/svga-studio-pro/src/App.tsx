import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActivityLogEntry,
  CanvasBgMode,
  CanvasToolMode,
  CopiedEffectBundle,
  EditorLayer,
  EffectTab,
  ExportQualityMode,
  HairFlowPath,
  LightningChannel,
  Locale,
  MotionRegionPart,
  Point2D,
  ProjectConfig,
  SequenceLibraryItem,
  SkeletonBranch,
  SkeletonJoint,
  SvgaExportSummary,
} from './types/svga';
import { getGeneratedArtBundle } from './utils/artworkGenerator';
import {
  buildFigmaCleanPreset,
  buildShowcasePreset,
  CONFIG_STORAGE_KEY,
} from './utils/presets';
import {
  applyEffectBundle,
  createDefaultBasic,
  createDefaultDisplacement,
  createDefaultGlow,
  createDefaultHairFlow,
  createDefaultLightning,
  createDefaultParticle,
  createDefaultSkeleton,
  createDefaultSweep,
  createDefaultTyndallLight,
  extractEffectBundle,
  getTimestamp,
  insertDuplicatedLayerAdjacent,
  insertMirroredLayerAdjacent,
  reorderLayer,
  resetLayerEffects,
  resizeLayersForCanvas,
  wouldCreateParentCycle,
} from './utils/math';
import { computeDefaultBranchWeightPolygon } from './engine/meshDeformEngine';
import { createDefaultFlamePath, createDefaultOtherEffects } from './engine/flamePathEngine';
import {
  createDefaultFxMotionConfig,
  type DecomposedImageLayersResult,
} from './engine/fxMotionEngine';
import { extractPartAsLayerImage } from './engine/regionPartsEngine';
import { compileProjectToSvga } from './utils/svgaExporter';
import {
  extractSvgaFirstFrameDataUrl,
  importSvgaFileAsLayers,
  isSvgaFile,
} from './utils/svgaImporter';
import { applyAiAnimationPlan, type AiAnimationPlan } from './utils/aiChoreographer';
import { TopBar } from './components/TopBar';
import { LayerSidebar } from './components/LayerSidebar';
import { StageViewport } from './components/StageViewport';
import { EffectsPanel } from './components/EffectsPanel';
import { ExportSvgaModal } from './components/ExportSvgaModal';
import { FigmaSyncModal } from './components/FigmaSyncModal';
import { ThemeCustomizerModal } from './components/ThemeCustomizerModal';
import {
  AiEffectsAssistantModal,
  type AiEffectsApplyPayload,
} from './components/AiEffectsAssistantModal';
import {
  SourceLayerPickerPanel,
  type SourceLayersAddPayload,
} from './components/SourceLayerPickerPanel';
import {
  applySiteTheme,
  loadSavedSiteTheme,
  type SiteThemeConfig,
} from './utils/themeEngine';

function getInitialLocale(): Locale {
  if (typeof window !== 'undefined') {
    const lang = new URLSearchParams(window.location.search).get('lang');
    if (lang === 'ar' || lang === 'en' || lang === 'zh') return lang;
  }
  return 'ar';
}

export default function App() {
  const art = useMemo(() => getGeneratedArtBundle(), []);
  const initialProject = useMemo(() => buildShowcasePreset(art), [art]);

  const [locale, setLocale] = useState<Locale>(getInitialLocale);
  const [qualityMode, setQualityMode] = useState<ExportQualityMode>('high');
  const [canvasName, setCanvasName] = useState(initialProject.canvasName);
  const [canvasWidth, setCanvasWidth] = useState(initialProject.canvasWidth);
  const [canvasHeight, setCanvasHeight] = useState(initialProject.canvasHeight);
  const [durationSec, setDurationSec] = useState(initialProject.durationSec);
  const [sourceFps, setSourceFps] = useState<number | null>(null);
  const [sourceFrameCount, setSourceFrameCount] = useState<number | null>(null);
  const [layers, setLayers] = useState<EditorLayer[]>(initialProject.layers);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    initialProject.layers[2]?.id ?? initialProject.layers[0]?.id ?? null
  );
  const [activeTab, setActiveTab] = useState<EffectTab>('sequence');
  const [isPlaying, setIsPlaying] = useState(true);
  const [bgMode, setBgMode] = useState<CanvasBgMode>('black');
  const [sequenceLibrary, setSequenceLibrary] = useState<SequenceLibraryItem[]>(art.sequences);
  const [copiedBundle, setCopiedBundle] = useState<CopiedEffectBundle | null>(null);

  // Interactive canvas modes
  const [isDrawingPath, setIsDrawingPath] = useState(false);
  const [isPickingAnchor, setIsPickingAnchor] = useState(false);
  const [isPickingLight, setIsPickingLight] = useState(false);
  const [canvasTool, setCanvasTool] = useState<CanvasToolMode>('select');

  // Modals, Theme customizer, AI choreography & toast
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [showThemeCustomizer, setShowThemeCustomizer] = useState(false);
  const [showAiEffectsModal, setShowAiEffectsModal] = useState(false);
  const [showSourcePicker, setShowSourcePicker] = useState(false);
  const [sourcePickerInitialFile, setSourcePickerInitialFile] = useState<File | null>(null);
  const [aiEffectsSnapshot, setAiEffectsSnapshot] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<
    Array<{ layers: EditorLayer[]; sequenceLibrary: SequenceLibraryItem[]; selectedLayerId: string | null }>
  >([]);
  const [redoStack, setRedoStack] = useState<
    Array<{ layers: EditorLayer[]; sequenceLibrary: SequenceLibraryItem[]; selectedLayerId: string | null }>
  >([]);
  const [siteTheme, setSiteTheme] = useState<SiteThemeConfig>(() => loadSavedSiteTheme());
  const [exportSummary, setExportSummary] = useState<SvgaExportSummary | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isAiAnimating, setIsAiAnimating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hostViewActive, setHostViewActive] = useState(true);

  useEffect(() => {
    const onHostMsg = (ev: MessageEvent) => {
      const d = ev.data;
      if (d && typeof d === 'object' && d.type === 'MOTIONTOOLS_VIEW_ACTIVE') {
        setHostViewActive(d.active !== false);
      }
    };
    window.addEventListener('message', onHostMsg);
    return () => window.removeEventListener('message', onHostMsg);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || window.parent === window) return;
    try {
      window.parent.postMessage(
        {
          type: 'MOTIONTOOLS_VIEW_RESOURCE_STATE',
          viewId: 'svga-studio-pro',
          activeJobs: isExporting || isAiAnimating ? 1 : 0,
          hasLoadedWork: layers.length > 0,
        },
        '*'
      );
    } catch {}
  }, [isExporting, isAiAnimating, layers.length]);

  useEffect(() => {
    applySiteTheme(siteTheme);
  }, [siteTheme]);

  const [logs, setLogs] = useState<ActivityLogEntry[]>([
    { id: 'log-1', time: getTimestamp(), message: '插件启动成功，已就绪 1 个画布。' },
    { id: 'log-2', time: getTimestamp(), message: '已同步「头像框」完整动效工程（10 图层）。' },
  ]);

  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const layersRef = useRef<EditorLayer[]>(layers);
  useEffect(() => {
    layersRef.current = layers;
  }, [layers]);
  const [, setCacheTick] = useState(0);

  const appendLog = useCallback((message: string) => {
    setLogs((prev) => [
      ...prev.slice(-24),
      { id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, time: getTimestamp(), message },
    ]);
  }, []);

  const showToastMsg = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  // Preload all layer images and sequence frames into HTMLImageElement cache
  useEffect(() => {
    const urls = new Set<string>();
    layers.forEach((l) => {
      if (l.imageSrc) urls.add(l.imageSrc);
      if (l.particle?.customImageSrc) urls.add(l.particle.customImageSrc);
      if (l.sequence?.customFrames) {
        l.sequence.customFrames.forEach((u) => urls.add(u));
      }
    });
    sequenceLibrary.forEach((seq) => {
      seq.previewFrames.forEach((u) => urls.add(u));
    });

    const cache = imageCacheRef.current;
    urls.forEach((url) => {
      if (!cache.has(url)) {
        const img = new Image();
        img.onload = () => setCacheTick((t) => t + 1);
        img.src = url;
        cache.set(url, img);
      }
    });
  }, [layers, sequenceLibrary]);

  const selectedLayer = useMemo(
    () => layers.find((l) => l.id === selectedLayerId) ?? null,
    [layers, selectedLayerId]
  );

  const thumbnailCacheRef = useRef<Map<string, { base64: string; mimeType: string }>>(new Map());
  const aiVariationRef = useRef(0);

  // Auto-switch inspector tab gracefully when selecting specialized or image layers
  // so users immediately see & control every effect (manual or AI-added).
  const handleSelectLayer = useCallback(
    (id: string | null) => {
      setSelectedLayerId(id);
      setIsDrawingPath(false);
      setIsPickingAnchor(false);
      setIsPickingLight(false);
      setCanvasTool('select');
      if (!id) return;
      const target = layers.find((l) => l.id === id);
      if (!target) return;
      if (target.type === 'particle') setActiveTab('particle');
      else if (target.type === 'light') setActiveTab('light');
      else if (target.type === 'lightning') setActiveTab('lightning');
      else if (target.type === 'sequence') setActiveTab('sequence');
      else if (target.type === 'image') {
        setActiveTab((prev) => {
          if (
            prev === 'particle' ||
            prev === 'light' ||
            prev === 'lightning' ||
            prev === 'sequence'
          ) {
            if (target.skeleton?.enabled && target.skeleton.joints.length >= 2) return 'skeleton';
            if (target.sweep.enabled) return 'sweep';
            if (target.glow.enabled) return 'glow';
            return 'basic';
          }
          return prev;
        });
      }
    },
    [layers]
  );

  const handleUpdateLayer = useCallback((id: string, patch: Partial<EditorLayer>) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }, []);

  const handleToggleVisible = useCallback((id: string) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)));
  }, []);

  const handleMoveLayer = useCallback((id: string, dir: 'up' | 'down') => {
    setLayers((prev) => {
      const idx = prev.findIndex((l) => l.id === id);
      if (idx === -1) return prev;
      const nextIdx = dir === 'up' ? idx - 1 : idx + 1;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  }, []);

  const handleReorderLayer = useCallback(
    (sourceId: string, targetId: string, position: 'before' | 'after') => {
      setLayers((prev) => {
        const next = reorderLayer(prev, sourceId, targetId, position);
        if (next === prev) return prev;
        const src = prev.find((l) => l.id === sourceId);
        const tgt = prev.find((l) => l.id === targetId);
        if (src && tgt) {
          appendLog(
            `已将图层「${src.name}」移至「${tgt.name}」${position === 'before' ? '上方' : '下方'}。`
          );
        }
        return next;
      });
    },
    [appendLog]
  );

  const handleResetLayer = useCallback(
    (id: string) => {
      const target = layers.find((l) => l.id === id);
      setLayers((prev) => prev.map((l) => (l.id === id ? resetLayerEffects(l) : l)));
      if (target) appendLog(`已重置「${target.name}」的动效参数。`);
    },
    [appendLog, layers]
  );

  const handleDeleteLayer = useCallback(
    (id: string) => {
      const target = layers.find((l) => l.id === id);
      setLayers((prev) =>
        prev
          .filter((l) => l.id !== id)
          .map((l) => (l.parentId === id ? { ...l, parentId: null } : l))
      );
      if (selectedLayerId === id) {
        const remaining = layers.filter((l) => l.id !== id);
        setSelectedLayerId(remaining[0]?.id ?? null);
      }
      if (target) appendLog(`已删除图层「${target.name}」。`);
    },
    [appendLog, layers, selectedLayerId]
  );

  const handleSetLayerParent = useCallback(
    (childId: string, parentId: string | null) => {
      setLayers((prev) => {
        if (wouldCreateParentCycle(prev, childId, parentId)) return prev;
        const child = prev.find((l) => l.id === childId);
        const parent = parentId ? prev.find((l) => l.id === parentId) : null;
        if (child) {
          if (parent) {
            appendLog(`已将「${child.name}」绑定至父级图层「${parent.name}」。`);
            showToastMsg(
              locale === 'ar'
                ? `تم ربط «${child.name}» بالطبقة الأب «${parent.name}»`
                : locale === 'en'
                ? `Bound "${child.name}" to parent "${parent.name}"`
                : `已绑定「${child.name}」→「${parent.name}」`
            );
          } else {
            appendLog(`已解除「${child.name}」的父级绑定。`);
          }
        }
        return prev.map((l) => (l.id === childId ? { ...l, parentId } : l));
      });
    },
    [appendLog, locale, showToastMsg]
  );

  const handleSetCanvasTool = useCallback((tool: CanvasToolMode) => {
    setIsDrawingPath(false);
    setIsPickingAnchor(false);
    setIsPickingLight(false);
    setCanvasTool(tool);
  }, []);

  const handleFinishCanvasTool = useCallback(() => {
    if (canvasTool === 'hair-mask' && selectedLayerId) {
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== selectedLayerId) return l;
          const hair = l.displacement.hairFlow ?? createDefaultHairFlow();
          return {
            ...l,
            displacement: {
              ...l.displacement,
              mode: 'hair',
              hairFlow: {
                ...hair,
                staticMaskEnabled: hair.staticMaskPoints.length >= 3,
              },
            },
          };
        })
      );
    } else if (
      (canvasTool === 'skeleton-draw' ||
        canvasTool === 'skeleton-branch' ||
        canvasTool === 'skeleton-new-chain') &&
      selectedLayerId
    ) {
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== selectedLayerId || !l.skeleton) return l;
          return {
            ...l,
            skeleton: {
              ...l.skeleton,
              enabled: l.skeleton.joints.length >= 2 ? true : l.skeleton.enabled,
            },
          };
        })
      );
    } else if (canvasTool === 'flame-path' && selectedLayerId) {
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== selectedLayerId || !l.other) return l;
          const activeId = l.other.flame.activePathId;
          const nextPaths = l.other.flame.paths
            .map((p) => (p.id === activeId ? { ...p, completed: true } : p))
            .filter((p) => p.points.length >= 2);
          const hasValid = nextPaths.length > 0;
          const nextActiveId = nextPaths.some((p) => p.id === activeId)
            ? activeId
            : nextPaths[nextPaths.length - 1]?.id ?? null;
          return {
            ...l,
            other: {
              ...l.other,
              flame: {
                ...l.other.flame,
                enabled: hasValid ? true : l.other.flame.enabled,
                paths: nextPaths,
                activePathId: nextActiveId,
              },
            },
          };
        })
      );
    }
    setCanvasTool('select');
  }, [canvasTool, selectedLayerId]);

  const handleAddSkeletonJoint = useCallback(
    (normPt: Point2D, branchFromJointId?: string, startDisconnectedChain = false) => {
      if (!selectedLayerId) return;
      const forceNewChain = startDisconnectedChain || canvasTool === 'skeleton-new-chain';
      const forceNewBranch = !forceNewChain && (Boolean(branchFromJointId) || canvasTool === 'skeleton-branch');
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== selectedLayerId || l.type !== 'image') return l;
          const skel = l.skeleton ?? createDefaultSkeleton();
          let nextBranches: SkeletonBranch[] = [...skel.branches];
          let targetBranchId = skel.activeBranchId;
          let parentJointId = branchFromJointId ?? skel.activeJointId;
          const activeBr =
            skel.branches.find((b) => b.id === skel.activeBranchId) ?? skel.branches[0];

          if (skel.joints.length === 0) {
            targetBranchId = 'main';
            parentJointId = null;
            if (!nextBranches.some((b) => b.id === 'main')) {
              nextBranches.push({
                id: 'main',
                name: locale === 'ar' ? 'سلسلة 1' : locale === 'en' ? 'Chain 1' : '骨骼链 1',
                motionPreset: 'sway',
                amplitude: 75,
                speed: 1.0,
                phase: 0,
                weightPolygon: [],
                featherPx: 10,
              });
            }
          } else if (forceNewChain) {
            // Start a completely independent disconnected bone chain (parentId = null) on another part of the icon!
            const chainNum = nextBranches.length + 1;
            const newChainId = `chain_${Date.now().toString(36)}_${chainNum}`;
            targetBranchId = newChainId;
            parentJointId = null;
            nextBranches.push({
              id: newChainId,
              name:
                locale === 'ar'
                  ? `سلسلة ${chainNum}`
                  : locale === 'en'
                  ? `Chain ${chainNum}`
                  : `独立链 ${chainNum}`,
              // Automatically inherit the active chain's motion so both sides move identically right away!
              motionPreset: activeBr?.motionPreset ?? 'sway',
              amplitude: activeBr?.amplitude ?? 75,
              speed: activeBr?.speed ?? 1.0,
              phase: activeBr?.phase ?? 0,
              weightPolygon: [],
              featherPx: activeBr?.featherPx ?? 10,
            });
          } else if (forceNewBranch) {
            const branchNum = nextBranches.filter((b) => b.id !== 'main').length + 1;
            const newBranchId = `branch_${Date.now().toString(36)}_${branchNum}`;
            targetBranchId = newBranchId;
            if (!parentJointId) {
              parentJointId = skel.joints[skel.joints.length - 1].id;
            }
            nextBranches.push({
              id: newBranchId,
              name: locale === 'ar' ? `فرع ${branchNum}` : locale === 'en' ? `Branch ${branchNum}` : `分支 ${branchNum}`,
              motionPreset: activeBr?.motionPreset ?? 'grip',
              amplitude: activeBr?.amplitude ?? 85,
              speed: activeBr?.speed ?? 1.0,
              phase: (branchNum - 1) * 45,
              weightPolygon: [],
              featherPx: 8,
            });
          } else {
            if (!targetBranchId) {
              targetBranchId = nextBranches[0]?.id ?? 'main';
            }
            if (!parentJointId) {
              const branchJoints = skel.joints.filter((j) => j.branchId === targetBranchId);
              parentJointId =
                branchJoints.length > 0
                  ? branchJoints[branchJoints.length - 1].id
                  : skel.joints[skel.joints.length - 1].id;
            }
          }

          const newJoint: SkeletonJoint = {
            id: `j_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
            parentId: parentJointId,
            branchId: targetBranchId!,
            x: normPt.x,
            y: normPt.y,
          };
          const nextJoints = [...skel.joints, newJoint];
          nextBranches = nextBranches.map((b) =>
            b.customWeightEdited
              ? b
              : { ...b, weightPolygon: computeDefaultBranchWeightPolygon(b.id, nextJoints) }
          );

          return {
            ...l,
            skeleton: {
              ...skel,
              enabled: nextJoints.length >= 2,
              joints: nextJoints,
              branches: nextBranches,
              activeBranchId: targetBranchId!,
              activeJointId: newJoint.id,
              showBones: true,
            },
          };
        })
      );
      if (forceNewBranch || forceNewChain) {
        setCanvasTool('skeleton-draw');
      }
    },
    [canvasTool, locale, selectedLayerId]
  );

  const handleAddHairMaskPoint = useCallback(
    (normPt: Point2D) => {
      if (!selectedLayerId) return;
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== selectedLayerId || l.type !== 'image') return l;
          const hair = l.displacement.hairFlow ?? createDefaultHairFlow();
          const nextPts = [...hair.staticMaskPoints, normPt];
          return {
            ...l,
            displacement: {
              ...l.displacement,
              mode: 'hair',
              hairFlow: {
                ...hair,
                staticMaskEnabled: nextPts.length >= 3,
                staticMaskPoints: nextPts,
                showGuides: true,
              },
            },
          };
        })
      );
    },
    [selectedLayerId]
  );

  const handleStartNewHairPath = useCallback(() => {
    if (!selectedLayerId) return;
    setLayers((prev) =>
      prev.map((l) => {
        if (l.id !== selectedLayerId || l.type !== 'image') return l;
        const hair = l.displacement.hairFlow ?? createDefaultHairFlow();
        const idx = hair.paths.length + 1;
        const newPath: HairFlowPath = {
          id: `hp_${Date.now().toString(36)}_${idx}`,
          name: locale === 'ar' ? `مسار ${idx}` : locale === 'en' ? `Path ${idx}` : `路径 ${idx}`,
          points: [],
          amplitude: 10,
          wavelength: 0.75,
          speed: 1.2,
          radius: 0.28,
        };
        return {
          ...l,
          displacement: {
            ...l.displacement,
            mode: 'hair',
            hairFlow: {
              ...hair,
              paths: [...hair.paths, newPath],
              activePathId: newPath.id,
              showGuides: true,
            },
          },
        };
      })
    );
    handleSetCanvasTool('hair-path');
  }, [handleSetCanvasTool, locale, selectedLayerId]);

  const handleAddHairPathPoint = useCallback(
    (normPt: Point2D) => {
      if (!selectedLayerId) return;
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== selectedLayerId || l.type !== 'image') return l;
          const hair = l.displacement.hairFlow ?? createDefaultHairFlow();
          let paths = [...hair.paths];
          let activeId = hair.activePathId;
          if (!activeId || !paths.some((p) => p.id === activeId)) {
            const idx = paths.length + 1;
            const created: HairFlowPath = {
              id: `hp_${Date.now().toString(36)}_${idx}`,
              name: locale === 'ar' ? `مسار ${idx}` : locale === 'en' ? `Path ${idx}` : `路径 ${idx}`,
              points: [],
              amplitude: 10,
              wavelength: 0.75,
              speed: 1.2,
              radius: 0.28,
            };
            paths.push(created);
            activeId = created.id;
          }
          paths = paths.map((p) =>
            p.id === activeId ? { ...p, points: [...p.points, normPt] } : p
          );
          const hasValidCurve = paths.some((p) => p.points.length >= 2);
          return {
            ...l,
            displacement: {
              ...l.displacement,
              mode: 'hair',
              hairFlow: {
                ...hair,
                enabled: hasValidCurve ? true : hair.enabled,
                paths,
                activePathId: activeId,
                showGuides: true,
              },
            },
          };
        })
      );
    },
    [locale, selectedLayerId]
  );

  const handleStartNewFlamePath = useCallback(() => {
    if (!selectedLayerId) return;
    setLayers((prev) =>
      prev.map((l) => {
        if (l.id !== selectedLayerId || l.type !== 'image') return l;
        const other = l.other ?? createDefaultOtherEffects();
        const idx = other.flame.paths.length + 1;
        const label =
          locale === 'ar' ? `مسار ${idx}` : locale === 'en' ? `Path ${idx}` : `路径 ${idx}`;
        const newPath = createDefaultFlamePath(label, idx * 17 + (Date.now() % 997));
        return {
          ...l,
          other: {
            ...other,
            activeSubTab: 'flame',
            flame: {
              ...other.flame,
              paths: [...other.flame.paths, newPath],
              activePathId: newPath.id,
              showGuides: true,
            },
          },
        };
      })
    );
    handleSetCanvasTool('flame-path');
  }, [handleSetCanvasTool, locale, selectedLayerId]);

  const handleDecomposeLayer = useCallback(
    (sourceLayerId: string, result: DecomposedImageLayersResult) => {
      const rec = result.analysis.recommended;

      setLayers((prev) =>
        prev.map((src) => {
          if (src.id !== sourceLayerId) return src;
          const prevFx = src.fxMotion ?? createDefaultFxMotionConfig();
          return {
            ...src,
            // Attach real editable skeleton rig directly onto this SAME single layer!
            skeleton: {
              ...result.skeleton,
              showBones: false,
            },
            // Run full internal 4-layer spectral decomposition (Aura + Body + Core + Sparks) on the SAME layer!
            fxMotion: {
              ...prevFx,
              ...rec,
              enabled: true,
              decomposeLayers: true,
              autoRig: true,
              removeDarkBg: prevFx.removeDarkBg || result.analysis.hasDarkBg,
              blendMode: result.analysis.hasDarkBg ? 'screen' : prevFx.blendMode,
              coreIntensity: rec.coreIntensity ?? 74,
              auraIntensity: rec.auraIntensity ?? 56,
              secondaryMotion: rec.secondaryMotion ?? 68,
              chromaSplit: rec.chromaSplit ?? 18,
              sparksEnabled: true,
              sparkColor: result.analysis.dominantColor || prevFx.sparkColor,
              sparkDensity: Math.max(40, rec.sparkDensity ?? 48),
              glowPulse: Math.max(54, rec.glowPulse ?? 58),
            },
          };
        })
      );

      setSelectedLayerId(sourceLayerId);
      setToast(
        locale === 'ar'
          ? 'تمت الهيكلة والتفكيك الداخلي في طبقة واحدة فقط! يمكنك التحكم الكامل بها أو تعديل عظامها من تبويب «تحريك عظمي».'
          : locale === 'en'
          ? 'Full auto-rig & internal 4-layer FX applied on ONE single layer!'
          : '已在单个图层内完成自动骨骼绑定与4层能量拆解！'
      );
    },
    [locale]
  );

  const handleExtractRegionLayer = useCallback(
    (sourceLayer: EditorLayer, part: MotionRegionPart, cutFromSource = false) => {
      const img = sourceLayer.imageSrc ? imageCacheRef.current.get(sourceLayer.imageSrc) : null;
      if (!img || !img.complete) return;
      const extracted = extractPartAsLayerImage(img, part, sourceLayer.width, sourceLayer.height);
      if (!extracted) return;

      // Optionally punch the exact feathered polygon out of the source layer cleanly
      // so the cut piece becomes a true independent layer with zero duplicate behind it.
      let nextSourceImageSrc: string | null = null;
      if (cutFromSource && sourceLayer.width > 0 && sourceLayer.height > 0 && part.points.length >= 3) {
        const w = Math.max(4, Math.round(sourceLayer.width));
        const h = Math.max(4, Math.round(sourceLayer.height));
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = w;
        srcCanvas.height = h;
        const sCtx = srcCanvas.getContext('2d');
        const mCanvas = document.createElement('canvas');
        mCanvas.width = w;
        mCanvas.height = h;
        const mCtx = mCanvas.getContext('2d');
        if (sCtx && mCtx) {
          sCtx.drawImage(img, 0, 0, w, h);
          if (part.featherPx > 0.25) {
            mCtx.filter = `blur(${Math.min(18, part.featherPx * 0.85).toFixed(2)}px)`;
          }
          mCtx.fillStyle = '#ffffff';
          mCtx.beginPath();
          part.points.forEach((p, idx) => {
            const px = p.x * w;
            const py = p.y * h;
            if (idx === 0) mCtx.moveTo(px, py);
            else mCtx.lineTo(px, py);
          });
          mCtx.closePath();
          mCtx.fill();
          sCtx.globalCompositeOperation = 'destination-out';
          sCtx.drawImage(mCanvas, 0, 0, w, h);
          sCtx.globalCompositeOperation = 'source-over';
          nextSourceImageSrc = srcCanvas.toDataURL('image/png');
        }
      }

      const scale = sourceLayer.scale || 1;
      const newLayer: EditorLayer = {
        id: `layer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: part.name,
        type: 'image',
        visible: true,
        parentId: sourceLayer.id,
        imageSrc: extracted.dataUrl,
        x: Math.round(sourceLayer.x + extracted.offsetX * scale),
        y: Math.round(sourceLayer.y + extracted.offsetY * scale),
        width: extracted.width,
        height: extracted.height,
        scale,
        rotation: sourceLayer.rotation,
        flipX: Boolean(part.flipX),
        flipY: Boolean(part.flipY),
        opacity: part.effects?.opacity ?? 1,
        anchorX: 50,
        anchorY: 50,
        basic: createDefaultBasic(),
        sweep: createDefaultSweep(),
        glow: createDefaultGlow(),
        displacement: createDefaultDisplacement(),
        skeleton: createDefaultSkeleton(),
      };

      setLayers((prev) => {
        const idx = prev.findIndex((l) => l.id === sourceLayer.id);
        const next = nextSourceImageSrc
          ? prev.map((l) => (l.id === sourceLayer.id ? { ...l, imageSrc: nextSourceImageSrc! } : l))
          : [...prev];
        if (idx >= 0) next.splice(idx + 1, 0, newLayer);
        else next.push(newLayer);
        return next;
      });
      setSelectedLayerId(newLayer.id);
      setToast(
        cutFromSource
          ? locale === 'ar'
            ? `تم قص «${part.name}» وإضافته كطبقة مستقلة — يمكنك الآن إضافة أي تأثير عليه!`
            : locale === 'en'
            ? `Cut "${part.name}" into a standalone layer — all studio effects unlocked!`
            : `已将「${part.name}」剪切为独立图层，可使用全部特效！`
          : locale === 'ar'
          ? `تم فصل «${part.name}» كطبقة مستقلة — يمكنك الآن إضافة أي تأثير من جميع التبويبات!`
          : locale === 'en'
          ? `Extracted "${part.name}" as a standalone layer — all studio effects unlocked!`
          : `已提取「${part.name}」为独立图层，可使用全部特效！`
      );
    },
    [locale]
  );

  const handleSaveProject = useCallback(() => {
    try {
      const payload = {
        format: 'svga-studio-project',
        version: 1,
        savedAt: new Date().toISOString(),
        canvasName,
        canvasWidth,
        canvasHeight,
        fps: 30,
        durationSec,
        qualityMode,
        layers,
        sequenceLibrary,
      };
      const json = JSON.stringify(payload);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const safeName = (canvasName || 'svga-project').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'svga-project';
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.svga-project.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToastMsg(
        locale === 'ar'
          ? `تم حفظ المشروع بالكامل (${layers.length} طبقة + كل التأثيرات)`
          : locale === 'en'
          ? `Project saved (${layers.length} layers + all effects)`
          : `已保存项目（${layers.length} 个图层与全部特效）`
      );
      appendLog(`Saved editable project file (${layers.length} layers).`);
    } catch {
      showToastMsg(
        locale === 'ar'
          ? 'تعذر حفظ ملف المشروع.'
          : locale === 'en'
          ? 'Failed to save project file.'
          : '保存项目失败。'
      );
    }
  }, [appendLog, canvasHeight, canvasName, canvasWidth, durationSec, layers, locale, qualityMode, sequenceLibrary, showToastMsg]);

  const handleOpenProjectFile = useCallback(
    async (file: File) => {
      // Support opening binary .svga files (1.x & 2.0) directly as fully decomposed editable layers!
      if (isSvgaFile(file)) {
        try {
          showToastMsg(
            locale === 'ar'
              ? 'جاري قراءة ملف SVGA وفصل كل القطع والطبقات...'
              : locale === 'en'
              ? 'Analyzing SVGA file and extracting all editable layers...'
              : '正在解析 SVGA 并拆解所有可编辑图层...'
          );
          const imported = await importSvgaFileAsLayers(file, canvasWidth, canvasHeight, {
            mode: 'project',
            exactSize: true,
          });
          setUndoStack((prev) => [
            ...prev.slice(-24),
            {
              layers: layersRef.current,
              sequenceLibrary,
              selectedLayerId,
            },
          ]);
          setRedoStack([]);
          setCanvasName(imported.canvasName);
          setCanvasWidth(imported.canvasWidth);
          setCanvasHeight(imported.canvasHeight);
          setDurationSec(imported.durationSec);
          setSourceFps(imported.fps);
          setSourceFrameCount(imported.frameCount);
          setLayers(imported.layers);
          layersRef.current = imported.layers;
          setSelectedLayerId(imported.layers[0]?.id ?? null);
          setCanvasTool('select');
          setIsDrawingPath(false);
          setIsPickingAnchor(false);
          setIsPickingLight(false);
          setCacheTick((t) => t + 1);
          const timingInfo = `${imported.fps} FPS • ${imported.frameCount}`;
          const piecesMsgAr =
            imported.sequenceGroupCount > 0
              ? `${imported.pieceCount} قطعة قابلة للتعديل + ${imported.sequenceGroupCount} حركة متسلسلة`
              : `${imported.layers.length} طبقة`;
          const piecesMsgEn =
            imported.sequenceGroupCount > 0
              ? `${imported.pieceCount} editable layer(s) + ${imported.sequenceGroupCount} sequence(s)`
              : `${imported.layers.length} layer(s)`;
          showToastMsg(
            locale === 'ar'
              ? `تم فتح SVGA (${imported.canvasWidth}×${imported.canvasHeight} • ${timingInfo} إطار • ${imported.durationSec}ث) • ${piecesMsgAr}`
              : locale === 'en'
              ? `Opened SVGA (${imported.canvasWidth}×${imported.canvasHeight} • ${timingInfo}F • ${imported.durationSec}s) • ${piecesMsgEn}`
              : `已打开 SVGA（${imported.canvasWidth}×${imported.canvasHeight} • ${imported.fps}FPS • ${imported.frameCount}帧 • ${imported.durationSec}s • ${imported.layers.length} 图层）`
          );
          appendLog(
            `Opened SVGA "${file.name}" (${imported.canvasWidth}×${imported.canvasHeight}, ${imported.fps} FPS, ${imported.frameCount} frames, ${imported.durationSec}s) — extracted ${imported.layers.length} layer(s) (${imported.pieceCount} editable image pieces, ${imported.sequenceGroupCount} sequence group(s)).`
          );
        } catch (err) {
          const isV1 = err instanceof Error && err.message === 'SVGA_V1';
          showToastMsg(
            isV1
              ? locale === 'ar'
                ? 'تعذر فك ملف SVGA 1.0 (ZIP). تأكد من سلامة الملف أو استخدم SVGA 2.0.'
                : locale === 'en'
                ? 'Could not decode this SVGA 1.0 (ZIP) file.'
                : '无法解析此 SVGA 1.0 (ZIP) 文件。'
              : locale === 'ar'
              ? 'تعذر قراءة ملف SVGA أو أنه تالف.'
              : locale === 'en'
              ? 'Failed to read .svga file — invalid or corrupted.'
              : '无法解析 SVGA 文件或文件已损坏。'
          );
        }
        return;
      }

      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as {
          format?: string;
          canvasName?: string;
          canvasWidth?: number;
          canvasHeight?: number;
          durationSec?: number;
          qualityMode?: ExportQualityMode;
          layers?: EditorLayer[];
          sequenceLibrary?: SequenceLibraryItem[];
        };
        if (!parsed || !Array.isArray(parsed.layers)) {
          throw new Error('invalid');
        }
        if (typeof parsed.canvasName === 'string' && parsed.canvasName.trim()) {
          setCanvasName(parsed.canvasName);
        }
        if (typeof parsed.canvasWidth === 'number' && parsed.canvasWidth > 0) {
          setCanvasWidth(Math.round(parsed.canvasWidth));
        }
        if (typeof parsed.canvasHeight === 'number' && parsed.canvasHeight > 0) {
          setCanvasHeight(Math.round(parsed.canvasHeight));
        }
        if (typeof parsed.durationSec === 'number' && parsed.durationSec > 0) {
          setDurationSec(parsed.durationSec);
        }
        setSourceFps(null);
        setSourceFrameCount(null);
        if (parsed.qualityMode === 'high' || parsed.qualityMode === 'balanced' || parsed.qualityMode === 'compact') {
          setQualityMode(parsed.qualityMode);
        }
        if (Array.isArray(parsed.sequenceLibrary)) {
          setSequenceLibrary(parsed.sequenceLibrary);
        }
        setLayers(parsed.layers);
        setSelectedLayerId(parsed.layers[0]?.id ?? null);
        setCanvasTool('select');
        setIsDrawingPath(false);
        setIsPickingAnchor(false);
        setIsPickingLight(false);
        showToastMsg(
          locale === 'ar'
            ? `تم فتح المشروع (${parsed.layers.length} طبقة) — يمكنك التعديل عليه بحرية!`
            : locale === 'en'
            ? `Project opened (${parsed.layers.length} layers) — ready to edit!`
            : `已打开项目（${parsed.layers.length} 个图层），可继续编辑！`
        );
        appendLog(`Opened editable project "${file.name}" (${parsed.layers.length} layers).`);
      } catch {
        showToastMsg(
          locale === 'ar'
            ? 'ملف المشروع غير صالح أو تالف.'
            : locale === 'en'
            ? 'Invalid or corrupted project file.'
            : '项目文件无效或已损坏。'
        );
      }
    },
    [appendLog, canvasHeight, canvasWidth, locale, selectedLayerId, sequenceLibrary, showToastMsg]
  );

  const handleReplaceLayerImage = useCallback(
    (layerId: string, file: File) => {
      if (isSvgaFile(file)) {
        void extractSvgaFirstFrameDataUrl(file, 800)
          .then(({ dataUrl }) => {
            setLayers((prev) =>
              prev.map((l) => (l.id === layerId ? { ...l, imageSrc: dataUrl } : l))
            );
            setSelectedLayerId(layerId);
            setCacheTick((t) => t + 1);
            showToastMsg(
              locale === 'ar'
                ? 'تم تبديل الطبقة بملف SVGA مع الحفاظ على نفس المقاس والمركز والحركة وكل التأثيرات!'
                : locale === 'en'
                ? 'Replaced with SVGA frame — exact size, center, motion & all effects preserved!'
                : '已使用 SVGA 替换图片，保留原有尺寸、中心点与全部动效！'
            );
            appendLog(`Replaced image on layer "${layerId}" with SVGA file "${file.name}".`);
          })
          .catch(() => {
            showToastMsg(
              locale === 'ar'
                ? 'تعذر قراءة ملف SVGA. تأكد أنه بصيغة SVGA 2.0.'
                : locale === 'en'
                ? 'Failed to decode .svga file (SVGA 2.0 required).'
                : '无法读取 SVGA 文件（需为 SVGA 2.0）。'
            );
          });
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        // Replace ONLY imageSrc — keeping exact dimensions, position, center, scale, rotation, anchor & ALL effects!
        setLayers((prev) =>
          prev.map((l) => (l.id === layerId ? { ...l, imageSrc: dataUrl } : l))
        );
        setSelectedLayerId(layerId);
        showToastMsg(
          locale === 'ar'
            ? 'تم تبديل الصورة مع الحفاظ على نفس المقاس والمركز والحركة وكل التأثيرات!'
            : locale === 'en'
            ? 'Image replaced — exact size, center, motion & all effects preserved!'
            : '已替换图片，保留原有尺寸、中心点与全部动效！'
        );
        appendLog(`Replaced image on layer "${layerId}" preserving transform and effects.`);
      };
      reader.readAsDataURL(file);
    },
    [appendLog, locale, showToastMsg]
  );

  const handleAddFlamePathPoint = useCallback(
    (normPt: Point2D) => {
      if (!selectedLayerId) return;
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== selectedLayerId || l.type !== 'image') return l;
          const other = l.other ?? createDefaultOtherEffects();
          let paths = [...other.flame.paths];
          let activeId = other.flame.activePathId;
          if (!activeId || !paths.some((p) => p.id === activeId)) {
            const idx = paths.length + 1;
            const label =
              locale === 'ar' ? `مسار ${idx}` : locale === 'en' ? `Path ${idx}` : `路径 ${idx}`;
            const created = createDefaultFlamePath(label, idx * 17 + (Date.now() % 997));
            paths.push(created);
            activeId = created.id;
          }
          paths = paths.map((p) =>
            p.id === activeId ? { ...p, points: [...p.points, normPt], completed: false } : p
          );
          const hasValidPath = paths.some((p) => p.points.length >= 2);
          return {
            ...l,
            other: {
              ...other,
              activeSubTab: 'flame',
              flame: {
                ...other.flame,
                enabled: hasValidPath ? true : other.flame.enabled,
                paths,
                activePathId: activeId,
                showGuides: true,
              },
            },
          };
        })
      );
    },
    [locale, selectedLayerId]
  );

  const handleAddLightningLayer = useCallback(() => {
    const boltNum = layers.filter((l) => l.type === 'lightning').length + 1;
    const newId = `layer-lightning-${Date.now()}`;
    const lightningCfg = createDefaultLightning(canvasWidth, canvasHeight);
    const newLayer: EditorLayer = {
      id: newId,
      name: locale === 'ar' ? `برق ${boltNum}` : locale === 'en' ? `Lightning ${boltNum}` : `闪电 ${boltNum}`,
      type: 'lightning',
      visible: true,
      x: 0,
      y: 0,
      width: canvasWidth,
      height: canvasHeight,
      scale: 1,
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      anchorX: 50,
      anchorY: 50,
      basic: createDefaultBasic(),
      sweep: createDefaultSweep(),
      glow: createDefaultGlow(),
      displacement: createDefaultDisplacement(),
      lightning: lightningCfg,
    };
    setLayers((prev) => [newLayer, ...prev]);
    setSelectedLayerId(newId);
    setActiveTab('lightning');
    handleSetCanvasTool('lightning-draw');
    appendLog(`已添加闪电特效图层「${newLayer.name}」。`);
  }, [appendLog, canvasHeight, canvasWidth, handleSetCanvasTool, layers, locale]);

  const handleAddLightningSegment = useCallback(
    (start: Point2D, end: Point2D) => {
      const target = layers.find((l) => l.id === selectedLayerId && l.type === 'lightning');
      if (!target || !target.lightning) {
        const boltNum = layers.filter((l) => l.type === 'lightning').length + 1;
        const newId = `layer-lightning-${Date.now()}`;
        const cfg = createDefaultLightning(canvasWidth, canvasHeight);
        cfg.channels[0].start = start;
        cfg.channels[0].end = end;
        const newLayer: EditorLayer = {
          id: newId,
          name: locale === 'ar' ? `برق ${boltNum}` : locale === 'en' ? `Lightning ${boltNum}` : `闪电 ${boltNum}`,
          type: 'lightning',
          visible: true,
          x: 0,
          y: 0,
          width: canvasWidth,
          height: canvasHeight,
          scale: 1,
          rotation: 0,
          flipX: false,
          flipY: false,
          opacity: 1,
          anchorX: 50,
          anchorY: 50,
          basic: createDefaultBasic(),
          sweep: createDefaultSweep(),
          glow: createDefaultGlow(),
          displacement: createDefaultDisplacement(),
          lightning: cfg,
        };
        setLayers((prev) => [newLayer, ...prev]);
        setSelectedLayerId(newId);
        setActiveTab('lightning');
        return;
      }

      const chNum = target.lightning.channels.length + 1;
      const newCh: LightningChannel = {
        id: `bolt_${Date.now().toString(36)}_${chNum}`,
        name: `闪电通道 ${chNum}`,
        start,
        end,
        color: '#60a5fa',
        glowColor: '#38bdf8',
        width: 2.6,
        branchEnabled: true,
        branchDensity: 55,
        jaggedness: 24,
        speed: 1.6,
        opacity: 95,
        flicker: 45,
        seed: Math.floor(Math.random() * 99999),
      };
      setLayers((prev) =>
        prev.map((l) =>
          l.id === target.id && l.lightning
            ? {
                ...l,
                lightning: {
                  ...l.lightning,
                  channels: [...l.lightning.channels, newCh],
                  activeChannelId: newCh.id,
                },
              }
            : l
        )
      );
      appendLog(`已在「${target.name}」新增点对点闪电通道。`);
    },
    [appendLog, canvasHeight, canvasWidth, layers, locale, selectedLayerId]
  );

  const handleCopyEffects = useCallback(
    (id: string) => {
      const target = layers.find((l) => l.id === id);
      if (!target) return;
      setCopiedBundle(extractEffectBundle(target));
      appendLog(`已复制「${target.name}」的效果。`);
      showToastMsg(`已复制「${target.name}」的效果`);
    },
    [appendLog, layers, showToastMsg]
  );

  const handlePasteEffects = useCallback(
    (id: string) => {
      if (!copiedBundle) return;
      const target = layers.find((l) => l.id === id);
      if (!target) return;
      setLayers((prev) =>
        prev.map((l) => (l.id === id ? applyEffectBundle(l, copiedBundle) : l))
      );
      appendLog(`已将效果粘贴到「${target.name}」。`);
      showToastMsg(`已粘贴效果至「${target.name}」`);
    },
    [appendLog, copiedBundle, layers, showToastMsg]
  );

  const handleDuplicateLayer = useCallback(
    (id: string) => {
      const target = layers.find((l) => l.id === id);
      if (!target) return;
      const newId = `layer-copy-${Date.now()}`;
      setLayers((prev) => insertDuplicatedLayerAdjacent(prev, id, newId).layers);
      setSelectedLayerId(newId);
      appendLog(`已在同层级位置复制图层「${target.name}」。`);
      showToastMsg(
        locale === 'ar'
          ? `تم نسخ «${target.name}» بنفس المستوى والترتيب`
          : locale === 'en'
          ? `Duplicated "${target.name}" at the same level & order`
          : `已在同层级复制「${target.name}」`
      );
    },
    [appendLog, layers, locale, showToastMsg]
  );

  const handleMirrorLayer = useCallback(
    (id: string, axis: 'x' | 'y' = 'x') => {
      const target = layers.find((l) => l.id === id);
      if (!target) return;
      const newId = `layer-mirror-${Date.now()}`;
      setLayers((prev) =>
        insertMirroredLayerAdjacent(prev, id, canvasWidth, newId, axis, canvasHeight).layers
      );
      setSelectedLayerId(newId);
      const isVert = axis === 'y';
      appendLog(
        isVert
          ? `已在同层级创建「${target.name}」的上下垂直镜像图层（导出共享单张图片）。`
          : `已在同层级创建「${target.name}」的左右镜像图层（导出共享单张图片）。`
      );
      showToastMsg(
        locale === 'ar'
          ? isVert
            ? `تم نسخ وعكس «${target.name}» عمودياً (أعلى ↕ أسفل) مع الاحتفاظ بصورة واحدة في الملف`
            : `تم نسخ وعكس «${target.name}» أفقياً (يمين ↔ يسار) مع الاحتفاظ بصورة واحدة في الملف`
          : locale === 'en'
          ? isVert
            ? `Vertically mirrored "${target.name}" (Top ↕ Bottom, single shared image)`
            : `Horizontally mirrored "${target.name}" (Left ↔ Right, single shared image)`
          : isVert
          ? `已在同层级复制并上下镜像「${target.name}」（共享单图导出）`
          : `已在同层级复制并左右镜像「${target.name}」（共享单图导出）`
      );
    },
    [appendLog, canvasHeight, canvasWidth, layers, locale, showToastMsg]
  );

  const handleClearAllLayers = useCallback(() => {
    setLayers([]);
    layersRef.current = [];
    setSelectedLayerId(null);
    setIsDrawingPath(false);
    setIsPickingAnchor(false);
    setIsPickingLight(false);
    setAiError(null);
    appendLog('已清空画布上的全部图层。');
    showToastMsg(
      locale === 'ar'
        ? 'تم حذف جميع الطبقات بنجاح'
        : locale === 'en'
        ? 'All layers cleared'
        : '已清空全部图层'
    );
  }, [appendLog, locale, showToastMsg]);

  const handleFlipLayer = useCallback((id: string, axis: 'x' | 'y') => {
    setLayers((prev) =>
      prev.map((l) =>
        l.id === id
          ? axis === 'x'
            ? { ...l, flipX: !l.flipX }
            : { ...l, flipY: !l.flipY }
          : l
      )
    );
  }, []);

  const handleFlipSelected = useCallback(
    (axis: 'x' | 'y') => {
      if (!selectedLayerId) return;
      handleFlipLayer(selectedLayerId, axis);
    },
    [handleFlipLayer, selectedLayerId]
  );

  // Add Particle Layer
  const handleAddParticleLayer = useCallback(
    (sourceLayerId: string | null) => {
      const existingParticles = layers.filter((l) => l.type === 'particle').length;
      const newLayer: EditorLayer = {
        id: `layer-particle-${Date.now()}`,
        name: `粒子 ${existingParticles + 1}`,
        type: 'particle',
        visible: true,
        x: 0,
        y: 0,
        width: canvasWidth,
        height: canvasHeight,
        scale: 1,
        rotation: 0,
        flipX: false,
        flipY: false,
        opacity: 1,
        anchorX: 50,
        anchorY: 50,
        basic: createDefaultBasic(),
        sweep: createDefaultSweep(),
        glow: createDefaultGlow(),
        displacement: createDefaultDisplacement(),
        particle: createDefaultParticle(sourceLayerId),
      };
      setLayers((prev) => [newLayer, ...prev]);
      setSelectedLayerId(newLayer.id);
      setActiveTab('particle');
      appendLog(`已添加粒子图层「${newLayer.name}」。`);
    },
    [appendLog, canvasHeight, canvasWidth, layers]
  );

  // Particle Guide Path handlers
  const handleStartDrawPath = useCallback(() => {
    if (!selectedLayer || selectedLayer.type !== 'particle' || !selectedLayer.particle) return;
    handleUpdateLayer(selectedLayer.id, {
      particle: { ...selectedLayer.particle, guidePath: [], showGuidePath: true },
    });
    setIsPickingLight(false);
    setIsPickingAnchor(false);
    setIsDrawingPath(true);
  }, [handleUpdateLayer, selectedLayer]);

  const handleAddPathPoint = useCallback(
    (pt: Point2D) => {
      if (!selectedLayer || selectedLayer.type !== 'particle' || !selectedLayer.particle) return;
      const nextPath = [...selectedLayer.particle.guidePath, pt];
      handleUpdateLayer(selectedLayer.id, {
        particle: { ...selectedLayer.particle, guidePath: nextPath, showGuidePath: true },
      });
    },
    [handleUpdateLayer, selectedLayer]
  );

  const handleFinishPathDraw = useCallback(() => {
    setIsDrawingPath(false);
    if (selectedLayer?.particle) {
      appendLog(
        `已完成「${selectedLayer.name}」牵引路径绘制（${selectedLayer.particle.guidePath.length} 个控制点）。`
      );
    }
  }, [appendLog, selectedLayer]);

  const handleClearGuidePath = useCallback(() => {
    if (!selectedLayer || selectedLayer.type !== 'particle' || !selectedLayer.particle) return;
    handleUpdateLayer(selectedLayer.id, {
      particle: { ...selectedLayer.particle, guidePath: [] },
    });
    setIsDrawingPath(false);
  }, [handleUpdateLayer, selectedLayer]);

  // Anchor Pick handler
  const handlePickAnchorPoint = useCallback(
    (anchorX: number, anchorY: number) => {
      if (!selectedLayerId) return;
      handleUpdateLayer(selectedLayerId, { anchorX, anchorY });
      setIsPickingAnchor(false);
      appendLog(`已设置锚点为 ${anchorX}% / ${anchorY}%。`);
    },
    [appendLog, handleUpdateLayer, selectedLayerId]
  );

  // Tyndall Light Placement handler
  const handlePlaceLightSource = useCallback(
    (originX: number, originY: number) => {
      if (selectedLayer && selectedLayer.type === 'light' && selectedLayer.light) {
        handleUpdateLayer(selectedLayer.id, {
          light: { ...selectedLayer.light, originX, originY },
        });
        appendLog(`已更新光源位置 ${originX}% / ${originY}%。`);
      } else {
        const count = layers.filter((l) => l.type === 'light').length;
        const newLight: EditorLayer = {
          id: `layer-light-${Date.now()}`,
          name: count === 0 ? '光源' : `光源 ${count + 1}`,
          type: 'light',
          visible: true,
          x: 0,
          y: 0,
          width: canvasWidth,
          height: canvasHeight,
          scale: 1,
          rotation: 0,
          flipX: false,
          flipY: false,
          opacity: 1,
          anchorX: 50,
          anchorY: 50,
          basic: createDefaultBasic(),
          sweep: createDefaultSweep(),
          glow: createDefaultGlow(),
          displacement: createDefaultDisplacement(),
          light: createDefaultTyndallLight(originX, originY),
        };
        setLayers((prev) => [newLight, ...prev]);
        setSelectedLayerId(newLight.id);
        setActiveTab('light');
        appendLog(`已添加丁达尔光斑「${newLight.name}」于 ${originX}% / ${originY}%。`);
      }
      setIsPickingLight(false);
    },
    [appendLog, canvasHeight, canvasWidth, handleUpdateLayer, layers, selectedLayer]
  );

  // Add Sequence Frame / 640+ VFX Library Layer
  const handleAddSequenceLayer = useCallback(
    (preset: SequenceLibraryItem) => {
      // Ensure preset frames are registered in sequenceLibrary and preloaded in imageCache
      setSequenceLibrary((prev) =>
        prev.some((item) => item.id === preset.id) ? prev : [...prev, preset]
      );
      const sz = preset.defaultSize || 140;
      const newLayer: EditorLayer = {
        id: `layer-seq-${preset.id}-${Date.now()}`,
        name: preset.name,
        type: 'sequence',
        visible: true,
        x: Math.round((canvasWidth - sz) / 2),
        y: Math.round((canvasHeight - sz) / 2),
        width: sz,
        height: sz,
        scale: 1,
        rotation: 0,
        flipX: false,
        flipY: false,
        opacity: 1,
        anchorX: 50,
        anchorY: 50,
        basic: createDefaultBasic(),
        sweep: createDefaultSweep(),
        glow: createDefaultGlow(),
        displacement: createDefaultDisplacement(),
        sequence: {
          presetId: preset.id,
          frameCount: preset.frameCount,
          speed: 1.0,
          opacity: 100,
          hue: 0,
          brightness: 100,
          playMode: 'loop',
          placement: 'front',
          blendMode: preset.blendMode,
          customFrames: preset.previewFrames,
        },
      };
      setLayers((prev) => [newLayer, ...prev]);
      setSelectedLayerId(newLayer.id);
      setActiveTab('sequence');
      appendLog(`已添加图层「${preset.name}」(${preset.frameCount} 帧)。`);
    },
    [appendLog, canvasHeight, canvasWidth]
  );

  // Helper: render & cache a fast <=96px WebP/PNG base64 thumbnail for rapid Gemini vision analysis
  const createLayerThumbnailBase64 = useCallback(
    async (src: string): Promise<{ base64: string; mimeType: string } | null> => {
      const cached = thumbnailCacheRef.current.get(src);
      if (cached) return cached;

      try {
        let img = imageCacheRef.current.get(src);
        if (!img || !img.complete || img.naturalWidth === 0) {
          img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error('Image load failed'));
            el.src = src;
          });
          imageCacheRef.current.set(src, img);
        }

        const maxDim = 96;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(16, Math.round((img.naturalWidth || 96) * scale));
        const h = Math.max(16, Math.round((img.naturalHeight || 96) * scale));

        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const ctx = off.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(img, 0, 0, w, h);

        let mimeType = 'image/webp';
        let dataUrl = off.toDataURL('image/webp', 0.72);
        if (!dataUrl.startsWith('data:image/webp')) {
          mimeType = 'image/png';
          dataUrl = off.toDataURL('image/png');
        }
        const commaIdx = dataUrl.indexOf(',');
        if (commaIdx === -1) return null;
        const result = { base64: dataUrl.slice(commaIdx + 1), mimeType };
        thumbnailCacheRef.current.set(src, result);
        return result;
      } catch {
        return null;
      }
    },
    []
  );

  // AI Auto-Animate: fast multimodal choreography with fresh motion & effects on every click
  const runAiAutoAnimate = useCallback(
    async (overrideLayers?: EditorLayer[]) => {
      const targetLayers = overrideLayers ?? layersRef.current;
      const imageLayers = targetLayers.filter((l) => l.type === 'image' && l.imageSrc);
      if (imageLayers.length === 0) {
        setAiError(
          locale === 'ar'
            ? 'لا توجد طبقات صور للتحليل.'
            : locale === 'en'
            ? 'No image layers available to analyze.'
            : '当前画布没有可供 AI 识别的图片图层。'
        );
        return;
      }

      const variationIndex = aiVariationRef.current++;
      const variationSeed = Math.floor(Math.random() * 1_000_000) + 1;

      setIsAiAnimating(true);
      setAiError(null);
      appendLog(`AI 正在快速生成第 ${variationIndex + 1} 套全新动效方案 (${imageLayers.length} 个图层)...`);

      try {
        const payloadLayers = await Promise.all(
          imageLayers.slice(0, 12).map(async (layer) => {
            const thumb = layer.imageSrc ? await createLayerThumbnailBase64(layer.imageSrc) : null;
            return {
              id: layer.id,
              name: layer.name,
              x: layer.x,
              y: layer.y,
              width: layer.width,
              height: layer.height,
              thumbnailBase64: thumb?.base64,
              mimeType: thumb?.mimeType,
            };
          })
        );

        const isOfflineDesktop =
          typeof window !== 'undefined' && window.location.protocol === 'app:';

        let plan: AiAnimationPlan | null = null;
        if (!isOfflineDesktop) {
          const resp = await fetch('/api/ai/animate-layers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              canvasWidth,
              canvasHeight,
              locale,
              variationIndex,
              variationSeed,
              layers: payloadLayers,
            }),
          });

          const data = (await resp.json().catch(() => ({}))) as {
            plan?: AiAnimationPlan;
            themeName?: string;
            offline?: boolean;
            error?: string;
          };

          if (resp.ok && data.plan) {
            plan = data.plan;
          } else if (!data.offline && resp.status !== 404) {
            throw new Error(data.error || `AI 请求失败 (HTTP ${resp.status})`);
          }
        }

        if (!plan) {
          const palettes = [
            { sweep: '#ffd86b', glow: '#ffe9a8', near: '#fff6d6', far: '#f5b942', seq: 'star1' },
            { sweep: '#38bdf8', glow: '#a855f7', near: '#e0f2fe', far: '#7c5cff', seq: 'lightning1' },
            { sweep: '#fb923c', glow: '#fde047', near: '#ffedd5', far: '#ef4444', seq: 'firework1' },
            { sweep: '#34d399', glow: '#fde68a', near: '#d1fae5', far: '#10b981', seq: 'burst_white_6f' },
          ];
          const theme = palettes[variationIndex % palettes.length];
          const shapes = ['arc', 'line', 'circle', 'vortex'] as const;
          const sweepShape = shapes[variationIndex % shapes.length];
          plan = {
            themeSummary:
              locale === 'ar'
                ? `تنسيق حركي أوفلاين ذكي #${variationIndex + 1}`
                : `Offline Smart Motion Preset #${variationIndex + 1}`,
            layerPlans: imageLayers.map((l, idx) => {
              const lower = l.name.toLowerCase();
              const isWing = /wing|feather|ear|翅膀|羽|جناح/.test(lower);
              const isFace = /face|avatar|portrait|head|脸|头|وجه/.test(lower);
              if (isFace) {
                return {
                  layerId: l.id,
                  recognizedAs: locale === 'ar' ? 'شخصية / وجه (ثابت)' : 'Portrait (Still)',
                  basic: { floatEnabled: false, swayEnabled: false, scaleEnabled: false, rotateEnabled: false, wingEnabled: false },
                  sweep: { enabled: false },
                  glow: { enabled: false },
                  displacement: { enabled: false },
                };
              }
              return {
                layerId: l.id,
                recognizedAs: isWing
                  ? locale === 'ar' ? 'جناح / ريشة' : 'Wing / Ornament'
                  : locale === 'ar' ? 'إطار / وسام متوهج' : 'Frame / Badge',
                basic: {
                  floatEnabled: false,
                  swayEnabled: !isWing && idx % 2 === 0,
                  swaySpeed: 1.0,
                  swayAmplitude: 3,
                  scaleEnabled: !isWing,
                  scaleSpeed: 1.1,
                  scaleAmplitude: 0.035,
                  rotateEnabled: false,
                  wingEnabled: isWing,
                  wingSpeed: 1.25,
                  wingAmplitude: 9,
                  wingSoftness: 68,
                },
                sweep: {
                  enabled: true,
                  clipped: true,
                  shape: sweepShape,
                  color: theme.sweep,
                  speed: 1.15,
                  width: 48,
                  angle: -25 + (idx % 3) * 15,
                  feather: 18,
                  brighten: true,
                  sparkleGrain: idx % 2 === 1,
                },
                glow: {
                  enabled: true,
                  primaryColor: theme.glow,
                  intensity: 1.1,
                  rayCount: 8,
                  rayLength: 22,
                  dynamicFlicker: true,
                },
                displacement: { enabled: false },
              };
            }),
            particles: [
              {
                name: 'AI Sparkles',
                sourceLayerId: imageLayers[0]?.id,
                mode: 'emit',
                shape: 'sparkle',
                color: theme.sweep,
                count: 24,
                size: 7,
                speed: 1.0,
                guidePath: [
                  { x: Math.round(canvasWidth * 0.25), y: Math.round(canvasHeight * 0.7) },
                  { x: Math.round(canvasWidth * 0.5), y: Math.round(canvasHeight * 0.4) },
                  { x: Math.round(canvasWidth * 0.75), y: Math.round(canvasHeight * 0.22) },
                ],
              },
            ],
            tyndallLight: {
              enabled: true,
              originX: 35,
              originY: 26,
              rayCount: 4,
              length: Math.round(canvasWidth * 0.75),
              direction: 55,
              spreadAngle: 55,
              intensity: 75,
              nearColor: theme.near,
              farColor: theme.far,
            },
            sequences: [
              {
                presetId: theme.seq,
                x: Math.round(canvasWidth * 0.55),
                y: Math.round(canvasHeight * 0.14),
                size: 110,
                rotation: 0,
                opacity: 90,
              },
            ],
          };
        }

        const { layers: nextLayers, recognitions } = applyAiAnimationPlan(
          targetLayers,
          plan,
          sequenceLibrary,
          canvasWidth,
          canvasHeight
        );

        setLayers(nextLayers);
        layersRef.current = nextLayers;

        const nextSelected =
          nextLayers.find((l) => l.id === selectedLayerId) ??
          nextLayers.find((l) => l.type === 'image' && (l.sweep.enabled || l.glow.enabled || l.basic.wingEnabled || l.basic.swayEnabled)) ??
          nextLayers.find((l) => l.type === 'image') ??
          nextLayers[0] ??
          null;

        setSelectedLayerId(nextSelected?.id ?? null);
        if (nextSelected) {
          if (nextSelected.type === 'particle') setActiveTab('particle');
          else if (nextSelected.type === 'light') setActiveTab('light');
          else if (nextSelected.type === 'sequence') setActiveTab('sequence');
          else if (nextSelected.sweep.enabled) setActiveTab('sweep');
          else if (nextSelected.glow.enabled) setActiveTab('glow');
          else setActiveTab('basic');
        }
        setIsPlaying(true);

        if (plan?.themeSummary) {
          appendLog(`AI 动效方案 #${variationIndex + 1}：${plan.themeSummary}`);
        }
        recognitions.forEach((rec) => {
          appendLog(`AI 识别「${rec.layerName}」→ ${rec.recognizedAs}`);
        });

        showToastMsg(
          locale === 'ar'
            ? `تم توليد حركة جديدة #${variationIndex + 1} (${recognitions.length} طبقات) — اضغط على أي طبقة للتحكم بتأثيراتها`
            : locale === 'en'
            ? `Generated fresh style #${variationIndex + 1} for ${recognitions.length} layers`
            : `已生成第 ${variationIndex + 1} 套全新动效（${recognitions.length} 个图层），点击任意图层即可精细调节`
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'AI 动效生成失败';
        setAiError(msg);
        appendLog(`AI 动效识别失败：${msg}`);
      } finally {
        setIsAiAnimating(false);
      }
    },
    [appendLog, canvasHeight, canvasWidth, createLayerThumbnailBase64, locale, selectedLayerId, sequenceLibrary, showToastMsg]
  );

  // Upload custom PNG/WebP/SVG images OR binary .svga files as layers (optionally auto-animating with AI)
  const handleImportImageFiles = useCallback(
    (files: FileList, autoAnimateWithAi = false) => {
      const fileArr = Array.from(files);
      if (fileArr.length === 0) return;

      Promise.all(
        fileArr.map(async (file): Promise<EditorLayer[]> => {
          if (isSvgaFile(file)) {
            try {
              const imported = await importSvgaFileAsLayers(file, canvasWidth, canvasHeight, {
                mode: 'layer',
                exactSize: false,
              });
              if (layersRef.current.length === 0) {
                setDurationSec(imported.durationSec);
                setSourceFps(imported.fps);
                setSourceFrameCount(imported.frameCount);
              }
              showToastMsg(
                locale === 'ar'
                  ? `تم استيراد SVGA (${imported.fps} FPS • ${imported.frameCount} إطار • ${imported.durationSec}ث) — ${imported.layers.length} طبقة`
                  : locale === 'en'
                  ? `Imported SVGA (${imported.fps} FPS • ${imported.frameCount}F • ${imported.durationSec}s) — ${imported.layers.length} layer(s)`
                  : `已导入 SVGA（${imported.fps}FPS • ${imported.frameCount}帧 • ${imported.durationSec}s • ${imported.layers.length} 图层）`
              );
              return imported.layers;
            } catch (err) {
              const isV1 = err instanceof Error && err.message === 'SVGA_V1';
              showToastMsg(
                isV1
                  ? locale === 'ar'
                    ? 'ملف SVGA 1.0 قديم (ZIP) غير مدعوم. يرجى استخدام SVGA 2.0.'
                    : locale === 'en'
                    ? 'Legacy SVGA 1.0 (ZIP) is not supported. Use SVGA 2.0.'
                    : '暂不支持旧版 SVGA 1.0 (ZIP)，请使用 SVGA 2.0。'
                  : locale === 'ar'
                  ? 'تعذر قراءة ملف SVGA أو أنه تالف.'
                  : locale === 'en'
                  ? 'Failed to decode .svga file.'
                  : '无法解析 SVGA 文件。'
              );
              return [];
            }
          }

          return new Promise<EditorLayer[]>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const src = typeof reader.result === 'string' ? reader.result : '';
              if (!src) {
                resolve([]);
                return;
              }
              const img = new Image();
              img.onload = () => {
                imageCacheRef.current.set(src, img);
                const maxDim = Math.min(canvasWidth * 0.72, canvasHeight * 0.72);
                const ratio = Math.min(
                  1,
                  maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
                );
                const w = Math.max(40, Math.round((img.naturalWidth || 120) * ratio));
                const h = Math.max(40, Math.round((img.naturalHeight || 120) * ratio));
                const layerName = file.name.replace(/\.[^.]+$/, '');
                resolve([
                  {
                    id: `layer-upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    name: layerName,
                    type: 'image',
                    visible: true,
                    imageSrc: src,
                    x: Math.round((canvasWidth - w) / 2),
                    y: Math.round((canvasHeight - h) / 2),
                    width: w,
                    height: h,
                    scale: 1,
                    rotation: 0,
                    flipX: false,
                    flipY: false,
                    opacity: 1,
                    anchorX: 50,
                    anchorY: 50,
                    basic: createDefaultBasic(),
                    sweep: createDefaultSweep(),
                    glow: createDefaultGlow(),
                    displacement: createDefaultDisplacement(),
                  },
                ]);
              };
              img.onerror = () => resolve([]);
              img.src = src;
            };
            reader.onerror = () => resolve([]);
            reader.readAsDataURL(file);
          });
        })
      ).then((nested) => {
        const valid = nested.flat();
        if (valid.length === 0) return;

        const nextLayers = [...valid, ...layersRef.current];
        setLayers(nextLayers);
        layersRef.current = nextLayers;
        setSelectedLayerId(valid[0].id);
        setCacheTick((t) => t + 1);
        valid.forEach((layer) => {
          appendLog(`已导入本地图层「${layer.name}」(${layer.width}×${layer.height})。`);
        });

        if (autoAnimateWithAi) {
          void runAiAutoAnimate(nextLayers);
        }
      });
    },
    [appendLog, canvasHeight, canvasWidth, locale, runAiAutoAnimate, showToastMsg]
  );

  // Import any image(s) or .svga file at 100% exact native pixel dimensions & aspect ratio and align canvas size
  const handleImportImageExactSize = useCallback(
    (files: FileList) => {
      const fileArr = Array.from(files);
      if (fileArr.length === 0) return;

      // If uploading .svga file(s), decode directly at 1:1 native SVGA dimensions
      const svgaFiles = fileArr.filter(isSvgaFile);
      const imageFiles = fileArr.filter((f) => !isSvgaFile(f));

      if (svgaFiles.length > 0 && imageFiles.length === 0) {
        void Promise.all(
          svgaFiles.map((f) =>
            importSvgaFileAsLayers(f, canvasWidth, canvasHeight, {
              mode: 'project',
              exactSize: true,
            }).catch((err) => {
              const isV1 = err instanceof Error && err.message === 'SVGA_V1';
              showToastMsg(
                isV1
                  ? locale === 'ar'
                    ? 'ملف SVGA 1.0 قديم (ZIP) غير مدعوم. يرجى استخدام SVGA 2.0.'
                    : locale === 'en'
                    ? 'Legacy SVGA 1.0 (ZIP) is not supported. Use SVGA 2.0.'
                    : '暂不支持旧版 SVGA 1.0 (ZIP)，请使用 SVGA 2.0。'
                  : locale === 'ar'
                  ? 'تعذر قراءة ملف SVGA أو أنه تالف.'
                  : locale === 'en'
                  ? 'Failed to decode .svga file.'
                  : '无法解析 SVGA 文件。'
              );
              return null;
            })
          )
        ).then((results) => {
          const valid = results.filter((r): r is NonNullable<typeof r> => r !== null);
          if (valid.length === 0) return;
          const first = valid[0];
          const allNewLayers = valid.flatMap((r) => r.layers);
          setCanvasWidth(first.canvasWidth);
          setCanvasHeight(first.canvasHeight);
          setDurationSec(first.durationSec);
          setSourceFps(first.fps);
          setSourceFrameCount(first.frameCount);
          const nextLayers = [...allNewLayers, ...layersRef.current];
          setLayers(nextLayers);
          layersRef.current = nextLayers;
          setSelectedLayerId(allNewLayers[0]?.id ?? null);
          setCacheTick((t) => t + 1);
          showToastMsg(
            locale === 'ar'
              ? `تم استيراد SVGA (${first.canvasWidth}×${first.canvasHeight} • ${first.fps} FPS • ${first.frameCount} إطار • ${first.durationSec}ث) — ${allNewLayers.length} طبقة`
              : locale === 'en'
              ? `Imported SVGA (${first.canvasWidth}×${first.canvasHeight} • ${first.fps} FPS • ${first.frameCount}F • ${first.durationSec}s) — ${allNewLayers.length} layer(s)`
              : `已按原始尺寸导入 SVGA（${first.canvasWidth}×${first.canvasHeight} • ${first.fps}FPS • ${first.frameCount}帧 • ${first.durationSec}s • ${allNewLayers.length} 图层）`
          );
          appendLog(`Imported SVGA "${first.canvasName}" (${first.canvasWidth}×${first.canvasHeight}, ${first.fps} FPS, ${first.frameCount} frames, ${first.durationSec}s, ${allNewLayers.length} layers).`);
        });
        return;
      }

      Promise.all(
        fileArr.map(
          (file) =>
            new Promise<{
              file: File;
              src: string;
              naturalW: number;
              naturalH: number;
            } | null>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => {
                const src = typeof reader.result === 'string' ? reader.result : '';
                if (!src) {
                  resolve(null);
                  return;
                }
                const img = new Image();
                img.onload = () => {
                  imageCacheRef.current.set(src, img);
                  resolve({
                    file,
                    src,
                    naturalW: Math.max(1, Math.round(img.naturalWidth || 420)),
                    naturalH: Math.max(1, Math.round(img.naturalHeight || 420)),
                  });
                };
                img.onerror = () => resolve(null);
                img.src = src;
              };
              reader.onerror = () => resolve(null);
              reader.readAsDataURL(file);
            })
        )
      ).then((loaded) => {
        const valid = loaded.filter(
          (item): item is { file: File; src: string; naturalW: number; naturalH: number } =>
            item !== null
        );
        if (valid.length === 0) return;

        const targetW = valid[0].naturalW;
        const targetH = valid[0].naturalH;

        const created: EditorLayer[] = valid.map((item) => {
          const layerName = item.file.name.replace(/\.[^.]+$/, '');
          return {
            id: `layer-exact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: layerName,
            type: 'image',
            visible: true,
            imageSrc: item.src,
            x: Math.round((targetW - item.naturalW) / 2),
            y: Math.round((targetH - item.naturalH) / 2),
            width: item.naturalW,
            height: item.naturalH,
            scale: 1,
            rotation: 0,
            flipX: false,
            flipY: false,
            opacity: 1,
            anchorX: 50,
            anchorY: 50,
            basic: createDefaultBasic(),
            sweep: createDefaultSweep(),
            glow: createDefaultGlow(),
            displacement: createDefaultDisplacement(),
          };
        });

        setCanvasWidth(targetW);
        setCanvasHeight(targetH);

        const nextLayers = [...created, ...layersRef.current];
        setLayers(nextLayers);
        layersRef.current = nextLayers;
        setSelectedLayerId(created[0].id);
        setCacheTick((t) => t + 1);

        created.forEach((layer) => {
          appendLog(
            `已按原图 1:1 尺寸导入「${layer.name}」(${layer.width}×${layer.height}) 并匹配画布大小。`
          );
        });

        showToastMsg(
          locale === 'ar'
            ? `تم استيراد الصورة بنفس المقاس والأبعاد (${targetW}×${targetH})`
            : locale === 'en'
            ? `Imported at exact image size & aspect (${targetW}×${targetH})`
            : `已按原图尺寸与比例导入 (${targetW}×${targetH})`
        );
      });
    },
    [appendLog, canvasHeight, canvasWidth, locale, showToastMsg]
  );

  // Upload custom PNG frames as a new sequence library item + layer
  const handleUploadCustomSequence = useCallback(
    (files: FileList) => {
      const sorted = Array.from(files).sort((a, b) => a.name.localeCompare(b.name));
      Promise.all(
        sorted.map(
          (f) =>
            new Promise<string>((resolve) => {
              const r = new FileReader();
              r.onload = () => resolve(typeof r.result === 'string' ? r.result : '');
              r.readAsDataURL(f);
            })
        )
      ).then((urls) => {
        const valid = urls.filter(Boolean);
        if (valid.length === 0) return;
        const customItem: SequenceLibraryItem = {
          id: `custom-seq-${Date.now()}`,
          name: sorted[0].name.replace(/\.[^.]+$/, ''),
          frameCount: valid.length,
          previewFrames: valid,
          defaultSize: 150,
        };
        setSequenceLibrary((prev) => [...prev, customItem]);
        handleAddSequenceLayer(customItem);
      });
    },
    [handleAddSequenceLayer]
  );

  // Config Save / Reuse / Clear
  const handleSaveConfig = useCallback(() => {
    const config: ProjectConfig = {
      canvasName,
      canvasWidth,
      canvasHeight,
      fps: 24,
      durationSec,
      layers,
    };
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
      appendLog(`已保存当前画布「${canvasName}」配置（${layers.length} 个图层）。`);
      showToastMsg('配置已保存至本地工作区');
    } catch {
      appendLog('保存配置失败：本地存储空间不足。');
    }
  }, [appendLog, canvasHeight, canvasName, canvasWidth, durationSec, layers, showToastMsg]);

  const handleReuseConfig = useCallback(() => {
    try {
      const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (!raw) {
        showToastMsg('尚未找到已保存的配置');
        return;
      }
      const parsed = JSON.parse(raw) as ProjectConfig;
      setCanvasName(parsed.canvasName || '头像框');
      if (parsed.canvasWidth && parsed.canvasWidth >= 100) {
        setCanvasWidth(Math.round(parsed.canvasWidth));
      }
      if (parsed.canvasHeight && parsed.canvasHeight >= 100) {
        setCanvasHeight(Math.round(parsed.canvasHeight));
      }
      if (parsed.durationSec && parsed.durationSec >= 0.5) {
        setDurationSec(parsed.durationSec);
      }
      setLayers(parsed.layers || []);
      setSelectedLayerId(parsed.layers?.[0]?.id ?? null);
      appendLog(`已复用保存的配置「${parsed.canvasName}」。`);
      showToastMsg('已成功加载保存的配置');
    } catch {
      showToastMsg('读取配置失败');
    }
  }, [appendLog, showToastMsg]);

  const handleClearConfig = useCallback(() => {
    setLayers((prev) =>
      prev
        .filter((l) => l.type === 'image')
        .map((l) => resetLayerEffects(l))
    );
    appendLog('已清空所有特效与辅助图层。');
    showToastMsg('已清空所有动效配置');
  }, [appendLog, showToastMsg]);

  const handleCanvasSizeChange = useCallback(
    (nextW: number, nextH: number, scaleContent: boolean) => {
      const safeW = Math.max(100, Math.min(2000, Math.round(nextW)));
      const safeH = Math.max(100, Math.min(2000, Math.round(nextH)));
      if (safeW === canvasWidth && safeH === canvasHeight) return;

      setLayers((prev) =>
        resizeLayersForCanvas(prev, canvasWidth, canvasHeight, safeW, safeH, scaleContent)
      );
      setCanvasWidth(safeW);
      setCanvasHeight(safeH);
      appendLog(`已调整项目画布尺寸为 ${safeW}×${safeH}。`);
      showToastMsg(
        locale === 'ar'
          ? `تم تحديث مقاس المشروع إلى ${safeW}×${safeH}`
          : locale === 'en'
          ? `Project size updated to ${safeW}×${safeH}`
          : `项目画布已调整为 ${safeW}×${safeH}`
      );
    },
    [appendLog, canvasHeight, canvasWidth, locale, showToastMsg]
  );

  const handleSyncPreset = useCallback(
    (mode: 'clean' | 'showcase') => {
      const next = mode === 'clean' ? buildFigmaCleanPreset(art) : buildShowcasePreset(art);
      setCanvasName(next.canvasName);
      setCanvasWidth(next.canvasWidth);
      setCanvasHeight(next.canvasHeight);
      setLayers(next.layers);
      setSelectedLayerId(next.layers[0]?.id ?? null);
      setActiveTab(mode === 'clean' ? 'basic' : 'sequence');
      appendLog(
        mode === 'clean'
          ? '已导入 5 个 Figma 原始图层。'
          : '已同步 VIP5 头像框完整动效工程（10 图层）。'
      );
      showToastMsg(
        mode === 'clean' ? '已导入 5 个 Figma 图层' : '已加载完整动效工程'
      );
    },
    [appendLog, art, showToastMsg]
  );

  // Export ONLY a single cleaned transparent Fire/VFX effect as a standalone SVGA 2.0 file
  const handleExportStandaloneVfx = useCallback(
    async (preset: SequenceLibraryItem, vfxW: number, vfxH: number) => {
      setIsExporting(true);
      try {
        // Ensure all cleaned PNG frames are loaded into an image map before compiling
        const localCache = new Map(imageCacheRef.current);
        await Promise.all(
          preset.previewFrames.map(
            (url) =>
              new Promise<void>((resolve) => {
                const existing = localCache.get(url);
                if (existing && existing.complete && existing.naturalWidth > 0) {
                  resolve();
                  return;
                }
                const img = new Image();
                img.onload = () => {
                  localCache.set(url, img);
                  imageCacheRef.current.set(url, img);
                  resolve();
                };
                img.onerror = () => resolve();
                img.src = url;
              })
          )
        );

        const stageW = Math.max(120, Math.round(vfxW));
        const stageH = Math.max(120, Math.round(vfxH));
        const standaloneLayer: EditorLayer = {
          id: `standalone-vfx-${Date.now()}`,
          name: preset.name,
          type: 'sequence',
          visible: true,
          x: 0,
          y: 0,
          width: stageW,
          height: stageH,
          scale: 1,
          rotation: 0,
          flipX: false,
          flipY: false,
          opacity: 1,
          anchorX: 50,
          anchorY: 50,
          basic: createDefaultBasic(),
          sweep: createDefaultSweep(),
          glow: createDefaultGlow(),
          displacement: createDefaultDisplacement(),
          sequence: {
            presetId: preset.id,
            frameCount: preset.frameCount,
            speed: 1.0,
            opacity: 100,
            hue: 0,
            brightness: 100,
            playMode: 'loop',
            placement: 'front',
            customFrames: preset.previewFrames,
          },
        };

        const standaloneDur = Math.max(1.0, Number((preset.frameCount / 12).toFixed(1)));
        const summary = await compileProjectToSvga({
          canvasName: `${preset.name}_vfx`,
          canvasWidth: stageW,
          canvasHeight: stageH,
          durationSec: standaloneDur,
          qualityMode,
          layers: [standaloneLayer],
          imageCache: localCache,
          sequenceLibrary: [preset],
        });

        setExportSummary(summary);
        appendLog(
          `已单独导出透明特效「${preset.name}」为 SVGA 2.0：${Math.round(summary.fileSizeBytes / 1024)} KB。`
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '独立特效导出失败';
        appendLog(`独立特效导出失败：${msg}`);
        showToastMsg(msg);
      } finally {
        setIsExporting(false);
      }
    },
    [appendLog, qualityMode, showToastMsg]
  );

  // Real SVGA 2.0 binary compilation with full effect baking (sweep, glow, displacement, particles, light, sequences)
  const handleExportSvga = useCallback(async () => {
    setIsExporting(true);
    try {
      const summary = await compileProjectToSvga({
        canvasName,
        canvasWidth,
        canvasHeight,
        durationSec,
        sourceFps,
        sourceFrameCount,
        qualityMode,
        layers,
        imageCache: imageCacheRef.current,
        sequenceLibrary,
      });

      setExportSummary(summary);
      appendLog(
        `SVGA 2.0 导出完成：${Math.round(summary.fileSizeBytes / 1024)} KB • ${summary.fps} FPS • ${summary.frames} 帧，预估内存 ${summary.memoryEstimateMB} MB。`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'SVGA 导出失败';
      appendLog(`SVGA 编译失败：${msg}`);
      showToastMsg(`SVGA 导出失败：${msg}`);
    } finally {
      setIsExporting(false);
    }
  }, [appendLog, canvasHeight, canvasName, canvasWidth, durationSec, layers, qualityMode, sequenceLibrary, showToastMsg, sourceFps, sourceFrameCount]);

  const recordUndoSnapshot = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-24),
      {
        layers: layersRef.current,
        sequenceLibrary,
        selectedLayerId,
      },
    ]);
    setRedoStack([]);
  }, [selectedLayerId, sequenceLibrary]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    const currentSnapshot = {
      layers: layersRef.current,
      sequenceLibrary,
      selectedLayerId,
    };
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((rPrev) => [...rPrev.slice(-24), currentSnapshot]);
    setLayers(last.layers);
    layersRef.current = last.layers;
    setSequenceLibrary(last.sequenceLibrary);
    setSelectedLayerId(last.selectedLayerId);
    setCacheTick((t) => t + 1);
    showToastMsg(locale === 'ar' ? 'تم التراجع عن آخر تعديل' : locale === 'en' ? 'Undid last change' : '已撤销上一步');
  }, [locale, selectedLayerId, sequenceLibrary, showToastMsg, undoStack]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const currentSnapshot = {
      layers: layersRef.current,
      sequenceLibrary,
      selectedLayerId,
    };
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((uPrev) => [...uPrev.slice(-24), currentSnapshot]);
    setLayers(next.layers);
    layersRef.current = next.layers;
    setSequenceLibrary(next.sequenceLibrary);
    setSelectedLayerId(next.selectedLayerId);
    setCacheTick((t) => t + 1);
    showToastMsg(locale === 'ar' ? 'تمت إعادة التعديل' : locale === 'en' ? 'Redid change' : '已重做');
  }, [locale, redoStack, selectedLayerId, sequenceLibrary, showToastMsg]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRedo, handleUndo]);

  const handleOpenAiEffects = useCallback(() => {
    try {
      const stageCanvas = document.querySelector('canvas');
      if (stageCanvas instanceof HTMLCanvasElement && stageCanvas.width > 0 && stageCanvas.height > 0) {
        setAiEffectsSnapshot(stageCanvas.toDataURL('image/png'));
      } else {
        setAiEffectsSnapshot(null);
      }
    } catch {
      setAiEffectsSnapshot(null);
    }
    setShowAiEffectsModal(true);
  }, []);

  const handleApplyAiEffects = useCallback(
    ({ frontLayers, backLayers, newSequenceItems, summary }: AiEffectsApplyPayload) => {
      const addedTotal = frontLayers.length + backLayers.length;
      if (addedTotal === 0) return;

      recordUndoSnapshot();

      if (newSequenceItems.length > 0) {
        setSequenceLibrary((prev) => [...prev, ...newSequenceItems]);
      }

      setLayers((prev) => {
        const next = [...frontLayers, ...prev, ...backLayers];
        layersRef.current = next;
        return next;
      });

      const firstAdded = frontLayers[0] ?? backLayers[0] ?? null;
      if (firstAdded) {
        setSelectedLayerId(firstAdded.id);
        if (firstAdded.type === 'particle') setActiveTab('particle');
        else if (firstAdded.type === 'light') setActiveTab('light');
        else if (firstAdded.type === 'lightning') setActiveTab('lightning');
        else if (firstAdded.type === 'sequence') setActiveTab('sequence');
      }
      setIsPlaying(true);
      setCacheTick((t) => t + 1);
      appendLog(summary);
      showToastMsg(
        locale === 'ar'
          ? `تمت إضافة ${addedTotal} طبقة تأثير متحرك إلى المشروع (يمكنك التراجع بـ Ctrl+Z)`
          : locale === 'en'
          ? `Added ${addedTotal} animated effect layer(s) (Ctrl+Z to undo)`
          : `已添加 ${addedTotal} 个动态特效图层（Ctrl+Z 可撤销）`
      );
      setShowAiEffectsModal(false);
    },
    [appendLog, locale, recordUndoSnapshot, showToastMsg]
  );

  const handleOpenSourcePicker = useCallback((file?: File | null) => {
    setShowAiEffectsModal(false);
    if (file) {
      setSourcePickerInitialFile(file);
    }
    setShowSourcePicker(true);
  }, []);

  const handleAddExtractedLayers = useCallback(
    ({ frontLayers, backLayers, newSequenceItems, mode, count, sourceName }: SourceLayersAddPayload) => {
      if (count === 0) return;

      recordUndoSnapshot();

      if (newSequenceItems.length > 0) {
        setSequenceLibrary((prev) => [...prev, ...newSequenceItems]);
      }

      setLayers((prev) => {
        const next = [...frontLayers, ...prev, ...backLayers];
        layersRef.current = next;
        return next;
      });

      const firstAdded = frontLayers[0] ?? backLayers[0] ?? null;
      if (firstAdded) {
        setSelectedLayerId(firstAdded.id);
        if (firstAdded.type === 'particle') setActiveTab('particle');
        else if (firstAdded.type === 'light') setActiveTab('light');
        else if (firstAdded.type === 'lightning') setActiveTab('lightning');
        else if (firstAdded.type === 'sequence') setActiveTab('sequence');
      }
      setIsPlaying(true);
      setCacheTick((t) => t + 1);
      appendLog(
        mode === 'merged_single'
          ? `Extracted merged single layer from "${sourceName}".`
          : `Extracted ${count} separate layers from "${sourceName}".`
      );
      showToastMsg(
        locale === 'ar'
          ? mode === 'merged_single'
            ? `تمت إضافة الطبقة المدمجة من «${sourceName}» إلى المشروع الأساسي! (Ctrl+Z للتراجع)`
            : `تمت إضافة ${count} طبقة من «${sourceName}» إلى المشروع الأساسي! (Ctrl+Z للتراجع)`
          : mode === 'merged_single'
          ? `Added merged single layer from "${sourceName}"! (Ctrl+Z to undo)`
          : `Added ${count} layer(s) from "${sourceName}"! (Ctrl+Z to undo)`
      );
    },
    [appendLog, locale, recordUndoSnapshot, showToastMsg]
  );

  const handleImportSvgaFromAssistant = useCallback(
    (file: File) => {
      handleOpenSourcePicker(file);
    },
    [handleOpenSourcePicker]
  );

  return (
    <div className="h-full w-full overflow-hidden flex flex-col bg-[#07070a] text-slate-100">
      <TopBar
        locale={locale}
        onLocaleChange={setLocale}
        qualityMode={qualityMode}
        onQualityModeChange={setQualityMode}
        onExportSvga={handleExportSvga}
        isExporting={isExporting}
        themeAccent={siteTheme.accent}
        onOpenThemeCustomizer={() => setShowThemeCustomizer((v) => !v)}
        onSaveProject={handleSaveProject}
        onOpenProjectFile={(file) => void handleOpenProjectFile(file)}
        onOpenAiEffects={handleOpenAiEffects}
        onOpenSourcePicker={() => handleOpenSourcePicker()}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <LayerSidebar
          locale={locale}
          layers={layers}
          selectedLayerId={selectedLayerId}
          copiedBundle={copiedBundle}
          logs={logs}
          isAiAnimating={isAiAnimating}
          aiError={aiError}
          onAiAutoAnimate={() => void runAiAutoAnimate()}
          onDismissAiError={() => setAiError(null)}
          onSelectLayer={handleSelectLayer}
          onToggleVisible={handleToggleVisible}
          onMoveLayer={handleMoveLayer}
          onReorderLayer={handleReorderLayer}
          onResetLayer={handleResetLayer}
          onDeleteLayer={handleDeleteLayer}
          onClearAllLayers={handleClearAllLayers}
          onCopyEffects={handleCopyEffects}
          onPasteEffects={handlePasteEffects}
          onDuplicateLayer={handleDuplicateLayer}
          onMirrorLayer={handleMirrorLayer}
          onFlipLayer={handleFlipLayer}
          onSetLayerParent={handleSetLayerParent}
          onOpenSyncModal={() => setShowSyncModal(true)}
          onImportImageFiles={(files) => handleImportImageFiles(files, false)}
          onImportImageExactSize={handleImportImageExactSize}
          onReplaceLayerImage={handleReplaceLayerImage}
        />

        <StageViewport
          locale={locale}
          canvasName={canvasName}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          durationSec={durationSec}
          sourceFps={sourceFps}
          sourceFrameCount={sourceFrameCount}
          layers={layers}
          selectedLayerId={selectedLayerId}
          isPlaying={isPlaying && !exportSummary}
          hostActive={hostViewActive || isExporting}
          bgMode={bgMode}
          isDrawingPath={isDrawingPath}
          isPickingAnchor={isPickingAnchor}
          isPickingLight={isPickingLight}
          canvasTool={canvasTool}
          imageCache={imageCacheRef.current}
          sequenceLibrary={sequenceLibrary}
          onCanvasNameChange={setCanvasName}
          onCanvasSizeChange={handleCanvasSizeChange}
          onDurationChange={(sec) => {
            setDurationSec(sec);
            setSourceFrameCount(null);
            appendLog(`已将项目时长设置为 ${sec} 秒。`);
          }}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onBgModeChange={setBgMode}
          onSelectLayer={handleSelectLayer}
          onUpdateLayer={handleUpdateLayer}
          onAddPathPoint={handleAddPathPoint}
          onFinishPathDraw={handleFinishPathDraw}
          onCancelInteractiveMode={() => {
            setIsDrawingPath(false);
            setIsPickingAnchor(false);
            setIsPickingLight(false);
            setCanvasTool('select');
          }}
          onPickAnchorPoint={handlePickAnchorPoint}
          onPlaceLightSource={handlePlaceLightSource}
          onFinishCanvasTool={handleFinishCanvasTool}
          onSetCanvasTool={handleSetCanvasTool}
          onAddSkeletonJoint={handleAddSkeletonJoint}
          onAddHairMaskPoint={handleAddHairMaskPoint}
          onAddHairPathPoint={handleAddHairPathPoint}
          onAddFlamePathPoint={handleAddFlamePathPoint}
          onAddLightningSegment={handleAddLightningSegment}
          onSaveConfig={handleSaveConfig}
          onReuseConfig={handleReuseConfig}
          onClearConfig={handleClearConfig}
          onFlipSelected={handleFlipSelected}
          onImportImageExactSize={handleImportImageExactSize}
          onExtractRegionLayer={handleExtractRegionLayer}
        />

        {showSourcePicker ? (
          <SourceLayerPickerPanel
            locale={locale}
            targetCanvasW={canvasWidth}
            targetCanvasH={canvasHeight}
            defaultDurationSec={durationSec}
            initialFile={sourcePickerInitialFile}
            onConsumeInitialFile={() => setSourcePickerInitialFile(null)}
            onClose={() => setShowSourcePicker(false)}
            onAddLayers={handleAddExtractedLayers}
          />
        ) : (
          <EffectsPanel
            locale={locale}
            canvasWidth={canvasWidth}
            canvasHeight={canvasHeight}
            activeTab={activeTab}
            onTabChange={(tab) => {
              setCanvasTool('select');
              setActiveTab(tab);
            }}
            selectedLayer={selectedLayer}
            allLayers={layers}
            sequenceLibrary={sequenceLibrary}
            isDrawingPath={isDrawingPath}
            isPickingAnchor={isPickingAnchor}
            isPickingLight={isPickingLight}
            canvasTool={canvasTool}
            onSetCanvasTool={handleSetCanvasTool}
            onStartNewHairPath={handleStartNewHairPath}
            onStartNewFlamePath={handleStartNewFlamePath}
            onAddLightningLayer={handleAddLightningLayer}
            onUpdateLayer={handleUpdateLayer}
            onTogglePickAnchor={() => {
              setIsDrawingPath(false);
              setIsPickingLight(false);
              setCanvasTool('select');
              setIsPickingAnchor((v) => !v);
            }}
            onAddParticleLayer={handleAddParticleLayer}
            onStartDrawPath={handleStartDrawPath}
            onFinishDrawPath={handleFinishPathDraw}
            onClearGuidePath={handleClearGuidePath}
            onStartPickLight={() => {
              setIsDrawingPath(false);
              setIsPickingAnchor(false);
              setCanvasTool('select');
              setIsPickingLight(true);
            }}
            onAddSequenceLayer={handleAddSequenceLayer}
            onExportStandaloneVfx={handleExportStandaloneVfx}
            onUploadCustomSequence={handleUploadCustomSequence}
            onDeleteLayer={handleDeleteLayer}
            onDecomposeLayer={handleDecomposeLayer}
            onExtractRegionLayer={handleExtractRegionLayer}
          />
        )}
      </div>

      {/* Subtle Toast matching bottom-center Figma sync toast in video 0:07 */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg bg-[#1b1f2e] border border-[#343b54] text-[12.5px] text-white shadow-2xl"
        >
          {toast}
        </div>
      )}

      {showSyncModal && (
        <FigmaSyncModal
          locale={locale}
          onClose={() => setShowSyncModal(false)}
          onSyncPreset={handleSyncPreset}
          onImportFiles={handleImportImageFiles}
        />
      )}

      {exportSummary && (
        <ExportSvgaModal
          locale={locale}
          summary={exportSummary}
          onClose={() => setExportSummary(null)}
          onLog={appendLog}
        />
      )}

      {showThemeCustomizer && (
        <ThemeCustomizerModal
          locale={locale}
          theme={siteTheme}
          onChangeTheme={setSiteTheme}
          onClose={() => setShowThemeCustomizer(false)}
        />
      )}

      {showAiEffectsModal && (
        <AiEffectsAssistantModal
          locale={locale}
          layers={layers}
          selectedLayerId={selectedLayerId}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          durationSec={durationSec}
          canvasSnapshotDataUrl={aiEffectsSnapshot}
          onClose={() => setShowAiEffectsModal(false)}
          onApplyEffects={handleApplyAiEffects}
          onImportSvgaFile={handleImportSvgaFromAssistant}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
        />
      )}
    </div>
  );
}
