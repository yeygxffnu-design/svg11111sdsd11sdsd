import React from 'react';
import { getTranslation } from '../../utils/i18n';
import { EdgeFeatherConfig } from '../../utils/edgeFeather';
import { ChromaKeyConfig } from '../../utils/chromaKey';
import {
  ProjectComposerState,
  DEFAULT_LAYER_TRANSFORM,
  hasActiveComposerModifications,
  isDefaultLayerTransform,
} from '../../utils/projectComposer';
import {
  PlatformSettings,
  PlatformState,
  UserAccount,
  isNavbarFeatureVisibleToUser,
} from '../../utils/platformStore';
import type { VapSmartCompressMode } from '../../utils/giftStudioUtils';

export interface ConverterStudioViewProps {
  t: ReturnType<typeof getTranslation>;
  isAr: boolean;
  edgeFeather: EdgeFeatherConfig;
  chromaKey: ChromaKeyConfig;
  composerState: ProjectComposerState;
  composerPanelOpen: boolean;
  activeWatermarkCount: number;
  currentUser: UserAccount | null;
  settings: PlatformSettings;
  adminPreviewRole: PlatformState['adminPreviewRole'];
  fmtTag: (key: string) => string;
  setEdgeFeatherModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setChromaKeyModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setComposerPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setComposerState: React.Dispatch<React.SetStateAction<ProjectComposerState>>;
  setBatchModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setMotionAssetsMap: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  handleApplyEdgeFeather: (next: EdgeFeatherConfig) => void;
  handleApplyChromaKey: (next: ChromaKeyConfig) => void;
  handleOpenWatermarkModal: () => void;
  switchToEditor: () => void;
  isTabActive?: boolean;
}

export function ConverterStudioView(props: ConverterStudioViewProps) {
  const {
    t,
    isAr,
    edgeFeather,
    chromaKey,
    composerState,
    composerPanelOpen,
    activeWatermarkCount,
    currentUser,
    settings,
    adminPreviewRole,
    fmtTag,
    setEdgeFeatherModalOpen,
    setChromaKeyModalOpen,
    setComposerPanelOpen,
    setComposerState,
    setBatchModalOpen,
    setMotionAssetsMap,
    handleApplyEdgeFeather,
    handleApplyChromaKey,
    handleOpenWatermarkModal,
    switchToEditor,
    isTabActive = true,
  } = props;

  const [selectedFmt, setSelectedFmt] = React.useState<string>('orig');
  const [vapSmartMode, setVapSmartMode] = React.useState<VapSmartCompressMode>('balanced');
  const [vapSmartPanelOpen, setVapSmartPanelOpen] = React.useState<boolean>(false);

  React.useEffect(() => {
    (window as any).__vapSmartCompressMode = vapSmartMode;
  }, [vapSmartMode]);

  React.useEffect(() => {
    if (selectedFmt !== 'vap' && selectedFmt !== 'yyeva') {
      setVapSmartPanelOpen(false);
    }
  }, [selectedFmt]);

  React.useEffect(() => {
    const fmtEl = document.getElementById('fmt') as HTMLSelectElement | null;
    if (!fmtEl) return;
    const syncFmt = () => setSelectedFmt(fmtEl.value || 'orig');
    syncFmt();
    fmtEl.addEventListener('change', syncFmt);
    fmtEl.addEventListener('input', syncFmt);
    return () => {
      fmtEl.removeEventListener('change', syncFmt);
      fmtEl.removeEventListener('input', syncFmt);
    };
  }, []);

  const isVapOrYyevaSelected = selectedFmt === 'vap' || selectedFmt === 'yyeva';

  return (
        <section
          className={isTabActive ? 'view on' : 'view'}
          id="convert"
          style={isTabActive ? undefined : { display: 'none' }}
        >
          <div className="app">
            <aside className="side">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '6px',
                }}
              >
                <h4 style={{ margin: 0 }}>{t.audioAssets}</h4>
                <button
                  type="button"
                  id="downloadAudioBtn"
                  className="pill"
                  onClick={() => (window as any).__downloadAudioAsset?.()}
                  style={{
                    padding: '3px 8px',
                    fontSize: '11px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  <span>{isAr ? 'تحميل' : 'Download'}</span>
                </button>
              </div>
              <div className="box" id="audBox">
                {t.clickToAddAudio}
              </div>
              <h4>
                {isAr
                  ? 'تحريك المشروع ودمج ملف ثاني (Project Composer)'
                  : 'Move Project & Add Second File'}
              </h4>
              <div
                className="box"
                id="projectComposerBox"
                onClick={() => setComposerPanelOpen((prev) => !prev)}
                style={{
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  borderColor:
                    composerPanelOpen || hasActiveComposerModifications(composerState)
                      ? '#a855f7'
                      : 'rgba(139, 92, 246, 0.45)',
                  background:
                    composerPanelOpen || hasActiveComposerModifications(composerState)
                      ? 'linear-gradient(135deg, rgba(139, 92, 246, 0.24), rgba(56, 189, 248, 0.14))'
                      : 'linear-gradient(135deg, rgba(139, 92, 246, 0.12), rgba(22, 22, 36, 0.9))',
                  boxShadow:
                    composerPanelOpen || hasActiveComposerModifications(composerState)
                      ? '0 4px 16px rgba(139, 92, 246, 0.25)'
                      : undefined,
                  fontWeight: 700,
                }}
              >
                <span style={{ fontSize: '14px', flexShrink: 0 }}>🎯</span>
                <span style={{ color: '#f1f5f9', fontSize: '12px' }}>
                  {hasActiveComposerModifications(composerState)
                    ? isAr
                      ? `نشط (${
                          !isDefaultLayerTransform(composerState.primaryTransform)
                            ? `Y:${composerState.primaryTransform.offsetY >= 0 ? '+' : ''}${composerState.primaryTransform.offsetY}px`
                            : 'معدل'
                        }${
                          composerState.overlays.length > 0
                            ? ` + ${composerState.overlays.length} ملف`
                            : ''
                        })`
                      : `Active (${composerState.overlays.length} extra)`
                    : isAr
                    ? 'قائمة تحريك المشروع + إضافة ملف ثاني'
                    : 'Move Project + Add Second File'}
                </span>
                {hasActiveComposerModifications(composerState) && (
                  <button
                    type="button"
                    id="projectComposerResetQuickBtn"
                    title={isAr ? 'إعادة ضبط موضع المشروع الأساسي' : 'Reset primary project transform'}
                    onClick={(e) => {
                      e.stopPropagation();
                      const next: ProjectComposerState = {
                        ...composerState,
                        primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
                      };
                      setComposerState(next);
                      (window as any).__setProjectComposerState?.(next);
                    }}
                    style={{
                      marginInlineStart: '4px',
                      background: 'rgba(239, 68, 68, 0.2)',
                      border: '1px solid rgba(239, 68, 68, 0.45)',
                      color: '#fca5a5',
                      borderRadius: '4px',
                      padding: '0px 5px',
                      fontSize: '12px',
                      lineHeight: '16px',
                      cursor: 'pointer',
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
              <h4>{t.edgeFeather}</h4>
              <div
                className="box"
                id="edgeFeatherBox"
                onClick={() => setEdgeFeatherModalOpen(true)}
                style={{
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  borderColor: edgeFeather.enabled ? '#10b981' : undefined,
                  background: edgeFeather.enabled ? 'rgba(16, 185, 129, 0.1)' : undefined,
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke={edgeFeather.enabled ? '#34d399' : '#9a7cff'}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ flexShrink: 0 }}
                >
                  <path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z" />
                  <line x1="16" y1="8" x2="2" y2="22" />
                  <line x1="17.5" y1="15" x2="9" y2="15" />
                </svg>
                <span>
                  {edgeFeather.enabled
                    ? t.edgeFeatherActive(edgeFeather.featherRadius)
                    : t.addEdgeFeather}
                </span>
                {edgeFeather.enabled && (
                  <button
                    type="button"
                    title={isAr ? 'إلغاء تدرج الحواف' : 'Remove edge feather'}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApplyEdgeFeather({
                        ...edgeFeather,
                        enabled: false,
                      });
                    }}
                    style={{
                      marginInlineStart: '4px',
                      background: 'rgba(239, 68, 68, 0.2)',
                      border: '1px solid rgba(239, 68, 68, 0.45)',
                      color: '#fca5a5',
                      borderRadius: '4px',
                      padding: '0px 5px',
                      fontSize: '12px',
                      lineHeight: '16px',
                      cursor: 'pointer',
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
              <h4>{t.chromaKey}</h4>
              <div
                className="box"
                id="chromaKeyBox"
                onClick={() => setChromaKeyModalOpen(true)}
                style={{
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  borderColor: chromaKey.enabled ? '#10b981' : undefined,
                  background: chromaKey.enabled ? 'rgba(16, 185, 129, 0.1)' : undefined,
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke={chromaKey.enabled ? '#34d399' : '#9a7cff'}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ flexShrink: 0 }}
                >
                  <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
                </svg>
                <span>
                  {chromaKey.enabled
                    ? t.chromaKeyActive(chromaKey.similarity)
                    : t.addChromaKey}
                </span>
                {chromaKey.enabled && (
                  <button
                    type="button"
                    id="chromaKeyResetBtn"
                    title={isAr ? 'إلغاء إزالة الكروما' : 'Remove chroma key'}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApplyChromaKey({
                        ...chromaKey,
                        enabled: false,
                      });
                    }}
                    style={{
                      marginInlineStart: '4px',
                      background: 'rgba(239, 68, 68, 0.2)',
                      border: '1px solid rgba(239, 68, 68, 0.45)',
                      color: '#fca5a5',
                      borderRadius: '4px',
                      padding: '0px 5px',
                      fontSize: '12px',
                      lineHeight: '16px',
                      cursor: 'pointer',
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                  margin: '14px 0 8px',
                  flexWrap: 'wrap',
                }}
              >
                <h4
                  style={{
                    margin: 0,
                    fontSize: '12px',
                    lineHeight: 1.15,
                    maxWidth: isAr ? '64px' : '48px',
                    flexShrink: 0,
                  }}
                >
                  {t.imageAssets}
                </h4>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    flexWrap: 'nowrap',
                    marginInlineStart: 'auto',
                  }}
                >
                  <button
                    type="button"
                    id="addWatermarkBtn"
                    className="pill"
                    style={{
                      padding: '4px 8px',
                      fontSize: '10.5px',
                      borderRadius: '99px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap',
                      borderColor: activeWatermarkCount > 0 ? '#10b981' : undefined,
                      background:
                        activeWatermarkCount > 0 ? 'rgba(16, 185, 129, 0.14)' : undefined,
                    }}
                    onClick={handleOpenWatermarkModal}
                  >
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ flexShrink: 0 }}
                    >
                      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
                    </svg>
                    <span>{t.addWatermark}</span>
                  </button>
                  <button
                    type="button"
                    id="batchImageOpsBtn"
                    className="pill"
                    onClick={() => {
                      const latest = (window as any).__getMotionAssets?.() || {};
                      setMotionAssetsMap({ ...latest });
                      setBatchModalOpen(true);
                    }}
                    style={{
                      padding: '4px 8px',
                      fontSize: '10.5px',
                      borderRadius: '99px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ flexShrink: 0 }}
                    >
                      <polygon points="12 2 2 7 12 12 22 7 12 2" />
                      <polyline points="2 17 12 22 22 17" />
                      <polyline points="2 12 12 17 22 12" />
                    </svg>
                    <span>Batch</span>
                  </button>
                  <button
                    type="button"
                    id="downloadAllAssetsBtn"
                    className="pill"
                    onClick={() => (window as any).__downloadAllImageAssets?.()}
                    style={{
                      padding: '4px 8px',
                      fontSize: '10.5px',
                      borderRadius: '99px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ flexShrink: 0 }}
                    >
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                    <span>{isAr ? 'تحميل' : 'Download'}</span>
                  </button>
                </div>
              </div>
              {isNavbarFeatureVisibleToUser('editor', currentUser, settings, adminPreviewRole) && (
                <div style={{ display: 'flex', gap: '6px', marginBottom: '6px' }}>
                  <button
                    className="pill"
                    style={{ padding: '3px 8px', width: '100%' }}
                    onClick={() => {
                      if (typeof (window as any).__checkNavViewAccess === 'function') {
                        const allowed = (window as any).__checkNavViewAccess('editor');
                        if (!allowed) return;
                      }
                      switchToEditor();
                    }}
                  >
                    {t.openSvgaEditor}
                  </button>
                </div>
              )}
              <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
                <input
                  className="search"
                  id="q"
                  type="text"
                  placeholder={t.searchImagesPlaceholder}
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  id="toggleAssetsColsBtn"
                  className="pill"
                  title="تغيير أسلوب العرض (عرض ممتد كامل / شبكة)"
                  onClick={(e) => {
                    const assetsEl = document.getElementById('assets');
                    if (!assetsEl) return;
                    if (assetsEl.classList.contains('cols-2')) {
                      assetsEl.classList.remove('cols-2');
                      assetsEl.classList.add('cols-1');
                      (e.currentTarget as HTMLElement).textContent = '📱 شبكة';
                    } else if (assetsEl.classList.contains('cols-1')) {
                      assetsEl.classList.remove('cols-1');
                      assetsEl.classList.add('cols-3');
                      (e.currentTarget as HTMLElement).textContent = '📐 مصغر';
                    } else {
                      assetsEl.classList.remove('cols-3');
                      assetsEl.classList.add('cols-2');
                      (e.currentTarget as HTMLElement).textContent = '↕️ عرض كامل';
                    }
                  }}
                  style={{
                    padding: '3px 8px',
                    fontSize: '11px',
                    whiteSpace: 'nowrap',
                    background: '#191926',
                    borderColor: '#2f2f45',
                  }}
                >
                  ↕️ عرض كامل
                </button>
              </div>
              <div id="vapDynamicMasksPanel" style={{ display: 'none', marginBottom: '10px' }}></div>
              <div className="grid cols-2" id="assets"></div>
            </aside>

            <div className="stage" id="stage" style={{ position: 'relative' }}>
              <div
                id="view"
                data-placeholder={t.dropToPreview}
                style={{ cursor: 'default' }}
              ></div>
              <div className="bar" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button className="pill" id="pp" style={{ padding: '3px 10px' }}>
                  {t.pause}
                </button>
                <button className="pill" id="snd" style={{ padding: '3px 10px' }}>
                  {t.sound}
                </button>
                <div
                  style={{
                    flex: '1 1 170px',
                    minWidth: '150px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <input
                    type="range"
                    id="seek"
                    min="0"
                    max="1000"
                    defaultValue="0"
                    style={{ flex: 1, minWidth: '75px', accentColor: 'var(--ac, #9a7cff)' }}
                  />
                  <span
                    id="seekTime"
                    dir="ltr"
                    title={isAr ? 'الوقت الحالي / إجمالي عدد الثواني' : 'Current time / Total duration (seconds)'}
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                      whiteSpace: 'nowrap',
                      color: '#e2e8f0',
                      background: '#14141f',
                      border: '1px solid rgba(154, 124, 255, 0.35)',
                      borderRadius: '6px',
                      padding: '2px 7px',
                      flexShrink: 0,
                      letterSpacing: '0.01em',
                    }}
                  >
                    0.00s / 0.00s
                  </span>
                </div>
                <button
                  type="button"
                  className="pill"
                  id="snapGiftBtn"
                  title={isAr ? 'التقاط وحفظ لقطة شاشة شفافة أو بالخلفية للهدية في هذا الفريم فوراً' : 'Capture and save a snapshot of the gift at this current frame'}
                  style={{
                    padding: '3px 10px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '11px',
                    fontWeight: 700,
                    borderColor: 'rgba(154, 124, 255, 0.45)',
                    background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.16), #161625)',
                    color: '#e2e8f0',
                  }}
                >
                  <span>📸</span>
                  <span>{t.snapshotGift || (isAr ? 'لقطة شاشة للهدية' : 'Gift Snapshot')}</span>
                </button>
              </div>
              <div className="pill" style={{ cursor: 'pointer' }} id="again">
                {t.dropAgain}
              </div>
            </div>

            <div className="zoom-bar" id="zoomBar">
              <button
                type="button"
                id="zoomOutBtn"
                className="zoom-btn"
                title={t.zoomOutTitle}
                aria-label={t.zoomOutTitle}
              >
                −
              </button>
              <button
                type="button"
                id="zoomResetBtn"
                className="zoom-val"
                title={t.zoomResetTitle}
                aria-label={t.zoomResetTitle}
              >
                100%
              </button>
              <button
                type="button"
                id="zoomInBtn"
                className="zoom-btn"
                title={t.zoomInTitle}
                aria-label={t.zoomInTitle}
              >
                +
              </button>
            </div>

            <div className="dots" id="dots">
              <button
                type="button"
                id="bgImgBtn"
                className="bg-img-btn"
                title={t.uploadBgImgTitle}
                aria-label="Upload custom background image"
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <path d="m21 15-5-5L6 21" />
                </svg>
              </button>
              <input type="file" id="bgImgInput" accept="image/*" style={{ display: 'none' }} />
              <button
                type="button"
                id="clearBgImgBtn"
                style={{
                  display: 'none',
                  width: '15px',
                  height: '15px',
                  borderRadius: '50%',
                  background: '#ef4444',
                  color: '#fff',
                  border: 'none',
                  fontSize: '11px',
                  lineHeight: '1',
                  cursor: 'pointer',
                  padding: 0,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title={t.clearBgImgTitle}
              >
                ×
              </button>
              <b data-bg="#000000" style={{ background: '#000000' }} title="Black background (#000000)"></b>
              <b data-bg="#ffffff" style={{ background: '#ffffff' }} title="White background (#ffffff)"></b>
              <b data-bg="#00ff00" style={{ background: '#00ff00' }} title="Green screen (#00ff00)"></b>
              <b data-bg="#7c3aed" style={{ background: '#7c3aed' }} title="Purple background (#7c3aed)"></b>
              <b data-bg="#3b82f6" style={{ background: '#3b82f6' }} title="Blue background (#3b82f6)"></b>
              <label
                title={isAr ? 'اختر لون خلفية مخصص' : 'Choose custom background color'}
                style={{
                  width: '15px',
                  height: '15px',
                  borderRadius: '50%',
                  background:
                    'conic-gradient(#ef4444, #f59e0b, #10b981, #3b82f6, #8b5cf6, #ec4899, #ef4444)',
                  border: '1px solid rgba(255,255,255,0.45)',
                  cursor: 'pointer',
                  display: 'inline-block',
                  position: 'relative',
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                <input
                  type="color"
                  id="bgCustomColorInput"
                  defaultValue="#ff0055"
                  aria-label="Custom background color"
                  style={{
                    opacity: 0,
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    cursor: 'pointer',
                    border: 0,
                    padding: 0,
                  }}
                />
              </label>
              <b
                data-bg="chk"
                className="active"
                style={{ background: 'repeating-conic-gradient(#888 0 25%,#ddd 0 50%) 0 0/6px 6px' }}
                title="Transparency Checkerboard"
              ></b>
            </div>

            <aside className="side r">
              <h4>{t.animationInfo}</h4>
              <div className="info" id="info" data-empty-text={t.noFileLoaded}></div>
              <h4>{t.animationEdit}</h4>
              <div className="row">
                <label>{t.resize}</label>
                <span style={{ display: 'flex', gap: '4px' }}>
                  <input type="number" id="w" defaultValue="413" />
                  <input type="number" id="h" defaultValue="413" />
                </span>
              </div>
              <div className="row">
                <label>{t.contentFit}</label>
                <select id="fit" defaultValue="stretch">
                  <option value="stretch">{t.fitStretch}</option>
                  <option value="contain">{t.fitContain}</option>
                  <option value="cover">{t.fitCover}</option>
                </select>
              </div>
              <div className="row">
                <label>{t.contentScale}</label>
                <input type="number" id="scale" defaultValue="100" min="1" max="1000" />
              </div>
              <div className="row">
                <label>{t.sequenceFps}</label>
                <input type="number" id="fps" defaultValue="15" />
              </div>
              <div
                style={{
                  fontSize: '10px',
                  color: '#9ca3af',
                  marginTop: '-4px',
                  marginBottom: '6px',
                  lineHeight: 1.35,
                  textAlign: isAr ? 'right' : 'left',
                }}
              >
                {isAr
                  ? 'تغيير FPS في الفيديو يضبط معدل البت (الحجم) مع ثبات نعومة الحركة والمدة الأصلية.'
                  : 'For videos, FPS adjusts export bitrate & size while keeping original smooth motion and duration.'}
              </div>
              <div className="row">
                <label>{t.projectDurationSec}</label>
                <input
                  type="number"
                  id="projectDurationSec"
                  defaultValue=""
                  min="0.05"
                  max="300"
                  step="0.1"
                  placeholder="5"
                  aria-label="Project duration in seconds"
                />
              </div>
              <div
                style={{
                  display: 'flex',
                  gap: '4px',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: '-2px',
                  marginBottom: '6px',
                }}
              >
                <span style={{ color: 'var(--mu)', fontSize: '10.5px' }}>
                  {isAr ? 'تطبيق فوري للمدة:' : 'Quick duration:'}
                </span>
                <span style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                  {[1, 2, 3, 5, 10].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      className="pill"
                      style={{ padding: '2px 7px', fontSize: '10.5px' }}
                      onClick={() => {
                        const dEl = document.getElementById('projectDurationSec') as HTMLInputElement | null;
                        if (dEl) {
                          dEl.value = String(sec);
                          dEl.dispatchEvent(new Event('input', { bubbles: true }));
                          dEl.dispatchEvent(new Event('change', { bubbles: true }));
                        }
                      }}
                    >
                      {sec}s
                    </button>
                  ))}
                  <button
                    key="plus1"
                    type="button"
                    className="pill"
                    style={{ padding: '2px 7px', fontSize: '10.5px' }}
                    title={isAr ? 'إضافة +1 ثانية للمدة الحالية' : 'Add +1s to current duration'}
                    onClick={() => {
                      const dEl = document.getElementById('projectDurationSec') as HTMLInputElement | null;
                      if (dEl) {
                        const curVal = Math.max(0, Number(dEl.value) || 0);
                        const nextVal = curVal < 0.2 ? 1 : Number((curVal + 1).toFixed(2));
                        dEl.value = String(nextVal);
                        dEl.dispatchEvent(new Event('input', { bubbles: true }));
                        dEl.dispatchEvent(new Event('change', { bubbles: true }));
                      }
                    }}
                  >
                    +1s
                  </button>
                </span>
              </div>
              <div className="row">
                <label>{t.trimDuration}</label>
                <input type="checkbox" id="trim" style={{ width: 'auto' }} />
              </div>
              <div className="row" id="trimRange" hidden>
                <label>{t.trimSeconds}</label>
                <span style={{ display: 'flex', gap: '4px' }}>
                  <input
                    id="trimStart"
                    type="number"
                    defaultValue="0"
                    min="0"
                    step="0.01"
                    aria-label="Trim start"
                  />
                  <input id="trimEnd" type="number" min="0" step="0.01" aria-label="Trim end" />
                </span>
              </div>
              <div className="row">
                <label>{t.mirrorMode}</label>
                <select id="mirror" defaultValue="none">
                  <option value="none">{t.mirrorNone}</option>
                  <option value="horizontal">{t.mirrorHorizontal}</option>
                  <option value="vertical">{t.mirrorVertical}</option>
                </select>
              </div>
              <div className="row">
                <label>{t.videoAlphaLayout}</label>
                <select id="lay" defaultValue="n">
                  <option value="n">{t.alphaNormal}</option>
                  <option value="r">{t.alphaRight}</option>
                  <option value="l">{t.alphaLeft}</option>
                  <option value="t">{t.alphaTop}</option>
                  <option value="b">{t.alphaBottom}</option>
                </select>
              </div>
              <div className="row">
                <label>{t.formatConversion}</label>
                <select id="fmt" defaultValue="orig">
                  <option value="orig">{t.fmtKeepOriginal}</option>
                  <option value="ae_script">🎬 {t.aeScriptBtn} (After Effects)</option>
                  <option value="zip">PNG Sequence{fmtTag('zip')}</option>
                  <option value="lottie">Lottie{fmtTag('lottie')}</option>
                  <option value="dotlottie">DotLottie{fmtTag('dotlottie')}</option>
                  <option value="webp">WebP{fmtTag('webp')}</option>
                  <option value="apng">APNG{fmtTag('apng')}</option>
                  <option value="gif">GIF{fmtTag('gif')}</option>
                  <option value="png">PNG ({isAr ? 'صورة ثابتة' : 'Static'}){fmtTag('png')}</option>
                  <option value="jpg">JPG ({isAr ? 'صورة ثابتة' : 'Static'}){fmtTag('jpg')}</option>
                  <option value="mov">MOV{fmtTag('mov')}</option>
                  <option value="webm">WebM{fmtTag('webm')}</option>
                  <option value="mp4">MP4{fmtTag('mp4')}</option>
                  <option value="vap">VAP{fmtTag('vap')}</option>
                  <option value="yyeva">YYEVA{fmtTag('yyeva')}</option>
                  <option value="dual">Dual Channel{fmtTag('dual')}</option>
                  <option value="pag">PAG{fmtTag('pag')}</option>
                  <option value="svga">SVGA 2.0 ({isAr ? 'القياسية الرسمية' : 'Official 2.0'}){fmtTag('svga')}</option>
                </select>
              </div>

              <div className="row">
                <label>{t.compressionQuality}</label>
                <input type="number" id="qual" defaultValue="100" min="1" max="100" />
              </div>
              <div
                style={{
                  display: 'flex',
                  gap: '4px',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: '-2px',
                  marginBottom: '6px',
                }}
              >
                <span style={{ color: 'var(--mu)', fontSize: '10.5px' }}>
                  {isAr ? 'ضغط ذكي (نفس المقاس):' : 'Smart compress:'}
                </span>
                <span style={{ display: 'flex', gap: '4px' }}>
                  {[100, 80, 60, 40].map((val) => (
                    <button
                      key={val}
                      type="button"
                      className="pill"
                      style={{ padding: '2px 7px', fontSize: '10.5px' }}
                      onClick={() => {
                        const qEl = document.getElementById('qual') as HTMLInputElement | null;
                        if (qEl) {
                          qEl.value = String(val);
                          qEl.dispatchEvent(new Event('input', { bubbles: true }));
                          qEl.dispatchEvent(new Event('change', { bubbles: true }));
                        }
                      }}
                    >
                      {val}%
                    </button>
                  ))}
                </span>
              </div>
              {isVapOrYyevaSelected && (() => {
                const modeOptions: Array<{
                  id: VapSmartCompressMode;
                  labelAr: string;
                  labelEn: string;
                  shortAr: string;
                  shortEn: string;
                  hintAr: string;
                  hintEn: string;
                }> = [
                  { id: 'balanced', labelAr: 'ذكي متوازن', labelEn: 'Balanced', shortAr: 'متوازن', shortEn: 'Balanced', hintAr: 'توفير 45–65%', hintEn: 'Save 45–65%' },
                  { id: 'hq', labelAr: 'أقصى حفظ جودة', labelEn: 'Lossless HQ', shortAr: 'أقصى جودة', shortEn: 'HQ', hintAr: 'توفير 25–45%', hintEn: 'Save 25–45%' },
                  { id: 'deep', labelAr: 'توفير أقصى', labelEn: 'Deep Save', shortAr: 'توفير أقصى', shortEn: 'Deep', hintAr: 'توفير 60–80%', hintEn: 'Save 60–80%' },
                  { id: 'off', labelAr: 'يدوي', labelEn: 'Manual', shortAr: 'يدوي', shortEn: 'Manual', hintAr: 'حسب نسبة الجودة', hintEn: 'Quality %' },
                ];
                const activeOpt = modeOptions.find((m) => m.id === vapSmartMode) || modeOptions[0];
                return (
                  <div
                    data-testid="vap-smart-compress-panel"
                    style={{
                      marginTop: '6px',
                      marginBottom: '8px',
                    }}
                  >
                    <button
                      type="button"
                      data-testid="vap-smart-compress-toggle"
                      aria-expanded={vapSmartPanelOpen}
                      onClick={() => setVapSmartPanelOpen((prev) => !prev)}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '7px 10px',
                        borderRadius: '8px',
                        background: vapSmartPanelOpen
                          ? 'rgba(124, 92, 255, 0.14)'
                          : '#14141c',
                        border: vapSmartPanelOpen
                          ? '1px solid var(--ac)'
                          : '1px solid var(--line)',
                        color: 'var(--tx)',
                        cursor: 'pointer',
                        transition: 'border-color 0.15s ease, background 0.15s ease',
                        boxShadow: vapSmartPanelOpen
                          ? '0 0 0 1px rgba(124, 92, 255, 0.2), 0 6px 18px rgba(0, 0, 0, 0.28)'
                          : 'none',
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="var(--ac2)"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{ flexShrink: 0 }}
                        >
                          <polyline points="4 14 10 14 10 20" />
                          <polyline points="20 10 14 10 14 4" />
                          <line x1="14" y1="10" x2="21" y2="3" />
                          <line x1="3" y1="21" x2="10" y2="14" />
                        </svg>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 600,
                            color: 'var(--tx)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {isAr
                            ? `ضغط ${selectedFmt.toUpperCase()} الذكي`
                            : `${selectedFmt.toUpperCase()} Smart Compress`}
                        </span>
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 600,
                            color: 'var(--ac2)',
                            background: 'rgba(124, 92, 255, 0.16)',
                            border: '1px solid rgba(124, 92, 255, 0.35)',
                            borderRadius: '5px',
                            padding: '1px 6px',
                            lineHeight: 1.4,
                          }}
                        >
                          {isAr ? activeOpt.shortAr : activeOpt.shortEn}
                        </span>
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="var(--mu)"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{
                            transform: vapSmartPanelOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                            transition: 'transform 0.18s ease',
                          }}
                        >
                          <polyline points="6 9 12 15 18 9" />
                        </svg>
                      </span>
                    </button>

                    {vapSmartPanelOpen && (
                      <div
                        data-testid="vap-smart-compress-body"
                        style={{
                          marginTop: '6px',
                          padding: '9px',
                          borderRadius: '8px',
                          background: 'var(--panel)',
                          border: '1px solid var(--line)',
                          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '10px',
                            color: 'var(--mu)',
                            lineHeight: 1.4,
                            marginBottom: '7px',
                            textAlign: isAr ? 'right' : 'left',
                          }}
                        >
                          {isAr
                            ? 'يقلل حجم الملف بقوة مع الحفاظ على المقاسات الأصلية ودرجة الألوان الأصلية (BT.709) عبر H.264 Main CABAC.'
                            : 'Strongly shrinks file size while preserving exact resolution & original colors (BT.709) via H.264 Main CABAC.'}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' }}>
                          {modeOptions.map((opt) => {
                            const active = vapSmartMode === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                data-testid={`vap-compress-${opt.id}`}
                                onClick={() => setVapSmartMode(opt.id)}
                                style={{
                                  padding: '6px 7px',
                                  borderRadius: '7px',
                                  border: active
                                    ? '1px solid var(--ac)'
                                    : '1px solid var(--line)',
                                  background: active
                                    ? 'linear-gradient(180deg, rgba(124,92,255,0.22) 0%, rgba(124,92,255,0.12) 100%)'
                                    : '#14141c',
                                  color: active ? 'var(--tx)' : 'var(--mu)',
                                  cursor: 'pointer',
                                  textAlign: isAr ? 'right' : 'left',
                                  lineHeight: 1.25,
                                  transition: 'border-color 0.15s ease, background 0.15s ease',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '4px',
                                    fontSize: '10.5px',
                                    fontWeight: 600,
                                    color: active ? '#ffffff' : 'var(--tx)',
                                  }}
                                >
                                  <span>{isAr ? opt.labelAr : opt.labelEn}</span>
                                  {active && (
                                    <span style={{ color: 'var(--ac2)', fontSize: '10px' }}>✓</span>
                                  )}
                                </div>
                                <div
                                  style={{
                                    fontSize: '9px',
                                    color: active ? 'var(--ac2)' : 'var(--mu)',
                                    marginTop: '2px',
                                  }}
                                >
                                  {isAr ? opt.hintAr : opt.hintEn}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
              <button
                className="go"
                id="start"
                title={
                  isAr
                    ? 'اضغط هنا أو على زر Tab لتصدير الملف فوراً بالصيغة المحددة'
                    : 'Click here or press Tab to export the file in selected format'
                }
              >
                {t.startConversion} ⚡ [Tab]
              </button>

              <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                <button className="pill" id="saveProject">
                  {t.saveProject}
                </button>
                <button className="pill" id="openProject">
                  {t.openProject}
                </button>
              </div>
              <input id="projectFile" type="file" accept=".motiontools,.zip,.json" hidden />
              <p style={{ color: 'var(--mu)', fontSize: '11px' }}>{t.saveProjectHint}</p>
              <div
                id="exportStatus"
                role="status"
                style={{ marginTop: '10px', overflowWrap: 'anywhere' }}
              ></div>
            </aside>
          </div>
        </section>
  );
}
