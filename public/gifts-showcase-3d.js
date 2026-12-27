(function () {
  'use strict';
  if (window.__GIFTS_SHOWCASE_3D_INIT__) return;
  window.__GIFTS_SHOWCASE_3D_INIT__ = true;

  var MODAL_ID = 'sc3dModal';
  var STYLE_ID = 'sc3dStyles';
  var PHONE_W = 460;
  var PHONE_H = 940;
  var SCREEN_INSET_X = 18;
  var SCREEN_INSET_Y = 18;
  var SCREEN_W = PHONE_W - SCREEN_INSET_X * 2;
  var SCREEN_H = PHONE_H - SCREEN_INSET_Y * 2;

  var ASPECT_MAP = {
    '16:9': { w: 16, h: 9, labelAr: '16:9 عريض', labelEn: '16:9 Wide' },
    '9:16': { w: 9, h: 16, labelAr: '9:16 جوال', labelEn: '9:16 Portrait' },
    '1:1': { w: 1, h: 1, labelAr: '1:1 مربع', labelEn: '1:1 Square' },
    '4:5': { w: 4, h: 5, labelAr: '4:5 بورتريه', labelEn: '4:5 Social' },
  };

  var STAGE_PRESETS = {
    midnight: {
      labelAr: 'ليلي فاخر',
      labelEn: 'Midnight Studio',
      mode: 'grad',
      c1: '#070b15',
      c2: '#1a2342',
      glowColor: '#7c5cff',
    },
    royalGold: {
      labelAr: 'ذهبي ملكي',
      labelEn: 'Royal Gold',
      mode: 'grad',
      c1: '#151008',
      c2: '#3f2a0e',
      glowColor: '#f5b942',
    },
    amethyst: {
      labelAr: 'تاج أرجواني',
      labelEn: 'Amethyst Crown',
      mode: 'grad',
      c1: '#12081f',
      c2: '#3b155e',
      glowColor: '#d946ef',
    },
    emerald: {
      labelAr: 'زمردي عميق',
      labelEn: 'Emerald Night',
      mode: 'grad',
      c1: '#051614',
      c2: '#0f3d35',
      glowColor: '#22d3a7',
    },
    arctic: {
      labelAr: 'أبيض استوديو',
      labelEn: 'Arctic Studio',
      mode: 'grad',
      c1: '#f4f7fb',
      c2: '#dfe7f3',
      glowColor: '#60a5fa',
    },
    transparent: {
      labelAr: 'خلفية شفافة',
      labelEn: 'Transparent',
      mode: 'tr',
      c1: '#0b0e17',
      c2: '#0b0e17',
      glowColor: '#f5b942',
    },
  };

  var FRAME_FINISHES = {
    titanium: {
      labelAr: 'تيتانيوم داكن',
      labelEn: 'Dark Titanium',
      edgeDark: '#161a23',
      edgeMid: '#3a4254',
      edgeLight: '#7b879e',
      rimTint: 'rgba(220,232,255,0.22)',
      sideEdge: '#272e3d',
      sideSpec: '#5a6680',
    },
    gold: {
      labelAr: 'ذهبي ملكي',
      labelEn: 'Royal Gold',
      edgeDark: '#4d3712',
      edgeMid: '#c69539',
      edgeLight: '#ffe79e',
      rimTint: 'rgba(255,222,130,0.45)',
      sideEdge: '#9b7223',
      sideSpec: '#f7d478',
    },
    silver: {
      labelAr: 'فضي بلاتيني',
      labelEn: 'Platinum Silver',
      edgeDark: '#566070',
      edgeMid: '#c8d0dc',
      edgeLight: '#ffffff',
      rimTint: 'rgba(255,255,255,0.52)',
      sideEdge: '#9da6b5',
      sideSpec: '#eef3fb',
    },
    violet: {
      labelAr: 'أرجواني معدني',
      labelEn: 'Violet Alloy',
      edgeDark: '#1c1230',
      edgeMid: '#583899',
      edgeLight: '#b99cff',
      rimTint: 'rgba(196,160,255,0.36)',
      sideEdge: '#3e266d',
      sideSpec: '#8d6ce0',
    },
  };

  var LAYOUT_PRESETS = {
    royalTriple: {
      labelAr: 'ملكي متوازن 3D',
      labelEn: 'Royal 3D Stage',
      angle: 22,
      spacing: 1.0,
      heroScale: 0.94,
      sideScale: 0.80,
    },
    wideCinema: {
      labelAr: 'عريض سينمائي',
      labelEn: 'Wide Cinema',
      angle: 26,
      spacing: 1.18,
      heroScale: 0.90,
      sideScale: 0.82,
    },
    tightStack: {
      labelAr: 'تداخل فخم',
      labelEn: 'Dynamic Overlap',
      angle: 28,
      spacing: 0.80,
      heroScale: 0.97,
      sideScale: 0.77,
    },
    cleanFront: {
      labelAr: 'واجهة أمامية',
      labelEn: 'Clean Front',
      angle: 10,
      spacing: 1.05,
      heroScale: 0.92,
      sideScale: 0.85,
    },
  };

  var SHOWCASE_TEMPLATES = [
    {
      id: 'royalGoldHero',
      labelAr: 'ذهبي ملكي',
      labelEn: 'Royal Gold',
      phones: 1,
      stage: 'royalGold',
      finish: 'gold',
      layout: 'cleanFront',
      glowIntensity: 0.78,
      shadowIntensity: 0.76,
      reflectionIntensity: 0.36,
      sheenIntensity: 0.42,
      sparkleIntensity: 0.45,
      swatch: 'linear-gradient(135deg,#3f2a0e,#f5b942)',
    },
    {
      id: 'midnightHero',
      labelAr: 'تيتانيوم ليلي',
      labelEn: 'Midnight Titanium',
      phones: 1,
      stage: 'midnight',
      finish: 'titanium',
      layout: 'royalTriple',
      glowIntensity: 0.68,
      shadowIntensity: 0.74,
      reflectionIntensity: 0.34,
      sheenIntensity: 0.34,
      sparkleIntensity: 0.32,
      swatch: 'linear-gradient(135deg,#070b15,#7c5cff)',
    },
    {
      id: 'amethystHero',
      labelAr: 'تاج أرجواني',
      labelEn: 'Amethyst Crown',
      phones: 1,
      stage: 'amethyst',
      finish: 'violet',
      layout: 'royalTriple',
      glowIntensity: 0.8,
      shadowIntensity: 0.72,
      reflectionIntensity: 0.36,
      sheenIntensity: 0.38,
      sparkleIntensity: 0.48,
      swatch: 'linear-gradient(135deg,#12081f,#d946ef)',
    },
    {
      id: 'emeraldHero',
      labelAr: 'زمردي عميق',
      labelEn: 'Emerald Night',
      phones: 1,
      stage: 'emerald',
      finish: 'silver',
      layout: 'cleanFront',
      glowIntensity: 0.7,
      shadowIntensity: 0.72,
      reflectionIntensity: 0.34,
      sheenIntensity: 0.36,
      sparkleIntensity: 0.36,
      swatch: 'linear-gradient(135deg,#051614,#22d3a7)',
    },
    {
      id: 'arcticHero',
      labelAr: 'أبيض استوديو',
      labelEn: 'Arctic Studio',
      phones: 1,
      stage: 'arctic',
      finish: 'silver',
      layout: 'cleanFront',
      glowIntensity: 0.38,
      shadowIntensity: 0.48,
      reflectionIntensity: 0.24,
      sheenIntensity: 0.3,
      sparkleIntensity: 0.14,
      swatch: 'linear-gradient(135deg,#f4f7fb,#60a5fa)',
    },
    {
      id: 'transparentHero',
      labelAr: 'شفاف للمونتاج',
      labelEn: 'Transparent Cutout',
      phones: 1,
      stage: 'transparent',
      finish: 'titanium',
      layout: 'cleanFront',
      glowIntensity: 0.0,
      shadowIntensity: 0.45,
      reflectionIntensity: 0.0,
      sheenIntensity: 0.28,
      sparkleIntensity: 0.0,
      swatch: 'repeating-conic-gradient(#1f2937 0% 25%,#334155 0% 50%) 50% / 12px 12px',
    },
    {
      id: 'duoStudio',
      labelAr: 'ثنائي استوديو',
      labelEn: 'Duo Studio',
      phones: 2,
      stage: 'midnight',
      finish: 'titanium',
      layout: 'wideCinema',
      glowIntensity: 0.7,
      shadowIntensity: 0.74,
      reflectionIntensity: 0.32,
      sheenIntensity: 0.34,
      sparkleIntensity: 0.34,
      swatch: 'linear-gradient(135deg,#0f172a,#38bdf8)',
    },
    {
      id: 'royalTriple',
      labelAr: 'ثلاثي ملكي',
      labelEn: 'Royal Triple',
      phones: 3,
      stage: 'amethyst',
      finish: 'gold',
      layout: 'royalTriple',
      glowIntensity: 0.76,
      shadowIntensity: 0.78,
      reflectionIntensity: 0.36,
      sheenIntensity: 0.38,
      sparkleIntensity: 0.42,
      swatch: 'linear-gradient(135deg,#2e1065,#f5b942)',
    },
  ];

  var SPARKLES = Array.from({ length: 28 }, function (_, i) {
    var seed = (i + 1) * 9301 + 49297;
    var r1 = ((seed % 233280) / 233280);
    var r2 = (((seed * 7) % 233280) / 233280);
    var r3 = (((seed * 13) % 233280) / 233280);
    return {
      x: r1,
      y: r2,
      size: 1.4 + r3 * 3.4,
      speed: 0.25 + r1 * 0.55,
      phase: r2 * Math.PI * 2,
      isCross: i % 4 === 0,
    };
  });

  var STRINGS = {
    ar: {
      modalTitle: 'PRO MAX — عرض الهدايا داخل هواتف 3D',
      modalSub: 'اعرض 1 إلى 3 هدايا متحركة داخل هواتف ذكية بتصميم ثلاثي الأبعاد حقيقي وتصدير عالي الجودة',
      uploadBtn: '➕ رفع MP4 / SVGA للهواتف',
      autoAssign: 'تعيين تلقائي للهدايا',
      closeBtn: 'إغلاق',
      playBtn: 'تشغيل',
      pauseBtn: 'إيقاف مؤقت',
      restartBtn: 'إعادة',
      soundOn: '🔊 الصوت يعمل',
      soundOff: '🔇 مكتوم',
      emptyHintTitle: 'أضف هدايا (MP4 / SVGA / VAP / PAG / Lottie / GIF) لبدء العرض ثلاثي الأبعاد',
      emptyHintSub: 'يمكنك رفع هدية واحدة أو 3 هدايا مختلفة مباشرة من هنا أو اختيارها من استوديو الهدايا',
      secPhones: 'الهواتف والهدايا',
      phoneCountLbl: 'عدد الهواتف في العرض:',
      count1: '1 هاتف',
      count2: '2 هاتفان',
      count3: '3 هواتف',
      slotCenter: 'الأوسط (الرئيسي)',
      slotLeft: 'الهاتف الأيسر',
      slotRight: 'الهاتف الأيمن',
      giftSelectLbl: 'الهدية المعروضة',
      noGiftOpt: '— بدون هدية (شاشة جاهزة) —',
      fitLbl: 'ملاءمة الهدية داخل الشاشة',
      fitContain: 'كاملة مع حفظ الأبعاد والشفافية',
      fitCover: 'ملء الشاشة بالكامل',
      giftScaleLbl: 'حجم الهدية',
      giftOffsetYLbl: 'الإزاحة الرأسية',
      giftOffsetXLbl: 'الإزاحة الأفقية',
      sec3d: 'التنسيق ثلاثي الأبعاد والإطار',
      layoutPresetLbl: 'نمط التوزيع التلقائي',
      angleLbl: 'زاوية الهواتف الجانبية',
      spacingLbl: 'المسافة بين الهواتف',
      heroScaleLbl: 'حجم الهاتف الأوسط',
      sideScaleLbl: 'حجم الهواتف الجانبية',
      finishLbl: 'مادة إطار الهاتف',
      wallpaperLbl: 'خلفية شاشة الهاتف',
      wpStage: 'تطابق الخلفية',
      wpMain: 'خلفية الاستوديو الرئيسية (داخل الموبايل)',
      wpObsidian: 'أسود ليلي عميق',
      wpRoyal: 'بنفسجي ملكي',
      wpGoldNoir: 'أسود بلمسة ذهبية',
      wpLight: 'أبيض صافي',
      wpTransparent: 'شفافة بالكامل',
      islandLbl: 'الجزيرة التفاعلية وشريط الحالة',
      floatLbl: 'حركة طفو ثلاثية الأبعاد',
      secBgFx: 'الخلفية والإضاءة والظلال',
      aspectLbl: 'أبعاد التصميم',
      bgPresetLbl: 'خلفية المسرح',
      bgC1Lbl: 'لون 1',
      bgC2Lbl: 'لون 2',
      bgUploadLbl: '🖼 رفع صورة خلفية',
      bgClearImg: 'مسح الصورة',
      glowIntLbl: 'الإضاءة الخلفية للهاتف الرئيسي',
      glowColorLbl: 'لون التوهج',
      shadowIntLbl: 'الظلال الأرضية',
      reflectIntLbl: 'انعكاس الأرضية الزجاجي',
      sheenIntLbl: 'لمعة زجاج الشاشة',
      sparkleIntLbl: 'جزيئات البريق المحيطة',
      secExport: 'التصدير عالي الجودة',
      resLbl: 'الدقة',
      fpsLbl: 'معدل الإطارات',
      durLbl: 'المدة',
      durAuto: 'تلقائي (مدة الهدايا)',
      exportMp4Btn: '⬇ تصدير فيديو MP4 عالي الجودة',
      exportPngBtn: '🖼 تصدير صورة PNG فائقة الدقة',
      cancelExport: 'إيقاف التصدير',
      preparing: 'جاري تجهيز الهدايا وإطارات العرض...',
      encodingFrame: 'جاري ترميز الإطار',
      finalizing: 'جاري دمج الصوت وإنهاء الملف...',
      doneExportMp4: 'تم تصدير فيديو عرض الهواتف 3D بنجاح!',
      doneExportPng: 'تم حفظ صورة عرض الهواتف بجودة فائقة!',
      needGiftFirst: 'يرجى رفع أو اختيار هدية واحدة على الأقل قبل التصدير',
      triggerBtnTxt: 'عرض 3D برو ماكس',
      activeSlotBadge: 'نشط',
      linkMainLbl: 'ربط تلقائي مع التصدير الرئيسي',
      linkMainSub: 'عند التفعيل سيتم تصدير كل الفيديوهات والصور من الواجهة الرئيسية بهذا الشكل',
      applyToMainBtn: '✅ اعتماد الشكل والعودة للتصدير الرئيسي',
      headerLinkOn: '3D تلقائي ✓',
      headerLinkOff: '3D تلقائي',
      toastLinkOn: '📲 تم ربط عرض 3D بالتصدير الرئيسي — اضغط تصدير في الواجهة الأساسية',
      toastLinkOff: 'تم إيقاف ربط عرض 3D عن التصدير الرئيسي (العودة للوضع العادي)',
      toastApplied: '✅ تم اعتماد شكل 3D وربطه بالتصدير الرئيسي — اضغط زر التصدير الآن!',
      syncWmLbl: 'تطبيق العلامة المائية من الواجهة الرئيسية',
      wmPlaceLbl: 'مكان العلامة المائية',
      wmPlaceInside: 'داخل شاشة الموبايل (احترافي)',
      wmPlaceOutside: 'على كامل التصميم',
      wmPlaceBoth: 'داخل الموبايل + خارجياً',
      syncBgLbl: 'مزامنة الخلفية المرفوعة داخل الموبايل',
      exportAudioLbl: 'حفظ الصوت الأصلي داخل الفيديو',
      combineSelLbl: 'دمج المحدد (2–3 هدايا) في فيديو واحد',
      toastFitAll: '✅ تم تطبيق وضع التكبير/الملء على جميع الهواتف والملفات',
      batchModeLbl: 'سلوك التصدير لكل هدية (منفصل)',
      batchModeSmart: 'تلقائي ذكي (الهدية في الرئيسي + حفظ الجانبي)',
      batchModeSingle: 'كل هدية داخل هاتف واحد منفصل',
      batchModeKeep: 'نفس توزيع الهواتف المختار دائماً',
      fullscreenBtn: '⛶ ملء الشاشة',
      exitFullscreenBtn: '🗗 تصغير الشاشة',
      toggleSideHide: '◧ إخفاء الإعدادات',
      toggleSideShow: '◨ إظهار الإعدادات',
      mobTabStage: '📱 عرض 3D',
      mobTabControls: '🎛 الإعدادات',
      mobTabSplit: '◫ الكل',
      resetTransformBtn: '↺ ضبط',
      canvasHint: 'اسحب لتحريك الهدية • التمرير للتكبير • دبل كليك لإعادة الضبط',
    },
    en: {
      modalTitle: 'PRO MAX — 3D Smartphone Gift Showcase',
      modalSub: 'Showcase 1 to 3 animated gifts inside realistic 3D smartphones with crisp studio export',
      uploadBtn: '➕ Upload MP4 / SVGA to Phones',
      autoAssign: 'Auto-Fill Phones',
      closeBtn: 'Close',
      playBtn: 'Play',
      pauseBtn: 'Pause',
      restartBtn: 'Restart',
      soundOn: '🔊 Audio On',
      soundOff: '🔇 Muted',
      emptyHintTitle: 'Upload gifts (MP4 / SVGA / VAP / PAG / Lottie / GIF) to start the 3D showcase',
      emptyHintSub: 'Upload 1, 2, or 3 gifts directly here or pick existing items from Gifts Studio',
      secPhones: 'Phones & Gifts',
      phoneCountLbl: 'Phone Count:',
      count1: '1 Phone',
      count2: '2 Phones',
      count3: '3 Phones',
      slotCenter: 'Center (Hero)',
      slotLeft: 'Left Phone',
      slotRight: 'Right Phone',
      giftSelectLbl: 'Gift Source',
      noGiftOpt: '— Empty Screen —',
      fitLbl: 'Screen Fit Mode',
      fitContain: 'Preserve Alpha & Aspect Ratio',
      fitCover: 'Fill Screen (Cover)',
      giftScaleLbl: 'Gift Scale',
      giftOffsetYLbl: 'Vertical Offset',
      giftOffsetXLbl: 'Horizontal Offset',
      sec3d: '3D Stage & Device Finish',
      layoutPresetLbl: 'Auto 3D Layout',
      angleLbl: 'Side Phone Angle',
      spacingLbl: 'Phone Spacing',
      heroScaleLbl: 'Center Hero Size',
      sideScaleLbl: 'Side Phones Scale',
      finishLbl: 'Chassis Finish',
      wallpaperLbl: 'Phone Screen Backdrop',
      wpStage: 'Match Stage',
      wpMain: 'Main Studio Background (Inside Phone)',
      wpObsidian: 'Deep Obsidian',
      wpRoyal: 'Royal Violet',
      wpGoldNoir: 'Gold Noir',
      wpLight: 'Pure Light',
      wpTransparent: 'Full Transparent',
      islandLbl: 'Dynamic Island & Status Bar',
      floatLbl: '3D Floating Motion',
      secBgFx: 'Background, Lighting & Shadows',
      aspectLbl: 'Canvas Aspect Ratio',
      bgPresetLbl: 'Stage Background',
      bgC1Lbl: 'Color 1',
      bgC2Lbl: 'Color 2',
      bgUploadLbl: '🖼 Custom BG Image',
      bgClearImg: 'Clear Image',
      glowIntLbl: 'Hero Rim Glow',
      glowColorLbl: 'Glow Color',
      shadowIntLbl: 'Floor Drop Shadows',
      reflectIntLbl: 'Mirror Floor Reflection',
      sheenIntLbl: 'OLED Glass Sheen',
      sparkleIntLbl: 'Ambient Sparkles',
      secExport: 'High-Quality Export',
      resLbl: 'Resolution',
      fpsLbl: 'Frame Rate',
      durLbl: 'Duration',
      durAuto: 'Auto (Gift Duration)',
      exportMp4Btn: '⬇ Export High-Quality MP4 Video',
      exportPngBtn: '🖼 Export Ultra-HD PNG Frame',
      cancelExport: 'Cancel Export',
      preparing: 'Preparing slot media players...',
      encodingFrame: 'Encoding frame',
      finalizing: 'Muxing audio & finalizing file...',
      doneExportMp4: '3D Mobile Showcase MP4 exported!',
      doneExportPng: 'High-resolution PNG snapshot saved!',
      needGiftFirst: 'Please upload or select at least 1 gift before exporting',
      triggerBtnTxt: '3D Pro Max Showcase',
      activeSlotBadge: 'Active',
      linkMainLbl: 'Auto-link to Main Export',
      linkMainSub: 'When active, every export from the main studio uses this 3D phone design',
      applyToMainBtn: '✅ Apply & Return to Main Export',
      headerLinkOn: '3D Auto ✓',
      headerLinkOff: '3D Auto',
      toastLinkOn: '📲 3D Showcase linked to Main Export — click Export in the main toolbar',
      toastLinkOff: '3D Showcase unlinked from Main Export (normal export restored)',
      toastApplied: '✅ 3D Showcase applied & linked! Click Export in the main toolbar now.',
      syncWmLbl: 'Apply watermark from main studio',
      wmPlaceLbl: 'Watermark Placement',
      wmPlaceInside: 'Inside Phone Screen (Pro)',
      wmPlaceOutside: 'Over Full Stage',
      wmPlaceBoth: 'Inside Phone + Full Stage',
      syncBgLbl: 'Sync uploaded background inside phone',
      exportAudioLbl: 'Preserve original audio in video',
      combineSelLbl: 'Combine selected (2–3 gifts) into 1 video',
      toastFitAll: '✅ Applied fill/scale mode to all phones & uploaded gifts',
      batchModeLbl: 'Batch per-gift export mode',
      batchModeSmart: 'Smart auto (gift in Hero + keep sides)',
      batchModeSingle: 'Each gift in a single Hero phone',
      batchModeKeep: 'Always keep exact phone assignments',
      fullscreenBtn: '⛶ Fullscreen',
      exitFullscreenBtn: '🗗 Exit Fullscreen',
      toggleSideHide: '◧ Hide Controls',
      toggleSideShow: '◨ Show Controls',
      mobTabStage: '📱 3D Stage',
      mobTabControls: '🎛 Controls',
      mobTabSplit: '◫ Both',
      resetTransformBtn: '↺ Reset',
      canvasHint: 'Drag to move gift • Scroll to zoom • Double-click to reset',
    },
  };

  function getBridge() {
    return window.__GIFTS_SHOWCASE_BRIDGE__ || null;
  }

  function lang() {
    var b = getBridge();
    var l = b && typeof b.getLanguage === 'function' ? b.getLanguage() : document.documentElement.lang;
    return l === 'en' ? 'en' : 'ar';
  }

  function tr(key) {
    var l = lang();
    return (STRINGS[l] && STRINGS[l][key]) || STRINGS.ar[key] || key;
  }

  function clamp(v, mn, mx) {
    return Math.max(mn, Math.min(mx, v));
  }

  var state = {
    open: false,
    playing: true,
    muted: true,
    activeSlotTab: 'center', // 'center' | 'left' | 'right'
    phoneCount: 3, // 1 | 2 | 3
    aspect: '16:9', // '16:9' | '9:16' | '1:1' | '4:5'
    layoutPreset: 'royalTriple',
    sideAngleDeg: 22,
    spacing: 1.0,
    heroScale: 0.94,
    sideScale: 0.80,
    finish: 'titanium',
    wallpaper: 'main',
    showIsland: true,
    floatingMotion: true,
    bgPreset: 'midnight',
    bgMode: 'grad', // 'grad' | 'tr' | 'img'
    bgC1: '#070b15',
    bgC2: '#1a2342',
    bgImg: null,
    bgImgUrl: '',
    glowIntensity: 0.65,
    glowColor: '#7c5cff',
    shadowIntensity: 0.72,
    reflectionIntensity: 0.34,
    sheenIntensity: 0.32,
    sparkleIntensity: 0.35,
    exportQuality: '1080', // '720' | '1080' | '1440' | '2160'
    exportFps: 30,
    exportDurSec: 0, // 0 = auto
    exporting: false,
    exportCancel: false,
    linkedToMainExport: false,
    syncMainWatermark: true,
    wmPlacement: 'inside', // 'inside' | 'outside' | 'both'
    syncMainBgInsidePhone: true,
    exportAudio: true,
    combineSelectedInOne: true,
    globalFit: 'contain',
    batchSlotMode: 'smart', // 'smart' | 'single' | 'keep'
    activeTemplateId: '',
    slots: {
      center: { itemId: null, fit: 'contain', scale: 1.0, offsetX: 0, offsetY: 0 },
      left: { itemId: null, fit: 'contain', scale: 1.0, offsetX: 0, offsetY: 0 },
      right: { itemId: null, fit: 'contain', scale: 1.0, offsetX: 0, offsetY: 0 },
    },
  };

  var STORAGE_KEY = 'gifts_studio_showcase3d_v1';
  var exportLockChain = Promise.resolve();

  function loadPersistedState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return;
      if (typeof p.linkedToMainExport === 'boolean') state.linkedToMainExport = p.linkedToMainExport;
      if (typeof p.syncMainWatermark === 'boolean') state.syncMainWatermark = p.syncMainWatermark;
      if (p.wmPlacement === 'inside' || p.wmPlacement === 'outside' || p.wmPlacement === 'both') state.wmPlacement = p.wmPlacement;
      if (typeof p.syncMainBgInsidePhone === 'boolean') state.syncMainBgInsidePhone = p.syncMainBgInsidePhone;
      if (typeof p.exportAudio === 'boolean') state.exportAudio = p.exportAudio;
      if (typeof p.combineSelectedInOne === 'boolean') state.combineSelectedInOne = p.combineSelectedInOne;
      if (p.batchSlotMode === 'smart' || p.batchSlotMode === 'single' || p.batchSlotMode === 'keep') {
        state.batchSlotMode = p.batchSlotMode;
      }
      if (typeof p.activeTemplateId === 'string') state.activeTemplateId = p.activeTemplateId;
      if (p.phoneCount === 1 || p.phoneCount === 2 || p.phoneCount === 3) state.phoneCount = p.phoneCount;
      if (p.aspect && ASPECT_MAP[p.aspect]) state.aspect = p.aspect;
      if (p.layoutPreset && LAYOUT_PRESETS[p.layoutPreset]) state.layoutPreset = p.layoutPreset;
      if (Number.isFinite(Number(p.sideAngleDeg))) state.sideAngleDeg = clamp(Number(p.sideAngleDeg), 0, 40);
      if (Number.isFinite(Number(p.spacing))) state.spacing = clamp(Number(p.spacing), 0.65, 1.4);
      if (Number.isFinite(Number(p.heroScale))) state.heroScale = clamp(Number(p.heroScale), 0.65, 1.15);
      if (Number.isFinite(Number(p.sideScale))) state.sideScale = clamp(Number(p.sideScale), 0.55, 1.0);
      if (p.finish && FRAME_FINISHES[p.finish]) state.finish = p.finish;
      if (typeof p.wallpaper === 'string' && p.wallpaper) state.wallpaper = p.wallpaper;
      if (typeof p.showIsland === 'boolean') state.showIsland = p.showIsland;
      if (typeof p.floatingMotion === 'boolean') state.floatingMotion = p.floatingMotion;
      if (p.bgPreset && STAGE_PRESETS[p.bgPreset]) state.bgPreset = p.bgPreset;
      if (p.bgMode === 'grad' || p.bgMode === 'tr') state.bgMode = p.bgMode;
      if (typeof p.bgC1 === 'string' && /^#[0-9a-f]{3,8}$/i.test(p.bgC1)) state.bgC1 = p.bgC1;
      if (typeof p.bgC2 === 'string' && /^#[0-9a-f]{3,8}$/i.test(p.bgC2)) state.bgC2 = p.bgC2;
      if (typeof p.glowColor === 'string' && /^#[0-9a-f]{3,8}$/i.test(p.glowColor)) state.glowColor = p.glowColor;
      if (Number.isFinite(Number(p.glowIntensity))) state.glowIntensity = clamp(Number(p.glowIntensity), 0, 1);
      if (Number.isFinite(Number(p.shadowIntensity))) state.shadowIntensity = clamp(Number(p.shadowIntensity), 0, 1);
      if (Number.isFinite(Number(p.reflectionIntensity))) state.reflectionIntensity = clamp(Number(p.reflectionIntensity), 0, 1);
      if (Number.isFinite(Number(p.sheenIntensity))) state.sheenIntensity = clamp(Number(p.sheenIntensity), 0, 1);
      if (Number.isFinite(Number(p.sparkleIntensity))) state.sparkleIntensity = clamp(Number(p.sparkleIntensity), 0, 1);
      if (p.exportQuality === '720' || p.exportQuality === '1080' || p.exportQuality === '1440' || p.exportQuality === '2160') {
        state.exportQuality = p.exportQuality;
      }
      if (Number.isFinite(Number(p.exportFps))) state.exportFps = clamp(Number(p.exportFps), 24, 60);
      if (Number.isFinite(Number(p.exportDurSec))) state.exportDurSec = clamp(Number(p.exportDurSec), 0, 60);
      if (p.globalFit === 'cover' || p.globalFit === 'contain') {
        state.globalFit = p.globalFit;
      }
      if (p.slots && typeof p.slots === 'object') {
        ['center', 'left', 'right'].forEach(function (k) {
          var s = p.slots[k];
          if (!s || typeof s !== 'object') return;
          state.slots[k].fit = p.globalFit === 'cover' || p.globalFit === 'contain' ? p.globalFit : (s.fit === 'cover' ? 'cover' : 'contain');
          if (Number.isFinite(Number(s.scale))) state.slots[k].scale = clamp(Number(s.scale), 0.45, 1.65);
          if (Number.isFinite(Number(s.offsetX))) state.slots[k].offsetX = clamp(Number(s.offsetX), -140, 140);
          if (Number.isFinite(Number(s.offsetY))) state.slots[k].offsetY = clamp(Number(s.offsetY), -200, 200);
        });
      }
      if (!p.globalFit && p.slots && p.slots.center && p.slots.center.fit === 'cover') {
        state.globalFit = 'cover';
        state.slots.left.fit = 'cover';
        state.slots.right.fit = 'cover';
      }
    } catch (e) {}
  }

  function savePersistedState() {
    try {
      var payload = {
        linkedToMainExport: !!state.linkedToMainExport,
        syncMainWatermark: !!state.syncMainWatermark,
        wmPlacement: state.wmPlacement,
        syncMainBgInsidePhone: !!state.syncMainBgInsidePhone,
        exportAudio: !!state.exportAudio,
        combineSelectedInOne: !!state.combineSelectedInOne,
        globalFit: state.globalFit === 'cover' ? 'cover' : 'contain',
        batchSlotMode: state.batchSlotMode,
        activeTemplateId: state.activeTemplateId || '',
        phoneCount: state.phoneCount,
        aspect: state.aspect,
        layoutPreset: state.layoutPreset,
        sideAngleDeg: state.sideAngleDeg,
        spacing: state.spacing,
        heroScale: state.heroScale,
        sideScale: state.sideScale,
        finish: state.finish,
        wallpaper: state.wallpaper,
        showIsland: !!state.showIsland,
        floatingMotion: !!state.floatingMotion,
        bgPreset: state.bgPreset,
        bgMode: state.bgMode === 'img' ? 'grad' : state.bgMode,
        bgC1: state.bgC1,
        bgC2: state.bgC2,
        glowColor: state.glowColor,
        glowIntensity: state.glowIntensity,
        shadowIntensity: state.shadowIntensity,
        reflectionIntensity: state.reflectionIntensity,
        sheenIntensity: state.sheenIntensity,
        sparkleIntensity: state.sparkleIntensity,
        exportQuality: state.exportQuality,
        exportFps: state.exportFps,
        exportDurSec: state.exportDurSec,
        slots: {
          center: {
            fit: state.slots.center.fit,
            scale: state.slots.center.scale,
            offsetX: state.slots.center.offsetX,
            offsetY: state.slots.center.offsetY,
          },
          left: {
            fit: state.slots.left.fit,
            scale: state.slots.left.scale,
            offsetX: state.slots.left.offsetX,
            offsetY: state.slots.left.offsetY,
          },
          right: {
            fit: state.slots.right.fit,
            scale: state.slots.right.scale,
            offsetX: state.slots.right.offsetX,
            offsetY: state.slots.right.offsetY,
          },
        },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {}
  }

  var _persistTimer = 0;
  function markCustomizedAndPersist(autoLink) {
    var linkChanged = false;
    if (autoLink && !state.linkedToMainExport) {
      state.linkedToMainExport = true;
      linkChanged = true;
    }
    markDirty();
    if (_persistTimer) clearTimeout(_persistTimer);
    _persistTimer = setTimeout(function () {
      _persistTimer = 0;
      savePersistedState();
    }, 140);
    if (linkChanged) {
      syncHeaderLinkUi();
      var chk = document.getElementById('sc3dLinkMainChk');
      if (chk) chk.checked = true;
      var bar = document.getElementById('sc3dLinkBar');
      if (bar) bar.classList.add('on');
    }
  }

  function syncHeaderLinkUi() {
    var on = !!state.linkedToMainExport;
    var tBtn = document.getElementById('showcase3dExportToggleBtn');
    var tTxt = document.getElementById('showcase3dExpTxt');
    var oBtn = document.getElementById('showcase3dOpenBtn');
    var oTxt = document.getElementById('showcase3dOpenTxt');
    if (tBtn) tBtn.classList.toggle('wm-on', on);
    if (tTxt) tTxt.textContent = on ? tr('headerLinkOn') : tr('headerLinkOff');
    if (oBtn) oBtn.classList.toggle('sc3d-linked', on);
    if (oTxt) oTxt.textContent = tr('triggerBtnTxt');
    var tplBtn = document.getElementById('showcase3dTplBtn');
    var tplTxt = document.getElementById('showcase3dTplTxt');
    if (tplBtn) tplBtn.classList.toggle('wm-on', on && !!state.activeTemplateId);
    if (tplTxt) {
      var activeTpl = on && state.activeTemplateId ? SHOWCASE_TEMPLATES.find(function (t) { return t.id === state.activeTemplateId; }) : null;
      var isEn = lang() === 'en';
      tplTxt.textContent = activeTpl
        ? (isEn ? activeTpl.labelEn : activeTpl.labelAr) + ' ▾'
        : (isEn ? '3D Templates ▾' : 'قوالب 3D ▾');
    }
    var b = getBridge();
    if (b && typeof b.refreshMainExportUi === 'function') {
      try { b.refreshMainExportUi(); } catch (e) {}
    }
  }

  function setLinkedToMainExport(next, silent) {
    state.linkedToMainExport = !!next;
    savePersistedState();
    syncHeaderLinkUi();
    var chk = document.getElementById('sc3dLinkMainChk');
    if (chk) chk.checked = state.linkedToMainExport;
    var bar = document.getElementById('sc3dLinkBar');
    if (bar) bar.classList.toggle('on', state.linkedToMainExport);
    if (!silent) {
      var b = getBridge();
      b && b.toast && b.toast(state.linkedToMainExport ? tr('toastLinkOn') : tr('toastLinkOff'));
    }
  }

  function ensureOffHostsBin() {
    var bin = document.getElementById('sc3dOffHosts');
    if (!bin) {
      bin = document.createElement('div');
      bin.id = 'sc3dOffHosts';
      bin.setAttribute('aria-hidden', 'true');
      bin.style.cssText = 'position:fixed;left:-99999px;top:-99999px;width:480px;height:480px;opacity:0.001;pointer-events:none;overflow:hidden';
      document.body.appendChild(bin);
    }
    return bin;
  }

  loadPersistedState();

  var runtime = {
    players: { center: null, left: null, right: null },
    hosts: { center: null, left: null, right: null },
    loadedIds: { center: null, left: null, right: null },
    loadTokens: { center: 0, left: 0, right: 0 },
    deterministicSlots: { center: false, left: false, right: false },
    stepInFlight: { center: false, left: false, right: false },
    phoneBuffers: { center: null, left: null, right: null },
    rafId: 0,
    lastTickMs: 0,
    lastTimerUiMs: 0,
    clockSec: 0,
    seeking: false,
    sideCollapsed: false,
    mobViewMode: 'split',
    liveAudio: { ctx: null, src: null, gain: null, itemId: null, token: 0 },
    domBuilt: false,
    previewWasPlaying: true,
    sliceBuffer: null,
    dirty: true,
    isExportPass: false,
    cachedItemsMap: null,
    // Static layer caches (huge FPS boost)
    stageCache: null,
    stageCacheKey: '',
    glowSprite: null,
    glowSpriteKey: '',
    sparkleSprite: null,
    sparkleSpriteKey: '',
    chassisCache: null,
    chassisCacheKey: '',
    glassCache: null,
    glassCacheKey: '',
    wpCache: null,
    wpCacheKey: '',
    wmPhoneCache: null,
    wmPhoneCacheKey: '',
    wmOuterCache: null,
    wmOuterCacheKey: '',
    seqPrevCv: null,
  };

  function markDirty() {
    runtime.dirty = true;
  }

  function invalidateItemsCache() {
    runtime.cachedItemsMap = null;
    runtime.dirty = true;
  }

  function getActiveSlotKeys() {
    if (state.phoneCount === 1) return ['center'];
    if (state.phoneCount === 2) return ['left', 'center'];
    return ['left', 'right', 'center']; // center drawn last (frontmost)
  }

  function applyLayoutDefaultsForCount(count) {
    var preset = LAYOUT_PRESETS[state.layoutPreset] || LAYOUT_PRESETS.royalTriple;
    if (count === 1) {
      state.heroScale = 0.96;
      state.sideAngleDeg = 0;
    } else if (count === 2) {
      state.heroScale = clamp(preset.heroScale, 0.84, 0.98);
      state.sideScale = clamp(preset.sideScale + 0.06, 0.72, 0.96);
      state.sideAngleDeg = clamp(preset.angle - 4, 8, 32);
      state.spacing = clamp(preset.spacing, 0.85, 1.3);
    } else {
      state.heroScale = preset.heroScale;
      state.sideScale = preset.sideScale;
      state.sideAngleDeg = preset.angle;
      state.spacing = preset.spacing;
    }
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function getPhoneBuffer(slotKey) {
    var cv = runtime.phoneBuffers[slotKey];
    if (!cv) {
      cv = document.createElement('canvas');
      cv.width = PHONE_W;
      cv.height = PHONE_H;
      runtime.phoneBuffers[slotKey] = cv;
    }
    return cv;
  }

  function getSliceBuffer(w, h) {
    var cv = runtime.sliceBuffer;
    if (!cv) {
      cv = document.createElement('canvas');
      runtime.sliceBuffer = cv;
    }
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    return cv;
  }

  function getMediaSize(src, it) {
    if (!src) return { w: (it && it.w) || 512, h: (it && it.h) || 512 };
    var w = src.videoWidth || src.displayWidth || src.naturalWidth || src.width || (it && it.w) || 512;
    var h = src.videoHeight || src.displayHeight || src.naturalHeight || src.height || (it && it.h) || 512;
    return { w: Math.max(1, w), h: Math.max(1, h) };
  }

  function getMainBgVersionSafe() {
    var b = getBridge();
    if (!b || typeof b.getMainBgVersion !== 'function') return '';
    try { return String(b.getMainBgVersion() || ''); } catch (e) { return ''; }
  }

  function getMainWmVersionSafe() {
    var b = getBridge();
    if (!b || typeof b.getMainWmVersion !== 'function') return '0';
    try { return String(b.getMainWmVersion() || '0'); } catch (e) { return '0'; }
  }

  function getMainBgStateSafe() {
    var b = getBridge();
    if (!b || typeof b.getMainBgState !== 'function') return null;
    try { return b.getMainBgState(); } catch (e) { return null; }
  }

  function shouldUseMainBgInsidePhone() {
    if (state.wallpaper === 'main') return true;
    if (state.syncMainBgInsidePhone) {
      var mbs = getMainBgStateSafe();
      if (mbs && mbs.mode === 'img' && mbs.img && (mbs.img.naturalWidth || mbs.img.width)) {
        return true;
      }
    }
    return false;
  }

  function isLightPhoneBackdrop() {
    if (state.wallpaper === 'light') return true;
    if (shouldUseMainBgInsidePhone()) {
      var mbs = getMainBgStateSafe();
      if (mbs && (mbs.mode === 'color' || mbs.mode === 'grad') && mbs.c1) {
        var h = String(mbs.c1).replace('#', '');
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
        var r = parseInt(h.slice(0, 2), 16) || 0;
        var g = parseInt(h.slice(2, 4), 16) || 0;
        var bl = parseInt(h.slice(4, 6), 16) || 0;
        return (r * 0.299 + g * 0.587 + bl * 0.114) > 190;
      }
    }
    return false;
  }

  function ensureGlowSprite(colorHex) {
    var key = String(colorHex || '#7c5cff');
    if (runtime.glowSprite && runtime.glowSpriteKey === key) return runtime.glowSprite;
    var sz = 256;
    var cv = runtime.glowSprite || document.createElement('canvas');
    cv.width = sz;
    cv.height = sz;
    var gx = cv.getContext('2d');
    gx.clearRect(0, 0, sz, sz);
    var aura = gx.createRadialGradient(sz * 0.5, sz * 0.5, sz * 0.04, sz * 0.5, sz * 0.5, sz * 0.5);
    aura.addColorStop(0, hexToRgba(key, 0.9));
    aura.addColorStop(0.5, hexToRgba(key, 0.32));
    aura.addColorStop(1, hexToRgba(key, 0));
    gx.fillStyle = aura;
    gx.fillRect(0, 0, sz, sz);
    runtime.glowSprite = cv;
    runtime.glowSpriteKey = key;
    return cv;
  }

  function ensureSparkleSprite(colorHex) {
    var key = String(colorHex || '#f5b942');
    if (runtime.sparkleSprite && runtime.sparkleSpriteKey === key) return runtime.sparkleSprite;
    var sz = 64;
    var cv = runtime.sparkleSprite || document.createElement('canvas');
    cv.width = sz;
    cv.height = sz;
    var gx = cv.getContext('2d');
    gx.clearRect(0, 0, sz, sz);
    var g = gx.createRadialGradient(sz * 0.5, sz * 0.5, 0, sz * 0.5, sz * 0.5, sz * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, hexToRgba(key, 0.62));
    g.addColorStop(1, hexToRgba(key, 0));
    gx.fillStyle = g;
    gx.fillRect(0, 0, sz, sz);
    runtime.sparkleSprite = cv;
    runtime.sparkleSpriteKey = key;
    return cv;
  }

  function ensureShadowSprite() {
    if (runtime.shadowSprite) return runtime.shadowSprite;
    var sz = 128;
    var cv = document.createElement('canvas');
    cv.width = sz;
    cv.height = sz;
    var gx = cv.getContext('2d');
    var g = gx.createRadialGradient(sz * 0.5, sz * 0.5, sz * 0.04, sz * 0.5, sz * 0.5, sz * 0.5);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    gx.fillStyle = g;
    gx.fillRect(0, 0, sz, sz);
    runtime.shadowSprite = cv;
    return cv;
  }

  function ensureStaticStageCache(W, H) {
    var imgKey = state.bgImg && state.bgImg.naturalWidth > 0 ? state.bgImgUrl || 'img' : '';
    var key = W + 'x' + H + '|' + state.bgMode + '|' + state.bgPreset + '|' + state.bgC1 + '|' + state.bgC2 + '|' + imgKey;
    if (runtime.stageCache && runtime.stageCacheKey === key) return runtime.stageCache;
    var cv = runtime.stageCache || document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    var cx = cv.getContext('2d');
    cx.clearRect(0, 0, W, H);
    if (state.bgMode === 'tr') {
      runtime.stageCache = cv;
      runtime.stageCacheKey = key;
      return cv;
    }
    if (state.bgMode === 'img' && state.bgImg && state.bgImg.naturalWidth > 0) {
      var iw = state.bgImg.naturalWidth;
      var ih = state.bgImg.naturalHeight;
      var k = Math.max(W / iw, H / ih);
      var dw = iw * k;
      var dh = ih * k;
      cx.drawImage(state.bgImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
      var vig = cx.createRadialGradient(W * 0.5, H * 0.45, W * 0.15, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.45)');
      cx.fillStyle = vig;
      cx.fillRect(0, 0, W, H);
    } else {
      var g = cx.createLinearGradient(0, 0, W * 0.65, H);
      g.addColorStop(0, state.bgC1 || '#070b15');
      g.addColorStop(1, state.bgC2 || '#1a2342');
      cx.fillStyle = g;
      cx.fillRect(0, 0, W, H);

      var horizon = cx.createRadialGradient(W * 0.5, H * 0.46, Math.min(W, H) * 0.05, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
      var isLight = state.bgPreset === 'arctic';
      horizon.addColorStop(0, isLight ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.06)');
      horizon.addColorStop(1, isLight ? 'rgba(148,163,184,0.22)' : 'rgba(0,0,0,0.38)');
      cx.fillStyle = horizon;
      cx.fillRect(0, 0, W, H);
    }

    // Subtle studio floor gradient
    var floorY = H * 0.76;
    var flGrad = cx.createLinearGradient(0, floorY, 0, H);
    var isArctic = state.bgPreset === 'arctic';
    flGrad.addColorStop(0, 'rgba(0,0,0,0)');
    flGrad.addColorStop(0.25, isArctic ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.04)');
    flGrad.addColorStop(1, isArctic ? 'rgba(15,23,42,0.14)' : 'rgba(0,0,0,0.42)');
    cx.fillStyle = flGrad;
    cx.fillRect(0, floorY, W, H - floorY);

    // Subtle studio floor rim line
    cx.strokeStyle = isArctic ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.06)';
    cx.lineWidth = Math.max(1, Math.round(H * 0.0018));
    cx.beginPath();
    cx.moveTo(W * 0.08, floorY + 2);
    cx.lineTo(W * 0.92, floorY + 2);
    cx.stroke();

    runtime.stageCache = cv;
    runtime.stageCacheKey = key;
    return cv;
  }

  function drawStageBackground(ctx, W, H, timeSec) {
    if (state.bgMode === 'tr') {
      ctx.clearRect(0, 0, W, H);
      return;
    }
    var st = ensureStaticStageCache(W, H);
    ctx.drawImage(st, 0, 0, W, H);

    // Hero Rim Aura Glow + soft studio floor ambient bounce (cached sprite blits — 0ms overhead)
    if (state.glowIntensity > 0.01) {
      var sprite = ensureGlowSprite(state.glowColor || '#7c5cff');
      var pulse = state.floatingMotion ? 1 + 0.045 * Math.sin(timeSec * 1.8) : 1;
      var rad = Math.min(W, H) * 0.45 * pulse;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = clamp(state.glowIntensity * 0.72, 0, 0.92);
      ctx.drawImage(sprite, W * 0.5 - rad, H * 0.46 - rad, rad * 2, rad * 2);
      // Soft colored bounce light kissing the glass floor beneath the hero phone
      ctx.globalAlpha = clamp(state.glowIntensity * 0.28, 0, 0.42);
      var bW = Math.min(W * 0.42, rad * 1.05);
      var bH = Math.max(24, H * 0.08);
      ctx.drawImage(sprite, W * 0.5 - bW, H * 0.855 - bH, bW * 2, bH * 2);
      ctx.restore();
    }
  }

  function hexToRgba(hex, alpha) {
    var h = String(hex || '#7c5cff').replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16) || 124;
    var g = parseInt(h.slice(2, 4), 16) || 92;
    var b = parseInt(h.slice(4, 6), 16) || 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + clamp(alpha, 0, 1).toFixed(3) + ')';
  }

  var PHONE_OUTER_R = 68;
  var PHONE_BEZEL_T = 12;
  var PHONE_SCREEN_R = 54;
  var PHONE_BODY_X = 4;
  var PHONE_BODY_Y = 4;
  var PHONE_BODY_W = PHONE_W - 8;
  var PHONE_BODY_H = PHONE_H - 8;
  var PHONE_BEZ_X = PHONE_BODY_X + 6;
  var PHONE_BEZ_Y = PHONE_BODY_Y + 6;
  var PHONE_BEZ_W = PHONE_BODY_W - 12;
  var PHONE_BEZ_H = PHONE_BODY_H - 12;
  var PHONE_SX = PHONE_BEZ_X + PHONE_BEZEL_T;
  var PHONE_SY = PHONE_BEZ_Y + PHONE_BEZEL_T;
  var PHONE_SW = PHONE_BEZ_W - PHONE_BEZEL_T * 2;
  var PHONE_SH = PHONE_BEZ_H - PHONE_BEZEL_T * 2;

  function ensureChassisCache() {
    var finishKey = state.finish || 'titanium';
    if (runtime.chassisCache && runtime.chassisCacheKey === finishKey) return runtime.chassisCache;
    var finish = FRAME_FINISHES[finishKey] || FRAME_FINISHES.titanium;
    var cv = runtime.chassisCache || document.createElement('canvas');
    cv.width = PHONE_W;
    cv.height = PHONE_H;
    var cx = cv.getContext('2d');
    cx.clearRect(0, 0, PHONE_W, PHONE_H);

    // Side metallic buttons with subtle specular edge highlight
    var btnG = cx.createLinearGradient(0, 0, 6, 0);
    btnG.addColorStop(0, finish.edgeLight);
    btnG.addColorStop(0.55, finish.sideSpec);
    btnG.addColorStop(1, finish.edgeDark);
    cx.fillStyle = btnG;
    roundRectPath(cx, 0, 175, 6, 36, 3); cx.fill();
    roundRectPath(cx, 0, 232, 6, 64, 3); cx.fill();
    roundRectPath(cx, 0, 310, 6, 64, 3); cx.fill();
    var rBtnG = cx.createLinearGradient(PHONE_W - 6, 0, PHONE_W, 0);
    rBtnG.addColorStop(0, finish.edgeDark);
    rBtnG.addColorStop(0.5, finish.sideSpec);
    rBtnG.addColorStop(1, finish.edgeLight);
    cx.fillStyle = rBtnG;
    roundRectPath(cx, PHONE_W - 6, 250, 6, 92, 3); cx.fill();

    // Main outer titanium frame with multi-stop brushed bevel gradient
    var frameGrad = cx.createLinearGradient(0, 0, PHONE_BODY_W, PHONE_BODY_H);
    frameGrad.addColorStop(0, finish.edgeLight);
    frameGrad.addColorStop(0.18, finish.sideSpec);
    frameGrad.addColorStop(0.32, finish.edgeMid);
    frameGrad.addColorStop(0.56, finish.edgeDark);
    frameGrad.addColorStop(0.78, finish.edgeMid);
    frameGrad.addColorStop(0.92, finish.sideSpec);
    frameGrad.addColorStop(1, finish.edgeLight);
    roundRectPath(cx, PHONE_BODY_X, PHONE_BODY_Y, PHONE_BODY_W, PHONE_BODY_H, PHONE_OUTER_R);
    cx.fillStyle = frameGrad;
    cx.fill();

    // Outer razor-thin specular rim chamfer
    cx.lineWidth = 1.4;
    cx.strokeStyle = 'rgba(255,255,255,0.38)';
    roundRectPath(cx, PHONE_BODY_X + 0.8, PHONE_BODY_Y + 0.8, PHONE_BODY_W - 1.6, PHONE_BODY_H - 1.6, PHONE_OUTER_R - 0.8);
    cx.stroke();

    // Inner metallic rim highlight
    cx.lineWidth = 2.4;
    cx.strokeStyle = finish.rimTint;
    roundRectPath(cx, PHONE_BODY_X + 2.5, PHONE_BODY_Y + 2.5, PHONE_BODY_W - 5, PHONE_BODY_H - 5, PHONE_OUTER_R - 2.5);
    cx.stroke();

    // Deep Matte OLED Bezel ring with subtle top-lit sheen
    var bezGrad = cx.createLinearGradient(PHONE_BEZ_X, PHONE_BEZ_Y, PHONE_BEZ_X, PHONE_BEZ_Y + PHONE_BEZ_H);
    bezGrad.addColorStop(0, '#0c101a');
    bezGrad.addColorStop(0.12, '#04060a');
    bezGrad.addColorStop(1, '#020305');
    roundRectPath(cx, PHONE_BEZ_X, PHONE_BEZ_Y, PHONE_BEZ_W, PHONE_BEZ_H, PHONE_OUTER_R - 6);
    cx.fillStyle = bezGrad;
    cx.fill();

    // Subtle thin dark border around the active screen glass opening
    cx.lineWidth = 1.5;
    cx.strokeStyle = 'rgba(255,255,255,0.07)';
    roundRectPath(cx, PHONE_SX - 1, PHONE_SY - 1, PHONE_SW + 2, PHONE_SH + 2, PHONE_SCREEN_R + 1);
    cx.stroke();

    // Subtle antenna bands
    cx.fillStyle = 'rgba(255,255,255,0.18)';
    cx.fillRect(PHONE_BODY_X, 82, 6, 4);
    cx.fillRect(PHONE_BODY_X + PHONE_BODY_W - 6, 82, 6, 4);
    cx.fillRect(PHONE_BODY_X, PHONE_BODY_H - 86, 6, 4);
    cx.fillRect(PHONE_BODY_X + PHONE_BODY_W - 6, PHONE_BODY_H - 86, 6, 4);

    runtime.chassisCache = cv;
    runtime.chassisCacheKey = finishKey;
    return cv;
  }

  function ensureGlassOverlayCache() {
    var isLightScreen = isLightPhoneBackdrop();
    var sheenBucket = Math.round(clamp(state.sheenIntensity, 0, 1) * 50);
    var key = (state.showIsland ? '1' : '0') + '|' + (isLightScreen ? '1' : '0') + '|' + sheenBucket;
    if (runtime.glassCache && runtime.glassCacheKey === key) return runtime.glassCache;
    var cv = runtime.glassCache || document.createElement('canvas');
    cv.width = PHONE_SW;
    cv.height = PHONE_SH;
    var cx = cv.getContext('2d');
    cx.clearRect(0, 0, PHONE_SW, PHONE_SH);

    if (state.showIsland) {
      var inkCol = isLightScreen ? 'rgba(15,23,42,0.88)' : 'rgba(248,250,252,0.92)';
      cx.fillStyle = inkCol;
      cx.font = '700 15px system-ui, -apple-system, sans-serif';
      cx.textAlign = 'left';
      cx.textBaseline = 'middle';
      cx.fillText('9:41', 28, 30);

      var rx = PHONE_SW - 26;
      var ry = 30;
      cx.strokeStyle = inkCol;
      cx.lineWidth = 1.6;
      roundRectPath(cx, rx - 24, ry - 6.5, 22, 12.5, 3.5);
      cx.stroke();
      cx.fillRect(rx - 22, ry - 4.5, 16, 8.5);
      cx.fillRect(rx - 1, ry - 2.5, 2, 5);
      cx.font = '700 12.5px system-ui, sans-serif';
      cx.textAlign = 'right';
      cx.fillText('5G', rx - 30, ry + 0.5);

      var diW = 124;
      var diH = 34;
      var diX = (PHONE_SW - diW) / 2;
      var diY = 13;
      roundRectPath(cx, diX, diY, diW, diH, diH / 2);
      cx.fillStyle = '#030407';
      cx.fill();
      cx.strokeStyle = 'rgba(255,255,255,0.09)';
      cx.lineWidth = 1;
      cx.stroke();

      var lensX = diX + diW - 22;
      var lensY = diY + diH / 2;
      cx.beginPath();
      cx.arc(lensX, lensY, 7.5, 0, Math.PI * 2);
      cx.fillStyle = '#0e1424';
      cx.fill();
      cx.beginPath();
      cx.arc(lensX - 1.5, lensY - 1.5, 3, 0, Math.PI * 2);
      cx.fillStyle = 'rgba(99,179,237,0.45)';
      cx.fill();
    }

    // Bottom home indicator bar
    cx.fillStyle = isLightScreen ? 'rgba(15,23,42,0.28)' : 'rgba(255,255,255,0.34)';
    roundRectPath(cx, (PHONE_SW - 140) / 2, PHONE_SH - 18, 140, 5, 2.5);
    cx.fill();

    // Diagonal OLED Glass Sheen Reflection
    if (state.sheenIntensity > 0.01) {
      var sheenAlpha = clamp(state.sheenIntensity * 0.24, 0, 0.35);
      var sg2 = cx.createLinearGradient(0, 0, PHONE_SW * 0.72, PHONE_SH * 0.55);
      sg2.addColorStop(0, 'rgba(255,255,255,' + sheenAlpha.toFixed(3) + ')');
      sg2.addColorStop(0.45, 'rgba(255,255,255,' + (sheenAlpha * 0.22).toFixed(3) + ')');
      sg2.addColorStop(0.55, 'rgba(255,255,255,0)');
      sg2.addColorStop(1, 'rgba(255,255,255,0)');
      cx.fillStyle = sg2;
      cx.fillRect(0, 0, PHONE_SW, PHONE_SH);
    }

    // Subtle inner bezel rim shadow
    cx.strokeStyle = 'rgba(0,0,0,0.45)';
    cx.lineWidth = 3;
    roundRectPath(cx, 0.5, 0.5, PHONE_SW - 1, PHONE_SH - 1, PHONE_SCREEN_R);
    cx.stroke();

    runtime.glassCache = cv;
    runtime.glassCacheKey = key;
    return cv;
  }

  function ensureWallpaperCache() {
    var useMain = shouldUseMainBgInsidePhone();
    var wp = useMain ? 'main' : state.wallpaper;
    var mainKey = useMain ? getMainBgVersionSafe() : '';
    var key = wp + '|' + state.bgMode + '|' + state.bgC1 + '|' + state.bgC2 + '|' + mainKey;
    if (runtime.wpCache && runtime.wpCacheKey === key) return runtime.wpCache;
    var cv = runtime.wpCache || document.createElement('canvas');
    cv.width = PHONE_SW;
    cv.height = PHONE_SH;
    var cx = cv.getContext('2d');
    cx.clearRect(0, 0, PHONE_SW, PHONE_SH);

    if (wp === 'transparent') {
      // leave clear
    } else if (wp === 'main') {
      var b = getBridge();
      if (b && typeof b.drawMainBgInRect === 'function') {
        try {
          b.drawMainBgInRect(cx, 0, 0, PHONE_SW, PHONE_SH);
        } catch (e) {
          var mg = cx.createLinearGradient(0, 0, PHONE_SW, PHONE_SH);
          mg.addColorStop(0, '#141a30');
          mg.addColorStop(1, '#4b2f8a');
          cx.fillStyle = mg;
          cx.fillRect(0, 0, PHONE_SW, PHONE_SH);
        }
      } else {
        var mg2 = cx.createLinearGradient(0, 0, PHONE_SW, PHONE_SH);
        mg2.addColorStop(0, '#141a30');
        mg2.addColorStop(1, '#4b2f8a');
        cx.fillStyle = mg2;
        cx.fillRect(0, 0, PHONE_SW, PHONE_SH);
      }
    } else if (wp === 'stage') {
      if (state.bgMode === 'img' && state.bgImg && state.bgImg.naturalWidth > 0) {
        var iw = state.bgImg.naturalWidth;
        var ih = state.bgImg.naturalHeight;
        var k = Math.max(PHONE_SW / iw, PHONE_SH / ih);
        cx.drawImage(state.bgImg, (PHONE_SW - iw * k) / 2, (PHONE_SH - ih * k) / 2, iw * k, ih * k);
      } else if (state.bgMode !== 'tr') {
        var sg = cx.createLinearGradient(0, 0, PHONE_SW, PHONE_SH);
        sg.addColorStop(0, state.bgC1 || '#0a1020');
        sg.addColorStop(1, state.bgC2 || '#1a2342');
        cx.fillStyle = sg;
        cx.fillRect(0, 0, PHONE_SW, PHONE_SH);
      }
    } else if (wp === 'light') {
      var lg = cx.createLinearGradient(0, 0, 0, PHONE_SH);
      lg.addColorStop(0, '#f8fafc');
      lg.addColorStop(1, '#e2e8f0');
      cx.fillStyle = lg;
      cx.fillRect(0, 0, PHONE_SW, PHONE_SH);
    } else if (wp === 'royal') {
      var rg = cx.createRadialGradient(PHONE_SW * 0.5, PHONE_SH * 0.32, 10, PHONE_SW * 0.5, PHONE_SH * 0.45, PHONE_SH * 0.72);
      rg.addColorStop(0, '#441a75');
      rg.addColorStop(0.55, '#190d2e');
      rg.addColorStop(1, '#07060d');
      cx.fillStyle = rg;
      cx.fillRect(0, 0, PHONE_SW, PHONE_SH);
    } else if (wp === 'goldNoir') {
      var gg = cx.createRadialGradient(PHONE_SW * 0.5, PHONE_SH * 0.36, 12, PHONE_SW * 0.5, PHONE_SH * 0.45, PHONE_SH * 0.72);
      gg.addColorStop(0, '#422f10');
      gg.addColorStop(0.5, '#161108');
      gg.addColorStop(1, '#060609');
      cx.fillStyle = gg;
      cx.fillRect(0, 0, PHONE_SW, PHONE_SH);
    } else {
      var og = cx.createRadialGradient(PHONE_SW * 0.5, PHONE_SH * 0.34, 15, PHONE_SW * 0.5, PHONE_SH * 0.5, PHONE_SH * 0.76);
      og.addColorStop(0, '#171f36');
      og.addColorStop(0.65, '#090c14');
      og.addColorStop(1, '#040508');
      cx.fillStyle = og;
      cx.fillRect(0, 0, PHONE_SW, PHONE_SH);
    }

    runtime.wpCache = cv;
    runtime.wpCacheKey = key;
    return cv;
  }

  function getCachedWmForPhone() {
    if (!state.syncMainWatermark || (state.wmPlacement !== 'inside' && state.wmPlacement !== 'both')) return null;
    var wb = getBridge();
    if (!wb || typeof wb.isWatermarkEnabled !== 'function' || !wb.isWatermarkEnabled() || typeof wb.getWmCacheCanvas !== 'function') {
      return null;
    }
    var ver = getMainWmVersionSafe();
    var key = PHONE_SW + 'x' + PHONE_SH + '|' + ver;
    if (runtime.wmPhoneCache && runtime.wmPhoneCacheKey === key) return runtime.wmPhoneCache;
    try {
      var wmCv = wb.getWmCacheCanvas(PHONE_SW, PHONE_SH);
      if (wmCv) {
        runtime.wmPhoneCache = wmCv;
        runtime.wmPhoneCacheKey = key;
        return wmCv;
      }
    } catch (e) {}
    return null;
  }

  function getCachedWmForOuter(W, H) {
    if (!state.syncMainWatermark || (state.wmPlacement !== 'outside' && state.wmPlacement !== 'both')) return null;
    var wb = getBridge();
    if (!wb || typeof wb.isWatermarkEnabled !== 'function' || !wb.isWatermarkEnabled() || typeof wb.getWmCacheCanvas !== 'function') {
      return null;
    }
    var ver = getMainWmVersionSafe();
    var key = W + 'x' + H + '|' + ver;
    if (runtime.wmOuterCache && runtime.wmOuterCacheKey === key) return runtime.wmOuterCache;
    try {
      var wmCv = wb.getWmCacheCanvas(W, H);
      if (wmCv) {
        runtime.wmOuterCache = wmCv;
        runtime.wmOuterCacheKey = key;
        return wmCv;
      }
    } catch (e) {}
    return null;
  }

  function renderPhoneToBuffer(slotKey, itemMap, timeSec) {
    var buf = getPhoneBuffer(slotKey);
    var ctx = buf.getContext('2d');
    var slotCfg = state.slots[slotKey];
    var P = runtime.players[slotKey];
    var it = slotCfg && slotCfg.itemId != null ? itemMap.get(slotCfg.itemId) : null;

    ctx.clearRect(0, 0, PHONE_W, PHONE_H);

    // 1. Blit cached metallic titanium chassis
    ctx.drawImage(ensureChassisCache(), 0, 0);

    // 2. Display Screen Clip
    var sx = PHONE_SX;
    var sy = PHONE_SY;
    var sw = PHONE_SW;
    var sh = PHONE_SH;

    ctx.save();
    roundRectPath(ctx, sx, sy, sw, sh, PHONE_SCREEN_R);
    ctx.clip();

    // 2a. Blit cached Screen Wallpaper (includes main-studio uploaded background image!)
    ctx.drawImage(ensureWallpaperCache(), sx, sy);

    // 2b. Animated Gift Media Layer (Preserving Alpha Transparency & Original Aspect Ratio)
    if (P && typeof P.src === 'function') {
      if (typeof P.syncNow === 'function') {
        try { P.syncNow(); } catch (e) {}
      }
      var src = P.src();
      if (src) {
        var ready = true;
        if (src.tagName === 'VIDEO') {
          ready = src.readyState >= 2 && src.videoWidth > 0;
        } else if (src.tagName === 'IMG') {
          ready = src.complete && src.naturalWidth > 0;
        } else if (
          src.tagName === 'CANVAS' ||
          (typeof OffscreenCanvas !== 'undefined' && src instanceof OffscreenCanvas)
        ) {
          ready = src.width > 0 && src.height > 0;
        }
        if (ready) {
          var dim = getMediaSize(src, it);
          var userScale = clamp(Number(slotCfg.scale) || 1, 0.4, 1.8);
          var topSafePad = state.showIsland ? 48 : 10;
          var botSafePad = 24;
          var availW = sw - (slotCfg.fit === 'cover' ? 0 : 18);
          var availH = sh - (slotCfg.fit === 'cover' ? 0 : topSafePad + botSafePad);
          var baseK =
            slotCfg.fit === 'cover'
              ? Math.max(availW / dim.w, availH / dim.h)
              : Math.min(availW / dim.w, availH / dim.h);
          var drawW = dim.w * baseK * userScale;
          var drawH = dim.h * baseK * userScale;
          var cxCenter = sx + sw / 2 + (Number(slotCfg.offsetX) || 0);
          var cyCenter =
            sy +
            (slotCfg.fit === 'cover' ? sh / 2 : topSafePad + availH / 2) +
            (Number(slotCfg.offsetY) || 0);

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = runtime.isExportPass ? 'high' : 'medium';
          ctx.drawImage(src, cxCenter - drawW / 2, cyCenter - drawH / 2, drawW, drawH);
        }
      }
    } else {
      var isLightWp = isLightPhoneBackdrop();
      ctx.strokeStyle = isLightWp ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 7]);
      roundRectPath(ctx, sx + 54, sy + sh * 0.34, sw - 108, 170, 22);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = isLightWp ? 'rgba(15,23,42,0.55)' : 'rgba(226,232,240,0.55)';
      ctx.font = '700 19px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(it ? '...' : slotKey === 'center' ? 'HERO GIFT' : '3D SLOT', sx + sw / 2, sy + sh * 0.34 + 85);
    }

    // 2c. Main Studio Watermark INSIDE the phone screen (warps & tilts in true 3D with the phone!)
    var innerWm = getCachedWmForPhone();
    if (innerWm) {
      ctx.drawImage(innerWm, sx, sy, sw, sh);
    }

    // 2d. Blit cached Dynamic Island + status bar + home bar + OLED glass sheen + inner bezel shadow
    ctx.drawImage(ensureGlassOverlayCache(), sx, sy);

    ctx.restore(); // end screen clip
    return buf;
  }

  /**
   * Projects a flat Phone Buffer into true 3D perspective using Y-axis yaw rotation (`yawDeg`),
   * extruded 3D metallic edge wall, vertical trapezoidal foreshortening, soft shadow, and glass floor reflection.
   */
  function drawProjectedPhone(ctx, phoneCanvas, opts) {
    var cx = opts.cx;
    var cy = opts.cy;
    var targetH = opts.targetH;
    var targetW = targetH * (PHONE_W / PHONE_H);
    var yawDeg = opts.yawDeg || 0;
    var rollDeg = opts.rollDeg || 0;
    var finish = FRAME_FINISHES[state.finish] || FRAME_FINISHES.titanium;
    var absYaw = Math.abs(yawDeg);

    // Draw soft elliptical studio drop shadow directly beneath phone (cached sprite — zero per-frame gradient allocation!)
    if (state.shadowIntensity > 0.01) {
      var shY = cy + targetH * 0.535;
      var shW = targetW * (0.64 + Math.cos((absYaw * Math.PI) / 180) * 0.28) * 1.44;
      var shH = Math.max(12, targetH * 0.048 * 1.44);
      ctx.save();
      ctx.globalAlpha = clamp(state.shadowIntensity * 0.72, 0, 0.82);
      ctx.drawImage(ensureShadowSprite(), cx - shW * 0.5, shY - shH * 0.5, shW, shH);
      ctx.restore();
    }

    // Draw glossy floor mirror reflection below phone (before drawing upright phone)
    if (state.reflectionIntensity > 0.01) {
      drawPhoneReflection(ctx, phoneCanvas, cx, cy, targetW, targetH, yawDeg, rollDeg);
    }

    ctx.save();
    ctx.translate(cx, cy);
    if (rollDeg) ctx.rotate((rollDeg * Math.PI) / 180);

    if (absYaw < 0.8) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = runtime.isExportPass ? 'high' : 'medium';
      ctx.drawImage(phoneCanvas, -targetW / 2, -targetH / 2, targetW, targetH);
      ctx.restore();
      return;
    }

    var rad = (yawDeg * Math.PI) / 180;
    var cosY = Math.cos(rad);
    var sinY = Math.sin(rad);
    var focal = targetW * 2.55;
    // Adaptive strip count: 14 strips in live preview (ultra-fast GPU blit), 36 in export for razor-crisp edges
    var strips = runtime.isExportPass ? 36 : 14;
    var ptsX = [];
    var ptsH = [];

    for (var i = 0; i <= strips; i++) {
      var u = i / strips - 0.5;
      var lx = u * targetW;
      var xRot = lx * cosY;
      var zRot = lx * sinY;
      var p = focal / Math.max(focal * 0.35, focal + zRot);
      ptsX.push(xRot * p);
      ptsH.push(targetH * p);
    }

    // 3D Extruded Hardware Side Wall (renders on the edge facing camera)
    var thickness = Math.max(4, targetW * 0.044);
    var sideIdx = yawDeg > 0 ? 0 : strips;
    var edgeX = ptsX[sideIdx];
    var edgeH = ptsH[sideIdx];
    var wallDir = yawDeg > 0 ? -1 : 1;
    var wallW = thickness * Math.abs(sinY) * 1.15;
    if (wallW > 1.2) {
      var outerX = edgeX + wallDir * wallW;
      var outerR = (edgeH / targetH) * (targetW * 0.14);
      var wallGrad = ctx.createLinearGradient(
        Math.min(edgeX, outerX),
        -edgeH / 2,
        Math.max(edgeX, outerX),
        edgeH / 2
      );
      wallGrad.addColorStop(0, finish.edgeLight);
      wallGrad.addColorStop(0.18, finish.sideSpec);
      wallGrad.addColorStop(0.45, finish.sideEdge);
      wallGrad.addColorStop(0.76, finish.edgeDark);
      wallGrad.addColorStop(1, finish.sideSpec);

      ctx.beginPath();
      ctx.moveTo(edgeX, -edgeH / 2 + outerR * 0.34);
      ctx.lineTo(outerX, -edgeH / 2 + outerR * 0.44);
      ctx.lineTo(outerX, edgeH / 2 - outerR * 0.44);
      ctx.lineTo(edgeX, edgeH / 2 - outerR * 0.34);
      ctx.closePath();
      ctx.fillStyle = wallGrad;
      ctx.fill();

      // Crisp specular highlight ridge along extruded titanium side wall
      var ridgeX = edgeX + wallDir * wallW * 0.36;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = Math.max(0.8, Math.min(2.0, wallW * 0.16));
      ctx.beginPath();
      ctx.moveTo(ridgeX, -edgeH / 2 + outerR * 0.45);
      ctx.lineTo(ridgeX, edgeH / 2 - outerR * 0.45);
      ctx.stroke();
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = runtime.isExportPass ? 'high' : 'low';
    var srcSliceW = PHONE_W / strips;
    var overlap = runtime.isExportPass ? 0.7 : 1.0;
    for (var s = 0; s < strips; s++) {
      var x0 = ptsX[s];
      var x1 = ptsX[s + 1];
      var h0 = ptsH[s];
      var h1 = ptsH[s + 1];
      var dw = Math.max(0.85, x1 - x0 + overlap);
      var dh = (h0 + h1) * 0.5;
      var sx0 = s * srcSliceW;
      ctx.drawImage(phoneCanvas, sx0, 0, srcSliceW, PHONE_H, x0, -dh / 2, dw, dh);
    }

    // Lightweight 4-corner quad depth shading ONLY during export (avoids software clip rasterization in live preview!)
    if (runtime.isExportPass && absYaw > 2) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ptsX[0], -ptsH[0] / 2);
      ctx.lineTo(ptsX[strips], -ptsH[strips] / 2);
      ctx.lineTo(ptsX[strips], ptsH[strips] / 2);
      ctx.lineTo(ptsX[0], ptsH[0] / 2);
      ctx.closePath();
      ctx.clip();
      var farEdgeX = yawDeg > 0 ? ptsX[strips] : ptsX[0];
      var nearEdgeX = ptsX[sideIdx];
      var depthGrad = ctx.createLinearGradient(nearEdgeX, 0, farEdgeX, 0);
      depthGrad.addColorStop(0, 'rgba(0,0,0,0)');
      depthGrad.addColorStop(1, 'rgba(0,0,0,' + clamp(absYaw / 95, 0.06, 0.24).toFixed(3) + ')');
      ctx.fillStyle = depthGrad;
      var leftBound = Math.min(ptsX[0], ptsX[strips]);
      var rightBound = Math.max(ptsX[0], ptsX[strips]);
      var maxH = Math.max(ptsH[0], ptsH[strips]);
      ctx.fillRect(leftBound, -maxH / 2, rightBound - leftBound, maxH);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawPhoneReflection(ctx, phoneCanvas, cx, cy, targetW, targetH, yawDeg, rollDeg) {
    // Ultra-fast reflection in live preview (22% height, half-width buffer); full crispness on export (34%)
    var ratio = runtime.isExportPass ? 0.34 : 0.22;
    var reflH = Math.max(12, Math.round(targetH * ratio));
    var srcSliceH = Math.round(PHONE_H * ratio);
    var gap = Math.max(2, targetH * 0.018);
    var absYaw = Math.abs(yawDeg);
    var cosY = Math.cos((yawDeg * Math.PI) / 180);

    var sW = Math.max(4, Math.round(targetW * (absYaw > 0.8 ? Math.max(0.55, cosY) : 1)));
    var bufScale = runtime.isExportPass ? 1 : 0.6;
    var bW = Math.max(4, Math.round(sW * bufScale));
    var bH = Math.max(6, Math.round(reflH * bufScale));
    var sBuf = getSliceBuffer(bW, bH);
    var sCtx = sBuf.getContext('2d');
    sCtx.clearRect(0, 0, bW, bH);
    sCtx.save();
    sCtx.translate(0, bH);
    sCtx.scale(1, -1);
    sCtx.drawImage(phoneCanvas, 0, PHONE_H - srcSliceH, PHONE_W, srcSliceH, 0, 0, bW, bH);
    sCtx.globalCompositeOperation = 'destination-in';
    var maskG = sCtx.createLinearGradient(0, bH, 0, 0);
    maskG.addColorStop(0, 'rgba(255,255,255,' + clamp(state.reflectionIntensity * 0.45, 0, 0.5).toFixed(3) + ')');
    maskG.addColorStop(0.75, 'rgba(255,255,255,0.05)');
    maskG.addColorStop(1, 'rgba(255,255,255,0)');
    sCtx.fillStyle = maskG;
    sCtx.fillRect(0, 0, bW, bH);
    sCtx.restore();

    ctx.save();
    ctx.translate(cx, cy + targetH / 2 + gap);
    if (rollDeg) ctx.rotate((-rollDeg * 0.35 * Math.PI) / 180);
    ctx.drawImage(sBuf, -sW / 2, 0, sW, reflH);
    ctx.restore();
  }

  function drawSparklesOverlay(ctx, W, H, timeSec) {
    if (state.sparkleIntensity <= 0.01) return;
    ctx.save();
    var alphaBase = clamp(state.sparkleIntensity * 0.85, 0, 0.9);
    var colHex = state.bgPreset === 'arctic' ? '#3b82f6' : state.glowColor || '#f5b942';
    var spSprite = ensureSparkleSprite(colHex);
    var scaleRef = Math.min(W, H) / 1080;
    var count = runtime.isExportPass ? SPARKLES.length : 18;
    for (var i = 0; i < count; i++) {
      var sp = SPARKLES[i];
      var t = timeSec * sp.speed + sp.phase;
      var px = ((sp.x + Math.sin(t * 0.45) * 0.03) % 1) * W;
      var py = ((sp.y - timeSec * 0.035 * sp.speed + 10) % 1) * H;
      var tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 2.2));
      var a = alphaBase * tw;
      var r = sp.size * scaleRef * 1.15;
      ctx.globalAlpha = a;
      if (sp.isCross) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(px, py, r * 2.8, r * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(px, py, r * 0.45, r * 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        var rr = r * 2.4;
        ctx.drawImage(spSprite, px - rr, py - rr, rr * 2, rr * 2);
      }
    }
    ctx.restore();
  }

  function computePhoneProjectedExtent(targetH, yawDeg, rollDeg) {
    var targetW = targetH * (PHONE_W / PHONE_H);
    var rad = ((yawDeg || 0) * Math.PI) / 180;
    var cosY = Math.cos(rad);
    var sinY = Math.sin(rad);
    var focal = targetW * 2.55;
    var x0 = -targetW * 0.5 * cosY;
    var z0 = -targetW * 0.5 * sinY;
    var p0 = focal / Math.max(focal * 0.35, focal + z0);
    var x1 = targetW * 0.5 * cosY;
    var z1 = targetW * 0.5 * sinY;
    var p1 = focal / Math.max(focal * 0.35, focal + z1);
    var leftX = x0 * p0;
    var rightX = x1 * p1;
    var wallW = Math.max(4, targetW * 0.044) * Math.abs(sinY) * 1.15;
    if ((yawDeg || 0) > 0) leftX -= wallW;
    else if ((yawDeg || 0) < 0) rightX += wallW;
    var halfW = Math.max(Math.abs(leftX), Math.abs(rightX));
    var halfH = Math.max(targetH * p0, targetH * p1) * 0.5;
    var rRad = Math.abs((rollDeg || 0) * Math.PI) / 180;
    return {
      minX: leftX - halfH * Math.sin(rRad) * 0.25,
      maxX: rightX + halfH * Math.sin(rRad) * 0.25,
      halfW: halfW + halfH * Math.sin(rRad) * 0.25,
      halfH: halfH + halfW * Math.sin(rRad) * 0.25,
    };
  }

  function composeShowcaseFrame(ctx, W, H, timeSec, itemsMap) {
    drawStageBackground(ctx, W, H, timeSec);

    var heroBaseH = Math.min(H * 0.80, W * 0.42 * (PHONE_H / PHONE_W));
    if (W < H) {
      heroBaseH = state.phoneCount === 1
        ? Math.min(H * 0.78, W * 0.80 * (PHONE_H / PHONE_W))
        : state.phoneCount === 2
          ? Math.min(H * 0.64, W * 0.54 * (PHONE_H / PHONE_W))
          : Math.min(H * 0.60, W * 0.46 * (PHONE_H / PHONE_W));
    } else if (state.phoneCount === 1) {
      heroBaseH = Math.min(H * 0.84, W * 0.55 * (PHONE_H / PHONE_W));
    } else if (state.phoneCount === 2) {
      heroBaseH = Math.min(H * 0.80, W * 0.46 * (PHONE_H / PHONE_W));
    }

    var heroH = heroBaseH * clamp(state.heroScale, 0.55, 1.2);
    var heroW = heroH * (PHONE_W / PHONE_H);
    var sideH = heroH * clamp(state.sideScale, 0.5, 1.05);
    var sideW = sideH * (PHONE_W / PHONE_H);

    var floatHeroY = state.floatingMotion ? Math.sin(timeSec * 1.45) * (heroH * 0.012) : 0;
    var floatLeftY = state.floatingMotion ? Math.sin(timeSec * 1.45 + 1.3) * (heroH * 0.014) : 0;
    var floatRightY = state.floatingMotion ? Math.sin(timeSec * 1.45 + 2.6) * (heroH * 0.014) : 0;
    var swayYaw = state.floatingMotion ? Math.sin(timeSec * 0.95) * 1.8 : 0;

    var baseCY = H * 0.46;

    // Build exact layout descriptors relative to origin (0, 0), then auto-fit cleanly inside canvas bounds!
    var specs = [];
    if (state.phoneCount === 1) {
      specs.push({
        key: 'center',
        rx: 0,
        ry: floatHeroY,
        h: heroH,
        yaw: swayYaw * 0.65,
        roll: 0,
      });
    } else if (state.phoneCount === 2) {
      var duoH = heroH * 0.94;
      var duoLeftH = Math.max(sideH, heroH * 0.86);
      var duoW = duoH * (PHONE_W / PHONE_H);
      var duoLeftW = duoLeftH * (PHONE_W / PHONE_H);
      var gap2 = (duoW + duoLeftW) * 0.54 * clamp(state.spacing, 0.72, 1.32);
      specs.push({
        key: 'left',
        rx: -gap2 * 0.52,
        ry: heroH * 0.02 + floatLeftY,
        h: duoLeftH,
        yaw: clamp(state.sideAngleDeg * 0.88 + swayYaw, 0, 38),
        roll: -1.4,
      });
      specs.push({
        key: 'center',
        rx: gap2 * 0.48,
        ry: floatHeroY,
        h: duoH,
        yaw: clamp(-state.sideAngleDeg * 0.36 + swayYaw * 0.4, -18, 18),
        roll: 0.7,
      });
    } else {
      var spread = (heroW * 0.5 + sideW * 0.44) * 1.02 * clamp(state.spacing, 0.65, 1.4);
      // On narrow portrait canvases (9:16), keep trio slightly tighter so phones stay bold & crisp
      if (W < H) {
        spread = Math.min(spread, (heroW * 0.52 + sideW * 0.30) * clamp(state.spacing, 0.65, 1.25));
      }
      specs.push({
        key: 'left',
        rx: -spread,
        ry: heroH * 0.025 + floatLeftY,
        h: sideH,
        yaw: clamp(state.sideAngleDeg + swayYaw, 0, 44),
        roll: -1.2,
      });
      specs.push({
        key: 'right',
        rx: spread,
        ry: heroH * 0.025 + floatRightY,
        h: sideH,
        yaw: clamp(-state.sideAngleDeg + swayYaw, -44, 0),
        roll: 1.2,
      });
      specs.push({
        key: 'center',
        rx: 0,
        ry: floatHeroY,
        h: heroH,
        yaw: swayYaw * 0.35,
        roll: 0,
      });
    }

    // Exact projected bounding box across ALL phones -> guaranteed zero clipping on 9:16, 4:5, 1:1, 16:9!
    var bMinX = Infinity, bMaxX = -Infinity, bMinY = Infinity, bMaxY = -Infinity;
    for (var si = 0; si < specs.length; si++) {
      var sp = specs[si];
      var ext = computePhoneProjectedExtent(sp.h, sp.yaw, sp.roll);
      bMinX = Math.min(bMinX, sp.rx + ext.minX);
      bMaxX = Math.max(bMaxX, sp.rx + ext.maxX);
      bMinY = Math.min(bMinY, sp.ry - ext.halfH);
      bMaxY = Math.max(bMaxY, sp.ry + ext.halfH);
    }
    var rawSpanW = Math.max(1, bMaxX - bMinX);
    var rawSpanH = Math.max(1, bMaxY - bMinY);
    var safeW = W * 0.93;
    var safeH = H * 0.80;
    var fit = Math.min(1, safeW / rawSpanW, safeH / rawSpanH);
    var centerShiftX = -((bMinX + bMaxX) * 0.5) * fit;

    for (var di = 0; di < specs.length; di++) {
      var ds = specs[di];
      if (state.phoneCount === 3 && ds.key === 'center' && state.shadowIntensity > 0.05) {
        var aoHeroW = ds.h * fit * (PHONE_W / PHONE_H) * 1.84;
        var aoHeroH = aoHeroW;
        ctx.save();
        ctx.globalAlpha = clamp(state.shadowIntensity * 0.42, 0, 0.52);
        ctx.drawImage(ensureShadowSprite(), W * 0.5 + centerShiftX - aoHeroW * 0.5, baseCY - aoHeroH * 0.5, aoHeroW, aoHeroH);
        ctx.restore();
      }
      var pBuf = renderPhoneToBuffer(ds.key, itemsMap, timeSec);
      drawProjectedPhone(ctx, pBuf, {
        cx: W * 0.5 + centerShiftX + ds.rx * fit,
        cy: baseCY + ds.ry * fit,
        targetH: ds.h * fit,
        yawDeg: ds.yaw,
        rollDeg: ds.roll,
      });
    }

    drawSparklesOverlay(ctx, W, H, timeSec);

    // Optional outer watermark (only when placement is 'outside' or 'both'; default is 'inside' phone screen!)
    var outerWm = getCachedWmForOuter(W, H);
    if (outerWm) {
      ctx.drawImage(outerWm, 0, 0, W, H);
    }
  }

  function getItemsMap(forceRefresh) {
    if (!forceRefresh && runtime.cachedItemsMap) return runtime.cachedItemsMap;
    var b = getBridge();
    var list = b && typeof b.getItems === 'function' ? b.getItems() : [];
    var m = new Map();
    for (var i = 0; i < list.length; i++) {
      if (list[i]) m.set(list[i].id, list[i]);
    }
    var res = { list: list, map: m };
    runtime.cachedItemsMap = res;
    return res;
  }

  function autoAssignGiftsToSlots(forceReplace) {
    var data = getItemsMap();
    var list = data.list;
    if (!list.length) return;
    var order = ['center', 'left', 'right'];
    if (forceReplace) {
      for (var i = 0; i < order.length; i++) {
        var it = list[i % list.length];
        state.slots[order[i]].itemId = it ? it.id : null;
      }
      return;
    }
    // Fill missing slots uniquely when possible
    var used = new Set();
    order.forEach(function (k) {
      if (state.slots[k].itemId != null && data.map.has(state.slots[k].itemId)) {
        used.add(state.slots[k].itemId);
      } else {
        state.slots[k].itemId = null;
      }
    });
    order.forEach(function (k, idx) {
      if (state.slots[k].itemId != null) return;
      var unused = list.find(function (x) {
        return !used.has(x.id);
      });
      var pick = unused || list[idx % list.length];
      if (pick) {
        state.slots[k].itemId = pick.id;
        used.add(pick.id);
      }
    });
  }

  function stopLiveAudio() {
    runtime.liveAudio.token++;
    if (runtime.liveAudio.src) {
      try { runtime.liveAudio.src.stop(); } catch (e) {}
      try { runtime.liveAudio.src.disconnect(); } catch (e) {}
      runtime.liveAudio.src = null;
    }
    runtime.liveAudio.itemId = null;
  }

  function syncLiveAudioForCenter() {
    var shouldPlay = !!(
      state.open &&
      state.playing &&
      !state.muted &&
      !state.exporting &&
      runtime.deterministicSlots.center
    );
    if (!shouldPlay) {
      stopLiveAudio();
      return;
    }
    var b = getBridge();
    if (!b || typeof b.decodeItemAudioBuffer !== 'function') return;
    var data = getItemsMap(false);
    var it = state.slots.center.itemId != null ? data.map.get(state.slots.center.itemId) : null;
    if (!it || !it.audio) {
      stopLiveAudio();
      return;
    }
    if (runtime.liveAudio.itemId === it.id && runtime.liveAudio.src) return;
    stopLiveAudio();
    var tok = ++runtime.liveAudio.token;
    b.decodeItemAudioBuffer(it)
      .then(function (buf) {
        if (
          tok !== runtime.liveAudio.token ||
          !state.open ||
          !state.playing ||
          state.muted ||
          state.exporting ||
          !buf ||
          !buf.length
        ) {
          return;
        }
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        var ctx = runtime.liveAudio.ctx;
        if (!ctx || ctx.state === 'closed') {
          ctx = new AC();
          runtime.liveAudio.ctx = ctx;
        }
        if (ctx.state === 'suspended') {
          try { void ctx.resume(); } catch (e) {}
        }
        var src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        var g = ctx.createGain();
        g.gain.value = 1;
        src.connect(g);
        g.connect(ctx.destination);
        var natDur = Math.max(0.1, buf.duration || Number(it.dur) || 3);
        var offset = Math.max(0, (runtime.clockSec || 0) % natDur);
        src.start(0, offset);
        runtime.liveAudio.src = src;
        runtime.liveAudio.gain = g;
        runtime.liveAudio.itemId = it.id;
      })
      .catch(function () {});
  }

  function isDeterministicFormat(fmt) {
    return /^(svga|lottie|gif|apng|webpa|pag)$/i.test(String(fmt || ''));
  }

  function stepDeterministicSlotsToClock(clockSec) {
    var data = getItemsMap(false);
    var active = getActiveSlotKeys();
    for (var i = 0; i < active.length; i++) {
      var k = active[i];
      if (!runtime.deterministicSlots[k] || runtime.stepInFlight[k]) continue;
      var P = runtime.players[k];
      var it = state.slots[k].itemId != null ? data.map.get(state.slots[k].itemId) : null;
      if (!P || typeof P.stepTo !== 'function' || !it) continue;
      var nat = Math.max(0.05, Number(it.dur) || 3);
      var localSec = Math.min(Math.max(0, nat - 0.0005), Math.max(0, clockSec % nat));
      try {
        var res = P.stepTo(localSec);
        if (res && typeof res.then === 'function') {
          runtime.stepInFlight[k] = true;
          (function (slotKey) {
            res.then(
              function (changed) {
                runtime.stepInFlight[slotKey] = false;
                if (changed) markDirty();
              },
              function () {
                runtime.stepInFlight[slotKey] = false;
              }
            );
          })(k);
        }
      } catch (e) {}
    }
  }

  async function destroySlotPlayer(slotKey) {
    runtime.loadTokens[slotKey]++;
    runtime.deterministicSlots[slotKey] = false;
    runtime.stepInFlight[slotKey] = false;
    if (slotKey === 'center') stopLiveAudio();
    var oldP = runtime.players[slotKey];
    runtime.players[slotKey] = null;
    runtime.loadedIds[slotKey] = null;
    if (oldP && typeof oldP.destroy === 'function') {
      try {
        oldP.destroy();
      } catch (e) {}
    }
    var h = runtime.hosts[slotKey];
    if (h) h.innerHTML = '';
  }

  async function syncAllSlotPlayers(hiResExport) {
    var b = getBridge();
    if (!b || typeof b.mkPlayer !== 'function') return;
    var data = getItemsMap();
    var active = new Set(getActiveSlotKeys());

    var tasks = ['center', 'left', 'right'].map(async function (slotKey) {
      var targetId = active.has(slotKey) ? state.slots[slotKey].itemId : null;
      var it = targetId != null ? data.map.get(targetId) : null;
      if (!it) {
        await destroySlotPlayer(slotKey);
        return;
      }
      if (!hiResExport && runtime.loadedIds[slotKey] === it.id && runtime.players[slotKey]) {
        // Update mute on center player
        if (slotKey === 'center' && typeof runtime.players[slotKey].mute === 'function') {
          try {
            runtime.players[slotKey].mute(state.muted);
          } catch (e) {}
        }
        if (slotKey === 'center') syncLiveAudioForCenter();
        return;
      }

      var token = ++runtime.loadTokens[slotKey];
      await destroySlotPlayer(slotKey);
      runtime.loadTokens[slotKey] = token;

      try {
        if (typeof b.ensureItemMediaReady === 'function') {
          await b.ensureItemMediaReady(it);
        }
        if (token !== runtime.loadTokens[slotKey] || (!state.open && !hiResExport)) return;

        var host = runtime.hosts[slotKey];
        if (!host) {
          host = document.createElement('div');
          host.className = 'sc3d-offhost';
          var bin = document.getElementById('sc3dOffHosts');
          if (bin) bin.appendChild(host);
          runtime.hosts[slotKey] = host;
        }
        host.innerHTML = '';
        var isDet = isDeterministicFormat(it.fmt);
        var P = await b.mkPlayer(it, host, {
          loop: true,
          hiRes: !!(hiResExport || isDet),
          manual: !!(hiResExport || isDet),
          preferCanvas2d: isDet,
        });
        if (token !== runtime.loadTokens[slotKey] || (!state.open && !hiResExport)) {
          if (P && typeof P.destroy === 'function') P.destroy();
          return;
        }
        if (P && typeof P.waitReady === 'function') {
          try { await P.waitReady(); } catch (e) {}
        }
        if (token !== runtime.loadTokens[slotKey] || (!state.open && !hiResExport)) {
          if (P && typeof P.destroy === 'function') P.destroy();
          return;
        }
        runtime.players[slotKey] = P;
        runtime.loadedIds[slotKey] = it.id;
        runtime.deterministicSlots[slotKey] = isDet;
        runtime.stepInFlight[slotKey] = false;
        if (P && typeof P.mute === 'function') {
          P.mute(slotKey !== 'center' ? true : state.muted);
        }
        if (!hiResExport && P) {
          if (isDet && typeof P.stepTo === 'function') {
            var nat = Math.max(0.05, Number(it.dur) || 3);
            var localSec = Math.min(Math.max(0, nat - 0.0005), Math.max(0, (runtime.clockSec || 0) % nat));
            try { await P.stepTo(localSec); } catch (e) {}
          } else {
            if (state.playing && typeof P.play === 'function') P.play();
            else if (!state.playing && typeof P.pause === 'function') P.pause();
          }
          if (slotKey === 'center') syncLiveAudioForCenter();
          markDirty();
        }
      } catch (err) {
        console.warn('3D Showcase slot player error:', slotKey, err);
      }
    });

    await Promise.all(tasks);
  }

  function updatePlaybackOnSlots() {
    ['center', 'left', 'right'].forEach(function (k) {
      var P = runtime.players[k];
      if (!P) return;
      try {
        if (typeof P.mute === 'function') P.mute(k !== 'center' ? true : state.muted);
        if (!runtime.deterministicSlots[k]) {
          if (state.playing) P.play && P.play();
          else P.pause && P.pause();
        }
      } catch (e) {}
    });
    syncLiveAudioForCenter();
    markDirty();
  }

  function restartAllSlots() {
    runtime.clockSec = 0;
    stepDeterministicSlotsToClock(0);
    markDirty();
    ['center', 'left', 'right'].forEach(function (k) {
      var P = runtime.players[k];
      if (!P || runtime.deterministicSlots[k]) return;
      try {
        P.restart && P.restart();
        if (!state.playing) P.pause && P.pause();
      } catch (e) {}
    });
    stopLiveAudio();
    syncLiveAudioForCenter();
    syncTimeScrubberUi(performance.now(), true);
  }

  function seekToClockSec(sec) {
    var durTotal = getComputedDurationSec();
    runtime.clockSec = clamp(Number(sec) || 0, 0, durTotal);
    stepDeterministicSlotsToClock(runtime.clockSec);
    var data = getItemsMap(false);
    getActiveSlotKeys().forEach(function (k) {
      if (runtime.deterministicSlots[k]) return;
      var P = runtime.players[k];
      if (!P || typeof P.src !== 'function') return;
      var src = P.src();
      var it = state.slots[k].itemId != null ? data.map.get(state.slots[k].itemId) : null;
      var nat = Math.max(0.1, Number(it && it.dur) || 3);
      var targetT = Math.min(nat - 0.02, Math.max(0, runtime.clockSec % nat));
      try {
        if (src && src.tagName === 'VIDEO' && Number.isFinite(src.duration) && src.duration > 0) {
          src.currentTime = Math.min(Math.max(0, src.duration - 0.02), targetT);
        } else if (P.v && Number.isFinite(P.v.duration) && P.v.duration > 0) {
          P.v.currentTime = Math.min(Math.max(0, P.v.duration - 0.02), targetT);
        }
      } catch (e) {}
    });
    if (state.playing && !state.muted) {
      stopLiveAudio();
      syncLiveAudioForCenter();
    }
    markDirty();
    syncTimeScrubberUi(performance.now(), true);
  }

  function syncTimeScrubberUi(now, force) {
    if (!force && now - runtime.lastTimerUiMs <= 160) return;
    runtime.lastTimerUiMs = now;
    var durTotal = getComputedDurationSec();
    var cur = durTotal > 0 ? runtime.clockSec % durTotal : 0;
    var timerEl = runtime.timerEl || (runtime.timerEl = document.getElementById('sc3dTimeLbl'));
    if (timerEl) {
      timerEl.textContent = cur.toFixed(1) + 's / ' + durTotal.toFixed(1) + 's';
    }
    var seekEl = runtime.seekEl || (runtime.seekEl = document.getElementById('sc3dSeekRng'));
    if (seekEl && !runtime.seeking && durTotal > 0) {
      seekEl.value = String(Math.round((cur / durTotal) * 1000));
    }
  }

  function getComputedDurationSec() {
    if (state.exportDurSec > 0) return state.exportDurSec;
    var b = getBridge();
    if (b && typeof b.getMainCustomDur === 'function') {
      try {
        var md = b.getMainCustomDur();
        if (md && md.enabled && md.seconds > 0) {
          return clamp(md.seconds, 0.5, 120);
        }
      } catch (e) {}
    }
    var data = getItemsMap();
    var maxD = 0;
    getActiveSlotKeys().forEach(function (k) {
      var it = data.map.get(state.slots[k].itemId);
      if (it && Number(it.dur) > 0) {
        maxD = Math.max(maxD, Number(it.dur));
      }
    });
    return clamp(maxD || 5, 1.5, 30);
  }

  function getExportDims(aspect, qualityStr, isPng) {
    var baseShort = parseInt(qualityStr, 10) || 1080;
    if (!isPng && baseShort > 1440) baseShort = 1440;
    var asp = ASPECT_MAP[aspect] || ASPECT_MAP['16:9'];
    var w, h;
    if (asp.w >= asp.h) {
      h = baseShort;
      w = Math.round((h * asp.w) / asp.h);
    } else {
      w = baseShort;
      h = Math.round((w * asp.h) / asp.w);
    }
    w = Math.max(360, w - (w % 2));
    h = Math.max(360, h - (h % 2));
    return { w: w, h: h };
  }

  function previewLoop(now) {
    if (!state.open || state.exporting) {
      runtime.rafId = 0;
      return;
    }
    if (document.hidden) {
      runtime.lastTickMs = now;
      runtime.rafId = window.requestAnimationFrame(previewLoop);
      return;
    }
    // Cap live preview to silky 24fps (3 phones) / 30fps (1-2 phones) -> ~60-80% lower CPU & heat!
    // Exports always run at full exact 30/60fps.
    var minFrameMs = state.phoneCount >= 3 ? 40 : 32;
    if (!runtime.lastDrawMs) runtime.lastDrawMs = 0;
    if (now - runtime.lastDrawMs < minFrameMs && !runtime.dirty) {
      runtime.rafId = window.requestAnimationFrame(previewLoop);
      return;
    }

    var cv = runtime.previewCv;
    if (!cv || !cv.isConnected) {
      cv = document.getElementById('sc3dCanvas');
      runtime.previewCv = cv;
      runtime.previewCtx = cv ? cv.getContext('2d') : null;
      runtime.timerEl = document.getElementById('sc3dTimeLbl');
      runtime.seekEl = document.getElementById('sc3dSeekRng');
    }
    if (cv) {
      var asp = ASPECT_MAP[state.aspect] || ASPECT_MAP['16:9'];
      var targetW = asp.w > asp.h ? 800 : asp.w === asp.h ? 560 : 420;
      var targetH = Math.round((targetW * asp.h) / asp.w);
      if (cv.width !== targetW || cv.height !== targetH) {
        cv.width = targetW;
        cv.height = targetH;
        runtime.dirty = true;
      }
      if (!runtime.lastTickMs) runtime.lastTickMs = now;
      var dt = Math.min(0.08, Math.max(0, (now - runtime.lastTickMs) / 1000));
      runtime.lastTickMs = now;

      if (state.playing && !runtime.seeking) {
        runtime.clockSec += dt;
        runtime.dirty = true;
      }

      if (runtime.dirty) {
        runtime.dirty = false;
        runtime.lastDrawMs = now;
        runtime.isExportPass = false;
        stepDeterministicSlotsToClock(runtime.clockSec);
        var ctx = runtime.previewCtx || (runtime.previewCtx = cv.getContext('2d'));
        var data = getItemsMap(false);
        composeShowcaseFrame(ctx, targetW, targetH, runtime.clockSec, data.map);
        syncTimeScrubberUi(now, false);
      }
    }
    runtime.rafId = window.requestAnimationFrame(previewLoop);
  }

  function startPreviewLoop() {
    if (runtime.rafId) return;
    runtime.lastTickMs = performance.now();
    runtime.lastDrawMs = 0;
    runtime.rafId = window.requestAnimationFrame(previewLoop);
  }

  function stopPreviewLoop() {
    if (runtime.rafId) {
      window.cancelAnimationFrame(runtime.rafId);
      runtime.rafId = 0;
    }
  }

  function setExportProgressUi(active, pct, text) {
    var box = document.getElementById('sc3dExpProgressWrap');
    var bar = document.getElementById('sc3dExpBar');
    var lbl = document.getElementById('sc3dExpLbl');
    var btns = document.querySelectorAll('.sc3d-exp-action');
    var cancelBtn = document.getElementById('sc3dExpCancelBtn');
    if (box) box.style.display = active ? 'flex' : 'none';
    if (bar) bar.style.width = clamp(pct || 0, 0, 100) + '%';
    if (lbl) lbl.textContent = text || '';
    btns.forEach(function (el) {
      el.disabled = !!active;
    });
    if (cancelBtn) cancelBtn.style.display = active ? 'inline-flex' : 'none';
  }

  async function buildDeterministicExportPlayers(itemsMap, targetW, targetH) {
    var b = getBridge();
    var expPlayers = {};
    var expHosts = {};
    var activeKeys = getActiveSlotKeys();
    var estPhoneH = Math.round(targetH * 0.85);
    var estPhoneW = Math.round(estPhoneH * (PHONE_W / PHONE_H));

    for (var i = 0; i < activeKeys.length; i++) {
      var k = activeKeys[i];
      var id = state.slots[k].itemId;
      var it = id != null ? itemsMap.get(id) : null;
      if (!it) continue;
      if (typeof b.ensureItemMediaReady === 'function') {
        await b.ensureItemMediaReady(it);
      }
      var host = document.createElement('div');
      host.className = 'sc3d-offhost';
      var bin = ensureOffHostsBin();
      if (bin) bin.appendChild(host);
      expHosts[k] = host;
      try {
        var P = await b.mkPlayer(it, host, {
          loop: true,
          hiRes: true,
          manual: true,
          targetW: estPhoneW,
          targetH: estPhoneH,
          preferCanvas2d: true,
        });
        if (P && typeof P.waitReady === 'function') await P.waitReady();
        expPlayers[k] = P;
      } catch (e) {
        console.warn('Export slot player init failed:', k, e);
      }
    }
    return { expPlayers: expPlayers, expHosts: expHosts };
  }

  function cleanupDeterministicExportPlayers(bundle) {
    if (!bundle) return;
    Object.keys(bundle.expPlayers || {}).forEach(function (k) {
      var P = bundle.expPlayers[k];
      if (P && typeof P.destroy === 'function') {
        try {
          P.destroy();
        } catch (e) {}
      }
    });
    Object.keys(bundle.expHosts || {}).forEach(function (k) {
      var h = bundle.expHosts[k];
      if (h) h.remove();
    });
  }

  async function renderSingleFrameExport(bundle, itemsMap, ctx, W, H, sec) {
    var activeKeys = getActiveSlotKeys();
    for (var i = 0; i < activeKeys.length; i++) {
      var k = activeKeys[i];
      var P = bundle.expPlayers[k];
      var it = itemsMap.get(state.slots[k].itemId);
      if (P && typeof P.stepTo === 'function' && it) {
        var nat = Math.max(0.05, Number(it.dur) || 3);
        var localSec = Math.min(nat - (it.fmt === 'mp4' ? 0.002 : 0.0005), sec % nat);
        try {
          await P.stepTo(Math.max(0, localSec));
        } catch (e) {}
      }
    }
    // Temporarily point runtime.players to expPlayers for renderPhoneToBuffer
    var savedPlayers = runtime.players;
    var savedExportPass = runtime.isExportPass;
    runtime.players = bundle.expPlayers;
    runtime.isExportPass = true;
    try {
      composeShowcaseFrame(ctx, W, H, sec, itemsMap);
    } finally {
      runtime.players = savedPlayers;
      runtime.isExportPass = savedExportPass;
    }
  }

  async function exportPngSnapshot() {
    var b = getBridge();
    if (!b || state.exporting) return;
    var data = getItemsMap();
    var hasAny = getActiveSlotKeys().some(function (k) {
      return state.slots[k].itemId != null && data.map.has(state.slots[k].itemId);
    });
    if (!hasAny) {
      b.toast && b.toast(tr('needGiftFirst'));
      return;
    }

    state.exporting = true;
    state.exportCancel = false;
    stopPreviewLoop();
    setExportProgressUi(true, 18, tr('preparing'));

    var bundle = null;
    try {
      var dims = getExportDims(state.aspect, state.exportQuality, true);
      bundle = await buildDeterministicExportPlayers(data.map, dims.w, dims.h);
      var outCv = document.createElement('canvas');
      outCv.width = dims.w;
      outCv.height = dims.h;
      var ctx = outCv.getContext('2d');
      var sampleSec = runtime.clockSec || 0.25;
      setExportProgressUi(true, 75, tr('finalizing'));
      await renderSingleFrameExport(bundle, data.map, ctx, dims.w, dims.h, sampleSec);
      var blob = await new Promise(function (res) {
        outCv.toBlob(res, 'image/png', 1.0);
      });
      if (blob) {
        await b.save('Mobile_Gift_Showcase_3D_' + dims.w + 'x' + dims.h + '.png', blob);
        b.toast && b.toast(tr('doneExportPng'));
      }
    } catch (err) {
      console.error('3D Showcase PNG export error:', err);
      b.toast && b.toast(err.message || 'Export error');
    } finally {
      cleanupDeterministicExportPlayers(bundle);
      state.exporting = false;
      setExportProgressUi(false, 0, '');
      if (state.open) startPreviewLoop();
    }
  }

  async function prepareAudioPlan(entries) {
    // entries: [{ it, startSec, durSec, loop }]
    if (!state.exportAudio) return [];
    var b = getBridge();
    if (!b || typeof b.decodeItemAudioBuffer !== 'function' || !entries || !entries.length) return [];
    var cache = new Map();
    var out = [];
    for (var i = 0; i < entries.length; i++) {
      var ent = entries[i];
      if (!ent || !ent.it) continue;
      var id = ent.it.id;
      var buf = cache.has(id) ? cache.get(id) : null;
      if (!cache.has(id)) {
        try {
          buf = await b.decodeItemAudioBuffer(ent.it);
        } catch (e) {
          buf = null;
        }
        cache.set(id, buf);
      }
      if (buf && buf.length > 0 && buf.numberOfChannels > 0) {
        out.push({
          buf: buf,
          startSec: Math.max(0, Number(ent.startSec) || 0),
          durSec: Math.max(0.05, Number(ent.durSec) || buf.duration || 1),
          loop: ent.loop !== false,
        });
      }
    }
    return out;
  }

  async function renderMixedAudioBuffer(audioPlan, totalDurSec) {
    if (!audioPlan || !audioPlan.length) return null;
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) return null;
    var sr = 48000;
    var ch = 2;
    var totalFrames = Math.max(1024, Math.ceil(totalDurSec * sr));
    var off = new OAC(ch, totalFrames, sr);

    // Group overlapping count to softly normalize simultaneous multi-phone audio without clipping
    var overlapMax = 1;
    for (var k = 0; k < audioPlan.length; k++) {
      var a = audioPlan[k];
      var aEnd = a.startSec + a.durSec;
      var ov = 1;
      for (var m = 0; m < audioPlan.length; m++) {
        if (m === k) continue;
        var o = audioPlan[m];
        var oEnd = o.startSec + o.durSec;
        if (o.startSec < aEnd - 0.05 && oEnd > a.startSec + 0.05) ov++;
      }
      if (ov > overlapMax) overlapMax = ov;
    }
    var baseGain = overlapMax > 1 ? 1 / Math.sqrt(overlapMax) : 1.0;

    for (var i = 0; i < audioPlan.length; i++) {
      var seg = audioPlan[i];
      var buf = seg.buf;
      var natDur = Math.max(0.02, buf.duration || (buf.length / Math.max(1, buf.sampleRate || sr)));
      var endSec = Math.min(totalDurSec, seg.startSec + seg.durSec);
      if (endSec <= seg.startSec + 0.01) continue;

      var gainNode = off.createGain();
      var fade = Math.min(0.03, (endSec - seg.startSec) * 0.15);
      gainNode.gain.setValueAtTime(0.0001, seg.startSec);
      gainNode.gain.linearRampToValueAtTime(baseGain, seg.startSec + fade);
      gainNode.gain.setValueAtTime(baseGain, Math.max(seg.startSec + fade, endSec - fade));
      gainNode.gain.linearRampToValueAtTime(0.0001, endSec);
      gainNode.connect(off.destination);

      var pos = seg.startSec;
      while (pos < endSec - 0.005) {
        var playDur = Math.min(natDur, endSec - pos);
        var srcNode = off.createBufferSource();
        srcNode.buffer = buf;
        srcNode.connect(gainNode);
        srcNode.start(pos, 0, playDur);
        if (!seg.loop) break;
        pos += natDur;
      }
    }
    try {
      return await off.startRendering();
    } catch (e) {
      return null;
    }
  }

  async function encodeMixedAudioTrack(rendered, muxer, AudioEncoderCls, resolveAeCfg) {
    if (!rendered || !rendered.length || typeof AudioEncoderCls !== 'function') return;
    try {
      var sr = rendered.sampleRate || 48000;
      var ch = Math.min(2, rendered.numberOfChannels || 2);
      var totalFrames = rendered.length;
      var aeCfg = resolveAeCfg ? await resolveAeCfg(sr, ch) : { codec: 'mp4a.40.2', sampleRate: sr, numberOfChannels: ch, bitrate: 192000 };
      if (!aeCfg) return;
      var aEnc = new AudioEncoderCls({
        output: function (chunk, meta) {
          muxer.addAudioChunk(chunk, meta);
        },
        error: function (e) {
          console.warn('3D audio enc error:', e);
        },
      });
      aEnc.configure(aeCfg);
      var blockSize = 1024;
      for (var pos = 0; pos < totalFrames; pos += blockSize) {
        var frames = Math.min(blockSize, totalFrames - pos);
        var planar = new Float32Array(frames * ch);
        for (var c = 0; c < ch; c++) {
          var chanData = rendered.getChannelData(c < rendered.numberOfChannels ? c : 0);
          planar.set(chanData.subarray(pos, pos + frames), c * frames);
        }
        var aData = new AudioData({
          format: 'f32-planar',
          sampleRate: sr,
          numberOfChannels: ch,
          numberOfFrames: frames,
          timestamp: Math.round((pos / sr) * 1e6),
          data: planar,
        });
        aEnc.encode(aData);
        aData.close();
      }
      await aEnc.flush();
      aEnc.close();
    } catch (err) {
      console.warn('3D Showcase audio encode skipped:', err);
    }
  }

  function startMediaRecorderAudio(renderedBuf) {
    if (!renderedBuf) return null;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      var ctx = new AC();
      var dest = ctx.createMediaStreamDestination();
      var src = ctx.createBufferSource();
      src.buffer = renderedBuf;
      src.connect(dest);
      if (ctx.state === 'suspended') {
        try { ctx.resume(); } catch (e) {}
      }
      src.start(0);
      return {
        track: dest.stream.getAudioTracks()[0] || null,
        cleanup: function () {
          try { src.stop(); } catch (e) {}
          try { ctx.close(); } catch (e) {}
        },
      };
    } catch (e) {
      return null;
    }
  }

  async function exportMp4Video() {
    var b = getBridge();
    if (!b || state.exporting) return;
    var data = getItemsMap(true);
    var activeKeys = getActiveSlotKeys();
    var hasAny = activeKeys.some(function (k) {
      return state.slots[k].itemId != null && data.map.has(state.slots[k].itemId);
    });
    if (!hasAny) {
      b.toast && b.toast(tr('needGiftFirst'));
      return;
    }

    state.exporting = true;
    state.exportCancel = false;
    stopPreviewLoop();
    ['center', 'left', 'right'].forEach(function (k) {
      runtime.players[k] && runtime.players[k].pause && runtime.players[k].pause();
    });

    setExportProgressUi(true, 4, tr('preparing'));

    var bundle = null;
    var mrAudio = null;
    try {
      var dims = getExportDims(state.aspect, state.exportQuality, false);
      var fps = clamp(Number(state.exportFps) || 30, 24, 60);
      var totalDur = getComputedDurationSec();
      var totalFrames = Math.max(2, Math.round(totalDur * fps));
      var speedMode = typeof b.getExportSpeed === 'function' ? b.getExportSpeed() : 'turbo';

      bundle = await buildDeterministicExportPlayers(data.map, dims.w, dims.h);
      var audioEntries = [];
      activeKeys.forEach(function (k) {
        var it = data.map.get(state.slots[k].itemId);
        if (it) audioEntries.push({ it: it, startSec: 0, durSec: totalDur, loop: true });
      });
      var audioPlan = await prepareAudioPlan(audioEntries);

      // PRIMARY PATH: Use the EXACT main Gifts Studio hardware-accelerated WebCodecs MP4 export engine!
      if (typeof b.encodeShowcaseMP4 === 'function') {
        var mp4Blob = await b.encodeShowcaseMP4({
          W: dims.w,
          H: dims.h,
          fps: fps,
          totalDur: totalDur,
          totalFrames: totalFrames,
          speedMode: speedMode,
          audioClips: audioPlan,
          shouldCancel: function () { return !!state.exportCancel; },
          prog: function (v) {
            var pct = 6 + Math.round(clamp(v, 0, 1) * 92);
            var fEst = Math.min(totalFrames, Math.max(1, Math.round(v * totalFrames)));
            setExportProgressUi(true, pct, v >= 0.92 ? tr('finalizing') : tr('encodingFrame') + ' ' + fEst + ' / ' + totalFrames);
          },
          renderFrame: async function (fIdx, rCtx) {
            await renderSingleFrameExport(bundle, data.map, rCtx, dims.w, dims.h, fIdx / fps);
          },
        });
        if (state.exportCancel) return;
        if (mp4Blob && mp4Blob.size > 64) {
          setExportProgressUi(true, 100, tr('finalizing'));
          await b.save('Mobile_Gift_Showcase_3D_' + dims.w + 'x' + dims.h + '.mp4', mp4Blob);
          b.toast && b.toast(tr('doneExportMp4'));
          return;
        }
      }

      // Secondary fallback ONLY if WebCodecs is unavailable in this browser
      var outCv = document.createElement('canvas');
      outCv.width = dims.w;
      outCv.height = dims.h;
      var ctx = outCv.getContext('2d');
      var renderedAudio = audioPlan.length ? await renderMixedAudioBuffer(audioPlan, totalDur) : null;
      var hasAudio = !!(renderedAudio && renderedAudio.length > 0);
      var stream = outCv.captureStream(fps);
      stream.__internalExport = true;
      if (hasAudio) {
        mrAudio = startMediaRecorderAudio(renderedAudio);
        if (mrAudio && mrAudio.track) stream.addTrack(mrAudio.track);
      }
      var mimeInfo = typeof b.pickMime === 'function' ? b.pickMime(hasAudio) : { type: 'video/webm', ext: 'webm' };
      var chunks = [];
      var rec = new MediaRecorder(stream, {
        mimeType: mimeInfo.type,
        videoBitsPerSecond: Math.round(clamp(dims.w * dims.h * fps * 0.16, 4000000, 20000000)),
      });
      rec.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      var recDone = new Promise(function (res) { rec.onstop = res; });
      rec.start(120);
      var frameMs = 1000 / fps;
      for (var fi = 0; fi < totalFrames; fi++) {
        if (state.exportCancel) break;
        await renderSingleFrameExport(bundle, data.map, ctx, dims.w, dims.h, fi / fps);
        setExportProgressUi(true, 10 + Math.round(((fi + 1) / totalFrames) * 85), tr('encodingFrame') + ' ' + (fi + 1) + '/' + totalFrames);
        await (b.bgSleep ? b.bgSleep(frameMs) : new Promise(function (r) { setTimeout(r, frameMs); }));
      }
      rec.stop();
      await recDone;
      if (!state.exportCancel) {
        var outBlob = new Blob(chunks, { type: mimeInfo.type || 'video/webm' });
        await b.save('Mobile_Gift_Showcase_3D_' + dims.w + 'x' + dims.h + '.' + (mimeInfo.ext || 'webm'), outBlob);
        b.toast && b.toast(tr('doneExportMp4'));
      }
    } catch (err) {
      console.error('3D Showcase video export error:', err);
      b.toast && b.toast(err.message || 'Export error');
    } finally {
      if (mrAudio && mrAudio.cleanup) mrAudio.cleanup();
      cleanupDeterministicExportPlayers(bundle);
      state.exporting = false;
      state.exportCancel = false;
      setExportProgressUi(false, 0, '');
      if (state.open) {
        runtime.dirty = true;
        updatePlaybackOnSlots();
        startPreviewLoop();
      }
    }
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent =
      '#showcase3dOpenBtn{border-color:rgba(245,185,66,.55);background:linear-gradient(135deg,rgba(124,92,255,.22),rgba(245,185,66,.16));color:#fef3c7;font-weight:800}' +
      '#showcase3dOpenBtn:hover{border-color:#fbbf24;background:linear-gradient(135deg,rgba(124,92,255,.35),rgba(245,185,66,.26))}' +
      '#showcase3dOpenBtn.sc3d-linked{border-color:#22c55e!important;box-shadow:0 0 12px rgba(34,197,94,.28)}' +
      '#showcase3dExportToggleBtn.wm-on{color:#ecfdf5!important;background:rgba(16,185,129,.26)!important;border-color:#22c55e!important}' +
      '#showcase3dExportToggleBtn.wm-on #showcase3dExpDot{background:#22c55e;box-shadow:0 0 8px #22c55e}' +
      '#showcase3dTplBtn{border-color:rgba(167,139,250,.48);background:rgba(124,92,255,.16);color:#ede9fe;font-weight:700}' +
      '#showcase3dTplBtn:hover{border-color:#c4b5fd;background:rgba(124,92,255,.28)}' +
      '#showcase3dTplBtn.wm-on{color:#ecfdf5!important;background:rgba(16,185,129,.24)!important;border-color:#22c55e!important}' +
      '#sc3dTplPop{position:fixed;z-index:99980;width:min(350px,calc(100vw - 20px));background:rgba(12,17,29,.97);border:1px solid rgba(167,139,250,.32);border-radius:14px;padding:12px;box-shadow:0 18px 46px rgba(0,0,0,.62);display:none;flex-direction:column;gap:10px;color:#f1f5f9;font-family:inherit;backdrop-filter:blur(12px)}' +
      '#sc3dTplPop.open{display:flex}' +
      '.sc3d-tpl-head{display:flex;flex-direction:column;gap:2px}' +
      '.sc3d-tpl-title{font-size:13px;font-weight:800;color:#fef3c7}' +
      '.sc3d-tpl-sub{font-size:11px;color:#94a3b8}' +
      '.sc3d-tpl-modes{display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#070b15;padding:3px;border-radius:10px;border:1px solid rgba(255,255,255,.08)}' +
      '.sc3d-tpl-modes button{border:0;border-radius:8px;padding:6px 8px;font:inherit;font-size:11px;font-weight:700;background:transparent;color:#94a3b8;cursor:pointer;transition:background .12s,color .12s}' +
      '.sc3d-tpl-modes button.act{background:linear-gradient(135deg,#7c5cff,#5b3fe0);color:#fff}' +
      '.sc3d-tpl-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px;max-height:260px;overflow-y:auto}' +
      '.sc3d-tpl-card{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:#131b2e;color:#f1f5f9;cursor:pointer;text-align:start;font:inherit;font-size:11.5px;font-weight:700;transition:border-color .12s,background .12s}' +
      '.sc3d-tpl-card:hover{border-color:rgba(167,139,250,.6);background:#1b2540}' +
      '.sc3d-tpl-card.act{border-color:#22c55e;background:rgba(16,185,129,.18)}' +
      '.sc3d-tpl-sw{width:28px;height:28px;border-radius:8px;flex-shrink:0;border:1px solid rgba(255,255,255,.22);display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:900;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.7)}' +
      '.sc3d-tpl-meta{display:flex;flex-direction:column;min-width:0;line-height:1.25}' +
      '.sc3d-tpl-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.sc3d-tpl-cnt{font-size:9.5px;color:#94a3b8;font-weight:600}' +
      '.sc3d-tpl-foot{display:flex;align-items:center;justify-content:space-between;gap:6px;border-top:1px solid rgba(255,255,255,.08);padding-top:8px}' +
      '.sc3d-tpl-foot button{flex:1;border:1px solid rgba(255,255,255,.14);border-radius:8px;padding:6px 8px;font:inherit;font-size:11px;font-weight:700;background:#141b2d;color:#e2e8f0;cursor:pointer}' +
      '.sc3d-tpl-foot button:hover{background:#1f2a44}' +
      '.sc3d-tpl-foot button.sc3d-tpl-off{color:#fca5a5;border-color:rgba(248,113,113,.3)}' +
      '.sc3d-link-bar{display:flex;flex-direction:column;gap:2px;padding:6px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:rgba(15,23,42,.85);transition:border-color .15s,background .15s}' +
      '.sc3d-link-bar.on{border-color:#22c55e;background:linear-gradient(135deg,rgba(16,185,129,.18),rgba(124,92,255,.14));box-shadow:0 0 14px rgba(16,185,129,.18)}' +
      '.sc3d-link-sub{font-size:10px;color:#94a3b8;line-height:1.25}' +
      '.sc3d-btn-emerald{background:linear-gradient(135deg,#10b981,#059669);border-color:#34d399;color:#ecfdf5;font-weight:800}' +
      '.sc3d-btn-emerald:hover:not(:disabled){background:linear-gradient(135deg,#34d399,#10b981)}' +
      '#' + MODAL_ID + '{position:fixed;inset:0;width:100vw;height:100dvh;z-index:99980;display:none;background:rgba(5,7,13,.98);color:#f8fafc;font-family:inherit;contain:layout style}' +
      '#' + MODAL_ID + '.open{display:flex;flex-direction:column}' +
      '.sc3d-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 16px;border-bottom:1px solid rgba(255,255,255,.09);background:rgba(13,17,28,.96);flex-shrink:0}' +
      '.sc3d-title-grp{min-width:0}.sc3d-title{margin:0;font-size:15px;font-weight:800;display:flex;align-items:center;gap:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.sc3d-sub{margin:2px 0 0;font-size:11px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.sc3d-head-acts{display:flex;align-items:center;gap:6px;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end}' +
      '.sc3d-mob-tabs{display:none;gap:6px;padding:6px 12px;background:#0c111f;border-bottom:1px solid rgba(255,255,255,.08);flex-shrink:0}' +
      '.sc3d-mob-tabs button{flex:1;border:1px solid rgba(255,255,255,.1);background:#141b2e;color:#94a3b8;border-radius:8px;padding:6px 8px;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer}' +
      '.sc3d-mob-tabs button.act{background:#7c5cff;border-color:#a78bfa;color:#fff}' +
      '.sc3d-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:7px 11px;border-radius:9px;border:1px solid rgba(255,255,255,.13);background:#182034;color:#f1f5f9;font:inherit;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;transition:border-color .15s,background .15s}' +
      '.sc3d-btn:hover:not(:disabled){border-color:#8b5cf6;background:#202b45}' +
      '.sc3d-btn:disabled{opacity:.5;cursor:not-allowed}' +
      '.sc3d-btn-primary{background:linear-gradient(135deg,#7c5cff,#6366f1);border-color:rgba(167,139,250,.6);color:#fff}' +
      '.sc3d-btn-primary:hover:not(:disabled){background:linear-gradient(135deg,#8b5cf6,#4f46e5)}' +
      '.sc3d-btn-gold{background:linear-gradient(135deg,#f59e0b,#d97706);border-color:#fbbf24;color:#0b0e17;font-weight:800}' +
      '.sc3d-btn-gold:hover:not(:disabled){background:linear-gradient(135deg,#fbbf24,#f59e0b)}' +
      '.sc3d-btn-danger{background:rgba(220,38,38,.2);border-color:rgba(248,113,113,.45);color:#fecaca}' +
      '.sc3d-body{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) clamp(350px,28vw,430px);overflow:hidden;transition:grid-template-columns .18s ease}' +
      '#' + MODAL_ID + '.side-collapsed .sc3d-body{grid-template-columns:minmax(0,1fr) 0px}' +
      '#' + MODAL_ID + '.side-collapsed .sc3d-side{opacity:0;pointer-events:none;border-inline-start:0}' +
      '.sc3d-stage-col{position:relative;display:flex;flex-direction:column;min-height:0;background:radial-gradient(circle at 50% 42%,#131a2d 0%,#06080f 100%);padding:12px}' +
      '.sc3d-canvas-wrap{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;position:relative;border-radius:16px;border:1px solid rgba(255,255,255,.08);overflow:hidden;background:radial-gradient(circle at 50% 42%,#141a2b 0%,#060911 100%)}' +
      '.sc3d-canvas-wrap.is-tr{background:repeating-conic-gradient(#141824 0 25%,#0b0e17 0 50%) 0 0/20px 20px}' +
      '#sc3dCanvas{max-width:100%;max-height:100%;width:auto;height:auto;display:block;object-fit:contain;border-radius:8px;border:1px solid rgba(255,255,255,.10);cursor:grab;touch-action:none}' +
      '.sc3d-canvas-wrap.is-dragging #sc3dCanvas{cursor:grabbing}' +
      '.sc3d-canvas-hint{position:absolute;bottom:8px;left:50%;transform:translateX(-50%);background:rgba(7,11,21,.76);border:1px solid rgba(255,255,255,.1);color:#cbd5e1;font-size:10.5px;padding:3px 10px;border-radius:999px;pointer-events:none;white-space:nowrap;backdrop-filter:blur(6px)}' +
      '.sc3d-empty-hint{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center;background:rgba(6,9,16,.78);backdrop-filter:blur(6px)}' +
      '.sc3d-empty-hint.show{display:flex}' +
      '.sc3d-transport{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding:7px 12px;border-radius:12px;background:#101625;border:1px solid rgba(255,255,255,.08)}' +
      '.sc3d-trans-grp{display:flex;align-items:center;gap:6px;flex-wrap:wrap}' +
      '.sc3d-seek{flex:1;min-width:90px;accent-color:#7c5cff;cursor:pointer;height:5px}' +
      '.sc3d-time{font-size:12px;font-weight:700;color:#cbd5e1;font-variant-numeric:tabular-nums;padding:0 4px;white-space:nowrap}' +
      '.sc3d-side{display:flex;flex-direction:column;min-height:0;border-inline-start:1px solid rgba(255,255,255,.09);background:#0f1422;overflow:hidden}' +
      '.sc3d-scroll{flex:1;min-height:0;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:12px}' +
      '.sc3d-card{background:#151c2e;border:1px solid rgba(255,255,255,.08);border-radius:13px;padding:11px;display:flex;flex-direction:column;gap:9px}' +
      '.sc3d-card-title{font-size:12.5px;font-weight:800;color:#e2e8f0;margin:0;display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;user-select:none}' +
      '.sc3d-card.collapsed{gap:0}.sc3d-card.collapsed > :not(.sc3d-card-title){display:none}' +
      '.sc3d-seg{display:grid;gap:4px;background:#0b101b;padding:4px;border-radius:10px;border:1px solid rgba(255,255,255,.06)}' +
      '.sc3d-seg.c3{grid-template-columns:repeat(3,1fr)}.sc3d-seg.c4{grid-template-columns:repeat(4,1fr)}.sc3d-seg.c2{grid-template-columns:repeat(2,1fr)}' +
      '.sc3d-seg button{border:0;background:transparent;color:#94a3b8;padding:7px 6px;border-radius:7px;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}' +
      '.sc3d-seg button.act{background:#7c5cff;color:#fff}' +
      '.sc3d-field{display:flex;flex-direction:column;gap:5px}' +
      '.sc3d-lbl-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:#cbd5e1;font-weight:600}' +
      '.sc3d-val{font-variant-numeric:tabular-nums;color:#a78bfa;font-weight:700}' +
      '.sc3d-sel,.sc3d-rng{width:100%}' +
      '.sc3d-sel{padding:7px 9px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:#0c111d;color:#f8fafc;font:inherit;font-size:12px}' +
      '.sc3d-rng{accent-color:#7c5cff;cursor:pointer}' +
      '.sc3d-row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}' +
      '.sc3d-chk{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:600;color:#e2e8f0;cursor:pointer}' +
      '.sc3d-chk input{width:16px;height:16px;accent-color:#22d3a7;cursor:pointer}' +
      '.sc3d-colors{display:flex;align-items:center;gap:8px;flex-wrap:wrap}' +
      '.sc3d-colbox{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:#cbd5e1}' +
      '.sc3d-colbox input[type="color"]{width:28px;height:24px;border:1px solid rgba(255,255,255,.18);border-radius:6px;background:transparent;padding:0;cursor:pointer}' +
      '.sc3d-foot{padding:8px 12px;border-top:1px solid rgba(255,255,255,.09);background:#121829;display:flex;flex-direction:column;gap:6px;flex-shrink:0}' +
      '.sc3d-foot-exp-row{display:grid;grid-template-columns:1.25fr 1fr;gap:6px}' +
      '.sc3d-foot-exp-row .sc3d-btn{padding:7px 8px;font-size:11.5px;overflow:hidden;text-overflow:ellipsis}' +
      '#sc3dApplyReturnBtn{padding:7px 10px;font-size:12px}' +
      '#sc3dExpProgressWrap{display:none;flex-direction:column;gap:5px}' +
      '.sc3d-prog-track{height:7px;border-radius:999px;background:#090d16;overflow:hidden}' +
      '.sc3d-prog-fill{height:100%;width:0;background:linear-gradient(90deg,#22d3a7,#7c5cff);transition:width .12s}' +
      '.sc3d-offhost{position:fixed;left:-99999px;top:-99999px;width:480px;height:480px;opacity:0.001;pointer-events:none;overflow:hidden}' +
      '@media (max-width:1024px){' +
        '.sc3d-mob-tabs{display:grid;grid-template-columns:repeat(3,1fr)}' +
        '.sc3d-body{grid-template-columns:1fr!important;grid-template-rows:minmax(240px,42dvh) minmax(0,1fr)}' +
        '.sc3d-side{border-inline-start:0;border-top:1px solid rgba(255,255,255,.09);opacity:1!important;pointer-events:auto!important}' +
        '#' + MODAL_ID + '.mob-stage .sc3d-body{grid-template-rows:minmax(0,1fr) 0px}' +
        '#' + MODAL_ID + '.mob-stage .sc3d-side{display:none}' +
        '#' + MODAL_ID + '.mob-controls .sc3d-body{grid-template-rows:0px minmax(0,1fr)}' +
        '#' + MODAL_ID + '.mob-controls .sc3d-stage-col{display:none}' +
        '.sc3d-sub,#sc3dToggleSideBtn{display:none}' +
      '}' +
      '@media (max-width:600px){' +
        '.sc3d-head{padding:8px 10px}.sc3d-title{font-size:13px}.sc3d-btn{padding:6px 8px;font-size:11px}' +
        '.sc3d-canvas-hint{display:none}' +
      '}';
    document.head.appendChild(st);
  }

  function buildDomOnce() {
    if (runtime.domBuilt && document.getElementById(MODAL_ID)) return;
    injectStyles();
    var m = document.createElement('div');
    m.id = MODAL_ID;
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.innerHTML =
      '<div class="sc3d-head">' +
        '<div class="sc3d-title-grp">' +
          '<h2 class="sc3d-title" id="sc3dTitle"></h2>' +
          '<p class="sc3d-sub" id="sc3dSub"></p>' +
        '</div>' +
        '<div class="sc3d-head-acts">' +
          '<input type="file" id="sc3dFileInp" multiple hidden accept=".svga,.pag,.vap,.yyeva,.lottie,.dotlottie,.json,.mp4,.mov,.webm,.gif,.webp,.apng,.png,.jpg,.jpeg,.svg,.zip"/>' +
          '<input type="file" id="sc3dBgFileInp" hidden accept="image/*"/>' +
          '<button type="button" class="sc3d-btn" id="sc3dFullscreenBtn"></button>' +
          '<button type="button" class="sc3d-btn" id="sc3dToggleSideBtn"></button>' +
          '<button type="button" class="sc3d-btn sc3d-btn-primary" id="sc3dUploadBtn"></button>' +
          '<button type="button" class="sc3d-btn" id="sc3dCloseBtn"></button>' +
        '</div>' +
      '</div>' +
      '<div class="sc3d-mob-tabs" id="sc3dMobTabs">' +
        '<button type="button" data-mob="stage" id="sc3dMobStageBtn"></button>' +
        '<button type="button" data-mob="controls" id="sc3dMobControlsBtn"></button>' +
        '<button type="button" data-mob="split" id="sc3dMobSplitBtn" class="act"></button>' +
      '</div>' +
      '<div class="sc3d-body">' +
        '<div class="sc3d-stage-col">' +
          '<div class="sc3d-canvas-wrap">' +
            '<canvas id="sc3dCanvas" width="1280" height="720"></canvas>' +
            '<div class="sc3d-canvas-hint" id="sc3dCanvasHint"></div>' +
            '<div class="sc3d-empty-hint" id="sc3dEmptyHint">' +
              '<div style="font-size:34px">📲✨</div>' +
              '<div id="sc3dEmptyTitle" style="font-weight:800;font-size:15px"></div>' +
              '<div id="sc3dEmptySub" style="font-size:12px;color:#94a3b8;max-width:420px"></div>' +
              '<button type="button" class="sc3d-btn sc3d-btn-primary" id="sc3dEmptyUploadBtn"></button>' +
            '</div>' +
          '</div>' +
          '<div class="sc3d-transport">' +
            '<div class="sc3d-trans-grp">' +
              '<button type="button" class="sc3d-btn" id="sc3dPlayBtn"></button>' +
              '<button type="button" class="sc3d-btn" id="sc3dRestartBtn"></button>' +
              '<button type="button" class="sc3d-btn" id="sc3dMuteBtn"></button>' +
              '<button type="button" class="sc3d-btn" id="sc3dResetTransformBtn"></button>' +
            '</div>' +
            '<input type="range" class="sc3d-seek" id="sc3dSeekRng" min="0" max="1000" value="0"/>' +
            '<span class="sc3d-time" id="sc3dTimeLbl">0.0s / 5.0s</span>' +
          '</div>' +
        '</div>' +
        '<aside class="sc3d-side">' +
          '<div class="sc3d-scroll">' +
            '<div class="sc3d-card">' +
              '<div class="sc3d-card-title"><span id="sc3dSecPhones"></span><button type="button" class="sc3d-btn" id="sc3dAutoAssignBtn" style="padding:4px 8px;font-size:11px"></button></div>' +
              '<div class="sc3d-field">' +
                '<div class="sc3d-lbl-row"><span id="sc3dPhoneCountLbl"></span></div>' +
                '<div class="sc3d-seg c3" id="sc3dCountSeg">' +
                  '<button type="button" data-cnt="1" id="sc3dCnt1"></button>' +
                  '<button type="button" data-cnt="2" id="sc3dCnt2"></button>' +
                  '<button type="button" data-cnt="3" id="sc3dCnt3"></button>' +
                '</div>' +
              '</div>' +
              '<div class="sc3d-seg c3" id="sc3dSlotTabSeg">' +
                '<button type="button" data-slot="left" id="sc3dTabLeft"></button>' +
                '<button type="button" data-slot="center" id="sc3dTabCenter"></button>' +
                '<button type="button" data-slot="right" id="sc3dTabRight"></button>' +
              '</div>' +
              '<div class="sc3d-field">' +
                '<div class="sc3d-lbl-row"><span id="sc3dGiftSelectLbl"></span></div>' +
                '<select class="sc3d-sel" id="sc3dSlotGiftSel"></select>' +
              '</div>' +
              '<div class="sc3d-field">' +
                '<div class="sc3d-lbl-row"><span id="sc3dFitLbl"></span></div>' +
                '<select class="sc3d-sel" id="sc3dSlotFitSel">' +
                  '<option value="contain" id="sc3dFitContain"></option>' +
                  '<option value="cover" id="sc3dFitCover"></option>' +
                '</select>' +
              '</div>' +
              '<div class="sc3d-field">' +
                '<div class="sc3d-lbl-row"><span id="sc3dGiftScaleLbl"></span><span class="sc3d-val" id="sc3dGiftScaleVal">100%</span></div>' +
                '<input type="range" class="sc3d-rng" id="sc3dSlotScale" min="45" max="165" value="100"/>' +
              '</div>' +
              '<div class="sc3d-row2">' +
                '<div class="sc3d-field">' +
                  '<div class="sc3d-lbl-row"><span id="sc3dGiftOffsetYLbl"></span><span class="sc3d-val" id="sc3dGiftOffsetYVal">0</span></div>' +
                  '<input type="range" class="sc3d-rng" id="sc3dSlotOffY" min="-200" max="200" value="0"/>' +
                '</div>' +
                '<div class="sc3d-field">' +
                  '<div class="sc3d-lbl-row"><span id="sc3dGiftOffsetXLbl"></span><span class="sc3d-val" id="sc3dGiftOffsetXVal">0</span></div>' +
                  '<input type="range" class="sc3d-rng" id="sc3dSlotOffX" min="-140" max="140" value="0"/>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div class="sc3d-card">' +
              '<div class="sc3d-card-title" id="sc3dSec3d"></div>' +
              '<div class="sc3d-row2">' +
                '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dLayoutPresetLbl"></span></div><select class="sc3d-sel" id="sc3dLayoutPresetSel"></select></div>' +
                '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dFinishLbl"></span></div><select class="sc3d-sel" id="sc3dFinishSel"></select></div>' +
              '</div>' +
              '<div class="sc3d-row2">' +
                '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dAngleLbl"></span><span class="sc3d-val" id="sc3dAngleVal">22°</span></div><input type="range" class="sc3d-rng" id="sc3dAngleRng" min="0" max="40" value="22"/></div>' +
                '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dSpacingLbl"></span><span class="sc3d-val" id="sc3dSpacingVal">100%</span></div><input type="range" class="sc3d-rng" id="sc3dSpacingRng" min="65" max="140" value="100"/></div>' +
              '</div>' +
              '<div class="sc3d-row2">' +
                '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dHeroScaleLbl"></span><span class="sc3d-val" id="sc3dHeroScaleVal">94%</span></div><input type="range" class="sc3d-rng" id="sc3dHeroScaleRng" min="65" max="115" value="94"/></div>' +
                '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dSideScaleLbl"></span><span class="sc3d-val" id="sc3dSideScaleVal">80%</span></div><input type="range" class="sc3d-rng" id="sc3dSideScaleRng" min="55" max="100" value="80"/></div>' +
              '</div>' +
              '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dWallpaperLbl"></span></div><select class="sc3d-sel" id="sc3dWallpaperSel"></select></div>' +
              '<label class="sc3d-chk"><span id="sc3dIslandLbl"></span><input type="checkbox" id="sc3dIslandChk" checked/></label>' +
              '<label class="sc3d-chk"><span id="sc3dFloatLbl"></span><input type="checkbox" id="sc3dFloatChk" checked/></label>' +
            '</div>' +

            '<div class="sc3d-card">' +
              '<div class="sc3d-card-title" id="sc3dSecBgFx"></div>' +
              '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dAspectLbl"></span></div><div class="sc3d-seg c4" id="sc3dAspectSeg">' +
                '<button type="button" data-asp="16:9">16:9</button>' +
                '<button type="button" data-asp="9:16">9:16</button>' +
                '<button type="button" data-asp="1:1">1:1</button>' +
                '<button type="button" data-asp="4:5">4:5</button>' +
              '</div></div>' +
              '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dBgPresetLbl"></span></div><select class="sc3d-sel" id="sc3dBgPresetSel"></select></div>' +
              '<div class="sc3d-colors">' +
                '<label class="sc3d-colbox"><span id="sc3dBgC1Lbl"></span><input type="color" id="sc3dBgC1"/></label>' +
                '<label class="sc3d-colbox"><span id="sc3dBgC2Lbl"></span><input type="color" id="sc3dBgC2"/></label>' +
                '<label class="sc3d-colbox"><span id="sc3dGlowColorLbl"></span><input type="color" id="sc3dGlowCol"/></label>' +
                '<button type="button" class="sc3d-btn" id="sc3dBgImgBtn" style="padding:5px 9px;font-size:11px"></button>' +
                '<button type="button" class="sc3d-btn" id="sc3dBgImgClearBtn" style="display:none;padding:5px 9px;font-size:11px"></button>' +
              '</div>' +
              '<div class="sc3d-row2">' +
                '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dGlowIntLbl"></span><span class="sc3d-val" id="sc3dGlowIntVal">65%</span></div><input type="range" class="sc3d-rng" id="sc3dGlowRng" min="0" max="100" value="65"/></div>' +
                '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dShadowIntLbl"></span><span class="sc3d-val" id="sc3dShadowIntVal">72%</span></div><input type="range" class="sc3d-rng" id="sc3dShadowRng" min="0" max="100" value="72"/></div>' +
              '</div>' +
              '<div class="sc3d-row2">' +
                '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dReflectIntLbl"></span><span class="sc3d-val" id="sc3dReflectIntVal">34%</span></div><input type="range" class="sc3d-rng" id="sc3dReflectRng" min="0" max="100" value="34"/></div>' +
                '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dSheenIntLbl"></span><span class="sc3d-val" id="sc3dSheenIntVal">32%</span></div><input type="range" class="sc3d-rng" id="sc3dSheenRng" min="0" max="100" value="32"/></div>' +
              '</div>' +
              '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dSparkleIntLbl"></span><span class="sc3d-val" id="sc3dSparkleIntVal">35%</span></div><input type="range" class="sc3d-rng" id="sc3dSparkleRng" min="0" max="100" value="35"/></div>' +
            '</div>' +

            '<div class="sc3d-card">' +
              '<div class="sc3d-card-title" id="sc3dSecExport"></div>' +
              '<div class="sc3d-row2">' +
                '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dResLbl"></span></div><select class="sc3d-sel" id="sc3dResSel">' +
                  '<option value="720">720p HD</option>' +
                  '<option value="1080" selected>1080p Full HD</option>' +
                  '<option value="1440">2K QHD</option>' +
                  '<option value="2160">4K UHD (PNG)</option>' +
                '</select></div>' +
                '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dFpsLbl"></span></div><select class="sc3d-sel" id="sc3dFpsSel">' +
                  '<option value="30" selected>30 FPS</option>' +
                  '<option value="60">60 FPS</option>' +
                '</select></div>' +
              '</div>' +
              '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dDurLbl"></span></div><select class="sc3d-sel" id="sc3dDurSel"></select></div>' +
              '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dBatchModeLbl"></span></div><select class="sc3d-sel" id="sc3dBatchModeSel"></select></div>' +
              '<label class="sc3d-chk"><span id="sc3dSyncBgLbl"></span><input type="checkbox" id="sc3dSyncBgChk" checked/></label>' +
              '<label class="sc3d-chk"><span id="sc3dSyncWmLbl"></span><input type="checkbox" id="sc3dSyncWmChk" checked/></label>' +
              '<div class="sc3d-field"><div class="sc3d-lbl-row"><span id="sc3dWmPlaceLbl"></span></div><select class="sc3d-sel" id="sc3dWmPlaceSel"></select></div>' +
              '<label class="sc3d-chk"><span id="sc3dCombineSelLbl"></span><input type="checkbox" id="sc3dCombineSelChk" checked/></label>' +
              '<label class="sc3d-chk"><span id="sc3dExportAudioLbl"></span><input type="checkbox" id="sc3dExportAudioChk" checked/></label>' +
            '</div>' +
          '</div>' +
          '<div class="sc3d-foot">' +
            '<div class="sc3d-link-bar" id="sc3dLinkBar">' +
              '<label class="sc3d-chk"><span id="sc3dLinkMainLbl"></span><input type="checkbox" id="sc3dLinkMainChk"/></label>' +
              '<div class="sc3d-link-sub" id="sc3dLinkMainSub"></div>' +
            '</div>' +
            '<button type="button" class="sc3d-btn sc3d-btn-emerald sc3d-exp-action" id="sc3dApplyReturnBtn"></button>' +
            '<div id="sc3dExpProgressWrap">' +
              '<div class="sc3d-lbl-row"><span id="sc3dExpLbl"></span><button type="button" class="sc3d-btn sc3d-btn-danger" id="sc3dExpCancelBtn" style="padding:3px 8px;font-size:11px"></button></div>' +
              '<div class="sc3d-prog-track"><div class="sc3d-prog-fill" id="sc3dExpBar"></div></div>' +
            '</div>' +
            '<div class="sc3d-foot-exp-row">' +
              '<button type="button" class="sc3d-btn sc3d-btn-gold sc3d-exp-action" id="sc3dExpMp4Btn"></button>' +
              '<button type="button" class="sc3d-btn sc3d-btn-primary sc3d-exp-action" id="sc3dExpPngBtn"></button>' +
            '</div>' +
          '</div>' +
        '</aside>' +
      '</div>' +
      '<div id="sc3dOffHosts" aria-hidden="true"></div>';
    document.body.appendChild(m);
    bindDomEvents();
    runtime.domBuilt = true;
    syncUiLanguageAndControls();
  }

  function bindDomEvents() {
    var $ = function (id) {
      return document.getElementById(id);
    };

    $('sc3dCloseBtn').onclick = closeModal;
    $('sc3dFullscreenBtn').onclick = function () {
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'MOTIONTOOLS_3D_NATIVE_FULLSCREEN', action: 'toggle' }, '*');
        } else if (document.fullscreenElement) {
          void document.exitFullscreen().catch(function () {});
        } else {
          var mEl = document.getElementById(MODAL_ID) || document.documentElement;
          void mEl.requestFullscreen().catch(function () {});
        }
      } catch (e) {}
    };
    $('sc3dToggleSideBtn').onclick = function () {
      runtime.sideCollapsed = !runtime.sideCollapsed;
      var m = document.getElementById(MODAL_ID);
      if (m) m.classList.toggle('side-collapsed', runtime.sideCollapsed);
      syncUiLanguageAndControls();
    };
    $('sc3dMobTabs').onclick = function (e) {
      var btn = e.target.closest('button[data-mob]');
      if (!btn) return;
      var mode = btn.getAttribute('data-mob') || 'split';
      runtime.mobViewMode = mode;
      var m = document.getElementById(MODAL_ID);
      if (m) {
        m.classList.toggle('mob-stage', mode === 'stage');
        m.classList.toggle('mob-controls', mode === 'controls');
      }
      document.querySelectorAll('#sc3dMobTabs button').forEach(function (b) {
        b.classList.toggle('act', b.getAttribute('data-mob') === mode);
      });
    };
    document.querySelectorAll('#' + MODAL_ID + ' .sc3d-card-title').forEach(function (hdr) {
      hdr.addEventListener('click', function (ev) {
        if (ev.target && ev.target.closest('button')) return;
        var card = hdr.closest('.sc3d-card');
        if (card) card.classList.toggle('collapsed');
      });
    });

    $('sc3dUploadBtn').onclick = function () {
      $('sc3dFileInp').click();
    };
    $('sc3dEmptyUploadBtn').onclick = function () {
      $('sc3dFileInp').click();
    };
    $('sc3dFileInp').onchange = async function (e) {
      var fl = e.target.files ? Array.from(e.target.files) : [];
      e.target.value = '';
      if (!fl.length) return;
      var b = getBridge();
      if (!b || typeof b.addFiles !== 'function') return;
      var beforeIds = new Set(getItemsMap().list.map(function (x) { return x.id; }));
      await b.addFiles(fl);
      var afterList = getItemsMap().list;
      var added = afterList.filter(function (x) { return !beforeIds.has(x.id); });
      if (added.length) {
        var order = ['center', 'left', 'right'];
        for (var i = 0; i < Math.min(3, added.length); i++) {
          state.slots[order[i]].itemId = added[i].id;
        }
        if (added.length === 2 && state.phoneCount < 2) state.phoneCount = 2;
        if (added.length >= 3 && state.phoneCount < 3) state.phoneCount = 3;
        applyLayoutDefaultsForCount(state.phoneCount);
      } else {
        autoAssignGiftsToSlots(false);
      }
      syncUiLanguageAndControls();
      await syncAllSlotPlayers(false);
      if (state.open && b && typeof b.pauseGridAll === 'function') {
        b.pauseGridAll();
        setTimeout(function () {
          if (state.open && b && typeof b.pauseGridAll === 'function') b.pauseGridAll();
        }, 180);
      }
    };

    $('sc3dAutoAssignBtn').onclick = function () {
      autoAssignGiftsToSlots(true);
      syncUiLanguageAndControls();
      syncAllSlotPlayers(false);
    };

    $('sc3dPlayBtn').onclick = function () {
      state.playing = !state.playing;
      updatePlaybackOnSlots();
      syncUiLanguageAndControls();
    };
    $('sc3dRestartBtn').onclick = function () {
      restartAllSlots();
    };
    $('sc3dMuteBtn').onclick = function () {
      state.muted = !state.muted;
      updatePlaybackOnSlots();
      syncUiLanguageAndControls();
    };
    $('sc3dResetTransformBtn').onclick = function () {
      var sl = state.slots[state.activeSlotTab] || state.slots.center;
      sl.scale = 1.0;
      sl.offsetX = 0;
      sl.offsetY = 0;
      markCustomizedAndPersist(false);
      syncUiLanguageAndControls();
    };

    var seekRng = $('sc3dSeekRng');
    if (seekRng) {
      seekRng.oninput = function (e) {
        runtime.seeking = true;
        var durTotal = getComputedDurationSec();
        seekToClockSec((Number(e.target.value) / 1000) * durTotal);
      };
      seekRng.onchange = function (e) {
        var durTotal = getComputedDurationSec();
        seekToClockSec((Number(e.target.value) / 1000) * durTotal);
        runtime.seeking = false;
      };
    }

    var scCanvas = $('sc3dCanvas');
    if (scCanvas) {
      var dragState = null;
      scCanvas.addEventListener('pointerdown', function (ev) {
        if (ev.button !== 0 && ev.pointerType === 'mouse') return;
        var sl = state.slots[state.activeSlotTab] || state.slots.center;
        dragState = {
          id: ev.pointerId,
          startX: ev.clientX,
          startY: ev.clientY,
          origX: Number(sl.offsetX) || 0,
          origY: Number(sl.offsetY) || 0,
        };
        try { scCanvas.setPointerCapture(ev.pointerId); } catch (e) {}
        var cw = scCanvas.closest('.sc3d-canvas-wrap');
        if (cw) cw.classList.add('is-dragging');
      });
      scCanvas.addEventListener('pointermove', function (ev) {
        if (!dragState || ev.pointerId !== dragState.id) return;
        var rect = scCanvas.getBoundingClientRect();
        var k = rect.height > 0 ? 720 / rect.height : 1;
        var sl = state.slots[state.activeSlotTab] || state.slots.center;
        sl.offsetX = Math.round(clamp(dragState.origX + (ev.clientX - dragState.startX) * k * 0.65, -140, 140));
        sl.offsetY = Math.round(clamp(dragState.origY + (ev.clientY - dragState.startY) * k * 0.65, -200, 200));
        var ox = $('sc3dSlotOffX'), oy = $('sc3dSlotOffY');
        var oxv = $('sc3dGiftOffsetXVal'), oyv = $('sc3dGiftOffsetYVal');
        if (ox) ox.value = sl.offsetX;
        if (oy) oy.value = sl.offsetY;
        if (oxv) oxv.textContent = sl.offsetX;
        if (oyv) oyv.textContent = sl.offsetY;
        markCustomizedAndPersist(true);
      });
      var endDrag = function (ev) {
        if (!dragState || ev.pointerId !== dragState.id) return;
        dragState = null;
        try { scCanvas.releasePointerCapture(ev.pointerId); } catch (e) {}
        var cw = scCanvas.closest('.sc3d-canvas-wrap');
        if (cw) cw.classList.remove('is-dragging');
      };
      scCanvas.addEventListener('pointerup', endDrag);
      scCanvas.addEventListener('pointercancel', endDrag);
      scCanvas.addEventListener('wheel', function (ev) {
        ev.preventDefault();
        var sl = state.slots[state.activeSlotTab] || state.slots.center;
        var delta = ev.deltaY < 0 ? 0.06 : -0.06;
        sl.scale = clamp((Number(sl.scale) || 1) + delta, 0.45, 1.65);
        var sr = $('sc3dSlotScale'), sv = $('sc3dGiftScaleVal');
        var pct = Math.round(sl.scale * 100);
        if (sr) sr.value = pct;
        if (sv) sv.textContent = pct + '%';
        markCustomizedAndPersist(true);
      }, { passive: false });
      scCanvas.addEventListener('dblclick', function () {
        var resetBtn = $('sc3dResetTransformBtn');
        if (resetBtn) resetBtn.click();
      });
    }

    $('sc3dCountSeg').onclick = function (e) {
      var btn = e.target.closest('button[data-cnt]');
      if (!btn) return;
      state.phoneCount = clamp(parseInt(btn.getAttribute('data-cnt'), 10) || 3, 1, 3);
      if (state.phoneCount === 1) state.activeSlotTab = 'center';
      else if (state.phoneCount === 2 && state.activeSlotTab === 'right') state.activeSlotTab = 'center';
      applyLayoutDefaultsForCount(state.phoneCount);
      autoAssignGiftsToSlots(false);
      markCustomizedAndPersist(true);
      syncUiLanguageAndControls();
      syncAllSlotPlayers(false);
    };

    $('sc3dSlotTabSeg').onclick = function (e) {
      var btn = e.target.closest('button[data-slot]');
      if (!btn) return;
      state.activeSlotTab = btn.getAttribute('data-slot') || 'center';
      syncUiLanguageAndControls();
    };

    $('sc3dSlotGiftSel').onchange = function (e) {
      var v = e.target.value;
      state.slots[state.activeSlotTab].itemId = v === '' ? null : Number(v);
      markCustomizedAndPersist(true);
      syncUiLanguageAndControls();
      syncAllSlotPlayers(false);
    };

    $('sc3dSlotFitSel').onchange = function (e) {
      var fitVal = e.target.value === 'cover' ? 'cover' : 'contain';
      state.globalFit = fitVal;
      ['center', 'left', 'right'].forEach(function (k) {
        state.slots[k].fit = fitVal;
      });
      markCustomizedAndPersist(true);
      var br = getBridge();
      br && br.toast && br.toast(tr('toastFitAll'));
    };
    $('sc3dSlotScale').oninput = function (e) {
      var scVal = Number(e.target.value) / 100;
      ['center', 'left', 'right'].forEach(function (k) {
        state.slots[k].scale = scVal;
      });
      $('sc3dGiftScaleVal').textContent = e.target.value + '%';
      markCustomizedAndPersist(true);
    };
    $('sc3dSlotOffY').oninput = function (e) {
      state.slots[state.activeSlotTab].offsetY = Number(e.target.value);
      $('sc3dGiftOffsetYVal').textContent = e.target.value;
      markCustomizedAndPersist(true);
    };
    $('sc3dSlotOffX').oninput = function (e) {
      state.slots[state.activeSlotTab].offsetX = Number(e.target.value);
      $('sc3dGiftOffsetXVal').textContent = e.target.value;
      markCustomizedAndPersist(true);
    };

    $('sc3dLayoutPresetSel').onchange = function (e) {
      state.layoutPreset = e.target.value;
      applyLayoutDefaultsForCount(state.phoneCount);
      markCustomizedAndPersist(true);
      syncUiLanguageAndControls();
    };
    $('sc3dFinishSel').onchange = function (e) {
      state.finish = e.target.value;
      markCustomizedAndPersist(true);
    };
    $('sc3dAngleRng').oninput = function (e) {
      state.sideAngleDeg = Number(e.target.value);
      $('sc3dAngleVal').textContent = e.target.value + '°';
      markCustomizedAndPersist(true);
    };
    $('sc3dSpacingRng').oninput = function (e) {
      state.spacing = Number(e.target.value) / 100;
      $('sc3dSpacingVal').textContent = e.target.value + '%';
      markCustomizedAndPersist(true);
    };
    $('sc3dHeroScaleRng').oninput = function (e) {
      state.heroScale = Number(e.target.value) / 100;
      $('sc3dHeroScaleVal').textContent = e.target.value + '%';
      markCustomizedAndPersist(true);
    };
    $('sc3dSideScaleRng').oninput = function (e) {
      state.sideScale = Number(e.target.value) / 100;
      $('sc3dSideScaleVal').textContent = e.target.value + '%';
      markCustomizedAndPersist(true);
    };
    $('sc3dWallpaperSel').onchange = function (e) {
      state.wallpaper = e.target.value;
      markCustomizedAndPersist(true);
    };
    $('sc3dIslandChk').onchange = function (e) {
      state.showIsland = !!e.target.checked;
      markCustomizedAndPersist(true);
    };
    $('sc3dFloatChk').onchange = function (e) {
      state.floatingMotion = !!e.target.checked;
      markCustomizedAndPersist(true);
    };

    $('sc3dAspectSeg').onclick = function (e) {
      var btn = e.target.closest('button[data-asp]');
      if (!btn) return;
      state.aspect = btn.getAttribute('data-asp') || '16:9';
      markCustomizedAndPersist(true);
      syncUiLanguageAndControls();
    };

    $('sc3dBgPresetSel').onchange = function (e) {
      var p = STAGE_PRESETS[e.target.value];
      if (!p) return;
      state.bgPreset = e.target.value;
      state.bgMode = p.mode;
      state.bgC1 = p.c1;
      state.bgC2 = p.c2;
      state.glowColor = p.glowColor;
      markCustomizedAndPersist(true);
      syncUiLanguageAndControls();
    };

    $('sc3dBgC1').oninput = function (e) {
      state.bgMode = 'grad';
      state.bgC1 = e.target.value;
      var cw = document.querySelector('.sc3d-canvas-wrap');
      if (cw) cw.classList.remove('is-tr');
      markCustomizedAndPersist(true);
    };
    $('sc3dBgC2').oninput = function (e) {
      state.bgMode = 'grad';
      state.bgC2 = e.target.value;
      var cw = document.querySelector('.sc3d-canvas-wrap');
      if (cw) cw.classList.remove('is-tr');
      markCustomizedAndPersist(true);
    };
    $('sc3dGlowCol').oninput = function (e) {
      state.glowColor = e.target.value;
      markCustomizedAndPersist(true);
    };

    $('sc3dBgImgBtn').onclick = function () {
      $('sc3dBgFileInp').click();
    };
    $('sc3dBgFileInp').onchange = function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      if (state.bgImgUrl) {
        try { URL.revokeObjectURL(state.bgImgUrl); } catch (er) {}
      }
      var u = URL.createObjectURL(f);
      var im = new Image();
      im.onload = function () {
        state.bgImg = im;
        state.bgImgUrl = u;
        state.bgMode = 'img';
        markCustomizedAndPersist(true);
        syncUiLanguageAndControls();
      };
      im.src = u;
    };
    $('sc3dBgImgClearBtn').onclick = function () {
      if (state.bgImgUrl) {
        try { URL.revokeObjectURL(state.bgImgUrl); } catch (er) {}
      }
      state.bgImg = null;
      state.bgImgUrl = '';
      state.bgMode = STAGE_PRESETS[state.bgPreset] ? STAGE_PRESETS[state.bgPreset].mode : 'grad';
      markCustomizedAndPersist(true);
      syncUiLanguageAndControls();
    };

    $('sc3dGlowRng').oninput = function (e) {
      state.glowIntensity = Number(e.target.value) / 100;
      $('sc3dGlowIntVal').textContent = e.target.value + '%';
      markCustomizedAndPersist(true);
    };
    $('sc3dShadowRng').oninput = function (e) {
      state.shadowIntensity = Number(e.target.value) / 100;
      $('sc3dShadowIntVal').textContent = e.target.value + '%';
      markCustomizedAndPersist(true);
    };
    $('sc3dReflectRng').oninput = function (e) {
      state.reflectionIntensity = Number(e.target.value) / 100;
      $('sc3dReflectIntVal').textContent = e.target.value + '%';
      markCustomizedAndPersist(true);
    };
    $('sc3dSheenRng').oninput = function (e) {
      state.sheenIntensity = Number(e.target.value) / 100;
      $('sc3dSheenIntVal').textContent = e.target.value + '%';
      markCustomizedAndPersist(true);
    };
    $('sc3dSparkleRng').oninput = function (e) {
      state.sparkleIntensity = Number(e.target.value) / 100;
      $('sc3dSparkleIntVal').textContent = e.target.value + '%';
      markCustomizedAndPersist(true);
    };

    $('sc3dResSel').onchange = function (e) {
      state.exportQuality = e.target.value;
      markCustomizedAndPersist(false);
    };
    $('sc3dFpsSel').onchange = function (e) {
      state.exportFps = parseInt(e.target.value, 10) || 30;
      markCustomizedAndPersist(false);
    };
    $('sc3dDurSel').onchange = function (e) {
      state.exportDurSec = parseFloat(e.target.value) || 0;
      markCustomizedAndPersist(false);
    };
    $('sc3dBatchModeSel').onchange = function (e) {
      var v = e.target.value;
      state.batchSlotMode = v === 'single' || v === 'keep' ? v : 'smart';
      markCustomizedAndPersist(true);
    };
    $('sc3dSyncBgChk').onchange = function (e) {
      state.syncMainBgInsidePhone = !!e.target.checked;
      runtime.wpCacheKey = '';
      markDirty();
      markCustomizedAndPersist(false);
    };
    $('sc3dSyncWmChk').onchange = function (e) {
      state.syncMainWatermark = !!e.target.checked;
      runtime.wmPhoneCacheKey = '';
      runtime.wmOuterCacheKey = '';
      markDirty();
      markCustomizedAndPersist(false);
    };
    $('sc3dWmPlaceSel').onchange = function (e) {
      var v = e.target.value;
      state.wmPlacement = v === 'outside' || v === 'both' ? v : 'inside';
      runtime.wmPhoneCacheKey = '';
      runtime.wmOuterCacheKey = '';
      markDirty();
      markCustomizedAndPersist(false);
    };
    $('sc3dCombineSelChk').onchange = function (e) {
      state.combineSelectedInOne = !!e.target.checked;
      markCustomizedAndPersist(false);
      syncHeaderLinkUi();
    };
    $('sc3dExportAudioChk').onchange = function (e) {
      state.exportAudio = !!e.target.checked;
      markCustomizedAndPersist(false);
    };
    $('sc3dLinkMainChk').onchange = function (e) {
      setLinkedToMainExport(!!e.target.checked, false);
    };
    $('sc3dApplyReturnBtn').onclick = function () {
      setLinkedToMainExport(true, true);
      closeModal();
      var b = getBridge();
      b && b.toast && b.toast(tr('toastApplied'));
    };

    $('sc3dExpMp4Btn').onclick = exportMp4Video;
    $('sc3dExpPngBtn').onclick = exportPngSnapshot;
    $('sc3dExpCancelBtn').onclick = function () {
      state.exportCancel = true;
    };

    var wrapEl = document.querySelector('#' + MODAL_ID + ' .sc3d-canvas-wrap');
    if (wrapEl) {
      wrapEl.addEventListener('dragover', function (ev) {
        ev.preventDefault();
        wrapEl.style.borderColor = '#fbbf24';
      });
      wrapEl.addEventListener('dragleave', function () {
        wrapEl.style.borderColor = 'rgba(255,255,255,.08)';
      });
      wrapEl.addEventListener('drop', async function (ev) {
        ev.preventDefault();
        wrapEl.style.borderColor = 'rgba(255,255,255,.08)';
        var fl = ev.dataTransfer && ev.dataTransfer.files ? Array.from(ev.dataTransfer.files) : [];
        if (!fl.length) return;
        var b = getBridge();
        if (!b || typeof b.addFiles !== 'function') return;
        var beforeIds = new Set(getItemsMap().list.map(function (x) { return x.id; }));
        await b.addFiles(fl);
        var afterList = getItemsMap().list;
        var added = afterList.filter(function (x) { return !beforeIds.has(x.id); });
        if (added.length) {
          var order = ['center', 'left', 'right'];
          for (var i = 0; i < Math.min(3, added.length); i++) {
            state.slots[order[i]].itemId = added[i].id;
          }
          if (added.length === 2 && state.phoneCount < 2) state.phoneCount = 2;
          if (added.length >= 3 && state.phoneCount < 3) state.phoneCount = 3;
          applyLayoutDefaultsForCount(state.phoneCount);
        } else {
          autoAssignGiftsToSlots(false);
        }
        syncUiLanguageAndControls();
        await syncAllSlotPlayers(false);
        if (state.open && b && typeof b.pauseGridAll === 'function') {
          b.pauseGridAll();
          setTimeout(function () {
            if (state.open && b && typeof b.pauseGridAll === 'function') b.pauseGridAll();
          }, 180);
        }
      });
    }

    window.addEventListener('keydown', function (ev) {
      if (state.open && !state.exporting && ev.key === 'Escape') {
        closeModal();
      }
    });
  }

  function populateSelectOptions(sel, entries, selectedVal) {
    if (!sel) return;
    sel.innerHTML = '';
    entries.forEach(function (item) {
      var o = document.createElement('option');
      o.value = String(item.value);
      o.textContent = item.label;
      if (String(item.value) === String(selectedVal)) o.selected = true;
      sel.appendChild(o);
    });
  }

  function syncUiLanguageAndControls() {
    var trigTxt = document.getElementById('showcase3dOpenTxt');
    if (trigTxt) trigTxt.textContent = tr('triggerBtnTxt');
    if (!runtime.domBuilt) return;

    var l = lang();
    var m = document.getElementById(MODAL_ID);
    if (m) m.dir = l === 'en' ? 'ltr' : 'rtl';

    var $ = function (id) {
      return document.getElementById(id);
    };

    $('sc3dTitle').textContent = tr('modalTitle');
    $('sc3dSub').textContent = tr('modalSub');
    $('sc3dUploadBtn').textContent = tr('uploadBtn');
    $('sc3dEmptyUploadBtn').textContent = tr('uploadBtn');
    $('sc3dCloseBtn').textContent = tr('closeBtn');
    $('sc3dFullscreenBtn').textContent = tr('fullscreenBtn');
    $('sc3dToggleSideBtn').textContent = runtime.sideCollapsed ? tr('toggleSideShow') : tr('toggleSideHide');
    $('sc3dMobStageBtn').textContent = tr('mobTabStage');
    $('sc3dMobControlsBtn').textContent = tr('mobTabControls');
    $('sc3dMobSplitBtn').textContent = tr('mobTabSplit');
    $('sc3dAutoAssignBtn').textContent = tr('autoAssign');
    $('sc3dPlayBtn').textContent = state.playing ? '⏸ ' + tr('pauseBtn') : '▶ ' + tr('playBtn');
    $('sc3dRestartBtn').textContent = '↺ ' + tr('restartBtn');
    $('sc3dMuteBtn').textContent = state.muted ? tr('soundOff') : tr('soundOn');
    $('sc3dResetTransformBtn').textContent = tr('resetTransformBtn');
    $('sc3dCanvasHint').textContent = tr('canvasHint');

    $('sc3dEmptyTitle').textContent = tr('emptyHintTitle');
    $('sc3dEmptySub').textContent = tr('emptyHintSub');

    $('sc3dSecPhones').textContent = tr('secPhones');
    $('sc3dPhoneCountLbl').textContent = tr('phoneCountLbl');
    $('sc3dCnt1').textContent = tr('count1');
    $('sc3dCnt2').textContent = tr('count2');
    $('sc3dCnt3').textContent = tr('count3');
    $('sc3dTabLeft').textContent = tr('slotLeft');
    $('sc3dTabCenter').textContent = tr('slotCenter');
    $('sc3dTabRight').textContent = tr('slotRight');
    $('sc3dTabLeft').style.display = state.phoneCount >= 2 ? '' : 'none';
    $('sc3dTabRight').style.display = state.phoneCount >= 3 ? '' : 'none';

    document.querySelectorAll('#sc3dCountSeg button').forEach(function (b) {
      b.classList.toggle('act', parseInt(b.getAttribute('data-cnt'), 10) === state.phoneCount);
    });
    document.querySelectorAll('#sc3dSlotTabSeg button').forEach(function (b) {
      b.classList.toggle('act', b.getAttribute('data-slot') === state.activeSlotTab);
    });
    document.querySelectorAll('#sc3dAspectSeg button').forEach(function (b) {
      b.classList.toggle('act', b.getAttribute('data-asp') === state.aspect);
    });

    $('sc3dGiftSelectLbl').textContent = tr('giftSelectLbl');
    $('sc3dFitLbl').textContent = tr('fitLbl');
    $('sc3dFitContain').textContent = tr('fitContain');
    $('sc3dFitCover').textContent = tr('fitCover');
    $('sc3dGiftScaleLbl').textContent = tr('giftScaleLbl');
    $('sc3dGiftOffsetYLbl').textContent = tr('giftOffsetYLbl');
    $('sc3dGiftOffsetXLbl').textContent = tr('giftOffsetXLbl');

    var data = getItemsMap();
    var slotOpts = [{ value: '', label: tr('noGiftOpt') }];
    data.list.forEach(function (it, idx) {
      slotOpts.push({
        value: it.id,
        label: (idx + 1) + '. ' + (it.name || 'Gift') + ' (' + String(it.fmt || '').toUpperCase() + ')',
      });
    });
    var activeSlot = state.slots[state.activeSlotTab] || state.slots.center;
    populateSelectOptions($('sc3dSlotGiftSel'), slotOpts, activeSlot.itemId == null ? '' : activeSlot.itemId);
    $('sc3dSlotFitSel').value = activeSlot.fit;
    $('sc3dSlotScale').value = Math.round(activeSlot.scale * 100);
    $('sc3dGiftScaleVal').textContent = Math.round(activeSlot.scale * 100) + '%';
    $('sc3dSlotOffY').value = activeSlot.offsetY;
    $('sc3dGiftOffsetYVal').textContent = activeSlot.offsetY;
    $('sc3dSlotOffX').value = activeSlot.offsetX;
    $('sc3dGiftOffsetXVal').textContent = activeSlot.offsetX;

    var hasAnyGift = getActiveSlotKeys().some(function (k) {
      return state.slots[k].itemId != null && data.map.has(state.slots[k].itemId);
    });
    var emptyEl = $('sc3dEmptyHint');
    if (emptyEl) emptyEl.classList.toggle('show', !data.list.length || !hasAnyGift);

    $('sc3dSec3d').textContent = tr('sec3d');
    $('sc3dLayoutPresetLbl').textContent = tr('layoutPresetLbl');
    $('sc3dFinishLbl').textContent = tr('finishLbl');
    $('sc3dAngleLbl').textContent = tr('angleLbl');
    $('sc3dSpacingLbl').textContent = tr('spacingLbl');
    $('sc3dHeroScaleLbl').textContent = tr('heroScaleLbl');
    $('sc3dSideScaleLbl').textContent = tr('sideScaleLbl');
    $('sc3dWallpaperLbl').textContent = tr('wallpaperLbl');
    $('sc3dIslandLbl').textContent = tr('islandLbl');
    $('sc3dFloatLbl').textContent = tr('floatLbl');

    populateSelectOptions(
      $('sc3dLayoutPresetSel'),
      Object.keys(LAYOUT_PRESETS).map(function (k) {
        return { value: k, label: l === 'en' ? LAYOUT_PRESETS[k].labelEn : LAYOUT_PRESETS[k].labelAr };
      }),
      state.layoutPreset
    );
    populateSelectOptions(
      $('sc3dFinishSel'),
      Object.keys(FRAME_FINISHES).map(function (k) {
        return { value: k, label: l === 'en' ? FRAME_FINISHES[k].labelEn : FRAME_FINISHES[k].labelAr };
      }),
      state.finish
    );
    populateSelectOptions(
      $('sc3dWallpaperSel'),
      [
        { value: 'main', label: tr('wpMain') },
        { value: 'obsidian', label: tr('wpObsidian') },
        { value: 'royal', label: tr('wpRoyal') },
        { value: 'goldNoir', label: tr('wpGoldNoir') },
        { value: 'stage', label: tr('wpStage') },
        { value: 'light', label: tr('wpLight') },
        { value: 'transparent', label: tr('wpTransparent') },
      ],
      state.wallpaper
    );

    $('sc3dAngleRng').value = state.sideAngleDeg;
    $('sc3dAngleVal').textContent = state.sideAngleDeg + '°';
    $('sc3dSpacingRng').value = Math.round(state.spacing * 100);
    $('sc3dSpacingVal').textContent = Math.round(state.spacing * 100) + '%';
    $('sc3dHeroScaleRng').value = Math.round(state.heroScale * 100);
    $('sc3dHeroScaleVal').textContent = Math.round(state.heroScale * 100) + '%';
    $('sc3dSideScaleRng').value = Math.round(state.sideScale * 100);
    $('sc3dSideScaleVal').textContent = Math.round(state.sideScale * 100) + '%';
    $('sc3dIslandChk').checked = state.showIsland;
    $('sc3dFloatChk').checked = state.floatingMotion;

    $('sc3dSecBgFx').textContent = tr('secBgFx');
    $('sc3dAspectLbl').textContent = tr('aspectLbl');
    $('sc3dBgPresetLbl').textContent = tr('bgPresetLbl');
    $('sc3dBgC1Lbl').textContent = tr('bgC1Lbl');
    $('sc3dBgC2Lbl').textContent = tr('bgC2Lbl');
    $('sc3dGlowColorLbl').textContent = tr('glowColorLbl');
    $('sc3dBgImgBtn').textContent = tr('bgUploadLbl');
    $('sc3dBgImgClearBtn').textContent = tr('bgClearImg');
    $('sc3dBgImgClearBtn').style.display = state.bgImg ? 'inline-flex' : 'none';

    populateSelectOptions(
      $('sc3dBgPresetSel'),
      Object.keys(STAGE_PRESETS).map(function (k) {
        return { value: k, label: l === 'en' ? STAGE_PRESETS[k].labelEn : STAGE_PRESETS[k].labelAr };
      }),
      state.bgPreset
    );
    $('sc3dBgC1').value = state.bgC1;
    $('sc3dBgC2').value = state.bgC2;
    $('sc3dGlowCol').value = state.glowColor;

    $('sc3dGlowIntLbl').textContent = tr('glowIntLbl');
    $('sc3dGlowRng').value = Math.round(state.glowIntensity * 100);
    $('sc3dGlowIntVal').textContent = Math.round(state.glowIntensity * 100) + '%';
    $('sc3dShadowIntLbl').textContent = tr('shadowIntLbl');
    $('sc3dShadowRng').value = Math.round(state.shadowIntensity * 100);
    $('sc3dShadowIntVal').textContent = Math.round(state.shadowIntensity * 100) + '%';
    $('sc3dReflectIntLbl').textContent = tr('reflectIntLbl');
    $('sc3dReflectRng').value = Math.round(state.reflectionIntensity * 100);
    $('sc3dReflectIntVal').textContent = Math.round(state.reflectionIntensity * 100) + '%';
    $('sc3dSheenIntLbl').textContent = tr('sheenIntLbl');
    $('sc3dSheenRng').value = Math.round(state.sheenIntensity * 100);
    $('sc3dSheenIntVal').textContent = Math.round(state.sheenIntensity * 100) + '%';
    $('sc3dSparkleIntLbl').textContent = tr('sparkleIntLbl');
    $('sc3dSparkleRng').value = Math.round(state.sparkleIntensity * 100);
    $('sc3dSparkleIntVal').textContent = Math.round(state.sparkleIntensity * 100) + '%';

    $('sc3dSecExport').textContent = tr('secExport');
    $('sc3dResLbl').textContent = tr('resLbl');
    $('sc3dFpsLbl').textContent = tr('fpsLbl');
    $('sc3dDurLbl').textContent = tr('durLbl');
    $('sc3dExpMp4Btn').textContent = tr('exportMp4Btn');
    $('sc3dExpPngBtn').textContent = tr('exportPngBtn');
    $('sc3dExpCancelBtn').textContent = tr('cancelExport');
    $('sc3dResSel').value = state.exportQuality;
    $('sc3dFpsSel').value = String(state.exportFps);
    $('sc3dBatchModeLbl').textContent = tr('batchModeLbl');
    populateSelectOptions(
      $('sc3dBatchModeSel'),
      [
        { value: 'smart', label: tr('batchModeSmart') },
        { value: 'single', label: tr('batchModeSingle') },
        { value: 'keep', label: tr('batchModeKeep') },
      ],
      state.batchSlotMode
    );
    $('sc3dSyncBgLbl').textContent = tr('syncBgLbl');
    $('sc3dSyncBgChk').checked = !!state.syncMainBgInsidePhone;
    $('sc3dSyncWmLbl').textContent = tr('syncWmLbl');
    $('sc3dSyncWmChk').checked = !!state.syncMainWatermark;
    $('sc3dWmPlaceLbl').textContent = tr('wmPlaceLbl');
    populateSelectOptions(
      $('sc3dWmPlaceSel'),
      [
        { value: 'inside', label: tr('wmPlaceInside') },
        { value: 'outside', label: tr('wmPlaceOutside') },
        { value: 'both', label: tr('wmPlaceBoth') },
      ],
      state.wmPlacement
    );
    $('sc3dCombineSelLbl').textContent = tr('combineSelLbl');
    $('sc3dCombineSelChk').checked = !!state.combineSelectedInOne;
    $('sc3dExportAudioLbl').textContent = tr('exportAudioLbl');
    $('sc3dExportAudioChk').checked = !!state.exportAudio;
    var cwEl = document.querySelector('.sc3d-canvas-wrap');
    if (cwEl) cwEl.classList.toggle('is-tr', state.bgMode === 'tr');
    $('sc3dLinkMainLbl').textContent = tr('linkMainLbl');
    $('sc3dLinkMainSub').textContent = tr('linkMainSub');
    $('sc3dLinkMainChk').checked = !!state.linkedToMainExport;
    $('sc3dLinkBar').classList.toggle('on', !!state.linkedToMainExport);
    $('sc3dApplyReturnBtn').textContent = tr('applyToMainBtn');
    syncHeaderLinkUi();

    populateSelectOptions(
      $('sc3dDurSel'),
      [
        { value: 0, label: tr('durAuto') },
        { value: 3, label: '3s' },
        { value: 5, label: '5s' },
        { value: 8, label: '8s' },
        { value: 10, label: '10s' },
        { value: 15, label: '15s' },
      ],
      state.exportDurSec
    );
  }

  function notifyParentFullscreen(isOpen) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(
          { type: 'MOTIONTOOLS_3D_MODAL_FULLSCREEN', open: !!isOpen },
          '*'
        );
      }
    } catch (e) {}
  }

  async function openModal(preferredItemId) {
    buildDomOnce();
    invalidateItemsCache();
    runtime.wpCacheKey = '';
    runtime.wmPhoneCacheKey = '';
    runtime.wmOuterCacheKey = '';
    runtime.dirty = true;
    notifyParentFullscreen(true);
    var b = getBridge();
    runtime.previewWasPlaying = b && typeof b.isGridPlaying === 'function' ? b.isGridPlaying() : true;
    if (b && typeof b.getMainMuteState === 'function') {
      try { state.muted = !!b.getMainMuteState(); } catch (e) {}
    }
    if (b && typeof b.pauseGridAll === 'function') {
      b.pauseGridAll();
    }

    var data = getItemsMap(true);
    if (preferredItemId != null && data.map.has(preferredItemId)) {
      state.slots.center.itemId = preferredItemId;
      // Pick up to 2 different gifts for flanking phones if available
      var others = data.list.filter(function (x) { return x.id !== preferredItemId; });
      if (others[0]) state.slots.left.itemId = others[0].id;
      if (others[1]) state.slots.right.itemId = others[1].id;
    } else {
      autoAssignGiftsToSlots(false);
    }

    // Smart count adaptation on first open when user only uploaded 1 or 2 gifts
    if (data.list.length === 1 && !state.slots.left.itemId) {
      state.phoneCount = 1;
      applyLayoutDefaultsForCount(1);
    } else if (data.list.length === 2 && state.phoneCount === 3 && !state.slots.right.itemId) {
      state.phoneCount = 2;
      applyLayoutDefaultsForCount(2);
    }

    state.open = true;
    state.playing = true;
    runtime.clockSec = 0;
    document.getElementById(MODAL_ID).classList.add('open');
    syncUiLanguageAndControls();
    startPreviewLoop();
    await syncAllSlotPlayers(false);
  }

  function closeModal() {
    if (state.exporting) return;
    state.open = false;
    stopPreviewLoop();
    stopLiveAudio();
    notifyParentFullscreen(false);
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(function () {});
      }
    } catch (e) {}
    var m = document.getElementById(MODAL_ID);
    if (m) m.classList.remove('open');
    ['center', 'left', 'right'].forEach(function (k) {
      void destroySlotPlayer(k);
    });
    var b = getBridge();
    if (b && runtime.previewWasPlaying && typeof b.resumeGridAll === 'function') {
      b.resumeGridAll();
    }
  }

  function withExportLock(fn) {
    var next = exportLockChain.then(fn, fn);
    exportLockChain = next.catch(function () {});
    return next;
  }

  function resolvePlanForMainExport(list, allItemsMap, opts) {
    var isSequential = !!(opts && opts.layout === 'sequential' && list.length > 1);
    var savedCount = state.phoneCount;
    var savedSlotIds = {
      center: state.slots.center.itemId,
      left: state.slots.left.itemId,
      right: state.slots.right.itemId,
    };
    var count = savedCount;
    var slotIds = {
      center: savedSlotIds.center,
      left: savedSlotIds.left,
      right: savedSlotIds.right,
    };

    if (isSequential) {
      count = 1;
      slotIds = { center: list[0] && list[0].it ? list[0].it.id : null, left: null, right: null };
      return { count: count, slotIds: slotIds, isSequential: true };
    }

    if (list.length > 1) {
      // Side-by-side / group export: lay out up to 3 gifts in the 3D phones
      var items = list.map(function (o) { return o && o.it; }).filter(Boolean);
      count = Math.min(3, Math.max(1, items.length));
      if (count === 1) {
        slotIds = { center: items[0].id, left: null, right: null };
      } else if (count === 2) {
        slotIds = { center: items[0].id, left: items[1].id, right: null };
      } else {
        slotIds = { center: items[0].id, left: items[1].id, right: items[2].id };
      }
      return { count: count, slotIds: slotIds, isSequential: false };
    }

    // Single gift in list (sep, pack, snapshot)
    var heroIt = list[0] && list[0].it;
    if (!heroIt) {
      return { count: savedCount, slotIds: savedSlotIds, isSequential: false };
    }

    if (state.batchSlotMode === 'keep') {
      var hasValidHero = savedSlotIds.center != null && allItemsMap.has(savedSlotIds.center);
      if (!hasValidHero) slotIds.center = heroIt.id;
      return { count: savedCount, slotIds: slotIds, isSequential: false };
    }

    if (state.batchSlotMode === 'single') {
      return { count: 1, slotIds: { center: heroIt.id, left: null, right: null }, isSequential: false };
    }

    // 'smart': hero gift always stars in Center; preserve explicitly assigned flanking phones if valid,
    // or show the hero gift inside any empty flanking phone when user picked 2/3 phones.
    slotIds.center = heroIt.id;
    if (count >= 2) {
      if (slotIds.left == null || !allItemsMap.has(slotIds.left)) {
        slotIds.left = heroIt.id;
      }
    }
    if (count >= 3) {
      if (slotIds.right == null || !allItemsMap.has(slotIds.right)) {
        slotIds.right = heroIt.id;
      }
    }
    return { count: count, slotIds: slotIds, isSequential: false };
  }

  async function renderExternalVideo(list, reqW, reqH, reqFps, mt, prog, poster, opts, shouldCancel) {
    return withExportLock(async function () {
      var b = getBridge();
      if (!b || !list || !list.length) return null;
      var data = getItemsMap(true);
      var validList = list.filter(function (o) { return o && o.it; });
      if (!validList.length) return null;

      for (var ri = 0; ri < validList.length; ri++) {
        data.map.set(validList[ri].it.id, validList[ri].it);
        if (typeof b.ensureItemMediaReady === 'function') {
          await b.ensureItemMediaReady(validList[ri].it);
        }
      }

      var plan = resolvePlanForMainExport(validList, data.map, opts);
      var qVal = typeof b.getExportQuality === 'function' ? b.getExportQuality() : parseInt(state.exportQuality, 10) || 1080;
      var dims = getExportDims(state.aspect, String(qVal === 0 ? 1080 : qVal || 720), false);
      var W = dims.w;
      var H = dims.h;
      var fps = clamp(Number(reqFps) || Number(state.exportFps) || 30, 24, 60);
      var speedMode = (opts && opts.speed) || (typeof b.getExportSpeed === 'function' ? b.getExportSpeed() : 'turbo');
      var isFast = speedMode === 'turbo' || speedMode === 'fast';
      var preferSw = !!(opts && opts.preferSoftware);
      var transitionMode = (opts && opts.transition) || (typeof b.getMainTransition === 'function' ? b.getMainTransition() : 'fade');
      var transDurSec = transitionMode === 'cut' ? 0 : 0.45;

      var totalDur = 0;
      var segStarts = [];
      if (plan.isSequential) {
        for (var si = 0; si < validList.length; si++) {
          var sDur = Math.max(0.4, Number(validList[si].dur) || Number(validList[si].it.dur) || 3);
          segStarts.push({ start: totalDur, dur: sDur, it: validList[si].it });
          totalDur += sDur;
        }
      } else {
        totalDur = 0;
        for (var mi = 0; mi < validList.length; mi++) {
          totalDur = Math.max(totalDur, Number(validList[mi].dur) || Number(validList[mi].it.dur) || 3);
        }
        if (state.exportDurSec > 0) totalDur = state.exportDurSec;
        totalDur = clamp(totalDur || 3, 0.5, 120);
      }
      var totalFrames = Math.max(2, Math.round(totalDur * fps));

      var savedCount = state.phoneCount;
      var savedIds = {
        center: state.slots.center.itemId,
        left: state.slots.left.itemId,
        right: state.slots.right.itemId,
      };
      var savedPlayers = runtime.players;
      var savedExportPass = runtime.isExportPass;

      state.phoneCount = plan.count;
      state.slots.center.itemId = plan.slotIds.center;
      state.slots.left.itemId = plan.slotIds.left;
      state.slots.right.itemId = plan.slotIds.right;
      runtime.isExportPass = true;

      var bundle = null;
      var mrAudio = null;
      var seqPlayers = new Map();
      var seqHosts = [];
      var outCv = document.createElement('canvas');
      outCv.width = W;
      outCv.height = H;
      var ctx = outCv.getContext('2d');
      var seqPrevCv = null;
      var posterCaptured = false;
      var posterTargetIdx = Math.min(totalFrames - 1, Math.max(0, Math.floor(totalFrames * 0.35)));
      var estPhoneH = Math.round(H * 0.85);
      var estPhoneW = Math.round(estPhoneH * (PHONE_W / PHONE_H));

      var cancelled = function () {
        return typeof shouldCancel === 'function' && !!shouldCancel();
      };

      var ensureSeqPlayer = async function (it) {
        var sp = seqPlayers.get(it.id);
        if (!sp) {
          var sh = document.createElement('div');
          sh.className = 'sc3d-offhost';
          ensureOffHostsBin().appendChild(sh);
          seqHosts.push(sh);
          sp = await b.mkPlayer(it, sh, {
            loop: true,
            hiRes: true,
            manual: true,
            targetW: estPhoneW,
            targetH: estPhoneH,
            preferCanvas2d: true,
          });
          if (sp && typeof sp.waitReady === 'function') await sp.waitReady();
          seqPlayers.set(it.id, sp);
        }
        return sp;
      };

      var drawSeqSeg = async function (targetCtx, segObj, localSecRaw, globalSec) {
        var sp = await ensureSeqPlayer(segObj.it);
        var nat = Math.max(0.05, Number(segObj.it.dur) || 3);
        var local = Math.min(nat - (segObj.it.fmt === 'mp4' ? 0.002 : 0.0005), Math.max(0, localSecRaw) % nat);
        try { if (sp && typeof sp.stepTo === 'function') await sp.stepTo(Math.max(0, local)); } catch (e) {}
        state.slots.center.itemId = segObj.it.id;
        runtime.players = { center: sp, left: null, right: null };
        composeShowcaseFrame(targetCtx, W, H, globalSec, data.map);
      };

      var renderFrameAtTo = async function (fIdx, targetCtx, targetCv) {
        var sec = fIdx / fps;
        if (plan.isSequential) {
          var segIdx = segStarts.length - 1;
          for (var j = 0; j < segStarts.length; j++) {
            if (sec >= segStarts[j].start && sec < segStarts[j].start + segStarts[j].dur) {
              segIdx = j;
              break;
            }
          }
          var seg = segStarts[segIdx];
          var segLocalSec = Math.max(0, sec - seg.start);
          var prevSeg = segIdx > 0 ? segStarts[segIdx - 1] : null;
          var inTrans = prevSeg && transDurSec > 0 && segLocalSec < transDurSec;

          if (inTrans) {
            if (!seqPrevCv) {
              seqPrevCv = runtime.seqPrevCv || document.createElement('canvas');
              runtime.seqPrevCv = seqPrevCv;
            }
            if (seqPrevCv.width !== W || seqPrevCv.height !== H) {
              seqPrevCv.width = W;
              seqPrevCv.height = H;
            }
            var pCtx = seqPrevCv.getContext('2d');
            pCtx.clearRect(0, 0, W, H);
            await drawSeqSeg(pCtx, prevSeg, prevSeg.dur - (transDurSec - segLocalSec) * 0.5, sec);
            targetCtx.clearRect(0, 0, W, H);
            await drawSeqSeg(targetCtx, seg, segLocalSec, sec);
            var tProg = clamp(segLocalSec / transDurSec, 0, 1);
            var ease = tProg * tProg * (3 - 2 * tProg);
            // Smooth luxury 3D scale settle on transition
            var scOut = 1 + ease * 0.025;
            targetCtx.save();
            targetCtx.globalAlpha = 1 - ease;
            targetCtx.translate(W * 0.5, H * 0.5);
            targetCtx.scale(scOut, scOut);
            targetCtx.drawImage(seqPrevCv, -W * 0.5, -H * 0.5, W, H);
            targetCtx.restore();
          } else {
            targetCtx.clearRect(0, 0, W, H);
            await drawSeqSeg(targetCtx, seg, segLocalSec, sec);
          }
        } else {
          await renderSingleFrameExport(bundle, data.map, targetCtx, W, H, sec);
        }
        if (poster && !posterCaptured && fIdx === posterTargetIdx && targetCv && typeof targetCv.toBlob === 'function') {
          posterCaptured = true;
          poster.p = new Promise(function (res) {
            targetCv.toBlob(res, 'image/png', 1.0);
          });
        }
      };

      try {
        if (!plan.isSequential) {
          bundle = await buildDeterministicExportPlayers(data.map, W, H);
        }
        if (cancelled()) return null;

        // Build full audio plan for ALL export modes: single, side-by-side (2-3 phones), AND sequential merge!
        var audioEntries = [];
        if (plan.isSequential) {
          for (var ai = 0; ai < segStarts.length; ai++) {
            audioEntries.push({
              it: segStarts[ai].it,
              startSec: segStarts[ai].start,
              durSec: segStarts[ai].dur,
              loop: true,
            });
          }
        } else {
          var activeKs = getActiveSlotKeys();
          for (var ak = 0; ak < activeKs.length; ak++) {
            var slIt = data.map.get(state.slots[activeKs[ak]].itemId);
            if (slIt) {
              audioEntries.push({ it: slIt, startSec: 0, durSec: totalDur, loop: true });
            }
          }
        }
        var audioPlan = await prepareAudioPlan(audioEntries);
        if (cancelled()) return null;

        // PRIMARY PATH: Route directly through the EXACT main Gifts Studio hardware-accelerated WebCodecs MP4 engine!
        if (typeof b.encodeShowcaseMP4 === 'function') {
          var mp4Blob = await b.encodeShowcaseMP4({
            W: W,
            H: H,
            fps: fps,
            totalDur: totalDur,
            totalFrames: totalFrames,
            speedMode: speedMode,
            preferSoftware: preferSw,
            audioClips: audioPlan,
            poster: poster,
            shouldCancel: cancelled,
            prog: prog,
            renderFrame: async function (fIdx, rCtx, rCv) {
              await renderFrameAtTo(fIdx, rCtx, rCv);
            },
          });
          if (cancelled()) return null;
          if (mp4Blob && mp4Blob.size > 64) {
            return mp4Blob;
          }
        }

        // Secondary fallback ONLY if WebCodecs is unavailable
        var renderedAudio = audioPlan.length ? await renderMixedAudioBuffer(audioPlan, totalDur) : null;
        var hasAudio = !!(renderedAudio && renderedAudio.length > 0);
        var stream = outCv.captureStream(fps);
        stream.__internalExport = true;
        if (hasAudio) {
          mrAudio = startMediaRecorderAudio(renderedAudio);
          if (mrAudio && mrAudio.track) stream.addTrack(mrAudio.track);
        }
        var mimeInfo = mt || (typeof b.pickMime === 'function' ? b.pickMime(hasAudio) : { type: 'video/webm', ext: 'webm' });
        var chunks = [];
        var rec = new MediaRecorder(stream, {
          mimeType: mimeInfo.type,
          videoBitsPerSecond: Math.round(clamp(W * H * fps * 0.16, 4000000, 20000000)),
        });
        rec.ondataavailable = function (ev) {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        var recDone = new Promise(function (res) { rec.onstop = res; });
        rec.start(120);
        var frameMs = 1000 / fps;
        for (var fi = 0; fi < totalFrames; fi++) {
          if (cancelled()) break;
          await renderFrameAtTo(fi, ctx, outCv);
          if (typeof prog === 'function') prog((fi + 1) / totalFrames);
          await (b.bgSleep ? b.bgSleep(frameMs) : new Promise(function (r) { setTimeout(r, frameMs); }));
        }
        rec.stop();
        await recDone;
        if (cancelled()) return null;
        return new Blob(chunks, { type: mimeInfo.type || 'video/webm' });
      } finally {
        if (mrAudio && mrAudio.cleanup) mrAudio.cleanup();
        cleanupDeterministicExportPlayers(bundle);
        seqPlayers.forEach(function (sp) {
          if (sp && typeof sp.destroy === 'function') { try { sp.destroy(); } catch (e) {} }
        });
        seqHosts.forEach(function (sh) {
          if (sh) sh.remove();
        });
        runtime.players = savedPlayers;
        runtime.isExportPass = savedExportPass;
        state.phoneCount = savedCount;
        state.slots.center.itemId = savedIds.center;
        state.slots.left.itemId = savedIds.left;
        state.slots.right.itemId = savedIds.right;
        runtime.dirty = true;
      }
    });
  }

  async function renderExternalSnapshot(it, reqW, reqH) {
    return withExportLock(async function () {
      var b = getBridge();
      if (!b || !it) return null;
      var data = getItemsMap();
      data.map.set(it.id, it);
      if (typeof b.ensureItemMediaReady === 'function') {
        await b.ensureItemMediaReady(it);
      }

      var plan = resolvePlanForMainExport([{ it: it, dur: Number(it.dur) || 3 }], data.map, null);
      var qVal = typeof b.getExportQuality === 'function' ? b.getExportQuality() : parseInt(state.exportQuality, 10) || 1080;
      var dims = getExportDims(state.aspect, String(qVal === 0 ? 1080 : qVal || 1080), true);
      var W = dims.w;
      var H = dims.h;

      var savedCount = state.phoneCount;
      var savedIds = {
        center: state.slots.center.itemId,
        left: state.slots.left.itemId,
        right: state.slots.right.itemId,
      };
      var savedPlayers = runtime.players;

      state.phoneCount = plan.count;
      state.slots.center.itemId = plan.slotIds.center;
      state.slots.left.itemId = plan.slotIds.left;
      state.slots.right.itemId = plan.slotIds.right;

      var bundle = null;
      var savedExportPass = runtime.isExportPass;
      runtime.isExportPass = true;
      try {
        bundle = await buildDeterministicExportPlayers(data.map, W, H);
        var outCv = document.createElement('canvas');
        outCv.width = W;
        outCv.height = H;
        var ctx = outCv.getContext('2d');
        var sampleSec = Math.min(0.45, Math.max(0.15, (Number(it.dur) || 3) * 0.25));
        await renderSingleFrameExport(bundle, data.map, ctx, W, H, sampleSec);
        return await new Promise(function (res) {
          outCv.toBlob(res, 'image/png', 1.0);
        });
      } finally {
        cleanupDeterministicExportPlayers(bundle);
        runtime.players = savedPlayers;
        runtime.isExportPass = savedExportPass;
        state.phoneCount = savedCount;
        state.slots.center.itemId = savedIds.center;
        state.slots.left.itemId = savedIds.left;
        state.slots.right.itemId = savedIds.right;
        runtime.dirty = true;
      }
    });
  }

  function applyTemplatePreset(templateId, applyMode) {
    var tpl = SHOWCASE_TEMPLATES.find(function (t) { return t.id === templateId; });
    if (!tpl) return false;
    var stPreset = STAGE_PRESETS[tpl.stage];
    var lyPreset = LAYOUT_PRESETS[tpl.layout];
    state.activeTemplateId = tpl.id;
    state.linkedToMainExport = true;
    state.phoneCount = tpl.phones;
    if (tpl.finish && FRAME_FINISHES[tpl.finish]) state.finish = tpl.finish;
    if (stPreset) {
      state.bgPreset = tpl.stage;
      state.bgMode = stPreset.mode === 'tr' ? 'tr' : 'grad';
      state.bgC1 = stPreset.c1;
      state.bgC2 = stPreset.c2;
      state.glowColor = stPreset.glowColor;
      state.bgImg = null;
      state.bgImgUrl = '';
    }
    if (lyPreset) {
      state.layoutPreset = tpl.layout;
      state.sideAngleDeg = lyPreset.angle;
      state.spacing = lyPreset.spacing;
      state.heroScale = lyPreset.heroScale;
      state.sideScale = lyPreset.sideScale;
    }
    state.glowIntensity = tpl.glowIntensity;
    state.shadowIntensity = tpl.shadowIntensity;
    state.reflectionIntensity = tpl.reflectionIntensity;
    state.sheenIntensity = tpl.sheenIntensity;
    state.sparkleIntensity = tpl.sparkleIntensity;

    if (applyMode === 'individual') {
      state.batchSlotMode = 'single';
      state.combineSelectedInOne = false;
    } else if (applyMode === 'combined') {
      state.batchSlotMode = 'smart';
      state.combineSelectedInOne = true;
    } else if (tpl.phones === 1) {
      // Respect current user choice if they already set combined/individual
      if (state.batchSlotMode !== 'single' && !state.combineSelectedInOne) {
        state.batchSlotMode = 'single';
      }
    }

    runtime.wpCacheKey = '';
    runtime.glassCacheKey = '';
    runtime.dirty = true;
    savePersistedState();
    syncHeaderLinkUi();
    if (runtime.domBuilt && document.getElementById(MODAL_ID)) {
      syncUiLanguageAndControls();
    }
    refreshTemplatePopover();
    var b = getBridge();
    if (b && b.toast) {
      var isEn = lang() === 'en';
      var name = isEn ? tpl.labelEn : tpl.labelAr;
      var modeHint = state.batchSlotMode === 'single' && !state.combineSelectedInOne
        ? (isEn ? 'for every video individually' : 'على كل فيديو بشكل فردي')
        : (isEn ? 'combined 3D export active' : 'مع دمج حتى 3 في فيديو واحد');
      b.toast((isEn ? 'Applied 3D Template: ' : 'تم تطبيق قالب 3D: ') + name + ' · ' + modeHint + ' ✓');
    }
    return true;
  }

  function ensureTemplatePopover() {
    injectStyles();
    var pop = document.getElementById('sc3dTplPop');
    if (pop) return pop;
    pop = document.createElement('div');
    pop.id = 'sc3dTplPop';
    pop.setAttribute('role', 'menu');
    pop.addEventListener('click', function (ev) { ev.stopPropagation(); });
    document.body.appendChild(pop);
    document.addEventListener('click', function () {
      var p = document.getElementById('sc3dTplPop');
      if (p) p.classList.remove('open');
    });
    window.addEventListener('resize', function () {
      var p = document.getElementById('sc3dTplPop');
      if (p) p.classList.remove('open');
    });
    return pop;
  }

  function refreshTemplatePopover() {
    var pop = document.getElementById('sc3dTplPop');
    if (!pop) return;
    var isEn = lang() === 'en';
    var isIndividual = state.batchSlotMode === 'single' && !state.combineSelectedInOne;
    pop.setAttribute('dir', isEn ? 'ltr' : 'rtl');
    var cardsHtml = SHOWCASE_TEMPLATES.map(function (tpl) {
      var act = state.linkedToMainExport && state.activeTemplateId === tpl.id;
      var badge = act ? '✓' : tpl.phones + '×';
      var cntTxt = isEn
        ? tpl.phones + (tpl.phones === 1 ? ' Phone' : ' Phones')
        : (tpl.phones === 1 ? 'هاتف واحد' : tpl.phones === 2 ? 'هاتفان' : '3 هواتف');
      return (
        '<button type="button" class="sc3d-tpl-card' + (act ? ' act' : '') + '" data-tpl-id="' + tpl.id + '">' +
          '<span class="sc3d-tpl-sw" style="background:' + tpl.swatch + '">' + badge + '</span>' +
          '<span class="sc3d-tpl-meta">' +
            '<span class="sc3d-tpl-name">' + (isEn ? tpl.labelEn : tpl.labelAr) + '</span>' +
            '<span class="sc3d-tpl-cnt">' + cntTxt + '</span>' +
          '</span>' +
        '</button>'
      );
    }).join('');
    pop.innerHTML =
      '<div class="sc3d-tpl-head">' +
        '<div class="sc3d-tpl-title">' + (isEn ? '🎨 3D Templates for All Videos' : '🎨 قوالب 3D لجميع الفيديوهات') + '</div>' +
        '<div class="sc3d-tpl-sub">' + (isEn ? 'Pick a look to apply automatically across every upload' : 'اختر شكلاً ليُطبّق تلقائياً على جميع الفيديوهات المرفوعة') + '</div>' +
      '</div>' +
      '<div class="sc3d-tpl-modes">' +
        '<button type="button" data-tpl-mode="individual" class="' + (isIndividual ? 'act' : '') + '">' + (isEn ? 'Individual (1 each)' : 'فردي (كل فيديو لحاله)') + '</button>' +
        '<button type="button" data-tpl-mode="combined" class="' + (!isIndividual ? 'act' : '') + '">' + (isEn ? 'Combine 2-3 in 1' : 'مدمج (2-3 في فيديو)') + '</button>' +
      '</div>' +
      '<div class="sc3d-tpl-grid">' + cardsHtml + '</div>' +
      '<div class="sc3d-tpl-foot">' +
        '<button type="button" class="sc3d-tpl-off" data-tpl-act="off">' + (isEn ? '✕ Disable 3D' : '✕ إيقاف 3D') + '</button>' +
        '<button type="button" data-tpl-act="custom">' + (isEn ? '⚙ Customize' : '⚙ تخصيص متقدم') + '</button>' +
      '</div>';

    pop.querySelectorAll('[data-tpl-mode]').forEach(function (btn) {
      btn.onclick = function () {
        var md = btn.getAttribute('data-tpl-mode');
        if (md === 'individual') {
          state.batchSlotMode = 'single';
          state.combineSelectedInOne = false;
        } else {
          state.batchSlotMode = 'smart';
          state.combineSelectedInOne = true;
        }
        savePersistedState();
        syncHeaderLinkUi();
        if (runtime.domBuilt && document.getElementById(MODAL_ID)) syncUiLanguageAndControls();
        refreshTemplatePopover();
        var br = getBridge();
        br && br.toast && br.toast(
          md === 'individual'
            ? (isEn ? 'Individual mode: template applies to every video separately ✓' : 'الوضع الفردي: القالب يُطبّق على كل فيديو منفرداً ✓')
            : (isEn ? 'Combined mode: 2-3 gifts merge into 1 video ✓' : 'وضع الدمج: كل 2-3 هدايا في فيديو واحد ✓')
        );
      };
    });

    pop.querySelectorAll('[data-tpl-id]').forEach(function (btn) {
      btn.onclick = function () {
        var id = btn.getAttribute('data-tpl-id');
        var curIndividual = state.batchSlotMode === 'single' && !state.combineSelectedInOne;
        applyTemplatePreset(id, curIndividual ? 'individual' : 'combined');
        pop.classList.remove('open');
      };
    });

    var offBtn = pop.querySelector('[data-tpl-act="off"]');
    if (offBtn) {
      offBtn.onclick = function () {
        state.activeTemplateId = '';
        setLinkedToMainExport(false, false);
        pop.classList.remove('open');
      };
    }
    var customBtn = pop.querySelector('[data-tpl-act="custom"]');
    if (customBtn) {
      customBtn.onclick = function () {
        pop.classList.remove('open');
        void openModal(null);
      };
    }
  }

  function toggleTemplatePopover(anchorEl) {
    var pop = ensureTemplatePopover();
    var wasOpen = pop.classList.contains('open');
    if (wasOpen) {
      pop.classList.remove('open');
      return;
    }
    refreshTemplatePopover();
    pop.classList.add('open');
    var rect = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : null;
    if (rect) {
      var pw = Math.min(350, window.innerWidth - 20);
      var left = Math.max(10, Math.min(window.innerWidth - pw - 10, rect.right - pw));
      var top = rect.bottom + 8;
      if (top + 380 > window.innerHeight) {
        top = Math.max(10, window.innerHeight - 390);
      }
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
    }
  }

  window.__GIFTS_SHOWCASE_3D_EXPORT__ = {
    isOpen: function () { return !!state.open; },
    isEnabled: function () { return !!state.linkedToMainExport; },
    shouldCombineSelected: function (count) {
      return !!(state.linkedToMainExport && state.combineSelectedInOne && count >= 2 && count <= 3);
    },
    setEnabled: setLinkedToMainExport,
    toggle: function () { setLinkedToMainExport(!state.linkedToMainExport, false); },
    getTemplates: function () { return SHOWCASE_TEMPLATES.slice(); },
    applyTemplate: applyTemplatePreset,
    setBatchSlotMode: function (mode) {
      if (mode === 'smart' || mode === 'single' || mode === 'keep') {
        state.batchSlotMode = mode;
        if (mode === 'single') state.combineSelectedInOne = false;
        savePersistedState();
        syncHeaderLinkUi();
      }
    },
    getExportDims: function (qVal, isPng) {
      var q = parseInt(qVal, 10);
      var qStr = q > 0 ? String(q) : state.exportQuality || '1080';
      return getExportDims(state.aspect, qStr, !!isPng);
    },
    renderVideo: renderExternalVideo,
    renderSnapshot: renderExternalSnapshot,
    syncHeaderUi: syncHeaderLinkUi,
  };

  function bindHeaderTrigger() {
    injectStyles();
    var btn = document.getElementById('showcase3dOpenBtn');
    if (btn && !btn.__sc3dBound) {
      btn.__sc3dBound = true;
      btn.addEventListener('click', function () {
        void openModal(null);
      });
    }
    var tgl = document.getElementById('showcase3dExportToggleBtn');
    if (tgl && !tgl.__sc3dBound) {
      tgl.__sc3dBound = true;
      tgl.addEventListener('click', function (ev) {
        ev.stopPropagation();
        setLinkedToMainExport(!state.linkedToMainExport, false);
      });
    }
    if (tgl && tgl.parentNode && !document.getElementById('showcase3dTplBtn')) {
      var tplBtn = document.createElement('button');
      tplBtn.type = 'button';
      tplBtn.className = 'dur-tgl';
      tplBtn.id = 'showcase3dTplBtn';
      tplBtn.title = lang() === 'en'
        ? 'Choose a 3D template to apply to all uploaded videos'
        : 'اختر قالب 3D جاهز ليُطبّق على جميع الفيديوهات المرفوعة';
      tplBtn.innerHTML = '<span id="showcase3dTplTxt">قوالب 3D ▾</span>';
      tplBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        toggleTemplatePopover(tplBtn);
      });
      if (tgl.nextSibling) tgl.parentNode.insertBefore(tplBtn, tgl.nextSibling);
      else tgl.parentNode.appendChild(tplBtn);
    }
    syncHeaderLinkUi();
  }

  window.__openMobileShowcase3d = function (preferredItemId) {
    void openModal(preferredItemId);
  };

  window.__GIFTS_SHOWCASE_ON_LANG_CHANGE__ = function () {
    syncUiLanguageAndControls();
    syncHeaderLinkUi();
  };

  window.__GIFTS_SHOWCASE_ON_MAIN_CHANGE__ = function (kind) {
    if (kind === 'bg' || !kind) {
      runtime.wpCacheKey = '';
      runtime.glassCacheKey = '';
    }
    if (kind === 'wm' || !kind) {
      runtime.wmPhoneCacheKey = '';
      runtime.wmOuterCacheKey = '';
    }
    runtime.dirty = true;
  };

  window.__GIFTS_SHOWCASE_ON_ITEMS_CHANGE__ = function () {
    invalidateItemsCache();
    if (!state.open) return;
    autoAssignGiftsToSlots(false);
    syncUiLanguageAndControls();
    void syncAllSlotPlayers(false);
    var br = getBridge();
    if (br && typeof br.pauseGridAll === 'function') {
      br.pauseGridAll();
      setTimeout(function () {
        if (state.open && br && typeof br.pauseGridAll === 'function') br.pauseGridAll();
      }, 160);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindHeaderTrigger);
  } else {
    bindHeaderTrigger();
  }
})();
