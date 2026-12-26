import { describe, expect, it } from 'vitest';
import { applyIdeas } from '../app/studio3/apply';
import { calibrationSample, productionPlan } from '../app/studio3/export';
import { planSvgHoles, readSvgHoles } from '../app/studio3/ideas/svgHoles';
import { createProject, crystal, parseProject, profile } from '../app/studio3/project';
import { assemble, dotBounds } from '../app/studio3/scene';

const first = '<circle cx="10" cy="10" r="1.27"/>';
const sheet = (content = first, size = 'width="100mm" height="60mm" viewBox="0 0 100 60"') =>
  '<svg xmlns="http://www.w3.org/2000/svg" ' + size + '>' + content + '</svg>';

describe('Studio 3 exact SVG hole sheets', () => {
  it('separates the physical page from the mixed outer radii and keeps colors and labels', () => {
    const source = readSvgHoles(
      sheet(
        '<g transform="translate(-50 20)" fill="red">' +
          '<circle cx="20" cy="10" r="2.54"/><ellipse cx="40" cy="10" rx="3.33" ry="3.33" ' +
          'data-stone-size="SS10" data-hole-diameter-mm="3.33" data-stone-colour="#32CD74"/></g>',
        'width="10cm" height="6cm" viewBox="-50 20 200 120"'
      )
    );
    const p = planSvgHoles(source, 'Exakt.svg');
    expect(p.page).toEqual({ width: 100, height: 60 });
    expect(p.item.width).toBeCloseTo(12.935);
    expect(p.item.height).toBeCloseTo(3.33);
    expect(p.minimumGap).toBeCloseTo(7.065);
    expect(p.item.dots![0]).toMatchObject({ x: 1.27, y: 1.665, d: 2.54, color: '#ff0000', ss: 'SS6' });
    expect(p.item.dots![1]).toMatchObject({ x: 11.27, y: 1.665, d: 3.33, color: '#32cd74', ss: 'SS10' });
    expect(p.rows[1].known).toBe(true);
    const override = planSvgHoles(source, 'Exakt', undefined, { [p.rows[1].key]: 'SS12' });
    expect(override.rows[1]).toMatchObject({ known: false, ss: 'SS12' });
    expect(override.item.dots![1].d).toBe(3.33);
    const off = planSvgHoles(source, 'Exakt', undefined, {}, false);
    expect(off.item.dots!.map((v) => v.color)).toEqual([crystal, '#32cd74']);
    expect(off.ready).toBe(true);
  });

  it('offers calibration by field or page and insists on an actual width for dimensionless or screen files', () => {
    for (const page of [
      'viewBox="0 0 200 120"',
      'width="400px" height="240px" viewBox="0 0 200 120"',
      'width="400" height="240" viewBox="0 0 200 120"',
    ]) {
      const raw = readSvgHoles(sheet(first + '<circle cx="30" cy="10" r="1.27"/>', page));
      expect(() => planSvgHoles(raw, 'Bröst')).toThrow(/känt breddmått/);
      const a = planSvgHoles(raw, 'Bröst', { kind: 'field', width: 22.54 });
      const b = planSvgHoles(raw, 'Bröst', { kind: 'page', width: 200 });
      for (const p of [a, b]) {
        expect(p.item.width).toBeCloseTo(22.54);
        expect(p.page.width).toBeCloseTo(200);
        expect(p.page.height).toBeCloseTo(120);
        expect(p.item.dots![1].x - p.item.dots![0].x).toBeCloseTo(20);
        expect(p.item.dots![1].d).toBeCloseTo(2.54);
      }
      expect(() => planSvgHoles(raw, '', { kind: 'field', width: 0 })).toThrow();
      expect(() => planSvgHoles(raw, '', { kind: 'page', width: NaN })).toThrow();
    }
  });

  it('respects page transforms, aspect ratio and whitespace in matrix parameters', () => {
    const content =
      '<?xml version="1.0"?>\n<!-- note --><svg width="4in" viewBox="0 0 101.6 60">' +
      '<g transform="translate( 1, 2 )"><ellipse cx="10" cy="10" rx="2" ry="1" ' +
      'transform="matrix( 0.5 0 0 -1 0 20 )" style="fill:rgb(100%, 0%, 50%);"/></g>' +
      first +
      '</svg>';
    const plan = planSvgHoles(readSvgHoles(content), 'Mät');
    expect(plan.page.width).toBeCloseTo(101.6);
    expect(plan.page.height).toBeCloseTo(60);
    expect(plan.item.dots![0].d).toBeCloseTo(2);
    expect(plan.item.dots![0].color).toBe('#ff0080');
    expect(plan.item.dots![1].x - plan.item.dots![0].x).toBeCloseTo(4);
    expect(plan.item.dots![1].y - plan.item.dots![0].y).toBeCloseTo(-2);
    const short = 'width="100mm" height="96" viewBox="0 0 100 100"';
    const withMargins = planSvgHoles(readSvgHoles(sheet(first, short)), '');
    expect(withMargins.page.height).toBeCloseTo(25.4);
    expect(withMargins.item.dots![0].d).toBeCloseTo(2.54 * 0.254);
    expect(() => readSvgHoles(sheet(first, short + ' preserveAspectRatio="xMidYMid slice"'))).toThrow(
      /utanför/
    );
  });

  it('reads physical lengths without a viewBox and allows manual labels without changing holes', () => {
    const source = readSvgHoles(sheet('<circle r="2.65mm" cx="6mm" cy="10mm"/>', 'width="1in" height="1in"'));
    const plan = planSvgHoles(source, 'Handgjord');
    expect(plan.ready).toBe(false);
    expect(plan.page.width).toBe(25.4);
    const labeled = planSvgHoles(source, 'Handgjord', undefined, { [plan.rows[0].key]: 'SS20' });
    expect(labeled.item.dots![0].d).toBeCloseTo(5.3);
    expect(labeled.ready).toBe(true);
    expect(() => planSvgHoles(source, '', undefined, { [plan.rows[0].key]: 'SS88' })).toThrow();
  });

  it('matches the whole material trial series before guessing a stone from its size', () => {
    for (const preset of profile.holePresets!) {
      for (const d of preset.calibrationValuesMm) {
        const source = readSvgHoles(sheet('<circle cx="50" cy="30" r="' + d / 2 + '"/>'));
        const plan = planSvgHoles(source, 'Prov');
        expect(plan.ready).toBe(true);
        expect(plan.rows[0]).toMatchObject({ ss: preset.stoneSize, trial: true });
      }
    }
  });

  it('checks recorded sizes after final physical calibration instead of the initial CSS scale', () => {
    const content = [10, 30]
      .map(
        (x) => '<circle cx="' + x + '" cy="20" r="1.22" data-hole-diameter-mm="2.44" data-stone-size="SS6"/>'
      )
      .join('');
    const field = planSvgHoles(readSvgHoles(sheet(content)), '', { kind: 'field', width: 22.44 });
    expect(field.rows[0]).toMatchObject({ ss: 'SS6', known: true, count: 2 });
    const px = readSvgHoles(sheet(content, 'width="400px" height="240px" viewBox="0 0 100 60"'));
    expect(px.raw.stones[0].declaredSize).toBeUndefined();
    const page = planSvgHoles(px, '', { kind: 'page', width: 100 });
    expect(page.rows).toHaveLength(1);
    expect(page.rows[0]).toMatchObject({ ss: 'SS6', known: true, count: 2 });
    const changed = planSvgHoles(px, '', { kind: 'page', width: 110 });
    expect(changed.rows[0].known).toBe(false);
    expect(changed.ready).toBe(false);
  });

  it.each([
    [7, 'SS20', ''],
    [2, 'SS6', ''],
    [2.8, 'SS10', ''],
    [3.1, 'SS12', 'SS8'],
    [4.7, 'SS20', ''],
    [2.54, 'SS10', 'SS6'],
    [4.0001, 'SS6', ''],
  ] as const)('checks %d mm against the planner limits for %s', (d, ss, suggested) => {
    const circle = '<circle cx="50" cy="30" r="' + d / 2 + '"';
    const source = readSvgHoles(sheet(circle + '/>'));
    const auto = planSvgHoles(source, '');
    expect(auto.rows[0].ss).toBe(suggested);
    expect(auto.ready).toBe(!!suggested);
    expect(auto.rows[0].allowed).not.toContain(ss);
    const manual = planSvgHoles(source, '', undefined, { [auto.rows[0].key]: ss });
    expect(manual.ready).toBe(false);
    const declared = readSvgHoles(
      sheet(circle + ' data-hole-diameter-mm="' + d + '" data-stone-size="' + ss + '"/>')
    );
    expect(planSvgHoles(declared, '').ready).toBe(false);
  });

  it('permits a verified +2 mm upper bound and keeps unidentified source labels pending', () => {
    const source = readSvgHoles(sheet('<circle cx="20" cy="20" r="2" data-stone-unidentified="true"/>'));
    const auto = planSvgHoles(source, '');
    expect(auto.ready).toBe(false);
    expect(planSvgHoles(source, '', undefined, { [auto.rows[0].key]: 'SS6' }).ready).toBe(true);
  });

  it('does not thin, move or merge coincident or tightly spaced holes', () => {
    expect(() => readSvgHoles(sheet(first.repeat(2)))).toThrow(/dubbletter/);
    const conflict = readSvgHoles(sheet(first + '<circle cx="13" cy="10" r="1.27"/>'));
    const p = planSvgHoles(conflict, 'Nära');
    expect(p.item.dots).toHaveLength(2);
    expect(p.conflicts).toEqual(2);
    expect(p.ready).toBe(false);
    expect(() => planSvgHoles(readSvgHoles(sheet('<circle cx="15" cy="15" r="7"/>')), '')).toThrow(/skalan/);
  });

  it('keeps calibrated sizes after the canvas, reopening and verified export', async () => {
    const original = readSvgHoles(
      sheet(
        '<g transform="translate(35,20) rotate(90)" stroke="#13a" fill="none">' +
          [0, 10, 23]
            .map(
              (x) =>
                '<circle cx="' + x + '" cy="0" r="1.295" data-hole-diameter-mm="2.59" data-stone-size="SS6"/>'
            )
            .join('') +
          '</g>'
      )
    );
    const item = planSvgHoles(original, 'Prov.svg').item;
    const placed = await applyIdeas({ ...createProject(), layers: [] }, [item]);
    const reopened = parseProject(JSON.stringify(placed));
    const dots = assemble(reopened).dots;
    expect(dots).toHaveLength(3);
    expect(dotBounds(dots).h).toBeCloseTo(25.59);
    expect(dotBounds(dots).w).toBeCloseTo(2.59);
    const plan = productionPlan(reopened);
    expect(plan.errors).toEqual([]);
    const svg = plan.files.find((f) => f.name.includes('/strass/'))!.data;
    const result = planSvgHoles(readSvgHoles(svg), 'Prov');
    expect(result.item.height).toBeCloseTo(25.59);
    expect(result.item.dots).toHaveLength(3);
    const output = result.item.dots!.sort((a, b) => a.y - b.y);
    for (const [i, y] of [0, 10, 23].entries()) {
      expect(output[i].y - output[0].y).toBeCloseTo(y);
      expect(output[i].d).toBeCloseTo(2.59);
      expect(output[i].ss).toBe('SS6');
      expect(output[i].color).toBe('#1133aa');
    }
    expect(readSvgHoles(calibrationSample('SS10').data).raw.stones).toHaveLength(15);
  });

  it('preserves several diameters of the same SS across save and production, including split colors', async () => {
    const source = readSvgHoles(
      sheet(
        [
          '<circle cx="10" cy="11" r="1.22" fill="#ffeeaa" data-hole-diameter-mm="2.44" data-stone-size="SS6"/>',
          '<circle cx="20" cy="21" r="1.32" fill="#ffeeaa" data-hole-diameter-mm="2.64" data-stone-size="SS6"/>',
          '<circle cx="30" cy="11" r="1.715" fill="#ff5544"/>',
        ].join('')
      )
    );
    const plan = planSvgHoles(source, 'Flerfärg');
    expect(plan.ready).toBe(true);
    const inserted = await applyIdeas({ ...createProject(), layers: [] }, [plan.item]);
    const reopened = parseProject(JSON.stringify(inserted));
    const expected = [2.44, 2.64, 3.43];
    const scene = assemble(reopened);
    expect(scene.dots.map((p) => p.d)).toEqual(expected);
    expect(scene.dots[2].x - scene.dots[0].x).toBeCloseTo(20);
    expect(scene.dots[1].y - scene.dots[2].y).toBeCloseTo(10);
    const exportPlan = productionPlan(reopened);
    expect(exportPlan.errors).toEqual([]);
    const cuts = exportPlan.files.filter((f) => f.name.includes('/strass/')).map((f) => readSvgHoles(f.data));
    expect(cuts).toHaveLength(2);
    const sameSize = cuts.find((s) => s.raw.stones.length === 2)!.raw.stones;
    expect(sameSize.map((p) => p.declaredSize)).toEqual(['SS6', 'SS6']);
    expect(sameSize[1].center.x - sameSize[0].center.x).toBeCloseTo(10);
    expect(sameSize[1].center.y - sameSize[0].center.y).toBeCloseTo(10);
    expect(cuts.flatMap((s) => s.raw.stones.map((p) => p.diameterMm)).sort()).toEqual(expected);
  });

  it.each([
    '<script>alert(1)</script>',
    '<g onload="bad"/>',
    '<image href="https://example.org"/>',
    '<style>circle { transform: scale(2); }</style>',
    '<g style="clip-path:url(#c)"/>',
    '<circle style="transform:rotate(90)" r="2"/>',
    '<path d="M0 0 L1 1"/>',
    '<svg>' + first + '</svg>',
    '<ellipse rx="1.25" ry="1.28" cx="25" cy="25"/>',
    '<g transform="scale(1 1.02)">' + first + '</g>',
    '<g transform="skewX(3)"/>',
    '<g transform="matrix(1,3,5)"/>',
    '<circle cx="30%" cy="2" r="3"/>',
    '<circle r="1" r="2"/>',
    '<g transform="rotate(90,,7)"/>',
    '<circle cx="32" cy="30" r="1" R="2"/>',
    '<circle cx="60" r="1" fill="rgb(0,0,0,0)"/>',
    '<g transform="scale(0)"/>',
    '<g visibility="hidden"/>',
    '<g stroke-dasharray="2 2"/>',
    '<!--unfinished',
    '<g display="none">' + first + '</g>',
    '<circle cx="99" cy="30" r="1.27"/>',
    '</svg><svg>',
    '<g>',
    '<g><title>bad</g></title>',
  ])('rejects unsafe, malformed or ambiguous markup even next to valid holes (%s)', (bad) => {
    expect(() => readSvgHoles(sheet(first + bad))).toThrow();
  });

  it('reports non-hole marks and rejects badly scaled, clipped and excessive input', () => {
    expect(readSvgHoles(sheet(first + '<rect width="3" height="4"/>')).extra).toBe(1);
    expect(() => readSvgHoles(sheet('<rect width="8" height="6"/>'))).toThrow(/cirklar/);
    expect(() => readSvgHoles(sheet(first.repeat(40001)))).toThrow(/40 000/);
    expect(() => readSvgHoles(sheet(first, 'viewBox="bad"'))).toThrow();
    expect(() => readSvgHoles(sheet(first, 'viewbox="0 0 100 60"'))).toThrow();
    expect(() => readSvgHoles(sheet(first, 'height="40mm" width=""'))).toThrow();
    expect(() => readSvgHoles(sheet(first, 'viewBox="0,,0,100,60"'))).toThrow();
    expect(() =>
      readSvgHoles(sheet(first, 'width="100mm" height="5mm" viewBox="0 0 100 10" preserveAspectRatio="none"'))
    ).toThrow();
    expect(() => readSvgHoles('<!DOCTYPE svg>' + sheet())).toThrow();
  });
});
