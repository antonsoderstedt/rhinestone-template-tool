import { expect, test } from './fixtures';
import { watchErrors } from './helpers';

test('the garment view lays numbered sheets over a jeans leg and counts the stones', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/garment/');
  const view = page.getByTestId('garment-view');
  await expect(view).toBeVisible();

  await page.getByRole('combobox', { name: 'Part of the garment' }).selectOption('front-leg');
  // a front leg is long: several numbered presses, in order
  await expect(view.locator('text')).not.toHaveCount(1);
  const numbers = await view.locator('text').allTextContents();
  expect(numbers.length).toBeGreaterThan(2);
  expect(numbers).toEqual(numbers.map((_, i) => String(i + 1)));

  await expect(page.getByTestId('seam-text')).toContainText('join');
  await expect(page.getByTestId('run-summary')).toContainText('packs');

  // the cutting file of the sheet downloads as an SVG with the holes as circles and a cut line
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download the sheet/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/^sheet-grid-ss10-290x290.*\.svg$/);
  const svg = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(svg).toContain('width="300mm"');
  expect(svg).toContain('<circle');
  expect(svg).toContain('cut-sheet-edge');

  // the other side is a mirror image and has its own file name
  await page.getByLabel('The other side (mirror image)').check();
  const [mirroredDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download the sheet/ }).click()]);
  expect(mirroredDownload.suggestedFilename()).toContain('-mirrored');

  // joggers have their own parts
  await page.getByRole('button', { name: 'Joggers' }).click();
  await expect(page.getByRole('combobox', { name: 'Part of the garment' })).toHaveValue('pocket-cascade');
  expect(errors).toEqual([]);
});

test('the fewest presses, the sheets turned and the 3 x 3 preview', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/garment/');
  await page.getByRole('combobox', { name: 'Part of the garment' }).selectOption('front-leg');

  // the sheets side by side: nine of them, with the joins marked
  const preview = page.getByTestId('sheet-preview');
  await expect(preview).toBeVisible();
  await expect(preview.locator('line')).toHaveCount(4);

  // the joins move to where the part takes the fewest presses, and the page says what it found
  await page.getByRole('button', { name: 'Find the fewest presses' }).click();
  await expect(page.getByTestId('fewest-note')).toContainText('presses');

  // every second sheet turned: the joins with a turned copy are checked and the page says so
  await page.getByLabel('Turn every second sheet half a turn').check();
  await expect(page.getByTestId('turned-seam-text')).toContainText('legal distance');
  await page.getByLabel('Turn every second sheet half a turn').uncheck();
  await expect(page.getByTestId('turned-seam-text')).toHaveCount(0);
  expect(errors).toEqual([]);
});
