import { createPortal } from 'react-dom';
import {
  Layers,
  ChevronDown,
  FolderOpen,
  ImagePlus,
  Upload,
  ArrowLeftRight,
  Download,
  Undo2,
  Redo2,
  Sparkles,
  MousePointer,
  Hash,
  Square,
  PenTool,
  Type,
  Hand,
  Search,
  Pencil,
  Check,
  Scissors,
  Scaling,
  Palette,
} from 'lucide-react';
import { EDITOR_EXPORT_FORMATS } from '../../utils/svgaUniversalFormats';
import { useHorizontalDragScroll } from '../../hooks/useHorizontalDragScroll';
import { HorizontalScrollArrowButton } from '../HorizontalScrollArrowButton';

export interface AeSubHeaderToolbarProps {
  ctx: Record<string, any>;
}

export function AeSubHeaderToolbar({ ctx }: AeSubHeaderToolbarProps) {
  const {
    title,
    activeTool,
    addLayerInputRef,
    addedLayers,
    aeComposerOpen,
    canvasH,
    canvasW,
    docName,
    exportMenuOpen,
    exportMenuRef,
    exportPopoverPos,
    exportPopoverRef,
    finishPenDraft,
    handleConvertAddedLayerToColorCloneShine,
    handleCreateShineLayer,
    handleExportPag,
    handleExportSvga,
    handleExportUniversalFormat,
    handleRedo,
    handleSyncToMotionTools,
    handleUndo,
    history,
    historyIdx,
    isRenamingDoc,
    isUniversalExporting,
    mergeSvgaInputRef,
    openSvgaInputRef,
    penDraftPoints,
    selectedTarget,
    setActiveTool,
    setAeComposerOpen,
    setCustomCanvasH,
    setCustomCanvasW,
    setDocName,
    setExportMenuOpen,
    setIsRenamingDoc,
    setLastAction,
    setLeftTab,
    setNewTextModalOpen,
    setProjectSizeModalOpen,
    setSelectedAssetKey,
    setSelectedTarget,
    totalFrames,
  } = ctx;

  const toolbarScroll = useHorizontalDragScroll([
    activeTool,
    isRenamingDoc,
    aeComposerOpen,
    penDraftPoints?.length,
    isUniversalExporting,
    docName,
  ]);

  return (
      <div
        dir="ltr"
        style={{
          height: '46px',
          minHeight: '46px',
          background: '#0c0c12',
          borderBottom: '1px solid #1b1b26',
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          padding: '0 6px',
        }}
      >
        <HorizontalScrollArrowButton
          direction="left"
          visible={toolbarScroll.canScrollLeft}
          onClick={() => toolbarScroll.scrollByStep('left')}
          title="تحريك شريط الأدوات لليسار (أو اسحب بالماوس)"
        />
        <div
          ref={toolbarScroll.containerRef}
          className={`mt-hscroll${toolbarScroll.isOverflowing ? ' is-overflowing' : ''}`}
          {...toolbarScroll.containerProps}
          style={{
            flex: 1,
            minWidth: 0,
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 4px',
            gap: '8px',
            overflowX: 'auto',
            overflowY: 'hidden',
            scrollbarWidth: 'thin',
            scrollbarColor: 'rgba(139,92,246,0.45) transparent',
          }}
        >
        {/* Left tool icons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setLeftTab('signals')}
            title="SVGA AE Script & Signals"
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '7px',
              background: 'linear-gradient(135deg, #8b5cf6, #6d28d9)',
              border: '0',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
              marginRight: '4px',
            }}
          >
            <Sparkles size={14} />
          </button>

          {(
            [
              { id: 'Move', Icon: MousePointer, label: 'Move (تحديد وتحريك الطبقات بالماوس)' },
              {
                id: 'Crop',
                Icon: Scissors,
                label: 'Crop / Cut (تحديد وقص جزء من الطبقة بالماوس وفصله أو تحريكه)',
              },
              {
                id: 'Shine',
                Icon: Sparkles,
                label: 'Shine (أداة الطبقة اللامعة ونقاط تحرير القناع والحركة مثل إطار الهند)',
              },
              { id: 'Frame', Icon: Hash, label: 'Frame (Canvas size & FPS)' },
              { id: 'Shape', Icon: Square, label: 'Shape (Add shape layer)' },
              { id: 'Pen', Icon: PenTool, label: 'Pen (Draw vector path layer)' },
              { id: 'Text', Icon: Type, label: 'Text (Add decomposed text layer)' },
              { id: 'Hand', Icon: Hand, label: 'Hand (Pan stage)' },
              { id: 'Zoom', Icon: Search, label: 'Zoom (Click to zoom, Alt+Click out)' },
            ] as const
          ).map((t) => {
            const on = activeTool === t.id;
            const IconComp = t.Icon;
            return (
              <button
                key={t.id}
                type="button"
                aria-label={t.label}
                onClick={() => {
                  setActiveTool(t.id);
                  if (t.id === 'Shine') {
                    const curShine = addedLayers.find(
                      (l: any) => l.id === selectedTarget && l.shineConfig?.enabled
                    );
                    if (!curShine) {
                      const anyShine = addedLayers.find((l: any) => l.shineConfig?.enabled);
                      if (anyShine) {
                        setSelectedTarget(anyShine.id);
                        setSelectedAssetKey(null);
                      } else {
                        handleCreateShineLayer();
                      }
                    }
                  }
                  if (t.id === 'Frame') {
                    setSelectedTarget('DOCUMENT');
                    setSelectedAssetKey(null);
                  }
                  if (t.id === 'Shape') setLeftTab('shapes');
                  if (t.id === 'Text') setNewTextModalOpen(true);
                }}
                title={t.label}
                style={{
                  height: '28px',
                  minWidth: '28px',
                  padding: '0 6px',
                  borderRadius: '6px',
                  border: on
                    ? t.id === 'Crop' || t.id === 'Shine'
                      ? '1px solid #a78bfa'
                      : '1px solid #2e2e42'
                    : '1px solid transparent',
                  background: on
                    ? t.id === 'Crop' || t.id === 'Shine'
                      ? 'rgba(124, 92, 255, 0.25)'
                      : '#191924'
                    : 'transparent',
                  color: on
                    ? t.id === 'Crop' || t.id === 'Shine'
                      ? '#f3e8ff'
                      : '#f2f2f7'
                    : '#8e8ea0',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <IconComp size={13} />
              </button>
            );
          })}
          <span
            style={{
              color:
                activeTool === 'Crop' || activeTool === 'Shine' ? '#e9d5ff' : '#7c7c8e',
              fontSize: '11px',
              marginLeft: '5px',
              fontWeight: activeTool === 'Crop' || activeTool === 'Shine' ? 700 : 400,
            }}
          >
            {activeTool === 'Crop'
              ? '✂ قص وتحديد بالماوس'
              : activeTool === 'Shine'
                ? '✨ لمعة ونقاط تحرير'
                : activeTool}
          </span>
          {activeTool === 'Pen' && penDraftPoints.length > 0 && (
            <button
              type="button"
              onClick={finishPenDraft}
              style={{
                marginLeft: '6px',
                padding: '3px 8px',
                borderRadius: '5px',
                border: '1px solid #7c5cff',
                background: '#7c5cff',
                color: '#fff',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <Check size={11} /> Finish Path ({penDraftPoints.length} pts)
            </button>
          )}
        </div>

        {/* Center Document Breadcrumb */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '12px',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          <span style={{ color: '#a78bfa', fontWeight: 700 }}>{title || 'Local drafts'}</span>
          <span style={{ color: '#4a4a5a' }}>/</span>
          {isRenamingDoc ? (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <input
                type="text"
                value={docName}
                placeholder="اكتب الاسم الجديد (مثل Ahmed)..."
                autoFocus
                onChange={(e) => setDocName(e.target.value)}
                onBlur={() => {
                  const clean = docName
                    .replace(/[\\/:*?"<>|\u0000-\u001F]+/g, '')
                    .replace(/\.svga$/i, '')
                    .replace(/^\.+|\.+$/g, '')
                    .trim();
                  setDocName(clean ? `${clean}.svga` : 'SVGA.svga');
                  setIsRenamingDoc(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const clean = docName
                      .replace(/[\\/:*?"<>|\u0000-\u001F]+/g, '')
                      .replace(/\.svga$/i, '')
                      .replace(/^\.+|\.+$/g, '')
                      .trim();
                    const finalName = clean ? `${clean}.svga` : 'SVGA.svga';
                    setDocName(finalName);
                    setIsRenamingDoc(false);
                    setLastAction(`تم حذف الاسم القديم وتسمية الملف: ${finalName}`);
                  } else if (e.key === 'Escape') {
                    setIsRenamingDoc(false);
                  }
                }}
                style={{
                  width: '170px',
                  background: '#14141e',
                  border: '1px solid #a855f7',
                  borderRadius: '5px',
                  padding: '2px 6px',
                  color: '#fff',
                  fontSize: '12px',
                }}
              />
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: '#c084fc',
                  background: 'rgba(168,85,247,0.16)',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  border: '1px solid rgba(168,85,247,0.35)',
                }}
              >
                .svga
              </span>
            </div>
          ) : (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
              <button
                type="button"
                onClick={() => {
                  setSelectedTarget('DOCUMENT');
                  setSelectedAssetKey(null);
                }}
                onDoubleClick={() => {
                  setDocName('');
                  setIsRenamingDoc(true);
                }}
                title="اضغط لتحديد المستند، أو اضغط زر تغيير الاسم لحذف الاسم القديم وكتابة اسم جديد"
                style={{
                  background: 'transparent',
                  border: 0,
                  color: '#f0f0f6',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '2px 4px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '210px',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {docName.endsWith('.svga') ? docName : `${docName}.svga`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDocName('');
                  setIsRenamingDoc(true);
                }}
                title="حذف الاسم القديم بالكامل وكتابة اسم جديد بجانب .svga"
                style={{
                  height: '24px',
                  padding: '0 8px',
                  borderRadius: '6px',
                  border: '1px solid rgba(168,85,247,0.45)',
                  background: 'rgba(168,85,247,0.14)',
                  color: '#e9d5ff',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  flexShrink: 0,
                }}
              >
                <Pencil size={11} />
                <span>تغيير الاسم (.svga)</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Action Buttons */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            flexShrink: 0,
            whiteSpace: 'nowrap',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              border: '1px solid #232332',
              borderRadius: '7px',
              background: '#12121a',
              overflow: 'hidden',
            }}
          >
            <button
              type="button"
              title="رجوع للخلف / تراجع (Undo — Ctrl+Z أو كليك يمين بالماوس)"
              onClick={handleUndo}
              style={{
                padding: '0 7px',
                height: '28px',
                border: 0,
                borderRight: '1px solid #232332',
                background: 'transparent',
                color: historyIdx > 0 ? '#e8e8ee' : '#555566',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                fontSize: '11px',
                cursor: 'pointer',
              }}
            >
              <Undo2 size={12} />
              <span>رجوع</span>
            </button>
            <button
              type="button"
              title="تقدم للأمام / إعادة (Redo — Ctrl+Y)"
              onClick={handleRedo}
              style={{
                padding: '0 7px',
                height: '28px',
                border: 0,
                background: 'transparent',
                color: historyIdx + 1 < history.length ? '#e8e8ee' : '#555566',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                fontSize: '11px',
                cursor: 'pointer',
              }}
            >
              <Redo2 size={12} />
              <span>إعادة</span>
            </button>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              border: '1px solid #242434',
              borderRadius: '8px',
              background: '#12121a',
              padding: '2px',
              gap: '2px',
            }}
          >
            <button
              type="button"
              id="edOpenSvga"
              onClick={() => openSvgaInputRef.current?.click()}
              title="فتح أي صيغة مدعومة داخل المحرر (SVGA, PAG, VAP, YYEVA, Lottie, MP4, MOV, WebM, GIF, WebP, APNG, SVG, ZIP, PNG/JPG)"
              style={{
                padding: '4px 6px',
                borderRadius: '6px',
                border: 0,
                background: 'transparent',
                color: '#e8e8ee',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                whiteSpace: 'nowrap',
              }}
            >
              <FolderOpen size={12} color="#a0a0b4" />
              <span>فتح أي صيغة</span>
            </button>
            <button
              type="button"
              id="edAddImageLayer"
              onClick={() => addLayerInputRef.current?.click()}
              style={{
                padding: '4px 6px',
                borderRadius: '6px',
                border: 0,
                background: 'transparent',
                color: '#e8e8ee',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                whiteSpace: 'nowrap',
              }}
            >
              <ImagePlus size={12} color="#a0a0b4" />
              <span>Add image</span>
            </button>
            <button
              type="button"
              id="edProjectSizeBtn"
              onClick={() => {
                setCustomCanvasW(canvasW);
                setCustomCanvasH(canvasH);
                setProjectSizeModalOpen(true);
              }}
              title="تحديد مقاسات مشروع العمل أو استدعاء صورة وتعديل مقاسات المشروع تلقائياً على مقاساتها الأصلية"
              style={{
                padding: '4px 6px',
                borderRadius: '6px',
                border: '1px solid rgba(167, 139, 250, 0.45)',
                background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.22), rgba(99, 102, 241, 0.14))',
                color: '#f3e8ff',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                whiteSpace: 'nowrap',
              }}
            >
              <Scaling size={12} color="#c084fc" />
              <span>📐 مقاسات</span>
            </button>
            <button
              type="button"
              id="edAddShineLayerBtn"
              onClick={() => handleCreateShineLayer(undefined, 'beam_sweep')}
              title="إضافة طبقة لمعة احترافية (Shine Layer) مع قناع نقاط ومسار حركة مثل إطار الهند"
              style={{
                padding: '4px 6px',
                borderRadius: '6px',
                border: '1px solid rgba(167, 139, 250, 0.45)',
                background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.25), rgba(99, 102, 241, 0.16))',
                color: '#f3e8ff',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                whiteSpace: 'nowrap',
              }}
            >
              <Sparkles size={12} color="#c084fc" />
              <span>✨ لمعة</span>
            </button>
            <button
              type="button"
              id="edAddCloneColorShineBtn"
              onClick={() => handleConvertAddedLayerToColorCloneShine(selectedTarget)}
              title="نسخ الطبقة المحددة تلقائياً (سواء من ملف SVGA الأساسي أو المرفوعة) وإضافة نسخة ثانية فوقها مع تطبيق تأثير اللمعة والفيذر (Feather)"
              style={{
                padding: '4px 6px',
                borderRadius: '6px',
                border: '1px solid rgba(167, 139, 250, 0.5)',
                background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.26), rgba(99, 102, 241, 0.18))',
                color: '#f3e8ff',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                whiteSpace: 'nowrap',
              }}
            >
              <Palette size={12} color="#c084fc" />
              <span>🎨 نسخ + لمعة</span>
            </button>
            <button
              type="button"
              id="edMergeSvga"
              onClick={() => mergeSvgaInputRef.current?.click()}
              title="دمج أي ملف/صيغة إضافية داخل المشروع كطبقة مجموعة مستقلة"
              style={{
                padding: '4px 6px',
                borderRadius: '6px',
                border: 0,
                background: 'transparent',
                color: '#e8e8ee',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                whiteSpace: 'nowrap',
              }}
            >
              <Upload size={12} color="#a0a0b4" />
              <span>دمج صيغة</span>
            </button>
            <button
              type="button"
              id="edAeProjectComposerBtn"
              onClick={() => setAeComposerOpen((v: any) => !v)}
              title="قائمة تحريك المشروع + إضافة ملف ثاني + إدارة الأقنعة والترتيب داخل محرر After Effects"
              style={{
                padding: '4px 8px',
                borderRadius: '6px',
                border: aeComposerOpen
                  ? '1px solid #c084fc'
                  : '1px solid rgba(192, 132, 252, 0.5)',
                background: aeComposerOpen
                  ? 'linear-gradient(135deg, rgba(168, 85, 247, 0.36), rgba(99, 102, 241, 0.28))'
                  : 'linear-gradient(135deg, rgba(168, 85, 247, 0.2), rgba(99, 102, 241, 0.14))',
                color: '#f3e8ff',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                whiteSpace: 'nowrap',
              }}
            >
              <Layers size={12} color="#c084fc" />
              <span>🎯 تحريك المشروع + ملف ثاني</span>
            </button>
          </div>

          <button
            type="button"
            id="edSyncMotionTools"
            onClick={handleSyncToMotionTools}
            style={{
              padding: '4px 7px',
              borderRadius: '8px',
              border: '1px solid #242434',
              background: '#12121a',
              color: '#e8e8ee',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              whiteSpace: 'nowrap',
            }}
          >
            <ArrowLeftRight size={12} color="#a0a0b4" />
            <span>Sync</span>
          </button>

          <button
            type="button"
            id="edExportPag"
            onClick={handleExportPag}
            title="تصدير المشروع وجميع الطبقات بصيغة PAG (.pag)"
            style={{
              padding: '4px 8px',
              borderRadius: '8px',
              border: '1px solid rgba(167, 139, 250, 0.55)',
              background: 'linear-gradient(135deg, rgba(124, 92, 255, 0.35), rgba(99, 102, 241, 0.25))',
              color: '#f3e8ff',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              whiteSpace: 'nowrap',
            }}
          >
            <Download size={12} color="#c084fc" />
            <span>Export PAG</span>
          </button>

          <button
            type="button"
            id="edExportSvga"
            onClick={handleExportSvga}
            style={{
              padding: '4px 8px',
              borderRadius: '8px',
              border: '1px solid #7c5cff',
              background: '#7c5cff',
              color: '#ffffff',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              whiteSpace: 'nowrap',
            }}
          >
            <Download size={12} />
            <span>Export SVGA</span>
          </button>

          <div ref={exportMenuRef} style={{ position: 'relative', display: 'inline-block' }}>
            <button
              type="button"
              id="edExportAllFormatsBtn"
              disabled={isUniversalExporting}
              aria-expanded={exportMenuOpen}
              onClick={() => setExportMenuOpen((v: any) => !v)}
              title="تصدير العمل بجميع صيغ المنصة (SVGA, PAG, VAP, YYEVA, MP4, MOV, WebM, GIF, WebP, APNG, Lottie, dotLottie, ZIP, AE)"
              style={{
                padding: '4px 8px',
                borderRadius: '8px',
                border: '1px solid rgba(56, 189, 248, 0.55)',
                background: exportMenuOpen
                  ? 'linear-gradient(135deg, rgba(56, 189, 248, 0.32), rgba(124, 92, 255, 0.3))'
                  : 'linear-gradient(135deg, rgba(56, 189, 248, 0.16), rgba(124, 92, 255, 0.16))',
                color: '#e0f2fe',
                fontWeight: 700,
                cursor: isUniversalExporting ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                whiteSpace: 'nowrap',
                opacity: isUniversalExporting ? 0.65 : 1,
              }}
            >
              <Download size={12} color="#38bdf8" />
              <span>{isUniversalExporting ? 'جاري التصدير...' : 'تصدير جميع الصيغ'}</span>
              <ChevronDown size={11} color="#bae6fd" />
            </button>

            {exportMenuOpen &&
              typeof document !== 'undefined' &&
              createPortal(
                <div
                  ref={exportPopoverRef}
                  id="edExportAllFormatsPopover"
                  role="menu"
                  style={{
                    position: 'fixed',
                    top: `${exportPopoverPos.top}px`,
                    left: `${exportPopoverPos.left}px`,
                    width: '295px',
                    maxHeight: `${exportPopoverPos.maxHeight}px`,
                    overflowY: 'auto',
                    background: '#101018',
                    border: '1px solid rgba(167, 139, 250, 0.5)',
                    borderRadius: '10px',
                    boxShadow: '0 20px 50px rgba(0,0,0,0.9)',
                    padding: '6px',
                    zIndex: 10050,
                    direction: 'rtl',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '3px',
                  }}
                >
                  <div
                    style={{
                      padding: '5px 8px',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      color: '#a78bfa',
                      borderBottom: '1px solid #1f1f2e',
                      marginBottom: '2px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span>اختر صيغة التصدير ({EDITOR_EXPORT_FORMATS.length} صيغة)</span>
                    <span style={{ color: '#64748b', fontSize: '9.5px' }}>
                      {canvasW}×{canvasH} · {totalFrames}f
                    </span>
                  </div>
                  {EDITOR_EXPORT_FORMATS.map((fmt) => (
                    <button
                      key={fmt.key}
                      type="button"
                      role="menuitem"
                      id={`edExportFmt_${fmt.key}`}
                      onClick={() => handleExportUniversalFormat(fmt.key)}
                      style={{
                        width: '100%',
                        padding: '6px 9px',
                        borderRadius: '7px',
                        border: '1px solid transparent',
                        background: 'rgba(255,255,255,0.03)',
                        color: '#f1f5f9',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        fontSize: '11px',
                        textAlign: 'right',
                      }}
                    >
                      <span style={{ fontWeight: 700 }}>{fmt.labelAr}</span>
                      <span
                        style={{
                          fontSize: '9.5px',
                          padding: '1px 6px',
                          borderRadius: '5px',
                          background: 'rgba(124, 92, 255, 0.22)',
                          border: '1px solid rgba(167, 139, 250, 0.35)',
                          color: '#ddd6fe',
                          fontWeight: 700,
                          direction: 'ltr',
                        }}
                      >
                        {fmt.badge} · .{fmt.ext}
                      </span>
                    </button>
                  ))}
                </div>,
                document.body
              )}
          </div>
        </div>
        </div>
        <HorizontalScrollArrowButton
          direction="right"
          visible={toolbarScroll.canScrollRight}
          onClick={() => toolbarScroll.scrollByStep('right')}
          title="تحريك شريط الأدوات لليمين (أو اسحب بالماوس)"
        />
      </div>
  );
}
