// The public editor works with just its generated Studio designs. Private geometry
// comes from the owner's local installation and never enters the app JS bundle.
const emptyCatalogFilter = {
  source: '',
  collection: '',
  tag: '',
  size: '',
  order: '',
  open: false,
  testSS: '',
  fit: '',
  stock: '',
  quality: '',
  maxW: '',
  maxH: '',
  version: '',
};
const collectionFilter = { ...emptyCatalogFilter };
const collectionFold = (x) =>
  String(x || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f-]/g, '');
const catalogSourceNames = { studio: 'Studio', bundle: 'Originalmall', upload: 'Uppladdat av admin', own: 'Egen design' };
const catalogQualityNames = { ready: 'Redo att använda', adjust: 'Behöver anpassas' };
const catalogCollections = new Map(),
  catalogPointCache = new Map();
let catalogStore,
  catalogPage = 0,
  catalogQuery = '',
  catalogNotice = '';
function resetCollections() {
  Object.assign(collectionFilter, emptyCatalogFilter);
  catalogPage = 0;
}

function catalogThumbColor(c) {
  if (!/^#[\da-f]{6}$/i.test(c)) return '#eeeaff';
  const n = parseInt(c.slice(1), 16);
  return 0.21 * (n >> 16) + 0.72 * ((n >> 8) & 255) + 0.07 * (n & 255) < 68 ? '#eeeaff' : c;
}

function catalogLoad(legacyOnly = false) {
  Object.assign(names, { neck: 'Halsringning', motif: 'Fria motiv', basic: 'Rutnät & grunder', own: 'Egna motiv' });
  // Retain the prototype's renderer for projects referencing the legacy bundle ID.
  for (const [key, name, group, collection, ss, length, file, data] of localSVG) {
    const id = 'bundle-' + key,
      raw = atob(data),
      d = sizes[ss],
      pts = [];
    let xmax = 0,
      ymax = 0;
    for (let i = 0; i < raw.length; i += 3) {
      const v = raw.charCodeAt(i) * 65536 + raw.charCodeAt(i + 1) * 256 + raw.charCodeAt(i + 2);
      const x = (((v >> 12) & 2047) * length) / 2047,
        y = ((v & 4095) * length) / 4095;
      pts.push([x, y, v & 8388608 ? '#fb94bc' : undefined]);
      xmax = Math.max(xmax, x);
      ymax = Math.max(ymax, y);
    }
    for (const p of pts) {
      p[0] -= xmax / 2;
      p[1] -= ymax / 2;
    }
    const w = xmax + d,
      h = ymax + d;
    lib[id] = {
      id,
      name,
      group,
      collection,
      file,
      ss,
      w,
      h,
      pitch: d + 0.51,
      pts,
      source: 'bundle',
      audit: 'unchecked',
      make(width, height, size, pitch) {
        const sw = sizes[size],
          sx = Math.max(0, width - sw) / xmax,
          sy = Math.max(0, height - sw) / ymax;
        return safeDots(
          pts.map(([x, y, c]) => [x * sx, y * sy, c]),
          pitch
        );
      },
    };
  }
  for (const item of Object.values(lib)) if (!legacyOnly || item.id.startsWith('bundle-')) indexCatalogItem(item);
}

function indexCatalogItem(item) {
  const coll = {
    denim: 'Denim',
    trim: 'Kantband',
    basic: 'Grunder',
    repeat: 'Rapporter',
    bandana: 'Western',
    pocket: 'Y2K',
  };
  const { group, id, name, ss, keywords = '', file = '' } = item;
  const txt = collectionFold([id, name, keywords].join(' '));
  const zodiac = id.startsWith('zodiac-'),
    wing = /fjaril|butterfl|monarch/.test(txt);
  item.collection ??= zodiac ? 'Zodiaken' : wing ? 'Fjärilar' : coll[group] || names[group];
  const tags = [];
  for (const [tag, re] of Object.entries({
    Hjärta: /hjart|heart|love|angelalien/,
    Fjäril: /fjaril|butterfl|monarch/,
    Stjärna: /stjarn|star|stellar|cosmic/,
    Blommor: /blom|flower|botanik|daisy|hibiskus|lilja/,
    Rosett: /rosett|bow|ribbon/,
    Djur: /djur|leopard|zebra|hund|unicorn|dragon|animal/,
    Himmel: /star|stjarn|moon|mane|rymd|alien|astro|zodiac|zodiaken|planet/,
    Lågor: /flame|inferno|eld|lagor|flamm/,
    Vingar: /ving|wing|angel|angla/,
    Rock: /dodska|skull|skelett|spindel|tribal|eld|djavu|tatuering|kors|rock|fladdermus/,
    Smiley: /smil|emoji/,
    Paisley: /paisley|bandana/,
    Strössel: /scatter|regn|strossel|stoft|toning|tonad/,
    Grafiskt: /grid|basic|rut|diamant|schack|linje|stripe|diagonal|rand/,
  }))
    if (re.test(txt + ' ' + collectionFold(item.collection))) tags.push(tag);
  if (['denim', 'basic'].includes(group)) tags.push('Grid');
  if (group === 'pocket') tags.push('Jeans');
  if (group === 'neck') tags.push('T-shirt');
  if (group === 'trim') tags.push('Kant');
  if (!tags.length) tags.push(item.collection);
  item.tags = tags;
  item.source ??= 'studio';
  item.count ??= item.pts.length;
  if (!item.metrics4 && item.count) {
    item.metrics4 = measureCatalog(
      item.pts.map(([x, y, c, s, d]) => [x, y, c || null, s || ss, d || sizes[s || ss]])
    );
  }
  item.quality =
    (!item.audit || item.audit === 'original') && !item.metrics4?.tight && item.count ? 'ready' : 'adjust';
  item.index = collectionFold(
    [
      txt,
      ss,
      names[group],
      item.collection,
      ...tags,
      file,
      catalogSourceNames[item.source],
      file ? 'Rhinestone Bundle dator import' : '',
      group === 'pocket'
        ? 'ficka bakficka pocket'
        : group === 'trim'
          ? 'bård border band'
          : group === 'repeat'
            ? 'seamless sömlös mönster'
            : group === 'neck'
              ? 'halsringning collar halsband'
              : group === 'denim'
                ? 'allover heltäckande'
                : '',
    ].join(' ')
  );
  return item;
}

// Decoded points are bounded by the current visible cards. The index and fit
// checks can browse the entire catalog without allocating a million JS arrays.
function decodeCatalogPoints(row) {
  if (catalogPointCache.has(row.id)) return catalogPointCache.get(row.id);
  const raw = atob(row.data),
    pts = [];
  if (raw.length !== 8 * row.count) throw Error('Fel antal stenar i mallen.');
  const uint24 = (i) => raw.charCodeAt(i) + 256 * raw.charCodeAt(i + 1) + 65536 * raw.charCodeAt(i + 2);
  for (let i = 0; i < raw.length; i += 8) {
    const style = row.styles[raw.charCodeAt(i + 6) + 256 * raw.charCodeAt(i + 7)];
    pts.push([uint24(i) / 100, uint24(i + 3) / 100, ...style]);
  }
  if (catalogPointCache.size >= 72) catalogPointCache.delete(catalogPointCache.keys().next().value);
  catalogPointCache.set(row.id, pts);
  return pts;
}
function catalogPrimarySize(metrics) {
  return Object.entries(metrics.sizes).sort((a, b) => b[1] - a[1])[0][0];
}
function registerCatalog(payload, overlay = {}) {
  if (payload?.version !== 1 || !Array.isArray(payload.designs)) throw Error('Okänt biblioteksformat.');
  const aliases = new Map(localSVG.map(([key, , , , , , file]) => [file, lib['bundle-' + key]]));
  const seen = new Set();
  const rows = payload.designs.map((row) => {
    const legacy = aliases.get(row.source.replaceAll(' › ', '!/'));
    const edit = overlay?.[row.id];
    const id = legacy?.id || 'private-' + row.id,
      m = row.metrics;
    if (
      !/^[a-z0-9_-]+$/i.test(id) ||
      seen.has(id) ||
      !Number.isSafeInteger(row.count) ||
      row.count < 1 ||
      row.count > 300000 ||
      !(m?.ow > 0 && m.oh > 0) ||
      typeof row.data !== 'string' ||
      row.data.length !== 4 * Math.ceil((8 * row.count) / 3) ||
      !Array.isArray(row.styles) ||
      row.styles.some(
        ([c, s, d]) =>
          (c !== null && !/^#[a-f0-9]{6}$/i.test(c)) || !Object.hasOwn(sizes, s) || !Number.isFinite(d) || d <= 0
      )
    )
      throw Error('Ofullständig mall i biblioteket.');
    seen.add(id);
    const ss = catalogPrimarySize(m);
    const group =
      legacy?.group ||
      (/pocket/i.test(row.category) ? 'pocket' : /neckline|collar/i.test(row.category) ? 'neck' : 'motif');
    return indexCatalogItem({
      id,
      legacy,
      hiddenFromLibrary: !!edit?.hidden,
      name: edit?.name || legacy?.name || row.title,
      group,
      ss,
      source: row.id.startsWith('upload-') ? 'upload' : 'bundle',
      file: row.source,
      collection: edit?.category || legacy?.collection || row.category,
      keywords: (edit?.name || row.title) + ' ' + (edit?.category || row.category) + ' ' + row.id,
      count: row.count,
      pitch: sizes[ss] + m.safeGap,
      w: m.ow,
      h: m.oh,
      metrics4: m,
      audit: row.group,
      review: row.quality,
      get pts() {
        return decodeCatalogPoints(row);
      },
    });
  });
  for (const item of rows) {
    const pos = catalog.indexOf(item.id);
    // Keep lookup by key for older saved recipes, without exposing hidden
    // designs in galleries, favourites, or similarity search.
    if (item.hiddenFromLibrary && pos !== -1) catalog.splice(pos, 1);
    if (!item.hiddenFromLibrary && pos === -1) catalog.push(item.id);
    lib[item.id] = item;
  }
}

function openCatalogStore() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('rhinestone-studio2-library', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('library', { keyPath: 'id' });
    req.onsuccess = () => {
      catalogStore = req.result;
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
}
function catalogTransaction(records) {
  return new Promise((resolve, reject) => {
    const tx = catalogStore.transaction('library', records ? 'readwrite' : 'readonly');
    const store = tx.objectStore('library');
    const query = records ? null : store.getAll();
    if (records)
      for (const record of records) {
        if (record.remove) store.delete(record.id);
        else store.put(record);
      }
    tx.oncomplete = () => resolve(query?.result);
    tx.onabort = () => reject(tx.error);
  });
}
function registerOwnDesign(record) {
  const { id, name, pts } = record;
  if (
    !/^own-[a-z0-9]+$/i.test(id) ||
    !Array.isArray(pts) ||
    !pts.length ||
    pts.length > 300000 ||
    pts.some(
      ([x, y, c, s, d]) =>
        !Number.isFinite(x + y + d) || d <= 0 || d > 30 || !Object.hasOwn(sizes, s) || !/^#[a-f0-9]{6}$/i.test(c)
    )
  )
    return;
  const m = measureCatalog(pts),
    ss = catalogPrimarySize(m);
  if (!Object.hasOwn(lib, id)) catalog.unshift(id);
  lib[id] = indexCatalogItem({
    id,
    name,
    source: 'own',
    group: 'own',
    collection: 'Mina motiv',
    ss,
    w: m.ow,
    h: m.oh,
    pts,
    metrics4: m,
    pitch: sizes[ss] + m.safeGap,
  });
}
let privateFaces20, privateCatalog20, localCatalog20;
async function waitForTextAndMotifs20(x) {
  if (!x || !Array.isArray(x.objects)) return;
  const layers = layerTree(both4(x));
  // Files with embedded text layouts and point layers are self-contained.
  if (layers.some((o) => missingStoneFace20(o) && !hasSavedText20(o))) await privateFaces20;
  if (layers.some((o) => o.type === 'motif' && /^(private|bundle)-/.test(o.key))) await privateCatalog20;
  if (layers.some((o) => o.type === 'motif' && o.key?.startsWith('own-'))) await localCatalog20;
}
async function loadPrivateCatalog() {
  const state = document.documentElement.dataset;
  state.libraryState = 'loading';
  const local = async () => {
    try {
      await openCatalogStore();
      for (const item of await catalogTransaction()) {
        if (item.id.startsWith('own-')) registerOwnDesign(item);
        else if (/^list-[a-z0-9]+$/i.test(item.id) && Array.isArray(item.ids))
          catalogCollections.set(item.id, item);
      }
    } catch {
      catalogNotice = 'Det går inte att läsa egna motiv och samlingar i den här webbläsaren.';
    }
  };
  localCatalog20 = local();
  const refresh = () => {
    if ($('#inline') || drag || !$('header .doc')) return;
    // Loading the catalog must not replace an input the user is typing in.
    // Backspace would then be dispatched to the canvas as a layer deletion.
    const active = document.activeElement;
    const editing = active?.matches('input,textarea,select,[contenteditable=true]');
    const faces = $('.faceGrid');
    if (faces) {
      const currentFace = $('#addText20')?.dataset.act?.slice(5);
      if (currentFace && Object.hasOwn(stoneFonts, currentFace)) lastFace4 = currentFace;
      if (editing) {
        faces.innerHTML = faceCards();
        paint();
        return;
      }
    }
    if ((editing || gallery) && isLib()) {
      const area = $(gallery ? '#dialog #results' : '#drawer #results');
      if (area) {
        area.innerHTML = cards();
        thumbs();
      }
    }
    if (!editing) render();
    paint();
  };
  const installed = document.documentElement.dataset.private === 'yes';
  const supportsUploads = document.documentElement.dataset.adminLibrary === 'yes';
  if (!installed && !supportsUploads) {
    await localCatalog20;
    state.libraryState = catalogNotice ? 'partial' : 'ready';
    refresh();
    return;
  }
  catalogNotice = installed
    ? 'Hämtar originalmallar och alfabet… Du kan arbeta under tiden.'
    : 'Hämtar uppladdade mallar… Du kan arbeta under tiden.';
  const resource = async (file) => {
    const response = await fetch(studioRoot + '/design-library/studio2/' + file + '.json', {
      signal: AbortSignal.timeout(12000), cache: 'no-store'
    });
    if (!response.ok) throw Error('Saknar resurs');
    return response.json();
  };
  const manifest = installed ? resource('catalog').catch(() => null) : null;
  const admin = supportsUploads
    ? readStudioLibrary((url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(12000) }))
    : { overlay: null, uploads: [], failed: false };
  privateFaces20 = !installed ? Promise.resolve(false) : resource('pack').then((pack) => {
    if (!pack.stoneFonts || !Object.keys(pack.stoneFonts).length || !Array.isArray(pack.localSVG))
      throw Error('Ofullständigt resurspaket');
    Object.assign(stoneFonts, pack.stoneFonts);
    Object.assign(wearAssets, pack.wearAssets);
    localSVG.push(...pack.localSVG);
    catalogLoad(true);
    refreshFaces20();
    cache.clear();
    refresh();
    return true;
  }).catch(() => false);
  privateCatalog20 = Promise.all([privateFaces20, manifest, admin]).then(([faces, payload, changes]) => {
    const warnings = [];
    const valid = payload?.version === 1 && Array.isArray(payload.designs);
    if (installed && !valid) warnings.push('Det privata biblioteket kunde inte läsas.');
    if (installed && !faces) warnings.push('Privata alfabet och plagg saknas.');
    registerCatalog({ version: 1, designs: [...(valid ? payload.designs : []), ...changes.uploads] }, changes.overlay);
    if (changes.failed) warnings.push('Alla biblioteksändringar kunde inte hämtas.');
    catalogNotice = warnings.join(' ');
  }).catch(() => {
    catalogNotice = 'Det privata biblioteket kunde inte läsas. Studio-motiven går fortfarande att använda.';
  });
  await Promise.all([privateCatalog20, localCatalog20]);
  state.libraryState = catalogNotice ? 'partial' : 'ready';
  if (catalogNotice) {
    catalogNotice += ' Ladda om för att försöka igen.';
    toast(catalogNotice);
  }
  refresh();
}

function catalogList() {
  return panel === 'shape'
    ? Object.keys(shapes)
    : catalog.filter((id) => panel !== 'pattern' || !['pocket', 'motif', 'neck', 'own'].includes(lib[id].group));
}
function nativeMatches4(id, tokens, allCollections = false) {
  const d = lib[id],
    q = collectionFilter,
    list = catalogCollections.get(q.collection);
  return (
    (!cat || d?.group === cat) &&
    (!favOnly || fav.includes(id)) &&
    (!q.source || d?.source === q.source) &&
    (!q.quality || d?.quality === q.quality) &&
    (allCollections || !q.collection || (list ? list.ids.includes(id) : d?.collection === q.collection)) &&
    (!q.size || d?.metrics4?.sizes[q.size]) &&
    (!q.tag || d?.tags.includes(q.tag)) &&
    tokens.every((t) => (d?.index || collectionFold(shapes[id])).includes(t))
  );
}
function filtered() {
  const tokens = collectionFold(search.trim()).split(/\s+/);
  const list = catalogList().filter((id) => catalogMatches(id, tokens));
  if (panel !== 'shape' && collectionFilter.order)
    list.sort((a, b) =>
      collectionFilter.order === 'az'
        ? lib[a].name.localeCompare(lib[b].name, 'sv')
        : (lib[a].count - lib[b].count) * (collectionFilter.order === 'few' ? 1 : -1)
    );
  return list;
}
function nativeFilters4() {
  const q = collectionFilter,
    items = catalogList().map((id) => lib[id]);
  const choices = (key) =>
    Object.fromEntries(
      [...new Set(items.flatMap((o) => o[key]))]
        .sort((a, b) => a.localeCompare(b, 'sv', { numeric: true }))
        .map((x) => [x, x])
    );
  function pick(key, label, values, extra = '') {
    return (
      '<label>' +
      label +
      '<select data-cfilter="' +
      key +
      '" aria-label="' +
      label +
      '">' +
      options(values, q[key]) +
      extra +
      '</select></label>'
    );
  }
  const custom = Object.fromEntries([...catalogCollections].map(([id, list]) => [id, list.name]));
  const collections =
    (catalogCollections.size
      ? '<optgroup label="Egna samlingar">' + options(custom, q.collection) + '</optgroup>'
      : '') +
    '<optgroup label="Bibliotek">' +
    options(choices('collection'), q.collection) +
    '</optgroup>';
  const ss = Object.fromEntries(Object.keys(sizes).map((s) => [s, s]));
  const { name, w, h } = fitZone4();
  const active =
    q.open ||
    q.collection ||
    q.tag ||
    q.size ||
    q.order ||
    cat ||
    q.fit ||
    q.stock ||
    q.maxW ||
    q.maxH ||
    q.version;
  const dimension = (key, label) =>
    '<label>' +
    label +
    ' (mm)<input type="text" inputmode="decimal" placeholder="Valfri" data-cfilter="' +
    key +
    '" value="' +
    e(q[key]) +
    '"></label>';
  return (
    '<div class="catalogControls"><label class="search">' +
    I('Search') +
    '<input id="query" type="search" value="' +
    e(search) +
    '" placeholder="Sök motiv, fil eller tagg" aria-label="Sök i biblioteket"></label>' +
    '<button class="findPic5" data-find-pic5 type="button" aria-label="Sök med bild" title="Sök med bild">' +
    I('ImagePlus') +
    '<span>Sök med bild</span></button>' +
    '<div class="catalogSource"><select aria-label="Källa" data-cfilter="source">' +
    options({ '': 'Alla källor', ...catalogSourceNames }, q.source) +
    '</select>' +
    btn('favorites', 'Heart', 'Favoriter', favOnly ? 'active liked' : '', 'aria-pressed="' + favOnly + '"') +
    btn(
      'catalogFilters',
      'SlidersHorizontal',
      'Filter och sortering',
      active ? 'active' : '',
      'aria-expanded="' + q.open + '"'
    ) +
    '</div>' +
    '<div class="catalogType"><select aria-label="Kvalitet" data-cfilter="quality">' +
    options({ '': 'Alla kvaliteter', ...catalogQualityNames }, q.quality) +
    '</select>' +
    '<select aria-label="Prova storlek" data-cfilter="testSS">' +
    options({ '': 'Prova SS', ...ss }, q.testSS) +
    '</select></div></div>' +
    '<div class="catalogExtras" ' +
    (q.open ? '' : 'hidden') +
    '>' +
    '<label>Användningsområde<select id="category" aria-label="Användningsområde">' +
    options(
      {
        '': panel === 'library' ? 'Alla kategorier' : 'Alla mönster',
        ...Object.fromEntries(Object.entries(names).filter(([k]) => items.some((o) => o.group === k))),
      },
      cat
    ) +
    '</select></label>' +
    pick('collection', 'Samling', { '': 'Alla samlingar' }, collections) +
    pick('tag', 'Tagg', { '': 'Alla taggar', ...choices('tags') }) +
    pick('size', 'Grundstorlek', { '': 'Alla storlekar', ...ss }) +
    pick('order', 'Sortera', { '': 'Utvalt', az: 'Namn A–Ö', few: 'Färst stenar', many: 'Flest stenar' }) +
    pick('fit', 'Passform', {
      '': 'Alla mått',
      yes: 'Ryms på ' + name.toLocaleLowerCase('sv-SE'),
      no: 'Behöver mer plats',
    }) +
    pick('stock', 'Stenlager', { '': 'Alla', yes: 'Storleken finns i lager' }) +
    pick('version', 'Infoga som', { '': 'Enligt filter', minimum: 'Minsta säkra mått' }) +
    dimension('maxW', 'Max bredd') +
    dimension('maxH', 'Max höjd') +
    '<small class="measure4">' +
    e(name) +
    ' · ' +
    fmt(w) +
    ' × ' +
    fmt(h) +
    ' mm<br>Prova SS, maxmått och Ryms infogar en anpassad kopia. Alla stenar behålls. Kontrollera i Produktion.</small></div>'
  );
}
function galleryCollections() {
  if (!gallery || panel === 'shape') return '';
  const tokens = collectionFold(search.trim()).split(/\s+/);
  const list = catalogList().filter((id) => catalogMatches(id, tokens, true));
  const pick = collectionFilter.collection;
  const groups = new Map();
  for (const id of list) {
    const key = lib[id].collection;
    groups.set(key, (groups.get(key) || 0) + 1);
  }
  if (pick && !groups.has(pick) && !catalogCollections.has(pick)) groups.set(pick, 0);
  if (groups.size < 2 && !pick && !catalogCollections.size) return '';
  const visible = new Set(list);
  const custom = [...catalogCollections].map(([id, v]) => [id, v.ids.filter((x) => visible.has(x)).length]);
  const choices = [['', list.length], ...custom, ...[...groups].sort(([a], [b]) => a.localeCompare(b, 'sv'))];
  return (
    '<div class="catalogStrip" aria-label="Samlingar"><b>Samlingar</b>' +
    choices
      .map(
        ([name, total]) =>
          '<button data-collection-pick="' +
          e(name) +
          '" aria-pressed="' +
          (pick === name) +
          '">' +
          e(catalogCollections.get(name)?.name || name || 'Alla') +
          '<span>' +
          total +
          '</span></button>'
      )
      .join('') +
    '</div>'
  );
}
document.addEventListener('click', (ev) => {
  const choice = ev.target.closest('[data-collection-pick]');
  if (!choice) return;
  const pick = $('dialog [data-cfilter=collection]');
  if (!pick) return;
  pick.value = choice.dataset.collectionPick;
  pick.dispatchEvent(new Event('input', { bubbles: true }));
  $('dialog .catalogStrip [aria-pressed=true]')?.focus({ preventScroll: true });
});
function galleryBody() {
  if (panel === 'shape') return '<div class="scroll" id="results">' + cards() + '</div>';
  return catalogFilters() + '<div class="scroll" id="results">' + cards() + '</div>';
}
function catalogCredit(d, o) {
  if (!d || !d.tags)
    return o?.catalogId ? '<div class="catalogCredit">Inbäddade stenar från biblioteket</div>' : '';
  const meta = d.review,
    origin = catalogSourceNames[d.source];
  const detail = meta
    ? '<div>' +
      meta.overlaps +
      ' överlapp · ' +
      meta.tight +
      ' täta par · ' +
      meta.unknownHoles +
      ' okända hål i originalet</div>'
    : '';
  return (
    '<details class="catalogCredit"><summary>' +
    e(origin) +
    ' · ' +
    e(names[d.group]) +
    '</summary><div>' +
    e(d.collection) +
    ' · ' +
    e(catalogQualityNames[d.quality]) +
    '</div>' +
    detail +
    '<div>' +
    d.tags.map((x) => '#' + e(x)).join(' ') +
    '</div>' +
    (d.file ? '<small>' + e(d.file) + '</small>' : '') +
    '</details>'
  );
}

function redrawCatalog(keepScroll = true) {
  const pos = keepScroll ? $('#results')?.scrollTop || 0 : 0;
  if (gallery) dialog(replacing ? 'Ersätt markerat motiv' : rail[panel][1], galleryBody(), 'wide');
  else render();
  const area = $('#results');
  if (area) area.scrollTop = pos;
  thumbs();
}
function catalogEditor(title, body, saveRecord, submit = 'Spara') {
  const modal = document.createElement('dialog'),
    previous = document.activeElement;
  modal.className = 'catalogEditor';
  modal.setAttribute('aria-label', title);
  modal.innerHTML =
    '<form><div class="heading"><h2>' +
    e(title) +
    '</h2><button type="button" aria-label="Stäng">' +
    I('X') +
    '</button></div>' +
    '<section>' +
    body +
    '<small>Egna motiv och samlingar sparas i den här webbläsaren på den här adressen.</small>' +
    '<p role="alert"></p><button class="primary" type="submit">' +
    e(submit) +
    '</button></section></form>';
  document.body.append(modal);
  const form = modal.querySelector('form'),
    submitButton = form.querySelector('[type=submit]');
  modal.querySelector('[aria-label="Stäng"]').onclick = () => modal.close();
  modal.onkeydown = (ev) => ev.stopPropagation();
  modal.onclose = () => {
    modal.remove();
    if (previous?.isConnected) previous.focus({ preventScroll: true });
  };
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    submitButton.disabled = true;
    try {
      if (!catalogStore) throw Error('Lokal lagring är inte tillgänglig.');
      await saveRecord(new FormData(form));
      modal.close();
    } catch (err) {
      form.querySelector('[role=alert]').textContent =
        err.name === 'QuotaExceededError'
          ? 'Lagringen är full. Frigör utrymme och försök igen.'
          : err.message || 'Kunde inte spara.';
    } finally {
      submitButton.disabled = false;
    }
  };
  modal.showModal();
  return modal;
}
function showCatalogSection(source = '', collection = '') {
  resetCollections();
  Object.assign(collectionFilter, { source, collection });
  cat = search = '';
  favOnly = false;
  panel = 'library';
  redrawCatalog(false);
}
function saveOwnDesign() {
  const selected = current().filter((o) => !o.hidden);
  const layers = sel.length ? selected : visible();
  const ps = layers.flatMap(points);
  if (!ps.length) return toast('Markera ett motiv med stenar eller visa ett lager.');
  const box = cutBounds4(ps);
  if (Math.max(box.w, box.h) > 1200 || ps.length > 300000)
    return toast(
      'Markera en mindre del. Ett eget motiv får vara högst 1 200 mm och innehålla högst 300 000 stenar.'
    );
  const title = String(layers.length === 1 ? layers[0].name || doc.name : doc.name);
  const pts = ps.map((p) => [p.x - box.x - box.w / 2, p.y - box.y - box.h / 2, p.color, p.ss, p.d]);
  const data =
    '<label>Namn<input name="name" maxlength="80" required autofocus value="' +
    e(title.slice(0, 80)) +
    '"></label><p>' +
    (selected.length ? 'Markeringen' : 'Alla synliga lager på den här sidan') +
    ' sparas som ett nytt motiv med ' +
    ps.length +
    ' stenar, ' +
    fmt(box.w) +
    ' × ' +
    fmt(box.h) +
    ' mm. Du kan redigera stenarna när du lägger in motivet igen.</p>';
  catalogEditor('Spara egen design', data, async (form) => {
    const name = form.get('name').trim();
    if (!name) throw Error('Ange ett namn.');
    const record = { id: 'own-' + uid(), name, pts };
    await catalogTransaction([record]);
    registerOwnDesign(record);
    showCatalogSection('own');
  });
}
function assignCatalogCollections(id) {
  const item = lib[id];
  const checks = [...catalogCollections.values()]
    .map(
      (list) =>
        '<label class="catalogCheck"><input type="checkbox" name="list" value="' +
        e(list.id) +
        '" ' +
        (list.ids.includes(id) ? 'checked' : '') +
        '>' +
        e(list.name) +
        '</label>'
    )
    .join('');
  const body =
    '<b>' +
    e(item.name) +
    '</b>' +
    checks +
    '<label>Ny samling<input name="name" maxlength="60" placeholder="Namn på samling" ' +
    (!checks ? 'required autofocus' : '') +
    '></label>';
  const modal = catalogEditor('Lägg i samling', body, async (form) => {
    const selected = new Set(form.getAll('list')),
      name = form.get('name').trim();
    if (!name && !checks) throw Error('Ange ett namn.');
    if (name && [...catalogCollections.values()].some((list) => collectionFold(list.name) === collectionFold(name)))
      throw Error('Namnet används redan. Markera samlingen i listan.');
    const changes = [];
    for (const list of catalogCollections.values()) {
      if (selected.has(list.id) !== list.ids.includes(id))
        changes.push({
          ...list,
          ids: selected.has(list.id) ? [...list.ids, id] : list.ids.filter((key) => key !== id),
        });
    }
    if (name) changes.push({ id: 'list-' + uid(), name, ids: [id] });
    if (changes.length) await catalogTransaction(changes);
    for (const list of changes) catalogCollections.set(list.id, list);
    redrawCatalog();
    toast(name ? 'Sparat i ' + name : 'Samlingar uppdaterade');
  });
  if (item.source === 'own') {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Ta bort egen design';
    remove.onclick = () => {
      modal.close();
      catalogEditor(
        'Ta bort egen design',
        '<p>Vill du ta bort ”' +
          e(item.name) +
          '” ur biblioteket och dina samlingar? Projekt där motivet redan finns påverkas inte.</p>',
        async () => {
          const changes = [...catalogCollections.values()]
            .filter((list) => list.ids.includes(id))
            .map((list) => ({ ...list, ids: list.ids.filter((key) => key !== id) }));
          await catalogTransaction([...changes, { id, remove: true }]);
          for (const list of changes) catalogCollections.set(list.id, list);
          delete lib[id];
          catalog.splice(catalog.indexOf(id), 1);
          if (fav.includes(id)) {
            fav = fav.filter((key) => key !== id);
            save();
          }
          redrawCatalog();
        },
        'Ta bort design'
      );
    };
    modal.querySelector('section').append(remove);
  }
}
function manageCatalogCollections() {
  const groups = [...catalogCollections.values()];
  if (!groups.length) return toast('Välj mappikonen på ett motiv för att skapa din första samling.');
  const modal = catalogEditor(
    'Egna samlingar',
    '<label>Samling<select name="list">' +
      options(
        Object.fromEntries(groups.map((list) => [list.id, list.name + ' · ' + list.ids.length])),
        collectionFilter.collection
      ) +
      '</select></label><label>Namn<input required name="name" maxlength="60"></label>' +
      '<label class="catalogCheck"><input type="checkbox" name="remove">Ta bort samlingen men behåll motiven</label>',
    async (form) => {
      const id = form.get('list'),
        name = form.get('name').trim(),
        remove = !!form.get('remove');
      if (!name) throw Error('Ange ett namn.');
      if (!remove && groups.some((group) => group.id !== id && collectionFold(group.name) === collectionFold(name)))
        throw Error('Namnet används redan.');
      const record = { ...catalogCollections.get(id), name, remove };
      await catalogTransaction([record]);
      if (remove) catalogCollections.delete(id);
      else catalogCollections.set(id, record);
      showCatalogSection('', remove ? '' : id);
    },
    'Spara och visa'
  );
  const list = modal.querySelector('select');
  list.onchange = () => {
    modal.querySelector('[name=name]').value = catalogCollections.get(list.value).name;
    modal.querySelector('[name=remove]').checked = false;
  };
  list.onchange();
}

document.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-catalog-action]');
  if (!btn || btn.disabled) return;
  const action = btn.dataset.catalogAction;
  if (action === 'own') return saveOwnDesign();
  if (action === 'list') return assignCatalogCollections(btn.dataset.id);
  if (action === 'manage') return manageCatalogCollections();
  if (action === 'next' || action === 'previous') {
    catalogPage += action === 'next' ? 1 : -1;
    const area = $('#results');
    area.innerHTML = cards();
    area.scrollTop = 0;
    thumbs();
    area.querySelector('[data-drag]')?.focus({ preventScroll: true });
  }
});
