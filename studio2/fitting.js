// Read-only fitting room. All poses and placements live in this dialog only.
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
  if (!d.photo && d.kind === 'hoodie' && d.side === 'front' && wearAssets['hoodie-front'])
    ctx.clearRect(0, background.height * 0.98, background.width, background.height * 0.02);
  const px = w / 2 - cx,
    py = h / 2 - cy;
  const renderPhoto = createFabricPhoto(
    background,
    w,
    h,
    stones.map((p) => ({ ...p, x: p.x + px, y: p.y + py }))
  );
  return (canvas, s) => renderPhoto(canvas, { ...s, centerX: s.centerX + px, centerY: s.centerY + py });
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
    angle: -32,
    power: 0.78,
    yaw: 0,
    pitch: 0,
    play: false,
    wind: 0.46,
    stiffness: 0.62,
    selection: false,
  };
  const item = (act, icon, label, attr = '') =>
    `<button type="button" data-fit="${act}" ${attr}>${I(icon)}<span>${label}</span></button>`;
  const range = (
    key,
    title,
    start,
    end,
    value
  ) => `<label class="fr-range"><span>${title}<output id="fr-${key}"></output></span>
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
      <label>Placering i förhandsvisningen<select id="frZone"></select></label>
      ${current().some((o) => !o.hidden) && current().length < visible().length ? '<label class="fr-check"><input id="frSelection" type="checkbox"> Visa bara markerat</label>' : ''}
      <section><h3>${I('Sun')} Studioljus</h3>
        ${range('angle', 'Vinkel', -180, 180, s.angle)}${range('power', 'Styrka', 0, 100, s.power * 100)}
      </section>
      <section id="frSim" hidden><h3>${I('Orbit')} Tyg och rörelse</h3>
        ${item('play', 'Orbit', 'Starta rörelse', 'class="fr-play"')}
        ${range('wind', 'Vind', 0, 100, s.wind * 100)}${range('stiffness', 'Styvhet', 0, 100, s.stiffness * 100)}
        ${range('yaw', 'Rotation', -180, 180, 0)}
      </section>
      <small id="frHint"></small>
      ${item('reset', 'RotateCcw', 'Återställ vy')}
    </div></div>
    <div class="fr-footer"><span id="frReport" aria-live="polite"></span>${item('save', 'Download', 'Spara PNG', 'class="primary ts-button" disabled')}</div>`,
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
    borrowed = false,
    zoneMiss = 0;
  const original = () => s.model === own;
  const scaleOf = (key) => (['angle', 'yaw'].includes(key) ? 1 : 100);
  const drawButton = () => {
    control('play').innerHTML = I(s.play ? 'Pause' : 'Orbit') + (s.play ? 'Pausa rörelse' : 'Starta rörelse');
    control('play').setAttribute('aria-pressed', String(s.play));
  };
  function sliders() {
    for (const input of $$('[data-fr]')) {
      const key = input.dataset.fr;
      input.value = Math.round(s[key] * scaleOf(key));
      $('#fr-' + key).textContent = input.value + (scaleOf(key) === 1 ? '°' : ' %');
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
      const position = borrowed
        ? 'Tillfällig placering från ' + (doc.side === 'back' ? 'baksidan' : 'framsidan')
        : s.placement === 'original'
          ? 'Projektets placering'
          : 'Tillfällig placering';
      report.textContent = [
        msg,
        omitted ? fmt(omitted) + ' utanför tyget i vyn' : '',
        zoneMiss ? fmt(zoneMiss) + ' utanför den fria ytan' : '',
        position,
      ]
        .filter(Boolean)
        .join(' · ');
      report.classList.toggle('fr-warn', omitted > 0 || zoneMiss > 0);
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
    sliders();
  }
  function stones(objects, dx, dy, byZone) {
    return objects
      .filter((o) => !o.hidden)
      .flatMap((o) => {
        const shift = byZone?.(o.zone) || { x: 0, y: 0 };
        return points(o).map((p) => ({
          x: p.x + dx + shift.x,
          y: p.y + dy + shift.y,
          d: cutEngine4.getStoneSizeProfile(p.ss).stoneDiameterMm,
          color: mapped20(p),
        }));
      });
  }
  function extents(pts) {
    let l = Infinity,
      r = -Infinity,
      t = Infinity,
      b = -Infinity;
    for (const { x, y, d } of pts) {
      l = Math.min(l, x - d / 2);
      r = Math.max(r, x + d / 2);
      t = Math.min(t, y - d / 2);
      b = Math.max(b, y + d / 2);
    }
    return { x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t };
  }
  async function loadModel(keepDetail = false) {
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
    out.setAttribute('aria-label', (space ? '3D' : 'Foto') + ' · ' + list[s.model]);
    screen.replaceChildren(out);
    area.classList.toggle('fr-space', space);
    try {
      await privateFaces20;
      if (signal.aborted || !live()) return;
      d = original() ? { ...doc, side: s.side } : { ...wearModel(s.model), side: s.side };
      garment = wearCalc(d);
      const zoneSelect = $('#frZone');
      const zones = Object.fromEntries(Object.entries(garment.zones).map(([key, v]) => [key, v[0]]));
      const opposite = original() && s.side !== doc.side;
      const frameData = opposite ? doc.otherSide : doc;
      borrowed = opposite && !frameData?.objects.some((o) => !o.hidden);
      const projectPosition = original() && !!frameData && !borrowed;
      if (!Object.hasOwn(zones, s.placement) && (!projectPosition || s.placement !== 'original'))
        s.placement = projectPosition ? 'original' : Object.keys(zones)[0];
      zoneSelect.innerHTML = options(
        { ...(projectPosition ? { original: 'Som i projektet' } : {}), ...zones },
        s.placement
      );
      const items = opposite && !borrowed ? frameData.objects : s.selection ? current() : visible();
      if ($('#frSelection')) $('#frSelection').disabled = opposite && !borrowed;
      const zone = garment.zones[s.placement] || wearZone(d);
      const atProject = s.placement === 'original';
      const [, , mw, mh] = wearModels[s.model] || [];
      const factor = wearSizes[d.garmentSize] || 1;
      const width = mw * factor,
        height = mh * (1 + (factor - 1) * 0.52) * (s.model === 'baby' ? 0.74 : 1);
      const adjust = (key) =>
        space ? sleeveOffset(d.kind, key, width, height, s.model === 'baby') : { x: 0, y: 0 };
      marks = atProject
        ? stones(items, frameData.dx, frameData.dy, (key) => adjust(key || frameData.zone))
        : stones(items, 0, 0);
      zoneMiss = 0;
      if (!atProject && marks.length) {
        const { x, y } = extents(marks);
        const shift = adjust(s.placement);
        for (const p of marks) {
          p.x += zone[1] + shift.x - x;
          p.y += zone[2] + shift.y - y;
        }
        const margin = d.measure4?.[s.model + '-' + s.side + '-' + s.placement]?.margin || 0;
        zoneMiss = canvasGeometry20.zonePlacement(marks, zone, -shift.x, -shift.y, margin).misses;
      }
      if (custom) {
        const m = photoTool5.active(d);
        if (m) zoneMiss = photoTool5.outsideMarks(m, marks);
        if (!m?.confirmed)
          $('#frHint').textContent =
            'Måtten är preliminära. Kontrollera dem i Mät plaggfoto. Välj en plaggmodell för 3D.';
      }
      if (
        space &&
        (atProject ? items.some((o) => /^arm[LR]$/.test(o.zone || frameData.zone)) : /^arm[LR]$/.test(s.placement))
      ) {
        $('#frHint').textContent =
          'Placeringen följer ärmens vinkel i 3D. Kontrollera sömmen på plagget. Dra för att rotera.';
      }
      focus = marks.length ? extents(marks) : { x: zone[1], y: zone[2], w: zone[3], h: zone[4] };
      sourceBox = space ? [d.kind === 'jeans' ? width * 0.5 : width, height, 0, height / 2] : garment.box;
      home(keepDetail && marks.length > 0);
      if (space) {
        const side = s.side === 'back' ? -1 : 1;
        const sections = [{ side, stones: marks }];
        const reverse = opposite ? doc : doc.otherSide;
        if (original() && !borrowed && !s.selection && reverse?.objects.length)
          sections.push({
            side: -side,
            stones: stones(reverse.objects, reverse.dx, reverse.dy, (key) => adjust(key || reverse.zone)),
          });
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
        if (!custom && !wearAssets[d.kind === 'jeans' ? s.model : d.kind + '-' + d.side])
          $('#frHint').textContent =
            'Plaggfotot saknas i det här biblioteket. Här visas en illustration med samma placering.';
      }
      if (!signal.aborted && live()) {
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
    s.side = original() ? doc.side : wearModel(s.model).side;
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
          scene.draw({ ...s, w: saved.width, h: saved.height });
          g.drawImage(display, 0, 0);
        } finally {
          scene.draw({ ...s, w, h });
        }
      } else photo(saved, s);
      saved.toBlob((blob) => {
        if (!blob) return failed();
        if (!active.aborted && live()) download(blob, 'image/png', space ? '-3D.png' : '-plaggfoto.png');
      });
    } catch {
      failed();
    }
  }
  on($dialog, 'click', (ev) => {
    const action = ev.target.closest('[data-fit]')?.dataset.fit;
    if (!action || !live()) return;
    if (action === 'space' || action === 'photo') {
      if (action === s.view) return;
      s.view = action;
      return void loadModel(s.zoom > 1);
    }
    if (action === 'front' || action === 'back') {
      s.side = action;
      s.placement = 'original';
      return void loadModel();
    }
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
      cx: s.centerX,
      cy: s.centerY,
      pan: ev.shiftKey,
    };
  });
  on(area, 'pointermove', (ev) => {
    if (dragFit?.id !== ev.pointerId || !sourceBox) return;
    const dx = ev.clientX - dragFit.x,
      dy = ev.clientY - dragFit.y;
    if (dragFit.pan) {
      const mm = Math.max(sourceBox[0] / area.clientWidth, sourceBox[1] / area.clientHeight) / s.zoom;
      s.centerX = dragFit.cx - dx * mm;
      s.centerY = dragFit.cy - dy * mm;
    } else if (s.view === 'space') {
      s.yaw = ((((dragFit.yaw + dx * 0.53 + 180) % 360) + 360) % 360) - 180;
      s.pitch = Math.max(-48, Math.min(48, dragFit.pitch + dy * 0.31));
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
