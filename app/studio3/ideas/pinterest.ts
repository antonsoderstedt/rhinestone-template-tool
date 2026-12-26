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

export function parseBoards(input: unknown): BoardLink[] {
  if (!Array.isArray(input) || input.length > boardLimit) throw Error(error);
  const seen = new Set<string>();
  return input.map((item) => {
    const url = pinterestLink(item?.url, true);
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    if (!name || name.length > 60 || !url || seen.has(url)) throw Error(error);
    seen.add(url);
    return { name, url };
  });
}

export function mergeBoards(current: BoardLink[], incoming: BoardLink[]) {
  const next = new Map(current.map((item) => [item.url, item]));
  for (const item of incoming) next.set(item.url, item);
  return parseBoards([...next.values()]);
}
