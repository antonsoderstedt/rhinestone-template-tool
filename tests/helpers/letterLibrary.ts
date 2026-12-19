import { getRhinestoneFontDefinition, type RhinestoneFontId } from '../../src/lib/rhinestone-engine/rhinestoneFont/rhinestoneFontRegistry';
import { resolveRhinestoneFontFilePath } from '../../src/lib/rhinestone-engine/rhinestoneFont/fontLibraryPath';
import { getSvgAlphabetDefinition, type SvgAlphabetId } from '../../src/lib/rhinestone-engine/svgAlphabet/svgAlphabetRegistry';
import { hasAlphabetSource } from '../../src/lib/rhinestone-engine/svgAlphabet/svgAlphabetPath';
import type { StoneSizeId } from '../../src/lib/rhinestone-engine/types/index';

// Skip only the fixture actually absent. The separate library inventory reports every absent source.
export function hasFont(id: RhinestoneFontId, ...sizes: StoneSizeId[]) {
  return sizes.every(size => resolveRhinestoneFontFilePath(getRhinestoneFontDefinition(id), size) !== null);
}

export function hasAlphabet(id: SvgAlphabetId, size: StoneSizeId = 'SS10') {
  return hasAlphabetSource(getSvgAlphabetDefinition(id), size);
}
