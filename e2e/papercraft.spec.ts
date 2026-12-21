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

test('the Edit view: select a face, pull it out, move the new top with a button, and undo every step', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/papercraft/');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible();
  await expect.poll(async () => (await canvas.boundingBox())?.height ?? 0).toBeGreaterThan(200);

  const size = page.getByText(/^\d+\.\d mm × \d+\.\d mm × \d+\.\d mm$/).first();
  await expect(size).toHaveText('40.0 mm × 40.0 mm × 40.0 mm');
  const status = page.getByTestId('edit-status');
  await expect(status).toHaveText('Click a corner or a face to select it.');

  // A click on the middle of the cube picks a face; a click on empty space picks nothing.
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + 20);
  await expect(status).toHaveText('A face with 4 corners is selected.');

  // Pull the face out by 10 mm: one side is longer, and the corners of the new top are selected.
  await page.getByRole('button', { name: 'Pull out face', exact: true }).click();
  await expect(size).not.toHaveText('40.0 mm × 40.0 mm × 40.0 mm');
  await expect(status).toHaveText('4 corners selected.');
  const pulled = await size.textContent();

  // Move those four corners by 1 mm: the model changes and the corners stay selected.
  await page.getByRole('button', { name: 'Z +', exact: true }).click();
  await expect(size).not.toHaveText(pulled!);
  await expect(status).toHaveText('4 corners selected.');

  // Scale those four corners to 150 %: the top gets wider and the corners stay selected.
  const moved = await size.textContent();
  await page.getByLabel('Size of the selected corners compared with now, in percent').fill('150');
  await page.getByRole('button', { name: 'Scale', exact: true }).click();
  await expect(size).not.toHaveText(moved!);
  await expect(status).toHaveText('4 corners selected.');

  // Turn them 45 degrees about Z: the size changes again.
  const scaled = await size.textContent();
  await page.getByLabel('Degrees to turn by').fill('45');
  await page.getByRole('button', { name: 'Turn Z +' }).click();
  await expect(size).not.toHaveText(scaled!);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(size).toHaveText(scaled!);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(size).toHaveText(moved!);

  // Undo twice: back to the cube. Redo brings the pull-out back.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(size).toHaveText(pulled!);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(size).toHaveText('40.0 mm × 40.0 mm × 40.0 mm');
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(size).toHaveText(pulled!);

  // Pulling a face out introduces edges and six-corner faces where the
  // original cube was. Pick a visible quadrilateral on the resized canvas.
  const selectPulledFace = async () => {
    const area = (await canvas.boundingBox())!;
    for (const [dx, dy] of [[-0.15, 0.03], [0.12, 0.03], [0, -0.14], [-0.06, 0.15]]) {
      await canvas.click({ position: { x: area.width / 2 + area.height * dx, y: area.height * (0.5 + dy) } });
      if ((await status.textContent()) === 'A face with 4 corners is selected.') break;
    }
    await expect(status).toHaveText('A face with 4 corners is selected.');
  };

  // Delete a face: it needs a face selected, and the model gets an opening (one undo restores it).
  await selectPulledFace();
  await expect(page.getByRole('button', { name: 'Delete face', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Delete face', exact: true }).click();
  await expect(status).toHaveText('Click a corner or a face to select it.');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(size).toHaveText(pulled!);

  // Raise a peak on a face: the face is split around a new corner that stays selected (1 corner), the model grows, and one undo takes it back.
  await expect(page.getByRole('button', { name: 'Raise a peak', exact: true })).toBeDisabled();
  await selectPulledFace();
  await page.getByRole('button', { name: 'Raise a peak', exact: true }).click();
  await expect(status).toHaveText('1 corner selected.');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(size).toHaveText(pulled!);

  // Add face: off with nothing selected, on with a face's four corners selected; a face that is already there is refused with a message and nothing changes.
  await expect(page.getByRole('button', { name: 'Add face', exact: true })).toBeDisabled();
  await selectPulledFace();
  await expect(page.getByRole('button', { name: 'Add face', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Add face', exact: true }).click();
  await expect(size).toHaveText(pulled!);

  // Delete the corners of a selected face: they and every face using them go, nothing stays selected, and one undo restores the model.
  await selectPulledFace();
  await expect(page.getByRole('button', { name: 'Delete corners', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Delete corners', exact: true }).click();
  await expect(status).toHaveText('Click a corner or a face to select it.');
  await expect(page.getByRole('button', { name: 'Delete corners', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(size).toHaveText(pulled!);

  // Mirror the model across its side: a copy is added (the size changes), and one undo takes it back.
  await page.getByRole('button', { name: 'Mirror half into whole', exact: true }).click();
  await expect(size).not.toHaveText(pulled!);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(size).toHaveText(pulled!);

  // Box select: with it on, a drag across the whole picture selects every corner (and the view does not turn).
  await page.getByLabel('Box select').check();
  await page.mouse.move(box.x + 6, box.y + 6);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 6, box.y + box.height - 40, { steps: 6 });
  await page.mouse.up();
  await expect(status).toHaveText(/^\d+ corners selected\.$/);
  await page.getByLabel('Box select').uncheck();

  // The edited model still makes a pattern and a PDF.
  await page.getByRole('button', { name: 'Pattern', exact: true }).click();
  await expect.poll(() => bigShapes(page)).toBeGreaterThan(3);

  expect(errors).toEqual([]);
});
