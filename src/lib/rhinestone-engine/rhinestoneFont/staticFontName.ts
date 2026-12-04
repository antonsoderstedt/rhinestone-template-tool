/** The file name a rhinestone font gets in a static deployment (see scripts/build-rhinestone-font-assets.ts): one per stone size, or "any". */
export function staticRhinestoneFontFileName(fontId: string, sizeId?: string): string {
  return `${fontId}-${sizeId ?? 'any'}.otf`;
}
