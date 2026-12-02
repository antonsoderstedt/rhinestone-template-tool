import { describe, expect, it } from 'vitest';
import { crc32, createZip } from '../src/lib/rhinestone-engine/export/zipStore';

const enc = new TextEncoder();

describe('the ZIP writer', () => {
  it('has the standard CRC-32 of a known text', () => {
    expect(crc32(enc.encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('writes a file whose directory lists every entry with the right size, offset and content', () => {
    const files = [
      { name: 'a.svg', data: enc.encode('<svg/>') },
      { name: 'räv.dxf', data: enc.encode('0\nEOF\n') },
      { name: 'empty.txt', data: new Uint8Array() },
    ];
    const zip = createZip(files);
    const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    const end = zip.length - 22;
    expect(v.getUint32(end, true)).toBe(0x06054b50);
    expect(v.getUint16(end + 10, true)).toBe(3);
    let at = v.getUint32(end + 16, true);
    for (const file of files) {
      expect(v.getUint32(at, true)).toBe(0x02014b50);
      const size = v.getUint32(at + 24, true);
      const nameLength = v.getUint16(at + 28, true);
      const local = v.getUint32(at + 42, true);
      expect(size).toBe(file.data.length);
      expect(v.getUint32(at + 16, true)).toBe(crc32(file.data));
      expect(new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength))).toBe(file.name);
      // the local header points at the same bytes
      expect(v.getUint32(local, true)).toBe(0x04034b50);
      const dataAt = local + 30 + v.getUint16(local + 26, true);
      expect(Array.from(zip.subarray(dataAt, dataAt + size))).toEqual(Array.from(file.data));
      at += 46 + nameLength;
    }
  });

  it('gives the same bytes for the same files', () => {
    const files = [{ name: 'x', data: enc.encode('hello') }];
    expect(Array.from(createZip(files))).toEqual(Array.from(createZip(files)));
  });

  it('is a ZIP the system unzip accepts', async () => {
    const { execFileSync } = await import('node:child_process');
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'zip-'));
    writeFileSync(join(dir, 'a.zip'), createZip([{ name: 'a.svg', data: enc.encode('<svg/>') }, { name: 'b.txt', data: enc.encode('hi') }]));
    try {
      expect(execFileSync('unzip', ['-t', join(dir, 'a.zip')]).toString()).toMatch(/No errors detected/);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; // no unzip on this machine: the structure test above still holds
    }
  });
});
