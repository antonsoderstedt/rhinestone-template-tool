import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';

async function visit(page: Page) {
  await page.route('**/_atelier/status', (r) => r.fulfill({ json: { text: false, image: false } }));
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await expect(page.getByRole('application')).toBeVisible();
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();

test('a dot image goes directly to editable stones without model calls', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/_atelier/') && request.method() === 'POST') calls.push(request.url());
  });
  await visit(page);
  const w = 730,
    raw = Buffer.alloc(w * w);
  for (let row = 0; row < 15; row++)
    for (let col = 0; col < 20; col++) {
      for (let y = -2; y <= 2; y++)
        for (let x = -2; x <= 2; x++)
          if (x * x + y * y <= 4) raw[(row * 34 + 44 + y) * w + 27 + 34 * col + x] = 255;
    }
  const buffer = await sharp(raw, { raw: { width: w, height: w, channels: 1 } })
    .png()
    .toBuffer();
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'punkter.png', mimeType: 'image/png', buffer });
  await button(page, 'Gör om min bild till strass').click();
  await expect(button(page, 'Befintliga prickar')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/Minsta stensteg i förslaget/).first()).toBeVisible();
  await expect(page.getByText(/300 stenar SS6/)).toBeVisible();
  // The compact 60 mm proposal fits the jeans. Exercise the transfer
  // workflow with the large original instead of depending on a collision.
  const original = page.getByRole('button', { name: /^Originalskala/ });
  await original.click();
  await expect(original).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Fortsätt utanför vald yta').click();
  await button(page, 'Lägg till på plagget').click();
  await button(page, 'Öppna på ny T-shirt').click();
  await expect(page.getByText('Sparat lokalt')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Projektnamn')).toHaveValue(/punkter/);
  await button(page, 'Exportera').click();
  await expect(page.getByRole('dialog').getByText(/Geometrin kontrollerad/)).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Hämta provmallar/ }).click(),
  ]);
  expect(await file.failure()).toBeNull();
  expect(calls).toEqual([]);
});

test('AI is available from the canvas while the offline tools work alone', async ({ page }) => {
  await visit(page);
  await button(page, 'Skapa med AI').click();
  await expect(button(page, 'Fri AI-bild')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'Skapa AI-bild och strassförslag')).toBeDisabled();
  await button(page, 'Strassmotiv').click();
  await page.getByRole('textbox', { name: 'Din idé' }).fill('en fjäril');
  await button(page, 'Skapa strassförslag').click();
  await expect(button(page, 'Lägg till på plagget')).toBeVisible();
  await button(page, 'Stäng verktyg').click();
  await button(page, 'Projekt').click();
  await button(page, 'Nytt projekt').click();
  await button(page, 'Former').click();
  await button(page, 'Hjärta').click();
  await expect(page.getByText('Lager · 1')).toBeVisible();
  await button(page, 'Ångra').click();
  await expect(page.getByText('Lager · 0')).toBeVisible();
  await button(page, 'Gör om').click();
  await expect(page.getByText('Lager · 1')).toBeVisible();
});

test('narrow screen can exit drawing mode, save and open the layer panel', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await visit(page);
  await button(page, 'Rita').click();
  await button(page, 'Rita på plagget').click();
  await page.getByRole('application').click({ position: { x: 100, y: 280 } });
  await button(page, 'Klar med penseln').click();
  await button(page, 'Lager').click();
  await expect(page.getByText('Lager · 5')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});
