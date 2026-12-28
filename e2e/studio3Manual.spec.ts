import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
async function start(page: Page) {
  const posts: string[] = [];
  page.on('request', (req) => {
    if (req.url().includes('/_atelier/') && req.method() === 'POST') posts.push(req.url());
  });
  await page.route('**/_atelier/status', (route) => route.fulfill({ json: { text: false, image: false } }));
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await button(page, 'Projekt').click();
  await page.getByRole('checkbox', { name: 'Visa Crystal på arbetsytan' }).uncheck();
  await expect(button(page, 'Crystal')).toHaveCount(0);
  return posts;
}

test('two-sided preview rotates independently of the physical design and saves a PNG', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Headless GL requires the Chromium software renderer.');
  // The runner renders both high-resolution PNGs in software.
  if (process.env.CI) test.setTimeout(120_000);
  const posts = await start(page);
  await button(page, 'Plagg').click();
  await button(page, 'Hoodie').click();
  await button(page, 'Vrid plagget i 3D').click();
  const dialog = page.getByRole('dialog');
  const slider = dialog.getByRole('slider', { name: 'Vrid plagget' });
  const save = button(page, 'Spara PNG');
  await expect(save).toBeEnabled({ timeout: 40000 });
  await expect(slider).toBeVisible();
  await expect(dialog).toContainText('472 stenar');
  await expect(dialog).not.toContainText(/syns inte i vyn/);
  const inspect = dialog.getByLabel('Närbild och kameravinkel');
  for (const angle of [0, 90, 180, 270, 180]) {
    await inspect.selectOption('angle-' + angle);
    await expect(dialog.getByText(angle + '°', { exact: true }).first()).toBeVisible();
  }
  await inspect.selectOption('armL');
  await expect(dialog.getByRole('button', { name: 'Zooma ut' })).toBeEnabled();
  await inspect.selectOption('angle-180');
  const cloth = dialog.getByLabel('Tygfall', { exact: true });
  await expect(cloth).toHaveValue('35');
  await cloth.press('End');
  await expect(cloth).toHaveValue('100');
  await slider.press('Home');
  await expect(dialog.getByRole('button', { name: 'Fram', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(dialog).toContainText('Inga synliga motiv');
  await expect(button(page, 'Detalj')).toBeDisabled();
  const canvas = dialog.locator('canvas');
  await canvas.press('ArrowLeft');
  await expect(slider).not.toHaveValue('-180');
  await dialog.getByRole('button', { name: 'Bak', exact: true }).click();
  await button(page, 'Detalj').click();
  await button(page, 'Tyg i rörelse').click();
  await button(page, 'Tyg i rörelse').click();
  const [file] = await Promise.all([page.waitForEvent('download'), save.click()]);
  expect(file.suggestedFilename()).toMatch(/-bak-3d\.png$/);
  expect((await sharp(await file.path()).metadata()).width).toBe(2560);
  await page.route('**/studio3-fabric/crepe_satin.jpg', (route) => route.abort());
  const textile = dialog.getByLabel('Tyg i 3D');
  await textile.selectOption('satin');
  await expect(dialog).toContainText('förenklad tygstruktur');
  await expect(save).toBeEnabled();
  await textile.selectOption('denim');
  await expect(save).toBeEnabled();
  await expect(dialog).not.toContainText('förenklad tygstruktur');
  const [pair] = await Promise.all([page.waitForEvent('download'), button(page, 'Fram + bak').click()]);
  expect(pair.suggestedFilename()).toMatch(/-fram-och-bak-3d\.png$/);
  const picture = sharp(await pair.path());
  expect(await picture.metadata()).toMatchObject({ width: 3200, height: 1920 });
  const side = (left: number) =>
    picture.clone().extract({ left, top: 0, width: 1600, height: 1920 }).resize(40).raw().toBuffer();
  const [front, back] = await Promise.all([side(0), side(1600)]);
  expect(front.equals(back)).toBe(false);
  for (const pixels of [front, back]) expect(Math.max(...pixels) - Math.min(...pixels)).toBeGreaterThan(60);
  await expect(dialog).toContainText('472 stenar');
  await button(page, 'Stäng').click();
  await button(page, 'Ångra').click();
  await expect(button(page, 'Jeans · raka')).toHaveAttribute('aria-pressed', 'true');
  expect(posts).toEqual([]);
});

test('arrange, move, save and reopen a group with Crystal disabled', async ({ page }) => {
  const posts = await start(page);
  await button(page, 'Ordna').click();
  await button(page, 'Markera alla').click();
  await button(page, 'Gruppera').click();
  await page.getByLabel('Höger (mm)', { exact: true }).fill('1');
  await page.getByLabel('Höger (mm)', { exact: true }).press('Enter');
  await button(page, 'Flytta valda lager').click();
  await expect(page.getByText('Sparat lokalt')).toBeVisible();
  await page.reload();
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await expect(button(page, 'Crystal')).toHaveCount(0);
  await button(page, 'Ordna').click();
  await expect(button(page, 'Dela upp')).toBeEnabled();
  await expect(page.getByText('4 av 4 lager')).toBeVisible();
  await button(page, 'Exportera').click();
  await expect(
    page
      .getByRole('dialog')
      .getByText(/Geometrin kontrollerad/)
      .first()
  ).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Hämta provmallar/ }).click(),
  ]);
  expect(await file.failure()).toBeNull();
  expect(posts).toEqual([]);
});

test('no WebGL and no private pack still gives an offline preview and a working editor on a small screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/design-library/studio2/pack.json', (r) => r.fulfill({ json: { wearAssets: {} } }));
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (type: string, ...args: unknown[]) {
        if (type.includes('webgl')) return null;
        return Reflect.apply(get, this, [type, ...args]);
      },
    });
  });
  const posts = await start(page);
  await button(page, 'Plagg').click();
  await button(page, 'Vrid plagget i 3D').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/3D kunde inte visas/)).toBeVisible({ timeout: 25000 });
  await expect(dialog.getByRole('button', { name: 'Foto', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(button(page, 'Spara PNG')).toBeEnabled();
  await expect(dialog.locator('canvas')).toBeVisible();
  const light = dialog.getByRole('button', { name: 'Visa ljusinställningar' });
  await expect(light).toHaveAttribute('aria-expanded', 'false');
  await light.click();
  await expect(dialog.getByRole('slider', { name: /Ljusvinkel/ })).toBeVisible();
  await button(page, 'Dölj ljusinställningar').click();
  expect(await dialog.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThan(2);
  await button(page, 'Stäng').click();
  await button(page, 'Rita').click();
  await expect(button(page, 'Rita på plagget')).toBeVisible();
  expect(posts).toEqual([]);
});
