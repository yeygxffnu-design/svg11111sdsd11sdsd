import React, { useEffect, useState } from 'react';
import { X, Layers, Sparkles, Upload, Loader2 } from 'lucide-react';

import type { Locale } from '../types/svga';

interface FigmaSyncModalProps {
  locale: Locale;
  onClose: () => void;
  onSyncPreset: (mode: 'clean' | 'showcase') => void;
  onImportFiles: (files: FileList, autoAnimateWithAi?: boolean) => void;
}

const DEMO_STEPS = ['铭牌', '翅膀', '星球', '底框', '头像'];

const MODAL_TEXT: Record<
  Locale,
  {
    title: string;
    uploadTitle: string;
    uploadSub: string;
    autoAi: string;
    showcaseTitle: string;
    showcaseSub: string;
    cleanTitle: string;
    cleanSub: string;
  }
> = {
  zh: {
    title: '同步 Figma 图层 / 导入素材',
    uploadTitle: '上传本地 PNG / SVG / JPG 图层素材',
    uploadSub: '支持多选批量导入透明底素材',
    autoAi: '上传后自动启用 AI 识别图层并添加专业动效',
    showcaseTitle: 'VIP5 头像框 · 完整动效工程',
    showcaseSub: '包含扫光、外轮廓发光、丁达尔光斑、双粒子牵引路径与序列帧',
    cleanTitle: '从 Figma 同步原始 5 图层（无动效）',
    cleanSub: '铭牌、翅膀、星球、底框、头像 — 从零自由编排所有特效',
  },
  ar: {
    title: 'مزامنة طبقات Figma / رفع الصور',
    uploadTitle: 'رفع طبقات PNG / SVG / JPG من جهازك',
    uploadSub: 'يدعم رفع عدة طبقات شفافة دفعة واحدة',
    autoAi: 'تفعيل التحريك بالذكاء الاصطناعي تلقائياً للتعرف على كل طبقة بعد الرفع',
    showcaseTitle: 'إطار VIP5 · مشروع حركة كامل',
    showcaseSub: 'يشمل اللمعة والتوهج وأشعة تيندال والجسيمات والإطارات المتسلسلة',
    cleanTitle: 'استيراد 5 طبقات أصلية بدون مؤثرات',
    cleanSub: 'لوحة VIP، أجنحة، كوكب، إطار، صورة — جاهزة للتحريك التلقائي أو اليدوي',
  },
  en: {
    title: 'Sync Figma Layers / Upload Assets',
    uploadTitle: 'Upload Local PNG / SVG / JPG Layers',
    uploadSub: 'Multi-select transparent layers supported',
    autoAi: 'Auto-run AI layer recognition & motion choreography after upload',
    showcaseTitle: 'VIP5 Avatar Frame · Full Motion Project',
    showcaseSub: 'Includes sweep light, outer glow, Tyndall beams, guided particles & sequences',
    cleanTitle: 'Sync 5 Raw Layers (Clean, No Effects)',
    cleanSub: 'Badge, Wings, Planet, Frame, Portrait — ready for AI or manual animation',
  },
};

export const FigmaSyncModal: React.FC<FigmaSyncModalProps> = ({
  locale,
  onClose,
  onSyncPreset,
  onImportFiles,
}) => {
  const m = MODAL_TEXT[locale];
  const [syncingMode, setSyncingMode] = useState<'clean' | 'showcase' | null>(null);
  const [progress, setProgress] = useState(0);
  const [autoAiOnUpload, setAutoAiOnUpload] = useState(true);

  useEffect(() => {
    if (!syncingMode) return;
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      setProgress(step);
      if (step >= DEMO_STEPS.length) {
        window.clearInterval(timer);
        window.setTimeout(() => {
          onSyncPreset(syncingMode);
          onClose();
        }, 260);
      }
    }, 180);
    return () => window.clearInterval(timer);
  }, [onClose, onSyncPreset, syncingMode]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={m.title}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[460px] rounded-xl bg-[#14161e] border border-[#282c3c] shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#222532] flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-white">{m.title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-7 h-7 rounded-md hover:bg-[#232736] text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          {syncingMode ? (
            /* Exact Figma loading card matching video 0:06 */
            <div className="py-10 flex flex-col items-center gap-3 text-center">
              <Loader2 className="w-7 h-7 text-indigo-400 animate-spin" />
              <div className="text-[14px] font-medium text-white">正在读取图层素材</div>
              <div className="w-56 h-1.5 rounded-full bg-[#242836] overflow-hidden">
                <div
                  style={{ width: `${(progress / DEMO_STEPS.length) * 100}%` }}
                  className="h-full bg-gradient-to-r from-indigo-500 to-blue-400 transition-all duration-150"
                />
              </div>
              <div className="text-[12px] font-mono text-slate-400">
                {Math.min(progress, DEMO_STEPS.length)}/{DEMO_STEPS.length} ·{' '}
                {DEMO_STEPS[Math.min(progress, DEMO_STEPS.length - 1)]}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setSyncingMode('showcase')}
                className="w-full p-3.5 rounded-lg bg-[#1a1e2e] hover:bg-[#21273d] border border-[#2f3959] text-left flex items-center gap-3.5 cursor-pointer transition-colors"
              >
                <div className="w-10 h-10 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5 text-indigo-300" />
                </div>
                <div>
                  <div className="text-[13px] font-semibold text-white">{m.showcaseTitle}</div>
                  <div className="text-[11.5px] text-slate-400 mt-0.5">{m.showcaseSub}</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSyncingMode('clean')}
                className="w-full p-3.5 rounded-lg bg-[#181a22] hover:bg-[#20232f] border border-[#282c3c] text-left flex items-center gap-3.5 cursor-pointer transition-colors"
              >
                <div className="w-10 h-10 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                  <Layers className="w-5 h-5 text-slate-300" />
                </div>
                <div>
                  <div className="text-[13px] font-semibold text-white">{m.cleanTitle}</div>
                  <div className="text-[11.5px] text-slate-400 mt-0.5">{m.cleanSub}</div>
                </div>
              </button>

              <div className="rounded-lg bg-[#14161e] border border-dashed border-[#363b50] hover:border-blue-400 p-4 space-y-3 transition-colors">
                <label className="flex flex-col items-center justify-center gap-1.5 cursor-pointer text-center">
                  <Upload className="w-5 h-5 text-slate-400" />
                  <span className="text-[12.5px] font-medium text-slate-200">{m.uploadTitle}</span>
                  <span className="text-[11px] text-slate-500">{m.uploadSub}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        onImportFiles(e.target.files, autoAiOnUpload);
                        onClose();
                      }
                    }}
                  />
                </label>

                <label className="pt-2 border-t border-[#232736] flex items-center justify-center gap-2 text-[11.5px] text-indigo-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoAiOnUpload}
                    onChange={(e) => setAutoAiOnUpload(e.target.checked)}
                    className="rounded border-[#3a4058] bg-[#1a1d28] accent-indigo-500"
                  />
                  <span>{m.autoAi}</span>
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
