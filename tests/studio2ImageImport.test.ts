import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { cutBounds4, cutClearance4 } from '../studio2/check';
import * as cutEngine4 from '../studio2/cutEngine';
import { createStudioPlanner } from '../studio2/planner';

const planner = createStudioPlanner();
const code = ['mask', 'art', 'draw4', 'import4']
  .map((file) => readFileSync('studio2/' + file + '.js', 'utf8'))
  .join('\n;\n');

// Binary, axis-aligned fixtures need only nearest-neighbour alpha sampling.
// The production threshold, crop, placements, clearance and SVG writer run unchanged.
function canvas() {
  const c = { width: 0, height: 0, data: new Uint8ClampedArray() };
  const ctx = {
    canvas: c,
    drawImage(src: typeof c, ...args: number[]) {
      if (args.length === 4) {
        c.data = src.data.slice();
        return;
      }
      const [left, top, width, height] = args;
      c.data = new Uint8ClampedArray(c.width * c.height * 4);
      for (let y = 0; y < c.height; y++)
        for (let x = 0; x < c.width; x++) {
          const sx = left + Math.floor(((x + 0.5) * width) / c.width);
          const sy = top + Math.floor(((y + 0.5) * height) / c.height);
          c.data[4 * (y * c.width + x) + 3] = src.data[4 * (sy * src.width + sx) + 3];
        }
    },
    getImageData: () => c,
    putImageData() {},
  };
  return Object.assign(c, { getContext: () => ctx });
}

function rectangle(w: number, h: number, side = 96, ink = 0, alpha = false) {
  const data = new Uint8ClampedArray(side * side * 4).fill(alpha ? 0 : 255);
  for (let y = (side - h) / 2; y < (side + h) / 2; y++)
    for (let x = (side - w) / 2; x < (side + w) / 2; x++) data.set([ink, ink, ink, 255], 4 * (y * side + x));
  return { data, naturalWidth: side, naturalHeight: side };
}

function editor(img = rectangle(60, 60)) {
  let id = 0;
  const uid = () => String(++id);
  const api = runInNewContext(
    'globalThis.window = globalThis;\n' +
      code +
      `
      ;({studioImageMask4, inkWidth4, compareImport4, normalizePaper4, importPlan4, fitImport4, importSourceError4, importAllowed4, points,
        importUpdate4, applyImport4, mount: (state, controls) => {
          Object.assign(globalThis, controls);
          imported4 = state;
          importUpdate4();
        }
      })`,
    {
      cutEngine4,
      cutClearance4,
      gap20: planner.gap,
      sizes: { SS10: 3.43, SS6: 2.54 },
      lib: {},
      doc: {},
      brush: {},
      document: { createElement: canvas },
      maskImages: { image: img },
      isStoneText: () => false,
      stoneColor: () => '#fedcba',
      uid,
      base: (type: string, name: string, options: object) => ({
        type,
        name,
        id: uid(),
        x: 0,
        y: 0,
        a: 0,
        gap: 0.88,
        ...options,
      }),
    }
  );
  const source = api.studioImageMask4(img);
  const make = (gap = 0.88, w = 110, kind = 'hex') =>
    api.importPlan4({ id: 'image', name: 'Test' }, { w, h: w * source.ratio, ss: 'SS10', kind }, gap);
  return { ...api, source, make };
}

describe('Studio image conversion', () => {
  it.each([
    [60, 20, 96],
    [20, 60, 96],
    [60, 60, 96],
    [60, 20, 128],
    [20, 60, 128],
  ])('uses the %i × %i foreground in a square of side %i through re-open and SVG readback', (w, h, side) => {
    const img = rectangle(w, h, side);
    const api = editor(img);
    expect(api.source.crop).toEqual([(side - w) / 2, (side - h) / 2, w, h]);
    expect(api.studioImageMask4(img)).toBe(api.source);
    const { o, ps } = api.make();
    expect(o.h).toBeCloseTo((110 * h) / w);
    const restored = editor({ ...img }).points(JSON.parse(JSON.stringify(o)));
    expect(restored).toEqual(ps);
    const plan = planner.prepare([o], restored, planner.defaults({ prod4: { height: 590 } }), false, {});
    expect(plan.errors).toEqual([]);
    const svg = planner.createPage(plan, plan.pages[0], 0);
    const seen: unknown[] = [];
    planner.checkPage(plan, svg, 0, seen);
    planner.checkAll(plan, seen);
    const box = cutBounds4(seen);
    expect(Math.abs(box.w - 110)).toBeLessThan(3.43 + o.gap);
    expect(Math.abs(box.h - (110 * h) / w)).toBeLessThan(3.43 + o.gap);
  });

  it('does not turn a single fully transparent corner into an entire cut sheet', () => {
    const img = rectangle(0, 0, 96);
    img.data.fill(0, 0, 4);
    const api = editor(img);
    expect(api.source.issue).toBe('empty');
    expect(api.importSourceError4(api.source.issue, true)).toBeTruthy();
  });

  it.each([1, 40])('keeps printed artwork when only a %i px corner is transparent', (side) => {
    const img = rectangle(600, 200, 768);
    for (let i = 0; i < side; i++) img.data.fill(0, i * 768 * 4, (i * 768 + side) * 4);
    const api = editor();
    expect(api.normalizePaper4(img.data, 768, 768)).toBe(true);
    expect(api.studioImageMask4(img)).toMatchObject({ crop: [84, 284, 600, 200], issue: null });
    expect(editor(img).make().o.h).toBeCloseTo(110 / 3);
    const transparent = rectangle(60, 20, 96, 255, true);
    expect(api.normalizePaper4(transparent.data, 96, 96)).toBe(false);
    expect(api.studioImageMask4(transparent).ratio).toBeCloseTo(1 / 3);
  });

  it('distinguishes an empty alpha plane, white or faint content, and white ink on transparency', () => {
    const api = editor();
    for (const [img, issue] of [
      [rectangle(0, 0, 96, 0, true), 'empty'],
      [rectangle(0, 0), 'flat'],
      [rectangle(60, 20, 96, 254), 'flat'],
      [rectangle(60, 20, 96, 245), 'faint'],
    ] as const) {
      const src = api.studioImageMask4(img);
      expect(src.issue).toBe(issue);
      expect(api.importSourceError4(src.issue, false)).toBeTruthy();
      expect(Boolean(api.importSourceError4(src.issue, true))).toBe(issue === 'empty');
    }
    expect(api.studioImageMask4(rectangle(60, 20, 96, 255, true))).toMatchObject({
      ratio: 1 / 3,
      issue: null,
    });
    // Older projects retain the original mask, including deliberately solid rectangles.
    expect(editor(rectangle(0, 0)).make().ps).toHaveLength(711);
  });

  it('compares actual plans at the same size and favours a feasible stone count without changing the selection', () => {
    const api = editor(rectangle(60, 30));
    const original = api.make(0.88, 140);
    const settings = { w: 140, h: 70, ss: 'SS10', kind: 'hex' };
    const asset = { id: 'image', name: 'Test', inkWidth: api.inkWidth4(api.source), budget: 200 };
    const choices = api.compareImport4(asset, settings, 0.88, original);
    expect(choices.hex).toBe(original);
    expect(choices.outline.o).toMatchObject({ w: 140, h: 70, ss: 'SS10', fill: 'outline' });
    expect(choices.outline.ps).toHaveLength(api.make(0.88, 140, 'outline').ps.length);
    expect(choices.hex.ps.length).toBeGreaterThan(asset.budget);
    expect(choices.outline.ps.length).toBeLessThan(asset.budget);
    expect(choices.best).toBe('outline');
    expect(choices.kind).toBe('hex');
    expect(api.compareImport4({ ...asset, budget: 2000 }, settings, 0.88, original).best).toBe('hex');
    expect(api.compareImport4({ ...asset, budget: 2000, inkWidth: 0.01 }, settings, 0.88, original).best).toBe('outline');
    const thin = editor(rectangle(60, 2));
    expect(thin.inkWidth4(thin.source)).toBeLessThan(asset.inkWidth);
    expect(api.compareImport4({ ...asset, budget: 2000, lineArt: true }, settings, 0.88, original).best).toBe('outline');
  });

  it('does not approve overlapping SVG circles even when a stone count overrun was accepted', () => {
    const { importPlan4, importAllowed4 } = editor();
    const plan = (dx: number) => importPlan4(
      { name: 'Dots', svg: { holes: [[0, 0, '#ffffff', 0.0254], [dx, 0, '#ffffff', 0.0254]] } },
      { w: 100, h: 50, kind: 'holes', ss: 'SS6', match: false },
      0.88
    );
    expect(plan(0.01).error).toMatch(/för tätt/);
    expect(importAllowed4(plan(0.01), 1, true)).toBe(false);
    expect(importAllowed4(plan(0.1), 1, true)).toBe(true);
  });

  it('requires explicit approval strictly above the limit, and rejects an empty proposal even with approval', () => {
    const { importAllowed4 } = editor();
    const plan = (count: number) => ({ ps: Array(count) });
    expect(importAllowed4(plan(300), 300, false)).toBe(true);
    expect(importAllowed4(plan(301), 300, false)).toBe(false);
    expect(importAllowed4(plan(301), 300, true)).toBe(true);
    expect(importAllowed4(plan(0), 300, true)).toBe(false);
    expect(importAllowed4(plan(301), undefined, false)).toBe(true);
  });

  it('keeps approval when sliding the comparison, revokes it on edits and saves the approved count', () => {
    const api = editor();
    const nodes = new Map<string, { id: string; value?: string; checked?: boolean; disabled?: boolean }>();
    function $(key: string) {
      if (!nodes.has(key)) nodes.set(key, { id: key.slice(1) });
      return nodes.get(key)!;
    }
    const inserted: object[] = [];
    const approve = $('#imApprove4'),
      apply = $('#imApply4'),
      width = $('#imWidth4');
    $('#imSS4').value = 'SS10';
    $('#imKind4').value = 'hex';
    width.value = '110';
    api.mount(
      { id: 'image', mask: api.source, sheet: planner.defaults({}), budget: 300 },
      {
        $,
        measureUnit: 'mm',
        inMM4: Number,
        unitValue4: String,
        decimal4: String,
        lengthLabel: String,
        cutBounds4,
        insert: (o: object) => inserted.push(o),
        drawImport4() {},
        render() {},
        fitAll() {},
        paint() {},
      }
    );
    expect(apply.disabled).toBe(true);
    api.applyImport4();
    expect(inserted).toHaveLength(0);
    approve.checked = true;
    api.importUpdate4({ target: approve });
    api.importUpdate4({ target: $('#imSlide4') });
    expect(apply.disabled).toBe(false);
    // A late mode change without an input event cannot apply a stale, approved preview.
    $('#imKind4').value = 'outline';
    api.applyImport4();
    expect(inserted).toHaveLength(0);
    expect(approve.checked).toBe(false);
    expect(apply.disabled).toBe(false);
    $('#imKind4').value = 'hex';
    width.value = '170';
    api.importUpdate4({ target: width });
    expect(approve.checked).toBe(false);
    expect(apply.disabled).toBe(true);
    approve.checked = true;
    api.importUpdate4({ target: approve });
    api.applyImport4();
    expect(inserted[0]).toMatchObject({ importBudget4: { limit: 300, count: 1733, approvedOverrun: true } });
    expect(editor().points(JSON.parse(JSON.stringify(inserted[0])))).toHaveLength(1733);
  });

  it.each(['hex', 'solid', 'layers4', 'outline', 'double'])(
    'fits %s to the limit without resizing or losing layers',
    (kind) => {
      const api = editor();
      const make = (gap: number) => api.make(gap, 170, kind);
      const original = make(0.88);
      const limit = kind === 'hex' ? 450 : 100;
      expect(original.ps.length).toBeGreaterThan(limit);
      const fit = api.fitImport4(original, limit, make);
      expect(fit.ps.length).toBeGreaterThan(0);
      expect(fit.ps.length).toBeLessThanOrEqual(limit);
      expect(fit.o).toMatchObject({ w: 170, h: 170, ss: 'SS10' });
      expect(fit.o.gap).toBeGreaterThan(0.88);
      expect(!!fit.extra).toBe(kind === 'layers4');
      expect(cutClearance4(fit.ps, planner.gap).conflicts).toBe(0);
      const reopen = editor();
      const layers = JSON.parse(JSON.stringify([fit.o, fit.extra].filter(Boolean)));
      expect(layers.flatMap(reopen.points)).toEqual(fit.ps);
    }
  );
});
