import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { setFontCatalog } from '../src/lib/rhinestone-engine/textOutline/fontRegistry';
import { fontName, scripts, visibleLibrary, localDefinition } from '../app/studio3/lettering/fonts';
import { makeText } from '../app/studio3/lettering';
import { add, createProject, parseProject } from '../app/studio3/project';
import { normalizeClosedPolylines } from '../src/lib/rhinestone-engine/fill/compositeShape';
afterEach(() => setFontCatalog([], {}));
describe('Studio 3 local lettering', () => {
  it('retains unmodified font files with each licence', () => {
    const hashes = {
      allura: '9c142b2e515832c0dfc4ff8b8ea18f40314943bf937b72e2b23c4661bac14cc6',
      greatvibes: '8d509802186f1b51572531ecf313e8098f9a5bfdfaca93f0c9b34467f9982d15',
      lobster: 'd6568e697fd50cedc0be04d8aae4127fe95add607e7bff954ca88604be80c205',
      caveat: 'c8d3c5458a52f12ad42b7b3f9a8cab1f1afda6062b12623e4bc8957f00ebec16',
      pacifico: '4fd3a495c0b99e9279bc36da2bc82d827daa8eaea1974094a8ef97131acbcb03',
    };
    for (const id of Object.keys(hashes) as (keyof typeof hashes)[]) {
      const dir = 'public/studio3-fonts/' + id + '/';
      expect(
        createHash('sha256')
          .update(readFileSync(dir + scripts[id].file))
          .digest('hex'),
      ).toBe(hashes[id]);
      expect(readFileSync(dir + 'OFL.txt', 'utf8')).toContain('SIL OPEN FONT LICENSE');
    }
  });
  it('welds the script faces and preserves counters, names and exact width after saving', async () => {
    const outlines = new Set<string>();
    for (const id of Object.keys(scripts)) {
      const l = await makeText('Habibi', 142, id);
      expect(l).toMatchObject({ font: id, text: 'Habibi', width: 142 });
      expect(
        normalizeClosedPolylines(l.rings!.map((points) => ({ points, closed: true }))).some((p) => p.isHole),
      ).toBe(true);
      outlines.add(JSON.stringify(l.rings));
      const p = add({ ...createProject(), layers: [] }, [l]);
      expect(parseProject(JSON.stringify(p))).toEqual(p);
      expect(await makeText('Åsa', 112, id, 12)).toMatchObject({ font: id, text: 'Åsa' });
    }
    expect(outlines.size).toBe(5);
  });
  it('keeps visible offline catalogue faces distinct, never follows a project URL, and keeps saved contours if the face disappears', async () => {
    const data =
      'data:font/woff;base64,' + readFileSync('public/studio3-fonts/caveat/caveat.woff').toString('base64');
    setFontCatalog(
      [
        { id: 'demo-1', name: 'Min stil', url: data },
        { id: 'hidden', name: 'Dold', hidden: true },
        { id: 'external', name: 'External', url: 'https://example.org/f.woff' },
        { id: 'cross', name: 'Cross', url: '//example.org/f.woff' },
      ],
      {},
    );
    expect(visibleLibrary()).toEqual({ 'local:demo-1': 'Min stil' });
    expect(fontName('local:demo-1')).toBe('Min stil');
    expect(() => localDefinition('local:external')).toThrow();
    const layer = await makeText('Sara', 86, 'local:demo-1');
    const p = add({ ...createProject(), layers: [] }, [layer]);
    setFontCatalog([], {});
    expect(parseProject(JSON.stringify(p))).toEqual(p);
    await expect(makeText('Anna', 86, layer.font)).rejects.toThrow(/bibliotek/i);
    expect(() =>
      parseProject(JSON.stringify({ ...p, layers: [{ ...p.layers[0], font: 'local:../../bad' }] })),
    ).toThrow();
  });
});
