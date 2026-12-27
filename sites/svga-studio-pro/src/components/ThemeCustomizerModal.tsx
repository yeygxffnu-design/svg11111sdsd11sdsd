import React, { useEffect } from 'react';
import { X, Palette, RotateCcw, Shuffle, Check, Sparkles } from 'lucide-react';
import type { Locale } from '../types/svga';
import {
  DEFAULT_SITE_THEME,
  QUICK_ACCENT_SWATCHES,
  SITE_THEME_PRESETS,
  generateHarmoniousRandomTheme,
  isDefaultSiteTheme,
  normalizeHexColor,
  type SiteThemeConfig,
} from '../utils/themeEngine';

interface ThemeCustomizerModalProps {
  locale: Locale;
  theme: SiteThemeConfig;
  onChangeTheme: (next: SiteThemeConfig) => void;
  onClose: () => void;
}

type ColorFieldKey = 'bg' | 'surface' | 'elevated' | 'border' | 'accent' | 'text';

const COLOR_FIELDS: Array<{
  key: ColorFieldKey;
  label: Record<Locale, string>;
}> = [
  { key: 'bg', label: { ar: 'الخلفية الرئيسية', en: 'Main Background', zh: '主背景色' } },
  { key: 'surface', label: { ar: 'الألواح والقوائم', en: 'Panels & Header', zh: '面板与顶栏' } },
  { key: 'elevated', label: { ar: 'البطاقات والحقول', en: 'Cards & Inputs', zh: '卡片与输入框' } },
  { key: 'border', label: { ar: 'الحدود والفواصل', en: 'Borders & Lines', zh: '边框与分割线' } },
  { key: 'accent', label: { ar: 'اللون الرئيسي والأزرار', en: 'Primary Accent', zh: '主色调 / 按钮' } },
  { key: 'text', label: { ar: 'لون النصوص', en: 'Text Color', zh: '文字颜色' } },
];

export const ThemeCustomizerModal: React.FC<ThemeCustomizerModalProps> = ({
  locale,
  theme,
  onChangeTheme,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isAr = locale === 'ar';
  const copy = {
    title:
      locale === 'ar'
        ? 'تخصيص ألوان الموقع'
        : locale === 'en'
        ? 'Customize Site Colors'
        : '自定义界面配色',
    subtitle:
      locale === 'ar'
        ? 'اختر ثيماً جاهزاً أو عدّل كل لون بحرية مع معاينة فورية'
        : locale === 'en'
        ? 'Pick a preset or fine-tune every color with live preview'
        : '选择预设主题或自由调整每项颜色，实时生效并自动保存',
    presetsTitle:
      locale === 'ar' ? 'ثيمات جاهزة' : locale === 'en' ? 'Studio Presets' : '精选主题',
    quickAccent:
      locale === 'ar'
        ? 'لون رئيسي سريع'
        : locale === 'en'
        ? 'Quick Accent'
        : '快捷主色调',
    customColors:
      locale === 'ar'
        ? 'ألوان مخصصة'
        : locale === 'en'
        ? 'Custom Colors'
        : '自由自定义颜色',
    randomBtn:
      locale === 'ar'
        ? 'توليد ألوان متناسقة'
        : locale === 'en'
        ? 'Surprise Palette'
        : '随机协调配色',
    resetBtn:
      locale === 'ar'
        ? 'استعادة الافتراضي'
        : locale === 'en'
        ? 'Reset Default'
        : '恢复默认',
    autoSaved:
      locale === 'ar'
        ? 'يتم الحفظ تلقائياً'
        : locale === 'en'
        ? 'Auto-saved'
        : '已自动保存',
  };

  const handleFieldChange = (key: ColorFieldKey, rawValue: string) => {
    const normalized = normalizeHexColor(rawValue, theme[key]);
    onChangeTheme({
      ...theme,
      id: 'custom',
      [key]: normalized,
    });
  };

  const isDefault = isDefaultSiteTheme(theme);

  return (
    <div
      className="fixed inset-0 z-50 pointer-events-none flex justify-end items-start p-3 pt-14"
      onClick={onClose}
    >
      {/* Subtle transparent click-away catcher without darkening the live preview */}
      <div
        className="fixed inset-0 pointer-events-auto bg-black/20"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        data-testid="theme-customizer-modal"
        dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 pointer-events-auto w-full max-w-[376px] max-h-[calc(100vh-4.5rem)] overflow-y-auto rounded-xl bg-[#151822] border border-[#2d3348] shadow-[0_24px_70px_rgba(0,0,0,0.65)] text-slate-100"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#242836] flex items-center justify-between gap-3 sticky top-0 bg-[#151822]/95 backdrop-blur-sm z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="theme-swatch w-7 h-7 rounded-lg flex items-center justify-center shrink-0 shadow-sm"
              style={{ backgroundColor: theme.accent }}
            >
              <Palette className="w-4 h-4 text-white drop-shadow-xs" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[13.5px] font-bold leading-tight truncate">{copy.title}</h2>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">{copy.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close theme customizer"
            className="w-7 h-7 rounded-md hover:bg-[#252938] text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Curated Presets Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-semibold text-slate-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                {copy.presetsTitle}
              </span>
              <span className="text-[10.5px] text-slate-400">{copy.autoSaved}</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {SITE_THEME_PRESETS.map((preset) => {
                const active =
                  theme.bg.toLowerCase() === preset.bg.toLowerCase() &&
                  theme.surface.toLowerCase() === preset.surface.toLowerCase() &&
                  theme.accent.toLowerCase() === preset.accent.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`theme-preset-${preset.id}`}
                    onClick={() =>
                      onChangeTheme({
                        id: preset.id,
                        bg: preset.bg,
                        surface: preset.surface,
                        elevated: preset.elevated,
                        border: preset.border,
                        accent: preset.accent,
                        text: preset.text,
                      })
                    }
                    className={`px-2.5 py-2 rounded-lg border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-[#1f2438] border-[#3b82f6] ring-1 ring-blue-500/40'
                        : 'bg-[#1a1d28] border-[#282d3f] hover:border-[#3c4154]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex items-center -space-x-1 shrink-0" dir="ltr">
                        <span
                          className="theme-swatch w-3.5 h-3.5 rounded-full border border-white/25"
                          style={{ backgroundColor: preset.bg }}
                        />
                        <span
                          className="theme-swatch w-3.5 h-3.5 rounded-full border border-white/25"
                          style={{ backgroundColor: preset.surface }}
                        />
                        <span
                          className="theme-swatch w-3.5 h-3.5 rounded-full border border-white/40"
                          style={{ backgroundColor: preset.accent }}
                        />
                      </span>
                      <span className="text-[11.5px] font-medium truncate">
                        {preset.label[locale]}
                      </span>
                    </div>
                    {active && <Check className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Accent Strip */}
          <div className="space-y-2 pt-1 border-t border-[#242836]">
            <span className="block text-[11.5px] font-semibold text-slate-300">
              {copy.quickAccent}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {QUICK_ACCENT_SWATCHES.map((swatch) => {
                const isSelected = theme.accent.toLowerCase() === swatch.toLowerCase();
                return (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={`Set accent color ${swatch}`}
                    onClick={() => handleFieldChange('accent', swatch)}
                    className={`theme-swatch w-6 h-6 rounded-full cursor-pointer transition-transform hover:scale-110 flex items-center justify-center ${
                      isSelected ? 'ring-2 ring-white ring-offset-2 ring-offset-[#151822] scale-110' : 'border border-white/25'
                    }`}
                    style={{ backgroundColor: swatch }}
                  >
                    {isSelected && <Check className="w-3 h-3 text-white drop-shadow" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6 Precision Color Pickers */}
          <div className="space-y-2 pt-1 border-t border-[#242836]">
            <span className="block text-[11.5px] font-semibold text-slate-300">
              {copy.customColors}
            </span>

            <div className="space-y-2">
              {COLOR_FIELDS.map((field) => {
                const val = theme[field.key];
                return (
                  <div
                    key={field.key}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#1a1d28] border border-[#282d3f]"
                  >
                    <label
                      htmlFor={`theme-color-${field.key}`}
                      className="text-[12px] text-slate-200 font-medium truncate cursor-pointer"
                    >
                      {field.label[locale]}
                    </label>

                    <div className="flex items-center gap-2 shrink-0" dir="ltr">
                      <input
                        type="text"
                        aria-label={`${field.key} hex`}
                        value={val.toUpperCase()}
                        onChange={(e) => {
                          const next = e.target.value;
                          if (/^#?[0-9a-fA-F]{6}$/.test(next.trim())) {
                            handleFieldChange(field.key, next);
                          }
                        }}
                        className="w-[72px] h-7 px-1.5 rounded bg-[#0f1119] border border-[#2b3044] font-mono text-[11px] text-slate-200 text-center focus:outline-none focus:border-blue-500"
                      />
                      <label className="relative w-7 h-7 rounded-md overflow-hidden border border-white/25 cursor-pointer shrink-0">
                        <span
                          className="theme-swatch block w-full h-full"
                          style={{ backgroundColor: val }}
                        />
                        <input
                          id={`theme-color-${field.key}`}
                          data-testid={`theme-picker-${field.key}`}
                          type="color"
                          value={val}
                          onChange={(e) => handleFieldChange(field.key, e.target.value)}
                          className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center gap-2 pt-2 border-t border-[#242836]">
            <button
              type="button"
              data-testid="theme-random-btn"
              onClick={() => onChangeTheme(generateHarmoniousRandomTheme())}
              className="flex-1 h-8.5 px-3 rounded-lg bg-[#2563eb] hover:bg-blue-500 text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>{copy.randomBtn}</span>
            </button>

            <button
              type="button"
              data-testid="theme-reset-btn"
              disabled={isDefault}
              onClick={() => onChangeTheme({ ...DEFAULT_SITE_THEME })}
              className="h-8.5 px-3 rounded-lg bg-[#1d202b] hover:bg-[#272b3a] disabled:opacity-45 border border-[#2d3142] text-[12px] font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{copy.resetBtn}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
