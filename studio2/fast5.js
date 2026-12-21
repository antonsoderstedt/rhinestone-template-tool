// The edit surface always owns millimetre geometry. This cache holds only pixels for a gesture.
const speed5 = { on: true, samples: [], frames: [], layer: null, points: null, bin: null, last: null, job: 0 };
window.fastMode5 = (value) => {
  speed5.on = !!value;
  resetFast5();
  paint();
};
function resetFast5() {
  const q = speed5;
  q.cancelIndex?.();
  q.cancelIndex = null;
  q.base = false;
  q.prev = null;
  q.bin = null;
  q.points = null;
  q.job++;
  if (q.layer) {
    q.layer.remove();
    q.layer = null;
  }
}
function prepareFast5(ps) {
  if (drag || !speed5.on || !drawing4() || seamOpen4() || brush.kind === 'eraser') return;
  speed5.base = [vp.W, vp.H, vp.x, vp.y, vp.z];
  speed5.points = ps;
  if (ps.length >= 1000 && brush.avoid) {
    const k = speed5.job;
    const prepare = () => {
      if (k === speed5.job && ps === speed5.points && !speed5.bin) speed5.bin = stoneBins4(ps);
    };
    if (ps.length >= 8000 && window.Worker) {
      speed5.cancelIndex = queueIndex5(
        ps,
        (bins) => {
          if (k === speed5.job && ps === speed5.points && !speed5.bin) speed5.bin = stoneBins4(ps, bins);
        },
        prepare
      );
    } else if (window.requestIdleCallback) requestIdleCallback(prepare, { timeout: 160 });
    else setTimeout(prepare, 20);
  }
}
function near5() {
  return speed5.points ? (speed5.bin ??= stoneBins4(speed5.points)) : stoneBins4(all());
}
function drawFast5() {
  if (
    !speed5.on ||
    !speed5.base ||
    !drag?.line ||
    drag.seam ||
    !drawing4() ||
    seamOpen4() ||
    brush.kind === 'eraser'
  )
    return false;
  const [W, H, x, y, z] = speed5.base;
  if (stage.clientWidth !== W || stage.clientHeight !== H || vp.x !== x || vp.y !== y || vp.z !== z) return false;
  if (!speed5.layer) {
    const layer = document.createElement('canvas');
    layer.setAttribute('aria-hidden', 'true');
    layer.width = canvas.width;
    layer.height = canvas.height;
    layer.id = 'ink5';
    canvas.after(layer);
    layer.getContext('2d').scale(layer.width / W, layer.height / H);
    speed5.layer = layer;
  }
  const main = ctx;
  try {
    ctx = speed5.layer.getContext('2d');
    if (speed5.prev) ctx.clearRect(...speed5.prev);
    let l = W,
      r = 0,
      t = H,
      b = 0;
    const add = ([a, c]) => {
      if (a < l) l = a;
      if (a > r) r = a;
      if (c < t) t = c;
      if (c > b) b = c;
    };
    const radius = (sizes[brush.ss] * z) / 2;
    for (const p of drag.line) {
      const u = screen(...p);
      add(u);
      stone(ctx, u[0], u[1], radius, brush.color);
    }
    for (const p of drag.denied || []) add(screen(...p));
    if (drag.quick) {
      for (const p of drag.path) add(screen(...p));
      for (const p of drag.quick.ctrl) add(screen(...p));
    }
    drawOverlay4();
    const pad = radius + 10;
    speed5.prev = [l - pad, t - pad, Math.max(0, r - l + 2 * pad), Math.max(0, b - t + 2 * pad)];
  } finally {
    ctx = main;
  }
  return true;
}
function measurePen5(ev) {
  if (!drag?.line) return;
  speed5.start = Math.min(ev.timeStamp || performance.now(), performance.now());
}
function penDone5() {
  if (!drag?.line || !speed5.start) return;
  const start = speed5.start,
    frames = speed5.frames,
    ms = performance.now() - start;
  requestAnimationFrame(() => {
    frames.push(performance.now() - start);
    if (frames.length > 600) frames.shift();
  });
  speed5.samples.push(ms);
  if (speed5.samples.length > 600) speed5.samples.shift();
  speed5.start = 0;
}
function performanceInfo5() {
  const p = speed5.samples.slice().sort((a, b) => a - b),
    f = speed5.frames.slice().sort((a, b) => a - b);
  return p.length
    ? 'Ritning · ' +
        lengthLabelTime5(p[Math.ceil(p.length * 0.95) - 1]) +
        ' ms' +
        (f.length ? ' · Till nästa bildruta ' + lengthLabelTime5(f[Math.ceil(f.length * 0.95) - 1]) + ' ms' : '') +
        ' · 95:e percentilen för ' +
        p.length +
        ' mätningar'
    : 'Rita ett streck för att mäta svarstiden här.';
}
const lengthLabelTime5 = (n) => n.toLocaleString('sv-SE', { maximumFractionDigits: 2 });

// Keep the actual stone objects in the editor. Transfer only XY and return
// indexes in original order so snapping ties resolve exactly as on the CPU.
function indexWorker5(data) {
  const bins = new Map();
  for (let i = 0; i < data.length; i += 2) {
    const k = Math.floor(data[i] / 24) * 1e6 + Math.floor(data[i + 1] / 24);
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(i / 2);
  }
  return bins;
}
function queueIndex5(ps, done, fallback) {
  let url, worker;
  const stop = () => {
    worker?.terminate();
    if (url) {
      URL.revokeObjectURL(url);
      url = null;
    }
  };
  try {
    url = URL.createObjectURL(
      new Blob(['const index=' + indexWorker5.toString() + ';onmessage=ev=>postMessage(index(ev.data))'], {
        type: 'text/javascript',
      })
    );
    worker = new Worker(url);
    const data = new Float64Array(2 * ps.length);
    for (let i = 0; i < ps.length; i++) {
      data[i * 2] = ps[i].x;
      data[i * 2 + 1] = ps[i].y;
    }
    worker.onmessage = (event) => {
      stop();
      done(event.data);
    };
    worker.onerror = (ev) => {
      ev.preventDefault();
      stop();
      fallback();
    };
    worker.postMessage(data, [data.buffer]);
  } catch {
    stop();
    fallback();
  }
  return stop;
}
