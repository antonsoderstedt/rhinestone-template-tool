// Local studio window. Everything stays a proposal until the user applies it.
// The only network capability is the same-origin, loopback-only Mac launcher.
let atelierDraft, atelierController;
const localAtelier = ['localhost', '127.0.0.1'].includes(window.parent.location.hostname);
Object.assign(stoneFonts, atelierModel.atelierFaces(stoneFonts['studio-block'].g));
refreshFaces20();

async function localCommandAtelier(endpoint, data, signal) {
  if (!localAtelier) throw Error('Starta den lokala studion för att använda AI.');
  const response = await fetch('/_atelier/' + endpoint, {
    signal,
    method: data ? 'POST' : 'GET',
    headers: { 'X-Studio-Local': '1', 'Content-Type': 'application/json' },
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    mode: 'same-origin',
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(Error(result.error || 'Kontrollera den lokala studion och försök igen.'), {
      http: response.status,
      code: result.code,
    });
  return result;
}

async function referenceAtelier(file) {
  if (!file || file.size > 12000000 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw Error('Välj en PNG, JPG eller WebP under 12 MB.');
  const src = URL.createObjectURL(file);
  try {
    const im = new Image();
    im.src = src;
    await im.decode();
    const c = document.createElement('canvas'),
      s = Math.min(512 / im.width, 512 / im.height);
    c.width = c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 512, 512);
    ctx.drawImage(im, (512 - im.width * s) / 2, (512 - im.height * s) / 2, im.width * s, im.height * s);
    return c.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(src);
  }
}
function drawAtelier(c, recipe, design, flat = false) {
  if (!c || !c.isConnected) return;
  const box = c.getBoundingClientRect();
  const dpi = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.max(1, Math.round(box.width * dpi));
  c.height = Math.max(1, Math.round(box.height * dpi));
  if (!design?.stones?.length) return;
  const pen = c.getContext('2d');
  const scale = Math.min(c.width / design.width, c.height / design.height) * 0.87;
  const crystal = atelierModel.hues.silver[1],
    accent = atelierModel.hues[recipe.hue][1];
  pen.translate(c.width / 2, c.height / 2);
  for (const p of design.stones) {
    const x = (p.x - design.width / 2) * scale,
      y = (p.y - design.height / 2) * scale;
    const radius = (design.hole * scale) / 2;
    if (flat || radius < 2) {
      pen.fillStyle = flat ? '#1a2030' : p.accent ? accent : crystal;
      pen.beginPath();
      pen.arc(x, y, Math.max(0.43, radius), 0, Math.PI * 2);
      pen.fill();
    } else {
      stone(pen, x, y, radius * 0.92, p.accent ? accent : crystal);
    }
  }
}

function openAtelier(start = false, entry = null, requested = null) {
  const A = atelierModel;
  const selected = !entry && sel.length === 1 && one()?.atelier && !one().hidden ? one() : null;
  const old =
    selected && !selected.locked && !selected.link4 && !selected.tiles4 && !selected.tileStep20
      ? selected
      : null;
  const blank = start && !head4.rev && !head4.dirty && !hist.length;
  const defaults = A.cleanRecipe(null);
  const sheet = createStudioPlanner().defaults(doc);
  const sizeImage = (ratio, ss, width) => A.imageSheet(ratio, sheet, hole20(ss).d + gap20, width);
  const imageBase = () => {
    const ss = 'SS6';
    const { width, budget } = sizeImage(1, ss);
    return { ...defaults, ss, width, budget, pair: false };
  };
  const initial = requested || 'form';
  const localGroup = 'Favoriter';
  const state = (atelierDraft ??= {
    recipe: defaults,
    prompt: '',
    artPrompt: '',
    artRecipe: initial === 'image' ? imageBase() : null,
    imageRatio: 1,
    refRatio: 1,
    imageLocks: {},
    history: [],
    render: 'free',
    strength: 55,
    fixedSeed: false,
    imageSeed: null,
    translation: null,
    word: {
      text: '',
      font: 'studio-bold',
      ss: 'SS6',
      hue: 'silver',
      arc: 0,
      tracking: 3,
      subject: '', position: 'below', spacing: 8,
      width: '',
      budget: '',
    },
    artParsed: '',
    artOverrides: {},
    album: localGroup,
    filter: '',
    batch: defaults.seed,
    ref: null,
    generated: null,
    previous: null,
    artText: '',
    note: '',
    useStyle: false,
    tab: initial,
    flat: false,
  });
  // A link selects an initial panel. Returning from conversion or the rail
  // resumes the current draft, regardless of the URL that launched it.
  if (requested) state.tab = requested;
  const identity = selected ? JSON.stringify([selected.id, A.cleanRecipe(selected.atelier)]) : null;
  if (selected && identity !== state.editing) {
    state.recipe = A.cleanRecipe(selected.atelier);
    state.batch = state.recipe.seed;
    if (!requested) state.tab = 'form';
    state.prompt = '';
    state.previous = null;
  }
  state.editing = identity;
  if (entry) {
    state.tab = entry.id ? 'saved' : 'form';
    if (!entry.id) state.prompt = entry.query;
  }
  const title = (r) =>
    A.kinds[r.kind] +
    (r.kind === 'zodiac' ? ' · ' + A.signs[r.sign] : '') +
    (r.style === 'none' ? '' : ' · ' + A.styles[r.style]);
  const action = (key, icon, label, cls = '', attrs = '') =>
    `<button type="button" class="${cls}" data-at="${key}" ${attrs}>${I(icon)}<span>${e(label)}</span></button>`;
  const tabs = {
    form: ['WandSparkles', 'Former'],
    text: ['Type', 'Strasstext'],
    image: ['Image', 'AI-bild'],
    saved: ['FolderOpen', 'Samlingar'],
  };
  let entries = [],
    profile = null,
    ready = false,
    available = { text: false, image: false };
  let retryNeeded = false,
    checking = 0;
  let active,
    lastDeleted,
    incoming,
    styleText = '',
    loaded = false,
    referenceTicket = 0,
    reading = false,
    saving = false,
    converting = false,
    editedNote = false;
  let cacheLab = new Map();
  const session = new AbortController();
  atelierController?.abort();
  atelierController = session;
  const status = (text, error = false) => {
    if (!live()) return;
    statusLine.textContent = text;
    statusLine.classList.toggle('at-error', error);
  };
  const display = (key) =>
    Object.entries(tabs)
      .map(([id, [icon, label]]) =>
        action('tab-' + id, icon, label, '', 'aria-pressed="' + (key === id) + '"')
      )
      .join('');
  dialog(
    'Motivateljén',
    `<div class="at-tabs"><div id="atTabList" role="group" aria-label="Välj hur du vill skapa">${display(state.tab)}</div>
      <span class="at-machine" id="atMachine"></span></div>
      <div id="atBody"></div>
      <div class="at-foot"><span id="atStatus" role="status" aria-live="polite"></span><div id="atActions"></div></div>`,
    'atelier'
  );
  const root = $('#atBody'),
    statusLine = $('#atStatus'),
    actions = $('#atActions');
  const live = () => root.isConnected && $dialog.open && !session.signal.aborted;
  const settings = () => (state.tab === 'image' ? state.artRecipe : state.recipe);
  const input = (key, label, values) =>
    `<label>${label}<select data-option="${key}">${options(values, String(settings()[key]))}</select></label>`;
  const number = (key, label, min, max) =>
    `<label>${label}<input data-option="${key}" type="number" min="${min}" max="${max}" required step="1" value="${settings()[key]}"></label>`;
  const artImg = (url, alt) => (A.validImage(url) ? `<img src="${url}" alt="${e(alt)}">` : '');
  const setRecipe = (r, reset = true) => {
    state.recipe = A.cleanRecipe(r);
    if (reset) state.batch = state.recipe.seed;
  };
  function designFor(r) {
    const hole = hole20(r.ss).d;
    const key = JSON.stringify([r, hole]);
    if (cacheLab.has(key)) return cacheLab.get(key);
    if (cacheLab.size > 100) cacheLab.clear();
    const design = { ...buildAtelierMotif(r, hole, gap20), hole };
    cacheLab.set(key, design);
    return design;
  }
  const inStudio = () => {
    // Only retire the untouched demonstration when explicitly starting a design.
    if (blank && !head4.rev && !head4.dirty && !hist.length) {
      startProject4({
        objects: [],
        name: 'Utan titel',
        w: 290,
        h: 290,
        bg: colors.blank,
        kind: 'blank',
        side: 'front',
        tone: colors.blank,
        zone: 'work',
        dx: 0,
        dy: 0,
      });
    }
  };
  function shapeLayer(r) {
    const design = designFor(r),
      w = design.width,
      h = design.height;
    const layer = base('stroke', title(r), {
      w,
      h,
      ss: r.ss,
      exact4: true,
      gap: gap20,
      original: true,
      atelier: { ...r },
      color: A.hues.silver[1],
      pts: design.stones.map((p) => [
        p.x / w - 0.5,
        p.y / h - 0.5,
        p.accent ? A.hues[r.hue][1] : A.hues.silver[1],
      ]),
    });
    return layer;
  }
  function commit(replace) {
    const r = state.recipe, design = designFor(r), layer = shapeLayer(r);
    if (!design.stones.length || cutClearance4(points(layer), gap20).conflicts)
      return status('Kontrollera stenstorlek och bredd.', true);
    if (replace && old && current().includes(old)) {
      // Preserve transform and grouping. Manual erasures are not part of the recipe.
      for (const key of ['id', 'a', 'flip', 'x', 'y', 'zone', 'group', 'attach']) layer[key] = old[key];
      const others = visible()
        .filter((o) => o !== old)
        .flatMap(points);
      if (
        cutClearance4([...points(layer), ...others], gap20).conflicts > cutClearance4(others, gap20).conflicts
      )
        return status(
          'Förslaget hamnar för nära ett annat lager. Flytta motivet eller välj Lägg till kopia.',
          true
        );
      $dialog.close();
      change(() => {
        doc.objects[doc.objects.indexOf(old)] = layer;
        sel = [layer.id];
      });
    } else {
      inStudio();
      if (mode === 'garment' && visible().length) mode = 'design';
      panel = '';
      if (insert(layer) === false) return status('Ingen ledig plats. Flytta lagren och försök igen.', true);
    }
    state.editing = JSON.stringify([layer.id, layer.atelier]);
    canvas.focus({ preventScroll: true });
  }
  function swatches(r, label) {
    return `<div class="at-inks" role="group" aria-label="${label}"><span>${label}</span>
      ${Object.entries(A.hues)
        .map(
          ([id, [name, color]]) =>
            `<button class="at-swatch" title="${name}" aria-label="${name}" aria-pressed="${r.hue === id}" data-at="hue-${id}" style="--stone:${color}"></button>`
        )
        .join('')}</div>`;
  }

  // Create regular text layers, so editing, undo and calibrated export work
  // exactly as for words created with the main Text tool. Do not silently drop
  // crowded stones when the user requests a width below the measured minimum.
  function lettering(w) {
    const text = w.text.trim().normalize('NFC');
    if (!text) return {};
    if (text.length > 80) throw Error('Skriv högst 80 tecken åt gången.');
    const layer = base('text', text, {
      text,
      font: w.font,
      ss: w.ss,
      gap: 0.84,
      arc: w.arc,
      tracking: w.tracking,
      bold: false,
      color: A.hues[w.hue][1],
      original: false,
      exact4: true,
    });
    const raw = stoneWord(layer);
    if (raw.missing.length)
      throw Error(
        'Tecken saknas i alfabetet · ' + raw.missing.join(' ') + '. Byt alfabet eller ändra texten.'
      );
    if (!raw.ps.length || raw.ps.length > 18000) throw Error('Dela upp texten i flera lager.');
    if (w.budget !== '' && raw.ps.length > +w.budget)
      throw Error('Texten kräver ' + fmt(raw.ps.length) + ' stenar. Prova Studio Mix eller höj gränsen.');
    const d = sizes[w.ss],
      hole = hole20(w.ss).d;
    const pitch =
      cutClearance4(
        raw.ps.map(([x, y]) => ({ x, y, d: hole })),
        gap20
      ).minGap + hole;
    const span = raw.w - d;
    const min = Math.max(5, Math.ceil((hole + (span * (hole + gap20 + 0.0001)) / pitch) * 10) / 10);
    if (!Number.isFinite(min) || min > 1200) throw Error('Prova mindre stenar eller dela upp ordet.');
    const auto = Math.max(min, Math.ceil((span + hole) * 10) / 10);
    const width = w.width === '' ? auto : +w.width;
    if (w.width !== '' && !span) throw Error('Tecknet består av en enda kolumn. Välj automatisk bredd.');
    if (width < min) return { min, auto, narrow: true };
    if (width > 1200 || !Number.isFinite(width)) throw Error('Maxbredden är 1 200 mm.');
    const scale = span ? (width - hole) / span : 1;
    layer.w = span ? width + (d - hole) : d;
    layer.h = (raw.h - d) * scale + d;
    if (layer.h > 1200) throw Error('Texten är högre än 1 200 mm. Minska bredden.');
    const dots = points(layer);
    if (dots.length !== raw.ps.length || cutClearance4(dots, gap20).conflicts)
      throw Error('Stenarna är för nära varandra. Välj ett bredare mellanrum eller byt alfabet.');
    const box = cutBounds4(dots);
    return {
      layer,
      min,
      auto,
      design: {
        width: box.w,
        height: box.h,
        hole,
        stones: dots.map(({ x, y }) => ({ x: x - box.x, y: y - box.y, accent: true })),
      },
    };
  }
  function wordPlan(w = state.word) {
    const plan = lettering(w);
    if (!w.subject || !plan.layer) return plan;
    if (!Object.hasOwn(A.sizes, w.ss)) throw Error('Motiv med text stöder SS6, SS10 och SS16.');
    const spare = w.budget === '' ? 450 : Number(w.budget) - plan.design.stones.length;
    if (spare < 40) throw Error('Höj stenbudgeten. Motivet behöver minst 40 stenar utöver bokstäverna.');
    const width = w.width === '' ? Math.max(90, plan.auto) : Number(w.width);
    if (width < 40) throw Error('Välj minst 40 mm för en kombination.');
    const context = w.context || '';
    const parsed = A.applyIdea({ ...defaults, style: 'none', decoration: 'none', ss: w.ss },
      {}, context.replace(/\b(?:max|högst|upp till)?\s*\d+(?:[.,]\d+)?\s*(?:mm|cm|stenar|stones)\b|\bss\s*-?\s*\d+/gi, ''));
    const recipe = A.cleanRecipe({ ...parsed, kind: w.subject, hue: w.hue, ss: w.ss,
      width: Math.min(220, width), budget: Math.min(1500, spare) });
    const motif = shapeLayer(recipe);
    const shapeBox = cutBounds4(points(motif));
    const textBox = cutBounds4(points(plan.layer));
    motif.x = -shapeBox.x - shapeBox.w / 2;
    motif.y = -shapeBox.y;
    plan.layer.x = -textBox.x - textBox.w / 2;
    plan.layer.y = -textBox.y;
    if (w.position === 'above') motif.y += textBox.h + Number(w.spacing);
    else plan.layer.y += shapeBox.h + Number(w.spacing);
    const layers = [motif, plan.layer];
    const dots = layers.flatMap(points);
    const box = cutBounds4(dots);
    if (!shapeBox.w || cutClearance4(dots, gap20).conflicts || (w.budget !== '' && dots.length > Number(w.budget)))
      throw Error('Kontrollera avstånd, stenbudget och bredd för de båda lagren.');
    return { ...plan, layers, design: { width: box.w, height: box.h, hole: plan.design.hole,
      stones: dots.map(p => ({ x: p.x - box.x, y: p.y - box.y, accent: mapped20(p) !== A.hues.silver[1] })) } };
  }

  function addComposition(layers) {
    inStudio();
    const box = cutBounds4(layers.flatMap(points));
    const target = mode === 'garment' ? wearTarget(doc, box.w, box.h) : null;
    const dx = (target ? target[1] - doc.dx : 0) - box.x - box.w / 2;
    const dy = (target ? target[2] - doc.dy : 0) - box.y - box.h / 2;
    const shift = atelierMove20(layers, dx, dy);
    if (!shift) return status('Ingen ledig plats. Flytta lagren och försök igen.', true);
    for (const layer of layers) {
      layer.x += shift.dx;
      layer.y += shift.dy;
      layer.zone = zoneKey4(doc);
    }
    if (target && zoneOverflow4(layers)) return status('Båda lagren behöver rymmas i zonen. Välj mindre mått eller byt placering.', true);
    $dialog.close();
    change(() => {
      doc.objects.push(...layers);
      sel = layers.map(o => o.id);
      tool = 'select';
      panel = '';
      if (!target) {
        mode = 'design';
        doc.w = Math.max(doc.w, Math.ceil(box.w + 20));
        doc.h = Math.max(doc.h, Math.ceil(box.h + 20));
        fitAll();
      }
    });
    canvas.focus({ preventScroll: true });
  }
  const availableFaces = () => Object.fromEntries(stoneOrder.map((id) => [id, stoneFonts[id].name]));
  function wordTab() {
    const w = state.word;
    const faces = availableFaces();
    const choose = (key, label, list) =>
      `<label>${label}<select data-word="${key}">${options(list, String(w[key]))}</select></label>`;
    root.innerHTML = `<div class="at-main"><div class="at-work" id="atWork">
      <div class="at-picture"><canvas role="img" aria-label="Förhandsvisning av strasstext" id="atWordArt"></canvas>
        <div id="atWordHint"></div>
        <div id="atWordStart" hidden>
          <strong>Skriv ditt ord <span class="at-to-right">till höger</span><span class="at-below">nedanför</span> så visas det automatiskt.</strong>
          <div>
            ${action('word-habibi', 'Type', 'Prova Habibi', 'primary')}
            ${action('word-image', 'Image', 'Skapa en AI-bild', 'at-glass')}
          </div>
        </div></div>
      <div class="at-top"><strong id="atName"></strong>${action('view', 'ScanEye', 'Visa hål', 'at-glass')}</div>
      <div id="atCount"></div>
      </div>
      <div class="at-quick" aria-label="Alfabet">
        ${['studio-mix', 'studio-bold', 'studio-block']
          .map((id) => action('face-' + id, id === 'studio-bold' ? 'Bold' : 'Type', faces[id], 'at-plain'))
          .join('')}
      </div></div>
      <div class="at-settings">
        <small id="atWordHelp">Texten formas medan du skriver. Välj Lägg på canvas för att fortsätta redigera den. Ingen AI behövs.</small>
        ${w.illustration ? `<div class="at-row"><small>Här formar du texten. Skapa ”${e(w.illustration)}” separat i AI-bild. Din text finns kvar i Strasstext.</small>
          ${action('illustrate','Image','Till AI-bild','outline')}</div>` : ''}
        <label>Din text<input id="atWord" data-word="text" type="text" value="${e(w.text)}" maxlength="80" placeholder="Skriv ditt ord här…" aria-describedby="atWordHelp" autocomplete="off"></label>
        <div class="at-row">${action('word-example', 'Dices', 'Prova ett ord', 'at-text')}
          ${action('caps', 'Type', 'Versaler', 'at-text')}</div>
        ${choose('font', 'Strassalfabet', faces)}
        ${choose('subject', 'Kombinera med motiv', { '': 'Ingen · bara text', ...A.kinds })}
        <div class="at-grid" id="atLayout" ${w.subject ? '' : 'hidden'}>
          ${choose('position', 'Textens läge', { below:'Under motivet', above:'Ovanför motivet' })}
          ${choose('spacing', 'Mellanrum (mm)', { 4:'4', 8:'8', 12:'12', 20:'20', 30:'30' })}
        </div>
        <div class="at-grid">
          ${choose('ss', 'Stenstorlek', Object.fromEntries(Object.keys(sizes).map((id) => [id, id])))}
          <label>Bredd (mm)<input type="number" min="5" max="1200" step="0.1" data-word="width" placeholder="Auto" value="${e(w.width)}"></label>
          ${choose('arc', 'Båge', { 0: 'Rak', 18: 'Lätt uppåt', 38: 'Uppåt', '-18': 'Lätt nedåt', '-38': 'Nedåt' })}
          ${choose('tracking', 'Mellanrum', { 1: 'Tätt', 3: 'Normalt', 6: 'Luftigt', 10: 'Glest' })}
        </div>
        <div class="at-row">
          ${action('word-auto', 'RefreshCw', 'Automatisk bredd', 'at-text')}
          ${action('word-min', 'Ruler', 'Minsta bredd', 'at-text')}
        </div>
        ${swatches(w, 'Stenfärg')}
        <label>Max stenar (valfritt)<input type="number" min="1" max="18000" step="1" data-word="budget" placeholder="Automatiskt" value="${e(w.budget)}"></label>
      </div>`;
    actions.innerHTML = action('word-add', 'Plus', 'Lägg på canvas', 'primary ts-button');
    refreshWord();
  }
  function refreshWord() {
    const w = state.word;
    const add = $('[data-at="word-add"]'),
      min = $('[data-at="word-min"]');
    add.disabled = min.disabled = true;
    const field = $('[data-word="width"]');
    const hint = $('#atWordHint');
    $('#atWordStart').hidden = true;
    $('#atLayout').hidden = !w.subject;
    $('#atName').textContent = (w.subject ? A.kinds[w.subject] + ' + ' : '') + stoneFonts[w.font].name;
    add.querySelector('span').textContent = w.subject ? 'Lägg till två lager' : 'Lägg på canvas';
    $('#atWork').classList.toggle('at-flat', state.flat);
    $('[data-at="view"] span').textContent = state.flat ? 'Visa strass' : 'Visa hål';
    for (const b of $$('[data-at^="face-"]'))
      b.setAttribute('aria-pressed', String(b.dataset.at === 'face-' + w.font));
    $('#atCount').textContent = '';
    min.querySelector('span').textContent = 'Minsta bredd';
    field.placeholder = 'Auto';
    drawAtelier($('#atWordArt'), w, null);
    try {
      if (field.validity.badInput || field.validity.stepMismatch)
        throw Error('Ange bredd i mm med högst en decimal.');
      if (!$('[data-word="budget"]').validity.valid)
        throw Error('Ange högst 18 000 stenar eller lämna gränsen tom.');
      const plan = wordPlan();
      if (!plan.min) {
        hint.textContent = '';
        $('#atWordStart').hidden = false;
        return status('Skriv ditt ord eller välj Prova Habibi.');
      }
      field.placeholder = 'Auto · ' + decimal4(plan.auto);
      min.disabled = false;
      min.querySelector('span').textContent = 'Minst ' + decimal4(plan.min) + ' mm';
      if (plan.narrow)
        throw Error('Bredden räcker inte. Välj minst ' + decimal4(plan.min) + ' mm eller mindre stenar.');
      const d = plan.design;
      hint.textContent = '';
      drawAtelier($('#atWordArt'), w, d, state.flat);
      $('#atCount').textContent =
        `${fmt(d.stones.length)} stenar · ${w.ss} · ${decimal4(Math.round(d.width * 10) / 10)} × ${decimal4(Math.round(d.height * 10) / 10)} mm`;
      add.disabled = false;
      status(
        (w.subject ? 'Två redigerbara lager · ' : 'Redigerbart textlager · ') +
          (hole20(w.ss).ok ? 'Uppmätt hål ' : 'Standardhål ') +
          decimal4(d.hole) +
          ' mm'
      );
    } catch (error) {
      hint.textContent = error.message;
      status(error.message, true);
    }
  }
  function addWord() {
    const { layer, layers } = wordPlan();
    if (layers) return addComposition(layers);
    if (!layer) return refreshWord();
    inStudio();
    if (mode === 'garment' && !visible().length) {
      panel = '';
      insert(layer);
    } else {
      vacantPosition(layer);
      const move = atelierMove20([layer], 0, 0);
      if (!move) return status('Ingen ledig plats. Flytta lagren och försök igen.', true);
      panel = '';
      mode = 'design';
      insert(layer, { x: layer.x + move.dx, y: layer.y + move.dy });
      fitAll();
    }
    canvas.focus({ preventScroll: true });
  }
  function proposedWord(info) {
    if (info.ss && !Object.hasOwn(sizes, info.ss)) throw Error('Välj SS6, SS8, SS10, SS12, SS16 eller SS20.');
    return {
      ...state.word,
      text: info.text,
      subject: info.subject || '', illustration: info.illustration, context: info.context, position: info.position, spacing: 8,
      font: info.bold ? 'studio-bold' : 'studio-mix',
      hue: info.hue || 'silver',
      ss: info.ss || 'SS6',
      width: info.width ?? '',
      budget: info.budget ?? '',
    };
  }
  function fromWords(info) {
    state.word = proposedWord(info);
    if (state.tab === 'form') state.prompt = '';
    switchTab('text');
    $('#atWord').select();
  }
  function styleControls() {
    const r = state.recipe;
    const special =
      r.kind === 'butterfly'
        ? input('wing', 'Vingar', A.wings)
        : r.kind === 'zodiac'
          ? input('sign', 'Stjärntecken', A.signs)
          : r.kind === 'grid'
            ? input('repeat', 'Antal kolumner', { 2: '2', 3: '3', 4: '4', 5: '5' })
            : '';
    return `<div class="at-grid">
      ${input('kind', 'Motiv', { free: 'Ingen mall · AI-bild', ...A.kinds })}${input('style', 'Stil', A.styles)}
      ${special}${input('decoration', 'Dekor', A.decor)}
      ${input('detail', 'Detaljer', { 1: 'Enkel', 2: 'Balanserad', 3: 'Detaljrik' })}
      ${input('fill', 'Fyllning', A.fills)}
      ${input('ss', 'Stenstorlek', A.sizes)}
      ${number('width', 'Maxbredd (mm)', r.pair ? 86 : 40, 220)}
      ${number('budget', 'Max stenar', 40, 1500)}
      <label class="at-check"><input type="checkbox" data-option="pair" ${r.pair ? 'checked' : ''}>Spegelpar</label>
      </div>
      ${swatches(r, 'Accent')}`;
  }
  function promptControls() {
    return `<section class="at-prompt"><label for="atIdea">Din idé</label>
      <textarea id="atIdea" rows="2" maxlength="600" placeholder="En drake, 12 cm · Skriv ”Habibi” i fetstil" aria-describedby="atRoute">${e(state.prompt)}</textarea>
      <small id="atRoute"></small>
      <div>${action('example', 'Dices', 'Prova ett exempel', 'at-text')}
      ${action('interpret', 'Sparkles', 'Tolka idén', 'at-tint')}</div>
      ${action('form-image', 'Image', 'Skapa fri AI-bild', 'outline full')}
      </section>`;
  }
  function showRoute() {
    if (state.tab !== 'form') return;
    const text = state.prompt.trim();
    const choice = text && A.ideaMode(text, state.recipe);
    const routes = {
      text: [
        'Skapa text',
        'Få exakt stavning i ett redigerbart lager. Du väljer alfabet och bredd i nästa steg.',
      ],
      image: ['Öppna AI-bild', 'Din beskrivning följer med till AI-bild. Rita fritt utan en förvald form.'],
      form: [
        available.text ? 'Tolka med AI' : 'Tolka lokalt',
        available.text
          ? 'Ollama ställer in form och mått. Du kan justera allt själv.'
          : 'Enkla val och mått tolkas utan AI. Finjustera med reglagen.',
      ],
      '': [
        'Tolka idén',
        'Nya varianter utgår från den valda formen. I AI-bild kan du skapa ett helt eget motiv.',
      ],
    };
    const request = choice === 'text' && A.typeRequest(text);
    const [label, hint] = request?.subject
      ? ['Skapa motiv och text', A.kinds[request.subject] + ' och ”' + request.text + '” blir två redigerbara lager.']
      : routes[choice];
    $('#atRoute').textContent = hint;
    $('[data-at="interpret"] span').textContent = label;
    const draft = choice === 'text' || choice === 'image';
    const preview = $('#atPending');
    const apply = $('[data-apply]');
    if (!preview || !apply) return;
    const moved = !preview.hidden;
    preview.hidden = !draft;
    $('#atWork').hidden = draft;
    $('.at-variants').hidden = draft;
    $('#atShapeOnly').hidden = draft;
    $('#atReturn').hidden = !draft;
    apply.hidden = draft;
    if ($('[data-at="add"]')) $('[data-at="add"]').hidden = draft;
    $('[data-at="continue"]').hidden = !draft;
    $('[data-at="continue"] span').textContent = label;
    if (!draft) {
      if (moved) refreshForm(true);
      return;
    }
    let plan, error;
    if (choice === 'text') {
      try {
        const w = proposedWord(A.typeRequest(text));
        plan = wordPlan(w);
        $('#atProposed').hidden = false;
        if (plan.design) drawAtelier($('#atProposed'), w, plan.design);
        else error = 'Välj ett alfabet och justera bredden i Strasstext.';
      } catch (issue) {
        error = issue.message;
      }
    }
    $('#atProposed').hidden = !plan?.design;
    $('#atProposalNote').hidden = !!plan?.design;
    $('#atProposalNote strong').textContent = error || 'Rita ett eget motiv utan mall';
    $('#atProposalNote p').textContent = error ? '' : text;
    const lookup = $('[data-at="motif-search"]');
    const term = choice === 'image' && collectionFold(text).split(/[^a-z0-9]+/).find(t =>
      alias4.has(t) && (alias4.get(t) || []).some(word => catalog.some(id => lib[id]?.index?.includes(word))));
    lookup.hidden = !term;
    if (term) {
      lookup.dataset.term = term;
      lookup.querySelector('span').textContent = 'Hitta ”' + term + '” i mönsterbiblioteket';
    }
    status(plan?.design && !request?.subject ? 'Förhandsvisning · Redigera ordet i Strasstext.' : hint);
  }
  function styleLine() {
    return profile
      ? `<label class="at-check"><input id="atUseStyle" type="checkbox" ${state.useStyle ? 'checked' : ''}>Använd min stil i AI-förslag</label>`
      : '';
  }
  function form() {
    const edit = old && current().includes(old);
    root.innerHTML = `<div class="at-main"><div class="at-work" id="atWork">
        <div class="at-picture"><canvas role="img" aria-label="Förslag med strass" id="atArt"></canvas></div>
        <div class="at-top"><strong id="atName"></strong>${action('view', 'ScanEye', 'Visa hål', 'at-glass')}</div>
        <div id="atCount"></div>
      </div>
      <div class="at-variants"><div class="at-row"><div class="at-switch">${action('prev', 'ChevronLeft', '', 'at-text', 'aria-label="Föregående variant"')}<strong id="atIndex" aria-live="polite"></strong>${action('next', 'ChevronRight', '', 'at-text', 'aria-label="Nästa variant"')}</div>${action('more', 'RefreshCw', 'Variera vald form', 'at-text')}</div>
        <div id="atThumbs"></div></div>
        <div id="atPending" hidden>
          <canvas id="atProposed" role="img" aria-label="Föreslagen strasstext"></canvas>
          <div id="atProposalNote">${I('ImagePlus')}<strong></strong><p></p>
            ${action('motif-search', 'Search', 'Sök i biblioteket', 'outline', 'hidden')}</div>
        </div></div>
      <div class="at-settings">
        ${promptControls()}
        <div id="atReturn" hidden>${action('return-form', 'Undo2', 'Tillbaka till formen', 'at-plain')}</div>
        <div id="atShapeOnly">
        <section id="atConfig">${styleControls()}</section>
        ${styleLine()}
        <div class="at-row">${action('save', 'Heart', 'Spara favorit', 'at-plain')}${action('series', 'FolderPlus', 'Skapa serie', 'at-plain')}</div>
        ${edit ? '<small id="atReplacement"></small>' : selected ? '<small>Låsta, länkade och upprepade lager bevaras. Förslaget läggs till som en kopia.</small>' : ''}
        </div>
      </div>`;
    actions.innerHTML =
      action('continue', 'ArrowRight', 'Fortsätt', 'primary ts-button', 'hidden') +
      (state.previous ? action('revert', 'Undo2', 'Föregående', 'at-text') : '') +
      (edit ? action('add', 'CopyPlus', 'Lägg till kopia', 'at-plain') : '') +
      action(
        edit ? 'replace' : 'add',
        edit ? 'Check' : 'Plus',
        edit ? 'Ersätt markerat' : 'Lägg på canvas',
        'primary ts-button',
        'data-apply'
      );
    syncModelButtons();
    refreshForm(true);
    showRoute();
  }
  function refreshForm(list = false, announce = true) {
    const r = state.recipe;
    if (!$('#atArt')) return;
    if ($('#atWork').hidden) return;
    const btn = $('[data-apply]');
    try {
      const d = designFor(r);
      if ($('#atReplacement')) {
        $('#atReplacement').textContent =
          'Ersätt markerat ändrar lagret från ' +
          decimal4(Math.round(old.w * 10) / 10) +
          ' mm · ' +
          old.ss +
          ' till ' +
          decimal4(Math.round(d.width * 10) / 10) +
          ' mm · ' +
          r.ss +
          '. Manuella stenändringar försvinner. Välj Lägg till kopia för att behålla originalet.';
      }
      const sparse = r.budget / (r.pair ? 2 : 1) < 75 || d.width / (d.hole + gap20) / (r.pair ? 2 : 1) < 13;
      $('#atName').textContent = title(r);
      $('#atWork').classList.toggle('at-flat', state.flat);
      $('[data-at="view"] span').textContent = state.flat ? 'Visa strass' : 'Visa hål';
      $('#atCount').textContent =
        `${fmt(d.stones.length)} stenar · ${r.ss} · ${decimal4(Math.round(d.width * 10) / 10)} × ${decimal4(Math.round(d.height * 10) / 10)} mm`;
      drawAtelier($('#atArt'), r, d, state.flat);
      const variants = A.variations({ ...r, seed: state.batch });
      const thumbs = $('#atThumbs');
      const pos = variants.findIndex((v) => v.seed === r.seed);
      $('#atIndex').textContent = pos + 1 + ' av ' + variants.length;
      $('#atArt').setAttribute(
        'aria-label',
        title(r) +
          ' · ' +
          (r.pair ? 'spegelpar' : 'ett motiv') +
          ' · ' +
          A.decor[r.decoration] +
          ' · ' +
          $('#atCount').textContent
      );
      if (list) {
        thumbs.innerHTML = variants
          .map(
            (v, i) =>
              `<button data-at="variant-${i}" aria-label="Variant ${i + 1}"><canvas></canvas></button>`
          )
          .join('');
        variants.forEach((v, i) => {
          const item = thumbs.children[i],
            design = designFor(v);
          const desc =
            'Variant ' +
            (i + 1) +
            ' av ' +
            variants.length +
            ' · ' +
            title(v) +
            ' · ' +
            A.fills[v.fill] +
            ' · ' +
            fmt(design.stones.length) +
            ' stenar · ' +
            decimal4(Math.round(design.width * 10) / 10) +
            ' × ' +
            decimal4(Math.round(design.height * 10) / 10) +
            ' mm';
          item.setAttribute('aria-label', desc);
          item.title = desc;
          drawAtelier(item.firstChild, v, design);
        });
      }
      variants.forEach((v, i) => thumbs.children[i].setAttribute('aria-pressed', String(v.seed === r.seed)));
      btn.disabled = !d.stones.length;
      if (announce)
        status(
          sparse
            ? 'För mer detaljer, prova mindre stenar eller högre stenbudget.'
            : 'Förhandsvisning · ' +
                (hole20(r.ss).ok ? 'Uppmätt hål ' : 'Standardhål ') +
                decimal4(d.hole) +
                ' mm'
        );
    } catch {
      btn.disabled = true;
      status('Förslaget ryms inte. Ändra bredd eller stenstorlek.', true);
    }
  }

  function freePicture(prompt, fromWord = null) {
    let invalid = '';
    const preset = {};
    state.imageLocks = {};
    state.artRecipe = imageBase();
    if (state.tab === 'form' || (state.tab === 'text' && prompt)) {
      // Expose dimensions immediately, also on a Mac without a language model.
      try {
        state.artRecipe = A.applyIdea(state.artRecipe, {}, prompt, true);
        if (fromWord) {
          const unsupported = [];
          if (Object.hasOwn(A.sizes, fromWord.ss)) preset.ss = fromWord.ss;
          else unsupported.push(fromWord.ss);
          if (fromWord.width) {
            const width = Number(fromWord.width);
            if (Number.isInteger(width) && width >= 40 && width <= A.imageLimits.width) preset.width = width;
            else unsupported.push(fromWord.width + ' mm');
          }
          if (fromWord.budget) {
            const budget = Number(fromWord.budget);
            if (Number.isInteger(budget) && budget >= 40 && budget <= A.imageLimits.budget) preset.budget = budget;
            else unsupported.push(fromWord.budget + ' stenar');
          }
          state.artRecipe = { ...state.artRecipe, ...preset };
          if (unsupported.length) invalid = 'AI-bild stöder inte ' + unsupported.join(', ') + '.';
        }
      } catch (error) {
        invalid = error.message;
      }
      state.prompt = '';
    }
    state.ref = state.generated = state.imageSeed = null;
    state.strength = 55;
    state.artText = '';
    state.artPrompt = prompt;
    state.artParsed = invalid ? '' : prompt;
    state.artOverrides = preset;
    if (!invalid) rememberImageChoices(prompt);
    state.translation = null;
    state.render = 'free';
    state.fixedSeed = state.useStyle = false;
    switchTab('image');
    $('#atArtIdea').focus();
    if (invalid) return status(invalid + ' Beskrivningen finns kvar. Justera måtten innan du fortsätter.');
    if (state.history.length)
      status('De senaste förslagen finns kvar tills du laddar om. Spara dina favoriter i Samlingar.');
  }
  const imageIdeas = [
    [
      'Ballonghund',
      'A single twisted balloon animal shaped like a dog in side view, sculpted entirely from round twisted balloon segments, isolated on white',
    ],
    [
      'Alien',
      'A cute alien face with huge almond eyes and a tilted planet ring, bold high contrast Y2K sticker on white',
    ],
    [
      'Ros',
      'A single open rose with two curved thorny leaves and a long satin ribbon tied in a bow, bold tattoo flash on white',
    ],
  ];
  function rememberImageChoices(prompt) {
    const changes = A.dimensionChanges(prompt, state.artRecipe);
    for (const key of ['width', 'budget']) {
      if (Object.hasOwn(changes, key) || Object.hasOwn(state.artOverrides, key)) state.imageLocks[key] = true;
    }
  }
  async function imageRatio(source) {
    // The reference is padded to a square for the model. Measure the same
    // cropped area the importer uses to recover the subject's proportions.
    const image = await decode(source);
    const ratio = window.studioImageMask4(image)?.ratio;
    return Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  }
  function fitPicture(r, ratio) {
    const layout = sizeImage(ratio, r.ss, state.imageLocks.width ? r.width : undefined);
    return { ...r, width: layout.width, budget: state.imageLocks.budget ? r.budget : layout.budget };
  }
  function currentImageRatio() {
    return state.generated ? state.imageRatio : state.ref ? state.refRatio : 1;
  }
  function originalSettings() {
    // An AI variation and its source may have very different proportions.
    // Preserve manual choices for both, but fit each automatic size separately.
    return state.generated ? fitPicture(state.artRecipe, state.refRatio) : state.artRecipe;
  }
  function imageEstimate() {
    const r = state.artRecipe;
    const describe = (ratio, recipe) => {
      const { width, height, sheets } = sizeImage(ratio, recipe.ss, recipe.width);
      if (height < 1 || height > A.imageLimits.width)
        return 'Höjden måste vara mellan 1 och 1 200 mm. Ändra bredden eller beskär bilden.';
      return width + ' × ' + decimal4(Math.round(height * 10) / 10) + ' mm · ca ' + sheets +
        ' ark · ' + recipe.ss + ' · max ' + fmt(recipe.budget) + ' stenar';
    };
    const ratio = currentImageRatio();
    const { width, fit, detail } = sizeImage(ratio, r.ss, r.width);
    $('#atSheetEstimate').textContent = describe(ratio, r);
    if (state.ref) {
      const source = state.generated ? 'Originalet · ' + describe(state.refRatio, originalSettings()) + '. ' : '';
      $('#atRefHelp').textContent = source + 'Gör en mall direkt utan AI. Bildbeskrivning och stil gäller den nya AI-bilden.';
    }
    for (const [key, target] of [['fit-image', fit], ['detail-image', detail]]) {
      const button = $('[data-at="' + key + '"]');
      button.disabled = target < 40;
      button.setAttribute('aria-pressed', String(width === target));
    }
  }
  function imageHint() {
    const exact = !!A.typeRequest(state.artPrompt);
    $('#atExact').hidden = !exact;
    $('[data-at="generate"] span').textContent = state.ref || state.generated ? 'Skapa ny AI-bild' : 'Skapa AI-bild';
    $('#atRenderHint').textContent = {
      free: 'Inga stiltillägg. Beskriv själv motiv, färg, bakgrund och känsla. Tydlig kontrast gör det enklare att lägga stenar.',
      stencil: 'En svart silhuett på vitt. Passar fyllda motiv och tydliga former.',
      line: 'Svarta linjer med öppna ytor. Passar konturer med färre stenar.',
      engraving: 'Tät svart skraffering och ljusa detaljer. Prova mindre stenar för att fånga detaljerna.',
      patch: 'Klara färgfält och kraftiga kanter på vit bakgrund. Granska färgerna vid konverteringen.',
    }[state.render];
  }
  function imageTab() {
    if (!state.artRecipe) {
      state.artRecipe = imageBase();
      state.artPrompt = state.prompt.trim();
    }
    const picture = state.generated || state.ref;
    root.innerHTML = `<div class="at-main"><div class="at-source">
      ${
        picture
          ? artImg(picture, state.generated ? 'Bild från Draw Things' : 'Vald referens')
          : `<div class="at-empty">${I('ImagePlus')}<h3>Från idé till strass</h3>
         <p>Beskriv bilden eller välj ett foto. Rita på din Mac med Draw Things och gör sedan bilden till stenar. Du kan även använda fotot direkt.</p>
         <div class="at-quick">${imageIdeas.map(([label], i) => action('idea-' + i, 'Sparkle', label, 'at-plain')).join('')}</div>
         ${action('browse', 'Upload', 'Välj referens', 'at-text')}</div>`
      }</div>
      <div class="at-drafts">
        <div class="at-sheet" role="group" aria-label="Bildstorlek och uppskattat antal skärark">
          <div class="at-quick">
            ${action('fit-image', 'Ruler', 'Ett ark', 'at-plain')}
            ${action('detail-image', 'Sparkles', 'Mer detalj · 1,5×', 'at-plain')}
          </div>
          <small id="atSheetEstimate" aria-live="polite"></small>
        </div>
      ${
        picture
          ? `<div class="at-row"><strong id="atImageSize">${state.generated ? 'AI-bild' : 'Originalbild'}</strong>
      ${state.generated ? action('save-image', 'Heart', 'Spara bild', 'at-plain') + action('reuse', 'RefreshCw', 'Använd som referens', 'at-plain') : ''}</div>`
          : ''
      }
      ${
        state.history.length > (state.generated ? 1 : 0)
          ? `<div class="at-recent"><small>Senast ritade<br>i fliken</small>${state.history
              .map(
                (item, i) =>
                  `<button type="button" class="at-plain" data-at="history-${i}" aria-pressed="${state.generated === item.image}" title="${e(item.prompt)}">${artImg(item.image, 'Bildförslag ' + (i + 1))}</button>`
              )
              .join('')}</div>`
          : ''
      }
      </div>
      </div>
      <div class="at-settings">
        <div class="at-row"><label for="atArtIdea">Bildbeskrivning</label>${action('free', 'PenLine', 'Börja fritt', 'at-text')}</div>
        <textarea rows="3" id="atArtIdea" maxlength="600" placeholder="${state.ref ? 'Beskriv en ny variant (valfritt)' : 'Lämna tomt för exemplet Ballonghund'}">${e(state.artPrompt)}</textarea>
        ${state.ref ? '<small id="atRefHelp"></small>' : ''}
        <div class="at-row">
          ${action('from-form', 'WandSparkles', 'Från formen', 'at-text')}
          ${
            state.translation
              ? action('original', 'Undo2', 'Originaltext', 'at-tint')
              : action('translate', 'Sparkles', 'Översätt med AI', 'at-tint', 'data-needs="text"')
          }</div>
        <div id="atExact" hidden>
          <small>Bildmodellen kan stava fel. Skapa ett eget textlager för exakt stavning.</small>
          ${action('exact', 'Type', 'Öppna i Strasstext', 'at-tint')}
        </div>
        <small>Översättning är valfri. Ollama gör din beskrivning till engelska och läser av mått. Du kan ändra texten innan du ritar.</small>
        <label>Bildstil<select id="atRender">${options(
          {
            free: 'Ingen · helt fritt',
            stencil: 'Silhuett',
            line: 'Linjekonst',
            engraving: 'Gravyr',
            patch: 'Färgstarkt märke',
          },
          state.render
        )}</select></label>
        <small id="atRenderHint"></small>
        ${styleLine()}
        ${state.imageSeed === null ? '' : `<label class="at-check"><input id="atLockSeed" type="checkbox" ${state.fixedSeed ? 'checked' : ''}>Behåll slumpfrö ${state.imageSeed}</label>`}
        <section class="at-reference">
          <div class="at-row"><b>Referensbild</b>${action('browse', 'ImagePlus', state.ref ? 'Byt' : 'Välj bild', 'at-plain')}</div>
          ${
            state.ref
              ? `<div class="at-row">${artImg(state.ref, 'Referens för nästa bild')}
          ${action('save-ref', 'Heart', 'Spara', 'at-text')}${action('remove-ref', 'X', 'Ta bort', 'at-text')}</div>
          <label>Förändring av referens<select id="atStrength">${options({ 30: 'Liten', 55: 'Balanserad', 80: 'Stor' }, String(state.strength))}</select></label>
          `
              : '<small>Valfritt · PNG, JPG eller WebP upp till 12 MB.</small>'
          }
          <input type="file" id="atFile" hidden accept="image/png,image/jpeg,image/webp">
        </section>
        <div class="at-physical">
          ${number('width', 'Bredd (mm)', 40, A.imageLimits.width)}
          ${input('ss', 'Stenstorlek', A.sizes)}
          ${number('budget', 'Max stenar', 40, A.imageLimits.budget)}
        </div>
        <small>SDXL körs på datorn. När du lägger till motivet följer bilden med i projektfilen och eventuell projektsynk.</small>
      </div>`;
    // The footer stays in the dialog grid while either panel scrolls. Keep
    // the direct, offline conversion separate from model-dependent actions.
    actions.innerHTML =
      action('generate', 'WandSparkles', 'Skapa AI-bild', picture ? 'at-tint' : 'primary ts-button', 'data-needs="image"') +
      (state.generated ? action('convert', 'ArrowRight', 'AI-bild till strass', state.ref ? 'outline' : 'primary ts-button') : '') +
      (state.ref ? action('convert-ref', 'ArrowRight', 'Skapa strassmall av originalet', 'primary ts-button', 'aria-describedby="atRefHelp"') : '');
    imageHint();
    imageEstimate();
    syncModelButtons();
    status(
      state.ref ? 'Originalet kan bli en strassmall direkt utan AI.' :
      state.generated ? 'Du kan spara bilden innan du gör fler förslag.' : 'Draw Things ritar på din Mac. Första bilden kan ta en stund.'
    );
  }
  function editImageSetting(key, value) {
    state.artRecipe = { ...state.artRecipe, pair: false, [key]: value };
    // Override only the field that was edited. Other measurements in a new
    // description still need parsing, even when skipping the translation step.
    state.artOverrides[key] = value;
    if (key !== 'ss') state.imageLocks[key] = true;
    if (!state.imageLocks.budget) {
      state.artRecipe.budget = sizeImage(currentImageRatio(), state.artRecipe.ss, state.artRecipe.width).budget;
      $('[data-option="budget"]').value = String(state.artRecipe.budget);
    }
    const { width, ss, budget } = state.artRecipe;
    imageEstimate();
    status(width + ' mm · ' + ss + ' · högst ' + fmt(budget) + ' stenar.');
  }
  async function convertImage(reference = false) {
    const source = reference ? state.ref : state.generated;
    if (!source || reading) return;
    converting = true;
    const isCurrent = () => live() && state.tab === 'image';
    try {
      const blob = await (await fetch(source)).blob();
      if (!isCurrent()) return;
      const file = new File([blob], reference ? 'Ateljé · Referens.png' : 'Ateljé · AI-bild.png', {
        type: 'image/png',
      });
      const { width, ss, budget } = reference ? originalSettings() : state.artRecipe;
      await loadImage(file, {
        width,
        ss,
        budget,
        outline: !reference && (state.render === 'line' || /kontur|outline|line art|linjeteckning|linjetecknat/i.test(state.artPrompt + ' ' + state.artText)),
        isCurrent,
        onReady: () => session.abort(),
        onApply: inStudio,
        onCancel: () => openAtelier(start, null, 'image'),
      });
    } finally {
      converting = false;
    }
  }
  function cards() {
    const list = entries.filter((a) => a.type !== 'profile');
    const groups = [...new Set(list.map((a) => a.album))];
    if (!groups.includes(state.filter)) state.filter = '';
    const shown = list.filter((a) => !state.filter || a.album === state.filter);
    const imageCard = (a) => a.type !== 'design';
    const html = shown
      .map((a) => {
        const idx = e(a.id);
        return `<article class="at-card"><button data-at="open-${idx}">
      ${imageCard(a) ? artImg(a.image, a.type === 'image' ? 'AI-bild' : 'Referens') : '<canvas aria-hidden="true"></canvas>'}
      <strong>${e(a.name)}</strong><small>${e(a.album)} · ${imageCard(a) ? (a.type === 'image' ? 'AI-bild' : 'Referens') : a.recipe.ss}</small></button>
      ${action('remove-' + idx, 'Trash2', '', 'at-remove', 'aria-label="Ta bort ' + e(a.name) + '" title="Ta bort från samlingen"')}</article>`;
      })
      .join('');
    root.innerHTML = `<div class="at-album"><div class="at-row">
        <label>Visa samling<select id="atFilter"><option value="">Alla (${list.length})</option>${groups.map((g) => `<option ${state.filter === g ? 'selected' : ''} value="${e(g)}">${e(g)}</option>`).join('')}</select></label>
        <small>${shown.length} sparade</small></div>
        <div class="at-cards">${
          html ||
          `<div class="at-empty">${I('Heart')}<h3>Din första samling</h3>
          <p>Välj Spara favorit vid ett motiv, spara en referensbild eller skapa sex matchande motiv på en gång.</p>
          ${action('tab-form', 'WandSparkles', 'Skapa motiv', 'at-plain')}</div>`
        }</div></div>
      <div class="at-settings">
        <section class="at-folder"><label>Samling för nya favoriter<input list="atFolders" id="atAlbum" type="text" maxlength="44" value="${e(state.album)}"></label>
          <datalist id="atFolders">${groups.map((g) => `<option value="${e(g)}"></option>`).join('')}</datalist>
          <small>Skriv ett nytt namn eller välj en befintlig samling.</small>
          ${action('series', 'FolderPlus', 'Skapa serie med sex motiv', 'at-plain')}</section>
        <section class="at-style">
        <h3>Min stil</h3>
        <small>Stil, färg, dekor, fyllning, vingar och detaljer används vid start. Du behåller motiv, mått, stenstorlek och maxantal.</small>
        <div class="at-row"><canvas id="atStylePreview"></canvas>
        <div><b>${profile ? e(title(profile.recipe)) : 'Spara din första stil'}</b>
        <small>${profile ? A.hues[profile.recipe.hue][0] + ' · ' + A.fills[profile.recipe.fill] : 'Utgå från motivet du har valt.'}</small></div></div>
        <label>Stilord<textarea id="atNote" maxlength="150" rows="2" placeholder="90-tal, vassa linjer, feminin punk">${e(styleText)}</textarea></label>
        <small>${e(title(state.recipe))} · ${A.hues[state.recipe.hue][0]} · ${A.fills[state.recipe.fill]}</small>
        ${action('save-style', 'Save', profile ? 'Spara ny stil från motivet' : 'Spara stil från motivet', 'at-tint')}
        ${profile ? '<div class="at-row">' + action('use-style', 'Check', 'Använd stil', 'at-plain') + action('del-style', 'Trash2', 'Radera', 'at-text') + '</div>' : ''}
        </section>
        ${atelierBackupPanel({ action, entries, incoming, album: state.filter, hasStyle: !!profile })}
      </div>`;
    for (const b of $$('.at-card canvas')) {
      const r = entries.find((x) => x.id === b.parentElement.dataset.at.slice(5)).recipe;
      drawAtelier(b, r, designFor(r));
    }
    const p = profile?.recipe || state.recipe;
    drawAtelier($('#atStylePreview'), p, designFor(p));
    actions.innerHTML =
      (lastDeleted ? action('recover', 'Undo2', 'Ångra borttagning', 'at-plain') : '') +
      action('transfer', 'Download', 'Flytta samlingar', 'at-plain');
    status('Sparas i den här webbläsaren. Flytta samlingar med en separat fil.');
  }
  function setEntries(list) {
    entries = list;
    profile = entries.find((x) => x.type === 'profile');
  }
  async function savePieces(add, remove = [], restoring = false) {
    if (!ready) throw Error('Lagring är inte tillgänglig. Öppna studion i ett vanligt webbläsarfönster.');
    try {
      const changed = await atelierCollection(add, remove, restoring);
      if (!live()) return false;
      setEntries(changed);
      return true;
    } catch {
      throw Error('Inget sparades. Kontrollera ledigt utrymme och webbläsarens lagring.');
    }
  }
  const piece = (type, name, recipe = state.recipe) => ({
    id: uid(),
    type,
    name,
    album: state.album.trim() || localGroup,
    recipe,
    saved: Date.now(),
  });
  async function saveAction(key) {
    if (key === 'save-style') {
      if (!(await savePieces([{ ...piece('profile', 'Min stil'), id: 'style', text: styleText.trim() }])))
        return;
      state.useStyle = true;
      lastDeleted = null;
      cards();
      status('Stilen är sparad och används i nya AI-förslag.');
    } else if (key === 'do-series') {
      const name = $('#atSeriesName').value;
      if (!name.trim()) return status('Ange ett namn på serien.', true);
      if (!name?.trim() || !live()) return;
      const album = name.trim().slice(0, 44);
      const group = A.makeSeries(state.recipe).map((recipe, i) => ({
        ...piece('design', title(recipe), recipe),
        album,
        saved: Date.now() + 6 - i,
      }));
      if (!(await savePieces(group))) return;
      state.filter = state.album = album;
      switchTab('saved');
      status('Sex matchande motiv sparades i ' + album + '. Välj ett för att redigera det.');
    } else if (key === 'del-style' || key.startsWith('remove-')) {
      const deleted = key === 'del-style' ? profile : entries.find((x) => x.id === key.slice(7));
      if (!deleted || !(await savePieces([], [deleted.id]))) return;
      lastDeleted = deleted;
      if (key === 'del-style') styleText = '';
      cards();
      status('Borttaget. Du kan ångra här.');
    } else if (key === 'recover' && lastDeleted) {
      if (!(await savePieces([lastDeleted]))) return;
      state.filter = lastDeleted.album;
      if (lastDeleted.type === 'profile') styleText = lastDeleted.text;
      lastDeleted = null;
      cards();
      status('Återställt.');
    } else {
      const ref = key === 'save-ref';
      const cached =
        key === 'save'
          ? piece('design', title(state.recipe))
          : {
              ...piece(
                ref ? 'reference' : 'image',
                ref ? 'Min referens' : state.artText.slice(0, 46) || 'AI-bild',
                ref ? originalSettings() : state.artRecipe
              ),
              image: ref ? state.ref : state.generated,
              text: ref ? '' : state.artText,
            };
      if (!(await savePieces([cached]))) return;
      state.filter = cached.album;
      status('Sparat i ' + cached.album + '. Öppna Samlingar för att se det.');
    }
  }
  async function transfer(key) {
    if (key === 'import') return $('#atImport').click();
    if (key === 'cancel-import') {
      incoming = null;
      cards();
      $('#atTransfer [data-at="import"]').focus();
      return;
    }
    const allow = Object.fromEntries($$('[data-private]').map((el) => [el.dataset.private, el.checked]));
    if (key === 'export') {
      const list = entries.filter((p) => p.type === 'profile' || !state.filter || p.album === state.filter);
      const data = atelierTransfer.exportPieces(list, allow);
      download(data, 'application/json', '.atelje.json', 'Mina samlingar');
      status('Kontrollera att samlingsfilen har hämtats.');
    } else if (incoming) {
      const plan = atelierTransfer.planRestore(entries, incoming, allow);
      if (!plan.added.length)
        return status(
          plan.skipped ? 'Alla valda poster finns redan i samlingarna.' : 'Välj vad du vill läsa in.',
          true
        );
      await checkAtelierImages(plan.added, session.signal);
      if (!live() || !(await savePieces(plan.added, [], true))) return;
      lastDeleted = incoming = null;
      state.filter = '';
      if (allow.profile) styleText = profile?.text || '';
      cards();
      $('#atFilter').focus();
      status('Inlästa poster · ' + plan.added.length + ' · Redan sparade · ' + plan.skipped);
    }
  }
  function applySavedStyle() {
    if (!profile) return;
    state.prompt = '';
    state.previous = state.recipe;
    setRecipe(atelierTransfer.withStyle(state.recipe, profile.recipe));
    switchTab('form');
  }
  function switchTab(tab) {
    incoming = null;
    referenceTicket++;
    reading = false;
    state.tab = tab;
    root.scrollTop = 0;
    for (const b of $$('#atTabList button'))
      b.setAttribute('aria-pressed', String(b.dataset.at === 'tab-' + tab));
    root.dataset.tab = tab;
    if (tab === 'image') imageTab();
    else if (tab === 'text') wordTab();
    else if (tab === 'saved') cards();
    else form();
    showAvailability();
  }
  function syncModelButtons() {
    for (const b of $$('[data-needs]')) b.disabled = reading || !available[b.dataset.needs];
    for (const b of $$('[data-at="convert-ref"], [data-at="convert"]')) b.disabled = reading || converting;
  }
  function showAvailability() {
    showRoute();
    const flags = [available.text ? 'Ollama' : '', available.image ? 'Draw Things' : ''].filter(Boolean);
    const remote = loaded && !flags.length && (!localAtelier || window.parent.location.port !== '3031');
    $('#atMachine').innerHTML = remote
      ? '<a href="http://localhost:3031/rhinestone?tool=atelier&amp;mode=' + state.tab + '" target="_blank" rel="noopener noreferrer">' +
        I('ExternalLink') +
        'Öppna lokala studion</a>'
      : I('HardDrive') +
        '<span>' +
        (!loaded
          ? 'Kontrollerar modeller…'
          : flags.length
            ? flags.join(' + ') + ' · Lokalt'
            : 'Lokalt · AI avstängd') +
        '</span>' +
        (loaded && (retryNeeded || flags.length < 2)
          ? action('retry', 'RefreshCw', 'Kontrollera igen', 'at-text')
          : '');
    syncModelButtons();
    if (
      !active &&
      !statusLine.classList.contains('at-error') &&
      loaded &&
      (state.tab === 'form' || (state.tab === 'image' && !state.ref && !state.generated)) &&
      !available[state.tab === 'form' ? 'text' : 'image']
    ) {
      status(
        remote
          ? 'AI körs i den lokala studion på din Mac. Flytta arbetet via Projekt → Spara projektfil och Öppna projektfil.'
          : 'Starta om den lokala studion och välj Kontrollera igen. Former och Strasstext fungerar även utan AI.'
      );
    }
  }

  function applyPlan(r, prompt) {
    state.previous = state.recipe;
    setRecipe(r);
    state.suggestion = prompt ? { prompt, recipe: state.recipe } : null;
    form();
    status(
      (r.pair ? 'Spegelpar' : 'Enkelt motiv') +
        ' · ' +
        (r.decoration === 'none' ? 'Utan dekor' : A.decor[r.decoration]) +
        ' · ' +
        r.width +
        ' mm · ' +
        r.ss +
        ' · högst ' +
        fmt(r.budget) +
        ' stenar.'
    );
  }
  async function generate(key) {
    const image = key === 'generate',
      translate = key === 'translate';
    let prompt = (state.tab === 'form' ? state.prompt : state.artPrompt).trim();
    if (image && !prompt) {
      prompt = state.ref
        ? 'A variation of the original reference image, preserving its main subject'
        : imageIdeas[0][1];
      state.artPrompt = $('#atArtIdea').value = prompt;
      imageHint();
    }
    if (!prompt) return status('Beskriv din idé först.', true);
    if (key === 'interpret') {
      const choice = A.ideaMode(prompt, state.recipe);
      if (choice === 'text') return fromWords(A.typeRequest(prompt));
      if (choice === 'image') return freePicture(prompt);
    }
    const baseRecipe = state.tab === 'image' ? { ...settings(), pair: false } : settings();
    const parseText = !image || state.artParsed !== prompt;
    const interpret = (reply) => {
      const r = A.applyIdea(baseRecipe, reply, prompt, state.tab === 'image');
      return state.tab === 'image' ? { ...r, ...state.artOverrides } : r;
    };
    const proposed = parseText ? interpret({}) : baseRecipe;
    if (key === 'interpret' && !available.text) return applyPlan(proposed);
    const ctrl = new AbortController();
    active = ctrl;
    const before = actions.innerHTML;
    const cancel = () => ctrl.abort();
    session.signal.addEventListener('abort', cancel, { once: true });
    root.inert = $('#atTabList').inert = true;
    actions.innerHTML = action('cancel', 'X', 'Avbryt', 'at-plain');
    $('[data-at="cancel"]').focus();
    const since = performance.now();
    const tick = () =>
      status(
        (image ? 'Draw Things ritar på din Mac' : 'Ollama tolkar idén') +
          ' · ' +
          Math.floor((performance.now() - since) / 1000) +
          ' s'
      );
    tick();
    const timer = setInterval(tick, 1000);
    const personal =
      profile && state.useStyle
        ? [
            profile.recipe.style === 'none' ? '' : profile.recipe.style,
            profile.recipe.hue,
            profile.recipe.decoration === 'none' ? '' : profile.recipe.decoration,
            profile.recipe.fill,
            profile.text,
          ]
            .filter(Boolean)
            .join(', ')
            .slice(0, 300)
        : '';
    try {
      const data = image
        ? {
            imagePrompt: prompt + (personal ? ', ' + personal : ''),
            seed:
              state.fixedSeed && state.imageSeed !== null
                ? state.imageSeed
                : crypto.getRandomValues(new Uint32Array(1))[0],
            render: state.render,
            strength: state.strength,
            reference: state.ref,
          }
        : { prompt, recipe: baseRecipe, profile: personal, imageOnly: translate };
      const result = await localCommandAtelier(image ? 'image' : 'text', data, ctrl.signal);
      if (!live() || ctrl.signal.aborted) return;
      retryNeeded = false;
      if (image) {
        if (!A.validImage(result.image)) throw Error('Modellen gav ingen bild. Prova igen.');
        const ratio = await imageRatio(result.image);
        if (!live() || ctrl.signal.aborted) return;
        rememberImageChoices(prompt);
        state.imageRatio = ratio;
        state.generated = result.image;
        state.imageSeed = data.seed;
        state.artText = prompt;
        state.artRecipe = fitPicture(proposed, ratio);
        // Bounded in-memory comparisons only. Persistent images still require
        // an explicit save and remain opt-in for collection transfer.
        state.history.unshift({
          image: result.image,
          prompt,
          recipe: state.artRecipe,
          reference: state.ref,
          imageRatio: ratio,
          refRatio: state.refRatio,
          locks: { ...state.imageLocks },
          seed: data.seed,
          render: data.render,
          strength: data.strength,
        });
        if (state.history.length > 4) state.history.pop();
        state.artParsed = prompt;
        state.artOverrides = {};
        imageTab();
      } else if (translate) {
        state.translation = {
          prompt,
          recipe: state.artRecipe,
          overrides: state.artOverrides,
          parsed: state.artParsed,
        };
        rememberImageChoices(prompt);
        state.artRecipe = interpret(result.recipe);
        state.artOverrides = {};
        state.artPrompt = state.artParsed = result.imagePrompt;
        imageTab();
        const { width, ss, budget } = state.artRecipe;
        status('Granska bildtexten · ' + width + ' mm · ' + ss + ' · högst ' + fmt(budget) + ' stenar.');
      } else {
        const r = A.applyIdea(state.recipe, result.recipe, prompt);
        applyPlan(r, result.imagePrompt);
      }
    } catch (error) {
      if (!live()) return;
      actions.innerHTML = before;
      if (
        !ctrl.signal.aborted &&
        (error.http === 408 ||
          error.http >= 500 ||
          error instanceof TypeError ||
          error instanceof SyntaxError)
      ) {
        retryNeeded = true;
        if (error.http === 503 || !error.http) available[image ? 'image' : 'text'] = false;
        void poll(false);
      }
      status(
        ctrl.signal.aborted
          ? 'Avbrutet. Ditt förslag finns kvar.'
          : error instanceof SyntaxError || error instanceof TypeError
            ? 'Kontrollera att den lokala studion körs.'
            : error.message,
        true
      );
    } finally {
      clearInterval(timer);
      session.signal.removeEventListener('abort', cancel);
      if (live()) {
        root.inert = $('#atTabList').inert = false;
        active = null;
        showAvailability();
        $dialog.querySelector('[data-at="' + key + '"]')?.focus({ preventScroll: true });
      }
    }
  }
  async function act(key) {
    if (key === 'motif-search') {
      const term = $('[data-at="motif-search"]').dataset.term;
      if (!term) return;
      $dialog.close();
      resetCollections();
      favOnly = false;
      cat = '';
      search = term;
      panel = 'library';
      render();
      return;
    }
    if (key === 'cancel') return active?.abort();
    if (active || saving || converting) return;
    if (reading && !key.startsWith('tab-') && !['remove-ref', 'browse'].includes(key)) return;
    const r = state.recipe;
    const bad = root.querySelector('input[data-option]:invalid:not([hidden] *)');
    if (bad && !['retry', 'view', 'skip-series'].includes(key)) {
      bad.focus();
      bad.reportValidity();
      return status(
        (bad.dataset.option === 'width' ? 'Bredd i mm' : 'Max stenar') +
          ' · ange ett heltal mellan ' +
          bad.min +
          ' och ' +
          bad.max +
          '.',
        true
      );
    }
    if (key.startsWith('tab-')) return switchTab(key.slice(4));
    if (key === 'continue') return generate('interpret');
    if (key === 'return-form') {
      state.prompt = '';
      $('#atIdea').value = '';
      showRoute();
      return $('#atIdea').focus();
    }
    if (key === 'word-add') return addWord();
    if (key === 'form-image' || key === 'word-image') {
      // Keep an existing reference, prompt, translation or AI result intact.
      if (!state.artPrompt && !state.ref && !state.generated) {
        state.artPrompt = key === 'form-image' ? state.prompt.trim() : '';
        state.artRecipe ??= imageBase();
        state.render = 'free';
      }
      switchTab('image');
      return $('#atArtIdea').focus();
    }
    if (key === 'fit-image' || key === 'detail-image') {
      const ratio = currentImageRatio();
      const layout = sizeImage(ratio, state.artRecipe.ss);
      const width = key === 'fit-image' ? layout.fit : layout.detail;
      if (width < 40) return status('Beskär bilden för att få plats på arket.', true);
      state.imageLocks.width = true;
      state.artRecipe = fitPicture({ ...state.artRecipe, width }, ratio);
      state.artOverrides.width = width;
      $('[data-option="width"]').value = String(width);
      $('[data-option="budget"]').value = String(state.artRecipe.budget);
      imageEstimate();
      return status('Antalet ark är ungefärligt. Kontrollera uppdelningen i Produktion.');
    }
    if (key === 'free') return freePicture('');
    if (key.startsWith('idea-')) {
      state.artPrompt = imageIdeas[+key.slice(5)][1];
      state.artOverrides = {};
      state.translation = null;
      imageTab();
      return $('#atArtIdea').focus();
    }
    if (key.startsWith('history-')) {
      const item = state.history[+key.slice(8)];
      if (!item) return;
      state.generated = item.image;
      state.artPrompt = state.artText = state.artParsed = item.prompt;
      state.artRecipe = item.recipe;
      state.imageLocks = { ...item.locks };
      state.imageRatio = item.imageRatio;
      state.refRatio = item.refRatio;
      state.ref = item.reference;
      state.imageSeed = item.seed;
      state.render = item.render;
      state.strength = item.strength;
      state.artOverrides = {};
      state.translation = null;
      return imageTab();
    }
    if (key === 'exact') return fromWords(A.typeRequest(state.artPrompt));
    if (key === 'original' && state.translation) {
      state.artPrompt = state.translation.prompt;
      state.artRecipe = state.translation.recipe;
      state.artOverrides = state.translation.overrides;
      state.artParsed = state.translation.parsed;
      state.translation = null;
      imageTab();
      $('#atArtIdea').focus();
      return;
    }
    if (state.tab === 'text' && key !== 'retry') {
      const w = state.word;
      if (key === 'view') state.flat = !state.flat;
      if (key === 'caps') w.text = w.text.toUpperCase();
      if (key === 'illustrate' && w.illustration) return freePicture(w.illustration,w);
      if (key === 'word-habibi') {
        w.text = 'Habibi';
        $('#atWord').value = w.text;
        refreshWord();
        $('#atWord').focus({ preventScroll: true });
        return $('#atWord').select();
      }
      if (key === 'word-example') {
        const words = ['Habibi', 'Love ♥', 'Åsa', '1999'];
        w.text = words[(words.indexOf(w.text) + 1) % words.length];
      }
      if (key === 'word-min') w.width = String(wordPlan().min);
      if (key === 'word-auto') w.width = '';
      if (key.startsWith('face-')) w.font = key.slice(5);
      if (key.startsWith('hue-')) {
        w.hue = key.slice(4);
        for (const b of $$('.at-swatch')) b.setAttribute('aria-pressed', String(b.dataset.at === key));
      }
      for (const t of $$('[data-word]')) t.value = String(w[t.dataset.word]);
      return refreshWord();
    }
    if (['generate', 'translate', 'interpret'].includes(key)) return generate(key);
    if (['add', 'replace'].includes(key)) return commit(key === 'replace');
    if (key === 'example') {
      const ideas = [
        'En tribal fjäril med spetsiga vingar, max 250 SS10',
        'En rosa rosett med hjärtan, 95 mm',
        'Gotisk dödskalle i silver, 140 mm',
        'En guldfärgad planet i minimalistisk stil',
        'Två fjärilar, 12 cm, max 300 stenar',
        'En text där det står Habibi i ett bold typsnitt',
        'En ballonghund med stjärnor och hjärtan',
      ];
      state.prompt = ideas[(ideas.indexOf(state.prompt) + 1) % ideas.length];
      $('#atIdea').value = state.prompt;
      showRoute();
      $('#atIdea').focus();
      return;
    }
    if (key === 'transfer') {
      $('#atTransfer').scrollIntoView({ block: 'center' });
      $('#atTransfer input:not([hidden]), #atTransfer button').focus({ preventScroll: true });
      return;
    }
    if (['import', 'export', 'restore', 'cancel-import'].includes(key)) {
      saving = true;
      try {
        await transfer(key);
      } finally {
        saving = false;
      }
      return;
    }
    if (key === 'use-style') return applySavedStyle();
    if (key === 'revert') {
      setRecipe(state.previous);
      state.previous = null;
      form();
      return;
    }
    if (key === 'view') {
      state.flat = !state.flat;
      return refreshForm();
    }
    if (key.startsWith('hue-')) {
      setRecipe({ ...r, hue: key.slice(4) }, false);
      for (const b of $$('.at-swatch')) b.setAttribute('aria-pressed', String(b.dataset.at === key));
      return refreshForm(true);
    }
    if (key.startsWith('variant-') || key === 'prev' || key === 'next') {
      const list = A.variations({ ...r, seed: state.batch });
      const index = key.startsWith('variant-')
        ? Number(key.slice(8))
        : (list.findIndex((v) => v.seed === r.seed) + (key === 'prev' ? -1 : 1) + list.length) % list.length;
      setRecipe(list[index], false);
      refreshForm();
      $('#atThumbs').children[index].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return;
    }
    if (key === 'more') {
      setRecipe({ ...r, seed: ((state.batch + 9) % 999999) + 1 });
      refreshForm(true);
      $('#atThumbs').scrollLeft = 0;
      return;
    }
    if (key === 'browse') return $('#atFile').click();
    if (key === 'remove-ref') {
      state.ref = null;
      state.artRecipe = fitPicture(state.artRecipe, currentImageRatio());
      return switchTab('image');
    }
    if (key === 'from-form') {
      state.artRecipe = { ...r, pair: false };
      state.imageLocks = { width: true, budget: true };
      state.translation = null;
      state.artOverrides = {};
      state.artPrompt = state.artParsed =
        state.suggestion?.recipe === r ? state.suggestion.prompt : A.descriptionFor(r);
      imageTab();
      status('Beskrivning, bredd, stenstorlek och maxantal har hämtats från Former.');
      $('#atArtIdea').focus();
      return;
    }
    if (key === 'reuse') {
      return readRef(null, state.generated);
    }
    if (key === 'convert' || key === 'convert-ref') return convertImage(key === 'convert-ref');
    if (key.startsWith('open-')) {
      const picked = entries.find((x) => x.id === key.slice(5));
      if (!picked) return;
      if (picked.type === 'design') {
        state.prompt = '';
        state.previous = r;
        setRecipe(picked.recipe);
        switchTab('form');
      } else {
        const ticket = ++referenceTicket;
        const ratio = await imageRatio(picked.image);
        if (!live() || ticket !== referenceTicket) return;
        state.artRecipe = { ...picked.recipe };
        state.imageLocks = { width: true, budget: true };
        if (picked.type === 'reference') state.refRatio = ratio;
        else state.imageRatio = ratio;
        state.imageSeed = state.translation = null;
        state.fixedSeed = false;
        state.artOverrides = {};
        if (picked.type === 'reference') {
          state.ref = picked.image;
          state.generated = null;
        } else {
          state.generated = picked.image;
          state.artPrompt = state.artText = picked.text;
          state.artParsed = state.artPrompt;
          state.ref = null;
        }
        switchTab('image');
      }
      return;
    }
    if (key === 'series') {
      if ($('#atNewSeries')) return $('#atSeriesName').focus();
      const box = document.createElement('section');
      box.className = 'at-folder';
      box.id = 'atNewSeries';
      box.innerHTML = `<label>Ny serie med sex motiv<input id="atSeriesName" type="text" maxlength="44" value="${e(state.album === localGroup ? title(state.recipe) : state.album)}"></label>
        <div class="at-row">${action('skip-series', 'X', 'Avbryt', 'at-text')}${action('do-series', 'FolderPlus', 'Spara serie', 'at-tint')}</div>`;
      $('.at-settings').append(box);
      $('#atSeriesName').select();
      box.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (key === 'skip-series') return $('#atNewSeries').remove();
    if (key === 'retry') return poll();
    if (
      key.startsWith('save') ||
      key.startsWith('remove-') ||
      ['do-series', 'del-style', 'recover'].includes(key)
    ) {
      saving = true;
      try {
        await saveAction(key);
      } finally {
        saving = false;
      }
    }
  }
  async function readRef(file, source) {
    const ticket = ++referenceTicket;
    reading = true;
    showAvailability();
    try {
      if (source)
        file = new File([await (await fetch(source)).blob()], 'referens.png', { type: 'image/png' });
      const image = await referenceAtelier(file);
      const ratio = await imageRatio(image);
      if (!live() || ticket !== referenceTicket || state.tab !== 'image' || active) return;
      // Show the newly chosen original immediately. Prior generated results
      // remain in history and the user's existing description stays editable.
      const prompt = state.artPrompt.trim();
      let recipe = state.artRecipe;
      let invalid = '';
      if (prompt && prompt !== state.artParsed) {
        try {
          recipe = { ...A.applyIdea(recipe, {}, prompt, true), ...state.artOverrides };
          rememberImageChoices(prompt);
          state.artParsed = prompt;
        } catch (error) {
          // A previous AI description cannot prevent using a new original.
          invalid = error.message;
        }
      }
      state.refRatio = ratio;
      state.artRecipe = fitPicture(recipe, ratio);
      state.ref = image;
      state.generated = null;
      switchTab('image');
      if (invalid) return status('Måtten i beskrivningen ignorerades. ' + invalid, true);
      status('Skapa en strassmall av originalet utan AI. Texten används bara för en ny AI-bild.');
    } catch {
      if (live() && ticket === referenceTicket) {
        $('#atFile').value = '';
        status('Bilden kunde inte läsas. Välj en PNG, JPG eller WebP under 12 MB.', true);
      }
    } finally {
      if (live() && ticket === referenceTicket) {
        reading = false;
        showAvailability();
      }
    }
  }
  function bind(node, type, callback) {
    node.addEventListener(type, callback, { signal: session.signal });
  }
  bind($dialog, 'click', async (ev) => {
    const b = ev.target.closest('[data-at]');
    if (!live() || !b || b.disabled) return;
    if (b.dataset.at === 'do-series' || b.dataset.at.startsWith('save')) b.disabled = true;
    try {
      await act(b.dataset.at);
    } catch (err) {
      status(err.message || 'Kunde inte uppdatera förslaget.', true);
    } finally {
      if (b.isConnected && (b.dataset.at === 'do-series' || b.dataset.at.startsWith('save'))) b.disabled = false;
    }
  });
  bind(root, 'input', (ev) => {
    const t = ev.target;
    if (t.dataset.word) {
      const k = t.dataset.word;
      state.word[k] = ['arc', 'tracking'].includes(k) ? +t.value : t.value;
      return refreshWord();
    }
    if (t.id === 'atIdea') {
      state.prompt = t.value;
      showRoute();
    }
    if (t.id === 'atLockSeed') state.fixedSeed = t.checked;
    if (t.id === 'atStrength') state.strength = +t.value;
    if (t.id === 'atRender') {
      state.render = t.value;
      imageHint();
    }
    if (t.id === 'atArtIdea') {
      state.artPrompt = t.value;
      state.artOverrides = {};
      imageHint();
    }
    if (t.id === 'atNote') {
      styleText = t.value;
      editedNote = true;
    }
    if (t.id === 'atUseStyle') state.useStyle = t.checked;
    if (t.id === 'atAlbum') state.album = t.value;
    if (t.dataset.option && t.type === 'number' && t.validity.valid) {
      if (state.tab === 'image') return editImageSetting(t.dataset.option, +t.value);
      setRecipe({ ...state.recipe, [t.dataset.option]: +t.value }, false);
      refreshForm(true);
    }
  });
  bind(root, 'change', async (ev) => {
    const t = ev.target,
      key = t.dataset.option;
    if (t.id === 'atImport' && t.files[0] && !saving) {
      saving = true;
      try {
        const batch = await readAtelierFile(t.files[0]);
        if (!live()) return;
        incoming = batch;
        cards();
        $('#atTransfer [data-at="restore"]').focus();
        status('Kontrollera innehållet innan du läser in filen.');
      } catch (err) {
        t.value = '';
        status(err.message, true);
      } finally {
        saving = false;
      }
      return;
    }
    if (t.id === 'atFilter') {
      state.filter = t.value;
      return cards();
    }
    if (t.id === 'atFile' && t.files[0]) return readRef(t.files[0]);
    if (!key) return;
    if (t.type === 'number') return;
    const bad = root.querySelector('input[data-option]:invalid');
    if (bad) {
      if (t.type === 'checkbox') t.checked = settings()[key];
      else t.value = settings()[key];
      bad.focus();
      return bad.reportValidity();
    }
    if (state.tab === 'image') return editImageSetting(key, t.value);
    if (key === 'kind' && t.value === 'free') return freePicture(state.prompt.trim());
    const value = t.type === 'checkbox' ? t.checked : ['repeat', 'detail'].includes(key) ? +t.value : t.value;
    setRecipe({ ...state.recipe, [key]: value }, false);
    if (key === 'kind' || key === 'pair') {
      $('#atConfig').innerHTML = styleControls();
      root.querySelector('[data-option="' + key + '"]').focus({ preventScroll: true });
    }
    refreshForm(true);
  });
  bind(root, 'keydown', (ev) => {
    if (
      ev.target.closest('#atThumbs button') &&
      ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)
    ) {
      ev.preventDefault();
      const thumbs = [...$('#atThumbs').children];
      const focus = thumbs.indexOf(ev.target.closest('#atThumbs button'));
      const index = {
        ArrowLeft: (focus + thumbs.length - 1) % thumbs.length,
        ArrowRight: (focus + 1) % thumbs.length,
        Home: 0,
        End: thumbs.length - 1,
      }[ev.key];
      thumbs[index].click();
      if (!root.querySelector('input:invalid')) $('#atThumbs button[aria-pressed=true]')?.focus();
      return;
    }
    if (ev.key !== 'Enter' || ev.isComposing) return;
    if (ev.target.tagName === 'TEXTAREA') ev.stopPropagation();
    if (ev.target.id === 'atSeriesName') {
      ev.preventDefault();
      return $('[data-at="do-series"]').click();
    }
    if ((ev.metaKey || ev.ctrlKey) && ev.target.id === 'atIdea') {
      ev.preventDefault();
      $('[data-at="interpret"]').click();
    }
    if ((ev.metaKey || ev.ctrlKey) && ev.target.id === 'atArtIdea') {
      ev.preventDefault();
      $('[data-at="generate"]')?.click();
    }
    if (ev.target.id === 'atWord') {
      ev.preventDefault();
      ev.stopPropagation();
      $('[data-at="word-add"]').click();
    }
  });
  bind($dialog, 'dragover', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
  });
  bind($dialog, 'drop', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (!active && !converting && !saving && state.tab === 'image') {
      if (ev.dataTransfer.files[0]) void readRef(ev.dataTransfer.files[0]);
    }
  });
  const resize = new ResizeObserver(() => {
    if (!live() || active) return;
    if (state.tab === 'text') return refreshWord();
    if (state.tab === 'form') {
      if ($('#atWork').hidden) return showRoute();
      const focused = document.activeElement?.closest('#atThumbs button')?.dataset.at;
      refreshForm(true, false);
      if (focused) $('[data-at="' + focused + '"]')?.focus({ preventScroll: true });
    }
  });
  resize.observe(root);
  session.signal.addEventListener('abort', () => resize.disconnect(), { once: true });
  bind($dialog, 'close', () => {
    if (!$dialog.open) session.abort();
  });
  async function poll(manual = true) {
    const ticket = ++checking;
    if (manual) retryNeeded = false;
    try {
      const found = await localCommandAtelier('status', null, session.signal);
      if (ticket !== checking) return;
      available = { text: found.text === true, image: found.image === true };
    } catch {
      if (ticket !== checking) return;
      available = { text: false, image: false };
    }
    if (!live()) return;
    if (loaded && manual)
      status(
        available.text && available.image
          ? 'Båda modellerna är redo.'
          : 'Alla modeller är inte tillgängliga ännu.'
      );
    loaded = true;
    showAvailability();
  }
  switchTab(state.tab);
  // The local package can arrive after a direct link has opened the dialog.
  void privateFaces20?.then((loaded) => {
    if (loaded && live() && state.tab === 'text')
      $('[data-word="font"]').innerHTML = options(availableFaces(), state.word.font);
  });
  void poll();
  const priorRecipe = state.recipe;
  atelierCollection()
    .then((list) => {
      if (!live()) return;
      ready = true;
      setEntries(list);
      if (!editedNote) styleText = profile?.text || '';
      if (entry?.id && state.tab === 'saved') {
        if (entries.some((piece) => piece.id === entry.id)) return act('open-' + entry.id);
        status('Motivet finns inte längre i samlingen.', true);
      }
      if (state.tab === 'saved') cards();
      else if (
        profile &&
        state.tab === 'form' &&
        priorRecipe === defaults &&
        state.recipe === defaults &&
        !active
      ) {
        const prompt = document.activeElement?.id === 'atIdea';
        setRecipe(atelierTransfer.withStyle(state.recipe, profile.recipe));
        form();
        if (prompt) $('#atIdea').focus();
      } else if (profile && !root.querySelector('#atUseStyle') && ['image', 'form'].includes(state.tab)) {
        $('.at-settings').insertAdjacentHTML('beforeend', styleLine());
      }
    })
    .catch(() => status('Webbläsaren kan inte spara samlingar. Du kan fortsätta skapa.', true));
}
