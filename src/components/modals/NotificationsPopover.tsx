import { PlatformState } from '../../utils/platformStore';
import { getTranslation } from '../../utils/i18n';

interface NotificationsPopoverProps {
  open: boolean;
  onClose: () => void;
  state: PlatformState;
  onMarkAllRead: () => void;
}

export function NotificationsPopover({
  open,
  onClose,
  state,
  onMarkAllRead,
}: NotificationsPopoverProps) {
  if (!open) return null;
  const isAr = state.language === 'ar';
  const t = getTranslation(state.language);

  return (
    <div
      role="dialog"
      aria-label={t.notifTitle}
      dir={isAr ? 'rtl' : 'ltr'}
      style={{
        position: 'fixed',
        top: '46px',
        right: '16px',
        width: 'min(370px, 92vw)',
        maxHeight: '440px',
        background: '#12121c',
        border: '1px solid #2e2e46',
        borderRadius: '14px',
        boxShadow: '0 16px 48px rgba(0,0,0,0.75)',
        zIndex: 9995,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          padding: '12px 14px',
          borderBottom: '1px solid #222234',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: '#171724',
        }}
      >
        <b style={{ fontSize: '13px', color: '#fff' }}>🔔 {t.notifTitle}</b>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            onClick={onMarkAllRead}
            style={{
              background: 'transparent',
              border: 0,
              color: '#a78bfa',
              fontSize: '11px',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            {t.notifMarkAllRead}
          </button>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 0,
              color: '#9494aa',
              cursor: 'pointer',
              fontSize: '14px',
            }}
          >
            ✕
          </button>
        </div>
      </div>

      <div style={{ overflowY: 'auto', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {state.notifications.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center', color: '#8e8ea6', fontSize: '12px' }}>
            {t.notifEmpty}
          </div>
        ) : (
          state.notifications.map((n) => {
            const isUnread = !state.readNotificationIds.includes(n.id);
            return (
              <div
                key={n.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: isUnread ? 'rgba(124, 92, 255, 0.12)' : '#161622',
                  border: isUnread ? '1px solid rgba(124, 92, 255, 0.45)' : '1px solid #222234',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 700, fontSize: '12px', color: '#fff' }}>{n.title}</span>
                  {isUnread && (
                    <span
                      style={{
                        background: '#ef4444',
                        color: '#fff',
                        fontSize: '9px',
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: '99px',
                      }}
                    >
                      {isAr ? 'جديد' : 'NEW'}
                    </span>
                  )}
                </div>
                <p style={{ margin: '5px 0', fontSize: '12px', color: '#cbd5e1', lineHeight: 1.45 }}>
                  {n.message}
                </p>
                <div style={{ fontSize: '10px', color: '#7c7c92' }}>
                  {new Date(n.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

