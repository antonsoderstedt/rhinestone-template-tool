import sharp from 'sharp';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { Gem } from 'lucide-react';
const gem = renderToStaticMarkup(createElement(Gem,{
  size:582, color:'white',strokeWidth:1.75, x:221,y:198
}));
const vector=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>
<linearGradient id="glass" x1="0" x2="0.35" y1="0" y2="1">
 <stop stop-color="#aa92ff"/><stop offset="0.44" stop-color="#7554e9"/><stop offset="1" stop-color="#4c29bd"/>
</linearGradient>
<linearGradient id="edge" x1="0" x2="0.1" y1="0" y2="1">
 <stop stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#3b1397" stop-opacity=".5"/>
</linearGradient>
</defs>
<rect x="101" y="106" width="822" height="822" rx="187" fill="#25036d" opacity=".14"/>
<rect x="100" y="100" width="824" height="824" rx="187" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/>
<g fill="#e1dbff">
  <path d="M270 416L512 728L418 416Z" opacity=".13"/>
  <path d="M418 416L512 728L606 416Z" opacity=".23"/>
  <path d="M606 416L715 416L630 271H547Z" opacity=".13"/>
  <path d="M418 416L475 271H374L270 416Z" opacity=".27"/>
</g>${gem}</svg>`);
(async()=>{for(const n of [16,32,128,256,512])for(const scale of [1,2]){
 const d=n*scale;
 await sharp(vector).resize(d).png().toFile(path.join(process.argv[2],'icon_'+n+'x'+n+(scale===2?'@2x':'')+'.png'));
}})().catch(e=>{console.error(e);process.exit(1)})
