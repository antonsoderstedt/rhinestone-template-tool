import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';
import { makeText } from '../app/studio3/lettering';
import { bounds } from '../app/studio3/project';

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).first();
async function start(page: Page) {
  await page.route('**/_atelier/status', (r) => r.fulfill({ json: { text: false, image: false } }));
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await button(page, 'Projekt').click();
  await button(page, 'Nytt projekt').click();
  await button(page, 'Text').click();
  await page.getByRole('textbox', { name: 'Din text' }).first().fill('Habibi');
}

test('finds a local script from a crop and edits the word on a path after reloading', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/_atelier')) calls.push(r.url());
  });
  await start(page);
  const rings = (await makeText('Habibi', 160, 'pacifico')).rings!;
  const { h } = bounds(rings.flat());
  const d = rings.map((r) => 'M' + r.map((p) => p.x + ',' + p.y).join(' ') + 'Z').join(' ');
  const png = await sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="660" height="300" viewBox="-90 ' +
        (-h / 2 - 6) +
        ' 180 ' +
        (h + 12) +
        '"><path d="' +
        d +
        '" fill="#111" fill-rule="evenodd"/></svg>',
    ),
  )
    .png()
    .toBuffer();
  await page.getByText('Matcha från foto', { exact: true }).first().click();
  await page
    .getByLabel('Foto av text')
    .first()
    .setInputFiles({ name: 'namn.png', mimeType: 'image/png', buffer: png });
  await button(page, '1. Pacifico').click();
  await expect(page.getByRole('combobox', { name: 'Typsnitt', exact: true }).first()).toHaveValue('pacifico');
  await page.getByText('Matcha från foto', { exact: true }).first().click();
  await page.getByText('Rita en textbana', { exact: true }).first().click();
  const pad = page.getByLabel('Rita textbana').first();
  const b = await pad.boundingBox();
  if (!b) throw Error('Saknar ritplatta');
  await page.mouse.move(b.x + b.width * 0.08, b.y + b.height * 0.54);
  await page.mouse.down();
  // A moving panel cannot change the coordinate frame mid-gesture.
  await pad.evaluate((el) => {
    el.style.transform = 'translateY(40px)';
  });
  for (let i = 1; i <= 32; i++)
    await page.mouse.move(
      b.x + b.width * (0.08 + (0.84 * i) / 32),
      b.y + b.height * (0.54 - 0.08 * Math.sin((i * Math.PI) / 32)),
    );
  await page.mouse.up();
  await pad.evaluate((el) => {
    el.style.removeProperty('transform');
  });
  await expect(page.getByText('Ändra textbana', { exact: true }).first()).toBeVisible();
  await expect(page.getByLabel('Förhandsvisning av Habibi').first()).toBeVisible();
  await button(page, 'Lägg till text').click();
  await expect(page.getByText('Lager · 1')).toBeVisible();
  await expect(page.getByText('Sparat lokalt')).toBeVisible();
  await page.reload();
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  const layers = page.getByLabel('Lager och egenskaper');
  await layers.getByRole('button', { name: /^Habibi.*Vinyl/ }).click();
  await layers.getByText('Redigera text', { exact: true }).click();
  await expect(layers.getByRole('combobox', { name: 'Typsnitt', exact: true })).toHaveValue('pacifico');
  await expect(layers.getByText('Ändra textbana', { exact: true })).toBeVisible();
  await layers.getByRole('textbox', { name: 'Din text' }).fill('Hanna');
  await button(page, 'Uppdatera text').click();
  await expect(layers.getByRole('heading', { name: 'Hanna', exact: true })).toBeVisible();
  await expect(layers.getByRole('button', { name: 'Hanna Vinyl' })).toBeVisible();
  expect(calls).toEqual([]);
});
test('text paths work on a narrow screen without a mouse', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await start(page);
  await page.getByText('Rita en textbana', { exact: true }).first().click();
  const pad = page.getByLabel('Rita textbana').first();
  await pad.focus();
  for (let i = 0; i < 5; i++) await pad.press('ArrowDown');
  await pad.press('Enter');
  await expect(button(page, 'Byt riktning')).toBeVisible();
  await expect(page.getByLabel('Förhandsvisning av Habibi').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await button(page, 'Ta bort textbanan').click();
  await expect(page.getByText('Rita en textbana', { exact: true }).first()).toBeVisible();
});
