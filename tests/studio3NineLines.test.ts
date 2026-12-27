import { describe, expect, it } from 'vitest';
import { line, script } from '../src/lib/rhinestone-engine/studio3/originals/lines';

const capitals = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const small = 'abcdefghijklmnopqrstuvwxyz';
const alphabet = capitals + small + '0123456789';
const sizes = [
  ['SS6', 3.1],
  ['SS8', 3.5],
  ['SS10', 4],
  ['SS12', 4.45],
] as const;

// A diagonal on a square grid bridges √2 pitches. Allow a little more
// for curved strokes and count any stones left outside the main stroke.
function detached(stones: ReturnType<typeof line>, pitch: number) {
  const seen = new Set([stones[0]]);
  for (const p of seen) {
    for (const q of stones) {
      if (Math.hypot(q.x - p.x, q.y - p.y) <= 1.5 * pitch) seen.add(q);
    }
  }
  return stones.filter(p => !seen.has(p));
}

for (const [name, draw, cap] of [['Dagg', line, 6], ['Svala', script, 8]] as const) {
  describe(name, () => {
    it.each(sizes)('%s has 62 individual, repeatable drawings with safe stone spacing', (ss, pitch) => {
      const drawings = new Set<string>();
      for (const character of alphabet) {
        const stones = draw(character, pitch, ss);
        const label = name + ' ' + ss + ' ' + character;
        expect(stones, label).toEqual(draw(character, pitch, ss));
        expect(stones.length, label).toBeGreaterThan(3);
        const left = Math.min(...stones.map(p => p.x));
        drawings.add(stones.map(({ x, y }) => [x - left, y].map(n => n.toFixed(5)).join(',')).sort().join('/'));
        let closest = Infinity;
        stones.forEach((p, i) => {
          for (const q of stones.slice(0, i)) closest = Math.min(closest, Math.hypot(q.x - p.x, q.y - p.y));
        });
        expect(closest, label).toBeGreaterThanOrEqual(pitch - 1e-8);
        const byHeight = [...stones].sort((a, b) => b.y - a.y);
        const dot = byHeight[byHeight.length - 1];
        expect(detached(byHeight, pitch), label).toEqual('ij'.includes(character) ? [dot] : []);
        const height = -Math.min(...stones.map(p => p.y)) / pitch;
        if (!small.includes(character)) expect(Math.abs(height - cap), label).toBeLessThan(0.5);
        if ('gjpqy'.includes(character)) expect(Math.max(...stones.map(p => p.y)), label).toBeGreaterThan(pitch);
      }
      expect(drawings.size).toBe(alphabet.length);
    });

    it('adjusts the dot and lower loop independently for the larger cutter', () => {
      for (const character of 'ijg') {
        expect(draw(character, 4, 'SS10')).not.toEqual(draw(character, 4, 'SS6'));
      }
      expect(draw('A', 4, 'SS10')).toEqual(draw('A', 4, 'SS6'));
    });

    it('keeps a common baseline and leaves unsupported characters to the caller', () => {
      for (const character of 'AHLIOUabdinolu0123456789') {
        expect(Math.max(...draw(character, 4).map(p => p.y)), character).toBeCloseTo(0, 6);
      }
      expect(draw(' ', 4)).toEqual([]);
      expect(draw('?', 4)).toEqual([]);
    });
  });
}

it.each(sizes)('Svala connects every lowercase pair exactly one pitch apart in %s', (ss, pitch) => {
  for (const character of small) {
    const stones = script(character, pitch, ss);
    const x = stones.map(p => p.x);
    // A one-pitch step between the extrema gives the same join for all pairs.
    for (const end of [Math.min(...x), Math.max(...x)]) {
      expect(stones, character).toContainEqual({ x: end, y: -pitch });
    }
  }
});
