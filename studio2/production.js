// Render the same plan that is later checked against the serialized circles.
const prod4 = (() => {
  const E = cutEngine4;
  const { n, profile, gap, preset, stockOf, inventory, defaults, customHole, prepare, createPage, checkPage, checkAll } =
    createStudioPlanner(() => measurements20, () => machineToken20);
  const nextTick = () => new Promise((r) => setTimeout(r, 8));
  let active = null;
  window.prodStock4 = () => inventory(doc.prod4);

  const side = () => (doc.side === 'front' ? 'Framsida' : 'Baksida');
  const tag = (label, value) => '<div class="p4row"><span>' + label + '</span><b>' + value + '</b></div>';
  const action = (key, text, icon = '', cls = '', attr = '') =>
    '<button type="button" class="' +
    cls +
    '" data-prod="' +
    key +
    '" ' +
    attr +
    '>' +
    I(icon) +
    e(text) +
    '</button>';
  const switcher = (key, text, on) => action(key, text, '', on ? 'active' : '', 'aria-pressed="' + on + '"');
  const input = (key, label, v, attrs) =>
    '<label>' + e(label) + '<input data-prod-key="' + key + '" value="' + e(v) + '" ' + attrs + '></label>';
  function issue(msg, icon = 'CircleAlert') {
    return '<div class="p4alert">' + I(icon) + '<span>' + e(msg) + '</span></div>';
  }
  function choice(key, label, v, values) {
    return (
      '<label>' +
      e(label) +
      '<select data-prod-key="' +
      key +
      '">' +
      values
        .map(
          ([k, t]) =>
            '<option value="' + e(k) + '" ' + (String(k) === String(v) ? 'selected' : '') + '>' + e(t) + '</option>'
        )
        .join('') +
      '</select></label>'
    );
  }
  function money(x) {
    return x.toLocaleString('sv-SE', { style: 'currency', currency: 'SEK' });
  }
  function pendingUI(o) {
    if (!o) return '';
    const ps = geometry(o),
      pending = new Set(ps.unresolved20),
      indices = ps.flatMap((p, i) => (pending.has(p.anchor20) ? [i + 1] : []));
    const text = indices.length
      ? 'Sten ' + indices.slice(0, 10).join(', ') + (indices.length > 10 ? ' …' : '')
      : 'Ändringen saknar en ursprunglig sten.';
    return (
      '<p>' +
      e(o.name) +
      ' · ' +
      text +
      '</p>' +
      (o.locked
        ? '<p>Lås upp lagret för att justera stenarna.</p>'
        : '<div class="p4actions">' +
          action('editPending', indices.length ? 'Justera sten' : 'Granska lagret', 'Gem', 'outline') +
          action('resetPending', 'Återställ bara berörda ändringar (' + pending.size + ')', 'Undo2', 'outline') +
          '</div>')
    );
  }
  function placement(s, objects, zones) {
    const model = wearId(doc),
      fallback = zoneKey4(doc),
      byId = new Map(objects.map((o) => [o.id, Object.hasOwn(zones, o.zone) ? o.zone : fallback])),
      grouped = new Map();
    for (const p of s.pts) {
      const key = byId.get(p.id);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(p);
    }
    const measured = [];
    for (const [key, holes] of grouped) {
      const custom = doc.measure4?.[model + '-' + doc.side + '-' + key],
        margin = doc.photo ? zoneMargin4(doc) : custom?.margin || 0,
        area = canvasGeometry20.zonePlacement(holes, zones[key], doc.dx, doc.dy, margin);
      area.key = key;
      area.measured = !!custom || !!doc.photo;
      const shape = key === 'free' && wearSilhouette(doc);
      if (shape) {
        area.silhouette = true;
        area.measured = wardrobe.measured(doc.measure4?.[wearMeasurePath(doc)]);
        const outside = holes.filter((p) =>
          !wearContains(shape, p.x + doc.dx, p.y + doc.dy, p.d / 2 + margin));
        area.misses = outside.length;
        if (area.misses) {
          const ids = new Set(outside.map(p => p.id));
          s.budgetIssue = objects.find(o => o.budget5 && !o.locked && ids.has(o.id));
        }
      }
      if (model === 'blank') area.misses = 0;
      measured.push(area);
    }
    s.zones = measured;
    s.reference = measured.find((z) => z.key === fallback) || measured[0];
    s.repeats = repeatGuide20(objects);
    // Photo polygons already have a stricter, non-overridable preflight.
    if (!doc.photo && measured.some((z) => (z.measured || z.silhouette) && z.misses)) {
      s.zoneKey = JSON.stringify([onlySelection, doc.side, measured, s.cfg.holes]);
      if (s.zoneKey !== active.acceptedZone)
        s.errors.push({ msg: 'Flytta motivet eller godkänn överhänget för den här exporten.' });
    }
  }
  function zoneText(z) {
    const edges = { left: 'vänster', right: 'höger', top: 'upptill', bottom: 'nedtill' };
    const excess = Object.entries(z.overflow)
      .filter(([, v]) => v > 1e-7)
      .map(([k, v]) => edges[k] + ' ' + n(v, 3) + ' mm')
      .join(', ');
    return (
      z.name +
      (z.silhouette && z.measured ? ' · egna mått, uppskattad kontur' : z.measured ? ' · uppmätt' : ' · uppskattad') +
      ' · ' +
      n(z.w, 3) +
      ' × ' +
      n(z.h, 3) +
      ' mm · sömsmån ' +
      n(z.margin, 3) +
      ' mm. Hålens övre vänstra hörn X/Y ' +
      n(z.left, 3) +
      ' / ' +
      n(z.top, 3) +
      ' mm.' +
      (z.misses ? (z.silhouette ? ' Utanför tygets kontur · ' : ' Utanför säker zon eller i sömsmån · ') +
        z.misses + ' hål.' + (excess ? ' Överhäng ' + excess + '.' : '') : '')
    );
  }
  function placementUI(s) {
    const details =
      wearId(doc) === 'blank'
        ? ''
        : s.zones.map((z) => (z.misses ? issue(zoneText(z)) : '<p>' + e(zoneText(z)) + '</p>')).join('');
    return (
      details +
      (s.budgetIssue ? action('fitBudget', 'Anpassa toningen automatiskt', 'Grid3X3', 'outline full') : '') +
      (s.zoneKey
        ? action(
            'acceptZone',
            s.zoneKey === active.acceptedZone ? 'Överhäng godkänt · ångra' : 'Godkänn avsiktligt överhäng',
            'Check',
            'outline full'
          )
        : '') +
      s.repeats.map((line) => '<p>' + e(line) + '</p>').join('')
    );
  }
  function overview(s) {
    const c = s.cfg,
      mapped = s.rows.some((r) => r.color !== r.mapped),
      miss = s.stock.reduce((sum, r) => sum + Math.max(0, r.count - (r.available ?? r.count)), 0);
    const actions = s.errors
      .slice(0, 4)
      .map((a, i) =>
        a.pair || a.tab ? action('problem:' + i, a.msg, 'CircleAlert', 'p4alert full') : issue(a.msg)
      )
      .join('');
    const min = s.fixed.minGap,
      free = s.free;
    return (
      actions +
      pendingUI(s.pending) +
      placementUI(s) +
      (s.errors.length ? action('refresh', 'Kontrollera underlaget igen', 'RefreshCw', 'outline') : '') +
      '<div class="p4pair">' +
      choice('height', 'Skäryta (mm)', c.height, [
        [290, '290 × 290'],
        [590, '290 × 590'],
      ]) +
      choice(
        'pad',
        'Marginal runtom',
        c.pad,
        [3, 5, 8, 10].map((v) => [v, v + ' mm'])
      ) +
      '</div>' +
      '<h3>Placering på mattan</h3><div class="p4pick">' +
      switcher('fixed', 'Fast · ' + s.fixed.sheets.length + ' ark', !s.packed) +
      (free
        ? switcher('pack', 'Packa · ' + free.length + ' ark', s.packed)
        : action('pack', 'Packa', '', '', 'disabled')) +
      '</div>' +
      '<p>' +
      (s.packed
        ? 'Varje grupp flyttas hel. Avstånden inom gruppen bevaras. Dela upp tejpen och följ placeringskartan.'
        : free
          ? 'Behåller placeringen på plagget. Välj Packa för att flytta hela grupper på mattan.'
          : 'Vill du packa friare? Skapa minst två separata grupper som ryms var för sig. Lösa objekt i samma zon hålls ihop.') +
      '</p>' +
      (free ? '<p>' + s.groups.map((g) => e(g.label)).join(' &nbsp;·&nbsp; ') + '</p>' : '') +
      (s.lockedSplit
        ? issue('En låst grupp går över flera ark. Följ kartan för att behålla avstånden.')
        : s.reuse
          ? '<p>Grupp med identiska hål och material finns i flera exemplar. Samma schablon kan användas flera gånger.</p>'
          : '') +
      '<h3>Kontroll före skärning</h3><div class="p4check">' +
      tag('Underlag', s.errors.some((err) => !err.pair) ? 'Granska' : n(s.pts.length) + ' hål') +
      tag('Minsta mellanrum', Number.isFinite(min) ? n(min, 3) + ' mm' : '–') +
      tag('Profil · Magic Flock', s.approved ? 'Provskuren' : 'Prov behövs') +
      tag(
        'Material',
        s.stock.length + (s.stock.length === 1 ? ' variant' : ' varianter') + (mapped ? ' · färgbyte' : '')
      ) +
      tag(
        'Lager',
        miss ? n(miss) + ' saknas' : s.stock.some((r) => r.available == null) ? 'Ej angivet' : 'Räcker'
      ) +
      tag('Skarvar', s.files ? 'Kontrollerade' : s.pages.length > 1 ? 'Kontrolleras med SVG' : 'Inga') +
      '</div>' +
      '<p>Minst ' +
      n(gap, 3) +
      ' mm mellan hålens kanter. Inställningar för hål och färger finns under Profil och Material.</p>'
    );
  }
  function profileImpact(holes) {
    // Compare the visible arrangement on the canvas, before splitting into sheets.
    const raw = visible().flatMap(points);
    const next = raw.map(p => p.exact ? p : { ...p, d: hole20(p.ss, { holes }).d });
    const box = cutBounds4(next);
    const conflicts = cutClearance4(next, gap).conflicts;
    return n(box.w, 2) + ' × ' + n(box.h, 2) + ' mm · ' +
      (conflicts ? n(conflicts) + ' krockpar. Kontrollera avstånden.' : 'Inga krockar.');
  }
  function profileUI(s) {
    return (
      '<h3>Magic Flock · ' +
      e(profile.cutter) +
      '</h3><p>Godkända mått i din aktiva profil används när de finns. Egna mått följer projektet och har företräde. Stendiametern är ungefärlig.</p>' +
      '<div class="p4pick">' +
      switcher('default', measurements20.size ? 'Aktiv profil' : 'Standard', !active.custom) +
      switcher('custom', 'Mina mått', active.custom) +
      '</div><p id="p4Impact" role="status">Synliga lager · ' + profileImpact(active.cfg.holes) +
      '</p>' + (active.custom ? '<p>Med standard eller aktiv profil · ' + profileImpact({}) + '</p>' : '') +
      s.holes
        .map(
          (h) =>
            '<div class="p4material"><h3>' +
            h.ss +
            ' &nbsp; <small>Sten ca ' +
            n(h.vis) +
            ' mm</small></h3>' +
            input(
              'diam:' + h.ss,
              'Håldiameter i mm',
              h.d,
              'type="number" step=".01" min="' +
                // The browser uses min as the step base. Keep it on the 0.01 mm grid.
                (h.vis + 0.01).toFixed(2) +
                '" max="' +
                (h.vis + 2).toFixed(2) +
                '" ' +
                (active.custom ? '' : 'disabled')
            ) +
            '<p>Provbit från vänster till höger · ' +
            h.p.calibrationValuesMm.map((v) => n(v)).join(' / ') +
            ' mm. Tre hål per kolumn. Hämta separat och mät innan du godkänner.</p>' +
            action('trial:' + h.ss, 'Hämta provbit i SVG · ' + h.ss, 'Download', 'outline') +
            (h.ss === 'SS12' ? issue('Preliminärt hålmått för SS12.') : '') +
            (h.exact.size
              ? '<p>Importerade hål behåller sina mått (' +
                [...h.exact].map((v) => n(v, 4)).join(', ') +
                ' mm). Kalibreringen måste matcha dessa.</p>'
              : '') +
            (active.custom
              ? '<label class="p4box"><input type="checkbox" data-prod-key="ok:' +
                h.ss +
                '" ' +
                (h.ok ? 'checked' : '') +
                '>Jag har provskurit och godkänt ' +
                n(h.d) +
                ' mm för ' +
                h.ss +
                '</label>'
              : '') +
            '</div>'
        )
        .join('') +
      '<p>Ett godkänt mått krävs för varje använd storlek. Annars märks SVG som prov. Mät även motivets storlek efter import i skärprogrammet.</p>'
    );
  }
  function materialUI(s) {
    const priced = s.stock.every((r) => r.unit !== null),
      total = s.stock.reduce((sum, r) => sum + r.unit * r.count, 0);
    return (
      '<h3>Från färg till artikel</h3><p>Prova färre nyanser per storlek. Bara materialplanen ändras. Originalets färger är kvar.</p>' +
      '<div class="p4pick">' +
      action('palette:0', 'Original') +
      action('palette:1', 'En nyans') +
      action('palette:2', 'Två nyanser') +
      '</div>' +
      '<div class="p4map">' +
      s.rows
        .map(
          (r, i) =>
            '<div><em style="background:' +
            r.color +
            '"></em><b>' +
            r.ss +
            ' · ' +
            n(r.count) +
            '</b>' +
            I('ArrowRight') +
            '<em style="background:' +
            r.mapped +
            '"></em>' +
            choice(
              'map:' + i,
              '',
              r.mapped,
              [...new Set(s.rows.filter((a) => a.ss === r.ss).flatMap((a) => [a.color, a.mapped]))].map((color) => [
                color,
                color,
              ])
            ).replace('<select ', '<select aria-label="Färg för ' + r.ss + ' ' + r.color + '" ') +
            '</div>'
        )
        .join('') +
      '</div>' +
      tag('Stenkostnad', priced && s.stock.length ? money(total) : 'Ange alla styckpriser') +
      s.stock
        .map(
          (r, i) =>
            '<div class="p4material"><h3><em style="background:' +
            r.color +
            '"></em>' +
            r.ss +
            ' · ' +
            r.color +
            '</h3>' +
            tag('Behövs', n(r.count) + ' st') +
            '<div class="p4pair">' +
            input('article:' + i, 'Artikel / SKU', r.article, 'maxlength="65" placeholder="Artikelnummer"') +
            input('finish:' + i, 'Finish', r.finish, 'maxlength="65" placeholder="T.ex. Crystal"') +
            input(
              'available:' + i,
              'Hemma (st)',
              r.available ?? '',
              'type="number" min="0" step="1" placeholder="Ej angivet"'
            ) +
            input(
              'unit:' + i,
              'Pris (kr/st)',
              r.unit ?? '',
              'type="number" min="0" step="any" placeholder="Ej angivet"'
            ) +
            '</div>' +
            tag('Saknas', r.available == null ? '–' : n(Math.max(0, r.count - r.available)) + ' st') +
            tag('Summa', r.unit == null ? '–' : money(r.count * r.unit)) +
            '</div>'
        )
        .join('') +
      '<p>Varje rad har eget lager och pris. Om flera färger använder samma artikel, koppla dem till samma nyans ovan.</p>'
    );
  }
  function renderDialog(reset = false, keepFields = false) {
    const a = active,
      s = a.state,
      { pages } = s,
      c = s.cfg,
      page = pages[index];
    const last = $dialog.querySelector('.p4content')?.scrollTop || 0;
    const pageTitle = page
      ? 'Ark ' + (index + 1) + ' av ' + pages.length + ' · ' + n(page.stones.length) + ' hål'
      : 'Ingen arkplan';
    const stageTitle = a.showMap ? 'Placering på plagget' : pageTitle;
    const status = s.errors.length || !pages.length ? 'Stopp' :
      !s.approved ? 'Provfil' : s.files ? 'Klar för export' : 'Kontrollera SVG';
    let ui =
      '<div class="p4body"><div class="p4left">' +
      '<div class="p4pick">' +
      switcher('sheet', 'Ark', !a.showMap) +
      switcher('map', 'Placering', a.showMap) +
      '</div>' +
      '<div class="p4frame">' +
      (page ? '<canvas id="p4canvas" aria-label="' + e(stageTitle) + '"></canvas>' : '<p>Inga hål att visa</p>') +
      '</div>' +
      '<div class="p4pager">' +
      (pages.length > 1 && !a.showMap
        ? action('prev', '', 'ChevronLeft', 'outline', 'aria-label="Föregående ark" ' + (index ? '' : 'disabled'))
        : '') +
      '<b>' +
      stageTitle +
      '</b>' +
      (pages.length > 1 && !a.showMap
        ? action(
            'next',
            '',
            'ChevronRight',
            'outline',
            'aria-label="Nästa ark" ' + (index < pages.length - 1 ? '' : 'disabled')
          )
        : '') +
      '</div>' +
      (page
        ? '<p>' +
          (a.showMap
            ? s.packed
              ? 'Grupperna visas på ursprungsplats.'
              : 'Siffrorna visar arkens plats i motivet.'
            : n(page.w) + ' × ' + n(page.h) + ' mm hålyta · ' + c.pad + ' mm marginal i SVG') +
          '</p>'
        : '') +
      '<div class="p4actions">' +
      action('guide', 'Placeringsguide', 'FileText', 'outline', page && !s.errors.length ? '' : 'disabled') +
      action(
        'png',
        'PNG · ' + (onlySelection ? 'markering' : side().toLowerCase()),
        'Image',
        'outline',
        s.pts.length && !s.errors.some((r) => !r.pair) ? '' : 'disabled'
      ) +
      '</div></div>' +
      '<div class="p4right"><div class="p4scope"><b>' +
      side() +
      '</b><div class="p4pick">' +
      switcher('side', 'Hela sidan', !onlySelection) +
      (sel.length ? switcher('selection', 'Markerat', onlySelection) : '') +
      '</div></div>' +
      '<h3 class="p4summary">' +
      n(s.pts.length) +
      ' stenar' +
      (s.box ? ' · ' + n(s.box.w) + ' × ' + n(s.box.h) + ' mm' : '') +
      '</h3>' +
      '<div class="p4tabs">' +
      ['Översikt', 'Profil', 'Material']
        .map((t, i) =>
          switcher('tab:' + ['overview', 'profile', 'stock'][i], t, a.tab === ['overview', 'profile', 'stock'][i])
        )
        .join('') +
      '</div>' +
      '<div class="p4content">' +
      (a.tab === 'profile' ? profileUI(s) : a.tab === 'stock' ? materialUI(s) : overview(s)) +
      '</div>' +
      '<div class="p4bottom"><div role="status" aria-live="polite"><strong>Produktionskontroll · ' +
      status + '</strong><p id="p4notice">' +
      (s.files
        ? (s.approved ? 'SVG med godkända mått' : 'Provfil · kontrollera passning fysiskt') +
          ' · ' +
          n(s.pts.length) +
          ' hål återlästa'
        : s.errors.length
          ? 'Export stoppad. Se Översikt.'
          : 'Simulerad arkplan · ' + (s.approved ? 'mått godkända av dig' : 'provskärning krävs')) +
      '</p></div>' +
      (s.files
        ? '<div class="p4actions">' +
          action('zip', 'Alla ark · ZIP', 'Download', 'outline') +
          action('one', (s.approved ? 'SVG' : 'Prov-SVG') + ' · ark ' + (index + 1), 'Download', 'primary') +
          '</div>' + action('combine', 'Kombinera med HTV', 'Layers', 'outline full')
        : action(
            'verify',
            'Skapa och kontrollera SVG',
            'BadgeCheck',
            'primary full',
            s.errors.length ? 'disabled' : ''
          )) +
      '</div>' +
      '</div></div>';
    if (keepFields) {
      // Commit diameter without removing the next field, preserving the user's click or Tab.
      const copy = document.createElement('template');
      copy.innerHTML = ui;
      for (const selector of ['.p4left', '.p4summary', '.p4bottom']) {
        $dialog.querySelector(selector).replaceWith(copy.content.querySelector(selector));
      }
      for (const box of copy.content.querySelectorAll('.p4box input')) {
        const input = $dialog.querySelector('[data-prod-key="' + box.dataset.prodKey + '"]');
        if (!input) continue;
        input.checked = box.checked;
        input.nextSibling.textContent = box.nextSibling.textContent;
      }
    } else dialog('Produktion', ui, 'prod4');
    $dialog.querySelector('.p4content').scrollTop = reset ? 0 : last;
    if (page) preview(s, page, a.showMap);
  }
  function preview(s, page, map) {
    const c = $('#p4canvas'),
      a = c.getContext('2d');
    let pad = s.cfg.pad,
      w = map ? s.box.w + 18 : 290,
      h = map ? s.box.h + 18 : s.cfg.height;
    let z = Math.min(1300 / w, 1400 / h);
    c.width = Math.ceil(w * z);
    c.height = Math.ceil(h * z);
    a.scale(z, z);
    a.fillStyle = map ? '#192039' : 'white';
    a.fillRect(0, 0, w, h);
    if (!map) {
      a.strokeStyle = '#e2e4ef';
      a.lineWidth = 0.25;
      a.beginPath();
      for (let x = 10; x < w; x += 10) {
        a.moveTo(x, 0);
        a.lineTo(x, h);
      }
      for (let y = 10; y < h; y += 10) {
        a.moveTo(0, y);
        a.lineTo(w, y);
      }
      a.stroke();
      a.setLineDash([2, 1]);
      a.strokeStyle = '#8377b8';
      a.strokeRect(0.14, 0.14, page.w + 2 * pad - 0.28, page.h + 2 * pad - 0.28);
      a.setLineDash([]);
    }
    const ox = map ? 9 - s.box.x : pad - page.x,
      oy = map ? 9 - s.box.y : pad - page.y;
    const problem = new Set(s.errors.flatMap((r) => (r.pair || []).map((p) => p.num)));
    for (const p of map ? s.pts : page.stones) {
      const x = p.x + ox,
        y = p.y + oy;
      a.fillStyle = map ? p.color : '#1a2238';
      a.beginPath();
      a.arc(x, y, (map ? p.vis : p.d) / 2, 0, Math.PI * 2);
      a.fill();
      if (problem.has(p.num)) {
        a.strokeStyle = '#ea1d48';
        a.lineWidth = Math.max(0.6, w / 370);
        a.beginPath();
        a.arc(x, y, p.d * 0.8, 0, Math.PI * 2);
        a.stroke();
      }
    }
    if (map) {
      a.strokeStyle = '#bba9ff';
      a.lineWidth = w / 620;
      a.setLineDash([w / 115, w / 145]);
      const list = s.packed ? s.groups.map((g) => g.box) : s.pages;
      for (const [i, b] of list.entries()) {
        a.strokeRect(b.x + ox, b.y + oy, b.w, b.h);
        a.fillStyle = '#9680f0';
        a.fillRect(b.x + ox, b.y + oy, Math.max(w, h) / 21, Math.max(w, h) / 23);
        a.fillStyle = 'white';
        a.font = 'bold ' + Math.max(w, h) / 36 + 'px sans-serif';
        a.fillText(i + 1, b.x + ox + Math.max(w, h) / 120, b.y + oy + Math.max(w, h) / 32);
      }
    }
  }

  function* placementParts(s) {
    const box = s.box;
    for (const [i, page] of s.pages.entries()) {
      const units = s.packed ? [...new Set(page.stones.map((p) => p.group))] : [null];
      for (const g of units) {
        const first = g === null ? page.stones[0] : page.stones.find((p) => p.group === g),
          b = g === null ? page : s.groups[g].box,
          label = g === null ? 'Ark ' + (i + 1) : s.groups[g].label,
          x = b.x - box.x,
          y = b.y - box.y,
          sourceX = b.x + first.dx - page.x + s.cfg.pad,
          sourceY = b.y + first.dy - page.y + s.cfg.pad;
        yield {i, g, label, x, y, sourceX, sourceY, b};
      }
    }
  }

  function placementText(s, english = false) {
    const format = (value) => english ? String(Number(value.toFixed(3))) : n(value,3);
    const lines = english ? [
      'Rhinestones · ' + (doc.side === 'front' ? 'Front' : 'Back') + (onlySelection ? ' · selection' : '') + (s.approved ? '' : ' · TEST'),
      s.pages.length + ' sheet(s) · ' + s.pts.length + ' holes · ' + format(s.box.w) + ' × ' + format(s.box.h) + ' mm',
      'All dimensions in mm. X right, Y down. Keep all sheets facing the same direction.',
      'Measure from the top left of the sheet to the top left of the part, using the outer edges of the holes.',
      'Position this corner relative to the top left of the complete stone design, again using the outer edges.',
      s.packed ? 'Cut the transfer tape between groups. Place each group separately.' :
        'If sheets overlap, trim the tape between the holes as needed.',
      'Sheet | Part | Sheet X / Y | Design X / Y | Width × height',
    ] : [
      'Strass · ' + side() + (onlySelection ? ' · markering' : '') + (s.approved ? '' : ' · PROV'),
      s.pages.length + ' ark · ' + n(s.pts.length) + ' hål · ' + n(s.box.w,3) + ' × ' + n(s.box.h,3) + ' mm',
      'Alla mått i mm. X åt höger, Y nedåt. Behåll samma riktning på alla ark.',
      'Mät från SVG-arkets övre vänstra hörn till delens övre vänstra hörn, räknat från hålens ytterkanter.',
      'Placera det hörnet på angivna motivmått från hela strassmotivets övre vänstra hörn, också räknat från hålens ytterkanter.',
      s.packed ? 'Klipp isär transfertejpen mellan grupperna och placera varje grupp för sig.' :
        'Trimma vid behov tejpen mellan hålen där arkgränserna överlappar.',
      'Ark | Del | Ark X / Y | Motiv X / Y | Bredd × höjd',
    ];
    for (const {i, label, x, y, sourceX, sourceY, b} of placementParts(s))
      lines.push([i + 1, english ? label.replace(/^Ark /,'Sheet ') : label, format(sourceX) + ' / ' + format(sourceY), format(x) + ' / ' + format(y),
        format(b.w) + ' × ' + format(b.h)].join(' | '));
    if (s.zoneKey === active.acceptedZone && s.zoneKey) lines.push(english ? 'Intentional overhang approved on export.' : 'Avsiktligt överhäng godkänt vid export.');
    return lines.join('\n');
  }

  function guide(s) {
    const packed = s.packed,
      box = s.box,
      scale = Math.max(box.w, box.h) / 100;
    const digits = (v) => Number(v.toFixed(5));
    let diagram =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
      [-scale * 7, -scale * 7, box.w + 14 * scale, box.h + 14 * scale].join(' ') +
      '"><rect x="-100%" y="-100%" width="300%" height="300%" fill="#1d233a"/>';
    for (const p of s.pts)
      diagram +=
        '<circle cx="' +
        digits(p.x - box.x) +
        '" cy="' +
        digits(p.y - box.y) +
        '" r="' +
        digits(p.vis / 2) +
        '" fill="' +
        p.color +
        '"/>';
    let rows = '';
    for (const {i, g, label, x, y, sourceX, sourceY, b} of placementParts(s)) {
      const number = g === null ? i + 1 : g + 1,
        r = scale * 1.35;
      diagram +=
        '<g stroke="#c3b4ff" fill="none" stroke-width="' +
        scale * 0.15 +
        '"><rect x="' +
        x +
        '" y="' +
        y +
        '" width="' +
        b.w +
        '" height="' +
        b.h +
        '" stroke-dasharray="' +
        scale * 0.6 +
        '"/>';
      for (const [cx, cy] of [
        [x, y],
        [x + b.w, y],
        [x, y + b.h],
        [x + b.w, y + b.h],
      ])
        diagram +=
          '<path d="M' + (cx - r) + ' ' + cy + 'h' + 2 * r + ' M' + cx + ' ' + (cy - r) + 'v' + 2 * r + '"/>';
      diagram +=
        '</g><text x="' +
        (x + scale * 0.65) +
        '" y="' +
        (y - scale * 0.8) +
        '" font-size="' +
        scale * 3 +
        '" fill="white" stroke="#1d233a" stroke-width="' +
        scale +
        ' " paint-order="stroke">' +
        number +
        '</text>';
      rows +=
        '<tr><td>' +
        e(label) +
        '</td><td>' +
        (i + 1) +
        '</td><td>' +
        n(sourceX, 3) +
        ' / ' +
        n(sourceY, 3) +
        '</td><td>' +
        n(b.x - s.reference.x, 3) +
        ' / ' +
        n(b.y - s.reference.y, 3) +
        '</td><td>' +
        n(b.w, 3) +
        ' × ' +
        n(b.h, 3) +
        '</td></tr>';
    }
    diagram += '</svg>';
    return (
      '<!DOCTYPE html><html lang="sv"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Placering · ' +
      e(doc.name) +
      '</title>' +
      '<style>body{max-width:860px;margin:3vw auto;padding:0 12px;color:#1d233a;font:15px/1.5 system-ui}svg{display:block;width:100%;max-height:58vh;background:#1d233a}table{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:7px;border-bottom:1px solid #ddd}tr{break-inside:avoid}h2{font-size:18px}</style>' +
      '<h1>' +
      e(doc.name) +
      ' · ' +
      side() +
      '</h1><p>' +
      (onlySelection ? 'Markering' : 'Hela sidan') +
      ' · ' +
      n(s.pts.length) +
      ' hål · ' +
      s.pages.length +
      ' ark · ' +
      n(box.w, 3) +
      ' × ' +
      n(box.h, 3) +
      ' mm · Magic Flock</p>' +
      '<p><b>' +
      (s.files ? 'Digitalt återläst SVG' : 'Simulerad placering') +
      (s.approved ? ' · godkända provmått' : ' · provskär först') +
      '</b>. Guiden visar placering, inte skärlinjer. Bilden är inte i naturlig storlek. Uppåt i bilden är uppåt på alla ark.</p>' +
      diagram +
      '<h2>Passning · alla mått i mm</h2><p>Kryssen visar ytterhörnen på varje del räknat från hålens ytterkanter. Mät från övre vänstra hörnet, X åt höger och Y nedåt. Arkets X/Y utgår från SVG-sidans hörn med ' +
      n(s.cfg.pad) +
      ' mm marginal inkluderad. Alla delars X/Y utgår från det yttre övre vänstra hörnet på ' +
      e(s.reference.name) +
      ', före eventuell sömsmån.</p>' +
      (wearId(doc) === 'blank' ? '' : s.zones.map((z) => '<p>' + e(zoneText(z)) + '</p>').join('')) +
      (s.zoneKey && s.zoneKey === active.acceptedZone
        ? '<p>Avsiktligt överhäng godkänt för denna export.</p>'
        : '') +
      (s.repeats.length
        ? '<h2>Upprepning i motivets riktning</h2>' + s.repeats.map((line) => '<p>' + e(line) + '</p>').join('')
        : '') +
      '<p>' +
      (packed
        ? 'Klipp isär transfertejpen mellan grupperna. Placera varje grupp för sig enligt kartan.'
        : 'Tejpen kan behöva trimmas mellan hålen vid överlappande arkgränser. Placera nästa del med hjälp av X/Y. Ingen sten ska placeras två gånger.') +
      '</p>' +
      '<table><tr><th>Del</th><th>Ark</th><th>Ark X / Y</th><th>' +
      (wearId(doc) === 'blank' ? 'Yta' : 'Plagg') +
      ' X / Y</th><th>B × H</th></tr>' +
      rows +
      '</table>' +
      '<h2>Material</h2><table><tr><th>Storlek</th><th>Hål (mm)</th><th>Färg och artikel</th><th>Antal</th><th>Saknas</th><th>Kostnad</th></tr>' +
      s.stock
        .map(
          (r) =>
            '<tr><td>' +
            r.ss +
            '</td><td>' +
            [...new Set(s.pts.filter((p) => p.ss === r.ss && p.color === r.color).map((p) => p.d))]
              .map((d) => n(d, 4))
              .join(', ') +
            '</td><td>' +
            r.color +
            ' ' +
            e(r.article) +
            ' ' +
            e(r.finish) +
            '</td><td>' +
            n(r.count) +
            '</td><td>' +
            (r.available == null ? '–' : n(Math.max(0, r.count - r.available))) +
            '</td><td>' +
            (r.unit == null ? '–' : money(r.count * r.unit)) +
            '</td></tr>'
        )
        .join('') +
      '</table><p>SVG skär alla hål på samma ark. Färgkartan visar var de olika stenarna ska sitta. Följ kartan vid manuell sortering. Kontrollera skala, placering och passform på provmaterial före användning.</p></html>'
    );
  }
  function png(pts) {
    if (!pts.length) return toast('Inget att spara.');
    const b = cutBounds4(pts),
      w = b.w + 20,
      h = b.h + 20,
      z = Math.min(9, 2400 / Math.max(w, h));
    const c = document.createElement('canvas'),
      a = c.getContext('2d');
    c.width = Math.ceil(w * z);
    c.height = Math.ceil(h * z);
    a.fillStyle = doc.bg;
    a.fillRect(0, 0, c.width, c.height);
    for (const p of pts) stone(a, (p.x - b.x + 10) * z, (p.y - b.y + 10) * z, (p.vis || p.d) * 0.5 * z, p.color);
    const suffix = '-' + side() + (onlySelection ? '-markerat' : '') + '-förhandsvisning.png';
    c.toBlob((b) => {
      if (b) download(b, 'image/png', suffix);
    });
  }
  function refresh(reset = false, keepFields = false) {
    const a = active,
      obs = (onlySelection ? current() : visible()).filter((o) => !o.hidden),
      raw = obs.flatMap(points);
    let problems = typeof fillIssues4 === 'function' ? fillIssues4(obs) : [];
    const fontError = textResourceError20(obs);
    if (fontError) problems.push(fontError);
    if (window.photoIssues5) problems = problems.concat(window.photoIssues5(obs));
    const omitted = obs.filter((o) => !geometry(o).length);
    if (!problems.length && omitted.length)
      problems = [...problems, omitted.length + ' objekt saknar stenar. Granska eller dölj dem.'];
    try {
      const zones = wearCalc(doc).zones;
      a.state = prepare(obs, raw, a.cfg, a.pack, zones, problems);
      placement(a.state, obs, zones);
      a.state.pending = obs.find((o) => geometry(o).pending20);
    } catch (err) {
      console.warn('Arkplan', err);
      return dialog(
        'Produktion',
        '<p style="padding:18px">Underlaget kunde inte kontrolleras. Granska storlek, färger och hål i de synliga lagren.</p>'
      );
    }
    plan = a.state.fixed;
    index = clamp(index, 0, Math.max(0, a.state.pages.length - 1));
    renderDialog(reset, keepFields);
  }
  function open() {
    readMeasurements20();
    const cfg = defaults(doc);
    mat = cfg.height;
    active = { cfg, pack: false, showMap: false, tab: 'overview', custom: Object.keys(cfg.holes).length > 0 };
    refresh(true);
  }
  function persist() {
    const a = active;
    doc.prod4 = structuredClone(a.cfg);
    save();
  }
  function field(el) {
    const a = active,
      s = a.state,
      [key, ix] = el.dataset.prodKey.split(':'),
      v = el.value;
    if (!el.checkValidity() || (key === 'diam' && !v)) {
      el.reportValidity();
      renderDialog();
      $('#p4notice').textContent = 'Ogiltigt värde. Föregående värde behölls.';
      return;
    }
    switch (key) {
      case 'height':
        a.cfg.height = mat = +v;
        index = 0;
        break;
      case 'pad':
        a.cfg.pad = +v;
        index = 0;
        break;
      case 'ok':
      case 'diam': {
        if (key === 'ok' && readMeasurements20()) {
          refresh(true);
          return toast('Profilen har ändrats. Granska måtten och provskär igen.');
        }
        const d = key === 'diam' ? +v : s.holes.find((h) => h.ss === ix).d,
          approved = key === 'ok' && el.checked;
        a.cfg.holes[ix] = customHole(ix, d, approved);
        if (approved && !a.cfg.holes[ix].approved) toast('Godkännandet kunde inte sparas. Kontrollera webbläsarens lagring.');
        break;
      }
      case 'map':
        a.cfg.map[s.rows[ix].key] = v;
        break;
      default: {
        const row = s.stock[ix],
          id = row.key;
        if (!['available', 'unit', 'article', 'finish'].includes(key)) return;
        a.cfg.stock[id] = { ...stockOf(id, a.cfg), [key]: v };
        // An inventory change must not destroy the next input before Tab or click lands.
        Object.assign(row, stockOf(id, a.cfg));
        const panel = document.createElement('template');
        panel.innerHTML = materialUI(s);
        const totals = panel.content.querySelectorAll('.p4row b');
        $$('.prod4 .p4content .p4row b').forEach((b, j) => (b.textContent = totals[j].textContent));
        return persist();
      }
    }
    persist();
    refresh(false, key === 'diam' || key === 'ok');
  }
  function focusIssue(pair) {
    const [a, b] = pair;
    $dialog.close();
    sel = [...new Set([a.id, b.id])];
    mode = 'design';
    panel = '';
    tool = 'select';
    mini = false;
    rightOpen = false;
    resetView();
    render();
    measure();
    view.zoom = Math.min(8, Math.max(1, Math.min(vp.W, vp.H) / (35 * vp.z)));
    measure();
    view.x = (-vp.z * (a.x + b.x)) / 2;
    view.y = (-vp.z * (a.y + b.y)) / 2;
    paint();
    const alert = document.createElement('div');
    alert.className = 'p4ring';
    alert.style.width = alert.style.height = vp.z * (a.d + b.d + 4) + 18 + 'px';
    stage.append(alert);
    setTimeout(() => alert.remove(), 3400);
    toast('Granska de två markerade stenarna i mitten.');
  }
  function reviewPending(o, reset) {
    if (!o || o.locked || !doc.objects.includes(o)) return;
    const ps = geometry(o),
      pending = new Set(ps.unresolved20);
    if (reset) {
      change(() => {
        o.stoneEdits20 = o.stoneEdits20.filter((edit) => !pending.has(edit));
        if (!o.stoneEdits20.length) delete o.stoneEdits20;
      });
      return refresh(true);
    }
    $dialog.close();
    const at = ps.findIndex((p) => pending.has(p.anchor20));
    sel = [o.id];
    mode = 'design';
    panel = '';
    tool = 'edit';
    mini = false;
    rightOpen = true;
    selectStone20(o, at);
    resetView();
    render();
    if (at >= 0) {
      const [x, y] = world(o, ps[at][0], ps[at][1]);
      measure();
      view.zoom = Math.min(8, Math.max(1, Math.min(vp.W, vp.H) / (35 * vp.z)));
      measure();
      view.x = -vp.z * x;
      view.y = -vp.z * y;
      paint();
    }
  }
  function trial(ss) {
    const values = preset[ss].calibrationValuesMm;
    const pts = values.flatMap((d, i) =>
      [0, 1, 2].map((j) => ({ x: i * 9, y: j * 8, d, ss, color: '#ffffff', id: 'cal', exact: true }))
    );
    try {
      const state = prepare([{ id: 'cal' }], pts, defaults({}), false, {});
      if (state.errors.length || state.pages.length !== 1) throw Error('Provbit');
      const svg = createPage(state, state.pages[0], 0),
        seen = [];
      checkPage(state, svg, 0, seen);
      checkAll(state, seen);
      download(svg, 'image/svg+xml', '-Provbit-' + ss + '-' + values.join('_') + 'mm.svg');
      $('#p4notice').textContent = 'Provbit · ' + ss + ' · 15 hål återlästa. Mät före användning.';
    } catch (err) {
      console.warn('Provbit', err);
      $('#p4notice').textContent = 'Provbiten kunde inte verifieras.';
    }
  }
  async function combine(a, s, files) {
    const head = head4;
    const activePlan = () => active === a && a.state === s && head === head4 && $dialog.open;
    try {
      await pending4;
      if (!activePlan()) return;
      if (!head.rev || head.dirty || head.conflict || !head.token)
        return toast('Spara först ett eget projekt. Du kan fortfarande hämta SVG här.');
      await writeCombinedStones({
        id:head.id, token:head.token, name:doc.name, side:doc.side, approved:s.approved, selection:onlySelection,
        guide:placementText(s), guideEn:placementText(s,true),
        ...(!doc.photo && wearId(doc) !== 'blank' ? {
          model:wearId(doc), size:wardrobe.sizeFor(wearId(doc), doc.garmentSize), zone:zoneKey4(doc),
        } : {}),
        machineToken:machineToken20, updatedAt:Date.now(), dx:doc.dx, dy:doc.dy, w:doc.w, h:doc.h, files,
        points:s.pts.map(({x,y,d,ss,color,id}) => ({x,y,d,ss,color,id})),
      });
      if (activePlan()) window.parent.location.assign(studioRoot + '/combine?stone=' + encodeURIComponent(head.id));
    } catch {
      if (activePlan()) toast('Kunde inte spara för kombination. Kontrollera projektet och ledigt utrymme. Du kan hämta SVG här.');
    }
  }
  function execute(key) {
    const a = active,
      s = a.state,
      [act, part] = key.split(':');
    if (a.busy) return;
    if (['verify', 'zip', 'one', 'guide', 'combine'].includes(act) && readMeasurements20()) {
      refresh(true);
      toast('Profilen har ändrats. Granska måtten och kontrollera arken igen.');
      return;
    }
    switch (act) {
      case 'trial':
        return trial(part);
      case 'tab':
        a.tab = part;
        return renderDialog(true);
      case 'refresh':
        return refresh(true);
      case 'fitBudget':
        if (!s.budgetIssue) return;
        sel = [s.budgetIssue.id];
        active = null;
        return window.openBudget5();
      case 'acceptZone':
        a.acceptedZone = a.acceptedZone === s.zoneKey ? null : s.zoneKey;
        return refresh();
      case 'editPending':
      case 'resetPending':
        return reviewPending(s.pending, act === 'resetPending');
      case 'side':
      case 'selection':
        onlySelection = act === 'selection';
        a.pack = false;
        index = 0;
        return refresh(true);
      case 'sheet':
      case 'map':
        a.showMap = act === 'map';
        return renderDialog();
      case 'fixed':
      case 'pack':
        a.pack = act === 'pack';
        a.showMap = false;
        index = 0;
        return refresh();
      case 'default':
      case 'custom':
        if (a.custom === (act === 'custom')) return;
        a.custom = act === 'custom';
        if (!a.custom) {
          a.backup = a.cfg.holes;
          a.cfg.holes = {};
        } else if (a.backup) a.cfg.holes = a.backup;
        persist();
        return refresh();
      case 'problem': {
        const err = s.errors[part];
        if (err.pair) return focusIssue(err.pair);
        if (err.tab) a.tab = err.tab;
        return renderDialog(true);
      }
      case 'prev':
        index = Math.max(0, index - 1);
        return renderDialog();
      case 'next':
        index = Math.min(s.pages.length - 1, index + 1);
        return renderDialog();
      case 'palette': {
        for (const r of s.rows) {
          const rows = s.rows.filter((x) => x.ss === r.ss);
          a.cfg.map[r.key] =
            part === '0' ? r.color : part === '1' ? rows[0].color : r === rows[0] ? r.color : rows[1].color;
        }
        persist();
        return refresh();
      }
      case 'verify':
        return verify();
      case 'guide':
        if (s.errors.length || !s.pages.length) return;
        return download(guide(s), 'text/html;charset=utf-8', '-' + side() + '-placering.html');
      case 'png':
        return png(s.pts);
      case 'combine':
      case 'zip':
      case 'one': {
        if (!s.files || s.errors.length) return;
        const name = side() + (onlySelection ? '-markerat' : '') + (s.approved ? '' : '-PROV');
        const file = (i) => name + '-ark-' + String(i + 1).padStart(2, '0') + '.svg';
        if (act === 'combine') return combine(a, s, s.files.map((svg, i) => ({name:file(i), svg})));
        if (act === 'one') return download(s.files[index], 'image/svg+xml', '-' + file(index));
        const files = { 'Placering.html': E.strToU8(guide(s)) };
        s.files.forEach((v, i) => {
          files[file(i)] = E.strToU8(v);
        });
        return download(E.zipSync(files, { level: 4 }), 'application/zip', '-' + name + '-ark.zip');
      }
    }
  }
  async function verify() {
    const a = active,
      s = a.state;
    if (a.busy || s.errors.length || !s.pages.length) return;
    a.busy = true;
    $$('.prod4 .p4body button,.prod4 .p4body input,.prod4 .p4body select').forEach((el) => (el.disabled = true));
    const seen = [],
      files = [];
    try {
      for (let i = 0; i < s.pages.length; i++) {
        $('#p4notice').textContent = 'Läser tillbaka hål · ark ' + (i + 1) + ' av ' + s.pages.length;
        await nextTick();
        if (a !== active || !$dialog.open || !$dialog.classList.contains('prod4')) return;
        const svg = createPage(s, s.pages[i], i);
        checkPage(s, svg, i, seen);
        files.push(svg);
      }
      checkAll(s, seen);
      s.files = files;
    } catch (err) {
      console.warn('SVG-kontroll', err);
      s.errors.push({
        msg:
          'Återläsning misslyckades på ark ' +
          Math.min(files.length + 1, s.pages.length) +
          '. Kontrollera mått och avstånd. Ingen fil har skapats.',
      });
      a.tab = 'overview';
    } finally {
      a.busy = false;
    }
    renderDialog();
  }
  $dialog.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-prod]');
    if (!b || b.disabled) return;
    ev.stopPropagation();
    execute(b.dataset.prod);
  });
  $dialog.addEventListener('input', (ev) => {
    const field = ev.target;
    if (!active || !field.dataset.prodKey?.startsWith('diam:')) return;
    const ss = field.dataset.prodKey.slice(5);
    $('#p4Impact').textContent = field.validity.valid && field.value
      ? 'Med det nya måttet · ' + profileImpact({ ...active.cfg.holes, [ss]: customHole(ss, +field.value, false) })
      : 'Ange en giltig håldiameter för att förhandsgranska ändringen.';
  });
  $dialog.addEventListener('change', (ev) => {
    if (!ev.target.dataset.prodKey) return;
    ev.stopPropagation();
    field(ev.target);
  });
  $dialog.addEventListener('close', () => {
    if (active) {
      active = null;
      paint();
    }
  });
  return {
    open,
    png,
    get state() {
      return active?.state;
    },
  };
})();
