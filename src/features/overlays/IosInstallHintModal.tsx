interface IosInstallHintModalProps {
  open: boolean;
  isAr: boolean;
  onClose: () => void;
}

export function IosInstallHintModal({ open, isAr, onClose }: IosInstallHintModalProps) {
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1300,
        background: 'rgba(2, 6, 23, 0.72)',
        display: 'grid',
        placeItems: 'center',
        padding: '16px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        dir={isAr ? 'rtl' : 'ltr'}
        style={{
          maxWidth: '380px',
          width: '100%',
          background: '#0f101a',
          border: '1px solid rgba(56, 189, 248, 0.45)',
          borderRadius: '16px',
          padding: '18px',
          color: '#f8fafc',
          boxShadow: '0 20px 48px rgba(0, 0, 0, 0.75)',
        }}
      >
        <div style={{ fontSize: '15px', fontWeight: 800, marginBottom: '8px', color: '#bae6fd' }}>
          {isAr ? 'تثبيت التطبيق على iPhone / iPad' : 'Install App on iOS'}
        </div>
        <p style={{ fontSize: '13px', color: '#cbd5e1', lineHeight: 1.7, margin: '0 0 14px' }}>
          {isAr
            ? 'اضغط على زر المشاركة (Share) في شريط متصفح Safari ثم اختر "إضافة إلى الشاشة الرئيسية" (Add to Home Screen).'
            : 'Tap the Share button in Safari, then select "Add to Home Screen".'}
        </p>
        <button
          type="button"
          onClick={onClose}
          style={{
            width: '100%',
            padding: '9px',
            borderRadius: '10px',
            border: 'none',
            background: '#7c5cff',
            color: '#fff',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {isAr ? 'حسناً' : 'Got it'}
        </button>
      </div>
    </div>
  );
}
