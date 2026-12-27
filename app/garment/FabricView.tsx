'use client';

import { useEffect, useRef } from 'react';
import { Download } from 'lucide-react';
import type { Point, ZoneShape } from '@/src/lib/rhinestone-engine/index';
import { useLanguage } from '../lib/i18n';
import { outlinePath } from './garmentView';

export const FABRICS = [
  { id: 'denim', en: 'Denim', sv: 'Denim', colour: '#21364f' },
  { id: 'ink', en: 'Black', sv: 'Svart', colour: '#1e1e26' },
  { id: 'rose', en: 'Pink', sv: 'Rosa', colour: '#d8a2bb' },
] as const;

type Fabric = (typeof FABRICS)[number];

/** A small set of lighting variations. Reuse these stamps even for a panel with thousands of crystals. */
function crystal(turn: number) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 36;
  const g = tile.getContext('2d')!;
  g.translate(18, 18);
  g.rotate(turn);
  const facets = ['#9caec6', '#f4f8ff', '#647493', '#e3eaf9', '#fbfdff', '#a8b7d1', '#ffffff', '#798aa5'];
  for (let i = 0; i < facets.length; i++) {
    g.rotate(Math.PI / 4);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-6.9, -16.65);
    g.lineTo(6.9, -16.65);
    g.closePath();
    g.fillStyle = facets[i]!;
    g.fill();
  }
  g.beginPath();
  g.arc(0, 0, 9.5, 0, Math.PI * 2);
  g.fillStyle = turn < 2 ? '#f5f8ff' : '#b1bdd4';
  g.fill();
  return tile;
}

export default function FabricView({ fabric, shape, points, diameterMm }: {
  fabric: Fabric;
  shape: ZoneShape;
  points: readonly Point[];
  diameterMm: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sv = useLanguage() === 'sv';
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const scale = Math.min(20, 1800 / Math.max(shape.widthMm, shape.heightMm));
    const w = canvas.width = Math.ceil(shape.widthMm * scale);
    const h = canvas.height = Math.ceil(shape.heightMm * scale);
    g.scale(scale, scale);
    const mask = new Path2D(outlinePath(shape.outline));
    for (const avoid of shape.avoid) mask.addPath(new Path2D(outlinePath(avoid.outline)));
    g.clip(mask, 'evenodd');
    g.resetTransform();
    g.fillStyle = fabric.colour;
    g.fillRect(0, 0, w, h);
    const light = g.createLinearGradient(0, 0, w, 0.1 * h);
    light.addColorStop(0, '#0003');
    light.addColorStop(0.35, '#fff1');
    light.addColorStop(0.63, '#0002');
    light.addColorStop(0.88, '#fff1');
    light.addColorStop(1, '#0004');
    g.fillStyle = light;
    g.fillRect(0, 0, w, h);
    g.beginPath();
    for (let x = -h; x < w; x += 3) {
      g.moveTo(x, 0);
      g.lineTo(x + h, h);
    }
    g.strokeStyle = fabric.id === 'denim' ? '#fff2' : '#ffffff0d';
    g.stroke();
    g.scale(scale, scale);
    g.strokeStyle = fabric.id === 'denim' ? '#e5be8266' : '#0002';
    g.lineWidth = 0.5;
    g.setLineDash([2.5, 0.8]);
    g.stroke(mask);
    g.resetTransform();
    const sprites = [0, 0.5, 1.8, 2.45, 3.2, 4.3].map(crystal);
    const d = diameterMm * scale;
    points.forEach((point, index) => {
      const px = point.x * scale;
      const py = point.y * scale;
      const turn = Math.floor(Math.abs(Math.sin(point.x * 17 + point.y * 11 + index)) * sprites.length) % sprites.length;
      g.drawImage(sprites[turn]!, px - d / 2, py - d / 2, d, d);
    });
  }, [shape, fabric, points, diameterMm]);
  return (
    <div className="relative flex w-full flex-col items-center gap-3">
      <canvas ref={ref} className="max-h-[49vh] max-w-full drop-shadow-md" role="img"
        aria-label={sv ? 'Simulerad tygbit med strass' : 'Simulated fabric swatch with rhinestones'} />
      <button type="button" className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-3 py-1.5 text-sm font-medium text-ink"
        onClick={() => ref.current?.toBlob((blob) => {
          if (!blob) return;
          const link = document.createElement('a');
          link.href = URL.createObjectURL(blob);
          link.download = `preview-${fabric.id}.png`;
          link.click();
          window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        })}>
        <Download size={15} aria-hidden />{sv ? 'Spara provbild' : 'Save preview'} · PNG
      </button>
    </div>
  );
}
