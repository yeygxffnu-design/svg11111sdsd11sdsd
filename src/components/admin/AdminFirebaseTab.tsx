import { firebaseConfig } from '../../utils/firebase';


export interface AdminFirebaseTabProps {
  ctx: Record<string, any>;
}

export function AdminFirebaseTab({ ctx }: AdminFirebaseTabProps) {
  const {
    fbLog,
    fbStatus,
    fbSyncing,
    handleSyncFirebase,
    handleTestFirebase,
    isAr,
  } = ctx;

  return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Connection Status Card */}
              <div
                style={{
                  background: fbStatus.isConnected
                    ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(14, 14, 22, 0.95))'
                    : 'linear-gradient(135deg, rgba(245, 158, 11, 0.12), rgba(14, 14, 22, 0.95))',
                  border: fbStatus.isConnected
                    ? '1px solid rgba(16, 185, 129, 0.45)'
                    : '1px solid rgba(245, 158, 11, 0.4)',
                  borderRadius: '14px',
                  padding: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '16px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div
                    style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '12px',
                      background: fbStatus.isConnected
                        ? 'linear-gradient(135deg, #10b981, #059669)'
                        : 'linear-gradient(135deg, #f59e0b, #d97706)',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: '24px',
                      boxShadow: fbStatus.isConnected
                        ? '0 6px 20px rgba(16, 185, 129, 0.35)'
                        : '0 6px 20px rgba(245, 158, 11, 0.35)',
                    }}
                  >
                    🔥
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <h3 style={{ margin: 0, fontSize: '17px', color: '#fff', fontWeight: 800 }}>
                        {isAr ? 'قاعدة بيانات Firebase المتصلة' : 'Connected Firebase Database'}
                      </h3>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 800,
                          padding: '3px 8px',
                          borderRadius: '99px',
                          background: fbStatus.isConnected
                            ? 'rgba(16, 185, 129, 0.25)'
                            : 'rgba(245, 158, 11, 0.25)',
                          color: fbStatus.isConnected ? '#34d399' : '#fbbf24',
                          border: fbStatus.isConnected
                            ? '1px solid #10b981'
                            : '1px solid #f59e0b',
                        }}
                      >
                        {fbStatus.isConnected
                          ? isAr
                            ? '● متصل بنجاح'
                            : '● Connected'
                          : isAr
                            ? '● جاري التحقق...'
                            : '● Verifying...'}
                      </span>
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#a0a0b8' }}>
                      {isAr ? 'معرف المشروع:' : 'Project ID:'}{' '}
                      <strong style={{ color: '#fff' }}>{fbStatus.projectId}</strong>
                      {fbStatus.latencyMs !== undefined && (
                        <span style={{ marginInlineStart: '10px', color: '#34d399' }}>
                          ⚡ {fbStatus.latencyMs}ms
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleTestFirebase}
                    disabled={fbStatus.isTesting}
                    style={{
                      padding: '9px 16px',
                      borderRadius: '8px',
                      border: '1px solid #10b981',
                      background: 'rgba(16, 185, 129, 0.18)',
                      color: '#fff',
                      fontWeight: 700,
                      fontSize: '13px',
                      cursor: fbStatus.isTesting ? 'wait' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <span>{fbStatus.isTesting ? '⏳' : '⚡'}</span>
                    <span>
                      {fbStatus.isTesting
                        ? isAr
                          ? 'جاري الاختبار...'
                          : 'Testing...'
                        : isAr
                          ? 'اختبار الاتصال المباشر'
                          : 'Test Live Connection'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSyncFirebase}
                    disabled={fbSyncing}
                    style={{
                      padding: '9px 16px',
                      borderRadius: '8px',
                      border: '1px solid #7c5cff',
                      background: 'linear-gradient(135deg, #7c5cff, #5a2fd0)',
                      color: '#fff',
                      fontWeight: 700,
                      fontSize: '13px',
                      cursor: fbSyncing ? 'wait' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <span>{fbSyncing ? '⏳' : '☁️'}</span>
                    <span>
                      {fbSyncing
                        ? isAr
                          ? 'جاري المزامنة...'
                          : 'Syncing...'
                        : isAr
                          ? 'مزامنة البيانات فوراً إلى Firebase'
                          : 'Sync All to Firebase'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Status / Output Log */}
              {fbLog && (
                <div
                  style={{
                    background: '#0c0c14',
                    border: '1px solid #28283e',
                    borderRadius: '10px',
                    padding: '12px 16px',
                    fontSize: '12px',
                    fontFamily: 'monospace',
                    color: fbLog.includes('خطأ') || fbLog.includes('error') ? '#f87171' : '#34d399',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <span>ℹ️</span>
                  <span>{fbLog}</span>
                </div>
              )}

              {/* Firebase Project Credentials Card */}
              <div
                style={{
                  background: '#14141f',
                  border: '1px solid #26263a',
                  borderRadius: '12px',
                  padding: '18px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <h4 style={{ margin: 0, fontSize: '15px', color: '#fff', fontWeight: 700 }}>
                    {isAr ? 'تفاصيل إعدادات اتصال Firebase' : 'Firebase Connection Credentials'}
                  </h4>
                  <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 600 }}>
                    ✓ {isAr ? 'تم التهيئة والربط بنجاح' : 'Configured & Integrated'}
                  </span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: '12px',
                    fontSize: '12px',
                  }}
                >
                  <div style={{ background: '#0e0e16', padding: '10px 14px', borderRadius: '8px', border: '1px solid #222234' }}>
                    <div style={{ color: '#88889c', fontSize: '11px' }}>Project ID</div>
                    <div style={{ color: '#fff', fontWeight: 700, fontFamily: 'monospace', marginTop: '3px' }}>
                      {firebaseConfig.projectId}
                    </div>
                  </div>

                  <div style={{ background: '#0e0e16', padding: '10px 14px', borderRadius: '8px', border: '1px solid #222234' }}>
                    <div style={{ color: '#88889c', fontSize: '11px' }}>Auth Domain</div>
                    <div style={{ color: '#fff', fontWeight: 700, fontFamily: 'monospace', marginTop: '3px' }}>
                      {firebaseConfig.authDomain}
                    </div>
                  </div>

                  <div style={{ background: '#0e0e16', padding: '10px 14px', borderRadius: '8px', border: '1px solid #222234' }}>
                    <div style={{ color: '#88889c', fontSize: '11px' }}>Storage Bucket</div>
                    <div style={{ color: '#fff', fontWeight: 700, fontFamily: 'monospace', marginTop: '3px' }}>
                      {firebaseConfig.storageBucket}
                    </div>
                  </div>

                  <div style={{ background: '#0e0e16', padding: '10px 14px', borderRadius: '8px', border: '1px solid #222234' }}>
                    <div style={{ color: '#88889c', fontSize: '11px' }}>Messaging Sender ID</div>
                    <div style={{ color: '#fff', fontWeight: 700, fontFamily: 'monospace', marginTop: '3px' }}>
                      {firebaseConfig.messagingSenderId}
                    </div>
                  </div>

                  <div style={{ background: '#0e0e16', padding: '10px 14px', borderRadius: '8px', border: '1px solid #222234', gridColumn: '1 / -1' }}>
                    <div style={{ color: '#88889c', fontSize: '11px' }}>Web App ID</div>
                    <div style={{ color: '#fff', fontWeight: 700, fontFamily: 'monospace', marginTop: '3px' }}>
                      {firebaseConfig.appId}
                    </div>
                  </div>
                </div>
              </div>

              {/* Synced Collections Guide */}
              <div
                style={{
                  background: '#14141f',
                  border: '1px solid #26263a',
                  borderRadius: '12px',
                  padding: '18px',
                }}
              >
                <h4 style={{ margin: '0 0 12px', fontSize: '15px', color: '#fff', fontWeight: 700 }}>
                  {isAr ? 'مجموعات البيانات السحابية (Firestore Collections)' : 'Cloud Firestore Collections'}
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
                  <div style={{ background: '#101018', border: '1px solid #222234', padding: '12px', borderRadius: '8px' }}>
                    <div style={{ color: '#7c5cff', fontWeight: 700, fontSize: '13px' }}>
                      📁 platform_settings
                    </div>
                    <div style={{ color: '#9898ad', fontSize: '12px', marginTop: '4px' }}>
                      {isAr
                        ? 'تخزين اسم الموقع والشعار، أسعار باقة برو، صيغ الهدايا المحددة، ورقم الواتساب.'
                        : 'Stores branding, Pro package pricing, format restrictions, and WhatsApp contact.'}
                    </div>
                  </div>

                  <div style={{ background: '#101018', border: '1px solid #222234', padding: '12px', borderRadius: '8px' }}>
                    <div style={{ color: '#38bdf8', fontWeight: 700, fontSize: '13px' }}>
                      📁 users
                    </div>
                    <div style={{ color: '#9898ad', fontSize: '12px', marginTop: '4px' }}>
                      {isAr
                        ? 'تخزين الحسابات المسجلة بالموقع، والصلاحيات، والاشتراكات في باقة برو.'
                        : 'Stores registered user accounts, admin roles, and Pro tool subscription statuses.'}
                    </div>
                  </div>

                  <div style={{ background: '#101018', border: '1px solid #222234', padding: '12px', borderRadius: '8px' }}>
                    <div style={{ color: '#fbbf24', fontWeight: 700, fontSize: '13px' }}>
                      📁 broadcast_notifications
                    </div>
                    <div style={{ color: '#9898ad', fontSize: '12px', marginTop: '4px' }}>
                      {isAr
                        ? 'تخزين رسائل التحديثات والإشعارات العامة لجميع زوار ومستخدمي الموقع.'
                        : 'Stores global announcement broadcasts displayed under the notification bell.'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
  );
}
