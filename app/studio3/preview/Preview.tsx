'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Move3d, Wind, Box, Camera, Download, Focus, Minus, Plus, RotateCcw, Sun } from 'lucide-react';
import { garmentName, photoFor } from './ground';
import { measureText } from '../parts/data';
import { viewSide, wrap, studioModel, textile } from './fit';
import { photographic } from '../../../studio2/wardrobe';
import { clamp, dimensions, initialView, type Frame, type Print, type View } from './framing';
import { cameraBearing, inspectArea, targetZones } from './inspection';
import { materials, type Materials, type Renderer } from './materials';
import { fabrics, lighting, type Fabric, type Lighting } from './finishes';
import styles from './Preview.module.css';

const unavailable = '3D kunde inte visas. Du kan fortsätta i den plana vyn.';
const noImage = 'Förhandsvisningen kunde inte laddas. Kontrollera plaggfotot.';
type Active = { source: Materials; reverse?: Materials; renderer: Renderer; space: boolean; scene?: symbol };

export default function Preview({
  garment,
  dots,
  vinyl,
  name,
  selectSide,
  reverse,
  initial3d = false,
}: Print & {
  name: string;
  reverse: Print;
  initial3d?: boolean;
  selectSide?: (side: Print['garment']['side']) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [active, setActive] = useState<Active>();
  const [view, setView] = useState(initialView);
  const [space, setSpace] = useState(initial3d);
  const [wind, setWind] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const lightId = useId();
  const [swatch, setSwatch] = useState<{ scene?: symbol; fabric: Fabric; failed: boolean }>();
  const face = space ? viewSide(garment.side, view.yaw) : garment.side;
  const bearing = (Math.round(view.yaw) + (garment.side === 'front' ? 360 : 540)) % 360;
  const missing = active?.renderer.missingBySide?.[face] ?? active?.renderer.missing ?? 0;
  const otherFace = face === 'back' ? 'front' : 'back';
  const otherMissing = active?.renderer.missingBySide?.[otherFace] ?? 0;
  const currentPrint = face === garment.side ? { dots, vinyl } : reverse;
  const custom = !!(photoFor(garment) || photoFor(reverse.garment));
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const drag = useRef<{ x: number; y: number; id: number; rotate: boolean; start: View } | null>(null);
  const source = active?.source;
  const shown = face === garment.side ? source : active?.reverse;
  const current =
    source?.print.garment === garment && source.print.dots === dots && source.print.vinyl === vinyl;
  const ready =
    !!active && current && active.space === space && (!space || active.reverse?.print === reverse);
  const zones = useMemo(() => targetZones({ ...garment, side: face }), [garment, face]);
  const fabric = view.fabric ?? textile(garment);
  const needsSwatch = ready && !!active.renderer.prepareFabric;
  const sampled = !needsSwatch || (swatch?.scene === active?.scene && swatch?.fabric === fabric);

  useEffect(() => {
    if (!needsSwatch || !active?.renderer.prepareFabric) return;
    const { scene } = active;
    const task = new AbortController();
    // An unreadable local swatch must never strand the PNG buttons.
    const timeout = setTimeout(() => {
      complete(true);
      task.abort();
    }, 8000);
    function complete(failed: boolean) {
      clearTimeout(timeout);
      if (!task.signal.aborted) setSwatch({ scene, fabric, failed });
    }
    active.renderer.prepareFabric(fabric, task.signal).then(
      () => complete(false),
      () => complete(true)
    );
    return () => {
      clearTimeout(timeout);
      task.abort();
    };
  }, [active, fabric, needsSwatch]);

  useEffect(() => {
    const task = new AbortController();
    materials({ garment, dots, vinyl }, task.signal)
      .then((source) => {
        if (!task.signal.aborted) {
          setNotice('');
          setActive({ source, renderer: source.flat, space: false });
        }
      })
      .catch(() => {
        if (!task.signal.aborted) setNotice(noImage);
      });
    return () => task.abort();
  }, [garment, dots, vinyl]);

  useEffect(() => {
    if (!source || !space || !current) return;
    const task = new AbortController();
    let done = false;
    let scene: Renderer | undefined;
    function failed() {
      if (done || !source) return;
      setActive({ source, renderer: source.flat, space: false });
      setSpace(false);
      setNotice(unavailable);
    }
    Promise.all([import('./space'), materials(reverse, task.signal)])
      .then(async ([{ spatialView }, other]) => {
        if (done) return;
        scene = await spatialView(source, other, failed, task.signal);
        if (done) return scene.dispose();
        setActive({ source, reverse: other, renderer: scene, space: true, scene: Symbol() });
      })
      .catch(failed);
    return () => {
      done = true;
      task.abort();
      scene?.dispose();
    };
  }, [source, space, current, reverse]);

  useEffect(() => {
    const out = canvas.current;
    if (!out || !active || !ready) return;
    let raf = 0,
      previous = 0;
    if (!wind) active.renderer.reset?.();
    function draw() {
      if (!out || !active) return;
      const w = out.clientWidth,
        h = out.clientHeight;
      if (!w || !h) return;
      const scale = Math.min(2, devicePixelRatio || 1, 2048 / Math.max(w, h));
      if (out.width !== Math.round(w * scale) || out.height !== Math.round(h * scale)) {
        out.width = Math.round(w * scale);
        out.height = Math.round(h * scale);
      }
      try {
        if (space && wind) {
          const t = performance.now();
          const material = view.fabric ?? textile(garment);
          active.renderer.step?.(
            previous ? Math.min((t - previous) / 1000, 0.05) : 1 / 60,
            0.72,
            fabrics[material].stiffness
          );
          previous = t;
        }
        active.renderer.draw(out, view);
        if (space && wind) raf = requestAnimationFrame(draw);
      } catch {
        if (space) {
          setActive({ source: active.source, renderer: active.source.flat, space: false });
          setSpace(false);
          setNotice(unavailable);
        } else setNotice(noImage);
      }
    }
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(out);
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [active, ready, space, view, wind, garment, swatch]);

  function update(changes: Partial<View>) {
    setView((prev) => ({ ...prev, ...changes }));
  }
  function inspect(side: Print['garment']['side'], region: Frame) {
    const c = canvas.current;
    const opposite = garment.side !== side;
    const target = opposite ? active?.reverse : source;
    if (!ready || !target || !c?.clientWidth || !c.clientHeight) return;
    const box = (opposite ? active.renderer.reverseBox : active.renderer.focusBox) ?? target.box;
    update(
      inspectArea(
        box,
        region,
        target.print.garment,
        c.clientWidth / c.clientHeight,
        space && !custom,
        garment.side
      )
    );
  }
  function zoomBy(factor: number, x = 0, y = 0) {
    setView((prev) => {
      const zoom = clamp(prev.zoom * factor, 1, 12);
      const pan = (p: number, origin: number) =>
        zoom === 1 ? 0 : origin + ((p - origin) * zoom) / prev.zoom;
      return { ...prev, zoom, panX: pan(prev.panX, x), panY: pan(prev.panY, y) };
    });
  }
  useEffect(() => {
    const stage = canvas.current;
    if (!stage) return;
    function wheel(e: WheelEvent) {
      if (!stage || e.ctrlKey || e.metaKey || !e.deltaY) return;
      e.preventDefault();
      const rect = stage.getBoundingClientRect();
      const delta = clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -110, 110);
      zoomBy(
        Math.exp(-0.0028 * delta),
        (e.clientX - rect.left) / rect.width - 0.5,
        (e.clientY - rect.top) / rect.height - 0.5
      );
    }
    stage.addEventListener('wheel', wheel, { passive: false });
    return () => stage.removeEventListener('wheel', wheel);
  }, []);

  function show3D(enabled: boolean) {
    if (space === enabled || !source) return;
    setNotice('');
    setSpace(enabled);
    if (!enabled) {
      setWind(false);
      setActive({ source, renderer: source.flat, space: false });
      if (face !== garment.side) {
        setView(initialView);
        selectSide?.(face);
      }
    }
  }
  async function save(both = false) {
    if (!ready || !sampled || !active || !canvas.current || saving) return;
    setSaving(true);
    try {
      const saved = document.createElement('canvas');
      const area = canvas.current;
      if (both && space) {
        // Freeze motion for both exposures. The same frame of the cloth
        // solver supplies both sides independently of the editing camera.
        saved.width = 3200;
        saved.height = 1920;
        const tile = document.createElement('canvas');
        tile.width = saved.width / 2;
        tile.height = saved.height;
        const ctx = saved.getContext('2d')!;
        for (const [i, side] of (['front', 'back'] as const).entries()) {
          const yaw = side === garment.side ? 0 : 180;
          active.renderer.draw(tile, { ...view, zoom: 1, panX: 0, panY: 0, pitch: 0, yaw });
          ctx.drawImage(tile, i * tile.width, 0);
        }
      } else {
        Object.assign(saved, dimensions(area.clientWidth / area.clientHeight, 2560));
        active.renderer.draw(saved, view);
      }
      const png = await new Promise<Blob | null>((resolve) => saved.toBlob(resolve, 'image/png'));
      if (!png) throw Error();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(png);
      a.download =
        [
          name.replace(/[^\p{L}\p{N}_-]+/gu, '-'),
          both ? 'fram-och-bak' : face === 'back' ? 'bak' : 'fram',
          space ? '3d' : 'foto',
        ].join('-') + '.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      setNotice('Det gick inte att spara PNG-bilden. Försök igen i den plana vyn.');
    } finally {
      setSaving(false);
    }
  }
  const label = garmentName(garment) + ' · ' + (face === 'back' ? 'Bak' : 'Fram');
  const instructions = space
    ? 'Dra för att rotera 360°. Skift + dra flyttar plagget.'
    : 'Dra för att flytta och skrolla för att zooma.';
  const illustrated = !photoFor(garment) && ((current && source.fallback) || !photographic(garment.model));
  return (
    <div className={styles.panel}>
      <div className={styles.toolbar}>
        <div className={styles.segment}>
          <button type="button" aria-pressed={!space} onClick={() => show3D(false)}>
            <Camera size={16} />
            Foto
          </button>
          <button type="button" aria-pressed={space} onClick={() => show3D(true)} disabled={!current}>
            <Box size={16} />
            3D
          </button>
        </div>
        {selectSide && (
          <div className={styles.segment} role="group" aria-label="Plaggsida">
            {(['front', 'back'] as const).map((side) => (
              <button
                key={side}
                type="button"
                aria-pressed={side === face}
                onClick={() => {
                  if (space) {
                    update({ yaw: side === garment.side ? 0 : 180, pitch: 0, zoom: 1, panX: 0, panY: 0 });
                    return;
                  }
                  if (side === garment.side) return;
                  setNotice('');
                  update({ zoom: 1, panX: 0, panY: 0 });
                  selectSide(side);
                }}
              >
                {side === 'front' ? 'Fram' : 'Bak'}
              </button>
            ))}
          </div>
        )}
        <span className={styles.name}>
          {garmentName(garment)} ·{' '}
          {currentPrint.dots.length || currentPrint.vinyl.length
            ? currentPrint.dots.length.toLocaleString('sv-SE') +
              ' stenar · ' +
              currentPrint.vinyl.length +
              ' vinyldelar'
            : 'Inga synliga motiv'}
        </span>
        {space && (
          <button
            type="button"
            className={styles.pair}
            disabled={!ready || !sampled || saving}
            title="Spara båda sidorna bredvid varandra i en PNG-bild"
            onClick={() => save(true)}
          >
            <Download size={16} /> Fram + bak
          </button>
        )}
        <button
          type="button"
          className={styles.save}
          disabled={!ready || !sampled || saving || notice === noImage}
          onClick={() => save()}
        >
          <Download size={16} />
          {saving ? 'Sparar…' : 'Spara PNG'}
        </button>
      </div>
      <div className={styles.stage}>
        <canvas
          ref={canvas}
          tabIndex={0}
          aria-label={label + '. ' + instructions + ' Använd piltangenterna eller plus och minus.'}
          onKeyDown={(e) => {
            const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
            const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
            if (dx || dy) {
              if (space && !e.shiftKey)
                update({ yaw: wrap(view.yaw + dx * 5), pitch: clamp(view.pitch + dy * 5, -35, 35) });
              else update({ panX: view.panX + dx * 0.04, panY: view.panY + dy * 0.04 });
            } else if (e.key === '+' || e.key === '=') zoomBy(1.3);
            else if (e.key === '-') zoomBy(1 / 1.3);
            else return;
            e.preventDefault();
            e.stopPropagation();
          }}
          onPointerDown={(e) => {
            if (e.button !== 0 || !e.isPrimary) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              id: e.pointerId,
              start: view,
              rotate: space && !e.shiftKey,
            };
          }}
          onPointerMove={(e) => {
            const hold = drag.current;
            if (!hold || hold.id !== e.pointerId) return;
            const dx = (e.clientX - hold.x) / e.currentTarget.clientWidth;
            const dy = (e.clientY - hold.y) / e.currentTarget.clientHeight;
            const start = hold.start;
            if (hold.rotate)
              update({ yaw: wrap(start.yaw - 360 * dx), pitch: clamp(start.pitch + 90 * dy, -35, 35) });
            else update({ panX: start.panX + dx, panY: start.panY + dy });
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onDoubleClick={() => setView(initialView)}
        />
        {!ready && (
          <span role="status" className={styles.loading}>
            {notice || (space ? 'Laddar 3D…' : 'Förbereder plagget…')}
          </span>
        )}
        {ready && (
          <select
            className={styles.inspect}
            aria-label="Närbild och kameravinkel"
            value=""
            onChange={(e) => {
              const key = e.target.value;
              if (key.startsWith('angle-')) {
                update({
                  zoom: 1,
                  pitch: 0,
                  panX: 0,
                  panY: 0,
                  yaw: cameraBearing(garment.side, Number(key.slice(6))),
                });
                return;
              }
              const selected = zones.find((item) => item.id === key);
              if (selected) inspect(face, selected.region);
            }}
          >
            <option value="" disabled>
              {space ? 'Vinkel & närbild' : 'Närbild'}
            </option>
            {space && (
              <optgroup label="Vrid hela plagget">
                <option value="angle-0">0° · Fram</option>
                <option value="angle-90">90° · Profil</option>
                <option value="angle-180">180° · Bak</option>
                <option value="angle-270">270° · Profil</option>
              </optgroup>
            )}
            <optgroup label={face === 'front' ? 'Närbild fram' : 'Närbild bak'}>
              {zones.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </optgroup>
          </select>
        )}
        {space && ready && (
          <div className={styles.turn}>
            <label>
              <Move3d size={16} />
              <input
                type="range"
                aria-label="Vrid plagget"
                aria-valuetext={bearing + '°'}
                min="-180"
                max="180"
                value={Math.round(view.yaw)}
                onChange={(e) => update({ yaw: Number(e.target.value) })}
              />
              <output>{bearing}°</output>
            </label>
            <button type="button" aria-pressed={wind} onClick={() => setWind(!wind)}>
              <Wind size={16} />
              Tyg i rörelse
            </button>
          </div>
        )}
        <div className={styles.tools}>
          <button
            type="button"
            disabled={view.zoom <= 1}
            aria-label="Zooma ut"
            onClick={() => zoomBy(1 / 1.4)}
          >
            <Minus size={16} />
          </button>
          <output>{Math.round(view.zoom * 100)} %</output>
          <button type="button" disabled={view.zoom >= 12} aria-label="Zooma in" onClick={() => zoomBy(1.4)}>
            <Plus size={16} />
          </button>
          <button
            type="button"
            disabled={!ready || !shown?.region}
            onClick={() => shown?.region && inspect(face, shown.region)}
          >
            <Focus size={16} />
            Detalj
          </button>
          <button type="button" onClick={() => setView(initialView)} aria-label="Återställ" title="Återställ">
            <RotateCcw size={16} />
          </button>
        </div>
      </div>
      <button
        type="button"
        className={styles.lightSwitch}
        aria-expanded={expanded}
        aria-controls={lightId}
        onClick={() => setExpanded(!expanded)}
      >
        <Sun size={16} />
        {expanded ? 'Dölj' : 'Visa'} {space ? 'ljus och tyg' : 'ljusinställningar'}
      </button>
      <div className={styles.light} id={lightId} data-open={expanded}>
        {space && (
          <div className={styles.samples}>
            <label>
              Tyg
              <select
                aria-label="Tyg i 3D"
                value={view.fabric ?? textile(garment)}
                onChange={(e) => update({ fabric: e.target.value as Fabric })}
              >
                {Object.entries(fabrics).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Ljus
              <select
                aria-label="Ljus i 3D"
                value={view.lighting ?? 'studio'}
                onChange={(e) => update({ lighting: e.target.value as Lighting })}
              >
                {Object.entries(lighting).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {space && active?.renderer.canDrape && (
          <label title="Jämför grundformen med förberäknade veck. Skärfilen behåller sina mått.">
            Tygfall
            <input
              type="range"
              min={0}
              max={100}
              aria-label="Tygfall"
              value={Math.round((view.drape ?? 0.35) * 100)}
              onChange={(e) => update({ drape: Number(e.target.value) / 100 })}
            />
            <output>{Math.round((view.drape ?? 0.35) * 100)} %</output>
          </label>
        )}
        <label>
          <Sun size={16} />
          Ljusvinkel
          <input
            type="range"
            min="-180"
            max="180"
            value={view.angle}
            onChange={(e) => update({ angle: +e.target.value })}
          />
          <output>{view.angle}°</output>
        </label>
        <label>
          Styrka
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round(view.power * 100)}
            onChange={(e) => update({ power: +e.target.value / 100 })}
          />
          <output>{Math.round(view.power * 100)} %</output>
        </label>
      </div>
      <div className={styles.hint}>
        <span>
          <strong>{measureText({ ...garment, side: face })}</strong> · {instructions}{' '}
          {!space && !photoFor(garment) && (illustrated ? 'Tygmodell. ' : 'Plaggfoto. ')}
          {garment.photos?.[face]
            ? 'Eget foto med mått för vald sida. '
            : garment.photo && 'Samma egna foto används som bakgrund på båda sidor. '}
          {space
            ? custom
              ? 'Fotorelief med uppskattat djup.'
              : studioModel(garment)
                ? '3D-modell med uppskattad passform.'
                : 'Beräknad tygform.'
            : 'Kontrollera måtten på ditt plagg.'}
          {space && !custom && studioModel(garment) === 'tee' && (
            <>
              {' '}
              <a
                target="_blank"
                rel="noreferrer"
                href="https://sketchfab.com/3d-models/t-shirt-c1a3e5eb9b5445f4b7d4be82f1127eba"
              >
                T Shirt av funlab117
              </a>
              , anpassad ·{' '}
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
                CC BY 4.0
              </a>
            </>
          )}
        </span>
        <span role="status">
          {ready &&
            !currentPrint.dots.length &&
            !currentPrint.vinyl.length &&
            'Inga synliga motiv på den här sidan. '}
          {ready && notice}
          {needsSwatch &&
            (!sampled ? ' Hämtar tygprov…' : swatch?.failed ? ' Visar förenklad tygstruktur.' : '')}
          {ready &&
            missing > 0 &&
            (missing === 1 ? ' En sten syns inte i vyn.' : ' ' + missing + ' stenar syns inte i vyn.')}
          {ready &&
            space &&
            otherMissing > 0 &&
            ' På ' +
              (otherFace === 'front' ? 'framsidan' : 'baksidan') +
              ' saknas ' +
              otherMissing +
              (otherMissing === 1 ? ' sten' : ' stenar') +
              ' i 3D-bilden.'}
          {ready && shown && shown.outside > 0 && ' Kontrollera stenar utanför plagget.'}
          {ready && (missing > 0 || otherMissing > 0) && (
            <>
              {' '}
              Skärfilen behåller stenarna.
              {(['front', 'back'] as const).map((side) => {
                const region = active.renderer.missingRegion?.[side];
                return region ? (
                  <button
                    key={side}
                    type="button"
                    className={styles.locate}
                    onClick={() => inspect(side, region)}
                  >
                    <Focus size={14} />
                    Visa området {side === 'front' ? 'fram' : 'bak'}
                  </button>
                ) : null;
              })}
            </>
          )}
          {currentPrint.vinyl.length > 0 && ' Vinyl visas bara på tyget.'}
        </span>
      </div>
    </div>
  );
}
