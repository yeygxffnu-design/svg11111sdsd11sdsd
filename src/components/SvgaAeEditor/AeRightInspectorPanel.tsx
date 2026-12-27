import {
  Layers,
  Image as ImageIcon,
  Shapes,
  Sparkles,
  Trash2,
  FileText,
  Pencil,
  Diamond,
  Check,
  Scissors,
  CopyPlus,
  FlipHorizontal2,
  FlipVertical2,
  Clapperboard,
  Scaling,
  Palette,
} from 'lucide-react';
import { computeUnstretchedZoomPatch } from '../../utils/svgaEditorLogic';
import { SvgaShineStudioPanel } from '../SvgaShineStudioPanel';

export interface AeRightInspectorPanelProps {
  ctx: Record<string, any>;
}

export function AeRightInspectorPanel({ ctx }: AeRightInspectorPanelProps) {
  const {
    activeLayerTransform,
    activeTool,
    addedLayers,
    applyScope,
    assetStats,
    canvasH,
    canvasW,
    currentFrame,
    customCanvasH,
    customCanvasW,
    deletedSpriteIndices,
    docName,
    docTransform,
    durationSec,
    effectiveSelectedAssetKey,
    fileSize,
    fps,
    handleAddShineMotionMidpoint,
    handleApplyShineMotionDirection,
    handleApplyShinePresetMask,
    handleAutoTraceShineTarget,
    handleBakeAddedLayerDimensions,
    handleClearCopiedMotionFromAddedLayer,
    handleConvertAddedLayerToColorCloneShine,
    handleConvertExistingSpriteToShineLayer,
    handleCreateShineLayer,
    handleDeleteLayer,
    handleDuplicateLayer,
    handleFlipLayerHorizontally,
    handleFlipLayerVertically,
    handleRemoveLastShineMaskPoint,
    handleRemoveLastShineMotionPoint,
    handleSelectExistingLayerAsCloneSource,
    handleSelectSvgaAssetAsShineImage,
    handleSwitchShineSystemMode,
    handleToggleGroupAllLayers,
    handleToggleGroupUngroup,
    handleTogglePropertyKeyframe,
    handleUpdateShineConfig,
    handleUploadCloneColorImage,
    handleUploadCustomShineImage,
    hiddenLayerIds,
    isTheaterMode,
    lastAction,
    layerKeyframes,
    layerTransforms,
    movie,
    pushHistory,
    replaceImgInputRef,
    scaleLinked,
    selectedAddedLayer,
    selectedAssetKey,
    selectedAssetStat,
    selectedMergedGroup,
    selectedShapeLayer,
    selectedTarget,
    setActiveTool,
    setApplyScope,
    setCopyMotionModalLayerId,
    setCopyMotionSearch,
    setCurrentFrame,
    setCustomCanvasH,
    setCustomCanvasW,
    setEditModalKey,
    setEditShowImage,
    setEditText,
    setLastAction,
    setMovie,
    setPlaying,
    setProjectSizeModalOpen,
    setScaleLinked,
    setShapes,
    setShineEditSubmode,
    shapes,
    shineEditSubmode,
    shineTargetOptions,
    signals,
    spriteLayers,
    thumbs,
    totalFrames,
    updateActiveTransform,
  } = ctx;

  return (
        <aside
          className="svga-ae-inspector"
          style={{
            width: '290px',
            minWidth: '290px',
            background: '#0d0d13',
            borderLeft: '1px solid #1b1b26',
            display: isTheaterMode ? 'none' : 'flex',
            flexDirection: 'column',
            overflowY: 'auto',
            padding: '14px',
            gap: '14px',
          }}
        >
          {selectedTarget === 'GROUP_ALL' ||
          selectedMergedGroup ||
          selectedTarget.startsWith('sprite_') ||
          (effectiveSelectedAssetKey && selectedAssetStat) ||
          selectedAddedLayer ||
          selectedShapeLayer ? (
            <>
              {selectedTarget === 'GROUP_ALL' ? (
                <>
                  {/* GROUP HEADER */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '7px',
                        background: 'rgba(124, 92, 255, 0.2)',
                        border: '1px solid rgba(139, 92, 246, 0.45)',
                        display: 'grid',
                        placeItems: 'center',
                        color: '#c4b5fd',
                      }}
                    >
                      <Layers size={15} />
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          color: '#f2f2f8',
                          fontSize: '13px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        مجموعة كل الطبقات
                      </div>
                      <div style={{ color: '#a78bfa', fontSize: '11px' }}>
                        {movie.sp.length + addedLayers.length + shapes.length} طبقة موحدة · SVGA 2.0 أصلية
                      </div>
                    </div>
                    <button
                      type="button"
                      id="edInspectorUngroup"
                      onClick={handleToggleGroupAllLayers}
                      title="فك التجميع"
                      style={{
                        background: 'rgba(239, 68, 68, 0.14)',
                        border: '1px solid rgba(239, 68, 68, 0.35)',
                        color: '#fca5a5',
                        borderRadius: '6px',
                        padding: '3px 8px',
                        fontSize: '10px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      فك التجميع
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <button
                      type="button"
                      id="edInspectorGroupAllFlipHBtn"
                      onClick={() => handleFlipLayerHorizontally('GROUP_ALL', 'canvas')}
                      style={{
                        padding: '7px 8px',
                        borderRadius: '7px',
                        border: docTransform.sx < 0 ? '1px solid #c084fc' : '1px solid rgba(167, 139, 250, 0.45)',
                        background: docTransform.sx < 0 ? 'rgba(124, 92, 255, 0.35)' : 'rgba(124, 92, 255, 0.16)',
                        color: '#f3e8ff',
                        fontWeight: 700,
                        fontSize: '10.5px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px',
                      }}
                    >
                      <FlipHorizontal2 size={12} />
                      <span>↔️ شمال ↔ يمين</span>
                    </button>
                    <button
                      type="button"
                      id="edInspectorGroupAllFlipVBtn"
                      onClick={() => handleFlipLayerVertically('GROUP_ALL', 'canvas')}
                      style={{
                        padding: '7px 8px',
                        borderRadius: '7px',
                        border: docTransform.sy < 0 ? '1px solid #c084fc' : '1px solid rgba(167, 139, 250, 0.45)',
                        background: docTransform.sy < 0 ? 'rgba(124, 92, 255, 0.35)' : 'rgba(124, 92, 255, 0.16)',
                        color: '#f3e8ff',
                        fontWeight: 700,
                        fontSize: '10.5px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px',
                      }}
                    >
                      <FlipVertical2 size={12} />
                      <span>↕️ أعلى ↕ أسفل</span>
                    </button>
                  </div>

                  <div
                    style={{
                      background: 'rgba(124, 92, 255, 0.08)',
                      border: '1px solid rgba(139, 92, 246, 0.25)',
                      borderRadius: '7px',
                      padding: '8px 10px',
                      fontSize: '11px',
                      color: '#ddd6fe',
                      lineHeight: '1.45',
                    }}
                  >
                    تتحرك جميع الطبقات وتكبر وتصغر وتنقلب معاً عبر المقابض أو أزرار القلب ولوحة Transform أدناه دون التأثير على جودة الـ SVGA.
                  </div>
                </>
              ) : selectedMergedGroup ? (
                <>
                  {/* MERGED GROUP INSPECTOR HEADER */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '7px',
                        background: 'rgba(124, 92, 255, 0.24)',
                        border: '1px solid rgba(167, 139, 250, 0.5)',
                        display: 'grid',
                        placeItems: 'center',
                        color: '#e9d5ff',
                      }}
                    >
                      <Layers size={15} />
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          color: '#f2f2f8',
                          fontSize: '13px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {selectedMergedGroup.name}
                      </div>
                      <div style={{ color: '#a78bfa', fontSize: '11px' }}>
                        {selectedMergedGroup.spriteIds.length} طبقة داخل المجموعة
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleGroupUngroup(selectedMergedGroup.id)}
                      style={{
                        background: selectedMergedGroup.isUngrouped
                          ? 'rgba(239, 68, 68, 0.18)'
                          : 'rgba(124, 92, 255, 0.25)',
                        border: '1px solid rgba(167, 139, 250, 0.45)',
                        color: '#f3e8ff',
                        borderRadius: '6px',
                        padding: '3px 8px',
                        fontSize: '10px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {selectedMergedGroup.isUngrouped ? 'تجميع' : 'فك التجميع'}
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <button
                      type="button"
                      id="edInspectorMergedGroupFlipHBtn"
                      onClick={() => handleFlipLayerHorizontally(selectedMergedGroup.id, 'canvas')}
                      style={{
                        padding: '7px 8px',
                        borderRadius: '7px',
                        border:
                          selectedMergedGroup.transform.sx < 0
                            ? '1px solid #c084fc'
                            : '1px solid rgba(167, 139, 250, 0.45)',
                        background:
                          selectedMergedGroup.transform.sx < 0
                            ? 'rgba(124, 92, 255, 0.35)'
                            : 'rgba(124, 92, 255, 0.16)',
                        color: '#f3e8ff',
                        fontWeight: 700,
                        fontSize: '10.5px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px',
                      }}
                    >
                      <FlipHorizontal2 size={12} />
                      <span>↔️ شمال ↔ يمين</span>
                    </button>
                    <button
                      type="button"
                      id="edInspectorMergedGroupFlipVBtn"
                      onClick={() => handleFlipLayerVertically(selectedMergedGroup.id, 'canvas')}
                      style={{
                        padding: '7px 8px',
                        borderRadius: '7px',
                        border:
                          selectedMergedGroup.transform.sy < 0
                            ? '1px solid #c084fc'
                            : '1px solid rgba(167, 139, 250, 0.45)',
                        background:
                          selectedMergedGroup.transform.sy < 0
                            ? 'rgba(124, 92, 255, 0.35)'
                            : 'rgba(124, 92, 255, 0.16)',
                        color: '#f3e8ff',
                        fontWeight: 700,
                        fontSize: '10.5px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px',
                      }}
                    >
                      <FlipVertical2 size={12} />
                      <span>↕️ أعلى ↕ أسفل</span>
                    </button>
                  </div>

                  <div
                    style={{
                      background: 'rgba(124, 92, 255, 0.08)',
                      border: '1px solid rgba(139, 92, 246, 0.25)',
                      borderRadius: '7px',
                      padding: '8px 10px',
                      fontSize: '11px',
                      color: '#ddd6fe',
                      lineHeight: '1.45',
                    }}
                  >
                    يمكنك قلب المجموعة أفقياً وعمودياً أو تحريكها وتكبيرها مباشرة مع حفظ التعديل حتى بعد فك التجميع.
                  </div>
                </>
              ) : (
                <>
                  {/* LAYER HEADER */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '6px',
                        background: '#171722',
                        border: '1px solid #262636',
                        display: 'grid',
                        placeItems: 'center',
                        color: '#a0a0b4',
                      }}
                    >
                      {selectedShapeLayer ? <Shapes size={14} /> : <ImageIcon size={14} />}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          color: '#f2f2f8',
                          fontSize: '13px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {selectedAddedLayer?.name ||
                          selectedShapeLayer?.name ||
                          selectedAssetStat?.key}
                      </div>
                      <div style={{ color: '#727284', fontSize: '11px' }}>
                        {selectedShapeLayer
                          ? `Decomposed ${selectedShapeLayer.type} layer`
                          : selectedAddedLayer
                            ? 'Added decomposed image layer'
                            : selectedTarget.startsWith('sprite_')
                              ? `Image layer · #${movie.sp.length - Number(selectedTarget.replace('sprite_', ''))}`
                              : 'Image layer'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteLayer(selectedTarget)}
                      title="Delete this layer"
                      style={{
                        background: 'rgba(248,113,113,0.12)',
                        border: '1px solid rgba(248,113,113,0.3)',
                        color: '#f87171',
                        borderRadius: '6px',
                        width: '26px',
                        height: '26px',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>

                  {/* QUICK CROP / SELECTION BUTTON FOR SELECTED LAYER */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTool((prev: any) => (prev === 'Crop' ? 'Move' : 'Crop'));
                      setLastAction(
                        'اسحب بالماوس على الطبقة في الكانفاس لتحديد جزء معين وقصه أو فصله في طبقة مستقلة متحركة'
                      );
                    }}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border:
                        activeTool === 'Crop' ? '1px solid #a78bfa' : '1px solid rgba(124,92,255,0.45)',
                      background:
                        activeTool === 'Crop'
                          ? 'rgba(124,92,255,0.28)'
                          : 'rgba(124,92,255,0.12)',
                      color: activeTool === 'Crop' ? '#f3e8ff' : '#c4b5fd',
                      fontWeight: 700,
                      fontSize: '11px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                    }}
                  >
                    <Scissors size={13} />
                    <span>
                      {activeTool === 'Crop'
                        ? 'اسحب بالماوس الآن لتحديد الجزء المراد قصه'
                        : 'تحديد وقص جزء من الطبقة بالماوس'}
                    </span>
                  </button>

                  {/* LAYER MOTION COPY, DUPLICATE & MIRROR (LEFT-TO-RIGHT) PANEL */}
                  <div
                    style={{
                      background: 'rgba(19, 19, 31, 0.9)',
                      border: '1px solid #252538',
                      borderRadius: '9px',
                      padding: '10px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '7px',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        color: '#e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span>⚡ أدوات الطبقة والأنيميشن</span>
                      <span style={{ fontSize: '9.5px', color: '#94a3b8', fontWeight: 500 }}>
                        نسخ · عكس · حركة
                      </span>
                    </div>

                    {selectedAddedLayer && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                        <button
                          type="button"
                          id="edInspectorCopyMotionBtn"
                          onClick={() => {
                            setCopyMotionSearch('');
                            setCopyMotionModalLayerId(selectedAddedLayer.id);
                          }}
                          style={{
                            width: '100%',
                            padding: '8px 10px',
                            borderRadius: '7px',
                            border: '1px solid rgba(167, 139, 250, 0.5)',
                            background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.26), rgba(99, 102, 241, 0.18))',
                            color: '#f3e8ff',
                            fontWeight: 700,
                            fontSize: '11px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                          }}
                        >
                          <Clapperboard size={13} color="#c084fc" />
                          <span>🎬 اختر طبقة من SVGA لأخذ نفس الحركة والفريمات</span>
                        </button>

                        {selectedAddedLayer.copiedFromKey && (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '6px',
                              padding: '5px 8px',
                              borderRadius: '6px',
                              background: 'rgba(124, 92, 255, 0.14)',
                              border: '1px solid rgba(167, 139, 250, 0.4)',
                              fontSize: '10.5px',
                              color: '#e9d5ff',
                            }}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              ✓ مرتبطة بحركة: <b>{selectedAddedLayer.copiedFromKey}</b>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleClearCopiedMotionFromAddedLayer(selectedAddedLayer.id)}
                              style={{
                                background: 'rgba(239,68,68,0.18)',
                                border: '1px solid rgba(239,68,68,0.4)',
                                color: '#fca5a5',
                                borderRadius: '4px',
                                padding: '2px 6px',
                                fontSize: '9.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                flexShrink: 0,
                              }}
                            >
                              إلغاء الحركة
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                      <button
                        type="button"
                        id="edInspectorDuplicateBtn"
                        onClick={() => handleDuplicateLayer(selectedTarget, 'none')}
                        title="نسخ طبقة ثانية بنفس الحركة والفريمات"
                        style={{
                          padding: '7px 8px',
                          borderRadius: '7px',
                          border: selectedAddedLayer?.shineConfig?.enabled
                            ? '1px solid rgba(167, 139, 250, 0.5)'
                            : '1px solid #28283a',
                          background: selectedAddedLayer?.shineConfig?.enabled
                            ? 'linear-gradient(135deg, rgba(124, 92, 255, 0.28), rgba(99, 102, 241, 0.18))'
                            : '#14141e',
                          color: selectedAddedLayer?.shineConfig?.enabled ? '#e9d5ff' : '#e8e8ee',
                          fontWeight: 700,
                          fontSize: '10.5px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '5px',
                        }}
                      >
                        <CopyPlus size={12} color={selectedAddedLayer?.shineConfig?.enabled ? '#c084fc' : '#e8e8ee'} />
                        <span>نسخ طبقة ثانية</span>
                      </button>

                      <button
                        type="button"
                        id="edInspectorDuplicateMirrorBtn"
                        onClick={() => handleDuplicateLayer(selectedTarget, 'canvas')}
                        title="نسخ الطبقة وعكسها من الشمال لليمين عبر الكانفاس"
                        style={{
                          padding: '7px 8px',
                          borderRadius: '7px',
                          border: selectedAddedLayer?.shineConfig?.enabled
                            ? '1px solid rgba(167, 139, 250, 0.5)'
                            : '1px solid #28283a',
                          background: selectedAddedLayer?.shineConfig?.enabled
                            ? 'linear-gradient(135deg, rgba(124, 92, 255, 0.28), rgba(99, 102, 241, 0.18))'
                            : '#14141e',
                          color: selectedAddedLayer?.shineConfig?.enabled ? '#e9d5ff' : '#e8e8ee',
                          fontWeight: 700,
                          fontSize: '10.5px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '5px',
                        }}
                      >
                        <FlipHorizontal2 size={12} color={selectedAddedLayer?.shineConfig?.enabled ? '#c084fc' : '#e8e8ee'} />
                        <span>نسخ وعكس (شمال↔يمين)</span>
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                      <button
                        type="button"
                        id="edInspectorFlipInPlaceBtn"
                        onClick={() => handleFlipLayerHorizontally(selectedTarget, 'canvas')}
                        title="قلب الطبقة الحالية أفقياً من الشمال لليمين"
                        style={{
                          width: '100%',
                          padding: '6px 8px',
                          borderRadius: '7px',
                          border: selectedAddedLayer?.shineConfig?.enabled
                            ? '1px solid rgba(167, 139, 250, 0.4)'
                            : '1px solid #28283a',
                          background: selectedAddedLayer?.shineConfig?.enabled
                            ? 'rgba(124, 92, 255, 0.16)'
                            : '#14141e',
                          color: selectedAddedLayer?.shineConfig?.enabled ? '#e9d5ff' : '#e8e8ee',
                          fontWeight: 600,
                          fontSize: '10.5px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '5px',
                        }}
                      >
                        <FlipHorizontal2 size={12} color={selectedAddedLayer?.shineConfig?.enabled ? '#c084fc' : '#e8e8ee'} />
                        <span>↔️ شمال ↔ يمين</span>
                      </button>

                      <button
                        type="button"
                        id="edInspectorFlipVerticalBtn"
                        onClick={() => handleFlipLayerVertically(selectedTarget, 'canvas')}
                        title="قلب الطبقة الحالية عمودياً من الأعلى للأسفل"
                        style={{
                          width: '100%',
                          padding: '6px 8px',
                          borderRadius: '7px',
                          border: selectedAddedLayer?.shineConfig?.enabled
                            ? '1px solid rgba(167, 139, 250, 0.4)'
                            : '1px solid #28283a',
                          background: selectedAddedLayer?.shineConfig?.enabled
                            ? 'rgba(124, 92, 255, 0.16)'
                            : '#14141e',
                          color: selectedAddedLayer?.shineConfig?.enabled ? '#e9d5ff' : '#e8e8ee',
                          fontWeight: 600,
                          fontSize: '10.5px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '5px',
                        }}
                      >
                        <FlipVertical2 size={12} color={selectedAddedLayer?.shineConfig?.enabled ? '#c084fc' : '#e8e8ee'} />
                        <span>↕️ أعلى ↕ أسفل</span>
                      </button>
                    </div>

                      {/* ✨ زر إضافة لمعة احترافية على الطبقة الحالية أو تحويل طبقة قناع إلى لمعة */}
                      {!selectedAddedLayer?.shineConfig?.enabled && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '2px' }}>
                          <button
                            type="button"
                            id="edInspectorAddShineBtn"
                            onClick={() => handleCreateShineLayer(selectedTarget, 'beam_sweep')}
                            title="استدعاء طبقة لمعة احترافية مع نقاط القناع ومسار الحركة فوق هذه الطبقة (مثل إطار الهند)"
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              borderRadius: '8px',
                              border: '1px solid rgba(167, 139, 250, 0.65)',
                              background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.32), rgba(99, 102, 241, 0.22))',
                              color: '#f3e8ff',
                              fontWeight: 800,
                              fontSize: '11px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              boxShadow: '0 2px 10px rgba(124, 92, 255, 0.2)',
                            }}
                          >
                            <Sparkles size={13} color="#c084fc" />
                            <span>✨ إضافة لمعة (١): شعاع بريق على هذه الطبقة</span>
                          </button>

                          <button
                            type="button"
                            id="edInspectorAddCloneColorShineBtn"
                            onClick={() => handleCreateShineLayer(selectedTarget, 'layer_color_clone')}
                            title="إضافة لمعة ثانية مطابقة لنفس هذه الطبقة ولكن بألوان متغيرة قابلة للتحديد والتحكم"
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              borderRadius: '8px',
                              border: '1px solid rgba(167, 139, 250, 0.65)',
                              background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.32), rgba(99, 102, 241, 0.22))',
                              color: '#f3e8ff',
                              fontWeight: 800,
                              fontSize: '11px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              boxShadow: '0 2px 10px rgba(124, 92, 255, 0.2)',
                            }}
                          >
                            <Palette size={13} color="#c084fc" />
                            <span>🎨 إضافة لمعة (٢): نفس الطبقة بألوان متغيرة</span>
                          </button>

                          <button
                            type="button"
                            id="edInspectorConvertLayerToCloneShineBtn"
                            onClick={() => handleConvertAddedLayerToColorCloneShine(selectedTarget)}
                            title="نسخ الطبقة المحددة تلقائياً (سواء من ملف الـ SVGA الأساسي أو المرفوعة) وإضافة نسخة ثانية فوقها مع تطبيق تأثير اللمعة والفيذر (Feather)"
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              borderRadius: '8px',
                              border: '1px solid rgba(167, 139, 250, 0.65)',
                              background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.28), rgba(99, 102, 241, 0.2))',
                              color: '#f3e8ff',
                              fontWeight: 800,
                              fontSize: '10.5px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              boxShadow: '0 2px 10px rgba(124, 92, 255, 0.18)',
                            }}
                          >
                            <Sparkles size={13} color="#c084fc" />
                            <span>🌟 نسخ الطبقة تلقائياً وإضافة تأثير اللمعة والفيذر عليها</span>
                          </button>

                          {selectedAddedLayer && (
                            <button
                              type="button"
                              id="edInspectorConvertLayerInPlaceBtn"
                              onClick={() =>
                                handleConvertAddedLayerToColorCloneShine(selectedAddedLayer.id, {
                                  inPlace: true,
                                })
                              }
                              title="تحويل هذه الطبقة المرفوعة نفسها مباشرة إلى طبقة لامعة (بدون إنشاء نسخة إضافية)"
                              style={{
                                width: '100%',
                                padding: '6px 9px',
                                borderRadius: '7px',
                                border: '1px solid rgba(167, 139, 250, 0.45)',
                                background: 'rgba(124, 92, 255, 0.15)',
                                color: '#e9d5ff',
                                fontWeight: 700,
                                fontSize: '10px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '5px',
                              }}
                            >
                              <Sparkles size={11} color="#c084fc" />
                              <span>تحويل هذه الطبقة المرفوعة نفسها مباشرة (بدون نسخ)</span>
                            </button>
                          )}

                          {selectedTarget.startsWith('sprite_') &&
                            movie.sp[Number(selectedTarget.replace('sprite_', ''))]?.fr?.some(
                              (fr: any) => fr && typeof fr.clipPath === 'string' && fr.clipPath.trim().length > 0
                            ) && (
                              <button
                                type="button"
                                id="edInspectorConvertClipSpriteToShineBtn"
                                onClick={() =>
                                  handleConvertExistingSpriteToShineLayer(
                                    Number(selectedTarget.replace('sprite_', ''))
                                  )
                                }
                                style={{
                                  width: '100%',
                                  padding: '6px 8px',
                                  borderRadius: '7px',
                                  border: '1px solid rgba(167, 139, 250, 0.5)',
                                  background: 'rgba(124, 92, 255, 0.16)',
                                  color: '#e9d5ff',
                                  fontWeight: 700,
                                  fontSize: '10px',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '5px',
                                }}
                              >
                                <Sparkles size={11} color="#c084fc" />
                                <span>🎯 استخراج نقاط القناع واللمعة من هذه الطبقة لتعديلها</span>
                              </button>
                            )}
                        </div>
                      )}
                    </div>

                    {/* ✨ لوحة استوديو اللمعة الاحترافية بالنقاط عند اختيار طبقة لمعة */}
                    {selectedAddedLayer?.shineConfig?.enabled && (
                      <SvgaShineStudioPanel
                        shineLayerId={selectedAddedLayer.id}
                        shineLayerName={selectedAddedLayer.name}
                        shineThumbUrl={selectedAddedLayer.dataUrl}
                        config={selectedAddedLayer.shineConfig}
                        editSubmode={shineEditSubmode}
                        onChangeEditSubmode={(mode) => {
                          setShineEditSubmode(mode);
                          if (mode !== 'none') setActiveTool('Shine');
                        }}
                        targetOptions={shineTargetOptions}
                        svgaAssetKeys={Object.keys(thumbs)}
                        totalFrames={totalFrames}
                        onUpdateConfig={(patch, options) =>
                          handleUpdateShineConfig(selectedAddedLayer.id, patch, options)
                        }
                        onAutoTraceTargetLayer={(targetId) =>
                          handleAutoTraceShineTarget(selectedAddedLayer.id, targetId)
                        }
                        onApplyPresetMask={(preset) =>
                          handleApplyShinePresetMask(selectedAddedLayer.id, preset)
                        }
                        onRemoveLastMaskPoint={() =>
                          handleRemoveLastShineMaskPoint(selectedAddedLayer.id)
                        }
                        onApplyMotionDirection={(dir) =>
                          handleApplyShineMotionDirection(selectedAddedLayer.id, dir)
                        }
                        onAddMotionMidpoint={() =>
                          handleAddShineMotionMidpoint(selectedAddedLayer.id)
                        }
                        onRemoveLastMotionPoint={() =>
                          handleRemoveLastShineMotionPoint(selectedAddedLayer.id)
                        }
                        onUploadCustomShineImage={(file) =>
                          handleUploadCustomShineImage(selectedAddedLayer.id, file)
                        }
                        onSelectSvgaAssetAsShineImage={(assetKey) =>
                          handleSelectSvgaAssetAsShineImage(selectedAddedLayer.id, assetKey)
                        }
                        onSwitchShineSystemMode={(mode) =>
                          handleSwitchShineSystemMode(selectedAddedLayer.id, mode)
                        }
                        onRecloneFromTargetLayer={() =>
                          handleSwitchShineSystemMode(selectedAddedLayer.id, 'layer_color_clone')
                        }
                        onUploadCloneColorImage={(file) =>
                          handleUploadCloneColorImage(selectedAddedLayer.id, file)
                        }
                        onSelectExistingLayerAsCloneSource={(srcLayerId) =>
                          handleSelectExistingLayerAsCloneSource(selectedAddedLayer.id, srcLayerId)
                        }
                        onTriggerPlayPreview={() => {
                          setCurrentFrame(selectedAddedLayer.shineConfig?.startFrame || 0);
                          setPlaying(true);
                        }}
                      />
                    )}
                  </>
                )}

              {/* IMAGE ASSET SECTION (for SVGA Sprite Layers) */}
              {selectedAssetStat && (
                <div style={{ borderTop: '1px solid #1b1b26', paddingTop: '12px' }}>
                  <div style={{ fontWeight: 700, color: '#e8e8ee', marginBottom: '10px' }}>
                    Image
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      marginBottom: '12px',
                    }}
                  >
                    <div
                      style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '8px',
                        background:
                          'repeating-conic-gradient(#d8d8e0 0 25%, #ffffff 0 50%) 0 0 / 10px 10px',
                        display: 'grid',
                        placeItems: 'center',
                        overflow: 'hidden',
                        border: '1px solid #2a2a3a',
                        flexShrink: 0,
                      }}
                    >
                      {thumbs[selectedAssetStat.key] && (
                        <img
                          src={thumbs[selectedAssetStat.key].url}
                          alt={selectedAssetStat.key}
                          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                        />
                      )}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, color: '#f2f2f8' }}>
                        {selectedAssetStat.key}
                      </div>
                      <div style={{ color: '#7e7e90', fontSize: '11px' }}>
                        {thumbs[selectedAssetStat.key]?.w || canvasW} x{' '}
                        {thumbs[selectedAssetStat.key]?.h || canvasH} · {selectedAssetStat.format} ·{' '}
                        {selectedAssetStat.sizeLabel}
                      </div>
                      <div style={{ color: '#60a5fa', fontSize: '11px', marginTop: '2px' }}>
                        {selectedAssetStat.usageCount}{' '}
                        {selectedAssetStat.usageCount === 1 ? 'layer uses' : 'layers use'} this
                        asset
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '10px',
                    }}
                  >
                    <span style={{ color: '#8e8ea0', fontSize: '11px' }}>Apply to</span>
                    <select
                      value={applyScope}
                      onChange={(e) => setApplyScope(e.target.value as 'current' | 'all')}
                      style={{
                        width: '175px',
                        background: '#14141e',
                        border: '1px solid #252536',
                        borderRadius: '7px',
                        padding: '5px 8px',
                        color: '#e8e8ee',
                        fontSize: '11px',
                      }}
                    >
                      <option value="current">Current layer</option>
                      <option value="all">All layers using this asset</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => replaceImgInputRef.current?.click()}
                    style={{
                      width: '100%',
                      padding: '8px',
                      borderRadius: '8px',
                      border: '1px solid #262638',
                      background: '#14141e',
                      color: '#e8e8ee',
                      fontWeight: 500,
                      cursor: 'pointer',
                      marginBottom: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                    }}
                  >
                    <ImageIcon size={13} />
                    <span>Replace image</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditModalKey(selectedAssetStat.key);
                      setEditText('');
                      setEditShowImage(true);
                    }}
                    style={{
                      width: '100%',
                      padding: '8px',
                      borderRadius: '8px',
                      border: '1px solid #7c5cff',
                      background: '#7c5cff',
                      color: '#ffffff',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                    }}
                  >
                    <Pencil size={13} />
                    <span>Edit image</span>
                  </button>
                </div>
              )}

              {/* SHAPE / TEXT PROPERTIES (if shape or text layer selected) */}
              {selectedShapeLayer && (
                <div style={{ borderTop: '1px solid #1b1b26', paddingTop: '12px' }}>
                  <div style={{ fontWeight: 700, color: '#e8e8ee', marginBottom: '10px' }}>
                    {selectedShapeLayer.type === 'text' ? 'Text Layer Properties' : 'Shape Style'}
                  </div>
                  {selectedShapeLayer.type === 'text' && (
                    <div style={{ marginBottom: '8px' }}>
                      <span style={{ color: '#8e8ea0', fontSize: '11px' }}>Text Content</span>
                      <input
                        type="text"
                        value={selectedShapeLayer.text || ''}
                        onChange={(e) =>
                          setShapes((prev: any) =>
                            prev.map((s: any) =>
                              s.id === selectedShapeLayer.id
                                ? { ...s, text: e.target.value, name: `Text: ${e.target.value}` }
                                : s
                            )
                          )
                        }
                        style={{
                          width: '100%',
                          marginTop: '4px',
                          background: '#14141e',
                          border: '1px solid #242434',
                          borderRadius: '6px',
                          padding: '5px 8px',
                        }}
                      />
                    </div>
                  )}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div>
                      <span style={{ color: '#8e8ea0', fontSize: '11px' }}>Fill Color</span>
                      <input
                        type="color"
                        value={selectedShapeLayer.color}
                        onChange={(e) =>
                          setShapes((prev: any) =>
                            prev.map((s: any) =>
                              s.id === selectedShapeLayer.id ? { ...s, color: e.target.value } : s
                            )
                          )
                        }
                        style={{ width: '100%', height: '28px', marginTop: '4px' }}
                      />
                    </div>
                    <div>
                      <span style={{ color: '#8e8ea0', fontSize: '11px' }}>Stroke Color</span>
                      <input
                        type="color"
                        value={selectedShapeLayer.strokeColor}
                        onChange={(e) =>
                          setShapes((prev: any) =>
                            prev.map((s: any) =>
                              s.id === selectedShapeLayer.id
                                ? { ...s, strokeColor: e.target.value }
                                : s
                            )
                          )
                        }
                        style={{ width: '100%', height: '28px', marginTop: '4px' }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TRANSFORM SECTION */}
              <div style={{ borderTop: '1px solid #1b1b26', paddingTop: '12px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '10px',
                  }}
                >
                  <span style={{ fontWeight: 700, color: '#e8e8ee' }}>
                    Transform · المقاسات والأبعاد
                  </span>
                  <button
                    type="button"
                    onClick={() => setScaleLinked((prev: any) => !prev)}
                    title={
                      scaleLinked
                        ? 'فك ربط العرض والارتفاع (تحكم حر في كل بُعد)'
                        : 'ربط نسبة العرض والارتفاع معاً'
                    }
                    style={{
                      background: scaleLinked ? 'rgba(124, 92, 255, 0.2)' : '#14141e',
                      border: scaleLinked ? '1px solid #7c5cff' : '1px solid #28283a',
                      color: scaleLinked ? '#c4b5fd' : '#94a3b8',
                      borderRadius: '5px',
                      padding: '2px 7px',
                      fontSize: '10px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {scaleLinked ? '🔗 متناسق' : '🔓 أبعاد حرة'}
                  </button>
                </div>

                {/* DIRECT PIXEL DIMENSIONS (W x H px) FOR ADDED OR SELECTED LAYER */}
                {(() => {
                  const baseW = selectedAddedLayer
                    ? selectedAddedLayer.width
                    : selectedShapeLayer
                      ? selectedShapeLayer.w
                      : selectedAssetKey && thumbs[selectedAssetKey]
                        ? thumbs[selectedAssetKey].w
                        : canvasW;
                  const baseH = selectedAddedLayer
                    ? selectedAddedLayer.height
                    : selectedShapeLayer
                      ? selectedShapeLayer.h
                      : selectedAssetKey && thumbs[selectedAssetKey]
                        ? thumbs[selectedAssetKey].h
                        : canvasH;
                  const zoomFactor = (activeLayerTransform.zoom ?? 100) / 100;
                  const curPixelW = Math.max(
                    1,
                    Math.round((baseW * Math.abs(activeLayerTransform.sx) * zoomFactor) / 100)
                  );
                  const curPixelH = Math.max(
                    1,
                    Math.round((baseH * Math.abs(activeLayerTransform.sy) * zoomFactor) / 100)
                  );
                  const signX = activeLayerTransform.sx < 0 ? -1 : 1;
                  const signY = activeLayerTransform.sy < 0 ? -1 : 1;

                  return (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        marginBottom: '8px',
                        padding: '7px 8px',
                        borderRadius: '7px',
                        background: 'rgba(124, 92, 255, 0.07)',
                        border: '1px solid rgba(124, 92, 255, 0.25)',
                      }}
                    >
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '52px 1fr 1fr',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <span style={{ color: '#c4b5fd', fontSize: '10.5px', fontWeight: 700 }}>
                          الأبعاد px
                        </span>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            background: '#14141e',
                            border: '1px solid #2b2b40',
                            borderRadius: '6px',
                            padding: '0 6px',
                          }}
                        >
                          <span style={{ color: '#a78bfa', fontSize: '10px', marginRight: '4px' }}>
                            W
                          </span>
                          <input
                            id="edInspectorPixelWidthInput"
                            type="number"
                            min="1"
                            max="4096"
                            aria-label="Layer width in pixels"
                            value={curPixelW}
                            onChange={(e) => {
                              const targetW = Math.max(1, Number(e.target.value) || 1);
                              const newSx =
                                signX * Number(((targetW / Math.max(1, baseW)) * 100).toFixed(2));
                              if (scaleLinked) {
                                const ratio = targetW / Math.max(1, curPixelW);
                                const newSy =
                                  signY *
                                  Number(
                                    (Math.abs(activeLayerTransform.sy) * ratio).toFixed(2)
                                  );
                                updateActiveTransform(
                                  { sx: newSx, sy: newSy },
                                  `تحديد عرض الطبقة ${targetW}px`
                                );
                              } else {
                                updateActiveTransform(
                                  { sx: newSx },
                                  `تحديد عرض الطبقة ${targetW}px`
                                );
                              }
                            }}
                            style={{
                              border: 0,
                              background: 'transparent',
                              padding: '4px 0',
                              textAlign: 'right',
                              width: '100%',
                            }}
                          />
                          <span style={{ color: '#6e6e80', fontSize: '9.5px', marginLeft: '2px' }}>
                            px
                          </span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            background: '#14141e',
                            border: '1px solid #2b2b40',
                            borderRadius: '6px',
                            padding: '0 6px',
                          }}
                        >
                          <span style={{ color: '#a78bfa', fontSize: '10px', marginRight: '4px' }}>
                            H
                          </span>
                          <input
                            id="edInspectorPixelHeightInput"
                            type="number"
                            min="1"
                            max="4096"
                            aria-label="Layer height in pixels"
                            value={curPixelH}
                            onChange={(e) => {
                              const targetH = Math.max(1, Number(e.target.value) || 1);
                              const newSy =
                                signY * Number(((targetH / Math.max(1, baseH)) * 100).toFixed(2));
                              if (scaleLinked) {
                                const ratio = targetH / Math.max(1, curPixelH);
                                const newSx =
                                  signX *
                                  Number(
                                    (Math.abs(activeLayerTransform.sx) * ratio).toFixed(2)
                                  );
                                updateActiveTransform(
                                  { sx: newSx, sy: newSy },
                                  `تحديد ارتفاع الطبقة ${targetH}px`
                                );
                              } else {
                                updateActiveTransform(
                                  { sy: newSy },
                                  `تحديد ارتفاع الطبقة ${targetH}px`
                                );
                              }
                            }}
                            style={{
                              border: 0,
                              background: 'transparent',
                              padding: '4px 0',
                              textAlign: 'right',
                              width: '100%',
                            }}
                          />
                          <span style={{ color: '#6e6e80', fontSize: '9.5px', marginLeft: '2px' }}>
                            px
                          </span>
                        </div>
                      </div>

                      {selectedAddedLayer && (
                        <button
                          type="button"
                          id="edBakeDimensionsBtn"
                          onClick={() => handleBakeAddedLayerDimensions(selectedAddedLayer.id)}
                          style={{
                            width: '100%',
                            padding: '5px 8px',
                            borderRadius: '6px',
                            border: '1px solid rgba(167, 139, 250, 0.5)',
                            background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.24), rgba(99, 102, 241, 0.16))',
                            color: '#f3e8ff',
                            fontSize: '10.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px',
                          }}
                        >
                          <Check size={12} color="#c084fc" />
                          <span>
                            📌 تثبيت المقاسات والأبعاد الحالية ({curPixelW}×{curPixelH}px)
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })()}

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '56px 1fr 1fr 22px',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '8px',
                  }}
                >
                  <span style={{ color: '#8e8ea0', fontSize: '11px' }}>Position</span>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      background: '#14141e',
                      border: '1px solid #242434',
                      borderRadius: '6px',
                      padding: '0 6px',
                    }}
                  >
                    <span style={{ color: '#6e6e80', fontSize: '10px', marginRight: '4px' }}>
                      X
                    </span>
                    <input
                      type="number"
                      step="0.5"
                      value={activeLayerTransform.x}
                      onChange={(e) =>
                        updateActiveTransform({ x: Number(e.target.value) }, 'Updated Position X')
                      }
                      style={{
                        border: 0,
                        background: 'transparent',
                        padding: '4px 0',
                        textAlign: 'right',
                        width: '100%',
                      }}
                    />
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      background: '#14141e',
                      border: '1px solid #242434',
                      borderRadius: '6px',
                      padding: '0 6px',
                    }}
                  >
                    <span style={{ color: '#6e6e80', fontSize: '10px', marginRight: '4px' }}>
                      Y
                    </span>
                    <input
                      type="number"
                      step="0.5"
                      value={activeLayerTransform.y}
                      onChange={(e) =>
                        updateActiveTransform({ y: Number(e.target.value) }, 'Updated Position Y')
                      }
                      style={{
                        border: 0,
                        background: 'transparent',
                        padding: '4px 0',
                        textAlign: 'right',
                        width: '100%',
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    title="إضافة / حذف نقطة تحريك (Keyframe) لـ Position"
                    onClick={() => handleTogglePropertyKeyframe(selectedTarget, 'position')}
                    style={{
                      background:
                        layerKeyframes[selectedTarget]?.position?.[currentFrame] !== undefined
                          ? 'rgba(245,158,11,0.18)'
                          : 'transparent',
                      border:
                        layerKeyframes[selectedTarget]?.position?.[currentFrame] !== undefined
                          ? '1px solid #f59e0b'
                          : '1px solid #2a2a3c',
                      borderRadius: '4px',
                      width: '20px',
                      height: '20px',
                      display: 'grid',
                      placeItems: 'center',
                      color:
                        layerKeyframes[selectedTarget]?.position?.[currentFrame] !== undefined
                          ? '#fbbf24'
                          : '#7e7e90',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    <Diamond size={11} />
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '56px 1fr 1fr 22px',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '8px',
                  }}
                >
                  <span style={{ color: '#8e8ea0', fontSize: '11px' }}>Scale</span>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      background: '#14141e',
                      border: '1px solid #242434',
                      borderRadius: '6px',
                      padding: '0 6px',
                    }}
                  >
                    <span style={{ color: '#6e6e80', fontSize: '10px', marginRight: '4px' }}>
                      SX
                    </span>
                    <input
                      type="number"
                      value={activeLayerTransform.sx}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        updateActiveTransform(
                          scaleLinked ? { sx: v, sy: v } : { sx: v },
                          'Updated Scale'
                        );
                      }}
                      style={{
                        border: 0,
                        background: 'transparent',
                        padding: '4px 0',
                        textAlign: 'right',
                        width: '100%',
                      }}
                    />
                    <span style={{ color: '#6e6e80', fontSize: '10px', marginLeft: '2px' }}>%</span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      background: '#14141e',
                      border: '1px solid #242434',
                      borderRadius: '6px',
                      padding: '0 6px',
                    }}
                  >
                    <span style={{ color: '#6e6e80', fontSize: '10px', marginRight: '4px' }}>
                      SY
                    </span>
                    <input
                      type="number"
                      value={activeLayerTransform.sy}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        updateActiveTransform(
                          scaleLinked ? { sx: v, sy: v } : { sy: v },
                          'Updated Scale'
                        );
                      }}
                      style={{
                        border: 0,
                        background: 'transparent',
                        padding: '4px 0',
                        textAlign: 'right',
                        width: '100%',
                      }}
                    />
                    <span style={{ color: '#6e6e80', fontSize: '10px', marginLeft: '2px' }}>%</span>
                  </div>
                  <button
                    type="button"
                    title="إضافة / حذف نقطة تحريك (Keyframe) لـ Scale"
                    onClick={() => handleTogglePropertyKeyframe(selectedTarget, 'scale')}
                    style={{
                      background:
                        layerKeyframes[selectedTarget]?.scale?.[currentFrame] !== undefined
                          ? 'rgba(245,158,11,0.18)'
                          : 'transparent',
                      border:
                        layerKeyframes[selectedTarget]?.scale?.[currentFrame] !== undefined
                          ? '1px solid #f59e0b'
                          : '1px solid #2a2a3c',
                      borderRadius: '4px',
                      width: '20px',
                      height: '20px',
                      display: 'grid',
                      placeItems: 'center',
                      color:
                        layerKeyframes[selectedTarget]?.scale?.[currentFrame] !== undefined
                          ? '#fbbf24'
                          : '#7e7e90',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    <Diamond size={11} />
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '56px 1fr 22px',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '8px',
                  }}
                >
                  <span style={{ color: '#8e8ea0', fontSize: '11px' }}>Rotation</span>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      background: '#14141e',
                      border: '1px solid #242434',
                      borderRadius: '6px',
                      padding: '0 6px',
                    }}
                  >
                    <span style={{ color: '#6e6e80', fontSize: '10px', marginRight: '4px' }}>
                      R
                    </span>
                    <input
                      type="number"
                      value={activeLayerTransform.rotation}
                      onChange={(e) =>
                        updateActiveTransform(
                          { rotation: Number(e.target.value) },
                          'Updated Rotation'
                        )
                      }
                      style={{
                        border: 0,
                        background: 'transparent',
                        padding: '4px 0',
                        textAlign: 'right',
                        width: '100%',
                      }}
                    />
                    <span style={{ color: '#6e6e80', fontSize: '10px', marginLeft: '4px' }}>
                      deg
                    </span>
                  </div>
                  <button
                    type="button"
                    title="إضافة / حذف نقطة تحريك (Keyframe) لـ Rotation"
                    onClick={() => handleTogglePropertyKeyframe(selectedTarget, 'rotation')}
                    style={{
                      background:
                        layerKeyframes[selectedTarget]?.rotation?.[currentFrame] !== undefined
                          ? 'rgba(245,158,11,0.18)'
                          : 'transparent',
                      border:
                        layerKeyframes[selectedTarget]?.rotation?.[currentFrame] !== undefined
                          ? '1px solid #f59e0b'
                          : '1px solid #2a2a3c',
                      borderRadius: '4px',
                      width: '20px',
                      height: '20px',
                      display: 'grid',
                      placeItems: 'center',
                      color:
                        layerKeyframes[selectedTarget]?.rotation?.[currentFrame] !== undefined
                          ? '#fbbf24'
                          : '#7e7e90',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    <Diamond size={11} />
                  </button>
                </div>

                {/* UNIFORM ZOOM / SCALE WITHOUT STRETCHING (تكبير وتصغير الطبقة بدون مط + بوينت Keyframe) */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '56px 1fr 22px',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <span
                    title="تكبير وتصغير الطبقة بشكل متناسق من دون مط"
                    style={{
                      color: '#c4b5fd',
                      fontSize: '10.5px',
                      fontWeight: 600,
                      lineHeight: 1.15,
                    }}
                  >
                    Zoom
                    <small style={{ display: 'block', color: '#8e8ea0', fontSize: '9px', fontWeight: 400 }}>
                      بدون مط
                    </small>
                  </span>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      background: '#14141e',
                      border: '1px solid rgba(192, 132, 252, 0.35)',
                      borderRadius: '6px',
                      padding: '0 6px',
                      minWidth: 0,
                      overflow: 'hidden',
                    }}
                  >
                    <span
                      style={{
                        color: '#c084fc',
                        fontSize: '10px',
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      Z
                    </span>
                    <input
                      id="edInspectorUniformZoomSlider"
                      type="range"
                      min="10"
                      max="300"
                      step="1"
                      aria-label="Uniform layer zoom slider without stretching"
                      value={Math.min(300, Math.max(10, Math.round(activeLayerTransform.zoom ?? 100)))}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        updateActiveTransform(
                          computeUnstretchedZoomPatch(activeLayerTransform, v),
                          `تكبير/تصغير بدون مط (${v}%)`
                        );
                      }}
                      style={{
                        flex: 1,
                        width: '100%',
                        minWidth: 0,
                        accentColor: '#c084fc',
                        cursor: 'pointer',
                      }}
                    />
                    <input
                      id="edInspectorUniformZoomInput"
                      type="number"
                      min="1"
                      max="1000"
                      step="1"
                      aria-label="Uniform layer zoom percentage without stretching"
                      value={activeLayerTransform.zoom ?? 100}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        updateActiveTransform(
                          computeUnstretchedZoomPatch(activeLayerTransform, v),
                          `تكبير/تصغير بدون مط (${v}%)`
                        );
                      }}
                      style={{
                        border: 0,
                        background: 'transparent',
                        padding: '4px 0',
                        textAlign: 'right',
                        width: '36px',
                        minWidth: 0,
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ color: '#6e6e80', fontSize: '10px', flexShrink: 0 }}>%</span>
                  </div>
                  <button
                    type="button"
                    id="edInspectorZoomKeyframeBtn"
                    aria-label="Add or remove Zoom keyframe point"
                    title="إضافة / حذف نقطة تحريك (Keyframe Point) لتكبير وتصغير الطبقة بدون مط"
                    onClick={() => handleTogglePropertyKeyframe(selectedTarget, 'zoom')}
                    style={{
                      background:
                        layerKeyframes[selectedTarget]?.zoom?.[currentFrame] !== undefined
                          ? 'rgba(245,158,11,0.18)'
                          : 'transparent',
                      border:
                        layerKeyframes[selectedTarget]?.zoom?.[currentFrame] !== undefined
                          ? '1px solid #f59e0b'
                          : '1px solid #2a2a3c',
                      borderRadius: '4px',
                      width: '20px',
                      height: '20px',
                      display: 'grid',
                      placeItems: 'center',
                      color:
                        layerKeyframes[selectedTarget]?.zoom?.[currentFrame] !== undefined
                          ? '#fbbf24'
                          : '#7e7e90',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    <Diamond size={11} />
                  </button>
                </div>
              </div>

              {/* LAYER OPACITY SECTION */}
              <div style={{ borderTop: '1px solid #1b1b26', paddingTop: '12px' }}>
                <div style={{ fontWeight: 700, color: '#e8e8ee', marginBottom: '10px' }}>
                  Layer
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '56px 1fr 22px',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <span style={{ color: '#8e8ea0', fontSize: '11px' }}>Opacity</span>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      background: '#14141e',
                      border: '1px solid #242434',
                      borderRadius: '6px',
                      padding: '0 6px',
                    }}
                  >
                    <span style={{ color: '#6e6e80', fontSize: '10px', marginRight: '4px' }}>
                      O
                    </span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={activeLayerTransform.opacity}
                      onChange={(e) =>
                        updateActiveTransform(
                          { opacity: Number(e.target.value) },
                          'Updated Opacity'
                        )
                      }
                      style={{
                        border: 0,
                        background: 'transparent',
                        padding: '4px 0',
                        textAlign: 'right',
                        width: '100%',
                      }}
                    />
                    <span style={{ color: '#6e6e80', fontSize: '10px', marginLeft: '4px' }}>
                      %
                    </span>
                  </div>
                  <button
                    type="button"
                    title="إضافة / حذف نقطة تحريك (Keyframe) لـ Opacity"
                    onClick={() => handleTogglePropertyKeyframe(selectedTarget, 'opacity')}
                    style={{
                      background:
                        layerKeyframes[selectedTarget]?.opacity?.[currentFrame] !== undefined
                          ? 'rgba(245,158,11,0.18)'
                          : 'transparent',
                      border:
                        layerKeyframes[selectedTarget]?.opacity?.[currentFrame] !== undefined
                          ? '1px solid #f59e0b'
                          : '1px solid #2a2a3c',
                      borderRadius: '4px',
                      width: '20px',
                      height: '20px',
                      display: 'grid',
                      placeItems: 'center',
                      color:
                        layerKeyframes[selectedTarget]?.opacity?.[currentFrame] !== undefined
                          ? '#fbbf24'
                          : '#7e7e90',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    <Diamond size={11} />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* DOCUMENT INSPECTOR */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '6px',
                    background: '#171722',
                    border: '1px solid #262636',
                    display: 'grid',
                    placeItems: 'center',
                    color: '#a0a0b4',
                  }}
                >
                  <FileText size={14} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontWeight: 700,
                      color: '#f2f2f8',
                      fontSize: '13px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {docName}
                  </div>
                  <div style={{ color: '#727284', fontSize: '11px' }}>Document</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                <button
                  type="button"
                  id="edDocFlipHorizBtn"
                  onClick={() => handleFlipLayerHorizontally('DOCUMENT', 'canvas')}
                  style={{
                    padding: '7px 8px',
                    borderRadius: '7px',
                    border: docTransform.sx < 0 ? '1px solid #c084fc' : '1px solid rgba(167, 139, 250, 0.45)',
                    background: docTransform.sx < 0 ? 'rgba(124, 92, 255, 0.35)' : 'rgba(124, 92, 255, 0.14)',
                    color: '#f3e8ff',
                    fontWeight: 700,
                    fontSize: '10.5px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '5px',
                  }}
                >
                  <FlipHorizontal2 size={12} />
                  <span>↔️ شمال ↔ يمين</span>
                </button>
                <button
                  type="button"
                  id="edDocFlipVertBtn"
                  onClick={() => handleFlipLayerVertically('DOCUMENT', 'canvas')}
                  style={{
                    padding: '7px 8px',
                    borderRadius: '7px',
                    border: docTransform.sy < 0 ? '1px solid #c084fc' : '1px solid rgba(167, 139, 250, 0.45)',
                    background: docTransform.sy < 0 ? 'rgba(124, 92, 255, 0.35)' : 'rgba(124, 92, 255, 0.14)',
                    color: '#f3e8ff',
                    fontWeight: 700,
                    fontSize: '10.5px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '5px',
                  }}
                >
                  <FlipVertical2 size={12} />
                  <span>↕️ أعلى ↕ أسفل</span>
                </button>
              </div>

              <div>
                <div
                  style={{
                    fontWeight: 700,
                    color: '#e8e8ee',
                    fontSize: '12px',
                    marginBottom: '6px',
                  }}
                >
                  Last action
                </div>
                <div
                  style={{
                    padding: '9px 11px',
                    borderRadius: '8px',
                    background: 'rgba(124, 92, 255, 0.08)',
                    border: '1px solid rgba(124, 92, 255, 0.35)',
                    color: '#a78bfa',
                    fontSize: '11px',
                    lineHeight: 1.4,
                    wordBreak: 'break-word',
                  }}
                >
                  {lastAction}
                </div>
              </div>

              <div style={{ borderTop: '1px solid #1b1b26', paddingTop: '12px' }}>
                <div
                  style={{
                    fontWeight: 700,
                    color: '#e8e8ee',
                    fontSize: '12px',
                    marginBottom: '8px',
                  }}
                >
                  Scene (Editable)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomCanvasW(canvasW);
                      setCustomCanvasH(canvasH);
                      setProjectSizeModalOpen(true);
                    }}
                    title="فتح نافذة مقاسات المشروع واستدعاء الصورة بالمقاس الأصلي"
                    style={{
                      width: '100%',
                      padding: '6px 8px',
                      borderRadius: '7px',
                      border: '1px solid rgba(167, 139, 250, 0.45)',
                      background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.2), rgba(99, 102, 241, 0.12))',
                      color: '#f3e8ff',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      marginBottom: '4px',
                    }}
                  >
                    <Scaling size={12} color="#c084fc" />
                    <span>📐 مقاسات المشروع والصورة الأصلية</span>
                  </button>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ color: '#8e8ea0' }}>Canvas</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <input
                        type="number"
                        min="16"
                        max="4096"
                        value={customCanvasW || ''}
                        aria-label="Canvas width"
                        onChange={(e) =>
                          setCustomCanvasW(e.target.value === '' ? 0 : Number(e.target.value))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const finalW = Math.max(16, customCanvasW || 300);
                            const finalH = Math.max(16, customCanvasH || 300);
                            setCustomCanvasW(finalW);
                            setCustomCanvasH(finalH);
                            setMovie((m: any) => ({ ...m, w: finalW, h: finalH }));
                            pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices);
                            setLastAction(`📐 تم تأكيد وتطبيق مقاسات المشروع: ${finalW} × ${finalH}px`);
                          }
                        }}
                        style={{
                          width: '52px',
                          background: '#14141e',
                          border: '1px solid #242434',
                          borderRadius: '5px',
                          padding: '2px 4px',
                          textAlign: 'center',
                          color: '#fff',
                          fontSize: '11px',
                          fontWeight: 700,
                        }}
                      />
                      <span style={{ color: '#6e6e80' }}>×</span>
                      <input
                        type="number"
                        min="16"
                        max="4096"
                        value={customCanvasH || ''}
                        aria-label="Canvas height"
                        onChange={(e) =>
                          setCustomCanvasH(e.target.value === '' ? 0 : Number(e.target.value))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const finalW = Math.max(16, customCanvasW || 300);
                            const finalH = Math.max(16, customCanvasH || 300);
                            setCustomCanvasW(finalW);
                            setCustomCanvasH(finalH);
                            setMovie((m: any) => ({ ...m, w: finalW, h: finalH }));
                            pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices);
                            setLastAction(`📐 تم تأكيد وتطبيق مقاسات المشروع: ${finalW} × ${finalH}px`);
                          }
                        }}
                        style={{
                          width: '52px',
                          background: '#14141e',
                          border: '1px solid #242434',
                          borderRadius: '5px',
                          padding: '2px 4px',
                          textAlign: 'center',
                          color: '#fff',
                          fontSize: '11px',
                          fontWeight: 700,
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const finalW = Math.max(16, customCanvasW || 300);
                          const finalH = Math.max(16, customCanvasH || 300);
                          setCustomCanvasW(finalW);
                          setCustomCanvasH(finalH);
                          setMovie((m: any) => ({ ...m, w: finalW, h: finalH }));
                          pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices);
                          setLastAction(`📐 تم تأكيد وتطبيق مقاسات المشروع: ${finalW} × ${finalH}px`);
                        }}
                        title="تأكيد وتطبيق مقاسات المشروع الإدخالية"
                        style={{
                          padding: '3px 7px',
                          borderRadius: '5px',
                          border: '1px solid #8b5cf6',
                          background: 'rgba(124, 92, 255, 0.35)',
                          color: '#f3e8ff',
                          fontSize: '10.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        تأكيد 📐
                      </button>
                    </div>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ color: '#8e8ea0' }}>Frame rate</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <input
                        type="number"
                        min="1"
                        max="120"
                        value={fps}
                        aria-label="Frame rate FPS"
                        onChange={(e) =>
                          setMovie((m: any) => ({
                            ...m,
                            fps: Math.max(1, Math.min(120, Number(e.target.value) || 20)),
                          }))
                        }
                        style={{
                          width: '54px',
                          background: '#14141e',
                          border: '1px solid #242434',
                          borderRadius: '5px',
                          padding: '2px 5px',
                          textAlign: 'right',
                        }}
                      />
                      <span style={{ color: '#8e8ea0', fontSize: '11px' }}>fps</span>
                    </div>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ color: '#8e8ea0' }}>Frames</span>
                    <input
                      type="number"
                      min="1"
                      max="2000"
                      value={totalFrames}
                      aria-label="Total frames"
                      onChange={(e) =>
                        setMovie((m: any) => ({
                          ...m,
                          n: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      style={{
                        width: '64px',
                        background: '#14141e',
                        border: '1px solid #242434',
                        borderRadius: '5px',
                        padding: '2px 5px',
                        textAlign: 'right',
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#8e8ea0' }}>Duration</span>
                    <span style={{ fontWeight: 600, color: '#f0f0f6' }}>
                      {durationSec.toFixed(2)}s
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ borderTop: '1px solid #1b1b26', paddingTop: '12px' }}>
                <div
                  style={{
                    fontWeight: 700,
                    color: '#e8e8ee',
                    fontSize: '12px',
                    marginBottom: '8px',
                  }}
                >
                  Content
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#8e8ea0' }}>Decomposed Layers</span>
                    <span style={{ fontWeight: 600, color: '#f0f0f6' }}>
                      {spriteLayers.length + addedLayers.length + shapes.length}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#8e8ea0' }}>Assets</span>
                    <span style={{ fontWeight: 600, color: '#f0f0f6' }}>
                      {assetStats.assets.length + addedLayers.length + shapes.length}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#8e8ea0' }}>Images</span>
                    <span style={{ fontWeight: 600, color: '#f0f0f6' }}>
                      {(
                        (fileSize ||
                          assetStats.totalBytes +
                            addedLayers.reduce((s: any, l: any) => s + l.bytes, 0)) /
                        (1024 * 1024)
                      ).toFixed(2)}{' '}
                      MB
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#8e8ea0' }}>Audio</span>
                    <span style={{ fontWeight: 600, color: '#f0f0f6' }}>
                      {movie.audiosRaw?.length || 0}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ borderTop: '1px solid #1b1b26', paddingTop: '12px' }}>
                <div
                  style={{
                    fontWeight: 700,
                    color: '#e8e8ee',
                    fontSize: '12px',
                    marginBottom: '6px',
                  }}
                >
                  Signals
                </div>
                <div style={{ color: '#727284', fontSize: '11px' }}>
                  {signals.length === 0
                    ? 'No signals defined.'
                    : `${signals.length} frame cue signal(s) active.`}
                </div>
              </div>
            </>
          )}
        </aside>
  );
}
