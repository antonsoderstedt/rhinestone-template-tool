import { afterEach, describe, expect, it, vi } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { add, createProject, layerBase, parseProject, shape } from '../app/studio3/project';
import { makeText } from '../app/studio3/lettering';
import { batchParts, nameArchive, prepareNames, readNames } from '../app/studio3/production/nameList';

vi.mock('../app/studio3/lettering', () => ({
  makeText: vi.fn(async (word: string, _width: number, font: string) => {
    if (word === '💎') throw Error('Typsnittet saknar 💎.');
    return layerBase('text', word, { text: word, font, rings: [shape(word === 'Stort' ? 'bolt' : 'square')] });
  }),
}));
afterEach(() => vi.clearAllMocks());

function fixture() {
  return add({ ...createProject(), layers: [], garment: { model: 'boxy', tone: '#292932', side: 'front', size: 'XL' } }, [
    layerBase('text', 'Mall', { width: 42, x: -80, y: 180, curve: 12, font: 'anton-condensed', text: 'Mall',
      pair: true, flip: true, rotation: 4, color: '#cc6622', side: 'front', material: 'vinyl', rings: [shape('heart')] }),
    layerBase('dots', 'Rygg', { y: 245, dots: [{ x: 0, y: 0, ss: 'SS6', d: 2.54, color: '#ee11ff' }] }),
  ]);
}

describe('Names for individual Studio 3 projects', () => {
  it('handles pasted names, CSV headers and quoted values without truncating data', () => {
    expect(readNames(' \nAnnie\r\nLöwe \n\nElin\nElin')).toEqual(['Annie', 'Löwe', 'Elin', 'Elin']);
    expect(readNames('\uFEFFNr;Namn;Storlek\n1;"Val, Nina";M\n2;"A ""B""";L')).toEqual(['Val, Nina', 'A "B"']);
    expect(readNames('Name,ID\nEbba,1\nLova,2')).toEqual(['Ebba', 'Lova']);
    expect(readNames('Name\tID\nBo\tA')).toEqual(['Bo']);
    for (const entry of ['\n', 'Id;Storlek\n1;XL', 'Namn;Namn\nAnna;Lina', 'Namn\n"Kim',
      'Namn,NR\n,1', 'Namn;Nr\nAnna', 'x'.repeat(70_000), Array(26).fill('Li').join('\n')]) {
      expect(() => readNames(entry)).toThrow();
    }
  });

  it('keeps the source intact and lays out all 25 rows with the chosen text attributes', async () => {
    const p = fixture();
    const copy = structuredClone(p);
    const names = Array.from({ length: 25 }, (_, i) => i < 2 ? '../Bo' : 'Namn ' + i);
    const results = await prepareNames(p, 'l1', names, new AbortController().signal);
    expect(makeText).toHaveBeenCalledTimes(25);
    expect(makeText).toHaveBeenCalledWith('../Bo', 42, 'anton-condensed', 12, 'SS6');
    expect(results).toHaveLength(25);
    expect(batchParts(results)).toHaveLength(1);
    const files = unzipSync(nameArchive(batchParts(results)[0]));
    expect(Object.keys(files)).toHaveLength(25);
    for (const [i, result] of results.entries()) {
      expect(result.error).toBeUndefined();
      expect(result.filename).toMatch(/^\d\d-[^/\\]+\.studio3\.json$/);
      const project = parseProject(strFromU8(files[result.filename]));
      expect(project.layers[0]).toEqual({ ...p.layers[0], text: names[i], name: names[i], rings: [shape('square')] });
      expect(project.layers[1]).toEqual(p.layers[1]);
      expect(project.garment).toEqual(p.garment);
      expect(result.sheets).toBe(2);
    }
    expect(p).toEqual(copy);
  });

  it('retains any font and spelling chosen by local script-aware text layout', async () => {
    const p = fixture();
    vi.mocked(makeText).mockResolvedValueOnce(
      layerBase('text', 'Löwe', { text: 'Löwe', font: 'archivo-black', rings: [shape('square')] })
    );
    const [row] = await prepareNames(p, 'l1', ['Löwe'], new AbortController().signal);
    expect(row.project?.layers[0]).toMatchObject({ text: 'Löwe', font: 'archivo-black' });
    expect(p.layers[0].font).toBe('anton-condensed');
  });

  it('separates failed rows, checks both garment sides and honours cancellation', async () => {
    const p = fixture();
    const signal = new AbortController().signal;
    const results = await prepareNames(p, 'l1', ['Elli', '💎', 'a'.repeat(65), 'Bo'], signal);
    expect(results.filter(r => r.error)).toHaveLength(2);
    expect(batchParts(results)[0]).toHaveLength(2);
    expect(() => nameArchive(results)).toThrow();
    expect(batchParts(results.map(row => ({ ...row, bytes: 20_000_000 })))).toHaveLength(2);
    p.layers[1].x = 1700;
    expect((await prepareNames(p, 'l1', ['Anna'], signal))[0].error).toMatch(/Bak/);
    p.layers[0].locked = true;
    await expect(prepareNames(p, 'l1', ['Anna'], signal)).rejects.toThrow();
    p.layers[0].locked = false;
    const controller = new AbortController();
    let calls = 0;
    await expect(prepareNames(p, 'l1', ['Li', 'Elin'], controller.signal, () => {
      calls++;
      controller.abort();
    })).rejects.toThrow();
    expect(calls).toBe(1);
  });
});
