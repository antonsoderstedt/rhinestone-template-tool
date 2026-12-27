import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const type = async (page: Page, input: string) => {
  await page.locator('#crystal-message').fill(input);
  await button(page, 'Visa förslag').click();
};
async function studio(page: Page, local = false) {
  await page.route('**/_atelier/status', (r) => r.fulfill({ json: { text: local, image: false } }));
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await page.keyboard.press('Control+k');
  await expect(page.locator('#crystal-message')).toBeVisible();
}
test('Crystal keeps a proposal isolated, combines edits, and undoes them together', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('_atelier')) sent.push(r.url());
  });
  await studio(page);
  await type(page, 'Lägg till en cirkel med ringar 60 mm SS6');
  const use = button(page, 'Använd förslag');
  await expect(use).toBeEnabled();
  await expect(page.getByText(/0 → 292 stenar/)).toBeVisible();
  await expect(page.getByText('Lager · 4', { exact: true })).toBeVisible();
  await button(page, 'Original').click();
  await expect(use).toBeDisabled();
  await button(page, 'Förslag').click();
  await type(page, 'Flytta 3 mm upp och gör den rosa');
  await expect(page.getByText(/stenar på sidan/)).toBeVisible();
  await use.click();
  await expect(page.getByRole('heading', { name: 'Lager · 5' })).toBeVisible();
  await button(page, 'Ångra').click();
  await expect(page.getByRole('heading', { name: 'Lager · 4' })).toBeVisible();
  await button(page, 'Gör om').click();
  await expect(page.getByRole('heading', { name: 'Lager · 5' })).toBeVisible();
  await type(page, 'Flytta 700 mm åt höger');
  await expect(use).toBeDisabled();
  await expect(page.getByText(/utanför tyget/).first()).toBeVisible();
  await button(page, 'Avbryt').click();
  await expect(use).toHaveCount(0);
  expect(sent).toEqual([]);
});
test('Tajawal loads locally, keeps letter dots after reload and rejects cleanup which changes a name', async ({
  page,
}) => {
  const fonts: string[] = [];
  page.on('response', (r) => {
    if (r.url().includes('Tajawal-Bold.ttf') && r.ok()) fonts.push(r.url());
  });
  await studio(page);
  await type(page, 'Skriv ”حبيبي”');
  await expect(page.getByText(/0 → 55 stenar/)).toBeVisible();
  const use = button(page, 'Använd förslag');
  await expect(use).toBeEnabled();
  expect(fonts).toHaveLength(1);
  expect(new URL(fonts[0]).origin).toBe(new URL(page.url()).origin);
  await use.click();
  await expect(page.getByText('Sparat lokalt', { exact: true }).first()).toBeVisible();
  for (const input of ['Ta bort ensamma stenar', 'Max 20 stenar']) {
    await type(page, input);
    await expect(page.getByText(/ta bort prickar eller delar/).first()).toBeVisible();
    await expect(use).toHaveCount(0);
  }
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Lager · 5' })).toBeVisible();
  await expect(page.getByText('حبيبي', { exact: true }).first()).toBeVisible();
});
test('Canvas context menu opens Crystal and a lasso edits just the chosen part of the linked pair', async ({
  page,
}) => {
  await studio(page);
  await button(page, 'Stäng verktyg').click();
  const surface = page.getByRole('application');
  const position = async () => {
    const bounds = await surface.boundingBox();
    if (!bounds) throw Error('Canvas saknas');
    return {
      x: bounds.x + bounds.width * 0.303,
      y: bounds.y + bounds.height * 0.4,
      w: bounds.width,
      h: bounds.height,
    };
  };
  const before = await position();
  await page.mouse.click(before.x, before.y, { button: 'right' });
  await expect(button(page, 'Ringa in')).toBeVisible();
  await button(page, 'Ringa in').click();
  const { x, y, w, h } = await position();
  for (const [i, [a, b]] of [
    [-0.07, -0.06],
    [0, -0.06],
    [0, 0.05],
    [-0.07, 0.05],
    [-0.07, -0.06],
  ].entries()) {
    await page.mouse.move(x + a * w, y + b * h, { steps: i ? 6 : 1 });
    if (!i) await page.mouse.down();
  }
  await page.mouse.up();
  await expect(page.getByText(/markerade per sida/)).toBeVisible();
  await surface.focus();
  await page.keyboard.press('Backspace');
  await page.keyboard.press('ArrowUp');
  await expect(button(page, 'Ångra')).toBeDisabled();
  await expect(page.getByText(/markerade per sida/)).toBeVisible();
  await button(page, 'Gör dem rosa').click();
  await expect(page.getByText(/Ändringen gäller båda i paret/)).toBeVisible();
  await button(page, 'Använd förslag').click();
  await expect(button(page, 'Ångra')).toBeEnabled();
  await button(page, 'Ångra').click();
  await expect(button(page, 'Ångra')).toBeDisabled();
});
test('Ollama sends one bounded intent. A late answer cannot alter another layer', async ({ page }) => {
  let intermediate: (() => void) | undefined;
  const wait = new Promise<void>((resolve) => {
    intermediate = resolve;
  });
  const requests: unknown[] = [];
  await page.route('**/_atelier/crystal', async (r) => {
    requests.push(r.request().postDataJSON());
    if (requests.length > 1) await wait;
    await r.fulfill({ json: { intent: 'airy' } });
  });
  await studio(page, true);
  await page.locator('#crystal-message').fill('Lägg till en cirkel med ringar 60 mm SS6');
  await button(page, 'Tolka med lokal AI').click();
  await expect(page.getByText(/0 → 292 stenar/)).toBeVisible();
  await button(page, 'Avbryt').click();
  // The model's fixed vocabulary has no colour commands. Preserve the user's
  // actual colour on either entry point, even when the model is available.
  await page.locator('#crystal-message').fill('Gör den rosa');
  await button(page, 'Tolka med lokal AI').click();
  await expect(button(page, 'Använd förslag')).toBeEnabled();
  await expect(page.getByText(/Jag behöll dina exakta uppgifter/)).toBeVisible();
  await button(page, 'Avbryt').click();
  expect(requests).toEqual([]);
  await type(page, 'Det känns lite plottrigt här');
  await expect(page.getByText(/Lokal AI föreslår/)).toBeVisible();
  expect(requests[0]).toEqual({ prompt: 'Det känns lite plottrigt här', kind: 'recipe' });
  await button(page, 'Avbryt').click();
  await type(page, 'Jag tycker det är för mycket här');
  await expect.poll(() => requests.length).toBe(2);
  await button(page, 'Stäng verktyg').click();
  intermediate?.();
  await button(page, 'Crystal').click();
  await expect(button(page, 'Använd förslag')).toHaveCount(0);
  await expect(button(page, 'Ångra')).toBeDisabled();
});
test('small screen can compare and discard, then upload a personal reference from Crystal', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await studio(page);
  await type(page, 'Gör den rosa');
  await button(page, 'Se förslaget på plagget').click();
  await button(page, 'Tillbaka till Crystal').click();
  await button(page, 'Avbryt').click();
  const buffer = await sharp({ create: { width: 180, height: 120, channels: 3, background: '#fafafa' } })
    .composite([
      {
        input: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="120"><path d="M20 20h120v70H20z"/></svg>'
        ),
      },
    ])
    .png()
    .toBuffer();
  await page
    .getByLabel('Välj fil till Crystal')
    .setInputFiles({ name: 'form.png', mimeType: 'image/png', buffer });
  await expect(button(page, 'Gör om min bild till strass')).toBeEnabled();
  await button(page, 'Gör om min bild till strass').click();
  await expect(button(page, 'Lägg till på plagget')).toBeVisible();
});

test('Five variants display real counts, and comparing SS10 to SS16 uses the requested sizes', async ({
  page,
}) => {
  await studio(page);
  await button(page, 'Visa fem varianter').click();
  const options = page.getByRole('group', { name: 'Jämför förslag' });
  await expect(options.getByRole('button')).toHaveCount(5);
  await expect(options.locator('canvas')).toHaveCount(5);
  await options.getByRole('button', { name: 'Tät fyllning' }).click();
  await expect(button(page, 'Använd förslag')).toBeVisible();
  await button(page, 'Avbryt').click();
  await type(page, 'Jämför SS10 och SS16');
  await expect(options.getByRole('button')).toHaveCount(2);
  for (const name of ['SS10', 'SS16'])
    await expect(options.getByRole('button', { name, exact: true })).toBeEnabled();
  await expect(options.locator('canvas')).toHaveCount(2);
  await options.getByRole('button', { name: 'SS10', exact: true }).click();
  await expect(button(page, 'Använd förslag')).toBeEnabled();
});

test('a quoted word goes to the canvas while free prompts go to the image editor', async ({ page }) => {
  await studio(page);
  await type(page, 'Skriv ”3D” i guld');
  await expect(button(page, 'Använd förslag')).toBeVisible();
  await expect(page.getByText('3D', { exact: true }).first()).toBeVisible();
  await button(page, 'Avbryt').click();
  await type(page, 'Skapa en AI-bild av en lotus på vit bakgrund');
  await expect(page.getByRole('textbox', { name: /Vad ska AI/ })).toHaveValue('en lotus på vit bakgrund');
  await expect(button(page, 'Skapa AI-bild och strassförslag')).toBeDisabled();
});

test('the six techniques example keeps a previous project and is editable after reload', async ({ page }) => {
  await studio(page);
  await button(page, 'Projekt').click();
  await button(page, 'Prova sex stenfyllningar').click();
  await expect(page.getByLabel('Projektnamn')).toHaveValue('Sex sätt att fylla en cirkel');
  await expect(page.getByRole('heading', { name: 'Lager · 6' })).toBeVisible();
  await button(page, 'Crystal').click();
  await button(page, 'Visa fem varianter').click();
  const previews = page.getByRole('group', { name: 'Jämför förslag' }).locator('canvas');
  await expect(previews).toHaveCount(5);
  // Inspect real canvas pixels. A centred project coordinate rendered as a
  // top-left coordinate loses three quarters of the art in the thumbnail.
  await expect
    .poll(() =>
      previews.evaluateAll((nodes) =>
        nodes.every((node) => {
          const canvas = node as HTMLCanvasElement;
          const { width: w, height: h } = canvas;
          const ctx = canvas.getContext('2d')!;
          const pixels = ctx.getImageData(0, 0, w, h).data;
          const filled = [0, 0, 0, 0];
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
              if (pixels[4 * (y * w + x) + 3] < 80) continue;
              if (x < 2 || x >= w - 2 || y < 2 || y >= h - 2) return false;
              filled[(y >= h / 2 ? 2 : 0) + (x >= w / 2 ? 1 : 0)]++;
            }
          return filled.every((n) => n > 150);
        })
      )
    )
    .toBe(true);
  const view = page.getByTitle('Återställ vy', { exact: true });
  await expect(view).not.toHaveText('100 %');
  await button(page, 'Hela plagget').click();
  await expect(view).toHaveText('100 %');
  await expect(page.getByText('Sparat lokalt', { exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await expect(page.getByLabel('Projektnamn')).toHaveValue('Sex sätt att fylla en cirkel');
  await button(page, 'Projekt').click();
  await expect(page.getByText('Midnight Denim', { exact: true }).first()).toBeVisible();
});
