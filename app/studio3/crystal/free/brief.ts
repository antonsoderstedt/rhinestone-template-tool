import type { Pattern } from '../../pattern/spec';
import { holes, type Stone, type Point } from '../../project';
import type { Drawing, Mark, Part, Paint } from '@/src/lib/rhinestone-engine/studio3/composition';
import type { Target, AreaIntent } from './areas';
import type { Picture } from '../../ideas/pictures';
import { petalRequest } from './original';

export const destinations: Record<Target, string> = {
  auto: 'Anpassa till plagget',
  zone: 'Vald placering',
  legs: 'Byxben',
  chest: 'Bröst eller rygg',
  pocket: 'Ficka',
  sleeves: 'Ärmar',
  neck: 'Halsringning',
  hem: 'Nederkant',
  seam: 'Längs yttersömmen',
  all: 'Hela tygsidan',
  lasso: 'Inom min markering',
  sketch: 'Längs min linje',
};
export type Settings = {
  target: Target;
  hand: AreaIntent['hand'];
  side: 'current' | 'front' | 'back' | 'both';
  sizes: string[];
  budget: number;
  total: boolean;
  width?: number;
  density: number;
  fade: Paint['fade'];
  asym: boolean;
  protect: boolean;
  material: 'stone' | 'hybrid' | 'vinyl';
  foil: string;
};
export type Preserved = { key: string; dots: Stone[]; right: boolean; pattern?: Pattern };
export type Plan = {
  layout?: Paint['layout'];
  extraGap?: number;
  manual?: 'regular' | 'spots';
  keep?: Preserved[];
  accents?: Partial<Record<'left' | 'right', Partial<Record<Mark, string>>>>;
  drawing: Drawing;
  settings: Settings;
  seed: number;
  trace?: Point[];
  art?: Picture['image'];
  tone?: { invert: boolean; threshold: number };
  process?: 'detail' | 'outline' | 'filled';
  zone?: string;
};
export const defaults: Settings = {
  target: 'auto',
  hand: 'both',
  side: 'current',
  sizes: ['SS6'],
  budget: 1800,
  total: false,
  density: 1,
  fade: 'none',
  asym: false,
  protect: true,
  material: 'stone',
  foil: '#202134',
};

const colors: [RegExp, string][] = [
  [/guld|gold/, '#f8cc76'],
  [/kristall|silver|\bvit(?:t|a)?\b|crystal/, '#ecf3ff'],
  [/rosa|pink/, '#f395c8'],
  [/svart|black/, '#22212c'],
  [/röd|ruby/, '#e52c50'],
  [/blå|blue/, '#609bf9'],
  [/turkos/, '#71e2d0'],
  [/grön/, '#50c682'],
  [/lila|violett/, '#9c74fd'],
];
export function hues(t: string) {
  const matches = colors.map(([r, c]) => ({ i: t.search(r), c })).filter((v) => v.i >= 0);
  for (const m of t.matchAll(/#[a-f0-9]{6}(?![a-f0-9])/gi)) matches.push({ i: m.index, c: m[0] });
  return matches
    .sort((a, b) => a.i - b.i)
    .map((m) => m.c)
    .slice(0, 5);
}
const nouns: [Mark, RegExp][] = [
  ['butterfly', /fjäril|butterfl/],
  ['cross', /kors|cross/],
  ['star', /stjärn|stars?\b/],
  ['heart', /hjärt|heart/],
  ['moon', /måne|månar|moon/],
  ['leaf', /löv|blad|leav/],
  ['flower', /blom|rosor|floral|flower|orkidé/],
  ['diamond', /diamant|romb|diamond/],
  ['polygon', /polygon|hexagon|geometr|triangel/],
  ['spiral', /spiral/],
  ['radial', /radial|mandala|koncentrisk|ringar/],
  ['circle', /cirkl|cirkel|circle/],
  ['flow', /sling|linj|våg|ranka|flöde|organisk|bölj|wave|flow|kurv|band/],
  ['scatter', /strö|glitter|sprid|scatter/],
  ['field', /all[ -]?over|heltäck|fulltäck|fyll hela/],
];
export const markNames: Record<Mark, string> = {
  path: 'Fri kurva',
  loop: 'Fri kontur',
  flow: 'Slinga',
  scatter: 'Glitter',
  spiral: 'Spiral',
  radial: 'Ringar',
  field: 'Fält',
  flower: 'Blomma',
  leaf: 'Blad',
  star: 'Stjärna',
  cross: 'Kors',
  diamond: 'Diamant',
  heart: 'Hjärta',
  butterfly: 'Fjäril',
  circle: 'Cirkel',
  moon: 'Måne',
  polygon: 'Polygon',
  void: 'Tomrum',
};
export const marksIn = (text: string) =>
  nouns
    .filter(([, r]) => r.test(text))
    .sort((a, b) => text.search(a[1]) - text.search(b[1]))
    .map(([k]) => k);
export function wantsDrawing(text: string, local: boolean) {
  const t = text.trim().toLowerCase();
  if (
    /^(?:skapa|gör|rita) (?:en )?(?:strass)?text|(?:detta|det här|markerat|markerade) lager|% (?:färre|fler)|^gör (?:den |det |högra |vänstra )/.test(
      t
    )
  )
    return false;
  if (
    /^(?:skriv|hur |var |visa hur|öppna |lägg till text|(?:skapa|generera|rita) (?:en )?(?:ny )?(?:ai[- ]?)?bild)|ögon|pupill|öga(?:t)?\b|”|"/.test(
      t
    )
  )
    return false;
  if (
    /^(?:designa fritt|skapa fritt|rita fritt|skapa på plagget|överraska mig)|eget (?:mönster|motiv)|fri design/.test(
      t
    )
  )
    return true;
  if (petalRequest(t)) return true;
  if (!local) return false;
  if (
    /^(rita|skapa|designa|komponera) (?:en |ett )/.test(t) &&
    !/spegelpar|kopia|ny variant|cirkel med ringar/.test(t)
  )
    return true;
  return (
    /(?:rit[ao]|skapa|gör|designa|önskar|vill ha|lägg till|komponera|generera|smycka|dekorera|fyll)/.test(
      t
    ) &&
    (/mönster|sling|ranka|mandala|blomster|asymmetri|kollektion|längs|byxben|hela hoodien|plagget|unika? (motiv|designer)|glitterregn/.test(
      t
    ) ||
      (/^(skapa|designa|komponera|rita|generera|jag vill ha)/.test(t) &&
        t.length > 26 &&
        !/text|spegelpar|kopia|ny variant/.test(t)))
  );
}
function numberLimit(n: number, min: number, max: number, title: string) {
  if (!Number.isFinite(n) || n < min || n > max)
    throw Error(title + ' behöver vara mellan ' + min + ' och ' + max + '.');
  return n;
}
export function interpret(value: string, base: Settings = defaults): Settings {
  const t = value
    .trim()
    .toLowerCase()
    .replace(/(\d)[ \u00a0\u202f](?=\d{3}\b)/g, '$1');
  const s = { ...base };
  // "slinga på båda benen" ends in "inga" but does not negate the placement.
  if (
    /(?:^|[^\p{L}])(?:inga|utan|inte|ej|undvik) (?:stenar |strass )?(?:på |i )?(?:den |det )?(?:vänst|hög(?:er|ra)|båda)/u.test(
      t
    )
  )
    throw Error('Ange den sida du vill dekorera, till exempel ”bara höger ben”.');
  const choices: [RegExp, Target][] = [
    [/markering|inring|lasso|inom området/, 'lasso'],
    [/min (?:egen )?(?:skiss|linje)|jag (?:precis )?ritat|penseldrag/, 'sketch'],
    [/längs .{0,15}söm|följ .*söm|yttersöm/, 'seam'],
    [/på (?:båda |den |vänster |vänstra |högra |höger |varje )*(?:bak|fram)?fick|fickorna på/, 'pocket'],
    [/ärm/, 'sleeves'],
    [/halsring|krage/, 'neck'],
    [/nederkant|fåll/, 'hem'],
    [/all[ -]?over|heltäck|fulltäck|hela tyget|över hela/, 'all'],
    [/byxben|benen|benet|anklar/, 'legs'],
    [/bröst|rygg/, 'chest'],
  ];
  const target = choices.find(([r]) => r.test(t))?.[1];
  if (target) s.target = target;
  if (/fram.+bak|bak.+fram|båda sidor/.test(t)) s.side = 'both';
  else if (/framtill|framsida|framfick|bröst/.test(t)) s.side = 'front';
  else if (/baktill|baksida|bakfick|rygg/.test(t)) s.side = 'back';
  if (/asymmetr|olika på varje/.test(t)) s.asym = true;
  else if (/symmetr|spegl/.test(t)) s.asym = false;
  if (/båda|höger.+vänster|vänster.+höger/.test(t)) s.hand = 'both';
  else if (!s.asym) {
    if (/höger|högra/.test(t)) s.hand = 'right';
    if (/vänster|vänstra/.test(t)) s.hand = 'left';
  }
  const sizes = [...new Set([...t.matchAll(/\bss\s*(\d{1,2})\b/g)].map((m) => 'SS' + m[1]))];
  if (sizes.some((ss) => !Object.hasOwn(holes, ss)))
    throw Error('Okänd stenstorlek. Välj en storlek från listan.');
  if (sizes.length) s.sizes = sizes;
  else if (/blanda.*storlek|olika (?:stora|storlek)|storleksmix/.test(t)) s.sizes = ['SS6', 'SS10', 'SS16'];
  const limits = [
    ...t
      .replace(/\bss\s*\d{1,2}\b[- ]*/g, ' ')
      .replace(/\s+/g, ' ')
      .matchAll(
        /(?:max(?:imalt)?|högst|budget(?: på)?|bara|under|tak på|har|upp till)\s*(\d+)(?=\s*(?:(?:nya |extra )?stenar\b|totalt|hemma|i lager|inklusive|[.,;]|$))|\b(\d+)\s*(?:nya |extra )?stenar\b/g
      ),
  ];
  const budgets = [...new Set(limits.map((m) => Number(m[1] ?? m[2])))];
  if (budgets.length > 1) throw Error('Ange ett gemensamt maxantal stenar för förslaget.');
  if (budgets.length) {
    s.budget = numberLimit(budgets[0] - (/under\s*\d/.test(t) ? 1 : 0), 1, 12000, 'Antalet stenar');
    if (/\b(?:nya|extra|tillkommande)\s+(?:ss\s*\d+[- ]*)?stenar\b/.test(t)) s.total = false;
    else if (/totalt|hela projektet|inklusive|jag har|i lager|hemma/.test(t)) s.total = true;
  }
  const width = t.match(
    /(\d+(?:[,.]\d+)?)\s*(cm|mm)\s*(?:bred|i bredd)|(?:bredd|bred)\s*(?:på )?(\d+(?:[,.]\d+)?)\s*(cm|mm)/
  );
  if (width)
    s.width = numberLimit(
      Number((width[1] ?? width[3]).replace(',', '.')) * ((width[2] ?? width[4]) === 'cm' ? 10 : 1),
      12,
      1200,
      'Bredden i mm'
    );
  if (/ton[a-z]* (?:från mitten|radiellt)/.test(t)) s.fade = 'radial';
  else if (/glesare.*(?:ner|ned|ank)|täta?re.*upp/.test(t)) s.fade = 'down';
  else if (/uppåt|glesare.*(höft|upp)|täta?re.*(?:ner|ned|ank)|längst (?:ner|ned)|från anklar/.test(t))
    s.fade = 'up';
  else if (/nedåt|neråt|glesare.*(?:ner|ned)|täta?re.*upp/.test(t)) s.fade = 'down';
  else if (/utan toning|jämn täthet/.test(t)) s.fade = 'none';
  if (/glesare|luftig|färre stenar|sparsamt/.test(t) && !/(?:%|procent)\s*färre/.test(t) && s.fade === 'none')
    s.density = Math.max(0.35, s.density * 0.75);
  if (/täta?re|mer dramatisk|fler stenar|extra tät/.test(t)) s.density = Math.min(1.8, s.density * 1.25);
  if (/htv|vinyl/.test(t)) {
    s.material = /(?:utan|ingen|inget|inte|ta bort) (?:htv|vinyl)/.test(t)
      ? 'stone'
      : /bara (?:htv|vinyl)|endast (?:htv|vinyl)/.test(t)
        ? 'vinyl'
        : 'hybrid';
    s.foil = hues(t.match(/(?:\S+\s+)?(?:htv|vinyl)/)?.[0] ?? '')[0] ?? base.foil;
  }
  if (/undvik.*(?:söm|fick)|skydda.*(?:söm|fick)/.test(t)) s.protect = true;
  return s;
}
export function parametric(kind: Mark, index = 0): Part {
  const wide = ['flow', 'scatter', 'field', 'path'].includes(kind);
  const motif = index > 0 && !wide;
  return {
    kind,
    x: motif ? (index % 2 ? 31 : 69) : 50,
    y: 50,
    w: wide ? 87 : motif ? 35 : 77,
    h: wide ? 92 : motif ? 17 : 72,
    tilt: 0,
    count: motif ? 3 : 1,
    turns: kind === 'star' ? 5 : 3,
    ink: index % 3,
    fill: 'outline',
  };
}
export function manualDrawing(t: string, palette: string[]): Drawing {
  const kinds = marksIn(t.toLowerCase());
  if (!kinds.length && !/fri|överraska|skiss|söm|mönster|fyll|glittr/i.test(t))
    throw Error(
      'Jag känner inte igen formen utan språkmodellen. Prova ”en slinga med stjärnor” eller slå på lokal AI.'
    );
  return {
    title: 'Fri komposition',
    palette: palette.length ? palette : ['#ecf3ff', '#ed9bce', '#efc06c'],
    parts: (kinds.length ? kinds : (['flow', 'star'] as Mark[])).slice(0, 8).map(parametric),
  };
}
