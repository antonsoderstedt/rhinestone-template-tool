import { test, expect } from '@playwright/test';

for (const width of [1440, 390]) {
  test('Crystal can move and focus without applying or dropping a preview at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.route('**/_atelier/status', (r) => r.fulfill({ json: { text: false, image: false } }));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/studio3/');
    await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
    const field = page.locator('#crystal-message');
    const stage = page.getByRole('region', { name: 'Arbetsyta' });
    const button = stage.getByRole('button', { name: 'Fråga Crystal på arbetsytan' });
    await expect(button).toBeInViewport({ ratio: 1 });
    const bounds = (await stage.boundingBox())!;
    const box = (await button.boundingBox())!;
    const start = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.5 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 50, bounds.y + 200, { steps: 9 });
    await page.mouse.up();
    await expect(button).toHaveAttribute('data-side', 'left');
    await expect(field).not.toBeVisible();
    await button.press('ArrowRight');
    await expect(button).toHaveAttribute('data-side', 'right');
    await button.click();
    await expect(field).toBeFocused();
    await field.fill('Gör den rosa');
    await page.getByRole('button', { name: 'Visa förslag', exact: true }).click();
    const use = page.getByRole('button', { name: 'Använd förslag', exact: true });
    await expect(use).toBeEnabled();
    if (width < 600) await page.getByRole('button', { name: 'Se förslaget på plagget' }).click();
    await expect(button.locator('svg')).toHaveAttribute('data-mood', 'ready');
    await button.click();
    await expect(use).toBeEnabled();
    await expect(field).toBeFocused();
    await page.getByRole('button', { name: 'Avbryt', exact: true }).first().click();
    await expect(use).not.toBeVisible();
    await expect(button.locator('svg')).toHaveAttribute('data-mood', 'listening');
  });
}

test('Crystal gives the user a next step for text on a path even when both models are offline', async ({
  page,
}) => {
  await page.route('**/_atelier/status', (r) => r.fulfill({ json: { text: false, image: false } }));
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await page.getByRole('button', { name: 'Fråga Crystal på arbetsytan' }).click();
  const field = page.locator('#crystal-message');
  await field.fill('Hur skriver jag text längs en kurva?');
  await field.press('Enter');
  // The closed history can already contain a copy of the same reply.
  const reply = page.getByRole('status').filter({ hasText: 'Dra en mjuk linje' });
  await expect(reply).toBeVisible();
  await reply.getByRole('button', { name: 'Öppna Text', exact: true }).click();
  await expect(page.getByText('Rita en textbana', { exact: true }).first()).toBeVisible();
});

test('the default mobile position stays clickable and an unsent message survives closing the tool', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await page.route('**/_atelier/status', (r) => r.fulfill({ json: { text: false, image: false } }));
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  const button = page.getByRole('button', { name: 'Fråga Crystal på arbetsytan' });
  const field = page.locator('#crystal-message');
  await button.click();
  await field.fill('Gör den rosa');
  await page.getByRole('button', { name: 'Stäng verktyg' }).click();
  await button.click();
  await expect(field).toHaveValue('Gör den rosa');
  await page.getByRole('button', { name: 'Visa förslag', exact: true }).click();
  await page.getByRole('button', { name: 'Se förslaget på plagget' }).click();
  await expect(page.getByRole('button', { name: 'Tillbaka till Crystal' })).toBeVisible();
  await button.click({ trial: true });
  await page.keyboard.press('Control+k');
  await expect(field).toBeFocused();
  await expect(page.getByRole('button', { name: 'Använd förslag', exact: true })).toBeEnabled();
});
