import { listSvgAlphabets } from './svgAlphabetRegistry';
import { hasAlphabetSource } from './svgAlphabetPath';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CURRENT_FILE_PATH = fileURLToPath(import.meta.url);
const LOCAL_PUBLIC_RHINESTONE_LIBRARY_DIR = join(
  dirname(CURRENT_FILE_PATH),
  '../../../../public/fonts/rhinestone-library',
);

export function getSvgAlphabetLibraryRoots(): string[] {
  const roots = [
    ...(process.env.RHINESTONE_FONT_LIBRARY_DIR ?? '').split(delimiter),
    join(/* turbopackIgnore: true */ homedir(), 'Desktop', 'LETTER UTVALDA'),
    LOCAL_PUBLIC_RHINESTONE_LIBRARY_DIR,
  ];
  return roots.filter((root): root is string => typeof root === 'string' && root.length > 0);
}

export function isSvgAlphabetLibraryAvailable(): boolean {
  return listSvgAlphabets().some(definition => definition.supportedTargetStoneSizeIds.some(size => hasAlphabetSource(definition, size)));
}