import { contains, type Face } from '../../studio2/wardrobe';
import type { Box } from './project';

const terms: Record<string, string> = {
  raka: 'straight',
  utsvängda: 'flared',
  vida: 'wide leg',
  smala: 'slim',
  klassisk: 'classic',
  kort: 'cropped',
  Linne: 'Tank',
  ribbat: 'ribbed',
  'med dragkedja': 'zip-up',
  Sporttröja: 'Jersey',
  Cargobyxor: 'Cargo trousers',
  Jeansshorts: 'Denim shorts',
  Jeanskjol: 'Denim skirt',
  Topp: 'Top',
  långärmad: 'long sleeve',
  'smala band': 'thin straps',
  'V-ringad': 'V-neck',
  Pikétröja: 'Polo shirt',
  basket: 'basketball',
  Mjukisbyxor: 'Sweatpants',
  barn: 'kids',
  Shoppingväska: 'Shopper',
  Necessär: 'Toiletry bag',
  Gympapåse: 'Drawstring bag',
  Keps: 'Cap',
  Mössa: 'Beanie',
  vänster: 'left',
  höger: 'right',
  Lår: 'Thigh',
  Bakficka: 'Back pocket',
  Linning: 'Waistband',
  'Längs benet': 'Along leg',
  Underben: 'Lower leg',
  Benslut: 'Leg opening',
  Sidorand: 'Side stripe',
  Framficka: 'Front pocket',
  Rygg: 'Back',
  Skuldra: 'Shoulder',
  Ärm: 'Sleeve',
  Nacke: 'Nape',
  Nederkant: 'Hem',
  Bröst: 'Chest',
  'Mitt på': 'Centre',
  'Under handtagen': 'Under handles',
  'Nedre hörn': 'Bottom corner',
  'Längs sidan': 'Along side',
  Mudd: 'Cuff',
  'Under huvan': 'Under hood',
  Magficka: 'Pouch pocket',
  Benficka: 'Cargo pocket',
  Byxben: 'Leg',
  Bakstycke: 'Back panel',
  Framstycke: 'Front panel',
  'Övre kant': 'Top edge',
  'Ovanför öppningen': 'Above opening',
  Uppvik: 'Fold',
  'Övre del': 'Upper panel',
};
export function garmentLabel(label: string, sv: boolean) {
  return sv
    ? label
    : label
        .split(' · ')
        .map((s) => terms[s] ?? s)
        .join(' · ');
}

// A rectangular vinyl transfer cannot bridge a neckline, leg opening or strap hole.
// If its centre is in the fabric, any loss of coverage requires a ring in the open box.
// Clip each segment parametrically to catch narrow cutouts between sample points.
export function coversVinyl(face: Face, rect: Box, cx: number, cy: number) {
  const x = cx + rect.x,
    y = cy + rect.y;
  if (!contains(face, x + rect.w / 2, y + rect.h / 2)) return false;
  for (const ring of face.rings) {
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i],
        [bx, by] = ring[(i + 1) % ring.length];
      let low = 0,
        high = 1;
      for (const [start, delta, min, size] of [
        [ax, bx - ax, x, rect.w],
        [ay, by - ay, y, rect.h],
      ]) {
        if (!delta) {
          if (start <= min || start >= min + size) {
            high = -1;
            break;
          }
        } else {
          const a = (min - start) / delta,
            b = (min + size - start) / delta;
          low = Math.max(low, Math.min(a, b));
          high = Math.min(high, Math.max(a, b));
        }
      }
      if (low < high) return false;
    }
  }
  return true;
}
