import { expect, it } from 'vitest';
import { largestRowGap } from '@/src/lib/rhinestone-engine/artwork/rowGap';

const dots=Array.from({length:31},(_,i)=>({x:i*4,y:3}));
const row={points:[dots[0]!,dots[30]!],pitch:4};
it('finds a missing stone far from the first stone',()=>{
  const gap=largestRowGap([row],dots.filter((_,i)=>i!==24));
  expect(gap?.x).toBeCloseTo(96,0);
  expect(gap?.y).toBe(3);
});
it('does not flag normal spacing or a break between separate runs',()=>{
  expect(largestRowGap([row],dots)).toBeUndefined();
  expect(largestRowGap([{...row,points:dots.slice(0,8)},{...row,points:dots.slice(20)}],dots.filter((_,i)=>i<8||i>=20))).toBeUndefined();
});
