import { sources } from '../alphabets/data';
import { shapes, swatches, holes, type Layer } from '../project';
import { markFamilyNames, takeLetterSettings, variantChange } from './letterCommands';

export type Destination =
  | 'alphabets'
  | 'parts'
  | 'registration'
  | 'sources'
  | 'curved'
  | 'repeat'
  | 'review'
  | 'lettering'
  | 'preview'
  | 'reference'
  | 'image'
  | 'text'
  | 'motif'
  | 'inspiration'
  | 'garment'
  | 'draw'
  | 'fabric'
  | 'projects';
export type Edit = {
  style?: string;
  color?: string;
  ss?: string;
  moveX?: number;
  moveY?: number;
  width?: number;
  scale?: number;
  rotation?: number;
  pair?: boolean;
  flip?: boolean;
  keep?: number;
  budget?: number;
  isolated?: boolean;
  remove?: boolean;
  detail?: number;
  decor?: 'none' | 'stars' | 'hearts' | 'sparkles';
  accent?: boolean;
  shape?: keyof typeof shapes;
  lettering?: string;
  replacement?: string;
  alphabet?: string;
  variant?: ReturnType<typeof variantChange>;
  letterSpacing?: number;
  letterShift?: number;
  letterMove?: { index: number; delta: number };
  bend?: number;
  pockets?: 'current' | 'back' | 'front';
  pocketAnchor?: 'pL' | 'pR';
  seed?: boolean;
  extra?: number;
  material?: Layer['material'];
  border?: boolean;
};
export class WidthChoice extends Error {
  constructor(
    message: string,
    readonly minimum: number,
  ) {
    super(message);
  }
}
export type Command =
  | { kind: 'open'; tool: Destination; prompt?: string }
  | { kind: 'distance'; direction?: 'upp' | 'ner' | 'vänster' | 'höger' }
  | { kind: 'swatch'; prompt?: string }
  | { kind: 'edit'; edit: Edit }
  | { kind: 'compare'; sizes: string[] }
  | { kind: 'help' | 'unknown' | 'variants' | 'region' | 'undo' | 'cancel' | 'quality' };

const palette: [RegExp, string][] = [
  [/kristall|silver|\bvit[at]?\b/, swatches[0]],
  [/hallon|raspberry/, '#d51b59'],
  [/rosa|pink/, swatches[1]],
  [/röd|rubin/, swatches[2]],
  [/lila|violett/, swatches[3]],
  [/blå|safir/, swatches[4]],
  [/turkos|mint/, swatches[5]],
  [/guld|gyll|gold/, swatches[6]],
  [/svart|black/, swatches[7]],
  [/grön/, '#30b67c'],
  [/orange/, '#ff8632'],
];
// Match whole family names longest-first so a registered compound label
// never selects a shorter label embedded in it. Check every qualifier.
const familyNames = [...new Set(sources.map((f) => f.label.toLowerCase()))]
  .sort((a, b) => b.length - a.length)
  .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const familyPattern = new RegExp('(^|[\\s,])(' + familyNames.join('|') + ')(?![\\p{L}\\d-])', 'gu');
// In a font request a colour is a whole qualifier. "GoldScript" and
// "Black Ops One" cannot fall through to a colour on the default font.
const shadeWord =
  /^(?:kristall|silver|vit[at]?|hallon|raspberry|rosa|pink|röd[at]?|rubin|lila|violett|blå[at]?|safir|turkos|mint|guld|gyllene|gold|svart[at]?|black|grön[at]?|orange)(?:färg(?:ad[et]?)?)?$/u;
const familyFollowing =
  /^(?:i|med|på|och|för|till|vid|av|utan|max(?:imalt)?|högst|budget|tak|ss\d*|mm|cm|bred|bredd(?:en)?|stenar|kontur|spegelpar|strass|vänster|höger|båda|stenstorlek|storlek|stort|litet|centrera|centrerat|bak|fram)$/u;
function namedAlphabet(suffix: string) {
  const selected = new Set<string>();
  const attributes = markFamilyNames(suffix, selected)
    .replace(/\bi stället\b|\bistället\b/gu, ' ')
    .replace(/(?:eget|egna|mitt|mitt egna|mitt eget) (?:alfabet|strasstypsnitt|typsnitt)/gu, () => {
      selected.add('own');
      return '§';
    })
    .replace(familyPattern, (_, lead: string, label: string) => {
      for (const f of sources) if (f.label.toLowerCase() === label) selected.add(f.id);
      return lead + '§';
    })
    .replace(/(?:strasstypsnitt|typsnitt|alfabet|font)(?:et|en)?\s+§/gu, '§');
  if (selected.size > 1 || (selected.size && /\beller\b/.test(attributes))) {
    throw Error('Vilket alfabet vill du använda? Ange ett namn eller välj källa i Text → Strasstypsnitt.');
  }
  const unknown = () => {
    throw Error(
      'Jag hittar inte det alfabetet. Välj en familj i Text → Strasstypsnitt eller skriv t.ex. ”med Svala”.',
    );
  };
  if (/typsnitt|font|alfabet/u.test(attributes)) unknown();
  // A numeric suffix could be a different edition. Only consume a measurement
  // when the unit is explicit. SS values are handled separately below.
  if (/§\s+(?!\d+(?:[,.]\d+)?\s*(?:(?:mm|cm|grader|stenar)\b|°|%))\d/u.test(attributes)) unknown();
  for (const [, after] of attributes.matchAll(/§\s+([\p{L}\d-]+)/gu)) {
    if (!/^\d/.test(after) && !familyFollowing.test(after) && !shadeWord.test(after)) unknown();
  }
  let customShade = false;
  for (const [, prefix, token] of attributes.matchAll(/(?:^|[\s,])(med|i)\s+([\p{L}-]+)/gu)) {
    if (
      /^(?:ss|kontur|bredd(?:en)?|stenar|storlek|strass|vinyl|stenstorlek|en|ett|spegelpar|tät)$/u.test(token)
    )
      continue;
    if (shadeWord.test(token)) continue;
    if (/färg|nyans/u.test(token) || (prefix === 'i' && selected.size)) customShade = true;
    else unknown();
  }
  for (const [, colour, after] of attributes.matchAll(/(?:^|[\s,])(?:med|i)\s+([\p{L}-]+)\s+([\p{L}-]+)/gu)) {
    if (shadeWord.test(colour) && after !== 'färg' && !familyFollowing.test(after) && !shadeWord.test(after)) unknown();
  }
  return { id: [...selected][0], attributes, customShade };
}
const patterns: [RegExp, string][] = [
  [/spiral/, 'spiral'],
  [/radi(?:al|ell).*ton|ton.*radie|tona radiellt|ton.*centrum|ton.*mitten/, 'fadeRadial'],
  [/koncentrisk|ring(ar|form)|radial|radiell/, 'rings'],
  [/luckor|luckfyllning|mellanrum.*små/, 'infill'],
  [/dubbel.*(kontur|rad)/, 'double'],
  [/kontur|ytterkant/, 'contour'],
  [/följ.*form|organisk/, 'flow'],
  [/tät|hexagon|fylld|fyll hela/, 'hex'],
  [/strössel|sprid ut/, 'scatter'],
  [/tona.*upp/, 'fadeUp'],
  [/tona|avtoning|toning/, 'fadeDown'],
  [/rutnät/, 'grid'],
  [/diagonal/, 'diagonal'],
  [/blanda.*storlek/, 'pave'],
];
const shapeNames: [RegExp, keyof typeof shapes][] = [
  [/hjärta/, 'heart'],
  [/stjärna/, 'star'],
  [/cirkel|rundel/, 'round'],
  [/blomma/, 'flower'],
  [/diamant/, 'diamond'],
  [/blixt/, 'bolt'],
  [/kvadrat/, 'square'],
  [/måne/, 'moon'],
  [/glitter/, 'spark'],
];
const num = (s: string) => Number(s.replace(',', '.'));
const mm = (value: string, unit: string) => Number((num(value) * (unit === 'cm' ? 10 : 1)).toFixed(3));
export function parseCommand(raw: string): Command {
  const source = raw.trim().normalize('NFC');
  const quoted = /"([^"]+)"|[“”]([^”]+)”|«([^»]+)»|'(.+?)'(?=\s|$)/gu;
  const t = source
    .replace(quoted, '""')
    .toLowerCase()
    .replace(/[?!]+$/, '');
  if (!t || /^(hjälp|tips|visa tips|vad kan du.*|hur fungerar.*)$/.test(t)) return { kind: 'help' };
  if (/^(ångra|undo)( senaste)?$/.test(t)) return { kind: 'undo' };
  const workshop = t.replace(/^(?:öppna|visa|hitta|var finns|var hittar jag) (?:mina )?/, '');
  if (
    /^(?:strasstypsnitt(?:en)?|rhinestone[- ]?(?:typsnitt(?:en)?|fonts?)|stencils?|schabloner(?:na)?|klippark|strassalfabet(?:en)?|formbar text)$/.test(
      workshop,
    )
  )
    return { kind: 'open', tool: 'alphabets' };
  if (/^(?:plaggdelar|passpunkter|ärmbåge|nacketikett)$/.test(workshop))
    return { kind: 'open', tool: 'parts' };
  if (/^(?:passning|strass och vinyl|htv-passning)$/.test(workshop))
    return { kind: 'open', tool: 'registration' };
  if (/^(?:pinterest|tekniker|teknikbibliotek(?:et)?)$/.test(workshop))
    return { kind: 'open', tool: 'sources' };
  if (/^(?:välvda ytor|pärlmönster|spegelbitar|hattbrätte|häl)$/.test(workshop))
    return { kind: 'open', tool: 'curved' };
  if (/^(?:mönsterdel(?:ar)?|upprepning|stenrad|schackmönster)$/.test(workshop))
    return { kind: 'open', tool: 'repeat' };
  if (/^(avbryt|släng förslag(et)?|börja om)$/.test(t)) return { kind: 'cancel' };
  if (/^(markera område|lasso|ringa in.*)$/.test(t)) return { kind: 'region' };
  const sizes = Array.from(new Set(Array.from(t.matchAll(/\bss\s*(\d+)/g), (m) => 'SS' + m[1])));
  if (sizes.some((key) => !Object.hasOwn(holes, key)))
    throw Error('Välj ' + Object.keys(holes).join(', ') + '.');
  if (/jämför.*(?:ss|stenstorlek)/.test(t) || sizes.length > 1)
    return {
      kind: 'compare',
      sizes: sizes.length > 1 ? sizes : Array.from(new Set([...sizes, 'SS6', 'SS10'])).slice(0, 2),
    };
  if (/varianter|versioner|alternativ/.test(t)) return { kind: 'variants' };
  if (/kontrollera (motivet|placering)|kvalitet|ligger.*tätt|får.*plats|hur många stenar/.test(t)
    && !/^bokstäverna ligger för tätt\.?$/.test(t))
    return { kind: 'quality' };
  if (/produktion|kostar|kostnad|materialåtgång|export|skärfil|skära ut|provskär/.test(t))
    return { kind: 'open', tool: 'review' };
  if (/förhandsvisa|3d|visa plagget/.test(t)) return { kind: 'open', tool: 'preview' };
  if (/inspiration|bildbibliotek|sparade bilder/.test(t)) return { kind: 'open', tool: 'inspiration' };
  if (/egen bild|eget foto|ladda upp|prickmönster|bild till strass|strass.*(foto|bild)|referensbild/.test(t))
    return { kind: 'open', tool: 'reference' };
  if (/all[- ]?over|hela plagget/.test(t)) return { kind: 'open', tool: 'fabric' };
  if (/^(byt plagg|garderob.*|välj plagg|placeringar)$/.test(t)) return { kind: 'open', tool: 'garment' };
  if (/^(projekt|mina projekt)$/.test(t)) return { kind: 'open', tool: 'projects' };
  if (/^(rita själv|pensel|frihand)$/.test(t)) return { kind: 'open', tool: 'draw' };
  if (/^(öppna strasstext|text|skriv text)$/.test(t)) return { kind: 'open', tool: 'text' };
  if (/^(skapa en ny ai-bild|ai-bild|ny bild)$/.test(t)) return { kind: 'open', tool: 'image' };
  const image = source.match(
    /^(?:(?:generera|skapa|rita)\s+(?:en\s+)?(?:ny\s+)?(?:ai[- ]?)?bild(?:\s+(?:av|med|på))?|ai[- ]?bild|generera)\s*[: ]\s*(.+)$/i,
  );
  if (image) return { kind: 'open', tool: 'image', prompt: image[1] };
  const e: Edit = {};
  const variant = variantChange(t);
  if (variant) return { kind: 'edit', edit: { variant } };
  const replace = source.match(/^(?:ändra|byt)\s+(?:den markerade |det markerade )?(?:text(?:en)?|ordet|namnet)\s+till\s+/iu);
  const prefix = replace ?? source.match(/^(?:skriv|lägg till (?:texten|text)|skapa text(?:en)?)\s+(?:texten\s+)?/i);
  const match = prefix && quoted.exec(source.slice(prefix[0].length));
  const lettering = match?.index === 0 ? match : null;
  if (replace && lettering) e.replacement = lettering.slice(1).find(Boolean);
  else if (lettering) e.lettering = lettering.slice(1).find(Boolean);
  else if (replace && !palette.some(([rx]) => rx.test(t))) {
    const value = source.slice(replace[0].length);
    if (!/^[\p{L}\d]+$/u.test(value)) throw Error('Sätt citattecken runt den nya texten. Prova Byt texten till ”Max”.');
    e.replacement = value;
  }
  else if (/^(skriv|lägg till text|skapa text)/.test(t)) {
    const value = source.replace(/^(?:skriv|lägg till text(?:en)?|skapa text(?:en)?)\s*/i, '').trim();
    const named = value.match(/^([^"“”«»]+?)\s+((?:med|i|typsnittet|fonten|alfabetet)\s+.+)$/iu);
    if (named && namedAlphabet(takeLetterSettings(' ' + named[2].toLowerCase(), {})).id)
      return parseCommand('Skriv ”' + named[1] + '” ' + named[2]);
    return { kind: 'open', tool: 'text', prompt: value };
  }
  let s = lettering ? source.slice(prefix![0].length + lettering[0].length).toLowerCase() : e.replacement ? '' : t;
  if (/(?:^|\s)(?:inte|aldrig|utom|lås|behåll)(?:\s|$)/.test(s)) return { kind: 'unknown' };
  s = takeLetterSettings(s, e);
  const changeFamily = /^(?:byt|ändra|välj|använd|sätt)\s+(?:(?:strasstypsnitt|typsnitt|alfabet|font)(?:et|en)?\s+)?(?:till\s+)?(?=queen\b|(?:simple[ -]sport|sport[ -]narrow)\b)/u;
  if (lettering || changeFamily.test(s)) {
    if (!lettering) s = s.replace(changeFamily, ' ');
    const { id, attributes, customShade } = namedAlphabet(s);
    if (e.replacement && id && id !== 'queen' && !id.startsWith('sport-'))
      throw Error('Ändra texten först. Välj sedan alfabet i Text → Strasstypsnitt.');
    if (id) e.alphabet = id;
    s = attributes;
    if (customShade && !/#[0-9a-f]{6}(?![0-9a-f])/.test(s) && !palette.some(([r]) => r.test(s)))
      return { kind: 'swatch', prompt: source };
  }
  if (
    !lettering &&
    /^(lägg till|skapa|rita|gör en |gör ett |ny |nytt )/.test(s) &&
    (!/spegelpar|dekor|ny variant|strasskant|strasskontur/.test(s) || shapeNames.some(([r]) => r.test(s)))
  ) {
    const requested = shapeNames.filter(([r]) => r.test(s));
    if (
      (requested.length > 1 && !/dekor/.test(s)) ||
      s.split(/\s+och\s+|,\s+(?=en |ett )/).filter((part) => requested.some(([r]) => r.test(part))).length > 1
    )
      throw Error(
        'Välj en form per steg. Prova ”Lägg till en stjärna i guld, sedan lägg till en cirkel i lila”.',
      );
    const shape = requested[0]?.[1];
    if (!shape)
      return {
        kind: 'open',
        tool: /fjäril|rosett|drake|dödskalle|planet|flamma/.test(s) ? 'motif' : 'image',
        prompt: source,
      };
    e.shape = shape;
  }
  if (/^ta bort (?:de )?(markerade stenar(?:na)?|markeringen|stenarna i området)$/.test(s)) e.remove = true;
  if (/rensa.*(ensamma|enstaka|strö)|ta bort.*(isolerade|ensamma)/.test(s)) e.isolated = true;
  if (/utan dekor|ta bort (?:alla )?(?:dekor|stjärnor|hjärtan)/.test(s)) e.decor = 'none';
  else if (/dekor|byt.* mot/.test(s)) {
    const target = s.split(' mot ').at(-1)!;
    if (/hjärt/.test(target)) e.decor = 'hearts';
    else if (/glitter/.test(target)) e.decor = 'sparkles';
    else if (/stjärn/.test(target)) e.decor = 'stars';
  }
  if (/ta bort|radera/.test(s) && !e.remove && !e.isolated && !e.decor) return { kind: 'unknown' };
  // Read the target before interpreting "100 mm höger" as a move.
  const pocket = s.match(/(båda|höger|vänster|högra|vänstra)\s+(bak|fram)?fick(?:a|an|or|orna)(?!\p{L})/u);
  if (pocket && (e.shape || e.lettering || /placera|spegelpar|flytta|lägg/.test(s))) {
    e.pockets = pocket[2] === 'bak' ? 'back' : pocket[2] === 'fram' ? 'front' : 'current';
    e.pair = pocket[1] === 'båda';
    if (!e.pair) e.pocketAnchor = pocket[1].startsWith('h') ? 'pR' : 'pL';
    s = s.replace(pocket[0], ' ');
  }
  if (/-\d+(?:[,.]\d+)?\s*(cm|mm)/.test(s)) throw Error('Använd positiva avstånd och skriv riktningen.');
  s = s.replace(
    /(\d+(?:[,.]\d+)?)\s*(cm|mm)\s*(?:åt\s+|till\s+)?(höger|vänster|uppåt|nedåt|upp|ner|ned)(?!\p{L})/gu,
    (_, v, u, d) => {
      const value = mm(v, u);
      if (d === 'höger' || d === 'vänster') e.moveX = (e.moveX ?? 0) + (d === 'höger' ? value : -value);
      else e.moveY = (e.moveY ?? 0) + (d.startsWith('upp') ? -value : value);
      return ' ';
    },
  );
  s = s.replace(/(höger|vänster|uppåt|nedåt|upp|ner|ned)\s+(\d+(?:[,.]\d+)?)\s*(cm|mm)\b/g, (_, d, v, u) => {
    const value = mm(v, u);
    if (d === 'höger' || d === 'vänster') e.moveX = (e.moveX ?? 0) + (d === 'höger' ? value : -value);
    else e.moveY = (e.moveY ?? 0) + (d.startsWith('upp') ? -value : value);
    return ' ';
  });
  if (
    e.moveX === undefined &&
    e.moveY === undefined &&
    !/\d/.test(s) &&
    !e.pockets &&
    /(?:flytta|förskjut|lyft|höj|sänk|lite|liten bit)/u.test(s)
  ) {
    const dir = s.match(/(?:^|\s)(upp|uppåt|ner|ned|neråt|nedåt|höger|vänster)(?!\p{L})/u)?.[1];
    if (dir || /lyft|sänk|höj/u.test(s)) {
      const direction =
        dir === 'höger' || dir === 'vänster' ? dir : dir?.startsWith('n') || /sänk/u.test(s) ? 'ner' : 'upp';
      return { kind: 'distance', direction };
    }
    if (/en liten bit|flytta lite|förskjut lite/u.test(s)) return { kind: 'distance' };
  }
  if (/flytta|förskjut/.test(s) && e.moveX === undefined && e.moveY === undefined && !e.pockets)
    throw Error('Skriv till exempel ”Flytta 5 mm upp och 1 cm höger”.');
  // Consume only the measurement next to the spacing instruction. A width
  // elsewhere in the same sentence must never become the requested spacing.
  function spacing(_match: string, value: string, unit: string) {
    if (e.extra !== undefined) throw Error('Ange ett enda stenavstånd per förslag.');
    e.extra = mm(value, unit);
    return ' ';
  }
  s = s.replace(
    /(?:stenavstånd(?:et)?|extra avstånd|mellanrum(?:met)?)\s*(?:(?:till|på|är|med|:)\s*)?(\d+(?:[,.]\d+)?)\s*(cm|mm)\b/g,
    spacing,
  );
  s = s.replace(
    /(\d+(?:[,.]\d+)?)\s*(cm|mm)\s+(?:i\s+)?(?:extra\s+)?(?:stenavstånd|avstånd|mellanrum)(?!\p{L})/gu,
    spacing,
  );
  const widths = Array.from(s.matchAll(/(\d+(?:[,.]\d+)?)\s*(mm|cm)\b/g));
  if (widths.length > 1 || (widths.length && /stenavstånd|extra avstånd|mellanrum/.test(s)))
    throw Error('Ange en bredd och ett tydligt stenavstånd, till exempel ”60 mm bred med 2 mm mellanrum”.');
  if (widths.length) {
    if (/höjd|hög\b/.test(s)) throw Error('Ange bredden i mm. Höjden följer proportionerna.');
    e.width = mm(widths[0][1], widths[0][2]);
  }
  if (
    [/\d\s*(?:%|procent)/g, /\d\s*(?:°|grader)/g, /(?:max(?:imalt)?|högst|budget|tak)\s*\d/g].some(
      (pattern) => (s.match(pattern)?.length ?? 0) > 1,
    )
  )
    throw Error(
      'Flera mått av samma typ. Dela upp ändringarna med ”sedan” så kan jag prova varje steg i ordning.',
    );
  const percent = s.match(/(-?\d+(?:[,.]\d+)?)\s*(?:%|procent)/);
  const amount = percent ? num(percent[1]) : undefined;
  const thin =
    /färre|glesare|luftigare|glesa ut|mer luft|mindre tätt|mindre tät|för tätt|för tät|minska.*antal/.test(s);
  if (thin) e.keep = 1 - (amount ?? 20) / 100;
  else if (/större|förstora|öka bredd/.test(s)) e.scale = 1 + (amount ?? 15) / 100;
  else if (/mindre|förminska|krymp|minska bredd/.test(s)) e.scale = 1 - (amount ?? 15) / 100;
  if (amount !== undefined && (amount <= 0 || (!e.keep && !e.scale)))
    throw Error('Skriv exempelvis ”20 % färre stenar” eller ”10 % större”.');
  const cap = s.match(/(?:max(?:imalt)?|högst|budget|tak)\s*(\d[\d ]*)/);
  if (cap) e.budget = Number(cap[1].replaceAll(' ', ''));
  const rotation = s.replaceAll('−', '-').match(/(-?\d+(?:[,.]\d+)?)\s*(?:°|grader)/);
  if (rotation) e.rotation = num(rotation[1]) * (/moturs/.test(s) ? -1 : 1);
  const stone = s.match(/\bss\s*(\d+)/);
  if (stone) {
    e.ss = 'SS' + stone[1];
    if (!Object.hasOwn(holes, e.ss))
      throw Error('Välj en av storlekarna ' + Object.keys(holes).join(', ') + '.');
  }
  if (!e.pockets && /spegelpar|spegla.*andra sidan/.test(s))
    e.pair = !/utan spegelpar|stäng av spegelpar/.test(s);
  else if (/spegelvänd|spegla/.test(s)) e.flip = true;
  const color = s.match(/#[0-9a-f]{6}(?![0-9a-f])/)?.[0] ?? palette.find(([rx]) => rx.test(s))?.[1];
  if (color) {
    e.color = color;
    if (/accent|dekor/.test(s)) e.accent = true;
  }
  if (!color && /färg|nyans/.test(s))
    return e.shape || lettering || e.alphabet ? { kind: 'swatch', prompt: source } : { kind: 'swatch' };
  const style = patterns.find(([rx]) => rx.test(s))?.[1];
  if (style && !(thin && style === 'hex')) e.style = style;
  if (/mer detaljer|fler detaljer|detaljrik/.test(s)) e.detail = 3;
  if (/förenkla|minimalistisk/.test(s)) e.detail = 1;
  if (/ny variant|slumpa om/.test(s)) e.seed = true;
  if (/strasskant|strasskontur|stenar runt.*vinyl|kontur runt.*vinyl/.test(s))
    return { kind: 'edit', edit: { border: true, ss: e.ss, color: e.color } };
  if (/vinyl|htv/.test(s)) e.material = 'vinyl';
  if (/till strass|till stenar/.test(s)) e.material = 'stone';
  return Object.keys(e).length ? { kind: 'edit', edit: e } : { kind: 'unknown' };
}
