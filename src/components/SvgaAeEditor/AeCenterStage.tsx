import {
  ImagePlus,
  RotateCcw,
  X,
  Maximize2,
  Minimize2,
  Play,
  Pause,
} from 'lucide-react';
import { SvgaCropAndContextMenu } from '../SvgaCropAndContextMenu';

export interface AeCenterStageProps {
  ctx: Record<string, any>;
}

export function AeCenterStage({ ctx }: AeCenterStageProps) {
  const {
    activeTool,
    baseStageDisplayDims,
    canvasH,
    canvasRef,
    canvasW,
    contextMenu,
    cropRect,
    currentFrame,
    durationSec,
    fps,
    handleApplyCropMode,
    handleBringLayerForward,
    handleCanvasPointerDown,
    handleCanvasPointerMove,
    handleCanvasPointerUp,
    handleClearStageBg,
    handleDeleteLayer,
    handleDuplicateLayer,
    handleFitCanvasToCenter,
    handleFlipLayerHorizontally,
    handleFlipLayerVertically,
    handleRedo,
    handleSendLayerBackward,
    handleTogglePropertyKeyframe,
    handleUndo,
    history,
    historyIdx,
    isEmptyStage,
    isTheaterMode,
    pan,
    playing,
    selectedTarget,
    setActiveTool,
    setContextMenu,
    setCopyMotionModalLayerId,
    setCopyMotionSearch,
    setCropRect,
    setCurrentFrame,
    setIsTheaterMode,
    setLastAction,
    setPan,
    setPlaying,
    setStageBgColor,
    setStageBgControlsExpanded,
    setStageBgFit,
    setStageBgIncludeInExport,
    setStageBgMode,
    setStageBgOpacity,
    setStageBgSyncVideo,
    setZoom,
    stageBgColor,
    stageBgControlsExpanded,
    stageBgFit,
    stageBgImgRef,
    stageBgIncludeInExport,
    stageBgInputRef,
    stageBgMediaType,
    stageBgMode,
    stageBgName,
    stageBgOpacity,
    stageBgSyncVideo,
    stageBgUrl,
    stageBgVideoRef,
    stageContainerRef,
    totalFrames,
    zoom,
  } = ctx;

  return (
        <div
          className="svga-ae-stage"
          ref={stageContainerRef}
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              setZoom((z: any) =>
                e.deltaY < 0 ? Math.min(400, z + 15) : Math.max(25, z - 15)
              );
            }
          }}
          style={{
            flex: 1,
            position: 'relative',
            background: '#09090d',
            display: 'grid',
            placeItems: 'center',
            overflow: 'auto',
            padding: isTheaterMode ? '54px 16px 64px' : '12px 12px 54px',
          }}
        >
          <div
            style={{
              width: `${Math.round(baseStageDisplayDims.w * (zoom / 100))}px`,
              height: `${Math.round(baseStageDisplayDims.h * (zoom / 100))}px`,
              transform: `translate(${pan.x}px, ${pan.y}px)`,
              background:
                stageBgMode === 'color'
                  ? stageBgColor
                  : stageBgMode === 'media'
                    ? '#000000'
                    : 'repeating-conic-gradient(#17171e 0 25%, #101015 0 50%) 0 0 / 28px 28px',
              border: '1px solid rgba(139, 92, 246, 0.38)',
              borderRadius: '6px',
              display: 'grid',
              placeItems: 'center',
              boxShadow: '0 20px 55px rgba(0,0,0,0.75)',
              position: 'relative',
              overflow: 'hidden',
              transition: 'width 0.12s ease-out, height 0.12s ease-out',
            }}
          >
            {stageBgMode === 'media' && stageBgUrl && stageBgMediaType === 'image' && (
              <img
                ref={stageBgImgRef}
                src={stageBgUrl}
                alt={stageBgName || 'خلفية المعاينة'}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: stageBgFit,
                  opacity: stageBgOpacity / 100,
                  pointerEvents: 'none',
                  userSelect: 'none',
                }}
              />
            )}
            {stageBgMode === 'media' && stageBgUrl && stageBgMediaType === 'video' && (
              <video
                ref={stageBgVideoRef}
                src={stageBgUrl}
                muted
                loop
                playsInline
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: stageBgFit,
                  opacity: stageBgOpacity / 100,
                  pointerEvents: 'none',
                }}
              />
            )}
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              style={{
                position: 'relative',
                zIndex: 2,
                width: '100%',
                height: '100%',
                display: 'block',
                cursor:
                  activeTool === 'Hand'
                    ? 'grab'
                    : activeTool === 'Zoom'
                      ? 'zoom-in'
                      : activeTool === 'Pen' || activeTool === 'Shape' || activeTool === 'Crop'
                        ? 'crosshair'
                        : 'move',
              }}
            />

            {isEmptyStage && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 3,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                  padding: '24px',
                  textAlign: 'center',
                  pointerEvents: 'none',
                }}
              >
                <div
                  style={{
                    color: '#a0a0b4',
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  Universal Animation Stage ({canvasW} × {canvasH})
                </div>
                <div style={{ color: '#6e6e82', fontSize: '11px', maxWidth: '310px' }}>
                  Click <b>فتح أي صيغة</b> (or drop SVGA, PAG, VAP, YYEVA, Lottie, MP4, MOV, WebM, GIF,
                  WebP, APNG, SVG, ZIP, or PNG/JPG here) to inspect, edit, flip & export to all 15
                  formats.
                </div>
              </div>
            )}
          </div>

          <SvgaCropAndContextMenu
            activeTool={activeTool}
            selectedTarget={selectedTarget}
            cropRect={cropRect}
            onApplyCropMode={handleApplyCropMode}
            onClearCropRect={() => setCropRect(null)}
            contextMenu={contextMenu}
            onCloseContextMenu={() => setContextMenu(null)}
            canUndo={historyIdx > 0}
            canRedo={historyIdx + 1 < history.length}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onActivateCropTool={() => {
              setActiveTool('Crop');
              setLastAction(
                'أداة القص والتحديد بالماوس مفعلة — اسحب مربع تحديد على الكانفاس لقص أو فصل جزء من الطبقة'
              );
            }}
            onActivateMoveTool={() => {
              setActiveTool('Move');
              setLastAction('أداة التحريك (Move) مفعلة');
            }}
            onAddKeyframeAtCurrentFrame={() => {
              if (!selectedTarget) return;
              handleTogglePropertyKeyframe(selectedTarget, 'all');
            }}
            onSendLayerBackward={handleSendLayerBackward}
            onBringLayerForward={handleBringLayerForward}
            onDeleteLayer={handleDeleteLayer}
            onDuplicateLayer={handleDuplicateLayer}
            onFlipLayerHorizontally={handleFlipLayerHorizontally}
            onFlipLayerVertically={handleFlipLayerVertically}
            onOpenCopyMotionModal={(layerId) => {
              setCopyMotionSearch('');
              setCopyMotionModalLayerId(layerId);
            }}
          />

          {/* Bottom-left Stage Background & Synced Backdrop Control Pill */}
          <div
            id="edStageBackdropBar"
            style={{
              position: 'absolute',
              left: '16px',
              bottom: '12px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              flexWrap: 'wrap',
              maxWidth: 'calc(100% - 340px)',
              background: '#111119',
              border: '1px solid rgba(167, 139, 250, 0.35)',
              borderRadius: '99px',
              padding: '4px 10px',
              fontSize: '11px',
              color: '#e2e8f0',
              boxShadow: '0 8px 24px rgba(0,0,0,0.65)',
              zIndex: 30,
              direction: 'rtl',
            }}
          >
            <button
              type="button"
              id="edUploadStageBgBtn"
              onClick={() => stageBgInputRef.current?.click()}
              title="رفع صورة أو فيديو خلفية لمعاينة الهدية ومزامنتها من البداية للنهاية"
              style={{
                background:
                  stageBgMode === 'media'
                    ? 'linear-gradient(135deg, #7c5cff, #6366f1)'
                    : 'rgba(124, 92, 255, 0.18)',
                border: '1px solid rgba(167, 139, 250, 0.55)',
                borderRadius: '99px',
                padding: '3px 9px',
                color: '#f3e8ff',
                fontWeight: 700,
                fontSize: '10.5px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                whiteSpace: 'nowrap',
              }}
            >
              <ImagePlus size={12} color="#e9d5ff" />
              <span>رفع خلفية</span>
            </button>

            <button
              type="button"
              id="edStageBgCheckerBtn"
              onClick={() => setStageBgMode('checker')}
              title="خلفية شفافة"
              style={{
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                border:
                  stageBgMode === 'checker'
                    ? '2px solid #a78bfa'
                    : '1px solid #3f3f54',
                background:
                  'repeating-conic-gradient(#555 0 25%, #222 0 50%) 0 0 / 8px 8px',
                cursor: 'pointer',
                padding: 0,
              }}
            />
            {(['#000000', '#0f172a', '#ffffff', '#00b140', '#3b0764'] as const).map(
              (c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setStageBgColor(c);
                    setStageBgMode('color');
                  }}
                  title={`خلفية بلون ${c}`}
                  style={{
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    border:
                      stageBgMode === 'color' && stageBgColor === c
                        ? '2px solid #a78bfa'
                        : '1px solid rgba(255,255,255,0.22)',
                    background: c,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                />
              )
            )}
            <input
              type="color"
              id="edStageBgColorInput"
              value={stageBgColor}
              onChange={(e) => {
                setStageBgColor(e.target.value);
                setStageBgMode('color');
              }}
              title="اختيار أي لون مخصص للخلفية"
              style={{
                width: '20px',
                height: '20px',
                padding: 0,
                border: '1px solid #3f3f54',
                borderRadius: '50%',
                background: 'transparent',
                cursor: 'pointer',
              }}
            />

            {stageBgMode !== 'checker' && (
              <>
                <button
                  type="button"
                  onClick={() => setStageBgControlsExpanded((v: any) => !v)}
                  style={{
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid #2d2d42',
                    borderRadius: '99px',
                    padding: '2px 8px',
                    color: '#cbd5e1',
                    fontSize: '10px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {stageBgControlsExpanded ? 'إخفاء الضبط' : '⚙️ ضبط الخلفية'}
                </button>
                <button
                  type="button"
                  id="edClearStageBgBtn"
                  onClick={handleClearStageBg}
                  title="إزالة الخلفية والعودة للشفافية"
                  style={{
                    background: 'rgba(239, 68, 68, 0.16)',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    borderRadius: '50%',
                    width: '20px',
                    height: '20px',
                    color: '#fca5a5',
                    cursor: 'pointer',
                    display: 'grid',
                    placeItems: 'center',
                    padding: 0,
                  }}
                >
                  <X size={11} />
                </button>
              </>
            )}

            {stageBgControlsExpanded && stageBgMode !== 'checker' && (
              <div
                style={{
                  position: 'absolute',
                  bottom: 'calc(100% + 8px)',
                  left: 0,
                  background: '#13131d',
                  border: '1px solid rgba(167, 139, 250, 0.45)',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  minWidth: '240px',
                  boxShadow: '0 12px 30px rgba(0,0,0,0.8)',
                  zIndex: 40,
                }}
              >
                {stageBgMode === 'media' && (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <span style={{ fontSize: '10.5px', color: '#cbd5e1' }}>احتواء الخلفية</span>
                      <div style={{ display: 'inline-flex', gap: '4px' }}>
                        {(['cover', 'contain'] as const).map((fitVal) => (
                          <button
                            key={fitVal}
                            type="button"
                            onClick={() => setStageBgFit(fitVal)}
                            style={{
                              padding: '2px 7px',
                              borderRadius: '5px',
                              border:
                                stageBgFit === fitVal
                                  ? '1px solid #a78bfa'
                                  : '1px solid #2b2b3d',
                              background:
                                stageBgFit === fitVal
                                  ? 'rgba(124, 92, 255, 0.28)'
                                  : '#181826',
                              color: '#f3e8ff',
                              fontSize: '10px',
                              cursor: 'pointer',
                            }}
                          >
                            {fitVal === 'cover' ? 'ملء' : 'احتواء كامل'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '10.5px', color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                        شفافية {stageBgOpacity}%
                      </span>
                      <input
                        type="range"
                        min={15}
                        max={100}
                        value={stageBgOpacity}
                        onChange={(e) => setStageBgOpacity(Number(e.target.value))}
                        style={{ flex: 1, accentColor: '#8b5cf6' }}
                      />
                    </div>
                    {stageBgMediaType === 'video' && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10.5px', color: '#a5f3fc', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={stageBgSyncVideo}
                          onChange={(e) => setStageBgSyncVideo(e.target.checked)}
                        />
                        <span>مزامنة فيديو الخلفية مع كل فريم</span>
                      </label>
                    )}
                  </>
                )}
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10.5px', color: '#e2e8f0', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    id="edIncludeStageBgInExportChk"
                    checked={stageBgIncludeInExport}
                    onChange={(e) => setStageBgIncludeInExport(e.target.checked)}
                  />
                  <span>دمج الخلفية داخل الملف عند التصدير</span>
                </label>
              </div>
            )}
          </div>

          {/* Theater / Full-Detail Scrubber Strip (from Frame 0 to final frame) */}
          {isTheaterMode && (
            <div
              id="edTheaterScrubberBar"
              style={{
                position: 'absolute',
                top: '10px',
                left: '50%',
                transform: 'translateX(-50%)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                background: 'rgba(17, 17, 25, 0.92)',
                border: '1px solid rgba(167, 139, 250, 0.5)',
                borderRadius: '99px',
                padding: '5px 14px',
                zIndex: 35,
                boxShadow: '0 10px 28px rgba(0,0,0,0.75)',
                direction: 'rtl',
                minWidth: 'min(520px, 85vw)',
              }}
            >
              <button
                type="button"
                onClick={() => setPlaying((p: any) => !p)}
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '50%',
                  background: '#7c5cff',
                  border: 0,
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {playing ? <Pause size={12} /> : <Play size={12} />}
              </button>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#e9d5ff', whiteSpace: 'nowrap' }}>
                F{currentFrame}/{Math.max(0, totalFrames - 1)}
              </span>
              <input
                type="range"
                aria-label="Full detail frame scrubber"
                min={0}
                max={Math.max(0, totalFrames - 1)}
                value={currentFrame}
                onChange={(e) => setCurrentFrame(Number(e.target.value))}
                style={{ flex: 1, accentColor: '#8b5cf6', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '11px', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                {(currentFrame / Math.max(1, fps)).toFixed(2)}s / {durationSec.toFixed(2)}s
              </span>
              <button
                type="button"
                onClick={() => setIsTheaterMode(false)}
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid #3f3f54',
                  borderRadius: '99px',
                  padding: '2px 9px',
                  color: '#f1f5f9',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                إغلاق التكبير (Esc)
              </button>
            </div>
          )}

          {/* Enhanced Zoom, Theater Full-Detail View & Fit-To-Center Floating Control Widget */}
          <div
            className="svga-ae-zoom-bar"
            style={{
              position: 'absolute',
              right: '16px',
              bottom: '12px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              background: '#111119',
              border: '1px solid rgba(167, 139, 250, 0.45)',
              borderRadius: '99px',
              padding: '4px 10px',
              fontSize: '11.5px',
              color: '#e2e8f0',
              boxShadow: '0 8px 24px rgba(0,0,0,0.65)',
              zIndex: 30,
              direction: 'rtl',
            }}
          >
            <button
              type="button"
              id="edTheaterModeBtn"
              onClick={() => {
                setIsTheaterMode((v: any) => !v);
                setZoom(100);
                setPan({ x: 0, y: 0 });
              }}
              title="عرض كامل مكبر للهدية من البداية للنهاية بدون زحمة القوائم (Esc للرجوع)"
              style={{
                background: isTheaterMode
                  ? 'linear-gradient(135deg, #0ea5e9, #6366f1)'
                  : 'rgba(56, 189, 248, 0.16)',
                border: '1px solid rgba(56, 189, 248, 0.5)',
                borderRadius: '99px',
                padding: '3px 9px',
                color: '#e0f2fe',
                fontWeight: 800,
                fontSize: '10.5px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                whiteSpace: 'nowrap',
              }}
            >
              {isTheaterMode ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
              <span>{isTheaterMode ? 'تصغير المسرح' : 'عرض كامل'}</span>
            </button>
            <button
              type="button"
              id="edZoomOutBtn"
              onClick={() => setZoom((z: any) => Math.max(25, z - 25))}
              title="تصغير الكانفاس (-25%)"
              style={{
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid #2d2d42',
                borderRadius: '50%',
                width: '24px',
                height: '24px',
                color: '#fff',
                cursor: 'pointer',
                fontWeight: 800,
                display: 'grid',
                placeItems: 'center',
                lineHeight: 1,
              }}
            >
              −
            </button>
            <span
              style={{
                minWidth: '38px',
                textAlign: 'center',
                fontWeight: 800,
                color: '#f3e8ff',
                fontSize: '11px',
              }}
            >
              {zoom}%
            </span>
            <button
              type="button"
              id="edZoomInBtn"
              onClick={() => setZoom((z: any) => Math.min(400, z + 25))}
              title="تكبير الكانفاس (+25%)"
              style={{
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid #2d2d42',
                borderRadius: '50%',
                width: '24px',
                height: '24px',
                color: '#fff',
                cursor: 'pointer',
                fontWeight: 800,
                display: 'grid',
                placeItems: 'center',
                lineHeight: 1,
              }}
            >
              +
            </button>

            <button
              type="button"
              id="edFitStageToCenterBtn"
              onClick={handleFitCanvasToCenter}
              title="توسط وتكبير الكانفاس تلقائياً بمنتصف الشاشة مهما كان مقاس المشروع"
              style={{
                background: 'linear-gradient(135deg, #7c5cff, #6366f1)',
                border: '1px solid #8b5cf6',
                borderRadius: '99px',
                padding: '3px 10px',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '10.5px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                boxShadow: '0 2px 8px rgba(124, 92, 255, 0.4)',
                whiteSpace: 'nowrap',
              }}
            >
              <Maximize2 size={11} color="#ffffff" />
              <span>🎯 Fit / التوسط</span>
            </button>

            <button
              type="button"
              id="edZoomResetBtn"
              title="إعادة تعيين التكبير والموقع الاصلي (100%)"
              onClick={() => {
                setZoom(100);
                setPan({ x: 0, y: 0 });
              }}
              style={{
                background: 'transparent',
                border: 0,
                color: '#a78bfa',
                cursor: 'pointer',
                display: 'grid',
                placeItems: 'center',
                padding: '2px',
              }}
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>
  );
}
