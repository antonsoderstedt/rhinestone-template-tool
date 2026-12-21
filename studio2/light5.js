// A view-only optical treatment. Never changes the design or a material assignment.
const light5 = {
  finish: 'design',
  ground: 'area',
  angle: -34,
  power: 74,
  flat: false,
  map: null,
  key: '',
  cache: new Map(),
  pointer: null,
};
const onCloth5 = () =>
  mode === 'preview' && !light5.flat && wearId(doc) !== 'blank' && ['area', 'all'].includes(light5.ground);
function setView5() {
  if (wearId(doc) === 'blank' && ['area', 'all'].includes(light5.ground)) light5.ground = 'work';
  if (mode === 'garment') light5.ground = focusPocket ? 'area' : 'all';
  light5.flat = false;
}
function lightBox5() {
  if (light5.ground === 'all' || !visible().length) return wearCalc(doc).box;
  const b = bounds(visible()),
    [, x, y, w, h] = wearZone(doc);
  const cx = b.x + doc.dx,
    cy = b.y + doc.dy,
    close = Math.abs(cx - x) < w * 1.35 && Math.abs(cy - y) < h * 1.35;
  const bw = Math.max(52, b.w * 1.32),
    bh = Math.max(60, b.h * 1.4);
  return close ? [Math.max(bw, w * 1.52), Math.max(bh, h * 1.68), cx, cy] : [bw, bh, cx, cy];
}
function lightBar5() {
  const a = light5,
    disabled = a.flat ? 'disabled' : '';
  return (
    '<div class="lights5"><select aria-label="Bakgrund" id="ground5" ' +
    disabled +
    '>' +
    options(
      {
        ...(wearId(doc) === 'blank' ? {} : { area: 'Närbild på plagg', all: 'Hela plagget' }),
        work: 'Arbetsyta',
        dark: 'Grafit',
        cream: 'Porslin',
      },
      a.ground
    ) +
    '</select><select id="finish5" aria-label="Simulerad ytfinish" ' +
    disabled +
    '>' +
    options(
      { design: 'Motivets färger', crystal: 'Kristall', ab: 'Kristall AB', black: 'Svart strass' },
      a.finish
    ) +
    '</select>' +
    '<label title="Dra över bilden för att flytta ljuset">' +
    I('Sun') +
    '<input type="range" min="-180" max="180" id="angle5" aria-label="Sidoljusets vinkel" value="' +
    a.angle +
    '" ' +
    disabled +
    '><output>' +
    a.angle +
    '°</output></label>' +
    '<label>Styrka<input type="range" id="power5" min="0" max="100" aria-label="Ljusstyrka" value="' +
    a.power +
    '" ' +
    disabled +
    '></label>' +
    '<button id="flat5" aria-pressed="' +
    a.flat +
    '" class="' +
    (a.flat ? 'active' : '') +
    '" title="Se den exakta hålbilden utan ljuseffekter">' +
    I('CircleDot') +
    (a.flat ? 'Visa strass' : 'Kontrollvy') +
    '</button></div>'
  );
}
function lightingRender5() {
  resetView();
  render();
  if (!onCloth5()) {
    fitAll();
    paint();
  }
}
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.id === 'ground5' || el.id === 'finish5') {
    light5[el.id.slice(0, -1)] = el.value;
    if (el.id === 'ground5') {
      lightingRender5();
      $('#ground5').focus();
    } else paint();
  } else if (['angle5', 'power5'].includes(el.id)) {
    light5[el.id.slice(0, -1)] = Number(el.value);
    $('#angle5+output').textContent = light5.angle + '°';
    paint();
  }
});
document.addEventListener('click', (ev) => {
  if (ev.target.closest('#flat5')) {
    light5.flat = !light5.flat;
    lightingRender5();
    $('#flat5').focus();
  }
});
function pointLight5(ev) {
  const b = canvas.getBoundingClientRect();
  light5.angle = Math.round(clamp((360 * (ev.clientX - b.left)) / b.width - 180, -180, 180));
  $('#angle5').value = light5.angle;
  $('#angle5+output').textContent = light5.angle + '°';
  paint();
}
canvas.addEventListener('pointerdown', (ev) => {
  if (mode !== 'preview' || tool === 'pan' || moveKey || ev.button !== 0 || light5.flat || contacts20.size) return;
  canvas.setPointerCapture(ev.pointerId);
  light5.pointer = ev.pointerId;
  pointLight5(ev);
});
canvas.addEventListener('pointermove', (ev) => {
  if (mode === 'preview' && ev.pointerId === light5.pointer) pointLight5(ev);
});
canvas.addEventListener('lostpointercapture', () => (light5.pointer = null));
function prepareMap5() {
  const key = wearKey();
  if (light5.key === key) return;
  light5.key = key;
  light5.map = null;
  const c = wearCalc(doc),
    [w, h, x, y] = c.box,
    s = 840 / Math.max(w, h);
  const frame = document.createElement('canvas'),
    W = (frame.width = Math.round(w * s)),
    H = (frame.height = Math.round(h * s));
  const l = x - w / 2,
    t = y - h / 2,
    source =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      W +
      '" height="' +
      H +
      '" viewBox="' +
      [l, t, w, h].join(' ') +
      '">' +
      c.art() +
      '</svg>';
  const img = new Image();
  img.onload = () => {
    if (light5.key !== key) return;
    try {
      const a = frame.getContext('2d', { willReadFrequently: true });
      a.filter = 'blur(1.3px)';
      a.drawImage(img, 0, 0);
      const pixels = a.getImageData(0, 0, W, H).data,
        m = new Uint8Array(W * H);
      for (let i = 0; i < m.length; i++) m[i] = (pixels[4 * i] + pixels[4 * i + 1] * 2 + pixels[4 * i + 2]) / 4;
      light5.map = { m, W, H, s, l, t };
      if (onCloth5()) paint();
    } catch {
      light5.map = null;
    }
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source);
}
function finishSprite5(ink, bucket, turn) {
  const key = ink + '/' + bucket + '/' + turn + '/' + light5.finish;
  if (light5.cache.has(key)) return light5.cache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 72;
  const a = c.getContext('2d'),
    kind = light5.finish,
    ab = kind === 'ab',
    dark = kind === 'black',
    deg = Math.PI / 6;
  const colors = ['#ffc9ce', '#ffdca7', '#e8f7a5', '#bdfae5', '#9ae3ff', '#adadff', '#e1b5fa', '#fffbd5'];
  a.translate(36, 36);
  a.rotate(turn * deg);
  a.beginPath();
  a.arc(0, 1, 32, 0, Math.PI * 2);
  a.fillStyle = '#14172a99';
  a.fill();
  a.beginPath();
  a.arc(0, 0, 30, 0, Math.PI * 2);
  a.fillStyle = dark ? '#11121d' : ab ? '#c3d5ff' : kind === 'crystal' ? '#dfeafa' : ink;
  a.fill();
  a.lineWidth = 1.6;
  a.strokeStyle = '#ffffff91';
  a.stroke();
  const glow = bucket / 11;
  for (let j = 0; j < 12; j++) {
    const m = Math.cos(j * deg),
      light = Math.max(0, m * 0.46 + glow * 0.52 + (j % 3 === 0 ? 0.19 : -0.04));
    a.beginPath();
    a.moveTo(14, -4);
    a.lineTo(29, -7.75);
    a.lineTo(29, 7.75);
    a.lineTo(14, 4);
    a.closePath();
    a.fillStyle = ab ? colors[(j + turn) % 8] : dark ? '#b8c2de' : '#fff';
    a.globalAlpha = light * (dark ? 0.64 : 1);
    a.fill();
    a.fillStyle = dark ? '#030414' : '#122147';
    a.globalAlpha = Math.max(0, 0.52 - light * 0.75);
    a.fill();
    a.rotate(deg);
  }
  a.globalAlpha = 1;
  const g = a.createLinearGradient(-14, -7, 14, 7);
  g.addColorStop(0, dark ? '#030412' : '#1a194a6b');
  g.addColorStop(0.55, ab ? colors[(turn + 3) % 8] : '#ffffff09');
  g.addColorStop(1, '#ffffffcd');
  a.beginPath();
  a.arc(0, 0, 15, 0, 7);
  a.fillStyle = g;
  a.fill();
  a.beginPath();
  a.arc(18, 1, 3 + glow * 4, 0, 7);
  a.fillStyle = '#fff';
  a.globalAlpha = glow;
  a.fill();
  if (light5.cache.size > 2100) light5.cache.clear();
  light5.cache.set(key, c);
  return c;
}
function previewStone5(p, u, v, r) {
  const a = light5;
  if (a.flat) {
    stone(ctx, u, v, r / 0.94, '#222436', true);
    return;
  }
  const angle = rad(a.angle),
    power = a.power / 100;
  const seed = Math.sin(p.x * 23.13 + p.y * 70.76) * 439.723,
    phase = (seed - Math.floor(seed)) * 6.283;
  let fold = 0;
  if (onCloth5() && a.map) {
    const { m, W, H, s, l, t } = a.map,
      i = Math.round((p.x + doc.dx - l) * s),
      j = Math.round((p.y + doc.dy - t) * s);
    if (i >= 3 && j >= 3 && i < W - 3 && j < H - 3) {
      const q = j * W + i;
      fold = clamp(
        ((m[q + 3] - m[q - 3]) * Math.cos(angle)) / 72 + ((m[q + W * 3] - m[q - W * 3]) * Math.sin(angle)) / 72,
        -0.55,
        0.55
      );
    }
  }
  const spec = Math.pow(Math.max(0, Math.cos(phase - angle + fold)), 12),
    brightness = clamp(0.17 + power * (0.35 + 0.55 * spec + fold), 0, 1);
  const turn = (Math.round((6 * (angle + fold)) / Math.PI + phase * 0.21) + 12) % 12;
  if (r < 1.6) {
    const color =
      a.finish === 'black'
        ? '#141623'
        : a.finish === 'crystal'
          ? '#f2f7ff'
          : a.finish === 'ab'
            ? ['#ffe9b6', '#c8fcfa', '#ffcfe3', '#c8cbff'][turn % 4]
            : p.color;
    ctx.globalAlpha = 0.5 + brightness / 2;
    stone(ctx, u, v, r, color, true);
    ctx.globalAlpha = 1;
    return;
  }
  const dim = r * 2.35;
  ctx.globalAlpha = 0.78 + brightness * 0.22;
  ctx.drawImage(finishSprite5(p.color, Math.round(brightness * 11), turn), u - dim / 2, v - dim / 2, dim, dim);
  if (spec > 0.982 && r > 2.2 && power > 0.2) {
    ctx.globalAlpha = power * (a.finish === 'black' ? 0.46 : 0.84);
    glint(u, v, r * (1.9 + power));
  }
  ctx.globalAlpha = 1;
}
