import { test, expect, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';

async function studio(page: Page) {
  await page.route('**/_atelier/status', r => r.fulfill({ json: { text: false, image: false } }));
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await expect(page.getByRole('application')).toBeVisible();
}

test('production keeps stock local and trial measurements opt-in', async ({ page }) => {
  await studio(page);
  const dialog = page.getByRole('dialog');
  const click = (name: string) => dialog.getByRole('button', { name, exact: true }).click();
  const enter = () => page.getByRole('button', { name: 'Exportera', exact: true }).click();
  await enter();
  await expect(dialog.getByText(/Geometrin kontrollerad/)).toBeVisible();
  await expect(dialog.getByRole('img', { name: /Placering ·/ })).toHaveCount(2);
  await click('Skärark');
  await expect(dialog.getByRole('button', { name: 'Hämta SVG · ark 1', exact: true })).toBeVisible();
  await click('Material & lager');
  const stock = dialog.getByLabel(/^I lager SS6/).first();
  await stock.fill('900');
  await stock.press('Tab');
  await click('Provskärning');
  const [cut] = await Promise.all([page.waitForEvent('download'), click('Hämta provbit SS6')]);
  const data = await readFile(await cut.path(), 'utf8');
  expect(data).toContain('uncalibrated-override');
  expect(data.match(/<circle\b/g)).toHaveLength(15);
  await dialog.getByLabel('Bäst passning SS6').selectOption('2.49');
  const apply = dialog.getByLabel(/Använd valda provmått/);
  await apply.check();
  await expect(dialog.getByText(/Provmått · SS6/)).toBeVisible();
  await click('Stäng');
  await enter();
  await click('Provskärning');
  await expect(dialog.getByLabel('Bäst passning SS6')).toHaveValue('2.49');
  await expect(apply).toBeChecked();
  await expect(dialog.getByText(/Provmått · SS6/)).toBeVisible();
  await click('Material & lager');
  await expect(stock).toHaveValue('900');
  await click('Stäng');
  await page.getByRole('button', { name: 'Projekt', exact: true }).first().click();
  await page.getByRole('button', { name: 'Nytt projekt', exact: true }).first().click();
  await page.getByRole('button', { name: 'Former', exact: true }).first().click();
  await page.getByRole('button', { name: 'Cirkel', exact: true }).first().click();
  await enter();
  await click('Provskärning');
  await expect(apply).not.toBeChecked();
});

test('front and back preview switch independently of the editor, including on narrow screens', async ({ page }) => {
  await studio(page);
  await page.getByRole('button', { name: 'Förhandsvisa', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const side = (name: string) => dialog.getByRole('group', { name: 'Plaggsida' }).getByRole('button', { name });
  await expect(side('Bak')).toHaveAttribute('aria-pressed', 'true');
  await side('Fram').click();
  await expect(dialog.locator('canvas')).toHaveAttribute('aria-label', /Fram/);
  await dialog.getByRole('button', { name: 'Stäng' }).click();
  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole('button', { name: 'Exportera', exact: true }).click();
  await dialog.getByRole('button', { name: 'Placering', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Bak', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('button', { name: /Hämta provmallar/ })).toBeVisible();
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test('a CSV of 25 names uses local text geometry, downloads editable projects and opens a copy', async ({ page }) => {
  await studio(page);
  const click = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  await click('Projekt');
  await click('Nytt projekt');
  await click('Text');
  await page.getByLabel('Din text', { exact: true }).first().fill('Selma');
  await click('Lägg till text');
  await expect(page.getByText('Lager · 1')).toBeVisible();
  await click('Exportera');
  await click('Namnlista');
  const names = ['Elsa', 'Sanna', 'Tina', 'Lova', 'Vera'];
  const csv = 'Namn;Nr\n' + Array.from({ length: 25 }, (_, i) => names[i % names.length] + ';' + i).join('\n');
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'lista.csv', mimeType: 'text/csv', buffer: Buffer.from(csv),
  });
  await expect(dialog.getByLabel('Namn eller CSV')).toHaveValue(csv);
  await click('Kontrollera namn');
  const getZip = dialog.getByRole('button', { name: /Hämta 25 projekt/ });
  await expect(getZip).toBeVisible({ timeout: 15000 });
  const [zip] = await Promise.all([page.waitForEvent('download'), getZip.click()]);
  const files = unzipSync(await readFile(await zip.path()));
  expect(Object.keys(files)).toHaveLength(25);
  const copy = JSON.parse(strFromU8(files['01-Elsa.studio3.json']));
  expect(copy.layers[0].text).toBe('Elsa');
  expect(copy.layers[0].rings.length).toBeGreaterThan(0);
  await dialog.getByRole('button', { name: 'Öppna Tina som kopia' }).first().click();
  await expect(page.getByLabel('Projektnamn')).toHaveValue(/^Tina/);
  await expect(page.getByText('Sparat lokalt')).toBeVisible();
});
