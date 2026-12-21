// Local detail transfer. Input, masks and the blend stay in layer-local mm.
// Exact source centres are copied outside the visible edit region. Only donor
// stones near the seam can move. A freehand boundary uses shortest-edge distance.
const fusion5 = (() => {
  const pt = (x, y, color, ss, dia) => ({
    x,
    y,
    color,
    ss,
    dia,
    d: dia || Number(doc.prod4?.holes?.[ss]?.d) || sizes[ss],
  });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const position = (p) => [p.x.toFixed(5), p.y.toFixed(5), p.color, p.ss, p.d].join('/');
  const minGap = 0.508;
  const labels = ['A', 'B', 'C'];
  function bins(side, initial = []) {
    const grid = new Map();
    const key = (x, y) => x * 1e6 + y;
    function put(p) {
      const k = key(Math.floor(p.x / side), Math.floor(p.y / side));
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(p);
    }
    for (const p of initial) put(p);
    function near(p) {
      const x = Math.floor(p.x / side),
        y = Math.floor(p.y / side),
        list = [];
      for (let i = x - 1; i <= x + 1; i++)
        for (let j = y - 1; j <= y + 1; j++) {
          const a = grid.get(key(i, j));
          if (a) for (const t of a) list.push(t);
        }
      return list;
    }
    return { put, near };
  }
  function distance(selection) {
    if (selection.path) {
      const path = selection.path;
      return (p) => {
        let inside = false,
          best = Infinity;
        for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
          const a = path[j],
            b = path[i],
            u = b.x - a.x,
            v = b.y - a.y;
          const t = clamp(((p.x - a.x) * u + (p.y - a.y) * v) / (u * u + v * v || 1), 0, 1);
          const dx = p.x - a.x - t * u,
            dy = p.y - a.y - t * v;
          best = Math.min(best, dx * dx + dy * dy);
          if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) * u) / v) inside = !inside;
        }
        return Math.sqrt(best) * (inside ? -1 : 1);
      };
    }
    const { x, y, r, s } = selection;
    return (p) => {
      let dx = Math.abs(p.x - x),
        dy = Math.abs(p.y - y);
      if ((dx * dx) / r / r + (dy * dy) / s / s <= 1) return -1;
      // Project onto the ellipse via the monotone Lagrange multiplier.
      let l = 0,
        h = r * dx + s * dy;
      for (let i = 0; i < 19; i++) {
        const m = (l + h) / 2;
        if (((r * dx) / (m + r * r)) ** 2 + ((s * dy) / (m + s * s)) ** 2 > 1) l = m;
        else h = m;
      }
      return Math.hypot((dx * h) / (h + r * r), (dy * h) / (h + s * s));
    };
  }
  // Trace exterior air only, so the rims around eye and nose cutouts remain editable.
  function silhouette(o, ps, step) {
    const scale = Math.min(5 / step, 760 / Math.max(o.w, o.h)),
      pad = 14,
      w = Math.ceil(o.w * scale) + 2 * pad,
      h = Math.ceil(o.h * scale) + 2 * pad,
      m = new Uint8Array(w * h);
    const gx = (x) => Math.round(x * scale + w / 2),
      gy = (y) => Math.round(y * scale + h / 2);
    const r = Math.max(1, Math.round(0.85 * step * scale));
    for (const p of ps) {
      const a = gx(p.x),
        b = gy(p.y);
      for (let i = -r; i <= r; i++)
        for (let j = -r; j <= r; j++)
          if (i * i + j * j <= r * r && a + i >= 0 && a + i < w) m[(b + j) * w + a + i] = 1;
    }
    const q = new Int32Array(w * h);
    let n = 1;
    m[0] = 2;
    for (let i = 0; i < n; i++) {
      const k = q[i];
      for (const t of [k - 1, k + 1, k - w, k + w])
        if (m[t] === 0) {
          m[t] = 2;
          q[n++] = t;
        }
    }
    const outside = (p) => m[gy(p.y) * w + gx(p.x)] === 2;
    const offsets = Array.from({ length: 24 }, (_, j) => {
      const a = (Math.PI * j) / 12,
        len = (r + 1.55) / scale;
      return [len * Math.cos(a), len * Math.sin(a)];
    });
    const edge = new Set(ps.filter((p) => offsets.some(([x, y]) => outside({ x: p.x + x, y: p.y + y }))));
    return { edge, outside };
  }
  function proposals(o) {
    const raw = geometry(o);
    if (raw.problem4) throw Error(raw.problem4);
    if (!raw.length || raw.length > 18000)
      throw Error('Välj ett lager med 1–18 000 stenar för att granska en detalj.');
    const src = raw.map(([x, y, c, s, d]) => pt(x, y, stoneColor(o, c), s || o.ss, d));
    const step = Math.max(sizes[o.ss] + minGap, Math.min(sizes[o.ss] * 1.8, sizes[o.ss] + o.gap));
    const variants = [],
      spatial = bins(step * 2.35, src);
    function add(name, ps) {
      if (variants.length >= 3 || ps.length < 2 || ps.length > 22000) return;
      // Suppress near-identical alternatives including reordered copies.
      for (const v of variants) {
        if (Math.min(ps.length, v.ps.length) < Math.max(ps.length, v.ps.length) * 0.92) continue;
        if (ps.filter((p) => v.index.near(p).some((t) => dist(t, p) < step * 0.22)).length > ps.length * 0.9)
          return;
      }
      variants.push({ name, ps, index: bins(step * 1.6, ps), ...silhouette(o, ps, step) });
    }
    add('Original', src);
    if (!variants.length) throw Error('Välj ett motiv med minst två stenar.');
    if (['shape', 'image'].includes(o.type)) {
      const canFill = (o.w * o.h) / (step * step) < 22000;
      for (const [fill, name] of [
        ['outline', 'Kontur'],
        ['hex', 'Bikaka'],
        ['double', 'Dubbel linje'],
        ['solid', 'Raka rader'],
      ]) {
        if (variants.length >= 3) break;
        if (!canFill && (fill === 'hex' || fill === 'solid')) continue;
        const copy = { ...o, id: 'fusion' + o.id, edits: [], moves: null, fill, gap: step - sizes[o.ss] };
        const rows = geometry(copy);
        if (!rows.problem4)
          add(
            name,
            rows.map(([x, y, c]) => pt(x, y, stoneColor(o, c), o.ss))
          );
      }
    }
    if (variants.length < 3) {
      const edge = variants[0].edge;
      add(
        'Ytterlinje',
        src.filter((p) => edge.has(p))
      );
      // Reinforce the inner rim with a second row. Candidate positions are
      // anchored to a neighbouring source stone and inherit that stone's material.
      const maxD = src.reduce((a, p) => Math.max(a, p.d), 0);
      const keep = bins(maxD + minGap, src),
        enriched = src.slice(),
        width = step * 1.07;
      for (const p of src) {
        const neighbors = spatial.near(p).filter((t) => t !== p && dist(t, p) < 2.05 * step);
        if (!neighbors.length) continue;
        const dir = neighbors.reduce((v, t) => [v[0] + t.x - p.x, v[1] + t.y - p.y], [0, 0]);
        let angle = Math.atan2(dir[1], dir[0]);
        if (Math.hypot(...dir) < step * 0.45) {
          const n = neighbors[0];
          angle = Math.atan2(n.y - p.y, n.x - p.x) + Math.PI / 2;
          if (Math.cos(angle) * p.x + Math.sin(angle) * p.y > 0) angle += Math.PI;
        }
        for (const delta of [0, 0.5, -0.5, 1.05, -1.05]) {
          const t = { ...p, x: p.x + width * Math.cos(angle + delta), y: p.y + width * Math.sin(angle + delta) };
          if (Math.abs(t.x) > (o.w - t.d) / 2 || Math.abs(t.y) > (o.h - t.d) / 2 || variants[0].outside(t))
            continue;
          if (keep.near(t).some((q) => dist(t, q) < (q.d + t.d) / 2 + minGap)) continue;
          keep.put(t);
          enriched.push(t);
          break;
        }
      }
      add('Förstärkt', enriched);
      if (variants.length < 3) {
        // Leave isolated details and corners intact. Thin interior runs only.
        const kept = [],
          sparse = bins(step * 1.56);
        for (const p of [...edge, ...src.filter((t) => !edge.has(t))]) {
          if (!edge.has(p) && sparse.near(p).some((q) => dist(p, q) < step * 1.45)) continue;
          sparse.put(p);
          kept.push(p);
        }
        add('Luftigare', kept);
      }
    }
    // A sparse, single-line motif sometimes has no closed inner rim. Offer a
    // second, staggered row along its longest local neighbour direction.
    if (variants.length < 2) {
      const ps = src.slice(),
        grid = bins(src.reduce((d, p) => Math.max(d, p.d), 0) + minGap, src);
      for (const p of src) {
        const t = spatial
          .near(p)
          .filter((q) => q !== p)
          .sort((a, b) => dist(a, p) - dist(b, p))[0];
        if (!t || dist(t, p) > step * 2.7) continue;
        for (const dir of [1, -1]) {
          const span = Math.max(step, p.d + minGap),
            a = Math.atan2(t.y - p.y, t.x - p.x) + (dir * Math.PI) / 3;
          const q = { ...p, x: p.x + span * Math.cos(a), y: p.y + span * Math.sin(a) };
          if (
            Math.abs(q.x) > (o.w - q.d) / 2 ||
            Math.abs(q.y) > (o.h - q.d) / 2 ||
            grid.near(q).some((v) => dist(v, q) < (q.d + v.d) / 2 + minGap)
          )
            continue;
          grid.put(q);
          ps.push(q);
          break;
        }
      }
      add('Parallell', ps);
    }
    if (variants.length < 2)
      throw Error(
        'Ingen tydligt annan variant ryms. Prova en bredd på ' +
          Math.ceil(o.w * 1.25) +
          ' mm eller ett annat motiv.'
      );
    return { variants, step };
  }
  function combine(a, b, region, band, lock, step, avoid = []) {
    const signed = distance(region),
      frozen = [],
      rim = [],
      sources = [],
      target = [];
    const aKeys = new Set(a.ps.map(position));
    const locked = lock ? a.edge : new Set();
    for (const p of a.ps) {
      const r = signed(p);
      if (locked.has(p) || r > band) frozen.push(p);
      else if (r > 0) rim.push({ p, r });
    }
    for (const p of b.ps) {
      const r = signed(p);
      if (r > band || (lock && a.outside(p))) continue;
      if (r > 0) {
        // Feather the shoulder into original stone positions by physical distance.
        const outer = a.index.near(p).reduce((t, q) => (dist(q, p) < (t ? dist(t, p) : step * 1.12) ? q : t), null);
        if (!outer || r > band * 0.76) continue;
        const f = r / band;
        sources.push({ p: { ...p, x: p.x + (outer.x - p.x) * f, y: p.y + (outer.y - p.y) * f }, r });
      } else target.push(p);
    }
    const out = frozen.slice(),
      max = Math.max(...[a.ps, b.ps, avoid].map((list) => list.reduce((d, p) => Math.max(d, p.d), 0)));
    const grid = bins(max + minGap, [...out, ...avoid]),
      blocked = [],
      matched = new Set();
    let scale = 1,
      retained = 0;
    function tryPlace(p, donor) {
      let conflict = null,
        overlap = 0;
      for (const q of grid.near(p)) {
        const d = dist(q, p),
          need = (q.d + p.d) / 2 + minGap;
        if (d < need - 1e-7 && need - d > overlap) {
          conflict = q;
          overlap = need - d;
        }
      }
      if (!conflict) {
        grid.put(p);
        out.push(p);
        return true;
      }
      if (!donor) return false;
      if (dist(conflict, p) < 0.15 * step && locked.has(conflict) && !matched.has(conflict)) {
        matched.add(conflict);
        return true;
      }
      // A local clearance search is bounded by the marked halo and never moves a locked stone.
      for (const f of [0.12, 0.24, 0.36])
        for (let i = 0; i < 12; i++) {
          const angle = Math.atan2(p.y - conflict.y, p.x - conflict.x) + (i * Math.PI) / 6;
          const q = { ...p, x: p.x + step * f * Math.cos(angle), y: p.y + step * f * Math.sin(angle) };
          if (signed(q) > band || (lock && a.outside(q))) continue;
          if (tryPlace(q, false)) return true;
        }
      blocked.push(p);
      // Width estimate is only meaningful for non-coincident centres.
      const d = dist(p, conflict);
      if (d > 0.15 * step) scale = Math.max(scale, (d + overlap) / d);
      return false;
    }
    for (const p of target) if (tryPlace(p, true)) retained++;
    for (const { p } of sources.sort((a, b) => a.r - b.r)) if (signed(p) <= band) tryPlace(p, false);
    for (const { p } of rim.sort((a, b) => b.r - a.r)) tryPlace(p, false);
    const oldKeys = new Set(out.map(position)),
      missing = a.ps.filter((p) => !oldKeys.has(position(p))),
      added = out.filter((p) => !aKeys.has(position(p)));
    const stats = cutClearance4(out);
    const preserved = [...a.edge].filter((p) => oldKeys.has(position(p))).length;
    return { out, frozen, added, missing, blocked, stats, scale, retained, total: target.length, preserved };
  }

  // Original test illustration. A visible nose cutout makes a useful first edit.
  async function fox() {
    const url =
      'data:image/svg+xml;base64,' +
      btoa(
        '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="780" viewBox="0 0 180 156"><path fill-rule="evenodd" d="M90 154 Q80 154 66 137 Q54 120 3 98 Q10 88 16 84 L7 81 L17 68 Q6 27 9 2 Q40 8 61 29 Q90 19 119 29 Q140 8 171 2 Q174 27 163 68 L173 81 L164 84 Q170 88 177 98 Q126 120 114 137 Q100 154 90 154 Z M51 37 Q36 19 18 14 Q18 34 25 57 Z M129 37 Q144 19 162 14 Q162 34 155 57 Z M15 96 Q55 114 70 132 Q90 157 110 132 Q125 114 165 96 Q138 65 108 88 Q98 99 90 88 Q82 99 72 88 Q42 65 15 96 Z M34 58 Q56 50 71 74 Q48 79 34 58 Z M146 58 Q124 50 109 74 Q132 79 146 58 Z M90 36 L99 49 L90 64 L81 49 Z"/><path d="M90 129 C79 122 70 114 70 106 Q71 98 90 100 Q109 98 110 106 C110 114 101 122 90 129 Z"/></svg>'
      );
    const img = await decode(url),
      id = uid();
    maskImages[id] = img;
    return { o: base('image', 'Fjällräv', { ss: 'SS6', image: id, w: 148, h: 129, gap: 0.68, fill: 'hex' }), url };
  }
  function chooseRegion(o, example, a, step) {
    if (example) return { x: 0, y: o.h * 0.236, r: o.w * 0.145, s: o.h * 0.167 };
    const rx = Math.max(step * 2.7, o.w * 0.205),
      ry = Math.max(step * 2.7, o.h * 0.205);
    const focus = a.ps.filter((p) => !a.edge.has(p));
    const closest = (focus.length ? focus : a.ps).reduce((p, q) =>
      Math.hypot(p.x, p.y) < Math.hypot(q.x, q.y) ? p : q
    );
    return {
      x: Math.abs(closest.x) < rx * 0.45 ? 0 : closest.x,
      y: Math.abs(closest.y) < ry * 0.45 ? 0 : closest.y,
      r: rx,
      s: ry,
    };
  }
  function boundsOf(path) {
    const xs = path.map((t) => t.x),
      ys = path.map((t) => t.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    return {
      x: (x0 + x1) / 2,
      y: (y0 + y1) / 2,
      r: Math.max(0.5, (x1 - x0) / 2),
      s: Math.max(0.5, (y1 - y0) / 2),
      path,
    };
  }
  const move = (r, x, y) => ({ ...r, x, y, path: r.path?.map((p) => ({ x: p.x + x - r.x, y: p.y + y - r.y })) });
  const scaleSelection = (r, f) => ({
    ...r,
    r: r.r * f,
    s: r.s * f,
    path: r.path?.map((p) => ({ x: r.x + (p.x - r.x) * f, y: r.y + (p.y - r.y) * f })),
  });
  function transferred(o, out) {
    const orig = structuredClone(o);
    Object.assign(orig, { x: 0, y: 0, a: 0, flip: false });
    delete orig.link4;
    delete orig.tiles4;
    const pts = out.map((p) => [p.x / o.w, p.y / o.h, p.color, p.ss, p.dia]);
    return base('stroke', o.name + ' · detalj', {
      id: o.id,
      x: o.x,
      y: o.y,
      a: o.a,
      flip: o.flip,
      zone: o.zone,
      group: o.group,
      attach: o.attach,
      color: o.color,
      ss: o.ss,
      gap: o.gap,
      exact4: true,
      w: o.w,
      h: o.h,
      pts,
      sources: { items: [orig], x: 0, y: 0, w: o.w, h: o.h },
    });
  }
  function open() {
    const items = visible()
      .filter((t) => !t.locked)
      .slice()
      .reverse();
    const chosen = one(),
      initial = items.indexOf(chosen);
    const menu = items
      .map(
        (o, i) =>
          '<option value="' + i + '">' + e(o.name) + ' · ' + lengthLabel(o.w) + ' ' + measureUnit + '</option>'
      )
      .join('');
    dialog(
      'Byt detalj',
      '<div class="fu5">' +
        '<div class="fu5top"><label>Motiv<select id="fuLayer"><option value="-1">Fjällräv · prova med nosen</option>' +
        menu +
        '</select></label><span id="fuDim"></span>' +
        '<div class="seg" role="group" aria-label="Visa resultat"><button data-fview="before">Före</button><button data-fview="after">Efter</button><button data-fview="diff">Skillnad</button></div></div>' +
        '<div class="fu5body"><div class="fu5work">' +
        '<div class="fu5viewer"><canvas id="fuCanvas" tabindex="0" aria-label="Markera en detalj med musen. Använd pilarna för att flytta och plus eller minus för att ändra storlek."></canvas>' +
        '<div class="fu5overlay"><div class="seg" role="group" aria-label="Markera område"><button data-fpick="ellipse">' +
        I('Circle') +
        'Ellips</button><button data-fpick="lasso">' +
        I('Lasso') +
        'Lasso</button></div>' +
        '<button id="fuZoom">' +
        I('Focus') +
        'Närbild</button></div><div id="fuLegend"></div></div>' +
        '<div class="fu5scores"></div></div>' +
        '<div class="fu5edit">' +
        '<div class="fu5base"><label>Form att utgå från<select id="fuBase"></select></label><label class="fu5lock"><input id="fuLock" type="checkbox" checked>Lås ytterkonturen</label></div>' +
        '<div class="fu5cards"><h3>Hämta detalj från</h3><div id="fuOptions"></div></div>' +
        '<label class="fu5band">Övergång <output id="fuMM"></output><input type="range" id="fuHalo" step=".1" min="0" max="10"></label>' +
        '<p id="fuFeedback" role="status"></p></div></div>' +
        '<div class="fu5end"><div id="fuDiff"></div><button data-act="close" class="outline">Avbryt</button><button id="fuApply" class="primary" disabled>' +
        I('Check') +
        'Använd detalj</button></div></div>',
      'fusion5'
    );
    const root = $('.fu5'),
      find = (q) => root.querySelector(q),
      el = (k) => find('#fu' + k),
      canvas = el('Canvas'),
      opts = el('Options');
    let o,
      step,
      variants,
      region,
      result,
      example,
      drag,
      sampleImage,
      observer,
      attendees = [];
    let from = 0,
      to = 1,
      band = 0,
      previewMode = 'after',
      pick = 'ellipse',
      close = false,
      scale = 1,
      cx = 0,
      cy = 0,
      delay = 0,
      loadId = 0;
    let before = null,
      after = null;
    el('Layer').value = String(initial);
    function view() {
      for (const t of root.querySelectorAll('[data-fview],[data-fpick]')) {
        const yes = t.dataset.fview === previewMode || t.dataset.fpick === pick;
        t.setAttribute('aria-pressed', String(yes));
        t.classList.toggle('active', yes);
      }
      el('Zoom').innerHTML = I(close ? 'Maximize2' : 'Focus') + (close ? 'Hela motivet' : 'Närbild');
      el('Zoom').setAttribute('aria-pressed', String(close));
    }
    function draw() {
      if (!root.isConnected || !result) return;
      const c = canvas.getContext('2d'),
        size = canvas.getBoundingClientRect();
      const w = size.width,
        h = size.height,
        dpr = Math.min(devicePixelRatio || 1, 2);
      if (w < 1 || h < 1) return;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      if (!drag || !close) {
        scale = close
          ? Math.min(
              (w - 32) / (2 * region.r + step * 4 + 2 * band),
              (h - 96) / (2 * region.s + step * 4 + 2 * band)
            )
          : Math.min((w - 36) / o.w, (h - 100) / o.h);
        scale = Math.max(0.001, scale);
        cx = w / 2 - (close ? region.x * scale : 0);
        cy = h / 2 + 9 - (close ? region.y * scale : 0);
      }
      c.save();
      c.translate(cx, cy);
      c.scale(scale, scale);
      const highlight = previewMode === 'diff';
      const drawDot = (p, col, flat = false) => stone(c, p.x, p.y, p.d * 0.462, col, flat);
      if (highlight) {
        for (const p of result.out) drawDot(p, '#80859e', true);
        for (const p of result.missing) {
          c.strokeStyle = '#ff9fb6';
          c.lineWidth = 1.5 / scale;
          c.beginPath();
          c.arc(p.x, p.y, p.d * 0.49, 0, Math.PI * 2);
          c.stroke();
        }
        for (const p of result.added) drawDot(p, '#63efd9', true);
      } else for (const p of previewMode === 'before' ? before.ps : result.out) drawDot(p, p.color);
      if (region.path) {
        c.beginPath();
        for (const p of region.path) c.lineTo(p.x, p.y);
        c.closePath();
      } else {
        c.beginPath();
        c.ellipse(region.x, region.y, region.r, region.s, 0, 0, Math.PI * 2);
      }
      c.lineJoin = 'round';
      if (band) {
        c.lineWidth = 2 * band;
        c.strokeStyle = '#b8a7ff38';
        c.stroke();
      }
      c.lineWidth = 1.7 / scale;
      c.strokeStyle = '#bcb0ff';
      c.setLineDash([5 / scale, 4 / scale]);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = '#987fff10';
      c.fill();
      if (!region.path) {
        for (const [x, y] of [
          [region.r, 0],
          [0, region.s],
          [-region.r, 0],
          [0, -region.s],
        ]) {
          c.beginPath();
          c.arc(region.x + x, region.y + y, 4.2 / scale, 0, Math.PI * 2);
          c.fillStyle = '#fff';
          c.fill();
          c.strokeStyle = '#7955e7';
          c.stroke();
        }
      }
      c.restore();
      el('Legend').textContent = highlight
        ? 'Turkos · nya     Rosa · borttagna'
        : previewMode === 'before'
          ? 'Grundform ' + labels[from] + ' · före byte'
          : pick === 'lasso' && !region.path
            ? 'Ringa in detaljen med ett drag'
            : 'Dra i markeringen för att flytta den';
    }
    function drawOffers() {
      const z = Math.min(140 / (2 * region.r + 2 * step), 109 / (2 * region.s + 2 * step));
      for (const b of opts.querySelectorAll('[data-fvariant]')) {
        const i = +b.dataset.fvariant,
          c = b.querySelector('canvas'),
          g = c.getContext('2d');
        const candidate = variants[i];
        g.clearRect(0, 0, 155, 122);
        g.save();
        g.translate(77.5, 61);
        for (const p of candidate.ps) {
          const x = (p.x - region.x) * z,
            y = (p.y - region.y) * z;
          if (Math.abs(x) < 100 && Math.abs(y) < 96) stone(g, x, y, p.d * 0.46 * z, p.color);
        }
        g.restore();
        b.classList.toggle('active', i === to);
        b.setAttribute('aria-pressed', String(i === to));
        b.disabled = i === from;
        b.querySelector('small').textContent = i === from ? 'Grundform' : variants[i].name;
      }
    }
    function score(title, value, sub) {
      return '<div title="' + e(sub) + '"><small>' + title + '</small><b>' + value + '</b></div>';
    }
    function review() {
      if (!variants) return;
      before = variants[from];
      after = variants[to];
      const lock = el('Lock').checked;
      result = combine(before, after, region, band, lock, step, attendees);
      const { out, missing, added, stats, preserved, blocked, retained, total } = result;
      const active = !!(missing.length || added.length),
        fit = total > 0 && retained > 0;
      const normal = from === 0;
      const gaps = stats.conflicts
        ? stats.conflicts + ' krockar'
        : Number.isFinite(stats.minGap)
          ? decimal4(Number(stats.minGap.toFixed(3))) + ' mm'
          : '–';
      find('.fu5scores').innerHTML =
        score('Minsta mellanrum', gaps, 'Mellan hålkanterna i lagret') +
        score(
          'Kontur kvar',
          preserved + ' / ' + before.edge.size,
          'Stenar på grundformens ytterkontur på samma plats'
        ) +
        score(
          'Detalj som ryms',
          retained + ' / ' + total,
          'Antal stenar i den markerade detaljen som fick plats eller matchade konturen'
        );
      const info = [];
      if (normal && !added.length && active) info.push('Här tas bara stenar bort. Välj Skillnad för att se vilka.');
      if (!normal) info.push('Byter hela grundformen till ' + labels[from] + ' innan detaljen läggs till.');
      if (stats.conflicts) info.push('Grundformen har krockar. Välj en annan form eller ändra storleken.');
      if (blocked.length || !fit || !active) {
        const smaller = Object.keys(sizes)
          .filter((k) => sizes[k] < sizes[o.ss])
          .at(-1);
        if (!total)
          info.push(
            'Ingen detalj inom markeringen. Flytta den, välj en annan variant eller prova ' +
              (smaller || Math.ceil(o.w * 1.18) + ' mm bredd') +
              '.'
          );
        else if (!active)
          info.push(
            lock
              ? 'Konturen är låst. Prova att låsa upp den, flytta markeringen eller välja en annan variant.'
              : 'Samma stenar här. Flytta markeringen eller välj en annan variant.'
          );
        if (blocked.length) {
          const aim = Math.ceil(o.w * Math.max(1.09, result.scale));
          info.push(
            blocked.length +
              ' kunde inte placeras. Prova ' +
              (aim <= 1200
                ? 'ca ' + aim + ' mm bredd' + (smaller ? ' eller ' + smaller : '')
                : smaller || 'en större markering') +
              '.'
          );
        }
      }
      if (!info.length)
        info.push('Granska läsbarheten i närbild. Den ljuslila kanten visar var övergången räknas om.');
      if (o.link4 || o.tiles4) info.push('Lagret frigörs från sina länkar.');
      el('Feedback').textContent = info.join(' ');
      el('Diff').innerHTML =
        '<b>' +
        before.ps.length +
        ' → ' +
        out.length +
        ' stenar</b><small>' +
        added.length +
        ' nya · ' +
        missing.length +
        ' borttagna · ' +
        result.frozen.length +
        ' skyddade</small>';
      el('Apply').disabled = !fit || !active || stats.conflicts > 0;
      el('MM').textContent = decimal4(band) + ' mm';
      drawOffers();
      draw();
    }
    function request() {
      if (!delay)
        delay = requestAnimationFrame(() => {
          delay = 0;
          review();
        });
    }

    function changeRegion(r) {
      region = move(r, clamp(r.x, -o.w / 2, o.w / 2), clamp(r.y, -o.h / 2, o.h / 2));
      request();
    }
    async function load() {
      const token = ++loadId;
      cancelAnimationFrame(delay);
      delay = 0;
      result = variants = drag = null;
      example = +el('Layer').value < 0;
      el('Apply').disabled = true;
      opts.innerHTML = '';
      el('Base').innerHTML = '';
      el('Diff').textContent = '';
      el('Dim').textContent = '';
      el('Legend').textContent = 'Tar fram förslag…';
      el('Feedback').textContent = '';
      find('.fu5scores').innerHTML = '';
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      try {
        if (example) {
          const foxImage = await (sampleImage ??= fox());
          if (!root.isConnected || loadId !== token) return;
          o = foxImage.o;
        } else o = items[+el('Layer').value];
        el('Dim').textContent = lengthLabel(o.w) + ' × ' + lengthLabel(o.h) + ' ' + measureUnit + ' · ' + o.ss;
        const proposed = proposals(o);
        attendees = [];
        if (!example)
          for (const t of visible()) {
            if (t.id === o.id) continue;
            const other = points(t);
            for (const p of other) {
              const [x, y] = local(o, p.x, p.y);
              if (Math.abs(x) < o.w / 2 + 30 && Math.abs(y) < o.h / 2 + 30)
                attendees.push(pt(x, y, p.color, p.ss, p.exact ? p.d : null));
            }
          }
        variants = proposed.variants;
        step = proposed.step;
        from = 0;
        to = 1;
        previewMode = 'after';
        pick = 'ellipse';
        close = false;
        band = Number((step * 0.75).toFixed(1));
        el('Halo').max = Math.ceil(step * 3);
        el('Halo').value = band;
        el('Lock').checked = true;
        el('Base').innerHTML = variants
          .map(
            (v, i) =>
              '<option value="' + i + '">' + labels[i] + ' · ' + v.name + ' · ' + v.ps.length + ' stenar</option>'
          )
          .join('');
        opts.innerHTML = variants
          .map(
            (v, i) =>
              '<button data-fvariant="' +
              i +
              '" title="' +
              v.name +
              '"><canvas aria-hidden="true" width="155" height="122"></canvas><b>' +
              labels[i] +
              '</b><small></small></button>'
          )
          .join('');
        el('Apply').innerHTML = I(example ? 'Plus' : 'Check') + (example ? 'Lägg till räv' : 'Använd detalj');
        region = chooseRegion(o, example, variants[0], step);
        view();
        review();
        // Start with a visible, valid alternative where possible.
        if (variants.length === 3 && (el('Apply').disabled || after.name === 'Ytterlinje')) {
          to = 2;
          review();
          if (el('Apply').disabled) {
            to = 1;
            review();
          }
        }
        // Hollow or narrow motifs often have no editable centre. Jump to the
        // closest changed stone that can be used without unlocking the outline.
        if (el('Apply').disabled && !result.stats.conflicts) {
          const first = region,
            base = variants[0];
          const cost = (p) => Math.hypot(p.x, p.y);
          outer: for (let i = 1; i < variants.length; i++) {
            const changes = variants[i].ps.filter(
              (p) => !base.outside(p) && !base.index.near(p).some((q) => dist(p, q) < 0.2 * step)
            );
            changes.sort((a, b) => cost(a) - cost(b));
            for (const p of [changes.at(0), changes.at(Math.floor(changes.length / 2))]) {
              if (!p) continue;
              const trial = move(first, p.x, p.y);
              const a = combine(base, variants[i], trial, band, true, step, attendees);
              if (!a.stats.conflicts && a.retained && (a.added.length || a.missing.length)) {
                region = trial;
                to = i;
                review();
                break outer;
              }
            }
          }
        }
      } catch (err) {
        variants = result = null;
        el('Legend').textContent = 'Välj ett annat motiv';
        el('MM').textContent = '';
        view();
        el('Feedback').textContent = err.message;
        el('Apply').disabled = true;
      }
    }
    el('Layer').onchange = load;
    el('Base').onchange = () => {
      if (!variants) return;
      const old = from;
      from = +el('Base').value;
      if (to === from) to = old;
      review();
    };
    el('Lock').onchange = review;
    el('Halo').oninput = () => {
      band = +el('Halo').value;
      request();
    };
    root.onclick = (ev) => {
      const t = ev.target.closest('button');
      if (!t || !variants) return;
      if (t.dataset.fview) {
        previewMode = t.dataset.fview;
        view();
        draw();
      }
      if (t.dataset.fpick) {
        pick = t.dataset.fpick;
        if (pick === 'ellipse' && region.path) changeRegion({ ...region, path: null });
        view();
        draw();
      }
      if (t.dataset.fvariant) {
        to = +t.dataset.fvariant;
        if (previewMode === 'before') previewMode = 'after';
        view();
        review();
      }
      if (t === el('Zoom')) {
        close = !close;
        view();
        draw();
      }
    };
    const pointer = (ev) => {
      const area = canvas.getBoundingClientRect();
      return { x: (ev.clientX - area.left - cx) / scale, y: (ev.clientY - area.top - cy) / scale };
    };
    canvas.onpointerdown = (ev) => {
      if (!variants || drag || ev.button !== 0) return;
      const p = pointer(ev),
        r = region;
      const d = distance(r)(p),
        overX = !r.path && Math.abs(Math.abs(p.x - r.x) - r.r) * scale < 11 && Math.abs(p.y - r.y) * scale < 11;
      const overY = !r.path && Math.abs(Math.abs(p.y - r.y) - r.s) * scale < 11 && Math.abs(p.x - r.x) * scale < 11;
      const action =
        pick === 'lasso' && !r.path
          ? 'lasso'
          : overX
            ? 'rx'
            : overY
              ? 'ry'
              : d <= 0 && !ev.shiftKey
                ? 'move'
                : pick;
      drag = { r, p, action, id: ev.pointerId, path: [p] };
      canvas.setPointerCapture(ev.pointerId);
    };
    canvas.onpointermove = (ev) => {
      if (!drag || drag.id !== ev.pointerId) return;
      const { r, p, action, path } = drag,
        q = pointer(ev),
        dx = q.x - p.x,
        dy = q.y - p.y;
      const min = step * 0.4;
      if (action === 'move') changeRegion(move(r, r.x + dx, r.y + dy));
      else if (action === 'rx') changeRegion({ ...r, r: Math.max(min, Math.abs(q.x - r.x)) });
      else if (action === 'ry') changeRegion({ ...r, s: Math.max(min, Math.abs(q.y - r.y)) });
      else if (action === 'lasso') {
        if (dist(q, path.at(-1)) * scale < 2.5) return;
        path.push(q);
        if (path.length > 260) path.splice(0, path.length, ...path.filter((_, i) => !(i % 2)));
        changeRegion(boundsOf(path.slice()));
      } else
        changeRegion({
          x: p.x + dx / 2,
          y: p.y + dy / 2,
          r: Math.max(min, Math.abs(dx / 2)),
          s: Math.max(min, Math.abs(dy / 2)),
        });
    };
    canvas.onpointercancel = () => {
      if (drag) {
        region = drag.r;
        drag = null;
        request();
      }
    };
    canvas.onpointerup = (ev) => {
      if (!drag || drag.id !== ev.pointerId) return;
      const p = pointer(ev);
      if ((drag.action === 'lasso' && drag.path.length < 3) || (drag.r === region && drag.action === 'ellipse'))
        changeRegion(move(drag.r, p.x, p.y));
      drag = null;
      request();
    };
    canvas.onkeydown = (ev) => {
      if (!variants) return;
      const n = step * (ev.shiftKey ? 2 : 0.5);
      const shift = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[ev.key];
      if (shift) changeRegion(move(region, region.x + shift[0], region.y + shift[1]));
      else if (['+', '=', '-'].includes(ev.key)) {
        const factor = ev.key === '-' ? 0.87 : 1 / 0.87;
        if (
          Math.max(region.r, region.s) * factor < Math.max(o.w, o.h) * 2 &&
          Math.min(region.r, region.s) * factor > step * 0.25
        )
          changeRegion(scaleSelection(region, factor));
      } else return;
      ev.preventDefault();
    };
    let saved = false;
    el('Apply').onclick = async () => {
      if (!variants || !result) return;
      if (delay) {
        cancelAnimationFrame(delay);
        delay = 0;
        review();
      }
      if (el('Apply').disabled) return;
      const final = transferred(o, result.out);
      if (example) {
        const sample = await sampleImage;
        if (!root.isConnected || o !== sample.o) return;
        saved = true;
        assetMap[o.image] = sample.url;
        $dialog.close();
        // Use vacant design placement, never obscure the existing garment.
        mode = 'design';
        panel = '';
        insert(final);
        fitAll();
        paint();
      } else if (doc.objects.includes(o)) {
        $dialog.close();
        change(() => {
          doc.objects[doc.objects.indexOf(o)] = final;
          sel = [final.id];
          tool = 'select';
          panel = '';
          if (mode === 'preview') mode = 'design';
        });
      }
      toast('Detaljen är inlagd. Ångra eller återställ originalet i Egenskaper.');
    };
    const onClose = () => {
      if ($dialog.open && root.isConnected) return;
      $dialog.removeEventListener('close', onClose);
      cancelAnimationFrame(delay);
      observer.disconnect();
      if (sampleImage && !saved)
        sampleImage.then(
          (s) => delete maskImages[s.o.image],
          () => {}
        );
    };
    $dialog.addEventListener('close', onClose);
    observer = new ResizeObserver(draw);
    observer.observe(canvas);
    load();
  }
  return { open, proposals, combine, distance, transferred };
})();
window.openFusion5 = fusion5.open;
