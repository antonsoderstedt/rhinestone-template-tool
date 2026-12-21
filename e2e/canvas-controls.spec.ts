import { expect, test } from '@playwright/test';
import { readDownload } from './helpers';

test('canvas controls preserve geometry and give space back', async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 739 });
  await page.goto('/rhinestone/recover/');
  const input = page.locator('textarea').first();
  await input.fill('CANVAS');
  const canvas = page.locator('svg[data-design-canvas]');
  const stones = canvas.locator('circle');
  await expect.poll(() => stones.count(), { timeout: 30000 }).toBeGreaterThan(10);
  const positions = () => stones.evaluateAll(nodes => nodes.map(n => [n.getAttribute('cx'), n.getAttribute('cy'), n.getAttribute('r')]));
  const before = await positions();
  const expanded = (await canvas.boundingBox())!;
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  await button('Close tool settings').click();
  await button('Close inspector').click();
  const collapsed = (await canvas.boundingBox())!;
  console.log({ expanded, collapsed });
  expect(collapsed.width).toBeGreaterThan(expanded.width + 350);
  const downloadSvg = async () => {
    await button('Export').click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    const override = dialog.locator('input[type=checkbox]').first();
    if (await override.count()) await override.check();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: /^Download (uncalibrated )?SVG$/ }).click(),
    ]);
    await expect(dialog).toHaveCount(0);
    return readDownload(download);
  };
  const svg = await downloadSvg();
  await button('High contrast').click();
  await expect(stones.first()).toHaveAttribute('fill', '#ffffff');
  expect(await positions()).toEqual(before);
  expect(await downloadSvg()).toBe(svg);
  await button('Actual size').click();
  await page.getByLabel('Measured length').fill('50');
  await button('Apply').click();
  await expect.poll(async () => canvas.evaluate(svg => svg.getBoundingClientRect().width / Number(svg.getAttribute('viewBox')?.split(' ')[2]))).toBeCloseTo(4, 2);
  await button('Show all').click();
  await button('Fit design').click();
  expect(await positions()).toEqual(before);
  await button('Open inspector').click();
  await button('Open tool settings').click();
});

test('export keyboard sequence with a visible focus ring and return to trigger', async ({ page }) => {
  await page.goto('/rhinestone/recover/');
  const input = page.locator('textarea').first();
  await input.fill('KEYS');
  await expect.poll(() => page.locator('svg[data-design-canvas] circle').count(), { timeout: 30000 }).toBeGreaterThan(10);
  await input.focus();
  const trigger = page.getByRole('button', { name: /^Export$/ }).first();
  for (let i=0; i<120; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => document.activeElement === document.body)) await page.locator('a[href="#main-content"]').focus();
    if (await trigger.evaluate(n => n === document.activeElement)) break;
  }
  await expect(trigger).toBeFocused();
  await expect.poll(() => trigger.evaluate(el => getComputedStyle(el).boxShadow !== 'none' || getComputedStyle(el).outlineStyle !== 'none')).toBe(true);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('add to canvas keeps a single object, scales a saved layer and undoes it', async ({ page }) => {
  await page.goto('/rhinestone/recover/');
  const input = page.locator('textarea').first();
  await input.fill('HI');
  const circles = page.locator('svg[data-design-canvas] circle[fill-opacity]');
  await expect.poll(() => circles.count(), { timeout: 30000 }).toBeGreaterThan(10);
  const count = await circles.count();
  const add = page.getByRole('button', { name: 'Add to canvas', exact: true }).first();
  await add.click();
  const bar = page.getByTestId('object-bar');
  await expect(bar).toBeVisible();
  await expect(circles).toHaveCount(count);
  const width = bar.getByLabel('W', { exact: true });
  const start = await width.inputValue();
  await width.fill('150,25');
  await width.press('Enter');
  await expect(width).toHaveValue('150.25');
  await expect(circles).toHaveCount(count);
  await bar.getByRole('button', { name: 'Delete', exact: true }).focus();
  await page.keyboard.press('Control+z');
  await expect(width).toHaveValue(start);
  await expect(circles).toHaveCount(count);
  await page.keyboard.press('Control+z');
  await expect(add).toBeVisible();
  await expect(circles).toHaveCount(count);
});

test('outline resizing previews the new count, cancel and apply stay separate', async ({page}) => {
  await page.goto('/rhinestone/recover/');
  const input = page.locator('textarea').first();
  await input.fill('');
  await expect(page.locator('svg[data-design-canvas] circle[fill-opacity]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add shape', exact: true }).click();
  const bar = page.getByTestId('object-bar');
  const width = bar.getByLabel('W', { exact: true });
  const start = await width.inputValue();
  const change = async () => {
    await width.fill('70');
    await width.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('figure')).toHaveCount(2);
    return dialog;
  };
  await change();
  await page.keyboard.press('Escape');
  await expect(width).toHaveValue(start);
  const dialog = await change();
  const count = await dialog.locator('figure').last().locator('circle').count();
  await dialog.getByRole('button', {name:'Apply'}).click();
  await expect(page.locator('svg[data-design-canvas] circle[fill-opacity]')).toHaveCount(count);
  await expect(width).not.toHaveValue(start);
});

test('laptop canvas keeps controls reachable, restores text focus and fits a full project row', async ({page}) => {
  await page.setViewportSize({width:1024,height:680});
  await page.goto('/rhinestone/recover/');
  const bar = page.getByRole('region', {name:'Project actions'});
  const field = page.locator('textarea').first();
  const button = (name:string) => page.getByRole('button', {name,exact:true}).first();
  await field.fill('JEANS');
  const canvas = page.locator('svg[data-design-canvas]');
  await expect(canvas.locator('circle[fill-opacity]').first()).toBeVisible();
  expect(await bar.evaluate(el => el.scrollWidth <= el.clientWidth && el.clientHeight < 75)).toBe(true);
  const original = (await canvas.boundingBox())!.width;
  await button('Hide panels').click();
  await expect.poll(async () => (await canvas.boundingBox())!.width).toBeGreaterThan(original + 460);
  await button('Show panels').click();
  await expect(field).toHaveValue('JEANS');
  const menu = bar.locator('summary');
  await menu.click();
  await expect(button('Download project file')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(button('Download project file')).toBeHidden();
  await page.getByRole('tab',{name:'Design'}).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab',{name:'Inspect'})).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await field.fill('');
  await button('Write text').click();
  await expect(field).toBeFocused();
  await page.keyboard.type('Test');
  await expect(field).toHaveValue('Test');
  await expect(canvas.locator('circle[fill-opacity]').first()).toBeVisible();
  await button('Add to canvas').click();
  const layer = page.getByTestId('layer-row');
  await expect(layer).toBeVisible();
  await layer.getByRole('button').first().press('F2');
  await layer.getByRole('textbox').fill('Rose');
  await page.keyboard.press('Enter');
  await expect(layer.getByRole('button').first()).toHaveText('Rose');
  await button('New').click();
  await button('Start new project').click();
  await expect(field).toHaveValue('');
  await expect(button('Write text')).toBeVisible();
  await expect(button('Upload artwork')).toBeVisible();
  await button('Create a pattern').click();
  await expect(page.getByTestId('garment-prints')).toBeVisible();
});
