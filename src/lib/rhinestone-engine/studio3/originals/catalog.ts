export const originalSizes = ['SS6', 'SS8', 'SS10', 'SS12'] as const;

export const daggLanguages = 'grekiska greek ελληνικά kyrilliska cyrillic ukrainska ryska українська русский';

export const originalFaces = [
  {
    id: 'original:line',
    label: 'Dagg',
    style: 'Enkelrad',
    sample: 'Åsa',
    tags: 'tunn liten små namn enkel rad line ' + daggLanguages,
  },
  {
    id: 'original:script',
    label: 'Svala',
    style: 'Skrivstil',
    sample: 'Älskling',
    tags: 'mjuk handstil sammanhängande script kursiv',
  },
  {
    id: 'original:sport',
    label: 'Arena',
    style: 'Sport',
    sample: '08',
    tags: 'sport siffror tröjnummer varsity college jersey',
  },
  {
    id: 'original:bubble',
    label: 'Bubbel',
    style: 'Bubbelbokstäver',
    sample: 'Habibi',
    tags: 'rund bubblor bubble',
  },
  { id: 'original:serif', label: 'Silke', style: 'Seriff', sample: 'Örebro', tags: 'elegant seriffer serif' },
  {
    id: 'original:double',
    label: 'Eko',
    style: 'Dubbelkontur',
    sample: '2026',
    tags: 'dubbel kontur double outline',
  },
  {
    id: 'original:signature',
    label: 'Signatur',
    style: 'Handstil',
    sample: 'Habibi',
    tags: 'smal liten handskriven handstil skrivstil kursiv namn script handwriting',
  },
  {
    id: 'original:blackletter',
    label: 'Spira',
    style: 'Gotisk',
    sample: 'NOIR',
    tags: 'gotisk fraktur blackletter old english gothic spira',
  },
  {
    id: 'original:varsity',
    label: 'Läktare',
    style: 'Sport',
    sample: '08',
    tags: 'sport smal tvåfärgad siffror tröjnummer college varsity jersey block numbers',
  },
  {
    id: 'original:deco',
    label: 'Gala',
    style: 'Art déco',
    sample: 'VÅGA',
    tags: 'art deco rubrik modern elegant smal kontrast',
  },
  {
    id: 'original:retro',
    label: 'Rök',
    style: 'Retro',
    sample: 'Baby',
    tags: 'retro mjuk rund lutande tjock groovy bold',
  },
  {
    id: 'original:monogram',
    label: 'Initial',
    style: 'Monogram',
    sample: 'SJ',
    tags: 'monogram klassisk initialer elegant seriff serif',
  },
].map((face) => ({ ...face, sizes: originalSizes }));

export const kitSections = {
  Versaler: 'ABCDEFGHIJKLMNOPQRSTUVWXYZÅÄÖ',
  Gemener: 'abcdefghijklmnopqrstuvwxyzåäö',
  Tecken: "0123456789-.'♥♡,!?:+/&",
};
export const kitCharacters = Object.values(kitSections).join('');

export const daggSeries = [
  {
    id: 'greek',
    label: 'Grekiska',
    sample: 'Σοφία',
    groups: ['ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ', 'αβγδεζηθικλμνξοπρσςτυφχψω', 'ΆΈΉΊΌΎΏΪΫάέήίόύώϊϋΐΰ'],
  },
  {
    id: 'cyrillic',
    label: 'Kyrilliska',
    sample: 'Марія',
    groups: ['АБВГҐДЕЁЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ', 'абвгґдеёєжзиіїйклмнопрстуфхцчшщъыьэюя'],
  },
] as const;
export type DaggSeries = (typeof daggSeries)[number]['id'];

export function kitSeries(id: string, series?: DaggSeries) {
  if (series === undefined) return { label: '', groups: Object.values(kitSections) };
  const pack = daggSeries.find((s) => s.id === series);
  if (id !== 'original:line' || !pack) throw Error('Välj Dagg för grekiska eller kyrilliska kort.');
  return pack;
}

export function originalText(word: string) {
  return word
    .normalize('NFC')
    .replace(/[♥❤♡][\uFE0E\uFE0F]?/gu, (c) => (c[0] === '♡' ? '♡' : '♥'))
    .replace(/[’‘ʼ]/gu, "'")
    .replace(/[‐‑–—−]/gu, '-');
}
