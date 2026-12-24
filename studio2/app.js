'use strict';
const $ = (s) => document.querySelector(s),
  $$ = (s) => Array.from(document.querySelectorAll(s)),
  e = (s) => String(s ?? '').replace(/[<>"'&]/g, (z) => '&#' + z.charCodeAt(0) + ';'),
  I = (k) => icons[k] || '',
  uid = () => Math.random().toString(36).slice(2, 12),
  fmt = (n) => round(n).toLocaleString('sv-SE');
const button = (act, ico, label = '', title = label, cls = '', attrs = '') =>
  '<button type="button" class="' +
  cls +
  '" data-act="' +
  act +
  '" title="' +
  e(title) +
  '" aria-label="' +
  e(title) +
  '" ' +
  attrs +
  '>' +
  I(ico) +
  (label ? '<span>' + e(label) + '</span>' : '') +
  '</button>';
const btn = (a, i, t, c = '', atr = '') => button(a, i, '', t, c, atr),
  pill = (a, t, on, i) => button(a, i, t, t, on ? 'active' : '', 'aria-pressed="' + !!on + '"');
const colors = { jeans: '#365776', tee: '#eeeae2', hoodie: '#292739', blank: '#191b32' },
  storage = 'rhinestone-studio-proto-v2',
  $dialog = $('#dialog');
window.maskImages = {};
const shapes = {
  heart: 'Hjärta',
  star: 'Stjärna',
  circle: 'Cirkel',
  rect: 'Rektangel',
  diamond: 'Diamant',
  bolt: 'Blixt',
  flower: 'Blomma',
  crescent: 'Måne',
};
const fills = {
  outline: 'Kontur',
  double: 'Dubbel kontur',
  hex: 'Bikaka',
  solid: 'Raka rader',
  scatter: 'Strössel',
  fade: 'Toning',
};
const names = {
  pocket: 'Bakfickor',
  repeat: 'Sömlösa',
  denim: 'Heltäckande',
  bandana: 'Bandana',
  trim: 'Bårder',
  basic: 'Grundmönster',
};
catalogLoad();
const catalog = [
  ...new Set([
    'glasswing',
    'devil-heart',
    'satin-tail',
    'puppy',
    'echo-star',
    'visitor',
    'angel',
    'cherry-bomb',
    'heart-net',
    'sweet-wing',
    'royal',
    'wyrm',
    'tongue',
    'bones',
    'flower-check',
    'inferno',
    ...Object.keys(lib),
  ]),
];
const base = (type, name, other = {}) => ({
  id: uid(),
  type,
  name,
  x: 0,
  y: 0,
  a: 0,
  w: 110,
  h: 110,
  ss: 'SS6',
  gap: 0.88,
  color: palette[0],
  original: true,
  fill: 'outline',
  ...other,
});
function sample() {
  return {
    name: 'Midnight Wings',
    w: 159,
    h: 154,
    bg: '#191b32',
    kind: 'jeans',
    side: 'back',
    tone: colors.jeans,
    dx: -106,
    dy: 185,
    objects: [
      base('motif', 'Stjärnglans', { key: 'spark', x: -52, y: 9, w: 18, h: 23, a: 0 }),
      base('motif', 'Stjärnglans', { key: 'spark', x: 52, y: 9, w: 18, h: 23, a: 0 }),

      base('text', 'ANGEL', {
        text: 'ANGEL',
        font: 'Strass',
        bold: false,
        tracking: 4,
        arc: 0,
        w: 99,
        h: 26,
        y: 36.5,
        fill: 'outline',
        gap: 0.64,
      }),
      base('motif', 'Lunafjäril', { key: 'luna', w: 106, h: 72, y: -14, gap: 0.63 }),
    ],
  };
}
function demoDocument20() {
  // This example uses a larger back pocket than the estimated jeans preset.
  const d = sample();
  d.measure4 = Object.fromEntries(
    ['pL', 'pR'].map((key) => [
      'jeans-back-' + key,
      { w: 133, h: 112, margin: 3, x: key === 'pL' ? -0.55 : 0.55, y: 2.3 },
    ])
  );
  return d;
}
let doc = demoDocument20(),
  sel = [],
  hist = [],
  future = [],
  panel = '',
  mode = 'design',
  tool = 'select',
  beforePan20 = 'select',
  search = '',
  cat = '',
  fav = [],
  favOnly = false,
  view = { zoom: 1, x: 0, y: 0 },
  lockRatio = true,
  mini = false,
  rightOpen = false,
  showGrid = true,
  snap = true,
  saveState = 'Lokalt',
  pendingText20 = null,
  timer,
  drag = null,
  mat = 290,
  plan = null,
  focusPocket = false,
  brush = {
    ss: 'SS6',
    gap: 1.2,
    color: palette[0],
    kind: 'pen',
    radius: 6,
    smooth: 65,
    bend: 30,
    avoid: true,
    selected: false,
    sym: false,
  },
  hover = null,
  vp = {},
  clip = null,
  moveKey = false,
  savedScroll = {},
  assetMap = {},
  wide = false,
  gallery = false;
const current = () => doc.objects.filter((o) => sel.includes(o.id)),
  one = () => current().at(-1),
  canFill = (o) => !isStoneText(o) && ['image', 'text', 'shape'].includes(o?.type),
  visible = () => doc.objects.filter((o) => !o.hidden),
  all = () => visible().flatMap(points),
  small = () => innerWidth <= 970;
function toast(m) {
  const tip = $('#toast') || document.createElement('div');
  tip.id = 'toast';
  tip.setAttribute('role', 'status');
  ($dialog.open ? $dialog : document.body).append(tip);
  tip.textContent = m;
  tip.className = 'on';
  clearTimeout(timer);
  timer = setTimeout(() => (tip.className = ''), 3300);
}
const pack = () => JSON.stringify([doc, sel]);
function snapshot() {
  hist.push(pack());
  if (hist.length > 65) hist.shift();
  future = [];
}
function usedAssets() {
  return {
    ...(doc.photo ? { [doc.photo]: assetMap[doc.photo] } : {}),
    ...Object.fromEntries(
      layerTree(both4(doc))
        .filter((o) => o.image)
        .map((o) => [o.image, assetMap[o.image]])
    ),
  };
}
function update() {
  save();
  render();
}
// The canvas history edits geometry. Hole approvals and inventory belong to
// the active project and are edited independently in Production.
function restoreCanvas4(saved) {
  const production = doc.prod4;
  [doc, sel] = JSON.parse(saved);
  if (production === undefined) delete doc.prod4;
  else doc.prod4 = production;
}
function undo(redo = false) {
  linkMemory4.clear();
  let a = redo ? future : hist,
    b = redo ? hist : future;
  if (!a.length) return;
  b.push(pack());
  restoreCanvas4(a.pop());
  if (mode === 'garment' && wearId(doc) === 'blank') {
    mode = 'design';
    fitAll();
  }
  update();
}
function change(fn) {
  snapshot();
  fn();
  update();
}
function group(o) {
  return o.group
    ? doc.objects.filter((t) => t.group === o.group && !t.hidden && !t.locked).map((t) => t.id)
    : [o.id];
}
function pick(o, more = false) {
  if (!o) sel = [];
  else if (o.locked) sel = [o.id];
  else if (more && current().some((t) => t.locked)) sel = group(o);
  else {
    let ids = group(o);
    sel = more ? (sel.includes(o.id) ? sel.filter((i) => !ids.includes(i)) : [...new Set([...sel, ...ids])]) : ids;
  }
}
function setprop(key, value) {
  let list = current().filter((o) => !o.locked);
  const before = ['x', 'y'].includes(key) ? list.map((o) => [o, o.x, o.y]) : null;
  for (const o of list) {
    if ((key === 'w' || key === 'h') && lockRatio) {
      let k = key === 'w' ? 'h' : 'w';
      o[k] = clamp((o[k] * value) / o[key], 2, 1200);
    }
    if (o.seam4 && ['ss', 'gap'].includes(key)) {
      respaceSeam4(o, key, value);
      continue;
    }
    if (o.rawLine && ['bend', 'smooth'].includes(key)) {
      adjustStroke(o, key, value);
      continue;
    }
    if (
      o.type === 'text' &&
      ['text', 'font', 'ss', 'gap', 'tracking', 'arc'].includes(key) &&
      setStoneProperty(o, key, value)
    )
      continue;
    if (key === 'text') {
      o.name = value || 'Text';
    }
    if (key === 'ss' && o.type === 'stroke' && o.pts && !o.path) {
      o.sourceSS20 ??= o.ss;
      o.sizeOverride20 = true;
    }
    if (key === 'color') {
      o.original = false;
      delete o.inkMap;
    }
    if (o.policy === 'fitted4' && key === 'gap') delete o.policy;
    if (key === 'ss' && o.type === 'motif' && lib[o.key])
      o.gap = round(Math.max(0.52, (o.gap * sizes[value]) / sizes[o.ss]));
    o[key] = value;
  }
  if (before) rememberMove20(before);
}
function motif(id) {
  if (shapes[id] && (panel === 'shape' || !lib[id]))
    return base('shape', shapes[id], { shape: id, w: 105, h: id === 'rect' ? 76 : 105 });
  const d = lib[id];
  return base('motif', d.name, { key: id, w: d.w, h: d.h, ss: d.ss, gap: Math.max(0.51, d.pitch - sizes[d.ss]) });
}
// Atelier stones can extend outside nominal frames after individual edits.
// Test the requested placement first and preserve relative positions on retry.
function atelierMove20(layers, dx, dy) {
  const others = visible().flatMap(points);
  if (!others.length) return { dx, dy };
  const stones = layers.flatMap(points);
  const before = cutClearance4(others, gap20).conflicts;
  const clear = () => {
    const moved = stones.map(p => ({ ...p, x: p.x + dx, y: p.y + dy }));
    return cutClearance4([...others, ...moved], gap20).conflicts === before;
  };
  if (!clear()) {
    const box = cutBounds4(others);
    dx = box.x + box.w + 8 - cutBounds4(stones).x;
    if (!clear()) return null;
  }
  return { dx, dy };
}
function insert(o, pt, extra) {
  if (pt) {
    o.x = pt.x;
    o.y = pt.y;
  } else if (mode === 'garment') {
    const [, x, y] = wearTarget(doc, o.w, o.h);
    o.x = x - doc.dx;
    o.y = y - doc.dy;
  } else vacantPosition(o);
  if (o.atelier) {
    const move = atelierMove20([o], 0, 0);
    if (!move) return false;
    o.x += move.dx;
    o.y += move.dy;
  }
  snapshot();
  o.zone = zoneKey4(doc);
  doc.objects.push(o);
  sel = [o.id];
  tool = 'select';
  if (extra) {
    Object.assign(extra, { x: o.x, y: o.y, zone: o.zone });
    doc.objects.push(extra);
    sel.push(extra.id);
  }
  if ($dialog.open) $dialog.close();
  if (small() || (!pinned4 && isLib())) {
    panel = '';
    rightOpen = false;
  }
  if (mode === 'preview') mode = 'design';
  if (mode === 'design' && (o.w > doc.w || o.h > doc.h)) {
    doc.w = Math.max(doc.w, Math.ceil(o.w + 20));
    doc.h = Math.max(doc.h, Math.ceil(o.h + 20));
    resetView();
  }
  if (!pt && mode === 'design') {
    if (small()) render();
    fitAll();
  }
  update();
}
function duplicate(objs, delta = 10, mirror = false) {
  const ids = new Map();
  const list = objs.map((o) => ({
    ...structuredClone(o),
    id: uid(),
    locked: false,
    hidden: false,
    group: o.group ? (ids.get(o.group) ?? ids.set(o.group, uid()).get(o.group)) : null,
    x: mirror ? -o.x - 2 * doc.dx : o.x + delta,
    y: mirror ? o.y : o.y + delta,
    a: mirror ? -o.a : o.a,
    flip: mirror && o.type !== 'text' ? !o.flip : o.flip,
  }));
  for (const t of list) {
    delete t.link4;
    delete t.tiles4;
    delete t.attach;
    t.zone = zoneKey4(doc);
  }
  matchCopies4(objs, list);
  doc.objects.push(...list);
  sel = list.map((o) => o.id);
  return list;
}
function bounds(obs) {
  let x = Infinity,
    y = Infinity,
    x2 = -Infinity,
    y2 = -Infinity;
  for (const o of obs)
    for (let i of [-1, 1])
      for (let j of [-1, 1]) {
        const [a, b] = world(o, (i * o.w) / 2, (j * o.h) / 2);
        x = Math.min(x, a);
        y = Math.min(y, b);
        x2 = Math.max(x2, a);
        y2 = Math.max(y2, b);
      }
  return { x: (x + x2) / 2, y: (y + y2) / 2, w: x2 - x, h: y2 - y, a: 0 };
}
function resetView() {
  view = { x: 0, y: 0, zoom: 1 };
}
function workArea() {
  const base = { x: 0, y: 0, w: doc.w, h: doc.h, a: 0 };
  const items = visible();
  if (!items.length) return base;
  const bb = bounds(items);
  const area = bounds([base, bb]);
  if (area.w > doc.w + 0.01 || area.h > doc.h + 0.01) return bounds([base, { ...bb, w: bb.w + 16, h: bb.h + 16 }]);
  return base;
}
function fitAll() {
  resetView();
  if (mode === 'garment' || onCloth5() || !visible().length) return;
  const b = workArea();
  measure();
  view.zoom = clamp(
    Math.min((vp.W - (small() ? 36 : 86)) / b.w, (vp.H - (small() ? 110 : 134)) / b.h) / vp.z,
    0.05,
    1
  );
  view.x = -b.x * vp.z * view.zoom;
  view.y = -b.y * vp.z * view.zoom;
}
const rail = {
  select: ['MousePointer2', 'Markera'],
  library: ['LibraryBig', 'Bibliotek'],
  atelier: ['WandSparkles', 'AI & motiv'],
  text: ['Type', 'Text'],
  shape: ['Shapes', 'Former'],
  pattern: ['Grid2X2', 'Mönster'],
  image: ['Upload', 'Ladda upp'],
  draw: ['PenTool', 'Rita'],
  stones: ['Gem', 'Stenar'],
};
$('#app').innerHTML =
  '<header></header><main><nav id="rail"></nav><section id="drawer"></section><div class="board"><div id="bar"></div><section id="stage" aria-label="Arbetsyta"><div id="field"></div><svg id="cloth" xmlns="http://www.w3.org/2000/svg"></svg><canvas id="canvas" tabindex="0" aria-label="Designyta"></canvas><div id="overlay"></div><div id="hud"></div></section></div><aside id="right"></aside></main><footer></footer>';
const stage = $('#stage'),
  canvas = $('#canvas');
let ctx = canvas.getContext('2d');
function render() {
  drawRefresh4();
  const beforeFocus = focusToken4();
  resetFast5();
  let dr = $('#drawer'),
    right = $('#right');
  const scroll = dr.querySelector('.scroll');
  if (scroll) savedScroll[dr.dataset.panel] = scroll.scrollTop;
  const selectionKey = mode + ':' + sel.join(','),
    rtop = right.dataset.key === selectionKey ? right.querySelector('.props')?.scrollTop || 0 : 0,
    ltop = right.querySelector('.layers')?.scrollTop || 0;
  $('#app').className =
    (panel ? 'drawer ' : '') +
    (rightOpen ? 'inspector ' : '') +
    (mini ? 'minimal ' : '') +
    (mode === 'preview' ? 'preview ' : '');
  $('header').innerHTML =
    '<div class="project">' +
    btn('home20', 'Gem', 'Start och senaste projekt', 'logo') +
    '<a class="studio-hub-link" target="_top" title="Alla studior" aria-label="Alla studior" href="' + e(studioRoot) + '/workspace/">' + I('LayoutGrid') + '</a>' +
    '<button data-act="file" class="doc" title="Projektmeny"><b>' +
    e(doc.name) +
    '</b>' +
    I('ChevronDown') +
    '</button><i></i>' +
    btn('undo', 'Undo2', 'Ångra ⌘Z', '', !hist.length || mode === 'preview' ? 'disabled' : '') +
    btn('redo', 'Redo2', 'Gör om ⇧⌘Z', '', !future.length || mode === 'preview' ? 'disabled' : '') +
    '</div><div class="seg modes">' +
    pill('view:design', 'Design', mode === 'design', 'PanelsTopLeft') +
    pill('view:garment', 'Plagg', mode === 'garment', 'Shirt') +
    pill('view:preview', 'Strassvy', mode === 'preview', 'Sparkles') +
    pill('fitting', 'Foto & 3D', false, 'Orbit') +
    '</div><div class="actions"><span class="saved" role="status">' +
    I('HardDrive') +
    (pendingText20 ? 'Ej sparat' : saveState) +
    '</span>' +
    button('lab5', 'SlidersHorizontal', 'Verktyg', 'Verktyg (⌘K)', 'lab5') +
    btn('help', 'CircleHelp', 'Snabbguide') +
    button('produce', 'ArrowUpRight', 'Produktion', 'Produktion och export', 'primary') +
    '</div>';
  $('#rail').innerHTML =
    Object.entries(rail)
      .map(([id, [i, t]]) => pill('tool:' + id, t, id === panel || (!panel && tool === id), i))
      .join('') +
    '<div class="filler"></div>' +
    button('help', 'CircleHelp', 'Hjälp');
  dr.dataset.panel = panel;
  dr.innerHTML = panel
    ? '<div class="heading"><h2>' +
      rail[panel][1] +
      (panel === 'library' ? ' <small>' + catalog.length + '</small>' : '') +
      '</h2><div>' +
      (isLib()
        ? btn(
            'pin4',
            pinned4 ? 'PinOff' : 'Pin',
            pinned4 ? 'Stäng efter infogning' : 'Fäst panel',
            pinned4 ? 'active' : ''
          )
        : '') +
      (isLib() ? btn('expand', 'Maximize2', 'Större galleri') : '') +
      btn('closedrawer', 'X', 'Stäng panel') +
      '</div></div>' +
      drawer()
    : '';
  if (dr.querySelector('.scroll')) dr.querySelector('.scroll').scrollTop = savedScroll[panel] || 0;
  right.dataset.key = selectionKey;
  // An asynchronous catalog or fill refresh must not replace an active text editor.
  if (!pendingText20 || !right.contains(pendingText20)) right.innerHTML = inspector();
  right.querySelector('.props').scrollTop = rtop;
  right.querySelector('.layers').scrollTop = ltop;
  $('#bar').innerHTML = mode === 'preview' ? lightBar5() : activeBar();
  updateHud();
  paint();
  thumbs();
  preview4();
  sidePreviews4();
  restoreFocus4(beforeFocus);
}
function updateHud() {
  $('#hud').innerHTML =
    button('unit', '', measureUnit, 'Växla mellan mm och cm', '', 'id="unit"') +
    '<div class="topleft">' +
    btn('minimal', mini ? 'Minimize2' : 'PanelLeft', mini ? 'Visa paneler' : 'Dölj paneler', 'float hide-small') +
    (mode === 'garment'
      ? button('focus', 'Focus', focusPocket ? 'Hela plagget' : 'Närbild', undefined, 'float')
      : '') +
    '</div><div class="topright">' +
    btn('inspector', 'SlidersHorizontal', 'Egenskaper och lager', 'float show-small') +
    '</div><div class="zoom float">' +
    btn('minus', 'Minus', 'Zooma ut') +
    '<button data-act="fit" id="percent" title="Återställ zoom"></button>' +
    btn('plus', 'Plus', 'Zooma in') +
    '<i></i>' +
    btn('fit', 'Maximize', 'Anpassa till ytan') +
    '</div><div class="bottomleft float">' +
    btn('pan', 'Hand', 'Panorera · håll mellanslag', tool === 'pan' ? 'active' : '') +
    btn('grid', 'Grid3X3', 'Visa rutnät', showGrid ? 'active' : '') +
    btn('rulers', 'Ruler', 'Visa linjaler', rulers ? 'active' : '') +
    btn('snap', 'Magnet', 'Fäst mot stödlinjer', snap ? 'active' : '') +
    '</div>' +
    ((mode !== 'design' || mini) && (tool === 'draw' || tool === 'stones')
      ? button('done', 'Check', 'Klar', undefined, 'done primary')
      : '');
}
const isLib = () => ['library', 'pattern', 'shape'].includes(panel);
const options = (items, key) =>
  Object.entries(items)
    .map(([k, t]) => '<option value="' + e(k) + '" ' + (k === key ? 'selected' : '') + '>' + e(t) + '</option>')
    .join('');
function drawer() {
  if (panel === 'shape') return gallery ? '' : galleryBody();
  if (isLib())
    return gallery
      ? ''
      : (panel === 'pattern'
          ? button('new5:budget', 'Grid3X3', 'Skapa med stenbudget', undefined, 'inline5')
          : '') + galleryBody();
  if (panel === 'text') return textDrawer();
  if (panel === 'image')
    return (
      '<div class="pad">' +
      button('new5:photo', 'Camera', 'Mät plaggfoto', undefined, 'outline full') +
      '<button class="drop" data-act="upload">' +
      I('ImagePlus') +
      '<b>Välj bild eller dra hit</b>SVG, PNG, JPG, WebP</button><p>Välj silhuett, kontur eller färdig hålmall. Kontrollera bredd och höjd innan du lägger in motivet.</p></div>'
    );
  return drawingPanel();
}
function range(k, label, n, min, max, step, u, brush = false) {
  return (
    '<label class="range">' +
    label +
    '<output>' +
    fmt(n) +
    ' ' +
    u +
    '</output><input type="range" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    n +
    '" data-unit="' +
    u +
    '" data-k="' +
    k +
    '" ' +
    (brush ? 'data-b' : '') +
    '></label>'
  );
}
function colorRow(o, b = false) {
  return (
    '<div class="row swatches">' +
    palette
      .map(
        (c, i) =>
          '<button data-act="' +
          (b ? 'ink' : 'color') +
          ':' +
          c +
          '" class="swatch ' +
          (o.color === c ? 'chosen' : '') +
          '" style="--ink:' +
          c +
          '" aria-label="' +
          ['Kristall', 'Lavendel', 'Ametist', 'Rosa', 'Rubin', 'Honung', 'Mint', 'Safir', 'Grafit'][i] +
          '"></button>'
      )
      .join('') +
    '<input type="color" value="' +
    o.color +
    '" data-k="color" ' +
    (b ? 'data-b' : '') +
    ' aria-label="Egen färg"></div>'
  );
}
function stoneControls(o, b = false) {
  return (
    '<div class="sizes">' +
    Object.keys(sizes)
      .map((s) => pill((b ? 'bsize' : 'size') + ':' + s, s, s === o.ss))
      .join('') +
    '</div>' +
    (o.exact4 && !b
      ? '<small>Fasta stenplatser. Ändra motivets bredd för att justera avståndet.</small>'
      : range(
          'gap',
          b ? 'Avstånd' : 'Täthet · stenavstånd',
          o.gap,
          0.51,
          Math.max(6, Math.ceil(o.gap)),
          0.01,
          'mm',
          b
        )) +
    '<div class="row sub">Stenfärg' +
    (!b && (o.type === 'motif' || o.exact4 || o.inkMap)
      ? button('original', '', 'Original', undefined, o.original && !o.inkMap ? 'active' : '')
      : '') +
    '</div>' +
    colorRow(o, b)
  );
}
function field(key, title, v, min = -1500, max = 1500, u = 'mm') {
  const scale = u === 'mm' && measureUnit === 'cm' ? 10 : 1;
  const label =
    {
      x: 'Position X',
      y: 'Position Y',
      a: 'Rotation',
      w: 'Bredd',
      h: 'Höjd',
      ow: 'Bredd',
      oh: 'Höjd',
      ox: 'Position X',
      oy: 'Position Y',
    }[key] || title;
  return (
    '<label class="box">' +
    title +
    '<input inputmode="decimal" type="text" data-factor="' +
    scale +
    '" data-k="' +
    key +
    '" min="' +
    min +
    '" max="' +
    max +
    '" aria-label="' +
    label +
    '" value="' +
    decimal4(v / scale) +
    '"><small>' +
    (scale === 10 ? 'cm' : u) +
    '</small></label>'
  );
}
const drop = (k, label, items, v) =>
  '<label class="line">' +
  label +
  '<select aria-label="' +
  label +
  '" data-k="' +
  k +
  '">' +
  options(items, v) +
  '</select></label>';
function garmentSettings() {
  return wearSettings();
}
function inspector() {
  const o = one(),
    n = sel.length;
  let h = mode === 'garment' ? garmentSettings() : '';
  if (!o) {
    if (mode === 'design' && wearId(doc) !== 'blank') h += starter4();
    h +=
      '<div class="block"><h3>Arbetsyta</h3><div class="row">' +
      field('w', 'B', doc.w, 40, 1200) +
      field('h', 'H', doc.h, 40, 1200) +
      '</div><label class="row sub">Bakgrund<input type="color" data-k="bg" value="' +
      doc.bg +
      '"></label><p>Välj ett objekt för att redigera det eller dra in ett motiv från biblioteket.</p>' +
      button('clearNew', 'FilePlus2', 'Nytt projekt', undefined, 'outline full') +
      '</div>';
  } else if (n > 1) {
    if (current().some((t) => t.link4))
      h += button('unlink4', 'Link2Off', 'Markering fristående', undefined, 'outline full');
    const parts = canvasGeometry20.units(current()).length;
    h +=
      '<div class="block"><h3>' +
      n +
      ' markerade objekt</h3><div class="row">' +
      button('group', 'Group', 'Gruppera', undefined, '', parts > 1 ? '' : 'disabled') +
      button('ungroup', 'Ungroup', 'Dela upp', undefined, '', current().some((t) => t.group) ? '' : 'disabled') +
      '</div><h3>Justera</h3><div class="row align20">' +
      [
        'AlignStartVertical',
        'AlignCenterVertical',
        'AlignEndVertical',
        'AlignStartHorizontal',
        'AlignCenterHorizontal',
        'AlignEndHorizontal',
      ]
        .map((k, i) =>
          btn('align:' + i, k, ['Vänster', 'Mitt i sidled', 'Höger', 'Överkant', 'Mitt i höjdled', 'Nederkant'][i])
        )
        .join('') +
      '</div>' +
      (parts > 2
        ? button('space:X', 'AlignHorizontalDistributeCenter', 'Fördela i sidled', undefined, 'outline full') +
          button('space:Y', 'AlignVerticalDistributeCenter', 'Fördela i höjd', undefined, 'outline full')
        : '') +
      (parts > 1 ? button('menu:align', 'Ruler', 'Ange mellanrum', undefined, 'outline full') : '') +
      '</div>';
  } else if (o.locked) {
    h += '<div class="block">' + button('lock:' + o.id, 'LockOpen', 'Lås upp objekt') + '</div>';
  } else {
    const stoneCount = geometry(o).length;
    h +=
      '<div class="block"><div class="row sect"><b>' +
      e(o.name) +
      '</b><small>' +
      stoneCount +
      (stoneCount === 1 ? ' sten' : ' stenar') +
      '</small></div>';
    if (o.field20 && !o.hidden && !o.locked && fieldShape20(doc))
      h += '<div class="block">' + button('allOver20', 'Grid2X2', 'Ändra fördelning', 'Fyll om hela plagget', 'outline') + '</div>';
    h += detailPanel20(o) + strokeProps(o);
    if (o.type === 'text') {
      h += textProps(o);
    }
    h +=
      '<div class="row">' +
      field('w', 'B', o.w, 4, 1200) +
      btn('ratio', lockRatio ? 'Link2' : 'Link2Off', 'Behåll proportioner', lockRatio ? 'on' : '') +
      field('h', 'H', o.h, 4, 1200) +
      '</div><div class="row">' +
      field('a', '↻', o.a, -360, 360, '°') +
      btn('flip', 'FlipHorizontal2', 'Spegelvänd') +
      btn('rotate', 'RotateCw', 'Rotera 90°') +
      btn('more', 'Move', 'Visa position', wide ? 'active' : '') +
      '</div>' +
      (wide ? '<div class="row">' + field('x', 'X', o.x) + field('y', 'Y', o.y) + '</div>' : '') +
      '</div>';
    h += assistantButton20(o) + context5(o) + special4(o);
    if (o.sources && !o.sources.assisted20)
      h +=
        '<div class="block">' +
        button('release', 'Ungroup', 'Återställ ursprungliga lager', 'Lös upp kombinationen', 'outline full') +
        '</div>';
    if (isStoneText(o) && geometry(o).length < stoneWord(o).ps.length * 0.9 && !o.edits?.length)
      h +=
        '<div class="block"><p class="notice">Några stenar saknar utrymme. Förstora texten eller återställ originalavståndet.</p></div>';
    if (o.type === 'motif' || o.catalogId) h += catalogCredit(lib[o.catalogId || o.key], o);
    if (canFill(o) || o.type === 'motif')
      h +=
        '<div class="block">' +
        drop(
          'fill',
          'Fyllning',
          o.type === 'motif'
            ? { ...fills, outline: 'Original' }
            : {
                ...fills,
                ...Object.fromEntries(
                  catalog
                    .filter((k) => ['denim', 'repeat', 'basic'].includes(lib[k].group))
                    .map((k) => [k, lib[k].name])
                ),
              },
          o.fill
        ) +
        '</div>';
    h +=
      '<div class="block"><h3>Stenstorlek</h3>' +
      stoneControls(o) +
      '<div class="row smallBtns">' +
      button('detail', 'Gem', 'Redigera stenar', 'Flytta enskilda stenar', tool === 'edit' ? 'active' : '') +
      (o.type === 'motif' || o.catalogId ? button('replace', 'RefreshCw', 'Ersätt') : '') +
      '</div></div>';
  }
  return (
    '<div class="heading"><h2>Egenskaper</h2>' +
    btn('inspector', 'X', 'Stäng egenskaper', 'show-small') +
    '</div><div class="props">' +
    h +
    '</div><div class="heading lay"><h2>Lager <small>' +
    doc.objects.length +
    '</small></h2><div>' +
    btn('materials', 'Palette', 'Materialfärger') +
    btn('layerup', 'ArrowUp', 'Flytta fram') +
    btn('layerdown', 'ArrowDown', 'Flytta bak') +
    '</div></div><div class="layers">' +
    doc.objects
      .slice()
      .reverse()
      .map(
        (t) =>
          '<div class="layer ' +
          (sel.includes(t.id) ? 'selected' : '') +
          '" data-layer="' +
          t.id +
          '" draggable="true"><button data-act="pick:' +
          t.id +
          '" title="' +
          e(t.name) +
          '"><canvas data-obj="' +
          t.id +
          '"></canvas><span>' +
          e(t.name) +
          '</span>' +
          (t.group ? I('Group') : '') +
          '</button>' +
          btn(
            'lock:' + t.id,
            t.locked ? 'Lock' : 'LockOpen',
            t.locked ? 'Lås upp' : 'Lås',
            t.locked ? '' : 'muted'
          ) +
          btn('hide:' + t.id, t.hidden ? 'EyeOff' : 'Eye', t.hidden ? 'Visa' : 'Dölj') +
          '</div>'
      )
      .join('') +
    '</div>'
  );
}
const pics = new Map();
const thumbWatch = new IntersectionObserver(
  (entries) => {
    for (const item of entries)
      if (item.isIntersecting && item.target.isConnected) {
        thumbWatch.unobserve(item.target);
        paintThumbnail(item.target);
      }
  },
  { rootMargin: '340px' }
);
function thumbs() {
  thumbWatch.disconnect();
  $$('canvas[data-obj]').forEach(paintThumbnail);
  $$('canvas[data-thumb]').forEach((c) => thumbWatch.observe(c));
}
function paintThumbnail(c) {
  const id = c.dataset.thumb,
    o = id ? null : doc.objects.find((o) => o.id === c.dataset.obj);
  const key = id ? (panel === 'shape' ? 'shape:' + id : id) : JSON.stringify(o);
  if (!id && !o) return;
  let src = pics.get(key);
  if (!src) {
    src = document.createElement('canvas');
    src.width = id ? 300 : 80;
    src.height = id ? 244 : 80;
    let a = src.getContext('2d'),
      ps = id ? (panel !== 'shape' && lib[id]?.pts) || geometry(motif(id)) : geometry(o);
    if (ps.length) {
      let { x, y, w, h } = extent4(ps);
      let scale = Math.min(src.width / (w + 10), src.height / (h + 10)) * 0.86;
      for (const [u, v, color] of ps)
        stone(
          a,
          (u - x - w / 2) * scale + src.width / 2,
          (v - y - h / 2) * scale + src.height / 2,
          Math.max(id ? 1.5 : 0.85, Math.min(id ? 6 : 3, scale * 1.52)),
          id ? catalogThumbColor(color) : stoneColor(o, color)
        );
    }
    if (pics.size > 265) pics.clear();
    pics.set(key, src);
  }
  c.width = src.width;
  c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0);
}
function measure() {
  let W = stage.clientWidth,
    H = stage.clientHeight;
  let g = mode === 'garment' || onCloth5();
  let box = onCloth5() ? lightBox5() : g ? wearBox() : [doc.w, doc.h, 0, 0];
  let z =
    Math.max(0.07, Math.min((W - (small() ? 36 : 86)) / box[0], (H - (small() ? 110 : 134)) / box[1])) * view.zoom;
  // Keep the same point on the design at the centre when the viewport rotates.
  if (view.manual && vp.z && (W !== vp.W || H !== vp.H)) {
    view.x *= z / vp.z;
    view.y *= z / vp.z;
  }
  vp = {
    W,
    H,
    z,
    x: W / 2 + view.x + ((g ? doc.dx : 0) - box[2]) * z,
    y: H / 2 + view.y + ((g ? doc.dy : 0) - box[3]) * z,
  };
}
const screen = (x, y) => [x * vp.z + vp.x, y * vp.z + vp.y];
function cursor(ev) {
  let r = stage.getBoundingClientRect();
  return { x: (ev.clientX - r.left - vp.x) / vp.z, y: (ev.clientY - r.top - vp.y) / vp.z };
}
let fabric = '';
function paint() {
  if (drag?.obs || drag?.grip) syncBaselines4(true);
  if (drawFast5()) return;
  if (!drag) resetFast5();
  measure();
  const { W, H, z, x, y } = vp,
    ratio = Math.min(devicePixelRatio || 1, 2),
    g = mode === 'garment' || onCloth5(),
    pr = mode === 'preview';
  if (!W || !H) return;
  const paper = g ? {} : workArea(),
    ww = paper.w * z,
    hh = paper.h * z,
    fx = x + paper.x * z - ww / 2,
    fy = y + paper.y * z - hh / 2;
  $('#field').style.cssText = g
    ? 'display:none'
    : 'width:' +
      ww +
      'px;height:' +
      hh +
      'px;left:' +
      fx +
      'px;top:' +
      fy +
      'px;background-color:' +
      (pr
        ? light5.flat
          ? '#fff'
          : light5.ground === 'cream'
            ? '#efe6d6'
            : light5.ground === 'dark'
              ? '#161724'
              : doc.bg
        : doc.bg);
  const cloth = $('#cloth');
  cloth.style.display = g ? 'block' : 'none';
  if (g) {
    let key = (pr ? 'light' : 'garment') + wearKey();
    if (pr) prepareMap5();
    if (fabric !== key) {
      cloth.innerHTML = pr ? wearCalc(doc).art() : wearArtwork();
      fabric = key;
    }
    cloth.setAttribute('viewBox', [doc.dx - x / z, doc.dy - y / z, W / z, H / z].join(' '));
  }
  canvas.width = W * ratio;
  canvas.height = H * ratio;
  ctx.scale(ratio, ratio);
  stage.classList.toggle('withRules', rulers && !pr && !g);
  canvas.style.cursor =
    moveKey || tool === 'pan'
      ? 'grab'
      : pr && !light5.flat
        ? 'ew-resize'
        : ['draw', 'stones', 'edit'].includes(tool)
          ? 'crosshair'
          : 'default';
  if (!g && !pr) {
    ctx.fillStyle = '#56586a';
    ctx.font = '12px Public Sans, sans-serif';
    ctx.fillText(
      lengthLabel(paper.w) +
        ' × ' +
        lengthLabel(paper.h) +
        ' ' +
        measureUnit +
        (paper.w > doc.w || paper.h > doc.h ? ' · Utökad vy' : ''),
      Math.max(small() ? 26 : 78, fx),
      fy - 10
    );
  }
  const pts = all();
  prepareFast5(pts);
  for (const p of pts) {
    if (seamOpen4() && seam4?.id === p.id) continue;
    const [u, v] = screen(p.x, p.y),
      r = p.d * z * 0.47;
    if (u < -r || u > W + r || v < -r || v > H + r) continue;
    if (pr) previewStone5({ ...p, color: mapped20(p) }, u, v, r);
    else stone(ctx, u, v, r, mapped20(p));
  }
  if (!g && !pr) ruleScale();
  if (['draw', 'stones'].includes(tool) && brush.sym && brush.kind !== 'eraser') {
    ctx.save();
    ctx.strokeStyle = '#a18afa';
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(x + brush.axis4 * z, 24);
    ctx.lineTo(x + brush.axis4 * z, H);
    ctx.stroke();
    ctx.restore();
  }
  drawOverlay4();
  if (drag?.line) for (const p of drag.line) stone(ctx, ...screen(...p), (sizes[brush.ss] * z) / 2, brush.color);
  const list = current().filter((o) => !o.hidden),
    o = list.length === 1 ? list[0] : list.length ? bounds(list) : null;
  let text = ['draw', 'stones'].includes(tool)
    ? '<div id="penTip" class="' + (brush.kind === 'eraser' ? 'eraseTip' : '') + '"></div>'
    : '';
  if (!pr && o && ['select', 'edit'].includes(tool)) {
    let [u, v] = screen(o.x, o.y),
      w = o.w * z,
      h = o.h * z;
    if (tool === 'edit')
      text =
        detailRing20(o) +
        (mode === 'design' && !mini
          ? ''
          : '<div class="floating" style="top:16px;left:50%"><span>Dra en sten</span>' +
            button('done', 'Check', 'Klar', undefined, 'primary') +
            '</div>');
    else {
      const single = list.length === 1,
        controls = list.every((t) => !t.locked);
      text =
        '<div id="frame" style="width:' +
        w +
        'px;height:' +
        h +
        'px;left:' +
        u +
        'px;top:' +
        v +
        'px;transform:translate(-50%,-50%) rotate(' +
        o.a +
        'deg)">' +
        (controls
          ? ['nw', 'ne', 'se', 'sw', 'rot', ...(single && w > 58 && h > 58 ? ['n', 's', 'e', 'w'] : [])]
              .map(
                (k) =>
                  '<div title="' +
                  (k === 'rot' ? 'Dra för att rotera · Skift för 15°' : 'Dra för att ändra storlek') +
                  '" data-grip="' +
                  k +
                  '" class="grip ' +
                  k +
                  '">' +
                  (k === 'rot' ? I('RotateCw') : '') +
                  '</div>'
              )
              .join('')
          : '') +
        '</div>';
      const by = v - (Math.abs(h * Math.cos(rad(o.a))) + Math.abs(w * Math.sin(rad(o.a)))) / 2;
      if (drag?.grip || drag?.obs) text += dimensions(o, u, v, 2 * (v - by));
      if (!drag && tool === 'select') {
        const shortcut = single
          ? btn('detail', 'Gem', 'Redigera stenar')
          : canvasGeometry20.units(list).length === 1
            ? btn('ungroup', 'Ungroup', 'Dela upp')
            : btn('group', 'Group', 'Gruppera');
        const copy = btn(
          'duplicate',
          'CopyPlus',
          repeatFor20(list) ? 'Duplicera med samma steg ⌘D' : 'Duplicera ⌘D'
        );
        text +=
          '<div class="floating" style="left:' +
          clamp(u, Math.min(W / 2, 152), Math.max(W / 2, W - 152)) +
          'px;top:' +
          clamp(by - 54, mode === 'design' && rulers ? 26 : 9, H - 52) +
          'px">' +
          (o.locked
            ? btn('lock:' + o.id, 'LockOpen', 'Lås upp')
            : copy +
              btn('flip', 'FlipHorizontal2', 'Spegelvänd') +
              shortcut +
              '<i></i>' +
              btn('remove', 'Trash2', 'Ta bort')) +
          '</div>';
      }
    }
  }
  if (drag?.box)
    text +=
      '<div class="marquee" style="left:' +
      drag.box.x +
      'px;top:' +
      drag.box.y +
      'px;width:' +
      drag.box.w +
      'px;height:' +
      drag.box.h +
      'px"></div>';
  if (drag?.guides) text += guides20(drag);
  $('#overlay').innerHTML = text;
  paintStatus4();
  $('#percent').textContent = Math.round(100 * view.zoom) + '%';
  $('footer').innerHTML =
    '<div>' +
    I('Gem') +
    '<b>' +
    pts.length.toLocaleString('sv-SE') +
    ' stenar</b><i></i>' +
    visible().length +
    ' objekt</div><div>' +
    (pr
      ? light5.flat
        ? 'Kontrollvy · Verkliga håldiametrar'
        : 'Simulerad finish · Dra i bilden för att flytta ljuset'
      : tool === 'edit'
        ? 'Flytta sten · Esc för att avsluta'
        : tool === 'pan'
          ? 'Dra för att panorera'
          : tool !== 'select'
            ? 'Rita direkt på ytan'
            : 'Skift + klick för att markera flera') +
    '</div><div>' +
    button('help', 'Keyboard', 'Kortkommandon') +
    '<i></i>Studio 2.0</div>';
}
function glint(x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#ffffffed';
  ctx.beginPath();
  for (let j = 0; j < 8; j++) {
    ctx.lineTo(j % 2 ? r * 0.13 : r, 0);
    ctx.rotate(Math.PI / 4);
  }
  ctx.fill();
  ctx.restore();
}
let replacing = false,
  onlySelection = false,
  index = 0,
  dialogOrigin20 = null;
function dialog(title, body, cls = '') {
  if (!$dialog.open) dialogOrigin20 = focusToken4();
  $dialog.className = cls;
  $dialog.setAttribute('aria-labelledby', 'dialogHeading20');
  $dialog.innerHTML =
    '<div class="heading"><h2 id="dialogHeading20" tabindex="-1">' + e(title) + '</h2>' +
    btn('close', 'X', 'Stäng') + '</div>' + body;
  if (!$dialog.open) $dialog.showModal();
  else if (!$dialog.contains(document.activeElement)) $('#dialogHeading20').focus({ preventScroll: true });
}
function bigGallery(replace = false) {
  if (!isLib()) panel = 'library';
  replacing = replace;
  gallery = true;
  render();
  dialog(replace ? 'Ersätt markerat motiv' : rail[panel][1], galleryBody(), 'wide');
  thumbs();
}
$dialog.onclose = () => {
  if ($dialog.open) return;
  if (gallery) {
    gallery = false;
    replacing = false;
    render();
  }
  if (wearReturn20 && $dialog.classList.contains('wearDialog')) {
    const back = wearReturn20;
    wearReturn20 = null;
    back();
    $dialog.querySelector('[data-act="clearNew"]')?.focus();
    return;
  }
  restoreFocus4(dialogOrigin20);
  if (document.activeElement === document.body) canvas.focus({ preventScroll: true });
};
function produce() {
  return prod4.open();
}
function download(data, type, ext, name = doc.name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function exportPNG() {
  return prod4.png(
    onlySelection
      ? current()
          .filter((o) => !o.hidden)
          .flatMap(points)
      : all()
  );
}
function newProject(d) {
  startProject4(d);
}
function help() {
  dialog(
    'Rhinestone Studio 2.0 · snabbguide',
    '<section class="help"><p>Design, Plagg och Strassvy visar samma sida av ditt projekt. Växla mellan fram och bak i Plagg. Varje sida har egna lager.</p><h3>Motivateljén</h3><p>Välj AI &amp; motiv i menyn. Former ger tio varianter av din valda form. I Strasstext visas ordet medan du skriver. I AI-bild kan du skapa fritt eller göra en strassmall av en egen bild utan AI. Favoriter, serier och din stil sparas i Samlingar i den här webbläsaren.</p><h3>Smarta verktyg</h3><p>Öppna Verktyg i överkanten eller tryck ⌘K. Prova att byta nos på fjällräven, mäta en ficka på foto eller söka med en bild. Med Stenbudget jämför du tre toningar på plagget. I Strassvy kan du dra ljuset över motivet. Kontrollvy visar hålen i svart.</p><p>Beskriv en söm tolkar svenska fraser. Markera sömmens start, mitt och slut och peka ut nitarna innan du godkänner. Du kan alltid ångra med ⌘Z.</p><h3>Rita längs en ficka</h3><ol><li>Öppna exemplet nedan. Dra i de tre lila punkterna eller ändra böjningen.</li><li>Välj Nitskydd och måla över ytor som ska vara fria. Välj Uppdatera.</li><li>Välj Kopiera till andra fickan. Länka paret om ändringar ska följa med.</li></ol>' +
      button('heartDemo4', 'Heart', 'Öppna Heartline som nytt projekt', undefined, 'outline full') +
      '<h3>Prova på plagget</h3><p>I Foto &amp; 3D kan du byta plagg och placering utan att flytta lager. Välj Närbild för att se enskilda stenar. Dra för att flytta ljuset i Foto eller vrida plagget i 3D. Håll Skift och dra för att panorera. Starta rörelse visar hur ett fritt hängande plagg rör sig. Eget foto mäter du under Verktyg. Spara PNG ger en bild av vyn. Skärmallen finns under Produktion.</p>' +
      '<h3>Skapa med Designhjälp</h3><p>Välj Verktyg överst eller tryck ⌘ K. Prova att markera en detalj, mäta ett foto, jämföra toningar eller beskriva hur du vill rita.</p><h3>Prova innan du väljer</h3><p>Flytta med pilarna i biblioteket. P provar motivet på plagget och F sparar en favorit. Under Text kan du jämföra samma ord i flera stilar. För att upprepa ett motiv väljer du Granska upprepning i Egenskaper.</p><h3>Förbered en skärmall</h3><p>Kontrollera plaggmåtten. Granska material och ark under Produktion. Provskär och kontrollera håldiametrarna på ditt material innan du godkänner profilen. Spara alltid en projektfil via projektnamnet.</p><h3>Genvägar</h3>' +
      Object.entries({
        'Dra för att markera flera': 'Skift + klick',
        Duplicera: '⌘ D / Alt + dra',
        'Ångra / Gör om': '⌘ Z / ⇧ ⌘ Z',
        'Gruppera / Dela upp': '⌘ G / ⇧ ⌘ G',
        'Flytta 1 eller 10 mm': 'Pilar / ⇧ pilar',
        'Panorera / Zooma': 'Mellanslag / Rulla',
        'Markera / Text / Rita / Sudda': 'V / T / P / E',
        'Återgå till markering': 'Esc',
      })
        .map(([k, v]) => '<div class="row"><span>' + k + '</span><b>' + v + '</b></div>')
        .join('') +
      '<p>Markera ett motiv och öppna Designhjälp för att jämföra ändringar. Välj Produktion för att kontrollera avstånd, skärark och material. Med ej provskurna mått får du en provfil. Kontrollera alltid måtten efter import i skärprogrammet.</p></section>'
  );
}
function pendingField20(input) {
  const field = input && input.value !== input.defaultValue ? input : null;
  if (field === pendingText20) return;
  pendingText20 = field;
  document.body.classList.toggle('editingText20', !!field);
  state4(saveState);
}
function commitText20(o, value) {
  const text = value.trim().normalize('NFC');
  if (!o || !text || o.text === text || o.locked || missingStoneFace20(o)) return render();
  const draft = { ...o };
  if (!setStoneProperty(draft, 'text', text)) draft.name = draft.text = text;
  if (draft.text !== text) return render();
  change(() => {
    if (!draft.kerning4) delete o.kerning4;
    Object.assign(o, draft);
    if (mode === 'design') fitAll();
  });
}
function editText(o, creating = false) {
  if (o.locked) return;
  if (missingStoneFace20(o)) return toast('Välj ett tillgängligt alfabet i Text innan du redigerar ordet.');
  if (!creating) sel = [o.id];
  tool = 'select';
  render();
  let [x, y] = screen(o.x, o.y);
  stage.insertAdjacentHTML(
    'beforeend',
    '<input id="inline" aria-label="Redigera text" placeholder="Skriv din text" maxlength="70" style="left:' +
      clamp(x, 127, vp.W - 127) +
      'px;top:' +
      clamp(y, 30, vp.H - 32) +
      'px" value="' +
      (creating ? '' : e(o.text)) +
      '">'
  );
  const input = $('#inline');
  input.focus();
  input.select();
  input.onblur = () => {
    const text = input.value.trim().normalize('NFC');
    input.remove();
    pendingField20(null);
    if (!text || (!creating && o.text === text)) return;
    if (!creating) return commitText20(o, text);
    o.name = o.text = text;
    if (fitStoneWord(o)) insert(o);
  };
}
function activate(id) {
  if (id === 'atelier') return openAtelier();
  if (mode === 'preview') mode = 'design';
  rightOpen = false;
  mini = false;
  if (id === 'select') {
    panel = '';
    tool = 'select';
  } else {
    if (panel !== id && ['library', 'shape', 'pattern'].includes(id)) {
      resetCollections();
      cat = search = '';
      favOnly = false;
    }
    const resumeBrush = tool === id;
    panel = id;
    tool = ['draw', 'stones'].includes(id) ? id : 'select';
    if (!resumeBrush && drawing4()) brush.kind = id === 'draw' ? 'pen' : 'dot';
  }
  render();
}

function removeSelected() {
  if (!sel.length) return;
  change(() => {
    doc.objects = doc.objects.filter((o) => !sel.includes(o.id) || o.locked);
    sel = [];
    tool = 'select';
  });
}
function reorder(from, to) {
  if (from < 0 || to < 0 || to >= doc.objects.length || from === to) return;
  change(() => doc.objects.splice(to, 0, doc.objects.splice(from, 1)[0]));
}
function trigger(act, ev = {}) {
  let [a, k] = act.split(':'),
    o = one(),
    ls = current(),
    t = doc.objects.find((o) => o.id === k),
    i = doc.objects.indexOf(o);
  if (
    seamOpen4() &&
    seam4?.pts.length &&
    ([
      'home20',
      'file',
      'save',
      'produce',
      'other',
      'view',
      'tool',
      'wearPick',
      'chooseGallery4',
      'materials',
      'clearNew',
      'heartDemo4',
    ].includes(a) ||
      (a === 'brush' && k !== 'seam'))
  ) {
    if (seam4.pts.length < 3) return toast('Markera tre punkter eller välj Avbryt för att lämna sömmen.');
    seamApply4();
    if (seamOpen4()) return;
    o = one();
    ls = current();
    i = doc.objects.indexOf(o);
  }
  if (['sample', 'clearNew', 'heartDemo4', 'new'].includes(a) && head4.dirty && !head4.downloadRequested) {
    const currentHead = head4;
    return pending4.then(() => {
      if (head4 !== currentHead) return;
      if (currentHead.dirty) return toast('Ändringarna är inte sparade. Spara en kopia från projektmenyn först.');
      return trigger(act, ev);
    });
  }
  if (drawAction4(a, k, o) || canvasAction20(a, k, o)) return;
  switch (a) {
    case 'fitting':
      return feature5('fitting');
    case 'searchIdea':
      if (gallery) {
        gallery = false;
        render();
      }
      return openAtelier(false, { query: search.trim().slice(0, 600), id: k });
    case 'atelierStart':
      return openAtelier(true);
    case 'assistItem20':
      if (t && !t.locked && !t.hidden) {
        sel = [t.id];
        render();
        return assistant20();
      }
      return;
    case 'assist20':
      return assistant20(k);
    case 'home20':
      return home20();
    case 'resume20':
      $dialog.close();
      canvas.focus();
      return;
    case 'lab5':
      return openLab5();
    case 'new5':
      return feature5(k);
    case 'recent4':
    case 'fork4':
    case 'forkSave4':
    case 'legacy4':
    case 'legacyOpen4':
    case 'sync4':
    case 'saveVault4':
    case 'recentOpen':
    case 'restore4':
    case 'raw4':
      return projectAction4(a, k);
    case 'all4':
      if (tool === 'edit') tool = 'select';
      sel = visible()
        .filter((t) => !t.locked)
        .map((t) => t.id);
      break;
    case 'chooseGallery4':
      activate('library');
      return bigGallery();
    case 'heartDemo4':
      return heartDemo4();
    case 'pin4':
      pinned4 = !pinned4;
      break;
    case 'useZone4':
    case 'customZone4':
    case 'unlink4':
    case 'margin4':
    case 'makePair4':
    case 'proceedPair4':
    case 'transfer4':
    case 'selectZone4':
    case 'switch4':
      return garmentAction4(a, k);
    case 'unlinkTile4':
      return change(() => {
        for (const t of current())
          if (t.tiles4 && !t.locked) {
            delete t.tiles4;
            delete t.group;
          }
      });
    case 'repeat4':
      return repeatPreview4(o);
    case 'combo4':
      return editCompound4(o);
    case 'import4':
      return applyImport4(k);
    case 'wearModel':
    case 'wearPhoto':
    case 'wearPick':
    case 'wearApply':
    case 'wearFit':
    case 'wearPlace':
      return wearAction(a, k);
    case 'release':
      return o?.sources?.assisted20 ? restoreAssisted20(o) : releaseSources(o);
    case 'menu':
      return openOps(k);
    case 'op':
      return applyOps(k);
    case 'contour':
      return applyOps('line');
    case 'tool':
      return activate(k);
    case 'file':
      return fileMenu();
    case 'materials':
      return materialsDialog();
    case 'help':
      return help();
    case 'sample':
      return newProject(demoDocument20());
    case 'clearNew':
      return wearPicker(true);
    case 'new':
      return wearCommit();
    case 'save':
      return downloadProject4();
    case 'open':
      return $('#project').click();
    case 'pngAll':
      onlySelection = false;
      plan = sheetPlan(all(), mat);
      if (!plan.w) return toast('Inget att spara');
      return exportPNG();
    case 'png':
      return exportPNG();
    case 'produce':
      onlySelection = false;
      index = 0;
      return produce();
    case 'scope':
      onlySelection = k === 'sel';
      index = 0;
      return produce();
    case 'prev':
      index--;
      return produce();
    case 'next':
      index++;
      return produce();
    case 'view':
      if (k === 'garment' && wearId(doc) === 'blank') return wearPicker();
      if (k === 'preview' && mode !== 'preview') setView5();
      mode = k;
      tool = 'select';
      rightOpen = false;
      mini = false;
      focusPocket = doc.kind === 'jeans' && !doc.photo && !zoneKey4(doc).startsWith('full');
      if (mode !== 'design') panel = '';
      render();
      fitAll();
      break;
    case 'minimal':
      mini = !mini;
      break;
    case 'inspector':
      rightOpen = !rightOpen;
      if (rightOpen) panel = '';
      break;
    case 'closedrawer':
      panel = '';
      if (!drawing4()) tool = 'select';
      break;
    case 'close':
      return $dialog.close();
    case 'expand':
      return bigGallery();
    case 'replace':
      panel = 'library';
      resetCollections();
      cat = search = '';
      favOnly = false;
      return bigGallery(true);
    case 'catalogSource':
    case 'catalogFilters':
    case 'clear':
    case 'favorites':
    case 'fav':
      if (a === 'catalogSource') collectionFilter.source = k;
      if (a === 'catalogFilters') collectionFilter.open = !collectionFilter.open;
      if (a !== 'fav') {
        $('#results')?.scrollTo(0, 0);
        savedScroll[panel] = 0;
      }
      if (a === 'clear') {
        favOnly = false;
        resetCollections();
        cat = search = '';
      }
      if (a === 'favorites') favOnly = !favOnly;
      if (a === 'fav') {
        fav = fav.includes(k) ? fav.filter((x) => x !== k) : [...fav, k];
        save();
      }
      if (gallery) {
        const pos = $('#results').scrollTop;
        dialog(replacing ? 'Ersätt markerat motiv' : rail[panel][1], galleryBody(), 'wide');
        $('#results').scrollTop = pos;
        thumbs();
        return;
      }
      break;
    case 'add': {
      const fresh = libraryInsert4(k);
      if (!fresh) return;
      if (replacing && o) {
        $dialog.close();
        return change(() => {
          doc.objects[i] = {
            ...fresh,
            id: o.id,
            x: o.x,
            y: o.y,
            a: o.a,
            flip: o.flip,
            group: o.group,
            link4: o.link4,
            zone: o.zone,
            attach: o.attach,
          };
        });
      }
      return insert(fresh);
    }
    case 'text':
      return chooseFace4(k, true);
    case 'applyFace4':
      return chooseFace4(k);
    case 'face':
      if (o?.type === 'text' && !o.locked) return change(() => setStoneProperty(o, 'font', k));
      return;
    case 'nativeFace':
      if (isStoneText(o) && !o.locked)
        return change(() => {
          fitStoneWord(o);
          fitAll();
        });
      return;
    case 'upload':
      return $('#upload').click();
    case 'pick':
      if (t.hidden) return toast('Visa lagret med ögat först');
      if (t.group && !ev.shiftKey && sel.length > 1 && sel.includes(t.id)) sel = [t.id];
      else pick(t, ev.shiftKey);
      if (!(['draw', 'stones'].includes(tool) && brush.kind === 'eraser')) {
        tool = 'select';
        if (['draw', 'stones'].includes(panel)) panel = '';
      }
      break;
    case 'hide':
      return change(() => {
        t.hidden = !t.hidden;
        sel = sel.filter((id) => id !== t.id);
      });
    case 'lock':
      return change(() => {
        t.locked = !t.locked;
        if (t.locked) {
          sel = sel.filter((id) => id !== t.id);
          if (tool === 'edit') tool = 'select';
        }
      });
    case 'layerup':
      if (i >= 0) return applyOps('up');
      return;
    case 'layerdown':
      if (i >= 0) return applyOps('down');
      return;
    case 'undo':
      return undo();
    case 'redo':
      return undo(true);
    case 'remove':
      return removeSelected();
    case 'duplicate':
      return duplicate20(ls);
    case 'ratio':
      lockRatio = !lockRatio;
      break;
    case 'more':
      wide = !wide;
      break;
    case 'allOver20':
      return openAllOver();
    case 'detail':
      if (!o || o.locked || ls.length !== 1) return;
      tool = tool === 'edit' ? 'select' : 'edit';
      selectedStone20 = null;
      if (tool === 'edit') {
        if (small()) rightOpen = false;
        $('#right .props').scrollTop = 0;
        toast('Skift + dra för att också justera grannarna.');
      }
      break;
    case 'done':
      tool = 'select';
      panel = '';
      break;
    case 'pan':
      if (tool === 'pan') tool = beforePan20;
      else {
        beforePan20 = drawing4() ? tool : 'select';
        tool = 'pan';
      }
      break;
    case 'brush':
      brush.kind = k;
      tool = panel = panel === 'stones' ? 'stones' : 'draw';
      rightOpen = false;
      break;
    case 'scopeErase':
      brush.selected = k === 'sel';
      break;
    case 'avoid':
    case 'sym':
      brush[a] = !brush[a];
      break;
    case 'rulers':
      rulers = !rulers;
      break;
    case 'unit':
      measureUnit = measureUnit === 'cm' ? 'mm' : 'cm';
      break;
    case 'bsize':
      brush.ss = k;
      break;
    case 'ink':
      brush.color = k;
      break;
    case 'fit':
      fitAll();
      break;
    case 'plus':
    case 'minus':
      view.manual = true;
      view.zoom = clamp(view.zoom * (a === 'plus' ? 1.2 : 1 / 1.2), 0.2, 8);
      break;
    case 'snap':
      snap = !snap;
      break;
    case 'grid':
      showGrid = !showGrid;
      break;
    case 'focus':
      focusPocket = !focusPocket;
      resetView();
      break;
    case 'side':
      return wearChange('side', k);
    case 'fitPocket':
      return wearPlace(true);
    case 'pocket':
      wearChange('zone', k === 'left' ? 'pL' : 'pR');
      return wearPlace();
    case 'other':
      return choosePair4();
    case 'group':
    case 'ungroup':
      if (ls.length < 2) return;
      return change(() => setprop('group', a === 'group' ? uid() : null));
    case 'size':
      if (ls.some((t) => t.exact4))
        return resizeExact4(
          ls.filter((t) => !t.locked),
          k
        );
      return change(() => setprop('ss', k));
    case 'color':
      return change(() => setprop('color', k));
    case 'original':
      return change(() => {
        delete o.inkMap;
        setprop('original', true);
      });
    case 'toggle':
      return change(() => setprop(k, !o[k]));
    case 'flip':
    case 'rotate':
      if (!o) return;
      return change(() => {
        let b = bounds(ls);
        for (const t of ls.filter((o) => !o.locked)) {
          if (a === 'flip') {
            t.flip = !t.flip;
            t.x = 2 * b.x - t.x;
            t.a = -t.a;
          } else {
            t.a = (t.a + 90) % 360;
            [t.x, t.y] = [b.x - (t.y - b.y), b.y + (t.x - b.x)];
          }
        }
      });
    case 'align':
      return arrange20('align' + k);
    case 'space':
      return arrange20(k === 'Y' ? 'spaceY' : 'spaceX');
  }
  render();
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act]');
  if (b && !b.disabled) trigger(b.dataset.act, ev);
});
document.addEventListener('input', (ev) => {
  const el = ev.target,
    k = el.dataset.k;
  if (el.id === 'name' || el.id === 'inline' || k === 'text') return pendingField20(el);
  if (el.id === 'query' || el.id === 'category' || el.dataset.cfilter) {
    if (el.dataset.cfilter) collectionFilter[el.dataset.cfilter] = el.value;
    else if (el.id === 'query') search = el.value;
    else cat = el.value;
    $('#results').innerHTML = cards();
    $('#results').scrollTop = 0;
    thumbs();
    return;
  }
  if (k && (el.type === 'range' || el.type === 'color')) {
    if (!el.dataset.editing) {
      if (!el.hasAttribute('data-b')) snapshot();
      el.dataset.editing = 1;
    }
    const v = el.type === 'range' ? +el.value : el.value;
    if (el.type === 'range') el.previousElementSibling.textContent = fmt(v) + ' ' + el.dataset.unit;
    if (el.hasAttribute('data-b')) brush[k] = v;
    else if (['bg', 'tone'].includes(k)) doc[k] = v;
    else setprop(k, v);
    if (k === 'bend' || k === 'smooth') syncBaselines4(true);
    paint();
  }
});
document.addEventListener('change', (ev) => {
  const el = ev.target,
    k = el.dataset.k;
  if (el.id === 'name') {
    pendingField20(null);
    el.defaultValue = el.value = el.value.trim() || 'Utan titel';
    if (doc.name !== el.value) change(() => (doc.name = el.value));
    return;
  }
  if (k === 'text') {
    pendingField20(null);
    if (el.value !== el.defaultValue) commitText20(one(), el.value);
    return;
  }
  if (!k || el.closest('.ops') || k.startsWith('z4') || ['rx4', 'ry4'].includes(k)) return;
  if (k === 'mat') {
    mat = +el.value;
    index = 0;
    produce();
    return;
  }
  if (el.dataset.editing) {
    update();
    return;
  }
  let v = el.type === 'number' ? clamp(+el.value, +el.min, +el.max) : el.value;
  if (k === 'kind')
    return change(() => {
      doc.kind = v;
      doc.tone = colors[v];
      doc.dx = v === 'jeans' ? -115 : 0;
      doc.dy = v === 'jeans' ? 170 : 245;
      focusPocket = v === 'jeans';
      resetView();
    });
  if (el.dataset.factor) {
    v = readMM4(el);
    if (!Number.isFinite(v)) {
      render();
      return;
    }
  }
  if (el.type === 'number' && !el.value) {
    render();
    return;
  }
  change(() => {
    if (!sel.length) doc[k] = v;
    else setprop(k, v);
    if (['w', 'h'].includes(k) && mode === 'design') fitAll();
  });
});
function hit(p, includeLocked = false) {
  const obs = visible()
    .reverse()
    .filter((t) => includeLocked || !t.locked);
  const resolved = {};
  let box = null;
  for (const o of obs) {
    const [x, y] = local(o, p.x, p.y);
    if (
      geometry(o).some(
        ([a, b, , ss, dia]) =>
          Math.hypot(a - x, b - y) <
          Math.max((dia || (resolved[ss || o.ss] ??= hole20(ss || o.ss).d)) / 2, 6 / vp.z)
      )
    )
      return o;
    if (!box && Math.abs(x) < o.w / 2 && Math.abs(y) < o.h / 2) box = o;
  }
  return box;
}
// A gesture owns its contacts until all have lifted. A remaining finger
// after a pinch must never finish a stroke or start a new one.
const contacts20 = new Map();
const outsideContacts20 = new Set();
const canvasTarget20 = (ev) => ev.target === canvas || ev.target.closest('[data-grip]');
let pinch20 = null;
function touchPair20() {
  const [a, b] = contacts20.values();
  if (contacts20.size !== 2 || a.pointerType !== 'touch' || b.pointerType !== 'touch') return null;
  return {
    clientX: (a.clientX + b.clientX) / 2,
    clientY: (a.clientY + b.clientY) / 2,
    distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
  };
}
function startPinch20() {
  const pair = touchPair20();
  pinch20 = pair && { zoom: view.zoom, distance: pair.distance, anchor: cursor(pair) };
}
function zoomAt20(zoom, anchor, client) {
  const rect = stage.getBoundingClientRect();
  view.manual = true;
  view.zoom = clamp(zoom, 0.2, 8);
  measure();
  const [x, y] = screen(anchor.x, anchor.y);
  view.x += client.clientX - rect.left - x;
  view.y += client.clientY - rect.top - y;
  paint();
}
// The first finger can land on the panel or toolbar too. Leave those controls
// alone, but don't treat a second contact on the canvas as a fresh stroke.
document.addEventListener('pointerdown', (ev) => {
  if (ev.pointerType !== 'touch' && ev.pointerType !== 'pen') return;
  if (!contacts20.size) {
    if (!canvasTarget20(ev)) {
      outsideContacts20.add(ev.pointerId);
      return;
    }
    if (!outsideContacts20.size && ev.isPrimary) return;
  }
  ev.preventDefault();
  ev.stopPropagation();
  contacts20.set(ev.pointerId, ev);
  stage.setPointerCapture(ev.pointerId);
  light5.pointer = null;
  stopDrag(true);
  $('#drawHint4')?.remove();
  startPinch20();
}, true);
for (const type of ['pointerup', 'pointercancel'])
  document.addEventListener(type, (ev) => outsideContacts20.delete(ev.pointerId), true);
stage.addEventListener('pointerdown', (ev) => {
  if (drag || contacts20.size || ev.button === 2 || !canvasTarget20(ev)) return;
  if (ev.pointerType === 'touch' || ev.pointerType === 'pen') contacts20.set(ev.pointerId, ev);
  if (mode === 'preview' && !moveKey && tool !== 'pan') return;
  if ($('#inline')) {
    $('#inline').blur();
    return;
  }
  ev.preventDefault();
  canvas.focus({ preventScroll: true });
  stage.setPointerCapture(ev.pointerId);
  const p = cursor(ev),
    o = one(),
    grip = ev.target.closest('[data-grip]')?.dataset.grip;
  drag = {
    pointerId: ev.pointerId,
    pointerType: ev.pointerType,
    selectedStone: activeStone20(o)?.at,
    p, client: [ev.clientX, ev.clientY], before: pack(), t: tool, view: { ...view }, vx: vp.x, vy: vp.y,
  };
  if (tool === 'pan' || ev.button === 1 || moveKey) {
    drag.t = 'pan';
    return;
  }
  if (seamOpen4()) return seamBegin4(p);
  if (['draw', 'stones'].includes(tool)) {
    drag.line = [];
    drawPoint(p, ev.shiftKey);
    paint();
    hoverPen(p);
    return;
  }
  if (tool === 'edit' && o && !o.locked) {
    const at = stoneAt20(o, p),
      pts = geometry(o);
    selectStone20(o, at);
    if (at < 0) {
      drag = null;
      render();
      return;
    }
    Object.assign(drag, { o, at, pts });
    paint();
    return;
  }
  if (grip && o) {
    const items = current()
      .filter((t) => !t.locked)
      .map((t) => [t, { ...t }]);
    const start = items.length === 1 ? items[0][1] : bounds(current());
    Object.assign(drag, { grip, start, items, angle: Math.atan2(p.y - start.y, p.x - start.x) });
    return;
  }
  let t = hit(p);
  if (t) {
    if (!sel.includes(t.id)) pick(t, ev.shiftKey);
    else if (ev.shiftKey && !ev.altKey) drag.toggle20 = t;
    if (ev.altKey) {
      drag.copy20 = current().filter((o) => !o.locked);
      duplicate(drag.copy20, 0);
    }
    drag.obs = current()
      .filter((o) => !o.locked)
      .map((o) => [o, o.x, o.y]);
    if (drag.obs.length) drag.start20 = canvasGeometry20.box(drag.obs.map(([o]) => o));
  } else {
    if (!ev.shiftKey) sel = [];
    drag.marquee = true;
    drag.sel = sel.slice();
  }
  paint();
});
stage.addEventListener('pointermove', (ev) => {
  if (contacts20.has(ev.pointerId)) {
    contacts20.set(ev.pointerId, ev);
    if (pinch20) {
      const pair = touchPair20();
      zoomAt20((pinch20.zoom * pair.distance) / pinch20.distance, pinch20.anchor, pair);
      return;
    }
  }
  if (drag ? ev.pointerId !== drag.pointerId : contacts20.size) return;
  measurePen5(ev);
  const d = drag,
    p = cursor(ev);
  if (d?.seam) return seamMove4(d, p);
  if (!d) {
    if (['draw', 'stones', 'edit'].includes(tool)) hoverPen(p);
    if (ev.target === canvas && tool === 'select' && mode !== 'preview' && !moveKey)
      canvas.style.cursor = hit(p) ? 'move' : 'default';
    return;
  }
  if (d.t === 'pan') {
    view.manual = true;
    view.x = d.view.x + ev.clientX - d.client[0];
    view.y = d.view.y + ev.clientY - d.client[1];
    paint();
    return;
  }
  if (d.obs || d.at !== undefined) {
    if (!d.moved20 && Math.hypot(ev.clientX - d.client[0], ev.clientY - d.client[1]) < 2) return;
    d.moved20 = true;
  }
  if (d.line) drawPoint(p, ev.shiftKey);
  else if (d.at !== undefined) {
    detailStep4(d, p, ev.shiftKey);
    hoverCache4 = null;
  } else if (d.grip) {
    if (d.grip === 'rot') rotateSelection(d, p, ev.shiftKey);
    else resizeSelection(d, p, ev.shiftKey);
    const o = one();
    for (const k of ['w', 'h', 'a']) {
      const el = $('#right [data-k="' + k + '"]');
      if (el && o) el.value = decimal4(round(o[k]) / Number(el.dataset.factor || 1));
    }
  } else if (d.marquee) {
    const x = Math.min(p.x, d.p.x),
      y = Math.min(p.y, d.p.y),
      w = Math.abs(p.x - d.p.x),
      h = Math.abs(p.y - d.p.y);
    const [l, t] = screen(x, y);
    d.box = { x: l, y: t, w: w * vp.z, h: h * vp.z };
    const picked = visible().filter((o) => !o.locked && o.x >= x && o.x <= x + w && o.y >= y && o.y <= y + h);
    sel = [...new Set([...d.sel, ...picked.flatMap(group)])];
  } else if (d.obs?.length) {
    moveSelection20(d, p, ev.shiftKey);
  }
  paint();
  penDone5();
  if (d.line || d.at !== undefined) hoverPen(p);
});
stage.onpointerleave = () => {
  $('#drawHint4')?.remove();
  const t = $('#penTip');
  if (t) t.style.display = 'none';
};
function stopDrag(cancel = false) {
  const d = drag;
  if (!d) return;
  drag = null;
  clearTimeout(d.hold4);
  if (d.seam) return seamEnd4(d, cancel);
  if (cancel) {
    restoreCanvas4(d.before);
    if (tool === 'edit' && one()) selectStone20(one(), d.selectedStone ?? -1);
    render();
    return;
  }
  if (d.toggle20 && !d.moved20) pick(d.toggle20, true);
  if (d.copy20 && !d.moved20) {
    restoreCanvas4(d.before);
    render();
    return;
  }
  if (d.line) commitStroke(d);
  if (d.obs) rememberMove20(d.obs);
  if (JSON.stringify(doc) !== JSON.stringify(JSON.parse(d.before)[0])) {
    hist.push(d.before);
    if (hist.length > 65) hist.shift();
    future = [];
    save();
  }
  render();
}
function endContact20(ev) {
  if (contacts20.delete(ev.pointerId)) startPinch20();
  if (drag?.pointerId !== ev.pointerId) return;
  if (ev.type !== 'pointerup') return stopDrag(true);
  if (drag?.line) drawPoint(cursor(ev), ev.shiftKey);
  stopDrag();
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(type, endContact20);
stage.ondblclick = (ev) => {
  if (tool !== 'select' || ev.target.closest('button,input,[data-grip]')) return;
  let o = hit(cursor(ev));
  if (mode === 'preview' || !o) return;
  if (o.seam4) seamEdit4(o);
  else if (o.sources?.op) editCompound4(o);
  else if (o.type === 'text') editText(o);
  else {
    sel = [o.id];
    rightOpen = true;
    wide = true;
    render();
  }
};
canvas.oncontextmenu = (ev) => {
  ev.preventDefault();
  const p = cursor(ev);
  openContext20(ev.clientX, ev.clientY, hit(p, true), p);
};
stage.addEventListener(
  'wheel',
  (ev) => {
    ev.preventDefault();
    if (contacts20.size || drag) return;
    if ($('#inline')) $('#inline').blur();
    zoomAt20(view.zoom * Math.exp(-ev.deltaY * 0.002), cursor(ev), ev);
  },
  { passive: false }
);
document.ondragstart = (ev) => {
  const tile = ev.target.closest('[data-drag]'),
    row = ev.target.closest('[data-layer]');
  if (tile) ev.dataTransfer.setData('application/x-studio', tile.dataset.drag);
  if (row) ev.dataTransfer.setData('application/x-layer', row.dataset.layer);
};
document.ondragover = (ev) => ev.preventDefault();
document.ondrop = (ev) => {
  ev.preventDefault();
  if (mode === 'preview') return toast('Välj Design för att redigera.');
  let id = ev.dataTransfer.getData('application/x-studio'),
    layer = ev.dataTransfer.getData('application/x-layer'),
    r = ev.target.closest('[data-layer]');
  if (r && layer)
    reorder(
      doc.objects.findIndex((t) => t.id === layer),
      doc.objects.findIndex((t) => t.id === r.dataset.layer)
    );
  if (stage.contains(ev.target) && id && catalog.concat(Object.keys(shapes)).includes(id)) {
    const fresh = libraryInsert4(id);
    if (fresh) insert(fresh, cursor(ev));
  }
  if (ev.dataTransfer.files[0]) loadImage(ev.dataTransfer.files[0]);
};
document.addEventListener('keydown', (ev) => {
  if (ev.target.matches('input,textarea,select')) {
    if (ev.isComposing) return;
    const el = ev.target;
    if (ev.key === 'Escape' && (el.id === 'inline' || el === pendingText20)) {
      ev.preventDefault();
      el.value = el.defaultValue;
      pendingField20(null);
      if (el.id === 'inline') canvas.focus({ preventScroll: true });
    } else if (ev.key === 'Enter') {
      if (el.id === 'inline') canvas.focus({ preventScroll: true });
      else el.blur();
    }
    return;
  }
  if ($dialog.open) return;
  const k = ev.key.toLowerCase(),
    cmd = ev.metaKey || ev.ctrlKey;
  if (ev.defaultPrevented) return;
  if (mode === 'preview' && k !== ' ' && k !== '0' && !(cmd && k === 's')) {
    if (k === 'escape') {
      if (drag) stopDrag(true);
      else trigger('view:design');
    } else if (cmd ? /^[adzgycvxk]$/.test(k) : /^(delete|backspace|arrow.*|[vtpe])$/.test(k)) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      toast('Strassvy är skrivskyddad. Välj Design för att redigera.');
    }
    return;
  }
  if (drawKey4(ev, k, cmd)) return;
  if (k === 'escape') {
    if (drag) stopDrag(true);
    else if (tool !== 'select') {
      tool = 'select';
      if (['draw', 'stones'].includes(panel)) panel = '';
    } else if (small() && (panel || rightOpen)) {
      panel = '';
      rightOpen = false;
    } else sel = [];
    render();
    return;
  }
  if (drag) return;
  if (canvasKey20(ev, k, cmd)) return;
  if (k === ' ' && !ev.target.closest('button')) {
    ev.preventDefault();
    moveKey = true;
    canvas.style.cursor = 'grab';
    return;
  }
  if (cmd) {
    if (!'adzgycvxs'.includes(k) || k.length !== 1) return;
    ev.preventDefault();
    if (k === 'a') trigger('all4');
    if (k === 's') trigger('save');
    if (k === 'z' || k === 'y') undo(k === 'y' || ev.shiftKey);
    if (k === 'd') trigger('duplicate');
    if (k === 'g') trigger(ev.shiftKey ? 'ungroup' : 'group');
    if (k === 'c' || k === 'x') {
      copyLayers20();
      if (k === 'x' && clip?.length) removeSelected();
    }
    if (k === 'v' && clip?.length) pasteLayers20();
    return;
  }
  if (k === 'delete' || k === 'backspace') {
    ev.preventDefault();
    removeSelected();
  }
  if (k.startsWith('arrow') && sel.length && !ev.target.closest('#drawer,dialog')) {
    ev.preventDefault();
    let u = ev.shiftKey ? 10 : 1;
    const before = current()
      .filter((o) => !o.locked)
      .map((o) => [o, o.x, o.y]);
    if (before.length)
      change(() => {
        for (const [o] of before) {
          o.x += (k === 'arrowright' ? 1 : k === 'arrowleft' ? -1 : 0) * u;
          o.y += (k === 'arrowdown' ? 1 : k === 'arrowup' ? -1 : 0) * u;
        }
        rememberMove20(before);
      });
  }
  if (k === 'v') trigger('tool:select');
  if (k === 't') {
    if (seamOpen4() && seam4?.pts.length) {
      trigger('tool:select');
      if (seamOpen4()) return;
    }
    addText();
  }
  if (k === 'p') trigger('tool:draw');
  if (k === 'e') {
    if (seamOpen4() && seam4?.pts.length) {
      trigger('tool:select');
      if (seamOpen4()) return;
    }
    activate('draw');
    trigger('brush:eraser');
  }
  if (k === '0') trigger('fit');
});
window.onkeyup = (ev) => {
  if (ev.key === ' ') {
    moveKey = false;
    paint();
  }
};
window.onblur = () => {
  moveKey = false;
  contacts20.clear();
  outsideContacts20.clear();
  pinch20 = null;
  stopDrag(true);
};
async function decode(url) {
  if (!/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(url)) throw Error();
  const im = new Image();
  im.src = url;
  await im.decode();
  return im;
}
$('#upload').onchange = (ev) => {
  loadImage(ev.target.files[0]);
  ev.target.value = '';
};
$('#project').onchange = async (ev) => {
  const f = ev.target.files[0];
  if (!f) return;
  ev.target.value = '';
  try {
    await importProject4(JSON.parse(await f.text()));
  } catch {
    toast('Kunde inte läsa filen. Välj en projektfil i JSON-format.');
  }
};
async function boot() {
  readMeasurements20();
  const checkProfile = () => {
    if (!$dialog.open && readMeasurements20()) paint();
  };
  window.addEventListener('focus', checkProfile);
  window.addEventListener('storage', (ev) => {
    if (!ev.key || ev.key.includes('calibration') || ev.key.includes('vault')) checkProfile();
  });
  void loadPrivateCatalog();
  await recoverProject4();
  const query = new URLSearchParams(window.parent.location.search);
  const tool = query.has('project') ? null : query.get('tool');
  const requestedPanel = tool === 'text' ? 'text' : tool === 'svg' ? 'image' : tool === 'library' ? 'library' : '';
  if (!seamOpen4() && !$dialog.open) {
    if (requestedPanel) panel = requestedPanel;
    else if (small()) panel = '';
  }
  render();
  if (!seamOpen4()) fitAll();
  paint();
  let lastWidth = stage.clientWidth,
    lastHeight = stage.clientHeight;
  new ResizeObserver(() => {
    const resized = stage.clientWidth !== lastWidth || stage.clientHeight !== lastHeight;
    lastWidth = stage.clientWidth;
    lastHeight = stage.clientHeight;
    const editor = $('#inline');
    if (editor) {
      editor.style.left = '50%';
      editor.style.top = '50%';
    }
    if (resized && drag) stopDrag(true);
    if (resized && contacts20.size) pinch20 = null;
    if (drag) return;
    if (resized && !view.manual && mode !== 'garment' && visible().length) fitAll();
    paint();
  }).observe(stage);
  function openAtelierRoute(params) {
    if (params.has('project') || params.get('tool') !== 'atelier' || seamOpen4()) return;
    const mode = params.get('mode');
    const tab = ['text', 'image', 'saved'].includes(mode) ? mode : 'form';
    if (!$dialog.open || $dialog.classList.contains('home20')) return openAtelier(true, null, tab);
    // Reuse the dialog's guarded actions so a running job or another modal
    // (including recovery and conversion) cannot be replaced by a URL change.
    if ($dialog.classList.contains('atelier') && $('#atBody')?.dataset.tab !== tab)
      $('#atTabList [data-at="tab-' + tab + '"]')?.click();
  }
  window.addEventListener('studio-atelier-route', () => openAtelierRoute(new URLSearchParams(window.parent.location.search)));
  if (tool === 'atelier' && !$dialog.open && !seamOpen4()) return openAtelierRoute(query);
  if (tool === 'wardrobe' && !$dialog.open && !seamOpen4()) return wearPicker(true);
  if (tool === 'projects' && !$dialog.open && !seamOpen4()) return recent4();
  if (tool === 'fitting' && !$dialog.open && !seamOpen4()) return openFitting();
  if (!requestedPanel && !head4.rev && !head4.dirty && !$dialog.open && !seamOpen4()) home20();
}
