import type { Stone, StoneSizeId } from '../types/index';
import { assertValid, colourOf, dist, type AutoProject } from '../project/autoProject';
import { createBasicSvgExport } from '../export/svgExport';
import { createRhinestoneTemplate } from '../template/createTemplate';
import { productionPlan } from '../split/productionPlan';
import { ASSUMED_SHEET_SHIFT_MM, verifyCutSheets } from './cutSheets';
import { checkExportReadiness } from './exportReadiness';
import { minimumHoleGap } from '../quality/artworkQuality';
import { spec } from '../artwork/sizeQuality';
import { getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';

type Sheet = { name: string; svg: string; originX: number; originY: number; width: number; height: number; mirror: boolean; colour: string; size: StoneSizeId; ids: string[] };
type Pack = { mat: number; longSide: number; padding: number; files: Sheet[]; profile: string; status: 'PROV'; registrationMm: number; version: 1 };
const template = (stones: Stone[]) => createRhinestoneTemplate({ id: 'trial', name: 'PROV', stones });
export function proof(p: AutoProject, mat = 280, mirror = false, longSide = mat, padding = 1): Pack {
  assertValid(p);
  if (![longSide,padding].every(Number.isFinite) || longSide < mat || longSide > 1000 || padding < 0 || 2*padding >= mat || !Number.isFinite(mat) || mat < 10 || mat > 1000) throw Error('Ogiltigt mattmått.');
  const errors = checkExportReadiness(template(p.stones)).issues.filter(i => i.severity === 'error');
  if (errors.length) throw Error(errors[0]!.message);
  const files: Sheet[] = [];
  const plan=productionPlan(template(p.stones),mat,longSide,padding);
  if (!plan.splittable) throw Error('Motivet ryms inte på vald matta.');
  for (const part of plan.parts) {
      const group = part.stones;
      const originX = part.minX - padding, originY = part.minY - padding, width = part.widthMm + 2*padding, height = part.heightMm + 2*padding;
      const colour = colourOf(group[0]!), size = group[0]!.stoneSize;
      const ids = part.stones.map(s => s.id);
      const stones = part.stones.map((s, i) => ({
        id: 'p' + i, stoneSize: size, holeDiameterMm: s.holeDiameterMm, metadata: { stoneColour: colour },
        center: { x: mirror ? width - (s.center.x - originX) : s.center.x - originX, y: s.center.y - originY }
      }));
      const svg = createBasicSvgExport(template(stones), { paddingMm: padding, decimalPlaces: 10, uncalibratedOverride: true });
      const name = 'PROV-' + (files.length + 1) + '-' + size + '-' + colour.slice(1) + '.svg';
      files.push({ name, svg, originX, originY, width, height, mirror, colour, size, ids });
  }
  return { files, mat, longSide, padding, profile: p.recipe.profile, registrationMm: ASSUMED_SHEET_SHIFT_MM, status: 'PROV', version: 1 };
}

// Read only the strict trial dialect. Reject extra attributes, transforms,
// hidden geometry, entity declarations and additional groups or cut paths.
// This parser never calls the exporter, the importer or the planner.
const frame = /^<\?xml version="1\.0" encoding="UTF-8"\?>\s*<svg\s+xmlns="http:\/\/www\.w3\.org\/2000\/svg"\s+width="([\d.]+)mm"\s+height="([\d.]+)mm"\s+viewBox="0 0 ([\d.]+) ([\d.]+)"\s+data-template-id="trial"\s+data-template-name="PROV"\s+data-unit="mm"\s+data-calibration="uncalibrated-override"\s*>\s*<title>PROV<\/title>\s*<desc>[^<]+<\/desc>\s*<g id="guide" \/>\s*<g id="cuts" \/>\s*<g id="stones">\s*([\s\S]*?)\s*<\/g>\s*<g id="labels" \/>\s*<\/svg>$/;
const hole = /^<circle id="stone-p(\d+)" cx="(\d+(?:\.\d+)?)" cy="(\d+(?:\.\d+)?)" r="(\d+(?:\.\d+)?)" fill="none" stroke="#000000" stroke-width="0.05" data-stone-id="p(\d+)" data-stone-size="(SS\d+)" data-hole-diameter-mm="([\d.]+)" data-stone-colour="(#[0-9a-f]{6})" \/>$/;
function requireProof(ok: unknown, reason: string): asserts ok {
  if (!ok) throw Error('Provexport stoppad. ' + reason);
}
export function verifyProof(p: AutoProject, pack: Pack) {
  assertValid(p);
  requireProof(pack.profile === p.recipe.profile && pack.registrationMm === ASSUMED_SHEET_SHIFT_MM && Number.isFinite(pack.padding) && pack.padding >= 0 && 2*pack.padding < pack.mat && pack.status === 'PROV' && pack.version === 1 && Number.isFinite(pack.mat) && pack.mat >= 10 && pack.mat <= 1000 && pack.longSide >= pack.mat && pack.longSide <= 1000, 'Fel profil eller mått.');
  const pending = new Map(p.stones.map(s => [s.id, s])), seen = new Set<string>();
  const result: Stone[] = [];
  let deviation = 0;
  for (const f of pack.files) {
    const m = frame.exec(f.svg);
    requireProof(m && Number(m[1]) === Number(m[3]) && Number(m[2]) === Number(m[4]) &&
      Math.abs(Number(m[1]) - f.width) < 1e-8 && Math.abs(Number(m[2]) - f.height) < 1e-8 &&
      Math.min(f.width,f.height) <= pack.mat + 1e-8 && Math.max(f.width,f.height) <= pack.longSide + 1e-8 && typeof f.mirror === 'boolean' &&
      [f.originX, f.originY, f.width, f.height].every(Number.isFinite) && !seen.has(f.name), 'Skala, filnamn eller SVG-struktur.');
    seen.add(f.name);
    const items = m[5]!.split(/\s*\n\s*/);
    requireProof(items.length === f.ids.length, 'Fel antal hål.');
    const local: Stone[] = [];
    for (const [i, row] of items.entries()) {
      const c = hole.exec(row), id = f.ids[i]!, s = pending.get(id);
      requireProof(c && s && String(i) === c[1] && c[1] === c[5] && c[6] === s.stoneSize && s.stoneSize === f.size &&
        c[8] === f.colour && f.colour === colourOf(s), 'Fel sten, lager eller dubbelt hål.');
      const x = Number(c[2]), y = Number(c[3]), r = Number(c[4]);
      const center = { x: f.originX + (f.mirror ? f.width - x : x), y: f.originY + y };
      const error = Math.max(dist(center, s.center), Math.abs(2 * r - s.holeDiameterMm));
      requireProof(error <= 1e-8 && Math.abs(Number(c[7]) - r * 2) < 1e-9 && r > 0 && x >= r && y >= r && x + r <= Number(m[1]) && y + r <= Number(m[2]), 'Fel läge eller diameter för ' + id + '.');
      deviation = Math.max(deviation, error);
      local.push({
        id: 'p' + i, stoneSize: s.stoneSize, holeDiameterMm: s.holeDiameterMm, metadata: { stoneColour: f.colour },
        center: { x: f.mirror ? f.width - (s.center.x - f.originX) : s.center.x - f.originX, y: s.center.y - f.originY }
      });
      pending.delete(id);
      result.push({ ...s, center, holeDiameterMm: r * 2 });
    }
    // Also verify this exact trial file using the production reader and the
    // regular importer. Trial status is mandatory even with measured holes.
    verifyCutSheets(template(local), [f.svg], { uncalibratedOverride:true, paddingMm:pack.padding, decimalPlaces:10 });
  }
  requireProof(!pending.size, 'Sten saknas.');
  const gap = minimumHoleGap(result);
  requireProof(gap >= getMinimumEdgeSpacingMm(pack.profile), 'Materialbryggan är för smal efter avrundning.');
  const sizes = new Map(p.recipe.pair.map(id => [id, spec(id).visible]));
  const clearance = minimumHoleGap(result.map(s => ({ center: s.center, holeDiameterMm: sizes.get(s.stoneSize)! })));
  requireProof(clearance >= pack.registrationMm * 2, 'För liten marginal för inpassning.');
  return { count: result.length, gap, clearance, deviation };
}
export function manifest(p: AutoProject, pack: Pack) {
  const report = verifyProof(p, pack);
  return JSON.stringify({
    ...pack, report, production: false, registrationBasis: 'Assumed opposing sheet shifts, not measured',
    sourceWidthMm: p.recipe.width, unit: 'mm', profileVersion: 'e1', minBridgeMm: getMinimumEdgeSpacingMm(pack.profile),
    sizes: p.recipe.pair.map(id => ({
      ...spec(id), holeDiameterMm: p.recipe.measurements?.[id] ?? spec(id).holeDiameterMm,
      measuredDiameterMm: null
    })), origin: 'upper left, x right, y down, reflect local x about sheet centre before adding origin if mirrored',
    files: pack.files.map(f => ({ ...f, svg: undefined }))
  }, null, 2);
}
