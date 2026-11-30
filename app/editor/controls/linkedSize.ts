/**
 * Width and height that follow each other while the ratio is locked.
 *
 * The generator uses the smaller of the two scales when both a width and a height are given, so a stale height silently overrides a new width.
 * With the lock on, changing one of the two therefore changes the other as well, using the artwork's own proportions.
 */

export interface LinkedSizeUpdate {
  targetWidthMm: number | '';
  targetHeightMm: number | '';
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** The artwork's height as a share of its width, from what the generator measured, else from the two fields; null when neither is usable. */
export function aspectRatioOf(measured: { widthMm: number; heightMm: number } | null | undefined, widthMm: number | '', heightMm: number | ''): number | null {
  if (measured && measured.widthMm > 0 && measured.heightMm > 0) return measured.heightMm / measured.widthMm;
  if (typeof widthMm === 'number' && typeof heightMm === 'number' && widthMm > 0 && heightMm > 0) return heightMm / widthMm;
  return null;
}

/**
 * What to store when one of the two sizes is edited. An empty box, an unknown ratio or an unlocked ratio changes only the box that was edited.
 */
export function linkedSize(
  edited: 'width' | 'height',
  value: number | '',
  current: { widthMm: number | ''; heightMm: number | '' },
  locked: boolean,
  ratio: number | null,
): LinkedSizeUpdate {
  const alone: LinkedSizeUpdate = edited === 'width'
    ? { targetWidthMm: value, targetHeightMm: current.heightMm }
    : { targetWidthMm: current.widthMm, targetHeightMm: value };
  if (!locked || ratio === null || !(ratio > 0) || typeof value !== 'number' || !(value > 0)) return alone;
  return edited === 'width'
    ? { targetWidthMm: value, targetHeightMm: round1(value * ratio) }
    : { targetWidthMm: round1(value / ratio), targetHeightMm: value };
}

/** Turning the lock on: the height is made to fit the width, so what is shown is what is made. */
export function sizeWhenLocking(current: { widthMm: number | ''; heightMm: number | '' }, ratio: number | null): LinkedSizeUpdate {
  return linkedSize('width', current.widthMm, current, true, ratio);
}
