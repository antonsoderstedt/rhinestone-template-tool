import { compactStoneCount, compactToSvg, type CompactDesign } from '../rhinestone-engine/templateImport/compactDesign';
import { createImportedTemplate } from '../rhinestone-engine/templateImport/importedTemplate';
import { createBasicSvgExport } from '../rhinestone-engine/export/svgExport';
import { getDefaultMaterialProfile } from '../rhinestone-engine/profiles/materialProfiles';
import { inspectImport, makeImportCopy } from '../rhinestone-engine/templateImport/preflight';

export interface DesignQuality {
  minGapMm: number;
  widthMm: number;
  heightMm: number;
  unknownHoles: number;
  overlaps: number;
  tight: number;
  copy?: { widthMm: number; heightMm: number };
}

// Match the picker's actual import path. In particular, audit the hundredth-mm
// coordinates read from disk, not a higher-precision source from before packing.
export function checkDesign(compact: CompactDesign): DesignQuality {
  const count = compactStoneCount(compact);
  if (!count || compact.s.length !== 4 * count) throw Error('Incomplete collection entry.');
  const parse = (svgText: string) => createImportedTemplate({ svgText, defaultStoneSizeId: 'SS10' });
  const { template, unidentifiedCount, needsScaleConfirmation } = parse(compactToSvg(compact));
  if (template.stones.length !== count || needsScaleConfirmation) throw Error('Check collection dimensions and hole count.');
  const { minGapMm, widthMm, heightMm, overlaps, tight, suggestedScale } = inspectImport(template);
  const quality: DesignQuality = { minGapMm, widthMm, heightMm, unknownHoles: unidentifiedCount, overlaps, tight };
  if (suggestedScale) {
    const proposed = makeImportCopy(template, suggestedScale);
    const copy = parse(createBasicSvgExport(proposed, { decimalPlaces: 6, paddingMm: 0 }));
    const check = inspectImport(copy.template);
    if (!check.worst && !copy.needsScaleConfirmation && copy.template.stones.length === count
      && copy.template.stones.every((stone, i) => Math.abs(stone.holeDiameterMm - template.stones[i].holeDiameterMm) <= 0.000001)) {
      quality.copy = { widthMm: check.widthMm, heightMm: check.heightMm };
    }
  }
  return quality;
}

export type QualityGroup = 'original' | 'copy' | 'review' | 'unchecked';

export const LARGE_DESIGN_MM = 1000;
export const LARGE_WIDTH_CHANGE = 1.25;

export function needsSizeReview(originalWidth: number, proposed: { widthMm: number; heightMm: number }) {
  return Math.max(proposed.widthMm, proposed.heightMm) > LARGE_DESIGN_MM || proposed.widthMm > originalWidth * LARGE_WIDTH_CHANGE;
}

// This is a browsing hint, never permission to export. The editor inspects
// fresh coordinates again when the user opens a design.
export function designGroup(quality?: DesignQuality): QualityGroup {
  if (!quality || quality.minGapMm !== getDefaultMaterialProfile().minimumEdgeSpacingMm) return 'unchecked';
  if (quality.unknownHoles || needsSizeReview(quality.widthMm, quality.copy ?? quality)) return 'review';
  if (!quality.overlaps && !quality.tight) return 'original';
  return quality.copy ? 'copy' : 'review';
}
