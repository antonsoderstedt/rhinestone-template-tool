import { zipSync, strToU8 } from 'fflate';
import { exportSheets } from '../../studio2/studio3Cut';
import { models } from '../../studio2/wardrobe';
import { assemble, describePoints, path } from './scene';
import { bounds, parseProject, type Project } from './project';
type FileEntry = { name: string; data: string };

export function exportTrial(project: Project): FileEntry[] {
  const p = parseProject(JSON.stringify(project)),
    out: FileEntry[] = [];
  const garment = models[p.garment.model][0];
  const notes = [
    'Studio 3.0 · PROV',
    p.name,
    garment + ' · ' + p.garment.size,
    p.garment.measurement ? 'Egna mått. Kontrollera tryckytan.' : 'Uppskattade mått. Mät plagget före överföring.',
    'Bara synliga lager ingår. Kontrollera arkens storlek i mm efter import.',
    'Vinylen är redan spegelvänd. Stenmallarna är rättvända. Fäst varje ark som en enhet.',
    'Placering visar motivet som det ska bäras. Den filen är endast en guide.',
    'Prova först material, håldiameter och passning på din maskin.',
  ];
  for (const side of ['front', 'back'] as const) {
    if (!p.layers.some((l) => !l.hidden && l.side === side)) continue;
    const root = side === 'front' ? 'Fram/' : 'Bak/';
    const scene = assemble({ ...p, garment: { ...p.garment, side } });
    const { vinyl, dots, face } = scene;
    if (scene.errors.length) throw Error(root.slice(0, -1) + ' · ' + scene.errors.join(' '));
    if (dots.length) {
      const result = exportSheets(dots);
      if (result.errors.length || !result.files.length)
        throw Error(result.errors.join(' ') || 'Inga strassark skapades.');
      for (const f of result.files) out.push({ name: root + 'strass/' + f.name, data: f.svg });
    }
    const colors = new Set(vinyl.map((v) => v.color));
    for (const color of colors) {
      const pieces = vinyl.filter((v) => v.color === color);
      const box = bounds(pieces.flatMap((v) => v.rings.flat()));
      if (box.w > 287 || box.h > 577)
        throw Error(
          'Vinylmotivet är för stort för ett ark på 29 × 58 cm. Minska bredden eller avståndet mellan delarna.'
        );
      const width = +(box.w + 2).toFixed(4),
        height = +(box.h + 2).toFixed(4);
      const paths = pieces.map((v) => {
        const d = path(
          v.rings.map((r) => r.map((q) => ({ x: width / 2 + box.x - q.x, y: height / 2 + q.y - box.y })))
        );
        if (!d) throw Error('En vinylkontur saknas.');
        return `<path d="${d}" fill="${color}" fill-rule="evenodd"/>`;
      });
      out.push({
        name: root + 'vinyl/PROV-speglad-' + color.slice(1) + '.svg',
        data: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">${paths.join('')}</svg>`,
      });
    }
    const fabric = path(face.rings.map((r) => r.map(([x, y]) => ({ x, y }))));
    const guide = `<svg xmlns="http://www.w3.org/2000/svg" width="${face.w}mm" height="${face.h}mm" viewBox="${face.x - face.w / 2} ${face.y - face.h / 2} ${face.w} ${face.h}"><title>Placering · ej skärfil</title><path d="${fabric}" fill-rule="evenodd" fill="${p.garment.tone}"/>${vinyl.map((v) => `<path d="${v.path}" fill="${v.color}" fill-rule="evenodd"/>`).join('')}${dots.map((d) => `<circle cx="${d.x}" cy="${d.y}" r="${d.d / 2}" fill="${d.color}"/>`).join('')}</svg>`;
    out.push({ name: root + 'guide/placering-ej-skarfil.svg', data: guide });
    out.push({
      name: root + 'guide/placering-mm.json',
      data: JSON.stringify({
        garment,
        side,
        origin: 'x=0 mittlinje, y=0 bildens överkant, mm',
        face,
        dots,
        vinyl,
      }),
    });
    notes.push(
      '',
      root.slice(0, -1) + ' · ' + dots.length + ' stenar · ' + colors.size + ' vinylfärger',
      ...describePoints(dots).map((r) => r.ss + ' ' + r.color + ' × ' + r.count),
      ...scene.entries.map(
        ({ layer: l, width, height }) =>
          l.name +
          ' · ' +
          width.toFixed(1) +
          ' × ' +
          height.toFixed(1) +
          ' mm' +
          (l.pair ? ' per sida' : '') +
          ' · mitt ' +
          l.x.toFixed(1) +
          ', ' +
          l.y.toFixed(1) +
          ' mm' +
          (l.pair ? ' + spegelpar' : '')
      )
    );
  }
  if (!out.length) throw Error('Lägg till ett synligt lager först.');
  out.push({ name: 'LAS-MIG.txt', data: notes.join('\n') });
  return out;
}
export function archive(files: FileEntry[]) {
  return zipSync(Object.fromEntries(files.map((f) => [f.name, strToU8(f.data)])), { level: 4 });
}
