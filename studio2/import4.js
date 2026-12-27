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

// Try a coarser spacing, keeping the requested dimensions, contour and SS.
// Raster masks and staggered rows make counts discontinuous. Only offer a
// measured, non-empty candidate that passed the same checks as the preview.
function fitImport4(original, budget, makePlan) {
  const { o, ps } = original;
  if (!(budget > 0 && ps.length > budget) || o.type !== 'image') return null;
  const d = sizes[o.ss],
    factor = ps.length / budget,
    estimate = (d + o.gap) * (o.fill === 'outline' && !original.extra ? factor : Math.sqrt(factor)) - d;
  let low = Math.floor(o.gap * 100),
    high = Math.ceil(Math.max(o.w, o.h) * 100) + 1,
    best = null,
    gap = Math.max(low + 1, Math.min(high - 1, Math.ceil(estimate * 100)));
  while (high - low > 1) {
    const candidate = makePlan(gap / 100);
    if (candidate.ps?.length > budget) low = gap;
    else {
      high = gap;
      if (candidate.ps?.length && !candidate.error) best = candidate;
    }
    gap = Math.floor((low + high) / 2);
  }
  return best;
}

function importSourceError4(issue, confirmed) {
  if (issue === 'empty') return 'Bilden är genomskinlig eller saknar synligt motiv. Välj en tydligare bild.';
  if (confirmed) return '';
  if (issue === 'flat') return 'Bilden ser enfärgad ut. Välj en tydligare bild eller bekräfta att hela ytan ska användas.';
  if (issue === 'faint') return 'Motivet har låg kontrast. Välj en tydligare bild eller bekräfta silhuetten.';
  return '';
}

function importAllowed4(plan, budget, approved) {
  return !!plan?.ps?.length && !plan.error && (!(plan.ps.length > budget) || approved);
}

function importPlan4(a, { w, h, kind, ss, match }, gap) {
  let o = base('image', a.name, { w, h, ss, image: a.id, fill: kind, gap }),
    extra = null;
  if (kind === 'holes') {
    const pts = a.svg.holes.map(([x, y, c, r, declared]) => {
      const d = Number((r * w).toFixed(7)),
        matched = Object.hasOwn(sizes, declared)
          ? declared
          : Object.keys(sizes).sort((a, b) => Math.abs(sizes[a] - d) - Math.abs(sizes[b] - d))[0];
      return [x, y, c, match ? matched : ss, d];
    });
    if (pts.some((p) => p[4] <= 0 || p[4] > 30))
      return { error: 'Kontrollera skalan. Filen innehåller cirklar som inte ser ut som stenhål.' };
    o = base('stroke', a.name, { w, h, ss: pts[0][3], pts, exact4: true });
  }
  if (kind === 'layers4') {
    o.fill = 'outline';
    o.name = a.name + ' · Kontur';
    const outline = points(o),
      bins = stoneBins4(outline);
    const inside = geometry({ ...o, fill: 'hex' }),
      d = sizes[ss];
    const pts = inside.filter(([x, y]) => bins.clearance(x, y, d, gap) <= 0).map(([x, y]) => [x / w, y / h]);
    if (!outline.length || !pts.length || inside.problem4)
      return { error: 'Båda lagren behöver plats. Välj en annan storlek eller enbart kontur.' };
    o.group = uid();
    extra = base('stroke', a.name + ' · Fyllning', { w, h, ss, group: o.group, exact4: true, gap, pts });
  }
  let ps = points(o);
  if (extra) ps = ps.concat(points(extra));
  if (!ps.length) return { error: 'Inga stenar får plats. Prova större mått, mindre stenar eller en annan tolkning.' };
  if (ps.some(p => !Number.isFinite(p.x + p.y + p.d) || p.d <= 0))
    return { error: 'Ogiltiga stenmått. Kontrollera bildens storlek.' };
  try {
    if (cutClearance4(ps, gap20).conflicts)
      return { error: 'Hålen sitter för tätt. Prova mindre stenar eller en annan tolkning.' };
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return { error: 'Förenkla motivet. Alla hål kunde inte kontrolleras.' };
  }
  return { o, extra, ps };
}

// 2 × area / perimeter approximates a long stroke's width. It is only a hint,
// never a reason to alter the selected mode, dimensions or hole clearance.
function inkWidth4(mask) {
  if (!mask.bounds) return 0;
  const { width, height } = mask.src.canvas,
    { data } = mask.src.getImageData(0, 0, width, height);
  let area = 0, edges = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const k = (y * width + x) * 4 + 3;
      if (!data[k]) continue;
      area++;
      if (!x || !data[k - 4]) edges++;
      if (x === width - 1 || !data[k + 4]) edges++;
      if (!y || !data[k - width * 4]) edges++;
      if (y === height - 1 || !data[k + width * 4]) edges++;
    }
  }
  return edges ? (2 * area) / (edges * mask.bounds[2]) : 0;
}

function compareImport4(a, settings, gap, original) {
  const { w, h, kind, ss } = settings;
  const candidate = fill => kind === fill ? original : importPlan4(a, { ...settings, kind: fill }, gap);
  const outline = candidate('outline'), hex = candidate('hex');
  const thin = a.inkWidth > 0 && a.inkWidth * w < sizes[ss] + gap;
  const within = plan => importAllowed4(plan, a.budget, false);
  const best = within(outline) !== within(hex) ? (within(outline) ? 'outline' : 'hex')
    : !outline.ps ? (hex.ps ? 'hex' : null)
      : !hex.ps ? 'outline'
        : !within(hex) ? (outline.ps.length < hex.ps.length ? 'outline' : 'hex')
          : thin || a.lineArt ? 'outline' : 'hex';
  return { w, h, ss, kind, outline, hex, thin, best };
}

function drawChoices4(a) {
  const choices = a.choices;
  $('#imChoices4').hidden = !choices;
  if (!choices) return;
  const { w, h, ss, best, thin, kind } = choices;
  for (const name of ['source', 'outline', 'hex']) {
    const canvas = $('#imChoices4 [data-image="' + name + '"]'),
      ctx = canvas.getContext('2d'),
      scale = Math.min((canvas.width - 30) / w, (canvas.height - 30) / h),
      x = canvas.width / 2,
      y = canvas.height / 2;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (name === 'source') {
      ctx.fillStyle = '#babcd1';
      ctx.fillRect(x - w * scale / 2, y - h * scale / 2, w * scale, h * scale);
      ctx.drawImage(maskImages[a.id], ...a.crop, x - w * scale / 2, y - h * scale / 2, w * scale, h * scale);
      $('#imSourceSize4').textContent = lengthLabel(w) + ' × ' + lengthLabel(h) + ' ' + measureUnit;
      continue;
    }
    const plan = name === kind && a.preview ? a.preview : choices[name],
      button = $('#imChoices4 [data-treatment="' + name + '"]'),
      count = plan.ps?.length || 0;
    button.disabled = !count;
    button.title = plan.error || '';
    button.setAttribute('aria-pressed', String(name === kind && !!count));
    button.querySelector('small').textContent = count ? count + ' stenar' + (count > a.budget ? ' · Över max' : '') : 'Ryms inte';
    for (const p of plan.ps || []) stone(ctx, x + p.x * scale, y + p.y * scale, p.d * scale / 2, p.color);
  }
  const label = best === 'outline' ? 'Kontur' : 'Fylld silhuett';
  $('#imAdvice4').textContent = a.adjusted && a.preview === a.adjusted
    ? 'Avståndet har anpassats till din gräns på ' + a.budget + ' stenar.'
    : !best ? 'Prova större bredd eller mindre stenar.'
      : choices[best].ps.length > a.budget ? 'Förslaget överskrider gränsen. Prova mindre bredd eller större stenar.'
        : thin ? 'Tunna detaljer kan försvinna med ' + ss + '. Prova ' + label.toLowerCase() + ' eller öka bredden.'
          : 'Förslag med ' + ss + (a.budget ? ' och högst ' + a.budget + ' stenar' : '') + ' · ' + label;
  $('#imLarger4').disabled = Math.max(w, h) * 1.25 > 1200;
}

function importInputs4(a) {
  const ss = $('#imSS4').value;
  return JSON.stringify([$('#imKind4').value, inMM4($('#imWidth4').value), ss, hole20(ss).d, gap20,
    $('#imMatch4').checked, $('#imConfirm4').checked, a.budget]);
}

function drawImport4(a, sliderOnly = false) {
  if (!sliderOnly) drawChoices4(a);
  const { o, ps } = a.preview || {},
    im = maskImages[a.id],
    crop = a.crop || [0, 0, im.naturalWidth, im.naturalHeight],
    w = o?.w || crop[2],
    h = o?.h || crop[3],
    c = $('#importPreview4'),
    g = c.getContext('2d'),
    s = Math.min((c.width - 32) / w, (c.height - 32) / h),
    x = (c.width - w * s) / 2,
    y = (c.height - h * s) / 2;
  const split = x + w * s * (ps ? +$('#imSlide4').value / 100 : 1);
  g.clearRect(0, 0, c.width, c.height);
  g.save();
  g.beginPath();
  g.rect(x, y, split - x, h * s);
  g.clip();
  g.fillStyle = '#babcd1';
  g.fillRect(x, y, w * s, h * s);
  g.drawImage(im, ...crop, x, y, w * s, h * s);
  g.restore();
  if (!ps) return;
  g.save();
  g.beginPath();
  g.rect(split, 0, c.width, c.height);
  g.clip();
  for (const p of ps) stone(g, c.width / 2 + p.x * s, c.height / 2 + p.y * s, (p.d * s) / 2, p.color);
  g.restore();
  g.fillStyle = '#bba9ff';
  g.fillRect(split - 1, y, 2, h * s);
}

function showImport4(a) {
  const { o, ps, extra } = a.preview,
    over = ps.length > a.budget,
    adjusted = a.preview === a.adjusted;
  $('#imSlide4').disabled = false;
  drawImport4(a);
  $('#imNotice4').textContent =
    lengthLabel(o.w) + ' × ' + lengthLabel(o.h) + ' ' + measureUnit + ' · ' + ps.length + ' stenar' +
    (a.budget ? (over ? ' · Över din gräns på ' : ' · Max ') + a.budget + ' stenar' : '') +
    (extra
      ? ' · Två grupperade lager. Dubbelklicka för att redigera en del.'
      : o.type === 'stroke'
        ? ' · Exakta cirkelmått. Kontrollera SS-valet.' +
          (a.svg.mixed ? ' Övrig grafik utelämnas.' : '') +
          (a.svg.hidden ? ' Dolda cirklar utelämnade · ' + a.svg.hidden + '.' : '') +
          ' ' +
          [...materialInfo4([o])].map(([key, count]) => count + ' × ' + key + ' mm').join(' · ')
        : ' · Låsta proportioner.') +
    (a.budget && a.crop && a.crop[0] < 2 && a.crop[1] < 2 &&
      a.crop[2] >= maskImages[a.id].naturalWidth - 3 && a.crop[3] >= maskImages[a.id].naturalHeight - 3
      ? ' Motiv ända ut i kanten. Kontrollera att bakgrunden inte blir stenar.'
      : '');
  const box = cutBounds4(ps),
    width = 290 - 2 * a.sheet.pad,
    height = a.sheet.height - 2 * a.sheet.pad,
    tooTall = box.h > height + 1e-6;
  $('#imHeight4').hidden = !tooTall && box.w <= width + 1e-6;
  $('#imHeight4').textContent = (tooTall ? 'Höjden överstiger ' : 'Bredden överstiger ') +
    unitValue4(tooTall ? height : width) + ' ' + measureUnit +
    ' på ett skärark. Minska bredden eller granska uppdelningen i Produktion.';
  $('#imBudget4').hidden = !over && !adjusted;
  $('#imApproval4').hidden = !over;
  $('#imApprove4').checked = false;
  if (over) $('#imApproval4 span').textContent = 'Jag godkänner ' + ps.length + ' stenar trots gränsen på ' + a.budget + '.';
  $('#imFit4').hidden = !a.adjusted;
  if (a.adjusted) {
    $('#imFit4').textContent = adjusted ? 'Återställ stenavståndet' : 'Anpassa till gränsen';
    $('#imProposal4').textContent =
      (adjusted ? 'Stenavståndet har ökats' : 'Öka stenavståndet') +
      ' från ' + decimal4(a.original.o.gap) + ' till ' + decimal4(a.adjusted.o.gap) + ' mm' +
      (adjusted ? '.' : ' för att få ' + a.adjusted.ps.length + ' stenar.') + ' Mått och ' + o.ss + ' behålls.';
  } else if (over) {
    $('#imProposal4').textContent = 'Ingen glesare placering hittades. Prova mindre bredd eller större stenar.';
  }
  $('#imApply4').disabled = !importAllowed4(a.preview, a.budget, false);
}

function importUpdate4(ev) {
  const a = imported4;
  if (!a || !$('#importPreview4')) return;
  // Comparing the original and stones does not change the proposal or consent.
  if (ev?.target.id === 'imSlide4') return drawImport4(a, true);
  if (ev?.target.id === 'imApprove4') {
    $('#imApply4').disabled = !importAllowed4(a.preview, a.budget, ev.target.checked);
    return;
  }
  a.original = a.adjusted = a.preview = a.choices = a.inputs = null;
  $('#imApply4').disabled = $('#imSlide4').disabled = true;
  $('#imApprove4').checked = false;
  $('#imBudget4').hidden = $('#imHeight4').hidden = true;
  const kind = $('#imKind4').value,
    holes = kind === 'holes',
    issue = holes || kind === 'review' ? null : a.mask.issue;
  $('#imCheck4').hidden = !holes;
  $('#imSource4').hidden = !['flat', 'faint'].includes(issue);
  const error = (m) => {
    $('#imNotice4').textContent = m;
    drawImport4(a);
  };
  a.crop = holes || kind === 'review' ? null : a.mask.crop;
  if (kind === 'review')
    return error('Hålimport pausad. ' + a.svg.error + ' Förenkla SVG-filen eller välj en annan tolkning.');
  const problem = importSourceError4(issue, $('#imConfirm4').checked);
  if (problem) return error(problem);
  const w = inMM4($('#imWidth4').value),
    h = w * (holes ? a.svg.ratio : a.mask.ratio),
    ss = $('#imSS4').value;
  if (w >= 1 && w <= 1200 && h > 1200)
    return error('Höjden blir ' + lengthLabel(h) + ' ' + measureUnit +
      '. Minska bredden så att höjden blir högst ' + unitValue4(1200) + ' ' + measureUnit + '.');
  if (!(w >= 1 && h >= 1 && Math.max(w, h) <= 1200))
    return error('Ange verklig bredd i ' + measureUnit + '. Båda sidorna måste vara mellan ' +
      unitValue4(1) + ' och ' + unitValue4(1200) + ' ' + measureUnit + '.');
  const settings = { w, h, kind, ss, match: $('#imMatch4').checked },
    make = (gap) => importPlan4(a, settings, gap),
    gap = Math.max(0.88, hole20(ss).d - sizes[ss] + gap20 + 0.02),
    original = make(gap);
  if (!holes) a.choices = compareImport4(a, settings, gap, original);
  if (original.error) return error(original.error);
  a.inputs = importInputs4(a);
  a.original = a.preview = original;
  a.adjusted = fitImport4(original, a.budget, make);
  showImport4(a);
}

function applyImport4() {
  const a = imported4;
  if (!a || !importAllowed4(a.preview, a.budget, $('#imApprove4').checked)) return;
  if (a.inputs !== importInputs4(a)) return importUpdate4();
  const { o, ps, extra } = a.preview,
    { onApply } = a;
  if (a.budget) o.importBudget4 = { limit: a.budget, count: ps.length, approvedOverrun: ps.length > a.budget };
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
// PNGs of printed artwork sometimes have a tiny transparent corner. If the
// rest of the border is clearly black or white, blend those few pixels into
// the paper before storing a NEW image. Existing project masks never change.
function normalizePaper4(data, width, height) {
  let translucent = 0, dark = 0, light = 0;
  const total = width * height;
  for (let i = 0; i < total; i++) {
    const k = i * 4;
    if (data[k + 3] < 255) {
      if (++translucent > total * 0.05) return false;
    } else if (i < width || i >= total - width || i % width === 0 || i % width === width - 1) {
      if (Math.min(data[k], data[k + 1], data[k + 2]) >= 245) light++;
      if (Math.max(data[k], data[k + 1], data[k + 2]) <= 10) dark++;
    }
  }
  if (!translucent || Math.max(light, dark) < (2 * width + 2 * height - 4) * 0.85) return false;
  const background = light > dark ? 255 : 0;
  for (let k = 0; k < data.length; k += 4) {
    if (data[k + 3] === 255) continue;
    const alpha = data[k + 3] / 255;
    for (let c = k; c < k + 3; c++) data[c] = data[c] * alpha + background * (1 - alpha);
    data[k + 3] = 255;
  }
  return true;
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
    c.width = Math.max(1, Math.round(im.width * f));
    c.height = Math.max(1, Math.round(im.height * f));
    const ctx = c.getContext('2d');
    ctx.drawImage(im, 0, 0, c.width, c.height);
    if (!svg && file.type !== 'image/jpeg') {
      const frame = ctx.getImageData(0, 0, c.width, c.height);
      if (normalizePaper4(frame.data, c.width, c.height)) ctx.putImageData(frame, 0, 0);
    }
    const encoded = c.toDataURL(), mask = await decode(encoded);
    if (initial?.isCurrent && !initial.isCurrent()) return;
    const source = window.studioImageMask4(mask);
    if (!source) throw Error('Bilden saknar mått.');
    initial?.onReady?.();
    assetMap[id] = encoded;
    maskImages[id] = mask;
    imported4 = {
      id, name: file.name, svg, mask: source, sheet: createStudioPlanner().defaults(doc),
      inkWidth: inkWidth4(source), lineArt: initial?.outline,
      budget: initial?.budget, onApply: initial?.onApply,
    };
    $dialog.addEventListener('close', () => {
      if (imported4?.id !== id) return;
      imported4 = null;
      delete assetMap[id];
      delete maskImages[id];
      if (!$dialog.open) initial?.onCancel?.();
    }, { once: true });
    const holes = svg?.holes.length > 0,
      unit = svg?.width || initial?.width;
    dialog(
      initial?.onApply ? 'Gör till strass' : 'Ladda upp · ' + file.name,
      '<div class="filemenu im4"><div class="imSettings4"><label>Tolka som <select id="imKind4">' +
        (svg?.error ? '<option value="review">Granska SVG-filen</option>' : '') +
        (holes ? '<option value="holes">Färdig hålmall · ' + svg.holes.length + ' cirklar</option>' : '') +
        '<option value="hex">Fylld silhuett</option><option value="layers4">Kontur och fyllning · två lager</option><option value="outline">Kontur</option><option value="double">Dubbel kontur</option><option value="solid">Raka rader</option></select></label><div class="row"><label>Bredd (' +
        measureUnit +
        ')<input type="text" inputmode="decimal" id="imWidth4" aria-describedby="imNotice4" value="' +
        (unit ? unitValue4(unit) : '') +
        '" placeholder="Ange ett mått"></label><label>Stenstorlek<select id="imSS4">' +
        options(Object.fromEntries(Object.keys(sizes).map((x) => [x, x])), initial?.ss || 'SS10') +
        '</select></label></div><label id="imCheck4" ' +
        (holes ? '' : 'hidden') +
        '><input type="checkbox" checked id="imMatch4"> Föreslå närmaste SS per cirkel</label>' +
        '<label id="imSource4" hidden><input type="checkbox" id="imConfirm4">' +
        (source.issue === 'faint' ? 'Använd den svaga silhuetten ändå' : 'Fyll hela bildytan med stenar') +
        '</label></div>' +
        '<div class="imVisual4"><div id="imChoices4" hidden>' +
        '<div class="imCards4" role="group" aria-label="Jämför i samma skala">' +
        '<div><canvas data-image="source" width="440" height="300" aria-hidden="true"></canvas>Original<small id="imSourceSize4"></small></div>' +
        ['outline', 'hex'].map(k => '<button type="button" data-treatment="' + k +
          '"><canvas data-image="' + k + '" width="440" height="300" aria-hidden="true"></canvas>' +
          (k === 'outline' ? 'Kontur' : 'Fylld silhuett') + '<small></small></button>').join('') +
        '</div><div class="imHint4"><small id="imAdvice4"></small><button type="button" id="imLarger4" class="outline">Bredd +25 %</button></div></div>' +
        '<canvas id="importPreview4" width="920" height="460" aria-label="Original och stenar i samma skala" aria-describedby="imNotice4"></canvas>' +
        '<label>Original &nbsp; / &nbsp; Stenar<input id="imSlide4" type="range" min="0" max="100" value="42"></label></div>' +
        '<div class="imDecision4">' +
        '<small id="imNotice4" role="status"></small><small id="imHeight4" role="status" hidden></small>' +
        '<div id="imBudget4" hidden><small id="imProposal4" role="status"></small>' +
        '<button type="button" class="outline" aria-describedby="imProposal4" id="imFit4"></button>' +
        '<label id="imApproval4"><input type="checkbox" id="imApprove4"><span></span></label></div><div class="row">' +
        button('close', '', 'Avbryt') +
        button('import4', 'Plus', 'Lägg till', undefined, 'primary', 'id="imApply4" disabled') +
        '</div></div></div>',
      'importWindow4'
    );
    $('#imChoices4').onclick = event => {
      const target = event.target.closest('button');
      if (!target || target.disabled || imported4?.id !== id || !imported4.choices) return;
      if (target.id === 'imLarger4') $('#imWidth4').value = unitValue4(imported4.choices.w * 1.25);
      else if (target.dataset.treatment) {
        if ($('#imKind4').value === target.dataset.treatment) return;
        $('#imKind4').value = target.dataset.treatment;
      }
      importUpdate4();
    };
    if (initial?.outline && !holes && !svg?.error) $('#imKind4').value = 'outline';
    $('.im4').oninput = importUpdate4;
    $('#imFit4').onclick = () => {
      const a = imported4;
      if (!a?.adjusted) return;
      a.preview = a.preview === a.adjusted ? a.original : a.adjusted;
      showImport4(a);
    };
    importUpdate4();
  } catch {
    if (initial?.isCurrent && initial.isCurrent()) throw Error('Bilden kunde inte läsas. Prova en annan bild.');
    toast('Välj en läsbar SVG, JPG, PNG eller WebP.');
  }
}
