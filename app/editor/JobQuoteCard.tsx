'use client';

import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_JOB_QUOTE_SETTINGS, createJobQuote, type JobQuote, type JobQuoteSettings, type StoneSizeId } from '@/src/lib/rhinestone-engine/index';
import { readStoneEstimateSettings, DEFAULT_STONE_ESTIMATE_SETTINGS, type StoneEstimateSettings } from '../lib/stoneEstimateSettings';
import { readJobQuoteSettings, writeJobQuoteSettings } from '../lib/jobQuoteSettings';
import { editorFieldLabelClassName, editorInputClassName } from './controls/controlStyles';
import { useT } from '../lib/i18n';
import { describeStoneColour, inkOn, stoneColourOf } from './stoneColours';

interface JobQuoteCardProps {
  stones: ReadonlyArray<{ stoneSize: StoneSizeId; metadata?: Record<string, unknown> }>;
  widthMm: number;
  heightMm: number;
}

const money = (value: number | null) => (value === null ? '—' : value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

/** The quote as plain text, for a message or an order. */
export function quoteSummary(quote: JobQuote, projectName: string): string {
  const lines = [
    `${projectName}`,
    `${quote.copies} × ${quote.stonesPerPiece} stones = ${quote.stonesInJob} stones`,
    ...quote.colours.map((c) => `${describeStoneColour(c.colour)}: ${c.stonesInJob} stones`),
    ...quote.usage.lines.map((l) => `${l.stoneSize}: ${l.packs} pack${l.packs === 1 ? '' : 's'} (${l.stonesWithSpare} stones with spare)${l.cost === null ? '' : `, ${money(l.cost)}`}`),
    `Flock: ${quote.flockAreaCm2} cm² a piece${quote.flockCost === null ? '' : `, ${money(quote.flockCost)}`}`,
    `Time: ${Math.round(quote.minutesInJob)} min${quote.labourCost === null ? '' : `, ${money(quote.labourCost)}`}`,
    quote.total === null ? 'Total: (no prices typed yet)' : `Total: ${money(quote.total)}${quote.copies > 1 ? ` (${money(quote.perPiece)} a piece)` : ''}${quote.complete ? '' : ' (incomplete: some prices are missing)'}`,
  ];
  return lines.join('\n');
}

/** What the job costs and takes: stones, flock and work, from what the owner types. Nothing is guessed: a part with no price has no cost. */
export default function JobQuoteCard({ stones, widthMm, heightMm }: JobQuoteCardProps) {
  const t = useT();
  const [settings, setSettings] = useState<JobQuoteSettings>(DEFAULT_JOB_QUOTE_SETTINGS);
  const [estimate, setEstimate] = useState<StoneEstimateSettings>(DEFAULT_STONE_ESTIMATE_SETTINGS);
  const [copied, setCopied] = useState(false);
  // start from the defaults so the server and the first client render match, then load what this browser remembers
  useEffect(() => {
    const quote = readJobQuoteSettings();
    const stoneSettings = readStoneEstimateSettings();
    queueMicrotask(() => {
      setSettings(quote);
      setEstimate(stoneSettings);
    });
  }, []);
  const update = (next: JobQuoteSettings) => {
    setSettings(next);
    writeJobQuoteSettings(next);
    setCopied(false);
  };
  const quote = useMemo(
    () => createJobQuote(stones.map((stone) => ({ stoneSize: stone.stoneSize, colour: stoneColourOf(stone) })), { widthMm, heightMm }, settings, { wastePercent: estimate.wastePercent, packSizeStones: estimate.packSizeStones, pricePerPackBySize: estimate.pricePerPackBySize }),
    [stones, widthMm, heightMm, settings, estimate],
  );

  const field = (label: string, value: number | null, onChange: (v: number | null) => void, opts: { min?: number; step?: number; unit?: string; optional?: boolean } = {}) => (
    <label className="flex flex-col gap-1.5">
      <span className={editorFieldLabelClassName}>{label}</span>
      <div className="relative">
        <input
          type="number"
          inputMode="decimal"
          min={opts.min ?? 0}
          step={opts.step ?? 1}
          value={value ?? ''}
          placeholder={opts.optional ? '—' : undefined}
          onChange={(event) => {
            const v = event.target.valueAsNumber;
            onChange(Number.isFinite(v) ? v : opts.optional ? null : (opts.min ?? 0));
          }}
          className={`${editorInputClassName} ${opts.unit ? 'pr-12' : ''}`}
          aria-label={label}
        />
        {opts.unit && <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--studio-ink-muted)]">{opts.unit}</span>}
      </div>
    </label>
  );

  if (stones.length === 0) return <p className="text-xs leading-5 text-[var(--studio-ink-muted)]">{t('Add stones to see what the job costs.')}</p>;

  return (
    <div className="space-y-3" data-testid="job-quote">
      <div className="grid grid-cols-2 gap-2">
        {field(t('Pieces'), settings.copies, (v) => update({ ...settings, copies: Math.max(1, Math.floor(v ?? 1)) }), { min: 1 })}
        {field(t('Flock price per m²'), settings.flockPricePerM2, (v) => update({ ...settings, flockPricePerM2: v }), { step: 1, optional: true })}
        {field(t('Hourly rate'), settings.hourlyRate, (v) => update({ ...settings, hourlyRate: v }), { step: 10, optional: true })}
        {field(t('Margin'), settings.marginPercent, (v) => update({ ...settings, marginPercent: v ?? 0 }), { unit: '%' })}
        {field(t('Set-up time'), settings.setupMinutes, (v) => update({ ...settings, setupMinutes: v ?? 0 }), { unit: 'min' })}
        {field(t('Minutes per 100 stones'), settings.minutesPer100Stones, (v) => update({ ...settings, minutesPer100Stones: v ?? 0 }), { step: 0.5, unit: 'min' })}
      </div>

      <dl className="space-y-1.5 rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-3 py-2 text-sm" aria-label={t('The quote')}>
        <div className="flex justify-between gap-2"><dt className="text-[var(--studio-ink-muted)]">{t('Stones in the job')}</dt><dd>{quote.stonesInJob.toLocaleString('en-US')}</dd></div>
        {quote.colours.map((c) => (
          <div key={c.colour} className="flex justify-between gap-2 pl-3 text-xs" data-testid="quote-colour-line">
            <dt className="flex items-center gap-1.5 text-[var(--studio-ink-muted)]">
              <span aria-hidden="true" className="h-3 w-3 rounded-full border border-[var(--studio-border-strong)]" style={{ backgroundColor: c.colour, color: inkOn(c.colour) }} />
              {describeStoneColour(c.colour)}
            </dt>
            <dd>{c.stonesInJob.toLocaleString('en-US')}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-2"><dt className="text-[var(--studio-ink-muted)]">{t('Packs to buy')}</dt><dd>{quote.usage.totalPacks}{quote.stoneCost === null ? '' : ` · ${money(quote.stoneCost)}`}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-[var(--studio-ink-muted)]">{t('Flock')}</dt><dd>{quote.flockAreaCm2} cm²{quote.flockCost === null ? '' : ` · ${money(quote.flockCost)}`}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-[var(--studio-ink-muted)]">{t('Time')}</dt><dd>{Math.round(quote.minutesInJob)} min{quote.labourCost === null ? '' : ` · ${money(quote.labourCost)}`}</dd></div>
        <div className="flex justify-between gap-2 border-t border-[var(--studio-border)] pt-1.5 font-semibold text-[var(--studio-ink)]" data-testid="job-quote-total"><dt>{t('Total')}</dt><dd>{money(quote.total)}</dd></div>
        {quote.copies > 1 && quote.perPiece !== null && <div className="flex justify-between gap-2 text-xs text-[var(--studio-ink-muted)]"><dt>{t('A piece')}</dt><dd>{money(quote.perPiece)}</dd></div>}
      </dl>
      {!quote.complete && <p className="text-xs leading-5 text-[var(--studio-ink-muted)]">{t('Some prices are not typed, so the total is not complete. Type the price per pack in "Stones to buy", the flock price and your hourly rate.')}</p>}
      <button
        type="button"
        onClick={() => { void navigator.clipboard?.writeText(quoteSummary(quote, 'Quote')).then(() => setCopied(true)).catch(() => setCopied(false)); }}
        className="rounded-md border border-[var(--studio-border)] px-3 py-1.5 text-xs font-semibold text-[var(--studio-ink)] hover:bg-[var(--studio-hover-overlay-soft)]"
      >
        {copied ? t('Copied') : t('Copy the quote')}
      </button>
    </div>
  );
}
