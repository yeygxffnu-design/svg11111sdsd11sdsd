import {
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Upload,
  ArrowLeftRight,
  Download,
  X,
  Search,
  Diamond,
  Eye,
  EyeOff,
  Plus,
  ArrowUpToLine,
  ArrowDownToLine,
  Clapperboard,
  Scaling,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { DEFAULT_TRANSFORM } from '../../utils/svgaEditorLogic';
import { AeMaskShapePreset } from './types';

export interface AeEditorModalsProps {
  ctx: Record<string, any>;
}

export function AeEditorModals({ ctx }: AeEditorModalsProps) {
  const {
    addedLayers,
    aeComposerOpen,
    aeComposerStatus,
    aeComposerTab,
    aeMaskPlacement,
    aeMaskSvgaFrameInputRef,
    aeModalOpen,
    aeSecondaryFileInputRef,
    aeSecondaryZOrder,
    canvasH,
    canvasW,
    copyMotionModalLayerId,
    copyMotionSearch,
    currentFrame,
    customCanvasH,
    customCanvasW,
    deletedSpriteIndices,
    docName,
    docTransform,
    editColor,
    editFontSize,
    editModalKey,
    editShowImage,
    editText,
    effectiveLayerOrder,
    fps,
    getEffectiveTransform,
    getPrimarySpriteIdSet,
    getPrimaryTargetId,
    handleAddAeMaskSlot,
    handleApplyInlineImageEdit,
    handleCopyMotionFromAddedLayerToAddedLayer,
    handleCopyMotionFromSpriteToAddedLayer,
    handleCreateTextLayer,
    handleDeleteLayer,
    handleDownloadAeScript,
    handleMoveLayer,
    handleSetAeTargetPositionRelativeToPrimary,
    handleSetCanvasToSelectedImageOriginalDimensions,
    handleTogglePropertyKeyframe,
    handleUpdateAeMaskLayer,
    handleUploadAeMaskFile,
    hiddenLayerIds,
    isTargetAbovePrimary,
    layerTransforms,
    mergedGroups,
    movie,
    newTextColor,
    newTextModalOpen,
    newTextSize,
    newTextStroke,
    newTextValue,
    onCloseAeModal,
    projectSizeFileInputRef,
    projectSizeModalOpen,
    pushHistory,
    selectedAddedLayer,
    selectedTarget,
    setAeComposerOpen,
    setAeComposerTab,
    setAeMaskPlacement,
    setAeSecondaryZOrder,
    setCopyMotionModalLayerId,
    setCopyMotionSearch,
    setCustomCanvasH,
    setCustomCanvasW,
    setEditColor,
    setEditFontSize,
    setEditModalKey,
    setEditShowImage,
    setEditText,
    setLastAction,
    setMovie,
    setNewTextColor,
    setNewTextModalOpen,
    setNewTextSize,
    setNewTextStroke,
    setNewTextValue,
    setProjectSizeModalOpen,
    setSelectedAssetKey,
    setSelectedTarget,
    shapes,
    spriteLayers,
    thumbs,
    toggleLayerVisibility,
    totalFrames,
    updateLayerTransformById,
  } = ctx;

  return (
    <>
      {newTextModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.75)',
            zIndex: 55,
            display: 'grid',
            placeItems: 'center',
            padding: '16px',
          }}
        >
          <div
            style={{
              width: 'min(440px, 100%)',
              background: '#111119',
              border: '1px solid #28283a',
              borderRadius: '12px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 700, fontSize: '14px' }}>
                Add Decomposed Text Layer
              </div>
              <button
                type="button"
                onClick={() => setNewTextModalOpen(false)}
                style={{ background: 0, border: 0, color: '#a0a0b4', cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>
            <div>
              <span style={{ color: '#9090a4', fontSize: '11px' }}>Text</span>
              <input
                type="text"
                value={newTextValue}
                onChange={(e) => setNewTextValue(e.target.value)}
                style={{ width: '100%', marginTop: '4px' }}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
              <div>
                <span style={{ color: '#9090a4', fontSize: '11px' }}>Fill Color</span>
                <input
                  type="color"
                  value={newTextColor}
                  onChange={(e) => setNewTextColor(e.target.value)}
                  style={{ width: '100%', height: '32px', marginTop: '4px' }}
                />
              </div>
              <div>
                <span style={{ color: '#9090a4', fontSize: '11px' }}>Stroke</span>
                <input
                  type="color"
                  value={newTextStroke}
                  onChange={(e) => setNewTextStroke(e.target.value)}
                  style={{ width: '100%', height: '32px', marginTop: '4px' }}
                />
              </div>
              <div>
                <span style={{ color: '#9090a4', fontSize: '11px' }}>Size (px)</span>
                <input
                  type="number"
                  value={newTextSize}
                  onChange={(e) => setNewTextSize(Number(e.target.value))}
                  style={{ width: '100%', marginTop: '4px' }}
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="pill" onClick={() => setNewTextModalOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateTextLayer}
                style={{
                  padding: '7px 14px',
                  borderRadius: '8px',
                  border: '1px solid #7c5cff',
                  background: '#7c5cff',
                  color: '#fff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Plus size={12} style={{ display: 'inline', marginRight: '4px' }} />
                Add Text Layer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INLINE IMAGE EDIT MODAL */}
      {editModalKey && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.75)',
            zIndex: 50,
            display: 'grid',
            placeItems: 'center',
            padding: '16px',
          }}
        >
          <div
            style={{
              width: 'min(520px, 100%)',
              background: '#111119',
              border: '1px solid #28283a',
              borderRadius: '12px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>
                  Edit Image Asset · {editModalKey}
                </div>
                <div style={{ color: '#808092', fontSize: '11px' }}>
                  Toggle visibility or burn custom text into this SVGA asset
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditModalKey(null)}
                style={{ background: 0, border: 0, color: '#a0a0b4', cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>

            <label
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px',
                borderRadius: '8px',
                background: '#161622',
                border: '1px solid #242436',
              }}
            >
              <span>Show original image</span>
              <input
                type="checkbox"
                checked={editShowImage}
                onChange={(e) => setEditShowImage(e.target.checked)}
                style={{ width: 'auto' }}
              />
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ color: '#9090a4', fontSize: '11px' }}>Overlay Text (optional)</span>
              <input
                type="text"
                placeholder="Enter text overlay..."
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <span style={{ color: '#9090a4', fontSize: '11px' }}>Text Color</span>
                <input
                  type="color"
                  value={editColor}
                  onChange={(e) => setEditColor(e.target.value)}
                  style={{ height: '32px', width: '100%', marginTop: '4px' }}
                />
              </div>
              <div>
                <span style={{ color: '#9090a4', fontSize: '11px' }}>Font Size (px)</span>
                <input
                  type="number"
                  value={editFontSize}
                  onChange={(e) => setEditFontSize(Number(e.target.value))}
                  style={{ marginTop: '4px' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-end', gap: '8px' }}>
              <button type="button" onClick={() => setEditModalKey(null)} className="pill">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyInlineImageEdit}
                style={{
                  padding: '7px 14px',
                  borderRadius: '8px',
                  border: '1px solid #7c5cff',
                  background: '#7c5cff',
                  color: '#fff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Apply to Asset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AFTER EFFECTS PLUGIN & SCRIPT MODAL */}
      {aeModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.75)',
            zIndex: 60,
            display: 'grid',
            placeItems: 'center',
            padding: '16px',
          }}
        >
          <div
            style={{
              width: 'min(580px, 100%)',
              background: '#101018',
              border: '1px solid #7c5cff',
              borderRadius: '14px',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              boxShadow: '0 24px 60px rgba(0,0,0,0.8)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '9px',
                    background: 'linear-gradient(135deg, #7c5cff, #4c1d95)',
                    display: 'grid',
                    placeItems: 'center',
                    fontWeight: 800,
                    color: '#fff',
                  }}
                >
                  Ae
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '15px', color: '#fff' }}>
                    SVGA AE Plugin & Decomposed Layer Script
                  </div>
                  <div style={{ color: '#9090a4', fontSize: '11px' }}>
                    Adobe After Effects ExtendScript (.jsx) + Decomposed SVGA 2.0 Timeline Editor
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseAeModal}
                style={{
                  background: 0,
                  border: 0,
                  color: '#9090a4',
                  cursor: 'pointer',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div
              style={{
                background: '#161622',
                border: '1px solid #262638',
                borderRadius: '10px',
                padding: '12px',
                color: '#c8c8d8',
                fontSize: '12px',
                lineHeight: 1.5,
              }}
            >
              <div>
                <b>Active Composition:</b> {docName} ({canvasW}×{canvasH} · {fps} FPS ·{' '}
                {totalFrames} Frames · {spriteLayers.length + addedLayers.length + shapes.length}{' '}
                decomposed layers)
              </div>
              <div style={{ marginTop: '4px', color: '#8e8ea0' }}>
                All layers added or transformed in this workspace are exported as genuine
                decomposed SVGA 2.0 sprite layers (never flattened into baked frames). You can also
                download the <b>MotionTools_SVGA_AE_Plugin.jsx</b> script to run inside Adobe After
                Effects (<i>File → Scripts → Run Script File...</i>).
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="pill" onClick={onCloseAeModal}>
                Continue in Web Editor
              </button>
              <button
                type="button"
                onClick={() => {
                  handleDownloadAeScript();
                  if (onCloseAeModal) onCloseAeModal();
                }}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  border: '1px solid #7c5cff',
                  background: '#7c5cff',
                  color: '#fff',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Download size={14} />
                <span>Download SVGA AE Script (.jsx)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 📐 PROJECT DIMENSIONS & ORIGINAL IMAGE IMPORT MODAL */}
      {projectSizeModalOpen && (
        <div
          id="projectSizeModalBackdrop"
          onClick={() => setProjectSizeModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 6, 12, 0.85)',
            backdropFilter: 'blur(8px)',
            zIndex: 9999,
            display: 'grid',
            placeItems: 'center',
            padding: '20px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '580px',
              background: '#11111a',
              border: '1px solid rgba(167, 139, 250, 0.45)',
              borderRadius: '16px',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              boxShadow: '0 24px 64px rgba(0,0,0,0.85)',
              direction: 'rtl',
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #222234', paddingBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #7c5cff, #6366f1)',
                    display: 'grid',
                    placeItems: 'center',
                    color: '#fff',
                  }}
                >
                  <Scaling size={20} />
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '15px', color: '#f3e8ff' }}>
                    📐 مقاسات المشروع والصورة الأصلية
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: '11px', marginTop: '2px' }}>
                    تعديل أبعاد الكانفاس (العرض × الارتفاع) أو استدعاء صورة وضبط أبعاد الكانفاس عليها تلقائياً
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProjectSizeModalOpen(false)}
                style={{
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '8px',
                  width: '30px',
                  height: '30px',
                  color: '#cbd5e1',
                  cursor: 'pointer',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <X size={15} />
              </button>
            </div>

            {/* Feature 1: Hero Button for Importing Image with Original Dimensions */}
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.18), rgba(99, 102, 241, 0.1))',
                border: '1px solid rgba(167, 139, 250, 0.45)',
                borderRadius: '12px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ fontWeight: 800, fontSize: '13px', color: '#e9d5ff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ImagePlus size={16} color="#c084fc" />
                <span>1. استدعاء صورة وتعديل مقاسات المشروع تلقائياً على مقاساتها الأصلية</span>
              </div>
              <div style={{ color: '#cbd5e1', fontSize: '11.5px', lineHeight: 1.4 }}>
                اختر صورة من جهازك، وسيتم قراءة العرض والارتفاع الحقيقي للصورة واستبدال مقاسات كانفاس المشروع بها فوراً بدون أي مط أو تشويه.
              </div>
              <button
                type="button"
                id="edModalImportImageWithOrigSizeBtn"
                onClick={() => projectSizeFileInputRef.current?.click()}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '9px',
                  border: '1px solid #8b5cf6',
                  background: 'linear-gradient(135deg, #7c5cff, #6366f1)',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  boxShadow: '0 4px 16px rgba(124, 92, 255, 0.35)',
                }}
              >
                <Upload size={16} />
                <span>📁 استدعاء صورة وضبط مقاسات المشروع عليها تلقائياً</span>
              </button>
            </div>

            {/* Feature 2: Apply original size of currently selected image layer (if available) */}
            {selectedAddedLayer && (
              <div
                style={{
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid #2a2a3e',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#f3e8ff' }}>
                    🖼️ الصورة المحددة حالياً: {selectedAddedLayer.name}
                  </span>
                  <span style={{ fontSize: '11px', color: '#a78bfa' }}>
                    المقاس الأصلي للصورة: {selectedAddedLayer.originalWidth || selectedAddedLayer.width} × {selectedAddedLayer.originalHeight || selectedAddedLayer.height}px
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSetCanvasToSelectedImageOriginalDimensions}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '7px',
                    border: '1px solid #8b5cf6',
                    background: 'rgba(124, 92, 255, 0.25)',
                    color: '#e9d5ff',
                    fontWeight: 700,
                    fontSize: '11px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  تطبيق مقاس هذه الصورة على المشروع
                </button>
              </div>
            )}

            {/* Feature 3: Manual W x H Custom Settings */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#e8e8ee' }}>
                2. تحديد مقاسات المشروع يدويًا (بكسل):
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 28px 1fr 100px', alignItems: 'center', gap: '8px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '10.5px', color: '#94a3b8', marginBottom: '3px' }}>العرض (W)</label>
                  <input
                    type="number"
                    min="16"
                    max="4096"
                    value={customCanvasW || ''}
                    onChange={(e) => setCustomCanvasW(e.target.value === '' ? 0 : Number(e.target.value))}
                    style={{
                      width: '100%',
                      padding: '7px 10px',
                      borderRadius: '8px',
                      border: '1px solid #2d2d42',
                      background: '#161622',
                      color: '#fff',
                      fontSize: '13px',
                      fontWeight: 700,
                      textAlign: 'center',
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const temp = customCanvasW;
                    setCustomCanvasW(customCanvasH);
                    setCustomCanvasH(temp);
                  }}
                  title="عكس العرض والارتفاع (Swap Width & Height)"
                  style={{
                    height: '34px',
                    marginTop: '16px',
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid #2d2d42',
                    borderRadius: '7px',
                    color: '#c084fc',
                    cursor: 'pointer',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <ArrowLeftRight size={14} />
                </button>
                <div>
                  <label style={{ display: 'block', fontSize: '10.5px', color: '#94a3b8', marginBottom: '3px' }}>الارتفاع (H)</label>
                  <input
                    type="number"
                    min="16"
                    max="4096"
                    value={customCanvasH || ''}
                    onChange={(e) => setCustomCanvasH(e.target.value === '' ? 0 : Number(e.target.value))}
                    style={{
                      width: '100%',
                      padding: '7px 10px',
                      borderRadius: '8px',
                      border: '1px solid #2d2d42',
                      background: '#161622',
                      color: '#fff',
                      fontSize: '13px',
                      fontWeight: 700,
                      textAlign: 'center',
                    }}
                  />
                </div>
                <button
                  type="button"
                  id="edConfirmCustomProjectSizeBtn"
                  onClick={() => {
                    const finalW = Math.max(16, customCanvasW || 300);
                    const finalH = Math.max(16, customCanvasH || 300);
                    setCustomCanvasW(finalW);
                    setCustomCanvasH(finalH);
                    setMovie((m: any) => ({
                      ...m,
                      w: finalW,
                      h: finalH,
                    }));
                    pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices);
                    setLastAction(`📐 تم تأكيد وتطبيق مقاسات المشروع: ${finalW} × ${finalH}px`);
                    setProjectSizeModalOpen(false);
                  }}
                  style={{
                    height: '34px',
                    marginTop: '16px',
                    padding: '0 10px',
                    borderRadius: '8px',
                    border: '1px solid #8b5cf6',
                    background: 'linear-gradient(135deg, #7c5cff, #6366f1)',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '11.5px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    boxShadow: '0 2px 10px rgba(124, 92, 255, 0.3)',
                  }}
                >
                  تأكيد المقاس 📐
                </button>
              </div>
            </div>

            {/* Feature 4: Presets Grid */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#e8e8ee' }}>
                3. المقاسات القياسية والشائعة:
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                {[
                  { label: '750 × 1334 (افتراضي SVGA)', w: 750, h: 1334 },
                  { label: '1080 × 1920 (Full HD رأسي)', w: 1080, h: 1920 },
                  { label: '1920 × 1080 (Full HD أفقي)', w: 1920, h: 1080 },
                  { label: '1000 × 1000 (مربع كبير)', w: 1000, h: 1000 },
                  { label: '500 × 500 (مربع قياسي)', w: 500, h: 500 },
                  { label: '413 × 413 (أيقونات وهدايا)', w: 413, h: 413 },
                ].map((preset) => {
                  const isActive = canvasW === preset.w && canvasH === preset.h;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setCustomCanvasW(preset.w);
                        setCustomCanvasH(preset.h);
                        setMovie((m: any) => ({
                          ...m,
                          w: preset.w,
                          h: preset.h,
                        }));
                        setLastAction(`📐 تم تطبيق المقاس الجاهز: ${preset.label}`);
                        setProjectSizeModalOpen(false);
                      }}
                      style={{
                        padding: '8px 6px',
                        borderRadius: '8px',
                        border: isActive ? '1px solid #c084fc' : '1px solid #29293e',
                        background: isActive ? 'rgba(124, 92, 255, 0.3)' : '#151522',
                        color: isActive ? '#ffffff' : '#cbd5e1',
                        fontSize: '10.5px',
                        fontWeight: isActive ? 800 : 600,
                        cursor: 'pointer',
                        textAlign: 'center',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #222234', paddingTop: '12px' }}>
              <button
                type="button"
                onClick={() => setProjectSizeModalOpen(false)}
                style={{
                  padding: '7px 16px',
                  borderRadius: '8px',
                  border: '1px solid #2d2d42',
                  background: 'rgba(255,255,255,0.05)',
                  color: '#e2e8f0',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* COPY MOTION / ANIMATION / FRAMES FROM SVGA SPRITE MODAL */}
      {copyMotionModalLayerId && (
        <div
          id="copyMotionModalBackdrop"
          onClick={() => setCopyMotionModalLayerId(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 6, 12, 0.82)',
            backdropFilter: 'blur(8px)',
            zIndex: 9998,
            display: 'grid',
            placeItems: 'center',
            padding: '20px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '560px',
              maxHeight: '82vh',
              background: '#11111a',
              border: '1px solid #2d2d44',
              borderRadius: '14px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              boxShadow: '0 24px 64px rgba(0,0,0,0.85)',
              direction: 'rtl',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '9px',
                    background: 'linear-gradient(135deg, #7c5cff, #6366f1)',
                    display: 'grid',
                    placeItems: 'center',
                    color: '#fff',
                  }}
                >
                  <Clapperboard size={18} />
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '14px', color: '#fff' }}>
                    🎬 اختر طبقة من ملف SVGA لأخذ نفس الحركة والأنيميشن والفريمات
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: '11px', marginTop: '2px' }}>
                    سيتم نسخ مسار الحركة (Transform Matrix) والشفافية والفريمات (F0–F{totalFrames - 1}) وتطبيقها فوراً على طبقة الصورة المضافة
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCopyMotionModalLayerId(null)}
                style={{
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '8px',
                  width: '30px',
                  height: '30px',
                  color: '#cbd5e1',
                  cursor: 'pointer',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ position: 'relative' }}>
              <Search
                size={13}
                color="#7e7e92"
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                }}
              />
              <input
                type="text"
                value={copyMotionSearch}
                onChange={(e) => setCopyMotionSearch(e.target.value)}
                placeholder="ابحث برقم الطبقة أو اسمها (مثال: #12 أو img_263)..."
                style={{
                  width: '100%',
                  height: '34px',
                  padding: '0 32px 0 12px',
                  borderRadius: '8px',
                  border: '1px solid #2b2b40',
                  background: '#171723',
                  color: '#f1f5f9',
                  fontSize: '12px',
                }}
              />
            </div>

            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                padding: '4px 2px',
                maxHeight: '420px',
              }}
            >
              {spriteLayers
                .filter((sl: any) => {
                  const q = copyMotionSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    sl.key.toLowerCase().includes(q) ||
                    `#${sl.displayNum}`.includes(q) ||
                    String(sl.displayNum).includes(q)
                  );
                })
                .map((sl: any) => {
                  const th = thumbs[sl.key];
                  return (
                    <div
                      key={sl.id}
                      onClick={() =>
                        handleCopyMotionFromSpriteToAddedLayer(copyMotionModalLayerId, sl.spriteIdx)
                      }
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        background: '#181826',
                        border: '1px solid #27273a',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        <div
                          style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '6px',
                            background:
                              'repeating-conic-gradient(#22222c 0 25%, #17171f 0 50%) 0 0 / 8px 8px',
                            display: 'grid',
                            placeItems: 'center',
                            overflow: 'hidden',
                            border: '1px solid #2e2e42',
                            flexShrink: 0,
                          }}
                        >
                          {th ? (
                            <img
                              src={th.url}
                              alt={sl.key}
                              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                            />
                          ) : (
                            <ImageIcon size={14} color="#94a3b8" />
                          )}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span
                              style={{
                                background: 'rgba(124, 92, 255, 0.2)',
                                color: '#c4b5fd',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                fontSize: '11px',
                                fontWeight: 700,
                              }}
                            >
                              #{sl.displayNum}
                            </span>
                            <span
                              style={{
                                fontWeight: 700,
                                color: '#f1f5f9',
                                fontSize: '12.5px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {sl.key}
                            </span>
                          </div>
                          <div style={{ color: '#94a3b8', fontSize: '11px', marginTop: '2px' }}>
                            الفريمات النشطة: <b>F{sl.span.firstFrame}–{sl.span.lastFrame}</b> ({sl.span.activeCount}{' '}
                            فريم) · {sl.span.isStatic ? 'ثابتة' : 'متحركة (Animated)'}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn-confirm-copy-motion"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopyMotionFromSpriteToAddedLayer(
                            copyMotionModalLayerId,
                            sl.spriteIdx
                          );
                        }}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '7px',
                          border: '1px solid rgba(245, 158, 11, 0.5)',
                          background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                          color: '#fff',
                          fontWeight: 700,
                          fontSize: '11px',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                        }}
                      >
                        🎬 أخذ نفس الحركة والفريمات
                      </button>
                    </div>
                  );
                })}

              {addedLayers
                .filter((al: any) => {
                  if (al.id === copyMotionModalLayerId) return false;
                  const q = copyMotionSearch.trim().toLowerCase();
                  if (!q) return true;
                  return al.name.toLowerCase().includes(q);
                })
                .map((al: any) => (
                  <div
                    key={al.id}
                    onClick={() =>
                      handleCopyMotionFromAddedLayerToAddedLayer(copyMotionModalLayerId, al.id)
                    }
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      padding: '8px 12px',
                      borderRadius: '9px',
                      background: '#181826',
                      border: '1px solid #27273a',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '6px',
                          background: '#1f1f30',
                          display: 'grid',
                          placeItems: 'center',
                          border: '1px solid #383854',
                          flexShrink: 0,
                        }}
                      >
                        <ImageIcon size={15} color="#a78bfa" />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span
                            style={{
                              background: 'rgba(16, 185, 129, 0.18)',
                              color: '#6ee7b7',
                              padding: '1px 6px',
                              borderRadius: '4px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                            }}
                          >
                            طبقة مضافة
                          </span>
                          <span
                            style={{
                              fontWeight: 700,
                              color: '#f1f5f9',
                              fontSize: '12.5px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {al.name}
                          </span>
                        </div>
                        <div style={{ color: '#94a3b8', fontSize: '11px', marginTop: '2px' }}>
                          الفريمات النشطة: <b>F{al.inFrame}–{al.outFrame}</b> · {al.width}×{al.height}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn-confirm-copy-motion"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyMotionFromAddedLayerToAddedLayer(
                          copyMotionModalLayerId,
                          al.id
                        );
                      }}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '7px',
                        border: '1px solid rgba(245, 158, 11, 0.5)',
                        background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                        color: '#fff',
                        fontWeight: 700,
                        fontSize: '11px',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}
                    >
                      🎬 أخذ نفس الحركة والفريمات
                    </button>
                  </div>
                ))}

              {spriteLayers.length === 0 && addedLayers.filter((a: any) => a.id !== copyMotionModalLayerId).length === 0 && (
                <div
                  style={{
                    padding: '24px',
                    textAlign: 'center',
                    color: '#94a3b8',
                    fontSize: '12px',
                    background: '#151522',
                    borderRadius: '8px',
                    border: '1px dashed #2e2e44',
                  }}
                >
                  افتح ملف <b>SVGA</b> أولاً (من زر Open SVGA بالأعلى أو من استوديو الهدايا) لتظهر هنا جميع طبقات الهدية وتختار أي طبقة لأخذ حركتها وفريماتها.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AE STUDIO INTEGRATED: قائمة تحريك المشروع ودمج الملفات */}
      {aeComposerOpen &&
        (() => {
          const primaryId = getPrimaryTargetId();
          const primaryTr = getEffectiveTransform(primaryId, undefined, currentFrame);
          const secondaryGroups = mergedGroups.filter((g: any) => g.id !== primaryId);
          const nonMaskAdded = addedLayers.filter((l: any) => !l.maskConfig?.isMaskSlot);
          const maskLayers = addedLayers.filter((l: any) => l.maskConfig?.isMaskSlot);
          const totalSecondaryCount = secondaryGroups.length + nonMaskAdded.length;

          return (
            <div
              id="edAeComposerPanel"
              style={{
                position: 'fixed',
                top: '56px',
                right: '16px',
                width: '410px',
                maxWidth: 'calc(100vw - 32px)',
                maxHeight: 'calc(100vh - 80px)',
                zIndex: 9990,
                background: 'linear-gradient(160deg, rgba(16, 15, 26, 0.98), rgba(10, 10, 17, 0.99))',
                border: '1px solid rgba(168, 85, 247, 0.5)',
                borderRadius: '14px',
                boxShadow: '0 24px 60px rgba(0, 0, 0, 0.85)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                direction: 'rtl',
                color: '#f1f5f9',
              }}
            >
              {/* Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  background: 'rgba(139, 92, 246, 0.14)',
                  borderBottom: '1px solid rgba(139, 92, 246, 0.25)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      width: '26px',
                      height: '26px',
                      borderRadius: '7px',
                      background: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: '13px',
                    }}
                  >
                    🎯
                  </span>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '12.5px', color: '#f8fafc' }}>
                      قائمة تحريك المشروع ودمج الملفات (AE)
                    </div>
                    <div style={{ fontSize: '10px', color: '#a78bfa' }}>
                      مقاس المشروع {canvasW} × {canvasH} · فريم {currentFrame}/{Math.max(0, totalFrames - 1)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAeComposerOpen(false)}
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '7px',
                    border: '1px solid rgba(255,255,255,0.12)',
                    background: 'rgba(255,255,255,0.06)',
                    color: '#cbd5e1',
                    cursor: 'pointer',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <X size={14} />
                </button>
              </div>

              {/* Tabs */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '5px',
                  padding: '8px 10px',
                  borderBottom: '1px solid rgba(255,255,255,0.08)',
                  background: '#0c0c14',
                }}
              >
                {(
                  [
                    { id: 'primary', label: '🎯 الأساسي' },
                    { id: 'secondary', label: `⚡ الطبقات (${totalSecondaryCount})` },
                    { id: 'masks', label: `🎭 الأقنعة (${maskLayers.length})` },
                    { id: 'stack', label: '🗂️ الترتيب' },
                  ] as const
                ).map((t) => {
                  const active = aeComposerTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      id={`aeComposerTab_${t.id}`}
                      onClick={() => setAeComposerTab(t.id)}
                      style={{
                        padding: '6px 4px',
                        borderRadius: '7px',
                        fontSize: '10.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: active ? '1px solid #a855f7' : '1px solid rgba(255,255,255,0.08)',
                        background: active
                          ? 'linear-gradient(135deg, rgba(168, 85, 247, 0.34), rgba(99, 102, 241, 0.22))'
                          : '#13131f',
                        color: active ? '#f5f3ff' : '#94a3b8',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {aeComposerStatus && (
                <div
                  style={{
                    padding: '6px 12px',
                    fontSize: '10.5px',
                    background: 'rgba(124, 92, 255, 0.14)',
                    borderBottom: '1px solid rgba(167, 139, 250, 0.25)',
                    color: '#ddd6fe',
                    fontWeight: 600,
                  }}
                >
                  {aeComposerStatus}
                </div>
              )}

              {/* Body */}
              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '10px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                {/* TAB 1: PRIMARY PROJECT TRANSFORM & AE KEYFRAMING */}
                {aeComposerTab === 'primary' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div
                      style={{
                        padding: '10px',
                        borderRadius: '9px',
                        background: '#141422',
                        border: '1px solid rgba(167, 139, 250, 0.3)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontWeight: 700, fontSize: '11.5px', color: '#e9d5ff' }}>
                          🎬 الملف الأساسي: {docName}
                        </span>
                        <div style={{ display: 'flex', gap: '5px' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTarget(primaryId);
                              setSelectedAssetKey(null);
                            }}
                            style={{
                              padding: '3px 8px',
                              borderRadius: '6px',
                              border: '1px solid rgba(167, 139, 250, 0.45)',
                              background: 'rgba(139, 92, 246, 0.22)',
                              color: '#e9d5ff',
                              fontSize: '10px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            تحديد على المسرح
                          </button>
                          <button
                            type="button"
                            onClick={() => updateLayerTransformById(primaryId, null, { ...DEFAULT_TRANSFORM }, 'تصفير التحويل')}
                            style={{
                              padding: '3px 7px',
                              borderRadius: '6px',
                              border: '1px solid rgba(255,255,255,0.12)',
                              background: '#1a1a2a',
                              color: '#cbd5e1',
                              fontSize: '10px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                            }}
                          >
                            <RotateCcw size={10} /> تصفير
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '7px', fontSize: '10.5px' }}>
                        <label style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          <span style={{ color: '#94a3b8' }}>إزاحة X (px)</span>
                          <input
                            type="number"
                            value={Math.round(primaryTr.x)}
                            onChange={(e) =>
                              updateLayerTransformById(primaryId, null, { x: Number(e.target.value) || 0 }, 'تحريك الأساسي X')
                            }
                            style={{
                              background: '#0c0c14',
                              border: '1px solid #2b2b42',
                              borderRadius: '6px',
                              padding: '5px 7px',
                              color: '#fff',
                              textAlign: 'left',
                            }}
                          />
                        </label>
                        <label style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          <span style={{ color: '#94a3b8' }}>إزاحة Y (px)</span>
                          <input
                            type="number"
                            value={Math.round(primaryTr.y)}
                            onChange={(e) =>
                              updateLayerTransformById(primaryId, null, { y: Number(e.target.value) || 0 }, 'تحريك الأساسي Y')
                            }
                            style={{
                              background: '#0c0c14',
                              border: '1px solid #2b2b42',
                              borderRadius: '6px',
                              padding: '5px 7px',
                              color: '#fff',
                              textAlign: 'left',
                            }}
                          />
                        </label>
                        <label style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          <span style={{ color: '#94a3b8' }}>الحجم العام (%)</span>
                          <input
                            type="number"
                            min="5"
                            max="500"
                            value={Math.round(primaryTr.zoom ?? 100)}
                            onChange={(e) => {
                              const z = Math.max(5, Number(e.target.value) || 100);
                              updateLayerTransformById(primaryId, null, { zoom: z }, 'تكبير/تصغير الأساسي');
                            }}
                            style={{
                              background: '#0c0c14',
                              border: '1px solid #2b2b42',
                              borderRadius: '6px',
                              padding: '5px 7px',
                              color: '#fff',
                              textAlign: 'left',
                            }}
                          />
                        </label>
                        <label style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          <span style={{ color: '#94a3b8' }}>الدوران (°)</span>
                          <input
                            type="number"
                            value={Math.round(primaryTr.rotation)}
                            onChange={(e) =>
                              updateLayerTransformById(primaryId, null, { rotation: Number(e.target.value) || 0 }, 'تدوير الأساسي')
                            }
                            style={{
                              background: '#0c0c14',
                              border: '1px solid #2b2b42',
                              borderRadius: '6px',
                              padding: '5px 7px',
                              color: '#fff',
                              textAlign: 'left',
                            }}
                          />
                        </label>
                      </div>

                      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '10.5px' }}>
                        <span style={{ color: '#94a3b8' }}>الشفافية: {Math.round(primaryTr.opacity)}%</span>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={Math.round(primaryTr.opacity)}
                          onChange={(e) =>
                            updateLayerTransformById(primaryId, null, { opacity: Number(e.target.value) }, 'شفافية الأساسي')
                          }
                          style={{ flex: 1, accentColor: '#a855f7' }}
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => handleTogglePropertyKeyframe(primaryId, 'all', currentFrame)}
                        style={{
                          width: '100%',
                          padding: '7px',
                          borderRadius: '7px',
                          border: '1px solid rgba(251, 191, 36, 0.5)',
                          background: 'rgba(251, 191, 36, 0.14)',
                          color: '#fde68a',
                          fontWeight: 700,
                          fontSize: '11px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                        }}
                      >
                        <Diamond size={12} color="#fbbf24" />
                        <span>إضافة / تبديل Keyframe تحريك عند الفريم {currentFrame}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 2: SECONDARY FILES & LAYERS */}
                {aeComposerTab === 'secondary' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                    <div
                      style={{
                        padding: '9px',
                        borderRadius: '9px',
                        background: '#141422',
                        border: '1px solid rgba(56, 189, 248, 0.28)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '7px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                        <span style={{ fontSize: '10.5px', color: '#bae6fd', fontWeight: 700 }}>
                          موضع الملف الثاني عند الرفع:
                        </span>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          {(['above', 'below'] as const).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => setAeSecondaryZOrder(pos)}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontSize: '10px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                border: aeSecondaryZOrder === pos ? '1px solid #38bdf8' : '1px solid #2a2a40',
                                background: aeSecondaryZOrder === pos ? 'rgba(56, 189, 248, 0.24)' : '#0f0f1a',
                                color: aeSecondaryZOrder === pos ? '#e0f2fe' : '#94a3b8',
                              }}
                            >
                              {pos === 'above' ? '⬆️ أمام الأساسي' : '⬇️ خلف الأساسي'}
                            </button>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        id="edAeComposerAddSecondaryBtn"
                        onClick={() => aeSecondaryFileInputRef.current?.click()}
                        style={{
                          width: '100%',
                          padding: '8px',
                          borderRadius: '8px',
                          border: '1px solid rgba(167, 139, 250, 0.55)',
                          background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.34), rgba(56, 189, 248, 0.22))',
                          color: '#fff',
                          fontWeight: 800,
                          fontSize: '11.5px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                        }}
                      >
                        <Upload size={13} />
                        <span>+ إضافة ملف ثاني (SVGA, PAG, VAP, MP4, GIF, Lottie, PNG)</span>
                      </button>
                    </div>

                    {secondaryGroups.map((mg: any) => {
                      const tr = mg.transform;
                      const abovePrimary = isTargetAbovePrimary(mg.spriteIds);
                      const isSel = selectedTarget === mg.id;
                      return (
                        <div
                          key={mg.id}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '8px',
                            background: isSel ? 'rgba(139, 92, 246, 0.16)' : '#12121d',
                            border: isSel ? '1px solid #a855f7' : '1px solid #26263a',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTarget(mg.id);
                                setSelectedAssetKey(null);
                              }}
                              style={{
                                background: 0,
                                border: 0,
                                color: '#f1f5f9',
                                fontWeight: 700,
                                fontSize: '11px',
                                cursor: 'pointer',
                                textAlign: 'right',
                                flex: 1,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {mg.name} ({mg.spriteIds.length} طبقة)
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSetAeTargetPositionRelativeToPrimary(
                                  mg.spriteIds,
                                  abovePrimary ? 'below' : 'above'
                                )
                              }
                              style={{
                                padding: '2px 7px',
                                borderRadius: '5px',
                                border: '1px solid rgba(56, 189, 248, 0.4)',
                                background: 'rgba(56, 189, 248, 0.15)',
                                color: '#bae6fd',
                                fontSize: '9.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {abovePrimary ? 'أمام الأساسي ↕' : 'خلف الأساسي ↕'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTogglePropertyKeyframe(mg.id, 'all', currentFrame)}
                              title="إضافة Keyframe عند الإطار الحالي"
                              style={{
                                padding: '3px 6px',
                                borderRadius: '5px',
                                border: '1px solid rgba(251, 191, 36, 0.45)',
                                background: 'rgba(251, 191, 36, 0.14)',
                                color: '#fde68a',
                                cursor: 'pointer',
                              }}
                            >
                              <Diamond size={10} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteLayer(mg.id)}
                              title="حذف الملف المدمج"
                              style={{
                                padding: '3px 6px',
                                borderRadius: '5px',
                                border: '1px solid rgba(248, 113, 113, 0.4)',
                                background: 'rgba(248, 113, 113, 0.14)',
                                color: '#fca5a5',
                                cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={10} />
                            </button>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px', fontSize: '10px' }}>
                            <label style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ color: '#94a3b8' }}>X</span>
                              <input
                                type="number"
                                value={Math.round(tr.x)}
                                onChange={(e) =>
                                  updateLayerTransformById(mg.id, null, { x: Number(e.target.value) || 0 })
                                }
                                style={{ background: '#0b0b12', border: '1px solid #28283e', borderRadius: '5px', padding: '3px 5px', color: '#fff' }}
                              />
                            </label>
                            <label style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ color: '#94a3b8' }}>Y</span>
                              <input
                                type="number"
                                value={Math.round(tr.y)}
                                onChange={(e) =>
                                  updateLayerTransformById(mg.id, null, { y: Number(e.target.value) || 0 })
                                }
                                style={{ background: '#0b0b12', border: '1px solid #28283e', borderRadius: '5px', padding: '3px 5px', color: '#fff' }}
                              />
                            </label>
                            <label style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ color: '#94a3b8' }}>حجم %</span>
                              <input
                                type="number"
                                min="5"
                                max="500"
                                value={Math.round(tr.zoom ?? 100)}
                                onChange={(e) =>
                                  updateLayerTransformById(mg.id, null, { zoom: Math.max(5, Number(e.target.value) || 100) })
                                }
                                style={{ background: '#0b0b12', border: '1px solid #28283e', borderRadius: '5px', padding: '3px 5px', color: '#fff' }}
                              />
                            </label>
                            <label style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ color: '#94a3b8' }}>دوران °</span>
                              <input
                                type="number"
                                value={Math.round(tr.rotation)}
                                onChange={(e) =>
                                  updateLayerTransformById(mg.id, null, { rotation: Number(e.target.value) || 0 })
                                }
                                style={{ background: '#0b0b12', border: '1px solid #28283e', borderRadius: '5px', padding: '3px 5px', color: '#fff' }}
                              />
                            </label>
                          </div>
                        </div>
                      );
                    })}

                    {nonMaskAdded.map((al: any) => {
                      const tr = getEffectiveTransform(al.id, al.assetKey, currentFrame);
                      const abovePrimary = isTargetAbovePrimary([al.id]);
                      const isHidden = hiddenLayerIds.has(al.id);
                      const isSel = selectedTarget === al.id;
                      return (
                        <div
                          key={al.id}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '8px',
                            background: isSel ? 'rgba(139, 92, 246, 0.16)' : '#12121d',
                            border: isSel ? '1px solid #a855f7' : '1px solid #26263a',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                            <img
                              src={al.dataUrl}
                              alt={al.name}
                              style={{ width: '26px', height: '26px', borderRadius: '5px', objectFit: 'cover', background: '#09090d' }}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTarget(al.id);
                                setSelectedAssetKey(null);
                              }}
                              style={{
                                background: 0,
                                border: 0,
                                color: '#f1f5f9',
                                fontWeight: 700,
                                fontSize: '11px',
                                cursor: 'pointer',
                                textAlign: 'right',
                                flex: 1,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {al.name}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSetAeTargetPositionRelativeToPrimary(
                                  [al.id],
                                  abovePrimary ? 'below' : 'above'
                                )
                              }
                              style={{
                                padding: '2px 7px',
                                borderRadius: '5px',
                                border: '1px solid rgba(56, 189, 248, 0.4)',
                                background: 'rgba(56, 189, 248, 0.15)',
                                color: '#bae6fd',
                                fontSize: '9.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {abovePrimary ? 'أمام الأساسي ↕' : 'خلف الأساسي ↕'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTogglePropertyKeyframe(al.id, 'all', currentFrame)}
                              title="Keyframe"
                              style={{
                                padding: '3px 6px',
                                borderRadius: '5px',
                                border: '1px solid rgba(251, 191, 36, 0.45)',
                                background: 'rgba(251, 191, 36, 0.14)',
                                color: '#fde68a',
                                cursor: 'pointer',
                              }}
                            >
                              <Diamond size={10} />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleLayerVisibility(al.id)}
                              style={{
                                padding: '3px 6px',
                                borderRadius: '5px',
                                border: '1px solid #2b2b42',
                                background: '#171726',
                                color: isHidden ? '#64748b' : '#cbd5e1',
                                cursor: 'pointer',
                              }}
                            >
                              {isHidden ? <EyeOff size={10} /> : <Eye size={10} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteLayer(al.id)}
                              style={{
                                padding: '3px 6px',
                                borderRadius: '5px',
                                border: '1px solid rgba(248, 113, 113, 0.4)',
                                background: 'rgba(248, 113, 113, 0.14)',
                                color: '#fca5a5',
                                cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={10} />
                            </button>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px', fontSize: '10px' }}>
                            <label style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ color: '#94a3b8' }}>X</span>
                              <input
                                type="number"
                                value={Math.round(tr.x)}
                                onChange={(e) =>
                                  updateLayerTransformById(al.id, al.assetKey, { x: Number(e.target.value) || 0 })
                                }
                                style={{ background: '#0b0b12', border: '1px solid #28283e', borderRadius: '5px', padding: '3px 5px', color: '#fff' }}
                              />
                            </label>
                            <label style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ color: '#94a3b8' }}>Y</span>
                              <input
                                type="number"
                                value={Math.round(tr.y)}
                                onChange={(e) =>
                                  updateLayerTransformById(al.id, al.assetKey, { y: Number(e.target.value) || 0 })
                                }
                                style={{ background: '#0b0b12', border: '1px solid #28283e', borderRadius: '5px', padding: '3px 5px', color: '#fff' }}
                              />
                            </label>
                            <label style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ color: '#94a3b8' }}>حجم %</span>
                              <input
                                type="number"
                                min="5"
                                max="500"
                                value={Math.round(tr.zoom ?? 100)}
                                onChange={(e) =>
                                  updateLayerTransformById(al.id, al.assetKey, { zoom: Math.max(5, Number(e.target.value) || 100) })
                                }
                                style={{ background: '#0b0b12', border: '1px solid #28283e', borderRadius: '5px', padding: '3px 5px', color: '#fff' }}
                              />
                            </label>
                            <label style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ color: '#94a3b8' }}>دوران °</span>
                              <input
                                type="number"
                                value={Math.round(tr.rotation)}
                                onChange={(e) =>
                                  updateLayerTransformById(al.id, al.assetKey, { rotation: Number(e.target.value) || 0 })
                                }
                                style={{ background: '#0b0b12', border: '1px solid #28283e', borderRadius: '5px', padding: '3px 5px', color: '#fff' }}
                              />
                            </label>
                          </div>
                        </div>
                      );
                    })}

                    {totalSecondaryCount === 0 && (
                      <div
                        style={{
                          padding: '18px',
                          borderRadius: '8px',
                          border: '1px dashed #2e2e46',
                          textAlign: 'center',
                          fontSize: '11px',
                          color: '#94a3b8',
                        }}
                      >
                        لا توجد ملفات ثانية مدمجة بعد — اضغط الزر أعلاه لرفع أي ملف أو صورة وتحريكها وتصميمها على التايم لاين.
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3: DYNAMIC MASKS IN AFTER EFFECTS */}
                {aeComposerTab === 'masks' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                    <div
                      style={{
                        padding: '9px',
                        borderRadius: '9px',
                        background: '#141422',
                        border: '1px solid rgba(168, 85, 247, 0.3)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '7px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: '10.5px', color: '#e9d5ff', fontWeight: 700 }}>
                          عمق القناع الجديد:
                        </span>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          {(['below', 'above'] as const).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => setAeMaskPlacement(pos)}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontSize: '10px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                border: aeMaskPlacement === pos ? '1px solid #a855f7' : '1px solid #2a2a40',
                                background: aeMaskPlacement === pos ? 'rgba(168, 85, 247, 0.25)' : '#0f0f1a',
                                color: aeMaskPlacement === pos ? '#f3e8ff' : '#94a3b8',
                              }}
                            >
                              {pos === 'below' ? '⬇️ خلف الأساسي' : '⬆️ أمام الأساسي'}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                        <button
                          type="button"
                          id="edAeComposerAddImgMaskBtn"
                          onClick={() => void handleAddAeMaskSlot('img')}
                          style={{
                            padding: '7px',
                            borderRadius: '7px',
                            border: '1px solid rgba(192, 132, 252, 0.45)',
                            background: 'rgba(139, 92, 246, 0.24)',
                            color: '#f3e8ff',
                            fontWeight: 700,
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          + قناع صورة
                        </button>
                        <button
                          type="button"
                          id="edAeComposerAddTxtMaskBtn"
                          onClick={() => void handleAddAeMaskSlot('txt')}
                          style={{
                            padding: '7px',
                            borderRadius: '7px',
                            border: '1px solid rgba(56, 189, 248, 0.45)',
                            background: 'rgba(56, 189, 248, 0.18)',
                            color: '#e0f2fe',
                            fontWeight: 700,
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          + قناع اسم
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => aeMaskSvgaFrameInputRef.current?.click()}
                        style={{
                          width: '100%',
                          padding: '6px',
                          borderRadius: '7px',
                          border: '1px solid rgba(16, 185, 129, 0.45)',
                          background: 'rgba(16, 185, 129, 0.16)',
                          color: '#a7f3d0',
                          fontWeight: 700,
                          fontSize: '10.5px',
                          cursor: 'pointer',
                        }}
                      >
                        🟣 رفع ملف SVGA في خانة الأقنعة (إطار / هدية)
                      </button>
                    </div>

                    {maskLayers.map((ml: any) => {
                      const mc = ml.maskConfig!;
                      const tr = getEffectiveTransform(ml.id, ml.assetKey, currentFrame);
                      const abovePrimary = isTargetAbovePrimary([ml.id]);
                      const isSel = selectedTarget === ml.id;
                      const isColored = mc.fillColor && mc.fillColor !== 'transparent';
                      return (
                        <div
                          key={ml.id}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '8px',
                            background: isSel ? 'rgba(168, 85, 247, 0.16)' : '#12121d',
                            border: isSel ? '1px solid #a855f7' : '1px solid #26263a',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '7px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '5px' }}>
                            <img
                              src={ml.dataUrl}
                              alt={ml.name}
                              style={{ width: '28px', height: '28px', borderRadius: '6px', objectFit: 'contain', background: '#09090d' }}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTarget(ml.id);
                                setSelectedAssetKey(null);
                              }}
                              style={{
                                background: 0,
                                border: 0,
                                color: '#f8fafc',
                                fontWeight: 700,
                                fontSize: '11px',
                                cursor: 'pointer',
                                textAlign: 'right',
                                flex: 1,
                              }}
                            >
                              {ml.name} ({ml.width}×{ml.height})
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSetAeTargetPositionRelativeToPrimary(
                                  [ml.id],
                                  abovePrimary ? 'below' : 'above'
                                )
                              }
                              style={{
                                padding: '2px 7px',
                                borderRadius: '5px',
                                border: '1px solid rgba(56, 189, 248, 0.4)',
                                background: 'rgba(56, 189, 248, 0.16)',
                                color: '#bae6fd',
                                fontSize: '9.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {abovePrimary ? 'أمام الأساسي ↕' : 'خلف الأساسي ↕'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTogglePropertyKeyframe(ml.id, 'all', currentFrame)}
                              title="Keyframe"
                              style={{
                                padding: '3px 6px',
                                borderRadius: '5px',
                                border: '1px solid rgba(251, 191, 36, 0.45)',
                                background: 'rgba(251, 191, 36, 0.14)',
                                color: '#fde68a',
                                cursor: 'pointer',
                              }}
                            >
                              <Diamond size={10} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteLayer(ml.id)}
                              style={{
                                padding: '3px 6px',
                                borderRadius: '5px',
                                border: '1px solid rgba(248, 113, 113, 0.4)',
                                background: 'rgba(248, 113, 113, 0.14)',
                                color: '#fca5a5',
                                cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={10} />
                            </button>
                          </div>

                          {/* Shape + PNG Silhouette + Color/Transparent */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                            <select
                              value={mc.shapePreset}
                              onChange={(e) =>
                                void handleUpdateAeMaskLayer(ml.id, {
                                  shapePreset: e.target.value as AeMaskShapePreset,
                                })
                              }
                              style={{
                                flex: 1,
                                minWidth: '100px',
                                background: '#0b0b12',
                                border: '1px solid #2d2d44',
                                borderRadius: '5px',
                                padding: '4px 6px',
                                color: '#f1f5f9',
                                fontSize: '10px',
                              }}
                            >
                              <option value="circle">⭕ دائرة</option>
                              <option value="roundedRect">▢ مستطيل دائري</option>
                              <option value="rect">▭ مستطيل</option>
                              <option value="shield">🛡️ درع</option>
                              <option value="customImage">🎭 PNG مخصص</option>
                            </select>

                            <label
                              style={{
                                padding: '4px 7px',
                                borderRadius: '5px',
                                border: '1px solid rgba(167, 139, 250, 0.4)',
                                background: 'rgba(139, 92, 246, 0.18)',
                                color: '#ddd6fe',
                                fontSize: '10px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              🎭 شكل PNG
                              <input
                                type="file"
                                accept="image/*"
                                hidden
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  if (f) handleUploadAeMaskFile(ml.id, 'silhouette', f);
                                }}
                              />
                            </label>

                            <button
                              type="button"
                              onClick={() =>
                                void handleUpdateAeMaskLayer(ml.id, {
                                  fillColor: isColored ? 'transparent' : '#ec4899',
                                })
                              }
                              style={{
                                padding: '4px 7px',
                                borderRadius: '5px',
                                border: '1px solid #2d2d44',
                                background: isColored ? mc.fillColor : '#1b1b2b',
                                color: '#fff',
                                fontSize: '10px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {isColored ? 'لون' : 'شفاف'}
                            </button>

                            <input
                              type="color"
                              value={isColored ? mc.fillColor : '#ec4899'}
                              onChange={(e) =>
                                void handleUpdateAeMaskLayer(ml.id, { fillColor: e.target.value })
                              }
                              style={{ width: '24px', height: '24px', border: 0, background: 'transparent', cursor: 'pointer' }}
                            />
                          </div>

                          {/* Upload photo or edit text inside mask */}
                          {mc.srcType === 'img' ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <label
                                style={{
                                  flex: 1,
                                  padding: '5px 8px',
                                  borderRadius: '6px',
                                  border: '1px solid rgba(16, 185, 129, 0.4)',
                                  background: 'rgba(16, 185, 129, 0.14)',
                                  color: '#a7f3d0',
                                  fontSize: '10.5px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  textAlign: 'center',
                                }}
                              >
                                🖼️ {mc.photoDataUrl ? 'تغيير الصورة داخل القناع' : 'رفع صورة داخل القناع'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  hidden
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = '';
                                    if (f) handleUploadAeMaskFile(ml.id, 'photo', f);
                                  }}
                                />
                              </label>
                              <select
                                value={mc.fitMode || 'cover'}
                                onChange={(e) =>
                                  void handleUpdateAeMaskLayer(ml.id, {
                                    fitMode: e.target.value as 'cover' | 'contain' | 'fitXY',
                                  })
                                }
                                style={{
                                  background: '#0b0b12',
                                  border: '1px solid #2d2d44',
                                  borderRadius: '5px',
                                  padding: '4px 6px',
                                  color: '#e2e8f0',
                                  fontSize: '10px',
                                }}
                              >
                                <option value="cover">Cover</option>
                                <option value="contain">Contain</option>
                                <option value="fitXY">FitXY</option>
                              </select>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                              <input
                                type="text"
                                value={mc.textContent || ''}
                                placeholder="اكتب النص داخل القناع..."
                                onChange={(e) =>
                                  void handleUpdateAeMaskLayer(ml.id, { textContent: e.target.value })
                                }
                                style={{
                                  flex: 1,
                                  background: '#0b0b12',
                                  border: '1px solid #2d2d44',
                                  borderRadius: '5px',
                                  padding: '4px 7px',
                                  color: '#fff',
                                  fontSize: '11px',
                                }}
                              />
                              <input
                                type="color"
                                value={mc.textColor || '#fde047'}
                                onChange={(e) =>
                                  void handleUpdateAeMaskLayer(ml.id, { textColor: e.target.value })
                                }
                                style={{ width: '24px', height: '24px', border: 0, background: 'transparent', cursor: 'pointer' }}
                              />
                            </div>
                          )}

                          {/* Geometry X, Y, W, H */}
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px', fontSize: '10px' }}>
                            <label style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ color: '#94a3b8' }}>X</span>
                              <input
                                type="number"
                                value={Math.round(tr.x)}
                                onChange={(e) =>
                                  updateLayerTransformById(ml.id, ml.assetKey, { x: Number(e.target.value) || 0 })
                                }
                                style={{ background: '#0b0b12', border: '1px solid #28283e', borderRadius: '5px', padding: '3px 5px', color: '#fff' }}
                              />
                            </label>
                            <label style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ color: '#94a3b8' }}>Y</span>
                              <input
                                type="number"
                                value={Math.round(tr.y)}
                                onChange={(e) =>
                                  updateLayerTransformById(ml.id, ml.assetKey, { y: Number(e.target.value) || 0 })
                                }
                                style={{ background: '#0b0b12', border: '1px solid #28283e', borderRadius: '5px', padding: '3px 5px', color: '#fff' }}
                              />
                            </label>
                            <label style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ color: '#94a3b8' }}>W</span>
                              <input
                                type="number"
                                min="16"
                                value={ml.width}
                                onChange={(e) =>
                                  void handleUpdateAeMaskLayer(ml.id, {}, { width: Number(e.target.value) || ml.width })
                                }
                                style={{ background: '#0b0b12', border: '1px solid #28283e', borderRadius: '5px', padding: '3px 5px', color: '#fff' }}
                              />
                            </label>
                            <label style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ color: '#94a3b8' }}>H</span>
                              <input
                                type="number"
                                min="16"
                                value={ml.height}
                                onChange={(e) =>
                                  void handleUpdateAeMaskLayer(ml.id, {}, { height: Number(e.target.value) || ml.height })
                                }
                                style={{ background: '#0b0b12', border: '1px solid #28283e', borderRadius: '5px', padding: '3px 5px', color: '#fff' }}
                              />
                            </label>
                          </div>
                        </div>
                      );
                    })}

                    {maskLayers.length === 0 && (
                      <div
                        style={{
                          padding: '16px',
                          borderRadius: '8px',
                          border: '1px dashed #2e2e46',
                          textAlign: 'center',
                          fontSize: '11px',
                          color: '#94a3b8',
                        }}
                      >
                        لا توجد أقنعة مضافة في AE — اضغط <b>+ قناع صورة</b> أو <b>+ قناع اسم</b> لإضافة قناع وتحريكه على التايم لاين.
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 4: UNIFIED Z-ORDER STACK */}
                {aeComposerTab === 'stack' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ fontSize: '10.5px', color: '#94a3b8', marginBottom: '2px' }}>
                      الترتيب البصري من الأعلى (أمام) إلى الأسفل (خلف):
                    </div>
                    {[...effectiveLayerOrder].reverse().map((lid) => {
                      const isPrimarySprite = getPrimarySpriteIdSet().has(lid);
                      const al = addedLayers.find((a: any) => a.id === lid);
                      const sh = shapes.find((s: any) => s.id === lid);
                      let label = lid;
                      if (lid.startsWith('sprite_')) {
                        const sIdx = Number(lid.replace('sprite_', ''));
                        const sp = movie.sp[sIdx];
                        label = `${isPrimarySprite ? '🎯' : '⚡'} #${movie.sp.length - sIdx} · ${sp?.key || lid}`;
                      } else if (al) {
                        label = `${al.maskConfig?.isMaskSlot ? '🎭' : '🖼️'} ${al.name}`;
                      } else if (sh) {
                        label = `◆ ${sh.name}`;
                      }
                      const isSel = selectedTarget === lid;
                      const isHidden = hiddenLayerIds.has(lid);
                      return (
                        <div
                          key={lid}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '5px',
                            padding: '5px 8px',
                            borderRadius: '7px',
                            background: isSel ? 'rgba(139, 92, 246, 0.2)' : '#12121d',
                            border: isSel ? '1px solid #a855f7' : '1px solid #242438',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTarget(lid);
                              setSelectedAssetKey(null);
                            }}
                            style={{
                              flex: 1,
                              background: 0,
                              border: 0,
                              color: isHidden ? '#64748b' : '#f1f5f9',
                              fontSize: '10.5px',
                              fontWeight: 600,
                              textAlign: 'right',
                              cursor: 'pointer',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {label}
                          </button>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                            <button
                              type="button"
                              onClick={() => handleMoveLayer(lid, 'top')}
                              title="أعلى الكل"
                              style={{ padding: '3px', borderRadius: '4px', border: '1px solid #2a2a40', background: '#171726', color: '#cbd5e1', cursor: 'pointer' }}
                            >
                              <ArrowUpToLine size={10} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveLayer(lid, 'up')}
                              title="للأعلى"
                              style={{ padding: '3px', borderRadius: '4px', border: '1px solid #2a2a40', background: '#171726', color: '#cbd5e1', cursor: 'pointer' }}
                            >
                              <ChevronUp size={10} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveLayer(lid, 'down')}
                              title="للأسفل"
                              style={{ padding: '3px', borderRadius: '4px', border: '1px solid #2a2a40', background: '#171726', color: '#cbd5e1', cursor: 'pointer' }}
                            >
                              <ChevronDown size={10} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveLayer(lid, 'bottom')}
                              title="أسفل الكل"
                              style={{ padding: '3px', borderRadius: '4px', border: '1px solid #2a2a40', background: '#171726', color: '#cbd5e1', cursor: 'pointer' }}
                            >
                              <ArrowDownToLine size={10} />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleLayerVisibility(lid)}
                              style={{ padding: '3px', borderRadius: '4px', border: '1px solid #2a2a40', background: '#171726', color: isHidden ? '#64748b' : '#cbd5e1', cursor: 'pointer' }}
                            >
                              {isHidden ? <EyeOff size={10} /> : <Eye size={10} />}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
    </>
  );
}
