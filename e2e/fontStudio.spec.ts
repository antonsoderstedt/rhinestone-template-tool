import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {unzipSync,strFromU8} from 'fflate';
import sharp from 'sharp';

test('Font Studio scans four cards, edits and reopens the alphabet and exports both fonts',async({page})=>{
  const button=(name:string)=>page.getByRole('button',{name,exact:true}).first();
  await page.route('**/_atelier/status',r=>r.fulfill({json:{text:false,image:false}}));
  await page.goto('/studio3/');
  await expect(page.locator('main')).toHaveAttribute('aria-busy','false');
  await button('Projekt').click();
  await button('Nytt projekt').click();
  await button('Text').click();
  await page.getByRole('button',{name:/Strasstypsnitt.*egna alfabet/i}).first().click();
  await button('Eget alfabet').click();
  const card=(x:number,y:number)=>'<rect x="'+x+'" y="'+y+'" width="120" height="120"/>'+
    [[25,25],[25,55],[25,85],[55,85],[85,85]].map(([a,b])=>'<circle fill="white" r="10" cx="'+(x+a)+'" cy="'+(y+b)+'"/>').join('');
  const buffer=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><rect width="320" height="320" fill="white"/>'+
    card(10,10)+card(170,10)+card(10,170)+card(170,170)+'</svg>')).png().toBuffer();
  const chooser=page.waitForEvent('filechooser');
  await button('Font Studio · Välj alfabetbild').click();
  await (await chooser).setFiles({name:'alphabet.png',mimeType:'image/png',buffer});
  await button('Analysera bild').click();
  await expect(page.getByText(/20 prickar · 2 rader · 4 grupper/).first()).toBeVisible();
  await page.getByLabel('Teckenförslag').first().fill('AB\nfg');
  await button('Granska och justera').click();
  await button('Godkänn 2 rader').click();
  await button('Redigera och komplettera alfabet').click();
  await button('Upp 0,2 mm').click();
  await button('Ångra teckenändring').click();
  await button('Godkänn ändringar').click();
  await page.getByLabel('Typsnittsnamn',{exact:true}).first().fill('Proof');
  await button('Spara i Mina alfabet').click();
  await page.getByText('Mina alfabet · i den här webbläsaren').first().click();
  page.once('dialog',dialog=>dialog.accept());
  await button('Proof').click();
  const download=page.waitForEvent('download');
  await button('Exportera alfabet · ZIP').click();
  const file=await download;
  const zip=unzipSync(await readFile(await file.path()));
  expect(Object.keys(zip)).toEqual(expect.arrayContaining(['Proof.ttf','Proof.otf','alfabet.png','alfabet.json']));
  expect(strFromU8(zip['svg/alfabet.svg']).match(/<circle /g)).toHaveLength(20);
  expect(strFromU8(zip['dxf/alfabet.dxf']).match(/CIRCLE/g)).toHaveLength(20);
});
