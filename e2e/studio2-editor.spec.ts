import { test, expect, type Page } from '@playwright/test';
import { readDownload } from './helpers';
import { unzipSync, strFromU8 } from 'fflate';
import { readFileSync } from 'node:fs';

const studio = (p: Page) => p.frameLocator('iframe[title="Rhinestone Studio 2.0"]');
const fixture = (spacing: number, count = 20, fixed = false) => ({
  version: 'rhinestone-studio-2.0',
  assets: {},
  fav: [],
  doc: {
    name: 'Stenrad',
    kind: 'jeans',
    side: 'back',
    dx: -106,
    dy: 185,
    w: 200,
    h: 180,
    tone: '#365776',
    bg: '#191b32',
    objects: [
      {
        id: 'A',
        type: 'stroke',
        name: 'Kristall',
        w: Math.max(10, count * spacing),
        h: 14,
        x: 0,
        y: 0,
        a: 0,
        ss: 'SS6',
        gap: 0.6,
        color: '#ffffff',
        exact4: true,
        original: true,
        pts: Array.from({ length: count }, (_, i) => [
          (i - (count - 1) / 2) / count,
          0,
          '#fff8dd',
          'SS6',
          fixed ? 2.54 : null,
        ]),
      },
    ],
  },
});
async function open(page: Page, data: ReturnType<typeof fixture>) {
  const ui = studio(page);
  await ui
    .locator('#project')
    .setInputFiles({ name: 'mall.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
  await expect(ui.locator('header .doc')).toHaveText(data.doc.name);
}
async function documentFile(page: Page) {
  await studio(page).locator('#canvas').focus();
  const download = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  return JSON.parse(await readDownload(await download));
}
const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (err) => errors.push(err.message));
  await page.route('**/api/sync/**', (route) => route.fulfill({ status: 404 }));
  await page.goto('/rhinestone/studio/');
  const ui = studio(page);
  await expect(ui.locator('#dialog.home20')).toBeVisible({ timeout: 15000 });
  await ui.locator('[data-act=resume20]').first().click();
});
test.afterEach(() => expect(errors).toEqual([]));

test('home, compare six proposals, cancel, undo and restore a saved source', async ({ page }) => {
  const ui = studio(page);
  const el = (selector: string) => ui.locator(selector).first();
  const click = (selector: string) => el(selector).click();
  await open(page, fixture(4));
  await click('[data-act="pick:A"]');
  const before = (await documentFile(page)).doc;
  await click('[data-act="assist20"]');
  for (const id of ['fit', 'more', 'detail', 'pair', 'less']) {
    await click('[data-try20="' + id + '"]');
    await expect(el('#apply20')).toBeEnabled();
  }
  await click('#dialog [data-act="close"]');
  expect((await documentFile(page)).doc).toEqual(before);
  await click('[data-act="assist20"]');
  await click('[data-try20=pair]');
  await click('#apply20');
  const pair = (await documentFile(page)).doc.objects;
  expect(pair).toHaveLength(2);
  expect(pair[1].zone).toBe('pR');
  await click('[data-act=undo]');
  expect((await documentFile(page)).doc).toEqual(before);
  await click('[data-act="assist20"]');
  await click('[data-try20=less]');
  await click('#apply20');
  const thinned = (await documentFile(page)).doc.objects[0];
  expect(thinned.pts.length).toBeLessThan(20);
  expect(thinned.sources.items[0].pts).toEqual(before.objects[0].pts);
  await page.reload();
  await expect(el('header .doc')).toHaveText('Stenrad');
  await click('[data-act="pick:A"]');
  await click('[data-act=release]');
  expect((await documentFile(page)).doc.objects[0].pts).toEqual(before.objects[0].pts);
  await click('[data-act=home20]');
  await expect(el('#recentList20 button')).toContainText('Stenrad');
});

test('blocked collisions, spacing repair, calibrated diameters and PROV readback', async ({ page }) => {
  const ui = studio(page);
  const el = (selector: string) => ui.locator(selector).first();
  const click = (selector: string) => el(selector).click();
  await open(page, fixture(2.9));
  await click('[data-act=produce]');
  await expect(el('[data-prod=verify]')).toBeDisabled();
  await click('#dialog [data-act=close]');
  await click('[data-act="pick:A"]');
  await click('[data-act=assist20]');
  await click('[data-try20=fix]');
  await click('#apply20');
  await click('[data-act=produce]');
  await click('[data-prod=verify]');
  await expect(el('#p4notice')).toContainText('20 hål återlästa');
  await click('#dialog [data-act=close]');
  await open(page, fixture(4));
  await click('[data-act=produce]');
  await click('[data-prod="tab:profile"]');
  await click('[data-prod=custom]');
  const field = el('[data-prod-key="diam:SS6"]');
  await field.fill('2.65');
  await field.press('Tab');
  await expect(el('[data-prod-key="ok:SS6"]')).not.toBeChecked();
  await click('[data-prod=verify]');
  await expect(el('#p4notice')).toContainText('20 hål återlästa');
  const pending = page.waitForEvent('download');
  await click('[data-prod=one]');
  const file = await pending;
  expect(file.suggestedFilename()).toContain('PROV');
  const svg = await readDownload(file);
  expect(svg.match(/<circle\b/g)).toHaveLength(20);
  expect(svg).toMatch(/\br="1\.3250*"/);
  expect(svg).toMatch(/<svg[^>]*width="[0-9.]+mm"/);
  expect(svg).not.toMatch(/<(?:rect|path|use|image)\b/);
  await click('#dialog [data-act=close]');
  const doc = (await documentFile(page)).doc;
  expect(doc.prod4.holes.SS6.d).toBe(2.65);
});

test('independent sheets reconstruct all original positions and diameters', async ({ page }) => {
  const ui = studio(page);
  await open(page, fixture(5, 145, true));
  await ui.locator('[data-act=produce]').click();
  await ui.locator('[data-prod=verify]').click();
  await expect(ui.locator('#p4notice')).toContainText('145 hål återlästa');
  const download = page.waitForEvent('download');
  await ui.locator('[data-prod=zip]').click();
  const files = unzipSync(readFileSync((await (await download).path())!));
  const names = Object.keys(files).filter((name) => name.endsWith('.svg'));
  expect(names.length).toBeGreaterThan(2);
  const circles = names.flatMap((n) => strFromU8(files[n]).match(/<circle\b[^>]+>/g) || []);
  expect(circles).toHaveLength(145);
  expect(circles.every((c) => / r="1\.270*"/.test(c))).toBe(true);
  expect(strFromU8(files['Placering.html']!)).toContain('145');
});

test('uploaded illustration uses the live Auto worker, keeping the image editable', async ({ page }) => {
  const ui = studio(page);
  const el = (selector: string) => ui.locator(selector).first();
  const click = (selector: string) => el(selector).click();
  const empty = fixture(4);
  empty.doc.objects = [];
  await open(page, empty);
  const input =
    '<svg xmlns="http://www.w3.org/2000/svg" width="90mm" height="80mm" viewBox="0 0 90 80"><path d="M45 77 Q-22 26 15 6 Q33 -2 45 18 Q61 -2 77 6 Q110 28 45 77Z"/></svg>';
  await el('#upload').setInputFiles({ name: 'Heart.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(input) });
  await click('#imApply4');
  await click('[data-act=assist20]');
  await expect(el('[data-try20=auto]')).toHaveAttribute('aria-pressed', 'true');
  await expect(el('#message20')).toContainText('Motorn tolkar', { timeout: 30000 });
  await click('#apply20');
  const result = await documentFile(page);
  expect(result.doc.objects[0].pts.length).toBeGreaterThan(5);
  expect(result.doc.objects[0].sources.items[0].type).toBe('image');
  expect(Object.keys(result.assets)).toHaveLength(1);
});

test('example on a narrow screen opens the shared design and a working production panel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const ui = studio(page);
  await ui.locator('[data-act=home20]').click();
  await expect(ui.locator('.home20')).toBeVisible();
  await expect(ui.locator('.home20').evaluate((el) => el.scrollWidth - el.clientWidth)).resolves.toBeLessThan(3);
  await ui.locator('[data-act=resume20]').first().click();
  await ui.locator('[data-act=produce]').click();
  await ui.locator('[data-prod=verify]').click();
  await expect(ui.locator('#p4notice')).toContainText('390 hål återlästa');
});
