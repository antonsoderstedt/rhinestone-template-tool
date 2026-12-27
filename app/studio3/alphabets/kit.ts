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
) {
  const face = originalFaces.find((f) => f.id === source);
  if (!face) throw Error('Välj ett Studio 3-alfabet för att hämta alla kort.');
  const { d, capHeight } = faceMetrics(source, ss);
  const { label } = kitSeries(source, series);
  const title = label ? face.label + '-' + label : face.label;
  const sheets = originalKit(source, ss, frames, factor, series);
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
    'Öppna ett SVG-ark i taget i skala 100 %. Kontrollera bredden i mm efter import.',
    'Fäst hålen och ramarna tillsammans före skärning så att alla delar behåller sin plats.',
    'Lägg kortens nederkanter på samma linje. Använd samma storlek, stenavstånd och kortmått när du kompletterar.',
    'Håldiameter ' +
      mm(d) +
      ' · versalhöjd H ' +
      mm((capHeight - d) * factor + d) +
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
  return [...files, { name: 'LAS-MIG.txt', data: info.join('\n') + '\n' }];
}
