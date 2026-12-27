(function () {
  'use strict';

  const STORAGE_KEY = 'gifts_studio_grid_design_v1';

  const DEFAULT_CFG = {
    layout: 'compact-rows',
    aspect: 'auto',
    colsOverride: 0,
    gapPct: 6,
    marginPct: 5,
    scalePct: 100,
    vAlign: 'center',
    cardStyle: 'none', // DEFAULT: pure transparent cutout (no miniature bg box, no border!)
    bgMode: 'auto',
    showLabels: false,
    sortMode: 'custom',
    customOrderIds: [],
  };

  const LAYOUT_OPTIONS = [
    { id: 'compact-rows', ar: 'صفوف متناسقة', en: 'Smart Rows', shortAr: 'صفوف', shortEn: 'Rows', hintAr: 'الأفضل للشارات والأيقونات بدون فراغات' },
    { id: 'auto-grid', ar: 'شبكة متوازنة', en: 'Balanced Grid', shortAr: 'شبكة', shortEn: 'Grid', hintAr: 'توزيع شبكي متساوٍ ومرتب' },
    { id: 'pyramid', ar: 'هرمي / ماسي', en: 'Pyramid', shortAr: 'هرمي', shortEn: 'Pyramid', hintAr: 'صفوف متدرجة فاخرة بالمنتصف' },
    { id: 'featured-top', ar: 'مميز بالأعلى', en: 'Hero + Grid', shortAr: 'مميز', shortEn: 'Hero', hintAr: 'أول عنصر كبير بالأعلى والباقي تحته' },
    { id: 'circle', ar: 'دائرة فاخرة', en: 'Orbit Ring', shortAr: 'دائري', shortEn: 'Ring', hintAr: 'توزيع دائري حول المركز' },
    { id: 'staggered', ar: 'تدرج سينمائي', en: 'Staggered', shortAr: 'متدرج', shortEn: 'Stagger', hintAr: 'صفوف متداخلة بأسلوب عصري' },
    { id: 'vertical', ar: 'عمودي صف واحد', en: 'Vertical Stack', shortAr: 'عمودي', shortEn: 'Stack', hintAr: 'عنصر تحت عنصر (مثالي للجوال)' },
    { id: 'horizontal', ar: 'شريط أفقي', en: 'Horizontal Strip', shortAr: 'أفقي', shortEn: 'Strip', hintAr: 'صف أفقي واحد جنب بعض' },
  ];

  const ASPECT_OPTIONS = [
    { id: 'auto', ar: 'تلقائي', en: 'Auto', w: 0, h: 0 },
    { id: '9:16', ar: '9:16 جوال', en: '9:16 Mobile', w: 720, h: 1280 },
    { id: '16:9', ar: '16:9 عرضي', en: '16:9 Wide', w: 1280, h: 720 },
    { id: '1:1', ar: '1:1 مربع', en: '1:1 Square', w: 1080, h: 1080 },
    { id: '4:5', ar: '4:5 بوست', en: '4:5 Post', w: 1080, h: 1350 },
  ];

  const CARD_STYLE_OPTIONS = [
    { id: 'none', ar: 'شفاف بالكامل (بدون خلفية)', en: 'Pure Transparent' },
    { id: 'glow', ar: 'هالة مضيئة خفيفة', en: 'Soft Glow Halo' },
    { id: 'glass', ar: 'إطار زجاجي ناعم', en: 'Soft Glass' },
    { id: 'dark', ar: 'بطاقة داكنة أنيقة', en: 'Dark Card' },
  ];

  const BG_MODE_OPTIONS = [
    { id: 'auto', ar: 'خلفية البرنامج الحالية', en: 'Current App BG' },
    { id: 'black', ar: 'أسود سينمائي', en: 'Cinema Black' },
    { id: 'night', ar: 'ليلي عميق', en: 'Deep Night' },
    { id: 'royal', ar: 'بنفسجي ملكي', en: 'Royal Violet' },
    { id: 'slate', ar: 'رمادي داكن', en: 'Dark Slate' },
  ];

  let cfg = loadCfg();
  let modalEl = null;
  let previewCv = null;
  let thumbCache = new Map(); // id -> HTMLCanvasElement | HTMLImageElement | null
  let thumbLoading = new Set();
  let dragSrcIdx = -1;
  let quickBarMounted = false;
  let previewRaf = 0;

  function loadCfg() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return { ...DEFAULT_CFG };
      return {
        layout: LAYOUT_OPTIONS.some((x) => x.id === raw.layout) ? raw.layout : DEFAULT_CFG.layout,
        aspect: ASPECT_OPTIONS.some((x) => x.id === raw.aspect) ? raw.aspect : DEFAULT_CFG.aspect,
        colsOverride: Math.max(0, Math.min(6, Math.round(Number(raw.colsOverride) || 0))),
        gapPct: Math.max(0, Math.min(30, Math.round(Number(raw.gapPct ?? DEFAULT_CFG.gapPct)))),
        marginPct: Math.max(0, Math.min(18, Math.round(Number(raw.marginPct ?? DEFAULT_CFG.marginPct)))),
        scalePct: Math.max(60, Math.min(135, Math.round(Number(raw.scalePct ?? DEFAULT_CFG.scalePct)))),
        vAlign: raw.vAlign === 'top' || raw.vAlign === 'bottom' ? raw.vAlign : 'center',
        cardStyle: CARD_STYLE_OPTIONS.some((x) => x.id === raw.cardStyle) ? raw.cardStyle : 'none',
        bgMode: BG_MODE_OPTIONS.some((x) => x.id === raw.bgMode) ? raw.bgMode : 'auto',
        showLabels: Boolean(raw.showLabels),
        sortMode: ['custom', 'original', 'name-asc', 'name-desc', 'widest', 'reverse'].includes(raw.sortMode)
          ? raw.sortMode
          : 'custom',
        customOrderIds: Array.isArray(raw.customOrderIds) ? raw.customOrderIds.map(String) : [],
      };
    } catch {
      return { ...DEFAULT_CFG };
    }
  }

  function saveCfg() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    } catch {}
    syncQuickBarActive();
  }

  function getBridge() {
    return window.__GIFTS_GRID_BRIDGE__ || window.__GIFTS_SHOWCASE_BRIDGE__ || null;
  }

  function isEn() {
    try {
      return (getBridge()?.getLanguage?.() || 'ar') === 'en';
    } catch {
      return false;
    }
  }

  function L(ar, en) {
    return isEn() ? en : ar;
  }

  function getRawItem(entry) {
    return entry && entry.it ? entry.it : entry;
  }

  function getItemId(entry) {
    const it = getRawItem(entry);
    return it && it.id != null ? String(it.id) : '';
  }

  function getItemName(entry) {
    const it = getRawItem(entry);
    const n = (it && (it.name || (it.file && it.file.name))) || 'Item';
    return String(n).replace(/\.[^.]+$/, '');
  }

  function getItemDims(entry) {
    const it = getRawItem(entry);
    const w = Math.max(1, Number(it && it.w) || 512);
    const h = Math.max(1, Number(it && it.h) || 512);
    return { w, h, ar: Math.max(0.32, Math.min(5.2, w / h)) };
  }

  function orderItems(list) {
    if (!Array.isArray(list) || list.length <= 1) return list ? list.slice() : [];
    const copy = list.slice();
    if (cfg.sortMode === 'original') return copy;
    if (cfg.sortMode === 'reverse') return copy.reverse();
    if (cfg.sortMode === 'name-asc') {
      return copy.sort((a, b) => getItemName(a).localeCompare(getItemName(b), undefined, { numeric: true, sensitivity: 'base' }));
    }
    if (cfg.sortMode === 'name-desc') {
      return copy.sort((a, b) => getItemName(b).localeCompare(getItemName(a), undefined, { numeric: true, sensitivity: 'base' }));
    }
    if (cfg.sortMode === 'widest') {
      return copy.sort((a, b) => getItemDims(b).ar - getItemDims(a).ar);
    }
    // custom order via customOrderIds
    if (!cfg.customOrderIds || cfg.customOrderIds.length === 0) return copy;
    const rank = new Map();
    cfg.customOrderIds.forEach((id, idx) => rank.set(String(id), idx));
    return copy
      .map((entry, idx) => ({ entry, idx, r: rank.has(getItemId(entry)) ? rank.get(getItemId(entry)) : 100000 + idx }))
      .sort((a, b) => a.r - b.r)
      .map((x) => x.entry);
  }

  function pickPyramidRows(n) {
    if (n <= 1) return [n];
    if (n === 2) return [2];
    if (n === 3) return [1, 2];
    if (n === 4) return [1, 2, 1];
    if (n === 5) return [2, 3];
    if (n === 6) return [1, 2, 3];
    if (n === 7) return [2, 3, 2];
    if (n === 8) return [2, 3, 3];
    if (n === 9) return [2, 3, 4];
    if (n === 10) return [1, 2, 3, 4];
    if (n === 11) return [2, 3, 4, 2];
    if (n === 12) return [2, 3, 4, 3];
    // Balanced pyramid for larger counts
    const counts = [];
    let rem = n;
    let w = 2;
    while (rem > 0) {
      if (rem <= w + 1) {
        counts.push(rem);
        break;
      }
      counts.push(w);
      rem -= w;
      if (counts.length < 4) w++;
    }
    return counts;
  }

  function resolveCanvasDims(itemCount, baseHeight, firstW, firstH, forceW, forceH, mobileEnabled) {
    const safeH = Math.max(360, Math.min(2160, Math.round((Number(baseHeight) || 720) / 2) * 2));
    const scaleUp = safeH >= 1080 ? 1.5 : 1;

    if (cfg.aspect === '9:16') {
      const W = Math.round((720 * scaleUp) / 2) * 2;
      const H = Math.round((1280 * scaleUp) / 2) * 2;
      return { W: Math.min(1080, W), H: Math.min(1920, H) };
    }
    if (cfg.aspect === '16:9') {
      const W = Math.round((1280 * scaleUp) / 2) * 2;
      const H = Math.round((720 * scaleUp) / 2) * 2;
      return { W: Math.min(1920, W), H: Math.min(1080, H) };
    }
    if (cfg.aspect === '1:1') {
      const S = safeH >= 1080 ? 1080 : 960;
      return { W: S, H: S };
    }
    if (cfg.aspect === '4:5') {
      const W = safeH >= 1080 ? 1080 : 864;
      const H = safeH >= 1080 ? 1350 : 1080;
      return { W, H };
    }
    if (mobileEnabled && forceW > 0 && forceH > 0) {
      return {
        W: Math.max(360, Math.round(forceW / 2) * 2),
        H: Math.max(640, Math.round(forceH / 2) * 2),
      };
    }
    if (itemCount === 1) {
      const ar = firstW > 0 && firstH > 0 ? firstW / firstH : 1;
      return {
        W: Math.max(120, Math.min(1920, Math.round((safeH * ar) / 2) * 2)),
        H: safeH,
      };
    }
    if (cfg.layout === 'vertical') {
      return { W: safeH >= 1080 ? 1080 : 720, H: safeH >= 1080 ? 1920 : 1280 };
    }
    if (cfg.layout === 'horizontal') {
      return { W: safeH >= 1080 ? 1920 : 1280, H: Math.max(360, safeH >= 1080 ? 720 : 540) };
    }
    return { W: safeH >= 1080 ? 1920 : 1280, H: safeH >= 1080 ? 1080 : 720 };
  }

  function buildRowCounts(count, cols) {
    const counts = [];
    let rem = count;
    while (rem > 0) {
      const take = Math.min(cols, rem);
      counts.push(take);
      rem -= take;
    }
    return counts;
  }

  function packRows(itemsMeta, rowCounts, boxX, boxY, boxW, boxH, gapX, gapY, vAlign, useItemAspect, staggerOffset) {
    const rows = [];
    let cursor = 0;
    for (let r = 0; r < rowCounts.length; r++) {
      const c = rowCounts[r];
      if (c <= 0 || cursor >= itemsMeta.length) break;
      rows.push(itemsMeta.slice(cursor, cursor + c));
      cursor += c;
    }
    if (rows.length === 0) return [];

    const maxCols = Math.max(...rows.map((r) => r.length), 1);
    const staggerPad = staggerOffset ? 0.28 : 0;
    const effCols = staggerOffset && rows.length > 1 ? maxCols + staggerPad : maxCols;
    const cellW = (boxW - gapX * Math.max(0, maxCols - 1)) / Math.max(1, effCols);

    let rowHeights;
    if (useItemAspect) {
      rowHeights = rows.map((row) => {
        const avgAr = row.reduce((acc, m) => acc + m.ar, 0) / row.length;
        const minAr = Math.min(...row.map((m) => m.ar));
        const targetAr = avgAr * 0.72 + minAr * 0.28;
        return Math.max(24, cellW / Math.max(0.45, Math.min(4.6, targetAr)));
      });
    } else {
      const eqH = (boxH - gapY * Math.max(0, rows.length - 1)) / rows.length;
      rowHeights = rows.map(() => Math.max(24, eqH));
    }

    const totalGapsY = gapY * Math.max(0, rows.length - 1);
    const rawTotalH = rowHeights.reduce((a, b) => a + b, 0) + totalGapsY;
    let scale = 1;
    if (rawTotalH > boxH && rawTotalH > 0) {
      scale = (boxH - totalGapsY) / Math.max(1, rowHeights.reduce((a, b) => a + b, 0));
      scale = Math.max(0.25, Math.min(1, scale));
    }

    const finalHeights = rowHeights.map((h) => h * scale);
    const usedCellW = useItemAspect ? Math.min(cellW, cellW * Math.max(0.68, scale)) : cellW;
    const totalH = finalHeights.reduce((a, b) => a + b, 0) + totalGapsY;

    let startY = boxY;
    if (vAlign === 'center') startY = boxY + (boxH - totalH) / 2;
    else if (vAlign === 'bottom') startY = boxY + (boxH - totalH);

    const cells = [];
    let y = startY;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const rh = finalHeights[r];
      const rowContentW = row.length * usedCellW + Math.max(0, row.length - 1) * gapX;
      let startX = boxX + (boxW - rowContentW) / 2;
      if (staggerOffset && rows.length > 1) {
        const shift = usedCellW * 0.14 * (r % 2 === 0 ? -1 : 1);
        startX = Math.max(boxX, Math.min(boxX + boxW - rowContentW, startX + shift));
      }
      for (let c = 0; c < row.length; c++) {
        const meta = row[c];
        cells.push({
          index: meta.index,
          row: r,
          col: c,
          x: Math.round(startX + c * (usedCellW + gapX)),
          y: Math.round(y),
          width: Math.max(16, Math.round(usedCellW)),
          height: Math.max(16, Math.round(rh)),
        });
      }
      y += rh + gapY;
    }
    return cells;
  }

  function pickBestCols(itemsMeta, boxW, boxH, gapX, gapY) {
    const n = itemsMeta.length;
    if (n <= 1) return 1;
    if (cfg.colsOverride > 0) return Math.max(1, Math.min(n, cfg.colsOverride));
    const maxTry = Math.min(n, 8);
    let bestCols = Math.min(n, Math.max(1, Math.round(Math.sqrt(n))));
    let bestScore = -1;

    for (let cols = 1; cols <= maxTry; cols++) {
      const counts = buildRowCounts(n, cols);
      const rows = counts.length;
      const cellW = (boxW - gapX * (cols - 1)) / cols;
      if (cellW < 36) continue;
      const rowHeights = [];
      let cursor = 0;
      for (let r = 0; r < rows; r++) {
        const slice = itemsMeta.slice(cursor, cursor + counts[r]);
        cursor += counts[r];
        const avgAr = slice.reduce((a, m) => a + m.ar, 0) / Math.max(1, slice.length);
        rowHeights.push(cellW / Math.max(0.45, Math.min(4.6, avgAr)));
      }
      const totalH = rowHeights.reduce((a, b) => a + b, 0) + gapY * (rows - 1);
      const k = totalH > boxH ? (boxH - gapY * (rows - 1)) / Math.max(1, rowHeights.reduce((a, b) => a + b, 0)) : 1;
      let area = 0;
      cursor = 0;
      for (let r = 0; r < rows; r++) {
        const rh = rowHeights[r] * Math.min(1, k);
        const rw = cellW * Math.min(1, k);
        for (let c = 0; c < counts[r]; c++) {
          const ar = itemsMeta[cursor++].ar;
          const dw = Math.min(rw, rh * ar);
          const dh = dw / ar;
          area += dw * dh;
        }
      }
      // Subtle bonus for full last row balance
      const lastFill = counts[rows - 1] / cols;
      const balanceBonus = 0.94 + lastFill * 0.08;
      const score = area * balanceBonus;
      if (score > bestScore) {
        bestScore = score;
        bestCols = cols;
      }
    }
    return bestCols;
  }

  function computeLayout(itemCount, baseHeight, firstW, firstH, forceW, forceH, itemsForLayout, previewDims) {
    const count = Math.max(1, Math.round(itemCount || (itemsForLayout ? itemsForLayout.length : 1)));
    const bridge = getBridge();
    const mobEnabled = Boolean(bridge?.getMainBgState?.()?.mobOn);

    const dims = previewDims
      ? { W: Math.max(64, Math.round(previewDims.W / 2) * 2), H: Math.max(64, Math.round(previewDims.H / 2) * 2) }
      : resolveCanvasDims(count, baseHeight, firstW, firstH, forceW, forceH, mobEnabled);

    const W = dims.W;
    const H = dims.H;

    const itemsMeta = [];
    for (let i = 0; i < count; i++) {
      const entry = itemsForLayout && itemsForLayout[i];
      if (entry) {
        const d = getItemDims(entry);
        itemsMeta.push({ index: i, w: d.w, h: d.h, ar: d.ar });
      } else {
        const ar = firstW > 0 && firstH > 0 ? Math.max(0.32, Math.min(5.2, firstW / firstH)) : 1;
        itemsMeta.push({ index: i, w: firstW || 512, h: firstH || 512, ar });
      }
    }

    const marginPx = Math.round(Math.min(W, H) * (cfg.marginPct / 100));
    const gapPx = Math.round(Math.min(W, H) * (cfg.gapPct / 100) * 0.45);
    const labelExtra = cfg.showLabels ? Math.round(Math.min(W, H) * 0.032) : 0;
    const boxX = marginPx;
    const boxY = marginPx;
    const boxW = Math.max(64, W - marginPx * 2);
    const boxH = Math.max(64, H - marginPx * 2 - labelExtra);

    let cells = [];
    let cols = 1;
    let rows = 1;

    if (count === 1) {
      cols = 1;
      rows = 1;
      cells = [{ index: 0, row: 0, col: 0, x: boxX, y: boxY, width: boxW, height: boxH }];
    } else if (cfg.layout === 'vertical') {
      cols = 1;
      rows = count;
      cells = packRows(itemsMeta, buildRowCounts(count, 1), boxX, boxY, boxW, boxH, gapPx, gapPx, cfg.vAlign, true, false);
    } else if (cfg.layout === 'horizontal') {
      cols = count;
      rows = 1;
      cells = packRows(itemsMeta, [count], boxX, boxY, boxW, boxH, gapPx, gapPx, cfg.vAlign, true, false);
    } else if (cfg.layout === 'pyramid') {
      const counts = pickPyramidRows(count);
      cols = Math.max(...counts);
      rows = counts.length;
      cells = packRows(itemsMeta, counts, boxX, boxY, boxW, boxH, gapPx, gapPx, cfg.vAlign, true, false);
    } else if (cfg.layout === 'staggered') {
      cols = pickBestCols(itemsMeta, boxW, boxH, gapPx, gapPx);
      const counts = buildRowCounts(count, Math.max(2, cols));
      rows = counts.length;
      cells = packRows(itemsMeta, counts, boxX, boxY, boxW, boxH, gapPx, gapPx, cfg.vAlign, true, true);
    } else if (cfg.layout === 'featured-top' && count >= 2) {
      const heroH = Math.round(boxH * 0.42);
      const restY = boxY + heroH + gapPx;
      const restH = Math.max(40, boxH - heroH - gapPx);
      const heroCell = { index: 0, row: 0, col: 0, x: boxX, y: boxY, width: boxW, height: heroH };
      const restMeta = itemsMeta.slice(1);
      const restCols = pickBestCols(restMeta, boxW, restH, gapPx, gapPx);
      const restCounts = buildRowCounts(restMeta.length, restCols);
      const restCells = packRows(restMeta, restCounts, boxX, restY, boxW, restH, gapPx, gapPx, 'center', true, false);
      cols = restCols;
      rows = restCounts.length + 1;
      cells = [heroCell, ...restCells];
    } else if (cfg.layout === 'circle' && count >= 3) {
      const cx0 = boxX + boxW / 2;
      const cy0 = boxY + boxH / 2;
      const hasCenter = count >= 5;
      const ringItems = hasCenter ? itemsMeta.slice(1) : itemsMeta;
      const nRing = ringItems.length;
      const ringBase = Math.min(boxW, boxH) * (hasCenter ? 0.34 : 0.32);
      const rx = Math.max(40, boxW * (hasCenter ? 0.36 : 0.34));
      const ry = Math.max(40, boxH * (hasCenter ? 0.35 : 0.33));
      const itemW = Math.max(44, Math.min(boxW * 0.3, (2 * Math.PI * ringBase) / Math.max(3, nRing) * 0.88));
      const itemH = Math.max(44, itemW / Math.max(0.75, Math.min(2.6, ringItems.reduce((a, m) => a + m.ar, 0) / nRing)));

      if (hasCenter) {
        const cw = Math.round(Math.min(boxW * 0.42, ringBase * 1.15));
        const ch = Math.round(Math.min(boxH * 0.38, cw / Math.max(0.65, Math.min(2.8, itemsMeta[0].ar))));
        cells.push({
          index: 0,
          row: 0,
          col: 0,
          x: Math.round(cx0 - cw / 2),
          y: Math.round(cy0 - ch / 2),
          width: cw,
          height: ch,
        });
      }
      for (let i = 0; i < nRing; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI * 2) / nRing;
        const px = cx0 + Math.cos(angle) * rx;
        const py = cy0 + Math.sin(angle) * ry;
        const m = ringItems[i];
        cells.push({
          index: m.index,
          row: 1,
          col: i,
          x: Math.round(Math.max(boxX, Math.min(boxX + boxW - itemW, px - itemW / 2))),
          y: Math.round(Math.max(boxY, Math.min(boxY + boxH - itemH, py - itemH / 2))),
          width: Math.round(itemW),
          height: Math.round(itemH),
        });
      }
      cols = nRing;
      rows = hasCenter ? 2 : 1;
    } else if (cfg.layout === 'auto-grid') {
      cols = pickBestCols(itemsMeta, boxW, boxH, gapPx, gapPx);
      const counts = buildRowCounts(count, cols);
      rows = counts.length;
      cells = packRows(itemsMeta, counts, boxX, boxY, boxW, boxH, gapPx, gapPx, cfg.vAlign, false, false);
    } else {
      // default: compact-rows
      cols = pickBestCols(itemsMeta, boxW, boxH, gapPx, gapPx);
      const counts = buildRowCounts(count, cols);
      rows = counts.length;
      cells = packRows(itemsMeta, counts, boxX, boxY, boxW, boxH, gapPx, gapPx, cfg.vAlign, true, false);
    }

    return { canvasWidth: W, canvasHeight: H, cols, rows, cells };
  }

  function drawCanvasBg(cx, W, H, fallbackDrawCachedBg) {
    if (cfg.bgMode === 'auto') {
      const bgState = getBridge()?.getMainBgState?.();
      if (bgState && bgState.mode === 'img' && bgState.img && bgState.img.naturalWidth > 0) {
        cx.save();
        cx.fillStyle = bgState.c1 || '#09090d';
        cx.fillRect(0, 0, W, H);
        const iw = bgState.img.naturalWidth || bgState.img.width || 0;
        const ih = bgState.img.naturalHeight || bgState.img.height || 0;
        if (iw > 0 && ih > 0) {
          cx.imageSmoothingEnabled = true;
          cx.imageSmoothingQuality = 'high';
          if (bgState.fit === 'fill') {
            cx.drawImage(bgState.img, 0, 0, W, H);
          } else {
            const k = (bgState.fit === 'contain' ? Math.min : Math.max)(W / iw, H / ih);
            const bw = iw * k;
            const bh = ih * k;
            cx.drawImage(bgState.img, (W - bw) / 2, (H - bh) / 2, bw, bh);
          }
        }
        cx.restore();
        return;
      }
      if (typeof fallbackDrawCachedBg === 'function') {
        fallbackDrawCachedBg(cx, W, H);
        return;
      }
      if (getBridge()?.drawMainBgInRect) {
        getBridge().drawMainBgInRect(cx, 0, 0, W, H);
        return;
      }
    }
    if (cfg.bgMode === 'black') {
      const g = cx.createRadialGradient(W * 0.5, H * 0.35, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.85);
      g.addColorStop(0, '#16171f');
      g.addColorStop(0.65, '#09090d');
      g.addColorStop(1, '#040406');
      cx.fillStyle = g;
      cx.fillRect(0, 0, W, H);
      return;
    }
    if (cfg.bgMode === 'night') {
      const g = cx.createRadialGradient(W * 0.5, H * 0.25, 0, W * 0.5, H * 0.4, Math.max(W, H) * 0.88);
      g.addColorStop(0, '#1e2952');
      g.addColorStop(0.55, '#0c1226');
      g.addColorStop(1, '#050812');
      cx.fillStyle = g;
      cx.fillRect(0, 0, W, H);
      return;
    }
    if (cfg.bgMode === 'royal') {
      const g = cx.createRadialGradient(W * 0.5, H * 0.22, 0, W * 0.5, H * 0.36, Math.max(W, H) * 0.88);
      g.addColorStop(0, '#4c1d95');
      g.addColorStop(0.52, '#1e1640');
      g.addColorStop(1, '#080712');
      cx.fillStyle = g;
      cx.fillRect(0, 0, W, H);
      return;
    }
    // slate
    const g = cx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#181c28');
    g.addColorStop(1, '#0d1018');
    cx.fillStyle = g;
    cx.fillRect(0, 0, W, H);
  }

  function roundPath(cx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    cx.beginPath();
    if (typeof cx.roundRect === 'function') {
      cx.roundRect(x, y, w, h, rad);
    } else {
      cx.moveTo(x + rad, y);
      cx.arcTo(x + w, y, x + w, y + h, rad);
      cx.arcTo(x + w, y + h, x, y + h, rad);
      cx.arcTo(x, y + h, x, y, rad);
      cx.arcTo(x, y, x + w, y, rad);
      cx.closePath();
    }
  }

  function drawCell(cx, s, rx, ry, rw, rh, it) {
    if (rw <= 4 || rh <= 4) return null;
    try {
      const sw = (s && (s.videoWidth || s.displayWidth || s.naturalWidth || s.width)) || (it && it.w) || 512;
      const sh = (s && (s.videoHeight || s.displayHeight || s.naturalHeight || s.height)) || (it && it.h) || 512;
      if (!sw || !sh) return null;

      const labelReserve = cfg.showLabels ? Math.max(14, Math.min(28, Math.round(rh * 0.22))) : 0;
      const availH = Math.max(8, rh - labelReserve);
      const scaleMul = Math.max(0.6, Math.min(1.35, cfg.scalePct / 100));
      const baseK = Math.min(rw / sw, availH / sh);
      const k = baseK * Math.min(scaleMul, 1.0 + (scaleMul - 1) * 0.72);
      const drawW = Math.max(4, Math.round(sw * k));
      const drawH = Math.max(4, Math.round(sh * k));
      const drawX = Math.round(rx + (rw - drawW) / 2);
      const drawY = Math.round(ry + (availH - drawH) / 2);

      // Optional user-chosen backing (DEFAULT 'none' = PURE TRANSPARENT CUTOUT!)
      if (cfg.cardStyle === 'glow') {
        cx.save();
        const gr = cx.createRadialGradient(
          drawX + drawW / 2,
          drawY + drawH / 2,
          Math.min(drawW, drawH) * 0.08,
          drawX + drawW / 2,
          drawY + drawH / 2,
          Math.max(drawW, drawH) * 0.56
        );
        gr.addColorStop(0, 'rgba(139, 92, 246, 0.28)');
        gr.addColorStop(0.55, 'rgba(124, 92, 255, 0.09)');
        gr.addColorStop(1, 'rgba(124, 92, 255, 0)');
        cx.fillStyle = gr;
        cx.beginPath();
        cx.ellipse(drawX + drawW / 2, drawY + drawH / 2, drawW * 0.58, drawH * 0.65, 0, 0, Math.PI * 2);
        cx.fill();
        cx.restore();
      } else if (cfg.cardStyle === 'glass' || cfg.cardStyle === 'dark') {
        const padX = Math.max(6, Math.round(drawW * 0.04));
        const padY = Math.max(5, Math.round(drawH * 0.06));
        const cardX = drawX - padX;
        const cardY = drawY - padY;
        const cardW = drawW + padX * 2;
        const cardH = drawH + padY * 2;
        const radius = Math.max(8, Math.round(Math.min(cardW, cardH) * 0.14));
        cx.save();
        roundPath(cx, cardX, cardY, cardW, cardH, radius);
        cx.fillStyle = cfg.cardStyle === 'glass' ? 'rgba(255, 255, 255, 0.07)' : 'rgba(9, 11, 20, 0.62)';
        cx.fill();
        cx.strokeStyle = cfg.cardStyle === 'glass' ? 'rgba(255, 255, 255, 0.18)' : 'rgba(148, 163, 184, 0.24)';
        cx.lineWidth = Math.max(1, Math.round(Math.min(cardW, cardH) * 0.01));
        cx.stroke();
        cx.restore();
      }

      // Draw pure transparent icon/badge directly on the canvas background!
      if (s) {
        cx.save();
        cx.imageSmoothingEnabled = true;
        cx.imageSmoothingQuality = cx.__fastSmoothing ? 'medium' : 'high';
        cx.drawImage(s, drawX, drawY, drawW, drawH);
        cx.restore();
      }

      // Optional clean label under each icon
      if (cfg.showLabels && it) {
        const name = getItemName(it);
        const fontSize = Math.max(10, Math.min(20, Math.round(Math.min(rw * 0.14, labelReserve * 0.68))));
        cx.save();
        cx.font = `700 ${fontSize}px "Tajawal","Segoe UI",system-ui,sans-serif`;
        cx.textAlign = 'center';
        cx.textBaseline = 'top';
        const labelY = Math.min(ry + rh - fontSize - 2, drawY + drawH + 4);
        cx.shadowColor = 'rgba(0,0,0,0.85)';
        cx.shadowBlur = 6;
        cx.fillStyle = 'rgba(248, 250, 252, 0.94)';
        const maxTextW = Math.max(30, rw - 6);
        let labelTxt = name;
        if (cx.measureText(labelTxt).width > maxTextW) {
          while (labelTxt.length > 3 && cx.measureText(labelTxt + '…').width > maxTextW) {
            labelTxt = labelTxt.slice(0, -1);
          }
          labelTxt += '…';
        }
        cx.fillText(labelTxt, rx + rw / 2, labelY);
        cx.restore();
      }

      return { x: drawX, y: drawY, w: drawW, h: drawH };
    } catch {
      return null;
    }
  }

  function grabDomThumb(it) {
    if (!it || !it.id) return null;
    const id = String(it.id);
    if (thumbCache.has(id)) return thumbCache.get(id);
    const card = document.querySelector(`.card[data-id="${id}"]`);
    if (card) {
      const cv = card.querySelector('.pv canvas');
      if (cv && cv.width > 0 && cv.height > 0) {
        try {
          const snap = document.createElement('canvas');
          const k = Math.min(1, 260 / Math.max(cv.width, cv.height));
          snap.width = Math.max(2, Math.round(cv.width * k));
          snap.height = Math.max(2, Math.round(cv.height * k));
          snap.getContext('2d').drawImage(cv, 0, 0, snap.width, snap.height);
          thumbCache.set(id, snap);
          return snap;
        } catch {}
      }
      const im = card.querySelector('.pv img');
      if (im && im.complete && im.naturalWidth > 0) {
        thumbCache.set(id, im);
        return im;
      }
    }
    return null;
  }

  async function ensureAsyncThumb(it) {
    if (!it || !it.id) return;
    const id = String(it.id);
    if (thumbCache.has(id) || thumbLoading.has(id)) return;
    const bridge = getBridge();
    if (!bridge || !bridge.mkPlayer) return;
    thumbLoading.add(id);
    try {
      if (bridge.ensureItemMediaReady) await bridge.ensureItemMediaReady(it);
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:240px;height:240px;pointer-events:none;opacity:0';
      document.body.appendChild(host);
      const P = await bridge.mkPlayer(it, host, { loop: false, hiRes: false, manual: true, targetW: 240, targetH: 240, fastScale: true });
      if (P.waitReady) await P.waitReady();
      if (P.pause) P.pause();
      if (P.stepTo) await P.stepTo(Math.min((Number(it.dur) || 1) * 0.45, 0.75));
      if (P.syncNow) P.syncNow();
      const src = P.src && P.src();
      if (src) {
        const sw = src.videoWidth || src.naturalWidth || src.width || it.w || 128;
        const sh = src.videoHeight || src.naturalHeight || src.height || it.h || 128;
        const snap = document.createElement('canvas');
        const k = Math.min(1, 260 / Math.max(sw, sh));
        snap.width = Math.max(2, Math.round(sw * k));
        snap.height = Math.max(2, Math.round(sh * k));
        snap.getContext('2d').drawImage(src, 0, 0, snap.width, snap.height);
        thumbCache.set(id, snap);
      }
      try { P.destroy && P.destroy(); } catch {}
      try { host.remove(); } catch {}
      schedulePreview();
    } catch {
      thumbCache.set(id, null);
    } finally {
      thumbLoading.delete(id);
    }
  }

  function getActiveItems() {
    const bridge = getBridge();
    const all = bridge?.getItems?.() || [];
    const sel = all.filter((x) => x && x.sel);
    const list = sel.length > 1 ? sel : all;
    return orderItems(list);
  }

  function schedulePreview() {
    if (!previewCv || !modalEl || !modalEl.classList.contains('open')) return;
    if (previewRaf) return;
    previewRaf = requestAnimationFrame(() => {
      previewRaf = 0;
      renderLivePreview();
    });
  }

  function renderLivePreview() {
    if (!previewCv) return;
    const ordered = getActiveItems();
    const count = Math.max(1, ordered.length);
    const first = ordered[0];
    const dims = resolveCanvasDims(
      count,
      720,
      first?.w || 512,
      first?.h || 512,
      getBridge()?.getMainBgState?.()?.mobOn ? 720 : 1280,
      getBridge()?.getMainBgState?.()?.mobOn ? 1280 : 720,
      Boolean(getBridge()?.getMainBgState?.()?.mobOn)
    );
    const maxW = 460;
    const maxH = 380;
    const fitK = Math.min(maxW / dims.W, maxH / dims.H);
    const pw = Math.max(160, Math.round(dims.W * fitK));
    const ph = Math.max(160, Math.round(dims.H * fitK));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    previewCv.width = Math.round(pw * dpr);
    previewCv.height = Math.round(ph * dpr);
    previewCv.style.width = pw + 'px';
    previewCv.style.height = ph + 'px';

    const cx = previewCv.getContext('2d');
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, pw, ph);

    drawCanvasBg(cx, pw, ph);

    if (ordered.length === 0) {
      cx.fillStyle = 'rgba(203, 213, 225, 0.72)';
      cx.font = '600 13px "Tajawal","Segoe UI",system-ui,sans-serif';
      cx.textAlign = 'center';
      cx.textBaseline = 'middle';
      cx.fillText(L('ارفع هدايا أو شارات لعرض المعاينة الحية', 'Upload gifts or badges to preview layout'), pw / 2, ph / 2);
      return;
    }

    const layout = computeLayout(count, ph, first?.w, first?.h, pw, ph, ordered, { W: pw, H: ph });
    for (const cell of layout.cells) {
      const it = ordered[cell.index];
      if (!it) continue;
      const thumb = grabDomThumb(it);
      if (thumb) {
        drawCell(cx, thumb, cell.x, cell.y, cell.width, cell.height, it);
      } else {
        // Trigger lazy decode of real transparent frame
        void ensureAsyncThumb(it);
        cx.save();
        roundPath(cx, cell.x + 2, cell.y + 2, Math.max(4, cell.width - 4), Math.max(4, cell.height - 4), 8);
        cx.fillStyle = 'rgba(124, 92, 255, 0.14)';
        cx.fill();
        cx.fillStyle = 'rgba(226, 232, 240, 0.8)';
        cx.font = '600 10px "Tajawal","Segoe UI",system-ui,sans-serif';
        cx.textAlign = 'center';
        cx.textBaseline = 'middle';
        cx.fillText(getItemName(it).slice(0, 12), cell.x + cell.width / 2, cell.y + cell.height / 2);
        cx.restore();
      }
    }

    const metaEl = modalEl && modalEl.querySelector('#gdMetaText');
    if (metaEl) {
      metaEl.textContent = `${dims.W}×${dims.H} · ${ordered.length} ${L('عنصر', 'items')} · ${
        cfg.cardStyle === 'none' ? L('شفاف بدون خلفية', 'Transparent') : CARD_STYLE_OPTIONS.find((x) => x.id === cfg.cardStyle)?.[isEn() ? 'en' : 'ar']
      }`;
    }
  }

  function layoutSvg(id) {
    const c = '#a78bfa';
    switch (id) {
      case 'compact-rows':
        return `<svg viewBox="0 0 40 28" width="38" height="26"><rect x="2" y="4" width="11" height="8" rx="2" fill="${c}"/><rect x="14.5" y="4" width="11" height="8" rx="2" fill="${c}"/><rect x="27" y="4" width="11" height="8" rx="2" fill="${c}"/><rect x="8" y="16" width="11" height="8" rx="2" fill="${c}" opacity=".82"/><rect x="21" y="16" width="11" height="8" rx="2" fill="${c}" opacity=".82"/></svg>`;
      case 'auto-grid':
        return `<svg viewBox="0 0 40 28" width="38" height="26"><rect x="2" y="2" width="11" height="11" rx="2" fill="${c}"/><rect x="14.5" y="2" width="11" height="11" rx="2" fill="${c}"/><rect x="27" y="2" width="11" height="11" rx="2" fill="${c}"/><rect x="2" y="15" width="11" height="11" rx="2" fill="${c}" opacity=".82"/><rect x="14.5" y="15" width="11" height="11" rx="2" fill="${c}" opacity=".82"/><rect x="27" y="15" width="11" height="11" rx="2" fill="${c}" opacity=".82"/></svg>`;
      case 'pyramid':
        return `<svg viewBox="0 0 40 28" width="38" height="26"><rect x="15" y="2" width="10" height="6" rx="2" fill="${c}"/><rect x="9" y="11" width="10" height="6" rx="2" fill="${c}" opacity=".9"/><rect x="21" y="11" width="10" height="6" rx="2" fill="${c}" opacity=".9"/><rect x="3" y="20" width="10" height="6" rx="2" fill="${c}" opacity=".75"/><rect x="15" y="20" width="10" height="6" rx="2" fill="${c}" opacity=".75"/><rect x="27" y="20" width="10" height="6" rx="2" fill="${c}" opacity=".75"/></svg>`;
      case 'featured-top':
        return `<svg viewBox="0 0 40 28" width="38" height="26"><rect x="6" y="2" width="28" height="12" rx="2.5" fill="${c}"/><rect x="3" y="17" width="10" height="9" rx="2" fill="${c}" opacity=".8"/><rect x="15" y="17" width="10" height="9" rx="2" fill="${c}" opacity=".8"/><rect x="27" y="17" width="10" height="9" rx="2" fill="${c}" opacity=".8"/></svg>`;
      case 'circle':
        return `<svg viewBox="0 0 40 28" width="38" height="26"><circle cx="20" cy="14" r="5" fill="${c}"/><circle cx="20" cy="4" r="3" fill="${c}" opacity=".8"/><circle cx="31" cy="10" r="3" fill="${c}" opacity=".8"/><circle cx="28" cy="22" r="3" fill="${c}" opacity=".8"/><circle cx="12" cy="22" r="3" fill="${c}" opacity=".8"/><circle cx="9" cy="10" r="3" fill="${c}" opacity=".8"/></svg>`;
      case 'staggered':
        return `<svg viewBox="0 0 40 28" width="38" height="26"><rect x="2" y="4" width="10" height="8" rx="2" fill="${c}"/><rect x="14" y="4" width="10" height="8" rx="2" fill="${c}"/><rect x="26" y="4" width="10" height="8" rx="2" fill="${c}"/><rect x="6" y="16" width="10" height="8" rx="2" fill="${c}" opacity=".82"/><rect x="18" y="16" width="10" height="8" rx="2" fill="${c}" opacity=".82"/><rect x="30" y="16" width="8" height="8" rx="2" fill="${c}" opacity=".82"/></svg>`;
      case 'vertical':
        return `<svg viewBox="0 0 40 28" width="38" height="26"><rect x="11" y="2" width="18" height="6.5" rx="2" fill="${c}"/><rect x="11" y="10.75" width="18" height="6.5" rx="2" fill="${c}" opacity=".88"/><rect x="11" y="19.5" width="18" height="6.5" rx="2" fill="${c}" opacity=".76"/></svg>`;
      default:
        return `<svg viewBox="0 0 40 28" width="38" height="26"><rect x="2" y="8" width="10" height="12" rx="2" fill="${c}"/><rect x="15" y="8" width="10" height="12" rx="2" fill="${c}" opacity=".88"/><rect x="28" y="8" width="10" height="12" rx="2" fill="${c}" opacity=".76"/></svg>`;
    }
  }

  function injectStyles() {
    if (document.getElementById('gdStyles')) return;
    const st = document.createElement('style');
    st.id = 'gdStyles';
    st.textContent = `
      .gd-backdrop{position:fixed;inset:0;z-index:220;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(4,6,12,.78);backdrop-filter:blur(8px)}
      .gd-backdrop.open{display:flex}
      .gd-modal{width:min(1040px,96vw);max-height:92vh;background:#101320;border:1px solid rgba(124,92,255,.35);border-radius:16px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,.72);color:#f1f5f9;font-family:"Tajawal","Segoe UI",system-ui,sans-serif}
      .gd-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;background:#151829;border-bottom:1px solid rgba(148,163,184,.16)}
      .gd-title{font-size:16px;font-weight:800;margin:0;color:#fff}
      .gd-sub{font-size:12px;color:#94a3b8;margin-top:2px}
      .gd-close{width:34px;height:34px;border-radius:9px;border:1px solid rgba(148,163,184,.22);background:#1c2035;color:#e2e8f0;font-size:16px;cursor:pointer;display:grid;place-items:center}
      .gd-close:hover{background:#282e4a;color:#fff}
      .gd-body{display:grid;grid-template-columns:1.05fr 1fr;gap:16px;padding:16px 18px;overflow-y:auto;flex:1}
      @media(max-width:860px){.gd-body{grid-template-columns:1fr}}
      .gd-sec{margin-bottom:14px}
      .gd-sec-title{font-size:12.5px;font-weight:800;color:#cbd5e1;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between}
      .gd-layouts{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
      @media(max-width:520px){.gd-layouts{grid-template-columns:repeat(2,1fr)}}
      .gd-lay-btn{border:1px solid rgba(148,163,184,.2);background:#161a2b;color:#cbd5e1;border-radius:10px;padding:8px 6px;display:flex;flex-direction:column;align-items:center;gap:5px;cursor:pointer;transition:all .15s ease;font-size:11.5px;font-weight:700;text-align:center}
      .gd-lay-btn:hover{border-color:rgba(167,139,250,.55);background:#1d2238;color:#fff}
      .gd-lay-btn.act{border-color:#7c5cff;background:rgba(124,92,255,.22);color:#fff;box-shadow:0 0 0 1px rgba(124,92,255,.35) inset}
      .gd-seg{display:flex;flex-wrap:wrap;gap:6px}
      .gd-seg-btn{border:1px solid rgba(148,163,184,.2);background:#161a2b;color:#cbd5e1;border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;transition:all .15s ease}
      .gd-seg-btn:hover{border-color:rgba(167,139,250,.5);color:#fff}
      .gd-seg-btn.act{border-color:#7c5cff;background:rgba(124,92,255,.24);color:#fff}
      .gd-sliders{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      .gd-slider-row{background:#161a2b;border:1px solid rgba(148,163,184,.14);border-radius:10px;padding:8px 10px}
      .gd-slider-lbl{display:flex;justify-content:space-between;font-size:11.5px;color:#cbd5e1;margin-bottom:5px;font-weight:600}
      .gd-slider-row input[type=range]{width:100%;accent-color:#7c5cff;cursor:pointer}
      .gd-pv-wrap{background:#090b12;border:1px solid rgba(148,163,184,.18);border-radius:12px;padding:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:240px}
      .gd-pv-wrap canvas{border-radius:8px;box-shadow:0 8px 28px rgba(0,0,0,.6);max-width:100%;height:auto}
      .gd-meta{font-size:11.5px;color:#94a3b8}
      .gd-sort-bar{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
      .gd-order-list{max-height:210px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;padding-inline-end:4px}
      .gd-order-row{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:9px;background:#161a2b;border:1px solid rgba(148,163,184,.15);cursor:grab;user-select:none}
      .gd-order-row.dragging{opacity:.45;border-color:#7c5cff}
      .gd-order-num{width:22px;text-align:center;font-size:11px;font-weight:800;color:#94a3b8;font-variant-numeric:tabular-nums}
      .gd-order-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:600;color:#e2e8f0}
      .gd-order-dim{font-size:10.5px;color:#64748b;font-variant-numeric:tabular-nums}
      .gd-mv-btn{width:24px;height:24px;border-radius:6px;border:1px solid rgba(148,163,184,.2);background:#1f243b;color:#cbd5e1;cursor:pointer;font-size:11px;display:grid;place-items:center}
      .gd-mv-btn:hover:not(:disabled){background:#2e3557;color:#fff}
      .gd-mv-btn:disabled{opacity:.35;cursor:not-allowed}
      .gd-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 18px;background:#151829;border-top:1px solid rgba(148,163,184,.16);flex-wrap:wrap}
      .gd-btn-save{border:1px solid rgba(148,163,184,.28);background:#1e2338;color:#e2e8f0;border-radius:10px;padding:9px 16px;font-size:13px;font-weight:700;cursor:pointer}
      .gd-btn-save:hover{background:#29304d;color:#fff}
      .gd-btn-export{border:1px solid rgba(167,139,250,.65);background:linear-gradient(135deg,#7c5cff,#4f46e5);color:#fff;border-radius:10px;padding:9px 20px;font-size:13px;font-weight:800;cursor:pointer;box-shadow:0 6px 20px rgba(124,92,255,.38)}
      .gd-btn-export:hover{filter:brightness(1.08)}
      .gd-dd-quick{display:flex;flex-wrap:wrap;gap:4px;padding:4px 8px 6px;border-bottom:1px solid rgba(148,163,184,.14);margin-bottom:2px}
      .gd-dd-chip{border:1px solid rgba(124,92,255,.32);background:rgba(124,92,255,.1);color:#ddd6fe;border-radius:7px;padding:3px 7px;font-size:11px;font-weight:700;cursor:pointer;transition:all .14s ease}
      .gd-dd-chip:hover{background:rgba(124,92,255,.26);color:#fff}
      .gd-dd-chip.act{background:#7c5cff;border-color:#a78bfa;color:#fff}
      .gd-dd-chip.open{background:rgba(16,185,129,.18);border-color:rgba(16,185,129,.45);color:#a7f3d0}
      .gd-dd-chip.open:hover{background:rgba(16,185,129,.3);color:#fff}
      .gd-check{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:#cbd5e1;cursor:pointer}
      .gd-check input{accent-color:#7c5cff;width:15px;height:15px;cursor:pointer}
    `;
    document.head.appendChild(st);
  }

  function renderOrderList() {
    if (!modalEl) return;
    const host = modalEl.querySelector('#gdOrderList');
    if (!host) return;
    const ordered = getActiveItems();
    host.innerHTML = '';
    if (ordered.length === 0) {
      host.innerHTML = `<div style="text-align:center;padding:18px;color:#94a3b8;font-size:12px">${L('لا توجد ملفات مرفوعة بعد', 'No files uploaded yet')}</div>`;
      return;
    }

    ordered.forEach((it, idx) => {
      const row = document.createElement('div');
      row.className = 'gd-order-row';
      row.draggable = true;
      row.dataset.idx = String(idx);

      const num = document.createElement('span');
      num.className = 'gd-order-num';
      num.textContent = String(idx + 1);

      const name = document.createElement('span');
      name.className = 'gd-order-name';
      name.textContent = getItemName(it);

      const dim = document.createElement('span');
      dim.className = 'gd-order-dim';
      dim.textContent = `${it.w || '?'}×${it.h || '?'}`;

      const topBtn = document.createElement('button');
      topBtn.type = 'button';
      topBtn.className = 'gd-mv-btn';
      topBtn.title = L('نقل للأول', 'Move to first');
      topBtn.textContent = '★';
      topBtn.disabled = idx === 0;
      topBtn.onclick = () => moveItem(idx, 0);

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'gd-mv-btn';
      upBtn.title = L('أعلى', 'Move up');
      upBtn.textContent = '↑';
      upBtn.disabled = idx === 0;
      upBtn.onclick = () => moveItem(idx, idx - 1);

      const dnBtn = document.createElement('button');
      dnBtn.type = 'button';
      dnBtn.className = 'gd-mv-btn';
      dnBtn.title = L('أسفل', 'Move down');
      dnBtn.textContent = '↓';
      dnBtn.disabled = idx === ordered.length - 1;
      dnBtn.onclick = () => moveItem(idx, idx + 1);

      row.append(num, name, dim, topBtn, upBtn, dnBtn);

      row.addEventListener('dragstart', () => {
        dragSrcIdx = idx;
        row.classList.add('dragging');
      });
      row.addEventListener('dragend', () => {
        dragSrcIdx = -1;
        row.classList.remove('dragging');
      });
      row.addEventListener('dragover', (e) => e.preventDefault());
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        if (dragSrcIdx >= 0 && dragSrcIdx !== idx) moveItem(dragSrcIdx, idx);
      });

      host.appendChild(row);
    });
  }

  function moveItem(fromIdx, toIdx) {
    const ordered = getActiveItems();
    if (fromIdx < 0 || fromIdx >= ordered.length || toIdx < 0 || toIdx >= ordered.length) return;
    const ids = ordered.map((x) => getItemId(x));
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    cfg.sortMode = 'custom';
    cfg.customOrderIds = ids;
    saveCfg();
    renderOrderList();
    schedulePreview();
  }

  function applyQuickSort(mode) {
    const bridge = getBridge();
    const all = bridge?.getItems?.() || [];
    if (mode === 'shuffle') {
      const ids = getActiveItems().map((x) => getItemId(x));
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      cfg.sortMode = 'custom';
      cfg.customOrderIds = ids;
    } else if (mode === 'original') {
      cfg.sortMode = 'original';
      cfg.customOrderIds = all.map((x) => getItemId(x));
    } else {
      cfg.sortMode = mode;
      cfg.customOrderIds = orderItems(getActiveItems()).map((x) => getItemId(x));
    }
    saveCfg();
    renderOrderList();
    schedulePreview();
  }

  function buildModal() {
    injectStyles();
    if (modalEl) return modalEl;

    const back = document.createElement('div');
    back.id = 'gdBackdrop';
    back.className = 'gd-backdrop';
    back.dir = isEn() ? 'ltr' : 'rtl';
    back.innerHTML = `
      <div class="gd-modal" role="dialog" aria-modal="true" aria-labelledby="gdModalTitle">
        <div class="gd-head">
          <div>
            <h3 class="gd-title" id="gdModalTitle"></h3>
            <div class="gd-sub" id="gdModalSub"></div>
          </div>
          <button type="button" class="gd-close" id="gdCloseBtn" aria-label="Close">✕</button>
        </div>
        <div class="gd-body">
          <div>
            <div class="gd-sec">
              <div class="gd-sec-title"><span id="gdLblLayouts"></span></div>
              <div class="gd-layouts" id="gdLayoutsGrid"></div>
            </div>
            <div class="gd-sec">
              <div class="gd-sec-title"><span id="gdLblAspect"></span></div>
              <div class="gd-seg" id="gdAspectSeg"></div>
            </div>
            <div class="gd-sec">
              <div class="gd-sec-title"><span id="gdLblCardStyle"></span></div>
              <div class="gd-seg" id="gdCardStyleSeg"></div>
            </div>
            <div class="gd-sec">
              <div class="gd-sec-title"><span id="gdLblBgMode"></span></div>
              <div class="gd-seg" id="gdBgModeSeg"></div>
            </div>
            <div class="gd-sec">
              <div class="gd-sec-title"><span id="gdLblCols"></span></div>
              <div class="gd-seg" id="gdColsSeg"></div>
            </div>
            <div class="gd-sliders">
              <div class="gd-slider-row">
                <div class="gd-slider-lbl"><span id="gdLblGap"></span><span id="gdValGap"></span></div>
                <input type="range" id="gdGapRange" min="0" max="30" step="1">
              </div>
              <div class="gd-slider-row">
                <div class="gd-slider-lbl"><span id="gdLblMargin"></span><span id="gdValMargin"></span></div>
                <input type="range" id="gdMarginRange" min="0" max="18" step="1">
              </div>
              <div class="gd-slider-row">
                <div class="gd-slider-lbl"><span id="gdLblScale"></span><span id="gdValScale"></span></div>
                <input type="range" id="gdScaleRange" min="60" max="135" step="5">
              </div>
              <div class="gd-slider-row" style="display:flex;flex-direction:column;justify-content:center;gap:6px">
                <div class="gd-seg" id="gdValignSeg"></div>
                <label class="gd-check"><input type="checkbox" id="gdLabelsChk"><span id="gdLblShowNames"></span></label>
              </div>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:14px">
            <div class="gd-pv-wrap">
              <canvas id="gdPreviewCanvas" width="360" height="360"></canvas>
              <div class="gd-meta" id="gdMetaText"></div>
            </div>
            <div class="gd-sec" style="margin-bottom:0">
              <div class="gd-sec-title"><span id="gdLblOrder"></span></div>
              <div class="gd-sort-bar" id="gdSortBar"></div>
              <div class="gd-order-list" id="gdOrderList"></div>
            </div>
          </div>
        </div>
        <div class="gd-foot">
          <button type="button" class="gd-btn-save" id="gdSaveBtn"></button>
          <button type="button" class="gd-btn-export" id="gdExportBtn"></button>
        </div>
      </div>
    `;

    document.body.appendChild(back);
    modalEl = back;
    previewCv = back.querySelector('#gdPreviewCanvas');

    back.addEventListener('click', (e) => {
      if (e.target === back) close();
    });
    back.querySelector('#gdCloseBtn').onclick = close;
    back.querySelector('#gdSaveBtn').onclick = () => {
      saveCfg();
      const modeSel = document.getElementById('mode');
      if (modeSel && modeSel.value !== 'one') {
        modeSel.value = 'one';
        getBridge()?.syncModeUi?.();
      }
      getBridge()?.toast?.(L('تم حفظ التصميم والترتيب لتصدير الفيديو المجمّع', 'Saved collage layout & order'));
      close();
    };
    back.querySelector('#gdExportBtn').onclick = () => {
      saveCfg();
      close();
      const modeSel = document.getElementById('mode');
      if (modeSel) {
        modeSel.value = 'one';
        getBridge()?.syncModeUi?.();
      }
      const exBtn = document.getElementById('ex');
      if (exBtn && !exBtn.disabled) {
        setTimeout(() => exBtn.click(), 60);
      }
    };

    const gapR = back.querySelector('#gdGapRange');
    gapR.oninput = () => {
      cfg.gapPct = Number(gapR.value);
      back.querySelector('#gdValGap').textContent = cfg.gapPct + '%';
      saveCfg();
      schedulePreview();
    };
    const marginR = back.querySelector('#gdMarginRange');
    marginR.oninput = () => {
      cfg.marginPct = Number(marginR.value);
      back.querySelector('#gdValMargin').textContent = cfg.marginPct + '%';
      saveCfg();
      schedulePreview();
    };
    const scaleR = back.querySelector('#gdScaleRange');
    scaleR.oninput = () => {
      cfg.scalePct = Number(scaleR.value);
      back.querySelector('#gdValScale').textContent = cfg.scalePct + '%';
      saveCfg();
      schedulePreview();
    };
    const lblChk = back.querySelector('#gdLabelsChk');
    lblChk.onchange = () => {
      cfg.showLabels = lblChk.checked;
      saveCfg();
      schedulePreview();
    };

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalEl && modalEl.classList.contains('open')) close();
    });

    return back;
  }

  function hydrateModal() {
    if (!modalEl) return;
    modalEl.dir = isEn() ? 'ltr' : 'rtl';
    modalEl.querySelector('#gdModalTitle').textContent = L('تصميم وترتيب فيديو الهدايا', 'Collage Layout & Order Designer');
    modalEl.querySelector('#gdModalSub').textContent = L(
      'أيقونات شفافة نظيفة بدون خلفية مصغرة · اختر الشكل والترتيب ثم صدّر مباشرة',
      'Pure transparent icons with no background box · Pick design & order then export'
    );
    modalEl.querySelector('#gdLblLayouts').textContent = L('شكل العرض', 'Layout Style');
    modalEl.querySelector('#gdLblAspect').textContent = L('مقاس الفيديو', 'Video Aspect');
    modalEl.querySelector('#gdLblCardStyle').textContent = L('خلفية الأيقونات', 'Icon Backing');
    modalEl.querySelector('#gdLblBgMode').textContent = L('خلفية الفيديو', 'Canvas Background');
    modalEl.querySelector('#gdLblCols').textContent = L('عدد الأعمدة', 'Columns');
    modalEl.querySelector('#gdLblGap').textContent = L('المسافة', 'Spacing');
    modalEl.querySelector('#gdLblMargin').textContent = L('الهامش', 'Margin');
    modalEl.querySelector('#gdLblScale').textContent = L('حجم الأيقونات', 'Icon Size');
    modalEl.querySelector('#gdLblShowNames').textContent = L('إظهار أسماء العناصر', 'Show Labels');
    modalEl.querySelector('#gdLblOrder').textContent = L('ترتيب العناصر (اسحب أو استخدم الأسهم)', 'Item Order (drag or arrows)');
    modalEl.querySelector('#gdSaveBtn').textContent = L('حفظ الإعدادات', 'Save Layout');
    modalEl.querySelector('#gdExportBtn').textContent = L('تصدير الفيديو الآن', 'Export Video Now');

    // Layouts
    const layGrid = modalEl.querySelector('#gdLayoutsGrid');
    layGrid.innerHTML = '';
    LAYOUT_OPTIONS.forEach((opt) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gd-lay-btn' + (cfg.layout === opt.id ? ' act' : '');
      b.title = isEn() ? opt.en : opt.hintAr;
      b.innerHTML = `${layoutSvg(opt.id)}<span>${isEn() ? opt.en : opt.ar}</span>`;
      b.onclick = () => {
        cfg.layout = opt.id;
        saveCfg();
        hydrateModal();
        schedulePreview();
      };
      layGrid.appendChild(b);
    });

    // Aspect
    const aspSeg = modalEl.querySelector('#gdAspectSeg');
    aspSeg.innerHTML = '';
    ASPECT_OPTIONS.forEach((opt) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gd-seg-btn' + (cfg.aspect === opt.id ? ' act' : '');
      b.textContent = isEn() ? opt.en : opt.ar;
      b.onclick = () => {
        cfg.aspect = opt.id;
        saveCfg();
        hydrateModal();
        schedulePreview();
      };
      aspSeg.appendChild(b);
    });

    // Card Style
    const csSeg = modalEl.querySelector('#gdCardStyleSeg');
    csSeg.innerHTML = '';
    CARD_STYLE_OPTIONS.forEach((opt) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gd-seg-btn' + (cfg.cardStyle === opt.id ? ' act' : '');
      b.textContent = isEn() ? opt.en : opt.ar;
      b.onclick = () => {
        cfg.cardStyle = opt.id;
        saveCfg();
        hydrateModal();
        schedulePreview();
      };
      csSeg.appendChild(b);
    });

    // BG Mode
    const bgState = getBridge()?.getMainBgState?.();
    const hasUploadedBg = Boolean(bgState && bgState.mode === 'img' && bgState.img && bgState.img.naturalWidth > 0);
    const bgSeg = modalEl.querySelector('#gdBgModeSeg');
    bgSeg.innerHTML = '';
    BG_MODE_OPTIONS.forEach((opt) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gd-seg-btn' + (cfg.bgMode === opt.id ? ' act' : '');
      if (opt.id === 'auto' && hasUploadedBg) {
        b.textContent = L('🖼️ الخلفية المرفوعة (تلقائي)', '🖼️ Uploaded BG (Auto)');
      } else {
        b.textContent = isEn() ? opt.en : opt.ar;
      }
      b.onclick = () => {
        cfg.bgMode = opt.id;
        saveCfg();
        hydrateModal();
        schedulePreview();
      };
      bgSeg.appendChild(b);
    });
    const upBgBtn = document.createElement('button');
    upBgBtn.type = 'button';
    upBgBtn.className = 'gd-seg-btn';
    upBgBtn.style.borderColor = 'rgba(16,185,129,.45)';
    upBgBtn.style.color = '#a7f3d0';
    upBgBtn.textContent = hasUploadedBg ? L('تغيير صورة الخلفية', 'Change BG Image') : L('رفع صورة خلفية', 'Upload BG Image');
    upBgBtn.onclick = () => {
      const bfi = document.getElementById('bfi');
      if (bfi) bfi.click();
    };
    bgSeg.appendChild(upBgBtn);

    // Cols
    const colSeg = modalEl.querySelector('#gdColsSeg');
    colSeg.innerHTML = '';
    [0, 1, 2, 3, 4, 5, 6].forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gd-seg-btn' + (cfg.colsOverride === c ? ' act' : '');
      b.textContent = c === 0 ? L('تلقائي', 'Auto') : String(c);
      b.onclick = () => {
        cfg.colsOverride = c;
        saveCfg();
        hydrateModal();
        schedulePreview();
      };
      colSeg.appendChild(b);
    });

    // vAlign
    const vaSeg = modalEl.querySelector('#gdValignSeg');
    vaSeg.innerHTML = '';
    [
      { id: 'top', ar: 'أعلى', en: 'Top' },
      { id: 'center', ar: 'وسط', en: 'Center' },
      { id: 'bottom', ar: 'أسفل', en: 'Bottom' },
    ].forEach((v) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gd-seg-btn' + (cfg.vAlign === v.id ? ' act' : '');
      b.style.padding = '3px 7px';
      b.textContent = isEn() ? v.en : v.ar;
      b.onclick = () => {
        cfg.vAlign = v.id;
        saveCfg();
        hydrateModal();
        schedulePreview();
      };
      vaSeg.appendChild(b);
    });

    // Sliders
    modalEl.querySelector('#gdGapRange').value = String(cfg.gapPct);
    modalEl.querySelector('#gdValGap').textContent = cfg.gapPct + '%';
    modalEl.querySelector('#gdMarginRange').value = String(cfg.marginPct);
    modalEl.querySelector('#gdValMargin').textContent = cfg.marginPct + '%';
    modalEl.querySelector('#gdScaleRange').value = String(cfg.scalePct);
    modalEl.querySelector('#gdValScale').textContent = cfg.scalePct + '%';
    modalEl.querySelector('#gdLabelsChk').checked = cfg.showLabels;

    // Sort bar
    const sortBar = modalEl.querySelector('#gdSortBar');
    sortBar.innerHTML = '';
    [
      { id: 'original', ar: 'الأصلي', en: 'Original' },
      { id: 'name-asc', ar: 'أ → ي', en: 'A → Z' },
      { id: 'reverse', ar: 'عكس', en: 'Reverse' },
      { id: 'widest', ar: 'الأعرض أولاً', en: 'Widest' },
      { id: 'shuffle', ar: 'عشوائي', en: 'Shuffle' },
    ].forEach((s) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gd-seg-btn';
      b.style.padding = '4px 8px';
      b.textContent = isEn() ? s.en : s.ar;
      b.onclick = () => applyQuickSort(s.id);
      sortBar.appendChild(b);
    });

    renderOrderList();
  }

  function syncQuickBarActive() {
    document.querySelectorAll('.gd-dd-chip[data-gd-layout]').forEach((el) => {
      el.classList.toggle('act', el.dataset.gdLayout === cfg.layout);
    });
  }

  function mountDropdownQuickBar() {
    if (quickBarMounted) return;
    const dd = document.getElementById('modeMenuDropdown');
    const oneBtn = dd && dd.querySelector('[data-mode="one"]');
    if (!dd || !oneBtn) return;
    injectStyles();
    const bar = document.createElement('div');
    bar.className = 'gd-dd-quick';
    bar.id = 'gdDropdownQuickBar';
    const quickLayouts = ['compact-rows', 'auto-grid', 'pyramid', 'featured-top', 'circle', 'vertical'];
    quickLayouts.forEach((lid) => {
      const opt = LAYOUT_OPTIONS.find((x) => x.id === lid);
      if (!opt) return;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'gd-dd-chip' + (cfg.layout === lid ? ' act' : '');
      chip.dataset.gdLayout = lid;
      chip.textContent = isEn() ? opt.shortEn : opt.shortAr;
      chip.title = isEn() ? opt.en : opt.ar;
      chip.onclick = (e) => {
        e.stopPropagation();
        cfg.layout = lid;
        saveCfg();
        const modeSel = document.getElementById('mode');
        if (modeSel) {
          modeSel.value = 'one';
          getBridge()?.syncModeUi?.();
        }
        getBridge()?.toast?.(`${L('تم اختيار تصميم:', 'Selected layout:')} ${isEn() ? opt.en : opt.ar}`);
      };
      bar.appendChild(chip);
    });
    const openChip = document.createElement('button');
    openChip.type = 'button';
    openChip.className = 'gd-dd-chip open';
    openChip.textContent = L('تصميم وترتيب', 'Design & Order');
    openChip.onclick = (e) => {
      e.stopPropagation();
      const wrap = document.getElementById('modeMenuWrap');
      if (wrap) wrap.classList.remove('o');
      const mb = document.getElementById('modeMenuBtn');
      if (mb) mb.setAttribute('aria-expanded', 'false');
      open();
    };
    bar.appendChild(openChip);
    oneBtn.insertAdjacentElement('afterend', bar);
    quickBarMounted = true;
  }

  function wireOpenButton() {
    const btn = document.getElementById('gridDesignerOpenBtn');
    if (btn && !btn.dataset.gdWired) {
      btn.dataset.gdWired = '1';
      btn.onclick = (e) => {
        e.stopPropagation();
        open();
      };
    }
    mountDropdownQuickBar();
  }

  function open() {
    // Refresh live DOM snapshots for current cards before opening
    thumbCache.clear();
    const m = buildModal();
    hydrateModal();
    m.classList.add('open');
    schedulePreview();
  }

  function close() {
    if (modalEl) modalEl.classList.remove('open');
  }

  function getConfig() {
    return { ...cfg };
  }

  window.__GIFTS_GRID_DESIGNER__ = {
    open,
    close,
    getConfig,
    orderItems,
    computeLayout,
    drawCell,
    drawCanvasBg,
    syncQuickBarActive,
    onItemsChange: () => {
      thumbCache.clear();
      if (modalEl && modalEl.classList.contains('open')) {
        renderOrderList();
        schedulePreview();
      }
    },
    onBgUpload: () => {
      cfg.bgMode = 'auto';
      saveCfg();
      if (modalEl && modalEl.classList.contains('open')) {
        hydrateModal();
        schedulePreview();
      }
    },
    onBgChange: () => {
      if (modalEl && modalEl.classList.contains('open')) {
        hydrateModal();
        schedulePreview();
      }
    },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wireOpenButton, { once: true });
  } else {
    wireOpenButton();
  }
  setTimeout(wireOpenButton, 400);
})();
