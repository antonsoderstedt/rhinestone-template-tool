import { fitLetterWidth } from '@/src/lib/rhinestone-engine/studio3/alphabet';
import { planLetters, wordDots } from './alphabets/build';
import { checkedPlacement } from './changeGuard';
import { alter, matrixPoint, type Layer, type Project } from './project';
import { assemble, centreScale, dotBounds, renderLayer } from './scene';

export function letterEditIssue(layer?: Layer): string | undefined {
  const design = layer?.letterDesign;
  if (!layer || !design || layer.kind !== 'dots' || !layer.dots?.length || layer.hidden)
    return 'Välj en synlig, redigerbar strasstext.';
  if (layer.material !== 'stone' || layer.outlineLink) return 'Välj en fristående strasstext.';
  if (layer.locked) return 'Lås upp texten för att flytta en bokstav.';
  if (design.mode === 'warp') return 'Välj en text från ett strassalfabet för att flytta en bokstav.';
  if (design.seam) return 'Texten följer en söm. Ändra avstånden i textverktyget.';
  if (design.word.includes('\n')) return 'Välj en enda textrad för att flytta en bokstav.';
  if (Array.from(design.word.normalize('NFC').replaceAll(' ', '')).length < 2)
    return 'Dra i hela texten för att flytta en ensam bokstav.';
}

// Use the authored spacing units for pair edits even on an already resized
// word. A stone's diameter always stays fixed while the centres scale.
async function measure(layer: Layer) {
  const issue = letterEditIssue(layer);
  if (issue) throw Error(issue);
  const design = { ...layer.letterDesign!, widthOverride: 0 };
  const plan = await planLetters(design);
  if (plan.kind !== 'cards') throw Error('Välj ett strassalfabet.');
  if (plan.placementIssue) throw Error(plan.placementIssue);
  const dots = wordDots(plan, design);
  const before = dotBounds(dots);
  const scale = centreScale(layer.width, before.w, dots[0].d);
  const local = renderLayer(layer).local;
  // Never replace a manually retouched or outdated drawing with a different
  // set of dots simply because the text and source are still available.
  if (
    dots.length !== local.length ||
    dots.some(
      (p, i) =>
        p.d !== local[i].d ||
        p.ss !== local[i].ss ||
        Math.abs((p.x - before.x) * scale - local[i].x) > 0.001 ||
        Math.abs((p.y - before.y) * scale - local[i].y) > 0.001
    )
  )
    throw Error(
      'Stenarna har ändrats sedan texten skapades. Öppna textverktyget och kontrollera ordet först.'
    );
  return { design, plan, before, scale, local };
}

export async function letterTargets(layer: Layer) {
  const { plan, local } = await measure(layer);
  let offset = 0;
  return plan.parts.map(({ character, count }, i) => {
    // Join points, if present, belong to the connection and are not handles.
    const start = offset,
      end = start + plan.cards[i].points.length;
    offset += count;
    return { character, start, end, ...dotBounds(local.slice(start, end)) };
  });
}

// The index is an occurrence in the NFC word without spaces. Pair offsets
// affect every following letter, so cancel the shift at the next boundary.
async function proposal(layer: Layer, index: number, delta: number) {
  const { design, plan, before, scale, local } = await measure(layer);
  if (!Number.isSafeInteger(index) || !plan.parts[index]) throw Error('Välj en bokstav i ordet.');
  if (!Number.isFinite(delta)) throw Error('Ange ett avstånd i millimeter.');
  if (!delta) return;
  const pairs = [...design.pairs];
  function adjust(i: number, by: number) {
    if (i < 0 || i >= plan.parts.length - 1) return;
    while (pairs.length <= i) pairs.push(0);
    pairs[i] += by / scale;
    if (Math.abs(pairs[i]) > 50) throw Error('För stort avstånd. Prova att flytta bokstaven lite kortare.');
  }
  adjust(index - 1, delta);
  adjust(index, -delta);
  while (pairs.length && Math.abs(pairs.at(-1)!) < 1e-9) pairs.pop();

  const updated = { ...design, pairs };
  const result = await planLetters(updated);
  if (result.kind !== 'cards') throw Error('Välj ett strassalfabet.');
  if (result.placementIssue) throw Error(result.placementIssue);
  const raw = wordDots(result, updated);
  const box = dotBounds(raw);
  const d = raw[0].d;
  if (layer.letterDesign!.widthOverride || Math.abs(scale - 1) > 1e-9)
    updated.widthOverride = (box.w - d) * scale + d;
  const placed = fitLetterWidth(raw, updated.widthOverride);
  if (updated.budget && placed.length * (layer.pair ? 2 : 1) > updated.budget)
    throw Error('Texten går över stenbudgeten. Ändra budget eller text.');
  const bounds = dotBounds(placed);
  const dots = placed.map(({ x, y }, i) => ({ ...local[i], x: x - bounds.x, y: y - bounds.y }));
  // The word is anchored at its first letter before centring. Moving that
  // letter requires translating the origin so all other letters stay put.
  const offset = {
    x: (box.x - before.x) * scale + (index === 0 ? delta : 0),
    y: (box.y - before.y) * scale,
  };
  return { offset, dots, width: bounds.w, letterDesign: updated };
}

// The preview and commit share the engine's exact joins and curve. A preview
// never modifies the scene or inserts intermediate steps into undo history.
export async function previewLetter(layer: Layer, index: number, delta: number) {
  const edit = await proposal(layer, index, delta);
  return edit?.dots.map((p) => ({ x: p.x + edit.offset.x, y: p.y + edit.offset.y }));
}

export async function moveLetter(
  project: Project,
  id: string,
  index: number,
  delta: number
): Promise<Project> {
  const layer = project.layers.find((item) => item.id === id);
  if (!layer || layer.side !== project.garment.side)
    throw Error('Markera texten på den här sidan av plagget.');
  const edit = await proposal(layer, index, delta);
  if (!edit) return project;
  const { offset, ...patch } = edit;
  const next = alter(project, id, { ...matrixPoint(layer, offset), ...patch });
  const scene = assemble(next);
  if (scene.errors.length) throw Error(scene.errors[0] + ' Prova en kortare flytt.');
  return checkedPlacement(project, next, scene);
}
