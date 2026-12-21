// Flat measurements are estimates. All stone positions stay in mm in the same project.

const wearModels = wardrobe.models;
const wearContains = wardrobe.contains;
function wearMeasurePath(d) {
  const id = wearId(d);
  return [id, wardrobe.sizeFor(id, d.garmentSize), 'flat'].join('-');
}
function wearDimensions(d) {
  return wardrobe.dimensions(wearId(d), d.garmentSize, 'front', d.measure4?.[wearMeasurePath(d)]);
}
function wearSilhouette(d = doc) {
  return wardrobe.silhouette(wearId(d), d.garmentSize, d.side, d.measure4?.[wearMeasurePath(d)]);
}
// Reframe in local mm rather than rescaling or moving designs on the garment.
function wearFreeFace(d = doc) {
  const shape = wearSilhouette(d);
  if (!shape) return;
  if (d.dx !== shape.x || d.dy !== shape.y) {
    for (const layer of d.objects || []) {
      layer.x += d.dx - shape.x;
      layer.y += d.dy - shape.y;
    }
  }
  Object.assign(d, { zone: 'free', guide: true, dx: shape.x, dy: shape.y, w: shape.w, h: shape.h });
}
function wearFreeGuide(shape, preview) {
  const path = wardrobe.path(shape);
  return `<g stroke-width="2" fill-rule="evenodd">
    <path d="${path}" fill="${preview ? '#704bff' : 'none'}" fill-opacity=".29" stroke="#fff"/>
    <path d="${path}" fill="none" stroke="#6944ff" stroke-dasharray="7 5"/>
  </g>`;
}
function wearId(d) {
  return d.photo
    ? 'photo'
    : typeof d.model === 'string' && Object.hasOwn(wearModels, d.model) && wearModels[d.model][1] === d.kind
      ? d.model
      : d.kind;
}
function wearCalc(d) {
  const id = wearId(d),
    side = d.side,
    back = side === 'back',
    zones = {};
  if (id === 'blank')
    return {
      id, name: 'Arbetsyta',
      zones: { work: ['Arbetsyta', d.dx, d.dy, d.w, d.h] },
      box: [d.w, d.h, d.dx, d.dy],
      art: () => '',
    };
  if (id === 'photo') {
    const fitted = photoTool5.active(d);
    if (fitted) return photoTool5.garment(d, fitted);
    const [w, h] = [d.photoW, d.photoW * d.photoRatio];
    const custom = d.measure4?.['photo-' + side + '-mid'];
    return {
      id,
      zones: {
        mid: custom
          ? ['Bildens mitt', custom.x, h / 2 + custom.y, custom.w, custom.h]
          : ['Bildens mitt', 0, h / 2, 0.45 * w, 0.45 * h],
      },
      box: [w, h, 0, h / 2],
      art: () =>
        '<image href="' + assetMap[d.photo] + '" x="' + -w / 2 + '" y="0" width="' + w + '" height="' + h + '"/>',
    };
  }
  const [name, kind, , , color, , , style] = wearModels[id],
    jeans = kind === 'jeans',
    hood = kind === 'hoodie',
    flare = id === 'flare',
    crop = id === 'baby';
  const { w, h } = wearDimensions(d);
  const original = wardrobe.photographic(id);
  const size = crop ? 0.74 : 1;
  const zone = (k, t, x, y, a, b) => (zones[k] = [t, x * w, y * h, a * w, b * h]);
  const pair = (k, t, x, y, a, b) => {
    zone(k + 'L', t + ' · vänster', -x, y, a, b);
    zone(k + 'R', t + ' · höger', x, y, a, b);
  };
  if (!original) Object.assign(zones, wardrobe.placements(id, back, w, h));
  else if (jeans) {
    if (back)
      pair(
        'p',
        'Bakficka',
        flare ? 0.09 : 0.095,
        flare ? 0.133 : 0.174,
        flare ? 0.073 : 0.092,
        flare ? 0.066 : 0.079
      );
    else pair('p', 'Framficka', 0.105, flare ? 0.107 : 0.135, 0.075, 0.028);
    pair('thigh', 'Lår', 0.106, 0.355, flare ? 0.089 : 0.125, 0.2);
    pair('calf', 'Underben', 0.11, 0.69, flare ? 0.09 : 0.125, 0.33);
    pair('hem', 'Benslut', 0.115, 0.913, flare ? 0.15 : 0.145, 0.089);
    pair('line', 'Längs benet', 0.11, 0.6, flare ? 0.072 : 0.11, 0.645);
    pair('waist', 'Linning', 0.074, 0.039, 0.061, 0.016);
    pair('knee', 'Knä', 0.102, 0.502, flare ? 0.062 : 0.115, 0.095);
    pair('full', 'Midja till benslut', 0.107, 0.495, flare ? 0.058 : 0.087, 0.917);
  } else {
    zone(
      'mid',
      back ? 'Rygg' : 'Bröst',
      0,
      hood ? (back ? 0.575 : 0.406) : 0.397 * size,
      hood ? 0.3 : 0.35,
      (hood ? (back ? 0.41 : 0.205) : 0.39) * size
    );
    pair('top', back ? 'Skuldra' : 'Bröst', 0.134, (hood ? 0.36 : 0.295) * size, 0.106, 0.114 * size);
    if (back) zone('neck', hood ? 'Under huvan' : 'Nacke', 0, hood ? 0.372 : 0.16, 0.165, 0.058);
    if (!back && hood) zone('pouch', 'Magficka', 0, 0.774, 0.2, 0.112);
    pair('arm', 'Ärm', hood ? 0.318 : 0.347, hood ? 0.415 : 0.374, hood ? 0.072 : 0.097, hood ? 0.172 : 0.106);
    if (!hood) pair('edge', 'Längs sidan', 0.196, 0.594 * size, 0.055, 0.502 * size);
    else pair('cuff', 'Mudd', 0.326, 0.835, 0.055, 0.055);
    zone('hem', 'Nederkant', 0, (hood ? 0.807 : 0.859) * size, 0.334, 0.07);
  }
  const offset = jeans ? (flare ? (back ? 928 : 330) : back ? 937 : 320) / 1254 : (hood ? 326 : 320) / 627;
  const top = jeans ? (flare ? 29 : 17) / 1254 : (hood ? 25 : 22) / 627;
  const box = !original ? [1.12 * w, 1.08 * h, 0, h / 2] : jeans ? [0.5 * w, 1.027 * h, 0, 0.475 * h] : [w * 1.04, h * size * 1.035, 0, 0.465 * h * size];
  function art() {
    const uid = 'fabric' + Math.random().toString(36).slice(2);
    if (!original) return wardrobe.illustration(style, back, w, h, d.tone || color, uid);
    const src = wearAssets[jeans ? style : kind + '-' + side];
    if (!src)
      return (
        '<g transform="scale(' +
        w / (jeans ? 1110 : 870) +
        ' ' +
        h / (jeans ? 1050 : 742) +
        ')">' +
        window.garmentArt(kind, side, d.tone) +
        '</g>'
      );
    let filter = '',
      effect = '';
    if (!jeans || d.tone !== color) {
      const base = jeans ? (flare ? 0.195 : 0.34) : 0.72;
      const values = d.tone
        .slice(1)
        .match(/../g)
        .map((v) => parseInt(v, 16) / 255);
      const matrix =
        values
          .map((v) => {
            const gain = Math.min(2.6, 0.59 + v * 0.58 + (jeans ? 0.11 : 0));
            return [0.299 * gain, 0.587 * gain, 0.114 * gain, 0, v - base * gain].join(' ');
          })
          .join(' ') + ' 0 0 0 1 0';
      filter =
        '<defs><filter id="' +
        uid +
        '" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="' +
        matrix +
        '"/></filter></defs>';
      effect = ' filter="url(#' + uid + ')"';
    }
    const img =
      '<image id="' +
      uid +
      'img" href="' +
      src +
      '" x="' +
      -w * offset +
      '" y="' +
      -top * h +
      '" width="' +
      w +
      '" height="' +
      h +
      '" preserveAspectRatio="none"' +
      effect +
      '/>';
    const rect = (x, y, b, a, off = 0) =>
      '<svg x="' +
      x +
      '" y="' +
      y +
      '" width="' +
      b +
      '" height="' +
      a +
      '" viewBox="' +
      [x, y + off, b, a].join(' ') +
      '" overflow="hidden"><use href="#' +
      uid +
      'img"/></svg>';
    return (
      filter +
      '<defs>' +
      img +
      '</defs>' +
      (jeans
        ? rect(-0.246 * w, -0.03 * h, 0.49 * w, 1.03 * h)
        : crop
          ? rect(-0.55 * w, -0.04 * h, 1.1 * w, 0.69 * h) + rect(-0.55 * w, 0.65 * h, 1.1 * w, 0.1 * h, 0.245 * h)
          : '<use href="#' + uid + 'img"/>')
    );
  }
  for (const [k, z] of Object.entries(zones)) {
    const custom = d.measure4?.[id + '-' + side + '-' + k];
    if (custom) zones[k] = [z[0], z[1] + custom.x, z[2] + custom.y, custom.w, custom.h];
  }
  const shape = wearSilhouette(d);
  zones.free = ['Hela ytan', shape.x, shape.y, shape.w, shape.h];
  return { id, name, box, zones, art };
}
function wearZone(d) {
  let z = wearCalc(d).zones;
  return Object.hasOwn(z, d.zone) ? z[d.zone] : Object.values(z)[0];
}
function wearTarget(d, width, height, maximize = false) {
  const shape = d.zone === 'free' && wearSilhouette(d);
  if (!shape) return innerZone4(d);
  const target = wardrobe.fitSpot(shape, width, height, Object.values(wearCalc(d).zones), maximize);
  return ['Fri placering', target.x, target.y, target.w, target.h];
}
function wearBox() {
  if (focusPocket && photoTool5.active(doc)) {
    const [, x, y, w, h] = wearZone(doc);
    return [w * 1.35, h * 1.35, x, y];
  }
  const c = wearCalc(doc);
  if (!focusPocket || doc.zone === 'free') return c.box;
  const [, x, y, w, h] = wearZone(doc);
  if (doc.kind === 'jeans' && !doc.photo && zoneKey4(doc).startsWith('p'))
    return [
      c.box[0],
      Math.max(c.box[1] * 0.34, h * 1.2),
      0,
      Math.min(c.box[1] * 0.799, Math.max(c.box[1] * 0.15, y)),
    ];
  return [Math.max(235, w * 1.65), Math.max(230, h * 1.7), x, y];
}
function wearArtwork() {
  const mapped = photoTool5.active(doc);
  if (mapped) return photoTool5.artwork(mapped);
  if (doc.zone === 'free' && wearSilhouette()) {
    return wearCalc(doc).art() + (doc.guide ? wearFreeGuide(wearSilhouette(), false) : '');
  }
  const [, x, y, w, h] = wearZone(doc);
  return (
    wearCalc(doc).art() +
    guideMargin4() +
    (doc.guide
      ? '<g fill="none" stroke-width="1.5"><rect x="' +
        (x - w / 2) +
        '" y="' +
        (y - h / 2) +
        '" width="' +
        w +
        '" height="' +
        h +
        '" stroke="#ffffff"/><rect x="' +
        (x - w / 2) +
        '" y="' +
        (y - h / 2) +
        '" width="' +
        w +
        '" height="' +
        h +
        '" stroke="#6746dc" stroke-dasharray="5 4"/></g>'
      : '')
  );
}
function wearKey() {
  return [
    JSON.stringify(doc.photoMap5),
    doc.kind,
    doc.model,
    doc.side,
    doc.tone,
    doc.zone,
    doc.guide,
    doc.photo,
    doc.photoW,
    doc.garmentSize,
    JSON.stringify(doc.measure4),
  ].join('|');
}

function wearSelect(k, label, values, current) {
  return (
    '<label class="line">' +
    label +
    '<select data-wear="' +
    k +
    '" aria-label="' +
    label +
    '">' +
    options(values, current) +
    '</select></label>'
  );
}
function wearModes(d) {
  const intent = d === doc ? (doc.zone === 'free' ? 'free' : 'zone') : wearDraftIntent;
  const help = {
    zone: 'Välj ett område och justera måtten efter ditt plagg.',
    free: 'Flytta och rita fritt på hela sidan. Konturen visar den uppskattade tygytan.',
    all: 'Fyll tygytan med strass. Justera avstånd, mönster och kant innan du lägger till stenarna.',
  };
  return `<div class="wearMode" role="group" aria-label="Designläge">
    ${[['zone','Placering'],['free','Fritt'],['all','All-over']].map(([key,title]) =>
      `<button type="button" data-wear-mode="${key}" aria-pressed="${intent === key}" title="${help[key]}">${title}</button>`).join('')}
  </div><small class="wearModeHint">${help[intent]}</small>`;
}
function wearControls(d) {
  if (d.photo) return photoTool5.controls(d);
  const c = wearCalc(d),
    [, , , w, h] = wearZone(d);
  const sz = wearSelect(
    'size',
    'Storlek',
    Object.fromEntries(Object.keys(wardrobe.sizes(c.id)).map((k) => [k, k])),
    wardrobe.sizeFor(c.id, d.garmentSize)
  );
  const area = wearSelect(
    'zone',
    'Placering',
    Object.fromEntries(
      Object.entries(c.zones).filter(([id]) => id !== 'free').map(([id, z]) => [id, z[0] + (d === doc ? ' · ' + zoneItems4(id).length : '')])
    ),
    d.zone
  );
  return (
    '<div class="row">' +
    sz +
    '<input type="color" aria-label="Plaggfärg" data-wardrobe="tone" value="' +
    d.tone +
    '"></div>' +
    sideTabs4(d) +
    wearModes(d) +
    (d.zone === 'free' ? '' : area) +
    '<div class="row"><small>' +
    (d.measure4?.[zonePath4(d)] || d.zone === 'free' && wardrobe.measured(d.measure4?.[wearMeasurePath(d)]) ? '' : 'Ca ') +
    lengthLabel(w) +
    ' × ' +
    lengthLabel(h) +
    ' ' +
    measureUnit +
    '</small><label class="wear-guide"><input data-wear="guide" type="checkbox" ' +
    (d.guide ? 'checked' : '') +
    (d.zone === 'free' ? '>Visa kontur' : '>Visa zon') + '</label></div>' +
    (d.zone === 'free' && d !== doc ? '<details class="wearMeasure"><summary>Mät hela ytan</summary>' + wearMeasureFields(d) + '</details>' : '')
  );
}
function wearMeasureFields(d) {
  const shape = wearSilhouette(d);
  const input = (key, name) =>
    `<label>${name} <input data-flat-mm="${key}" type="text" inputmode="decimal" value="${unitValue4(shape[key])}"> ${measureUnit}</label>`;
  const reset = wardrobe.measured(d.measure4?.[wearMeasurePath(d)])
    ? '<button type="button" class="outline" data-flat-act="reset">Återställ</button>' : '';
  return `<div class="wearMeasureBody">
    <small>Mät konturen i bilden från kant till kant på plagget när det ligger plant. Måtten gäller båda sidor i den här storleken. Dina motiv behåller sin storlek.</small>
    <div>${input('w','Bredd')}${input('h','Höjd')}</div>
    <small role="alert"></small>
    <div>${reset}<button type="button" class="primary" data-flat-act="apply">Använd mått</button></div>
  </div>`;
}
function wearMeasureApply(d, reset = false) {
  const current = wearSilhouette(d);
  const fields = $dialog.querySelector('.wearMeasureBody');
  const measurements = { ...d.measure4 };
  const path = wearMeasurePath(d);
  if (reset) delete measurements[path];
  else {
    const read = key => {
      const value = fields.querySelector('[data-flat-mm="' + key + '"]').value.trim();
      return /^\d+(?:[.,]\d+)?$/.test(value) ? inMM4(value) : NaN;
    };
    const w = read('w'), h = read('h');
    if (!wardrobe.measured({ w, h })) {
      fields.querySelector('[role=alert]').textContent = 'Bredd och höjd ska vara ' + unitValue4(40) +
        '–' + unitValue4(1200) + ' ' + measureUnit + ' på båda sidor.';
      return false;
    }
    if (Math.abs(current.w-w)>0.0001 || Math.abs(current.h-h)>0.0001)
      measurements[path] = { w, h, x:0, y:0, margin:0 };
  }
  if (d !== doc) d.measure4 = measurements;
  else {
    $dialog.close();
    rebase4({ measure4: measurements });
    if (both4(doc).some(layer => layer.field20))
      toast('Välj All-over igen för att anpassa befintliga strasslager till de nya måtten.');
  }
  return true;
}
function wearSettings() {
  const c = wearCalc(doc);
  return (
    '<div class="block wearSettings">' +
    button('wearPick', 'Shirt', c.name || 'Eget plaggfoto', 'Välj plagg eller eget foto', 'outline full') +
    wearControls(doc) +
    zoneTools4() +
    '<div class="row stretch">' +
    button('wearPlace', 'Crosshair', 'Placera', 'Centrera utan att skala', 'outline') +
    button('wearFit', 'Scan', 'Anpassa', 'Fyll zonen proportionellt', 'outline') +
    '</div>' +
    (doc.kind === 'jeans' && !doc.photo && /[LR]$/.test(doc.zone || 'pL')
      ? button(
          'other',
          'FlipHorizontal2',
          (doc.zone || 'pL')[0] === 'p' ? 'Kopiera till andra fickan' : 'Kopiera till andra sidan',
          'Spegla motivet och behåll textens läsriktning',
          'outline full'
        )
      : '') +
    '<small>' +
    (sel.length ? 'Gäller markeringen.' : 'Gäller den valda zonen.') +
    ' Kontrollera måtten på ditt plagg.</small></div>'
  );
}
function wearOrigin(d) {
  const b = d.objects?.some((t) => !t.hidden) ? bounds(d.objects.filter((t) => !t.hidden)) : { x: 0, y: 0 };
  const [, x, y] = d.zone === 'free' && b.w ? wearTarget(d, b.w, b.h) : wearZone(d);
  d.dx = x - b.x;
  d.dy = y - b.y;
}
function wearPlace(scaleToFit = false) {
  const items = sel.length ? current() : zoneItems4(zoneKey4(doc));
  if (items.some((t) => t.locked)) return toast('Markera olåsta objekt först.');
  if (!items.length) return toast('Markera först ett objekt eller en zon som innehåller stenar.');
  if (doc.zone === 'free' && items.some(t => t.field20))
    return toast('Markera strasslagret och välj All-over för att anpassa fördelningen.');
  const b = bounds(items),
    [, x, y, w, h] = wearTarget(doc, b.w, b.h, scaleToFit),
    pm = photoTool5.active(doc),
    scale = scaleToFit ? (pm ? photoTool5.fit(pm, b.w, b.h) : Math.min(w / b.w, h / b.h)) : 1;
  if (!scaleToFit && (b.w > w + 0.01 || b.h > h + 0.01))
    toast('Motivet är större än zonen. Välj Anpassa för att få plats.');
  if (items.some((t) => Math.min(t.w, t.h) * scale < 2 || Math.max(t.w, t.h) * scale > 1200))
    return toast('Markeringen går inte att skala till zonen. Prova Placera.');
  change(() => {
    const movedLinks = new Set(items.filter((t) => t.zone !== zoneKey4(doc) && t.link4).map((t) => t.link4));
    if (movedLinks.size) {
      for (const t of doc.objects) if (movedLinks.has(t.link4)) delete t.link4;
      toast('Speglingen frigjordes när du bytte zon.');
    }
    for (const t of items) {
      t.x = (t.x - b.x) * scale + x - doc.dx;
      t.y = (t.y - b.y) * scale + y - doc.dy;
      t.w *= scale;
      t.h *= scale;
      t.zone = zoneKey4(doc);
    }
    sel = items.map((t) => t.id);
    resetView();
  });
}
let wearDraft, wearNew, wearReturn20, wearDraftIntent = 'zone', wearAudience = '', wearSection = '';
function wearModel(k) {
  if (!Object.hasOwn(wearModels, k)) return {};
  const [, kind, , , tone] = wearModels[k];
  const model = {
    model: k,
    kind,
    tone,
    side: kind === 'jeans' ? 'back' : 'front',
    garmentSize: wardrobe.sizeFor(k),
    zone: kind === 'jeans' ? 'pL' : 'mid',
    photo: null,
    guide: true,
  };
  if (!wardrobe.photographic(k)) {
    const zones = wardrobe.placements(k, model.side === 'back', 1, 1);
    if (!Object.hasOwn(zones, model.zone)) model.zone = Object.keys(zones)[0];
  }
  return model;
}
function wearPicker(start = false) {
  wearNew = start;
  wearReturn20 = start && $dialog.open ? ($dialog.classList.contains('home20') ? home20 : fileMenu) : null;
  wearDraft = start || wearId(doc) === 'blank'
    ? {}
    : {
        kind: doc.kind,
        model: doc.model,
        side: doc.side,
        tone: doc.tone,
        garmentSize: doc.garmentSize,
        zone: doc.zone,
        guide: doc.guide,
        photo: doc.photo,
        photoW: doc.photoW,
        photoRatio: doc.photoRatio,
        measure4: doc.measure4,
        photoMap5: doc.photoMap5,
      };
  wearAudience = '';
  wearSection = '';
  wearDraftIntent = wearDraft.zone === 'free' ? 'free' : 'zone';
  wearRender('.wearTile.active');
}
function wearPreview(d, withZone) {
  const c = wearCalc(d),
    [a, b, x, y] = c.box,
    [, u, v, w, h] = wearZone(d);
  return (
    '<svg viewBox="' +
    [x - a / 2, y - b / 2, a, b].join(' ') +
    '" aria-hidden="true">' +
    c.art() +
    (withZone && d.guide
      ? d.zone === 'free' && wearSilhouette(d)
        ? wearFreeGuide(wearSilhouette(d), true)
        : '<rect x="' +
        (u - w / 2) +
        '" y="' +
        (v - h / 2) +
        '" width="' +
        w +
        '" height="' +
        h +
        '" fill="#6944ff" fill-opacity=".29" stroke="#fff" stroke-dasharray="8 5" stroke-width="2"/>'
      : '') +
    '</svg>'
  );
}
function wearRender(focus) {
  const d = wearDraft,
    id = wearId(d);
  const cards = $('.wearCards'),
    left = cards?.scrollLeft || 0,
    top = cards?.scrollTop || 0,
    configTop = $('.wearConfig')?.scrollTop || 0;
  const reuse = !!cards && wearInDialog() && !focus?.startsWith('[data-wear-audience') && focus !== '[data-wear-section]';
  const ids = Object.keys(wearModels).filter(k => wardrobe.fits(k, wearAudience, wearSection));
  const sections = [...new Set(Object.keys(wearModels)
    .filter(k => wardrobe.fits(k, wearAudience, ''))
    .map(k => wearModels[k][6]))];
  const filters = `<div class="wearFilters">
    <div role="group" aria-label="Välj kollektion">
      ${['', 'Dam', 'Herr', 'Barn', 'Accessoarer'].map(a =>
        `<button type="button" data-wear-audience="${a}" aria-pressed="${wearAudience === a}">${a || 'Alla'}</button>`).join('')}
    </div>
    <select aria-label="Kategori" data-wear-section>${options(Object.fromEntries(['',...sections].map(s=>[s,s || 'Alla kategorier'])), wearSection)}</select>
    <span role="status">${ids.length}${ids.length === 1 ? ' modell' : ' modeller'}</span>
    <button class="wearOwn" type="button" data-act="wearPhoto">${I('ImagePlus')} Eget plaggfoto</button>
  </div>`;
  const models = reuse ? '' : ids
    .map(
      (k) =>
        '<button type="button" class="wearTile ' +
        (k === id ? 'active' : '') +
        '" data-act="wearModel:' +
        k +
        '" aria-pressed="' +
        (k === id) +
        '">' +
        wearPreview(wearModel(k), false) +
        '<b>' +
        wearModels[k][0] +
        '</b></button>'
    )
    .join('');
  const browse =
    '<div class="wearBrowse">' + filters + '<div class="wearCards">' +
    (wearNew && !wearAudience && !wearSection
      ? '<button class="wearTile ' +
        (!id ? 'active' : '') +
        '" data-act="wearModel:blank" aria-pressed="' + !id + '">' +
        I('SquareDashedMousePointer') +
        '<b>Tom arbetsyta</b></button>'
      : '') +
    models +
    '<input id="wearFile" hidden accept="image/png,image/jpeg,image/webp" type="file"></div></div>';
  const settings =
    (id
      ? '<div class="wearPhoto">' +
        wearPreview(d, true) +
        '</div><h3>' +
        (d.photo ? 'Ditt foto' : wearModels[id][0]) +
        '</h3>' +
        wearControls(d) +
        '<small>Uppskattade mått. Vänster och höger avser bilden. Kontrollera sömmar och beslag på ditt plagg.</small>' +
        (!wearNew && id !== wearId(doc) && both4(doc).length
          ? '<p class="notice">Förslag för den här sidan · ' +
            e(wearZone(d)[0]) +
            '. Kontrollera mått, sömmar och nitar efter bytet.</p>'
          : '') +
        ''
      : !wearNew
        ? '<div class="wearEmpty">' + I('Shirt') +
          '</div><h3>Välj ett plagg</h3><p>Välj storlek och placering. Motivet behåller sina mått.</p>'
      : '<div class="wearEmpty">' +
        I('PanelsTopLeft') +
        '</div><h3>Tom arbetsyta</h3><div class="row">' +
        ['w', 'h']
          .map(
            (k, i) =>
              '<label class="box">' +
              (i ? 'H' : 'B') +
              '<input type="text" inputmode="decimal" aria-label="' +
              (i ? 'Höjd' : 'Bredd') +
              '" required aria-describedby="canvasRange20 canvasError20" data-wear="' +
              k +
              '" value="' +
              unitValue4(d[k] ?? 200) +
              '"><small>' +
              measureUnit +
              '</small></label>'
          )
          .join('') +
        '</div><small id="canvasRange20">Bredd och höjd ska vara ' +
        unitValue4(40) + '–' + unitValue4(1200) + ' ' + measureUnit +
        '.</small><small id="canvasError20" role="alert"></small><p>Välj ett plagg när du vill. Du kan ändra måtten på arbetsytan senare.</p>') +
    '';
  const actions =
    (wearNew ? button('save', 'FileDown', 'Spara nuvarande projekt') : '<small>Din design följer med.</small>') +
    '<div>' +
    button('close', '', 'Avbryt') +
    button(wearNew ? 'new' : 'wearApply', '', wearDraftIntent === 'all' ? 'Ställ in All-over' :
      wearNew ? 'Börja designa' : 'Visa på plagg', undefined, 'primary',
      !wearNew && !id ? 'disabled' : '') +
    '</div>';
  if (reuse) {
    for (const tile of cards.querySelectorAll('.wearTile')) {
      const active = tile.dataset.act === 'wearModel:' + (id || 'blank');
      tile.classList.toggle('active', active);
      tile.setAttribute('aria-pressed', String(active));
    }
    $('.wearConfig').innerHTML = settings;
    $('.wearActions').innerHTML = actions;
    cards.scrollTo(left, top);
  } else {
    const body = '<div class="wearBody">' + browse + '<section class="wearConfig">' + settings +
      '</section></div><div class="wearActions">' + actions + '</div>';
    dialog(wearNew ? 'Vad vill du skapa?' : 'Välj plagg', body, 'wearDialog');
  }
  if (focus) {
    if (focus.startsWith('[data-')) $('.wearConfig').scrollTop = configTop;
    const target = $dialog.querySelector(focus) || $dialog.querySelector('.wearTile.active') || $dialog.querySelector('.wearTile');
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  $('#wearFile').onchange = (ev) => {
    const file = ev.target.files[0];
    ev.target.value = '';
    wearPhoto(file);
  };
}
// Keep cutouts, including holes inside the silhouette, in the same private
// photo asset. Opaque imports retain the smaller JPEG representation.
function encodeGarmentPhoto(canvas, quality) {
  const { width, height } = canvas;
  const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  for (let i = 3; i < rgba.length; i += 4)
    if (rgba[i] !== 255) return canvas.toDataURL('image/png');
  return canvas.toDataURL('image/jpeg', quality);
}
async function wearPhoto(file) {
  if (!file) return;
  const draft = wearDraft;
  try {
    if (file.size > 12e6 || !/^image\/(jpeg|webp|png)$/.test(file.type)) throw Error();
    const src = URL.createObjectURL(file),
      im = new Image();
    im.src = src;
    try {
      await im.decode();
    } finally {
      URL.revokeObjectURL(src);
    }
    if (draft !== wearDraft || !wearInDialog()) return;
    const factor = Math.min(1, 1500 / Math.max(im.width, im.height)),
      c = document.createElement('canvas'),
      id = uid();
    c.width = Math.max(1, Math.round(im.width * factor));
    c.height = Math.max(1, Math.round(im.height * factor));
    const ctx = c.getContext('2d');
    ctx.drawImage(im, 0, 0, c.width, c.height);
    assetMap[id] = encodeGarmentPhoto(c, 0.88);
    wearDraftIntent = 'zone';
    wearDraft = {
      ...wearModel('tee'),
      ...(!wearNew && wearId(doc) !== 'blank' ? { side: doc.side } : {}),
      photo: id,
      photoRatio: c.height / c.width,
      photoW: 650,
    };
    wearRender('.wearConfig [data-photo-start]');
  } catch {
    if (draft === wearDraft && wearInDialog()) toast('Välj en läsbar PNG, JPG eller WebP under 12 MB.');
  }
}
async function wearRestore(d, assets) {
  if (wearId(d) === 'blank') return;
  if (d.photo) {
    if (!/^[a-z0-9]+$/.test(d.photo) || !Number.isFinite(d.photoW) || d.photoW < 50 || d.photoW > 3500)
      throw Error();
    let src = assets[d.photo];
    if (typeof src !== 'string' || !/^data:image\/(jpeg|png);base64,[a-zA-Z0-9+/]+={0,2}$/.test(src)) throw Error();
    let im = await decode(src);
    if (d.photoMap5 && (im.width !== d.photoMap5.uw || im.height !== d.photoMap5.uh))
      throw Error('Fotots mått har ändrats');
    assetMap[d.photo] = src;
    d.photoRatio = im.height / im.width;
  }
  d.garmentSize = wardrobe.sizeFor(wearId(d), d.garmentSize);
}

function wearInDialog() {
  return $dialog.open && $dialog.classList.contains('wearDialog');
}
function validateCanvas20(normalize = false) {
  const invalid = [];
  for (const el of $$('.wearConfig [data-wear="w"], .wearConfig [data-wear="h"]')) {
    const raw = el.value.trim(),
      value = /^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?$/.test(raw) ? raw.replace(/\s/g, '') : raw,
      mm = /^\d+(?:[.,]\d+)?$/.test(value) ? inMM4(value) : NaN,
      ok = mm >= 40 && mm <= 1200;
    el.setAttribute('aria-invalid', String(!ok));
    if (!ok) invalid.push(el.dataset.wear === 'w' ? 'bredden' : 'höjden');
    else {
      wearDraft[el.dataset.wear] = mm;
      if (normalize) el.value = unitValue4(mm);
    }
  }
  $('#canvasError20').textContent = invalid.length ? 'Kontrollera ' + invalid.join(' och ') + '.' : '';
  $dialog.querySelector('[data-act="new"]').disabled = !!invalid.length;
  return !invalid.length;
}
function wearChange(k, v) {
  const dialog = wearInDialog();
  const d = dialog ? wearDraft : doc;
  if (!dialog && ['zone', 'side', 'size'].includes(k) && seamOpen4() && seam4?.pts.length) {
    seamApply4();
    if (seamOpen4()) {
      render();
      return;
    }
  }
  if (!dialog && k === 'side') return switchSide4(v);
  if (!dialog && k === 'size') return rebase4({ garmentSize: v });
  if (!dialog) snapshot();
  if (k === 'size') d.garmentSize = v;
  if (k === 'zone') {
    d.zone = v;
    d.guide = true;
    if (!dialog) {
      focusPocket = v !== 'free';
      if (v === 'free') wearFreeFace(d);
    }
  }
  if (k === 'side') {
    d.side = v;
    if (!Object.hasOwn(wearCalc(d).zones, d.zone)) d.zone = Object.keys(wearCalc(d).zones)[0];
  }
  if (k === 'tone') d.tone = v;
  if (k === 'photoWidth') d.photoW = clamp(inMM4(v) || 650, 50, 3500);
  if (k === 'guide') d.guide = v;
  if (k === 'w' || k === 'h') return validateCanvas20(true);
  if (dialog) {
    if (k === 'photoWidth') {
      const [, , , w, h] = wearZone(d);
      $('.wearConfig .row small').textContent = 'Ca ' + lengthLabel(w) + ' × ' + lengthLabel(h) + ' ' + measureUnit;
    } else wearRender(k === 'side' ? '.wearConfig [data-act="side:' + d.side + '"]' :
      k === 'zone' && d.zone === 'free' ? '[data-wear-mode="' + wearDraftIntent + '"]' : '[data-wear="' + k + '"]');
    return;
  }
  if (!visible().length) wearOrigin(doc);
  else if (['side', 'size', 'photoWidth'].includes(k)) focusPocket = false;
  if (k === 'zone' || k === 'side' || k === 'size' || k === 'photoWidth') resetView();
  update();
}
document.addEventListener('click', (ev) => {
  const flat = ev.target.closest('[data-flat-act]');
  if (flat) {
    const fromPicker = wearInDialog();
    if (wearMeasureApply(fromPicker ? wearDraft : doc, flat.dataset.flatAct === 'reset') && fromPicker)
      wearRender('.wearMeasure summary');
    return;
  }
  const el = ev.target.closest('[data-wear-audience],[data-wear-mode]');
  if (!el) return;
  if (el.hasAttribute('data-wear-audience')) {
    wearAudience = el.dataset.wearAudience;
    wearSection = '';
    return wearRender('[data-wear-audience="' + wearAudience + '"]');
  }
  const inPicker = wearInDialog(), d = inPicker ? wearDraft : doc;
  const next = el.dataset.wearMode;
  if (next === 'all' && !inPicker) return openAllOver();
  if (inPicker) wearDraftIntent = next;
  if (next === 'zone' && d.zone !== 'free')
    return el.closest('.wearSettings,.wearConfig')?.querySelector('[data-wear="zone"]')?.focus();
  wearChange('zone', next === 'zone' ? Object.keys(wearCalc(d).zones)[0] : 'free');
});
document.addEventListener('change', (ev) => {
  const el = ev.target,
    k = el.dataset.wear;
  if (el.hasAttribute('data-wear-section')) {
    wearSection = el.value;
    return wearRender('[data-wear-section]');
  }
  if (k) wearChange(k, el.type === 'checkbox' ? el.checked : el.value);
});
document.addEventListener(
  'input',
  (ev) => {
    const el = ev.target;
    if (wearInDialog() && ['w', 'h'].includes(el.dataset.wear)) validateCanvas20();
    if (el.dataset.wardrobe === 'tone') {
      ev.stopImmediatePropagation();
      if (wearInDialog()) {
        wearDraft.tone = el.value;
        $('.wearPhoto').innerHTML = wearPreview(wearDraft, true);
      } else {
        if (!el.dataset.snapshot) {
          snapshot();
          el.dataset.snapshot = 1;
        }
        doc.tone = el.value;
        paint();
      }
    }
  },
  true
);
document.addEventListener('change', (ev) => {
  if (ev.target.dataset.wardrobe === 'tone' && !wearInDialog()) update();
});
function wearCommit() {
  const d = wearDraft,
    id = wearId(d);
  if (!id) {
    if (!wearNew || !validateCanvas20(true)) return;
    wearReturn20 = null;
    return newProject({
      objects: [], name: 'Utan titel', w: d.w, h: d.h, bg: colors.blank,
      kind: 'blank', side: 'front', tone: colors.blank, zone: 'work', dx: 0, dy: 0,
    });
  }
  if ($dialog.querySelector('.wearMeasure[open]') && !wearMeasureApply(d)) return;
  wearReturn20 = null;
  const [, x, y, w, h] = wearZone(d);
  const show = () => {
    mode = 'garment';
    tool = 'select';
    panel = '';
    mini = false;
    rightOpen = false;
    focusPocket = false;
    resetView();
  };
  if (wearNew) {
    newProject({
      ...sample(),
      ...d,
      objects: [],
      name: d.photo ? 'Eget plagg' : wearModels[id][0],
      dx: x,
      dy: y,
      w: Math.max(40, w),
      h: Math.max(40, h),
    });
    show();
    render();
  } else {
    $dialog.close();
    rebase4(d);
    show();
    render();
  }
  if (wearDraftIntent === 'all' && wearSilhouette(doc)) openAllOver();
}
function wearAction(a, k) {
  if (a === 'wearModel') {
    if (k === 'blank' && !wearId(wearDraft)) return $('[data-wear="w"]').focus();
    const intent = k === 'blank' || !wearId(wearDraft) || wearDraft.photo ? 'zone' : wearDraftIntent;
    const preferredSize = wearDraft.garmentSize;
    wearDraft = wearModel(k);
    wearDraftIntent = intent;
    if (k !== 'blank') {
      wearDraft.garmentSize = wardrobe.sizeFor(k, preferredSize);
      if (!wearNew) wearDraft.measure4 = doc.measure4;
      if (!wearNew && both4(doc).length && wearId(doc) !== 'blank') wearDraft.side = doc.side;
      if (intent !== 'zone') wearDraft.zone = 'free';
      if (!Object.hasOwn(wearCalc(wearDraft).zones, wearDraft.zone))
        wearDraft.zone = Object.keys(wearCalc(wearDraft).zones)[0];
    }
    wearRender(k === 'blank' ? '[data-wear="w"]' : '[data-wear="size"]');
  }
  if (a === 'wearPhoto') $('#wearFile').click();
  if (a === 'wearPick') wearPicker();
  if (a === 'wearApply') wearCommit();
  if (a === 'wearPlace' || a === 'wearFit') wearPlace(a === 'wearFit');
}
