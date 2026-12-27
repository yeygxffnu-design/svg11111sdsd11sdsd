import React, { useEffect, useMemo, useState } from 'react';
import {
  Move,
  Sparkles,
  Sun,
  SunMedium,
  Wand2,
  Film,
  Waves,
  Plus,
  Shuffle,
  Trash2,
  Upload,
  Search,
  Globe,
  Bone,
  Zap,
  Flame,
  Lasso,
  FlipHorizontal2,
  FlipVertical2,
} from 'lucide-react';
import type {
  CanvasToolMode,
  EditorLayer,
  EffectTab,
  Locale,
  ParticleDynamicMode,
  ParticleShape,
  PlayMode,
  SequenceLibraryItem,
  SweepShape,
} from '../types/svga';
import { extractSvgaFirstFrameDataUrl, isSvgaFile } from '../utils/svgaImporter';
import { StudioSlider, StudioToggleBtn } from './StudioControls';
import { FireVfxAutoKeyStudio } from './FireVfxAutoKeyStudio';
import {
  HairFlowInspectorPanel,
  LightningInspectorPanel,
  SkeletonInspectorPanel,
} from './AdvancedMotionPanels';
import { OtherEffectsPanel } from './OtherEffectsPanel';
import { FxAnimatePanel } from './FxAnimatePanel';
import { RegionPartsPanel } from './RegionPartsPanel';
import { hasActiveOtherEffects } from '../engine/flamePathEngine';
import { hasActiveFxMotion, type DecomposedImageLayersResult } from '../engine/fxMotionEngine';
import { hasActiveRegionParts } from '../engine/regionPartsEngine';
import { UI_STRINGS } from '../utils/i18n';
import {
  EXTERNAL_VFX_SOURCES,
  VFX_CATALOG,
  VFX_CATEGORIES,
  filterVfxCatalog,
  getVfxDisplayName,
  getVfxThumbnail,
  materializeVfxPreset,
  type VfxCategoryId,
  type VfxPresetDescriptor,
} from '../utils/vfxLibrary';

interface EffectsPanelProps {
  locale: Locale;
  canvasWidth: number;
  canvasHeight: number;
  activeTab: EffectTab;
  onTabChange: (tab: EffectTab) => void;
  selectedLayer: EditorLayer | null;
  allLayers: EditorLayer[];
  sequenceLibrary: SequenceLibraryItem[];
  isDrawingPath: boolean;
  isPickingAnchor: boolean;
  isPickingLight: boolean;
  canvasTool: CanvasToolMode;
  onSetCanvasTool: (tool: CanvasToolMode) => void;
  onStartNewHairPath: () => void;
  onStartNewFlamePath: () => void;
  onAddLightningLayer: () => void;
  onUpdateLayer: (id: string, patch: Partial<EditorLayer>) => void;
  onTogglePickAnchor: () => void;
  onAddParticleLayer: (sourceLayerId: string | null) => void;
  onStartDrawPath: () => void;
  onFinishDrawPath: () => void;
  onClearGuidePath: () => void;
  onStartPickLight: () => void;
  onAddSequenceLayer: (preset: SequenceLibraryItem) => void;
  onExportStandaloneVfx: (preset: SequenceLibraryItem, width: number, height: number) => void;
  onUploadCustomSequence: (files: FileList) => void;
  onDeleteLayer: (id: string) => void;
  onDecomposeLayer?: (sourceLayerId: string, result: DecomposedImageLayersResult) => void;
  onExtractRegionLayer?: (sourceLayer: EditorLayer, part: import('../types/svga').MotionRegionPart) => void;
}

const SEQUENCE_PREVIEW_FPS = 8;

const SequenceThumbCard: React.FC<{
  item: SequenceLibraryItem;
  onAdd: () => void;
}> = ({ item, onAdd }) => {
  const defaultIdx = Math.min(item.previewFrames.length - 1, Math.floor(item.previewFrames.length * 0.4));
  const [hovered, setHovered] = useState(false);
  const [frameIdx, setFrameIdx] = useState(defaultIdx);

  useEffect(() => {
    if (!hovered || item.previewFrames.length <= 1) {
      setFrameIdx(defaultIdx);
      return;
    }
    const timer = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % item.previewFrames.length);
    }, 1000 / SEQUENCE_PREVIEW_FPS);
    return () => window.clearInterval(timer);
  }, [defaultIdx, hovered, item.previewFrames.length]);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="group rounded-lg bg-[#161820] border border-[#252836] hover:border-[#4b5563] overflow-hidden flex flex-col transition-colors"
    >
      <div className="relative aspect-square checkerboard-bg-sm flex items-center justify-center p-2">
        <img
          src={item.previewFrames[frameIdx] ?? item.previewFrames[0]}
          alt={item.name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain"
        />
        <button
          type="button"
          onClick={onAdd}
          aria-label={`Add sequence ${item.name}`}
          className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
        >
          <span className="w-8 h-8 rounded-full bg-[#6d5dfc] hover:bg-[#5b4ce8] text-white flex items-center justify-center shadow-lg">
            <Plus className="w-4 h-4" />
          </span>
        </button>
      </div>
      <div className="px-2 py-1.5 bg-[#14161e] flex items-center justify-between gap-1">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-slate-200 truncate">{item.name}</div>
          <div className="text-[10px] text-slate-500 font-mono tabular-nums">{item.frameCount} 帧</div>
        </div>
        <button
          type="button"
          onClick={onAdd}
          aria-label={`Insert ${item.name}`}
          className="w-5 h-5 rounded bg-[#222534] hover:bg-[#3b82f6] text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};

const VfxCatalogCard: React.FC<{
  preset: VfxPresetDescriptor;
  locale: Locale;
  onAdd: (preset: VfxPresetDescriptor) => void;
}> = ({ preset, locale, onAdd }) => {
  const thumbUrl = useMemo(() => getVfxThumbnail(preset), [preset]);
  const title = getVfxDisplayName(preset, locale);

  return (
    <div className="group rounded-lg bg-[#161820] border border-[#252836] hover:border-indigo-400/70 overflow-hidden flex flex-col transition-colors">
      <div className="relative aspect-square checkerboard-bg-sm flex items-center justify-center p-1.5">
        {thumbUrl && (
          <img
            src={thumbUrl}
            alt={title}
            loading="lazy"
            className="w-full h-full object-contain"
          />
        )}
        <button
          type="button"
          onClick={() => onAdd(preset)}
          aria-label={`Add VFX ${title}`}
          className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
        >
          <span className="w-7 h-7 rounded-full bg-[#6d5dfc] hover:bg-[#5b4ce8] text-white flex items-center justify-center shadow-lg">
            <Plus className="w-3.5 h-3.5" />
          </span>
        </button>
      </div>
      <div className="px-2 py-1.5 bg-[#14161e] flex items-center justify-between gap-1">
        <div className="min-w-0">
          <div className="text-[10.5px] font-medium text-slate-200 truncate" title={title}>
            {title}
          </div>
          <div className="text-[9.5px] text-slate-500 font-mono tabular-nums">
            {preset.frameCount} F
          </div>
        </div>
        <button
          type="button"
          onClick={() => onAdd(preset)}
          aria-label={`Insert VFX ${title}`}
          className="w-5 h-5 rounded bg-[#222534] hover:bg-[#3b82f6] text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};

export const EffectsPanel: React.FC<EffectsPanelProps> = ({
  locale,
  canvasWidth,
  canvasHeight,
  activeTab,
  onTabChange,
  selectedLayer,
  allLayers,
  sequenceLibrary,
  isDrawingPath,
  isPickingAnchor,
  isPickingLight,
  canvasTool,
  onSetCanvasTool,
  onStartNewHairPath,
  onStartNewFlamePath,
  onAddLightningLayer,
  onUpdateLayer,
  onTogglePickAnchor,
  onAddParticleLayer,
  onStartDrawPath,
  onFinishDrawPath,
  onClearGuidePath,
  onStartPickLight,
  onAddSequenceLayer,
  onExportStandaloneVfx,
  onUploadCustomSequence,
  onDeleteLayer,
  onDecomposeLayer,
  onExtractRegionLayer,
}) => {
  const t = UI_STRINGS[locale];
  const [vfxCategory, setVfxCategory] = useState<VfxCategoryId>('all');
  const [vfxQuery, setVfxQuery] = useState('');
  const [vfxVisibleCount, setVfxVisibleCount] = useState(18);
  const [showExternalSources, setShowExternalSources] = useState(false);

  const filteredVfx = useMemo(
    () => filterVfxCatalog(VFX_CATALOG, vfxCategory, vfxQuery),
    [vfxCategory, vfxQuery]
  );

  const visibleVfx = useMemo(
    () => filteredVfx.slice(0, vfxVisibleCount),
    [filteredVfx, vfxVisibleCount]
  );

  const handleAddVfxPreset = (preset: VfxPresetDescriptor) => {
    const materialized = materializeVfxPreset(preset, locale);
    onAddSequenceLayer(materialized);
  };
  const [activeBasicSubTab, setActiveBasicSubTab] = useState<'float' | 'sway' | 'scale' | 'rotate' | 'wing'>('wing');

  const tabs: Array<{ id: EffectTab; label: string; icon: React.ReactNode }> = [
    { id: 'basic', label: t.tabBasic, icon: <Move className="w-4 h-4" /> },
    { id: 'sweep', label: t.tabSweep, icon: <Wand2 className="w-4 h-4" /> },
    { id: 'glow', label: t.tabGlow, icon: <Sun className="w-4 h-4" /> },
    { id: 'skeleton', label: t.tabSkeleton, icon: <Bone className="w-4 h-4" /> },
    { id: 'displacement', label: t.tabDisplacement, icon: <Waves className="w-4 h-4" /> },
    { id: 'sequence', label: t.tabSequence, icon: <Film className="w-4 h-4" /> },
    { id: 'particle', label: t.tabParticle, icon: <Sparkles className="w-4 h-4" /> },
    { id: 'light', label: t.tabLight, icon: <SunMedium className="w-4 h-4" /> },
    { id: 'lightning', label: t.tabLightning, icon: <Zap className="w-4 h-4" /> },
  ];

  const imageLayers = allLayers.filter((l) => l.type === 'image');

  const patchBasic = (patch: Partial<EditorLayer['basic']>) => {
    if (!selectedLayer) return;
    onUpdateLayer(selectedLayer.id, { basic: { ...selectedLayer.basic, ...patch } });
  };

  const patchSweep = (patch: Partial<EditorLayer['sweep']>) => {
    if (!selectedLayer) return;
    onUpdateLayer(selectedLayer.id, { sweep: { ...selectedLayer.sweep, ...patch } });
  };

  const patchGlow = (patch: Partial<EditorLayer['glow']>) => {
    if (!selectedLayer) return;
    onUpdateLayer(selectedLayer.id, { glow: { ...selectedLayer.glow, ...patch } });
  };

  const patchParticle = (patch: Partial<NonNullable<EditorLayer['particle']>>) => {
    if (!selectedLayer || !selectedLayer.particle) return;
    onUpdateLayer(selectedLayer.id, { particle: { ...selectedLayer.particle, ...patch } });
  };

  const patchLight = (patch: Partial<NonNullable<EditorLayer['light']>>) => {
    if (!selectedLayer || !selectedLayer.light) return;
    onUpdateLayer(selectedLayer.id, { light: { ...selectedLayer.light, ...patch } });
  };

  const patchSequence = (patch: Partial<NonNullable<EditorLayer['sequence']>>) => {
    if (!selectedLayer || !selectedLayer.sequence) return;
    onUpdateLayer(selectedLayer.id, { sequence: { ...selectedLayer.sequence, ...patch } });
  };

  const patchDisplacement = (patch: Partial<EditorLayer['displacement']>) => {
    if (!selectedLayer) return;
    onUpdateLayer(selectedLayer.id, { displacement: { ...selectedLayer.displacement, ...patch } });
  };

  return (
    <aside className="w-[296px] xl:w-[332px] shrink-0 bg-[#121318] border-l border-[#222530] flex flex-col h-full select-none">
      {/* Panel Header */}
      <div className="px-4 py-2.5 border-b border-[#1f222d] flex items-center justify-between">
        <span className="text-[13px] font-semibold text-slate-100">{t.layerEffects}</span>
        {selectedLayer && (
          <span className="text-[11px] text-slate-400 truncate max-w-[160px]">
            {selectedLayer.name}
          </span>
        )}
      </div>

      {/* 9-button Effect Selector Grid (clean 3x3 pro studio layout) */}
      <div className="p-3 border-b border-[#1f222d]">
        <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label={t.layerEffects}>
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            const hasEffect = Boolean(
              selectedLayer &&
                ((tab.id === 'basic' &&
                  (selectedLayer.basic.floatEnabled ||
                    selectedLayer.basic.swayEnabled ||
                    selectedLayer.basic.scaleEnabled ||
                    selectedLayer.basic.rotateEnabled ||
                    selectedLayer.basic.wingEnabled)) ||
                  (tab.id === 'sweep' && selectedLayer.sweep.enabled) ||
                  (tab.id === 'glow' && selectedLayer.glow.enabled) ||
                  (tab.id === 'skeleton' &&
                    selectedLayer.skeleton?.enabled &&
                    selectedLayer.skeleton.joints.length >= 2) ||
                  (tab.id === 'displacement' &&
                    (selectedLayer.displacement.enabled ||
                      (selectedLayer.displacement.hairFlow?.enabled &&
                        selectedLayer.displacement.hairFlow.paths.length > 0))) ||
                  (tab.id === 'particle' && selectedLayer.type === 'particle') ||
                  (tab.id === 'light' && selectedLayer.type === 'light') ||
                  (tab.id === 'lightning' && selectedLayer.type === 'lightning') ||
                  (tab.id === 'sequence' && selectedLayer.type === 'sequence'))
            );
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`effect-tab-${tab.id}`}
                onClick={() => onTabChange(tab.id)}
                className={`relative h-[56px] rounded-lg border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                  active
                    ? 'bg-[#1c233a] border-[#4f7cff] text-white shadow-[0_0_0_1px_rgba(79,124,255,0.2)]'
                    : hasEffect
                    ? 'bg-[#181b28] border-[#3b4770] text-slate-200 hover:bg-[#1e212d]'
                    : 'bg-[#181a22] border-[#252836] text-slate-400 hover:bg-[#1e212d] hover:text-slate-200'
                }`}
              >
                {hasEffect && (
                  <span
                    className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]"
                    aria-hidden="true"
                  />
                )}
                {tab.icon}
                <span className="text-[11px] font-medium whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
          {/* 10th, 11th & 12th Effect Tabs: Other, Smart FX Animate, and Isolated Frame Part Pins */}
          <div className="col-span-3 grid grid-cols-3 gap-1.5">
            {(() => {
              const active = activeTab === 'other';
              const hasEffect = Boolean(selectedLayer && hasActiveOtherEffects(selectedLayer));
              return (
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid="effect-tab-other"
                  onClick={() => onTabChange('other')}
                  className={`relative h-[42px] px-1.5 rounded-lg border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-[#2e1c14] via-[#261a29] to-[#1c233a] border-orange-500/80 text-orange-100 shadow-[0_0_0_1px_rgba(249,115,22,0.2)]'
                      : hasEffect
                      ? 'bg-[#20191a] border-orange-500/45 text-orange-100 hover:bg-[#281f20]'
                      : 'bg-[#181a22] border-[#252836] text-slate-300 hover:bg-[#1e212d] hover:text-white'
                  }`}
                >
                  {hasEffect && (
                    <span
                      className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]"
                      aria-hidden="true"
                    />
                  )}
                  <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  <span className="text-[10.5px] font-medium whitespace-nowrap truncate">{t.tabOther}</span>
                </button>
              );
            })()}
            {(() => {
              const active = activeTab === 'animate';
              const hasEffect = Boolean(selectedLayer && hasActiveFxMotion(selectedLayer));
              return (
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid="effect-tab-animate"
                  onClick={() => onTabChange('animate')}
                  className={`relative h-[42px] px-1.5 rounded-lg border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-[#24193a] via-[#1f203c] to-[#162735] border-violet-400/85 text-violet-100 shadow-[0_0_0_1px_rgba(167,139,250,0.24)]'
                      : hasEffect
                      ? 'bg-[#1d192b] border-violet-400/50 text-violet-100 hover:bg-[#252038]'
                      : 'bg-[#181a22] border-[#252836] text-slate-300 hover:bg-[#1e212d] hover:text-white'
                  }`}
                >
                  {hasEffect && (
                    <span
                      className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]"
                      aria-hidden="true"
                    />
                  )}
                  <Sparkles className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span className="text-[10.5px] font-medium whitespace-nowrap truncate">{t.tabAnimate}</span>
                </button>
              );
            })()}
            {(() => {
              const active = activeTab === 'parts';
              const hasEffect = Boolean(selectedLayer && hasActiveRegionParts(selectedLayer));
              return (
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid="effect-tab-parts"
                  onClick={() => onTabChange('parts')}
                  className={`relative h-[42px] px-1.5 rounded-lg border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-[#132922] via-[#152830] to-[#1a2234] border-emerald-400/85 text-emerald-100 shadow-[0_0_0_1px_rgba(52,211,153,0.24)]'
                      : hasEffect
                      ? 'bg-[#14221d] border-emerald-500/50 text-emerald-100 hover:bg-[#1a2c26]'
                      : 'bg-[#181a22] border-[#252836] text-slate-300 hover:bg-[#1e212d] hover:text-white'
                  }`}
                >
                  {hasEffect && (
                    <span
                      className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]"
                      aria-hidden="true"
                    />
                  )}
                  <Lasso className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-[10.5px] font-medium whitespace-nowrap truncate">{t.tabParts}</span>
                </button>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
        {/* 1. BASIC ANIMATION TAB (基础动效) */}
        {activeTab === 'basic' && (
          <>
            {!selectedLayer ? (
              <p className="text-[12px] text-slate-500 text-center py-8">请在左侧选择一个图层</p>
            ) : (
              <>
                <div className="space-y-3">
                  <h3 className="text-[12px] font-medium text-slate-300">{t.basicParams}</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <StudioSlider
                      label={t.posX}
                      value={selectedLayer.x}
                      min={-Math.round(canvasWidth * 0.5)}
                      max={Math.max(420, canvasWidth)}
                      onChange={(v) => onUpdateLayer(selectedLayer.id, { x: Math.round(v) })}
                    />
                    <StudioSlider
                      label={t.posY}
                      value={selectedLayer.y}
                      min={-Math.round(canvasHeight * 0.5)}
                      max={Math.max(420, canvasHeight)}
                      onChange={(v) => onUpdateLayer(selectedLayer.id, { y: Math.round(v) })}
                    />
                    <StudioSlider
                      label={t.scale}
                      value={selectedLayer.scale}
                      min={0.1}
                      max={3.0}
                      step={0.01}
                      format={(v) => `${v.toFixed(2)}X`}
                      onChange={(v) => onUpdateLayer(selectedLayer.id, { scale: Number(v.toFixed(2)) })}
                    />
                    <StudioSlider
                      label={t.rotation}
                      value={selectedLayer.rotation}
                      min={-180}
                      max={180}
                      suffix="°"
                      onChange={(v) => onUpdateLayer(selectedLayer.id, { rotation: Math.round(v) })}
                    />
                  </div>
                  <StudioSlider
                    label="不透明度"
                    value={Math.round(selectedLayer.opacity * 100)}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(v) => onUpdateLayer(selectedLayer.id, { opacity: v / 100 })}
                  />
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onUpdateLayer(selectedLayer.id, { flipX: !selectedLayer.flipX })}
                      className={`h-7 px-2 rounded-md border text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        selectedLayer.flipX
                          ? 'bg-sky-600/25 border-sky-500/70 text-sky-200 font-medium'
                          : 'bg-[#171923] border-[#262a39] text-slate-300 hover:bg-[#202433]'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t.flipHorizontal}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateLayer(selectedLayer.id, { flipY: !selectedLayer.flipY })}
                      className={`h-7 px-2 rounded-md border text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        selectedLayer.flipY
                          ? 'bg-violet-600/25 border-violet-500/70 text-violet-200 font-medium'
                          : 'bg-[#171923] border-[#262a39] text-slate-300 hover:bg-[#202433]'
                      }`}
                    >
                      <FlipVertical2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t.flipVertical}</span>
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#1f222d] space-y-3">
                  <h3 className="text-[12px] font-medium text-slate-300">{t.basicAnims}</h3>
                  <div className="grid grid-cols-2 gap-1.5">
                    <StudioToggleBtn
                      label={t.wingFlap}
                      showDot
                      active={Boolean(selectedLayer.basic.wingEnabled)}
                      onClick={() => {
                        setActiveBasicSubTab('wing');
                        patchBasic({ wingEnabled: !selectedLayer.basic.wingEnabled });
                      }}
                    />
                    <StudioToggleBtn
                      label={t.sway}
                      showDot
                      active={selectedLayer.basic.swayEnabled}
                      onClick={() => {
                        setActiveBasicSubTab('sway');
                        patchBasic({ swayEnabled: !selectedLayer.basic.swayEnabled });
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <StudioToggleBtn
                      label={t.float}
                      showDot
                      active={selectedLayer.basic.floatEnabled}
                      onClick={() => {
                        setActiveBasicSubTab('float');
                        patchBasic({ floatEnabled: !selectedLayer.basic.floatEnabled });
                      }}
                    />
                    <StudioToggleBtn
                      label={t.pulseScale}
                      showDot
                      active={selectedLayer.basic.scaleEnabled}
                      onClick={() => {
                        setActiveBasicSubTab('scale');
                        patchBasic({ scaleEnabled: !selectedLayer.basic.scaleEnabled });
                      }}
                    />
                    <StudioToggleBtn
                      label={t.spin}
                      showDot
                      active={selectedLayer.basic.rotateEnabled}
                      onClick={() => {
                        setActiveBasicSubTab('rotate');
                        patchBasic({ rotateEnabled: !selectedLayer.basic.rotateEnabled });
                      }}
                    />
                  </div>

                  {/* Active Basic Motion Parameter Sliders */}
                  {activeBasicSubTab === 'float' && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <StudioSlider
                        label="速度"
                        value={selectedLayer.basic.floatSpeed}
                        min={0.2}
                        max={3.0}
                        step={0.1}
                        format={(v) => v.toFixed(1)}
                        onChange={(v) => patchBasic({ floatSpeed: v, floatEnabled: true })}
                      />
                      <StudioSlider
                        label="位移"
                        value={selectedLayer.basic.floatAmplitude}
                        min={0}
                        max={60}
                        onChange={(v) => patchBasic({ floatAmplitude: v, floatEnabled: true })}
                      />
                      <StudioSlider
                        label="方向"
                        value={selectedLayer.basic.floatDirection}
                        min={-180}
                        max={180}
                        suffix="°"
                        onChange={(v) => patchBasic({ floatDirection: v, floatEnabled: true })}
                      />
                      <StudioSlider
                        label="偏移"
                        value={selectedLayer.basic.floatOffset}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchBasic({ floatOffset: v })}
                      />
                    </div>
                  )}

                  {activeBasicSubTab === 'sway' && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <StudioSlider
                        label="速度"
                        value={selectedLayer.basic.swaySpeed}
                        min={0.2}
                        max={3.0}
                        step={0.1}
                        format={(v) => v.toFixed(1)}
                        onChange={(v) => patchBasic({ swaySpeed: v, swayEnabled: true })}
                      />
                      <StudioSlider
                        label="摆动幅度"
                        value={selectedLayer.basic.swayAmplitude}
                        min={0}
                        max={45}
                        suffix="°"
                        onChange={(v) => patchBasic({ swayAmplitude: v, swayEnabled: true })}
                      />
                      <StudioSlider
                        label="偏移"
                        value={selectedLayer.basic.swayOffset}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchBasic({ swayOffset: v })}
                      />
                    </div>
                  )}

                  {activeBasicSubTab === 'scale' && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <StudioSlider
                        label="速度"
                        value={selectedLayer.basic.scaleSpeed}
                        min={0.2}
                        max={3.0}
                        step={0.1}
                        format={(v) => v.toFixed(1)}
                        onChange={(v) => patchBasic({ scaleSpeed: v, scaleEnabled: true })}
                      />
                      <StudioSlider
                        label="缩放幅度"
                        value={Math.round(selectedLayer.basic.scaleAmplitude * 100)}
                        min={2}
                        max={50}
                        suffix="%"
                        onChange={(v) => patchBasic({ scaleAmplitude: v / 100, scaleEnabled: true })}
                      />
                    </div>
                  )}

                  {activeBasicSubTab === 'wing' && (
                    <div className="space-y-2.5 pt-1">
                      <div className="grid grid-cols-2 gap-3">
                        <StudioSlider
                          label={t.speed}
                          value={selectedLayer.basic.wingSpeed ?? 1.0}
                          min={0.2}
                          max={3.0}
                          step={0.1}
                          format={(v) => v.toFixed(1)}
                          onChange={(v) => patchBasic({ wingSpeed: v, wingEnabled: true })}
                        />
                        <StudioSlider
                          label={t.amplitude}
                          value={selectedLayer.basic.wingAmplitude ?? 9}
                          min={1}
                          max={28}
                          suffix="°"
                          onChange={(v) => patchBasic({ wingAmplitude: v, wingEnabled: true })}
                        />
                        <StudioSlider
                          label={t.wingSoftness}
                          value={selectedLayer.basic.wingSoftness ?? 65}
                          min={0}
                          max={100}
                          suffix="%"
                          onChange={(v) => patchBasic({ wingSoftness: v, wingEnabled: true })}
                        />
                        <StudioSlider
                          label={t.offset}
                          value={selectedLayer.basic.wingOffset ?? 0}
                          min={0}
                          max={100}
                          suffix="%"
                          onChange={(v) => patchBasic({ wingOffset: v, wingEnabled: true })}
                        />
                      </div>

                      {/* 1-click Wing Root Anchor Presets for instant realistic flapping */}
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateLayer(selectedLayer.id, {
                              anchorX: 88,
                              anchorY: 64,
                              basic: { ...selectedLayer.basic, wingEnabled: true },
                            })
                          }
                          className="h-7 px-1.5 rounded bg-[#181c28] hover:bg-[#23293b] border border-[#2a3147] text-[10.5px] text-slate-200 cursor-pointer transition-colors whitespace-nowrap"
                        >
                          {t.wingRootLeft}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateLayer(selectedLayer.id, {
                              anchorX: 12,
                              anchorY: 64,
                              basic: { ...selectedLayer.basic, wingEnabled: true },
                            })
                          }
                          className="h-7 px-1.5 rounded bg-[#181c28] hover:bg-[#23293b] border border-[#2a3147] text-[10.5px] text-slate-200 cursor-pointer transition-colors whitespace-nowrap"
                        >
                          {t.wingRootRight}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateLayer(selectedLayer.id, {
                              anchorX: 50,
                              anchorY: 90,
                              basic: { ...selectedLayer.basic, wingEnabled: true },
                            })
                          }
                          className="h-7 px-1.5 rounded bg-[#181c28] hover:bg-[#23293b] border border-[#2a3147] text-[10.5px] text-slate-200 cursor-pointer transition-colors whitespace-nowrap"
                        >
                          {t.wingRootBottom}
                        </button>
                      </div>
                    </div>
                  )}

                  {activeBasicSubTab === 'rotate' && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <StudioSlider
                        label="旋转速度"
                        value={selectedLayer.basic.rotateSpeed}
                        min={0.1}
                        max={3.0}
                        step={0.1}
                        format={(v) => `${v.toFixed(1)}x`}
                        onChange={(v) => patchBasic({ rotateSpeed: v, rotateEnabled: true })}
                      />
                      <div className="space-y-1">
                        <span className="text-[11px] text-slate-400">旋转方向</span>
                        <div className="grid grid-cols-2 gap-1">
                          <StudioToggleBtn
                            label="顺时针"
                            active={selectedLayer.basic.rotateDirection === 1}
                            onClick={() => patchBasic({ rotateDirection: 1, rotateEnabled: true })}
                          />
                          <StudioToggleBtn
                            label="逆时针"
                            active={selectedLayer.basic.rotateDirection === -1}
                            onClick={() => patchBasic({ rotateDirection: -1, rotateEnabled: true })}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Play mode & Anchor Point matching video 0:24 */}
                  <div className="space-y-1.5 pt-2">
                    <span className="text-[11px] text-slate-400">{t.playMode}</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['loop', 'pingpong'] as PlayMode[]).map((pm) => (
                        <StudioToggleBtn
                          key={pm}
                          label={pm === 'loop' ? t.loop : t.pingpong}
                          active={selectedLayer.basic.playMode === pm}
                          onClick={() => patchBasic({ playMode: pm })}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#1f222d] flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-slate-400">{t.anchor}</div>
                      <div className="text-[12px] font-mono tabular-nums text-slate-200">
                        {selectedLayer.anchorX}% / {selectedLayer.anchorY}%
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateLayer(selectedLayer.id, { anchorX: 50, anchorY: 50 })}
                        className="h-7 px-2.5 rounded bg-[#1b1e28] hover:bg-[#262a39] border border-[#2b2f3f] text-[11px] text-slate-200 cursor-pointer"
                      >
                        {t.center}
                      </button>
                      <button
                        type="button"
                        onClick={onTogglePickAnchor}
                        className={`h-7 px-2.5 rounded border text-[11px] cursor-pointer transition-colors ${
                          isPickingAnchor
                            ? 'bg-blue-600 border-blue-400 text-white'
                            : 'bg-[#1b1e28] hover:bg-[#262a39] border-[#2b2f3f] text-slate-200'
                        }`}
                      >
                        {t.pickOnCanvas}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* 2. SWEEP LIGHT TAB (扫光 / اللمعة الاحترافية) */}
        {activeTab === 'sweep' && (
          <>
            {!selectedLayer || selectedLayer.type !== 'image' ? (
              <p className="text-[12px] text-slate-500 text-center py-8">
                {locale === 'ar'
                  ? 'اختر طبقة صورة أولاً لتفعيل وتخصيص اللمعة الاحترافية'
                  : locale === 'en'
                  ? 'Select an image layer to configure metallic sweep light'
                  : '请选择一个图片图层以配置高级扫光动效'}
              </p>
            ) : (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-slate-200">
                    {locale === 'ar' ? 'اللمعة الاحترافية' : locale === 'en' ? 'Metallic Sweep Light' : '高级扫光数据'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => patchSweep({ clipped: !selectedLayer.sweep.clipped, enabled: true })}
                      className={`h-7 px-2.5 rounded text-[11px] font-medium border cursor-pointer ${
                        selectedLayer.sweep.clipped && selectedLayer.sweep.enabled
                          ? 'bg-[#202d4a] border-[#3b82f6] text-blue-100'
                          : 'bg-[#1a1c24] border-[#282b38] text-slate-300'
                      }`}
                    >
                      {locale === 'ar' ? 'قص على الشكل' : locale === 'en' ? 'Clipped' : '缝切扫光'}
                    </button>
                    <button
                      type="button"
                      onClick={() => patchSweep({ enabled: !selectedLayer.sweep.enabled })}
                      className={`h-7 px-2.5 rounded text-[11px] font-medium border cursor-pointer ${
                        selectedLayer.sweep.enabled
                          ? 'bg-[#7f1d1d]/70 border-red-500/50 text-red-100'
                          : 'bg-[#242838] border-[#353a50] text-white'
                      }`}
                    >
                      {selectedLayer.sweep.enabled
                        ? locale === 'ar'
                          ? 'إيقاف اللمعة'
                          : locale === 'en'
                          ? 'Disable'
                          : '关闭扫光'
                        : locale === 'ar'
                        ? 'تفعيل اللمعة'
                        : locale === 'en'
                        ? 'Enable'
                        : '添加扫光'}
                    </button>
                  </div>
                </div>

                {/* Quick Luxury Sweep Presets */}
                <div className="space-y-1.5">
                  <span className="text-[11px] text-slate-400">
                    {locale === 'ar' ? 'قوالب لمعة احترافية جاهزة' : locale === 'en' ? 'Pro Shine Presets' : '专业扫光预设'}
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        {
                          id: 'royal-gold',
                          label: locale === 'ar' ? 'ذهبي ملكي' : locale === 'en' ? 'Royal Gold' : '皇家金光',
                          cfg: {
                            enabled: true,
                            clipped: true,
                            shape: 'line' as SweepShape,
                            color: '#ffe8a3',
                            width: 36,
                            feather: 46,
                            angle: 30,
                            speed: 1.0,
                            duration: 0.6,
                            interval: 70,
                            hardness: 1.0,
                            blendMode: 'screen' as const,
                            brighten: true,
                            rimGleam1px: false,
                            sparkleGrain: false,
                            fourAngle: false,
                          },
                        },
                        {
                          id: 'diamond-glint',
                          label: locale === 'ar' ? 'بريق ماسي' : locale === 'en' ? 'Diamond Glint' : '钻石星闪',
                          cfg: {
                            enabled: true,
                            clipped: true,
                            shape: 'line' as SweepShape,
                            color: '#e6f4ff',
                            width: 28,
                            feather: 36,
                            angle: 35,
                            speed: 1.0,
                            duration: 0.55,
                            interval: 66,
                            hardness: 1.05,
                            blendMode: 'screen' as const,
                            brighten: true,
                            rimGleam1px: false,
                            sparkleGrain: true,
                            fourAngle: false,
                          },
                        },
                        {
                          id: 'silk-arc',
                          label: locale === 'ar' ? 'قوس حريري' : locale === 'en' ? 'Silk Arc' : '丝绸弧光',
                          cfg: {
                            enabled: true,
                            clipped: true,
                            shape: 'arc' as SweepShape,
                            color: '#fff2c6',
                            width: 40,
                            feather: 54,
                            angle: 22,
                            speed: 1.0,
                            duration: 0.65,
                            interval: 68,
                            hardness: 1.0,
                            blendMode: 'screen' as const,
                            brighten: true,
                            rimGleam1px: false,
                            sparkleGrain: false,
                            fourAngle: false,
                          },
                        },
                        {
                          id: 'fast-flash',
                          label: locale === 'ar' ? 'وميض سريع' : locale === 'en' ? 'Fast Blade' : '疾速锐光',
                          cfg: {
                            enabled: true,
                            clipped: true,
                            shape: 'line' as SweepShape,
                            color: '#ffffff',
                            width: 24,
                            feather: 32,
                            angle: 28,
                            speed: 2.0,
                            duration: 0.45,
                            interval: 90,
                            hardness: 1.1,
                            blendMode: 'screen' as const,
                            brighten: true,
                            rimGleam1px: false,
                            sparkleGrain: false,
                            fourAngle: false,
                          },
                        },
                      ]
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => patchSweep(preset.cfg)}
                        className="h-7 px-2 rounded-md bg-[#1a1f2e] hover:bg-[#252d42] border border-[#2d354c] hover:border-amber-400/50 text-[11px] font-medium text-amber-100/90 transition-colors cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sweep Shape */}
                <div className="space-y-1.5">
                  <span className="text-[11px] text-slate-400">
                    {locale === 'ar' ? 'شكل اللمعة' : locale === 'en' ? 'Sweep Shape' : '扫光形状'}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['line', locale === 'ar' ? 'خط مستقيم' : locale === 'en' ? 'Line' : '直线'],
                        ['arc', locale === 'ar' ? 'قوسي' : locale === 'en' ? 'Arc' : '弧形'],
                        ['circle', locale === 'ar' ? 'حلقة مركزية' : locale === 'en' ? 'Ring' : '中心圆'],
                        ['vortex', locale === 'ar' ? 'دوامة ضوء' : locale === 'en' ? 'Vortex' : '中心旋风'],
                        ['custom', locale === 'ar' ? 'مخصص +' : locale === 'en' ? 'Custom +' : '自定义+'],
                      ] as Array<[SweepShape, string]>
                    ).map(([id, label]) => (
                      <StudioToggleBtn
                        key={id}
                        label={label}
                        active={selectedLayer.sweep.shape === id}
                        onClick={() => patchSweep({ shape: id, enabled: true })}
                      />
                    ))}
                  </div>
                </div>

                {/* Color & Speed */}
                <div className="grid grid-cols-2 gap-3 items-end">
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-400">
                      {locale === 'ar' ? 'لون اللمعة' : locale === 'en' ? 'Color' : '扫光颜色'}
                    </span>
                    <label className="h-8 px-2 rounded-md bg-[#1a1c24] border border-[#2a2e3d] flex items-center gap-2 cursor-pointer">
                      <input
                        type="color"
                        aria-label="Sweep light color"
                        value={selectedLayer.sweep.color}
                        onChange={(e) => patchSweep({ color: e.target.value, enabled: true })}
                        className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                      />
                      <span className="text-[11px] font-mono text-slate-300 uppercase">
                        {selectedLayer.sweep.color}
                      </span>
                    </label>
                  </div>
                  <StudioSlider
                    label={locale === 'ar' ? 'سرعة اللمعة' : locale === 'en' ? 'Speed' : '扫光速度'}
                    value={selectedLayer.sweep.speed}
                    min={0.2}
                    max={3.0}
                    step={0.1}
                    format={(v) => `${v.toFixed(1)}X`}
                    onChange={(v) => patchSweep({ speed: v, enabled: true })}
                  />
                </div>

                {/* Sweep Sliders */}
                <div className="grid grid-cols-2 gap-3">
                  <StudioSlider
                    label={locale === 'ar' ? 'مدة المرور' : locale === 'en' ? 'Duration' : '扫光时间'}
                    value={selectedLayer.sweep.duration}
                    min={0.05}
                    max={1.0}
                    step={0.05}
                    format={(v) => v.toFixed(2)}
                    onChange={(v) => patchSweep({ duration: v })}
                  />
                  <StudioSlider
                    label={locale === 'ar' ? 'الفاصل الزمني' : locale === 'en' ? 'Interval' : '扫光间隔'}
                    value={selectedLayer.sweep.interval}
                    min={20}
                    max={150}
                    onChange={(v) => patchSweep({ interval: v })}
                  />
                  <StudioSlider
                    label={locale === 'ar' ? 'نعومة الحواف' : locale === 'en' ? 'Feather' : '扫光羽化'}
                    value={selectedLayer.sweep.feather}
                    min={0}
                    max={100}
                    onChange={(v) => patchSweep({ feather: v })}
                  />
                  <StudioSlider
                    label={locale === 'ar' ? 'عرض اللمعة' : locale === 'en' ? 'Width' : '扫光宽度'}
                    value={selectedLayer.sweep.width}
                    min={8}
                    max={100}
                    suffix="%"
                    onChange={(v) => patchSweep({ width: v, enabled: true })}
                  />
                  <StudioSlider
                    label={locale === 'ar' ? 'زاوية الميل' : locale === 'en' ? 'Angle' : '扫光角度'}
                    value={selectedLayer.sweep.angle}
                    min={-90}
                    max={90}
                    suffix="°"
                    onChange={(v) => patchSweep({ angle: v, enabled: true })}
                  />
                  <StudioSlider
                    label={locale === 'ar' ? 'قوة البريق' : locale === 'en' ? 'Intensity' : '扫光刚度'}
                    value={selectedLayer.sweep.hardness}
                    min={0.2}
                    max={2.0}
                    step={0.05}
                    format={(v) => v.toFixed(2)}
                    onChange={(v) => patchSweep({ hardness: v })}
                  />
                </div>

                {/* Bottom option toggles */}
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  <StudioToggleBtn
                    label={
                      locale === 'ar'
                        ? `الدمج: ${selectedLayer.sweep.blendMode === 'screen' ? 'إضاءة' : 'عادي'}`
                        : locale === 'en'
                        ? `Blend: ${selectedLayer.sweep.blendMode === 'screen' ? 'Screen' : 'Normal'}`
                        : `混合：${selectedLayer.sweep.blendMode === 'screen' ? '滤色' : '普通'}`
                    }
                    active={selectedLayer.sweep.blendMode === 'screen'}
                    onClick={() =>
                      patchSweep({
                        blendMode: selectedLayer.sweep.blendMode === 'screen' ? 'normal' : 'screen',
                      })
                    }
                  />
                  <StudioToggleBtn
                    label={
                      locale === 'ar'
                        ? `سطوع: ${selectedLayer.sweep.brighten ? 'نعم' : 'لا'}`
                        : locale === 'en'
                        ? `Brighten: ${selectedLayer.sweep.brighten ? 'On' : 'Off'}`
                        : `加亮：${selectedLayer.sweep.brighten ? '开' : '关'}`
                    }
                    active={selectedLayer.sweep.brighten}
                    onClick={() => patchSweep({ brighten: !selectedLayer.sweep.brighten })}
                  />
                  <StudioToggleBtn
                    label={
                      locale === 'ar'
                        ? `بريق ماسي: ${selectedLayer.sweep.sparkleGrain ? 'نعم' : 'لا'}`
                        : locale === 'en'
                        ? `Sparkle: ${selectedLayer.sweep.sparkleGrain ? 'On' : 'Off'}`
                        : `颗粒闪烁：${selectedLayer.sweep.sparkleGrain ? '开' : '关'}`
                    }
                    active={selectedLayer.sweep.sparkleGrain}
                    onClick={() => patchSweep({ sparkleGrain: !selectedLayer.sweep.sparkleGrain })}
                  />
                  <StudioToggleBtn
                    label={
                      locale === 'ar'
                        ? `بريق مركّز: ${selectedLayer.sweep.rimGleam1px ? 'نعم' : 'لا'}`
                        : locale === 'en'
                        ? `Crisp Core: ${selectedLayer.sweep.rimGleam1px ? 'On' : 'Off'}`
                        : `锐利高光：${selectedLayer.sweep.rimGleam1px ? '开' : '关'}`
                    }
                    active={selectedLayer.sweep.rimGleam1px}
                    onClick={() => patchSweep({ rimGleam1px: !selectedLayer.sweep.rimGleam1px })}
                  />
                  <StudioToggleBtn
                    label={
                      locale === 'ar'
                        ? `متقاطع: ${selectedLayer.sweep.fourAngle ? 'نعم' : 'لا'}`
                        : locale === 'en'
                        ? `Cross: ${selectedLayer.sweep.fourAngle ? 'On' : 'Off'}`
                        : `4角度：${selectedLayer.sweep.fourAngle ? '开' : '关'}`
                    }
                    active={selectedLayer.sweep.fourAngle}
                    onClick={() => patchSweep({ fourAngle: !selectedLayer.sweep.fourAngle })}
                  />
                  <StudioToggleBtn
                    label={
                      locale === 'ar'
                        ? `عكس الاتجاه: ${selectedLayer.sweep.reverse ? 'نعم' : 'لا'}`
                        : locale === 'en'
                        ? `Reverse: ${selectedLayer.sweep.reverse ? 'On' : 'Off'}`
                        : `反向：${selectedLayer.sweep.reverse ? '开' : '关'}`
                    }
                    active={Boolean(selectedLayer.sweep.reverse)}
                    onClick={() => patchSweep({ reverse: !selectedLayer.sweep.reverse })}
                  />
                </div>
              </div>
            )}
          </>
        )}

        {/* 3. OUTER CONTOUR GLOW TAB (发光) matching video 0:48-0:54 */}
        {activeTab === 'glow' && (
          <>
            {!selectedLayer || selectedLayer.type !== 'image' ? (
              <p className="text-[12px] text-slate-500 text-center py-8">
                请选择一个图片图层以添加外轮廓发光
              </p>
            ) : (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-slate-200">外轮廓发光</span>
                  <button
                    type="button"
                    onClick={() => patchGlow({ enabled: !selectedLayer.glow.enabled })}
                    className={`h-7 px-3 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                      selectedLayer.glow.enabled
                        ? 'bg-[#2a2e3f] hover:bg-[#383d52] text-slate-200'
                        : 'bg-[#2563eb] hover:bg-[#1d4ed8] text-white'
                    }`}
                  >
                    {selectedLayer.glow.enabled ? '关闭发光' : '添加发光'}
                  </button>
                </div>

                {!selectedLayer.glow.enabled ? (
                  <p className="text-[11.5px] text-slate-500 py-4 text-center">
                    当前图层未添加外轮廓发光，点击「添加发光」即可启用。
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2.5 items-end">
                      <div className="space-y-1">
                        <span className="text-[11px] text-slate-400">颜色模式</span>
                        <select
                          aria-label="发光颜色模式"
                          value={selectedLayer.glow.colorMode}
                          onChange={(e) =>
                            patchGlow({ colorMode: e.target.value as 'solid' | 'gradient' })
                          }
                          className="w-full h-8 px-2 rounded-md bg-[#1a1c24] border border-[#2a2e3d] text-[11.5px] text-slate-200"
                        >
                          <option value="solid">纯色</option>
                          <option value="gradient">双色渐变</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[11px] text-slate-400">主颜色</span>
                        <label className="h-8 px-2 rounded-md bg-[#1a1c24] border border-[#2a2e3d] flex items-center gap-2 cursor-pointer">
                          <input
                            type="color"
                            aria-label="主颜色"
                            value={selectedLayer.glow.primaryColor}
                            onChange={(e) => patchGlow({ primaryColor: e.target.value })}
                            className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                          />
                          <span className="text-[11px] font-mono text-slate-300">
                            {selectedLayer.glow.primaryColor}
                          </span>
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <StudioSlider
                        label="光晕数量"
                        value={selectedLayer.glow.haloCount}
                        min={0}
                        max={100}
                        onChange={(v) => patchGlow({ haloCount: v })}
                      />
                      <StudioSlider
                        label="发光强度"
                        value={selectedLayer.glow.intensity}
                        min={0.1}
                        max={2.5}
                        step={0.05}
                        format={(v) => v.toFixed(2)}
                        onChange={(v) => patchGlow({ intensity: v })}
                      />
                      <StudioSlider
                        label="轮廓清晰度"
                        value={selectedLayer.glow.edgeClarity}
                        min={0.1}
                        max={2.0}
                        step={0.05}
                        format={(v) => v.toFixed(2)}
                        onChange={(v) => patchGlow({ edgeClarity: v })}
                      />
                      <StudioSlider
                        label="内发光强度"
                        value={selectedLayer.glow.innerGlowStrength}
                        min={0}
                        max={1.5}
                        step={0.05}
                        format={(v) => v.toFixed(2)}
                        onChange={(v) => patchGlow({ innerGlowStrength: v })}
                      />
                      <StudioSlider
                        label="光线数量"
                        value={selectedLayer.glow.rayCount}
                        min={0}
                        max={32}
                        onChange={(v) => patchGlow({ rayCount: Math.round(v) })}
                      />
                      <StudioSlider
                        label="光线长度"
                        value={selectedLayer.glow.rayLength}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchGlow({ rayLength: v })}
                      />
                      <StudioSlider
                        label="闪烁速度"
                        value={selectedLayer.glow.flickerSpeed}
                        min={0.1}
                        max={3.0}
                        step={0.1}
                        format={(v) => `${v.toFixed(1)}X`}
                        onChange={(v) => patchGlow({ flickerSpeed: v })}
                      />
                      <StudioSlider
                        label="光晕宽度"
                        value={selectedLayer.glow.haloWidth}
                        min={0.5}
                        max={10}
                        step={0.1}
                        format={(v) => v.toFixed(2)}
                        onChange={(v) => patchGlow({ haloWidth: v })}
                      />
                      <StudioSlider
                        label="光斑范围"
                        value={selectedLayer.glow.spotRange}
                        min={0}
                        max={40}
                        suffix="%"
                        onChange={(v) => patchGlow({ spotRange: v })}
                      />
                      <StudioSlider
                        label="粒子大小"
                        value={selectedLayer.glow.particleSize}
                        min={0.3}
                        max={3.0}
                        step={0.05}
                        format={(v) => `${v.toFixed(2)}X`}
                        onChange={(v) => patchGlow({ particleSize: v })}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <StudioToggleBtn
                        label={`混合：${selectedLayer.glow.blendMode === 'screen' ? '滤色' : '叠加'}`}
                        active={true}
                        onClick={() =>
                          patchGlow({
                            blendMode:
                              selectedLayer.glow.blendMode === 'screen' ? 'lighter' : 'screen',
                          })
                        }
                      />
                      <StudioToggleBtn
                        label={`动态闪烁：${selectedLayer.glow.dynamicFlicker ? '开' : '关'}`}
                        active={selectedLayer.glow.dynamicFlicker}
                        onClick={() =>
                          patchGlow({ dynamicFlicker: !selectedLayer.glow.dynamicFlicker })
                        }
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => patchGlow({ enabled: false })}
                      className="w-full h-8 rounded-md bg-[#2a1a1d] hover:bg-[#3f1f24] border border-red-900/50 text-[12px] text-red-200 cursor-pointer transition-colors"
                    >
                      移除发光
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        )}

        {/* 4. TYNDALL LIGHT BEAMS TAB (光斑) matching video 1:16-1:27 */}
        {activeTab === 'light' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-slate-200">丁达尔光斑</span>
              <button
                type="button"
                onClick={onStartPickLight}
                className={`h-7 px-3 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                  isPickingLight
                    ? 'bg-amber-500 text-black'
                    : 'bg-[#2563eb] hover:bg-[#1d4ed8] text-white'
                }`}
              >
                {isPickingLight ? '点击画布中...' : '添加光源'}
              </button>
            </div>

            {selectedLayer?.type !== 'light' || !selectedLayer.light ? (
              <div className="rounded-lg bg-[#161820] border border-[#242836] p-4 text-center space-y-2">
                <p className="text-[11.5px] text-slate-400">
                  点击「添加光源」，然后在画布中点击任意位置放置丁达尔体积光束。
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between px-2.5 py-2 rounded-md bg-[#181a23] border border-[#262a38]">
                  <div>
                    <div className="text-[10.5px] text-slate-400">光源点</div>
                    <div className="text-[12px] font-mono tabular-nums text-slate-100">
                      {selectedLayer.light.originX}% / {selectedLayer.light.originY}%
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onStartPickLight}
                    className="h-7 px-2.5 rounded bg-[#252938] hover:bg-[#34394e] text-[11px] text-slate-200 cursor-pointer"
                  >
                    重新选点
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <StudioSlider
                    label="X 坐标"
                    value={selectedLayer.light.originX}
                    min={0}
                    max={100}
                    step={0.1}
                    suffix="%"
                    onChange={(v) => patchLight({ originX: Number(v.toFixed(1)) })}
                  />
                  <StudioSlider
                    label="Y 坐标"
                    value={selectedLayer.light.originY}
                    min={0}
                    max={100}
                    step={0.1}
                    suffix="%"
                    onChange={(v) => patchLight({ originY: Number(v.toFixed(1)) })}
                  />
                  <StudioSlider
                    label="光片数量"
                    value={selectedLayer.light.rayCount}
                    min={1}
                    max={12}
                    onChange={(v) => patchLight({ rayCount: Math.round(v) })}
                  />
                  <StudioSlider
                    label="光片间距"
                    value={selectedLayer.light.raySpacing}
                    min={60}
                    max={360}
                    suffix="%"
                    onChange={(v) => patchLight({ raySpacing: Math.round(v) })}
                  />
                  <StudioSlider
                    label="照射长度"
                    value={selectedLayer.light.length}
                    min={60}
                    max={750}
                    suffix="PX"
                    onChange={(v) => patchLight({ length: Math.round(v) })}
                  />
                  <StudioSlider
                    label="照射方向"
                    value={selectedLayer.light.direction}
                    min={0}
                    max={360}
                    suffix="°"
                    onChange={(v) => patchLight({ direction: Math.round(v) })}
                  />
                  <StudioSlider
                    label="扩散角度"
                    value={selectedLayer.light.spreadAngle}
                    min={5}
                    max={180}
                    suffix="°"
                    onChange={(v) => patchLight({ spreadAngle: Math.round(v) })}
                  />
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-400">衰减曲线</span>
                    <select
                      aria-label="衰减曲线"
                      value={selectedLayer.light.falloffCurve}
                      onChange={(e) =>
                        patchLight({
                          falloffCurve: e.target.value as 'smooth' | 'linear' | 'exponential',
                        })
                      }
                      className="w-full h-7 px-2 rounded bg-[#1a1c24] border border-[#2a2e3d] text-[11px] text-slate-200"
                    >
                      <option value="smooth">平滑曲线</option>
                      <option value="linear">线性衰减</option>
                      <option value="exponential">指数衰减</option>
                    </select>
                  </div>
                  <StudioSlider
                    label="柔化程度"
                    value={selectedLayer.light.softness}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(v) => patchLight({ softness: Math.round(v) })}
                  />
                  <StudioSlider
                    label="光斑强度"
                    value={selectedLayer.light.intensity}
                    min={10}
                    max={100}
                    suffix="%"
                    onChange={(v) => patchLight({ intensity: Math.round(v) })}
                  />
                </div>

                {/* Natural Dynamic */}
                <div className="pt-2 border-t border-[#1f222d] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] text-slate-300">自然动态</span>
                    <StudioToggleBtn
                      label={`动态：${selectedLayer.light.dynamicEnabled ? '开' : '关'}`}
                      active={selectedLayer.light.dynamicEnabled}
                      onClick={() =>
                        patchLight({ dynamicEnabled: !selectedLayer.light!.dynamicEnabled })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <StudioSlider
                      label="动态速度"
                      value={selectedLayer.light.dynamicSpeed}
                      min={0.2}
                      max={3.0}
                      step={0.1}
                      format={(v) => `${v.toFixed(2)}X`}
                      onChange={(v) => patchLight({ dynamicSpeed: v })}
                    />
                    <StudioSlider
                      label="摆动幅度"
                      value={selectedLayer.light.swayAmplitude}
                      min={0}
                      max={25}
                      step={0.5}
                      format={(v) => `${v.toFixed(1)}°`}
                      onChange={(v) => patchLight({ swayAmplitude: v })}
                    />
                  </div>
                </div>

                {/* Near / Far Colors */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <label className="space-y-1 cursor-pointer">
                    <span className="text-[11px] text-slate-400">近端颜色</span>
                    <div className="h-8 px-2 rounded bg-[#1a1c24] border border-[#2a2e3d] flex items-center gap-2">
                      <input
                        type="color"
                        aria-label="近端颜色"
                        value={selectedLayer.light.nearColor}
                        onChange={(e) => patchLight({ nearColor: e.target.value })}
                        className="w-5 h-5 bg-transparent border-0"
                      />
                      <span className="text-[11px] font-mono text-slate-300">
                        {selectedLayer.light.nearColor}
                      </span>
                    </div>
                  </label>
                  <label className="space-y-1 cursor-pointer">
                    <span className="text-[11px] text-slate-400">远端颜色</span>
                    <div className="h-8 px-2 rounded bg-[#1a1c24] border border-[#2a2e3d] flex items-center gap-2">
                      <input
                        type="color"
                        aria-label="远端颜色"
                        value={selectedLayer.light.farColor}
                        onChange={(e) => patchLight({ farColor: e.target.value })}
                        className="w-5 h-5 bg-transparent border-0"
                      />
                      <span className="text-[11px] font-mono text-slate-300">
                        {selectedLayer.light.farColor}
                      </span>
                    </div>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteLayer(selectedLayer.id)}
                  className="w-full h-8 rounded-md bg-[#2a1a1d] hover:bg-[#3f1f24] border border-red-900/50 text-[12px] text-red-200 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>移除光斑</span>
                </button>
              </>
            )}
          </div>
        )}

        {/* 5. PARTICLE EFFECTS TAB (粒子) matching video 0:32-0:46 & 0:55-1:08 */}
        {activeTab === 'particle' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-slate-200">粒子特效</span>
              <button
                type="button"
                onClick={() =>
                  onAddParticleLayer(
                    selectedLayer?.type === 'image' ? selectedLayer.id : imageLayers[0]?.id ?? null
                  )
                }
                className="h-7 px-3 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-[11px] font-medium text-white cursor-pointer transition-colors"
              >
                添加粒子
              </button>
            </div>

            {selectedLayer?.type !== 'particle' || !selectedLayer.particle ? (
              <div className="rounded-lg bg-[#161820] border border-[#242836] p-4 text-center">
                <p className="text-[11.5px] text-slate-400">
                  当前选中图层不是粒子层，点击右上角「添加粒子」即可新建粒子发射图层。
                </p>
              </div>
            ) : (
              <>
                {/* Dynamic Forms */}
                <div className="space-y-1.5">
                  <span className="text-[11px] text-slate-400">动态形式</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['fall', '飘落'],
                        ['emit', '发射'],
                        ['flame', '火焰升腾'],
                        ['wave', '波浪流动'],
                        ['vortex', '漩涡融合'],
                        ['twinkle', '闪烁星星'],
                      ] as Array<[ParticleDynamicMode, string]>
                    ).map(([id, label]) => (
                      <StudioToggleBtn
                        key={id}
                        label={label}
                        showDot={id === 'emit'}
                        active={selectedLayer.particle!.mode === id}
                        onClick={() => patchParticle({ mode: id })}
                      />
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <StudioSlider
                    label="场强度"
                    value={selectedLayer.particle.fieldStrength}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(v) => patchParticle({ fieldStrength: Math.round(v) })}
                  />
                  <StudioSlider
                    label="影响范围"
                    value={selectedLayer.particle.influenceRange}
                    min={5}
                    max={100}
                    suffix="%"
                    onChange={(v) => patchParticle({ influenceRange: Math.round(v) })}
                  />
                </div>

                {/* Emit from Layer dropdown */}
                <div className="space-y-1">
                  <span className="text-[11px] text-slate-400">从图层发射（可选）</span>
                  <select
                    aria-label="从图层发射"
                    value={selectedLayer.particle.sourceLayerId ?? ''}
                    onChange={(e) =>
                      patchParticle({ sourceLayerId: e.target.value || null })
                    }
                    className="w-full h-8 px-2.5 rounded-md bg-[#1a1c24] border border-[#2a2e3d] text-[12px] text-slate-200"
                  >
                    <option value="">不使用 - 保持当前方式</option>
                    {imageLayers.map((imgL) => (
                      <option key={imgL.id} value={imgL.id}>
                        {imgL.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Custom Guide Path matching video 0:34-0:44 */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">自定义牵引路径（可选）</span>
                    <span className="text-indigo-400 font-mono">
                      {selectedLayer.particle.guidePath.length > 0
                        ? `已绘制 · ${selectedLayer.particle.guidePath.length}点`
                        : '未绘制'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={isDrawingPath ? onFinishDrawPath : onStartDrawPath}
                      className={`h-7 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                        isDrawingPath
                          ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                          : 'bg-[#252938] hover:bg-[#32374a] text-slate-100'
                      }`}
                    >
                      {isDrawingPath
                        ? '完成路径'
                        : selectedLayer.particle.guidePath.length > 0
                        ? '重新绘制'
                        : '绘制路径'}
                    </button>
                    <button
                      type="button"
                      onClick={onClearGuidePath}
                      className="h-7 rounded bg-[#1b1e28] hover:bg-[#272b39] border border-[#2b2f3f] text-[11px] text-slate-300 cursor-pointer"
                    >
                      清除
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        patchParticle({ showGuidePath: !selectedLayer.particle!.showGuidePath })
                      }
                      className="h-7 rounded bg-[#1b1e28] hover:bg-[#272b39] border border-[#2b2f3f] text-[11px] text-slate-300 cursor-pointer"
                    >
                      {selectedLayer.particle.showGuidePath ? '隐藏' : '显示'}
                    </button>
                  </div>
                </div>

                {/* Emit Angle & Spread */}
                <div className="grid grid-cols-2 gap-3">
                  <StudioSlider
                    label="发射角度"
                    value={selectedLayer.particle.emitAngle}
                    min={0}
                    max={360}
                    suffix="°"
                    onChange={(v) => patchParticle({ emitAngle: Math.round(v) })}
                  />
                  <StudioSlider
                    label="扩散角"
                    value={selectedLayer.particle.spreadAngle}
                    min={0}
                    max={360}
                    suffix="°"
                    onChange={(v) => patchParticle({ spreadAngle: Math.round(v) })}
                  />
                </div>
                <StudioSlider
                  label="扩散范围"
                  value={selectedLayer.particle.spreadRange}
                  min={0}
                  max={100}
                  step={0.5}
                  format={(v) => `${v.toFixed(1)}%`}
                  onChange={(v) => patchParticle({ spreadRange: v })}
                />

                {/* Particle Element Style & Params */}
                <div className="pt-2 border-t border-[#1f222d] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-slate-300">粒子元素</span>
                    <button
                      type="button"
                      onClick={() =>
                        patchParticle({ seed: Math.floor(Math.random() * 999999) })
                      }
                      className="h-6 px-2 rounded bg-[#1b1e28] hover:bg-[#272b39] border border-[#2b2f3f] text-[11px] text-slate-300 flex items-center gap-1 cursor-pointer"
                    >
                      <Shuffle className="w-3 h-3" />
                      <span>粒子随机</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label="粒子样式"
                      value={selectedLayer.particle.shape}
                      onChange={(e) => patchParticle({ shape: e.target.value as ParticleShape })}
                      className="flex-1 h-8 px-2.5 rounded-md bg-[#1a1c24] border border-[#2a2e3d] text-[12px] text-slate-200"
                    >
                      <option value="sparkle">闪光</option>
                      <option value="snowflake">雪花</option>
                      <option value="star">星星</option>
                      <option value="dot">光点</option>
                      <option value="bubble">气泡</option>
                      <option value="heart">爱心</option>
                      <option value="custom">
                        {locale === 'ar'
                          ? 'صورة مخصصة'
                          : locale === 'en'
                          ? 'Custom Image'
                          : '自定义图片'}
                      </option>
                    </select>
                    <input
                      type="color"
                      aria-label="粒子颜色"
                      value={selectedLayer.particle.color}
                      onChange={(e) => patchParticle({ color: e.target.value })}
                      className="w-8 h-8 rounded bg-[#1a1c24] border border-[#2a2e3d] p-0.5 cursor-pointer"
                    />
                  </div>

                  {/* Upload custom image to use as the animated particle/star! */}
                  <div className="flex items-center gap-2 rounded-lg bg-[#151822] border border-[#262b3d] p-2">
                    {selectedLayer.particle.customImageSrc ? (
                      <img
                        src={selectedLayer.particle.customImageSrc}
                        alt=""
                        className="w-9 h-9 rounded object-contain bg-black/50 border border-[#30364a] shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded bg-black/40 border border-dashed border-[#343b52] flex items-center justify-center text-slate-500 shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                      </div>
                    )}
                    <label className="flex-1 h-8 px-2.5 rounded-md bg-[#1f2638] hover:bg-[#29324a] border border-cyan-500/40 text-[11px] font-medium text-cyan-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {locale === 'ar'
                          ? selectedLayer.particle.customImageSrc
                            ? 'تغيير صورة الجزيئات'
                            : 'رفع صورة بدلاً من النجوم'
                          : locale === 'en'
                          ? selectedLayer.particle.customImageSrc
                            ? 'Change Particle Image'
                            : 'Upload Custom Particle'
                          : '上传自定义粒子图'}
                      </span>
                      <input
                        type="file"
                        accept="image/*,.svga"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          if (isSvgaFile(file)) {
                            void extractSvgaFirstFrameDataUrl(file, 256)
                              .then(({ dataUrl }) => {
                                patchParticle({
                                  shape: 'custom',
                                  customImageSrc: dataUrl,
                                });
                              })
                              .catch(() => undefined);
                            e.target.value = '';
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              patchParticle({
                                shape: 'custom',
                                customImageSrc: reader.result,
                              });
                            }
                          };
                          reader.readAsDataURL(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {selectedLayer.particle.customImageSrc && (
                      <button
                        type="button"
                        onClick={() =>
                          patchParticle({ shape: 'sparkle', customImageSrc: undefined })
                        }
                        title={locale === 'ar' ? 'إزالة الصورة' : 'Clear'}
                        className="h-8 w-8 rounded-md bg-[#261a20] hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <StudioSlider
                      label="粒子数量"
                      value={selectedLayer.particle.count}
                      min={5}
                      max={100}
                      onChange={(v) => patchParticle({ count: Math.round(v) })}
                    />
                    <StudioSlider
                      label="粒子大小"
                      value={selectedLayer.particle.size}
                      min={2}
                      max={20}
                      suffix="PX"
                      onChange={(v) => patchParticle({ size: Math.round(v) })}
                    />
                    <StudioSlider
                      label="速度"
                      value={selectedLayer.particle.speed}
                      min={0.2}
                      max={3.0}
                      step={0.1}
                      format={(v) => v.toFixed(1)}
                      onChange={(v) => patchParticle({ speed: v })}
                    />
                    <StudioSlider
                      label="随机"
                      value={selectedLayer.particle.randomness}
                      min={0}
                      max={1}
                      step={0.05}
                      format={(v) => v.toFixed(2)}
                      onChange={(v) => patchParticle({ randomness: v })}
                    />
                    <StudioSlider
                      label="生命周期"
                      value={selectedLayer.particle.lifeCycle}
                      min={0.3}
                      max={2.5}
                      step={0.05}
                      format={(v) => v.toFixed(2)}
                      onChange={(v) => patchParticle({ lifeCycle: v })}
                    />
                    <StudioSlider
                      label="闪烁频率"
                      value={selectedLayer.particle.twinkleFreq}
                      min={0}
                      max={5}
                      step={0.2}
                      format={(v) => v.toFixed(1)}
                      onChange={(v) => patchParticle({ twinkleFreq: v })}
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* 6. SEQUENCE FRAMES TAB (序列帧 & Fire VFX) */}
        {activeTab === 'sequence' && (
          <div className="space-y-4">
            {/* Custom Fire / Any-Format VFX Upload + Auto Any-Color Background Remover + Standalone SVGA Export */}
            <FireVfxAutoKeyStudio
              locale={locale}
              onAddSequenceLayer={onAddSequenceLayer}
              onExportStandaloneVfx={onExportStandaloneVfx}
            />

            {selectedLayer?.type === 'sequence' && selectedLayer.sequence && (
              <div className="space-y-3 pb-3 border-b border-[#1f222d]">
                <span className="text-[12px] font-medium text-slate-200">序列帧设置</span>
                <div className="grid grid-cols-2 gap-3">
                  <StudioSlider
                    label="播放速度"
                    value={selectedLayer.sequence.speed}
                    min={0.2}
                    max={3.0}
                    step={0.1}
                    format={(v) => `${v.toFixed(1)}x`}
                    onChange={(v) => patchSequence({ speed: v })}
                  />
                  <StudioSlider
                    label="透明度"
                    value={selectedLayer.sequence.opacity}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(v) => patchSequence({ opacity: Math.round(v) })}
                  />
                  <StudioSlider
                    label="色相"
                    value={selectedLayer.sequence.hue}
                    min={-180}
                    max={180}
                    suffix="°"
                    onChange={(v) => patchSequence({ hue: Math.round(v) })}
                  />
                  <StudioSlider
                    label="亮度"
                    value={selectedLayer.sequence.brightness}
                    min={50}
                    max={200}
                    suffix="%"
                    onChange={(v) => patchSequence({ brightness: Math.round(v) })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <StudioToggleBtn
                    label="循环播放"
                    active={selectedLayer.sequence.playMode === 'loop'}
                    onClick={() => patchSequence({ playMode: 'loop' })}
                  />
                  <StudioToggleBtn
                    label="往返播放"
                    active={selectedLayer.sequence.playMode === 'pingpong'}
                    onClick={() => patchSequence({ playMode: 'pingpong' })}
                  />
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-slate-200">
                  {locale === 'ar'
                    ? `مكتبة التأثيرات النارية والمتتابعة (${VFX_CATALOG.length + sequenceLibrary.length})`
                    : locale === 'en'
                    ? `Fire VFX & Sequence Library (${VFX_CATALOG.length + sequenceLibrary.length})`
                    : `序列帧 & VFX 特效库 (${VFX_CATALOG.length + sequenceLibrary.length})`}
                </span>
                <button
                  type="button"
                  onClick={() => setShowExternalSources((v) => !v)}
                  className="text-[10.5px] text-indigo-300 hover:text-indigo-200 flex items-center gap-1 cursor-pointer"
                >
                  <Globe className="w-3 h-3" />
                  <span>{t.vfxResources}</span>
                </button>
              </div>

              {showExternalSources && (
                <div className="rounded-lg bg-[#141722] border border-[#2a2f44] p-2.5 space-y-2 text-[11px]">
                  <div className="text-slate-300 font-medium">{t.vfxResources}</div>
                  {EXTERNAL_VFX_SOURCES.map((src) => (
                    <div key={src.name} className="border-t border-[#222638] pt-1.5 first:border-0 first:pt-0">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-indigo-300">{src.name}</span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {src.url.replace(/^https?:\/\//, '')}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-slate-400 leading-snug mt-0.5">
                        {locale === 'ar' ? src.descAr : locale === 'en' ? src.descEn : src.descZh}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Search 640+ VFX Library */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={vfxQuery}
                  onChange={(e) => {
                    setVfxQuery(e.target.value);
                    setVfxVisibleCount(18);
                  }}
                  placeholder={t.searchVfx}
                  data-testid="vfx-search-input"
                  className="w-full h-8 pl-8 pr-2.5 rounded-md bg-[#161822] border border-[#282d3f] text-[11.5px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* 12 Curated VFX Categories */}
              <div className="flex flex-wrap gap-1" data-testid="vfx-category-bar">
                {VFX_CATEGORIES.map((cat) => {
                  const active = vfxCategory === cat.id;
                  const label =
                    locale === 'ar' ? cat.labelAr : locale === 'en' ? cat.labelEn : cat.labelZh;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setVfxCategory(cat.id);
                        setVfxVisibleCount(18);
                      }}
                      className={`px-2 py-1 rounded text-[10.5px] font-medium cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#4f46e5] text-white'
                          : 'bg-[#171a24] text-slate-400 hover:bg-[#222636] hover:text-slate-200 border border-[#242838]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Classic built-in sequences (shown when browsing All without query) */}
              {vfxCategory === 'all' && !vfxQuery.trim() && (
                <div className="grid grid-cols-2 gap-2">
                  {sequenceLibrary.slice(0, 7).map((item) => (
                    <SequenceThumbCard
                      key={item.id}
                      item={item}
                      onAdd={() => onAddSequenceLayer(item)}
                    />
                  ))}

                  {/* Upload custom sequence card */}
                  <label className="rounded-lg bg-[#161820] border border-dashed border-[#363b50] hover:border-indigo-400 aspect-square flex flex-col items-center justify-center gap-2 text-slate-400 hover:text-indigo-200 cursor-pointer transition-colors">
                    <Upload className="w-5 h-5" />
                    <span className="text-[11px] font-medium">添加序列帧</span>
                    <input
                      type="file"
                      accept="image/png,image/webp"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          onUploadCustomSequence(e.target.files);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                </div>
              )}

              {/* 640+ Curated Procedural VFX Grid (Lazy chunked rendering) */}
              <div className="pt-1 border-t border-[#1f222d]">
                <div className="flex items-center justify-between text-[10.5px] text-slate-400 mb-2">
                  <span>
                    {locale === 'ar'
                      ? `مكتبة المؤثرات الاحترافية (${filteredVfx.length} تأثير)`
                      : locale === 'en'
                      ? `Pro VFX Library (${filteredVfx.length} effects)`
                      : `精选动效素材库（共 ${filteredVfx.length} 款）`}
                  </span>
                  <span className="font-mono text-slate-500">
                    {visibleVfx.length}/{filteredVfx.length}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2" data-testid="vfx-catalog-grid">
                  {visibleVfx.map((preset) => (
                    <VfxCatalogCard
                      key={preset.id}
                      preset={preset}
                      locale={locale}
                      onAdd={handleAddVfxPreset}
                    />
                  ))}
                </div>

                {visibleVfx.length < filteredVfx.length && (
                  <button
                    type="button"
                    onClick={() => setVfxVisibleCount((c) => c + 24)}
                    className="mt-2.5 w-full h-8 rounded-md bg-[#1b1f2e] hover:bg-[#252a40] border border-[#2d334c] text-[11.5px] font-medium text-indigo-300 cursor-pointer transition-colors"
                  >
                    {t.loadMore} ({filteredVfx.length - visibleVfx.length}+)
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 7. DISPLACEMENT & HAIR/FUR FLOW TAB (置换 / 毛发飘动) */}
        {activeTab === 'displacement' && (
          <>
            {!selectedLayer || selectedLayer.type !== 'image' ? (
              <p className="text-[12px] text-slate-500 text-center py-8">
                {locale === 'ar'
                  ? 'اختر طبقة صورة لتفعيل التموج أو انسياب الشعر والفرو'
                  : locale === 'en'
                  ? 'Select an image layer to configure wave displacement or hair/fur flow'
                  : '请选择一个图片图层以配置波形置换或毛发飘动'}
              </p>
            ) : (
              <div className="space-y-3.5">
                {/* Mode Switcher: Wave Displacement vs Hair/Fur Flow */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#161822] border border-[#242838]">
                  <button
                    type="button"
                    onClick={() => patchDisplacement({ mode: 'wave' })}
                    className={`h-7 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                      (selectedLayer.displacement.mode ?? 'wave') === 'wave'
                        ? 'bg-[#2563eb] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {locale === 'ar' ? 'تموج عام' : locale === 'en' ? 'Wave Displace' : '波形置换'}
                  </button>
                  <button
                    type="button"
                    data-testid="hair-flow-mode-btn"
                    onClick={() => patchDisplacement({ mode: 'hair' })}
                    className={`h-7 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                      selectedLayer.displacement.mode === 'hair'
                        ? 'bg-fuchsia-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {locale === 'ar' ? 'انسياب الشعر والفرو' : locale === 'en' ? 'Hair / Fur Flow' : '毛发飘动'}
                  </button>
                </div>

                {selectedLayer.displacement.mode === 'hair' ? (
                  <HairFlowInspectorPanel
                    locale={locale}
                    layer={selectedLayer}
                    canvasTool={canvasTool}
                    onSetCanvasTool={onSetCanvasTool}
                    onStartNewHairPath={onStartNewHairPath}
                    onUpdateLayer={onUpdateLayer}
                  />
                ) : (
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-slate-200">
                        {locale === 'ar' ? 'مؤثر التموج ورفرفة الأعلام' : locale === 'en' ? 'Wave & Flag Motion' : '置换与旗帜波动'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          patchDisplacement({ enabled: !selectedLayer.displacement.enabled })
                        }
                        className={`h-7 px-3 rounded text-[11px] font-medium cursor-pointer ${
                          selectedLayer.displacement.enabled
                            ? 'bg-[#7f1d1d]/70 text-red-100'
                            : 'bg-[#2563eb] text-white'
                        }`}
                      >
                        {selectedLayer.displacement.enabled
                          ? locale === 'ar'
                            ? 'إيقاف'
                            : locale === 'en'
                            ? 'Disable'
                            : '关闭置换'
                          : locale === 'ar'
                          ? 'تفعيل'
                          : locale === 'en'
                          ? 'Enable'
                          : '启用置换'}
                      </button>
                    </div>

                    {/* One-Click Automatic Flag & Wave Presets */}
                    <div className="rounded-lg bg-[#151822] border border-amber-500/25 p-2 space-y-1.5">
                      <span className="text-[11px] font-medium text-amber-200 block">
                        {locale === 'ar'
                          ? 'تأثيرات تلقائية جاهزة (أعلام وتموجات)'
                          : locale === 'en'
                          ? 'One-Click Flag & Wave Presets'
                          : '一键自动旗帜与波动预设'}
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            {
                              id: 'flag_left_smooth',
                              label: locale === 'ar' ? 'علم يرفرف (يسار)' : locale === 'en' ? 'Flag Wave (L)' : '旗帜飘扬(左)',
                              patch: { waveType: 'flag' as const, pinEdge: 'left' as const, amplitude: 7, frequency: 4, speed: 1.4, direction: 0, phaseOffset: 0 },
                            },
                            {
                              id: 'flag_right_smooth',
                              label: locale === 'ar' ? 'علم يرفرف (يمين)' : locale === 'en' ? 'Flag Wave (R)' : '旗帜飘扬(右)',
                              patch: { waveType: 'flag' as const, pinEdge: 'right' as const, amplitude: 7, frequency: 4, speed: 1.4, direction: 180, phaseOffset: 120 },
                            },
                            {
                              id: 'flag_flutter_fast',
                              label: locale === 'ar' ? 'رفرفة علم سريعة' : locale === 'en' ? 'Fast Flutter' : '疾风抖动旗帜',
                              patch: { waveType: 'flag_flutter' as const, pinEdge: 'left' as const, amplitude: 8.5, frequency: 6.5, speed: 2.2, direction: 0, phaseOffset: 0 },
                            },
                            {
                              id: 'royal_breeze',
                              label: locale === 'ar' ? 'نسيم ملكي هادئ' : locale === 'en' ? 'Royal Breeze' : '皇家微风轻摆',
                              patch: { waveType: 'breeze' as const, pinEdge: 'left' as const, amplitude: 5, frequency: 2.5, speed: 0.9, direction: 0, phaseOffset: 0 },
                            },
                            {
                              id: 'wind_storm',
                              label: locale === 'ar' ? 'عاصفة رياح قوية' : locale === 'en' ? 'Wind Gust' : '强风呼啸',
                              patch: { waveType: 'wind_gust' as const, pinEdge: 'left' as const, amplitude: 11, frequency: 5.5, speed: 2.4, direction: 0, phaseOffset: 0 },
                            },
                            {
                              id: 'hanging_banner',
                              label: locale === 'ar' ? 'راية معلّقة (فوق)' : locale === 'en' ? 'Hanging Banner' : '悬挂横幅摆动',
                              patch: { waveType: 'banner' as const, pinEdge: 'top' as const, amplitude: 8, frequency: 3.5, speed: 1.3, direction: 90, phaseOffset: 0 },
                            },
                            {
                              id: 'silk_ribbon',
                              label: locale === 'ar' ? 'شريط حرير انسيابي' : locale === 'en' ? 'Silk Ribbon' : '丝带柔波',
                              patch: { waveType: 'silk' as const, pinEdge: 'left' as const, amplitude: 7.5, frequency: 3.5, speed: 1.2, direction: 0, phaseOffset: 45 },
                            },
                            {
                              id: 'water_calm',
                              label: locale === 'ar' ? 'تموج مائي صافي' : locale === 'en' ? 'Water Ripple' : '清澈水波',
                              patch: { waveType: 'ripple' as const, pinEdge: 'none' as const, amplitude: 5, frequency: 4.5, speed: 1.2, direction: 0, phaseOffset: 0 },
                            },
                            {
                              id: 'energy_pulse',
                              label: locale === 'ar' ? 'اهتزاز طاقة' : locale === 'en' ? 'Energy Shimmer' : '能量震荡',
                              patch: { waveType: 'energy' as const, pinEdge: 'none' as const, amplitude: 4.5, frequency: 6, speed: 2.0, direction: 45, phaseOffset: 0 },
                            },
                            {
                              id: 'heat_shimmer',
                              label: locale === 'ar' ? 'سراب حرارة ناعم' : locale === 'en' ? 'Soft Heat Haze' : '柔和热浪',
                              patch: { waveType: 'heat' as const, pinEdge: 'none' as const, amplitude: 3.5, frequency: 5, speed: 1.2, direction: 270, phaseOffset: 0 },
                            },
                          ] as const
                        ).map((preset) => {
                          const isActive =
                            selectedLayer.displacement.enabled &&
                            selectedLayer.displacement.presetId === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              data-testid={`wave-preset-${preset.id}`}
                              onClick={() =>
                                patchDisplacement({
                                  ...preset.patch,
                                  presetId: preset.id,
                                  enabled: true,
                                })
                              }
                              className={`h-7.5 px-2 rounded-md border text-[10.5px] font-medium cursor-pointer transition-all truncate ${
                                isActive
                                  ? 'bg-amber-500/20 border-amber-400 text-amber-100 shadow-[0_0_0_1px_rgba(251,191,36,0.25)]'
                                  : 'bg-[#1a1d28] border-[#282e40] text-slate-200 hover:border-amber-400/60 hover:bg-[#232736]'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Wave Physics Type */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] text-slate-400 block">
                        {locale === 'ar' ? 'نمط الحركة' : locale === 'en' ? 'Motion Style' : '波动类型'}
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            ['flag', locale === 'ar' ? 'رفرفة علم' : locale === 'en' ? 'Flag' : '旗帜飘动'],
                            ['flag_flutter', locale === 'ar' ? 'رفرفة سريعة' : locale === 'en' ? 'Flutter' : '疾风抖动'],
                            ['breeze', locale === 'ar' ? 'نسيم هادئ' : locale === 'en' ? 'Breeze' : '微风轻摆'],
                            ['banner', locale === 'ar' ? 'راية معلّقة' : locale === 'en' ? 'Banner' : '悬挂横幅'],
                            ['wind_gust', locale === 'ar' ? 'عاصفة رياح' : locale === 'en' ? 'Wind Gust' : '强风一阵'],
                            ['silk', locale === 'ar' ? 'حرير' : locale === 'en' ? 'Silk' : '丝带'],
                            ['ripple', locale === 'ar' ? 'تموج مائي' : locale === 'en' ? 'Ripple' : '水波荡漾'],
                            ['energy', locale === 'ar' ? 'تموج طاقة' : locale === 'en' ? 'Energy' : '能量扭曲'],
                            ['heat', locale === 'ar' ? 'موجة حرارة' : locale === 'en' ? 'Heat' : '火焰热浪'],
                          ] as const
                        ).map(([id, label]) => (
                          <StudioToggleBtn
                            key={id}
                            label={label}
                            active={selectedLayer.displacement.waveType === id}
                            onClick={() =>
                              patchDisplacement({ waveType: id, presetId: undefined, enabled: true })
                            }
                          />
                        ))}
                      </div>
                    </div>

                    {/* Fixed Pole / Anchor Edge for Flags & Banners */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] text-slate-400 block">
                        {locale === 'ar'
                          ? 'تثبيت طرف العلم (السارية)'
                          : locale === 'en'
                          ? 'Fixed Pole Edge'
                          : '旗杆固定边'}
                      </span>
                      <div className="grid grid-cols-5 gap-1">
                        {(
                          [
                            ['left', locale === 'ar' ? 'يسار' : locale === 'en' ? 'Left' : '左'],
                            ['right', locale === 'ar' ? 'يمين' : locale === 'en' ? 'Right' : '右'],
                            ['top', locale === 'ar' ? 'أعلى' : locale === 'en' ? 'Top' : '上'],
                            ['bottom', locale === 'ar' ? 'أسفل' : locale === 'en' ? 'Bot' : '下'],
                            ['none', locale === 'ar' ? 'حر' : locale === 'en' ? 'Free' : '自由'],
                          ] as const
                        ).map(([edge, label]) => {
                          const curPin =
                            selectedLayer.displacement.pinEdge ??
                            (selectedLayer.displacement.waveType === 'banner'
                              ? 'top'
                              : selectedLayer.displacement.waveType === 'ripple' ||
                                selectedLayer.displacement.waveType === 'energy' ||
                                selectedLayer.displacement.waveType === 'heat'
                              ? 'none'
                              : 'left');
                          return (
                            <button
                              key={edge}
                              type="button"
                              onClick={() =>
                                patchDisplacement({ pinEdge: edge, presetId: undefined, enabled: true })
                              }
                              className={`h-7 rounded border text-[10.5px] font-medium cursor-pointer transition-colors ${
                                curPin === edge
                                  ? 'bg-blue-600/30 border-blue-400 text-blue-100'
                                  : 'bg-[#171a24] border-[#262b3b] text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-3 pt-1">
                      <StudioSlider
                        label={locale === 'ar' ? 'قوة التموج' : locale === 'en' ? 'Strength' : '置换强度'}
                        value={selectedLayer.displacement.amplitude}
                        min={0}
                        max={25}
                        step={0.5}
                        suffix="PX"
                        onChange={(v) => patchDisplacement({ amplitude: v, presetId: undefined, enabled: true })}
                      />
                      <StudioSlider
                        label={locale === 'ar' ? 'تردد الموجة' : locale === 'en' ? 'Frequency' : '波纹频率'}
                        value={selectedLayer.displacement.frequency}
                        min={1}
                        max={12}
                        step={0.5}
                        onChange={(v) => patchDisplacement({ frequency: v, presetId: undefined, enabled: true })}
                      />
                      <StudioSlider
                        label={locale === 'ar' ? 'سرعة التدفق' : locale === 'en' ? 'Speed' : '流动速度'}
                        value={selectedLayer.displacement.speed}
                        min={0.2}
                        max={4.0}
                        step={0.1}
                        format={(v) => `${v.toFixed(1)}X`}
                        onChange={(v) => patchDisplacement({ speed: v, presetId: undefined, enabled: true })}
                      />
                      <StudioSlider
                        label={locale === 'ar' ? 'اتجاه الموجة' : locale === 'en' ? 'Direction' : '风向角度'}
                        value={selectedLayer.displacement.direction ?? 0}
                        min={0}
                        max={360}
                        step={5}
                        suffix="°"
                        onChange={(v) => patchDisplacement({ direction: v, presetId: undefined, enabled: true })}
                      />
                      <StudioSlider
                        label={locale === 'ar' ? 'فرق التوقيت (للعلمين)' : locale === 'en' ? 'Phase Offset' : '相位偏移'}
                        value={selectedLayer.displacement.phaseOffset ?? 0}
                        min={0}
                        max={360}
                        step={15}
                        suffix="°"
                        onChange={(v) => patchDisplacement({ phaseOffset: v, presetId: undefined, enabled: true })}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* 8. 2D SKELETAL BONE ANIMATION TAB (骨骼) */}
        {activeTab === 'skeleton' && (
          <>
            {!selectedLayer || selectedLayer.type !== 'image' ? (
              <p className="text-[12px] text-slate-500 text-center py-6">
                {locale === 'ar'
                  ? 'اختر طبقة صورة لإنشاء هيكل عظمي وتحريك المفاصل والوزن الأحمر'
                  : locale === 'en'
                  ? 'Select an image layer to rig bones and animate skeletal deformation'
                  : '请选择一个图片图层以绘制骨骼与权重范围'}
              </p>
            ) : (
              <SkeletonInspectorPanel
                locale={locale}
                layer={selectedLayer}
                canvasTool={canvasTool}
                onSetCanvasTool={onSetCanvasTool}
                onUpdateLayer={onUpdateLayer}
              />
            )}
          </>
        )}

        {/* 9. INTERACTIVE POINT-TO-POINT LIGHTNING TAB (闪电) */}
        {activeTab === 'lightning' && (
          <LightningInspectorPanel
            locale={locale}
            selectedLayer={selectedLayer}
            canvasTool={canvasTool}
            onSetCanvasTool={onSetCanvasTool}
            onAddLightningLayer={onAddLightningLayer}
            onUpdateLayer={onUpdateLayer}
            onDeleteLayer={onDeleteLayer}
          />
        )}

        {/* 10. OTHER EFFECTS TAB (Flame Path Pen Tool, Flash, Glitch) */}
        {activeTab === 'other' && (
          <>
            {!selectedLayer || selectedLayer.type !== 'image' ? (
              <p className="text-[12px] text-slate-500 text-center py-8">
                {locale === 'ar'
                  ? 'اختر طبقة صورة لرسم مسارات اللهب والنار أو إضافة وميض وتشويش'
                  : locale === 'en'
                  ? 'Select an image layer to draw flame paths or apply flash and glitch effects'
                  : '请选择一个图片图层以绘制火焰路径或添加闪光、故障风动效'}
              </p>
            ) : (
              <OtherEffectsPanel
                locale={locale}
                layer={selectedLayer}
                canvasTool={canvasTool}
                onSetCanvasTool={onSetCanvasTool}
                onStartNewFlamePath={onStartNewFlamePath}
                onUpdateLayer={onUpdateLayer}
              />
            )}
          </>
        )}

        {/* 11. SMART FX MOTION TAB (Auto-animate any uploaded FX image) */}
        {activeTab === 'animate' && (
          <>
            {!selectedLayer || selectedLayer.type !== 'image' ? (
              <p className="text-[12px] text-slate-500 text-center py-8">
                {locale === 'ar'
                  ? 'اختر طبقة صورة لأي تأثير (نار، دوامة، برق، انفجار، دخان) لتحريكها تلقائياً'
                  : locale === 'en'
                  ? 'Select any FX image layer (fire, vortex, lightning, burst, smoke) to auto-animate it'
                  : '请选择一个特效图片图层（火焰、旋涡、闪电、能量、烟雾）以智能驱动'}
              </p>
            ) : (
              <FxAnimatePanel
                locale={locale}
                layer={selectedLayer}
                onUpdateLayer={onUpdateLayer}
                onDecomposeLayer={onDecomposeLayer}
              />
            )}
          </>
        )}

        {/* 12. ISOLATED FRAME PART PINS TAB */}
        {activeTab === 'parts' && (
          <RegionPartsPanel
            layer={selectedLayer}
            locale={locale}
            canvasTool={canvasTool}
            onSetCanvasTool={onSetCanvasTool}
            onUpdateLayer={onUpdateLayer}
            onExtractRegionLayer={onExtractRegionLayer}
          />
        )}
      </div>
    </aside>
  );
};
