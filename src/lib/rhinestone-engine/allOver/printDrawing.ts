// Artwork coordinates are multiples of one centre spacing. Sample AFTER transforms,
// so a larger drawing gets more holes of the same diameter.
type XY = [number, number];
type Sink = (x: number, y: number, accent?: boolean) => void;
const tau = Math.PI * 2;
export function pen(dot: Sink, scaleFactor = 1) {
  function local(x: number, y: number, scale = 1, angle = 0, mirror = false): ReturnType<typeof pen> {
    const c = Math.cos(angle) * scale,
      s = Math.sin(angle) * scale;
    return pen((u, v, a) => {
      if (mirror) u = -u;
      dot(x + c * u - s * v, y + s * u + c * v, a);
    }, scaleFactor * scale);
  }
  // Sample a linear or cubic spline at equal travel distances. Pin endpoints.
  function path(start: XY, ...segments: (XY | [number, number, number, number, number, number])[]) {
    const pts: XY[] = [start];
    for (const seg of segments) {
      if (seg.length === 2) pts.push(seg);
      else {
        const [x, y] = pts[pts.length - 1];
        const [a, b, c, d, e, f] = seg;
        for (let i = 1; i <= 40; i++) {
          const t = i / 40,
            u = 1 - t;
          pts.push([
            x * u ** 3 + 3 * a * t * u * u + 3 * c * t * t * u + e * t ** 3,
            y * u ** 3 + 3 * b * t * u * u + 3 * d * t * t * u + f * t ** 3,
          ]);
        }
      }
    }
    const arc = [0];
    for (let i = 1; i < pts.length; i++)
      arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const len = arc[arc.length - 1];
    if (!len) return;
    const steps = Math.max(1, Math.floor(len * scaleFactor + 0.12));
    let j = 1;
    for (let i = 0; i <= steps; i++) {
      const target = (len * i) / steps;
      while (j < arc.length - 1 && arc[j] < target) j++;
      const f = (target - arc[j - 1]) / (arc[j] - arc[j - 1] || 1);
      const [x, y] = pts[j - 1];
      dot(x + (pts[j][0] - x) * f, y + (pts[j][1] - y) * f);
    }
  }
  function ring(x: number, y: number, r: number, n = Math.max(3, Math.floor(tau * r * scaleFactor))) {
    for (let i = 0; i < n; i++) dot(x + r * Math.sin((tau * i) / n), y - r * Math.cos((tau * i) / n));
  }
  function star(r: number, n = 5, inner = 0.46) {
    const p = (i: number): XY => [
      Math.sin((i * Math.PI) / n) * r * (i % 2 ? inner : 1),
      -Math.cos((i * Math.PI) / n) * r * (i % 2 ? inner : 1),
    ];
    for (let i = 0; i < 2 * n; i++) path(p(i), p(i + 1));
  }
  function heart() {
    for (const flip of [true, false]) local(0, 0, 1, 0, flip).path([0, -2.5], [3, -7, 7, -2.5, 4, 1], [0, 5]);
  }
  function flower() {
    dot(0, 0);
    ring(0, 0, 1.3, 7);
    for (let i = 0; i < 6; i++) local(0, 0, 1, (tau * i) / 6).path([-0.6, -2.4], [-3.4, -6.8, 3.4, -6.8, 0.6, -2.4]);
  }
  function butterfly() {
    path([0, -3], [0, 4]);
    for (const flip of [true, false]) {
      const p = local(0, 0, 1, 0, flip);
      p.path([0, -3], [0.4, -5, 1, -5, 1.7, -5.7]);
      p.path([0, -1.7], [9, -11, 10, -1, 4, 0], [9, 4, 3, 10, 0, 2]);
      p.path([0, 1], [2, 0], [4, 0]);
      p.path([2, -1.4], [5, -3.6]);
      p.path([1.6, 1.8], [3.6, 3.6]);
      p.dot(5, 2);
    }
  }
  function paisley() {
    path([9, -4], [5, -7, -1, -7, -5, -4.8], [-12, -1, -8.5, 7, -2, 6], [4, 5, 1, -3, 6, -3], [9, -4]);
    path([5, -4.5], [0, -4, -1, 7, -6, 2.7], [-10, -1, -3, -6, 5, -4.5]);
    ring(-4, 0, 1.65);
    dot(-4, 0);
    path([-0.8, 4], [2, 2, 1, -1, 3, -2]);
    path([3.2, 3], [6, 0, 10, 3, 7, 5], [5, 6, 4.5, 3.5, 6, 3.4]);
  }
  return { scaleFactor, dot, local, path, ring, star, heart, flower, butterfly, paisley };
}
export type Pen = ReturnType<typeof pen>;

export function drawPocket(p: Pen, id: string) {
  if (id === 'monarch') {
    p.local(0, -1, 1.43).butterfly();
    for (const side of [-1, 1]) p.local(side * 8, 6, 0.83).star(2.6, 4, 0.28);
  } else if (id === 'comet') {
    p.local(2, -3, 1, 0.28).star(8);
    p.local(2, -3, 1, 0.28).star(4.5);
    for (let i = 0; i < 3; i++) p.path([-11, -5 + i * 2], [-7, 6 + i * 2, 4, 3 + i * 2, 9, -2 + i * 2]);
    p.local(-8, -8).star(2.8, 4, 0.25);
  } else if (id === 'western') {
    p.local(0, -4).star(6);
    p.local(0, -4).star(3);
    for (const flip of [true, false]) {
      const h = p.local(0, 0, 1, 0, flip);
      for (const y of [5, 7.2, 9.4]) h.path([0, y], [3, y - 5, 7, y - 2, 11, y - 9]);
      h.path([10, -9], [10, -6]);
      h.dot(10, -11);
    }
  } else if (id === 'ribbon') {
    p.ring(0, -3, 1.7);
    p.dot(0, -3);
    for (const flip of [true, false]) {
      const h = p.local(0, 0, 1, 0, flip);
      h.path([1, -4], [7, -12, 10, -10, 10, -5], [11, 1, 6, 1, 1, -2]);
      h.path([2, -3], [5, -5, 9, -6, 9, -3], [9, -1, 5, -2, 2, -3]);
      h.path([0.5, -1], [2, 6, 9, 3, 8, 9], [5, 7], [3, 10], [4, 6, 0, 4, 0, 0]);
    }
  } else if (id === 'pocket-paisley') {
    p.local(-2, 1, 1.04, -0.83).paisley();
    p.local(6, 5, 0.79).flower();
    p.local(-7, -7).star(3, 4, 0.35);
  } else {
    p.local(0, 2, 0.97).heart();
    p.local(0, 2, 0.6).heart();
    for (const flip of [true, false]) {
      const h = p.local(0, 0, 1, 0, flip);
      h.path([1, -2], [3, -8, 8, -5, 11, -10], [11, -6, 10, -4, 6, -3]);
      h.path([11, -6], [11, -1, 8, -1, 6, -0.6]);
      h.path([10, -2], [10, 1, 7, 2, 6, 2]);
      h.path([9, 1], [8, 4, 6, 4, 4, 4]);
    }
  }
}

// Four identical turns make the border meet at each corner. Reduce detail on small cloths.
export function drawBandana(p: Pen, side: number) {
  const half = side / 2;
  const band = side * 0.205;
  const rail = side >= 98 ? 4 : 2;
  const inner = half - band;
  const count = Math.max(3, Math.round((side - 2 * band) / 19));
  const stride = (2 * inner) / count;
  for (let turn = 0; turn < 4; turn++) {
    const q = p.local(0, 0, 1, (turn * Math.PI) / 2);
    for (const d of [half, half - rail, inner, inner + rail]) {
      q.path([-d, -d], [d, -d]);
    }
    for (const d of [half - rail / 2, inner + rail / 2]) {
      const n = Math.floor((d * 2) / rail);
      for (let i = 0; i < n; i++) {
        const x = -d + ((i + 0.5) * 2 * d) / n;
        if (rail === 4) q.ring(x, -d, 1.09, 4);
        else q.dot(x, -d);
      }
    }
    const y = -(half + inner) / 2;
    const size = Math.min(stride / 19, (band - 2 * rail - 1) / 13);
    const corner = q.local(y, y, (band - 2 * rail) / 21, -Math.PI / 4);
    corner.paisley();
    for (let i = 0; i < count; i++) {
      const x = -inner + stride * (i + 0.5);
      q.local(x, y, size, i % 2 ? Math.PI : 0).paisley();
      if (i > 0 && stride - 17*size > 3.7) q.ring(x - stride / 2, y, 1.12, 6);
    }
  }
  const cols = side >= 108 ? 5 : 3;
  const step = (inner * 2 - 2) / cols;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < cols; j++) {
      const q = p.local((i - (cols - 1) / 2) * step, (j - (cols - 1) / 2) * step, step / 15, (i + j) % 2 ? -0.72 : 0.72);
      q.path([0, -5], [-8, 6, 8, 6, 0, -5]);
      q.ring(0, 0, 1.28, 6);
      q.dot(0, 0);
      for (const s of [-1, 1]) q.local(0, 0, 1, 0, s === 1).path([1, -5], [6, 0, 4, 3, 1, 4]);
      q.dot(0, 4.5);
    }
}
