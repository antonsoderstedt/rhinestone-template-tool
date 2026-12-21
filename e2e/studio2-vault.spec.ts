import { test, expect, type Page } from '@playwright/test';
import { readDownload } from './helpers';

const path = '/rhinestone/studio/';
if (process.env.E2E_CHANNEL) test.use({ channel: process.env.E2E_CHANNEL });
const vaultKey = 'rhinestone-workspace-vault';
const editor = (page: Page) => page.frameLocator('iframe[title="Rhinestone Studio 2.0"]');
const fileButton = (page: Page) => editor(page).locator('button.doc');
async function open(page: Page) {
  await page.goto(path);
  const frame = editor(page);
  await frame.locator('[data-act="resume20"]').first().click();
  await expect(fileButton(page)).toBeVisible();
}
async function nameProject(page: Page, name: string) {
  const frame = editor(page);
  await fileButton(page).click();
  await frame.locator('#name').fill(name);
  await frame.locator('#name').press('Tab');
  await expect(fileButton(page)).toHaveText(name);
}
async function names(page: Page): Promise<string[]> {
  return page.evaluate(
    (key) =>
      JSON.parse(localStorage.getItem(key) || '{}').studio2Designs?.map(
        (item: { snapshot: { doc: { name: string } } }) => item.snapshot.doc.name
      ) ?? [],
    vaultKey
  );
}
test.beforeEach(async ({ context }) => {
  // Synthetic, isolated browser state. Never write these projects to a real workspace.
  await context.route('**/api/sync/**', (route) => route.fulfill({ status: 404 }));
  await context.route('**/design-library/studio2/**', (route) => route.fulfill({ status: 404 }));
});

test('2.0 keeps both tabs, the preceding version and a named conflict copy', async ({ context, page }) => {
  await open(page);
  await nameProject(page, 'Original');
  await expect.poll(() => names(page)).toEqual(['Original']);
  const other = await context.newPage();
  await other.goto(path);
  await expect(fileButton(other)).toHaveText('Original');
  await editor(page).locator('[data-act="close"]').click();
  await nameProject(page, 'Första fliken');
  await expect.poll(() => names(page)).toEqual(['Första fliken']);
  await nameProject(other, 'Andra fliken');
  await expect(editor(other).locator('.saved')).toHaveText('Spara kopia');
  await editor(other).locator('[data-act="fork4"]').click();
  await editor(other).locator('#forkName4').fill('Min egen kopia');
  await editor(other).locator('[data-act="forkSave4"]').click();
  await expect.poll(() => names(other)).toEqual(['Första fliken', 'Min egen kopia']);
  await editor(page).locator('[data-act="recent4"]').click();
  await editor(page).locator('[data-act^="restore4:"]').first().click();
  await expect(fileButton(page)).toHaveText('Original · återställd');
  await expect.poll(() => names(page)).toEqual(['Första fliken', 'Min egen kopia', 'Original · återställd']);
  await page.reload();
  await expect(fileButton(page)).toHaveText('Original · återställd');
});

test('2.0 imports prototype stores read-only, opens v1 holes and retains the project file when the workspace is full', async ({
  page,
}) => {
  await open(page);
  const doc = {
    name: 'Ficka',
    w: 145,
    h: 140,
    kind: 'jeans',
    side: 'back',
    tone: '#365776',
    bg: '#191b32',
    dx: 0,
    dy: 0,
    objects: [],
  };
  const old = [
    { id: 'a', rev: 12, time: 12345, data: { version: 'studio-4', doc, assets: {}, fav: [] } },
    {
      id: 'b',
      rev: 13,
      time: 12346,
      data: { version: 'studio-5', doc: { ...doc, name: 'Tröja' }, assets: {}, fav: [] },
    },
  ];
  await page.evaluate(async (rows) => {
    for (const row of rows)
      await new Promise<void>((ok, fail) => {
        const req = indexedDB.open(row.data.version.replace('-', '') + '-local', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('projects', { keyPath: 'id' });
        req.onsuccess = () => {
          const tx = req.result.transaction('projects', 'readwrite');
          tx.objectStore('projects').add(row);
          tx.oncomplete = () => {
            req.result.close();
            ok();
          };
          tx.onabort = fail;
        };
        req.onerror = fail;
      });
  }, old);
  const frame = editor(page);
  for (const row of old) {
    await fileButton(page).click();
    await frame.locator('[data-act="legacy4"]').click();
    await frame.locator('.recent4 section').filter({ hasText: row.data.doc.name }).getByRole('button').click();
    await expect(fileButton(page)).toHaveText(row.data.doc.name + ' · kopia');
    await expect.poll(() => names(page)).toContain(row.data.doc.name + ' · kopia');
  }
  expect(
    await page.evaluate(async () =>
      Promise.all(
        ['studio4-local', 'studio5-local'].map(
          (db) =>
            new Promise((ok, fail) => {
              const req = indexedDB.open(db);
              req.onsuccess = () => {
                const read = req.result.transaction('projects').objectStore('projects').getAll();
                read.onsuccess = () => {
                  req.result.close();
                  ok(read.result[0]);
                };
                read.onerror = fail;
              };
              req.onerror = fail;
            })
        )
      )
    )
  ).toEqual(old);

  const v1 = {
    schemaVersion: 1,
    savedAt: '2026-01-01',
    projectName: 'Äldre mall',
    generatorState: {
      generatorId: 'manual-editor',
      includeGuideBox: false,
      paddingMm: 3,
      stones: [{ id: 's1', x: 7, y: 8, holeDiameterMm: 3.42, stoneSize: 'SS10', stoneColour: '#ff1122' }],
    },
  };
  await frame
    .locator('#project')
    .setInputFiles({
      name: 'v1.rhinestone.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(v1)),
    });
  await expect.poll(() => names(page)).toContain('Äldre mall');
  await page.evaluate((key) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return write.call(this, k, v);
    };
  }, vaultKey);
  await nameProject(page, 'Lokalt utkast');
  await expect(frame.locator('.saved')).toHaveText('Bara lokalt');
  await expect.poll(() => names(page)).not.toContain('Lokalt utkast');
  const [download] = await Promise.all([page.waitForEvent('download'), frame.locator('[data-act="save"]').click()]);
  const json = JSON.parse(await readDownload(download));
  expect(json.version).toBe('rhinestone-studio-2.0');
  expect(json.doc.objects[0].pts).toEqual([[0, 0, '#ff1122', 'SS10', 3.42]]);
  await page.reload();
  await expect(fileButton(page)).toHaveText('Lokalt utkast');
});

test('2.0 backup can be restored and opened from My Designs on an empty device', async ({
  page,
  browser,
  baseURL,
}) => {
  await open(page);
  await nameProject(page, 'Backupkontroll');
  await expect.poll(() => names(page)).toEqual(['Backupkontroll']);
  await page.goto('/designs/');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Back up all designs', exact: true }).click(),
  ]);
  const text = await readDownload(download);
  expect(JSON.parse(text).studio2Designs[0].snapshot.doc.name).toBe('Backupkontroll');
  const second = await browser.newContext({ baseURL, locale: 'en-US' });
  try {
    await second.route('**/api/sync/**', (route) => route.fulfill({ status: 404 }));
    await second.route('**/design-library/studio2/**', (route) => route.fulfill({ status: 404 }));
    const restored = await second.newPage();
    await restored.goto('/designs/');
    await restored.locator('input[aria-label="Choose a backup file to restore"]').setInputFiles({
      name: 'studio.backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(text),
    });
    await restored.getByRole('button', { name: /Backupkontroll/ }).click();
    await expect(fileButton(restored)).toHaveText('Backupkontroll');
    await restored.goto(path + '?project=missing');
    await expect(editor(restored).getByRole('heading', { name: 'Projektet kunde inte öppnas' })).toBeVisible();
  } finally {
    await second.close();
  }
});

test('2.0 links ask which revision to open and retain the prior device copy after a remote edit', async ({
  page,
}) => {
  await open(page);
  await nameProject(page, 'Enheten');
  await expect.poll(() => names(page)).toEqual(['Enheten']);
  const id = await page.evaluate((key) => {
    const vault = JSON.parse(localStorage.getItem(key)!);
    const remote = vault.studio2Designs[0];
    remote.snapshot.doc.name = 'Valvet';
    remote.revision++;
    remote.revisionId = 'revision-from-second-device';
    remote.updatedAt = new Date(Date.parse(remote.updatedAt) + 1).toISOString();
    localStorage.setItem(key, JSON.stringify(vault));
    return remote.designId;
  }, vaultKey);
  await page.goto(path + '?project=' + id);
  const frame = editor(page);
  await expect(frame.getByRole('heading', { name: 'Välj version' })).toBeVisible();
  await frame.getByRole('button', { name: 'Valv · Valvet · v2' }).click();
  await expect(fileButton(page)).toHaveText('Valvet');
  await fileButton(page).click();
  await frame.locator('[data-act="recent4"]').click();
  await frame.locator('[data-act^="restore4:"]').click();
  await expect.poll(() => names(page)).toEqual(['Valvet', 'Enheten · återställd']);
});
