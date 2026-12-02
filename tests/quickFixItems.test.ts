import { describe, expect, it } from 'vitest';
import { checkExportReadiness } from '../src/lib/rhinestone-engine/index';
import type { RhinestoneTemplate, Stone } from '../src/lib/rhinestone-engine/index';
import { detailSuggestion, generatorStoneSize, getQuickFixes, hasSpacingIssues, matOverage, nextLargerStone } from '../app/editor/quickFixItems';

function stone(id: string, x: number, y: number): Stone {
  return { id, center: { x, y }, stoneSize: 'SS10', holeDiameterMm: 3 };
}
function template(stones: Stone[]): RhinestoneTemplate {
  return { id: 't', name: 'T', unit: 'mm', stones };
}

describe('getQuickFixes', () => {
  it('offers nothing for a clean design that fits a 12 x 12 mat', () => {
    const result = checkExportReadiness(template([stone('a', 10, 10), stone('b', 30, 10)]));
    expect(getQuickFixes(result)).toEqual([]);
    expect(hasSpacingIssues(result)).toBe(false);
  });

  it('offers nothing without a design', () => {
    expect(getQuickFixes(null)).toEqual([]);
    expect(getQuickFixes(checkExportReadiness(template([])))).toEqual([]);
  });

  it('offers an automatic spacing fix when stones are too close', () => {
    const result = checkExportReadiness(template([stone('a', 10, 10), stone('b', 10.5, 10)]));
    expect(hasSpacingIssues(result)).toBe(true);
    const fix = getQuickFixes(result).find((item) => item.id === 'spacing');
    expect(fix?.action).toBe('auto-fix-spacing');
    expect(fix?.title).toMatch(/too close/);
  });

  it('offers to shrink a design that needs a 12 x 24 mat, as information', () => {
    const result = checkExportReadiness(template([stone('a', 10, 10), stone('b', 400, 10)]));
    const fix = getQuickFixes(result).find((item) => item.id === 'mat-needs-large');
    expect(fix?.tone).toBe('info');
    expect(fix?.action).toBe('fit-12x12');
    expect(fix?.secondary?.action).toBe('split-parts');
  });

  it('warns and offers fit to a 12 x 24 mat when nothing fits', () => {
    const result = checkExportReadiness(template([stone('a', 10, 10), stone('b', 800, 10)]));
    const fix = getQuickFixes(result).find((item) => item.id === 'mat-too-large');
    expect(fix?.tone).toBe('warning');
    expect(fix?.action).toBe('fit-12x24');
    expect(fix?.secondary?.action).toBe('split-parts');
  });

  it('explains a very high stone count without offering a button', () => {
    const cols = 40;
    const stones = Array.from({ length: 1600 }, (_, i) => stone(`s${i}`, 5 + (i % cols) * 4, 5 + Math.floor(i / cols) * 4));
    const fix = getQuickFixes(checkExportReadiness(template(stones))).find((item) => item.id === 'many-stones');
    expect(fix?.action).toBeNull();
    expect(fix?.title).toContain('1,600');
  });

  it('offers to enlarge, instead of nudging, when the stones overlap the way font artwork does', () => {
    const dense = Array.from({ length: 12 }, (_, i) => stone(`d${i}`, 10 + (i % 4) * 1.5, 10 + Math.floor(i / 4) * 1.5));
    const result = checkExportReadiness(template(dense));
    const withOption = getQuickFixes(result, { enlargement: { scale: 2.3, widthMm: 40 } });
    expect(withOption.find((item) => item.id === 'overlap-artwork')?.action).toBe('enlarge-cuttable');
    expect(withOption.some((item) => item.id === 'spacing')).toBe(false);
    // without the option the ordinary nudge is offered
    expect(getQuickFixes(result).find((item) => item.id === 'spacing')?.action).toBe('auto-fix-spacing');
  });
});

describe('the fixes added for export time (plan 2.2)', () => {
  const report = (perSize: Array<{ stoneSize: 'SS6' | 'SS10' | 'SS16'; verdict: 'good' | 'some-detail-lost' | 'too-small'; thinAreaShare: number; suggestedWidthMm: number | null }>, width = 100, height = 30) => ({
    widthMm: width, heightMm: height, areaMm2: 1000, thinnestPartMm: 2,
    perSize: perSize.map((p) => ({ ...p, holeDiameterMm: 3, lostShapes: 0, totalShapes: 5 })),
  });

  it('says what to do about thin parts: a wider design, in whole 10 mm, when it fits the mat', () => {
    const s = detailSuggestion(report([{ stoneSize: 'SS10', verdict: 'too-small', thinAreaShare: 0.27, suggestedWidthMm: 221 }]), 'SS10');
    expect(s).toEqual({ kind: 'wider', widthMm: 230, sharePercent: 27, stoneSize: 'SS10' });
    expect(detailSuggestion(report([{ stoneSize: 'SS10', verdict: 'good', thinAreaShare: 0.01, suggestedWidthMm: null }]), 'SS10')).toBeNull();
    expect(detailSuggestion(null, 'SS10')).toBeNull();
    // a stone the analysis did not cover gives no advice
    expect(detailSuggestion(report([{ stoneSize: 'SS6', verdict: 'good', thinAreaShare: 0, suggestedWidthMm: null }]), 'SS10')).toBeNull();
  });

  it('turns to a smaller stone that is fine when a wider design would not fit the mat', () => {
    const r = report([
      { stoneSize: 'SS6', verdict: 'good', thinAreaShare: 0.01, suggestedWidthMm: null },
      { stoneSize: 'SS16', verdict: 'too-small', thinAreaShare: 0.4, suggestedWidthMm: 900 },
    ]);
    expect(detailSuggestion(r, 'SS16')).toEqual({ kind: 'smaller-stone', stoneSize: 'SS6', fromStoneSize: 'SS16', sharePercent: 40 });
    // none smaller is good: nothing to offer
    const none = report([{ stoneSize: 'SS6', verdict: 'too-small', thinAreaShare: 0.5, suggestedWidthMm: 900 }]);
    expect(detailSuggestion(none, 'SS6')).toBeNull();
  });

  it('puts the thin-detail fix in the list with a button that says what it does', () => {
    const result = checkExportReadiness(template([stone('a', 10, 10), stone('b', 30, 10)]));
    const wider = getQuickFixes(result, { detail: { kind: 'wider', widthMm: 230, sharePercent: 27, stoneSize: 'SS10' } }).find((i) => i.id === 'thin-detail')!;
    expect(wider).toMatchObject({ action: 'artwork-fit-detail', actionLabel: 'Make it 230 mm wide', title: '27 % of the artwork is thinner than SS10 stones' });
    const smaller = getQuickFixes(result, { detail: { kind: 'smaller-stone', stoneSize: 'SS6', fromStoneSize: 'SS16', sharePercent: 40 } }).find((i) => i.id === 'thin-detail')!;
    expect(smaller).toMatchObject({ actionLabel: 'Use SS6 stones', title: '40 % of the artwork is thinner than SS16 stones' });
    expect(getQuickFixes(result).find((i) => i.id === 'thin-detail')).toBeUndefined();
  });

  it('offers larger stones for a design with very many stones, and only when a larger stone exists', () => {
    const many = checkExportReadiness(template(Array.from({ length: 2500 }, (_, i) => stone(`s${i}`, 10 + (i % 50) * 6, 10 + Math.floor(i / 50) * 6))));
    const fix = getQuickFixes(many, { largerStone: 'SS12' }).find((i) => i.id === 'many-stones')!;
    expect(fix).toMatchObject({ action: 'larger-stones', actionLabel: 'Use SS12 stones' });
    expect(getQuickFixes(many).find((i) => i.id === 'many-stones')).toMatchObject({ action: null });
    expect(nextLargerStone('SS10')).toBe('SS12');
    expect(nextLargerStone('SS20')).toBeNull();
  });

  it('tells a design with two stone sizes to test each, smallest first, and says nothing for one size', () => {
    const result = checkExportReadiness(template([stone('a', 10, 10), stone('b', 30, 10)]));
    const info = getQuickFixes(result, { stoneSizes: ['SS10', 'SS6', 'SS10'] }).find((i) => i.id === 'mixed-sizes')!;
    expect(info).toMatchObject({ tone: 'info', action: null, title: '2 stone sizes in this design: SS6 and SS10' });
    expect(getQuickFixes(result, { stoneSizes: ['SS10', 'SS10'] }).find((i) => i.id === 'mixed-sizes')).toBeUndefined();
  });

  it('finds the generator whose stone size a fix may change, and none for a design edited by hand', () => {
    const base = { activeTool: 'svg', editableTemplate: { isEditable: false }, svgTool: { stoneSize: 'SS10' as const }, textTool: { stoneSize: 'SS8' as const }, gridTool: { stoneSize: 'SS6' as const } };
    expect(generatorStoneSize(base, 'svg')).toEqual({ tool: 'svg', stoneSize: 'SS10' });
    expect(generatorStoneSize(base, 'text')).toEqual({ tool: 'text', stoneSize: 'SS8' });
    expect(generatorStoneSize(base, 'grid')).toEqual({ tool: 'grid', stoneSize: 'SS6' });
    expect(generatorStoneSize(base, 'manual')).toBeNull();
    expect(generatorStoneSize({ ...base, editableTemplate: { isEditable: true } }, 'svg')).toBeNull();
  });
});

describe('how far over the mat (plan phase 4: contextual hints)', () => {
  it('says by how many millimetres, and how much smaller fits', () => {
    // 295 mm wide: 3 mm over the 292.1 mm mat; 1 % smaller fits
    expect(matOverage(295, 100, '12x12')).toEqual({ overByMm: 2.9, shrinkPercent: 1 });
    expect(matOverage(400, 100, '12x12').overByMm).toBeCloseTo(107.9, 1);
    expect(matOverage(400, 100, '12x12').shrinkPercent).toBe(27); // 292.1 / 400 = 0.73
  });
  it('turns the design when that fits better, and is 0 when it fits', () => {
    // 500 x 200 does not fit 12x12 but 200 x 500 does fit 12x24 either way
    expect(matOverage(500, 200, '12x24')).toEqual({ overByMm: 0, shrinkPercent: 0 });
    expect(matOverage(100, 100, '12x12')).toEqual({ overByMm: 0, shrinkPercent: 0 });
  });
  it('is in the hint text', () => {
    const near = checkExportReadiness(template([stone('a', 10, 10), stone('b', 300, 10)]));
    const fix = getQuickFixes(near).find((item) => item.id === 'mat-needs-large');
    expect(fix?.detail).toMatch(/mm over, and \d+ % smaller fits/);
  });
});
