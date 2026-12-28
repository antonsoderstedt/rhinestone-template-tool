import { editLetters, minimumWordWidth, planLetters, wordDots, type LetterPlan } from './build';
import type { LetterDesign } from './data';

const tooClose = (error: unknown) =>
  error instanceof Error && /^(Hålen ligger för tätt|Bokstäverna blir för täta)/u.test(error.message);

// Bending can compress diagonals inside a glyph. planLetters checks that
// geometry before it applies a requested width. Increase the same centre
// spacing as the manual slider, keeping the physical hole sizes unchanged.
async function tryNaturalSize(d: LetterDesign) {
  const plain = { ...d, widthOverride: 0 };
  try {
    return { design: plain, plan: await planLetters(plain) };
  } catch (error) {
    if (!d.bend || d.mode === 'warp' || d.layout !== 'word' || !tooClose(error)) throw error;
    // Only a collision introduced by bending can be repaired this way.
    await planLetters({ ...plain, bend: 0 });
    const start = Math.floor(d.factor * 20);
    for (let step = start + 1; step <= 60; step++) {
      const design = editLetters(plain, { factor: step / 20 });
      try {
        return { design, plan: await planLetters(design) };
      } catch (next) {
        if (!tooClose(next)) throw next;
      }
    }
    throw Error('Böjningen gör att hålen hamnar för tätt. Prova en mindre vinkel.');
  }
}

export async function fitBend(d: LetterDesign): Promise<{
  design: LetterDesign;
  plan: LetterPlan;
  minimum: number;
  widened: boolean;
}> {
  const natural = await tryNaturalSize(d);
  const minimum = minimumWordWidth(wordDots(natural.plan, natural.design));
  if (!d.widthOverride) return { ...natural, minimum, widened: natural.design.factor > d.factor };
  // Always try the actual requested width first. The recommended minimum
  // rounds up to a tenth and should never widen a valid user selection.
  const design = { ...natural.design, widthOverride: d.widthOverride };
  try {
    return { design, plan: await planLetters(design), minimum, widened: false };
  } catch (error) {
    if (!d.bend || !tooClose(error) || minimum <= d.widthOverride) throw error;
    const larger = { ...design, widthOverride: minimum };
    return { design: larger, plan: await planLetters(larger), minimum, widened: true };
  }
}
