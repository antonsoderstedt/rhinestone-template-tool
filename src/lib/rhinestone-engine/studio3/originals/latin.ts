import type { Point } from '../spacing';

// Treat only explicit, supported Latin combinations as base + mark. Other
// scripts, letters with multiple marks, and missing glyphs stay detectable.
const strokeLetters: Record<string, string> = { Ø: 'O', ø: 'o', Ł: 'L', ł: 'l' };
export function latinBase(character: string) {
  if (strokeLetters[character]) return strokeLetters[character];
  const decomposed = character.normalize('NFD');
  return /^[A-Za-z][\u0300-\u0304\u0307\u0308\u030a\u030c\u0327\u0328]$/u.test(decomposed) &&
    (decomposed[1] !== '\u030a' || /[Åå]/u.test(character))
    ? decomposed[0]
    : character;
}

export function latinMarks(points: Point[], character: string, pitch: number, tilt: number) {
  const base = latinBase(character);
  if (base === character) return points;
  const mark = character.normalize('NFD')[1];
  const body = [...points];
  // Accented lowercase i / j replaces its existing detached dot.
  if (base === 'i' || base === 'j') {
    const levels = [...new Set(body.map((p) => p.y))].sort((a, b) => a - b);
    const gap = levels.findIndex((y, i) => i > 0 && y - levels[i - 1] > 1.58 * pitch);
    if (gap > 0) {
      const stem = body.filter((p) => p.y >= levels[gap]);
      if (stem.length > 1) body.splice(0, body.length, ...stem);
    }
  }
  const left = Math.min(...body.map((p) => p.x)),
    right = Math.max(...body.map((p) => p.x));
  const top = Math.min(...body.map((p) => p.y)),
    bottom = Math.max(...body.map((p) => p.y));
  const centre = (left + right) / 2;
  const pin = (x: number, y: number) => {
    if (body.every((p) => (p.x - x) ** 2 + (p.y - y) ** 2 >= pitch ** 2 * (1 - 1e-7))) body.push({ x, y });
  };
  if (/[ØøŁł]/u.test(character)) {
    const slash = /[Øø]/u.test(character);
    const x = slash ? centre : left + (right - left) * 0.16;
    const y = (top + bottom) / 2;
    const dx = slash ? (right - left) / 2 + 0.8 * pitch : 2.1 * pitch;
    const dy = slash ? (bottom - top) / 2 + 0.35 * pitch : 1.3 * pitch;
    const count = Math.max(1, Math.floor(Math.hypot(dx, dy) / pitch));
    for (let i = -count; i <= count; i++) pin(x + (dx * i) / count, y - (dy * i) / count);
  } else {
    const marks: Record<string, number[][]> = {
      '\u0300': [
        [0, 0],
        [-0.8, 1],
      ],
      '\u0301': [
        [0, 0],
        [0.8, 1],
      ],
      '\u0302': [
        [-1, 0],
        [0, 0.85],
        [1, 0],
      ],
      '\u0303': [
        [-1.6, 0],
        [-0.53, 0.68],
        [0.53, 0],
        [1.6, 0.68],
      ],
      '\u0304': [
        [-1.1, 0],
        [0, 0],
        [1.1, 0],
      ],
      '\u0307': [[0, 0]],
      '\u0308': [
        [-1, 0],
        [1, 0],
      ],
      '\u030c': [
        [-1, 0.85],
        [0, 0],
        [1, 0.85],
      ],
      '\u0327': [
        [0, 0],
        [0.65, 0.9],
        [-0.4, 1.3],
      ],
      '\u0328': [
        [1, 0],
        [0.35, 0.95],
        [1.4, 1.2],
      ],
    };
    const below = /[\u0327\u0328]/u.test(mark);
    for (const [x, up] of marks[mark])
      pin(
        centre + (x + (below ? 0 : tilt)) * pitch,
        below ? bottom + (1.35 + up) * pitch : top - (1.35 + up) * pitch,
      );
  }
  return body;
}
