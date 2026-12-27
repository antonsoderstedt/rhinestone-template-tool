import { sizeFor, models } from '../../../studio2/wardrobe';
import { type Project, type Stone, layerBase, checkEditableProject, projectName } from '../project';
import { dotBounds } from '../scene';
import { initialDesign, validateLetterDesign } from '../alphabets/data';
import type { Garment } from '../preview/ground';

type ProjectedLayer = {
  name: string;
  group?: string;
  hidden: boolean;
  locked: boolean;
  side: Garment['side'];
  dots: Stone[];
  legacyText?: { source: string; word: string; tracking?: number; bend?: number; color?: string };
};
function letterSettings(layer: ProjectedLayer, width: number) {
  const spec = layer.legacyText, first = layer.dots[0];
  if (typeof spec?.source !== 'string' || !spec.source.startsWith('studio:') ||
      typeof spec.word !== 'string' || layer.dots.some(d => d.ss !== first.ss)) return;
  const design = {
    ...initialDesign, source: spec.source, word: spec.word, ss: first.ss, widthOverride: width,
    tracking: spec.tracking ?? initialDesign.tracking, bend: spec.bend ?? 0,
    color: typeof spec.color === 'string' && /^#[a-f0-9]{6}$/i.test(spec.color) ? spec.color : first.color,
  };
  try {
    validateLetterDesign(design);
    return design;
  } catch {
    // Unknown or unsupported legacy fonts still open as individually editable holes.
    return;
  }
}
export type Projection = Omit<Garment, 'size'> & {
  name: string;
  size?: string;
  layers: ProjectedLayer[];
  notice?: string;
};
export function legacyCopy(input: Projection): Project {
  const { model, side, name, tone, measurement, photo } = input;
  if (!Object.hasOwn(models, model)) throw Error('Okänt plagg. Öppna originalet i arkivet.');
  const groups = new Map<string, string>();
  const project: Project = {
    format: 'studio3.1',
    name: projectName(name.slice(0, 56) + ' · från Studio 2'),
    garment: { model, side, size: sizeFor(model, input.size), tone, measurement, photo },
    layers: input.layers.map((l, i) => {
      if (!l.dots.length || l.dots.length > 40000)
        throw Error('Dela upp eller ta bort tomma lager i en kopia av originalet först.');
      const b = dotBounds(l.dots);
      const dots = l.dots.map(({ x, y, d, ss, color }) => ({ x: x - b.x, y: y - b.y, d, ss, color }));
      const k = l.side + '-' + l.group;
      const width = dotBounds(dots).w;
      const letterDesign = letterSettings(l, width);
      if (l.group && !groups.has(k)) groups.set(k, 'g' + (groups.size + 1));
      return layerBase('dots', l.name.slice(0, 275), {
        id: 'l' + (i + 1),
        side: l.side,
        color: letterDesign?.color ?? dots[0].color,
        ...(letterDesign ? { letterDesign } : {}),
        ss: dots[0].ss,
        hidden: l.hidden,
        locked: l.locked,
        group: l.group ? groups.get(k) : undefined,
        width,
        x: b.x,
        y: b.y,
        limit: dots.length,
        dots,
      });
    }),
  };
  checkEditableProject(project);
  return project;
}
