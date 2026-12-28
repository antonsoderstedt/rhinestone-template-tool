import { add, isArabic, layerBase, type Layer, type Project } from '../project';
import { makeText } from '../lettering';
import { textGuide } from '../lettering/path';
import { garmentOrigin, ground } from '../preview/ground';
import { needsFit, pointBounds, validateLayout, type PanelLayout } from './data';

export type Treatment = 'fit' | 'denim' | 'arc' | 'label';
export async function proposeParts(p: Project, panels: PanelLayout, action: Treatment, word: string) {
  validateLayout(panels);
  if (needsFit(panels, p.garment)) throw Error('Måtten har ändrats. Kontrollera passpunkterna först.');
  const outside = pointBounds(panels, p.garment);
  if (outside) throw Error(outside);
  let project = { ...p, panels };
  const refit =
    needsFit(p.panels ?? panels, p.garment) ||
    JSON.stringify(p.panels?.marks) !== JSON.stringify(panels.marks);
  if (refit || action === 'arc' || action === 'label') {
    for (const l of p.layers) {
      if (l.side !== 'back' || l.kind !== 'text' || (!l.sleeveArc && !l.neckLabel)) continue;
      // Hidden lettering keeps its own word but must fit the accepted stations
      // before it can safely be revealed on another model.
      const replace = !l.hidden && (l.sleeveArc ? action === 'arc' : action === 'label');
      if (!replace && !refit) continue;
      if (l.locked) throw Error('Lås upp ' + l.name + ' före ny passning.');
      const fitted = await fitLetter(
        project,
        panels,
        l.sleeveArc ? 'arc' : 'label',
        replace ? word : l.text!,
        l,
      );
      project = { ...project, layers: project.layers.map((v) => (v === l ? fitted : v)) };
    }
  }
  if (action === 'fit') return project;
  if (action === 'denim') {
    if (!panels.legs) throw Error('Välj ett par byxor i Plagg.');
    if (p.layers.some((l) => l.kind === 'fabric'))
      throw Error('Det finns redan ett heltäckande lager. Granska det under All-over.');
    return add(
      project,
      (['front', 'back'] as const).map((side) => {
        const { face } = ground({ ...p.garment, side });
        return layerBase('fabric', 'Heltäckande · ' + (side === 'back' ? 'bak' : 'fram'), {
          side,
          x: face.x,
          y: face.y,
          width: face.w,
          ss: 'SS10',
          style: 'hex',
          extra: 4,
          limit: 40000,
          protection: { pockets: true, seams: true, mm: 6 },
        });
      }),
    );
  }
  const garment = { ...p.garment, side: 'back' as const };
  if (
    project.layers.some(
      (l) =>
        l.side === 'back' && l.kind === 'text' && !l.hidden && (action === 'arc' ? l.sleeveArc : l.neckLabel),
    )
  )
    return { ...project, garment };
  return add({ ...project, garment }, [await fitLetter(project, panels, action, word)]);
}
async function fitLetter(
  p: Project,
  panels: PanelLayout,
  action: 'label' | 'arc',
  word: string,
  old?: Layer,
): Promise<Layer> {
  const garment = { ...p.garment, side: 'back' as const };
  const { face, zones } = ground(garment);
  const tracking = isArabic(word) ? undefined : old?.tracking;
  if (!zones.armL || !zones.armR || panels.legs) throw Error('Välj en överdel med två ärmar.');
  if (action === 'label') {
    if (!zones.neck) throw Error('Den här modellen saknar en markerad nacke.');
    const [, x, y, width] = zones.neck;
    const label = await makeText(
      word.trim(),
      Math.min(88, width * 0.88),
      old?.font ?? 'archivo-black',
      0,
      old?.ss ?? 'SS6',
      undefined,
      tracking,
    );
    return {
      ...label,
      ...old,
      ...labelGeometry(label),
      name: 'Nacketikett · ' + label.text,
      neckLabel: true,
      x,
      y,
      side: 'back',
    };
  }
  const [a, b, c] = panels.marks.filter((m) => m.side === 'back');
  const origin = garmentOrigin(face);
  // Smooth interpolation through the measured three stations with short sleeve extensions.
  const left = Math.min(a.x - face.w * 0.025, zones.armL[1] - origin.x);
  const right = Math.max(c.x + face.w * 0.025, zones.armR[1] - origin.x);
  const through = (x: number) =>
    (a.y * (x - b.x) * (x - c.x)) / ((a.x - b.x) * (a.x - c.x)) +
    (b.y * (x - a.x) * (x - c.x)) / ((b.x - a.x) * (b.x - c.x)) +
    (c.y * (x - a.x) * (x - b.x)) / ((c.x - a.x) * (c.x - b.x));
  const line = textGuide(
    Array.from({ length: 65 }, (_, i) => {
      const x = left + ((right - left) * i) / 64;
      return { x: x + origin.x, y: through(x) + origin.y };
    }),
  );
  const label = await makeText(word.trim(), line.width, old?.font ?? 'archivo-black', 0, old?.ss ?? 'SS6', {
    ...line,
    anchor: { ...line, source: layerBase('stroke', 'Båge') },
  }, tracking);
  return {
    ...label,
    ...old,
    ...labelGeometry(label),
    sleeveArc: true,
    side: 'back',
    name: 'Ärmbåge · ' + label.text,
  };
}
function labelGeometry({ x, y, rotation, width, curve, tracking, font, textPath, text, rings }: Layer) {
  return { x, y, rotation, width, curve, tracking, font, textPath, text, rings };
}
