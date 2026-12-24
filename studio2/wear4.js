const linkMemory4 = new Map();
function zoneKey4(d) {
  let z = wearCalc(d).zones;
  return Object.hasOwn(z, d.zone) ? d.zone : Object.keys(z)[0];
}
function zoneItems4(z) {
  return visible().filter((o) => (o.zone || zoneKey4(doc)) === z);
}
function sideCount4(d, s) {
  return d === doc ? ' · ' + (d.side === s ? d.objects.length : d.otherSide?.objects?.length || 0) : '';
}
function zonePath4(d) {
  return wearId(d) + '-' + d.side + '-' + zoneKey4(d);
}
function zoneMargin4(d) {
  const m = photoTool5.active(d);
  if (m) return m.margin;
  return d.measure4?.[zonePath4(d)]?.margin || 0;
}
function innerZone4(d) {
  let z = wearZone(d).slice(),
    m = zoneMargin4(d);
  z[3] -= 2 * m;
  z[4] -= 2 * m;
  return z;
}
function guideMargin4() {
  if (!doc.guide || !zoneMargin4(doc)) return '';
  const [, x, y, w, h] = innerZone4(doc);
  return (
    '<rect x="' +
    (x - w / 2) +
    '" y="' +
    (y - h / 2) +
    '" width="' +
    w +
    '" height="' +
    h +
    '" stroke="#fdd57b" stroke-dasharray="3 2" fill="none"/>'
  );
}
function zoneOverflow4(items, z = innerZone4(doc)) {
  if (!items.length || wearId(doc) === 'blank') return false;
  const shape = doc.zone === 'free' && z[0] === 'Hela ytan' && wearSilhouette();
  if (shape) return items.some((o) => points(o).some((p) =>
    !wearContains(shape, doc.dx + p.x, doc.dy + p.y, p.d / 2)));
  return canvasGeometry20.zonePlacement(items.flatMap(points), z, doc.dx, doc.dy).misses > 0;
}
function zoneTools4() {
  if (doc.photo) return photoTool5.panel();
  const items = zoneItems4(zoneKey4(doc));
  return (
    (doc.photo ? button('new5:photo', 'Camera', 'Mät plaggfoto', undefined, 'outline full') : '') +
    '<div class="row">' +
    button('customZone4', 'Ruler', doc.zone === 'free' ? 'Ytmått' : 'Zonmått', undefined, 'outline') +
    button('selectZone4', 'MousePointer2', 'Markera zon', undefined, 'outline') +
    '</div>' +
    (zoneOverflow4(items)
      ? doc.zone === 'free'
        ? '<p class="notice">Stenar hamnar utanför tygets kontur. Justera placeringen på plagget.</p>'
        : '<p class="notice">Motivet går utanför zonen. Markera zonen och välj Anpassa.</p>'
      : '') +
    (current().some((t) => t.link4)
      ? button('unlink4', 'Link2Off', 'Frigör från speglingen', undefined, 'outline full')
      : '') +
    (doc.otherSide?.objects.length
      ? button(
          'transfer4',
          'Copy',
          'Kopiera från ' + (doc.side === 'back' ? 'framsidan' : 'baksidan'),
          undefined,
          'outline full'
        )
      : '')
  );
}
function sideData4(d) {
  return { objects: d.objects, dx: d.dx, dy: d.dy, zone: d.zone, w: d.w, h: d.h };
}
function toggleSide4(k) {
  if (doc.side === k) return;
  const prev = sideData4(doc),
    next = doc.otherSide;
  doc.side = k;
  doc.otherSide = prev;
  if (next) Object.assign(doc, next);
  else {
    doc.objects = [];
    doc.zone = zoneKey4(doc);
    wearOrigin(doc);
    const z = wearZone(doc);
    doc.w = Math.max(40, z[3]);
    doc.h = Math.max(40, z[4]);
  }
  sel = [];
  fabric = '';
  focusPocket = doc.kind === 'jeans' && zoneKey4(doc).startsWith('p');
  resetView();
}
function switchSide4(k) {
  if (doc.side !== k) change(() => toggleSide4(k));
}
function rebase4(d) {
  change(() => rebaseInChange4(d));
}
// Also used inside a single undoable fitting-room placement.
function rebaseInChange4(d) {
    if (wearId(doc) === 'blank') {
      // The first garment positions the canvas as a whole. Keep all layer
      // coordinates and the original work area, even on the back of a shirt.
      Object.assign(doc, d);
      delete doc.photoExcluded;
      for (const face of [doc, doc.otherSide]) {
        if (!face) continue;
        const side = face === doc ? doc.side : doc.side === 'front' ? 'back' : 'front',
          placed = { ...doc, ...face, side };
        placed.zone = zoneKey4(placed);
        wearOrigin(placed);
        Object.assign(face, { zone: placed.zone, dx: placed.dx, dy: placed.dy });
        for (const layer of face.objects) layer.zone = placed.zone;
        if (placed.zone === 'free') {
          wearFreeFace(placed);
          Object.assign(face, sideData4(placed));
        }
      }
      linkMemory4.clear();
      fabric = '';
      resetView();
      return;
    }
    const before = { ...doc };
    const changed = wearId(before) !== wearId({ ...before, ...d });
    Object.assign(doc, d, { side: before.side });
    if (doc.photo !== before.photo) delete doc.photoMap5;
    if (d.photo && d.photo !== before.photo && doc.measure4) {
      doc.measure4 = { ...doc.measure4 };
      delete doc.measure4['photo-front-mid'];
      delete doc.measure4['photo-back-mid'];
    }
    for (const [idx, side] of [doc, doc.otherSide].entries()) {
      if (!side) continue;
      const face = idx ? (doc.side === 'back' ? 'front' : 'back') : doc.side,
        old = { ...before, side: face },
        now = { ...doc, side: face };
      const src = wearCalc(old).zones,
        dest = wearCalc(now).zones;
      const fallback = Object.hasOwn(dest, side.zone)
        ? side.zone
        : Object.hasOwn(dest, d.zone)
          ? d.zone
          : Object.keys(dest)[0];
      for (const t of side.objects) {
        const from = src[t.zone] || Object.values(src)[0],
          pair = /(L|R)$/.test(t.zone) ? (dest.pL ? 'p' : 'top') + t.zone.slice(-1) : '';
        const next = Object.hasOwn(dest, t.zone) ? t.zone : dest[pair] ? pair : fallback,
          to = dest[next];
        t.x += to[1] - from[1];
        t.y += to[2] - from[2];
        t.zone = next;
        if (!/[LR]$/.test(next) || !dest[opposite4(next)]) delete t.link4;
      }
      side.zone = fallback;
      if (fallback === 'free') {
        const page = { ...now, ...side, side: face };
        wearFreeFace(page);
        Object.assign(side, sideData4(page));
      }
    }
    if (d.side && d.side !== doc.side) toggleSide4(d.side);
    if (d.zone && Object.hasOwn(wearCalc(doc).zones, d.zone)) doc.zone = d.zone;
    if (changed && both4(doc).length) toast('Kontrollera placering och mått på den nya modellen.');
    if (doc.zone === 'free') wearFreeFace();
    else if (!visible().length) wearOrigin(doc);
    doc.guide = true;
    sel = [];
    fabric = '';
    resetView();
    focusPocket = false;
    linkMemory4.clear();
}
function signature4(t) {
  const { id, group, attach, zone, hidden, locked, link4, ...rest } = t;
  return JSON.stringify(rest);
}
function syncLinks4() {
  syncTiles4();
  let z = zoneKey4(doc);
  for (const t of doc.objects) if (!t.zone) t.zone = z;
  const links = new Map();
  for (const t of doc.objects)
    if (t.link4) {
      if (!links.has(t.link4)) links.set(t.link4, []);
      links.get(t.link4).push(t);
    }
  for (const [key, items] of links) {
    if (items.length !== 2) {
      for (const i of items) delete i.link4;
      continue;
    }
    let [a, b] = items,
      old = linkMemory4.get(key);
    if (old && old.has(a.id) && old.has(b.id)) {
      const chA = signature4(a) !== old.get(a.id),
        chB = signature4(b) !== old.get(b.id);
      if (chA !== chB) {
        let [t, u] = chA ? [a, b] : [b, a];
        if (u.locked) {
          delete u.link4;
          delete t.link4;
          toast('Det låsta lagret frigjordes från speglingen.');
          continue;
        }
        const zs = wearCalc(doc).zones,
          l = zs[t.zone],
          r = zs[u.zone];
        if (!l || !r) continue;
        const copy = {
          ...structuredClone(t),
          id: u.id,
          group: u.group,
          attach: u.attach,
          zone: u.zone,
          hidden: u.hidden,
          locked: u.locked,
          x: l[1] + r[1] - 2 * doc.dx - t.x,
          y: t.y + r[2] - l[2],
          flip: t.type === 'text' ? t.flip : !t.flip,
          a: -t.a,
        };
        for (const k of Object.keys(u)) delete u[k];
        Object.assign(u, copy);
      }
    }
    linkMemory4.set(key, new Map(items.map((t) => [t.id, signature4(t)])));
  }
}
function smallMotif4(arr, c) {
  if (!arr.length) return;
  const a = c.getContext('2d'),
    b = bounds(arr),
    z = Math.min(170 / b.w, 110 / b.h);
  c.width = 380;
  c.height = 244;
  a.scale(2, 2);
  for (const o of arr)
    for (const p of points(o)) stone(a, 95 + (p.x - b.x) * z, 61 + (p.y - b.y) * z, p.d * z * 0.47, p.color);
}
function opposite4(z) {
  return z.slice(0, -1) + (z.endsWith('L') ? 'R' : 'L');
}
function choosePair4() {
  let full = zoneItems4(zoneKey4(doc)),
    part = current().filter((t) => !t.hidden);
  if (!full.length && !part.length) return toast('Placera ett motiv i zonen först.');
  const target = opposite4(zoneKey4(doc)),
    dest = wearCalc(doc).zones[target];
  if (!dest) return toast('Välj en vänster- eller högerzon.');
  const opt = (key, label, arr) =>
    !arr.length
      ? ''
      : '<button class="pairOption4" data-act="makePair4:' +
        key +
        '"><canvas data-pair="' +
        key +
        '"></canvas><b>' +
        label +
        '</b><small>' +
        arr.length +
        ' objekt · ' +
        arr.flatMap(points).length +
        ' stenar</small></button>';
  const extra = part.length && (part.length !== full.length || part.some((o) => !full.includes(o)));
  dialog(
    'Kopiera till ' + dest[0].toLowerCase(),
    '<div class="pad pairPanel4"><div class="row">' +
      opt('zone', target.startsWith('p') ? 'Hela fickan' : 'Hela zonen', full) +
      (extra ? opt('part', 'Bara markeringen', part) : '') +
      '</div><label><input id="paired4" type="checkbox" checked> Länka speglingen och behåll textens läsriktning</label><label><input id="fitPair4" type="checkbox" checked> Anpassa båda till minsta zonen</label><p>Välj bilden du vill kopiera. Du kan frigöra en detalj genom att dubbelklicka på den och välja Frigör.</p>' +
      (zoneItems4(target).length
        ? '<p class="notice">Målzonen innehåller redan ett motiv. Nya lager läggs ovanpå.</p>'
        : '') +
      '</div>'
  );
  for (const c of $$('[data-pair]')) smallMotif4(c.dataset.pair === 'zone' ? full : part, c);
}
function makePair4(k) {
  const items = k === 'zone' ? zoneItems4(zoneKey4(doc)) : current().filter((t) => !t.hidden);
  if (!items.length) return toast('Inga synliga objekt att kopiera.');
  const link = $('#paired4').checked,
    fit = $('#fitPair4').checked;
  if (items.some((t) => t.locked)) {
    return toast('Lås upp lagren för att anpassa och spegla dem.');
  }
  const src = zoneKey4(doc),
    target = opposite4(src);
  const [, x, y, w, h] = innerZone4(doc),
    [, xx, yy, W, H] = innerZone4({ ...doc, zone: target });
  const b = bounds(items),
    scale = fit ? Math.min(w / b.w, h / b.h, W / b.w, H / b.h) : 1;
  if (!Number.isFinite(scale) || items.some((t) => Math.max(t.w, t.h) * scale > 1200))
    return toast('Minska zonen eller avmarkera Anpassa båda.');
  $dialog.close();
  change(() => {
    const g = uid(),
      g2 = uid();
    for (const t of items) {
      if (t.link4) {
        const original = t.link4;
        for (const prev of doc.objects) if (prev.link4 === original) delete prev.link4;
      }
      if (fit) {
        t.x = x - doc.dx + (t.x - b.x) * scale;
        t.y = y - doc.dy + (t.y - b.y) * scale;
        t.w *= scale;
        t.h *= scale;
      }
      t.zone = src;
      t.group = g;
      if (link) t.link4 = uid();
    }
    duplicate(items, 0, true);
    const copies = current();
    copies.forEach((c, i) =>
      Object.assign(c, {
        x: x + xx - 2 * doc.dx - items[i].x,
        y: items[i].y + yy - y,
        zone: target,
        group: g2,
        link4: items[i].link4,
      })
    );
    doc.zone = target;
    focusPocket = true;
    resetView();
  });
  toast('Båda zonerna visas. ' + (link ? 'Ändringar följer med till andra sidan.' : 'Kopiorna är fristående.'));
}
function garmentAction4(a, k) {
  if (a === 'selectZone4') {
    sel = zoneItems4(zoneKey4(doc))
      .filter((t) => !t.locked)
      .map((t) => t.id);
    render();
    return;
  }
  if (a === 'makePair4') return makePair4(k);
  if (a === 'unlink4')
    return change(() => {
      const links = new Set(
        current()
          .map((t) => t.link4)
          .filter(Boolean)
      );
      for (const t of doc.objects)
        if (links.has(t.link4)) {
          delete t.link4;
          delete t.group;
        }
    });
  if (a === 'transfer4')
    return change(() => {
      duplicate(
        doc.otherSide.objects.filter((t) => !t.hidden),
        0
      );
      let b = bounds(current()),
        [, x, y] = wearTarget(doc, b.w, b.h);
      for (const t of current()) {
        t.x += x - doc.dx - b.x;
        t.y += y - doc.dy - b.y;
      }
    });
  if (a === 'customZone4') {
    if (doc.zone === 'free' && wearSilhouette())
      return dialog('Mät hela ytan', '<div class="filemenu">' + wearMeasureFields(doc) + '</div>');
    const [name, , , w, h] = wearZone(doc),
      custom = doc.measure4?.[zonePath4(doc)] || {};
    dialog(
      name + ' · verkliga mått',
      '<div class="filemenu"><p>Mät på plagget när det ligger plant. Måtten sparas för den här modellen och placeringen.</p>' +
        [
          ['w', 'Bredd', w],
          ['h', 'Höjd', h],
          ['x', 'Flytta zon i sidled', custom.x || 0],
          ['y', 'Flytta zon i höjdled', custom.y || 0],
          ['margin', 'Säkerhetsmarginal', custom.margin || 0],
        ]
          .map(([key, l, n]) =>
            field('z4' + key, l, n, key === 'w' || key === 'h' ? 5 : key === 'margin' ? 0 : -1200, 1200)
          )
          .join('') +
        '<p id="zoneError4" role="alert"></p>' +
        button('margin4', 'Check', 'Uppdatera zon', undefined, 'primary') +
        '</div>'
    );
  }
  if (a === 'margin4') {
    const m = Object.fromEntries($$('[data-k^=z4]').map((el) => [el.dataset.k.slice(2), readMM4(el)]));
    if (Object.values(m).some((v) => !Number.isFinite(v)) || Math.min(m.w, m.h) <= 2 * m.margin + 2)
      return ($('#zoneError4').textContent = 'Kontrollera måtten och minska marginalen.');
    $dialog.close();
    rebase4({ measure4: { ...doc.measure4, [zonePath4(doc)]: m } });
    focusPocket = true;
    paint();
  }
}

function sideTabs4(d) {
  return (
    '<div class="seg stretch faces4">' +
    ['front', 'back']
      .map((s) => {
        const label = (s === 'front' ? 'Fram' : 'Bak') + sideCount4(d, s);
        const art = d === doc && (s === doc.side ? doc : doc.otherSide)?.objects.some((o) => !o.hidden);
        return (
          '<button data-act="side:' +
          s +
          '" aria-pressed="' +
          (d.side === s) +
          '" class="' +
          (d.side === s ? 'active' : '') +
          '">' +
          (art ? '<canvas width="76" height="58" aria-hidden="true" data-face-preview="' + s + '"></canvas>' : '') +
          '<span>' +
          label +
          '</span></button>'
        );
      })
      .join('') +
    '</div>'
  );
}
function sidePreviews4() {
  for (const c of $$('[data-face-preview]')) {
    let arr = (c.dataset.facePreview === doc.side ? doc : doc.otherSide)?.objects?.filter((t) => !t.hidden);
    if (!arr?.length) continue;
    let b = bounds(arr),
      z = Math.min(68 / b.w, 51 / b.h),
      g = c.getContext('2d');
    for (const t of arr)
      for (const p of points(t)) {
        g.fillStyle = p.color;
        g.beginPath();
        g.arc(38 + z * (p.x - b.x), 29 + z * (p.y - b.y), Math.max(0.95, (p.d * z) / 2), 0, Math.PI * 2);
        g.fill();
      }
  }
}
