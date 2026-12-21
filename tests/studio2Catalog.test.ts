import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import {
  getDefaultMaterialProfile,
  getRecommendedHoleDiameter,
} from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import { measureCatalog, type CatalogPoint } from '../studio2/catalogMetrics';
import { makeCatalogRow } from '../studio2/catalogEntry';

const ss6 = getRecommendedHoleDiameter('SS6');
const ss10 = getRecommendedHoleDiameter('SS10');
const gap = getDefaultMaterialProfile().minimumEdgeSpacingMm;
const sample: CatalogPoint[] = [
  [1.01, 2.45, '#aaffcc', 'SS6', 2.02],
  [4.25, 2.45, null, 'SS6', 2.02],
  [17.12, 4.5, '#aaffcc', 'SS10', 3.43],
  [20.67, 4.5, null, 'SS10', 3.43],
];

// The editor runs in one document. Exercise its production JS with generated
// fixtures so the test suite also works on checkouts with no private files.
const catalogCode = ['catalog', 'library4']
  .map((name) => readFileSync('studio2/' + name + '.js', 'utf8'))
  .join('\n;\n');
function runtime() {
  const scope = {
    sizes: { SS6: ss6, SS10: ss10 },
    measureCatalog,
    lib: {},
    names: {},
    catalog: [] as string[],
    privatePack: {},
    panel: 'library',
    cat: '',
    search: '',
    fav: [] as string[],
    favOnly: false,
    doc: {},
    localSVG: [['old', 'Vinge', 'motif', 'Fåglar', 'SS6', 9, 'Pack.zip!/Wings.svg', 'AAAAf///']],
    wearZone: () => ['Bakficka', 0, 0, 180, 180],
    window: { prodStock4: () => ({ SS6: 3, SS10: 2 }) },
    atob,
    document: { addEventListener() {} },
    IntersectionObserver: class {},
    toast() {},
    base: (type: string, name: string, other: object) => ({ type, name, ...other }),
  };
  const editor = runInNewContext(
    catalogCode +
      `
    catalogLoad();catalog.push(...Object.keys(lib))
    ;({registerCatalog,registerOwnDesign,filtered,lib,collectionFilter,catalogCollections,checkFit4,libraryInsert4,catalogPointCache,resetCollections})
  `,
    scope
  );
  return { ...editor, scope };
}
function row(points: CatalogPoint[] = sample) {
  const bytes = Buffer.alloc(points.length * 8);
  points.forEach(([x, y], i) => {
    bytes.writeUIntLE(Math.round(x * 100), 8 * i, 3);
    bytes.writeUIntLE(Math.round(y * 100), 8 * i + 3, 3);
    bytes.writeUInt16LE(i, 8 * i + 6);
  });
  return {
    id: 'test',
    title: 'Vinge',
    category: 'Birds',
    source: 'Pack.zip › Wings.svg',
    count: points.length,
    metrics: measureCatalog(points),
    group: 'copy',
    styles: points.map((p) => p.slice(2)),
    data: bytes.toString('base64'),
  };
}

describe('Studio 2 physical catalog dimensions', () => {
  it('uses the limiting mixed pair, retains original diameters and distinguishes a uniform SS change', () => {
    const m = measureCatalog(sample);
    expect(m.p).toBeCloseTo(3.24);
    expect(m.scale).toBeCloseTo((3.43 + gap + 0.003) / 3.55);
    expect(m.tight).toBe(true);
    expect(m.minW).toBeCloseTo((20.67 - 1.01) * m.scale! + (2.02 + 3.43) / 2);
    expect(m.ow).toBeCloseTo(20.67 - 1.01 + (2.02 + 3.43) / 2);
    expect(m.sizes).toEqual({ SS6: 2, SS10: 2 });
    const app = runtime();
    app.registerCatalog({ version: 1, designs: [row()] });
    const d = app.lib['bundle-old'];
    expect(app.checkFit4(d, 'SS6').minW).toBeCloseTo((m.w * (ss6 + gap + 0.003)) / 3.24 + ss6);
    expect(app.checkFit4(d, 'SS10').minW).toBeGreaterThan(app.checkFit4(d, 'SS6').minW);
    expect(app.checkFit4(d, '').minW).toBeCloseTo(m.minW!);
    expect(app.checkFit4(d, '').inStock).toBe(true);
    expect(app.checkFit4(d, 'SS10').inStock).toBe(false);
  });

  it('checks the sweep against an independent all-pairs calculation', () => {
    for (let n = 2; n < 50; n++) {
      const points: CatalogPoint[] = Array.from({ length: n }, (_, i) => [
        Math.cos(i * 0.231) * 55,
        Math.sin(i * 0.111) * n,
        null,
        'SS6',
        2 + ((i * 17) % 20) / 8,
      ]);
      let scale = 0,
        nearest = Infinity;
      for (let i = 0; i < points.length; i++)
        for (let j = 0; j < i; j++) {
          const a = points[i],
            b = points[j],
            distance = Math.hypot(a[0] - b[0], a[1] - b[1]);
          nearest = Math.min(nearest, distance);
          scale = Math.max(scale, ((a[4] + b[4]) / 2 + gap + 0.003) / distance);
        }
      const result = measureCatalog(points);
      expect(result.p).toBeCloseTo(nearest, 10);
      expect(result.scale).toBeCloseTo(scale, 10);
    }
  });

  it('does not present a finite fit for coincident centres and handles one-point designs', () => {
    expect(measureCatalog([sample[0], sample[0]])).toMatchObject({
      tight: true,
      scale: null,
      minW: null,
      minH: null,
    });
    expect(measureCatalog([sample[0]])).toMatchObject({ tight: false, scale: 1, p: null });
    expect(() => measureCatalog([])).toThrow();
  });
});

describe('Studio 2 library', () => {
  it('reuses curated IDs and keeps the prototype geometry alongside lazy original points', () => {
    const app = runtime();
    const legacy = app.lib['bundle-old'];
    app.registerCatalog({ version: 1, designs: [row()] });
    expect(app.scope.catalog).toEqual(['bundle-old']);
    expect(app.lib['bundle-old'].legacy).toBe(legacy);
    expect(app.catalogPointCache.size).toBe(0);
    expect(app.filtered()).toEqual(['bundle-old']);
    expect(app.catalogPointCache.size).toBe(0);
    expect(app.lib['bundle-old'].pts).toEqual(sample);
  });

  it('serializes every centre and diameter even when the source needs adjustment', () => {
    const app = runtime();
    app.registerCatalog({ version: 1, designs: [row()] });
    const layer = JSON.parse(JSON.stringify(app.libraryInsert4('bundle-old')));
    expect(layer).toMatchObject({ type: 'stroke', catalogId: 'bundle-old', exact4: true });
    const m = measureCatalog(sample);
    expect(layer.pts).toHaveLength(sample.length);
    sample.forEach(([x, y, c, s, d], i) => {
      const p = layer.pts[i];
      expect(p[0] * layer.w + m.cx).toBeCloseTo(x, 10);
      expect(p[1] * layer.h + m.cy).toBeCloseTo(y, 10);
      expect(p.slice(2)).toEqual([c, s, d]);
    });
    app.collectionFilter.testSS = 'SS10';
    const resized = app.libraryInsert4('bundle-old');
    expect(resized.pts.every((p: CatalogPoint) => p[4] === ss10)).toBe(true);
    expect((resized.pts[1][0] - resized.pts[0][0]) * resized.w - ss10).toBeCloseTo(gap + 0.003);
  });

  it('intersects source, quality, bilingual text, favorites, own lists and physical space', () => {
    const app = runtime();
    app.registerCatalog({ version: 1, designs: [row()] });
    app.registerOwnDesign({ id: 'own-1', name: 'Mitt hjärta', pts: [[0, 0, '#ffbbaa', 'SS6', ss6]] });
    app.scope.search = 'heart';
    expect(app.filtered()).toEqual(['own-1']);
    app.scope.search = '';
    app.scope.favOnly = true;
    app.scope.fav = ['bundle-old'];
    app.catalogCollections.set('list-1', { ids: ['bundle-old'] });
    Object.assign(app.collectionFilter, {
      source: 'bundle',
      collection: 'list-1',
      quality: 'adjust',
      size: 'SS10',
    });
    expect(app.filtered()).toEqual(['bundle-old']);
    app.collectionFilter.maxW = '2,50';
    expect(app.filtered()).toEqual([]);
    app.resetCollections();
    app.scope.favOnly = false;
    Object.assign(app.collectionFilter, { quality: 'ready', source: 'own' });
    expect(app.filtered()).toEqual(['own-1']);
  });

  it('keeps a local design usable with no private catalog and refuses partial or unsafe manifests', () => {
    const app = runtime();
    app.registerOwnDesign({ id: 'own-1', name: 'Prov', pts: [[0, 0, '#ffbbaa', 'SS6', ss6]] });
    expect(app.libraryInsert4('own-1').pts).toEqual([[0, 0, '#ffbbaa', 'SS6', ss6]]);
    expect(() =>
      app.registerCatalog({ version: 1, designs: [row(), { ...row(), source: 'x', id: 'bad"key' }] })
    ).toThrow();
    expect(app.lib['bundle-old'].legacy).toBeUndefined();
    expect(() => app.registerCatalog({ version: 1, designs: [{ ...row(), data: '' }] })).toThrow();
  });
});

it('keeps CSS colours from admin upload data, including older named colours', () => {
  const c = ['Orange', 'green', 'purple', 'royalblue', 'hotpink', '#abcded', '#0fb'];
  const row = makeCatalogRow(
    { id: 'upload-colours', title: 'Prov', category: 'Test', source: 'upload', stones: c.length },
    { v: 1, w: 70, h: 10, c, s: c.flatMap((_, i) => [500 + i * 1000, 500, 330, i]) }
  );
  expect(row.styles.map(([hex]) => hex)).toEqual([
    '#ffa500', '#008000', '#800080', '#4169e1', '#ff69b4', '#abcded', '#00ffbb',
  ]);
});
