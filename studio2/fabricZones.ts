/**
 * Shift a flat photo sleeve centre to the sleeve on the hanging GLB.
 * Add this translation in image-space mm, before mirroring the back in 3D.
 * Height includes the crop factor. Artwork size and project coordinates stay intact.
 */
export function sleeveOffset(
  kind: 'tee' | 'hoodie' | 'jeans',
  zone: string | undefined,
  width: number,
  height: number,
  crop = false
): { x: number; y: number } {
  if (kind === 'jeans' || (zone !== 'armL' && zone !== 'armR')) return { x: 0, y: 0 };
  const sign = zone === 'armL' ? -1 : 1;
  // Centres are fractions of the garment dimensions used by wearCalc.
  // Choose the overlap of the two sleeve silhouettes so either camera
  // sees the same placement, even on the asymmetrical hoodie.
  if (kind === 'hoodie') return { x: sign * (0.238 - 0.318) * width, y: 0 };

  // The short tee's flat photo crops the hem only. Its flat sleeve centre
  // is still measured against the original height, unlike the shortened GLB.
  const flatHeight = crop ? height / 0.74 : height;
  return {
    x: sign * ((crop ? 0.279 : 0.293) - 0.347) * width,
    y: (crop ? 0.25 : 0.27) * height - 0.374 * flatHeight,
  };
}
