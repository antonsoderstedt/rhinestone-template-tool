// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
afterEach(() => vi.unstubAllGlobals());
import { parseProfile, profileFormat } from '../app/studio3/profile/file';
import { createBackup } from '../app/studio3/profile/transfer';
import {
  importPins,
  sourceKey,
  mergeSources,
  searchSources,
  writeSources,
  readSources,
  loadSources,
  portableSources,
} from '../app/studio3/sources/data';
import { initialTechnique } from '../app/studio3/ideas/techniques';
const csv =
  '\ufeffNr;Tavla;Källänk;Format;Tekniker;Visuell observation;Arbetsgång eller lucka;Tidsbilder\r\n' +
  '1;Studio;https://se.pinterest.com/pin/123/?track=x;Video;Ringar;"Redigera;\n""Blå""";Jämför;5\r\n' +
  '2;Studio;https://pinterest.com/pin/123/;Bild;t;Namn;;\n' +
  '3;Tryck;https://se.pinterest.com/pin/123/;Bild;t;Namn;;\n' +
  '4;Tryck;https://bad.example/;Bild;t;Namn;;\n';
it('counts complete records, aliases, separate boards and errors exactly once', () => {
  const { added, skipped, failed, total } = importPins(csv, []);
  expect([total, added.length, skipped, failed.length]).toEqual([4, 2, 1, 1]);
  expect(sourceKey(added[0])).not.toEqual(sourceKey(added[1]));
  expect(added[0].url).not.toContain('track');
  expect(searchSources(added, 'ringar bla')).toHaveLength(1);
  expect(importPins(csv, added).skipped).toBe(3);
  expect(() => importPins(csv + '1;"broken', [])).toThrow();
  expect(() => importPins('name;bad', [])).toThrow();
});
it('keeps instructions and settings independently of private stills and refuses stale writes', async () => {
  const note = {
    ...importPins(csv, []).added[0],
    technique: initialTechnique,
    frames: [{ title: 'Första', index: 3, seconds: 16.2, ref: 'secret' }],
  };
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  });
  const rows = [note];
  writeSources(rows, []);
  expect(loadSources()[0]).toEqual(note);
  const selected = {
    projects: false,
    style: false,
    workshop: false,
    favorites: false,
    references: false,
    sources: true,
  };
  await expect(createBackup(selected, [], [], () => true, [], [])).rejects.toThrow(/ändrats/);
  await expect(createBackup(selected, [], [], () => true, [], portableSources(rows))).resolves.toBeDefined();
  expect(() => writeSources([], [])).toThrow();
  expect(mergeSources(rows, [{ ...note, notes: 'ny' }])).toEqual(rows);
  const encoded = JSON.stringify({ format: profileFormat, sources: portableSources(rows) });
  expect(encoded).not.toContain('secret');
  const imported = parseProfile(encoded).sources![0];
  expect(imported.frames[0]).toEqual({ title: 'Första', index: 3, seconds: 16.2 });
  expect(imported.technique).toEqual(initialTechnique);
  expect(() => readSources([{ ...note, frames: [{ ...note.frames[0], seconds: -1 }] }])).toThrow();
  expect(() => readSources([note, note])).toThrow();
  expect(() => readSources([{ ...note, url: 'javascript:alert()' }])).toThrow();
});
