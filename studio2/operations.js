const comboTitles = {
  slice: 'Skära',
  weld: 'Svetsa',
  flat: 'Platta till',
  union: 'Förena',
  minus: 'Subtrahera',
  intersect: 'Korsa',
  xor: 'Exkludera',
};
function quickBar() {
  const ls = current(),
    n = ls.length;
  const on = n && !ls.some((o) => o.locked),
    b = n === 1 ? one() : n ? bounds(ls) : null;
  const choice = (id, ic, title, enabled = on) =>
    button('menu:' + id, ic, title, title, '', enabled ? '' : 'disabled');
  return (
    choice(
      'size',
      'MoveDiagonal2',
      b ? lengthLabel(b.w) + ' × ' + lengthLabel(b.h) + ' ' + measureUnit : 'Storlek'
    ) +
    choice('flip', 'FlipHorizontal2', 'Vänd') +
    choice('stack', 'Layers', 'Ordna') +
    choice('align', 'AlignCenterVertical', 'Justera') +
    choice('turn', 'RotateCw', 'Rotera') +
    choice('effect', 'WandSparkles', 'Effekter') +
    choice('combine', 'Combine', 'Kombinera') +
    button('contour', 'Orbit', 'Kontur', 'Gör en kontur', '', on ? '' : 'disabled')
  );
}
function openOps(key) {
  const ls = current(),
    n = ls.length,
    o = one(),
    b = n === 1 ? o : bounds(ls);
  if (!n || ls.some((t) => t.locked)) return toast('Markera olåsta objekt först.');
  const pick = (action, icon, label, disabled = false) =>
    button('op:' + action, icon, label, label, '', disabled ? 'disabled' : '');
  const names = {
    flip: 'Vänd',
    size: 'Storlek och position',
    stack: 'Ordna',
    align: 'Justera',
    effect: 'Effekter',
    turn: 'Rotera',
    combine: 'Kombinera',
  };
  let html = '';
  if (key === 'combine') {
    html =
      '<div class="opgrid">' +
      Object.entries(comboTitles)
        .map(([v, label], i) =>
          pick(
            v,
            ['Scissors', 'Merge', 'Layers', 'Combine', 'Minus', 'Blend', 'Component'][i],
            label,
            v === 'slice' ? n !== 2 : v !== 'flat' && n < 2
          )
        )
        .join('') +
      '</div><p>Skära delar två överlappande motiv i separata delar. Subtrahera tar bort de övre lagren från det understa. Korsa behåller det gemensamma området.</p><p>Former och bilder använder silhuetten. I ritade motiv och strasstext räknas stenarna. Förena kan lösas upp igen. Svetsa gör ett enda motiv. Platta till behåller stenplaceringarna med respektive storlek och färg.</p>';
    if (n < 2) html += '<p class="notice">Skift-klicka på flera lager för fler alternativ.</p>';
  } else if (key === 'align') {
    const count = canvasGeometry20.units(ls).length;
    html =
      '<div class="opgrid">' +
      ['Vänster', 'Mitt i sidled', 'Höger', 'Överkant', 'Mitt i höjd', 'Nederkant']
        .map((t, i) =>
          pick(
            'align' + i,
            [
              'AlignStartVertical',
              'AlignCenterVertical',
              'AlignEndVertical',
              'AlignStartHorizontal',
              'AlignCenterHorizontal',
              'AlignEndHorizontal',
            ][i],
            t
          )
        )
        .join('') +
      pick('spaceX', 'AlignHorizontalDistributeCenter', 'Fördela i sidled', count < 3) +
      pick('spaceY', 'AlignVerticalDistributeCenter', 'Fördela i höjd', count < 3) +
      pick('middle', 'Crosshair', mode === 'garment' ? 'Centrera i zonen' : 'Centrera på ytan') +
      '</div><p>' +
      (count === 1
        ? 'Justera mot ' + (mode === 'garment' ? 'plaggzonen.' : 'arbetsytan.')
        : 'Fördela ger lika mellanrum mellan minst tre objekt eller grupper. De två yttersta ligger kvar.') +
      '</p>' +
      spacingPanel20(count);
  } else if (key === 'size' || key === 'turn') {
    html =
      (key === 'size'
        ? '<div class="row">' +
          field('ow', 'B', b.w, 1, 1200) +
          field('oh', 'H', b.h, 1, 1200) +
          '</div><label class="row"><input type="checkbox" id="keep" checked> Behåll proportioner</label><div class="row">' +
          field('ox', 'X', b.x) +
          field('oy', 'Y', b.y) +
          '</div><p><label>Referenspunkt <select id="ref4"><option value="center">Centrum</option><option value="corner">Övre vänster hörn</option><option value="seam">Zonens övre vänstra hörn</option></select></label> X och Y avser motivets centrum relativt vald punkt.</p>'
        : '<div class="row">' +
          field('oa', 'Vinkel', b.a, -360, 360, '°') +
          pick('ccw', 'RotateCcw', '−90°') +
          pick('cw', 'RotateCw', '+90°') +
          '</div><p>Dra i det runda handtaget på canvasen. Håll Skift för 15° steg.</p>') +
      button('op:apply', 'Check', 'Tillämpa', undefined, 'primary full');
  } else {
    const buttons = {
      flip: [
        ['h', 'FlipHorizontal2', 'Vänd vågrätt'],
        ['v', 'FlipVertical2', 'Vänd lodrätt'],
      ],
      stack: [
        ['top', 'ArrowUpToLine', 'Längst fram'],
        ['up', 'ArrowUp', 'Flytta fram'],
        ['down', 'ArrowDown', 'Flytta bak'],
        ['bottom', 'ArrowDownToLine', 'Längst bak'],
        ['attach', 'Link2', 'Bifoga', n < 2],
        ['unattach', 'Link2Off', 'Lossa', !ls.some((t) => t.attach)],
      ],
      effect: [
        ['line', 'Circle', 'Kontur'],
        ['double', 'Orbit', 'Dubbel kontur'],
        ['hex', 'Grid2X2', 'Bikaka'],
        ['glow', 'Sparkles', 'Strössel'],
        ['fade', 'WandSparkles', 'Toning'],
        ['echo', 'Copy', 'Skuggkopia'],
      ],
    };
    html = '<div class="opgrid">' + buttons[key].map((args) => pick(...args)).join('') + '</div>';
    if (key === 'stack')
      html +=
        '<p>Bifoga låser objektens inbördes placering på skärarket. Lossa tillåter fri packning. Gruppera i lagerpanelen om du vill flytta dem tillsammans.</p>';
    if (key === 'effect')
      html += '<p>För stenmotiv skapas en ny silhuett av intilliggande stenar. Ångra med ⌘ Z.</p>';
  }
  dialog(names[key], '<section class="ops">' + html + '</section>');
  if (key === 'size') {
    const w = $('[data-k=ow]'),
      h = $('[data-k=oh]');
    w.oninput = () => {
      if ($('#keep').checked) h.value = decimal4(((parseFloat(w.value.replace(',', '.')) || 0) * b.h) / b.w);
    };
    h.oninput = () => {
      if ($('#keep').checked) w.value = decimal4(((parseFloat(h.value.replace(',', '.')) || 0) * b.w) / b.h);
    };
    if (n > 1) $('#keep').disabled = true;
    $('#ref4').onchange = () => {
      const [x, y] = reference4();
      for (const [name, v] of [
        ['ox', b.x - x],
        ['oy', b.y - y],
      ]) {
        let el = $('[data-k=' + name + ']');
        el.value = decimal4(v / Number(el.dataset.factor));
      }
    };
  }
}
function applyOps(k) {
  const ls = current(),
    b = ls.length === 1 ? one() : bounds(ls);
  if (!ls.length || ls.some((o) => o.locked || o.hidden)) return;
  if (k === 'middle' || k.startsWith('align') || k.startsWith('space')) return arrange20(k);
  const read = (key) => {
    const el = $dialog.open && $dialog.querySelector('[data-k=' + key + ']');
    if (el) return readMM4(el);
  };
  const vals = ['ow', 'oh', 'ox', 'oy', 'oa'].map(read);
  if ($('#ref4')) {
    const [x, y] = reference4();
    vals[2] += x;
    vals[3] += y;
  }
  if (vals.some(Number.isNaN)) return toast('Ange ett giltigt mått.');
  $dialog.close();
  if (k === 'attach' || k === 'unattach')
    return change(() => {
      const tag = k === 'attach' ? uid() : null;
      for (const t of ls) t.attach = tag;
      toast(tag ? 'Placeringen hålls ihop på arket.' : 'Placeringen är fri på arket.');
    });
  if (Object.hasOwn(comboTitles, k)) return buildCompound(k, ls);
  if (['line', 'double', 'hex', 'glow', 'fade'].includes(k)) {
    const fill = { line: 'outline', glow: 'scatter' }[k] || k;
    if (ls.every((t) => canFill(t) || t.type === 'motif')) return change(() => setprop('fill', fill));
    return buildCompound('union', ls, fill);
  }
  change(() => {
    if (k === 'h' || k === 'v') flipObjects(ls, k === 'v');
    if (k === 'top' || k === 'bottom') arrangeList(ls, k === 'top');
    if (k === 'up' || k === 'down') {
      const step = k === 'up' ? 1 : -1;
      for (const t of step === 1 ? ls.slice().reverse() : ls) {
        const i = doc.objects.indexOf(t),
          other = doc.objects[i + step];
        if (other && !ls.includes(other)) [doc.objects[i], doc.objects[i + step]] = [other, t];
      }
    }
    if (k === 'apply' || k === 'cw' || k === 'ccw') {
      const [w, h, x, y, a] = vals;
      const before = ls.map((t) => [t, t.x, t.y]);
      const delta = rad(k === 'cw' ? 90 : k === 'ccw' ? -90 : a != null ? a - b.a : 0);
      for (const t of ls) {
        const dx = t.x - b.x,
          dy = t.y - b.y;
        if (w != null) {
          const sx = w / b.w,
            sy = h / b.h;
          t.w *= sx;
          t.h *= sy;
          t.x = x + sx * dx;
          t.y = y + sy * dy;
        } else {
          t.x = b.x + dx * Math.cos(delta) - dy * Math.sin(delta);
          t.y = b.y + dx * Math.sin(delta) + dy * Math.cos(delta);
          t.a = (t.a + (delta * 180) / Math.PI) % 360;
        }
      }
      if (w != null && Math.abs(w - b.w) < 1e-5 && Math.abs(h - b.h) < 1e-5) rememberMove20(before);
    }
    if (k === 'echo') {
      duplicate(ls, 4);
      setprop('color', '#9d83eb');
    }
  });
}
function maskLayer(t, z, expand) {
  const c = document.createElement('canvas'),
    d = sizes[t.ss],
    w = (c.width = Math.max(1, Math.round(t.w * z))),
    h = (c.height = Math.max(1, Math.round(t.h * z)));
  const a = c.getContext('2d');
  if (['image', 'shape'].includes(t.type) && !t.edits?.length && !t.moves && !t.stoneEdits20?.length) {
    const bits = window.studioRaster(t, w, h);
    if (bits) {
      const im = a.createImageData(w, h);
      for (let i = 0; i < bits.length; i++) im.data[i * 4 + 3] = bits[i] * 255;
      a.putImageData(im, 0, 0);
    }
  } else {
    a.translate(w / 2, h / 2);
    a.scale(w / t.w, h / t.h);
    const r = expand ? Math.max(d * 0.8, (d + t.gap) * 0.72) : d / 2;
    for (const [x, y] of geometry(t)) {
      a.beginPath();
      a.arc(x, y, r, 0, Math.PI * 2);
      a.fill();
    }
  }
  return c;
}
function compoundImage(ls, b, z, op, fill) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(b.w * z) + 6;
  c.height = Math.ceil(b.h * z) + 6;
  const a = c.getContext('2d', { willReadFrequently: true });
  for (const [i, t] of ls.entries()) {
    const m = maskLayer(t, z, !!fill);
    a.save();
    a.translate(c.width / 2 + (t.x - b.x) * z, c.height / 2 + (t.y - b.y) * z);
    a.rotate(rad(t.a));
    if (t.flip) a.scale(-1, 1);
    a.globalCompositeOperation =
      i === 0
        ? 'source-over'
        : { minus: 'destination-out', intersect: 'destination-in', xor: 'xor' }[op] || 'source-over';
    a.drawImage(m, (-t.w * z) / 2, (-t.h * z) / 2, t.w * z, t.h * z);
    a.restore();
  }
  const p = a.getImageData(0, 0, c.width, c.height).data;
  let l = c.width,
    r = 0,
    u = c.height,
    v = 0;
  for (let i = 3; i < p.length; i += 4)
    if (p[i] > 127) {
      let x = (i >> 2) % c.width,
        y = Math.floor((i >> 2) / c.width);
      l = Math.min(l, x);
      r = Math.max(r, x);
      u = Math.min(u, y);
      v = Math.max(v, y);
    }
  if (l > r) return null;
  const t = ls[0],
    image = uid(),
    shape = base('image', comboTitles[op], {
      image,
      x: b.x + (l + r + 1 - c.width) / 2 / z,
      y: b.y + (u + v + 1 - c.height) / 2 / z,
      w: (r - l + 1) / z,
      h: (v - u + 1) / z,
      ss: t.ss,
      color: t.color,
      gap: t.gap,
      fill: fill || t.fill || 'outline',
    });
  return { shape, url: c.toDataURL() };
}
async function buildCompound(k, ls, fill) {
  const b = bounds(ls),
    t = ls[0],
    out = [],
    before = pack();
  if (fillIssues4(ls).length) return toast('Kontrollera att alla fyllningar är klara först.');
  if (b.w > 1200 || b.h > 1200) return toast('Markeringen är för stor. Minska den till 1 200 mm.');
  if (
    k === 'flat' ||
    (!fill && ['union', 'weld'].includes(k) && ls.every((o) => !['shape', 'image'].includes(o.type)))
  ) {
    const dots = ls.flatMap(points);
    if (dots.length > 300000) return toast('Dela upp motivet före sammanslagning.');
    out.push(
      base('stroke', comboTitles[k], {
        ...b,
        ss: t.ss,
        color: t.color,
        gap: t.gap,
        exact4: true,
        pts: dots.map((p) => [(p.x - b.x) / b.w, (p.y - b.y) / b.h, p.color, p.ss, p.exact ? p.d : null]),
      })
    );
  } else {
    const z = Math.min(6, 1150 / Math.max(b.w, b.h));
    const jobs =
      k === 'slice'
        ? [
            [ls, 'minus'],
            [ls.slice().reverse(), 'minus'],
            [ls, 'intersect'],
          ]
        : [[ls, k]];
    for (const [items, op] of jobs) {
      const piece = compoundImage(items, b, z, op, fill);
      if (!piece) {
        if (op === 'intersect' && k === 'slice') return toast('Markera två motiv som överlappar.');
        continue;
      }
      const { shape, url } = piece;
      maskImages[shape.image] = await decode(url);
      assetMap[shape.image] = url;
      if (geometry(shape).length) out.push(shape);
    }
  }
  if (!out.length || !out.some((t) => geometry(t).length))
    return toast('Inget fick plats. Prova mer överlapp eller mindre stenar.');
  for (const o of out) {
    o.zone = t.zone;
    o.attach = t.attach;
  }
  if (!(await approveChanges4(ls, out, comboTitles[k] || 'Ändring'))) return;
  if (before !== pack()) return toast('Markeringen ändrades. Försök igen.');
  change(() => {
    if (['union', 'minus', 'intersect', 'xor'].includes(k)) {
      const result = out[0];
      result.sources = { op: k, fill, items: ls, x: result.x, y: result.y, w: result.w, h: result.h };
    }
    const i = doc.objects.indexOf(ls.at(-1));
    doc.objects.splice(i, 0, ...out);
    doc.objects = doc.objects.filter((o) => !ls.includes(o));
    sel = out.map((o) => o.id);
    tool = 'select';
  });
  toast(
    k === 'slice'
      ? out.length + ' delar skapades.'
      : (fill ? 'Effekt tillagd' : comboTitles[k]) + ' · Ångra med ⌘ Z'
  );
}

// Preserve sources of reversible combinations, including original image references.
function layerTree(items) {
  let result = [],
    queue = items.slice();
  while (queue.length) {
    const o = queue.pop();
    if (result.length >= 10000) throw Error('För många objekt');
    result.push(o);
    if (o.sources) {
      if (
        !Array.isArray(o.sources.items) ||
        ![o.sources.x, o.sources.y, o.sources.w, o.sources.h].every(Number.isFinite) ||
        Math.min(o.sources.w, o.sources.h) <= 0
      )
        throw Error('Ogiltiga lager');
      queue.push(...o.sources.items);
    }
  }
  return result;
}
function releaseSources(o) {
  if (!o?.sources || o.locked) return;
  const b = o.sources,
    groups = new Map();
  const objects = structuredClone(b.items);
  for (const t of objects) {
    t.id = uid();
    if (t.group) {
      if (!groups.has(t.group)) groups.set(t.group, uid());
      t.group = groups.get(t.group);
    }
    const [x, y] = world(o, ((t.x - b.x) * o.w) / b.w, ((t.y - b.y) * o.h) / b.h);
    t.x = x;
    t.y = y;
    t.a = (o.a + (o.flip ? -t.a : t.a)) % 360;
    t.flip = !!o.flip !== !!t.flip;
    t.w *= o.w / b.w;
    t.h *= o.h / b.h;
  }
  if (objects.some((t) => t.w > 1200 || t.h > 1200))
    return toast('Minska kombinationen innan du återställer lagren.');
  change(() => {
    doc.objects.splice(doc.objects.indexOf(o), 1, ...objects);
    sel = objects.map((t) => t.id);
  });
}
function vacantPosition(o) {
  const items = visible().map((t) => bounds([t]));
  if (!items.length) return;
  const w = o.w,
    h = o.h,
    g = 8;
  const b = bounds(visible()),
    xs = new Set([0, b.x]),
    ys = new Set([0, b.y]);
  for (const t of items.slice(-28)) {
    xs.add(t.x + t.w / 2 + w / 2 + g);
    xs.add(t.x - t.w / 2 - w / 2 - g);
    ys.add(t.y + t.h / 2 + h / 2 + g);
    ys.add(t.y - t.h / 2 - h / 2 - g);
  }
  let best = Infinity;
  for (const x of xs)
    for (const y of ys) {
      const cost =
        Math.hypot(x - b.x, y - b.y) * 0.45 +
        Math.max(Math.abs(x) + w / 2, Math.abs(y) + h / 2) +
        (x < 0 ? 5 : 0) +
        (y < 0 ? 8 : 0) +
        (o.type === 'text' ? Math.abs(x - b.x) * 0.8 : 0);
      if (
        cost >= best ||
        items.some(
          (t) => Math.abs(x - t.x) < (w + t.w) / 2 + g - 0.001 && Math.abs(y - t.y) < (h + t.h) / 2 + g - 0.001
        )
      )
        continue;
      best = cost;
      o.x = x;
      o.y = y;
    }
  if (best === Infinity) {
    o.x = b.x + b.w / 2 + w / 2 + g;
    o.y = b.y;
  }
}

// A palette change only affects visible, unlocked objects in this document.
function stoneColor(o, c) {
  const key = (o.original || o.stoneEdits20?.length) && c ? c : o.color;
  return o.inkMap?.[key] || key;
}
function materialsDialog() {
  const counts = new Map();
  for (const o of visible()) {
    for (const p of points(o)) {
      const key = p.color;
      if (!counts.has(key)) counts.set(key, { n: 0, editable: 0, ss: new Set() });
      const entry = counts.get(key);
      entry.ss.add(p.ss);
      entry.n++;
      if (!o.locked) entry.editable++;
    }
  }
  const list = [...counts]
    .map(
      ([key, v]) =>
        '<label class="row material"><input type="color" aria-label="Byt ' +
        e(key) +
        '" data-ink="' +
        e(key) +
        '" value="' +
        e(key) +
        '" ' +
        (v.editable ? '' : 'disabled') +
        '><b>' +
        e(key.toUpperCase()) +
        '</b><small>' +
        [...v.ss].join(', ') +
        '</small><span>' +
        v.n +
        ' st</span></label>'
    )
    .join('');
  dialog(
    'Materialfärger',
    '<section class="ops">' +
      (list || 'Inga synliga stenar.') +
      '<p>Byt färg på alla stenar av samma färg. Dolda och låsta lager lämnas som de är.</p>' +
      button('close', 'Check', 'Klar', undefined, 'primary full') +
      '</section>'
  );
}
document.addEventListener('change', (ev) => {
  const old = ev.target.dataset.ink;
  if (!old) return;
  change(() => {
    for (const o of visible().filter((t) => !t.locked)) {
      const replace = new Set();
      for (const [, , c] of geometry(o))
        if (stoneColor(o, c) === old) replace.add((o.original || o.stoneEdits20?.length) && c ? c : o.color);
      for (const key of replace) (o.inkMap ??= {})[key] = ev.target.value;
    }
  });
  materialsDialog();
});

function activeBar() {
  if (mode !== 'design') return '';
  if (tool === 'select' && !one())
    return (
      (visible().length ? button('all4', 'SquareDashedMousePointer', 'Markera allt') : '') +
      button('chooseGallery4', 'LibraryBig', 'Bläddra bland motiv') +
      button('wearPick', 'Shirt', 'Välj plagg') +
      button('new5:fusion', 'Lasso', 'Byt detalj') +
      button('heartDemo4', 'Heart', 'Prova söm på jeans', undefined, 'demoStarter4')
    );
  if (tool === 'select') return quickBar();
  if (tool === 'edit')
    return (
      '<span>Flytta sten · Skift för grannar</span>' +
      (activeStone20(one())
        ? button('showStone20', 'SlidersHorizontal', 'Ändra sten', undefined, 'show-small') +
          btn('removeStone20', 'Trash2', 'Ta bort vald sten')
        : '') +
      button('done', 'Check', 'Klar', undefined, 'primary')
    );
  if (tool === 'pan') return '<span>Dra för att panorera</span>' + button('pan', 'Hand', 'Avsluta');
  if (brush.kind === 'seam')
    return (
      '<span>Följ söm</span>' +
      button('seam4:cancel', '', 'Avbryt') +
      button(
        'seam4:apply',
        'Check',
        seam4?.id ? 'Uppdatera' : 'Lägg till',
        undefined,
        'primary',
        seam4?.pts.length === 3 ? '' : 'disabled'
      )
    );
  return (
    '<span class="activeBrush">' +
    drawNames[brush.kind] +
    '</span>' +
    pill('brush:pen', 'Frihand', brush.kind === 'pen', 'PenTool') +
    pill('brush:eraser', 'Sudda', brush.kind === 'eraser', 'Eraser') +
    (brush.kind === 'eraser'
      ? '<span>' + (brush.selected ? 'Markerat' : 'Alla lager') + '</span>'
      : pill('sym', 'Spegla', brush.sym, 'FlipHorizontal2')) +
    button('done', 'Check', 'Klar', undefined, 'primary')
  );
}
