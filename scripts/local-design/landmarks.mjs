import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./landmarks.swift', import.meta.url));

// Installed Mac app bundles may ship the signed helper. On a development Mac
// use the system toolchain. No installer, download or persistent image cache.
export async function findLandmarks(png, signal) {
  if (process.platform !== 'darwin') return [];
  const compiled = fileURLToPath(new URL('./studio-landmarks', import.meta.url));
  const binary = existsSync(compiled);
  if (
    !binary &&
    !existsSync('/Library/Developer/CommandLineTools/usr/bin/swift') &&
    !existsSync(
      '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/swift'
    )
  )
    return [];
  return new Promise((resolve) => {
    const child = execFile(
      binary ? compiled : '/usr/bin/swift',
      binary ? [] : [script],
      { signal, timeout: 24000, maxBuffer: 32768 },
      (error, output) => {
        if (error) return resolve([]);
        try {
          const areas = JSON.parse(output);
          resolve(Array.isArray(areas) && areas.length <= 3 ? areas : []);
        } catch {
          resolve([]);
        }
      }
    );
    child.stdin?.on('error', () => {}); // early exit before the small PNG is fully written
    child.stdin?.end(png);
  });
}
