import {
  Layers,
  Image as ImageIcon,
  Shapes,
  GitCommitHorizontal,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Download,
  X,
  Sparkles,
  Hash,
  Square,
  Type,
  Trash2,
  Circle,
  Hexagon,
  Eye,
  EyeOff,
  MoveUp,
  MoveDown,
  ArrowUpDown,
  ArrowUpToLine,
  ArrowDownToLine,
  CopyPlus,
  FlipHorizontal2,
  FlipVertical2,
  Clapperboard,
  Palette,
} from 'lucide-react';
import { computeSpriteFrameSpan } from '../../utils/svgaEditorLogic';

export interface AeLeftLayersDrawerProps {
  ctx: Record<string, any>;
}

export function AeLeftLayersDrawer({ ctx }: AeLeftLayersDrawerProps) {
  const {
    addedLayers,
    assetFilter,
    assetSearch,
    assetStats,
    canvasH,
    canvasW,
    currentFrame,
    deletedSpriteIndices,
    docName,
    docTransform,
    effectiveLayerOrder,
    filteredAssets,
    filteredShapes,
    filteredUnifiedLayers,
    fps,
    handleAddShape,
    handleConvertAddedLayerToColorCloneShine,
    handleCreateShineLayer,
    handleDeleteLayer,
    handleDownloadAeScript,
    handleDuplicateLayer,
    handleFlipLayerHorizontally,
    handleFlipLayerVertically,
    handleMoveLayer,
    handleMoveMergedGroupDown,
    handleMoveMergedGroupUp,
    handlePurgeUnusedAssets,
    handleToggleGroupAllLayers,
    handleToggleGroupUngroup,
    hiddenLayerIds,
    isAllLayersGrouped,
    isGroupSublayersExpanded,
    isTheaterMode,
    layerSearch,
    leftTab,
    mergedGroups,
    moveMenuLayerId,
    moveTargetSelectId,
    movie,
    selectedAssetKey,
    selectedTarget,
    setAssetFilter,
    setAssetSearch,
    setCopyMotionModalLayerId,
    setCopyMotionSearch,
    setCurrentFrame,
    setIsGroupSublayersExpanded,
    setLastAction,
    setLayerSearch,
    setLeftTab,
    setMergedGroups,
    setMoveMenuLayerId,
    setMoveTargetSelectId,
    setNewTextModalOpen,
    setSelectedAssetKey,
    setSelectedTarget,
    setShapeSearch,
    setShapes,
    setSignals,
    shapeSearch,
    shapes,
    signals,
    spriteLayers,
    thumbs,
    toggleLayerVisibility,
    totalFrames,
  } = ctx;

  return (
    <>
        {leftTab && !isTheaterMode && (
          <aside
            className="svga-ae-left-drawer"
            style={{
              width: '256px',
              minWidth: '256px',
              background: '#0d0d13',
              borderRight: '1px solid #1b1b26',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            {/* TAB 1: LAYERS */}
            {leftTab === 'layers' && (
              <>
                <div
                  style={{
                    height: '40px',
                    padding: '0 12px',
                    borderBottom: '1px solid #1b1b26',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 600 }}>
                    <Layers size={14} color="#8e8ea0" /> Layers
                  </span>
                  <button
                    type="button"
                    onClick={() => setLeftTab(null)}
                    style={{
                      background: 0,
                      border: 0,
                      color: '#7e7e90',
                      cursor: 'pointer',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    <X size={14} />
                  </button>
                </div>

                <div
                  style={{
                    padding: '8px 10px',
                    borderBottom: '1px solid #1b1b26',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <input
                    type="text"
                    placeholder="Search layers (#136, img_...)"
                    value={layerSearch}
                    onChange={(e) => setLayerSearch(e.target.value)}
                    style={{
                      width: '100%',
                      background: '#13131c',
                      border: '1px solid #232332',
                      borderRadius: '7px',
                      padding: '5px 9px',
                      color: '#e8e8ee',
                      fontSize: '11px',
                    }}
                  />
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      color: '#7e7e90',
                      fontSize: '11px',
                      flexWrap: 'wrap',
                      gap: '4px',
                    }}
                  >
                    <span>
                      {spriteLayers.length + addedLayers.length + shapes.length} decomposed layers
                    </span>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                      {(() => {
                        const isAnyGrouped = isAllLayersGrouped || mergedGroups.some((g: any) => !g.isUngrouped);
                        return (
                          <button
                            type="button"
                            id="edMergeAllLayers"
                            onClick={handleToggleGroupAllLayers}
                            title={
                              isAnyGrouped
                                ? 'فك تجميع الطبقات والرجوع للتحكم في كل طبقة منفردة'
                                : 'تجميع كل ملف في لير واحد مستقل لتسهيل تحريكه وترتيبه للأعلى والأسفل دون فقدان جودة'
                            }
                            style={{
                              background: isAnyGrouped
                                ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.28), rgba(248, 113, 113, 0.18))'
                                : 'linear-gradient(135deg, rgba(124, 92, 255, 0.28), rgba(167, 139, 250, 0.18))',
                              border: isAnyGrouped
                                ? '1px solid rgba(239, 68, 68, 0.55)'
                                : '1px solid rgba(139, 92, 246, 0.55)',
                              color: isAnyGrouped ? '#fca5a5' : '#ddd6fe',
                              borderRadius: '5px',
                              padding: '2px 7px',
                              fontSize: '10px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Layers size={10} color={isAnyGrouped ? '#fca5a5' : '#a78bfa'} />
                            <span>{isAnyGrouped ? 'فك التجميع (Ungroup)' : 'دمج الطبقات كلها في لير واحد'}</span>
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        id="edLayersHeaderFlipHBtn"
                        onClick={() => handleFlipLayerHorizontally(selectedTarget, 'canvas')}
                        title="قلب العنصر أو الطبقة المحددة من الشمال لليمين"
                        aria-label="قلب العنصر المحدد من الشمال لليمين"
                        style={{
                          background: 'rgba(124, 92, 255, 0.18)',
                          border: '1px solid rgba(167, 139, 250, 0.45)',
                          color: '#e9d5ff',
                          borderRadius: '5px',
                          padding: '2px 6px',
                          fontSize: '10px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                        }}
                      >
                        <FlipHorizontal2 size={11} color="#c084fc" />
                        <span>↔️</span>
                      </button>
                      <button
                        type="button"
                        id="edLayersHeaderFlipVBtn"
                        onClick={() => handleFlipLayerVertically(selectedTarget, 'canvas')}
                        title="قلب العنصر أو الطبقة المحددة من الأعلى للأسفل"
                        aria-label="قلب العنصر المحدد من الأعلى للأسفل"
                        style={{
                          background: 'rgba(124, 92, 255, 0.18)',
                          border: '1px solid rgba(167, 139, 250, 0.45)',
                          color: '#e9d5ff',
                          borderRadius: '5px',
                          padding: '2px 6px',
                          fontSize: '10px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                        }}
                      >
                        <FlipVertical2 size={11} color="#c084fc" />
                        <span>↕️</span>
                      </button>
                      {selectedTarget !== 'DOCUMENT' && selectedTarget !== 'GROUP_ALL' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteLayer(selectedTarget)}
                          title="Delete selected layer"
                          style={{
                            background: 'rgba(248,113,113,0.12)',
                            border: '1px solid rgba(248,113,113,0.35)',
                            color: '#f87171',
                            borderRadius: '5px',
                            padding: '2px 6px',
                            fontSize: '10px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                          }}
                        >
                          <Trash2 size={10} /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div style={{ flex: 1, overflowY: 'auto', padding: '6px' }}>
                  {/* Master Group Row when isAllLayersGrouped */}
                  {isAllLayersGrouped && (
                    <div
                      style={{
                        marginBottom: '8px',
                        border: '1px solid rgba(139, 92, 246, 0.5)',
                        borderRadius: '7px',
                        background:
                          selectedTarget === 'GROUP_ALL'
                            ? 'rgba(124, 92, 255, 0.22)'
                            : 'rgba(124, 92, 255, 0.1)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        onClick={() => {
                          setSelectedTarget('GROUP_ALL');
                          setSelectedAssetKey(null);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '7px 9px',
                          cursor: 'pointer',
                        }}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsGroupSublayersExpanded((prev: any) => !prev);
                          }}
                          title={isGroupSublayersExpanded ? 'طي الطبقات الفرعية' : 'عرض الطبقات الفرعية'}
                          style={{
                            background: 0,
                            border: 0,
                            color: '#c4b5fd',
                            cursor: 'pointer',
                            padding: 0,
                            display: 'grid',
                            placeItems: 'center',
                          }}
                        >
                          {isGroupSublayersExpanded ? (
                            <ChevronDown size={13} />
                          ) : (
                            <ChevronRight size={13} />
                          )}
                        </button>
                        <Layers size={14} color="#a78bfa" />
                        <span
                          style={{
                            flex: 1,
                            fontSize: '11px',
                            fontWeight: 700,
                            color: '#f3e8ff',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          📁 مجموعة كل الطبقات ({spriteLayers.length + addedLayers.length + shapes.length} طبقة)
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFlipLayerHorizontally('GROUP_ALL', 'canvas');
                          }}
                          title="قلب مجموعة كل الطبقات من الشمال لليمين"
                          aria-label="قلب مجموعة كل الطبقات شمال لليمين"
                          style={{
                            background: docTransform.sx < 0 ? 'rgba(124, 92, 255, 0.45)' : 'rgba(255,255,255,0.08)',
                            border: '1px solid rgba(167, 139, 250, 0.5)',
                            color: '#f3e8ff',
                            borderRadius: '4px',
                            padding: '2px 4px',
                            cursor: 'pointer',
                            display: 'grid',
                            placeItems: 'center',
                          }}
                        >
                          <FlipHorizontal2 size={11} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFlipLayerVertically('GROUP_ALL', 'canvas');
                          }}
                          title="قلب مجموعة كل الطبقات من الأعلى للأسفل"
                          aria-label="قلب مجموعة كل الطبقات أعلى لأسفل"
                          style={{
                            background: docTransform.sy < 0 ? 'rgba(124, 92, 255, 0.45)' : 'rgba(255,255,255,0.08)',
                            border: '1px solid rgba(167, 139, 250, 0.5)',
                            color: '#f3e8ff',
                            borderRadius: '4px',
                            padding: '2px 4px',
                            cursor: 'pointer',
                            display: 'grid',
                            placeItems: 'center',
                          }}
                        >
                          <FlipVertical2 size={11} />
                        </button>
                        <span
                          style={{
                            fontSize: '9px',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            background: '#7c5cff',
                            color: '#fff',
                            fontWeight: 700,
                            letterSpacing: '0.02em',
                          }}
                        >
                          موحدة
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Document Root Row */}
                  <div
                    onClick={() => {
                      setSelectedTarget('DOCUMENT');
                      setSelectedAssetKey(null);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 8px',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      background:
                        selectedTarget === 'DOCUMENT' && !selectedAssetKey
                          ? '#191926'
                          : 'transparent',
                    }}
                  >
                    <ChevronDown size={12} color="#7e7e90" />
                    <Hash size={13} color="#8e8ea0" />
                    <span
                      style={{
                        flex: 1,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        fontWeight: 600,
                      }}
                    >
                      {docName}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleFlipLayerHorizontally('DOCUMENT', 'canvas');
                      }}
                      title="قلب المشروع بالكامل من الشمال لليمين"
                      aria-label="قلب المشروع شمال لليمين"
                      style={{
                        background: docTransform.sx < 0 ? 'rgba(124, 92, 255, 0.4)' : 'rgba(255,255,255,0.05)',
                        border: docTransform.sx < 0 ? '1px solid #a78bfa' : '1px solid #282838',
                        color: docTransform.sx < 0 ? '#f3e8ff' : '#a78bfa',
                        borderRadius: '4px',
                        padding: '2px 4px',
                        cursor: 'pointer',
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      <FlipHorizontal2 size={11} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleFlipLayerVertically('DOCUMENT', 'canvas');
                      }}
                      title="قلب المشروع بالكامل من الأعلى للأسفل"
                      aria-label="قلب المشروع أعلى لأسفل"
                      style={{
                        background: docTransform.sy < 0 ? 'rgba(124, 92, 255, 0.4)' : 'rgba(255,255,255,0.05)',
                        border: docTransform.sy < 0 ? '1px solid #a78bfa' : '1px solid #282838',
                        color: docTransform.sy < 0 ? '#f3e8ff' : '#a78bfa',
                        borderRadius: '4px',
                        padding: '2px 4px',
                        cursor: 'pointer',
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      <FlipVertical2 size={11} />
                    </button>
                    <span
                      style={{
                        fontSize: '9px',
                        padding: '1px 5px',
                        borderRadius: '4px',
                        background: '#191925',
                        border: '1px solid #282838',
                        color: '#8e8ea0',
                      }}
                    >
                      FRAME
                    </span>
                  </div>

                  {/* Merged SVGA Group Layers */}
                  {mergedGroups.map((mg: any, gIdx: any) => {
                    const isHidden = hiddenLayerIds.has(mg.id);
                    const isSel = selectedTarget === mg.id;
                    const isFlippedH = mg.transform.sx < 0;
                    const isFlippedV = mg.transform.sy < 0;
                    return (
                      <div
                        key={mg.id}
                        id={`merged_group_card_${mg.id}`}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', `merged_group_idx:${gIdx}`);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const raw = e.dataTransfer.getData('text/plain');
                          if (raw.startsWith('merged_group_idx:')) {
                            const fromIdx = Number(raw.replace('merged_group_idx:', ''));
                            if (Number.isFinite(fromIdx) && fromIdx !== gIdx && fromIdx >= 0 && fromIdx < mergedGroups.length) {
                              setMergedGroups((prev: any) => {
                                const next = [...prev];
                                const [moved] = next.splice(fromIdx, 1);
                                next.splice(gIdx, 0, moved);
                                return next;
                              });
                              setSelectedTarget(mg.id);
                              setLastAction(`تم نقل ${mg.name} بالماوس إلى الترتيب #${gIdx + 1}`);
                            }
                          }
                        }}
                        style={{
                          marginTop: '4px',
                          marginBottom: '4px',
                          border: isSel ? '1.5px solid #a78bfa' : '1px solid rgba(124, 92, 255, 0.35)',
                          borderRadius: '7px',
                          background: isSel ? 'rgba(124, 92, 255, 0.25)' : 'rgba(124, 92, 255, 0.08)',
                          overflow: 'hidden',
                          opacity: isHidden ? 0.45 : 1,
                          cursor: 'grab',
                        }}
                      >
                        <div
                          onClick={() => {
                            setSelectedTarget(mg.id);
                            setSelectedAssetKey(null);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '6px 8px',
                            cursor: 'pointer',
                          }}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleLayerVisibility(mg.id);
                            }}
                            title={isHidden ? 'إظهار المجموعة' : 'إخفاء المجموعة'}
                            style={{
                              background: 0,
                              border: 0,
                              color: isHidden ? '#555566' : '#a78bfa',
                              cursor: 'pointer',
                              padding: 0,
                              display: 'grid',
                              placeItems: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {isHidden ? <EyeOff size={13} /> : <Eye size={13} />}
                          </button>
                          <Layers size={14} color="#a78bfa" style={{ flexShrink: 0 }} />
                          <span
                            style={{
                              flex: 1,
                              fontSize: '11px',
                              fontWeight: 700,
                              color: '#f3e8ff',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {mg.name} ({mg.spriteIds.length})
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveMergedGroupUp(mg.id);
                            }}
                            title="رفع المجموعة للأعلى"
                            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid #3e3e52', color: '#c4b5fd', cursor: 'pointer', padding: '2px 4px', borderRadius: '4px', flexShrink: 0 }}
                          >
                            <MoveUp size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveMergedGroupDown(mg.id);
                            }}
                            title="خفض المجموعة للأسفل"
                            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid #3e3e52', color: '#c4b5fd', cursor: 'pointer', padding: '2px 4px', borderRadius: '4px', flexShrink: 0 }}
                          >
                            <MoveDown size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteLayer(mg.id);
                            }}
                            title="حذف المجموعة"
                            style={{ background: 0, border: 0, color: '#f87171', cursor: 'pointer', padding: '1px', flexShrink: 0 }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>

                        {/* Quick Flip Left↔Right, Top↕Bottom & Ungroup row */}
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '3px',
                            padding: '4px 6px 5px',
                            borderTop: '1px solid rgba(167, 139, 250, 0.18)',
                            background: 'rgba(10, 10, 18, 0.36)',
                          }}
                        >
                          <button
                            type="button"
                            id={`edFlipGroupH_${mg.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTarget(mg.id);
                              setSelectedAssetKey(null);
                              handleFlipLayerHorizontally(mg.id, 'canvas');
                            }}
                            title="قلب المجموعة أفقياً من الشمال لليمين (Left ↔ Right)"
                            aria-label={`قلب ${mg.name} من الشمال لليمين`}
                            style={{
                              flex: '1 1 0',
                              minWidth: 0,
                              justifyContent: 'center',
                              background: isFlippedH
                                ? 'linear-gradient(135deg, rgba(124, 92, 255, 0.5), rgba(168, 85, 247, 0.38))'
                                : 'rgba(124, 92, 255, 0.16)',
                              border: isFlippedH ? '1px solid #c084fc' : '1px solid rgba(167, 139, 250, 0.45)',
                              color: '#f3e8ff',
                              borderRadius: '5px',
                              padding: '3px 4px',
                              fontSize: '9.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '2px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <FlipHorizontal2 size={10} color="#e9d5ff" />
                            <span>شمال↔يمين</span>
                          </button>
                          <button
                            type="button"
                            id={`edFlipGroupV_${mg.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTarget(mg.id);
                              setSelectedAssetKey(null);
                              handleFlipLayerVertically(mg.id, 'canvas');
                            }}
                            title="قلب المجموعة عمودياً من الأعلى للأسفل (Top ↕ Bottom)"
                            aria-label={`قلب ${mg.name} من الأعلى للأسفل`}
                            style={{
                              flex: '1 1 0',
                              minWidth: 0,
                              justifyContent: 'center',
                              background: isFlippedV
                                ? 'linear-gradient(135deg, rgba(124, 92, 255, 0.5), rgba(168, 85, 247, 0.38))'
                                : 'rgba(124, 92, 255, 0.16)',
                              border: isFlippedV ? '1px solid #c084fc' : '1px solid rgba(167, 139, 250, 0.45)',
                              color: '#f3e8ff',
                              borderRadius: '5px',
                              padding: '3px 4px',
                              fontSize: '9.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '2px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <FlipVertical2 size={10} color="#e9d5ff" />
                            <span>أعلى↕أسفل</span>
                          </button>
                          <button
                            type="button"
                            id={`edUngroupBtn_${mg.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleGroupUngroup(mg.id);
                            }}
                            title={mg.isUngrouped ? 'تجميع الطبقات المدمجة' : 'فك التجميع (Ungroup)'}
                            style={{
                              flex: '1 1 0',
                              minWidth: 0,
                              background: mg.isUngrouped
                                ? 'rgba(239, 68, 68, 0.25)'
                                : 'rgba(124, 92, 255, 0.3)',
                              border: mg.isUngrouped
                                ? '1px solid rgba(239, 68, 68, 0.5)'
                                : '1px solid #a78bfa',
                              color: mg.isUngrouped ? '#fca5a5' : '#e9d5ff',
                              borderRadius: '5px',
                              padding: '3px 4px',
                              fontSize: '9.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              textAlign: 'center',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {mg.isUngrouped ? 'تجميع' : 'فك التجميع'}
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {/* Unified Visual Layers List (in true stacking hierarchy order) */}
                  {filteredUnifiedLayers.map((layerItem: any) => {
                    const isHidden = hiddenLayerIds.has(layerItem.id);
                    const isSel = selectedTarget === layerItem.id;

                    if (layerItem.type === 'shape') {
                      const sh = layerItem.shape!;
                      return (
                        <div
                          key={sh.id}
                          id={`layer_card_${sh.id}`}
                          onClick={() => {
                            setSelectedTarget(sh.id);
                            setSelectedAssetKey(null);
                          }}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '5px',
                            padding: '6px 8px',
                            borderRadius: '7px',
                            cursor: 'pointer',
                            marginTop: '3px',
                            background: isSel ? '#1d1d2d' : 'rgba(255,255,255,0.02)',
                            border: isSel ? '1px solid #7c5cff' : '1px solid #222230',
                            opacity: isHidden ? 0.45 : 1,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleLayerVisibility(sh.id);
                              }}
                              style={{
                                background: 0,
                                border: 0,
                                color: isHidden ? '#555566' : '#8e8ea0',
                                cursor: 'pointer',
                                padding: 0,
                                display: 'grid',
                                placeItems: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {isHidden ? <EyeOff size={12} /> : <Eye size={12} />}
                            </button>
                            {sh.type === 'text' ? (
                              <Type size={12} color={sh.color} style={{ flexShrink: 0 }} />
                            ) : (
                              <Hexagon size={12} color={sh.color} style={{ flexShrink: 0 }} />
                            )}
                            <span
                              style={{
                                flex: 1,
                                fontWeight: 500,
                                color: '#e8e8ee',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {sh.name}
                            </span>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleFlipLayerHorizontally(sh.id, 'canvas');
                                }}
                                title="قلب الشكل/النص من الشمال لليمين"
                                aria-label={`قلب ${sh.name} شمال لليمين`}
                                style={{ background: 'rgba(124, 92, 255, 0.14)', border: '1px solid rgba(167,139,250,0.4)', color: '#e9d5ff', cursor: 'pointer', padding: '2px 4px', borderRadius: '5px' }}
                              >
                                <FlipHorizontal2 size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleFlipLayerVertically(sh.id, 'canvas');
                                }}
                                title="قلب الشكل/النص من الأعلى للأسفل"
                                aria-label={`قلب ${sh.name} أعلى لأسفل`}
                                style={{ background: 'rgba(124, 92, 255, 0.14)', border: '1px solid rgba(167,139,250,0.4)', color: '#e9d5ff', cursor: 'pointer', padding: '2px 4px', borderRadius: '5px' }}
                              >
                                <FlipVertical2 size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMoveMenuLayerId(moveMenuLayerId === sh.id ? null : sh.id);
                                }}
                                title="نقل وترتيب الطبقة في المشروع (Move Layer)"
                                style={{
                                  background: moveMenuLayerId === sh.id ? 'rgba(124, 92, 255, 0.28)' : 'rgba(255,255,255,0.05)',
                                  border: moveMenuLayerId === sh.id ? '1px solid #8b5cf6' : '1px solid #2a2a3c',
                                  color: moveMenuLayerId === sh.id ? '#f3e8ff' : '#c4b5fd',
                                  borderRadius: '6px',
                                  padding: '3px 7px',
                                  fontSize: '10.5px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px',
                                }}
                              >
                                <ArrowUpDown size={11} color="#a78bfa" />
                                <span>نقل</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveLayer(sh.id, 'up');
                                }}
                                title="رفع الطبقة للأعلى (Move Up)"
                                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid #28283a', color: '#a78bfa', cursor: 'pointer', padding: '2px 4px', borderRadius: '5px' }}
                              >
                                <ChevronUp size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveLayer(sh.id, 'down');
                                }}
                                title="خفض الطبقة للأسفل (Move Down)"
                                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid #28283a', color: '#a78bfa', cursor: 'pointer', padding: '2px 4px', borderRadius: '5px' }}
                              >
                                <ChevronDown size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteLayer(sh.id);
                                }}
                                title="Delete layer"
                                style={{
                                  background: 0,
                                  border: 0,
                                  color: '#727284',
                                  cursor: 'pointer',
                                  padding: '2px',
                                }}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>

                          {/* Move Menu Popover for Shape */}
                          {moveMenuLayerId === sh.id && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                background: '#12121c',
                                border: '1px solid #2e2e42',
                                borderRadius: '8px',
                                padding: '10px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '8px',
                                marginTop: '6px',
                                boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #242436', paddingBottom: '6px' }}>
                                <span style={{ fontSize: '11px', fontWeight: 700, color: '#c4b5fd', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                  <ArrowUpDown size={12} color="#8b5cf6" />
                                  <span>نقل وترتيب الطبقة في المشروع</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setMoveMenuLayerId(null)}
                                  style={{ background: 0, border: 0, color: '#8e8ea0', cursor: 'pointer', padding: '2px', borderRadius: '4px', display: 'grid', placeItems: 'center' }}
                                >
                                  <X size={13} />
                                </button>
                              </div>
                              <div style={{ display: 'flex', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => handleMoveLayer(sh.id, 'top')}
                                  title="أعلى الكل (Frontmost)"
                                  style={{
                                    flex: 1,
                                    background: 'rgba(124, 92, 255, 0.16)',
                                    border: '1px solid rgba(167, 139, 250, 0.4)',
                                    color: '#f3e8ff',
                                    borderRadius: '6px',
                                    padding: '5px 8px',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  <ArrowUpToLine size={12} color="#c4b5fd" />
                                  <span>أعلى الكل ⤒</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMoveLayer(sh.id, 'bottom')}
                                  title="أسفل الكل (Backmost)"
                                  style={{
                                    flex: 1,
                                    background: 'rgba(124, 92, 255, 0.16)',
                                    border: '1px solid rgba(167, 139, 250, 0.4)',
                                    color: '#f3e8ff',
                                    borderRadius: '6px',
                                    padding: '5px 8px',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  <ArrowDownToLine size={12} color="#c4b5fd" />
                                  <span>أسفل الكل ⤓</span>
                                </button>
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '2px' }}>
                                <span style={{ fontSize: '10px', color: '#9ca3af', fontWeight: 600 }}>نقل نسبة لطبقة أخرى:</span>
                                <div style={{ display: 'flex', gap: '4px' }}>
                                  <select
                                    value={moveTargetSelectId}
                                    onChange={(e) => setMoveTargetSelectId(e.target.value)}
                                    style={{
                                      flex: 1,
                                      background: '#0a0a10',
                                      border: '1px solid #2e2e42',
                                      borderRadius: '6px',
                                      color: '#f3e8ff',
                                      fontSize: '11px',
                                      padding: '4px 8px',
                                      outline: 'none',
                                    }}
                                  >
                                    <option value="">-- اختر الطبقة المرجعية --</option>
                                    {effectiveLayerOrder.filter((id: any) => id !== sh.id).map((id: any) => {
                                      let label = id;
                                      if (id.startsWith('sprite_')) {
                                        const sIdx = Number(id.replace('sprite_', ''));
                                        const sp = movie.sp[sIdx];
                                        label = `#${movie.sp.length - sIdx} · ${sp?.key || 'sprite'}`;
                                      } else if (id.startsWith('layer_')) {
                                        const foundAl = addedLayers.find((x: any) => x.id === id);
                                        label = foundAl?.name || id;
                                      } else if (id.startsWith('shape_')) {
                                        const foundSh = shapes.find((x: any) => x.id === id);
                                        label = foundSh?.name || id;
                                      }
                                      return <option key={id} value={id}>{label}</option>;
                                    })}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={!moveTargetSelectId}
                                    onClick={() => handleMoveLayer(sh.id, 'above', moveTargetSelectId)}
                                    title="وضع فوق الطبقة المختارة"
                                    style={{
                                      background: !moveTargetSelectId ? 'rgba(255,255,255,0.04)' : 'rgba(16, 185, 129, 0.2)',
                                      border: !moveTargetSelectId ? '1px solid #222232' : '1px solid rgba(16, 185, 129, 0.5)',
                                      color: !moveTargetSelectId ? '#555' : '#6ee7b7',
                                      borderRadius: '6px',
                                      padding: '4px 8px',
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      cursor: !moveTargetSelectId ? 'not-allowed' : 'pointer',
                                    }}
                                  >
                                    فوقها ↑
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!moveTargetSelectId}
                                    onClick={() => handleMoveLayer(sh.id, 'below', moveTargetSelectId)}
                                    title="وضع تحت الطبقة المختارة"
                                    style={{
                                      background: !moveTargetSelectId ? 'rgba(255,255,255,0.04)' : 'rgba(56, 189, 248, 0.2)',
                                      border: !moveTargetSelectId ? '1px solid #222232' : '1px solid rgba(56, 189, 248, 0.5)',
                                      color: !moveTargetSelectId ? '#555' : '#7dd3fc',
                                      borderRadius: '6px',
                                      padding: '4px 8px',
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      cursor: !moveTargetSelectId ? 'not-allowed' : 'pointer',
                                    }}
                                  >
                                    تحتها ↓
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    }

                    if (layerItem.type === 'added') {
                      const al = layerItem.addedLayer!;
                      const isShine = !!al.shineConfig?.enabled;
                      const targetLid = al.shineConfig?.targetLayerId;
                      const isTargetDoc = !targetLid || targetLid === 'DOCUMENT';

                      let targetName = 'كامل المشروع';
                      if (!isTargetDoc && targetLid) {
                        if (targetLid.startsWith('sprite_')) {
                          const sIdx = Number(targetLid.replace('sprite_', ''));
                          const sp = movie.sp[sIdx];
                          targetName = `#${movie.sp.length - sIdx} (${sp?.key || 'طبقة'})`;
                        } else {
                          const foundAl = addedLayers.find((x: any) => x.id === targetLid);
                          targetName = foundAl?.name || targetLid;
                        }
                      }

                      return (
                        <div
                          key={al.id}
                          id={`layer_card_${al.id}`}
                          onClick={() => {
                            setSelectedTarget(al.id);
                            setSelectedAssetKey(null);
                          }}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '5px',
                            padding: '6px 8px',
                            borderRadius: '7px',
                            cursor: 'pointer',
                            marginTop: '3px',
                            background: isSel
                              ? (isShine ? 'rgba(124, 92, 255, 0.22)' : '#1d1d2d')
                              : (isShine ? 'rgba(124, 92, 255, 0.08)' : 'rgba(255,255,255,0.02)'),
                            border: isSel
                              ? (isShine ? '1px solid #a78bfa' : '1px solid #7c5cff')
                              : (isShine ? '1px solid rgba(124, 92, 255, 0.35)' : '1px solid #222230'),
                            opacity: isHidden ? 0.45 : 1,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleLayerVisibility(al.id);
                              }}
                              style={{
                                background: 0,
                                border: 0,
                                color: isHidden ? '#555566' : '#8e8ea0',
                                cursor: 'pointer',
                                padding: 0,
                                display: 'grid',
                                placeItems: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {isHidden ? <EyeOff size={12} /> : <Eye size={12} />}
                            </button>
                            {isShine ? (
                              <Sparkles size={13} color="#c084fc" style={{ flexShrink: 0 }} />
                            ) : (
                              <ImageIcon size={12} color="#a78bfa" style={{ flexShrink: 0 }} />
                            )}
                            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', overflow: 'hidden' }}>
                                <span
                                  style={{
                                    fontWeight: 600,
                                    color: isShine ? '#e9d5ff' : '#e8e8ee',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {al.name}
                                </span>
                                {isShine && (
                                  <span
                                    style={{
                                      fontSize: '9px',
                                      padding: '1px 4px',
                                      borderRadius: '3px',
                                      background: 'rgba(124, 92, 255, 0.3)',
                                      color: '#f3e8ff',
                                      fontWeight: 700,
                                      whiteSpace: 'nowrap',
                                      flexShrink: 0,
                                    }}
                                  >
                                    ✨ لمعة
                                  </span>
                                )}
                              </div>
                              <span
                                style={{
                                  fontSize: '9.5px',
                                  color: isShine ? '#c084fc' : (al.copiedFromKey ? '#34d399' : '#727284'),
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {isShine
                                  ? (isTargetDoc ? 'لمعة على كامل المشروع' : `🎯 فوق الطبقة: ${targetName}`)
                                  : al.copiedFromKey
                                  ? `🎬 حركة: ${al.copiedFromKey} · F${al.inFrame}–${al.outFrame}`
                                  : `ADDED · ${al.width}×${al.height}`}
                              </span>
                            </div>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMoveMenuLayerId(moveMenuLayerId === al.id ? null : al.id);
                                }}
                                title="نقل وترتيب الطبقة في المشروع (Move Layer)"
                                style={{
                                  background: isShine
                                    ? 'rgba(124, 92, 255, 0.2)'
                                    : (moveMenuLayerId === al.id ? 'rgba(124, 92, 255, 0.28)' : 'rgba(255,255,255,0.05)'),
                                  border: isShine
                                    ? '1px solid rgba(167, 139, 250, 0.45)'
                                    : (moveMenuLayerId === al.id ? '1px solid #8b5cf6' : '1px solid #28283a'),
                                  color: isShine ? '#e9d5ff' : (moveMenuLayerId === al.id ? '#f3e8ff' : '#c4b5fd'),
                                  borderRadius: '6px',
                                  padding: '3px 8px',
                                  fontSize: '10.5px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                              >
                                <ArrowUpDown size={11} color={isShine ? '#c084fc' : '#a78bfa'} />
                                <span>نقل</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveLayer(al.id, 'up');
                                }}
                                title="رفع الطبقة للأعلى (Move Up)"
                                style={{
                                  background: isShine ? 'rgba(124, 92, 255, 0.16)' : 'rgba(255,255,255,0.04)',
                                  border: isShine ? '1px solid rgba(167, 139, 250, 0.4)' : '1px solid #28283a',
                                  color: isShine ? '#e9d5ff' : '#a78bfa',
                                  cursor: 'pointer',
                                  padding: '2px 4px',
                                  borderRadius: '5px',
                                }}
                              >
                                <ChevronUp size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveLayer(al.id, 'down');
                                }}
                                title="خفض الطبقة للأسفل (Move Down)"
                                style={{
                                  background: isShine ? 'rgba(124, 92, 255, 0.16)' : 'rgba(255,255,255,0.04)',
                                  border: isShine ? '1px solid rgba(167, 139, 250, 0.4)' : '1px solid #28283a',
                                  color: isShine ? '#e9d5ff' : '#a78bfa',
                                  cursor: 'pointer',
                                  padding: '2px 4px',
                                  borderRadius: '5px',
                                }}
                              >
                                <ChevronDown size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteLayer(al.id);
                                }}
                                title="Delete layer"
                                style={{
                                  background: 0,
                                  border: 0,
                                  color: isShine ? '#fca5a5' : '#727284',
                                  cursor: 'pointer',
                                  padding: '2px',
                                }}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>

                          {/* Move Menu Popover for Added Layer */}
                          {moveMenuLayerId === al.id && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                background: '#12121c',
                                border: '1px solid #2e2e42',
                                borderRadius: '8px',
                                padding: '10px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '8px',
                                marginTop: '6px',
                                boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #242436', paddingBottom: '6px' }}>
                                <span style={{ fontSize: '11px', fontWeight: 700, color: '#c4b5fd', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                  <ArrowUpDown size={12} color="#8b5cf6" />
                                  <span>نقل وترتيب الطبقة في المشروع</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setMoveMenuLayerId(null)}
                                  style={{ background: 0, border: 0, color: '#8e8ea0', cursor: 'pointer', padding: '2px', borderRadius: '4px', display: 'grid', placeItems: 'center' }}
                                >
                                  <X size={13} />
                                </button>
                              </div>
                              <div style={{ display: 'flex', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => handleMoveLayer(al.id, 'top')}
                                  title="أعلى الكل (Frontmost)"
                                  style={{
                                    flex: 1,
                                    background: 'rgba(124, 92, 255, 0.16)',
                                    border: '1px solid rgba(167, 139, 250, 0.4)',
                                    color: '#f3e8ff',
                                    borderRadius: '6px',
                                    padding: '5px 8px',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  <ArrowUpToLine size={12} color="#c4b5fd" />
                                  <span>أعلى الكل ⤒</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMoveLayer(al.id, 'bottom')}
                                  title="أسفل الكل (Backmost)"
                                  style={{
                                    flex: 1,
                                    background: 'rgba(124, 92, 255, 0.16)',
                                    border: '1px solid rgba(167, 139, 250, 0.4)',
                                    color: '#f3e8ff',
                                    borderRadius: '6px',
                                    padding: '5px 8px',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  <ArrowDownToLine size={12} color="#c4b5fd" />
                                  <span>أسفل الكل ⤓</span>
                                </button>
                              </div>

                              {isShine && !isTargetDoc && (
                                <button
                                  type="button"
                                  onClick={() => handleMoveLayer(al.id, 'above', targetLid)}
                                  title="وضع اللمعة فوق الطبقة المستهدفة مباشرة"
                                  style={{
                                    background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.28), rgba(99, 102, 241, 0.18))',
                                    border: '1px solid rgba(167, 139, 250, 0.5)',
                                    color: '#f3e8ff',
                                    borderRadius: '6px',
                                    padding: '6px 10px',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '5px',
                                    boxShadow: '0 2px 8px rgba(124, 92, 255, 0.16)',
                                  }}
                                >
                                  <Sparkles size={12} color="#c084fc" />
                                  <span>🎯 وضع فوق الطبقة المستهدفة مباشرة ({targetName})</span>
                                </button>
                              )}

                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '2px' }}>
                                <span style={{ fontSize: '10px', color: '#9ca3af', fontWeight: 600 }}>نقل نسبة لطبقة أخرى:</span>
                                <div style={{ display: 'flex', gap: '4px' }}>
                                  <select
                                    value={moveTargetSelectId}
                                    onChange={(e) => setMoveTargetSelectId(e.target.value)}
                                    style={{
                                      flex: 1,
                                      background: '#0a0a10',
                                      border: '1px solid #2e2e42',
                                      borderRadius: '6px',
                                      color: '#f3e8ff',
                                      fontSize: '11px',
                                      padding: '4px 8px',
                                      outline: 'none',
                                    }}
                                  >
                                    <option value="">-- اختر الطبقة المرجعية --</option>
                                    {effectiveLayerOrder.filter((id: any) => id !== al.id).map((id: any) => {
                                      let label = id;
                                      if (id.startsWith('sprite_')) {
                                        const sIdx = Number(id.replace('sprite_', ''));
                                        const sp = movie.sp[sIdx];
                                        label = `#${movie.sp.length - sIdx} · ${sp?.key || 'sprite'}`;
                                      } else if (id.startsWith('layer_')) {
                                        const foundAl = addedLayers.find((x: any) => x.id === id);
                                        label = foundAl?.name || id;
                                      } else if (id.startsWith('shape_')) {
                                        const foundSh = shapes.find((x: any) => x.id === id);
                                        label = foundSh?.name || id;
                                      }
                                      return <option key={id} value={id}>{label}</option>;
                                    })}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={!moveTargetSelectId}
                                    onClick={() => handleMoveLayer(al.id, 'above', moveTargetSelectId)}
                                    title="وضع فوق الطبقة المختارة"
                                    style={{
                                      background: !moveTargetSelectId ? 'rgba(255,255,255,0.04)' : 'rgba(124, 92, 255, 0.24)',
                                      border: !moveTargetSelectId ? '1px solid #222232' : '1px solid rgba(167, 139, 250, 0.5)',
                                      color: !moveTargetSelectId ? '#555' : '#f3e8ff',
                                      borderRadius: '6px',
                                      padding: '4px 8px',
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      cursor: !moveTargetSelectId ? 'not-allowed' : 'pointer',
                                    }}
                                  >
                                    فوقها ↑
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!moveTargetSelectId}
                                    onClick={() => handleMoveLayer(al.id, 'below', moveTargetSelectId)}
                                    title="وضع تحت الطبقة المختارة"
                                    style={{
                                      background: !moveTargetSelectId ? 'rgba(255,255,255,0.04)' : 'rgba(139, 92, 246, 0.2)',
                                      border: !moveTargetSelectId ? '1px solid #222232' : '1px solid rgba(139, 92, 246, 0.45)',
                                      color: !moveTargetSelectId ? '#555' : '#ddd6fe',
                                      borderRadius: '6px',
                                      padding: '4px 8px',
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      cursor: !moveTargetSelectId ? 'not-allowed' : 'pointer',
                                    }}
                                  >
                                    تحتها ↓
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}

                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', paddingLeft: '16px', flexWrap: 'wrap' }}>
                            {!isShine && (
                              <button
                                type="button"
                                className="btn-copy-motion-layer"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedTarget(al.id);
                                  setSelectedAssetKey(null);
                                  setCopyMotionSearch('');
                                  setCopyMotionModalLayerId(al.id);
                                }}
                                title="اختر طبقة من ملف SVGA لأخذ نفس الحركة والأنيميشن والفريمات"
                                style={{
                                  flex: 1,
                                  background: al.copiedFromKey
                                    ? 'linear-gradient(135deg, rgba(124, 92, 255, 0.28), rgba(99, 102, 241, 0.2))'
                                    : 'rgba(124, 92, 255, 0.16)',
                                  border: al.copiedFromKey
                                    ? '1px solid rgba(167, 139, 250, 0.55)'
                                    : '1px solid rgba(124, 92, 255, 0.45)',
                                  color: al.copiedFromKey ? '#f3e8ff' : '#c4b5fd',
                                  borderRadius: '6px',
                                  padding: '4px 8px',
                                  fontSize: '10.5px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '4px',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <Clapperboard size={11} color="#c084fc" />
                                <span>{al.copiedFromKey ? 'تغيير الحركة' : 'نسخ حركة SVGA'}</span>
                              </button>
                            )}

                            {!isShine ? (
                              <>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCreateShineLayer(al.id, 'beam_sweep');
                                  }}
                                  title="إضافة طبقة لمعة شعاع احترافية على هذه الطبقة (Shine Layer)"
                                  style={{
                                    background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.26), rgba(99, 102, 241, 0.18))',
                                    border: '1px solid rgba(167, 139, 250, 0.5)',
                                    color: '#f3e8ff',
                                    borderRadius: '6px',
                                    padding: '4px 7px',
                                    fontSize: '10px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  <Sparkles size={10} color="#c084fc" />
                                  <span>لمعة</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCreateShineLayer(al.id, 'layer_color_clone');
                                  }}
                                  title="إضافة لمعة ثانية من نفس هذه الطبقة بألوان متغيرة"
                                  style={{
                                    background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.26), rgba(99, 102, 241, 0.18))',
                                    border: '1px solid rgba(167, 139, 250, 0.5)',
                                    color: '#f3e8ff',
                                    borderRadius: '6px',
                                    padding: '4px 7px',
                                    fontSize: '10px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  <Palette size={10} color="#c084fc" />
                                  <span>لمعة ٢ ملونة</span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-make-shine-added"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleConvertAddedLayerToColorCloneShine(al.id);
                                  }}
                                  title="نسخ هذه الطبقة تلقائياً وإضافة طبقة ثانية فوقها مع تطبيق تأثير اللمعة والفيذر (Feather)"
                                  style={{
                                    background: 'rgba(124, 92, 255, 0.2)',
                                    border: '1px solid rgba(167, 139, 250, 0.5)',
                                    color: '#f3e8ff',
                                    borderRadius: '6px',
                                    padding: '4px 7px',
                                    fontSize: '10px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  <Sparkles size={10} color="#c084fc" />
                                  <span>جعلها لامعة</span>
                                </button>
                              </>
                            ) : null}

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDuplicateLayer(al.id, 'none');
                              }}
                              title="نسخ طبقة ثانية مباشرة فوق هذه الطبقة (Duplicate Layer)"
                              style={{
                                background: isShine
                                  ? 'linear-gradient(135deg, rgba(124, 92, 255, 0.26), rgba(99, 102, 241, 0.18))'
                                  : 'rgba(255, 255, 255, 0.05)',
                                border: isShine
                                  ? '1px solid rgba(167, 139, 250, 0.5)'
                                  : '1px solid #28283a',
                                color: isShine ? '#f3e8ff' : '#e8e8ee',
                                borderRadius: '6px',
                                padding: '4px 8px',
                                fontSize: '10.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <CopyPlus size={11} color={isShine ? '#c084fc' : '#e8e8ee'} />
                              <span>نسخ</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleFlipLayerHorizontally(al.id, 'canvas');
                              }}
                              title="قلب الطبقة الحالية من الشمال لليمين"
                              aria-label={`قلب ${al.name} شمال لليمين`}
                              style={{
                                background: 'rgba(124, 92, 255, 0.16)',
                                border: '1px solid rgba(167, 139, 250, 0.45)',
                                color: '#f3e8ff',
                                borderRadius: '6px',
                                padding: '4px 7px',
                                fontSize: '10px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <FlipHorizontal2 size={11} color="#c084fc" />
                              <span>↔️</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleFlipLayerVertically(al.id, 'canvas');
                              }}
                              title="قلب الطبقة الحالية من الأعلى للأسفل"
                              aria-label={`قلب ${al.name} أعلى لأسفل`}
                              style={{
                                background: 'rgba(124, 92, 255, 0.16)',
                                border: '1px solid rgba(167, 139, 250, 0.45)',
                                color: '#f3e8ff',
                                borderRadius: '6px',
                                padding: '4px 7px',
                                fontSize: '10px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <FlipVertical2 size={11} color="#c084fc" />
                              <span>↕️</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDuplicateLayer(al.id, 'canvas');
                              }}
                              title="نسخ الطبقة وعكسها من الشمال لليمين (Mirror Left-to-Right)"
                              style={{
                                background: isShine
                                  ? 'linear-gradient(135deg, rgba(124, 92, 255, 0.26), rgba(99, 102, 241, 0.18))'
                                  : 'rgba(255, 255, 255, 0.05)',
                                border: isShine
                                  ? '1px solid rgba(167, 139, 250, 0.5)'
                                  : '1px solid #28283a',
                                color: isShine ? '#f3e8ff' : '#e8e8ee',
                                borderRadius: '6px',
                                padding: '4px 8px',
                                fontSize: '10.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <FlipHorizontal2 size={11} color={isShine ? '#c084fc' : '#e8e8ee'} />
                              <span>عكس</span>
                            </button>
                          </div>
                        </div>
                      );
                    }

                    // layerItem.type === 'sprite'
                    const sl = layerItem;
                    const th = sl.key ? thumbs[sl.key] : undefined;
                    const parentGroup = mergedGroups.find((g: any) => g.spriteIds.includes(sl.id));
                    // If in a grouped merged group, skip rendering in main list unless ungrouped
                    if (parentGroup && !parentGroup.isUngrouped) return null;

                    return (
                      <div
                        key={sl.id}
                        id={`layer_card_${sl.id}`}
                        onClick={() => {
                          setSelectedTarget(sl.id);
                          setSelectedAssetKey(sl.key || null);
                        }}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '5px',
                          padding: '6px 8px 6px 12px',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          marginTop: '2px',
                          background: isSel ? '#1d1d2d' : 'transparent',
                          border: isSel ? '1px solid #7c5cff' : '1px solid transparent',
                          opacity: isHidden ? 0.45 : 1,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleLayerVisibility(sl.id);
                            }}
                            title={isHidden ? 'Show layer' : 'Hide layer'}
                            style={{
                              background: 0,
                              border: 0,
                              color: isHidden ? '#555566' : '#8e8ea0',
                              cursor: 'pointer',
                              padding: 0,
                              display: 'grid',
                              placeItems: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {isHidden ? <EyeOff size={12} /> : <Eye size={12} />}
                          </button>
                          <div
                            style={{
                              width: '22px',
                              height: '22px',
                              borderRadius: '4px',
                              background:
                                'repeating-conic-gradient(#22222c 0 25%, #17171f 0 50%) 0 0 / 8px 8px',
                              display: 'grid',
                              placeItems: 'center',
                              overflow: 'hidden',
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
                              <ImageIcon size={11} color="#8e8ea0" />
                            )}
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span style={{ color: '#a78bfa', fontSize: '10px', fontWeight: 700 }}>
                                #{sl.displayNum}
                              </span>
                              <span
                                style={{
                                  fontWeight: 500,
                                  color: '#e8e8ee',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {sl.key}
                              </span>
                            </div>
                            {sl.span && (
                              <span style={{ fontSize: '10px', color: '#727284' }}>
                                F{sl.span.firstFrame}–{sl.span.lastFrame} ({sl.span.activeCount}f)
                                {sl.span.isStatic ? ' · static' : ''}
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleFlipLayerHorizontally(sl.id, 'canvas');
                              }}
                              title={`قلب الطبقة #${sl.displayNum} من الشمال لليمين`}
                              aria-label={`قلب الطبقة #${sl.displayNum} شمال لليمين`}
                              style={{ background: 'rgba(124, 92, 255, 0.14)', border: '1px solid rgba(167, 139, 250, 0.4)', color: '#e9d5ff', cursor: 'pointer', padding: '2px 4px', borderRadius: '5px' }}
                            >
                              <FlipHorizontal2 size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleFlipLayerVertically(sl.id, 'canvas');
                              }}
                              title={`قلب الطبقة #${sl.displayNum} من الأعلى للأسفل`}
                              aria-label={`قلب الطبقة #${sl.displayNum} أعلى لأسفل`}
                              style={{ background: 'rgba(124, 92, 255, 0.14)', border: '1px solid rgba(167, 139, 250, 0.4)', color: '#e9d5ff', cursor: 'pointer', padding: '2px 4px', borderRadius: '5px' }}
                            >
                              <FlipVertical2 size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMoveMenuLayerId(moveMenuLayerId === sl.id ? null : sl.id);
                              }}
                              title="نقل وترتيب الطبقة في المشروع (Move Layer)"
                              style={{
                                background: moveMenuLayerId === sl.id ? 'rgba(124, 92, 255, 0.28)' : 'rgba(255,255,255,0.05)',
                                border: moveMenuLayerId === sl.id ? '1px solid #8b5cf6' : '1px solid #2a2a3c',
                                color: moveMenuLayerId === sl.id ? '#f3e8ff' : '#c4b5fd',
                                borderRadius: '6px',
                                padding: '3px 7px',
                                fontSize: '10.5px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                              }}
                            >
                              <ArrowUpDown size={11} color="#a78bfa" />
                              <span>نقل</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveLayer(sl.id, 'up');
                              }}
                              title="رفع الطبقة للأعلى (Move Up)"
                              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid #28283a', color: '#a78bfa', cursor: 'pointer', padding: '2px 4px', borderRadius: '5px' }}
                            >
                              <ChevronUp size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveLayer(sl.id, 'down');
                              }}
                              title="خفض الطبقة للأسفل (Move Down)"
                              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid #28283a', color: '#a78bfa', cursor: 'pointer', padding: '2px 4px', borderRadius: '5px' }}
                            >
                              <ChevronDown size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteLayer(sl.id);
                              }}
                              title={`Delete layer #${sl.displayNum}`}
                              style={{
                                background: 0,
                                border: 0,
                                color: '#727284',
                                cursor: 'pointer',
                                padding: '2px',
                              }}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>

                        {/* Move Menu Popover for Sprite Layer */}
                        {moveMenuLayerId === sl.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              background: '#12121c',
                              border: '1px solid #2e2e42',
                              borderRadius: '8px',
                              padding: '10px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                              marginTop: '6px',
                              boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #242436', paddingBottom: '6px' }}>
                              <span style={{ fontSize: '11px', fontWeight: 700, color: '#c4b5fd', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                <ArrowUpDown size={12} color="#8b5cf6" />
                                <span>نقل وترتيب الطبقة #{sl.displayNum}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setMoveMenuLayerId(null)}
                                style={{ background: 0, border: 0, color: '#8e8ea0', cursor: 'pointer', padding: '2px', borderRadius: '4px', display: 'grid', placeItems: 'center' }}
                              >
                                <X size={13} />
                              </button>
                            </div>
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => handleMoveLayer(sl.id, 'top')}
                                title="أعلى الكل (Frontmost)"
                                style={{
                                  flex: 1,
                                  background: 'rgba(124, 92, 255, 0.16)',
                                  border: '1px solid rgba(167, 139, 250, 0.4)',
                                  color: '#f3e8ff',
                                  borderRadius: '6px',
                                  padding: '5px 8px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '4px',
                                }}
                              >
                                <ArrowUpToLine size={12} color="#c4b5fd" />
                                <span>أعلى الكل ⤒</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveLayer(sl.id, 'bottom')}
                                title="أسفل الكل (Backmost)"
                                style={{
                                  flex: 1,
                                  background: 'rgba(124, 92, 255, 0.16)',
                                  border: '1px solid rgba(167, 139, 250, 0.4)',
                                  color: '#f3e8ff',
                                  borderRadius: '6px',
                                  padding: '5px 8px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '4px',
                                }}
                              >
                                <ArrowDownToLine size={12} color="#c4b5fd" />
                                <span>أسفل الكل ⤓</span>
                              </button>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '2px' }}>
                              <span style={{ fontSize: '10px', color: '#9ca3af', fontWeight: 600 }}>نقل نسبة لطبقة أخرى:</span>
                              <div style={{ display: 'flex', gap: '4px' }}>
                                <select
                                  value={moveTargetSelectId}
                                  onChange={(e) => setMoveTargetSelectId(e.target.value)}
                                  style={{
                                    flex: 1,
                                    background: '#0a0a10',
                                    border: '1px solid #2e2e42',
                                    borderRadius: '6px',
                                    color: '#f3e8ff',
                                    fontSize: '11px',
                                    padding: '4px 8px',
                                    outline: 'none',
                                  }}
                                >
                                  <option value="">-- اختر الطبقة المرجعية --</option>
                                  {effectiveLayerOrder.filter((id: any) => id !== sl.id).map((id: any) => {
                                    let label = id;
                                    if (id.startsWith('sprite_')) {
                                      const sIdx = Number(id.replace('sprite_', ''));
                                      const sp = movie.sp[sIdx];
                                      label = `#${movie.sp.length - sIdx} · ${sp?.key || 'sprite'}`;
                                    } else if (id.startsWith('layer_')) {
                                      const foundAl = addedLayers.find((x: any) => x.id === id);
                                      label = foundAl?.name || id;
                                    } else if (id.startsWith('shape_')) {
                                      const foundSh = shapes.find((x: any) => x.id === id);
                                      label = foundSh?.name || id;
                                    }
                                    return <option key={id} value={id}>{label}</option>;
                                  })}
                                </select>
                                <button
                                  type="button"
                                  disabled={!moveTargetSelectId}
                                  onClick={() => handleMoveLayer(sl.id, 'above', moveTargetSelectId)}
                                  title="وضع فوق الطبقة المختارة"
                                  style={{
                                    background: !moveTargetSelectId ? 'rgba(255,255,255,0.04)' : 'rgba(124, 92, 255, 0.24)',
                                    border: !moveTargetSelectId ? '1px solid #222232' : '1px solid rgba(167, 139, 250, 0.5)',
                                    color: !moveTargetSelectId ? '#555' : '#f3e8ff',
                                    borderRadius: '6px',
                                    padding: '4px 8px',
                                    fontSize: '10.5px',
                                    fontWeight: 700,
                                    cursor: !moveTargetSelectId ? 'not-allowed' : 'pointer',
                                  }}
                                >
                                  فوقها ↑
                                </button>
                                <button
                                  type="button"
                                  disabled={!moveTargetSelectId}
                                  onClick={() => handleMoveLayer(sl.id, 'below', moveTargetSelectId)}
                                  title="وضع تحت الطبقة المختارة"
                                  style={{
                                    background: !moveTargetSelectId ? 'rgba(255,255,255,0.04)' : 'rgba(139, 92, 246, 0.2)',
                                    border: !moveTargetSelectId ? '1px solid #222232' : '1px solid rgba(139, 92, 246, 0.45)',
                                    color: !moveTargetSelectId ? '#555' : '#ddd6fe',
                                    borderRadius: '6px',
                                    padding: '4px 8px',
                                    fontSize: '10.5px',
                                    fontWeight: 700,
                                    cursor: !moveTargetSelectId ? 'not-allowed' : 'pointer',
                                  }}
                                >
                                  تحتها ↓
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', paddingLeft: '16px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn-shine-sprite"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCreateShineLayer(sl.id, 'beam_sweep');
                            }}
                            title="إضافة طبقة لمعة احترافية مباشرة فوق هذه الطبقة (Add Shine Layer)"
                            style={{
                              background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.26), rgba(99, 102, 241, 0.18))',
                              border: '1px solid rgba(167, 139, 250, 0.5)',
                              color: '#f3e8ff',
                              borderRadius: '6px',
                              padding: '4px 8px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Sparkles size={11} color="#c084fc" />
                            <span>لمعة</span>
                          </button>
                          <button
                            type="button"
                            className="btn-shine-clone-sprite"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCreateShineLayer(sl.id, 'layer_color_clone');
                            }}
                            title="إضافة لمعة ثانية من نفس هذه الطبقة بألوان متغيرة"
                            style={{
                              background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.26), rgba(99, 102, 241, 0.18))',
                              border: '1px solid rgba(167, 139, 250, 0.5)',
                              color: '#f3e8ff',
                              borderRadius: '6px',
                              padding: '4px 8px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Palette size={11} color="#c084fc" />
                            <span>لمعة ٢ ملونة</span>
                          </button>
                          <button
                            type="button"
                            className="btn-make-shine-sprite"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleConvertAddedLayerToColorCloneShine(sl.id);
                            }}
                            title="نسخ هذه الطبقة الأساسية تلقائياً وإضافة طبقة ثانية فوقها مع تطبيق تأثير اللمعة والفيذر (Feather)"
                            style={{
                              background: 'rgba(124, 92, 255, 0.2)',
                              border: '1px solid rgba(167, 139, 250, 0.5)',
                              color: '#f3e8ff',
                              borderRadius: '6px',
                              padding: '4px 8px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Sparkles size={11} color="#c084fc" />
                            <span>جعلها لامعة</span>
                          </button>
                          <button
                            type="button"
                            className="btn-dup-sprite"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDuplicateLayer(sl.id, 'none');
                            }}
                            title="نسخ طبقة ثانية مباشرة فوق هذه الطبقة (Duplicate Layer)"
                            style={{
                              background: 'rgba(255, 255, 255, 0.05)',
                              border: '1px solid #28283a',
                              color: '#e8e8ee',
                              borderRadius: '6px',
                              padding: '4px 8px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <CopyPlus size={11} color="#e8e8ee" />
                            <span>نسخ</span>
                          </button>
                          <button
                            type="button"
                            className="btn-mirror-sprite"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDuplicateLayer(sl.id, 'canvas');
                            }}
                            title="نسخ الطبقة وعكسها من الشمال لليمين (Mirror Left-to-Right)"
                            style={{
                              background: 'rgba(255, 255, 255, 0.05)',
                              border: '1px solid #28283a',
                              color: '#e8e8ee',
                              borderRadius: '6px',
                              padding: '4px 8px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <FlipHorizontal2 size={11} color="#e8e8ee" />
                            <span>عكس</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* TAB 2: ASSETS */}
            {leftTab === 'assets' && (
              <>
                <div
                  style={{
                    height: '40px',
                    padding: '0 12px',
                    borderBottom: '1px solid #1b1b26',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 600 }}>
                    <ImageIcon size={14} color="#8e8ea0" /> Assets
                  </span>
                  <button
                    type="button"
                    onClick={() => setLeftTab(null)}
                    style={{
                      background: 0,
                      border: 0,
                      color: '#7e7e90',
                      cursor: 'pointer',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    <X size={14} />
                  </button>
                </div>

                <div style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <input
                    type="text"
                    placeholder="Search assets"
                    value={assetSearch}
                    onChange={(e) => setAssetSearch(e.target.value)}
                    style={{
                      width: '100%',
                      background: '#13131c',
                      border: '1px solid #232332',
                      borderRadius: '7px',
                      padding: '6px 10px',
                      color: '#e8e8ee',
                      fontSize: '12px',
                    }}
                  />

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr 1fr',
                      background: '#13131c',
                      borderRadius: '7px',
                      padding: '2px',
                      border: '1px solid #20202e',
                    }}
                  >
                    {(
                      [
                        { id: 'all', label: `All ${assetStats.assets.length}` },
                        { id: 'used', label: `Used ${assetStats.usedCount}` },
                        { id: 'unused', label: `Unused ${assetStats.unusedCount}` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setAssetFilter(tab.id)}
                        style={{
                          padding: '4px 4px',
                          borderRadius: '5px',
                          border: 0,
                          background: assetFilter === tab.id ? '#222232' : 'transparent',
                          color: assetFilter === tab.id ? '#f0f0f7' : '#808092',
                          fontWeight: assetFilter === tab.id ? 600 : 400,
                          fontSize: '11px',
                          cursor: 'pointer',
                        }}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      color: '#727284',
                      fontSize: '11px',
                      padding: '2px 2px 0',
                    }}
                  >
                    <span>{filteredAssets.length} assets</span>
                    <button
                      type="button"
                      onClick={handlePurgeUnusedAssets}
                      title="Purge unused assets"
                      style={{
                        background: 'transparent',
                        border: 0,
                        color: assetStats.unusedCount > 0 ? '#f87171' : '#727284',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        padding: '2px 4px',
                      }}
                    >
                      <Trash2 size={11} /> {assetStats.unusedCount}
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: '0 10px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  {filteredAssets.map((a: any) => {
                    const th = thumbs[a.key];
                    const isSelected = selectedAssetKey === a.key;
                    return (
                      <div
                        key={a.key}
                        onClick={() => {
                          setSelectedAssetKey(a.key);
                          // Select the first non-deleted sprite layer that uses this asset
                          const firstSpriteIdx = movie.sp.findIndex(
                            (s: any, idx: any) => s.key === a.key && !deletedSpriteIndices.has(idx)
                          );
                          if (firstSpriteIdx >= 0) {
                            setSelectedTarget(`sprite_${firstSpriteIdx}`);
                            const spSpan = computeSpriteFrameSpan(
                              movie.sp[firstSpriteIdx],
                              totalFrames
                            );
                            if (
                              currentFrame < spSpan.firstFrame ||
                              currentFrame > spSpan.lastFrame
                            ) {
                              setCurrentFrame(spSpan.firstFrame);
                            }
                          } else {
                            setSelectedTarget(a.key);
                          }
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '8px',
                          borderRadius: '8px',
                          background: isSelected ? '#1d1d2b' : '#13131b',
                          border: isSelected ? '1px solid #7c5cff' : '1px solid #1e1e2a',
                          cursor: 'pointer',
                        }}
                      >
                        <div
                          title="عرض الصورة بوضوح"
                          style={{
                            width: '54px',
                            height: '54px',
                            borderRadius: '6px',
                            background:
                              'repeating-conic-gradient(#22222c 0 25%, #17171f 0 50%) 0 0 / 10px 10px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '3px',
                            overflow: 'hidden',
                            flexShrink: 0,
                            border: '1px solid rgba(255,255,255,0.12)',
                          }}
                        >
                          {th && (
                            <img
                              src={th.url}
                              alt={a.key}
                              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                            />
                          )}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 600,
                              color: '#f0f0f6',
                              fontSize: '12px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {a.key}
                          </div>
                          <div style={{ color: '#7c7c8e', fontSize: '10px', marginTop: '1px' }}>
                            {a.format} · {a.sizeLabel} ·{' '}
                            {th ? `${th.w} x ${th.h}` : `${canvasW} x ${canvasH}`}
                          </div>
                          <div style={{ color: '#68687a', fontSize: '10px', marginTop: '1px' }}>
                            {a.usedByLabel}
                          </div>
                        </div>
                        <span
                          style={{
                            minWidth: '20px',
                            height: '20px',
                            borderRadius: '99px',
                            background: '#1c1c28',
                            border: '1px solid #2b2b3c',
                            color: '#a0a0b2',
                            fontSize: '10px',
                            display: 'grid',
                            placeItems: 'center',
                            padding: '0 6px',
                          }}
                        >
                          {a.usageCount}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* TAB 3: SHAPES & OBJECTS */}
            {leftTab === 'shapes' && (
              <>
                <div
                  style={{
                    height: '40px',
                    padding: '0 12px',
                    borderBottom: '1px solid #1b1b26',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 600 }}>
                    <Shapes size={14} color="#8e8ea0" /> Shapes & Objects
                  </span>
                  <button
                    type="button"
                    onClick={() => setLeftTab(null)}
                    style={{
                      background: 0,
                      border: 0,
                      color: '#7e7e90',
                      cursor: 'pointer',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    <X size={14} />
                  </button>
                </div>

                <div
                  style={{
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                    overflowY: 'auto',
                  }}
                >
                  <input
                    type="text"
                    placeholder="Search objects..."
                    value={shapeSearch}
                    onChange={(e) => setShapeSearch(e.target.value)}
                    style={{
                      width: '100%',
                      background: '#13131c',
                      border: '1px solid #232332',
                      borderRadius: '7px',
                      padding: '6px 10px',
                      color: '#e8e8ee',
                      fontSize: '12px',
                    }}
                  />

                  <div>
                    <div
                      style={{
                        fontWeight: 600,
                        color: '#d0d0dc',
                        marginBottom: '8px',
                        fontSize: '12px',
                      }}
                    >
                      Add Decomposed Vector / Text Layer
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(2, 1fr)',
                        gap: '8px',
                      }}
                    >
                      {(
                        [
                          { type: 'rectangle', label: 'Rectangle', Icon: Square },
                          { type: 'ellipse', label: 'Ellipse', Icon: Circle },
                          { type: 'polygon', label: 'Polygon', Icon: Hexagon },
                        ] as const
                      ).map((s) => {
                        const IconComp = s.Icon;
                        return (
                          <button
                            key={s.type}
                            type="button"
                            onClick={() => handleAddShape(s.type)}
                            style={{
                              padding: '12px 8px',
                              borderRadius: '8px',
                              border: '1px solid #222230',
                              background: '#13131c',
                              color: '#e0e0ea',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              cursor: 'pointer',
                              fontSize: '11px',
                            }}
                          >
                            <IconComp size={18} color="#c8c8d8" />
                            <span>{s.label}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setNewTextModalOpen(true)}
                        style={{
                          padding: '12px 8px',
                          borderRadius: '8px',
                          border: '1px solid #222230',
                          background: '#13131c',
                          color: '#e0e0ea',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          cursor: 'pointer',
                          fontSize: '11px',
                        }}
                      >
                        <Type size={18} color="#c8c8d8" />
                        <span>Text Layer</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontWeight: 600,
                        color: '#d0d0dc',
                        marginBottom: '8px',
                        fontSize: '12px',
                      }}
                    >
                      <span>Objects</span>
                      <span style={{ color: '#727284' }}>{filteredShapes.length}</span>
                    </div>
                    {filteredShapes.length === 0 ? (
                      <div
                        style={{
                          border: '1px dashed #232332',
                          borderRadius: '8px',
                          padding: '18px 12px',
                          textAlign: 'center',
                          color: '#727284',
                          fontSize: '11px',
                        }}
                      >
                        No shape or text objects yet. Click any shape above to add a decomposed layer.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {filteredShapes.map((sh: any) => (
                          <div
                            key={sh.id}
                            onClick={() => {
                              setSelectedTarget(sh.id);
                              setSelectedAssetKey(null);
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '7px 10px',
                              borderRadius: '7px',
                              background: selectedTarget === sh.id ? '#1d1d2d' : '#14141d',
                              border:
                                selectedTarget === sh.id
                                  ? '1px solid #7c5cff'
                                  : '1px solid #232332',
                              cursor: 'pointer',
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <input
                                type="color"
                                value={sh.color}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) =>
                                  setShapes((prev: any) =>
                                    prev.map((x: any) =>
                                      x.id === sh.id ? { ...x, color: e.target.value } : x
                                    )
                                  )
                                }
                                style={{ width: '18px', height: '18px', border: 0, padding: 0 }}
                              />
                              <span>{sh.name}</span>
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteLayer(sh.id);
                              }}
                              style={{
                                background: 0,
                                border: 0,
                                color: '#f87171',
                                cursor: 'pointer',
                              }}
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* TAB 4: AE SCRIPT & SIGNALS */}
            {leftTab === 'signals' && (
              <>
                <div
                  style={{
                    height: '40px',
                    padding: '0 12px',
                    borderBottom: '1px solid #1b1b26',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 600 }}>
                    <GitCommitHorizontal size={14} color="#a78bfa" /> AE Script & Signals
                  </span>
                  <button
                    type="button"
                    onClick={() => setLeftTab(null)}
                    style={{
                      background: 0,
                      border: 0,
                      color: '#7e7e90',
                      cursor: 'pointer',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    <X size={14} />
                  </button>
                </div>
                <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div
                    style={{
                      padding: '10px',
                      borderRadius: '8px',
                      background: '#14141f',
                      border: '1px solid #28283c',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ fontWeight: 600, color: '#e8e8ee' }}>
                      After Effects Decomposed SVGA Bridge
                    </div>
                    <div style={{ color: '#8e8ea0', fontSize: '11px', lineHeight: 1.4 }}>
                      Export this composition ({canvasW}×{canvasH}, {fps} fps, {totalFrames} frames,{' '}
                      {spriteLayers.length + addedLayers.length + shapes.length} layers) as an Adobe
                      After Effects ExtendScript (.jsx) panel.
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={handleDownloadAeScript}
                        style={{
                          padding: '7px 10px',
                          borderRadius: '7px',
                          border: '1px solid #7c5cff',
                          background: '#7c5cff',
                          color: '#fff',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                        }}
                      >
                        <Download size={13} />
                        <span>Download AE Script (.jsx)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => (window as any).__openAeScriptModal?.()}
                        style={{
                          padding: '7px 10px',
                          borderRadius: '7px',
                          border: '1px solid rgba(168, 85, 247, 0.65)',
                          background:
                            'linear-gradient(135deg, rgba(147, 51, 234, 0.35), rgba(79, 70, 229, 0.35))',
                          color: '#f5f3ff',
                          fontWeight: 700,
                          fontSize: '11px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                        }}
                        title="فتح أداة إنشاء سكريبت وحزمة After Effects المتكاملة"
                      >
                        <Sparkles size={12} className="text-[#facc15]" />
                        <span>سكريبت افتر افكت (حزمة شاملة JSX + Assets)</span>
                      </button>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginTop: '4px',
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>Frame Signals ({signals.length})</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSignals((prev: any) => [
                          ...prev,
                          {
                            id: 'sig_' + (prev.length + 1),
                            frame: currentFrame,
                            label: `cue_${currentFrame}`,
                          },
                        ]);
                        setLastAction(`Added signal @ frame ${currentFrame}`);
                      }}
                      style={{
                        padding: '3px 8px',
                        borderRadius: '5px',
                        border: '1px solid #2a2a3c',
                        background: '#161622',
                        color: '#c4b5fd',
                        cursor: 'pointer',
                        fontSize: '11px',
                      }}
                    >
                      + Add @ F{currentFrame}
                    </button>
                  </div>

                  {signals.map((s: any) => (
                    <div
                      key={s.id}
                      onClick={() => setCurrentFrame(s.frame)}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '6px 8px',
                        borderRadius: '6px',
                        background: '#13131c',
                        border: '1px solid #222230',
                        fontSize: '11px',
                        cursor: 'pointer',
                      }}
                    >
                      <span>
                        Frame {s.frame}: <b>{s.label}</b>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSignals((prev: any) => prev.filter((x: any) => x.id !== s.id));
                        }}
                        style={{ background: 0, border: 0, color: '#8e8ea0', cursor: 'pointer' }}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </aside>
        )}
    </>
  );
}
