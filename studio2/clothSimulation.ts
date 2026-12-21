/** A hanging cloth proxy for the preview. All distances are in millimetres. */
type ClothOptions = { width: number; height: number; kind: 'tee' | 'hoodie' | 'jeans' };

const hz = 120;
const dt2 = 1 / (hz * hz);
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function createClothSimulation({ width, height, kind }: ClothOptions) {
  if (!(width > 0 && height > 0 && Number.isFinite(width + height))) {
    throw new RangeError('Plagget behöver en positiv bredd och höjd i mm.');
  }

  // The drawing mesh can be very dense. Solve a coarser sheet once, then
  // interpolate the same deformation for fabric, stitching and stones.
  const jeans = kind === 'jeans';
  const columns = jeans ? 12 : 18;
  const rows = jeans ? 22 : 16;
  const split = jeans ? 6 : rows;
  const middle = columns / 2;
  const stride = columns + 1;
  const mainNodes = stride * (rows + 1);
  const count = mainNodes + rows - split;
  const fixedEnd = stride * 4;
  // xyz plus a spring for the small air pocket between the two panels.
  const rest = new Float64Array(count * 4);
  const pos = new Float64Array(rest.length);
  const prev = new Float64Array(rest.length);
  const offset = new Float32Array(rest.length);
  const cells = new Uint16Array(rows * columns * 4);
  const links: number[] = [];
  const bends: number[] = [];

  // The two in-seam vertices coincide at rest but no constraint crosses
  // between the legs below the crotch. They share the entire upper panel.
  function node(x: number, y: number, right: boolean) {
    return 4 * (right && x === middle && y > split ? mainNodes + y - split - 1 : y * stride + x);
  }
  for (let n = 0; n < count; n++) {
    const x = n < mainNodes ? n % stride : middle;
    const y = n < mainNodes ? Math.floor(n / stride) : split + 1 + n - mainNodes;
    const i = n * 4;
    rest[i] = width * (x / columns - 0.5);
    rest[i + 1] = height * (y / rows);
  }
  function link(a: number, b: number, shear = false) {
    const length = Math.hypot(rest[b] - rest[a], rest[b + 1] - rest[a + 1]);
    links.push(a, b, length, shear ? 1 : 0);
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const right = x >= middle;
      const a = node(x, y, right);
      const b = node(x + 1, y, right);
      const c = node(x, y + 1, right);
      const d = node(x + 1, y + 1, right);
      cells.set([a, b, c, d], 4 * (y * columns + x));
      link(a, c);
      link(c, d);
      link(a, d, true);
      link(b, c, true);
      if (y) bends.push(node(x, y - 1, right), a, c);
      if (x && !(x === middle && y >= split)) bends.push(node(x - 1, y + 1, right), c, d);
      if (x === columns - 1 || (x === middle - 1 && y >= split)) {
        link(b, d);
        if (y) bends.push(node(x + 1, y - 1, right), b, d);
      }
    }
  }

  let pending = 0;
  let tick = 0;
  function reset() {
    pending = tick = 0;
    pos.set(rest);
    prev.set(rest);
    offset.fill(0);
  }
  reset();

  function integrate(wind: number, stiffness: number) {
    const t = ++tick / hz;
    const damping = Math.exp(-(3.4 + 1.4 * stiffness) / hz);
    const gravity = 9810;
    const pressure = gravity * wind * (jeans ? 0.139 : kind === 'hoodie' ? 0.16 : 0.2);
    const lateral = 0.24 * Math.sin(t * 2.45 + 0.7);
    const restoring = stiffness * stiffness * 12;

    for (let i = fixedEnd; i < pos.length; i += 4) {
      const u = rest[i] / width;
      const v = rest[i + 1] / height;
      const leg = jeans ? clamp01((v * rows - split) / (rows - split)) : 0;
      const branch = u > 0 || i >= 4 * mainNodes ? leg : -leg;
      // Travelling gusts drive acceleration, never vertex positions.
      const gust =
        0.16 +
        0.78 * Math.sin(2.2 * t - 0.9 * v + u + 0.6) +
        0.43 * Math.sin(4.6 * t - 3.8 * v - 4.5 * u + 2.1 * branch) +
        0.29 * Math.sin(8.7 * t - 7 * v + 9 * u + 3 * branch);
      const x = pos[i],
        y = pos[i + 1],
        z = pos[i + 2],
        air = pos[i + 3];
      const dx = x - rest[i];
      pos[i] += (x - prev[i]) * damping + dt2 * (pressure * lateral - restoring * dx);
      pos[i + 1] += (y - prev[i + 1]) * damping + dt2 * gravity;
      pos[i + 2] += (z - prev[i + 2]) * damping + dt2 * (pressure * gust - restoring * z);
      const seam = (1 - 4 * u * u) * (1 - leg * Math.max(0, 1 - 6 * Math.abs(u)));
      pos[i + 3] += (air - prev[i + 3]) * 0.84 + dt2 * (seam * pressure * Math.abs(gust) - 320 * air);
      prev[i] = x;
      prev[i + 1] = y;
      prev[i + 2] = z;
      prev[i + 3] = air;

      // Long-range inextensibility from the support prevents cumulative
      // gravity stretch even with only a few local solver passes.
      const rx = pos[i] - rest[i],
        ry = pos[i + 1],
        rz = pos[i + 2];
      const limit = rest[i + 1] / Math.sqrt(rx * rx + ry * ry + rz * rz);
      if (limit < 1) {
        pos[i] = rest[i] + limit * rx;
        pos[i + 1] = limit * ry;
        pos[i + 2] = limit * rz;
      }
    }
  }

  // Position-based dynamics. Equal masses share the distance correction;
  // the top row has zero inverse mass and is never updated.
  function project(stiffness: number) {
    const shear = 0.46 + 0.45 * stiffness;
    const bend = 0.025 + 0.27 * stiffness;
    for (let pass = 0; pass < 4; pass++) {
      for (let edge = 0; edge < links.length; edge += 4) {
        const k = pass % 2 ? links.length - 4 - edge : edge;
        const a = links[k],
          b = links[k + 1];
        const x = pos[b] - pos[a],
          y = pos[b + 1] - pos[a + 1],
          z = pos[b + 2] - pos[a + 2];
        const length = Math.sqrt(x * x + y * y + z * z);
        if (!length) continue;
        const free = a >= fixedEnd;
        const scale = (1 - links[k + 2] / length) * (links[k + 3] ? shear : 1) * (free ? 0.5 : 1);
        if (free) {
          pos[a] += scale * x;
          pos[a + 1] += scale * y;
          pos[a + 2] += scale * z;
        }
        pos[b] -= scale * x;
        pos[b + 1] -= scale * y;
        pos[b + 2] -= scale * z;
      }
      // Penalise curvature in warp and weft. The gradient of the second
      // difference is (1,-2,1), with squared norm 6 or 5 at a pinned end.
      for (let k = 0; k < bends.length; k += 3) {
        const a = bends[k],
          b = bends[k + 1],
          c = bends[k + 2];
        const free = a >= fixedEnd;
        const weight = bend / (free ? 6 : 5);
        for (let j = 0; j < 3; j++) {
          const delta = weight * (pos[a + j] - 2 * pos[b + j] + pos[c + j]);
          if (free) pos[a + j] -= delta;
          pos[b + j] += 2 * delta;
          pos[c + j] -= delta;
        }
      }
    }
  }

  function step(dt: number, wind: number, stiffness: number) {
    if (!(dt > 0 && Number.isFinite(dt))) return;
    wind = Number.isFinite(wind) ? clamp01(wind) : 0;
    stiffness = Number.isFinite(stiffness) ? clamp01(stiffness) : 0.6;
    // Keep fractional time at high refresh rates. Discard excess wall time
    // after a suspended tab rather than running thousands of catch-up steps.
    pending += Math.min(dt, 0.1) * hz;
    const ticks = Math.floor(pending + 1e-9);
    if (!ticks) return;
    pending -= ticks;
    for (let n = 0; n < ticks; n++) {
      integrate(wind, stiffness);
      project(stiffness);
    }
    for (let i = fixedEnd; i < pos.length; i++) offset[i] = pos[i] - rest[i];
  }

  // Allocation-free bilinear interpolation in material space. Both panels
  // share motion, with opposite air offsets along the front (+z) axis.
  function sample(x: number, y: number, side: number, out: Float32Array) {
    const u = clamp01(x / width + 0.5) * columns;
    const v = clamp01(y / height) * rows;
    const col = Math.min(Math.floor(u), columns - 1);
    const row = Math.min(Math.floor(v), rows - 1);
    const k = 4 * (row * columns + col);
    const a = cells[k],
      b = cells[k + 1],
      c = cells[k + 2],
      d = cells[k + 3];
    const s = u - col,
      t = v - row;
    const wa = (1 - s) * (1 - t),
      wb = s * (1 - t),
      wc = (1 - s) * t,
      wd = s * t;
    for (let j = 0; j < 3; j++) {
      out[j] = wa * offset[a + j] + wb * offset[b + j] + wc * offset[c + j] + wd * offset[d + j];
    }
    out[2] += side * (wa * offset[a + 3] + wb * offset[b + 3] + wc * offset[c + 3] + wd * offset[d + 3]);
  }

  return { step, sample, reset };
}
