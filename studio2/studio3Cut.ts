import { collisions, type Dot } from '../src/lib/rhinestone-engine/studio3';
import { createStudioPlanner } from './planner';

type CutPoint = Dot & { id: string; color: string };
type Sheet = { name: string; svg: string };
type Result = { files: Sheet[]; errors: string[]; approved: boolean };
const invalid = (...errors: string[]): Result => ({ files: [], errors, approved: false });

/** Unmeasured Studio 3 designs use Studio 2's trial planner. No production
 * approval can enter through the input points or the project file. */
export function exportSheets(points: readonly CutPoint[]): Result {
  if (!points.length) return invalid('Lägg till stenar före export.');
  if (points.length > 150000) return invalid('Välj högst 150 000 stenar åt gången.');
  try {
    const planner = createStudioPlanner();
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
    const raw = points.map(({ x, y, ss, d, color }) => ({ x, y, ss, d, color, exact: true, id: 'design' }));
    const plan = planner.prepare([{ id: 'design', zone: 'work' }], raw, planner.defaults({}), false, {});
    if (plan.errors.length) return invalid(...plan.errors.map((error: { msg: string }) => error.msg));
    const groups: { stones: CutPoint[]; key: string }[] = [];
    for (const sheet of plan.pages) {
      const stock = new Map<string, CutPoint[]>();
      for (const p of sheet.stones) {
        const key = p.ss + '-' + p.color.slice(1);
        const group = stock.get(key);
        if (group) group.push(p);
        else stock.set(key, [p]);
      }
      for (const [key, stones] of stock) groups.push({ key, stones });
    }
    // Keep the original absolute circle centres. Each SVG has a padded
    // viewBox in the design's coordinate system. Treat each file as a
    // separate transfer for seam checks, including files on the same mat.
    const split = { ...plan, pages: groups, approved: false };
    const seen: unknown[] = [];
    const files = groups.map((group, i) => {
      const svg = planner.createPage(split, group, i);
      planner.checkPage(split, svg, i, seen);
      const name = 'PROV-' + group.key + '-' + String(i + 1).padStart(2, '0') + '.svg';
      return { name, svg };
    });
    planner.checkAll(split, seen);
    return { files, errors: [], approved: false };
  } catch (error) {
    return invalid(error instanceof Error ? error.message : 'Kunde inte verifiera alla ark.');
  }
}
