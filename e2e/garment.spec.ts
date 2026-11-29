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

  // joggers have their own parts
  await page.getByRole('button', { name: 'Joggers' }).click();
  await expect(page.getByRole('combobox', { name: 'Part of the garment' })).toHaveValue('pocket-cascade');
  expect(errors).toEqual([]);
});
