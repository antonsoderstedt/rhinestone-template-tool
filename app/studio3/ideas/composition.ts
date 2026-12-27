import { collisions } from '../../../src/lib/rhinestone-engine/studio3/spacing';
import { getDefaultMaterialProfile } from '../../../src/lib/rhinestone-engine/profiles/materialProfiles';
import { dotBounds } from '../scene';
import type { IdeaItem } from './ideas';

export type Layout = 'row' | 'stack';
export type Reflow = { width: number; sample: (width: number) => IdeaItem };
type Area = { width: number; height: number };
function extent(a: Area, b: Area, layout: Layout) {
  return layout === 'row'
    ? { width: a.width + b.width + 10, height: Math.max(a.height, b.height) }
    : { width: Math.max(a.width, b.width), height: a.height + b.height + 10 };
}
function bounds(item: IdeaItem) {
  if (!item.dots?.length || item.dots.length > 40000)
    throw Error('Välj två bilder med högst 40 000 stenar per bild.');
  const box = dotBounds(item.dots);
  return { width: box.w, height: box.h, left: box.x - box.w / 2, top: box.y - box.h / 2 };
}
export function compose(a: IdeaItem, b: IdeaItem, layout: Layout) {
  const first = bounds(a),
    second = bounds(b);
  const { width, height } = extent(first, second, layout);
  const dots = [a, b].flatMap((item, index) => {
    const area = index === 0 ? first : second;
    const dx = (layout === 'row' ? (index ? first.width + 10 : 0) : (width - area.width) / 2) - area.left;
    const dy = (layout === 'stack' ? (index ? first.height + 10 : 0) : (height - area.height) / 2) - area.top;
    return item.dots!.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
  });
  if (collisions(dots, getDefaultMaterialProfile().minimumEdgeSpacingMm).length)
    throw Error('Hålen ligger för tätt. Prova mindre stenar eller ett större motiv.');
  // Only the preview flattens the views. Keep the two proposals independent on insertion.
  const preview = {
    name: 'Bildpar',
    width,
    height,
    dots,
    displayDiameter: a.displayDiameter === b.displayDiameter ? a.displayDiameter : undefined,
    displaySizes: a.displaySizes || b.displaySizes ? { ...a.displaySizes, ...b.displaySizes } : undefined,
    showColors: a.showColors || b.showColors,
  };
  const items: IdeaItem[] = [{ ...a, pairLayout: layout }, b];
  return { preview, items };
}
export function resizeOffer(items: IdeaItem[], widths: (number | undefined)[], layout: Layout, target: Area) {
  const boxes = items.map(bounds);
  const fits = (a: Area, b: Area, margin = 0) => {
    const result = extent(a, b, layout);
    return result.width <= target.width - margin && result.height <= target.height - margin;
  };
  if (fits(boxes[0], boxes[1]) || !widths.some(Boolean)) return null;
  // Re-sample only ordinary images. Locked dot layouts retain all their centres.
  function offer(fraction: number) {
    return widths.map((n) => (n ? Math.max(40, Math.floor(n * fraction)) : undefined));
  }
  function estimate(fraction: number) {
    const next = offer(fraction);
    const guess = boxes.map(({ width, height }, i) => {
      const scale = next[i] ? next[i]! / widths[i]! : 1;
      const d = items[i].dots![0].d;
      return { width: d + scale * (width - d), height: d + scale * (height - d) };
    });
    return fits(guess[0], guess[1], 1);
  }
  if (!estimate(0)) return null;
  let low = 0,
    high = 1;
  for (let i = 0; i < 13; i++) {
    const trial = (low + high) / 2;
    if (estimate(trial)) low = trial;
    else high = trial;
  }
  return offer(low);
}
