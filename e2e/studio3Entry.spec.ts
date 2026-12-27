import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/_atelier/status', route => route.fulfill({ json: { text: false, image: false, vision: false } }));
  await page.route('**/api/sync/**', route => route.fulfill({ status: 404 }));
  await page.route('**/_studio3/ready', route => route.fulfill({ status: 503 }));
});

test('a direct Crystal launch saves the first conversation with its new draft', async ({ page }) => {
  await page.goto('/studio3/?tool=crystal');
  const question = 'Hur skriver jag text längs en kurva?';
  const message = page.locator('#crystal-message');
  await message.fill(question);
  await message.press('Enter');
  const journal = page.locator('summary').filter({ hasText: 'Samtal och skisser (1)' });
  await expect(journal).toBeVisible();
  await page.goto('/studio3/?tool=crystal');
  await journal.click();
  await expect(page.getByRole('button', { name: question, exact: true })).toBeVisible();
});

test('a denied draft store preserves an explicit project link and leaves standalone tools usable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() { throw new DOMException('Storage denied', 'SecurityError'); },
    });
  });
  await page.goto('/studio3/?project=old%2Bkey&tool=crystal');
  await expect(page.getByRole('heading', { name: 'Mina projekt' })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Lokala projekt kunde inte läsas' })).toBeVisible();
  await expect(page).toHaveURL(/\?project=old%2Bkey&tool=crystal$/);
  await expect(page.locator('#crystal-message')).toHaveCount(0);
  await page.goto('/studio3/?tool=crystal');
  await expect(page.locator('#crystal-message')).toBeEditable();
  await expect(page.getByRole('button', { name: /Kunde inte spara/ })).toBeVisible();
});
