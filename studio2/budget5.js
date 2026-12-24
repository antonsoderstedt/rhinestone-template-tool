function budgetJob5(input, done) {
  let worker,
    url,
    closed = false,
    timer;
  function stop() {
    closed = true;
    clearTimeout(timer);
    worker?.terminate();
    if (url) URL.revokeObjectURL(url);
  }
  const fallback = () => {
    worker?.terminate();
    if (!closed)
      timer = setTimeout(() => {
        if (closed) return;
        let lists;
        try { lists = solveBudget5(input, contourClearance); }
        catch { lists = []; }
        done(lists);
      }, 0);
  };
  try {
    url = URL.createObjectURL(
      new Blob(['const solve=' + solveBudget5.toString() + ';const contour=' + contourClearance.toString() +
        ';onmessage=ev=>postMessage(solve(ev.data,contour))'], {
        type: 'text/javascript',
      })
    );
    worker = new Worker(url);
    worker.onmessage = (ev) => {
      if (!closed) done(ev.data);
      stop();
    };
    worker.onerror = (ev) => {
      ev.preventDefault();
      fallback();
    };
    worker.postMessage(input);
  } catch {
    fallback();
  }
  return stop;
}

window.openBudget5 = function () {
  readMeasurements20();
  const baseDocument = doc;
  const old = current().length === 1 && !one().locked && one().budget5 ? one() : null;
  const c = wearCalc(doc),
    zones = Object.fromEntries(Object.entries(c.zones).map(([k, z]) => [k, z[0]]));
  const cfg = old?.budget5 || {};
  const ss = old?.ss || 'SS6',
    zone = old && Object.hasOwn(zones, old.zone) ? old.zone : zones.fullR ? 'fullR' : zoneKey4(doc);
  const shape = fieldShape20(doc);
  const minEdge = Math.ceil((shape?.minimum || 0) * 100) / 100;
  const seed = Number.isSafeInteger(cfg.seed) ? cfg.seed : 1827,
    ink = old ? stoneColor(old) : palette[0];
  const occupied = () => visible().filter((o) => o !== old).flatMap(points);
  let data = occupied();
  const profile = cutEngine4.getDefaultMaterialProfile();
  const diam = (k) => Math.max(sizes[k], hole20(k).d, cutEngine4.getStoneSizeProfile(k).stoneDiameterMm);
  const number = (id, label, min, max, value, step = 1) =>
    '<label class="stack5">' +
    label +
    '<input type="number" id="budget' +
    id +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    clamp(Number(value) || min, min, max) +
    '" required></label>';
  const range = (label, id, val) =>
    '<label class="stack5"><span>' +
    label +
    '<output></output></span><input type="range" id="budget' +
    id +
    '" min="0" max="100" step="1" value="' +
    clamp(Number(val) || 0, 0, 100) +
    '"></label>';
  const names = ['Luftig', 'Mjuk', 'Fyllig'];
  const cards = names
    .map(
      (label, i) =>
        '<button type="button" class="tone5" data-tone="' +
        i +
        '" aria-pressed="false"><span class="swatch5"><svg aria-hidden="true">' +
        c.art() +
        '</svg><canvas></canvas></span><span class="details5"><strong>' +
        label +
        '</strong><span></span><small></small></span></button>'
    )
    .join('');
  const body =
    '<div class="split5"><div class="budgetStage5"><div class="compare5">' +
    cards +
    '</div><p role="status" id="usage5"></p></div>' +
    '<div class="form5"><label class="stack5">Område<select id="budgetZone">' +
    options(zones, zone) +
    '</select></label>' +
    '<div class="grid5">' +
    number('Cap', 'Max nya stenar', 1, 50000, cfg.cap ?? (zones.fullR ? 3200 : 900)) +
    '<label class="stack5">Storlek<select id="budgetSS">' +
    options(Object.fromEntries(Object.keys(sizes).map((k) => [k, k])), ss) +
    '</select></label></div>' +
    number(
      'Gap',
      'Minsta mellanrum (mm)',
      Math.ceil(profile.minimumEdgeSpacingMm * 100) / 100,
      30,
      cfg.gap ?? 1.1,
      0.01
    ) +
    (shape ? number('Margin', 'Kantmarginal på tyget (mm)', minEdge, 800,
      cfg.margin ?? (doc.photo ? minEdge : 10), 0.01) : '') +
    range('Täthet upptill', 'Top', cfg.top ?? 95) +
    range('Täthet nedtill', 'Bottom', cfg.bottom ?? 12) +
    '<div class="grid5">' +
    number('Seed', 'Slumpfrö', 1, 999999, seed) +
    '<button type="button" id="mix5" class="outline">' +
    I('RefreshCw') +
    ' Nytt frö</button></div>' +
    '<p>Behåll fröet för att justera tätheten i samma mönster. Antalet begränsas av ytan, mellanrummet och ditt maxantal.</p>' +
    (old
      ? '<p>Ersätter det valda lagret med en ny toning centrerad i området. Manuella ändringar av lagret ersätts.</p>'
      : '') +
    '</div></div><div class="foot5"><b id="budgetSum5"></b>' +
    button('close', '', 'Avbryt') +
    '<button type="button" class="primary" id="approveBudget5" disabled>' +
    (old ? 'Ersätt toning' : 'Lägg till') +
    '</button></div>';
  dialog('Stenbudget', '' + body, 'studioDialog5 budgetDialog5');
  const boxes = $$('.tone5'),
    apply = $('#approveBudget5'),
    info = $('#usage5'),
    summary = $('#budgetSum5');
  let choice = [0, 1, 2].includes(cfg.choice) ? cfg.choice : 1,
    items = [],
    redraw,
    job,
    serial = 0;
  const f = (k) => $('#budget' + k),
    value = (k) => +f(k).value,
    n = (v) => v.toLocaleString('sv-SE', { maximumFractionDigits: 1 });
  function choose(i) {
    choice = i;
    boxes.forEach((card, j) => card.setAttribute('aria-pressed', j === i));
    const item = items[i];
    apply.disabled = !item?.pts.length;
    summary.textContent = item?.pts.length ? n(data.length + item.pts.length) + ' totalt på sidan' : '';
  }
  function preview(card, list, input, pos) {
    const [x, y] = pos,
      { w, h, d } = input,
      svg = card.querySelector('svg'),
      el = card.querySelector('canvas'),
      a = el.getContext('2d');
    const W = (el.width = Math.round(Math.max(100, svg.clientWidth) * 2)),
      H = (el.height = Math.round(Math.max(140, svg.clientHeight) * 2));
    const scale = Math.min(W / (w * 1.25), H / (h * 1.1));
    svg.setAttribute('viewBox', [x - W / 2 / scale, y - H / 2 / scale, W / scale, H / scale].join(' '));
    a.translate(W / 2, H / 2);
    const dot = (u, v, r) => {
      a.beginPath();
      a.arc(u * scale, v * scale, Math.max(1, r * 0.48 * scale), 0, Math.PI * 2);
      a.fill();
    };
    a.fillStyle = '#ffbb80';
    for (const p of data) dot(p.x + doc.dx - x, p.y + doc.dy - y, p.d);
    a.fillStyle = ink;
    a.shadowColor = '#172135';
    a.shadowBlur = 1;
    for (const [u, v] of list) dot(u, v, d);
  }
  function query() {
    job?.();
    const id = ++serial;
    items = [];
    redraw = null;
    choose(choice);
    for (const k of ['Top', 'Bottom'])
      f(k).previousElementSibling.querySelector('output').textContent = value(k) + ' %';
    for (const b of boxes) {
      b.disabled = true;
      b.querySelector('.details5 span').textContent = '–';
      b.querySelector('small').textContent = '';
    }
    if ($$('.budgetDialog5 input').some((q) => !q.checkValidity())) {
      info.textContent = 'Kontrollera värdena. Ange minst 0,51 mm mellan hålen och högst 50 000 nya stenar.';
      return;
    }
    const zone = f('Zone').value,
      ss = f('SS').value,
      [, x, y, w, h] = innerZone4({ ...doc, zone }),
      cx = x - doc.dx,
      cy = y - doc.dy;
    if (w > 1600 || h > 1600 || w < diam(ss) || h < diam(ss)) {
      info.textContent = 'Ange en zon där stenar ryms, högst 1 600 mm per sida.';
      return;
    }
    const settings = {
      seed: value('Seed'),
      cap: value('Cap'),
      gap: value('Gap'),
      top: value('Top'),
      bottom: value('Bottom'),
    };
    const target = { ...doc, zone };
    const margin = Math.max(zoneMargin4(target), shape ? value('Margin') : 0);
    const input = {
      ...settings,
      w,
      h,
      d: diam(ss),
      minimumGap: profile.minimumEdgeSpacingMm,
      obstacles: data.map((p) => [p.x - cx, p.y - cy, Math.max(p.d, diam(p.ss))]),
      rings: shape ? shape.rings.map(ring => ring.map(([u, v]) => [u - x, v - y])) : null,
      margin,
    };
    info.textContent = 'Beräknar tre toningar…';
    job = budgetJob5(input, (lists) => {
      if (id !== serial || !apply.isConnected || !$dialog.open) return;
      if (!lists.length) {
        info.textContent = 'Välj ett mindre område eller större mellanrum.';
        return;
      }
      for (const [i, list] of lists.entries()) {
        const b = boxes[i],
          qty = list.length;
        const o = base('stroke', 'Toning · ' + names[i], {
          x: cx,
          y: cy,
          w,
          h,
          ss,
          zone,
          pts: list.map(([u, v]) => [u / w, v / h]),
          color: ink,
          exact4: true,
          gap: settings.gap,
          budget5: { ...settings, margin, choice: i },
        });
        if (old) o.id = old.id;
        items.push(o);
        const pad = doc.prod4?.pad || 5,
          plan = sheetPlan(points(o), doc.prod4?.height || 290, pad, profile.minimumEdgeSpacingMm);
        b.disabled = !qty;
        b.querySelector('.details5 span').textContent = n(qty) + ' ' + ss;
        b.querySelector('small').textContent = qty
          ? plan.sheets.length + ' ark · ' + Math.ceil(qty / 144) + ' gross'
          : 'Ingen ryms';
      }
      redraw = () => boxes.forEach((card, i) => preview(card, lists[i], input, [x, y]));
      redraw();
      if (!items[choice].pts.length && items.some((o) => o.pts.length))
        choice = items.findIndex((o) => o.pts.length);
      choose(choice);
      info.textContent = items.some((o) => o.pts.length)
        ? n(w) +
          ' × ' +
          n(h) +
          ' mm' + (shape ? ' · Anpassad till tygets kontur' + (margin ? ' med ' + n(margin) + ' mm sömsmån' : '') : '') +
          ' · Hela gross à 144 stenar. Ark räknas för toningen separat.' +
          (input.obstacles.some(([a, b]) => Math.abs(a) < w && Math.abs(b) < h)
            ? ' Befintliga stenar visas i aprikos.'
            : '')
        : 'Inga stenar ryms. Öka tätheten eller välj ett annat område.';
    });
  }
  boxes.forEach((b, i) => (b.onclick = () => choose(i)));
  $('#mix5').onclick = () => {
    f('Seed').value = 1 + Math.floor(Math.random() * 999999);
    query();
  };
  for (const q of $$('.budgetDialog5 input,.budgetDialog5 select')) q.oninput = query;
  apply.onclick = () => {
    const item = items[choice];
    if (!item?.pts.length || apply.disabled) return;
    if (doc !== baseDocument || (old && !doc.objects.includes(old))) {
      apply.disabled = true;
      info.textContent = 'Projektet ändrades. Öppna stenbudgeten igen.';
      return;
    }
    const changed = readMeasurements20();
    const now = occupied();
    if (changed || now.length !== data.length || now.some((p,i) =>
      p.d !== data[i].d || p.x !== data[i].x || p.y !== data[i].y || p.ss !== data[i].ss)) {
      data = now;
      query();
      toast('Måtten ändrades. Kontrollera toningen igen.');
      return;
    }
    try {
      const probe = points(item);
      if (probe.length !== item.pts.length || cutClearance4([...data, ...probe]).conflicts > cutClearance4(data).conflicts)
        throw Error('För tätt mellan stenar. Justera avståndet.');
    } catch (error) {
      info.textContent = error.message;
      return;
    }
    $dialog.close();
    change(() => {
      if (old) doc.objects[doc.objects.indexOf(old)] = item;
      else doc.objects.push(item);
      doc.zone = item.zone;
      sel = [item.id];
      mode = 'garment';
      panel = '';
      tool = 'select';
      focusPocket = !item.zone.startsWith('full');
      resetView();
    });
  };
  // A changed card height after a job completes must never schedule the next job.
  let width;
  const ro = new ResizeObserver(([entry]) => {
    if (width === entry.contentRect.width) return;
    width = entry.contentRect.width;
    if (apply.isConnected && $dialog.open) redraw?.();
  });
  ro.observe($('.compare5'));
  $dialog.addEventListener(
    'close',
    () => {
      ro.disconnect();
      job?.();
    },
    { once: true }
  );
  query();
};
