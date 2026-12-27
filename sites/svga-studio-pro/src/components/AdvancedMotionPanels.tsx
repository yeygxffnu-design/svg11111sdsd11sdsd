import React from 'react';
import {
  Bone,
  GitBranch,
  Paintbrush,
  RotateCcw,
  Trash2,
  Eye,
  EyeOff,
  Wind,
  Shield,
  Plus,
  Zap,
  Shuffle,
  Check,
} from 'lucide-react';
import type {
  CanvasToolMode,
  EditorLayer,
  HairFlowConfig,
  HairFlowPath,
  LightningChannel,
  LightningConfig,
  Locale,
  SkeletonBranch,
  SkeletonConfig,
  SkeletonMotionPreset,
  SkeletonTemplate,
} from '../types/svga';
import {
  buildSkeletonTemplate,
  computeDefaultBranchWeightPolygon,
} from '../engine/meshDeformEngine';
import { createDefaultHairFlow, createDefaultSkeleton } from '../utils/math';
import { StudioSlider, StudioToggleBtn } from './StudioControls';

interface SkeletonInspectorProps {
  locale: Locale;
  layer: EditorLayer;
  canvasTool: CanvasToolMode;
  onSetCanvasTool: (tool: CanvasToolMode) => void;
  onUpdateLayer: (id: string, patch: Partial<EditorLayer>) => void;
}

const SKELETON_PRESETS: Array<{
  id: SkeletonMotionPreset;
  ar: string;
  zh: string;
  en: string;
}> = [
  { id: 'still', ar: 'ساكن', zh: '静止', en: 'Still' },
  { id: 'sway', ar: 'تأرجح', zh: '摆动', en: 'Sway' },
  { id: 'bend', ar: 'انحناء', zh: '弯曲', en: 'Bend' },
  { id: 'grip', ar: 'قبض / مخالب', zh: '抓握', en: 'Grip/Claw' },
  { id: 'wave', ar: 'تلويح', zh: '波浪', en: 'Wave' },
  { id: 'breathe', ar: 'تنفس', zh: '呼吸', en: 'Breathe' },
  { id: 'pulse', ar: 'نبض', zh: '脉冲', en: 'Pulse' },
  { id: 'bounce', ar: 'مرونة', zh: '弹跳', en: 'Bounce' },
  { id: 'custom', ar: 'مخصص', zh: '自定义', en: 'Custom' },
];

export const SkeletonInspectorPanel: React.FC<SkeletonInspectorProps> = ({
  locale,
  layer,
  canvasTool,
  onSetCanvasTool,
  onUpdateLayer,
}) => {
  const skel: SkeletonConfig = layer.skeleton ?? createDefaultSkeleton();
  const activeBranch: SkeletonBranch | undefined =
    skel.branches.find((b) => b.id === skel.activeBranchId) ?? skel.branches[0];

  const L = (ar: string, zh: string, en: string) =>
    locale === 'ar' ? ar : locale === 'en' ? en : zh;

  const patchSkel = (patch: Partial<SkeletonConfig>) => {
    onUpdateLayer(layer.id, { skeleton: { ...skel, ...patch } });
  };

  const patchActiveBranch = (patch: Partial<SkeletonBranch>, applyAll = false) => {
    if (!activeBranch && !applyAll) return;
    const nextBranches = skel.branches.map((b) =>
      applyAll || b.id === activeBranch?.id ? { ...b, ...patch } : b
    );
    patchSkel({ branches: nextBranches, enabled: true });
  };

  const applyTemplate = (template: SkeletonTemplate) => {
    if (template === 'custom') {
      patchSkel({
        template: 'custom',
        showBones: true,
        enabled: skel.joints.length >= 2,
      });
      onSetCanvasTool('skeleton-draw');
      return;
    }
    const built = buildSkeletonTemplate(template);
    patchSkel({
      enabled: true,
      template,
      joints: built.joints,
      branches: built.branches,
      activeBranchId: built.activeBranchId,
      activeJointId: built.activeJointId,
      showBones: true,
      showWeights: false,
    });
    onSetCanvasTool('select');
  };

  const handleDeleteBranch = (branchId: string) => {
    const nextJoints = skel.joints.filter((j) => j.branchId !== branchId);
    const nextBranches = skel.branches.filter((b) => b.id !== branchId);
    patchSkel({
      joints: nextJoints,
      branches: nextBranches,
      activeBranchId: nextBranches[0]?.id ?? null,
      activeJointId: nextJoints[nextJoints.length - 1]?.id ?? null,
      enabled: nextJoints.length >= 2 ? skel.enabled : false,
    });
  };

  const handleResetWeightPolygon = () => {
    if (!activeBranch) return;
    const fresh = computeDefaultBranchWeightPolygon(activeBranch.id, skel.joints);
    patchActiveBranch({ weightPolygon: fresh, customWeightEdited: false });
  };

  return (
    <div className="space-y-3.5">
      {/* Header & Enable Toggle */}
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold text-slate-100 flex items-center gap-1.5">
          <Bone className="w-3.5 h-3.5 text-sky-400" />
          <span>{L('التحريك العظمي 2D', '2D 骨骼动画', '2D Skeletal Rig')}</span>
        </span>
        <button
          type="button"
          onClick={() => patchSkel({ enabled: !skel.enabled })}
          className={`h-7 px-2.5 rounded text-[11px] font-medium cursor-pointer transition-colors ${
            skel.enabled
              ? 'bg-emerald-600/80 hover:bg-emerald-500 text-white'
              : 'bg-[#252938] hover:bg-[#32374a] text-slate-300'
          }`}
        >
          {skel.enabled ? L('مفعّل', '已启用', 'Enabled') : L('تفعيل', '启用骨骼', 'Enable')}
        </button>
      </div>

      {/* Skeleton Templates: Custom / Character / Hand-Claw */}
      <div className="space-y-1.5">
        <span className="text-[11px] text-slate-400">
          {L('قالب الهيكل العظمي', '骨骼预设模板', 'Skeleton Template')}
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              ['custom', L('مخصص', '自定义', 'Custom')],
              ['character', L('شخصية', '人物', 'Character')],
              ['hand', L('يد / مخلب', '手部/爪', 'Hand/Claw')],
            ] as Array<[SkeletonTemplate, string]>
          ).map(([tpl, label]) => (
            <StudioToggleBtn
              key={tpl}
              label={label}
              active={skel.template === tpl && (tpl !== 'custom' || skel.joints.length > 0)}
              onClick={() => applyTemplate(tpl)}
            />
          ))}
        </div>
      </div>

      {/* Drawing Actions: Draw Spine, Separate Chain, Add Branch, Show/Hide, Clear */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="skeleton-draw-btn"
            onClick={() => {
              if (canvasTool === 'skeleton-draw') {
                onSetCanvasTool('select');
              } else {
                patchSkel({ showBones: true });
                onSetCanvasTool('skeleton-draw');
              }
            }}
            className={`h-8 px-2.5 rounded-md text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              canvasTool === 'skeleton-draw'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-[#1f2436] hover:bg-[#2a314a] border border-[#323a55] text-slate-100'
            }`}
          >
            <Bone className="w-3.5 h-3.5 shrink-0" />
            <span>
              {canvasTool === 'skeleton-draw'
                ? L('إنهاء الرسم', '完成绘制', 'Done')
                : L('رسم الهيكل', '绘制骨干', 'Draw Spine')}
            </span>
          </button>

          <button
            type="button"
            data-testid="skeleton-new-chain-btn"
            disabled={skel.joints.length === 0}
            onClick={() => {
              if (canvasTool === 'skeleton-new-chain') {
                onSetCanvasTool('select');
              } else {
                patchSkel({ showBones: true });
                onSetCanvasTool('skeleton-new-chain');
              }
            }}
            className={`h-8 px-2.5 rounded-md text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40 ${
              canvasTool === 'skeleton-new-chain'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'bg-[#211d36] hover:bg-[#2d264a] border border-violet-500/40 text-violet-100'
            }`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>{L('سلسلة منفصلة', '独立新链', 'Separate Chain')}</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            disabled={skel.joints.length === 0}
            onClick={() => {
              if (canvasTool === 'skeleton-branch') {
                onSetCanvasTool('select');
              } else {
                patchSkel({ showBones: true });
                onSetCanvasTool('skeleton-branch');
              }
            }}
            className={`h-7 px-2 rounded text-[10.5px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors disabled:opacity-40 ${
              canvasTool === 'skeleton-branch'
                ? 'bg-indigo-600 text-white'
                : 'bg-[#181b25] hover:bg-[#232736] border border-[#282d3f] text-slate-300'
            }`}
          >
            <GitBranch className="w-3 h-3 shrink-0" />
            <span>{L('إضافة فرع', '添加分支', 'Branch')}</span>
          </button>
          <button
            type="button"
            onClick={() => patchSkel({ showBones: !skel.showBones })}
            className="flex-1 h-7 px-2 rounded bg-[#181b25] hover:bg-[#232736] border border-[#282d3f] text-[10.5px] text-slate-300 flex items-center justify-center gap-1 cursor-pointer"
          >
            {skel.showBones ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            <span>{skel.showBones ? L('إخفاء العظام', '隐藏骨骼', 'Hide') : L('إظهار العظام', '显示骨骼', 'Show')}</span>
          </button>
          <button
            type="button"
            disabled={skel.joints.length === 0}
            onClick={() => {
              onSetCanvasTool('select');
              patchSkel({
                enabled: false,
                joints: [],
                branches: [],
                activeBranchId: null,
                activeJointId: null,
                showWeights: false,
              });
            }}
            className="h-7 px-2.5 rounded bg-[#27191d] hover:bg-[#3a1f26] border border-red-900/40 text-[10.5px] text-red-200 flex items-center gap-1 cursor-pointer disabled:opacity-35"
          >
            <Trash2 className="w-3 h-3" />
            <span>{L('مسح', '清空', 'Clear')}</span>
          </button>
        </div>
      </div>

      {/* Independent Chains / Branches List */}
      {skel.branches.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-[#1f222d]">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">
              {L('سلاسل وفروع الهيكل', '骨骼链 / 分支', 'Chains & Branches')} ({skel.branches.length})
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              {skel.joints.length} {L('مفصل', '节点', 'joints')}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {skel.branches.map((br, idx) => {
              const chainColors = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#2dd4bf'];
              const dotColor = chainColors[idx % chainColors.length];
              const isSelected = br.id === activeBranch?.id;
              const lastBranchJoint = [...skel.joints].reverse().find((j) => j.branchId === br.id);
              return (
                <div
                  key={br.id}
                  className={`flex items-center rounded-md border text-[11px] overflow-hidden ${
                    isSelected
                      ? 'bg-[#1d2742] border-sky-500 text-white'
                      : 'bg-[#171a24] border-[#272c3d] text-slate-300 hover:border-[#3b425c]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      patchSkel({
                        activeBranchId: br.id,
                        activeJointId: lastBranchJoint?.id ?? skel.activeJointId,
                      })
                    }
                    className="px-2 py-1 flex items-center gap-1.5 cursor-pointer"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: dotColor }}
                    />
                    <span>
                      {br.id === 'main' ? L('سلسلة 1', '骨骼链 1', 'Chain 1') : br.name}
                    </span>
                  </button>
                  {skel.branches.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteBranch(br.id)}
                      aria-label={`Delete ${br.name}`}
                      className="px-1.5 py-1 text-slate-400 hover:text-red-300 hover:bg-red-950/50 cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Red Weight Range Editing Section (matching video 0:18 - 0:29) */}
      {activeBranch && (
        <div className="rounded-lg bg-[#161822] border border-[#282d3f] p-2.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-medium text-rose-200 flex items-center gap-1.5">
              <Paintbrush className="w-3.5 h-3.5 text-rose-400" />
              <span>{L('نطاق الوزن (الأحمر)', '权重范围（红色遮罩）', 'Weight Range')}</span>
            </span>
            <button
              type="button"
              onClick={() => patchSkel({ showWeights: !skel.showWeights })}
              className={`h-6 px-2 rounded text-[10.5px] font-medium cursor-pointer transition-colors ${
                skel.showWeights || canvasTool === 'skeleton-weight'
                  ? 'bg-rose-600/80 text-white'
                  : 'bg-[#222636] text-slate-300 hover:text-white'
              }`}
            >
              {skel.showWeights || canvasTool === 'skeleton-weight'
                ? L('ظاهر', '显示中', 'Visible')
                : L('معاينة', '预览红区', 'Preview')}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="skeleton-weight-edit-btn"
              onClick={() => {
                if (canvasTool === 'skeleton-weight') {
                  onSetCanvasTool('select');
                } else {
                  patchSkel({ showWeights: true, showBones: true });
                  onSetCanvasTool('skeleton-weight');
                }
              }}
              className={`h-7 px-2 rounded text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                canvasTool === 'skeleton-weight'
                  ? 'bg-cyan-600 text-white'
                  : 'bg-[#23283b] hover:bg-[#2f3650] text-cyan-200 border border-cyan-500/30'
              }`}
            >
              {canvasTool === 'skeleton-weight' ? (
                <Check className="w-3 h-3" />
              ) : (
                <Paintbrush className="w-3 h-3" />
              )}
              <span>
                {canvasTool === 'skeleton-weight'
                  ? L('حفظ النطاق', '完成编辑', 'Done')
                  : L('تعديل النطاق', '编辑权重范围', 'Edit Range')}
              </span>
            </button>
            <button
              type="button"
              onClick={handleResetWeightPolygon}
              className="h-7 px-2 rounded bg-[#1d202c] hover:bg-[#282d3e] border border-[#2c3144] text-[11px] text-slate-300 flex items-center justify-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{L('إعادة ضبط', '重置范围', 'Reset')}</span>
            </button>
          </div>

          <StudioSlider
            label={L('تنعيم الحواف', '边缘羽化', 'Edge Feather')}
            value={activeBranch.featherPx}
            min={2}
            max={30}
            suffix="PX"
            onChange={(v) => patchActiveBranch({ featherPx: Math.round(v) })}
          />
        </div>
      )}

      {/* Motion Presets & Sliders for Active Branch */}
      {activeBranch && (
        <div className="space-y-3 pt-1 border-t border-[#1f222d]">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-medium text-slate-200">
              {L('نمط الحركة', '动作预设', 'Motion Preset')}
            </span>
            {skel.branches.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  patchActiveBranch(
                    {
                      motionPreset: activeBranch.motionPreset,
                      amplitude: activeBranch.amplitude,
                      speed: activeBranch.speed,
                    },
                    true
                  )
                }
                className="text-[10px] text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                {L('تطبيق على الكل', '应用到全部分支', 'Apply to All')}
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {SKELETON_PRESETS.map((p) => (
              <StudioToggleBtn
                key={p.id}
                label={L(p.ar, p.zh, p.en)}
                active={activeBranch.motionPreset === p.id}
                onClick={() => patchActiveBranch({ motionPreset: p.id })}
              />
            ))}
          </div>

          <div className="space-y-2.5 pt-1">
            <StudioSlider
              label={L('مدى الحركة', '动作幅度', 'Amplitude')}
              value={activeBranch.amplitude}
              min={0}
              max={200}
              suffix="%"
              onChange={(v) => patchActiveBranch({ amplitude: Math.round(v) })}
            />
            <div className="grid grid-cols-2 gap-3">
              <StudioSlider
                label={L('السرعة', '速度', 'Speed')}
                value={activeBranch.speed}
                min={0.2}
                max={4.0}
                step={0.1}
                format={(v) => `${v.toFixed(1)}X`}
                onChange={(v) => patchActiveBranch({ speed: v })}
              />
              <StudioSlider
                label={L('فرق الطور', '相位偏移', 'Phase')}
                value={activeBranch.phase}
                min={0}
                max={360}
                suffix="°"
                onChange={(v) => patchActiveBranch({ phase: Math.round(v) })}
              />
            </div>
            <StudioSlider
              label={L('دقة الشبكة', '网格细分', 'Mesh Density')}
              value={skel.meshDensity}
              min={12}
              max={36}
              onChange={(v) => patchSkel({ meshDensity: Math.round(v) })}
            />
          </div>
        </div>
      )}
    </div>
  );
};

interface HairFlowInspectorProps {
  locale: Locale;
  layer: EditorLayer;
  canvasTool: CanvasToolMode;
  onSetCanvasTool: (tool: CanvasToolMode) => void;
  onStartNewHairPath: () => void;
  onUpdateLayer: (id: string, patch: Partial<EditorLayer>) => void;
}

export const HairFlowInspectorPanel: React.FC<HairFlowInspectorProps> = ({
  locale,
  layer,
  canvasTool,
  onSetCanvasTool,
  onStartNewHairPath,
  onUpdateLayer,
}) => {
  const hair: HairFlowConfig = layer.displacement.hairFlow ?? createDefaultHairFlow();
  const activePath: HairFlowPath | undefined =
    hair.paths.find((p) => p.id === hair.activePathId) ?? hair.paths[0];

  const L = (ar: string, zh: string, en: string) =>
    locale === 'ar' ? ar : locale === 'en' ? en : zh;

  const patchHair = (patch: Partial<HairFlowConfig>) => {
    onUpdateLayer(layer.id, {
      displacement: {
        ...layer.displacement,
        mode: 'hair',
        hairFlow: { ...hair, ...patch },
      },
    });
  };

  const patchActivePath = (patch: Partial<HairFlowPath>, applyAll = false) => {
    if (!activePath && !applyAll) return;
    const nextPaths = hair.paths.map((p) =>
      applyAll || p.id === activePath?.id ? { ...p, ...patch } : p
    );
    patchHair({ paths: nextPaths, enabled: true });
  };

  const handleDeletePath = (pathId: string) => {
    const nextPaths = hair.paths.filter((p) => p.id !== pathId);
    patchHair({
      paths: nextPaths,
      activePathId: nextPaths[0]?.id ?? null,
      enabled: nextPaths.length > 0 ? hair.enabled : false,
    });
  };

  return (
    <div className="space-y-3.5">
      {/* Enable Hair Flow Header */}
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold text-slate-100 flex items-center gap-1.5">
          <Wind className="w-3.5 h-3.5 text-fuchsia-400" />
          <span>{L('انسياب الشعر والفرو', '毛发飘动', 'Hair / Fur Flow')}</span>
        </span>
        <button
          type="button"
          onClick={() => patchHair({ enabled: !hair.enabled })}
          className={`h-7 px-2.5 rounded text-[11px] font-medium cursor-pointer transition-colors ${
            hair.enabled
              ? 'bg-emerald-600/80 hover:bg-emerald-500 text-white'
              : 'bg-[#252938] hover:bg-[#32374a] text-slate-300'
          }`}
        >
          {hair.enabled ? L('مفعّل', '已启用', 'Enabled') : L('تفعيل', '启用', 'Enable')}
        </button>
      </div>

      {/* Static Freeze Mask (静止蒙版) */}
      <div className="rounded-lg bg-[#161924] border border-cyan-500/25 p-2.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-medium text-cyan-200 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-cyan-400" />
            <span>{L('قناع التثبيت (منطقة ثابتة)', '静止蒙版（锁定区域）', 'Static Freeze Mask')}</span>
          </span>
          <button
            type="button"
            onClick={() => patchHair({ staticMaskEnabled: !hair.staticMaskEnabled })}
            className={`h-6 px-2 rounded text-[10.5px] font-medium cursor-pointer ${
              hair.staticMaskEnabled
                ? 'bg-cyan-600 text-white'
                : 'bg-[#222636] text-slate-400 hover:text-white'
            }`}
          >
            {hair.staticMaskEnabled ? L('مفعّل', '开', 'ON') : L('معطّل', '关', 'OFF')}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="hair-mask-draw-btn"
            onClick={() => {
              if (canvasTool === 'hair-mask') {
                onSetCanvasTool('select');
              } else {
                patchHair({ staticMaskEnabled: true, showGuides: true });
                onSetCanvasTool('hair-mask');
              }
            }}
            className={`h-7 px-2 rounded text-[11px] font-medium cursor-pointer transition-colors ${
              canvasTool === 'hair-mask'
                ? 'bg-cyan-600 text-white'
                : 'bg-[#1f2636] hover:bg-[#2a3348] text-cyan-200 border border-cyan-500/35'
            }`}
          >
            {canvasTool === 'hair-mask'
              ? L('إنهاء القناع', '完成蒙版', 'Finish Mask')
              : L('رسم منطقة ثابتة', '绘制静止区', 'Draw Freeze Area')}
          </button>
          <button
            type="button"
            disabled={hair.staticMaskPoints.length === 0}
            onClick={() => {
              if (canvasTool === 'hair-mask') onSetCanvasTool('select');
              patchHair({ staticMaskPoints: [], staticMaskEnabled: false });
            }}
            className="h-7 px-2 rounded bg-[#1d202c] hover:bg-[#2a222b] border border-[#2d3245] text-[11px] text-slate-300 cursor-pointer disabled:opacity-35"
          >
            {L('مسح القناع', '清除蒙版', 'Clear Mask')} ({hair.staticMaskPoints.length})
          </button>
        </div>

        <StudioSlider
          label={L('تنعيم حافة القناع', '蒙版羽化', 'Mask Feather')}
          value={hair.softness}
          min={2}
          max={30}
          suffix="PX"
          onChange={(v) => patchHair({ softness: Math.round(v) })}
        />
      </div>

      {/* Hair Flow Curves (毛发路径) */}
      <div className="space-y-2.5 pt-1 border-t border-[#1f222d]">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-medium text-fuchsia-200">
            {L('مسارات انسياب الشعر', '毛发流动路径', 'Hair Flow Paths')} ({hair.paths.length})
          </span>
          <button
            type="button"
            onClick={() => patchHair({ showGuides: !hair.showGuides })}
            className="text-[10.5px] text-slate-400 hover:text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            {hair.showGuides ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            <span>{hair.showGuides ? L('إخفاء', '隐藏', 'Hide') : L('إظهار', '显示', 'Show')}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="hair-path-draw-btn"
            onClick={() => {
              if (canvasTool === 'hair-path') {
                onSetCanvasTool('select');
              } else {
                onStartNewHairPath();
              }
            }}
            className={`h-8 px-2.5 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
              canvasTool === 'hair-path'
                ? 'bg-fuchsia-600 text-white'
                : 'bg-[#261a36] hover:bg-[#34234a] border border-fuchsia-500/40 text-fuchsia-100'
            }`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>
              {canvasTool === 'hair-path'
                ? L('إنهاء المسار', '完成路径', 'Finish Path')
                : L('رسم مسار شعر', '绘制毛发路径', 'Draw Hair Path')}
            </span>
          </button>
          <button
            type="button"
            disabled={hair.paths.length === 0}
            onClick={() => {
              if (canvasTool === 'hair-path') onSetCanvasTool('select');
              patchHair({ paths: [], activePathId: null, enabled: false });
            }}
            className="h-8 px-2.5 rounded-md bg-[#27191d] hover:bg-[#3a1f26] border border-red-900/40 text-[11px] text-red-200 cursor-pointer disabled:opacity-35"
          >
            {L('مسح المسارات', '清空路径', 'Clear Paths')}
          </button>
        </div>

        {/* Path selector pills */}
        {hair.paths.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {hair.paths.map((p) => {
              const isSelected = p.id === activePath?.id;
              return (
                <div
                  key={p.id}
                  className={`flex items-center rounded-md border text-[11px] overflow-hidden ${
                    isSelected
                      ? 'bg-[#2c193d] border-fuchsia-500 text-white'
                      : 'bg-[#171a24] border-[#272c3d] text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => patchHair({ activePathId: p.id })}
                    className="px-2 py-1 cursor-pointer"
                  >
                    {p.name} ({p.points.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePath(p.id)}
                    className="px-1.5 py-1 text-slate-400 hover:text-red-300 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Active Path Sliders */}
        {activePath && (
          <div className="space-y-2.5 pt-1">
            <div className="grid grid-cols-2 gap-3">
              <StudioSlider
                label={L('مدى التموج', '飘动幅度', 'Amplitude')}
                value={activePath.amplitude}
                min={1}
                max={28}
                step={0.5}
                suffix="PX"
                onChange={(v) => patchActivePath({ amplitude: v })}
              />
              <StudioSlider
                label={L('السرعة', '流动速度', 'Speed')}
                value={activePath.speed}
                min={0.2}
                max={4.0}
                step={0.1}
                format={(v) => `${v.toFixed(1)}X`}
                onChange={(v) => patchActivePath({ speed: v })}
              />
              <StudioSlider
                label={L('طول الموجة', '波长', 'Wavelength')}
                value={activePath.wavelength}
                min={0.25}
                max={1.8}
                step={0.05}
                format={(v) => v.toFixed(2)}
                onChange={(v) => patchActivePath({ wavelength: v })}
              />
              <StudioSlider
                label={L('نطاق التأثير', '影响半径', 'Radius')}
                value={Math.round(activePath.radius * 100)}
                min={10}
                max={65}
                suffix="%"
                onChange={(v) => patchActivePath({ radius: Number((v / 100).toFixed(2)) })}
              />
            </div>
            {hair.paths.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  patchActivePath(
                    {
                      amplitude: activePath.amplitude,
                      speed: activePath.speed,
                      wavelength: activePath.wavelength,
                      radius: activePath.radius,
                    },
                    true
                  )
                }
                className="w-full h-7 rounded bg-[#1d2130] hover:bg-[#272c40] border border-[#2f354d] text-[10.5px] text-fuchsia-300 cursor-pointer"
              >
                {L('تطبيق الإعدادات على كل مسارات الشعر', '同步参数到全部毛发路径', 'Apply to All Paths')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

interface LightningInspectorProps {
  locale: Locale;
  selectedLayer: EditorLayer | null;
  canvasTool: CanvasToolMode;
  onSetCanvasTool: (tool: CanvasToolMode) => void;
  onAddLightningLayer: () => void;
  onUpdateLayer: (id: string, patch: Partial<EditorLayer>) => void;
  onDeleteLayer: (id: string) => void;
}

export const LightningInspectorPanel: React.FC<LightningInspectorProps> = ({
  locale,
  selectedLayer,
  canvasTool,
  onSetCanvasTool,
  onAddLightningLayer,
  onUpdateLayer,
  onDeleteLayer,
}) => {
  const L = (ar: string, zh: string, en: string) =>
    locale === 'ar' ? ar : locale === 'en' ? en : zh;

  const isLightning = selectedLayer?.type === 'lightning' && Boolean(selectedLayer.lightning);
  const cfg: LightningConfig | undefined = selectedLayer?.lightning;
  const activeChannel: LightningChannel | undefined = cfg
    ? cfg.channels.find((c) => c.id === cfg.activeChannelId) ?? cfg.channels[0]
    : undefined;

  const patchCfg = (patch: Partial<LightningConfig>) => {
    if (!selectedLayer || !cfg) return;
    onUpdateLayer(selectedLayer.id, { lightning: { ...cfg, ...patch } });
  };

  const patchActiveChannel = (patch: Partial<LightningChannel>) => {
    if (!cfg || !activeChannel) return;
    const nextChannels = cfg.channels.map((c) =>
      c.id === activeChannel.id ? { ...c, ...patch } : c
    );
    patchCfg({ channels: nextChannels });
  };

  const handleDeleteChannel = (id: string) => {
    if (!cfg) return;
    const nextChannels = cfg.channels.filter((c) => c.id !== id);
    patchCfg({
      channels: nextChannels,
      activeChannelId: nextChannels[0]?.id ?? null,
    });
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold text-slate-100 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-sky-400" />
          <span>{L('البرق والصواعق التفاعلية', '闪电电弧特效', 'Interactive Lightning')}</span>
        </span>
        <button
          type="button"
          data-testid="add-lightning-layer-btn"
          onClick={onAddLightningLayer}
          className="h-7 px-3 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-[11px] font-medium text-white cursor-pointer transition-colors"
        >
          {L('إضافة برق', '添加闪电', 'Add Lightning')}
        </button>
      </div>

      {!isLightning || !cfg || !selectedLayer ? (
        <div className="rounded-lg bg-[#161820] border border-[#242836] p-4 text-center space-y-2.5">
          <p className="text-[11.5px] text-slate-400 leading-relaxed">
            {L(
              'اضغط «إضافة برق» ثم انقر نقطة البداية والنهاية على اللوحة لإنشاء صواعق كهربائية متفرعة قابلة للسحب والتصدير كـ SVGA.',
              '点击「添加闪电」，然后在画布上点击起点与终点即可绘制动态多分支闪电电弧。',
              'Click "Add Lightning", then click start and end points on canvas to place branching electric arcs.'
            )}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="lightning-draw-btn"
              onClick={() =>
                onSetCanvasTool(canvasTool === 'lightning-draw' ? 'select' : 'lightning-draw')
              }
              className={`h-8 px-2.5 rounded-md text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                canvasTool === 'lightning-draw'
                  ? 'bg-sky-600 text-white'
                  : 'bg-[#1f2538] hover:bg-[#2a334d] border border-sky-500/40 text-sky-100'
              }`}
            >
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span>
                {canvasTool === 'lightning-draw'
                  ? L('جاري الرسم...', '画布选点中...', 'Drawing...')
                  : L('رسم صاعقة جديدة', '点击绘制电弧', 'Draw Arc')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => patchCfg({ showHandles: !cfg.showHandles })}
              className="h-8 px-2.5 rounded-md bg-[#1a1d28] hover:bg-[#242938] border border-[#2b3044] text-[11px] text-slate-300 flex items-center justify-center gap-1 cursor-pointer"
            >
              {cfg.showHandles ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{cfg.showHandles ? L('إخفاء المقابض', '隐藏控制点', 'Hide Handles') : L('إظهار المقابض', '显示控制点', 'Show Handles')}</span>
            </button>
          </div>

          {/* Channels List */}
          {cfg.channels.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {cfg.channels.map((ch, idx) => {
                const isSel = ch.id === activeChannel?.id;
                return (
                  <div
                    key={ch.id}
                    className={`flex items-center rounded-md border text-[11px] overflow-hidden ${
                      isSel
                        ? 'bg-[#1c2842] border-sky-500 text-white'
                        : 'bg-[#171a24] border-[#272c3d] text-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => patchCfg({ activeChannelId: ch.id })}
                      className="px-2 py-1 cursor-pointer"
                    >
                      {L(`صاعقة ${idx + 1}`, `闪电 ${idx + 1}`, `Bolt ${idx + 1}`)}
                    </button>
                    {cfg.channels.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteChannel(ch.id)}
                        className="px-1.5 py-1 text-slate-400 hover:text-red-300 cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Active Channel Parameters */}
          {activeChannel && (
            <div className="space-y-3 pt-1 border-t border-[#1f222d]">
              <div className="flex items-center justify-between gap-2">
                <StudioToggleBtn
                  label={L('تفرعات متعددة', '多分支电弧', 'Multi-Branch')}
                  active={activeChannel.branchEnabled}
                  onClick={() =>
                    patchActiveChannel({ branchEnabled: !activeChannel.branchEnabled })
                  }
                />
                <button
                  type="button"
                  onClick={() =>
                    patchActiveChannel({ seed: Math.floor(Math.random() * 999999) })
                  }
                  className="h-7 px-2.5 rounded bg-[#1b1e28] hover:bg-[#272b39] border border-[#2b2f3f] text-[11px] text-slate-300 flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Shuffle className="w-3 h-3" />
                  <span>{L('نمط جديد', '随机形态', 'Randomize')}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1 cursor-pointer">
                  <span className="text-[11px] text-slate-400">
                    {L('لون البرق', '闪电主色', 'Bolt Color')}
                  </span>
                  <div className="h-8 px-2 rounded bg-[#1a1c24] border border-[#2a2e3d] flex items-center gap-2">
                    <input
                      type="color"
                      value={activeChannel.color}
                      onChange={(e) => patchActiveChannel({ color: e.target.value })}
                      className="w-5 h-5 bg-transparent border-0"
                    />
                    <span className="text-[11px] font-mono text-slate-300">
                      {activeChannel.color}
                    </span>
                  </div>
                </label>
                <label className="space-y-1 cursor-pointer">
                  <span className="text-[11px] text-slate-400">
                    {L('لون التوهج', '辉光颜色', 'Glow Color')}
                  </span>
                  <div className="h-8 px-2 rounded bg-[#1a1c24] border border-[#2a2e3d] flex items-center gap-2">
                    <input
                      type="color"
                      value={activeChannel.glowColor}
                      onChange={(e) => patchActiveChannel({ glowColor: e.target.value })}
                      className="w-5 h-5 bg-transparent border-0"
                    />
                    <span className="text-[11px] font-mono text-slate-300">
                      {activeChannel.glowColor}
                    </span>
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <StudioSlider
                  label={L('السماكة', '线条粗细', 'Width')}
                  value={activeChannel.width}
                  min={1}
                  max={8}
                  step={0.2}
                  format={(v) => `${v.toFixed(1)}PX`}
                  onChange={(v) => patchActiveChannel({ width: v })}
                />
                <StudioSlider
                  label={L('التعرج', '锯齿幅度', 'Jaggedness')}
                  value={activeChannel.jaggedness}
                  min={5}
                  max={55}
                  suffix="PX"
                  onChange={(v) => patchActiveChannel({ jaggedness: Math.round(v) })}
                />
                <StudioSlider
                  label={L('السرعة', '闪烁速度', 'Speed')}
                  value={activeChannel.speed}
                  min={0.5}
                  max={4.0}
                  step={0.1}
                  format={(v) => `${v.toFixed(1)}X`}
                  onChange={(v) => patchActiveChannel({ speed: v })}
                />
                <StudioSlider
                  label={L('كثافة التفرع', '分支密度', 'Branches')}
                  value={activeChannel.branchDensity}
                  min={0}
                  max={100}
                  suffix="%"
                  onChange={(v) => patchActiveChannel({ branchDensity: Math.round(v) })}
                />
                <StudioSlider
                  label={L('شدة الوميض', '闪动强度', 'Flicker')}
                  value={activeChannel.flicker}
                  min={0}
                  max={100}
                  suffix="%"
                  onChange={(v) => patchActiveChannel({ flicker: Math.round(v) })}
                />
                <StudioSlider
                  label={L('الشفافية', '透明度', 'Opacity')}
                  value={activeChannel.opacity}
                  min={15}
                  max={100}
                  suffix="%"
                  onChange={(v) => patchActiveChannel({ opacity: Math.round(v) })}
                />
              </div>

              <button
                type="button"
                onClick={() => onDeleteLayer(selectedLayer.id)}
                className="w-full h-8 rounded-md bg-[#2a1a1d] hover:bg-[#3f1f24] border border-red-900/50 text-[12px] text-red-200 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{L('حذف طبقة البرق', '移除闪电图层', 'Remove Lightning')}</span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
