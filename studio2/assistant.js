const autoClient20 = studioClient(() => new Worker(studioRoot + '/studio-runtime/auto.js'));
function assistantButton20(o) {
  if (o.locked || o.hidden) return '';
  return (
    '<div class="smart20">' +
    button('assist20', 'Sparkles', 'Designhjälp', 'Designhjälp', 'inline5') +
    (o.sources?.assisted20 ? button('release', 'History', 'Återställ original') : '') +
    '</div>'
  );
}
function restoreAssisted20(o) {
  if (o.locked || !o.sources?.items?.length) return;
  const original = structuredClone(o.sources.items[0]);
  change(() => {
    Object.assign(original, { id: o.id, zone: o.zone, group: o.group, link4: o.link4 });
    doc.objects.splice(doc.objects.indexOf(o), 1, original);
    sel = [o.id];
  });
}

const gap20 = cutEngine4.getDefaultMaterialProfile().minimumEdgeSpacingMm;

function assistantSource20(original, result) {
  const src = original.sources?.assisted20 ? original.sources.items[0] : original;
  result.sources = { assisted20: true, items: [structuredClone(src)], x: src.x, y: src.y, w: src.w, h: src.h };
  return result;
}

// Capture only a proposed variant. Keep the complete editable source in the layer tree.
function snapshotDots20(o, dots, scale = 1) {
  const w = o.w * scale,
    h = o.h * scale;
  const pts = dots.map((p) => {
    const [u, v] = local(o, p.x, p.y);
    return [u / o.w, v / o.h, p.color, p.ss, p.exact ? p.d : null];
  });
  return base('stroke', o.name, {
    id: o.id,
    x: o.x,
    y: o.y,
    a: o.a,
    flip: o.flip,
    zone: o.zone,
    group: o.group,
    attach: o.attach,
    ss: o.ss,
    color: o.color,
    gap: o.gap,
    exact4: true,
    w,
    h,
    pts,
  });
}
function targetArea20(o) {
  const key = o.zone || zoneKey4(doc);
  const area = [...innerZone4({ ...doc, zone: key })];
  area[1] -= doc.dx;
  area[2] -= doc.dy;
  return { area, key };
}
function fitFactor20(pts, w, h) {
  const b = cutBounds4(pts),
    size = pts.reduce((a, p) => Math.max(a, p.d), 0);
  const scale = Math.min((w - size) / Math.max(0.01, b.w - size), (h - size) / Math.max(0.01, b.h - size));
  return Math.min(20, Math.max(0.01, scale));
}
function moveInto20(item, x, y) {
  const b = cutBounds4(points(item));
  item.x += x - b.x - b.w / 2;
  item.y += y - b.y - b.h / 2;
  return item;
}
async function autoIllustration20(o) {
  const pair = o.ss === 'SS6' ? ['SS6', 'SS8'] : ['SS6', o.ss];
  const source = assetMap[o.image];
  const result = await autoClient20.run({
    name: o.name,
    source,
    width: o.w,
    pair,
    mode: 'auto',
    autoRows: 'protected',
    design: 'balanced',
    profile: stoneMaterial20,
    measurements: Object.fromEntries(pair.map((ss) => [ss, hole20(ss).d])),
  });
  const stones = result.choices.auto?.stones;
  if (!stones?.length) throw Error('Ingen placering hittades. Prova större bredd.');
  const dots = stones.map((s) => ({
    x: s.center.x,
    y: s.center.y,
    d: s.holeDiameterMm,
    ss: s.stoneSize,
    color: o.original && /^#[a-f0-9]{6}$/i.test(s.metadata?.stoneColour) ? s.metadata.stoneColour : o.color,
  }));
  const b = cutBounds4(dots);
  const layer = base('stroke', o.name, {
    id: o.id,
    x: o.x,
    y: o.y,
    a: o.a,
    flip: o.flip,
    ss: o.ss,
    group: o.group,
    attach: o.attach,
    zone: o.zone,
    w: b.w,
    h: b.h,
    color: o.color,
    exact4: true,
    pts: dots.map((p) => [(p.x - b.x) / b.w - 0.5, (p.y - b.y) / b.h - 0.5, p.color, p.ss]),
  });
  return {
    item: layer,
    info: 'Motorn tolkar originalbilden på nytt. Jämför särskilt ögon, öppningar och egna ändringar.',
  };
}
async function proposal20(o, pts, key, amount) {
  const {
    area: [name, x, y, w, h],
    key: zone,
  } = targetArea20(o);
  const asDots = (scale) => snapshotDots20(o, pts, scale);
  const canGenerate = !o.exact4 && o.policy !== 'fixed' && !(o.type === 'stroke' && !o.path && !o.seam4);
  switch (key) {
    case 'auto':
      return autoIllustration20(o);
    case 'pair': {
      const target = opposite4(zone);
      if (!wearCalc(doc).zones[target]) throw Error('Välj en vänster- eller högerzon på plagget.');
      const [label, u, v, W, H] = innerZone4({ ...doc, zone: target });
      const item = structuredClone(o);
      Object.assign(item, {
        id: uid(),
        zone: target,
        x: x + u - doc.dx - o.x,
        y: o.y + v - doc.dy - y,
        a: -o.a,
        flip: o.type === 'text' ? o.flip : !o.flip,
        group: undefined,
        attach: undefined,
        link4: undefined,
      });
      if (zoneOverflow4([item], [label, u, v, W, H])) moveInto20(item, u - doc.dx, v - doc.dy);
      return {
        item,
        pair: true,
        area: [label, u - doc.dx, v - doc.dy, W, H],
        info: label + ' · Fristående kopia. Texten behåller sin läsriktning.',
      };
    }
    case 'fit': {
      const k = fitFactor20(pts, (w * amount) / 100, (h * amount) / 100);
      const obstacles = visible()
        .filter((t) => t !== o)
        .flatMap(points)
        .filter((p) => Math.abs(p.x - x) < w / 2 + p.d + gap20 && Math.abs(p.y - y) < h / 2 + p.d + gap20);
      if (obstacles.length) {
        const baseline = cutClearance4(obstacles, gap20).conflicts;
        const safe = (item) =>
          !cutClearance4(points(item), gap20).conflicts &&
          cutClearance4([...points(item), ...obstacles], gap20).conflicts === baseline;
        for (const multiplier of [1, 0.93, 0.85, 0.77, 0.68, 0.59, 0.5]) {
          const ratio = k * multiplier;
          if (Math.max(o.w, o.h) * ratio > 1600) continue;
          const candidate = canGenerate ? editedObject20(o, { w: o.w * ratio, h: o.h * ratio }) : asDots(ratio);
          const proposed = points(candidate);
          if (!proposed.length) continue;
          const size = cutBounds4(proposed),
            dx = (w - size.w) / 2,
            dy = (h - size.h) / 2;
          if (dx < 0 || dy < 0) continue;
          for (const [a, b] of [
            [0, 0],
            [clamp(o.x - x, -dx, dx), clamp(o.y - y, -dy, dy)],
            [0, -dy],
            [0, dy],
            [-dx, 0],
            [dx, 0],
          ]) {
            moveInto20(candidate, x + a, y + b);
            if (safe(candidate))
              return { item: candidate, info: name + ' · Anpassat efter ledigt utrymme mellan övriga lager.' };
          }
          if (pts.length > 6000) break;
        }
      }
      let item = canGenerate ? editedObject20(o, { w: o.w * k, h: o.h * k }) : asDots(k);
      if (!points(item).length || cutClearance4(points(item), gap20).conflicts) item = asDots(k);
      const result = points(item),
        b = cutBounds4(result);
      if (b.w > w || b.h > h) item = asDots(k);
      return {
        item: moveInto20(item, x, y),
        info: name + ' · ' + fmt(w) + ' × ' + fmt(h) + ' mm innanför marginalen.',
      };
    }
    case 'more': {
      const target = Math.max(gap20 + 0.02, o.gap * (1 - amount / 100));
      let item = canGenerate ? editedObject20(o, { gap: target }) : null;
      if (item && o.type === 'motif' && lib[o.key]?.make) item.policy = undefined;
      if (item && points(item).length > pts.length && !cutClearance4(points(item), gap20).conflicts)
        return { item, info: 'Mindre mellanrum i samma motiv. Jämför radrytmen längs kanten.' };
      const scale = cutEngine4.spacingScale(pts, gap20 + 0.002, 1 - amount / 100);
      if (scale >= 0.9999)
        throw Error(
          'Den tätaste delen har redan minsta tillåtna avstånd. Prova mindre stenar eller ändra fyllningen.'
        );
      return {
        item: asDots(scale),
        info: 'Stenarna flyttas närmare varandra. Antalet och hålstorlekarna bevaras, motivet blir mindre.',
      };
    }
    case 'detail': {
      const small = Object.keys(sizes).sort((a, b) => sizes[a] - sizes[b]);
      const hasLarge = pts.some((p) => p.ss !== small[0]);
      if (!hasLarge) {
        const scale = 1 + amount / 100;
        return {
          item: asDots(scale),
          info:
            'Alla stenar är redan ' + small[0] + '. Mer luft gör detaljerna tydligare. Samma antal och ordning.',
        };
      }
      const next = pts.map((p) => ({ ...p, ss: small[Math.max(0, small.indexOf(p.ss) - 1)], exact: false }));
      const item = snapshotDots20(o, next);
      item.ss = small[Math.max(0, small.indexOf(o.ss) - 1)];
      return {
        item,
        info: 'Alla stenplatser bevaras. En storlek mindre där det går. Hålen räknas om för dina nya storlekar.',
      };
    }
    case 'less': {
      const wanted = Math.max(1, Math.floor(pts.length * (1 - amount / 100)));
      const indices = cutEngine4.thinStones(pts, wanted);
      return {
        item: snapshotDots20(
          o,
          indices.map((i) => pts[i])
        ),
        info: 'Glesar i första hand ut täta partier. Kontrollera tunna linjer och små detaljer.',
      };
    }
    case 'fix': {
      const k = cutEngine4.spacingScale(pts, gap20 + 0.002);
      if (!Number.isFinite(k))
        throw Error('Två stenar ligger på exakt samma plats. Flytta en av dem med Redigera stenar.');
      if (k <= 1) throw Error('Avstånden inom motivet är godkända. Krockar med andra lager visas i Produktion.');
      return {
        item: asDots(k),
        info: 'Förstorar motivet precis så mycket att alla mellanrum klarar profilens gräns. Inga stenar tas bort.',
      };
    }
  }
}

function compareCanvas20(c, pts, extent, area, background = []) {
  const a = c.getContext('2d'),
    w = c.width,
    h = c.height;
  a.fillStyle = doc.bg;
  a.fillRect(0, 0, w, h);
  const b = cutBounds4(pts),
    mx = area ? area[1] : b.x + b.w / 2,
    my = area ? area[2] : b.y + b.h / 2;
  const factor = Math.min((w - 68) / extent.w, (h - 68) / extent.h);
  if (area) {
    a.lineWidth = 2;
    a.strokeStyle = '#9e91ff';
    a.setLineDash([9, 7]);
    a.strokeRect((w - area[3] * factor) / 2, (h - area[4] * factor) / 2, area[3] * factor, area[4] * factor);
  }
  if (area) {
    a.globalAlpha = 0.35;
    for (const p of background)
      stone(a, w / 2 + (p.x - mx) * factor, h / 2 + (p.y - my) * factor, (p.d * factor) / 2, '#ced4ed');
    a.globalAlpha = 1;
  }
  for (const p of pts)
    stone(a, w / 2 + (p.x - mx) * factor, h / 2 + (p.y - my) * factor, (p.d * factor) / 2, mapped20(p));
}
function caption20(pts, b, check) {
  const gap = Number.isFinite(check.minGap)
    ? ' · ' + check.minGap.toLocaleString('sv-SE', { maximumFractionDigits: 3 }) + ' mm minsta glapp'
    : '';
  return '<b>' + pts.length.toLocaleString('sv-SE') + ' stenar</b> · ' + fmt(b.w) + ' × ' + fmt(b.h) + ' mm' + gap;
}
function assistant20(key) {
  if (seamOpen4() && seam4?.pts.length) return toast('Avsluta sömmen innan du använder Designhjälp.');
  const o = one();
  if (!o || o.hidden || o.locked || current().length !== 1) {
    const list = visible().filter((t) => !t.locked);
    dialog(
      'Designhjälp',
      '<section class="filemenu"><p>' +
        (list.length ? 'Välj ett motiv att arbeta med.' : 'Lägg till ett motiv eller lås upp ett lager först.') +
        '</p>' +
        list.map((t) => button('assistItem20:' + t.id, 'Layers', t.name)).join('') +
        '</section>'
    );
    return;
  }
  const pts = points(o);
  if (!pts.length) return toast('Det finns inga stenar att jämföra.');
  const { area, key: zone } = targetArea20(o),
    other = wearCalc(doc).zones[opposite4(zone)];
  const before = cutClearance4(pts, gap20),
    box = cutBounds4(pts);
  const choices = [
    [
      'fit',
      'Maximize2',
      zone.startsWith('p') ? 'Anpassa till fickan' : 'Anpassa till zonen',
      [40, 100, 94, 'Andel av zonen'],
    ],
    ['more', 'Grid3X3', 'Gör tätare', [5, 65, 20, 'Minska avstånd']],
    [
      'detail',
      'ScanEye',
      'Behåll detaljerna',
      pts.every((p) => p.ss === 'SS6') ? [3, 30, 10, 'Förstora motivet'] : null,
    ],
    ['pair', 'FlipHorizontal2', other ? 'Matcha ' + other[0].toLowerCase() : 'Matcha andra sidan'],
    ['less', 'Gem', 'Minska stenåtgången', [5, 65, 18, 'Färre stenar']],
    ['fix', 'WandSparkles', 'Fixa små mellanrum'],
  ];
  if (o.type === 'image' && o.image) choices.unshift(['auto', 'Sparkles', 'Tolka bilden med Auto']);
  let selected = choices.find((c) => c[0] === key) || choices[0],
    ticket = 0,
    proposed = null;
  const view = (part, title) =>
    '<article><h3>' +
    title +
    '</h3><canvas width="720" height="542" id="view20' +
    part +
    '" aria-label="' +
    title +
    '"></canvas><p id="values20' +
    part +
    '"></p></article>';
  dialog(
    'Designhjälp · ' + o.name,
    '<div class="assistantBody20"><nav aria-label="Välj förbättring">' +
      choices
        .map(([id, ico, label]) => '<button data-try20="' + id + '">' + I(ico) + e(label) + '</button>')
        .join('') +
      '</nav><div><div class="compare20">' +
      view('a', 'Original') +
      view('b', 'Förslag') +
      '</div><div id="options20"></div>' +
      '<p id="message20" role="status"></p></div></div><div class="foot20">' +
      button('close', 'X', 'Avbryt') +
      '<button class="primary" id="apply20" disabled>' +
      I('Check') +
      'Använd förslaget</button></div>',
    'assistant20'
  );
  const apply = $('#apply20'),
    info = $('#message20'),
    options = $('#options20');
  const cancel = () => {
    ticket++;
    autoClient20.cancel();
  };
  $dialog.addEventListener('close', cancel, { once: true });
  const rest = visible()
      .filter((t) => t !== o)
      .flatMap(points),
    restConflicts = cutClearance4(rest, gap20).conflicts;
  const baseConflicts = cutClearance4([...rest, ...pts], gap20).conflicts;
  $('#values20a').innerHTML = caption20(pts, box, before);
  async function preview() {
    const mine = ++ticket,
      id = selected[0],
      slider = $('#level20');
    if (slider) $('#percent20').textContent = slider.value + ' %';
    proposed = null;
    apply.disabled = true;
    info.className = '';
    info.textContent = 'Beräknar förslag…';
    $('#values20b').textContent = '';
    compareCanvas20($('#view20a'), pts, box);
    compareCanvas20($('#view20b'), [], box);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    if (ticket !== mine || !apply.isConnected) return;
    try {
      const variant = await proposal20(o, pts, id, Number(slider?.value));
      if (ticket !== mine || !apply.isConnected) return;
      const item = variant.item,
        after = points(item),
        b = cutBounds4(after),
        check = cutClearance4(after, gap20);
      if (!after.length || Math.max(item.w, item.h) > 1600 || !Number.isFinite(b.w + b.h))
        throw Error('Så stort kan motivet inte bli. Prova ett annat mått.');
      const target = variant.area || area,
        showZone = id === 'fit' || id === 'pair';
      const extent = {
        w: Math.max(box.w, b.w, showZone ? Math.max(area[3], target[3]) : 0),
        h: Math.max(box.h, b.h, showZone ? Math.max(area[4], target[4]) : 0),
      };
      if (showZone) {
        extent.w = Math.max(
          extent.w,
          2 * Math.abs(box.x + box.w / 2 - area[1]) + box.w,
          2 * Math.abs(b.x + b.w / 2 - target[1]) + b.w
        );
        extent.h = Math.max(
          extent.h,
          2 * Math.abs(box.y + box.h / 2 - area[2]) + box.h,
          2 * Math.abs(b.y + b.h / 2 - target[2]) + b.h
        );
      }
      compareCanvas20($('#view20a'), pts, extent, showZone ? area : null, rest);
      compareCanvas20($('#view20b'), after, extent, showZone ? target : null, rest);
      $('#values20b').innerHTML = caption20(after, b, check);
      const obstacles = variant.pair ? [...rest, ...pts] : rest;
      const conflicts =
        cutClearance4([...obstacles, ...after], gap20).conflicts - (variant.pair ? baseConflicts : restConflicts);
      if (check.conflicts)
        throw Error(check.conflicts + ' stenpar för nära. Öka storleken eller välj mindre stenar.');
      if (conflicts) throw Error('Förslaget krockar med andra lager. Flytta dem eller ändra storleken.');
      if (doc.photo && window.photoIssues5?.([item]).length)
        throw Error('Kontrollera hela motivet mot sömmen och skyddade områden på fotot.');
      if (!variant.pair && o.link4)
        throw Error('Motivet är länkat. Frigör länken innan du ändrar en sida separat.');
      if (
        showZone &&
        (Math.abs(b.x + b.w / 2 - target[1]) + b.w / 2 > target[3] / 2 + 0.01 ||
          Math.abs(b.y + b.h / 2 - target[2]) + b.h / 2 > target[4] / 2 + 0.01)
      )
        throw Error('Motivet ryms inte i målzonen. Anpassa storleken först.');
      if (
        !variant.pair &&
        pts.length === after.length &&
        after.every(
          (p, i) =>
            Math.abs(p.x - pts[i].x) + Math.abs(p.y - pts[i].y) + Math.abs(p.d - pts[i].d) < 0.00001 &&
            p.ss === pts[i].ss
        )
      )
        throw Error('Motivet har redan de här egenskaperna.');
      const delta = variant.pair ? after.length : after.length - pts.length;
      info.textContent =
        variant.info +
        (delta ? ' ' + (delta > 0 ? '+' : '−') + Math.abs(delta) + ' stenar.' : '') +
        (!showZone && (b.w > area[3] || b.h > area[4]) ? ' Motivet är större än plaggzonen.' : '');
      proposed = variant;
      apply.disabled = false;
    } catch (err) {
      if (ticket !== mine || !apply.isConnected) return;
      info.className = 'warning20';
      info.textContent = err.message || 'Kunde inte räkna fram en säker ändring.';
    }
  }
  function select(id) {
    autoClient20.cancel();
    selected = choices.find((c) => c[0] === id);
    const range = selected[3];
    for (const el of $$('[data-try20]')) el.setAttribute('aria-pressed', el.dataset.try20 === id);
    options.innerHTML = range
      ? '<label>' +
        range[3] +
        '<input type="range" id="level20" min="' +
        range[0] +
        '" max="' +
        range[1] +
        '" value="' +
        range[2] +
        '"><output id="percent20"></output></label>'
      : '';
    options.oninput = preview;
    preview();
  }
  for (const el of $$('[data-try20]')) el.onclick = () => select(el.dataset.try20);
  apply.onclick = () => {
    if (!proposed || !doc.objects.includes(o)) return;
    const { item, pair } = proposed;
    $dialog.close();
    change(() => {
      if (pair) {
        doc.objects.push(item);
        mode = 'garment';
        doc.zone = item.zone;
        focusPocket = true;
        resetView();
      } else doc.objects.splice(doc.objects.indexOf(o), 1, assistantSource20(o, item));
      sel = [item.id];
      tool = 'select';
    });
    if (!pair && mode === 'design') fitAll();
    paint();
    toast(pair ? 'Kopian är ett fristående lager.' : 'Förslaget är inlagt. Återställ original finns i egenskaper.');
  };
  select(selected[0]);
}
