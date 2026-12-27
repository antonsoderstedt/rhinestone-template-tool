import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { editorDocument } from '../app/rhinestone/studio/editorDocument';
import { makeCatalogRow } from '../studio2/catalogEntry';
import { checkStudioCatalog } from '../tests/studio2Catalog.browser';
import { readDownload } from './helpers';

const path = '/rhinestone/studio/';
const ui = (p: Page) => p.frameLocator('iframe[title="Rhinestone Studio 2.0"]');
const compact = {
  v: 1 as const, w: 21.43, h: 25.93, c: ['orange', 'green', 'purple', 'royalblue'],
  s: Array.from({ length: 30 }, (_, i) => [172 + (i % 5) * 450, 172 + Math.floor(i / 5) * 450, 343, i % 4]).flat(),
};
const template = makeCatalogRow({ id: 'template', title: 'Prov', category: 'Test', source: 'prov', stones: 30 }, compact);
const fixture = Array.from({ length: 2503 }, (_, i) => ({
  ...template, id: 'sample-' + i, title: 'Prov ' + i, group: i % 2 ? 'original' : 'review',
}));
const points = Buffer.alloc(15);
points.writeInt16LE(160, 5);
points.writeInt16LE(320, 10);
const face = { name: 'Provtext', source: 'Strasstypsnitt', g: { T: points.toString('base64') } };
const pack = { localSVG: [], stoneFonts: { 'sample-font': face }, wearAssets: {} };

// Exercise the shipped JS/CSS even in CI without uploading an owner's private library.
async function privateFixture(ctx: BrowserContext, adminLibrary = false) {
  const src = editorDocument('', true, adminLibrary).replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  await ctx.route('**/rhinestone/studio/', r => r.fulfill({
    contentType: 'text/html',
    body: '<body style="margin:0"><iframe title="Rhinestone Studio 2.0" style="border:none;width:100vw;height:99vh" srcdoc="' + src + '"></iframe></body>',
  }));
  await ctx.route('**/design-library/studio2/catalog.json', r => r.fulfill({ json: { version: 1, designs: fixture } }));
  await ctx.route('**/design-library/studio2/pack.json', r => r.fulfill({ json: pack }));
  await ctx.route('**/api/library/overlay', r => r.fulfill({ json: {
    overlay: { design: { 'sample-0': { hidden: true }, 'sample-1': { name: 'Vinterglans', category: 'Vinterfest' } }, font: {} },
    items: { design: [{
      kind: 'design', id: 'upload-abc123', name: 'Sommarregn', category: 'Sommar', format: 'json',
      chars: JSON.stringify(compact).length, updatedAt: '2026-09-10T00:00:00.000Z', family: '',
      design: { stones: 30, widthMm: compact.w, heightMm: compact.h, stoneMm: 3.43 },
    }], font: [] },
  } }));
  await ctx.route('**/api/library/file?*', r => r.fulfill({ json: compact }));
}

async function start(page: Page) {
  await page.goto(path);
  await ui(page).locator('[data-act=resume20]').first().click();
}
const props = {
  id: 'A', name: 'A', x: 0, y: 0, a: 0, w: 95, h: 38, ss: 'SS6', gap: 1, color: '#ffffff', fill: 'outline',
};
function makeProject(name: string, objects: object[], assets: Record<string, string> = {}) {
  return { version: 'rhinestone-studio-2.0', fav: [], assets, doc: {
    name, w: 220, h: 155, kind: 'tee', side: 'front', tone: '#e0dede', bg: '#191b32', dx: 0, dy: 0, objects,
  } };
}
async function load(page: Page, file: ReturnType<typeof makeProject>) {
  await ui(page).locator('#project').setInputFiles({
    name: 'prov.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)),
  });
  await expect(ui(page).locator('header .doc')).toHaveText(file.doc.name);
}
async function save(page: Page) {
  await ui(page).locator('#canvas').focus();
  const file = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  return JSON.parse(await readDownload(await file));
}

test('Studio 2 • canvas shortcuts, history and transformations', async ({ browserName, baseURL }, info) => {
  test.skip(browserName !== 'chromium', 'The standalone suite launches Chromium.');
  test.setTimeout(120000);
  execFileSync(process.execPath, ['tests/studio2Canvas.browser.mjs'], {
    env: { ...process.env, STUDIO2_ORIGIN: baseURL, E2E_CHANNEL: info.project.use.channel || '' },
    timeout: 105000,
  });
});

test('Studio 2 • full catalog, sizing, own collections and similarity', async ({ page, browserName }) => {
  test.setTimeout(browserName === 'chromium' ? 240000 : 120000);
  await page.goto(path);
  await checkStudioCatalog(page, privateFixture);
  if (process.env.STUDIO2_TEST_INSTALLED) await checkStudioCatalog(page);
});

test('Studio 2 • opening does not wait for fonts, admin overlays apply to the gallery', async ({ page, context }) => {
  // Admin overrides are enabled by the sync flag independently of bundled fonts.
  await privateFixture(context, true);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await context.route('**/design-library/studio2/pack.json', async r => { await gate; await r.fallback(); });
  const f = ui(page);
  try {
    await start(page);
    await expect(f.locator('html')).toHaveAttribute('data-library-state', 'loading');
  } finally { release(); }
  await expect(f.locator('html')).toHaveAttribute('data-library-state', 'ready');
  await f.getByRole('button', { name: 'Bibliotek', exact: true }).click();
  const search = f.getByLabel('Sök i biblioteket', { exact: true }).first();
  await search.fill('Vinterfest');
  await expect(f.locator('.tile')).toHaveCount(1);
  await expect(f.locator('.tile')).toContainText('Vinterglans');
  await search.fill('Sommarregn');
  await expect(f.locator('.tile')).toContainText('Sommarregn');
  await search.fill('sample-0');
  await expect(f.locator('.tile')).toHaveCount(0);
});

test('Studio 2 • a saved word cuts the same if its private face is offline', async ({ page, context }) => {
  await privateFixture(context);
  const f = ui(page);
  await start(page);
  const word = makeProject('Textkontroll', [{ ...props, type: 'text', font: 'sample-font', text: 'TT',
    bold: false, italic: false, tracking: 2, arc: 0 }]);
  await load(page, word);
  const saved = await save(page);
  expect(saved.doc.objects[0].stoneLayout.raw.ps).toHaveLength(6);
  async function svg() {
    await f.locator('[data-act=produce]').first().click();
    await f.locator('[data-prod=verify]').click();
    const download = page.waitForEvent('download');
    await f.locator('[data-prod=one]').click();
    return (await readDownload(await download)).match(/<circle\b[^>]+>/g);
  }
  const before = await svg();
  expect(before).toHaveLength(6);
  await context.route('**/design-library/studio2/pack.json', r => r.fulfill({ status: 404 }));
  await page.reload();
  await expect(f.locator('header .doc')).toHaveText('Textkontroll');
  await expect(f.locator('html')).toHaveAttribute('data-library-state', 'partial');
  saved.doc.name = 'Text offline';
  await load(page, saved);
  expect(await svg()).toEqual(before);
  await page.keyboard.press('Escape');
  word.doc.name = 'Ord utan underlag';
  await load(page, word);
  await f.locator('[data-act=produce]').first().click();
  await expect(f.locator('[data-prod=verify]')).not.toBeEnabled();
  await expect(f.locator('#dialog')).toContainText(/alfabet|typsnitt/i);
});

test('Studio 2 • paste keeps both images across projects with the same asset ID', async ({ page, browserName }) => {
  await start(page);
  const footer = ui(page).locator('footer');
  const readCount = async () => {
    await expect(footer).toContainText(/[1-9]\d* stenar/);
    return parseInt(await footer.innerText(), 10);
  };
  const image = (shape: string) => 'data:image/svg+xml;base64,' + Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">' + shape + '</svg>').toString('base64');
  const first = image('<circle cx="50" cy="50" r="40"/>');
  const second = image('<rect x="10" y="12" width="48" height="18"/>');
  const layer = { ...props, type: 'image', image: 'same' };
  await load(page, makeProject('Kopiera', [layer], { same: first }));
  const countA = await readCount();
  await ui(page).locator('#canvas').focus();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+c');
  await load(page, makeProject('Klistra in', [{ ...layer, x: 48 }], { same: second }));
  const countB = await readCount();
  if (browserName === 'chromium') expect([countA, countB]).toEqual([59, 68]);
  await ui(page).locator('#canvas').focus();
  await page.keyboard.press('Control+v');
  await expect(footer).toContainText((countA + countB) + ' stenar');
  const copy = await save(page);
  expect(copy.doc.objects).toHaveLength(2);
  expect(copy.assets[copy.doc.objects[0].image]).toBe(second);
  expect(copy.assets[copy.doc.objects[1].image]).toBe(first);
  copy.doc.name = 'Återläst bildprojekt';
  await load(page, copy);
  await expect(footer).toContainText((countA + countB) + ' stenar');
  const reopened = await save(page);
  expect(reopened.assets).toEqual(copy.assets);
  expect(reopened.doc.objects.map((item: { image: string }) => reopened.assets[item.image])).toEqual([second, first]);
});

test('Studio 2 • public alphabet round-trips Nordic letters and exports a centred T', async ({ page, context }) => {
  await context.route('**/design-library/studio2/*', r => r.fulfill({ status: 404 }));
  const f = ui(page);
  await start(page);
  const file = makeProject('Blocktext', [
    { ...props, type: 'text', font: 'studio-block', text: 'T', tracking: 1, arc: 0, w: 19, h: 26, y: -27 },
    { ...props, id: 'B', type: 'text', font: 'studio-block', text: 'NOVA ÅÄÖ 2026', tracking: 1, arc: 0, w: 255, h: 44, y: 22 },
  ]);
  file.doc.w = 320;
  await load(page, file);
  const saved = await save(page);
  const [a, b] = saved.doc.objects.map((o: { stoneLayout: { raw: object } }) => o.stoneLayout.raw);
  expect(a.ps.length).toBe(11);
  expect(b.letters.map((l: { c: string }) => l.c).join('')).toBe('NOVAÅÄÖ2026');
  saved.doc.name = 'Återläst blocktext';
  await load(page, saved);
  await f.locator('[data-act=produce]').first().click();
  await f.locator('[data-prod=verify]').click();
  const download = page.waitForEvent('download');
  await f.locator('[data-prod=one]').click();
  const svg = await readDownload(await download);
  const holes = await page.evaluate(source => [...new DOMParser().parseFromString(source, 'image/svg+xml')
    .querySelectorAll('circle')].map(c => [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))]), svg);
  expect(holes.length).toBe(a.ps.length + b.ps.length);
  const top = Math.min(...holes.map(p => p[1]));
  const bar = holes.filter(p => p[1] === top).map(p => p[0]).sort((x, y) => x - y);
  expect(bar.length).toBe(5);
  for (const [x] of holes.filter(p => p[1] > top && p[1] < top + 26)) expect(x).toBeCloseTo(bar[2], 2);
});

for (const online of [true, false]) {
  test('Studio 2 • text focus and current face survive delayed library ' + (online ? 'success' : 'failure'), async ({ page, context }) => {
    await privateFixture(context);
    const f = ui(page);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await context.route('**/design-library/studio2/pack.json', async r => {
      await gate;
      await r.fulfill(online ? { json: { ...pack, stoneFonts: { 'otf-trw-clean-stone': face } } } : { status: 404 });
    });
    const text = f.locator('#word4');
    const butterfly = f.locator('.layer').filter({ hasText: 'Lunafjäril' });
    try {
      await start(page);
      await butterfly.locator('[data-act^="pick:"]').click();
      await f.locator('[data-act="tool:text"]').first().click();
      await text.fill('NOV');
      await text.press('ArrowLeft');
      await expect(f.locator('#proofFace20')).toHaveText('Studio Block');
    } finally { release(); }
    await expect(f.locator('html')).toHaveAttribute('data-library-state', online ? 'ready' : 'partial');
    await expect(text).toBeFocused();
    await expect(f.locator('#proofFace20')).toHaveText('Studio Block');
    await page.keyboard.press('Backspace');
    await expect(text).toHaveValue('NV');
    await expect(butterfly).toHaveCount(1);
  });
}
