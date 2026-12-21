// Local studio window. Everything stays a proposal until the user applies it.
// The only network capability is the same-origin, loopback-only Mac launcher.
let atelierDraft, atelierController;
const localAtelier = ['localhost', '127.0.0.1'].includes(window.parent.location.hostname);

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
  if (!response.ok) throw Error(result.error || 'Starta om den lokala studion och försök igen.');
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

function openAtelier(start = false) {
  const A = atelierModel;
  const selected = sel.length === 1 && one()?.atelier && !one().hidden ? one() : null;
  const old =
    selected && !selected.locked && !selected.link4 && !selected.tiles4 && !selected.tileStep20 ? selected : null;
  const blank = start && !head4.rev && !head4.dirty && !hist.length;
  const defaults = A.cleanRecipe(null);
  const localGroup = 'Favoriter';
  const state = (atelierDraft ??= {
    recipe: defaults,
    prompt: '',
    artPrompt: '',
    album: localGroup,
    filter: '',
    batch: defaults.seed,
    ref: null,
    generated: null,
    previous: null,
    artText: '',
    note: '',
    useStyle: true,
    tab: 'form',
    flat: false,
  });
  const identity = selected ? JSON.stringify([selected.id, A.cleanRecipe(selected.atelier)]) : null;
  if (selected && identity !== state.editing) {
    state.recipe = A.cleanRecipe(selected.atelier);
    state.batch = state.recipe.seed;
    state.tab = 'form';
    state.prompt = '';
    state.previous = null;
  }
  state.editing = identity;
  const title = (r) =>
    A.kinds[r.kind] + (r.kind === 'zodiac' ? ' · ' + A.signs[r.sign] : '') + ' · ' + A.styles[r.style];
  const action = (key, icon, label, cls = '', attrs = '') =>
    `<button type="button" class="${cls}" data-at="${key}" ${attrs}>${I(icon)}<span>${e(label)}</span></button>`;
  const tabs = {
    form: ['WandSparkles', 'Skapa motiv'],
    image: ['Image', 'AI-bild'],
    saved: ['FolderOpen', 'Samlingar'],
  };
  let entries = [],
    profile = null,
    ready = false,
    available = { text: false, image: false };
  let active,
    lastDeleted,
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
      .map(([id, [icon, label]]) => action('tab-' + id, icon, label, '', 'aria-pressed="' + (key === id) + '"'))
      .join('');
  dialog(
    'Motivateljén',
    `<div class="at-tabs"><div id="atTabList">${display(state.tab)}</div>
      <span class="at-machine" id="atMachine"></span></div>
      <div id="atBody"></div>
      <div class="at-foot"><span id="atStatus" role="status" aria-live="polite"></span><div id="atActions"></div></div>`,
    'atelier'
  );
  const root = $('#atBody'),
    statusLine = $('#atStatus'),
    actions = $('#atActions');
  const live = () => root.isConnected && $dialog.open && !session.signal.aborted;
  const input = (key, label, values) =>
    `<label>${label}<select data-option="${key}">${options(values, String(state.recipe[key]))}</select></label>`;
  const number = (key, label, min, max) =>
    `<label>${label}<input data-option="${key}" type="number" min="${min}" max="${max}" required step="1" value="${state.recipe[key]}"></label>`;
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
  function commit(replace) {
    const r = state.recipe,
      design = designFor(r),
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
    if (!design.stones.length || cutClearance4(points(layer), gap20).conflicts)
      return status('Kontrollera stenstorlek och bredd.', true);
    if (replace && old && current().includes(old)) {
      // Preserve transform and grouping. Manual erasures are not part of the recipe.
      for (const key of ['id', 'a', 'flip', 'x', 'y', 'zone', 'group', 'attach']) layer[key] = old[key];
      const others = visible()
        .filter((o) => o !== old)
        .flatMap(points);
      if (cutClearance4([...points(layer), ...others], gap20).conflicts > cutClearance4(others, gap20).conflicts)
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
      insert(layer);
    }
    state.editing = JSON.stringify([layer.id, layer.atelier]);
    canvas.focus({ preventScroll: true });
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
      ${input('kind', 'Motiv', A.kinds)}${input('style', 'Stil', A.styles)}
      ${special}${input('decoration', 'Dekor', A.decor)}
      ${input('detail', 'Detaljer', { 1: 'Enkel', 2: 'Balanserad', 3: 'Detaljrik' })}
      ${input('fill', 'Fyllning', A.fills)}
      ${input('ss', 'Stenstorlek', A.sizes)}
      ${number('width', 'Maxbredd (mm)', r.pair ? 86 : 40, 220)}
      ${number('budget', 'Max stenar', 40, 1500)}
      <label class="at-check"><input type="checkbox" data-option="pair" ${r.pair ? 'checked' : ''}>Spegelpar</label>
      </div>
      <div class="at-inks" role="group" aria-label="Accentfärg"><span>Accent</span>
      ${Object.entries(A.hues)
        .map(
          ([id, [label, color]]) =>
            `<button class="at-swatch" title="${label}" aria-label="${label}" aria-pressed="${r.hue === id}" data-at="hue-${id}" style="--stone:${color}"></button>`
        )
        .join('')}</div>`;
  }
  function promptControls() {
    return `<section class="at-prompt"><label for="atIdea">Din idé</label>
      <textarea id="atIdea" rows="2" maxlength="600" placeholder="En Y2K-fjäril med rosa stjärnor, 110 mm">${e(state.prompt)}</textarea>
      <div>${action('example', 'Dices', 'Prova ett exempel', 'at-text')}
      ${action('interpret', 'Sparkles', 'Tolka med AI', 'at-tint', 'data-needs="text"')}</div>
      </section>`;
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
      <div class="at-variants"><div class="at-row"><strong>10 varianter</strong>${action('more', 'RefreshCw', 'Nya varianter', 'at-text')}</div>
        <div id="atThumbs"></div></div></div>
      <div class="at-settings">
        ${promptControls()}
        <section id="atConfig">${styleControls()}</section>
        ${styleLine()}
        <div class="at-row">${action('save', 'Heart', 'Spara favorit', 'at-plain')}${action('series', 'FolderPlus', 'Skapa serie', 'at-plain')}</div>
        ${edit ? '<small>Vid ersättning ritas lagret om från dina inställningar. Manuella stenändringar på lagret försvinner. Du kan ångra.</small>' : selected ? '<small>Låsta, länkade och upprepade lager bevaras. Förslaget läggs till som en kopia.</small>' : ''}
      </div>`;
    actions.innerHTML =
      (state.previous ? action('revert', 'Undo2', 'Föregående', 'at-text') : '') +
      (edit ? action('add', 'CopyPlus', 'Lägg till kopia', 'at-plain') : '') +
      action(
        edit ? 'replace' : 'add',
        edit ? 'Check' : 'Plus',
        edit ? 'Ersätt markerat' : 'Lägg på canvas',
        'primary ts-button',
        'data-apply'
      );
    refreshForm(true);
  }
  function refreshForm(list = false, announce = true) {
    const r = state.recipe;
    if (!$('#atArt')) return;
    const btn = $('[data-apply]');
    try {
      const d = designFor(r);
      const sparse = r.budget / (r.pair ? 2 : 1) < 75 || d.width / (d.hole + gap20) / (r.pair ? 2 : 1) < 13;
      $('#atName').textContent = title(r);
      $('#atWork').classList.toggle('at-flat', state.flat);
      $('[data-at="view"] span').textContent = state.flat ? 'Visa strass' : 'Visa hål';
      $('#atCount').textContent =
        `${fmt(d.stones.length)} stenar · ${r.ss} · ${decimal4(Math.round(d.width * 10) / 10)} × ${decimal4(Math.round(d.height * 10) / 10)} mm`;
      drawAtelier($('#atArt'), r, d, state.flat);
      const variants = A.variations({ ...r, seed: state.batch });
      const thumbs = $('#atThumbs');
      if (list) {
        thumbs.innerHTML = variants
          .map((v, i) => `<button data-at="variant-${i}" aria-label="Variant ${i + 1}"><canvas></canvas></button>`)
          .join('');
        variants.forEach((v, i) => drawAtelier(thumbs.children[i].firstChild, v, designFor(v)));
      }
      variants.forEach((v, i) => thumbs.children[i].setAttribute('aria-pressed', String(v.seed === r.seed)));
      btn.disabled = !d.stones.length;
      if (announce)
        status(
          sparse
            ? 'För mer detaljer, prova mindre stenar eller högre stenbudget.'
            : 'Förhandsvisning · ' + (hole20(r.ss).ok ? 'Uppmätt hål ' : 'Standardhål ') + decimal4(d.hole) + ' mm'
        );
    } catch {
      btn.disabled = true;
      status('Förslaget ryms inte. Ändra bredd eller stenstorlek.', true);
    }
  }

  function imageTab() {
    const r = state.recipe;
    if (!state.artPrompt) state.artPrompt = A.descriptionFor(r);
    const picture = state.generated || state.ref;
    root.innerHTML = `<div class="at-main"><div class="at-source">
      ${
        picture
          ? artImg(picture, state.generated ? 'Bild från Draw Things' : 'Vald referens')
          : `<div class="at-empty">${I('ImagePlus')}<h3>Vad vill du rita?</h3>
         <p>Beskriv ett motiv fritt eller börja med en egen bild. Din Mac ritar ett förslag som du kan göra om till strass.</p>
         ${action('browse', 'Upload', 'Välj referens', 'at-plain')}</div>`
      }</div>
      ${
        picture
          ? `<div class="at-row"><strong>${state.generated ? 'Bildförslag · ' + state.artRecipe.width + ' mm · ' + state.artRecipe.ss : 'Referens'}</strong>
      ${state.generated ? action('save-image', 'Heart', 'Spara bild', 'at-plain') + action('reuse', 'RefreshCw', 'Använd som referens', 'at-plain') : ''}</div>`
          : ''
      }
      </div>
      <div class="at-settings">
        <label>Bildbeskrivning<textarea rows="4" id="atArtIdea" maxlength="600" placeholder="En ballonghund med en stor rosett">${e(state.artPrompt)}</textarea></label>
        <div class="at-row">${action('from-form', 'WandSparkles', 'Från motivet', 'at-text')}
          ${action('translate', 'Sparkles', 'Tolka svenska', 'at-tint', 'data-needs="text"')}</div>
        <small>Draw Things fungerar bäst på engelska. Låt Ollama översätta din idé eller skriv direkt på engelska.</small>
        <section class="at-reference">
          <div class="at-row"><b>Referensbild</b>${action('browse', 'ImagePlus', state.ref ? 'Byt' : 'Välj bild', 'at-plain')}</div>
          ${
            state.ref
              ? `<div class="at-row">${artImg(state.ref, 'Referens för nästa bild')}
          ${action('save-ref', 'Heart', 'Spara', 'at-text')}${action('remove-ref', 'X', 'Ta bort', 'at-text')}</div>`
              : '<small>Valfritt · PNG, JPG eller WebP upp till 12 MB.</small>'
          }
          <input type="file" id="atFile" hidden accept="image/png,image/jpeg,image/webp">
        </section>
        ${styleLine()}
        ${action('generate', 'WandSparkles', state.generated ? 'Rita ny variant' : 'Rita med Draw Things', state.generated ? 'at-tint' : 'primary', 'data-needs="image"')}
        <small>SDXL körs lokalt. Bilden blir ett underlag. Granska hål och antal i nästa steg.</small>
      </div>`;
    actions.innerHTML = state.generated
      ? action('convert', 'ArrowRight', 'Gör till strass', 'primary ts-button')
      : '';
    status(state.generated ? 'Du kan spara bilden innan du gör fler förslag.' : 'Första bilden kan ta en stund.');
  }
  async function convertImage() {
    if (!state.generated || reading) return;
    converting = true;
    const isCurrent = () => live() && state.tab === 'image';
    try {
      const blob = await (await fetch(state.generated)).blob();
      if (!isCurrent()) return;
      const file = new File([blob], 'Ateljé · AI-bild.png', { type: 'image/png' });
      const { width, ss, budget } = state.artRecipe;
      await loadImage(file, {
        width,
        ss,
        budget,
        isCurrent,
        onReady: () => session.abort(),
        onApply: inStudio,
        onCancel: () => openAtelier(start),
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
        <div class="at-row"><canvas id="atStylePreview"></canvas>
        <div><b>${profile ? e(title(profile.recipe)) : 'Spara din första stil'}</b>
        <small>${profile ? A.hues[profile.recipe.hue][0] + ' · ' + profile.recipe.ss : 'Utgå från motivet du har valt.'}</small></div></div>
        <label>Stilord<textarea id="atNote" maxlength="150" rows="2" placeholder="90-tal, vassa linjer, feminin punk">${e(styleText)}</textarea></label>
        <small>${e(title(state.recipe))} · ${A.hues[state.recipe.hue][0]} · ${state.recipe.ss}</small>
        ${action('save-style', 'Save', profile ? 'Spara ny stil från motivet' : 'Spara stil från motivet', 'at-tint')}
        ${profile ? '<div class="at-row">' + action('use-style', 'Check', 'Använd stil', 'at-plain') + action('del-style', 'Trash2', 'Radera', 'at-text') + '</div>' : ''}
        </section>
      </div>`;
    for (const b of $$('.at-card canvas')) {
      const r = entries.find((x) => x.id === b.parentElement.dataset.at.slice(5)).recipe;
      drawAtelier(b, r, designFor(r));
    }
    const p = profile?.recipe || state.recipe;
    drawAtelier($('#atStylePreview'), p, designFor(p));
    actions.innerHTML = lastDeleted ? action('recover', 'Undo2', 'Ångra borttagning', 'at-plain') : '';
    status('Sparas i den här webbläsaren på din Mac.');
  }
  function setEntries(list) {
    entries = list;
    profile = entries.find((x) => x.type === 'profile');
  }
  async function savePieces(add, remove = []) {
    if (!ready) throw Error('Lagring är inte tillgänglig. Öppna studion i ett vanligt webbläsarfönster.');
    try {
      const changed = await atelierCollection(add, remove);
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
      if (!(await savePieces([{ ...piece('profile', 'Min stil'), id: 'style', text: styleText.trim() }]))) return;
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
                ref ? state.recipe : state.artRecipe
              ),
              image: ref ? state.ref : state.generated,
              text: ref ? '' : state.artText,
            };
      if (!(await savePieces([cached]))) return;
      state.filter = cached.album;
      status('Sparat i ' + cached.album + '. Öppna Samlingar för att se det.');
    }
  }
  function applySavedStyle() {
    if (!profile) return;
    const { style, hue, ss, decoration, fill, detail, wing } = profile.recipe;
    state.previous = state.recipe;
    setRecipe({ ...state.recipe, style, hue, ss, decoration, fill, detail, wing });
    switchTab('form');
  }
  function switchTab(tab) {
    referenceTicket++;
    reading = false;
    state.tab = tab;
    root.scrollTop = 0;
    for (const b of $$('#atTabList button')) b.setAttribute('aria-pressed', String(b.dataset.at === 'tab-' + tab));
    root.dataset.tab = tab;
    if (tab === 'image') imageTab();
    else if (tab === 'saved') cards();
    else form();
    showAvailability();
  }
  function showAvailability() {
    const flags = [available.text ? 'Ollama' : '', available.image ? 'Draw Things' : ''].filter(Boolean);
    $('#atMachine').innerHTML =
      I('HardDrive') +
      '<span>' +
      (!loaded
        ? 'Kontrollerar modeller…'
        : flags.length
          ? flags.join(' + ') + ' · Lokalt'
          : 'Lokalt · AI avstängd') +
      '</span>' +
      (loaded && flags.length < 2 ? action('retry', 'RefreshCw', 'Kontrollera igen', 'at-text') : '');
    for (const b of $$('[data-needs]')) b.disabled = reading || !available[b.dataset.needs];
    if (!active && loaded && state.tab !== 'saved' && !available[state.tab === 'form' ? 'text' : 'image']) {
      status('Modellen är avstängd. Starta den lokala studion för AI. Du kan använda formreglagen.');
    }
  }

  async function generate(key) {
    const image = key === 'generate',
      translate = key === 'translate';
    const prompt = (state.tab === 'form' ? state.prompt : state.artPrompt).trim();
    if (!prompt) return status('Beskriv din idé först.', true);
    if (!image && !translate) A.applyIdea(state.recipe, {}, prompt);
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
        ? [profile.recipe.style, profile.recipe.hue, profile.recipe.decoration, profile.recipe.fill, profile.text]
            .filter(Boolean)
            .join(', ')
            .slice(0, 300)
        : '';
    try {
      const data = image
        ? {
            imagePrompt: prompt + (personal ? ', ' + personal : ''),
            seed: crypto.getRandomValues(new Uint32Array(1))[0],
            reference: state.ref,
          }
        : { prompt, recipe: state.recipe, profile: personal };
      const result = await localCommandAtelier(image ? 'image' : 'text', data, ctrl.signal);
      if (!live() || ctrl.signal.aborted) return;
      if (image) {
        if (!A.validImage(result.image)) throw Error('Modellen gav ingen bild. Prova igen.');
        state.generated = result.image;
        state.artText = prompt;
        state.artRecipe = { ...state.recipe };
        imageTab();
      } else if (translate) {
        state.artPrompt = result.imagePrompt;
        imageTab();
        status('Granska beskrivningen och välj Rita med Draw Things.');
      } else {
        const r = A.applyIdea(state.recipe, result.recipe, prompt);
        state.previous = state.recipe;
        setRecipe(r);
        state.artPrompt = result.imagePrompt;
        form();
        status('Förslag ur 12 motivfamiljer. Välj AI-bild för en friare tolkning.');
      }
    } catch (error) {
      if (!live()) return;
      actions.innerHTML = before;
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
        root.querySelector('[data-at="' + key + '"]')?.focus({ preventScroll: true });
      }
    }
  }
  async function act(key) {
    if (key === 'cancel') return active?.abort();
    if (active || saving || converting) return;
    if (reading && !key.startsWith('tab-') && !['remove-ref', 'browse'].includes(key)) return;
    const r = state.recipe;
    if (key.startsWith('tab-')) return switchTab(key.slice(4));
    if (['generate', 'translate', 'interpret'].includes(key)) return generate(key);
    if (['add', 'replace'].includes(key)) {
      const bad = root.querySelector('input:invalid');
      if (bad) return bad.reportValidity();
      return commit(key === 'replace');
    }
    if (key === 'example') {
      const ideas = [
        'En tribal fjäril med spetsiga vingar, max 250 SS10',
        'En rosa rosett med hjärtan, 95 mm',
        'Gotisk dödskalle i silver, 140 mm',
        'En guldfärgad planet i minimalistisk stil',
        'Två fjärilar, 12 cm, max 300 stenar',
      ];
      state.prompt = ideas[(ideas.indexOf(state.prompt) + 1) % ideas.length];
      $('#atIdea').value = state.prompt;
      $('#atIdea').focus();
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
    if (key.startsWith('variant-')) {
      setRecipe(A.variations({ ...r, seed: state.batch })[+key.slice(8)], false);
      return refreshForm();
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
      return switchTab('image');
    }
    if (key === 'from-form') {
      state.artPrompt = A.descriptionFor(r);
      $('#atArtIdea').value = state.artPrompt;
      return;
    }
    if (key === 'reuse') {
      return readRef(null, state.generated);
    }
    if (key === 'convert') return convertImage();
    if (key.startsWith('open-')) {
      const picked = entries.find((x) => x.id === key.slice(5));
      if (!picked) return;
      if (picked.type === 'design') {
        state.previous = r;
        setRecipe(picked.recipe);
        switchTab('form');
      } else {
        if (picked.type === 'reference') {
          state.ref = picked.image;
          state.generated = null;
        } else {
          state.generated = picked.image;
          state.artPrompt = state.artText = picked.text;
          state.artRecipe = picked.recipe;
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
      if (source) file = new File([await (await fetch(source)).blob()], 'referens.png', { type: 'image/png' });
      const image = await referenceAtelier(file);
      if (!live() || ticket !== referenceTicket || state.tab !== 'image' || active) return;
      state.ref = image;
      switchTab('image');
      status('Referensen används nästa gång du ritar en bild.');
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
      if (b.isConnected && !b.dataset.needs) b.disabled = false;
    }
  });
  bind(root, 'input', (ev) => {
    const t = ev.target;
    if (t.id === 'atIdea') state.prompt = t.value;
    if (t.id === 'atArtIdea') state.artPrompt = t.value;
    if (t.id === 'atNote') {
      styleText = t.value;
      editedNote = true;
    }
    if (t.id === 'atUseStyle') state.useStyle = t.checked;
    if (t.id === 'atAlbum') state.album = t.value;
    if (t.dataset.option && t.type === 'number' && t.validity.valid) {
      setRecipe({ ...state.recipe, [t.dataset.option]: +t.value }, false);
      refreshForm(true);
    }
  });
  bind(root, 'change', (ev) => {
    const t = ev.target,
      key = t.dataset.option;
    if (t.id === 'atFilter') {
      state.filter = t.value;
      return cards();
    }
    if (t.id === 'atFile' && t.files[0]) return readRef(t.files[0]);
    if (!key) return;
    if (t.type === 'number') {
      if (!t.validity.valid) t.reportValidity();
      return;
    }
    const value = t.type === 'checkbox' ? t.checked : ['repeat', 'detail'].includes(key) ? +t.value : t.value;
    setRecipe({ ...state.recipe, [key]: value }, false);
    if (key === 'kind' || key === 'pair') {
      $('#atConfig').innerHTML = styleControls();
      root.querySelector('[data-option="' + key + '"]').focus({ preventScroll: true });
    }
    refreshForm(true);
  });
  bind(root, 'keydown', (ev) => {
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
    if (state.tab === 'form') refreshForm(true, false);
  });
  resize.observe(root);
  session.signal.addEventListener('abort', () => resize.disconnect(), { once: true });
  bind($dialog, 'close', () => {
    if (!$dialog.open) session.abort();
  });
  async function poll() {
    try {
      const found = await localCommandAtelier('status', null, session.signal);
      available = { text: found.text === true, image: found.image === true };
    } catch {
      available = { text: false, image: false };
    }
    if (!live()) return;
    loaded = true;
    showAvailability();
  }
  switchTab(state.tab);
  void poll();
  const priorRecipe = state.recipe;
  atelierCollection()
    .then((list) => {
      if (!live()) return;
      ready = true;
      setEntries(list);
      if (!editedNote) styleText = profile?.text || '';
      if (state.tab === 'saved') cards();
      else if (
        profile &&
        state.tab === 'form' &&
        priorRecipe === defaults &&
        state.recipe === defaults &&
        !active
      ) {
        const prompt = document.activeElement?.id === 'atIdea';
        setRecipe(profile.recipe);
        form();
        if (prompt) $('#atIdea').focus();
      } else if (profile && !root.querySelector('#atUseStyle') && state.tab !== 'saved') {
        $('.at-settings').insertAdjacentHTML('beforeend', styleLine());
      }
    })
    .catch(() => status('Webbläsaren kan inte spara samlingar. Du kan fortsätta skapa.', true));
}
