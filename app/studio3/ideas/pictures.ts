import { validImage } from '../../../studio2/atelierRecipes';
import { detectDotPattern, type DotPattern } from '../../../src/lib/rhinestone-engine/studio3/dotPattern';
import { localCall } from './ideas';

export type Picture = {
  name: string;
  preview: string;
  reference: string;
  image: { widthPx: number; heightPx: number; rgba: Uint8ClampedArray };
  pattern?: DotPattern;
};

// A 1024px conversion is sufficient for ordinary stencils. Tiny individual
// dots disappear at that scale, so inspect the upload before downsampling.
function inspectDots(image: HTMLImageElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const w = image.naturalWidth,
    h = image.naturalHeight;
  const ratio = Math.min(1, 4096 / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * ratio));
  canvas.height = Math.max(1, Math.round(h * ratio));
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return (
    detectDotPattern({ widthPx: imageData.width, heightPx: imageData.height, rgba: imageData.data }) ?? undefined
  );
}

async function decode(url: string, name: string, inspect = false): Promise<Picture> {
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
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('Kunde inte läsa bildens pixlar.');
  const pattern = inspect ? inspectDots(image, canvas, ctx) : undefined;
  const ratio = Math.min(1, 1024 / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * ratio));
  canvas.height = Math.max(1, Math.round(h * ratio));
  ctx.fillStyle = pattern?.inverted ? 'black' : 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const preview = canvas.toDataURL('image/png');
  // Only the optional Draw Things reference must be square.
  canvas.width = canvas.height = 512;
  ctx.fillStyle = pattern?.inverted ? 'black' : 'white';
  ctx.fillRect(0, 0, 512, 512);
  const scale = 512 / Math.max(w, h);
  ctx.drawImage(image, (512 - w * scale) / 2, (512 - h * scale) / 2, w * scale, h * scale);
  return {
    name: name.slice(0, 120),
    preview,
    pattern,
    reference: canvas.toDataURL('image/png'),
    image: { widthPx: pixels.width, heightPx: pixels.height, rgba: pixels.data },
  };
}
export async function upload(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 12 * 1024 ** 2)
    throw Error('Välj PNG, JPG eller WebP upp till 12 MB.');
  const url = URL.createObjectURL(file);
  try {
    return await decode(url, file.name, true);
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function generate(
  signal: AbortSignal,
  imagePrompt: string,
  render: string,
  strength: number,
  source?: Picture,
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
