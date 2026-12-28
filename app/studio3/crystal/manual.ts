import { pointInPolygon } from '@/src/lib/rhinestone-engine/fill/polygonFill';
import { placementStats, segmentDistance } from '@/src/lib/rhinestone-engine/studio3/quality';
import { placements } from '@/src/lib/rhinestone-engine/studio3/spacing';
import { add, bounds, gap, holes, matrixPoint, nice, type Point, type Stone } from '../project';
import { assemble, dotBounds, type Entry } from '../scene';
import { libraryLayer } from '../apply';
import { parseCommand } from './commands';
import { propose, Unchanged, versions, type Context, type Proposal } from './propose';

export function reviewProject({ p, scene }: Context) {
  return (['front', 'back'] as const).map((side) => {
    const current = p.garment.side === side ? scene : assemble({ ...p, garment: { ...p.garment, side } });
    const layers = p.layers.filter((l) => l.side === side && current.issueIds.has(l.id));
    return { side, layers, messages: current.errors, count: current.dots.length, marked: current.bad.size };
  });
}

export function manualChoices(ctx: Context, compareSizes: boolean) {
  const layer = ctx.scene.entries.find((v) => v.layer.id === ctx.id)?.layer;
  if (!layer || layer.locked || layer.hidden) return [];
  if (compareSizes) return layer.material === 'stone' ? ['SS6', 'SS10'] : [];
  return versions(layer);
}

// A non-destructive probe, limited to the selected layer's local contour.
// Keep both axes, test full discs against inner rings and the actual scene,
// then verify the row as an additional layer with the usual project checks.
function availableRow(q: Proposal, entry: Entry): Stone[] {
  const layer = entry.layer;
  if (layer.dots || !entry.rings.length || layer.kind === 'stroke' || q.scene.errors.length || layer.pair)
    return [];
  const rings = entry.rings;
  const b = bounds(rings.flat());
  const d = holes[layer.ss];
  const pitch = d + gap + layer.extra + 0.006;
  const index = placements({
    ss: layer.ss,
    d,
    style: 'grid',
    gap: gap + layer.extra,
    obstacles: q.scene.dots,
  });
  const nx = Math.floor(b.w / pitch),
    ny = Math.floor(b.h / pitch);
  if (nx * ny > 25000 || !nx || !ny) return [];
  const steps = Math.max(1, Math.ceil((nx * ny * rings.reduce((n, r) => n + r.length, 0)) / 900000));
  let best: Stone[] = [];
  for (const horizontal of [true, false]) {
    const cols = horizontal ? nx : ny,
      rows = horizontal ? ny : nx;
    for (let row = 0; row < rows; row += steps) {
      let run: Stone[] = [];
      for (let col = 0; col < cols; col++) {
        const pt = {
          x: b.x + ((horizontal ? col : row) - (nx - 1) / 2) * pitch,
          y: b.y + ((horizontal ? row : col) - (ny - 1) / 2) * pitch,
        };
        const dot = { ...matrixPoint(layer, pt), d, ss: layer.ss, color: '#58f7cc' };
        if (
          !index.available(dot) ||
          rings.filter((r) => pointInPolygon(pt, r)).length % 2 === 0 ||
          rings.some((r) => r.some((a, i) => segmentDistance(pt, a, r[(i + 1) % r.length]) < d / 2))
        ) {
          run = [];
          continue;
        }
        run.push(dot);
        if (run.length > best.length) best = run;
      }
    }
  }
  if (best.length < 3 || q.p.layers.length >= 160) return [];
  const box = dotBounds(best);
  const test = libraryLayer({ name: 'Kontrollrad', dots: best });
  const check = assemble(add(q.p, [{ ...test, x: box.x, y: box.y, side: layer.side }]));
  if (check.errors.length || check.dots.length !== q.scene.dots.length + best.length) return [];
  return best;
}

export type Card = {
  label: string;
  proposal?: Proposal;
  entry?: Entry;
  note: string;
  error?: string;
  row?: Stone[];
};
export async function manualCard(ctx: Context, label: string): Promise<Card> {
  try {
    const action = parseCommand(label);
    if (action.kind !== 'edit') throw Error('Välj en ändring för lagret.');
    let q: Proposal;
    let same = false;
    try {
      q = await propose(ctx, action.edit);
    } catch (error) {
      if (!(error instanceof Unchanged)) throw error;
      same = true;
      q = { ...ctx, note: 'Original', change: 'Original', blocked: ctx.scene.errors[0] };
    }
    const entry = q.scene.entries.find((v) => v.layer.id === ctx.id);
    if (!entry) throw Error(q.blocked || 'Motivet fick inte plats.');
    const b = entry.dots.length ? dotBounds(entry.dots) : { w: entry.width, h: entry.height };
    const clearance = placementStats(entry.dots).minimumGap;
    const row = action.edit.ss ? availableRow(q, entry) : [];
    const note = [
      same ? 'Original' : '',
      entry.dots.length ? nice(entry.dots.length, 0) + ' stenar' : 'Vinyl',
      nice(b.w) + ' × ' + nice(b.h) + ' mm',
      clearance != null && Number.isFinite(clearance)
        ? nice(clearance, 2) + ' mm mellan närmaste hålkanter'
        : '',
      row.length ? 'Plats för ' + row.length + ' till i den turkosa raden' : '',
      action.edit.ss && entry.layer.dots && !entry.layer.letterDesign ? 'Fasta centrum' : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return { label, entry, row, note, error: q.blocked, proposal: same || q.blocked ? undefined : q };
  } catch (error) {
    return {
      label,
      note: '',
      error: error instanceof Error ? error.message : 'Kunde inte beräkna alternativet.',
    };
  }
}

export function sharedFrame(cards: Card[]) {
  const pts: Point[] = [];
  for (const card of cards) {
    if (!card.entry) continue;
    const { dots, vinyl } = card.entry;
    if (dots.length) {
      const b = dotBounds([...dots, ...(card.row ?? [])]);
      pts.push({ x: b.x - b.w / 2, y: b.y - b.h / 2 }, { x: b.x + b.w / 2, y: b.y + b.h / 2 });
    }
    for (const v of vinyl) for (const ring of v.rings) for (const pt of ring) pts.push(pt);
  }
  return pts.length ? bounds(pts) : { x: 0, y: 0, w: 1, h: 1 };
}
