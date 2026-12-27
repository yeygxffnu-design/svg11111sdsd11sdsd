interface OsFileLaunchToastProps {
  fileName: string | null;
  isAr: boolean;
  onClose: () => void;
}

export function OsFileLaunchToast({ fileName, isAr, onClose }: OsFileLaunchToastProps) {
  if (!fileName) return null;

  return (
    <div
      id="osFileLaunchToast"
      role="status"
      dir={isAr ? 'rtl' : 'ltr'}
      style={{
        position: 'fixed',
        bottom: '20px',
        insetInlineEnd: '20px',
        zIndex: 1200,
        maxWidth: '340px',
        padding: '10px 14px',
        borderRadius: '12px',
        border: '1px solid rgba(124, 92, 255, 0.65)',
        background: 'rgba(12, 11, 20, 0.96)',
        color: '#f8fafc',
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.65)',
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        fontSize: '12.5px',
        fontWeight: 700,
      }}
    >
      <span style={{ fontSize: '16px' }}>🎬</span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ color: '#a78bfa', fontSize: '11px', marginBottom: '2px' }}>
          {isAr ? 'تم فتح الملف تلقائياً في العرض الأول' : 'File auto-opened in primary preview'}
        </div>
        <div
          style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            direction: 'ltr',
            textAlign: isAr ? 'right' : 'left',
          }}
        >
          {fileName}
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        style={{
          background: 'transparent',
          border: 'none',
          color: '#94a3b8',
          cursor: 'pointer',
          fontSize: '14px',
          padding: '2px 4px',
        }}
      >
        ✕
      </button>
    </div>
  );
}
