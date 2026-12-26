import { imageLimits } from '../../../studio2/atelierRecipes';
import {
  getDefaultMaterialProfile,
  getRecommendedHoleDiameter,
} from '../../../src/lib/rhinestone-engine/profiles/materialProfiles';
import { getStoneSizeProfile } from '../../../src/lib/rhinestone-engine/profiles/stoneSizes';
import { fitDotPattern, type DotPattern } from '../../../src/lib/rhinestone-engine/studio3/dotPattern';
import { collisions } from '../../../src/lib/rhinestone-engine/studio3/spacing';
import { fitGroups, type DotGroup } from '@/src/lib/rhinestone-engine/studio3/dotGroups';
import type { DotCandidate } from '@/src/lib/rhinestone-engine/studio3/dotPattern';
import type { StoneSizeId } from '@/src/lib/rhinestone-engine/types';
import type { IdeaItem } from './ideas';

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

export function planDots(pattern: DotPattern, name: string, ss: StoneSizeId, measuredWidth?: number) {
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
  const factor = displayDiameter / exact.faithfulDiameter;
  const longest = Math.max(exact.width, exact.height);
  const faithful = (longest - d) * (factor - 1) > 1;
  const multiplier = faithful ? factor : 1.25;
  const largeWidth = d + (exact.width - d) * multiplier;
  const largeHeight = d + (exact.height - d) * multiplier;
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
  if (Math.max(largeWidth, largeHeight) <= imageLimits.width) {
    const large = fitDotPattern(pattern, { ...settings, width: largeWidth, maxHeight: largeHeight });
    if (fits(large)) choices.push(option(faithful ? 'faithful' : 'light', large));
  }
  if (!choices.length)
    throw Error('Mönstret kräver mer än 1 200 mm. Prova en mindre sten eller dela upp bilden.');
  return choices;
}

type ReviewedPlan = {
  id: Scale;
  label: string;
  maxMove: number;
  item: IdeaItem & { width: number; height: number; dots: NonNullable<IdeaItem['dots']> };
};

export function reviewPlans(
  samples: DotCandidate[],
  indices: number[],
  groups: DotGroup[],
  source: { widthPx: number; heightPx: number; name: string; measure?: { width: number; height: number } },
  measured?: number,
): ReviewedPlan[] {
  const { widthPx, heightPx, name, measure } = source;
  if (samples.some((p) => !(p.y >= 0 && p.y <= heightPx)))
    throw Error('En prick ligger utanför bildens höjd.');
  // Rectification rounds the sample grid to whole rows and columns.
  // Honour the two measured spans even when that grid is not exactly proportional.
  const yRatio = measure ? (measure.height * widthPx) / (measure.width * heightPx) : 1;
  const points = measure ? samples.map((p) => ({ ...p, y: p.y * yRatio })) : samples;
  const sizes = new Set(groups.map((g) => g.ss));
  const ss = sizes.size === 1 ? groups[0].ss : undefined;
  const displaySizes = Object.fromEntries(
    groups.map((g) => [g.ss, getStoneSizeProfile(g.ss).stoneDiameterMm]),
  );
  const common = { name, ss, showColors: true, displaySizes };
  const choices: ReviewedPlan[] = [];
  const add = (id: Scale, fit: ReturnType<typeof fitGroups>) => {
    const { width, height, dots } = fit;
    if (Math.max(width, height) <= imageLimits.width)
      choices.push({ id, label: labels[id], maxMove: 0, item: { ...common, dots, width, height } });
  };
  if (measured !== undefined) {
    add('measured', fitGroups(points, indices, groups, widthPx, measured));
  } else if (ss) {
    const diameters = points.map((p) => p.diameter).sort((a, b) => a - b);
    const diameter = diameters[Math.floor(diameters.length / 2)];
    for (const plan of planDots(
      { widthPx, heightPx: Math.ceil(heightPx * yRatio), points, diameter, inverted: false },
      name,
      ss,
    )) {
      const dots = plan.item.dots.map((p, i) => ({ ...p, color: groups[indices[i]].color }));
      choices.push({ ...plan, item: { ...common, width: plan.item.width, height: plan.item.height, dots } });
    }
  } else {
    const exact = fitGroups(points, indices, groups, widthPx);
    add('exact', exact);
    const visual = points
      .map((p, i) => displaySizes[groups[indices[i]].ss] / p.diameter)
      .sort((a, b) => a - b);
    const typical = visual[Math.floor(visual.length / 2)];
    const faithful = typical > exact.scale * 1.01;
    const factor = faithful ? typical / exact.scale : 1.25;
    add(faithful ? 'faithful' : 'light', fitGroups(points, indices, groups, widthPx, { factor }));
  }
  if (!choices.length)
    throw Error('Motivet blir större än 1 200 mm. Välj mindre stenar eller kontrollera prickarna.');
  return choices;
}
