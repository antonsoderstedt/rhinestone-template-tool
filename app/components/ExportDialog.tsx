'use client';

import { previewSvgOf } from './exportPreview';
import { colourLegendOf, readSvgCircles } from '@/src/lib/rhinestone-engine/index';
import { useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, Copy, Download, Printer, X } from 'lucide-react';
import Modal from '../editor/ui/Modal';
import { createTrueSizePdf } from '@/src/lib/rhinestone-engine/index';
import { buildPrintSheetHtml, getMatFit, sanitizeExportFilename } from './exportDialogHelpers';

import { useT, useLanguage } from '../lib/i18n';
export interface ExportDialogNote {
  tone: 'warning' | 'info';
  text: string;
}

export interface ExportDialogProps {
  open: boolean;
  title: string;
  /** The exact SVG that will be downloaded. Null while it is being generated. */
  svg: string | null;
  loading?: boolean;
  error?: string | null;
  widthMm: number | null;
  heightMm: number | null;
  /** Extra facts, e.g. stone count or layer count. */
  summaryRows: { label: string; value: string }[];
  /** Design warnings shown under the preview. */
  notes?: ExportDialogNote[];
  /** Set when the material has no approved calibration profile. */
  calibration?: { needsCalibration: boolean; onCalibrate: () => void; /** One line per stone size in the design. */ perSize?: Array<{ stoneSize: string; state: 'measured' | 'verified-default' | 'unverified'; text: string }>; /** Set when the approval is old or in doubt: a new test is due (advice, never a block). */ freshnessNote?: string | null } | null;
  /** File name without extension, used as the starting value of the file name field. */
  defaultFilename: string;
  onDownload: (filename: string, options: { uncalibratedOverride: boolean }) => void;
  onClose: () => void;
  /** Vector cut lines for HTV, which has no rhinestone circles. */
  cutLinePdf?: (svg: string, sv: boolean) => Uint8Array | null;
  /**
   * Studio-specific options (e.g. HTV mirror, weed border). A function receives the calibration gate so extra downloads
   * can follow the same rule as the main one.
   */
  children?: ReactNode | ((gate: ExportDialogGate) => ReactNode);
}

export interface ExportDialogGate {
  /** False until the material is calibrated or the user has acknowledged the uncalibrated warning. */
  downloadAllowed: boolean;
  /** True when files must be marked uncalibrated. */
  uncalibrated: boolean;
}

const TITLE_ID = 'export-dialog-title';

function ExportDialogContent({
  title,
  svg,
  loading = false,
  error = null,
  widthMm,
  heightMm,
  summaryRows,
  notes = [],
  calibration = null,
  defaultFilename,
  onDownload,
  onClose,
  cutLinePdf,
  children,
}: Omit<ExportDialogProps, 'open'>) {
  const t = useT();
  const sv = useLanguage() === 'sv';
  const measure = (value: number) => value.toLocaleString(sv ? 'sv-SE' : 'en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const [exportError, setExportError] = useState<string | null>(null);
  const [filename, setFilename] = useState(defaultFilename);
  const [acknowledged, setAcknowledged] = useState(false);
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');

  const needsCalibration = Boolean(calibration?.needsCalibration);
  const matFit = widthMm !== null && heightMm !== null ? getMatFit(widthMm, heightMm) : null;
  // how many holes of each stone colour (none listed when the file has no colours)
  const legend = useMemo(() => (svg ? colourLegendOf(readSvgCircles(svg)?.circles ?? []) : []), [svg]);
  const previewSrc = svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(previewSvgOf(svg, widthMm, heightMm))}` : null;
  const sanitizedFilename = sanitizeExportFilename(filename, defaultFilename || 'design');
  const downloadFilename = needsCalibration && !/-uncalibrated\.svg$/i.test(sanitizedFilename)
    ? sanitizedFilename.replace(/\.svg$/i, '-uncalibrated.svg')
    : sanitizedFilename;
  const gateOpen = !needsCalibration || acknowledged;
  const canDownload = Boolean(svg) && !loading && !error && gateOpen;
  const copySvg = async () => {
    if (!svg) return;
    try {
      await navigator.clipboard.writeText(svg);
      setCopied('copied');
    } catch {
      setCopied('failed');
    }
  };
  // Prints the exported SVG at true size, with a 50 mm square to check the scale (also how to get a PDF).
  const printTrueSize = () => {
    if (!svg || widthMm === null || heightMm === null) return;
    setExportError(null);
    const html = buildPrintSheetHtml(svg, { widthMm, heightMm }, downloadFilename, sv);
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    const opened = window.open(url, '_blank');
    // The page prints itself when it has loaded; the address is released afterwards.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    if (!opened) setExportError(sv ? 'Utskriftsfönstret blockerades. Tillåt popupfönster och försök igen.' : 'Print window blocked. Allow pop-ups and try again.');
  };
  // A real PDF at true size (vector circles, 50 mm check square, colour legend); the SVG stays the main export.
  const downloadPdf = () => {
    if (!svg) return;
    setExportError(null);
    try {
      const bytes = cutLinePdf ? cutLinePdf(svg, sv) : createTrueSizePdf(svg, { title: downloadFilename });
      if (!bytes) throw new Error('No PDF geometry');
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = downloadFilename.replace(/\.svg$/i, '.pdf');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setExportError(sv ? 'Det gick inte att skapa PDF-filen. Välj Skriv ut i verklig storlek och spara som PDF.' : 'Could not create the PDF. Choose Print true size and save as PDF.');
    }
  };
  const extra = typeof children === 'function' ? children({ downloadAllowed: gateOpen, uncalibrated: needsCalibration }) : children;

  const matToneClass = matFit?.status === 'fits-12x12'
    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
    : 'border-amber-500/30 bg-amber-500/10 text-amber-200';

  return (
    <div
      role="document"
      className="flex max-h-[90vh] w-[min(42rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
    >
      <div className="flex items-center justify-between gap-4 border-b border-zinc-800 px-5 py-4">
        <h2 id={TITLE_ID} className="text-base font-semibold text-white">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-2 text-zinc-400 transition hover:bg-zinc-900 hover:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
          aria-label={t('Close export dialog')}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-5 md:grid-cols-[1fr_1fr]">
        <div className="flex flex-col gap-3">
          <div
            className="flex h-56 items-center justify-center overflow-hidden rounded-xl border border-zinc-800 bg-white p-3"
            data-testid="export-preview"
          >
            {loading && <span className="text-sm text-zinc-700">{sv ? 'Förbereder förhandsvisning…' : 'Preparing preview…'}</span>}
            {!loading && error && <span className="text-center text-sm text-red-600">{error}</span>}
            {!loading && !error && previewSrc && (
              // eslint-disable-next-line @next/next/no-img-element -- inline SVG data URL preview of the exact export
              <img src={previewSrc} alt={t('Preview of the exported SVG')} className="max-h-full max-w-full object-contain" />
            )}
          </div>
          {cutLinePdf && (
            <p className="text-xs leading-5 text-zinc-300">{sv
              ? 'PDF visar skärlinjerna i verklig storlek. Skriv ut i 100 % och mät kontrollrutan på 50 mm. Använd SVG i skärmaskinen.'
              : 'The PDF shows true-size cut lines. Print at 100% and measure the 50 mm check square. Use the SVG for cutting.'}</p>
          )}
          {legend.length > 0 && (
            <ul aria-label={t('Stone colours in this file')} className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-300" data-testid="export-legend">
              {legend.map(([colour, count]) => (
                <li key={colour} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-3 w-3 rounded-full border border-zinc-600" style={{ backgroundColor: colour }} />
                  <span className="font-mono">{colour}</span>
                  <span>× {count}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs leading-5 text-zinc-400">
            {t('Preview of the exact file you will download. It is a vector SVG sized in millimetres.')}
          </p>
        </div>

        <div className="flex flex-col gap-4 text-sm text-zinc-300">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <div>
              <dt className="text-xs uppercase tracking-wide text-zinc-400">{t('Width')}</dt>
              <dd className="text-sm font-semibold text-white">{widthMm !== null ? `${measure(widthMm)} mm` : '—'}{widthMm !== null && <span className="ml-1 text-xs font-normal text-zinc-400">({measure(widthMm / 25.4)} in)</span>}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-zinc-400">{t('Height')}</dt>
              <dd className="text-sm font-semibold text-white">{heightMm !== null ? `${measure(heightMm)} mm` : '—'}{heightMm !== null && <span className="ml-1 text-xs font-normal text-zinc-400">({measure(heightMm / 25.4)} in)</span>}</dd>
            </div>
            {summaryRows.map((row) => (
              <div key={row.label}>
                <dt className="text-xs uppercase tracking-wide text-zinc-400">{t(row.label)}</dt>
                <dd className="text-sm font-semibold text-white">{row.value}</dd>
              </div>
            ))}
          </dl>

          {matFit && matFit.status !== 'unknown' && (
            <p className={`rounded-lg border px-3 py-2 text-xs ${matToneClass}`} data-testid="export-mat-fit">
              {!sv ? matFit.message : matFit.status === 'fits-12x12' ? 'Ryms på en matta på 12 × 12 tum.'
                : matFit.status === 'fits-12x24' ? matFit.needsRotation ? 'Vrid 90° för att rymmas på en matta på 12 × 24 tum.' : 'Använd en matta på 12 × 24 tum.'
                  : 'Filen är större än skärytan på 292 × 597 mm. Minska eller dela motivet.'}
            </p>
          )}

          {extra && <div className="flex flex-col gap-2 border-t border-zinc-800 pt-3">{extra}</div>}

          {notes.length > 0 && (
            <ul className="flex flex-col gap-1.5 text-xs">
              {notes.map((note, index) => (
                <li
                  key={`${index}-${note.text}`}
                  className={note.tone === 'warning' ? 'text-amber-200' : 'text-zinc-400'}
                >
                  {note.text}
                </li>
              ))}
            </ul>
          )}

          {calibration && (
            <div
              className={`rounded-lg border px-3 py-2.5 text-xs ${needsCalibration ? 'border-amber-500/30 bg-amber-500/10 text-amber-100' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'}`}
              data-testid="export-calibration-state"
            >
              {needsCalibration ? (
                <>
                  <p className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {t('Material not calibrated')}
                  </p>
                  <p className="mt-1 text-amber-200/90">
                    {t('Hole sizes are recommended defaults and are not verified. Calibrate first for a production-ready file.')}
                  </p>
                  <button
                    type="button"
                    onClick={calibration.onCalibrate}
                    className="mt-2 rounded-md border border-amber-400/40 px-2.5 py-1 font-medium text-amber-100 hover:bg-amber-500/20 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    {t('Calibrate material')}
                  </button>
                </>
              ) : (
                <>
                  <p>{t('Material calibrated (self-attested approval).')}</p>
                  {calibration.freshnessNote && <p className="mt-1 font-medium text-amber-200" data-testid="export-calibration-freshness">{calibration.freshnessNote}</p>}
                </>
              )}
              {calibration.perSize && calibration.perSize.length > 0 && (
                <ul aria-label={t('Calibration by stone size')} className="mt-2 space-y-1">
                  {calibration.perSize.map((entry) => (
                    <li key={entry.stoneSize} className={entry.state === 'unverified' ? 'text-amber-100' : 'text-zinc-300'}>{entry.text}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-zinc-800 px-5 py-4">
        {calibration && needsCalibration && (
          <label className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-100" data-testid="export-acknowledge">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
              className="mt-0.5"
            />
            <span>
              {t('I understand this file uses unverified default hole sizes. It will be marked “uncalibrated” and saved as')} <code>-uncalibrated.svg</code>.
            </span>
          </label>
        )}
        <label className="flex min-w-0 flex-col gap-1 text-xs font-medium uppercase tracking-wide text-zinc-400">
          {t('File name')}
          <input
            type="text"
            value={filename}
            onChange={(event) => setFilename(event.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm normal-case tracking-normal text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
            aria-describedby="export-dialog-filename-hint"
          />
          <span id="export-dialog-filename-hint" className="text-xs normal-case tracking-normal text-zinc-400">
            {sv ? 'Sparas som' : 'Saved as'} {downloadFilename}
          </span>
        </label>
        {exportError && <p role="alert" className="text-xs text-amber-200">{exportError}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-100 hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-purple-400"
          >
            {t('Cancel')}
          </button>
          <button
            type="button"
            disabled={!canDownload}
            onClick={() => void copySvg()}
            title={t('Copy the SVG text to paste into another program')}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-100 hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-purple-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Copy className="h-4 w-4" />
            {copied === 'copied' ? t('Copied') : copied === 'failed' ? t('Could not copy') : t('Copy SVG')}
          </button>
          <button
            type="button"
            disabled={!canDownload || widthMm === null || heightMm === null}
            onClick={printTrueSize}
            title={t('Print at true size, or save as a PDF from the print window')}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-100 hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-purple-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Printer className="h-4 w-4" />
            {t('Print true size')}
          </button>
          <button
            type="button"
            disabled={!canDownload}
            onClick={downloadPdf}
            title={t('A PDF at true size with a 50 mm check square. The SVG is still the file to cut from.')}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-100 hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-purple-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            {t('Save as PDF')}
          </button>
          <button
            type="button"
            disabled={!canDownload}
            onClick={() => onDownload(downloadFilename, { uncalibratedOverride: needsCalibration })}
            className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-3 py-2 text-sm font-medium text-white hover:bg-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            {needsCalibration ? t('Download uncalibrated SVG') : t('Download SVG')}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Shared export dialog for both studios: previews the exact SVG, shows its
 * physical size and mat fit, the calibration state and a file-name field, and
 * only then downloads. Replaces the silent immediate download.
 */
export default function ExportDialog(props: ExportDialogProps) {
  const { open, onClose, ...content } = props;
  return (
    <Modal
      open={open}
      onClose={onClose}
      titleId={TITLE_ID}
      overlayClassName="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <ExportDialogContent {...content} onClose={onClose} />
    </Modal>
  );
}
