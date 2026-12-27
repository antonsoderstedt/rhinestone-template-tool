import { expect, it } from 'vitest';
import { faceMetrics } from '../src/lib/rhinestone-engine/studio3/originals';
import { cyrillic } from '../src/lib/rhinestone-engine/studio3/originals/cyrillic';
import { line } from '../src/lib/rhinestone-engine/studio3/originals/lines';

const capitals = 'АБВГҐДЕЁЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
const small = 'абвгґдеёєжзиіїйклмнопрстуфхцчшщъыьэюя';
const sizes = ['SS6', 'SS8', 'SS10', 'SS12'];

// Adjacent strokes may take a diagonal step. Count the remaining pieces so
// broken curves are caught even when all the centre distances are safe.
function pieces(points: ReturnType<typeof cyrillic>, pitch: number) {
  const pending = new Set(points);
  let count = 0;
  for (const first of pending) {
    const connected = new Set([first]);
    for (const point of connected) {
      pending.delete(point);
      for (const other of pending) {
        if (Math.hypot(point.x - other.x, point.y - other.y) <= pitch * 1.5) connected.add(other);
      }
    }
    count++;
  }
  return count;
}

it.each(sizes)('Dagg has 74 distinct, repeatable Cyrillic drawings that fit the %s cards', (ss) => {
  const { pitch } = faceMetrics('original:line', ss);
  const shapes = new Set<string>();
  for (const c of capitals + small) {
    const points = cyrillic(c, pitch, ss);
    expect(points.length, c).toBeGreaterThan(4);
    expect(points, c).toEqual(cyrillic(c, pitch, ss));
    const left = Math.min(...points.map(p => p.x));
    const top = Math.min(...points.map(p => p.y)) / pitch;
    const bottom = Math.max(...points.map(p => p.y)) / pitch;
    expect(top, c).toBeGreaterThanOrEqual(-9.23);
    expect(bottom, c).toBeLessThanOrEqual((ss === 'SS6' || ss === 'SS8' ? 2.1 : 2.49) + 1e-8);
    if (!'ҐЁЇЙґёіїй'.includes(c)) expect(top, c).toBeCloseTo(capitals.includes(c) || 'бф'.includes(c) ? -6 : -4);
    if ('ДЦЩдруфцщ'.includes(c)) expect(bottom, c).toBeGreaterThanOrEqual(1);
    else expect(bottom, c).toBeCloseTo(0);
    let closest = Infinity;
    for (const [i, p] of points.entries()) {
      for (const q of points.slice(0, i)) closest = Math.min(closest, Math.hypot(q.x - p.x, q.y - p.y));
    }
    expect(closest, c).toBeGreaterThanOrEqual(pitch - 1e-8);
    expect(pieces(points, pitch), c).toBe('ЁёЇї'.includes(c) ? 3 : 'ЙйіЫы'.includes(c) ? 2 : 1);
    shapes.add(points.map(p => [(p.x - left).toFixed(5), p.y.toFixed(5)].join(',')).sort().join('/'));
  }
  expect(shapes.size).toBe(74);
});

it.each(sizes)('retains Dagg’s shared letters and distinguishes Cyrillic marks in %s', (ss) => {
  const { pitch } = faceMetrics('original:line', ss);
  const draw = (c: string) => cyrillic(c, pitch, ss);
  for (const [c, latin] of ['АA', 'ВB', 'ЕE', 'ІI', 'КK', 'МM', 'НH', 'ОO', 'РP', 'СC', 'ТT', 'ХX',
    'аa', 'еe', 'іi', 'оo', 'рp', 'сc', 'уy', 'хx']) {
    expect(draw(c), c).toEqual(line(latin, pitch, ss));
  }
  for (const [marked, plain] of ['ЁЕ', 'ёе', 'ЇІ', 'їі', 'ЙИ', 'йи', 'ҐГ', 'ґг']) {
    const body = draw(plain).filter(p => plain !== 'і' || p.y >= -4 * pitch);
    const top = Math.min(...body.map(p => p.y));
    const all = draw(marked);
    expect(all.filter(p => p.y >= top), marked).toEqual(body);
    const marks = all.filter(p => p.y < top);
    if ('Ґґ'.includes(marked)) {
      expect(marks, marked).toHaveLength(1);
      expect(marks[0].x).toBe(Math.max(...body.map(p => p.x)));
    } else if ('Йй'.includes(marked)) {
      const arc = marks.sort((a, b) => a.x - b.x);
      expect(arc.length, marked).toBeGreaterThanOrEqual(3);
      expect(arc[1].y).toBeGreaterThan(arc[0].y);
      expect(arc[1].y).toBeGreaterThan(arc[arc.length - 1].y);
    } else {
      expect(marks, marked).toHaveLength(2);
      expect(marks[0].y).toBe(marks[1].y);
    }
  }
});

it('leaves unrelated letters, punctuation, strings and invalid pitches to the caller', () => {
  for (const c of ['', 'АБ', 'A', '0', '.', ' ', 'Ω', 'Ў', 'Џ', 'Ѣ', 'constructor', '__proto__']) {
    expect(cyrillic(c, 4, 'SS10')).toEqual([]);
  }
  for (const pitch of [0, -1, NaN, Infinity]) expect(cyrillic('Ж', pitch, 'SS10')).toEqual([]);
});
