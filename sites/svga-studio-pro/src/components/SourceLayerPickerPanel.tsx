import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  Crosshair,
  Eye,
  FilePlus2,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Pause,
  Play,
  Search,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react';
import type { EditorLayer, Locale, SequenceLibraryItem } from '../types/svga';
import {
  exportSelectedSourceLayers,
  parseSourceFileForPicking,
  renderSourcePreviewFrame,
  type ParsedSourceFile,
} from '../utils/sourceLayerExtractor';

export interface SourceLayersAddPayload {
  frontLayers: EditorLayer[];
  backLayers: EditorLayer[];
  newSequenceItems: SequenceLibraryItem[];
  mode: 'merged_single' | 'separate';
  count: number;
  sourceName: string;
}

interface SourceLayerPickerPanelProps {
  locale: Locale;
  targetCanvasW: number;
  targetCanvasH: number;
  defaultDurationSec: number;
  initialFile?: File | null;
  onConsumeInitialFile?: () => void;
  onClose: () => void;
  onAddLayers: (payload: SourceLayersAddPayload) => void;
}

export const SourceLayerPickerPanel: React.FC<SourceLayerPickerPanelProps> = ({
  locale,
  targetCanvasW,
  targetCanvasH,
  defaultDurationSec,
  initialFile,
  onConsumeInitialFile,
  onClose,
  onAddLayers,
}) => {
  const isAr = locale === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [source, setSource] = useState<ParsedSourceFile | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [soloId, setSoloId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'animated' | 'static' | 'selected'>('all');
  const [outputMode, setOutputMode] = useState<'merged_single' | 'separate'>('merged_single');
  const [placement, setPlacement] = useState<'front' | 'back'>('front');
  const [autoTrimAndCenter, setAutoTrimAndCenter] = useState(false);
  const [customLayerName, setCustomLayerName] = useState('');
  const [previewBg, setPreviewBg] = useState<'checker' | 'black' | 'white'>('checker');
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const loadFile = useCallback(
    async (file: File) => {
      setIsLoadingFile(true);
      setErrorMsg(null);
      setSoloId(null);
      setSearchQuery('');
      setFilterMode('all');
      setCustomLayerName('');
      try {
        const parsed = await parseSourceFileForPicking(file, locale, defaultDurationSec);
        setSource(parsed);
        // Select all by default so preview shows the full uploaded file immediately,
        // and users can uncheck or Solo any layer in 1 click.
        setSelectedIds(new Set(parsed.entries.map((e) => e.id)));
        setCurrentFrame(0);
        setIsPlaying(true);
      } catch (err) {
        const code = err instanceof Error ? err.message : '';
        if (code === 'SVGA_V1') {
          setErrorMsg(
            isAr
              ? 'هذا ملف SVGA 1.0 قديم (ZIP). يرجى رفع ملف SVGA 2.0.'
              : 'Legacy SVGA 1.0 (ZIP) is not supported. Please upload SVGA 2.0.'
          );
        } else if (code === 'INVALID_SVG') {
          setErrorMsg(isAr ? 'ملف SVG غير صالح.' : 'Invalid SVG file.');
        } else {
          setErrorMsg(
            isAr
              ? 'تعذر فتح الملف. تأكد أنه بصيغة SVGA 2.0 أو مشروع JSON أو Lottie أو SVG أو GIF/WebP/PNG.'
              : 'Could not open file. Supported: SVGA 2.0, Project JSON, Lottie JSON, SVG, GIF/WebP, PNG.'
          );
        }
      } finally {
        setIsLoadingFile(false);
      }
    },
    [defaultDurationSec, isAr, locale]
  );

  useEffect(() => {
    if (initialFile) {
      void loadFile(initialFile);
      onConsumeInitialFile?.();
    }
  }, [initialFile, loadFile, onConsumeInitialFile]);

  // Real-time preview animation loop for the source file (showing ONLY selected/soloed layers!)
  const activePreviewIds = useMemo(() => {
    if (soloId) return new Set([soloId]);
    return selectedIds;
  }, [selectedIds, soloId]);

  useEffect(() => {
    if (!source) return;
    if (!isPlaying || source.totalFrames <= 1) return;

    const fps = Math.max(4, Math.min(30, source.fps || 24));
    const intervalMs = Math.max(33, Math.round(1000 / fps));
    const timer = window.setInterval(() => {
      setCurrentFrame((f) => (f + 1) % Math.max(1, source.totalFrames));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, source]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (previewBg === 'black') {
      ctx.fillStyle = '#09090d';
      ctx.fillRect(0, 0, w, h);
    } else if (previewBg === 'white') {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
    } else {
      const sq = 10;
      for (let y = 0; y < h; y += sq) {
        for (let x = 0; x < w; x += sq) {
          ctx.fillStyle = ((x / sq + y / sq) & 1) === 0 ? '#14141d' : '#1d1d29';
          ctx.fillRect(x, y, sq, sq);
        }
      }
    }

    if (source) {
      renderSourcePreviewFrame(ctx, source, activePreviewIds, currentFrame, w, h);
    }
  }, [source, activePreviewIds, currentFrame, previewBg]);

  const filteredEntries = useMemo(() => {
    if (!source) return [];
    const q = searchQuery.trim().toLowerCase();
    return source.entries.filter((entry) => {
      if (filterMode === 'animated' && !entry.isAnimated) return false;
      if (filterMode === 'static' && entry.isAnimated) return false;
      if (filterMode === 'selected' && !selectedIds.has(entry.id)) return false;
      if (q && !entry.name.toLowerCase().includes(q) && !entry.typeLabel.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [source, searchQuery, filterMode, selectedIds]);

  const toggleLayer = (id: string) => {
    setSoloId(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectOnlyLayer = (id: string) => {
    setSoloId(null);
    setSelectedIds(new Set([id]));
  };

  const handleAddSelected = async () => {
    if (!source) return;
    const idsToAdd = soloId ? [soloId] : Array.from(selectedIds);
    if (idsToAdd.length === 0) return;

    setIsAdding(true);
    setErrorMsg(null);
    try {
      const res = await exportSelectedSourceLayers({
        source,
        selectedIds: idsToAdd,
        mode: outputMode,
        placement,
        autoTrimAndCenter,
        targetCanvasW,
        targetCanvasH,
        locale,
        customLayerName,
      });

      if (res.count === 0) {
        setErrorMsg(isAr ? 'لم يتم اختيار أي طبقة صالحة.' : 'No valid layer selected.');
        return;
      }

      onAddLayers({
        ...res,
        sourceName: source.baseName,
      });
    } catch (err) {
      setErrorMsg(
        isAr
          ? `تعذر إضافة الطبقة: ${err instanceof Error ? err.message : String(err)}`
          : `Failed to add layer: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setIsAdding(false);
    }
  };

  const activeCount = soloId ? 1 : selectedIds.size;

  return (
    <aside
      dir={dir}
      aria-label={isAr ? 'استخراج طبقات من ملف بجانب المشروع' : 'Side-by-Side Source Layer Picker'}
      className="w-[380px] xl:w-[430px] shrink-0 h-full bg-[#0f0f16] border-s border-[#262638] flex flex-col overflow-hidden text-slate-100 select-none"
    >
      {/* Header */}
      <div className="shrink-0 h-11 px-3 bg-[#14141e] border-b border-[#232334] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-gradient-to-br from-sky-500 to-purple-600 flex items-center justify-center shrink-0">
            <FilePlus2 className="w-3.5 h-3.5 text-white" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[12.5px] font-bold text-white truncate">
              {isAr ? 'استخراج طبقات من ملف' : 'Extract Layers from File'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".svga,.json,.svg,.gif,.webp,.png,.jpg,.jpeg"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void loadFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-7 px-2 rounded-md bg-[#1f263b] hover:bg-[#2a3350] border border-sky-500/45 text-[11px] font-semibold text-sky-200 flex items-center gap-1 cursor-pointer"
          >
            <Upload className="w-3 h-3" />
            <span>{source ? (isAr ? 'تغيير الملف' : 'Change') : isAr ? 'رفع ملف' : 'Upload'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            title={isAr ? 'إغلاق والعودة للمؤثرات' : 'Close'}
            className="w-7 h-7 rounded-md bg-[#1b1b27] hover:bg-[#272738] border border-[#2c2c40] flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Empty Dropzone State */}
      {!source && !isLoadingFile && (
        <div className="flex-1 p-4 flex flex-col items-center justify-center">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void loadFile(f);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`w-full rounded-xl border-2 border-dashed p-6 flex flex-col items-center justify-center text-center cursor-pointer transition ${
              isDragOver
                ? 'border-sky-400 bg-sky-500/10'
                : 'border-[#2f3149] bg-[#14141f] hover:border-purple-500/60 hover:bg-[#191928]'
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-sky-500/20 to-purple-500/20 border border-sky-400/35 flex items-center justify-center mb-3">
              <Upload className="w-6 h-6 text-sky-300" />
            </div>
            <h3 className="text-[13px] font-bold text-white mb-1">
              {isAr ? 'ارفع الملف الذي تريد أخذ التأثيرات منه' : 'Upload a Source File to Pick Layers'}
            </h3>
            <p className="text-[11px] text-slate-400 leading-relaxed mb-3">
              {isAr
                ? 'سيفتح الملف هنا بجانب مشروعك الأساسي مباشرة. يمكنك فحص كل طبقة واختيار الطبقة أو الطبقات المطلوبة وإضافتها كطبقة واحدة بضغطة زر!'
                : 'Opens right next to your main project so you can inspect every layer, pick the ones you want, and add them as a single layer!'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-mono text-slate-300">
              {['SVGA 2.0', 'Project JSON', 'Lottie JSON', 'SVG (SMIL/CSS)', 'GIF / WebP', 'PNG'].map((tag) => (
                <span key={tag} className="px-2 py-0.5 rounded bg-[#1d1d2b] border border-[#2f2f45]">
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div className="mt-3 w-full p-2.5 rounded-lg bg-rose-950/50 border border-rose-500/45 text-[11px] text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      )}

      {/* Loading State */}
      {isLoadingFile && (
        <div className="flex-1 flex flex-col items-center justify-center gap-2 p-6 text-slate-300">
          <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
          <span className="text-[12px] font-medium">
            {isAr ? 'جارٍ قراءة وتفكيك طبقات الملف...' : 'Decoding source file layers...'}
          </span>
        </div>
      )}

      {/* Loaded Side-by-Side Workspace */}
      {source && !isLoadingFile && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Source File Meta & Live Preview */}
          <div className="shrink-0 p-2.5 bg-[#0a0a10] border-b border-[#212131] flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-sky-200 truncate" title={source.fileName}>
                {source.fileName}
              </span>
              <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#181825] border border-[#29293d] font-mono text-[10px] text-slate-300">
                {source.width}×{source.height} • {source.totalFrames}f • {source.entries.length}{' '}
                {isAr ? 'طبقة' : 'layers'}
              </span>
            </div>

            <div className="relative flex items-center justify-center rounded-lg overflow-hidden border border-[#27273b] bg-[#12121b] h-[196px]">
              <canvas
                ref={previewCanvasRef}
                width={360}
                height={196}
                className="block max-w-full max-h-full"
              />
              {soloId && (
                <button
                  type="button"
                  onClick={() => setSoloId(null)}
                  className="absolute top-1.5 start-1.5 px-2 py-0.5 rounded bg-amber-500/90 text-[10px] font-bold text-black cursor-pointer"
                >
                  {isAr ? 'معاينة منفردة — إلغاء' : 'Solo — Exit'}
                </button>
              )}
              {activeCount === 0 && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/55 text-[11px] text-slate-300 pointer-events-none">
                  {isAr ? 'اختر طبقة واحدة على الأقل للمعاينة' : 'Select at least one layer to preview'}
                </div>
              )}
            </div>

            {/* Compact Playback & Background Strip */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="w-7 h-6 rounded bg-[#191926] hover:bg-[#242437] border border-[#2b2b40] flex items-center justify-center text-slate-200 cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                </button>
                <span className="text-[10px] font-mono text-slate-400">
                  {currentFrame + 1}/{source.totalFrames}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, source.totalFrames - 1)}
                value={currentFrame}
                onChange={(e) => {
                  setIsPlaying(false);
                  setCurrentFrame(Number(e.target.value));
                }}
                className="flex-1 accent-sky-400 h-1 cursor-pointer"
              />
              <div className="flex items-center gap-1">
                {(['checker', 'black', 'white'] as const).map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => setPreviewBg(bg)}
                    title={bg}
                    className={`w-4 h-4 rounded-full border cursor-pointer ${
                      previewBg === bg ? 'border-sky-400 ring-1 ring-sky-400' : 'border-white/25'
                    }`}
                    style={{
                      background:
                        bg === 'black'
                          ? '#09090d'
                          : bg === 'white'
                          ? '#f8fafc'
                          : 'repeating-conic-gradient(#555 0% 25%, #222 0% 50%) 50% / 6px 6px',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Search, Filter & Quick Selection Controls */}
          <div className="shrink-0 p-2 bg-[#12121b] border-b border-[#212131] flex flex-col gap-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? 'ابحث داخل طبقات الملف...' : 'Search layers in file...'}
                className="w-full h-7 ps-7 pe-2 rounded-md bg-[#181825] border border-[#28283b] focus:border-sky-400 focus:outline-none text-[11px] text-white placeholder:text-slate-500"
              />
            </div>

            <div className="flex items-center justify-between gap-1 flex-wrap">
              <div className="flex items-center gap-1">
                {(
                  [
                    ['all', isAr ? 'الكل' : 'All'],
                    ['animated', isAr ? 'متحركة' : 'Anim'],
                    ['static', isAr ? 'ثابتة' : 'Static'],
                    ['selected', isAr ? `محددة (${selectedIds.size})` : `Picked (${selectedIds.size})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilterMode(key)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium border cursor-pointer transition ${
                      filterMode === key
                        ? 'bg-sky-500/25 border-sky-400/70 text-sky-100'
                        : 'bg-[#181825] border-[#262638] text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setSoloId(null);
                    setSelectedIds(new Set(source.entries.map((e) => e.id)));
                  }}
                  className="text-[10px] text-sky-300 hover:text-sky-200 px-1 cursor-pointer"
                >
                  {isAr ? 'تحديد الكل' : 'All'}
                </button>
                <span className="text-slate-600">|</span>
                <button
                  type="button"
                  onClick={() => {
                    setSoloId(null);
                    setSelectedIds(new Set());
                  }}
                  className="text-[10px] text-slate-400 hover:text-white px-1 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'None'}
                </button>
              </div>
            </div>
          </div>

          {/* Scrollable Layer List */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2 flex flex-col gap-1.5">
            {filteredEntries.length === 0 ? (
              <div className="py-8 text-center text-[11px] text-slate-500">
                {isAr ? 'لا توجد طبقات مطابقة للبحث.' : 'No matching layers found.'}
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const isChecked = selectedIds.has(entry.id);
                const isSolo = soloId === entry.id;
                return (
                  <div
                    key={entry.id}
                    onClick={() => toggleLayer(entry.id)}
                    className={`group rounded-lg p-1.5 border flex items-center gap-2 transition cursor-pointer ${
                      isSolo
                        ? 'bg-amber-500/15 border-amber-400/70'
                        : isChecked
                        ? 'bg-[#192038] border-sky-500/60'
                        : 'bg-[#14141f] border-[#222233] hover:border-[#34344e]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleLayer(entry.id);
                      }}
                      className="shrink-0 text-sky-400 cursor-pointer"
                      aria-label={isChecked ? 'Unselect' : 'Select'}
                    >
                      {isChecked ? (
                        <CheckSquare className="w-4 h-4 text-sky-400" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-500" />
                      )}
                    </button>

                    <div className="w-9 h-9 rounded-md bg-[#0b0b12] border border-[#2a2a3e] flex items-center justify-center overflow-hidden shrink-0">
                      {entry.thumbnailUrl ? (
                        <img
                          src={entry.thumbnailUrl}
                          alt={entry.name}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <Layers className="w-4 h-4 text-purple-400" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="text-[11.5px] font-semibold text-white truncate">
                        {entry.name}
                      </div>
                      <div className="flex items-center gap-1.5 text-[9.5px] text-slate-400">
                        {entry.isAnimated ? (
                          <span className="inline-flex items-center gap-0.5 text-amber-300">
                            <Film className="w-2.5 h-2.5" />
                            {entry.typeLabel}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-slate-400">
                            <ImageIcon className="w-2.5 h-2.5" />
                            {entry.typeLabel}
                          </span>
                        )}
                        {entry.visibleFramesCount > 0 && (
                          <span className="font-mono text-slate-500">
                            {entry.visibleFramesCount}f
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setSoloId((curr) => (curr === entry.id ? null : entry.id))}
                        title={isAr ? 'معاينة هذه الطبقة فقط' : 'Solo preview'}
                        className={`h-6 px-1.5 rounded border text-[10px] flex items-center gap-1 cursor-pointer ${
                          isSolo
                            ? 'bg-amber-400 text-black border-amber-300 font-bold'
                            : 'bg-[#1d1d2b] border-[#2d2d44] text-slate-300 hover:text-white'
                        }`}
                      >
                        <Eye className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => selectOnlyLayer(entry.id)}
                        title={isAr ? 'اختيار هذه الطبقة فقط' : 'Pick only this layer'}
                        className="h-6 px-1.5 rounded bg-[#1d1d2b] hover:bg-sky-600/35 border border-[#2d2d44] hover:border-sky-400/50 text-[10px] text-sky-200 flex items-center gap-0.5 cursor-pointer"
                      >
                        <Crosshair className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Export / Insert Options Footer */}
          <div className="shrink-0 p-2.5 bg-[#13131d] border-t border-[#242436] flex flex-col gap-2">
            {errorMsg && (
              <div className="p-2 rounded bg-rose-950/50 border border-rose-500/45 text-[10.5px] text-rose-200 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Mode: Merged single layer vs separate */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setOutputMode('merged_single')}
                className={`h-7 rounded-md border text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer transition ${
                  outputMode === 'merged_single'
                    ? 'bg-[#7c5cff]/30 border-[#7c5cff] text-white'
                    : 'bg-[#191926] border-[#29293e] text-slate-400 hover:text-white'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>{isAr ? 'كطبقة واحدة مدمجة' : 'One Single Layer'}</span>
              </button>
              <button
                type="button"
                onClick={() => setOutputMode('separate')}
                className={`h-7 rounded-md border text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition ${
                  outputMode === 'separate'
                    ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                    : 'bg-[#191926] border-[#29293e] text-slate-400 hover:text-white'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>{isAr ? 'كطبقات منفصلة' : 'Separate Layers'}</span>
              </button>
            </div>

            {/* Placement & Trim */}
            <div className="grid grid-cols-2 gap-1.5">
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setPlacement('front')}
                  className={`h-6.5 rounded border text-[10px] font-medium cursor-pointer ${
                    placement === 'front'
                      ? 'bg-emerald-600/25 border-emerald-400/70 text-emerald-100'
                      : 'bg-[#181825] border-[#27273b] text-slate-400'
                  }`}
                >
                  {isAr ? 'أمام المشروع' : 'Front'}
                </button>
                <button
                  type="button"
                  onClick={() => setPlacement('back')}
                  className={`h-6.5 rounded border text-[10px] font-medium cursor-pointer ${
                    placement === 'back'
                      ? 'bg-emerald-600/25 border-emerald-400/70 text-emerald-100'
                      : 'bg-[#181825] border-[#27273b] text-slate-400'
                  }`}
                >
                  {isAr ? 'خلف المشروع' : 'Back'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setAutoTrimAndCenter((v) => !v)}
                className={`h-6.5 rounded border text-[10px] font-medium cursor-pointer ${
                  autoTrimAndCenter
                    ? 'bg-amber-500/25 border-amber-400/70 text-amber-100'
                    : 'bg-[#181825] border-[#27273b] text-slate-300'
                }`}
              >
                {autoTrimAndCenter
                  ? isAr ? 'قص الفراغ وتوسيط ✓' : 'Auto-trim & Center ✓'
                  : isAr ? 'نفس الموضع الأصلي 1:1' : 'Exact Position 1:1'}
              </button>
            </div>

            <input
              type="text"
              value={customLayerName}
              onChange={(e) => setCustomLayerName(e.target.value)}
              placeholder={
                isAr ? 'اسم الطبقة الجديدة (اختياري)...' : 'Custom layer name (optional)...'
              }
              className="w-full h-7 px-2.5 rounded-md bg-[#181825] border border-[#28283b] focus:border-[#7c5cff] focus:outline-none text-[11px] text-white placeholder:text-slate-500"
            />

            <button
              type="button"
              data-testid="add-extracted-layers-btn"
              onClick={() => void handleAddSelected()}
              disabled={activeCount === 0 || isAdding}
              className="h-9 px-3 rounded-lg bg-gradient-to-r from-sky-500 via-[#7c5cff] to-[#a855f7] hover:brightness-110 disabled:opacity-45 text-[12px] font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-purple-950/60"
            >
              {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>
                {isAdding
                  ? isAr ? 'جارٍ الدمج والإضافة...' : 'Adding...'
                  : outputMode === 'merged_single'
                  ? isAr
                    ? `إضافة كطبقة واحدة (${activeCount} محددة)`
                    : `Add as 1 Layer (${activeCount} picked)`
                  : isAr
                  ? `إضافة ${activeCount} طبقة إلى المشروع`
                  : `Add ${activeCount} Layers to Project`}
              </span>
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
