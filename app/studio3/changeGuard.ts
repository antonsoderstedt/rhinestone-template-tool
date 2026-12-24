import { parseProject, type Project } from './project';
import { assemble, type Scene } from './scene';

// All-over placements are generated around other layers. Protect actual stone
// positions even when the locked layer's own settings have not changed.
export function lockedFillError(p: Project, next: Project, before?: Scene, after?: Scene) {
  const checked = new Set<string>();
  for (const layer of p.layers) {
    if (layer.kind !== 'fabric' || !layer.locked || layer.hidden || checked.has(layer.side)) continue;
    const active = p.layers.filter(
      (l) =>
        l.side === layer.side &&
        l.kind === 'fabric' &&
        l.locked &&
        !l.hidden &&
        next.layers.some((item) => item.id === l.id && item.locked && !item.hidden)
    );
    checked.add(layer.side);
    if (!active.length) continue;
    const scene = (project: Project, cached?: Scene) => {
      if (project.garment.side === layer.side) return cached ?? assemble(project);
      return assemble({ ...project, garment: { ...project.garment, side: layer.side } });
    };
    const old = scene(p, before);
    const current = scene(next, after);
    for (const { id } of active) {
      const dots = old.entries.find((x) => x.layer.id === id)?.dots;
      const newDots = current.entries.find((x) => x.layer.id === id)?.dots;
      if (
        dots?.length !== newDots?.length ||
        dots?.some((d, i) => {
          const other = newDots?.[i];
          return (
            !other ||
            d.x !== other.x ||
            d.y !== other.y ||
            d.d !== other.d ||
            d.ss !== other.ss ||
            d.color !== other.color
          );
        })
      )
        return 'Det här skulle flytta stenar på ett låst heltäckande lager. Lås upp det i Lager först.';
    }
  }
}

// Reject imports before they reach the undo history or displace the saved draft.
export function checkedPlacement(p: Project, next: Project, after?: Scene) {
  if (next.layers.length > 160)
    throw Error('Högst 160 lager i ett projekt. Spara en kopia och dela upp arbetet.');
  try {
    parseProject(JSON.stringify(next));
  } catch {
    throw Error(
      'Förslaget går inte att spara i det här projektet. Prova färre stenar eller ett nytt projekt. Originalet är kvar.'
    );
  }
  const problem = lockedFillError(p, next, undefined, after);
  if (problem) throw Error(problem);
  return next;
}
