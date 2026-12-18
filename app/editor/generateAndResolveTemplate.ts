import { getDefaultMaterialProfile } from '@/src/lib/rhinestone-engine/profiles/materialProfiles';
import { resolveStoneSpacing } from '@/src/lib/rhinestone-engine/spacing/resolveStoneSpacing';
import { validateRhinestoneTemplate } from '@/src/lib/rhinestone-engine/validation/templateValidation';
import type { RhinestoneTemplate } from '@/src/lib/rhinestone-engine/index';
import type { EditorTool } from './EditorState';

export interface SpacingAdjustmentSummary {
  adjustedStoneCount: number;
  movedStoneCount: number;
  removedStoneCount: number;
  maxDisplacementMm: number;
  resolutionPasses: number;
  tooDenseForStoneSize: boolean;
}

function sizeOutcome(before: RhinestoneTemplate, after: RhinestoneTemplate) {
  const main = before.metadata?.stoneSize, edge = before.metadata?.edgeStoneSize;
  if (typeof main !== 'string' || typeof edge !== 'string') return null;
  const counts = (t: RhinestoneTemplate) => ({
    main: t.stones.filter(s => s.stoneSize === main).length,
    edge: t.stones.filter(s => s.stoneSize === edge).length,
  });
  const initial = counts(before), final = counts(after);
  const complete = final.main > 0 && final.edge > 0;
  const reason = complete ? 'both' :
    (initial.main && !final.main) || (initial.edge && !final.edge) ? 'spacing' :
      before.metadata?.fallbackLayers ? 'uneven-fill' : 'absent-after-layout';
  return { main, edge, initial, final, complete, reason };
}

export interface GenerateAndResolveTemplateResult {
  sizes?: ReturnType<typeof sizeOutcome>;
  template: RhinestoneTemplate | null;
  spacingAdjustment: SpacingAdjustmentSummary | null;
  validation: ReturnType<typeof validateRhinestoneTemplate> | null;
}

export interface GenerateAndResolveTemplateOptions {
  sourceTool: EditorTool;
  generateTemplate: () => Promise<RhinestoneTemplate | null> | RhinestoneTemplate | null;
  minGapMm?: number;
  requireBothSizes?: boolean;
}

const AUTO_SPACING_SOURCE_TOOLS = new Set<EditorTool>([
  'text',
  'svg',
  'svg-alphabet',
  'letter-stencil',
]);

export function shouldAutoResolveTemplateSpacing(sourceTool: EditorTool): boolean {
  return AUTO_SPACING_SOURCE_TOOLS.has(sourceTool);
}

function toNumber(value: unknown): number {
  return typeof value === 'number' ? value : 0;
}

export async function generateAndResolveTemplate(
  options: GenerateAndResolveTemplateOptions,
): Promise<GenerateAndResolveTemplateResult> {
  const generatedTemplate = await options.generateTemplate();
  if (!generatedTemplate) {
    return {
      template: null,
      spacingAdjustment: null,
      validation: null,
    };
  }

  const minGapMm = options.minGapMm ?? getDefaultMaterialProfile().minimumEdgeSpacingMm;
  const shouldResolve = shouldAutoResolveTemplateSpacing(options.sourceTool)
    && generatedTemplate.source !== 'vendor';

  const template = shouldResolve
    ? resolveStoneSpacing(generatedTemplate, {
      minGapMm,
      strategy: 'nudge',
    })
    : generatedTemplate;

  const validation = validateRhinestoneTemplate(template, { minGapMm });
  const sizes = sizeOutcome(generatedTemplate, template);
  if (options.requireBothSizes && !sizes?.complete) throw new Error('Both requested stone sizes must survive final spacing.');
  if (generatedTemplate.metadata?.pilotStatus === 'closed-rows' || generatedTemplate.metadata?.pilotStatus === 'complex' || generatedTemplate.metadata?.pilotStatus === 'sizes') {
    const byId = new Map(template.stones.map(s => [s.id, s]));
    if (!validation.valid || template.stones.length !== generatedTemplate.stones.length ||
      generatedTemplate.stones.some(s => {
        const p = byId.get(s.id);
        return !p || p.center.x !== s.center.x || p.center.y !== s.center.y || p.holeDiameterMm !== s.holeDiameterMm || p.stoneSize !== s.stoneSize || p.metadata?.layerColour !== s.metadata?.layerColour;
      })) throw new Error('Final spacing would change a locked row. Return to Solid.');
  }
  const movedStoneCount = toNumber(template.metadata?.movedStoneCount);
  const removedStoneCount = toNumber(template.metadata?.removedStoneCount);
  const adjustedStoneCount = movedStoneCount + removedStoneCount;

  const spacingAdjustment = shouldResolve
    ? {
      adjustedStoneCount,
      movedStoneCount,
      removedStoneCount,
      maxDisplacementMm: toNumber(template.metadata?.maxDisplacementMm),
      resolutionPasses: toNumber(template.metadata?.resolutionPasses),
      tooDenseForStoneSize: Boolean(template.metadata?.tooDenseForStoneSize),
    }
    : null;

  return {
    template,
    sizes,
    spacingAdjustment,
    validation,
  };
}
