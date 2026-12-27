import { centered, crystal, fills, holes, layerBase, rose, shape, shapes } from '../project';

export type FillKey = keyof typeof fills;
export type Technique = {
  shape: keyof typeof shapes;
  style: FillKey;
  width: number;
  ss: string;
  extra: number;
  color: string;
  accent: string;
};
export const initialTechnique: Technique = {
  shape: 'round',
  style: 'rings',
  width: 70,
  ss: 'SS6',
  extra: 0,
  color: crystal,
  accent: rose,
};
export const advice: Record<FillKey, string> = {
  rings: 'Ringarna följer en cirkel från mitten. För en egen mittpunkt eller fler val, öppna Mönster.',
  spiral: 'En sammanhängande virvel. Passar blommor, solar och runda fält.',
  contour: 'En tunn rad runt kanten lämnar tyget synligt.',
  double: 'Två rader ramar in motivet. Smala delar kan rymma bara en rad.',
  hex: 'Förskjutna rader ger jämn täckning på stora ytor.',
  grid: 'Raka rader i två riktningar passar grafiska motiv.',
  diagonal: 'Lutande rader leder blicken längs formen.',
  flow: 'Stenarna följer formens kontur inåt, även i en ojämn silhuett.',
  pave: 'Små och stora stenar ger en mer levande yta.',
  infill: 'Små stenar fyller luckor. Prova en större huvudsten för tydligare kontrast.',
  scatter: 'Oregelbundet strössel för en luftig yta.',
  fadeDown: 'Stenarna glesnar nedåt. Passar axlar och ok.',
  fadeUp: 'Stenarna glesnar uppåt. Prova längs en fåll.',
  fadeRadial: 'Tätt i mitten och glesare mot kanten.',
};

// A visual suggestion for comparison, never a claim to recognise a pattern exactly.
export function suggestTechnique(words: string, profile: { density: number; detail: number }): FillKey {
  if (/spiral|virvel/i.test(words)) return 'spiral';
  if (/radial|ringar|concentric|ringmönster/i.test(words)) return 'rings';
  if (/ombre|ombré|gradient|toning|fade/i.test(words)) return 'fadeDown';
  if (/pav[eé]|mix|blanda/i.test(words)) return 'pave';
  if (/scatter|strössel|glitter/i.test(words)) return 'scatter';
  if (/bikaka|honeycomb|hex/i.test(words)) return 'hex';
  if (/kontur|outline/i.test(words) || profile.density < 0.18) return 'contour';
  if (profile.density > 0.48) return 'hex';
  return profile.detail > 0.13 ? 'pave' : 'flow';
}

export function readTechnique(input: unknown): Technique {
  const value = input as Technique;
  const validColor = (v: string) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  if (
    !value ||
    typeof value.shape !== 'string' ||
    !Object.hasOwn(shapes, value.shape) ||
    typeof value.style !== 'string' ||
    !Object.hasOwn(fills, value.style) ||
    typeof value.ss !== 'string' ||
    !Object.hasOwn(holes, value.ss) ||
    !Number.isFinite(value.width) ||
    value.width < 30 ||
    value.width > 160 ||
    !Number.isFinite(value.extra) ||
    value.extra < 0 ||
    value.extra > 6 ||
    !validColor(value.color) ||
    !validColor(value.accent)
  )
    throw Error('Kontrollera form, fyllning, färg och stenstorlek i tekniken.');
  const { shape, style, width, ss, extra, color, accent } = value;
  return { shape, style, width, ss, extra, color, accent };
}

export function techniqueLayer(input: Technique) {
  const { shape: form, ...values } = readTechnique(input);
  return layerBase('shape', shapes[form] + ' · ' + fills[values.style], {
    ...values,
    rings: centered([shape(form)], values.width).rings,
  });
}
