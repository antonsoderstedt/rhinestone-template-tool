import { expect, test } from './fixtures';
import { exportRhinestoneSvg, readDownload, watchErrors } from './helpers';

test('a name becomes stones and exports as a Cricut-safe SVG', async ({ page }) => {
  const svg = await exportRhinestoneSvg(page);
  expect((svg.match(/<circle\b/g) ?? []).length).toBeGreaterThan(20);
  expect(svg).toMatch(/<svg[^>]*\bwidth="[\d.]+mm"/);
  expect(svg).toMatch(/<svg[^>]*\bheight="[\d.]+mm"/);
  expect(svg).not.toMatch(/<use\b|<image\b|<canvas\b|<svg[^>]*>[\s\S]*<svg\b/);
});

test('an uploaded artwork gets the setup that suits it, and the other setups are one click away', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.getByRole('button', { name: 'Artwork', exact: true }).first().click();
  await page.locator('#artwork-upload-input').setInputFiles('tests/fixtures/artwork/smooch-lips.svg');
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(50);

  const radii = async () => new Set(await page.locator('main svg.touch-none circle').evaluateAll((circles) => circles.map((c) => c.getAttribute('r'))));
  // wide lips: the tool picks two sizes itself and says so
  await expect.poll(async () => (await radii()).size, { timeout: 30_000 }).toBe(2);
  await expect(page.getByTestId('recommended-setup')).toBeVisible();
  await expect(page.getByRole('button', { name: /Two sizes/ })).toHaveAttribute('aria-pressed', 'true');

  // one size with a click, and back again
  await page.getByRole('button', { name: /^Solid/ }).click();
  await expect.poll(async () => (await radii()).size, { timeout: 30_000 }).toBe(1);
  await expect(page.getByRole('button', { name: /^Solid/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Two sizes/ }).click();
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

test('New asks before throwing work away, and does not ask when the design is saved as it is', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.locator('textarea').first().fill('SAVE ME');
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(20);

  // work that is not saved: it asks, and Cancel keeps the design
  await page.getByRole('button', { name: 'New', exact: true }).first().click();
  await expect(page.getByRole('dialog').getByText('Start a new project?')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.locator('svg circle').count()).toBeGreaterThan(20);

  // saved as it is: no question, a new empty project
  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  await expect(page.getByText(/Saved to My Designs/).first()).toBeVisible();
  await page.getByRole('button', { name: 'New', exact: true }).first().click();
  await expect(page.getByText('Started a new project.').first()).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('filled letters offer smaller stones along the edge, and outline text does not', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.locator('textarea').first().fill('SMOOCH');
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(20);
  await expect(page.getByTestId('two-sizes')).toHaveCount(0);

  await page.getByRole('button', { name: /^Filled letters/ }).click();
  await expect(page.getByTestId('two-sizes')).toBeVisible();
  await page.getByLabel('Smaller stones along the edge').check();
  await expect(page.getByLabel('Edge stones')).toBeVisible();
  await page.getByLabel('Smaller stones along the edge').uncheck();
  await expect(page.getByLabel('Edge stones')).toHaveCount(0);

  await page.getByRole('button', { name: /^Outline text/ }).click();
  await expect(page.getByTestId('two-sizes')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the preview shows the stones on the flock, and the exported file is the same with it on or off', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.locator('textarea').first().fill('GLAM');
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(20);

  const download = async () => {
    await page.getByRole('button', { name: /^Export$/ }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    const checkbox = dialog.locator('input[type=checkbox]').first();
    if (await checkbox.count()) await checkbox.check();
    const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: /^Download (uncalibrated )?SVG$/ }).click()]);
    return readDownload(file);
  };
  const before = await download();

  await expect(page.getByTestId('preview-flock')).toHaveCount(0);
  await page.getByRole('button', { name: 'Toggle preview' }).click();
  await expect(page.getByTestId('preview-flock')).toBeVisible();
  await expect(page.getByTestId('preview-shadows')).toBeVisible();
  await expect(page.getByTestId('preview-sparks')).toBeVisible();
  await page.getByTestId('flock-picker').getByRole('button', { name: 'Red' }).click();
  await expect(page.getByTestId('preview-flock')).toHaveAttribute('fill', '#a8232b');
  // the grid is not drawn in the preview
  await expect(page.locator('main svg pattern#grid-minor')).toHaveCount(0);

  const during = await download();
  expect(during).toBe(before);

  await page.getByRole('button', { name: 'Toggle preview' }).click();
  await expect(page.getByTestId('preview-flock')).toHaveCount(0);
  expect(errors).toEqual([]);
});
