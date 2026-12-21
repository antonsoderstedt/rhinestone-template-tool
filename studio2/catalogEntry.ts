import namedColors from 'color-name';
import { checkDesign, designGroup } from '../src/lib/library/designQuality';
import {
  getDefaultMaterialProfile,
  getRecommendedHoleDiameter,
} from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import { estimateStoneSizeId } from '../src/lib/rhinestone-engine/templateImport/templateImport';
import type { CompactDesign } from '../src/lib/rhinestone-engine/templateImport/compactDesign';
import { measureCatalog, type CatalogPoint } from './catalogMetrics';
import type { DesignQuality } from '../src/lib/library/designQuality';

const profile = getDefaultMaterialProfile();
function color(value?: string) {
  if (!value) return null;
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  if (/^#[0-9a-f]{3}$/i.test(value)) return value.replace(/[0-9a-f]/gi, (ch) => ch + ch);
  const key = value.trim().toLowerCase();
  if (Object.hasOwn(namedColors, key)) {
    return '#' + namedColors[key].map(channel => channel.toString(16).padStart(2, '0')).join('');
  }
  throw Error('Unsupported stone colour in catalog.');
}

// Private installation and admin uploads must agree about centres, colour and spacing.
export function makeCatalogRow(
  entry: { id: string; title: string; category: string; source: string; stones: number; quality?: DesignQuality },
  design: CompactDesign
) {
  const { s, c } = design;
  if (design.v !== 1 || !Array.isArray(c) || !Array.isArray(s) || s.length !== 4 * entry.stones || !s.length)
    throw Error('Unexpected design length for ' + entry.id);
  const quality = entry.quality?.minGapMm === profile.minimumEdgeSpacingMm ? entry.quality : checkDesign(design);
  const group = designGroup(quality);
  const styles: [string | null, string, number][] = [];
  const stylesByKey = new Map<string, number>();
  const points: CatalogPoint[] = [];
  // Two 24-bit centre coordinates in hundredths of one mm and one 16-bit style.
  // This includes wide designs over 655.35 mm without rounding or splitting them.
  const bytes = new Uint8Array(8 * entry.stones);
  for (let i = 0; i < s.length; i += 4) {
    const x = s[i],
      y = s[i + 1],
      diameter = s[i + 2] / 100,
      ci = s[i + 3];
    if (![x, y, s[i + 2], ci].every(Number.isInteger) || ci < -1 || ci >= c.length || diameter <= 0)
      throw Error('Invalid stone in ' + entry.id);
    const key = diameter + '/' + ci;
    let style = stylesByKey.get(key);
    if (style === undefined) {
      // The label is a stock hint. The recorded diameter is kept even if it is unfamiliar.
      const size =
        estimateStoneSizeId(diameter) ??
        profile.supportedStoneSizes
          .slice()
          .sort(
            (a, b) =>
              Math.abs(getRecommendedHoleDiameter(a) - diameter) -
              Math.abs(getRecommendedHoleDiameter(b) - diameter)
          )[0];
      style = styles.length;
      stylesByKey.set(key, style);
      styles.push([color(c[ci]), size, diameter]);
    }
    if (Math.min(x, y) < 0 || Math.max(x, y) > 0xffffff || style > 0xffff)
      throw Error('Coordinates or style out of range.');
    bytes.set([x, x >> 8, x >> 16, y, y >> 8, y >> 16, style, style >> 8], 2 * i);
    points.push([x / 100, y / 100, ...styles[style]]);
  }
  const metrics = measureCatalog(points);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 16384)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
  return {
    id: entry.id,
    title: entry.title,
    category: entry.category,
    source: entry.source,
    count: points.length,
    metrics,
    quality,
    group,
    styles,
    data: btoa(binary),
  };
}
