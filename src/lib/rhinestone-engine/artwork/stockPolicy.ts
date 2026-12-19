import type { Recipe } from '../project/autoProject';
import type { Stone } from '../types';

type Stock = Pick<Recipe,'pair'|'mode'>;
type Placement = readonly Pick<Stone,'stoneSize'>[];

/**
 * Check the final stones, not a generator's promised inventory or its stale counts.
 * Hole calibration, spacing and protected openings are still checked separately.
 */
export function usesStock({mode, pair:[small,large]}: Stock, stones: Placement): boolean {
  if (!stones.length || small === large) return false;
  let hasSmall = false, hasLarge = false;
  for (const {stoneSize} of stones) {
    if (stoneSize === small) hasSmall=true;
    else if (stoneSize === large) hasLarge=true;
    else return false;
  }
  switch (mode) {
    case 'small': return !hasLarge;
    case 'large': return !hasSmall;
    case 'both': return hasSmall && hasLarge;
    case 'auto': return true;
    default: return false;
  }
}

/** A missing pair needs a different remedy from a failed single-size placement. */
export function assertStock(recipe: Stock, stones: Placement) {
  if (!usesStock(recipe, stones)) {
    throw Error(recipe.mode === 'both' ? 'BOTH_SIZES_UNAVAILABLE' : 'SIZE_UNAVAILABLE');
  }
}
