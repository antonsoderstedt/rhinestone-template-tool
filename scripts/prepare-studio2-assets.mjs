// Private, local-only migration. Treat all input as text, never execute a JS bundle.
import { readFileSync, mkdirSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const source = process.argv[2];
if (!source) throw new Error('Provide the folder containing the local Studio 5 resources.');
const dir = resolve('public/design-library/studio2');
const take = (file, key) => {
  const prefix = 'const ' + key + '=';
  const line = readFileSync(join(source, file + '.js'), 'utf8')
    .split(/\r?\n/)
    .find((s) => s.startsWith(prefix));
  if (!line) throw new Error('Missing private resource ' + key);
  return JSON.parse(line.slice(prefix.length).replace(/;\s*$/, ''));
};
const pack = {
  wearAssets: take('wear', 'wearAssets'),
  stoneFonts: take('fonts', 'stoneFonts'),
  localSVG: take('catalog', 'localSVG'),
};
if (
  !Array.isArray(pack.localSVG) ||
  !Object.keys(pack.stoneFonts).length ||
  !Object.values(pack.wearAssets).every((v) => /^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(v))
) {
  throw new Error('Invalid Studio 5 private resource format.');
}
if (existsSync(join(dir, 'catalog.json'))) pack.catalogURL = 'design-library/studio2/catalog.json';
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'pack.tmp'), JSON.stringify(pack), { mode: 0o600 });
renameSync(join(dir, 'pack.tmp'), join(dir, 'pack.json'));
console.log(
  'Local pack ready.',
  Object.keys(pack.stoneFonts).length,
  'alphabets,',
  Object.keys(pack.wearAssets).length,
  'garment views,',
  pack.localSVG.length,
  'legacy entries.'
);
