import type { Polyline, PolylinePoint as Point } from '../path/polyline';
import type { Recipe } from '../project/autoProject';
import type { ArtworkLayers } from './layers';
import { buildRegionField, type RegionField } from './regionField';
import { analyseParts, dist, sampler, type Part } from './partMap';
import { extractContours, simplifyRun } from './contours';
import { strokeRuns, crossRuns } from './strokeRuns';
import { spec } from './sizeQuality';

export type Guide = {
  colour: string; detail: boolean; lines: Polyline[]; field?: RegionField;
  sourcePart?: Pick<Part,'id'|'holes'|'role'>;
  branch?: { widthMm:number; lengthMm:number };
};

// Insetting a broad shape can erase an attached stroke entirely. Measure
// terminal skeleton sections on the original mask before drawing the rim.
export function narrowEnds(part:Part, pitch:number) {
  const tips: Array<{line:Polyline; widthMm:number; lengthMm:number}> = [];
  if (part.peak.radius < 1.28*pitch) return tips;
  const ends = new Set(part.ends.map(p=>p.x+','+p.y));
  for (const path of part.paths) for (const reverse of [false,true]) {
    const end=reverse ? path.at(-1)! : path[0]!;
    if (!ends.has(end.x+','+end.y)) continue;
    const points=[];
    for (let i=0;i<path.length;i++) {
      const cut=path[reverse ? path.length-1-i : i]!;
      if (cut.width >= pitch) break;
      points.push(cut);
    }
    if (points.length<2) continue;
    const lengthMm=sampler(points).length;
    if (lengthMm < 2*pitch) continue;
    const widths=points.map(p=>p.width).sort((a,b)=>a-b);
    tips.push({line:smooth(points,false,pitch),lengthMm,widthMm:widths[Math.floor(widths.length/2)]!});
  }
  return tips;
}

// Remove sub-stone stair steps without averaging across the ends of an open stroke.
function smooth(points: Point[], closed: boolean, pitch: number): Polyline {
  const curve = sampler(closed ? [...points, points[0]!] : points);
  const count = Math.max(4, Math.ceil(curve.length / (pitch * .22)));
  const samples = Array.from({ length: closed ? count : count + 1 }, (_, i) => curve.at(i * curve.length / count));
  const filtered = samples.map((p, i) => {
    if (!closed && (i === 0 || i === count)) return p;
    const a = samples[(i + count - 1) % count]!, b = samples[(i + 1) % samples.length]!;
    return { x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4 };
  });
  if (closed) filtered.push(filtered[0]!);
  const result = simplifyRun(filtered, pitch * .048);
  if (closed) result.pop();
  return { points: result, closed };
}

// Long runs establish the normal stroke weight. A short thick junction must
// not make the entire drawing look like detail.
type Cuts = Part['paths'][number];
function strokeWidths(parts: Part[], pitch: number) {
  const widths = new Map<Cuts, number>();
  const samples: number[] = [];
  for (const part of parts) {
    if (part.peak.radius >= 1.28 * pitch) continue;
    for (const cuts of part.paths) {
      const values = cuts.map(c => c.width).sort((a, b) => a - b);
      const width = values[Math.floor(values.length / 2)]!;
      widths.set(cuts, width);
      if (cuts.at(-1)!.s >= 4 * pitch) for (const cut of cuts) samples.push(cut.width);
    }
  }
  samples.sort((a, b) => a - b);
  const reference = samples[Math.floor(samples.length * .8)] ?? 0;
  return (cuts: Cuts) => {
    const width = widths.get(cuts) ?? reference;
    if (width < reference * .82) return { fine: true, start: 0, end: 0 };
    // A stroke can taper into a finer curl. Only split a sustained narrow
    // end, well away from a junction or a one-sample fluctuation.
    const tip = (reverse: boolean) => {
      const threshold = Math.min(reference, width) * .83;
      const at = (i: number) => cuts[reverse ? cuts.length - 1 - i : i]!.width;
      let i = 0;
      while (i + 2 < cuts.length && i < cuts.length * .35) {
        const narrow = Number(at(i) < threshold) + Number(at(i + 1) < threshold) + Number(at(i + 2) < threshold);
        if (narrow < 2) break;
        i++;
      }
      return i >= 5 ? i : 0;
    };
    return { fine: false, start: tip(false), end: tip(true) };
  };
}

function trace(part: Part, pitch: number, support: boolean, classify: ReturnType<typeof strokeWidths>) {
  const { field, peak, paths } = part;
  const main: Polyline[] = [], detail: Polyline[] = [];
  if (peak.radius < 1.28 * pitch) {
    // A ribbon has two borders but reads as a single stroke.
    for (const cuts of paths) {
      if (cuts.at(-1)!.s < .75 * pitch) continue;
      const closed = dist(cuts[0]!, cuts.at(-1)!) < field.cell;
      const { fine, start, end } = classify(cuts);
      if (closed || fine || (!start && !end)) {
        (fine ? detail : main).push(smooth(closed ? cuts.slice(0, -1) : cuts, closed, pitch));
      } else {
        const last = cuts.length - 1 - end;
        if (start) detail.push(smooth(cuts.slice(0, start + 1), false, pitch));
        main.push(smooth(cuts.slice(start, last + 1), false, pitch));
        if (end) detail.push(smooth(cuts.slice(last), false, pitch));
      }
    }
    if (!main.length && !detail.length && peak.area > .22 * pitch * pitch) {
      main.push({ points: [peak, { x: peak.x + .002, y: peak.y }] });
    }
  } else {
    const rim = pitch * .48;
    const contours = extractContours(field, rim);
    const areas = contours.map(loop => {
      let area = 0;
      loop.points.forEach((p, i, ps) => {
        const q = ps[(i + 1) % ps.length]!;
        area += p.x * q.y - q.x * p.y;
      });
      return area;
    });
    // The outer boundary encloses the largest area. An ornate inner cutout
    // can have the longest perimeter, so contour order cannot determine roles.
    const outer = areas.reduce((a, b) => Math.abs(a) > Math.abs(b) ? a : b, 0);
    for (const [i, loop] of contours.entries()) {
      if (loop.length < 2.7 * pitch) continue;
      (areas[i]! * outer < 0 ? detail : main).push(smooth(loop.points, true, pitch));
    }
    // A broad silhouette with no interior drawing can carry a second, inset row.
    if (support && !part.holes.length && peak.radius >= pitch * 3.6) {
      const offset = Math.min(peak.radius * .46, pitch * 2.6);
      for (const loop of extractContours(field, rim + offset)) {
        if (loop.length >= pitch * 7) detail.push(smooth(loop.points, true, pitch));
      }
    }
  }
  return { main, detail };
}

const lengthOf = (line: Polyline) => sampler(line.points).length +
  (line.closed && line.points.length ? dist(line.points[0]!, line.points.at(-1)!) : 0);

export function uploadGuides(artwork: ArtworkLayers, recipe: Recipe): Guide[] {
  const stock = recipe.mode === 'small' ? recipe.pair[0] : recipe.pair[1];
  const size = spec(stock, recipe.profile), pitch = size.pitchMm;
  const shapes = artwork.placedShapes ?? [];
  const visible = artwork.layers.filter(l => l.role === 'stones' && l.areaMm2 > 0);
  const colours = new Set(visible.map(l => l.colour));
  const strokes = shapes.filter(s => s.stroke && colours.has(s.stroke) && s.strokeOpacity >= .5 && s.strokeWidthMm > 0);
  const widest = strokes.reduce((v, s) => Math.max(v, s.strokeWidthMm), 0);
  const weighted = strokes.some(s => s.strokeWidthMm < .88 * widest);
  const guides: Guide[] = [];
  for (const layer of visible) {
    const { colour } = layer;
    const painted = shapes.some(s => s.fill === colour && s.fillOpacity >= .5);
    const lines = strokes.filter(s => s.stroke === colour);
    if (!painted && lines.length) {
      // Preserve source curves exactly. Occluded segments must still obey the painted colour mask.
      const field = artwork.layers.length > 1 ? buildRegionField(layer.mask) : undefined;
      const styles = new Map<string, typeof lines>();
      for (const shape of lines) {
        const key = shape.strokeWidthMm + '/' + shape.strokeOpacity;
        const group = styles.get(key) ?? [];
        group.push(shape);
        styles.set(key,group);
      }
      const groups = [...styles.values()].map(group => {
        const shape = group[0]!;
        const paths = group.flatMap(s=>s.polylines).filter(line=>line.points.length>1);
        // Keep authored, weighted compound paths together in source order.
        const compound = weighted && group.length === 1;
        return { width:shape.strokeWidthMm, opacity:shape.strokeOpacity, compound, lines:compound ? paths : strokeRuns(paths) };
      }).sort((a,b)=>b.width-a.width || b.opacity-a.opacity);
      const longest = groups.reduce((max,g)=>g.lines.reduce((l,p)=>Math.max(l,lengthOf(p)),max),0);
      for (const group of groups) {
        if (group.compound) {
          guides.push({ colour, field, lines:group.lines, detail:group.width < .88 * widest });
          continue;
        }
        const runs = crossRuns(group.lines,pitch);
        group.lines.forEach((line,i)=>guides.push({ colour, field, lines:runs[i]!,
          detail:weighted ? group.width < .88 * widest : lengthOf(line) < longest * .68 }));
      }
      continue;
    }
    const field = buildRegionField(layer.mask);
    const parts = analyseParts({ field, shapes: [], pitch, hole: size.holeDiameterMm, minimum: size.minCentreDistanceMm });
    const classify = strokeWidths(parts, pitch);
    const largest = parts.reduce((max, p) => Math.max(max, p.peak.area), 0);
    for (const part of parts) {
      const sourcePart={id:colour+'-'+part.id,holes:part.holes,role:part.role};
      const minor = part.peak.area < .14 * largest;
      const { main, detail } = trace(part, pitch, !minor && parts.length <= 6, classify);
      if (main.length) guides.push({ colour, sourcePart, field: part.field, lines: main, detail: minor });
      if (detail.length) guides.push({ colour, sourcePart, field: part.field, lines: detail, detail: true });
      for (const {line,...branch} of narrowEnds(part,pitch)) {
        guides.push({ colour, sourcePart, field:part.field, lines:[line], detail:true, branch });
      }
    }
  }
  return guides.sort((a, b) => Number(a.detail) - Number(b.detail));
}
