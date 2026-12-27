import type { Locale, SequenceLibraryItem } from '../types/svga';
import { mulberry32 } from './math';
import { drawFireBeastFrame, type FireBeastArchetype } from './fireBeastDrawers';

export type VfxCategoryId =
  | 'all'
  | 'mythic'
  | 'fire'
  | 'lightning'
  | 'magic'
  | 'sparkle'
  | 'fireworks'
  | 'water'
  | 'smoke'
  | 'hearts'
  | 'royal'
  | 'cosmic'
  | 'neon'
  | 'petals';

export type VfxArchetype =
  | FireBeastArchetype
  | 'flamePlume'
  | 'fireRing'
  | 'emberBurst'
  | 'lightningBolt'
  | 'plasmaOrb'
  | 'thunderRing'
  | 'magicCircle'
  | 'arcaneRune'
  | 'starGlint'
  | 'meteorShower'
  | 'fireworkBurst'
  | 'shockwaveRing'
  | 'waterVortex'
  | 'iceCrystal'
  | 'smokeCloud'
  | 'heartPulse'
  | 'royalRays'
  | 'galaxySwirl'
  | 'cyberScanner'
  | 'petalSwirl';

const FIRE_BEAST_SET = new Set<string>([
  'fireFalcon',
  'fireLion',
  'fireDragon',
  'fireWolf',
  'firePhoenix',
  'fireTiger',
  'fireWings',
  'fireCrown',
  'fireSwords',
  'fireTornado',
  'fireSkull',
  'fireHeart',
  'fireShield',
  'fireMeteor',
  'fireButterfly',
  'thunderEagle',
  'fireTrident',
  'fireStallion',
  'fireDiamond',
  'fireClawSlash',
]);

export interface VfxPresetDescriptor {
  id: string;
  name: string;
  nameAr: string;
  nameZh: string;
  category: Exclude<VfxCategoryId, 'all'>;
  secondaryCategory?: Exclude<VfxCategoryId, 'all'>;
  archetype: VfxArchetype;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  frameCount: number;
  defaultSize: number;
  symmetry: number;
  density: number;
  seed: number;
}

export interface VfxCategoryMeta {
  id: VfxCategoryId;
  labelZh: string;
  labelAr: string;
  labelEn: string;
}

export const VFX_CATEGORIES: VfxCategoryMeta[] = [
  { id: 'all', labelZh: '全部特效', labelAr: 'الكل', labelEn: 'All' },
  { id: 'mythic', labelZh: '神兽烈焰', labelAr: 'صقور وأسود نارية', labelEn: 'Fiery Beasts' },
  { id: 'fire', labelZh: '火焰烈焰', labelAr: 'نار ولهب', labelEn: 'Fire' },
  { id: 'lightning', labelZh: '雷电能量', labelAr: 'برق وطاقة', labelEn: 'Lightning' },
  { id: 'magic', labelZh: '魔法阵', labelAr: 'دوائر سحرية', labelEn: 'Magic' },
  { id: 'sparkle', labelZh: '星光闪耀', labelAr: 'نجوم ولمعان', labelEn: 'Sparkles' },
  { id: 'fireworks', labelZh: '烟花爆裂', labelAr: 'انفجارات وشرر', labelEn: 'Bursts' },
  { id: 'water', labelZh: '水流冰霜', labelAr: 'ماء وجليد', labelEn: 'Water & Ice' },
  { id: 'smoke', labelZh: '烟雾云气', labelAr: 'دخان وضباب', labelEn: 'Smoke' },
  { id: 'hearts', labelZh: '爱心浪漫', labelAr: 'قلوب ورومانسية', labelEn: 'Hearts' },
  { id: 'royal', labelZh: '皇家金光', labelAr: 'ملكي وذهبي', labelEn: 'Royal VIP' },
  { id: 'cosmic', labelZh: '宇宙星云', labelAr: 'كون ومجرات', labelEn: 'Cosmic' },
  { id: 'neon', labelZh: '赛博霓虹', labelAr: 'نيون وسايبر', labelEn: 'Neon HUD' },
  { id: 'petals', labelZh: '花瓣羽翼', labelAr: 'بتلات وريش', labelEn: 'Petals' },
];

export const EXTERNAL_VFX_SOURCES = [
  {
    name: 'LottieFiles',
    url: 'https://lottiefiles.com',
    descAr: 'أكبر مكتبة حركات خفيفة وملفات Lottie و SVGA وتأثيرات البث المباشر',
    descZh: '全球领先的轻量动效、Lottie 与直播礼物特效社区',
    descEn: 'Top hub for lightweight animations, gaming sparkles & SVGA overlays',
  },
  {
    name: 'ProductionCrate',
    url: 'https://www.productioncrate.com',
    descAr: 'مؤثرات هوليوود الجاهزة: نار سحرية، برق خارق، دوائر طاقة وانفجارات شفافة',
    descZh: '好莱坞级透明底火焰、超级闪电、魔法阵与能量球 VFX 库',
    descEn: 'Hollywood-grade transparent fire, super lightning & magic circle VFX',
  },
  {
    name: 'IconScout',
    url: 'https://iconscout.com',
    descAr: 'آلاف المؤثرات المتجهة والشارات المتحركة وتأثيرات اللمعان للألعاب والتطبيقات',
    descZh: '海量可商用动效图标、发光徽章与粒子动画素材',
    descEn: 'Multi-format animated sparkles, badges & magic UI overlays',
  },
  {
    name: 'Envato Elements',
    url: 'https://elements.envato.com',
    descAr: 'مكتبة ضخمة من تأثيرات النار والدخان والهالات الشفافة عالية الجودة',
    descZh: '专业影视级透明通道火焰、烟雾与炫光动态特效合集',
    descEn: 'Massive collection of transparent alpha fire, smoke & aura VFX clips',
  },
];

interface PaletteDef {
  key: string;
  en: string;
  ar: string;
  zh: string;
  c1: string;
  c2: string;
  c3: string;
}

const PALETTES: PaletteDef[] = [
  { key: 'solar', en: 'Solar Gold', ar: 'ذهبي شمسي', zh: '烈日金', c1: '#fff9d6', c2: '#fbbf24', c3: '#ea580c' },
  { key: 'inferno', en: 'Inferno Red', ar: 'لهب قرمزي', zh: '炽焰红', c1: '#fef08a', c2: '#f97316', c3: '#dc2626' },
  { key: 'hellblue', en: 'Azure Flame', ar: 'أزرق سماوي', zh: '幽蓝焰', c1: '#e0f2fe', c2: '#38bdf8', c3: '#2563eb' },
  { key: 'plasma', en: 'Violet Plasma', ar: 'بلازما بنفسجية', zh: '紫电魅', c1: '#f5d0fe', c2: '#c084fc', c3: '#7c3aed' },
  { key: 'emerald', en: 'Emerald Jade', ar: 'زمردي مشع', zh: '翡翠绿', c1: '#d1fae5', c2: '#34d399', c3: '#059669' },
  { key: 'sakura', en: 'Sakura Rose', ar: 'وردي ساكورا', zh: '樱花粉', c1: '#ffe4e6', c2: '#fb7185', c3: '#e11d48' },
  { key: 'cyan', en: 'Cyber Cyan', ar: 'سيان سايبر', zh: '赛博青', c1: '#cffafe', c2: '#22d3ee', c3: '#0284c7' },
  { key: 'amethyst', en: 'Royal Amethyst', ar: 'أرجواني ملكي', zh: '皇家紫', c1: '#ede9fe', c2: '#a78bfa', c3: '#5b21b6' },
  { key: 'frost', en: 'Glacier White', ar: 'جليدي ناصع', zh: '冰晶白', c1: '#ffffff', c2: '#bae6fd', c3: '#38bdf8' },
  { key: 'magenta', en: 'Neon Magenta', ar: 'ماجنتا نيون', zh: '霓虹品红', c1: '#fae8ff', c2: '#e879f9', c3: '#db2777' },
  { key: 'amber', en: 'Imperial Amber', ar: 'عنبر إمبراطوري', zh: '琥珀金', c1: '#fef3c7', c2: '#f59e0b', c3: '#b45309' },
  { key: 'crimson', en: 'Phoenix Crimson', ar: 'قرمزي العنقاء', zh: '凤凰赤', c1: '#fee2e2', c2: '#ef4444', c3: '#991b1b' },
  { key: 'lime', en: 'Venom Neon', ar: 'أخضر نيون', zh: '荧光绿', c1: '#ecfccb', c2: '#a3e635', c3: '#16a34a' },
  { key: 'pearl', en: 'Celestial Pearl', ar: 'لؤلؤي سماوي', zh: '星辰银', c1: '#ffffff', c2: '#e2e8f0', c3: '#94a3b8' },
  { key: 'coral', en: 'Sunset Coral', ar: 'مرجاني متوهج', zh: '晚霞橙', c1: '#ffedd5', c2: '#fb923c', c3: '#ec4899' },
  { key: 'aurora', en: 'Aurora Teal', ar: 'شفق قطبي', zh: '极光碧', c1: '#ccfbf1', c2: '#2dd4bf', c3: '#6366f1' },
];

interface StyleTemplate {
  category: Exclude<VfxCategoryId, 'all'>;
  secondaryCategory?: Exclude<VfxCategoryId, 'all'>;
  archetype: VfxArchetype;
  en: string;
  ar: string;
  zh: string;
  frameCount: number;
  defaultSize: number;
  symmetry: number;
  density: number;
  signaturePaletteIndex?: number;
}

// 20 Bespoke Luxury Fiery Beasts & Epic Fire/Lightning Shapes (Zero repetition — every single shape is unique!)
const MYTHIC_FIRE_TEMPLATES: StyleTemplate[] = [
  { category: 'mythic', secondaryCategory: 'fire', archetype: 'fireFalcon', en: 'Fiery Falcon', ar: 'صقر ناري محلّق', zh: '烈焰神鹰', frameCount: 12, defaultSize: 210, symmetry: 6, density: 1.2, signaturePaletteIndex: 1 },
  { category: 'mythic', secondaryCategory: 'fire', archetype: 'fireLion', en: 'Roaring Fire Lion', ar: 'أسد ناري ملكي', zh: '炎狮怒吼', frameCount: 12, defaultSize: 210, symmetry: 8, density: 1.3, signaturePaletteIndex: 0 },
  { category: 'mythic', secondaryCategory: 'fire', archetype: 'fireDragon', en: 'Inferno Dragon', ar: 'تنين ناري أسطوري', zh: '赤焰神龙', frameCount: 12, defaultSize: 225, symmetry: 8, density: 1.3, signaturePaletteIndex: 11 },
  { category: 'mythic', secondaryCategory: 'fire', archetype: 'fireWolf', en: 'Blazing Fire Wolf', ar: 'ذئب ناري عاوي', zh: '炽焰苍狼', frameCount: 12, defaultSize: 205, symmetry: 6, density: 1.2, signaturePaletteIndex: 2 },
  { category: 'mythic', secondaryCategory: 'fire', archetype: 'firePhoenix', en: 'Rising Phoenix', ar: 'عنقاء نارية فخمة', zh: '涅槃凤凰', frameCount: 12, defaultSize: 225, symmetry: 8, density: 1.3, signaturePaletteIndex: 14 },
  { category: 'mythic', secondaryCategory: 'fire', archetype: 'fireTiger', en: 'Blazing Tiger', ar: 'نمر ناري شرس', zh: '烈火白虎', frameCount: 12, defaultSize: 205, symmetry: 6, density: 1.2, signaturePaletteIndex: 10 },
  { category: 'mythic', secondaryCategory: 'fire', archetype: 'fireWings', en: 'Royal Flame Wings', ar: 'أجنحة نارية ملكية', zh: '炙焰天使翼', frameCount: 12, defaultSize: 240, symmetry: 8, density: 1.3, signaturePaletteIndex: 0 },
  { category: 'mythic', secondaryCategory: 'royal', archetype: 'fireCrown', en: 'Inferno VIP Crown', ar: 'تاج ناري ملكي', zh: '烈焰至尊冠', frameCount: 12, defaultSize: 185, symmetry: 5, density: 1.2, signaturePaletteIndex: 0 },
  { category: 'mythic', secondaryCategory: 'fire', archetype: 'fireSwords', en: 'Crossed Flame Swords', ar: 'سيوف نارية متقاطعة', zh: '双刃焚天剑', frameCount: 12, defaultSize: 210, symmetry: 4, density: 1.2, signaturePaletteIndex: 1 },
  { category: 'mythic', secondaryCategory: 'lightning', archetype: 'thunderEagle', en: 'Thunder Storm Eagle', ar: 'عقاب برقي صاعق', zh: '雷霆苍鹰', frameCount: 10, defaultSize: 220, symmetry: 6, density: 1.3, signaturePaletteIndex: 6 },
  { category: 'mythic', secondaryCategory: 'fire', archetype: 'fireTornado', en: 'Inferno Fire Vortex', ar: 'إعصار ناري دوّار', zh: '烈火龙卷风', frameCount: 12, defaultSize: 200, symmetry: 8, density: 1.3, signaturePaletteIndex: 1 },
  { category: 'mythic', secondaryCategory: 'fire', archetype: 'fireStallion', en: 'Blazing Stallion', ar: 'حصان ناري جامح', zh: '赤焰天马', frameCount: 12, defaultSize: 205, symmetry: 6, density: 1.2, signaturePaletteIndex: 14 },
  { category: 'mythic', secondaryCategory: 'hearts', archetype: 'fireHeart', en: 'Blazing Flame Heart', ar: 'قلب ناري مشتعل', zh: '炽热火心', frameCount: 12, defaultSize: 185, symmetry: 6, density: 1.2, signaturePaletteIndex: 5 },
  { category: 'mythic', secondaryCategory: 'royal', archetype: 'fireShield', en: 'Molten VIP Shield', ar: 'درع ناري VIP', zh: '熔岩王者盾', frameCount: 12, defaultSize: 195, symmetry: 6, density: 1.2, signaturePaletteIndex: 10 },
  { category: 'mythic', secondaryCategory: 'fire', archetype: 'fireSkull', en: 'Ghost Inferno Skull', ar: 'جمجمة نارية ملتهبة', zh: '恶灵焰骨', frameCount: 12, defaultSize: 195, symmetry: 6, density: 1.3, signaturePaletteIndex: 3 },
  { category: 'mythic', secondaryCategory: 'petals', archetype: 'fireButterfly', en: 'Fiery Butterfly', ar: 'فراشة نارية ساحرة', zh: '烈焰灵蝶', frameCount: 12, defaultSize: 190, symmetry: 4, density: 1.2, signaturePaletteIndex: 9 },
  { category: 'mythic', secondaryCategory: 'fire', archetype: 'fireMeteor', en: 'Blazing Comet Meteor', ar: 'نيزك وشهاب ناري', zh: '焚天流星', frameCount: 10, defaultSize: 210, symmetry: 5, density: 1.3, signaturePaletteIndex: 1 },
  { category: 'mythic', secondaryCategory: 'lightning', archetype: 'fireTrident', en: 'Storm Flame Trident', ar: 'رمح برق ناري', zh: '雷火三叉戟', frameCount: 10, defaultSize: 205, symmetry: 6, density: 1.2, signaturePaletteIndex: 2 },
  { category: 'mythic', secondaryCategory: 'sparkle', archetype: 'fireDiamond', en: 'Inferno Diamond', ar: 'ماسة نارية متوهجة', zh: '炙焰钻石', frameCount: 12, defaultSize: 185, symmetry: 6, density: 1.2, signaturePaletteIndex: 6 },
  { category: 'mythic', secondaryCategory: 'fire', archetype: 'fireClawSlash', en: 'Beast Fire Claw', ar: 'مخالب وحش نارية', zh: '烈焰兽爪斩', frameCount: 10, defaultSize: 200, symmetry: 3, density: 1.3, signaturePaletteIndex: 11 },
];

// 40 handcrafted atmospheric & energy VFX templates (combined with 20 mythic shapes = 60 distinct shapes!)
const STYLE_TEMPLATES: StyleTemplate[] = [
  ...MYTHIC_FIRE_TEMPLATES,

  // FIRE
  { category: 'fire', archetype: 'flamePlume', en: 'Rising Flame', ar: 'لهب صاعد', zh: '升腾烈焰', frameCount: 10, defaultSize: 150, symmetry: 5, density: 1.0 },
  { category: 'fire', archetype: 'fireRing', en: 'Blazing Ring Frame', ar: 'إطار لهب دائري', zh: '烈火光环', frameCount: 10, defaultSize: 195, symmetry: 10, density: 1.2 },
  { category: 'fire', archetype: 'emberBurst', en: 'Ember Eruption', ar: 'تطاير الجمر', zh: '火星迸发', frameCount: 10, defaultSize: 165, symmetry: 12, density: 1.3 },
  { category: 'fire', archetype: 'flamePlume', en: 'Dragon Breath Pillar', ar: 'عمود نار التنين', zh: '龙息狂焰', frameCount: 10, defaultSize: 175, symmetry: 7, density: 1.4 },

  // LIGHTNING
  { category: 'lightning', archetype: 'lightningBolt', en: 'Zeus Strike', ar: 'صاعقة برق خاطفة', zh: '雷霆一击', frameCount: 8, defaultSize: 165, symmetry: 3, density: 1.0 },
  { category: 'lightning', archetype: 'plasmaOrb', en: 'Plasma Core', ar: 'كرة بلازما طاقية', zh: '等离子球', frameCount: 10, defaultSize: 155, symmetry: 8, density: 1.1 },
  { category: 'lightning', archetype: 'thunderRing', en: 'Tesla Ring', ar: 'هالة تسلا الكهربائية', zh: '雷电法环', frameCount: 8, defaultSize: 195, symmetry: 10, density: 1.2 },
  { category: 'lightning', archetype: 'lightningBolt', en: 'Twin Storm Arc', ar: 'قوس عاصفة مزدوج', zh: '双股电弧', frameCount: 8, defaultSize: 180, symmetry: 5, density: 1.4 },

  // MAGIC CIRCLES
  { category: 'magic', archetype: 'magicCircle', en: 'Arcane Seal', ar: 'ختم سحري دوار', zh: '奥术法阵', frameCount: 12, defaultSize: 205, symmetry: 6, density: 1.0 },
  { category: 'magic', archetype: 'arcaneRune', en: 'Summon Sigil', ar: 'رمز استدعاء', zh: '召唤符文', frameCount: 10, defaultSize: 190, symmetry: 5, density: 1.1 },
  { category: 'magic', archetype: 'magicCircle', en: 'Celestial Mandala', ar: 'ماندالا سماوية', zh: '星辰六芒阵', frameCount: 12, defaultSize: 215, symmetry: 8, density: 1.3 },
  { category: 'magic', archetype: 'arcaneRune', en: 'Sacred Portal', ar: 'بوابة سحرية', zh: '圣光传送门', frameCount: 12, defaultSize: 210, symmetry: 12, density: 1.4 },

  // SPARKLES & STARS
  { category: 'sparkle', archetype: 'starGlint', en: 'Diamond Glint', ar: 'بريق ماسي', zh: '钻石星芒', frameCount: 10, defaultSize: 145, symmetry: 4, density: 1.0 },
  { category: 'sparkle', archetype: 'meteorShower', en: 'Starfall Trail', ar: 'وابل شهب', zh: '流星划过', frameCount: 10, defaultSize: 185, symmetry: 6, density: 1.1 },
  { category: 'sparkle', archetype: 'starGlint', en: 'Nova Cross', ar: 'نجمة متلألئة', zh: '十字极光星', frameCount: 10, defaultSize: 165, symmetry: 8, density: 1.3 },
  { category: 'sparkle', archetype: 'meteorShower', en: 'Fairy Twinkle', ar: 'غبار الجنيات', zh: '仙尘闪烁', frameCount: 10, defaultSize: 170, symmetry: 10, density: 1.4 },

  // FIREWORKS & BURSTS
  { category: 'fireworks', archetype: 'fireworkBurst', en: 'Sky Chrysanthemum', ar: 'ألعاب نارية متفجرة', zh: '绚丽烟花', frameCount: 12, defaultSize: 185, symmetry: 14, density: 1.0 },
  { category: 'fireworks', archetype: 'shockwaveRing', en: 'Energy Shockwave', ar: 'موجة صدمة طاقية', zh: '能量冲击波', frameCount: 8, defaultSize: 195, symmetry: 12, density: 1.2 },
  { category: 'fireworks', archetype: 'fireworkBurst', en: 'Grand Finale', ar: 'انفجار شرارات ملكي', zh: '盛典烟火', frameCount: 12, defaultSize: 205, symmetry: 20, density: 1.4 },

  // WATER & ICE
  { category: 'water', archetype: 'waterVortex', en: 'Aqua Vortex', ar: 'دوامة مائية', zh: '碧水漩涡', frameCount: 12, defaultSize: 185, symmetry: 6, density: 1.0 },
  { category: 'water', archetype: 'iceCrystal', en: 'Frost Nova', ar: 'انفجار جليدي', zh: '冰霜新星', frameCount: 10, defaultSize: 175, symmetry: 6, density: 1.2 },
  { category: 'water', archetype: 'waterVortex', en: 'Tidal Spiral', ar: 'موجة حلزونية', zh: '潮汐螺旋', frameCount: 12, defaultSize: 200, symmetry: 9, density: 1.3 },

  // SMOKE & MIST
  { category: 'smoke', archetype: 'smokeCloud', en: 'Ethereal Mist', ar: 'ضباب أثيري', zh: '仙气云雾', frameCount: 12, defaultSize: 190, symmetry: 6, density: 1.0 },
  { category: 'smoke', archetype: 'shockwaveRing', en: 'Vapor Pulse', ar: 'نبضة بخار', zh: '气浪扩散', frameCount: 10, defaultSize: 180, symmetry: 8, density: 0.9 },
  { category: 'smoke', archetype: 'smokeCloud', en: 'Ink Swirl', ar: 'دوامة دخان', zh: '水墨烟岚', frameCount: 12, defaultSize: 210, symmetry: 9, density: 1.4 },

  // HEARTS & ROMANCE
  { category: 'hearts', archetype: 'heartPulse', en: 'Heart Aura', ar: 'نبض قلوب', zh: '心动光晕', frameCount: 10, defaultSize: 165, symmetry: 6, density: 1.0 },
  { category: 'hearts', archetype: 'fireRing', en: 'Love Halo', ar: 'هالة حب متوهجة', zh: '挚爱光环', frameCount: 10, defaultSize: 195, symmetry: 8, density: 1.1 },
  { category: 'hearts', archetype: 'heartPulse', en: 'Cupid Shower', ar: 'وابل قلوب رومانسية', zh: '浪漫心雨', frameCount: 10, defaultSize: 190, symmetry: 10, density: 1.4 },

  // ROYAL VIP
  { category: 'royal', archetype: 'royalRays', en: 'Imperial Sunburst', ar: 'أشعة إمبراطورية', zh: '帝王圣光', frameCount: 12, defaultSize: 215, symmetry: 12, density: 1.0 },
  { category: 'royal', archetype: 'magicCircle', en: 'Sovereign Crest', ar: 'إطار ملكي مضيء', zh: '至尊徽章阵', frameCount: 12, defaultSize: 205, symmetry: 10, density: 1.2 },
  { category: 'royal', archetype: 'royalRays', en: 'VIP Glory Rays', ar: 'أشعة VIP الملكية', zh: '尊享荣耀光芒', frameCount: 12, defaultSize: 230, symmetry: 18, density: 1.3 },

  // COSMIC & GALAXY
  { category: 'cosmic', archetype: 'galaxySwirl', en: 'Spiral Galaxy', ar: 'مجرة حلزونية', zh: '螺旋星系', frameCount: 12, defaultSize: 200, symmetry: 4, density: 1.1 },
  { category: 'cosmic', archetype: 'plasmaOrb', en: 'Pulsar Star', ar: 'نجم نابض', zh: '脉冲星核', frameCount: 10, defaultSize: 170, symmetry: 8, density: 1.2 },
  { category: 'cosmic', archetype: 'galaxySwirl', en: 'Nebula Vortex', ar: 'دوامة سديم كوني', zh: '星云黑洞', frameCount: 12, defaultSize: 220, symmetry: 6, density: 1.4 },

  // NEON & CYBER
  { category: 'neon', archetype: 'cyberScanner', en: 'Cyber HUD Ring', ar: 'رادار سايبر نيون', zh: '赛博扫描环', frameCount: 10, defaultSize: 195, symmetry: 8, density: 1.0 },
  { category: 'neon', archetype: 'thunderRing', en: 'Neon Arc', ar: 'قوس نيون كهربائي', zh: '霓虹电圈', frameCount: 8, defaultSize: 185, symmetry: 8, density: 1.1 },
  { category: 'neon', archetype: 'cyberScanner', en: 'Synthwave Pulse', ar: 'نبض نيون مستقبلي', zh: '未来脉冲环', frameCount: 10, defaultSize: 210, symmetry: 12, density: 1.3 },

  // PETALS & FEATHERS
  { category: 'petals', archetype: 'petalSwirl', en: 'Blossom Breeze', ar: 'نسيم بتلات متطايرة', zh: '花瓣飞舞', frameCount: 12, defaultSize: 195, symmetry: 8, density: 1.0 },
  { category: 'petals', archetype: 'emberBurst', en: 'Pollen Glow', ar: 'غبار نور متوهج', zh: '流萤花尘', frameCount: 10, defaultSize: 180, symmetry: 10, density: 1.1 },
  { category: 'petals', archetype: 'petalSwirl', en: 'Feather Cascade', ar: 'تساقط ريش متلألئ', zh: '羽翼飘散', frameCount: 12, defaultSize: 210, symmetry: 12, density: 1.35 },
];

/**
 * Interleaved catalog (60 distinct shapes × 16 palettes = 960 presets):
 * Palette loop is OUTER and Shape loop is INNER so you ALWAYS see completely different shapes
 * (Falcon, Lion, Dragon, Wolf, Phoenix, Tiger, Crown, Swords, Thunder Eagle, etc.) — ZERO consecutive color clones!
 */
export const VFX_CATALOG: VfxPresetDescriptor[] = (() => {
  const list: VfxPresetDescriptor[] = [];
  let idx = 0;

  for (let pRound = 0; pRound < PALETTES.length; pRound++) {
    for (let tIdx = 0; tIdx < STYLE_TEMPLATES.length; tIdx++) {
      const tpl = STYLE_TEMPLATES[tIdx];
      const baseOffset = tpl.signaturePaletteIndex ?? (tIdx % PALETTES.length);
      const pal = PALETTES[(baseOffset + pRound) % PALETTES.length];
      idx++;
      const isSignature = pRound === 0;
      list.push({
        id: `vfx_${tpl.category}_${tpl.archetype}_${pal.key}_${idx}`,
        name: isSignature ? tpl.en : `${pal.en} ${tpl.en}`,
        nameAr: isSignature ? tpl.ar : `${tpl.ar} · ${pal.ar}`,
        nameZh: isSignature ? tpl.zh : `${pal.zh}·${tpl.zh}`,
        category: tpl.category,
        secondaryCategory: tpl.secondaryCategory,
        archetype: tpl.archetype,
        primaryColor: pal.c1,
        secondaryColor: pal.c2,
        accentColor: pal.c3,
        frameCount: tpl.frameCount,
        defaultSize: tpl.defaultSize,
        symmetry: tpl.symmetry,
        density: tpl.density,
        seed: 7919 * idx + 1337,
      });
    }
  }
  return list;
})();

export function getVfxDisplayName(preset: VfxPresetDescriptor, locale: Locale): string {
  if (locale === 'ar') return preset.nameAr;
  if (locale === 'en') return preset.name;
  return preset.nameZh;
}

export function filterVfxCatalog(
  catalog: VfxPresetDescriptor[],
  category: VfxCategoryId,
  query: string
): VfxPresetDescriptor[] {
  const q = query.trim().toLowerCase();
  return catalog.filter((item) => {
    if (category !== 'all' && item.category !== category && item.secondaryCategory !== category) {
      return false;
    }
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.nameAr.toLowerCase().includes(q) ||
      item.nameZh.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      (item.secondaryCategory?.toLowerCase().includes(q) ?? false) ||
      item.archetype.toLowerCase().includes(q)
    );
  });
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  rot = 0
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.35, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r * 1.15 : r * 0.16;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.85);
  ctx.bezierCurveTo(-s * 1.4, 0, -s * 1.2, -s * 1.1, 0, -s * 0.35);
  ctx.bezierCurveTo(s * 1.2, -s * 1.1, s * 1.4, 0, 0, s * 0.85);
  ctx.fill();
  ctx.restore();
}

/**
 * Renders a single animated frame (phase p in [0, 1)) of any procedural VFX preset onto ctx.
 */
export function renderVfxPresetFrame(
  ctx: CanvasRenderingContext2D,
  preset: VfxPresetDescriptor,
  size: number,
  frameIdx: number
) {
  const p = frameIdx / Math.max(1, preset.frameCount);
  const tau = Math.PI * 2;
  const cx = size / 2;
  const cy = size / 2;
  const rMax = size * 0.44;
  const rng = mulberry32(preset.seed);

  ctx.clearRect(0, 0, size, size);

  if (FIRE_BEAST_SET.has(preset.archetype)) {
    drawFireBeastFrame(ctx, preset.archetype as FireBeastArchetype, size, p, {
      c1: preset.primaryColor,
      c2: preset.secondaryColor,
      c3: preset.accentColor,
      seed: preset.seed,
    });
    return;
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  switch (preset.archetype) {
    case 'flamePlume': {
      const tongues = Math.round(preset.symmetry + 2);
      for (let i = 0; i < tongues; i++) {
        const phase = (p + i / tongues) % 1;
        const spread = (i - (tongues - 1) / 2) * (size * 0.08);
        const wobble = Math.sin(phase * tau + i * 1.7) * (size * 0.06);
        const fx = cx + spread + wobble;
        const fy = size * 0.82 - phase * size * 0.56;
        const h = size * (0.28 + 0.22 * (1 - phase)) * preset.density * 0.8;
        const w = size * (0.14 + 0.08 * (1 - phase));
        const g = ctx.createRadialGradient(fx, fy + h * 0.2, 2, fx, fy, Math.max(w, h));
        g.addColorStop(0, preset.primaryColor);
        g.addColorStop(0.42, preset.secondaryColor);
        g.addColorStop(0.78, `${preset.accentColor}99`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.85;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(fx, fy, w, h, wobble * 0.015, 0, tau);
        ctx.fill();
      }
      // Rising hot sparks
      for (let s = 0; s < 10; s++) {
        const sp = (p + rng()) % 1;
        const sx = cx + (rng() - 0.5) * size * 0.55 + Math.sin(sp * tau * 2 + s) * 8;
        const sy = size * 0.85 - sp * size * 0.78;
        ctx.globalAlpha = Math.sin(sp * Math.PI) * 0.9;
        ctx.fillStyle = preset.primaryColor;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.5 + rng() * 2.5, 0, tau);
        ctx.fill();
      }
      break;
    }

    case 'fireRing': {
      const count = Math.round(preset.symmetry * 1.5);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * tau + p * tau * 0.5;
        const jitter = Math.sin(p * tau * 2 + i * 2.1) * size * 0.03;
        const rad = rMax * 0.74 + jitter;
        const x = cx + Math.cos(a) * rad;
        const y = cy + Math.sin(a) * rad;
        const blobR = size * (0.11 + 0.04 * Math.sin(p * tau + i));
        const g = ctx.createRadialGradient(x, y, 1, x, y, blobR);
        g.addColorStop(0, preset.primaryColor);
        g.addColorStop(0.45, preset.secondaryColor);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.65;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, blobR, 0, tau);
        ctx.fill();
      }
      break;
    }

    case 'emberBurst': {
      const count = Math.round(14 * preset.density);
      for (let i = 0; i < count; i++) {
        const baseA = rng() * tau;
        const lp = (p + rng()) % 1;
        const dist = lp * rMax * (0.65 + rng() * 0.45);
        const x = cx + Math.cos(baseA + lp * 0.5) * dist;
        const y = cy + Math.sin(baseA + lp * 0.5) * dist - lp * size * 0.08;
        const alpha = Math.sin(lp * Math.PI);
        ctx.globalAlpha = alpha * 0.9;
        drawFourPointStar(ctx, x, y, 4 + rng() * 6 * (1 - lp * 0.4), i % 2 === 0 ? preset.secondaryColor : preset.accentColor, lp * 2);
      }
      break;
    }

    case 'lightningBolt': {
      const bolts = Math.max(2, Math.min(5, Math.round(preset.symmetry * 0.7)));
      for (let b = 0; b < bolts; b++) {
        const bRng = mulberry32(preset.seed + frameIdx * 97 + b * 31);
        ctx.beginPath();
        let x = cx + (b - (bolts - 1) / 2) * size * 0.14;
        let y = size * 0.08;
        ctx.moveTo(x, y);
        const segs = 7;
        for (let s = 1; s <= segs; s++) {
          x += (bRng() - 0.5) * size * 0.24;
          y = size * 0.08 + (s / segs) * size * 0.84;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle = preset.accentColor;
        ctx.lineWidth = Math.max(4, size * 0.065);
        ctx.globalAlpha = 0.35;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        ctx.strokeStyle = preset.secondaryColor;
        ctx.lineWidth = Math.max(2.2, size * 0.032);
        ctx.globalAlpha = 0.78;
        ctx.stroke();

        ctx.strokeStyle = preset.primaryColor;
        ctx.lineWidth = Math.max(1.2, size * 0.014);
        ctx.globalAlpha = 0.98;
        ctx.stroke();
      }
      break;
    }

    case 'plasmaOrb': {
      const pulse = 0.86 + Math.sin(p * tau) * 0.14;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rMax * pulse);
      g.addColorStop(0, preset.primaryColor);
      g.addColorStop(0.35, preset.secondaryColor);
      g.addColorStop(0.7, `${preset.accentColor}88`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rMax * pulse, 0, tau);
      ctx.fill();

      // Orbiting electric arcs
      for (let i = 0; i < preset.symmetry; i++) {
        const a = (i / preset.symmetry) * tau + p * tau;
        ctx.strokeStyle = i % 2 === 0 ? preset.primaryColor : preset.secondaryColor;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.arc(cx, cy, rMax * (0.45 + (i % 3) * 0.16), a, a + 0.85);
        ctx.stroke();
      }
      break;
    }

    case 'thunderRing': {
      const segs = 28;
      const bRng = mulberry32(preset.seed + frameIdx * 131);
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * tau + p * tau * 0.25;
        const rad = rMax * 0.78 + (bRng() - 0.5) * size * 0.12;
        const x = cx + Math.cos(a) * rad;
        const y = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = preset.accentColor;
      ctx.lineWidth = 6;
      ctx.globalAlpha = 0.35;
      ctx.stroke();
      ctx.strokeStyle = preset.secondaryColor;
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.85;
      ctx.stroke();
      ctx.strokeStyle = preset.primaryColor;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = 1;
      ctx.stroke();
      break;
    }

    case 'magicCircle': {
      ctx.translate(cx, cy);
      ctx.rotate(p * tau);
      const r1 = rMax * 0.88;
      const r2 = rMax * 0.72;
      ctx.strokeStyle = preset.secondaryColor;
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(0, 0, r1, 0, tau);
      ctx.stroke();

      ctx.strokeStyle = preset.primaryColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, r2, 0, tau);
      ctx.stroke();

      // Inscribed star polygon
      const n = Math.max(5, Math.min(10, preset.symmetry));
      ctx.strokeStyle = preset.primaryColor;
      ctx.lineWidth = 1.5;
      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * tau + (pass * Math.PI) / n;
          const x = Math.cos(a) * r2;
          const y = Math.sin(a) * r2;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Rune ticks around outer ring
      ctx.strokeStyle = preset.accentColor;
      ctx.lineWidth = 2;
      for (let i = 0; i < n * 3; i++) {
        const a = (i / (n * 3)) * tau;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r2, Math.sin(a) * r2);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }
      break;
    }

    case 'arcaneRune': {
      ctx.translate(cx, cy);
      const pulse = 0.9 + Math.sin(p * tau) * 0.1;
      ctx.scale(pulse, pulse);
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rMax);
      g.addColorStop(0, `${preset.primaryColor}cc`);
      g.addColorStop(0.5, `${preset.secondaryColor}44`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rMax, 0, tau);
      ctx.fill();

      ctx.rotate(-p * tau);
      const n = Math.max(4, preset.symmetry);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * tau;
        ctx.save();
        ctx.rotate(a);
        ctx.strokeStyle = i % 2 === 0 ? preset.primaryColor : preset.secondaryColor;
        ctx.lineWidth = 1.8;
        ctx.globalAlpha = 0.85;
        ctx.strokeRect(rMax * 0.42, -rMax * 0.14, rMax * 0.28, rMax * 0.28);
        ctx.restore();
      }
      break;
    }

    case 'starGlint': {
      const pulse = 0.35 + Math.sin(p * Math.PI) * 0.72;
      const rot = p * Math.PI * 0.5;
      drawFourPointStar(ctx, cx, cy, rMax * pulse, preset.secondaryColor, rot);
      if (preset.symmetry >= 6) {
        drawFourPointStar(ctx, cx, cy, rMax * pulse * 0.68, preset.accentColor, rot + Math.PI / 4);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * tau + p * tau * 0.3;
        const d = rMax * 0.55;
        drawFourPointStar(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d, rMax * 0.24 * pulse, preset.primaryColor, -rot);
      }
      break;
    }

    case 'meteorShower': {
      const count = Math.round(preset.symmetry);
      for (let i = 0; i < count; i++) {
        const mp = (p + i / count) % 1;
        const startX = size * (0.15 + rng() * 0.75);
        const startY = size * (0.05 + rng() * 0.35);
        const dx = -size * 0.52 * mp;
        const dy = size * 0.58 * mp;
        const x = startX + dx;
        const y = startY + dy;
        const alpha = Math.sin(mp * Math.PI);
        const grad = ctx.createLinearGradient(x, y, x + size * 0.18, y - size * 0.2);
        grad.addColorStop(0, preset.primaryColor);
        grad.addColorStop(0.5, preset.secondaryColor);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.4;
        ctx.globalAlpha = alpha * 0.9;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + size * 0.18, y - size * 0.2);
        ctx.stroke();
        drawFourPointStar(ctx, x, y, 5.5, preset.secondaryColor, mp * 3);
      }
      break;
    }

    case 'fireworkBurst': {
      const rays = preset.symmetry;
      const expand = Math.pow(p, 0.72);
      const alpha = Math.max(0, 1 - Math.pow(p, 1.8));
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * tau + (i % 2) * 0.12;
        const len = rMax * (0.72 + (i % 3) * 0.12) * expand;
        const ex = cx + Math.cos(a) * len;
        const ey = cy + Math.sin(a) * len + p * p * size * 0.12;
        const sx = cx + Math.cos(a) * len * 0.38;
        const sy = cy + Math.sin(a) * len * 0.38;
        const g = ctx.createLinearGradient(sx, sy, ex, ey);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.7, i % 2 === 0 ? preset.secondaryColor : preset.accentColor);
        g.addColorStop(1, preset.primaryColor);
        ctx.strokeStyle = g;
        ctx.lineWidth = 2.4 * (1 - p * 0.4);
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.fillStyle = preset.primaryColor;
        ctx.beginPath();
        ctx.arc(ex, ey, 2.4, 0, tau);
        ctx.fill();
      }
      break;
    }

    case 'shockwaveRing': {
      const r = rMax * (0.15 + p * 0.85);
      const alpha = Math.sin(p * Math.PI);
      ctx.strokeStyle = preset.accentColor;
      ctx.lineWidth = Math.max(4, size * 0.08 * (1 - p * 0.5));
      ctx.globalAlpha = alpha * 0.45;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, tau);
      ctx.stroke();

      ctx.strokeStyle = preset.primaryColor;
      ctx.lineWidth = Math.max(1.5, size * 0.025);
      ctx.globalAlpha = alpha * 0.95;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, tau);
      ctx.stroke();
      break;
    }

    case 'waterVortex': {
      ctx.translate(cx, cy);
      ctx.rotate(p * tau);
      const arms = Math.max(3, Math.round(preset.symmetry * 0.7));
      for (let arm = 0; arm < arms; arm++) {
        ctx.save();
        ctx.rotate((arm / arms) * tau);
        ctx.beginPath();
        for (let t = 0; t <= 24; t++) {
          const frac = t / 24;
          const a = frac * Math.PI * 1.45;
          const rad = rMax * (0.14 + frac * 0.82);
          const x = Math.cos(a) * rad;
          const y = Math.sin(a) * rad;
          if (t === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = arm % 2 === 0 ? preset.secondaryColor : preset.accentColor;
        ctx.lineWidth = 4.5;
        ctx.globalAlpha = 0.55;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.strokeStyle = preset.primaryColor;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.9;
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'iceCrystal': {
      ctx.translate(cx, cy);
      const pulse = 0.78 + Math.sin(p * tau) * 0.16;
      ctx.rotate(p * Math.PI * 0.33);
      ctx.scale(pulse, pulse);
      const arms = 6;
      for (let i = 0; i < arms; i++) {
        ctx.save();
        ctx.rotate((i / arms) * tau);
        ctx.strokeStyle = preset.primaryColor;
        ctx.lineWidth = 2.4;
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(rMax * 0.9, 0);
        ctx.moveTo(rMax * 0.45, 0);
        ctx.lineTo(rMax * 0.65, -rMax * 0.22);
        ctx.moveTo(rMax * 0.45, 0);
        ctx.lineTo(rMax * 0.65, rMax * 0.22);
        ctx.stroke();
        ctx.restore();
      }
      drawFourPointStar(ctx, 0, 0, rMax * 0.38, preset.secondaryColor, 0);
      break;
    }

    case 'smokeCloud': {
      const puffs = Math.round(preset.symmetry + 4);
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < puffs; i++) {
        const sp = (p + i / puffs) % 1;
        const a = rng() * tau + sp * 1.4;
        const rad = rMax * (0.18 + sp * 0.56);
        const x = cx + Math.cos(a) * rad;
        const y = cy + Math.sin(a) * rad - sp * size * 0.12;
        const pr = size * (0.16 + sp * 0.18);
        const g = ctx.createRadialGradient(x, y, 2, x, y, pr);
        g.addColorStop(0, `${preset.secondaryColor}88`);
        g.addColorStop(0.55, `${preset.accentColor}44`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = Math.sin(sp * Math.PI) * 0.65;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, pr, 0, tau);
        ctx.fill();
      }
      break;
    }

    case 'heartPulse': {
      const count = preset.symmetry;
      for (let i = 0; i < count; i++) {
        const hp = (p + i / count) % 1;
        const a = (i / count) * tau + Math.sin(hp * tau) * 0.3;
        const dist = hp * rMax * 0.85;
        const x = cx + Math.cos(a) * dist;
        const y = cy + Math.sin(a) * dist - hp * size * 0.1;
        ctx.globalAlpha = Math.sin(hp * Math.PI) * 0.92;
        drawHeart(ctx, x, y, 5 + (1 - hp * 0.35) * 7, i % 2 === 0 ? preset.secondaryColor : preset.accentColor);
      }
      const cScale = 0.8 + Math.sin(p * tau) * 0.18;
      ctx.globalAlpha = 0.85;
      drawHeart(ctx, cx, cy, size * 0.11 * cScale, preset.primaryColor);
      break;
    }

    case 'royalRays': {
      ctx.translate(cx, cy);
      ctx.rotate(p * tau * 0.25);
      const count = preset.symmetry;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * tau;
        const pulse = 0.72 + Math.sin(p * tau * 2 + i * 1.3) * 0.28;
        const len = rMax * (i % 2 === 0 ? 1.0 : 0.76) * pulse;
        const g = ctx.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
        g.addColorStop(0, preset.primaryColor);
        g.addColorStop(0.5, `${preset.secondaryColor}88`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.globalAlpha = 0.58;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a - 0.08) * len, Math.sin(a - 0.08) * len);
        ctx.lineTo(Math.cos(a + 0.08) * len, Math.sin(a + 0.08) * len);
        ctx.closePath();
        ctx.fill();
      }
      drawFourPointStar(ctx, 0, 0, rMax * 0.32, preset.secondaryColor, p * tau * 0.5);
      break;
    }

    case 'galaxySwirl': {
      ctx.translate(cx, cy);
      ctx.rotate(p * tau);
      const coreG = ctx.createRadialGradient(0, 0, 1, 0, 0, rMax * 0.55);
      coreG.addColorStop(0, preset.primaryColor);
      coreG.addColorStop(0.45, `${preset.secondaryColor}99`);
      coreG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = coreG;
      ctx.beginPath();
      ctx.arc(0, 0, rMax * 0.55, 0, tau);
      ctx.fill();

      const stars = Math.round(36 * preset.density);
      for (let i = 0; i < stars; i++) {
        const arm = i % preset.symmetry;
        const frac = (i / stars);
        const a = (arm / preset.symmetry) * tau + frac * Math.PI * 2.6;
        const rad = rMax * (0.14 + frac * 0.82);
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad * 0.78;
        ctx.globalAlpha = (1 - frac * 0.5) * 0.9;
        ctx.fillStyle = i % 3 === 0 ? preset.primaryColor : i % 3 === 1 ? preset.secondaryColor : preset.accentColor;
        ctx.beginPath();
        ctx.arc(x, y, 1.4 + (1 - frac) * 2.6, 0, tau);
        ctx.fill();
      }
      break;
    }

    case 'cyberScanner': {
      ctx.translate(cx, cy);
      const rOuter = rMax * 0.88;
      const rInner = rMax * 0.68;
      ctx.strokeStyle = preset.accentColor;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.6;
      ctx.setLineDash([8, 6]);
      ctx.save();
      ctx.rotate(p * tau);
      ctx.beginPath();
      ctx.arc(0, 0, rOuter, 0, tau);
      ctx.stroke();
      ctx.restore();
      ctx.setLineDash([]);

      ctx.save();
      ctx.rotate(-p * tau * 2);
      ctx.strokeStyle = preset.secondaryColor;
      ctx.lineWidth = 3.5;
      ctx.globalAlpha = 0.92;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * tau;
        ctx.beginPath();
        ctx.arc(0, 0, rInner, a, a + 0.65);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    case 'petalSwirl': {
      const count = Math.round(preset.symmetry * 1.4);
      for (let i = 0; i < count; i++) {
        const pp = (p + i / count) % 1;
        const a = (i / count) * tau + pp * tau * 0.7;
        const rad = rMax * (0.28 + 0.58 * Math.sin(pp * Math.PI));
        const x = cx + Math.cos(a) * rad;
        const y = cy + Math.sin(a) * rad;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a + pp * 4);
        ctx.globalAlpha = Math.sin(pp * Math.PI) * 0.9;
        ctx.fillStyle = i % 2 === 0 ? preset.secondaryColor : preset.primaryColor;
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 0.055, size * 0.026, 0, 0, tau);
        ctx.fill();
        ctx.restore();
      }
      break;
    }
  }

  ctx.restore();
}

const thumbCache = new Map<string, string>();
const framesCache = new Map<string, SequenceLibraryItem>();

/**
 * Lazily generates & caches a crisp 88x88 transparent preview thumbnail for a VFX preset.
 */
export function getVfxThumbnail(preset: VfxPresetDescriptor): string {
  const cached = thumbCache.get(preset.id);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const c = document.createElement('canvas');
  c.width = 88;
  c.height = 88;
  const ctx = c.getContext('2d')!;
  renderVfxPresetFrame(ctx, preset, 88, Math.floor(preset.frameCount * 0.35));
  const url = c.toDataURL('image/png');
  thumbCache.set(preset.id, url);
  return url;
}

/**
 * Lazily generates & caches all animated frames of a VFX preset into a SequenceLibraryItem
 * ready for live playback and lightweight SVGA 2.0 export.
 */
export function materializeVfxPreset(
  preset: VfxPresetDescriptor,
  locale: Locale = 'zh'
): SequenceLibraryItem {
  const cached = framesCache.get(preset.id);
  if (cached) {
    return { ...cached, name: getVfxDisplayName(preset, locale) };
  }

  const size = 140;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const previewFrames: string[] = [];

  for (let f = 0; f < preset.frameCount; f++) {
    renderVfxPresetFrame(ctx, preset, size, f);
    previewFrames.push(c.toDataURL('image/png'));
  }

  const item: SequenceLibraryItem = {
    id: preset.id,
    name: getVfxDisplayName(preset, locale),
    nameAr: preset.nameAr,
    category: preset.category,
    frameCount: preset.frameCount,
    previewFrames,
    defaultSize: preset.defaultSize,
  };
  framesCache.set(preset.id, item);
  return item;
}
