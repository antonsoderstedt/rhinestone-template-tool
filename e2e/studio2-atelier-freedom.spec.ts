import { expect, test, type Page } from '@playwright/test';
import { readDownload } from './helpers';

const ui = (p: Page) => p.frameLocator('iframe[title="Rhinestone Studio 2.0"]');
const at = (p: Page, name: string) => ui(p).locator(`[data-at="${name}"]`);
const entry = '/rhinestone/studio/?tool=atelier';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/sync/**', (route) => route.fulfill({ status: 404 }));
  await page.route('**/design-library/studio2/**', (route) => route.fulfill({ status: 404 }));
});

async function project(page: Page) {
  await ui(page).locator('#canvas').focus();
  const file = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  return JSON.parse(await readDownload(await file)).doc;
}

test('the Swedish lettering request produces a real editable bold word without an AI round trip', async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route('**/_atelier/*', (route) => {
    if (route.request().method() === 'POST') requests.push(route.request().url());
    return route.fulfill({ json: { text: false, image: false } });
  });
  await page.goto(entry);
  const f = ui(page);
  await f.locator('#atIdea').fill('en text där det står Habibi i ett bold typsnitt');
  await expect(at(page, 'interpret')).toHaveText('Skapa text');
  await expect(f.locator('#atProposed')).toBeVisible();
  await expect(at(page, 'add')).toBeHidden();
  await at(page, 'interpret').click();
  await expect(f.locator('#atWord')).toHaveValue('Habibi');
  await expect(f.locator('[data-word=font]')).toHaveValue('studio-bold');
  const bold = await f.locator('#atCount').innerText();
  expect(bold).toContain('stenar');
  await at(page, 'face-studio-mix').click();
  await expect(f.locator('#atCount')).not.toHaveText(bold);
  await at(page, 'face-studio-bold').click();
  await f.locator('[data-word=width]').fill('6');
  await expect(at(page, 'word-add')).toBeDisabled();
  await at(page, 'word-min').click();
  await f.locator('[data-word=budget]').fill('50');
  await expect(at(page, 'word-add')).toBeDisabled();
  await f.locator('[data-word=budget]').fill('300');
  await f.locator('[data-word=width]').fill('185');
  await f.locator('[data-word=arc]').selectOption('18');
  await at(page, 'hue-pink').click();
  await at(page, 'word-add').click();
  const first = await project(page);
  expect(first.objects).toHaveLength(1);
  expect(first.objects[0]).toMatchObject({
    type: 'text',
    text: 'Habibi',
    font: 'studio-bold',
    ss: 'SS6',
    w: 185,
    color: '#F08BBF',
    arc: 18,
  });
  expect(requests).toEqual([]);
  await f.locator('[data-act=produce]').click();
  await f.locator('[data-prod=verify]').click();
  const [file] = await Promise.all([page.waitForEvent('download'), f.locator('[data-prod=one]').click()]);
  const svg = await readDownload(file);
  expect(svg.match(/<circle\b/g)).toHaveLength(first.objects[0].stoneLayout.raw.ps.length);
});

test('free image prompts preserve arbitrary subjects, exact spelling, settings and the previous shape', async ({
  page,
}) => {
  const jobs: Record<string, unknown>[] = [];
  await page.route('**/_atelier/*', (route) => {
    const url = route.request().url();
    if (url.endsWith('status')) return route.fulfill({ json: { text: true, image: true } });
    if (url.endsWith('text'))
      return route.fulfill({ json: { imagePrompt: 'Balloon dog with stars and hearts', recipe: {} } });
    jobs.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        image:
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL6GQAAAABJRU5ErkJggg==',
      },
    });
  });
  await page.goto(entry);
  const f = ui(page);
  await f.locator('[data-option=kind]').selectOption('dragon');
  await f.locator('[data-option=style]').selectOption('none');
  await f.locator('[data-option=decoration]').selectOption('none');
  const prompt = 'En ballonghund med stjärnor och hjärtan, 12 cm';
  await f.locator('#atIdea').fill(prompt);
  await at(page, 'interpret').click();
  await expect(f.locator('#atArtIdea')).toHaveValue(prompt);
  await expect(f.locator('#atRender')).toHaveValue('free');
  await at(page, 'translate').click();
  await expect(f.locator('#atArtIdea')).toHaveValue('Balloon dog with stars and hearts');
  await expect(f.locator('[data-option=width]')).toHaveValue('120');
  await at(page, 'original').click();
  await expect(f.locator('#atArtIdea')).toHaveValue(prompt);
  await at(page, 'generate').click();
  await f.locator('#atLockSeed').check();
  await f.locator('#atRender').selectOption('line');
  await at(page, 'generate').click();
  await expect(at(page, 'convert')).toBeVisible();
  expect(jobs).toHaveLength(2);
  expect(jobs[0]).toMatchObject({ render: 'free', imagePrompt: prompt });
  expect(jobs[1]).toMatchObject({ render: 'line', imagePrompt: prompt, seed: jobs[0].seed });
  await at(page, 'free').click();
  await expect(f.locator('#atArtIdea')).toHaveValue('');
  await expect(at(page, 'convert')).toBeHidden();
  await at(page, 'history-1').click();
  await expect(f.locator('#atArtIdea')).toHaveValue(prompt);
  await expect(f.locator('#atRender')).toHaveValue('free');
  await expect(at(page, 'convert')).toBeVisible();
  await f.locator('#atArtIdea').fill('Skriv ”Åsa” i fetstil');
  await at(page, 'exact').click();
  await expect(f.locator('#atWord')).toHaveValue('Åsa');
  await at(page, 'tab-form').click();
  await expect(f.locator('[data-option=kind]')).toHaveValue('dragon');
  await expect(f.locator('[data-option=style]')).toHaveValue('none');
  await f.locator('#atIdea').fill('');
  await f.locator('[data-option=kind]').selectOption('free');
  await expect(f.locator('#atArtIdea')).toHaveValue('');
  await expect(f.locator('#atRender')).toHaveValue('free');
});

test('deep links open a blank drawing or lettering tool, including on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  const f = ui(page);
  await page.goto(entry + '&mode=image');
  await expect(f.locator('#atArtIdea')).toHaveValue('');
  await expect(f.locator('#atRender')).toHaveValue('free');
  await expect(f.getByRole('button', { name: 'Skapa AI-bild' })).toBeInViewport({ ratio: 0.95 });
  await page.goto(entry + '&mode=text');
  await expect(f.locator('#atWord')).toHaveValue('');
  await expect(f.getByRole('button', { name: 'Skapa en AI-bild' })).toBeInViewport({ ratio: 0.95 });
  await f.getByRole('button', { name: 'Prova Habibi' }).click();
  await expect(f.locator('#atWord')).toHaveValue('Habibi');
  await f.locator('#atWord').fill('ÅÄÖ 2026');
  await expect(at(page, 'word-add')).toBeEnabled();
  await expect(at(page, 'tab-saved')).toBeInViewport({ ratio: 0.9 });
  await expect(at(page, 'tab-form')).toBeInViewport({ ratio: 0.9 });
  await at(page, 'view').click();
  await expect(at(page, 'view')).toHaveText('Visa strass');
  await at(page, 'tab-image').click();
  await at(page, 'tab-text').click();
  await expect(f.locator('#atWord')).toHaveValue('ÅÄÖ 2026');
});

test('in-place atelier navigation preserves the current draft', async ({ page }) => {
  await page.route('**/_atelier/*', (route) => route.fulfill({ json: { text: false, image: false } }));
  await page.goto(entry);
  const f = ui(page);
  await f.locator('#atIdea').fill('En ros med blad');
  await page.evaluate(() => history.pushState(null, '', '?tool=atelier&mode=image'));
  await expect(f.locator('#atArtIdea')).toBeVisible();
  await page.evaluate(() => history.pushState(null, '', '?tool=atelier&mode=text'));
  await f.getByRole('button', { name: 'Skapa en AI-bild' }).click();
  await expect(f.locator('#atArtIdea')).toBeVisible();
  await at(page, 'tab-form').click();
  await expect(f.locator('#atIdea')).toHaveValue('En ros med blad');
});

test('a reference can go straight to the stone editor without installing a model', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  const sent: string[] = [];
  await page.route('**/_atelier/*', (route) => {
    if (route.request().method() === 'POST') sent.push(route.request().url());
    return route.fulfill({ json: { text: false, image: false } });
  });
  await page.goto(entry + '&mode=image');
  const f = ui(page);
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillRect(20, 92, 210, 70);
    return c.toDataURL('image/png').split(',')[1];
  });
  await f
    .locator('#atFile')
    .setInputFiles({ name: 'mark.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(at(page, 'generate')).toBeDisabled();
  await expect(f.getByRole('button', { name: 'Skapa strassmall av originalet' })).toBeInViewport({ ratio: 0.95 });
  await expect(f.getByRole('button', { name: 'Skapa ny AI-bild' })).toBeInViewport({ ratio: 0.95 });
  await expect(f.locator('#atSheetEstimate')).toContainText('ca 1 ark');
  await at(page, 'detail-image').click();
  await expect(f.locator('#atSheetEstimate')).toContainText('ca 2 ark');
  await f.locator('[data-option=width]').fill('90');
  await at(page, 'convert-ref').click();
  await expect(f.locator('#imWidth4')).toHaveValue('90');
  await expect(f.locator('#imNotice4')).toContainText('90 × 30 mm');
  expect(sent).toEqual([]);
});

test('adding a word to an existing project preserves the previous motif and one undo restores it', async ({
  page,
}) => {
  await page.route('**/_atelier/*', (route) => route.fulfill({ json: { text: false, image: false } }));
  await page.goto(entry);
  const f = ui(page);
  await f.locator('#atIdea').fill('Drake utan dekor, 12 cm');
  await at(page, 'interpret').click();
  await expect(f.locator('[data-option=kind]')).toHaveValue('dragon');
  await expect(f.locator('[data-option=decoration]')).toHaveValue('none');
  await at(page, 'add').click();
  const original = await project(page);
  await expect(f.locator('.saved')).toHaveText(
    /Sparat lokalt|Väntar på synk|Synkar…|Offline · sparat|Synkat|Logga in för synk|Synkfel/
  );
  await page.goto(entry + '&mode=text');
  await f.locator('#atWord').fill('Sky');
  await at(page, 'word-add').click();
  const combined = await project(page);
  expect(combined.objects).toHaveLength(2);
  expect(combined.objects[0]).toEqual(original.objects[0]);
  expect(combined.objects[1]).toMatchObject({ type: 'text', text: 'Sky' });
  await f.locator('[data-act=undo]').first().click();
  expect((await project(page)).objects).toEqual(original.objects);
});
