// Drawing workspace state lives outside the saved project until confirmation.
Object.assign(brush, { axis4: 0, loupe4: true, edge4: 6, curve4: 18, rows4: 2, side4: 1, nit4: 5, heart4: false });
let dotBatch4 = null,
  seam4 = null;
const drawing4 = () => ['draw', 'stones'].includes(tool);
function freshSeam4() {
  return { pts: [], guards: [], protect: false };
}
function seamOpen4() {
  return drawing4() && brush.kind === 'seam';
}
function seamPanel4() {
  const a = (seam4 ??= freshSeam4()),
    ready = a.pts.length === 3;
  const upright = ready && Math.abs(a.pts[2][1] - a.pts[0][1]) > Math.abs(a.pts[2][0] - a.pts[0][0]);
  return (
    '<div class="seamSettings">' +
    '<p class="step4">' +
    (a.protect
      ? 'Måla där det inte får ligga stenar. Tryck Nitskydd igen för att rita.'
      : ready
        ? 'Dra i punkterna för att forma sömmen.'
        : 'Punkt ' +
          (a.pts.length + 1) +
          ' av 3 · Klicka på ' +
          ['starten', 'mitten', 'slutet'][a.pts.length] +
          '.') +
    '</p>' +
    '<div class="drawTools">' +
    pill('seam4:one', 'En rad', brush.rows4 === 1) +
    pill('seam4:two', 'Dubbel rad', brush.rows4 === 2) +
    pill('seam4:above', upright ? 'Höger' : 'Ovanför', brush.side4 === -1, upright ? 'ArrowRight' : 'ArrowUp') +
    pill('seam4:below', upright ? 'Vänster' : 'Nedanför', brush.side4 === 1, upright ? 'ArrowLeft' : 'ArrowDown') +
    '</div>' +
    range('edge4', 'Från söm', brush.edge4, 0, 20, 0.5, 'mm', true) +
    range('curve4', 'Böjning', brush.curve4, -40, 40, 1, '%', true) +
    '<div class="drawTools">' +
    pill('seam4:protect', 'Nitskydd', a.protect, 'ShieldCheck') +
    pill('seam4:heart', 'Hjärta', brush.heart4, 'Heart') +
    '</div>' +
    (a.protect ? range('nit4', 'Skyddsradie', brush.nit4, 1, 25, 0.5, 'mm', true) : '') +
    (a.guards.length ? button('seam4:unprotect', 'Eraser', 'Ta bort skydd', '', 'outline full') : '') +
    '<p id="seamCount4" role="status"></p><div class="row">' +
    btn('seam4:back', 'Undo2', 'Ångra punkt eller skydd') +
    button('seam4:cancel', '', 'Avbryt') +
    button(
      'seam4:apply',
      'Check',
      a.id ? 'Uppdatera' : 'Lägg till',
      undefined,
      'primary',
      ready ? '' : 'disabled'
    ) +
    '</div></div>'
  );
}
function seamCurve4(points, settings) {
  // Offset the baseline by a constant distance from the local tangent.
  const [p, m, q] = points,
    dy = q[1] - p[1],
    dx = q[0] - p[0],
    len = Math.hypot(dx, dy) || 1;
  const sign = (Math.abs(dx) < Math.abs(dy) ? dy : dx) < 0 ? -1 : 1,
    normal = [(-dy / len) * sign, (dx / len) * sign];
  const half = (u, v) =>
    Array.from({ length: 61 }, (_, i) => {
      const t = i / 60,
        k = (-4 * t * (1 - t) * ptDistance(u, v) * settings.curve4) / 100;
      return u.map((x, j) => x + (v[j] - x) * t + normal[j] * k);
    });
  const baseline = half(p, m).concat(half(m, q).slice(1)),
    paths = [],
    step = sizes[settings.ss] + settings.gap;
  for (let row = 0; row < settings.rows4; row++) {
    const distance = (Math.max(settings.edge4, sizes[settings.ss] / 2 + 0.51) + row * step) * settings.side4;
    const parallel = baseline.map((a, i) => {
      const b = baseline[Math.max(0, i - 1)],
        c = baseline[Math.min(i + 1, baseline.length - 1)],
        l = ptDistance(b, c) || 1;
      return [a[0] - (distance * sign * (c[1] - b[1])) / l, a[1] + (distance * sign * (c[0] - b[0])) / l];
    });
    // At a convex join, sweep a true arc around the centre instead of
    // connecting the two offset segments with a shortcut over the seam.
    const u = [baseline[60][0] - baseline[59][0], baseline[60][1] - baseline[59][1]];
    const v = [baseline[61][0] - baseline[60][0], baseline[61][1] - baseline[60][1]];
    const start = Math.atan2(u[1], u[0]),
      turn = Math.atan2(u[0] * v[1] - v[0] * u[1], u[0] * v[0] + u[1] * v[1]);
    if (turn * distance * sign < 0)
      parallel.splice(
        60,
        1,
        ...Array.from({ length: 25 }, (_, i) => {
          const a = start + (turn * i) / 24;
          return [m[0] - distance * sign * Math.sin(a), m[1] + distance * sign * Math.cos(a)];
        })
      );
    paths.push(parallel);
  }
  if (settings.heart4) {
    const origin = paths.at(-1)[Math.floor(paths.at(-1).length / 2)];
    // Sample each half between the notch and tip, keeping those two
    // characteristic stones fixed instead of rounding off the point.
    const half = Array.from({ length: 101 }, (_, i) => {
      const t = i <= 50 ? i / 50 : (i - 50) / 50,
        s = 1 - t;
      const c =
        i <= 50
          ? [
              [0, 2.7],
              [1.55, 0.47],
              [4.05, 1.08],
              [4.05, 3.5],
            ]
          : [
              [4.05, 3.5],
              [4.05, 5.25],
              [2.12, 6.24],
              [0, 8.35],
            ];
      return [0, 1].map(
        (j) =>
          step * (s * s * s * c[0][j] + 3 * s * s * t * c[1][j] + 3 * s * t * t * c[2][j] + t * t * t * c[3][j])
      );
    });
    paths.push(
      half
        .concat(
          half
            .slice(1, -1)
            .reverse()
            .map(([u, v]) => [-u, v])
        )
        .map(([u, v]) => [
          origin[0] + (u * dx) / len + v * normal[0] * settings.side4,
          origin[1] + (u * dy) / len + v * normal[1] * settings.side4,
        ])
    );
  }
  return { paths, baseline };
}
function seamDraft4() {
  const a = seam4;
  if (!a || a.pts.length !== 3) return null;
  const { paths, baseline } = seamCurve4(a.pts, brush);
  const o = rowCreate4(paths, a.pts, 'seam', false, false, { heartRow4: brush.heart4 ? paths.length - 1 : -1 });
  if (!o) return null;
  o.seam4 = {
    rows4: brush.rows4,
    edge4: brush.edge4,
    side4: brush.side4,
    curve4: brush.curve4,
    heart4: brush.heart4,
    baseline: baseline.map(([x, y]) => [(x - o.x) / o.w, (y - o.y) / o.h]),
    guards: a.guards.map(([x, y, r, id]) => [(x - o.x) / o.w, (y - o.y) / o.h, r, id]),
  };
  const previous = doc.objects.find((v) => v.id === a.id);
  if (previous) {
    o.gaps4 = previous.manual4 || [];
    o.jumps4 = previous.jumps4 || [];
  }
  const reflow = new Set(a.id ? doc.objects.filter((t) => t.baseline4?.source === a.id).map((t) => t.id) : []);
  const ps = safeDots(rowSet4(o), sizes[o.ss] + 0.509),
    near = stoneBins4(all().filter((t) => t.id !== a.id && !reflow.has(t.id))),
    allowed = seamAllowed4(o);
  const blocked = ps.filter(([x, y]) => near.clearance(x + o.x, y + o.y, sizes[o.ss]) > 0);
  const manual4 = o.gaps4?.map((g) => g.slice());
  if (blocked.length) rowErase4(o, blocked);
  o.manual4 = manual4;
  for (const pt of ps) if (!blocked.includes(pt) && !allowed(pt)) blocked.push(pt);
  const clear = geometry(o);
  return { o, ps: clear, blocked, baseline };
}
function seamApply4() {
  const s = seamDraft4();
  if (!s || !s.ps.length) return toast('Tre punkter med fritt utrymme behövs.');
  const { o } = s,
    i = doc.objects.findIndex((v) => v.id === seam4.id);
  if (i >= 0 && doc.objects[i].locked) return toast('Lås upp lagret först.');
  change(() => {
    o.pts = s.ps.map(([x, y]) => [x / o.w, y / o.h]);
    if (i >= 0) {
      const old = doc.objects[i];
      Object.assign(old, o, { id: old.id, flip: false, a: 0 });
      sel = [old.id];
    } else {
      doc.objects.push(o);
      sel = [o.id];
    }
    seam4 = null;
    tool = 'select';
    panel = '';
  });
}
function seamEdit4(o) {
  if (!o || o.locked || !o.seam4) return;
  const { guards, ...opts } = o.seam4;
  Object.assign(brush, opts, { kind: 'seam', sym: false, gap: o.gap, ss: o.ss, color: o.color });
  seam4 = {
    id: o.id,
    pts: o.rawLine.map(([x, y]) => world(o, x * o.w, y * o.h)),
    protect: false,
    guards: guards.map(([x, y, r, id]) => [...world(o, x * o.w, y * o.h), r, id]),
  };
  panel = tool = 'draw';
  rightOpen = false;
  mini = false;
  render();
}
function seamBegin4(p) {
  const a = (seam4 ??= freshSeam4()),
    xy = [p.x, p.y];
  if (a.protect) {
    if (a.guards.length >= 2400) return toast('För många skydd. Ta bort ett skydd först.');
    drag.shield = uid();
    a.guards.push([...xy, brush.nit4, drag.shield]);
  } else {
    let i = a.pts.findIndex((t) => ptDistance(xy, t) * vp.z < 11);
    if (i < 0 && a.pts.length < 3) {
      i = a.pts.length;
      drag.added = true;
      a.pts.push(xy);
    }
    if (i !== -1) {
      drag.guide = i;
      drag.restore = a.pts[i];
    }
  }
  drag.seam = true;
  paint();
}
function seamMove4(d, p) {
  const a = seam4;
  if (!a) return;
  if (d.guide !== undefined) a.pts[d.guide] = [p.x, p.y];
  if (d.shield && a.guards.length < 2400) {
    const [x, y] = a.guards.at(-1),
      n = Math.ceil(Math.hypot(x - p.x, y - p.y) / brush.nit4);
    for (let i = 1; i <= n && a.guards.length < 2400; i++)
      a.guards.push([x + ((p.x - x) * i) / n, y + ((p.y - y) * i) / n, brush.nit4, d.shield]);
  }
  paint();
}
function seamEnd4(d, cancel) {
  if (cancel && seam4) {
    if (d.shield) seam4.guards = seam4.guards.filter((g) => g[3] !== d.shield);
    if (d.added) seam4.pts.pop();
    else if (d.guide !== undefined) seam4.pts[d.guide] = d.restore;
  }
  render();
}
function seamAction4(key) {
  const a = (seam4 ??= freshSeam4());
  switch (key) {
    case 'cancel':
      seam4 = null;
      tool = 'select';
      panel = '';
      break;
    case 'one':
      brush.rows4 = 1;
      break;
    case 'two':
      brush.rows4 = 2;
      break;
    case 'above':
      brush.side4 = -1;
      break;
    case 'below':
      brush.side4 = 1;
      break;
    case 'protect':
      a.protect = !a.protect;
      break;
    case 'heart':
      brush.heart4 = !brush.heart4;
      break;
    case 'unprotect':
      a.guards = [];
      break;
    case 'back':
      if (a.guards.length) {
        const id = a.guards.at(-1)[3];
        a.guards = a.guards.filter((g) => g[3] !== id);
      } else a.pts.pop();
      break;
    case 'apply':
      return seamApply4();
  }
  render();
}
function splitRow4(o) {
  if (!o || o.locked || !o.reflect4) return;
  if (o.link4) return toast('Frigör från den andra fickan innan du delar speglingen.');
  change(() => {
    const side = structuredClone(o);
    o.reflect4 = side.reflect4 = false;
    side.flip = !side.flip;
    side.id = uid();
    // Keep the half that owns the axis. Omit coincident mirror samples.
    const bins = stoneBins4(points(o));
    const blocked = geometry(side).filter(([x, y]) => bins.clearance(...world(side, x, y), sizes[side.ss]) > 0);
    rowErase4(side, blocked);
    for (const item of [o, side]) {
      // Re-centre each released half without changing its world-space stones.
      const absolute = ([x, y]) => [x * item.w, y * item.h],
        path = item.path.map(absolute);
      const { x, y, w, h, norm } = rowFrame4([path], sizes[item.ss]);
      item.path = path.map(norm);
      item.rawLine = item.rawLine.map(absolute).map(norm);
      if (item.back4) item.back4 = item.back4.map(absolute).map(norm);
      if (item.jumps4)
        item.jumps4 = item.jumps4.map(([j, t, dx, dy]) => [j, t, (dx * item.w) / w, (dy * item.h) / h]);
      [item.x, item.y] = world(item, x, y);
      item.w = w;
      item.h = h;
      item.pts = geometry(item).map(([a, b]) => [a / w, b / h]);
      delete item.group;
    }
    if (geometry(side).length) {
      doc.objects.push(side);
      sel = [side.id];
    }
  });
}
function drawAction4(a, k, o) {
  switch (a) {
    case 'seam4':
      seamAction4(k);
      return true;
    case 'editSeam4':
      seamEdit4(o);
      return true;
    case 'resetCuts4':
      if (o && !o.locked)
        change(() => {
          delete o.gaps4;
          delete o.manual4;
        });
      return true;
    case 'back4':
      if (o?.back4 && !o.locked)
        change(() => {
          o.rawLine = o.back4;
          delete o.back4;
          o.penMode = 'pen';
          o.name = 'Frihand';
          adjustStroke(o, 'smooth', o.smooth);
        });
      return true;
    case 'split4':
      splitRow4(o);
      return true;
    case 'loupe4':
      brush.loupe4 = !brush.loupe4;
      render();
      return true;
    case 'batch4':
      dotBatch4 = null;
      sel = [];
      render();
      toast('Nästa sten startar ett nytt lager.');
      return true;
    case 'undo':
      if (seamOpen4() && (seam4?.pts.length || seam4?.guards.length)) {
        seamAction4('back');
        return true;
      }
      break;
    case 'done':
      if (seamOpen4() && seam4?.pts.length) {
        seamApply4();
        return true;
      }
      break;
    case 'brush':
      if (k === 'seam') {
        brush.sym = false;
        seam4 ??= freshSeam4();
      }
      break;
  }
  return false;
}
function drawKey4(ev, k, cmd) {
  if (k === 'escape' && drag?.quick) {
    drag.quick = null;
    drag.rejected = true;
    drawPoint({ x: drag.path.at(-1)[0], y: drag.path.at(-1)[1] });
    paint();
    return true;
  }
  if (!drag && seamOpen4() && seam4) {
    if (cmd && k === 'z') {
      ev.preventDefault();
      seamAction4('back');
      return true;
    }
    if (k === 'enter' && !ev.target.closest('button')) {
      ev.preventDefault();
      seamApply4();
      return true;
    }
  }
  return false;
}

function stoneBins4(stones, prepared) {
  const bins = prepared || new Map(),
    cell = 24;
  let largest = prepared ? 30 : 0;
  if (!prepared)
    for (const t of stones) {
      largest = Math.max(largest, t.d);
      const k = Math.floor(t.x / cell) * 1e6 + Math.floor(t.y / cell);
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(t);
    }
  const nearby = (x, y, radius = 1) => {
    const candidates = [],
      a = Math.floor(x / cell),
      b = Math.floor(y / cell);
    for (let i = a - radius; i <= a + radius; i++)
      for (let j = b - radius; j <= b + radius; j++) {
        const ps = bins.get(i * 1e6 + j);
        if (ps) for (const p of ps) candidates.push(prepared ? stones[p] : p);
      }
    return candidates;
  };
  return {
    nearby,
    clearance(x, y, d, clearance = 0.51) {
      let need = 0;
      const radius = Math.max(1, Math.ceil(((largest + d) / 2 + clearance) / cell));
      for (const p of nearby(x, y, radius))
        need = Math.max(need, (p.d + d) / 2 + clearance - Math.hypot(p.x - x, p.y - y));
      return need;
    },
  };
}
function nearest4(x, y, test, size) {
  const need = test(x, y);
  if (need <= 1e-6) return { xy: [x, y], need: 0 };
  for (let r = need + 0.005; r <= size * 2 + 0.6; r += 0.18) {
    for (let j = 0; j < 40; j++) {
      const a = (j * Math.PI) / 20,
        u = x + r * Math.cos(a),
        v = y + r * Math.sin(a);
      if (test(u, v) <= 1e-6) return { xy: [u, v], need };
    }
  }
  return { need };
}
function dotChoice4(bin, p) {
  const d = sizes[brush.ss];
  return nearest4(
    p.x,
    p.y,
    (x, y) =>
      Math.max(
        bin.clearance(x, y, d, brush.gap),
        brush.sym ? bin.clearance(2 * brush.axis4 - x, y, d, brush.gap) : 0,
        brush.sym && Math.abs(x - brush.axis4) > 0.0001 ? d + brush.gap - 2 * Math.abs(x - brush.axis4) : 0
      ),
    d + brush.gap
  );
}
// Only move neighbors in the same unlocked object, within two pitches.
// Every candidate must also clear the other visible objects on the garment.
function detailStep4(d, p, flow, exact = false) {
  const { o, pts, at } = d;
  if (o.locked) return;
  if (!d.detail4) {
    const [u, v] = pts[at],
      a0 = pts[at].row4,
      ps = points(o);
    const target = ps[at],
      r = 2 * (target.d + o.gap),
      movable = new Set([at]);
    if (!o.reflect4)
      ps.forEach((v, i) => {
        if (Math.hypot(v.x - target.x, v.y - target.y) < r) movable.add(i);
      });
    const outside = all().filter((t) => t.id !== o.id);
    const same = (a, b) => a && b && a.row === b.row && a.t === b.t;
    const rest = ps.filter((v, i) => !movable.has(i) && !same(a0, pts[i].row4));
    const fixed = ps.filter((v, i) => i !== at && !same(a0, pts[i].row4));
    d.detail4 = {
      target,
      u,
      v,
      ps,
      movable,
      bins: stoneBins4(outside.concat(rest)),
      fixed: stoneBins4(outside.concat(fixed)),
      r,
      edits: o.stoneEdits20,
      jumps: o.jumps4,
    };
  }
  const { target, u, v, ps, movable, bins, fixed, r, edits, jumps } = d.detail4;
  const [x, y] = local(o, p.x, p.y),
    step = target.d;
  const gap = (bin, a, b, d) => bin.clearance(...world(o, a, b), d);
  const fit = (a, b) =>
    o.reflect4
      ? Math.max(gap(fixed, a, b, step), gap(fixed, -a, b, step), step + 0.51 - 2 * Math.abs(a))
      : gap(fixed, a, b, step);
  let nudges = [];
  if (flow && !o.reflect4) {
    const used = [];
    for (const i of [at, ...[...movable].filter((i) => i !== at)]) {
      const [a, b] = pts[i],
        f = Math.max(0, 1 - Math.hypot(a - u, b - v) / r),
        size = ps[i].d;
      const near = nearest4(
        a + (x - u) * f,
        b + (y - v) * f,
        (s, t) => {
          let need = gap(bins, s, t, size);
          for (const z of used) need = Math.max(need, (size + z.d) / 2 + 0.51 - Math.hypot(s - z.s, t - z.t));
          return need;
        },
        size
      );
      if (!near.xy) {
        nudges = [];
        break;
      }
      const [s, t] = near.xy;
      used.push({ s, t, d: size });
      nudges.push([i, s, t]);
    }
  }
  const proposal = nudges.length ? { xy: nudges[0].slice(1), need: 0 } : nearest4(x, y, fit, step);
  d.suggestion = { ...proposal, xy: proposal.xy ? world(o, ...proposal.xy) : null };
  if (!proposal.xy || (exact && proposal.need)) return;
  if (!nudges.length) nudges = [[at, ...proposal.xy]];
  const previous = [o.stoneEdits20, o.jumps4];
  if (o.row4) o.jumps4 = jumps || [];
  else o.stoneEdits20 = (edits || []).slice();
  for (const [i, s, t] of nudges) {
    if (o.row4) rowMove4(o, pts[i].row4, s, t);
    else editAnchor20(o, pts[i], { x: s / o.w, y: t / o.h }, o.stoneEdits20);
  }
  const result = geometry(o);
  if (result.length !== pts.length || !canvasGeometry20.repairAllowed(pts, result) || o.stoneEdits20?.length > 20000) {
    [o.stoneEdits20, o.jumps4] = previous;
    d.suggestion = { need: step };
  }
  selectStone20(o, at);
}
function drawOverlay4() {
  if (seamOpen4() && seam4) {
    const s = seamDraft4(),
      a = seam4;
    ctx.save();
    function line(ps) {
      ctx.beginPath();
      for (const [x, y] of ps) ctx.lineTo(...screen(x, y));
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#a592ff';
      ctx.setLineDash([6, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    line(s?.baseline || a.pts);
    ctx.beginPath();
    for (const [x, y, r] of a.guards) {
      const [u, v] = screen(x, y);
      ctx.moveTo(u + r * vp.z, v);
      ctx.arc(u, v, r * vp.z, 0, Math.PI * 2);
    }
    ctx.fillStyle = '#ff658c60';
    ctx.fill();
    if (s) {
      for (const [x, y] of s.ps)
        stone(ctx, ...screen(s.o.x + x, s.o.y + y), sizes[brush.ss] * vp.z * 0.47, brush.color);
      for (const [x, y] of s.blocked)
        ring4(...screen(s.o.x + x, s.o.y + y), Math.max(3, (sizes[brush.ss] * vp.z) / 2), '#f86a85');
    }
    for (const [x, y] of a.pts) handle4(...screen(x, y));
    ctx.restore();
    const msg = $('#seamCount4');
    if (msg)
      msg.textContent = s
        ? s.ps.length + ' stenar' + (s.blocked.length ? ' · ' + s.blocked.length + ' spärrade lägen i rosa' : '')
        : a.pts.length === 3
          ? 'Sömmen är för lång.'
          : 'Den streckade linjen är sömmen.';
    return;
  }
  if (!drawing4() || !drag?.line) return;
  for (const pt of drag.denied || []) ring4(...screen(...pt), Math.max(3, (vp.z * sizes[brush.ss]) / 2), '#fa789d');
  if (drag.quick) {
    ctx.save();
    ctx.beginPath();
    for (const [x, y] of drag.path) ctx.lineTo(...screen(x, y));
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#977bfe';
    ctx.stroke();
    ctx.setLineDash([]);
    for (const p of drag.quick.ctrl) handle4(...screen(...p));
    ctx.restore();
  }
}
function ring4(x, y, r, color) {
  ctx.save();
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
function handle4(x, y) {
  ctx.save();
  ctx.fillStyle = '#6544d9';
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fill();
  ring4(x, y, 5, '#fff');
  ctx.restore();
}
function hoverPen(p) {
  const el = $('#penTip'),
    edit = tool === 'edit',
    dots = brush.kind === 'dot',
    erase = brush.kind === 'eraser';
  const [x, y] = screen(p.x, p.y),
    r = vp.z * (['eraser', 'scatter'].includes(brush.kind) ? brush.radius : sizes[brush.ss] / 2);
  if (el && !edit)
    el.style.cssText =
      'display:block;width:' + r * 2 + 'px;height:' + r * 2 + 'px;left:' + x + 'px;top:' + y + 'px';
  if (seamOpen4()) {
    if (el && seam4?.protect)
      el.style.cssText =
        'display:block;background:#f85e7955;width:' +
        2 * brush.nit4 * vp.z +
        'px;height:' +
        2 * brush.nit4 * vp.z +
        'px;left:' +
        x +
        'px;top:' +
        y +
        'px';
    return;
  }
  if (!edit && !dots && !erase) return;
  const layer = $('#overlay');
  let lens = $('#drawHint4');
  if (!lens) {
    lens = document.createElement('div');
    lens.id = 'drawHint4';
    layer.appendChild(lens);
  }
  lens.replaceChildren();
  const marker = (u, v, r, kind) => {
    const b = document.createElement('div');
    b.className = 'ring4 ' + kind;
    b.style.cssText = 'left:' + u + 'px;top:' + v + 'px;width:' + 2 * r + 'px;height:' + 2 * r + 'px';
    lens.appendChild(b);
  };
  const bin = drag?.near || hoverBin4();
  if (!edit && erase) {
    const targets = brush.selected ? current() : visible(),
      valid = new Set(targets.filter((o) => !o.locked && !o.hidden).map((o) => o.id));
    for (const q of bin.nearby(p.x, p.y))
      if (valid.has(q.id) && Math.hypot(q.x - p.x, q.y - p.y) <= brush.radius)
        marker(...screen(q.x, q.y), Math.max(3, (q.d * vp.z) / 2 + 1), 'hit4');
    return;
  }
  const suggestion = drag?.suggestion || (!edit ? dotChoice4(bin, p) : null);
  if (suggestion?.need) {
    if (suggestion.xy)
      marker(
        ...screen(...suggestion.xy),
        Math.max(3, (vp.z * (drag?.detail4?.target.d || sizes[brush.ss])) / 2),
        'suggest4'
      );
    const note = document.createElement('div');
    note.className = 'drawAlert4';
    note.style.left = clamp(x - 66, 4, vp.W - 160) + 'px';
    note.style.top = clamp(y + 20, 4, vp.H - 32) + 'px';
    note.textContent = suggestion.xy
      ? 'Saknas ' + fmt(Math.ceil(suggestion.need * 10) / 10) + ' mm · flyttas'
      : 'Ingen fri plats';
    lens.appendChild(note);
  }
  if (!brush.loupe4 && !edit) return;
  const glass = document.createElement('canvas'),
    s = 102,
    mag = Math.min(15, Math.max(5, vp.z * 2));
  glass.width = glass.height = s * 2;
  glass.style.cssText =
    'left:' +
    clamp(x + 135 < vp.W ? x + 25 : x - 125, 4, vp.W - s - 4) +
    'px;top:' +
    clamp(y - s - 8, 20, vp.H - s - 4) +
    'px';
  lens.appendChild(glass);
  const a = glass.getContext('2d');
  a.scale(2, 2);
  a.translate(s / 2, s / 2);
  for (const q of bin.nearby(p.x, p.y)) {
    if (Math.abs(q.x - p.x) * mag < 70 && Math.abs(q.y - p.y) * mag < 70)
      stone(a, (q.x - p.x) * mag, (q.y - p.y) * mag, (q.d * mag) / 2, q.color);
  }
  a.strokeStyle = '#bb9aff';
  a.lineWidth = 1.5;
  a.beginPath();
  a.moveTo(-50, 0);
  a.lineTo(50, 0);
  a.moveTo(0, -50);
  a.lineTo(0, 50);
  a.stroke();
  if (!edit && suggestion?.xy) {
    a.globalAlpha = 0.7;
    stone(
      a,
      (suggestion.xy[0] - p.x) * mag,
      (suggestion.xy[1] - p.y) * mag,
      (sizes[brush.ss] * mag) / 2,
      brush.color
    );
  }
}
let hoverCache4 = null;
function hoverBin4() {
  return (hoverCache4 ??= stoneBins4(all()));
}
function drawRefresh4() {
  hoverCache4 = null;
  if (!seamOpen4() && tool !== 'pan') seam4 = null;
  if (!drawing4() || brush.kind !== 'dot') dotBatch4 = null;
}
function validateDraw4(o) {
  if (o.stoneEdits20 !== undefined && !canvasGeometry20.validEdits(o.stoneEdits20, sizes))
    throw Error('Ogiltiga stenändringar');
  if (
    (o.sizeOverride20 !== undefined && typeof o.sizeOverride20 !== 'boolean') ||
    (o.sourceSS20 !== undefined && !Object.hasOwn(sizes, o.sourceSS20))
  )
    throw Error('Ogiltig stenstorlek');
  if (!o.row4) return;
  const list = (a, count = 2, max = 10000) =>
    Array.isArray(a) &&
    a.length <= max &&
    a.every(
      (v) => Array.isArray(v) && v.length === count && v.every((n) => Number.isFinite(n) && Math.abs(n) < 1e6)
    );
  const path = (a) => list(a) && a.length > 0;
  if (
    o.type !== 'stroke' ||
    !path(o.path) ||
    !path(o.rawLine) ||
    !Array.isArray(o.more4) ||
    o.more4.length > 2 ||
    !o.more4.every(path) ||
    !Object.hasOwn(drawNames, o.penMode) ||
    !Number.isFinite(o.bend) ||
    !Number.isFinite(o.smooth) ||
    (o.back4 && !path(o.back4)) ||
    (o.gaps4 && !list(o.gaps4, 3, 20000)) ||
    (o.manual4 && !list(o.manual4, 3, 20000)) ||
    (o.jumps4 && !list(o.jumps4, 4, 20000))
  )
    throw Error('Ogiltig stenrad');
  if (o.seam4) {
    const t = o.seam4;
    if (
      o.rawLine.length !== 3 ||
      ![1, 2].includes(t.rows4) ||
      ![-1, 1].includes(t.side4) ||
      !Number.isFinite(t.edge4) ||
      !Number.isFinite(t.curve4) ||
      (t.baseline && !path(t.baseline)) ||
      !Array.isArray(t.guards) ||
      t.guards.length > 2400 ||
      t.guards.some((g) => !Array.isArray(g) || !list([g.slice(0, 3)], 3) || typeof g[3] !== 'string')
    )
      throw Error('Ogiltig söm');
  }
}

function seamAllowed4(o) {
  const d = sizes[o.ss],
    a = o.seam4,
    limit = Math.max(d / 2 + 0.508, a.edge4 - 0.05) ** 2;
  const guard = stoneBins4(a.guards.map(([x, y, r]) => ({ x: x * o.w, y: y * o.h, d: 2 * r })));
  const line = a.baseline?.map(([x, y]) => [x * o.w, y * o.h]) || [];
  return ([x, y]) => {
    if (guard.clearance(x, y, d) > 0) return false;
    for (let i = 1; i < line.length; i++) {
      const [u, v] = line[i - 1],
        [a, b] = line[i],
        dx = a - u,
        dy = b - v;
      const t = clamp(((x - u) * dx + (y - v) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      if ((x - u - t * dx) ** 2 + (y - v - t * dy) ** 2 < limit) return false;
    }
    return true;
  };
}
function respaceSeam4(o, key, value) {
  const xy = o.rawLine.map(([x, y]) => [x * o.w, y * o.h]),
    newSS = key === 'ss' ? value : o.ss;
  const { paths, baseline } = seamCurve4(xy, { ...o.seam4, ss: newSS, gap: o.gap, [key]: value });
  const { x, y, w, h, norm } = rowFrame4(paths, sizes[newSS]);
  if (w > 1200 || h > 1200) return toast('Ändringen gör sömmen för stor.');
  const [path, ...more4] = paths.map((arr) => arr.map(norm));
  o.path = path;
  o.more4 = more4;
  o.rawLine = xy.map(norm);
  o[key] = value;
  o.seam4.guards = o.seam4.guards.map(([a, b, r, id]) => [...norm([a * o.w, b * o.h]), r, id]);
  o.seam4.baseline = baseline.map(norm);
  if (o.jumps4) o.jumps4 = o.jumps4.map(([j, t, dx, dy]) => [j, t, (dx * o.w) / w, (dy * o.h) / h]);
  [o.x, o.y] = world(o, x, y);
  o.w = w;
  o.h = h;
  o.pts = geometry(o).map(([x, y]) => [x / w, y / h]);
}
