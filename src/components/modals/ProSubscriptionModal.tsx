import { useState, useEffect } from 'react';
import {
  ALL_SUPPORTED_FORMATS,
  PlatformState,
  ProPlanDurationKey,
  buildWhatsAppUrl,
  getUserProSubscriptionInfo,
  normalizeProPlans,
  PRO_TOOLS_DEFINITIONS,
} from '../../utils/platformStore';
import { getTranslation } from '../../utils/i18n';

interface ProSubscriptionModalProps {
  open: boolean;
  blockedFormatKey: string;
  onClose: () => void;
  onOpenAuth: () => void;
  state: PlatformState;
}

export function ProSubscriptionModal({
  open,
  blockedFormatKey,
  onClose,
  onOpenAuth,
  state,
}: ProSubscriptionModalProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<ProPlanDurationKey>('month');

  const isAr = state.language === 'ar';
  const t = getTranslation(state.language);
  const { settings, users, currentUserId } = state;
  const currentUser = users.find((u) => u.id === currentUserId) || null;

  const allPlans = normalizeProPlans(settings.proPlans, settings.proPrice);
  const enabledPlans = allPlans.filter((p) => p.enabled !== false);
  const displayPlans = enabledPlans.length > 0 ? enabledPlans : allPlans;

  useEffect(() => {
    if (!displayPlans.some((p) => p.id === selectedPlanId)) {
      const monthPlan = displayPlans.find((p) => p.id === 'month') || displayPlans[0];
      if (monthPlan) setSelectedPlanId(monthPlan.id);
    }
  }, [open, settings.proPlans, selectedPlanId]);

  if (!open) return null;

  const activePlan =
    displayPlans.find((p) => p.id === selectedPlanId) ||
    displayPlans.find((p) => p.id === 'month') ||
    displayPlans[0];

  const toolDef = PRO_TOOLS_DEFINITIONS.find((t) => t.key === blockedFormatKey);
  const fmtDef = ALL_SUPPORTED_FORMATS.find((f) => f.key === blockedFormatKey);
  const fmtDisplay = toolDef
    ? isAr
      ? toolDef.labelAr
      : toolDef.labelEn
    : fmtDef
      ? isAr
        ? fmtDef.labelAr
        : fmtDef.labelEn
      : blockedFormatKey.toUpperCase();

  const packageTitle = isAr ? settings.proPackageNameAr : settings.proPackageNameEn;
  const packageDesc = isAr ? settings.proDescriptionAr : settings.proDescriptionEn;
  const activePlanName = activePlan ? (isAr ? activePlan.nameAr : activePlan.nameEn) : packageTitle;
  const activePlanPeriod = activePlan
    ? isAr
      ? activePlan.periodAr
      : activePlan.periodEn
    : isAr
      ? settings.proPeriodAr
      : settings.proPeriodEn;
  const activePlanPrice = activePlan ? activePlan.price : settings.proPrice;

  const waMessage = isAr
    ? `${settings.whatsappDefaultMsgAr}\n📦 الباقة المختارة: ${packageTitle} — ${activePlanName} (${activePlanPeriod})\n💰 المبلغ: ${activePlanPrice} ${settings.proCurrency}\n🎬 الصيغة المطلوبة: ${fmtDisplay}${currentUser ? `\n👤 الاسم: ${currentUser.name}\n📧 البريد الإلكتروني: ${currentUser.email}` : ''}`
    : `${settings.whatsappDefaultMsgEn}\n📦 Selected Plan: ${packageTitle} — ${activePlanName} (${activePlanPeriod})\n💰 Price: ${activePlanPrice} ${settings.proCurrency}\n🎬 Format: ${fmtDisplay}${currentUser ? `\n👤 Name: ${currentUser.name}\n📧 Email: ${currentUser.email}` : ''}`;

  const waLink = buildWhatsAppUrl(settings.whatsappNumber, waMessage);

  return (
    <div
      role="dialog"
      aria-label={t.proModalTitle}
      dir={isAr ? 'rtl' : 'ltr'}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9998,
        background: 'rgba(5, 5, 10, 0.85)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: 'min(580px, 96vw)',
          maxHeight: '92vh',
          overflowY: 'auto',
          background: 'linear-gradient(180deg, #161326 0%, #0e0e16 100%)',
          border: '1px solid rgba(245, 158, 11, 0.45)',
          borderRadius: '18px',
          padding: '22px',
          boxShadow: '0 24px 64px rgba(0,0,0,0.8)',
          color: '#fff',
          position: 'relative',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          style={{
            position: 'absolute',
            top: '14px',
            insetInlineEnd: '14px',
            width: '30px',
            height: '30px',
            borderRadius: '50%',
            border: '1px solid #2e2e42',
            background: '#181824',
            color: '#a0a0b8',
            cursor: 'pointer',
          }}
        >
          ×
        </button>

        <div style={{ textAlign: 'center', marginBottom: '16px' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: 'rgba(245, 158, 11, 0.18)',
              border: '1px solid #f59e0b',
              color: '#fde047',
              padding: '4px 14px',
              borderRadius: '99px',
              fontWeight: 800,
              fontSize: '12px',
            }}
          >
            👑 {packageTitle}
          </span>
          <h2 style={{ margin: '10px 0 4px', fontSize: '20px', fontWeight: 800, color: '#fff' }}>
            {t.proModalTitle}
          </h2>
          <p style={{ margin: 0, fontSize: '12.5px', color: '#b4b4c8', lineHeight: 1.5 }}>
            {isAr
              ? 'اختر مدة الاشتراك المناسبة لك (أسبوع / شهر / 3 شهور / سنة) لتفعيل جميع أدوات وصيغ برو فوراً'
              : 'Choose your preferred subscription duration (1 Week / 1 Month / 3 Months / 1 Year) to unlock all Pro tools'}
          </p>
        </div>

        {toolDef && (
          <div
            id="proModalToolExhaustedAlert"
            style={{
              background: 'rgba(239, 68, 68, 0.16)',
              border: '1px solid rgba(239, 68, 68, 0.45)',
              borderRadius: '11px',
              padding: '10px 14px',
              marginBottom: '14px',
              fontSize: '12px',
              color: '#fca5a5',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span style={{ fontSize: '16px' }}>🔒</span>
            <span>
              {isAr
                ? `ميزة "${toolDef.labelAr}" تتطلب اشتراكاً في باقة برو (أو استنفدت محاولات التجربة المجانية المتاحة لها). اشترك الآن للوصول غير المحدود!`
                : `The feature "${toolDef.labelEn}" requires a Pro subscription (or free trial attempts have been exhausted). Subscribe now for unlimited access!`}
            </span>
          </div>
        )}

        {/* If user is logged in and has an active Pro subscription, show their current duration & expiration */}
        {currentUser && (() => {
          const subInfo = getUserProSubscriptionInfo(currentUser, settings);
          if (!subInfo.isActive || subInfo.isPermanentAdmin) return null;
          return (
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(245, 158, 11, 0.14))',
                border: '1px solid rgba(16, 185, 129, 0.45)',
                borderRadius: '12px',
                padding: '10px 14px',
                marginBottom: '14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                fontSize: '11.5px',
              }}
            >
              <div>
                <div style={{ fontWeight: 800, color: '#6ee7b7' }}>
                  ✅ {isAr ? `اشتراكك الحالي مفعل: ${subInfo.planNameAr} (${subInfo.durationDays} يوم)` : `Active Plan: ${subInfo.planNameEn} (${subInfo.durationDays} days)`}
                </div>
                {subInfo.expiresAtIso && (
                  <div style={{ color: '#fde047', fontWeight: 700, marginTop: '2px' }}>
                    ⏳ {isAr ? `المدة المتبقية: ${subInfo.remainingDays} يوم و ${subInfo.remainingHours} ساعة` : `Remaining: ${subInfo.remainingDays}d ${subInfo.remainingHours}h`} •{' '}
                    <span style={{ color: '#cbd5e1' }}>
                      {isAr ? 'ينتهي في:' : 'Expires:'}{' '}
                      {new Date(subInfo.expiresAtIso).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Multi-Plan Duration Selector Grid (أسبوع / شهر / 3 شهور / سنة) */}
        <div style={{ marginBottom: '16px' }}>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 800,
              color: '#fde047',
              marginBottom: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span>
              {isAr ? '✨ اختر باقة الاشتراك المناسبة لك:' : '✨ Select Your Subscription Plan:'}
            </span>
            <span style={{ fontSize: '11px', color: '#a5b4fc', fontWeight: 600 }}>
              🔒 {fmtDisplay}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(122px, 1fr))',
              gap: '10px',
            }}
          >
            {displayPlans.map((plan) => {
              const isSelected = activePlan?.id === plan.id;
              const badgeText = isAr ? plan.badgeAr : plan.badgeEn;
              return (
                <button
                  key={plan.id}
                  type="button"
                  id={`proPlanCard_${plan.id}`}
                  onClick={() => setSelectedPlanId(plan.id)}
                  style={{
                    position: 'relative',
                    textAlign: 'center',
                    padding: '14px 10px 12px',
                    borderRadius: '12px',
                    border: isSelected
                      ? '2px solid #f59e0b'
                      : '1px solid rgba(124, 92, 255, 0.3)',
                    background: isSelected
                      ? 'linear-gradient(180deg, rgba(245, 158, 11, 0.22) 0%, rgba(124, 92, 255, 0.18) 100%)'
                      : '#12121e',
                    color: '#fff',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '6px',
                    boxShadow: isSelected
                      ? '0 8px 24px rgba(245, 158, 11, 0.25)'
                      : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {badgeText && (
                    <span
                      style={{
                        position: 'absolute',
                        top: '-9px',
                        background: isSelected ? '#f59e0b' : '#312e81',
                        color: isSelected ? '#000' : '#e0e7ff',
                        fontSize: '9.5px',
                        fontWeight: 900,
                        padding: '2px 8px',
                        borderRadius: '99px',
                        whiteSpace: 'nowrap',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
                      }}
                    >
                      {badgeText}
                    </span>
                  )}

                  <div
                    style={{
                      fontWeight: 800,
                      fontSize: '13.5px',
                      color: isSelected ? '#fde047' : '#e2e8f0',
                      marginTop: '4px',
                    }}
                  >
                    {isAr ? plan.nameAr : plan.nameEn}
                  </div>

                  <div style={{ fontSize: '20px', fontWeight: 900, color: '#fff', lineHeight: 1.1 }}>
                    {plan.price}{' '}
                    <span style={{ fontSize: '13px', color: '#fde047', fontWeight: 800 }}>
                      {settings.proCurrency}
                    </span>
                  </div>

                  <div style={{ fontSize: '10.5px', color: '#94a3b8', fontWeight: 600 }}>
                    {isAr ? plan.periodAr : plan.periodEn}
                  </div>

                  <div
                    style={{
                      marginTop: '2px',
                      fontSize: '10px',
                      fontWeight: 800,
                      padding: '2px 10px',
                      borderRadius: '99px',
                      background: isSelected ? '#f59e0b' : 'rgba(255,255,255,0.06)',
                      color: isSelected ? '#000' : '#94a3b8',
                    }}
                  >
                    {isSelected
                      ? isAr
                        ? '✓ الباقة المختارة'
                        : '✓ Selected'
                      : isAr
                        ? 'اختيار الباقة'
                        : 'Select'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Plan & Format Highlight Summary Box */}
        <div
          style={{
            background: 'rgba(124, 92, 255, 0.12)',
            border: '1px solid rgba(124, 92, 255, 0.35)',
            borderRadius: '12px',
            padding: '12px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            marginBottom: '14px',
          }}
        >
          <div>
            <div style={{ fontSize: '11px', color: '#a5b4fc' }}>
              {isAr ? 'الباقة والمدة المختارة:' : 'Selected Plan & Duration:'}
            </div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#fde047', marginTop: '2px' }}>
              👑 {activePlanName} — <span style={{ color: '#fff', fontSize: '12px' }}>{activePlanPeriod}</span>
            </div>
          </div>

          <div style={{ textAlign: isAr ? 'left' : 'right' }}>
            <div style={{ fontSize: '11px', color: '#a5b4fc' }}>{t.proPriceLabel}</div>
            <div style={{ fontSize: '21px', fontWeight: 900, color: '#fff' }}>
              {activePlanPrice}{' '}
              <span style={{ fontSize: '15px', color: '#fde047' }}>{settings.proCurrency}</span>
            </div>
          </div>
        </div>

        {/* Description & Features */}
        <div
          style={{
            background: '#11111a',
            border: '1px solid #232336',
            borderRadius: '12px',
            padding: '12px 14px',
            marginBottom: '16px',
          }}
        >
          <p style={{ margin: '0 0 8px', fontSize: '12px', color: '#d1d5db' }}>{packageDesc}</p>
          <div style={{ fontWeight: 700, fontSize: '12px', color: '#c4b5fd', marginBottom: '6px' }}>
            {t.proFeaturesTitle}
          </div>
          <ul
            style={{
              margin: 0,
              paddingInlineStart: '18px',
              fontSize: '11.5px',
              color: '#cbd5e1',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <li>{t.proFeat1}</li>
            <li>{t.proFeat2}</li>
            <li>{t.proFeat3}</li>
            <li>{t.proFeat4}</li>
          </ul>
        </div>

        {/* CTA Buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {waLink ? (
            <a
              href={waLink}
              target="_blank"
              rel="noreferrer"
              style={{
                width: '100%',
                padding: '12px 16px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #25D366, #16a34a)',
                color: '#042f16',
                fontWeight: 800,
                fontSize: '14px',
                textAlign: 'center',
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 6px 20px rgba(37, 211, 102, 0.35)',
              }}
            >
              <span>💬</span>
              <span>
                {isAr
                  ? `اشترك الآن في (${activePlanName} - ${activePlanPrice} ${settings.proCurrency}) عبر واتساب`
                  : `Subscribe to (${activePlanName} - ${activePlanPrice} ${settings.proCurrency}) via WhatsApp`}
              </span>
            </a>
          ) : null}

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAuth();
            }}
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: '10px',
              border: '1px solid #7c5cff',
              background: 'rgba(124, 92, 255, 0.16)',
              color: '#ddd6fe',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            🔑 {t.proLoginIfSubscribedBtn}
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{
              width: '100%',
              padding: '8px',
              borderRadius: '8px',
              border: 'none',
              background: 'transparent',
              color: '#8e8ea6',
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            {t.proCloseBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
