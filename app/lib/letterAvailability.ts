import { TRW_STONE_SIZE_CALIBRATION } from '../../src/lib/rhinestone-engine/rhinestoneFont/glyphExtraction';
import { createRhinestoneFontTemplate } from '../../src/lib/rhinestone-engine/rhinestoneFont/rhinestoneFontTemplate';
import { defaultSvgAlphabetGlyphLoader } from '../../src/lib/rhinestone-engine/svgAlphabet/svgAlphabetLoader';
import { createSvgAlphabetTemplate, type SvgAlphabetGlyphLoader } from '../../src/lib/rhinestone-engine/svgAlphabet/svgAlphabetTemplate';
import type { StoneSizeId } from '../../src/lib/rhinestone-engine/types/index';

export interface LetterAvailability {
  stones: number;
  missing: string[];
}

/** Verify the actual word through the generator. A file's presence alone cannot guarantee usable geometry. */
export async function checkLetterSource(
  kind: 'rhinestone-font' | 'svg-alphabet',
  id: string,
  size: StoneSizeId,
  text: string,
  glyphLoader: SvgAlphabetGlyphLoader = defaultSvgAlphabetGlyphLoader,
): Promise<LetterAvailability> {
  const diameter = TRW_STONE_SIZE_CALIBRATION[size as keyof typeof TRW_STONE_SIZE_CALIBRATION]?.diameterMm;
  if (!diameter) return { stones: 0, missing: [] };
  const options = { text, targetStoneSizeId: size, targetStoneSizeMm: diameter, letterSpacingMm: 2, lineSpacingMm: 0 };
  try {
    const result = kind === 'rhinestone-font'
      ? await createRhinestoneFontTemplate({ ...options, rhinestoneFontId: id })
      : await createSvgAlphabetTemplate({ ...options, alphabetId: id, glyphLoader });
    return { stones: result.template.stones.length, missing: [...new Set(result.unsupportedCharacters)] };
  } catch {
    return { stones: 0, missing: [] };
  }
}
