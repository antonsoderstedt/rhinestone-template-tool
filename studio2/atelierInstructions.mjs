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

// A sign or a person's name is data for the editable typesetter, not something
// a diffusion model should try to spell. Match against the original casing.
export function typeRequest(source) {
  const prompt = source.trim().normalize('NFC');
  if (/\b(?:utan|ingen|no|without)\s+(?:någon\s+)?(?:text|letters|bokstäver)\b/i.test(prompt)) return null;

  const cue =
    /\b(?:text(?:en)?|skriv|ordet|namnet|det står|write|saying|word|reads)\b\s*(?:(?:där|som|med)\s+(?:det\s+)?(?:står|säger|texten|ordet)\s+)?(?:saying|reading|som lyder|ska vara)?\s*[:=]?\s*/i.exec(
      prompt
    );
  const rest = cue ? prompt.slice(cue.index + cue[0].length) : prompt;
  // Only paired delimiters at the start of the phrase count. A medial
  // apostrophe is part of the user's spelling, even inside single quotes.
  const quoted = /^(?:"([^"]+)"|[“”]([^”]+)”|«([^»]+)»|»([^«]+)«|[‘’'](.+)[’'](?=$|[\s.,;!?]))/u.exec(rest);
  if (!cue && !(quoted && quoted[0] === prompt)) return null;
  const text = (
    quoted?.slice(1).find(Boolean) ??
    rest
      .split(/[,;\n]|\s+(?:i|in|med|with|som|på|under|ovanför|över|nedanför|below|above|font|typsnitt|max|högst|ss\s*-?\d+|\d+\s*(?:mm|cm))\b/i)[0]
      .replace(/[.]$/, '')
  ).trim();
  if (!text) return null;
  const context = quoted
    ? prompt.slice(0, cue?.index ?? 0) + ' ' + rest.slice(quoted[0].length)
    : prompt.slice(0, cue.index) + ' ' + rest.slice(text.length);
  const lower = context.toLowerCase();
  const size = lower.match(/\bss\s*-?\s*(\d+)\b/);
  const hue = lower
    .match(/[\p{L}]+/gu)
    ?.map((word) => match(accents, word))
    .find(Boolean);
  const width = lower.match(/\b(\d+(?:[.,]\d+)?)\s*(mm|cm)\b/);
  const budget = lower.match(/\b(\d+(?:[ \u00a0\u202f]\d{3})?)\s*(?:stenar|stones|ss\s*-?\d+)\b/);
  const prefix = prompt.slice(0, cue?.index ?? 0).match(/^(.+?)\s+(?:med|with|och|and)\s*$/i);
  const main = prefix ? prefix[1].toLowerCase().split(/\b(?:med|with|utan|without)\b/)[0] : lower;
  const subject = (main.match(/[\p{L}]+/gu) ?? []).map(word => match(subjects, word)).find(Boolean);
  return {
    text,
    subject,
    illustration: !subject && prefix ? prefix[1].trim() : '',
    position: /(?:^|\s)(?:över|ovanför|above)(?=$|[\s,;.])/iu.test(lower) ? 'above' : 'below',
    context,
    bold: /\b(?:bold|fet(?:a|t|stil)?|tjock(?:a|t)?)\b/i.test(context),
    ss: size ? 'SS' + size[1] : undefined,
    width: width
      ? Number((Number(width[1].replace(',', '.')) * (width[2] === 'cm' ? 10 : 1)).toFixed(6))
      : undefined,
    budget: budget ? Number(budget[1].replace(/\s/g, '')) : undefined,
    hue,
  };
}

// Keep arbitrary subjects away from the closed vocabulary of the motif
// planner. Edits can omit the subject (e.g. "ta bort stjärnorna").
export function ideaMode(prompt, current) {
  if (typeRequest(prompt)) return 'text';
  const lower = prompt.trim().toLowerCase();
  const base = lower.split(/\b(?:med|with|utan|without)\b/)[0];
  const words = base.match(/[\p{L}\d]+/gu) || [];
  const edit =
    /^(?:gör den|gör det|ändra|ta bort|lägg till|byt|ersätt|mer|mindre|utan|med|färre|fler|minska|öka|sänk|höj|behåll|bredd|max|högst|ss\b|[+-]?\d+(?:[.,]\d+)?\s*(?:(?:cm|mm|stenar|stones)\b|%)|[+-]\d)/i.test(
      lower
    ) || /^(?:(?:gör|make|runda|spetsiga|asymmetriska|flammande|nya|ny|ett|en)\s+)?(?:vingar(?:na)?|wings|spegelpar|dekor(?:ation)?|variation(?:er)?|variant(?:er)?)\b/i.test(lower);
  if (
    !edit &&
    !words.some((w) => match(subjects, w) || Object.hasOwn(signs, w) || Object.values(signs).includes(w))
  )
    return 'image';
  try {
    requestedInstructions(prompt, current);
  } catch (error) {
    if (error.message === conflictDecor || error.message === conflictPair) return 'image';
  }
  return 'form';
}

export function requestedInstructions(prompt, current, imageOnly = false) {
  // A picture is always one frame. It can contain any number of subjects
  // and decorations. Keep a known subject for saved collection metadata only.
  if (imageOnly) {
    const words = prompt.toLowerCase().match(/[\p{L}]+/gu) || [];
    const kind = words.map((w) => match(subjects, w)).find(Boolean);
    return { ...(kind && { kind }), pair: false, ...dimensions(prompt, { ...current, pair: false }, true) };
  }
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
  if (/\b(?:utan stil|ingen stil|no style|without style)\b/.test(request)) fixed.style = 'none';
  else if (style) fixed.style = style;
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
  const layout = { ...current, ...fixed };
  return { ...fixed, ...dimensions(prompt, layout) };
}
