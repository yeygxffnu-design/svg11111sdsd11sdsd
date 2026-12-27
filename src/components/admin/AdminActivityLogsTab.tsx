export interface AdminActivityLogsTabProps {
  ctx: Record<string, any>;
}

export function AdminActivityLogsTab({ ctx }: AdminActivityLogsTabProps) {
  const {
    filteredLogs,
    handleClearAllLogs,
    handleDeleteLogEntry,
    handleRefreshLogsFromFirebase,
    isAr,
    isRefreshingLogs,
    logSearch,
    setLogSearch,
    state,
  } = ctx;

  return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Summary Cards */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '12px',
                }}
              >
                <div
                  style={{
                    background: '#151520',
                    border: '1px solid #252538',
                    borderRadius: '10px',
                    padding: '14px',
                  }}
                >
                  <div style={{ fontSize: '12px', color: '#8e8ea6' }}>
                    {isAr ? 'إجمالي الملفات المرفوعة والمحولة' : 'Total Uploaded & Converted Files'}
                  </div>
                  <div style={{ fontSize: '24px', fontWeight: 800, marginTop: '4px', color: '#c4b5fd' }}>
                    {(state.activityLogs || []).length}
                  </div>
                </div>

                <div
                  style={{
                    background: '#151520',
                    border: '1px solid #252538',
                    borderRadius: '10px',
                    padding: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '12px', color: '#8e8ea6' }}>
                      {isAr ? 'مزامنة السجل مع Firebase' : 'Firebase Sync Status'}
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#34d399', marginTop: '4px' }}>
                      {isAr ? 'متصل ومزامن مباشرة' : 'Live Synced'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshLogsFromFirebase}
                    disabled={isRefreshingLogs}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: '1px solid rgba(59, 130, 246, 0.4)',
                      background: 'rgba(59, 130, 246, 0.15)',
                      color: '#93c5fd',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    🔄 {isRefreshingLogs ? (isAr ? 'جاري التحديث...' : 'Loading...') : isAr ? 'تحديث' : 'Refresh'}
                  </button>
                </div>

                <div
                  style={{
                    background: 'rgba(239, 68, 68, 0.08)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    borderRadius: '10px',
                    padding: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '12px', color: '#fca5a5' }}>
                      {isAr ? 'حذف كافة السجلات' : 'Clear All Logs'}
                    </div>
                    <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '2px' }}>
                      {isAr ? 'يحذف السجل كاملاً من قاعدة البيانات' : 'Permanently deletes all logs from Firebase'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearAllLogs}
                    disabled={(state.activityLogs || []).length === 0}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: '1px solid #ef4444',
                      background: 'rgba(239, 68, 68, 0.2)',
                      color: '#fca5a5',
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      opacity: (state.activityLogs || []).length === 0 ? 0.5 : 1,
                    }}
                  >
                    🗑️ {isAr ? 'مسح كل السجل' : 'Clear All'}
                  </button>
                </div>
              </div>

              {/* Logs Table */}
              <div
                style={{
                  background: '#14141f',
                  border: '1px solid #26263a',
                  borderRadius: '12px',
                  padding: '16px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    marginBottom: '14px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <b style={{ fontSize: '15px', color: '#fff' }}>
                      {isAr ? 'سجل عمليات الرفع والمعاينة' : 'Activity & Upload Logs'}
                    </b>
                    <span style={{ fontSize: '12px', color: '#9494aa' }}>
                      ({filteredLogs.length} {isAr ? 'عملية' : 'entries'})
                    </span>
                  </div>

                  <input
                    type="text"
                    placeholder={
                      isAr
                        ? '🔍 ابحث باسم الملف أو اسم المستخدم أو البريد...'
                        : '🔍 Search file name, user, or email...'
                    }
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    style={{ maxWidth: '280px', fontSize: '12px', padding: '6px 10px' }}
                  />
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: '12px',
                      textAlign: isAr ? 'right' : 'left',
                    }}
                  >
                    <thead>
                      <tr style={{ borderBottom: '1px solid #26263a', color: '#9494aa' }}>
                        <th style={{ padding: '10px 8px' }}>{isAr ? 'اسم الملف المرفوع' : 'File Name'}</th>
                        <th style={{ padding: '10px 8px' }}>{isAr ? 'اسم المستخدم والحساب' : 'User Account'}</th>
                        <th style={{ padding: '10px 8px' }}>{isAr ? 'الصيغة والحجم' : 'Format & Size'}</th>
                        <th style={{ padding: '10px 8px' }}>{isAr ? 'تاريخ وساعة الرفع' : 'Timestamp'}</th>
                        <th style={{ padding: '10px 8px' }}>{isAr ? 'إجراء' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLogs.length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ padding: '24px', textAlign: 'center', color: '#8e8ea6' }}>
                            {isAr ? 'لا يوجد عناصر في سجل النشاط حالياً.' : 'No activity log entries found.'}
                          </td>
                        </tr>
                      ) : (
                        filteredLogs.map((log: any) => (
                          <tr key={log.id} style={{ borderBottom: '1px solid #1d1d2b' }}>
                            <td style={{ padding: '10px 8px', fontWeight: 700, color: '#fff' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontSize: '16px' }}>📄</span>
                                <span style={{ wordBreak: 'break-all' }}>{log.fileName}</span>
                              </div>
                            </td>
                            <td style={{ padding: '10px 8px' }}>
                              <div style={{ fontWeight: 700, color: '#c7d2fe' }}>{log.userName}</div>
                              <div style={{ fontSize: '11px', color: '#94a3b8' }}>{log.userEmail}</div>
                            </td>
                            <td style={{ padding: '10px 8px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span
                                  style={{
                                    background: 'rgba(124, 92, 255, 0.2)',
                                    border: '1px solid #7c5cff',
                                    color: '#c4b5fd',
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    fontWeight: 800,
                                    fontSize: '11px',
                                  }}
                                >
                                  {log.format}
                                </span>
                                <span style={{ color: '#94a3b8', fontSize: '11px' }}>{log.fileSize || '—'}</span>
                              </div>
                            </td>
                            <td style={{ padding: '10px 8px', color: '#cbd5e1' }}>
                              <div>{new Date(log.createdAt).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}</div>
                              <div style={{ fontSize: '10px', color: '#64748b' }}>
                                {new Date(log.createdAt).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </div>
                            </td>
                            <td style={{ padding: '10px 8px' }}>
                              <button
                                type="button"
                                onClick={() => handleDeleteLogEntry(log.id)}
                                style={{
                                  padding: '5px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid #dc2626',
                                  background: 'rgba(220, 38, 38, 0.18)',
                                  color: '#f87171',
                                  cursor: 'pointer',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                }}
                                title={isAr ? 'حذف من قاعدة البيانات والسجل' : 'Delete log entry'}
                              >
                                🗑️ {isAr ? 'حذف' : 'Delete'}
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
  );
}
