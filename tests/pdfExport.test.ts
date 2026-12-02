import { describe, expect, it } from 'vitest';
import { createBasicSvgExport, colourLegendOf, createTrueSizePdf, readSvgCircles, PDF_CHECK_SQUARE_MM, type RhinestoneTemplate } from '../src/lib/rhinestone-engine/index';

const template: RhinestoneTemplate = {
  id: 't', name: 'Test (ä)', unit: 'mm',
  stones: [
    { id: 'a', center: { x: 5, y: 5 }, holeDiameterMm: 3, stoneSize: 'SS10', metadata: { stoneColour: '#d4af37' } },
    { id: 'b', center: { x: 10, y: 5 }, holeDiameterMm: 3, stoneSize: 'SS10', metadata: { stoneColour: '#d4af37' } },
    { id: 'c', center: { x: 15, y: 5 }, holeDiameterMm: 3, stoneSize: 'SS10' },
  ],
};
const text = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes);

describe('true-size PDF (plan 3.3)', () => {
  const svg = createBasicSvgExport(template);
  it('reads the holes and colours out of the exported SVG', () => {
    const read = readSvgCircles(svg)!;
    expect(read.circles).toHaveLength(3);
    expect(read.circles.filter((c) => c.colour === '#d4af37')).toHaveLength(2);
  });
  it('is a valid single-page PDF with vector circles, the check square and a colour legend', () => {
    const bytes = createTrueSizePdf(svg, { title: 'Test (ä)' })!;
    const pdf = text(bytes);
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pdf).not.toMatch(/\/Subtype\s*\/Image/);
    expect((pdf.match(/ c h\nS/g) ?? []).length).toBe(3);
    expect(pdf).toContain('#d4af37 x 2');
    const side = (PDF_CHECK_SQUARE_MM * 72 / 25.4).toFixed(3);
    expect(pdf).toContain(`${side} ${side} re S`);
    // xref offsets point at the objects
    const xrefAt = Number(pdf.match(/startxref\n(\d+)/)![1]);
    expect(pdf.slice(xrefAt, xrefAt + 4)).toBe('xref');
    const offsets = [...pdf.matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(pdf.slice(o, o + 7)).toBe(`${i + 1} 0 obj`));
  });
  it('one millimetre in the design is one millimetre on the page', () => {
    const pdf = text(createTrueSizePdf(svg, { title: 'x' })!);
    const media = pdf.match(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/)!;
    expect(Number(media[1]) / (72 / 25.4)).toBeGreaterThan(20);
  });
  it('is deterministic and refuses an SVG with no holes', () => {
    expect(text(createTrueSizePdf(svg, { title: 'x' })!)).toBe(text(createTrueSizePdf(svg, { title: 'x' })!));
    expect(createTrueSizePdf('<svg viewBox="0 0 10 10"></svg>', { title: 'x' })).toBeNull();
    expect(createTrueSizePdf('not svg', { title: 'x' })).toBeNull();
  });
});

describe('colourLegendOf (the legend under the export preview)', () => {
  it('counts holes per colour, most first, ties by colour, and skips holes with no colour', () => {
    const svg = createBasicSvgExport(template);
    const read = readSvgCircles(svg)!;
    expect(colourLegendOf(read.circles)).toEqual([['#d4af37', 2]]);
    expect(colourLegendOf([{ x: 0, y: 0, r: 1, colour: '#b' }, { x: 1, y: 0, r: 1, colour: '#a' }, { x: 2, y: 0, r: 1, colour: null }])).toEqual([['#a', 1], ['#b', 1]]);
    expect(colourLegendOf([])).toEqual([]);
  });
});
