// The canvas has its own document so its keyboard handlers, styles, focus and
// pointer capture cannot leak into other editors. Compile against this checkout's engine.
import { build } from 'esbuild';
import { readFileSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as lucide from 'lucide-react';

const out = 'public/studio-runtime';
const read = (file) => readFileSync('studio2/' + file, 'utf8');
mkdirSync(out, { recursive: true });

const icons = Object.fromEntries(
  [...new Set(read('icons.txt').trim().split(/\s+/))]
    .filter((k) => lucide[k])
    .map((k) => [
      k,
      renderToStaticMarkup(createElement(lucide[k], { size: 18, strokeWidth: 1.75, 'aria-hidden': true })),
    ])
);
const scripts = [
  'garments',
  'mask',
  'canvasGeometry',
  'art',
  'drawing',
  'canvasTools',
  'operations',
  'fonts',
  'catalog',
  'app',
  'wear',
  'projects4',
  'studio4',
  'wear4',
  'import4',
  'draw4',
  'library4',
  'production',
  'studio5',
  'fast5',
  'light5',
  'command5',
  'budget5',
  'photo5',
  'search5',
  'fusion5',
  'canvas20',
  'assistant',
  'atelierBackup',
  'atelier',
  'allOver',
  'fitting',
  'home',
];
const css = [
  'type',
  'base',
  'studio',
  'fonts',
  'catalog',
  'wear',
  'studio4',
  'draw4',
  'library4',
  'production4',
  'studio5',
  'photo5',
  'search5',
  'fusion5',
  'canvas20',
  'studio20',
  'atelier',
  'allOver',
  'fitting',
];
const join = (list, ext) =>
  list
    .map((name) => name + '.' + ext)
    .map((f) => '/* ' + f + ' */\n' + read(f))
    .join(ext === 'js' ? '\n;\n' : '\n');

const contents = [
  "import './engine.js';import {createStudioPlanner} from './planner';import {cutClearance4,cutBounds4,sheetPlan} from './check';import * as cutEngine4 from './cutEngine';import { studioClient } from '../app/editor/auto/client';",
  "import { writeCombinedStones } from './combinedStones';",
  "import { readStudioLibrary } from './privateLibrary';",
  "import { createFabricPhoto } from './fabricPhoto';",
  "import { sleeveOffset } from './fabricZones';",
  "import * as wardrobe from './wardrobe';",
  "import { solveBudget5 } from '../src/lib/rhinestone-engine/allOver/stoneBudget';",
  "import { contourClearance, silhouetteFill } from '../src/lib/rhinestone-engine/allOver/silhouetteFill';",
  "import * as atelierTransfer from './atelierTransfer';",
  "import * as atelierModel from './atelierRecipes'; import { buildMotif as buildAtelierMotif } from './atelierBuilder'; import { collection as atelierCollection } from './atelierCollection';",
  'const icons=' + JSON.stringify(icons),
  read('mount.js'),
  'async function createEditor(){',
  'const localSVG=[], stoneFonts=studioAlphabet(), wearAssets={};',
  join(scripts, 'js'),
  read('copyToStudio3.js'),
  'if (!conversionFrame()) await boot()',
  '}',
  'mountStudio(createEditor)',
].join('\n');
await build({
  stdin: { contents, sourcefile: 'studio2.js', resolveDir: process.cwd() + '/studio2' },
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  define: { 'process.env.NEXT_PUBLIC_BASE_PATH': JSON.stringify(process.env.NEXT_PUBLIC_BASE_PATH ?? '') },
  outfile: out + '/editor.js',
  legalComments: 'eof',
});
await build({
  entryPoints: ['app/editor/auto/worker.ts'],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  // The auto worker processes uploaded artwork only. Node font loading stays out of the web bundle.
  define: { 'process.env.NEXT_PUBLIC_BASE_PATH': JSON.stringify(process.env.NEXT_PUBLIC_BASE_PATH ?? '') },
  external: ['node:fs/promises'],
  outfile: out + '/auto.js',
  legalComments: 'eof',
});
writeFileSync(out + '/editor.css', join(css, 'css'));
// Keep Three.js out of the canvas startup path. The viewer imports it on first use.
await build({
  entryPoints: ['studio2/fabric3D.js'],
  bundle: true,
  platform: 'browser',
  format: 'esm',
  minify: true,
  target: 'es2022',
  outfile: out + '/fabric3D.js',
  legalComments: 'eof',
});
copyFileSync('node_modules/three/LICENSE', out + '/Three.txt');
for (const name of ['OFL', 'Lucide', 'ProductionLicenses'])
  copyFileSync('studio2/' + name + '.txt', out + '/' + name + '.txt');
copyFileSync('node_modules/color-name/LICENSE', out + '/ColorName.txt');
