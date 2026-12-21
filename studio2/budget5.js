// Work in the garment plane across all sheets. A seed always ranks the same
// lattice sites, even when the cap changes. This function can run in isolation.
function solveBudget5({ w, h, d, gap, seed, cap, top, bottom, obstacles, outline, margin }) {
  const hash = (col, row) => {
    let n = seed ^ Math.imul(col + 1, 0x68e31da4) ^ Math.imul(row + 1, 0xb5297a4d);
    n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
    n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  function inside(x, y) {
    if (!outline) return true;
    let ok = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [a, b] = outline[j],
        [c, f] = outline[i],
        u = c - a,
        v = f - b;
      if (b > y !== f > y && x < a + (u * (y - b)) / v) ok = !ok;
      const t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1)));
      if ((a + t * u - x) ** 2 + (b + t * v - y) ** 2 < (d / 2 + margin + 0.002) ** 2) return false;
    }
    return ok;
  }
  const cell = obstacles.reduce((m, p) => Math.max(m, p[2]), d) + gap + 0.01,
    bins = new Map();
  for (const p of obstacles) {
    const k = Math.floor(p[0] / cell) * 65536 + Math.floor(p[1] / cell);
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(p);
  }
  function room(x, y) {
    if (!bins.size) return true;
    const k = Math.floor(x / cell) * 65536 + Math.floor(y / cell);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const candidates = bins.get(k + 65536 * i + j);
        if (candidates)
          for (const [a, b, r] of candidates)
            if ((x - a) ** 2 + (y - b) ** 2 < ((r + d) / 2 + gap + 0.002) ** 2) return false;
      }
    return true;
  }
  const pitch = d + gap + 0.006,
    dy = pitch * Math.sqrt(0.75),
    nr = Math.floor((h - d) / dy) + 1,
    nc = Math.floor((w - d) / pitch) + 1;
  if (nr < 1 || nc < 1 || nr * nc > 350000) return [];
  const candidates = [];
  for (let j = 0; j < nr; j++) {
    const y = (j - (nr - 1) / 2) * dy,
      t = nr > 1 ? j / (nr - 1) : 0.5,
      n = nc - (nc > 1 ? j % 2 : 0);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * pitch;
      if ((nc > 1 || !(j % 2)) && inside(x, y) && room(x, y)) candidates.push([x, y, t, hash(i, j)]);
    }
  }
  return [0.66, 0.83, 1].map((factor, id) => {
    const exponent = [2.5, 1.35, 0.76][id],
      ranked = [];
    for (const [x, y, t, v] of candidates) {
      const blend = top >= bottom ? (1 - t) ** exponent : t ** exponent;
      const weight = (Math.min(top, bottom) + Math.abs(top - bottom) * blend) / 100;
      if (v < weight) ranked.push([x, y, v / weight]);
    }
    // Apply the cap by rank, never by row or per sheet.
    ranked.sort((a, b) => a[2] - b[2]);
    ranked.length = Math.min(
      ranked.length,
      Math.max(1, Math.floor(cap * factor)),
      Math.ceil(ranked.length * factor)
    );
    return ranked.sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(([x, y]) => [x, y]);
  });
}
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
        if (!closed) done(solveBudget5(input));
      }, 0);
  };
  try {
    url = URL.createObjectURL(
      new Blob(['const solve=' + solveBudget5.toString() + ';onmessage=ev=>postMessage(solve(ev.data))'], {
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
  const old = current().length === 1 && !one().locked && one().budget5 ? one() : null;
  const c = wearCalc(doc),
    zones = Object.fromEntries(Object.entries(c.zones).map(([k, z]) => [k, z[0]]));
  const cfg = old?.budget5 || {};
  const ss = old?.ss || 'SS6',
    zone = old && Object.hasOwn(zones, old.zone) ? old.zone : zones.fullR ? 'fullR' : zoneKey4(doc);
  const seed = Number.isSafeInteger(cfg.seed) ? cfg.seed : 1827,
    ink = old?.color || palette[0];
  const data = visible()
      .filter((o) => o !== old)
      .flatMap(points),
    profile = cutEngine4.getDefaultMaterialProfile();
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
    const m = photoTool5.active(doc);
    const input = {
      ...settings,
      w,
      h,
      d: diam(ss),
      obstacles: data.map((p) => [p.x - cx, p.y - cy, Math.max(p.d, diam(p.ss))]),
      outline: m ? photoTool5.layout(m).poly.map(([u, v]) => [u - x, v - y]) : null,
      margin: m?.margin || 0,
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
          budget5: { ...settings, choice: i },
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
        preview(b, list, input, [x, y]);
      }
      if (!items[choice].pts.length && items.some((o) => o.pts.length))
        choice = items.findIndex((o) => o.pts.length);
      choose(choice);
      info.textContent = items.some((o) => o.pts.length)
        ? n(w) +
          ' × ' +
          n(h) +
          ' mm · Hela gross à 144 stenar. Ark räknas för toningen separat.' +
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
    if (!item?.pts.length) return;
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
  const ro = new ResizeObserver(query);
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
