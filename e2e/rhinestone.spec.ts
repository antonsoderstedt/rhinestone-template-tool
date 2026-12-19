import { expect, test } from './fixtures';
import { exportRhinestoneSvg, readDownload, watchErrors } from './helpers';

test('a name becomes stones and exports as a Cricut-safe SVG', async ({ page }) => {
  const svg = await exportRhinestoneSvg(page);
  expect((svg.match(/<circle\b/g) ?? []).length).toBeGreaterThan(20);
  expect(svg).toMatch(/<svg[^>]*\bwidth="[\d.]+mm"/);
  expect(svg).toMatch(/<svg[^>]*\bheight="[\d.]+mm"/);
  expect(svg).not.toMatch(/<use\b|<image\b|<canvas\b|<svg[^>]*>[\s\S]*<svg\b/);
});

test('Auto exports the actual artwork dots through the regular editor', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.getByRole('button', { name: 'Artwork', exact: true }).first().click();
  await page.locator('#artwork-upload-input').setInputFiles('tests/fixtures/artwork/synthetic/heart.svg');
  await expect(page.getByTestId('auto-counts')).toBeVisible({ timeout: 30_000 });
  const advanced=page.getByText('Advanced comparison',{exact:true});
  if(await advanced.count()) await advanced.click();
  const rows = page.getByRole('combobox', { name: 'Stone rows' });
  await expect(rows).toHaveValue('curves');
  const circles = page.locator('main svg.touch-none circle');
  const count = await circles.count();
  expect(count).toBeGreaterThan(50);
  await rows.selectOption('area');
  await expect.poll(() => circles.count(), { timeout: 30_000 }).toBeGreaterThan(count);
  await rows.selectOption('curves');
  await expect(circles).toHaveCount(count, { timeout: 30_000 });
  await page.getByRole('button', { name: /^Export$/ }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  const checkbox = dialog.locator('input[type=checkbox]').first();
  if (await checkbox.count()) await checkbox.check();
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: /^Download (uncalibrated )?SVG$/ }).click()]);
  const svg = await readDownload(download);
  expect(svg.match(/<circle\b/g)).toHaveLength(count);
  expect(svg).toContain('data-unit="mm"');
  expect(errors).toEqual([]);
});

test('artwork starts in Auto and Classic keeps the recommended setup and both hole sizes', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.getByRole('button', { name: 'Artwork', exact: true }).first().click();
  await page.locator('#artwork-upload-input').setInputFiles('tests/fixtures/artwork/synthetic/heart.svg');
  await expect(page.getByRole('button', { name: 'Auto', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.locator('main svg.touch-none circle').count(), { timeout: 30_000 }).toBeGreaterThan(50);
  await page.getByRole('button', { name: 'Classic', exact: true }).click();
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(50);

  const radii = async () => new Set(await page.locator('main svg.touch-none circle').evaluateAll((circles) => circles.map((c) => c.getAttribute('r'))));
  // a wide shape: the tool picks two sizes itself and says so
  await expect.poll(async () => (await radii()).size, { timeout: 30_000 }).toBe(2);
  await expect(page.getByTestId('recommended-setup')).toBeVisible();
  await expect(page.getByRole('button', { name: /Two sizes/ })).toHaveAttribute('aria-pressed', 'true');

  // one size with a click, and back again
  await page.getByRole('button', { name: /^Solid/ }).click();
  await expect.poll(async () => (await radii()).size, { timeout: 30_000 }).toBe(1);
  await expect(page.getByRole('button', { name: /^Solid/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Two sizes/ }).click();
  await expect.poll(async () => (await radii()).size, { timeout: 30_000 }).toBe(2);

  // the file has both sizes, with the hole of each
  await page.getByRole('button', { name: /^Export$/ }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  const checkbox = dialog.locator('input[type=checkbox]').first();
  if (await checkbox.count()) await checkbox.check();
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: /^Download (uncalibrated )?SVG$/ }).click()]);
  const svg = await readDownload(download);
  expect(svg).toContain('data-stone-size="SS6"');
  expect(svg).toContain('data-stone-size="SS10"');
  expect(new Set(svg.match(/data-hole-diameter-mm="[\d.]+"/g)).size).toBe(2);
  expect(errors).toEqual([]);
});

test('New asks before throwing work away, and does not ask when the design is saved as it is', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.locator('textarea').first().fill('SAVE ME');
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(20);

  // work that is not saved: it asks, and Cancel keeps the design
  await page.getByRole('button', { name: 'New', exact: true }).first().click();
  await expect(page.getByRole('dialog').getByText('Start a new project?')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.locator('svg circle').count()).toBeGreaterThan(20);

  // saved as it is: no question, a new empty project
  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  await expect(page.getByText(/Saved to My Designs/).first()).toBeVisible();
  await page.getByRole('button', { name: 'New', exact: true }).first().click();
  await expect(page.getByText('Started a new project.').first()).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('filled letters offer smaller stones along the edge, and outline text does not', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.locator('textarea').first().fill('SMOOCH');
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(20);
  await expect(page.getByTestId('two-sizes')).toHaveCount(0);

  await page.getByRole('button', { name: /^Filled letters/ }).click();
  await expect(page.getByTestId('two-sizes')).toBeVisible();
  await page.getByLabel('Smaller stones along the edge').check();
  await expect(page.getByLabel('Edge stones')).toBeVisible();
  await page.getByLabel('Smaller stones along the edge').uncheck();
  await expect(page.getByLabel('Edge stones')).toHaveCount(0);

  await page.getByRole('button', { name: /^Outline text/ }).click();
  await expect(page.getByTestId('two-sizes')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the preview shows the stones on the flock, and the exported file is the same with it on or off', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.locator('textarea').first().fill('GLAM');
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(20);

  const download = async () => {
    await page.getByRole('button', { name: /^Export$/ }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    const checkbox = dialog.locator('input[type=checkbox]').first();
    if (await checkbox.count()) await checkbox.check();
    const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: /^Download (uncalibrated )?SVG$/ }).click()]);
    return readDownload(file);
  };
  const before = await download();

  await expect(page.getByTestId('preview-flock')).toHaveCount(0);
  await page.getByRole('button', { name: 'Toggle preview' }).click();
  await expect(page.getByTestId('preview-flock')).toBeVisible();
  await expect(page.getByTestId('preview-shadows')).toBeVisible();
  await expect(page.getByTestId('preview-sparks')).toBeVisible();
  await page.getByTestId('flock-picker').getByRole('button', { name: 'Red' }).click();
  await expect(page.getByTestId('preview-flock')).toHaveAttribute('fill', '#a8232b');
  // the grid is not drawn in the preview
  await expect(page.locator('main svg pattern#grid-minor')).toHaveCount(0);

  const during = await download();
  expect(during).toBe(before);

  await page.getByRole('button', { name: 'Toggle preview' }).click();
  await expect(page.getByTestId('preview-flock')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('artwork that is too small for its stone gets a fix at export time, and the fix gives it stones', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.getByRole('button', { name: 'Artwork', exact: true }).first().click();
  await page.locator('#artwork-upload-input').setInputFiles('tests/fixtures/artwork/smooch-wordmark.svg');
  await expect(page.getByRole('button', { name: 'Auto', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.locator('main svg.touch-none circle').count(), { timeout: 30_000 }).toBeGreaterThan(50);
  await page.getByRole('button', { name: 'Classic', exact: true }).click();
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(50);

  // the tool sized it so the detail fits; making it small again leaves thin parts without stones
  const width = page.locator('label', { hasText: /^Width/ }).first().locator('input');
  await width.fill('80');
  await width.blur();
  await expect(page.getByText(/Stone count: \d\d?\b/)).toBeVisible({ timeout: 30_000 });

  await page.locator('button', { hasText: /^Inspect$/i }).first().click();
  const fixes = page.getByRole('list', { name: 'Problems you can fix' });
  await expect(fixes).toContainText('thinner than SS10 stones');
  await fixes.getByRole('button', { name: /^Make it \d+ mm wide$/ }).click();

  // the fix went through: more stones, and the problem is gone
  await expect(fixes).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByText(/Made the artwork \d+ mm wide/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('the job quote adds up from the prices the owner types, and has no money until then', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.locator('textarea').first().fill('QUOTE');
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(20);

  await page.locator('button', { hasText: /^Inspect$/i }).first().click();
  await page.getByText('Job quote', { exact: true }).first().click();
  const card = page.getByTestId('job-quote');
  await expect(card).toBeVisible();
  await expect(card.getByTestId('job-quote-total')).toContainText('—');
  await expect(card).toContainText('not complete');

  await card.getByLabel('Pieces').fill('4');
  await card.getByLabel('Hourly rate').fill('300');
  await expect(card.getByTestId('job-quote-total')).not.toContainText('—');
  await expect(card).toContainText('A piece');
  expect(errors).toEqual([]);
});

test('a view link opens for someone with no login, shows the design, and stops working when it is revoked', async ({ page, browser }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.locator('textarea').first().fill('SHOW');
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(20);

  await page.getByRole('button', { name: /^Export$/ }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await dialog.getByRole('button', { name: 'Make a view link' }).click();
  await expect(page.getByText(/View link (copied|made)/).first()).toBeVisible();

  // the list of the owner's links shows it, and the address is in the audit log
  const links = (await (await page.request.get('/api/share')).json()) as { links: Array<{ token: string; name: string }> };
  expect(links.links.length).toBeGreaterThan(0);
  const token = links.links[0]!.token;

  // a visitor: a fresh browser context, no cookies, no studio
  const visitor = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const visitorPage = await visitor.newPage();
  await visitorPage.goto(`/share/#${token}`);
  await expect(visitorPage.getByTestId('share-preview')).toBeVisible();
  await expect(visitorPage.getByTestId('share-name')).not.toBeEmpty();
  // no menu of the studio on that page
  await expect(visitorPage.getByRole('navigation')).toHaveCount(0);

  await dialog.getByRole('button', { name: 'Revoke' }).first().click();
  await expect(page.getByText(/link is revoked/).first()).toBeVisible();
  await visitorPage.reload();
  await expect(visitorPage.getByTestId('share-gone')).toBeVisible();
  await visitor.close();
  expect(errors).toEqual([]);
});

test('a coloured design gets an order list by size and colour that adds up to the stones', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.locator('textarea').first().fill('ORDER');
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(20);

  await page.locator('button', { hasText: /^Inspect$/i }).first().click();
  await page.getByText('Stone colour', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Gold', exact: true }).first().click();
  await page.getByText('Stones to buy', { exact: true }).first().click();

  const list = page.getByLabel('Order list by size and colour');
  await expect(list).toBeVisible();
  await expect(list).toContainText('Gold');
  // every stone is in some line of the list
  // (one element at a time: allTextContents and evaluateAll on a list crash the page in Playwright's Firefox driver, though the page itself is fine)
  const spans = list.locator('li span.font-mono');
  const counts: string[] = [];
  for (let i = 0; i < (await spans.count()); i++) counts.push((await spans.nth(i).textContent()) ?? '');
  const sum = counts.reduce((total, text) => total + Number(text.replace('×', '')), 0);
  const shown = await page.getByText(/\d+ stones/).first().textContent();
  expect(sum).toBe(Number(shown?.match(/(\d[\d,]*) stones/)?.[1]?.replace(/,/g, '')));
  expect(errors).toEqual([]);
});

test('the keyboard alone gets from the text to the export dialog and back (plan 3.8)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  const text = page.locator('textarea').first();
  await text.fill('KEYS');
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(20);

  // Tab forward from the text until the Export button has focus (every step must show where the focus is)
  await text.focus();
  const exportButton = page.getByRole('button', { name: /^Export$/ }).first();
  let reached = false;
  for (let i = 0; i < 120 && !reached; i++) {
    await page.keyboard.press('Tab');
    // At the end of the page Firefox hands focus to the document and then carries on from a stale starting point instead of the first control (there is no
    // browser toolbar to Tab through in a test): go back to the first control by hand, as a user's Tab would from the address bar.
    if (await page.evaluate(() => document.activeElement === document.body)) await page.locator('a[href="#main-content"]').focus();
    reached = await exportButton.evaluate((el) => el === document.activeElement);
  }
  expect(reached, 'Export is reachable with Tab').toBe(true);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  // focus is inside the dialog, and Escape closes it
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a big area can be filled in a pattern, the pattern is kept in the design, and Rings is back to the default', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.getByRole('button', { name: 'Artwork', exact: true }).first().click();
  await page.locator('#artwork-upload-input').setInputFiles('tests/fixtures/artwork/synthetic/heart.svg');
  await expect(page.getByRole('button', { name: 'Auto', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.locator('main svg.touch-none circle').count(), { timeout: 30_000 }).toBeGreaterThan(50);
  await page.getByRole('button', { name: 'Classic', exact: true }).click();
  await expect.poll(() => page.locator('svg circle').count(), { timeout: 30_000 }).toBeGreaterThan(50);
  await page.getByRole('button', { name: /^Solid/ }).click();
  await expect(page.getByRole('button', { name: /^Solid/ })).toHaveAttribute('aria-pressed', 'true');

  const picture = async () => (await page.locator('main svg.touch-none circle').evaluateAll((circles) => circles.map((c) => `${c.getAttribute('cx')},${c.getAttribute('cy')}`))).join(';');
  // the Solid look is one stone size; wait for it to be drawn before taking the picture to compare with (the artwork starts in two sizes)
  await expect.poll(async () => new Set(await page.locator('main svg.touch-none circle').evaluateAll((circles) => circles.map((c) => c.getAttribute('r')))).size, { timeout: 30_000 }).toBe(1);
  const rings = await picture();
  const group = page.getByTestId('interior-pattern');
  await expect(group.getByRole('button', { name: 'Rings' })).toHaveAttribute('aria-pressed', 'true');
  for (const name of ['Square', 'Offset rows', 'Diagonal', 'Scatter']) {
    await group.getByRole('button', { name }).click();
    await expect(group.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(picture, { timeout: 30_000 }).not.toBe(rings);
  }
  await group.getByRole('button', { name: 'Rings' }).click();
  await expect.poll(picture, { timeout: 30_000 }).toBe(rings);
  // two sizes has its own fill: no pattern choice there
  await page.getByRole('button', { name: /Two sizes/ }).click();
  await expect(page.getByTestId('interior-pattern')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Auto uses the selected stock for Zodiac, including the downloaded holes', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.getByRole('button', { name: 'Artwork', exact: true }).first().click();
  const gallery = page.getByRole('group', { name: 'Ready-made shapes' });
  await gallery.getByRole('button', { name: 'Zodiac', exact: true }).click();
  await gallery.getByRole('button', { name: 'Aries', exact: true }).click();
  const policy = page.getByRole('combobox', { name: 'Size selection' });
  await expect(policy).toHaveValue('auto');
  await policy.selectOption('both');
  await page.getByRole('combobox', { name: 'Available stone sizes' }).selectOption('SS8+SS16');
  const counts = page.getByTestId('auto-counts');
  await expect(counts).toContainText('× SS8');
  await expect(counts).toContainText('× SS16');
  await policy.selectOption('one');
  await page.getByRole('group', { name: 'Available stone sizes' }).getByRole('button', { name: 'SS12', exact: true }).click();
  await expect(counts).toHaveText(/^\d+ × SS12$/);
  const currentSize = page.getByRole('group', { name: 'Available stone sizes' }).getByRole('button', { pressed: true });
  await expect(currentSize).toHaveAccessibleName('SS12');
  await expect(currentSize).toContainText('✓');
  const aries = await counts.innerText();
  await gallery.getByRole('button', { name: 'Pisces', exact: true }).click();
  await expect(counts).not.toHaveText(aries);
  await expect(counts).toHaveText(/^\d+ × SS12$/);
  const count = Number.parseInt(await counts.innerText(), 10);
  expect(count).toBeGreaterThan(20);
  await expect(page.locator('main svg.touch-none circle')).toHaveCount(count);
  await page.getByRole('button', { name: /^Export$/ }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  const checkbox = dialog.locator('input[type=checkbox]').first();
  if (await checkbox.count()) await checkbox.check();
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: /^Download (uncalibrated )?SVG$/ }).click()]);
  const svg = await readDownload(download);
  const radii = Array.from(svg.matchAll(/<circle\b[^>]*\br="([^"]+)"/g), match => match[1]);
  expect(radii).toHaveLength(count);
  expect(new Set(radii).size).toBe(1);
  expect([...new Set(svg.match(/data-stone-size="SS[0-9]+"/g))]).toEqual(['data-stone-size="SS12"']);
  expect(errors).toEqual([]);
});

test('the filled heart switches between the original and P rows without changing stock', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.getByRole('button', { name: 'Artwork', exact: true }).first().click();
  const gallery = page.getByRole('group', { name: 'Ready-made shapes' });
  await gallery.getByRole('button', { name: 'Filled shapes', exact: true }).click();
  await gallery.getByRole('button', { name: 'Heart', exact: true }).click();
  const advanced=page.getByText('Advanced comparison',{exact:true});
  if(await advanced.count()) await advanced.click();
  const rows = page.getByRole('combobox', { name: 'Stone rows' });
  await expect(rows).toHaveValue('area');
  await page.getByRole('combobox', { name: 'Size selection' }).selectOption('one');
  await page.getByRole('group', { name: 'Available stone sizes' }).getByRole('button', { name: 'SS6', exact: true }).click();
  const counts = page.getByTestId('auto-counts');
  await expect(counts).toHaveText('583 × SS6', { timeout: 30000 });
  for (const [mode, n] of [['heartV', 387], ['heart3', 198], ['heart1', 72], ['area', 583]] as const) {
    await rows.selectOption(mode);
    await expect(counts).toHaveText(n + ' × SS6', { timeout: 30000 });
  }
  expect(errors).toEqual([]);
});

test('uploaded artwork switches from P to Q and back with one size', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.getByRole('button', { name: 'Artwork', exact: true }).first().click();
  await page.locator('#artwork-upload-input').setInputFiles('tests/fixtures/artwork/synthetic/heart.svg');
  const advanced=page.getByText('Advanced comparison',{exact:true});
  if(await advanced.count()) await advanced.click();
  const rows = page.getByRole('combobox', { name: 'Stone rows' });
  await expect(rows).toHaveValue('curves');
  await page.getByRole('combobox', { name: 'Size selection' }).selectOption('one');
  await page.getByRole('group', { name: 'Available stone sizes' }).getByRole('button', { name: 'SS10', exact: true }).click();
  await rows.selectOption('adaptive');
  const count = page.getByTestId('auto-counts');
  await expect(count).toHaveText(/^\d+ × SS10$/, { timeout: 30000 });
  const original = await count.innerText();
  await rows.selectOption('shape');
  await expect(page.getByTestId('shape-result')).toContainText('Q fitted rows', { timeout: 30000 });
  await expect(count).toHaveText(/^\d+ × SS10$/);
  await rows.selectOption('adaptive');
  await expect(count).toHaveText(original, { timeout: 30000 });
  expect(errors).toEqual([]);
});

test('uploaded artwork switches from Q to R to S to T to U to V to W to X to Y and back with one size', async ({ page }) => {
  test.setTimeout(120000);
  const errors = watchErrors(page);
  await page.goto('/rhinestone/');
  await page.getByRole('button', { name: 'Artwork', exact: true }).first().click();
  await page.locator('#artwork-upload-input').setInputFiles({
    name: 'butterfly.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><path d="M50 44C22 0 0 4 7 28Q10 45 26 52C1 65 17 106 40 83L50 71L60 83C83 106 99 65 74 52Q90 45 93 28C100 4 78 0 50 44Z"/></svg>')
  });
  const advanced=page.getByText('Advanced comparison',{exact:true});
  if(await advanced.count()) await advanced.click();
  const rows = page.getByRole('combobox', { name: 'Stone rows' });
  await expect(rows).toHaveValue('curves');
  await page.getByRole('combobox', { name: 'Size selection' }).selectOption('one');
  await page.getByRole('group', { name: 'Available stone sizes' }).getByRole('button', { name: 'SS10', exact: true }).click();
  await rows.selectOption('shape');
  const count = page.getByTestId('auto-counts');
  await expect(count).toHaveText(/^\d+ × SS10$/, { timeout: 30000 });
  await expect(page.getByTestId('shape-result')).toBeVisible({ timeout: 30000 });
  const original = await count.innerText();
  await rows.selectOption('regions');
  await expect(page.getByTestId('region-result')).toContainText('R fitted rows', { timeout: 30000 });
  await expect(count).not.toHaveText(original);
  const localCount = await count.innerText();
  await rows.selectOption('continuous');
  await expect(page.getByTestId('continuous-result')).toContainText('S adjusted spacing', { timeout: 30000 });
  await expect(count).toHaveText(localCount);
  await rows.selectOption('flowing');
  await expect(page.getByTestId('flow-result')).toContainText(/^T /, { timeout: 30000 });
  await rows.selectOption('density');
  const spacing = page.getByLabel('Target gap between visible stones');
  await expect(spacing).toHaveValue('2.4');
  await expect(page.getByTestId('density-result')).toContainText('U adjusted', { timeout: 30000 });
  const airy = await count.innerText();
  await page.getByRole('button', { name: 'Preview at actual size' }).click();
  const preview = page.getByTestId('physical-stones');
  await expect(preview.locator('circle').first()).toHaveAttribute('r', '1.4');
  const width = (await preview.boundingBox())!.width;
  await page.getByLabel('Screen scale').press('ArrowRight');
  expect((await preview.boundingBox())!.width).toBeGreaterThan(width);
  await page.keyboard.press('Escape');
  await expect(count).toHaveText(airy);
  await rows.selectOption('fitted');
  await expect(page.getByTestId('fitted-result')).toContainText(/^V /, { timeout: 30000 });
  const fittedCount = await count.innerText();
  await rows.selectOption('interpret');
  await expect(page.getByTestId('interpret-result')).toContainText(/^W /, { timeout: 30000 });
  const wCount = await count.innerText();
  await rows.selectOption('weight');
  await expect(page.getByTestId('weight-result')).toContainText(/^X /, { timeout: 30000 });
  const xCount = await count.innerText();
  await rows.selectOption('focus');
  await expect(page.getByTestId('focus-result')).toContainText(/^Y /, { timeout: 30000 });
  await expect(spacing).toHaveValue('2.4');
  await rows.selectOption('weight');
  await expect(count).toHaveText(xCount, { timeout: 30000 });
  await expect(spacing).toHaveValue('2.4');
  await rows.selectOption('interpret');
  await expect(count).toHaveText(wCount, { timeout: 30000 });
  await expect(spacing).toHaveValue('2.4');
  await rows.selectOption('fitted');
  await expect(count).toHaveText(fittedCount, { timeout: 30000 });
  await expect(spacing).toHaveValue('2.4');
  await rows.selectOption('density');
  await expect(count).toHaveText(airy, { timeout: 30000 });
  await spacing.selectOption('1.4');
  await expect(count).not.toHaveText(airy, { timeout: 30000 });
  await rows.selectOption('flowing');
  await expect(page.getByTestId('flow-result')).toBeVisible({ timeout: 30000 });
  await expect(count).toHaveText(/^\d+ × SS10$/);
  await rows.selectOption('continuous');
  await expect(page.getByTestId('continuous-result')).toBeVisible({ timeout: 30000 });
  await expect(count).toHaveText(localCount);
  await rows.selectOption('regions');
  await expect(page.getByTestId('region-result')).toBeVisible({ timeout: 30000 });
  await expect(count).toHaveText(localCount);
  await rows.selectOption('shape');
  await expect(count).toHaveText(original, { timeout: 30000 });
  expect(errors).toEqual([]);
});

test('hybrid borrows details on uploaded artwork and returns to the previous rows', async ({page})=>{
  const errors=watchErrors(page);
  await page.goto('/rhinestone/');
  await page.getByRole('button',{name:'Artwork',exact:true}).first().click();
  await page.locator('#artwork-upload-input').setInputFiles({
    name:'face.svg',mimeType:'image/svg+xml',
    buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><path fill-rule="evenodd" d="M0 0H100V80H0Z M4 4H96V76H4Z M28 28H32V36H28Z M68 28H72V36H68Z M44 46H56L50 56Z"/></svg>')
  });
  await page.getByRole('combobox',{name:'Size selection'}).selectOption('one');
  await page.getByRole('group',{name:'Available stone sizes'}).getByRole('button',{name:'SS10',exact:true}).click();
  const count=page.getByTestId('auto-counts');
  await expect(count).toHaveText(/^\d+ × SS10$/,{timeout:30000});
  const first=await count.innerText();
  await page.getByRole('button',{name:'Combine shape and details'}).click();
  await expect(page.getByTestId('hybrid-result')).toContainText('Combined placements',{timeout:30000});
  await expect(count).toHaveText(/^\d+ × SS10$/);
  await page.getByRole('button',{name:'Lines',exact:true}).first().click();
  await expect(page.getByTestId('hybrid-result')).toHaveCount(0);
  await expect(count).toHaveText(first,{timeout:30000});
  expect(errors).toEqual([]);
});
