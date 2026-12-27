import { collisions, type Dot } from '../src/lib/rhinestone-engine/studio3';
import { createStudioPlanner } from './planner';

type CutPoint = Dot & { id: string; color: string };
type Transfer = { indices: number[]; dx: number; dy: number };
type Sheet = { name: string; svg: string; parts?: Transfer[] };
type Mat = { height: number; pad: number; groups?: string[] };
type Cut = CutPoint & { num: number; group: number; dx: number; dy: number };
type Result = { files: Sheet[]; errors: string[]; approved: boolean };
const invalid = (...errors: string[]): Result => ({ files: [], errors, approved: false });

/** Unmeasured Studio 3 designs use Studio 2's trial planner. No production
 * approval can enter through the input points or the project file. */
export function exportSheets(points: readonly CutPoint[], mat?: Mat): Result {
  if (!points.length) return invalid('Lägg till stenar före export.');
  if (points.length > 150000) return invalid('Välj högst 150 000 stenar åt gången.');
  try {
    const planner = createStudioPlanner();
    const keys = mat?.groups;
    if (mat && (![290, 590].includes(mat.height) || ![3, 5, 8, 10].includes(mat.pad)))
      return invalid('Välj en giltig skärmatta och marginal.');
    if (keys && (keys.length !== points.length || keys.some((key) => typeof key !== 'string' || !key)))
      return invalid('Varje hål behöver en grupp vid packning.');
    const ids = new Set<string>();
    for (const p of points) {
      if (typeof p.id !== 'string' || !p.id.trim() || ids.has(p.id))
        return invalid('Varje sten behöver ett unikt id.');
      ids.add(p.id);
      if (!Object.hasOwn(planner.preset, p.ss) || !/^#[a-f\d]{6}$/i.test(p.color))
        return invalid('Kontrollera stenstorlek och färg.');
    }
    if (collisions(points, planner.gap).length)
      return invalid('Kontrollera håldiametrar och avstånd mellan stenar i alla lager.');
    // The planner takes a layer id. Its stable point number links each emitted
    // circle to an input position even after splitting by mat, colour and SS.
    const raw = points.map(({ x, y, ss, d, color }, i) => ({
      x,
      y,
      ss,
      d,
      color,
      exact: true,
      id: keys?.[i] ?? 'design',
    }));
    const bundles = keys
      ? Array.from(new Set(keys), (id) => ({ id, attach: id }))
      : [{ id: 'design', zone: 'work' }];
    const cfg = planner.defaults({ prod4: { height: mat?.height, pad: mat?.pad } });
    const plan = planner.prepare(bundles, raw, cfg, !!keys, {});
    if (plan.errors.length) return invalid(...plan.errors.map((error: { msg: string }) => error.msg));
    // The legacy planner can fall back to splitting an oversized group.
    // Manual attachment is strict. A single group may use one unshifted mat.
    if (keys && !plan.packed && (bundles.length > 1 || plan.lockedSplit || plan.pages.length !== 1))
      return invalid(
        'En grupp ryms inte hel på mattan eller det finns fler än 40 grupper. Ändra grupperingen eller behåll placeringen.'
      );
    const groups: { stones: Cut[]; key: string }[] = [];
    for (const sheet of plan.pages) {
      const stock = new Map<string, Cut[]>();
      for (const p of sheet.stones) {
        const key = p.ss + '-' + p.color.slice(1);
        const group = stock.get(key);
        if (group) group.push(p);
        else stock.set(key, [p]);
      }
      for (const [key, stones] of stock) groups.push({ key, stones });
    }
    // Default files keep absolute centres. The planner round-trips any
    // translated bundles to their original positions before seam checks.
    const split = { ...plan, pages: groups, approved: false };
    const seen: { sheet: number }[] = [];
    let transferIndex = 0;
    const files = groups.map((group, i) => {
      const svg = planner.createPage(split, group, i);
      planner.checkPage(split, svg, i, seen);
      const name = 'PROV-' + group.key + '-' + String(i + 1).padStart(2, '0') + '.svg';
      if (!plan.packed) return { name, svg };
      const parts = new Map<number, Transfer>();
      for (const { group: unit, num, dx, dy } of group.stones) {
        let part = parts.get(unit);
        if (!part) parts.set(unit, (part = { indices: [], dx, dy }));
        if (part.dx !== dx || part.dy !== dy) throw Error('En grupp har ändrat form.');
        part.indices.push(num);
      }
      // Every separate transfer on a packed mat has its own registration risk.
      for (const part of parts.values()) {
        for (const index of part.indices) seen[index].sheet = transferIndex;
        transferIndex++;
      }
      return { name, svg, parts: [...parts.values()] };
    });
    planner.checkAll(split, seen);
    return { files, errors: [], approved: false };
  } catch (error) {
    return invalid(error instanceof Error ? error.message : 'Kunde inte verifiera alla ark.');
  }
}
