import { test, expect, type Page } from '@playwright/test';

const toolbar = (page: Page) => page.getByRole('region', { name: 'Verktyg för markeringen' });
const dialog = (page: Page) => page.locator('dialog[open]');
async function choose(page: Page, name: string) {
  const bar = toolbar(page);
  const action = bar.getByRole('button', { name, exact: true });
  if (await action.isVisible()) return action.click();
  await bar.getByRole('button', { name: 'Fler verktyg' }).click();
  await dialog(page).getByRole('button', { name, exact: true }).click();
}
async function apply(page: Page) {
  await dialog(page).getByRole('button', { name: 'Använd', exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('studio3.showCrystal', 'false'));
  await page.route('**/_atelier/**', (r) => r.abort());
  await page.goto('/studio3/?tool=projects');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await page.getByRole('button', { name: 'Nytt projekt', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Verktyg', exact: true })
    .getByRole('button', { name: 'Text', exact: true })
    .click();
});

test('text tools follow the selection, commit one change per drag and keep the same values on mobile', async ({
  page,
}) => {
  const panel = page.locator('#studio-tool-panel');
  await panel.getByLabel('Din text', { exact: true }).first().fill('LOVE');
  await panel.getByRole('button', { name: 'Lägg till text', exact: true }).click();
  await expect(toolbar(page).getByRole('button', { name: 'Redigera text' })).toBeVisible();
  await choose(page, 'Böj');
  const slider = dialog(page).getByRole('slider', { name: 'Böjning', exact: true });
  const before = await slider.inputValue();
  await slider.fill('15');
  await slider.fill('20');
  await apply(page);
  await page.getByRole('button', { name: 'Ångra', exact: true }).first().click();
  await choose(page, 'Böj');
  await expect(slider).toHaveValue(before);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Gör om', exact: true }).first().click();
  await panel.getByRole('button', { name: 'Stäng verktyg' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(toolbar(page).getByRole('button', { name: 'Fler verktyg' })).toBeVisible();
  await choose(page, 'Böj');
  await expect(slider).toHaveValue('20');
  const degrees = dialog(page).getByRole('spinbutton');
  await degrees.fill('');
  await degrees.pressSequentially('-12');
  await degrees.press('Enter');
  await expect(slider).toHaveValue('-12');
  await apply(page);
  await choose(page, 'Färg');
  const hue = dialog(page).getByRole('slider', { name: 'Nyans' });
  await hue.fill('120');
  await apply(page);
  await choose(page, 'Färg');
  await expect(hue).toHaveValue('120');
  await page.keyboard.press('Escape');
  await choose(page, 'Avstånd');
  await expect(dialog(page).getByRole('slider', { name: 'Teckenavstånd' })).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
