import React, { useEffect, useRef, useState } from 'react';
import { X, Download, Video, CheckCircle2, FileCode2, Cpu, HardDrive, ShieldCheck } from 'lucide-react';
import type { Locale, SvgaExportSummary } from '../types/svga';
import {
  decodeSvgaBinary,
  renderDecodedSvgaFrame,
  type DecodedSvgaMovie,
} from '../utils/svgaDecoder';
import { formatBytes } from '../utils/math';
import { UI_STRINGS } from '../utils/i18n';

interface ExportSvgaModalProps {
  locale: Locale;
  summary: SvgaExportSummary;
  onClose: () => void;
  onLog: (msg: string) => void;
}

const PREVIEW_SWATCHES = [
  { id: 'black', color: '#000000', label: 'Black' },
  { id: 'white', color: '#ffffff', label: 'White' },
  { id: 'blue', color: '#1d4ed8', label: 'Blue' },
  { id: 'green', color: '#16a34a', label: 'Green' },
  { id: 'orange', color: '#ea580c', label: 'Orange' },
  { id: 'red', color: '#dc2626', label: 'Red' },
];

export const ExportSvgaModal: React.FC<ExportSvgaModalProps> = ({
  locale,
  summary,
  onClose,
  onLog,
}) => {
  const t = UI_STRINGS[locale];
  const [previewBg, setPreviewBg] = useState('#000000');
  const [filename, setFilename] = useState(summary.filename);
  const [downloaded, setDownloaded] = useState(false);
  const [recordingWebm, setRecordingWebm] = useState(false);
  const [decodedStatus, setDecodedStatus] = useState<'decoding' | 'ready' | 'error'>('decoding');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameLabelRef = useRef<HTMLSpanElement | null>(null);

  // Decode the ACTUAL exported .svga binary and play it back via standard SVGA 2.0 Player rendering!
  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    const objectUrls: string[] = [];

    async function bootDecodedPlayer() {
      try {
        const buffer = await summary.blob.arrayBuffer();
        const movie: DecodedSvgaMovie = await decodeSvgaBinary(new Uint8Array(buffer));
        if (cancelled) return;

        // Decode all embedded PNG sprites from the .svga binary
        const imgMap = new Map<string, HTMLImageElement>();
        await Promise.all(
          Array.from(movie.images.entries()).map(
            ([key, pngBytes]) =>
              new Promise<void>((resolve) => {
                const copy = new Uint8Array(pngBytes.length);
                copy.set(pngBytes);
                const url = URL.createObjectURL(new Blob([copy], { type: 'image/png' }));
                objectUrls.push(url);
                const img = new Image();
                img.onload = () => {
                  imgMap.set(key, img);
                  resolve();
                };
                img.onerror = () => resolve();
                img.src = url;
              })
          )
        );
        if (cancelled) return;
        setDecodedStatus('ready');

        const startTs = performance.now();
        let lastFrameIdx = -1;
        const fps = Math.max(1, movie.fps || 24);
        const totalFrames = Math.max(1, movie.frames || 1);

        const loop = (now: number) => {
          if (cancelled) return;
          const elapsedSec = (now - startTs) / 1000;
          const frameIdx = Math.floor(elapsedSec * fps) % totalFrames;
          if (frameIdx !== lastFrameIdx) {
            lastFrameIdx = frameIdx;
            if (frameLabelRef.current) {
              frameLabelRef.current.textContent = `${frameIdx + 1}/${totalFrames} F`;
            }
            const canvas = canvasRef.current;
            if (canvas) {
              const ctx = canvas.getContext('2d');
              if (ctx) {
                renderDecodedSvgaFrame(ctx, movie, frameIdx, imgMap);
              }
            }
          }
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
      } catch (err) {
        console.error('[SVGA Binary Preview Decode Error]', err);
        if (!cancelled) setDecodedStatus('error');
      }
    }

    bootDecodedPlayer();
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [summary.blob]);

  const handleDownloadSvga = () => {
    const cleanName = filename.trim().endsWith('.svga')
      ? filename.trim()
      : `${filename.trim() || 'animation'}.svga`;
    const url = URL.createObjectURL(summary.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = cleanName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded(true);
    onLog(`已导出 ${cleanName} (${formatBytes(summary.fileSizeBytes)})`);
  };

  const handleExportWebm = () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') return;
    try {
      setRecordingWebm(true);
      const stream = canvas.captureStream(summary.fps || 24);
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${filename.replace(/\.svga$/i, '')}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setRecordingWebm(false);
        onLog(`已导出动画视频 (${formatBytes(blob.size)})`);
      };
      recorder.start();
      const durationMs = Math.min(4000, Math.round((summary.frames / Math.max(1, summary.fps)) * 1000));
      setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
      }, durationMs);
    } catch {
      setRecordingWebm(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.exportModalTitle}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[880px] rounded-xl bg-[#13151c] border border-[#282c3c] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-[#222532] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-[15px] font-bold tracking-tight text-purple-400">SVGA</span>
            <span className="text-slate-600">/</span>
            <h2 className="text-[14px] font-semibold text-white">{t.exportModalTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-7 h-7 rounded-md hover:bg-[#232736] text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body matching SVGA.io inspector */}
        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Left: Live Decoded SVGA 2.0 Player Preview & Color Swatches */}
          <div className="md:col-span-6 flex flex-col items-center gap-3.5">
            <div
              style={{ backgroundColor: previewBg }}
              className="w-[300px] h-[300px] rounded-lg border border-[#2a2e3e] overflow-hidden flex items-center justify-center shadow-inner transition-colors relative"
            >
              <canvas
                ref={canvasRef}
                width={summary.width}
                height={summary.height}
                data-testid="svga-decoded-preview-canvas"
                data-decoded={decodedStatus}
                className="w-full h-full object-contain"
              />
              {decodedStatus === 'decoding' && (
                <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-[12px] text-slate-200">
                  正在解码 SVGA 2.0...
                </div>
              )}
            </div>

            {/* Verified Decoded Binary Playback Indicator */}
            <div className="flex items-center gap-2 text-[11.5px] text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t.svgaVerified}</span>
              <span className="text-slate-500">·</span>
              <span ref={frameLabelRef} className="font-mono tabular-nums text-slate-300">
                1/{summary.frames} F
              </span>
            </div>

            {/* 6 Background Swatches */}
            <div className="flex items-center gap-2">
              {PREVIEW_SWATCHES.map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  aria-label={`Preview background ${sw.label}`}
                  onClick={() => setPreviewBg(sw.color)}
                  style={{ backgroundColor: sw.color }}
                  className={`w-6 h-6 rounded border cursor-pointer transition-transform ${
                    previewBg === sw.color
                      ? 'border-blue-400 scale-110 ring-2 ring-blue-500/40'
                      : 'border-slate-600 hover:scale-105'
                  }`}
                />
              ))}
            </div>

            {/* Key SVGA Metrics Strip */}
            <div className="w-full grid grid-cols-2 gap-2.5">
              <div className="rounded-lg bg-[#191c26] border border-[#262a39] p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
                  <span>SVGA 文件大小</span>
                </div>
                <div className="text-[18px] font-bold font-mono tabular-nums text-emerald-300 mt-1">
                  {formatBytes(summary.fileSizeBytes)}
                </div>
              </div>
              <div className="rounded-lg bg-[#191c26] border border-[#262a39] p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <Cpu className="w-3.5 h-3.5 text-sky-400" />
                  <span>渲染消耗内存</span>
                </div>
                <div className="text-[18px] font-bold font-mono tabular-nums text-sky-300 mt-1">
                  {summary.memoryEstimateMB.toFixed(2)} MB
                </div>
              </div>
            </div>
          </div>

          {/* Right: MovieEntity JSON Spec + Sprite Memory List + Export Controls */}
          <div className="md:col-span-6 flex flex-col gap-3.5">
            <div className="space-y-1">
              <label htmlFor="svga-filename" className="text-[11.5px] text-slate-400">
                导出文件名
              </label>
              <input
                id="svga-filename"
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="w-full h-9 px-3 rounded-md bg-[#191c26] border border-[#2c3042] text-[13px] font-mono text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="rounded-lg bg-[#0d0f14] border border-[#232736] p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1.5">
                <FileCode2 className="w-3.5 h-3.5 text-indigo-400" />
                <span>SVGA 2.0 MovieEntity Spec</span>
              </div>
              <pre className="text-[11px] font-mono text-slate-300 leading-relaxed overflow-x-auto">
                {summary.metadataJson}
              </pre>
            </div>

            <div className="rounded-lg bg-[#0d0f14] border border-[#232736] p-3 flex-1 min-h-[120px] max-h-[160px] overflow-y-auto">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
                <span>
                  {locale === 'ar'
                    ? 'الأنسجة الفريدة داخل ملف SVGA'
                    : locale === 'en'
                    ? 'Unique Embedded Assets in SVGA'
                    : '图层与特效纹理占用'}
                </span>
                <span className="font-mono tabular-nums text-slate-200">
                  {locale === 'ar'
                    ? `الإجمالي: ${summary.memoryEstimateMB.toFixed(2)} M`
                    : locale === 'en'
                    ? `Total: ${summary.memoryEstimateMB.toFixed(2)} M`
                    : `总计: ${summary.memoryEstimateMB.toFixed(2)} M`}
                </span>
              </div>
              <div className="space-y-1 font-mono text-[11px] tabular-nums">
                {summary.spriteBreakdown.map((item, idx) => (
                  <div
                    key={`${item.key}-${idx}`}
                    className="flex items-center justify-between text-slate-300 border-b border-[#191c25] pb-1 last:border-0"
                  >
                    <span className="truncate text-indigo-300">{item.key}</span>
                    <span className="text-slate-400 shrink-0 ml-2">
                      {item.width}×{item.height} · {item.memoryKB} KB
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleDownloadSvga}
                className="flex-1 h-9 px-4 rounded-md bg-white hover:bg-slate-100 text-[#111318] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                {downloaded ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{downloaded ? '已保存 .svga' : t.downloadSvga}</span>
              </button>
              <button
                type="button"
                onClick={handleExportWebm}
                disabled={recordingWebm}
                className="h-9 px-3.5 rounded-md bg-[#212536] hover:bg-[#2c3147] border border-[#323852] text-[12px] font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Video className="w-3.5 h-3.5" />
                <span>{recordingWebm ? '录制中...' : t.exportWebm}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
