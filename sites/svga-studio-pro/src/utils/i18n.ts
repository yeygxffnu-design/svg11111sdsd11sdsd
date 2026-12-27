import type { Locale } from '../types/svga';

export const UI_STRINGS: Record<
  Locale,
  {
    appTitle: string;
    exportHigh: string;
    exportBalanced: string;
    exportCompact: string;
    exportSvga: string;
    layerAssets: string;
    resync: string;
    importImg: string;
    importExactSize: string;
    importExactSizeHint: string;
    canvasName: string;
    layerCount: string;
    canvasSize: string;
    saveConfig: string;
    reuseConfig: string;
    clearConfig: string;
    layerEffects: string;
    tabBasic: string;
    tabSweep: string;
    tabGlow: string;
    tabSkeleton: string;
    tabLight: string;
    tabParticle: string;
    tabSequence: string;
    tabDisplacement: string;
    tabLightning: string;
    tabOther: string;
    tabAnimate: string;
    tabParts: string;
    bindParent: string;
    unbindParent: string;
    parentLayerLabel: string;
    noParent: string;
    reset: string;
    delete: string;
    copyEffect: string;
    pasteEffect: string;
    resetEffect: string;
    createMirror: string;
    createMirrorVertical: string;
    flipHorizontal: string;
    flipVertical: string;
    sharedAssetBadge: string;
    deleteLayer: string;
    basicParams: string;
    posX: string;
    posY: string;
    scale: string;
    rotation: string;
    basicAnims: string;
    float: string;
    sway: string;
    pulseScale: string;
    spin: string;
    speed: string;
    amplitude: string;
    direction: string;
    offset: string;
    playMode: string;
    loop: string;
    pingpong: string;
    once: string;
    anchor: string;
    center: string;
    pickOnCanvas: string;
    exportModalTitle: string;
    downloadSvga: string;
    exportWebm: string;
    close: string;
    aiAnimate: string;
    aiAnalyzing: string;
    svgaVerified: string;
    durationLabel: string;
    mirrorCopyTip: string;
    mirrorVerticalCopyTip: string;
    searchVfx: string;
    loadMore: string;
    vfxResources: string;
    wingFlap: string;
    wingSoftness: string;
    wingRootLeft: string;
    wingRootRight: string;
    wingRootBottom: string;
    duplicateLayer: string;
    clearAllLayers: string;
    confirmClearAll: string;
    confirmYes: string;
    cancel: string;
    emptyLayersHint: string;
    projectSizeTitle: string;
    widthLabel: string;
    heightLabel: string;
    applySize: string;
    scaleLayersWithSize: string;
    swapSize: string;
    customVfxTitle: string;
    customVfxSubtitle: string;
    uploadAnyVfx: string;
    analyzingVfx: string;
    addVfxToProject: string;
    exportVfxStandalone: string;
    keyModeAuto: string;
    keyModeFire: string;
    keyModeChroma: string;
    keyModeNone: string;
    toleranceLabel: string;
    softnessLabel: string;
    detectedBgLabel: string;
    dragReorderTip: string;
    installWindowsApp: string;
    siteTheme: string;
  }
> = {
  zh: {
    appTitle: 'SVGA 编辑器',
    exportHigh: '最高无损画质 30FPS',
    exportBalanced: '导出均衡模式',
    exportCompact: '导出极速压缩模式',
    exportSvga: '导出 SVGA',
    layerAssets: '图层素材',
    resync: '重新同步',
    importImg: '导入图层',
    importExactSize: '按原图尺寸导入 (1:1)',
    importExactSizeHint: '导入任意图片并自动将画布调整为图片原始宽高与比例',
    canvasName: '画布名称',
    layerCount: '图层数',
    canvasSize: '画布宽高',
    saveConfig: '保存配置',
    reuseConfig: '复用配置',
    clearConfig: '清空配置',
    layerEffects: '图层动效',
    tabBasic: '基础动效',
    tabSweep: '扫光',
    tabGlow: '发光',
    tabSkeleton: '骨骼',
    tabLight: '光斑',
    tabParticle: '粒子',
    tabSequence: '序列帧',
    tabDisplacement: '置换/毛发',
    tabLightning: '闪电',
    tabOther: '其他',
    tabAnimate: '智能动效',
    tabParts: '局部动效',
    bindParent: '绑定父级',
    unbindParent: '解除父级',
    parentLayerLabel: '父级图层',
    noParent: '无父级',
    reset: '重置',
    delete: '删除',
    copyEffect: '复制效果',
    pasteEffect: '粘贴效果',
    resetEffect: '重置效果',
    createMirror: '左右镜像复制',
    createMirrorVertical: '上下垂直镜像复制',
    flipHorizontal: '水平翻转 (左右)',
    flipVertical: '垂直翻转 (上下)',
    sharedAssetBadge: '共享单图',
    deleteLayer: '删除图层',
    basicParams: '基础参数',
    posX: '位置 X',
    posY: '位置 Y',
    scale: '缩放',
    rotation: '旋转',
    basicAnims: '基础动效',
    float: '浮动',
    sway: '摇摆',
    pulseScale: '缩放',
    spin: '旋转',
    speed: '速度',
    amplitude: '幅度',
    direction: '方向',
    offset: '偏移',
    playMode: '播放模式',
    loop: '循环播放',
    pingpong: '往返播放',
    once: '单次播放',
    anchor: '锚点',
    center: '居中',
    pickOnCanvas: '画布选点',
    exportModalTitle: 'SVGA 2.0 预览与导出',
    downloadSvga: '下载 .svga 文件',
    exportWebm: '导出动画视频',
    close: '关闭',
    aiAnimate: 'AI 智能动效',
    aiAnalyzing: 'AI 识别图层中...',
    svgaVerified: 'SVGA 2.0 真实二进制回放',
    durationLabel: '时长',
    mirrorCopyTip: '同层位复制并左右镜像反转（导出共享单张素材）',
    mirrorVerticalCopyTip: '同层位复制并上下垂直镜像反转（导出共享单张素材）',
    searchVfx: '搜索 600+ 火焰/雷电/魔法/粒子特效...',
    loadMore: '加载更多特效',
    vfxResources: '顶级特效素材站',
    wingFlap: '羽翼柔动',
    wingSoftness: '柔顺弹性',
    wingRootLeft: '左翼根部',
    wingRootRight: '右翼根部',
    wingRootBottom: '底部支点',
    duplicateLayer: '同级复制图层',
    clearAllLayers: '清空全部图层',
    confirmClearAll: '确认清空所有图层？',
    confirmYes: '确认清空',
    cancel: '取消',
    emptyLayersHint: '暂无图层，请点击上方「导入图层」上传图片，或点击「重新同步」恢复模板。',
    projectSizeTitle: '项目画布尺寸',
    widthLabel: '宽 W',
    heightLabel: '高 H',
    applySize: '应用尺寸',
    scaleLayersWithSize: '按比例缩放已有图层',
    swapSize: '互换宽高',
    customVfxTitle: '自定义火焰/特效自动抠图',
    customVfxSubtitle: '支持 MP4 / WebM / GIF / WebP / PNG / JPG / SVGA — 自动识别任意背景色并透明导出',
    uploadAnyVfx: '上传任意格式特效素材',
    analyzingVfx: '正在智能分析背景并抠除...',
    addVfxToProject: '添加到画布',
    exportVfxStandalone: '单独导出 SVGA',
    keyModeAuto: '自动识别',
    keyModeFire: '火焰黑底抠图',
    keyModeChroma: '任意纯色抠图',
    keyModeNone: '保留原图',
    toleranceLabel: '去背灵敏度',
    softnessLabel: '边缘羽化',
    detectedBgLabel: '自动识别背景',
    dragReorderTip: '长按并上下拖拽可自由调整图层顺序',
    installWindowsApp: 'Windows 桌面版',
    siteTheme: '主题配色',
  },
  ar: {
    appTitle: 'محرر SVGA',
    exportHigh: 'أعلى جودة كاملة (30FPS)',
    exportBalanced: 'الوضع المتوازن',
    exportCompact: 'وضع الضغط السريع',
    exportSvga: 'تصدير SVGA',
    layerAssets: 'الطبقات',
    resync: 'مزامنة',
    importImg: 'استيراد',
    importExactSize: 'استيراد صورة بنفس المقاس (1:1)',
    importExactSizeHint: 'استدعاء أي صورة بنفس مقاساتها وأبعادها الأصلية 100% وضبط اللوحة عليها تلقائياً',
    canvasName: 'اسم اللوحة',
    layerCount: 'عدد الطبقات',
    canvasSize: 'أبعاد اللوحة',
    saveConfig: 'حفظ الإعدادات',
    reuseConfig: 'استعادة الإعدادات',
    clearConfig: 'مسح المؤثرات',
    layerEffects: 'مؤثرات الطبقة',
    tabBasic: 'حركة أساسية',
    tabSweep: 'مسح ضوئي',
    tabGlow: 'توهج خارجي',
    tabSkeleton: 'تحريك عظمي',
    tabLight: 'أشعة ضوء',
    tabParticle: 'جزيئات',
    tabSequence: 'إطارات متسلسلة',
    tabDisplacement: 'تموج وشعر',
    tabLightning: 'برق وصواعق',
    tabOther: 'أخرى (لهب • وميض)',
    tabAnimate: 'تحريك تلقائي (FX)',
    tabParts: 'تحريك جزء',
    bindParent: 'ربط بطبقة أب',
    unbindParent: 'فك الربط',
    parentLayerLabel: 'الطبقة الأب',
    noParent: 'بدون أب',
    reset: 'إعادة',
    delete: 'حذف',
    copyEffect: 'نسخ المؤثر',
    pasteEffect: 'لصق المؤثر',
    resetEffect: 'إعادة تعيين',
    createMirror: 'نسخ وانعكاس أفقي (يمين ↔ يسار)',
    createMirrorVertical: 'نسخ وانعكاس عمودي (أعلى ↕ أسفل)',
    flipHorizontal: 'قلب أفقي (يمين ↔ يسار)',
    flipVertical: 'قلب عمودي (أعلى ↕ أسفل)',
    sharedAssetBadge: 'صورة واحدة',
    deleteLayer: 'حذف الطبقة',
    basicParams: 'التحويل الأساسي',
    posX: 'موضع X',
    posY: 'موضع Y',
    scale: 'الحجم',
    rotation: 'الدوران',
    basicAnims: 'الحركات الأساسية',
    float: 'طفو',
    sway: 'تأرجح',
    pulseScale: 'نبض',
    spin: 'دوران',
    speed: 'السرعة',
    amplitude: 'السعة',
    direction: 'الاتجاه',
    offset: 'الإزاحة',
    playMode: 'وضع التشغيل',
    loop: 'تكرار مستمر',
    pingpong: 'ذهاب وإياب',
    once: 'مرة واحدة',
    anchor: 'نقطة الارتكاز',
    center: 'توسيط',
    pickOnCanvas: 'اختيار من اللوحة',
    exportModalTitle: 'معاينة وتصدير SVGA 2.0',
    downloadSvga: 'تنزيل ملف .svga',
    exportWebm: 'تصدير فيديو',
    close: 'إغلاق',
    aiAnimate: 'تحريك بالذكاء الاصطناعي',
    aiAnalyzing: 'جاري تحليل الطبقات...',
    svgaVerified: 'تشغيل فعلي لملف SVGA 2.0',
    durationLabel: 'المدة',
    mirrorCopyTip: 'نسخ وانعكاس أفقي بنفس الترتيب (بصورة واحدة فقط داخل الملف)',
    mirrorVerticalCopyTip: 'نسخ وانعكاس للأعلى أو للأسفل بنفس الترتيب (بصورة واحدة فقط داخل الملف)',
    searchVfx: 'ابحث في 600+ تأثير (نار، برق، سحر، نجوم...)',
    loadMore: 'عرض المزيد من التأثيرات',
    vfxResources: 'أفضل مواقع المؤثرات',
    wingFlap: 'رفرفة مرتخية',
    wingSoftness: 'مرونة الارتخاء',
    wingRootLeft: 'مفصل يسار',
    wingRootRight: 'مفصل يمين',
    wingRootBottom: 'قاعدة سفلية',
    duplicateLayer: 'نسخ الطبقة (نفس الترتيب)',
    clearAllLayers: 'حذف كل الطبقات',
    confirmClearAll: 'تأكيد حذف جميع الطبقات؟',
    confirmYes: 'نعم، احذف الكل',
    cancel: 'إلغاء',
    emptyLayersHint: 'لا توجد طبقات حالياً. اضغط «استيراد صورة» لرفع صورك أو «إعادة مزامنة» لاستعادة القالب.',
    projectSizeTitle: 'مقاس المشروع الاحترافي',
    widthLabel: 'العرض W',
    heightLabel: 'الارتفاع H',
    applySize: 'تطبيق المقاس',
    scaleLayersWithSize: 'تناسب الطبقات تلقائياً مع المقاس الجديد',
    swapSize: 'تبديل العرض/الارتفاع',
    customVfxTitle: 'رفع تأثير ناري وإزالة الخلفية تلقائياً',
    customVfxSubtitle: 'يدعم أي صيغة (MP4 / WebM / GIF / WebP / PNG / JPG / SVGA) مع تحليل وإزالة أي لون خلفية تلقائياً',
    uploadAnyVfx: 'ارفع أي تأثير (فيديو / GIF / صور)',
    analyzingVfx: 'جاري تحليل التأثير وإزالة الخلفية تلقائياً...',
    addVfxToProject: 'إضافة للمشروع',
    exportVfxStandalone: 'تصدير SVGA لوحده',
    keyModeAuto: 'تحليل تلقائي',
    keyModeFire: 'نار وإضاءة (خلفية سوداء)',
    keyModeChroma: 'كروما (أي لون)',
    keyModeNone: 'بدون إزالة',
    toleranceLabel: 'حساسية الإزالة',
    softnessLabel: 'نعومة الحواف',
    detectedBgLabel: 'الخلفية المكتشفة',
    dragReorderTip: 'اضغط مطولاً واسحب الطبقة لأعلى أو أسفل لإعادة الترتيب',
    installWindowsApp: 'تثبيت نسخة ويندوز',
    siteTheme: 'ألوان الموقع',
  },
  en: {
    appTitle: 'SVGA Editor',
    exportHigh: 'Max Quality (30FPS)',
    exportBalanced: 'Balanced Mode',
    exportCompact: 'Compact Mode',
    exportSvga: 'Export SVGA',
    layerAssets: 'Layer Assets',
    resync: 'Resync',
    importImg: 'Import Image',
    importExactSize: 'Import Exact Size (1:1)',
    importExactSizeHint: 'Load any image at its exact native pixel dimensions and match the canvas aspect ratio',
    canvasName: 'Canvas',
    layerCount: 'Layers',
    canvasSize: 'Size',
    saveConfig: 'Save Config',
    reuseConfig: 'Load Config',
    clearConfig: 'Clear Config',
    layerEffects: 'Layer Effects',
    tabBasic: 'Basic',
    tabSweep: 'Sweep',
    tabGlow: 'Glow',
    tabSkeleton: 'Skeleton',
    tabLight: 'Light',
    tabParticle: 'Particle',
    tabSequence: 'Sequence',
    tabDisplacement: 'Displace/Fur',
    tabLightning: 'Lightning',
    tabOther: 'Other (Flame)',
    tabAnimate: 'Animate (FX)',
    tabParts: 'Part Pins',
    bindParent: 'Bind Parent',
    unbindParent: 'Unbind',
    parentLayerLabel: 'Parent Layer',
    noParent: 'None',
    reset: 'Reset',
    delete: 'Delete',
    copyEffect: 'Copy Effects',
    pasteEffect: 'Paste Effects',
    resetEffect: 'Reset Effects',
    createMirror: 'Mirror Copy (Left ↔ Right)',
    createMirrorVertical: 'Vertical Mirror Copy (Top ↕ Bottom)',
    flipHorizontal: 'Flip Horizontal (L ↔ R)',
    flipVertical: 'Flip Vertical (Top ↕ Bottom)',
    sharedAssetBadge: '1 Asset',
    deleteLayer: 'Delete Layer',
    basicParams: 'Transform',
    posX: 'Position X',
    posY: 'Position Y',
    scale: 'Scale',
    rotation: 'Rotation',
    basicAnims: 'Basic Motion',
    float: 'Float',
    sway: 'Sway',
    pulseScale: 'Pulse',
    spin: 'Spin',
    speed: 'Speed',
    amplitude: 'Amplitude',
    direction: 'Direction',
    offset: 'Offset',
    playMode: 'Play Mode',
    loop: 'Loop',
    pingpong: 'Ping-Pong',
    once: 'Once',
    anchor: 'Anchor',
    center: 'Center',
    pickOnCanvas: 'Pick on Canvas',
    exportModalTitle: 'SVGA 2.0 Preview & Export',
    downloadSvga: 'Download .svga',
    exportWebm: 'Export Video',
    close: 'Close',
    aiAnimate: 'AI Auto-Animate',
    aiAnalyzing: 'AI Analyzing Layers...',
    svgaVerified: 'Live Decoded SVGA 2.0 Playback',
    durationLabel: 'Duration',
    mirrorCopyTip: 'Duplicate & Horizontal Mirror (Single Shared Image in SVGA)',
    mirrorVerticalCopyTip: 'Duplicate & Vertical Mirror Top/Bottom (Single Shared Image in SVGA)',
    searchVfx: 'Search 600+ Fire, Lightning, Magic, Sparkle VFX...',
    loadMore: 'Load More VFX',
    vfxResources: 'Top VFX Sites',
    wingFlap: 'Soft Wing',
    wingSoftness: 'Relaxed Flex',
    wingRootLeft: 'Left Root',
    wingRootRight: 'Right Root',
    wingRootBottom: 'Bottom Root',
    duplicateLayer: 'Duplicate Layer',
    clearAllLayers: 'Clear All Layers',
    confirmClearAll: 'Delete all layers?',
    confirmYes: 'Clear All',
    cancel: 'Cancel',
    emptyLayersHint: 'No layers on canvas. Click "Import Image" to upload assets or "Resync" to load demo.',
    projectSizeTitle: 'Project Canvas Size',
    widthLabel: 'Width',
    heightLabel: 'Height',
    applySize: 'Apply Size',
    scaleLayersWithSize: 'Scale existing layers proportionally',
    swapSize: 'Swap W/H',
    customVfxTitle: 'Fire & VFX Auto Background Remover',
    customVfxSubtitle: 'Upload ANY format (MP4 / WebM / GIF / WebP / PNG / JPG / SVGA) — auto-keys any color background',
    uploadAnyVfx: 'Upload Any VFX (Video / GIF / Image)',
    analyzingVfx: 'Analyzing & removing background...',
    addVfxToProject: 'Add to Project',
    exportVfxStandalone: 'Export Effect SVGA',
    keyModeAuto: 'Auto Detect',
    keyModeFire: 'Fire / Dark Screen',
    keyModeChroma: 'Any Color Chroma',
    keyModeNone: 'Keep Original',
    toleranceLabel: 'Key Sensitivity',
    softnessLabel: 'Edge Feather',
    detectedBgLabel: 'Detected BG',
    dragReorderTip: 'Press and drag up or down to reorder layers',
    installWindowsApp: 'Windows App',
    siteTheme: 'Colors',
  },
};
