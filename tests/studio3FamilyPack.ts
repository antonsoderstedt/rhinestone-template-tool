import { vi } from 'vitest';

// Run the same interactions with the installed pack when available.
// A clean checkout exercises the pipeline with small, synthetic dot grids.
vi.mock('../app/studio3/alphabets/localFaces', async (importOriginal) => {
  const real = await importOriginal<typeof import('../app/studio3/alphabets/localFaces')>();
  if (real.default) return real;
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  function face(tracking: number, name: 'queen' | 'duo' | 'line') {
    const chars = name === 'queen' ? alphabet + alphabet.toLowerCase() : alphabet;
    const glyphs = [...chars].map((character, i) => {
      const points = [
        { x: 1.715, y: -4 },
        { x: 7.715, y: -10 - (i % 3) },
        { x: 13.715, y: -4 },
      ];
      return {
        character,
        points:
          name === 'duo'
            ? [...points.map((p) => ({ ...p, channel: 2 })), { x: 7.715, y: -4 }]
            : name === 'line'
              ? points.slice(0, 2)
              : points,
      };
    });
    const spacing =
      name === 'queen' ? { pairs: { Ha: 5 }, joins: { Ha: [{ x: 18.58, y: -4 }] } } : { pairs: {} };
    return {
      type: 'studio3-alphabet-1',
      ss: 'SS10',
      tracking,
      glyphs,
      kerning: { ss: 'SS10', tracking, ...spacing },
    };
  }
  return { default: { queen: face(1.3, 'queen'), duo: face(6.6, 'duo'), line: face(8, 'line') } };
});
