import { expect, test } from './fixtures';
import { watchErrors } from './helpers';

// The 3D views need WebGL. Chromium gets it from the swiftshader flag in the config; headless Firefox on the CI machine has none, so these tests are Chromium and
// WebKit only (the cross-browser run found it: the canvas is never created there).
test.beforeEach(({ browserName }) => {
  test.skip(browserName === 'firefox', 'headless Firefox in CI has no WebGL');
});

test('the Build view draws the parts in 3D and its canvas is drawn', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/papercraft/');
  // The Build view is for a model put together from parts: start one, then open the view.
  await page.getByText('Build your own model', { exact: true }).click();
  await page.getByRole('button', { name: 'From parts' }).click();
  await page.getByRole('button', { name: 'Build', exact: true }).click();
  const view = page.getByRole('img', { name: /The parts in 3D/ });
  await expect(view).toBeVisible();
  const canvas = view.locator('canvas');
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  expect(box.width).toBeGreaterThan(200);
  expect(box.height).toBeGreaterThan(200);

  // The picture is not blank: the canvas holds more than one colour.
  const png = await canvas.screenshot();
  const colours = await page.evaluate(async (b64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${b64}`;
    await image.decode();
    const c = document.createElement('canvas');
    c.width = 40;
    c.height = 40;
    const g = c.getContext('2d')!;
    g.drawImage(image, 0, 0, 40, 40);
    const seen = new Set<string>();
    const data = g.getImageData(0, 0, 40, 40).data;
    for (let i = 0; i < data.length; i += 4) seen.add(`${data[i]! >> 4},${data[i + 1]! >> 4},${data[i + 2]! >> 4}`);
    return seen.size;
  }, png.toString('base64'));
  expect(colours).toBeGreaterThan(3);

  expect(errors).toEqual([]);
});

/** The number of different colours in a canvas, from a screenshot of it (more than a few means something is drawn). */
async function coloursIn(page: import('@playwright/test').Page, canvas: import('@playwright/test').Locator): Promise<number> {
  const png = await canvas.screenshot();
  return page.evaluate(async (b64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${b64}`;
    await image.decode();
    const c = document.createElement('canvas');
    c.width = 40;
    c.height = 40;
    const g = c.getContext('2d')!;
    g.drawImage(image, 0, 0, 40, 40);
    const seen = new Set<string>();
    const data = g.getImageData(0, 0, 40, 40).data;
    for (let i = 0; i < data.length; i += 4) seen.add(`${data[i]! >> 4},${data[i + 1]! >> 4},${data[i + 2]! >> 4}`);
    return seen.size;
  }, png.toString('base64'));
}

/** How many drawn shapes in svg are large (icons are small), so a real flat-parts or page drawing is told from the buttons' icons. */
async function bigShapes(page: import('@playwright/test').Page): Promise<number> {
  return page.evaluate(() => [...document.querySelectorAll('svg path, svg polygon, svg polyline')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 40; }).length);
}

test('the finished model is drawn in 3D, the flat parts and the pages follow, and the PDF is a real PDF', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/papercraft/');

  // 3D view of the built-in model: a canvas that holds a picture, not a blank.
  await page.getByRole('button', { name: '3D model', exact: true }).click();
  const model = page.locator('canvas').first();
  await expect(model).toBeVisible();
  // the canvas gets its size a moment after it appears: wait for it instead of measuring at once
  await expect.poll(async () => (await model.boundingBox())?.width ?? 0).toBeGreaterThan(200);
  await expect.poll(async () => (await model.boundingBox())?.height ?? 0).toBeGreaterThan(200);
  await expect.poll(() => coloursIn(page, model)).toBeGreaterThan(3);

  // The flat parts and the pages are drawn too (vector views: shapes in an svg).
  await page.getByRole('button', { name: 'Pattern', exact: true }).click();
  await expect.poll(() => bigShapes(page)).toBeGreaterThan(3);
  await page.getByRole('button', { name: 'Pages', exact: true }).click();
  await expect.poll(() => bigShapes(page)).toBeGreaterThan(3);

  // The PDF to print is a PDF.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.pdf$/i);
  const stream = await file.createReadStream();
  const head: Buffer[] = [];
  for await (const chunk of stream) { head.push(chunk as Buffer); if (Buffer.concat(head).length > 8) break; }
  expect(Buffer.concat(head).subarray(0, 5).toString('latin1')).toBe('%PDF-');

  expect(errors).toEqual([]);
});
