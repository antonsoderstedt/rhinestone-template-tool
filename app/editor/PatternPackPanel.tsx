'use client';

import { useState } from 'react';
import { verifyCutSheets } from '@/src/lib/rhinestone-engine/exportQa/cutSheets';
import { applyMeasuredHoles, type Measurements } from '@/src/lib/rhinestone-engine/profiles/productionCalibration';
import { Package } from 'lucide-react';
import { buildPatternPack, describeCutTime, estimateCutTime, createBasicSvgExport, createZip, PATTERN_PACK_SIZES, type AllOverStyle, type ExportOptions } from '@/src/lib/rhinestone-engine/index';
import { useT } from '../lib/i18n';
import { readCutTimeSettings } from '../lib/cutTimeSettings';
import type { PatternPackSource } from './patternPackSource';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** "The same pattern in SS6, SS8 and SS10": one zip with a sheet for each stone size, each with its own spacing and hole. */
export default function PatternPackPanel({
  source,
  profile,
  baseStyle,
  svgOptions,
  filenameBase,
  downloadAllowed,
  uncalibrated,
  onDownloaded,
}: {
  source: PatternPackSource;
  profile?: Measurements | null;
  baseStyle: AllOverStyle;
  svgOptions: ExportOptions;
  filenameBase: string;
  downloadAllowed: boolean;
  uncalibrated: boolean;
  onDownloaded: (message: string) => void;
}) {
  const t = useT();
  const [error,setError] = useState('');
  const download = () => {
    const pack = buildPatternPack({ ...source, baseStyle }).map(item => ({
      ...item, template: applyMeasuredHoles(item.template, profile),
    }));
    const suffix = uncalibrated ? '-uncalibrated' : '';
    const base = filenameBase.replace(/-ss\d+(?=-|$)/gi, '');
    const cutSettings = readCutTimeSettings();
    const encoder = new TextEncoder();
    const files = pack.map(({ stoneSize, template }) => {
      const options = { ...svgOptions, includeLabels: false };
      const svg = createBasicSvgExport(template, options);
      verifyCutSheets(template, [svg], { ...options, profile });
      return { name: `${base}-${stoneSize.toLowerCase()}${suffix}.svg`, data: encoder.encode(svg) };
    });
    const summary = [
      `${source.label}: ${source.widthMm} × ${source.heightMm} mm`,
      '',
      ...pack.map(({ stoneSize, template }) => `${stoneSize}: ${template.stones.length} stones, hole ${template.stones[0]?.holeDiameterMm ?? '-'} mm, cutting about ${describeCutTime(estimateCutTime(template.stones, cutSettings).seconds)}`),
      '',
    ].join('\n');
    files.push({ name: `${base}-pack.txt`, data: encoder.encode(summary) });
    const zip = createZip(files);
    const name = `${base}-${PATTERN_PACK_SIZES.map((s) => s.toLowerCase()).join('-')}${suffix}.zip`;
    triggerDownload(new Blob([zip as BlobPart], { type: 'application/zip' }), name);
    onDownloaded(`Downloaded ${name}.`);
  };
  return (
    <div className="mt-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-xs text-zinc-300" data-testid="pattern-pack">
      <p className="flex items-center gap-1.5 font-semibold text-zinc-100">
        <Package className="h-3.5 w-3.5" aria-hidden="true" />
        {t('Pattern in every size')}
      </p>
      <p className="mt-1 leading-5 text-zinc-400">
        {t('"{name}" as one sheet each in SS6, SS8 and SS10, with the spacing and holes of each stone, in one zip.', { name: t(source.label) })}
      </p>
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      <button
        type="button"
        disabled={!downloadAllowed}
        onClick={() => {
          try { setError(''); download(); }
          catch (err) { setError(err instanceof Error ? err.message : String(err)); }
        }}
        className="mt-2 inline-flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 font-medium text-zinc-100 hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-purple-400 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {t('Download SS6, SS8 and SS10')}
      </button>
    </div>
  );
}
