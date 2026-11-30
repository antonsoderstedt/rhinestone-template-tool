import { describe, expect, it } from 'vitest';
import { aspectRatioOf, linkedSize, sizeWhenLocking } from '../app/editor/controls/linkedSize';

const current = { widthMm: 97.6, heightMm: 27.9 };

describe('width and height with the ratio locked', () => {
  it('a new width gives the matching height, from the artwork\'s own proportions (the owner typed 200 and the old height kept the artwork small)', () => {
    const ratio = aspectRatioOf({ widthMm: 97.6, heightMm: 27.9 }, 97.6, 27.9);
    expect(ratio).toBeCloseTo(0.2859, 4);
    expect(linkedSize('width', 200, { widthMm: 200, heightMm: 45.7 }, true, ratio)).toEqual({ targetWidthMm: 200, targetHeightMm: 57.2 });
  });

  it('a new height gives the matching width', () => {
    expect(linkedSize('height', 50, current, true, 0.25)).toEqual({ targetWidthMm: 200, targetHeightMm: 50 });
  });

  it('with the lock off only the edited box changes', () => {
    expect(linkedSize('width', 200, current, false, 0.25)).toEqual({ targetWidthMm: 200, targetHeightMm: 27.9 });
    expect(linkedSize('height', 40, current, false, 0.25)).toEqual({ targetWidthMm: 97.6, targetHeightMm: 40 });
  });

  it('an empty or odd entry, or an unknown ratio, changes only the edited box', () => {
    expect(linkedSize('width', '', current, true, 0.25)).toEqual({ targetWidthMm: '', targetHeightMm: 27.9 });
    expect(linkedSize('width', 0, current, true, 0.25)).toEqual({ targetWidthMm: 0, targetHeightMm: 27.9 });
    expect(linkedSize('width', 120, current, true, null)).toEqual({ targetWidthMm: 120, targetHeightMm: 27.9 });
    expect(linkedSize('width', 120, current, true, 0)).toEqual({ targetWidthMm: 120, targetHeightMm: 27.9 });
  });

  it('the ratio is the measured one when there is one, else the two boxes, else unknown', () => {
    expect(aspectRatioOf({ widthMm: 100, heightMm: 50 }, 10, 10)).toBe(0.5);
    expect(aspectRatioOf(null, 100, 25)).toBe(0.25);
    expect(aspectRatioOf(undefined, '', 25)).toBeNull();
    expect(aspectRatioOf({ widthMm: 0, heightMm: 0 }, '', '')).toBeNull();
  });

  it('turning the lock on makes the height fit the width', () => {
    expect(sizeWhenLocking({ widthMm: 200, heightMm: 45.7 }, 0.2859)).toEqual({ targetWidthMm: 200, targetHeightMm: 57.2 });
    expect(sizeWhenLocking({ widthMm: '', heightMm: 45.7 }, 0.2859)).toEqual({ targetWidthMm: '', targetHeightMm: 45.7 });
  });
});
