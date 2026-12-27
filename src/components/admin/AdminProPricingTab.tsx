import {
  ALL_SUPPORTED_FORMATS,
  DEFAULT_PRO_PLANS,
  PRO_TOOLS_DEFINITIONS,
  ProFeatureScope,
  resolveNavbarFeatureMode,
} from '../../utils/platformStore';


export interface AdminProPricingTabProps {
  ctx: Record<string, any>;
}

export function AdminProPricingTab({ ctx }: AdminProPricingTabProps) {
  const {
    onUpdateSettings,
    handleResetFeatureAttemptsForTesting,
    handleSetAllFormatsPro,
    handleSetAllNavbarFeaturesVisibility,
    handleSetNavbarFeatureMode,
    handleShowOnlySingleFeatureToUsers,
    handleToggleFormatPro,
    handleUpdateProFeatureRule,
    handleUpdateProPlan,
    isAr,
    normalizedFeatureRules,
    normalizedPlans,
    settings,
    showSavedFeedback,
  } = ctx;

  return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* SECTION 1 (TOP PRIORITY): NAVBAR FEATURES VISIBILITY & ACCESS CONTROL */}
              <div
                id="adminProToolsSection"
                style={{
                  background: 'linear-gradient(180deg, #131224 0%, #0d0d17 100%)',
                  border: '1px solid rgba(168, 85, 247, 0.55)',
                  borderRadius: '16px',
                  padding: '20px',
                  boxShadow: '0 10px 30px rgba(168, 85, 247, 0.14)',
                }}
              >
                {(() => {
                  const visibleCount = PRO_TOOLS_DEFINITIONS.filter(
                    (t) => normalizedFeatureRules[t.key]?.visibleToUsers !== false
                  ).length;
                  const soleVisibleTool =
                    visibleCount === 1
                      ? PRO_TOOLS_DEFINITIONS.find(
                          (t) => normalizedFeatureRules[t.key]?.visibleToUsers !== false
                        )
                      : null;

                  return (
                    <>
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
                          <h3
                            style={{
                              margin: 0,
                              fontSize: '17px',
                              fontWeight: 900,
                              color: '#e9d5ff',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <span>🎛️</span>
                            <span>
                              {isAr
                                ? 'التحكم في أزرار ومزايا الموقع العلوية (إظهار / إخفاء / مجاني / محاولات / باقة برو)'
                                : 'Top Navbar Features Control (Show / Hide / Free / Free Attempts / Pro Only)'}
                            </span>
                          </h3>
                          <p style={{ margin: '6px 0 0', fontSize: '12.5px', color: '#cbd5e1', lineHeight: 1.55 }}>
                            {isAr
                              ? 'تحكم في كل زر من الأزرار العلوية للموقع: يمكنك إخفاء جميع الأزرار وإظهار ميزة واحدة فقط للمستخدمين، وتحديد ما إذا كانت الميزة (مجانية بالكامل) أو (بعدد محاولات مجانية) أو (ضمن اشتراك الباقة). ملاحظة: جميع المزايا تظل ظاهرة ومفتوحة دائماً على حساب المدير العام!'
                              : 'Control every top navbar button: hide features from regular users or leave only a single feature visible, and set each feature to Free, Free Trial Attempts, or Pro Package Only. Note: All features always remain visible and unlocked on the Admin account!'}
                          </p>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span
                            id="navbarFeaturesVisibleSummaryBadge"
                            style={{
                              padding: '6px 12px',
                              borderRadius: '99px',
                              background:
                                visibleCount === 1
                                  ? 'rgba(245, 158, 11, 0.2)'
                                  : visibleCount > 0
                                    ? 'rgba(16, 185, 129, 0.16)'
                                    : 'rgba(239, 68, 68, 0.2)',
                              border:
                                visibleCount === 1
                                  ? '1px solid #f59e0b'
                                  : visibleCount > 0
                                    ? '1px solid #10b981'
                                    : '1px solid #ef4444',
                              color:
                                visibleCount === 1
                                  ? '#fde047'
                                  : visibleCount > 0
                                    ? '#6ee7b7'
                                    : '#fca5a5',
                              fontSize: '12px',
                              fontWeight: 800,
                            }}
                          >
                            {soleVisibleTool
                              ? isAr
                                ? `🎯 ظاهر للمستخدمين ميزة واحدة فقط: (${soleVisibleTool.navLabelAr || soleVisibleTool.labelAr})`
                                : `🎯 Only 1 feature visible to users: (${soleVisibleTool.navLabelEn || soleVisibleTool.labelEn})`
                              : isAr
                                ? `👁️ ظاهر للمستخدمين: ${visibleCount} من ${PRO_TOOLS_DEFINITIONS.length} مزايا`
                                : `👁️ Visible to users: ${visibleCount} / ${PRO_TOOLS_DEFINITIONS.length}`}
                          </span>

                          <button
                            type="button"
                            id="showAllNavbarFeaturesBtn"
                            onClick={() => handleSetAllNavbarFeaturesVisibility(true)}
                            style={{
                              padding: '6px 14px',
                              borderRadius: '9px',
                              border: '1px solid #10b981',
                              background: 'rgba(16, 185, 129, 0.2)',
                              color: '#6ee7b7',
                              fontSize: '12px',
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            🟢 {isAr ? 'إظهار كل المزايا للمستخدمين' : 'Show All to Users'}
                          </button>
                        </div>
                      </div>

                      {/* Quick 1-Click Bar: Show ONLY 1 Feature to Users & Hide All Others */}
                      <div
                        style={{
                          background: 'rgba(15, 23, 42, 0.85)',
                          border: '1px solid rgba(139, 92, 246, 0.35)',
                          borderRadius: '12px',
                          padding: '12px 14px',
                          marginBottom: '16px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '8px',
                          }}
                        >
                          <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#fde047' }}>
                            🎯{' '}
                            {isAr
                              ? 'اختصار سريع — اضغط على أي ميزة لإظهارها بمفردها فقط للمستخدمين وإخفاء باقي الأزرار:'
                              : 'Quick Isolate — Click any feature to make ONLY that feature visible to users (hiding all others):'}
                          </span>
                          <span style={{ fontSize: '11px', color: '#a5b4fc', fontWeight: 700 }}>
                            👑 {isAr ? 'حساب المدير يرى جميع المزايا دائماً' : 'Admin always sees all features'}
                          </span>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                          {PRO_TOOLS_DEFINITIONS.map((tool) => {
                            const isSoleVisible =
                              soleVisibleTool && soleVisibleTool.key === tool.key;
                            return (
                              <button
                                key={tool.key}
                                type="button"
                                id={`isolateFeatureQuickBtn_${tool.key}`}
                                onClick={() => handleShowOnlySingleFeatureToUsers(tool.key)}
                                style={{
                                  padding: '6px 12px',
                                  borderRadius: '99px',
                                  border: isSoleVisible
                                    ? '2px solid #f59e0b'
                                    : '1px solid rgba(148, 163, 184, 0.3)',
                                  background: isSoleVisible
                                    ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.3), rgba(124, 58, 237, 0.3))'
                                    : '#161625',
                                  color: isSoleVisible ? '#fde047' : '#e2e8f0',
                                  fontSize: '12px',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  transition: 'all 0.15s ease',
                                }}
                              >
                                <span>{tool.icon}</span>
                                <span>
                                  {isAr
                                    ? `فقط: ${tool.navLabelAr || tool.labelAr}`
                                    : `Only: ${tool.navLabelEn || tool.labelEn}`}
                                </span>
                                {isSoleVisible && <span>✓</span>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  );
                })()}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {PRO_TOOLS_DEFINITIONS.map((tool) => {
                    const rule = normalizedFeatureRules[tool.key] || {
                      isPro: tool.defaultIsPro,
                      scope: tool.defaultScope,
                      allowFreeAttempts: true,
                      freeAttemptsCount: tool.defaultFreeAttempts,
                      visibleToUsers: tool.defaultVisibleToUsers !== false,
                    };
                    const currentMode = resolveNavbarFeatureMode(rule);
                    const isHidden = currentMode === 'hidden';

                    return (
                      <div
                        key={tool.key}
                        id={`proToolCard_${tool.key}`}
                        style={{
                          background: isHidden
                            ? 'rgba(15, 15, 24, 0.65)'
                            : rule.isPro
                              ? '#10101c'
                              : 'rgba(16, 28, 24, 0.45)',
                          border: isHidden
                            ? '1px dashed rgba(239, 68, 68, 0.45)'
                            : currentMode === 'free'
                              ? '1px solid rgba(16, 185, 129, 0.45)'
                              : currentMode === 'free_attempts'
                                ? '1px solid rgba(245, 158, 11, 0.5)'
                                : '1px solid rgba(168, 85, 247, 0.5)',
                          borderRadius: '14px',
                          padding: '16px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '12px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            flexWrap: 'wrap',
                            gap: '12px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span
                              style={{
                                fontSize: '24px',
                                width: '42px',
                                height: '42px',
                                borderRadius: '10px',
                                background: '#181828',
                                border: '1px solid #2d2d44',
                                display: 'grid',
                                placeItems: 'center',
                              }}
                            >
                              {tool.icon}
                            </span>
                            <div>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <span style={{ fontWeight: 900, fontSize: '14.5px', color: '#fff' }}>
                                  {isAr ? tool.labelAr : tool.labelEn}
                                </span>
                                <span
                                  style={{
                                    padding: '2px 9px',
                                    borderRadius: '99px',
                                    fontSize: '11px',
                                    fontWeight: 800,
                                    background:
                                      currentMode === 'hidden'
                                        ? 'rgba(239, 68, 68, 0.2)'
                                        : currentMode === 'free'
                                          ? 'rgba(16, 185, 129, 0.2)'
                                          : currentMode === 'free_attempts'
                                            ? 'rgba(245, 158, 11, 0.2)'
                                            : 'rgba(168, 85, 247, 0.22)',
                                    border:
                                      currentMode === 'hidden'
                                        ? '1px solid #ef4444'
                                        : currentMode === 'free'
                                          ? '1px solid #10b981'
                                          : currentMode === 'free_attempts'
                                            ? '1px solid #f59e0b'
                                            : '1px solid #a855f7',
                                    color:
                                      currentMode === 'hidden'
                                        ? '#fca5a5'
                                        : currentMode === 'free'
                                          ? '#6ee7b7'
                                          : currentMode === 'free_attempts'
                                            ? '#fde047'
                                            : '#e9d5ff',
                                  }}
                                >
                                  {currentMode === 'hidden'
                                    ? isAr
                                      ? '🚫 مخفية عن المستخدمين (تظهر للمدير فقط)'
                                      : '🚫 Hidden from Users (Admin Only)'
                                    : currentMode === 'free'
                                      ? isAr
                                        ? '🟢 ظاهرة ومجانية للجميع'
                                        : '🟢 Visible & Free for All'
                                      : currentMode === 'free_attempts'
                                        ? isAr
                                          ? `🎁 ظاهرة (${rule.freeAttemptsCount} محاولات مجانية ثم باقة)`
                                          : `🎁 Visible (${rule.freeAttemptsCount} Free Attempts then Pro)`
                                        : isAr
                                          ? '👑 ظاهرة (ضمن اشتراك الباقة فقط)'
                                          : '👑 Visible (Pro Package Only)'}
                                </span>
                              </div>
                              <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '3px' }}>
                                {isAr ? tool.descAr : tool.descEn}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              id={`showOnlyThisFeatureBtn_${tool.key}`}
                              onClick={() => handleShowOnlySingleFeatureToUsers(tool.key)}
                              title={
                                isAr
                                  ? 'إخفاء جميع الأزرار الأخرى عن المستخدمين وإبقاء هذه الميزة فقط ظاهرة لهم'
                                  : 'Hide all other buttons from users and keep ONLY this feature visible'
                              }
                              style={{
                                padding: '5px 11px',
                                borderRadius: '8px',
                                border: '1px solid rgba(245, 158, 11, 0.45)',
                                background: 'rgba(245, 158, 11, 0.14)',
                                color: '#fde047',
                                fontSize: '11px',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              🎯 {isAr ? 'إظهار هذه فقط للمستخدم' : 'Show Only This'}
                            </button>
                          </div>
                        </div>

                        {/* 4 Direct Mode Buttons: Hidden / Free / Free Attempts / Pro Only */}
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                            gap: '8px',
                            background: '#0b0b14',
                            padding: '8px',
                            borderRadius: '10px',
                            border: '1px solid #1e1e30',
                          }}
                        >
                          <button
                            type="button"
                            id={`featureModeHidden_${tool.key}`}
                            onClick={() => handleSetNavbarFeatureMode(tool.key, 'hidden')}
                            style={{
                              padding: '8px 10px',
                              borderRadius: '8px',
                              border:
                                currentMode === 'hidden'
                                  ? '2px solid #ef4444'
                                  : '1px solid #26263a',
                              background:
                                currentMode === 'hidden'
                                  ? 'rgba(239, 68, 68, 0.22)'
                                  : '#141422',
                              color: currentMode === 'hidden' ? '#fecaca' : '#94a3b8',
                              fontSize: '12px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                            }}
                          >
                            <span>🚫</span>
                            <span>{isAr ? 'إخفاء عن المستخدمين' : 'Hide from Users'}</span>
                          </button>

                          <button
                            type="button"
                            id={`featureModeFree_${tool.key}`}
                            onClick={() => handleSetNavbarFeatureMode(tool.key, 'free')}
                            style={{
                              padding: '8px 10px',
                              borderRadius: '8px',
                              border:
                                currentMode === 'free'
                                  ? '2px solid #10b981'
                                  : '1px solid #26263a',
                              background:
                                currentMode === 'free'
                                  ? 'rgba(16, 185, 129, 0.22)'
                                  : '#141422',
                              color: currentMode === 'free' ? '#6ee7b7' : '#94a3b8',
                              fontSize: '12px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                            }}
                          >
                            <span>🟢</span>
                            <span>{isAr ? 'مجانية بالكامل' : '100% Free'}</span>
                          </button>

                          <button
                            type="button"
                            id={`featureModeAttempts_${tool.key}`}
                            onClick={() =>
                              handleSetNavbarFeatureMode(
                                tool.key,
                                'free_attempts',
                                rule.freeAttemptsCount > 0 ? rule.freeAttemptsCount : 3
                              )
                            }
                            style={{
                              padding: '8px 10px',
                              borderRadius: '8px',
                              border:
                                currentMode === 'free_attempts'
                                  ? '2px solid #f59e0b'
                                  : '1px solid #26263a',
                              background:
                                currentMode === 'free_attempts'
                                  ? 'rgba(245, 158, 11, 0.22)'
                                  : '#141422',
                              color: currentMode === 'free_attempts' ? '#fde047' : '#94a3b8',
                              fontSize: '12px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                            }}
                          >
                            <span>🎁</span>
                            <span>
                              {isAr ? 'عدد محاولات مجانية' : 'Free Trial Attempts'}
                            </span>
                          </button>

                          <button
                            type="button"
                            id={`featureModeProOnly_${tool.key}`}
                            onClick={() => handleSetNavbarFeatureMode(tool.key, 'pro_only')}
                            style={{
                              padding: '8px 10px',
                              borderRadius: '8px',
                              border:
                                currentMode === 'pro_only'
                                  ? '2px solid #a855f7'
                                  : '1px solid #26263a',
                              background:
                                currentMode === 'pro_only'
                                  ? 'rgba(168, 85, 247, 0.25)'
                                  : '#141422',
                              color: currentMode === 'pro_only' ? '#e9d5ff' : '#94a3b8',
                              fontSize: '12px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                            }}
                          >
                            <span>👑</span>
                            <span>
                              {isAr ? 'ضمن اشتراك الباقة فقط' : 'Pro Package Only'}
                            </span>
                          </button>
                        </div>

                        {!isHidden && rule.isPro && (
                          <div
                            style={{
                              borderTop: '1px solid #1f1f32',
                              paddingTop: '12px',
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                              gap: '14px',
                            }}
                          >
                            {/* Scope Selector: Access vs Export */}
                            <div>
                              <label
                                style={{
                                  display: 'block',
                                  fontSize: '11px',
                                  color: '#c4b5fd',
                                  fontWeight: 700,
                                  marginBottom: '6px',
                                }}
                              >
                                {isAr
                                  ? '🔒 متى يُطلب الاشتراك أو تُحتسب المحاولة:'
                                  : '🔒 When to Require Pro / Consume Attempt:'}
                              </label>
                              <select
                                value={rule.scope}
                                onChange={(e) =>
                                  handleUpdateProFeatureRule(tool.key, {
                                    scope: e.target.value as ProFeatureScope,
                                  })
                                }
                                style={{
                                  width: '100%',
                                  padding: '7px 10px',
                                  borderRadius: '8px',
                                  background: '#161625',
                                  border: '1px solid #3d3d5c',
                                  color: '#fff',
                                  fontSize: '12px',
                                  fontWeight: 600,
                                }}
                              >
                                <option value="export">
                                  {isAr
                                    ? '⬇ عند التصدير / التحميل فقط (الدخول والمعاينة متاحة)'
                                    : '⬇ On Export / Download Only (Preview allowed)'}
                                </option>
                                <option value="access">
                                  {isAr
                                    ? '🔒 عند الضغط على الزر لفتح الميزة مباشرة'
                                    : '🔒 Immediately on Clicking the Navbar Button'}
                                </option>
                              </select>
                            </div>

                            {/* Free Attempts Configuration */}
                            {rule.allowFreeAttempts && (
                              <div>
                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    marginBottom: '6px',
                                  }}
                                >
                                  <span
                                    style={{
                                      fontSize: '11px',
                                      color: '#fde047',
                                      fontWeight: 800,
                                    }}
                                  >
                                    🎁{' '}
                                    {isAr
                                      ? 'تحديد عدد المحاولات المجانية لكل مستخدم:'
                                      : 'Number of Free Attempts per User:'}
                                  </span>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleResetFeatureAttemptsForTesting(tool.key)
                                    }
                                    style={{
                                      padding: '2px 8px',
                                      borderRadius: '6px',
                                      border: '1px solid #475569',
                                      background: '#1a1a2a',
                                      color: '#cbd5e1',
                                      fontSize: '10px',
                                      cursor: 'pointer',
                                    }}
                                    title={
                                      isAr
                                        ? 'إعادة تصفير محاولات جهازك للتجربة'
                                        : 'Reset trial attempts on this device for testing'
                                    }
                                  >
                                    🔄 {isAr ? 'تصفير المحاولات للتجربة' : 'Reset Attempts'}
                                  </button>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <input
                                    id={`freeAttemptsInput_${tool.key}`}
                                    type="number"
                                    min="1"
                                    max="100"
                                    value={rule.freeAttemptsCount}
                                    onChange={(e) =>
                                      handleUpdateProFeatureRule(tool.key, {
                                        freeAttemptsCount: Math.max(
                                          1,
                                          Number(e.target.value) || 1
                                        ),
                                      })
                                    }
                                    style={{
                                      width: '70px',
                                      padding: '6px 8px',
                                      borderRadius: '8px',
                                      background: '#161625',
                                      border: '1px solid #f59e0b',
                                      color: '#fde047',
                                      fontSize: '13px',
                                      fontWeight: 800,
                                      textAlign: 'center',
                                    }}
                                  />
                                  <span style={{ fontSize: '11px', color: '#9494aa' }}>
                                    {isAr ? 'محاولات مجانية' : 'free attempts'}
                                  </span>

                                  {/* Quick chips */}
                                  <div style={{ display: 'flex', gap: '4px', marginInlineStart: 'auto' }}>
                                    {[1, 2, 3, 5, 10].map((num) => (
                                      <button
                                        key={num}
                                        type="button"
                                        onClick={() =>
                                          handleUpdateProFeatureRule(tool.key, {
                                            freeAttemptsCount: num,
                                          })
                                        }
                                        style={{
                                          padding: '3px 7px',
                                          borderRadius: '5px',
                                          border:
                                            rule.freeAttemptsCount === num
                                              ? '1px solid #f59e0b'
                                              : '1px solid #2e2e42',
                                          background:
                                            rule.freeAttemptsCount === num
                                              ? 'rgba(245, 158, 11, 0.25)'
                                              : '#161624',
                                          color:
                                            rule.freeAttemptsCount === num
                                              ? '#fde047'
                                              : '#cbd5e1',
                                          fontSize: '10px',
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                        }}
                                      >
                                        {num}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Multi-Tier Subscription Plans Configuration (أسبوع / شهر / 3 شهور / سنة) */}
              <div
                style={{
                  background: 'linear-gradient(180deg, #161426 0%, #12121d 100%)',
                  border: '1px solid rgba(245, 158, 11, 0.45)',
                  borderRadius: '14px',
                  padding: '18px',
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
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#fde047' }}>
                      {isAr
                        ? '💳 تحديد باقات وأسعار اشتراك أدوات برو (أسبوع / شهر / 3 شهور / سنة)'
                        : '💳 Configure Pro Subscription Plans & Pricing (Week / Month / 3 Months / Year)'}
                    </h3>
                    <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#a0a0b8' }}>
                      {isAr
                        ? 'حدد المبلغ الخاص بكل باقة (أسبوع، شهر، 3 شهور، سنة) وتحكم في تفعيل أو إخفاء أي باقة. يتم حفظ الأسعار فوراً وظهورها للمستخدمين في نافذة الاشتراك.'
                        : 'Set the custom price for each duration plan (1 Week, 1 Month, 3 Months, 1 Year) and toggle plan visibility.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({
                        ...settings,
                        proPlans: DEFAULT_PRO_PLANS.map((p) => ({ ...p })),
                        proPrice: '15',
                      });
                      showSavedFeedback(
                        'تمت استعادة الأسعار الافتراضية للباقات الأربع ✓',
                        'Default 4-tier pricing restored ✓'
                      );
                    }}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: '1px solid #3f3f5a',
                      background: '#1b1b2c',
                      color: '#cbd5e1',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    🔄 {isAr ? 'استعادة الأسعار الافتراضية' : 'Reset Default Prices'}
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '12px',
                  }}
                >
                  {normalizedPlans.map((plan: any) => (
                    <div
                      key={plan.id}
                      style={{
                        background: plan.enabled ? '#0f0f1a' : 'rgba(15, 15, 26, 0.5)',
                        border: plan.enabled
                          ? '1px solid rgba(245, 158, 11, 0.45)'
                          : '1px solid #252538',
                        borderRadius: '12px',
                        padding: '14px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                        opacity: plan.enabled ? 1 : 0.65,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                        }}
                      >
                        <div style={{ fontWeight: 800, fontSize: '14px', color: '#fde047' }}>
                          👑 {isAr ? plan.nameAr : plan.nameEn}
                        </div>
                        <label
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            fontSize: '11px',
                            color: plan.enabled ? '#6ee7b7' : '#94a3b8',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={plan.enabled}
                            onChange={(e) =>
                              handleUpdateProPlan(plan.id, { enabled: e.target.checked })
                            }
                            style={{ width: '14px', height: '14px', accentColor: '#10b981' }}
                          />
                          <span>{plan.enabled ? (isAr ? 'مفعلة' : 'Active') : isAr ? 'مخفية' : 'Hidden'}</span>
                        </label>
                      </div>

                      <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                        ⏱️ {isAr ? plan.periodAr : plan.periodEn}
                      </div>

                      <div>
                        <label
                          htmlFor={`adminProPlanPrice_${plan.id}`}
                          style={{
                            display: 'block',
                            fontSize: '11px',
                            color: '#c4b5fd',
                            fontWeight: 700,
                            marginBottom: '4px',
                          }}
                        >
                          {isAr
                            ? `💰 سعر الباقة (${settings.proCurrency}):`
                            : `💰 Plan Price (${settings.proCurrency}):`}
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <input
                            id={`adminProPlanPrice_${plan.id}`}
                            type="text"
                            value={plan.price}
                            onChange={(e) =>
                              handleUpdateProPlan(plan.id, { price: e.target.value })
                            }
                            placeholder="15"
                            style={{
                              fontWeight: 800,
                              fontSize: '15px',
                              color: '#fff',
                              background: '#161625',
                              border: '1px solid #7c5cff',
                            }}
                          />
                          <span
                            style={{
                              fontWeight: 800,
                              fontSize: '14px',
                              color: '#fde047',
                              padding: '0 6px',
                            }}
                          >
                            {settings.proCurrency}
                          </span>
                        </div>
                      </div>

                      <div>
                        <label
                          style={{
                            display: 'block',
                            fontSize: '11px',
                            color: '#9494aa',
                            marginBottom: '4px',
                          }}
                        >
                          {isAr ? 'اسم الباقة المعروض:' : 'Display Name:'}
                        </label>
                        <input
                          type="text"
                          value={isAr ? plan.nameAr : plan.nameEn}
                          onChange={(e) =>
                            handleUpdateProPlan(
                              plan.id,
                              isAr ? { nameAr: e.target.value } : { nameEn: e.target.value }
                            )
                          }
                          style={{ fontSize: '12px' }}
                        />
                      </div>

                      <div>
                        <label
                          style={{
                            display: 'block',
                            fontSize: '11px',
                            color: '#9494aa',
                            marginBottom: '4px',
                          }}
                        >
                          {isAr ? 'الشارة الترويجية (اختياري):' : 'Promotional Badge:'}
                        </label>
                        <input
                          type="text"
                          value={(isAr ? plan.badgeAr : plan.badgeEn) || ''}
                          onChange={(e) =>
                            handleUpdateProPlan(
                              plan.id,
                              isAr ? { badgeAr: e.target.value } : { badgeEn: e.target.value }
                            )
                          }
                          placeholder={isAr ? 'مثال: الأكثر طلباً 🔥' : 'e.g. Best Value 👑'}
                          style={{ fontSize: '12px' }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* General Package Title, Currency & Description Settings */}
              <div
                style={{
                  background: '#14141f',
                  border: '1px solid #26263a',
                  borderRadius: '12px',
                  padding: '16px',
                }}
              >
                <h3 style={{ margin: '0 0 12px', fontSize: '15px', color: '#fde047' }}>
                  {isAr
                    ? '👑 الإعدادات العامة لباقة أدوات برو والعملة'
                    : '👑 General Pro Package & Currency Settings'}
                </h3>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: '12px',
                  }}
                >
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', color: '#9494aa', marginBottom: '4px' }}>
                      {isAr ? 'اسم الباقة الرئيسي (بالعربية)' : 'Package Name (Arabic)'}
                    </label>
                    <input
                      type="text"
                      value={settings.proPackageNameAr}
                      onChange={(e) => {
                        onUpdateSettings({ ...settings, proPackageNameAr: e.target.value });
                        showSavedFeedback('تم حفظ اسم الباقة', 'Saved');
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', color: '#9494aa', marginBottom: '4px' }}>
                      {isAr ? 'اسم الباقة الرئيسي (بالإنجليزية)' : 'Package Name (English)'}
                    </label>
                    <input
                      type="text"
                      value={settings.proPackageNameEn}
                      onChange={(e) => {
                        onUpdateSettings({ ...settings, proPackageNameEn: e.target.value });
                        showSavedFeedback('تم حفظ اسم الباقة', 'Saved');
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', color: '#9494aa', marginBottom: '4px' }}>
                      {isAr ? 'العملة المعتمدة لجميع الباقات (مثل: $ أو ج.م أو ر.س)' : 'Currency (e.g. $, EGP, SAR)'}
                    </label>
                    <input
                      type="text"
                      value={settings.proCurrency}
                      onChange={(e) => {
                        onUpdateSettings({ ...settings, proCurrency: e.target.value });
                        showSavedFeedback('تم تحديث العملة', 'Currency updated');
                      }}
                    />
                  </div>
                </div>
                <div style={{ marginTop: '12px' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: '#9494aa', marginBottom: '4px' }}>
                    {isAr ? 'وصف ومميزات الباقة التي تظهر للمستخدم عند طلب الاشتراك:' : 'Package Description:'}
                  </label>
                  <input
                    type="text"
                    value={isAr ? settings.proDescriptionAr : settings.proDescriptionEn}
                    onChange={(e) => {
                      onUpdateSettings(
                        isAr
                          ? { ...settings, proDescriptionAr: e.target.value }
                          : { ...settings, proDescriptionEn: e.target.value }
                      );
                      showSavedFeedback('تم تحديث الوصف', 'Description updated');
                    }}
                  />
                </div>
              </div>

              {/* Formats Allocation: Pro vs Free */}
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
                    marginBottom: '12px',
                  }}
                >
                  <div>
                    <h3 style={{ margin: 0, fontSize: '15px', color: '#fff' }}>
                      {isAr
                        ? 'تحديد الصيغ في أدوات برو (Pro) والصيغ المجانية (Free)'
                        : 'Configure Pro Formats vs Free Formats'}
                    </h3>
                    <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#9494aa' }}>
                      {isAr
                        ? 'ملاحظة: جميع المستخدمين يمكنهم رفع وتجربة ومعاينة أي ملف مجاناً. الصيغ المحددة كـ "أدوات برو" ستطلب الاشتراك عند الضغط على زر (بدء التحويل / التصدير).'
                        : 'Note: All users can upload and preview any file for free. Formats marked as PRO require a subscription when clicking Start Conversion / Export.'}
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => handleSetAllFormatsPro(true)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: '1px solid #f59e0b',
                        background: 'rgba(245, 158, 11, 0.15)',
                        color: '#fde047',
                        fontWeight: 700,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      {isAr ? '👑 جعل كل الصيغ برو' : '👑 Make All Pro'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetAllFormatsPro(false)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: '1px solid #10b981',
                        background: 'rgba(16, 185, 129, 0.15)',
                        color: '#6ee7b7',
                        fontWeight: 700,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      {isAr ? '✅ جعل كل الصيغ مجانية' : '✅ Make All Free'}
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                    gap: '10px',
                  }}
                >
                  {ALL_SUPPORTED_FORMATS.map((fmt) => {
                    const isPro =
                      settings.requireProForAllConversions || settings.proFormats.includes(fmt.key);
                    return (
                      <div
                        key={fmt.key}
                        onClick={() => handleToggleFormatPro(fmt.key)}
                        style={{
                          padding: '12px',
                          borderRadius: '10px',
                          border: isPro ? '1px solid rgba(245, 158, 11, 0.5)' : '1px solid #26263a',
                          background: isPro ? 'rgba(245, 158, 11, 0.08)' : '#101018',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '13px', color: '#fff' }}>
                            {isAr ? fmt.labelAr : fmt.labelEn}
                          </div>
                          <div style={{ fontSize: '11px', color: '#8a8aa2', marginTop: '2px' }}>
                            .{fmt.key.toUpperCase()}
                          </div>
                        </div>

                        <span
                          style={{
                            padding: '4px 10px',
                            borderRadius: '99px',
                            fontSize: '11px',
                            fontWeight: 700,
                            background: isPro ? '#f59e0b' : 'rgba(16, 185, 129, 0.2)',
                            color: isPro ? '#000' : '#34d399',
                            border: isPro ? 'none' : '1px solid #10b981',
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                          }}
                        >
                          {isPro ? (isAr ? '👑 أدوات برو' : '👑 PRO') : isAr ? '✅ مجاني' : '✅ FREE'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
  );
}
