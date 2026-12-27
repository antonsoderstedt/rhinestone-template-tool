import { expect, test } from './fixtures';
import { watchErrors } from './helpers';

const STUDIO = ['/', '/rhinestone/', '/studio3/'];
const ARCHIVE = '/rhinestone/studio/';
const PAGES = ['/workspace/', '/rhinestone/recover/', '/garment/', '/htv/', '/papercraft/', '/papercraft/draw/', '/fonts/', '/admin/'];

test.describe('every page opens without an error', () => {
  for (const path of [...STUDIO, ARCHIVE, ...PAGES]) {
    test(path, async ({ page }) => {
      const errors = watchErrors(page);
      // A local Worker has no inference process. Match the offline Mac response
      // used by the Studio 3 workflow tests and keep watching all page errors.
      if (STUDIO.includes(path)) await page.route('**/_atelier/status', route =>
        route.fulfill({ json: { image: false, text: false, vision: false } }));
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      if (STUDIO.includes(path)) {
        await expect(page).toHaveURL(/\/studio3\/?$/);
        await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
        await expect(page.getByRole('application')).toBeVisible();
        await expect(page.locator('iframe[title="Rhinestone Studio 2.0"]')).toHaveCount(0);
        expect(errors).toEqual([]);
        return;
      }
      // Not `networkidle`: a page that keeps loading fonts in the background never reaches it. A moment is enough to catch what the page throws as it starts.
      await page.waitForTimeout(1500);
      await expect(page.locator('main, [role=main], body').first()).toBeVisible();
      if (path === ARCHIVE) {
        const editor = page.frameLocator('iframe[title="Rhinestone Studio 2.0"]');
        const home = editor.locator('#dialog.home20');
        await expect(home).toBeVisible({ timeout: 15000 });
        await expect(home).toHaveAccessibleName('Rhinestone Studio 2.0');
        const tools = home.getByRole('link', { name: 'Fler verktyg', exact: true });
        await expect(tools).toBeVisible();
        await expect(tools).toHaveAttribute('href', '/workspace/');
        await home.locator('[data-act=resume20]').first().click();
        await expect(home).toBeHidden();
        await expect(editor.locator('#canvas')).toBeVisible();
      } else {
        expect(await page.title()).toBe('Rhinestone Template Tool');
        if (path === '/workspace/') await expect(page.getByRole('heading', { name: 'What do you want to make?' })).toBeVisible();
      }
      expect(errors).toEqual([]);
    });
  }
});

test('the Worker routes answer on the real build', async ({ request }) => {
  for (const path of ['/api/site/meta', '/api/track/config', '/api/library/overlay', '/api/catalog/templates', '/api/sync/manifest', '/api/admin/stats']) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
});

test('the studio offers recovery when its script is unreachable', async ({ page }) => {
  await page.route('**/studio-runtime/editor.js', route => route.abort());
  await page.goto(ARCHIVE);
  const retry = page.getByRole('button', { name: 'Försök igen' });
  await expect(retry).toBeVisible({ timeout: 25000 });
  await expect(page.getByRole('link', { name: 'Öppna sparade projekt' })).toHaveAttribute('href', '/designs/');
  await page.unroute('**/studio-runtime/editor.js');
  await retry.click();
  await expect(page.frameLocator('iframe[title="Rhinestone Studio 2.0"]').locator('#dialog.home20')).toBeVisible();
  await expect(retry).toHaveCount(0);
});
