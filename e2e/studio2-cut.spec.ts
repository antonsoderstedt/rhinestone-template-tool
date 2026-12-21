import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { GARMENT_PRINTS, garmentPrint, printDefaults } from '../src/lib/rhinestone-engine/allOver/garmentPrints';
import {
  getDefaultMaterialProfile,
  getRecommendedHoleDiameter,
} from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import { readDownload } from './helpers';

const ui = (p: Page) => p.frameLocator('iframe[title="Rhinestone Studio 2.0"]');
const stone = (id = 'A', x = 0, c = '#ff4400') => ({
  id,
  name: 'Kristall ' + id,
  type: 'stroke',
  w: 20,
  h: 14,
  x,
  y: 0,
  a: 0,
  ss: 'SS6',
  gap: 0.6,
  color: '#ffffff',
  exact4: true,
  original: true,
  zone: 'pL',
  pts: [
    [-0.25, 0, c, 'SS6', null],
    [0.25, 0, c, 'SS6', null],
  ],
});

async function load(page: Page, name: string, objects: object[], options: object = {}) {
  const project = {
    version: 'rhinestone-studio-2.0',
    assets: {},
    fav: [],
    doc: {
      name,
      kind: 'jeans',
      side: 'back',
      zone: 'pL',
      dx: -105.45,
      dy: 182.7,
      w: 500,
      h: 500,
      tone: '#365776',
      bg: '#191b32',
      objects,
      ...options,
    },
  };
  await ui(page)
    .locator('#project')
    .setInputFiles({
      name: 'prov.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(project)),
    });
  await expect(ui(page).locator('header .doc')).toHaveText(name);
}

async function download(page: Page, key: string) {
  const file = page.waitForEvent('download');
  await ui(page)
    .locator('[data-prod="' + key + '"]')
    .click();
  return file;
}

async function svg(page: Page) {
  await ui(page).locator('[data-prod=verify]').click();
  return readDownload(await download(page, 'one'));
}

function circles(s: string) {
  return [...s.matchAll(/<circle\b[^>]+>/g)].map(([tag]) => {
    const attrs = Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]+)"/g)].map(([, k, v]) => [k, v]));
    return {
      x: +attrs.cx,
      y: +attrs.cy,
      d: 2 * +attrs.r,
      color: attrs['data-stone-colour'],
      ss: attrs['data-stone-size'],
    };
  });
}
const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (err) => errors.push(err.message));
  await page.route('**/api/sync/**', (route) => route.fulfill({ status: 404 }));
  await page.goto('/rhinestone/studio/');
  await ui(page).locator('[data-act=resume20]').first().click({ timeout: 15000 });
});
test.afterEach(() => expect(errors).toEqual([]));

test('a profile change blocks a conflicting move and leaves a second move intact after a targeted reset', async ({
  page,
}) => {
  const f = ui(page);
  const a = stone();
  a.pts.push([0.5, 0, '#ff4400', 'SS6', null]);
  const stoneEdits20 = [
    { u: 0.25, v: 0, x: -0.095, y: 0 },
    { u: 0.5, v: 0, x: 0.65, y: 0 },
  ];
  await load(page, 'Två flyttar', [{ ...a, stoneEdits20 }]);
  await f.locator('[data-act=produce]').click();
  expect(circles(await svg(page)).map((p) => p.x)).toEqual([-5, -1.9, 13]);
  await f.locator('[data-prod="tab:profile"]').click();
  await f.locator('[data-prod=custom]').click();
  const diameter = f.locator('[data-prod-key="diam:SS6"]');
  await diameter.fill('2.64');
  await diameter.press('Tab');
  await f.locator('[data-prod-key="ok:SS6"]').check();
  await expect(f.locator('[data-prod=verify]')).toBeDisabled();
  await expect(f.locator('[data-prod=one]')).toHaveCount(0);
  await f.locator('[data-prod="tab:overview"]').click();
  await expect(f.locator('.p4content')).toContainText('Sten 2');
  await f.locator('[data-prod=resetPending]').click();
  const verified = circles(await svg(page));
  expect(verified.map((p) => p.x)).toEqual([-5, 5, 13]);
  expect(verified.every((p) => p.d === 2.64)).toBe(true);
  await f.locator('#dialog [data-act=close]').click();
  await load(page, 'Saknad sten', [{ ...a, stoneEdits20: [{ u: 1.5, v: 0, x: 1, y: 0 }] }]);
  await f.locator('[data-act=produce]').click();
  await expect(f.locator('[data-prod=verify]')).toBeDisabled();
  await expect(f.locator('[data-prod=guide]')).toBeDisabled();
});

test('repairing two blocked edits one by one keeps export closed until both are clear', async ({ page }) => {
  const f = ui(page);
  const a = stone();
  a.pts.push([0.75, 0, '#ff4400', 'SS6', null], [1.25, 0, '#ff4400', 'SS6', null]);
  const stoneEdits20 = [
    { u: 0.25, v: 0, x: -0.095, y: 0 },
    { u: 1.25, v: 0, x: 0.905, y: 0 },
  ];
  const prod4 = { holes: { SS6: { d: 2.64, profile: getDefaultMaterialProfile().id } } };
  await load(page, 'Två krockar', [{ ...a, stoneEdits20 }], { prod4 });
  await f.locator('[data-act=produce]').click();
  for (const index of [2, 4]) {
    await expect(f.locator('[data-prod=verify]')).toBeDisabled();
    await f.locator('[data-prod=editPending]').click();
    await expect(f.locator('.stonePanel20 strong')).toHaveText('Sten ' + index);
    await f.locator('#canvas').focus();
    await page.keyboard.press('ArrowRight');
    await f.locator('[data-act=produce]').click();
  }
  const repaired = circles(await svg(page));
  expect(repaired.map((p) => p.x)).toEqual([-5, -1.8, 15, 18.2]);
});

test('SVG import shows and cuts only visible circles, or pauses on unsupported rules', async ({ page }) => {
  const f = ui(page);
  await load(page, 'Cirklar', []);
  const upload = (body: string) =>
    f.locator('#upload').setInputFiles({
      name: 'mall.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="50mm" viewBox="0 0 100 50">' +
          body +
          '</svg>'
      ),
    });
  const first = '<circle cx="10" cy="21" r="1.27" fill="#ff0000"/>';
  await upload('<style>circle {visibility:hidden}</style>' + first);
  await expect(f.locator('#imApply4')).toBeDisabled();
  await expect(f.locator('#imNotice4')).toContainText('Hålimport pausad');
  await f.getByRole('button', { name: 'Avbryt', exact: true }).click();
  for (const attr of [
    'style="scale:0"',
    'style="translate:10px 0"',
    'style="rotate:15deg"',
    'style="offset-path:path(\'M 0 0 L 10 5\')"',
    'style="stroke-dasharray:0 100"',
    'stroke-dasharray="0 100"',
    'font-size="0" stroke-width="1em"',
    'style="font-size:0;stroke-width:1ex"',
    'systemLanguage="zz"',
    'requiredExtensions="urn:unsupported"',
  ]) {
    await upload(first + '<g ' + attr + '><circle cx="30" cy="21" r="1.27" fill="none" stroke="#009900"/></g>');
    await expect(f.locator('#imApply4')).toBeDisabled();
    await expect(f.locator('#imNotice4')).toContainText('Hålimport pausad');
    await f.getByRole('button', { name: 'Avbryt', exact: true }).click();
  }
  for (const invalid of ['<circle rx="1.27" ry="1.27"/>', '<ellipse r="1.27"/>']) {
    await upload(first + invalid);
    await expect(f.locator('#imApply4')).toBeDisabled();
    await f.getByRole('button', { name: 'Avbryt', exact: true }).click();
  }
  await upload(
    first +
      '<g color="transparent"><circle cx="30" cy="21" r="1.27" color="currentColor" fill="currentColor"/></g>' +
      '<g transform="translate(5,0)" fill="#0f0"><circle cx="15" cy="21" r="1.27"/></g>' +
      '<circle cx="30" cy="21" r="1.27" style="fill:#0000ff"/>' +
      '<circle cx="40" cy="21" r="1.27" opacity="0" fill="#ff00ff"/>' +
      '<circle cx="50" cy="21" r="1.27" style="visibility:hidden" fill="#ff2200"/>' +
      '<circle cx="60" cy="21" r="1.27" fill="none" stroke="#22ad34"/>' +
      '<g style="opacity:0"><g>' +
      first +
      '</g></g><g visibility="hidden">' +
      first +
      '</g>'
  );
  await expect(f.locator('#imNotice4')).toContainText('4 stenar');
  const expected = ['#ff0000', '#00ff00', '#0000ff', '#22ad34'];
  for (const color of expected) await expect(f.locator('#imNotice4')).toContainText(color);
  await f.locator('#imApply4').click();
  await f.locator('[data-act=produce]').click();
  const holes = circles(await svg(page));
  expect(holes.map((p) => p.color)).toEqual(expected);
  expect(holes.map((p) => p.x)).toEqual([-40, -30, -20, 10]);
});

test('manual seam warning uses rotated hole edges and the guide follows a shift of 5 / -4 mm', async ({ page }) => {
  const f = ui(page);
  const zone = { measure4: { 'jeans-back-pL': { x: 0, y: 0, w: 80, h: 80, margin: 10 } } };
  await load(page, 'Sömsmån', [{ ...stone(), y: 24, a: 90 }], zone);
  await f.getByRole('button', { name: 'Plagg', exact: true }).click();
  await expect(f.locator('#right')).toContainText('utanför zonen');
  await f.locator('[data-act=produce]').click();
  await expect(f.locator('[data-prod=verify]')).toBeDisabled();
  await expect(f.locator('.p4content')).toContainText('nedtill 0,27 mm');
  await f.locator('[data-prod=acceptZone]').click();
  await f.locator('[data-prod=verify]').click();
  const archive = unzipSync(readFileSync((await (await download(page, 'zip')).path())!));
  const guide = strFromU8(archive['Placering.html']);
  expect(guide).toContain('sömsmån 10 mm');
  expect(guide).toContain('överhäng godkänt');
  expect(guide).toContain('<td>38,73 / 57,73</td>');
  await f.locator('#dialog [data-act=close]').click();
  await load(page, 'Flyttad', [{ ...stone('A', 5), y: 20, a: 90 }], zone);
  await f.locator('[data-act=produce]').click();
  await expect(f.locator('[data-prod=verify]')).toBeEnabled();
  expect(await readDownload(await download(page, 'guide'))).toContain('<td>43,73 / 53,73</td>');
});

test('the mapped colour, stock and export agree for both a selected source and the whole side', async ({
  page,
}) => {
  const f = ui(page);
  const prod4 = {
    map: { 'SS6/#ff4400': '#0000ff' },
    stock: { 'SS6/#0000ff': { available: 2, unit: 0.25, article: 'BLUE' } },
  };
  await load(page, 'Färgval', [stone(), stone('B', 30, '#0000ff')], { prod4 });
  await f.locator('[data-act="pick:A"]').first().click();
  await f.locator('[data-act=produce]').click();
  await f.locator('[data-prod="tab:stock"]').click();
  for (const n of [4, 2]) {
    if (n === 2) await f.locator('[data-prod=selection]').click();
    await expect(f.locator('[data-prod-key="map:0"]')).toHaveValue('#0000ff');
    await expect(f.locator('[data-prod-key="article:0"]')).toHaveValue('BLUE');
    await expect(f.locator('.p4material')).toContainText('Behövs' + n + ' st');
    await expect(f.locator('.p4material')).toContainText('Saknas' + (n - 2) + ' st');
    expect(circles(await svg(page)).map((p) => p.color)).toEqual(Array(n).fill('#0000ff'));
  }
});

for (const [id, action] of [
  ['accent', 'linkRepeat4'],
  ['rain', 'toArt4'],
]) {
  test(id + ' repeats with engine intervals, mixed SS and complete SVG readback', async ({ page }) => {
    const f = ui(page);
    const opts = printDefaults(GARMENT_PRINTS.find((d) => d.id === id)!, 'SS10');
    const original = garmentPrint(opts);
    const a = {
      id: 'A',
      type: 'motif',
      key: id,
      name: opts.design.sv,
      x: 0,
      y: 0,
      a: 0,
      ss: 'SS10',
      original: true,
      gap: opts.pitch - getRecommendedHoleDiameter('SS10'),
      w: opts.widthMm,
      h: opts.heightMm,
      fill: 'outline',
      color: '#ffffff',
    };
    await load(page, 'Upprepning', [a]);
    await f.locator('[data-act="pick:A"]').first().click();
    await expect(f.locator('#right')).toContainText('SS16');
    await f.locator('[data-act=uniform20]').click();
    await expect(f.locator('#right')).not.toContainText('Flera storlekar');
    await f.locator('[data-act=uniform20]').click();
    await f.locator('[data-act=repeat4]').click();
    const x = f.locator('[data-k=rx4]');
    const step = original.stepX.toString().replace('.', ',');
    await expect(x).toHaveValue(step);
    await expect(f.locator('[data-k=ry4]')).toHaveValue(original.stepY.toString().replace('.', ','));
    await x.fill('1');
    await expect(f.locator('#' + action)).toBeDisabled();
    await x.fill(String(original.stepX + 10));
    await expect(f.locator('#spanLabel4')).toContainText('Egen ändring');
    await x.fill(step);
    await f.locator('#' + action).click();
    await f.locator('[data-act=produce]').click();
    if (action === 'toArt4') await f.locator('[data-prod=selection]').click();
    await f.locator('[data-prod=verify]').click();
    const archive = unzipSync(readFileSync((await (await download(page, 'zip')).path())!));
    const guide = strFromU8(archive['Placering.html']);
    expect(guide).toContain('Steg X ' + step + ' mm');
    expect(guide).toContain('SS16');
    const all = Object.entries(archive).flatMap(([name, data]) =>
      name.endsWith('.svg') ? circles(strFromU8(data)) : []
    );
    expect(all.length).toBe(9 * original.stones.length);
    for (const size of ['SS10', 'SS16'] as const) {
      const expected = original.stones.filter((p) => p.stoneSize === size).length * 9;
      expect(all.filter((p) => p.ss === size && p.d === getRecommendedHoleDiameter(size)).length).toBe(expected);
    }
  });
}
