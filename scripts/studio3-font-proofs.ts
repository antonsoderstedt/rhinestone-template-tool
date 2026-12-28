// npx tsx scripts/studio3-font-proofs.ts output.html
// A self-contained, offline type specimen built from the real layout engine.
import { writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';

const file = process.argv[2];
if (!file?.endsWith('.html')) throw Error('Ange en HTML-fil för formproven.');

const js = buildSync({
  stdin: {
    contents: `
import { originalFaces, originalGlyphs, faceMetrics, originalTracking, originalText } from './src/lib/rhinestone-engine/studio3/originals';
import { buildLetterCards } from './src/lib/rhinestone-engine/studio3/alphabet';

const id = key => document.getElementById(key);
const words = ['Habibi','Nova','Åsa','NOIR','ÖREBRO','STHLM 08','VÅGA','Åsa & Bo','MAMMA','Baby','Lola','älska','SJ','ÅÖ','O0o','Il1i','LILLY','Älskling','Ja','AV'];
const faces = originalFaces.slice(6).concat(originalFaces.slice(0,6));
const mm = x => x.toLocaleString('sv-SE',{maximumFractionDigits:1});
const element = (name, text) => {
  const el = document.createElement(name);
  if (text) el.textContent = text;
  return el;
}
const order = [8,1,7,10,5,12,13,3,11,17,0,9,15,14,19,2,6,4,16,18];
for (const f of faces) id('read').add(new Option('Läsprov · ' + f.label, f.id));
for (const w of words) {
  const button = element('button', w);
  button.onclick = () => {
    id('word').value = w;
    id('read').value = '';
    render();
  };
  id('examples').append(button);
}
function proof(f, word, index, blind) {
  const size = id('size').value;
  const large = id('height').value === 'large';
  const {d} = faceMetrics(f.id,size);
  const card = element('article');
  const heading = element('header');
  const title = element('h2', blind ? 'Prov ' + (index+1) : f.label);
  heading.append(title,element('span',f.style + (large ? ' · Stor' : ' · Normal')));
  card.append(heading);
  try {
    const glyphs = originalGlyphs(f.id,size,word,1,large);
    const {dots} = buildLetterCards(word, glyphs, {ss:size,d,pad:3,tracking:originalTracking(f.id,size),layout:'word'});
    const left = Math.min(...dots.map(p=>p.x))-d/2, top = Math.min(...dots.map(p=>p.y))-d/2;
    const width = Math.max(...dots.map(p=>p.x))+d/2-left, height = Math.max(...dots.map(p=>p.y))+d/2-top;
    const box = element('div');
    box.className='swatch';
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    const viewW = id('zoom').checked ? width+16 : Math.max(300,width+16);
    const viewH = id('zoom').checked ? height+16 : Math.max(115,height+16);
    svg.setAttribute('viewBox',[left-(viewW-width)/2, top-(viewH-height)/2, viewW, viewH].join(' '));
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label', blind ? 'Läsprov ' + (index+1) : word + ' i ' + f.label);
    for (const {x,y,channel} of dots) {
      const dot = document.createElementNS(ns,'circle');
      dot.setAttribute('cx',x);
      dot.setAttribute('cy',y);
      dot.setAttribute('r',d/2);
      if (channel) dot.setAttribute('class','ink');
      svg.append(dot);
    }
    box.append(svg);
    card.append(box);
    const info = element('footer');
    if (blind) {
      const answer = element('details');
      answer.append(element('summary','Visa ordet'),element('b',word));
      info.append(answer);
    } else info.append(element('b',word));
    const accent = dots.filter(p=>p.channel).length;
    info.append(element('span',mm(width)+' × '+mm(height)+' mm · '+dots.length+' stenar'));
    card.append(info);
    if (accent && !blind) {
      const layers = element('div');
      layers.className='layers';
      layers.setAttribute('role','group');
      layers.setAttribute('aria-label','Visa färglager i ' + f.label);
      const filters = [['all','Båda lagren'],['base','Bas · '+(dots.length-accent)],['accent','Accent · '+accent]];
      for (const [key,label] of filters) {
        const button=element('button',label);
        button.className=key;
        button.setAttribute('aria-pressed', String(key==='all'));
        button.onclick=()=>{
          box.dataset.layer=key;
          for(const choice of layers.children) choice.setAttribute('aria-pressed',String(choice===button));
        };
        layers.append(button);
      }
      card.append(layers);
    }
  } catch (error) {
    card.append(element('p',error.message));
  }
  return card;
}
function render() {
  const word = originalText(id('word').value.trim());
  const test = faces.find(f=>f.id===id('read').value);
  id('controls').hidden=!!test;
  document.body.dataset.fabric=id('fabric').value;
  const cards = test ? order.map((k,i)=>proof(test,words[k],i,true))
    : faces.map((f,i)=>proof(f,word||f.sample,i,false));
  id('grid').replaceChildren(...cards);
  id('note').textContent = (test ? 'Läs ett ord i taget innan du visar facit. ' : '')
    + (id('height').value==='large' ? 'Stor ger dubbelt avstånd från baslinje till topp, med fler stenar i samma storlek. ' : '')
    + (id('zoom').checked ? 'Förstorad vy per ord. ' : 'Samma skala upp till 284 × 99 mm. Större ord krymps i bilden. ')
    + 'Håldiameter ' + faceMetrics(faces[0].id,id('size').value).d.toLocaleString('sv-SE')+' mm.';
}
for (const key of ['size','height','fabric','word','zoom','read']) id(key).oninput=render;
render();
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  minify: true,
  write: false,
  platform: 'browser',
  format: 'iife',
}).outputFiles[0].text;
writeFileSync(
  file,
  `<!doctype html>
<html lang="sv"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Studio 3 · Formprov av strasstypsnitt</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f3ed;color:#211d25;font:16px/1.45 system-ui,sans-serif;--cloth:#161621;--stone:#fcfaf5;--accent:#beafff}
body[data-fabric=canvas]{--cloth:#eae2d1;--stone:#302a3e;--accent:#855338}body[data-fabric=denim]{--cloth:#233d60;--stone:#fefefe;--accent:#ffcdb2}
main{max-width:1280px;margin:auto;padding:clamp(14px,3.8vw,54px)}h1{margin:0 0 16px;font:normal clamp(38px,6vw,78px)/1.05 Georgia,serif;letter-spacing:-.04em}h2{margin:0;font-size:20px;font-weight:620}
small{display:block;margin:5px 0 18px;font-weight:bold;letter-spacing:.13em;text-transform:uppercase;color:#645190}
header,footer,.buttons,nav{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between}
nav,.buttons{justify-content:flex-start}input,select,button{font:inherit;padding:8px 12px;border:1px solid #cbc6c0;color:inherit;background:#fff;border-radius:9px;max-width:100%}input[type=text]{width:100%;margin:12px 0;font-size:20px}
button,select,summary{cursor:pointer}button{font-size:14px;padding:5px 10px}button:hover{background:#e7dfef}summary{color:#564087}#note,article span{font-size:14px;color:#585363}
#grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:20px}
article{background:white;border-radius:18px;overflow:hidden;box-shadow:0 1px 4px #26124c12}
header,footer,article p{padding:14px 18px}footer b{overflow-wrap:anywhere}svg{display:block;width:100%;max-height:350px;fill:var(--stone)}.ink{fill:var(--accent)}
.swatch{background:var(--cloth);min-height:150px;display:grid;align-items:center}
.layers{display:flex;gap:6px;flex-wrap:wrap;padding:0 18px 14px}
.layers button{display:flex;align-items:center;gap:6px;font-size:13px;min-height:34px}
.layers button[aria-pressed=true]{background:#eee9fd;border-color:#795dc5;color:#493090}
.layers button:not(.all)::before{content:"";width:12px;height:12px;border:2px solid var(--cloth);border-radius:50%;background:var(--stone)}
.layers button.accent::before{background:var(--accent)}
.swatch[data-layer=base] .ink,.swatch[data-layer=accent] circle:not(.ink){display:none}
body[data-fabric=denim] .swatch{background:repeating-linear-gradient(114deg,transparent 0 2px,#ffffff08 3px 4px),var(--cloth)}
</style><main><small>Rhinestone Studio 3 · Formprov</small>
<h1>Strasstypsnitt</h1>
<nav><select id="size" aria-label="Stenstorlek"><option>SS6</option><option>SS8</option><option selected>SS10</option><option>SS12</option></select>
<label>Bokstavshöjd <select id="height"><option value="normal">Normal</option><option value="large">Stor</option></select></label>
<select id="fabric" aria-label="Underlag"><option value="black">Svart tyg</option><option value="canvas">Ljus textil</option><option value="denim">Denim</option></select>
<select id="read" aria-label="Jämförelse eller läsprov"><option value="">Jämför stilar</option></select>
<label><input id="zoom" type="checkbox"> Förstora detaljer</label></nav>
<div id="controls"><input id="word" maxlength="64" type="text" aria-label="Text att jämföra" placeholder="Skriv ett eget ord eller lämna tomt för stilproven"><div id="examples" class="buttons"></div></div>
<p id="note"></p><section id="grid"></section>
<p>Måtten avser hålens ytterkanter. Skärfiler och kort finns i Studio 3 under Text. Provskär före produktion.</p></main>
<script>${js.replaceAll('</script', '<\\/script')}</script></html>`,
);
