import { buildWhatsAppUrl } from '../../utils/platformStore';


export interface AdminBrandingTabProps {
  ctx: Record<string, any>;
}

export function AdminBrandingTab({ ctx }: AdminBrandingTabProps) {
  const {
    onUpdateSettings,
    brandNameDraft,
    brandingSyncNotice,
    externalLogoUrlDraft,
    handleExternalLogoUrlChange,
    handleLogoFileUpload,
    handleResetLogoToDefault,
    handleSaveBrandingPermanently,
    handleSiteNameChange,
    isAr,
    isSavingBranding,
    logoFileInputRef,
    settings,
    showSavedFeedback,
  } = ctx;

  return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Site Name & Logo */}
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
                    flexWrap: 'wrap',
                    gap: '10px',
                    marginBottom: '14px',
                  }}
                >
                  <div>
                    <h3 style={{ margin: 0, fontSize: '15px', color: '#c4b5fd' }}>
                      {isAr ? '🎨 تغيير اسم الموقع ولوجو الموقع (حفظ دائم في السيرفر)' : '🎨 Website Name & Logo Branding (Permanent Server Sync)'}
                    </h3>
                    <p style={{ margin: '4px 0 0', fontSize: '11.5px', color: '#94a3b8' }}>
                      {isAr
                        ? 'عند رفع صورة اللوجو أو تعديل اسم الموقع يتم ضغط الصورة تلقائياً وحفظها وتثبيتها بشكل دائم في السيرفر دون أن تُحذف عند تغيير الاسم.'
                        : 'Uploaded logos are automatically optimized and permanently pinned to the server so changing the site name never deletes your logo.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    id="saveBrandingPermanentBtn"
                    disabled={isSavingBranding}
                    onClick={handleSaveBrandingPermanently}
                    style={{
                      padding: '8px 16px',
                      borderRadius: '10px',
                      background: 'linear-gradient(135deg, #10b981, #059669)',
                      border: '1px solid #34d399',
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: '12.5px',
                      cursor: isSavingBranding ? 'wait' : 'pointer',
                      boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <span>💾</span>
                    <span>
                      {isSavingBranding
                        ? isAr
                          ? 'جاري التثبيت في السيرفر...'
                          : 'Pinning to Server...'
                        : isAr
                          ? 'حفظ وتثبيت الاسم واللوجو بشكل دائم'
                          : 'Save & Pin Name & Logo Permanently'}
                    </span>
                  </button>
                </div>

                {brandingSyncNotice && (
                  <div
                    id="brandingServerSyncStatus"
                    style={{
                      marginBottom: '14px',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      background: 'rgba(16, 185, 129, 0.14)',
                      border: '1px solid rgba(16, 185, 129, 0.45)',
                      color: '#6ee7b7',
                      fontSize: '12px',
                      fontWeight: 700,
                    }}
                  >
                    {brandingSyncNotice}
                  </div>
                )}

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: '16px',
                    alignItems: 'start',
                  }}
                >
                  <div>
                    <label
                      htmlFor="adminSiteNameInput"
                      style={{ display: 'block', fontSize: '12px', color: '#9494aa', marginBottom: '6px', fontWeight: 700 }}
                    >
                      {isAr ? 'اسم الموقع (يظهر في الشريط العلوي والعنوان):' : 'Website Name:'}
                    </label>
                    <input
                      id="adminSiteNameInput"
                      type="text"
                      value={brandNameDraft}
                      placeholder="MotionTools"
                      onChange={(e) => handleSiteNameChange(e.target.value)}
                    />

                    <label
                      htmlFor="adminExternalLogoUrlInput"
                      style={{
                        display: 'block',
                        fontSize: '12px',
                        color: '#9494aa',
                        marginTop: '14px',
                        marginBottom: '6px',
                        fontWeight: 700,
                      }}
                    >
                      {isAr ? 'رابط صورة اللوجو الخارجي (اختياري - أو ارفع صورة من جهازك):' : 'External Logo Image URL (Optional):'}
                    </label>
                    <input
                      id="adminExternalLogoUrlInput"
                      type="text"
                      value={externalLogoUrlDraft}
                      placeholder={
                        settings.siteLogoUrl?.startsWith('data:image/')
                          ? isAr
                            ? '✅ تم رفع وتثبيت صورة لوجو من جهازك بنجاح'
                            : '✅ Custom uploaded logo image is active'
                          : 'https://example.com/logo.png'
                      }
                      onChange={(e) => handleExternalLogoUrlChange(e.target.value)}
                    />

                    {settings.siteLogoUrl && (
                      <div
                        style={{
                          marginTop: '8px',
                          fontSize: '11px',
                          color: '#6ee7b7',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontWeight: 700,
                        }}
                      >
                        <span>📌</span>
                        <span>
                          {settings.siteLogoUrl.startsWith('data:image/')
                            ? isAr
                              ? 'حالة اللوجو: صورة مرفوعة من جهازك ومثبتة في السيرفر بشكل دائم'
                              : 'Logo Status: Uploaded image permanently pinned on server'
                            : isAr
                              ? 'حالة اللوجو: رابط صورة خارجي مثبت في السيرفر'
                              : 'Logo Status: External logo URL pinned on server'}
                        </span>
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      background: '#101018',
                      border: '1px dashed #32324c',
                      borderRadius: '12px',
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '10px',
                    }}
                  >
                    <div style={{ fontSize: '12px', color: '#9494aa', fontWeight: 700 }}>
                      {isAr ? 'معاينة اللوجو والاسم المثبت حالياً:' : 'Live Pinned Brand Preview:'}
                    </div>
                    <div
                      id="adminBrandingLivePreviewBox"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        background: '#181826',
                        padding: '10px 18px',
                        borderRadius: '10px',
                        border: '1px solid #2b2b40',
                      }}
                    >
                      {settings.siteLogoUrl ? (
                        <img
                          id="adminPreviewLogoImg"
                          src={settings.siteLogoUrl}
                          alt="Site Logo"
                          style={{
                            width: '30px',
                            height: '30px',
                            objectFit: 'contain',
                            borderRadius: '6px',
                          }}
                        />
                      ) : (
                        <i
                          style={{
                            width: '22px',
                            height: '22px',
                            borderRadius: '50%',
                            background: 'var(--ac)',
                            display: 'inline-block',
                          }}
                        />
                      )}
                      <span id="adminPreviewSiteNameText" style={{ fontWeight: 800, fontSize: '16px', color: '#fff' }}>
                        {brandNameDraft || settings.siteName || 'MotionTools'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                      <button
                        type="button"
                        id="uploadLogoFromDeviceBtn"
                        onClick={() => logoFileInputRef.current?.click()}
                        style={{
                          padding: '7px 14px',
                          borderRadius: '8px',
                          background: '#7c5cff',
                          border: 0,
                          color: '#fff',
                          fontWeight: 700,
                          cursor: 'pointer',
                          fontSize: '12px',
                        }}
                      >
                        {isAr ? '📁 رفع وتثبيت صورة لوجو من الجهاز' : '📁 Upload & Pin Logo Image'}
                      </button>
                      {settings.siteLogoUrl && (
                        <button
                          type="button"
                          id="resetSiteLogoBtn"
                          onClick={handleResetLogoToDefault}
                          style={{
                            padding: '7px 12px',
                            borderRadius: '8px',
                            background: '#222230',
                            border: '1px solid #3a3a4e',
                            color: '#fca5a5',
                            cursor: 'pointer',
                            fontSize: '12px',
                            fontWeight: 700,
                          }}
                        >
                          {isAr ? '🗑️ حذف اللوجو' : '🗑️ Remove Logo'}
                        </button>
                      )}
                      <input
                        ref={logoFileInputRef}
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={handleLogoFileUpload}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* WhatsApp Configuration */}
              <div
                style={{
                  background: '#14141f',
                  border: '1px solid rgba(37, 211, 102, 0.35)',
                  borderRadius: '12px',
                  padding: '16px',
                }}
              >
                <h3 style={{ margin: '0 0 12px', fontSize: '15px', color: '#4ade80' }}>
                  {isAr
                    ? '💬 إعدادات رقم وعلامة الواتساب (WhatsApp)'
                    : '💬 WhatsApp Button & Contact Number'}
                </h3>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: '14px',
                  }}
                >
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', color: '#9494aa', marginBottom: '6px' }}>
                      {isAr
                        ? 'رقم الواتساب الخاص بك (مع كود الدولة بدون + مثل: 201012345678):'
                        : 'Your WhatsApp Number (with country code, e.g. 201012345678):'}
                    </label>
                    <input
                      type="text"
                      value={settings.whatsappNumber}
                      placeholder="201000000000"
                      onChange={(e) => {
                        onUpdateSettings({ ...settings, whatsappNumber: e.target.value });
                        showSavedFeedback('تم حفظ رقم الواتساب ✓', 'WhatsApp number saved ✓');
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', color: '#9494aa', marginBottom: '6px' }}>
                      {isAr ? 'الرسالة التلقائية عند تواصل العميل عبر واتساب:' : 'Default WhatsApp Message:'}
                    </label>
                    <input
                      type="text"
                      value={isAr ? settings.whatsappDefaultMsgAr : settings.whatsappDefaultMsgEn}
                      onChange={(e) => {
                        onUpdateSettings(
                          isAr
                            ? { ...settings, whatsappDefaultMsgAr: e.target.value }
                            : { ...settings, whatsappDefaultMsgEn: e.target.value }
                        );
                        showSavedFeedback('تم حفظ رسالة الواتساب ✓', 'Message saved ✓');
                      }}
                    />
                  </div>
                </div>

                {settings.whatsappNumber && (
                  <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <a
                      href={buildWhatsAppUrl(
                        settings.whatsappNumber,
                        isAr ? settings.whatsappDefaultMsgAr : settings.whatsappDefaultMsgEn
                      )}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 14px',
                        borderRadius: '8px',
                        background: '#25D366',
                        color: '#052e16',
                        fontWeight: 700,
                        textDecoration: 'none',
                        fontSize: '12px',
                      }}
                    >
                      💬 {isAr ? 'تجربة رابط الواتساب الآن' : 'Test WhatsApp Link'}
                    </a>
                    <span style={{ fontSize: '11px', color: '#8a8aa2' }}>
                      {buildWhatsAppUrl(settings.whatsappNumber)}
                    </span>
                  </div>
                )}
              </div>
            </div>
  );
}
