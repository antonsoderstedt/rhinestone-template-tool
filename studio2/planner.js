// All quantities are in millimetres. Neither the DOM nor editor state is needed for verification.
import * as E from './cutEngine';
import { cutBounds4, cutClearance4, sheetPlan } from './check';

export function createStudioPlanner(measurements = () => new Map(), machineToken = () => '') {
  const profile = E.getDefaultMaterialProfile(),
    gap = profile.minimumEdgeSpacingMm;
  const hex = (v) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v),
    n = (v, d = 2) => Number(v).toLocaleString('sv-SE', { maximumFractionDigits: d }),
    value = (v) => (v != null && v !== '' && Number.isFinite(+v) && +v >= 0 ? +v : null);
  const clean = (v) => (typeof v === 'string' ? v.slice(0, 65) : '');
  const quantity = (v) => (Number.isSafeInteger(value(v)) ? value(v) : null);
  const preset = Object.fromEntries(profile.holePresets.map((q) => [q.stoneSize, q]));
  function customHole(ss, d, checked) {
    const token = checked && machineToken();
    return {
      approved: !!token,
      d,
      profile: profile.id,
      confirmation: token ? [profile.id, ss, d].join('/') : null,
      ...(token ? { machineToken: token } : {}),
    };
  }
  function stockOf(key, config) {
    const row = config?.stock?.[key],
      article = clean(row?.article),
      finish = clean(row?.finish);
    return { article, finish, available: quantity(row?.available), unit: value(row?.unit) };
  }
  function inventory(config) {
    const amounts = {};
    for (const key of Object.keys(config?.stock || {})) {
      const [size, ink] = key.split('/'),
        row = stockOf(key, config);
      if (!Object.hasOwn(preset, size) || !hex(ink) || row.available == null) continue;
      amounts[size] = (amounts[size] || 0) + row.available;
    }
    return amounts;
  }
  function defaults(d) {
    const cfg = d.prod4 || {},
      pad = [3, 5, 8, 10].includes(cfg.pad) ? cfg.pad : 5;
    return {
      stock: { ...cfg.stock },
      holes: { ...cfg.holes },
      map: { ...cfg.map },
      pad,
      height: cfg.height === 590 ? 590 : 290,
    };
  }
  function inputRows(raw) {
    const rows = new Map();
    for (const p of raw) {
      const c = p.color.toLowerCase(),
        key = p.ss + '/' + c;
      if (!rows.has(key)) rows.set(key, { ss: p.ss, color: c, key, count: 0, exact: new Set() });
      const row = rows.get(key);
      row.count++;
      if (p.exact) row.exact.add(p.d);
    }
    return [...rows.values()].sort(
      (a, b) => parseInt(a.ss.slice(2)) - parseInt(b.ss.slice(2)) || b.count - a.count
    );
  }
  function choices(rows, cfg) {
    const holes = new Map(),
      stock = new Map(),
      src = new Map();
    for (const row of rows) {
      const ss = row.ss,
        p = preset[ss],
        saved = cfg.holes[ss];
      if (!holes.has(ss)) {
        const local = saved?.approved && (!saved.machineToken || saved.machineToken !== machineToken()) ? { d: saved.d } : saved;
        const { d, ok } = E.studioHole(ss, p.holeDiameterMm, profile.id, measurements(), local),
          vis = E.getStoneSizeProfile(ss).stoneDiameterMm;
        holes.set(ss, { ss, d, vis, p, count: 0, exact: new Set(), ok });
      }
      const h = holes.get(ss);
      h.count += row.count;
      for (const v of row.exact) h.exact.add(v);
      const ink = cfg.map[row.key],
        mapped = hex(ink) ? ink.toLowerCase() : row.color,
        key = ss + '/' + mapped;
      row.mapped = mapped;
      if (!stock.has(key)) stock.set(key, { key, color: mapped, ss, count: 0, ...stockOf(key, cfg) });
      stock.get(key).count += row.count;
      src.set(row.key, stock.get(key));
    }
    return { holes: [...holes.values()], stock: [...stock.values()], src };
  }
  function buildGroups(objects, pts, zones) {
    // Union by zone, edit group and mat lock; attachments always stay together.
    const link = new Map(objects.map((o) => [o.id, o.id])),
      owners = new Map();
    function root(i) {
      while (link.has(i) && link.get(i) !== i) {
        const parent = link.get(i);
        link.set(i, link.get(parent));
        i = parent;
      }
      return i;
    }
    for (const o of objects) {
      for (const k of ['attach', 'group', 'zone']) {
        if (!o[k] || (k === 'zone' && o.group)) continue;
        const token = k + '/' + o[k],
          other = owners.get(token);
        if (other) link.set(root(o.id), root(other));
        else owners.set(token, o.id);
      }
    }
    const obs = new Map(objects.map((o) => [o.id, o])),
      groups = new Map();
    for (const p of pts) {
      const o = obs.get(p.id),
        key = root(p.id);
      if (!groups.has(key))
        groups.set(key, {
          key,
          name: zones?.[o.zone]?.[0] || o.name || 'Motiv',
          locked: !!o.attach,
          pts: [],
          known: !!(o.group || o.attach || o.zone),
        });
      const g = groups.get(key);
      g.pts.push(p);
      g.locked ||= !!o.attach;
    }
    const out = [...groups.values()].sort((a, b) => a.pts[0].x - b.pts[0].x);
    out.forEach((g, i) => {
      g.i = i;
      g.label = i + 1 + ' · ' + g.name;
      g.box = cutBounds4(g.pts);
      for (const p of g.pts) p.group = i;
    });
    return out;
  }
  function flexible(groups, pad, height) {
    // Only translate complete confirmed groups. No rotation or reflow inside a group.
    if (groups.length < 2 || groups.length > 40 || groups.some((g) => !g.known)) return null;
    let pages = [],
      w = 290 - 2 * pad,
      h = height - 2 * pad;
    for (const g of [...groups].sort((a, b) => b.box.h - a.box.h || b.box.w - a.box.w)) {
      if (g.box.w > w || g.box.h > h) return null;
      let sheet = pages.at(-1),
        distance = 2 * pad;
      if (!sheet) {
        sheet = { x: 0, y: 0, w: 0, h: 0, stones: [], cx: 0, cy: 0 };
        pages.push(sheet);
      }
      if (sheet.cx + g.box.w > w) {
        sheet.cx = 0;
        sheet.cy = sheet.h + distance;
      }
      if (sheet.cy + g.box.h > h) {
        sheet = { x: 0, y: 0, w: 0, h: 0, stones: [], cx: 0, cy: 0 };
        pages.push(sheet);
      }
      const dx = sheet.cx - g.box.x,
        dy = sheet.cy - g.box.y;
      for (const p of g.pts) sheet.stones.push({ ...p, x: p.x + dx, y: p.y + dy, dx, dy });
      sheet.w = Math.max(sheet.w, sheet.cx + g.box.w);
      sheet.h = Math.max(sheet.h, sheet.cy + g.box.h);
      sheet.cx += g.box.w + distance;
    }
    return pages;
  }
  function identical(groups) {
    if (groups.length < 2 || groups.length > 40 || groups.some((g) => !g.known)) return false;
    const hash = (g) =>
      g.pts
        .map((p) => [p.ss, p.color, p.d, (p.x - g.box.x).toFixed(6), (p.y - g.box.y).toFixed(6)].join(':'))
        .sort()
        .join(';');
    return new Set(groups.map(hash)).size < groups.length;
  }
  function prepare(objects, raw, cfg, pack, zones, issues = []) {
    const rows = inputRows(raw),
      { holes, stock, src } = choices(rows, cfg),
      ss = new Map(holes.map((r) => [r.ss, r]));
    const errors = issues.map((msg) => ({ msg }));
    if (!raw.length) errors.push({ msg: 'Inga stenar i urvalet.' });
    const pts = raw.map((p, i) => {
      const h = ss.get(p.ss),
        color = src.get(p.ss + '/' + p.color.toLowerCase()).color;
      return { ...p, num: i, vis: h.vis, d: p.exact ? p.d : h.d, color, dx: 0, dy: 0 };
    });
    const invalid = pts.find(
      (p) => !hex(p.color) || !Number.isFinite(p.x + p.y + p.d) || p.d <= p.vis || p.d > p.vis + 2
    );
    if (invalid)
      errors.push({
        msg: 'Granska håldiametern för ' + invalid.ss + '. Den måste vara större än stenen och högst 2 mm större.',
        tab: 'profile',
      });
    if (pts.length > 150000) errors.push({ msg: 'Fler än 150 000 hål. Välj en mindre del för kontroll.' });
    if (invalid || pts.length > 150000)
      return {
        rows,
        stock,
        holes,
        errors,
        pages: [],
        fixed: { sheets: [] },
        pts,
        cfg,
        groups: [],
        approved: false,
      };
    const approved =
      holes.length > 0 && holes.every((h) => h.ok && [...h.exact].every((d) => Math.abs(d - h.d) < 1e-7));
    const groups = buildGroups(objects, pts, zones),
      fixed = sheetPlan(pts, cfg.height, cfg.pad, gap),
      free = flexible(groups, cfg.pad, cfg.height),
      packed = !!(pack && free),
      pages = packed ? free : fixed.sheets;
    if (fixed.conflicts)
      errors.push({
        msg: n(fixed.conflicts) + ' stenpar under ' + n(gap, 3) + ' mm. Visa närmaste paret.',
        pair: fixed.example,
      });
    const counts = new Map();
    pages.forEach((page, i) => {
      page.stones.forEach((p) => {
        p.sheet = i;
        pts[p.num].sheet = i;
      });
      if (page.w > 290 - 2 * cfg.pad + 1e-6 || page.h > cfg.height - 2 * cfg.pad + 1e-6)
        errors.push({ msg: 'Ark ' + (i + 1) + ' ryms inte på mattan.' });
      if (packed && cutClearance4(page.stones, gap).conflicts)
        errors.push({ msg: 'För tätt efter packning på ark ' + (i + 1) + '.' });
      for (const p of page.stones)
        if (groups[p.group].locked) {
          if (!counts.has(p.group)) counts.set(p.group, new Set());
          counts.get(p.group).add(i);
        }
    });
    if (!packed && !fixed.conflicts && pages.length > 1) {
      const c = cutClearance4(pts, gap, 2 * E.ASSUMED_SHEET_SHIFT_MM);
      if (c.conflicts)
        errors.push({ msg: 'För liten marginal mellan två överföringar. Visa skarven.', pair: c.example });
    }
    return {
      rows,
      stock,
      holes,
      errors,
      pages,
      fixed,
      free,
      packed,
      pts,
      cfg,
      groups,
      approved,
      reuse: identical(groups),
      box: cutBounds4(pts),
      lockedSplit: [...counts.values()].some((s) => s.size > 1),
    };
  }
  function svgStone(p) {
    return {
      id: 'p' + p.num,
      center: { x: p.x, y: p.y },
      stoneSize: p.ss,
      holeDiameterMm: p.d,
      metadata: { stoneColour: p.color },
    };
  }
  function createPage(state, page, i) {
    if (state.errors.length) throw Error('Granska underlaget före export.');
    const template = {
      id: 'ark-' + (i + 1),
      name: 'Studio ' + (state.approved ? '' : 'PROV ') + (i + 1),
      unit: 'mm',
      stones: page.stones.map(svgStone),
      metadata: { materialProfileId: profile.id },
    };
    const settings = {
      paddingMm: state.cfg.pad,
      decimalPlaces: 8,
      uncalibratedOverride: !state.approved,
      profile: state.approved
        ? {
            approvedAt: 'bekräftad',
            materialProfileId: profile.id,
            overrides: state.holes.map((h) => ({ stoneSize: h.ss, holeDiameterMm: h.d })),
          }
        : null,
    };
    const svg = E.createBasicSvgExport(template, settings);
    E.verifyCutSheets(template, [svg], settings);
    return svg;
  }
  function checkPage(state, svg, i, seen) {
    // Independent pass using the actual serialized circles. Undo translations, check original and material.
    const page = state.pages[i],
      local = new Map(page.stones.map((p) => ['p' + p.num, p]));
    const number = (s, k) => Number(s.match(new RegExp(' ' + k + '="([^"]+)"'))?.[1]);
    const width = +svg.match(/\bwidth="([^"]+)mm"/)?.[1],
      height = +svg.match(/\bheight="([^"]+)mm"/)?.[1];
    if (!(width <= 290 + 1e-6 && height <= state.cfg.height + 1e-6)) throw Error('Fel på arkmått.');
    for (const [tag] of svg.matchAll(/<circle\b[^>]*>/g)) {
      const id = tag.match(/ data-stone-id="([^"]+)"/)?.[1],
        p = local.get(id);
      if (!p || seen[p.num]) throw Error('Dubblett eller främmande hål.');
      const x = number(tag, 'cx') - p.dx,
        y = number(tag, 'cy') - p.dy,
        d = 2 * number(tag, 'r'),
        source = state.pts[p.num];
      if (
        !(
          Math.abs(x - source.x) < 1e-6 &&
          Math.abs(y - source.y) < 1e-6 &&
          Math.abs(d - source.d) < 1e-6 &&
          tag.includes(' data-stone-size="' + source.ss + '"') &&
          tag.includes(' data-stone-colour="' + source.color + '"')
        )
      )
        throw Error('Förändrat hål, SS eller färg.');
      seen[p.num] = { x, y, d, vis: source.vis, sheet: i };
    }
  }
  function checkAll(state, seen) {
    if (seen.filter(Boolean).length !== state.pts.length) throw Error('Saknade hål efter sammansättning.');
    if (cutClearance4(seen, gap, 2 * E.ASSUMED_SHEET_SHIFT_MM).conflicts)
      throw Error('Avstånd eller skarv efter sammansättning.');
  }

  return { n, profile, gap, preset, stockOf, inventory, defaults, customHole, prepare, createPage, checkPage, checkAll };
}
