import {
  AlignHorizontalJustifyCenter,
  BringToFront,
  CaseSensitive,
  Combine,
  Ellipsis,
  FlipHorizontal2,
  Gem,
  Group,
  Layers,
  Move,
  MoveHorizontal,
  PaintBucket,
  PenTool,
  Pencil,
  Pipette,
  RotateCw,
  Ruler,
  ScanLine,
  Shapes,
  Space,
  Spline,
  Type,
  Ungroup,
  WandSparkles,
  type LucideIcon,
} from 'lucide-react';
import { familyFaces, familyId } from '../alphabets/families';
import { sources } from '../alphabets/data';
import type { Pen } from '../drawing/model';
import { letterEditIssue } from '../letterAdjust';
import { fontName } from '../lettering/fonts';
import { isArabic, type Layer } from '../project';
import { stoneChoices } from './edits';

export type Item = {
  key: string;
  label: string;
  icon: LucideIcon;
  title?: string;
  group?: boolean;
  color?: string;
};
const item = (key: string, label: string, icon: LucideIcon, title?: string, group = false): Item => ({
  key,
  label,
  icon,
  title,
  group,
});
const colour = (color: string) => ({ ...item('color', 'Färg', Pipette), color });
const size = item('size', 'Storlek', Ruler);
const flip = item('flip', 'Vänd', FlipHorizontal2);
const order = item('order', 'Ordning', BringToFront);
const stone = (ss: string) => item('stone', ss, Gem, 'Stenstorlek');
const edit = item('edit', 'Redigera', Pencil);
const gaps = item('gaps', 'Mellanrum', Space);
export const more = item('more', 'Fler', Ellipsis, 'Fler verktyg');
export const layers = item('layers', 'Lager', Layers, 'Visa eller dölj lager');
export function toolbarItems(chosen: Layer[], pen?: Pen): Item[] {
  if (pen) {
    if (pen.erase) return [item('eraser', 'Suddgummi', PenTool), edit];
    const specific = {
      free: item('brush', 'Pensel', PenTool),
      scatter: item('radius', 'Penselradie', PenTool),
      arc: item('arc', 'Bågens höjd', Spline),
      seam: item('rows', 'Rader', AlignHorizontalJustifyCenter),
      line: null,
      oval: null,
      dot: null,
    }[pen.tool ?? 'free'];
    return [
      ...(specific ? [specific] : []),
      colour(pen.color),
      stone(pen.ss),
      ...(pen.tool === 'dot' ? [] : [gaps]),
      item('edit', 'Ritverktyg', PenTool),
    ];
  }
  const l = chosen[0];
  if (!l) return [];
  if (l.hidden || l.locked)
    return [item('inspect', l.hidden ? 'Dolt lager' : 'Låst lager', Layers, 'Visa egenskaper')];
  if (chosen.length > 1) {
    const group = l.group && chosen.every((k) => k.group === l.group);
    return [
      item('align', 'Justera', AlignHorizontalJustifyCenter),
      group ? item('ungroup', 'Dela grupp', Ungroup) : item('group', 'Gruppera', Group),
      item('combine', 'Kombinera', Combine),
      colour(l.color),
      order,
      flip,
    ];
  }
  const d = l.letterDesign;
  const list: Item[] = [];
  if (d || l.kind === 'text') {
    list.push(item('word', 'Text', Pencil, 'Redigera text'));
    if ((d && d.mode !== 'warp') || (!d && !isArabic(l.text ?? ''))) {
      const face = d && familyFaces.find((f) => f.id === familyId(d));
      const label = d
        ? (face?.family ??
          (d.mode === 'own' ? 'Eget alfabet' : (sources.find((f) => f.id === d.source)?.label ?? 'Alfabet')))
        : fontName(l.font);
      list.push(item('font', label, Type, 'Typsnitt och stil'));
    }
    if (
      !l.textPath &&
      !d?.seam &&
      (!d || d.layout === 'word' || d.mode === 'warp') &&
      !d?.word.includes('\n')
    )
      list.push(item('bend', 'Böj', Spline, undefined, true));
    if (d ? d.mode !== 'warp' && d.layout === 'word' : !isArabic(l.text ?? ''))
      list.push(item('space', 'Avstånd', MoveHorizontal));
    if (!letterEditIssue(l)) list.push(item('glyph', 'Tecken', CaseSensitive));
  } else list.push(edit);
  list.push(colour(d?.color ?? l.color));
  if (l.kind !== 'fabric') list.push(size);
  if (l.material === 'stone' && stoneChoices(l).length) list.push(stone(d?.ss ?? l.ss));
  if (d && familyId(d)) list.push(item('stencil', 'Schablon', ScanLine));
  if (l.kind === 'shape' || l.kind === 'text')
    list.push(item('material', l.material === 'stone' ? 'Strass' : 'Vinyl', Shapes, 'Material', true));
  if (l.material === 'stone' && !l.dots)
    list.push(item('fill', l.kind === 'stroke' ? 'Pensel' : 'Fyllning', PaintBucket), gaps);
  if (l.kind !== 'fabric')
    list.push(
      item('position', 'Position', Move, undefined, true),
      item('rotate', 'Rotera', RotateCw),
      flip,
      order
    );
  if (l.kind === 'text' || d) list.push(item('edit', 'Fler inställningar', WandSparkles));
  return list;
}
