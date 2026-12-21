// Commands only describe a seam. The ordinary seam solver owns the preview and the final coordinates.
function parseSeam5(input) {
  const text = input
      .toLowerCase()
      .trim()
      .replace(/(\d),(\d)/g, '$1.$2'),
    c = {};
  if (/(?:^|\s)(?:åtta|noll|tio|elva|tolv|0)\s*rad/.test(text)) return { err: 'Välj en eller två rader.' };
  if (!text) return { err: 'Beskriv en söm eller välj ett exempel.' };
  if (/\b(?:tre|fyra|fem|sex|sju|åtta|nio|\d{2,}|[3-9])\s*(?:rader|rad\b)/u.test(text))
    return { err: 'Välj en eller två rader.' };
  if (/\b(två|2)\s*rader|dubbel/.test(text)) c.rows4 = 2;
  else if (/\b(en|1)\s*rad|enkel/.test(text)) c.rows4 = 1;
  if (/ovanför|uppåt|höger|utanför/.test(text)) c.side4 = -1;
  else if (/nedanför|nedåt|vänster|innanför|under /.test(text)) c.side4 = 1;
  if (/hjärt/.test(text)) c.heart4 = !/(utan|ta bort|inget)\s+(?:ett\s+)?hjärt/.test(text);
  const ss = text.match(/\bss\s*(\d+)/);
  if (ss) {
    c.ss = 'SS' + ss[1];
    if (!Object.hasOwn(sizes, c.ss)) return { err: 'Välj en stenstorlek som finns i listan.' };
  }
  const bend = text.match(/(?:böj(?:ning)?|kurva)\s*(-?\d+)\s*%/);
  if (bend) {
    c.curve4 = Number(bend[1]);
    if (Math.abs(c.curve4) > 40) return { err: 'Välj en böjning mellan −40 och 40 %.' };
  }
  for (const m of text.matchAll(/(-?\d+(?:\.\d+)?)\s*(mm|cm)/g)) {
    const v = +(Number(m[1]) * (m[2] === 'mm' ? 1 : 10)).toFixed(4);
    const before = text.slice(0, m.index),
      after = text.slice(m.index + m[0].length);
    if (/mellanrum(?: på)?\s*$|stenavstånd\s*$/.test(before) || /^\s*(?:mellanrum|mellan sten)/.test(after)) {
      if (v < 0.51 || v > 6) return { err: 'Mellanrummet ska vara 0,51–6 mm.' };
      c.gap = v;
    } else if (/radie\s*$/.test(before)) {
      if (v < 1 || v > 25) return { err: 'Nitskyddets radie ska vara 1–25 mm.' };
      c.nit4 = v;
    } else {
      if (v < 0 || v > 20) return { err: 'Ange högst 20 mm från sömmen.' };
      if (c.edge4 != null) return { err: 'Ange ett sömmått och skriv ”mellanrum” vid stenavståndet.' };
      c.edge4 = v;
    }
  }
  const avoid = /nitar|nit(ar)?\b|nitskydd/.test(text);
  if (!Object.keys(c).length && !avoid)
    return { err: 'Jag kan tolka rader, sömmått, mellanrum, sida, SS, böjning, hjärta och nitskydd.' };
  return { c, avoid };
}
function openCommand5() {
  const source = visible().filter((o) => o.seam4 && !o.locked);
  const orig = one()?.seam4 && !one().locked ? one() : source.length === 1 ? source[0] : null;
  const pending = seamOpen4() && seam4?.pts.length ? structuredClone(seam4) : null;
  let a,
    opts,
    shield = false,
    requested = false,
    last = null,
    point = -1,
    parsed = true,
    box;
  const phrases = [
    'Två rader 6 mm innanför sömmen, undvik nitarna',
    'En rad 4 mm ovanför med hjärta',
    'SS6, dubbel rad 5 mm nedanför, 1,2 mm mellanrum',
  ];
  const slider = (id, l, min, max, step, u) =>
    '<label class="stack5"><span>' +
    l +
    '<output id="out5' +
    id +
    '"></output></span><input type="range" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" data-cmd="' +
    id +
    '" data-u="' +
    u +
    '"></label>';
  const control = (id, l, pairs) =>
    '<label class="stack5">' + l + '<select data-cmd="' + id + '">' + options(pairs, '') + '</select></label>';
  dialog(
    'Beskriv en söm',
    '<div class="split5"><div class="mock5"><div id="seamScene5"></div><div class="row"><button id="restart5">' +
      I('Undo2') +
      'Rita om</button><button id="shield5">' +
      I('ShieldCheck') +
      'Nitskydd</button><button id="undoShield5">Ångra skydd</button></div><p id="step5" role="status"></p></div><div class="form5"><label class="stack5">Söm<select id="pickSeam5">' +
      (pending ? '<option value="pending">Pågående söm</option>' : '') +
      source.map((o, i) => '<option value="' + o.id + '">' + e(o.name) + ' · ' + (i + 1) + '</option>').join('') +
      '<option value="">Markera en ny söm</option></select></label><div><label class="stack5">Vad vill du ändra?<textarea id="sentence5" rows="2" maxlength="230" placeholder="Två rader 6 mm innanför sömmen"></textarea></label><div class="row cmdActions5"><select id="ex5" aria-label="Välj ett exempel"><option value="">Exempel…</option>' +
      ['Dubbel med nitskydd', 'Enkel med hjärta', 'SS6 med mellanrum']
        .map((l, i) => '<option value="' + i + '">' + l + '</option>')
        .join('') +
      '</select><button id="parse5" class="outline">Tolka text</button></div><small id="parsed5" role="status">Texten tolkas lokalt. Granska reglagen före godkännande.</small></div><div class="grid5">' +
      control('rows4', 'Rader', { 1: 'En rad', 2: 'Två rader' }) +
      control('side4', 'Sida', { '-1': 'Ovanför', 1: 'Nedanför' }) +
      '</div>' +
      slider('edge4', 'Från söm', 0, 20, 0.1, 'mm') +
      slider('curve4', 'Böjning', -40, 40, 1, '%') +
      '<div class="grid5">' +
      control('ss', 'Stenar', Object.fromEntries(Object.keys(sizes).map((x) => [x, x]))) +
      '<label><input id="heart5" type="checkbox"> Hjärta</label></div>' +
      slider('gap', 'Mellanrum', 0.51, 6, 0.01, 'mm') +
      slider('nit4', 'Skyddsradie', 1, 25, 0.5, 'mm') +
      '</div></div><div class="foot5"><b id="total5"></b>' +
      button('close', '', 'Avbryt') +
      '<button id="cmdApply5" class="primary">Godkänn söm</button></div>',
    'studioDialog5'
  );
  const picker = $('#pickSeam5'),
    message = $('#parsed5'),
    sentence = $('#sentence5'),
    target = $('#seamScene5'),
    apply = $('#cmdApply5');
  picker.value = pending ? 'pending' : orig?.id || '';
  function load() {
    const o = source.find((t) => t.id === picker.value);
    a = o
      ? {
          id: o.id,
          pts: o.rawLine.map(([x, y]) => world(o, x * o.w, y * o.h)),
          guards: o.seam4.guards.map(([x, y, r, id]) => [...world(o, x * o.w, y * o.h), r, id]),
        }
      : picker.value === 'pending'
        ? structuredClone(pending)
        : freshSeam4();
    opts = {
      ...brush,
      kind: 'seam',
      sym: false,
      ...(o
        ? {
            ss: o.ss,
            gap: o.gap,
            color: o.color,
            side4: o.seam4.side4,
            rows4: o.seam4.rows4,
            edge4: o.seam4.edge4,
            curve4: o.seam4.curve4,
            heart4: o.seam4.heart4,
          }
        : {}),
    };
    const [, x, y, w, h] = wearZone(doc);
    const bb = o ? bounds([o]) : { x: x - doc.dx, y: y - doc.dy, w, h };
    const width = Math.max(bb.w * 1.35, bb.h * 1.45, 105);
    box = [bb.x - width / 2, bb.y - width / 2, width, width];
    target.innerHTML =
      '<svg viewBox="' +
      [box[0] + doc.dx, box[1] + doc.dy, width, width].join(' ') +
      '" aria-hidden="true">' +
      wearCalc(doc).art() +
      '</svg><canvas width="920" height="920" aria-label="Markera tre punkter längs sömmen"></canvas>';
    const el = target.querySelector('canvas');
    const coord = (ev) => {
      let b = el.getBoundingClientRect();
      return [
        box[0] + (width * (ev.clientX - b.left)) / b.width,
        box[1] + (width * (ev.clientY - b.top)) / b.height,
      ];
    };
    el.onpointerdown = (ev) => {
      const p = coord(ev);
      if (shield) {
        if (a.guards.length < 2400) a.guards.push([...p, opts.nit4, uid()]);
      } else {
        point = a.pts.findIndex((t) => ptDistance(t, p) < width * 0.036);
        if (point < 0 && a.pts.length < 3) {
          point = a.pts.length;
          a.pts.push(p);
        }
        if (point >= 0) el.setPointerCapture(ev.pointerId);
      }
      if (a.pts.length === 3 && requested && a.guards.length === 0) shield = true;
      draw();
    };
    el.onpointermove = (ev) => {
      if (point >= 0 && el.hasPointerCapture(ev.pointerId)) {
        a.pts[point] = coord(ev);
        draw();
      }
    };
    el.onlostpointercapture = () => (point = -1);
    shield = false;
    requested = false;
    parsed = true;
    if (sentence.value.trim()) parse();
    else draw();
  }
  function parse() {
    const { c, err, avoid } = parseSeam5(sentence.value);
    parsed = !err;
    if (c) Object.assign(opts, c);
    requested = !!avoid;
    shield = requested && !a.guards.length && a.pts.length === 3;
    message.textContent = err || 'Förslaget visas i reglagen. Du kan finjustera det direkt.';
    draw();
  }
  function draw() {
    const old = brush,
      oldSeam = seam4;
    try {
      brush = opts;
      seam4 = a;
      last = seamDraft4();
    } finally {
      brush = old;
      seam4 = oldSeam;
    }
    const vertical =
      a.pts.length === 3 && Math.abs(a.pts[2][1] - a.pts[0][1]) > Math.abs(a.pts[2][0] - a.pts[0][0]);
    for (const el of $$('dialog [data-cmd]')) {
      const k = el.dataset.cmd;
      if (k === 'side4')
        for (const v of el.options)
          v.textContent = (vertical ? ['Vänster', 'Höger'] : ['Nedanför', 'Ovanför'])[+v.value === -1 ? 1 : 0];
      el.value = opts[k];
      if (el.dataset.u) $('#out5' + k).textContent = decimal4(+opts[k]) + ' ' + el.dataset.u;
    }
    $('#heart5').checked = opts.heart4;
    $('#shield5').setAttribute('aria-pressed', String(shield));
    $('#shield5').classList.toggle('active', shield);
    $('#undoShield5').disabled = !a.guards.length;
    const g = target.querySelector('canvas').getContext('2d'),
      z = 920 / box[2],
      u = (x) => (x - box[0]) * z,
      v = (y) => (y - box[1]) * z;
    g.clearRect(0, 0, 920, 920);
    g.fillStyle = '#0b102733';
    g.fillRect(0, 0, 920, 920);
    g.globalAlpha = 0.48;
    for (const t of visible())
      if (t.id !== a.id) for (const p of points(t)) stone(g, u(p.x), v(p.y), p.d * z * 0.47, p.color);
    g.globalAlpha = 1;
    function mark(x, y, r, ink) {
      g.beginPath();
      g.arc(u(x), v(y), r, 0, 7);
      g.fillStyle = ink;
      g.fill();
    }
    for (const [x, y, r] of a.guards) mark(x, y, r * z, '#ff577b99');
    g.beginPath();
    for (const [x, y] of last?.baseline || a.pts) g.lineTo(u(x), v(y));
    g.lineWidth = 3;
    g.strokeStyle = '#e7e0ff';
    g.setLineDash([9, 7]);
    g.stroke();
    g.setLineDash([]);
    if (last) {
      for (const [x, y] of last.ps)
        stone(g, u(last.o.x + x), v(last.o.y + y), sizes[opts.ss] * z * 0.47, opts.color);
      for (const [x, y] of last.blocked) mark(last.o.x + x, last.o.y + y, 5, '#ff6587');
    }
    for (const p of a.pts) {
      mark(...p, 13, '#fff');
      mark(...p, 9, '#6948ee');
    }
    const missing = requested && !a.guards.length,
      minMove = sizes[opts.ss] / 2 + 0.51;
    if (opts.edge4 < minMove) $('#out5edge4').textContent = decimal4(minMove) + ' mm (min)';
    $('#step5').textContent =
      a.pts.length < 3
        ? 'Markera ' + ['starten', 'mitten', 'slutet'][a.pts.length] + ' på sömmen i bilden.'
        : shield
          ? 'Klicka på varje nit. Rosa områden hålls fria.'
          : missing
            ? 'Var sitter nitarna? Välj Nitskydd och markera dem.'
            : 'Dra i punkterna för att forma sömmen. ' +
              (last?.blocked.length ? last.blocked.length + ' spärrade lägen visas i rosa.' : '');
    if (missing && a.pts.length === 3 && !shield)
      $('#step5').textContent = 'Markera varje nit med Nitskydd innan du godkänner.';
    $('#total5').textContent = last?.ps.length
      ? last.ps.length + ' stenar · ' + opts.ss
      : a.pts.length === 3
        ? 'Inga stenar ryms'
        : 'Välj söm';
    apply.disabled = !parsed || !last?.ps.length || missing;
  }
  picker.onchange = load;
  $('#parse5').onclick = parse;
  $('#ex5').onchange = (ev) => {
    if (ev.target.value !== '') {
      sentence.value = phrases[+ev.target.value];
      parse();
    }
  };
  sentence.oninput = () => {
    parsed = false;
    apply.disabled = true;
    message.textContent = 'Tryck på Tolka text för att visa ändringen.';
  };
  sentence.onkeydown = (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault();
      parse();
    }
  };
  $('#restart5').onclick = () => {
    a.pts = [];
    shield = false;
    draw();
  };
  $('#shield5').onclick = () => {
    shield = !shield;
    draw();
  };
  $('#undoShield5').onclick = () => {
    a.guards.pop();
    draw();
  };
  $('#heart5').onchange = (ev) => {
    opts.heart4 = ev.target.checked;
    draw();
  };
  for (const s of $$('dialog [data-cmd]'))
    s.oninput = () => {
      opts[s.dataset.cmd] = s.dataset.cmd === 'ss' ? s.value : +s.value;
      draw();
    };
  apply.onclick = () => {
    if (apply.disabled || !last) return;
    $dialog.close();
    brush = opts;
    seam4 = a;
    seamApply4();
    if (mode === 'preview') mode = 'garment';
    fitAll();
    render();
  };
  load();
}
