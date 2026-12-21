// Coordinates are in millimetres. Paths remain independent from their stone samples.
const drawNames = {
  pen: 'Frihand',
  line: 'Rak linje',
  arc: 'Båge',
  oval: 'Ellips',
  scatter: 'Strössel',
  dot: 'En sten',
  seam: 'Följ söm',
  eraser: 'Sudda',
};
function drawingPanel() {
  const k = brush.kind,
    erase = k === 'eraser',
    free = k === 'pen',
    dots = k === 'dot',
    seam = k === 'seam';
  let tip = {
    eraser: brush.selected
      ? sel.length
        ? sel.length + ' markerade lager. Låsta lager skyddas.'
        : 'Markera ett lager eller välj Alla lager.'
      : 'Rosa ringar visar vad som suddas. Låsta lager skyddas.',
    dot: 'Klicka för att sätta stenar i samma lager. Vid krock visas närmaste fria förslag.',
    oval: 'Dra mellan två hörn. Håll Skift för en cirkel.',
    arc: 'Dra från start till slut. Finjustera höjden under Egenskaper.',
    pen: 'Rita och håll kvar för en jämn linje, båge eller cirkel. Fortsätt rita för att behålla frihanden.',
    line: 'Dra ut en rad. Skift låser vinkeln i steg om 15°.',
    scatter: 'Dra över ytan för att strö ut stenar.',
  }[k];
  return (
    '<div class="scroll pad drawing">' +
    button('new5:command', 'Command', 'Beskriv en söm', undefined, 'outline full') +
    '<div class="drawTools">' +
    Object.entries(drawNames)
      .map(([v, t], i) =>
        pill(
          'brush:' + v,
          t,
          k === v,
          ['PenTool', 'Minus', 'Spline', 'Circle', 'Dices', 'CircleDot', 'Spline', 'Eraser'][i]
        )
      )
      .join('') +
    '</div>' +
    (seam ? seamPanel4() : '<p>' + tip + '</p>') +
    (erase
      ? '<div class="seg stretch">' +
        pill('scopeErase:all', 'Alla lager', !brush.selected) +
        pill('scopeErase:sel', 'Markerat', brush.selected) +
        '</div>'
      : '') +
    (erase || k === 'scatter' ? range('radius', 'Penselradie', brush.radius, 1, 24, 0.5, 'mm', true) : '') +
    (free ? range('smooth', 'Utjämning', brush.smooth, 0, 100, 5, '%', true) : '') +
    (k === 'arc' ? range('bend', 'Bågens höjd', brush.bend, -100, 100, 5, '%', true) : '') +
    (dots
      ? '<div class="drawTools">' +
        pill('loupe4', 'Förstora', brush.loupe4, 'ZoomIn') +
        button('batch4', 'Plus', 'Nytt lager') +
        '</div>'
      : '') +
    (!erase
      ? (!seam
          ? '<div class="drawTools">' +
            pill('sym', 'Spegla', brush.sym, 'FlipHorizontal2') +
            pill('avoid', 'Håll isär', brush.avoid, 'Magnet') +
            '</div>'
          : '') +
        (!seam && brush.sym
          ? range(
              'axis4',
              'Spegelaxel X',
              brush.axis4,
              -Math.max(100, doc.w / 2),
              Math.max(100, doc.w / 2),
              0.5,
              'mm',
              true
            )
          : '') +
        '<h3>Stenar</h3>' +
        stoneControls(brush, true)
      : '') +
    '</div>'
  );
}
function ptDistance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}
function resample(path, pitch, loop = false) {
  if (path.length <= 1) return path;
  const ps = loop ? [...path, path[0]] : path;
  const lens = [0];
  for (let i = 1; i < ps.length; i++) lens.push(lens[i - 1] + ptDistance(ps[i], ps[i - 1]));
  let length = lens.at(-1),
    n = Math.min(9000, Math.floor(length / pitch + 1e-5));
  if (n < 1) return [ps[0]];
  const out = [];
  for (let j = 0, i = 1; j <= n - (loop ? 1 : 0); j++) {
    const t = (j * length) / n;
    while (i < ps.length - 1 && lens[i] < t) i++;
    const f = (t - lens[i - 1]) / (lens[i] - lens[i - 1] || 1);
    out.push(ps[i - 1].map((v, k) => v + f * (ps[i][k] - v)));
  }
  return out;
}
function smoothLine(ps, pitch, amount, loop) {
  if (ps.length <= 2 || amount === 0) return ps;
  let path = resample(ps, pitch * 0.3, loop);
  const radius = Math.min(12, Math.ceil(amount * 0.11), Math.floor((path.length - 1) / 2));
  for (let i = 0; i < 2; i++)
    path = path.map((pt, j) => {
      let w = loop ? radius : Math.min(radius, j, path.length - j - 1);
      if (!w) return pt;
      const p = [0, 0];
      for (let m = -w; m <= w; m++) {
        const k = path[(j + m + path.length) % path.length],
          r = (w + 1 - Math.abs(m)) / (w + 1) ** 2;
        p[0] += k[0] * r;
        p[1] += k[1] * r;
      }
      return p;
    });
  return path;
}
function curve(d, p, shift) {
  const [x, y] = d.path[0],
    pitch = sizes[brush.ss] + brush.gap;
  let dx = p.x - x,
    dy = p.y - y;
  if (brush.kind === 'line' || (shift && brush.kind === 'pen')) {
    if (shift) {
      const a = (Math.round((Math.atan2(dy, dx) * 12) / Math.PI) * Math.PI) / 12,
        r = Math.hypot(dx, dy);
      dx = r * Math.cos(a);
      dy = r * Math.sin(a);
    }
    return [
      [x, y],
      [x + dx, y + dy],
    ];
  }
  if (brush.kind === 'oval') {
    if (shift) {
      const s = Math.max(Math.abs(dx), Math.abs(dy));
      dx = dx < 0 ? -s : s;
      dy = dy < 0 ? -s : s;
    }
    d.loop = true;
    return Array.from({ length: 180 }, (_, j) => [
      x + (dx * (1 + Math.cos((j * Math.PI) / 90))) / 2,
      y + (dy * (1 + Math.sin((j * Math.PI) / 90))) / 2,
    ]);
  }
  if (brush.kind === 'arc') {
    return Array.from({ length: 101 }, (_, j) => {
      const t = j / 100,
        b = (4 * t * (1 - t) * brush.bend) / 100;
      return [x + t * dx + b * dy, y + t * dy - b * dx];
    });
  }
  if (d.path.length < 6000 && ptDistance(d.path.at(-1), [p.x, p.y]) > 0.18) d.path.push([p.x, p.y]);
  d.loop =
    d.path.length > 8 &&
    Math.hypot(dx, dy) < pitch * 1.4 &&
    d.path.some((a) => ptDistance(a, d.path[0]) > pitch * 4);
  return smoothLine(d.path, pitch, brush.smooth, d.loop);
}

// Preserve exact samples of a circular/curved path. If the chord would be too
// short, slightly reduce the count before falling back to the collision filter.
function rowDots4(path, step, loop = false) {
  let ps = resample(path, step, loop);
  if (ps.length < 2 || path.length <= 2) return ps;
  let length = loop ? ptDistance(path[0], path.at(-1)) : 0;
  for (let i = 1; i < path.length; i++) length += ptDistance(path[i - 1], path[i]);
  for (let pass = 0; pass < 4; pass++) {
    const n = ps.length - (loop ? 0 : 1);
    if (n <= 1 || ps.every((p, i) => (!i && !loop) || ptDistance(p, ps.at(i - 1)) >= step - 1e-5)) break;
    ps = resample(path, length / (n - 1), loop);
  }
  return ps;
}
function rowFrame4(paths, diameter, axis = null) {
  let l = Infinity,
    r = -Infinity,
    t = Infinity,
    b = -Infinity;
  for (const ps of paths)
    for (const [x, y] of ps) {
      l = Math.min(l, x);
      r = Math.max(r, x);
      t = Math.min(t, y);
      b = Math.max(b, y);
    }
  if (axis != null) {
    const span = Math.max(Math.abs(axis - l), Math.abs(axis - r));
    l = axis - span;
    r = axis + span;
  }
  const x = (l + r) / 2,
    y = (t + b) / 2,
    w = r - l + diameter,
    h = b - t + diameter;
  const norm = ([u, v]) => [(u - x) / w, (v - y) / h];
  return { x, y, w, h, norm };
}
// Each sample carries its row and arc-length fraction. A brush gap stays on
// that portion of the curve when its bend, dimensions or spacing change.
function rowSet4(o) {
  const ps = [],
    d = sizes[o.ss],
    paths = [o.path, ...o.more4],
    pitch = d + o.gap;
  paths.forEach((path, j) => {
    const loop = j === 0 ? o.loop : j === o.heartRow4;
    const line = path.map(([x, y]) => [x * o.w, y * o.h]);
    // Work outwards in both directions. Keep a stone exactly at the middle
    // handle even when the sides have different arc lengths.
    const mid = Math.floor(line.length / 2);
    let samples;
    if (o.seam4 && loop)
      samples = rowDots4(line.slice(0, mid + 1), pitch).concat(
        rowDots4([...line.slice(mid), line[0]], pitch).slice(1, -1)
      );
    else if (o.seam4)
      samples = rowDots4(line.slice(0, mid + 1).reverse(), pitch)
        .reverse()
        .slice(0, -1)
        .concat(rowDots4(line.slice(mid), pitch));
    else samples = rowDots4(line, pitch, loop);
    const n = Math.max(1, samples.length - (loop ? 0 : 1));
    const moves = new Map();
    for (const [row, t, dx, dy] of o.jumps4 || [])
      if (row === j) moves.set(Math.round(t * n) % samples.length, [dx * o.w, dy * o.h]);
    const gaps = (o.gaps4 || []).filter((g) => g[0] === j);
    samples.forEach(([x, y], i) => {
      const t = i / n;
      if (gaps.some(([, a, b]) => t >= a - 1e-7 && t <= b + 1e-7)) return;
      const [dx, dy] = moves.get(i) || [0, 0];
      const add = (mirror) => {
        const pt = [mirror ? -x - dx : x + dx, y + dy];
        pt.row4 = { row: j, t, n, mirror, baseX: x, baseY: y, loop };
        ps.push(pt);
      };
      add(false);
      if (o.reflect4) add(true);
    });
  });
  return ps;
}
function rowGeom4(o) {
  const key =
    'path4:' +
    JSON.stringify([
      o.w,
      o.h,
      o.ss,
      o.gap,
      o.path,
      o.more4,
      o.loop,
      o.reflect4,
      o.heartRow4,
      o.seam4,
      o.gaps4,
      o.jumps4,
    ]);
  if (cache.has(key)) return cache.get(key);
  let ps = safeDots(rowSet4(o), sizes[o.ss] + 0.509);
  if (o.seam4) ps = ps.filter(seamAllowed4(o));
  if (cache.size > 240) cache.clear();
  cache.set(key, ps);
  return ps;
}
function rowErase4(o, pts) {
  const gaps = (o.gaps4 || []).map((g) => g.slice());
  for (const { row4: meta } of pts) {
    const { row, t, n, loop } = meta,
      half = 0.4999 / n;
    gaps.push([row, t - half, t + half]);
    if (loop && t < half) gaps.push([row, t - half + 1, 1]);
  }
  // Merge adjacent cuts to bound cost for long eraser gestures.
  o.gaps4 = gaps
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .reduce((arr, g) => {
      const prev = arr.at(-1);
      if (prev && prev[0] === g[0] && g[1] <= prev[2] + 0.00001) prev[2] = Math.max(prev[2], g[2]);
      else arr.push(g);
      return arr;
    }, []);
}
function rowMove4(o, meta, a, b) {
  const { row, t, n, mirror, baseX, baseY } = meta;
  o.jumps4 = (o.jumps4 || []).filter((p) => p[0] !== row || Math.round(p[1] * n) !== Math.round(t * n));
  o.jumps4.push([row, t, ((mirror ? -a : a) - baseX) / o.w, (b - baseY) / o.h]);
}
function rowCreate4(paths, raw, kind, loop, sym, extras = {}) {
  const { x, y, w, h, norm } = rowFrame4(paths, sizes[brush.ss], sym ? brush.axis4 : null);
  if (!(w > 0 && h > 0 && w <= 1200 && h <= 1200)) return null;
  const [path, ...more4] = paths.map((arr) => arr.map(norm));
  const o = base('stroke', drawNames[kind], {
    x,
    y,
    w,
    h,
    ss: brush.ss,
    gap: brush.gap,
    color: brush.color,
    path,
    more4,
    row4: true,
    rawLine: raw.map(norm),
    loop: !!loop,
    reflect4: sym,
    pts: [],
    penMode: kind,
    smooth: brush.smooth,
    bend: kind === 'arc' ? brush.bend : 0,
    ...extras,
  });
  return o;
}
function rowFinish4(o, blocked) {
  if (blocked.length) rowErase4(o, blocked);
  o.pts = geometry(o).map(([x, y]) => [x / o.w, y / o.h]);
  if (!o.pts.length) return toast('Ingen sten får plats. Prova mer utrymme.');
  doc.objects.push(o);
  sel = [o.id];
}
function eraseAt(d, p) {
  const start = d.prev || p;
  d.prev = p;
  if (!d.targets) {
    d.targets = (brush.selected ? current() : visible()).filter((t) => !t.locked && !t.hidden);
    for (const o of d.targets)
      if (!o.row4 && o.penMode && o.path && o.rawLine && !o.edits?.length && !o.moves && !o.stoneEdits20?.length) {
        // Previous projects stored only a path. Migrate if the visible layout
        // remains identical so an erase can be stored relative to that path.
        const proposal = { ...o, row4: true, more4: [], reflect4: false },
          before = geometry(o),
          after = geometry(proposal);
        if (before.length === after.length && before.every((p, i) => ptDistance(p, after[i]) < 0.001))
          Object.assign(o, proposal);
      }
    if (!d.targets.length)
      toast(brush.selected ? 'Markera ett olåst objekt först.' : 'Inga olåsta stenar att sudda.');
  }
  for (const o of d.targets) {
    const [x, y] = local(o, p.x, p.y),
      [a, b] = local(o, start.x, start.y),
      r = brush.radius;
    const u = x - a,
      v = y - b,
      len = u * u + v * v;
    const hits = geometry(o).filter(([px, py]) => {
      const t = clamp(((px - a) * u + (py - b) * v) / (len || 1), 0, 1);
      return Math.hypot(px - a - u * t, py - b - v * t) <= r;
    });
    if (hits.length) {
      const manual = !!o.stoneEdits20?.length;
      if (manual) {
        const edits = canvasGeometry20.eraseEdits(o, hits);
        if (!canvasGeometry20.validEdits(edits, sizes)) {
          toast('Lagret har för många stenändringar. Dela upp motivet för att sudda fler stenar.');
          continue;
        }
        if (edits.length) o.stoneEdits20 = edits;
        else delete o.stoneEdits20;
      }
      if (o.row4) {
        rowErase4(o, hits);
        if (o.seam4) {
          const manual = { gaps4: o.manual4 || [] };
          rowErase4(manual, hits);
          o.manual4 = manual.gaps4;
        }
      } else if (!manual) (o.edits ??= []).push([x / o.w, y / o.h, r, a / o.w, b / o.h, o.w, o.h]);
      (d.changed ??= new Set()).add(o);
    }
  }
}
function arcPts4(start, end, bend) {
  const [x, y] = start,
    dx = end[0] - x,
    dy = end[1] - y;
  return Array.from({ length: 101 }, (_, i) => {
    const t = i / 100,
      f = (4 * t * (1 - t) * bend) / 100;
    return [x + t * dx + dy * f, y + t * dy - dx * f];
  });
}
function adjustStroke(o, k, value) {
  const pts = o.rawLine.map(([x, y]) => [x * o.w, y * o.h]);
  const path =
    k === 'smooth' ? smoothLine(pts, sizes[o.ss] + o.gap, value, o.loop) : arcPts4(pts[0], pts.at(-1), value);
  const { x, y, w, h, norm } = rowFrame4([path], sizes[o.ss], o.reflect4 ? 0 : null);
  if (!(w > 0 && h > 0 && w <= 1200 && h <= 1200)) return;
  o[k] = value;
  o.rawLine = pts.map(norm);
  o.path = path.map(norm);
  if (o.back4) o.back4 = o.back4.map(([a, b]) => norm([a * o.w, b * o.h]));
  if (o.jumps4) o.jumps4 = o.jumps4.map(([j, t, dx, dy]) => [j, t, (dx * o.w) / w, (dy * o.h) / h]);
  [o.x, o.y] = world(o, x, y);
  o.w = w;
  o.h = h;
}
function strokeProps(o) {
  if (o.row4) {
    const shape =
      o.penMode === 'pen'
        ? range('smooth', 'Utjämning', o.smooth, 0, 100, 5, '%')
        : ['arc', 'line'].includes(o.penMode)
          ? range('bend', 'Bågens höjd', o.bend, -100, 100, 5, '%')
          : '';
    return (
      shape +
      (o.back4 ? button('back4', 'Undo2', 'Behåll frihand', '', 'outline full') : '') +
      (o.reflect4 ? button('split4', 'Link2Off', 'Dela spegling', 'Frigör de två halvorna', 'outline full') : '') +
      (o.seam4 ? button('editSeam4', 'Spline', 'Redigera söm', 'Flytta punkter och skydd', 'outline full') : '') +
      ((o.seam4 ? o.manual4 : o.gaps4)?.length
        ? button(
            'resetCuts4',
            'Undo2',
            'Återställ luckor',
            'Tar bort suddade och blockerade avsnitt',
            'outline full'
          )
        : '')
    );
  }
  if (!o.rawLine || o.edits?.length || o.moves) return '';
  return o.penMode === 'pen'
    ? range('smooth', 'Utjämning', o.smooth, 0, 100, 5, '%')
    : range('bend', 'Bågens höjd', o.bend, -100, 100, 5, '%');
}

function guess4(d) {
  const raw = d.path,
    step = sizes[brush.ss] + brush.gap;
  if (raw.length < 4) return null;
  const [x, y] = raw[0],
    end = raw.at(-1),
    dx = end[0] - x,
    dy = end[1] - y,
    len = Math.hypot(dx, dy);
  const box = rowFrame4([raw], 0);
  if (len < Math.max(step * 2, Math.max(box.w, box.h) * 0.23) && Math.min(box.w, box.h) > step * 2.7) {
    const r = (box.w + box.h) / 4;
    if (raw.some(([a, b]) => Math.abs(Math.hypot(a - box.x, b - box.y) - r) > 0.38 * r)) return null;
    return {
      kind: 'oval',
      loop: true,
      ctrl: [
        [box.x - r, box.y],
        [box.x + r, box.y],
      ],
      path: Array.from({ length: 180 }, (_, j) => [
        box.x + r * Math.cos((j * Math.PI) / 90),
        box.y + r * Math.sin((j * Math.PI) / 90),
      ]),
    };
  }
  if (len < step * 2.5) return null;
  // Fit a quadratic arc by least squares in the local baseline frame.
  let aa = 0,
    ab = 0;
  const ds = raw.map(([u, v]) => {
    const t = ((u - x) * dx + (v - y) * dy) / (len * len),
      h = ((u - x) * dy - (v - y) * dx) / (len * len),
      q = 4 * t * (1 - t);
    ab += q * h;
    aa += q * q;
    return [t, h, q];
  });
  const bend = clamp(Math.round((ab / (aa || 1)) * 100), -100, 100);
  if (ds.some(([t, h, q]) => t < -0.12 || t > 1.12 || Math.abs(h - (q * bend) / 100) > 0.13)) return null;
  const line = Math.abs(bend) < 5,
    kind = line ? 'line' : 'arc',
    path = line ? [raw[0], end] : arcPts4(raw[0], end, bend);
  return { kind, path, bend: line ? 0 : bend, ctrl: line ? path : [raw[0], path[50], end] };
}
function hold4(d, p) {
  if (d.path.length < 4 || d.rejected) return;
  if (d.anchor4 && ptDistance(d.anchor4, [p.x, p.y]) * vp.z < 3) return;
  clearTimeout(d.hold4);
  d.quick = null;
  d.anchor4 = [p.x, p.y];
  d.hold4 = setTimeout(() => {
    if (drag !== d || brush.kind !== 'pen') return;
    const q = guess4(d);
    if (!q) return;
    d.quick = q;
    drawPoint(p);
    paint();
  }, 440);
}
function drawPoint(p, shift = false) {
  const d = drag,
    step = sizes[brush.ss] + brush.gap;
  if (brush.kind === 'eraser') return eraseAt(d, p);
  if (!d.path) {
    d.path = [[p.x, p.y]];
    d.raw = [];
    d.near = brush.avoid ? near5() : stoneBins4([]);
  }
  d.loop = false;
  if (brush.kind === 'dot') {
    const pos = dotChoice4(d.near, p);
    d.suggestion = pos;
    d.raw = pos.xy ? [pos.xy] : [];
  } else if (brush.kind === 'scatter') {
    const last = d.last || p,
      n = d.last ? Math.min(200, Math.floor(Math.hypot(last.x - p.x, last.y - p.y) / step)) : 1;
    if (!n) return;
    for (let i = 1; i <= n; i++) {
      const a = Math.random() * Math.PI * 2,
        r = brush.radius * Math.sqrt(Math.random());
      if (d.raw.length < 5000)
        d.raw.push([
          last.x + ((p.x - last.x) * i) / n + r * Math.cos(a),
          last.y + ((p.y - last.y) * i) / n + r * Math.sin(a),
        ]);
    }
    d.last = p;
  } else {
    const path = curve(d, p, shift);
    if (brush.kind === 'pen' && !shift) hold4(d, p);
    else if (shift) {
      clearTimeout(d.hold4);
      d.quick = null;
    }
    const q = d.quick,
      kind = q?.kind || (shift && brush.kind === 'pen' ? 'line' : brush.kind);
    d.curve = q?.path || path;
    d.loop = !!(q ? q.loop : d.loop && kind !== 'line');
    const raw = kind === 'pen' ? d.path : [d.curve[0], d.curve.at(-1)];
    d.row = rowCreate4([d.curve], raw, kind, d.loop, brush.sym);
    d.line = [];
    d.blocked = [];
    d.denied = [];
    if (!d.row) return;
    const o = d.row;
    if (q) {
      o.back4 = d.path.map(([a, b]) => [(a - o.x) / o.w, (b - o.y) / o.h]);
      o.bend = q.bend || 0;
    }
    for (const pt of geometry(o)) {
      const [x, y] = world(o, ...pt);
      if (
        d.near.clearance(x, y, sizes[brush.ss]) > 0 ||
        (brush.sym && d.near.clearance(2 * brush.axis4 - x, y, sizes[brush.ss]) > 0)
      ) {
        d.blocked.push(pt);
        d.denied.push([x, y]);
      } else d.line.push([x, y]);
    }
    return;
  }
  const raw = brush.sym
    ? d.raw.flatMap(([x, y]) => [
        [x, y],
        [2 * brush.axis4 - x, y],
      ])
    : d.raw;
  d.line = safeDots(
    raw.filter(([x, y]) => d.near.clearance(x, y, sizes[brush.ss]) <= 0),
    Math.max(sizes[brush.ss] + 0.51, step * 0.965)
  );
}
function commitStroke(d) {
  clearTimeout(d.hold4);
  if (d.changed) {
    doc.objects = doc.objects.filter((t) => !d.changed.has(t) || geometry(t).length);
    sel = sel.filter((id) => doc.objects.some((o) => o.id === id));
  }
  if (!d.line.length) {
    if (brush.kind !== 'eraser')
      toast(
        d.curve && !d.row
          ? 'Dra en kortare rad, högst 1 200 mm.'
          : 'Ingen fri plats här. Flytta pekaren eller ändra avståndet.'
      );
    return;
  }
  if (d.row) {
    rowFinish4(d.row, d.blocked);
    if (d.blocked.length) toast(d.blocked.length + ' lägen spärrades av befintliga stenar.');
    else if (d.quick) toast('Formförslag tillämpat. Behåll frihand under Egenskaper.');
    return;
  }
  const prev =
    brush.kind === 'dot' &&
    doc.objects.find(
      (o) => o.id === dotBatch4 && sel.includes(o.id) && !o.locked && !o.hidden && !o.group && !o.link4
    );
  const ps = d.line.map(([x, y]) => [x, y, brush.color, brush.ss]);
  if (prev) ps.unshift(...points(prev).map((p) => [p.x, p.y, p.color, p.ss]));
  const { x, y, w, h, norm } = rowFrame4([ps], Math.max(...ps.map((p) => sizes[p[3]])));
  if (w > 1200 || h > 1200 || ps.length > 18000) return toast('Den här raden är för stor. Börja ett nytt lager.');
  const o = base('stroke', brush.kind === 'dot' ? 'Stenar' : drawNames[brush.kind], {
    x,
    y,
    w,
    h,
    ss: brush.ss,
    gap: brush.gap,
    color: brush.color,
    exact4: brush.kind === 'dot',
    pts: ps.map((p) => (brush.kind === 'dot' ? [...norm(p), p[2], p[3]] : norm(p))),
  });
  if (prev) {
    o.id = prev.id;
    doc.objects.splice(doc.objects.indexOf(prev), 1, o);
  } else doc.objects.push(o);
  if (brush.kind === 'dot') dotBatch4 = o.id;
  sel = [o.id];
}
