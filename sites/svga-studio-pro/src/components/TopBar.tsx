import React, { useRef } from 'react';
import { ChevronDown, Globe, Download, Sparkles, Palette, Save, FolderOpen, Wand2, Undo2, Redo2, FilePlus2 } from 'lucide-react';
import type { ExportQualityMode, Locale } from '../types/svga';
import { UI_STRINGS } from '../utils/i18n';

interface TopBarProps {
  locale: Locale;
  onLocaleChange: (loc: Locale) => void;
  qualityMode: ExportQualityMode;
  onQualityModeChange: (mode: ExportQualityMode) => void;
  onExportSvga: () => void;
  isExporting: boolean;
  themeAccent: string;
  onOpenThemeCustomizer: () => void;
  onSaveProject?: () => void;
  onOpenProjectFile?: (file: File) => void;
  onOpenAiEffects?: () => void;
  onOpenSourcePicker?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  locale,
  onLocaleChange,
  qualityMode,
  onQualityModeChange,
  onExportSvga,
  isExporting,
  themeAccent,
  onOpenThemeCustomizer,
  onSaveProject,
  onOpenProjectFile,
  onOpenAiEffects,
  onOpenSourcePicker,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
}) => {
  const t = UI_STRINGS[locale];
  const openFileRef = useRef<HTMLInputElement | null>(null);

  const saveLabel = locale === 'ar' ? 'حفظ المشروع' : locale === 'en' ? 'Save Project' : '保存工程';
  const openLabel = locale === 'ar' ? 'فتح مشروع' : locale === 'en' ? 'Open Project' : '打开工程';
  const aiEffectsLabel =
    locale === 'ar' ? 'إضافة التأثيرات الذكية' : locale === 'en' ? 'AI Effects' : 'AI 特效助手';
  const sourcePickerLabel =
    locale === 'ar' ? 'استخراج من ملف' : locale === 'en' ? 'Pick Layers' : '提取图层';
  const undoLabel = locale === 'ar' ? 'تراجع (Ctrl+Z)' : locale === 'en' ? 'Undo (Ctrl+Z)' : '撤销';
  const redoLabel = locale === 'ar' ? 'إعادة (Ctrl+Y)' : locale === 'en' ? 'Redo (Ctrl+Y)' : '重做';

  return (
    <header className="h-11 shrink-0 bg-[#0d0d12] border-b border-[#1e1e28] px-3 flex items-center justify-between gap-3 select-none">
      <div className="flex items-center gap-2 shrink-0">
        <div className="theme-brand-badge w-7 h-7 rounded-md bg-gradient-to-br from-[#7c5cff] to-[#a855f7] flex items-center justify-center shadow-sm shadow-purple-950/60">
          <Sparkles className="w-4 h-4 text-white" aria-hidden="true" />
        </div>
        <h1 className="text-[13.5px] font-bold tracking-tight text-white whitespace-nowrap">
          {t.appTitle}
        </h1>
      </div>

      <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
        {onOpenSourcePicker && (
          <button
            type="button"
            data-testid="open-source-picker-btn"
            onClick={onOpenSourcePicker}
            title={sourcePickerLabel}
            className="h-8 px-2.5 rounded-md bg-[#122238] hover:bg-[#19304f] border border-sky-400/50 text-[11.5px] font-bold text-sky-100 hover:text-white flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
            <span>{sourcePickerLabel}</span>
          </button>
        )}

        {onOpenAiEffects && (
          <button
            type="button"
            data-testid="open-ai-effects-btn"
            onClick={onOpenAiEffects}
            title={aiEffectsLabel}
            className="h-8 px-2.5 rounded-md bg-gradient-to-r from-[#7c5cff]/90 to-[#a855f7]/90 hover:from-[#8d70ff] hover:to-[#b86cff] border border-purple-300/35 text-[11.5px] font-bold text-white flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-sm shadow-purple-950/60"
          >
            <Wand2 className="w-3.5 h-3.5 text-white" aria-hidden="true" />
            <span>{aiEffectsLabel}</span>
          </button>
        )}

        {(onUndo || onRedo) && (
          <div className="flex items-center gap-1 shrink-0">
            {onUndo && (
              <button
                type="button"
                data-testid="undo-btn"
                onClick={onUndo}
                disabled={!canUndo}
                title={undoLabel}
                aria-label={undoLabel}
                className="h-8 w-8 rounded-md bg-[#14141c] hover:bg-[#1e1e2b] disabled:opacity-35 border border-[#1e1e28] text-slate-200 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {onRedo && (
              <button
                type="button"
                data-testid="redo-btn"
                onClick={onRedo}
                disabled={!canRedo}
                title={redoLabel}
                aria-label={redoLabel}
                className="h-8 w-8 rounded-md bg-[#14141c] hover:bg-[#1e1e2b] disabled:opacity-35 border border-[#1e1e28] text-slate-200 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {onSaveProject && (
          <button
            type="button"
            data-testid="save-project-btn"
            onClick={onSaveProject}
            title={saveLabel}
            className="h-8 px-2.5 rounded-md bg-[#12201b] hover:bg-[#193028] border border-emerald-500/45 text-[11.5px] font-semibold text-emerald-200 hover:text-white flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            <span>{saveLabel}</span>
          </button>
        )}

        {onOpenProjectFile && (
          <>
            <input
              ref={openFileRef}
              type="file"
              accept=".json,.svga-project.json,application/json,.svga"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onOpenProjectFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              data-testid="open-project-btn"
              onClick={() => openFileRef.current?.click()}
              title={
                locale === 'ar'
                  ? 'فتح مشروع (.svga مع فصل كل القطع والطبقات للتحكم بها أو .json)'
                  : locale === 'en'
                  ? 'Open Project (.svga with full layer extraction or .json)'
                  : '打开工程（支持 .svga 自动拆解图层或 .json）'
              }
              className="h-8 px-2.5 rounded-md bg-[#161c2c] hover:bg-[#1f2840] border border-sky-500/40 text-[11.5px] font-semibold text-sky-200 hover:text-white flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              <span>{openLabel}</span>
            </button>
          </>
        )}

        <button
          type="button"
          data-testid="open-theme-customizer-btn"
          onClick={onOpenThemeCustomizer}
          title={t.siteTheme}
          className="h-8 px-2.5 rounded-md bg-[#14141c] hover:bg-[#1d1d29] border border-[#1e1e28] hover:border-[#7c5cff]/50 text-[12px] font-medium text-slate-200 hover:text-white flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <Palette className="w-3.5 h-3.5 text-[#a855f7]" aria-hidden="true" />
          <span>{t.siteTheme}</span>
          <span
            className="theme-swatch w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
            style={{ backgroundColor: themeAccent }}
            aria-hidden="true"
          />
        </button>

        <div className="relative flex items-center">
          <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" aria-hidden="true" />
          <select
            aria-label="Language"
            value={locale}
            onChange={(e) => onLocaleChange(e.target.value as Locale)}
            className="h-8 pl-7 pr-6 rounded-md bg-[#14141c] border border-[#1e1e28] text-[12px] text-slate-200 hover:border-[#7c5cff]/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7c5cff] appearance-none cursor-pointer"
          >
            <option value="ar">العربية</option>
            <option value="en">EN</option>
            <option value="zh">中文</option>
          </select>
          <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 pointer-events-none" aria-hidden="true" />
        </div>

        <div className="relative flex items-center">
          <select
            aria-label="Export Quality Mode"
            value={qualityMode}
            onChange={(e) => onQualityModeChange(e.target.value as ExportQualityMode)}
            className="h-8 pl-3 pr-7 rounded-md bg-[#14141c] border border-[#1e1e28] text-[12px] text-slate-200 hover:border-[#7c5cff]/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7c5cff] appearance-none cursor-pointer whitespace-nowrap"
          >
            <option value="high">{t.exportHigh}</option>
            <option value="balanced">{t.exportBalanced}</option>
            <option value="compact">{t.exportCompact}</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 pointer-events-none" aria-hidden="true" />
        </div>

        <button
          type="button"
          onClick={onExportSvga}
          disabled={isExporting}
          className="theme-export-cta h-8 px-3.5 rounded-md bg-[#7c5cff] text-white hover:bg-[#8d70ff] active:scale-[0.98] disabled:opacity-60 text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-sm shadow-purple-950/60"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isExporting ? '...' : t.exportSvga}</span>
        </button>
      </div>
    </header>
  );
};
