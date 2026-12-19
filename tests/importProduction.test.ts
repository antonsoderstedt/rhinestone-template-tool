import { describe, expect, it } from 'vitest';
import {
  createBasicSvgExport, createImportedTemplate, createTrueSizePdf, readSvgCircles,
  compactFromStones, compactToSvg, importRhinestoneTemplate, createZip, type RhinestoneTemplate,
} from '../src/lib/rhinestone-engine/index';

const read = (svgText: string, usePaintAsColour = false) => createImportedTemplate({ svgText, defaultStoneSizeId: 'SS10', usePaintAsColour });
const holes = '<circle cx="48" cy="48" r="6.48"/><circle cx="96" cy="48" r="6.48"/>';
const file = (attrs: string, contents = holes) => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${contents}</svg>`;

describe('I1 · physical template dimensions', () => {
  it.each(['101.6mm', '10.16cm', '4in', '288pt', '384px'])('scales positions and holes consistently for %s', w => {
    const imported = read(file(`width="${w}" height="${w}" viewBox="0,0,384,384"`));
    expect(imported.needsScaleConfirmation).toBe(false);
    const all = readSvgCircles(createBasicSvgExport(imported.template))!.circles;
    expect(all).toHaveLength(2);
    expect(all[1]!.x - all[0]!.x).toBeCloseTo(12.7, 4);
    expect(all[0]!.r * 2).toBeCloseTo(3.43, 2);
  });
  it('uses the single declared dimension, or meet/slice if both are known', () => {
    for (const attr of ['height="288pt"', 'width="101.6mm" height="288pt"', 'width="200mm" height="4in"', 'width="80mm" height="4in" preserveAspectRatio="xMidYMid slice"']) {
      const t = read(file(`${attr} viewBox="0 0 384 384"`));
      expect(t.template.stones[1]!.center.x).toBeCloseTo(12.7);
    }
    expect(() => read(file('width="4in" height="8in" viewBox="0 0 384 384" preserveAspectRatio="none"'))).toThrow(/non.uniform/i);
  });
  it('with no viewBox, points and translations use CSS user units exactly once', () => {
    const svg = file('width="4in" height="4in"', '<circle cx="0" cy="0" r="1.715mm"/><g transform="translate(48,0)"><circle cx="0" cy="0" r="6.48"/></g>');
    const r = read(svg);
    expect(r.template.stones[0]!.holeDiameterMm).toBeCloseTo(3.43, 6);
    expect(r.template.stones[1]!.center.x).toBeCloseTo(12.7, 6);
  });
  it.each(['', 'width="100%"', 'width="384"'])('flags assumed page scale for %s and a fallback SS label', attr => {
    const t = read(file(`${attr} viewBox="0 0 384 384"`));
    expect(t.needsScaleConfirmation).toBe(true);
    expect(t.unidentifiedCount).toBe(2);
    expect(t.template.stones[0]!.metadata?.unidentifiedDiameter).toBe(true);
    expect(t.template.stones[0]!.holeDiameterMm).toBeCloseTo(12.96);
  });
});

const coloured = (count: number): RhinestoneTemplate => ({
  id: 'check', name: 'Colours', unit: 'mm',
  stones: Array.from({length: Math.max(1,count)}, (_,i) => ({
    id: 's'+i, center: {x:i*5,y:0}, holeDiameterMm: 3.43, stoneSize: 'SS10',
    metadata: count ? {stoneColour:'#'+i.toString(16).padStart(6,'0')} : undefined,
  })),
});
describe('I2 · stone colours are independent of cut paint', () => {
  it('round-trips explicit black and nine other colours with exact original centres, radii and ZIP contents', () => {
    const svg = createBasicSvgExport(coloured(10));
    const r = read(svg);
    expect(r.detectedColors).toHaveLength(10);
    expect(r.hasUnassignedPaint).toBe(false);
    const reexport = createBasicSvgExport(r.template);
    expect(readSvgCircles(reexport)).toEqual(readSvgCircles(svg));
    const zip = createZip([{name:'stones.svg', data:new TextEncoder().encode(reexport)}]);
    expect(new TextDecoder().decode(zip).match(/data-stone-colour=/g)).toHaveLength(10);
    const compact = compactFromStones(importRhinestoneTemplate({svgText:svg, applyPageScale:true}).stones);
    expect(read(compactToSvg(compact)).detectedColors).toEqual(r.detectedColors);
  });
  it('does not silently treat an external black cut line as the stone colour', () => {
    const svg = file('width="10mm" viewBox="0 0 10 10"', '<circle cx="5" cy="5" r="1.715" fill="none" stroke="black"/>');
    expect(read(svg).hasUnassignedPaint).toBe(true);
    expect(read(svg).template.stones[0]!.metadata?.stoneColour).toBeUndefined();
    expect(read(svg,true).template.stones[0]!.metadata?.stoneColour).toBe('#000000');
  });
  it('keeps coincident circles with distinct explicit colours for conflict review', () => {
    const t = coloured(2);
    t.stones[1]!.center.x = 0;
    expect(read(createBasicSvgExport(t)).template.stones).toHaveLength(2);
  });
});

describe('I3 · actual-size PDF', () => {
  it.each([0,1,10,20])('keeps the last colour/text above the bottom margin with %i colours', count => {
    const pdf = new TextDecoder().decode(createTrueSizePdf(createBasicSvgExport(coloured(count)),{title:'Test'})!);
    expect(pdf).toContain('141.732 141.732 re S');
    const rows = [...pdf.matchAll(/([\d.-]+) Td\s*\(#[0-9a-f]{6} x 1\)/g)];
    expect(rows.length).toBe(count);
    for(const row of rows) expect(Number(row[1])).toBeGreaterThan(10*72/25.4);
  });
});

describe('R05 · never remove a pair at exactly the production deduplication threshold', () => {
  it('keeps the original 0.01 mm pair and flags the collision for review', () => {
    const input = file('width="100mm" viewBox="0 0 100 100"', '<circle cx="72.49" cy="75.49" r="1.81"/><circle cx="72.49" cy="75.48" r="1.81"/>');
    const t = read(input);
    expect(t.template.stones).toHaveLength(2);
    expect(t.warnings).not.toContain('Removed 1 near duplicate stones');
  });
});
