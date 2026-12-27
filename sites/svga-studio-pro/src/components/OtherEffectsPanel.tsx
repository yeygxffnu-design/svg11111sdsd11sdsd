import React from 'react';
import {
  Flame,
  Sparkles,
  Tv2,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Check,
  PenTool,
  X,
  RotateCcw,
  Layers,
  ScanLine,
  Loader2,
  ChevronDown,
  ChevronUp,
  Crown,
  Wind,
  CircleDot,
  Activity,
  Wand2,
  Zap,
} from 'lucide-react';
import type {
  CanvasToolMode,
  EditorLayer,
  FlameColorStyle,
  FlamePath,
  FlashEffectConfig,
  GlitchEffectConfig,
  Locale,
  OtherEffectsConfig,
  SaberPathConfig,
} from '../types/svga';
import {
  FLAME_EMBER_STYLES,
  FLAME_MOTION_MODES,
  FLAME_PALETTES,
  FLAME_PRESETS,
  FLAME_SHAPES,
  buildAutoFlameLayout,
  createDefaultFlamePath,
  createDefaultOtherEffects,
  loadAndTraceLayerContours,
  type AutoFlameLayoutId,
} from '../engine/flamePathEngine';
import {
  SABER_NOISE_TYPES,
  SABER_PRESETS,
  createDefaultSaberConfig,
} from '../engine/saberShaderEngine';
import { StudioSlider, StudioToggleBtn } from './StudioControls';

interface OtherEffectsPanelProps {
  locale: Locale;
  layer: EditorLayer;
  canvasTool: CanvasToolMode;
  onSetCanvasTool: (tool: CanvasToolMode) => void;
  onStartNewFlamePath: () => void;
  onUpdateLayer: (id: string, patch: Partial<EditorLayer>) => void;
}

const COLOR_STYLE_ORDER: Array<Exclude<FlameColorStyle, 'custom'>> = [
  'crimson_gold',
  'classic',
  'gold',
  'blue',
  'violet',
  'emerald',
];

export const OtherEffectsPanel: React.FC<OtherEffectsPanelProps> = ({
  locale,
  layer,
  canvasTool,
  onSetCanvasTool,
  onStartNewFlamePath,
  onUpdateLayer,
}) => {
  const L = (ar: string, zh: string, en: string) =>
    locale === 'ar' ? ar : locale === 'en' ? en : zh;

  const other: OtherEffectsConfig = layer.other ?? createDefaultOtherEffects();
  const flame = other.flame;
  const activePath: FlamePath | undefined =
    flame.paths.find((p) => p.id === flame.activePathId) ?? flame.paths[0];
  const isSaber = (activePath?.engine ?? 'classic') === 'saber';
  const saberCfg: SaberPathConfig = activePath?.saber ?? createDefaultSaberConfig('fire');
  const isDrawingFlame = canvasTool === 'flame-path';
  const [isTracingEdges, setIsTracingEdges] = React.useState(false);
  const [traceError, setTraceError] = React.useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const [syncAllPaths, setSyncAllPaths] = React.useState(true);

  const patchOther = (patch: Partial<OtherEffectsConfig>) => {
    onUpdateLayer(layer.id, { other: { ...other, ...patch } });
  };

  const patchFlame = (patch: Partial<OtherEffectsConfig['flame']>) => {
    patchOther({ flame: { ...flame, ...patch } });
  };

  const patchActivePath = (patch: Partial<FlamePath>, applyAll?: boolean) => {
    if (!activePath && !applyAll) return;
    const isStructuralOnly =
      'points' in patch ||
      'completed' in patch ||
      'hidden' in patch ||
      'closed' in patch ||
      'placement' in patch;
    const shouldApplyAll =
      applyAll !== undefined ? applyAll : syncAllPaths && !isStructuralOnly && flame.paths.length > 1;
    const nextPaths = flame.paths.map((p) => {
      if (shouldApplyAll) {
        // Keep dedicated red bokeh ember-only tracks intact unless explicitly changed on them
        if (p.flameStyle === 'crimson_embers' && p.id !== activePath?.id && !('colorStyle' in patch)) {
          return p;
        }
        return { ...p, ...patch };
      }
      return p.id === activePath?.id ? { ...p, ...patch } : p;
    });
    patchFlame({
      paths: nextPaths,
      enabled: nextPaths.some((p) => p.points.length >= 2) ? true : flame.enabled,
    });
  };

  const patchActiveSaber = (patch: Partial<SaberPathConfig>, applyAll?: boolean) => {
    if (!activePath && !applyAll) return;
    const shouldApplyAll =
      applyAll !== undefined ? applyAll : syncAllPaths && flame.paths.length > 1;
    const nextPaths = flame.paths.map((p) => {
      const isTarget = shouldApplyAll
        ? p.flameStyle !== 'crimson_embers' || p.id === activePath?.id
        : p.id === activePath?.id;
      if (!isTarget) return p;
      const prevSaber = p.saber ?? createDefaultSaberConfig('fire');
      return {
        ...p,
        engine: 'saber' as const,
        saber: { ...prevSaber, ...patch },
      };
    });
    patchFlame({
      paths: nextPaths,
      enabled: nextPaths.some((p) => p.points.length >= 2) ? true : flame.enabled,
    });
  };

  const handleSwitchEngine = (nextEngine: 'saber' | 'classic') => {
    if (!activePath) return;
    const shouldApplyAll = syncAllPaths && flame.paths.length > 1;
    const nextPaths = flame.paths.map((p) => {
      const isTarget = shouldApplyAll
        ? p.flameStyle !== 'crimson_embers' || p.id === activePath.id
        : p.id === activePath.id;
      if (!isTarget) return p;
      return {
        ...p,
        engine: nextEngine,
        saber:
          nextEngine === 'saber'
            ? p.saber ?? createDefaultSaberConfig('fire')
            : p.saber,
      };
    });
    patchFlame({
      paths: nextPaths,
      enabled: nextPaths.some((p) => p.points.length >= 2) ? true : flame.enabled,
    });
  };

  const patchFlash = (patch: Partial<FlashEffectConfig>) => {
    patchOther({ flash: { ...other.flash, ...patch } });
  };

  const patchGlitch = (patch: Partial<GlitchEffectConfig>) => {
    patchOther({ glitch: { ...other.glitch, ...patch } });
  };

  const handleDeletePath = (pathId: string) => {
    const nextPaths = flame.paths.filter((p) => p.id !== pathId);
    if (isDrawingFlame && pathId === activePath?.id) {
      onSetCanvasTool('select');
    }
    patchFlame({
      paths: nextPaths,
      activePathId: nextPaths[0]?.id ?? null,
      enabled: nextPaths.some((p) => p.points.length >= 2) ? flame.enabled : false,
    });
  };

  const handleCancelDrawing = () => {
    onSetCanvasTool('select');
    if (activePath && activePath.points.length < 2 && !activePath.completed) {
      handleDeletePath(activePath.id);
    }
  };

  const handleFinishDrawing = () => {
    onSetCanvasTool('select');
    if (!activePath) return;
    if (activePath.points.length < 2) {
      handleDeletePath(activePath.id);
      return;
    }
    patchActivePath({ completed: true });
    patchFlame({ enabled: true });
  };

  const handleAutoTraceLayerEdges = async () => {
    if (!layer.imageSrc || isTracingEdges) return;
    setIsTracingEdges(true);
    setTraceError(null);
    if (isDrawingFlame) onSetCanvasTool('select');

    try {
      const contours = await loadAndTraceLayerContours(layer.imageSrc, {
        maxDim: 180,
        alphaThreshold: 32,
        maxContours: 3,
        maxNodes: 64,
      });
      if (contours.length === 0) {
        setTraceError(
          L(
            'لم يتم العثور على حواف واضحة في هذه الطبقة.',
            '未检测到清晰的图层边缘轮廓。',
            'No clear outer edges detected on this layer.'
          )
        );
        return;
      }

      const inheritedPlacement = activePath?.placement ?? 'front';
      const inheritedColor = activePath?.colorStyle ?? 'classic';
      const inheritedCustom = activePath?.customColor ?? '#ff6a1a';
      const startIndex = flame.paths.length;

      const tracedPaths: FlamePath[] = contours.map((points, i) => {
        const num = startIndex + i + 1;
        const label =
          contours.length > 1
            ? L(`حواف تلقائية ${num}`, `自动描边 ${num}`, `Auto Edge ${num}`)
            : L(`حواف تلقائية ${num}`, `自动描边 ${num}`, `Auto Edge ${num}`);
        const base = createDefaultFlamePath(label, num * 31 + (Date.now() % 997));
        return {
          ...base,
          points,
          closed: true,
          completed: true,
          curvatureAdapt: 100,
          pathOffset: 0,
          growthDirection: 0,
          flameStyle: activePath?.flameStyle ?? 'silk',
          height: activePath ? activePath.height : 38,
          width: activePath ? activePath.width : 92,
          spacing: activePath ? activePath.spacing : 26,
          edgeFeather: activePath ? activePath.edgeFeather : 84,
          glowIntensity: activePath ? activePath.glowIntensity : 78,
          spread: activePath ? activePath.spread : 28,
          turbulence: activePath ? activePath.turbulence : 20,
          speed: activePath ? activePath.speed : 0.7,
          emberDensity: activePath ? activePath.emberDensity : 22,
          heatwaveEnabled: activePath ? activePath.heatwaveEnabled : false,
          heatwaveStrength: activePath ? activePath.heatwaveStrength : 0,
          placement: inheritedPlacement,
          colorStyle: inheritedColor,
          customColor: inheritedCustom,
        };
      });

      patchFlame({
        enabled: true,
        showGuides: false,
        paths: [...flame.paths, ...tracedPaths],
        activePathId: tracedPaths[0].id,
      });
    } catch {
      setTraceError(
        L(
          'تعذر تحليل صورة الطبقة لاستخراج الحواف.',
          '无法读取图层像素以提取边缘。',
          'Could not read layer pixels to detect edges.'
        )
      );
    } finally {
      setIsTracingEdges(false);
    }
  };

  const autoLayoutItems: Array<{
    id: AutoFlameLayoutId;
    label: string;
    icon: React.ReactNode;
    accent?: boolean;
  }> = [
    {
      id: 'vip7',
      label: L('VIP7 ملكي', 'VIP7王焰', 'VIP7 Royal'),
      icon: <Crown className="w-3 h-3 text-amber-300 shrink-0" />,
      accent: true,
    },
    {
      id: 'wings',
      label: L('جناحين', '双翼烈焰', 'Wings'),
      icon: <Wind className="w-3 h-3 text-orange-300 shrink-0" />,
    },
    {
      id: 'base',
      label: L('نار نقية', '净透烈焰', 'Pure Liquid'),
      icon: <Flame className="w-3 h-3 text-orange-400 shrink-0" />,
    },
    {
      id: 'ring',
      label: L('حلقة نارية', '火焰环', 'Ring'),
      icon: <CircleDot className="w-3 h-3 text-rose-300 shrink-0" />,
    },
    {
      id: 'crown',
      label: L('تاج علوي', '皇冠火焰', 'Crown'),
      icon: <Sparkles className="w-3 h-3 text-yellow-300 shrink-0" />,
    },
    {
      id: 'embers_only',
      label: L('جمر أحمر', '暗红余烬', 'Red Embers'),
      icon: <Activity className="w-3 h-3 text-red-400 shrink-0" />,
    },
  ];

  const handleApplyAutoLayout = (layoutId: AutoFlameLayoutId) => {
    if (isDrawingFlame) onSetCanvasTool('select');
    setTraceError(null);
    const nextPaths = buildAutoFlameLayout(
      layoutId,
      {
        leftWing: L('جناح أيسر', '左翼火焰', 'Left Wing'),
        rightWing: L('جناح أيمن', '右翼火焰', 'Right Wing'),
        base: L('قاعدة اللهب', '底部火焰', 'Base Flame'),
        ring: L('حلقة نارية', '火焰光环', 'Fire Ring'),
        crown: L('تاج اللهب', '皇冠火焰', 'Crown Flame'),
        embers: L('جمر أحمر ناعم', '暗红余烬', 'Red Embers'),
      },
      101 + (Date.now() % 899)
    );
    patchFlame({
      enabled: true,
      showGuides: false,
      paths: nextPaths,
      activePathId: nextPaths[0]?.id ?? null,
    });
  };

  const handleResetActiveFlameParams = () => {
    if (!activePath) return;
    if (isSaber) {
      const resetCfg = createDefaultSaberConfig(saberCfg.presetId ?? 'fire');
      patchActiveSaber(resetCfg);
      return;
    }
    const fresh = createDefaultFlamePath(activePath.name, activePath.seed);
    patchActivePath({
      flameStyle: fresh.flameStyle,
      motionMode: fresh.motionMode,
      clarity: fresh.clarity,
      detachedWisps: fresh.detachedWisps,
      flickerAmount: fresh.flickerAmount,
      trailEnabled: fresh.trailEnabled,
      trailSpeed: fresh.trailSpeed,
      trailColor: fresh.trailColor,
      emberStyle: fresh.emberStyle,
      emberSize: fresh.emberSize,
      height: fresh.height,
      width: fresh.width,
      spacing: fresh.spacing,
      curvatureAdapt: fresh.curvatureAdapt,
      pathOffset: fresh.pathOffset,
      growthDirection: fresh.growthDirection,
      bend: fresh.bend,
      turbulence: fresh.turbulence,
      additiveGlow: fresh.additiveGlow,
      glowIntensity: fresh.glowIntensity,
      heatwaveEnabled: fresh.heatwaveEnabled,
      heatwaveStrength: fresh.heatwaveStrength,
      edgeFeather: fresh.edgeFeather,
      speed: fresh.speed,
      spread: fresh.spread,
      emberDensity: fresh.emberDensity,
      colorStyle: fresh.colorStyle,
      customColor: fresh.customColor,
    });
  };

  return (
    <div className="space-y-3.5" data-testid="other-effects-panel">
      {/* Sub-Effect Category Strip matching video 0:11 (闪光 / 故障风 / 火焰) */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-400">
          {L('مؤثرات أخرى', '其他动效', 'Other Effects')}
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              {
                id: 'flash' as const,
                label: L('وميض', '闪光', 'Flash'),
                icon: <Sparkles className="w-3.5 h-3.5" />,
                activeDot: other.flash.enabled,
              },
              {
                id: 'glitch' as const,
                label: L('تشويش', '故障风', 'Glitch'),
                icon: <Tv2 className="w-3.5 h-3.5" />,
                activeDot: other.glitch.enabled,
              },
              {
                id: 'flame' as const,
                label: L('لهب', '火焰', 'Flame'),
                icon: <Flame className="w-3.5 h-3.5" />,
                activeDot: flame.enabled && flame.paths.some((p) => !p.hidden && p.points.length >= 2),
              },
            ] as const
          ).map((sub) => {
            const selected = other.activeSubTab === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                data-testid={`other-subtab-${sub.id}`}
                onClick={() => {
                  if (sub.id !== 'flame' && isDrawingFlame) onSetCanvasTool('select');
                  patchOther({ activeSubTab: sub.id });
                }}
                className={`relative h-9 rounded-lg border flex items-center justify-center gap-1.5 text-[11.5px] font-medium transition-all cursor-pointer ${
                  selected
                    ? sub.id === 'flame'
                      ? 'bg-gradient-to-b from-[#332215] to-[#231814] border-orange-500/80 text-orange-100 shadow-[0_0_0_1px_rgba(249,115,22,0.2)]'
                      : 'bg-[#1c233a] border-[#4f7cff] text-white'
                    : 'bg-[#181a22] border-[#252836] text-slate-400 hover:text-slate-200 hover:bg-[#1e212d]'
                }`}
              >
                {sub.activeDot && (
                  <span
                    className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_5px_rgba(52,211,153,0.9)]"
                    aria-hidden="true"
                  />
                )}
                {sub.icon}
                <span>{sub.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. FLAME PATH STUDIO (matching video 0:12 - 0:23) */}
      {other.activeSubTab === 'flame' && (
        <div className="space-y-3 pt-1 border-t border-[#1f222d]">
          {/* Section Header + Enable Toggle */}
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-orange-100 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              <span>{L('لهب المسار (قلم الرسم)', '火焰路径', 'Flame Path')}</span>
            </span>
            <button
              type="button"
              onClick={() => patchFlame({ enabled: !flame.enabled })}
              disabled={!flame.paths.some((p) => p.points.length >= 2)}
              className={`h-6.5 px-2.5 rounded text-[11px] font-medium cursor-pointer transition-colors disabled:opacity-40 ${
                flame.enabled
                  ? 'bg-orange-600/90 hover:bg-orange-500 text-white'
                  : 'bg-[#252938] hover:bg-[#32374a] text-slate-300'
              }`}
            >
              {flame.enabled ? L('مفعّل', '已启用', 'ON') : L('تفعيل', '启用', 'OFF')}
            </button>
          </div>

          {/* Path Selector Dropdown + Add (+) + Delete (Trash) matching video 0:12 */}
          <div className="flex items-center gap-1.5">
            <select
              aria-label={L('اختيار مسار اللهب', '选择火焰路径', 'Select flame path')}
              data-testid="flame-path-select"
              value={activePath?.id ?? ''}
              disabled={flame.paths.length === 0}
              onChange={(e) => patchFlame({ activePathId: e.target.value })}
              className="flex-1 min-w-0 h-8 px-2.5 rounded-md bg-[#161923] border border-[#2a2f40] text-[11.5px] text-slate-100 focus:outline-none focus:border-orange-500 disabled:opacity-45"
            >
              {flame.paths.length === 0 ? (
                <option value="">{L('لا توجد مسارات بعد', '暂无路径', 'No paths yet')}</option>
              ) : (
                flame.paths.map((p, idx) => (
                  <option key={p.id} value={p.id}>
                    {p.name || L(`مسار ${idx + 1}`, `路径 ${idx + 1}`, `Path ${idx + 1}`)}
                    {!p.completed && p.points.length < 2
                      ? L(' · غير مكتمل', ' · 未完成', ' · Drawing')
                      : ''}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              data-testid="flame-add-path-btn"
              onClick={onStartNewFlamePath}
              title={L('تحديد يدوي بالقلم', '手动钢笔绘制', 'Manual Pen Path')}
              className="w-8 h-8 rounded-md bg-[#232030] hover:bg-orange-600/80 border border-orange-500/40 text-orange-200 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>

            <button
              type="button"
              data-testid="flame-auto-edge-toolbar-btn"
              disabled={!layer.imageSrc || isTracingEdges}
              onClick={handleAutoTraceLayerEdges}
              title={L(
                'تحديد حواف الطبقة تلقائياً ورسم النار عليها',
                '自动识别图层外边缘并生成火焰',
                'Auto-Detect Outer Edges'
              )}
              className="w-8 h-8 rounded-md bg-[#1f2636] hover:bg-amber-600/80 border border-amber-400/50 text-amber-200 hover:text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 transition-colors"
            >
              {isTracingEdges ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ScanLine className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              disabled={!activePath}
              onClick={() => activePath && handleDeletePath(activePath.id)}
              title={L('حذف المسار الحالي', '删除当前路径', 'Delete Path')}
              className="w-8 h-8 rounded-md bg-[#221a1e] hover:bg-red-900/60 border border-[#3a252d] text-slate-300 hover:text-red-200 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-35 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {traceError && (
            <p className="text-[10.5px] text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded px-2 py-1">
              {traceError}
            </p>
          )}

          {/* One-Click Auto Fire Layouts (always accessible so users can switch styles instantly) */}
          <div className="rounded-lg bg-[#161822] border border-orange-500/25 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-amber-100 flex items-center gap-1">
                <Wand2 className="w-3 h-3 text-amber-400" />
                <span>{L('تشكيل تلقائي بضغطة واحدة', '一键自动火焰布局', 'One-Click Auto Layouts')}</span>
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {autoLayoutItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`flame-auto-layout-${item.id}`}
                  onClick={() => handleApplyAutoLayout(item.id)}
                  className={`h-7.5 px-1.5 rounded-md border text-[10.5px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-all ${
                    item.accent
                      ? 'bg-gradient-to-b from-[#3a2014] to-[#241312] border-amber-400/70 text-amber-100 hover:border-amber-300'
                      : 'bg-[#1a1d28] border-[#2a3044] text-slate-200 hover:border-orange-500/50 hover:bg-[#232635]'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Empty state CTA: Manual Pen Drawing & Auto Outer-Edge Detection side by side */}
          {!activePath ? (
            <div className="rounded-lg bg-[#161822] border border-dashed border-orange-500/35 p-3.5 text-center space-y-2.5">
              <p className="text-[11px] text-slate-300 leading-relaxed">
                {L(
                  'اختر تشكيلاً تلقائياً بالأعلى، أو ارسم يدوياً بالقلم، أو حدد حواف الطبقة تلقائياً لإضافة النار مباشرة.',
                  '选择上方一键布局，或使用钢笔手动勾勒、自动识别图层外边缘。',
                  'Pick an auto layout above, draw manually with the Pen tool, or auto-trace outer edges.'
                )}
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="flame-start-pen-btn"
                  onClick={onStartNewFlamePath}
                  className="w-full h-8.5 px-2 rounded-md bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-[11px] font-semibold flex items-center justify-center gap-1 shadow-md cursor-pointer transition-all"
                >
                  <PenTool className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{L('تحديد يدوي', '手动绘制', 'Manual Pen')}</span>
                </button>
                <button
                  type="button"
                  data-testid="flame-auto-edge-btn"
                  disabled={!layer.imageSrc || isTracingEdges}
                  onClick={handleAutoTraceLayerEdges}
                  className="w-full h-8.5 px-2 rounded-md bg-[#241f1c] hover:bg-amber-600/35 border border-amber-400/70 text-amber-100 text-[11px] font-semibold flex items-center justify-center gap-1 shadow-md cursor-pointer disabled:opacity-45 transition-all"
                >
                  {isTracingEdges ? (
                    <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                  ) : (
                    <ScanLine className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                  )}
                  <span className="truncate">
                    {isTracingEdges
                      ? L('جاري التحديد...', '识别中...', 'Tracing...')
                      : L('تحديد الحواف', '自动描边', 'Auto Edges')}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Material & Path Control Card (素材与路径) matching video 0:12 - 0:18 */}
              <div className="rounded-lg bg-[#151822] border border-[#252a3a] p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-300 font-medium">
                    {L('المسار والتحكم', '素材与路径', 'Path Controls')}
                  </span>
                  <div className="flex items-center gap-2">
                    {flame.paths.length > 1 && (
                      <button
                        type="button"
                        data-testid="flame-sync-all-toggle"
                        onClick={() => setSyncAllPaths((v) => !v)}
                        className={`h-5 px-1.5 rounded text-[9.5px] font-medium border cursor-pointer transition-colors ${
                          syncAllPaths
                            ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                            : 'bg-[#1a1e2a] border-[#2e3448] text-slate-400'
                        }`}
                      >
                        {syncAllPaths
                          ? L('تعديل الكل', '同步全部', 'Sync All')
                          : L('مسار واحد', '仅当前', 'Single')}
                      </button>
                    )}
                    <span className="font-mono text-[10.5px] text-slate-400">
                      {isDrawingFlame
                        ? L('جاري الرسم...', '绘制中...', 'Drawing...')
                        : `${activePath.points.length} ${L('نقطة', '个路径点', 'nodes')}`}
                    </span>
                  </div>
                </div>

                {isDrawingFlame ? (
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      data-testid="flame-finish-draw-btn"
                      onClick={handleFinishDrawing}
                      className="h-7 rounded bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>{L('إنهاء', '完成绘制', 'Done')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelDrawing}
                      className="h-7 rounded bg-[#222636] hover:bg-[#2d3247] text-slate-200 text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      <span>{L('إلغاء', '取消', 'Cancel')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => patchActivePath({ hidden: !activePath.hidden })}
                      className="h-7 rounded bg-[#1d2130] hover:bg-[#272c40] border border-[#2f354a] text-slate-300 text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      {activePath.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{activePath.hidden ? L('إظهار', '显示', 'Show') : L('إخفاء', '隐藏', 'Hide')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      data-testid="flame-edit-path-btn"
                      onClick={() => {
                        patchFlame({ showGuides: true });
                        onSetCanvasTool('flame-path');
                      }}
                      className="h-7 rounded bg-[#20263a] hover:bg-[#2a334d] border border-blue-500/35 text-blue-200 text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <PenTool className="w-3 h-3" />
                      <span>{L('تعديل', '编辑', 'Edit')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => patchActivePath({ hidden: !activePath.hidden })}
                      className="h-7 rounded bg-[#1d2130] hover:bg-[#272c40] border border-[#2f354a] text-slate-300 text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      {activePath.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{activePath.hidden ? L('إظهار', '显示', 'Show') : L('إخفاء', '隐藏', 'Hide')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => patchFlame({ showGuides: !flame.showGuides })}
                      className="h-7 rounded bg-[#1d2130] hover:bg-[#272c40] border border-[#2f354a] text-slate-300 text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span>{flame.showGuides ? L('إخفاء الخط', '隐线', 'Hide Line') : L('إظهار الخط', '显线', 'Show Line')}</span>
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-300">
                    {L('مسار مغلق', '闭合路径', 'Close Path')}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={activePath.closed}
                    onClick={() => patchActivePath({ closed: !activePath.closed })}
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors cursor-pointer ${
                      activePath.closed ? 'bg-blue-600' : 'bg-[#2a2e3d]'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                        activePath.closed ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Front / Behind Layer Placement Toggle */}
                <div className="space-y-1 pt-1.5 border-t border-[#222738]">
                  <span className="text-[11px] text-slate-300 flex items-center gap-1">
                    <Layers className="w-3 h-3 text-orange-300" />
                    <span>{L('موضع اللهب', '火焰层级', 'Flame Position')}</span>
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ['front', L('أمام الطبقة', '图层上方', 'In Front')],
                        ['behind', L('خلف الطبقة', '图层下方', 'Behind')],
                      ] as const
                    ).map(([pos, label]) => {
                      const active = (activePath.placement ?? 'front') === pos;
                      return (
                        <button
                          key={pos}
                          type="button"
                          data-testid={`flame-placement-${pos}`}
                          onClick={() => patchActivePath({ placement: pos })}
                          className={`h-7 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                            active
                              ? 'bg-orange-600/25 border-orange-400/90 text-orange-100'
                              : 'bg-[#1a1e2a] border-[#292f42] text-slate-400 hover:text-slate-200 hover:bg-[#222736]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {isDrawingFlame && (
                  <p className="text-[10px] text-amber-200/80 leading-snug pt-0.5">
                    {L(
                      'انقر لإضافة نقاط على الصورة • اسحب النقاط لتعديل الانحناء • اضغط Enter للإنهاء.',
                      '点击画布添加路径点，拖拽已有节点调整弧度，按 Enter 结束绘制。',
                      'Click on canvas to add points, drag nodes to curve, press Enter to finish.'
                    )}
                  </p>
                )}
              </div>

              {/* ENGINE SWITCHER: Path Energizer (WebGL Saber) vs Classic */}
              <div className="rounded-lg bg-[#151822] border border-amber-500/30 p-2 space-y-1.5">
                <span className="text-[10.5px] font-medium text-amber-100/90 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-400" />
                  <span>{L('محرك التأثير', '渲染引擎', 'Effect Engine')}</span>
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-testid="flame-engine-saber"
                    onClick={() => handleSwitchEngine('saber')}
                    className={`h-8 px-2 rounded-md border text-[10.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      isSaber
                        ? 'bg-gradient-to-b from-[#3d2312] to-[#26160e] border-amber-400 text-amber-100 shadow-[0_0_10px_rgba(245,158,11,0.22)]'
                        : 'bg-[#1a1d28] border-[#292f42] text-slate-400 hover:text-slate-200 hover:bg-[#222636]'
                    }`}
                  >
                    <Zap className="w-3 h-3 text-amber-300 shrink-0" />
                    <span className="truncate">Path Energizer</span>
                  </button>
                  <button
                    type="button"
                    data-testid="flame-engine-classic"
                    onClick={() => handleSwitchEngine('classic')}
                    className={`h-8 px-2 rounded-md border text-[10.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      !isSaber
                        ? 'bg-gradient-to-b from-[#332116] to-[#211714] border-orange-400 text-orange-100 shadow-[0_0_8px_rgba(249,115,22,0.18)]'
                        : 'bg-[#1a1d28] border-[#292f42] text-slate-400 hover:text-slate-200 hover:bg-[#222636]'
                    }`}
                  >
                    <Flame className="w-3 h-3 text-orange-300 shrink-0" />
                    <span className="truncate">{L('الكلاسيكي', '经典引擎', 'Classic')}</span>
                  </button>
                </div>
              </div>

              {isSaber ? (
                <div className="space-y-3" data-testid="saber-controls-panel">
                  {/* 1. 10 One-Click Saber / Path Energizer Presets */}
                  <div className="rounded-lg bg-[#151822] border border-[#252a3a] p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11.5px] font-medium text-amber-100 flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                        <span>{L('نماذج Path Energizer الجاهزة', 'Saber 能量预设', 'Path Energizer Presets')}</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleResetActiveFlameParams}
                        className="text-[10px] text-slate-400 hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        <span>{L('افتراضي', '重置', 'Reset')}</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {SABER_PRESETS.map((preset) => {
                        const active = saberCfg.presetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            data-testid={`saber-preset-${preset.id}`}
                            onClick={() => patchActiveSaber({ ...preset.config })}
                            className={`h-8 px-2 rounded-md border text-[10.5px] font-medium flex items-center gap-1.5 cursor-pointer transition-all ${
                              active
                                ? 'bg-amber-600/20 border-amber-400 text-white shadow-[0_0_0_1px_rgba(251,191,36,0.28)]'
                                : 'bg-[#171a24] border-[#262b3b] text-slate-200 hover:border-amber-500/50 hover:bg-[#1e2230]'
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-white/20"
                              style={{
                                background: `linear-gradient(135deg, ${preset.swatch[0]}, ${preset.swatch[1]})`,
                              }}
                            />
                            <span className="truncate">{L(preset.labelAr, preset.labelZh, preset.labelEn)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Energy Physics Type (Noise Type) */}
                  <div className="rounded-lg bg-[#151822] border border-[#252a3a] p-2.5 space-y-1.5">
                    <span className="text-[11px] font-medium text-slate-200 block">
                      {L('نوع الطاقة والفيزياء', '能量物理形态', 'Energy Physics')}
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {SABER_NOISE_TYPES.map((nt) => {
                        const active = saberCfg.noiseType === nt.id;
                        return (
                          <button
                            key={nt.id}
                            type="button"
                            data-testid={`saber-noise-${nt.id}`}
                            onClick={() => patchActiveSaber({ noiseType: nt.id })}
                            className={`h-7 px-1.5 rounded border text-[10.5px] font-medium cursor-pointer transition-colors ${
                              active
                                ? 'bg-amber-600/25 border-amber-400/90 text-amber-100'
                                : 'bg-[#171a24] border-[#262b3b] text-slate-300 hover:border-[#3b425c]'
                            }`}
                          >
                            <span className="truncate">{L(nt.labelAr, nt.labelZh, nt.labelEn)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Core & Multi-Layer Glow */}
                  <div className="rounded-lg bg-[#151822] border border-[#252a3a] p-2.5 space-y-2.5">
                    <span className="text-[11.5px] font-medium text-orange-100 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>{L('القلب والتوهج (Core & Glow)', '核心与辉光', 'Core & Glow')}</span>
                    </span>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1 cursor-pointer">
                        <span className="text-[10.5px] text-slate-400 block">
                          {L('لون الطاقة', '辉光颜色', 'Glow Color')}
                        </span>
                        <div className="h-7 px-1.5 rounded bg-[#1a1c24] border border-[#2a2e3d] flex items-center gap-1.5">
                          <input
                            type="color"
                            value={saberCfg.glowColor}
                            onChange={(e) => patchActiveSaber({ glowColor: e.target.value })}
                            className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                          />
                          <span className="text-[10px] font-mono text-slate-300 uppercase truncate">
                            {saberCfg.glowColor}
                          </span>
                        </div>
                      </label>
                      <label className="space-y-1 cursor-pointer">
                        <span className="text-[10.5px] text-slate-400 block">
                          {L('لون القلب', '核心颜色', 'Core Color')}
                        </span>
                        <div className="h-7 px-1.5 rounded bg-[#1a1c24] border border-[#2a2e3d] flex items-center gap-1.5">
                          <input
                            type="color"
                            value={saberCfg.coreColor}
                            onChange={(e) => patchActiveSaber({ coreColor: e.target.value })}
                            className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                          />
                          <span className="text-[10px] font-mono text-slate-300 uppercase truncate">
                            {saberCfg.coreColor}
                          </span>
                        </div>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <StudioSlider
                        label={L('حجم القلب', '核心粗细', 'Core Size')}
                        value={saberCfg.coreSize}
                        min={0.5}
                        max={8.0}
                        step={0.1}
                        format={(v) => v.toFixed(1)}
                        onChange={(v) => patchActiveSaber({ coreSize: v })}
                      />
                      <StudioSlider
                        label={L('شدة التوهج', '辉光强度', 'Glow Intensity')}
                        value={saberCfg.glowIntensity}
                        min={10}
                        max={150}
                        suffix="%"
                        onChange={(v) => patchActiveSaber({ glowIntensity: Math.round(v) })}
                      />
                      <StudioSlider
                        label={L('انتشار الهالة', '辉光扩散', 'Glow Spread')}
                        value={saberCfg.glowSpread}
                        min={0.05}
                        max={1.0}
                        step={0.01}
                        format={(v) => v.toFixed(2)}
                        onChange={(v) => patchActiveSaber({ glowSpread: v })}
                      />
                      <StudioSlider
                        label={L('انحياز التوهج', '辉光衰减', 'Glow Bias')}
                        value={saberCfg.glowBias}
                        min={0.05}
                        max={1.0}
                        step={0.01}
                        format={(v) => v.toFixed(2)}
                        onChange={(v) => patchActiveSaber({ glowBias: v })}
                      />
                      <StudioSlider
                        label={L('التعريض (HDR)', 'HDR曝光', 'Exposure')}
                        value={saberCfg.exposure}
                        min={0.5}
                        max={2.5}
                        step={0.05}
                        format={(v) => v.toFixed(2)}
                        onChange={(v) => patchActiveSaber({ exposure: v })}
                      />
                      <div className="flex items-end">
                        <StudioToggleBtn
                          label={L('دمج مضيء', '加亮混合', 'Additive')}
                          showDot
                          active={activePath.additiveGlow}
                          onClick={() => patchActivePath({ additiveGlow: !activePath.additiveGlow })}
                        />
                      </div>
                    </div>
                  </div>

                  {/* 4. Core Distortion & Wind */}
                  <div className="rounded-lg bg-[#151822] border border-[#252a3a] p-2.5 space-y-2.5">
                    <span className="text-[11.5px] font-medium text-amber-100 flex items-center gap-1.5">
                      <Wind className="w-3.5 h-3.5 text-orange-400" />
                      <span>{L('تشويه القلب والرياح', '核心扭曲与风场', 'Distortion & Wind')}</span>
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <StudioSlider
                        label={L('قوة التشويه', '扭曲幅度', 'Distortion')}
                        value={saberCfg.distortion}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchActiveSaber({ distortion: Math.round(v) })}
                      />
                      <StudioSlider
                        label={L('دقة التموج', '噪波密度', 'Noise Scale')}
                        value={saberCfg.noiseScale}
                        min={1.0}
                        max={10.0}
                        step={0.1}
                        format={(v) => v.toFixed(1)}
                        onChange={(v) => patchActiveSaber({ noiseScale: v })}
                      />
                      <StudioSlider
                        label={L('طول الألسنة', '火舌延展', 'Flame Reach')}
                        value={saberCfg.flameReach}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchActiveSaber({ flameReach: Math.round(v) })}
                      />
                      <StudioSlider
                        label={L('الوميض والخفقان', '闪烁强度', 'Flicker')}
                        value={saberCfg.flickerIntensity}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchActiveSaber({ flickerIntensity: Math.round(v) })}
                      />
                      <StudioSlider
                        label={L('سرعة الرياح', '风速', 'Wind Speed')}
                        value={saberCfg.windSpeed}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchActiveSaber({ windSpeed: Math.round(v) })}
                      />
                      <StudioSlider
                        label={L('اتجاه الرياح', '风向', 'Wind Dir')}
                        value={saberCfg.windDirection}
                        min={-180}
                        max={180}
                        suffix="°"
                        onChange={(v) => patchActiveSaber({ windDirection: Math.round(v) })}
                      />
                      <StudioSlider
                        label={L('السرعة العامة', '动画速度', 'Speed')}
                        value={activePath.speed}
                        min={0.2}
                        max={3.0}
                        step={0.1}
                        format={(v) => `${v.toFixed(1)}X`}
                        onChange={(v) => patchActivePath({ speed: v })}
                      />
                      <StudioSlider
                        label={L('إزاحة المسار', '路径偏移', 'Offset')}
                        value={activePath.pathOffset}
                        min={-40}
                        max={40}
                        step={0.5}
                        format={(v) => `${v.toFixed(1)}PX`}
                        onChange={(v) => patchActivePath({ pathOffset: v })}
                      />
                    </div>
                  </div>

                  {/* 5. Mask Evolution (Path Energizer Chase Animation) */}
                  <div className="rounded-lg bg-[#151822] border border-[#252a3a] p-2.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11.5px] font-medium text-cyan-100 flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{L('حركة المسار (Mask Evolution)', '路径追踪动画', 'Mask Evolution')}</span>
                      </span>
                      <button
                        type="button"
                        role="switch"
                        data-testid="saber-evolution-toggle"
                        aria-checked={saberCfg.evolutionEnabled}
                        onClick={() => patchActiveSaber({ evolutionEnabled: !saberCfg.evolutionEnabled })}
                        className={`w-9 h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                          saberCfg.evolutionEnabled ? 'bg-cyan-500' : 'bg-[#2a2e3d]'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            saberCfg.evolutionEnabled ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <StudioSlider
                        label={L('بداية القص', '起始偏移', 'Start Offset')}
                        value={saberCfg.startOffset}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchActiveSaber({ startOffset: Math.round(v) })}
                      />
                      <StudioSlider
                        label={L('نهاية القص', '结束偏移', 'End Offset')}
                        value={saberCfg.endOffset}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchActiveSaber({ endOffset: Math.round(v) })}
                      />
                      <div className="col-span-2">
                        <StudioSlider
                          label={L('تنعيم الأطراف', '两端尖锐收尾', 'Taper Ends')}
                          value={saberCfg.taperEnds}
                          min={0}
                          max={100}
                          suffix="%"
                          onChange={(v) => patchActiveSaber({ taperEnds: Math.round(v) })}
                        />
                      </div>
                    </div>

                    {saberCfg.evolutionEnabled && (
                      <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#222738]">
                        <StudioSlider
                          label={L('سرعة الدوران', '追踪速度', 'Evolution Speed')}
                          value={saberCfg.evolutionSpeed}
                          min={0.2}
                          max={4.0}
                          step={0.1}
                          format={(v) => `${v.toFixed(1)}X`}
                          onChange={(v) => patchActiveSaber({ evolutionSpeed: v })}
                        />
                        <StudioSlider
                          label={L('طول الشريط', '拖尾长度', 'Evolution Len')}
                          value={saberCfg.evolutionLength}
                          min={10}
                          max={100}
                          suffix="%"
                          onChange={(v) => patchActiveSaber({ evolutionLength: Math.round(v) })}
                        />
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <>
              {/* QUICK AUTOMATIC PRESETS (اختيارات تلقائية جاهزة بضغطة واحدة) */}
              <div className="space-y-1.5 pt-2 border-t border-[#1f222d]">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-medium text-orange-100">
                    {L('تأثيرات جاهزة', '一键预设', 'Quick Presets')}
                  </span>
                  <button
                    type="button"
                    onClick={handleResetActiveFlameParams}
                    className="text-[10px] text-slate-400 hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>{L('افتراضي', '重置', 'Reset')}</span>
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {FLAME_PRESETS.map((preset) => {
                    const isMatched =
                      (activePath.flameStyle ?? 'realistic') === preset.patch.flameStyle &&
                      (!preset.patch.colorStyle || activePath.colorStyle === preset.patch.colorStyle) &&
                      Math.abs(activePath.height - (preset.patch.height ?? activePath.height)) <= 4 &&
                      Math.abs(activePath.edgeFeather - (preset.patch.edgeFeather ?? activePath.edgeFeather)) <= 8;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`flame-preset-${preset.id}`}
                        onClick={() => patchActivePath({ ...preset.patch })}
                        className={`h-8 px-1.5 rounded-md border text-[10.5px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-all ${
                          isMatched
                            ? 'bg-orange-600/20 border-orange-400 text-white shadow-[0_0_0_1px_rgba(251,146,60,0.25)]'
                            : 'bg-[#171a24] border-[#262b3b] text-slate-200 hover:border-orange-500/50 hover:bg-[#1e2230]'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            background: `linear-gradient(135deg, ${preset.swatch[0]}, ${preset.swatch[1]})`,
                          }}
                        />
                        <span className="truncate">{L(preset.labelAr, preset.labelZh, preset.labelEn)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* FLAME SHAPE STYLE PICKER (أشكال النار المختلفة) */}
              <div className="space-y-1.5 pt-2 border-t border-[#1f222d]">
                <span className="text-[11.5px] font-medium text-slate-200 block">
                  {L('شكل النار', '火焰形态', 'Flame Shape')}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {FLAME_SHAPES.map((shape) => {
                    const active = (activePath.flameStyle ?? 'realistic') === shape.id;
                    return (
                      <button
                        key={shape.id}
                        type="button"
                        data-testid={`flame-shape-${shape.id}`}
                        onClick={() => patchActivePath({ flameStyle: shape.id })}
                        className={`h-7 px-1.5 rounded border text-[10.5px] font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#2a1f1c] border-amber-400/90 text-amber-100'
                            : 'bg-[#171a24] border-[#262b3b] text-slate-300 hover:border-[#3b425c]'
                        }`}
                      >
                        <span className="truncate">{L(shape.labelAr, shape.labelZh, shape.labelEn)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ESSENTIAL QUICK SLIDERS + COLOR (تحكم سريع ومختصر) */}
              <div className="space-y-2.5 pt-2 border-t border-[#1f222d]">
                <span className="text-[11.5px] font-medium text-slate-200 block">
                  {L('التعديل السريع', '快捷微调', 'Quick Adjust')}
                </span>

                <div className="grid grid-cols-2 gap-2.5">
                  <StudioSlider
                    label={L('ارتفاع اللهب', '火焰高度', 'Height')}
                    value={activePath.height}
                    min={10}
                    max={150}
                    suffix="%"
                    onChange={(v) => patchActivePath({ height: Math.round(v) })}
                  />
                  <StudioSlider
                    label={L('نعومة الحواف', '边沿羽化', 'Softness')}
                    value={activePath.edgeFeather}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(v) => patchActivePath({ edgeFeather: Math.round(v) })}
                  />
                  <StudioSlider
                    label={L('شدة الإضاءة', '加亮强度', 'Glow')}
                    value={activePath.glowIntensity}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(v) => patchActivePath({ glowIntensity: Math.round(v) })}
                  />
                  <StudioSlider
                    label={L('سرعة اللهب', '火焰速度', 'Speed')}
                    value={activePath.speed}
                    min={0.2}
                    max={3.0}
                    step={0.1}
                    format={(v) => `${v.toFixed(1)}X`}
                    onChange={(v) => patchActivePath({ speed: v })}
                  />
                </div>

                {/* Color Palette Swatches */}
                <div className="space-y-1.5">
                  <span className="text-[11px] text-slate-400">
                    {L('لون اللهب', '火焰配色', 'Flame Color')}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {COLOR_STYLE_ORDER.map((cid) => {
                      const pal = FLAME_PALETTES[cid];
                      const active = activePath.colorStyle === cid;
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => patchActivePath({ colorStyle: cid })}
                          className={`h-7 px-1.5 rounded border text-[10.5px] flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#261f2b] border-orange-400 text-white'
                              : 'bg-[#171a24] border-[#262b3b] text-slate-300 hover:border-[#3b425c]'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{
                              background: `linear-gradient(135deg, ${pal.inner}, ${pal.outer})`,
                            }}
                          />
                          <span className="truncate">{L(pal.labelAr, pal.labelZh, pal.labelEn)}</span>
                        </button>
                      );
                    })}
                    <label className="h-7 px-1.5 rounded border bg-[#171a24] border-[#262b3b] hover:border-orange-400/60 text-[10.5px] text-slate-300 flex items-center justify-center gap-1 cursor-pointer">
                      <input
                        type="color"
                        value={activePath.customColor}
                        onChange={(e) =>
                          patchActivePath({ colorStyle: 'custom', customColor: e.target.value })
                        }
                        className="w-3.5 h-3.5 border-0 bg-transparent p-0 cursor-pointer"
                      />
                      <span>{L('مخصص', '自定义', 'Custom')}</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* ANIMATION, PURITY & GOLDEN TRAIL CONTROLS */}
              <div className="rounded-lg bg-[#151822] border border-[#252a3a] p-2.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-medium text-amber-100 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-amber-400" />
                    <span>{L('تحكم الأنيميشن والنقاء', '动画与净度', 'Animation & Purity')}</span>
                  </span>
                </div>

                {/* Motion Mode Chips */}
                <div className="space-y-1">
                  <span className="text-[10.5px] text-slate-400 block">
                    {L('نمط الحركة', '动态模式', 'Motion Mode')}
                  </span>
                  <div className="grid grid-cols-5 gap-1">
                    {FLAME_MOTION_MODES.map((m) => {
                      const active = (activePath.motionMode ?? 'flicker') === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          data-testid={`flame-motion-${m.id}`}
                          onClick={() => patchActivePath({ motionMode: m.id })}
                          className={`h-7 px-1 rounded border text-[10px] font-medium cursor-pointer transition-colors ${
                            active
                              ? 'bg-orange-600/25 border-orange-400 text-orange-100'
                              : 'bg-[#1a1e2a] border-[#292f42] text-slate-300 hover:border-[#3b425c]'
                          }`}
                        >
                          <span className="truncate">{L(m.labelAr, m.labelZh, m.labelEn)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <StudioSlider
                    label={L('النقاء والحدة', '净度锐利', 'Clarity')}
                    value={activePath.clarity ?? 68}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(v) => patchActivePath({ clarity: Math.round(v) })}
                  />
                  <StudioSlider
                    label={L('ألسنة متقطعة', '碎焰飞舌', 'Detached Wisps')}
                    value={activePath.detachedWisps ?? 45}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(v) => patchActivePath({ detachedWisps: Math.round(v) })}
                  />
                  <div className="col-span-2">
                    <StudioSlider
                      label={L('قوة الخفقان', '跳动幅度', 'Flicker')}
                      value={activePath.flickerAmount ?? 42}
                      min={0}
                      max={100}
                      suffix="%"
                      onChange={(v) => patchActivePath({ flickerAmount: Math.round(v) })}
                    />
                  </div>
                </div>

                {/* Golden Energy Ribbon Trail (VIP7) */}
                <div className="pt-2 border-t border-[#222738] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-amber-100 font-medium">
                      {L('شريط الطاقة الذهبي الملتف', '流光金焰拖尾', 'Golden Energy Trail')}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      data-testid="flame-trail-toggle"
                      aria-checked={Boolean(activePath.trailEnabled)}
                      onClick={() => patchActivePath({ trailEnabled: !activePath.trailEnabled })}
                      className={`w-9 h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                        activePath.trailEnabled ? 'bg-amber-500' : 'bg-[#2a2e3d]'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                          activePath.trailEnabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                  {activePath.trailEnabled && (
                    <div className="grid grid-cols-3 gap-2 items-end">
                      <div className="col-span-2">
                        <StudioSlider
                          label={L('سرعة الشريط', '拖尾速度', 'Trail Speed')}
                          value={activePath.trailSpeed ?? 1.0}
                          min={0.5}
                          max={4.0}
                          step={0.1}
                          format={(v) => `${v.toFixed(1)}X`}
                          onChange={(v) => patchActivePath({ trailSpeed: v })}
                        />
                      </div>
                      <label className="space-y-1 cursor-pointer">
                        <span className="text-[10.5px] text-slate-400 block">
                          {L('اللون', '颜色', 'Color')}
                        </span>
                        <div className="h-7 px-1.5 rounded bg-[#1a1c24] border border-[#2a2e3d] flex items-center gap-1.5">
                          <input
                            type="color"
                            value={activePath.trailColor ?? '#ffe382'}
                            onChange={(e) => patchActivePath({ trailColor: e.target.value })}
                            className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                          />
                          <span className="text-[9.5px] font-mono text-slate-300 uppercase truncate">
                            {activePath.trailColor ?? '#ffe382'}
                          </span>
                        </div>
                      </label>
                    </div>
                  )}
                </div>
              </div>
                </>
              )}

              {/* EMBERS & BOKEH SECTION */}
              <div className="rounded-lg bg-[#151822] border border-[#252a3a] p-2.5 space-y-2.5">
                <span className="text-[11.5px] font-medium text-rose-100 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-rose-400" />
                  <span>{L('الجمر والشرر', '余烬与火星', 'Embers & Bokeh')}</span>
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {FLAME_EMBER_STYLES.map((st) => {
                    const active = (activePath.emberStyle ?? 'mixed') === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        data-testid={`flame-ember-style-${st.id}`}
                        onClick={() => patchActivePath({ emberStyle: st.id })}
                        className={`h-7 px-1 rounded border text-[10px] font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-rose-600/20 border-rose-400/90 text-rose-100'
                            : 'bg-[#1a1e2a] border-[#292f42] text-slate-300 hover:border-[#3b425c]'
                        }`}
                      >
                        <span className="truncate">{L(st.labelAr, st.labelZh, st.labelEn)}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <StudioSlider
                    label={L('كثافة الجمر', '余烬密度', 'Density')}
                    value={activePath.emberDensity}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(v) => patchActivePath({ emberDensity: Math.round(v) })}
                  />
                  <StudioSlider
                    label={L('حجم الجمر', '余烬大小', 'Size')}
                    value={activePath.emberSize ?? 100}
                    min={50}
                    max={250}
                    suffix="%"
                    onChange={(v) => patchActivePath({ emberSize: Math.round(v) })}
                  />
                </div>
              </div>

              {/* COLLAPSIBLE ADVANCED SETTINGS (كل الإعدادات الدقيقة محفوظة ومنظمة هنا) */}
              <div className="pt-2 border-t border-[#1f222d] space-y-2.5">
                {!isSaber && (
                  <>
                <button
                  type="button"
                  data-testid="flame-advanced-toggle"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="w-full h-7 px-2.5 rounded bg-[#161924] hover:bg-[#1e2232] border border-[#262c3e] text-[11px] font-medium text-slate-300 flex items-center justify-between cursor-pointer transition-colors"
                >
                  <span>{L('إعدادات متقدمة', '高级参数', 'Advanced Settings')}</span>
                  {showAdvanced ? (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>

                {showAdvanced && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-2 gap-2.5">
                      <StudioSlider
                        label={L('عرض اللهب', '火焰宽度', 'Width')}
                        value={activePath.width}
                        min={20}
                        max={180}
                        suffix="%"
                        onChange={(v) => patchActivePath({ width: Math.round(v) })}
                      />
                      <StudioSlider
                        label={L('تباعد الشعلة', '素材间距', 'Spacing')}
                        value={activePath.spacing}
                        min={4}
                        max={180}
                        format={(v) => `${v.toFixed(0)}PX`}
                        onChange={(v) => patchActivePath({ spacing: Math.round(v) })}
                      />
                      <StudioSlider
                        label={L('التكيف مع الانحناء', '曲率适应', 'Curve Adapt')}
                        value={activePath.curvatureAdapt}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchActivePath({ curvatureAdapt: Math.round(v) })}
                      />
                      <StudioSlider
                        label={L('إزاحة المسار', '路径偏移', 'Offset')}
                        value={activePath.pathOffset}
                        min={-40}
                        max={40}
                        step={0.5}
                        format={(v) => `${v.toFixed(1)}PX`}
                        onChange={(v) => patchActivePath({ pathOffset: v })}
                      />
                      <StudioSlider
                        label={L('اتجاه النمو', '生长方向', 'Direction')}
                        value={activePath.growthDirection}
                        min={-180}
                        max={180}
                        suffix="°"
                        onChange={(v) => patchActivePath({ growthDirection: Math.round(v) })}
                      />
                      <StudioSlider
                        label={L('الانحناء', '弯曲', 'Bend')}
                        value={activePath.bend}
                        min={-100}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchActivePath({ bend: Math.round(v) })}
                      />
                      <StudioSlider
                        label={L('الاضطراب', '扰动', 'Turbulence')}
                        value={activePath.turbulence}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchActivePath({ turbulence: Math.round(v) })}
                      />
                      <StudioSlider
                        label={L('مدى الانتشار', '蔓延范围', 'Spread')}
                        value={activePath.spread}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchActivePath({ spread: Math.round(v) })}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <StudioToggleBtn
                        label={L('دمج مضيء', '加亮混合', 'Additive Glow')}
                        showDot
                        active={activePath.additiveGlow}
                        onClick={() => patchActivePath({ additiveGlow: !activePath.additiveGlow })}
                      />
                      <StudioToggleBtn
                        label={L('موجة حرارة', '热浪置换', 'Heatwave')}
                        showDot
                        active={activePath.heatwaveEnabled}
                        onClick={() =>
                          patchActivePath({ heatwaveEnabled: !activePath.heatwaveEnabled })
                        }
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <StudioSlider
                        label={L('قوة الحرارة', '热浪强度', 'Heatwave')}
                        value={activePath.heatwaveStrength}
                        min={0}
                        max={16}
                        step={0.5}
                        format={(v) => `${v.toFixed(1)}PX`}
                        onChange={(v) =>
                          patchActivePath({ heatwaveStrength: v, heatwaveEnabled: v > 0 })
                        }
                      />
                      <StudioSlider
                        label={L('كثافة الجمر', '飞散火星', 'Embers')}
                        value={activePath.emberDensity}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(v) => patchActivePath({ emberDensity: Math.round(v) })}
                      />
                    </div>
                  </div>
                )}
                  </>
                )}

                {flame.paths.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      patchActivePath(
                        isSaber
                          ? {
                              engine: 'saber',
                              saber: { ...saberCfg },
                              speed: activePath.speed,
                              pathOffset: activePath.pathOffset,
                              additiveGlow: activePath.additiveGlow,
                              emberStyle: activePath.emberStyle ?? 'mixed',
                              emberDensity: activePath.emberDensity,
                              emberSize: activePath.emberSize ?? 100,
                              placement: activePath.placement ?? 'front',
                            }
                          : {
                              engine: 'classic',
                              flameStyle: activePath.flameStyle ?? 'vip_inferno',
                              motionMode: activePath.motionMode ?? 'flicker',
                              clarity: activePath.clarity ?? 68,
                              detachedWisps: activePath.detachedWisps ?? 45,
                              flickerAmount: activePath.flickerAmount ?? 42,
                              trailEnabled: activePath.trailEnabled ?? false,
                              trailSpeed: activePath.trailSpeed ?? 1.0,
                              trailColor: activePath.trailColor ?? '#ffe382',
                              emberStyle: activePath.emberStyle ?? 'mixed',
                              emberSize: activePath.emberSize ?? 100,
                              height: activePath.height,
                              width: activePath.width,
                              spacing: activePath.spacing,
                              curvatureAdapt: activePath.curvatureAdapt,
                              pathOffset: activePath.pathOffset,
                              growthDirection: activePath.growthDirection,
                              bend: activePath.bend,
                              turbulence: activePath.turbulence,
                              additiveGlow: activePath.additiveGlow,
                              glowIntensity: activePath.glowIntensity,
                              heatwaveEnabled: activePath.heatwaveEnabled,
                              heatwaveStrength: activePath.heatwaveStrength,
                              edgeFeather: activePath.edgeFeather,
                              speed: activePath.speed,
                              spread: activePath.spread,
                              emberDensity: activePath.emberDensity,
                              colorStyle: activePath.colorStyle,
                              customColor: activePath.customColor,
                              placement: activePath.placement ?? 'front',
                            },
                        true
                      )
                    }
                    className="w-full h-7 rounded bg-[#231d22] hover:bg-[#312529] border border-orange-500/35 text-[10.5px] text-orange-200 cursor-pointer"
                  >
                    {L('تطبيق الإعدادات على كل مسارات اللهب', '应用参数到全部火焰路径', 'Apply to All Flame Paths')}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* 2. FLASH EFFECT (闪光) */}
      {other.activeSubTab === 'flash' && (
        <div className="space-y-3 pt-1 border-t border-[#1f222d]">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-slate-100 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>{L('تأثير الوميض', '闪光特效', 'Flash Effect')}</span>
            </span>
            <button
              type="button"
              onClick={() => patchFlash({ enabled: !other.flash.enabled })}
              className={`h-6.5 px-2.5 rounded text-[11px] font-medium cursor-pointer ${
                other.flash.enabled
                  ? 'bg-amber-600 hover:bg-amber-500 text-white'
                  : 'bg-[#252938] hover:bg-[#32374a] text-slate-300'
              }`}
            >
              {other.flash.enabled ? L('مفعّل', '已启用', 'ON') : L('تفعيل', '启用', 'OFF')}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['pulse', L('نبض ناعم', '脉冲', 'Pulse')],
                ['strobe', L('وميض حاد', '频闪', 'Strobe')],
                ['double', L('وميض مزدوج', '双闪', 'Double')],
              ] as const
            ).map(([mode, label]) => (
              <StudioToggleBtn
                key={mode}
                label={label}
                active={other.flash.mode === mode}
                onClick={() => patchFlash({ mode, enabled: true })}
              />
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5 items-end">
            <label className="space-y-1 cursor-pointer">
              <span className="text-[11px] text-slate-400">{L('لون الوميض', '闪光颜色', 'Color')}</span>
              <div className="h-8 px-2 rounded bg-[#1a1c24] border border-[#2a2e3d] flex items-center gap-2">
                <input
                  type="color"
                  value={other.flash.color}
                  onChange={(e) => patchFlash({ color: e.target.value, enabled: true })}
                  className="w-5 h-5 border-0 bg-transparent cursor-pointer"
                />
                <span className="text-[11px] font-mono text-slate-300 uppercase">
                  {other.flash.color}
                </span>
              </div>
            </label>
            <StudioToggleBtn
              label={
                other.flash.blendMode === 'lighter'
                  ? L('دمج: إشعاع', '混合: 加亮', 'Lighter')
                  : L('دمج: شاشة', '混合: 滤色', 'Screen')
              }
              active={other.flash.blendMode === 'lighter'}
              onClick={() =>
                patchFlash({
                  blendMode: other.flash.blendMode === 'lighter' ? 'screen' : 'lighter',
                  enabled: true,
                })
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <StudioSlider
              label={L('شدة الوميض', '闪光强度', 'Intensity')}
              value={other.flash.intensity}
              min={10}
              max={100}
              suffix="%"
              onChange={(v) => patchFlash({ intensity: Math.round(v), enabled: true })}
            />
            <StudioSlider
              label={L('التكرار', '闪烁频率', 'Frequency')}
              value={other.flash.frequency}
              min={1}
              max={6}
              step={1}
              format={(v) => `${Math.round(v)}X`}
              onChange={(v) => patchFlash({ frequency: Math.round(v), enabled: true })}
            />
          </div>
        </div>
      )}

      {/* 3. GLITCH EFFECT (故障风) */}
      {other.activeSubTab === 'glitch' && (
        <div className="space-y-3 pt-1 border-t border-[#1f222d]">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-slate-100 flex items-center gap-1.5">
              <Tv2 className="w-3.5 h-3.5 text-cyan-300" />
              <span>{L('تأثير التشويش البصري', '故障风特效', 'Glitch Effect')}</span>
            </span>
            <button
              type="button"
              onClick={() => patchGlitch({ enabled: !other.glitch.enabled })}
              className={`h-6.5 px-2.5 rounded text-[11px] font-medium cursor-pointer ${
                other.glitch.enabled
                  ? 'bg-cyan-600 hover:bg-cyan-500 text-white'
                  : 'bg-[#252938] hover:bg-[#32374a] text-slate-300'
              }`}
            >
              {other.glitch.enabled ? L('مفعّل', '已启用', 'ON') : L('تفعيل', '启用', 'OFF')}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <StudioSlider
              label={L('قوة التشويش', '故障强度', 'Intensity')}
              value={other.glitch.intensity}
              min={10}
              max={100}
              suffix="%"
              onChange={(v) => patchGlitch({ intensity: Math.round(v), enabled: true })}
            />
            <StudioSlider
              label={L('انفصال الألوان', 'RGB 偏移', 'RGB Split')}
              value={other.glitch.rgbSplit}
              min={0}
              max={20}
              suffix="PX"
              onChange={(v) => patchGlitch({ rgbSplit: Math.round(v), enabled: true })}
            />
            <StudioSlider
              label={L('عدد الشرائح', '切片数量', 'Slices')}
              value={other.glitch.sliceCount}
              min={2}
              max={18}
              onChange={(v) => patchGlitch({ sliceCount: Math.round(v), enabled: true })}
            />
            <StudioSlider
              label={L('معدل التكرار', '频率', 'Frequency')}
              value={other.glitch.frequency}
              min={1}
              max={5}
              step={1}
              format={(v) => `${Math.round(v)}X`}
              onChange={(v) => patchGlitch({ frequency: Math.round(v), enabled: true })}
            />
          </div>

          <StudioSlider
            label={L('خطوط المسح (CRT)', '扫描线', 'Scanlines')}
            value={other.glitch.scanlineAlpha}
            min={0}
            max={60}
            suffix="%"
            onChange={(v) => patchGlitch({ scanlineAlpha: Math.round(v), enabled: true })}
          />
        </div>
      )}
    </div>
  );
};
