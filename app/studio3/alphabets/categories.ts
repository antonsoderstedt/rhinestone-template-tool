import { sizes, sources } from './data';
import { familyFaces, type FamilyId } from './families';

export type Face = (typeof sources)[number] & { localId?: FamilyId };
export const localSources = familyFaces.map(({ id, family, sample, variant }) => ({
  id: 'family:' + id,
  localId: id,
  label: family,
  style: variant,
  sample,
  tags: id === 'queen' ? 'script handstil skarvar' : 'block versaler',
  sizes: ['SS10'],
}));
export const groups = {
  original: 'Studio 3 · Typsnitt och schabloner',
  font: 'Strasstypsnitt',
  svg: 'SVG-schabloner',
  old: 'Studio 2 · Typsnitt',
  stencil: 'Studio 2 · Schabloner',
};
export function defaultGroup(id: string) {
  if (id.startsWith('original:')) return 'original';
  if (id.startsWith('svg:')) return 'svg';
  if (id.startsWith('studio:stencil')) return 'stencil';
  return id.startsWith('studio:') ? 'old' : 'font';
}
const normalized = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const fold = (s: string) => normalized(s).replace(/[-_ ]/g, '');
// Style and origin are independent. A stencil and a typeface with the same name
// can use different stones, letterforms and advances.
const styles: [string, RegExp][] = [
  ['Enkelrad', /\bline\b|enkelrad|clean stone/],
  ['Handstil', /handstil|signatur|blessed|bride/],
  ['Skrivstil', /skrivstil|script|forever|bride|blessed/],
  ['Block', /block|bold|varsity|college|arena|lak[t]are/],
  ['Sport', /sport|varsity|college|atletico|scoreboard|cheer/],
  ['Siffror', /siffror|numbers|digits|sport|varsity|scoreboard|college|atletico/],
  ['Modern', /modern|clean stone|enkelrad|small line|airport|eko|outline|mix/],
  ['Gotisk', /old english|gothic|gotisk|spira|blackletter/],
  ['Retro', /retro|broadway|bubble|bubbel/],
  ['Bubblor', /bubbel|bubble|toys/],
  ['Art déco', /deco|broadway/],
  ['Seriff', /serif|silke/],
  ['Monogram', /initial|monogram/],
  ['Kontur', /kontur|outline|double|duo/],
];
export const categories = styles.map(([name]) => name);
export function categoriesFor(face: Face) {
  const text = normalized([face.label, face.localId ? '' : face.id, face.style, face.tags].join(' '));
  return styles
    .filter(([name, pattern]) => !(face.localId && name === 'Siffror') && pattern.test(text))
    .map(([name]) => name);
}
// An explicit SS in a search selects a physical size, not just a tag.
export function querySize(query: string) {
  return query
    .toUpperCase()
    .split(/\s+/)
    .find((term) => sizes.includes(term));
}
export function withoutSize(query: string) {
  return query
    .split(/\s+/)
    .filter((term) => !/^SS\d+$/i.test(term))
    .join(' ')
    .trim();
}
export function matchFace(face: Face, query: string, category = '', size = '') {
  if (size && !face.sizes.includes(size)) return false;
  const names = categoriesFor(face);
  if (category && !names.includes(category)) return false;
  const origin = defaultGroup(face.id);
  const description = fold(
    [
      face.label,
      face.id,
      face.style,
      face.tags,
      ...names,
      groups[origin],
      ...face.sizes,
      'rhinestone typsnitt fonts alfabet justerbart',
      origin === 'original' ? 'SVG stencils åäö hjärta siffror' : '',
      origin === 'svg' || origin === 'stencil' ? 'stencils' : '',
      names.includes('Gotisk') ? 'gothic old english' : '',
      names.includes('Siffror') ? 'tröjnummer numbers siffror' : '',
    ].join(' '),
  );
  return query
    .trim()
    .split(/\s+/)
    .map(fold)
    .every((term) =>
      /^ss\d+$/.test(term)
        ? face.sizes.includes(term.toUpperCase()) && (!size || size === term.toUpperCase())
        : description.includes(term),
    );
}
