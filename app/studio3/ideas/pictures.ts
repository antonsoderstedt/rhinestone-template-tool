import { validImage } from '../../../studio2/atelierRecipes';
import { detectDotPattern, type DotPattern } from '../../../src/lib/rhinestone-engine/studio3/dotPattern';
import { prepareArtwork } from './artwork';
import { localCall } from './ideas';
import { fitRasterHeight, rectifiedImage, type Bow, type Corner, type Measurement } from './rectify';

export type Picture = {
  name: string;
  preview: string;
  reference: string;
  image: { widthPx: number; heightPx: number; rgba: Uint8ClampedArray };
  raw?: Picture['image'];
  pattern?: DotPattern;
  id?: string;
  file?: File;
  correction?: { original: Picture; corners: Corner[]; measure?: Measurement; bow?: Bow };
  initial?: { invert: boolean; threshold: number; transparent: boolean };
};

// A 1024px conversion is sufficient for ordinary stencils. Tiny individual
// dots disappear at that scale, so inspect the upload before downsampling.
function inspectPixels(image: HTMLImageElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const w = image.naturalWidth,
    h = image.naturalHeight;
  const ratio = Math.min(1, 4096 / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * ratio));
  canvas.height = Math.max(1, Math.round(h * ratio));
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { widthPx: imageData.width, heightPx: imageData.height, rgba: imageData.data };
}

async function readImage(url: string) {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    throw Error('Bilden kunde inte läsas. Prova PNG, JPG eller WebP.');
  }
  const w = image.naturalWidth,
    h = image.naturalHeight;
  if (!w || !h || Math.max(w, h) > 16000 || w * h > 50_000_000) throw Error('Välj en mindre bild.');
  return image;
}
async function decode(url: string, name: string, inspect = false, measure?: Measurement): Promise<Picture> {
  const image = await readImage(url);
  const w = image.naturalWidth,
    h = image.naturalHeight;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('Kunde inte läsa bildens pixlar.');
  const pattern = inspect ? (detectDotPattern(inspectPixels(image, canvas, ctx)) ?? undefined) : undefined;
  const ratio = Math.min(1, 1024 / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * ratio));
  const heightPx = Math.max(1, Math.round(h * ratio));
  canvas.height = measure || h <= w * 30 ? fitRasterHeight(canvas.width, heightPx, measure) : heightPx;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { image: prepared, ...initial } = prepareArtwork({
    widthPx: pixels.width,
    heightPx: pixels.height,
    rgba: pixels.data,
  });
  const raw = initial.hasAlpha
    ? { widthPx: pixels.width, heightPx: pixels.height, rgba: pixels.data.slice() }
    : undefined;
  pixels.data.set(prepared.rgba);
  ctx.putImageData(pixels, 0, 0);
  const preview = canvas.toDataURL('image/png');
  // Only the optional Draw Things reference must be square.
  canvas.width = canvas.height = 512;
  ctx.fillStyle = initial.invert ? 'black' : 'white';
  ctx.fillRect(0, 0, 512, 512);
  const scale = 512 / Math.max(w, h);
  ctx.drawImage(image, (512 - w * scale) / 2, (512 - h * scale) / 2, w * scale, h * scale);
  return {
    name: name.slice(0, 120),
    preview,
    pattern,
    reference: canvas.toDataURL('image/png'),
    raw,
    image: prepared,
    initial,
  };
}
export async function upload(file: File): Promise<Picture> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 12 * 1024 ** 2)
    throw Error('Välj PNG, JPG eller WebP upp till 12 MB.');
  const url = URL.createObjectURL(file);
  try {
    return { ...(await decode(url, file.name, true)), file };
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function generate(
  signal: AbortSignal,
  imagePrompt: string,
  render: string,
  strength: number,
  source?: Picture
) {
  const result = await localCall('image', signal, {
    imagePrompt,
    render,
    strength,
    reference: source?.reference,
    seed: crypto.getRandomValues(new Uint32Array(1))[0],
  });
  if (!validImage(result.image)) throw Error('Ingen bild kom tillbaka. Försök igen.');
  return decode(result.image, 'AI · ' + imagePrompt);
}

export function pictureFile(picture: Picture) {
  if (picture.file) return picture.file;
  if (!picture.preview.startsWith('data:image/png;base64,')) throw Error('Bildformatet kan inte sparas.');
  const bin = atob(picture.preview.split(',')[1]);
  const data = Uint8Array.from(bin, (char) => char.charCodeAt(0));
  return new File([data], picture.name.slice(0, 75) + '.png', { type: 'image/png' });
}
export async function makeThumbnail(preview: string) {
  if (!/^data:image\/(?:jpeg|png|webp);base64,/.test(preview)) throw Error('Bilden kunde inte sparas.');
  const image = new Image();
  image.src = preview;
  await image.decode();
  const canvas = document.createElement('canvas');
  const ratio = Math.min(1, 300 / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * ratio));
  canvas.height = Math.max(1, Math.round(image.height * ratio));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Kunde inte skapa en miniatyr.');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/webp', 0.86);
}

async function correctedFile(original: Picture, corners: Corner[], measure?: Measurement, bow?: Bow) {
  const url = URL.createObjectURL(pictureFile(original));
  try {
    const image = await readImage(url);
    const canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw Error('Kunde inte läsa bilden.');
    const output = rectifiedImage(inspectPixels(image, canvas, ctx), corners, measure, bow);
    canvas.width = output.widthPx;
    canvas.height = output.heightPx;
    ctx.putImageData(new ImageData(output.rgba, output.widthPx, output.heightPx), 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw Error('Kunde inte skapa en kopia. Välj en mindre yta.');
    const name = original.name.replace(/\.(?:png|webp|jpe?g)$/i, '').slice(0, 90) + ' · upprätad.png';
    return new File([blob], name, { type: 'image/png' });
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function correctedPicture(
  source: Picture,
  corners: Corner[],
  measure?: Measurement,
  bow?: Bow
): Promise<Picture> {
  const original = source.correction?.original ?? source;
  const file = await correctedFile(original, corners, measure, bow);
  const url = URL.createObjectURL(file);
  try {
    const data = await decode(url, file.name, true, measure);
    return { ...data, id: crypto.randomUUID(), file, correction: { original, corners, measure, bow } };
  } finally {
    URL.revokeObjectURL(url);
  }
}
