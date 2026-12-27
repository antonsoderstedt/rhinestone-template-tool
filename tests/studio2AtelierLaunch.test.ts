// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import * as atelierModel from '../studio2/atelierRecipes';
import { buildMotif } from '../studio2/atelierBuilder';
import { createStudioPlanner } from '../studio2/planner';
import { exportPieces, parsePieces } from '../studio2/atelierTransfer';

const app = readFileSync('studio2/app.js', 'utf8');
const runtime = [
  app.slice(0, app.indexOf('window.maskImages')),
  app.slice(app.indexOf('const options ='), app.indexOf('function drawer()')),
  readFileSync('studio2/atelier.js', 'utf8'),
  app.slice(app.indexOf('async function boot()')),
  '({ boot })',
].join('\n;\n');
const el = (s: string) => document.querySelector<HTMLInputElement>(s)!;
const at = (key: string) => el('[data-at="' + key + '"]');
function type(s: string, value: string) {
  const node = el(s);
  node.value = value;
  node.dispatchEvent(new Event('input', { bubbles: true }));
}

const original = 'data:image/png;base64,b3JpZ2luYWw=';
const generated = 'data:image/png;base64,dmFyaWFudA==';
const loadImage = vi.fn();
const fetchMock = vi.fn(async (url: string) => ({
  ok: true,
  json: async () => (url.endsWith('/image') ? { image: generated } : { text: true, image: true }),
  blob: async () => new Blob([url]),
}));
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    translate() {},
    beginPath() {},
    arc() {},
    fill() {},
    fillRect() {},
    drawImage() {},
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(original);
});
afterEach(() => {
  vi.restoreAllMocks();
});

async function chooseReference() {
  const input = el('#atFile');
  Object.defineProperty(input, 'files', { value: [new File(['source'], 'test.png', { type: 'image/png' })] });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await flush();
}

// Run the actual launch, tab and button handlers in one editor lifetime.
// Model status, painting and the project store stay local to the fixture.
async function editor(search: string, remote = false, ratio = 1) {
  document.body.innerHTML = '<dialog id="dialog"></dialog>';
  const dialog = document.querySelector('dialog')!;
  const location = { search, hostname: remote ? 'example.test' : 'localhost', port: '3031' };
  const win = Object.assign(new EventTarget(), {
    parent: { location },
    studioImageMask4: (source: string) => ({ ratio: source === generated ? 1 : ratio }),
  });
  const noop = () => {};
  const stoneFonts = { 'studio-block': { g: {}, name: 'Block' } };
  const api = runInNewContext(runtime, {
    window: win,
    document,
    URLSearchParams,
    AbortController,
    icons: {},
    atelierModel,
    buildAtelierMotif: buildMotif,
    stoneFonts,
    stoneOrder: ['studio-bold', 'studio-block', 'studio-mix'],
    refreshFaces20: noop,
    stage: document.body,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    loadPrivateCatalog: noop,
    recoverProject4: noop,
    readMeasurements20: noop,
    seamOpen4: () => false,
    small: () => false,
    render: noop,
    fitAll: noop,
    paint: noop,
    sel: [],
    head4: { rev: 1 },
    hist: [],
    privateFaces20: null,
    dialog: (_: string, html: string, cls: string) => {
      dialog.open = true;
      dialog.className = cls;
      dialog.innerHTML = html;
    },
    fetch: fetchMock,
    loadImage,
    File,
    doc: {},
    createStudioPlanner,
    decode: async (source: string) => source,
    crypto,
    performance,
    setInterval,
    clearInterval,
    Image: class {
      width = 64;
      height = 64;
      async decode() {}
    },
    URL: { createObjectURL: () => 'blob:local', revokeObjectURL: noop },
    atelierCollection: async () => [],
    hole20: () => ({ d: 2.54 }),
    gap20: 0.508,
    decimal4: String,
    round: Math.round,
    sizes: { SS6: 2 },
    base: () => ({}),
    stoneWord: () => ({
      ps: [
        [0, 0],
        [4, 0],
      ],
      w: 6,
      h: 2,
      missing: [],
    }),
    cutClearance4: () => ({ minGap: 1.46, conflicts: 0 }),
    points: () => [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
    ],
    cutBounds4: () => ({ x: 0, y: 0, w: 6, h: 2 }),
  });
  await api.boot();
  await flush();
  return (mode: string) => {
    location.search = '?tool=atelier&mode=' + mode;
    win.dispatchEvent(new Event('studio-atelier-route'));
  };
}

describe('Studio 2 atelier launch', () => {
  it.each(['text', 'image', 'form'])('opens the requested %s panel on first load', async (mode) => {
    await editor('?tool=atelier&mode=' + mode);
    expect(el('#atBody').dataset.tab).toBe(mode);
    expect(at('tab-' + mode).getAttribute('aria-pressed')).toBe('true');
  });
  it('switches in place, keeps both drafts and renders one persistent generation action', async () => {
    const route = await editor('?tool=atelier');
    route('image');
    expect(el('#atBody').dataset.tab).toBe('image');
    type('#atArtIdea', 'A blue bow');
    expect(document.querySelectorAll('[data-at="generate"]')).toHaveLength(1);
    expect(el('#atActions').contains(at('generate'))).toBe(true);
    expect(at('generate').disabled).toBe(false);
    route('text');
    type('#atWord', 'Min text');
    route('image');
    expect(el('#atArtIdea').value).toBe('A blue bow');
    route('text');
    expect(el('#atWord').value).toBe('Min text');
  });
  it('carries the active mode into the local link without forwarding user input', async () => {
    await editor('?tool=atelier&mode=image', true);
    type('#atArtIdea', 'Privat bild');
    expect(el('#atMachine a').getAttribute('href')).toBe(
      'http://localhost:3031/rhinestone?tool=atelier&mode=image',
    );
    at('tab-text').click();
    expect(el('#atMachine a').getAttribute('href')).toContain('&mode=text');
  });
  it('makes the placeholder an explicit example and lets the user request a free image', async () => {
    await editor('?tool=atelier&mode=text');
    expect(el('#atWord').placeholder).toBe('Skriv ditt ord här…');
    expect(at('word-add').disabled).toBe(true);
    expect(at('word-habibi').textContent).toBe('Prova Habibi');
    at('word-image').click();
    expect(el('#atBody').dataset.tab).toBe('image');
    at('tab-text').click();
    at('word-habibi').click();
    expect(el('#atWord').value).toBe('Habibi');
    expect(at('word-add').disabled).toBe(false);
    expect(el('#atWordStart').hidden).toBe(true);
    at('tab-form').click();
    at('form-image').click();
    expect(el('#atBody').dataset.tab).toBe('image');
    at('tab-text').click();
    expect(el('#atWord').value).toBe('Habibi');
  });
  it('keeps the original and the previous description, offers offline conversion in the fixed footer', async () => {
    await editor('?tool=atelier&mode=image', true);
    type('#atArtIdea', 'A butterfly in black outline');
    await chooseReference();
    const originalAction = at('convert-ref');
    expect(el('#atActions').contains(originalAction)).toBe(true);
    expect(originalAction.textContent).toBe('Skapa strassmall av originalet');
    expect(originalAction.classList.contains('primary')).toBe(true);
    expect(originalAction.disabled).toBe(false);
    expect(at('generate').disabled).toBe(true);
    expect(el('#atArtIdea').value).toBe('A butterfly in black outline');
    expect(el('#atStatus').textContent).toContain('utan AI');
    originalAction.click();
    await flush();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([original]);
    expect(loadImage).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Ateljé · Referens.png' }),
      expect.objectContaining({ outline: false }),
    );
  });
  it('keeps the two conversion sources distinct after generating a new variant', async () => {
    await editor('?tool=atelier&mode=image', false, 2);
    await chooseReference();
    type('#atArtIdea', 'A rose');
    at('generate').click();
    await flush();
    expect(el('#atActions').contains(at('convert'))).toBe(true);
    expect(el('#atActions').contains(at('convert-ref'))).toBe(true);
    expect(el('#atActions').contains(at('generate'))).toBe(true);
    expect(at('generate').textContent).toBe('Skapa ny AI-bild');
    at('convert').click();
    await flush();
    expect(fetchMock.mock.lastCall?.[0]).toBe(generated);
    expect(loadImage.mock.lastCall?.[1].width).toBe(280);
    expect(el('#atRefHelp').textContent).toContain('140 × 280 mm');
    at('convert-ref').click();
    await flush();
    expect(fetchMock.mock.lastCall?.[0]).toBe(original);
    expect(loadImage.mock.lastCall?.[1].width).toBe(140);
  });
  it('does not replace a project recovery or another dialog on in-place routing', async () => {
    const route = await editor('?project=existing&tool=atelier&mode=image');
    expect(el('#atBody')).toBeNull();
    const dialog = document.querySelector('dialog')!;
    dialog.open = true;
    dialog.className = 'recovery';
    route('text');
    expect(el('#atBody')).toBeNull();
    dialog.open = false;
    route('text');
    expect(el('#atBody').dataset.tab).toBe('text');
  });
  it('fits the first portrait on the padded mat and estimates additional sheets for more detail', async () => {
    await editor('?tool=atelier&mode=image', false, 2);
    await chooseReference();
    expect(el('[data-option=width]').value).toBe('140');
    expect(+el('[data-option=budget]').value).toBeGreaterThan(4500);
    expect(el('#atSheetEstimate').textContent).toContain('140 × 280 mm · ca 1 ark');
    at('detail-image').click();
    expect(el('[data-option=width]').value).toBe('210');
    expect(el('#atSheetEstimate').textContent).toContain('210 × 420 mm · ca 2 ark');
    at('fit-image').click();
    expect(el('[data-option=width]').value).toBe('140');
    expect(at('fit-image').getAttribute('aria-pressed')).toBe('true');
  });
  it('keeps explicit form-sized values in an image prompt and manual overrides across presets', async () => {
    await editor('?tool=atelier&mode=image', false, 2);
    type('#atArtIdea', 'En ros, 110 mm, max 300');
    await chooseReference();
    expect(el('[data-option=width]').value).toBe('110');
    expect(el('[data-option=budget]').value).toBe('300');
    at('detail-image').click();
    expect(el('[data-option=budget]').value).toBe('300');
    type('[data-option=width]', '186');
    type('[data-option=budget]', '8000');
    await chooseReference();
    expect(el('[data-option=width]').value).toBe('186');
    expect(el('[data-option=budget]').value).toBe('8000');
    at('convert-ref').click();
    await flush();
    expect(loadImage).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ width: 186, budget: 8000 }),
    );
  });
  it('keeps a new reference usable even if a previous prompt has invalid image dimensions', async () => {
    await editor('?tool=atelier&mode=image', false, 2);
    type('#atArtIdea', 'Old butterfly, 2200 mm');
    await chooseReference();
    expect(at('convert-ref').disabled).toBe(false);
    expect(el('[data-option=width]').value).toBe('140');
    expect(el('#atStatus').textContent).toContain('1 200');
    expect(el('#atArtIdea').value).toBe('Old butterfly, 2200 mm');
  });
  it('allows larger dimensions on pictures only and preserves them through an opt-in collection file', () => {
    const base = atelierModel.cleanRecipe({});
    const recipe = atelierModel.applyIdea(base, {}, '42 cm, max 25 000 stenar', true);
    expect(recipe).toMatchObject({ width: 420, budget: 25000, pair: false });
    expect(() => atelierModel.applyIdea(base, {}, '42 cm, max 25 000 stenar')).toThrow();
    expect(() => atelierModel.applyIdea(base, {}, '1201 mm', true)).toThrow();
    expect(() => atelierModel.applyIdea(base, {}, '40001 stenar', true)).toThrow();
    const archive = exportPieces(
      [{ id: 'original', type: 'reference', album: 'Mina', name: 'Ros', saved: 1, image: original, recipe }],
      { reference: true, image: false, profile: false },
    );
    expect(parsePieces(archive)[0].recipe).toEqual(recipe);
  });
});
