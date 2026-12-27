import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { readDownload } from './helpers';

test('Studio 3 private archive round-trips a text layer while preserving the newer local draft', async ({ page, baseURL }) => {
  // Only run writes against the local Worker and its disposable D1.
  expect(new URL(baseURL!).origin).toMatch(/^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/);
  await page.goto('/studio3/?tool=projects');
  expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
  if (['3031', '3033'].includes(new URL(page.url()).port)) {
    await expect(page.getByRole('button', { name: 'Nytt projekt', exact: true })).toBeVisible();
    await expect(page.getByText('Privata projektkopior', { exact: true })).toHaveCount(0);
    return;
  }
  const title = 'Åsa ' + randomUUID().slice(0, 8);
  const name = page.getByLabel('Projektnamn');
  const button = (label: string) => page.getByRole('button', { name: label, exact: true }).first();
  await button('Nytt projekt').click();
  await name.fill(title);
  await button('Text').click();
  await page.getByLabel('Din text', { exact: true }).first().fill('Selma');
  await button('Lägg till text').click();
  await expect(page.getByText('Lager · 1')).toBeVisible();
  await button('Projekt').click();
  await page.getByText('Privata projektkopior', { exact: true }).click();
  await button('Spara privat kopia').click();
  const saved = page.getByText('Sparad och kontrollerad · ' + title);
  await expect(saved).toBeVisible();
  await name.fill(title + ' redigerad');
  await expect(saved).toHaveCount(0);
  await button('Visa sparade kopior').click();
  const copies = page.getByLabel('Kopia i webbarkivet');
  const option = copies.locator('option').filter({ hasText: title });
  await expect(option).toHaveCount(1);
  await copies.selectOption((await option.getAttribute('value'))!);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...data: Parameters<typeof put>) {
      if (this.name === 'looks' && data[0]?.project?.name?.endsWith(' · återställd')) {
        IDBObjectStore.prototype.put = put;
        this.transaction.abort();
      }
      return put.apply(this, data);
    };
  });
  await button('Öppna som ny kopia').click();
  await expect(page.getByText(/Kunde inte spara det nya projektet lokalt/).first()).toBeVisible();
  await expect(name).toHaveValue(title + ' redigerad');
  await button('Öppna som ny kopia').click();
  await expect(name).toHaveValue(title + ' · återställd');
  await expect(page.getByText('Sparat lokalt', { exact: true }).first()).toBeAttached();
  await button('Projekt').click();
  const [download] = await Promise.all([page.waitForEvent('download'), button('Spara projektfil').click()]);
  const file = JSON.parse(await readDownload(download));
  expect(file.name).toBe(title + ' · återställd');
  expect(file.layers).toHaveLength(1);
  expect(file.layers[0].text).toBe('Selma');
  expect(file.layers[0].rings.length).toBeGreaterThan(0);
  await page.getByRole('button', { name: new RegExp('^' + title + ' redigerad') }).click();
  await expect(name).toHaveValue(title + ' redigerad');
});
