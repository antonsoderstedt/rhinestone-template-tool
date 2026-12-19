/**
 * A true-size PDF of an exported design: the holes as vector circles, a 50 mm check square, a title and a colour legend.
 *
 * Pure and deterministic. The PDF is written by hand (no library, no rasterising): one page, the size of the design plus a margin, 1 mm in
 * the design is exactly 1 mm on the paper. It reads the finished SVG text (the same one that is exported) so there is one source of truth for
 * where the holes are. SVG stays the primary export; this is for printing and for showing a customer.
 */

export const PDF_CHECK_SQUARE_MM = 50;
const PT_PER_MM = 72 / 25.4;
const MARGIN_MM = 10;

export interface PdfCircle {
  x: number;
  y: number;
  r: number;
  colour: string | null;
}

export interface TrueSizePdfOptions {
  title: string;
}

/** Holes (cx, cy, r in mm) and their stone colour (when the SVG has one), read from the exported SVG text. */
export function readSvgCircles(svg: string): { circles: PdfCircle[]; minX: number; minY: number; widthMm: number; heightMm: number } | null {
  const root = svg.match(/<svg\b[^>]*>/);
  if (!root) return null;
  const viewBox = root[0].match(/viewBox="([-\d.eE+\s]+)"/);
  if (!viewBox) return null;
  const [minX, minY, widthMm, heightMm] = viewBox[1]!.trim().split(/\s+/).map(Number);
  if (![minX, minY, widthMm, heightMm].every((n) => Number.isFinite(n)) || widthMm! <= 0 || heightMm! <= 0) return null;
  const circles: PdfCircle[] = [];
  for (const tag of svg.match(/<circle\b[^>]*>/g) ?? []) {
    const num = (name: string) => {
      const m = tag.match(new RegExp(`\\s${name}="([-\\d.eE+]+)"`));
      return m ? Number(m[1]) : NaN;
    };
    const x = num('cx');
    const y = num('cy');
    const r = num('r');
    if (![x, y, r].every((n) => Number.isFinite(n)) || r <= 0) continue;
    const colour = tag.match(/data-stone-colou?r="(#[0-9a-fA-F]{6})"/)?.[1]?.toLowerCase() ?? null;
    circles.push({ x, y, r, colour });
  }
  return { circles, minX: minX!, minY: minY!, widthMm: widthMm!, heightMm: heightMm! };
}

const num = (value: number) => (Math.round(value * 1000) / 1000).toString();
const pdfText = (text: string) =>
  text.replace(/[^\x20-\x7e]/g, (ch) => ({ å: 'a', ä: 'a', ö: 'o', Å: 'A', Ä: 'A', Ö: 'O', é: 'e', '×': 'x', '–': '-' } as Record<string, string>)[ch] ?? '?')
    .replace(/[\\()]/g, (ch) => `\\${ch}`);
const rgb = (hex: string) => [1, 3, 5].map((i) => num(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');

/** A circle as four Bezier curves, in points, with the page origin at the bottom left. */
function circlePath(cx: number, cy: number, r: number): string {
  const k = 0.5522847498 * r;
  return [
    `${num(cx + r)} ${num(cy)} m`,
    `${num(cx + r)} ${num(cy + k)} ${num(cx + k)} ${num(cy + r)} ${num(cx)} ${num(cy + r)} c`,
    `${num(cx - k)} ${num(cy + r)} ${num(cx - r)} ${num(cy + k)} ${num(cx - r)} ${num(cy)} c`,
    `${num(cx - r)} ${num(cy - k)} ${num(cx - k)} ${num(cy - r)} ${num(cx)} ${num(cy - r)} c`,
    `${num(cx + k)} ${num(cy - r)} ${num(cx + r)} ${num(cy - k)} ${num(cx + r)} ${num(cy)} c h`,
  ].join('\n');
}

/** How many holes of each stone colour, most first (ties by colour). Holes with no colour are not counted. Pure. */
export function colourLegendOf(circles: readonly PdfCircle[]): Array<[colour: string, count: number]> {
  const counts = new Map<string, number>();
  for (const c of circles) if (c.colour) counts.set(c.colour, (counts.get(c.colour) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

/** The PDF as bytes, or null when the SVG has no size or no holes. */
export function createTrueSizePdf(svg: string, options: TrueSizePdfOptions): Uint8Array | null {
  const read = readSvgCircles(svg);
  if (!read || read.circles.length === 0) return null;
  const { circles, minX, minY, widthMm, heightMm } = read;

  // colour legend: how many holes of each colour
  const legend = colourLegendOf(circles);

  const legendRowY = (index: number) => 25 + index * 6;
  // The caption consumes 25 mm before the first baseline. Leave room for
  // descenders and the swatch below the last baseline, then a full margin.
  const legendBottom = legend.length ? legendRowY(legend.length - 1) + 2 : 0;
  const belowMm = Math.max(PDF_CHECK_SQUARE_MM, legendBottom) + MARGIN_MM;
  const pageWmm = Math.max(Math.ceil(widthMm + MARGIN_MM * 2), PDF_CHECK_SQUARE_MM + 80 + MARGIN_MM * 2);
  const pageHmm = Math.ceil(heightMm + MARGIN_MM + belowMm + MARGIN_MM);
  const W = pageWmm * PT_PER_MM;
  const H = pageHmm * PT_PER_MM;
  // design (x, y in mm, y down) to page points (y up)
  const px = (x: number) => (MARGIN_MM + (x - minX)) * PT_PER_MM;
  const py = (y: number) => H - (MARGIN_MM + (y - minY)) * PT_PER_MM;

  const out: string[] = ['q', '0.2 w'];
  for (const c of circles) {
    out.push(c.colour ? `${rgb(c.colour)} RG` : '0 0 0 RG');
    out.push(circlePath(px(c.x), py(c.y), c.r * PT_PER_MM), 'S');
  }
  // check square, 50 mm, below the design
  const sqTop = MARGIN_MM + heightMm + MARGIN_MM;
  const sx = MARGIN_MM * PT_PER_MM;
  const sy = H - (sqTop + PDF_CHECK_SQUARE_MM) * PT_PER_MM;
  out.push('0 0 0 RG', '0.5 w', `${num(sx)} ${num(sy)} ${num(PDF_CHECK_SQUARE_MM * PT_PER_MM)} ${num(PDF_CHECK_SQUARE_MM * PT_PER_MM)} re S`);

  const textX = (MARGIN_MM + PDF_CHECK_SQUARE_MM + 6) * PT_PER_MM;
  const line = (text: string, yMm: number, size = 9) =>
    out.push('BT', `/F1 ${size} Tf`, `${num(textX)} ${num(H - (sqTop + yMm) * PT_PER_MM)} Td`, `(${pdfText(text)}) Tj`, 'ET');
  const title = options.title || 'Design';
  const maxChars = Math.floor((W - textX - MARGIN_MM * PT_PER_MM) / 12);
  line(title.length > maxChars ? title.slice(0, maxChars - 3) + '...' : title, 5, 12);
  line(`${Math.round(widthMm)} x ${Math.round(heightMm)} mm, ${circles.length} stones`, 11);
  line(`Print at 100%. Check the ${PDF_CHECK_SQUARE_MM} mm square.`, 17);
  legend.forEach(([hex, count], i) => {
    const y = legendRowY(i);
    out.push(`${rgb(hex)} rg`, `${num(textX)} ${num(H - (sqTop + y) * PT_PER_MM - 2)} ${num(4 * PT_PER_MM)} ${num(4 * PT_PER_MM)} re f`, '0 g');
    out.push('BT', '/F1 9 Tf', `${num(textX + 6 * PT_PER_MM)} ${num(H - (sqTop + y) * PT_PER_MM)} Td`, `(${hex} x ${count}) Tj`, 'ET');
  });
  out.push('Q');
  const content = out.join('\n');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(W)} ${num(H)}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;
  return bytes;
}
