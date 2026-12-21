// SVG artwork for the garment underlay. Coordinates are millimetres, relative
// to the centre of the waistband or collar. The output has no stone geometry.
(() => {
  let instance = 0;
  window.garmentArt = function garmentArt(kind, side, tone) {
    const jeans = kind === 'jeans',
      hood = kind === 'hoodie',
      back = side === 'back';
    const hex = /^#[0-9a-f]{6}$/i.test(tone)
      ? tone
      : /^#[0-9a-f]{3}$/i.test(tone)
        ? '#' + tone.slice(1).replace(/./g, '$&$&')
        : jeans
          ? '#355778'
          : hood
            ? '#333542'
            : '#eeeae2';
    const rgb = hex
      .slice(1)
      .match(/../g)
      .map((s) => parseInt(s, 16));
    const deep = '#060d1b',
      light = '#fffefa';
    const dim = (d = 0) => {
      const target = d < 0 ? [4, 8, 16] : [247, 249, 255];
      return 'rgb(' + rgb.map((v, i) => Math.round(v + (target[i] - v) * Math.abs(d))).join(',') + ')';
    };
    const dark = rgb[0] * 0.3 + rgb[1] * 0.6 + rgb[2] * 0.1 < 135;
    const thread = jeans ? (dark ? '#e5b677' : '#92652c') : dim(dark ? 0.17 : -0.15);
    const uid = 'garment-' + ++instance + '-';
    const ref = (id) => 'url(#' + uid + id + ')';
    const path = (d, fill, opacity = 1) => '<path d="' + d + '" fill="' + fill + '" opacity="' + opacity + '"/>';
    const line = (d, stroke, w = 1, o = 1, dash = '') =>
      '<path d="' +
      d +
      '" stroke="' +
      stroke +
      '" stroke-width="' +
      w +
      '" opacity="' +
      o +
      '" fill="none"' +
      (dash ? ' stroke-dasharray="' + dash + '"' : '') +
      '/>';
    const circle = (x, y, r, f, o = 1) =>
      '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '" opacity="' + o + '"/>';
    const group = (s, t) => '<g transform="' + t + '">' + s + '</g>';
    const pair = (s) => s + group(s, 'scale(-1 1)');
    const shift = (s, x, y) => group(s, 'translate(' + x + ' ' + y + ')');
    const seam = (d, w = 1) =>
      line(d, deep, w * 3.4, 0.11) + line(d, deep, w * 1.65, 0.45) + shift(line(d, light, w, 0.28), 0, w);
    const stitch = (d, w = 1) => line(d, deep, w * 1.5, 0.21) + line(d, thread, w, jeans ? 0.84 : 0.68, '2.1 1.45');
    const edge = (d) => line(d, deep, 8, 0.12) + line(d, deep, 4, 0.21) + line(d, deep, 1.6, 0.45);
    const shade = (d) => [14, 8, 4, 2].map((w, i) => line(d, deep, w, [0.04, 0.075, 0.09, 0.13][i])).join('');
    const folds = (ds, amount = 0.18) =>
      ds.map((d, i) => path(d, i % 2 ? light : deep, i % 2 ? amount * 0.42 : amount)).join('');
    const stops = (a) =>
      a
        .map(
          ([p, c, o = 1]) =>
            '<stop offset="' +
            p +
            '%" stop-color="' +
            (typeof c === 'number' ? dim(c) : c) +
            '" stop-opacity="' +
            o +
            '"/>'
        )
        .join('');
    const gradient = (id, a, v = 0) =>
      '<linearGradient id="' +
      uid +
      id +
      '" x1="0%" y1="0%" x2="' +
      (v === 1 ? '0' : '100') +
      '%" y2="' +
      (v ? '100' : '0') +
      '%">' +
      stops(a) +
      '</linearGradient>';
    const radial = (id, c, o = 1) =>
      '<radialGradient id="' +
      uid +
      id +
      '">' +
      stops([
        [0, c, o],
        [48, c, o * 0.58],
        [100, c, 0],
      ]) +
      '</radialGradient>';
    const haze = (x, y, rx, ry, c = 'glow', o = 1, angle = 0) =>
      '<ellipse rx="' +
      rx +
      '" ry="' +
      ry +
      '" fill="' +
      ref(c) +
      '" opacity="' +
      o +
      '" transform="translate(' +
      x +
      ' ' +
      y +
      ') rotate(' +
      angle +
      ')"/>';
    const clip = (id, d) => '<clipPath id="' + uid + id + '"><path d="' + d + '"/></clipPath>';
    const inside = (id, s) => '<g clip-path="' + ref(id) + '">' + s + '</g>';
    // A small woven tile, kept as vector strokes for the close pocket view.
    let twill = '';
    for (let i = -16; i < 32; i += 1.6) {
      twill += line('M' + i + ' 0l16 16', light, 0.49, 0.13);
      twill += line('M' + (i + 0.5) + ' 0l16 16', deep, 0.52, 0.19);
    }
    for (let j = 0; j < 16; j++) twill += line('M0 ' + j + 'h16', j % 3 ? deep : light, 0.24, 0.14);
    for (let i = 0; i < 32; i++)
      twill += line(
        'M' + ((i * 7.318) % 16) + ' ' + ((i * i * 3.214) % 16) + 'l.35 .35',
        i % 3 ? light : deep,
        0.38,
        0.32
      );
    let defs =
      '<pattern id="' +
      uid +
      'weave" width="16" height="16" patternUnits="userSpaceOnUse">' +
      twill +
      '</pattern>' +
      radial('glow', light, 0.32) +
      radial('depth', deep, 0.56) +
      gradient(
        'metal',
        [
          [0, '#614b3f'],
          [18, '#c09870'],
          [37, '#f2dfbe'],
          [58, '#b38864'],
          [85, '#724b37'],
          [100, '#e1c192'],
        ],
        2
      ) +
      gradient(
        'band',
        [
          [0, -0.32],
          [7, 0.18],
          [16, 0.03],
          [48, 0],
          [84, -0.12],
          [94, 0.07],
          [100, -0.42],
        ],
        1
      ) +
      gradient(
        'fold',
        [
          [0, deep, 0.28],
          [29, deep, 0.08],
          [45, deep, 0.02],
          [64, light, 0.12],
          [100, light, 0],
        ],
        1
      );
    const fabric = (d, o = 1) => path(d, ref('weave'), o);
    const stud = (x, y, r) =>
      shift(
        circle(0, 1.2, r + 1.5, deep, 0.35) +
          circle(0, 0, r, ref('metal')) +
          circle(0, 0, r * 0.8, '#6c4a34', 0.67) +
          circle(0, 0, r * 0.62, ref('metal')) +
          circle(-r * 0.25, -r * 0.32, r * 0.2, light, 0.42),
        x,
        y
      );
    let result = '';
    if (jeans) {
      const left =
        'M0 13 Q-100 13 -200 1 C-206 70 -244 98 -247 185 C-252 262 -233 400 -230 492 Q-227 534 -231 571 C-241 688 -239 847 -247 987 Q-168 1001 -28 998 C-31 881 -20 698 -21 582 Q-18 418 -5 297 Q-3 282 0 282';
      const body =
        left +
        ' Q3 282 5 297 Q18 418 21 582 C20 698 31 881 28 998 Q168 1001 247 987 C239 847 241 688 231 571 Q227 534 230 492 C233 400 252 262 247 185 C244 98 206 70 200 1 Q100 13 0 13Z';
      defs +=
        clip('body', body) +
        gradient('wash', [
          [0, -0.55],
          [2, -0.18],
          [4, 0.01],
          [8, -0.17],
          [18, 0.05],
          [41, 0.16],
          [55, 0.06],
          [74, 0.02],
          [89, -0.035],
          [94, 0.02],
          [98, -0.25],
          [100, -0.48],
        ]) +
        gradient(
          'hip',
          [
            [0, -0.26],
            [19, -0.09],
            [35, 0.12],
            [44, -0.13],
            [55, -0.03],
            [65, 0.11],
            [83, -0.06],
            [100, -0.3],
          ],
          1
        ) +
        gradient(
          'pocket',
          [
            [0, -0.24],
            [4, 0.09],
            [12, 0],
            [37, 0.07],
            [78, 0.045],
            [92, -0.025],
            [98, 0.12],
            [100, -0.28],
          ],
          2
        ) +
        gradient('loop', [
          [0, -0.48],
          [9, 0.21],
          [24, 0.015],
          [66, -0.12],
          [86, 0.08],
          [100, -0.36],
        ]);
      const leg =
        path('M0 2H252V1000H0Z', ref('wash')) +
        haze(101, 123, 128, 169, 'glow', 0.38, 11) +
        haze(57, 242, 65, 123, 'depth', 0.41, -21) +
        haze(130, 364, 82, 229, 'glow', 0.31, -7) +
        haze(176, 560, 95, 54, 'depth', 0.3, -4) +
        haze(141, 573, 87, 27, 'glow', 0.31, 7) +
        haze(196, 747, 23, 382, 'glow', 0.5, -1) +
        haze(65, 817, 37, 310, 'depth', 0.32, -1) +
        haze(219, 806, 13, 390, 'depth', 0.27) +
        haze(67, 981, 117, 43, 'depth', 0.26, -2) +
        folds(
          [
            'M3 284Q51 283 105 316Q52 294 11 301Z',
            'M9 304Q71 302 133 344Q57 304 11 311Z',
            'M232 524Q160 530 125 555Q165 535 232 534Z',
            'M232 536Q178 536 109 574Q185 539 237 543Z',
            'M25 577Q94 549 166 577Q101 555 24 591Z',
            'M25 590Q106 564 169 581Q85 563 15 606Z',
            'M22 600Q70 596 133 640Q75 603 23 610Z',
            'M236 913Q203 844 182 740Q209 888 236 939Z',
            'M244 962Q196 950 161 960Q220 956 244 973Z',
            'M244 936Q183 904 145 802Q192 919 244 948Z',
          ],
          0.105
        );
      const outer = 'M196 0C203 71 238 99 241 185C246 262 227 400 224 492Q221 534 225 571C235 688 233 847 241 987';
      const inseam = 'M0 269 Q10 276 12 297 Q25 418 28 582 C27 698 38 881 35 998';
      const hem = 'M27 975 Q157 978 247 964';
      const legSeams =
        seam(outer, 1.7) +
        shift(stitch(outer), -3, 0) +
        shift(stitch(outer, 0.8), -7, 0) +
        seam(inseam, 1.6) +
        shift(stitch(inseam, 0.9), 3, 0) +
        path(hem + 'L250 1008H26Z', ref('band'), 0.75) +
        seam(hem, 1.5) +
        shift(stitch(hem, 1.1), 0, 3) +
        shift(stitch(hem), 0, 17);
      let bodyArt = pair(leg) + fabric(body) + pair(legSeams);
      if (back) {
        const yoke = 'M0 91 Q112 73 218 51';
        bodyArt += pair(
          shift(shade(yoke), 0, 3) +
            path(yoke + 'L208 12L0 19Z', ref('hip'), 0.47) +
            seam(yoke, 1.4) +
            shift(stitch(yoke), 0, -3) +
            shift(stitch(yoke), 0, -7)
        );
        const seat = 'M0 282 Q2 226 -1 179 Q-2 111 0 19';
        bodyArt +=
          shade(seat) + seam(seat, 2.4) + shift(stitch(seat, 1.18), 4, 0) + shift(stitch(seat, 1.18), -4, 0);
        const pocket = 'M-75 -75 Q-4 -73 75 -75 L69 46 Q39 55 0 75 Q-36 56 -69 46Z';
        const rim = 'M-75 -75 Q-4 -73 75 -75';
        const placket = 'M-74 -55 Q-4 -53 74 -55';
        const sew = 'M-71 -71 L-65 43 Q-31 54 0 70 Q34 53 65 43 L71 -71';
        defs += clip('pocket', pocket);
        const one =
          shift(shade(pocket), 0, 2.7) +
          shift(path(pocket, deep, 0.48), 0, 2) +
          path(pocket, ref('pocket')) +
          inside(
            'pocket',
            haze(-12, -37, 115, 148, 'glow', 0.21) +
              haze(35, 51, 60, 27, 'depth', 0.13) +
              path(rim + 'L74 -55 Q0 -53 -74 -55Z', ref('band'), 0.74)
          ) +
          fabric(pocket) +
          line(pocket, deep, 1.1, 0.68) +
          line(rim, light, 1.6, 0.32) +
          seam(placket, 0.86) +
          shift(stitch(placket), 0, -3) +
          shift(stitch(placket, 0.82), 0, -7) +
          shift(stitch(rim, 0.9), 0, 3.8) +
          stitch(sew, 1.08) +
          group(stitch(sew, 1.02), 'scale(.935 .942)') +
          pair(line('M63 -68L70 -60', thread, 1.9, 0.76));
        bodyArt += pair(group(one, 'translate(115 170) rotate(-5)'));
      } else {
        const scoop = 'M95 43 C111 110 169 128 243 134';
        const small = 'M146 68 Q171 65 211 59L220 119H148Z';
        bodyArt +=
          pair(path(scoop + 'L209 17L85 24Z', ref('hip')) + fabric(scoop + 'L209 17L85 24Z') + shade(scoop)) +
          path(small, dim(-0.07)) +
          seam('M146 68 Q171 65 211 59') +
          stitch('M146 72 Q171 69 211 63M146 77Q171 74 211 68') +
          stitch('M150 76L152 113') +
          stud(151, 73, 3) +
          pair(
            seam(scoop, 1.6) +
              shift(stitch(scoop, 1.08), -3, 3) +
              shift(stitch(scoop, 1.08), -6, 6) +
              stud(96, 54, 4) +
              stud(226, 136, 4)
          );
        const fly = 'M-35 45L-35 170 Q-35 221 1 232';
        bodyArt +=
          seam('M-3 21V182Q-4 230 0 282', 2.4) +
          stitch('M2 32V213L4 279') +
          seam(fly, 0.75) +
          stitch(fly) +
          shift(stitch(fly), -4, 2) +
          line('M-34 180L-23 193', thread, 2.3, 0.73) +
          pair(
            folds(
              [
                'M-2 181Q40 144 161 146Q68 141 0 172Z',
                'M-2 187Q85 149 161 152Q84 151 0 193Z',
                'M-2 219Q113 185 207 202Q113 176 0 211Z',
                'M-2 220Q74 204 162 215Q74 196 0 229Z',
              ],
              0.13
            )
          );
      }
      const top = 'M-200 1 Q-100 13 0 13 Q100 13 200 1';
      const base = 'M-210 37 Q-100 51 0 51 Q100 51 210 37';
      const belt = top + 'L210 37 Q100 51 0 51 Q-100 51 -210 37Z';
      bodyArt +=
        shift(shade(base), 0, 2) +
        path(belt, ref('band')) +
        fabric(belt) +
        seam(base, 1.4) +
        shift(stitch(base, 1.1), 0, -3.6) +
        shift(stitch(base, 1), 0, -8) +
        shift(stitch(top, 1.1), 0, 4) +
        (back ? '' : seam('M10 14 L10 50', 1.45) + line('M-27 31H-6', deep, 2.7, 0.73) + stud(-4, 31, 9.3));
      const loop = 'M-7 0H7L8 53H-8Z';
      const keeper =
        shift(shade(loop), 2, 2) +
        path(loop, ref('loop')) +
        fabric(loop) +
        pair(stitch('M5 2L5 51', 0.85)) +
        line('M-6 3H6 M-6 49H6', thread, 2.1, 0.8);
      bodyArt +=
        pair(group(keeper, back ? 'translate(146 10) rotate(-7)' : 'translate(65 14) rotate(-2)')) +
        (back ? shift(keeper, 0, 14) : '');
      result = edge(body) + inside('body', bodyArt) + line(body, dim(-0.67), 1.25, 0.84);
    } else {
      const shape = hood
        ? 'M0 54 Q62 50 111 57 L281 105 C325 124 354 201 377 301 L465 584 L388 616 Q323 487 280 326 Q290 475 281 614 L271 631 L266 683 Q125 689 0 689 Q-125 689 -266 683 L-271 631 L-281 614 Q-290 475 -280 326 Q-323 487 -388 616 L-465 584 L-377 301 C-354 201 -325 124 -281 105 L-111 57 Q-62 50 0 54Z'
        : 'M0 2L97 2Q169 27 245 51 Q273 59 288 84L408 251L302 322L246 237Q243 359 260 681 Q124 690 0 687 Q-124 690 -260 681Q-243 359 -246 237L-302 322L-408 251L-288 84Q-273 59 -245 51Q-169 27 -97 2Z';
      defs +=
        clip('body', shape) +
        gradient('knit', [
          [0, -0.34],
          [3, -0.08],
          [7, 0.05],
          [12, -0.06],
          [21, 0.02],
          [48, 0.05],
          [78, 0.0],
          [85, -0.06],
          [90, 0.07],
          [96, -0.08],
          [100, -0.34],
        ]) +
        gradient(
          'hood',
          [
            [0, -0.33],
            [8, 0.1],
            [29, 0.01],
            [45, -0.08],
            [76, 0.025],
            [90, 0.15],
            [100, -0.47],
          ],
          2
        ) +
        gradient('sleeve', [
          [0, -0.42],
          [9, -0.08],
          [32, 0.09],
          [58, 0.01],
          [83, -0.06],
          [100, -0.34],
        ]);
      const arm = hood ? 'M276 102Q234 157 280 326' : 'M249 52Q215 133 246 237';
      const sleeve = arm + (hood ? 'L391 630 L501 600 L310 76Z' : 'L303 331L425 260L298 40Z');
      const half =
        path(sleeve, ref('sleeve')) +
        haze(hood ? 266 : 230, hood ? 311 : 221, 48, 150, 'depth', 0.42, -20) +
        haze(189, 428, 32, 271, 'glow', 0.26, -5) +
        haze(135, 573, 29, 270, 'depth', 0.14, 9) +
        haze(132, 106, 159, 70, 'glow', 0.28, -17) +
        haze(245, 578, 31, 255, 'depth', 0.39, 4) +
        haze(hood ? 353 : 314, hood ? 298 : 170, 22, 157, 'glow', 0.42, hood ? -17 : -29) +
        seam(arm, 1.35) +
        shift(stitch(arm, 0.92), 4, 0) +
        folds(
          hood
            ? [
                'M384 312 Q358 326 296 323 Q340 336 390 315Z',
                'M388 327 Q360 345 303 329 Q353 355 388 332Z',
                'M307 394 Q357 357 395 366 Q356 350 302 389Z',
                'M314 397 Q345 370 385 370 Q345 376 320 405Z',
                'M283 338Q255 308 218 237Q242 315 283 349Z',
                'M280 356Q228 314 184 282Q234 328 282 373Z',
                'M286 555Q213 594 151 585Q204 604 282 564Z',
                'M289 563Q224 586 195 607Q243 584 290 576Z',
              ]
            : [
                'M197 37Q120 44 66 137Q111 70 197 37Z',
                'M189 55Q150 48 109 122Q137 89 189 55Z',
                'M255 248 Q221 215 160 148 Q202 209 255 265Z',
                'M253 278 Q216 222 176 209 Q211 229 253 294Z',
                'M247 243Q200 246 123 280Q191 257 250 254Z',
                'M245 247Q181 264 151 320Q187 267 249 266Z',
                'M260 618Q234 592 208 493Q218 574 263 639Z',
                'M260 627Q230 610 183 571Q234 625 262 640Z',
              ],
          0.105
        );
      let knit = path(shape, ref('knit')) + pair(half) + fabric(shape, 0.29);
      if (hood) {
        const waist = 'M-275 630 Q0 644 275 630';
        const cuff = 'M384 601L459 570L465 584L388 616Z';
        knit += path(waist + 'L277 696H-277Z', ref('band')) + seam(waist, 1.8) + shift(stitch(waist, 1.3), 0, -5);
        for (let i = -268; i <= 268; i += 3)
          knit += line('M' + i + ' ' + (638 - i * i * 0.0001) + 'v60', deep, 1.15, 0.12);
        knit += pair(path(cuff, ref('band')) + seam('M382 601L459 570', 1.55) + stitch('M381 596L457 566', 0.98));
        if (!back) {
          const pouch = 'M-120 412 Q-128 489 -210 525L-208 611Q0 625 208 611L210 525Q128 489 120 412Z';
          const mouth = 'M107 411Q118 495 209 541';
          knit +=
            shift(shade(pouch), 0, 3) +
            path(pouch, ref('knit')) +
            fabric(pouch, 0.36) +
            seam(pouch, 1.2) +
            pair(seam(mouth, 1.3) + shift(stitch(mouth, 1.18), -4, 2) + shift(stitch(mouth, 1), 2, -2)) +
            stitch('M-112 417H112 M-208 606Q0 619 208 606');
        }
      } else {
        const hem = 'M-264 657Q0 671 264 657';
        const cuff = 'M295 308L398 237';
        knit +=
          pair(
            shift(stitch(cuff, 0.92), 0, -5) +
              stitch(cuff) +
              seam(cuff, 0.8) +
              line('M302 322L408 251', deep, 5, 0.11)
          ) +
          seam(hem, 0.85) +
          shift(stitch(hem, 0.93), 0, 3) +
          shift(stitch(hem, 0.93), 0, 8);
      }
      result = edge(shape) + inside('body', knit) + line(shape, dim(-0.53), 1.2);
      if (hood) {
        const cap = back
          ? 'M0 2C113 2 157 58 152 94Q148 172 0 230Q-148 172 -152 94C-157 58 -113 2 0 2Z'
          : 'M0 2C126 2 147 60 136 89 C123 118 46 107 0 147C-46 107 -123 118 -136 89C-147 60 -126 2 0 2Z';
        result += shift(shade(cap), 0, 6) + path(cap, ref('hood')) + fabric(cap, 0.33) + seam(cap, 1.55);
        if (back) {
          result +=
            seam('M0 2Q9 120 0 230', 1.28) +
            pair(
              stitch('M5 2 Q14 120 5 228') +
                haze(64, 78, 66, 103, 'glow', 0.25, 36) +
                haze(78, 133, 33, 96, 'depth', 0.24, 49)
            );
        } else {
          const well = 'M0 23C141 23 115 63 0 128C-115 63 -141 23 0 23Z';
          const cord = 'M48 114C53 146 38 181 43 226';
          const button = stud(48, 114, 7.2) + circle(48, 114, 4, deep);
          result +=
            path(well, dim(-0.63)) +
            line(well, deep, 5, 0.18) +
            seam(well, 1.2) +
            group(stitch(well), 'translate(0 -5) scale(1.09 1.09)') +
            pair(
              button +
                shift(shade(cord), 1, 3) +
                line(cord, dim(-0.49), 7.2) +
                line(cord, dim(0.07), 5.4) +
                shift(line(cord, light, 1.45, 0.32), -1, 0) +
                line('M43 223L43 234', ref('metal'), 5.6)
            );
        }
      } else {
        const rib = back ? 'M-109 6Q0 94 109 6L97 2H-97Z' : 'M-109 6C-74 137 74 137 109 6L97 2H-97Z';
        const neck = back ? 'M-89 3Q0 58 89 3' : 'M-89 3C-53 109 53 109 89 3';
        result +=
          shift(shade(rib), 0, 2) +
          path(rib, ref('band')) +
          seam(rib, 1.14) +
          fabric(rib, 0.6) +
          path(neck + 'Z', dim(-0.22)) +
          seam(neck, 1.52) +
          shift(stitch(neck, 1.13), 0, 6);
      }
    }
    return (
      '<g pointer-events="none" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round"><defs>' +
      defs +
      '</defs>' +
      result +
      '</g>'
    );
  };
})();
