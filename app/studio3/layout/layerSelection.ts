import type { Layer, Project } from '../project';
import type { Entry } from '../scene';
import { movable } from './arrange';

export type LayerSelection = {
  selectedIds?: string[];
  toggleSelection?: (id: string) => void;
  pickMany?: (ids: string[]) => void;
};

type MaterialRow = {
  material: Layer['material'];
  color: string;
  ids: string[];
  movable: string[];
  sizes: string[];
  count: number;
};

// Count what is on this face, including mirrored copies, accent channels and
// all-over fill. A colour match always selects whole layers, never loose stones.
export function materialRows(project: Project, entries: Entry[]) {
  const rows = new Map<string, MaterialRow>();
  for (const { layer, dots, vinyl } of entries) {
    const { id, material } = layer;
    const seen = new Set<string>();
    function add(color: string, ss?: string) {
      color = color.toLowerCase();
      const key = material + color;
      let row = rows.get(key);
      if (!row) {
        row = { material, color, ids: [], movable: [], sizes: [], count: 0 };
        rows.set(key, row);
      }
      if (!seen.has(key)) {
        seen.add(key);
        row.ids.push(id);
        if (movable(project, layer)) row.movable.push(id);
      }
      if (ss && !row.sizes.includes(ss)) row.sizes.push(ss);
      row.count++;
    }
    for (const point of dots) add(point.color, point.ss);
    for (const piece of vinyl) add(piece.color);
  }
  return Array.from(rows.values());
}
