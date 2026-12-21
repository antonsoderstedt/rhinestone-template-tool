let rulers = true,
  measureUnit = 'mm';
function lengthLabel(mm) {
  return decimal4(Number((measureUnit === 'cm' ? mm / 10 : mm).toFixed(measureUnit === 'cm' ? 3 : 2)));
}
function ruleScale() {
  const { W, H, x, y, z } = vp,
    step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((v) => v * z > 53) || 5000;
  const ox = x - (doc.w * z) / 2,
    oy = y - (doc.h * z) / 2;
  ctx.save();
  if (showGrid) {
    ctx.beginPath();
    ctx.strokeStyle = '#9199c21c';
    ctx.lineWidth = 1;
    const gap = (step * z) / 5;
    for (let u = ox % gap; u < W; u += gap) {
      ctx.moveTo(u, 0);
      ctx.lineTo(u, H);
    }
    for (let v = oy % gap; v < H; v += gap) {
      ctx.moveTo(0, v);
      ctx.lineTo(W, v);
    }
    ctx.stroke();
  }
  if (rulers) {
    ctx.fillStyle = '#fafafff5';
    ctx.fillRect(0, 0, W, 22);
    ctx.fillRect(0, 0, 22, H);
    ctx.strokeStyle = '#c9ccda';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(21.5, H);
    ctx.lineTo(21.5, 21.5);
    ctx.lineTo(W, 21.5);
    ctx.stroke();
    ctx.font = '10px "Public Sans", sans-serif';
    ctx.fillStyle = '#50546b';
    for (const [offset, max, vertical] of [
      [ox, W, false],
      [oy, H, true],
    ]) {
      const b = current().filter((t) => !t.hidden);
      if (b.length) {
        const box = bounds(b),
          low = vertical ? box.y - box.h / 2 : box.x - box.w / 2;
        ctx.fillStyle = '#8660ee29';
        if (vertical) ctx.fillRect(0, y + low * z, 21, box.h * z);
        else ctx.fillRect(x + low * z, 0, box.w * z, 21);
      }
      ctx.fillStyle = '#50546b';
      for (let j = Math.ceil(((22 - offset) * 5) / (z * step)); offset + (j * z * step) / 5 < max; j++) {
        const u = Math.floor(offset + (j * z * step) / 5) + 0.5;
        ctx.save();
        if (vertical) {
          ctx.translate(0, u);
          ctx.rotate(-Math.PI / 2);
        } else ctx.translate(u, 0);
        ctx.beginPath();
        ctx.moveTo(0, 22);
        ctx.lineTo(0, j % 5 ? 17 : 11);
        ctx.stroke();
        if (j % 5 === 0) ctx.fillText(lengthLabel((j * step) / 5), 2, 11);
        ctx.restore();
      }
    }
  }
  ctx.restore();
}
function rotateSelection(d, p, shift) {
  const b = d.start;
  let a = ((Math.atan2(p.y - b.y, p.x - b.x) - d.angle) * 180) / Math.PI;
  let angle = Math.round((a + b.a) / (shift ? 15 : 1)) * (shift ? 15 : 1);
  if (snap && !shift && Math.abs(angle - 90 * Math.round(angle / 90)) < 3) angle = 90 * Math.round(angle / 90);
  const delta = angle - b.a;
  d.degrees = ((angle % 360) + 360) % 360;
  for (const [o, t] of d.items) {
    o.a = (t.a + delta) % 360;
    const x = t.x - b.x,
      y = t.y - b.y;
    o.x = b.x + Math.cos(rad(delta)) * x - Math.sin(rad(delta)) * y;
    o.y = b.y + Math.cos(rad(delta)) * y + Math.sin(rad(delta)) * x;
  }
}
function resizeSelection(d, p, shift) {
  const u = { ...d.start, flip: false },
    [x, y] = local(u, p.x, p.y);
  const dx = d.grip.includes('w') ? -1 : d.grip.includes('e') ? 1 : 0,
    dy = d.grip.includes('n') ? -1 : d.grip.includes('s') ? 1 : 0;
  let w = dx ? clamp(x * dx + u.w / 2, 2, 1200) : u.w,
    h = dy ? clamp(y * dy + u.h / 2, 2, 1200) : u.h;
  if (d.items.length > 1 || (dx && dy && lockRatio !== shift)) {
    const scale = clamp(
      dx && dy ? (w * u.w + h * u.h) / (u.w * u.w + u.h * u.h) : dx ? w / u.w : h / u.h,
      2 / Math.min(u.w, u.h),
      1200 / Math.max(u.w, u.h)
    );
    w = u.w * scale;
    h = u.h * scale;
  }
  const [cx, cy] = world(u, ((w - u.w) * dx) / 2, ((h - u.h) * dy) / 2);
  for (const [o, t] of d.items) {
    o.x = cx + ((t.x - u.x) * w) / u.w;
    o.y = cy + ((t.y - u.y) * h) / u.h;
    o.w = (t.w * w) / u.w;
    o.h = (t.h * h) / u.h;
  }
}
function dimensions(o, u, v, h) {
  const txt =
    drag?.degrees != null ? drag.degrees + '°' : lengthLabel(o.w) + ' × ' + lengthLabel(o.h) + ' ' + measureUnit;
  return (
    '<div class="dimensions" style="left:' +
    clamp(u, 103, vp.W - 78) +
    'px;top:' +
    clamp(v + h / 2 + 10, 29, vp.H - 88) +
    'px">' +
    txt +
    '</div>'
  );
}
function flipObjects(ls, vertical = false) {
  const b = bounds(ls);
  for (const t of ls.filter((o) => !o.locked)) {
    t.flip = !t.flip;
    if (vertical) {
      t.y = 2 * b.y - t.y;
      t.a = (180 - t.a) % 360;
    } else {
      t.x = 2 * b.x - t.x;
      t.a = -t.a;
    }
  }
}
function arrangeList(items, front) {
  const rest = doc.objects.filter((t) => !items.includes(t));
  doc.objects = front ? [...rest, ...items] : [...items, ...rest];
}
