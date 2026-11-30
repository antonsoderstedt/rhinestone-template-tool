/**
 * The picture shown in the export dialog. The exported file draws every hole as a 0.05 mm hairline (that is what a cutter wants), which at
 * the size of a preview is much less than a pixel, so the preview showed an empty white box. Here the lines are made about one pixel wide
 * for the preview only; the file that is downloaded or copied is never touched.
 */

/** How many pixels wide the preview is at the most; the line is made this fraction of the longest side. */
const PREVIEW_PIXELS = 220;

export function previewSvgOf(svg: string, widthMm: number | null, heightMm: number | null): string {
  const longest = Math.max(widthMm ?? 0, heightMm ?? 0);
  if (!(longest > 0)) return svg;
  const line = Math.round((longest / PREVIEW_PIXELS) * 1.2 * 1000) / 1000;
  return svg.replace(/stroke-width="([0-9.]+)"/g, (whole, value: string) => (Number(value) < line ? `stroke-width="${line}"` : whole));
}
