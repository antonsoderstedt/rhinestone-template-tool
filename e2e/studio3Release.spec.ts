import { test, expect } from '@playwright/test';
import { readDownload } from './helpers';
import sharp from 'sharp';

const layer = {
  id: 'a11',
  name: 'Prov',
  type: 'stroke',
  ss: 'SS6',
  x: 0,
  y: 0,
  w: 12,
  h: 5,
  a: 0,
  gap: 0.7,
  color: '#efefef',
  pts: [
    [-1 / 3, 0],
    [0, 0],
    [1 / 3, 0],
  ],
};
const side = { dx: -105, dy: 170, w: 90, h: 90, objects: [layer] };
const old = {
  version: 'rhinestone-studio-2.0',
  fav: [],
  assets: {},
  doc: {
    name: 'Gamla stenar',
    kind: 'jeans',
    model: 'jeans',
    tone: '#172334',
    bg: '#101015',
    side: 'back',
    garmentSize: 'M',
    ...side,
    otherSide: { ...side, dx: 105 },
  },
};
test('another tab cannot silently delete an edited inspiration card or duplicate a pin', async ({
  page,
  context,
}) => {
  const second = await context.newPage();
  const image = await sharp({ create: { width: 128, height: 128, channels: 3, background: '#223344' } })
    .png()
    .toBuffer();
  for (const tab of [page, second]) {
    await tab.goto('/studio3?tool=inspiration');
    await tab.getByText('Importera pins med källor', { exact: true }).click();
    await tab.getByLabel('Källa till nya bilder').fill('https://se.pinterest.com/pin/123456789/');
  }
  const file = { name: 'Testpin.png', mimeType: 'image/png', buffer: image };
  await page.getByLabel('Välj inspirationsbilder').setInputFiles(file);
  await page.getByRole('button', { name: 'Öppna Testpin' }).click();
  await second.getByLabel('Välj inspirationsbilder').setInputFiles(file);
  await expect(second.getByText(/dubblett|hoppades över|redan sparad/i).last()).toBeVisible();
  await second.goto('/studio3?tool=inspiration');
  await second.getByRole('button', { name: 'Öppna Testpin' }).click();
  await second.getByLabel('Namn', { exact: true }).fill('Ändrad pin');
  await second.getByRole('button', { name: 'Spara ändringar' }).click();
  await expect(second.getByText('Ändrad pin', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Ta bort från Inspiration' }).click();
  await page.getByRole('button', { name: 'Ta bort kopian' }).click();
  await expect(page.getByText(/ändrats eller tagits bort i en annan flik/)).toBeVisible();
  await page.goto('/studio3?tool=inspiration');
  await expect(page.getByRole('button', { name: 'Öppna Ändrad pin' })).toHaveCount(1);
});
test('failed autosave leaves the design available for manual download', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...data: Parameters<typeof put>) {
      if (this.name === 'looks') this.transaction.abort();
      return put.apply(this, data);
    };
  });
  await page.goto('/studio3?tool=projects');
  await page.getByLabel('Projektnamn').fill('Inte sparat');
  await expect(page.getByText(/Kunde inte spara · hämta projektfil/).first()).toBeAttached();
  await page.getByRole('button', { name: 'Nytt projekt', exact: true }).click();
  await expect(page.getByText(/Kunde inte spara originalet/).first()).toBeVisible();
  await expect(page.getByLabel('Projektnamn')).toHaveValue('Inte sparat');
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Spara projektfil', exact: true }).click();
  expect(JSON.parse(await readDownload(await file)).name).toBe('Inte sparat');
});
test('a damaged draft leaves other projects reachable', async ({ page }) => {
  await page.goto('/studio3?tool=projects');
  await page.getByLabel('Projektnamn').fill('Bra skiss');
  await expect(page.getByText('Sparat lokalt', { exact: true }).first()).toBeAttached();
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const r = indexedDB.open('rhinestone-studio3');
        r.onsuccess = () => {
          const tx = r.result.transaction('looks', 'readwrite');
          tx.objectStore('looks').add({
            key: 'broken',
            changed: Date.now() + 100,
            revision: 'bad',
            project: {},
          });
          tx.oncomplete = () => {
            r.result.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      })
  );
  await page.reload();
  await expect(page.getByText(/skadat utkast har lämnats/)).toBeVisible();
  await page.getByRole('button', { name: /^Bra skiss/ }).click();
  await expect(page.getByLabel('Projektnamn')).toHaveValue('Bra skiss');
});
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('rt-language', 'sv'));
});
test('opens a two-sided older project as an independent stone copy', async ({ page }) => {
  await page.goto('/studio3');
  const projects = page.getByRole('button', { name: 'Mina projekt', exact: true });
  await projects.first().click();
  await page.getByText('Öppna Studio 2-projekt', { exact: true }).click();
  const upload = page.getByLabel('Läs Studio 2-fil');
  await upload.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByText('Kontrollera att filen är ett komplett Studio 2-projekt.')).toBeVisible();
  await upload.setInputFiles({
    name: 'old.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(old)),
  });
  await expect(page.getByText('2 lager · 6 stenar totalt')).toBeVisible();
  await expect(page.locator('iframe[title="Läs Studio 2-projekt"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Öppna som Studio 3-kopia' }).click();
  await expect(page.getByLabel('Projektnamn')).toHaveValue('Gamla stenar · från Studio 2');
  await projects.first().click();
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Spara projektfil', exact: true }).click();
  const p = JSON.parse(await readDownload(await file));
  expect(p.layers).toHaveLength(2);
  expect(p.layers.map((l: { side: string }) => l.side)).toEqual(['back', 'front']);
  expect(p.layers.map((l: { x: number }) => l.x)).toEqual([-105, 105]);
  expect(p.layers[0].dots.map((d: { x: number }) => d.x)).toEqual([-4, 0, 4]);
});

test('project links resume exactly the requested draft and keep the chosen tool', async ({ page }) => {
  await page.goto('/studio3?tool=projects');
  const name = page.getByLabel('Projektnamn');
  await page.getByRole('button', { name: 'Nytt projekt', exact: true }).click();
  await name.fill('Skiss ett');
  await expect(page.getByText('Sparat lokalt', { exact: true }).first()).toBeAttached();
  await page.getByRole('button', { name: 'Mina projekt', exact: true }).first().click();
  await page.getByRole('button', { name: 'Nytt projekt', exact: true }).click();
  await name.fill('Skiss två');
  await expect(page.getByText('Sparat lokalt', { exact: true }).first()).toBeAttached();
  await page.goto('/workspace');
  const earlier = page.locator('a[href*="project="]').filter({ hasText: 'Skiss ett' });
  if (!(await page.locator('a[href*="/studio3"]').count())) {
    const key = await page.evaluate(
      () =>
        new Promise<string>((resolve, reject) => {
          const r = indexedDB.open('rhinestone-studio3');
          r.onerror = () => reject(r.error);
          r.onsuccess = () => {
            const items = r.result.transaction('looks').objectStore('looks').getAll();
            items.onsuccess = () => resolve(items.result.find((x) => x.project.name === 'Skiss ett').key);
          };
        })
    );
    await page.goto('/studio3?project=' + key);
  } else {
    await expect(page.locator('nav a[href*="/studio3"]').first()).toBeVisible();
    await earlier.first().click();
  }
  await expect(name).toHaveValue('Skiss ett');
  await page.goto('/studio3?tool=draw');
  await expect(page.getByRole('heading', { name: 'Stenpensel' })).toBeVisible();
  await page.goto('/studio3?project=unknown');
  await expect(page.getByText(/Projektet finns inte i den här webbläsaren/)).toBeVisible();
});

test('manual search, inspiration and profile shortcuts also work on a narrow screen with Crystal hidden', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('studio3.showCrystal', 'false'));
  await page.goto('/studio3');
  await page.getByRole('button', { name: 'Hitta verktyg' }).click();
  const query = page.getByRole('searchbox', { name: 'Sök verktyg eller uppgift' });
  await query.fill('söm');
  await query.press('Enter');
  await expect(page.getByRole('heading', { name: 'Stenpensel' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fråga Crystal' })).toHaveCount(0);
  await page.goto('/studio3?tool=inspiration');
  await expect(page.getByText(/Pinterest/).first()).toBeVisible();
  await page.goto('/studio3?tool=profile-import');
  await expect(page.getByRole('button', { name: 'Välj profilfil' })).toBeVisible();
  await page.goto('/studio3?tool=profile-export');
  await expect(page.getByRole('button', { name: 'Hämta profilfil' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('an unavailable placement explains how to correct the prompt before using local AI', async ({
  page,
}) => {
  const posts: string[] = [];
  await page.route('**/_atelier/status', (route) =>
    route.fulfill({ json: { text: true, image: true, vision: false } })
  );
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/_atelier/')) posts.push(request.url());
  });
  await page.goto('/studio3');
  await page.getByRole('button', { name: 'Fråga Crystal på arbetsytan' }).click();
  const message = page.locator('#crystal-message');
  const prompt = 'Skapa ett eget mönster med en sol på bröstet';
  await message.fill(prompt);
  await message.press('Enter');
  await expect(page.getByTestId('crystal-composer').getByRole('alert')).toContainText(
    /Bröst.*Jeans.*byxbenen/i
  );
  await expect(message).toHaveValue(prompt);
  expect(posts).toEqual([]);
});
test('a successful backup of one draft does not hide a failure on a different draft', async ({ page }) => {
  let rejectFirst = true;
  await page.route('**/_studio3/archive', async (route) => {
    const data = route.request().postDataJSON();
    if (rejectFirst && data.action === 'save' && data.project.name === 'Första kopian')
      return route.fulfill({ status: 422, json: {} });
    await route.continue();
  });
  await page.goto('/studio3?tool=projects');
  if (!['3031', '3033'].includes(new URL(page.url()).port)) {
    await expect(page.getByText(/Nattlig säkerhetskopia/)).toHaveCount(0);
    return;
  }
  const name = page.getByLabel('Projektnamn');
  const panel = () => page.getByRole('button', { name: 'Mina projekt', exact: true }).first().click();
  const toggle = page.getByText(/Nattlig säkerhetskopia/);
  await page.getByRole('button', { name: 'Nytt projekt', exact: true }).click();
  await name.fill('Första kopian');
  await panel();
  await expect(toggle).toContainText('Kontrollera');
  await page.getByRole('button', { name: 'Nytt projekt', exact: true }).click();
  await name.fill('Andra kopian');
  await panel();
  await toggle.click();
  await expect(page.getByLabel('Projekt och kopia')).toContainText('Andra kopian');
  await expect(toggle).toContainText('Kontrollera');
  rejectFirst = false;
  await page.getByRole('button', { name: 'Kontrollera kopior nu' }).click();
  await expect(toggle).toContainText('Aktiv');
  await expect(page.getByLabel('Projekt och kopia')).toContainText('Första kopian');
});
test('a local backup opens a copy without replacing the existing project', async ({ page }) => {
  await page.goto('/studio3?tool=projects');
  if (!['3031', '3033'].includes(new URL(page.url()).port)) {
    await expect(page.getByText(/Nattlig säkerhetskopia/)).toHaveCount(0);
    return;
  }
  const name = page.getByLabel('Projektnamn');
  await page.getByRole('button', { name: 'Nytt projekt', exact: true }).click();
  await name.fill('Arkivprov');
  await expect(page.getByText('Sparat lokalt', { exact: true }).first()).toBeAttached();
  await page.getByRole('button', { name: 'Mina projekt', exact: true }).first().click();
  await page.getByText(/Nattlig säkerhetskopia/).click();
  await expect(page.getByLabel('Projekt och kopia')).toContainText('Arkivprov');
  await page.getByRole('button', { name: 'Öppna som ny kopia' }).click();
  await expect(name).toHaveValue('Arkivprov · återställd');
  await expect(page.getByText('Sparat lokalt', { exact: true }).first()).toBeAttached();
  await page.reload();
  await expect(name).toHaveValue('Arkivprov · återställd');
  await page.getByRole('button', { name: 'Mina projekt', exact: true }).first().click();
  await expect(page.getByRole('button', { name: /^Arkivprov/ })).toHaveCount(2);
});
