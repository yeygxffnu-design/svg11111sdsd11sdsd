import React, { useState, useRef } from 'react';
import { UploadCloud, Video, Images, LayoutGrid, Zap, Layers, Lock, Film, Gift, FileVideo, ShoppingBag, Globe, Sparkles } from 'lucide-react';
import { DashboardExternalLinks } from '../types';
import { UniversalFormatDropZone } from './UniversalFormatDropZone';
import { useThemeDimensions } from '../contexts/ThemeDimensionsContext';

export type UploadMode = 'single' | 'batch-mp4' | 'batch-svga' | 'universal';

interface UploaderProps {
  onUpload: (files: File[], mode?: UploadMode) => void;
  isUploading: boolean;
  onConverterOpen?: () => void;
  onAfterEffectsStudioOpen?: () => void;
  onSvgaLayerEditorOpen?: () => void;
  onMultiSvgaOpen?: () => void;
  onBatchImageOpen?: () => void;
  onAnimationManagerOpen?: () => void;
  onImageCollageStudioOpen?: () => void;
  onUniversalPlay?: (file: File) => void;
  globalQuality?: 'low' | 'medium' | 'high';
  setGlobalQuality?: (q: 'low' | 'medium' | 'high') => void;
  initialMode?: UploadMode;
  onOpenEmbeddedPortal?: (tabId?: 'first' | 'second' | string) => void;
  externalLinksConfig?: DashboardExternalLinks;
}

export const Uploader: React.FC<UploaderProps> = ({ 
  onUpload, 
  isUploading, 
  onConverterOpen, 
  onAfterEffectsStudioOpen,
  onSvgaLayerEditorOpen,
  onMultiSvgaOpen, 
  onBatchImageOpen, 
  onAnimationManagerOpen, 
  onImageCollageStudioOpen,
  onUniversalPlay,
  globalQuality = 'high', 
  setGlobalQuality,
  initialMode = 'single',
  onOpenEmbeddedPortal,
  externalLinksConfig
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadMode, setUploadMode] = useState<UploadMode>(initialMode);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { activeThemeConfig } = useThemeDimensions();

  const storeLink = externalLinksConfig?.storeLink;
  const svgaEditorLink = externalLinksConfig?.svgaEditorLink;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files);
      onUpload(files, uploadMode);
      e.target.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const files = Array.from(e.dataTransfer.files);
      onUpload(files, uploadMode);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const acceptTypes = uploadMode === 'batch-mp4'
    ? ".mp4,.MP4,.mov,.MOV,.webm,.WEBM,.vap,.VAP,.avi,.AVI,video/*"
    : uploadMode === 'batch-svga'
    ? ".svga,.SVGA,.zip,.ZIP,.pdf,.PDF,application/pdf"
    : ".vap,.VAP,.pag,.PAG,.svga,.SVGA,.mp4,.MP4,.webm,.WEBM,.mov,.MOV,.avi,.AVI,.json,.JSON,.zip,.ZIP,.pdf,.PDF,application/pdf,*/*";

  return (
    <div className="relative max-w-6xl mx-auto flex flex-col gap-3">
      {/* Mode Selector Tabs */}
      <div 
        className="flex items-center justify-center p-1 rounded-xl shadow-lg backdrop-blur-2xl w-full max-w-2xl mx-auto gap-1 border transition-all duration-400"
        style={{
          backgroundColor: activeThemeConfig?.cardBg || 'rgba(13, 13, 18, 0.94)',
          borderColor: activeThemeConfig?.borderColor || '#1e1e28'
        }}
      >
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setUploadMode('single'); }}
          style={uploadMode === 'single' ? {
            background: activeThemeConfig?.previewGradient || 'linear-gradient(135deg, #7c5cff, #5a2fd0)',
            boxShadow: `0 4px 16px ${activeThemeConfig?.glowColor || 'rgba(124,92,255,0.35)'}`
          } : {}}
          className={`flex-1 py-2 px-3 rounded-lg font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            uploadMode === 'single'
              ? 'text-white font-extrabold'
              : 'text-[#80808f] hover:text-white hover:bg-white/[0.05]'
          }`}
        >
          <UploadCloud className="w-4 h-4 shrink-0" />
          <span>رفع ملف فردي</span>
        </button>

        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setUploadMode('batch-mp4'); }}
          className={`flex-1 py-2 px-3 rounded-lg font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            uploadMode === 'batch-mp4'
              ? 'bg-gradient-to-r from-[#7c5cff] to-[#5a2fd0] text-white shadow-md shadow-[#7c5cff]/30 font-extrabold'
              : 'text-[#80808f] hover:text-white hover:bg-white/[0.05]'
          }`}
        >
          <FileVideo className="w-4 h-4 shrink-0 text-[#b79cff]" />
          <span>تحويل MP4 جماعي</span>
        </button>

        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setUploadMode('batch-svga'); }}
          className={`flex-1 py-2 px-3 rounded-lg font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            uploadMode === 'batch-svga'
              ? 'bg-gradient-to-r from-[#7c5cff] to-[#5a2fd0] text-white shadow-md shadow-[#7c5cff]/30 font-extrabold'
              : 'text-[#80808f] hover:text-white hover:bg-white/[0.05]'
          }`}
        >
          <Gift className="w-4 h-4 shrink-0 text-[#b79cff]" />
          <span>هدايا SVGA جماعي</span>
        </button>

        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setUploadMode('universal'); }}
          className={`flex-1 py-2 px-3 rounded-lg font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            uploadMode === 'universal'
              ? 'bg-gradient-to-r from-amber-500 to-[#7c5cff] text-white shadow-md shadow-amber-500/25 font-extrabold'
              : 'text-[#80808f] hover:text-white hover:bg-white/[0.05]'
          }`}
        >
          <Sparkles className="w-4 h-4 shrink-0 text-amber-300" />
          <span>مشغل 15 صيغة</span>
        </button>
      </div>

      {uploadMode === 'universal' ? (
        <div className="w-full">
          <UniversalFormatDropZone 
            onFileSelected={(file) => {
              if (onUniversalPlay) {
                onUniversalPlay(file);
              } else {
                onUpload([file], 'single');
              }
            }}
          />
        </div>
      ) : (
      /* Main Drop Area */
      <div 
        className="relative w-full min-h-[195px] sm:min-h-[220px] rounded-2xl border-2 border-dashed transition-all duration-300 flex flex-col items-center justify-center gap-3 sm:gap-3.5 p-4 sm:p-6 cursor-pointer overflow-hidden shadow-xl backdrop-blur-2xl group"
        style={{
          backgroundColor: activeThemeConfig?.cardBg || 'rgba(13, 13, 18, 0.92)',
          borderColor: isDragOver ? (activeThemeConfig?.accentColor || '#b79cff') : (activeThemeConfig?.borderColor || '#1e1e28'),
          boxShadow: isDragOver ? `0 0 40px ${activeThemeConfig?.glowColor || 'rgba(124,92,255,0.28)'}` : '0 10px 28px rgba(0,0,0,0.45)'
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => {
          if (uploadMode === 'single' && externalLinksConfig?.linkHeroUploadToExternal && onOpenEmbeddedPortal) {
            onOpenEmbeddedPortal(externalLinksConfig.heroUploadTarget || 'first');
            return;
          }
          fileInputRef.current?.click();
        }}
      >
        <input 
          ref={fileInputRef}
          id="file-input"
          type="file" 
          accept={acceptTypes}
          className="hidden"
          onChange={handleFileChange}
          multiple
        />

        {/* Ambient subtle light */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-[#7c5cff]/10 blur-[100px] rounded-full pointer-events-none group-hover:bg-[#7c5cff]/20 transition-all duration-500"></div>

        <div className="relative z-10 flex flex-col items-center">
           <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#13131c] border border-[#1e1e28] flex items-center justify-center shadow-lg transition-all duration-300 group-hover:scale-105 group-hover:border-[#b79cff]/50 group-hover:shadow-[0_0_22px_rgba(124,92,255,0.28)] ${
              isDragOver ? 'border-[#b79cff] bg-[#7c5cff]/20' : ''
           }`}>
              {uploadMode === 'batch-mp4' ? (
                <FileVideo className="w-8 h-8 sm:w-9 sm:h-9 text-[#b79cff] group-hover:scale-110 transition-transform" />
              ) : uploadMode === 'batch-svga' ? (
                <Gift className="w-8 h-8 sm:w-9 sm:h-9 text-[#b79cff] group-hover:scale-110 transition-transform" />
              ) : (
                <UploadCloud className="w-8 h-8 sm:w-9 sm:h-9 text-[#b79cff] group-hover:scale-110 transition-transform" />
              )}
           </div>
        </div>
        
        <div className="text-center relative z-10 px-4">
          {uploadMode === 'batch-mp4' ? (
            <>
              <h3 className="text-lg sm:text-xl font-black text-[#e8e8ee] mb-1 tracking-tight">
                تحويل دفعات الفيديو الجماعية
              </h3>
              <p className="text-xs text-[#80808f] font-medium font-arabic max-w-md mx-auto">
                اسحب وأفلت أو انقر لاختيار عدة ملفات MP4 / VAP للتحويل الموحد
              </p>
            </>
          ) : uploadMode === 'batch-svga' ? (
            <>
              <h3 className="text-lg sm:text-xl font-black text-[#e8e8ee] mb-1 tracking-tight">
                استوديو هدايا SVGA الجماعي
              </h3>
              <p className="text-xs text-[#80808f] font-medium font-arabic max-w-md mx-auto">
                اسحب وأفلت ملفات SVGA أو أرشيف ZIP لمعاينة وإدارة كل هدية باستقلالية تامة
              </p>
            </>
          ) : (
            <>
              <h3 className="text-lg sm:text-xl font-black text-[#e8e8ee] mb-1 tracking-tight">
                اسحب وأفلت الملف هنا للبدء
              </h3>
              <p className="text-xs text-[#80808f] font-medium font-arabic max-w-md mx-auto">
                يدعم SVGA, VAP, PAG, MP4, WebM, Lottie و PDF · تصفح من جهازك
              </p>
              
              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-2.5">
                {['SVGA', 'VAP', 'PAG', 'MP4', 'Lottie', 'WebM', 'PDF'].map((ext) => (
                  <span key={ext} className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#13131c] text-[#b79cff] border border-[#1e1e28]">
                    {ext}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    )}

      {/* Action shortcuts below upload zone */}
      <div className="mt-2 relative z-10 w-full px-1 max-w-5xl mx-auto">
        <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
            <button
              type="button"
              onClick={(e) => { 
                e.stopPropagation(); 
                setUploadMode('universal');
                if (uploadMode === 'universal') {
                  document.getElementById('universal-format-file-input')?.click();
                }
              }}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-500/15 to-indigo-500/15 hover:from-amber-500/25 hover:to-indigo-500/25 text-amber-200 border border-amber-500/30 rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
              title="مشغل كافة صيغ الأنيميشن والفيديو الـ 15 الموحد"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>مشغل كافة الصيغ (15 صيغة)</span>
            </button>

            <div className="flex items-center justify-center gap-2 px-3.5 py-2.5 bg-[#0b1120] text-slate-400 border border-white/10 rounded-xl text-xs font-semibold">
               <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]"></span>
               <span>SVGA 1.0 & 2.0 Native</span>
            </div>
            
            {storeLink?.enabled && storeLink?.url && (
              <button 
                onClick={(e) => { e.stopPropagation(); onOpenEmbeddedPortal?.('first'); }}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0b1120] hover:bg-fuchsia-950/40 text-fuchsia-300 border border-fuchsia-500/30 hover:border-fuchsia-500/50 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm"
                title={storeLink.title || 'المتجر'}
              >
                 <ShoppingBag className="w-4 h-4 text-fuchsia-400" />
                 <span>{storeLink.title || 'المتجر'}</span>
              </button>
            )}

            {svgaEditorLink?.enabled && svgaEditorLink?.url && (
              <button 
                onClick={(e) => { e.stopPropagation(); onOpenEmbeddedPortal?.('second'); }}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0b1120] hover:bg-cyan-950/40 text-cyan-300 border border-cyan-500/30 hover:border-cyan-500/50 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm"
                title={svgaEditorLink.title || 'محرر SVGA'}
              >
                 <Layers className="w-4 h-4 text-cyan-400" />
                 <span>{svgaEditorLink.title || 'محرر SVGA'}</span>
              </button>
            )}

            {/* Dedicated RED Button for After Effects Animation Studio */}
            {onAfterEffectsStudioOpen && (
              <button 
                onClick={(e) => { e.stopPropagation(); onAfterEffectsStudioOpen(); }}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-red-600/35 via-rose-600/40 to-red-700/35 hover:from-red-600/60 hover:to-red-700/60 text-red-100 hover:text-white border-2 border-red-500/80 hover:border-red-400 rounded-xl text-xs font-black transition-all cursor-pointer shadow-[0_0_25px_rgba(239,68,68,0.5)] hover:shadow-[0_0_35px_rgba(239,68,68,0.7)] hover:scale-105 active:scale-95"
                title="استوديو ومحرر After Effects الاحترافي: تحريك، تايم لاين، مفاتيح حركة، وتصدير SVGA وAPNG"
              >
                 <Film className="w-4 h-4 text-red-300 animate-pulse" />
                 <span>استوديو After Effects الاحترافي PRO 🎬</span>
              </button>
            )}

            {/* Dedicated GOLD VIP Button for SVGA Layer Editor (استدعاء الطبقات) */}
            {onSvgaLayerEditorOpen && (
              <button 
                onClick={(e) => { e.stopPropagation(); onSvgaLayerEditorOpen(); }}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-500/30 via-yellow-500/25 to-amber-600/30 hover:from-amber-500/50 hover:to-amber-600/50 text-amber-200 hover:text-white border-2 border-amber-500/80 hover:border-amber-400 rounded-xl text-xs font-black transition-all cursor-pointer shadow-[0_0_25px_rgba(245,158,11,0.4)] hover:shadow-[0_0_35px_rgba(245,158,11,0.65)] hover:scale-105 active:scale-95"
                title="استدعاء ومحرر الطبقات الملكي (Layer Studio VIP): تحكم كامل بالماوس في الكانفاس، وتغيير الحجم والتدوير والموضع مع الحفاظ على الحركة"
              >
                 <Layers className="w-4 h-4 text-amber-400 animate-pulse" />
                 <span>استدعاء الطبقات (محرر الطبقات VIP 👑)</span>
              </button>
            )}

            {/* Dedicated Button for Image Collage & Watermark Studio */}
            {onImageCollageStudioOpen && (
              <button 
                onClick={(e) => { e.stopPropagation(); onImageCollageStudioOpen(); }}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-cyan-600/35 via-teal-600/30 to-emerald-600/35 hover:from-cyan-500/60 hover:to-emerald-600/60 text-cyan-100 hover:text-white border-2 border-cyan-400/80 hover:border-cyan-300 rounded-xl text-xs font-black transition-all cursor-pointer shadow-[0_0_25px_rgba(6,182,212,0.45)] hover:shadow-[0_0_35px_rgba(6,182,212,0.7)] hover:scale-105 active:scale-95"
                title="استوديو تجميع الصور: رفع وتجميع هدايا وإطارات وشعارات في لوحة واحدة فائقة الجودة وحمايتها بالعلامة المائية"
              >
                 <LayoutGrid className="w-4 h-4 text-cyan-300 animate-pulse" />
                 <span>استوديو تجميع الصور كـ Preview Sheets 🖼️✨</span>
              </button>
            )}

            {onAnimationManagerOpen && (
              <button 
                onClick={(e) => { e.stopPropagation(); onAnimationManagerOpen(); }}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0b1120] hover:bg-[#131d36] text-slate-200 border border-white/10 hover:border-indigo-500/30 rounded-xl text-xs font-bold transition-all cursor-pointer"
                title="مدير ومحول ملفات الأنيميشن (GIF / WebP / APNG / Lottie)"
              >
                 <Film className="w-4 h-4 text-indigo-400" />
                 <span>مدير ومحول الأنيميشن</span>
              </button>
            )}

            {onConverterOpen && (
              <button 
                onClick={(e) => { e.stopPropagation(); onConverterOpen(); }}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0b1120] hover:bg-[#131d36] text-slate-200 border border-white/10 hover:border-indigo-500/30 rounded-xl text-xs font-bold transition-all cursor-pointer"
                title="محول الفيديو المباشر"
              >
                 <Zap className="w-4 h-4 text-sky-400" />
                 <span>محول الفيديو المباشر</span>
              </button>
            )}

            {onMultiSvgaOpen && (
              <button 
                onClick={(e) => { e.stopPropagation(); onMultiSvgaOpen(); }}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0b1120] hover:bg-[#131d36] text-slate-200 border border-white/10 hover:border-indigo-500/30 rounded-xl text-xs font-bold transition-all cursor-pointer"
                title="معاينة متعددة"
              >
                 <LayoutGrid className="w-4 h-4 text-indigo-400" />
                 <span>معاينة متعددة</span>
              </button>
            )}

            {onBatchImageOpen && (
              <button 
                onClick={(e) => { e.stopPropagation(); onBatchImageOpen(); }}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0b1120] hover:bg-[#131d36] text-slate-200 border border-white/10 hover:border-indigo-500/30 rounded-xl text-xs font-bold transition-all cursor-pointer"
                title="المحول الجماعي للصور"
              >
                 <Images className="w-4 h-4 text-emerald-400" />
                 <span>المحول الجماعي للصور</span>
              </button>
            )}

            <button 
              onClick={(e) => {
                e.stopPropagation();
                const input = document.createElement('input');
                input.type = 'file';
                input.multiple = true;
                input.accept = '.pdf,.PDF,application/pdf,*/*';
                input.onchange = (ev: any) => {
                  if (ev.target.files && ev.target.files.length > 0) {
                    onUpload(Array.from(ev.target.files));
                  }
                };
                input.click();
              }}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0b1120] hover:bg-amber-950/30 text-amber-300 border border-amber-500/30 hover:border-amber-500/50 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm"
              title="فك واستخراج ملفات SVGA من PDF"
            >
               <Lock className="w-4 h-4 text-amber-400" />
               <span>فك من PDF</span>
            </button>
        </div>
      </div>
    </div>
  );
};
