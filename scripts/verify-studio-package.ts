/** Run against the staged artifact (never the source checkout) before publication. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { makeCatalogRow } from '../studio2/catalogEntry';
import { listRhinestoneFonts } from '../src/lib/rhinestone-engine/rhinestoneFont/rhinestoneFontRegistry';
import { staticRhinestoneFontFileName } from '../src/lib/rhinestone-engine/rhinestoneFont/staticFontName';
import { listSvgAlphabets } from '../src/lib/rhinestone-engine/svgAlphabet/svgAlphabetRegistry';
import { verifyStudio3 } from './private-release';

const root = resolve(process.argv[2] || 'out');
const mode = process.argv[3];
verifyStudio3(root, mode === '--private', (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/$/, ''));
function check(value: unknown, detail: string): asserts value {
  if (!value) throw Error('Studio package check failed: ' + detail);
}
function file(name: string) {
  const full = resolve(root, name);
  check(full.startsWith(root + sep) && statSync(full).isFile() && statSync(full).size > 0, name);
  return full;
}
const json = (name: string) => JSON.parse(readFileSync(file(name), 'utf8'));
const editorEntries = ['index.html', 'rhinestone/index.html', 'rhinestone/studio/index.html'];
for (const name of [
  ...editorEntries,
  'workspace/index.html',
  'rhinestone/recover/index.html',
  'studio-runtime/editor.js',
  'studio-runtime/editor.css',
  'studio-runtime/auto.js',
  'studio-runtime/fabric3D.js',
])
  file(name);
// These unmodified static artifacts must be the ones built for this revision.
// A nonempty bundle and even a valid GLB can still be the wrong files.
function matchingAsset(name: string) {
  const data = readFileSync(file(name));
  check(data.equals(readFileSync(resolve('public', name))), name + ' differs from build');
  return data;
}
matchingAsset('studio-runtime/fabric3D.js');
for (const name of ['models/tee-real.glb', 'models/hoodie-real.glb']) {
  const data = matchingAsset(name);
  check(
    data.length >= 20 &&
      data.toString('ascii', 0, 4) === 'glTF' &&
      data.readUInt32LE(4) === 2 &&
      data.readUInt32LE(8) === data.length &&
      data.toString('ascii', 16, 20) === 'JSON',
    name + ' header'
  );
  const end = 20 + data.readUInt32LE(12);
  const manifest = JSON.parse(data.toString('utf8', 20, end));
  check(
    manifest.meshes?.some((m: { primitives?: unknown[] }) => m.primitives?.length) &&
      end + 8 < data.length &&
      data.toString('ascii', end + 4, end + 8) === 'BIN\0' &&
      end + 8 + data.readUInt32LE(end) === data.length,
    name + ' mesh'
  );
}
const designs = 'design-library/';
const fonts = 'font-library/';
if (mode === '--public') {
  for (const dir of [
    designs,
    fonts,
    'fonts/rhinestone',
    'fonts/rhinestone-library',
    'fonts/workspace-installed',
  ])
    check(!existsSync(resolve(root, dir)), 'private path ' + dir);
  const base = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/$/, '');
  for (const name of editorEntries) {
    const entry = readFileSync(file(name), 'utf8');
    check(entry.includes('src="' + base + '/_next/static/'), 'incorrect base path for ' + name);
  }
  console.log('Public package verified.');
} else {
  check(mode === '--private', 'expected --private or --public');
  const index = json(designs + 'index.json');
  const pack = json(designs + 'studio2/pack.json');
  check(pack.catalogURL === designs + 'studio2/catalog.json', 'catalog URL');
  const catalog = json(pack.catalogURL);
  check(
    index.version === 1 &&
      catalog.version === 1 &&
      index.designs.length > 0 &&
      catalog.designs.length === index.designs.length,
    'inconsistent design counts'
  );
  const ids = new Set<string>();
  for (const [i, entry] of index.designs.entries()) {
    check(
      !ids.has(entry.id) && /^d\/[a-z0-9_-]+\.json$/i.test(entry.file),
      'invalid design reference ' + entry.id
    );
    ids.add(entry.id);
    const row = makeCatalogRow(entry, json(designs + entry.file));
    check(
      isDeepStrictEqual(JSON.parse(JSON.stringify(row)), catalog.designs[i]),
      'stale catalog row ' + entry.id
    );
  }
  // One of the 127 original aliases has only embedded geometry. Older
  // projects must still resolve it even if no V1 source file exists.
  check(Array.isArray(pack.localSVG) && pack.localSVG.length >= 127, 'incomplete legacy aliases');
  const keys = new Set<string>();
  const files = new Set<string>();
  for (const [key, name, , , ss, length, source, encoded] of pack.localSVG) {
    check(typeof key === 'string' && /^[a-z0-9_-]+$/i.test(key) && !keys.has(key), 'invalid alias ' + key);
    check(typeof source === 'string' && !!source && !files.has(source), 'invalid alias source for ' + key);
    check(
      name && /^SS\d+$/.test(ss) && Number.isFinite(length) && length > 0,
      'invalid alias metadata ' + key
    );
    const bytes = Buffer.from(encoded, 'base64');
    check(
      bytes.length > 0 && bytes.length % 3 === 0 && bytes.toString('base64') === encoded,
      'alias geometry ' + key
    );
    keys.add(key);
    files.add(source);
  }
  for (const name of ['jeans', 'flare', 'tee-front', 'tee-back', 'hoodie-front', 'hoodie-back'])
    check(/^data:image\/webp;base64,.+/.test(pack.wearAssets[name]), 'garment ' + name);
  const alphabetIds = Object.keys(pack.stoneFonts);
  check(
    alphabetIds.some((id) => id.startsWith('stencil-')),
    'stencils'
  );
  for (const id of alphabetIds) {
    const glyphs = Object.values(pack.stoneFonts[id].g);
    check(
      glyphs.length &&
        glyphs.every(
          (g) =>
            typeof g === 'string' &&
            g.length &&
            Buffer.from(g, 'base64').length % 5 === 0 &&
            Buffer.from(g, 'base64').toString('base64') === g
        ),
      'alphabet ' + id
    );
  }
  const ordinary = json(fonts + 'catalog.json').fonts;
  check(ordinary.length, 'empty font catalog');
  for (const font of ordinary) {
    check(
      /^[\w-]+$/.test(font.id) && statSync(file(fonts + 'f/' + font.id + '.woff')).size === font.bytes,
      font.id
    );
  }
  for (const font of listRhinestoneFonts()) {
    if (font.fontId === 'test-fixture') continue;
    check(alphabetIds.includes('otf-' + font.fontId), 'missing alphabet ' + font.fontId);
    for (const size of font.supportedTargetStoneSizeIds)
      file(fonts + 'rhinestone/' + staticRhinestoneFontFileName(font.fontId, size));
  }
  for (const alphabet of listSvgAlphabets()) {
    for (const size of alphabet.supportedTargetStoneSizeIds) {
      const glyphs = json(fonts + 'alphabets/' + alphabet.alphabetId + '-' + size + '.json');
      const { uppercase, lowercase, digits, swedish } = alphabet.characterCoverage;
      const expected =
        (uppercase ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : '') +
        (lowercase ? 'abcdefghijklmnopqrstuvwxyz' : '') +
        (digits ? '0123456789' : '') +
        (swedish ? 'ÅÄÖåäö' : '');
      for (const c of expected)
        check(
          typeof glyphs[c] === 'string' &&
            /<svg\b/i.test(glyphs[c]) &&
            /<(?:circle|ellipse|path|use)\b/i.test(glyphs[c]),
          alphabet.alphabetId + '-' + size + ' missing glyph ' + c
        );
    }
  }
  console.log('Private package verified.', {
    designs: ids.size,
    alphabets: alphabetIds.length,
    fonts: ordinary.length,
  });
}
