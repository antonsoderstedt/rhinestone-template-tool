import { localCall } from '../ideas/ideas';
import { frame } from '../preview/framing';
import { artwork } from '../preview/art';
import { loadPictures } from '../preview/GroundArt';
import type { Project } from '../project';
import type { Scene } from '../scene';
import { sanitizeTaste, type Taste } from './styleMemory';

export type Analysis = Taste & { observation: string; advice: string; picks: number[] };

export async function reviewImage(
  input: {
    mode: 'canvas' | 'style' | 'looks';
    reference: string;
    prompt?: string;
    context?: string;
    choices?: string[];
  },
  signal: AbortSignal
): Promise<Analysis> {
  const { analysis: data } = await localCall('vision', signal, input);
  signal.throwIfAborted();
  const taste = sanitizeTaste(data);
  const answer = data as Partial<Analysis> | undefined;
  if (!taste || typeof answer?.observation !== 'string' || typeof answer?.advice !== 'string')
    throw Error('Crystal kunde inte tolka bilden. Försök igen.');
  return {
    ...taste,
    observation: answer.observation.slice(0, 260),
    advice: answer.advice.slice(0, 260),
    picks: Array.isArray(answer.picks) ? answer.picks.filter(Number.isInteger).slice(0, 3) : [],
  };
}

export async function locateEyes(reference: string, signal: AbortSignal) {
  const { analysis } = await localCall('vision', signal, { mode: 'eyes', reference });
  signal.throwIfAborted();
  const { eyes } = (analysis ?? {}) as { eyes?: { x: number; y: number; rx: number; ry: number }[] };
  if (!Array.isArray(eyes)) return [];
  return eyes
    .filter((p) => p && [p.x, p.y, p.rx, p.ry].every((v) => Number.isFinite(v) && v > 0 && v < 1))
    .slice(0, 2);
}

// Render only the visible face and its real layout. Exclude guides, rulers,
// the companion and selection chrome regardless of viewport or zoom.
export async function garmentView(p: Project, scene: Scene, signal: AbortSignal, edge = 512) {
  const g = p.garment,
    box = frame(g);
  const asset = await loadPictures(g);
  signal.throwIfAborted();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = edge;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Kunde inte läsa arbetsytan.');
  const w = Math.max(box.w, box.h);
  const vb = [box.x - w / 2, box.y - w / 2, w, w].join(' ');
  const image = new Image();
  image.src =
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        edge +
        '" height="' +
        edge +
        '" viewBox="' +
        vb +
        '">' +
        artwork(g, 'crystal', asset) +
        '</svg>'
    );
  await image.decode();
  signal.throwIfAborted();
  ctx.fillStyle = '#f4f3fa';
  ctx.fillRect(0, 0, edge, edge);
  ctx.drawImage(image, 0, 0);
  const scale = edge / w;
  ctx.setTransform(scale, 0, 0, scale, edge / 2 - box.x * scale, edge / 2 - box.y * scale);
  for (const foil of scene.vinyl) {
    ctx.fillStyle = foil.color;
    ctx.fill(new Path2D(foil.path), 'evenodd');
  }
  for (const d of scene.dots) {
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y, Math.max(0.82 / scale, d.d * 0.43), 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas.toDataURL('image/png');
}
