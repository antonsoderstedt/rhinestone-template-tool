import type { Stone } from '../types';
import { getStoneSizeProfile } from '../profiles/stoneSizes';
import { getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';
import { minimumHoleGap } from '../quality/artworkQuality';

/**
 * Pre-placed type has one stock. Calibration changes hole diameters only.
 * A factor is a trial. Fixed letter and line spacing mean the caller must
 * generate the actual glyphs again and check them before offering the change.
 */
export function measureFontStock(stones: readonly Stone[], diameterMm:number, factor:number) {
  const size=stones[0]?.stoneSize;
  if (!size || !Number.isFinite(diameterMm) || diameterMm<=0 || !Number.isFinite(factor) ||
      factor<1 || factor>3 || stones.some(s=>s.stoneSize!==size || !Number.isFinite(s.center.x+s.center.y))) return;
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for (const {center:{x,y}} of stones) {
    left=Math.min(left,x);
    top=Math.min(top,y);
    right=Math.max(right,x);
    bottom=Math.max(bottom,y);
  }
  const pitch=minimumHoleGap(stones.map(s=>({center:s.center,holeDiameterMm:0})));
  const target=Math.max(getStoneSizeProfile(size).stoneDiameterMm,diameterMm+getMinimumEdgeSpacingMm());
  // Guard the six-decimal SVG serialization in both axes.
  const tight=pitch<target+.000002;
  const trial=Math.ceil(100*factor*(target+.00001)/pitch)/100;
  const next=tight && trial>factor && trial<=3 ? trial : undefined;
  return {widthMm:right-left+diameterMm,heightMm:bottom-top+diameterMm,gapMm:pitch-diameterMm,tight,next};
}
