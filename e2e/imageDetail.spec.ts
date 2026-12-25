import { test, expect } from '@playwright/test';
import sharp from 'sharp';

test('image details, fold preview, threshold and focus work locally and can be undone', async ({ page }) => {
  await page.route('**/_atelier/status', (r) => r.fulfill({ json: { text: false, image: false } }));
  const calls: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/_atelier')) calls.push(r.url());
  });
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const pixels =
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#eee"/><path fill="#999" fill-rule="evenodd" d="M14 12H86V88H14Z M41 32H59V68H41Z"/></svg>';
  const buffer = await sharp(Buffer.from(pixels)).png().toBuffer();
  await page
    .getByLabel('Välj bild', { exact: true })
    .first()
    .setInputFiles({ name: 'logotyp.png', mimeType: 'image/png', buffer });
  await button('Räta upp och beskär').click();
  await page.getByLabel('Räta ut ett tygveck').check();
  await page.getByLabel('Böjning ·').fill('11');
  await button('Förhandsvisa kopia').click();
  await expect(page.getByAltText('Upprätad kopia')).toBeVisible();
  await button('Ändra hörn').click();
  await button('Nollställ böjning').click();

  await button('Förhandsvisa kopia').click();
  await button('Använd kopian').click();
  await button('Gör om min bild till strass').click();
  const panel = page.getByLabel('Verktygspanel');
  await expect(panel.getByText(/Få bildpunkter/)).toBeVisible();
  const before = await panel.getByLabel(/Tröskelvärde/).inputValue();
  await panel.getByLabel('Förstärk svaga detaljer').check();
  await expect(panel.getByLabel(/Tröskelvärde/)).toHaveValue('128');
  await panel.getByText(/Prioritera ögon/).click();
  const map = button('Markera en detalj i bilden');
  await map.press('ArrowLeft');
  await map.press('Enter');
  await expect(map.locator('span')).toHaveCount(1);
  await panel.getByLabel(/Stengräns per motiv/).fill('80');
  await expect(panel.getByText(/80 stenar SS6/).first()).toBeVisible();
  await button('Kontur').click();
  await expect(panel.getByText(/Markeringarna är pausade/)).toBeVisible();
  await button('Detaljer').click();
  await button('Ta bort alla markeringar').click();
  await expect(map.locator('span')).toHaveCount(0);
  await panel.getByLabel('Förstärk svaga detaljer').uncheck();
  await expect(panel.getByLabel(/Tröskelvärde/)).toHaveValue(before);
  await panel.getByLabel(/Stengräns per motiv/).fill('15');
  await expect(panel.getByText(/Välj en gräns/)).toBeVisible();
  await expect(button('Lägg till på plagget')).not.toBeVisible();
  expect(calls).toEqual([]);
});

test('resolution and measured spacing refer to the selected area, even without narrow openings', async ({
  page,
}) => {
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  const sample =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect x="496" y="496" width="32" height="32"/></svg>';
  const buffer = await sharp(Buffer.from(sample)).png().toBuffer();
  await page
    .getByLabel('Välj bild', { exact: true })
    .first()
    .setInputFiles({ name: 'liten.png', mimeType: 'image/png', buffer });
  await page.getByRole('button', { name: 'Gör om min bild till strass', exact: true }).click();
  const panel = page.getByLabel('Verktygspanel');
  await panel.getByRole('button', { name: 'Fylld', exact: true }).click();
  await panel.getByLabel('Bildbredd (mm)').fill('180');
  await expect(panel.getByText(/Få bildpunkter/)).toHaveCount(0);
  await panel.getByLabel(/Beskär tomma kanter/).check();
  await expect(panel.getByText(/Få bildpunkter/)).toBeVisible();
  const gap = panel.getByText(/Minsta stensteg i förslaget/);
  await expect(gap).toBeVisible();
  const before = await gap.textContent();
  await panel.getByRole('combobox', { name: 'Stenstorlek', exact: true }).selectOption('SS10');
  await expect(gap).not.toHaveText(before!);
});

test('a high resolution source retains a measured 40 by 1200 mm strip through both resampling passes', async ({
  page,
}) => {
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  const sample =
    '<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048"><rect width="2048" height="2048" fill="#fff"/><rect x="360" y="150" width="1328" height="1748"/></svg>';
  const buffer = await sharp(Buffer.from(sample)).png().toBuffer();
  await page
    .getByLabel('Välj bild', { exact: true })
    .first()
    .setInputFiles({ name: 'linje.png', mimeType: 'image/png', buffer });
  const panel = page.getByLabel('Verktygspanel');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  await click('Räta upp och beskär');
  await panel.getByLabel('Bredd (mm)', { exact: true }).first().fill('40');
  await panel.getByLabel('Höjd (mm)', { exact: true }).fill('1200');
  await click('Förhandsvisa kopia');
  await click('Använd kopian');
  await click('Gör om min bild till strass');
  const w = panel.getByLabel('Bildbredd (mm)');
  await expect(w).toHaveValue('40');
  await expect(w).toHaveAttribute('max', '40');
  await expect(panel.getByText(/Bilden blir för hög/)).toHaveCount(0);
  await expect(panel.getByText(/stenar SS6/).first()).toBeVisible();
});
