/**
 * Template Import to Template Generator
 *
 * Converts imported stones to a RhinestoneTemplate.
 */

import type { RhinestoneTemplate, Stone, StoneSizeId } from '../types/index';
import { importRhinestoneTemplate, estimateStoneSizeId } from './templateImport';
import { createRhinestoneTemplate } from '../template/createTemplate';

export interface CreateImportedTemplateOptions {
  svgText: string;
  defaultStoneSizeId: StoneSizeId;
  deduplicateTolerance?: number;
  usePaintAsColour?: boolean;
}

export interface ImportedTemplateResult {
  template: RhinestoneTemplate;
  needsScaleConfirmation: boolean;
  unidentifiedCount: number;
  hasUnassignedPaint: boolean;
  detectedDiameters: number[];
  detectedColors: string[];
  ignoredElements: number;
  warnings: string[];
}

export function createImportedTemplate(options: CreateImportedTemplateOptions): ImportedTemplateResult {
  const { svgText, defaultStoneSizeId, deduplicateTolerance } = options;

  // Import stones from SVG
  const importResult = importRhinestoneTemplate({
    svgText,
    deduplicateTolerance,
    // A template the user brings in is sized by its page (width in mm), whatever units it is drawn in.
    applyPageScale: true,
    usePaintAsColour: options.usePaintAsColour,
  });

  // Convert to stones
  let unidentifiedCount = 0;
  const stones: Stone[] = importResult.stones.map((imported, index) => {
    const estimatedSize = imported.declaredSize ?? estimateStoneSizeId(imported.diameterMm);
    const sizeId = estimatedSize || defaultStoneSizeId;
    const stone: Stone = {
      id: `imp-${index}`,
      center: imported.center,
      stoneSize: sizeId,
      // Existing templates already contain cut-hole geometry. Preserve it
      // exactly instead of replacing it with a generic size-profile diameter.
      holeDiameterMm: imported.diameterMm,
    };

    // Preserve color and group as metadata
    const metadata: Record<string, string | number | boolean> = {
      originalIndex: imported.originalIndex,
      importedDiameterMm: imported.diameterMm,
    };

    if (!estimatedSize || imported.unidentifiedDiameter) {
      metadata.unidentifiedDiameter = true;
      unidentifiedCount++;
    }
    if (imported.stoneColour) metadata.stoneColour = imported.stoneColour;
    if (imported.fill) {
      metadata.fill = imported.fill;
    }
    if (imported.stroke) {
      metadata.stroke = imported.stroke;
    }
    if (imported.group) {
      metadata.group = imported.group;
    }

    stone.metadata = metadata;

    return stone;
  });

  const template = createRhinestoneTemplate({
    id: 'imported-template',
    name: 'Imported Template',
    stones,
    widthMm: importResult.widthMm,
    heightMm: importResult.heightMm,
  });

  return {
    template,
    needsScaleConfirmation: importResult.needsScaleConfirmation,
    unidentifiedCount,
    hasUnassignedPaint: importResult.stones.some(s => !s.stoneColour && !!(s.stroke || s.fill)),
    detectedDiameters: importResult.detectedDiameters,
    detectedColors: importResult.detectedColors,
    ignoredElements: importResult.ignoredElements,
    warnings: unidentifiedCount
      ? [...importResult.warnings, 'Unknown hole diameter. The default stone size is a label only.']
      : importResult.warnings,
  };
}
