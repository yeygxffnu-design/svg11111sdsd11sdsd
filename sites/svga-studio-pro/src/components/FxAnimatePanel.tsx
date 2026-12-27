import React, { useState } from 'react';
import {
  Sparkles,
  Wand2,
  Loader2,
  Flame,
  Wind,
  Zap,
  SunMedium,
  Waves,
  RefreshCw,
  Stars,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Check,
  Layers,
  Bone,
  Eye,
} from 'lucide-react';
import type {
  EditorLayer,
  FxMotionBlendMode,
  FxMotionConfig,
  FxMotionMode,
  FxRigType,
  Locale,
} from '../types/svga';
import {
  FX_MOTION_MODES,
  FX_RIG_TYPES,
  analyzeImageForFxMotion,
  createDefaultFxMotionConfig,
  decomposeImageToLayers,
  type DecomposedImageLayersResult,
} from '../engine/fxMotionEngine';
import { StudioSlider, StudioToggleBtn } from './StudioControls';

interface FxAnimatePanelProps {
  locale: Locale;
  layer: EditorLayer;
  onUpdateLayer: (id: string, patch: Partial<EditorLayer>) => void;
  onDecomposeLayer?: (sourceLayerId: string, result: DecomposedImageLayersResult) => void;
}

const MODE_ICONS: Record<FxMotionMode, React.ReactNode> = {
  'fire-flow': <Flame className="w-3.5 h-3.5" />,
  swirl: <Wind className="w-3.5 h-3.5" />,
  electric: <Zap className="w-3.5 h-3.5" />,
  burst: <SunMedium className="w-3.5 h-3.5" />,
  'liquid-wave': <Waves className="w-3.5 h-3.5" />,
  'spin-pulse': <RefreshCw className="w-3.5 h-3.5" />,
  shimmer: <Stars className="w-3.5 h-3.5" />,
};

export const FxAnimatePanel: React.FC<FxAnimatePanelProps> = ({
  locale,
  layer,
  onUpdateLayer,
  onDecomposeLayer,
}) => {
  const L = (ar: string, zh: string, en: string) =>
    locale === 'ar' ? ar : locale === 'en' ? en : zh;

  const cfg: FxMotionConfig = {
    ...createDefaultFxMotionConfig(),
    ...(layer.fxMotion ?? {}),
  };
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSplitting, setIsSplitting] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [detectedInfo, setDetectedInfo] = useState<{
    label: string;
    rigLabel: string;
    hasDarkBg: boolean;
  } | null>(null);

  const patchFx = (patch: Partial<FxMotionConfig>) => {
    onUpdateLayer(layer.id, {
      fxMotion: { ...cfg, ...patch },
    });
  };

  const getRigLabel = (rt: FxRigType) => {
    const found = FX_RIG_TYPES.find((r) => r.id === rt) ?? FX_RIG_TYPES[0];
    return locale === 'ar' ? found.labelAr : locale === 'en' ? found.labelEn : found.labelZh;
  };

  const handleAutoAnalyze = async () => {
    if (!layer.imageSrc || isAnalyzing) return;
    setIsAnalyzing(true);
    setAnalyzeError(null);
    try {
      const result = await analyzeImageForFxMotion(layer.imageSrc);
      const label =
        locale === 'ar'
          ? result.detectedAr
          : locale === 'en'
          ? result.detectedEn
          : result.detectedZh;
      setDetectedInfo({
        label,
        rigLabel: getRigLabel(result.topology.rigType),
        hasDarkBg: result.hasDarkBg,
      });
      patchFx({
        ...result.recommended,
        enabled: true,
        decomposeLayers: true,
        autoRig: true,
        detectedLabel: label,
      });
    } catch {
      setAnalyzeError(
        L(
          'تعذر تحليل الصورة، يمكنك اختيار نوع التحريك والهيكلة يدوياً بالأسفل.',
          '无法分析图片，请手动选择下方动效与骨架模式。',
          'Could not analyze image. You can pick a motion mode & rig below.'
        )
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSplitToLayersAndRig = async () => {
    if (!layer.imageSrc || isSplitting || !onDecomposeLayer) return;
    setIsSplitting(true);
    setAnalyzeError(null);
    try {
      const result = await decomposeImageToLayers(layer.imageSrc, {
        removeDarkBg: cfg.removeDarkBg || undefined,
        rigType: cfg.rigType,
        mode: cfg.mode,
      });
      const label =
        locale === 'ar'
          ? result.analysis.detectedAr
          : locale === 'en'
          ? result.analysis.detectedEn
          : result.analysis.detectedZh;
      setDetectedInfo({
        label,
        rigLabel: getRigLabel(result.analysis.topology.rigType),
        hasDarkBg: result.analysis.hasDarkBg,
      });
      onDecomposeLayer(layer.id, result);
    } catch {
      setAnalyzeError(
        L(
          'تعذر تفكيك الصورة إلى طبقات منفصلة.',
          '无法拆解图层，请重试。',
          'Failed to decompose image into layers.'
        )
      );
    } finally {
      setIsSplitting(false);
    }
  };

  const handleReset = () => {
    setDetectedInfo(null);
    setAnalyzeError(null);
    onUpdateLayer(layer.id, {
      fxMotion: createDefaultFxMotionConfig(),
    });
  };

  const activeModeMeta =
    FX_MOTION_MODES.find((m) => m.id === cfg.mode) ?? FX_MOTION_MODES[0];
  const activeHint =
    locale === 'ar'
      ? activeModeMeta.hintAr
      : locale === 'en'
      ? activeModeMeta.hintEn
      : activeModeMeta.hintZh;
  const badgeLabel = detectedInfo?.label ?? cfg.detectedLabel;

  return (
    <div className="space-y-3.5" data-testid="fx-animate-panel">
      {/* Header + Master Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-6 h-6 rounded-md bg-gradient-to-br from-fuchsia-500/25 via-violet-500/25 to-cyan-500/25 border border-violet-400/40 flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
          </span>
          <span className="text-[12px] font-semibold text-slate-100 truncate">
            {L('تحريك وهيكلة كاملة (FX Pro)', '全自动拆解与绑定 (FX Pro)', 'Pro Auto-Rig & FX')}
          </span>
        </div>

        <button
          type="button"
          data-testid="fx-toggle-enabled"
          onClick={() => patchFx({ enabled: !cfg.enabled })}
          className={`h-7 px-2.5 rounded text-[11px] font-medium border transition-colors cursor-pointer shrink-0 ${
            cfg.enabled
              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
              : 'bg-[#1f2330] border-[#303549] text-slate-300 hover:text-white'
          }`}
        >
          {cfg.enabled
            ? L('مفعّل', '已开启', 'On')
            : L('تفعيل', '开启', 'Off')}
        </button>
      </div>

      {/* Primary Studio Actions: 1) Auto-Rig & Animate  2) Split into Real Layers + Bones */}
      <div className="rounded-lg bg-gradient-to-br from-[#1d1c31] via-[#192033] to-[#16232f] border border-violet-500/35 p-2.5 space-y-2">
        <button
          type="button"
          data-testid="fx-auto-analyze-btn"
          disabled={isAnalyzing || !layer.imageSrc}
          onClick={handleAutoAnalyze}
          className="w-full h-9 rounded-md bg-gradient-to-r from-violet-600 via-fuchsia-600 to-cyan-500 hover:brightness-110 disabled:opacity-60 text-white text-[12px] font-semibold flex items-center justify-center gap-2 shadow-[0_4px_16px_rgba(139,92,246,0.28)] cursor-pointer transition-all"
        >
          {isAnalyzing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Wand2 className="w-4 h-4" />
          )}
          <span>
            {isAnalyzing
              ? L('جارٍ الهيكلة والتحليل...', '正在识别骨架与能量层...', 'Rigging & analyzing...')
              : L(
                  'تحليل وهيكلة وتحريك تلقائي كامل',
                  '一键智能拆解与全自动驱动',
                  'Auto-Analyze, Rig & Animate'
                )}
          </span>
        </button>

        {onDecomposeLayer && (
          <button
            type="button"
            data-testid="fx-decompose-layers-btn"
            disabled={isSplitting || !layer.imageSrc}
            onClick={handleSplitToLayersAndRig}
            className="w-full h-8 rounded-md bg-[#162a34] hover:bg-[#1d3845] disabled:opacity-60 border border-cyan-400/45 text-cyan-100 text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {isSplitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-300" />
            ) : (
              <Layers className="w-3.5 h-3.5 text-cyan-300" />
            )}
            <span>
              {isSplitting
                ? L('جارٍ الهيكلة والتفكيك...', '正在绑定与拆解...', 'Rigging & splitting...')
                : L(
                    'هيكلة عظام + تفكيك داخلي (طبقة واحدة)',
                    '骨骼绑定 + 内部4层拆解（单图层）',
                    'Auto-Rig + Internal Split (1 Layer)'
                  )}
            </span>
          </button>
        )}

        <p className="text-[10px] leading-relaxed text-slate-400 text-center">
          {L(
            'كل التفكيك والهيكلة (هالة عميقة + جسم بعظام متحركة + قلب طاقة مضيء + شرر) يعمل داخلياً في طبقة واحدة فقط لسهولة التحكم.',
            '所有拆解与骨骼（深层光晕 + 骨骼主体 + 能量核心 + 火花）均保留在单个图层内，便于统一控制。',
            'All decomposition & bones (Aura + Rigged Body + Core + Sparks) stay inside ONE single layer.'
          )}
        </p>

        {badgeLabel && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-[10px] font-medium">
              <Check className="w-3 h-3" />
              {badgeLabel}
            </span>
            {detectedInfo?.rigLabel && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/40 text-violet-200 text-[10px]">
                <Bone className="w-3 h-3" />
                {L(`هيكل: ${detectedInfo.rigLabel}`, `骨架：${detectedInfo.rigLabel}`, `Rig: ${detectedInfo.rigLabel}`)}
              </span>
            )}
            {detectedInfo?.hasDarkBg && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-[10px]">
                <EyeOff className="w-3 h-3" />
                {L('تفريغ الخلفية السوداء', '已去黑底', 'Dark BG removed')}
              </span>
            )}
          </div>
        )}

        {analyzeError && (
          <div className="text-[10.5px] text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded px-2 py-1.5 text-center">
            {analyzeError}
          </div>
        )}
      </div>

      {/* Auto-Rigging & Spectral Layer Decomposition Toggles */}
      <div className="space-y-2 pt-1 border-t border-[#1f222d]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-200 flex items-center gap-1.5">
            <Bone className="w-3.5 h-3.5 text-violet-300" />
            {L('هيكلة وتفكيك الطبقات', '骨架结构与多层拆解', 'Rig & Spectral Layers')}
          </span>
          <button
            type="button"
            data-testid="fx-show-rig-overlay-btn"
            onClick={() => patchFx({ showRigOverlay: !cfg.showRigOverlay, enabled: true })}
            className={`h-6 px-2 rounded text-[10px] font-medium border flex items-center gap-1 cursor-pointer transition-colors ${
              cfg.showRigOverlay
                ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                : 'bg-[#171922] border-[#262938] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Eye className="w-3 h-3" />
            <span>{L('عرض الهيكل', '显示骨架', 'Show Rig')}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <StudioToggleBtn
            label={L('تفكيك 4 طبقات', '4层能量拆解', '4-Layer Split')}
            showDot
            active={cfg.decomposeLayers !== false}
            onClick={() => patchFx({ decomposeLayers: cfg.decomposeLayers === false, enabled: true })}
          />
          <StudioToggleBtn
            label={L('هيكلة تلقائية', '自动骨骼绑定', 'Auto-Rigging')}
            showDot
            active={cfg.autoRig !== false}
            onClick={() => patchFx({ autoRig: cfg.autoRig === false, enabled: true })}
          />
        </div>

        {/* Rig Archetype Pills (3-column layout so Arabic/English labels are never clipped) */}
        <div className="grid grid-cols-3 gap-1.5">
          {FX_RIG_TYPES.map((rt) => {
            const active = (cfg.rigType ?? 'auto') === rt.id;
            const label = locale === 'ar' ? rt.labelAr : locale === 'en' ? rt.labelEn : rt.labelZh;
            return (
              <button
                key={rt.id}
                type="button"
                data-testid={`fx-rig-${rt.id}`}
                onClick={() => patchFx({ rigType: rt.id, autoRig: true, enabled: true })}
                className={`h-7 px-2 rounded border text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                  active
                    ? 'bg-violet-500/25 border-violet-400/70 text-violet-100'
                    : 'bg-[#161822] border-[#252836] text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Pro Layer Depth Sliders */}
        {cfg.decomposeLayers !== false && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <StudioSlider
              label={L('القلب المضيء', '能量核心', 'Hot Core')}
              value={cfg.coreIntensity ?? 68}
              min={0}
              max={100}
              suffix="%"
              onChange={(v) => patchFx({ coreIntensity: Math.round(v), enabled: true })}
            />
            <StudioSlider
              label={L('الهالة العميقة', '深层光晕', 'Deep Aura')}
              value={cfg.auraIntensity ?? 54}
              min={0}
              max={100}
              suffix="%"
              onChange={(v) => patchFx({ auraIntensity: Math.round(v), enabled: true })}
            />
            <StudioSlider
              label={L('الحركة الثانوية', '跟随甩动', 'Follow-Through')}
              value={cfg.secondaryMotion ?? 64}
              min={0}
              max={100}
              suffix="%"
              onChange={(v) => patchFx({ secondaryMotion: Math.round(v), autoRig: true, enabled: true })}
            />
            <StudioSlider
              label={L('انفصال لوني', '色散能量', 'Chroma Split')}
              value={cfg.chromaSplit ?? 18}
              min={0}
              max={100}
              suffix="%"
              onChange={(v) => patchFx({ chromaSplit: Math.round(v), enabled: true })}
            />
          </div>
        )}
      </div>

      {/* 7 VFX Motion Modes Grid */}
      <div className="space-y-1.5 pt-2 border-t border-[#1f222d]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-300">
            {L('نمط الحركة (7 أنماط)', '动效模式 (7种循环预设)', 'Motion Style (7 Modes)')}
          </span>
          <span
            className="text-[10px] font-medium truncate max-w-[140px]"
            style={{ color: activeModeMeta.accent }}
          >
            {activeHint}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {FX_MOTION_MODES.map((m) => {
            const active = cfg.enabled && cfg.mode === m.id;
            const label =
              locale === 'ar' ? m.labelAr : locale === 'en' ? m.labelEn : m.labelZh;
            return (
              <button
                key={m.id}
                type="button"
                data-testid={`fx-mode-${m.id}`}
                onClick={() => patchFx({ mode: m.id, enabled: true })}
                className={`h-8 px-2.5 rounded-md border flex items-center gap-1.5 text-[11px] font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-[#202740] text-white shadow-[0_0_0_1px_rgba(255,255,255,0.08)]'
                    : 'bg-[#171922] border-[#252836] text-slate-300 hover:bg-[#1f2230] hover:text-white'
                }`}
                style={active ? { borderColor: m.accent } : undefined}
              >
                <span style={{ color: m.accent }} className="shrink-0">
                  {MODE_ICONS[m.id]}
                </span>
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Essential Quick Sliders */}
      <div className="pt-2 border-t border-[#1f222d] space-y-2.5">
        <div className="grid grid-cols-2 gap-3">
          <StudioSlider
            label={L('قوة الحركة', '动态强度', 'Intensity')}
            value={cfg.intensity}
            min={5}
            max={100}
            suffix="%"
            onChange={(v) => patchFx({ intensity: Math.round(v), enabled: true })}
          />
          <StudioSlider
            label={L('السرعة', '播放速度', 'Speed')}
            value={cfg.speed}
            min={0.3}
            max={3.0}
            step={0.1}
            format={(v) => `${v.toFixed(1)}X`}
            onChange={(v) => patchFx({ speed: Number(v.toFixed(1)), enabled: true })}
          />
          <StudioSlider
            label={L('النعومة', '平滑度', 'Smoothness')}
            value={cfg.smoothness}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => patchFx({ smoothness: Math.round(v), enabled: true })}
          />
          <StudioSlider
            label={L('نبض التوهج', '光晕呼吸', 'Glow Pulse')}
            value={cfg.glowPulse}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => patchFx({ glowPulse: Math.round(v), enabled: true })}
          />
        </div>

        {/* Key Visual Toggles */}
        <div className="grid grid-cols-3 gap-1.5 pt-1">
          <StudioToggleBtn
            label={L('تفريغ الأسود', '去除黑底', 'Drop Black')}
            showDot
            active={cfg.removeDarkBg}
            onClick={() => patchFx({ removeDarkBg: !cfg.removeDarkBg, enabled: true })}
          />
          <StudioToggleBtn
            label={L('شرار متتبع', '拖拽火花', 'Sparks')}
            showDot
            active={cfg.sparksEnabled}
            onClick={() => patchFx({ sparksEnabled: !cfg.sparksEnabled, enabled: true })}
          />
          <StudioToggleBtn
            label={L('عكس الاتجاه', '反向运动', 'Reverse')}
            showDot
            active={cfg.reverse}
            onClick={() => patchFx({ reverse: !cfg.reverse, enabled: true })}
          />
        </div>

        {/* Blend Mode Row */}
        <div className="space-y-1">
          <span className="text-[11px] text-slate-400">
            {L('وضع الدمج (Blend)', '混合模式', 'Blend Mode')}
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['normal', L('عادي', '正常', 'Normal')],
                ['screen', L('إضاءة (Screen)', '滤色', 'Screen')],
                ['lighter', L('ساطع (Add)', '线性减淡', 'Add')],
              ] as Array<[FxMotionBlendMode, string]>
            ).map(([mode, label]) => (
              <StudioToggleBtn
                key={mode}
                label={label}
                active={cfg.blendMode === mode}
                onClick={() => patchFx({ blendMode: mode, enabled: true })}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Collapsible Advanced Settings */}
      <div className="pt-2 border-t border-[#1f222d]">
        <button
          type="button"
          data-testid="fx-advanced-toggle"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full h-8 px-2.5 rounded-md bg-[#161822] hover:bg-[#1e2130] border border-[#252836] flex items-center justify-between text-[11px] font-medium text-slate-300 cursor-pointer transition-colors"
        >
          <span>{L('إعدادات متقدمة', '高级微调参数', 'Advanced Settings')}</span>
          {showAdvanced ? (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          )}
        </button>

        {showAdvanced && (
          <div className="mt-2.5 p-2.5 rounded-lg bg-[#141620] border border-[#232635] space-y-2.5">
            <div className="grid grid-cols-2 gap-3">
              <StudioSlider
                label={L('الوميض / الرعشة', '闪烁强度', 'Flicker')}
                value={cfg.flicker}
                min={0}
                max={100}
                suffix="%"
                onChange={(v) => patchFx({ flicker: Math.round(v), enabled: true })}
              />
              <StudioSlider
                label={L('تنفس الحجم', '缩放呼吸', 'Scale Breathe')}
                value={cfg.scaleBreathe}
                min={0}
                max={20}
                suffix="%"
                onChange={(v) => patchFx({ scaleBreathe: Math.round(v), enabled: true })}
              />
              <StudioSlider
                label={L('تغيير اللون (Hue)', '色相偏移', 'Hue Shift')}
                value={cfg.hueShift}
                min={-180}
                max={180}
                suffix="°"
                onChange={(v) => patchFx({ hueShift: Math.round(v), enabled: true })}
              />
              <StudioSlider
                label={L('كثافة الشرار', '火花密度', 'Spark Density')}
                value={cfg.sparkDensity}
                min={0}
                max={100}
                suffix="%"
                onChange={(v) =>
                  patchFx({
                    sparkDensity: Math.round(v),
                    sparksEnabled: v > 0 ? true : cfg.sparksEnabled,
                    enabled: true,
                  })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <label className="h-8 px-2 rounded-md bg-[#1a1c24] border border-[#2a2e3d] flex items-center gap-2 cursor-pointer flex-1">
                <input
                  type="color"
                  aria-label={L('لون الشرار', '火花颜色', 'Spark Color')}
                  value={cfg.sparkColor}
                  onChange={(e) =>
                    patchFx({ sparkColor: e.target.value, sparksEnabled: true, enabled: true })
                  }
                  className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
                <span className="text-[11px] text-slate-300 truncate">
                  {L('لون الشرار', '火花颜色', 'Spark Color')}
                </span>
                <span className="text-[10px] font-mono text-slate-400 uppercase ml-auto">
                  {cfg.sparkColor}
                </span>
              </label>

              <button
                type="button"
                data-testid="fx-reset-btn"
                onClick={handleReset}
                className="h-8 px-2.5 rounded-md bg-[#1e212e] hover:bg-[#2a2e40] border border-[#2e3347] text-slate-300 hover:text-white text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{L('إعادة', '重置', 'Reset')}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
