import { POP_COLLECTION } from './popCollection';
import { DENIM_COLLECTION } from './denimCollection';
import type { Pen } from './printDrawing';

export const PRINT_GROUPS = ['denim', 'repeat', 'bandana', 'trim', 'pocket'] as const;
export type PrintGroup = (typeof PRINT_GROUPS)[number];
function design(id: string, group: PrintGroup, en: string, sv: string, w: number, h: number, factor = 1.38) {
  return { id, group, en, sv, w, h, factor };
}

// For repeated designs w and h are the fundamental period in centre spacings.
// A panel or a pocket is drawn once, inside the customer's measurements.
export type PrintDesign = ReturnType<typeof design> & {
  draw?: (p: Pen) => void;
  keywords?: string;
  minSpan?: number;
  palette?: [string, string];
};
export const GARMENT_PRINTS: PrintDesign[] = [
  design('classic', 'denim', 'Straight rows', 'Raka rader', 1, 1, 2.85),
  design('honey', 'denim', 'Honeycomb', 'Bikaka', 1, Math.sqrt(3), 1.37),
  design('bias', 'denim', 'On the bias', 'På diagonal', Math.SQRT2, Math.SQRT2, 2.15),
  design('stagger', 'denim', 'Offset dots', 'Förskjutna rader', 1, 2.6, 2.35),
  design('pinstripe', 'denim', 'Pinstripe', 'Nålrand', 5, 1, 1.8),
  design('accent', 'denim', 'Crystal accents', 'Accentstenar', 6, 6, 2.55),
  design('dust', 'denim', 'Stardust', 'Stjärnstoft', 18, 18, 2.02),
  design('rain', 'denim', 'Soft scatter', 'Mjukt strössel', 19, 19, 1.46),
  design('fade', 'denim', 'Waist fade', 'Tonad midja', 0, 0, 1.32),
  design('leopard', 'repeat', 'Leopard', 'Leopard', 32, 30),
  design('zebra', 'repeat', 'Zebra', 'Zebra', 32, 28),
  design('checker', 'repeat', 'Checkerboard', 'Schackrutor', 10, 10),
  design('hearts', 'repeat', 'Hearts', 'Hjärtan', 15, 24),
  design('love', 'repeat', 'Solid hearts', 'Fyllda hjärtan', 14, 22),
  design('daisy', 'repeat', 'Daisies', 'Prästkragar', 15, 26),
  design('stellar', 'repeat', 'Star field', 'Stjärnfält', 16, 26),
  design('flight', 'repeat', 'Butterflies', 'Fjärilar', 20, 32),
  design('kiss', 'repeat', 'Kisses', 'Läppar', 18, 23),
  design('paisley', 'bandana', 'Paisley repeat', 'Paisleymönster', 24, 36),
  design('scarf', 'bandana', 'Western bandana', 'Hel bandana', 0, 0, 1.32),
  design('vine', 'trim', 'Paisley border', 'Paisleybård', 21, 17),
  design('festoon', 'trim', 'Scalloped lace', 'Spetsbågar', 12, 9),
  design('chain', 'trim', 'Diamond chain', 'Diamantkedja', 10, 7),
  design('garden', 'trim', 'Daisy chain', 'Blomsterband', 16, 12),
  design('charm', 'trim', 'Hearts & stars', 'Hjärtan och stjärnor', 23, 12),
  design('fringe', 'trim', 'Crystal fringe', 'Strassfrans', 12, 12),
  design('angel', 'pocket', 'Winged heart', 'Vinghjärta', 0, 0),
  design('western', 'pocket', 'Western star', 'Westernstjärna', 0, 0),
  design('monarch', 'pocket', 'Monarch', 'Monarkfjäril', 0, 0),
  design('ribbon', 'pocket', 'Silk bow', 'Sidenrosett', 0, 0),
  design('pocket-paisley', 'pocket', 'Paisley & bloom', 'Paisley och blomma', 0, 0),
  design('comet', 'pocket', 'Shooting star', 'Stjärnfall', 0, 0),
  ...DENIM_COLLECTION,
  ...POP_COLLECTION,
];
export const findPrint = (id: unknown) => GARMENT_PRINTS.find((d) => d.id === id);

function animal(p: Pen, leopard: boolean) {
  if (leopard) {
    // Broken rosettes, with alternating heavy shoulders and short ink marks in between.
    for (const [x, y, r, a] of [
      [2, 3, 4, 0.4],
      [12, 1, 3.8, -1],
      [23, 4, 5, 1.4],
      [7, 12, 4, 2],
      [17, 10, 3, -0.6],
      [29, 14, 4.7, -0.9],
      [2, 22, 4.2, 2.2],
      [13, 22, 5.3, 0.55],
      [22.5, 20, 3.8, 1.7],
      [26, 28, 2.3, 0.1],
    ]) {
      const q = p.local(x, y, r / 4, a);
      q.path([-4, 1], [-5, -4, -1, -4, 1, -3]);
      q.path([-2, 3], [2, 4, 5, 1, 3, -2]);
      q.path([-2.8, -0.4], [-3, -2, 0, -2, 1, -1.7]);
      q.path([0, 2], [2, 1.8, 3, 0, 2, -1]);
      q.dot(-3.5, 2);
    }
    for (const [x, y] of [
      [8, 5],
      [17, 4],
      [22, 12],
      [2, 9],
      [7, 18],
      [18, 16],
      [29, 22],
      [20, 26],
      [6, 27],
      [14, 15],
      [28, 8],
    ]) {
      p.dot(x, y);
      p.dot(x + 1, y);
      p.dot(x + 0.5, y + 0.88);
    }
  } else {
    // A periodic warp of the stripe coordinate. Narrow tips split from the main stripe.
    const tau = Math.PI * 2;
    for (let i = 0; i < 32; i++)
      for (let j = 0; j < 28; j++) {
        const u = (tau * i) / 32,
          v = (tau * j) / 28;
        const phi = 4 * v + u + 1.9 * Math.sin(u) + 1.4 * Math.cos(2 * u + v) + 0.42 * Math.sin(3 * u - 2 * v);
        if (
          Math.cos(phi) > 0.35 + 0.43 * Math.cos(2 * u - v) ||
          Math.cos(phi + 2.25) > 0.88 + 0.28 * Math.sin(u + 2 * v)
        )
          p.dot(i, j);
      }
  }
}

function trim(p: Pen, id: string, w: number, h: number) {
  const q = p.local(w / 2, h / 2);
  if (id === 'vine') {
    q.paisley();
    for (const y of [-8, 8]) q.path([-w / 2, y], [w / 2, y]);
  } else if (id === 'chain') {
    for (const y of [-3, 3]) q.path([-5, 0], [0, y], [5, 0]);
    q.ring(0, 0, 1.2, 6);
    q.dot(0, 0);
  } else if (id === 'garden') {
    q.flower();
    for (const flip of [true, false]) {
      const leaf = q.local(0, 0, 1, 0, flip);
      leaf.path([4, 0], [7, -4, 8, -2, 8, 0], [7, 2, 5, 1, 4, 0]);
    }
  } else if (id === 'charm') {
    p.local(6, 5.5).heart();
    p.local(17.5, 6).star(4.9);
  } else if (id === 'festoon') {
    p.path([0, 0.5], [12, 0.5]);
    for (const y of [1.5, 3.4]) p.path([0, y], [2, y + 5, 10, y + 5, 12, y]);
    p.dot(6, 2.5);
    p.dot(6, 8.5);
    p.path([0, 4], [0, 6]);
    p.dot(1.3, 4);
    p.dot(-1.3, 4);
  } else {
    for (let x = 0; x < 12; x++) {
      p.dot(x, 0.5);
      if (x % 2 === 0) for (let j = 1; j <= 10 - Math.abs(x - 6); j++) if (j !== 9 - Math.abs(x - 6)) p.dot(x, j + 0.5);
    }
  }
}

export const canOffset = (id: string) =>
  ['hearts', 'love', 'daisy', 'stellar', 'flight', 'kiss', 'paisley'].includes(id);

export function printCell(d: PrintDesign, p: Pen, random: () => number, offset = false) {
  const { w, h, id } = d;
  if (d.draw) return d.draw(p);
  if (d.group === 'trim') return trim(p, id, w, h);
  if (id === 'classic') return p.dot(0, 0);
  if (['honey', 'bias', 'stagger'].includes(id)) {
    p.dot(0, 0);
    p.dot(w / 2, h / 2);
    return;
  }
  if (id === 'pinstripe') {
    p.dot(0, 0);
    p.dot(1, 0);
    return;
  }
  if (id === 'dust' || id === 'rain') {
    for (let i = 0; i < w * h * 18; i++) p.dot(random() * w, random() * h, id === 'rain' && random() < 0.085);
    return;
  }
  if (id === 'accent' || id === 'checker') {
    for (let i = 0; i < w; i++)
      for (let j = 0; j < h; j++) {
        if (id === 'accent') p.dot(i, j, (i === 1 && j === 1) || (i === 4 && j === 4));
        else if (i < w / 2 === j < h / 2) p.dot(i, j);
      }
    return;
  }
  if (id === 'leopard' || id === 'zebra') return animal(p, id === 'leopard');
  for (const s of [-1, 1]) {
    const q = p.local(
      offset ? (s === 1 ? -w / 2 : 0) : 0,
      (s * h) / 4,
      1,
      id === 'paisley' ? s * 0.31 : id === 'flight' || id === 'kiss' ? s * 0.18 : 0,
      s === 1,
    );
    switch (id) {
      case 'hearts':
        q.heart();
        break;
      case 'love':
        for (const [j, n] of [3, 5, 6, 6, 5, 4, 3, 2, 1].entries())
          for (const side of [-1, 1]) {
            for (let k = 0; k < n; k++) q.dot(side * (k + (j === 0 ? 2 : j === 1 ? 1 : 0)), j - 4);
          }
        break;
      case 'daisy':
        q.flower();
        break;
      case 'stellar':
        q.star(6);
        q.local(5.85, 4).star(1.95, 4, 0.27);
        q.dot(-5, -5);
        break;
      case 'flight':
        q.butterfly();
        break;
      case 'kiss':
        for (const flip of [true, false]) {
          const lip = q.local(0, 0, 1, 0, flip);
          lip.path([0, -2.5], [3, -5, 4, -2, 7, 0], [4, 5, 1, 3.5, 0, 3.5]);
          lip.path([0, 0], [2, -1, 4, 1, 7, 0]);
          lip.path([0, 1.4], [3, 1.4]);
        }
        break;
      case 'paisley':
        q.paisley();
        q.ring(-8, -6.5, 1.24, 6);
        break;
      default:
        throw Error('Unknown print');
    }
  }
}
