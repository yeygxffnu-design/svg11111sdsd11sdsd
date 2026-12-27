import {
  ALL_ADMIN_PERMISSIONS,
  ALL_ADMIN_PERMISSION_KEYS,
  canAccessAdminDashboard,
  canUserCaptureScreen,
  getEffectiveAdminPermissions,
  isSuperAdminUser,
} from '../../utils/platformStore';


export interface AdminSecurityTabProps {
  ctx: Record<string, any>;
}

export function AdminSecurityTab({ ctx }: AdminSecurityTabProps) {
  const {
    handleQuickRevokeModerator,
    handleSaveModeratorPermissions,
    handleToggleModPermissionKey,
    handleToggleUserScreenCapture,
    handleUpdateSuperAdminCredentials,
    isAr,
    isCurrentSuperAdmin,
    modAllowScreenCapture,
    modBadgeTitle,
    modIsAdmin,
    modPermissions,
    screenCaptureAllowedCount,
    selectedModUserId,
    setModAllowScreenCapture,
    setModBadgeTitle,
    setModIsAdmin,
    setModPermissions,
    setSelectedModUserId,
    setShowSuperAdminPassword,
    setSuperAdminEmailInput,
    setSuperAdminNameInput,
    setSuperAdminPasswordInput,
    showSuperAdminPassword,
    sortedUsers,
    superAdminEmailInput,
    superAdminNameInput,
    superAdminPasswordInput,
  } = ctx;

  return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Section 1: Assign Sub-Admin / Moderator & Granular Permissions */}
              <div
                style={{
                  background: 'linear-gradient(180deg, #161626 0%, #12121d 100%)',
                  border: '1px solid rgba(124, 92, 255, 0.45)',
                  borderRadius: '14px',
                  padding: '20px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '12px',
                    marginBottom: '16px',
                  }}
                >
                  <div>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span>🛡️</span>
                      <span>
                        {isAr
                          ? 'تعيين المشرفين (الأدمن) وتخصيص صلاحيات الداشبورد'
                          : 'Assign Moderators (Sub-Admins) & Granular Dashboard Permissions'}
                      </span>
                    </h3>
                    <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#a0a0b8' }}>
                      {isAr
                        ? 'اختر أي مستخدم مسجل، وامنحه رتبة مشرف مع تحديد الأقسام المسموح له باستخدامها فقط. ستظهر علامة المشرف المعتمد تلقائياً في حسابه الشخصي.'
                        : 'Select any registered user, grant them Moderator access, and pick the exact dashboard sections they can use. Their verified badge will appear automatically in their account.'}
                    </p>
                  </div>
                </div>

                {(() => {
                  const candidateUsers = sortedUsers.filter((u: any) => !isSuperAdminUser(u));
                  const selectedUserObj =
                    candidateUsers.find((u: any) => u.id === selectedModUserId) || candidateUsers[0] || null;

                  if (!selectedUserObj) {
                    return (
                      <div style={{ padding: '16px', color: '#94a3b8', fontSize: '13px' }}>
                        {isAr
                          ? 'لا يوجد مستخدمون مسجلون حالياً لتعيينهم كمشرفين. أضف حساب مستخدم أولاً من تبويب المستخدمين.'
                          : 'No regular user accounts available. Add a user account first.'}
                      </div>
                    );
                  }

                  return (
                    <form onSubmit={handleSaveModeratorPermissions} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      {/* Step 1 & Step 2: Select User + Toggle Admin Status + Badge Title */}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                          gap: '14px',
                          background: '#0f0f18',
                          border: '1px solid #252538',
                          borderRadius: '12px',
                          padding: '14px',
                        }}
                      >
                        <div>
                          <label
                            htmlFor="selectModeratorUser"
                            style={{ display: 'block', fontSize: '12px', color: '#c4b5fd', fontWeight: 700, marginBottom: '6px' }}
                          >
                            {isAr ? '1️⃣ اختر حساب المستخدم:' : '1️⃣ Select User Account:'}
                          </label>
                          <select
                            id="selectModeratorUser"
                            aria-label={isAr ? 'اختر حساب المستخدم' : 'Select User Account'}
                            value={selectedUserObj.id}
                            onChange={(e) => setSelectedModUserId(e.target.value)}
                            style={{
                              width: '100%',
                              padding: '9px 12px',
                              borderRadius: '8px',
                              background: '#161624',
                              border: '1px solid #7c5cff',
                              color: '#fff',
                              fontWeight: 700,
                              fontSize: '13px',
                            }}
                          >
                            {candidateUsers.map((u: any) => (
                              <option key={u.id} value={u.id}>
                                {u.name} ({u.email}) {canAccessAdminDashboard(u) ? '— 🛡️ مشرف حالياً' : '— 👤 مستخدم'}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label style={{ display: 'block', fontSize: '12px', color: '#c4b5fd', fontWeight: 700, marginBottom: '6px' }}>
                            {isAr ? '2️⃣ حالة صلاحية الأدمن / المشرف:' : '2️⃣ Moderator / Admin Role Status:'}
                          </label>
                          <button
                            type="button"
                            id="toggleGrantModeratorBtn"
                            onClick={() => setModIsAdmin((prev: any) => !prev)}
                            style={{
                              width: '100%',
                              padding: '9px 14px',
                              borderRadius: '8px',
                              border: modIsAdmin ? '1px solid #10b981' : '1px solid #475569',
                              background: modIsAdmin
                                ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.25), rgba(5, 150, 105, 0.25))'
                                : '#181826',
                              color: modIsAdmin ? '#6ee7b7' : '#cbd5e1',
                              fontWeight: 800,
                              fontSize: '13px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '8px',
                            }}
                          >
                            <span>{modIsAdmin ? '✅' : '⚪'}</span>
                            <span>
                              {modIsAdmin
                                ? isAr
                                  ? 'مفعّل كمشرف (Admin) في الداشبورد'
                                  : 'Enabled as Dashboard Admin / Moderator'
                                : isAr
                                  ? 'مستخدم عادي (اضغط هنا لمنحه رتبة أدمن)'
                                  : 'Regular User (Click to Grant Admin Role)'}
                            </span>
                          </button>
                        </div>

                        <div>
                          <label
                            htmlFor="modBadgeTitleInput"
                            style={{ display: 'block', fontSize: '12px', color: '#c4b5fd', fontWeight: 700, marginBottom: '6px' }}
                          >
                            {isAr
                              ? '3️⃣ العلامة التي تظهر في حسابه الشخصي:'
                              : '3️⃣ Badge Displayed on User Account:'}
                          </label>
                          <input
                            id="modBadgeTitleInput"
                            type="text"
                            value={modBadgeTitle}
                            onChange={(e) => setModBadgeTitle(e.target.value)}
                            placeholder={isAr ? 'مثال: مشرف معتمد 🛡️' : 'e.g. Verified Admin 🛡️'}
                            style={{
                              width: '100%',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              background: '#161624',
                              border: '1px solid #2e2e46',
                              color: '#fff',
                              fontSize: '13px',
                            }}
                          />
                        </div>

                        <div>
                          <label style={{ display: 'block', fontSize: '12px', color: '#67e8f9', fontWeight: 700, marginBottom: '6px' }}>
                            {isAr
                              ? '📸 صلاحية تصوير الشاشة وتسجيل الفيديو للحساب:'
                              : '📸 Account Screen Capture & Video Permission:'}
                          </label>
                          <button
                            type="button"
                            id="toggleModScreenCaptureBtn"
                            onClick={() => setModAllowScreenCapture((prev: any) => !prev)}
                            style={{
                              width: '100%',
                              padding: '9px 14px',
                              borderRadius: '8px',
                              border: modAllowScreenCapture ? '1px solid #06b6d4' : '1px solid #475569',
                              background: modAllowScreenCapture
                                ? 'linear-gradient(135deg, rgba(6, 182, 212, 0.25), rgba(8, 145, 178, 0.25))'
                                : '#181826',
                              color: modAllowScreenCapture ? '#67e8f9' : '#cbd5e1',
                              fontWeight: 800,
                              fontSize: '12.5px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '8px',
                            }}
                          >
                            <span>{modAllowScreenCapture ? '📸' : '🔒'}</span>
                            <span>
                              {modAllowScreenCapture
                                ? isAr
                                  ? 'مسموح بتصوير الشاشة وتسجيل فيديو الشاشة ✓'
                                  : 'Screen Capture & Video Recording Allowed ✓'
                                : isAr
                                  ? 'ممنوع من التصوير (اضغط للسماح للحساب بالتصوير)'
                                  : 'Blocked (Click to Allow Screen Capture)'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Step 3: Granular Permissions Grid */}
                      <div
                        style={{
                          background: '#0f0f18',
                          border: '1px solid #252538',
                          borderRadius: '12px',
                          padding: '16px',
                          opacity: modIsAdmin ? 1 : 0.65,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '10px',
                            marginBottom: '12px',
                          }}
                        >
                          <div style={{ fontWeight: 800, fontSize: '13px', color: '#fde047' }}>
                            {isAr
                              ? `4️⃣ حدد الصلاحيات المسموح بها للمستخدم (${selectedUserObj.email}) داخل الداشبورد:`
                              : `4️⃣ Select Allowed Dashboard Permissions for (${selectedUserObj.email}):`}
                          </div>
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => {
                                setModIsAdmin(true);
                                setModPermissions([...ALL_ADMIN_PERMISSION_KEYS]);
                              }}
                              style={{
                                padding: '4px 10px',
                                borderRadius: '6px',
                                border: '1px solid #7c5cff',
                                background: 'rgba(124, 92, 255, 0.18)',
                                color: '#ddd6fe',
                                fontSize: '11px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {isAr ? '✓ تحديد كل الصلاحيات' : '✓ Select All'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setModIsAdmin(true);
                                setModPermissions(['manage_users', 'view_logs']);
                              }}
                              style={{
                                padding: '4px 10px',
                                borderRadius: '6px',
                                border: '1px solid #10b981',
                                background: 'rgba(16, 185, 129, 0.16)',
                                color: '#a7f3d0',
                                fontSize: '11px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {isAr ? '👥 إدارة المستخدمين والسجل فقط' : '👥 Users & Logs Only'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setModPermissions([])}
                              style={{
                                padding: '4px 10px',
                                borderRadius: '6px',
                                border: '1px solid #475569',
                                background: '#181826',
                                color: '#94a3b8',
                                fontSize: '11px',
                                cursor: 'pointer',
                              }}
                            >
                              {isAr ? 'إلغاء التحديد' : 'Clear'}
                            </button>
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(235px, 1fr))',
                            gap: '10px',
                          }}
                        >
                          {ALL_ADMIN_PERMISSIONS.map((perm) => {
                            const checked = modIsAdmin && modPermissions.includes(perm.key);
                            return (
                              <label
                                key={perm.key}
                                style={{
                                  display: 'flex',
                                  alignItems: 'flex-start',
                                  gap: '10px',
                                  padding: '10px 12px',
                                  borderRadius: '10px',
                                  border: checked
                                    ? '1px solid #10b981'
                                    : '1px solid #242438',
                                  background: checked
                                    ? 'rgba(16, 185, 129, 0.12)'
                                    : '#151522',
                                  cursor: 'pointer',
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    if (!modIsAdmin) setModIsAdmin(true);
                                    handleToggleModPermissionKey(perm.key);
                                  }}
                                  style={{ width: '16px', height: '16px', marginTop: '2px', accentColor: '#10b981' }}
                                />
                                <div>
                                  <div style={{ fontWeight: 800, fontSize: '12.5px', color: checked ? '#6ee7b7' : '#fff' }}>
                                    {perm.icon} {isAr ? perm.labelAr : perm.labelEn}
                                  </div>
                                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '3px', lineHeight: 1.35 }}>
                                    {isAr ? perm.descAr : perm.descEn}
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Live Account Badge Preview & Save Action */}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '12px',
                          background: '#12121e',
                          border: '1px solid #282840',
                          borderRadius: '10px',
                          padding: '12px 16px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                            {isAr ? 'معاينة العلامة في حساب المستخدم:' : 'User Account Badge Preview:'}
                          </span>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '4px 12px',
                              borderRadius: '99px',
                              border: modIsAdmin ? '1px solid #10b981' : '1px solid #475569',
                              background: modIsAdmin ? 'rgba(16, 185, 129, 0.18)' : '#1a1a28',
                              color: modIsAdmin ? '#6ee7b7' : '#94a3b8',
                              fontSize: '12px',
                              fontWeight: 800,
                            }}
                          >
                            <span>{modIsAdmin ? '🛡️' : '👤'}</span>
                            <span>{selectedUserObj.email.split('@')[0]}</span>
                            <span
                              style={{
                                background: modIsAdmin ? '#10b981' : '#334155',
                                color: modIsAdmin ? '#022c22' : '#cbd5e1',
                                padding: '1px 7px',
                                borderRadius: '6px',
                                fontSize: '10px',
                                fontWeight: 900,
                              }}
                            >
                              {modIsAdmin ? modBadgeTitle || 'مشرف معتمد 🛡️' : isAr ? 'مستخدم عادي' : 'User'}
                            </span>
                          </span>
                        </div>

                        <button
                          type="submit"
                          id="saveModeratorPermissionsBtn"
                          style={{
                            padding: '10px 22px',
                            borderRadius: '10px',
                            background: 'linear-gradient(135deg, #10b981, #059669)',
                            border: 0,
                            color: '#022c22',
                            fontWeight: 900,
                            fontSize: '13px',
                            cursor: 'pointer',
                            boxShadow: '0 6px 20px rgba(16, 185, 129, 0.35)',
                          }}
                        >
                          💾 {isAr ? 'حفظ وتطبيق الصلاحيات للمستخدم فوراً' : 'Save & Apply User Permissions'}
                        </button>
                      </div>
                    </form>
                  );
                })()}

                {/* Active Moderators List */}
                <div style={{ marginTop: '18px', borderTop: '1px solid #26263c', paddingTop: '14px' }}>
                  <div style={{ fontWeight: 800, fontSize: '13px', color: '#c4b5fd', marginBottom: '10px' }}>
                    {isAr
                      ? `🛡️ قائمة المديرين والمشرفين المعتمدين حالياً (${sortedUsers.filter((u: any) => canAccessAdminDashboard(u)).length})`
                      : `🛡️ Currently Active Admins & Moderators (${sortedUsers.filter((u: any) => canAccessAdminDashboard(u)).length})`}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {sortedUsers
                      .filter((u: any) => canAccessAdminDashboard(u))
                      .map((adminAcc: any) => {
                        const isSuper = isSuperAdminUser(adminAcc);
                        const perms = getEffectiveAdminPermissions(adminAcc);
                        return (
                          <div
                            key={adminAcc.id}
                            style={{
                              background: '#0f0f18',
                              border: isSuper
                                ? '1px solid rgba(124, 92, 255, 0.5)'
                                : '1px solid rgba(16, 185, 129, 0.4)',
                              borderRadius: '10px',
                              padding: '10px 14px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              gap: '10px',
                            }}
                          >
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: 800, color: '#fff', fontSize: '13px' }}>
                                  {isSuper ? '👑' : '🛡️'} {adminAcc.name} ({adminAcc.email})
                                </span>
                                <span
                                  style={{
                                    padding: '2px 8px',
                                    borderRadius: '99px',
                                    background: isSuper ? '#7c5cff' : '#10b981',
                                    color: isSuper ? '#fff' : '#022c22',
                                    fontSize: '10px',
                                    fontWeight: 900,
                                  }}
                                >
                                  {isSuper
                                    ? isAr
                                      ? 'المدير العام (كامل الصلاحيات)'
                                      : 'Super Admin (Full Access)'
                                    : adminAcc.adminBadgeTitle || (isAr ? 'مشرف معتمد' : 'Moderator')}
                                </span>
                              </div>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '6px' }}>
                                {ALL_ADMIN_PERMISSIONS.filter((p) => perms.includes(p.key)).map((p) => (
                                  <span
                                    key={p.key}
                                    style={{
                                      fontSize: '10px',
                                      padding: '2px 7px',
                                      borderRadius: '5px',
                                      background: '#181828',
                                      border: '1px solid #2e2e46',
                                      color: '#cbd5e1',
                                    }}
                                  >
                                    {p.icon} {isAr ? p.labelAr : p.labelEn}
                                  </span>
                                ))}
                              </div>
                            </div>

                            {!isSuper && (
                              <div style={{ display: 'flex', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => setSelectedModUserId(adminAcc.id)}
                                  style={{
                                    padding: '5px 10px',
                                    borderRadius: '6px',
                                    border: '1px solid #7c5cff',
                                    background: 'rgba(124, 92, 255, 0.16)',
                                    color: '#ddd6fe',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  ⚙️ {isAr ? 'تعديل الصلاحيات' : 'Edit'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleQuickRevokeModerator(adminAcc.id)}
                                  style={{
                                    padding: '5px 10px',
                                    borderRadius: '6px',
                                    border: '1px solid #ef4444',
                                    background: 'rgba(239, 68, 68, 0.16)',
                                    color: '#fca5a5',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  ❌ {isAr ? 'سحب الإشراف' : 'Revoke'}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>

              {/* Section 1.5: Dedicated Screen Capture & Screen Video Recording Authorization Panel */}
              <div
                id="screenCapturePermissionsPanel"
                style={{
                  background: 'linear-gradient(180deg, #101926 0%, #0f131d 100%)',
                  border: '1px solid rgba(6, 182, 212, 0.45)',
                  borderRadius: '14px',
                  padding: '20px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '12px',
                    marginBottom: '14px',
                  }}
                >
                  <div>
                    <h3
                      style={{
                        margin: 0,
                        fontSize: '16px',
                        fontWeight: 800,
                        color: '#67e8f9',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <span>📸</span>
                      <span>
                        {isAr
                          ? 'إدارة صلاحية تصوير الشاشة وتسجيل فيديو الشاشة للحسابات'
                          : 'Account Screen Capture & Screen Video Recording Permissions'}
                      </span>
                    </h3>
                    <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#94a3b8', lineHeight: 1.5 }}>
                      {isAr
                        ? 'الموقع يمنع تصوير الشاشة وتسجيل الفيديو تلقائياً لحماية المحتوى. يمكنك من هنا منح صلاحية لأي حساب مستخدم لكي يتمكن من استخدام الموقع وأخذ لقطات شاشة (Screenshot) وتسجيل فيديو شاشة (Screen Video) بحرية من أي موقع أو برنامج أو أداة دون توقف الموقع.'
                        : 'The platform blocks screenshots and screen recording by default. Grant permission below to any user account so they can freely take screenshots and record screen video from any tool, browser, or website without interruption.'}
                    </p>
                  </div>
                  <span
                    style={{
                      background: 'rgba(6, 182, 212, 0.18)',
                      border: '1px solid #06b6d4',
                      color: '#a5f3fc',
                      padding: '4px 12px',
                      borderRadius: '99px',
                      fontSize: '11.5px',
                      fontWeight: 800,
                    }}
                  >
                    📸{' '}
                    {isAr
                      ? `${screenCaptureAllowedCount} حساب مصرح له بالتصوير`
                      : `${screenCaptureAllowedCount} Authorized Account(s)`}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {sortedUsers.map((acc: any) => {
                    const isSuper = isSuperAdminUser(acc);
                    const allowed = canUserCaptureScreen(acc);
                    return (
                      <div
                        key={acc.id}
                        style={{
                          background: '#0b0f19',
                          border: allowed
                            ? '1px solid rgba(6, 182, 212, 0.5)'
                            : '1px solid #1e293b',
                          borderRadius: '10px',
                          padding: '10px 14px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '10px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '16px' }}>
                            {isSuper ? '👑' : allowed ? '📸' : '🔒'}
                          </span>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: '13px', color: '#fff' }}>
                              {acc.name}{' '}
                              <span style={{ color: '#94a3b8', fontWeight: 500 }}>({acc.email})</span>
                            </div>
                            <div style={{ fontSize: '11px', color: allowed ? '#67e8f9' : '#64748b', marginTop: '2px' }}>
                              {isSuper
                                ? isAr
                                  ? 'المدير العام — مسموح له بتصوير الشاشة وتسجيل الفيديو دائماً'
                                  : 'Super Admin — Always allowed to capture & record screen'
                                : allowed
                                  ? isAr
                                    ? '✅ مصرح للحساب بتصوير الشاشة وتسجيل سكرين فيديو من أي موقع أو أداة عادي'
                                    : '✅ Authorized to take screenshots & record screen video freely'
                                  : isAr
                                    ? '🚫 الحماية مفعلة على هذا الحساب (ممنوع من تصوير الشاشة وتسجيل الفيديو)'
                                    : '🚫 Screen capture & recording blocked for this account'}
                            </div>
                          </div>
                        </div>

                        {!isSuper && (
                          <button
                            type="button"
                            id={`secPanelToggleCapture_${acc.id}`}
                            onClick={() => handleToggleUserScreenCapture(acc.id)}
                            style={{
                              padding: '7px 14px',
                              borderRadius: '8px',
                              border: allowed ? '1px solid #ef4444' : '1px solid #06b6d4',
                              background: allowed
                                ? 'rgba(239, 68, 68, 0.16)'
                                : 'linear-gradient(135deg, #06b6d4, #0891b2)',
                              color: allowed ? '#fca5a5' : '#042f2e',
                              fontWeight: 900,
                              fontSize: '12px',
                              cursor: 'pointer',
                            }}
                          >
                            {allowed
                              ? isAr
                                ? '🚫 سحب صلاحية التصوير'
                                : '🚫 Revoke Capture Permission'
                              : isAr
                                ? '📸 منح صلاحية تصوير الشاشة والفيديو'
                                : '📸 Grant Screen Capture Permission'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: Super Admin Account Credentials & Platform Anti-Hacking Fortress */}
              {isCurrentSuperAdmin && (
                <div
                  style={{
                    background: '#14141f',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    borderRadius: '14px',
                    padding: '20px',
                  }}
                >
                  <h3 style={{ margin: '0 0 8px', fontSize: '16px', fontWeight: 800, color: '#6ee7b7' }}>
                    🔐 {isAr ? 'بيانات حساب المدير العام وحصن الأمان ضد الاختراق' : 'Super Admin Credentials & Security Fortress'}
                  </h3>
                  <p style={{ margin: '0 0 14px', fontSize: '12px', color: '#a0a0b8' }}>
                    {isAr
                      ? 'تم حذف جميع حسابات المدير القديمة نهائياً من السيرفر والداشبورد. يمكنك من هنا تعديل البريد الإلكتروني وكلمة السر الخاصة بحساب المدير العام الجديد في أي وقت.'
                      : 'All legacy admin accounts have been permanently purged. You can update the Super Admin email and password below at any time.'}
                  </p>

                  <form
                    onSubmit={handleUpdateSuperAdminCredentials}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '12px',
                      alignItems: 'end',
                      background: '#0f0f18',
                      border: '1px solid #242438',
                      borderRadius: '12px',
                      padding: '14px',
                      marginBottom: '16px',
                    }}
                  >
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', color: '#9494aa', marginBottom: '4px' }}>
                        {isAr ? 'اسم المدير العام' : 'Super Admin Name'}
                      </label>
                      <input
                        type="text"
                        required
                        value={superAdminNameInput}
                        onChange={(e) => setSuperAdminNameInput(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', color: '#9494aa', marginBottom: '4px' }}>
                        {isAr ? 'البريد الإلكتروني الرسمي للمدير العام' : 'Super Admin Email'}
                      </label>
                      <input
                        type="email"
                        required
                        value={superAdminEmailInput}
                        onChange={(e) => setSuperAdminEmailInput(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', color: '#9494aa', marginBottom: '4px' }}>
                        {isAr ? 'كلمة المرور المشفرة للمدير العام' : 'Super Admin Password'}
                      </label>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <input
                          type={showSuperAdminPassword ? 'text' : 'password'}
                          required
                          value={superAdminPasswordInput}
                          onChange={(e) => setSuperAdminPasswordInput(e.target.value)}
                          style={{ flex: 1 }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowSuperAdminPassword((p: any) => !p)}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '8px',
                            border: '1px solid #2e2e46',
                            background: '#181826',
                            color: '#cbd5e1',
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          {showSuperAdminPassword ? '🙈' : '👁️'}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      style={{
                        padding: '9px 16px',
                        borderRadius: '8px',
                        background: 'linear-gradient(135deg, #7c5cff, #5a2fd0)',
                        border: 0,
                        color: '#fff',
                        fontWeight: 800,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      🔐 {isAr ? 'تحديث بيانات المدير العام' : 'Update Super Admin'}
                    </button>
                  </form>

                  {/* Security Layers Status Grid */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '10px',
                    }}
                  >
                    {[
                      {
                        title: isAr ? 'حذف الحسابات القديمة نهائياً' : 'Legacy Admin Purge',
                        desc: isAr
                          ? 'تم مسح حسابات المدير السابقة من السيرفر والتخزين المحلي ومنع دخولها نهائياً.'
                          : 'All previous admin accounts purged from Firestore and local storage.',
                      },
                      {
                        title: isAr ? 'توقيع الجلسة المشفر (Session Signature)' : 'Cryptographic Session Token',
                        desc: isAr
                          ? 'حماية ضد التلاعب ببيانات المتصفح أو محاولة رفع الصلاحيات عبر التخزين المحلي.'
                          : 'Prevents localStorage role/permission tampering via cryptographic signatures.',
                      },
                      {
                        title: isAr ? 'الحماية ضد التخمين (Anti-Brute-Force)' : 'Brute-Force Lockout',
                        desc: isAr
                          ? 'قفل تلقائي لمحاولات تسجيل الدخول بعد 5 محاولات خاطئة لمنع اختراق كلمات السر.'
                          : 'Automatic account lockout after 5 failed password attempts.',
                      },
                      {
                        title: isAr ? 'مكافحة البرمجة العكسية والتصوير' : 'Anti-Reverse Engineering & Capture',
                        desc: isAr
                          ? 'تعطيل أدوات الفحص واختصارات السورس كود ومنع تصوير الشاشة والفيديو.'
                          : 'Blocks source inspection shortcuts, DevTools tampering, and screen capture.',
                      },
                    ].map((sec, idx) => (
                      <div
                        key={idx}
                        style={{
                          background: '#0f0f18',
                          border: '1px solid rgba(16, 185, 129, 0.3)',
                          borderRadius: '10px',
                          padding: '12px',
                        }}
                      >
                        <div style={{ fontWeight: 800, fontSize: '12px', color: '#34d399' }}>
                          ✓ {sec.title}
                        </div>
                        <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px', lineHeight: 1.4 }}>
                          {sec.desc}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
  );
}
