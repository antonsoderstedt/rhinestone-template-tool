import { generateMotif, type MotifOptions } from '../src/lib/rhinestone-engine/motifLab';
import { cleanRecipe } from './atelierRecipes';

export function buildMotif(recipe: unknown, hole: number, gap: number) {
  const clean = cleanRecipe(recipe);
  const gutter = Math.max(gap + 0.1, 6);
  const input: MotifOptions = {
    ...clean,
    hole,
    gap,
    detail: clean.detail as MotifOptions['detail'],
    repeat: clean.repeat as MotifOptions['repeat'],
    width: clean.pair ? (clean.width - gutter) / 2 : clean.width,
    budget: clean.pair ? Math.floor(clean.budget / 2) : clean.budget,
  };
  const drawing = generateMotif(input);
  if (!clean.pair) return drawing;
  const width = 2 * drawing.width + gutter;
  return {
    width,
    height: drawing.height,
    stones: [...drawing.stones, ...drawing.stones.map((p) => ({ ...p, x: width - p.x }))],
  };
}
