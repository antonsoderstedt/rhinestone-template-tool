import { initialDesign, validateLetterDesign } from './data';
import { cardMm, cardSvg } from '@/src/lib/rhinestone-engine/studio3/alphabet';
import {
  faceMetrics,
  kitSeries,
  originalFaces,
  originalKit,
  standardFrames,
  type DaggSeries,
  type FrameSettings,
} from '@/src/lib/rhinestone-engine/studio3/originals';

const mm = (value: number) => cardMm(value).toLocaleString('sv-SE', { maximumFractionDigits: 3 }) + ' mm';

export function kitFiles(
  source: string,
  ss: string,
  frames: FrameSettings = standardFrames,
  factor = 1,
  series?: DaggSeries,
  large = false,
) {
  const face = originalFaces.find((f) => f.id === source);
  if (!face) throw Error('Välj ett Studio 3-alfabet för att hämta alla kort.');
  const { d, capHeight } = faceMetrics(source, ss);
  const { label } = kitSeries(source, series);
  const title = [face.label, label, large ? 'Stor' : ''].filter(Boolean).join('-');
  const sheets = originalKit(source, ss, frames, factor, series, large);
  const cards = sheets.flatMap((s) => s.cards);
  const files = sheets.map((s, i) => ({
    name: title + '-' + ss + '-' + String(i + 1).padStart(2, '0') + '.svg',
    data: cardSvg(s),
  }));
  const info = [
    'Rhinestone Studio 3 · ' + title + ' · ' + ss,
    face.style +
      ' · ' +
      cards.length +
      ' kort · ' +
      sheets.length +
      ' ark · ' +
      cards.reduce((n, c) => n + c.points.length, 0) +
      ' hål',
    '',
    'För att redigera, packa upp filerna. Välj Öppna alfabetspaket i Strasstypsnitt och läs alfabet.studio3.json.',
    'Öppna ett SVG-ark i taget i skala 100 %. Kontrollera bredden i mm efter import.',
    'Fäst hålen och ramarna tillsammans före skärning så att alla delar behåller sin plats.',
    'Lägg kortens nederkanter på samma linje. Använd samma storlek, stenavstånd och kortmått när du kompletterar.',
    'Håldiameter ' +
      mm(d) +
      ' · versalhöjd H ' +
      mm((capHeight - d) * factor * (large ? 2 : 1) + d) +
      ' · korthöjd ' +
      mm(cards[0].height),
    'Baslinjen ligger ' + mm(cards[0].baseline) + ' ned från kortets överkant.',
    'Stenavstånd ' +
      factor.toLocaleString('sv-SE') +
      '× · marginal ' +
      mm(frames.pad) +
      ' · extra höjd ' +
      mm(frames.extraHeight),
    'Minsta kortbredd ' +
      mm(frames.minWidth) +
      ' · hörnradie högst ' +
      mm(frames.radius) +
      ' · mellan kort ' +
      mm(frames.cardGap),
    '',
    'Digitalt kontrollerade hål och ramar. Provskär först på ditt material.',
    ...(ss === 'SS12'
      ? ['SS12 har preliminär håldiameter. Kalibrera före produktion.']
      : ss === 'SS8'
        ? ['Kalibrera SS8 före produktion.']
        : []),
    'Fysiska kontroller för ' + title + ' · ' + ss,
    '[ ] Provskärning    [ ] Borstning    [ ] Lyft',
    '',
    'Kort i läsordning från övre vänstra hörnet',
    ...sheets.map((s, i) =>
      [files[i].name, mm(s.width) + ' × ' + mm(s.height), s.cards.map((c) => c.character).join(' ')].join(
        ' · ',
      ),
    ),
  ];
  // Only copy public frame settings. Callers can pass a full draft, including a private name.
  const { pad, minWidth, extraHeight, radius, cardGap } = frames;
  const data = JSON.stringify({
    format: 'studio3.cards.1',
    source,
    ss,
    series,
    factor,
    ...(large ? { large: true } : {}),
    frames: { pad, minWidth, extraHeight, radius, cardGap },
    proof: cardProof(sheets),
  });
  return [
    ...files,
    { name: 'alfabet.studio3.json', data },
    { name: 'LAS-MIG.txt', data: info.join('\n') + '\n' },
  ];
}

function cardProof(sheets: ReturnType<typeof originalKit>) {
  return sheets.map((sheet) => [
    cardMm(sheet.width),
    cardMm(sheet.height),
    sheet.cards.map((c) => [
      c.character,
      ...[c.x, c.y, c.width, c.height, c.radius, c.baseline].map(cardMm),
      c.points.map((p) => [cardMm(p.x), cardMm(p.y), cardMm(p.d), p.channel ?? 0]),
    ]),
  ]);
}

// Rebuild from a registered local family. A stale or modified proof must never
// be treated as free-form executable artwork or silently replace a newer layout.
export function readKit(raw: string) {
  if (raw.length > 4000000) throw Error('Alfabetspaketet är för stort.');
  const record = JSON.parse(raw);
  if (record?.format !== 'studio3.cards.1' || !record.frames)
    throw Error('Välj alfabet.studio3.json ur ett uppackat alfabetspaket.');
  const { source, ss, series, factor } = record;
  const { pad, minWidth, extraHeight, radius, cardGap } = record.frames;
  const frames = { pad, minWidth, extraHeight, radius, cardGap };
  const face = originalFaces.find((f) => f.id === source);
  if (!face || typeof ss !== 'string' || !(face.sizes as readonly string[]).includes(ss))
    throw Error('Det här alfabetet eller stenstorleken saknas.');
  const word = kitSeries(source, series).groups[0].slice(0, 4);
  const settings = {
    source: face.id,
    ss,
    factor,
    ...frames,
    ...(Object.hasOwn(record, 'large') ? { large: record.large } : {}),
  };
  validateLetterDesign({ ...initialDesign, ...settings, word });
  const sheets = originalKit(source, ss, frames, factor, series, settings.large);
  if (JSON.stringify(cardProof(sheets)) !== JSON.stringify(record.proof))
    throw Error(
      'Hålen eller ramarna avviker från den lokala versionen. Använd originalarken eller läs in SVG som hål.',
    );
  return { settings, label: face.label, word, sheets };
}
