let pinned4 = false;
const decimal4 = (n) => Number(n.toFixed(5)).toString().replace('.', ',');
const scaleUnit4 = () => (measureUnit === 'cm' ? 10 : 1);
const unitValue4 = (v) => decimal4(v / scaleUnit4());
const inMM4 = (s) => Number(String(s).trim().replace(',', '.')) * scaleUnit4();
function readMM4(el) {
  const s = el.value.trim().replace(',', '.');
  return s && Number.isFinite(+s)
    ? clamp(Number((+s * Number(el.dataset.factor || 1)).toFixed(6)), +el.min, +el.max)
    : NaN;
}
function extent4(ps) {
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const [a, t] of ps) {
    x = Math.min(x, a);
    y = Math.min(y, t);
    r = Math.max(r, a);
    b = Math.max(b, t);
  }
  return { x, y, w: r - x, h: b - y };
}
function focusToken4() {
  const t = document.activeElement;
  if (!t?.closest('#app') || t === canvas) return null;
  const name = ['act', 'k', 'wear'].find((n) => t.dataset[n]);
  return name ? [name, t.dataset[name], t.closest('#right,#rail,#drawer,#bar,#hud,#overlay')?.id || 'app'] : null;
}
function restoreFocus4(info) {
  if (!info || $dialog.open || document.activeElement !== document.body) return;
  let [k, v, root] = info;
  let el = document.querySelector('#' + root + ' [data-' + k + '="' + CSS.escape(v) + '"]');
  if (!el || el.disabled || !el.getClientRects().length) el = canvas;
  el.focus({ preventScroll: true });
}
const fillJobs4 = new Map();
function computeFill4(o, task) {
  const key = JSON.stringify([
    o.image,
    o.shape,
    o.fill,
    o.w,
    o.h,
    o.d,
    o.pitch,
    o.seed4,
    o.offset4,
    o.uniform20,
    o.text,
    o.font,
    o.bold,
    o.italic,
    o.arc,
    o.tracking,
  ]);
  let job = fillJobs4.get(o.id);
  if (job?.key === key) return job.dots;
  const dots = [];
  dots.problem4 = 'Beräknar fyllningen…';
  job = {
    key,
    dots,
    progress: 0,
    id: o.id,
    estimate: Math.round(
      ((o.w * o.h) / (o.pitch || sizes[o.ss] + o.gap) ** 2) * (o.fill === 'hex' ? 2 / Math.sqrt(3) : 1)
    ),
  };
  fillJobs4.set(o.id, job);
  function work() {
    if (fillJobs4.get(o.id) !== job || job.canceled) return;
    const start = performance.now();
    try {
      do {
        const result = task.next();
        if (result.done) {
          job.dots = result.value;
          job.progress = 1;
          pics.clear();
          render();
          return;
        }
        job.progress = result.value;
      } while (performance.now() - start < 7);
      paintStatus4();
      setTimeout(work, 8);
    } catch {
      job.progress = 1;
      job.dots.problem4 = 'Beräkningen avbröts. Kontrollera fyllningen.';
      paintStatus4();
    }
  }
  setTimeout(work, 42);
  return job.dots;
}
function pendingNotice20(ps) {
  return (
    'Export stoppad. ' +
    ps.pending20 +
    (ps.pending20 === 1 ? ' stenändring behöver granskas.' : ' stenändringar behöver granskas.') +
    (ps.blocked20 ? ' Hålen sitter för nära.' : ' Ursprunglig sten saknas.')
  );
}
function fillIssues4(obs = visible()) {
  const issues = [];
  for (const t of obs) {
    const ps = geometry(t);
    if (ps.pending20 || ps.blocked20) issues.push(t.name + ' · ' + pendingNotice20(ps));
    if (ps.problem4 || !ps.length) issues.push(t.name + ' · ' + (ps.problem4 || 'Inga stenar får plats.'));
  }
  return issues;
}
function paintStatus4() {
  let s = $('#fillMessage4'),
    list = fillIssues4();
  if (!list.length) {
    s?.remove();
    return;
  }
  if (!s) {
    s = document.createElement('div');
    s.id = 'fillMessage4';
    s.setAttribute('role', 'status');
    stage.append(s);
  }
  const o = visible().find((t) => geometry(t).problem4),
    job = o && fillJobs4.get(o.id);
  s.innerHTML =
    e(list[0]) +
    (job?.canceled
      ? ' ' + button('restartFill4', '', 'Försök igen')
      : job && job.progress < 1
        ? ' ' +
          Math.floor(100 * job.progress) +
          ' % · ca ' +
          job.estimate.toLocaleString('sv-SE') +
          ' rutpunkter ' +
          button('stopFill4', '', 'Avbryt')
        : '');
}
function special4(o) {
  const box = bounds([o]),
    rot = o.a % 90 !== 0;
  let s = rot
    ? '<small>Yta efter rotation ' +
      lengthLabel(box.w) +
      ' × ' +
      lengthLabel(box.h) +
      ' ' +
      measureUnit +
      '</small>'
    : '';
  if (o.tiles4) s += button('unlinkTile4', 'Link2Off', 'Frigör från upprepningen', undefined, 'outline full');
  if (o.link4) s += button('unlink4', 'Link2Off', 'Frigör från speglingen', undefined, 'outline full');
  if (o.sources?.op) s += button('combo4', 'Combine', 'Redigera delarna', undefined, 'outline full');
  if (o.attach) s += '<small>Placering låst på arket</small>';
  const design = lib[o.type === 'motif' ? o.key : o.fill];
  if (o.exact4 || design?.accent) {
    const count = new Map();
    for (const p of geometry(o)) {
      let size = p[3] || o.ss;
      count.set(size, (count.get(size) || 0) + 1);
    }
    if (count.size > 1)
      s += '<small>Flera storlekar · ' + [...count].map(([ss, n]) => n + ' ' + e(ss)).join(' · ') + '</small>';
  }
  if (geometry(o).tileConflicts20)
    s +=
      '<small class="notice">Hålen sitter för nära. Öka måtten eller kontrollera avstånden i Produktion.</small>';
  if (design?.accent)
    s += button(
      'uniform20',
      'Gem',
      o.uniform20 ? 'Använd även ' + design.accent(o.ss) + ' som accent' : 'Använd bara ' + o.ss,
      undefined,
      'outline full'
    );
  if (o.exact4) {
    const dots = geometry(o);
    const fixed = dots.filter(p => p[4] > 0).length;
    const label = !fixed ? 'Håldiametern följer profilen.' : fixed === dots.length
      ? 'Håldiametern är sparad per sten.'
      : 'Vissa hål har fast diameter. Övriga följer profilen.';
    s += '<small>' + label + ' Kontrollera avstånd efter skalning.</small>';
  }
  if (
    ['shape', 'image'].includes(o.type) ||
    design?.period ||
    ['denim', 'repeat', 'basic', 'trim'].includes(lib[o.key]?.group)
  )
    s += button('repeat4', 'Grid3X3', 'Granska upprepning', undefined, 'outline full');
  return s ? '<div class="block">' + s + '</div>' : '';
}
document.addEventListener('click', (ev) => {
  const a = ev.target.closest('[data-act]')?.dataset.act;
  if (a === 'stopFill4' || a === 'restartFill4') {
    const item = visible().find((t) => geometry(t).problem4 && fillJobs4.has(t.id)),
      job = fillJobs4.get(item?.id);
    if (!job) return;
    if (a === 'restartFill4') fillJobs4.delete(item.id);
    else {
      job.canceled = true;
      job.progress = 1;
      job.dots.problem4 = 'Pausad. Ångra eller börja om.';
    }
    render();
  }
});
document.addEventListener(
  'keydown',
  (ev) => {
    if (ev.target.dataset.factor && ev.key === 'Escape') {
      ev.stopImmediatePropagation();
      if ($dialog.open) $dialog.close();
      else render();
    }
  },
  true
);

function reference4() {
  const ref = $('#ref4')?.value;
  const [, x, y, w, h] = innerZone4(doc);
  return ref === 'corner'
    ? [-doc.w / 2, -doc.h / 2]
    : ref === 'seam'
      ? [x - doc.dx - w / 2, y - doc.dy - h / 2]
      : [0, 0];
}
function materialInfo4(objs) {
  let out = new Map();
  for (const o of objs)
    for (const p of points(o)) {
      let key = p.ss + ' ' + p.color + ' ' + p.d;
      out.set(key, 1 + (out.get(key) || 0));
    }
  return out;
}
function approveChanges4(old, next, title) {
  const a = materialInfo4(old),
    b = materialInfo4(next),
    keys = [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k));
  if (!keys.length) return true;
  return new Promise((ok) => {
    dialog(
      title + ' · kontrollera ändringen',
      '<div class="filemenu"><p>Antal, storlek eller färg ändras. Kontrollera skillnaden innan du fortsätter.</p><div class="half4"><div>Före<canvas id="old4"></canvas></div><div>Efter<canvas id="next4"></canvas></div></div><div class="diff4">' +
        keys
          .map((key) => {
            const [ss, col, d] = key.split(' ');
            return (
              '<div class="row"><i style="background:' +
              e(col) +
              '"></i>' +
              e(ss) +
              ' · ' +
              e(d) +
              ' mm <b>' +
              (a.get(key) || 0) +
              ' → ' +
              (b.get(key) || 0) +
              '</b></div>'
            );
          })
          .join('') +
        '</div><div class="row">' +
        button('close', '', 'Avbryt') +
        '<button class="primary" id="okChange4">Godkänn ändring</button></div></div>'
    );
    changePreview4(old, next, $('#old4'), '#ff8199');
    changePreview4(next, old, $('#next4'), '#69e7cd');
    $('#next4')
      .closest('.half4')
      .insertAdjacentHTML(
        'afterend',
        '<small>Rosa visar borttagna stenar och turkos visar nya. Ändrad storlek eller färg markeras i båda vyerna.</small>'
      );
    const cancel = () => {
      if (!$dialog.open) {
        $dialog.removeEventListener('close', cancel);
        ok(false);
      }
    };
    $('#okChange4').onclick = () => {
      $dialog.removeEventListener('close', cancel);
      $dialog.close();
      ok(true);
    };
    $dialog.addEventListener('close', cancel);
  });
}
async function resizeExact4(ls, k) {
  const copies = ls.map((t) => editedObject20(t, { ss: k }));
  if (await approveChanges4(ls, copies, 'Byt stenstorlek'))
    change(() => {
      for (let i = 0; i < ls.length; i++) Object.assign(ls[i], copies[i]);
    });
}
function editCompound4(o) {
  if (!o?.sources?.op || o.locked) return;
  const b = o.sources,
    ls = structuredClone(b.items),
    flat = o.type === 'stroke';
  dialog(
    'Redigera delarna',
    '<section class="filemenu"><select id="part4" aria-label="Välj del">' +
      ls.map((v, i) => '<option value="' + i + '">' + e(v.name) + ' · ' + (i + 1) + '</option>').join('') +
      '</select><canvas id="comboCanvas4" width="700" height="460"></canvas><div class="row">' +
      ['x', 'y', 'a']
        .map(
          (k, i) =>
            '<label>' +
            ['X (' + measureUnit + ')', 'Y (' + measureUnit + ')', 'Vinkel'][i] +
            '<input type="text" inputmode="decimal" id="part4' +
            k +
            '"></label>'
        )
        .join('') +
      '</div><p>Dra den valda delen i bilden eller ändra dess position. Originalen följer med i projektfilen.</p><div class="row">' +
      button('close', '', 'Avbryt') +
      '<button class="primary" id="applyCombo4">Spara delar</button></div></section>'
  );
  const c = $('#comboCanvas4'),
    a = c.getContext('2d'),
    selPart = () => ls[+$('#part4').value],
    z = Math.min(520 / b.w, 340 / b.h);
  let piece, bb;
  function preview() {
    const item = selPart();
    for (const key of ['x', 'y', 'a'])
      $('#part4' + key).value = key === 'a' ? decimal4(item[key]) : unitValue4(item[key]);
    a.clearRect(0, 0, c.width, c.height);
    bb = bounds(ls);
    if (bb.w > 1200 || bb.h > 1200) {
      $('#applyCombo4').disabled = true;
      return;
    }
    piece = flat
      ? ls.flatMap(points)
      : compoundImage(ls, bb, Math.min(6, 1150 / Math.max(bb.w, bb.h)), b.op, b.fill);
    $('#applyCombo4').disabled = !piece;
    const mx = (x) => 350 + (x - b.x) * z,
      my = (y) => 230 + (y - b.y) * z;
    if (flat) {
      for (const p of piece) stone(a, mx(p.x), my(p.y), (p.d * z) / 2, p.color);
    } else if (piece) {
      const { shape, url } = piece;
      const m = cell4.get(url);
      if (!m) {
        const img = new Image();
        img.onload = () => {
          if (piece?.url === url) {
            cell4.clear();
            cell4.set(url, img);
            preview();
          }
        };
        img.src = url;
      } else {
        a.drawImage(m, mx(shape.x - shape.w / 2), my(shape.y - shape.h / 2), shape.w * z, shape.h * z);
        a.globalCompositeOperation = 'source-in';
        a.fillStyle = '#eeeaff';
        a.fillRect(0, 0, c.width, c.height);
        a.globalCompositeOperation = 'source-over';
      }
    }
    const r = bounds([item]);
    a.strokeStyle = '#b798ff';
    a.lineWidth = 3;
    a.strokeRect(mx(r.x - r.w / 2), my(r.y - r.h / 2), r.w * z, r.h * z);
  }
  const cell4 = new Map();
  $('#part4').onchange = preview;
  preview();
  for (const key of ['x', 'y', 'a'])
    $('#part4' + key).onchange = (ev) => {
      let v = inMM4(ev.target.value) / (key === 'a' ? scaleUnit4() : 1);
      if (Number.isFinite(v)) selPart()[key] = clamp(v, -1200, 1200);
      preview();
    };
  let start;
  c.onpointerdown = (ev) => {
    start = [ev.clientX, ev.clientY, selPart().x, selPart().y];
    c.setPointerCapture(ev.pointerId);
  };
  c.onpointermove = (ev) => {
    if (!c.hasPointerCapture(ev.pointerId) || !start) return;
    let scale = 700 / c.clientWidth / z;
    selPart().x = start[2] + (ev.clientX - start[0]) * scale;
    selPart().y = start[3] + (ev.clientY - start[1]) * scale;
    preview();
  };
  $('#applyCombo4').onclick = async () => {
    if (!piece) return;
    let fresh;
    if (flat)
      fresh = {
        ...bb,
        pts: piece.map((p) => [(p.x - bb.x) / bb.w, (p.y - bb.y) / bb.h, p.color, p.ss, p.exact ? p.d : null]),
      };
    else {
      fresh = piece.shape;
      maskImages[fresh.image] = await decode(piece.url);
      assetMap[fresh.image] = piece.url;
    }
    const sx = o.w / b.w,
      sy = o.h / b.h,
      [x, y] = world(o, (fresh.x - b.x) * sx, (fresh.y - b.y) * sy);
    const next = {
      ...o,
      image: fresh.image,
      pts: fresh.pts,
      x,
      y,
      w: fresh.w * sx,
      h: fresh.h * sy,
      sources: { ...b, items: ls, x: fresh.x, y: fresh.y, w: fresh.w, h: fresh.h },
    };
    if (!geometry(next).length) return toast('Ändra placeringen så att stenar får plats.');
    if (await approveChanges4([o], [next], 'Uppdatera kombination')) {
      $dialog.close();
      change(() => Object.assign(o, next));
    }
  };
}

function changedStep20(ps, w, h) {
  return (ps.stepX && Math.abs(w - ps.stepX) > 0.0001) || (ps.stepY && Math.abs(h - ps.stepY) > 0.0001);
}
function repeatGuide20(objects) {
  const lines = [],
    linked = new Set();
  for (const o of objects) {
    const ps = geometry(o);
    if (o.tiles4 && linked.has(o.tiles4)) continue;
    if (o.tiles4) linked.add(o.tiles4);
    const flat = o.type === 'stroke' && o.tileStep20,
      saved = (flat || o.tiles4) && o.tileStep20,
      x = saved ? saved.x * (flat ? o.w / saved.w : 1) : ps.stepX,
      y = saved ? saved.y * (flat ? o.h / saved.h : 1) : ps.stepY;
    if (!Number.isFinite(x + y) || !(x || y)) continue;
    let custom = saved?.custom || changedStep20(ps, x, y) || o.stoneEdits20?.length || o.moves || o.edits?.length;
    if (o.tiles4) {
      for (const t of objects) {
        if (t.tiles4 !== o.tiles4) continue;
        const [u, v] = local(o, t.x, t.y);
        if (
          t.a !== o.a ||
          !!t.flip !== !!o.flip ||
          Math.abs(u - Math.round(u / x) * x) > 0.01 ||
          (y && Math.abs(v - Math.round(v / y) * y) > 0.01)
        )
          custom = true;
      }
    }
    const step = (x ? 'X ' + decimal4(x) + ' mm' : '') + (y ? ' · Y ' + decimal4(y) + ' mm' : '');
    lines.push(
      o.name +
        ' · Steg ' +
        step +
        ' · ' +
        decimal4(o.a) +
        '°' +
        (o.flip ? ' · speglad' : '') +
        (custom ? ' · Egen ändring, kontrollera skarvarna mot kartan.' : '')
    );
  }
  return lines;
}
function repeatPreview4(o) {
  if (!o || o.locked || !geometry(o).length) return toast('Välj ett färdigt motiv först.');
  const ps = geometry(o),
    b = extent4(ps),
    pitch = sizes[o.ss] + o.gap;
  if (ps.pending20) return toast(pendingNotice20(ps));
  const fieldW = ps.stepX || b.w + pitch,
    fieldH = ps.stepY || b.h + pitch;
  const repeat =
    (o.type === 'shape' && o.shape === 'rect' && ['solid', 'hex', 'fade', 'scatter'].includes(o.fill)) ||
    (o.type === 'motif' && lib[o.key]?.period) ||
    (o.type === 'shape' && lib[o.fill]);

  dialog(
    'Granska upprepning',
    '<div class="filemenu"><canvas id="repeatCanvas4" width="720" height="460"></canvas><div class="row"><button id="modeRepeat4" aria-pressed="true" class="active">Upprepa mall</button><button id="modeSpan4" ' +
      (!repeat ? 'disabled' : '') +
      '>Sammanhängande yta</button></div><div class="row">' +
      field('rx4', 'Steg X', fieldW, 1, Math.max(1200, fieldW)) +
      field('ry4', 'Steg Y', fieldH, 1, Math.max(1200, fieldH)) +
      '</div><label class="row"><input type="checkbox" id="showCross4" checked> Visa skarvar</label><small id="spanLabel4"></small><div class="hintReps4"><button id="toArt4" class="primary">Lägg till 3 × 3 som eget lager</button><button class="outline" id="linkRepeat4">Upprepa originalet med länkade kopior</button><small id="linkHelp4">Dubbelklicka i gruppen för att ändra en del. Alla länkar följer med.</small></div></div>'
  );
  let useTile = true,
    copy;
  const paint = () => {
    const canvas = $('#repeatCanvas4'),
      a = canvas.getContext('2d');
    const w = readMM4($('[data-k=rx4]')),
      h = readMM4($('[data-k=ry4]'));
    const status = $('#spanLabel4');
    const apply = $('#toArt4'),
      link = $('#linkRepeat4');
    link.disabled = true;
    link.hidden = !useTile || !!o.group || !!o.tiles4 || !!o.link4 || !!o.attach;
    $('#linkHelp4').hidden = link.hidden;
    const stop = (m) => {
      status.textContent = m;
      apply.disabled = true;
      copy = null;
    };
    a.clearRect(0, 0, 720, 460);
    if (!w || !h || (useTile ? ps.length * 9 > 150000 : (w * h) / (pitch * pitch) > 50000))
      return stop('Välj en mindre provyta. Öppna Produktion för stora arbeten.');
    const z = Math.min(680 / (3 * w), 425 / (3 * h));
    let dots = [];
    if (useTile) dots = canvasGeometry20.repeatTile(ps, w, h);
    else {
      const fill = o.type === 'motif' ? o.key : o.fill;
      dots = maskDots(
        {
          ...o,
          id: 'repeat-sample',
          w: w * 3,
          h: h * 3,
          d: sizes[o.ss],
          pitch,
          type: 'shape',
          shape: 'rect',
          fill,
        },
        lib
      );
    }
    if (!dots.length) return stop(dots.problem4 || 'Ingen rapport ryms. Öka ytan.');
    if (dots.length > 150000) return stop('Välj en mindre yta för att kontrollera hela motivet.');
    const diameters = {},
      holes = dots.map(([x, y, c, size, dia]) => {
        const ss = size || o.ss;
        return { x, y, ss, color: stoneColor(o, c), d: dia || (diameters[ss] ??= hole20(ss).d) };
      });
    a.save();
    a.translate(360, 230);
    for (const p of holes) stone(a, p.x * z, p.y * z, z * p.d * 0.48, p.color, true);
    if ($('#showCross4').checked) {
      a.strokeStyle = '#c9b9ff';
      a.lineWidth = 1.5;
      a.setLineDash([6, 5]);
      a.strokeRect((-w * z) / 2, (-h * z) / 2, w * z, h * z);
      for (const v of [-1.5, -0.5, 0.5])
        for (const u of [-1.5, -0.5, 0.5]) a.strokeRect(v * w * z, u * h * z, w * z, h * z);
    }
    a.restore();
    try {
      if (cutClearance4(holes).conflicts)
        return stop('Stenar sitter för nära i upprepningen. Öka avståndet eller välj sammanhängande yta.');
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      return stop('För många hål på samma plats. Öka måtten.');
    }
    const size = cutBounds4(holes),
      W = size.w,
      H = size.h;
    if (W > 1200 || H > 1200) return stop('Förhandsvisning · Gör ytan mindre för att lägga in hela mönstret.');
    const custom = !!(useTile && (changedStep20(ps, w, h) || o.stoneEdits20?.length || o.moves || o.edits?.length));
    apply.disabled = false;
    link.disabled = false;
    link.onclick = () => tileGroup4(o, w, h, custom);
    if (!link.hidden) {
      const others = visible()
        .filter((t) => t !== o)
        .flatMap(points);
      if (others.length) {
        const existing = stoneBins4(others);
        link.disabled = holes.some((p) => existing.clearance(...world(o, p.x, p.y), p.d, 0.508) > 1e-8);
      }
    }
    $('#linkHelp4').textContent = link.disabled
      ? 'Kopiorna och befintliga lager får för små mellanrum på arbetsytan.'
      : 'Dubbelklicka i gruppen för att ändra en del. Alla länkar följer med.';
    status.textContent =
      (useTile
        ? 'Samma mall flyttas ' +
          unitValue4(w) +
          ' × ' +
          unitValue4(h) +
          ' ' +
          measureUnit +
          '.' +
          (ps.stepX && !ps.stepY ? ' Endast X har en rapport. Y är ett eget radavstånd.' : '') +
          (custom ? ' Egen ändring kan bryta mönstret vid skarvarna.' : '')
        : 'En gemensam fyllning. Toningen och radföljden fortsätter över skarvarna.') +
      ' ' +
      dots.length +
      ' stenar · inga krockar. Kontrollera rytmen vid linjerna.';
    copy = base('stroke', o.name + ' · 3 × 3', {
      ss: o.ss,
      color: o.color,
      gap: o.gap,
      exact4: true,
      w: W,
      h: H,
      tileStep20: useTile ? { x: w, y: h, w: W, h: H, custom } : undefined,
      pts: holes.map((p, i) => [
        (p.x - size.x - W / 2) / W,
        (p.y - size.y - H / 2) / H,
        p.color,
        p.ss,
        dots[i][4] || null,
      ]),
    });
  };
  for (const i of $$('dialog input')) i.oninput = paint;
  for (const [i, t] of [$('#modeRepeat4'), $('#modeSpan4')].entries())
    t.onclick = () => {
      useTile = i === 0;
      for (const [index, b] of [$('#modeRepeat4'), $('#modeSpan4')].entries()) {
        b.classList.toggle('active', index === i);
        b.setAttribute('aria-pressed', String(index === i));
      }
      paint();
    };
  $('#toArt4').onclick = () => {
    if (copy) insert(copy);
  };
  paint();
}
document.addEventListener('pointerdown', (ev) => {
  const heading = ev.target.closest('#drawer>.heading,#right>.heading:first-child');
  if (!heading || innerWidth > 745 || ev.target.closest('button')) return;
  if (getComputedStyle(heading.parentElement).position !== 'absolute') return;
  const height = heading.parentNode.clientHeight,
    initial = ev.clientY;
  heading.setPointerCapture(ev.pointerId);
  heading.onpointermove = (t) => {
    if (heading.hasPointerCapture(t.pointerId))
      $('#app').style.setProperty(
        '--panel4',
        clamp(height + initial - t.clientY, 148, Math.max(164, innerHeight - 350)) + 'px'
      );
  };
});
document.addEventListener('dblclick', (ev) => {
  if (ev.target.closest('#drawer>.heading,#right>.heading:first-child') && innerWidth <= 745)
    $('#app').style.removeProperty('--panel4');
});

function starter4() {
  const c = wearCalc(doc),
    [zone, x, y, w, h] = wearZone(doc);
  if (panel || !visible().length || small()) return '';
  const W = Math.max(w * 2.35, 230, h * 2.7),
    H = Math.max(h * 1.65, W * 0.55);
  const crop = [x - W / 2, y - H / 2, W, H].join(' ');
  return (
    '<div class="block previewPanel4"><div class="row"><b>' +
    e(zone) +
    '</b><small>' +
    e(doc.garmentSize || 'M') +
    '</small></div><button data-act="view:garment" title="Visa designen på plagget" aria-label="Visa designen på plagget" class="garmentPeek4"><svg viewBox="' +
    crop +
    '" width="100%" aria-hidden="true">' +
    c.art() +
    '</svg><canvas id="preview4" width="510" height="' +
    Math.max(1, Math.round((510 * H) / W)) +
    '" data-box="' +
    crop +
    '"></canvas><span>' +
    I('Shirt') +
    'Visa på plagg</span></button></div>'
  );
}
function preview4() {
  const c = $('#preview4');
  if (!c) return;
  const g = c.getContext('2d'),
    [x, y, w] = c.dataset.box.split(' ').map(Number),
    z = c.width / w;
  for (const p of all()) stone(g, (doc.dx + p.x - x) * z, (doc.dy + p.y - y) * z, p.d * z * 0.47, p.color);
}
function heartDemo4() {
  if (typeof seamDraft4 !== 'function') return;
  const d = { ...sample(), ...wearModel('jeans'), name: 'Heartline', objects: [], guide: false, w: 110, h: 90 };
  startProject4(d);
  wearOrigin(doc);
  Object.assign(brush, {
    kind: 'seam',
    ss: 'SS6',
    gap: 1.2,
    axis4: 0,
    edge4: 6,
    curve4: 18,
    rows4: 2,
    side4: 1,
    nit4: 5,
    heart4: true,
    avoid: true,
    color: palette[0],
    sym: false,
  });
  mode = 'garment';
  focusPocket = true;
  seam4 = {
    pts: [
      [-47, -20],
      [0, -5],
      [47, -20],
    ],
    guards: [],
  };
  const s = seamDraft4();
  if (!s) return;
  const o = s.o;
  o.pts = s.ps.map(([x, y]) => [x / o.w, y / o.h]);
  o.zone = 'pL';
  doc.objects.push(o);
  sel = [o.id];
  save();
  seamEdit4(o);
  requestAnimationFrame(() => {
    measure();
    const z = Math.min((vp.W - 95) / 130, (vp.H - 82) / 118);
    view.zoom = clamp(z / vp.z, 0.8, 4.2);
    measure();
    view.x = vp.W / 2 - vp.x;
    view.y = vp.H / 2 - vp.y - 5 * vp.z;
    paint();
  });
}

function changePreview4(before, after, c, highlight) {
  const g = c.getContext('2d'),
    b = bounds([...before, ...after]),
    z = Math.min(340 / b.w, 210 / b.h);
  c.width = 380;
  c.height = 244;
  const key = (p) => [p.x.toFixed(3), p.y.toFixed(3), p.ss, p.color, p.d].join(',');
  const other = new Map();
  for (const o of after)
    for (const p of points(o)) {
      const k = key(p);
      other.set(k, (other.get(k) || 0) + 1);
    }
  for (const o of before)
    for (const p of points(o)) {
      const k = key(p),
        n = other.get(k) || 0;
      if (n) other.set(k, n - 1);
      g.fillStyle = n ? '#abb1ca' : highlight;
      g.beginPath();
      g.arc(190 + z * (p.x - b.x), 122 + z * (p.y - b.y), Math.max(n ? 0.8 : 1.55, z * p.d * 0.45), 0, 2 * Math.PI);
      g.fill();
    }
}
function tileGroup4(o, w, h, custom) {
  if (!doc.objects.includes(o) || o.locked || o.group || o.attach || o.link4 || o.tiles4) return;
  const id = uid(),
    groupId = uid();
  $dialog.close();
  change(() => {
    o.tiles4 = id;
    o.tileStep20 = { x: w, y: h, custom };
    o.group = groupId;
    sel = [o.id];
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++)
        if (i || j) {
          const [x, y] = world(o, i * w, j * h),
            t = { ...structuredClone(o), x, y, id: uid() };
          doc.objects.push(t);
          sel.push(t.id);
        }
    tool = 'select';
    panel = '';
  });
  fitAll();
  paint();
}
function syncTiles4() {
  const groups = new Map();
  for (const t of doc.objects)
    if (t.tiles4) {
      if (!groups.has(t.tiles4)) groups.set(t.tiles4, []);
      groups.get(t.tiles4).push(t);
    }
  const detail = (t) => {
    const { id, group, tiles4, x, y, zone, hidden, locked, link4, attach, a, flip, ...data } = t;
    return data;
  };
  for (const [id, items] of groups) {
    if (items.length === 1) {
      delete items[0].tiles4;
      continue;
    }
    const indices = linkMemory4.get(id);
    if (indices) {
      const edited = items.filter((t) => indices.has(t.id) && indices.get(t.id) !== JSON.stringify(detail(t)));
      if (edited.length) {
        const src = edited[0],
          value = JSON.stringify(detail(src));
        for (const t of items) {
          if (t === src || JSON.stringify(detail(t)) === value) continue;
          if (t.locked || edited.includes(t)) {
            delete t.tiles4;
            continue;
          }
          for (const k of Object.keys(detail(t))) delete t[k];
          Object.assign(t, structuredClone(detail(src)));
        }
      }
    }
    linkMemory4.set(id, new Map(items.map((t) => [t.id, JSON.stringify(detail(t))])));
  }
}
