/**
 * Turns the export readiness result into a short list of problems the user can fix with one click.
 * Pure: it only reads the result; the editor performs the fix.
 */

import { HIGH_STONE_COUNT_THRESHOLD, STONE_SIZES_SMALL_TO_LARGE, getMatFit, MAT_AREAS, MAT_LABELS, type ExportReadinessResult, type FeasibilityReport, type StoneSizeId } from '@/src/lib/rhinestone-engine/index';

export type QuickFixAction = 'auto-fix-spacing' | 'enlarge-cuttable' | 'fit-12x12' | 'fit-12x24' | 'split-parts' | 'artwork-fit-detail' | 'larger-stones';

export interface QuickFixItem {
  id: 'spacing' | 'overlap-artwork' | 'mat-too-large' | 'mat-needs-large' | 'many-stones' | 'thin-detail' | 'mixed-sizes';
  tone: 'warning' | 'info';
  title: string;
  detail: string;
  action: QuickFixAction | null;
  actionLabel: string | null;
  /** A second way out that does not change the design: cut it in parts (opens the export dialog's split section). */
  secondary?: { action: 'split-parts'; label: string };
}

/**
 * How far a design is over a mat, turning it 90 degrees when that helps: the millimetres by which its worse side is over, and the whole percent it would
 * have to shrink to fit. Both are 0 when it fits.
 */
export function matOverage(widthMm: number, heightMm: number, mat: '12x12' | '12x24'): { overByMm: number; shrinkPercent: number } {
  const { shortSide, longSide } = MAT_AREAS[mat];
  const over = (w: number, h: number) => Math.max(0, w - shortSide, h - longSide);
  const scale = (w: number, h: number) => Math.min(1, shortSide / w, longSide / h);
  const overByMm = Math.min(over(widthMm, heightMm), over(heightMm, widthMm));
  const best = Math.max(scale(widthMm, heightMm), scale(heightMm, widthMm));
  return { overByMm: Math.round(overByMm * 10) / 10, shrinkPercent: Math.ceil((1 - best) * 100) };
}

const SPACING_CODES = new Set(['STONE_OVERLAP', 'STONE_COLLISION', 'STONE_TIGHT_GAP']);

export function hasSpacingIssues(result: ExportReadinessResult | null): boolean {
  return Boolean(result?.issues.some((issue) => SPACING_CODES.has(issue.code)));
}

/** What would make the thin parts of an artwork work with its stone: a wider design, or a smaller stone. */
export type DetailSuggestion =
  | { kind: 'wider'; widthMm: number; sharePercent: number; stoneSize: StoneSizeId }
  | { kind: 'smaller-stone'; stoneSize: StoneSizeId; fromStoneSize: StoneSizeId; sharePercent: number };

/**
 * Whether the thin parts of an artwork lose stones with the stone it has, and what to do about it: the width the feasibility analysis asks for
 * (in whole 10 mm), or, when that would not fit the mat, the largest smaller stone for which the detail is fine. Null when the artwork is fine.
 */
export function detailSuggestion(report: FeasibilityReport | null, stoneSize: StoneSizeId, maxLongestSideMm = 280): DetailSuggestion | null {
  const current = report?.perSize.find((entry) => entry.stoneSize === stoneSize);
  if (!report || !current || current.verdict === 'good') return null;
  const sharePercent = Math.round(current.thinAreaShare * 100);
  const longest = Math.max(report.widthMm, report.heightMm);
  if (current.suggestedWidthMm !== null) {
    const widthMm = Math.ceil(current.suggestedWidthMm / 10) * 10;
    if ((widthMm * longest) / report.widthMm <= maxLongestSideMm) return { kind: 'wider', widthMm, sharePercent, stoneSize };
  }
  const smaller = STONE_SIZES_SMALL_TO_LARGE.slice(0, STONE_SIZES_SMALL_TO_LARGE.indexOf(stoneSize)).reverse().find((size) => report.perSize.find((e) => e.stoneSize === size)?.verdict === 'good');
  return smaller ? { kind: 'smaller-stone', stoneSize: smaller, fromStoneSize: stoneSize, sharePercent } : null;
}

/** The next larger stone size, or null for the largest. */
export function nextLargerStone(size: StoneSizeId): StoneSizeId | null {
  return STONE_SIZES_SMALL_TO_LARGE[STONE_SIZES_SMALL_TO_LARGE.indexOf(size) + 1] ?? null;
}

export interface QuickFixOptions {
  /** Set when the stones overlap the way vendor font artwork does; enlarging the whole design is then the fix. */
  enlargement?: { scale: number; widthMm: number } | null;
  /** Artwork whose thin parts lose stones with the chosen stone: see `detailSuggestion`. */
  detail?: DetailSuggestion | null;
  /** A larger stone size the design could be made with (offered when it has very many stones and is made by a generator). */
  largerStone?: StoneSizeId | null;
  /** The stone sizes in the design: with more than one, each size needs its own test patch. */
  stoneSizes?: readonly StoneSizeId[];
}

export function getQuickFixes(result: ExportReadinessResult | null, options: QuickFixOptions = {}): QuickFixItem[] {
  if (!result || result.summary.stoneCount === 0) return [];
  const items: QuickFixItem[] = [];

  const spacingCount = result.issues.filter((issue) => SPACING_CODES.has(issue.code)).length;
  if (spacingCount > 0 && options.enlargement) {
    items.push({
      id: 'overlap-artwork',
      tone: 'warning',
      title: 'Stones overlap, so it cannot be cut as it is',
      detail: `This design is drawn with overlapping dots, as many stone fonts are. Enlarging it ×${options.enlargement.scale.toFixed(1)} (about ${Math.round(options.enlargement.widthMm)} mm wide) gives every stone room and keeps the letters. You can undo it.`,
      action: 'enlarge-cuttable',
      actionLabel: `Enlarge ×${options.enlargement.scale.toFixed(1)} to make cuttable`,
    });
  } else if (spacingCount > 0) {
    items.push({
      id: 'spacing',
      tone: 'warning',
      title: spacingCount === 1 ? '1 place where stones are too close' : `${spacingCount} places where stones are too close`,
      detail: 'Moves the stones that are too close apart, just enough to leave room to cut. Stones that cannot be moved far enough are removed. You can undo it.',
      action: 'auto-fix-spacing',
      actionLabel: 'Fix spacing automatically',
    });
  }

  const { widthMm, heightMm } = result.summary;
  const matFit = getMatFit(widthMm, heightMm);
  const over12 = matOverage(widthMm, heightMm, '12x12');
  const over24 = matOverage(widthMm, heightMm, '12x24');
  if (matFit.status === 'too-large') {
    items.push({
      id: 'mat-too-large',
      tone: 'warning',
      title: `Too big for a ${MAT_LABELS['12x24']} mat`,
      detail: `The design is ${widthMm.toFixed(0)} × ${heightMm.toFixed(0)} mm. The biggest Cricut mat cuts about 292 × 597 mm: it is ${over24.overByMm} mm over, and ${over24.shrinkPercent} % smaller fits.`,
      action: 'fit-12x24',
      actionLabel: `Fit to ${MAT_LABELS['12x24']} mat`,
      secondary: { action: 'split-parts', label: 'Or cut it in parts' },
    });
  } else if (matFit.status === 'fits-12x24') {
    items.push({
      id: 'mat-needs-large',
      tone: 'info',
      title: `Needs a ${MAT_LABELS['12x24']} mat`,
      detail: `The design is ${widthMm.toFixed(0)} × ${heightMm.toFixed(0)} mm, which does not fit the standard ${MAT_LABELS['12x12']} mat: it is ${over12.overByMm} mm over, and ${over12.shrinkPercent} % smaller fits.`,
      action: 'fit-12x12',
      actionLabel: `Shrink to fit a ${MAT_LABELS['12x12']} mat`,
      secondary: { action: 'split-parts', label: 'Or cut it in two parts' },
    });
  }

  if (options.detail) {
    const d = options.detail;
    items.push({
      id: 'thin-detail',
      tone: 'warning',
      title: `${d.sharePercent} % of the artwork is thinner than ${d.kind === 'wider' ? d.stoneSize : d.fromStoneSize} stones`,
      detail: d.kind === 'wider'
        ? 'Thin parts get few stones or none. Making the artwork wider gives them room. You can undo it.'
        : 'Thin parts get few stones or none, and a wider design would not fit the mat. A smaller stone fits them. You can undo it.',
      action: 'artwork-fit-detail',
      actionLabel: d.kind === 'wider' ? `Make it ${d.widthMm} mm wide` : `Use ${d.stoneSize} stones`,
    });
  }

  if (result.summary.stoneCount > HIGH_STONE_COUNT_THRESHOLD) {
    items.push({
      id: 'many-stones',
      tone: 'warning',
      title: `${result.summary.stoneCount.toLocaleString('en-US')} stones is a lot`,
      detail: 'It will take a long time to cut, weed and set. A larger stone size or a smaller design uses far fewer stones.',
      action: options.largerStone ? 'larger-stones' : null,
      actionLabel: options.largerStone ? `Use ${options.largerStone} stones` : null,
    });
  }

  const sizes = [...new Set(options.stoneSizes ?? [])].sort((a, b) => STONE_SIZES_SMALL_TO_LARGE.indexOf(a) - STONE_SIZES_SMALL_TO_LARGE.indexOf(b));
  if (sizes.length > 1) {
    items.push({
      id: 'mixed-sizes',
      tone: 'info',
      title: `${sizes.length} stone sizes in this design: ${sizes.join(' and ')}`,
      detail: 'Each size needs its own hole size confirmed on your material. Cut a small test patch of each before the real job (the test patch in the export dialog uses the size with most stones).',
      action: null,
      actionLabel: null,
    });
  }

  return items;
}

/** The stone size of the generator that made the design, and the tool action that changes it; null for a design made by hand or already edited stone by stone. */
export function generatorStoneSize(state: { activeTool: string; editableTemplate: { isEditable: boolean }; svgTool: { stoneSize: StoneSizeId }; textTool: { stoneSize: StoneSizeId }; gridTool: { stoneSize: StoneSizeId } }, sourceTool: string): { tool: 'svg' | 'text' | 'grid'; stoneSize: StoneSizeId } | null {
  if (state.editableTemplate.isEditable) return null;
  if (sourceTool === 'svg') return { tool: 'svg', stoneSize: state.svgTool.stoneSize };
  if (sourceTool === 'text') return { tool: 'text', stoneSize: state.textTool.stoneSize };
  if (sourceTool === 'grid') return { tool: 'grid', stoneSize: state.gridTool.stoneSize };
  return null;
}
