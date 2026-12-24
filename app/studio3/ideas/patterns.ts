import { imageLimits } from '../../../studio2/atelierRecipes';
import {
  getDefaultMaterialProfile,
  getRecommendedHoleDiameter,
} from '../../../src/lib/rhinestone-engine/profiles/materialProfiles';
import { getStoneSizeProfile } from '../../../src/lib/rhinestone-engine/profiles/stoneSizes';
import { fitDotPattern, type DotPattern } from '../../../src/lib/rhinestone-engine/studio3/dotPattern';
import { collisions } from '../../../src/lib/rhinestone-engine/studio3/spacing';
import type { Recipe } from './ideas';

const gap = getDefaultMaterialProfile().minimumEdgeSpacingMm;
type Fit = ReturnType<typeof fitDotPattern>;
type Scale = 'compact' | 'exact' | 'faithful' | 'light' | 'measured';
const labels = {
  compact: 'Kompakt',
  exact: 'Exakta lägen',
  faithful: 'Originalskala',
  light: 'Luftigare',
  measured: 'Uppmätt',
};

export function planDots(pattern: DotPattern, name: string, ss: Recipe['ss'], measuredWidth?: number) {
  const displayDiameter = getStoneSizeProfile(ss).stoneDiameterMm;
  const d = getRecommendedHoleDiameter(ss);
  const settings = { ss, d, gap: gap + 0.005 };
  const exact = fitDotPattern(pattern, settings);
  const sheet =
    Math.max(exact.width, exact.height) > 274
      ? fitDotPattern(pattern, { ...settings, width: 274, maxHeight: 274, compact: true })
      : null;
  // Preserve the visual weight of a physical stone relative to the artwork,
  // independently of the larger hole used to cut the flock.
  const visualWidth = d + ((exact.width - d) * displayDiameter) / exact.faithfulDiameter;
  const faithful = visualWidth > exact.width + 1;
  const largeWidth = faithful ? visualWidth : exact.width * 1.25;
  const fits = (fit: Fit) => Math.max(fit.width, fit.height) <= imageLimits.width;
  function option(id: Scale, fit: Fit) {
    if (
      fit.dots.length !== pattern.points.length ||
      !fit.dots.length ||
      fit.dots.length > imageLimits.budget ||
      collisions(fit.dots, gap).length
    )
      throw Error('Alla prickar ryms inte med säkra mellanrum. Prova en mindre sten.');
    const { width, height, maxMove } = fit;
    const dots = fit.dots.map((dot) => ({ ...dot, color: '#ffffff' }));
    return { id, label: labels[id], maxMove, item: { name, ss, width, height, dots, displayDiameter } };
  }
  const choices = [];
  if (measuredWidth && measuredWidth >= 40 && measuredWidth <= 1200) {
    let min = Infinity,
      max = -Infinity;
    for (const point of pattern.points) {
      min = Math.min(min, point.x);
      max = Math.max(max, point.x);
    }
    const measured = d + ((max - min) * measuredWidth) / pattern.widthPx;
    if (measured >= exact.minWidth && measured > d) {
      const fit = fitDotPattern(pattern, { ...settings, width: measured });
      if (fits(fit)) choices.push(option('measured', fit));
    }
  }
  if (sheet?.compact && fits(sheet)) choices.push(option('compact', sheet));
  if (fits(exact)) choices.push(option('exact', exact));
  if (largeWidth <= imageLimits.width) {
    const large = fitDotPattern(pattern, { ...settings, width: largeWidth });
    if (fits(large)) choices.push(option(faithful ? 'faithful' : 'light', large));
  }
  if (!choices.length)
    throw Error('Mönstret kräver mer än 1 200 mm. Prova en mindre sten eller dela upp bilden.');
  return choices;
}
