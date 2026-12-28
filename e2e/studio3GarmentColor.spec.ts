import { test, expect, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();

// Measure the rendered fabric, not just the input's value or pressed state.
async function pixels(area: Locator, channel: number) {
  const data = await sharp(await area.screenshot())
    .removeAlpha()
    .raw()
    .toBuffer();
  let total = 0;
  for (let i = 0; i < data.length; i += 3) {
    const other = Math.max(data[i + ((channel + 1) % 3)], data[i + ((channel + 2) % 3)]);
    if (data[i + channel] > other + 65) total++;
  }
  return total;
}

test('garment colour is visible in the wardrobe and on either side, undoable and saved', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.route('**/_atelier/status', (r) => r.fulfill({ json: { text: false, image: false } }));
  await page.route('**/_studio3/archive*', (r) => r.fulfill({ json: { healthy: true, rows: [] } }));
  await page.goto('/studio3?tool=garment');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  const panel = page.getByLabel('Verktygspanel', { exact: true });
  const stage = page.getByLabel('Arbetsyta', { exact: true });
  const custom = panel.getByLabel('Egen plaggfärg');
  await expect(custom).toBeInViewport({ ratio: 1 });
  await button(page, 'T-shirt · oversize').click();
  await button(page, 'Visa plagg').click();
  await custom.fill('#ff1200');
  await expect(button(page, 'Visa plagg')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => pixels(stage, 0)).toBeGreaterThan(20000);
  await expect.poll(() => pixels(button(page, 'T-shirt · oversize'), 0)).toBeGreaterThan(100);
  await button(page, 'Hoodie').click();
  await expect(custom).toHaveValue('#ff1200');
  await button(page, 'Fram').click();
  await expect.poll(() => pixels(stage, 0)).toBeGreaterThan(20000);
  await button(page, 'Stäng verktyg').click();
  await button(page, 'Plaggfärg').click();
  await stage.getByRole('button', { name: 'Plaggfärg röd', exact: true }).click();
  await stage.getByLabel('Egen plaggfärg').fill('#00ed10');
  await page.keyboard.press('Escape');
  await expect(button(page, 'Plaggfärg')).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(() => pixels(stage, 1)).toBeGreaterThan(20000);
  await button(page, 'Ångra').click();
  await expect.poll(() => pixels(stage, 0)).toBeGreaterThan(20000);
  await button(page, 'Gör om').click();
  await button(page, 'Bak').click();
  await expect.poll(() => pixels(stage, 1)).toBeGreaterThan(20000);
  await button(page, 'Projekt').click();
  await expect(page.getByText('Sparat lokalt', { exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await expect.poll(() => pixels(stage, 1)).toBeGreaterThan(20000);
});

test('a cropped garment photo can be tinted and restored without replacing its pixels', async ({ page }) => {
  await page.route('**/_atelier/status', (r) => r.fulfill({ json: { text: false, image: false } }));
  await page.route('**/_studio3/archive*', (r) => r.fulfill({ json: { healthy: true, rows: [] } }));
  await page.goto('/studio3?tool=projects');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  const data = await sharp({ create: { width: 240, height: 300, channels: 3, background: '#1122ed' } })
    .png()
    .toBuffer();
  const src = 'data:image/png;base64,' + data.toString('base64');
  const fixture = {
    format: 'studio3.1',
    name: 'Foto',
    layers: [],
    garment: {
      model: 'tee',
      tone: '#16161d',
      size: 'M',
      side: 'front',
      photos: {
        front: {
          src,
          aspect: 0.8,
          w: 240,
          h: 300,
          points: [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ],
        },
      },
    },
  };
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    button(page, 'Öppna Studio 3-fil').click(),
  ]);
  await chooser.setFiles({
    name: 'foto.studio3.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await expect(page.getByRole('textbox', { name: 'Projektnamn' })).toHaveValue('Foto');
  const stage = page.getByLabel('Arbetsyta', { exact: true });
  await expect.poll(() => pixels(stage, 2)).toBeGreaterThan(20000);
  await button(page, 'Plaggfärg').click();
  await stage.getByRole('button', { name: 'Plaggfärg röd', exact: true }).click();
  await expect.poll(() => pixels(stage, 0)).toBeGreaterThan(20000);
  await expect(stage.locator('image').first()).toHaveAttribute('href', src);
  await stage.getByRole('button', { name: 'Original', exact: true }).click();
  await expect.poll(() => pixels(stage, 2)).toBeGreaterThan(20000);
});

test('touch colour targets are all visible and separated on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/_atelier/status', (r) => r.fulfill({ json: { text: false, image: false } }));
  await page.route('**/_studio3/archive*', (r) => r.fulfill({ json: { healthy: true, rows: [] } }));
  await page.goto('/studio3');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  for (const width of [320, 390, 820]) {
    await page.setViewportSize({ width, height: 810 });
    await button(page, 'Plaggfärg').click();
    const colors = page.getByLabel('Arbetsyta', { exact: true }).getByRole('button', { name: /^Plaggfärg / });
    await expect(colors).toHaveCount(8);
    await expect(colors.last()).toBeInViewport({ ratio: 1 });
    const boxes = await colors.evaluateAll((buttons) =>
      buttons.map((b) => b.getBoundingClientRect().toJSON())
    );
    for (const [i, box] of boxes.entries()) {
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(boxes.slice(0, i).every((b) => b.right <= box.left || b.bottom <= box.top)).toBe(true);
    }
    await page.keyboard.press('Escape');
  }
});
