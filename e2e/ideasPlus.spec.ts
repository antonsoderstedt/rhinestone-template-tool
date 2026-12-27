import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';

async function visit(page: Page) {
  await page.route('**/_atelier/status', (r) => r.fulfill({ json: { text: false, image: false } }));
  await page.route('**/design-library/studio2/catalog.json', (r) =>
    r.fulfill({ json: { version: 1, designs: [] } }),
  );
  await page.goto('/studio3/');
  await expect(page.getByRole('application')).toBeVisible();
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
}
function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true }).first();
}
async function transparentImage() {
  const width = 128,
    height = 168;
  const data = Buffer.alloc(width * height * 4);
  for (let y = 22; y < 142; y++)
    for (let x = 24; x < 100; x++) {
      if (x >= 50 && x < 70 && y >= 55 && y < 102) continue;
      data.fill(255, 4 * (x + y * width), 4 * (1 + x + y * width));
    }
  const buffer = await sharp(data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
  return { name: 'Vit ros.png', mimeType: 'image/png', buffer };
}
test('local inspirations survive reload and stay private when reused on the canvas', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', (req) => {
    if (req.url().includes('/_atelier/') && req.method() === 'POST') calls.push(req.url());
  });
  await visit(page);
  await button(page, 'Bibliotek').click();
  await button(page, 'Inspiration').click();
  await expect(button(page, 'Spara bilder lokalt')).toBeEnabled();
  await page.getByLabel('Välj inspirationsbilder').setInputFiles(await transparentImage());
  await button(page, 'Öppna Vit ros').click();
  await page.getByLabel('Samling', { exact: true }).fill('Sommar');
  await page.getByRole('textbox', { name: 'Taggar', exact: true }).fill('strass, ficka');
  await button(page, 'Spara ändringar').click();
  await expect(page.getByText('Ändringar sparade', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await button(page, 'Bibliotek').click();
  await button(page, 'Inspiration').click();
  await page.getByRole('searchbox', { name: 'Sök inspiration' }).fill('ficka');
  await button(page, 'Öppna Vit ros').click();
  await button(page, 'Använd för strass').click();
  await button(page, 'Gör om min bild till strass').click();
  await expect(page.getByLabel('Invertera · välj ljusa partier')).toBeChecked();
  await button(page, 'Jämför tre förslag').click();
  await button(page, 'Kontur').click();
  await expect(button(page, 'Lägg till på plagget')).toBeEnabled();
  await button(page, 'Bibliotek').click();
  await button(page, 'Inspiration').click();
  await button(page, 'Öppna Vit ros').click();
  await button(page, 'Använd som AI-referens').click();
  await expect(page.getByText('Din referens', { exact: true })).toBeVisible();
  await expect(button(page, 'Skapa ny AI-bild från min bild')).toBeDisabled();
  await button(page, 'Bibliotek').click();
  await button(page, 'Inspiration').click();
  await button(page, 'Öppna Vit ros').click();
  await button(page, 'Ta bort från Inspiration').click();
  await button(page, 'Ta bort kopian').click();
  await expect(button(page, 'Öppna Vit ros')).toHaveCount(0);
  expect(calls).toEqual([]);
});

test('a corrected copy and a different local upload form an editable pair without generation', async ({
  page,
}) => {
  const calls: string[] = [];
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().includes('/_atelier/')) calls.push(req.url());
  });
  await visit(page);
  const upload = page.locator('input[type=file][aria-label="Välj bild"]').first();
  const file = await transparentImage();
  await upload.setInputFiles(file);
  await button(page, 'Räta upp och beskär').click();
  const dialog = page.getByRole('dialog', { name: 'Räta upp och beskär' });
  await dialog.getByRole('button', { name: 'Övre vänstra hörnet' }).press('Shift+ArrowRight');
  await dialog.getByLabel('Bredd (mm)', { exact: true }).fill('80');
  await dialog.getByLabel('Höjd (mm)', { exact: true }).fill('110');
  await button(page, 'Förhandsvisa kopia').click();
  await expect(dialog.getByRole('img', { name: 'Upprätad kopia' })).toBeVisible();
  await button(page, 'Använd kopian').click();
  await button(page, 'Gör om min bild till strass').click();
  await expect(page.getByLabel('Bildbredd (mm)', { exact: true })).toHaveValue('80');
  await button(page, 'Kombinera med en annan bild').click();
  await upload.setInputFiles({
    ...file,
    name: 'Blomma.png',
    buffer: await sharp(file.buffer).rotate(90).png().toBuffer(),
  });
  await button(page, 'Gör om min bild till strass').click();
  await button(page, 'Granska bildparet').click();
  await button(page, 'Byt ordning').click();
  await button(page, 'Ovanför varandra').click();
  await expect(button(page, 'Ovanför varandra')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'Lägg till båda lagren')).toBeEnabled();
  await expect(page.getByRole('img', { name: 'Strassförslag · Bildpar' })).toBeVisible();
  await button(page, 'Avbryt bildpar').click();
  await expect(button(page, 'Granska bildparet')).toHaveCount(0);
  expect(calls).toEqual([]);
});
test('an outdated favourite cannot overwrite metadata changed in another tab', async ({ page, context }) => {
  await visit(page);
  const library = async (p: Page) => {
    await button(p, 'Bibliotek').click();
    await button(p, 'Inspiration').click();
    await expect(button(p, 'Spara bilder lokalt')).toBeEnabled();
  };
  await library(page);
  await page.getByLabel('Välj inspirationsbilder').setInputFiles(await transparentImage());
  await expect(button(page, 'Öppna Vit ros')).toBeVisible();
  const other = await context.newPage();
  await visit(other);
  await library(other);
  await button(other, 'Öppna Vit ros').click();
  await other.getByLabel('Namn', { exact: true }).fill('Ny titel');
  await button(other, 'Spara ändringar').click();
  await expect(button(other, 'Öppna Ny titel')).toBeVisible();
  await other.close();
  await button(page, 'Favorit · Vit ros').click();
  await expect(page.getByText(/Bilden har ändrats i en annan flik/)).toBeVisible();
  await page.reload();
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await library(page);
  await expect(button(page, 'Öppna Ny titel')).toBeVisible();
});

test('adds both motifs as independent layers and removes both in a single undo', async ({ page }) => {
  await visit(page);
  await button(page, 'Projekt').click();
  await button(page, 'Nytt projekt').click();
  await expect(page.getByRole('heading', { name: 'Lager · 0' })).toBeVisible();
  await button(page, 'Egen bild').click();
  const upload = page.locator('input[type=file][aria-label="Välj bild"]').first();
  const file = await transparentImage();
  await upload.setInputFiles(file);
  await button(page, 'Gör om min bild till strass').click();
  await page.getByLabel('Bildbredd (mm)', { exact: true }).fill('64');
  await button(page, 'Kombinera med en annan bild').click();
  await upload.setInputFiles({
    ...file,
    name: 'Blomma.png',
    buffer: await sharp(file.buffer).rotate(90).png().toBuffer(),
  });
  await button(page, 'Gör om min bild till strass').click();
  await page.getByLabel('Bildbredd (mm)', { exact: true }).fill('72');
  await button(page, 'Granska bildparet').click();
  await button(page, 'Lägg till båda lagren').click();
  await expect(page.getByRole('heading', { name: 'Lager · 2' })).toBeVisible();
  await button(page, 'Ångra').click();
  await expect(page.getByRole('heading', { name: 'Lager · 0' })).toBeVisible();
});
