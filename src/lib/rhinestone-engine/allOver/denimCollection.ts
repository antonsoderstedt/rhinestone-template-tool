import type { Pen } from './printDrawing';
import type { PrintGroup } from './printLibrary';

// A drawing lives in centre spacings. Resampling happens after scaling, so the stone never scales.
function motif(
  id: string,
  group: PrintGroup,
  en: string,
  sv: string,
  w: number,
  h: number,
  draw: (p: Pen) => void,
  factor = 1.38,
) {
  return { id, group, en, sv, w, h, draw, factor };
}
function pocket(id: string, en: string, sv: string, draw: (p: Pen) => void) {
  return motif(id, 'pocket', en, sv, 0, 0, draw, 1.31);
}
function pair(p: Pen, draw: (side: Pen) => void) {
  for (const mirror of [false, true]) draw(p.local(0, 0, 1, 0, mirror));
}
function flash(p: Pen, r: number) {
  pair(p, (q) => q.path([0, -r], [0.23 * r, -0.23 * r], [0.78 * r, 0], [0.23 * r, 0.23 * r], [0, r]));
  p.dot(0, 0);
}
function cherry(p: Pen) {
  for (const [x, y, r] of [
    [-3.85, 3.8, 3.85],
    [4.3, 4.9, 3.55],
  ]) {
    p.ring(x, y, r);
    p.path([x - r * 0.6, y], [x - r * 0.51, y - 1.6, x - 1, y - r * 0.65, x + 0.2, y - r * 0.65]);
    p.path([x - 0.5, y + r * 0.59], [x + 1, y + r * 0.55, x + r * 0.6, y + 1, x + r * 0.59, y]);
  }
  p.path([-3.8, 1.2], [-1, -1.7, -0.3, -4.8, 2, -9], [2, -3.6, 5, -2, 4.3, 2.4]);
  p.path([2, -9], [-3, -11, -6, -8, -8, -5], [-3, -4.8, -1, -5.7, 2, -9]);
  p.path([1, -8.7], [-2.8, -7.2]);
  p.path([2, -9], [5, -10, 8, -8, 8.5, -6], [5, -5, 3, -7, 2, -9]);
}
function hibiscus(p: Pen) {
  for (let i = 0; i < 5; i++) {
    const q = p.local(0, 0, 1, (i * Math.PI * 2) / 5);
    q.path([-1, -2], [-5, -6, -4, -11, -1, -9.6], [3, -12, 6, -6.8, 1, -2]);
    q.path([0, -1.5], [1, -3, 2, -5.3, 1.6, -6.6]);
    q.path([-0.8, -3.2], [-1.7, -5.4]);
  }
  p.ring(0, 0, 1.15, 6);
  p.dot(0, 0);
}
function fleur(p: Pen) {
  pair(p, (q) => {
    q.path([0, -11], [1, -8.5, 5, -6, 2, -2], [1, 0, 1, 1, 1, 2]);
    q.path([2.5, 1.7], [5, -7, 12, -4, 9, 2], [8, 4, 6, 3, 6, 2], [7, 0, 5, -0.4, 4, 2]);
    q.path([1, 4], [4, 9, 8, 7, 7, 5], [6, 4.5, 5.6, 6, 5.5, 6.4]);
    q.path([0, 10.5], [2, 8], [0.6, 4]);
  });
  p.path([0, -7.7], [0, 0.8]);
  for (const y of [2, 3.4]) p.path([-4, y], [4, y]);
}
function lace(p: Pen) {
  pair(p, (q) => {
    q.path([0, -3.6], [4, -9, 10, -11, 10, -6], [10, -1, 6, -1, 1, -2]);
    q.path([2, -3.4], [5, -5, 8, -7, 9, -4]);
    q.path([1, -1], [0.5, 4, 9, 1, 6, 9], [5, 7], [2.5, 9], [5, 2, 0, 6, 0, -1]);
  });
  p.ring(0, -2.5, 1.6, 8);
  p.dot(0, -2.5);
}
function flames(p: Pen) {
  p.path(
    [0, 10],
    [-12, 9, -10, 0, -8, -3],
    [-8, 1, -6, 1, -5, 2],
    [-7, -6, 0, -5, -1, -11],
    [5, -7, 1, -5, 4, -2],
    [6, -3, 6, -5, 7, -6],
    [6, 0, 13, 6, 0, 10],
  );
  p.path(
    [0, 10],
    [-6, 8, -7, 4, -4, 2],
    [-3, 5, -1, 4, -2, 2],
    [-3, -1, 0, -2, 0, -4],
    [0, 2, 5, 0, 5, 5],
    [8, 3, 7, 2, 7, 1],
  );
}
function dagger(p: Pen) {
  pair(p, (q) => {
    q.path(
      [0, 11.4],
      [1.6, 7],
      [1.6, -2],
      [6, -2],
      [8, -0.4],
      [10, -3.3],
      [8, -6.2],
      [6, -4.5],
      [1.6, -4.5],
      [1.6, -7.4],
      [2.7, -9],
      [0, -11.6],
    );
    q.path([3, -0.4], [6, 3, 8.7, 2, 8.3, 1]);
    q.dot(5, 4);
    q.dot(3.6, 5.3);
  });
  p.path([0, 7.8], [0, -9]);
  p.path([-8, -3.25], [8, -3.25]);
}
function deepHeart(p: Pen) {
  pair(p, (q) => q.path([0, -2], [2, -6.8, 8, -5, 6, 0], [5, 2, 2, 4, 0, 6.5]));
}
function wing(p: Pen) {
  p.path([-9, 8], [-12, -5, -2, -2, 11, -11], [11, -6, 6, -3, 1, -2]);
  p.path([9, -5], [10, -1, 3, 1, 0, 1]);
  p.path([7, 0], [7, 3, 2, 4, -1, 4]);
  p.path([4, 4], [3, 7, 1, 7, -3, 7]);
  p.path([0, 7], [-1, 10, -5, 11, -9, 8]);
  p.path([8, -7], [-2, -1, -6, -3, -7, 5], [-7, 9, -2, 9, -3, 5], [-4, 3, -6, 5, -5, 6]);
  for (let i = 0; i < 3; i++) p.path([-3 + i * 1.35, 2 + i * 1.45], [3 + i, -1 + i * 2.7]);
  flash(p.local(-7, -7), 3.7);
}
function orbit(p: Pen) {
  p.ring(0, 0, 6.45);
  p.path([-6, -1.6], [-15, -0.5, -14, 2.6, -4, 2.6], [12, 2.6, 17, -1, 6, -1.6]);
  p.path([-9, 0.1], [9, 0.1]);
  p.path([-3, -2], [-3, -3, -2, -4, -1, -4]);
  p.path([-0.6, 4.7], [2, 4.4]);
}
export const DENIM_COLLECTION = [
  pocket('heart-on-fire', 'Heart on fire', 'Hjärta i lågor', (p) => {
    deepHeart(p.local(0, 3, 1.26));
    deepHeart(p.local(0, 3, 0.84));
    p.path([-4, -4], [-6, -7, 0, -7, -1, -11.8], [4, -9, 1, -6, 3, -6], [4, -6, 5, -7, 5, -8], [6, -5, 4, -4, 2, -3]);
    p.path([0, -5], [0, -7]);
    pair(p, (q) => {
      q.path([8, -6], [10, -8]);
      q.path([9, -3], [11.5, -4]);
      q.path([9, 1], [11.5, 1]);
      q.path([8.5, 4], [10.5, 5]);
      q.dot(7, 7);
    });
  }),
  pocket('seraph', 'Seraph • single wing', 'Änglavinge', wing),
  pocket('cherry-bomb', 'Cherry bomb', 'Körsbär', (p) => {
    cherry(p);
    flash(p.local(-9, -1.8), 2.5);
    flash(p.local(8, -2), 2.2);
    p.dot(0, 8.5);
  }),
  pocket('relic', 'Gothic cross', 'Gotiskt kors', dagger),
  pocket('orbit', 'Disco planet', 'Diskoplanet', (p) => {
    orbit(p.local(0, 0, 1, -0.38));
    flash(p.local(-8, -6.4), 3.6);
    flash(p.local(7, 6.8), 3.25);
    p.dot(10, 4);
    p.dot(-4.3, -9);
  }),
  pocket('lily', 'Fleur de lis', 'Fransk lilja', (p) => {
    fleur(p);
    pair(p, (q) => flash(q.local(7, -7), 2.6));
  }),
  pocket('corset', 'Lace up', 'Korsettsnörning', (p) => {
    pair(p, (q) => {
      q.path([9, -10], [3, -1, 7, 5, 9, 10]);
      q.path([11, -9], [6, -1, 9, 6, 11, 9]);
      for (const [i, x] of [6, 4.6, 4.35, 5, 6].entries()) q.ring(x, -8 + i * 4, 1.15, 6);
    });
    for (const [i, x] of [6, 4.6, 4.35, 5].entries()) {
      const y = -8 + i * 4,
        n = [4.6, 4.35, 5, 6][i];
      p.path([-x + 1, y], [n - 1, y + 4]);
      p.path([x - 1, y], [1.7, y + 1.25]);
      p.path([-1.7, y + 2.75], [-n + 1, y + 4]);
    }
    p.path([-5, 8], [0, 11], [5, 8]);
  }),
  pocket('surf', 'Hibiscus • Malibu', 'Hibiskus', (p) => {
    hibiscus(p.local(0, 0, 1.05, 0.21));
    pair(p, (q) => flash(q.local(9, 7), 2.6));
  }),
  pocket('speed', 'Hot rod', 'Flammor', (p) => {
    flames(p);
    p.path([-1, 8], [-4, 6, 0.5, 4, 0, 1], [4, 5, 3, 7, -1, 8]);
    flash(p.local(9, -9), 2.4);
    p.dot(-6, -7);
  }),
  pocket('heart-chain', 'Heart locket', 'Hjärtmedaljong', (p) => {
    deepHeart(p.local(0, 5, 0.9));
    deepHeart(p.local(0, 5, 0.52));
    p.ring(0, 1, 1.25, 7);
    pair(p, (q) => {
      q.path([0, 0], [6, -2, 9, -6, 11, -10]);
      q.path([0, -4], [4, -5, 7, -7, 9, -10]);
      q.path([0, -6], [4, -7, 5, -8, 6, -10]);
      q.path([8, -5], [8, -1]);
      flash(q.local(8, 1), 2.2);
      q.path([11, -8], [11, -3]);
      q.dot(11, -1);
    });
  }),
  pocket('lace-bow', 'Diamond bow', 'Diamantrosett', (p) => {
    lace(p);
    pair(p, (q) => {
      q.path([1, -1], [3, 3, 11, -1, 10, 5]);
      flash(q.local(10, 7), 2.4);
    });
  }),
  pocket('thorn', 'Thorn heart', 'Törnhjärta', (p) => {
    deepHeart(p.local(0, -0.8, 1.64));
    pair(p, (q) => {
      q.path([0, 7], [3, 2, 7, 1, 7, -2], [7, -6, 3, -6, 0, -1]);
      q.path([1, -5], [6, -6, 1, -11, 7, -11], [4, -8, 10, -8, 10, -5]);
      q.path([5, 6], [9, 5, 11, 2, 11, -1], [9, 2, 6, 2, 5, 4]);
      q.path([1, 10], [3, 8, 6, 10, 7, 7]);
    });
  }),
  pocket('midnight', 'Midnight • star & moon', 'Stjärna och måne', (p) => {
    p.path([2, -10], [-13, -11, -14, 10, 0, 10], [6, 10, 10, 6, 10, 2], [3, 8, -8, -3, 2, -10]);
    p.path([-3, -7], [-12, -1, -5, 11, 5, 7]);
    p.local(5, -4, 1, 0.25).star(5.5);
    p.local(5, -4, 1, 0.25).star(2.6);
    flash(p.local(-9, -8), 2.45);
    p.dot(11, -10);
  }),
  pocket('twin', 'Tattoo wings', 'Tatueringsvingar', (p) => {
    pair(p, (q) => {
      q.path([0, 9], [2, -4, 8, -1, 11, -10], [13, -4, 8, -2, 7, 1], [10, 0, 11, -1, 11, -1], [10, 5, 5, 2, 3, 7]);
      q.path([2, 10], [6, 3, 10, 9, 11, 3], [8, 6, 5, 2, 2, 10]);
      q.path([0, 3], [0, -3, 6, -4, 8, -9], [6, -1, 4, -3, 0, 3]);
    });
    flash(p.local(0, -7), 4);
  }),
  pocket('sugar', 'Sugar skull', 'Dödskalle med rosett', (p) => {
    pair(p, (q) => {
      q.path([0, -7], [10, -7, 11, 3, 7, 5], [5, 5], [4, 9], [0, 9.5]);
      q.local(3.75, 0.4, 0.46, -0.19).heart();
      q.local(3.75, 0.4, 0.22, -0.19).heart();
      q.path([1.3, 6], [1.3, 9]);
      q.path([3, 6.3], [3, 9]);
      q.path([0, 2.4], [1.2, 4.2], [0, 4.4]);
      flash(q.local(9, 8), 2.3);
    });
    const b = p.local(4.8, -7.2, 1, 0.26);
    b.ring(0, 0, 1.3, 6);
    pair(b, (q) => q.path([1, -0.7], [5, -5, 6, -3, 6, 0], [6, 3, 5, 4, 1, 0.7], [4, 0]));
  }),
  pocket('lucky', 'Lucky dice', 'Lyckotärningar', (p) => {
    for (const s of [-1, 1]) {
      const q = p.local(s * 5.7, s * 3, 1, s * 0.31);
      q.path(
        [-3, -4.5],
        [3, -4.5],
        [4.5, -4.5, 4.5, -3.5, 4.5, -3],
        [4.5, 3],
        [4.5, 4.5, 3.5, 4.5, 3, 4.5],
        [-3, 4.5],
        [-4.5, 4.5, -4.5, 3.5, -4.5, 3],
        [-4.5, -3],
        [-4.5, -4.5, -3.5, -4.5, -3, -4.5],
      );
      for (const x of [-2.4, 2.4]) for (const y of s === 1 ? [-2.25, 0, 2.25] : [-2.25, 2.25]) q.ring(x, y, 0.72, 4);
      if (s === -1) q.ring(0, 0, 0.72, 4);
      flash(p.local(s * 6, -s * 7), 3.7);
      p.dot(s * 10, -s * 8);
      p.dot(s * 2, -s * 6);
    }
  }),
  pocket('royal', 'Queen of hearts', 'Hjärter dam', (p) => {
    deepHeart(p.local(0, 3.5, 1.18));
    deepHeart(p.local(0, 3.5, 0.78));
    p.ring(0, -10.4, 1.18, 6);
    pair(p, (q) => {
      q.path([0, -9], [3, -5.5], [7, -9], [5, -4.5], [0, -3.6]);
      q.ring(7.5, -10, 1, 5);
      q.dot(2.4, -5.1);
      flash(q.local(10, 1), 2.6);
      q.path([8, 5], [10, 4]);
      q.path([7, 7], [9, 7]);
      q.dot(6, 9);
    });
  }),
  motif(
    'quilt',
    'denim',
    'Diamond quilting',
    'Quiltade diamanter',
    12,
    12,
    (p) => {
      for (const x of [0, 12]) for (const y of [0, 12]) p.path([x, y], [6, 6]);
      for (const i of [0, 6]) p.local(i, 6 - i).star(2.5, 4, 0.34);
    },
    1.62,
  ),
  motif(
    'twinkle',
    'denim',
    'Star studs',
    'Stjärnnitar',
    10,
    10,
    (p) => {
      for (let i = 0; i < 10; i += 2) for (let j = 0; j < 10; j += 2) if (Math.hypot(i - 4, j - 4) > 2) p.dot(i, j);
      for (const s of [-1, 1]) {
        p.path([4, 4], [4 + s * 2, 4]);
        p.path([4, 4], [4, 4 + s * 2]);
      }
    },
    1.76,
  ),
  motif(
    'rainfall',
    'denim',
    'Crystal waterfall',
    'Kristallregn',
    16,
    20,
    (p) => {
      for (let i = 0; i < 8; i++) {
        const n = [12, 5, 8, 2, 14, 7, 3, 10][i];
        for (let j = 0; j < n; j++) p.dot(i * 2, j + 3 * i);
        for (let j = n + 1; j < 19; j += 3) p.dot(i * 2, j + 3 * i);
      }
    },
    1.6,
  ),
  motif(
    'fishnet',
    'denim',
    'Fishnet',
    'Diamantnät',
    8,
    12,
    (p) => {
      for (const y of [0, 12]) for (const x of [0, 8]) p.path([x, y], [4, 6]);
      p.dot(0, 6);
      p.dot(4, 0);
    },
    1.55,
  ),
  motif('wild', 'repeat', 'Wild hearts', 'Hjärtan och leopard', 36, 32, (p) => {
    for (const [x, y, a] of [
      [9, 8, 0.21],
      [27, 24, -0.26],
    ]) {
      const q = p.local(x, y, 1, a);
      q.heart();
      q.local(0, 0, 0.65).heart();
    }
    for (const [x, y, a] of [
      [18, 3, 0.5],
      [28, 8, -0.4],
      [36, 12, -0.2],
      [11, 19, 0.3],
      [18, 26, -0.6],
      [3, 25, 0.5],
      [33, 0, 0.5],
      [20, 15, 1],
    ]) {
      const q = p.local(x, y, 1, a);
      q.path([-3, 1], [-5, -2, -2, -4, 1, -3]);
      q.path([-1, 2], [2, 4, 5, 0, 3, -2]);
      q.path([-2, 0], [-2, -2, 0, -2, 1, -2]);
      q.path([1, 1.5], [2, 1, 2.4, 0.4, 2, -0.8]);
    }
    for (const [x, y] of [
      [2, 5],
      [25, 15],
      [11, 31],
      [4, 17],
      [34, 21],
      [14, 14],
      [25, 1],
      [9, 26],
    ]) {
      p.dot(x, y);
      p.dot(x + 1, y);
      p.dot(x + 0.5, y + 0.9);
    }
  }),
  motif('soda', 'repeat', 'Cherry soda', 'Körsbärssoda', 26, 44, (p) => {
    for (const i of [0, 1]) {
      cherry(p.local(7 + 13 * i, 11 + 22 * i, 0.92, i ? 0.17 : -0.13, i === 1));
      flash(p.local(20 - 13 * i, 11 + 22 * i), 3.6);
      p.dot(22 - 13 * i, 5 + 22 * i);
    }
  }),
  motif('pins', 'repeat', 'Velvet bows', 'Sammetsrosetter', 26, 44, (p) => {
    for (const i of [0, 1]) {
      lace(p.local(7 + 13 * i, 11 + 22 * i, 0.87, i ? 0.18 : -0.18));
      p.local(20 - 13 * i, 10 + 22 * i, 0.59).heart();
    }
  }),
  motif('aloha', 'repeat', 'Tropical bloom', 'Tropisk blomning', 28, 48, (p) => {
    for (const i of [0, 1]) {
      hibiscus(p.local(7 + 14 * i, 12 + 24 * i, 0.88, i * 0.57));
      p.local(21 - 14 * i, 10 + 24 * i, 0.54).flower();
      flash(p.local(1 + 14 * i, 24 * i), 2.6);
    }
  }),
  motif('cosmic', 'repeat', 'Cosmic dust', 'Kosmos', 32, 40, (p) => {
    for (const i of [0, 1]) {
      orbit(p.local(9 + 16 * i, 10 + 20 * i, 0.83, -0.35));
      p.local(25 - 16 * i, 10 + 20 * i, 1, 0.28).star(4.5);
      flash(p.local(4 + 16 * i, 20 * i), 3);
      p.dot(0, 9 + 20 * i);
    }
  }),
  motif('clover', 'bandana', 'Paisley medallions', 'Paisleymedaljonger', 42, 42, (p) => {
    const q = p.local(21, 21);
    for (let i = 0; i < 4; i++) {
      const t = q.local(0, 0, 1, (i * Math.PI) / 2);
      t.local(4, -12, 1.03, -0.52).paisley();
      t.local(-11, -9, 0.68).flower();
      t.path([-6, -18], [-13, -18, -16, -15, -18, -6]);
    }
    q.local(0, 0, 0.95).flower();
    p.flower();
  }),
  motif('western-lace', 'bandana', 'Prairie paisley', 'Paisleyspets', 42, 44, (p) => {
    for (const i of [0, 1]) {
      const q = p.local(10.5 + 21 * i, 11 + 22 * i);
      q.local(0, 0, 1.28, -0.73, i === 1).paisley();
      q.local(21, 0, 1.15).flower();
      for (let a = 0; a < 8; a++) q.local(21, 0, 1, (a * Math.PI) / 4).path([0, -7], [0, -8]);
      q.local(11, 11, 0.61).flower();
    }
  }),
  motif('swag', 'trim', 'Draped chains', 'Draperade kedjor', 24, 15, (p) => {
    p.path([0, 0.5], [24, 0.5]);
    for (const y of [2, 4, 6]) p.path([0, 2], [6, y + 4, 18, y + 4, 24, 2]);
    for (const x of [0, 12]) {
      const y = x ? 11.8 : 5;
      flash(p.local(x, y), 2.9);
      p.dot(x + 3, y);
      p.dot(x - 3, y);
    }
  }),
  motif('rosewire', 'trim', 'Barbed hearts', 'Taggtrådshjärtan', 26, 12, (p) => {
    p.local(13, 5.5).heart();
    p.local(13, 5.5, 0.65).heart();
    pair(p.local(13, 6), (q) => {
      q.path([6, -1], [9, -1, 11, 1, 13, 1]);
      q.path([6, 1], [9, 1, 11, -1, 13, -1]);
      q.path([8, -3], [10, 3]);
      q.path([10, -3], [12, 3]);
    });
  }),
  motif('belt', 'trim', 'Concho chain', 'Conchobälte', 26, 13, (p) => {
    const q = p.local(13, 6.5);
    q.ring(0, 0, 5.8);
    q.ring(0, 0, 4.2);
    q.star(3);
    q.dot(0, 0);
    pair(q, (t) => {
      t.path([6, 0], [10, 3], [13, 0]);
      t.path([6, 0], [10, -3], [13, 0]);
      t.dot(10, 0);
    });
  }),
  motif('flame-hem', 'trim', 'Flame hem', 'Eldkant', 19, 24, (p) => {
    flames(p.local(9.5, 11.3));
    p.path([0, 23], [19, 23]);
    flash(p.local(0, 16), 2.5);
  }),
  motif('bow-chain', 'trim', 'Bow garland', 'Rosettgirlang', 32, 16, (p) => {
    lace(p.local(16, 8, 0.79));
    pair(p.local(16, 6), (q) => {
      for (const y of [0, 2.5]) q.path([8, y], [10, y + 3, 13, y + 4, 16, y + 4]);
    });
    p.ring(0, 14.4, 1.1, 6);
  }),
];
