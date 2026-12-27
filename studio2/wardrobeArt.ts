// Original vector samples, drawn from the same flat contour used by the fill
// tool. The illustrations are local previews and never enter a cut document.

const doubled = (fragment: string) => fragment + '<g transform="scale(-1 1)">' + fragment + '</g>';
function stitch(d: string, opacity = 0.33, width = 3): string {
  return `<path d="${d}" fill="none" stroke="#151629" stroke-opacity="${opacity}" stroke-width="${width}"/>
    <path d="${d}" fill="none" stroke="#fff9ee" stroke-opacity=".46" stroke-dasharray="4 3" stroke-width="2.1" transform="translate(0 3)"/>`;
}
const seam = (d: string) => doubled(stitch(d));

function accessory(style: string, back: boolean, tone: string, uid: string) {
  const gathered = `url(#${uid}pleat)`;
  switch (style) {
    case 'tote':
      return {
        extra: `<g fill="none" stroke-linecap="square"><path d="M-225 405 C-231 157 -165 28 0 28 S231 157 225 405" stroke="${tone}" stroke-width="55"/>
        <path d="M-225 405 C-231 157 -165 28 0 28 S231 157 225 405" stroke="#130d11" opacity=".29" stroke-width="56"/>
        <path d="M-214 390 C-220 157 -157 38 0 38 S220 157 214 390" stroke="${tone}" stroke-width="54"/>
        ${seam('M234 380 Q243 73 57 21')}${seam('M197 380 Q204 103 63 72')}</g>`,
        detail:
          stitch('M-500 407H500 M-500 410H500', 0.32, 2) +
          doubled(
            `<rect x="181" y="368" width="64" height="62" fill="${tone}"/>${stitch('M182 369H244V430H182Z M182 369L244 430M244 369L182 430', 0.28, 1.8)}`
          ) +
          seam('M484 367L482 962 449 987H0') +
          doubled('<path d="M495 909 Q456 969 341 980 L474 994Z" fill="#222" opacity=".25"/>'),
      };
    case 'pouch':
      return {
        extra: '',
        detail:
          '<path d="M-490 108H490" stroke="#161321" stroke-width="58" opacity=".57"/><path d="M-490 94H490" stroke="#e9dcc3" stroke-dasharray="6 3" stroke-width="20"/>' +
          stitch('M-489 146H489M-446 963H443') +
          `<g transform="translate(${back ? -366 : 366} 97) rotate(25)"><rect x="-21" y="-25" width="42" height="48" rx="8" fill="#af9071"/><rect x="-14" width="28" height="108" rx="8" stroke="#554436" stroke-width="4" fill="#d9b786"/><rect x="-7" y="45" width="14" height="48" rx="6" fill="#806754"/></g>` +
          seam('M458 146L430 942'),
      };
    case 'sack':
      return {
        extra: doubled(
          '<path d="M475 947 L533 82 Q533 56 410 77 M462 952L518 91 Q526 70 396 90" fill="none" stroke="#292731" stroke-width="11"/>'
        ),
        detail:
          `<rect x="-460" y="48" width="920" height="79" fill="${gathered}"/>` +
          stitch('M-427 125H427') +
          doubled(
            '<path d="M341 1000L495 859V1000Z" fill="#22202c" opacity=".86"/><circle cx="451" cy="945" r="15" fill="#111" stroke="#d6cbc1" stroke-width="5"/>'
          ) +
          seam('M408 129L479 925M350 999L492 872'),
      };
    case 'cap':
      return {
        extra: back
          ? ''
          : `<path d="M-496 605 Q-452 1059 -149 970 Q0 921 149 970 Q452 1059 496 605 Q0 521 -496 605" fill="${tone}"/>
        <path d="M-496 605 Q-452 1059 -149 970 Q0 921 149 970 Q452 1059 496 605 Q0 521 -496 605" opacity=".28" fill="#121224"/>
        ${[0, -21, -42, -63, -84].map((dy) => `<g transform="translate(0 ${dy})">${seam('M464 672Q411 1021 147 950Q44 923 0 928')}</g>`).join('')}`,
        detail:
          stitch('M0 11V703 M-500 592Q0 789 500 592', 0.36, 5) +
          seam('M16 9Q301 213 333 668') +
          doubled(
            '<circle cx="128" cy="178" r="11" fill="#181821" opacity=".72" stroke="#bfa88b" stroke-width="3"/>'
          ),
      };
    case 'beanie':
      return {
        extra: '',
        detail:
          `<rect x="-500" width="1000" height="1000" fill="${gathered}" opacity=".79"/>
        <rect x="-500" y="636" width="1000" height="20" fill="#060510" opacity=".26"/>
        <rect x="-500" y="660" width="1000" height="330" fill="#f7ede8" opacity=".09"/>` +
          stitch('M-500 654H500 M0 4V145') +
          seam('M52 10Q242 90 282 271'),
      };
  }
}

function lower(style: string, back: boolean, tone: string, uid: string) {
  const skirt = style === 'skirt',
    short = style === 'shorts' || skirt,
    sweats = ['jogger', 'sweat'].includes(style);
  const waist = short ? 126 : 54,
    knee = short ? 2.36 : 1;
  let detail = `<g transform="scale(1 ${knee})">${seam('M0 58L450 40 M0 25L450 8')}`;
  if (sweats) {
    detail += `<rect x="-477" y="5" width="954" height="53" fill="url(#${uid}pleat)"/>`;
    if (!back)
      detail += doubled(
        '<circle cx="35" cy="38" r="7" stroke="#c3bdb6" fill="#090820" stroke-width="2"/><path d="M35 41Q20 118 48 168" fill="none" stroke="#e5ddd6" stroke-width="7" stroke-linecap="round"/>'
      );
  } else {
    detail += doubled(
      `<rect x="142" y="12" width="37" height="51" fill="${tone}" transform="rotate(-4 142 12)"/>${stitch('M142 12L146 61 176 59 173 12Z', 0.46, 2)}`
    );
    detail += stitch('M0 56V275 M6 56V255', 0.5, 2);
    if (!back)
      detail +=
        '<ellipse cx="0" cy="38" rx="13" ry="7" fill="#d1ac78" stroke="#534739" stroke-width="3"/>' +
        stitch('M47 54V182Q46 202 0 213');
  }
  if (back && !sweats) {
    detail += seam('M0 101L426 69');
    detail += doubled(
      `<g transform="rotate(-4 237 155)"><path d="M105 109H354L342 207 224 227 113 206Z" fill="${tone}" stroke="#161528" stroke-opacity=".27" stroke-width="3"/>${stitch('M112 115H346 M114 123H346L336 202 224 221 120 201Z', 0.48, 2)}<path d="M129 155Q171 145 225 176Q281 145 329 155" fill="none" stroke="#f8d3a6" stroke-opacity=".5" stroke-width="2"/></g>`
    );
  } else if (!back) detail += seam(sweats ? 'M255 50L460 166' : 'M158 54Q196 129 449 123 M146 54Q194 138 451 130');
  detail += '</g>';
  detail += seam(short ? 'M456 86L479 965 M20 969H499' : 'M412 59L466 283 452 600 472 974 M53 975H479');
  if (style === 'jogger')
    detail += `<rect x="-490" width="980" y="944" height="59" fill="url(#${uid}pleat)"/>` + seam('M102 943H444');
  if (style === 'cargo')
    detail += doubled(
      `<path d="M201 327H481V485H201Z" fill="${tone}" stroke="#212021" stroke-width="4"/><path d="M200 329H480V363L341 381 200 363Z" fill="#101020" opacity=".36"/>${stitch('M210 336V478H469V338Z M315 379V478H364V379', 0.32, 2)}`
    );
  if (skirt) detail += stitch('M0 ' + waist + 'V1000 M14 ' + waist + 'V1000 M-482 965H482');
  return { extra: '', detail };
}

function upper(style: string, back: boolean, tone: string, uid: string) {
  const zip = style === 'zip',
    long = zip || style === 'rib' || style === 'crew',
    sleeveless = style === 'tank' || style === 'strap';
  let detail = stitch('M-485 962Q0 983 485 962');
  let extra = '';
  if (zip) {
    extra = `<path d="M-180 195Q-185 20 -88 9Q0 -10 88 9Q185 20 180 195L0 367Z" fill="${tone}"/>
      <path d="M-131 178Q-154 25 0 26Q154 25 131 178L0 311Z" fill="#151627" opacity=".6"/>`;
    if (!back)
      extra +=
        '<path d="M0 221V999" stroke="#26242c" stroke-width="31"/><path d="M0 219V991" stroke="#d7ccc2" stroke-width="10" stroke-dasharray="4 2"/><rect x="-7" y="221" width="14" height="51" rx="3" fill="#eee7e2"/>';
    if (back)
      detail += `<path d="M-180 192 Q-173 372 0 373Q173 372 180 192Q0 54 -180 192" fill="${tone}"/>${seam('M174 189Q162 342 0 364 M0 7Q0 134 0 370')}`;
    else
      detail +=
        seam('M123 179L12 211V994 M225 756Q139 751 123 646H20V871H221Z') +
        doubled(
          '<path d="M70 213L84 462" stroke="#1b1721" stroke-width="6"/><path d="M14 226V992" stroke="#cfcbc5" stroke-width="6" stroke-dasharray="5 3"/>'
        );
  } else if (sleeveless) {
    detail += seam('M0 ' + (back ? 131 : 245) + 'Q148 ' + (back ? 123 : 240) + ' 233 4');
    if (style === 'tank')
      detail += `<rect x="-500" width="1000" height="1000" fill="url(#${uid}pleat)" opacity=".32"/>`;
  } else {
    const neck = back ? 71 : long ? (style === 'rib' ? 174 : 106) : style === 'polo' ? 142 : 218;
    detail += seam('M0 ' + neck + 'L116 2');
    if (!back && style === 'polo')
      detail +=
        doubled(
          `<path d="M0 132L104 3 163 18 153 197 29 125 11 164V273H0Z" fill="${tone}" stroke="#151923" stroke-width="4" stroke-opacity=".48"/>`
        ) + '<circle cy="190" r="7" fill="#eadfc1"/><circle cy="243" r="7" fill="#eadfc1"/>';
    if (style === 'sport')
      detail += doubled(
        '<path d="M283 65L179 7 284 386 496 343Z" fill="#eee7d9" opacity=".19"/><path d="M321 418L482 298 M330 431L492 312" stroke="#f4eeda" stroke-width="12"/>'
      );
  }
  if (long)
    detail +=
      `<rect x="-500" y="910" width="1000" height="90" fill="url(#${uid}pleat)" opacity=".66"/>` +
      seam('M0 908H276 M361 912L498 876 M289 545L290 ' + (zip ? 252 : 91));
  else if (!sleeveless) detail += seam('M276 373Q306 254 271 68 M321 434L493 312');
  return { extra, detail };
}
export function drawFabric(
  style: string,
  back: boolean,
  w: number,
  h: number,
  tone: string,
  uid: string,
  d: string
): string {
  const { extra, detail } =
    accessory(style, back, tone, uid) ??
    (['wide', 'slim', 'jogger', 'sweat', 'skirt', 'cargo', 'shorts'].includes(style)
      ? lower(style, back, tone, uid)
      : upper(style, back, tone, uid));
  const shade = [
    [0, 0.28],
    [0.07, -0.13],
    [0.15, 0.095],
    [0.214, 0.22],
    [0.23, -0.035],
    [0.328, -0.16],
    [0.451, 0.045],
    [0.55, 0.07],
    [0.632, -0.04],
    [0.74, -0.14],
    [0.799, 0.22],
    [0.89, -0.103],
    [1, 0.23],
  ]
    .map(
      ([offset, a]) =>
        `<stop offset="${offset}" stop-color="${a < 0 ? '#fff' : '#090712'}" stop-opacity="${Math.abs(a)}"/>`
    )
    .join('');
  return `<g transform="scale(${w / 1000} ${h / 1000})">
    <defs>
      <linearGradient id="${uid}shade">${shade}</linearGradient>
      <linearGradient id="${uid}light" x2="0.35" y2="1"><stop stop-color="#fff" stop-opacity=".16"/><stop offset=".47" stop-opacity="0"/><stop offset=".91" stop-color="#191825" stop-opacity=".09"/><stop offset="1" stop-opacity=".24"/></linearGradient>
      <pattern id="${uid}weave" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M-1 1L1 -1M0 7L7 0M6 8L8 6" stroke="#fff" opacity=".06" stroke-width="2"/></pattern>
      <pattern id="${uid}pleat" width="13" height="3" patternUnits="userSpaceOnUse"><path d="M2 0V3" stroke="#131122" opacity=".3" stroke-width="4"/><path d="M6 0V3" stroke="#fff" opacity=".32" stroke-width="2"/></pattern>
      <clipPath id="${uid}body"><path clip-rule="evenodd" d="${d}"/></clipPath>
    </defs>
    ${extra}
    <path fill-rule="evenodd" d="${d}" fill="${tone}" stroke="#151324" stroke-opacity=".36" stroke-width="2"/>
    <g clip-path="url(#${uid}body)">
      ${detail}
      <rect x="-500" width="1000" height="1000" fill="url(#${uid}shade)"/>
      <rect x="-500" width="1000" height="1000" fill="url(#${uid}light)"/>
      <rect x="-500" width="1000" height="1000" fill="url(#${uid}weave)"/>
    </g>
  </g>`;
}
