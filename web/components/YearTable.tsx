"use client";
import { THRESHOLDS, elapsedDays, fmtValue, stationLabel, type Exceedances, type Regime } from "@/lib/domain";

export function YearTable({
  data, regime, selected, onSelect,
}: {
  data: Exceedances;
  regime: Regime;
  selected: string;
  onSelect: (year: string) => void;
}) {
  const limits = THRESHOLDS[regime][data.pollutant];
  const stations = [...new Map(data.cells.map((c) => [c.stationId, c.name]))].sort((a, b) => a[1].localeCompare(b[1]));
  const years = [...new Set(data.cells.map((c) => c.year))];
  if (!years.length) return <p className="mt-2 text-sm text-muted">Nessun giorno valido registrato.</p>;

  return (
    <>
      <p className="mt-1 text-xs text-muted">
        {limits.daily != null
          ? `Giorni oltre ${limits.daily} µg/m³ (ammessi ${limits.dailyAllowed}) e media annua (limite ${limits.annual}).`
          : `Nessun limite sul giorno. Media annua, limite ${limits.annual} µg/m³.`}
        {regime === "eu2030" ? " Valori in vigore dal 2030, qui applicati agli anni passati per confronto." : ""}
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-separate border-spacing-0.5 text-center sm:border-spacing-1">
          <thead>
            <tr className="text-[10px] text-muted sm:text-xs">
              <th scope="col" className="sticky left-0 bg-surface text-left font-normal">Anno</th>
              {stations.map(([id, name]) => <th key={id} scope="col" className="min-w-16 font-normal sm:px-1">{stationLabel(name)}</th>)}
            </tr>
          </thead>
          <tbody>
            {years.map((year) => (
              <tr key={year}>
                <th scope="row" className="sticky left-0 bg-surface text-left">
                  <button
                    type="button"
                    onClick={() => onSelect(String(year))}
                    aria-pressed={selected === String(year)}
                    className={`min-h-11 rounded-xl px-1 text-sm sm:px-2 underline-offset-4 ${selected === String(year) ? "bg-ink text-surface" : "underline"}`}
                  >
                    {year}
                    {data.certifiedYears.includes(year) ? null : <span className="block text-[10px] text-over no-underline">provv.</span>}
                  </button>
                </th>
                {stations.map(([id]) => {
                  const cell = data.cells.find((c) => c.year === year && c.stationId === id);
                  if (!cell) return <td key={id} className="rounded-xl bg-paper text-sm text-muted">—</td>;
                  const days = limits.daily == null ? null : regime === "law" ? cell.overLaw : cell.overEu;
                  const partial = cell.validDays / elapsedDays(year, data.today) < 0.75;
                  const tooMany = days != null && days > limits.dailyAllowed!;
                  const meanOver = !partial && limits.annual != null && cell.mean > limits.annual;
                  const alarm = tooMany || (days == null && meanOver);
                  return (
                    <td key={id} className={`rounded-xl px-0.5 py-1.5 sm:px-1 ${alarm ? "bg-over text-surface" : "bg-paper"}`}>
                      <span className={`block text-lg leading-tight font-semibold ${!alarm && days ? "text-over" : ""}`}>
                        {days ?? fmtValue(cell.mean)}
                      </span>
                      <span className={`block text-[11px] leading-tight ${alarm ? "" : meanOver ? "font-semibold text-over" : "text-muted"}`}>
                        {partial ? `${cell.validDays} g validi` : days == null ? "media" : `media ${fmtValue(cell.mean)}`}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">
        Fondo pieno: oltre {limits.daily != null ? "i giorni ammessi" : "il limite annuo"}. Numero in rosso: sforamenti entro i giorni ammessi o media oltre il limite.
        Gli anni senza indicazione sono validati ARPAT; &quot;provv.&quot; indica dati ancora provvisori. L&apos;anno {data.today.slice(0, 4)} è in corso. Con meno del 75% di giorni validi la media annua non viene confrontata.
        {data.pollutant === "no2" ? " NO2: media dei giorni validi, calcolata dalle ore dell'archivio ARPAT." : ""}
      </p>
    </>
  );
}
