import { test, expect, type Page } from '@playwright/test';
import { readDownload } from './helpers';

const studio = (page: Page) => page.frameLocator('iframe[title="Rhinestone Studio 2.0"]');

async function save(page: Page) {
  await studio(page).locator('#canvas').focus();
  const file = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  return JSON.parse(await readDownload(await file)).doc;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('rt-language', 'sv'));
  await page.route('**/api/sync/**', route => route.fulfill({ status: 404 }));
});

test('the workspace keeps every studio reachable on small screens without checking AI on a different port', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const calls: string[] = [];
  page.on('request', request => { if (request.url().includes('/_atelier/')) calls.push(request.url()); });
  await page.goto('/workspace/');
  await expect(page.getByRole('heading', { name: 'Vad vill du göra?' })).toBeVisible();
  const unified = await page.locator('nav a[href="/studio3"] h2').count();
  for (const slug of ['htv', 'papercraft', 'garment', unified ? 'studio3' : 'rhinestone']) {
    await expect(page.locator('nav a[href="/' + slug + '"] h2, nav a[href="/' + slug + '/"] h2')).toBeVisible();
  }
  const photos = page.locator('nav img[src*="press-studio-mockups"]');
  await expect(photos).toHaveCount(2);
  await expect.poll(() => photos.evaluateAll(items =>
    items.every(item => item instanceof HTMLImageElement && item.complete && item.naturalWidth > 0),
  )).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const status = page.locator('summary[data-ready]');
  await status.click();
  await expect(page.locator('details[open] h2')).toBeVisible();
  const onMac = ['3031','3033'].includes(new URL(page.url()).port);
  if (!onMac) {
    await expect(page.locator('details[open] a[href*="localhost:3031"]')).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(status).toBeFocused();
  await expect(page.locator('details[open] summary[data-ready]')).toHaveCount(0);
  if (!onMac) expect(calls).toEqual([]);
  else expect(calls.every(request=>new URL(request).origin===new URL(page.url()).origin)).toBe(true);
});

test('edit and undo a budgeted all-over layer, then reopen the same stones from recent projects', async ({ page }) => {
  await page.goto('/workspace/');
  if (await page.locator('nav a[href="/studio3"] h2').count()) {
    await expect(page.locator('a[href*="/studio3?tool=garment"]')).toBeVisible();
    await page.goto('/rhinestone?tool=wardrobe');
  } else await page.locator('a[href*="tool=wardrobe"]').first().click();
  const editor = studio(page);
  await editor.locator('[data-wear-audience="Accessoarer"]').click();
  await editor.locator('[data-act="wearModel:tote"]').click();
  await editor.locator('[data-wear-mode=all]').click();
  await editor.locator('[data-act=new]').last().click();
  await editor.locator('#ao-budget').fill('240');
  await editor.locator('[data-distribution=fadeDown]').click();
  await editor.locator('#ao-apply').click();
  const original = await save(page);
  expect(original.model).toBe('tote');
  expect(original.zone).toBe('free');
  const points = original.objects[0].pts;
  expect(points.length).toBeGreaterThan(100);
  expect(points.length).toBeLessThanOrEqual(240);
  await editor.locator('[data-act=allOver20]').click();
  await expect(editor.locator('[data-distribution=fadeDown]')).toHaveAttribute('aria-pressed', 'true');
  await editor.locator('#ao-budget').fill('95');
  await editor.locator('#ao-apply').click();
  const adjusted = await save(page);
  expect(adjusted.objects).toHaveLength(1);
  expect(adjusted.objects[0].pts.length).toBeLessThanOrEqual(95);
  await editor.locator('#canvas').focus();
  await page.keyboard.press('Control+z');
  expect((await save(page)).objects[0].pts).toEqual(points);
  await editor.locator('.studio-hub-link').click();
  await page.locator('a[data-studio=rhinestone]').first().click();
  await expect(editor.locator('header .doc')).toHaveText(original.name);
  expect((await save(page)).objects[0].pts).toEqual(points);
});
