/**
 * Order list: what to buy, per stone size AND colour ("SS10 crystal ×420").
 *
 * Pure and deterministic. Every (size, colour) pair is bought on its own, so spare stones and whole packs are
 * worked out per line. Stones without a colour are one group ("no colour chosen"). The counts always add up to
 * the number of stones in the design.
 */

import type { StoneSizeId } from '../types/index';
import { DEFAULT_WASTE_PERCENT, MAX_WASTE_PERCENT, STONES_PER_GROSS } from './stoneEstimate';

export interface OrderStone {
  stoneSize: StoneSizeId;
  /** Hex colour of the stone, or null/undefined when the design has no colours. */
  colour?: string | null;
}

export interface OrderListOptions {
  wastePercent?: number;
  packSizeStones?: number;
  /** Names a hex colour for the list ("Crystal"); defaults to the hex itself. */
  colourLabel?: (hex: string) => string;
  /** Price of one pack per size; applies to every colour of that size. */
  pricePerPackBySize?: Partial<Record<StoneSizeId, number>>;
}

export interface OrderLine {
  stoneSize: StoneSizeId;
  colour: string | null;
  colourLabel: string;
  count: number;
  countWithSpare: number;
  packs: number;
  cost: number | null;
}

export interface OrderList {
  lines: OrderLine[];
  totalStones: number;
  totalWithSpare: number;
  totalPacks: number;
  totalCost: number | null;
  wastePercent: number;
  packSizeStones: number;
}

const NO_COLOUR = '';

export function createOrderList(stones: readonly OrderStone[], options: OrderListOptions = {}): OrderList {
  const waste = options.wastePercent !== undefined && Number.isFinite(options.wastePercent)
    ? Math.min(MAX_WASTE_PERCENT, Math.max(0, options.wastePercent))
    : DEFAULT_WASTE_PERCENT;
  const pack = options.packSizeStones !== undefined && Number.isFinite(options.packSizeStones) && options.packSizeStones >= 1
    ? Math.floor(options.packSizeStones)
    : STONES_PER_GROSS;
  const label = options.colourLabel ?? ((hex: string) => hex);
  const prices = options.pricePerPackBySize ?? {};

  const counts = new Map<string, { stoneSize: StoneSizeId; colour: string; count: number }>();
  for (const stone of stones) {
    const colour = stone.colour ? stone.colour.toLowerCase() : NO_COLOUR;
    const key = `${stone.stoneSize}|${colour}`;
    const entry = counts.get(key);
    if (entry) entry.count += 1;
    else counts.set(key, { stoneSize: stone.stoneSize, colour, count: 1 });
  }

  const lines: OrderLine[] = [...counts.values()]
    .sort((a, b) => a.stoneSize.localeCompare(b.stoneSize, undefined, { numeric: true }) || b.count - a.count || a.colour.localeCompare(b.colour))
    .map((entry) => {
      const countWithSpare = Math.ceil(Number(((entry.count * (100 + waste)) / 100).toFixed(6)));
      const packs = Math.ceil(countWithSpare / pack);
      const price = prices[entry.stoneSize];
      const hasPrice = typeof price === 'number' && Number.isFinite(price) && price >= 0;
      return {
        stoneSize: entry.stoneSize,
        colour: entry.colour === NO_COLOUR ? null : entry.colour,
        colourLabel: entry.colour === NO_COLOUR ? '' : label(entry.colour),
        count: entry.count,
        countWithSpare,
        packs,
        cost: hasPrice ? Math.round(packs * price * 100) / 100 : null,
      };
    });

  const priced = lines.filter((line) => line.cost !== null);
  return {
    lines,
    totalStones: lines.reduce((sum, line) => sum + line.count, 0),
    totalWithSpare: lines.reduce((sum, line) => sum + line.countWithSpare, 0),
    totalPacks: lines.reduce((sum, line) => sum + line.packs, 0),
    totalCost: priced.length > 0 ? Math.round(priced.reduce((sum, line) => sum + (line.cost ?? 0), 0) * 100) / 100 : null,
    wastePercent: waste,
    packSizeStones: pack,
  };
}

/** Plain text for a supplier or a note: "SS10 crystal ×420 (462 with spare, 4 packs)". */
export function orderListText(list: OrderList): string {
  const rows = list.lines.map((line) => {
    const name = line.colourLabel ? `${line.stoneSize} ${line.colourLabel}` : line.stoneSize;
    return `${name} ×${line.count} (${line.countWithSpare} with ${list.wastePercent}% spare, ${line.packs} ${line.packs === 1 ? 'pack' : 'packs'})`;
  });
  rows.push(`Total ×${list.totalStones} (${list.totalWithSpare} with spare, ${list.totalPacks} ${list.totalPacks === 1 ? 'pack' : 'packs'})`);
  return rows.join('\n');
}
