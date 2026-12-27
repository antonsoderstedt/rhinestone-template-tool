'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { FolderInput } from 'lucide-react';
import { editorDocument } from '../../rhinestone/studio/editorDocument';
import { readStudio2Project, type Studio2Design, type Studio2Project } from '../../lib/studio2Project';
import { inspectWorkspaceVault, readActiveCalibrationProfile } from '../../lib/workspaceVault';
import { readStudio2Local, studio2Versions } from '../../lib/studio2Local';
import { useJob } from '../jobs';
import { assemble } from '../scene';
import type { Project } from '../project';
import { legacyCopy, type Projection } from './legacy';
import c from '../Studio.module.css';

type Reader = Window & {
  projectForStudio3?: (data: Studio2Project, calibration: unknown) => Promise<Projection>;
};
async function convert(data: Studio2Project) {
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.title = 'Läs Studio 2-projekt';
  let timer: number | undefined;
  try {
    const ready = new Promise<Projection>((resolve, reject) => {
      frame.onload = () => {
        const reader = frame.contentWindow as Reader | null;
        if (!reader?.projectForStudio3)
          return reject(Error('Kunde inte starta Studio 2. Öppna den senaste lokala versionen.'));
        try {
          resolve(reader.projectForStudio3(structuredClone(data), readActiveCalibrationProfile()));
        } catch (e) {
          reject(e);
        }
      };
      frame.srcdoc = editorDocument(
        process.env.NEXT_PUBLIC_BASE_PATH ?? '',
        process.env.NEXT_PUBLIC_STUDIO_PRIVATE === '1',
        false,
        true
      );
      document.body.appendChild(frame);
    });
    const result = structuredClone(
      await Promise.race([
        ready,
        new Promise<never>((_, reject) => {
          timer = window.setTimeout(
            () => reject(Error('Kunde inte läsa projektet i tid. Prova med färre lager.')),
            30000
          );
        }),
      ])
    );
    const project = legacyCopy(result);
    const warnings = (['front', 'back'] as const).flatMap(
      (side) => assemble({ ...project, garment: { ...project.garment, side } }).errors
    );
    return { project, notice: result.notice, warnings };
  } finally {
    clearTimeout(timer);
    frame.remove();
  }
}
export default function LegacyImport({ p, restore }: { p: Project; restore: (value: Project) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [items, set] = useState<Studio2Design[]>([]);
  const [error, report] = useState('');
  const [busy, loading] = useState(false);
  const [review, show] = useState<Awaited<ReturnType<typeof convert>>>();
  const begin = useJob(undefined);
  const listJob = useJob(p);
  const [warning, warn] = useState('');
  async function list() {
    const current = listJob();
    warn('');
    try {
      const { vault, status } = inspectWorkspaceVault();
      const { projects, unreadable } = await readStudio2Local();
      if (!current()) return;
      set(
        studio2Versions(vault.studio2Designs ?? [], projects)
          .map((v) => v.entry)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );
      if (unreadable || status === 'damaged' || status === 'unavailable')
        warn('Alla äldre projekt kunde inte läsas. Du kan också välja en projektfil.');
    } catch {
      if (current()) warn('Kunde inte läsa arkivet. Välj en projektfil.');
    }
  }
  async function preview(input: File | Studio2Project) {
    const current = begin();
    loading(true);
    report('');
    show(undefined);
    try {
      if (input instanceof File && input.size > 25e6) throw Error('Välj en Studio 2-fil under 25 MB.');
      const data = readStudio2Project(input instanceof File ? JSON.parse(await input.text()) : input);
      if (!current()) return;
      const result = await convert(data);
      if (current()) show(result);
    } catch (e) {
      const detail = (e as Error)?.message;
      if (current())
        report(
          typeof detail === 'string' && /^[A-ZÅÄÖ]/.test(detail) && !(e instanceof SyntaxError)
            ? detail
            : 'Kontrollera att filen är ett komplett Studio 2-projekt.'
        );
    } finally {
      if (current()) loading(false);
    }
  }
  return (
    <details
      className={c.stack}
      onToggle={(e) => {
        if (e.currentTarget.open) void list();
      }}
    >
      <summary>
        <FolderInput size={16} /> Öppna Studio 2-projekt
      </summary>
      <p>
        Välj en äldre version här eller öppna en fil. Originalet finns kvar i{' '}
        <Link href="/rhinestone/studio/?tool=projects" prefetch={false}>
          Studio 2-arkivet
        </Link>
        .
      </p>
      <input
        type="file"
        hidden
        ref={file}
        accept=".json"
        aria-label="Läs Studio 2-fil"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void preview(f);
        }}
      />
      <button className={c.secondary} disabled={busy} onClick={() => file.current?.click()}>
        Välj Studio 2-fil
      </button>
      {items.length > 0 && (
        <select
          aria-label="Tidigare projekt"
          style={{ width: '100%' }}
          disabled={busy}
          value=""
          onChange={(e) => {
            if (e.target.value) void preview(items[Number(e.target.value)].snapshot);
          }}
        >
          <option value="">Välj från arkivet</option>
          {items.map((d, i) => (
            <option key={d.designId + '/' + d.revisionId} value={i}>
              {d.snapshot.doc.name} · {new Date(d.updatedAt).toLocaleString('sv-SE')}
            </option>
          ))}
        </select>
      )}
      {busy && <p role="status">Läser projekt…</p>}
      {warning && <p role="status">{warning}</p>}
      {error && <p role="alert">{error}</p>}
      {review && (
        <div className={c.stack}>
          <strong>{review.project.name}</strong>
          <p>
            {review.project.layers.length} lager ·{' '}
            {review.project.layers.reduce((a, l) => a + (l.dots?.length ?? 0), 0)} stenar totalt
          </p>
          <p>
            Alla lager behåller sina stenar. Kontrollera placering, skyddsytor och hålmått före skärning.
          </p>
          {review.project.layers.some(l => l.letterDesign) && <p>
            För igenkända textlager finns <strong>Redigera strasstext</strong>. När du uppdaterar
            räknas hålen om med aktuella mått. Jämför med originalet innan du skär.
          </p>}
          {review.notice && <p>{review.notice}</p>}
          {review.warnings.length > 0 && (
            <p role="status" className={c.warn}>
              Kontrollera i produktion. {review.warnings[0]}
            </p>
          )}
          <button className={c.primary} onClick={() => restore(review.project)}>
            Öppna som Studio 3-kopia
          </button>
        </div>
      )}
    </details>
  );
}
