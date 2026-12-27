import { describe, expect, it } from 'vitest';
import { parseBoards, pinterestLink, mergeBoards } from '../app/studio3/ideas/pinterest';
import { boardEntry, filterBoard } from '../app/studio3/ideas/board';
import {
  techniqueLayer,
  initialTechnique,
  readTechnique,
  suggestTechnique,
} from '../app/studio3/ideas/techniques';
import { add, createProject, fills, parseProject } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { encodeProfile, parseProfile, profileFormat } from '../app/studio3/profile/file';

const link = 'https://se.pinterest.com/owner/rhinestonem%C3%B6nster/';
const saved = { name: 'Strass', url: link };
const thumb = 'data:image/png;base64,aXQ=';

describe('Pinterest bookmarks and local-only references', () => {
  it('accepts HTTPS pins and boards with Nordic characters, stripping tracking data', () => {
    expect(pinterestLink(link + '?utm_campaign=tracking#test')).toEqual(link);
    expect(pinterestLink('https://www.pinterest.com/pin/1234/?s=1')).toBe(
      'https://www.pinterest.com/pin/1234/'
    );
    expect(pinterestLink('https://pin.it/AbC1')).toBe('https://pin.it/AbC1');
    expect(parseBoards([{ ...saved, url: link + '?x=1', extra: 'ignore' }])).toEqual([saved]);
    expect(mergeBoards([saved], [{ ...saved, name: 'Ny' }])).toEqual([saved]);
  });
  it('matches approved regional aliases by path and preserves the first local shortcut', () => {
    const alias = { name: 'Ny', url: 'https://www.pinterest.com/owner/rhinestonemönster?utm_medium=pin' };
    expect(mergeBoards([saved], [alias])).toEqual([saved]);
    expect(parseBoards([saved, alias], 'local')).toEqual([saved]);
    expect(() => parseBoards([saved, alias])).toThrow();
    expect(() => mergeBoards([saved], [{ ...alias, url: link.replace('se.pinterest.com', 'example.org') }])).toThrow();
    expect(mergeBoards([saved], [{ ...saved, url: link.replace('owner', 'other') }])).toHaveLength(2);
  });
  it('rejects other domains, credentials, redirects, escapes, unsafe input and oversized files', () => {
    for (const bad of [
      'http://pinterest.com/u/x',
      'javascript:alert(1)',
      'https://pinterest.com.fake/u/x',
      'https://bad@se.pinterest.com/u/x',
      'https://pinterest.com:88/u/x',
      'https://pinterest.com/url/redirect',
      'https://pinterest.com/a/%2Ftest',
      'https://pin.it/Ab/x',
      'https://pinterest.com/pin/x/',
      'https://pinterest.com/name/board/more',
      'https://se.pinterest.com/abc/%xx',
      'https://example.org/a/x',
    ])
      expect(pinterestLink(bad)).toBeUndefined();
    for (const bad of [
      null,
      [{ name: '', url: link }],
      [{ ...saved, url: 'https://pin.it/AbC1' }],
      Array(41).fill(saved),
      [saved, saved],
    ])
      expect(() => parseBoards(bad)).toThrow();
  });
  it('preserves approved pin and recipe through optional backup without leaking into project files', () => {
    const data = {
      name: 'Krans',
      group: 'Vår',
      tags: '',
      favorite: true,
      pin: link,
      technique: initialTechnique,
    };
    const card = boardEntry(data, thumb);
    expect(filterBoard([card], 'ringar', '', false)).toHaveLength(1);
    const profile = { format: profileFormat, references: [{ ...data, file: thumb, tags: [] }] } as const;
    const restored = parseProfile(
      encodeProfile({ format: profileFormat, references: [{ ...data, file: thumb, tags: [] }] })
    );
    expect(restored).toEqual(profile);
    for (const bad of [
      { pin: 'https://example.org/a/x' },
      { technique: { ...initialTechnique, extra: -1 } },
    ]) {
      expect(() => boardEntry({ ...data, ...bad }, thumb)).toThrow();
      expect(() =>
        parseProfile(JSON.stringify({ ...profile, references: [{ ...profile.references[0], ...bad }] }))
      ).toThrow();
    }
    expect(JSON.stringify(techniqueLayer(card.technique!))).not.toContain('pinterest.com');
  });
});

describe('Reusable manual technique examples', () => {
  it('places an editable, collision-checked layer for every fill and retains its settings', () => {
    for (const style of Object.keys(fills) as (keyof typeof fills)[]) {
      const settings = { ...initialTechnique, style };
      const source = {
        ...createProject(),
        garment: { model: 'boxy' as const, tone: '#393455', size: 'L', side: 'back' as const },
        layers: [],
      };
      const pasted = { ...techniqueLayer(settings), y: 230 };
      const p = parseProject(JSON.stringify(add(source, [pasted])));
      expect(p.layers[0]).toMatchObject({ style, ss: settings.ss, kind: 'shape', width: settings.width });
      const scene = assemble(p);
      expect(scene.errors, style).toEqual([]);
      expect(scene.dots.length).toBeGreaterThan(0);
    }
  });
  it('recognises reference tags before choosing simple visual defaults', () => {
    expect(suggestTechnique('Radial example', { density: 1, detail: 0 })).toBe('rings');
    expect(suggestTechnique('Ombre', { density: 1, detail: 0 })).toBe('fadeDown');
    expect(suggestTechnique('New', { density: 0.75, detail: 0 })).toBe('hex');
    expect(suggestTechnique('New', { density: 0.08, detail: 0 })).toBe('contour');
    for (const bad of [
      { width: 9000 },
      { style: 'constructor' },
      { shape: 'toString' },
      { color: 'url()' },
      { ss: 'UNKNOWN' },
    ])
      expect(() => readTechnique({ ...initialTechnique, ...bad })).toThrow();
  });
});
