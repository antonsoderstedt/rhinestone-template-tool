import { expect, test, type Page } from '@playwright/test';
import { readDownload } from './helpers';

const studio = (p: Page) => p.frameLocator('iframe[title="Rhinestone Studio 2.0"]');
const act = (p: Page, id: string) => studio(p).locator(`[data-act="${id}"]`).first();
const vault = (p: Page) => p.evaluate(() => localStorage.getItem('rhinestone-studio2-vault'));
async function saved(p: Page) {
  await expect(studio(p).locator('.saved')).toHaveText(/Sparat lokalt|Väntar på synk|Synkar…|Offline · sparat|Synkat|Logga in för synk|Synkfel/);
}
async function project(p: Page) {
  await studio(p).locator('#canvas').focus();
  const file = p.waitForEvent('download');
  await p.keyboard.press('Control+s');
  return JSON.parse(await readDownload(await file)).doc;
}
async function blank(p: Page) {
  await studio(p).locator('#dialog [data-act="clearNew"]').click();
  await act(p, 'new').click();
  await saved(p);
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/sync/**', r => r.fulfill({ status: 404 }));
  await page.route('**/design-library/studio2/**', r => r.fulfill({ status: 404 }));
  await page.goto('/rhinestone/studio/');
  await expect(studio(page).locator('#dialog.home20')).toBeVisible();
});

test('Strassvy preserves selected layers, the saved revision and both history stacks', async ({ page }) => {
  const ui = studio(page);
  await act(page, 'resume20').click();
  await ui.locator('.layer').filter({ hasText: 'Lunafjäril' }).locator('[data-act^="pick:"]').click();
  await page.keyboard.press('Control+c');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Control+z');
  await saved(page);
  const before = await project(page), revision = await vault(page);
  expect(revision).toBeTruthy();
  await act(page, 'view:preview').click();
  for (const key of ['Delete', 'Backspace', 'ArrowUp', 'Shift+ArrowLeft', 'Control+x', 'Control+v',
    'Control+d', 'Control+g', 'Control+z', 'Control+y', 't', 'e', 'p']) await page.keyboard.press(key);
  await expect(ui.locator('#app')).toHaveClass(/preview/);
  await expect(ui.locator('#toast')).toContainText('Design');
  await expect(act(page, 'undo')).toBeDisabled();
  await expect(act(page, 'redo')).toBeDisabled();
  expect(await project(page)).toEqual(before);
  expect(await vault(page)).toEqual(revision);
  await act(page, 'view:design').click();
  await act(page, 'redo').click();
  expect((await project(page)).objects.at(-1).x).toBe(before.objects.at(-1).x + 1);
  await act(page, 'undo').click();
  expect(await project(page)).toEqual(before);
});

test('blank dimensions, keyboard focus, first garment placement and undo', async ({ page, browserName }) => {
  // Exercise the whole keyboard session and its saved document together.
  // The software-rendered CI run can take over a minute across the reload.
  if (process.env.CI) test.setTimeout(120_000);
  const ui = studio(page), dialog = ui.locator('#dialog');
  // On macOS WebKit, Option+Tab includes buttons in sequential focus navigation.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  await expect(dialog).toHaveAccessibleName('Rhinestone Studio 2.0');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveAccessibleName('Vad vill du skapa?');
  await expect(act(page, 'wearModel:blank')).toBeFocused();
  for (let i = 0; i < 3; i++) await page.keyboard.press(tab);
  await expect(act(page, 'wearModel:tee')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog.locator('[data-wear="size"]')).toBeFocused();
  await page.keyboard.press(tab);
  await expect(dialog.locator('[data-wardrobe="tone"]:focus, [data-act="side:front"]:focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(dialog.locator('[data-act="clearNew"]')).toBeFocused();
  await page.keyboard.press('Enter');
  const w = dialog.locator('[data-wear="w"]');
  for (const bad of ['25', '1 201', '1201', '', 'abc']) {
    await w.fill(bad);
    await w.press('Tab');
    await expect(w).toHaveValue(bad);
    await expect(w).toHaveAttribute('aria-invalid', 'true');
    await expect(act(page, 'new')).toBeDisabled();
  }
  for (const value of ['40', '1 200', '1200', '200,5']) {
    await w.fill(value);
    await w.press('Tab');
    await expect(act(page, 'new')).toBeEnabled();
  }
  await act(page, 'wearModel:blank').click();
  await expect(w).toBeFocused();
  await act(page, 'new').click();
  await act(page, 'tool:library').click();
  await act(page, 'add:glasswing').click();
  const before = await project(page);
  expect(before).toMatchObject({ kind: 'blank', w: 200.5, h: 200, dx: 0, dy: 0 });
  await saved(page);
  await page.reload();
  await expect(ui.locator('header .doc')).toHaveText('Utan titel');
  await act(page, 'view:garment').press('Enter');
  await expect(dialog).toHaveAccessibleName('Välj plagg');
  await expect(dialog.locator('.wearTile.active,.notice')).toHaveCount(0);
  await expect(act(page, 'wearApply')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(act(page, 'view:garment')).toBeFocused();
  await page.keyboard.press('Enter');
  await act(page, 'wearModel:tee').click();
  await dialog.locator('[data-wear="size"]').selectOption('L');
  await expect(dialog.locator('[data-wear="size"]')).toBeFocused();
  await dialog.locator('[data-act="side:back"]').click();
  await dialog.locator('[data-wear="zone"]').selectOption('neck');
  await act(page, 'wearApply').click();
  const placed = await project(page);
  expect(placed).toMatchObject({ kind: 'tee', garmentSize: 'L', side: 'back', zone: 'neck', w: 200.5, h: 200 });
  expect(placed.objects).toEqual([{ ...before.objects[0], zone: 'neck' }]);
  await act(page, 'undo').click();
  await expect(act(page, 'view:design')).toHaveAttribute('aria-pressed', 'true');
  expect(await project(page)).toEqual(before);
});

test('text button uses the same word, style, SS and minimum width check as the card', async ({ page }) => {
  await blank(page);
  const ui = studio(page);
  await act(page, 'tool:text').click();
  const word = ui.locator('#word4'), width = ui.locator('#width4'), add = ui.locator('#addText20');
  await word.fill('NOVA');
  await width.fill('160');
  await ui.locator('#ss4').selectOption('SS10');
  await add.click();
  const first = (await project(page)).objects[0];
  expect(first).toMatchObject({ text: 'NOVA', w: 160, ss: 'SS10', font: 'studio-block' });
  await act(page, 'undo').click();
  await ui.locator('[data-font4="studio-block"]').click();
  const card = (await project(page)).objects[0];
  expect(card).toEqual({ ...first, id: card.id });
  await word.fill('KÄRLEK 23');
  await width.fill('245,5');
  await add.click();
  expect((await project(page)).objects.at(-1)).toMatchObject({ text: 'KÄRLEK 23', w: 245.5, ss: 'SS10' });
  await word.fill('W'.repeat(65));
  await width.fill('20');
  await add.click();
  await expect(ui.locator('#dialog')).toHaveAccessibleName('Alla stenar ryms inte');
  await page.keyboard.press('Escape');
  expect((await project(page)).objects).toHaveLength(2);
  await page.keyboard.press('t');
  await ui.locator('#inline').fill('UTKAST');
  await page.keyboard.press('Escape');
  expect((await project(page)).objects).toHaveLength(2);
});

test('unfinished project name and text warn on navigation, Escape cancels and Enter or blur commits', async ({ page }) => {
  await blank(page);
  const ui = studio(page), inline = ui.locator('#inline'), name = ui.locator('#name');
  const warns = () => ui.locator('body').evaluate(() =>
    !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  await act(page, 'file').click();
  await name.fill('Avbryt');
  await expect(ui.locator('#projectStatus4')).toContainText('inte sparat');
  expect(await warns()).toBe(true);
  await name.press('Escape');
  expect(await warns()).toBe(false);
  await expect(name).toHaveValue('Utan titel');
  await name.fill('Vingarna');
  await name.press('Tab');
  await saved(page);
  await ui.locator('#dialog [data-act="close"]').click();
  await ui.locator('#canvas').focus();
  await page.keyboard.press('t');
  await inline.fill('SAGA');
  await expect(ui.locator('.saved')).toHaveText('Ej sparat');
  expect(await warns()).toBe(true);
  await inline.press('Enter');
  await saved(page);
  expect(await warns()).toBe(false);
  const content = ui.locator('[data-k="text"]');
  await content.fill('Avbryt');
  expect(await warns()).toBe(true);
  await content.press('Escape');
  expect(await warns()).toBe(false);
  await page.reload();
  await expect(ui.locator('header .doc')).toHaveText('Vingarna');
  expect((await project(page)).objects[0].text).toBe('SAGA');
});

test('landscape retains an unobstructed drawing area, brush and zoom across rotation', async ({ page }) => {
  await blank(page);
  const ui = studio(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await act(page, 'tool:draw').click();
  await act(page, 'minus').click();
  await ui.locator('#drawer [data-act="brush:line"]').click();
  for (const [width, height] of [[440, 320], [480, 320], [540, 360], [667, 375], [720, 450]]) {
    await page.setViewportSize({ width, height });
    await expect(ui.locator('#percent')).toHaveText('83%');
    await expect(ui.locator('#drawer [data-act="brush:line"]')).toHaveAttribute('aria-pressed', 'true');
    const canvas = (await ui.locator('#canvas').boundingBox())!;
    const drawer = (await ui.locator('#drawer').boundingBox())!;
    expect(canvas.height).toBeGreaterThan(180);
    expect(canvas.x).toBeGreaterThanOrEqual(drawer.x + drawer.width - 1);
    const pan = (await ui.locator('.bottomleft').boundingBox())!;
    const zoom = (await ui.locator('.zoom').boundingBox())!;
    expect(pan.x + pan.width <= zoom.x || pan.y + pan.height <= zoom.y).toBe(true);
    await page.mouse.move(canvas.x + canvas.width * .4, canvas.y + canvas.height / 2);
    await page.mouse.down();
    await page.mouse.move(canvas.x + canvas.width * .6, canvas.y + canvas.height / 2, { steps: 6 });
    await page.mouse.up();
    expect((await project(page)).objects).toHaveLength(1);
    await act(page, 'undo').click();
    expect((await project(page)).objects).toHaveLength(0);
    await act(page, 'closedrawer').click();
    await expect(act(page, 'tool:draw')).toHaveAttribute('aria-pressed', 'true');
    await act(page, 'tool:draw').click();
  }
  await act(page, 'tool:library').click();
  expect((await ui.locator('#canvas').boundingBox())!.height).toBeGreaterThan(180);
});

test.describe('native multi-pointer input', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('a second contact cancels provisional ink and a pinch only changes the view', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Chrome DevTools dispatches simultaneous touch and pen contacts.');
    await blank(page);
    const ui = studio(page);
    await ui.locator('#canvas').focus();
    await page.keyboard.press('t');
    await ui.locator('#inline').fill('SAGA');
    await page.keyboard.press('Enter');
    await saved(page);
    await act(page, 'tool:draw').click();
    const before = await project(page), revision = await vault(page);
    const count = await ui.locator('footer').innerText();
    const canvas = (await ui.locator('#canvas').boundingBox())!;
    const x = Math.round(canvas.x + canvas.width / 2), y = Math.round(canvas.y + canvas.height * .64);
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', ...xs: number[]) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: xs.map((dx, id) => ({ id, x: x + dx, y, radiusX: 4, radiusY: 4 })),
      });
    await touch('touchStart', -54);
    await touch('touchMove', -37);
    await touch('touchStart', -37, 37);
    await touch('touchMove', -77, 89);
    await touch('touchEnd');
    await expect(ui.locator('#percent')).not.toHaveText('100%');
    await touch('touchStart', -60);
    await touch('touchMove', 0);
    await touch('touchCancel');
    // A palm landing just beyond the canvas edge must cancel the stroke too.
    const undo = (await act(page, 'undo').boundingBox())!;
    await touch('touchStart', -54);
    await touch('touchMove', -37);
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ id: 0, x: x - 37, y }, { id: 1, x: undo.x + undo.width / 2, y: undo.y + undo.height / 2 }],
    });
    await touch('touchEnd');
    expect(await project(page)).toEqual(before);
    // Reverse the order: the first finger is already resting on the header
    // when the second finger starts to move on the canvas.
    const outside = { id: 0, x: 2, y: 2 };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [outside] });
    for (const [type, dx] of [['touchStart', -70], ['touchMove', 70]] as const) {
      await session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: [outside, { id: 1, x: x + dx, y }],
      });
    }
    await touch('touchEnd');
    expect(await project(page)).toEqual(before);
    const pen = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', dx: number) =>
      session.send('Input.dispatchMouseEvent', {
        type, x: x + dx, y, pointerType: 'pen', button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1,
      });
    await pen('mousePressed', -34);
    await pen('mouseMoved', -16);
    await touch('touchStart', 90);
    await touch('touchMove', 64);
    await pen('mouseReleased', 33);
    await touch('touchEnd');
    expect(await ui.locator('footer').innerText()).toBe(count);
    expect(await project(page)).toEqual(before);
    expect(await vault(page)).toEqual(revision);
    // Neither gesture consumes the next stroke or adds an undo step.
    await touch('touchStart', -30);
    await touch('touchMove', 25);
    await touch('touchEnd');
    expect((await project(page)).objects).toHaveLength(2);
    await act(page, 'undo').click();
    expect(await project(page)).toEqual(before);
    await act(page, 'undo').click();
    expect((await project(page)).objects).toHaveLength(0);
  });
});

test('Chrome prompts before reloading an active text editor', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Native beforeunload prompt behavior depends on the browser.');
  await blank(page);
  const ui = studio(page);
  await ui.locator('#canvas').focus();
  await page.keyboard.press('t');
  await ui.locator('#inline').fill('OSPARAT');
  const pending = page.waitForEvent('dialog');
  await page.evaluate(() => { setTimeout(() => location.reload(), 0); });
  const prompt = await pending;
  expect(prompt.type()).toBe('beforeunload');
  await prompt.dismiss();
  await expect(ui.locator('#inline')).toHaveValue('OSPARAT');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(ui.locator('header .doc')).toHaveText('Utan titel');
  expect((await project(page)).objects).toHaveLength(0);
});
