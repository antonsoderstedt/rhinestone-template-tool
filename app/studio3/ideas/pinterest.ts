export type BoardLink = { name: string; url: string };
export const boardStorageKey = 'studio3.pinterest.links.v1';
const boardLimit = 40;
const error =
  'Välj en lista med upp till 40 unika Pinterest-tavlor. Varje tavla behöver ett namn och en länk.';

/** Return a canonical external link only. No requests, embeds, account credentials or tracking parameters. */
export function pinterestLink(input: unknown, boardOnly = false): string | undefined {
  if (typeof input !== 'string' || input.length > 2048 || !/^https:\/\//i.test(input.trim())) return;
  try {
    const url = new URL(input.trim());
    if (url.username || url.password || url.port) return;
    if (!boardOnly && url.hostname === 'pin.it' && /^\/[a-z0-9_-]+\/?$/i.test(url.pathname))
      return url.origin + url.pathname;
    if (!/^(?:(?:www|[a-z]{2})\.)?pinterest\.com$/.test(url.hostname)) return;
    const path = decodeURIComponent(url.pathname);
    const board =
      /^\/[a-zA-Z0-9_.-]+\/[\p{L}\p{N}_.-]+\/?$/u.test(path) &&
      !/^\/(?:pin|url|redirect|out|login|oauth|search|settings|business|ideas)\//i.test(path);
    const pin = !boardOnly && /^\/pin\/\d+\/?$/.test(path);
    if (!board && !pin) return;
    return url.origin + encodeURI(path.replace(/\/?$/, '/'));
  } catch {
    return;
  }
}

// Use only after pinterestLink has validated and normalized the board URL.
// Regional hosts point to the same owner and board. Keep the user's own URL.
export const boardKey = (url: string) => new URL(url).pathname;

export function parseBoards(input: unknown, source: 'file' | 'local' = 'file'): BoardLink[] {
  if (!Array.isArray(input) || input.length > boardLimit) throw Error(error);
  const seen = new Map<string, BoardLink>();
  for (const item of input) {
    const url = pinterestLink(item?.url, true);
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    if (!name || name.length > 60 || !url) throw Error(error);
    const key = boardKey(url);
    // Older installations could already have stored both regional aliases.
    if (seen.has(key)) {
      if (source === 'local') continue;
      throw Error(error);
    }
    seen.set(key, { name, url });
  }
  return [...seen.values()];
}

export function mergeBoards(current: BoardLink[], incoming: BoardLink[]) {
  const next = new Map(parseBoards(current, 'local').map((item) => [boardKey(item.url), item]));
  for (const item of parseBoards(incoming)) {
    const key = boardKey(item.url);
    if (!next.has(key)) next.set(key, item);
  }
  return parseBoards([...next.values()]);
}
