import { test, expect, type Page } from '@playwright/test';
import { readDownload } from './helpers';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const layer = (page: Page) => page.locator('[data-htv-layer]');
const vault = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('rhinestone-workspace-vault') || '{}').htvDesigns as {designId: string; name: string; snapshot: {layers: {name: string}[]}}[]);

test.beforeEach(async ({context, baseURL}) => {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === baseURL && (!url.pathname.startsWith('/api/') || url.pathname.startsWith('/api/outline-fonts/')) && route.request().method() === 'GET' ? route.continue() : route.abort();
  });
});

test('HTV recovery, missing links, locked layer and stale tabs', async ({page, context}) => {
  await page.goto('/htv');
  await button(page,'Hexagon').click();
  await button(page,'Save').click();
  await expect(page.getByText('HTV design saved to My Designs.')).toBeVisible();
  const id = (await vault(page))[0]!.designId;
  await page.goto('/htv');
  await button(page,'Heart').click();
  await page.getByTitle('Lock',{exact:true}).first().click();
  await expect(button(page,'Delete')).toBeDisabled();
  const url = '/htv?designId=' + encodeURIComponent(id);
  for (let i = 0; i < 3; i++) {
    await page.goto(url);
    await expect(layer(page)).toHaveCount(1);
  }
  await page.goto('/htv?designId=removed-test-id');
  await expect(page.getByText(/project is missing/)).toBeVisible();
  await page.getByRole('button',{name:/Open local draft.*Heart/i}).click();
  await expect(page.getByTitle('Unlock',{exact:true})).toBeVisible();
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await tab.goto(url);
    await expect(layer(tab)).toHaveCount(1);
  }
  await button(other,'Heart').click();
  await button(other,'Save').click();
  await expect(other.getByText('HTV design saved to My Designs.')).toBeVisible();
  await button(page,'Hexagon').click();
  await button(page,'Save').click();
  await expect(page.getByText(/separate copy/)).toBeVisible();
  const saved = await vault(page);
  expect(saved).toHaveLength(2);
  expect(saved.map(entry => entry.snapshot.layers.at(-1)?.name)).toEqual(['Hexagon','Heart']);
  expect(saved[0]!.designId).not.toBe(id);
  const link = page.locator('a[href^="/combine"][href*="?htv="]');
  await expect(link).toHaveAttribute('href',/^\/combine\/?\?htv=/);
  const target = new URL((await link.getAttribute('href'))!,page.url());
  expect(target.searchParams.get('htv')).toBe(saved[0]!.designId);
  await expect(page).toHaveURL(url=>url.searchParams.get('designId')===saved[0]!.designId);
  await page.reload();
  await expect(layer(page)).toHaveCount(2);
  await button(page,'Hexagon').click();
  await button(page,'Save').click();
  await expect(page.getByText('HTV design saved to My Designs.')).toBeVisible();
  const afterReload=await vault(page);
  expect(afterReload).toHaveLength(2);
  expect(afterReload.find(item=>item.designId===id)).toEqual(saved[1]);
  expect(afterReload.find(item=>item.designId===saved[0]!.designId)?.snapshot.layers).toHaveLength(3);
});

test('HTV prints a vector PDF for both a shape and a curved name, never changing Copy SVG', async ({page}) => {
  await page.goto('/htv');
  await page.evaluate(() => localStorage.setItem('rt-language','sv'));
  await page.reload();
  await expect(page.getByRole('textbox', {name: 'Projektnamn'})).toHaveValue('HTV-design utan namn');
  await button(page, 'Båge').click();
  await page.getByRole('button', {name:/Lägg till.*mm/}).click();
  await expect(page.locator('[data-production="ready"]')).toBeVisible();
  await button(page,'Spara').click();
  await expect(page.getByText('HTV-designen sparades i Projekt.')).toBeVisible();
  const savedId = (await vault(page))[0]!.designId;
  for (const withShape of [false,true]) {
    if (withShape) await button(page,'Hjärta').click();
    await button(page, 'Exportera').click();
    const modal = page.getByRole('dialog');
    await expect(modal).toContainText('Filen är spegelvänd');
    await expect(modal).toContainText('Sparas som');
    const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Spara som PDF').click()]);
    expect(file.suggestedFilename()).not.toContain('.svg');
    const pdf = await readDownload(file);
    expect(pdf).toMatch(/^%PDF-1.4/);
    expect(pdf).not.toContain('/Image');
    await expect(button(page, 'Kopiera SVG')).toBeVisible();
    const [svg] = await Promise.all([page.waitForEvent('download'), button(page,'Ladda ner SVG').click()]);
    const text = await readDownload(svg);
    expect(text).toContain('data-mirrored="true"');
    expect(text.match(/<path /g)).toHaveLength(withShape ? 2 : 1);
    expect(text).not.toContain('<image');
  }
  await page.evaluate(() => localStorage.setItem('rt-language','en'));
  await page.goto('/htv?designId=' + encodeURIComponent(savedId));
  await button(page, 'Export').click();
  await expect(page.getByRole('dialog')).toContainText('Already mirrored');
  await expect(page.getByRole('dialog')).toContainText('Saved as');
  const [svg] = await Promise.all([page.waitForEvent('download'), button(page,'Download SVG').click()]);
  expect(await readDownload(svg)).toContain('data-mirrored="true"');
});

test('HTV reopens the full SVG file with a long import name', async ({page}) => {
  const input = page.locator('input[type=file]').first();
  const downloadFile = async () => {
    await page.getByText('Save the design',{exact:true}).click();
    const [file] = await Promise.all([page.waitForEvent('download'), button(page,'Save design file').click()]);
    return { name: file.suggestedFilename(), mimeType: 'application/json', buffer: Buffer.from(await readDownload(file)) };
  };
  await page.goto('/htv');
  await input.setInputFiles({
    name: 'Sommar'.repeat(21)+'.svg', mimeType:'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><path d="M 0 0 L 100 0 L 50 50 Z"/></svg>'),
  });
  await expect(layer(page)).toHaveCount(1);
  const file = await downloadFile();
  const original = JSON.parse(file.buffer.toString());
  expect(original.layers[0].name).toHaveLength(120);
  await page.reload();
  await input.setInputFiles(file);
  await expect(layer(page)).toHaveCount(1);
  expect(JSON.parse((await downloadFile()).buffer.toString())).toEqual(original);
});

test('HTV selected font category passes contrast in both themes under keyboard focus', async ({page}) => {
  await page.goto('/htv');
  await page.getByRole('button',{name:/Place text.*mm/}).click();
  await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  const font = page.locator('aside button[aria-pressed=true]').filter({hasText:'Habibi'}).first();
  for (let i = 0; i < 2; i++) {
    await font.focus();
    await page.keyboard.press('Enter');
    await expect(font).toBeFocused();
    const violations = await font.evaluate(async item => {
      const axe = (window as Window & typeof globalThis & {axe: typeof import('axe-core')}).axe;
      const result = await axe.run(item, {runOnly: ['color-contrast']});
      return result.violations.map(v => v.nodes.map(node => node.failureSummary));
    });
    expect(violations).toEqual([]);
    if (!i) await page.getByRole('button',{name:/Switch to .* mode/}).first().click();
  }
});

test('HTV checks the visible cut shape and disables all edits on locked artwork', async ({page}) => {
  await page.goto('/htv');
  await button(page,'Circle').click();
  const scale = page.getByRole('spinbutton',{name:/Scale/});
  const rotation = page.getByRole('spinbutton',{name:/Rotation/});
  await scale.fill('5');
  await rotation.fill('45');
  await expect(page.locator('[data-production="ready"]')).toContainText('200 × 200 mm');
  await page.getByTitle('Lock',{exact:true}).first().click();
  await expect(scale).toBeDisabled();
  await expect(rotation).toBeDisabled();
  await expect(page.getByRole('button',{name:/^Red \(generic/})).toBeDisabled();
  await button(page,'Export').click();
  const [file] = await Promise.all([page.waitForEvent('download'),button(page,'Download SVG').click()]);
  expect(await readDownload(file)).toContain('width="212mm" height="212mm"');
  await page.goto('/htv');
  await page.locator('input[type=file]').first().setInputFiles({
    name:'paths.svg', mimeType:'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0 L40 0 L0 40 Z M20 10 L22 10 L22 12 Z"/></svg>'),
  });
  await page.getByRole('button',{name:/Sub-path 1/}).click();
  await page.getByRole('button',{name:/Sub-path 2/}).click();
  await expect(page.locator('[data-production="blocked"]')).toBeVisible();
  await expect(button(page,'Export')).toBeDisabled();
});

test('HTV exports a distinct third press when red overlaps black and red', async ({page}) => {
  await page.goto('/htv');
  for (const [x, color] of [[0,'Red'], [10,'Black'], [20,'Red']] as const) {
    await button(page,'Circle').click();
    await page.getByRole('spinbutton',{name:/^X\b/}).fill(String(x));
    await page.getByRole('button',{name:new RegExp('^' + color + ' .generic')}).click();
  }
  await button(page,'Export').click();
  await expect(page.getByRole('dialog')).toContainText('1. Red → 2. Black → 3. Red');
  const [zip] = await Promise.all([page.waitForEvent('download'),button(page,'Download press files (.zip)').click()]);
  const content = await readDownload(zip);
  expect(content).toContain('-3-red.svg');
  expect(content.match(/data-mirrored="true"/g)).toHaveLength(3);
});
