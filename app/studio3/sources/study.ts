import { originalFaces, originalSizes } from '@/src/lib/rhinestone-engine/studio3/originals/catalog';
import { editLetters, planLetters, placeLetters } from '../alphabets/build';
import { initialDesign } from '../alphabets/data';
import { add, centered, checkEditableProject, layerBase, shape, type Project } from '../project';
import { assemble, dotBounds } from '../scene';

export const studyDefaults = {
  source: 'original:signature',
  word: 'Nova',
  ss: 'SS6',
  raised: false,
  ring: false,
  cards: false,
  limit: 0,
  measure: 'Uppskattat',
};
export type Study = typeof studyDefaults;
export const measures = ['Uppskattat', 'Egen mätning', 'Leverantörens mått'];
export function readStudy(value: Study): Study {
  if (
    !value ||
    !originalFaces.some((f) => f.id === value.source) ||
    !originalSizes.some((k) => k === value.ss) ||
    typeof value.word !== 'string' ||
    !value.word.trim() ||
    value.word.length > 24 ||
    /\p{Cc}/u.test(value.word) ||
    !measures.includes(value.measure) ||
    !Number.isFinite(value.limit) ||
    value.limit < 0 ||
    value.limit > 1000 ||
    [value.raised, value.ring, value.cards].some((v) => typeof v !== 'boolean')
  )
    throw Error('Kontrollera ord, mått och val för textprovet.');
  const { source, word, ss, raised, ring, cards, limit, measure } = value;
  return { source, word, ss, raised, ring, cards, limit, measure };
}

// A study is reconstructed from a short list of choices. Never copy reference URLs,
// profile data or the currently open garment into a shareable project.
export async function studyProject(input: Study) {
  const { source, word, ss, raised, ring, cards, limit } = readStudy(input);
  const design = editLetters(initialDesign, {
    source,
    word,
    ss,
    bend: raised ? 16 : 0,
    factor: raised ? 1.18 : 1,
    layout: cards ? 'cards' : 'word',
  });
  const blank: Project = {
    format: 'studio3.1',
    name: 'Textprov · ' + word,
    garment: { model: 'boxy', size: 'XL', side: 'back', tone: '#24263c' },
    layers: [],
  };
  const plan = await planLetters(design);
  const placed = await placeLetters(blank, undefined, design, plan);
  let project = placed.project;
  if (ring) {
    const layer = project.layers[0];
    const b = dotBounds(layer.dots!);
    const width = Math.ceil(Math.hypot(b.w, b.h) + 20);
    const outline = layerBase('shape', 'Krans', {
      width,
      style: 'contour',
      ss,
      x: layer.x,
      y: layer.y,
      side: layer.side,
      rings: centered([shape('round')], width).rings,
    });
    project = add(project, [outline]);
  }
  const scene = assemble(project);
  if (scene.errors.length) throw Error(scene.errors[0]);
  checkEditableProject(project);
  const box = dotBounds(scene.dots);
  return { project, dots: scene.dots, box, over: limit > 0 && box.w > limit + 1e-6 };
}
