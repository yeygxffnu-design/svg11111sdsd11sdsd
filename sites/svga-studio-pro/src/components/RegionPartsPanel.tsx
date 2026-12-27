import React, { useState } from 'react';
import {
  Anchor,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  Lasso,
  Layers,
  MapPin,
  Move,
  RotateCw,
  Scissors,
  Sparkles,
  Sun,
  Trash2,
  Wand2,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';
import type {
  CanvasToolMode,
  EditorLayer,
  Locale,
  MotionRegionPart,
  RegionMotionMode,
  RegionPartEffects,
  RegionPartsConfig,
  RegionPinRole,
} from '../types/svga';
import {
  autoComputePartPivot,
  createDefaultRegionPartsConfig,
  mirrorMotionRegionPart,
} from '../engine/regionPartsEngine';
import { StudioSlider } from './StudioControls';

interface RegionPartsPanelProps {
  layer: EditorLayer | null;
  locale: Locale;
  canvasTool: CanvasToolMode;
  onSetCanvasTool: (tool: CanvasToolMode) => void;
  onUpdateLayer: (id: string, patch: Partial<EditorLayer>) => void;
  onExtractRegionLayer?: (layer: EditorLayer, part: MotionRegionPart) => void;
}

const Card: React.FC<{
  title: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, rightSlot, children }) => (
  <div className="rounded-xl bg-[#161822] border border-[#232736] p-3 space-y-2.5">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11.5px] font-semibold text-slate-100 truncate">{title}</span>
      {rightSlot}
    </div>
    {children}
  </div>
);

const MiniToggle: React.FC<{
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <div className="flex items-center justify-between gap-2">
    <span className="text-[11px] text-slate-300">{label}</span>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative w-8 h-4 rounded-full transition-colors cursor-pointer shrink-0 ${
        checked ? 'bg-emerald-500' : 'bg-[#2a2e3e]'
      }`}
    >
      <span
        className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${
          checked ? 'left-[18px]' : 'left-0.5'
        }`}
      />
    </button>
  </div>
);

const LABELS = {
  ar: {
    noImageTitle: 'اختر طبقة صورة أو إطار أولاً',
    noImageSub: 'ارفع إطاراً ثم اضغط على أي جوهرة أو جناح بـ«التحديد الذكي» لتحريكه وتطبيق التأثيرات عليه وحده.',
    headerTitle: 'تحديد وتحريك أجزاء الإطار',
    headerSub: 'طبقة واحدة متكاملة — اختر «تحديد ذكي» واضغط ضغطة واحدة على أي جزء.',
    smartBtn: 'تحديد ذكي',
    smartActive: 'اضغط على الجزء...',
    drawBtn: 'رسم حر',
    drawingNow: 'ارسم حول الجزء...',
    pinBtn: 'نقط تحريك',
    pinningNow: 'اضغط داخل الجزء...',
    smartTol: 'حساسية التحديد الذكي',
    pinRoleMotion: 'نقطة تحريك',
    pinRoleAnchor: 'نقطة تثبيت',
    showGuides: 'إظهار الحدود والنقاط',
    partsList: 'الأجزاء المحددة',
    emptyParts: 'اضغط «تحديد ذكي» ثم ضع المؤشر على الجوهرة أو الجناح واضغط ضغطة واحدة فقط!',
    mirrorSuffix: 'معكوس',
    mirrorTitle: 'نسخ معكوس للجهة المقابلة (يمين ↔ يسار)',
    flipX: 'قلب أفقي',
    flipY: 'قلب عمودي',
    mirrorCopy: 'نسخ معكوس',
    extractLayer: 'فصل كطبقة مستقلة (لجميع التأثيرات)',
    hidePart: 'إخفاء الجزء',
    showPart: 'إظهار الجزء',
    deletePart: 'حذف الجزء',
    motionMode: 'نوع الحركة',
    modes: {
      flap: 'رفرفة',
      pulse: 'نبض',
      float: 'طفو',
      sway: 'تمايل',
      rotate: 'دوران',
      'pin-wave': 'نقط التحكم',
    } as Record<RegionMotionMode, string>,
    amplitude: 'قوة الحركة',
    speed: 'السرعة',
    feather: 'نعومة الحافة',
    phase: 'إزاحة التوقيت',
    reverse: 'عكس اتجاه الحركة',
    keepBase: 'إبقاء الإطار تحته',
    cutHole: 'قص المكان الأصلي',
    autoPivot: 'ضبط مركز الحركة',
    effectsTitle: 'تأثيرات الجزء المقصوص',
    fxGlow: 'توهج',
    fxSweep: 'لمعة',
    fxFlash: 'وميض',
    fxSparkle: 'شرارات',
    fxGlitch: 'تشويش',
    fxTone: 'اللون والإضاءة',
    glowStrength: 'قوة التوهج',
    glowBlur: 'انتشار التوهج',
    sparkleDensity: 'عدد الشرارات',
    glitchIntensity: 'قوة التشويش',
    brightness: 'السطوع',
    saturation: 'التشبع',
    hueShift: 'تغيير اللون',
    opacity: 'الشفافية',
    pinsTitle: 'نقاط التحريك',
    noPins: 'اضغط «نقط تحريك» وضع نقطة تثبيت عند الجذر وتحريك عند الأطراف.',
    clearPins: 'مسح النقاط',
    hint: 'اسحب النقاط (●) أو المركز (⊕) أو الحدود مباشرة على الصورة.',
    stopTool: 'إنهاء الأداة',
  },
  en: {
    noImageTitle: 'Select an image or frame layer first',
    noImageSub: 'Upload a frame, tap any gem or wing with Smart Select, and animate or stylize just that piece.',
    headerTitle: 'Smart Frame Part Pins',
    headerSub: 'Single unified layer — click Smart Select and tap any part once.',
    smartBtn: 'Smart Select',
    smartActive: 'Tap a part...',
    drawBtn: 'Freehand',
    drawingNow: 'Drawing...',
    pinBtn: 'Pins',
    pinningNow: 'Click inside...',
    smartTol: 'Smart Tolerance',
    pinRoleMotion: 'Motion Pin',
    pinRoleAnchor: 'Anchor Pin',
    showGuides: 'Show outlines & pins',
    partsList: 'Selected Parts',
    emptyParts: 'Tap "Smart Select" and click directly on a gem or wing!',
    mirrorSuffix: 'Mirror',
    mirrorTitle: 'Mirror duplicate to opposite side (L ↔ R)',
    flipX: 'Flip H',
    flipY: 'Flip V',
    mirrorCopy: 'Mirror Copy',
    extractLayer: 'Extract as Layer (all studio tabs)',
    hidePart: 'Hide part',
    showPart: 'Show part',
    deletePart: 'Delete part',
    motionMode: 'Motion Mode',
    modes: {
      flap: 'Flap',
      pulse: 'Pulse',
      float: 'Float',
      sway: 'Sway',
      rotate: 'Rotate',
      'pin-wave': 'Pin Wave',
    } as Record<RegionMotionMode, string>,
    amplitude: 'Strength',
    speed: 'Speed',
    feather: 'Edge Feather',
    phase: 'Phase Offset',
    reverse: 'Reverse Motion',
    keepBase: 'Keep base beneath',
    cutHole: 'Cut source hole',
    autoPivot: 'Auto Center Pivot',
    effectsTitle: 'Part Effects',
    fxGlow: 'Glow',
    fxSweep: 'Sweep',
    fxFlash: 'Flash',
    fxSparkle: 'Sparkles',
    fxGlitch: 'Glitch',
    fxTone: 'Color & Light',
    glowStrength: 'Glow Strength',
    glowBlur: 'Glow Spread',
    sparkleDensity: 'Sparkles',
    glitchIntensity: 'Glitch Power',
    brightness: 'Brightness',
    saturation: 'Saturation',
    hueShift: 'Hue Shift',
    opacity: 'Opacity',
    pinsTitle: 'Motion Pins',
    noPins: 'Place anchor pins at the root and motion pins at the tips.',
    clearPins: 'Clear Pins',
    hint: 'Drag pins (●), pivot (⊕), or outline vertices directly on canvas.',
    stopTool: 'Done',
  },
  zh: {
    noImageTitle: '请先选择图片或头像框图层',
    noImageSub: '点击智能选区即可一键抠选宝石或翅膀，单独加动效与特效。',
    headerTitle: '智能局部抠选与锚点',
    headerSub: '单图层完整保留 — 智能点选即可轻松完成。',
    smartBtn: '智能选区',
    smartActive: '点击目标...',
    drawBtn: '自由圈选',
    drawingNow: '绘制中...',
    pinBtn: '运动锚点',
    pinningNow: '点击选区...',
    smartTol: '智能容差',
    pinRoleMotion: '运动点',
    pinRoleAnchor: '固定点',
    showGuides: '显示选区与锚点',
    partsList: '已选区域',
    emptyParts: '点击「智能选区」，然后直接单击宝石或翅膀！',
    mirrorSuffix: '镜像',
    mirrorTitle: '一键镜像复制到另一侧',
    flipX: '水平翻转',
    flipY: '垂直翻转',
    mirrorCopy: '镜像复制',
    extractLayer: '提取为独立图层（可用全部特效）',
    hidePart: '隐藏区域',
    showPart: '显示区域',
    deletePart: '删除区域',
    motionMode: '局部动作模式',
    modes: {
      flap: '扇动',
      pulse: '脉冲',
      float: '漂浮',
      sway: '摇摆',
      rotate: '旋转',
      'pin-wave': '锚点形变',
    } as Record<RegionMotionMode, string>,
    amplitude: '运动幅度',
    speed: '速度',
    feather: '边缘羽化',
    phase: '相位偏移',
    reverse: '反向运动',
    keepBase: '保留原图底衬',
    cutHole: '裁切原位置',
    autoPivot: '自动重置支点',
    effectsTitle: '局部特效',
    fxGlow: '发光',
    fxSweep: '扫光',
    fxFlash: '闪光',
    fxSparkle: '星芒',
    fxGlitch: '故障',
    fxTone: '色彩亮度',
    glowStrength: '发光强度',
    glowBlur: '扩散范围',
    sparkleDensity: '星芒数量',
    glitchIntensity: '故障强度',
    brightness: '亮度',
    saturation: '饱和度',
    hueShift: '色相',
    opacity: '透明度',
    pinsTitle: '区域内锚点',
    noPins: '在根部添加固定点，在翼尖添加运动点即可精准驱动。',
    clearPins: '清空锚点',
    hint: '可直接拖动画布上的锚点(●)、支点(⊕)或轮廓节点。',
    stopTool: '完成',
  },
};

export const RegionPartsPanel: React.FC<RegionPartsPanelProps> = ({
  layer,
  locale,
  canvasTool,
  onSetCanvasTool,
  onUpdateLayer,
  onExtractRegionLayer,
}) => {
  const L = LABELS[locale] ?? LABELS.ar;
  const isRtl = locale === 'ar';
  const [showTone, setShowTone] = useState(false);

  if (!layer || layer.type !== 'image') {
    return (
      <Card title={L.headerTitle}>
        <div className="text-center py-5 space-y-1.5">
          <Wand2 className="w-7 h-7 mx-auto text-emerald-400/70" />
          <p className="text-[12px] font-medium text-slate-200">{L.noImageTitle}</p>
          <p className="text-[11px] text-slate-400 leading-relaxed">{L.noImageSub}</p>
        </div>
      </Card>
    );
  }

  const rp: RegionPartsConfig = layer.regionParts ?? createDefaultRegionPartsConfig();
  const activePart: MotionRegionPart | null =
    rp.parts.find((p) => p.id === rp.activePartId) ?? rp.parts[0] ?? null;

  const patchRp = (patch: Partial<RegionPartsConfig>) => {
    onUpdateLayer(layer.id, {
      regionParts: { ...rp, ...patch },
    });
  };

  const patchPart = (partId: string, patch: Partial<MotionRegionPart>) => {
    const nextParts = rp.parts.map((p) => (p.id === partId ? { ...p, ...patch } : p));
    patchRp({ parts: nextParts });
  };

  const patchPartFx = (part: MotionRegionPart, fxPatch: Partial<RegionPartEffects>) => {
    patchPart(part.id, {
      effects: { ...(part.effects ?? {}), ...fxPatch },
    });
  };

  const handleMirrorPart = (part: MotionRegionPart) => {
    const mirrored = mirrorMotionRegionPart(
      part,
      `${part.name} (${L.mirrorSuffix})`,
      rp.parts.length
    );
    patchRp({
      enabled: true,
      parts: [...rp.parts, mirrored],
      activePartId: mirrored.id,
      showGuides: true,
    });
  };

  const handleDeletePart = (partId: string) => {
    const nextParts = rp.parts.filter((p) => p.id !== partId);
    patchRp({
      parts: nextParts,
      activePartId: rp.activePartId === partId ? nextParts[0]?.id ?? null : rp.activePartId,
    });
    if (nextParts.length === 0 && canvasTool === 'region-pin') {
      onSetCanvasTool('select');
    }
  };

  const isSmart = canvasTool === 'region-smart';
  const isDrawing = canvasTool === 'region-draw';
  const isPinning = canvasTool === 'region-pin';

  const modeMeta: Array<{ id: RegionMotionMode; icon: React.ReactNode }> = [
    { id: 'flap', icon: <Wind className="w-3.5 h-3.5" /> },
    { id: 'pulse', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'float', icon: <Move className="w-3.5 h-3.5" /> },
    { id: 'sway', icon: <Waves className="w-3.5 h-3.5" /> },
    { id: 'rotate', icon: <RotateCw className="w-3.5 h-3.5" /> },
    { id: 'pin-wave', icon: <MapPin className="w-3.5 h-3.5" /> },
  ];

  const fx = activePart?.effects ?? {};

  return (
    <div className="space-y-3" dir={isRtl ? 'rtl' : 'ltr'}>
      <Card
        title={L.headerTitle}
        rightSlot={
          <button
            type="button"
            role="switch"
            aria-checked={rp.enabled}
            onClick={() => patchRp({ enabled: !rp.enabled })}
            className={`relative w-8 h-4 rounded-full transition-colors cursor-pointer shrink-0 ${
              rp.enabled ? 'bg-emerald-500' : 'bg-[#2a2e3e]'
            }`}
          >
            <span
              className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${
                rp.enabled ? 'left-[18px]' : 'left-0.5'
              }`}
            />
          </button>
        }
      >
        <p className="text-[11px] text-slate-400 leading-relaxed">{L.headerSub}</p>

        {/* 3 Super-Simple Canvas Tool Buttons */}
        <div className="grid grid-cols-3 gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => {
              if (!rp.enabled) patchRp({ enabled: true, showGuides: true });
              onSetCanvasTool(isSmart ? 'select' : 'region-smart');
            }}
            className={`h-[48px] px-1 rounded-lg border text-[10.5px] font-semibold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              isSmart
                ? 'bg-gradient-to-b from-emerald-500/30 to-teal-500/20 border-emerald-400 text-emerald-100 shadow-[0_0_12px_rgba(34,197,94,0.3)]'
                : 'bg-[#172420] border-emerald-500/50 text-emerald-200 hover:bg-emerald-500/15'
            }`}
          >
            <Wand2 className="w-4 h-4 shrink-0 text-emerald-300" />
            <span className="truncate max-w-full">{isSmart ? L.smartActive : L.smartBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!rp.enabled) patchRp({ enabled: true, showGuides: true });
              onSetCanvasTool(isDrawing ? 'select' : 'region-draw');
            }}
            className={`h-[48px] px-1 rounded-lg border text-[10.5px] font-semibold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              isDrawing
                ? 'bg-sky-500/25 border-sky-400 text-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.28)]'
                : 'bg-[#161e26] border-sky-500/40 text-sky-200 hover:bg-sky-500/15'
            }`}
          >
            <Lasso className="w-4 h-4 shrink-0 text-sky-300" />
            <span className="truncate max-w-full">{isDrawing ? L.drawingNow : L.drawBtn}</span>
          </button>

          <button
            type="button"
            disabled={!activePart}
            onClick={() => {
              if (!activePart) return;
              if (!rp.enabled || !rp.showGuides) patchRp({ enabled: true, showGuides: true });
              onSetCanvasTool(isPinning ? 'select' : 'region-pin');
            }}
            className={`h-[48px] px-1 rounded-lg border text-[10.5px] font-semibold flex flex-col items-center justify-center gap-1 transition-all ${
              !activePart
                ? 'bg-[#181a22] border-[#252836] text-slate-500 cursor-not-allowed'
                : isPinning
                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.28)] cursor-pointer'
                : 'bg-[#172128] border-cyan-500/45 text-cyan-200 hover:bg-cyan-500/15 cursor-pointer'
            }`}
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-full">{isPinning ? L.pinningNow : L.pinBtn}</span>
          </button>
        </div>

        {/* Smart Select Tolerance Slider */}
        {isSmart && (
          <div className="pt-0.5 px-1">
            <StudioSlider
              label={L.smartTol}
              value={rp.smartTolerance ?? 42}
              min={12}
              max={95}
              step={2}
              onChange={(v) => patchRp({ smartTolerance: v })}
            />
          </div>
        )}

        {(isPinning || (activePart && activePart.mode === 'pin-wave')) && (
          <div className="grid grid-cols-2 gap-1.5">
            {(['motion', 'anchor'] as RegionPinRole[]).map((role) => {
              const selected = rp.activePinRole === role;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => patchRp({ activePinRole: role })}
                  className={`h-7 px-2 rounded-md border text-[10.5px] font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    selected
                      ? role === 'motion'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                        : 'bg-amber-500/20 border-amber-400 text-amber-100'
                      : 'bg-[#13151d] border-[#262a38] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {role === 'motion' ? (
                    <span className="w-2 h-2 rounded-full bg-cyan-400" />
                  ) : (
                    <Anchor className="w-3 h-3 text-amber-400" />
                  )}
                  <span>{role === 'motion' ? L.pinRoleMotion : L.pinRoleAnchor}</span>
                </button>
              );
            })}
          </div>
        )}

        {(isSmart || isDrawing || isPinning) && (
          <button
            type="button"
            onClick={() => onSetCanvasTool('select')}
            className="w-full h-7 rounded-md bg-[#232736] hover:bg-[#2c3144] border border-[#363c52] text-[11px] text-slate-200 font-medium cursor-pointer"
          >
            {L.stopTool}
          </button>
        )}

        <MiniToggle
          label={L.showGuides}
          checked={rp.showGuides}
          onChange={(v) => patchRp({ showGuides: v })}
        />
      </Card>

      {/* Selected Parts List */}
      <Card title={`${L.partsList} (${rp.parts.length})`}>
        {rp.parts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-emerald-500/35 bg-emerald-950/15 px-3 py-3 text-[11px] text-slate-300 leading-relaxed text-center">
            {L.emptyParts}
          </div>
        ) : (
          <div className="space-y-1.5">
            {rp.parts.map((part) => {
              const isActive = activePart?.id === part.id;
              return (
                <div
                  key={part.id}
                  onClick={() => patchRp({ activePartId: part.id })}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#1c2334] border-emerald-400/75 text-white'
                      : 'bg-[#12141c] border-[#252938] text-slate-300 hover:bg-[#1b1f2c]'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: part.color }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11.5px] font-medium truncate">{part.name}</div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                      <span>{L.modes[part.mode]}</span>
                      {(part.flipX || part.flipY) && <span className="text-sky-300">• ⇄</span>}
                      {(part.effects?.glowEnabled ||
                        part.effects?.sweepEnabled ||
                        part.effects?.flashEnabled ||
                        part.effects?.sparkleEnabled ||
                        part.effects?.glitchEnabled) && (
                        <span className="text-amber-300">• FX</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    title={L.mirrorTitle}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMirrorPart(part);
                    }}
                    className="p-1 rounded hover:bg-[#2a3146] text-sky-300 cursor-pointer"
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={part.hidden ? L.showPart : L.hidePart}
                    onClick={(e) => {
                      e.stopPropagation();
                      patchPart(part.id, { hidden: !part.hidden });
                    }}
                    className="p-1 rounded hover:bg-[#2a3146] text-slate-300 cursor-pointer"
                  >
                    {part.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    title={L.deletePart}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeletePart(part.id);
                    }}
                    className="p-1 rounded hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Active Part Controls */}
      {activePart && (
        <>
          {/* Flip & Mirror Actions + Optional Extract Layer */}
          <Card title={L.motionMode}>
            <div className="grid grid-cols-3 gap-1.5 pb-1">
              <button
                type="button"
                onClick={() => patchPart(activePart.id, { flipX: !activePart.flipX })}
                className={`h-8 px-1.5 rounded-lg border text-[10.5px] font-medium flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  activePart.flipX
                    ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                    : 'bg-[#12141c] border-[#252938] text-slate-300 hover:bg-[#1c202e]'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{L.flipX}</span>
              </button>
              <button
                type="button"
                onClick={() => patchPart(activePart.id, { flipY: !activePart.flipY })}
                className={`h-8 px-1.5 rounded-lg border text-[10.5px] font-medium flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  activePart.flipY
                    ? 'bg-violet-500/25 border-violet-400 text-violet-100'
                    : 'bg-[#12141c] border-[#252938] text-slate-300 hover:bg-[#1c202e]'
                }`}
              >
                <FlipVertical2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{L.flipY}</span>
              </button>
              <button
                type="button"
                onClick={() => handleMirrorPart(activePart)}
                className="h-8 px-1.5 rounded-lg border bg-[#142029] border-sky-500/45 text-sky-200 hover:bg-sky-500/20 text-[10.5px] font-medium flex items-center justify-center gap-1 transition-all cursor-pointer"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{L.mirrorCopy}</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {modeMeta.map((m) => {
                const active = activePart.mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      patchPart(activePart.id, {
                        mode: m.id,
                        pivot: autoComputePartPivot(activePart.points, m.id),
                      })
                    }
                    className={`h-[42px] rounded-lg border flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                        : 'bg-[#12141c] border-[#252938] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m.icon}
                    <span className="truncate max-w-full px-1">{L.modes[m.id]}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5 pt-1">
              <StudioSlider
                label={L.amplitude}
                value={activePart.amplitude}
                min={0}
                max={40}
                step={1}
                onChange={(v) => patchPart(activePart.id, { amplitude: v })}
              />
              <StudioSlider
                label={L.speed}
                value={activePart.speed}
                min={0.2}
                max={3.0}
                step={0.1}
                suffix="×"
                onChange={(v) => patchPart(activePart.id, { speed: v })}
              />
              <StudioSlider
                label={L.feather}
                value={activePart.featherPx}
                min={0}
                max={16}
                step={0.5}
                suffix="px"
                onChange={(v) => patchPart(activePart.id, { featherPx: v })}
              />
              <StudioSlider
                label={L.phase}
                value={activePart.phase}
                min={0}
                max={360}
                step={15}
                suffix="°"
                onChange={(v) => patchPart(activePart.id, { phase: v })}
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-[#222634]">
              <MiniToggle
                label={L.reverse}
                checked={activePart.reverse}
                onChange={(v) => patchPart(activePart.id, { reverse: v })}
              />
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    patchPart(activePart.id, { keepIntactBase: true, cutSourceHole: false })
                  }
                  className={`py-1.5 px-2 rounded-lg border text-[10.5px] font-medium transition-all cursor-pointer text-center ${
                    !activePart.cutSourceHole
                      ? 'bg-emerald-500/18 border-emerald-400/75 text-emerald-100'
                      : 'bg-[#12141c] border-[#252938] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {L.keepBase}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    patchPart(activePart.id, { keepIntactBase: false, cutSourceHole: true })
                  }
                  className={`py-1.5 px-2 rounded-lg border text-[10.5px] font-medium flex items-center justify-center gap-1 transition-all cursor-pointer ${
                    activePart.cutSourceHole
                      ? 'bg-amber-500/18 border-amber-400/75 text-amber-100'
                      : 'bg-[#12141c] border-[#252938] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Scissors className="w-3 h-3 shrink-0" />
                  <span className="truncate">{L.cutHole}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  patchPart(activePart.id, {
                    pivot: autoComputePartPivot(activePart.points, activePart.mode),
                  })
                }
                className="w-full h-7 rounded-md bg-[#1d2230] hover:bg-[#262d40] border border-[#2f364c] text-[10.5px] text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Crosshair className="w-3 h-3 text-amber-300" />
                <span>{L.autoPivot}</span>
              </button>

              {onExtractRegionLayer && (
                <button
                  type="button"
                  onClick={() => onExtractRegionLayer(layer, activePart)}
                  className="w-full h-8 rounded-lg bg-gradient-to-r from-[#1f2937] to-[#222845] hover:from-[#293548] hover:to-[#2c345a] border border-indigo-400/50 text-[10.5px] font-semibold text-indigo-100 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                  <span className="truncate">{L.extractLayer}</span>
                </button>
              )}
            </div>
          </Card>

          {/* Direct Per-Part Visual Effects Card */}
          <Card title={L.effectsTitle}>
            <div className="grid grid-cols-5 gap-1">
              <button
                type="button"
                onClick={() =>
                  patchPartFx(activePart, {
                    glowEnabled: !fx.glowEnabled,
                    glowColor: fx.glowColor ?? '#facc15',
                    glowStrength: fx.glowStrength ?? 70,
                    glowBlur: fx.glowBlur ?? 18,
                  })
                }
                className={`py-1.5 rounded-lg border text-[10px] font-medium flex flex-col items-center gap-0.5 cursor-pointer transition-all ${
                  fx.glowEnabled
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                    : 'bg-[#12141c] border-[#252938] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span className="truncate max-w-full px-0.5">{L.fxGlow}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  patchPartFx(activePart, {
                    sweepEnabled: !fx.sweepEnabled,
                    sweepColor: fx.sweepColor ?? '#fff4c4',
                    sweepSpeed: fx.sweepSpeed ?? 1,
                  })
                }
                className={`py-1.5 rounded-lg border text-[10px] font-medium flex flex-col items-center gap-0.5 cursor-pointer transition-all ${
                  fx.sweepEnabled
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                    : 'bg-[#12141c] border-[#252938] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span className="truncate max-w-full px-0.5">{L.fxSweep}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  patchPartFx(activePart, {
                    flashEnabled: !fx.flashEnabled,
                    flashColor: fx.flashColor ?? '#ffffff',
                    flashSpeed: fx.flashSpeed ?? 2,
                  })
                }
                className={`py-1.5 rounded-lg border text-[10px] font-medium flex flex-col items-center gap-0.5 cursor-pointer transition-all ${
                  fx.flashEnabled
                    ? 'bg-violet-500/25 border-violet-400 text-violet-100'
                    : 'bg-[#12141c] border-[#252938] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span className="truncate max-w-full px-0.5">{L.fxFlash}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  patchPartFx(activePart, {
                    sparkleEnabled: !fx.sparkleEnabled,
                    sparkleColor: fx.sparkleColor ?? '#fff7cc',
                    sparkleDensity: fx.sparkleDensity ?? 6,
                  })
                }
                className={`py-1.5 rounded-lg border text-[10px] font-medium flex flex-col items-center gap-0.5 cursor-pointer transition-all ${
                  fx.sparkleEnabled
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                    : 'bg-[#12141c] border-[#252938] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="truncate max-w-full px-0.5">{L.fxSparkle}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  patchPartFx(activePart, {
                    glitchEnabled: !fx.glitchEnabled,
                    glitchIntensity: fx.glitchIntensity ?? 50,
                  })
                }
                className={`py-1.5 rounded-lg border text-[10px] font-medium flex flex-col items-center gap-0.5 cursor-pointer transition-all ${
                  fx.glitchEnabled
                    ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                    : 'bg-[#12141c] border-[#252938] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Waves className="w-3.5 h-3.5" />
                <span className="truncate max-w-full px-0.5">{L.fxGlitch}</span>
              </button>
            </div>

            {fx.glowEnabled && (
              <div className="space-y-2 pt-1.5 border-t border-[#222634]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-300">{L.fxGlow}</span>
                  <input
                    type="color"
                    value={fx.glowColor ?? '#facc15'}
                    onChange={(e) => patchPartFx(activePart, { glowColor: e.target.value })}
                    className="w-7 h-5 rounded border border-[#30364a] bg-transparent cursor-pointer"
                  />
                </div>
                <StudioSlider
                  label={L.glowStrength}
                  value={fx.glowStrength ?? 70}
                  min={10}
                  max={100}
                  step={5}
                  suffix="%"
                  onChange={(v) => patchPartFx(activePart, { glowStrength: v })}
                />
                <StudioSlider
                  label={L.glowBlur}
                  value={fx.glowBlur ?? 18}
                  min={4}
                  max={36}
                  step={2}
                  suffix="px"
                  onChange={(v) => patchPartFx(activePart, { glowBlur: v })}
                />
              </div>
            )}

            {fx.sweepEnabled && (
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#222634]">
                <span className="text-[11px] text-slate-300">{L.fxSweep}</span>
                <input
                  type="color"
                  value={fx.sweepColor ?? '#fff4c4'}
                  onChange={(e) => patchPartFx(activePart, { sweepColor: e.target.value })}
                  className="w-7 h-5 rounded border border-[#30364a] bg-transparent cursor-pointer"
                />
              </div>
            )}

            {fx.sparkleEnabled && (
              <div className="space-y-2 pt-1.5 border-t border-[#222634]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-300">{L.fxSparkle}</span>
                  <input
                    type="color"
                    value={fx.sparkleColor ?? '#fff7cc'}
                    onChange={(e) => patchPartFx(activePart, { sparkleColor: e.target.value })}
                    className="w-7 h-5 rounded border border-[#30364a] bg-transparent cursor-pointer"
                  />
                </div>
                <StudioSlider
                  label={L.sparkleDensity}
                  value={fx.sparkleDensity ?? 6}
                  min={2}
                  max={12}
                  step={1}
                  onChange={(v) => patchPartFx(activePart, { sparkleDensity: v })}
                />
              </div>
            )}

            {fx.glitchEnabled && (
              <div className="pt-1.5 border-t border-[#222634]">
                <StudioSlider
                  label={L.glitchIntensity}
                  value={fx.glitchIntensity ?? 50}
                  min={10}
                  max={100}
                  step={5}
                  suffix="%"
                  onChange={(v) => patchPartFx(activePart, { glitchIntensity: v })}
                />
              </div>
            )}

            {/* Collapsible Color / Tone adjustment */}
            <button
              type="button"
              onClick={() => setShowTone((v) => !v)}
              className="w-full pt-1.5 border-t border-[#222634] flex items-center justify-between text-[11px] text-slate-300 hover:text-white cursor-pointer"
            >
              <span>{L.fxTone}</span>
              {showTone ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showTone && (
              <div className="space-y-2 pt-1">
                <StudioSlider
                  label={L.brightness}
                  value={fx.brightness ?? 100}
                  min={50}
                  max={200}
                  step={5}
                  suffix="%"
                  onChange={(v) => patchPartFx(activePart, { brightness: v })}
                />
                <StudioSlider
                  label={L.saturation}
                  value={fx.saturation ?? 100}
                  min={0}
                  max={200}
                  step={5}
                  suffix="%"
                  onChange={(v) => patchPartFx(activePart, { saturation: v })}
                />
                <StudioSlider
                  label={L.hueShift}
                  value={fx.hueShift ?? 0}
                  min={-180}
                  max={180}
                  step={5}
                  suffix="°"
                  onChange={(v) => patchPartFx(activePart, { hueShift: v })}
                />
                <StudioSlider
                  label={L.opacity}
                  value={Math.round((fx.opacity ?? 1) * 100)}
                  min={10}
                  max={100}
                  step={5}
                  suffix="%"
                  onChange={(v) => patchPartFx(activePart, { opacity: v / 100 })}
                />
              </div>
            )}
          </Card>

          <Card
            title={`${L.pinsTitle} (${activePart.pins.length})`}
            rightSlot={
              activePart.pins.length > 0 ? (
                <button
                  type="button"
                  onClick={() => patchPart(activePart.id, { pins: [] })}
                  className="text-[10px] text-rose-400 hover:text-rose-300 cursor-pointer"
                >
                  {L.clearPins}
                </button>
              ) : null
            }
          >
            {activePart.pins.length === 0 ? (
              <p className="text-[11px] text-slate-400 leading-relaxed">{L.noPins}</p>
            ) : (
              <div className="space-y-1">
                {activePart.pins.map((pin, idx) => (
                  <div
                    key={pin.id}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md bg-[#12141c] border border-[#242836]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const nextRole: RegionPinRole = pin.role === 'anchor' ? 'motion' : 'anchor';
                        patchPart(activePart.id, {
                          pins: activePart.pins.map((p) =>
                            p.id === pin.id
                              ? { ...p, role: nextRole, radius: nextRole === 'anchor' ? 0.14 : 0.28 }
                              : p
                          ),
                        });
                      }}
                      className="flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer"
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          pin.role === 'anchor' ? 'bg-amber-400' : 'bg-cyan-400'
                        }`}
                      />
                      <span>
                        #{idx + 1} {pin.role === 'anchor' ? L.pinRoleAnchor : L.pinRoleMotion}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        patchPart(activePart.id, {
                          pins: activePart.pins.filter((p) => p.id !== pin.id),
                        })
                      }
                      className="p-0.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <p className="text-[10px] text-emerald-300/80 pt-1 leading-snug">{L.hint}</p>
          </Card>
        </>
      )}
    </div>
  );
};
