import { expect, test } from './fixtures';
import { exportRhinestoneSvg, readDownload, watchErrors } from './helpers';

test('a name becomes stones and exports as a Cricut-safe SVG', async ({ page }) => {
  const svg = await exportRhinestoneSvg(page);
  expect((svg.match(/<circle\b/g) ?? []).length).toBeGreaterThan(20);
  expect(svg).toMatch(/<svg[^>]*\bwidth="[\d.]+mm"/);
  expect(svg).toMatch(/<svg[^>]*\bheight="[\d.]+mm"/);
  expect(svg).not.toMatch(/<use\b|<image\b|<canvas\b|<svg[^>]*>[\s\S]*<svg\b/);
});

test('a solid fill with two stone sizes puts small stones along the edge and exports both sizes', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.getByRole('button', { name: 'Artwork', exact: true }).first().click();
  await page.locator('#artwork-upload-input').setInputFiles('tests/fixtures/artwork/smooch-lips.svg');
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(50);

  // one size to begin with
  const radii = async () => new Set(await page.locator('main svg circle').evaluateAll((circles) => circles.map((c) => c.getAttribute('r'))));
  await expect.poll(async () => (await radii()).size, { timeout: 30_000 }).toBe(1);
  await expect(page.getByRole('button', { name: 'Solid' })).toBeVisible();

  await page.getByRole('button', { name: 'Solid' }).click();
  await page.getByLabel('Smaller stones along the edge').check();
  await expect.poll(async () => (await radii()).size, { timeout: 30_000 }).toBe(2);

  // the file has both sizes, with the hole of each
  await page.getByRole('button', { name: /^Export$/ }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  const checkbox = dialog.locator('input[type=checkbox]').first();
  if (await checkbox.count()) await checkbox.check();
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: /^Download (uncalibrated )?SVG$/ }).click()]);
  const svg = await readDownload(download);
  expect(svg).toContain('data-stone-size="SS6"');
  expect(svg).toContain('data-stone-size="SS10"');
  expect(new Set(svg.match(/data-hole-diameter-mm="[\d.]+"/g)).size).toBe(2);
  expect(errors).toEqual([]);
});
