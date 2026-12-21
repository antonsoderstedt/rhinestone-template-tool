let imported4;
// Parse dimensions and plain circle geometry without ever attaching the uploaded SVG to the document.
function svgInput4(source) {
  if (!source || /<!ENTITY/i.test(source)) return null;
  const svg = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
  if (svg.localName !== 'svg') return null;
  function mm(s) {
    const m = s?.trim().match(/^([0-9.e+-]+)(mm|cm|in|pt|pc)$/i);
    return m ? +m[1] * { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6 }[m[2].toLowerCase()] : 0;
  }
  const width = mm(svg.getAttribute('width')),
    height = mm(svg.getAttribute('height'));
  const view = svg
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number) || [
    0,
    0,
    width ? (width * 96) / 25.4 : parseFloat(svg.getAttribute('width')),
    height ? (height * 96) / 25.4 : parseFloat(svg.getAttribute('height')),
  ];
  const [vx, vy, vw, vh] = view;
  if (!(vw > 0 && vh > 0 && view.every(Number.isFinite))) return null;
  const ratio = height && width ? height / width : vh / vw;
  const out = { width: width || height / ratio || 0, ratio, holes: [], mixed: false };
  if (Math.abs(ratio - vh / vw) > 0.0005 || svg.querySelector('use,clipPath,mask,svg,style,foreignObject'))
    return out;
  for (const item of svg.querySelectorAll('circle,ellipse')) {
    if (item.closest('defs,symbol,[display=none],[visibility=hidden]')) continue;
    let m = new DOMMatrix();
    for (let n = item; n && n !== svg.parentNode; n = n.parentElement) {
      if (n.hasAttribute('style') && /display\s*:\s*none|transform\s*:/.test(n.getAttribute('style')))
        return { ...out, holes: [] };
      if (!n.hasAttribute('transform')) continue;
      const temp = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      temp.setAttribute('transform', n.getAttribute('transform'));
      let transform = temp.transform.baseVal.consolidate();
      if (!transform) return { ...out, holes: [] };
      m.preMultiplySelf(DOMMatrix.fromMatrix(transform.matrix));
    }
    const x = Number(item.getAttribute('cx') || 0),
      y = Number(item.getAttribute('cy') || 0);
    const rx = Number(item.getAttribute('r') || item.getAttribute('rx')),
      ry = Number(item.getAttribute('r') || item.getAttribute('ry'));
    const r = rx * Math.hypot(m.a, m.b),
      r2 = ry * Math.hypot(m.c, m.d);
    if (
      !Number.isFinite(x + y + r + r2) ||
      r <= 0 ||
      Math.abs(r - r2) > 0.0001 ||
      Math.abs(m.a * m.c + m.b * m.d) > 0.0001
    )
      return { ...out, holes: [] };
    const p = new DOMPoint(x, y).matrixTransform(m);
    let color = item.getAttribute('data-stone-colour') || item.closest('[fill]')?.getAttribute('fill');
    out.holes.push([
      (p.x - vx) / vw - 0.5,
      (p.y - vy) / vh - 0.5,
      /^#[a-f0-9]{6}$/i.test(color) ? color : '#f1f5ff',
      (2 * r) / vw,
      item.getAttribute('data-stone-size'),
    ]);
  }
  out.mixed = !!svg.querySelector('path,polygon,rect,line,image,text');
  return out;
}
function importUpdate4() {
  const a = imported4;
  if (!a || !$('#importPreview4')) return;
  const w = inMM4($('#imWidth4').value),
    h = w * a.ratio,
    kind = $('#imKind4').value,
    ss = $('#imSS4').value;
  const error = (m) => {
    $('#imNotice4').textContent = m;
    $('#imApply4').disabled = true;
    a.ready = null;
  };
  if (!(w >= 1 && h >= 1 && Math.max(w, h) <= 1200))
    return error(
      'Ange verklig bredd i ' +
        measureUnit +
        '. Längsta sidan får vara högst ' +
        unitValue4(1200) +
        ' ' +
        measureUnit +
        '.'
    );
  const options = { w, h, ss, image: a.id, fill: kind };
  let o = base('image', a.name, options);
  if (kind === 'holes') {
    const pts = a.svg.holes.map(([x, y, c, r, declared]) => {
      const d = Number((r * w).toFixed(7)),
        matched = Object.hasOwn(sizes, declared)
          ? declared
          : Object.keys(sizes).sort((a, b) => Math.abs(sizes[a] - d) - Math.abs(sizes[b] - d))[0];
      return [x, y, c, $('#imMatch4').checked ? matched : ss, d];
    });
    if (pts.some((p) => p[4] <= 0 || p[4] > 30))
      return error('Kontrollera skalan. Filen innehåller cirklar som inte ser ut som stenhål.');
    o = base('stroke', a.name, { w, h, ss: pts[0][3], pts, exact4: true });
  }
  a.extra = null;
  if (kind === 'layers4') {
    o.fill = 'outline';
    o.name = a.name + ' · Kontur';
    const outline = points(o),
      bins = stoneBins4(outline);
    const inside = geometry({ ...o, fill: 'hex' }),
      d = sizes[ss];
    const pts = inside.filter(([x, y]) => bins.clearance(x, y, d, o.gap) <= 0).map(([x, y]) => [x / w, y / h]);
    if (!outline.length || !pts.length || inside.problem4)
      return error('Båda lagren behöver plats. Välj en annan storlek eller enbart kontur.');
    o.group = uid();
    a.extra = base('stroke', a.name + ' · Fyllning', { w, h, ss, group: o.group, exact4: true, pts });
  }
  let ps = points(o);
  if (a.extra) ps = ps.concat(points(a.extra));
  if (!ps.length) return error('Inga stenar får plats. Prova större mått, mindre stenar eller en annan tolkning.');
  const c = $('#importPreview4'),
    g = c.getContext('2d'),
    s = Math.min((c.width - 32) / w, (c.height - 32) / h),
    x = (c.width - w * s) / 2,
    y = (c.height - h * s) / 2;
  const split = x + w * s * (+$('#imSlide4').value / 100);
  g.clearRect(0, 0, c.width, c.height);
  g.save();
  g.beginPath();
  g.rect(x, y, split - x, h * s);
  g.clip();
  g.fillStyle = '#babcd1';
  g.fillRect(x, y, w * s, h * s);
  g.drawImage(maskImages[a.id], x, y, w * s, h * s);
  g.restore();
  g.save();
  g.beginPath();
  g.rect(split, 0, c.width, c.height);
  g.clip();
  for (const p of ps) stone(g, c.width / 2 + p.x * s, c.height / 2 + p.y * s, (p.d * s) / 2, p.color);
  g.restore();
  g.fillStyle = '#bba9ff';
  g.fillRect(split - 1, y, 2, h * s);
  $('#imNotice4').textContent =
    lengthLabel(w) +
    ' × ' +
    lengthLabel(h) +
    ' ' +
    measureUnit +
    ' · ' +
    ps.length +
    ' stenar' +
    (a.extra
      ? ' · Två grupperade lager. Dubbelklicka för att redigera en del.'
      : kind === 'holes'
        ? ' · Exakta cirkelmått. Kontrollera SS-valet.' + (a.svg.mixed ? ' Övrig grafik utelämnas.' : '')
        : ' · Silhuetten anpassas till angivna mått.');
  $('#imCheck4').hidden = kind !== 'holes';
  $('#imApply4').disabled = false;
  a.ready = o;
}
function applyImport4() {
  const o = imported4?.ready;
  if (!o) return;
  const extra = imported4.extra;
  imported4 = null;
  insert(o, null, extra);
  panel = '';
  render();
  fitAll();
  paint();
}
async function loadImage(file) {
  if (!file || file.size > 12e6) return toast('Använd en bild under 12 MB.');
  try {
    const svg = file.type === 'image/svg+xml' ? svgInput4(await file.text()) : null;
    const url = await new Promise((ok, no) => {
      const reader = new FileReader();
      reader.onload = () => ok(reader.result);
      reader.onerror = no;
      reader.readAsDataURL(file);
    });
    const im = await decode(url),
      id = uid(),
      f = Math.min(1, 1500 / Math.max(im.width, im.height)),
      c = document.createElement('canvas');
    c.width = im.width * f;
    c.height = im.height * f;
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    assetMap[id] = c.toDataURL();
    maskImages[id] = await decode(assetMap[id]);
    imported4 = { id, name: file.name, svg, ratio: svg?.ratio || im.height / im.width };
    const holes = svg?.holes.length > 0,
      unit = svg?.width;
    dialog(
      'Ladda upp · ' + file.name,
      '<div class="filemenu im4"><label>Tolka som <select id="imKind4">' +
        (holes ? '<option value="holes">Färdig hålmall · ' + svg.holes.length + ' cirklar</option>' : '') +
        '<option value="hex">Fylld silhuett</option><option value="layers4">Kontur och fyllning · två lager</option><option value="outline">Kontur</option><option value="double">Dubbel kontur</option><option value="solid">Raka rader</option></select></label><div class="row"><label>Bredd (' +
        measureUnit +
        ')<input type="text" inputmode="decimal" id="imWidth4" value="' +
        (unit ? unitValue4(unit) : '') +
        '" placeholder="Ange ett mått"></label><label>Stenstorlek<select id="imSS4">' +
        options(Object.fromEntries(Object.keys(sizes).map((x) => [x, x])), 'SS10') +
        '</select></label></div><label id="imCheck4" ' +
        (holes ? '' : 'hidden') +
        '><input type="checkbox" checked id="imMatch4"> Föreslå närmaste SS per cirkel</label><canvas id="importPreview4" width="720" height="392"></canvas><label>Original &nbsp; / &nbsp; Stenar<input id="imSlide4" type="range" min="0" max="100" value="42"></label><small id="imNotice4" role="status"></small><div class="row">' +
        button('close', '', 'Avbryt') +
        button('import4', 'Plus', 'Lägg till', undefined, 'primary', 'id="imApply4"') +
        '</div></div>'
    );
    $('.im4').oninput = importUpdate4;
    if (!unit) {
      const a = $('#importPreview4').getContext('2d'),
        s = Math.min(690 / im.width, 360 / im.height);
      a.fillStyle = '#e2e2f0';
      a.fillRect(0, 0, 720, 392);
      a.drawImage(im, 360 - (im.width * s) / 2, 196 - (im.height * s) / 2, im.width * s, im.height * s);
    }
    importUpdate4();
  } catch {
    toast('Välj en läsbar SVG, JPG, PNG eller WebP.');
  }
}
