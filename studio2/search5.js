// Local, in-memory image search. Descriptors are made from the actual stones.
// No user filenames, metadata or artwork are indexed or stored.
const imageSearch5 = (() => {
  const N = 32,
    L = N * N,
    index = new Map();
  const square = () => new Float32Array(L);
  const normal = (a) => {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * a[i];
    let k = Math.sqrt(s) || 1;
    for (let i = 0; i < a.length; i++) a[i] /= k;
    return a;
  };
  const sim = (a, b) => {
    let r = 0;
    for (let i = 0; i < a.length; i++) r += a[i] * b[i];
    return r;
  };
  function soften(a, rounds) {
    for (let n = 0; n < rounds; n++) {
      const h = square(),
        v = square();
      for (let i = 0; i < L; i++)
        h[i] = 0.5 * a[i] + 0.25 * ((i % N ? a[i - 1] : 0) + (i % N < N - 1 ? a[i + 1] : 0));
      for (let i = 0; i < L; i++) v[i] = 0.5 * h[i] + 0.25 * ((h[i - N] || 0) + (h[i + N] || 0));
      a = v;
    }
    return a;
  }
  function signature(raw, aspect) {
    const density = soften(raw, 1),
      space = soften(density, 4),
      shape = square(),
      contour = square();
    let max = 0,
      ink = 0;
    for (let i = 0; i < L; i++) {
      max = Math.max(max, space[i]);
      ink += raw[i];
    }
    const rhythm = [];
    // Normalized pair correlations at different offsets in four directions.
    for (const [a, b] of [
      [1, 0],
      [0, 1],
      [1, 1],
      [-1, 1],
    ]) {
      for (const k of [1, 2, 3, 4, 6, 9, 13]) {
        let c = 0,
          u = 0,
          v = 0;
        for (let y = 0; y < N - b * k; y++)
          for (let x = Math.max(0, -a * k); x < N - Math.max(0, a * k); x++) {
            const l = raw[y * N + x],
              r = raw[(y + b * k) * N + x + a * k];
            u += l * l;
            v += r * r;
            c += l * r;
          }
        rhythm.push(c / (Math.sqrt(u * v) || 1));
      }
    }
    // Fill the support traced by foreground points along both axes.
    function scan(step, offset) {
      for (let j = 0; j < N; j++) {
        const s = j * offset;
        let l = 0,
          r = N - 1;
        while (l < N && density[s + l * step] < max * 0.2) l++;
        while (r >= l && density[s + r * step] < max * 0.2) r--;
        for (let k = l; k <= r; k++) shape[s + k * step] += 0.5;
        if (l <= r) {
          contour[s + l * step]++;
          contour[s + r * step]++;
        }
      }
    }
    scan(1, N);
    scan(N, 1);
    for (let i = 0; i < L; i++) shape[i] = shape[i] * 0.7 + Math.min(1, (space[i] / (max || 1)) * 3) * 0.3;
    return {
      aspect,
      ink,
      visual: normal(density),
      tone: normal(space),
      shape: normal(soften(shape, 1)),
      contour: normal(soften(contour, 3)),
      rhythm: normal(rhythm),
    };
  }
  function vector(pts, rotation = 0, mirror = false) {
    const c = Math.cos(rotation),
      s = Math.sin(rotation);
    let x = Infinity,
      y = Infinity,
      r = -Infinity,
      b = -Infinity;
    const p = [];
    for (const [u, v, a] of pts) {
      const l = (c * u - s * v) * (mirror ? -1 : 1),
        t = s * u + c * v;
      x = Math.min(l, x);
      r = Math.max(l, r);
      y = Math.min(y, t);
      b = Math.max(t, b);
      p.push([l, t, a]);
    }
    const w = Math.max(0.001, r - x),
      h = Math.max(0.001, b - y),
      raw = square();
    for (const [l, t, a] of p) {
      const u = 1 + ((l - x) / w) * (N - 3),
        v = 1 + ((t - y) / h) * (N - 3);
      const i = Math.floor(u),
        j = Math.floor(v),
        dx = u - i,
        dy = v - j;
      raw[j * N + i] += a * (1 - dx) * (1 - dy);
      raw[j * N + i + 1] += a * dx * (1 - dy);
      raw[(j + 1) * N + i] += a * (1 - dx) * dy;
      raw[(j + 1) * N + i + 1] += a * dx * dy;
    }
    return signature(raw, w / h);
  }
  async function rank(pts, progress) {
    const refs = [];
    if (pts.length > 3500) pts = Array.from({ length: 3500 }, (_, i) => pts[Math.floor((i * pts.length) / 3500)]);
    for (const rot of [0, -0.115, 0.115, -0.26, 0.26, -0.43, 0.43])
      for (const flip of [false, true]) refs.push(vector(pts, rot, flip));
    const result = [];
    let started = performance.now();
    for (const id of catalog) {
      // Share the main thread with dragging and typing while indexing a large library.
      if (performance.now() - started > 12) {
        if (progress && !progress(result.length, catalog.length)) return null;
        await new Promise((resolve) => setTimeout(resolve, 0));
        started = performance.now();
      }
      const d = lib[id];
      if (!index.has(id)) index.set(id, vector(d.pts.map(([x, y]) => [x, y, 1])));
      const m = index.get(id),
        score = { id, all: 0, shape: 0, visual: 0, rhythm: 0 };
      for (let i = 0; i < refs.length; i++) {
        const q = refs[i],
          penalty = [0, 0.008, 0.008, 0.021, 0.021, 0.032, 0.032][i >> 1] + (i % 2 ? 0.003 : 0);
        const aspect = Math.exp(-Math.abs(Math.log(q.aspect / m.aspect)));
        const shape = 0.46 * sim(q.shape, m.shape) + 0.43 * sim(q.contour, m.contour) + 0.11 * aspect;
        const visual = 0.42 * sim(q.visual, m.visual) + 0.54 * sim(q.tone, m.tone) + 0.04 * aspect;
        const rhythm = 0.72 * sim(q.rhythm, m.rhythm) + 0.28 * sim(q.visual, m.visual);
        score.shape = Math.max(score.shape, shape - penalty);
        score.visual = Math.max(score.visual, visual - penalty);
        score.rhythm = Math.max(score.rhythm, rhythm - penalty);
        score.all = Math.max(score.all, shape * 0.35 + visual * 0.49 + rhythm * 0.16 - penalty);
      }
      result.push(score);
    }
    return result;
  }
  function extract(image, rect, style, adjust) {
    const [left, top, rw, rh] = rect,
      src = document.createElement('canvas');
    const k = 192 / Math.max(rw, rh),
      w = (src.width = Math.max(4, Math.round(rw * k))),
      h = (src.height = Math.max(4, Math.round(rh * k)));
    const g = src.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(image, left, top, rw, rh, 0, 0, w, h);
    const data = g.getImageData(0, 0, w, h).data;
    const hist = new Int32Array(256),
      lum = new Uint8Array(w * h),
      alpha = new Uint8Array(w * h);
    let total = 0,
      border = 0,
      transparent = 0,
      n = 0;
    for (let i = 0; i < lum.length; i++) {
      const p = i * 4;
      alpha[i] = data[p + 3];
      const y = (lum[i] = Math.round(data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114));
      if (alpha[i] < 40) {
        transparent++;
        continue;
      }
      hist[y]++;
      total += y;
      if (i % w < 2 || i % w >= w - 2 || i < w * 2 || i >= w * (h - 2)) {
        border += y;
        n++;
      }
    }
    let best = -1,
      threshold = 128,
      parts = 0,
      sum = 0,
      lo = 0,
      hi = 0;
    for (let y = 0; y < 256; y++) {
      parts += hist[y];
      sum += hist[y] * y;
      let rest = lum.length - transparent - parts;
      if (!parts || !rest) continue;
      const v1 = sum / parts,
        v2 = (total - sum) / rest,
        m = parts * rest * (v2 - v1) ** 2;
      if (m > best) {
        best = m;
        threshold = (v1 + v2) / 2;
        lo = v1;
        hi = v2;
      }
    }
    // Suppress the fabric mode if highlights cover only a small portion of the crop.
    let tail = 0,
      under = 0,
      light = 255,
      dark = 0;
    while (light > 0 && (tail += hist[light]) < lum.length * 0.004) light--;
    while (dark < 255 && (under += hist[dark]) < lum.length * 0.004) dark++;
    if (hi - lo < Math.max(33, (light - dark) * 0.42)) {
      if (light - hi > lo - dark) threshold = (hi + light) * 0.5;
      else threshold = (dark + lo) * 0.5;
    }
    const useAlpha = transparent > lum.length * 0.27 && style === 'auto';
    const bright = style === 'light' || (style === 'auto' && border / (n || 1) < threshold);
    if (!useAlpha && light - dark < 5) return [];
    const cut = threshold + (bright ? 1 : -1) * adjust * Math.max(1, (hi - lo) / 115);
    const mask = new Float32Array(lum.length);
    for (let i = 0; i < lum.length; i++) {
      const a = alpha[i] / 255;
      const p = useAlpha
        ? a - 0.25 - adjust / 115
        : a > 0.14
          ? (bright ? lum[i] - cut : cut - lum[i]) / Math.max(1, hi - lo)
          : -1;
      if (p > 0) mask[i] = Math.min(1, 0.17 + p * 1.6);
    }
    // Edge-connected components are often folds or background protruding into a crop.
    // Leave them alone for tight crops, flat icons, or manual foreground selection.
    const inside = [],
      onEdge = [],
      corners = [];
    for (let i = 0; i < mask.length; i++)
      if (mask[i]) {
        let touches = false,
          corner = false;
        const queue = [i],
          patch = [];
        while (queue.length) {
          const j = queue.pop();
          if (!mask[j]) continue;
          const x = j % w,
            y = Math.floor(j / w);
          patch.push([x, y, mask[j]]);
          mask[j] = 0;
          if (!x || !y || x === w - 1 || y === h - 1) touches = true;
          if ((!x || x === w - 1) && (!y || y === h - 1)) corner = true;
          if (x && mask[j - 1]) queue.push(j - 1);
          if (x < w - 1 && mask[j + 1]) queue.push(j + 1);
          if (mask[j - w]) queue.push(j - w);
          if (mask[j + w]) queue.push(j + w);
        }
        if (patch.length > 1 || useAlpha || style !== 'auto')
          (corner ? corners : touches ? onEdge : inside).push(...patch);
      }
    if (style !== 'auto' || useAlpha || corners.length > inside.length + onEdge.length) onEdge.push(...corners);
    let pts =
      style === 'auto' && inside.length > 80 && inside.length > onEdge.length * 0.6
        ? inside
        : inside.concat(onEdge);
    if (pts.length < 9 || pts.length > lum.length * 0.95) return [];
    // Suppress far-away lint and highlights without discarding fine dotted lines.
    const extent = (j) => {
      const sorted = pts.map((p) => p[j]).sort((a, b) => a - b),
        t = Math.floor(pts.length * 0.008);
      return [sorted[t], sorted[sorted.length - 1 - t]];
    };
    const [l, r] = extent(0),
      [t, b] = extent(1);
    return pts.filter(([x, y]) => x >= l - 1 && x <= r + 1 && y >= t - 1 && y <= b + 1);
  }
  function drawSample(ctx, id, x, y, w, h, angle = 0, tinted = true) {
    const d = lib[id],
      m = d.metrics4,
      p = Math.min(w / d.w, h / d.h);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    for (const [u, v, c, , dia] of d.pts)
      stone(
        ctx,
        (u - m.mx) * p,
        (v - m.my) * p,
        Math.max(0.7, p * (dia || sizes[d.ss]) * 0.48),
        tinted ? catalogThumbColor(c) : '#f1f5ff'
      );
    ctx.restore();
  }
  return { extract, rank, drawSample };
})();

document.addEventListener('click', (event) => {
  if (event.target.closest('[data-find-pic5]')) openSearch5();
});
function openSearch5() {
  if ($('dialog.visual5')) return;
  const previous = document.activeElement,
    modal = document.createElement('dialog'),
    b = fitZone4();
  const find = (s) => modal.querySelector(s),
    many = (s) => Array.from(modal.querySelectorAll(s));
  const sampleIds = ['satin-tail', 'glasswing', 'speed', 'devil-heart'];
  const selected = current().length === 1 && !one().hidden && !one().locked ? one() : null;
  const scale = scaleUnit4(),
    unit = measureUnit;
  const control = (key, label, values, choice) =>
    '<label>' + label + '<select data-i5="' + key + '">' + options(values, choice) + '</select></label>';
  const button5 = (key, label, icon = '', cls = '') =>
    '<button type="button" class="' + cls + '" data-b5="' + key + '">' + I(icon) + label + '</button>';
  const control5 = (k) => find('[data-i5="' + k + '"]');
  const dims = ['Bredd', 'Höjd']
    .map(
      (name, i) =>
        '<label>Max ' +
        name.toLowerCase() +
        ' (' +
        unit +
        ')<input data-i5="' +
        (i ? 'h' : 'w') +
        '" inputmode="decimal" type="text" placeholder="Valfri"></label>'
    )
    .join('');
  const selectedSS = collectionFilter.testSS || '';
  modal.className = 'visual5';
  modal.setAttribute('aria-labelledby', 's5title');
  modal.innerHTML =
    '<div class="heading"><h2 id="s5title">Sök med bild</h2>' +
    button5('close', 'Stäng', 'X') +
    '</div>' +
    '<div class="s5layout"><section class="s5editor"><div class="s5upload">' +
    button5('upload', 'Välj bild', 'ImagePlus', 'primary') +
    (doc.photo ? button5('photo', 'Plaggfoto', 'Shirt', 'outline') : '') +
    '<input type="file" accept="image/png,image/webp,image/jpeg,image/avif" hidden></div>' +
    '<p>Dra in eller klistra in en bild. Bilden stannar på din enhet.</p>' +
    '<div class="s5stage"><canvas class="s5crop" tabindex="0" role="group" aria-label="Utsnitt. Dra en ruta eller använd pilarna för att flytta och plus eller minus för att ändra storlek."></canvas></div>' +
    '<div class="s5line"><b class="s5cropname">Markera motivet</b>' +
    button5('reset', 'Hela bilden', 'Expand') +
    '</div><p>Dra en ruta runt motivet. Flytta med pilarna, ändra storlek med + och −.</p>' +
    '<div class="s5mask"><canvas width="170" height="124" aria-label="Det som jämförs med biblioteket"></canvas><div>' +
    control('mode', 'Hitta', { auto: 'Automatiskt', light: 'Ljusa detaljer', dark: 'Mörka detaljer' }, 'auto') +
    '<label>Kontrast<input type="range" min="-45" max="45" value="0" data-i5="level"></label></div></div>' +
    '<div class="s5examples">' +
    ['Rosett', 'Fjäril', 'Flammor', 'Hjärta']
      .map(
        (label, i) =>
          '<button data-example5="' +
          i +
          '" title="Exempel · ' +
          label +
          '" aria-label="Prova exempel · ' +
          label +
          '"><canvas width="136" height="86"></canvas></button>'
      )
      .join('') +
    '</div>' +
    '<p class="s5error" role="alert"></p></section>' +
    '<section class="s5matches"><div class="s5filters">' +
    control(
      'sort',
      'Prioritera',
      { all: 'Helhet', shape: 'Silhuett', rhythm: 'Stenrytm', visual: 'Bildlikhet' },
      'all'
    ) +
    control('source', 'Källa', { '': 'Alla', ...catalogSourceNames }, collectionFilter.source) +
    control(
      'ss',
      'Prova SS',
      { '': 'Original', ...Object.fromEntries(Object.keys(sizes).map((s) => [s, s])) },
      selectedSS
    ) +
    dims +
    '</div>' +
    '<div class="s5opts"><input data-i5="term" type="search" aria-label="Lägg till sökord" placeholder="Lägg till sökord"><label><input data-i5="fit" type="checkbox" ' +
    (collectionFilter.fit === 'yes' ? 'checked' : '') +
    '>Ryms i ' +
    e(b.name.toLowerCase()) +
    ' · ' +
    lengthLabel(b.w) +
    ' × ' +
    lengthLabel(b.h) +
    ' ' +
    unit +
    '</label>' +
    button5('ab', 'Jämför topp 5') +
    button5('clear', 'Rensa filter') +
    '</div>' +
    '<div class="s5results"><div class="s5count" role="status">Jämför motiv…</div><div class="s5grid"></div>' +
    button5('more', 'Visa fler', 'Plus', 'outline') +
    '</div>' +
    '<div class="s5foot">' +
    (selected
      ? '<label><input type="checkbox" data-i5="useZone" checked>Prova i zonen i stället för på markeringen</label>'
      : '') +
    '<span>Välj ett motiv för att prova på plagget.</span></div></section></div>';
  document.body.append(modal);
  const editor = find('.s5crop'),
    out = find('.s5mask canvas'),
    err = find('.s5error'),
    results = find('.s5results'),
    grid = find('.s5grid');
  let image = null,
    rect = null,
    drag = null,
    ranked = null,
    ticket = 0,
    limit = 24,
    ordered = [],
    box = null,
    timer,
    textIds = [],
    visualIds = [];
  const votes = new Map();
  const compareButton = find('[data-b5=ab]');
  compareButton.hidden = true;
  function value(k) {
    return control5(k).value;
  }
  function clearCrop() {
    if (!image) return;
    rect = [0, 0, image.width, image.height];
    draw();
    refresh();
  }
  function redrawOutline(g, u, v, w, h) {
    g.save();
    g.beginPath();
    g.rect(0, 0, editor.width, editor.height);
    g.rect(u, v, w, h);
    g.fillStyle = 'rgba(10,12,28,.53)';
    g.fill('evenodd');
    const s = editor.width / (editor.clientWidth || 300);
    g.lineWidth = s * 2.7;
    g.strokeStyle = '#352670';
    g.strokeRect(u, v, w, h);
    g.lineWidth = s * 1.6;
    g.strokeStyle = 'white';
    g.strokeRect(u, v, w, h);
    for (const x of [u, u + w])
      for (const y of [v, v + h]) {
        g.beginPath();
        g.arc(x, y, 5 * s, 0, 2 * Math.PI);
        g.fillStyle = '#5940d5';
        g.fill();
        g.stroke();
      }
    g.restore();
  }
  function draw() {
    if (!image) return;
    editor.width = image.width;
    editor.height = image.height;
    const g = editor.getContext('2d');
    g.drawImage(image, 0, 0);
    redrawOutline(g, ...rect);
  }
  let run = 0;
  async function refresh() {
    if (!image) return;
    const pixels = imageSearch5.extract(image, rect, value('mode'), +value('level'));
    const g = out.getContext('2d');
    g.clearRect(0, 0, out.width, out.height);
    g.fillStyle = 'white';
    let k = (Math.min(158 / rect[2], 112 / rect[3]) * Math.max(rect[2], rect[3])) / 192;
    for (const [x, y, a] of pixels) {
      g.globalAlpha = Math.min(1, a + 0.15);
      g.fillRect(
        85 + (x - (96 * rect[2]) / Math.max(rect[2], rect[3])) * k,
        62 + (y - (96 * rect[3]) / Math.max(rect[2], rect[3])) * k,
        k + 0.4,
        k + 0.4
      );
    }
    const key = ++run;
    ranked = null;
    grid.replaceChildren();
    compareButton.hidden = true;
    find('[data-b5=more]').hidden = true;
    const report = (n, total) => {
      if (!modal.open || run !== key) return false;
      find('.s5count').textContent = 'Jämför motiv… ' + n + ' av ' + total;
      return true;
    };
    const scores = pixels.length ? await imageSearch5.rank(pixels, report) : [];
    if (!scores || !modal.open || run !== key) return;
    ranked = scores;
    limit = 24;
    paintResults();
  }
  async function load(source, sample = -1) {
    const token = ++ticket;
    err.textContent = '';
    if (sample >= 0 && !source) {
      const canvas = document.createElement('canvas');
      canvas.width = 660;
      canvas.height = 528;
      const g = canvas.getContext('2d');
      g.fillStyle = '#24345d';
      g.fillRect(0, 0, 660, 528);
      imageSearch5.drawSample(g, sampleIds[sample], 330, 248, 364, 288, 0.061, false);
      image = canvas;
      rect = [127, 84, 406, 328];
      draw();
      refresh();
      return;
    }
    if (!source || source.size > 20000000 || (source.type && !/^image\/(webp|jpeg|png|avif)$/i.test(source.type))) {
      err.textContent = 'Välj en PNG, JPG, WebP eller AVIF under 20 MB.';
      return;
    }
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    try {
      const img = await decodeImage(url);
      if (!modal.open || token !== ticket) return;
      const c = document.createElement('canvas'),
        s = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
      c.width = sample < 0 ? Math.max(1, Math.round(img.naturalWidth * s)) : 660;
      c.height = sample < 0 ? Math.max(1, Math.round(img.naturalHeight * s)) : 528;
      const g = c.getContext('2d');
      if (sample < 0) g.drawImage(img, 0, 0, c.width, c.height);
      else {
        g.drawImage(
          img,
          (751 / 1254) * img.naturalWidth,
          (161 / 1254) * img.naturalHeight,
          (140 / 1254) * img.naturalWidth,
          (112 / 1254) * img.naturalHeight,
          0,
          0,
          660,
          528
        );
        imageSearch5.drawSample(g, sampleIds[sample], 330, 248, 364, 288, 0.061, false);
      }
      image = c;
      many('[data-example5]').forEach((el, i) => el.setAttribute('aria-pressed', String(sample === i)));
      find('.s5cropname').textContent = sample < 0 ? 'Eget utsnitt' : 'Exempel från Studio';
      control5('mode').value = 'auto';
      control5('level').value = 0;
      if (sample < 0) clearCrop();
      else {
        rect = [127, 84, 406, 328];
        draw();
        refresh();
      }
    } catch {
      if (token === ticket) err.textContent = 'Kunde inte läsa bilden. Prova en annan fil.';
    } finally {
      if (typeof source !== 'string') URL.revokeObjectURL(url);
    }
  }
  function decodeImage(url) {
    let im = new Image();
    im.src = url;
    return im.decode().then(() => im);
  }
  function fit(id) {
    return checkFit4(lib[id], value('ss'), box);
  }
  function make(id, area) {
    const d = lib[id],
      m = fit(id),
      w = Math.min(box.w, area.w),
      h = Math.min(box.h, area.h);
    if (d.source !== 'studio') return catalogStroke(d, { w, h }, value('ss'), true);
    const k = Math.max(m.scale, Math.min((w - m.dia) / (m.m.w || 1), (h - m.dia) / (m.m.h || 1)));
    return base('motif', d.name, {
      key: id,
      ss: m.ss,
      w: m.dia + k * m.m.w,
      h: m.dia + k * m.m.h,
      gap: Math.max(0.5, m.m.p * k - m.dia),
      policy: 'fitted4',
    });
  }
  function paintResults(append = false) {
    if (!ranked) return;
    const width = value('w').trim(),
      height = value('h').trim(),
      fitOnly = control5('fit').checked;
    const given = [width, height].map((s) => (s ? Number(s.replace(',', '.')) * scale : Infinity));
    const invalid = given.some((v, i) => [width, height][i] && !(v >= 1 && v <= 1200));
    const maxW = Math.min(given[0], fitOnly ? b.w : Infinity),
      maxH = Math.min(given[1], fitOnly ? b.h : Infinity);
    box = { w: Math.min(b.w, maxW), h: Math.min(b.h, maxH) };
    const mode = value('sort'),
      source = value('source');
    const terms = collectionFold(value('term').trim()).split(/\s+/).filter(Boolean);
    const accepted = (id, byWord = false) => {
      const d = lib[id];
      if (source && d.source !== source) return false;
      if (
        byWord &&
        !terms.every((q) =>
          (alias4.get(q) || [q]).some((s) => (s === 'love' ? /\blove\b/.test(d.index) : d.index.includes(s)))
        )
      )
        return false;
      const m = fit(id);
      return m.minW <= maxW && m.minH <= maxH && Number.isFinite(m.scale);
    };
    const sorted = invalid
      ? []
      : ranked
          .slice()
          .sort((a, b) => b[mode] - a[mode])
          .map((item) => item.id);
    ordered = sorted.filter((id) => accepted(id, true));
    compareButton.hidden = !terms.length || !ordered.length;
    if (!compareButton.hidden) {
      textIds = catalog.filter((id) => accepted(id, true)).slice(0, 5);
      visualIds = sorted.filter((id) => accepted(id)).slice(0, 5);
    }
    if (!append) {
      grid.replaceChildren();
      results.scrollTop = 0;
      limit = 24;
    }
    const msg = find('.s5count');
    msg.textContent = invalid
      ? 'Ange mått mellan ' + unitValue4(1) + ' och ' + unitValue4(1200) + ' ' + unit + '.'
      : !ranked.length
        ? 'Inget tydligt motiv. Prova ett annat utsnitt eller ändra kontrasten.'
        : !ordered.length
          ? 'Inga träffar. Ändra sökord eller rensa filtren.'
          : ordered.length + ' träffar · mest lika först';
    for (let i = grid.childElementCount; i < Math.min(limit, ordered.length); i++) {
      const id = ordered[i],
        d = lib[id],
        m = fit(id),
        el = document.createElement('button');
      el.dataset.result5 = id;
      const source = catalogSourceNames[d.source],
        label = 'Minst ' + lengthLabel(m.minW) + ' × ' + lengthLabel(m.minH) + ' ' + unit;
      el.title = [source, d.name, d.file || d.collection, m.ss, label].join(' · ');
      el.innerHTML =
        '<canvas width="300" height="200"></canvas><b>' +
        e(d.name) +
        '</b><small>' +
        source +
        ' · ' +
        m.ss +
        ' · ' +
        d.count +
        ' st</small><small class="' +
        (m.fits ? '' : 's5large') +
        '">' +
        label +
        '</small>';
      imageSearch5.drawSample(el.firstChild.getContext('2d'), id, 150, 100, 270, 169);
      grid.append(el);
    }
    find('[data-b5=more]').hidden = ordered.length <= limit;
  }
  function compareSearch() {
    const dialog = document.createElement('dialog'),
      same = visualIds.every((id) => textIds.includes(id)) && textIds.length === visualIds.length;
    const key = JSON.stringify([textIds, visualIds, value('ss')]);
    const order = votes.get(key)?.order || (Math.random() < 0.5 ? ['text', 'image'] : ['image', 'text']);
    dialog.className = 's5ab';
    dialog.setAttribute('aria-labelledby', 's5abtitle');
    const labels = { text: 'Fritext', image: 'Bildsökning' };
    const choices = { A: 'Bara A', B: 'Bara B', both: 'Båda', none: 'Ingen' };
    dialog.innerHTML =
      '<div class="heading"><h2 id="s5abtitle">Jämför topp 5</h2>' +
      button5('close', 'Stäng', 'X') +
      '</div>' +
      '<section><h3>Vilken rad innehåller något du vill bära?</h3>' +
      '<p>Vi jämför utsnittet med sökordet ”' +
      e(value('term')) +
      '”. Båda använder dina filter. Klicka på ett motiv för en närbild.</p>' +
      order
        .map(
          (k, i) =>
            '<h4>Rad ' +
            (i ? 'B' : 'A') +
            '<span></span></h4><div class="s5grid">' +
            (k === 'text' ? textIds : visualIds)
              .map(
                (id) =>
                  '<button data-ab-id="' +
                  e(id) +
                  '"><canvas width="300" height="200"></canvas><b>' +
                  e(lib[id].name) +
                  '</b><small>' +
                  catalogSourceNames[lib[id].source] +
                  ' · ' +
                  e(fit(id).ss) +
                  '</small></button>'
              )
              .join('') +
            '</div>'
        )
        .join('') +
      '<div class="s5vote">' +
      Object.entries(choices)
        .map(([v, label]) => button5(v, label, '', 'outline'))
        .join('') +
      '</div>' +
      '<p role="status"></p><small>Svaren finns bara här tills du stänger bildsökningen. Samma par räknas en gång.</small></section>';
    document.body.append(dialog);
    for (const item of dialog.querySelectorAll('[data-ab-id]'))
      imageSearch5.drawSample(item.firstChild.getContext('2d'), item.dataset.abId, 150, 100, 268, 168);
    function reveal() {
      const answer = votes.get(key)?.answer;
      if (!answer && !same) return;
      dialog.querySelectorAll('h4 span').forEach((el, i) => (el.textContent = ' · ' + labels[order[i]]));
      for (const btn of dialog.querySelectorAll('.s5vote button'))
        btn.setAttribute('aria-pressed', String(btn.dataset.b5 === answer));
      const counts = { image: 0, text: 0 };
      for (const vote of votes.values())
        for (const [i, k] of vote.order.entries()) {
          if (vote.answer === 'both' || vote.answer === (i ? 'B' : 'A')) counts[k]++;
        }
      dialog.querySelector('[role=status]').textContent =
        (same ? 'Samma motiv i båda raderna. ' : '') +
        (votes.size
          ? 'Något du vill bära bland de första fem · Bild ' +
            counts.image +
            '/' +
            votes.size +
            ' · Fritext ' +
            counts.text +
            '/' +
            votes.size
          : '');
    }
    dialog.onkeydown = (ev) => ev.stopPropagation();
    dialog.onclick = (ev) => {
      const btn = ev.target.closest('button');
      if (!btn) return;
      if (btn.dataset.abId) {
        const row = btn.closest('.s5grid');
        row.classList.toggle('magnify5');
        for (const child of row.children) child.hidden = child !== btn && row.classList.contains('magnify5');
        return;
      }
      const answer = btn.dataset.b5;
      if (answer === 'close') return dialog.close();
      if (answer in choices) {
        votes.set(key, { answer, order });
        reveal();
      }
    };
    dialog.onclose = () => {
      dialog.remove();
      compareButton.focus();
    };
    dialog.showModal();
    reveal();
  }
  function choose(id) {
    const useZone = !selected || control5('useZone').checked;
    compare4(id, { ids: ordered, useZone, ss: value('ss'), make, close: () => modal.close() });
  }
  function cropPoint(ev) {
    const r = editor.getBoundingClientRect();
    return [
      clamp((ev.clientX - r.left) / r.width, 0, 1) * image.width,
      clamp((ev.clientY - r.top) / r.height, 0, 1) * image.height,
    ];
  }
  editor.onpointerdown = (ev) => {
    if (!image || ev.button !== 0 || drag) return;
    const [x, y] = cropPoint(ev),
      [l, t, w, h] = rect;
    const d = (15 * editor.width) / editor.clientWidth;
    const left = Math.abs(x - l) < d,
      top = Math.abs(y - t) < d;
    const resize = (left || Math.abs(x - l - w) < d) && (top || Math.abs(y - t - h) < d);
    const move = x > l && x < l + w && y > t && y < t + h && (w !== image.width || h !== image.height);
    drag = {
      id: ev.pointerId,
      start: [x, y],
      before: rect,
      kind: resize ? 'resize' : move ? 'move' : 'new',
      anchor: resize ? [left ? l + w : l, top ? t + h : t] : [x, y],
    };
    editor.setPointerCapture(ev.pointerId);
  };
  editor.onpointermove = (ev) => {
    if (!drag || drag.id !== ev.pointerId) return;
    const [x, y] = cropPoint(ev),
      [l, t, w, h] = drag.before,
      [a, b] = drag.anchor;
    if (drag.kind === 'move')
      rect = [clamp(l + x - a, 0, image.width - w), clamp(t + y - b, 0, image.height - h), w, h];
    else rect = [Math.min(a, x), Math.min(y, b), Math.abs(x - a), Math.abs(y - b)];
    draw();
  };
  editor.onpointerup = editor.onpointercancel = (ev) => {
    if (drag?.id !== ev.pointerId) return;
    if (ev.type === 'pointercancel' || Math.min(rect[2], rect[3]) < 3) rect = drag.before;
    drag = null;
    draw();
    refresh();
  };
  editor.onkeydown = (ev) => {
    if (!image) return;
    const [x, y, w, h] = rect,
      d = (ev.shiftKey ? 0.1 : 0.02) * Math.max(image.width, image.height);
    const step = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[ev.key];
    if (step) rect = [clamp(x + step[0], 0, image.width - w), clamp(y + step[1], 0, image.height - h), w, h];
    else if (['+', '=', '-'].includes(ev.key)) {
      const k = ev.key === '-' ? 1.12 : 0.9,
        u = Math.min(image.width, Math.max(4, w * k)),
        v = Math.min(image.height, Math.max(4, h * k));
      rect = [clamp(x + (w - u) / 2, 0, image.width - u), clamp(y + (h - v) / 2, 0, image.height - v), u, v];
    } else return;
    ev.preventDefault();
    draw();
    clearTimeout(timer);
    timer = setTimeout(refresh, 70);
  };
  grid.onkeydown = (ev) => {
    if (!ev.target.dataset.result5) return;
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const pos = Array.prototype.indexOf.call(grid.children, ev.target);
    const next = {
      Home: 0,
      End: grid.childElementCount - 1,
      ArrowRight: pos + 1,
      ArrowDown: pos + cols,
      ArrowLeft: pos - 1,
      ArrowUp: pos - cols,
    }[ev.key];
    if (next !== undefined) {
      ev.preventDefault();
      grid.children[next]?.focus();
    }
  };
  modal.onkeydown = (ev) => ev.stopPropagation();
  modal.oninput = (ev) => {
    if (!ev.target.dataset.i5) return;
    if (['mode', 'level'].includes(ev.target.dataset.i5)) {
      clearTimeout(timer);
      timer = setTimeout(refresh, 70);
    } else if (ev.target.dataset.i5 !== 'useZone') paintResults();
  };
  modal.onclick = (ev) => {
    const el = ev.target.closest('button');
    if (!el) return;
    const a = el.dataset.b5;
    if (el.dataset.result5) return choose(el.dataset.result5);
    if (el.dataset.example5) return load(wearAssets.jeans, +el.dataset.example5);
    if (a === 'ab') compareSearch();
    if (a === 'reset') clearCrop();
    if (a === 'close') modal.close();
    if (a === 'upload') find('input[type=file]').click();
    if (a === 'photo') load(assetMap[doc.photo]);
    if (a === 'more') {
      const n = limit;
      limit += 24;
      paintResults(true);
      grid.children[n]?.focus();
    }
    if (a === 'clear') {
      for (const k of ['source', 'ss', 'w', 'h', 'term']) control5(k).value = '';
      control5('fit').checked = false;
      paintResults();
    }
  };
  find('input[type=file]').onchange = (ev) => {
    const f = ev.target.files[0];
    ev.target.value = '';
    if (f) load(f);
  };
  modal.ondragover = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
  };
  modal.ondrop = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    load(ev.dataTransfer.files[0]);
  };
  modal.onpaste = (ev) => {
    const f = ev.clipboardData?.files?.[0];
    if (f) {
      ev.preventDefault();
      ev.stopPropagation();
      load(f);
    }
  };
  modal.onclose = () => {
    ticket++;
    run++;
    clearTimeout(timer);
    modal.remove();
    if (previous?.isConnected) previous.focus({ preventScroll: true });
  };
  many('[data-example5] canvas').forEach((c, i) =>
    imageSearch5.drawSample(c.getContext('2d'), sampleIds[i], 68, 43, 122, 70)
  );
  modal.showModal();
  load(wearAssets.jeans, 0);
}
