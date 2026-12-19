import { expect, it } from 'vitest';
import { measureFontStock } from '../src/lib/rhinestone-engine/artwork/stockFontSpacing';
import { measureStoneFontSizes } from '../app/editor/stoneFontSizes';

const pair = (step:number) => [0,step].map((x,i) => ({
  id:String(i),center:{x,y:0},stoneSize:'SS10' as const,holeDiameterMm:3.429,
}));

it('suggests a larger spread for tight text and keeps measured holes intact',()=>{
  const stones=pair(4);
  expect(measureFontStock(stones,3.429,1)?.tight).toBe(false);
  const measured=measureFontStock(stones,3.8,1)!;
  expect(measured.widthMm).toBeCloseTo(7.8);
  expect(measured.heightMm).toBeCloseTo(3.8);
  expect(measured.gapMm).toBeCloseTo(.2);
  expect(measured.tight).toBe(true);
  expect(measured.next).toBe(1.08);
  expect(measureFontStock(pair(4*measured.next!),3.8,measured.next!)?.tight).toBe(false);
  expect(stones).toEqual(pair(4));
});

it('does not propose unbounded spreading for duplicate stones, excessive factors or invalid inputs',()=>{
  expect(measureFontStock(pair(0),3.429,1)?.next).toBeUndefined();
  expect(measureFontStock(pair(3),3.429,3)?.next).toBeUndefined();
  expect(measureFontStock([],3.429,1)).toBeUndefined();
  expect(measureFontStock(pair(3),NaN,1)).toBeUndefined();
  expect(measureFontStock(pair(3).slice(0,1),3.429,1)?.tight).toBe(false);
});

it('measures spacing changes and checks any recommended factor on regenerated glyphs',async()=>{
  const q={fontId:'trw-clean-stone',text:'AB',letterSpacingMm:1,lineSpacingMm:0};
  const [base] = await measureStoneFontSizes(q);
  if (!base?.widthMm) return; // Local private font is optional.
  const [spread] = await measureStoneFontSizes({...q,stoneSpacingFactor:1.2});
  expect(spread!.widthMm!).toBeGreaterThan(base.widthMm);
  const [large] = await measureStoneFontSizes({...q,holes:{SS10:4.7}});
  expect(large?.tight).toBe(true);
  expect(large?.proposal).toBeDefined();
  const [checked]=await measureStoneFontSizes({...q,holes:{SS10:4.7},stoneSpacingFactor:large!.proposal!.factor});
  expect(checked?.tight).toBe(false);
  expect(checked?.widthMm).toBe(large!.proposal!.widthMm);
});
