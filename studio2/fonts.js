// Pre-spaced local alphabets. Positions are in approximate pitches, independent of screen zoom.
let defaultStoneFace = 'studio-block';
const missingStoneFace20 = (o) =>
  o?.type === 'text' && o.font !== 'Strass' && !Object.hasOwn(stoneFonts, o.font);
const isStoneText = (o) =>
  o?.type === 'text' && (Object.hasOwn(stoneFonts, o.font) || hasSavedText20(o));

// Record only the placed word, never an entire licensed alphabet. Save before
// baseline bending and individual stone operations, which have their own recipes.
function textKey20(o) {
  return JSON.stringify([o.font, o.text, o.ss, o.gap, o.tracking, o.baseline4 ? 0 : o.arc, o.kerning4]);
}
function hasSavedText20(o) {
  const snapshot = o?.stoneLayout;
  if (snapshot?.version !== 1 || snapshot.key !== textKey20(o)) return false;
  const r = snapshot.raw;
  const coordinate = (n) => Number.isFinite(n) && Math.abs(n) <= 100000;
  return !!r && [r.w, r.h].every((v) => coordinate(v) && v > 0) &&
    Array.isArray(r.missing) && !r.missing.length &&
    Array.isArray(r.ps) && r.ps.length > 0 && r.ps.length <= 18000 &&
    r.ps.every((p) => Array.isArray(p) && p.length === 3 && coordinate(p[0]) && coordinate(p[1]) &&
      typeof p[2] === 'string' && /^#[a-f0-9]{6}$/i.test(p[2])) &&
    Array.isArray(r.letters) && r.letters.length > 0 &&
    r.letters.every((l, i) => typeof l?.c === 'string' && l.c.length <= 2 &&
      Number.isInteger(l.from) && l.from < r.ps.length && (i ? l.from > r.letters[i - 1].from : l.from === 0));
}
function captureTextLayouts20(layers) {
  for (const o of layers) {
    if (o.type !== 'text' || hasSavedText20(o)) continue;
    delete o.stoneLayout;
    if (!Object.hasOwn(stoneFonts, o.font)) continue;
    const raw = rawWord4(o.baseline4 ? { ...o, arc: 0 } : o);
    if (!raw.missing.length && raw.ps.length)
      o.stoneLayout = { version: 1, key: textKey20(o), raw };
  }
}
function textResourceError20(objects) {
  for (const o of objects) {
    if (o.type !== 'text' || hasSavedText20(o)) continue;
    if (missingStoneFace20(o))
      return 'Alfabetet saknas för ”' + o.text + '”. Läs in originalalfabetet eller välj ett annat i Text.';
    if (isStoneText(o) && rawWord4(o).missing.length)
      return 'Alfabetet saknar tecken. Välj ett annat alfabet i Text innan du skär.';
  }
  return '';
}
let fontFilter = '',
  fontSource = '';
const fontGlyphCache = new Map(),
  fontPreviewCache = new Map();
function stoneGlyph(id, letter) {
  if (!Object.hasOwn(stoneFonts, id)) return null;
  const face = stoneFonts[id],
    c = face.g[letter] ? letter : letter.toUpperCase();
  if (!face.g[c]) return null;
  const key = id + ':' + c;
  if (fontGlyphCache.has(key)) return fontGlyphCache.get(key);
  const raw = atob(face.g[c]),
    v = new DataView(Uint8Array.from(raw, (a) => a.charCodeAt(0)).buffer),
    ps = [];
  let w = 0,
    t = 0,
    b = -Infinity;
  for (let i = 0; i < v.byteLength; i += 5) {
    const x = v.getInt16(i, true) / 160,
      y = v.getInt16(i + 2, true) / 160,
      k = v.getUint8(i + 4);
    w = Math.max(w, x);
    t = Math.min(t, y);
    b = Math.max(b, y);
    ps.push([x, y, k ? palette[((k - 1) % 3) + 1] : palette[0]]);
  }
  const result = { w, ps, h: b - t };
  fontGlyphCache.set(key, result);
  return result;
}
function rawWord4(o) {
  if (hasSavedText20(o)) return structuredClone(o.stoneLayout.raw);
  const ps = [],
    letters = [],
    missing = new Set(),
    d = sizes[o.ss],
    p = d + o.gap,
    source = stoneFonts[o.font],
    text = o.text.normalize('NFC');
  let x = 0,
    x1 = 0,
    y1 = Infinity,
    y2 = -Infinity;
  for (const c of text) {
    if (/\s/.test(c)) {
      x += p * 4;
      continue;
    }
    let glyph = stoneGlyph(o.font, c);
    // Compose Nordic marks above the matching pre-set A / O, even in upper-case-only alphabets.
    const mark = !glyph && /[åäöÅÄÖ]/.test(c),
      ring = /[åÅ]/.test(c);
    if (mark) glyph = stoneGlyph(o.font, c.normalize('NFD')[0]);
    if (!glyph) {
      missing.add(c);
      x += 4 * p;
      continue;
    }
    letters.push({ c, from: ps.length });
    let lift = source.source === 'Schablon' && /[gjpqy]/.test(c) && source.g[c] ? glyph.h * 0.26 : 0;
    let top = Infinity;
    const add = ([a, b, k]) => {
      a = x + a * p;
      b = (b + lift) * p;
      ps.push([a, b, k]);
      top = Math.min(top, b);
      x1 = Math.max(x1, a);
      y1 = Math.min(y1, b);
      y2 = Math.max(y2, b);
    };
    glyph.ps.forEach(add);
    if (mark) {
      const peak = top / p - lift - 1.6;
      if (ring)
        for (let k = 0; k < 6; k++)
          add([
            glyph.w / 2 + 1.08 * Math.sin((k * Math.PI) / 3),
            peak - 1.08 + 1.08 * Math.cos((k * Math.PI) / 3),
            palette[0],
          ]);
      else for (const i of [-1, 1]) add([glyph.w / 2 + i * Math.min(1.45, glyph.w * 0.31), peak, palette[0]]);
    }
    x += glyph.w * p + p + o.tracking + Number(o.kerning4?.[letters.length - 1] || 0);
  }
  if (!ps.length) return { w: 16, h: 16, ps, missing: [...missing] };
  if (o.arc) {
    y1 = Infinity;
    y2 = -Infinity;
    for (const a of ps) {
      a[1] += (rad(o.arc) * (a[0] - x1 / 2) ** 2) / (x1 || 1);
      y1 = Math.min(y1, a[1]);
      y2 = Math.max(y2, a[1]);
    }
  }
  for (const a of ps) {
    a[0] -= x1 / 2;
    a[1] -= (y1 + y2) / 2;
  }
  return { w: x1 + d, h: y2 - y1 + d, ps, letters, missing: [...missing] };
}
function stoneWordPoints(o, raw = stoneWord(o)) {
  const sc = (to, from) => Math.max(0, to - o.d) / Math.max(0.0001, from - o.d);
  const sx = sc(o.w, raw.w),
    sy = sc(o.h, raw.h);
  return raw.ps.map(([x, y, c]) => [x * sx, y * sy, c]);
}
function fitStoneWord(o) {
  const raw = stoneWord(o);
  if (raw.missing.length) {
    toast(
      'Tecken som saknas i ' +
        (stoneFonts[o.font]?.name || 'det saknade alfabetet') +
        ' är ' +
        raw.missing.join(' ') +
        '. Välj ett annat alfabet.'
    );
    return false;
  }
  if (raw.w > 1200 || raw.h > 1200 || raw.ps.length > 18000) {
    toast('Texten är för lång. Dela upp den i flera rader.');
    return false;
  }
  o.w = Math.max(4, raw.w);
  o.h = Math.max(4, raw.h);
  return true;
}
function setStoneProperty(o, key, value) {
  const draft = { ...o, [key]: value };
  if (key === 'text' && value !== o.text) delete draft.kerning4;
  if (!isStoneText(draft)) return false;
  if (key === 'text') {
    draft.text = value.trim().normalize('NFC');
    draft.name = draft.text;
  }
  if (!fitStoneWord(draft)) return true;
  if (draft.baseline4) placeAlong4(draft, !!draft.baseline4.source);
  if (!draft.kerning4) delete o.kerning4;
  Object.assign(o, draft);
  if (mode === 'design' && key !== 'gap' && key !== 'arc' && key !== 'tracking') fitAll();
  return true;
}
function addText(font = defaultStoneFace) {
  if (!Object.hasOwn(stoneFonts, font)) font = defaultStoneFace;
  const text = stoneFonts[font].g.A ? 'Text' : '123';
  const o = base('text', text, { text, font, bold: false, tracking: 2, arc: 0, fill: 'outline', gap: 0.84 });
  if (!fitStoneWord(o)) return;
  editText(o, true);
}
function facePreview(id) {
  if (fontPreviewCache.has(id)) return fontPreviewCache.get(id);
  const g = stoneFonts[id].g,
    word = stoneWord({
      font: id,
      text: g.A ? (g.a ? 'Angel' : 'ANGEL') : '123',
      ss: 'SS6',
      gap: 0.84,
      arc: 0,
      tracking: 2,
    });
  const canvas = document.createElement('canvas'),
    s = Math.min(504 / word.w, 146 / word.h);
  canvas.width = 540;
  canvas.height = 170;
  const a = canvas.getContext('2d');
  for (const [x, y, c] of word.ps) {
    a.fillStyle = c;
    a.beginPath();
    a.arc(x * s + 270, y * s + 85, 1.05 * s, 0, Math.PI * 2);
    a.fill();
  }
  const url = canvas.toDataURL();
  fontPreviewCache.set(id, url);
  return url;
}
const stoneOrder = [];
function refreshFaces20() {
  defaultStoneFace = Object.hasOwn(stoneFonts, 'otf-trw-clean-stone')
    ? 'otf-trw-clean-stone'
    : Object.keys(stoneFonts)[0];
  stoneOrder.splice(0, stoneOrder.length, ...Object.keys(stoneFonts).sort((a, b) =>
    a === defaultStoneFace ? -1 : b === defaultStoneFace ? 1 :
      stoneFonts[a].name.localeCompare(stoneFonts[b].name, 'sv')
  ));
  fontGlyphCache.clear();
  fontPreviewCache.clear();
}
refreshFaces20();
function nativeFaces4() {
  const active = current().length === 1 && one()?.type === 'text' && !one()?.locked ? one() : null;
  const ids = stoneOrder.filter(
    (k) =>
      (!fontSource || stoneFonts[k].source === fontSource) &&
      [stoneFonts[k].name, k, stoneFonts[k].source]
        .join(' ')
        .toLowerCase()
        .includes(fontFilter.trim().toLowerCase())
  );
  return (
    ids
      .map((id) => {
        const f = stoneFonts[id],
          g = f.g,
          apply = active && !stoneWord({ ...active, font: id }).missing.length;
        const label = apply ? 'Byt till ' : 'Lägg till ';
        return (
          '<button class="faceCard ' +
          (active?.font === id ? 'picked' : '') +
          '" title="' +
          label +
          f.name +
          '" data-act="' +
          (apply ? 'face' : 'text') +
          ':' +
          id +
          '"><img alt="" src="' +
          facePreview(id) +
          '"><b>' +
          f.name +
          '</b><small>' +
          f.source +
          ' · ' +
          [g.A && 'ABC', g.a && 'abc', g[0] && '123'].filter(Boolean).join(' ') +
          '</small></button>'
        );
      })
      .join('') || '<p>Inga alfabet hittades.</p>'
  );
}
function nativeTextDrawer4() {
  return (
    '<div class="pad faces"><div>' +
    button(
      'text:' + (isStoneText(one()) ? one().font : defaultStoneFace),
      'Plus',
      'Lägg till text',
      undefined,
      'primary full'
    ) +
    '</div><input id="faceQuery" aria-label="Sök strasstypsnitt" placeholder="Sök bland ' +
    stoneOrder.length +
    ' alfabet" value="' +
    e(fontFilter) +
    '"><select id="faceSource" aria-label="Visa textstilar">' +
    options({ '': 'Alla alfabet', Strasstypsnitt: 'Strasstypsnitt', Schablon: 'Schabloner' }, fontSource) +
    '</select><div class="faceGrid scroll">' +
    faceCards() +
    '</div></div>'
  );
}
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.id === 'faceQuery') fontFilter = el.value;
  else if (el.id === 'faceSource') fontSource = el.value;
  else return;
  $('.faceGrid').innerHTML = faceCards();
  $('.faceGrid').scrollTop = 0;
});
function nativeTextProps4(o) {
  const options = {};
  if (missingStoneFace20(o)) options[o.font] = 'Alfabet saknas';
  else if (!isStoneText(o)) options[o.font] = o.font === 'Strass' ? 'Studio · Strass' : 'Befintlig text';
  for (const k of stoneOrder) {
    const f = stoneFonts[k];
    options[k] = f.name + (f.source === 'Schablon' ? ' (schablon)' : '');
  }
  let h =
    '<input data-k="text" aria-label="Textinnehåll" maxlength="70" value="' +
    e(o.text) +
    '">' +
    drop('font', 'Alfabet', options, o.font) +
    range('arc', 'Böjning', o.arc, -55, 55, 1, '°') +
    range('tracking', 'Teckenavstånd', o.tracking, 0, 10, 0.5, 'mm');
  if (isStoneText(o)) {
    const raw = stoneWord(o);
    if (raw.letters?.length > 1 && !o.edits?.length && !o.moves)
      h +=
        '<button type="button" id="splitWord" class="outline full" title="Dela upp i separata stenlager. Ångra för att få tillbaka texten.">' +
        I('Ungroup') +
        'Dela upp i bokstäver</button>';
    if (Math.abs(o.w - raw.w) > 0.2 || Math.abs(o.h - raw.h) > 0.2)
      h += button('nativeFace', 'Scan', 'Återställ originalavstånd', undefined, 'outline full');
  }
  return h;
}
document.addEventListener('click', (ev) => {
  if (!ev.target.closest('#splitWord')) return;
  const o = one();
  if (!isStoneText(o) || o.locked || current().length !== 1) return;
  const d = sizes[o.ss],
    raw = stoneWord(o),
    pts = stoneWordPoints({ ...o, d }, raw);
  const surviving = new Set(geometry(o).map(([x, y]) => x + ',' + y));
  const parts = [];
  for (const [index, { c, from }] of raw.letters.entries()) {
    const ps = pts.slice(from, raw.letters[index + 1]?.from).filter(([x, y]) => surviving.has(x + ',' + y));
    if (!ps.length) return toast('Förstora texten så att varje tecken får plats.');
    const xx = ps.map((p) => p[0]),
      yy = ps.map((p) => p[1]);
    const cx = (Math.min(...xx) + Math.max(...xx)) / 2,
      cy = (Math.min(...yy) + Math.max(...yy)) / 2;
    const w = Math.max(4, Math.max(...xx) - Math.min(...xx) + d),
      h = Math.max(4, Math.max(...yy) - Math.min(...yy) + d);
    const [x, y] = world(o, cx, cy);
    parts.push(
      base('stroke', c, {
        x,
        y,
        w,
        h,
        ss: o.ss,
        gap: o.gap,
        original: o.original,
        a: o.a,
        color: o.color,
        flip: o.flip,
        pts: ps.map(([u, v, k]) => [(u - cx) / w, (v - cy) / h, k]),
      })
    );
  }
  change(() => {
    doc.objects.splice(doc.objects.indexOf(o), 1, ...parts);
    sel = parts.map((p) => p.id);
    tool = 'select';
  });
  toast('Bokstäverna är nu egna stenlager. Ångra för att få tillbaka texten.');
});
