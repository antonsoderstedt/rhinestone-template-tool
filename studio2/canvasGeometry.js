// All coordinates in this module are in millimetres. A selection is a list of
// independent units. Members of a group always receive the same translation.
const canvasGeometry20 = (() => {
  const epsilon = 1e-7;
  const size = (axis) => (axis === 'x' ? 'w' : 'h');
  const low = (box, axis) => box[axis] - box[size(axis)] / 2;
  const high = (box, axis) => box[axis] + box[size(axis)] / 2;

  function box(items) {
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (const o of items) {
      const angle = ((o.a || 0) * Math.PI) / 180;
      const c = Math.abs(Math.cos(angle)),
        s = Math.abs(Math.sin(angle));
      const halfW = (o.w * c + o.h * s) / 2,
        halfH = (o.w * s + o.h * c) / 2;
      left = Math.min(left, o.x - halfW);
      right = Math.max(right, o.x + halfW);
      top = Math.min(top, o.y - halfH);
      bottom = Math.max(bottom, o.y + halfH);
    }
    return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top };
  }

  function units(items) {
    const groups = new Map();
    for (const o of items) {
      if (o.hidden) continue;
      const key = o.group || o;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
    }
    return [...groups.values()].map((members) => ({ ...box(members), members }));
  }

  function arrange(items, area, action, requestedGap) {
    const parts = units(items);
    if (!parts.length || items.some((o) => o.locked || o.hidden)) return { error: 'locked' };
    const shifts = [];
    let gap;
    if (action === 'middle') {
      const b = box(parts);
      shifts.push({ members: items, x: area.x - b.x, y: area.y - b.y });
    } else if (action === 'spaceX' || action === 'spaceY') {
      const axis = action === 'spaceX' ? 'x' : 'y';
      const auto = requestedGap === undefined;
      if (parts.length < (auto ? 3 : 2)) return { error: 'count' };
      parts.sort((a, b) => a[axis] - b[axis]);
      // Automatic mode fixes the two outside objects. Explicit mode fixes the
      // first one and expands or contracts the rest of the line.
      const free =
        high(parts.at(-1), axis) - low(parts[0], axis) - parts.reduce((sum, item) => sum + item[size(axis)], 0);
      gap = auto ? free / (parts.length - 1) : requestedGap;
      if (!Number.isFinite(gap) || gap < -epsilon) return { error: 'overlap' };
      gap = Math.max(0, gap);
      let start = high(parts[0], axis) + gap;
      for (const part of parts.slice(1, auto ? -1 : undefined)) {
        shifts.push({ members: part.members, x: 0, y: 0, [axis]: start - low(part, axis) });
        start += part[size(axis)] + gap;
      }
    } else if (/^align[0-5]$/.test(action)) {
      const i = Number(action.at(-1)),
        axis = i < 3 ? 'x' : 'y';
      const outer = parts.length === 1 ? area : box(parts);
      for (const part of parts) {
        const target = outer[axis] + (((i % 3) - 1) * (outer[size(axis)] - part[size(axis)])) / 2;
        shifts.push({ members: part.members, x: 0, y: 0, [axis]: target - part[axis] });
      }
    } else return { error: 'action' };
    return { gap, shifts: shifts.filter((s) => Math.abs(s.x) > epsilon || Math.abs(s.y) > epsilon) };
  }

  // Match a gap on either side of an existing pair, or split the available
  // room between two neighbours. Only objects in the same row/column count.
  function equalGaps(moving, others, axis, tolerance, consider) {
    const cross = axis === 'x' ? 'y' : 'x';
    const before = [],
      after = [];
    for (const other of others) {
      if (high(other, cross) <= low(moving, cross) || low(other, cross) >= high(moving, cross)) continue;
      if (high(other, axis) <= low(moving, axis) + tolerance && other[axis] < moving[axis]) before.push(other);
      if (low(other, axis) >= high(moving, axis) - tolerance && other[axis] > moving[axis]) after.push(other);
    }
    before.sort((a, b) => high(b, axis) - high(a, axis));
    after.sort((a, b) => low(a, axis) - low(b, axis));
    const [left, prev] = before,
      [right, next] = after;
    const width = moving[size(axis)];
    function offer(start, gap, first, second) {
      if (gap < -epsilon) return;
      consider(start - low(moving, axis), 0, {
        axis,
        gap,
        spans: [
          [first, first + gap],
          [second, second + gap],
        ],
      });
    }
    if (left && right) {
      const end = high(left, axis),
        gap = (low(right, axis) - end - width) / 2;
      offer(end + gap, gap, end, end + gap + width);
    }
    if (prev) {
      const gap = low(left, axis) - high(prev, axis),
        start = high(left, axis) + gap;
      if (!right || start + width <= low(right, axis)) offer(start, gap, high(prev, axis), high(left, axis));
    }
    if (next) {
      const gap = low(next, axis) - high(right, axis),
        start = low(right, axis) - gap - width;
      if (!left || start >= high(left, axis)) offer(start, gap, start + width, high(right, axis));
    }
  }

  function snap(moving, others, areas, tolerance) {
    const result = { x: 0, y: 0, guides: [] };
    for (const axis of ['x', 'y']) {
      const from = [low(moving, axis), moving[axis], high(moving, axis)];
      let best;
      function consider(delta, rank, guide) {
        const distance = Math.abs(delta);
        if (
          distance > tolerance ||
          (best &&
            (distance > best.distance + epsilon ||
              (Math.abs(distance - best.distance) < epsilon && rank >= best.rank)))
        )
          return;
        best = { distance, rank, delta, guide };
      }
      for (const other of [...others, ...areas]) {
        const to = [low(other, axis), other[axis], high(other, axis)];
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 3; j++) {
            const delta = to[j] - from[i];
            if (Math.abs(delta) <= tolerance) consider(delta, i === j ? 1 : 2, { axis, value: to[j] });
          }
        }
      }
      equalGaps(moving, others, axis, tolerance, consider);
      if (best) {
        result[axis] = best.delta;
        result.guides.push(best.guide);
      }
    }
    return result;
  }

  function validEdits(edits, sizes) {
    const coord = (n) => Number.isFinite(n) && Math.abs(n) <= 1e6;
    const path = (meta) =>
      meta &&
      Number.isInteger(meta.row) &&
      meta.row >= 0 &&
      Number.isFinite(meta.t) &&
      meta.t >= 0 &&
      meta.t <= 1 &&
      typeof meta.mirror === 'boolean';
    return (
      Array.isArray(edits) &&
      edits.length <= 20000 &&
      edits.every(
        (edit) =>
          edit &&
          coord(edit.u) &&
          coord(edit.v) &&
          (edit.row20 === undefined || path(edit.row20)) &&
          ((edit.x === undefined && edit.y === undefined) || (coord(edit.x) && coord(edit.y))) &&
          (edit.color === undefined || (/^#[0-9a-f]{6}$/i.test(edit.color) && typeof edit.color === 'string')) &&
          (edit.ss === undefined || (typeof edit.ss === 'string' && Object.hasOwn(sizes, edit.ss))) &&
          (edit.hidden === undefined || typeof edit.hidden === 'boolean')
      )
    );
  }

  // Resolve each edit once against its original anchor, never against a
  // previously moved result. A new pattern can regenerate its own stones.
  function editStones(points, o, sizes, diameters = sizes) {
    const pitch = sizes[o.ss] + o.gap;
    const cells = new Map(),
      claimed = new Map(),
      rows = new Map();
    const key = (x, y) => x + '/' + y;
    for (let i = 0; i < points.length; i++) {
      const meta = points[i].row4;
      if (meta) {
        const row = key(meta.row, meta.mirror);
        if (!rows.has(row)) rows.set(row, { n: meta.n, loop: meta.loop, entries: new Map() });
        rows.get(row).entries.set(Math.round(meta.t * meta.n), i);
      }
      const [x, y] = points[i];
      const bucket = key(Math.floor(x / pitch), Math.floor(y / pitch));
      if (!cells.has(bucket)) cells.set(bucket, []);
      cells.get(bucket).push(i);
    }
    for (const edit of o.stoneEdits20) {
      // Drawn rows carry an arc-length fraction. Follow it through bends,
      // mirrored rows and long moves, even when the point count changes.
      if (edit.row20) {
        const { row, t, mirror } = edit.row20;
        const line = rows.get(key(row, mirror));
        if (line) {
          const sample = Math.round(t * line.n);
          const at = line.entries.get(line.loop ? sample % line.n : sample);
          if (at !== undefined && !claimed.has(at)) claimed.set(at, edit);
        }
        continue;
      }
      const x = edit.u * o.w,
        y = edit.v * o.h;
      const cx = Math.floor(x / pitch),
        cy = Math.floor(y / pitch);
      let at = -1,
        distance = pitch + epsilon;
      for (let a = cx - 1; a <= cx + 1; a++)
        for (let b = cy - 1; b <= cy + 1; b++) {
          for (const i of cells.get(key(a, b)) || []) {
            if (claimed.has(i)) continue;
            const d = Math.hypot(points[i][0] - x, points[i][1] - y);
            if (d < distance) {
              at = i;
              distance = d;
            }
          }
        }
      if (at >= 0) claimed.set(at, edit);
    }

    const result = [],
      changed = [],
      stationary = [];
    const diameter = (p) => p[4] || diameters[p[3] || o.ss];
    let maxD = sizes[o.ss];
    for (let i = 0; i < points.length; i++) {
      const src = points[i],
        edit = claimed.get(i);
      if (edit?.hidden) continue;
      let p = src;
      if (edit || (!o.original && src[2])) {
        p = src.slice();
        if (src.row4) p.row4 = src.row4;
        p[2] = edit?.color || (o.original ? src[2] : undefined);
        if (edit) p.anchor20 = edit;
      }
      if (edit && (edit.x !== undefined || edit.ss)) {
        if (edit.x !== undefined) {
          p[0] = edit.x * o.w;
          p[1] = edit.y * o.h;
        }
        if (edit.ss) {
          p[3] = edit.ss;
          p[4] = undefined;
        }
        changed.push([p, src]);
      } else stationary.push(p);
      maxD = Math.max(maxD, diameter(p));
      result.push(p);
    }
    // Reflow can invalidate a previously free position. Keep the edits in
    // the project and show unmodified positions until the layout fits again.
    result.pending20 = o.stoneEdits20.length - claimed.size;
    if (changed.length) {
      cells.clear();
      const cell = maxD + 0.51;
      function place(p, check) {
        const x = Math.floor(p[0] / cell),
          y = Math.floor(p[1] / cell);
        if (check) {
          for (let a = x - 1; a <= x + 1; a++)
            for (let b = y - 1; b <= y + 1; b++) {
              for (const q of cells.get(key(a, b)) || []) {
                const min = (diameter(p) + diameter(q)) / 2 + 0.508;
                if (Math.hypot(p[0] - q[0], p[1] - q[1]) < min - epsilon) return false;
              }
            }
        }
        const bucket = key(x, y);
        if (!cells.has(bucket)) cells.set(bucket, []);
        cells.get(bucket).push(p);
        return true;
      }
      for (const p of stationary) place(p, false);
      if (changed.some(([p]) => !place(p, true))) {
        for (const [p, src] of changed) {
          p[0] = src[0];
          p[1] = src[1];
          p[3] = src[3];
          p[4] = src[4];
        }
        result.pending20 += changed.length;
        result.blocked20 = true;
      }
    }
    return result;
  }

  return { box, units, arrange, snap, validEdits, editStones };
})();
