import { hues } from '../../studio2/atelierRecipes';
import { add, layerBase, motif, type Layer, type Project } from './project';
import { assemble, dotBounds, renderLayer } from './scene';
import { checkedPlacement } from './changeGuard';
import { makeText } from './lettering';
import type { IdeaItem } from './ideas/ideas';
import { ground } from './preview/ground';

export async function ideaLayer(item: IdeaItem): Promise<Layer> {
  if (item.text) return makeText(item.text, item.width, undefined, 0, item.ss);
  return libraryLayer(item);
}
export function libraryLayer(item: IdeaItem): Layer {
  if (item.recipe) return motif(item.recipe, { accent: hues[item.recipe.hue][1], name: item.name });
  if (!item.dots?.length) throw Error('Förslaget saknar stenar.');
  const box = dotBounds(item.dots);
  return layerBase('dots', item.name, {
    width: box.w,
    limit: item.dots.length,
    ss: item.dots[0].ss,
    color: item.dots[0].color,
    dots: item.dots.map((d) => ({ ...d, x: d.x - box.x, y: d.y - box.y })),
  });
}
export async function applyIdeas(p: Project, items: IdeaItem[], target?: Layer, zoneId?: string) {
  if (target?.locked) throw Error('Lås upp det markerade lagret först.');
  const { zones, face } = ground(p.garment);
  const layers = await Promise.all(items.map(ideaLayer));
  const layout = items[0]?.pairLayout;
  if (layout) {
    if (target || layers.length !== 2 || (layout !== 'row' && layout !== 'stack'))
      throw Error('Lägg till båda motiven som nya lager.');
    const [a, b] = layers.map((l) => renderLayer(l));
    const row = layout === 'row';
    // Position around the centre of the joint bounding box, including the 10 mm gap.
    const x = row ? [-b.width / 2 - 5, a.width / 2 + 5] : [0, 0];
    const y = row ? [0, 0] : [-b.height / 2 - 5, a.height / 2 + 5];
    const fallback = zones.mid ?? Object.values(zones)[0];
    const locations =
      zoneId && zones[zoneId]
        ? [zones[zoneId]]
        : [fallback, ...Object.values(zones).filter((z) => z !== fallback)];
    let message = '';
    for (const [, cx, cy] of locations.slice(0, 12)) {
      const next = add(
        p,
        layers.map((l, i) => ({ ...l, x: cx + x[i], y: cy + y[i], pair: false, side: p.garment.side }))
      );
      const check = assemble(next);
      if (!check.errors.length) return checkedPlacement(p, next, check);
      message ||= check.errors[0];
      if (p.layers.some((l) => l.kind === 'fabric' && !l.hidden)) break;
    }
    throw Error(message + ' Välj en större yta eller ändra placering på plagget. Båda förslagen finns kvar.');
  }
  const result: Layer[] = [];
  for (const [i, l] of layers.entries()) {
    const placement = items[i].placement;
    const pair = placement === 'pair' || placement === 'edges';
    const choose =
      placement === 'edges'
        ? (zones.lineL ?? zones.edgeL)
        : placement === 'right'
          ? (zones.pR ?? zones.topR)
          : placement === 'left' || pair
            ? (zones.pL ?? zones.topL)
            : placement === 'center'
              ? (zones.mid ?? zones.free)
              : zoneId
                ? zones[zoneId]
                : undefined;
    const main = choose ?? zones.mid ?? Object.values(zones)[0];
    const swapped = !!target && !choose;
    const size = renderLayer(l);
    const prev = result.at(-1);
    const x = swapped
      ? target.x
      : pair && Math.abs(main[1] - face.x) < 0.001
        ? face.x - Math.max(size.width / 2 + 5, main[3] / 4)
        : main[1];
    const linked = swapped ? target.pair : pair;
    let y = swapped ? target.y : main[2];
    if (prev && (!placement || placement === items[i - 1].placement))
      y = prev.y + (renderLayer(prev).height + size.height) / 2 + 10;
    // Leave existing art untouched. Look downwards for a vacant position on this
    // panel when adding; respect explicit placements and replacement coordinates.
    if (!prev && !target && !placement && !zoneId) {
      const existing = p.layers
        .filter((other) => other.side === p.garment.side && !other.hidden && other.kind !== 'fabric')
        .map((other) => {
          try {
            return { ...other, h: renderLayer(other).height };
          } catch {
            return { ...other, h: 0 };
          }
        });
      for (let j = 0; j < existing.length; j++) {
        const hit = existing.find(
          (other) =>
            (Math.abs(other.x - x) < (other.width + size.width) / 2 + 5 ||
              ((linked || other.pair) &&
                Math.abs(other.x + x - 2 * face.x) < (other.width + size.width) / 2 + 5)) &&
            Math.abs(other.y - y) < (other.h + size.height) / 2 + 5
        );
        if (!hit) break;
        y = hit.y + (hit.h + size.height) / 2 + 10;
      }
    }
    result.push({
      ...l,
      x,
      y,
      side: p.garment.side,
      rotation: swapped ? target.rotation : 0,
      pair: linked,
      flip: swapped ? target.flip : false,
    });
  }
  if (!target) return checkedPlacement(p, add(p, result));
  const [first, ...rest] = result;
  return checkedPlacement(
    p,
    add(
      {
        ...p,
        layers: p.layers.map((l) => (l.id === target.id ? { ...first, id: l.id, group: l.group } : l)),
      },
      rest
    )
  );
}
