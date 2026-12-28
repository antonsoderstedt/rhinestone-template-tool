import { getDefaultMaterialProfile } from '@/src/lib/rhinestone-engine/profiles/materialProfiles';
import type { Layer } from '../project';

export const outlineSizes = {
  SS6: 'SS6',
  SS8: 'SS8 · prov',
  SS10: 'SS10',
  SS12: 'SS12 · preliminär',
  SS16: 'SS16',
};
export type Source = {
  designId: string;
  updatedAt: string;
  fingerprint: string;
  zone: string;
  side: 'front' | 'back';
  ids: string[];
  // Parallel source IDs identify retained layers after an HTV reorder.
  layerIds?: string[];
};
export type Registration = { gap: number; sources: Source[] };
export type OutlineLink = { source: string; geometry: string; gap: number };
export const zoneNames: Record<string, string> = {
  'full-front': 'Framsida',
  'full-back': 'Rygg',
  'left-chest': 'Vänster bröst',
  'right-chest': 'Höger bröst',
  'left-sleeve': 'Vänster ärm',
  'right-sleeve': 'Höger ärm',
};
const id = (value: string) => typeof value === 'string' && /^l[0-9]{1,8}$/.test(value);
const hash = (value: string) => typeof value === 'string' && /^\d+-\d+$/.test(value);
const label = (value: string) => typeof value === 'string' && !!value && value.length <= 180;
const validGap = (n: number) =>
  Number.isFinite(n) && n >= getDefaultMaterialProfile().minimumEdgeSpacingMm && n <= 25;
export function validateRegistration(value: unknown): void {
  const v = value as Registration;
  if (
    !v ||
    Array.isArray(v) ||
    !validGap(v.gap) ||
    !Array.isArray(v.sources) ||
    v.sources.length > 160 ||
    !v.sources.every(
      (s) =>
        s &&
        label(s.designId) &&
        label(s.updatedAt) &&
        Number.isFinite(Date.parse(s.updatedAt)) &&
        label(s.zone) &&
        Object.hasOwn(zoneNames, s.zone) &&
        hash(s.fingerprint) &&
        (s.side === 'front' || s.side === 'back') &&
        Array.isArray(s.ids) &&
        s.ids.length > 0 &&
        s.ids.length <= 160 &&
        s.ids.every(id) &&
        (s.layerIds === undefined ||
          (Array.isArray(s.layerIds) &&
            s.layerIds.length === s.ids.length &&
            s.layerIds.every(label) &&
            new Set(s.layerIds).size === s.ids.length)),
    ) ||
    new Set(v.sources.flatMap((s) => s.ids)).size !== v.sources.reduce((n, s) => n + s.ids.length, 0)
  )
    throw Error('Ogiltiga inställningar för passning.');
}
export function validateOutlineLink(value: unknown): void {
  const link = value as OutlineLink;
  if (!link || !id(link.source) || !hash(link.geometry) || !validGap(link.gap))
    throw Error('Ogiltig koppling till vinylkonturen.');
}

// A compact change indicator for local design data. Geometry and placement
// still pass through the full physical validation on every export.
export function fingerprint(value: unknown) {
  const raw = JSON.stringify(value);
  let a = 2166136261,
    b = 5381;
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619);
    b = Math.imul(b, 33) ^ c;
  }
  return (a >>> 0) + '-' + (b >>> 0);
}
export function outlineVersion(source: Layer, contour: Layer) {
  return fingerprint([
    source.width,
    source.rotation,
    source.pair,
    source.flip,
    source.side,
    source.kind,
    source.text,
    source.font,
    source.curve,
    source.textPath,
    source.rings,
    +(source.x - contour.x).toFixed(6),
    +(source.y - contour.y).toFixed(6),
    contour.width,
    contour.rings,
    contour.rotation,
    contour.flip,
    contour.pair,
    contour.ss,
  ]);
}
export function staleOutline(l: Layer, visible: Layer[]) {
  const link = l.outlineLink;
  if (!link) return false;
  const source = visible.find((item) => item.id === link.source);
  return (
    !source ||
    source.material !== 'vinyl' ||
    l.material !== 'stone' ||
    outlineVersion(source, l) !== link.geometry
  );
}
