interface ScreenSecurityOverlayProps {
  open: boolean;
  onDismiss: () => void;
}

export function ScreenSecurityOverlay({ open, onDismiss }: ScreenSecurityOverlayProps) {
  if (!open) return null;

  return (
    <div
      id="screenSecurityShield"
      role="alertdialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999999,
        background: 'rgba(4, 4, 8, 0.96)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        textAlign: 'center',
        color: '#fff',
        backdropFilter: 'blur(30px)',
      }}
    >
      <div
        style={{
          width: '88px',
          height: '88px',
          borderRadius: '50%',
          background: 'rgba(239, 68, 68, 0.18)',
          border: '2px solid #ef4444',
          display: 'grid',
          placeItems: 'center',
          fontSize: '40px',
          marginBottom: '20px',
          boxShadow: '0 0 60px rgba(239, 68, 68, 0.5)',
          animation: 'pulse 2s infinite',
        }}
      >
        🚫
      </div>
      <h2 style={{ fontSize: '24px', fontWeight: 800, color: '#fca5a5', margin: '0 0 12px' }}>
        ⛔ عذراً: الموقع متوقف ومجمد مؤقتاً!
      </h2>
      <p
        style={{
          maxWidth: '560px',
          fontSize: '15px',
          color: '#cbd5e1',
          lineHeight: 1.6,
          margin: '0 0 28px',
          fontWeight: 600,
        }}
      >
        عذراً، الموقع متوقف لحين ما تلغي تسجيل السكرين الفيديو أو أداة التقاط لقطة الشاشة (Screenshot). يرجى إغلاق أداة التصوير للاستمرار في استخدام المنصة.
      </p>
      <button
        type="button"
        onClick={onDismiss}
        style={{
          padding: '12px 30px',
          borderRadius: '10px',
          background: 'linear-gradient(135deg, #ef4444, #dc2626)',
          border: 0,
          color: '#fff',
          fontWeight: 800,
          fontSize: '14px',
          cursor: 'pointer',
          boxShadow: '0 6px 24px rgba(239, 68, 68, 0.45)',
        }}
      >
        🔄 إلغاء التصوير والعودة للموقع
      </button>
    </div>
  );
}
