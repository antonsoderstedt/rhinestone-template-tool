import { expect, it } from 'vitest';
import { inspectSheet, inferRows, commonBaseline, letterCuts, baselineFor } from '../src/lib/rhinestone-engine/studio3/fontAnalysis';
it('isolates light dots from a white page with a dark card', () => {
  const rgba = new Uint8ClampedArray(80 * 80 * 4).fill(255);
  for(let y=4;y<76;y++) for(let x=4;x<76;x++) {
    if(Math.hypot(x-25,y-22)>5 && Math.hypot(x-25,y-45)>5)
      rgba.fill(0,4*(80*y+x),4*(80*y+x)+3);
  }
  const scan=inspectSheet(rgba,80,80,128);
  expect(scan.dots.length).toEqual(2);
  expect(scan.dots[0].x).toEqual(25.5);
  expect(inferRows(scan.dots,scan.diameter).length).toEqual(2);
});
it('ignores descenders when estimating a common baseline',()=>{
  expect(baselineFor([{y:8},{y:8},{y:12}],2)).toEqual(9);
});
it('uses measured gaps for a narrow and a wide letter',()=>{
  expect(letterCuts([1,5,7,9,11,13].map(x=>({x,y:1})),2,15,2)).toEqual([0,3,15]);
});
it('aligns a row despite a dropped tail on Q',()=>{
  expect(commonBaseline([{x:1,y:5},{x:3,y:9},{x:6,y:5}],[0,2,4,8],2)).toEqual(6);
});
