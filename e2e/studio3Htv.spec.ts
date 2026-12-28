import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });
test('HTV → Passning → Kombinera keeps the reviewed source and the right local project', async ({
  page,
  context,
}) => {
  await context.route('**/_atelier/status', (route) =>
    route.fulfill({ json: { text: false, image: false, vision: false } }),
  );
  await context.route('**/api/sync/**', (route) => route.fulfill({ status: 404 }));
  await context.route('**/_studio3/ready', (route) => route.fulfill({ status: 503 }));
  await page.goto('/htv/');
  await button(page, 'Hexagon').click();
  await button(page, 'Save').click();
  await expect(page.getByText('HTV design saved to My Designs.')).toBeVisible();
  const id = new URL(page.url()).searchParams.get('designId');
  expect(id).toBeTruthy();
  await page.getByRole('link', { name: /Align in Studio 3/ }).click();
  await button(page, 'Kontrollera kopian').click();
  await button(page, 'Lägg till lager').click();
  await expect(page.getByText(/Kopian finns nu/)).toBeVisible();
  await expect(button(page, /Hämta provpaket/)).toBeEnabled();

  const source = await context.newPage();
  await source.goto('/workspace/');
  const recent = source.locator('a[data-studio="htv"]');
  await expect(recent).toHaveAttribute('href', new RegExp('designId=' + id + '$'));
  await recent.click();
  await expect(source.locator('[data-htv-layer]')).toHaveCount(1);
  await source.locator('[data-htv-layer]').first().click();
  await source.getByTitle(/^Red \(generic/).click();
  await button(source, 'Save').click();
  await expect(source.getByText('HTV design saved to My Designs.')).toBeVisible();
  const current = await source.evaluate(
    () => JSON.parse(localStorage.getItem('rhinestone-workspace-vault')!).htvDesigns[0],
  );
  expect(current.designId).toBe(id);
  expect(current.snapshot.layers[0].colorId).toBe('red');
  await page.bringToFront();
  await expect(button(page, /Hämta provpaket/)).toBeDisabled();
  await button(page, 'Jämför med sparad HTV').click();
  await expect(page.getByRole('img', { name: 'Ny HTV-version' }).locator('path')).toHaveAttribute(
    'fill',
    /#c22a2a/i,
  );
  await button(page, 'Avbryt uppdatering').click();
  await expect(button(page, /Hämta provpaket/)).toBeDisabled();
  await button(page, 'Jämför med sparad HTV').click();
  await button(page, 'Uppdatera HTV-kopian').click();
  await expect(button(page, /Hämta provpaket/)).toBeEnabled();
  await page.getByLabel('Skäryta för flock').selectOption('590');
  await expect(page.getByText('Sparat lokalt', { exact: true })).toBeVisible();
  await button(page, 'Öppna i Kombinera').click();
  await expect(page).toHaveURL(
    (url) => url.pathname.startsWith('/combine') && !!url.searchParams.get('revision'),
  );
  const key = new URL(page.url()).searchParams.get('studio3');
  await expect(page.getByLabel('Skäryta för flock')).toHaveValue('590');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, /Hämta provpaket/).click(),
  ]);
  const files = unzipSync(await readFile(await download.path()));
  expect(strFromU8(files['PASSNING.txt'])).toContain('290 × 590 mm');
  expect(Object.keys(files).some((name) => name.endsWith('/vinyl/PROV-speglad-c22a2a.svg'))).toBe(true);
  await page.goto('/workspace/');
  if (await page.locator('a[href*="tool=projects"]').count()) {
    await page.locator('a[href*="studio3"][href*="project=' + key + '"]').click();
    await expect(page).toHaveURL((url) => url.searchParams.get('project') === key);
    await expect(page.getByRole('application')).toBeVisible();
  }
});

test('Papercraft keeps the 100 mm scale check and paper operations out of the SS6 files', async ({ page }) => {
  await page.goto('/papercraft/');
  await page.getByText('Rhinestone alignment trial', { exact: true }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Download SS6 trial · ZIP').click(),
  ]);
  const files = unzipSync(await readFile(await download.path()));
  expect(strFromU8(files['kontroll-100mm.svg'])).toContain('width="100" height="100"');
  expect(strFromU8(files['montering.pdf'])).toMatch(/^%PDF/);
  expect(files['sida-1/skar.svg']).toBeTruthy();
  expect(files['sida-1/vik.svg']).toBeTruthy();
  const sheets = Object.keys(files).filter((name) => name.includes('/flock/'));
  expect(sheets.length).toBeGreaterThan(0);
  for (const sheet of sheets) {
    expect(strFromU8(files[sheet])).toContain('<circle');
    expect(strFromU8(files[sheet])).not.toContain('<path');
  }
});
