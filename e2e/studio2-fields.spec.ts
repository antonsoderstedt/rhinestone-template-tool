import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { readDownload } from './helpers';

const editor = (page: Page) => page.frameLocator('iframe[title="Rhinestone Studio 2.0"]');
const action = (p: Page, id: string) =>
  editor(p)
    .locator('[data-act="' + id + '"]:visible')
    .first();
const production = (p: Page, id: string) => editor(p).locator('[data-prod="' + id + '"]');
async function project(page: Page) {
  await editor(page).locator('#canvas').focus();
  const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  return JSON.parse(await readDownload(file));
}
async function tee(page: Page, mode: 'free' | 'all') {
  const f = editor(page);
  await page.goto('/rhinestone/studio/');
  await f.locator('#dialog [data-act=clearNew]').click();
  await action(page, 'wearModel:tee').click();
  await f.locator('[data-wear-mode="' + mode + '"]:visible').click();
  await action(page, 'new').click();
  if (mode === 'all') {
    await f.locator('#ao-budget').fill('85');
    await f.locator('#ao-apply').click();
  }
}
test.beforeEach(async ({ page }) => {
  await page.route('**/api/sync/**', (route) => route.fulfill({ status: 404 }));
  await page.route('**/design-library/studio2/**', (route) => route.fulfill({ status: 404 }));
});

for (const [width, height] of [
  [1420, 1210],
  [1460, 970],
]) {
  test('a stable stone budget on a free T-shirt at ' + width + ' × ' + height, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await tee(page, 'free');
    const f = editor(page);
    await action(page, 'lab5').click();
    await f.locator('#dialog [data-act="new5:budget"]').click();
    await expect(f.locator('#budgetZone')).toHaveValue('free');
    const apply = f.locator('#approveBudget5');
    await expect(apply).toBeEnabled();
    const changes = await apply.evaluate(async (button) => {
      let n = 0;
      const watcher = new MutationObserver((records) => {
        n += records.length;
      });
      watcher.observe(button, { attributes: true, attributeFilter: ['disabled'] });
      await new Promise((resolve) => setTimeout(resolve, 5000));
      watcher.disconnect();
      return n;
    });
    expect(changes).toBe(0);
    await page.setViewportSize({ width: width - 100, height });
    await apply.click();
    expect((await project(page)).doc.objects).toHaveLength(1);
    await action(page, 'produce').click();
    await expect(production(page, 'acceptZone')).toHaveCount(0);
    await expect(f.locator('.p4bottom')).toContainText('Produktionskontroll · Provfil');
    await production(page, 'verify').click();
    await expect(f.locator('#p4notice')).toContainText('747 hål återlästa');
    await expect(production(page, 'combine')).toBeEnabled();
  });
}

test('undo and redo move only the field while preserving measured holes, stock and trial status', async ({
  page,
}) => {
  await tee(page, 'all');
  const f = editor(page);
  await f.locator('#canvas').focus();
  await page.keyboard.press('ArrowRight');
  await action(page, 'produce').click();
  await production(page, 'verify').click();
  await expect(production(page, 'zip')).toBeVisible();
  await production(page, 'tab:profile').click();
  await production(page, 'custom').click();
  const diameter = f.locator('[data-prod-key="diam:SS10"]');
  await diameter.fill('3.61');
  await diameter.press('Tab');
  await expect(production(page, 'zip')).toHaveCount(0);
  await production(page, 'tab:stock').click();
  const article = f.locator('[data-prod-key="article:0"]');
  await article.fill('TEST123');
  await article.press('Tab');
  await page.keyboard.press('Escape');
  for (const [cmd, x] of [
    ['', 1],
    ['undo', 0],
    ['redo', 1],
  ] as const) {
    if (cmd) await action(page, cmd).click();
    const { doc } = await project(page);
    expect(doc.objects[0].x).toBe(x);
    expect(doc.prod4.holes.SS10).toMatchObject({ d: 3.61, approved: false });
    expect(doc.prod4.stock['SS10/#f4f3ff'].article).toBe('TEST123');
  }
});

test('redistributing an all-over layer preserves remapped ink and offers a multi-colour backup', async ({
  page,
}) => {
  await tee(page, 'all');
  const f = editor(page);
  await action(page, 'view:design').click();
  await action(page, 'materials').click();
  await f.locator('#dialog input[data-ink]').first().fill('#e91033');
  await page.keyboard.press('Escape');
  await action(page, 'allOver20').click();
  await expect(f.locator('#ao-color')).toHaveValue('#e91033');
  await f.locator('#ao-budget').fill('75');
  await f.locator('#ao-apply').click();
  const pink = await project(page);
  expect(pink.doc.objects[0].inkMap).toEqual({ '#f4f3ff': '#e91033' });
  await action(page, 'produce').click();
  await production(page, 'verify').click();
  const [file] = await Promise.all([page.waitForEvent('download'), production(page, 'zip').click()]);
  const sheets = unzipSync(readFileSync((await file.path())!));
  const inks = Object.entries(sheets).flatMap(([name, bytes]) =>
    name.endsWith('.svg') ? [...strFromU8(bytes).matchAll(/data-stone-colour="([^"]+)"/g)].map((m) => m[1]) : []
  );
  expect(inks.length).toBe(pink.doc.objects[0].pts.length);
  expect(new Set(inks)).toEqual(new Set(['#e91033']));
  await page.keyboard.press('Escape');
  pink.doc.name = 'Två färger';
  pink.doc.objects[0].pts[0][2] = '#1200ff';
  await f
    .locator('#project')
    .setInputFiles({
      name: 'multi.studio.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(pink)),
    });
  await expect(f.locator('header .doc')).toHaveText('Två färger');
  await f.locator('#canvas').focus();
  await page.keyboard.press('Control+a');
  await action(page, 'allOver20').click();
  await expect(f.locator('#ao-keep')).toBeChecked();
  await expect(f.locator('#ao-confirm')).toBeHidden();
  await f.locator('#ao-keep').uncheck();
  await expect(f.locator('#ao-confirm')).toBeVisible();
  await expect(f.locator('#ao-apply')).toBeDisabled();
  await f.locator('#ao-keep').check();
  await f.locator('#ao-apply').click();
  const backup = (await project(page)).doc.objects[1];
  expect(backup.hidden).toBe(true);
  expect(backup.pts[0][2]).toBe('#1200ff');
  expect(backup.inkMap).toEqual({ '#f4f3ff': '#e91033' });
});

test('only a user-requested transfer sends the verified sheet set, and failed storage leaves SVG available', async ({
  page,
}) => {
  await tee(page, 'all');
  const f = editor(page);
  await action(page, 'produce').click();
  await expect(production(page, 'combine')).toHaveCount(0);
  await production(page, 'verify').click();
  await expect(production(page, 'combine')).toBeEnabled();
  await production(page, 'combine').evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'stones') {
        IDBObjectStore.prototype.put = put;
        throw new DOMException('Full', 'QuotaExceededError');
      }
      return put.apply(this, args);
    };
  });
  await production(page, 'combine').click();
  await expect(f.locator('#toast')).toContainText('Du kan hämta SVG');
  const [file] = await Promise.all([page.waitForEvent('download'), production(page, 'zip').click()]);
  const files = unzipSync(readFileSync((await file.path())!));
  await page.route('**/combine?stone=*', (r) =>
    r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Handoff</title>' })
  );
  await production(page, 'combine').click();
  await expect(page).toHaveURL(/\/combine\?stone=[a-z\d-]+$/i);
  const result = await page.evaluate(
    () =>
      new Promise<{ name: string; svg: string }[]>((resolve, reject) => {
        const id = new URL(location.href).searchParams.get('stone')!;
        const req = indexedDB.open('rhinestone-combine');
        req.onerror = reject;
        req.onsuccess = () => {
          const read = req.result.transaction('stones').objectStore('stones').get(id);
          read.onsuccess = () => {
            const row = read.result;
            if (
              !row ||
              row.approved ||
              row.side !== 'front' ||
              row.model !== 'tee' ||
              row.zone !== 'free' ||
              row.size !== 'M' ||
              !row.points.length ||
              !row.guide?.includes('Motiv X / Y')
            )
              return reject(Error('Fel stenunderlag'));
            resolve(row.files);
          };
          read.onerror = reject;
          req.result.close();
        };
      })
  );
  expect(result).toHaveLength(Object.keys(files).filter((name) => name.endsWith('.svg')).length);
  for (const sheet of result) expect(sheet.svg).toBe(strFromU8(files[sheet.name]));
});
