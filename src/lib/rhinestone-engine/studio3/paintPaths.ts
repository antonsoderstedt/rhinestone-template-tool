import type { Part, XY } from './composition';

const tau = 2 * Math.PI;
type Curve = (t: number) => XY;
type Art = { rings: XY[][]; lines: XY[][] };
const polar = (angle: number, radius = 1) => ({ x: Math.sin(angle) * radius, y: -Math.cos(angle) * radius });
const steps = (n: number, f: Curve, open = false) =>
  Array.from({ length: n + Number(open) }, (_, i) => f(i / n));
const ellipse = (rx = 1, ry = 1, cx = 0, cy = 0) =>
  steps(128, (t) => ({ x: cx + rx * Math.sin(tau * t), y: cy - ry * Math.cos(tau * t) }));

// Coordinate-wise monotone Hermite interpolation passes through the control
// points without swinging outside the box at a tight turn. Close loops once.
function spline(points: XY[], closed: boolean) {
  const n = points.length;
  const get = (i: number) => points[closed ? (n + i) % n : Math.max(0, Math.min(n - 1, i))];
  const tangent = (a: number, b: number) => (a * b > 0 ? (2 * a * b) / (a + b) : 0);
  const result: XY[] = [];
  for (let i = 0; i < n - Number(!closed); i++) {
    const a = get(i - 1),
      b = get(i),
      c = get(i + 1),
      d = get(i + 2);
    const interpolate = (k: keyof XY, t: number) => {
      const delta = c[k] - b[k];
      const s = !closed && !i ? delta : tangent(b[k] - a[k], delta);
      const e = !closed && i + 2 === n ? delta : tangent(delta, d[k] - c[k]);
      return b[k] + delta * t * t * (3 - 2 * t) + t * (1 - t) * (s * (1 - t) - e * t);
    };
    result.push(...steps(24, (t) => ({ x: interpolate('x', t), y: interpolate('y', t) })));
  }
  if (!closed) result.push(points[n - 1]);
  return result;
}

function flower(turns: number, random: () => number): Art {
  const petals = turns < 3 ? 5 + turns : turns;
  const angle = ((random() - 0.5) * tau) / petals;
  const core = 0.15 + 0.09 * random();
  const twist = (random() - 0.5) * 0.66;
  const fullness = 0.79 + 0.16 * random();
  const rings = [ellipse(core, core)],
    lines: XY[][] = [];
  for (let i = 0; i < petals; i++) {
    const phase = angle + (tau * i) / petals;
    const reach = 0.89 + 0.11 * random();
    const start = core + 0.035;
    const point = (u: number, side: number) => {
      const a = phase + (Math.PI / petals) * (side + twist * (u - 0.5));
      return polar(a, start + (reach - start) * u);
    };
    rings.push(
      steps(64, (t) => {
        const u = (1 - Math.cos(tau * t)) / 2;
        return point(u, Math.sin(tau * t) * fullness * (1.1 - 0.25 * u));
      })
    );
    lines.push(steps(16, (t) => point(0.14 + t * 0.52, 0.08 * Math.sin(t * Math.PI)), true));
  }
  return { rings, lines };
}

function butterfly(turns: number, random: () => number): Art {
  const sweep = 0.09 + 0.22 * random();
  const waist = 0.42 + 0.1 * random();
  const tail = 0.76 + 0.24 * random();
  const rings = [ellipse(0.049, 0.55, 0, 0.09)],
    lines: XY[][] = [];
  // Separate upper/lower wings share an axis and have independent veins.
  // Keep the spaces around the abdomen and between wing panels cuttable.
  for (const side of [-1, 1]) {
    const p = (x: number, y: number) => ({ x: x * side, y });
    rings.push(
      spline(
        [
          p(0.07, -0.11),
          p(0.21, -0.36),
          p(0.59, -1 + sweep),
          p(0.93, -1),
          p(1, -0.77),
          p(0.92, -0.39),
          p(0.78, -0.15),
          p(waist, -0.048),
          p(0.14, -0.035),
        ],
        true
      )
    );
    rings.push(
      spline(
        [
          p(0.08, 0.03),
          p(waist, 0.007),
          p(0.76, -0.069),
          p(0.83, 0.13),
          p(0.73, 0.45),
          p(0.6, 0.58),
          p(0.48, tail),
          p(0.34, 0.74),
          p(0.19, 0.63),
        ],
        true
      )
    );
    lines.push(spline([p(0.012, -0.42), p(0.068, -0.71), p(0.19, -0.88), p(0.23, -0.8)], false));
    lines.push(spline([p(0.12, -0.115), p(0.48, -0.33), p(0.85, -0.83)], false));
    lines.push(spline([p(0.13, 0.09), p(0.35, 0.27), p(0.47, tail * 0.8)], false));
    for (let k = 1; k <= Math.min(4, Math.ceil(turns / 3)); k++) {
      const t = k / 5;
      lines.push(spline([p(0.2 + t * 0.46, -0.17 - 0.4 * t), p(0.48 + 0.35 * t, -0.15 - 0.13 * t)], false));
    }
    lines.push(steps(28, (t) => p(0.55 + 0.105 * Math.cos(tau * t), 0.21 + 0.126 * Math.sin(tau * t)), true));
  }
  return { rings, lines };
}

function leaf(turns: number, random: () => number): Art {
  const bend = (random() - 0.5) * 0.59;
  const vein = (t: number, side = 0) => {
    const shape = Math.sin(Math.PI * t);
    return { x: bend * shape + side * shape ** 0.78 * (0.76 + 0.46 * t), y: t * 2 - 1 };
  };
  const outline = steps(64, (t) => vein(t, 1)).concat(steps(64, (t) => vein(1 - t, -1)));
  const lines = [steps(32, (t) => vein(t), true)];
  const pairs = Math.min(7, turns);
  for (let i = 0; i < pairs; i++) {
    const u = (i + 1) / (pairs + 1);
    for (const side of [-1, 1]) {
      lines.push(steps(12, (t) => vein(0.19 + 0.73 * u - 0.18 * t, side * t * 0.84), true));
    }
  }
  return { rings: [outline], lines };
}

/** Unit-box artwork. Only closed contours are returned for vinyl and masks.
 * Open ornament strokes are sampled separately for the rhinestone layer. */
export function paintPaths(part: Part, random: () => number): Art {
  const { kind, turns, points } = part;
  const ring = (outline: XY[]) => ({ rings: [outline], lines: [] });
  if (points?.length) {
    const controls = points.map(([x, y]) => ({ x: x / 50 - 1, y: y / 50 - 1 }));
    if (kind === 'path' || kind === 'flow') return { rings: [], lines: [spline(controls, false)] };
    if (kind === 'loop') return ring(spline(controls, true));
    if (kind === 'void' || kind === 'polygon') return ring(controls);
  }
  switch (kind) {
    case 'flower':
      return flower(turns, random);
    case 'leaf':
      return leaf(turns, random);
    case 'butterfly':
      return butterfly(turns, random);
    case 'heart':
      return ring(
        steps(160, (t) => {
          const a = tau * t;
          return {
            x: Math.sin(a) ** 3,
            y: (-13 * Math.cos(a) + 5 * Math.cos(2 * a) + 2 * Math.cos(3 * a) + Math.cos(4 * a)) / 16,
          };
        })
      );
    case 'moon': {
      const cut = 0.53 + random() * 0.28;
      const edge = Math.PI * 0.64;
      const outer = steps(96, (t) => {
        const u = (2 * t - 1) * edge;
        return { x: -Math.cos(u), y: Math.sin(u) };
      });
      return ring(
        outer.concat(
          steps(64, (t) => ({
            x: -Math.cos(edge) - cut * Math.sin(Math.PI * t),
            y: Math.sin(edge) * Math.cos(Math.PI * t),
          }))
        )
      );
    }
    case 'cross': {
      const width = 0.21 + random() * 0.2;
      const arm = 0.16 + random() * 0.12;
      const high = -0.23;
      const half = [
        [width, -1],
        [width, high - arm],
        [1, high - arm],
        [1, high + arm],
        [width, high + arm],
        [width, 1],
      ];
      return ring(half.concat([...half].reverse().map(([x, y]) => [-x, y])).map(([x, y]) => ({ x, y })));
    }
    case 'diamond':
      return ring(steps(4, (t) => polar(tau * t)));
    case 'polygon':
      return ring(steps(Math.max(3, turns), (t) => polar(tau * t)));
    case 'star': {
      const rays = turns < 3 ? 5 : turns;
      const pinch = 0.32 + 0.18 * random();
      return ring(Array.from({ length: rays * 2 }, (_, i) => polar((i * Math.PI) / rays, i % 2 ? pinch : 1)));
    }
    case 'circle':
    case 'loop':
    case 'void':
      return ring(ellipse());
    case 'path':
    case 'flow': {
      const phase = tau * random();
      const lean = random() * 0.26 + 0.05;
      return {
        rings: [],
        lines: [
          steps(
            80 * turns,
            (t) => {
              const a = t * tau * turns + phase;
              const sway = (1 - lean) * Math.sin(a) + lean * Math.sin(a * 0.5 + t * Math.PI);
              return { x: sway, y: t * 2 - 1 };
            },
            true
          ),
        ],
      };
    }
    case 'spiral': {
      const phase = tau * random();
      const lines = [steps(112 * turns, (t) => polar(phase + tau * turns * t, t), true)];
      if (part.fill === 'double') lines.push(lines[0].map((p) => ({ x: -p.x, y: -p.y })));
      return { rings: [], lines };
    }
    case 'radial': {
      // A phase in whole vertices preserves the axis extrema of the ellipse.
      const rings = Array.from({ length: turns }, (_, i) => {
        const phase = Math.floor(192 * random()) / 192;
        return steps(192, (t) => polar(tau * (t + phase), (turns - i) / turns));
      });
      return { rings, lines: [] };
    }
    case 'field':
    case 'scatter':
      return { rings: [], lines: [] };
  }
}
