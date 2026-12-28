import type { Point } from '../spacing';

// Original centre lines. Numbers are (right, up) in drawing units. A pair is
// a corner, Q adds a quadratic handle before the next corner, / lifts the
// pen and * selects the broad nib. A and V have independent stress axes.
const capitals: Record<string, string> = {
  A: '0 0 5 14 / *5 14 10 0 / 2 5 8 5',
  B: '*0 0 0 14 / 0 14 5 14 Q9 14 9 10.5 Q9 7 5 7 0 7 / 5 7 Q10 7 10 3.5 Q10 0 5 0 0 0',
  C: '10 12 Q8 14 6 14 Q0 14 0 7 Q0 0 6 0 Q8 0 10 2',
  D: '*0 0 0 14 / 0 14 4 14 Q11 14 11 7 Q11 0 4 0 0 0',
  E: '*0 0 0 14 / 9 14 0 14 / 0 7 7 7 / 0 0 9 0',
  F: '*0 0 0 14 / 9 14 0 14 / 0 7 7 7',
  G: '11 12 Q9 14 6 14 Q0 14 0 7 Q0 0 6 0 Q9 0 11 2 11 6 7 6',
  H: '*0 0 0 14 / *10 0 10 14 / 0 7 10 7',
  I: '*2 0 2 14 / 0 0 5 0 / 0 14 5 14',
  J: '*6 14 6 4 Q6 0 3 0 / 3 0 Q0 0 0 3 / 3 14 8 14',
  K: '*0 0 0 14 / 1 5 10 14 / *4 8 10 0',
  L: '*0 14 0 0 / 0 0 9 0',
  M: '0 0 0 14 / *0 14 6 1 / 6 1 12 14 / *12 14 12 0',
  N: '0 0 0 14 / *0 14 10 0 / 10 0 10 14',
  O: '6 14 Q0 14 0 7 Q0 0 6 0 Q12 0 12 7 Q12 14 6 14',
  P: '*0 0 0 14 / 0 14 5 14 Q10 14 10 10 Q10 6 5 6 0 6',
  Q: '6 14 Q0 14 0 7 Q0 0 6 0 Q12 0 12 7 Q12 14 6 14 / *7 4 Q9 0 13 -2',
  R: '*0 0 0 14 / 0 14 5 14 Q10 14 10 10 Q10 6 5 6 0 6 / *5 6 10 0',
  S: '9 12 Q7 14 5 14 Q0 14 0 10.5 Q0 8 5 7 Q10 6 10 3.5 Q10 0 5 0 Q2 0 0 2',
  T: '*5 14 5 0 / 0 14 11 14',
  U: '*0 14 0 5 / 0 5 Q0 0 5 0 Q10 0 10 5 10 14',
  V: '*0 14 5 0 / 5 0 10 14',
  W: '*0 14 4 0 / 4 0 8 12 / *8 12 12 0 / 12 0 16 14',
  X: '*0 14 10 0 / 10 14 0 0',
  Y: '*0 14 5 7 5 0 / 5 7 10 14',
  Z: '0 14 10 14 / *10 14 0 0 / 0 0 10 0',
};
const bowl = '4 9 Q0 9 0 4.5 Q0 0 4 0 Q8 0 8 4.5 Q8 9 4 9';
const small: Record<string, string> = {
  a: bowl + ' / *8 9 8 0',
  b: '*0 14 0 0 / ' + bowl,
  c: '8 8 Q6 9 4 9 Q0 9 0 4.5 Q0 0 4 0 Q6 0 8 1',
  d: '*8 14 8 0 / ' + bowl,
  e: '0 5 8 5 Q8 9 4 9 Q0 9 0 4.5 Q0 0 4 0 Q6 0 8 1',
  f: '*2 0 2 11 Q2 14 5 14 / 0 9 6 9',
  g: bowl + ' / *8 9 8 0 / 8 0 Q8 -4 4 -4 Q2 -4 0 -3',
  h: '*0 14 0 0 / 1 6 Q2 9 5 9 Q8 9 8 6 / *8 6 8 0',
  i: '*0 9 0 0 / 0.5 12',
  j: '*2 9 2 0 / 2 0 Q2 -4 -1 -4 / 2.5 12',
  k: '*0 14 0 0 / 1 3 8 9 / *3.5 5 8 0',
  l: '*0 14 0 3 / 0 3 Q0 0 3 0',
  m: '*0 9 0 0 / 1 6 Q2 9 4 9 Q6 9 6 6 / *6 6 6 0 / 7 6 Q8 9 10 9 Q13 9 13 6 / *13 6 13 0',
  n: '*0 9 0 0 / 1 6 Q2 9 5 9 Q8 9 8 6 / *8 6 8 0',
  o: bowl,
  p: '*0 9 0 -4 / ' + bowl,
  q: '*8 9 8 -4 / ' + bowl,
  r: '*0 9 0 0 / 1 6 Q2 9 6 9',
  s: '7 8 Q6 9 4 9 Q0 9 0 6.5 Q0 5 4 4.5 Q8 4 8 2 Q8 0 4 0 Q1 0 0 1',
  t: '*2 13 2 3 / 2 3 Q2 0 6 0 / 0 9 6 9',
  u: '*0 9 0 3 / 0 3 Q0 0 4 0 Q7 0 8 3 / *8 9 8 0',
  v: '*0 9 4 0 / 4 0 8 9',
  w: '*0 9 3 0 / 3 0 6 8 / *6 8 9 0 / 9 0 12 9',
  x: '*0 9 8 0 / 8 9 0 0',
  y: '0 9 4 0 / *8 9 4 0 / 4 0 Q2 -4 0 -4',
  z: '0 9 8 9 / *8 9 0 0 / 0 0 8 0',
};
const figures: Record<string, string> = {
  0: '4.5 14 Q0 14 0 7 Q0 0 4.5 0 Q9 0 9 7 Q9 14 4.5 14 / 3 4 6 10',
  1: '0 11 4 14 / *4 14 4 0 / 1 0 7 0',
  2: '0 10 Q0 14 5 14 Q9 14 9 10 / *9 10 Q9 8 0 0 / 0 0 10 0',
  3: '0 12 Q1 14 5 14 Q9 14 9 11 Q9 7 4 7 / 4 7 Q10 7 10 4 Q10 0 5 0 Q1 0 0 2',
  4: '*7 14 7 0 / 7 14 0 4 10 4',
  5: '9 14 1 14 0 7 Q2 9 5 9 Q10 9 10 4.5 Q10 0 5 0 Q2 0 0 2',
  6: '8 14 Q0 12 0 5 Q0 0 5 0 Q10 0 10 4 Q10 8 5 8 Q2 8 0 5',
  7: '0 14 10 14 / *10 14 3 0',
  8: '5 7 Q1 7 1 10.5 Q1 14 5 14 Q9 14 9 10.5 Q9 7 5 7 Q10 7 10 3.5 Q10 0 5 0 Q0 0 0 3.5 Q0 7 5 7',
  9: '2 0 Q10 2 10 9 Q10 14 5 14 Q0 14 0 10 Q0 6 5 6 Q8 6 10 9',
};

// Gala uses low bars, parallel uprights and a narrow arch rather than
// pointed A and V bowls. Initial uses wider proportions and full feet.
const gala: Record<string, string> = {
  A: '0 0 0 8 Q0 14 5 14 Q10 14 10 8 / *10 8 10 0 / 0 4 10 4',
  E: '9 14 0 14 / *0 14 0 0 / 0 0 9 0 / 0 5 6 5',
  F: '9 14 0 14 / *0 14 0 0 / 0 5 6 5',
  H: '*0 14 0 0 / *10 14 10 0 / 0 5 10 5',
  M: '*0 0 0 14 / 0 14 6 5 12 14 / *12 14 12 0',
  O: '5 14 Q0 14 0 9 0 5 Q0 0 5 0 Q10 0 10 5 10 9 Q10 14 5 14',
  V: '*0 14 0 9 5 0 / 5 0 10 9 10 14',
  W: '*0 14 0 6 / 0 6 Q0 0 5 0 Q8 0 8 5 8 10 8 5 Q8 0 12 0 Q16 0 16 6 16 14',
  a: '0 7 Q1 9 4 9 Q8 9 8 6 / *8 6 8 0 / 8 5 4 5 Q0 5 0 2 Q0 0 4 0 Q7 0 8 3',
};
const smoke: Record<string, string> = {
  A: '0 0 3 12 Q5 16 7 12 10 0 / 2 4 8 4',
  B: '0 0 0 11 Q0 14 5 14 Q10 14 10 11 Q10 7 4 7 Q12 7 12 3.5 Q12 0 5 0 0 0',
  H: '0 0 0 14 / 10 14 10 0 / 0 6 Q3 8 10 7',
  L: '1 14 1 5 Q1 0 6 0 Q10 0 11 2',
  M: '0 0 0 11 Q1 17 4 11 7 5 10 11 Q13 17 14 11 14 0',
  S: '10 11 Q10 14 5 14 Q0 14 0 11 Q0 8 5 7 Q11 6 11 3 Q11 0 5 0 Q0 0 0 3',
  T: '0 12 Q3 15 12 13 / 6 13 6 0',
  a: bowl + ' / 8 9 8 2 Q8 0 10 0',
  d: bowl + ' / 8 14 8 2 Q8 0 10 0',
  e: '0 4 Q8 5 8 7 Q8 9 5 9 Q0 9 0 4 Q0 0 5 0 Q7 0 9 2',
  i: '0 9 0 2 Q0 0 2 0 / 0 13',
  l: '0 14 0 3 Q0 0 3 0',
  y: '0 9 0 4 Q0 0 4 0 Q8 0 8 4 / 8 9 8 1 Q8 -4 4 -4 Q1 -4 0 -3',
};
const master = { ...capitals, ...small, ...figures };

type Style = 'gala' | 'smoke' | 'initial';
function trace(path: string, sx: number, sy: number) {
  const tokens = path.replaceAll('Q', 'Q ').split(' ');
  const pair = () => ({ x: Number(tokens.shift()) * sx, y: Number(tokens.shift()) * sy });
  const points = [pair()];
  while (tokens.length) {
    const a = points[points.length - 1];
    const curved = tokens[0] === 'Q';
    if (curved) tokens.shift();
    const b = pair(),
      c = curved ? pair() : b;
    const n = curved ? 32 : 1;
    for (let i = 1; i <= n; i++) {
      const t = i / n,
        u = 1 - t;
      points.push({
        x: a.x * u * u + 2 * u * t * b.x + t * t * c.x,
        y: a.y * u * u + 2 * u * t * b.y + t * t * c.y,
      });
    }
  }
  return points;
}

function positions(points: Point[]) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++)
    lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  const length = lengths[lengths.length - 1];
  if (!length) return points;
  // Reduce the count if a chord shortcuts a bend. Preserve both endpoints,
  // redistributing the difference over the stroke, to avoid a gap at the end.
  for (let count = Math.floor(length + 1e-7); count > 0; count--) {
    const placed = [points[0]];
    let at = 1;
    for (let i = 1; i <= count; i++) {
      const s = (i * length) / count;
      while (at + 1 < lengths.length && lengths[at] < s) at++;
      const a = points[at - 1],
        b = points[at];
      const t = (s - lengths[at - 1]) / (lengths[at] - lengths[at - 1]);
      const p = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
      if (Math.hypot(p.x - placed[i - 1].x, p.y - placed[i - 1].y) < 1 - 1e-7) break;
      placed.push(p);
    }
    if (placed.length === count + 1) return placed;
  }
  return [points[0]];
}

function draw(character: string, pitch: number, ss: string, style: Style) {
  const path =
    (style === 'gala' ? gala[character] : style === 'smoke' ? smoke[character] : undefined) ??
    master[character];
  if (!path) return [];
  const round = style === 'smoke';
  const cap = (style === 'initial' ? 18 : 14) + (ss === 'SS6' ? 2 : ss === 'SS8' ? 1 : 0);
  const sy = cap / 14,
    sx = sy * (style === 'gala' ? 0.79 : style === 'initial' ? 1.05 : 1);
  const points: Point[] = [];
  const filled = new Set<number>();
  const pin = (x: number, y: number) => {
    if (round) {
      const key = 128 * y + x;
      if (!filled.has(key)) {
        filled.add(key);
        points.push({ x, y });
      }
      return;
    }
    if (!points.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 1 - 1e-7)) points.push({ x, y });
  };
  for (const stroke of path.split(' / ')) {
    const thick = stroke.startsWith('*');
    const line = trace(thick ? stroke.slice(1) : stroke, sx, sy);
    if (round) {
      // The rounded pen follows the actual curve. Fill a local 3×3
      // neighbourhood on the grid before shearing the entire glyph.
      for (let k = 0; k < line.length; k++) {
        const a = line[Math.max(0, k - 1)],
          b = line[k];
        const steps = Math.max(1, Math.ceil(4 * Math.hypot(b.x - a.x, b.y - a.y)));
        for (let j = 0; j <= steps; j++) {
          const x = a.x + ((b.x - a.x) * j) / steps,
            y = a.y + ((b.y - a.y) * j) / steps;
          for (let i = Math.round(x) - 1; i <= Math.round(x) + 1; i++)
            for (let h = Math.round(y) - 1; h <= Math.round(y) + 1; h++)
              if ((i - x) ** 2 + (h - y) ** 2 <= 1.22) pin(i, h + 1);
        }
      }
      continue;
    }
    const centres = positions(line);
    for (const { x, y } of centres) pin(x, y);
    if (thick) {
      const end = line[line.length - 1],
        start = line[0];
      const dx = end.x - start.x,
        dy = end.y - start.y;
      const len = Math.hypot(dx, dy);
      if (len) for (const { x, y } of centres) pin(x + Math.abs(dy) / len, y - (Math.sign(dy) * dx) / len);
      if (style === 'initial' && dx === 0)
        for (const { x, y } of [start, end])
          if (y === 0 || y === cap || y === -4 * sy || y === 9 * sy)
            for (const offset of [-2, -1, 2, 3]) pin(x + offset, y);
    }
  }
  return points.map(({ x, y }) => ({ x: (x + (round ? 0.18 * y : 0)) * pitch, y: -y * pitch }));
}

export const deco = (character: string, pitch: number, ss: string) => draw(character, pitch, ss, 'gala');
export const retro = (character: string, pitch: number, ss: string) => draw(character, pitch, ss, 'smoke');
export const monogram = (character: string, pitch: number, ss: string) =>
  draw(character, pitch, ss, 'initial');
