/**
 * Reproduce the offline stress test from the project root.
 * node --import tsx scripts/study-stone-fields.ts
 * All inputs are synthetic or bundled garment outlines, no user projects.
 */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { silhouetteFill, treatments } from '../src/lib/rhinestone-engine/allOver/silhouetteFill';
import { getRecommendedHoleDiameter, getDefaultMaterialProfile } from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import { spacingScale } from '../src/lib/rhinestone-engine/project/studioGeometry';
import { models, silhouette, sizes, contains } from '../studio2/wardrobe';
import { sheetPlan } from '../studio2/check';

const stones = ['SS6','SS8','SS10','SS12','SS16','SS20'] as const;
const bridge = getDefaultMaterialProfile().minimumEdgeSpacingMm;
const results = { models: Object.keys(models).length, cases:0, refitted:0, holes:0, sheets:0, minEdgeMm: Infinity };
const round = (p:number) => Number(p.toFixed(3));
const times = new Map<string, number[]>();
const time = (style:string, ms:number) => {
  const values = times.get(style) ?? [];
  values.push(ms); times.set(style, values);
};
for (const [model, id] of Object.keys(models).entries()) {
  const variants = Object.keys(sizes(id));
  for (const [face, side] of ['front','back'].entries()) {
    for (const [i, style] of treatments.entries()) {
      // Rotate the size, spacing, material and budget, not just the seed.
      const k = model + 3*face + i;
      const shape = silhouette(id, variants[k % variants.length], side)!;
      const ss = stones[(i + 2*model + face) % stones.length];
      const d = getRecommendedHoleDiameter(ss) + (k % 3 - 1) * 0.08;
      const gap = [0.51, 2, 4, 8, 12][k % 5];
      const margin = [0,5,11][k % 3];
      const maxCount = [320,1600,40000,40000][k % 4];
      const obstacles = [{ x: shape.x-15, y:shape.y, d:6.3 },{ x:shape.x+19, y:shape.y-25, d:2.4 }];
      const started = performance.now();
      const { pts, adjusted } = silhouetteFill({rings:shape.rings, diameter:d, gap, margin, maxCount, seed:k, style, obstacles});
      time(style, performance.now()-started);
      const info = [id,side,ss,style].join('/');
      assert(pts.length>0 && pts.length<=maxCount,info);
      const dots = pts.map(p => ({x:round(p.x),y:round(p.y),d,ss,color:'#ffffff'}));
      // Cross-check the rounded physical output with a separate garment guide
      // and the independent sheet planner, without relying on candidate cells.
      for (const p of dots) {
        assert(contains(shape,p.x,p.y,d/2+margin),info+' edge');
        for (const q of obstacles) assert(Math.hypot(p.x-q.x,p.y-q.y)>=(d+q.d)/2+bridge,info+' motif');
      }
      assert.equal(spacingScale(dots,gap),1,info+' gap');
      const plan = sheetPlan(dots,k%2 ? 290 : 590,8,bridge);
      assert.equal(plan.conflicts,0,info);
      const placed = plan.sheets.flatMap(s=>s.stones);
      assert.equal(placed.length,dots.length,info);
      assert.equal(new Set(placed).size,dots.length,info);
      assert(plan.sheets.every(s=>s.w<=274.001 && s.h<=(k%2?274:574)+0.001),info);
      assert('minGap' in plan,info);
      results.minEdgeMm = Math.min(results.minEdgeMm, plan.minGap);
      results.sheets+=plan.sheets.length;
      results.holes+=pts.length;
      results.refitted+=Number(adjusted);
      results.cases++;
    }
  }
}
console.log(JSON.stringify({...results, medianMs:Object.fromEntries([...times].map(([key,values])=>[key,round(values.sort((a,b)=>a-b)[values.length>>1])]))},null,2));
