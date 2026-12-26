import { models, sizeFor, sizes } from '../../../../studio2/wardrobe';
import { archive, productionPlan, type FileEntry, type Side } from '../../export';
import { checkEditableProject, projectName, type Project } from '../../project';
import { assemble } from '../../scene';
import { createDesign } from './compose';
import type { Plan } from './brief';

export const garments = {
  jeans: 'Jeans',
  hoodie: 'Hoodie',
  tote: 'Tygkasse',
  tee: 'T-shirt',
  cap: 'Keps',
};
export type GarmentId = keyof typeof garments;
export const clothingSizes = Object.keys(sizes('jeans'));
export type SeriesChoice = { models: GarmentId[]; side: Side; size: string };

// Recompose the chosen artwork against each new garment's own measurements.
// Never transfer garment photos, old obstacles or a pointer trace to another model.
export function seriesPlan(plan: Plan): Plan {
  return {
    seed: plan.seed,
    drawing: plan.drawing,
    art: plan.art,
    process: plan.process,
    tone: plan.tone,
    settings: { ...plan.settings, target: 'auto', hand: 'both', side: 'current', width: undefined },
  };
}

export async function makeSeries(
  source: Plan,
  selection: SeriesChoice,
  signal: AbortSignal,
  progress?: (label: string) => void
) {
  signal.throwIfAborted();
  const { models: selected, side, size } = selection;
  if (
    !selected.length ||
    selected.length > Object.keys(garments).length ||
    new Set(selected).size !== selected.length ||
    selected.some((model) => !Object.hasOwn(garments, model)) ||
    !clothingSizes.includes(size) ||
    !['front', 'back'].includes(side)
  )
    throw Error('Välj ett eller flera plagg och en giltig storlek.');

  const plan = seriesPlan(source);
  const files: FileEntry[] = [];
  const omissions: string[] = [];
  let stones = 0;
  for (const model of selected) {
    const garment = { model, size: sizeFor(model, size), side, tone: models[model][4] };
    const label = garments[model] + ' · ' + garment.size;
    const p: Project = {
      format: 'studio3.1',
      name: projectName(label + ' · ' + plan.drawing.title),
      garment,
      layers: [],
    };
    progress?.(label);
    await new Promise((resolve) => setTimeout(resolve, 0));
    signal.throwIfAborted();
    try {
      const design = model === 'jeans' ? { ...plan, accents: source.accents } : plan;
      const result = createDesign({ p, id: '', scene: assemble(p) }, design);
      if (result.blocked) throw Error(result.blocked);
      if (result.stats.missing.length) {
        omissions.push(label + ' · ' + [...new Set(result.stats.missing)].join(', '));
      }
      checkEditableProject(result.p);
      const check = productionPlan(result.p);
      if (check.errors.length) throw Error(check.errors.join(' '));
      const count = check.stock.reduce((total, line) => total + line.count, 0);
      if (count > plan.settings.budget) throw Error('Stengränsen överskrids.');
      stones += count;
      files.push({
        name: garments[model] + '-' + garment.size + '.studio3.json',
        data: JSON.stringify(result.p),
      });
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Kunde inte skapa projektet.';
      throw Error(label + ' · ' + message);
    }
  }
  signal.throwIfAborted();
  return { data: archive(files), projects: files.length, stones, omissions };
}
