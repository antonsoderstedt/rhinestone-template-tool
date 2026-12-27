import { holes, nice } from '../project';
import { loadWorkshop } from '../production/local';
import { stockBySize, subjects, qualities, type Filters } from './libraryFilters';
import type { Available } from './recommend';
import c from './ideas.module.css';

export default function SearchOptions({
  filters: f,
  change,
  area,
  stock,
  countStock,
}: {
  filters: Filters;
  change: (next: Filters) => void;
  area?: Available;
  stock: Record<string, number>;
  countStock: (next: Record<string, number>) => void;
}) {
  const fields = [
    ['size', 'Grundstorlek', 'Alla storlekar', Object.fromEntries(Object.keys(holes).map((ss) => [ss, ss]))],
    ['quality', 'Kvalitet', 'Alla kvaliteter', qualities],
    ['tag', 'Tagg', 'Alla taggar', Object.fromEntries(Object.keys(subjects).map((k) => [k, k]))],
    ['order', 'Sortera', 'Utvalt', { az: 'Namn A–Ö', few: 'Färst stenar', many: 'Flest stenar' }],
  ] as const;
  const numeric = [
    ['width', 'Max bredd (mm)'],
    ['height', 'Max höjd (mm)'],
    ['budget', 'Max stenar'],
  ] as const;
  const count = Object.values(f).filter(Boolean).length;
  return (
    <details
      onToggle={(e) => {
        if (!e.currentTarget.open) return;
        try {
          countStock(stockBySize(loadWorkshop(localStorage).value.inventory));
        } catch {
          countStock({});
        }
      }}
    >
      <summary>Filter och sortering{count ? ' · ' + count : ''}</summary>
      <div className={c.stack} style={{ marginTop: 10 }}>
        <div className={c.cols}>
          {fields.map(([key, title, placeholder, values]) => (
            <label key={key}>
              {title}
              <select value={f[key] ?? ''} onChange={(e) => change({ ...f, [key]: e.target.value })}>
                <option value="">{placeholder}</option>
                {Object.entries(values).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {numeric.map(([key, title]) => (
            <label key={key}>
              {title}
              <input
                type="number"
                min={key === 'budget' ? 1 : 0.1}
                step={key === 'budget' ? 1 : 'any'}
                value={f[key] ?? ''}
                onChange={(e) => change({ ...f, [key]: e.target.value })}
              />
            </label>
          ))}
          {area && (
            <label>
              Zonmått
              <select value={f.fit ?? ''} onChange={(e) => change({ ...f, fit: e.target.value })}>
                <option value="">Alla mått</option>
                <option value="yes">Inom måtten</option>
                <option value="no">Kräver större yta</option>
              </select>
            </label>
          )}
        </div>
        {area && (
          <small>
            {area.label} · {nice(area.width, 1)} × {nice(area.height, 1)} mm. Måtten är ungefärliga. Prova på
            plagget för att se sömmar och andra lager.
          </small>
        )}
        <label className={c.check}>
          <input
            type="checkbox"
            checked={!!f.stock}
            onChange={(e) => change({ ...f, stock: e.target.checked })}
          />
          Stenarna räcker per storlek
        </label>
        <small>
          {f.stock && !Object.keys(stock).length
            ? 'Ange lagersaldo under Exportera → Material & lager.'
            : 'Filtret räknar alla färger tillsammans för ett exemplar utan reserv. Kontrollera färgerna under Exportera.'}
        </small>
        {count > 0 && (
          <button type="button" className={c.link} onClick={() => change({})}>
            Nollställ extra filter
          </button>
        )}
      </div>
    </details>
  );
}
