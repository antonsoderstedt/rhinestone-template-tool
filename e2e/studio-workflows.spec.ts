import { expect, test } from './fixtures';
import { readDownload, watchErrors } from './helpers';

test('measured lettering remains editable, one undo cancels an entire drag and a local draft recovers', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/htv/');
  const name = page.getByRole('textbox', { name: 'Name or short text' });
  await name.fill('MAYA');
  await page.getByRole('button', { name: 'Arch', exact: true }).click();
  const place = page.getByRole('button', { name: /^Place text/ });
  await expect(place).toBeEnabled();
  await expect(place).toContainText('180 ×');
  await place.click();
  const layer = page.locator('[data-htv-layer]').first();
  const path = layer.locator('path').first();
  await expect(path).toBeVisible();
  await expect(page.getByTestId('htv-selection-size')).toContainText('180.0 ×');
  const before = await layer.getAttribute('transform');
  const box = (await path.boundingBox())!;
  // Find an actual painted letter rather than a gap between characters.
  const start = await path.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    for (let y = rect.top; y < rect.bottom; y += 3) {
      for (let x = rect.left; x < rect.right; x += 3) {
        if (document.elementFromPoint(x, y) === element) return { x, y };
      }
    }
    throw new Error('No visible lettering');
  });
  const canvas = page.locator('svg').filter({ has: layer }).first();
  const view = await canvas.getAttribute('viewBox');
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + box.width * 0.06, start.y + 35, { steps: 12 });
  await page.mouse.up();
  await expect(layer).not.toHaveAttribute('transform', before!);
  await expect(canvas).toHaveAttribute('viewBox', view!);
  await page.keyboard.press('Control+z');
  await expect(layer).toHaveAttribute('transform', before!);
  await page.reload();
  await page.getByRole('button', { name: /Open local draft/ }).click();
  await expect(path).toBeVisible();
  await expect(layer).toHaveAttribute('transform', before!);
  await page.getByRole('button', { name: /Full back/ }).last().click();
  await page.getByRole('button', { name: /Name \+ number/ }).click();
  await expect(page.locator('[data-htv-layer]')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('Papercraft searches in either language, keeps stars and reopens an editable file safely', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/papercraft/');
  const query = page.getByRole('searchbox', { name: 'Find a model' });
  await query.fill('hjartask');
  await page.getByRole('button', { name: 'Favourite · Heart box' }).click();
  await page.getByRole('button', { name: 'Heart box', exact: true }).click();
  await page.getByRole('button', { name: /Large.*240/ }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download project file' }).click()]);
  const name = download.suggestedFilename();
  expect(name).toMatch(/\.papercraft\.json$/);
  const buffer = Buffer.from(await readDownload(download));
  expect(JSON.parse(buffer.toString()).size).toEqual({ by: 'largest', mm: 240 });
  await page.reload();
  await page.getByRole('combobox', { name: 'Model category' }).selectOption('starred');
  await expect(page.getByRole('button', { name: 'Favourite · Heart box' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Mini.*60/ }).click();
  const file = page.locator('input[type=file][accept*=".obj"]').first();
  await file.setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from('{') });
  await expect(page.getByRole('button', { name: /Mini.*60/ })).toHaveAttribute('aria-pressed', 'true');
  await file.setInputFiles({ name, mimeType: 'application/json', buffer });
  await page.getByRole('button', { name: 'Open as copy' }).click();
  await expect(page.getByRole('button', { name: /Large.*240/ })).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('measured panels, numbered press guidance, local storage and deep linking', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/garment/');
  await page.getByRole('button', { name: 'More areas' }).click();
  await expect(page.getByRole('combobox', { name: 'Print area' })).toHaveValue('tote');
  await page.getByLabel('Own width (mm)').fill('320,5');
  await expect(page.getByText('320.5 × 240 mm')).toBeVisible();
  await page.getByLabel('Sheet width (mm)').fill('180');
  await page.getByLabel('Turn every second sheet half a turn').check();
  await page.getByRole('button', { name: 'Next press' }).click();
  await expect(page.getByTestId('press-step')).toContainText('Press 1');
  await page.getByRole('button', { name: 'Next press' }).click();
  await expect(page.getByTestId('press-step')).toContainText('180°');
  await page.getByRole('button', { name: 'Denim', exact: true }).click();
  const [png] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Save preview/ }).click()]);
  expect(png.suggestedFilename()).toBe('preview-denim.png');
  await page.getByRole('button', { name: 'Press map' }).click();
  await expect(page.getByTestId('press-step')).toContainText('180°');
  await expect(page.getByTestId('sheet-preview').locator('use')).toHaveCount(9);
  await page.getByRole('spinbutton', { name: 'Number of identical panels' }).fill('3');
  await expect(page.getByTestId('copies-summary')).toContainText('3 pcs');
  await page.getByRole('textbox', { name: 'Plan name' }).fill('Tote 1');
  await page.getByRole('button', { name: 'Save copy' }).click();
  const saved = page.getByRole('combobox', { name: 'Open saved plan' });
  await expect(saved).toBeVisible();
  const id = await saved.inputValue();
  expect(id).not.toBe('');
  await page.getByRole('button', { name: 'Jeans' }).click();
  await expect(page.getByLabel('Own width (mm)')).toHaveValue('');
  await page.goto('/garment/?plan=' + encodeURIComponent(id));
  await expect(page.getByText('320.5 × 240 mm')).toBeVisible();
  await expect(page.getByTestId('copies-summary')).toContainText('3 pcs');
  await page.getByLabel('Own width (mm)').fill('99999');
  await expect(page.getByRole('button', { name: /Download the sheet/ })).toBeDisabled();
  expect(errors).toEqual([]);
});
