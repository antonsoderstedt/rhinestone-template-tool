let imported4;
// Resolve presentation attributes and inline declarations while the SVG is
// detached. A transparent fill can still have a visible stroke.
function svgPaint4() {
  const cache = new Map(),
    colors = new Map();
  function color(s) {
    if (s === 'none' || s === 'transparent') return null;
    if (colors.has(s)) return colors.get(s);
    if (/^#[0-9a-f]{6}$/.test(s)) return s;
    if (!/^(?:#[0-9a-f]{3,8}|[a-z]+|(?:rgba?|hsla?)\([0-9+\-.,% /\s]+\))$/.test(s))
      throw Error('Färgen kräver en extern regel eller en färgövergång.');
    // Let the browser normalize solid CSS colours, including named colours.
    // This temporary element contains only the validated colour value.
    const sample = document.createElement('span');
    sample.hidden = true;
    sample.style.color = s;
    if (!sample.style.color) throw Error('En färg går inte att läsa.');
    document.body.append(sample);
    const rgb = getComputedStyle(sample).color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/);
    sample.remove();
    if (!rgb) throw Error('En färg saknar entydigt RGB-värde.');
    const hex =
      Number(rgb[4]) === 0
        ? null
        : '#' +
          rgb
            .slice(1, 4)
            .map((v) => (+v).toString(16).padStart(2, '0'))
            .join('');
    colors.set(s, hex);
    return hex;
  }
  function positive(s) {
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?%?$/.test(s)) throw Error('Kontrollera genomskinligheten.');
    return parseFloat(s) > 0;
  }
  function paint(node) {
    if (!node) return {};
    if (cache.has(node)) return cache.get(node);
    const parent = paint(node.parentElement);
    if (parent.hidden) return parent;
    if (['systemLanguage', 'requiredExtensions', 'requiredFeatures'].some((key) => node.hasAttribute(key)))
      throw Error('En cirkel visas bara under vissa villkor.');
    const style = node.style;
    // Individual transforms can move or hide a circle without appearing in
    // SVGTransformList. Check declarations too, since CSSOM support varies.
    const unsafe = /(?:^|;)\s*(?:(?:-webkit-)?(?:transform(?:-origin)?|mask(?:-[\w-]+)?|clip-path|filter|animation(?:-[\w-]+)?)|scale|translate|rotate|offset(?:-[\w-]+)?|content-visibility|zoom|all|cx|cy|rx|ry|r|width|height)\s*:/i;
    const css = (node.getAttribute('style') || '').replace(/\/\*[\s\S]*?\*\//g, '');
    if (unsafe.test(css) || unsafe.test(style?.cssText || ''))
      throw Error('En CSS-regel kan ändra hålens läge, storlek eller synlighet.');
    for (const key of [
      'scale',
      'translate',
      'rotate',
      'offset-path',
      'content-visibility',
      'transform',
      'transform-origin',
      'clip-path',
      'mask',
      'filter',
      'cx',
      'cy',
      'r',
      'rx',
      'ry',
      'animation',
    ]) {
      if (
        style?.getPropertyValue(key) ||
        (['clip-path', 'mask', 'filter', 'transform-origin'].includes(key) && node.hasAttribute(key))
      )
        throw Error('Filen har en effekt eller CSS-regel som kan ändra hålen.');
    }
    const value = (key, fallback) => {
      const v = (style?.getPropertyValue(key) || node.getAttribute(key) || '').trim().toLowerCase();
      if (/var\(|calc\(|url\(|^revert/.test(v)) throw Error('Filen har en CSS-regel som kräver tolkning.');
      return !v || v === 'inherit' || v === 'unset' ? fallback : v;
    };
    // A stroke-only circle with a gap longer than its circumference can be
    // invisible. Do not silently convert a partial or empty contour to a hole.
    if (value('stroke-dasharray', 'none') !== 'none')
      throw Error('Gör streckade konturer till hela cirklar före hålimport.');
    const visibility = value('visibility', parent.visibility || 'visible');
    if (!['visible', 'hidden', 'collapse'].includes(visibility)) throw Error('Kontrollera synligheten på lagren.');
    const inheritedColor = parent.color || '#000000';
    const ownColor = value('color', inheritedColor);
    const state = {
      hidden: value('display', 'inline') === 'none' || !positive(value('opacity', '1')),
      visibility,
      color: ownColor === 'currentcolor' ? inheritedColor : ownColor,
      fill: value('fill', parent.fill || '#000000'),
      stroke: value('stroke', parent.stroke || 'none'),
      fillOpacity: value('fill-opacity', parent.fillOpacity || '1'),
      strokeOpacity: value('stroke-opacity', parent.strokeOpacity || '1'),
      width: value('stroke-width', parent.width || '1'),
    };
    cache.set(node, state);
    return state;
  }
  return (node) => {
    const p = paint(node);
    if (p.hidden || p.visibility !== 'visible') return null;
    const ink = (v) => color(v === 'currentcolor' ? p.color : v);
    let visible = positive(p.fillOpacity) && ink(p.fill);
    if (!visible && p.stroke !== 'none' && positive(p.strokeOpacity)) {
      // Relative units such as 1em can resolve to zero on a group with
      // font-size:0. Only use lengths whose sign is unambiguous in isolation.
      if (!/^\+?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:%|px|mm|cm|in|pt|pc|q)?$/.test(p.width))
        throw Error('Ange konturlinjens bredd med ett tal eller en fast längdenhet.');
      const width = parseFloat(p.width);
      if (!Number.isFinite(width)) throw Error('Kontrollera konturlinjens bredd.');
      if (width > 0) visible = ink(p.stroke);
    }
    if (!visible) return null;
    const original = node.getAttribute('data-stone-colour');
    if (!original) return visible;
    const metadata = color(original.trim().toLowerCase());
    if (!metadata) throw Error('En synlig cirkel saknar en giltig stenfärg.');
    return metadata;
  };
}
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
  const out = { width: width || height / ratio || 0, ratio, holes: [], hidden: 0, mixed: false };
  const circles = svg.querySelectorAll('circle,ellipse');
  if (!circles.length) return out;
  const pause = (reason) => ({ ...out, holes: [], error: reason || 'Kontrollera cirklarnas skala och form.' });
  if (
    Math.abs(ratio - vh / vw) > 0.0005 ||
    svg.querySelector('use,clipPath,mask,svg,style,foreignObject,switch,animate,animateMotion,animateTransform,animateColor,set') ||
    /<\?xml-stylesheet\b/i.test(source)
  )
    return pause('Filen har regler eller objekt som kan påverka synlighet eller form.');
  const paint = svgPaint4();
  for (const item of circles) {
    if (item.closest('defs,symbol,marker,pattern,metadata')) continue;
    // A matching local name does not make an element part of the rendered
    // SVG tree. Exclude foreign namespaces and non-rendering containers.
    for (let n = item; n && n !== svg; n = n.parentElement) {
      if (n.namespaceURI !== svg.namespaceURI || (n !== item && n.localName !== 'g' && n.localName !== 'a'))
        return pause('En cirkel ligger i ett element som inte kan tolkas säkert.');
    }
    let color;
    try {
      color = paint(item);
    } catch (error) {
      return pause(error.message);
    }
    if (!color) {
      out.hidden++;
      continue;
    }
    let m = new DOMMatrix();
    for (let n = item; n && n !== svg.parentNode; n = n.parentElement) {
      if (!n.hasAttribute('transform')) continue;
      const temp = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      temp.setAttribute('transform', n.getAttribute('transform'));
      let transform = temp.transform.baseVal.consolidate();
      if (!transform) return pause();
      m.preMultiplySelf(DOMMatrix.fromMatrix(transform.matrix));
    }
    const x = Number(item.getAttribute('cx') || 0),
      y = Number(item.getAttribute('cy') || 0);
    const round = item.localName === 'circle';
    const rx = Number(item.getAttribute(round ? 'r' : 'rx')),
      ry = Number(item.getAttribute(round ? 'r' : 'ry'));
    const r = rx * Math.hypot(m.a, m.b),
      r2 = ry * Math.hypot(m.c, m.d);
    if (
      !Number.isFinite(x + y + r + r2) ||
      r <= 0 ||
      Math.abs(r - r2) > 0.0001 ||
      Math.abs(m.a * m.c + m.b * m.d) > 0.0001
    )
      return pause();
    const p = new DOMPoint(x, y).matrixTransform(m);
    if (p.x + r <= vx || p.y + r <= vy || p.x - r >= vx + vw || p.y - r >= vy + vh) {
      out.hidden++;
      continue;
    }
    if (p.x - r < vx - 1e-5 || p.y - r < vy - 1e-5 || p.x + r > vx + vw + 1e-5 || p.y + r > vy + vh + 1e-5)
      return pause('En cirkel skär bildens ytterkant.');
    out.holes.push([
      (p.x - vx) / vw - 0.5,
      (p.y - vy) / vh - 0.5,
      color,
      (2 * r) / vw,
      item.getAttribute('data-stone-size'),
    ]);
  }
  if (!out.holes.length) return pause('Inga synliga cirklar hittades.');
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
  if (kind === 'review')
    return error('Hålimport pausad. ' + a.svg.error + ' Förenkla SVG-filen eller välj en annan tolkning.');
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
  if (a.onApply) options.gap = Math.max(0.88, hole20(ss).d - sizes[ss] + gap20 + 0.02);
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
  if (a.onApply && cutClearance4(ps, gap20).conflicts)
    return error('Hålen sitter för tätt. Prova mindre stenar eller en annan tolkning.');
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
    (ps.length > a.budget ? ' · Över din gräns på ' + a.budget + ' stenar. Prova mindre bredd eller större stenar.' : '') +
    (a.extra
      ? ' · Två grupperade lager. Dubbelklicka för att redigera en del.'
      : kind === 'holes'
        ? ' · Exakta cirkelmått. Kontrollera SS-valet.' +
          (a.svg.mixed ? ' Övrig grafik utelämnas.' : '') +
          (a.svg.hidden ? ' Dolda cirklar utelämnade · ' + a.svg.hidden + '.' : '') +
          ' ' +
          [...materialInfo4([o])].map(([key, count]) => count + ' × ' + key + ' mm').join(' · ')
        : ' · Silhuetten anpassas till angivna mått.');
  $('#imCheck4').hidden = kind !== 'holes';
  $('#imApply4').disabled = false;
  a.ready = o;
}
function applyImport4() {
  const o = imported4?.ready;
  if (!o) return;
  const { extra, onApply } = imported4;
  imported4 = null;
  if (onApply) {
    onApply();
    if (mode === 'garment' && visible().length) mode = 'design';
  }
  insert(o, null, extra);
  panel = '';
  render();
  fitAll();
  paint();
}
async function loadImage(file, initial = null) {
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
    const encoded = c.toDataURL(), mask = await decode(encoded);
    if (initial?.isCurrent && !initial.isCurrent()) return;
    initial?.onReady?.();
    assetMap[id] = encoded;
    maskImages[id] = mask;
    imported4 = {
      id, name: file.name, svg, ratio: svg?.ratio || im.height / im.width,
      budget: initial?.budget, onApply: initial?.onApply,
    };
    if (initial?.onCancel) {
      $dialog.addEventListener('close', () => {
        if (imported4?.id !== id) return;
        imported4 = null;
        delete assetMap[id];
        delete maskImages[id];
        if (!$dialog.open) initial.onCancel();
      }, { once: true });
    }
    const holes = svg?.holes.length > 0,
      unit = svg?.width || initial?.width;
    dialog(
      initial?.onApply ? 'Gör till strass' : 'Ladda upp · ' + file.name,
      '<div class="filemenu im4"><label>Tolka som <select id="imKind4">' +
        (svg?.error ? '<option value="review">Granska SVG-filen</option>' : '') +
        (holes ? '<option value="holes">Färdig hålmall · ' + svg.holes.length + ' cirklar</option>' : '') +
        '<option value="hex">Fylld silhuett</option><option value="layers4">Kontur och fyllning · två lager</option><option value="outline">Kontur</option><option value="double">Dubbel kontur</option><option value="solid">Raka rader</option></select></label><div class="row"><label>Bredd (' +
        measureUnit +
        ')<input type="text" inputmode="decimal" id="imWidth4" value="' +
        (unit ? unitValue4(unit) : '') +
        '" placeholder="Ange ett mått"></label><label>Stenstorlek<select id="imSS4">' +
        options(Object.fromEntries(Object.keys(sizes).map((x) => [x, x])), initial?.ss || 'SS10') +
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
    if (initial?.isCurrent && initial.isCurrent()) throw Error('Bilden kunde inte läsas. Prova en annan bild.');
    toast('Välj en läsbar SVG, JPG, PNG eller WebP.');
  }
}
