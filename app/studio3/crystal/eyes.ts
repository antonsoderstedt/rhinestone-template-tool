import { thinStones } from '@/src/lib/rhinestone-engine/project/studioGeometry';
import type { FocusArea } from '@/src/lib/rhinestone-engine/studio3/portrait';
import { lockedFillError } from '../changeGuard';
import { alter, crystal, nice, parseProject, swatches, type Stone } from '../project';
import { assemble, dotBounds, renderLayer, type Entry } from '../scene';
import type { Context, Proposal } from './propose';

export type EyeArea = FocusArea;
export type EyeLocator = (png: string, signal: AbortSignal) => Promise<EyeArea[]>;
export type EyeStyle = { color: string; contrast: boolean };
export type EyeDot = Pick<Stone, 'x' | 'y' | 'd' | 'color'>;
export const defaultEyes: EyeStyle = { color: swatches[4], contrast: true };
export const eyeRange = { rx: [0.012, 0.2], ry: [0.009, 0.15] } as const;

export function eyeEntry({ p, id, scene, region }: Context) {
  if (region) throw Error('Avsluta lassomarkeringen innan du markerar ögonen.');
  const layer = p.layers.find((l) => l.id === id && l.side === p.garment.side);
  if (!layer || layer.hidden) throw Error('Välj ett synligt porträtt på den här sidan av plagget.');
  if (layer.locked) throw Error('Lås upp porträttet under Lager först.');
  const entry = scene.entries.find((e) => e.layer.id === id);
  if (layer.kind !== 'dots' || !layer.dots?.length || layer.material !== 'stone' || !entry?.local.length)
    throw Error('Välj ett porträtt med enskilda stenar. Du kan lägga till ett under Egen bild.');
  if (entry.layer !== layer) throw Error('Motivet har ändrats. Välj porträttet igen.');
  return entry;
}

// The editing view and optional vision input share one square. Use the visible
// source before rotation, flipping or linked duplication. No photo is needed.
export const eyeSpan = (entry: Entry) => 1.04 * Math.max(entry.width, entry.height);
export function eyeFrame(entry: Entry): EyeDot[] {
  const box = dotBounds(entry.local);
  const side = eyeSpan(entry);
  return entry.local.map(({ x, y, d, color }) => ({
    x: 0.5 + (x - box.x) / side,
    y: 0.5 + (y - box.y) / side,
    d: d / side,
    color,
  }));
}

export function eyeSelection(dots: EyeDot[], areas: EyeArea[], style: EyeStyle) {
  if (typeof style.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(style.color))
    throw Error('Välj en stenfärg.');
  if (
    !Array.isArray(areas) ||
    areas.length !== 2 ||
    !areas.every(
      (a) =>
        a &&
        [a.x, a.y, a.rx, a.ry].every(Number.isFinite) &&
        a.x >= 0 &&
        a.x <= 1 &&
        a.y >= 0 &&
        a.y <= 1 &&
        a.rx >= eyeRange.rx[0] &&
        a.rx <= eyeRange.rx[1] &&
        a.ry >= eyeRange.ry[0] &&
        a.ry <= eyeRange.ry[1]
    )
  )
    throw Error('Markera båda ögonen med varsin ring.');
  const [a, b] = areas;
  if (Math.hypot((a.x - b.x) / (a.rx + b.rx), (a.y - b.y) / (a.ry + b.ry)) <= 1)
    throw Error('Flytta isär ringarna eller gör dem mindre.');
  const colors = new Map<number, string>();
  for (const area of areas) {
    const ids: number[] = [];
    let nearest = 0.34 ** 2,
      pupil = -1;
    dots.forEach((dot, i) => {
      const x = (dot.x - area.x) / area.rx,
        y = (dot.y - area.y) / area.ry;
      const r2 = x * x + y * y;
      if (r2 > 1) return;
      if (colors.has(i)) throw Error('En sten ligger i båda ringarna. Flytta isär dem.');
      ids.push(i);
      colors.set(i, style.color);
      if (r2 < nearest) {
        nearest = r2;
        pupil = i;
      }
    });
    if (!ids.length) throw Error('En ring saknar stenar. Förstora den eller flytta den över ögonkanten.');
    if (!style.contrast || ids.length < 3) continue;
    // A mask can have an empty centre. Never invent a pupil or fill that gap.
    if (pupil !== -1) colors.set(pupil, swatches[7]);
    let distance = Infinity,
      glint = -1;
    for (const i of ids) {
      if (i === pupil) continue;
      const dx = (dots[i].x - area.x) / area.rx + 0.32;
      const dy = (dots[i].y - area.y) / area.ry + 0.46;
      if (dx * dx + dy * dy < distance) {
        glint = i;
        distance = dx * dx + dy * dy;
      }
    }
    colors.set(glint, crystal);
  }
  for (const [i, color] of colors) if (color.toLowerCase() === dots[i].color.toLowerCase()) colors.delete(i);
  return colors;
}

export function eyeProposal(ctx: Context, areas: EyeArea[], style = defaultEyes): Proposal {
  const entry = eyeEntry(ctx);
  const layer = entry.layer,
    raw = layer.dots!;
  const edits = eyeSelection(eyeFrame(entry), areas, style);
  if (!edits.size) throw Error('Stenarna har redan de färgerna. Välj en annan färg.');
  // Entry.source indexes the visible subset. Recover the original indices using
  // the same scaled positions as renderLayer so the budget can be raised later.
  const indices =
    raw.length > layer.limit
      ? thinStones(renderLayer({ ...layer, limit: raw.length }).local, layer.limit)
      : undefined;
  const dots = raw.slice();
  for (const [i, color] of edits) {
    const index = indices ? indices[i] : i;
    dots[index] = { ...dots[index], color };
  }
  const p = alter(ctx.p, ctx.id, { dots });
  parseProject(JSON.stringify(p));
  const scene = assemble(p);
  const count = edits.size * (layer.pair ? 2 : 1);
  return {
    p,
    id: layer.id,
    scene,
    blocked: lockedFillError(ctx.p, p, ctx.scene, scene) ?? scene.errors[0],
    change: nice(count, 0) + ' av ' + nice(entry.dots.length, 0) + ' stenar byter färg.',
    note:
      'Bara ögonen. Alla hål och stenstorlekar är kvar.' +
      (layer.pair ? ' Ändringen gäller båda i spegelparet.' : ''),
  };
}
