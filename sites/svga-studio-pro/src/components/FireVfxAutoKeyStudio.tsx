import React, { useEffect, useRef, useState } from 'react';
import {
  Flame,
  Upload,
  Sparkles,
  Download,
  Plus,
  Loader2,
  X,
  SlidersHorizontal,
} from 'lucide-react';
import type { Locale, SequenceLibraryItem } from '../types/svga';
import { UI_STRINGS } from '../utils/i18n';
import {
  analyzeBackgroundFromFrames,
  extractFramesFromVfxFiles,
  processVfxFramesToTransparentPngs,
  type AutoKeyMode,
  type BackgroundAnalysis,
  type DetectedBgKind,
  type ProcessedVfxResult,
  type RawVfxFrame,
} from '../utils/vfxAutoKeyer';
import { StudioSlider } from './StudioControls';

interface FireVfxAutoKeyStudioProps {
  locale: Locale;
  onAddSequenceLayer: (preset: SequenceLibraryItem) => void;
  onExportStandaloneVfx: (preset: SequenceLibraryItem, width: number, height: number) => void;
}

function getDetectedKindLabel(kind: DetectedBgKind, locale: Locale): string {
  if (locale === 'ar') {
    switch (kind) {
      case 'transparent':
        return 'شفاف بالفعل';
      case 'black-fire':
        return 'خلفية سوداء (تفريغ لهب تلقائي)';
      case 'white':
        return 'خلفية بيضاء (تفريغ تلقائي)';
      case 'green':
        return 'خلفية خضراء (كروما تلقائي)';
      case 'blue':
        return 'خلفية زرقاء (كروما تلقائي)';
      default:
        return 'خلفية ملونة (إزالة تلقائية)';
    }
  }
  if (locale === 'en') {
    switch (kind) {
      case 'transparent':
        return 'Already Transparent';
      case 'black-fire':
        return 'Dark BG (Auto Fire Key)';
      case 'white':
        return 'White BG (Auto Key)';
      case 'green':
        return 'Green Screen (Auto Chroma)';
      case 'blue':
        return 'Blue Screen (Auto Chroma)';
      default:
        return 'Solid Color BG (Auto Key)';
    }
  }
  switch (kind) {
    case 'transparent':
      return '已透明通道';
    case 'black-fire':
      return '黑底火焰自动去背';
    case 'white':
      return '白底自动去背';
    case 'green':
      return '绿幕自动抠图';
    case 'blue':
      return '蓝幕自动抠图';
    default:
      return '纯色背景自动抠图';
  }
}

export const FireVfxAutoKeyStudio: React.FC<FireVfxAutoKeyStudioProps> = ({
  locale,
  onAddSequenceLayer,
  onExportStandaloneVfx,
}) => {
  const t = UI_STRINGS[locale];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Raw decoded frames & analysis cached in state so tweaking sensitivity/mode is instant (<60ms)
  const [rawSession, setRawSession] = useState<{
    rawFrames: RawVfxFrame[];
    baseName: string;
    sourceFormat: string;
    analysis: BackgroundAnalysis;
  } | null>(null);

  const [keyMode, setKeyMode] = useState<AutoKeyMode>('auto');
  const [tolerance, setTolerance] = useState(22);
  const [softness, setSoftness] = useState(38);
  const [showTune, setShowTune] = useState(false);
  const [previewBg, setPreviewBg] = useState<'checker' | 'black' | 'white'>('checker');

  const [processed, setProcessed] = useState<ProcessedVfxResult | null>(null);
  const [playIdx, setPlayIdx] = useState(0);

  // Animate preview frames smoothly
  useEffect(() => {
    if (!processed || processed.frames.length <= 1) {
      setPlayIdx(0);
      return;
    }
    const timer = window.setInterval(() => {
      setPlayIdx((prev) => (prev + 1) % processed.frames.length);
    }, 1000 / 12);
    return () => window.clearInterval(timer);
  }, [processed]);

  // Re-run instant keying whenever rawSession or keying params change
  useEffect(() => {
    if (!rawSession) {
      setProcessed(null);
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        const res = processVfxFramesToTransparentPngs(
          rawSession.rawFrames,
          rawSession.analysis,
          {
            mode: keyMode,
            tolerance,
            softness,
            despill: true,
            autoCrop: true,
          },
          rawSession.baseName,
          rawSession.sourceFormat
        );
        setProcessed(res);
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Processing failed.');
      }
    }, 30);
    return () => window.clearTimeout(timer);
  }, [keyMode, rawSession, softness, tolerance]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const { rawFrames, baseName, sourceFormat } = await extractFramesFromVfxFiles(files);
      const analysis = analyzeBackgroundFromFrames(rawFrames);
      setKeyMode('auto');
      setTolerance(analysis.suggestedTolerance);
      setSoftness(analysis.suggestedSoftness);
      setRawSession({ rawFrames, baseName, sourceFormat, analysis });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : locale === 'ar'
          ? 'تعذر قراءة الملف. جرّب صيغة MP4 أو WebM أو GIF أو PNG أو JPG أو SVGA.'
          : 'Failed to decode uploaded VFX file.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const buildPresetFromProcessed = (): SequenceLibraryItem | null => {
    if (!processed || processed.frames.length === 0) return null;
    const maxDim = Math.max(processed.width, processed.height);
    const defaultSize = Math.max(120, Math.min(340, maxDim));
    return {
      id: `custom-vfx-${Date.now()}`,
      name: processed.name,
      frameCount: processed.frameCount,
      previewFrames: processed.frames,
      defaultSize,
    };
  };

  const handleAdd = () => {
    const preset = buildPresetFromProcessed();
    if (!preset) return;
    onAddSequenceLayer(preset);
  };

  const handleExportStandalone = () => {
    const preset = buildPresetFromProcessed();
    if (!preset || !processed) return;
    onExportStandaloneVfx(preset, processed.width, processed.height);
  };

  const previewBgClass =
    previewBg === 'black' ? 'bg-black' : previewBg === 'white' ? 'bg-white' : 'checkerboard-bg-sm';

  return (
    <div
      data-testid="fire-vfx-autokey-studio"
      className="rounded-lg bg-gradient-to-b from-[#1a1620] to-[#14161f] border border-orange-500/30 p-3 space-y-2.5"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <span className="w-6 h-6 rounded-md bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
            <Flame className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-orange-100 leading-tight">
              {t.customVfxTitle}
            </div>
            <p className="text-[10px] text-slate-400 leading-snug mt-0.5">
              {t.customVfxSubtitle}
            </p>
          </div>
        </div>
        {rawSession && (
          <button
            type="button"
            onClick={() => {
              setRawSession(null);
              setProcessed(null);
              setErrorMsg(null);
            }}
            aria-label="Clear uploaded VFX"
            className="p-1 rounded text-slate-500 hover:text-slate-200 hover:bg-[#242838] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Upload Input & Trigger Button */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,image/*,.mp4,.webm,.mov,.m4v,.gif,.webp,.png,.jpg,.jpeg,.bmp,.svg,.svga"
        data-testid="fire-vfx-upload-input"
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      <button
        type="button"
        disabled={isProcessing}
        onClick={() => fileInputRef.current?.click()}
        data-testid="fire-vfx-upload-btn"
        className="w-full h-9 px-3 rounded-md bg-gradient-to-r from-orange-600/90 to-amber-600/90 hover:from-orange-500 hover:to-amber-500 disabled:opacity-60 text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-sm"
      >
        {isProcessing ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{t.analyzingVfx}</span>
          </>
        ) : (
          <>
            <Upload className="w-3.5 h-3.5" />
            <span>{t.uploadAnyVfx}</span>
          </>
        )}
      </button>

      {errorMsg && (
        <div className="px-2.5 py-1.5 rounded bg-red-500/15 border border-red-500/30 text-[11px] text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Analyzed & Cleaned Transparent Preview */}
      {processed && rawSession && (
        <div className="space-y-2.5 pt-1 border-t border-[#262a3b]">
          {/* Live Transparent Preview Box + Detected Info */}
          <div className="flex gap-2.5 items-stretch">
            <div
              className={`relative w-[96px] h-[96px] shrink-0 rounded-md border border-[#2d3246] overflow-hidden flex items-center justify-center ${previewBgClass}`}
            >
              <img
                src={processed.frames[playIdx] ?? processed.frames[0]}
                alt={processed.name}
                className="max-w-full max-h-full object-contain"
              />
              {/* Background quick-check swatches */}
              <div className="absolute bottom-1 right-1 flex items-center gap-1 bg-black/60 rounded px-1 py-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewBg('checker')}
                  aria-label="Checker preview"
                  className={`w-2.5 h-2.5 rounded-full checkerboard-bg-sm border cursor-pointer ${
                    previewBg === 'checker' ? 'border-orange-400' : 'border-slate-500'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setPreviewBg('black')}
                  aria-label="Black preview"
                  className={`w-2.5 h-2.5 rounded-full bg-black border cursor-pointer ${
                    previewBg === 'black' ? 'border-orange-400' : 'border-slate-500'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setPreviewBg('white')}
                  aria-label="White preview"
                  className={`w-2.5 h-2.5 rounded-full bg-white border cursor-pointer ${
                    previewBg === 'white' ? 'border-orange-400' : 'border-slate-500'
                  }`}
                />
              </div>
            </div>

            <div className="flex-1 min-w-0 flex flex-col justify-between text-[11px]">
              <div className="space-y-1">
                <div className="font-semibold text-slate-100 truncate" title={processed.name}>
                  {processed.name}
                </div>
                <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400 font-mono">
                  <span className="px-1.5 py-0.5 rounded bg-[#212536] text-amber-300">
                    {processed.sourceFormat}
                  </span>
                  <span>
                    {processed.width}×{processed.height} · {processed.frameCount}F
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[10.5px] text-emerald-300">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {getDetectedKindLabel(rawSession.analysis.kind, locale)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                  <span
                    className="w-3 h-3 rounded-sm border border-slate-500 inline-block"
                    style={{ backgroundColor: rawSession.analysis.bgHex }}
                  />
                  <span className="font-mono">{rawSession.analysis.bgHex}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowTune((v) => !v)}
                  className="text-[10.5px] text-indigo-300 hover:text-indigo-200 flex items-center gap-1 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>{locale === 'ar' ? 'ضبط' : locale === 'en' ? 'Tune' : '微调'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Optional Fine-Tuning Controls */}
          {showTune && (
            <div className="rounded-md bg-[#11131b] border border-[#232738] p-2.5 space-y-2">
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['auto', t.keyModeAuto],
                    ['luma-fire', t.keyModeFire],
                    ['chroma', t.keyModeChroma],
                    ['none', t.keyModeNone],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setKeyMode(m)}
                    className={`px-2 py-1 rounded text-[10.5px] font-medium cursor-pointer transition-colors ${
                      keyMode === m
                        ? 'bg-orange-600 text-white'
                        : 'bg-[#1a1d28] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <StudioSlider
                  label={t.toleranceLabel}
                  value={tolerance}
                  min={0}
                  max={85}
                  suffix="%"
                  onChange={(v) => setTolerance(Math.round(v))}
                />
                <StudioSlider
                  label={t.softnessLabel}
                  value={softness}
                  min={5}
                  max={90}
                  suffix="%"
                  onChange={(v) => setSoftness(Math.round(v))}
                />
              </div>
            </div>
          )}

          {/* Action Buttons: Add to Project OR Export Standalone SVGA */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleAdd}
              data-testid="fire-vfx-add-btn"
              className="h-8 px-2 rounded-md bg-[#252a3d] hover:bg-[#313854] border border-[#3a415e] text-slate-100 text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.addVfxToProject}</span>
            </button>
            <button
              type="button"
              onClick={handleExportStandalone}
              data-testid="fire-vfx-export-btn"
              className="h-8 px-2 rounded-md bg-gradient-to-r from-[#5b4ce8] to-[#4f7cff] hover:from-[#6d5dfc] hover:to-[#608aff] text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-all shadow-sm"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.exportVfxStandalone}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
