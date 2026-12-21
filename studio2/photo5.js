// Local planar calibration. Store raw image coordinates, never scale the stone geometry.
function openPhoto5() {
  return photoTool5.open(false);
}
const photoTool5 = (() => {
  const mm = (x) => Number(x.toFixed(2)).toLocaleString('sv-SE', { maximumFractionDigits: 2 });
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const norm = (p) => p.map((x) => +x.toFixed(4));
  const corners = (x, y, w, h, rect) =>
    rect
      ? [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ]
      : [
          [x, y],
          [x + w, y],
          [x + w * 0.91, y + h * 0.8],
          [x + w * 0.5, y + h],
          [x + w * 0.09, y + h * 0.8],
        ];
  const bound = (a, w, h) => a.map(([x, y]) => norm([clamp(x, 0, w), clamp(y, 0, h)]));
  function box(p) {
    const X = p.map((t) => t[0]),
      Y = p.map((t) => t[1]),
      x = Math.min(...X),
      y = Math.min(...Y);
    return [x, y, Math.max(...X) - x, Math.max(...Y) - y];
  }
  function convex(p) {
    return p.every(([x, y], i) => {
      const [u, v] = p[(i + 1) % p.length];
      if (Math.hypot(u - x, v - y) < 4) return false;
      return p.every(
        ([a, b], j) => j === i || j === (i + 1) % p.length || (u - x) * (b - y) - (v - y) * (a - x) > 2
      );
    });
  }
  // A half-plane test includes the specified seam allowance and the hole radius.
  function room(poly, x, y) {
    let d = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const [x0, y0] = poly[i],
        [x1, y1] = poly[(i + 1) % poly.length];
      d = Math.min(d, ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) / Math.hypot(x1 - x0, y1 - y0));
    }
    return d;
  }
  function valid(m) {
    if (!m || typeof m.photo !== 'string' || !/^[a-z0-9]+$/i.test(m.photo) || !['front', 'back'].includes(m.face))
      return false;
    if (![m.uw, m.uh].every((v) => Number.isInteger(v) && v > 0 && v <= 1500)) return false;
    if (
      ![m.ref, m.w, m.h].every((v) => Number.isFinite(v) && v >= 1 && v <= 2500) ||
      !Number.isFinite(m.margin) ||
      m.margin < 0 ||
      m.margin * 2 + 2 > Math.min(m.w, m.h)
    )
      return false;
    if (!Array.isArray(m.poly) || ![4, 5].includes(m.poly.length) || !Array.isArray(m.line) || m.line.length !== 2)
      return false;
    if (
      ![...m.poly, ...m.line].every(
        (p) =>
          Array.isArray(p) &&
          p.length === 2 &&
          Number.isFinite(p[0]) &&
          Number.isFinite(p[1]) &&
          p[0] >= 0 &&
          p[0] <= m.uw &&
          p[1] >= 0 &&
          p[1] <= m.uh
      )
    )
      return false;
    if (!convex(m.poly) || dist(...m.line) < 10) return false;
    const p = layout(m);
    return (
      p.W >= 50 &&
      p.W <= 3500 &&
      p.H > 5 &&
      p.H <= 6000 &&
      m.w <= 1200 &&
      m.h <= 1200 &&
      room(p.poly, ...p.center) > m.margin
    );
  }
  function layout(m) {
    const [x, y, w, h] = box(m.poly),
      sx = m.w / w,
      sy = m.h / h,
      W = m.uw * sx,
      H = m.uh * sy;
    const pt = ([a, b]) => [a * sx - W / 2, b * sy];
    const center = pt([x + w / 2, y + h / 2]),
      poly = m.poly.map(pt),
      unit = m.ref / dist(...m.line);
    return { W, H, center, poly, estimate: [w * unit, h * unit], error: [w * unit - m.w, h * unit - m.h] };
  }
  function active(d) {
    const m = d.photoMap5;
    return d.photo &&
      m?.photo === d.photo &&
      m.face === d.side &&
      valid(m) &&
      Math.abs(d.photoW - layout(m).W) < 0.001 &&
      Math.abs(d.photoRatio - m.uh / m.uw) < 0.00001
      ? m
      : null;
  }
  function garment(d, m) {
    const { W, H, center, poly } = layout(m);
    return {
      id: 'photo',
      name: m.demo ? 'Övningsfoto · jeans' : 'Eget plaggfoto',
      box: [W, H, 0, H / 2],
      zones: { mid: [poly.length === 5 ? 'Uppmätt ficka' : 'Uppmätt yta', ...center, m.w, m.h] },
      art: () =>
        '<image href="' +
        assetMap[d.photo] +
        '" x="' +
        -W / 2 +
        '" y="0" width="' +
        W +
        '" height="' +
        H +
        '" preserveAspectRatio="none"/>',
    };
  }
  function artwork(m) {
    const { poly } = layout(m);
    const edge = (width, color, opacity = 1) =>
      '<polygon vector-effect="non-scaling-stroke" fill="none" stroke="' +
      color +
      '" stroke-opacity="' +
      opacity +
      '" stroke-width="' +
      width +
      '" points="' +
      poly.map((p) => p.join(',')).join(' ') +
      '"/>';
    // Margin stroke straddles the boundary. Clip to the interior so it represents the actual seam allowance.
    const band = m.margin
      ? '<defs><clipPath id="marginPhoto5"><polygon points="' +
        poly.map((p) => p.join(',')).join(' ') +
        '"/></clipPath></defs><polygon points="' +
        poly.map((p) => p.join(',')).join(' ') +
        '" fill="none" stroke="#ffd679" opacity=".36" stroke-width="' +
        2 * m.margin +
        '" clip-path="url(#marginPhoto5)"/>'
      : '';
    return garment(doc, m).art() + (doc.guide ? band + edge(4, '#fff') + edge(2, '#6746dc') : '');
  }
  // Largest centered rectangle of the given aspect contained in a convex mask.
  function fit(m, w, h) {
    const {
      poly,
      center: [x, y],
    } = layout(m);
    let r = 0,
      limit = Math.min(m.w / w, m.h / h);
    for (let i = 0; i < 22; i++) {
      const k = (r + limit) * 0.5;
      if (
        corners(x - (w * k) / 2, y - (h * k) / 2, w * k, h * k, true).every((p) => room(poly, ...p) >= m.margin + 1)
      )
        r = k;
      else limit = k;
    }
    return r;
  }
  function outside(m, objects) {
    const { poly } = layout(m);
    let misses = 0;
    for (const o of objects)
      for (const p of points(o)) if (room(poly, p.x + doc.dx, p.y + doc.dy) + 0.0001 < m.margin + p.d / 2) misses++;
    return misses;
  }
  // Preview marks already use absolute photo coordinates, including a
  // temporary placement. Reuse the calibrated pocket and its seam allowance.
  function outsideMarks(m, marks) {
    const { poly } = layout(m);
    let misses = 0;
    for (const p of marks)
      if (room(poly, p.x, p.y) + 0.0001 < m.margin + p.d / 2) misses++;
    return misses;
  }
  function issues(objects = visible()) {
    if (!doc.photo) return [];
    const m = active(doc),
      reasons = [];
    if (m?.confirmed !== true)
      reasons.push('Öppna fotomätningen under Plagg och bekräfta båda måtten före produktion.');
    if (m) {
      const count = outside(m, objects);
      if (count)
        reasons.push(
          count +
            (count === 1 ? ' sten ' : ' stenar ') +
            'går utanför den uppmätta ytan eller in i sömsmånen. Flytta motivet eller välj Anpassa i Plagg.'
        );
    }
    return reasons;
  }
  // Fast robust line fitting on a local luminance-gradient map, with a five-edge denim pocket prior.
  function estimate(c, x, y) {
    const w = c.width,
      h = c.height,
      g = c.getContext('2d', { willReadFrequently: true }),
      pixels = g.getImageData(0, 0, w, h).data;
    const L = new Float32Array(w * h),
      gx = new Float32Array(w * h),
      gy = new Float32Array(w * h);
    for (let i = 0; i < L.length; i++)
      L[i] = pixels[4 * i] * 0.25 + pixels[4 * i + 1] * 0.6 + pixels[4 * i + 2] * 0.15;
    const d = clamp(Math.round(Math.min(w, h) / 340), 1, 4),
      j = d * w;
    for (let v = d; v < h - d; v++)
      for (let u = d; u < w - d; u++) {
        const i = v * w + u;
        gx[i] = (L[i + d - j] - L[i - d - j] + 2 * (L[i + d] - L[i - d]) + L[i + j + d] - L[i + j - d]) / 4;
        gy[i] = (L[i + j - d] - L[i - j - d] + 2 * (L[i + j] - L[i - j]) + L[i + j + d] - L[i - j + d]) / 4;
      }
    function line(a, b, n) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        l = Math.hypot(dx, dy),
        nx = -dy / l,
        ny = dx / l;
      let result = 0;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n,
          u = a[0] + t * dx,
          v = a[1] + t * dy;
        let best = 0;
        for (let s = -1; s <= 1; s++) {
          const k = Math.round(u + nx * s * d) + w * Math.round(v + ny * s * d);
          if (k >= 0 && k < L.length) best = Math.max(best, Math.abs(nx * gx[k] + ny * gy[k]) * (s ? 0.82 : 1));
        }
        result += Math.min(1, best / 50);
      }
      return result / n;
    }
    function score(p, n) {
      let sum = 0,
        min = 1;
      for (let z = 0; z < 5; z++) {
        const v = line(p[z], p[(z + 1) % 5], n);
        min = Math.min(min, v);
        sum += v * (z === 0 ? 1.4 : z === 1 || z === 4 ? 1.1 : 0.7);
      }
      return sum / 5 + 0.28 * min;
    }
    let candidates = [];
    const s = Math.min(w, h);
    for (let W = Math.max(26, 0.12 * s); W < s * 1.03; W *= 1.067) {
      for (const ratio of [0.72, 0.84, 0.96, 1.08, 1.2, 1.32]) {
        const H = ratio * W;
        for (let ix = -3; ix <= 3; ix++)
          for (let iy = -3; iy <= 3; iy++) {
            const X = x - W * 0.5 + ix * W * 0.083,
              Y = y - H * 0.5 + iy * H * 0.083;
            if (X < 0 || Y < 0 || X + W > w || Y + H > h) continue;
            const p = corners(X, Y, W, H),
              penalty = 0.007 * (Math.abs(ix) + Math.abs(iy)) + 0.025 * Math.abs(ratio - 1);
            candidates.push({ p, v: score(p, 15) - penalty, penalty });
          }
      }
    }
    candidates.sort((a, b) => b.v - a.v);
    let winner = { v: 0 };
    for (const q of candidates.slice(0, 12)) {
      const r = box(q.p)[2];
      const origin = q.p.map((t) => t.slice());
      for (const size of [0.053, 0.024, 0.011, 0.005]) {
        for (let k = 0; k < 5; k++) {
          const orig = q.p[k],
            prev = q.p[(k + 4) % 5],
            next = q.p[(k + 1) % 5];
          let top = -Infinity;
          for (let i = -2; i <= 2; i++)
            for (let j = -2; j <= 2; j++) {
              const pt = [orig[0] + size * r * i, orig[1] + size * r * j];
              if (pt[0] < 0 || pt[1] < 0 || pt[0] > w || pt[1] > h || dist(pt, origin[k]) > 0.125 * r) continue;
              const value = line(prev, pt, 30) + line(pt, next, 30) - (0.65 * dist(pt, origin[k])) / r;
              if (value > top) {
                top = value;
                q.p[k] = pt;
              }
            }
        }
      }
      const v = score(q.p, 60) - q.penalty;
      if (v > winner.v && convex(q.p) && room(q.p, x, y) > 0) winner = { p: q.p, v };
    }
    if (winner.v < 0.35) {
      const w0 = 0.53 * s,
        h0 = 0.54 * s;
      return { p: corners(clamp(x - w0 / 2, 0, w - w0), clamp(y - h0 / 2, 0, h - h0), w0, h0), weak: true };
    }
    return { p: winner.p, weak: winner.v < 0.62 };
  }

  function controls(d) {
    const m = active(d);
    return (
      '<button type="button" class="outline full" data-photo-start>' +
      I('Ruler') +
      (m ? 'Granska mätning' : 'Mät plaggfoto') +
      '</button>' +
      (m
        ? '<div class="p5status"><b>' +
          mm(m.w) +
          ' × ' +
          mm(m.h) +
          ' mm</b><span>Sömsmån ' +
          mm(m.margin) +
          ' mm</span></div><small>' +
          (m.confirmed ? 'Mått bekräftade' : 'Bekräfta måtten före produktion') +
          '</small>'
        : '<small>Kalibrera bilden och ange två kontrollmått före produktion.</small>') +
      '<label class="wear-guide"><input data-wear="guide" type="checkbox" ' +
      (d.guide ? 'checked' : '') +
      '>Visa zon</label>'
    );
  }
  function panel() {
    const m = active(doc),
      count = m ? outside(m, visible()) : 0;
    return (
      '<button type="button" class="outline full" data-act="selectZone4">Markera motivet</button>' +
      (count
        ? '<p class="notice">' +
          count +
          (count === 1 ? ' sten ' : ' stenar ') +
          'utanför den fria ytan. Välj Anpassa eller flytta motivet.</p>'
        : '')
    );
  }
  function launch(fromPicker) {
    const prior = fromPicker ? wearDraft : doc,
      isNew = fromPicker && wearNew,
      face = prior.side || doc.side;
    const hint = active(prior),
      source = prior.photo && assetMap[prior.photo];
    let m,
      surface,
      mode5,
      loading = 0,
      provisional = false,
      detectHint = '',
      drag5,
      zoom5 = false;
    const field = (key, label) =>
      '<label>' +
      label +
      '<span class="p5input"><input id="pp5' +
      key +
      '" type="text" inputmode="decimal" autocomplete="off" aria-label="' +
      label +
      ' i millimeter"><span>mm</span></span></label>';
    dialog(
      'Mät plaggfoto',
      '<div class="p5layout">' +
        '<section class="p5image"><div class="p5tools"><button id="pp5upload" class="outline">' +
        I('ImagePlus') +
        'Välj foto</button><input id="pp5file" hidden type="file" accept="image/png,image/jpeg,image/webp"><button id="pp5demo">Övningsbild</button><span id="pp5info"></span><button id="pp5zoom" title="Förstora markeringen" aria-label="Förstora markeringen" aria-pressed="false">' +
        I('Maximize2') +
        '</button></div>' +
        '<div id="pp5viewport"><div id="pp5frame"><canvas id="pp5base" aria-label="Plaggfoto"></canvas><svg id="pp5lines" aria-hidden="true"></svg><div id="pp5pins"></div></div><canvas id="pp5lens" width="216" height="216" hidden aria-hidden="true"></canvas></div>' +
        '<p id="pp5hint" role="status">Läser bilden…</p></section>' +
        '<section class="p5form">' +
        '<p>Synk tar med motivbilder. Plaggfotot och dess förhandsbild synkas inte. Projektfiler och hämtade säkerhetskopior innehåller fotot.</p>' +
        '<div class="p5step"><h3>Markera ytan</h3><div class="seg stretch"><button id="pp5pocket" aria-pressed="true">Ficka</button><button id="pp5rect">Fri yta</button></div><p>Klicka mitt på fickan. Dra punkterna till sömmen eller flytta dem med piltangenterna.</p></div>' +
        '<div class="p5step"><h3>Kalibrera fotot</h3><p>Fotografera rakt uppifrån med en linjal på tyget. Lägg A och B på två kända streck.</p><div class="p5fields">' +
        field('ref', 'Avstånd A–B') +
        '<button class="outline" id="pp5mark">' +
        I('Ruler') +
        'Sätt A och B</button></div></div>' +
        '<div class="p5step"><h3>Kontrollera mot plagget</h3><p>Mät plant. Ange hela bredden och höjden mellan ytterkanterna, inklusive sömsmånen.</p><div class="p5fields">' +
        field('w', 'Bredd') +
        field('h', 'Höjd') +
        '</div>' +
        '<div id="pp5result"></div><div class="p5fields">' +
        field('margin', 'Sömsmån') +
        '<span id="pp5free"></span></div>' +
        '<p id="pp5warn" role="alert"></p>' +
        '<label class="p5check"><input type="checkbox" id="pp5confirm">Jag har kontrollerat måtten och placeringen.</label>' +
        (!isNew && visible().length
          ? '<label class="p5check"><input type="checkbox" id="pp5center" ' +
            (hint ? '' : 'checked') +
            '>Centrera motivet utan att skala om</label>'
          : '') +
        '</div></section></div><div class="p5actions"><small>Plaggfotot synkas inte.</small><button id="pp5cancel">Avbryt</button><button id="pp5apply" class="primary" disabled>Visa på plagg</button></div>',
      'p5dialog'
    );
    const host = $('.p5dialog'),
      el = (id) => host.querySelector('#pp5' + id),
      base = el('base'),
      frame = el('frame'),
      viewport = el('viewport'),
      pins = el('pins'),
      lines = el('lines');
    const live = () => host.open && host.contains(base);
    const fields = ['ref', 'w', 'h', 'margin'];
    function fitFrame() {
      if (!live() || !m) return;
      const [x, y, w, h] = zoom5 ? box(m.poly) : [0, 0, m.uw, m.uh];
      const scale = Math.min(
        (viewport.clientWidth - 48) / Math.max(w, 10),
        (viewport.clientHeight - 48) / Math.max(h, 10)
      );
      frame.style.width = m.uw * scale + 'px';
      frame.style.height = m.uh * scale + 'px';
      frame.style.left = viewport.clientWidth / 2 - (x + w / 2) * scale + 'px';
      frame.style.top = viewport.clientHeight / 2 - (y + h / 2) * scale + 'px';
      el('zoom').setAttribute('aria-pressed', String(zoom5));
      el('zoom').innerHTML = I(zoom5 ? 'Minimize2' : 'Maximize2');
      el('zoom').title = zoom5 ? 'Visa hela fotot' : 'Förstora markeringen';
      el('zoom').setAttribute('aria-label', el('zoom').title);
    }
    el('zoom').onclick = () => {
      zoom5 = !zoom5;
      fitFrame();
    };
    function lens(x, y) {
      const c = el('lens'),
        g = c.getContext('2d'),
        r = frame.getBoundingClientRect(),
        v = viewport.getBoundingClientRect();
      const px = r.left + (x / m.uw) * r.width;
      c.hidden = false;
      c.style.left = px > v.left + v.width * 0.5 ? '8px' : 'auto';
      c.style.right = px > v.left + v.width * 0.5 ? 'auto' : '8px';
      const l = 27 * Math.min(1.5, m.uw / r.width);
      g.clearRect(0, 0, 216, 216);
      g.drawImage(base, x - l / 2, y - l / 2, l, l, 0, 0, 216, 216);
      g.strokeStyle = 'white';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(108, 108, 13, 0, 2 * Math.PI);
      g.stroke();
      g.fillStyle = '#ffcb32';
      g.beginPath();
      g.arc(108, 108, 4, 0, 2 * Math.PI);
      g.fill();
    }
    const obs = new ResizeObserver(() => {
      if (!live()) return obs.disconnect();
      fitFrame();
    });
    obs.observe(viewport);
    host.addEventListener('close', () => obs.disconnect(), { once: true });
    const buttons = () => [...pins.querySelectorAll('button')];
    const handles = () => m.line.concat(m.poly);
    function show() {
      if (!m) return;
      const line = m.line.map((p) => p.join(',')).join(' '),
        polygon = m.poly.map((p) => p.join(',')).join(' ');
      const ok = convex(m.poly);
      lines.innerHTML =
        '<polygon stroke="#13142a" stroke-width="4" fill="none" points="' +
        polygon +
        '"/><polygon points="' +
        polygon +
        '" stroke="' +
        (ok ? '#fff' : '#ff997f') +
        '" stroke-width="2" fill="' +
        (ok ? '#9b93ff' : '#ff7040') +
        '" fill-opacity=".26"/><polyline stroke="#211934" stroke-width="5" points="' +
        line +
        '"/><polyline stroke="#ffda71" stroke-width="2.5" points="' +
        line +
        '"/>';
      const all = handles();
      if (buttons().length !== all.length)
        pins.innerHTML = all
          .map(
            (p, i) =>
              '<button type="button" aria-label="' +
              (i < 2 ? 'Referens ' + (i ? 'B' : 'A') : 'Hörn ' + (i - 1)) +
              '" data-pp5="' +
              i +
              '" class="' +
              (i < 2 ? 'p5ref' : '') +
              '">' +
              (i === 0 ? 'A' : i === 1 ? 'B' : '') +
              '</button>'
          )
          .join('');
      buttons().forEach((btn, i) => {
        const [x, y] = all[i];
        btn.tabIndex = zoom5 && i < 2 ? -1 : 0;
        btn.style.left = (x / m.uw) * 100 + '%';
        btn.style.top = (y / m.uh) * 100 + '%';
      });
      el('info').textContent = m.demo ? 'Simulerade mått' : 'Eget foto';
      for (const k of ['rect', 'pocket', 'mark']) {
        const active = k === 'mark' ? mode5 === 'A' || mode5 === 'B' : mode5 === k;
        el(k).classList.toggle('active', active);
        el(k).setAttribute('aria-pressed', String(active));
      }
      const hints = {
        A: 'Klicka på referensens första streck.',
        B: 'Klicka på referensens andra streck.',
        rect: 'Dra hörnen runt ytan. Klicka i bilden för att flytta ramen.',
        pocket: detectHint || 'Klicka mitt på fickan för att hitta sömmarna.',
      };
      el('hint').textContent = hints[mode5];
      status();
    }
    function status() {
      const [, , w, h] = box(m.poly),
        r = dist(...m.line);
      const ready = r >= 10 && m.ref >= 1 && m.ref <= 2500 && okNumber(w) && okNumber(h);
      const err = !convex(m.poly)
        ? 'Dra hörnen så att en sammanhängande, konvex yta bildas.'
        : !ready
          ? 'Ange längden och sätt A och B längre isär.'
          : !okNumber(m.w) || !okNumber(m.h)
            ? 'Ange båda kontrollmåtten.'
            : !(m.margin >= 0 && m.margin * 2 + 2 <= Math.min(m.w, m.h))
              ? 'Minska sömsmånen eller kontrollera måtten.'
              : !valid(m)
                ? 'Kontrollera skalan och se till att mitten ligger inom ytan.'
                : provisional
                  ? 'Sätt punkt B för att avsluta kalibreringen.'
                  : '';
      const good = !err;
      el('apply').disabled = !good;
      el('confirm').disabled = !good;
      el('apply').textContent = isNew ? 'Börja designa' : el('confirm').checked ? 'Använd måtten' : 'Förhandsvisa';
      if (ready) {
        const l = layout(m);
        const cell = (i, key) =>
          '<div><span>' +
          (i ? 'Höjd' : 'Bredd') +
          '</span><b>' +
          mm(l.estimate[i]) +
          ' mm</b><strong>' +
          (okNumber(m[key]) ? (l.error[i] > 0 ? '+' : '') + mm(l.error[i]) + ' mm' : '—') +
          '</strong></div>';
        el('result').innerHTML =
          '<div><span></span><span>Från foto</span><span>Avvikelse</span></div>' + cell(0, 'w') + cell(1, 'h');
        const warn = good && l.error.some((q, i) => Math.abs(q) > 0.05 * (i ? m.h : m.w));
        el('warn').textContent =
          err ||
          (warn
            ? 'Över 5 % skillnad. Kontrollera veck och perspektiv. Dina mått styr skalan.'
            : 'Dina mått styr skalan. Veck och perspektiv kan påverka passformen.');
        el('warn').classList.toggle('p5bad', !!err || warn);
      } else {
        el('result').textContent = 'Ange ett referensmått för att jämföra.';
        el('warn').textContent = err;
        el('warn').classList.add('p5bad');
      }
      el('free').textContent = good
        ? 'Innanför marginalen · högst ' + mm(m.w - 2 * m.margin) + ' × ' + mm(m.h - 2 * m.margin) + ' mm'
        : '';
    }
    function okNumber(v) {
      return Number.isFinite(v) && v > 0;
    }
    function update() {
      el('confirm').checked = false;
      show();
    }
    function move(i, x, y) {
      const a = bound([[x, y]], m.uw, m.uh)[0];
      if (i < 2) m.line[i] = a;
      else m.poly[i - 2] = a;
      if (i >= 2) detectHint = 'Kontrollera hörnen. Klicka i fickan för ett nytt förslag.';
      update();
    }
    function readPos(ev) {
      const r = frame.getBoundingClientRect();
      return [((ev.clientX - r.left) * m.uw) / r.width, ((ev.clientY - r.top) * m.uh) / r.height];
    }
    frame.onpointerdown = (ev) => {
      if (!m || ev.button !== 0 || drag5) return;
      const btn = ev.target.closest('button[data-pp5]'),
        [x, y] = readPos(ev);
      if (btn && mode5 !== 'A' && mode5 !== 'B') {
        btn.focus({ preventScroll: true });
        const i = +btn.dataset.pp5,
          p = handles()[i];
        drag5 = { id: ev.pointerId, i, dx: p[0] - x, dy: p[1] - y };
        frame.setPointerCapture(ev.pointerId);
        lens(...p);
        return;
      }
      if (mode5 === 'A' || mode5 === 'B') {
        const a = mode5 === 'A';
        mode5 = a ? 'B' : m.poly.length === 5 ? 'pocket' : 'rect';
        provisional = a;
        move(a ? 0 : 1, x, y);
        return;
      }
      if (mode5 === 'pocket') {
        const found = estimate(base, x, y);
        m.poly = bound(found.p, m.uw, m.uh);
        detectHint = found.weak
          ? 'Otydliga sömmar. Dra punkterna till rätt läge.'
          : 'Förslag från fotot. Kontrollera alla fem hörn.';
      } else {
        const [, , w, h] = box(m.poly);
        m.poly = bound(
          corners(clamp(x - w / 2, 0, m.uw - w), clamp(y - h / 2, 0, m.uh - h), w, h, true),
          m.uw,
          m.uh
        );
      }
      if (zoom5) fitFrame();
      update();
    };
    frame.onpointermove = (ev) => {
      if (drag5?.id !== ev.pointerId) return;
      const [x, y] = readPos(ev);
      move(drag5.i, x + drag5.dx, y + drag5.dy);
      lens(...handles()[drag5.i]);
    };
    frame.onlostpointercapture =
      frame.onpointerup =
      frame.onpointercancel =
        (ev) => {
          if (drag5?.id === ev.pointerId) {
            drag5 = null;
            el('lens').hidden = true;
            if (zoom5) fitFrame();
          }
        };
    pins.onkeydown = (ev) => {
      const i = +ev.target.dataset.pp5,
        delta = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[ev.key];
      if (!delta || !handles()[i]) return;
      ev.preventDefault();
      ev.stopPropagation();
      const [x, y] = handles()[i],
        step = ev.shiftKey ? 10 : 1;
      move(i, x + delta[0] * step, y + delta[1] * step);
    };
    for (const key of fields)
      el(key).oninput = () => {
        const v = el(key).value.replace(/\s/g, '').replace(',', '.');
        m[key] = v ? Number(v) : NaN;
        el('confirm').checked = false;
        status();
      };
    el('confirm').onchange = status;
    el('mark').onclick = () => {
      if (m) {
        zoom5 = false;
        fitFrame();
        mode5 = 'A';
        provisional = true;
        update();
      }
    };
    for (const key of ['pocket', 'rect'])
      el(key).onclick = () => {
        if (!m) return;
        provisional = false;
        mode5 = key;
        detectHint = '';
        m.poly = corners(...box(m.poly), key === 'rect');
        update();
      };
    el('cancel').onclick = () => (fromPicker ? wearRender() : host.close());

    async function load(file, first = false) {
      const id = ++loading;
      const demo = !file && !(first && source);
      el('apply').disabled = true;
      el('hint').textContent = 'Läser bilden…';
      try {
        if (file && (file.size > 12e6 || !/^image\/(jpeg|webp|png)$/.test(file.type))) throw Error();
        const url = file ? URL.createObjectURL(file) : demo ? wearAssets.jeans : source;
        const im = new Image();
        im.src = url;
        try {
          await im.decode();
        } finally {
          if (file) URL.revokeObjectURL(url);
        }
        if (!live() || id !== loading) return;
        if (Math.min(im.width, im.height) < 32) throw Error();
        const factor = Math.min(1, 1500 / Math.max(im.width, im.height));
        const uw = demo ? 238 : Math.round(im.width * factor),
          uh = demo ? 310 : Math.round(im.height * factor);
        if (Math.min(uw, uh) < 32) throw Error();
        base.width = uw;
        base.height = uh;
        const g = base.getContext('2d', { willReadFrequently: true });
        g.fillStyle = '#eeeef4';
        g.fillRect(0, 0, uw, uh);
        if (demo) g.drawImage(im, 695, 30, uw, uh, 0, 0, uw, uh);
        else g.drawImage(im, 0, 0, uw, uh);
        surface = demo || file ? base.toDataURL('image/jpeg', 0.92) : source;
        let size = Math.min(uw, uh) * 0.52;
        m =
          !file && first && hint
            ? structuredClone(hint)
            : {
                photo: demo || file ? uid() : prior.photo,
                face,
                uw,
                uh,
                demo,
                margin: 4,
                line: demo
                  ? [
                      [53, 31],
                      [193, 31],
                    ]
                  : [
                      [uw * 0.2, uh * 0.13],
                      [uw * 0.8, uh * 0.13],
                    ],
                poly: demo
                  ? [
                      [42, 122],
                      [211, 128],
                      [191, 267],
                      [118, 298],
                      [48, 263],
                    ]
                  : corners((uw - size) / 2, uh * 0.55 - size / 2, size, size),
                ref: demo ? 100 : NaN,
                w: demo ? 120 : NaN,
                h: demo ? 125 : NaN,
              };
        detectHint = m.demo
          ? 'Övningsbild med exempelvärden. Flytta punkterna eller klicka i fickan.'
          : hint && first
            ? 'Dra en punkt för att justera måttet.'
            : '';
        mode5 = m.poly.length === 5 ? 'pocket' : 'rect';
        drag5 = null;
        provisional = false;
        zoom5 = false;
        lines.setAttribute('viewBox', '0 0 ' + uw + ' ' + uh);
        for (const key of fields) {
          el(key).disabled = false;
          el(key).value = Number.isFinite(m[key]) ? mm(m[key]) : '';
        }
        el('confirm').checked = !!m.confirmed;
        if (el('center')) el('center').checked = !(first && hint);
        fitFrame();
        show();
      } catch {
        if (m) status();
        el('hint').textContent = 'Välj en läsbar PNG, JPG eller WebP, max 12 MB.';
      }
    }
    for (const key of fields) el(key).disabled = true;
    el('confirm').disabled = true;
    el('upload').onclick = () => el('file').click();
    el('file').onchange = (ev) => {
      const f = ev.target.files[0];
      ev.target.value = '';
      if (f) load(f);
    };
    el('demo').onclick = () => load();
    el('apply').onclick = () => {
      if (!m || !valid(m) || provisional) return;
      const {
        W,
        center: [x, y],
      } = layout(m);
      m.confirmed = el('confirm').checked;
      const props = {
        ...wearModel('tee'),
        photo: m.photo,
        photoExcluded: false,
        photoW: W,
        photoRatio: m.uh / m.uw,
        side: face,
        zone: 'mid',
        photoMap5: structuredClone(m),
        guide: true,
      };
      assetMap[m.photo] = surface;
      const center = el('center')?.checked;
      host.close();
      const showPhoto = () => {
        mode = 'garment';
        tool = 'select';
        panel = '';
        rightOpen = false;
        mini = false;
        focusPocket = true;
        resetView();
        fabric = '';
      };
      if (isNew) {
        newProject({
          ...sample(),
          ...props,
          objects: [],
          name: m.demo ? 'Övningsficka' : 'Eget plagg',
          dx: x,
          dy: y,
          w: m.w,
          h: m.h,
        });
        showPhoto();
        render();
      } else {
        change(() => {
          const arr = visible(),
            b = arr.length ? bounds(arr) : { x: 0, y: 0 };
          if (center || !arr.length) {
            doc.dx = x - b.x;
            doc.dy = y - b.y;
          } else if (hint) {
            const [oldX, oldY] = layout(hint).center;
            doc.dx += x - oldX;
            doc.dy += y - oldY;
          }
          if (doc.measure4) {
            delete doc.measure4['photo-front-mid'];
            delete doc.measure4['photo-back-mid'];
          }
          for (const t of doc.objects) {
            t.zone = 'mid';
            delete t.link4;
          }
          Object.assign(doc, props);
          sel = [];
          showPhoto();
        });
      }
      if (m.confirmed) toast('Uppmätt yta · ' + mm(m.w) + ' × ' + mm(m.h) + ' mm');
      else toast('Förhandsvisning. Bekräfta måtten före produktion.');
    };
    load(null, true);
  }
  document.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-photo-start]')) launch(wearInDialog());
  });
  window.photoIssues5 = issues;
  return { open: launch, valid, active, layout, garment, artwork, fit, controls, panel, estimate, outsideMarks };
})();
