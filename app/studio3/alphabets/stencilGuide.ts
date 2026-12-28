import type { StencilPlan } from './stencils';

const mm = (x: number) => x.toLocaleString('sv-SE', { maximumFractionDigits: 3 });
const fmt = (x: number) => Number(x.toFixed(4));
const line = (x: number, y: number, u: number, v: number, colour = '#425164', width = 0.23) =>
  '<line x1="' +
  fmt(x) +
  '" y1="' +
  y +
  '" x2="' +
  fmt(u) +
  '" y2="' +
  v +
  '" stroke="' +
  colour +
  '" stroke-width="' +
  width +
  '"/>';
const text = (x: number, y: number, message: string, size = 3.6, weight = 400) =>
  '<text x="' +
  fmt(x) +
  '" y="' +
  y +
  '" font-size="' +
  size +
  '" font-weight="' +
  weight +
  '">' +
  message +
  '</text>';

// Duplicate just the 20 mm overlap. The crosshairs on adjacent sheets fall
// exactly on top of each other when the SVGs are printed at actual size.
const paperWidth = 254,
  stride = paperWidth - 20,
  margin = 16,
  baseline = 123;
function sheet(plan: StencilPlan, i: number, pages: number) {
  const start = plan.left + i * stride;
  const end = Math.min(start + paperWidth, plan.right);
  const x = (v: number) => fmt(margin + v - start);
  const extra = plan.extra === undefined ? '' : ' · +' + mm(plan.extra) + ' mm';
  const title = plan.face.family + ' · ' + plan.face.variant + ' · SS10' + extra;
  let drawing = text(12, 13, title, 5.7, 700) + text(239, 13, 'A4    ' + (i + 1) + ' / ' + pages, 4, 700);
  drawing += text(
    12,
    22,
    'Hela ordet   ' +
      mm(plan.width) +
      ' × ' +
      mm(plan.height) +
      ' mm · ' +
      plan.dots.length +
      ' stenar · ' +
      plan.unique.size +
      ' kort'
  );
  drawing += line(margin, baseline, x(end), baseline);
  if (!i) drawing += text(margin - 5, baseline - 3, '0', 3.3, 700);
  for (const card of plan.steps) {
    for (const p of card.dots) {
      if (p.x < start || p.x > end) continue;
      const fill = card.kind === 'join' ? '#b21561' : card.kind === 'rim' ? '#6f52cb' : '#1b2230';
      drawing +=
        '<circle cx="' +
        x(p.x) +
        '" cy="' +
        fmt(baseline + p.y) +
        '" r="' +
        p.d / 2 +
        '" fill="' +
        fill +
        '"/>';
    }
  }
  // Both colours use the same left edge. Combine their step numbers and
  // stagger nearby labels to distinguish small joining cards from letters.
  const markers = new Map<number, number[]>();
  plan.steps.forEach((step, index) => {
    const left = step.frame.left;
    if (left >= start && left <= end) markers.set(left, [...(markers.get(left) ?? []), index + 1]);
  });
  const last = [-Infinity, -Infinity, -Infinity, -Infinity];
  for (const [left, numbers] of [...markers].sort(([a], [b]) => a - b)) {
    const pos = x(left);
    const row = last.findIndex((u) => pos > u);
    if (row === -1) continue;
    const label = numbers.join('/');
    last[row] = pos + 2 * label.length + 1;
    const y = 143 + row * 5;
    drawing += line(pos, baseline - 1, pos, y - 3, '#8d7786', 0.15) + text(pos - 0.8, y, label, 3, 700);
  }
  for (const u of [...(i > 0 ? [margin + 10] : []), ...(i + 1 < pages ? [margin + stride + 10] : [])])
    for (const y of [31, 162]) drawing += line(u - 2, y, u + 2, y) + line(u, y - 2, u, y + 2);
  drawing +=
    line(13, 172, 63, 172, '#181b30', 0.4) +
    line(13, 170, 13, 174) +
    line(63, 170, 63, 174) +
    text(13, 181, 'Kontrollera 50 mm', 3.6, 700);
  drawing +=
    text(74, 171, 'Liggande A4 · 100 % · Stäng av anpassning till sidan.', 3.7, 700) +
    text(74, 178, 'Siffrorna visar kortens vänsterkant. Lägg V-skårorna på baslinjen.') +
    text(
      74,
      185,
      pages > 1
        ? 'Lägg arken över varandra så att passkorsen möts.'
        : 'Använd ett kort i taget. Följ steglistan på nästa sida.'
    );
  return (
    '<section><svg xmlns="http://www.w3.org/2000/svg" width="286mm" height="194mm" ' +
    'viewBox="0 0 286 194" fill="#1b2230">' +
    drawing +
    '</svg></section>'
  );
}

export function printGuide(plan: StencilPlan) {
  const pages = Math.max(1, 1 + Math.ceil((plan.right - plan.left - paperWidth) / stride));
  const steps = plan.steps
    .map(
      (s, i) =>
        '<tr><td>' +
        (i + 1) +
        '</td><td>' +
        s.label +
        '</td><td>' +
        s.key +
        '.svg</td><td>' +
        mm(s.frame.left - plan.left) +
        ' mm</td><td>' +
        s.dots.length +
        '</td></tr>'
    )
    .join('');
  const instruction = plan.steps.some((s) => s.kind === 'rim')
    ? 'Lägg först kanterna och sedan mitten på samma plats. Använd en färg i taget.'
    : plan.steps.some((s) => s.kind === 'join')
      ? 'Lägg bokstäverna först och avsluta med skarvarna.'
      : '';
  return `<!doctype html><html lang="sv"><meta charset="utf-8"><title>Passningsguide · ${plan.face.family}</title>
<style>
@page{size:A4 landscape;margin:0}
*{box-sizing:border-box}
body{margin:0;background:#e8e9f0;color:#1b2230;font:11pt Arial,sans-serif}
section,article{width:286mm;margin:5mm auto;background:white;break-after:page}
article{padding:8mm 10mm;break-after:auto}
h1{font-size:16pt;overflow-wrap:anywhere;white-space:pre-wrap}
table{width:100%;border-collapse:collapse;text-align:left;font-variant-numeric:tabular-nums}
tr{break-inside:avoid;border-bottom:1px solid #acb4bc}
td,th{padding:1.6mm}
svg{display:block}
@media print{
  body{background:white}
  section{margin:0 auto;padding-top:7mm}
  article{margin:0 auto}
  table{font-size:10pt}
}
</style><body>
${Array.from({ length: pages }, (_, i) => sheet(plan, i, pages)).join('')}
<article><h1>${plan.word}</h1>
<p>${plan.face.family} · ${plan.face.variant} · SS10 · ${plan.steps.length} steg</p>
<p>Mät varje korts vänsterkant från noll på första arket. Lägg V-skårorna på baslinjen.
Använd ett kort i taget och återanvänd kort med samma filnamn. ${instruction}</p>
<table><thead><tr><th>Steg</th><th>Kort</th><th>Fil i mappen Kort</th><th>Från noll</th><th>Stenar</th></tr></thead>
<tbody>${steps}</tbody></table></article></body></html>`;
}
