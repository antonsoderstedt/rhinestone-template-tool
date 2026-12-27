import { expect, test, type Page } from '@playwright/test';
import { readDownload } from './helpers';

// Exercise both published packages without an AI installation. The same browser
// workflows are smoke-tested separately against the real loopback models.
const ui = (p: Page) => p.frameLocator('iframe[title="Rhinestone Studio 2.0"]');
const at = (p: Page, key: string) => ui(p).locator('[data-at="' + key + '"]');
const fit = (p: Page, key: string) => ui(p).locator('[data-fit="' + key + '"]');
const entry = '/rhinestone/studio/?tool=atelier';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/sync/**', (route) => route.fulfill({ status: 404 }));
});

async function atelier(page: Page, shape: 'wide' | 'blank' | 'solid' = 'wide') {
  await page.route('**/_atelier/*', async (route) => {
    const endpoint = route.request().url().split('/').pop();
    expect(route.request().headers()['x-studio-local']).toBe('1');
    if (endpoint === 'status') return route.fulfill({ json: { image: true, text: true } });
    if (endpoint === 'text')
      return route.fulfill({
        json: {
          imagePrompt: 'Ribbon on a white field',
          recipe: { kind: 'bow', width: 75, ss: 'SS6', budget: 100 },
        },
      });
    const image = await page.evaluate((kind) => {
      const c = document.createElement('canvas');
      c.width = c.height = 768;
      const g = c.getContext('2d')!;
      g.fillStyle = kind === 'solid' ? '#222' : 'white';
      g.fillRect(0, 0, 768, 768);
      if (kind === 'wide') {
        g.fillStyle = 'black';
        g.fillRect(36, 200, 600, 200);
      }
      return c.toDataURL();
    }, shape);
    await route.fulfill({ json: { image } });
  });
  await page.goto(entry);
  await expect(at(page, 'tab-image')).toBeVisible();
}

test('AI image retains the saved stone constraints, locks aspect and cuts only the approved result', async ({
  page,
}) => {
  await atelier(page);
  const f = ui(page);
  const options = async () => {
    for (const [key, value] of Object.entries({ width: '75', ss: 'SS6', budget: '100' }))
      await expect(f.locator('[data-option=' + key + ']')).toHaveValue(value);
  };
  await at(page, 'tab-image').click();
  await f.locator('#atArtIdea').fill('Rosett, 75 mm, högst 100 stenar, SS6');
  await at(page, 'translate').click();
  await options();
  await at(page, 'generate').click();
  await at(page, 'save-image').click();
  await expect(f.locator('#atStatus')).toContainText('Sparat i');
  await at(page, 'tab-form').click();
  await f.locator('[data-option=width]').fill('170');
  await f.locator('[data-option=budget]').fill('450');
  await at(page, 'tab-saved').click();
  await f.locator('button[data-at^=open-]').first().click();
  await options();
  await at(page, 'generate').click();
  await expect(f.locator('#atStatus')).toContainText('spara bilden');
  await options();
  await at(page, 'convert').click();
  await expect(f.locator('#imWidth4')).toHaveValue('75');
  await expect(f.locator('#imSS4')).toHaveValue('SS6');
  const notice = f.locator('#imNotice4');
  await expect(notice).toContainText('75 × 25 mm');
  await expect(f.locator('#imApply4')).toBeDisabled();
  await f.locator('#imApprove4').check();
  await expect(f.locator('#imApply4')).toBeEnabled();
  await f.locator('#imFit4').click();
  await expect(f.locator('#imApprove4')).not.toBeChecked();
  const n = Number((await notice.innerText()).match(/(\d+) stenar/)?.[1]);
  expect(n).toBeGreaterThan(15);
  expect(n).toBeLessThanOrEqual(100);
  await f.locator('#imApply4').click();
  await f.locator('[data-act=produce]').click();
  await f.locator('[data-prod=verify]').click();
  const [file] = await Promise.all([page.waitForEvent('download'), f.locator('[data-prod=one]').click()]);
  const svg = await readDownload(file);
  expect(svg).not.toContain('<path');
  expect(svg).toContain('data-unit="mm"');
  const circles = [...svg.matchAll(/<circle\b[^>]+>/g)].map(([tag]) => {
    expect(tag).toContain('data-stone-size="SS6"');
    return Object.fromEntries([...tag.matchAll(/\s(cx|cy|r)="([^"]+)"/g)].map(([, k, v]) => [k, +v]));
  });
  expect(circles).toHaveLength(n);
  const size = (k: string) =>
    Math.max(...circles.map((p) => p[k] + p.r)) - Math.min(...circles.map((p) => p[k] - p.r));
  expect(Math.abs(size('cx') - 75)).toBeLessThan(6);
  expect(Math.abs(size('cy') - 25)).toBeLessThan(6);
});

for (const kind of ['blank', 'solid'] as const) {
  test('does not silently fill a ' + kind + ' image with stones', async ({ page }) => {
    await atelier(page, kind);
    await at(page, 'tab-image').click();
    await at(page, 'generate').click();
    await at(page, 'convert').click();
    const f = ui(page);
    await expect(f.locator('#imApply4')).toBeDisabled();
    await expect(f.locator('#imNotice4')).toContainText(/enfärgad|saknar synligt/);
  });
}

test('keyboard comparison and invalid width checks remain available on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await atelier(page);
  const f = ui(page);
  const thumbs = f.locator('#atThumbs button');
  await thumbs.nth(6).press('ArrowRight');
  await expect(thumbs.nth(7)).toBeFocused();
  await thumbs.nth(7).press('End');
  await expect(thumbs.last()).toBeFocused();
  await expect(thumbs.last()).toHaveAttribute('aria-pressed', 'true');
  await expect(thumbs.last()).toBeInViewport({ ratio: 0.85 });
  await expect(f.locator('#atIndex')).toHaveText('10 av 10');
  const field = f.locator('[data-option=width]');
  await field.fill('300');
  await at(page, 'save').click();
  await expect(field).toBeFocused();
  await expect(f.locator('#atStatus')).toContainText('220');
  await field.fill('220');
  await at(page, 'save').click();
  await expect(f.locator('#atStatus')).toContainText('Sparat i');
  await at(page, 'tab-saved').click();
  await expect(f.locator('.at-card')).toHaveCount(1);
});

test('preview the consequences of changing an SS10 calibration before applying it', async ({ page }) => {
  await atelier(page);
  const f = ui(page);
  await at(page, 'add').click();
  await f.locator('[data-act=produce]').click();
  await f.locator('[data-prod="tab:profile"]').click();
  await f.locator('[data-prod=custom]').click();
  await expect(f.locator('#p4Impact')).toContainText('Inga krockar');
  const diameter = f.locator('[data-prod-key="diam:SS10"]');
  await diameter.fill('3.55');
  await expect(f.locator('#p4Impact')).toContainText('4 krockpar');
  await diameter.press('Tab');
  await expect(diameter).toHaveValue('3.55');
  await diameter.fill('3.555');
  await expect(f.locator('#p4Impact')).toContainText('Ange en giltig håldiameter');
  await diameter.press('Tab');
  await expect(diameter).toHaveValue('3.55');
});

async function twoSides(page: Page) {
  const garment = {
    kind: 'tee',
    model: 'tee',
    garmentSize: 'XXL',
    w: 290,
    h: 290,
    tone: '#222637',
    zone: 'mid',
    dx: 0,
    dy: 742 * 1.1196 * 0.397,
    guide: true,
  };
  function shape(front: boolean) {
    const color = front ? '#ff3680' : '#31b5fd';
    const pts = [];
    if (front) {
      for (let i = -16; i <= 16; i++) {
        pts.push([i / 34, i / 34, color]);
        if (i) pts.push([i / 34, -i / 34, color]);
      }
    } else
      for (let i = 0; i < 96; i++)
        pts.push([0.47 * Math.cos((i * Math.PI) / 48), 0.47 * Math.sin((i * Math.PI) / 48), color]);
    return {
      id: front ? 'front01' : 'back02',
      name: front ? 'Kryss' : 'Ring',
      type: 'stroke',
      x: 0,
      y: 0,
      a: 0,
      w: 170,
      h: 170,
      ss: 'SS10',
      gap: 0.88,
      color,
      original: true,
      exact4: true,
      pts,
      zone: 'mid',
    };
  }
  const project = {
    version: 'rhinestone-studio-2.0',
    fav: [],
    assets: {},
    doc: {
      name: 'Två sidor',
      bg: '#191b32',
      side: 'front',
      ...garment,
      objects: [shape(true)],
      otherSide: { ...garment, side: 'back', objects: [shape(false)] },
      measure4: { 'tee-front-mid': { x: 0, y: 0, w: 120, h: 120, margin: 4 } },
    },
  };
  const f = ui(page);
  await page.goto(entry);
  await expect(at(page, 'tab-image')).toBeVisible();
  await page.keyboard.press('Escape');
  await f.locator('[data-act=file]').first().click();
  await f.locator('#project').setInputFiles({
    name: 'both.studio.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await f.locator('[data-act=fitting]').first().click();
  await expect(f.locator('#frReport')).toContainText('24 utanför den fria ytan');
}

test('two actual GLB garments retain side, count and size across changes and export a PNG', async ({
  page,
}) => {
  await twoSides(page);
  const f = ui(page);
  const report = f.locator('#frReport');
  await f.locator('#frZone').selectOption('mid');
  await expect(report).toContainText(/24 utanför den fria ytan.*Tillfällig/);
  await fit(page, 'space').click();
  await expect(f.locator('#frScreen canvas')).toBeVisible();
  await expect(report).toContainText(/65 stenar.*24 utanför/);
  const tilt = f.getByRole('slider', { name: 'Lutning' });
  await tilt.press('ArrowRight');
  await expect(tilt).toHaveAttribute('aria-valuetext', '1 grad');
  await expect(f.locator('#fr-pitch')).toHaveText('1°');
  await expect(f.locator('#fr-pitch')).toHaveAttribute('aria-hidden', 'true');
  await fit(page, 'back').click();
  await expect(report).toContainText(/Baksida.*XXL.*96 stenar/);
  await f.locator('#frModel').selectOption('hoodie');
  await expect(report).toContainText(/Baksida.*XXL.*96 stenar/);
  await expect(fit(page, 'back')).toHaveAttribute('aria-pressed', 'true');
  await fit(page, 'front').click();
  await expect(report).toContainText(/Framsida.*XXL.*65 stenar/);
  const [png] = await Promise.all([page.waitForEvent('download'), fit(page, 'save').click()]);
  expect(png.suggestedFilename()).toMatch(/3D\.png$/);
  const body = await readDownload(png);
  expect(body.slice(1, 4)).toBe('PNG');
  expect(body.length).toBeGreaterThan(5000);
});

test('missing WebGL does not replace a project or prevent a photo export', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (type: string, ...args: unknown[]) {
        return type.includes('webgl') ? null : Reflect.apply(real, this, [type, ...args]);
      },
    });
  });
  await twoSides(page);
  await fit(page, 'space').click();
  await expect(ui(page).locator('#frWaiting')).toContainText('WebGL 2');
  await expect(fit(page, 'save')).toBeDisabled();
  await fit(page, 'photo').click();
  await expect(ui(page).locator('#frReport')).toContainText(/65 stenar.*24 utanför/);
  await expect(fit(page, 'save')).toBeEnabled();
});

test('personal images are opt-in in both directions and references can be restored in a fresh session', async ({
  page,
  browser,
  baseURL,
}) => {
  const f = ui(page);
  await atelier(page);
  await at(page, 'save').click();
  await expect(f.locator('#atStatus')).toContainText('Sparat i');
  await at(page, 'tab-image').click();
  await at(page, 'generate').click();
  await at(page, 'save-image').click();
  await expect(f.locator('#atStatus')).toContainText('Sparat i');
  await at(page, 'reuse').click();
  await at(page, 'save-ref').click();
  await expect(f.locator('#atStatus')).toContainText('Sparat i');
  await at(page, 'tab-saved').click();
  await at(page, 'transfer').click();
  const backup = async () => {
    const [download] = await Promise.all([page.waitForEvent('download'), at(page, 'export').click()]);
    return readDownload(download);
  };
  const clean = await backup();
  expect(clean).not.toContain('data:image/');
  expect(JSON.parse(clean).pieces).toHaveLength(1);
  await f.locator('[data-private=reference]').check();
  await f.locator('[data-private=image]').check();
  const all = await backup();
  expect(JSON.parse(all).pieces).toHaveLength(3);
  const fresh = await browser.newPage({ baseURL });
  try {
    await atelier(fresh);
    await at(fresh, 'tab-saved').click();
    const restore = async () => {
      await ui(fresh)
        .locator('#atImport')
        .setInputFiles({ name: 'test.atelje.json', mimeType: 'application/json', buffer: Buffer.from(all) });
      await expect(at(fresh, 'restore')).toBeVisible();
      await expect(ui(fresh).locator('[data-private=reference]')).not.toBeChecked();
      await ui(fresh).locator('[data-private=reference]').check();
      await at(fresh, 'restore').click();
    };
    await restore();
    await expect(ui(fresh).locator('.at-card')).toHaveCount(2);
    await restore();
    await expect(ui(fresh).locator('#atStatus')).toContainText('finns redan');
    await expect(ui(fresh).locator('.at-card')).toHaveCount(2);
  } finally {
    await fresh.close();
  }
});

test('copy and undo use actual, edited stones at zero and nonzero rotation', async ({ page }) => {
  await atelier(page);
  const f = ui(page);
  await at(page, 'add').click();
  const project = async () => {
    await f.locator('[data-act=file]').first().click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      f.locator('[data-act=save]').click(),
    ]);
    await page.keyboard.press('Escape');
    return JSON.parse(await readDownload(download));
  };
  const doc = await project();
  const source = doc.doc.objects[0];
  const [u, v] = source.pts.find(
    ([x, y]: number[]) => Math.abs(x * source.w - 28.64) < 0.1 && Math.abs(y * source.h - 33.41) < 0.1
  );
  source.stoneEdits20 = [{ u, v, x: 42.1 / source.w, y: 45.82 / source.h }];
  for (const angle of [0, 30]) {
    source.a = angle;
    await f.locator('[data-act=file]').first().click();
    await f.locator('#project').setInputFiles({
      name: 'fly.studio.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(doc)),
    });
    await expect(f.locator('dialog:visible')).toHaveCount(0);
    await page.keyboard.press('Control+a');
    await f.locator('[data-act="tool:atelier"]').click();
    await expect(at(page, 'replace')).toBeVisible();
    await at(page, 'add').click();
    await f.locator('[data-act=produce]').click();
    await f.locator('[data-prod="tab:profile"]').click();
    await expect(f.locator('#p4Impact')).toContainText('Inga krockar');
    await page.keyboard.press('Escape');
    await f.locator('[data-act=undo]').click();
    const undone = (await project()).doc.objects;
    expect(undone).toHaveLength(1);
    expect(undone[0]).toMatchObject({ a: angle, stoneEdits20: source.stoneEdits20 });
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Control+d');
    await f.locator('[data-act=produce]').click();
    await f.locator('[data-prod="tab:profile"]').click();
    await expect(f.locator('#p4Impact')).toContainText('Inga krockar');
    await page.keyboard.press('Escape');
    await expect((await project()).doc.objects).toHaveLength(2);
  }
});

test('direct rendering merges manual fields with prompt dimensions, including saved image pairs', async ({
  page,
}) => {
  await atelier(page);
  const f = ui(page);
  await at(page, 'tab-image').click();
  await f.locator('#atArtIdea').fill('Två rosa fjärilar, 100 mm, högst 100 stenar');
  await f.locator('[data-option=width]').fill('75');
  await f.locator('[data-option=ss]').selectOption('SS6');
  await at(page, 'generate').click();
  await at(page, 'save-image').click();
  await expect(f.locator('#atStatus')).toContainText('Sparat i');
  await page.reload();
  await at(page, 'tab-saved').click();
  await f.locator('button[data-at^=open-]').first().click();
  await expect(f.locator('[data-option=width]')).toHaveValue('75');
  await expect(f.locator('[data-option=ss]')).toHaveValue('SS6');
  await expect(f.locator('[data-option=budget]')).toHaveValue('100');
});

test('server timeout refreshes model status and permits retry in the same window', async ({ page }) => {
  await atelier(page);
  await page.route(
    '**/_atelier/image',
    (route) => route.fulfill({ status: 408, json: { code: 'aborted', error: 'Avbrutet av servern.' } }),
    { times: 1 }
  );
  await at(page, 'tab-image').click();
  await at(page, 'generate').click();
  await expect(ui(page).locator('#atStatus')).toContainText('servern');
  await at(page, 'retry').click();
  await expect(ui(page).locator('#atStatus')).toContainText('redo');
  await at(page, 'generate').click();
  await expect(at(page, 'convert')).toBeVisible();
});

test('a transparent garment keeps the cutout at the neck and outside edge across file re-open', async ({
  page,
}) => {
  await atelier(page);
  const f = ui(page);
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 480;
    const g = c.getContext('2d')!;
    g.fillStyle = '#162d4d';
    g.fillRect(60, 40, 360, 400);
    g.clearRect(180, 40, 120, 90);
    return c.toDataURL();
  });
  await at(page, 'add').click();
  await f.locator('[data-act="view:garment"]').click();
  if (!(await f.locator('#wearFile').count())) await f.locator('[data-act=wearPick]').click();
  await f
    .locator('#wearFile')
    .setInputFiles({
      name: 'shirt.png',
      mimeType: 'image/png',
      buffer: Buffer.from(png.split(',')[1], 'base64'),
    });
  await expect(f.locator('.wearConfig [data-photo-start]')).toBeVisible();
  await f.locator('[data-act=wearApply]').click();
  const project = async () => {
    await f.locator('[data-act=file]').first().click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      f.locator('[data-act=save]').click(),
    ]);
    return readDownload(download);
  };
  const saved = await project();
  await f
    .locator('#project')
    .setInputFiles({ name: 'tee.studio.json', mimeType: 'application/json', buffer: Buffer.from(saved) });
  await expect(f.locator('dialog:visible')).toHaveCount(0);
  const reopened = JSON.parse(await project());
  const src = reopened.assets[reopened.doc.photo];
  expect(src).toMatch(/^data:image\/png/);
  const samples = await page.evaluate(async (url) => {
    const pic = new Image();
    pic.src = url;
    await pic.decode();
    const c = document.createElement('canvas');
    c.width = c.height = 480;
    const g = c.getContext('2d')!;
    g.drawImage(pic, 0, 0);
    return [
      [5, 5],
      [240, 60],
      [240, 240],
    ].map(([x, y]) => g.getImageData(x, y, 1, 1).data[3]);
  }, src);
  expect(samples).toEqual([0, 0, 255]);
});
