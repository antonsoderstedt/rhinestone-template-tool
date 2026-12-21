/**
 * Move a flat photo sleeve point to the sleeve on the hanging GLB.
 * Add this translation in image-space mm, before mirroring the back in 3D.
 * Height includes the crop factor. Artwork size and project coordinates stay intact.
 */
export function sleeveOffset(
  kind: 'tee' | 'hoodie' | 'jeans',
  zone: string | undefined,
  width: number,
  height: number,
  crop = false,
  point?: { x: number; y: number }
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
  // The shortened GLB has a sloping cuff. A translation alone puts the
  // upper inner corners on the torso or the lower ones past the cuff.
  // Rotate rigidly in physical mm about the nominal flat panel centre,
  // keeping measured offsets and distances between stones intact.
  const a = crop ? sign * 0.32 : 0;
  const dx = point ? point.x - sign * 0.347 * width : 0;
  const dy = point ? point.y - 0.374 * flatHeight : 0;
  return {
    x: sign * ((crop ? 0.298 : 0.302) - 0.347) * width + (Math.cos(a) - 1) * dx - Math.sin(a) * dy,
    y: (crop ? 0.281 : 0.278) * height - 0.374 * flatHeight + Math.sin(a) * dx + (Math.cos(a) - 1) * dy,
  };
}
