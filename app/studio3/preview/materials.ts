import { createFabricPhoto } from '../../../studio2/fabricPhoto';
import { contains, path } from '../../../studio2/wardrobe';
import { ground } from './ground';
import { loadPictures } from './GroundArt';
import { artwork, pictureKey } from './art';
import { dimensions, frame, onImage, type Frame, type Print, type View } from './framing';
import { lostDots } from './inspection';
import type { Fabric } from './finishes';

export type Renderer = {
  draw: (canvas: HTMLCanvasElement, view: View) => void;
  dispose: () => void;
  missing: number;
  missingBySide?: Partial<Record<'front' | 'back', number>>;
  missingRegion?: Partial<Record<'front' | 'back', Frame | null>>;
  focusBox?: Frame;
  reverseBox?: Frame;
  step?: (dt: number, wind: number, stiffness: number) => void;
  reset?: () => void;
  canDrape?: boolean;
  prepareFabric?: (fabric: Fabric, signal: AbortSignal) => Promise<void>;
};
export type Materials = Awaited<ReturnType<typeof materials>>;

function layer(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Bilden kan inte visas i den här webbläsaren.');
  return ctx;
}

// Get the actual printed extents, including rotated foil lettering and cutouts.
// Pixel sampling is for the view's zoom button only.
function detail({ dots }: Print, foil: HTMLCanvasElement | null, box: Frame) {
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  function add(x: number, y: number, dx: number, dy: number) {
    x0 = Math.min(x0, x - dx);
    x1 = Math.max(x1, x + dx);
    y0 = Math.min(y0, y - dy);
    y1 = Math.max(y1, y + dy);
  }
  for (const { x, y, d } of dots) add(x, y, d / 2, d / 2);
  if (foil) {
    const n = 320;
    const c = layer(n, n);
    c.drawImage(foil, 0, 0, n, n);
    const data = c.getImageData(0, 0, n, n).data;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        if (data[(x + n * y) * 4 + 3])
          add(box.x + (x / n - 0.5) * box.w, box.y + (y / n - 0.5) * box.h, box.w / n, box.h / n);
      }
  }
  if (!Number.isFinite(x0)) return null;
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}

export async function materials(print: Print, signal: AbortSignal) {
  const { garment, vinyl, dots } = print;
  const { face } = ground(garment);
  const box = frame(garment);
  const { width, height } = dimensions(box.w / box.h, 2400);
  const cloth = layer(width, height);
  const assets = await loadPictures(garment);
  signal.throwIfAborted();
  const svg = artwork(garment, 'sample', assets);
  const viewBox = [box.x - box.w / 2, box.y - box.h / 2, box.w, box.h].join(' ');
  const image = new Image();
  image.src =
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" preserveAspectRatio="none" viewBox="${viewBox}">${svg}</svg>`
    );
  await image.decode();
  signal.throwIfAborted();
  cloth.drawImage(image, 0, 0);
  let foil: HTMLCanvasElement | null = null;
  if (vinyl.length) {
    const c = layer(width, height);
    c.scale(width / box.w, height / box.h);
    c.translate(box.w / 2 - box.x, box.h / 2 - box.y);
    c.clip(new Path2D(path(face)), 'evenodd');
    for (const piece of vinyl) {
      c.fillStyle = piece.color;
      c.fill(new Path2D(piece.path), 'evenodd');
    }
    c.resetTransform();
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(cloth.canvas, 0, 0);
    foil = c.canvas;
  }
  const outside = dots.filter(({ x, y, d }) => !contains(face, x, y, d / 2)).length;
  const fallback = !!pictureKey(garment) && !assets[pictureKey(garment)];
  const flat = photographicView(cloth.canvas, foil, print, box);
  return { cloth: cloth.canvas, foil, region: detail(print, foil, box), box, print, outside, fallback, flat };
}

function photographicView(
  cloth: HTMLCanvasElement,
  foil: HTMLCanvasElement | null,
  print: Print,
  box: Frame
) {
  const base = layer(cloth.width, cloth.height);
  base.drawImage(cloth, 0, 0);
  if (foil) {
    base.globalAlpha = 0.94;
    base.drawImage(foil, 0, 0);
  }
  const gems = print.dots.map((p) => ({ ...p, ...onImage(box, p) }));
  const photo = createFabricPhoto(base.canvas, box.w, box.h, gems);
  const spec = foil && layer(Math.ceil(foil.width / 2), Math.ceil(foil.height / 2));
  let last = Infinity;
  function draw(canvas: HTMLCanvasElement, view: View) {
    photo(canvas, { ...view, centerX: box.w / 2, centerY: box.h / 2 });
    if (!spec || !foil || !view.power) return;
    const { width, height } = spec.canvas;
    if (last !== view.angle) {
      const radians = (view.angle * Math.PI) / 180;
      const dx = (width * Math.cos(radians)) / 2,
        dy = (height * Math.sin(radians)) / 2;
      const sheen = spec.createLinearGradient(
        width / 2 - dx,
        height / 2 - dy,
        width / 2 + dx,
        height / 2 + dy
      );
      [
        [0.29, 0],
        [0.44, 0.28],
        [0.51, 0.06],
        [0.67, 0.39],
        [0.83, 0],
      ].forEach(([x, k]) => sheen.addColorStop(x, `rgba(255,255,246,${k})`));
      spec.globalCompositeOperation = 'copy';
      spec.drawImage(foil, 0, 0, width, height);
      spec.globalCompositeOperation = 'source-in';
      spec.fillStyle = sheen;
      spec.fillRect(0, 0, width, height);
      last = view.angle;
    }
    const s = Math.min(canvas.width / box.w, canvas.height / box.h) * view.zoom;
    const ctx = canvas.getContext('2d')!;
    ctx.save();
    ctx.globalAlpha = view.power;
    ctx.drawImage(
      spec.canvas,
      canvas.width * (0.5 + view.panX) - (box.w * s) / 2,
      canvas.height * (0.5 + view.panY) - (box.h * s) / 2,
      box.w * s,
      box.h * s
    );
    ctx.restore();
  }
  const missingRegion = { [print.garment.side]: lostDots(print.dots, photo.misses, [], []).region };
  return { draw, missing: photo.misses.length, misses: photo.misses, missingRegion, dispose() {} };
}
