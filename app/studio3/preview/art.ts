import { illustration, models, path, photographic } from '../../../studio2/wardrobe';
import { cropOf, ground, photoFor, type Garment } from './ground';

export type Pictures = Readonly<Record<string, string>>;
const raster = /^data:image\/(?:png|webp|jpeg);base64,[a-z0-9+/]+=*$/i;

export function pictureKey(g: Garment) {
  if (photoFor(g)) return '';
  const [, kind, , , , , , style] = models[g.model];
  if (!photographic(g.model)) return 'cloth-' + style + '-' + g.side;
  return kind === 'jeans' ? style : kind + '-' + g.side;
}

// Apply a luminance-based dye only to the photo. Preserve its alpha, crop and
// original data so the project can always return to the photographed colour.
function photoFilter(uid: string, tone: string, enabled?: boolean) {
  if (!enabled) return { defs: '', attr: '' };
  const matrix = [1, 3, 5].map((i) => {
    const channel = parseInt(tone.slice(i, i + 2), 16) / 255;
    return [0.299 * 0.44, 0.587 * 0.44, 0.114 * 0.44, 0, channel * 0.76 - 0.1].join(' ');
  }).join(' ');
  return {
    defs: `<defs><filter id="${uid}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${matrix} 0 0 0 1 0"/></filter></defs>`,
    attr: ` filter="url(#${uid})"`,
  };
}

// Shared by the SVG editor and the optical renderers. Neither the model name nor
// an external URL may enter this markup. IDs are unique across thumbnail grids.
export function artwork(g: Garment, prefix: string, pictures: Pictures = {}) {
  const { w, h, face } = ground(g);
  const uid = 's3f' + prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const [, kind, , , color, , , style] = models[g.model];
  const back = g.side === 'back',
    jeans = kind === 'jeans',
    hood = kind === 'hoodie',
    flare = style === 'flare';
  const tone = /^#[a-f\d]{6}$/i.test(g.tone) ? g.tone : color;
  const shot = g.photos?.[g.side];
  if (shot && raster.test(shot.src)) {
    const tint = photoFilter(uid, tone, g.tintPhotos);
    const crop = cropOf(shot.points);
    const width = face.w / crop.w,
      height = face.h / crop.h;
    const x = face.x - face.w / 2 - crop.x * width,
      y = face.y - face.h / 2 - crop.y * height;
    return (
      `<defs><clipPath id="${uid}cut"><path d="${path(face)}" clip-rule="evenodd"/></clipPath></defs>` +
      tint.defs +
      `<image href="${shot.src}" x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="none" clip-path="url(#${uid}cut)"${tint.attr}/>`
    );
  }
  if (g.photo && raster.test(g.photo)) {
    const tint = photoFilter(uid, tone, g.tintPhotos);
    return tint.defs + `<image href="${g.photo}" x="${face.x - face.w / 2}" y="${face.y - face.h / 2}" width="${face.w}" height="${face.h}" preserveAspectRatio="none"${tint.attr}/>`;
  }
  const key = pictureKey(g);
  const denimFallback =
    (key === 'jeans' || key === 'flare') && !pictures[key] && !!pictures['cloth-wide-' + g.side];
  const src = denimFallback ? pictures['cloth-wide-' + g.side] : pictures[key];
  if (!photographic(g.model) || denimFallback) {
    if (!src || !raster.test(src)) return illustration(style, back, w, h, tone, uid);
    const dye = [1, 3, 5]
      .map((offset) => {
        const channel = parseInt(tone.slice(offset, offset + 2), 16) / 255;
        const depth = 0.58 + 0.58 * channel;
        return [depth, 0, 0, 0, channel * 0.925 - 0.59 * depth].join(' ');
      })
      .join(' ');
    const shader = `<defs><filter id="${uid}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${dye} 0 0 0 1 0"/></filter></defs>`;
    const sample = (x: number, y: number, width: number, height: number) =>
      `<image href="${src}" x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="none" filter="url(#${uid})"/>`;
    if (denimFallback) {
      const outline = path(face);
      return (
        shader +
        `<defs><clipPath id="${uid}panel"><path d="${outline}"/></clipPath></defs><g clip-path="url(#${uid}panel)"><path d="${outline}" fill="${tone}"/>${sample(face.x - face.w / 2, face.y - face.h / 2, face.w, face.h)}</g>`
      );
    }
    return shader + sample(-w / 2, 0, w, h);
  }
  if (!src || !raster.test(src)) return `<path fill="${tone}" d="${path(face)}" fill-rule="evenodd"/>`;
  const offset = jeans ? (flare ? (back ? 928 : 330) : back ? 937 : 320) / 1254 : (hood ? 326 : 320) / 627;
  const top = jeans ? (flare ? 29 : 17) / 1254 : (hood ? 25 : 22) / 627;
  const tint = !jeans || tone.toLowerCase() !== color.toLowerCase();
  const base = jeans ? (flare ? 0.195 : 0.34) : 0.72;
  const matrix = [1, 3, 5]
    .map((start) => {
      const channel = parseInt(tone.slice(start, start + 2), 16) / 255;
      const gain = 0.59 + channel * 0.58 + (jeans ? 0.11 : 0);
      return [0.299 * gain, 0.587 * gain, 0.114 * gain, 0, channel - base * gain].join(' ');
    })
    .join(' ');
  const filter = tint
    ? `<filter id="${uid}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${matrix} 0 0 0 1 0"/></filter>`
    : '';
  const image = `<image id="${uid}img" href="${src}" x="${-w * offset}" y="${-top * h}" width="${w}" height="${h}" preserveAspectRatio="none" ${tint ? 'filter="url(#' + uid + ')"' : ''}/>`;
  const ref = `<use href="#${uid}img"/>`;
  function crop(x: number, y: number, width: number, height: number, shift = 0) {
    return `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${x} ${y + shift} ${width} ${height}" overflow="hidden">${ref}</svg>`;
  }
  // Keep only one face of the denim sheet. For the short tee bring its finished
  // hem up to the torso. The hoodie sheet has a stray sliver below the cuffs.
  let body = ref;
  if (jeans) body = crop(-0.246 * w, -0.03 * h, 0.49 * w, 1.03 * h);
  if (style === 'baby')
    body =
      crop(-0.55 * w, -0.04 * h, 1.1 * w, 0.69 * h) + crop(-0.55 * w, 0.65 * h, 1.1 * w, 0.1 * h, 0.245 * h);
  // Both images end at row 598 of 627. The next garment starts at row 624.
  if (hood) body = crop(-0.55 * w, -0.05 * h, 1.1 * w, 0.99 * h);
  return `<defs>${filter}${image}</defs>${body}`;
}
