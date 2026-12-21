const clamp = (v, a, b) => Math.max(a, Math.min(v, b)),
  rad = (a) => (a * Math.PI) / 180,
  round = (n) => Math.round(n * 10) / 10;
const palette = ['#f1f5ff', '#b69bff', '#8253e4', '#f193c1', '#ed354f', '#ffc968', '#70decb', '#549ef4', '#43485e'];
function safeDots(ps, gap) {
  const bin = new Map(),
    out = [];
  outer: for (const p of ps) {
    const x = Math.floor(p[0] / gap),
      y = Math.floor(p[1] / gap);
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++) {
        const a = bin.get(i * 1e6 + j);
        if (a && a.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < gap - 1e-6)) continue outer;
      }
    let key = x * 1e6 + y;
    if (!bin.has(key)) bin.set(key, []);
    bin.get(key).push(p);
    out.push(p);
  }
  return out;
}
function luna(o) {
  let pts = [],
    path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const sx = (o.w - o.d) / 156,
    sy = (o.h - o.d) / 118;
  function line(s, col, dist = 1) {
    path.setAttribute('d', s);
    const l = path.getTotalLength(),
      total = Math.max(1, Math.floor((l * (sx + sy)) / 2 / (o.pitch * dist)));
    for (let j = 0; j <= total; j++) {
      const { x, y } = path.getPointAtLength((j * l) / total);
      pts.push([x * sx, y * sy, col], [-x * sx, y * sy, col]);
    }
  }
  const ice = '#d9ceff',
    pink = '#f9b9e2',
    am = '#ad83ff',
    lil = '#c5abff';
  line('M0 -21 Q-3 3 0 25');
  line('M0 -17 Q13 -39 24 -41');
  line(
    'M2 -9 C21 -28 42 -52 73 -58 Q80 -58 76 -46 C71 -19 61 -6 33 0 C56 1 61 24 48 32 Q47 42 39 42 Q29 60 17 47 Q8 38 3 14'
  );
  line('M4 0 Q33 -4 57 -21 C66 -31 69 -46 69 -50 Q47 -47 23 -24 L6 -7', lil);
  line('M6 -3 Q47 -21 64 -46 M13 -9 Q25 -11 35 -17 M29 -17 Q44 -20 58 -27 M36 -25 L40 -37 M24 -17 L30 -29', ice);
  line('M5 5 C18 1 49 1 46 23 C45 30 39 36 31 39 Q15 52 5 5', am);
  line('M9 8 Q27 5 39 23 Q29 13 22 17 Q17 22 23 32 Q26 37 31 32 Q35 27 30 24 Q26 22 27 26', ice);
  line('M8 5 Q28 -2 46 14 M6 1 Q50 -10 69 -30', pink);
  line('M34 47 Q45 57 36 58 Q32 57 34 47', ice);
  line('M54 -46 L64 -49 L59 -39 Z M41 -34 L50 -39 L44 -30 Z M27 -10 L43 -16', am);
  line('M19 11 L35 17 M11 11 L17 34 M43 16 L42 26 M49 11 L51 25', lil);
  return safeDots(pts, o.d + 0.51);
}
function twinkle(o) {
  let ps = [];
  const half = (o.h - o.d) * 0.5;
  for (let k = 0; k < 4; k++) {
    let c = Math.cos((k * Math.PI) / 2),
      s = Math.sin((k * Math.PI) / 2);
    for (let j = 0; j <= Math.floor(half / o.pitch); j++) {
      const r = j * o.pitch;
      if (r <= o.w / 2 || Math.abs(c) < 0.1) ps.push([c * r, s * r]);
    }
    ps.push([(c - s) * o.pitch, (c + s) * o.pitch]);
  }
  return safeDots(ps, o.d + 0.52);
}
const sprites = new Map();
function stone(ctx, x, y, r, c, flat = false) {
  if (r < 1.6 || flat) {
    ctx.beginPath();
    ctx.fillStyle = c;
    ctx.arc(x, y, r, 0, 6.284);
    ctx.fill();
    return;
  }
  if (!sprites.has(c)) {
    let t = document.createElement('canvas');
    t.width = t.height = 64;
    let a = t.getContext('2d');
    a.translate(32, 32);
    a.fillStyle = c;
    a.beginPath();
    a.arc(0, 0, 31, 0, Math.PI * 2);
    a.fill();
    for (let j = 0; j < 12; j++) {
      a.rotate(Math.PI / 6);
      a.beginPath();
      a.moveTo(15, 0);
      a.lineTo(31, 0);
      a.lineTo(27, 15.5);
      a.lineTo(13, 7.5);
      a.closePath();
      a.fillStyle = [
        '#ffffff88',
        '#34245c45',
        '#ffffffcc',
        '#fff6',
        '#42316c88',
        '#ffffff99',
        '#fff4',
        '#fff',
        '#fff9',
        '#140c5966',
        '#fff9',
        '#150d4a7a',
      ][j];
      a.fill();
    }
    let g = a.createLinearGradient(-7, -12, 4, 16);
    g.addColorStop(0, '#ffffffbd');
    g.addColorStop(0.64, '#ffffff08');
    g.addColorStop(1, '#0e133b55');
    a.beginPath();
    a.arc(0, 0, 16, 0, 6.284);
    a.fillStyle = g;
    a.fill();
    sprites.set(c, t);
  }
  ctx.drawImage(sprites.get(c), x - r, y - r, r * 2, r * 2);
}
const cache = new Map(),
  stoneCache20 = new WeakMap();
function geometry(o) {
  const src = sourceGeometry20(o);
  if (!o.stoneEdits20?.length || src.problem4) return src;
  const old = stoneCache20.get(o),
    profile = JSON.stringify(doc.prod4?.holes);
  if (
    old?.src === src &&
    old.edits === o.stoneEdits20 &&
    old.original === o.original &&
    old.profile === profile &&
    old.measured === measurements20
  )
    return old.result;
  const diameters = Object.fromEntries(Object.keys(sizes).map((ss) => [ss, hole20(ss).d]));
  const result = canvasGeometry20.editStones(src, o, sizes, diameters);
  stoneCache20.set(o, {
    src,
    edits: o.stoneEdits20,
    original: o.original,
    profile,
    measured: measurements20,
    result,
  });
  return result;
}
// Large exact fills are immutable source coordinates. Per-stone and eraser
// gestures have independent edit arrays. A replacement gets a fresh identity,
// including after undo or a file import. Never put this identity in a project.
const fieldKeys20 = new WeakMap();
let fieldSerial20 = 0;
function pointKey20(o) {
  if (!o.field20 || !o.exact4 || !Array.isArray(o.pts) || o.pts.length < 512) return o.pts;
  if (!fieldKeys20.has(o.pts)) {
    for (const pt of o.pts) Object.freeze(pt);
    Object.freeze(o.pts);
    fieldKeys20.set(o.pts, ++fieldSerial20);
  }
  return fieldKeys20.get(o.pts);
}
function sourceGeometry20(o) {
  if (o.row4) return rowGeom4(o);
  const key = JSON.stringify([
    o.type,
    o.key,
    o.w,
    o.h,
    o.ss,
    o.gap,
    o.text,
    o.font,
    o.stoneLayout,
    o.italic,
    o.bold,
    o.tracking,
    o.arc,
    o.kerning4,
    o.baseline4,
    o.shape,
    o.fill,
    o.image,
    pointKey20(o),
    o.path,
    o.loop,
    o.edits,
    o.moves,
    o.policy,
    o.exact4,
    o.seed4,
    o.offset4,
    o.sizeOverride20,
    o.uniform20,
  ]);
  if (cache.has(key)) return cache.get(key);
  let d = sizes[o.ss],
    pitch = d + o.gap,
    p = { ...o, d, pitch },
    ps = [],
    ref = lib[o.key]?.legacy || lib[o.key];
  if (o.type === 'stroke' && o.path)
    ps = resample(
      o.path.map(([x, y]) => [x * o.w, y * o.h]),
      pitch,
      o.loop
    );
  else if (o.type === 'stroke')
    ps = o.pts.map(([x, y, c, ss, dia]) =>
      o.sizeOverride20 ? [x * o.w, y * o.h, c] : [x * o.w, y * o.h, c, ss, dia]
    );
  else if (o.key === 'luna') ps = luna(p);
  else if (o.key === 'spark') ps = twinkle(p);
  else if (o.type === 'motif') {
    if (o.policy === 'fitted4') ps = fittedCatalogPoints4(o);
    else if (o.policy !== 'fixed')
      try {
        ps = ref.make(o.w, o.h, o.ss, pitch, o.uniform20);
      } catch {}
    if (!ps.length) {
      const sx = o.w / ref.w,
        sy = o.h / ref.h,
        accent = !o.uniform20 && ref.accent?.(o.ss);
      ps = ref.pts.map(([x, y, c, ss]) => [x * sx, y * sy, c, accent && ss !== ref.ss ? accent : o.ss]);
      if (ref.stepX || ref.stepY) Object.assign(ps, { stepX: ref.stepX * sx, stepY: ref.stepY * sy });
    }
  } else if (typeof missingStoneFace20 === 'function' && missingStoneFace20(o) && !hasSavedText20(o)) {
    ps.problem4 = 'Alfabetet saknas. Läs in originalet eller välj ett annat alfabet.';
  } else if (isStoneText(o)) ps = stoneWordPoints(p);
  else if (o.type === 'text' && o.font === 'Strass' && o.fill === 'outline' && /^[A-Z ]+$/i.test(o.text))
    ps = dotText(p);
  else ps = maskDots(p, lib);
  if (o.type === 'motif' && o.fill && o.fill !== 'outline' && ps.length)
    ps = maskDots({ ...p, motifPoints20: ps }, lib);
  const warning = ps.problem4,
    { stepX, stepY } = ps;
  // Engine tiles have already been checked with their individual radii.
  // Uniform thinning can drop smaller accents and alter a complete tile.
  const tile = stepX || stepY || ps.mixed20;
  if (!o.exact4 && !tile) ps = safeDots(ps, d + 0.5);
  if (o.moves)
    ps = ps.map(([x, y, ...rest]) => {
      const m = o.moves[x + ',' + y];
      return m ? [m[0] * o.w, m[1] * o.h, ...rest] : [x, y, ...rest];
    });
  if (o.edits?.length) {
    for (const [x, y, r, x0 = x, y0 = y, w = o.w, h = o.h] of o.edits) {
      const u = (x - x0) * w,
        v = (y - y0) * h;
      ps = ps.filter(([a, b]) => {
        const dx = (a / o.w - x0) * w,
          dy = (b / o.h - y0) * h,
          t = clamp((dx * u + dy * v) / (u * u + v * v || 1), 0, 1);
        return Math.hypot(dx - t * u, dy - t * v) > r;
      });
    }
  }
  if (!o.exact4 && !tile && o.moves) ps = safeDots(ps, d + 0.5);
  if (tile) {
    Object.assign(ps, { stepX, stepY });
    const holes = ps.map(([x, y, , ss, dia]) => ({ x, y, d: dia || sizes[ss || o.ss] }));
    try {
      ps.tileConflicts20 = cutClearance4(holes).conflicts;
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      ps.length = 0;
      ps.problem4 = 'Hålen ligger för tätt för att kontrolleras. Öka motivets storlek.';
      return ps;
    }
  }
  if (warning) {
    ps.problem4 = warning;
    ps.length = 0;
    return ps;
  }
  if (cache.size > 240 || ps.length > 50000 || (o.field20 && ps.length > 5000 && cache.size > 20)) cache.clear();
  cache.set(key, ps);
  return ps;
}
function world(o, x, y) {
  const c = Math.cos(rad(o.a)),
    s = Math.sin(rad(o.a));
  if (o.flip) x = -x;
  return [o.x + x * c - y * s, o.y + x * s + y * c];
}
function local(o, x, y) {
  const c = Math.cos(rad(o.a)),
    s = Math.sin(rad(o.a));
  x -= o.x;
  y -= o.y;
  return [(x * c + y * s) * (o.flip ? -1 : 1), y * c - x * s];
}
const stoneMaterial20 = cutEngine4.getDefaultMaterialProfile().id;
let measurements20 = new Map();
let machineToken20 = '';
function readMeasurements20() {
  let profile, token = '';
  try {
    profile = window.parent.studioCalibration?.();
    token = vault4 ? vault4.machineToken?.() || '' : machineToken20 || revisionKey4();
  } catch {
    /* disconnected storage */
  }
  const next = cutEngine4.measuredHoles(profile);
  const changed = token !== machineToken20 || next.size !== measurements20.size || [...next].some(([ss, d]) => measurements20.get(ss) !== d);
  machineToken20 = token;
  measurements20 = next;
  return changed;
}
function hole20(ss, cfg = doc.prod4) {
  return cutEngine4.studioHole(ss, sizes[ss], stoneMaterial20, measurements20, cfg?.holes?.[ss]);
}
function mapped20(p) {
  const ink = doc.prod4?.map?.[p.ss + '/' + p.color?.toLowerCase()];
  return /^#[a-f0-9]{6}$/i.test(ink) ? ink : p.color;
}
function points(o) {
  const resolved = {};
  return geometry(o).map(([u, v, c, s, dia]) => {
    let [x, y] = world(o, u, v),
      ss = s || o.ss;
    return { x, y, d: dia || (resolved[ss] ??= hole20(ss).d), ss, color: stoneColor(o, c), id: o.id, exact: !!dia };
  });
}
function dotText(o) {
  const letters = [
    '0e11111f111111',
    '1e11111e11111e',
    '0f10101010100f',
    '1e11111111111e',
    '1f10101e10101f',
    '1f10101e101010',
    '0f10101311110f',
    '1111111f111111',
    '0e04040404040e',
    '0702020212120c',
    '11121418141211',
    '1010101010101f',
    '111b1515111111',
    '11191915131311',
    '0e11111111110e',
    '1e11111e101010',
    '0e11111115120d',
    '1e11111e141211',
    '0f10100e01011e',
    '1f040404040404',
    '1111111111110e',
    '11111111110a04',
    '11111115151b11',
    '11110a040a1111',
    '11110a04040404',
    '1f01020408101f',
  ];
  let pts = [],
    n = o.text.length;
  const tracking = n > 1 ? clamp((o.w - o.d - (n * 5 - 1) * (o.d + 0.51)) / (n - 1), 0, o.tracking) : 0;
  const compact = (o.h - o.d) / 6 < o.d + 0.5;
  const s = (o.w - o.d - (n - 1) * tracking) / (n * 5 - 1),
    t = (o.h - o.d) / (compact ? 4 : 6);
  if (Math.min(s, t) < o.d + 0.5 || o.bold || o.italic || o.gap > Math.min(s, t) - o.d + 0.22)
    return maskDots({ ...o, font: 'Arial' }, lib);
  for (const [i, l] of [...o.text.toUpperCase()].entries()) {
    const data = letters[l.charCodeAt(0) - 65];
    if (!data) continue;
    for (const [row, j] of (compact ? [0, 2, 3, 4, 6] : [0, 1, 2, 3, 4, 5, 6]).entries())
      for (let k = 0; k < 5; k++)
        if ((parseInt(data.slice(j * 2, j * 2 + 2), 16) >> (4 - k)) & 1) {
          const x = (i - (n - 1) / 2) * (s * 5 + tracking) + (k - 2) * s;
          pts.push([x, (row - (compact ? 2 : 3)) * t + o.w * rad(o.arc) * ((x / o.w) ** 2 - 0.125)]);
        }
  }
  return pts;
}
