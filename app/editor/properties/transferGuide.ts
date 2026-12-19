import type { Stone } from '@/src/lib/rhinestone-engine/types';

type Layout = { stones: Stone[]; stepX: number; stepY: number };

// Windows centred on the physical join, one dot per real hole. Printable aids
// are deliberately kept out of the cutter's document.
export function joinWindow(layout: Layout, xStep: number, yStep: number, width: number, height: number) {
  const dots: { x: number; y: number; r: number; first: boolean }[] = [];
  const { stones } = layout;
  const bounds = stones.reduce(
    (b, s) => {
      const { x, y } = s.center,
        r = s.holeDiameterMm / 2;
      return [Math.min(b[0], x - r), Math.min(b[1], y - r), Math.max(b[2], x + r), Math.max(b[3], y + r)];
    },
    [Infinity, Infinity, -Infinity, -Infinity],
  );
  const cx = (bounds[0] + bounds[2] + xStep) / 2,
    cy = (bounds[1] + bounds[3] + yStep) / 2;
  for (const dx of xStep ? [0, xStep] : [0])
    for (const dy of yStep ? [0, yStep] : [0])
      for (const s of stones) {
        const x = s.center.x + dx - cx,
          y = s.center.y + dy - cy,
          r = s.holeDiameterMm / 2;
        if (Math.abs(x) + r < width / 2 && Math.abs(y) + r < height / 2) dots.push({ x, y, r, first: !dx && !dy });
      }
  return dots;
}

export function transferGuide(layout: Layout, sv: boolean) {
  const { stepX, stepY } = layout;
  const text = (a: string, b: string) => (sv ? a : b);
  const window = (horizontal: boolean) => {
    const step = horizontal ? stepX : stepY;
    if (!step) return '';
    const dots = joinWindow(layout, horizontal ? step : 0, horizontal ? 0 : step, 170, 84);
    const title = horizontal ? text('Åt höger', 'To the right') : text('Nedåt', 'Down');
    const line = horizontal ? 'x1="0" x2="0" y1="-42" y2="42"' : 'x1="-85" x2="85" y1="0" y2="0"';
    return (
      '<h3>' +
      title +
      ' · ' +
      step +
      ' mm</h3><svg xmlns="http://www.w3.org/2000/svg" width="170mm" height="84mm" viewBox="-85 -42 170 84"><line ' +
      line +
      ' stroke="#a1a1aa" stroke-width=".2" stroke-dasharray="1 1"/>' +
      dots
        .map(
          ({ x, y, r, first }) =>
            '<circle cx="' +
            x +
            '" cy="' +
            y +
            '" r="' +
            (r - 0.12) +
            '" stroke="#171725" stroke-width=".24" fill="' +
            (first ? '#171725' : 'white') +
            '"/>',
        )
        .join('') +
      '</svg>'
    );
  };
  const title = text('Passningsguide för strass', 'Rhinestone alignment guide');
  return (
    '<!doctype html><html lang="' +
    (sv ? 'sv' : 'en') +
    '"><meta charset="utf-8"><title>' +
    title +
    '</title><style>@page{size:A4;margin:13mm}body{font:10pt/1.35 system-ui;color:#171725;width:174mm;margin:0 auto}h1{font-size:16pt}h3{margin:4mm 0 1mm}svg{display:block;border:1px solid #ccc}aside{width:50mm;border-bottom:1px solid; text-align:center;margin:3mm 0}p{margin:2mm 0}</style><h1>' +
    title +
    '</h1><p>' +
    text(
      'Skriv ut på A4 i 100 % utan sidhuvud eller sidfot. Kontrollera linjen med linjal. Använd samma mall och riktning varje gång.',
      'Print at 100% on A4 without headers or footers. Measure the line. Use the same template and direction throughout.',
    ) +
    '</p><aside>50 mm</aside><p>' +
    text(
      'Lägg nästa tejp med skyddspapper över de tomma ringarna. Rita av minst två svarta prickar på tejpens fria kant. Rikta in markeringarna mot redan placerade stenar och ta bort guiden. Vid glest mönster kan du mäta från samma sten på varje ark.',
      'With the backing on, line up the next transfer with the open rings. Trace at least two solid dots on the free tape margin. Align the marks to existing stones and remove the guide. For sparse patterns measure between corresponding stones.',
    ) +
    '</p><p>' +
    text('Utsnitt av skarven • Endast för papper • Hela arket har ', 'Join detail • Paper only • Full sheet has ') +
    layout.stones.length +
    text(' stenar', ' stones') +
    '</p>' +
    window(true) +
    window(false) +
    '</html>'
  );
}
export function saveTransferGuide(layout: Layout, sv: boolean, id: string) {
  const url = URL.createObjectURL(new Blob([transferGuide(layout, sv)], { type: 'text/html;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Grid-' + id + '-' + layout.stones.length + '-' + (sv ? 'passning' : 'alignment') + '.html';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
