// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getStoneSizeProfile } from '../src/lib/rhinestone-engine/profiles/stoneSizes';
import * as wardrobe from '../studio2/wardrobe';
import { sleeveOffset } from '../studio2/fabricZones';
import { createStudioPlanner } from '../studio2/planner';

const read = (file: string) => readFileSync('studio2/' + file + '.js', 'utf8');
const app = read('app');
const fitting = read('fitting');
const art = read('art');
const projects = read('projects4');
const code = [
  projects.slice(projects.indexOf('function both4('), projects.indexOf('function payload4(')),
  read('canvasGeometry'), read('wear'), read('photo5'),
  art.slice(art.indexOf('function points(o)'), art.indexOf('function dotText(o)')),
  app.slice(app.indexOf('const options ='), app.indexOf('function drawer()')),
  'let fittingSession;',
  fitting.slice(fitting.indexOf('function openFitting')).replace('await import(src)', 'runtime'),
  '({openFitting,wearModel,wearZone,wearCalc,wearFreeFace,wearSilhouette,wearRestore,encodeGarmentPhoto,points,photoIssues:window.photoIssues5})',
].join('\n');
type Mark = { x: number; y: number; d: number; holeD: number; outside: boolean; color: string; zone: string };
type Section = { side: number; stones: Mark[] };
type Fixture = { width?: number; height?: number; sections: Section[] };
type Layer = { name?:string; x: number; y: number; zone?: string; color?: string; hidden?: boolean; selected?: boolean; d?: number };
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const el = (selector: string) => document.querySelector<HTMLInputElement>(selector)!;
const report = () => el('#frReport').textContent;
const click = async (action: string) => {
  el(action.startsWith('#') ? action : '[data-fit="' + action + '"]').click();
  await tick();
};
const select = async (id: string, value: string) => {
  const input = el('#fr' + id);
  input.value = value;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await tick();
};

function setup() {
  const dialog = document.createElement('dialog');
  document.body.replaceChildren(dialog);
  const draw = vi.fn(), download = vi.fn();
  const assets = {};
  const misses: number[][] = [[], []];
  let model: Fixture;
  const context = {
    wardrobe, document, window: {}, AbortController, devicePixelRatio: 1, assetMap: assets,
    decode: async () => ({ width: 100, height: 100 }),
    $: el, $$: (selector: string) => document.querySelectorAll(selector), $dialog: dialog,
    dialog: (_: string, html: string) => {
      dialog.innerHTML = html;
      dialog.open = true;
      const area = el('#frArea');
      Object.defineProperties(area, { clientWidth: { value: 700 }, clientHeight: { value: 500 } });
      area.getBoundingClientRect = () => new DOMRect(0, 0, 700, 500);
      area.setPointerCapture = vi.fn();
    },
    I: () => '', fmt: String, e: String, privateFaces20: Promise.resolve(), wearAssets: {},
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: (fn: FrameRequestCallback) => { queueMicrotask(() => fn(0)); return 1; },
    cancelAnimationFrame: vi.fn(), download,
    doc: { objects: [] as Layer[] },
    current: () => context.doc.objects.filter((o) => o.selected),
    visible: () => context.doc.objects.filter((o) => !o.hidden),
    geometry: (o: Layer) => [[0, 0, o.color, 'SS10', o.d]],
    world: (o: Layer) => [o.x, o.y], stoneColor: (o: Layer) => o.color,
    hole20: () => ({ d: 3.43 }),
    mapped20: (p: Mark) => p.color, sleeveOffset, studioRoot: '', cutEngine4: { getStoneSizeProfile },
    runtime: {
      fittingScene: async (_: unknown, source: Fixture) => {
        model = source;
        return { draw, missed: misses[0].length, misses, dispose: vi.fn() };
      },
    },
    fittingPhoto: async (target: { side: string }, _: unknown, stones: Mark[]) => {
      model = { sections: [{ stones, side: target.side === 'front' ? 1 : -1 }] };
      return (_: unknown, settings: object) => { draw({ ...settings }); return 0; };
    },
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    createLinearGradient: () => ({ addColorStop: vi.fn() }), fillRect: vi.fn(), drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((fn) => fn(new Blob()));
  const api = runInNewContext(code, context);
  const tee = { ...api.wearModel('tee'), garmentSize: 'XXL', dx: 0, dy: 0 };
  tee.dy = api.wearZone(tee)[2];
  return {
    api, tee, assets, misses, draw, download, context,
    async open(doc: { objects: Layer[] }) {
      context.doc = doc;
      api.openFitting();
      await tick();
      expect(el('[data-fit="save"]').disabled).toBe(false);
    },
    get scene() { return model; },
    get stones() { return model.sections[0].stones; },
  };
}
afterEach(() => {
  const dialog = document.querySelector('dialog');
  if (dialog) {
    dialog.open = false;
    dialog.dispatchEvent(new Event('close'));
  }
  vi.restoreAllMocks();
});
const measured = (size: number) => ({ x: 0, y: 0, w: size, h: size, margin: 4 });
const cross = Array.from({ length: 65 }, (_, i) => {
  const n = i < 33 ? i - 16 : i - 49 + (i >= 49 ? 1 : 0);
  return { x: i < 33 ? n * 5 : 0, y: i < 33 ? 0 : n * 5, color: '#ff00aa', selected: i === 0 };
});

describe('Foto & 3D snapshots', () => {
  it('opens each model in a real zone and preserves absolute mm across full-garment reframing', () => {
    const { api } = setup();
    for (const id of Object.keys(wardrobe.models)) {
      const current = api.wearModel(id);
      expect(Object.hasOwn(api.wearCalc(current).zones, current.zone), id).toBe(true);
      const [, dx, dy] = api.wearZone(current);
      const draft = { ...current, dx, dy, objects: [
        { x: 15, y: 32, locked: true }, { x: -5, y: 1.5, hidden: true },
      ] };
      api.wearFreeFace(draft);
      const shape = api.wearSilhouette(draft);
      expect(draft).toMatchObject({ zone: 'free', w: shape.w, h: shape.h, dx: shape.x, dy: shape.y });
      expect(draft.dx + draft.objects[0].x).toBeCloseTo(dx + 15);
      expect(draft.dy + draft.objects[1].y).toBeCloseTo(dy + 1.5);
      const result = structuredClone(draft);
      api.wearFreeFace(draft);
      expect(draft).toEqual(result);
    }
  });

  it('flags the same 24 holes before draping and at an equivalent temporary placement', async () => {
    const f = setup();
    await f.open({ ...f.tee, objects: cross, measure4: { 'tee-front-mid': measured(120) } });
    for (const mode of ['photo', 'space']) {
      await click(mode);
      for (const placement of ['original', 'mid']) {
        await select('Zone', placement);
        expect(report()).toContain('24 utanför den fria ytan');
        expect(f.stones.filter((p) => p.outside)).toHaveLength(24);
        expect(el('#frIssues').hidden).toBe(false);
        expect(el('#frDimensions').textContent).toContain('2,8 / 3,43');
      }
    }
  });

  it('identifies identical layer names by project number in accessible warnings', async () => {
    const f = setup();
    const objects = [-38,38].map(x => ({name:'Fjäril',x,y:0}));
    await f.open({ ...f.tee, objects, measure4: { 'tee-front-mid': measured(60) } });
    expect(el('#frIssues').textContent).toContain('Fjäril · Lager 1');
    expect(el('#frIssues').textContent).toContain('Fjäril · Lager 2');
  });

  it('checks individual layer zones and reverse margins, before sleeve projection', async () => {
    const f = setup();
    const [, x, y] = f.api.wearCalc(f.tee).zones.armL;
    const objects = [
      { x: -38, y: 0 }, { x: 38, y: 0 }, { x, y: y - f.tee.dy, zone: 'armL' }, { x: 50, y: 0, hidden: true },
    ];
    f.misses[1].push(0);
    await f.open({ ...f.tee, objects, measure4: {
      'tee-front-mid': measured(60), 'tee-front-armL': measured(30), 'tee-back-mid': measured(80),
    }, otherSide: { zone: 'mid', dx: 0, dy: f.tee.dy, objects: [{ x: 34.5, y: 0 }] } });
    expect(f.stones.map((p) => p.outside)).toEqual([true, true, false]);
    await click('space');
    expect(f.stones.map((p) => p.outside)).toEqual([true, true, false]);
    expect(f.stones[2].x).not.toBe(x);
    expect(report()).toContain('2 utanför den fria ytan');
    expect(report()).toContain('Baksida · 1 utanför den fria ytan');
    expect(report()).toContain('Baksida · 1 utan träff på rätt plaggdel');
    expect(el('#frScreen canvas').getAttribute('aria-label')).toContain('Bröst, Ärm · vänster');
    await click('back');
    expect(f.stones[0].outside).toBe(true);
  });

  it('matches photo preflight at the seam including calibrated and imported hole diameters', async () => {
    const f = setup();
    const photoMap5 = { photo: 'p', face: 'front', uw: 100, uh: 100, ref: 50, line: [[25,10],[75,10]], w: 80, h: 80,
      poly: [[10,10],[90,10],[90,90],[10,90]], margin: 4, confirmed: true };
    for (const [d, x, outside] of [[3.43, 34.5, true], [3.43, 34.284, false], [3.43, 34.286, true],
      [3.55, 34.24, true], [4.1, 34, true], [3.05, 34.4, false]] as const) {
      await f.open({ ...f.tee, photoMap5, photo: 'p', dy: 50, photoW: 100, photoRatio: 1, objects: [{ x, y: 0, d }] });
      expect(f.stones[0]).toMatchObject({ d: 2.8, holeD: d, outside });
      expect(f.api.photoIssues().length > 0).toBe(outside);
      expect(report().includes('utanför')).toBe(outside);
    }
  });

  it('uses the same measured and fixed diameters as the serialized production circles', async () => {
    const f = setup();
    const planner = createStudioPlanner(() => new Map([['SS10', 3.55]]));
    f.context.hole20 = () => ({ d: 3.55 });
    const objects = [
      { id: 'a', x: -34.1, y: 0, zone: 'mid', color: '#563a79' },
      { id: 'b', x: 34.1, y: 0, zone: 'mid', color: '#563a79', d: 4.1 },
    ];
    await f.open({ ...f.tee, objects, measure4: { 'tee-front-mid': measured(80) } });
    expect(f.stones.map((p) => p.outside)).toEqual([false, true]);
    expect(f.stones.map((p) => p.d)).toEqual([2.8, 2.8]);
    const plan = planner.prepare(objects, objects.flatMap(f.api.points), planner.defaults({}), false, {});
    expect(plan.errors).toEqual([]);
    const svg = planner.createPage(plan, plan.pages[0], 0);
    const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const diameters = Array.from(parsed.querySelectorAll('circle'), (c) => 2 * Number(c.getAttribute('r')));
    expect(diameters).toEqual(f.stones.map((p) => p.holeD));
  });

  it('keeps the selected face and size across models, clears stale selections and saves the displayed pose', async () => {
    const f = setup();
    const doc = { ...f.tee, objects: cross, otherSide: { zone: 'mid', dx: 0, dy: f.tee.dy,
      objects: Array.from({ length: 96 }, (_, i) => ({ x: i - 48, y: 0, color: '#0000ff' })) } };
    const before = structuredClone(doc);
    await f.open(doc);
    expect(f.stones).toHaveLength(65);
    await click('#frSelection');
    expect(f.stones).toHaveLength(1);
    await click('back');
    expect(el('#frSelection').disabled).toBe(true);
    expect(el('#frSelection').checked).toBe(false);
    await select('Model', 'hoodie');
    for (const mode of ['photo', 'space']) {
      await click(mode);
      expect(f.stones).toHaveLength(96);
      expect(f.stones.every((p) => p.color === '#0000ff')).toBe(true);
      expect(el('#frScreen canvas').getAttribute('aria-label')).toContain('XXL · Baksida');
      await click('save');
      expect(f.download).toHaveBeenLastCalledWith(expect.any(Blob), 'image/png', expect.any(String));
      expect(f.draw.mock.calls.some(([s]) => s.hideWarnings && s.side === 'back')).toBe(true);
    }
    expect(f.scene.width).toBeCloseTo(1303.8);
    expect(f.scene.height).toBeCloseTo(873.288);
    expect(f.scene.sections[1].stones).toHaveLength(65);
    await click('front');
    expect(f.stones).toHaveLength(65);
    expect(doc).toEqual(before);
  });

  it('leaves either empty face empty until explicitly borrowing artwork', async () => {
    const f = setup();
    await f.open({ ...f.tee, objects: cross });
    await click('back');
    expect(f.stones).toHaveLength(0);
    await click('#frBorrow');
    expect(f.stones).toHaveLength(65);
    expect(report()).toContain('Lånat från framsidan');
    await f.open({ ...f.tee, objects: [], otherSide: { zone: 'mid', dx: 0, dy: f.tee.dy, objects: cross } });
    expect(f.stones).toHaveLength(0);
    await click('#frBorrow');
    expect(report()).toContain('Lånat från baksidan');
    expect(f.stones).toHaveLength(65);
  });

  it('exposes keyboard tilt, screen-relative pan, pointer drag and reset', async () => {
    const f = setup();
    await f.open({ ...f.tee, objects: cross });
    await click('space');
    const canvas = el('#frScreen canvas');
    expect(canvas.tabIndex).toBe(0);
    expect(canvas.getAttribute('aria-describedby')).toContain('frReport');
    const key = (key: string, shiftKey = false) => canvas.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, shiftKey }));
    key('ArrowDown');
    key('ArrowRight', true);
    await tick();
    expect(el('[data-fr="pitch"]').value).toBe('5');
    expect(el('[data-fr="pitch"]').getAttribute('aria-valuetext')).toBe('5 grader');
    expect(el('#fr-pitch').getAttribute('aria-hidden')).toBe('true');
    expect(el('[data-fr="zoom"]').getAttribute('aria-valuetext')).toBe('100 procent');
    expect(f.draw.mock.calls.at(-1)?.[0].panX).toBeCloseTo(32 / 700);
    await click('reset');
    for (const [name, x] of [['pointerdown', 5], ['pointermove', 105]] as const)
      canvas.dispatchEvent(new PointerEvent(name, { bubbles: true, pointerId: 1, isPrimary: true, shiftKey: true, clientX: x }));
    await tick();
    expect(f.draw.mock.calls.at(-1)?.[0]).toMatchObject({ panX: 100 / 700, pitch: 0 });
  });

  it('retains alpha in private photo assets, while still reading older opaque JPEGs', async () => {
    const f = setup();
    for (const alpha of [0, 139, 255]) {
      const canvas = {
        width: 1, height: 1,
        getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray([40, 30, 20, alpha]) }) }),
        toDataURL: (type: string) => 'data:' + type + ';base64,QUJD',
      };
      const src = f.api.encodeGarmentPhoto(canvas, 0.88);
      expect(src).toContain(alpha === 255 ? 'jpeg' : 'png');
      await f.api.wearRestore({ ...f.tee, photo: 'p', photoW: 100 }, { p: src });
      expect(f.assets).toEqual({ p: src });
    }
  });
});
