import { test, expect } from '@playwright/test';
import { readDownload } from './helpers';

for (const existing of [false, true]) {
  test('HTV keeps a recoverable file on quota failure, existing = ' + existing, async ({page}) => {
    await page.route('**/api/sync/**',route=>route.abort());
    await page.goto('/htv/');
    await page.getByRole('button',{name:'Heart',exact:true}).click();
    const save = page.getByTitle('Save this HTV design to My Designs');
    if(existing) {
      await save.click();
      await expect(page.getByText('HTV design saved to My Designs.')).toBeVisible();
      await page.getByRole('button',{name:'Hexagon',exact:true}).click();
    }
    const before = await page.evaluate(()=>{
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function(k,v) {
        if(k==='rhinestone-workspace-vault')throw new DOMException('Full','QuotaExceededError');
        return write.call(this,k,v);
      };
      return localStorage.getItem('rhinestone-workspace-vault');
    });
    await save.click();
    const recover = page.getByRole('button',{name:'Download a local copy'});
    await expect(recover).toBeVisible();
    await expect(page.getByText(/HTV design (saved to|updated in) My Designs/)).toHaveCount(0);
    const [download] = await Promise.all([page.waitForEvent('download'),recover.click()]);
    const text=await readDownload(download);
    expect(JSON.parse(text).layers).toHaveLength(existing?2:1);
    await page.reload();
    expect(await page.evaluate(()=>localStorage.getItem('rhinestone-workspace-vault'))).toEqual(before);
    await page.locator('input[type=file]').first().setInputFiles({name:download.suggestedFilename(),mimeType:'application/json',buffer:Buffer.from(text)});
    await save.click();
    await expect(page.getByText('HTV design saved to My Designs.')).toBeVisible();
  });
}

test('Papercraft keeps the latest drawing during an immediate page switch on full storage', async ({page}) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, v) {
      if (this === localStorage && k === 'rhinestone-papercraft-draw-draft') throw new DOMException('Full','QuotaExceededError');
      return write.call(this, k, v);
    };
  });
  await page.goto('/papercraft/draw/');
  const name = page.getByLabel('Name of the drawing');
  await name.fill('Last edit');
  await page.goto('/papercraft/');
  await page.goto('/papercraft/draw/');
  await expect(name).toHaveValue('Last edit');
  await expect(page.getByRole('alert').filter({ hasText: 'Draft not saved.' })).toBeVisible();
});
