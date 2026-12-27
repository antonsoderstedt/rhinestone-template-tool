import { describe, it, expect } from 'vitest';
import { createPolylineFilledRhinestoneTemplate } from '../src/lib/rhinestone-engine/fill/fillTemplate';
import { getRecommendedHoleDiameter, getMinimumEdgeSpacingMm } from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import { enforceMinDistanceIndexed } from '../src/lib/rhinestone-engine/allOver/allOverShapes';

describe('Spacing across paths', () => {
  for (const coverageMode of ['outline', 'outline-fill'] as const) {
    for (const stoneSize of ['SS6','SS10','SS16'] as const) {
      it(coverageMode + ' leaves material between independent paths · ' + stoneSize, () => {
        const d = getRecommendedHoleDiameter(stoneSize), gap = getMinimumEdgeSpacingMm();
        const rectangle = (x:number) => ({closed:true, points:[
          {x,y:0},{x:x+35,y:0},{x:x+35,y:42},{x,y:42},
        ]});
        const shapes = [rectangle(-35),rectangle(d+gap/2)];
        const run = (polylines:typeof shapes) => createPolylineFilledRhinestoneTemplate({
          id:'double', name:'Double frame', stoneSize, polylines, coverageMode,
        }).stones;
        const stones = run(shapes);
        let closest=Infinity;
        stones.forEach(({center:p},i) => {
          for (let j=0;j<i;j++) {
            const q = stones[j].center;
            closest = Math.min(closest,Math.hypot(p.x-q.x,p.y-q.y));
          }
        });
        expect(stones.length).toBeGreaterThan(30);
        expect(closest).toBeGreaterThanOrEqual(d+gap-1e-8);
        const positions = (pts:typeof stones) => pts.map(s => [s.center.x,s.center.y].join('/')).sort();
        expect(positions(stones)).toEqual(positions(run(shapes.slice().reverse())));
      });
    }
  }
  it('reserves rounding room when two candidates sit on opposite cell boundaries', () => {
    expect(enforceMinDistanceIndexed([{x:3.9999,y:-4},{x:8.0001,y:-4}],4)).toEqual([0]);
  });
});
