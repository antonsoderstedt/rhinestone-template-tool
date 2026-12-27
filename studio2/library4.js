// Preserve centre positions when a collection is measured against a zone.
// The estimate keeps every source point, independent of perceptual legibility.
function validLibrary4(o) {
  if (o.catalogId !== undefined && (typeof o.catalogId !== 'string' || !/^[a-z0-9_-]+$/i.test(o.catalogId)))
    return false;
  if (
    o.kerning4 != null &&
    (!Array.isArray(o.kerning4) ||
      o.kerning4.length > 70 ||
      o.kerning4.some((n) => !Number.isFinite(n) || n < -10 || n > 30))
  )
    return false;
  const b = o.baseline4;
  return (
    !b ||
    ((!b.source || (typeof b.source === 'string' && /^[a-z0-9]+$/i.test(b.source))) &&
      Number.isFinite(b.offset) &&
      Math.abs(b.offset) <= 500 &&
      Number.isFinite(b.length) &&
      b.length > 0 &&
      b.length <= 1200 &&
      typeof b.label === 'string' &&
      b.label.length <= 180 &&
      Array.isArray(b.xy) &&
      b.xy.length > 1 &&
      b.xy.length <= 6000 &&
      b.xy.every(
        (t) => Array.isArray(t) && t.length === 2 && t.every((n) => Number.isFinite(n) && Math.abs(n) < 10000)
      ))
  );
}
function span4(ps, pitch) {
  let x = Infinity,
    y = Infinity,
    x2 = -Infinity,
    y2 = -Infinity,
    nearest = Infinity;
  const grid = new Map();
  for (const [a, b] of ps) {
    x = Math.min(x, a);
    y = Math.min(y, b);
    x2 = Math.max(x2, a);
    y2 = Math.max(y2, b);
    const u = Math.floor(a / pitch),
      v = Math.floor(b / pitch);
    for (let i = u - 1; i <= u + 1; i++)
      for (let j = v - 1; j <= v + 1; j++) {
        const ns = grid.get(i * 1e6 + j);
        if (ns) for (const [c, d] of ns) nearest = Math.min(nearest, (c - a) ** 2 + (d - b) ** 2);
      }
    const k = u * 1e6 + v;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push([a, b]);
  }
  return {
    mx: (x + x2) / 2,
    my: (y + y2) / 2,
    w: x2 - x,
    h: y2 - y,
    p: Math.sqrt(Math.min(nearest, pitch * pitch)),
  };
}
function fitZone4() {
  const [name, , , w, h] = wearZone(doc),
    margin = typeof zoneMargin4 === 'function' ? zoneMargin4(doc) : 0;
  return { name, w: Math.max(1, w - 2 * margin), h: Math.max(1, h - 2 * margin) };
}
function checkFit4(d, override = collectionFilter.testSS || '', box = fitZone4()) {
  const m = d.metrics4,
    ss = override || d.ss,
    dia = sizes[ss];
  const useSource = (d.source !== 'studio' || d.accent) && !override;
  const scale = useSource ? (m.scale ?? Infinity) : m.p === null ? 1 : (dia + m.safeGap) / m.p;
  const minW = useSource ? (m.minW ?? Infinity) : m.w * scale + dia;
  const minH = useSource ? (m.minH ?? Infinity) : m.h * scale + dia;
  const fits = box.w >= minW && box.h >= minH;
  const stockBySize = window.prodStock4?.() || {};
  const inStock = useSource
    ? Object.entries(m.sizes).every(([size, n]) => stockBySize[size] >= n)
    : stockBySize[ss] >= d.count;
  const stock = useSource && Object.keys(m.sizes).length > 1 ? null : stockBySize[ss];
  return { minW, minH, fits, stock, inStock, scale, ss, dia, m };
}
function fittedCatalogPoints4(o) {
  const item = lib[o.key]?.legacy || lib[o.key],
    m = item.metrics4,
    d = sizes[o.ss],
    sx = Math.max(0, o.w - d) / (m.w || 1),
    sy = Math.max(0, o.h - d) / (m.h || 1),
    accent = !o.uniform20 && item.accent?.(o.ss);
  const ps = item.pts.map(([x, y, c, ss]) => [
    (x - m.mx) * sx,
    (y - m.my) * sy,
    c,
    accent && ss !== item.ss ? accent : o.ss,
  ]);
  if (item.stepX || item.stepY) Object.assign(ps, { stepX: item.stepX * sx, stepY: item.stepY * sy });
  return ps;
}
function catalogDimensions(w, h) {
  return Number.isFinite(w + h) ? Math.ceil(w) + ' × ' + Math.ceil(h) + ' mm' : 'Överlappande centrum';
}
function catalogStatus(d) {
  if (d.metrics4.largest > 30) return 'Välj SS för ovanligt stora hål';
  if (d.review?.unknownHoles) return 'Kontrollera ' + d.review.unknownHoles + ' okända hål';
  if (d.audit === 'review') return 'Granska storlek och avstånd';
  if (d.audit === 'unchecked') return 'Ej granskad';
  return catalogQualityNames[d.quality];
}
// Standalone stroke layers keep the actual holes in project files, including
// mixed diameters. Changing SS is an explicit choice, independent of previews.
function catalogStroke(d, box, override, preview) {
  const q = collectionFilter,
    m = d.metrics4;
  const fit = checkFit4(d, override, box || fitZone4());
  const adjust = !!(box || override || q.fit === 'yes' || q.version === 'minimum' || q.maxW || q.maxH);
  let warning = '';
  if (!override && m.largest > 30) warning = 'Hål över 30 mm. Välj en storlek i Prova SS.';
  if (adjust && (!Number.isFinite(fit.scale) || Math.max(fit.minW, fit.minH) > 1200))
    warning = 'Alla stenar ryms inte inom 1 200 mm. Välj mindre stenar eller originalmått.';
  if (warning && !preview) {
    toast(warning);
    return null;
  }
  const pts = d.pts;
  function extent(k) {
    let x = Infinity,
      y = Infinity,
      r = -Infinity,
      b = -Infinity;
    for (const [a, t, , , dia] of pts) {
      const radius = (override ? fit.dia : dia || sizes[d.ss]) / 2;
      x = Math.min(x, a * k - radius);
      y = Math.min(y, t * k - radius);
      r = Math.max(r, a * k + radius);
      b = Math.max(b, t * k + radius);
    }
    return { x: (x + r) / 2, y: (y + b) / 2, w: r - x, h: b - y };
  }
  let k = adjust && !warning ? fit.scale : 1;
  if (box && !warning && q.version !== 'minimum' && fit.fits) {
    // The outside holes may have different radii on each side.
    let lo = k,
      hi = Math.min((box.w + 1) / (m.w || 1), (box.h + 1) / (m.h || 1));
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2,
        t = extent(mid);
      if (t.w <= box.w && t.h <= box.h && Math.max(t.w, t.h) <= 1200) lo = mid;
      else hi = mid;
    }
    k = lo;
  }
  const { x, y, w, h } = extent(k);
  const holes = pts.map(([a, b, c, ss, dia]) => [
    (a * k - x) / w,
    (b * k - y) / h,
    c || null,
    override || ss || d.ss,
    override ? fit.dia : dia || sizes[d.ss],
  ]);
  const stroke = base('stroke', d.name, {
    catalogId: d.id,
    ss: fit.ss,
    w,
    h,
    pts: holes,
    gap: m.safeGap,
    exact4: true,
  });
  if (warning) stroke.catalogBlock = warning;
  if (!preview && !adjust && d.quality === 'adjust')
    toast('Originalmått bevarade. ' + catalogStatus(d) + '. Granska i Produktion.');
  return stroke;
}
function libraryInsert4(id, box = null, override = collectionFilter.testSS || '', preview = false) {
  const d = lib[id],
    q = collectionFilter;
  if (d && d.source !== 'studio' && (panel !== 'shape' || preview)) return catalogStroke(d, box, override, preview);
  const o = motif(id);
  if (panel === 'shape' || !d || (!box && !override && !q.fit && !q.stock && !q.version && !q.maxW && !q.maxH))
    return o;
  const b = box || fitZone4(),
    { ss, dia, m, scale } = checkFit4(d, override, b);
  if (!Number.isFinite(scale)) return o;
  const k =
    q.version === 'minimum' || q.maxW || q.maxH
      ? scale
      : Math.max(
          scale,
          Math.min((b.w - dia) / (m.w || 1), (b.h - dia) / (m.h || 1), box ? Infinity : Math.max(scale, 1))
        );
  if (Math.max(m.w, m.h) * k + dia > 1200) return o;
  return {
    ...o,
    ss,
    w: dia + m.w * k,
    h: dia + m.h * k,
    policy: 'fitted4',
    gap: Math.max(0.5, m.p * k - dia),
    ...(d.accent && override ? { uniform20: true } : {}),
  };
}
const terms4 = [
  ['hjärta', 'hjärtan', 'hjärt', 'heart', 'hearts', 'love', 'kärlek'],
  ['fjäril', 'fjärilar', 'butterfly', 'butterflies', 'butterfl', 'monarch'],
  ['blomma', 'blommor', 'blom', 'flower', 'flowers', 'daisy'],
  ['stjärna', 'stjärnor', 'stjärn', 'star', 'stars'],
  ['ficka', 'bakficka', 'fickor', 'jeansficka', 'byxficka', 'bakfickor', 'pocket', 'pockets'],
  ['vingar', 'vinge', 'wing', 'wings'],
  ['rosett', 'rosetter', 'bow', 'bows', 'ribbon'],
  ['mun', 'läppar', 'lips', 'mouth'],
  ['ballonghund', 'ballongvalp', 'balloon dog', 'balloondog', 'balloon puppy'],
  ['hund', 'dog', 'puppy', 'valp'],
  ['flamma', 'eld', 'flame', 'flames', 'lågor'],
  ['dödskalle', 'skull', 'döskalle'],
  ['drake', 'dragon'],
  ['zodiac', 'zodiak', 'stjärntecken'],
  ['rutnät', 'grid'],
  ['animal', 'djur'],
  ['djävul', 'devil'],
  ['alien', 'aliens', 'utomjording', 'utomjordingar'],
].map((group) => group.map(collectionFold));
const alias4 = new Map(terms4.flatMap((g) => g.map((t) => [t, g])));
function catalogMatches(id, tokens, allCollections = false) {
  const d = lib[id],
    q = collectionFilter;
  if (!nativeMatches4(id, [], allCollections)) return false;
  const s = d?.index || collectionFold(shapes[id]);
  if (
    !tokens.every((t) =>
      (alias4.get(t) || [t]).some((word) => (word === 'love' ? /\blove\b/.test(s) : s.includes(word)))
    )
  )
    return false;
  if (d && (q.fit || q.stock || q.maxW || q.maxH)) {
    const { fits, inStock, minW, minH } = checkFit4(d);
    if (q.fit && (q.fit === 'yes') !== fits) return false;
    if (q.stock && !inStock) return false;
    if (q.maxW && !(minW <= Number(q.maxW.replace(',', '.')))) return false;
    if (q.maxH && !(minH <= Number(q.maxH.replace(',', '.')))) return false;
  }
  return true;
}
function catalogFilters() {
  return nativeFilters4();
}
let lastTile4 = '',
  lastFace4 = '';
const catalogPageSize = 48;
// Wait for a pause in typing before loading local artwork. Keep names and
// search phrases on this device, even when opening the file manager.
let ideaTimer4;
function ideaResults4() {
  const phrase = search.trim().slice(0, 600);
  const needle = collectionFold(phrase);
  if (!needle || replacing || panel !== 'library') return '';
  const route = atelierModel.ideaMode(phrase, atelierModel.cleanRecipe(null));
  const label = { text: 'Skapa redigerbar text', image: 'Skapa en ny bild', form: 'Skapa en justerbar form' }[route];
  clearTimeout(ideaTimer4);
  ideaTimer4 = setTimeout(async () => {
    const files = $('#ideaFiles'), saved = $('#ideaSaved');
    if (!files || !saved || search.trim().slice(0, 600) !== phrase) return;
    try {
      const vault = JSON.parse(localStorage.getItem('rhinestone-workspace-vault') || '{}');
      for (const asset of vault.assets || []) {
        if (!asset || asset.archived || !asset.fileName) continue;
        if (!collectionFold([asset.name, asset.fileName, ...(asset.tags || [])].join(' ')).includes(needle)) continue;
        const link = document.createElement('a');
        link.href = '/library#' + new URLSearchParams({ find: asset.fileName });
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Mina filer · ' + (asset.name || asset.fileName);
        link.title = asset.fileName + ' · Öppna i ny flik';
        files.append(link);
        if (files.childElementCount === 3) break;
      }
    } catch {
      files.textContent = 'Mina filer kunde inte läsas.';
    }
    try {
      const list = await atelierCollection();
      if (!saved.isConnected) return;
      for (const piece of list) {
        if (piece.type === 'profile' || !collectionFold(piece.album + ' ' + piece.name).includes(needle)) continue;
        const title = piece.album + ' · ' + piece.name;
        saved.insertAdjacentHTML('beforeend', button('searchIdea:' + piece.id, 'Heart', title, 'Öppna i Ateljén · ' + title));
        if (saved.childElementCount === 3) break;
      }
    } catch {
      if (saved.isConnected) saved.textContent = 'Samlingar kunde inte läsas.';
    }
  }, 230);
  return '<div class="ideaResults">' +
    button('searchIdea', 'Sparkles', label, label + ' i Ateljén') +
    '<div id="ideaSaved" aria-live="polite"></div><div id="ideaFiles" aria-live="polite"></div></div>';
}
function cards() {
  const allIds = filtered(),
    q = collectionFilter,
    surface = wearId(doc) === 'blank' ? 'arbetsytan' : 'plagget',
    shape = panel === 'shape';
  const query = JSON.stringify([panel, cat, favOnly, search, { ...q, open: false }]);
  if (query !== catalogQuery) {
    catalogQuery = query;
    catalogPage = 0;
  }
  const pages = Math.ceil(allIds.length / catalogPageSize);
  catalogPage = clamp(catalogPage, 0, Math.max(0, pages - 1));
  const start = catalogPage * catalogPageSize;
  const ids = allIds.slice(start, start + catalogPageSize),
    id0 = ids.includes(lastTile4) ? lastTile4 : ids[0];
  const active = !!(cat || favOnly || search || Object.entries(q).some(([key, value]) => key !== 'open' && value));
  const collection = catalogCollections.get(q.collection)?.name || q.collection;
  const summary = shape
    ? ''
    : '<div class="catalogSummary"><span aria-live="polite">' +
      allIds.length +
      (allIds.length === 1 ? ' träff' : ' träffar') +
      (collection ? ' · ' + e(collection) : '') +
      (q.tag ? ' · ' + e(q.tag) : '') +
      (q.testSS || q.size ? ' · ' + e(q.testSS || q.size) : '') +
      '</span>' +
      (active
        ? button('clear', '', 'Rensa', 'Rensa alla filter')
        : button('catalogFilters', '', q.open ? 'Dölj filter' : 'Fler filter')) +
      '</div>';
  const toolbar = shape
    ? ''
    : '<div class="catalogToolbar"><button type="button" class="try4" data-try4="' +
      (id0 || '') +
      '" ' +
      (ids.length ? '' : 'disabled') +
      ' aria-label="Prova på ' + surface + '" title="Prova på ' + surface + '">' +
      I('Shirt') +
      '<span>Prova</span></button>' +
      '<button type="button" data-catalog-action="own" title="Spara egen design" aria-label="Spara egen design">' +
      I('Plus') +
      '<span>Spara design</span></button>' +
      (catalogCollections.size
        ? '<button type="button" data-catalog-action="manage" aria-label="Egna samlingar" title="Egna samlingar">' +
          I('FolderOpen') +
          '</button>'
        : '') +
      '</div>';
  const pager =
    pages < 2
      ? ''
      : '<nav class="catalogPager" aria-label="Resultatsidor"><button type="button" data-catalog-action="previous" aria-label="Föregående sida" ' +
        (!catalogPage ? 'disabled' : '') +
        '>' +
        I('ChevronLeft') +
        '</button>' +
        '<span>' +
        (start + 1) +
        '–' +
        (start + ids.length) +
        ' av ' +
        allIds.length +
        '</span><button type="button" data-catalog-action="next" aria-label="Nästa sida" ' +
        (catalogPage === pages - 1 ? 'disabled' : '') +
        '>' +
        I('ChevronRight') +
        '</button></nav>';
  const b = fitZone4();
  const tiles = ids
    .map((id) => {
      const d = shape ? null : lib[id],
        name = e(d?.name || shapes[id]),
        source = d ? catalogSourceNames[d.source] : 'Studio';
      const details = d
        ? [
            d.name,
            source,
            names[d.group],
            d.collection,
            ...d.tags,
            d.ss,
            d.count + ' stenar',
            catalogStatus(d),
            d.file,
          ]
            .filter(Boolean)
            .join(' · ')
        : name;
      let info = '',
        status = '';
      if (d) {
        const { minW, minH, fits, ss, stock } = checkFit4(d, q.testSS, b);
        const size = q.testSS || d.source === 'studio' ? ss : 'Original';
        const smaller =
          !fits &&
          Object.keys(sizes)
            .reverse()
            .find((s) => sizes[s] < sizes[ss] && checkFit4(d, s, b).fits);
        status = size + ' minst ' + catalogDimensions(minW, minH);
        const zone = q.fit || gallery
          ? fits ? surface === 'plagget' ? 'Ryms i zonen' : 'Ryms på arbetsytan'
            : smaller ? 'Prova ' + smaller : surface === 'plagget' ? 'Utanför zonen' : 'Utanför arbetsytan'
          : '';
        info =
          '<small class="catalogMeta"><span class="' +
          d.source +
          '">' +
          source +
          '</span> · ' +
          d.count +
          ' st</small>' +
          '<small class="catalogTags">' +
          e(d.collection) +
          ' · ' +
          d.ss +
          '</small>' +
          '<small class="catalogQuality ' +
          d.quality +
          '">' +
          e(catalogStatus(d)) +
          '</small>' +
          '<small class="fit4 ' +
          (fits ? 'good' : '') +
          '">' +
          e(status) +
          '</small>' +
          (zone || stock != null
            ? '<small class="catalogZone">' +
              e([zone, stock != null ? stock + ' ' + ss + ' i lager' : ''].filter(Boolean).join(' · ')) +
              '</small>'
            : '');
      }
      return (
        '<div class="tile"><button data-act="add:' +
        id +
        '" draggable="true" data-drag="' +
        id +
        '" tabindex="' +
        (id === id0 ? 0 : -1) +
        '" title="' +
        e(details) +
        '" aria-label="' +
        (replacing ? 'Ersätt med ' : 'Lägg till ') +
        name +
        ' ' +
        source +
        ' ' +
        e(status) +
        '"><div class="tilepic"><canvas data-thumb="' +
        id +
        '"></canvas></div><b>' +
        name +
        '</b>' +
        info +
        '</button>' +
        btn(
          'fav:' + id,
          'Heart',
          fav.includes(id) ? 'Ta bort favorit' : 'Spara favorit',
          'heart ' + (fav.includes(id) ? 'liked' : ''),
          'tabindex="-1" aria-pressed="' + fav.includes(id) + '"'
        ) +
        (d
          ? '<button class="tryIcon4" data-try4="' +
            id +
            '" tabindex="-1" aria-label="Prova ' +
            name +
            ' på ' + surface + '" title="Prova på ' + surface + ' (P)">' +
            I('Shirt') +
            '</button>' +
            '<button class="catalogAdd" type="button" tabindex="-1" data-catalog-action="list" data-id="' +
            id +
            '" title="Lägg i samling (S)" aria-label="Lägg ' +
            name +
            ' i samling">' +
            I('FolderPlus') +
            '</button>'
          : '') +
        '</div>'
      );
    })
    .join('');
  return (
    (catalogNotice && !shape ? '<p role="status">' + e(catalogNotice) + '</p>' : '') +
    galleryCollections() +
    summary +
    ideaResults4() +
    toolbar +
    '<div class="cards" role="group" aria-label="Bläddra med pilar. Enter väljer. P provar på ' + surface + ', S öppnar samlingar och F växlar favorit.">' +
    tiles +
    '</div>' +
    (ids.length
      ? pager
      : '<p>Inga mönster matchar. ' +
        (q.stock
          ? 'Kontrollera lagret i Produktion. '
          : q.source === 'own'
            ? 'Välj Spara design för att spara ett motiv här. '
            : 'Prova att ta bort ett filter.') +
        '</p>' +
        button('clear', '', 'Visa alla'))
  );
}

document.addEventListener('focusin', (ev) => {
  const t = ev.target.closest('.cards [data-drag],.faceGrid .faceCard');
  if (!t) return;
  const g = t.closest('.cards,.faceGrid');
  for (const b of g.querySelectorAll('[data-drag],.faceCard')) b.tabIndex = b === t ? 0 : -1;
  if (t.dataset.drag) lastTile4 = t.dataset.drag;
  else {
    lastFace4 = t.dataset.font4;
    setProofFace20(lastFace4);
  }
});
document.addEventListener(
  'keydown',
  (ev) => {
    const t = ev.target.closest('.cards [data-drag],.faceGrid .faceCard');
    if (!t || ev.metaKey || ev.altKey || ev.ctrlKey) return;
    let key = ev.key.toLowerCase(),
      id = t.dataset.drag;
    if (id && key === 'f') {
      ev.preventDefault();
      ev.stopPropagation();
      const index = filtered().indexOf(id) - catalogPage * catalogPageSize;
      trigger('fav:' + id);
      const tiles = $$('.cards [data-drag]');
      (
        tiles.find((b) => b.dataset.drag === id) ||
        tiles[Math.min(index, tiles.length - 1)] ||
        $('#query')
      )?.focus();
      return;
    }
    if (panel !== 'shape' && id && lib[id] && key === 's') {
      ev.preventDefault();
      ev.stopPropagation();
      assignCatalogCollections(id);
      return;
    }
    if (panel !== 'shape' && id && lib[id] && key === 'p') {
      ev.preventDefault();
      ev.stopPropagation();
      compare4(id);
      return;
    }
    const g = t.closest('.cards,.faceGrid'),
      n = getComputedStyle(g).gridTemplateColumns.split(' ').length;
    const bs = [...g.querySelectorAll('[data-drag],.faceCard')],
      i = bs.indexOf(t);
    const next = {
      arrowup: i - n,
      arrowdown: i + n,
      arrowleft: i - 1,
      arrowright: i + 1,
      home: 0,
      end: bs.length - 1,
    }[key];
    if (next == null) return;
    ev.preventDefault();
    ev.stopPropagation();
    bs[clamp(next, 0, bs.length - 1)].focus();
  },
  true
);
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-try4]');
  if (!b || b.disabled) return;
  compare4(b.dataset.try4);
});
function compare4(first, visual5) {
  const ids = (visual5?.ids || filtered()).filter((id) => lib[id]);
  if (!ids.length) return;
  const target = !visual5?.useZone && current().length === 1 && !one().locked && !one().hidden ? one() : null;
  const z = wearZone(doc),
    b = fitZone4();
  const x = target ? target.x : z[1] - doc.dx,
    y = target ? target.y : z[2] - doc.dy;
  const modal = document.createElement('dialog'),
    blank = wearId(doc) === 'blank',
    initial = document.activeElement;
  modal.className = 'tryModal4';
  modal.setAttribute('aria-labelledby', 'compareTitle20');
  document.body.appendChild(modal);
  const slots = [first],
    crop = { w: Math.max(b.w, target?.w || 0, 72), h: Math.max(b.h, target?.h || 0, 72) };
  let chosen = 0,
    large = false;
  const candidate = (id) => {
    const area = target ? { w: Math.min(b.w, target.w), h: Math.min(b.h, target.h) } : b;
    return {
      ...(visual5 ? visual5.make(id, area) : libraryInsert4(id, area, collectionFilter.testSS, true)),
      x,
      y,
      a: target?.a || 0,
      flip: target?.flip,
    };
  };
  function choose(dir) {
    let j = ids.indexOf(slots[chosen]);
    for (let n = 0; n < ids.length; n++) {
      j = (j + dir + ids.length) % ids.length;
      if (!slots.includes(ids[j])) {
        slots[chosen] = ids[j];
        break;
      }
    }
  }
  function paintTry(focusKey) {
    const max = Math.min(3, ids.length);
    const views = slots.map(candidate),
      w = large ? Math.max(crop.w * 2, wearCalc(doc).box[0]) : Math.max(crop.w, ...views.map((v) => v.w)) * 1.62;
    const h = large ? wearCalc(doc).box[1] : Math.max(crop.h, ...views.map((v) => v.h)) * 1.62;
    const [, , ax, ay] = wearCalc(doc).box;
    const cx = large ? ax : x + doc.dx,
      cy = large ? ay : y + doc.dy,
      frame = [cx - w / 2, cy - h / 2, w, h];
    const currentArt = visible()
      .filter((t) => t !== target)
      .flatMap(points);
    const nav = (key, label, klass = '', disabled = false) =>
      '<button data-try-act="' +
      key +
      '" class="' +
      klass +
      '" ' +
      (disabled ? 'disabled' : '') +
      '>' +
      label +
      '</button>';
    modal.innerHTML =
      '<div class="heading"><h2 id="compareTitle20">Prova på ' + (blank ? 'arbetsytan' : 'plagget') + '</h2>' +
      nav('close', I('X') + ' Stäng') +
      '</div><div class="tryBar4"><span>' +
      e(target ? 'I stället för ' + target.name : 'På ' + z[0]) +
      ' · ' +
      fmt(b.w) +
      ' × ' +
      fmt(b.h) +
      ' mm</span>' +
      nav('zoom', large ? 'Närbild' : blank ? 'Hela arbetsytan' : 'Hela plagget', 'outline') +
      '</div><section class="tryGrid4">' +
      views
        .map((o, i) => {
          const d = lib[slots[i]],
            m = checkFit4(d, visual5 ? visual5.ss : collectionFilter.testSS, b);
          const { w: ow, h: oh } = bounds([o]),
            fits =
              Math.abs(x + doc.dx - z[1]) + ow / 2 <= b.w / 2 + 0.001 &&
              Math.abs(y + doc.dy - z[2]) + oh / 2 <= b.h / 2 + 0.001;
          const extras =
            (!fits ? (blank ? 'Utanför arbetsytan · ' : 'Utanför zon · ') : '') +
            (target && (o.w > target.w + 0.1 || o.h > target.h + 0.1) ? 'Behöver mer plats · ' : '') +
            (m.stock != null ? m.stock + ' ' + m.ss + ' i lager · ' : '');
          return (
            '<button class="trySlot4" data-try-act="slot' +
            i +
            '" aria-pressed="' +
            (i === chosen) +
            '"><div><svg aria-hidden="true" viewBox="' +
            frame.join(' ') +
            '">' +
            wearCalc(doc).art() +
            '</svg><canvas data-view4="' +
            i +
            '"></canvas></div><b>' +
            e(d.name) +
            '</b><small>' +
            e(catalogSourceNames[d.source]) +
            ' · ' +
            o.ss +
            ' · ' +
            geometry(o).length +
            ' st</small><small>' +
            fmt(o.w) +
            ' × ' +
            fmt(o.h) +
            ' mm</small><small class="' +
            (fits ? '' : 'outside4') +
            '">' +
            (o.catalogBlock ? e(o.catalogBlock) : extras + 'Minst ' + catalogDimensions(m.minW, m.minH)) +
            '</small></button>'
          );
        })
        .join('') +
      '</section><div class="tryFoot4"><div>' +
      nav('prev', I('ChevronLeft') + ' Föregående', 'outline', ids.length <= slots.length) +
      nav('next', 'Nästa ' + I('ChevronRight'), 'outline', ids.length <= slots.length) +
      nav('pin', I('Plus') + ' Jämför', 'outline', slots.length === max) +
      (slots.length > 1 ? nav('unpin', 'Ta bort') : '') +
      '</div><div>' +
      nav('add', 'Lägg till', 'outline', !!views[chosen].catalogBlock) +
      (target ? nav('replace', 'Ersätt', 'primary', !!views[chosen].catalogBlock) : '') +
      '</div></div><p>Pilar byter motiv i vald ruta. Jämför lägger till en ruta, högst tre. Esc stänger utan att ändra designen. Minsta mått behåller ursprungsmönstrets alla stenar.</p>';
    for (const c of modal.querySelectorAll('canvas[data-view4]')) {
      const o = views[+c.dataset.view4],
        rect = c.getBoundingClientRect();
      c.width = rect.width * 2;
      c.height = rect.height * 2;
      const z = Math.min(c.width / w, c.height / h),
        ct = c.getContext('2d');
      for (const p of [...currentArt, ...points(o)]) {
        const u = (p.x + doc.dx - cx) * z + c.width / 2,
          v = (p.y + doc.dy - cy) * z + c.height / 2;
        if (u < 0 || u > c.width || v < 0 || v > c.height) continue;
        stone(ct, u, v, p.d * z * 0.47, p.color);
      }
    }
    if (modal.clientWidth < 760)
      modal.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    (
      modal.querySelector('[data-try-act="' + focusKey + '"]:not(:disabled)') ||
      modal.querySelector('[aria-pressed=true]')
    )?.focus({ preventScroll: true });
  }
  function commit(replace) {
    const o = candidate(slots[chosen]);
    if (o.catalogBlock) return;
    modal.close();
    if (visual5) visual5.close();
    if ($dialog.open) $dialog.close();
    if (replace && target && doc.objects.includes(target)) {
      for (const k of ['id', 'group', 'attach', 'zone', 'link4', 'side', 'pair4'])
        if (target[k] != null) o[k] = target[k];
      change(() => {
        doc.objects[doc.objects.indexOf(target)] = o;
        sel = [o.id];
      });
    } else insert(o, visual5 ? { x: o.x, y: o.y } : undefined);
  }
  modal.onkeydown = (ev) => {
    ev.stopPropagation();
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
      ev.preventDefault();
      ev.stopPropagation();
      choose(ev.key === 'ArrowRight' ? 1 : -1);
      paintTry('slot' + chosen);
    }
  };
  modal.onclick = (ev) => {
    const k = ev.target.closest('[data-try-act]')?.dataset.tryAct;
    if (!k) return;
    if (k === 'close') return modal.close();
    if (k === 'add' || k === 'replace') return commit(k === 'replace');
    if (k === 'pin') {
      slots.push(slots[chosen]);
      chosen = slots.length - 1;
      choose(1);
    }
    if (k === 'unpin') {
      slots.splice(chosen, 1);
      chosen = Math.max(0, chosen - 1);
    }
    if (k === 'zoom') large = !large;
    if (k.startsWith('slot')) chosen = +k.slice(4);
    if (k === 'prev' || k === 'next') choose(k === 'prev' ? -1 : 1);
    paintTry(k);
  };
  const resize = () => {
    if (modal.open) paintTry('slot' + chosen);
  };
  window.addEventListener('resize', resize);
  modal.onclose = () => {
    window.removeEventListener('resize', resize);
    modal.remove();
    if (initial?.isConnected) {
      if (initial.dataset.try4 && lib[initial.dataset.try4])
        initial.closest('.tile')?.querySelector('[data-drag]')?.focus({ preventScroll: true });
      else initial.focus({ preventScroll: true });
    }
  };
  modal.showModal();
  paintTry('slot0');
}

// Editable text baseline. Keep the sampled centreline, so reshaping text never
// requires breaking a word into independent point clouds.
function stoneWord(o) {
  const b = o.baseline4;
  const raw = rawWord4(b ? { ...o, arc: 0 } : o);
  if (!raw.letters) return raw;
  if (o.kerning4?.length) {
    const m = span4(raw.ps, sizes[o.ss] + o.gap);
    for (const p of raw.ps) p[0] -= m.mx;
    raw.w = m.w + sizes[o.ss];
  }
  if (!b) return raw;
  const ps = b.xy,
    start = ps[0],
    end = ps.at(-1),
    d = sizes[o.ss];
  const dx = end[0] - start[0],
    dy = end[1] - start[1],
    chord = Math.hypot(dx, dy);
  const ex = chord ? dx / chord : 1,
    ey = chord ? dy / chord : 0;
  const lens = ps.map(([x, y]) => (x - start[0]) * ex + (y - start[1]) * ey);
  // Project on the chord to avoid crushing the middle letter on a deep V.
  // If the line doubles back, switch to arc length instead.
  if (lens.some((v, i) => i && v < lens[i - 1] - 0.00001)) {
    for (let i = 1; i < ps.length; i++)
      lens[i] = lens[i - 1] + Math.hypot(ps[i][0] - ps[i - 1][0], ps[i][1] - ps[i - 1][1]);
  }
  const len = lens.at(-1),
    s = Math.max(0.001, Math.min(len, b.length) - d) / Math.max(0.001, raw.w - d);
  const groups = raw.letters.map((l, i) => {
    const glyph = raw.ps.slice(l.from, raw.letters[i + 1]?.from);
    const xs = glyph.map((v) => v[0]),
      center = (Math.min(...xs) + Math.max(...xs)) / 2;
    const t = clamp(len / 2 + s * center, 0, len);
    let j = 1;
    while (j < ps.length - 1 && lens[j] < t) j++;
    const [x, y] = ps[j - 1],
      run = lens[j] - lens[j - 1] || 1;
    const a = ps[j][0] - x,
      c = ps[j][1] - y;
    const angle = clamp(Math.atan2(c * ex - a * ey, a * ex + c * ey), -0.58, 0.58);
    const u = (t - lens[j - 1]) / run;
    return { x: x + u * a - b.offset * ey, y: y + u * c + b.offset * ex, angle, glyph, center };
  });
  const goal = raw.ps.length;
  let best = [],
    n = -1;
  // Reduce the tilt of the letters only if it removes a clearance violation.
  for (const factor of [1, 0.6, 0.3, 0]) {
    const trial = [];
    for (const g of groups) {
      const co = Math.cos(g.angle * factor),
        si = Math.sin(g.angle * factor);
      const a = ex * co - ey * si,
        c = ey * co + ex * si;
      for (const p of g.glyph) {
        const u = (p[0] - g.center) * s,
          v = p[1] * s;
        trial.push([g.x + u * a - v * c, g.y + u * c + v * a, p[2]]);
      }
    }
    const count = safeDots(trial, d + 0.5).length;
    if (count > n) {
      best = trial;
      n = count;
    }
    if (n >= goal) break;
  }
  raw.ps = best;
  const m = span4(raw.ps, d + o.gap);
  for (const p of raw.ps) {
    p[0] -= m.mx;
    p[1] -= m.my;
  }
  return { ...raw, w: m.w + d, h: m.h + d, mid: [m.mx, m.my] };
}
function placeAlong4(o, anchor = false) {
  const r = stoneWord(o);
  if (!r.mid || r.missing.length) return false;
  if (anchor) {
    [o.x, o.y] = r.mid;
    o.a = 0;
    o.flip = false;
  }
  o.w = r.w;
  o.h = r.h;
  return true;
}
function rawMin4(raw, ss) {
  if (!raw.ps.length || raw.missing.length) return Infinity;
  const d = sizes[ss],
    pitch = span4(raw.ps, (d + 0.5) * 2).p;
  return d + ((raw.w - d) * (d + 0.500001)) / pitch;
}
function markLetters4(o) {
  return Array.from(
    new Set(
      [...o.text].filter(
        (c) => /[åäö]/i.test(c) && !stoneGlyph(o.font, c) && stoneGlyph(o.font, c.normalize('NFD')[0])
      )
    )
  );
}
function selectedText4() {
  return current().length === 1 && one().type === 'text' && !one().locked ? one() : null;
}
let proof4 = { text: 'Angel', w: 100, ss: 'SS6' };
let proofTimer4, proofSource20;
const cacheProof4 = new Map();
function measureFace4(id) {
  const t = selectedText4(),
    text = proof4.text.trim().normalize('NFC');
  const sample = {
    text,
    font: id,
    ss: proof4.ss,
    arc: t?.arc || 0,
    tracking: t?.tracking ?? 2,
    gap: t?.gap ?? 0.84,
    kerning4: text === t?.text ? t.kerning4 : undefined,
  };
  const key = JSON.stringify([sample, proof4.w]);
  if (cacheProof4.has(key)) return cacheProof4.get(key);
  const r = stoneWord(sample),
    d = sizes[sample.ss],
    scale = Math.max(0, proof4.w - d) / Math.max(0.001, r.w - d);
  const w = Math.max(proof4.w, d),
    h = (r.h - d) * scale + d;
  const missing = r.missing,
    marks = markLetters4(sample);
  const full = r.ps.length;
  const points = missing.length
    ? []
    : safeDots(
        r.ps.map(([x, y, c]) => [x * scale, y * scale, c]),
        d + 0.5
      );
  const minW = rawMin4(r, sample.ss);
  const info = { sample, w, h, points, missing, marks, full, minW };
  if (cacheProof4.size >= 88) cacheProof4.delete(cacheProof4.keys().next().value);
  cacheProof4.set(key, info);
  return info;
}
function drawFaceProof4(c) {
  const { points, w, h, sample } = measureFace4(c.dataset.proof);
  const ratio = Math.min(504 / Math.max(w, 4), 146 / Math.max(h, 4));
  c.width = 540;
  c.height = 170;
  const a = c.getContext('2d');
  for (const [x, y, colour] of points) {
    a.fillStyle = colour;
    a.beginPath();
    a.arc(x * ratio + 270, y * ratio + 85, Math.max(0.8, sizes[sample.ss] * ratio * 0.445), 0, Math.PI * 2);
    a.fill();
  }
}
const proofWatch4 = new IntersectionObserver(
  (entries) => {
    for (const item of entries)
      if (item.isIntersecting && item.target.isConnected) {
        drawFaceProof4(item.target);
        proofWatch4.unobserve(item.target);
      }
  },
  { rootMargin: '320px' }
);
function visibleFaces20() {
  return stoneOrder.filter(
    (k) =>
      (!fontSource || stoneFonts[k].source === fontSource) &&
      collectionFold([stoneFonts[k].name, k, stoneFonts[k].source].join(' ')).includes(
        collectionFold(fontFilter.trim())
      )
  );
}
function setProofFace20(id) {
  const add = $('#addText20');
  if (!add) return;
  add.dataset.act = 'text:' + (id || '');
  add.disabled = !id || !proof4.text.trim() || !Number.isFinite(proof4.w);
  $('#proofFace20').textContent = stoneFonts[id]?.name || 'Välj ett alfabet';
}
function faceCards() {
  const active = selectedText4(),
    ids = visibleFaces20(),
    first = ids.includes(lastFace4) ? lastFace4 : ids[0];
  queueMicrotask(() => setProofFace20(first));
  if (!Number.isFinite(proof4.w)) return '<p role="alert">Ange en bredd mellan ' + unitValue4(5) + ' och ' + unitValue4(1200) + ' ' + measureUnit + '.</p>';
  if (!proof4.text.trim()) return '<p>Skriv ett ord ovan för att prova alfabeten.</p>';
  queueMicrotask(() => {
    proofWatch4.disconnect();
    $$('canvas[data-proof]').forEach((c) => proofWatch4.observe(c));
  });
  return (
    ids
      .map((id) => {
        const f = stoneFonts[id],
          { points, missing, marks, full, minW, h } = measureFace4(id);
        const unavailable = !!(missing.length || !points.length || h > 1200 || full > 18000);
        const desc = missing.length
          ? 'Saknas · ' + e(missing.join(' '))
          : full > 18000
            ? 'Dela upp ordet i flera rader'
          : h > 1200
            ? 'Över 1 200 mm på höjden'
            : points.length + ' st · minst ' + (Number.isFinite(minW) ? Math.ceil(minW) + ' mm' : '–');
        const note = missing.length
          ? ''
          : (marks.length ? 'Konstruerat ' + marks.join(' ') + ' · ' : '') +
            (full > points.length ? full - points.length + ' st ryms ej' : '');
        const label = active ? 'Byt till ' : 'Lägg till ';
        return (
          '<button class="faceCard ' +
          (active?.font === id ? 'picked' : '') +
          '" title="' +
          label +
          e(f.name) +
          '" data-act="applyFace4:' +
          id +
          '" data-font4="' +
          id +
          '" tabindex="' +
          (id === first ? 0 : -1) +
          '" aria-disabled="' +
          unavailable +
          '">' +
          (unavailable ? '' : '<canvas data-proof="' + id + '" aria-label="' + e(proof4.text) + '"></canvas>') +
          '<b>' +
          e(f.name) +
          ' · ' +
          e(f.source) +
          '</b><small>' +
          desc +
          '</small>' +
          (note ? '<small class="proofWarn4">' + e(note.replace(/ · $/, '')) + '</small>' : '') +
          '</button>'
        );
      })
      .join('') || '<p>Inga alfabet hittades.</p>'
  );
}
function textDrawer() {
  clearTimeout(proofTimer4);
  const t = selectedText4(),
    source = JSON.stringify([head4.id, t?.id, t?.text, t?.baseline4?.length || t?.w, t?.ss, t?.font]);
  if (t && source !== proofSource20) {
    proof4 = { text: t.text, w: round(t.baseline4?.length || t.w), ss: t.ss };
    lastFace4 = Object.hasOwn(stoneFonts, t.font) ? t.font : '';
  }
  proofSource20 = source;
  return (
    '<div class="pad faces"><div>' +
    button(
      'text:',
      'Plus',
      'Lägg till text',
      undefined,
      'primary full',
      'id="addText20" aria-describedby="proofFace20"'
    ) +
    '<small id="proofFace20"></small></div>' +
    '<div class="proofFields4"><label>Prova ditt ord<input id="word4" maxlength="70" value="' +
    e(proof4.text) +
    '"></label><label>Bredd, ' +
    measureUnit +
    '<input id="width4" type="text" inputmode="decimal" value="' +
    (Number.isFinite(proof4.w) ? unitValue4(proof4.w) : '') +
    '"></label><label>Stenar<select id="ss4">' +
    options(Object.fromEntries(Object.keys(sizes).map((n) => [n, n])), proof4.ss) +
    '</select></label></div>' +
    '<div class="proofFilter4"><input id="faceQuery" aria-label="Sök strasstypsnitt" placeholder="Sök bland ' +
    stoneOrder.length +
    '" value="' +
    e(fontFilter) +
    '"><select id="faceSource" aria-label="Visa textstilar">' +
    options({ '': 'Alla alfabet', Strasstypsnitt: 'Typsnitt', Schablon: 'Schabloner' }, fontSource) +
    '</select></div>' +
    '<small class="proofHint4">' +
    (t ? 'Klicka för att ersätta texten.' : 'Klicka för att lägga till.') +
    ' Minsta bredd behåller alla stenar.' +
    (t?.baseline4 ? ' Provet visas rakt.' : '') +
    '</small><div class="faceGrid scroll">' +
    faceCards() +
    '</div></div>'
  );
}
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.id === 'word4') proof4.text = el.value;
  else if (el.id === 'ss4') proof4.ss = el.value;
  else if (el.id === 'width4') {
    const mm = inMM4(el.value);
    proof4.w = mm >= 5 && mm <= 1200 ? mm : NaN;
    el.setAttribute('aria-invalid', String(!Number.isFinite(proof4.w)));
  } else return;
  $('#addText20').disabled = !proof4.text.trim() || !Number.isFinite(proof4.w) || !visibleFaces20().length;
  clearTimeout(proofTimer4);
  proofTimer4 = setTimeout(() => {
    if ($('.faceGrid')) $('.faceGrid').innerHTML = faceCards();
  }, 90);
});
document.addEventListener('change', (ev) => {
  if (ev.target.id === 'width4' && Number.isFinite(proof4.w)) ev.target.value = unitValue4(proof4.w);
});
function chooseFace4(id, add = false) {
  if (!proof4.text.trim() || !Number.isFinite(proof4.w) || !Object.hasOwn(stoneFonts, id)) return;
  const { sample, w, h, full, points, missing, minW } = measureFace4(id);
  if (full > 18000) return toast('Texten är för lång. Dela upp den i flera rader.');
  if (missing.length || !points.length || h > 1200) return toast('Stilen stöder inte hela ordet i vald storlek.');
  const t = add ? null : selectedText4();
  if (
    (t?.edits?.length || t?.moves || t?.stoneEdits20?.length) &&
    !confirm('Dina manuella stenändringar på texten ersätts när du byter stil. Fortsätt?')
  )
    return;
  function commit(width) {
    const d = sizes[sample.ss],
      o = base('text', sample.text, {
        ...sample,
        w: width,
        h: ((h - d) * (width - d)) / Math.max(0.001, w - d) + d,
        bold: false,
        italic: false,
        fill: 'outline',
      });
    if (t?.baseline4) {
      o.baseline4 = { ...t.baseline4, length: width };
      if (!placeAlong4(o)) return;
      if (
        geometry(o).length < full &&
        !confirm('Böjningen gör att ' + (full - geometry(o).length) + ' stenar inte ryms. Vill du ändå byta stil?')
      )
        return;
    }
    if (Math.max(o.w, o.h) > 1200) return toast('Över 1 200 mm. Korta ordet eller minska bredden.');
    if (t) {
      change(() => {
        Object.assign(t, sample, { name: sample.text, w: o.w, h: o.h, baseline4: o.baseline4, fill: 'outline' });
        delete t.stoneLayout;
        delete t.stoneEdits20;
        delete t.edits;
        delete t.moves;
        if (mode === 'design') fitAll();
      });
    } else insert(o);
  }
  if (!t?.baseline4 && full > points.length) {
    const min = Math.ceil(minW);
    dialog(
      'Alla stenar ryms inte',
      '<div class="filemenu"><p>' +
        points.length +
        ' av ' +
        full +
        ' stenar får plats vid ' +
        fmt(w) +
        ' mm.</p>' +
        (min <= 1200 ? '<button class="primary" data-full4>Använd ' + min + ' mm för alla stenar</button>' : '') +
        '<button class="outline" data-exact4>Fortsätt med ' +
        points.length +
        ' stenar</button>' +
        button('close', '', 'Avbryt') +
        '</div>'
    );
    $dialog.querySelector('[data-full4]')?.addEventListener('click', () => {
      $dialog.close();
      commit(min);
    });
    $dialog.querySelector('[data-exact4]').onclick = () => {
      $dialog.close();
      commit(w);
    };
  } else commit(w);
}
function textProps(o) {
  if (missingStoneFace20(o))
    return '<p class="notice">' + (hasSavedText20(o)
      ? 'Alfabetet saknas. Texten visas med sparade stenar.'
      : 'Alfabetet saknas. Texten kan inte exporteras.') +
      ' Välj ett ersättningsalfabet för att ändra texten.</p>' +
      button('tool:text', 'Type', 'Välj ersättningsalfabet', undefined, 'outline full');
  let h = nativeTextProps4(o);
  if (o.baseline4) h = h.replace(/<label class="range">Böjning[\s\S]*?<\/label>/, '');
  if (!isStoneText(o)) return h + button('tool:text', 'Type', 'Prova strassalfabet', undefined, 'outline full');
  const raw = stoneWord(o),
    marks = markLetters4(o);
  if (marks.length) h += '<small class="proofWarn4">Konstruerat tecken · ' + e(marks.join(' ')) + '</small>';
  const paths = visible().filter((t) => t.type === 'stroke' && t.path?.length > 1 && !t.loop);
  const p = raw.letters || [];
  h +=
    '<details class="wordKnobs4" ' +
    (o.baseline4 || o.kerning4 ? 'open' : '') +
    '><summary>Placera bokstäver längs en söm</summary>';
  if (p.length > 1) {
    const j = clamp(kernIndex4, 0, p.length - 2);
    h +=
      '<div class="proofPair4"><label>Teckenpar<select id="kernIndex4">' +
      options(
        Object.fromEntries(p.slice(0, -1).map((l, i) => [i, i + 1 + ' · ' + l.c + ' ' + p[i + 1].c])),
        String(j)
      ) +
      '</select></label><label>Extra ' +
      measureUnit +
      '<input type="text" inputmode="decimal" id="kern4" data-object="' +
      o.id +
      '" value="' +
      unitValue4(o.kerning4?.[j] || 0) +
      '"></label></div>';
  }
  if (paths.length)
    h +=
      '<label>Följ ritad rad<select id="linePick4">' +
      options({ '': 'Välj rad', ...Object.fromEntries(paths.map((t, i) => [t.id, i + 1 + ' · ' + t.name])) }, '') +
      '</select></label>';
  else if (!o.baseline4) h += '<small>Rita en öppen rad eller en söm först.</small>';
  if (o.baseline4) {
    h +=
      '<small>' +
      (o.baseline4.source ? 'Länkad rad · ' : 'Fristående · ') +
      e(o.baseline4.label) +
      '</small><label>Förskjut från söm, ' +
      measureUnit +
      '<input type="text" inputmode="decimal" id="lineOffset4" value="' +
      unitValue4(o.baseline4.offset) +
      '"></label>';
    if (mode === 'garment' && zoneOverflow4([o]))
      h +=
        '<small class="proofWarn4">Texten går utanför zonen. Ändra förskjutning eller välj en mindre stil.</small>';
    if (o.baseline4.source) h += '<button id="lineDetach4" class="outline full">Frigör och behåll formen</button>';
    h += '<button id="lineRelease4" class="outline full">Räta ut texten</button>';
  }
  return h + '</details>';
}
let kernIndex4 = 0;
function redoWord4(o) {
  const raw = stoneWord(o);
  if (!raw.ps.length || Math.max(raw.w, raw.h) > 1200) return toast('Texten är för stor.');
  if (o.baseline4) placeAlong4(o, !!o.baseline4.source);
  else fitStoneWord(o);
  if (geometry(o).length < raw.ps.length)
    toast(raw.ps.length - geometry(o).length + ' stenar får inte plats. Öka bredd eller avstånd.');
}
document.addEventListener('change', (ev) => {
  const t = ev.target,
    o = selectedText4();
  if (!isStoneText(o)) return;
  if (['kern4', 'lineOffset4'].includes(t.id) && !Number.isFinite(inMM4(t.value))) return render();
  if (t.id === 'kernIndex4') {
    kernIndex4 = +t.value;
    $('#kern4').value = unitValue4(o.kerning4?.[kernIndex4] || 0);
  } else if (t.id === 'kern4') {
    const i = +$('#kernIndex4').value;
    change(() => {
      o.kerning4 = Array.from({ length: Math.max(i + 1, o.kerning4?.length || 0) }, (_, j) =>
        j === i ? clamp(inMM4(t.value), -10, 30) : o.kerning4?.[j] || 0
      );
      redoWord4(o);
    });
  } else if (t.id === 'linePick4' && t.value) {
    const line = visible().find((l) => l.id === t.value);
    if (!line?.path) return;
    const xy = baselinePoints4(line);
    const run = xy.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - xy[i][0], p[1] - xy[i][1]), 0);
    if (run <= sizes[o.ss]) return toast('Raden är för kort.');
    change(() => {
      o.baseline4 = {
        xy,
        source: line.id,
        label: line.name.slice(0, 180),
        length: Math.min(o.w, run),
        offset: -round(o.h / 2 + sizes[line.ss] + 1),
      };
      clearOffset4(o, line);
      redoWord4(o);
    });
  } else if (t.id === 'lineOffset4' && o.baseline4) {
    change(() => {
      o.baseline4.offset = clamp(inMM4(t.value), -500, 500);
      redoWord4(o);
    });
  }
});
document.addEventListener('click', (ev) => {
  const o = selectedText4();
  if (ev.target.closest('#lineDetach4') && o?.baseline4)
    return change(() => {
      delete o.baseline4.source;
    });
  if (!ev.target.closest('#lineRelease4')) return;
  if (isStoneText(o))
    change(() => {
      delete o.baseline4;
      o.arc = 0;
      redoWord4(o);
    });
});

function baselinePoints4(line) {
  const n = Math.min(6000, line.path.length);
  const xy = Array.from({ length: n }, (_, i) => {
    const [a, b] = line.path[Math.round((i * (line.path.length - 1)) / (n - 1))];
    return world(line, a * line.w, b * line.h);
  });
  if (xy.at(-1)[0] < xy[0][0]) xy.reverse();
  return xy;
}
function matchCopies4(originals, copies) {
  for (const copy of copies) {
    const b = copy.baseline4;
    if (!b?.source) continue;
    const i = originals.findIndex((o) => o.id === b.source);
    if (i >= 0) b.source = copies[i].id;
    else delete b.source;
  }
}
// Update only text whose source path moved. Never write history or trigger
// another save here. Detached words keep their geometry even after deletion.
function syncBaselines4(preview = false) {
  const words = doc.objects.filter((o) => isStoneText(o) && o.baseline4?.source && !o.locked);
  if (!words.length) return;
  const byId = new Map(doc.objects.map((o) => [o.id, o]));
  for (const word of words) {
    const b = word.baseline4;
    let line = byId.get(b.source);
    if (line?.link4 && line.zone !== word.zone) {
      const paired = doc.objects.find((o) => o.link4 === line.link4 && o.zone === word.zone);
      if (paired) {
        line = paired;
        b.source = line.id;
      }
    }
    if (line?.type !== 'stroke' || !line.path || line.path.length < 2 || line.loop) {
      if (!preview) delete b.source;
      continue;
    }
    const xy = baselinePoints4(line);
    if (xy.length === b.xy.length && xy.every(([x, y], i) => x === b.xy[i][0] && y === b.xy[i][1])) continue;
    const old = stoneWord(word);
    // A proportional group resize must scale the baseline offset and word too.
    const sx = word.w / old.w,
      sy = word.h / old.h;
    const factor = Math.abs(sx - sy) < 0.00001 && Number.isFinite(sx) && sx > 0 ? sx : 1;
    const next = {
      ...word,
      baseline4: {
        ...b,
        xy,
        offset: clamp(b.offset * factor, -500, 500),
        length: Math.min(b.length * factor, 1200),
      },
    };
    if (!placeAlong4(next, true) || Math.max(next.w, next.h) > 1200 || !validLibrary4(next)) {
      if (!preview) {
        delete b.source;
        toast('Texten är för stor för den nya kurvan och har frigjorts.');
      }
      continue;
    }
    Object.assign(word, next);
    if (!preview && old.ps.length && geometry(word).length < old.ps.length && !word.edits?.length)
      toast('Kontrollera texten. Alla stenar ryms inte på den ändrade kurvan.');
  }
  // Sync the mirrored pair's final text coordinates, not its temporary
  // counterpart's path id, so saving twice can't reverse the direction of edits.
  if (!preview)
    for (const word of words) {
      if (word.link4) linkMemory4.get(word.link4)?.set(word.id, signature4(word));
    }
}

function clearOffset4(o, line) {
  const r = stoneWord(o);
  if (!r.mid || !r.ps.length || typeof stoneBins4 !== 'function') return;
  const b = o.baseline4,
    pts = safeDots(r.ps, sizes[o.ss] + 0.5);
  const dx = b.xy.at(-1)[0] - b.xy[0][0],
    dy = b.xy.at(-1)[1] - b.xy[0][1];
  const angle = Math.atan2(dy, dx),
    nx = -Math.sin(angle),
    ny = Math.cos(angle);
  const neighbors = stoneBins4(
    visible()
      .filter((t) => t !== o)
      .flatMap(points)
  );
  const min = (sizes[o.ss] + sizes[line.ss]) / 2 + 0.51;
  const safeZone = innerZone4(doc);
  let best = Infinity,
    chosen = b.offset;
  for (const sign of [-1, 1]) {
    const start = Math.max(min, Math.abs(b.offset) - 4);
    for (let dist = start; dist <= Math.min(start + 65, 500); dist += 0.5) {
      const offset = round(dist * sign),
        move = offset - b.offset;
      const x = r.mid[0] + nx * move,
        y = r.mid[1] + ny * move;
      if (pts.some(([a, c]) => neighbors.clearance(x + a, y + c, sizes[o.ss]) > 0)) continue;
      const overflow =
        mode === 'garment' && zoneOverflow4([{ ...o, x, y, w: r.w, h: r.h, a: 0, flip: false }], safeZone);
      const score = dist + (sign === 1 ? 2 : 0) + (overflow ? 70 : 0);
      if (score < best) {
        best = score;
        chosen = offset;
      }
      break;
    }
  }
  b.offset = chosen;
  if (!Number.isFinite(best)) toast('Kontrollera avstånd på raden. Ingen fri plats hittades.');
}
