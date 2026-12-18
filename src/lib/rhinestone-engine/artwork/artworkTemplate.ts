/**
 * Rhinestone template from artwork: the layer, field and row pipeline put together.
 *
 *   shapes -> colour layers (painted in order) -> distance field per layer -> rows of stones -> one spacing pass
 *
 * `look` is what the user chooses: an outline (one row), rows (a few) or solid (every row, then the rest filled).
 * The result never has two stones closer than the material's minimum, and says what it left out and why.
 */

import { planComplex, type ComplexResult } from './complexLayout';
import { planClosedRows, type RowStone } from './closedRows';
import type { RhinestoneTemplate, Stone, StoneSizeId } from '../types/index';
import type { ImportedShape } from '../svg/svgImport';
import type { Polyline } from '../path/polyline';
import { createRhinestoneTemplate } from '../template/createTemplate';
import { getMinimumCenterDistance, getRecommendedCenterDistance, getRecommendedHoleDiameter } from '../profiles/materialProfiles';
import { getDensitySpacing, type DensityPreset } from '../spacing/density';
import { buildArtworkLayers, type PlacedShape, type ArtworkLayer, type ArtworkLayers, type BuildLayersOptions } from './layers';
import { buildRegionField, emptyMask, type RegionField } from './regionField';
import { analyseFeasibility, type FeasibilityReport } from './feasibility';
import { layoutRows, type PlacedStone, type StoneKind } from './rowsLayout';
import { relaxFill } from './relax';
import { layoutMixedSolidDetailed } from './mixedFill';
import { layoutInteriorPattern, type InteriorPattern } from './interiorPattern';

export type ArtworkLook = 'outline' | 'rows' | 'solid';

export interface CreateArtworkTemplateOptions {
  id: string;
  name: string;
  /** The artwork as shapes (SVG). Give either this or `layers`. */
  shapes?: readonly ImportedShape[];
  /** The artwork as ready-made colour layers (a raster image); size options are then already applied. */
  layers?: ArtworkLayers;
  stoneSize: StoneSizeId;
  look: ArtworkLook;
  /** Number of rows for the `rows` look. Default 3. */
  rowCount?: number;
  widthMm?: number;
  heightMm?: number;
  preserveAspectRatio?: boolean;
  densityPreset?: DensityPreset;
  customSpacingMm?: number;
  materialProfileId?: string;
  /** Colours (`#rrggbb`) to leave out, or to include although they would be treated as background. */
  layerRoles?: Record<string, 'stones' | 'ignore'>;
  /** The colour of the stones of a layer (`#rrggbb`), by the layer's own colour. Default: the layer's colour when the artwork has several. */
  layerStoneColours?: Record<string, string>;
  ignoreBackground?: boolean;
  /** Give parts thinner than a stone one row down the middle (stones reach past the edge). For letters. */
  overhang?: boolean;
  /** Solid look: keep to the chosen spacing instead of spreading the stones up to 10 % further apart to even out the fill (ADR 0073). */
  exactSpacing?: boolean;
  /**
   * Solid look with two stone sizes: this smaller stone goes along the edge and `stoneSize` (the larger) fills the inside (ADR 0076). Ignored for the other
   * looks, and when it is not smaller than `stoneSize`.
   */
  edgeStoneSize?: StoneSizeId;
  /**
   * Solid look: how the inside is filled after the edge row. `rows` (default) follows the edge ring by ring and evens the middle out; `square`, `hex`
   * (offset rows), `diagonal` and `scatter` lay a pattern over the inside instead. Ignored for the other looks and for a two-size fill.
   */
  interiorPattern?: InteriorPattern;
  /** Seed for the `scatter` pattern; the same seed gives the same stones. Default 1. */
  patternSeed?: number;
  grid?: BuildLayersOptions['grid'];
  /** Also work out whether the artwork is fine enough for the stones (costs about 0.1 s). */
  analyse?: boolean;
  /** Comparison only. Never enable implicitly for existing projects. */
  pilot?: boolean | 'complex';
  metadata?: Record<string, string | number | boolean>;
}

export interface ArtworkTemplateResult {
  analysis?: ComplexResult;
  template: RhinestoneTemplate;
  layers: Array<Pick<ArtworkLayer, 'colour' | 'areaMm2' | 'role' | 'reason'> & { stones: number }>;
  /** Outlines of the shapes after scaling. */
  polylines: Polyline[];
  /** The shapes as drawn (SVG artwork only), to show the source behind the stones. */
  placedShapes: PlacedShape[];
  /** The shape the stones are meant to cover: every layer that got stones, as a distance field. */
  silhouette: RegionField;
  pitchMm: number;
  scale: number;
  /** Only when `analyse` was asked for. */
  feasibility: FeasibilityReport | null;
  warnings: string[];
}

/** How many rows follow the outline before the fill takes over (the fill is then spread out evenly). */
const SOLID_EDGE_ROWS = 1;

class Occupancy {
  private readonly buckets = new Map<string, Array<[number, number, number]>>();
  constructor(private readonly size: number, private readonly materialProfileId?: string) {}
  private key(x: number, y: number) {
    return `${Math.floor(x / this.size)},${Math.floor(y / this.size)}`;
  }
  /** Whether a stone of this hole radius can go here: no stone of the same layer or another is closer than the material allows for the two sizes. */
  clear(x: number, y: number, radius: number): boolean {
    const cx = Math.floor(x / this.size);
    const cy = Math.floor(y / this.size);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (const [px, py, pr] of this.buckets.get(`${cx + dx},${cy + dy}`) ?? []) {
          if (Math.hypot(px - x, py - y) < getMinimumCenterDistance(radius, pr, this.materialProfileId)) return false;
        }
      }
    }
    return true;
  }
  add(x: number, y: number, radius: number) {
    const key = this.key(x, y);
    const list = this.buckets.get(key);
    if (list) list.push([x, y, radius]);
    else this.buckets.set(key, [[x, y, radius]]);
  }
}

export function createArtworkTemplate(options: CreateArtworkTemplateOptions): ArtworkTemplateResult {
  const { id, name, shapes, stoneSize, look, materialProfileId } = options;
  const hole = getRecommendedHoleDiameter(stoneSize, materialProfileId);
  const minCentre = getMinimumCenterDistance(hole / 2, hole / 2, materialProfileId);
  const recommended = getRecommendedCenterDistance(stoneSize, materialProfileId);
  const pitch = options.densityPreset
    ? Math.max(minCentre, getDensitySpacing({ stoneSize, materialProfileId, preset: options.densityPreset, customSpacingMm: options.customSpacingMm }).spacingMm)
    : options.customSpacingMm !== undefined
      ? Math.max(minCentre, options.customSpacingMm)
      : recommended;

  const complex = options.pilot==='complex' && !options.layers && look==='solid' &&
    !options.edgeStoneSize && !options.exactSpacing && options.overhang!==false &&
    (!options.interiorPattern||options.interiorPattern==='rows') &&
    (options.densityPreset==='standard'||(!options.densityPreset&&options.customSpacingMm===undefined));
  let analysis:ComplexResult|undefined;
  const built =
    options.layers ??
    buildArtworkLayers(shapes ?? [], {
      robustScan:complex,
      widthMm: options.widthMm,
      heightMm: options.heightMm,
      preserveAspectRatio: options.preserveAspectRatio,
      ignoreBackground: options.ignoreBackground,
      grid: options.grid,
    });
  const warnings = [...built.warnings];

  // Layers painted later are on top: they get their stones first, and lower layers give way where they meet.
  // Solid = every row, each following the outline of the one outside it (like the rings of an onion, which is how a commercial
  // template looks), and a lattice only for what the rows leave in the middle.
  // two stone sizes (solid look only): the smaller one along the edge, the chosen one inside
  const edgeSize = look === 'solid' && options.edgeStoneSize && getRecommendedHoleDiameter(options.edgeStoneSize, materialProfileId) < hole ? options.edgeStoneSize : null;
  const edgeHole = edgeSize ? getRecommendedHoleDiameter(edgeSize, materialProfileId) : hole;
  const edgeMinCentre = getMinimumCenterDistance(edgeHole / 2, edgeHole / 2, materialProfileId);
  const edgePitch = !edgeSize
    ? pitch
    : options.densityPreset
      ? Math.max(edgeMinCentre, getDensitySpacing({ stoneSize: edgeSize, materialProfileId, preset: options.densityPreset, customSpacingMm: options.customSpacingMm }).spacingMm)
      : options.customSpacingMm !== undefined
        ? Math.max(edgeMinCentre, options.customSpacingMm)
        : getRecommendedCenterDistance(edgeSize, materialProfileId);
  const rows: number | 'all' = look === 'outline' ? 1 : look === 'solid' ? 'all' : Math.max(1, Math.floor(options.rowCount ?? 3));
  const occupancy = new Occupancy(Math.max(minCentre, getMinimumCenterDistance(edgeHole / 2, hole / 2, materialProfileId), 1), materialProfileId);
  const stones: Stone[] = [];
  const layerSummary: ArtworkTemplateResult['layers'] = built.layers.map((layer) => ({ colour: layer.colour, areaMm2: layer.areaMm2, role: layer.role, reason: layer.reason, stones: 0 }));

  const stoneLayerCount = built.layers.filter((layer) => (options.layerRoles?.[layer.colour] ?? layer.role) !== 'ignore').length;
  let pilotStatus = 'unsupported-settings';
  let fallbackLayers = 0;
  let emptyLargeLayers = 0;
  const order = built.layers.map((_, i) => i).reverse();
  for (const layerIndex of order) {
    const layer = built.layers[layerIndex]!;
    const role = options.layerRoles?.[layer.colour] ?? layer.role;
    layerSummary[layerIndex]!.role = role;
    if (role === 'ignore') continue;
    const stoneColour = options.layerStoneColours?.[layer.colour] ?? (stoneLayerCount > 1 ? layer.colour : undefined);
    const field = buildRegionField(layer.mask);
    const plan = options.pilot && built.layers.length === 1 && look === 'solid' && !edgeSize &&
      (!options.interiorPattern || options.interiorPattern === 'rows') && !options.exactSpacing &&
      (options.densityPreset === 'standard' || (!options.densityPreset && options.customSpacingMm === undefined))
      ? planClosedRows(built.placedShapes ?? [], field, hole, pitch, minCentre) : null;
    if (plan) pilotStatus = plan.reason ?? 'closed-rows';
    let placed: Array<PlacedStone & { partId?:string; size?: 'edge' | 'inner'; mark?: RowStone['mark'] }> = plan?.stones ?? (edgeSize
      ? (() => {
        const mixed = layoutMixedSolidDetailed(field, {
          edge: { holeDiameterMm: edgeHole, pitchMm: edgePitch, minCentreDistanceMm: edgeMinCentre },
          inner: { holeDiameterMm: hole, pitchMm: pitch, minCentreDistanceMm: minCentre },
          minCentreDistanceBetweenMm: getMinimumCenterDistance(edgeHole / 2, hole / 2, materialProfileId),
          overhang: options.overhang ?? true,
          exactSpacing: options.exactSpacing,
        });
        if (mixed.fellBackToSmall) fallbackLayers++;
        else if (!mixed.stones.some(p=>p.size==='inner')) emptyLargeLayers++;
        if (mixed.fellBackToSmall) warnings.push('Two sizes would look uneven on this shape (the large stones only fit in patches), so only the small stones are used. Choose Solid with one size if you prefer.');
        return mixed.stones;
      })()
      : look === 'solid' && options.interiorPattern && options.interiorPattern !== 'rows'
        ? (() => {
            const edge = layoutRows(field, { holeDiameterMm: hole, pitchMm: pitch, minCentreDistanceMm: minCentre, rows: SOLID_EDGE_ROWS, overhang: options.overhang ?? true, fillRemainder: false });
            return [...edge, ...layoutInteriorPattern(field, edge, { pattern: options.interiorPattern!, pitchMm: pitch, minCentreDistanceMm: minCentre, insetMm: hole / 2, seed: options.patternSeed })];
          })()
        : look === 'solid'
        ? relaxFill(field, layoutRows(field, { holeDiameterMm: hole, pitchMm: pitch, minCentreDistanceMm: minCentre, rows: SOLID_EDGE_ROWS, overhang: options.overhang ?? true, fillRemainder: true, latticeClearance: 0.92 }), { pitchMm: pitch, minCentreDistanceMm: minCentre, insetMm: hole / 2, ...(options.exactSpacing ? { spread: 1 } : {}) })
        : layoutRows(field, { holeDiameterMm: hole, pitchMm: pitch, minCentreDistanceMm: minCentre, rows, overhang: options.overhang ?? false, fillRemainder: false, latticeClearance: 0.92 }));
    if(complex && plan && !plan.stones){
      analysis=planComplex({field,shapes:built.placedShapes??[],pitch,hole,minimum:minCentre},placed);
      if(analysis.fallback){
        // A rejected candidate must restore the exact original grid too.
        const original=createArtworkTemplate({...options,pilot:false});
        return {...original,analysis,template:{...original.template,metadata:{...original.template.metadata,pilotStatus:analysis.fallback}}};
      }
      else {
        placed=analysis.stones;
        pilotStatus='complex';
        if(analysis.parts.some(p=>p.method==='below-scale'))warnings.push('A detail is smaller than one stone. Check the source overlay.');
        if(analysis.parts.some(p=>p.lanes.some(l=>l.breaks.length)))warnings.push('Check interrupted rows at tight bends or crossings.');
      }
    }
    for (const p of placed) {
      const small = p.size === 'edge';
      const stoneHole = small ? edgeHole : hole;
      if (!occupancy.clear(p.x, p.y, stoneHole / 2)) continue;
      occupancy.add(p.x, p.y, stoneHole / 2);
      // in a two-size fill the large stones are the fill, however their own first row was laid
      const kind: StoneKind = p.size === 'inner' ? 'fill' : p.kind;
      stones.push({
        id: p.mark ? p.mark.rowId + '/' + p.mark.ordinal : '',
        center: { x: p.x, y: p.y },
        stoneSize: small ? edgeSize! : stoneSize,
        holeDiameterMm: stoneHole,
        metadata: {
          ...(p.partId ? {partId:p.partId,locked:p.kind!=='fill'} : {}),
          ...p.mark,
          layerColour: layer.colour,
          ...(stoneColour ? { stoneColour } : {}),
          layerIndex,
          row: p.row,
          placement: kind,
          // Same names the older generators used, so the rest of the editor can tell the edge row from the fill.
          collisionSource: kind === 'fill' ? 'fill' : 'outline',
          edgeBand: kind === 'fill' ? 'interior' : 'edge',
        },
      });
      layerSummary[layerIndex]!.stones++;
    }
    if (placed.length === 0) warnings.push(`${layer.colour}: too small or too thin for ${stoneSize} stones at this size, so it got none.`);
  }

  const union = emptyMask(built.grid);
  built.layers.forEach((layer, i) => {
    if (layerSummary[i]!.role === 'ignore') return;
    for (let k = 0; k < union.data.length; k++) if (layer.mask.data[k]) union.data[k] = 1;
  });

  stones.sort((a, b) => a.center.y - b.center.y || a.center.x - b.center.x);
  stones.forEach((stone, i) => {
    if (!stone.id) stone.id = `${stoneSize.toLowerCase()}-art-${i + 1}`;
  });

  if (edgeSize && !stones.some(s=>s.stoneSize===stoneSize) && !fallbackLayers) {
    warnings.push('No '+stoneSize+' stones remained after layout. Try a wider design or a smaller main size.');
  }
  if (edgeSize && !stones.some(s=>s.stoneSize===edgeSize)) warnings.push('No '+edgeSize+' edge stones remained after layout.');
  const template = createRhinestoneTemplate({
    id,
    name,
    stones,
    metadata: {
      generatedBy: 'createArtworkTemplate',
      look,
      rows,
      stoneSize,
      ...(edgeSize ? { edgeStoneSize: edgeSize, fallbackLayers, emptyLargeLayers } : {}),
      ...(options.pilot ? {pilotStatus} : {}),
      ...(look === 'solid' && !edgeSize && options.interiorPattern && options.interiorPattern !== 'rows' ? { interiorPattern: options.interiorPattern } : {}),
      resolvedSpacingMm: pitch,
      materialProfileId: materialProfileId ?? 'magic-flock-cricut-maker',
      layerCount: built.layers.length,
      outlineStoneCount: stones.filter((stone) => stone.metadata?.collisionSource === 'outline').length,
      fillStoneCount: stones.filter((stone) => stone.metadata?.collisionSource === 'fill').length,
      ...options.metadata,
    },
  });

  const feasibility = options.analyse
    ? analyseFeasibility(built.layers.map((layer, i) => ({ ...layer, role: layerSummary[i]!.role })), { materialProfileId })
    : null;

  return { template, ...(analysis?{analysis}:{}), layers: layerSummary, polylines: built.polylines, placedShapes: built.placedShapes ?? [], silhouette: buildRegionField(union), pitchMm: pitch, scale: built.scale, feasibility, warnings };
}
