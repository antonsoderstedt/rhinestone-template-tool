import { vinylRings } from '@/src/lib/rhinestone-engine/studio3/registration';
import { hasVisibleArtwork, visibleVectorLines } from '../../htv/htvGeometry';
import { getHtvColor } from '../../htv/htvMaterialCatalog';
import { layoutHtvTextLayer } from '../../htv/htvTextLayout';
import { isHtvDesignEntry, readWorkspaceVault, type HtvDesignEntry } from '../../lib/workspaceVault';
import { add, bounds, centered, checkEditableProject, gap, layerBase, type Project } from '../project';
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
  };
  const sources = (p.registration?.sources ?? []).filter((s) => p.layers.some((l) => s.ids.includes(l.id)));
  q.registration = { gap: p.registration?.gap ?? gap, sources: [...sources, source] };
  checkEditableProject(q);
  return q;
}
