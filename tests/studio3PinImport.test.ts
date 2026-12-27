import { expect, it, vi } from 'vitest';
import { prepareBatch, pinId, parsePinList } from '../app/studio3/ideas/pinImport';

const pin = 'https://se.pinterest.com/pin/123456/';
const board = 'https://www.pinterest.com/art/ideas/';
const row = { file: 'prickar.png', url: pin + '?source=live', group: 'Prickar', tags: ['mjuk', 'grafisk'] };

it('imports only local files, matches names, strips tracking and keeps shared board sources', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch');
  try {
    const first = new File(['a'], 'prickar.png'),
      second = new File(['b'], 'b.jpg');
    const json = new File([JSON.stringify([{ file: second.name, url: board }, row])], 'pins.json');
    const files = await prepareBatch([first, second, json], '');
    expect(files[0].fields).toMatchObject({ pin, group: 'Prickar', tags: 'mjuk, grafisk' });
    expect(files[1].fields.pin).toBe(board);
    expect((await prepareBatch([first, second], board)).map((i) => i.fields.pin)).toEqual([board, board]);
    expect(pinId(pin)).toBe(pinId('https://www.pinterest.com/pin/123456'));
    expect(pinId(board)).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
    await expect(prepareBatch([first, second], pin)).rejects.toThrow();
  } finally {
    fetch.mockRestore();
  }
});
it('refuses ambiguous names, files outside the selection, external addresses and malformed lists', () => {
  expect(() => parsePinList([row, row], [row.file, row.file])).toThrow();
  expect(() => parsePinList([row], ['other'])).toThrow();
  expect(() => parsePinList([{ ...row, file: '../a.png' }], ['../a.png'])).toThrow();
  expect(() => parsePinList([{ ...row, url: 'https://other.com/path/' }], [row.file])).toThrow();
  expect(() => parsePinList([{ ...row, tags: 'item' }], [row.file])).toThrow();
});
