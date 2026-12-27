'use client';

import { memo, useEffect, useId, useMemo, useState } from 'react';
import { artwork, pictureKey, type Pictures } from './art';
import type { Garment } from './ground';

const cache = new Map<string, Promise<Pictures>>();
const root = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
const local = { mode: 'same-origin', redirect: 'error' } as const;

async function cloth(key: string): Promise<Pictures> {
  // Only internal keys produced from the wardrobe may select a local asset.
  if (!/^(cloth-)?[a-z]+-(front|back)$/.test(key)) return {};
  const path = key.startsWith('cloth-')
    ? '/studio3-cloth/' + key.slice(6) + '.webp'
    : '/press-studio-mockups/' + key + '.png';
  const response = await fetch(root + path, local);
  if (!response.ok) throw Error('Tyget kunde inte hämtas.');
  const blob = await response.blob();
  if (blob.size > 4_000_000 || !['image/webp', 'image/png'].includes(blob.type)) throw Error('Ogiltigt tyg.');
  const url = await new Promise<string>((done, fail) => {
    const file = new FileReader();
    file.onload = () => done(String(file.result));
    file.onerror = () => fail(file.error);
    file.readAsDataURL(blob);
  });
  return { [key]: url };
}

function fetchOnce(key: string, load: () => Promise<Pictures>) {
  const saved = cache.get(key);
  if (saved) return saved;
  const task = load().catch(() => {
    cache.delete(key);
    return {} as Pictures;
  });
  cache.set(key, task);
  return task;
}

export async function loadPictures(g: Garment): Promise<Pictures> {
  const key = pictureKey(g);
  if (!key) return {};
  if (!key.startsWith('cloth-')) {
    const pack = await fetchOnce('pack', async () => {
      const response = await fetch(root + '/design-library/studio2/pack.json', local);
      if (!response.ok) throw Error('Plaggfotot kunde inte hämtas.');
      const { wearAssets } = await response.json();
      if (!wearAssets || typeof wearAssets !== 'object') throw Error('Plaggfotot saknas.');
      return wearAssets;
    });
    if (pack[key]) return pack;
    // A fresh installation may have no private contact sheet.
    if (key === 'jeans' || key === 'flare') {
      const alternative = 'cloth-wide-' + g.side;
      return fetchOnce(alternative, () => cloth(alternative));
    }
  }
  return fetchOnce(key, () => cloth(key));
}

function GroundArt({ garment }: { garment: Garment }) {
  const uid = useId();
  const [loaded, setLoaded] = useState<{ key: string; pictures: Pictures }>();
  const picture = pictureKey(garment);
  const key = picture && picture + garment.side;
  useEffect(() => {
    if (!key || loaded?.key === key) return;
    let active = true;
    loadPictures(garment).then((pictures) => {
      if (active) setLoaded({ key, pictures });
    });
    return () => {
      active = false;
    };
  }, [key, garment, loaded]);
  const markup = useMemo(() => ({ __html: artwork(garment, uid, loaded?.pictures) }), [garment, uid, loaded]);
  return <g pointerEvents="none" aria-hidden="true" dangerouslySetInnerHTML={markup} />;
}
export default memo(GroundArt);
