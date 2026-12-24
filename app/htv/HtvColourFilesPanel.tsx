'use client';

import { useEffect, useState } from 'react';
import { Layers } from 'lucide-react';
import { createZip } from '../lib/zip';
import { createHtvColourFiles, buildColourFilesNote, type HtvColourFile, type HtvExportOptions } from './htvExport';
import type { HtvLayer } from './HtvState';

import { useLanguage, useT } from '../lib/i18n';
import { trackExport } from '../lib/tracking/track';
function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  trackExport(filename);
}

const safe = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'colour';

/** One file per press step, all with the same frame, in a .zip. Only for 2+ colours. */
export default function HtvColourFilesPanel({
  layers,
  projectName,
  options,
  filenameBase,
  onDownloaded,
}: {
  layers: readonly HtvLayer[];
  projectName: string;
  options: HtvExportOptions;
  filenameBase: string;
  onDownloaded: (message: string) => void;
}) {
  const t = useT();
  const sv = useLanguage() === 'sv';
  const [result, setResult] = useState<{ options: HtvExportOptions; files: HtvColourFile[] } | null>(null);
  const files = result?.options === options ? result.files : null;
  useEffect(() => {
    let cancelled = false;
    void createHtvColourFiles(layers, projectName, options)
      .then((result) => {
        if (!cancelled) setResult({ options, files: result });
      })
      .catch(() => {
        if (!cancelled) setResult(null);
      });
    return () => {
      cancelled = true;
    };
  }, [layers, projectName, options]);

  if (!files || files.length < 2) return null;
  const localized = files.map(file => ({ ...file, colourName: sv && file.colourName === 'Gold' ? 'Guld' : t(file.colourName) }));
  const download = () => {
    const entries = files.map((file, i) => ({ name: `${filenameBase}-${i + 1}-${safe(file.colourName)}.svg`, data: file.svg }));
    entries.push({ name: `${filenameBase}-colours.txt`, data: buildColourFilesNote(projectName, localized, entries.map((e) => e.name), sv) });
    triggerDownload(new Blob([createZip(entries) as BlobPart], { type: 'application/zip' }), `${filenameBase}-by-colour.zip`);
    onDownloaded(sv ? `${files.length} pressningar exporterades i en zip-fil.` : `${files.length} press steps exported as a .zip.`);
  };
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-xs text-zinc-300">
      <p className="flex items-center gap-1.5 font-semibold text-zinc-100">
        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
        {sv ? 'Pressordning' : 'Press order'}
      </p>
      <p className="mt-1 leading-5 text-zinc-400">
        {localized.map((file, i) => `${i + 1}. ${file.colourName}`).join(' → ')}. {sv
          ? 'Pressa i nummerordning. Samma färg kan behövas i flera steg när lagren överlappar. Filerna har samma mått.'
          : 'Press in numerical order. Colours can repeat where layers overlap. All files share one frame.'}
      </p>
      <button
        type="button"
        onClick={download}
        className="mt-2 inline-flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 font-medium text-zinc-100 hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-purple-400"
      >
        {sv ? 'Ladda ner pressfiler (.zip)' : 'Download press files (.zip)'}
      </button>
    </div>
  );
}
