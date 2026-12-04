/**
 * Copies the rhinestone font files (the ones in the registry that live on the owner's machine) into a folder of a static
 * deployment, as <fontId>-<SS6|SS10|any>.otf, so the browser can fetch them where the /api/rhinestone-fonts route does not exist.
 * Used by scripts/deploy-private.sh --with-libs. Usage: tsx scripts/build-rhinestone-font-assets.ts <outputFolder>
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { listRhinestoneFonts } from '../src/lib/rhinestone-engine/rhinestoneFont/rhinestoneFontRegistry';
import { resolveRhinestoneFontFilePath } from '../src/lib/rhinestone-engine/rhinestoneFont/fontLibraryPath';
import { staticRhinestoneFontFileName } from '../src/lib/rhinestone-engine/rhinestoneFont/staticFontName';

const outDir = process.argv[2];
if (!outDir) {
  console.error('Usage: tsx scripts/build-rhinestone-font-assets.ts <outputFolder>');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
let copied = 0;
const missing: string[] = [];
for (const font of listRhinestoneFonts()) {
  if (font.fontId === 'test-fixture') continue;
  let found = 0;
  for (const size of ['SS6', 'SS10', undefined] as const) {
    if (size && !font.supportedTargetStoneSizeIds.includes(size)) continue;
    const path = resolveRhinestoneFontFilePath(font, size);
    if (!path) continue;
    copyFileSync(path, join(outDir, staticRhinestoneFontFileName(font.fontId, size)));
    copied++;
    found++;
  }
  if (found === 0) missing.push(font.fontId);
}
console.log(`Rhinestone fonts: ${copied} files copied${missing.length ? `; not found on this machine: ${[...new Set(missing)].join(', ')}` : ''}`);
