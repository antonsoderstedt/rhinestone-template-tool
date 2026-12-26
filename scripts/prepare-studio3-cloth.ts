// Bake original model-space diffuse maps. Run with tsx, no network or AI required.
// Cloth swatches and light maps were created locally with SDXL. Light maps
// are based on each style's neutral template, not private photos or artwork.
// Shape, openings, seams and coordinates stay with the calibrated panel.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { models, photographic, illustration, sizeFor } from '../studio2/wardrobe';
import { textile } from '../app/studio3/preview/fit';

const size = 1136;
const square = { width: size, height: size };
const styles = [
  ...new Set(
    Object.keys(models)
      .filter((k) => !photographic(k))
      .map((k) => models[k][7])
  ),
];
const clamp = (n: number) => Math.min(255, Math.max(0, n));
const bell = (n: number) => Math.exp(-n * n);
const { sin, cos } = Math;
async function bake(model: string, side: 'front' | 'back') {
  const [, , , , tone, , , style] = models[model];
  const material = textile({ model, side, tone, size: sizeFor(model) });
  const denim = material === 'denim';
  const legs = denim || ['cargo', 'jogger', 'sweat'].includes(style);
  const panel = illustration(style, side === 'back', size, size, '#a0a0a0', 'cloth').replace(
    /<rect [^>]*fill="url\(#cloth(?:shade|light|weave)\)"[^>]*\/>/g,
    ''
  );
  const mesh = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-size / 2} 0 ${size} ${size}">${panel}</svg>`
  );
  const base = await sharp(mesh).ensureAlpha().raw().toBuffer();
  const fiber = await sharp('scripts/studio3-materials/' + material + '.webp')
    .resize(size, size)
    .greyscale()
    .raw()
    .toBuffer();
  const fine = await sharp(fiber, { raw: { ...square, channels: 1 } })
    .greyscale()
    .blur(2.4)
    .raw()
    .toBuffer();
  const shade = await sharp(base, { raw: { ...square, channels: 4 } })
    .extractChannel(3)
    .blur(13)
    .raw()
    .toBuffer();
  const seam = await sharp(base, { raw: { ...square, channels: 4 } })
    .extractChannel(0)
    .blur(3)
    .raw()
    .toBuffer();
  const lighting = await sharp('scripts/studio3-materials/light/' + style + '-' + side + '.webp')
    .resize(size, size, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer();
  let samples = 0,
    level = 0;
  for (let k = 0; k < lighting.length; k++)
    if (shade[k] > 248 && lighting[k] < 226) {
      samples++;
      level += lighting[k];
    }
  const mid = level / Math.max(1, samples);
  const out = Buffer.alloc(base.length);
  const seed = (styles.indexOf(style) + 3) * (side === 'front' ? 1 : 4.5);
  // Cross-lighting and tension creases at the underarm, hem and knee.
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = i + j * size;
      if (base[k * 4 + 3] === 0) continue;
      const x = i / size - 0.5,
        y = j / size;
      const d = Math.abs(x);
      const sway = sin(8 * y + seed) * 0.014 + 0.013 * sin(25 * x + 3 * y);
      const a = x + sway + 0.004 * cos(38 * y + seed) * sin(19 * x);
      const roll = sin(21 * a + seed) * 7 + cos(41 * a - 3 * y) * 4 + sin(83 * a + 5 * y) * 2;
      const darts = (angle: number, width: number, length: number) => {
        const t = (y - angle) / width;
        return (bell(t) * 10 - bell(t - 1.6) * 22) * bell((d - 0.23) / length);
      };
      const folds = legs
        ? darts(0.1 + 0.23 * d, 0.011, 0.15) +
          darts(0.16 + 0.27 * d, 0.017, 0.17) +
          darts(0.67 - 0.42 * d, 0.02, 0.14)
        : darts(0.19 + 0.8 * d, 0.013, 0.09) +
          darts(0.25 + 0.91 * d, 0.024, 0.12) +
          darts(0.46 - 0.38 * d, 0.013, 0.12) +
          darts(0.94 - 0.48 * d, 0.021, 0.15);
      const valley = bell((d - (legs ? 0.275 : 0.24) - 0.045 * cos(4 * y)) / 0.027);
      const pull = legs ? 0.54 : 0.34;
      const tension = bell((y - pull) / 0.14) * bell((d - 0.28) / 0.2);
      const v = 112 * y + 36 * d + sin(17 * x + seed) * 3;
      const creases =
        (tension + 0.48 * bell((y - 0.91) / 0.081)) * (sin(v) + 0.42 * cos(2 * v) + 0.21 * sin(3.2 * v)) * 13;
      const wash = denim
        ? 20 * bell((d - 0.234) / 0.11) * bell((y - 0.34) / 0.21) - 17 * bell((y - 0.065) / 0.012)
        : 0;
      const dim = shade[k] / 255;
      const occlusion = -56 * (1 - dim) - 14 * valley;
      const fibers = (fiber[k] - fine[k]) * (material === 'jersey' ? 1.26 : 0.46);
      const thread = 0.63 * (base[k * 4] - 160) + 0.17 * (seam[k] - 160);
      // Ignore the white background, including any mismatch around boundaries.
      const fit = Math.max(0, Math.min(1, (dim - 0.72) * 5, (229 - lighting[k]) / 23));
      const weight = fit * (style === 'crew' ? 0.24 : 0.91);
      const reflected = (lighting[k] - mid) * weight;
      const light =
        158 +
        reflected +
        (roll + folds + creases + wash) * (1 - weight * 0.6) +
        occlusion +
        fibers +
        thread -
        10 * x -
        9 * y +
        5;
      out.fill(clamp(light), 4 * k, 4 * k + 3);
      out[k * 4 + 3] = base[k * 4 + 3];
    }
  const dest = 'public/studio3-cloth/' + style + '-' + side + '.webp';
  await sharp(out, { raw: { ...square, channels: 4 } })
    .webp({ quality: 85, alphaQuality: 100 })
    .toFile(dest);
  console.log(dest);
}
async function run() {
  await mkdir('public/studio3-cloth', { recursive: true });
  for (const style of styles) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(style)) continue;
    const model = Object.keys(models).find((k) => models[k][7] === style)!;
    for (const side of ['front', 'back'] as const) await bake(model, side);
  }
}
void run();
