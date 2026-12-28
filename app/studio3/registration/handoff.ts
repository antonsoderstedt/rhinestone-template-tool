import { vinylRings } from '@/src/lib/rhinestone-engine/studio3/registration';
import { hasVisibleArtwork, visibleVectorLines } from '../../htv/htvGeometry';
import { getHtvColor } from '../../htv/htvMaterialCatalog';
import { layoutHtvTextLayer } from '../../htv/htvTextLayout';
import { isHtvDesignEntry, readWorkspaceVault, type HtvDesignEntry } from '../../lib/workspaceVault';
import {
  add,
  bounds,
  centered,
  checkEditableProject,
  gap,
  layerBase,
  matrixPoint,
  type Layer,
  type Project,
} from '../project';
import { renderLayer } from '../scene';
import { ground } from '../preview/ground';
import type { Draft } from '../storage';
import { fingerprint, type Source } from './data';

export function savedHtv() {
  return readWorkspaceVault().htvDesigns.filter((d) => isHtvDesignEntry(d) && !d.archived);
}
export const designZones = (d: HtvDesignEntry) => [
  ...new Set(d.snapshot.layers.filter(hasVisibleArtwork).map((l) => l.placementId)),
];

function snapshot(d: HtvDesignEntry) {
  return fingerprint(d.snapshot.layers);
}
export function sourceWarnings(p: Project, designs: HtvDesignEntry[]) {
  const cache = new Map<string, string>();
  return (p.registration?.sources ?? []).flatMap((s) => {
    if (!p.layers.some((l) => s.ids.includes(l.id) && !l.hidden)) return [];
    const d = designs.find((item) => item.designId === s.designId);
    if (!d) return ['HTV-källan saknas. Kontrollera kopian i Studio 3.'];
    if (Date.parse(d.updatedAt) < Date.parse(s.updatedAt))
      return ['HTV-projektet ' + d.name + ' är äldre än kopian. Hämta den nyare källan eller frigör kopian.'];
    if (!cache.has(d.designId)) cache.set(d.designId, snapshot(d));
    return d.updatedAt === s.updatedAt && cache.get(d.designId) === s.fingerprint
      ? []
      : ['HTV-projektet ' + d.name + ' har ändrats. Kontrollera kopian i Studio 3.'];
  });
}

export function currentProject(drafts: Draft[], shown: Draft) {
  return drafts.some(
    (d) =>
      d.key === shown.key &&
      d.revision === shown.revision &&
      JSON.stringify(d.project) === JSON.stringify(shown.project),
  );
}

// Import a complete HTV placement at 1:1. Preserve the relative centres of
// the transformed paths, not just the centres of their unrotated text boxes.
export async function vinylCopy(
  p: Project,
  d: HtvDesignEntry,
  zone: string,
  side: Source['side'],
  target: string,
): Promise<Project> {
  if (!isHtvDesignEntry(d) || d.archived) throw Error('Spara om projektet i HTV först.');
  if (
    p.registration?.sources.some(
      (s) =>
        s.designId === d.designId &&
        s.zone === zone &&
        s.side === side &&
        p.layers.some((l) => s.ids.includes(l.id)),
    )
  )
    throw Error('Zonen är redan kopierad. Frigör den befintliga kopian eller ta bort dess lager först.');
  const selected = d.snapshot.layers.filter((l) => l.placementId === zone && hasVisibleArtwork(l));
  if (!selected.length) throw Error('Zonen saknar synliga HTV-lager.');
  if (p.layers.length + selected.length > 160) throw Error('Högst 160 lager ryms i projektet.');
  const garment = { ...p.garment, side };
  const area = ground(garment).zones[target];
  if (!area) throw Error('Välj en placering på plagget.');
  const pieces = await Promise.all(
    selected.map(async (l) => {
      const lines = l.type === 'vector' ? visibleVectorLines(l) : await layoutHtvTextLayer(l);
      if (!lines?.length || lines.some((line) => !line.closed))
        throw Error('Kontrollera typsnitt och slutna former i ' + l.name + '.');
      const theta = (l.rotationDeg * Math.PI) / 180,
        c = Math.cos(theta),
        s = Math.sin(theta);
      const sx = l.scale * (l.flipX ? -1 : 1),
        sy = l.scale * (l.flipY ? -1 : 1);
      const paths = lines.map((line) =>
        line.points.map(({ x, y }) => ({
          x: l.x + sx * x * c - sy * y * s,
          y: l.y + sx * x * s + sy * y * c,
        })),
      );
      const swatch = getHtvColor(l.colorId);
      if (swatch.id !== l.colorId) throw Error('Välj en känd HTV-färg i ' + l.name + '.');
      return { name: l.name, color: swatch.hex, rings: vinylRings(paths) };
    }),
  );
  const box = bounds(pieces.flatMap((o) => o.rings.flat()));
  const items = pieces.map((o) => {
    const local = centered(o.rings);
    return layerBase('shape', ('HTV · ' + o.name).slice(0, 290), {
      material: 'vinyl',
      color: o.color,
      side,
      x: area[1] + local.x - box.x,
      y: area[2] + local.y - box.y,
      width: local.width,
      rings: local.rings,
    });
  });
  const q = add({ ...p, garment }, items);
  const added = q.layers.slice(p.layers.length);
  if (added.length > 1) {
    let n = 1;
    while (p.layers.some((l) => l.group === 'g' + n)) n++;
    added.forEach((l) => {
      l.group = 'g' + n;
    });
  }
  const source: Source = {
    designId: d.designId,
    updatedAt: d.updatedAt,
    fingerprint: snapshot(d),
    zone,
    side,
    ids: added.map((l) => l.id),
    layerIds: selected.map((l) => l.id),
  };
  const sources = (p.registration?.sources ?? []).filter((s) => p.layers.some((l) => s.ids.includes(l.id)));
  q.registration = { gap: p.registration?.gap ?? gap, sources: [...sources, source] };
  checkEditableProject(q);
  return q;
}

export function currentSource(s: Source, designs: HtvDesignEntry[]) {
  const d = designs.find((item) => item.designId === s.designId && !item.archived);
  return !!d && d.updatedAt === s.updatedAt && snapshot(d) === s.fingerprint;
}

function artworkBox(layers: Layer[]) {
  return bounds(
    layers.flatMap((l) =>
      renderLayer(l)
        .rings.flat()
        .map((pt) => matrixPoint(l, pt)),
    ),
  );
}

// Prepare a complete preview without touching either project. Stable HTV IDs
// allow a reordered source to retain local layer IDs and linked contours.
// The zone's physical centre stays fixed even when its extents change.
export async function refreshVinyl(p: Project, source: Source, d?: HtvDesignEntry): Promise<Project> {
  if (!d || d.archived || d.designId !== source.designId)
    throw Error('HTV-källan saknas. Öppna källan eller frigör kopian.');
  if (Date.parse(d.updatedAt) < Date.parse(source.updatedAt))
    throw Error('HTV-projektet är äldre än kopian. Hämta den senaste versionen.');
  const prior = p.registration;
  if (!prior?.sources.includes(source)) throw Error('Kopplingen har ändrats. Öppna passningen igen.');
  const old = source.ids.map((id) => {
    const layer = p.layers.find((l) => l.id === id);
    if (!layer || layer.kind !== 'shape' || layer.material !== 'vinyl' || layer.side !== source.side)
      throw Error(
        'Ett kopierat lager saknas eller har bytt typ eller sida. Frigör kopian för att behålla egna ändringar.',
      );
    if (layer.locked || layer.hidden || layer.pair || layer.flip || layer.rotation || layer.punch)
      throw Error(
        'Lås upp och visa kopian. Frigör den först om du vill behålla spegling, rotation eller utstansning.',
      );
    return layer;
  });
  const staging = await vinylCopy(
    { ...p, registration: undefined, layers: [] },
    d,
    source.zone,
    source.side,
    'free',
  );
  const imported = staging.registration!.sources[0];
  const from = artworkBox(staging.layers),
    to = artworkBox(old);
  const allocated = add(p, staging.layers).layers.slice(p.layers.length);
  const fresh = new Map<string, Layer>();
  let n = 1;
  while (p.layers.some((l) => l.group === 'g' + n)) n++;
  const group = old[0].group ?? (allocated.length > 1 ? 'g' + n : undefined);
  const ids = allocated.map((l, i) => {
    const original = source.layerIds
      ? old[source.layerIds.indexOf(imported.layerIds![i])]
      : old.length === 1 && allocated.length === 1
        ? old[0]
        : undefined;
    const id = original?.id ?? l.id;
    fresh.set(id, {
      ...l,
      id,
      group: original?.group ?? group,
      x: l.x + (to.x - from.x),
      y: l.y + (to.y - from.y),
    });
    return id;
  });
  const removed = source.ids.filter((id) => !fresh.has(id));
  if (p.layers.some((l) => l.outlineLink && removed.includes(l.outlineLink.source)))
    throw Error('En borttagen HTV-form har en länkad kontur. Frigör den konturen före uppdatering.');
  const layers = p.layers.filter((l) => !removed.includes(l.id)).map((l) => fresh.get(l.id) ?? l);
  for (const [id, l] of fresh) if (!source.ids.includes(id)) layers.push(l);
  const sources = prior.sources.map((s) => (s === source ? { ...imported, ids } : s));
  const next = { ...p, layers, registration: { ...prior, sources } };
  checkEditableProject(next);
  return next;
}
