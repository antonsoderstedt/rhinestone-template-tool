import { AtelierInputError, dimensions } from './atelierDimensions.mjs';

// The browser and the local text planner must agree even if the model overlooks
// a short instruction. Match whole words so "stjärntecken" is never a star.
const subjects = {
  butterfly: /^(?:fjäril(?:en|ar|arna)?|butterfl(?:y|ies))$/,
  heart: /^(?:hjärta(?:t|n|na)?|hearts?)$/,
  bow: /^(?:rosett(?:en|er|erna)?|bows?)$/,
  flame: /^(?:(?:flamm|låg)(?:a|an|or|orna)|flames?)$/,
  star: /^(?:stjärn(?:a|an|or|orna)|stars?)$/,
  flower: /^(?:blomm(?:a|an|or|orna)|flowers?|dais(?:y|ies))$/,
  orbit: /^(?:planet(?:en|er|erna)?|omloppsban(?:a|or)|orbits?|planets|saturnus|saturn)$/,
  skull: /^(?:död?skall(?:e|en|ar|arna)|skulls?)$/,
  grid: /^(?:rutnät(?:et|en)?|rutmönster|grids?)$/,
  dragon: /^(?:drak(?:e|en|ar|arna)|dragons?)$/,
  zodiac: /^(?:stjärntecken(?:et)?|zodiac)$/,
  pocket: /^(?:fick(?:a|an|or|orna|(?:kant|bård)(?:en|er|erna)?)|pockets?)$/,
};
const accents = {
  pink: /rosa|pink/,
  red: /röd|rubin|^red$/,
  blue: /blå|safir|blue/,
  silver: /silver|kristall/,
  gold: /guld|gold/,
  black: /svart|black/,
};
const styles = {
  tribal: /tribal/,
  y2k: /y2k/,
  minimal: /minimal/,
  coquette: /coquette/,
  gothic: /gotisk|gothic/,
};
const signs = {
  väduren: 'aries',
  oxen: 'taurus',
  tvillingarna: 'gemini',
  kräftan: 'cancer',
  lejonet: 'leo',
  jungfrun: 'virgo',
  vågen: 'libra',
  skorpionen: 'scorpio',
  skytten: 'sagittarius',
  stenbocken: 'capricorn',
  vattumannen: 'aquarius',
  fiskarna: 'pisces',
};

function match(table, word) {
  return Object.keys(table).find((key) => table[key].test(word));
}

const conflictPair = 'Välj ett enkelt motiv eller ett spegelpar. Ange bara ett antal i beskrivningen.';
const conflictDecor = 'Välj en dekoration i taget eller skriv ”utan dekoration”.';

export function requestedInstructions(prompt, current, imageOnly = false) {
  const request = prompt
    .toLowerCase()
    // Replacing a decoration does not replace the base motif.
    .replace(
      /\b(?:byt|ersätt)\b[^,;.!?]*?\b(?:glitter|glittret|dekoren|dekorationen|dekorationerna)\s+(?:mot|med|till)\s+/,
      'lägg till '
    )
    .replace(/\bbyt\b[^,;.!?]*?\b(?:till|mot)\s+/, '')
    .replace(/\bersätt\b[^,;.!?]*?\b(?:med|mot)\s+/, '')
    .split(/\b(?:replace with|instead use)\b/)
    .at(-1);
  const fixed = {};
  const removed = new Set();
  let added, count, sign, hue, style;
  let detail = false;
  let negative = false;
  const setPair = (pair) => {
    if (fixed.pair !== undefined && fixed.pair !== pair) throw new AtelierInputError(conflictPair);
    fixed.pair = pair;
  };
  const words = request.match(/[\p{L}\d]+|[,;.!?]/gu) || [];
  for (const [i, word] of words.entries()) {
    if (/^[,;.!?]$|^(?:men|but|samt)$/.test(word)) {
      negative = detail = false;
      count = undefined;
      continue;
    }
    if (/^(?:utan|inga|inget|ingen|inte|bort|slopa|skippa|avlägsna|without|remove|no)$/.test(word)) {
      negative = detail = true;
      count = undefined;
      continue;
    }
    if (/^(?:med|plus|with|add)$/.test(word) || (word === 'till' && words[i - 1] === 'lägg')) {
      detail = true;
      negative = false;
      count = undefined;
      continue;
    }
    if (/^(?:en|ett|1|one|två|2|two)$/.test(word)) {
      if (words[i + 1] === 'par' || words[i + 1] === 'spegelpar') continue;
      const pair = /^(?:två|2|two)$/.test(word);
      if (count !== undefined && count !== pair && words[i - 1] === 'eller')
        throw new AtelierInputError(conflictPair);
      count = pair;
      continue;
    }
    if (/^(?:par|spegelpar|pair)$/.test(word)) {
      setPair(!negative);
      count = undefined;
      continue;
    }
    if (/^(?:rad|kolumn|row|column|gånger|times|stenar|färg|ving|mm|cm)/.test(word)) count = undefined;
    if (!negative) {
      hue ??= match(accents, word);
      style ??= match(styles, word);
      if (Object.hasOwn(signs, word)) sign = signs[word];
      else if (Object.values(signs).includes(word)) sign = word;
    }
    const kind = match(subjects, word);
    const accent = kind === 'star' ? 'stars' : kind === 'heart' ? 'hearts' : undefined;
    const decor = /^(?:glitter|glittret|sparkles?)$/.test(word)
      ? 'sparkles'
      : /^(?:dekor|dekoration|dekorationer|decoration|decorations)$/.test(word)
        ? 'all'
        : accent;
    // A count on a decoration ("en fjäril med två stjärnor") never counts motifs.
    if (decor && (detail || !accent || (fixed.kind && count === undefined))) {
      if (negative) removed.add(decor);
      else if (decor !== 'all') {
        if (added && added !== decor) throw new AtelierInputError(conflictDecor);
        added = decor;
      }
      count = undefined;
      continue;
    }
    if (!kind && !/^(?:motiv|motivet|motifs?|designs?)$/.test(word)) continue;
    if (!negative) {
      if (kind) fixed.kind ??= kind;
      if (count !== undefined) setPair(count);
    }
    count = undefined;
  }
  if (added && (removed.has(added) || removed.has('all'))) throw new AtelierInputError(conflictDecor);
  if (added || removed.size) {
    fixed.decoration = added || 'none';
    fixed.kind ??= current.kind;
    if (removed.size) hue ??= current.hue;
  }
  if (hue) fixed.hue = hue;
  if (style) fixed.style = style;
  if (sign && (fixed.kind === 'zodiac' || !fixed.kind)) {
    fixed.kind = 'zodiac';
    fixed.sign = sign;
  }
  if ((fixed.kind || current.kind) === 'butterfly') {
    if (/asymmetr/.test(request)) fixed.wing = 'asymmetric';
    else if (/spetsig|pointed|sharp/.test(request)) fixed.wing = 'sharp';
    else if (/runda|round/.test(request)) fixed.wing = 'round';
    else if (/eldving|flamving|flammande|fiery wings/.test(request)) fixed.wing = 'fire';
  }
  const copies = request.match(
    /\b(två|tre|fyra|fem|two|three|four|five|[2-5])\s+(?:rad|kolumn|row|column|gånger|times)/
  );
  if (copies) {
    const numbers = ['två', 'tre', 'fyra', 'fem', 'two', 'three', 'four', 'five'];
    fixed.repeat = Number(copies[1]) || (numbers.indexOf(copies[1]) % 4) + 2;
  }
  // Two subjects in a picture still occupy one imported frame. Only
  // procedural pairs need enough space for two independent constructions.
  const layout = { ...current, ...fixed };
  if (imageOnly) layout.pair = false;
  return { ...fixed, ...dimensions(prompt, layout) };
}
