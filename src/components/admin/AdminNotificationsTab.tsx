export interface AdminNotificationsTabProps {
  ctx: Record<string, any>;
}

export function AdminNotificationsTab({ ctx }: AdminNotificationsTabProps) {
  const {
    handleDeleteNotification,
    handleSendNotification,
    isAr,
    notifImportant,
    notifMessage,
    notifTitle,
    notifications,
    setNotifImportant,
    setNotifMessage,
    setNotifTitle,
  } = ctx;

  return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <form
                onSubmit={handleSendNotification}
                style={{
                  background: '#14141f',
                  border: '1px solid #26263a',
                  borderRadius: '12px',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <h3 style={{ margin: 0, fontSize: '15px', color: '#fde047' }}>
                  {isAr
                    ? '🔔 إرسال إشعار أو رسالة نصية لجميع المستخدمين داخل الموقع'
                    : '🔔 Send Broadcast Notification to All Users'}
                </h3>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#9494aa', marginBottom: '4px' }}>
                    {isAr ? 'عنوان الإشعار / التحديث:' : 'Notification Title:'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      isAr
                        ? 'مثال: تحديث جديد في محرر SVGA أو عرض خاص على باقة برو 🎉'
                        : 'e.g. New Update Available 🎉'
                    }
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#9494aa', marginBottom: '4px' }}>
                    {isAr ? 'نص الرسالة التي ستظهر للمستخدمين عند الدخول أو فتح الجرس:' : 'Message Content:'}
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder={
                      isAr
                        ? 'اكتب تفاصيل التحديث أو الرسالة النصية هنا...'
                        : 'Write your announcement message here...'
                    }
                    value={notifMessage}
                    onChange={(e) => setNotifMessage(e.target.value)}
                    style={{
                      width: '100%',
                      background: '#14141c',
                      border: '1px solid var(--line)',
                      borderRadius: '8px',
                      padding: '8px 10px',
                      color: '#fff',
                      fontFamily: 'inherit',
                      resize: 'vertical',
                    }}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={notifImportant}
                      onChange={(e) => setNotifImportant(e.target.checked)}
                      style={{ width: 'auto' }}
                    />
                    <span style={{ fontSize: '12px', color: '#cbd5e1' }}>
                      {isAr
                        ? 'إظهار كتنبيه بارز أعلى الموقع فور دخول المستخدم'
                        : 'Show as prominent top banner when user visits'}
                    </span>
                  </label>

                  <button
                    type="submit"
                    style={{
                      padding: '8px 20px',
                      borderRadius: '8px',
                      background: 'linear-gradient(135deg, #7c5cff, #5a2fd0)',
                      border: 0,
                      color: '#fff',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    🔔 {isAr ? 'إرسال الإشعار للجميع الآن' : 'Broadcast Notification Now'}
                  </button>
                </div>
              </form>

              {/* Sent Notifications History */}
              <div
                style={{
                  background: '#14141f',
                  border: '1px solid #26263a',
                  borderRadius: '12px',
                  padding: '16px',
                }}
              >
                <h4 style={{ margin: '0 0 12px', fontSize: '14px' }}>
                  {isAr
                    ? `الإشعارات المرسلة حالياً (${notifications.length})`
                    : `Active Broadcast Notifications (${notifications.length})`}
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {notifications.map((n: any) => (
                    <div
                      key={n.id}
                      style={{
                        padding: '12px',
                        borderRadius: '10px',
                        background: '#101018',
                        border: '1px solid #242436',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '12px',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, color: '#fff', fontSize: '13px' }}>{n.title}</div>
                        <div style={{ color: '#a0a0b8', fontSize: '12px', marginTop: '4px' }}>
                          {n.message}
                        </div>
                        <div style={{ color: '#6b6b80', fontSize: '11px', marginTop: '6px' }}>
                          {new Date(n.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteNotification(n.id)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          border: '1px solid #3f3f52',
                          background: '#1d1d2b',
                          color: '#f87171',
                          cursor: 'pointer',
                          fontSize: '11px',
                        }}
                      >
                        {isAr ? 'حذف' : 'Delete'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
  );
}
