import type { Pen } from './printDrawing';
import type { PrintDesign } from './printLibrary';

type Draw = (p: Pen) => void;
const both = (p: Pen, draw: Draw) => {
  draw(p);
  draw(p.local(0, 0, 1, 0, true));
};
function icon(id: string, en: string, sv: string, keywords: string, draw: Draw, minSpan = 16): PrintDesign {
  return { id, en, sv, keywords, draw, group: 'pocket', factor: 1.28, w: 0, h: 0, minSpan };
}
function spark(p: Pen, x: number, y: number, r = 2.3) {
  p.local(x, y).star(r, 4, 0.32);
}
// Hexagonal rows centred on the drawing. The outline always takes precedence.
function fill(p: Pen, width: number, height: number, inside: (x: number, y: number) => boolean, accent = false) {
  const step = 1 / p.scaleFactor;
  for (let row = 0; row * step * (Math.sqrt(3) / 2) <= height; row++) {
    const y = (row * step * Math.sqrt(3)) / 2;
    for (let col = 0; (col + (row % 2) / 2) * step <= width; col++) {
      const x = (col + (row % 2) / 2) * step;
      for (const u of x ? [x, -x] : [0]) for (const v of y ? [y, -y] : [0]) if (inside(u, v)) p.dot(u, v, accent);
    }
  }
}
function heartNet(p: Pen) {
  // Each intersection owns only its two descending strings. Neighbouring cells complete the diamond.
  for (const c of [4, 12]) {
    const q = p.local(c, c);
    q.dot(0, -0.55);
    q.dot(0, 1.68);
    both(q, (h) => {
      for (const [x, y] of [
        [0.94, -1.15],
        [1.94, -0.66],
        [1.89, 0.51],
        [0.95, 1.31],
        [0.6, 0.32],
      ])
        h.dot(x, y);
      for (let i = 2; i <= 6; i++) h.dot(i, i);
    });
  }
}
function flowerCheck(p: Pen) {
  // Reverse the same six-petal silhouette in alternating squares.
  const n = Math.floor(18 * p.scaleFactor);
  for (let row = 0; row < 2 * n; row++)
    for (let col = 0; col < 2 * n; col++) {
      const x = (((col % n) + 0.5) * 18) / n - 9,
        y = (((row % n) + 0.5) * 18) / n - 9;
      const radius = Math.hypot(x, y);
      const theta = Math.atan2(y, x);
      const petal = Math.cos(6 * theta + Math.PI);
      const shape = radius > 2.05 && radius < 3.65 + 4.4 * Math.sqrt((1 + petal) / 2);
      const positive = row < n === col < n;
      if (shape === positive) p.dot(((col + 0.5) * 18) / n, ((row + 0.5) * 18) / n);
    }
}
function inferno(p: Pen) {
  // Five tapering tongues of fire. Sample a periodic staggered lattice along the hem.
  const n = Math.floor(40 * p.scaleFactor),
    step = 40 / n;
  for (let j = 0; j * step * (Math.sqrt(3) / 2) < 65; j++) {
    const y = (j * step * Math.sqrt(3)) / 2;
    for (let i = 0; i < n; i++) {
      const x = (i + (j % 2) * 0.5) * step;
      let hot = y > 60 + 1.6 * Math.cos((x * Math.PI) / 10);
      for (const [cx, top, bend, w] of [
        [20, 0, 1, 10],
        [6, 22, -0.8, 7],
        [34, 14, 0.9, 6.8],
        [13, 40, -0.7, 5.7],
        [27, 33, -1, 5.3],
      ]) {
        const t = (y - top) / (65 - top);
        if (t < 0) continue;
        const axis = cx + bend * (2.5 * Math.sin(10 * t + 0.8) + 1.4 * Math.sin(16 * t)) * Math.pow(1 - t, 0.56);
        const dx = Math.abs(axis - x);
        if (Math.min(dx, 40 - dx) < w * (0.04 + Math.pow(t, 0.77) * (0.82 + 0.22 * Math.sin(9 * t)))) hot = true;
      }
      if (hot) p.dot(x, y + 1);
    }
  }
}
function puppy(p: Pen, double: boolean) {
  // The two visible ears and rear legs share their joins with the front balloons.
  p.path([1, -3], [2, -7, 8, -8, 10, -5], [11, -3, 6, 0.4, 3, -0.6], [1, -3]);
  p.path([8.9, -4.2], [11, -5.7, 12.7, -3.6, 10.3, -2.8], [9.4, -3.7]);
  p.path([1, -3], [-3, -4, -4, -11, -1, -11.6], [2, -12.6, 2.7, -7, 2.2, -4.6]);
  p.path([0.4, -11.6], [3.6, -12.2, 5, -10, 4.8, -6.1]);
  p.path([1, -3], [-0.9, -2.8, -1.8, 0.4, -0.8, 1.7], [1.3, 4.2, 4, 1.1, 3, -0.6]);
  p.path([-0.8, 1.7], [-2.4, 0.2, -6.7, 0.5, -6.7, 2.4], [-6.6, 5.6, -1.7, 6, -0.5, 3.8], [0, 2.4]);
  p.path([-6.7, 2.4], [-10, 1.4, -9.6, -2.7, -9, -3.5], [-5.9, -3.7, -5.3, -0.2, -5.5, 1.2]);
  p.path([-9, -3.5], [-10.6, -5.7, -8, -6.4, -8, -3.7]);
  p.path([-0.5, 3.8], [-1.4, 8, -0.4, 12, 2.2, 11.9], [6, 11.8, 2.8, 4.1, 1.4, 2.6]);
  p.path([2.4, 2.3], [6.4, 6.8, 6.1, 11, 3.3, 11.5]);
  p.path([-6.7, 2.4], [-9.5, 2.5, -13.7, 9, -10.7, 10.1], [-8.3, 11.4, -6.4, 7.3, -5.4, 4.5]);
  p.path([-9.7, 10.3], [-6.9, 10.3, -5.4, 8.2, -3.8, 4.9]);
  if (double) {
    p.path([2.7, -3.2], [4, -5.6, 8.2, -6, 8.7, -4.4], [8.9, -3.2, 4.9, -0.4, 2.7, -3.2]);
    p.path([0.4, -4.7], [-1.7, -6, -2.7, -10, -0.7, -10.3], [0.9, -10.4, 1, -7, 0.4, -4.7]);
    p.path([0.6, 4.4], [0.2, 7, 0.6, 10.5, 2, 10.5], [3.5, 10, 1.9, 5.6, 0.6, 4.4]);
    p.path([-6.7, 4.1], [-8.7, 4.6, -11.2, 8.5, -10, 9], [-8.7, 9, -7.2, 6.2, -6.7, 4.1]);
    p.path([-5.4, 2.3], [-3.9, 1.5, -1.5, 2, -1.7, 3.1], [-2.3, 4.4, -5.4, 3.6, -5.4, 2.3]);
    p.path([-7, 1], [-8, -0.3, -8.7, -2.2, -7.7, -2.2], [-6.6, -1.7, -6.8, 0, -7, 1]);
  }
}
function alien(p: Pen, kind: number) {
  const face = p.local(0, kind === 1 ? 2 : 0, kind === 1 ? 0.83 : 1);
  both(face, (q) => {
    for (const s of kind === 0 ? [1, 0.91] : [1])
      q.local(0, 0, s).path([0, -11], [13.2, -11, 11.8, 1.6, 6, 7], [4.3, 9.1, 2.3, 11, 0, 11]);
    const eye = q.local(4.4, 1.6, 1, -0.68);
    if (kind === 2) eye.local(0, 0, 0.68).heart();
    else {
      eye.path([-3.95, 0], [-2, -3, 2, -3, 3.95, 0], [2, 3, -2, 3, -3.95, 0]);
      fill(
        eye,
        4,
        2.3,
        (x, y) => Math.abs(y) < 2.16 * (1 - (x * x) / 15.5) && (kind === 0 || Math.hypot(x - 1, y + 0.3) > 1),
      );
    }
  });
  face.path([-2, 6.6], [0, kind === 0 ? 7 : 8.8, 1.6, 7.2, 2, 6.6]);
  if (kind === 1) {
    p.local(0, -8, 1, 0.12).path([-9, 0], [-9, -3, 9, -3, 9, 0], [9, 3, -9, 3, -9, 0]);
    spark(p, 10, -5);
  }
}
function butterfly(p: Pen, k: number) {
  const long = k === 1 || k === 4;
  const q = p.local(0, long ? -1 : 0, long ? 0.9 : 1);
  q.path([0, -3], [0, 5]);
  both(q, (h) => {
    h.path([0, -2.8], [0.8, -5, 1.8, -6.9, 3, -7]);
    h.dot(3, -7);
    if (k === 2) {
      h.path([0, -1.5], [3, -5, 11, -11, 11, -5], [11, -2, 8, -1, 5, 0], [10, 0, 10, 9, 5, 9], [1, 9, 2, 5, 0, 3]);
      h.local(5, -3.5, 0.4, -0.65).heart();
      h.local(4.8, 4.3, 0.57, 0.45).heart();
      return;
    }
    if (k === 3) {
      h.path([0, 0], [2, -4, 8, -4, 12, -10], [11, -5, 10, -1, 6, 0], [10, 3, 6, 4, 8, 8], [4, 7, 3, 1, 0, 2]);
      h.path([2, -0.4], [6, -3, 8, -3, 9, -4]);
      h.path([2, 1], [6, 0.8, 4, 3, 6, 5]);
      h.path([1, 4], [4, 9, 6, 7, 6, 11]);
      return;
    }
    if (k === 5) {
      h.path([0.4, -1], [3, -8, 11, -11, 11, -5], [11, 0.3, 5, 1, 1, 0], [10, 0, 10, 10, 5, 9], [0, 8, 3, 2, 0.4, 1]);
      h.path([2, -1], [8, -1, 10, -7, 7, -6], [5, -5.5, 5, -3, 7, -3]);
      h.path([1, 1], [6, 0, 8, 7, 5, 7], [3, 7, 3, 4, 5, 4]);
      return;
    }
    const rim = (a: Pen) =>
      a.path(
        [0.65, -1.8],
        [3, -5.6, 9, -10.7, 11.6, -9],
        [12.5, -8, 10.7, -5, 10.4, -4],
        [10, -0.7, 9, 0, 6, 0],
        [4, 0],
        [8, -0.2, 10.5, 3.9, 7.8, 7.5],
        [4.6, 11.4, 2.6, 7.5, 0.4, 3.2],
      );
    rim(h);
    h.path([0.8, 0.25], [4, 0]);
    if (long) h.path([7.7, 7.4], [7, 10.1, 10.8, 10.7, 8.7, 13.3], [6.9, 13, 6.4, 11.3, 5.2, 9]);
    if (k === 0 || k === 4) {
      rim(h.local(0, 0, 0.87));
      h.path([1, -0.6], [5, -4.7, 7, -7, 10, -7]);
      h.path([3, -2.6], [8.8, -3.2]);
      h.path([5, -4.8], [9, -5]);
      h.path([1.2, 1.5], [3, 2, 6, 3, 7.4, 5.5]);
      h.path([2.6, 2], [4.6, 7.5]);
      h.path([6.7, 1.4], [7.6, 2.3]);
    } else if (k === 1) {
      h.ring(7.5, -5, 2.2);
      h.dot(7.5, -5);
      h.ring(5, 4.3, 2.6);
      h.ring(5, 4.3, 1.2);
      h.path([2, -1], [4, -1, 6, -1, 8, -1.7]);
    } else {
      spark(h, 7, -5, 3.3);
      spark(h, 5, 4.6, 3.2);
      h.dot(2.5, -2);
      h.dot(9.5, -7);
      h.dot(7, 2);
    }
  });
}

function devil(p: Pen) {
  both(p, (h) => {
    h.path([0, -3], [3, -7, 5, -7.8, 7.5, -6.8], [11.3, -5, 10.6, 0.2, 8, 2.4], [0, 10]);
    h.path([5, -7], [6.8, -7.6, 7.6, -9.6, 7.2, -11], [9.2, -9.4, 9, -7.4, 9, -5.7]);
  });
  p.path([-7, -2], [-7, 0.5, -5.6, 1.3, -4.3, 2.5]);
  p.path([-9, 1], [-15, 9, -7, 10, -2, 7], [4, 3.8, 7, 1.5, 10, 7]);
  p.path([10, 7], [11, 5], [11, 10], [6.7, 7], [10, 7]);
  fill(
    p,
    10,
    10,
    (x, y) =>
      y < 10 - Math.abs(x) * 0.95 &&
      ((y > -1.6 && Math.abs(x) < 9.7 - 0.28 * (y + 1.6)) || Math.hypot(x * 0.94 - Math.sign(x) * 4.6, y + 1.6) < 5.4),
    true,
  );
}
function bow(p: Pen) {
  p.ring(0, -2.5, 1.5);
  both(p, (h) => {
    h.path([1, -3], [5, -8, 11, -11, 10.5, -5.6], [10, 1, 7, 0.2, 1, -2]);
    h.path([1.5, -3], [5, -5, 6.6, -4.6, 9, -2]);
    h.path([1, -1.5], [6, 2, 2, 10, 9, 10.5]);
  });
}
function pendant(p: Pen) {
  both(p, (h) => {
    for (const y of [-3.4, -1.7]) h.path([0, y], [4, y - 4.2, 8, y - 4.2, 12, y - 1.6]);
  });
  p.local(0, 3.7, 0.98).heart();
}
function slogan(panel: Pen) {
  // A fixed dot grid must grow with pitch. Keep one full spacing per lit pixel.
  const p = panel.local(0, 0, 1 / panel.scaleFactor);
  const font: Record<string, string[]> = {
    F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
    U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
    C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
    K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
    O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  };
  for (const [row, word] of ['FUCK', 'OFF'].entries()) {
    for (const [i, ch] of [...word].entries())
      font[ch].forEach((line, y) => {
        for (const [x, bit] of [...line].entries())
          if (bit === '1') p.dot(x - 2 + 6.5 * (i - (word.length - 1) / 2), y - 7.5 + row * 9);
      });
  }
}
function skull(p: Pen) {
  both(p, (h) => {
    h.path([0, -10], [8, -10, 10, -4, 8, -0.4], [9, 2, 7, 3, 5, 3], [4, 6], [0, 6]);
    h.ring(3.9, -1.7, 2.6);
    h.path([0.4, 0.7], [1.5, 2]);
    h.path([1.6, 4], [1.6, 6]);
    h.path([6, 3], [9.1, 5], [13, 3, 12, 8, 10, 7], [10, 11, 6, 9, 7, 6], [5, 4.7]);
    h.path([6, -8], [9, -10], [9, -13, 13, -11, 11, -9], [13, -7, 11, -5, 9, -7], [8, -6]);
  });
  p.path([0, 4], [0, 6]);
}
function smile(p: Pen, k: number) {
  if (k === 3) {
    p.path(
      [9, 0],
      [9, -12, -9, -12, -9, 0],
      [-9, 6, -6, 5, -6, 9],
      [-6, 11, -4, 11, -4, 8],
      [-4, 5, -1, 6, -1, 9],
      [-1, 13, 2, 13, 2, 8],
      [2, 5, 4, 5, 4, 7],
      [4, 10, 6, 10, 6, 6],
      [6, 4, 9, 5, 9, 0],
    );
  } else p.ring(0, 0, 10.3);
  both(p, (h) => {
    if (k === 2) h.local(4, -2.4, 0.68).heart();
    else if (k === 3) {
      h.path([1.5, -5], [5, -1.5]);
      h.path([1.5, -1.5], [5, -5]);
    } else if (k === 1 && h === p) h.path([1.6, -2], [3.5, -4.6, 5, -4, 6, -2]);
    else h.path([3.5, -5], [3.5, -1.7]);
  });
  if (k === 1) {
    p.path([-2, 1], [2, 0, 2, 2, -0.4, 3], [2, 3, 2, 6, -2, 5]);
    p.local(8, 5, 0.65, -0.4).heart();
  } else p.path([-6, 1], [-3, k === 3 ? 5 : 8.5, 3, k === 3 ? 5 : 8.5, 6, 1]);
}
function lips(p: Pen, tongue: boolean) {
  const m = p.local(0, tongue ? -1 : 0, 1, -0.15);
  both(m, (h) => {
    h.path([0, -4], [4, -8, 7, -3, 11.8, -1], [9, 2.8, 6, 5, tongue ? 4 : 0, 5]);
    h.path([0, -1.1], [4, -2.3, 7, -0.3, 11.8, -1]);
    if (tongue) h.path([0, 1], [8, -1, 3, 6, 3, 7], [3, 9, 1, 9.5, 0, 9.5]);
    else h.path([0, 1.7], [5, 2.2, 6, -0.2, 11.8, -1]);
  });
  if (tongue) m.path([0, 1], [0, 5]);
  else m.path([-6, -2.8], [-4, -4]);
}
function unicorn(p: Pen) {
  p.path([-3, -5], [-10, 1], [-13, 3, -10, 7, -8, 5], [-3, 3], [2, 2, -1, 7, -4, 10], [2, 11, 7, 9, 9, 6]);
  p.path([-3, -5], [-10, -11.6], [-0.5, -6], [2, -10], [3, -5]);
  p.path([-7, -10], [-7, -8]);
  p.path([-5, -8], [-5, -6]);
  p.path([-4, -1.2], [-3, 0.2, -1, 0, 0, -1.8]);
  p.dot(-3, -0.4);
  p.dot(-9, 2.4);
  p.path([-0.5, -6], [1, -5, -0.4, -2.3, -6, -3]);
  p.path(
    [2, -6],
    [9, -7, 10, -1, 11, 0],
    [7, 0, 4, -3, 2.5, -3],
    [7, -2, 5, 4, 11, 4],
    [7, 7, 3, 4, 2, 1],
    [4, 7, 2, 7, 0, 9],
  );
  spark(p, 8, -9, 2);
  spark(p, -9, 9, 2.1);
}
function dragon(p: Pen) {
  // Horns, brow and a hooked jaw with an open fang.
  p.path([-9, -3], [-5, -4], [-3, -7], [1, -8], [5, -12], [4, -8], [9, -10], [6, -6], [11, -6], [7, -3]);
  p.path([-9, -3], [-12, -1], [-10, 2], [-6, 1], [-5, 3], [-3, 0.5], [1, 0], [-2, 4, -6, 4, -8, 4], [-6, 6], [-0.7, 4]);
  p.path([-0.7, 4], [2, 4, -3, 10, -5, 11], [4, 10, 9, 8, 9, 4], [11, 5], [9, 0], [12, 0], [7, -3]);
  p.path([-5, -4], [0.4, -3], [4, -5]);
  p.path([-3, -4], [-2, -1, 0, -1, 1, -3]);
  p.dot(-9, -1);
  p.path([1, -1], [5, 0, 6, 4, 1, 7]);
  p.path([4, -2], [8, 0, 9, 5, 5, 6]);
  p.path([-9, 6], [-12, 8, -11, 11, -11, 11], [-8, 10, -6, 8, -9, 6]);
}

// Hand-drawn zodiac signs, so the cut geometry is independent of installed fonts.
function sign(id: string, en: string, sv: string, draw: Draw) {
  return icon('zodiac-' + id, en, sv, 'zodiac astrology horoscope horoskop stjärntecken ' + id, (p) => {
    draw(p.local(0, 0, 0.92));
    spark(p, -9, 8.5, 2.4);
    spark(p, 9, -8.5, 2.4);
    p.dot(-6, 11);
    p.dot(6, -11);
  });
}
const signs = [
  sign('aries', 'Aries', 'Väduren', (p) =>
    both(p, (h) => h.path([0, 9], [0, -4, 1, -7, 5, -7], [10, -7, 10, 0, 6, 0])),
  ),
  sign('taurus', 'Taurus', 'Oxen', (p) => {
    p.ring(0, 2.6, 6);
    both(p, (h) => h.path([0, -3.4], [6, -3.4, 6, -7, 8, -8]));
  }),
  sign('gemini', 'Gemini', 'Tvillingarna', (p) =>
    both(p, (h) => {
      h.path([4, -6], [4, 6]);
      for (const s of [-1, 1]) h.path([0, 6 * s], [4, 6 * s, 6, 6.6 * s, 8, 7.6 * s]);
    }),
  ),
  sign('cancer', 'Cancer', 'Kräftan', (p) => {
    for (const r of [0, Math.PI]) {
      const h = p.local(0, 0, 1, r);
      h.ring(-5, -1.7, 3.3);
      h.path([-8, -3], [-5, -8, 3, -8, 8, -4]);
    }
  }),
  sign('leo', 'Leo', 'Lejonet', (p) => {
    p.ring(-5, 3, 3.5);
    p.path([-1.5, 3], [-1.5, -1, -8, -9, 0, -9], [9, -9, 1, 3, 3, 7], [4, 10, 8, 8, 8, 5]);
  }),
  sign('virgo', 'Virgo', 'Jungfrun', (p) => {
    p.path([-10, -6], [-8, -5], [-8, 4]);
    p.path([-8, -3], [-4, -11, -3, -5, -3, -2], [-3, 5]);
    p.path([-3, -3], [1, -10, 2, -5, 2, -2], [2, 4, 4, 7, 9, 8]);
    p.path([2, -1], [9, -9, 13, 3, -1, 8]);
  }),
  sign('libra', 'Libra', 'Vågen', (p) => {
    p.path([-9, 7], [9, 7]);
    p.path([-9, 3], [-3, 3], [-9, -1, -5, -8, 0, -8], [5, -8, 9, -1, 3, 3], [9, 3]);
  }),
  sign('scorpio', 'Scorpio', 'Skorpionen', (p) => {
    p.path([-10, -7], [-8, -6], [-8, 5]);
    p.path([-8, -3], [-5, -11, -3, -6, -3, -2], [-3, 5]);
    p.path([-3, -3], [1, -11, 2, -6, 2, -2], [2, 7, 3, 9, 10, 4]);
    p.path([6, 3], [10, 4], [9, 8]);
  }),
  sign('sagittarius', 'Sagittarius', 'Skytten', (p) => {
    p.path([-7, 7], [6, -6]);
    p.path([-1, -6], [6, -6], [6, 1]);
    p.path([-7, -2], [2, 7]);
  }),
  sign('capricorn', 'Capricorn', 'Stenbocken', (p) => {
    p.path([-10, -6], [-7, -6], [-5, 4], [-1, -13, 1, -10, 2, 2], [3, 12, 13, 5, 8, 1], [4, -3, 2, 9, -4, 9]);
  }),
  sign('aquarius', 'Aquarius', 'Vattumannen', (p) => {
    for (const y of [-2, 4]) p.path([-10, y], [-5, y - 3], [-3, y + 1], [2, y - 3], [4, y + 1], [10, y - 3]);
  }),
  sign('pisces', 'Pisces', 'Fiskarna', (p) => {
    both(p, (h) => h.path([7, -8], [1, -4, 1, 4, 7, 8]));
    p.path([-8, 0], [8, 0]);
  }),
];
const wings = [
  ['glasswing', 'Stained glass', 'Glasvinge'],
  ['swallowtail', 'Swallowtail', 'Makaonfjäril'],
  ['sweet-wing', 'Love wings', 'Hjärtvingar'],
  ['razor-wing', 'Tribal butterfly', 'Tribalfjäril'],
  ['empress', 'Empress', 'Kejsarfjäril'],
  ['spiral-wing', 'Butterfly swirls', 'Virvelfjäril'],
  ['night-wing', 'Starlight butterfly', 'Stjärnfjäril'],
].map(([id, en, sv], k) =>
  icon(
    id,
    en,
    sv,
    'butterfly butterflies fjäril fjärilar Y2K ' + (k === 2 ? 'heart hjärta' : k === 6 ? 'star stjärna' : ''),
    (p) => butterfly(p, k),
    24,
  ),
);

export const POP_COLLECTION: PrintDesign[] = [
  {
    id: 'heart-net',
    en: 'Cute heart lattice',
    sv: 'Hjärtnät',
    keywords: 'cute heart pattern layout hjärta hjärtan rutor diamanter',
    w: 16,
    h: 16,
    factor: 3.4375 / 2.54,
    group: 'repeat',
    draw: heartNet,
  },
  {
    id: 'flower-check',
    en: 'Daisy check',
    sv: 'Blomschack',
    keywords: 'flower checkerboard blommor schackrutor 90s',
    w: 36,
    h: 36,
    factor: 1.28,
    group: 'repeat',
    draw: flowerCheck,
  },
  {
    id: 'inferno',
    en: 'Inferno hem',
    sv: 'Eldfåll',
    keywords: 'lågor flammor flames byxben Y2K',
    w: 40,
    h: 67,
    factor: 1.28,
    group: 'trim',
    draw: inferno,
  },
  ...wings,
  icon('puppy', 'Balloon dog', 'Ballonghund', 'balloondog ballondog puppy hund valp', (p) => puppy(p, false)),
  icon('puppy-duo', 'Double balloon dog', 'Ballonghund med dubbelkontur', 'balloondog ballondog puppy hund valp', (p) =>
    puppy(p.local(0, 0, 1, 0, true), true),
  ),
  icon('visitor', 'Alien', 'Alien', 'utomjording space UFO', (p) => alien(p, 0)),
  icon('angel-alien', 'Halo alien', 'Alien med gloria', 'utomjording space UFO', (p) => alien(p, 1)),
  icon('love-alien', 'Alien crush', 'Alien med hjärtögon', 'utomjording heart hjärta emoji', (p) => alien(p, 2)),
  icon('satin-tail', 'Long ribbon bow', 'Rosett med långa band', 'coquette satin rosetter', bow),
  icon('pendant', 'Heart pendant', 'Hjärta under dubbla bågar', 'hjärtan pocket heart seam', pendant),
  icon('off-duty', 'Fuck off', 'Fuck off', 'text slogan attitude', slogan, 24),
  {
    ...icon('devil-heart', 'Devil heart', 'Djävulshjärta', 'horn hjärtan hjärta devil tail', devil),
    palette: ['#f5f5ff', '#e93147'],
  },
  icon('bones', 'Skull and crossbones', 'Dödskalle med benknotor', 'döskalle pirate punk', skull),
  icon('echo-star', 'Echo star', 'Trippelstjärna', 'stjärnor stjärna stars Y2K', (p) => {
    for (const r of [12, 8.3, 4.6]) p.star(r, 5, 0.5);
  }),
  ...[
    ['happy', 'Acid smile', 'Glad smiley'],
    ['wink', 'Kiss emoji', 'Slängkyss'],
    ['lovestruck', 'Heart eyes', 'Hjärtögon'],
    ['melt', 'Melting smile', 'Smält smiley'],
  ].map(([id, en, sv], k) =>
    icon(id, en, sv, 'smile smiley smileys emoji emojis ' + (k === 2 ? 'heart hjärta' : ''), (p) => smile(p, k)),
  ),
  icon('pout', 'Glossy lips', 'Glansiga läppar', 'kiss mouth mun puss', (p) => lips(p, false)),
  icon('tongue', 'Tongue out', 'Mun med tunga', 'lips läppar mouth emoji', (p) => lips(p, true)),
  icon('wyrm', 'Dragon', 'Drake', 'dragon tattoo fantasy', dragon),
  icon('magic-horse', 'Unicorn', 'Enhörning', 'häst fantasy horse', unicorn),
  ...signs,
];
