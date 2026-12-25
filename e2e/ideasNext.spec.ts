import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

type Request = { reference?: string; imagePrompt: string; render: string; strength: number };
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const click = (page: Page, name: string) => button(page, name).click();
const upload = (page: Page) => page.locator('input[type=file][aria-label="Välj bild"]').first();
async function generated(name: string, ink: string, rotate = false) {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="126" height="164"><rect fill="white" width="126" height="164"/><path fill="' +
    ink +
    '" fill-rule="evenodd" d="M30 10H94V154H30Z M50 50H74V90H50Z"/></svg>';
  const buffer = await sharp(Buffer.from(svg))
    .rotate(rotate ? 90 : 0)
    .png()
    .toBuffer();
  return { name: name + '.png', mimeType: 'image/png', buffer };
}
async function visit(page: Page, enabled = true) {
  const sent: Request[] = [];
  const a = await generated('Referens A', '#ca193d'),
    b = await generated('Referens B', '#224cda', true);
  const fallback = 'data:image/png;base64,' + a.buffer.toString('base64');
  await page.route('**/_atelier/status', (r) => r.fulfill({ json: { image: enabled, text: false } }));
  await page.route('**/_atelier/image', (r) => {
    const payload = r.request().postDataJSON() as Request;
    sent.push(payload);
    return r.fulfill({ json: { image: payload.reference ?? fallback } });
  });
  await page.route('**/design-library/studio2/catalog.json', (r) =>
    r.fulfill({ json: { version: 1, designs: [] } }),
  );
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  return { sent, a, b };
}

test('approves a style locally, applies it only on request and clears it for a fresh free prompt', async ({
  page,
}) => {
  const { a, b, sent } = await visit(page);
  await click(page, 'Bibliotek');
  await click(page, 'Inspiration');
  await expect(button(page, 'Spara bilder lokalt')).toBeEnabled();
  await page.getByLabel('Välj inspirationsbilder').setInputFiles([a, b]);
  await expect(page.getByText('2 bilder sparade lokalt', { exact: true })).toBeVisible();
  await click(page, 'Favorit · Referens A');
  await expect(button(page, 'Favorit · Referens A')).toHaveAttribute('aria-pressed', 'true');
  await click(page, 'Skapa stilprofil');
  await expect(button(page, 'Välj för stil · Referens A')).toHaveAttribute('aria-pressed', 'true');
  await click(page, 'Välj för stil · Referens B');
  await click(page, 'Analysera valda bilder (2)');
  await click(page, 'Spara min stil');
  await expect(page.getByText(/Stilen är sparad/)).toBeVisible();
  await click(page, 'Skapa med AI');
  await page.getByRole('textbox', { name: 'Vad ska AI:n rita?' }).fill('A seahorse');
  await click(page, 'Använd min stil');
  const field = page.getByLabel('Stilord till AI-bilden');
  await expect(field).toHaveValue(/blue/);
  await expect(field).toHaveValue(/red/);
  await field.fill('bright red and blue palette');
  expect(sent).toHaveLength(0);
  await click(page, 'Skapa AI-bild och strassförslag');
  await expect(page.getByText('Ny AI-bild', { exact: true })).toBeVisible();
  expect(sent[0]).toMatchObject({ imagePrompt: 'A seahorse, bright red and blue palette', render: 'free' });
  expect(sent[0].reference).toBeUndefined();
  await click(page, 'Ta bort stilord');
  await page.getByRole('textbox', { name: 'Vad ska AI:n rita?' }).fill('A skater');
  await click(page, 'Skapa AI-bild och strassförslag');
  await expect(page.getByText('Ny AI-bild', { exact: true })).toBeVisible();
  expect(sent[1]).toMatchObject({ imagePrompt: 'A skater', render: 'free' });
  await click(page, 'Bibliotek');
  await click(page, 'Inspiration');
  await click(page, 'Glöm min stil');
  await expect(button(page, 'Öppna Referens A')).toBeVisible();
  expect(sent).toHaveLength(2);
});

test('sends exactly the displayed guide, preserves a pinned proposal, and can return to two original layers', async ({
  page,
}) => {
  const { a, b, sent } = await visit(page);
  await upload(page).setInputFiles(a);
  await click(page, 'Blanda två referenser');
  const create = button(page, 'Skapa AI-bild från två referenser');
  await expect(create).toBeDisabled();
  const other = page.getByLabel('Välj referens 2', { exact: true });
  await other.setInputFiles(a);
  await expect(page.getByText(/Välj två olika referenser/)).toBeVisible();
  await other.setInputFiles(b);
  const visual = page.getByRole('img', { name: 'Gemensam referens till Draw Things' });
  await expect(visual).toBeVisible();
  const first = await visual.getAttribute('src');
  await click(page, 'Låna färger');
  await expect(visual).not.toHaveAttribute('src', first!);
  await click(page, 'Sida vid sida');
  const second = await visual.getAttribute('src');
  const { width, height } = await sharp(Buffer.from(second!.split(',')[1], 'base64')).metadata();
  expect([width, height]).toEqual([512, 512]);
  await page.getByRole('textbox', { name: 'Vad ska bilderna bli?' }).fill('Unite the two symbols');
  expect(sent).toHaveLength(0);
  await create.click();
  await click(page, 'Fäst för jämförelse');
  expect(sent[0]).toMatchObject({ reference: second, imagePrompt: 'Unite the two symbols' });
  await click(page, 'Väv ihop');
  await create.click();
  await expect(page.getByRole('img', { name: 'Nuvarande AI-bild' })).toBeVisible();
  expect(sent[1].reference).toBe(first);
  await click(page, 'Återställ fäst bild');
  await expect(visual).toHaveAttribute('src', second!);
  await click(page, 'Behåll som två lager utan AI');
  await expect(button(page, 'Lägg till på plagget')).toHaveCount(0);
  await click(page, 'Fortsätt till bild 2');
  await click(page, 'Granska bildparet');
  await expect(button(page, 'Lägg till båda lagren')).toBeEnabled();
  await click(page, 'Ovanför varandra');
  const width1 = page.getByRole('textbox', { name: 'Bildbredd 1 (mm)' });
  await width1.fill('75');
  await click(page, 'Blanda till en ny AI-bild');
  await create.click();
  await click(page, 'Jämför från den här bilden');
  await click(page, 'Byt plats');
  await create.click();
  await expect(page.getByRole('img', { name: 'Nuvarande AI-bild' })).toBeVisible();
  await click(page, 'Återställ fäst bild');
  await click(page, 'Behåll som två lager utan AI');
  await expect(button(page, 'Ovanför varandra')).toHaveAttribute('aria-pressed', 'true');
  await expect(width1).toHaveValue('75');
  await expect(button(page, 'Lägg till båda lagren')).toBeEnabled();
  expect(sent).toHaveLength(4);
});

test('the user checks a gentle repair prompt before generating and can go back to the original', async ({
  page,
}) => {
  const { a, sent } = await visit(page);
  await upload(page).setInputFiles(a);
  const source = page.getByRole('img', { name: 'Din uppladdade bild' });
  await expect(source).toBeVisible();
  const original = await source.getAttribute('src');
  await click(page, 'Återskapa svaga detaljer med AI');
  await expect(page.getByRole('textbox', { name: 'Vad vill du förändra?' })).toHaveValue(/Restore/);
  await expect(page.getByText(/Modellen kan hitta på detaljer/)).toBeVisible();
  expect(sent).toHaveLength(0);
  await click(page, 'Skapa ny AI-bild från min bild');
  await expect(page.getByText('Ny AI-bild', { exact: true })).toBeVisible();
  expect(sent[0]).toMatchObject({ strength: 30, render: 'free' });
  await click(page, 'Gör om min bild till strass utan AI');
  await expect(source).toHaveAttribute('src', original!);
  expect(sent).toHaveLength(1);
});

test('two-source preview and separate layers remain available offline', async ({ page }) => {
  const { a, b, sent } = await visit(page, false);
  await upload(page).setInputFiles(a);
  await click(page, 'Blanda två referenser');
  await page.getByLabel('Välj referens 2', { exact: true }).setInputFiles(b);
  await expect(page.getByRole('img', { name: 'Gemensam referens till Draw Things' })).toBeVisible();
  await expect(button(page, 'Skapa AI-bild från två referenser')).toBeDisabled();
  await click(page, 'Behåll som två lager utan AI');
  await upload(page).setInputFiles(await generated('Referens C', '#078140'));
  await click(page, 'Gör om min bild till strass');
  await click(page, 'Fortsätt till bild 2');
  await click(page, 'Granska bildparet');
  await expect(page.getByAltText('Referens B.png', { exact: true })).toBeVisible();
  await click(page, 'Ovanför varandra');
  await click(page, 'Byt bild 1');
  await upload(page).setInputFiles(a);
  await click(page, 'Gör om min bild till strass');
  await click(page, 'Granska bildparet');
  await expect(button(page, 'Ovanför varandra')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('img', { name: /^Referens [AB]\.png$/ }).first()).toHaveAttribute(
    'alt',
    'Referens A.png',
  );
  await expect(button(page, 'Lägg till båda lagren')).toBeEnabled();
  expect(sent).toHaveLength(0);
});
