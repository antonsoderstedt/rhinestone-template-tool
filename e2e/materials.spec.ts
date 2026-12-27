import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { readDownload } from './helpers';

const frame = (page: Page) => page.frameLocator('iframe[title="Rhinestone Studio 2.0"]');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const act = (page: Page, name: string) =>
  frame(page)
    .locator('[data-at="' + name + '"]')
    .first();
async function doc(page: Page) {
  await frame(page).locator('#canvas').focus();
  const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  return JSON.parse(await readDownload(file)).doc;
}
test.beforeEach(async ({ context, baseURL }) => {
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/_atelier/')) return route.fulfill({ status: 404, body: '{}' });
    return url.origin === baseURL && !url.pathname.startsWith('/api/sync') ? route.continue() : route.abort();
  });
  await context.addInitScript(() => localStorage.setItem('rt-language', 'sv'));
});

test('free idea, precise spelling and two layers move together from the fitting room in one undo', async ({
  page,
}) => {
  await page.goto('/rhinestone/studio/?tool=atelier');
  const f = frame(page);
  await f.locator('#atIdea').fill('2 rosa ballonghundar med vingar, 14 cm, utan dekoration');
  await act(page, 'interpret').click();
  await expect(f.locator('#atArtIdea')).toHaveValue(/ballonghundar/);
  await page.reload();
  await f.locator('#atIdea').fill('En ballonghund med ett hjärta och texten ”O’Connor” under, 16 cm SS6');
  await act(page, 'interpret').click();
  await expect(f.locator('#atWord')).toHaveValue('O’Connor');
  await act(page, 'illustrate').click();
  await expect(f.locator('#atArtIdea')).toHaveValue('En ballonghund med ett hjärta');
  await expect(f.locator('[data-option=ss]')).toHaveValue('SS6');
  await expect(f.locator('[data-option=width]')).toHaveValue('160');
  await page.reload();
  await f.locator('#atIdea').fill('En fjäril med texten ”LUNA” under, 16 cm SS6');
  await act(page, 'interpret').click();
  await expect(f.locator('#atWord')).toHaveValue('LUNA');
  await expect(f.locator('#atCount')).toContainText('160 ×');
  await act(page, 'word-add').click();
  const before = await doc(page);
  expect(before.objects).toHaveLength(2);
  const tryOn = async (id: string) => {
    await f.locator('[data-act=fitting]:visible').first().click();
    await f.locator('#frModel').selectOption(id);
    await expect(f.locator('[data-fit=apply]')).toBeEnabled();
  };
  await tryOn('tote');
  await page.keyboard.press('Escape');
  expect(await doc(page)).toEqual(before);
  await tryOn('tote');
  await f.locator('[data-fit=apply]').click();
  const placed = await doc(page);
  expect(placed.model).toBe('tote');
  expect(placed.objects).toHaveLength(2);
  await page.keyboard.press('Control+z');
  expect((await doc(page)).objects).toEqual(before.objects);
  await page.keyboard.press('Control+Shift+z');
  expect((await doc(page)).objects).toEqual(placed.objects);
  await tryOn('tee');
  await f.locator('[data-fit=variant]').click();
  await expect(f.locator('#dialog')).not.toBeVisible();
  const copy = await doc(page);
  expect(copy.model).toBe('tee');
  expect(copy.name).not.toBe(placed.name);
  expect(copy.objects).toHaveLength(2);
});

test('180 mm curved name and bow keep 8 mm after save and reload, then export separate cuts', async ({
  page,
}) => {
  await page.goto('/htv');
  await button(page, 'Båge').click();
  await page.getByRole('button', { name: /Lägg till.*mm/ }).click();
  await button(page, 'Spara').click();
  await expect(page.locator('a[href^="/combine"][href*="?htv="]').first()).toBeVisible();
  await page.goto('/rhinestone/studio/?tool=atelier');
  const f = frame(page);
  await f.locator('#atIdea').fill('En rosett utan dekor, 75 mm, SS6');
  await act(page, 'interpret').click();
  await expect(f.locator('#atCount')).toContainText('75');
  await f.locator('[data-apply]').first().click();
  await f.locator('[data-act=produce]:visible').first().click();
  await f.locator('[data-prod=verify]').click();
  await f.locator('[data-prod=combine]').click();
  await page.waitForURL(/combine\/?\?stone=/);
  await page.locator('#chooseVinyl').selectOption({ index: 1 });
  await page.locator('[data-field=vinylWidth]').fill('180');
  await expect(page.locator('[data-production]')).toHaveAttribute('data-production', 'trial');
  await button(page, 'Spara variant').click();
  await page.waitForURL(/layout=/);
  await page.reload();
  await expect(page.locator('[data-field=gap]')).toHaveValue('8');
  const download = button(page, 'Hämta paket');
  await expect(download).toBeEnabled();
  const [file] = await Promise.all([page.waitForEvent('download'), download.click()]);
  expect(file.suggestedFilename()).toMatch(/^PROV-/);
  const zip = unzipSync(readFileSync(await file.path()));
  const read = (prefix: string) => strFromU8(zip[Object.keys(zip).find((k) => k.startsWith(prefix))!]);
  const { scene, layout } = JSON.parse(read('Guide/position-mm.json'));
  expect(layout.placement).toBeTruthy();
  expect(scene.vinyl.w).toBeCloseTo(180, 3);
  expect(scene.crystal.x - scene.vinyl.x - scene.vinyl.w).toBeCloseTo(8, 4);
  expect(read('HTV/')).toContain('data-mirrored="true"');
  expect(read('HTV/')).toContain('width="192mm"');
  expect(read('Strass/')).toContain('<circle ');
  expect(read('Strass/')).not.toContain('<path');
  expect(read('Guide/PROV-Placering.txt')).toContain('8 mm');
  await page.locator('[data-field=vinylWidth]').fill('150');
  await expect(download).toBeEnabled();
  await expect(page.locator('[data-production]')).not.toContainText('ändrats');
  await page.getByText('Ange egna zonmått', { exact: true }).click();
  await page.locator('[data-field=width]').fill('100');
  await expect(download).toBeDisabled();
  await page.setViewportSize({ width: 390, height: 824 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a garment plan survives a download and restore to empty storage with no private photo', async ({
  page,
}) => {
  await page.goto('/designs');
  const plan = {
    id: 'ficka',
    name: 'Min bakficka',
    updatedAt: '2026-12-21T17:10:00Z',
    areaId: null,
    garmentId: 'jeans',
    size: 'M',
    zoneId: 'back-pocket',
    ownW: '147,5',
    ownH: '155',
    sheetW: 180,
    sheetH: 220,
    offsetX: 7.2,
    offsetY: 5.3,
    stoneSize: 'SS6',
    pattern: 'grid',
    density: 'standard',
    copies: 1,
    seed: 23,
    mirrored: true,
    turned: false,
    quantities: { M: 3 },
  };
  await page.evaluate(
    (p) => localStorage.setItem('rt-garment-plans-v1', JSON.stringify([{ ...p, photo: 'private-photo' }])),
    plan,
  );
  await page.reload();
  const card = page.getByRole('link', { name: /Min bakficka/ }).first();
  await expect(card).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Säkerhetskopiera alla designer').click(),
  ]);
  const text = await readDownload(file);
  expect(text).not.toContain('private-photo');
  expect(JSON.parse(text).garmentPlans).toEqual([plan]);
  await page.evaluate(() => localStorage.removeItem('rt-garment-plans-v1'));
  await page.reload();
  await page
    .locator('input[type=file][accept*="application/json"]')
    .first()
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(card).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rt-garment-plans-v1')!))).toEqual([plan]);
  await card.click();
  await expect(page).toHaveURL(/garment.*ficka/);
});

test('one query finds existing motifs, saved recipes and own artwork and carries a new idea to the atelier', async ({ page }) => {
  await page.goto('/library');
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'Fjäril prov.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="10mm" viewBox="0 0 10 10"><circle cx="5" cy="5" r="2"/></svg>'),
  });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('rhinestone-workspace-vault') || '{}').assets?.length)).toBe(1);
  await page.goto('/rhinestone/studio/?tool=atelier');
  const f = frame(page);
  await act(page, 'save').click();
  await expect(f.locator('#atStatus')).toContainText('Sparat i');
  await page.goto('/rhinestone/studio/?tool=library');
  const search = f.locator('#query');
  await search.fill('fjaril');
  await expect(f.locator('.cards [data-drag]').first()).toBeVisible();
  const files = f.locator('#ideaFiles a').first();
  await expect(files).toContainText('Fjäril');
  const fileLink = await files.getAttribute('href');
  const recipe = f.locator('#ideaSaved button').first();
  await expect(recipe).toContainText('Fjäril');
  await recipe.click();
  await expect(f.locator('#atIdea')).toBeVisible();
  await page.keyboard.press('Escape');
  await search.fill('jeansficka');
  await expect(f.locator('.cards [data-drag]').first()).toBeVisible();
  const phrase = 'Skriv ”LUNA” i fetstil 16 cm SS6';
  await search.fill(phrase);
  await f.locator('[data-act="searchIdea"]').click();
  await expect(f.locator('#atIdea')).toHaveValue(phrase);
  await page.goto(fileLink!);
  await expect(page.locator('input[type=search]').first()).toHaveValue(/Fjäril/);
});

for (const action of ['edit', 'save']) {
  test('Papercraft protects an unopened draft on first ' + action + ' after a competing save', async ({ context, page }) => {
    const name = (p: Page) => p.getByLabel('Projektnamn', { exact: true }).first();
    const save = (p: Page) => button(p, 'Spara').first().click();
    await page.goto('/papercraft');
    await name(page).fill('Shared');
    await save(page);
    await page.waitForURL(/designId=/);
    const link = page.url();
    const second = await context.newPage();
    await second.goto(link);
    await expect(name(second)).toHaveValue('Shared');
    await name(page).fill('Draft from A');
    await expect.poll(() => page.evaluate(() => JSON.stringify(localStorage).includes('Draft from A'))).toBe(true);
    await page.close();
    await name(second).fill('Saved in B');
    await save(second);
    await expect.poll(() => second.evaluate(() => localStorage.getItem('rhinestone-workspace-vault'))).toContain('Saved in B');
    await second.close();
    const third = await context.newPage();
    await third.goto(link);
    await expect(third.getByText(/Det finns även ett lokalt utkast/)).toBeVisible();
    if (action === 'edit') await name(third).fill('Edited in C');
    else await save(third);
    await expect(third.getByText(/Det finns även ett lokalt utkast/)).toBeHidden();
    await third.reload();
    await expect(name(third)).toHaveValue(action === 'edit' ? 'Edited in C' : 'Saved in B');
    await button(third, 'Utkast').first().click();
    await expect(third.getByRole('dialog', { name: 'Lokala utkast' })).toContainText('Draft from A');
  });
}
