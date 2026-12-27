/**
 * HTV Studio SVG export — a single vector cut file, one filled path per
 * layer. Never rasterized: text is real letterform outlines (via the
 * OpenType font-outline engine), images only ever contribute through their
 * already-traced silhouette vector layer. Matches the rest of this app's
 * "no <image>, no raster embed in the export" rule even though HTV isn't
 * the rhinestone engine.
 */

import type { Polyline } from '@/src/lib/rhinestone-engine/index';
import { layoutHtvTextLayer } from './htvTextLayout';
import { hasVisibleArtwork, outlineBounds, polylinesToPathD, visibleVectorLines, type Bounds } from './htvGeometry';
import { getHtvColor } from './htvMaterialCatalog';
import type { HtvLayer } from './HtvState';

interface ResolvedLayer {
  layer: HtvLayer;
  polylines: Polyline[];
  bounds: Bounds;
}

async function resolveLayerGeometry(layer: HtvLayer) {
  const polylines = layer.type === 'vector' ? visibleVectorLines(layer) : await layoutHtvTextLayer(layer);
  if (!polylines) throw new Error('HTV text outlines are unavailable.');
  return { layer, polylines, bounds: outlineBounds(layer, polylines) };
}

async function resolveArtwork(layers: readonly HtvLayer[]) {
  const resolved = await Promise.all(layers.filter(hasVisibleArtwork).map(resolveLayerGeometry));
  return resolved.filter(item => item.polylines.length > 0);
}

export interface HtvExportResult {
  svg: string;
  /** Full canvas width in mm (design + weed margin + registration band). */
  widthMm: number;
  /** Full canvas height in mm (design + weed margin + registration band). */
  heightMm: number;
  /** Width of the artwork itself in mm, without margins or marks. */
  designWidthMm: number;
  /** Height of the artwork itself in mm, without margins or marks. */
  designHeightMm: number;
  layerCount: number;
  mirrored: boolean;
}

export interface HtvExportOptions {
  /**
   * Flip the artwork horizontally (about the vertical centre axis of the file),
   * as iron-on vinyl is cut on its reverse side. Default: false for the pure
   * function; the HTV studio export dialog turns it on by default.
   */
  mirror?: boolean;
  /** Draw a rectangular cut line around the design so it can be weeded as a block. Default: false. */
  weedBorder?: boolean;
  /** Add four corner registration crosses outside the weed area. Default: false. */
  registrationMarks?: boolean;
  /** Space between the artwork and the file edge / weed border in mm. Default: 6. */
  marginMm?: number;
  /**
   * Size and place the file as if these layers were drawn, but draw only `layers`. Several files made with the same
   * frame (one per colour) line up exactly when pressed on top of each other.
   */
  frameLayers?: readonly HtvLayer[];
}

export const DEFAULT_HTV_EXPORT_MARGIN_MM = 6;
/** Extra band outside the weed area that holds the registration marks (mm). */
export const HTV_REGISTRATION_BAND_MM = 8;
const REGISTRATION_ARM_MM = 2.5;

function fmt(value: number): string {
  return Number(value.toFixed(3)).toString();
}

/**
 * Per-layer transform. When `mirrorWidthMm` is set, the whole file is mirrored
 * about its vertical centre axis. Mirroring is baked into each layer
 * (translate(W - tx) · rotate(-θ) · scale(-sx, sy)) instead of wrapping the art
 * in an extra group, so every layer stays a plain, inspectable <g> + <path>.
 */
function buildLayerTransform(layer: HtvLayer, originX: number, originY: number, mirrorWidthMm: number | null): string {
  const tx = layer.x - originX;
  const ty = layer.y - originY;
  const sx = layer.scale * (layer.flipX ? -1 : 1);
  const sy = layer.scale * (layer.flipY ? -1 : 1);
  if (mirrorWidthMm === null) {
    return `translate(${fmt(tx)} ${fmt(ty)}) rotate(${layer.rotationDeg}) scale(${sx} ${sy})`;
  }
  return `translate(${fmt(mirrorWidthMm - tx)} ${fmt(ty)}) rotate(${-layer.rotationDeg}) scale(${-sx} ${sy})`;
}

function buildRegistrationMark(cx: number, cy: number): string {
  const a = REGISTRATION_ARM_MM;
  return `<path d="M${fmt(cx - a)} ${fmt(cy)} H${fmt(cx + a)} M${fmt(cx)} ${fmt(cy - a)} V${fmt(cy + a)}" fill="none" stroke="#000000" stroke-width="0.2" data-registration-mark="true"/>`;
}

/**
 * @throws if there are no visible layers with drawable geometry.
 */
export async function createHtvSvgExport(
  layers: readonly HtvLayer[],
  projectName: string,
  options: HtvExportOptions = {},
): Promise<HtvExportResult> {
  const drawable = await resolveArtwork(layers);
  const frame = options.frameLayers ? await resolveArtwork(options.frameLayers) : drawable;
  return renderHtvExport(drawable, frame.length ? frame : drawable, projectName, options);
}

function renderHtvExport(
  drawable: readonly ResolvedLayer[], frame: readonly ResolvedLayer[], projectName: string, options: HtvExportOptions,
): HtvExportResult {
  const mirror = options.mirror ?? false;
  const weedBorder = options.weedBorder ?? false;
  const registrationMarks = options.registrationMarks ?? false;
  const marginMm = Number.isFinite(options.marginMm) && (options.marginMm as number) >= 0
    ? (options.marginMm as number)
    : DEFAULT_HTV_EXPORT_MARGIN_MM;

  if (drawable.length === 0) {
    throw new Error('createHtvSvgExport: no visible layers have drawable geometry to export.');
  }
  const minX = Math.min(...frame.map(item => item.bounds.minX));
  const minY = Math.min(...frame.map(item => item.bounds.minY));
  const maxX = Math.max(...frame.map(item => item.bounds.maxX));
  const maxY = Math.max(...frame.map(item => item.bounds.maxY));

  const bandMm = registrationMarks ? HTV_REGISTRATION_BAND_MM : 0;
  const designWidthMm = maxX - minX;
  const designHeightMm = maxY - minY;
  const originX = minX - marginMm - bandMm;
  const originY = minY - marginMm - bandMm;
  const widthMm = designWidthMm + marginMm * 2 + bandMm * 2;
  const heightMm = designHeightMm + marginMm * 2 + bandMm * 2;

  const pathElements = drawable
    .map(({ layer, polylines }) => {
      const color = getHtvColor(layer.colorId).hex;
      const transform = buildLayerTransform(layer, originX, originY, mirror ? widthMm : null);
      return `<g transform="${transform}"><path d="${polylinesToPathD(polylines)}" fill="${color}" fill-rule="nonzero"/></g>`;
    })
    .join('\n  ');

  const extras: string[] = [];
  if (weedBorder) {
    extras.push(
      `<rect x="${fmt(bandMm)}" y="${fmt(bandMm)}" width="${fmt(widthMm - bandMm * 2)}" height="${fmt(heightMm - bandMm * 2)}" fill="none" stroke="#000000" stroke-width="0.1" data-weed-border="true"/>`,
    );
  }
  if (registrationMarks) {
    const inset = bandMm / 2;
    extras.push(
      buildRegistrationMark(inset, inset),
      buildRegistrationMark(widthMm - inset, inset),
      buildRegistrationMark(inset, heightMm - inset),
      buildRegistrationMark(widthMm - inset, heightMm - inset),
    );
  }

  const safeName = projectName.replace(/[^\w\- ]+/g, '').trim() || 'HTV Design';
  const w = fmt(widthMm);
  const h = fmt(heightMm);
  const mirrorAttr = mirror ? ' data-mirrored="true"' : '';

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"${mirrorAttr}>
  <title>${safeName}</title>
  ${pathElements}${extras.length > 0 ? `\n  ${extras.join('\n  ')}` : ''}
</svg>
`;

  return {
    svg,
    widthMm,
    heightMm,
    designWidthMm,
    designHeightMm,
    layerCount: drawable.length,
    mirrored: mirror,
  };
}

export interface HtvColourFile {
  colorId: string;
  /** The colour's name, for the file name. */
  colourName: string;
  layerCount: number;
  svg: string;
}

function overlaps(a: Bounds, b: Bounds) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;
}

/** Press bottom first. Bring a matching colour forward only past steps with disjoint footprints. */
export async function createHtvColourFiles(
  layers: readonly HtvLayer[],
  projectName: string,
  options: HtvExportOptions = {},
): Promise<HtvColourFile[]> {
  const visible = layers.filter(hasVisibleArtwork);
  if (new Set(visible.map(layer => layer.colorId)).size < 2) return [];
  const frame = await resolveArtwork(visible);
  const steps: { colorId: string; items: ResolvedLayer[] }[] = [];
  for (const item of frame) {
    const colorId = item.layer.colorId;
    let destination;
    for (let i = steps.length - 1; i >= 0; i--) {
      const step = steps[i]!;
      if (step.colorId === colorId) {
        destination = step;
        break;
      }
      if (step.items.some(lower => overlaps(item.bounds, lower.bounds))) break;
    }
    if (destination) destination.items.push(item);
    else steps.push({ colorId, items: [item] });
  }
  if (steps.length < 2) return [];
  return steps.map(({ colorId, items }) => {
    const result = renderHtvExport(items, frame, projectName, options);
    return { colorId, colourName: getHtvColor(colorId).name, layerCount: result.layerCount, svg: result.svg };
  });
}

/** The text file that goes in the zip: which file is which colour and in what order to press them. */
export function buildColourFilesNote(projectName: string, files: readonly HtvColourFile[], fileNames: readonly string[], sv = false): string {
  const lines = sv ? [
    `${projectName} – en fil per pressning`,
    '',
    'Alla filer har samma mått och placering. Passa ihop lagren före pressning.',
    'Skär varje färg i egen vinyl. Pressa i ordningen nedan, första färgen närmast plagget.',
    '',
  ] : [
    `${projectName} – one file per press step`,
    '',
    'Every file has the same size and the same position for the design, so the colours line up when pressed on top of each other.',
    'Cut each colour from its own vinyl. Press them in the order below (the first one goes on the garment first).',
    '',
  ];
  files.forEach((file, i) => lines.push(`${i + 1}. ${file.colourName}: ${fileNames[i] ?? ''} (${file.layerCount} ${sv ? 'lager' : file.layerCount === 1 ? 'layer' : 'layers'})`));
  return `${lines.join('\n')}\n`;
}
