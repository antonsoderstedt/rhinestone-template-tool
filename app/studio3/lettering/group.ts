import { listOutlineFonts } from '@/src/lib/rhinestone-engine/textOutline/fontRegistry';

export type Variant = { id: string; label: string; name: string };
type Face = { id: string; name: string; family?: string; variant?: string; source?: string };
export type Family = { key: string; name: string; variants: Variant[] };
const collator = new Intl.Collator('sv', { numeric: true, sensitivity: 'base' });
const regular = /^(?:regular|normal|book|roman|standard)$/i;
const keyOf = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ');

export function groupFaces(faces: Face[]) {
  const groups = new Map<string, Family>();
  for (const face of faces) {
    const name = face.family?.trim() || face.name;
    const key = (face.source ?? '') + '/' + keyOf(name);
    const group = groups.get(key) ?? { key, name, variants: [] as Variant[] };
    const clean = face.name.replace(/[_-]+/g, ' ').trim();
    const prefix = keyOf(name);
    const suffix = keyOf(clean).startsWith(prefix + ' ') ? clean.slice(prefix.length).trim() : '';
    const label = face.variant?.trim() || suffix || (keyOf(clean) === prefix ? 'Regular' : face.name);
    group.variants.push({ id: face.id, label, name: face.name });
    groups.set(key, group);
  }
  for (const { variants } of groups.values()) {
    variants.sort(
      (a, b) =>
        Number(regular.test(b.label)) - Number(regular.test(a.label)) ||
        collator.compare(a.label, b.label) ||
        collator.compare(a.id, b.id)
    );
    const seen = new Map<string, number>();
    for (const v of variants) {
      const n = (seen.get(v.label) ?? 0) + 1;
      seen.set(v.label, n);
      if (n > 1) v.label += ' · ' + n;
    }
  }
  return [...groups.values()].sort((a, b) => collator.compare(a.name, b.name));
}

export function libraryFamilies(library: Record<string, string>) {
  return groupFaces(
    listOutlineFonts().flatMap((f) => {
      const id = 'local:' + f.fontId;
      if (!Object.hasOwn(library, id)) return [];
      return [{ id, name: library[id], family: f.familyName, variant: f.variantName, source: f.sourceKind }];
    })
  );
}

export function searchFamilies(groups: Family[], query: string) {
  const words = keyOf(query).split(' ');
  return groups.filter((group) => {
    const haystack = keyOf([group.name, ...group.variants.flatMap((v) => [v.label, v.name])].join(' '));
    return words.every((w) => haystack.includes(w));
  });
}
