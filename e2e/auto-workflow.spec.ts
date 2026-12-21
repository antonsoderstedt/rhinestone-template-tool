import { expect,test } from './fixtures';
import { watchErrors,readDownload } from './helpers';

test('measured SS10 reaches the real export and cannot be approved by SS20',async({page})=>{
  for(const size of ['SS10','SS20']){
    await page.goto('/rhinestone/recover/');
    await page.evaluate(stoneSize=>{
      const t=new Date().toISOString();
      const p={id:'measure',name:'TEST',materialProfileId:'magic-flock-cricut-maker',createdAt:t,updatedAt:t,approvedAt:t,
        overrides:[{stoneSize,holeDiameterMm:stoneSize==='SS10'?3.55:5.25}]};
      localStorage.setItem('rhinestone-workspace-vault',JSON.stringify({version:1,calibrationProfiles:[p]}));
      localStorage.setItem('rhinestone-active-calibration-profile','measure');
      window.dispatchEvent(new Event('storage'));
    },size);
    await page.locator('textarea').first().fill('TEST');
    await page.locator('main svg.touch-none circle').nth(30).waitFor();
    await page.getByRole('button',{name:'Export',exact:true}).first().click();
    const dialog=page.getByRole('dialog');
    const button=dialog.getByRole('button',{name:size==='SS10'?'Download SVG':'Download uncalibrated SVG',exact:true});
    await expect(button).toBeVisible();
    if(size==='SS10'){
      const [download]=await Promise.all([page.waitForEvent('download'),button.click()]);
      const svg=await readDownload(download);
      expect(svg.match(/<circle\b/g)).toHaveLength(162);
      expect(svg.match(/ r="1.775"/g)).toHaveLength(162);
    }
    await page.keyboard.press('Escape');
  }
});

test('one-size comparison recomputes, survives undo and redo and transfers exactly once',async({page})=>{
  const errors=watchErrors(page);
  await page.goto('/rhinestone/recover/');
  await page.getByRole('button',{name:'Artwork',exact:true}).first().click();
  await page.locator('#artwork-upload-input').setInputFiles({
    name:'arm.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100"><rect width="60" height="100"/><rect x="57" y="45" width="43" height="3.7"/></svg>')
  });
  await page.getByRole('button',{name:/Original · 100/}).click();
  await page.getByTestId('auto-counts').waitFor();
  await page.getByRole('button',{name:'Compare placements'}).click();
  const dialog=page.getByRole('dialog',{name:'Auto'});
  const use=dialog.getByRole('button',{name:'Använd förslag'});
  await expect(use).toBeEnabled({timeout:20000});
  await dialog.getByLabel('Storleksval').selectOption('small');
  await expect(use).toBeEnabled({timeout:20000});
  const right=dialog.locator('svg.ae-pick');
  const count=await right.locator('circle').count();
  expect(count).toBeGreaterThan(150);
  const coords=()=>right.locator('circle').evaluateAll(nodes=>nodes.map(n=>[n.getAttribute('cx'),n.getAttribute('cy')]));
  const before=await coords();
  await dialog.getByRole('button',{name:'Beräkna',exact:true}).click();
  await expect(use).toBeEnabled();
  expect(await coords()).toEqual(before);
  await dialog.getByRole('button',{name:/Ångra/}).click();
  await dialog.getByRole('button',{name:/Gör om/}).click();
  expect(await coords()).toEqual(before);
  await use.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('main svg.touch-none circle')).toHaveCount(count);
  expect(errors).toEqual([]);
});
