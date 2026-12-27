import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
async function openCrystal(page: Page, vision = false) {
  await page.route('**/_atelier/status', (r) => r.fulfill({ json: { text: vision, image: vision, vision } }));
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('button', { name: /^Granska min design/ })).toBeVisible();
}
async function send(page: Page, text: string) {
  await page.locator('#crystal-message').fill(text);
  await page.locator('#crystal-message').press('Enter');
}
test('Crystal reviews a side on request, previews suggestions and undoes the combined edit', async ({
  page,
}) => {
  const calls: { mode: string; reference: string; choices: string[] }[] = [];
  await page.route('**/_atelier/vision', (r) => {
    calls.push(r.request().postDataJSON());
    return r.fulfill({
      json: {
        analysis: {
          observation: 'En fjäril på var sida.',
          advice: 'Rita en röd linje över hela plagget.',
          words: 'clean shapes',
          palette: ['#abcdef'],
          picks: [1, 9999],
        },
      },
    });
  });
  await openCrystal(page, true);
  await send(page, 'Titta på min design och förbättra det som ser konstigt ut.');
  expect(calls).toHaveLength(0);
  await button(page, 'Analysera med lokal AI').click();
  await expect(page.getByText('En fjäril på var sida.')).toBeVisible();
  await expect(page.getByText('Rita en röd linje över hela plagget.')).toHaveCount(0);
  await expect(page.getByText(/Jämför den föreslagna färgen/)).toBeVisible();
  expect(calls).toHaveLength(1);
  expect(calls[0].mode).toBe('canvas');
  expect(calls[0].choices.length).toBeGreaterThan(1);
  expect(calls[0].reference).toMatch(/^data:image\/png;base64,/);
  expect(calls[0]).not.toHaveProperty('project');
  const action = page.getByRole('button', { name: /Fjäril · Kontrast/ });
  const initial = await action.innerText();
  await button(page, 'Kom ihåg den här stilen').click();
  await button(page, 'Kom ihåg för nya förslag').click();
  await expect(action).toHaveText(initial);
  await action.click();
  const use = button(page, 'Använd förslag');
  await expect(use).toBeEnabled();
  await button(page, 'Original').click();
  await expect(use).toBeDisabled();
  await button(page, 'Förslag').click();
  await use.click();
  await button(page, 'Ångra').click();
  await send(page, 'Gör den rosa, sedan flytta 5 mm upp och därefter rotera 10 grader');
  await use.click();
  await button(page, 'Ångra').click();
  await expect(button(page, 'Gör om')).toBeEnabled();
});

async function seedStyleWords(page: Page) {
  await page.addInitScript(() =>
    localStorage.setItem(
      'rhinestone-studio3.crystal-style.v1',
      JSON.stringify({ version: 1, words: 'fine lines', palette: [] })
    )
  );
}
test('word-only taste keeps all five previews usable when switched off and on', async ({ page }) => {
  await seedStyleWords(page);
  await openCrystal(page);
  await button(page, 'Båda byxbenen').click();
  const images = page.locator('button[aria-pressed] > span[style*="data:image/png"]');
  const style = page.getByRole('checkbox', { name: /Min stil/ });
  await expect(images).toHaveCount(5);
  await style.uncheck();
  await expect(images).toHaveCount(5);
  await style.check();
  await expect(images).toHaveCount(5);
});
test('forgetting automatic style during translation stops the pending image request', async ({ page }) => {
  await seedStyleWords(page);
  let sent = 0;
  await page.route('**/_atelier/status', (route) =>
    route.fulfill({ json: { text: true, image: true, vision: true } })
  );
  await page.route('**/_atelier/image', (route) => {
    sent++;
    return route.fulfill({ status: 500 });
  });
  await page.route('**/_atelier/text', async (route) => {
    await page.evaluate(() => {
      localStorage.removeItem('rhinestone-studio3.crystal-style.v1');
      window.dispatchEvent(new Event('studio3:crystal-style'));
    });
    await route.fulfill({ json: { imagePrompt: 'A red rose' } });
  });
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await button(page, 'Skapa med AI').click();
  await page.getByLabel('Vad ska AI:n rita?').fill('En röd ros');
  await expect(page.getByLabel('Stilord till AI-bilden')).toHaveValue('fine lines');
  await page.getByLabel('Översätt svenska till engelska före ritning').check();
  await button(page, 'Skapa AI-bild och strassförslag').click();
  await expect(page.getByText(/Stilminnet har ändrats/).first()).toBeVisible();
  expect(sent).toBe(0);
});
test('Crystal offers five looks from one original and compares both sides before committing', async ({
  page,
}) => {
  await openCrystal(page);
  await send(page, 'Skapa ett lyxigt Y2K-mönster som slingrar sig längs båda byxbenen.');
  await expect(button(page, 'Elektrisk puls')).toBeVisible();
  const zoom = page.locator('button[title="Återställ vy"]');
  const prior = await zoom.innerText();
  await button(page, 'Y2K · Stjärnfall').click();
  await expect(zoom).toHaveText('100 %');
  await expect(page.getByText('Lager · 25', { exact: true })).toBeVisible();
  await button(page, 'Original').click();
  await expect(page.getByText('Lager · 4', { exact: true })).toBeVisible();
  await expect(zoom).toHaveText('100 %');
  await button(page, 'Förslag').click();
  await expect(button(page, 'Använd förslag')).toBeEnabled();
  await button(page, 'Månsken').click();
  await expect(button(page, 'Använd förslag')).toBeEnabled();
  await button(page, 'Avbryt').click();
  await expect(zoom).toHaveText(prior);
  await expect(page.getByText('Lager · 4', { exact: true })).toBeVisible();
  await button(page, 'Plagg').click();
  await button(page, 'Hoodie').click();
  await page.keyboard.press('Control+k');
  await send(page, 'Designa om hela hoodien åt mig och ge mig fem helt olika kreativa förslag.');
  await button(page, 'Kromvingar').click();
  await expect(page.getByText(/ligger utanför tyget. Visa kontroll/)).toHaveCount(0);
  await expect(button(page, 'Använd förslag')).toBeEnabled();
  await button(page, 'Fram').click();
  await expect(button(page, 'Fram')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'Använd förslag')).toBeEnabled();
  await button(page, 'Bak').click();
  await button(page, 'Nattblom').click();
  await button(page, 'Använd förslag').click();
  await expect(page.getByText('Lager · 4', { exact: true })).toHaveCount(0);
  await button(page, 'Ångra').click();
  await expect(page.getByText('Lager · 4', { exact: true })).toBeVisible();
});

test('Crystal learns style only after approval and sends a new subject without the source file by default', async ({
  page,
}) => {
  const body = {
    analysis: {
      observation: 'Gyllene linjer.',
      advice: 'Prova en måne.',
      words: 'double gold contours',
      palette: ['#f3c961'],
      picks: [],
    },
  };
  await page.route('**/_atelier/vision', (r) => r.fulfill({ json: body }));
  await openCrystal(page, true);
  await send(page, 'Analysera min Pinterest-referens och skapa något i samma stil.');
  const buffer = await sharp(
    Buffer.from(
      '<svg width="160" height="150"><circle cx="80" cy="72" r="54" stroke="#efa322" stroke-width="10" fill="black"/></svg>'
    )
  )
    .png()
    .toBuffer();
  await page
    .getByLabel('Välj stilreferens')
    .setInputFiles({ name: 'egen.png', mimeType: 'image/png', buffer });
  await expect(page.getByText('Gyllene linjer.')).toBeVisible();
  await button(page, 'Spara stilen till nästa gång').click();
  await button(page, 'Kom ihåg för nya förslag').click();
  await page.getByPlaceholder('T.ex. en panter med en halvmåne').fill('En fjällräv');
  await button(page, 'Fortsätt till AI-bild').click();
  await expect(page.getByLabel('Stilord till AI-bilden')).toHaveValue(body.analysis.words);
  const create = button(page, 'Skapa AI-bild och strassförslag');
  await expect(create).toBeVisible();
  await expect
    .poll(async () => {
      const field = await page.getByLabel('Stilord till AI-bilden').boundingBox();
      const button = await create.boundingBox();
      return !!field && !!button && field.y + field.height <= button.y;
    })
    .toBe(true);
  await page.reload();
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await page.keyboard.press('Control+k');
  await send(page, 'Kom ihåg min personliga designstil och använd den framöver.');
  await expect(page.getByLabel('Mina stilord')).toHaveValue(body.analysis.words);
  await button(page, 'Glöm Crystals stilminne').click();
  await expect(page.getByText('Stilminnet är raderat.')).toBeVisible();
});
