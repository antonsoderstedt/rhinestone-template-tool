// Poses live in the fitting room. Only a confirmed flat placement reaches the canvas.
let fittingSession;
async function fittingPhoto(d, garment, stones) {
  const [w, h, cx, cy] = garment.box;
  const scale = 2100 / Math.max(w, h);
  const background = document.createElement('canvas');
  background.width = Math.max(1, Math.round(w * scale));
  background.height = Math.max(1, Math.round(h * scale));
  const image = new Image();
  if (d.photo) image.src = assetMap[d.photo];
  else {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${background.width}" height="${background.height}" viewBox="${cx - w / 2} ${cy - h / 2} ${w} ${h}">${garment.art()}</svg>`;
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  await image.decode();
  const ctx = background.getContext('2d');
  ctx.drawImage(image, 0, 0, background.width, background.height);
  // The front hoodie sheet includes the tip of a neighbouring image below
  // the cuffs. Crop only this bundled asset, never a user's photograph.
  if (!d.photo && wardrobe.photographic(wearId(d)) && d.kind === 'hoodie' && d.side === 'front' && wearAssets['hoodie-front'])
    ctx.clearRect(0, background.height * 0.98, background.width, background.height * 0.02);
  const px = w / 2 - cx,
    py = h / 2 - cy;
  const renderPhoto = createFabricPhoto(
    background,
    w,
    h,
    stones.map((p) => ({ ...p, x: p.x + px, y: p.y + py }))
  );
  const draw = (canvas, s) => renderPhoto(canvas, { ...s, centerX: s.centerX + px, centerY: s.centerY + py });
  return Object.assign(draw, { misses: renderPhoto.misses });
}
function openFitting() {
  fittingSession?.abort();
  const session = (fittingSession = new AbortController());
  const own = wearId(doc);
  const model = own === 'blank' ? 'tee' : own;
  const list = Object.fromEntries(Object.entries(wearModels).map(([k, row]) => [k, row[0]]));
  if (own === 'photo') list.photo = 'Eget plaggfoto';
  const s = {
    model,
    side: doc.side,
    placement: 'original',
    view: 'photo',
    zoom: 1,
    centerX: 0,
    centerY: 0,
    panX: 0,
    panY: 0,
    angle: -32,
    power: 0.78,
    yaw: 0,
    pitch: 0,
    play: false,
    wind: 0.46,
    stiffness: 0.62,
    selection: false,
    borrowed: false,
  };
  const item = (act, icon, label, attr = '') =>
    `<button type="button" data-fit="${act}" ${attr}>${I(icon)}<span>${label}</span></button>`;
  const range = (
    key,
    title,
    start,
    end,
    value
  ) => `<label class="fr-range"><span>${title}<span id="fr-${key}" aria-hidden="true"></span></span>
    <input type="range" min="${start}" max="${end}" value="${value}" aria-label="${title}" data-fr="${key}"></label>`;
  dialog(
    'Foto & 3D',
    `<div class="fr-body">
    <div class="fr-visual">
      <div id="frArea"><div id="frScreen"></div><span id="frWaiting" role="status">Förbereder plagget…</span></div>
      <div class="fr-tools">${item('full', 'Scan', 'Hela plagget')}${item('detail', 'ZoomIn', 'Närbild')}
      ${range('zoom', 'Zoom', 100, 1100, 100)}</div>
    </div>
    <div class="fr-panel">
      <div class="fr-tabs">${item('photo', 'Camera', 'Foto', 'aria-pressed="true"')}${item('space', 'Orbit', '3D', 'aria-pressed="false"')}</div>
      <label>Plagg<select id="frModel">${options(list, model)}</select></label>
      <div id="frSides" class="fr-tabs">${item('front', '', 'Framsida')}${item('back', '', 'Baksida')}</div>
      <label id="frBorrowRow" class="fr-check" hidden><input id="frBorrow" type="checkbox"><span></span></label>
      <label>Placering i förhandsvisningen<select id="frZone"></select></label>
      ${current().some((o) => !o.hidden) && current().length < visible().length ? '<label class="fr-check"><input id="frSelection" type="checkbox"> Visa bara markerat</label>' : ''}
      <small id="frDimensions"></small>
      <small id="frTransfer"></small>
      <details id="frIssues" hidden><summary>Granska berörda stenar</summary><div></div></details>
      <section><h3>${I('Sun')} Studioljus</h3>
        ${range('angle', 'Vinkel', -180, 180, s.angle)}${range('power', 'Styrka', 0, 100, s.power * 100)}
      </section>
      <section id="frSim" hidden><h3>${I('Orbit')} Tyg och rörelse</h3>
        ${item('play', 'Orbit', 'Starta rörelse', 'class="fr-play"')}
        ${range('wind', 'Vind', 0, 100, s.wind * 100)}${range('stiffness', 'Styvhet', 0, 100, s.stiffness * 100)}
        ${range('yaw', 'Rotation', -180, 180, 0)}
        ${range('pitch', 'Lutning', -48, 48, 0)}
      </section>
      <div class="fr-pan" role="group" aria-label="Panorera">
        <span>Panorera</span>
        ${['vänster', 'uppåt', 'nedåt', 'höger'].map((name, i) =>
          item('pan' + i, '', ['←', '↑', '↓', '→'][i], 'aria-label="Panorera ' + name + '"')).join('')}
      </div>
      <small id="frHint"></small>
      <small id="frKeyboard"></small>
      ${item('reset', 'RotateCcw', 'Återställ vy')}
    </div></div>
    <div class="fr-footer"><span id="frReport" role="status" aria-atomic="true"></span>${item('save', 'Download', 'Spara PNG', 'disabled')}${item('variant', 'Copy', 'Spara som variant', 'disabled aria-describedby="frTransfer"')}${item('apply', 'Check', 'Använd placeringen', 'class="primary ts-button" disabled aria-describedby="frTransfer"')}</div>`,
    'fitting-room'
  );
  const area = $('#frArea'),
    screen = $('#frScreen'),
    waiting = $('#frWaiting'),
    report = $('#frReport');
  const live = () => !session.signal.aborted && $dialog.open && area.isConnected;
  const control = (key) => $dialog.querySelector('[data-fit="' + key + '"]');
  const slider = (key) => $dialog.querySelector('[data-fr="' + key + '"]');
  const on = (target, type, listener, opts = {}) =>
    target.addEventListener(type, listener, { ...opts, signal: session.signal });
  let placement = null;
  let pending,
    scene,
    photo,
    d,
    garment,
    marks = [],
    sourceBox,
    focus,
    frame = 0,
    display,
    dragFit,
    zoneMiss = 0,
    reverseZoneMiss = 0;
  const original = () => s.model === own;
  const scaleOf = (key) => (['angle', 'yaw', 'pitch'].includes(key) ? 1 : 100);
  const faceLabel = (side) => (side === 'back' ? 'Baksida' : 'Framsida');
  const otherSide = () => (s.side === 'back' ? 'front' : 'back');
  const drawButton = () => {
    control('play').innerHTML = I(s.play ? 'Pause' : 'Orbit') + (s.play ? 'Pausa rörelse' : 'Starta rörelse');
    control('play').setAttribute('aria-pressed', String(s.play));
  };
  function sliders() {
    for (const input of $$('[data-fr]')) {
      const key = input.dataset.fr;
      input.value = Math.round(s[key] * scaleOf(key));
      const degrees = scaleOf(key) === 1;
      const unit = degrees ? (Math.abs(+input.value) === 1 ? 'grad' : 'grader') : 'procent';
      input.setAttribute('aria-valuetext', input.value + ' ' + unit);
      $('#fr-' + key).textContent = input.value + (degrees ? '°' : ' %');
    }
    drawButton();
  }
  function showError() {
    if (!live()) return;
    pending?.abort();
    scene = photo = null;
    s.play = false;
    drawButton();
    control('play').disabled = true;
    waiting.textContent =
      s.view === 'space'
        ? '3D kunde inte visas. Prova Foto eller en webbläsare med WebGL 2.'
        : 'Bilden kunde inte öppnas. Prova ett annat plagg.';
    waiting.hidden = false;
    report.textContent = 'Projektet är oförändrat.';
    control('save').disabled = true;
  }
  function draw(reset = false) {
    if (!live() || (!scene && !photo)) return;
    const rect = area.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scale = Math.min(2, Math.max(1, devicePixelRatio), 2350 / Math.max(rect.width, rect.height));
    const w = Math.round(rect.width * scale),
      h = Math.round(rect.height * scale);
    try {
      let omitted;
      if (scene) {
        scene.draw({ ...s, w, h }, reset);
        omitted = scene.missed;
      } else {
        if (display.width !== w || display.height !== h) {
          display.width = w;
          display.height = h;
        }
        omitted = photo(display, s);
      }
      waiting.hidden = true;
      control('save').disabled = false;
      const msg = marks.length
        ? fmt(marks.length) + (marks.length === 1 ? ' sten' : ' stenar') + ' på vald sida'
        : 'Inga stenar på denna sida';
      const position = s.borrowed
        ? 'Lånat från ' + (s.side === 'front' ? 'baksidan' : 'framsidan')
        : s.placement === 'original'
          ? 'Projektets placering'
          : 'Tillfällig placering';
      const reverseMiss = scene?.misses?.[1]?.length || 0;
      const text = [
        faceLabel(s.side) + (d.photo ? '' : ' · ' + d.garmentSize),
        msg,
        omitted ? fmt(omitted) + (scene ? ' utan träff på rätt plaggdel' : ' utanför tyget i vyn') : '',
        zoneMiss ? fmt(zoneMiss) + ' utanför den fria ytan' : '',
        reverseMiss ? faceLabel(otherSide()) + ' · ' + fmt(reverseMiss) + ' utan träff på rätt plaggdel' : '',
        reverseZoneMiss ? faceLabel(otherSide()) + ' · ' + fmt(reverseZoneMiss) + ' utanför den fria ytan' : '',
        position,
      ]
        .filter(Boolean)
        .join(' · ');
      if (report.textContent !== text) report.textContent = text;
      report.classList.toggle('fr-warn', omitted + zoneMiss + reverseMiss + reverseZoneMiss > 0);
    } catch {
      showError();
    }
  }
  function redraw() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  }
  function home(detail = false) {
    if (!sourceBox || !focus) return;
    const [w, h, cx, cy] = sourceBox;
    s.centerX = detail ? focus.x : cx;
    s.centerY = detail ? focus.y : cy;
    const aspect = area.clientWidth / Math.max(1, area.clientHeight);
    const zoom = Math.max(h, w / aspect) / Math.max(64, focus.h * 1.35, (focus.w * 1.4) / aspect);
    s.zoom = detail ? Math.max(1, Math.min(11, zoom)) : 1;
    s.yaw = 0;
    s.pitch = 0;
    s.panX = 0;
    s.panY = 0;
    sliders();
  }
  function defaultZone(zones, frameData) {
    return Object.hasOwn(zones, frameData?.zone) ? frameData.zone : Object.keys(zones)[0];
  }
  function stones(target, zones, frameData, objects, placement, width, height) {
    const atProject = placement === 'original';
    const fallback = defaultZone(zones, frameData);
    const m = photoTool5.active(target);
    const beyondPhoto = m && photoTool5.outsideCheck(m);
    const shape = wearSilhouette(target);
    const layers = frameData?.objects || objects;
    const numbers = new Map(layers.map((o, i) => [o, i + 1]));
    const counts = new Map();
    for (const o of layers) if (o.name) counts.set(o.name, (counts.get(o.name) || 0) + 1);
    const pts = objects
      .filter((o) => !o.hidden)
      .flatMap((o, layer) => {
        const zone = atProject ? (Object.hasOwn(zones, o.zone) ? o.zone : fallback) : placement;
        const number = numbers.get(o) ?? layer + 1;
        const label = o.name && counts.get(o.name) > 1 ? o.name + ' · Lager ' + number + ' nedifrån' : o.name || 'Lager ' + number;
        return points(o).map((p, index) => ({
          x: p.x + (atProject ? frameData.dx : 0),
          y: p.y + (atProject ? frameData.dy : 0),
          d: cutEngine4.getStoneSizeProfile(p.ss).stoneDiameterMm,
          holeD: p.d,
          color: mapped20(p),
          zone,
          zoneName: zones[zone][0],
          layer: label,
          layerId: o.id ?? layer,
          index: index + 1,
        }));
      });
    if (!pts.length) return pts;
    if (!atProject) {
      const { x, y } = extents(pts, true);
      for (const p of pts) {
        p.x += zones[placement][1] - x;
        p.y += zones[placement][2] - y;
      }
    }
    // Measure the flat cutting holes in the relevant face's own zones.
    // Only then move each optical crystal to the hanging panel.
    for (const p of pts) {
      const margin = target.measure4?.[s.model + '-' + target.side + '-' + p.zone]?.margin || 0;
      p.outside = beyondPhoto
        ? beyondPhoto(p)
        : p.zone === 'free' && shape
          ? !wearContains(shape, p.x, p.y, p.holeD / 2 + margin)
          : canvasGeometry20.zonePlacement([{ x: p.x, y: p.y, d: p.holeD }], zones[p.zone], 0, 0, margin).misses > 0;
      if (s.view === 'space' && wardrobe.photographic(s.model) && /^arm[LR]$/.test(p.zone)) {
        const shift = sleeveOffset(target.kind, p.zone, width, height, s.model === 'baby', p);
        p.x += shift.x;
        p.y += shift.y;
      }
    }
    return pts;
  }
  function extents(pts, holes = false) {
    let l = Infinity,
      r = -Infinity,
      t = Infinity,
      b = -Infinity;
    for (const p of pts) {
      const { x, y } = p, d = holes ? p.holeD : p.d;
      l = Math.min(l, x - d / 2);
      r = Math.max(r, x + d / 2);
      t = Math.min(t, y - d / 2);
      b = Math.max(b, y + d / 2);
    }
    return { x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t };
  }
  function describeIssues(sections) {
    const details = $('#frIssues');
    const lines = details.querySelector('div');
    lines.replaceChildren();
    const groups = new Map();
    for (const [section, { stones: pts, side }] of sections.entries()) {
      const absent = new Set(scene ? scene.misses?.[section] : photo?.misses);
      pts.forEach((p, i) => {
        if (!p.outside && !absent.has(i)) return;
        const reason = [
          p.outside ? 'hål utanför fri yta' : '',
          absent.has(i) ? (scene ? 'saknar träff på rätt plaggdel' : 'utanför tyget') : '',
        ].filter(Boolean).join(', ');
        const key = JSON.stringify([side, p.layerId, reason]);
        if (!groups.has(key)) {
          const label = [side === 1 ? 'Framsida' : 'Baksida', p.zoneName, p.layer, reason].join(' · ');
          groups.set(key, { label, ranges: [] });
        }
        const { ranges } = groups.get(key);
        const prev = ranges.at(-1);
        if (prev && p.index === prev[1] + 1) prev[1] = p.index;
        else ranges.push([p.index, p.index]);
      });
    }
    for (const { label, ranges } of groups.values()) {
      const row = document.createElement('p');
      row.textContent = label + ' · sten ' + ranges.map(([a, b]) => a === b ? a : a + '–' + b).join(', ');
      lines.append(row);
    }
    details.hidden = !groups.size;
    const mm = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 4 });
    const sizes = new Map();
    for (const p of marks) {
      sizes.set(p.d + '/' + p.holeD, p);
      if (sizes.size > 3) break;
    }
    const pairs = [...sizes.values()].slice(0, 3).map((p) => mm.format(p.d) + ' / ' + mm.format(p.holeD));
    $('#frDimensions').textContent = [
      sizes.size ? 'Sten / skärhål i mm · ' + pairs.join(' · ') + (sizes.size > 3 ? ' …' : '') : '',
      zoneMiss || reverseZoneMiss ? 'Orange ringar visar skärhål utanför fri yta. Ringarna sparas inte i PNG.' : '',
    ].filter(Boolean).join('. ');
  }
  // Transfer flat hole positions. Camera pan, cloth deformation and sleeve
  // projection belong only to the preview and must not affect the cut.
  function transferPlan(items) {
    const chosen = items.filter(o => !o.hidden);
    const unchanged = s.placement === 'original';
    const note = $('#frTransfer');
    const stop = message => { note.textContent = message; return null; };
    if (unchanged && s.side === doc.side) return stop('Välj en annan placering eller modell för att flytta motivet.');
    if (!chosen.length) return stop('Välj en sida med ett motiv eller låna från andra sidan.');
    if (zoneMiss) return stop('Välj en större yta. Alla hål behöver rymmas i den valda zonen.');
    const copyOnly = !original() && own === 'photo';
    if (!unchanged && !s.borrowed && chosen.some(o => o.locked || o.link4 || o.field20))
      return stop('Lås upp, lossa spegelpar eller anpassa All-over på arbetsytan först.');
    if (!original() && both4(doc).some(o => o.locked || o.field20))
      return stop('Lås upp lager och kontrollera All-over innan du byter modell.');
    const flat = chosen.flatMap(points);
    if (!flat.length) return stop('Inga stenar att placera.');
    const center = extents(flat);
    const zone = garment.zones[s.placement];
    const tx = unchanged ? 0 : zone[1] - center.x;
    const ty = unchanged ? 0 : zone[2] - center.y;
    const source = own === 'blank' ? 'Tom arbetsyta' : own === 'photo' ? 'Eget plaggfoto' : list[own];
    note.textContent = source + ' · ' + faceLabel(doc.side) + ' → ' + (s.borrowed ? 'Kopierar motivet' : s.selection ? 'Flyttar markerade lager' : 'Visar motivet') +
      ' på ' + list[s.model] + ' · ' + faceLabel(s.side) + '. Måtten behålls.' +
      (copyOnly ? ' Spara som variant så att fotot och mätpunkterna finns kvar i originalet.' :
        original() ? '' : ' Modellen ändras på båda sidor.');
    return { chosen, tx, ty, unchanged, copyOnly };
  }

  async function applyPlacement(variant) {
    if (!placement || control(variant ? 'variant' : 'apply').disabled) return;
    if (variant) {
      const check = placement;
      await pending4;
      if (!live() || placement !== check) return;
      if (!head4.rev || head4.dirty || head4.conflict) {
        $('#frTransfer').textContent = 'Spara originalet eller lös projektkonflikten innan du skapar en variant.';
        return;
      }
    }
    const { chosen, tx, ty, unchanged } = placement;
    const originals = chosen.map(o => ({ id: o.id, x: o.x, y: o.y }));
    const before = doc, previousSelection = sel;
    const restore = () => {
      doc = before;
      sel = previousSelection;
      linkMemory4.clear();
      resetView();
    };
    // Stage the change on a copy. A rejected move must leave history and
    // storage untouched, including the reverse face.
    let next, layers;
    doc = structuredClone(before);
    try {
      if (!original()) rebaseInChange4({ ...wearModel(s.model), garmentSize: d.garmentSize, side: doc.side });
      toggleSide4(s.side);
      if (!unchanged) doc.zone = s.placement;
      layers = s.borrowed ? duplicate(chosen, 0) : originals.map(({ id }) => doc.objects.find(o => o.id === id));
      if (!unchanged) {
        layers.forEach((o, i) => {
          o.x = originals[i].x + tx - doc.dx;
          o.y = originals[i].y + ty - doc.dy;
          o.zone = s.placement;
        });
        if (doc.zone === 'free') wearFreeFace();
      }
      if (cutClearance4(visible().flatMap(points), gap20).conflicts ||
          (!original() && cutClearance4((doc.otherSide?.objects || []).filter(o => !o.hidden).flatMap(points), gap20).conflicts))
        throw Error('Stenar skulle överlappa. Välj en annan placering eller flytta övriga lager först.');
      next = doc;
    } catch (error) {
      $('#frTransfer').textContent = error.message;
      return;
    } finally {
      restore();
    }
    if (variant) {
      placement = null;
      next.name = ((before.name || 'Projekt').slice(0,46) + ' · ' + list[s.model]).slice(0,80);
      startProject4(next);
      mode = 'garment';
      render();
      await pending4;
      if (head4.dirty || !head4.rev) return toast('Varianten är öppen. Hämta en projektfil för att behålla den.');
      toast('Varianten är sparad. Originalet finns kvar i Projekt.');
    } else {
      $dialog.close();
      change(() => {
        doc = next;
        doc.guide = true;
        sel = layers.map(o => o.id);
        mode = 'garment';
        focusPocket = false;
        panel = '';
        fabric = '';
        resetView();
      });
      toast('Placeringen är överförd. Ångra återställer hela ändringen.');
    }
    canvas.focus({ preventScroll: true });
  }
  async function loadModel(keepDetail = false) {
    placement = null;
    control('variant').disabled = control('apply').disabled = true;
    $('#frTransfer').textContent = '';
    pending?.abort();
    pending = new AbortController();
    const { signal } = pending;
    scene = photo = null;
    s.play = false;
    dragFit = null;
    sourceBox = focus = null;
    control('play').disabled = true;
    control('detail').disabled = true;
    control('full').disabled = true;
    control('reset').disabled = true;
    slider('zoom').disabled = true;
    drawButton();
    const space = s.view === 'space',
      custom = s.model === 'photo';
    control('photo').setAttribute('aria-pressed', String(!space));
    control('space').setAttribute('aria-pressed', String(space));
    control('space').disabled = custom;
    $('#frSim').hidden = !space;
    $('#frSides').hidden = custom;
    $('#frIssues').hidden = true;
    $('#frDimensions').textContent = '';
    $('#frKeyboard').textContent = space
      ? 'Med fokus på bilden kan du rotera och luta med piltangenterna. Skift + pil panorerar.'
      : 'Med fokus på bilden kan du panorera med piltangenterna.';
    for (const side of ['front', 'back']) control(side).setAttribute('aria-pressed', String(s.side === side));
    $('#frHint').textContent = custom
      ? 'Ditt foto visas med projektets mått. Välj en plaggmodell för 3D.'
      : space
        ? 'Dra för att rotera. Skift + dra för att panorera. Rörelsen visar ett fritt hängande plagg.'
        : 'Dra för att flytta ljuset. Skift + dra för att panorera. Ändringar här påverkar bara förhandsvisningen.';
    waiting.hidden = false;
    waiting.textContent = space ? 'Förbereder 3D-modellen…' : 'Förbereder plagget…';
    report.textContent = '';
    control('save').disabled = true;
    const out = (display = document.createElement('canvas'));
    out.setAttribute('role', 'img');
    out.tabIndex = 0;
    out.setAttribute('aria-describedby', 'frReport frDimensions frKeyboard');
    out.setAttribute('aria-label', (space ? '3D' : 'Foto') + ' · ' + list[s.model]);
    screen.replaceChildren(out);
    area.classList.toggle('fr-space', space);
    try {
      await privateFaces20;
      if (signal.aborted || !live()) return;
      // The layer source is the requested project face, independent of
      // which garment is being tried on. The editor selection is face-local.
      const opposite = s.side !== doc.side;
      const selectedFace = opposite ? doc.otherSide : doc;
      const reverse = opposite ? doc : doc.otherSide;
      const canBorrow = !selectedFace?.objects.some((o) => !o.hidden) && !!reverse?.objects.some((o) => !o.hidden);
      if (!canBorrow) s.borrowed = false;
      $('#frBorrowRow').hidden = !canBorrow;
      $('#frBorrowRow span').textContent = 'Låna motiv från ' + (s.side === 'front' ? 'baksidan' : 'framsidan');
      $('#frBorrow').checked = s.borrowed;
      if (opposite || s.borrowed) s.selection = false;
      if ($('#frSelection')) {
        $('#frSelection').disabled = opposite || s.borrowed;
        $('#frSelection').checked = s.selection;
      }
      const frameData = s.borrowed ? reverse : selectedFace;
      const items = s.selection ? current() : frameData?.objects || [];
      d = {
        ...(original() ? doc : wearModel(s.model)),
        garmentSize: wardrobe.sizeFor(s.model, doc.garmentSize),
        measure4: doc.measure4,
        side: s.side,
      };
      garment = wearCalc(d);
      const zoneSelect = $('#frZone');
      const zones = Object.fromEntries(Object.entries(garment.zones).map(([key, v]) => [key, v[0]]));
      const projectPosition = original() && !!frameData && !s.borrowed;
      if (!Object.hasOwn(zones, s.placement) && (!projectPosition || s.placement !== 'original'))
        s.placement = projectPosition ? 'original' : defaultZone(zones, frameData);
      zoneSelect.innerHTML = options(
        { ...(projectPosition ? { original: 'Som i projektet' } : {}), ...zones },
        s.placement
      );
      const zone = garment.zones[s.placement] || garment.zones[defaultZone(zones, frameData)];
      const template = !custom && !wardrobe.photographic(s.model);
      const { w: width, h } = custom ? { w: garment.box[0], h: garment.box[1] }
        : wearDimensions(d);
      const height = h * (s.model === 'baby' ? 0.74 : 1);
      marks = stones(d, garment.zones, frameData, items, s.placement, width, height);
      zoneMiss = marks.filter((p) => p.outside).length;
      reverseZoneMiss = 0;
      const zoneNames = [...new Set(marks.map((p) => p.zoneName))].join(', ') || zone[0];
      out.setAttribute('aria-label', [
        space ? '3D' : 'Foto', list[s.model], custom ? '' : d.garmentSize, faceLabel(s.side),
        s.placement === 'original' ? 'Som i projektet' : 'Tillfällig placering', zoneNames,
      ].filter(Boolean).join(' · '));
      if (custom) {
        const m = photoTool5.active(d);
        if (!m?.confirmed)
          $('#frHint').textContent =
            'Måtten är preliminära. Kontrollera dem i Mät plaggfoto. Välj en plaggmodell för 3D.';
      }
      if (space && marks.some((p) => /^arm[LR]$/.test(p.zone))) {
        $('#frHint').textContent =
          'Ärmens läge i 3D är uppskattat. Kontrollera sömmen på plagget. Dra för att rotera.';
      }
      focus = marks.length ? extents(marks) : { x: zone[1], y: zone[2], w: zone[3], h: zone[4] };
      if (template) {
        $('#frHint').textContent = space
          ? 'En förenklad 3D-modell utifrån plankonturen. Dra för att rotera.'
          : 'Illustrerad modell med uppskattade mått. Välj Eget plaggfoto för att mäta på ditt plagg.';
      }
      sourceBox = space ? [d.kind === 'jeans' && !template ? width * 0.5 : width, height, 0, height / 2] : garment.box;
      home(keepDetail && marks.length > 0);
      const side = s.side === 'back' ? -1 : 1;
      const sections = [{ side, stones: marks }];
      if (space) {
        if (!s.borrowed && !s.selection && reverse?.objects.length) {
          const other = { ...d, side: otherSide() };
          const zones = wearCalc(other).zones;
          const placement = original() ? 'original' : defaultZone(zones, reverse);
          const back = stones(other, zones, reverse, reverse.objects, placement, width, height);
          sections.push({ side: -side, stones: back });
          reverseZoneMiss = back.filter((p) => p.outside).length;
        }
        const src = studioRoot + '/studio-runtime/fabric3D.js';
        const { fittingScene } = await import(src);
        if (signal.aborted || !live()) return;
        const next = await fittingScene(
          out,
          {
            kind: d.kind,
            width,
            height,
            flare: s.model === 'flare',
            pattern: template ? wearModels[s.model][7] : undefined,
            base: studioRoot,
            color: d.tone,
            sections,
            side,
          },
          signal,
          () => {
            if (!signal.aborted) showError();
          }
        );
        if (signal.aborted || !live()) {
          next.dispose();
          return;
        }
        scene = next;
      } else {
        const result = await fittingPhoto(d, garment, marks);
        if (signal.aborted || !live()) return;
        photo = result;
        if (!custom && !template && !wearAssets[d.kind === 'jeans' ? wearModels[s.model][7] : d.kind + '-' + d.side])
          $('#frHint').textContent =
            'Plaggfotot saknas i det här biblioteket. Här visas en illustration med samma placering.';
      }
      if (!signal.aborted && live()) {
        describeIssues(sections);
        placement = transferPlan(items);
        control('variant').disabled = !placement;
        control('apply').disabled = !placement || placement.copyOnly;
        control('play').disabled = !space;
        control('detail').disabled = !marks.length;
        control('full').disabled = false;
        control('reset').disabled = false;
        slider('zoom').disabled = false;
        draw();
      }
    } catch {
      if (!signal.aborted) showError();
    }
  }

  function switchModel() {
    s.placement = 'original';
    s.view = s.model === 'photo' ? 'photo' : s.view;
    if (s.model === 'photo') s.side = doc.side;
    s.borrowed = false;
    void loadModel();
  }
  function save() {
    if (control('save').disabled || !display.width || !display.height) return;
    const active = pending.signal;
    const space = !!scene;
    const failed = () => {
      if (!active.aborted && live()) {
        report.textContent = 'Bilden kunde inte sparas. Prova att öppna vyn igen.';
        report.classList.add('fr-warn');
      }
    };
    const saved = document.createElement('canvas');
    const scale = Math.max(1, 2048 / Math.max(display.width, display.height));
    saved.width = Math.round(display.width * scale);
    saved.height = Math.round(display.height * scale);
    try {
      if (space) {
        const w = display.width,
          h = display.height;
        const g = saved.getContext('2d');
        const bg = g.createLinearGradient(0, 0, 0, saved.height);
        bg.addColorStop(0, '#f8f6f2');
        bg.addColorStop(1, '#e1dfdc');
        g.fillStyle = bg;
        g.fillRect(0, 0, saved.width, saved.height);
        // Render the same frozen pose at print-preview resolution, then
        // restore the viewport before the browser paints the next frame.
        try {
          scene.draw({ ...s, w: saved.width, h: saved.height, hideWarnings: true });
          g.drawImage(display, 0, 0);
        } finally {
          scene.draw({ ...s, w, h });
        }
      } else photo(saved, { ...s, hideWarnings: true });
      saved.toBlob((blob) => {
        if (!blob) return failed();
        if (!active.aborted && live()) download(blob, 'image/png', space ? '-3D.png' : '-plaggfoto.png');
      });
    } catch {
      failed();
    }
  }
  const directions = [[-1, 0], [0, -1], [0, 1], [1, 0]];
  function pan(dx, dy, start = s) {
    const { width, height } = area.getBoundingClientRect();
    if (!width || !height) return;
    s.panX = start.panX + dx / width;
    s.panY = start.panY + dy / height;
  }
  function nudge(i) {
    const [dx, dy] = directions[i];
    pan(dx * 32, dy * 32);
  }
  function orbit(yaw, pitch) {
    s.yaw = ((((yaw + 180) % 360) + 360) % 360) - 180;
    s.pitch = Math.max(-48, Math.min(48, pitch));
  }
  on(area, 'keydown', (ev) => {
    if (ev.altKey || ev.metaKey || ev.ctrlKey || (!scene && !photo)) return;
    const i = ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'].indexOf(ev.key);
    if (i < 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (ev.shiftKey || !scene) nudge(i);
    else {
      const [x, y] = directions[i];
      orbit(s.yaw + x * 5, s.pitch + y * 5);
      sliders();
    }
    redraw();
  });
  on($dialog, 'click', (ev) => {
    const action = ev.target.closest('[data-fit]')?.dataset.fit;
    if (!action || !live()) return;
    if (action === 'space' || action === 'photo') {
      if (action === s.view) return;
      s.view = action;
      return void loadModel(s.zoom > 1);
    }
    if (action === 'front' || action === 'back') {
      if (s.side === action) return;
      s.side = action;
      s.borrowed = false;
      s.selection = false;
      s.placement = 'original';
      return void loadModel();
    }
    if (/^pan[0-3]$/.test(action)) nudge(+action[3]);
    if (action === 'apply' || action === 'variant') return applyPlacement(action === 'variant');
    if (action === 'save' && (scene || photo)) return save();
    if (action === 'play') {
      s.play = !s.play;
      drawButton();
    }
    if (action === 'reset') {
      Object.assign(s, { power: 0.78, angle: -32, wind: 0.46, stiffness: 0.62, play: false });
      home();
      draw(true);
      return;
    }
    if (action === 'full' || action === 'detail') home(action === 'detail');
    redraw();
  });
  on($dialog, 'change', (ev) => {
    const el = ev.target;
    if (el.id === 'frModel') {
      s.model = el.value;
      return switchModel();
    }
    if (el.id === 'frZone') {
      s.placement = el.value;
      return void loadModel(s.zoom > 1);
    }
    if (el.id === 'frSelection') {
      s.selection = el.checked;
      return void loadModel(s.zoom > 1);
    }
    if (el.id === 'frBorrow') {
      s.borrowed = el.checked;
      s.placement = 'original';
      return void loadModel();
    }
  });
  on($dialog, 'input', (ev) => {
    const key = ev.target.dataset.fr;
    if (!key) return;
    const value = +ev.target.value / scaleOf(key);
    if (key === 'zoom' && s.zoom === 1 && value > 1 && marks.length) {
      s.centerX = focus.x;
      s.centerY = focus.y;
    }
    if (key === 'zoom' && value === 1) home();
    s[key] = value;
    sliders();
    redraw();
  });
  on(area, 'pointerdown', (ev) => {
    if (ev.button !== 0 || !ev.isPrimary) return;
    area.setPointerCapture(ev.pointerId);
    dragFit = {
      id: ev.pointerId,
      x: ev.clientX,
      y: ev.clientY,
      yaw: s.yaw,
      pitch: s.pitch,
      angle: s.angle,
      panX: s.panX,
      panY: s.panY,
      pan: ev.shiftKey,
    };
  });
  on(area, 'pointermove', (ev) => {
    if (dragFit?.id !== ev.pointerId || !sourceBox) return;
    const dx = ev.clientX - dragFit.x,
      dy = ev.clientY - dragFit.y;
    if (dragFit.pan) {
      pan(dx, dy, dragFit);
    } else if (s.view === 'space') {
      orbit(dragFit.yaw + dx * 0.53, dragFit.pitch + dy * 0.31);
    } else s.angle = Math.max(-180, Math.min(180, dragFit.angle + dx * 0.65));
    sliders();
    redraw();
  });
  on(area, 'lostpointercapture', () => {
    dragFit = null;
  });
  for (const name of ['dragover', 'drop'])
    on($dialog, name, (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
  const obs = new ResizeObserver(redraw);
  obs.observe(area);
  session.signal.addEventListener(
    'abort',
    () => {
      pending?.abort();
      cancelAnimationFrame(frame);
      obs.disconnect();
    },
    { once: true }
  );
  on($dialog, 'close', () => {
    if (!$dialog.open) session.abort();
  });
  void loadModel();
}
