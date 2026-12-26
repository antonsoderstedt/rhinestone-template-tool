import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const panel = (page: Page) => page.getByTestId('crystal-composer');
async function open(page: Page, text = false, image = false) {
  await page.route('**/_atelier/status', (r) => r.fulfill({ json: { text, image, vision: false } }));
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await page.keyboard.press('Control+k');
  await expect(btn(page, 'Skapa på plagget')).toBeVisible();
}
async function write(page: Page, value: string) {
  const f = page.locator('#crystal-message');
  await f.fill(value);
  await f.press('Enter');
}
const apply = (page: Page) => btn(page, 'Använd förslag');
test('a local drawing lands on the garment and exact edits, variants and resume do not ask AI again', async ({
  page,
}) => {
  let calls = 0;
  await page.route('**/_atelier/compose', (r) => {
    calls++;
    const req = r.request().postDataJSON();
    expect(req.prompt).toContain('byxben');
    expect(Object.hasOwn(req, 'photo')).toBe(false);
    return r.fulfill({
      json: {
        drawing: {
          title: 'Nattregn',
          palette: ['#c3deff'],
          parts: [
            {
              kind: 'path',
              x: 50,
              y: 50,
              w: 73,
              h: 86,
              count: 1,
              turns: 3,
              tilt: 0,
              ink: 0,
              fill: 'outline',
              points: [
                [15, 4],
                [70, 29],
                [10, 54],
                [63, 84],
                [45, 96],
              ],
            },
          ],
        },
      },
    });
  });
  await open(page, true);
  await write(page, 'Skapa ett eget mönster med slingor och stora fjärilar på båda byxbenen.');
  await expect(panel(page)).toContainText('Nattregn');
  await expect(apply(page)).toBeEnabled();
  await btn(page, 'Variant 3').click();
  await expect(btn(page, 'Variant 3')).toHaveAttribute('aria-pressed', 'true');
  await btn(page, 'Original').click();
  await expect(apply(page)).toBeDisabled();
  await btn(page, 'Förslag').click();
  await write(page, 'Ersätt fjärilarna med små kors. Behåll resten.');
  await expect(panel(page)).toContainText('Kors');
  await btn(page, 'Ångra steg').click();
  await expect(panel(page)).toContainText('Fjäril');
  await write(page, 'Jag har bara 2 000 SS6-stenar hemma');
  await expect(panel(page)).toContainText('max 2000 totalt');
  await apply(page).click();
  await btn(page, 'Fortsätt med mönstret').click();
  await expect(apply(page)).toBeEnabled();
  await write(page, 'Gör fjärilarna röda');
  await apply(page).click();
  expect(calls).toBe(1);
  await expect(panel(page)).toHaveCount(0);
});
test('manual geometry works without AI and a failed request never replaces a good sketch', async ({
  page,
}) => {
  const calls: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/_atelier/') && r.method() === 'POST') calls.push(r.url());
  });
  await open(page);
  await btn(page, 'Skapa på plagget').click();
  await write(page, 'En slinga med stjärnor på båda byxbenen, max 800 nya stenar');
  await expect(apply(page)).toBeEnabled();
  await write(page, 'Jag har bara 8 stenar hemma');
  await expect(panel(page).getByRole('alert')).toContainText('Föregående förslag ligger kvar');
  await expect(panel(page)).toContainText('max 800 nya');
  await panel(page).getByText('Placering, stenar och material', { exact: true }).click();
  await panel(page).getByLabel('Max stenar').fill('150');
  await expect(btn(page, 'Variant 3')).toBeDisabled();
  await expect(apply(page)).toBeDisabled();
  await btn(page, 'Avbryt förslag').click();
  await expect(btn(page, 'Fortsätt med mönstret')).toHaveCount(0);
  expect(calls).toEqual([]);
});
for (const sketch of [true, false]) {
  test('draw directly on fabric using ' + (sketch ? 'an open guide' : 'a closed lasso'), async ({ page }) => {
    await open(page);
    await btn(page, 'Skapa på plagget').click();
    await btn(page, sketch ? 'Rita linje' : 'Ringa in yta').click();
    const canvas = page.getByRole('application', { name: 'Designyta i millimeter' });
    const box = (await canvas.boundingBox())!;
    const point = (x: number, y: number) =>
      page.mouse.move(box.x + box.width / 2 + x * box.height, box.y + box.height * y, { steps: 10 });
    await point(-0.12, 0.57);
    await page.mouse.down();
    await point(-0.063, 0.6);
    await point(-0.069, 0.71);
    await point(-0.12, 0.71);
    await page.mouse.up();
    await expect(panel(page)).toContainText(sketch ? 'Linjen är ritad' : 'Ytan är inringad');
    await write(page, sketch ? 'En silverslinga på byxbenet' : 'Ett fält av glitter på byxbenet');
    await expect(apply(page)).toBeEnabled();
    await expect(panel(page)).toContainText(sketch ? 'Egen linje' : 'Inringad yta');
    await btn(page, 'Ny skiss').click();
    await expect(panel(page).getByRole('alert')).toHaveCount(0);
    await expect(panel(page)).toContainText(sketch ? 'Egen linje' : 'Inringad yta');
  });
}
test('mobile preview can be inspected and dismissed with no changes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await btn(page, 'Skapa på plagget').click();
  await write(page, 'En måne med stjärnor på båda byxbenen');
  const compare = btn(page, 'Se förslaget på plagget');
  await expect
    .poll(() =>
      compare.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      })
    )
    .toBe(true);
  await compare.click();
  await btn(page, 'Tillbaka till Crystal').click();
  await expect(apply(page)).toBeEnabled();
  expect(await panel(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(3);
  await btn(page, 'Avbryt förslag').click();
});
test('a curve can be reinterpreted as an illustration with a single image call and reversible local conversions', async ({
  page,
}) => {
  const png = await sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="200"><rect width="160" height="200" fill="black"/><ellipse fill="white" cx="80" cy="100" rx="64" ry="83"/></svg>'
    )
  )
    .png()
    .toBuffer();
  let made = 0;
  await page.route('**/_atelier/compose', (r) =>
    r.fulfill({
      json: {
        drawing: {
          title: 'Blad',
          palette: ['#ecf3ff'],
          parts: [
            {
              kind: 'path',
              x: 50,
              y: 50,
              w: 76,
              h: 84,
              count: 1,
              turns: 3,
              tilt: 0,
              ink: 0,
              fill: 'outline',
              points: [
                [20, 5],
                [80, 30],
                [20, 60],
                [56, 95],
              ],
            },
          ],
        },
      },
    })
  );
  await page.route('**/_atelier/text', (r) => r.fulfill({ json: { imagePrompt: 'Simple leaf' } }));
  await page.route('**/_atelier/image', (r) => {
    made++;
    return r.fulfill({ json: { image: 'data:image/png;base64,' + png.toString('base64') } });
  });
  await open(page, true, true);
  await btn(page, 'Skapa på plagget').click();
  const engine = panel(page).getByLabel('Skapa med');
  await engine.selectOption('curves');
  await write(page, 'Ett eget löv på vänster byxben');
  await btn(page, 'Prova som illustration').click();
  const method = panel(page).getByLabel('Gör bilden till strass');
  await expect(method).toHaveValue('detail');
  const tone = panel(page).getByLabel('Placera stenar på');
  await expect(tone).toHaveValue('light');
  await tone.selectOption('dark');
  await expect(tone).toHaveValue('dark');
  await btn(page, 'Ångra steg').click();
  await expect(tone).toHaveValue('light');
  await panel(page).getByText('Visa bilden före strass', { exact: true }).click();
  await expect(panel(page).getByRole('img', { name: 'Illustration före stensättning' })).toBeVisible();
  await method.selectOption('outline');
  await expect(apply(page)).toBeEnabled();
  await method.selectOption('filled');
  await expect(method).toHaveValue('filled');
  await expect(apply(page)).toBeEnabled();
  await btn(page, 'Ångra steg').click();
  await expect(method).toHaveValue('outline');
  await btn(page, 'Ångra steg').click();
  await btn(page, 'Ångra steg').click();
  await expect(engine).toHaveValue('curves');
  expect(made).toBe(1);
});
