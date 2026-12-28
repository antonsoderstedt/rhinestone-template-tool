import { test, expect, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const panel = (page: Page) => page.getByRole('complementary', { name: 'Verktygspanel' });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('studio3.showCrystal', 'false'));
  await page.route('**/_atelier/**', (r) => r.abort());
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/studio3?tool=text');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
});
test('text draft, scale, dimensions, stone budget and keyboard return without Crystal', async ({ page }) => {
  const tools = panel(page);
  await tools.getByLabel('Din text', { exact: true }).fill('Habibi');
  await tools.getByRole('button', { name: /^Strasstypsnitt/ }).click();
  const input = tools.getByRole('textbox', { name: 'Din text', exact: true });
  await expect(input).toHaveValue('Habibi');
  await input.fill('Nova');
  await button(page, 'Rita').click();
  await button(page, 'Text').click();
  await tools.getByRole('button', { name: /^Strasstypsnitt/ }).click();
  await expect(input).toHaveValue('Nova');
  await input.fill('Habibi');
  await expect(tools.getByRole('img', { name: 'Strassord Habibi' })).toBeInViewport();
  await expect(button(page, 'Lägg ordet på plagget')).toBeInViewport({ ratio: 1 });
  const launch = button(page, 'Jämför stort');
  await expect(launch).toBeInViewport({ ratio: 1 });
  await launch.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'SS10', exact: true }).click();
  await dialog.getByLabel('Maxbredd (mm)').fill('120');
  const signature = dialog.getByRole('button', { name: /^Signatur/ });
  await expect(signature).toBeEnabled();
  await expect(signature).toContainText('113,9');
  await expect(dialog.getByRole('button', { name: /^Bubbel/ })).toBeDisabled();
  const scales = await dialog
    .getByRole('img')
    .evaluateAll((els) => els.map((el) => el.getAttribute('viewBox')!.split(' ').slice(2).join(' ')));
  expect(scales.length).toBe(12);
  expect(new Set(scales).size).toBe(1);
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();
  await tools.getByLabel(/Stenbudget för texten/).fill('100');
  await launch.click();
  await expect(dialog.getByRole('button', { name: /^Bubbel/ })).toContainText(/över budget/);
  await expect(dialog.getByRole('button', { name: /^Bubbel/ })).toBeDisabled();
  await signature.click();
  await expect(tools.getByText(/Signatur · SS6/).first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await tools.evaluate((el) => (el.scrollTop = 0));
  await expect(button(page, 'Lägg ordet på plagget')).toBeInViewport({ ratio: 1 });
});

test('a size in the query controls the proof and selection, with original colour layers', async ({
  page,
}) => {
  const tools = panel(page);
  await tools.getByRole('button', { name: /^Strasstypsnitt/ }).click();
  await tools.getByRole('textbox', { name: 'Din text', exact: true }).fill('08');
  await tools.getByLabel('Sök i alla alfabet').fill('SS10 Läktare');
  const sample = tools.getByRole('group', { name: 'Välj alfabet' }).getByRole('button');
  await expect(sample).toHaveCount(1);
  await expect(sample).toContainText('SS10');
  await expect(sample).toContainText('2 färglager');
  await expect(sample.locator('svg path')).toHaveCount(2);
  expect(
    new Set(await sample.locator('svg path').evaluateAll((els) => els.map((el) => el.getAttribute('stroke'))))
      .size,
  ).toBe(2);
  await sample.click();
  await expect(tools.getByText(/Läktare · SS10/).first()).toBeVisible();
  await button(page, 'Jämför stort').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'SS10', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(dialog.getByRole('button', { name: /^Läktare/ })).toContainText('76,3');
  await dialog.getByRole('combobox', { name: 'Källa', exact: true }).selectOption('original');
  await dialog.getByLabel('Sök alfabet').fill('');
  await dialog.getByRole('combobox', { name: 'Stil', exact: true }).selectOption('Gotisk');
  await expect(dialog.getByRole('combobox', { name: 'Källa', exact: true })).toHaveValue('original');
  await expect(dialog.getByRole('button', { name: /^Spira/ })).toBeVisible();
  await expect(dialog.getByRole('img')).toHaveCount(1);
  await dialog.getByRole('checkbox', { name: /Jämför två bokstavshöjder/ }).check();
  await expect(dialog.getByRole('img')).toHaveCount(2);
  const large = dialog.getByRole('button', { name: /^Spira · Gotisk · Stor/ });
  await expect(large).toContainText('Ø 3,43');
  await large.click();
  await expect(tools.getByText('Spira · SS10 · Stor', { exact: true })).toBeVisible();
});

test('a failed font download can be retried without a reload', async ({ page }) => {
  const tools = panel(page);
  let attempts = 0,
    allow = false;
  await page.route('**/api/outline-fonts/archivo-black*', (route) => {
    attempts++;
    return allow ? route.continue() : route.abort();
  });
  await tools.getByLabel('Din text', { exact: true }).fill('Nova');
  await button(page, 'Lägg till text').click();
  await expect(tools.getByRole('alert')).toContainText(/Försök igen/);
  const before = attempts;
  allow = true;
  await button(page, 'Lägg till text').click();
  await expect.poll(() => attempts).toBeGreaterThan(before);
  await expect(tools.getByRole('alert').filter({ hasText: /Försök igen/ })).toHaveCount(0);
});
