'use client';

import { memo, useEffect, useId, useMemo, useState } from 'react';
import { artwork, pictureKey, type Pictures } from './art';
import type { Garment } from './ground';

let loading: Promise<Pictures> | undefined;
let cached: Pictures | undefined;
export function loadPictures(g: Garment): Promise<Pictures> {
  if (!pictureKey(g)) return Promise.resolve({});
  if (cached) return Promise.resolve(cached);
  const root = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
  return loading ??= fetch(root + '/design-library/studio2/pack.json', { mode: 'same-origin', redirect: 'error' })
    .then(async (response) => {
      if (!response.ok) throw new Error('Plaggfotot kunde inte hämtas.');
      const { wearAssets } = await response.json();
      if (!wearAssets || typeof wearAssets !== 'object') throw new Error('Plaggfotot saknas.');
      cached = wearAssets;
      return wearAssets;
    }).catch(() => ({})).finally(() => { loading = undefined; });
}

function GroundArt({ garment }: { garment: Garment }) {
  const uid = useId();
  const [pictures, setPictures] = useState<Pictures>();
  useEffect(() => {
    if (pictures || !pictureKey(garment)) return;
    let active = true;
    loadPictures(garment).then((assets) => { if (active) setPictures(assets); });
    return () => { active = false; };
  }, [garment, pictures]);
  const markup = useMemo(() => ({ __html: artwork(garment, uid, pictures) }), [garment, uid, pictures]);
  return <g pointerEvents="none" aria-hidden="true" dangerouslySetInnerHTML={markup} />;
}
export default memo(GroundArt);
