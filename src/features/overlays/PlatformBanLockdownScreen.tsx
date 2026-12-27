import { UserAccount } from '../../utils/platformStore';

export interface PlatformAccessBlockInfo {
  blocked: boolean;
  blockType?: 'account' | 'network' | string | null;
  reason?: string;
  networkId?: string;
  bannedEmail?: string;
  isPreview?: boolean;
}

interface PlatformBanLockdownScreenProps {
  accessBlock: PlatformAccessBlockInfo;
  isAr: boolean;
  whatsappUrl: string;
  currentUser: UserAccount | null;
  onExitPreview: () => void;
  onSignOut: () => void;
  onRecheckStatus: () => Promise<void> | void;
  onOpenAdminLogin: () => void;
}

export function PlatformBanLockdownScreen({
  accessBlock,
  isAr,
  whatsappUrl,
  currentUser,
  onExitPreview,
  onSignOut,
  onRecheckStatus,
  onOpenAdminLogin,
}: PlatformBanLockdownScreenProps) {
  if (!accessBlock.blocked) return null;

  return (
    <div
      id="platformBanLockdownScreen"
      role="alertdialog"
      aria-modal="true"
      dir={isAr ? 'rtl' : 'ltr'}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9995,
        background:
          'radial-gradient(circle at 50% 25%, rgba(153, 27, 27, 0.35) 0%, rgba(8, 8, 14, 0.98) 65%, #050508 100%)',
        backdropFilter: 'blur(32px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        textAlign: 'center',
        color: '#fff',
      }}
    >
      <div
        style={{
          width: 'min(580px, 95vw)',
          background: 'linear-gradient(180deg, rgba(24, 14, 22, 0.96) 0%, rgba(12, 12, 20, 0.98) 100%)',
          border: '1px solid rgba(239, 68, 68, 0.55)',
          borderRadius: '22px',
          padding: '32px 26px',
          boxShadow: '0 28px 90px rgba(0, 0, 0, 0.9), 0 0 60px rgba(239, 68, 68, 0.25)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '14px',
        }}
      >
        <div
          style={{
            width: '84px',
            height: '84px',
            borderRadius: '24px',
            background: 'rgba(239, 68, 68, 0.18)',
            border: '2px solid #ef4444',
            display: 'grid',
            placeItems: 'center',
            fontSize: '40px',
            boxShadow: '0 0 40px rgba(239, 68, 68, 0.45)',
          }}
        >
          {accessBlock.blockType === 'network' ? '🌐🚫' : '🚫'}
        </div>

        <span
          style={{
            background: 'rgba(239, 68, 68, 0.22)',
            border: '1px solid #ef4444',
            color: '#fecaca',
            padding: '4px 14px',
            borderRadius: '99px',
            fontSize: '12px',
            fontWeight: 900,
          }}
        >
          {accessBlock.blockType === 'network'
            ? isAr
              ? '⛔ حظر شبكة وجهاز نهائي — Network & IP Ban'
              : '⛔ Permanent Network & Device Ban'
            : isAr
              ? '🚫 حظر حساب نهائي — Account Banned'
              : '🚫 Permanent Account Ban'}
        </span>

        <h2
          style={{
            margin: '4px 0 0',
            fontSize: '23px',
            fontWeight: 900,
            color: '#fca5a5',
            lineHeight: 1.35,
          }}
        >
          {accessBlock.blockType === 'network'
            ? isAr
              ? 'تم حظر شبكتك وحسابك نهائياً من دخول المنصة!'
              : 'Your Network & Account Are Permanently Banned From This Platform!'
            : isAr
              ? 'تم حظر حسابك نهائياً من دخول المنصة!'
              : 'Your Account Has Been Permanently Banned From This Platform!'}
        </h2>

        <p
          style={{
            margin: 0,
            fontSize: '14px',
            color: '#cbd5e1',
            lineHeight: 1.65,
            maxWidth: '480px',
            fontWeight: 600,
          }}
        >
          {accessBlock.reason}
        </p>

        {/* Technical Security Details Box */}
        <div
          style={{
            width: '100%',
            background: 'rgba(10, 10, 18, 0.85)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '12px',
            padding: '12px 16px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: '10px',
            fontSize: '12px',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <div>
            <span style={{ color: '#94a3b8' }}>
              {isAr ? 'معرف الشبكة المحظور:' : 'Blocked Network ID:'}{' '}
            </span>
            <b style={{ fontFamily: 'monospace', color: '#fca5a5' }}>{accessBlock.networkId}</b>
          </div>
          {accessBlock.bannedEmail && (
            <div>
              <span style={{ color: '#94a3b8' }}>
                {isAr ? 'الحساب:' : 'Account:'}{' '}
              </span>
              <b style={{ color: '#fecaca' }}>{accessBlock.bannedEmail}</b>
            </div>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            justifyContent: 'center',
            width: '100%',
            marginTop: '6px',
          }}
        >
          {accessBlock.isPreview ? (
            <button
              type="button"
              id="exitBanPreviewBtn"
              onClick={onExitPreview}
              style={{
                padding: '11px 22px',
                borderRadius: '10px',
                border: '1px solid #10b981',
                background: 'linear-gradient(135deg, #10b981, #059669)',
                color: '#fff',
                fontWeight: 800,
                fontSize: '13.5px',
                cursor: 'pointer',
                boxShadow: '0 6px 20px rgba(16, 185, 129, 0.35)',
              }}
            >
              🔙 {isAr ? 'إنهاء المعاينة والعودة للوحة التحكم' : 'Exit Preview & Return to Dashboard'}
            </button>
          ) : (
            <>
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    padding: '11px 20px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #25D366, #16a34a)',
                    color: '#042f16',
                    fontWeight: 800,
                    fontSize: '13px',
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <span>💬</span>
                  <span>
                    {isAr ? 'التواصل مع الإدارة عبر واتساب' : 'Contact Support via WhatsApp'}
                  </span>
                </a>
              )}

              {currentUser && (
                <button
                  type="button"
                  id="signOutFromBanScreenBtn"
                  onClick={onSignOut}
                  style={{
                    padding: '11px 18px',
                    borderRadius: '10px',
                    border: '1px solid #475569',
                    background: '#1e293b',
                    color: '#e2e8f0',
                    fontWeight: 700,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  🔄 {isAr ? 'تسجيل الخروج من الحساب المحظور' : 'Sign Out of Banned Account'}
                </button>
              )}

              <button
                type="button"
                id="recheckBanStatusBtn"
                onClick={onRecheckStatus}
                style={{
                  padding: '11px 16px',
                  borderRadius: '10px',
                  border: '1px solid rgba(16, 185, 129, 0.45)',
                  background: 'rgba(16, 185, 129, 0.14)',
                  color: '#6ee7b7',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                🔄 {isAr ? 'التحقق من فك الحظر والدخول' : 'Check Unban Status & Enter'}
              </button>

              <button
                type="button"
                id="adminRecoveryFromBanScreenBtn"
                onClick={onOpenAdminLogin}
                style={{
                  padding: '11px 16px',
                  borderRadius: '10px',
                  border: '1px solid rgba(124, 92, 255, 0.4)',
                  background: 'rgba(124, 92, 255, 0.14)',
                  color: '#c4b5fd',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                🔑 {isAr ? 'دخول الإدارة (Admin Login)' : 'Admin Login'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
