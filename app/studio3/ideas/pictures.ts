import { validImage } from '../../../studio2/atelierRecipes';
import {
  analyzeDotPattern,
  type DotAnalysis,
  type DotBackground,
  type DotCandidate,
  type DotPattern,
} from '../../../src/lib/rhinestone-engine/studio3/dotPattern';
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
  scan?: DotScan;
  id?: string;
  file?: File;
  correction?: { original: Picture; corners: Corner[]; measure?: Measurement; bow?: Bow };
  initial?: { invert: boolean; threshold: number; transparent: boolean };
};

export type DotScan = DotAnalysis & {
  widthPx: number;
  heightPx: number;
  corrections?: { added: DotCandidate[]; removed: DotCandidate[] };
};

// A scan may shift a centre within one source sample. Consume each reference
// once, so that a duplicated hit never cancels out a missing neighbour.
export function scanDifference(before: DotCandidate[], after: DotCandidate[]) {
  const cells = new Map<number, number[]>();
  const key = (p: DotCandidate) => Math.floor(p.x) + 10000 * Math.floor(p.y);
  before.forEach((p, i) => {
    const id = key(p);
    const cell = cells.get(id);
    if (cell) cell.push(i);
    else cells.set(id, [i]);
  });
  const taken = new Set<number>();
  const gained: DotCandidate[] = [];
  const links = after.map((p) => {
    let chosen = -1,
      distance = 1 + 1e-8;
    const id = key(p);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const cell = cells.get(id + dx + 10000 * dy);
        if (!cell) continue;
        for (const index of cell) {
          const old = before[index];
          const d = (old.x - p.x) ** 2 + (old.y - p.y) ** 2;
          if (!taken.has(index) && d < distance) {
            chosen = index;
            distance = d;
          }
        }
      }
    if (chosen < 0) gained.push(p);
    else taken.add(chosen);
    return chosen;
  });
  return { links, gained, lost: before.filter((_, i) => !taken.has(i)) };
}

export function correctDot(scan: DotScan, point: DotCandidate, remove: boolean): DotScan {
  const { added = [], removed = [] } = scan.corrections ?? {};
  const candidates = remove ? scan.candidates.filter((p) => p !== point) : [...scan.candidates, point];
  return {
    ...scan,
    candidates,
    pattern: null,
    reason: candidates.length < 8 ? 'few' : scan.reason === 'ambiguous' ? 'ambiguous' : null,
    corrections: {
      added: remove ? added.filter((p) => p !== point) : [...added, point],
      removed: remove ? [...removed, point] : removed,
    },
  };
}

function preserveCorrections(scan: DotScan, previous: DotScan): DotScan {
  const corrections = previous.corrections;
  if (!corrections) return scan;
  if (scan.widthPx !== previous.widthPx || scan.heightPx !== previous.heightPx)
    throw Error('Bildmåtten har ändrats. Kontrollera rättningarna innan du läser om bilden.');
  const { added, removed } = corrections;
  // Explicitly placed points win over a recovered automatic centre.
  const automatic = scanDifference(added, scanDifference(removed, scan.candidates).gained).gained;
  const candidates = [...automatic, ...added];
  if (candidates.length > 40000) throw Error('Med rättningarna blir det fler än 40 000 prickar.');
  return {
    ...scan,
    corrections,
    pattern: null,
    candidates,
    reason: candidates.length < 8 ? 'few' : scan.reason === 'empty' ? 'ambiguous' : scan.reason,
  };
}
function scanDots(pixels: Picture['image'], sensitivity = 50, background: DotBackground = 'auto'): DotScan {
  const { widthPx, heightPx } = pixels;
  return { ...analyzeDotPattern(pixels, sensitivity, background), widthPx, heightPx };
}

export type ScanBox = { left: number; top: number; right: number; bottom: number };
export const inside = (box: ScanBox, p: { x: number; y: number }) =>
  p.x >= box.left && p.x < box.right && p.y >= box.top && p.y < box.bottom;

// A different sensitivity can shift the centre of the same component over
// the border. Do not count it twice or lose it from both halves.
function checkBorder(box: ScanBox, before: DotCandidate[], after: DotCandidate[]) {
  const cells = new Map<number, DotCandidate[]>();
  const largest = (d: number, p: DotCandidate) => Math.max(d, p.diameter / 2);
  const side = Math.max(before.reduce(largest, 4), after.reduce(largest, 4));
  const key = (p: DotCandidate) => Math.floor(p.x / side) + 4096 * Math.floor(p.y / side);
  for (const p of before) {
    if (
      Math.min(
        Math.abs(p.x - box.left),
        Math.abs(p.x - box.right),
        Math.abs(p.y - box.top),
        Math.abs(p.y - box.bottom)
      ) > side
    )
      continue;
    const list = cells.get(key(p));
    if (list) list.push(p);
    else cells.set(key(p), [p]);
  }
  if (!cells.size) return;
  for (const p of after) {
    const id = key(p);
    for (let y = -1; y <= 1; y++)
      for (let x = -1; x <= 1; x++) {
        const list = cells.get(id + x + 4096 * y);
        if (
          list?.some(
            (q) =>
              inside(box, p) !== inside(box, q) &&
              Math.hypot(p.x - q.x, p.y - q.y) < Math.max(p.diameter, q.diameter) / 2
          )
        )
          throw Error(
            'En prick har flyttat sig över utsnittets gräns. Flytta kanten en bit från pricken och försök igen.'
          );
      }
  }
}

// Only replace observations within the selected rectangle. Keep the coordinate
// system of the whole image so a page measurement still means the same thing.
export function scanRegion(
  pixels: Picture['image'],
  sensitivity: number,
  previous: DotScan,
  box?: ScanBox,
  background: DotBackground = 'auto'
): DotScan {
  if (!box) return preserveCorrections(scanDots(pixels, sensitivity, background), previous);
  const { widthPx, heightPx } = pixels;
  const { left, right, top, bottom } = box;
  if (
    widthPx !== previous.widthPx ||
    heightPx !== previous.heightPx ||
    ![left, top, right, bottom].every(Number.isInteger) ||
    left < 0 ||
    top < 0 ||
    right > widthPx ||
    bottom > heightPx ||
    right - left < 3 ||
    bottom - top < 3
  )
    throw Error('Välj ett större utsnitt inom bilden.');
  // Scan past the border to avoid splitting a dot into a second centre.
  const pad = Math.ceil(previous.candidates.reduce((largest, p) => Math.max(largest, p.diameter), 16));
  const x0 = Math.max(0, left - pad),
    y0 = Math.max(0, top - pad);
  const w = Math.min(widthPx, right + pad) - x0,
    h = Math.min(heightPx, bottom + pad) - y0;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let row = 0; row < h; row++) {
    const offset = ((row + y0) * widthPx + x0) * 4;
    rgba.set(pixels.rgba.subarray(offset, offset + 4 * w), row * w * 4);
  }
  const crop = analyzeDotPattern({ widthPx: w, heightPx: h, rgba }, sensitivity, background);
  const points = crop.candidates.map((p) => ({
    ...p,
    x: p.x + x0,
    y: p.y + y0,
    uncertain: p.uncertain || !!crop.reason,
  }));
  checkBorder(box, previous.candidates, points);
  const hits = points.filter((p) => inside(box, p));
  if (!hits.length) throw Error('Inga prickar i utsnittet. De tidigare markeringarna finns kvar.');
  const candidates = previous.candidates.filter((p) => !inside(box, p)).concat(hits);
  if (candidates.length > 40000) throw Error('Utsnittet ger fler än 40 000 prickar.');
  return preserveCorrections(
    {
      widthPx,
      heightPx,
      candidates,
      reason: candidates.length < 8 ? 'few' : previous.reason === 'ambiguous' ? 'ambiguous' : null,
      pattern: null,
    },
    previous
  );
}
export async function rescan(
  picture: Picture,
  sensitivity: number,
  previous: DotScan,
  box?: ScanBox,
  background: DotBackground = 'auto'
) {
  if (!picture.file) return scanRegion(picture.raw ?? picture.image, sensitivity, previous, box, background);
  const url = URL.createObjectURL(picture.file);
  try {
    const image = await readImage(url);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw Error('Kunde inte läsa bildens pixlar.');
    return scanRegion(inspectPixels(image, canvas, ctx), sensitivity, previous, box, background);
  } finally {
    URL.revokeObjectURL(url);
  }
}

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
  const scan = inspect ? scanDots(inspectPixels(image, canvas, ctx)) : undefined;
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
    scan,
    pattern: scan?.pattern ?? undefined,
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
