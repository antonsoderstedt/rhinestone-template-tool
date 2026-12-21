// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';

// jsdom has an SVG DOM, but lacks matrix operations. These fixtures contain
// no transforms. The browser test also exercises transformed groups.
const parse = runInNewContext(readFileSync('studio2/import4.js', 'utf8') + '\nsvgInput4', {
  document,
  DOMParser,
  getComputedStyle,
  DOMMatrix: class {
    a = 1;
    b = 0;
    c = 0;
    d = 1;
  },
  DOMPoint: class {
    constructor(
      public x: number,
      public y: number
    ) {}
    matrixTransform() {
      return this;
    }
  },
});
const svg = (body: string) =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="50mm" viewBox="0 0 100 50">' + body + '</svg>';
const hole = (props = '') => '<circle cx="10" cy="21" r="1.27" ' + props + '/>';

it('resolves inherited colour, CSS overrides, stroke-only artwork and stone metadata', () => {
  const parent = document.body.innerHTML;
  const result = parse(
    svg(
      hole('fill="#f00"') +
        hole('fill="#0f0"') +
        hole('fill="#123" style="fill:blue"') +
        hole('fill="none" stroke="#22ad34"') +
        '<g style="color:rgb(8, 177, 24);fill:currentColor">' +
        hole() +
        '</g>' +
        hole('data-stone-colour="#cafe88" fill="none" stroke="black" stroke-width="0.05"')
    )
  );
  expect(result.holes.map((p: unknown[]) => p[2])).toEqual([
    '#ff0000',
    '#00ff00',
    '#0000ff',
    '#22ad34',
    '#08b118',
    '#cafe88',
  ]);
  expect(document.body.innerHTML).toBe(parent);
});

it('omits hidden circles and invisible layers while respecting child visibility overrides', () => {
  const result = parse(
    svg(
      hole('opacity="0"') +
        hole('style="visibility:hidden"') +
        hole('fill="#fa30"') +
        hole('fill="none" stroke="blue" stroke-width="0"') +
        hole('fill-opacity="0" stroke-opacity="0" stroke="red"') +
        '<g style="display:none">' +
        hole('display="inline"') +
        '</g>' +
        '<g opacity="0%"><g>' +
        hole() +
        '</g></g>' +
        '<g visibility="hidden">' +
        hole() +
        hole('visibility="visible" fill="#abc"') +
        '</g>' +
        hole('fill="transparent" stroke="#def"')
    )
  );
  expect(result.hidden).toBe(8);
  expect(result.holes.map((p: unknown[]) => p[2])).toEqual(['#aabbcc', '#ddeeff']);
});

it('resolves currentColor on the color property from the parent, including transparent', () => {
  const shape = hole('color="currentColor" fill="currentColor"');
  const result = parse(svg('<g color="transparent">' + shape + '</g><g color="#ffee55">' + shape + '</g>'));
  expect(result.hidden).toBe(1);
  expect(result.holes.map((p: unknown[]) => p[2])).toEqual(['#ffee55']);
});

it('pauses exact hole import of an ambiguous file rather than taking a partial list', () => {
  for (const unsupported of [
    '<style>circle{display:none}</style>',
    hole('fill="url(#ink)"'),
    hole('style="fill:var(--ink)"'),
    hole('style="transform:translate(1px,0)"'),
    '<g style="scale:0">' + hole() + '</g>',
    '<g style="stroke-dasharray:0 100">' + hole('fill="none" stroke="#009900"') + '</g>',
    '<g stroke-dasharray="0 100">' + hole('fill="none" stroke="red"') + '</g>',
    '<g font-size="0" stroke-width="1em">' + hole('fill="none" stroke="#009900"') + '</g>',
    '<g style="font-size:0;stroke-width:1ex">' + hole('fill="none" stroke="#009900"') + '</g>',
    '<desc>' + hole() + '</desc>',
    '<g xmlns="urn:other">' + hole() + '</g>',
    '<circle cx="30" cy="21" rx="1.27" ry="1.27"/>',
    '<ellipse cx="30" cy="21" r="1.27"/>',
    hole('systemLanguage="zz"'),
    '<g requiredExtensions="urn:unsupported">' + hole() + '</g>',
    hole('requiredFeatures="urn:unsupported"'),
    hole('style="translate:10px 0"'),
    hole('style="rotate:20deg"'),
    hole('style="offset-path:path(\'M0 0 H20\')"'),
    '<g style="content-visibility:hidden">' + hole() + '</g>',
    '<g>' + hole() + '<animateMotion path="M0,0 L20,0" dur="1s"/></g>',
    '<g mask="url(#mask)">' + hole() + '</g>',
    '<g opacity="0">' + hole() + '</g>',
  ]) {
    const result = parse(svg((unsupported.includes('opacity="0"') ? '' : hole()) + unsupported));
    expect(result.holes).toEqual([]);
    expect(result.error).toBeTruthy();
  }
});
