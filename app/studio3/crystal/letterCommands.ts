import type { FamilyId } from '../alphabets/families';
import type { Edit } from './commands';

// Match the family and its variant separately. SS10, spacing and colour may
// appear between them, and the ordinary fill rules also use "kontur".
const sport = /(^|[\s,])(?:simple[ -]sport(?:[ -]narrow)?|sport[ -]narrow)(?![\p{L}\d-])/u;
const variant =
  /(^|[\s,·:-])(?:(?:i|med)\s+)?(?:variant(?:en)?[\s:]+)?\(?((?:två|2)[ -]?färg(?:ad|at|er)?|duo|enkelrad(?:ig)?|enkel rad|en rad|linje|line|kontur|outline|fylld|fyllt|filled)\)?(?:\s+variant(?:en)?)?(?![\p{L}\d-])/gu;
function sportStyle(name: string): Exclude<FamilyId, 'queen'> {
  if (/färg|duo/.test(name)) return 'sport-duo';
  if (/kontur|outline/.test(name)) return 'sport-outline';
  if (/^(?:en|lin)/.test(name)) return 'sport-line';
  return 'sport-filled';
}
export function variantChange(text: string) {
  const request = text.match(
    /^(?:byt|ändra|välj|använd|gör)\s+(?:texten\s+)?(?:variant(?:en)?\s+)?(?:till\s+)?(.+?)\.?$/u
  );
  if (!request) return;
  const match = [...request[1].matchAll(variant)];
  if (match.length === 1 && match[0][0] === request[1]) return sportStyle(match[0][2]);
}
export function markFamilyNames(text: string, ids: Set<string>) {
  if (sport.test(text)) {
    let selected: FamilyId | undefined;
    text = text.replace(variant, (_, lead: string, name: string) => {
      if (selected) throw Error('Välj en variant av Simple Sport Narrow i taget.');
      selected = sportStyle(name);
      return lead;
    });
    if (/\bvariant(?:en)?\b/u.test(text))
      throw Error('Välj en variant av Simple Sport Narrow. Prova Fylld, Tvåfärgad, Kontur eller Enkelrad.');
    if (/\b(?:kant|mitt|ytterkant|innerfärg|kantfärg)\b/u.test(text))
      throw Error('I Tvåfärgad är konturen lila. Du kan välja färgen på bokstävernas insida.');
    ids.add(selected ?? 'sport-filled');
    text = text.replace(sport, '$1§');
  }
  return text.replace(/(^|[\s,])queen(?:\s+skrivstil)?(?![\p{L}\d-])/gu, (_, lead: string) => {
    if (/(?:två|2)[ -]?färg(?:ad|at|er)?/u.test(text))
      throw Error('Queen har en färg. Välj Simple Sport Narrow Tvåfärgad för en lila kontur.');
    ids.add('queen');
    return lead + '§';
  });
}

const number = (s: string) => Number(s.replace(',', '.').replace('−', '-'));
const distance = (s: string, unit: string) => +(number(s) * (unit === 'cm' ? 10 : 1)).toFixed(3);
const between = 'mellan (?:(?:alla )?(?:bokstäver(?:na)?|teck(?:en|nen))|varje (?:bokstav|tecken))';
const spacing =
  '(?:(?:bokstavs|tecken)(?:avstånd|mellanrum)(?:et)?|(?:avstånd(?:et)?|mellanrum(?:met)?) ' + between + ')';
const amount = '([+−-]?\\d+(?:[,.]\\d+)?)\\s*(mm|cm)\\b';
const after = new RegExp('(?:(öka|minska) )?' + spacing + '\\s*(?:(till|på|med|:)\\s*)?' + amount, 'gu');
const before = new RegExp(
  '(?:(lägg till|öka med|minska med) |med )?(?<![-\\d])' +
    amount +
    '\\s+(?:extra )?(?:' +
    spacing +
    '|' +
    between +
    ')',
  'gu'
);
const sportSpacing = new RegExp(
  '(?:med )?(?<![-\\d])' + amount + '(?:\\s+extra(?:\\s+(?:mellanrum|avstånd))?)?(?=\\s*(?:[,.]|$|och\\b))',
  'gu'
);
const more = new RegExp(
  '(?:mer luft|större mellanrum|glesare) ' +
    between +
    '|bokstäverna (?:sitter|står|ligger) för tätt|(?:glesa ut|dra isär) (?:bokstäverna|texten)|(?:texten|bokstäverna) (?:lite )?(?:luftigare|glesare)',
  'gu'
);
const ordinals = [
  'första',
  'andra',
  'tredje',
  'fjärde',
  'femte',
  'sjätte',
  'sjunde',
  'åttonde',
  'nionde',
  'tionde',
];

// Keep letter spacing separate from the stone pitch and the word width,
// and curvature separate from rotation. The caller parses the remainder.
export function takeLetterSettings(text: string, e: Edit) {
  let rest = text;
  if (
    /(?:flytta|förskjut)\s+(?:(?:den|det) )?(?:\p{L}+ )?(?:bokstav(?:en)?|teck(?:en|net))(?!\p{L})/u.test(
      rest
    )
  ) {
    const m = rest.match(
      /^(?:kan du )?(?:flytta|förskjut) (?:(?:den|det) )?(?:(?:bokstav(?:en)?|teck(?:en|net)) (?:nr\.? )?(\d+)|(\p{L}+) (?:bokstaven|tecknet))\s+(\d+(?:[,.]\d+)?)\s*(mm|cm) (?:åt |till )?(höger|vänster)[.]?$/u
    );
    const index = m?.[1] ? +m[1] - 1 : ordinals.indexOf(m?.[2] ?? '');
    if (!m || index < 0 || !number(m[3]))
      throw Error('Räkna från 1 utan mellanslag. Skriv ”Flytta bokstav 2 1 mm åt höger” eller ange vänster.');
    e.letterMove = { index, delta: distance(m[3], m[4]) * (m[5] === 'vänster' ? -1 : 1) };
    return '';
  }
  function setSpacing(value: number, relative = false) {
    if (e.letterSpacing !== undefined || e.letterShift !== undefined)
      throw Error('Välj ett bokstavsavstånd per förslag.');
    if (relative) e.letterShift = value;
    else e.letterSpacing = value;
    return ' ';
  }
  rest = rest
    .replace(after, (_, change, operator, n, unit) => {
      const relative = !!change && operator !== 'till';
      if (relative && number(n) < 0) throw Error('Ange ett positivt mått efter ”öka” eller ”minska”.');
      return setSpacing(distance(n, unit) * (relative && change === 'minska' ? -1 : 1), relative);
    })
    .replace(before, (_, change, n, unit) => {
      if (change && number(n) < 0) throw Error('Ange ett positivt avstånd mellan bokstäverna.');
      return setSpacing(distance(n, unit) * (change === 'minska med' ? -1 : 1), !!change);
    })
    .replace(more, () => setSpacing(1, true));
  if (sport.test(rest))
    rest = rest.replace(sportSpacing, (match, n, unit) =>
      n.startsWith('+') || match.includes('extra') ? setSpacing(distance(n, unit)) : match
    );
  if (/(?:bokstavs|tecken)(?:avstånd|mellanrum)|mellan (?:alla )?(?:bokstäver|teck(?:en|nen))/u.test(rest))
    throw Error('Skriv till exempel ”Sätt bokstavsavståndet till 5 mm”.');
  function setBend(value: number) {
    if (e.bend !== undefined) throw Error('Välj en böjning per förslag.');
    e.bend = value;
    return ' ';
  }
  rest = rest
    .replace(
      /räta ut (?:den |det )?(?:markerade )?(?:strasstexten|texten|ordet)|gör (?:texten|ordet) rakt?/gu,
      () => setBend(0)
    )
    .replace(
      /(?:^|[\s,])(?:böj(?:ning(?:en)?|da?|t)?|båge(?:n)?)(?:\s+(?:den|det|min|mitt|markerade|ordet|text(?:en)?|strasstexten|till|på|med))*(?:\s+(uppåt|upp|nedåt|neråt|ner|ned))?(?:\s+(?:med\s+)?([+−-]?\d+(?:[.,]\d+)?)\s*(°|grad(?:er)?|mm|cm|%|procent)?)?(?:\s+(uppåt|upp|nedåt|neråt|ner|ned))?(?!\p{L})/gu,
      (_, first, n, unit, last) => {
        if (unit && !/^(?:°|grad(?:er)?)$/.test(unit))
          throw Error('Ange böjningen i grader. Prova ”Böj texten 15 grader”.');
        const direction = first ?? last;
        const angle = n === undefined ? 15 : number(n);
        if ((first && last) || (direction && angle < 0))
          throw Error('Välj en riktning. Skriv ”Böj texten 15 grader nedåt”.');
        return setBend(direction?.startsWith('n') ? -angle : angle);
      }
    );
  // Do not let an unsupported wording turn a bend into an unrelated rotation.
  if (
    e.bend !== undefined &&
    /\d\s*(?:°|grader)/u.test(rest) &&
    !/\b(?:rotera|vrid|rotation|vinkel)/u.test(rest)
  )
    throw Error('Ange böjningen i grader. Prova ”Böj texten 15 grader”.');
  return rest;
}
