import { test, expect, type Page } from '@playwright/test';
import { readDownload } from './helpers';

const path = '/rhinestone/studio/';
if (process.env.E2E_CHANNEL) test.use({ channel: process.env.E2E_CHANNEL });
const vaultKey = 'rhinestone-studio2-vault';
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

test('a translated V1 working layer and a fixed part keep both centres, colours and holes in the SVG', async ({ page }) => {
  await open(page);
  const frame = editor(page);
  const stones = [{ id: 'moved', x: 35, y: 20, stoneColour: '#c8262d', holeDiameterMm: 3.42, stoneSize: 'SS10' }];
  const moved = {
    schemaVersion: 1, savedAt: '2026-01-01', projectName: 'Flyttad', objectVersion: 1,
    generatorState: { generatorId: 'manual-editor', includeGuideBox: false, paddingMm: 3, stones },
    editableState: { isEditable: true, stones, originalGeneratorState: null },
    workingOffset: { x: 20, y: 10 },
    parts: [{ id: 'part', name: 'Ficka', offsetX: 3, offsetY: -4,
      stones: [{ id: 'fixed', x: 2, y: 14, stoneColour: '#123456', holeDiameterMm: 2.54, stoneSize: 'SS6' }],
    }],
  };
  await frame.locator('#project').setInputFiles({
    name: 'v1.rhinestone.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(moved)),
  });
  await expect(fileButton(page)).toHaveText('Flyttad');
  await frame.locator('[data-act=produce]').first().click();
  await frame.locator('[data-prod=verify]').click();
  const [file] = await Promise.all([page.waitForEvent('download'), frame.locator('[data-prod=one]').click()]);
  const holes = [...(await readDownload(file)).matchAll(/<circle\b[^>]+>/g)].map(([tag]) => {
    const attrs = Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]+)"/g)].map(([, k, v]) => [k, v]));
    return [+attrs.cx, +attrs.cy, +attrs.r * 2, attrs['data-stone-colour'], attrs['data-stone-size']];
  });
  expect(holes).toHaveLength(2);
  expect(holes).toContainEqual([5, 10, 2.54, '#123456', 'SS6']);
  expect(holes).toContainEqual([35, 20, 3.42, '#c8262d', 'SS10']);
});

test('a project file with duplicate layer IDs cannot replace the open design', async ({ page }) => {
  await open(page);
  await nameProject(page, 'Behåll');
  await expect.poll(() => names(page)).toEqual(['Behåll']);
  const frame = editor(page);
  await frame.locator('[data-act="close"]').click();
  const before = await page.evaluate(key => localStorage.getItem(key)!, vaultKey);
  const bad = JSON.parse(before).studio2Designs[0].snapshot;
  bad.doc.name = 'Dublett';
  bad.doc.objects[1].id = bad.doc.objects[0].id;
  await frame.locator('#project').setInputFiles({
    name: 'duplicate.studio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)),
  });
  await expect(frame.locator('#toast')).toContainText('Originalet ligger kvar');
  await expect(fileButton(page)).toHaveText('Behåll');
  expect(await page.evaluate(key => localStorage.getItem(key), vaultKey)).toBe(before);
});

test('recent downloads use the selected project and its selected revision while another is open', async ({ page, browserName }) => {
  await open(page);
  const frame = editor(page);
  await nameProject(page, 'A original');
  await expect.poll(() => names(page)).toEqual(['A original']);
  await frame.locator('[data-act="close"]').click();
  await nameProject(page, 'A senast');
  await expect.poll(() => names(page)).toEqual(['A senast']);
  await frame.locator('[data-act="fork4"]').click();
  await frame.locator('#forkName4').fill('B');
  await frame.locator('[data-act="forkSave4"]').click();
  await expect(fileButton(page)).toHaveText('B');
  await fileButton(page).click();
  await frame.locator('[data-act="recent4"]').click();
  const card = frame.locator('.recent4 section').filter({ hasText: 'A senast' });
  for (const [label, name, filename] of [
    ['Hämta fil', 'A senast', 'A senast.studio.json'],
    ['Hämta föregående version', 'A original', 'A original · v1.studio.json'],
  ]) {
    const [download] = await Promise.all([
      page.waitForEvent('download'), card.getByRole('button', { name: label, exact: true }).click(),
    ]);
    // WebKit on Linux can replace spaces in the suggested filename with underscores.
    const filenames = browserName === 'webkit' ? [filename, filename.replaceAll(' ', '_')] : [filename];
    expect(filenames).toContain(download.suggestedFilename());
    expect(JSON.parse(await readDownload(download)).doc.name).toBe(name);
  }
});

test('importing measured holes and changing machines each require a new local approval', async ({ page }) => {
  await page.goto('/setup/');
  await page.locator('#setup-tab-approve').click();
  await page.locator('#setup-panel-approve input[type=file]').setInputFiles({
    name: 'profile.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify([{
      id: 'measured', name: 'Machine A', approvedAt: '2026-09-10T00:00:00.000Z',
      materialProfileId: 'magic-flock-cricut-maker', overrides: [{ stoneSize: 'SS10', holeDiameterMm: 3.42 }],
    }])),
  });
  const approval = page.getByRole('button', { name: 'Approve', exact: true });
  const confirm = page.getByRole('checkbox', { name: /this machine.*Machine A.*3.42/ });
  const active = () => page.evaluate(() => localStorage.getItem('rhinestone-active-calibration-profile'));
  await expect(approval).toBeDisabled();
  await expect.poll(active).toBeNull();
  await confirm.check();
  await approval.click();
  await expect.poll(active).toBe('measured');
  await page.getByRole('button', { name: 'Machine, blade or material changed' }).click();
  await expect.poll(active).toBeNull();
  await expect(confirm).not.toBeChecked();
  await expect(approval).toBeDisabled();
  await confirm.check();
  await approval.click();
  await expect.poll(active).toBe('measured');
});

test('My Designs exports the local-only revision and retries the same revision after quota recovery', async ({ page }) => {
  await open(page);
  await nameProject(page, 'Valvversion');
  await expect.poll(() => names(page)).toEqual(['Valvversion']);
  await editor(page).locator('[data-act="close"]').click();
  // Fill only this test's fresh browser context. Leave IndexedDB operational.
  await page.evaluate(() => {
    let length = 0;
    for (let size = 8 * 1024 * 1024; size >= 1; size /= 2) {
      try {
        localStorage.setItem('test-padding', 'x'.repeat(length + size));
        length += size;
      } catch (error) {
        if (!(error instanceof DOMException) || error.name !== 'QuotaExceededError') throw error;
      }
    }
  });
  await nameProject(page, 'Senaste lokalt');
  await expect(editor(page).locator('.saved')).toHaveText('Bara lokalt');
  await page.goto('/designs/');
  const latest = page.locator('article').filter({ hasText: 'Senaste lokalt' });
  await expect(latest).toContainText('Local only');
  await expect(page.locator('article').filter({ hasText: 'Valvversion' })).toContainText('Included in the next backup');
  const [copy] = await Promise.all([page.waitForEvent('download'), latest.getByRole('button', { name: 'Download project file' }).click()]);
  const file = JSON.parse(await readDownload(copy));
  expect(file.doc.name).toBe('Senaste lokalt');
  await page.evaluate(() => localStorage.removeItem('test-padding'));
  await latest.getByRole('button', { name: 'Retry saving to workspace' }).click();
  await expect(latest).toContainText('Included in the next backup');
  await expect.poll(() => names(page)).toEqual(['Senaste lokalt']);
  const [backup] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'Back up all designs', exact: true }).click(),
  ]);
  const json = JSON.parse(await readDownload(backup));
  expect(json.version).toBe(2);
  expect(json.studio2Designs).toHaveLength(1);
  expect(json.studio2Designs[0].revision).toBe(2);
  expect(json.studio2Designs[0].snapshot).toEqual(file);
});

test('vault selection forks a divergent local version atomically, even under storage pressure', async ({ page }) => {
  await open(page);
  await nameProject(page, 'Lokalt original');
  await expect.poll(() => names(page)).toEqual(['Lokalt original']);
  const id = await page.evaluate(key => {
    const vault = JSON.parse(localStorage.getItem(key)!);
    const remote = vault.studio2Designs[0];
    remote.snapshot.doc.name = 'Valvsversion';
    remote.snapshot.doc.objects = [];
    remote.revision++;
    remote.revisionId = 'changed-on-another-device';
    remote.updatedAt = new Date(Date.parse(remote.updatedAt) + 1).toISOString();
    localStorage.setItem(key, JSON.stringify(vault));
    return remote.designId;
  }, vaultKey);
  await page.goto(path + '?project=' + id);
  const frame = editor(page);
  const choose = frame.getByRole('button', { name: /Valv · Valvsversion/ });
  await expect(choose).toBeVisible();
  // Simulate a full disk after the insert is queued. The primary write must roll back too.
  await choose.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      const req = add.apply(this, args);
      if (this.name === 'projects') {
        IDBObjectStore.prototype.add = add;
        req.onsuccess = () => this.transaction.abort();
      }
      return req;
    };
  });
  await choose.click();
  await expect(frame.locator('#toast')).toContainText('Originalet ligger kvar');
  await page.reload();
  await expect(frame.getByRole('button', { name: /Lokalt · Lokalt original/ })).toBeVisible();
  await choose.click();
  await expect(fileButton(page)).toHaveText('Valvsversion');
  for (const name of ['Ändring ett', 'Ändring två']) {
    await nameProject(page, name);
    await expect.poll(() => names(page)).toEqual([name]);
    await frame.locator('[data-act=close]').click();
  }
  await page.reload();
  await expect(fileButton(page)).toHaveText('Ändring två');
  await fileButton(page).click();
  await frame.locator('[data-act=recent4]').click();
  await frame.locator('.projectCard4').filter({hasText:'Lokalt original · lokal kopia'}).click();
  await expect(fileButton(page)).toHaveText('Lokalt original · lokal kopia');
  await fileButton(page).click();
  const [file] = await Promise.all([page.waitForEvent('download'), frame.locator('[data-act=save]').click()]);
  expect(JSON.parse(await readDownload(file)).doc.objects.length).toBeGreaterThan(0);
});
