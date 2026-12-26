import samples from './drape.json';
import type { Fabric } from './finishes';
import { models, photographic } from '../../../studio2/wardrobe';
import { fitFor } from './fit';
import { photoFor, type Garment } from './ground';

// Poly Haven OpenGL normal maps. Repeat distances are the physical size of
// each scan in millimetres. Linen and corduroy stand in for coarse and ribbed yarn.
export const weaveSamples = {
  jersey: { id: 'cotton_jersey', w: 263.6, h: 263.8, gain: 0.43 },
  fleece: { id: 'knitted_fleece', w: 266.4, h: 270.4, gain: 0.55 },
  denim: { id: 'denim_fabric_03', w: 271.4, h: 271, gain: 0.62 },
  canvas: { id: 'rough_linen', w: 270.7, h: 271.3, gain: 0.56 },
  rib: { id: 'ribbed_corduroy', w: 266.4, h: 266.7, gain: 0.52 },
  satin: { id: 'crepe_satin', w: 263.2, h: 267.9, gain: 0.28 },
} as const satisfies Record<Fabric, { id: string; w: number; h: number; gain: number }>;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
function sampleGrid(sample: typeof samples.tee, u: number, v: number) {
  const { cols, rows, depth } = sample;
  const x = clamp(u + 0.5) * cols,
    y = clamp(v) * rows;
  const i = Math.min(cols - 1, Math.floor(x)),
    j = Math.min(rows - 1, Math.floor(y));
  const at = (row: number) => {
    const k = row * (cols + 1) + i;
    return depth[k] + (x - i) * (depth[k + 1] - depth[k]);
  };
  return (at(j) + (y - j) * (at(j + 1) - at(j))) / 10;
}

// Use the same world-space offset for both sides. Keep the opening between
// trouser legs continuous and taper the load at anchors and the outer seams.
export function drapeFor(g: Garment) {
  if (photoFor(g)) return;
  const [, kind, , , , , , style] = models[g.model];
  if (['cap', 'beanie', 'pouch'].includes(style)) return;
  const legs = kind === 'jeans' || ['jogger', 'sweat', 'cargo'].includes(style);
  const bag = style === 'tote' || style === 'sack';
  const top = !legs && !bag;
  const profile = legs
    ? samples.leg
    : bag
      ? samples.bag
      : kind === 'hoodie' || style === 'crew'
        ? samples.hoodie
        : samples.tee;
  const { w } = fitFor(g);
  const width = legs
    ? (photographic(g.model) ? 0.435 : 1) * w * 0.5
    : top && !['strap', 'tank', 'skirt'].includes(style)
      ? 0.54 * w
      : w;
  const gain = Math.min(1.25, width / profile.width);
  const start =
    style === 'tote' ? 0.368 : style === 'shorts' ? 0.6 : legs ? 0.265 : kind === 'hoodie' ? 0.3 : 0.17;
  const spread = top ? w / width : 1;
  return (u: number, v: number) => {
    const t = (v - start) / (1 - start);
    if (t <= 0) return 0;
    const x = legs ? (u < 0 ? 2 * u + 0.5 : 2 * u - 0.5) : u * spread;
    const fade = ease(t / 0.23) * ease((0.5 - Math.abs(x)) / 0.15);
    return gain * fade * sampleGrid(profile, x, t);
  };
}
