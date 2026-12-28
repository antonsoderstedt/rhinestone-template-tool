import { profile } from '../project';
import { emptyWorkshop, validOrder, type Workshop } from './materials';

export const workshopKey = 'rhinestone-studio3.workshop.' + profile.id + '.v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;
export type Snapshot = { value: Workshop; raw: string | null };

export function validateWorkshop(value: Workshop) {
  const record = (v: unknown) => typeof v === 'object' && !!v && !Array.isArray(v);
  const number = (v?: number) => v === undefined || (Number.isFinite(v) && v >= 0 && v <= 1e8);
  const text = (s?: string) => s === undefined || (typeof s === 'string' && s.length <= 160);
  const preset = (ss: string) => profile.holePresets?.find(p => p.stoneSize === ss);
  let ok = record(value) && value.version === 1 && Number.isInteger(value.reserve) &&
    value.reserve >= 0 && value.reserve <= 100 && record(value.prices) &&
    number(value.prices.flock) && number(value.prices.vinyl) && record(value.inventory) && record(value.samples);
  if (ok) for (const [key, row] of Object.entries(value.inventory)) {
    if (!/^SS\d+\/#[a-f0-9]{6}$/.test(key) || !preset(key.split('/')[0]) || !record(row) ||
        !number(row.available) || (row.available !== undefined && !Number.isSafeInteger(row.available)) ||
        !number(row.per100) || !text(row.article)) ok = false;
  }
  if (ok) for (const [ss, sample] of Object.entries(value.samples)) {
    const series = preset(ss)?.calibrationValuesMm;
    const v=sample?.verified;
    if(v!==undefined && (!record(v) || v.cutter!==profile.cutter || v.material!==profile.name ||
      !Number.isFinite(v.diameter) || v.diameter!==sample.diameter)) ok=false;
    if (!series || !record(sample) || !text(sample.notes) ||
        (sample.diameter !== undefined && !series.includes(sample.diameter))) ok = false;
  }
  if(ok && value.orders!==undefined && (!Array.isArray(value.orders) || value.orders.length>50 || !value.orders.every(validOrder))) ok=false;
  if (!ok) throw Error('Kontrollera lager, pris och provmått. Underlaget kunde inte läsas.');
  return value;
}

export function loadWorkshop(store: Store): Snapshot {
  const raw = store.getItem(workshopKey);
  return { raw, value: raw === null ? emptyWorkshop() : validateWorkshop(JSON.parse(raw)) };
}

export function saveWorkshop(store: Store, previous: string | null, value: Workshop): Snapshot {
  if (previous !== store.getItem(workshopKey)) throw Error('Lagret har ändrats i en annan flik.');
  const raw = JSON.stringify(validateWorkshop(value));
  store.setItem(workshopKey, raw);
  return { raw, value };
}
