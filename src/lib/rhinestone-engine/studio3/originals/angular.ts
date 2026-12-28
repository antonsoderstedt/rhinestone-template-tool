import type { LetterPoint } from '../alphabet';

// Läktare. Centre lines on a condensed jersey grid. Each pair is (right, up)
// in pen steps, hexadecimal. A comma lifts the pen. Lowercase descends below
// zero using a minus on the height. Squared corners retain room inside 6/8/9.
const jersey: Record<string, string> = {
  A: '00 09 2b 4b 69 60,05 65',
  B: '00 0b 4b 6a 67 56 06,56 65 62 40 00',
  C: '68 69 4b 2b 09 02 20 40 62 63',
  D: '00 0b 4b 69 62 40 00',
  E: '5b 0b 00 50,06 46',
  F: '5b 0b 00,06 46',
  G: '68 69 4b 2b 09 02 20 40 62 65 35',
  H: '00 0b,50 5b,06 56',
  I: '00 40,20 2b,0b 4b',
  J: '1b 5b 52 30 20 02 03',
  K: '00 0b,05 5b,16 60',
  L: '0b 00 50',
  M: '00 0b 37 6b 60',
  N: '00 0b 60 6b',
  O: '09 2b 4b 69 62 40 20 02 09',
  P: '00 0b 4b 69 67 45 05',
  Q: '09 2b 4b 69 62 40 20 02 09,33 60',
  R: '00 0b 4b 69 67 45 05,35 60',
  S: '58 59 3b 2b 09 07 16 46 55 52 30 20 02 03',
  T: '0b 6b,3b 30',
  U: '0b 02 20 40 62 6b',
  V: '0b 08 30 68 6b',
  W: '0b 02 20 45 60 82 8b',
  X: '0b 60,00 6b',
  Y: '0b 35 6b,35 30',
  Z: '0b 6b 00 60',
  a: '07 18 48 57 50,54 14 03 01 10 40 51',
  b: '0b 00,07 18 48 57 51 40 10 01',
  c: '56 57 48 18 07 01 10 40 51 52',
  d: '5b 50,57 48 18 07 01 10 40 51',
  e: '51 40 10 01 07 18 48 57 54 04',
  f: '10 1a 2b 4b,07 37',
  g: '58 5-2 4-3 1-3 0-2,57 48 18 07 02 11 41 52',
  h: '0b 00,07 18 48 57 50',
  i: '0b,08 00',
  j: '3b,38 3-2 2-3 0-3',
  k: '0b 00,03 58,14 50',
  l: '0b 01 10 20',
  m: '00 08,07 18 38 47 40,47 58 78 87 80',
  n: '00 08,07 18 48 57 50',
  o: '07 18 48 57 51 40 10 01 07',
  p: '0-3 08,07 18 48 57 51 40 10 01',
  q: '5-3 58,57 48 18 07 01 10 40 51',
  r: '00 08,06 28 48',
  s: '57 48 18 07 05 14 44 53 51 40 10 01',
  t: '1b 11 20 40,08 38',
  u: '08 01 10 40 51,58 50',
  v: '08 05 30 65 68',
  w: '08 02 20 44 60 82 88',
  x: '08 60,00 68',
  y: '08 02 11 41 52,58 5-2 4-3 1-3 0-2',
  z: '08 58 00 50',
  0: '09 2b 5b 79 72 50 20 02 09,34 47',
  1: '09 2b 3b 30,00 60',
  2: '08 09 2b 5b 79 77 01 00 70',
  3: '09 2b 5b 79 77 66 26,66 75 72 50 20 02',
  4: '50 5b 4b 05 04 74',
  5: '7b 0b 06 56 74 72 50 20 02',
  6: '78 79 5b 2b 09 02 20 50 72 74 56 26 05',
  7: '0b 7b 79 30',
  8: '16 07 09 2b 5b 79 77 66 16 05 02 20 50 72 75 66',
  9: '03 02 20 50 72 79 5b 2b 09 07 25 55 76',
};

function strokes(paths: string, pen: (x: number, up: number) => void) {
  for (const stroke of paths.split(',')) {
    let last: number[] | undefined;
    for (const pair of stroke.split(' ')) {
      const x = parseInt(pair[0], 16);
      const up = parseInt(pair.slice(1), 16);
      if (last) {
        const dx = x - last[0],
          dy = up - last[1];
        const n = Math.max(Math.abs(dx), Math.abs(dy));
        for (let i = 1; i < n; i++)
          pen(Math.round(last[0] + (i * dx) / n), Math.round(last[1] + (i * dy) / n));
      }
      pen(x, up);
      last = [x, up];
    }
  }
}

export function varsity(character: string, pitch: number) {
  const paths = jersey[character];
  if (!paths) return [];
  const points = new Map<string, LetterPoint>();
  // A separate channel marks the right and lower stroke. The main stroke
  // owns intersections, so the same hole is never drilled in both colours.
  function place(x: number, up: number, channel: number) {
    const key = x + '/' + up;
    if (!points.has(key) || channel === 0) points.set(key, { x: x * pitch, y: -up * pitch, channel });
  }
  strokes(paths, (x, up) => {
    place(x, up + 1, 0);
    place(x + 1, up + 1, 1);
    place(x + 1, up, 1);
    place(x, up, 1);
  });
  return [...points.values()];
}

// Spira. Broken bowls, split shoulders and cut stems. Two differently
// weighted pens share junctions. The pointed counter in O is wider than 0.
const gothic: Record<string, string> = {
  A: '00 0a 4e 89 80,05 86,12 00,82 91',
  B: '01 11 1c 0b,1c 4e 8b 89 57 17,57 86 83 40 11',
  C: '9b 5e 09 04 40 93,3c 39 34 32',
  D: '0a 1c 10,1c 4e 9a 94 40 11,43 49',
  E: '8c 5e 0a 04 40 83,3c 32,07 67 78',
  F: '00 2b 3d 6e 9d,2c 0b,17 67 78,10 21',
  G: '9b 5e 09 04 40 84 87 57,3c 32',
  H: '01 1d 0c,03 20,17 87,7d 8e 8c 81 90',
  I: '0c 2e 4c,2d 21,02 20 42',
  J: '2c 4e 6c,4d 43 10 02',
  K: '01 1d 0c,03 20,17 47 8e,47 81 90',
  L: '0b 2e 21 00,21 50 83',
  M: '00 0c 1e 59 9e ac a0,59 53',
  N: '00 0c 1e 80 8d 9e',
  O: '09 5e 9a 95 40 04 09,3c 32',
  P: '01 1c 0b,1c 4e 8b 88 55 16,03 20',
  Q: '09 5e 9a 95 40 04 09,3c 32,53 8-1',
  R: '01 1c 0b,1c 4e 8b 89 56 17,56 81 90,02 20',
  S: '8b 5e 0a 08 85 83 40 03,1b 66,24 61',
  T: '0b 3e 7c 9e,4d 41 20,41 62',
  U: '0c 1e 13 40 83,7d 8e 82 90',
  V: '0c 1e 13 40 89 8d 9e',
  W: '0c 1e 13 40 65 80 b3 bd ce,65 6c',
  X: '0c 1e 81 90,00 8e',
  Y: '0c 1e 19 45 89 8d 9e,45 41 20',
  Z: '0c 2e 7d 8e 00 12 70 92,27 67',
  a: '08 29 59 67 61 70,65 35 02 20 62',
  b: '0c 1e 12 40 73 77 59 17',
  c: '67 49 04 02 30 62',
  d: '2e 6b 61 70,67 49 04 02 30 62',
  e: '04 67 49 04 02 30 62',
  f: '0-3 1c 4e 6c,08 48',
  g: '69 6-1 3-4 0-2,67 49 04 02 30 62',
  h: '0c 1e 10,17 49 67 61 70',
  i: '1c,08 19 11 20',
  j: '3c,28 39 3-1 0-4',
  k: '0c 1e 10,15 59 76 34 61 70',
  l: '0c 1e 11 20',
  m: '08 19 10,17 39 57 50,57 79 97 91 a0',
  n: '08 19 10,17 49 67 61 70',
  o: '06 39 66 63 30 03 06',
  p: '08 19 1-4,17 49 77 73 40 12',
  q: '69 6-4,67 49 04 02 30 62',
  r: '08 19 10,17 49 67',
  s: '67 49 06 05 64 63 20 02',
  t: '0a 2c 21 30 52,08 58',
  u: '08 19 12 30 62,59 61 70',
  v: '08 19 13 40 67 69',
  w: '08 19 13 30 53 70 93 99,53 59',
  x: '08 19 61 70,00 69',
  y: '08 19 12 30 62,59 6-1 3-4 0-2',
  z: '07 29 58 69 00 11 50 62',
  0: '09 3e 69 65 30 05 09,35 39',
  1: '09 3e 31 10,31 42',
  2: '0a 4e 7b 79 00 21 60 82',
  3: '0b 4e 7b 47 27,47 75 73 30 02',
  4: '50 5e 04 74',
  5: '7e 1c 07 58 76 73 30 02',
  6: '7c 5e 08 03 30 73 76 58 06',
  7: '0b 2e 6c 7e 20',
  8: '37 0a 1c 4e 7b 37 05 03 30 73 75 37',
  9: '02 20 76 7b 4e 0b 08 26 78',
};

export function blackletter(character: string, pitch: number) {
  const paths = gothic[character];
  if (!paths) return [];
  const points = new Map<string, LetterPoint>();
  strokes(paths, (x, up) => {
    // A broad nib angled to the horizontal, with tapered apexes.
    for (const dx of up === 0 || up === 14 || (up === 9 && /[a-z]/.test(character)) ? [0] : [0, 1])
      points.set(x + dx + '/' + up, { x: (x + dx + up * 0.065) * pitch, y: -up * pitch });
  });
  return [...points.values()];
}
