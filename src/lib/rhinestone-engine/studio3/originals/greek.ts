import { line } from './lines';
import type { Point } from '../spacing';

// Dagg, monotonic Greek. Stone positions are in steps to the right and up
// from the writing baseline, as in lines.ts. Shared strokes meet on one stone.
type Drawing = [number, number][];

function dots(...xy: number[]): Drawing {
  const result: Drawing = [];
  for (let i = 0; i < xy.length; i += 2) result.push([xy[i], xy[i + 1]]);
  return result;
}

function stem(x: number, bottom = 0, top = 6): Drawing {
  return Array.from({ length: top - bottom + 1 }, (_, i) => [x, bottom + i]);
}

function bar(y: number, left: number, right: number): Drawing {
  return Array.from({ length: right - left + 1 }, (_, i) => [left + i, y]);
}

function sides(width: number, left: Drawing): Drawing {
  return [...left, ...left.map(([x, y]): [number, number] => [width - x, y])];
}

const shared: Record<string, string> = {
  Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O',
  Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X', ν: 'v', ο: 'o',
};

const lambda: Drawing = line('V', 1).map(p => [p.x, 6 + p.y]);
const oval: Drawing = line('O', 1).map(p => [p.x, -p.y]);
const arch: Drawing = line('n', 1).map(p => [p.x, -p.y]);
const tail = dots(.68, .26, 1.73, 0, 2.8, -.19, 3.14, -1.19, 2.32, -2);

const letters: Record<string, Drawing> = {
  Γ: [...stem(0), ...bar(6, 1, 4)],
  Δ: [...lambda, ...bar(0, 1, 4)],
  Θ: [...oval, [1.3, 3], [2.5, 3], [3.7, 3]],
  Λ: lambda,
  Ξ: [...bar(6, 0, 4), ...bar(3, .5, 3.5), ...bar(0, 0, 4)],
  Π: [...stem(0), ...bar(6, 1, 3), ...stem(4)],
  Σ: [...bar(6, 0, 4), ...dots(1, 5, 2, 4, 3, 3, 2, 2, 1, 1), ...bar(0, 0, 4)],
  Φ: [...stem(3), ...sides(6, dots(1.92, 5, .92, 4.75, .18, 4.04, 0, 3, .18, 1.96, .92, 1.25, 1.92, 1))],
  Ψ: [...stem(2.5), ...sides(5, dots(0, 6, .06, 4.95, .34, 3.92, 1.23, 3.27))],
  Ω: [[2.9, 6], ...sides(5.8, dots(0, 0, 1, 0, 2, 0, 1.07, 1, .36, 1.88, .15, 2.98,
    .28, 4.05, .81, 5, 1.73, 5.69))],

  α: dots(4.45, 4, 3.95, 3, 3.45, 2, 3.95, 1, 4.45, 0, 2.89, 3.24, 2.16, 4, 1.13, 3.91,
    .26, 3.16, 0, 2, .26, .84, 1.13, .09, 2.16, 0, 2.89, .76),
  β: [...stem(0, -2, 4), ...dots(.24, 5.05, 1.07, 5.83, 2.13, 6, 3.08, 5.56, 3.34, 4.5,
    2.85, 3.55, 1.8, 3.18, 3.1, 2.47, 3.5, 1.45, 3.04, .44, 2.05, 0, 1, .14)],
  γ: dots(0, 4, 1, 3.8, 1.55, 2.92, 1.85, 1.96, 2.02, .96, 2.3, -.04, 2.23, -1.06, 1.94, -2.06,
    3.05, .92, 3.55, 1.92, 3.91, 2.94, 4.12, 4),
  δ: dots(3.22, 5.62, 2.22, 6, 1.15, 5.98, .59, 5.1, 1.25, 4.28, 2.28, 3.94, 3.16, 3.39,
    3.55, 2.4, 3.42, 1.31, 2.82, .4, 1.84, 0, .81, .31, .11, 1.13, 0, 2.2, .39, 3.19),
  ε: dots(3.04, 3.64, 2.07, 4, 1.05, 3.9, .26, 3.07, 1.11, 2, 2.15, 2,
    .26, .93, 1.05, .1, 2.07, 0, 3.04, .36),
  ζ: [...dots(0, 6, .96, 5.63, 2, 5.52, 3.05, 5.5, 2.34, 4.5, 1.47, 3.86, .71, 3.07, .14, 2.13, 0, 1.05), ...tail],
  η: [...arch, [3.35, -1], [3.35, -2]],
  θ: [[1.75, 6], [1.75, 0], [1.2, 3], [2.3, 3],
    ...sides(3.5, dots(.72, 5.62, .18, 4.65, 0, 3.56, 0, 2.44, .18, 1.35, .72, .38))],
  ι: [...stem(0, 1, 4), [.73, 0], [1.78, .12]],
  κ: [...stem(0, 0, 4), ...dots(1, 2, 2, 3, 3, 4, 2, 1, 3, 0)],
  λ: dots(.15, 6, 1.18, 5.82, 1.68, 4.91, 2.05, 3.96, 2.57, 2.94, 3.08, 1.95, 3.6, .99,
    4.18, 0, 1.53, 2.94, 1.02, 1.96, .51, .98, 0, 0),
  μ: [...stem(0, -2, 4), ...dots(1, .22, 2.09, 0, 3.15, .42, 3.65, 1.39, 4.15, 0), ...stem(3.65, 2.6, 3.6)],
  ξ: [...dots(0, 6, 1, 5.75, 2, 5.68, 3.08, 5.75, 1.26, 4.6, .39, 4.01, .55, 3, 1.52, 2.68,
    2.56, 2.68, .58, 1.98, 0, 1.05), ...tail],
  π: [...bar(4, 0, 5), ...stem(1, 0, 3), ...stem(4, 0, 3)],
  ρ: [...stem(0, -2, 2), ...dots(.32, 3.06, 1.11, 3.82, 2.17, 4, 3.11, 3.5,
    3.54, 2.5, 3.54, 1.42, 3.03, .48, 2.06, 0, 1, .11)],
  σ: [...bar(4, 2, 5), ...dots(3.45, 3, 3.56, 1.9, 3.17, .91, 2.38, .19, 1.31, 0,
    .38, .56, 0, 1.6, .05, 2.7, .81, 3.56)],
  ς: [...dots(3.18, 3.56, 2.18, 4, 1.12, 3.88, .26, 3.18, 0, 2.13, 0, 1.05), ...tail],
  τ: [...bar(4, 0, 3), ...stem(1.5, 1, 3), [2.15, .1], [3.22, 0]],
  υ: dots(0, 4, 0, 2.87, 0, 1.74, .35, .69, 1.2, 0, 2.3, .03, 3.19, .64, 3.58, 1.71, 3.55, 2.87, 3.18, 4),
  φ: [...stem(2.23, -2, 0), ...dots(.7, 3.8, .15, 2.93, 0, 1.9, .31, .86, 1.18, .25, 3.29, .13,
    4.2, .7, 4.61, 1.7, 4.57, 2.81, 4.02, 3.72, 3.02, 4, 2.32, 3.21, 2.25, 2.13, 2.23, 1.06)],
  χ: line('X', 1).map(p => [p.x, -p.y - 2]),
  ψ: [...stem(2.25, -2, 4), ...sides(4.5, dots(0, 4, 0, 3, .04, 2, .34, .96, 1.17, .23))],
  ω: [...stem(2.96, .71, 2.71), ...sides(5.92, dots(.63, 4, .1, 3.05, 0, 1.92, .24, .86, 1.08, .09, 2.17, 0))],
};

const marked = 'ΆΈΉΊΌΎΏΪΫάέήίόύώϊϋΐΰ';
const centres: Record<string, number> = {
  Ι: 1, Υ: 2.4, α: 1.95, ε: 1.55, η: 1.67, ι: 0, ο: 1.82, υ: 1.76, ω: 2.96,
};

function accents(c: string, base: string, large: boolean): Drawing {
  // A capital takes its tonos on the left, tucked into the sloping shoulder
  // of alpha or the rounded shoulder of omicron and omega.
  if ('ΆΈΉΊΌΎΏ'.includes(c)) {
    const left = base === 'Α' ? 0 : base === 'Ο' ? -1.16 : base === 'Ω' ? -1.36 : -2.26;
    const x = left - (large ? .2 : 0);
    return [[x, 5.48], [x + .64, 6.4]];
  }
  const x = centres[base];
  const y = ('ΙΥ'.includes(base) ? 6 : 4) + (large ? 2.15 : 1.87);
  if ('ΪΫϊϋ'.includes(c)) return [[x - 1, y], [x + 1, y]];
  if ('ΐΰ'.includes(c)) return [[x - 1.36, y], [x + 1.36, y], [x - .24, y + 1], [x + .4, y + 1.92]];
  return [[x - .24, y], [x + .4, y + .92]];
}

export function greek(character: string, pitch: number, ss: string): Point[] {
  if (character.length !== 1 || !Number.isFinite(pitch) || pitch <= 0) return [];
  const base = marked.includes(character) ? character.normalize('NFD')[0] : character;
  const latin = shared[base];
  const points = latin ? line(latin, pitch, ss) : (letters[base] ?? []).map(([x, y]) => ({ x: x * pitch, y: -y * pitch }));
  if (character !== base) {
    for (const [x, y] of accents(character, base, ss === 'SS10' || ss === 'SS12')) {
      points.push({ x: x * pitch, y: -y * pitch });
    }
  }
  return points;
}
