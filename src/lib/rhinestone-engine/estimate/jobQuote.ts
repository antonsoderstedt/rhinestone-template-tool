/**
 * What a job costs and takes: stones, flock, time (plan 2.3).
 *
 * Pure and deterministic. The engine never invents a price or a wage: everything that costs money is typed by the owner, and a part with nothing typed has no cost
 * (so a quote can be incomplete, and says so). The stones are bought for the whole job, so the spare and the packs are worked out for `copies` pieces together, not
 * piece by piece (ten pieces of 100 stones are 1,000 stones, not ten rounded-up packs).
 */

import type { StoneSizeId } from '../types/index';
import { estimateStoneUsageFromCounts, type StoneUsageEstimate, type StoneUsageInput, type StoneUsageOptions } from './stoneEstimate';

export interface JobQuoteSettings {
  /** How many pieces the job is. */
  copies: number;
  /** Price of a square metre of flock, or null when not given. */
  flockPricePerM2: number | null;
  /** Flock left round the design on the mat, each side (mm). */
  flockMarginMm: number;
  /** Minutes to set the job up once (loading the mat, the first cut, checking the first press). */
  setupMinutes: number;
  /** Minutes of cutting, weeding and setting for every 100 stones of one piece. */
  minutesPer100Stones: number;
  /** What an hour of work is worth, or null when not given. */
  hourlyRate: number | null;
  /** Added on top of the costs, in percent. */
  marginPercent: number;
}

export const DEFAULT_JOB_QUOTE_SETTINGS: JobQuoteSettings = {
  copies: 1,
  flockPricePerM2: null,
  flockMarginMm: 5,
  setupMinutes: 15,
  minutesPer100Stones: 8,
  hourlyRate: null,
  marginPercent: 0,
};

/** A stone of the job: its size, and its colour when the design has colours. */
export interface JobQuoteStone extends StoneUsageInput {
  colour?: string | null;
}

export interface JobQuote {
  copies: number;
  /** Stones of one piece, and for the whole job. */
  stonesPerPiece: number;
  stonesInJob: number;
  /** The stones to buy for the whole job (spare and whole packs). */
  usage: StoneUsageEstimate;
  /** The stones of the whole job per colour, most first; empty when no stone has a colour. */
  colours: Array<{ colour: string; stonesInJob: number }>;
  /** Flock for one piece, with the margin (cm²). */
  flockAreaCm2: number;
  /** Minutes for the whole job, and the hours. */
  minutesInJob: number;
  /** Money for the whole job: null where the owner has not typed the price. */
  stoneCost: number | null;
  flockCost: number | null;
  labourCost: number | null;
  /** The sum of the parts that have a price. */
  subtotal: number | null;
  /** The subtotal with the margin; per piece too. */
  total: number | null;
  perPiece: number | null;
  /** False when something that costs money has no price, so the total is incomplete. */
  complete: boolean;
}

const money = (value: number) => Math.round(value * 100) / 100;

function sanitized(settings: JobQuoteSettings): JobQuoteSettings {
  const nonNegative = (v: number, fallback: number) => (Number.isFinite(v) && v >= 0 ? v : fallback);
  const price = (v: number | null) => (v !== null && Number.isFinite(v) && v >= 0 ? v : null);
  return {
    copies: Number.isFinite(settings.copies) && settings.copies >= 1 ? Math.min(100_000, Math.floor(settings.copies)) : 1,
    flockPricePerM2: price(settings.flockPricePerM2),
    flockMarginMm: Math.min(200, nonNegative(settings.flockMarginMm, 5)),
    setupMinutes: Math.min(10_000, nonNegative(settings.setupMinutes, 0)),
    minutesPer100Stones: Math.min(10_000, nonNegative(settings.minutesPer100Stones, 0)),
    hourlyRate: price(settings.hourlyRate),
    marginPercent: Math.min(1000, nonNegative(settings.marginPercent, 0)),
  };
}

export function createJobQuote(
  stones: readonly JobQuoteStone[],
  designSizeMm: { widthMm: number; heightMm: number },
  rawSettings: JobQuoteSettings,
  usageOptions: StoneUsageOptions = {},
): JobQuote {
  const settings = sanitized(rawSettings);
  const { copies } = settings;
  // the stones of every piece together: the spare and the packs are for the whole job
  const sizes = new Map<StoneSizeId, number>();
  for (const stone of stones) sizes.set(stone.stoneSize, (sizes.get(stone.stoneSize) ?? 0) + 1);
  const usage = estimateStoneUsageFromCounts(new Map([...sizes].map(([size, count]) => [size, count * copies] as const)), usageOptions);

  const perColour = new Map<string, number>();
  for (const stone of stones) if (stone.colour) perColour.set(stone.colour.toLowerCase(), (perColour.get(stone.colour.toLowerCase()) ?? 0) + copies);
  const colours = [...perColour.entries()]
    .map(([colour, stonesInJob]) => ({ colour, stonesInJob }))
    .sort((a, b) => b.stonesInJob - a.stonesInJob || a.colour.localeCompare(b.colour));

  const widthMm = Number.isFinite(designSizeMm.widthMm) ? Math.max(0, designSizeMm.widthMm) : 0;
  const heightMm = Number.isFinite(designSizeMm.heightMm) ? Math.max(0, designSizeMm.heightMm) : 0;
  const flockAreaCm2 = money(((widthMm + 2 * settings.flockMarginMm) * (heightMm + 2 * settings.flockMarginMm)) / 100);
  const minutesInJob = stones.length === 0 ? 0 : money(settings.setupMinutes + copies * (stones.length / 100) * settings.minutesPer100Stones);

  const stoneCost = usage.lines.length > 0 && usage.costComplete ? usage.totalCost : null;
  // the flock is the same for every piece; a square metre is 10,000 cm²
  const flockCost = settings.flockPricePerM2 === null ? null : money((flockAreaCm2 * copies * settings.flockPricePerM2) / 10_000);
  const labourCost = settings.hourlyRate === null ? null : money((minutesInJob / 60) * settings.hourlyRate);

  const parts = [stoneCost, flockCost, labourCost];
  const priced = parts.filter((p): p is number => p !== null);
  const subtotal = priced.length > 0 ? money(priced.reduce((a, b) => a + b, 0)) : null;
  const total = subtotal === null ? null : money(subtotal * (1 + settings.marginPercent / 100));
  return {
    copies,
    stonesPerPiece: stones.length,
    stonesInJob: stones.length * copies,
    usage,
    colours,
    flockAreaCm2,
    minutesInJob,
    stoneCost,
    flockCost,
    labourCost,
    subtotal,
    total,
    perPiece: total === null ? null : money(total / copies),
    complete: stones.length > 0 && parts.every((p) => p !== null),
  };
}
