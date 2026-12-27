import { describe, expect, it } from 'vitest';
import { silhouetteFill, treatments, type Ring } from '../src/lib/rhinestone-engine/allOver/silhouetteFill';
import { cutClearance4, sheetPlan } from '../studio2/check';
import { getDefaultMaterialProfile } from '../src/lib/rhinestone-engine/profiles/materialProfiles';

const legs: Ring = [[-125, 0], [125, 0], [150, 500], [33, 500], [0, 100], [-33, 500], [-150, 500]];
const pocket: Ring = [[-77, 84], [-37, 84], [-37, 34], [-77, 34]];
const obstacles = [{ x: 65, y: 145, d: 6.32 }, { x: 0, y: 25, d: 3.19 }];
const opts = { rings: [legs, pocket], obstacles, style: 'hex' as const, seed: 872, diameter: 3.43, gap: 1.8, margin: 4 };
const bridge = getDefaultMaterialProfile().minimumEdgeSpacingMm;

describe('whole garment in physical mm', () => {
  for (const style of treatments) it(style + ' respects cut-outs, pockets, leg gap, edges and edited holes', () => {
    const input = { ...opts, style };
    const { pts } = silhouetteFill(input);
    expect(pts.length).toBeGreaterThan(900);
    expect(silhouetteFill(input).pts).toEqual(pts);
    expect(pts.some(p => Math.abs(p.x) < (p.y-100)*33/400)).toBe(false);
    expect(pts.some(p => p.x > -77 && p.x < -37 && p.y > 34 && p.y < 84)).toBe(false);
    let shortest = Infinity;
    for (const r of input.rings) {
      r.forEach(([x, y], i) => {
        const [u,v] = r[(i+1)%r.length]!;
        const len = Math.hypot(u-x, v-y);
        for (const p of pts) {
          const s = ((p.x-x)*(u-x)+(p.y-y)*(v-y))/len;
          const d = s < 0 ? Math.hypot(p.x-x,p.y-y) : s > len ? Math.hypot(p.x-u,p.y-v) :
            Math.abs((p.x-x)*(v-y) - (p.y-y)*(u-x))/len;
          shortest = Math.min(shortest,d);
        }
      });
    }
    expect(shortest).toBeGreaterThanOrEqual(input.margin + input.diameter/2);
    const stones = pts.map(p => ({...p, d: opts.diameter, ss:'SS10', color:'#ffffff'}));
    expect(cutClearance4(stones,opts.gap).conflicts).toBe(0);
    expect(cutClearance4([...stones,...obstacles],bridge).conflicts).toBe(0);
    const sheets = sheetPlan(stones,290,8,bridge);
    expect(sheets.sheets.length).toBeGreaterThan(1);
    expect(sheets.sheets.flatMap(s=>s.stones)).toHaveLength(stones.length);
  });
  it('respects a maximum count across the full width and height instead of cutting the pattern short', () => {
    const result = silhouetteFill({...opts, maxCount:350, gap:bridge});
    expect(result.adjusted).toBe(true);
    expect(result.pts.length).toBeGreaterThan(240);
    expect(result.pts.length).toBeLessThanOrEqual(350);
    for(const dir of [-1,1]) expect(result.pts.some(p=> p.x*dir>65 && p.y>445)).toBe(true);
    expect(result.pts.some(p=>p.y<45)).toBe(true);
  });
  it('allows tiny disconnected islands, negative coordinates and repeating the closing vertex',()=>{
    const r: Ring = [[-90,-50],[-50,-50],[-50,50],[-90,50],[-90,-50]];
    const {pts} = silhouetteFill({...opts,rings:[r,r.map(([x,y])=>[-x,y])]});
    expect(pts.length).toBeGreaterThan(120);
    expect(pts.every(p=> Math.abs(p.x)>55 && Math.abs(p.x)<85)).toBe(true);
    expect(silhouetteFill({...opts,rings:[r],margin:35}).pts).toEqual([]);
  });
  it('keeps dense layouts within the project limit',()=>{
    const answer=silhouetteFill({...opts,diameter:2.05,gap:bridge,rings:[[[0,0],[650,0],[650,900],[0,900]]]});
    expect(answer.pts.length).toBeGreaterThan(36000);
    expect(answer.pts.length).toBeLessThanOrEqual(40000);
  });
  it('does not trust invalid profiles or contours',()=>{
    for (const invalid of [{margin:-1},{diameter:NaN},{gap:bridge-0.01},{maxCount:0},{rings:[]},{diameter:Infinity},
      {rings:[[[0,0],[0,1],[1900,10]]] as Ring[]}, {obstacles:[{x:0,y:0,d:NaN}]}])
      expect(() => silhouetteFill({...opts, ...invalid})).toThrow(RangeError);
  });
});
