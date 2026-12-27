// Object movement uses document coordinates even when viewing a garment.
function canvasArea20() {
  if (mode !== 'garment') return { x: 0, y: 0, w: doc.w, h: doc.h };
  const [, x, y, w, h] = innerZone4(doc);
  return { x: x - doc.dx, y: y - doc.dy, w, h };
}

function moveSelection20(d, p, bypass) {
  let dx = p.x - d.p.x,
    dy = p.y - d.p.y;
  d.guides = [];
  if (snap && !bypass) {
    if (!d.snap20) {
      const selected = new Set(sel),
        area = canvasArea20(),
        areas = [area];
      if (mode === 'garment' && !doc.photo) areas.push({ ...area, x: -area.x - 2 * doc.dx });
      d.snap20 = {
        start: d.start20,
        others: canvasGeometry20.units(visible().filter((o) => !selected.has(o.id))),
        areas,
      };
    }
    const { start, others, areas } = d.snap20;
    const moving = { ...start, x: start.x + dx, y: start.y + dy };
    const result = canvasGeometry20.snap(moving, others, areas, 5 / vp.z);
    dx += result.x;
    dy += result.y;
    d.guides = result.guides;
    d.center20 = screen(start.x + dx, start.y + dy);
  }
  for (const [o, x, y] of d.obs) {
    o.x = x + dx;
    o.y = y + dy;
  }
}

function guides20(d) {
  let html = '';
  for (const { axis, value, gap, spans } of d.guides) {
    const horizontal = axis === 'x';
    const offset = horizontal ? 'left' : 'top';
    if (value !== undefined) {
      html += '<div class="guide ' + axis + '" style="' + offset + ':' + (vp[axis] + value * vp.z) + 'px"></div>';
      continue;
    }
    const cross = horizontal ? 'top' : 'left';
    const start = d.center20[horizontal ? 1 : 0];
    for (const [a, b] of spans) {
      const line = offset + ':' + (vp[axis] + a * vp.z) + 'px;' + cross + ':' + start + 'px;';
      const span = (horizontal ? 'width:' : 'height:') + (b - a) * vp.z + 'px';
      html +=
        '<div class="gap20 ' +
        axis +
        '" style="' +
        line +
        span +
        '"><span>' +
        lengthLabel(gap) +
        ' ' +
        measureUnit +
        '</span></div>';
    }
  }
  return html;
}

function arrange20(action, requestedGap) {
  const result = canvasGeometry20.arrange(current(), canvasArea20(), action, requestedGap);
  if (result.error) {
    const messages = {
      count: 'Markera minst tre objekt eller grupper för automatisk fördelning.',
      overlap: 'För lite plats mellan de yttersta objekten. Ange ett eget mellanrum eller flytta isär dem.',
    };
    return toast(messages[result.error] || 'Markera olåsta objekt först.');
  }
  if ($dialog.open) $dialog.close();
  if (result.shifts.length)
    change(() => {
      for (const { members, x, y } of result.shifts) {
        for (const item of members) {
          item.x += x;
          item.y += y;
        }
      }
    });
  if (result.gap !== undefined) toast('Lika mellanrum · ' + unitValue4(result.gap) + ' ' + measureUnit);
}

function spacingPanel20(count) {
  if (count < 2) return '';
  return (
    '<div class="spacing20"><label for="spaceValue20">Exakt mellanrum (' +
    measureUnit +
    ')</label>' +
    '<div class="row"><input id="spaceValue20" type="text" inputmode="decimal" value="' +
    unitValue4(5) +
    '">' +
    button('distance20:X', 'AlignHorizontalDistributeCenter', 'Sidled') +
    button('distance20:Y', 'AlignVerticalDistributeCenter', 'Höjd') +
    '</div><p>Det första objektet ligger kvar. Övriga flyttas till det angivna avståndet.</p></div>'
  );
}

function exactSpacing20(axis) {
  const raw = $('#spaceValue20').value.trim(),
    mm = inMM4(raw);
  if (!raw || !Number.isFinite(mm) || mm < 0 || mm > 1200) return toast('Ange ett mellanrum på 0–1 200 mm.');
  arrange20('space' + axis, mm);
}

// Keep a repeat vector only for the actual selected instances. Undo, project
// changes and independent selections cannot inherit another object's motion.
let repeatMove20 = null;
function repeatFor20(list) {
  return repeatMove20 &&
    list.length === repeatMove20.list.length &&
    list.every((o, i) => o === repeatMove20.list[i])
    ? repeatMove20
    : null;
}
function rememberMove20(before) {
  if (!before?.length) return;
  const list = before.map(([o]) => o);
  const [[item, x, y]] = before;
  if (Math.hypot(item.x - x, item.y - y) < 1e-7) return;
  const source = repeatFor20(list)?.source;
  const dx = item.x - (source?.x ?? x),
    dy = item.y - (source?.y ?? y);
  repeatMove20 = Math.hypot(dx, dy) > 1e-7 ? { list, dx, dy, source } : null;
}
// The clipboard can outlive a project switch. Keep the decoded image as
// well as its source and re-key a colliding destination without changing it.
let clipImages20 = new Map();
function copyLayers20() {
  const layers = structuredClone(current());
  const images = new Map();
  for (const { image } of layerTree(layers)) {
    if (!image) continue;
    if (!assetMap[image] || !maskImages[image]) {
      clip = null;
      clipImages20.clear();
      return toast('Bilden är inte inläst. Försök kopiera igen.');
    }
    images.set(image, [assetMap[image], maskImages[image]]);
  }
  clipImages20 = images;
  clip = layers;
}
function pasteLayers20() {
  const layers = structuredClone(clip);
  const keys = new Map();
  for (const [image, [url, decoded]] of clipImages20) {
    let key = image;
    while (Object.hasOwn(assetMap, key) && assetMap[key] !== url) key = uid();
    keys.set(image, key);
    assetMap[key] = url;
    maskImages[key] = decoded;
  }
  for (const o of layerTree(layers)) if (o.image) o.image = keys.get(o.image);
  duplicate20(layers, false);
}
function duplicate20(list, useRepeat = true) {
  if (!list.length || list.some((o) => o.locked || o.hidden)) return;
  const requested = (useRepeat && repeatFor20(list)) || { dx: 10, dy: 10 };
  const move = list.some(o => o.atelier) ? atelierMove20(list, requested.dx, requested.dy) : requested;
  if (!move) return toast('Kopian har överlappande hål. Kontrollera avstånden i Produktion.');
  const { dx, dy } = move;
  const source = { x: list[0].x, y: list[0].y };
  change(() => {
    const copies = duplicate(list, 0);
    for (const item of copies) {
      item.x += dx;
      item.y += dy;
    }
    repeatMove20 = { list: copies, dx, dy, source };
    tool = 'select';
  });
}

// The generator and any original imported coordinates remain part of the
// object. Assistant previews use a private copy of that same recipe.
function editedObject20(o, patch) {
  const copy = structuredClone(o);
  if (copy.seam4) {
    for (const k of ['ss', 'gap']) if (patch[k] != null && patch[k] !== copy[k]) respaceSeam4(copy, k, patch[k]);
  }
  if (patch.ss && copy.type === 'stroke' && copy.pts && !copy.path) {
    copy.sourceSS20 ??= copy.ss;
    copy.sizeOverride20 = true;
  }
  if (patch.color) {
    copy.original = false;
    delete copy.inkMap;
  }
  if (patch.gap != null && copy.policy === 'fitted4') delete copy.policy;
  Object.assign(copy, patch);
  if (isStoneText(copy) && (patch.ss || patch.gap != null) && patch.w == null && patch.h == null)
    fitStoneWord(copy);
  return copy;
}

let selectedStone20 = null;
function stoneAt20(o, p) {
  const [x, y] = local(o, p.x, p.y);
  const resolved = {};
  let at = -1,
    best = Infinity;
  geometry(o).forEach(([a, b, , ss, dia], i) => {
    const r = Math.hypot(x - a, y - b);
    if (r < best && r <= Math.max(7 / vp.z, (dia || (resolved[ss || o.ss] ??= hole20(ss || o.ss).d)) / 2)) {
      best = r;
      at = i;
    }
  });
  return at;
}
function selectStone20(o, at) {
  selectedStone20 = at < 0 ? null : { o, at, point: geometry(o)[at] };
}
function activeStone20(o) {
  if (!o || tool !== 'edit' || selectedStone20?.o !== o || o.locked || o.hidden) return null;
  const { point, at } = selectedStone20;
  const fresh = geometry(o)[at];
  if (!point || !fresh) return null;
  if (fresh !== point && (!point.anchor20 || fresh.anchor20 !== point.anchor20)) return null;
  return { o, at, point: fresh };
}
function editAnchor20(o, point, patch, edits) {
  const anchor = point.anchor20 || { u: point[0] / o.w, v: point[1] / o.h };
  const next = { ...anchor, ...patch },
    index = edits.indexOf(anchor);
  if (point.row4 && !next.row20) {
    const { row, t, mirror } = point.row4;
    next.row20 = { row, t, mirror };
  }
  if (index < 0) edits.push(next);
  else edits[index] = next;
  return next;
}
function applyStone20(key, value) {
  const o = one(),
    selection = activeStone20(o);
  if (!selection) return toast('Markera en sten först.');
  const { point, at } = selection;
  const edits = (o.stoneEdits20 || []).slice();
  editAnchor20(o, point, { [key]: value }, edits);
  if (!canvasGeometry20.validEdits(edits, sizes)) return toast('Stenändringen kunde inte sparas.');
  if (key === 'ss') {
    const [x, y] = world(o, point[0], point[1]);
    const other = visible()
      .filter((t) => t !== o)
      .flatMap(points);
    if (
      stoneBins4(other).clearance(x, y, hole20(value).d) > 1e-6 ||
      !canvasGeometry20.repairAllowed(geometry(o), geometry({ ...o, stoneEdits20: edits }))
    )
      return toast('Otillräckligt mellanrum. Flytta stenen eller välj en mindre storlek.');
  }
  change(() => {
    o.stoneEdits20 = edits;
    selectStone20(o, key === 'hidden' ? -1 : at);
  });
  return true;
}
function resetEdits20(o) {
  if (!o || o.locked || o.hidden) return;
  change(() => {
    delete o.stoneEdits20;
    delete o.moves;
    delete o.edits;
    delete o.jumps4;
    selectedStone20 = null;
  });
}
function detailPanel20(o) {
  const selected = activeStone20(o),
    dots = geometry(o);
  let html = '';
  if (tool === 'edit') {
    html += '<div class="stonePanel20">';
    if (selected) {
      const { at, point } = selected;
      const color = stoneColor(o, point[2]),
        ss = point[3] || o.ss;
      const [x, y] = world(o, point[0], point[1]);
      html +=
        '<div class="row"><strong>Sten ' +
        (at + 1) +
        '</strong><small>' +
        lengthLabel(x) +
        ' × ' +
        lengthLabel(y) +
        ' ' +
        measureUnit +
        '</small></div>' +
        '<div class="row"><label>Färg<input type="color" id="singleColor20" value="' +
        e(color) +
        '"></label>' +
        '<select id="singleSize20" aria-label="Storlek på vald sten">' +
        options(Object.fromEntries(Object.keys(sizes).map((s) => [s, s])), ss) +
        '</select>' +
        btn('removeStone20', 'Trash2', 'Ta bort vald sten') +
        '</div>';
    } else html += '<p>Välj en sten för att byta färg eller storlek. Dra stenen för att flytta den.</p>';
    html += button('done', 'Check', 'Klar', undefined, 'outline full') + '</div>';
  }
  if (dots.pending20)
    html += '<small class="notice">' + e(pendingNotice20(dots)) + ' Justera stenarna eller återställ ändringarna i Produktion.</small>';
  if (o.stoneEdits20?.length || o.moves || o.edits?.length || o.jumps4?.length)
    html += button(
      'resetStones20',
      'Undo2',
      'Återställ stenändringar',
      'Behåll motivets inställningar och ta bort enskilda stenändringar',
      'outline full'
    );
  if (o.sizeOverride20)
    html += button('restoreSizes20', 'Gem', 'Återställ hålstorlekar', undefined, 'outline full');
  return html;
}
function detailRing20(o) {
  const selection = activeStone20(o);
  if (!selection) return '';
  const [x, y, , ss, dia] = selection.point;
  const [left, top] = screen(...world(o, x, y));
  const px = Math.max(12, (dia || hole20(ss || o.ss).d) * vp.z + 7);
  return (
    '<div class="selectedStone20" style="width:' +
    px +
    'px;height:' +
    px +
    'px;left:' +
    left +
    'px;top:' +
    top +
    'px"></div>'
  );
}
document.addEventListener('change', (ev) => {
  if (ev.target.id === 'singleColor20') applyStone20('color', ev.target.value);
  if (ev.target.id === 'singleSize20' && !applyStone20('ss', ev.target.value)) render();
});

function canvasKey20(ev, k, cmd) {
  if ((k === 'contextmenu' || (k === 'f10' && ev.shiftKey)) && mode !== 'preview') {
    ev.preventDefault();
    const b = current().length ? bounds(current()) : canvasArea20();
    const [x, y] = screen(b.x, b.y),
      rect = stage.getBoundingClientRect();
    openContext20(rect.left + x, rect.top + y, one());
    return true;
  }
  if (tool !== 'edit' || cmd) return false;
  if (k === 'delete' || k === 'backspace') {
    ev.preventDefault();
    applyStone20('hidden', true);
    return true;
  }
  if (k.startsWith('arrow')) {
    ev.preventDefault();
    const o = one(),
      selected = activeStone20(o);
    if (!selected) return true;
    const { at, point } = selected;
    const [x, y] = world(o, point[0], point[1]);
    const step = ev.shiftKey ? 1 : 0.1;
    const dx = k === 'arrowright' ? step : k === 'arrowleft' ? -step : 0;
    const dy = k === 'arrowdown' ? step : k === 'arrowup' ? -step : 0;
    const before = pack(),
      gesture = { o, at, pts: geometry(o) };
    detailStep4(gesture, { x: x + dx, y: y + dy }, false, true);
    if (gesture.suggestion?.need) toast('Stenen får inte plats där.');
    else if (pack() !== before) {
      hist.push(before);
      if (hist.length > 65) hist.shift();
      future = [];
      update();
    }
    return true;
  }
  return false;
}

function canvasAction20(action, value, o) {
  switch (action) {
    case 'showStone20':
      rightOpen = true;
      panel = '';
      $('#right .props').scrollTop = 0;
      render();
      break;
    case 'removeStone20':
      applyStone20('hidden', true);
      break;
    case 'resetStones20':
      resetEdits20(o);
      break;
    case 'uniform20':
      if (o && !o.locked) change(() => (o.uniform20 = !o.uniform20));
      break;
    case 'restoreSizes20':
      if (o && !o.locked && o.sizeOverride20)
        change(() => {
          delete o.sizeOverride20;
          if (o.sourceSS20) o.ss = o.sourceSS20;
          delete o.sourceSS20;
        });
      break;
    case 'distance20':
      exactSpacing20(value);
      break;
    case 'copy20':
      copyLayers20();
      if (clip?.length) toast('Kopierat');
      break;
    case 'paste20':
      if (clip?.length) pasteLayers20();
      break;
    case 'editText20':
      if (o?.type === 'text') editText(o);
      break;
    case 'lockSelection20':
      change(() => {
        for (const item of current()) item.locked = true;
        sel = [];
        tool = 'select';
      });
      break;
    case 'selectOnly20':
      if (doc.objects.some((item) => item.id === value && !item.locked && !item.hidden)) {
        sel = [value];
        render();
      }
      break;
    default:
      return false;
  }
  return true;
}

// Context menu is a lightweight popover, independent of the modal used
// for property dialogs. Keep a multi-selection when clicking one member.
function closeContext20() {
  const menu = $('#context20');
  if (menu?.contains(document.activeElement)) canvas.focus({ preventScroll: true });
  menu?.remove();
}
function openContext20(clientX, clientY, target, p) {
  closeContext20();
  if (mode === 'preview' || drag || $dialog.open || seam4?.pts?.length) return;
  const menu = document.createElement('div');
  menu.id = 'context20';
  menu.setAttribute('role', 'menu');
  const item = (command, icon, title, key = '') =>
    '<button type="button" role="menuitem" tabindex="-1" data-command20="' +
    e(command) +
    '">' +
    I(icon) +
    '<span>' +
    e(title) +
    '</span>' +
    (key ? '<kbd>' + e(key) + '</kbd>' : '') +
    '</button>';
  const rule = '<hr role="separator">';
  let title = 'Arbetsyta',
    content = '';
  if (tool === 'edit' && one() && !one().locked) {
    const o = one();
    if (p) selectStone20(o, stoneAt20(o, p));
    const selected = activeStone20(o);
    title = selected ? 'Sten ' + (selected.at + 1) : o.name;
    if (selected) content += item('removeStone20', 'Trash2', 'Ta bort vald sten', '⌫');
    if (o.stoneEdits20?.length || o.jumps4?.length)
      content += item('resetStones20', 'Undo2', 'Återställ stenändringar');
    content += item('done', 'Check', 'Avsluta stenredigering', 'Esc');
    render();
  } else if (target?.locked) {
    title = target.name;
    content = item('lock:' + target.id, 'LockOpen', 'Lås upp objekt');
  } else if (target) {
    if (!sel.includes(target.id)) pick(target);
    tool = 'select';
    if (['draw', 'stones'].includes(panel)) panel = '';
    render();
    const items = current(),
      count = canvasGeometry20.units(items).length;
    const single = items.length === 1;
    const step = repeatFor20(items);
    title = single ? target.name : items.length + ' markerade objekt';
    if (single) {
      if (target.type === 'text') content += item('editText20', 'Type', 'Redigera text');
      if (target.seam4) content += item('editSeam4', 'Spline', 'Redigera söm');
      if (target.sources?.op) content += item('combo4', 'Combine', 'Redigera delarna');
      content += item('detail', 'Gem', 'Redigera stenar');
    } else {
      if (target.group) content += item('selectOnly20:' + target.id, 'MousePointer2', 'Markera bara detta lager');
      if (count > 1) content += item('group', 'Group', 'Gruppera', '⌘ G');
      if (items.some((t) => t.group)) content += item('ungroup', 'Ungroup', 'Dela upp grupp', '⇧ ⌘ G');
    }
    content +=
      item('menu:size', 'MoveDiagonal2', 'Storlek och position') +
      rule +
      item('duplicate', 'CopyPlus', step ? 'Duplicera med samma steg' : 'Duplicera', '⌘ D') +
      item('copy20', 'Copy', 'Kopiera', '⌘ C');
    if (clip?.length) content += item('paste20', 'CopyCheck', 'Klistra in', '⌘ V');
    content +=
      rule +
      item('flip', 'FlipHorizontal2', 'Spegelvänd') +
      item('rotate', 'RotateCw', 'Rotera 90°') +
      item('menu:align', 'AlignCenterVertical', 'Justera och fördela') +
      item('menu:stack', 'Layers', 'Ordna lager');
    if (count >= 3)
      content +=
        item('space:X', 'AlignHorizontalDistributeCenter', 'Fördela i sidled') +
        item('space:Y', 'AlignVerticalDistributeCenter', 'Fördela i höjd');
    content += rule + item('lockSelection20', 'Lock', 'Lås') + item('remove', 'Trash2', 'Ta bort', '⌫');
  } else {
    if (clip?.length) content += item('paste20', 'CopyCheck', 'Klistra in', '⌘ V') + rule;
    if (visible().some((o) => !o.locked))
      content += item('all4', 'SquareDashedMousePointer', 'Markera allt', '⌘ A');
    if (hist.length) content += item('undo', 'Undo2', 'Ångra', '⌘ Z');
    if (future.length) content += item('redo', 'Redo2', 'Gör om', '⇧ ⌘ Z');
    content +=
      item('fit', 'Maximize', 'Anpassa till ytan', '0') +
      rule +
      item('snap', 'Magnet', snap ? 'Stäng av stödlinjer' : 'Fäst mot stödlinjer') +
      item('grid', 'Grid3X3', showGrid ? 'Dölj rutnät' : 'Visa rutnät');
  }
  menu.setAttribute('aria-label', title);
  menu.innerHTML = '<strong>' + e(title) + '</strong>' + content;
  document.body.append(menu);
  menu.style.left = clamp(clientX, 6, innerWidth - menu.offsetWidth - 6) + 'px';
  menu.style.top = clamp(clientY, 6, innerHeight - menu.offsetHeight - 6) + 'px';
  const choices = Array.from(menu.querySelectorAll('button'));
  choices[0].focus({ preventScroll: true });
  menu.onclick = (ev) => {
    const command = ev.target.closest('button')?.dataset.command20;
    if (!command) return;
    closeContext20();
    ev.stopPropagation();
    trigger(command, ev);
  };
  menu.onkeydown = (ev) => {
    ev.stopPropagation();
    const k = ev.key;
    if (k === 'Escape' || k === 'Tab') {
      closeContext20();
      if (k === 'Escape') ev.preventDefault();
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(k)) {
      ev.preventDefault();
      const current = choices.indexOf(document.activeElement);
      const next = k === 'Home' ? 0 : k === 'End' ? choices.length - 1 : current + (k === 'ArrowUp' ? -1 : 1);
      choices[(next + choices.length) % choices.length].focus();
    }
  };
}
document.addEventListener(
  'pointerdown',
  (ev) => {
    if (!ev.target.closest('#context20')) closeContext20();
  },
  true
);
window.addEventListener('resize', closeContext20);
window.addEventListener('blur', closeContext20);
