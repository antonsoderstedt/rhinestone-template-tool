'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { defaultMat, type Mat } from '../export';
import { nice, profile } from '../project';
import s from './Production.module.css';

type CutProfile = { mat: Mat; measured: Record<string, number> };
const defaults: CutProfile = { mat: defaultMat, measured: {} };
const CutContext = createContext<ReturnType<typeof useSettings> | null>(null);

function useSettings(session: string | number, initial = defaults) {
  const [stored, update] = useState({ session, ...initial });
  const active = stored.session === session ? stored : defaults;
  function change(patch: Partial<CutProfile>) {
    update((last) => ({ ...(last.session === session ? last : defaults), session, ...patch }));
  }
  return {
    mat: active.mat,
    measured: active.measured,
    setMat: (mat: Mat) => change({ mat }),
    setMeasured: (measured: Record<string, number>) => change({ measured }),
  };
}

// An explicit trial selection belongs to this open project only. It must
// never become a default calibration on a different order or machine.
export function CutProfileProvider({
  session,
  children,
  initial,
}: {
  session: string | number;
  children: ReactNode;
  initial?: CutProfile;
}) {
  const value = useSettings(session, initial);
  return <CutContext.Provider value={value}>{children}</CutContext.Provider>;
}

export function useCutProfile() {
  const shared = useContext(CutContext);
  const standalone = useSettings(0);
  return shared ?? standalone;
}

export function CutArea({ mat, setMat }: { mat: Mat; setMat: (m: Mat) => void }) {
  return (
    <>
      <label className={s.field}>
        Skäryta för flock
        <select
          value={mat.height}
          onChange={(e) => setMat({ ...mat, height: +e.target.value as Mat['height'] })}
        >
          <option value="290">29 × 29 cm</option>
          <option value="590">29 × 59 cm</option>
        </select>
      </label>
      <label className={s.field}>
        Kantmarginal
        <select value={mat.pad} onChange={(e) => setMat({ ...mat, pad: +e.target.value as Mat['pad'] })}>
          {[3, 5, 8, 10].map((n) => (
            <option value={n} key={n}>
              {n} mm
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function ProfileNote({ mat, measured }: { mat: Mat; measured: Record<string, number> }) {
  return (
    <p>
      {profile.name} · {profile.cutter} · 290 × {mat.height} mm · {mat.pad} mm kant.{' '}
      {Object.keys(measured).length
        ? 'Valda provmått gäller i Skärark och Passning i detta projekt. ' +
          Object.entries(measured)
            .map(([ss, d]) => ss + ' ' + nice(d, 3) + ' mm')
            .join(' · ') +
          '.'
        : 'Projektets hålmått används.'}{' '}
      Vinyl har egen kapacitet. Högst 287 × 577 mm motiv per färg och sida, med 1 mm kant utöver det.
    </p>
  );
}

// The transfer URL has only a nonce. A pasted link, another project or a
// different draft revision cannot override this tab's calibration.
const handoffKey = 'studio3.cut-handoff';
export function transferCut(key: string, revision: string, { mat, measured }: CutProfile) {
  if (mat.height === defaultMat.height && mat.pad === defaultMat.pad && !Object.keys(measured).length)
    return '';
  const token = crypto.randomUUID();
  sessionStorage.setItem(
    handoffKey,
    JSON.stringify({
      token,
      key,
      revision,
      profile: profile.id,
      height: mat.height,
      pad: mat.pad,
      measured,
    }),
  );
  return token;
}

export function readCut(key: string, revision: string, token: string): CutProfile | undefined {
  if (!token) return;
  try {
    const v = JSON.parse(sessionStorage.getItem(handoffKey) ?? 'null');
    if (
      v?.token !== token ||
      v.key !== key ||
      v.revision !== revision ||
      v.profile !== profile.id ||
      ![290, 590].includes(v.height) ||
      ![3, 5, 8, 10].includes(v.pad) ||
      !v.measured ||
      typeof v.measured !== 'object' ||
      Array.isArray(v.measured)
    )
      return;
    for (const [ss, d] of Object.entries(v.measured)) {
      const preset = profile.holePresets?.find((item) => item.stoneSize === ss);
      if (typeof d !== 'number' || !preset?.calibrationValuesMm?.includes(d)) return;
    }
    return { mat: { ...defaultMat, height: v.height, pad: v.pad }, measured: v.measured };
  } catch {
    return;
  }
}
