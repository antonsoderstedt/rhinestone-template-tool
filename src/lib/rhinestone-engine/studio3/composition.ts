/** An editable drawing in a 0..100 design coordinate system. Model output never supplies hole geometry. */
export const marks = [
  'path',
  'loop',
  'flow',
  'scatter',
  'spiral',
  'radial',
  'field',
  'flower',
  'leaf',
  'star',
  'cross',
  'diamond',
  'heart',
  'butterfly',
  'circle',
  'moon',
  'polygon',
  'void',
] as const;
export type Mark = (typeof marks)[number];
export type Part = {
  kind: Mark;
  x: number;
  y: number;
  w: number;
  h: number; // centre and extent in percent of a frame
  tilt: number; // -180..180 degrees
  count: number; // repeat 1..12, along the guide or height of the frame
  turns: number; // 1..12 cycles, petals or sides
  ink: number; // palette index 0..4
  fill: 'outline' | 'solid' | 'double';
  points?: [number, number][]; // path or loop controls, relative to this part's bbox in 0..100
};
export type Drawing = { title: string; palette: string[]; parts: Part[] };
export type XY = { x: number; y: number };
export type Frame = XY & { w: number; h: number; guide?: XY[] };
// Explicit workshop dimensions in mm, separate from the model's normalized drawing.
export type Layout = {
  ringStep?: number;
  centreStone?: boolean;
  rows?: number;
  rowStep?: number;
  wave?: number;
};
export type Paint = {
  layout?: Layout;
  part: Part;
  frame: Frame;
  seed: number;
  sizes: { ss: string; d: number }[];
  color: string;
  gap: number;
  limit: number;
  fade: 'up' | 'down' | 'none' | 'radial';
};
export type Painted = { dots: (XY & { ss: string; d: number; color: string })[]; rings: XY[][] };
