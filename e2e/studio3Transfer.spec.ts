import { test, expect, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';

async function studio(page:Page) {
  await page.route('**/_atelier/status', route=>route.fulfill({json:{text:false,image:false}}));
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy','false');
  await expect(page.getByRole('application')).toBeVisible();
  return (name:string)=>page.getByRole('button',{name,exact:true}).first().click();
}
async function photo(page:Page) {
  return page.evaluate(()=>{
    const el=document.createElement('canvas');
    el.width=80;el.height=100;
    const ctx=el.getContext('2d')!;
    ctx.fillStyle='#083764';
    ctx.fillRect(0,0,80,100);
    return el.toDataURL('image/png');
  });
}

test('optional profile sections add copies and preserve the open project',async({page})=>{
  const click=await studio(page);
  await click('Projekt');
  await click('Flytta profil');
  const dialog=page.getByRole('dialog',{name:'Flytta profil'});
  await dialog.getByRole('checkbox',{name:/^Projekt/}).check();
  const [download]=await Promise.all([page.waitForEvent('download'),click('Hämta profilfil')]);
  const data=JSON.parse(await readFile(await download.path(),'utf8'));
  expect(data.projects).toHaveLength(1);
  expect(data.workshop.data.version).toBe(1);
  expect(data.references).toBeUndefined();
  await click('Läs profil');
  const input=dialog.getByLabel('Läs Studio 3-profil');
  const load=(value:unknown)=>input.setInputFiles({
    name:'studio3-profile.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value)),
  });
  await load({format:'bad'});
  await expect(dialog.getByRole('alert')).toBeVisible();
  data.projects[0].name='Kopia från fil';
  data.references=[{name:'Testbild',group:'Test',tags:['blå'],favorite:false,file:await photo(page)}];
  await load(data);
  await expect(dialog.getByRole('checkbox',{name:/^Lager/})).not.toBeChecked();
  await dialog.getByRole('checkbox',{name:/^Projekt/}).check();
  await dialog.getByRole('checkbox',{name:/^Inspirationsbilder/}).check();
  await click('Importera valda delar');
  await expect(dialog.getByRole('status')).toContainText('Importen är klar');
  await dialog.getByRole('button',{name:'Stäng',exact:true}).click();
  await expect(page.getByLabel('Projektnamn')).toHaveValue('Midnight Denim');
  await expect(page.getByText('Kopia från fil',{exact:true})).toBeVisible();
  await click('Flytta profil');
  await expect(dialog.getByRole('checkbox',{name:/^Inspirationsbilder/})).not.toBeChecked();
});

test('photo contours calibrate one side and guarded all-over is persisted',async({page})=>{
  const click=await studio(page);
  await click('Plagg');
  await page.getByLabel('Fil för plaggfoto').setInputFiles({
    name:'garment.png',mimeType:'image/png',buffer:Buffer.from((await photo(page)).split(',')[1],'base64'),
  });
  const modal=page.getByRole('dialog',{name:/Anpassa plaggfoto/});
  await modal.getByLabel('Plaggbredd (mm)').fill('480');
  await modal.getByLabel('Plagghöjd (mm)').fill('1000');
  await click('Egen kontur');
  const image=modal.getByRole('application');
  const size=await image.boundingBox();
  for (const [x,y] of [[.1,.1],[.9,.1],[.9,.9],[.1,.9]])
    await image.click({position:{x:x*size!.width,y:y*size!.height}});
  await click('Använd mått och foto');
  await expect(page.getByText('Justera foto · 480 × 1000 mm')).toBeVisible();
  await click('Fram');
  await expect(page.getByRole('button',{name:/^Justera foto ·/})).toHaveCount(0);
  await click('Bak');
  await click('All-over');
  const panel=page.getByLabel('Verktygspanel');
  await panel.getByLabel('Skydda sömmar och ytterkant').check();
  await panel.getByLabel('Håll fickorna fria').check();
  await expect(panel.getByRole('img',{name:'Skyddade ytor på plagget'})).toBeVisible();
  await click('Lägg till på hela sidan');
  await click('Projekt');
  const [file]=await Promise.all([page.waitForEvent('download'), click('Spara projektfil')]);
  const data=JSON.parse(await readFile(await file.path(),'utf8'));
  expect(data.garment.photos.back.points).toHaveLength(4);
  expect(data.garment.photos.front).toBeUndefined();
  expect(data.layers.at(-1).protection).toEqual({seams:true,pockets:true,mm:8});
});

test('collection rejects a design outside a small cap while keeping the valid shirt',async({page})=>{
  const click=await studio(page);
  await click('Exportera');
  await click('Kollektion');
  const dialog=page.getByRole('dialog');
  await click('Lägg till plagg');
  await dialog.getByRole('combobox',{name:'Modell',exact:true}).selectOption('cap');
  await click('Lägg till plagg');
  await click('Kontrollera kollektion');
  await expect(dialog.getByRole('status')).toContainText('1 av 2 kan hämtas');
  await expect(dialog.getByText(/utanför tyget/)).toBeVisible();
  const [zip]=await Promise.all([page.waitForEvent('download'), click('Hämta 1 plagg · ZIP')]);
  const files=Object.values(unzipSync(await readFile(await zip.path())));
  expect(files).toHaveLength(1);
  expect(JSON.parse(strFromU8(files[0])).garment.model).toBe('tee');
  await expect(dialog.getByRole('button',{name:/Öppna .* som kopia/})).toHaveCount(1);
});

test('collection produces checked editable copies at the original physical width',async({page})=>{
  const click=await studio(page);
  await click('Projekt');
  await click('Nytt projekt');
  await click('Former');
  await click('Cirkel');
  await expect(page.getByText('Lager · 1')).toBeVisible();
  await click('Exportera');
  await click('Kollektion');
  const dialog=page.getByRole('dialog');
  await click('Lägg till plagg');
  await dialog.getByRole('combobox',{name:'Modell',exact:true}).selectOption('tote');
  await click('Lägg till plagg');
  await click('Kontrollera kollektion');
  await expect(dialog.getByRole('status')).toContainText('2 av 2 kan hämtas');
  const [zip]=await Promise.all([page.waitForEvent('download'), click('Hämta 2 plagg · ZIP')]);
  const files=Object.values(unzipSync(await readFile(await zip.path()))).map(raw=>JSON.parse(strFromU8(raw)));
  expect(files.map(p=>p.garment.model).sort()).toEqual(['tee','tote']);
  expect(files.map(p=>p.layers[0].width)).toEqual([80,80]);
  await dialog.getByRole('button',{name:/Öppna .* som kopia/}).first().click();
  await expect(page.getByLabel('Projektnamn')).toHaveValue(/Nytt projekt/);
});
