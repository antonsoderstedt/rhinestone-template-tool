import type { DragEvent } from 'react';
import { libraryLayer } from '../apply';
import { checkedPlacement } from '../changeGuard';
import { add, type Point, type Project } from '../project';
import { assemble } from '../scene';
import type { IdeaItem } from './ideas';

// Retain data in this tab only. Treat external drags as unrelated even when
// they advertise a studio MIME type. The token never contains a name or file.
const type = 'application/x-studio3-motif';
let source: { p: Project; item: IdeaItem; id: string; until: number } | undefined;
export function dragCard(transfer: DataTransfer, p: Project, item: IdeaItem) {
  const id = crypto.randomUUID();
  source = { p, item, id, until: Date.now() + 60000 };
  transfer.effectAllowed = 'copy';
  transfer.setData(type, id);
}
export function endDrag() {
  source = undefined;
}

export function droppedProject(p: Project, item: IdeaItem, point: Point) {
  if (item.review || item.pairLayout || item.placement || item.text)
    throw Error('Öppna kortet och granska motivet före placering.');
  if (![point.x, point.y].every(Number.isFinite)) throw Error('Välj en punkt på plagget.');
  const layer = libraryLayer(item);
  const next = add(p, [{ ...layer, x: point.x, y: point.y, side: p.garment.side }]);
  const after = assemble(next);
  if (after.issueIds.has(next.layers.at(-1)!.id))
    throw Error('Motivet fick inte plats här. Prova en ledig yta eller öppna kortet.');
  return checkedPlacement(p, next, after);
}

export function libraryDrop(
  p: Project,
  coords: (event: DragEvent<HTMLElement>) => Point,
  change: (project: Project, id: string) => true | undefined,
  notice: (message: string) => void,
  blocked: boolean
) {
  return {
    onDragOver(e: DragEvent<HTMLElement>) {
      if (!source || !e.dataTransfer.types.includes(type)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = blocked || p !== source.p ? 'none' : 'copy';
    },
    onDrop(e: DragEvent<HTMLElement>) {
      if (!source || !e.dataTransfer.types.includes(type)) return;
      e.preventDefault();
      const payload = source;
      endDrag();
      if (
        blocked ||
        p !== payload.p ||
        Date.now() > payload.until ||
        e.dataTransfer.getData(type) !== payload.id
      )
        return notice('Dra motivet på nytt till den aktiva sidan.');
      if ((e.target as Element | undefined)?.closest?.('button,input,select,textarea,a')) return;
      try {
        const next = droppedProject(p, payload.item, coords(e));
        if (change(next, next.layers.at(-1)!.id)) notice('Motivet ligger på plagget. Finjustera i Lager.');
      } catch (error) {
        notice(error instanceof Error ? error.message : 'Motivet kunde inte placeras.');
      }
    },
  };
}
