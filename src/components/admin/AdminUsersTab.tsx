import {
  ProPlanDurationKey,
  canAccessAdminDashboard,
  canDeleteUserAccount,
  canUserCaptureScreen,
  getEffectiveAdminPermissions,
  hasAdminPermission,
  isSuperAdminUser,
  getUserProSubscriptionInfo,
  canBanUserAccount,
  getEffectiveUserNetworkId,
  isNetworkIdBanned,
  isUserAccountBanned,
} from '../../utils/platformStore';


export interface AdminUsersTabProps {
  ctx: Record<string, any>;
}

export function AdminUsersTab({ ctx }: AdminUsersTabProps) {
  const {
    onPreviewBanScreen,
    allBannedNetworkIds,
    bannedUsersCount,
    bannedUsersList,
    currentUser,
    customBanReasonInput,
    customBanTargetInput,
    filteredUsers,
    freeUsersCount,
    handleAddUser,
    handleDeleteUser,
    handleManualFirewallBan,
    handleQuickRevokeModerator,
    handleRefreshUsersFromFirebase,
    handleSelectUserForPermissions,
    handleSetUserProPlan,
    handleToggleAccountBan,
    handleToggleNetworkBan,
    handleToggleUserPro,
    handleToggleUserScreenCapture,
    handleUnbanNetworkIdFromFirewall,
    isAr,
    isRecentUser,
    isRefreshingUsers,
    newUserAllowScreenCapture,
    newUserEmail,
    newUserName,
    newUserPhone,
    newUserPlanChoice,
    normalizedPlans,
    proUsersCount,
    recentUsers,
    screenCaptureAllowedCount,
    setCustomBanReasonInput,
    setCustomBanTargetInput,
    setNewUserAllowScreenCapture,
    setNewUserEmail,
    setNewUserName,
    setNewUserPhone,
    setNewUserPlanChoice,
    setUserFilterRole,
    setUserSearch,
    settings,
    sortedUsers,
    userFilterRole,
    userSearch,
    users,
  } = ctx;

  return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Recent Registrations Live Activity Card */}
              {recentUsers.length > 0 && (
                <div
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(16, 185, 129, 0.15) 0%, rgba(59, 130, 246, 0.12) 100%)',
                    border: '1px solid rgba(16, 185, 129, 0.45)',
                    borderRadius: '14px',
                    padding: '14px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span style={{ fontSize: '24px' }}>🔔</span>
                    <div>
                      <div
                        style={{
                          fontWeight: 800,
                          fontSize: '13.5px',
                          color: '#6ee7b7',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                        }}
                      >
                        <span>
                          {isAr
                            ? `تم تسجيل مستخدم جديد مؤخراً (${recentUsers.length} حساب جديد)!`
                            : `New User Registered Recently (${recentUsers.length} new account${recentUsers.length > 1 ? 's' : ''})!`}
                        </span>
                        <span
                          style={{
                            background: '#10b981',
                            color: '#022c22',
                            padding: '2px 8px',
                            borderRadius: '99px',
                            fontSize: '10.5px',
                            fontWeight: 800,
                          }}
                        >
                          {isAr ? 'حساب جديد' : 'NEW'}
                        </span>
                      </div>
                      <div style={{ fontSize: '12px', color: '#cbd5e1', marginTop: '3px' }}>
                        {isAr
                          ? `أحدث تسجيل: ${recentUsers[0].email} — ${new Date(recentUsers[0].createdAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })}`
                          : `Latest: ${recentUsers[0].email} — ${new Date(recentUsers[0].createdAt).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' })}`}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => handleToggleUserPro(recentUsers[0].id)}
                      style={{
                        padding: '7px 14px',
                        borderRadius: '9px',
                        background: recentUsers[0].isPro
                          ? 'rgba(239, 68, 68, 0.2)'
                          : 'linear-gradient(135deg, #f59e0b, #d97706)',
                        border: '1px solid rgba(245, 158, 11, 0.6)',
                        color: '#fff',
                        fontWeight: 800,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      {recentUsers[0].isPro
                        ? isAr
                          ? 'إلغاء برو لأحدث مستخدم'
                          : 'Revoke Pro'
                        : isAr
                          ? '👑 تفعيل باقة برو للمستخدم الجديد فوراً'
                          : '👑 Activate Pro for New User'}
                    </button>
                  </div>
                </div>
              )}

              {/* Executive KPI Summary Strip (Interactive Click-to-Filter) */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
                  gap: '12px',
                }}
              >
                <div
                  onClick={() => setUserFilterRole('all')}
                  style={{
                    background:
                      userFilterRole === 'all'
                        ? 'linear-gradient(180deg, rgba(124, 92, 255, 0.18), #141625)'
                        : '#121422',
                    border:
                      userFilterRole === 'all'
                        ? '1px solid #7c5cff'
                        : '1px solid rgba(255,255,255,0.08)',
                    borderTop: '3px solid #7c5cff',
                    borderRadius: '12px',
                    padding: '14px 16px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ fontSize: '11.5px', color: '#94a3b8', fontWeight: 700 }}>
                    {isAr ? '👥 إجمالي الحسابات المسجلة' : '👥 Total Registered Accounts'}
                  </div>
                  <div style={{ fontSize: '26px', fontWeight: 900, marginTop: '6px', color: '#fff' }}>
                    {sortedUsers.length}
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#a5b4fc', marginTop: '4px', fontWeight: 600 }}>
                    {isAr ? 'اضغط لعرض جميع الحسابات' : 'Click to view all accounts'}
                  </div>
                </div>

                <div
                  onClick={() => setUserFilterRole('pro')}
                  style={{
                    background:
                      userFilterRole === 'pro'
                        ? 'linear-gradient(180deg, rgba(245, 158, 11, 0.2), #141625)'
                        : 'rgba(245, 158, 11, 0.07)',
                    border:
                      userFilterRole === 'pro'
                        ? '1px solid #f59e0b'
                        : '1px solid rgba(245, 158, 11, 0.3)',
                    borderTop: '3px solid #f59e0b',
                    borderRadius: '12px',
                    padding: '14px 16px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ fontSize: '11.5px', color: '#fcd34d', fontWeight: 700 }}>
                    {isAr ? '👑 المشتركون في باقة برو' : '👑 Active Pro Subscribers'}
                  </div>
                  <div style={{ fontSize: '26px', fontWeight: 900, marginTop: '6px', color: '#fbbf24' }}>
                    {proUsersCount}
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#fde68a', marginTop: '4px', fontWeight: 600 }}>
                    {isAr ? 'حسابات برو النشطة حالياً' : 'Active paid subscriptions'}
                  </div>
                </div>

                <div
                  onClick={() => setUserFilterRole('free')}
                  style={{
                    background:
                      userFilterRole === 'free'
                        ? 'linear-gradient(180deg, rgba(148, 163, 184, 0.2), #141625)'
                        : '#121422',
                    border:
                      userFilterRole === 'free'
                        ? '1px solid #94a3b8'
                        : '1px solid rgba(255,255,255,0.08)',
                    borderTop: '3px solid #64748b',
                    borderRadius: '12px',
                    padding: '14px 16px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ fontSize: '11.5px', color: '#cbd5e1', fontWeight: 700 }}>
                    {isAr ? '👤 الحسابات المجانية' : '👤 Free Accounts'}
                  </div>
                  <div style={{ fontSize: '26px', fontWeight: 900, marginTop: '6px', color: '#e2e8f0' }}>
                    {freeUsersCount}
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#94a3b8', marginTop: '4px', fontWeight: 600 }}>
                    {isAr ? 'حسابات بدون اشتراك برو' : 'Standard free accounts'}
                  </div>
                </div>

                <div
                  onClick={() => setUserFilterRole('screen_capture')}
                  style={{
                    background:
                      userFilterRole === 'screen_capture'
                        ? 'linear-gradient(180deg, rgba(6, 182, 212, 0.22), #141625)'
                        : 'rgba(6, 182, 212, 0.08)',
                    border:
                      userFilterRole === 'screen_capture'
                        ? '1px solid #06b6d4'
                        : '1px solid rgba(6, 182, 212, 0.32)',
                    borderTop: '3px solid #06b6d4',
                    borderRadius: '12px',
                    padding: '14px 16px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ fontSize: '11.5px', color: '#67e8f9', fontWeight: 700 }}>
                    {isAr ? '📸 مصرح بتصوير الشاشة' : '📸 Screen Capture Allowed'}
                  </div>
                  <div style={{ fontSize: '26px', fontWeight: 900, marginTop: '6px', color: '#22d3ee' }}>
                    {screenCaptureAllowedCount}
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#a5f3fc', marginTop: '4px', fontWeight: 600 }}>
                    {isAr ? 'مسموح بالسيلفي والفيديو' : 'Authorized for recording'}
                  </div>
                </div>

                <div
                  id="kpiBannedAccountsCard"
                  onClick={() => setUserFilterRole('banned')}
                  style={{
                    background:
                      userFilterRole === 'banned'
                        ? 'linear-gradient(180deg, rgba(239, 68, 68, 0.26), #1a1118)'
                        : 'rgba(239, 68, 68, 0.09)',
                    border:
                      userFilterRole === 'banned'
                        ? '1px solid #ef4444'
                        : '1px solid rgba(239, 68, 68, 0.38)',
                    borderTop: '3px solid #ef4444',
                    borderRadius: '12px',
                    padding: '14px 16px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ fontSize: '11.5px', color: '#fca5a5', fontWeight: 800 }}>
                    {isAr ? '🚫🌐 المحظورون (حساب / شبكة)' : '🚫🌐 Banned (Account / Network)'}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      gap: '8px',
                      marginTop: '6px',
                    }}
                  >
                    <span style={{ fontSize: '26px', fontWeight: 900, color: '#f87171' }}>
                      {bannedUsersCount}
                    </span>
                    <span style={{ fontSize: '11px', color: '#fecaca', fontWeight: 700 }}>
                      {isAr
                        ? `حساب • ${allBannedNetworkIds.length} شبكة`
                        : `acc • ${allBannedNetworkIds.length} net`}
                    </span>
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#fca5a5', marginTop: '4px', fontWeight: 600 }}>
                    {isAr ? 'ممنوعون من دخول المنصة نهائياً' : 'Permanently blocked from platform'}
                  </div>
                </div>
              </div>

              {/* Network & Account Security Firewall Bar (حظر شبكة وحظر حساب نهائي) */}
              <div
                id="networkAndAccountBanFirewallPanel"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(220, 38, 38, 0.12) 0%, rgba(18, 20, 34, 0.96) 60%, rgba(124, 92, 255, 0.1) 100%)',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  borderRadius: '14px',
                  padding: '16px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '10px',
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 800,
                        color: '#fca5a5',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <span>🌐🚫</span>
                      <span>
                        {isAr
                          ? 'جدار الحماية الفوري: حظر شبكة (IP / الجهاز) وحظر حساب نهائياً من دخول المنصة'
                          : 'Platform Security Firewall: Permanent Network (IP/Device) & Account Ban'}
                      </span>
                    </div>
                    <p style={{ margin: '3px 0 0', fontSize: '11.5px', color: '#cbd5e1' }}>
                      {isAr
                        ? 'عند تفعيل "حظر حساب" يتم طرد المستخدم ومنعه من تسجيل الدخول. وعند تفعيل "حظر شبكة" يُمنع المستخدم وجهازه وشبكته من فتح المنصة أو تصفحها نهائياً حتى كزائر.'
                        : 'Account Ban revokes login & sessions immediately. Network Ban blocks the user device & network from opening the platform entirely.'}
                    </p>
                  </div>

                  {onPreviewBanScreen && (
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        id="previewNetworkBanScreenBtn"
                        onClick={() => onPreviewBanScreen('network')}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '8px',
                          border: '1px solid rgba(239, 68, 68, 0.55)',
                          background: 'rgba(239, 68, 68, 0.16)',
                          color: '#fecaca',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                        title={
                          isAr
                            ? 'معاينة شاشة الإغلاق الكامل التي تظهر للمستخدم عند حظر شبكته أو حسابه'
                            : 'Preview the full-screen platform lockdown shown to banned users'
                        }
                      >
                        👁️ {isAr ? 'معاينة شاشة الحظر النهائي' : 'Preview Lockdown Screen'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Manual Network ID / Email Quick Ban Form */}
                <form
                  onSubmit={handleManualFirewallBan}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px',
                    alignItems: 'center',
                  }}
                >
                  <input
                    type="text"
                    id="manualFirewallBanInput"
                    placeholder={
                      isAr
                        ? 'أدخل معرف الشبكة (مثال: NET-4A8F-19C2) أو البريد الإلكتروني لحظره فوراً...'
                        : 'Enter Network ID (e.g. NET-4A8F-19C2) or Email to ban immediately...'
                    }
                    value={customBanTargetInput}
                    onChange={(e) => setCustomBanTargetInput(e.target.value)}
                    style={{
                      flex: '1 1 260px',
                      background: '#0b0c14',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      borderRadius: '8px',
                      padding: '8px 12px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                  <input
                    type="text"
                    id="manualFirewallBanReasonInput"
                    placeholder={
                      isAr
                        ? 'سبب الحظر (اختياري — يظهر للمستخدم المحظور)...'
                        : 'Ban reason (optional — shown on block screen)...'
                    }
                    value={customBanReasonInput}
                    onChange={(e) => setCustomBanReasonInput(e.target.value)}
                    style={{
                      flex: '1 1 220px',
                      background: '#0b0c14',
                      border: '1px solid #28283e',
                      borderRadius: '8px',
                      padding: '8px 12px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                  <button
                    type="submit"
                    id="manualFirewallBanSubmitBtn"
                    style={{
                      padding: '8px 16px',
                      borderRadius: '8px',
                      border: '1px solid #ef4444',
                      background: 'linear-gradient(135deg, #dc2626, #991b1b)',
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: '12px',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      boxShadow: '0 4px 12px rgba(220, 38, 38, 0.35)',
                    }}
                  >
                    🌐🚫 {isAr ? 'حظر الشبكة / الحساب فوراً' : 'Ban Network / Account Now'}
                  </button>
                </form>

                {/* Active Banned Networks & Accounts Chips */}
                {(allBannedNetworkIds.length > 0 || bannedUsersList.length > 0) && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '8px',
                      alignItems: 'center',
                      paddingTop: '6px',
                      borderTop: '1px solid rgba(239, 68, 68, 0.2)',
                    }}
                  >
                    <span style={{ fontSize: '11px', fontWeight: 800, color: '#fca5a5' }}>
                      {isAr ? '🔒 الشبكات والحسابات المحظورة حالياً:' : '🔒 Currently Banned Networks & Accounts:'}
                    </span>
                    {allBannedNetworkIds.map((netId: any) => (
                      <span
                        key={netId}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          background: 'rgba(220, 38, 38, 0.22)',
                          border: '1px solid #ef4444',
                          color: '#fecaca',
                          padding: '3px 10px',
                          borderRadius: '99px',
                          fontSize: '11px',
                          fontWeight: 800,
                        }}
                      >
                        <span>🌐 {netId}</span>
                        <button
                          type="button"
                          onClick={() => handleUnbanNetworkIdFromFirewall(netId)}
                          style={{
                            border: 0,
                            background: 'rgba(0,0,0,0.35)',
                            color: '#6ee7b7',
                            borderRadius: '99px',
                            padding: '1px 6px',
                            fontSize: '10px',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                          title={isAr ? 'فك حظر هذه الشبكة' : 'Unban this network'}
                        >
                          {isAr ? 'فك الحظر ✓' : 'Unban ✓'}
                        </button>
                      </span>
                    ))}
                    {bannedUsersList.map((bu: any) => (
                      <span
                        key={bu.id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          background: 'rgba(249, 115, 22, 0.2)',
                          border: '1px solid #f97316',
                          color: '#fed7aa',
                          padding: '3px 10px',
                          borderRadius: '99px',
                          fontSize: '11px',
                          fontWeight: 800,
                        }}
                      >
                        <span>
                          {bu.networkBanned ? '🌐🚫' : '🚫'} {bu.name} ({bu.email})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleAccountBan(bu.id)}
                          style={{
                            border: 0,
                            background: 'rgba(0,0,0,0.35)',
                            color: '#6ee7b7',
                            borderRadius: '99px',
                            padding: '1px 6px',
                            fontSize: '10px',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          {isAr ? 'فك الحظر ✓' : 'Unban ✓'}
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Add New Account Form */}
              <form
                onSubmit={handleAddUser}
                style={{
                  background: '#121422',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '14px',
                  padding: '16px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '10px',
                  alignItems: 'flex-end',
                }}
              >
                <div style={{ width: '100%', fontWeight: 800, fontSize: '13px', color: '#c4b5fd' }}>
                  {isAr ? '➕ إضافة أو تفعيل حساب مستخدم جديد يدوياً:' : '➕ Add & Activate User Account:'}
                </div>
                <div style={{ flex: '1 1 160px' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
                    {isAr ? 'اسم المستخدم' : 'Full Name'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={isAr ? 'مثال: محمد أحمد' : 'e.g. John Doe'}
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                  />
                </div>
                <div style={{ flex: '1 1 180px' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
                    {isAr ? 'البريد الإلكتروني' : 'Email'}
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="user@example.com"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                  />
                </div>
                <div style={{ flex: '1 1 140px' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
                    {isAr ? 'رقم الهاتف / واتساب' : 'Phone / WhatsApp'}
                  </label>
                  <input
                    type="text"
                    placeholder="2010..."
                    value={newUserPhone}
                    onChange={(e) => setNewUserPhone(e.target.value)}
                  />
                </div>
                <div style={{ flex: '0 0 175px' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
                    {isAr ? 'الباقة والمدة' : 'Subscription Plan'}
                  </label>
                  <select
                    value={newUserPlanChoice}
                    onChange={(e) => setNewUserPlanChoice(e.target.value as 'free' | ProPlanDurationKey)}
                  >
                    {normalizedPlans.map((p: any) => (
                      <option key={p.id} value={p.id}>
                        👑 {isAr ? p.nameAr : p.nameEn} ({p.price} {settings.proCurrency})
                      </option>
                    ))}
                    <option value="free">{isAr ? '👤 مجاني (Free)' : '👤 Free'}</option>
                  </select>
                </div>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '7px 12px',
                    borderRadius: '8px',
                    border: newUserAllowScreenCapture
                      ? '1px solid #06b6d4'
                      : '1px solid #2e2e46',
                    background: newUserAllowScreenCapture
                      ? 'rgba(6, 182, 212, 0.16)'
                      : '#0b0c14',
                    color: newUserAllowScreenCapture ? '#67e8f9' : '#cbd5e1',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={newUserAllowScreenCapture}
                    onChange={(e) => setNewUserAllowScreenCapture(e.target.checked)}
                    style={{ width: '15px', height: '15px', accentColor: '#06b6d4' }}
                  />
                  <span>
                    📸 {isAr ? 'السماح بتصوير الشاشة والفيديو' : 'Allow Screen Capture & Video'}
                  </span>
                </label>
                <button
                  type="submit"
                  style={{
                    padding: '8px 18px',
                    borderRadius: '8px',
                    background: 'linear-gradient(135deg, #7c5cff, #5a2fd0)',
                    border: 0,
                    color: '#fff',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {isAr ? 'إضافة الحساب' : 'Add Account'}
                </button>
              </form>

              {/* Search & Accounts Table */}
              <div
                style={{
                  background: '#121422',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '14px',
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <b style={{ fontSize: '15px', color: '#fff' }}>
                      {isAr
                        ? `قائمة الحسابات المسجلة وإدارة الحظر (${filteredUsers.length})`
                        : `Registered Accounts & Ban Management (${filteredUsers.length})`}
                    </b>
                    <button
                      type="button"
                      onClick={handleRefreshUsersFromFirebase}
                      disabled={isRefreshingUsers}
                      style={{
                        padding: '5px 11px',
                        borderRadius: '7px',
                        background: 'rgba(59, 130, 246, 0.15)',
                        border: '1px solid rgba(59, 130, 246, 0.4)',
                        color: '#93c5fd',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                      title={isAr ? 'تحديث ومزامنة الحسابات مباشرة من Firebase' : 'Refresh users directly from Firebase'}
                    >
                      <span>🔄</span>
                      <span>
                        {isRefreshingUsers
                          ? isAr
                            ? 'جاري التحديث...'
                            : 'Refreshing...'
                          : isAr
                            ? 'تحديث من Firebase'
                            : 'Sync Firebase'}
                      </span>
                    </button>
                  </div>

                  {/* Filter Tabs by Account Type */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    {(
                      [
                        { id: 'all', label: isAr ? 'الكل' : 'All' },
                        { id: 'admin', label: isAr ? '👑 المديرين' : '👑 Admins' },
                        { id: 'pro', label: isAr ? '⚡ مشترك برو' : '⚡ Pro Users' },
                        { id: 'free', label: isAr ? '👤 مجاني' : '👤 Free Users' },
                        {
                          id: 'screen_capture',
                          label: isAr ? '📸 مصرح بالتصوير' : '📸 Screen Capture',
                        },
                        {
                          id: 'banned',
                          label: isAr
                            ? `🚫 المحظورون (${bannedUsersCount})`
                            : `🚫 Banned (${bannedUsersCount})`,
                        },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        id={`userFilterTab_${f.id}`}
                        onClick={() => setUserFilterRole(f.id)}
                        style={{
                          padding: '5px 11px',
                          borderRadius: '8px',
                          border:
                            userFilterRole === f.id
                              ? f.id === 'banned'
                                ? '1px solid #ef4444'
                                : '1px solid #7c5cff'
                              : '1px solid #28283d',
                          background:
                            userFilterRole === f.id
                              ? f.id === 'banned'
                                ? 'rgba(239, 68, 68, 0.25)'
                                : 'rgba(124, 92, 255, 0.25)'
                              : '#0b0c14',
                          color:
                            userFilterRole === f.id
                              ? '#fff'
                              : f.id === 'banned'
                                ? '#fca5a5'
                                : '#a0a0b8',
                          fontSize: '11px',
                          fontWeight: userFilterRole === f.id ? 800 : 600,
                          cursor: 'pointer',
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    placeholder={
                      isAr
                        ? '🔍 ابحث بالاسم، البريد، الرقم، أو معرف الشبكة...'
                        : '🔍 Search by name, email, phone, or Network ID...'
                    }
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    style={{ maxWidth: '280px', fontSize: '12px', padding: '7px 11px' }}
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
                      <tr
                        style={{
                          borderBottom: '1px solid rgba(255,255,255,0.1)',
                          color: '#94a3b8',
                          background: 'rgba(11, 12, 20, 0.6)',
                        }}
                      >
                        <th style={{ padding: '11px 10px' }}>{isAr ? 'المستخدم' : 'User'}</th>
                        <th style={{ padding: '11px 10px' }}>
                          {isAr ? 'نوع الحساب / الحالة' : 'Role & Status'}
                        </th>
                        <th style={{ padding: '11px 10px' }}>
                          {isAr ? 'معرف الشبكة وحالة الحظر' : 'Network ID & Ban Status'}
                        </th>
                        <th style={{ padding: '11px 10px' }}>
                          {isAr ? 'البريد والهاتف' : 'Email & Phone'}
                        </th>
                        <th style={{ padding: '11px 10px' }}>{isAr ? 'تاريخ التسجيل' : 'Created'}</th>
                        <th style={{ padding: '11px 10px' }}>
                          {isAr
                            ? 'تفعيل برو / حظر حساب وشبكة / إجراءات'
                            : 'Pro / Account & Network Ban / Actions'}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ padding: '28px', textAlign: 'center', color: '#8e8ea6' }}>
                            {isAr ? 'لا يوجد حسابات مطابقة للبحث أو التصفية.' : 'No users match your criteria.'}
                          </td>
                        </tr>
                      ) : (
                        filteredUsers.map((u: any) => {
                          const isSuper = isSuperAdminUser(u);
                          const isAdminRole = canAccessAdminDashboard(u);
                          const isRecent = isRecentUser(u) && !isAdminRole;
                          const userPerms = getEffectiveAdminPermissions(u);
                          const userNetId = getEffectiveUserNetworkId(u);
                          const isAccBanned = isUserAccountBanned(u, settings);
                          const isNetBanned =
                            !isSuper &&
                            (Boolean(u.networkBanned) ||
                              isNetworkIdBanned(userNetId, settings, users));
                          const canBanThisUser = canBanUserAccount(currentUser, u);

                          return (
                            <tr
                              key={u.id}
                              id={`userRow_${u.id}`}
                              style={{
                                borderBottom: '1px solid rgba(255,255,255,0.06)',
                                background: isNetBanned
                                  ? 'rgba(220, 38, 38, 0.11)'
                                  : isAccBanned
                                    ? 'rgba(249, 115, 22, 0.09)'
                                    : isRecent
                                      ? 'rgba(16, 185, 129, 0.05)'
                                      : 'transparent',
                              }}
                            >
                              <td style={{ padding: '11px 10px', fontWeight: 600, color: '#fff' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                                  <div
                                    style={{
                                      width: '32px',
                                      height: '32px',
                                      borderRadius: '10px',
                                      background: isSuper
                                        ? 'linear-gradient(135deg, #6366f1, #a855f7)'
                                        : isNetBanned || isAccBanned
                                          ? 'linear-gradient(135deg, #dc2626, #991b1b)'
                                          : isAdminRole
                                            ? 'linear-gradient(135deg, #10b981, #059669)'
                                            : u.isPro
                                              ? 'linear-gradient(135deg, #f59e0b, #d97706)'
                                              : '#222234',
                                      display: 'grid',
                                      placeItems: 'center',
                                      fontSize: '14px',
                                      color: '#fff',
                                      fontWeight: 800,
                                      flexShrink: 0,
                                    }}
                                  >
                                    {isSuper
                                      ? '👑'
                                      : isNetBanned
                                        ? '🌐'
                                        : isAccBanned
                                          ? '🚫'
                                          : isAdminRole
                                            ? '🛡️'
                                            : u.isPro
                                              ? '⚡'
                                              : '👤'}
                                  </div>
                                  <div>
                                    <div
                                      style={{
                                        color: isNetBanned || isAccBanned ? '#fca5a5' : '#fff',
                                        fontWeight: 800,
                                        textDecoration:
                                          isNetBanned || isAccBanned ? 'line-through' : 'none',
                                      }}
                                    >
                                      {u.name}
                                    </div>
                                    {isRecent && !isAccBanned && (
                                      <span
                                        style={{
                                          background: '#10b981',
                                          color: '#022c22',
                                          padding: '1px 6px',
                                          borderRadius: '4px',
                                          fontSize: '10px',
                                          fontWeight: 800,
                                          display: 'inline-block',
                                          marginTop: '2px',
                                        }}
                                      >
                                        🌟 {isAr ? 'حساب جديد' : 'NEW'}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>

                              <td style={{ padding: '11px 10px' }}>
                                {isSuper ? (
                                  <span
                                    style={{
                                      background:
                                        'linear-gradient(135deg, rgba(99, 102, 241, 0.25), rgba(168, 85, 247, 0.25))',
                                      border: '1px solid #818cf8',
                                      color: '#c7d2fe',
                                      padding: '3px 10px',
                                      borderRadius: '99px',
                                      fontWeight: 800,
                                      fontSize: '11px',
                                      display: 'inline-block',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    👑 {isAr ? 'المدير العام (Super Admin)' : 'Super Admin'}
                                  </span>
                                ) : isNetBanned ? (
                                  <span
                                    style={{
                                      background: 'rgba(220, 38, 38, 0.25)',
                                      border: '1px solid #ef4444',
                                      color: '#fecaca',
                                      padding: '3px 10px',
                                      borderRadius: '99px',
                                      fontWeight: 800,
                                      fontSize: '11px',
                                      display: 'inline-block',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    🌐🚫 {isAr ? 'محظور شبكة وحساب نهائياً' : 'Network & Account Banned'}
                                  </span>
                                ) : isAccBanned ? (
                                  <span
                                    style={{
                                      background: 'rgba(249, 115, 22, 0.22)',
                                      border: '1px solid #f97316',
                                      color: '#fed7aa',
                                      padding: '3px 10px',
                                      borderRadius: '99px',
                                      fontWeight: 800,
                                      fontSize: '11px',
                                      display: 'inline-block',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    🚫 {isAr ? 'حساب محظور من الدخول' : 'Account Banned'}
                                  </span>
                                ) : isAdminRole ? (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    <span
                                      style={{
                                        background:
                                          'linear-gradient(135deg, rgba(16, 185, 129, 0.22), rgba(5, 150, 105, 0.22))',
                                        border: '1px solid #10b981',
                                        color: '#a7f3d0',
                                        padding: '3px 10px',
                                        borderRadius: '99px',
                                        fontWeight: 800,
                                        fontSize: '11px',
                                        display: 'inline-block',
                                        whiteSpace: 'nowrap',
                                        width: 'fit-content',
                                      }}
                                    >
                                      🛡️ {u.adminBadgeTitle || (isAr ? 'مشرف معتمد (Admin)' : 'Moderator')} ({userPerms.length})
                                    </span>
                                  </div>
                                ) : u.isPro ? (
                                  (() => {
                                    const subInfo = getUserProSubscriptionInfo(u, settings);
                                    return (
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        <span
                                          style={{
                                            background:
                                              'linear-gradient(135deg, rgba(245, 158, 11, 0.22), rgba(217, 119, 6, 0.22))',
                                            border: '1px solid #f59e0b',
                                            color: '#fef08a',
                                            padding: '3px 10px',
                                            borderRadius: '99px',
                                            fontWeight: 800,
                                            fontSize: '11px',
                                            display: 'inline-block',
                                            whiteSpace: 'nowrap',
                                            width: 'fit-content',
                                          }}
                                        >
                                          ⚡ {isAr ? 'مشترك باقة برو' : 'Active PRO'}
                                          {u.proPlanName
                                            ? ` (${u.proPlanName})`
                                            : ` (${isAr ? subInfo.planNameAr : subInfo.planNameEn})`}
                                        </span>
                                        {subInfo.expiresAtIso && (
                                          <span style={{ fontSize: '10px', color: '#fde047', fontWeight: 700 }}>
                                            ⏳{' '}
                                            {isAr
                                              ? `متبقي ${subInfo.remainingDays} يوم و ${subInfo.remainingHours} س`
                                              : `${subInfo.remainingDays}d ${subInfo.remainingHours}h left`}{' '}
                                            •{' '}
                                            <span style={{ color: '#94a3b8', fontWeight: 500 }}>
                                              {isAr ? 'ينتهي:' : 'Ends:'}{' '}
                                              {new Date(subInfo.expiresAtIso).toLocaleDateString(
                                                isAr ? 'ar-EG' : 'en-US'
                                              )}
                                            </span>
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })()
                                ) : (
                                  <span
                                    style={{
                                      background: 'rgba(100, 116, 139, 0.2)',
                                      border: '1px solid #475569',
                                      color: '#cbd5e1',
                                      padding: '3px 10px',
                                      borderRadius: '99px',
                                      fontWeight: 600,
                                      fontSize: '11px',
                                      display: 'inline-block',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    👤 {isAr ? 'مستخدم مجاني (Free)' : 'Free User'}
                                  </span>
                                )}
                                {canUserCaptureScreen(u) && !isAccBanned && (
                                  <div style={{ marginTop: '4px' }}>
                                    <span
                                      id={`screenCaptureBadge_${u.id}`}
                                      style={{
                                        background: 'rgba(6, 182, 212, 0.18)',
                                        border: '1px solid #06b6d4',
                                        color: '#67e8f9',
                                        padding: '2px 9px',
                                        borderRadius: '99px',
                                        fontWeight: 800,
                                        fontSize: '10.5px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      📸{' '}
                                      {isAr
                                        ? 'مصرح بتصوير الشاشة والفيديو'
                                        : 'Screen Capture Allowed'}
                                    </span>
                                  </div>
                                )}
                              </td>

                              {/* Network ID & Ban Status Column */}
                              <td style={{ padding: '11px 10px' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  <span
                                    id={`userNetworkBadge_${u.id}`}
                                    style={{
                                      fontFamily: 'monospace',
                                      fontSize: '11px',
                                      fontWeight: 800,
                                      padding: '2px 8px',
                                      borderRadius: '6px',
                                      background: isNetBanned
                                        ? 'rgba(220, 38, 38, 0.25)'
                                        : 'rgba(15, 23, 42, 0.85)',
                                      border: isNetBanned
                                        ? '1px solid #ef4444'
                                        : '1px solid rgba(148, 163, 184, 0.25)',
                                      color: isNetBanned ? '#fca5a5' : '#93c5fd',
                                      width: 'fit-content',
                                      whiteSpace: 'nowrap',
                                    }}
                                    title={
                                      isAr
                                        ? 'معرف الشبكة والبصمة الرقمية لجهاز المستخدم'
                                        : 'User Network & Device Fingerprint ID'
                                    }
                                  >
                                    🌐 {userNetId}
                                  </span>

                                  <span
                                    id={`userBanStatusBadge_${u.id}`}
                                    style={{
                                      fontSize: '10.5px',
                                      fontWeight: 800,
                                      color: isNetBanned
                                        ? '#f87171'
                                        : isAccBanned
                                          ? '#fb923c'
                                          : '#34d399',
                                    }}
                                  >
                                    {isNetBanned
                                      ? isAr
                                        ? '⛔ شبكة وحساب محظور نهائياً'
                                        : '⛔ Network & Account Blocked'
                                      : isAccBanned
                                        ? isAr
                                          ? '🚫 الحساب محظور من الدخول'
                                          : '🚫 Account Login Blocked'
                                        : isAr
                                          ? '✅ مسموح بالدخول'
                                          : '✅ Access Allowed'}
                                  </span>
                                </div>
                              </td>

                              {/* Email & Phone Column */}
                              <td style={{ padding: '11px 10px', color: '#cbd5e1' }}>
                                <div style={{ fontWeight: 600 }}>{u.email}</div>
                                <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
                                  {u.phone || '—'}
                                </div>
                              </td>

                              <td style={{ padding: '11px 10px', color: '#94a3b8' }}>
                                <div>
                                  {new Date(u.createdAt).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}
                                </div>
                                <div style={{ fontSize: '10px', color: '#64748b' }}>
                                  {new Date(u.createdAt).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </div>
                              </td>

                              <td style={{ padding: '11px 10px' }}>
                                <div
                                  style={{
                                    display: 'flex',
                                    gap: '6px',
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                  }}
                                >
                                  {/* Account Ban & Network Ban Controls (حظر حساب + حظر شبكة) */}
                                  {canBanThisUser && (
                                    <>
                                      <button
                                        type="button"
                                        id={`toggleAccountBanBtn_${u.id}`}
                                        onClick={() => handleToggleAccountBan(u.id)}
                                        style={{
                                          padding: '6px 10px',
                                          borderRadius: '8px',
                                          border: isAccBanned
                                            ? '1px solid #10b981'
                                            : '1px solid #f97316',
                                          background: isAccBanned
                                            ? 'rgba(16, 185, 129, 0.18)'
                                            : 'rgba(249, 115, 22, 0.18)',
                                          color: isAccBanned ? '#6ee7b7' : '#fed7aa',
                                          fontWeight: 800,
                                          cursor: 'pointer',
                                          fontSize: '11px',
                                          whiteSpace: 'nowrap',
                                        }}
                                        title={
                                          isAr
                                            ? 'حظر الحساب نهائياً من تسجيل الدخول أو استخدام المنصة (أو فك الحظر)'
                                            : 'Ban or unban this user account from logging into the platform'
                                        }
                                      >
                                        {isAccBanned
                                          ? isAr
                                            ? '✅ فك حظر الحساب'
                                            : '✅ Unban Account'
                                          : isAr
                                            ? '🚫 حظر حساب'
                                            : '🚫 Ban Account'}
                                      </button>

                                      <button
                                        type="button"
                                        id={`toggleNetworkBanBtn_${u.id}`}
                                        onClick={() => handleToggleNetworkBan(u.id)}
                                        style={{
                                          padding: '6px 10px',
                                          borderRadius: '8px',
                                          border: isNetBanned
                                            ? '1px solid #10b981'
                                            : '1px solid #ef4444',
                                          background: isNetBanned
                                            ? 'rgba(16, 185, 129, 0.2)'
                                            : 'linear-gradient(135deg, rgba(220, 38, 38, 0.32), rgba(153, 27, 27, 0.35))',
                                          color: isNetBanned ? '#6ee7b7' : '#fecaca',
                                          fontWeight: 800,
                                          cursor: 'pointer',
                                          fontSize: '11px',
                                          whiteSpace: 'nowrap',
                                          boxShadow: isNetBanned
                                            ? 'none'
                                            : '0 2px 10px rgba(220, 38, 38, 0.28)',
                                        }}
                                        title={
                                          isAr
                                            ? 'حظر شبكة المستخدم وجهازه وحسابه نهائياً بحيث لا يستطيع فتح المنصة على الإطلاق'
                                            : 'Permanently ban user network & device from accessing the platform at all'
                                        }
                                      >
                                        {isNetBanned
                                          ? isAr
                                            ? '🌐✅ فك حظر الشبكة'
                                            : '🌐✅ Unban Network'
                                          : isAr
                                            ? '🌐🚫 حظر شبكة'
                                            : '🌐🚫 Ban Network'}
                                      </button>
                                    </>
                                  )}

                                  {!isSuper && !isAccBanned && (
                                    <>
                                      <select
                                        aria-label={isAr ? 'اختر باقة المستخدم' : 'Select user plan'}
                                        value={u.isPro ? u.proPlanId || 'month' : 'free'}
                                        onChange={(e) =>
                                          handleSetUserProPlan(
                                            u.id,
                                            e.target.value as 'free' | ProPlanDurationKey
                                          )
                                        }
                                        style={{
                                          width: 'auto',
                                          padding: '5px 8px',
                                          borderRadius: '8px',
                                          background: '#0b0c14',
                                          border: u.isPro ? '1px solid #f59e0b' : '1px solid #334155',
                                          color: u.isPro ? '#fde047' : '#cbd5e1',
                                          fontSize: '11px',
                                          fontWeight: 700,
                                        }}
                                      >
                                        <option value="free">{isAr ? '👤 مجاني' : '👤 Free'}</option>
                                        {normalizedPlans.map((p: any) => (
                                          <option key={p.id} value={p.id}>
                                            👑 {isAr ? p.nameAr : p.nameEn} ({p.price} {settings.proCurrency})
                                          </option>
                                        ))}
                                      </select>

                                      <button
                                        type="button"
                                        onClick={() => handleToggleUserPro(u.id)}
                                        style={{
                                          padding: '6px 10px',
                                          borderRadius: '8px',
                                          border: u.isPro ? '1px solid #ef4444' : '1px solid #10b981',
                                          background: u.isPro
                                            ? 'rgba(239, 68, 68, 0.15)'
                                            : 'linear-gradient(135deg, #10b981, #059669)',
                                          color: u.isPro ? '#fca5a5' : '#fff',
                                          fontWeight: 800,
                                          cursor: 'pointer',
                                          fontSize: '11px',
                                          whiteSpace: 'nowrap',
                                        }}
                                      >
                                        {u.isPro
                                          ? isAr
                                            ? '❌ إزالة برو'
                                            : '❌ Remove Pro'
                                          : isAr
                                            ? '⚡ تفعيل برو'
                                            : '⚡ Activate Pro'}
                                      </button>

                                      <button
                                        type="button"
                                        id={`toggleScreenCaptureBtn_${u.id}`}
                                        onClick={() => handleToggleUserScreenCapture(u.id)}
                                        style={{
                                          padding: '6px 10px',
                                          borderRadius: '8px',
                                          border: u.allowScreenCapture
                                            ? '1px solid #06b6d4'
                                            : '1px solid rgba(6, 182, 212, 0.45)',
                                          background: u.allowScreenCapture
                                            ? 'linear-gradient(135deg, rgba(6, 182, 212, 0.28), rgba(14, 116, 144, 0.28))'
                                            : 'rgba(6, 182, 212, 0.1)',
                                          color: u.allowScreenCapture ? '#a5f3fc' : '#67e8f9',
                                          fontWeight: 800,
                                          cursor: 'pointer',
                                          fontSize: '11px',
                                          whiteSpace: 'nowrap',
                                        }}
                                      >
                                        {u.allowScreenCapture
                                          ? isAr
                                            ? '📸 التصوير مفعل'
                                            : '📸 Capture On'
                                          : isAr
                                            ? '📸 سماح بالتصوير'
                                            : '📸 Allow Capture'}
                                      </button>
                                    </>
                                  )}

                                  {!isSuper && hasAdminPermission(currentUser, 'manage_admins') && !isAccBanned && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleSelectUserForPermissions(u.id)}
                                        style={{
                                          padding: '6px 10px',
                                          borderRadius: '8px',
                                          border: '1px solid #7c5cff',
                                          background: isAdminRole
                                            ? 'rgba(124, 92, 255, 0.25)'
                                            : 'rgba(124, 92, 255, 0.14)',
                                          color: '#e0d4ff',
                                          fontWeight: 800,
                                          cursor: 'pointer',
                                          fontSize: '11px',
                                          whiteSpace: 'nowrap',
                                        }}
                                      >
                                        🛡️ {isAr ? 'صلاحيات المشرف' : 'Permissions'}
                                      </button>

                                      {isAdminRole && (
                                        <button
                                          type="button"
                                          id={`revokeAdminBtn_${u.id}`}
                                          onClick={() => handleQuickRevokeModerator(u.id)}
                                          style={{
                                            padding: '6px 10px',
                                            borderRadius: '8px',
                                            border: '1px solid #f97316',
                                            background: 'rgba(249, 115, 22, 0.2)',
                                            color: '#fed7aa',
                                            fontWeight: 800,
                                            cursor: 'pointer',
                                            fontSize: '11px',
                                            whiteSpace: 'nowrap',
                                          }}
                                        >
                                          🚫 {isAr ? 'حذف الأدمن' : 'Remove Admin'}
                                        </button>
                                      )}
                                    </>
                                  )}

                                  {canDeleteUserAccount(currentUser, u) && (
                                    <button
                                      type="button"
                                      id={`deleteUserBtn_${u.id}`}
                                      onClick={() => handleDeleteUser(u.id)}
                                      style={{
                                        padding: '6px 10px',
                                        borderRadius: '8px',
                                        border: '1px solid #dc2626',
                                        background: 'rgba(220, 38, 38, 0.18)',
                                        color: '#f87171',
                                        cursor: 'pointer',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      🗑️ {isAr ? 'حذف' : 'Delete'}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
  );
}
