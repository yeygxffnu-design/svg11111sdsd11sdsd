import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Star, Crown, ExternalLink, ShoppingBag, Layers, Globe, Sparkles, Calendar, Clock, AlertTriangle, AlertCircle, ShieldCheck, User, LayoutGrid, Image as ImageIcon, Eye } from 'lucide-react';
import { Uploader, UploadMode } from './Uploader';
import { UserRecord, AppSettings, CustomExternalLink } from '../types';
import { TOOLS_REGISTRY, CATEGORIES_CONFIG, ToolCategory, ToolRegistryItem } from '../config/toolsRegistry';
import { useStarredTools } from '../utils/starredTools';
import { useLanguage } from '../contexts/LanguageContext';
import { calculateSubscriptionInfo } from '../utils/subscriptionUtils';
import { FeaturePreviewModal } from './FeaturePreviewModal';
import { useThemeDimensions } from '../contexts/ThemeDimensionsContext';
import { PWAAndroidActionButtons } from './PWAAndroidActionButtons';

interface DashboardProps {
  onUpload: (files: File[], mode?: UploadMode) => void;
  onAction: (actionKey: string) => void;
  onUniversalPlay?: (file: File) => void;
  currentUser?: UserRecord | null;
  settings?: AppSettings | null;
  onOpenVipModal?: () => void;
  onOpenProfile?: () => void;
  onOpenEmbeddedPortal?: (tabId: 'first' | 'second' | string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ 
  onUpload, 
  onAction, 
  onUniversalPlay,
  currentUser,
  settings,
  onOpenVipModal,
  onOpenProfile,
  onOpenEmbeddedPortal
}) => {
  const { isStarred, toggleStar } = useStarredTools();
  const { language, dir } = useLanguage();
  const [previewTool, setPreviewTool] = useState<ToolRegistryItem | null>(null);
  const { activeThemeConfig } = useThemeDimensions();

  const subInfo = useMemo(() => {
    return currentUser ? calculateSubscriptionInfo(currentUser) : null;
  }, [currentUser]);

  const isUserVip = true;

  const isToolVip = (_tool: ToolRegistryItem) => false;

  const isFeatureAllowed = (_featureAccessKey: string) => true;

  // Filter tools based on user access from central TOOLS_REGISTRY
  const allowedTools = TOOLS_REGISTRY.filter(tool => isFeatureAllowed(tool.featureAccessKey));

  const filteredCategories = (['svga', 'image', 'audio', 'batch', 'store'] as ToolCategory[]).map(catId => {
    const config = CATEGORIES_CONFIG[catId];
    const catTools = allowedTools.filter(t => t.category === catId);
    return {
      id: catId,
      label: config.label,
      icon: config.icon,
      color: config.color,
      hoverColor: config.hoverColor,
      borderColor: config.borderColor,
      textColor: config.textColor,
      tools: catTools
    };
  }).filter(cat => cat.tools.length > 0);

  // External Links defined by Admin in Settings
  const externalLinksConfig = settings?.externalLinks;
  const storeLink = externalLinksConfig?.storeLink;
  const svgaEditorLink = externalLinksConfig?.svgaEditorLink;
  const customLinks = (externalLinksConfig?.customLinks || []).filter(l => l.enabled && l.url);

  const hasConfiguredExternalLinks = 
    (storeLink?.enabled && storeLink?.url) ||
    (svgaEditorLink?.enabled && svgaEditorLink?.url) ||
    customLinks.length > 0;

  const handleOpenExternalUrl = (url: string, newTab: boolean = true) => {
    if (!url) return;
    const formattedUrl = url.startsWith('http://') || url.startsWith('https://') ? url : `https://${url}`;
    if (newTab) {
      window.open(formattedUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = formattedUrl;
    }
  };

  return (
    <div className="w-full flex justify-center pb-12 pt-0.5 px-1 sm:px-2 font-sans" dir={dir}>
      <div className="w-full flex flex-col gap-6 sm:gap-8">
        
        {/* Main Hero / Uploader Section */}
        <section 
          className="relative w-full rounded-2xl sm:rounded-3xl p-1 sm:p-2 border shadow-[0_18px_48px_rgba(0,0,0,0.65)] backdrop-blur-2xl animate-fade-in overflow-hidden group transition-all duration-500"
          style={{
            backgroundColor: activeThemeConfig?.cardBg || 'rgba(13, 13, 18, 0.94)',
            borderColor: activeThemeConfig?.borderColor || '#1e1e28',
            boxShadow: `0 18px 48px rgba(0,0,0,0.65), 0 0 36px ${activeThemeConfig?.glowColor || 'rgba(124,92,255,0.18)'}`
          }}
        >
            {/* Dynamic luxury ambient glows matching active theme */}
            <div 
              className="absolute top-[-25%] left-[25%] w-[55%] h-[50%] blur-[120px] rounded-full mix-blend-screen pointer-events-none opacity-25 transition-colors duration-500"
              style={{ backgroundColor: activeThemeConfig?.primaryColor || '#7c5cff' }}
            />
            <div 
              className="absolute bottom-[-25%] right-[25%] w-[55%] h-[50%] blur-[120px] rounded-full mix-blend-screen pointer-events-none opacity-20 transition-colors duration-500"
              style={{ backgroundColor: activeThemeConfig?.accentColor || '#b79cff' }}
            />
            
            <div className="text-center mt-3 sm:mt-4 mb-3 sm:mb-4 flex flex-col items-center gap-1.5 sm:gap-2 relative z-10 w-full px-3">
              {/* Official Site Logo Emblem */}
              {settings?.logoUrl ? (
                <div className="relative flex items-center justify-center group cursor-pointer">
                  <div 
                    className="absolute inset-0 rounded-full blur-xl pointer-events-none scale-125 group-hover:scale-150 transition-all duration-500" 
                    style={{ background: `radial-gradient(circle, ${activeThemeConfig?.glowColor || 'rgba(124,92,255,0.28)'} 0%, transparent 70%)` }}
                  />
                  <img 
                    src={settings.logoUrl || "../logo.png"} 
                    alt={settings?.appName || "Logo"} 
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.dataset.fbApplied) {
                        img.dataset.fbApplied = '1';
                        img.src = '../logo.png';
                      } else {
                        img.style.display = 'none';
                      }
                    }}
                    className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow-[0_8px_20px_rgba(124,92,255,0.35)] group-hover:scale-105 transition-all duration-300 relative z-10" 
                  />
                </div>
              ) : (
                <div className="relative flex items-center justify-center">
                  <div 
                    className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl flex items-center justify-center shadow-lg border border-[#1e1e28] transition-all duration-400"
                    style={{
                      background: 'linear-gradient(135deg, #7c5cff, #5a2fd0)',
                      boxShadow: `0 0 22px ${activeThemeConfig?.glowColor || 'rgba(124,92,255,0.35)'}`
                    }}
                  >
                    <span className="text-white font-black text-2xl sm:text-3xl">{activeThemeConfig?.iconSymbol || '⚡'}</span>
                  </div>
                </div>
              )}

              <div 
                className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full border text-[11px] font-bold shadow-sm transition-colors duration-400"
                style={{
                  backgroundColor: 'rgba(124, 92, 255, 0.14)',
                  borderColor: 'rgba(183, 156, 255, 0.35)',
                  color: activeThemeConfig?.accentColor || '#b79cff'
                }}
              >
                <Sparkles className="w-3 h-3 animate-pulse" style={{ color: activeThemeConfig?.accentColor || '#b79cff' }} />
                <span>منظومة متكاملة لمعالجة وتحويل الوسائط الرقمية</span>
              </div>
              
              <h1 
                className="text-2xl sm:text-3xl md:text-4xl font-black text-[#e8e8ee] tracking-tight leading-tight"
                style={{
                  textShadow: `0 0 28px ${activeThemeConfig?.glowColor || 'rgba(124,92,255,0.28)'}`
                }}
              >
                 {settings?.appName?.trim() || "SVGA Genius Studio"}
              </h1>
              <p className="text-[#80808f] font-medium text-xs sm:text-[13px] tracking-wide max-w-2xl">
                 استوديو احترافي فائق السرعة لمعاينة، تحرير، ضغط، وتحويل ملفات الأنيميشن والفيديو
              </p>

              {/* Prominent Project/App Download & Install + Open File Bar */}
              <div className="mt-1 w-full flex justify-center">
                <PWAAndroidActionButtons
                  variant="hero"
                  onOpenFile={(files) => onUpload(files)}
                />
              </div>
            </div>
            
            <div className="relative z-10 px-2 sm:px-5 pb-4 sm:pb-5">
                <Uploader 
                    onUpload={onUpload} 
                    isUploading={false}
                    onUniversalPlay={onUniversalPlay}
                    onAfterEffectsStudioOpen={isFeatureAllowed('afterEffectsStudio') ? () => onAction('afterEffectsStudio') : undefined}
                    onSvgaLayerEditorOpen={isFeatureAllowed('svgaLayerEditor') ? () => onAction('svgaLayerEditor') : undefined}
                    onImageCollageStudioOpen={isFeatureAllowed('imageCollageStudio') ? () => onAction('imageCollageStudio') : undefined}
                    onAnimationManagerOpen={isFeatureAllowed('animationManager') ? () => onAction('animationManager') : undefined}
                    onConverterOpen={isFeatureAllowed('videoConverter') ? () => onAction('videoConverter') : undefined}
                    onMultiSvgaOpen={isFeatureAllowed('multiSvga') ? () => onAction('multiSvga') : undefined}
                    onBatchImageOpen={isFeatureAllowed('batchImageProcessor') ? () => onAction('batchImageOpen') : undefined}
                    onOpenEmbeddedPortal={onOpenEmbeddedPortal ? (tabId) => onOpenEmbeddedPortal(tabId || 'first') : undefined}
                    externalLinksConfig={externalLinksConfig}
                />
            </div>
        </section>

        {/* Configured External Links Section */}
        {hasConfiguredExternalLinks && (
          <motion.section 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.6, ease: "easeOut" }}
            className="flex flex-col gap-8"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-5 px-4 relative">
              <div className="absolute bottom-0 right-0 w-1/3 h-[2px] bg-gradient-to-l from-transparent via-cyan-500/40 to-transparent"></div>
              <div className="flex items-center gap-4">
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-cyan-500/10 to-indigo-600/10 border border-cyan-500/30 shadow-xl text-cyan-400 backdrop-blur-md">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-2xl sm:text-3xl font-black text-white font-arabic tracking-wide flex items-center gap-3">
                    المواقع والروابط المدمجة
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-sans">
                      Integrated In-App
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    فتح مباشر وفوري داخل الصفحة بأعلى درجات الأمان والسرعة
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-6 px-1 sm:px-2">
              {/* 1. اختيار المتجر إذا تم تفعيله */}
              {storeLink?.enabled && storeLink?.url && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenEmbeddedPortal ? onOpenEmbeddedPortal('first') : handleOpenExternalUrl(storeLink.url, storeLink.openInNewTab !== false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      if (onOpenEmbeddedPortal) onOpenEmbeddedPortal('first');
                      else handleOpenExternalUrl(storeLink.url, storeLink.openInNewTab !== false);
                    }
                  }}
                  className="group relative text-start flex flex-col items-start gap-3 sm:gap-5 p-4 sm:p-7 rounded-[1.5rem] sm:rounded-[2rem] glass-panel transition-all duration-300 cursor-pointer overflow-hidden hover:-translate-y-1.5 border-fuchsia-500/40 hover:border-fuchsia-400 shadow-[0_0_20px_rgba(217,70,239,0.15)] hover:shadow-[0_0_35px_rgba(217,70,239,0.3)] bg-gradient-to-b from-[#180a22]/90 to-[#090e1c]/80"
                >
                  <span className="absolute top-3 sm:top-5 right-3 sm:right-5 px-2.5 py-0.5 rounded-full bg-fuchsia-500/20 border border-fuchsia-500/40 text-fuchsia-300 text-[10px] sm:text-xs font-black flex items-center gap-1 z-20">
                    <Sparkles className="w-3 h-3" />
                    <span>{storeLink.badge || 'الصفحة الأولى'}</span>
                  </span>

                  <div className="absolute inset-0 bg-gradient-to-br from-fuchsia-500/15 to-purple-600/15 opacity-0 group-hover:opacity-100 transition-all duration-500 pointer-events-none"></div>

                  <div className="relative z-10 p-3 sm:p-4 rounded-xl sm:rounded-2xl transition-all duration-300 group-hover:scale-105 shadow-[0_8px_16px_rgba(0,0,0,0.4)] border bg-gradient-to-br from-fuchsia-500/30 to-purple-600/30 text-white border-white/20">
                    <ShoppingBag className="w-6 h-6 sm:w-7 sm:h-7 drop-shadow-md text-fuchsia-300" />
                  </div>

                  <div className="relative z-10 flex flex-col gap-2 sm:gap-3 w-full h-full flex-grow">
                    <h3 className="text-sm sm:text-lg md:text-xl font-black text-white group-hover:text-fuchsia-300 transition-colors drop-shadow-md">
                      {storeLink.title || 'المتجر'}
                    </h3>

                    <div className="hidden sm:flex flex-col gap-2.5 mt-auto">
                      <div className="bg-[#070A12]/60 p-3 rounded-xl border border-white/5 shadow-inner group-hover:bg-[#070A12]/40 transition-colors backdrop-blur-sm">
                        <p className="text-[11px] sm:text-[13px] leading-relaxed font-bold text-slate-300">
                          {storeLink.desc || 'فتح موقع المتجر واستعراض القوالب والملفات'}
                        </p>
                      </div>
                      <div className="bg-fuchsia-500/10 p-2 rounded-xl border border-fuchsia-500/20 flex items-center gap-2 text-fuchsia-300 text-xs font-bold">
                        <Sparkles className="w-3.5 h-3.5 flex-shrink-0 text-fuchsia-400" />
                        <span>فتح مباشر داخل الصفحة</span>
                      </div>
                    </div>
                  </div>

                  <div className="hidden sm:block absolute top-6 left-6 opacity-0 group-hover:opacity-100 transition-all duration-300 translate-x-3 group-hover:translate-x-0">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-fuchsia-600 to-purple-500 text-white flex items-center justify-center shadow-[0_0_15px_rgba(217,70,239,0.6)] border border-white/20">
                      <ArrowLeft className="w-4 h-4 -rotate-45 group-hover:rotate-0 transition-transform duration-300" />
                    </div>
                  </div>
                </div>
              )}

              {/* 2. اختيار محرر SVGA إذا تم تفعيله */}
              {svgaEditorLink?.enabled && svgaEditorLink?.url && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenEmbeddedPortal ? onOpenEmbeddedPortal('second') : handleOpenExternalUrl(svgaEditorLink.url, svgaEditorLink.openInNewTab !== false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      if (onOpenEmbeddedPortal) onOpenEmbeddedPortal('second');
                      else handleOpenExternalUrl(svgaEditorLink.url, svgaEditorLink.openInNewTab !== false);
                    }
                  }}
                  className="group relative text-start flex flex-col items-start gap-3 sm:gap-5 p-4 sm:p-7 rounded-[1.5rem] sm:rounded-[2rem] glass-panel transition-all duration-300 cursor-pointer overflow-hidden hover:-translate-y-1.5 border-cyan-500/40 hover:border-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.15)] hover:shadow-[0_0_35px_rgba(6,182,212,0.3)] bg-gradient-to-b from-[#091a24]/90 to-[#090e1c]/80"
                >
                  <span className="absolute top-3 sm:top-5 right-3 sm:right-5 px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[10px] sm:text-xs font-black flex items-center gap-1 z-20">
                    <Sparkles className="w-3 h-3" />
                    <span>{svgaEditorLink.badge || 'الصفحة الثانية'}</span>
                  </span>

                  <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/15 to-blue-600/15 opacity-0 group-hover:opacity-100 transition-all duration-500 pointer-events-none"></div>

                  <div className="relative z-10 p-3 sm:p-4 rounded-xl sm:rounded-2xl transition-all duration-300 group-hover:scale-105 shadow-[0_8px_16px_rgba(0,0,0,0.4)] border bg-gradient-to-br from-cyan-500/30 to-blue-600/30 text-white border-white/20">
                    <Layers className="w-6 h-6 sm:w-7 sm:h-7 drop-shadow-md text-cyan-300" />
                  </div>

                  <div className="relative z-10 flex flex-col gap-2 sm:gap-3 w-full h-full flex-grow">
                    <h3 className="text-sm sm:text-lg md:text-xl font-black text-white group-hover:text-cyan-300 transition-colors drop-shadow-md">
                      {svgaEditorLink.title || 'محرر ومصمم SVGA'}
                    </h3>

                    <div className="hidden sm:flex flex-col gap-2.5 mt-auto">
                      <div className="bg-[#070A12]/60 p-3 rounded-xl border border-white/5 shadow-inner group-hover:bg-[#070A12]/40 transition-colors backdrop-blur-sm">
                        <p className="text-[11px] sm:text-[13px] leading-relaxed font-bold text-slate-300">
                          {svgaEditorLink.desc || 'فتح محرر ومصمم ملفات SVGA'}
                        </p>
                      </div>
                      <div className="bg-cyan-500/10 p-2 rounded-xl border border-cyan-500/20 flex items-center gap-2 text-cyan-300 text-xs font-bold">
                        <Sparkles className="w-3.5 h-3.5 flex-shrink-0 text-cyan-400" />
                        <span>فتح مباشر داخل الصفحة</span>
                      </div>
                    </div>
                  </div>

                  <div className="hidden sm:block absolute top-6 left-6 opacity-0 group-hover:opacity-100 transition-all duration-300 translate-x-3 group-hover:translate-x-0">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-600 to-blue-500 text-white flex items-center justify-center shadow-[0_0_15px_rgba(6,182,212,0.6)] border border-white/20">
                      <ArrowLeft className="w-4 h-4 -rotate-45 group-hover:rotate-0 transition-transform duration-300" />
                    </div>
                  </div>
                </div>
              )}

              {/* 3. الروابط الخارجية الإضافية المخصصة */}
              {customLinks.map((link) => (
                <div
                  key={link.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenEmbeddedPortal ? onOpenEmbeddedPortal(link.id) : handleOpenExternalUrl(link.url, link.openInNewTab !== false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      if (onOpenEmbeddedPortal) onOpenEmbeddedPortal(link.id);
                      else handleOpenExternalUrl(link.url, link.openInNewTab !== false);
                    }
                  }}
                  className="group relative text-start flex flex-col items-start gap-3 sm:gap-5 p-4 sm:p-7 rounded-[1.5rem] sm:rounded-[2rem] glass-panel transition-all duration-300 cursor-pointer overflow-hidden hover:-translate-y-1.5 border-indigo-500/40 hover:border-indigo-400 shadow-[0_0_20px_rgba(99,102,241,0.15)] hover:shadow-[0_0_35px_rgba(99,102,241,0.3)] bg-gradient-to-b from-[#100d26]/90 to-[#090e1c]/80"
                >
                  <span className="absolute top-3 sm:top-5 right-3 sm:right-5 px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 text-[10px] sm:text-xs font-black flex items-center gap-1 z-20">
                    <Sparkles className="w-3 h-3" />
                    <span>{link.badge || 'رابط مخصص'}</span>
                  </span>

                  <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/15 to-purple-600/15 opacity-0 group-hover:opacity-100 transition-all duration-500 pointer-events-none"></div>

                  <div className="relative z-10 p-3 sm:p-4 rounded-xl sm:rounded-2xl transition-all duration-300 group-hover:scale-105 shadow-[0_8px_16px_rgba(0,0,0,0.4)] border bg-gradient-to-br from-indigo-500/30 to-purple-600/30 text-white border-white/20">
                    <Globe className="w-6 h-6 sm:w-7 sm:h-7 drop-shadow-md text-indigo-300" />
                  </div>

                  <div className="relative z-10 flex flex-col gap-2 sm:gap-3 w-full h-full flex-grow">
                    <h3 className="text-sm sm:text-lg md:text-xl font-black text-white group-hover:text-indigo-300 transition-colors drop-shadow-md">
                      {link.title}
                    </h3>

                    <div className="hidden sm:flex flex-col gap-2.5 mt-auto">
                      <div className="bg-[#070A12]/60 p-3 rounded-xl border border-white/5 shadow-inner group-hover:bg-[#070A12]/40 transition-colors backdrop-blur-sm">
                        <p className="text-[11px] sm:text-[13px] leading-relaxed font-bold text-slate-300">
                          {link.desc || 'فتح الرابط المخصص'}
                        </p>
                      </div>
                      <div className="bg-indigo-500/10 p-2 rounded-xl border border-indigo-500/20 flex items-center gap-2 text-indigo-300 text-xs font-bold">
                        <Sparkles className="w-3.5 h-3.5 flex-shrink-0 text-indigo-400" />
                        <span>فتح مباشر داخل الصفحة</span>
                      </div>
                    </div>
                  </div>

                  <div className="hidden sm:block absolute top-6 left-6 opacity-0 group-hover:opacity-100 transition-all duration-300 translate-x-3 group-hover:translate-x-0">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-500 text-white flex items-center justify-center shadow-[0_0_15px_rgba(99,102,241,0.6)] border border-white/20">
                      <ArrowLeft className="w-4 h-4 -rotate-45 group-hover:rotate-0 transition-transform duration-300" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.section>
        )}

        {/* Categories and Tools Grid */}
        <section className="flex flex-col gap-8">
           {filteredCategories.map((cat, idx) => (
              <motion.div 
                 key={cat.id}
                 initial={{ opacity: 0, y: 20 }}
                 animate={{ opacity: 1, y: 0 }}
                 transition={{ delay: idx * 0.05, duration: 0.4, ease: "easeOut" }}
                 className="flex flex-col gap-4"
              >
                 <div className="flex items-center gap-3 border-b border-[#1e1e28] pb-2.5 px-1 relative">
                    <div className="p-2 rounded-xl bg-[#13131c] border border-[#1e1e28] text-[#b79cff] shadow-inner">
                       {cat.icon}
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-black text-[#e8e8ee] tracking-wide">{cat.label}</h2>
                      <span className="text-[11px] text-[#80808f] font-medium">الأدوات التخصصية لمعالجة وتصدير الوسائط</span>
                    </div>
                 </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 px-0.5">
                    {cat.tools.map(tool => {
                       const starred = isStarred(tool.id);
                       const isVip = isToolVip(tool);
                       return (
                       <div
                          key={tool.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                             if (isVip && !isUserVip) {
                               if (onOpenVipModal) {
                                 onOpenVipModal();
                               }
                               return;
                             }
                             if (tool.id === 'store' && storeLink?.enabled && storeLink?.url) {
                               handleOpenExternalUrl(storeLink.url, storeLink.openInNewTab !== false);
                               return;
                             }
                             if ((tool.id === 'svgaEx' || tool.id === 'svgaLayerEditor') && svgaEditorLink?.enabled && svgaEditorLink?.url) {
                               handleOpenExternalUrl(svgaEditorLink.url, svgaEditorLink.openInNewTab !== false);
                               return;
                             }
                             onAction((tool as any).dashboardActionKey || (tool as any).actionKey);
                          }}
                          onKeyDown={(e) => {
                             if (e.key === 'Enter' || e.key === ' ') {
                               if (isVip && !isUserVip) {
                                 if (onOpenVipModal) {
                                   onOpenVipModal();
                                 }
                                 return;
                               }
                               if (tool.id === 'store' && storeLink?.enabled && storeLink?.url) {
                                 handleOpenExternalUrl(storeLink.url, storeLink.openInNewTab !== false);
                                 return;
                               }
                               if ((tool.id === 'svgaEx' || tool.id === 'svgaLayerEditor') && svgaEditorLink?.enabled && svgaEditorLink?.url) {
                                 handleOpenExternalUrl(svgaEditorLink.url, svgaEditorLink.openInNewTab !== false);
                                 return;
                               }
                               onAction((tool as any).dashboardActionKey || (tool as any).actionKey);
                             }
                          }}
                          className={`group relative text-start flex flex-col items-start gap-2.5 p-4 rounded-xl transition-all duration-200 cursor-pointer overflow-hidden border ${
                             isVip
                              ? 'border-amber-500/45 hover:border-amber-400 bg-[#13131c] shadow-[0_4px_18px_rgba(245,158,11,0.12)] hover:-translate-y-0.5'
                              : tool.highlight 
                                ? 'border-[#7c5cff]/40 hover:border-[#b79cff] bg-[#13131c] shadow-[0_4px_18px_rgba(124,92,255,0.14)] hover:-translate-y-0.5' 
                                : starred
                                  ? 'border-amber-500/30 hover:border-amber-400 bg-[#13131c] hover:-translate-y-0.5'
                                  : 'border-[#1e1e28] hover:border-[#7c5cff]/60 bg-[#0d0d12] hover:bg-[#13131c] hover:-translate-y-0.5 shadow-[0_4px_14px_rgba(0,0,0,0.4)]'
                          }`}
                       >
                          {/* Top Header Row: Icon on start, VIP badge & Actions on end - completely separated, never overlapping */}
                          <div className="flex items-center justify-between w-full mb-1.5 z-10">
                            {/* Tool Icon Container */}
                            <div className={`p-2 rounded-lg transition-transform duration-300 group-hover:scale-105 border shrink-0 ${
                              isVip ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' : tool.highlight ? 'bg-[#7c5cff]/18 text-[#b79cff] border-[#7c5cff]/35' : 'bg-[#13131c] text-[#e8e8ee] border-[#1e1e28]'
                            }`}>
                              {React.cloneElement(tool.icon as React.ReactElement<any>, { className: 'w-4 h-4' })}
                            </div>

                            {/* Action Buttons & VIP Badge Group (Separated with generous gap, never overlapping) */}
                            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                              {/* VIP Badge on Tool Card */}
                              {isVip && (
                                <span className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500/30 to-amber-600/20 text-amber-300 border border-amber-500/50 text-[11px] font-black flex items-center gap-1.5 shadow-md shadow-amber-500/20 shrink-0 select-none">
                                  <Crown className="w-3.5 h-3.5 text-amber-400 fill-amber-400/40" />
                                  <span>VIP</span>
                                </span>
                              )}

                              {/* Separate Actions Container for Eye and Star */}
                              <div className="flex items-center gap-1.5 shrink-0">
                                {/* Eye Quick Preview Button */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setPreviewTool(tool);
                                  }}
                                  className="p-1.5 rounded-lg transition-all cursor-pointer bg-white/[0.06] hover:bg-[#7c5cff]/25 text-[#80808f] hover:text-[#b79cff] border border-[#1e1e28] hover:border-[#7c5cff]/45 shadow-sm opacity-90 group-hover:opacity-100 hover:scale-105 shrink-0"
                                  title="معاينة شكل الأداة وإدارتها 👁️"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#b79cff]" />
                                </button>

                                {/* Star Pin Button */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleStar(tool.id);
                                  }}
                                  className={`p-1.5 rounded-lg transition-all cursor-pointer shrink-0 ${
                                    starred
                                      ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 opacity-100'
                                      : 'bg-white/[0.04] hover:bg-white/[0.08] text-[#80808f] hover:text-amber-400 border border-[#1e1e28] opacity-80 sm:opacity-0 sm:group-hover:opacity-100'
                                  }`}
                                  title={starred ? 'مثبتة بنجمة في البداية ⭐ (اضغط لإلغاء التثبيت)' : 'تثبيت الأداة بنجمة في البداية ⭐'}
                                >
                                  <Star className={`w-3.5 h-3.5 ${starred ? 'fill-amber-400 text-amber-400' : ''}`} />
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col gap-1.5 w-full h-full flex-grow">
                             <div className="flex items-center justify-between gap-2">
                               <h3 className={`text-sm font-bold transition-colors ${isVip ? 'text-white group-hover:text-amber-300' : tool.highlight ? 'text-[#e8e8ee] group-hover:text-[#b79cff]' : 'text-[#e8e8ee] group-hover:text-white'}`}>
                                  {tool.label}
                                </h3>
                             </div>
                             
                             <p className="text-xs text-[#80808f] font-normal leading-relaxed line-clamp-2">
                                {language === 'en' ? tool.descEn : tool.descAr}
                             </p>

                             <div className="mt-auto pt-2 border-t border-[#1e1e28] flex items-center justify-between text-xs font-semibold">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setPreviewTool(tool);
                                  }}
                                  className="text-[#b79cff] hover:text-white flex items-center gap-1 cursor-pointer hover:underline text-[11px]"
                                  title="معاينة شكل الأداة 👁️"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#b79cff]" />
                                  <span>معاينة 👁️</span>
                                </button>

                                {isVip && !isUserVip ? (
                                  <div className="flex items-center gap-1 text-amber-400 hover:text-amber-300 transition-colors text-[11px] font-bold">
                                    <Crown className="w-3.5 h-3.5 text-amber-400" />
                                    <span>ميزة VIP 👑</span>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1 text-[#80808f] group-hover:text-[#e8e8ee] transition-colors text-[11px]">
                                    <span>فتح الأداة</span>
                                    <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-1 transition-transform" />
                                  </div>
                                )}
                             </div>
                          </div>
                       </div>
                    );
                    })}
                 </div>
              </motion.div>
           ))}
        </section>
      </div>

      {/* Feature Preview Modal */}
      <FeaturePreviewModal
        tool={previewTool}
        isOpen={!!previewTool}
        onClose={() => setPreviewTool(null)}
        currentUser={currentUser}
        settings={settings}
        onLaunchFeature={(t) => {
          setPreviewTool(null);
          onAction((t as any).dashboardActionKey || (t as any).actionKey || t.id);
        }}
      />
    </div>
  );
};

