'use client';

import { toolLink } from '../components/StudioToolSearch';

import { useEffect, useState } from 'react';
import type { Point } from '@/src/lib/rhinestone-engine/index';
import { WorkspaceSurface } from '../components/workspace/WorkspaceChrome';
import { useT } from '../lib/i18n';
import { outlinePath, photoPlacement, stonesPath } from './garmentView';

interface Props {
  outline: readonly Point[];
  avoid: ReadonlyArray<{ id: string; outline: readonly Point[] }>;
  points: readonly Point[];
  stoneRadiusMm: number;
  zoneWidthMm: number;
  zoneHeightMm: number;
}

/**
 * The finished part drawn over the person's own photo of the garment. The photo stays in the browser (an object URL): it is never uploaded,
 * saved or sent anywhere, so a photo of a garment can be used without any licence question. Nothing here is exported.
 */
export default function GarmentPhotoPanel({ outline, avoid, points, stoneRadiusMm, zoneWidthMm, zoneHeightMm }: Props) {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [centreX, setCentreX] = useState(50);
  const [centreY, setCentreY] = useState(50);
  const [widthShare, setWidthShare] = useState(30);
  const [rotation, setRotation] = useState(0);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  function choose(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError(t('That is not an image. Choose a photo (JPG, PNG or WebP).'));
      return;
    }
    setError(null);
    setSize(null);
    setUrl(URL.createObjectURL(file));
  }

  const place = size ? photoPlacement({ photoWidth: size.w, photoHeight: size.h, centreXShare: centreX / 100, centreYShare: centreY / 100, partWidthShare: widthShare / 100, rotationDeg: rotation, zoneWidthMm, zoneHeightMm }) : null;

  return (
    <WorkspaceSurface className="p-5">
      <h2 className="text-base font-semibold text-ink">{t('On your own photo')}</h2>
      <p className="mt-1 text-sm text-ink-secondary">{t('Choose a photo of your garment and place the part on it. The photo stays on your computer: it is not uploaded or saved.')}</p>
      <input {...toolLink('Förhandsvisa på eget plaggfoto', 'Preview on your own garment photo', 'egen bild foto ladda upp image upload')} type="file" accept="image/*" aria-label={t('Choose a photo of the garment')} className="mt-3 text-sm" onChange={(e) => choose(e.target.files?.[0])} />
      {error ? <p role="alert" className="mt-2 text-sm text-warning-700">{error}</p> : null}
      {url ? (
        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_14rem]">
          <div className="overflow-hidden rounded-2xl bg-surface">
            {/* a local object URL: next/image cannot optimise it, and it must not leave the browser */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {!size ? <img src={url} alt="" className="max-h-[60vh] w-full object-contain" onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} /> : null}
            {size && place ? (
              <svg role="img" aria-label={t('The part placed on your photo')} viewBox={`0 0 ${size.w} ${size.h}`} className="max-h-[70vh] w-full" data-testid="photo-view">
                <image href={url} x={0} y={0} width={size.w} height={size.h} />
                <g transform={place.transform}>
                  <path d={outlinePath(outline)} fill="#2f6fae" fillOpacity={0.12} stroke="#2f6fae" strokeWidth={place.hairlineMm} />
                  {avoid.map((a) => <path key={a.id} d={outlinePath(a.outline)} fill="#b94a4a" fillOpacity={0.25} />)}
                  {points.length > 0 ? <path d={stonesPath(points, stoneRadiusMm)} fill="#ffffff" stroke="#241f17" strokeWidth={stoneRadiusMm / 6} /> : null}
                </g>
              </svg>
            ) : null}
          </div>
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">{t('Across')}: {centreX} %<input type="range" min={0} max={100} value={centreX} onChange={(e) => setCentreX(Number(e.target.value))} /></label>
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">{t('Down')}: {centreY} %<input type="range" min={0} max={100} value={centreY} onChange={(e) => setCentreY(Number(e.target.value))} /></label>
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">{t('Width of the part')}: {widthShare} %<input type="range" min={3} max={100} value={widthShare} onChange={(e) => setWidthShare(Number(e.target.value))} /></label>
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">{t('Turn')}: {rotation}°<input type="range" min={-90} max={90} value={rotation} onChange={(e) => setRotation(Number(e.target.value))} /></label>
          </div>
        </div>
      ) : null}
    </WorkspaceSurface>
  );
}
