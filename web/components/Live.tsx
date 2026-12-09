import { SUBSTANCE_LABEL, fmtStamp, fmtValue, pointName, type Overview } from "@/lib/domain";

const STALE = 6 * 3600_000;

/** Ultimi valori orari, come li pubblica ARPAT. Niente colori: non si applicano soglie. */
export function Live({ data }: { data: Overview }) {
  // Nei comuni senza centralina bastano le tre più vicine.
  const stations = data.stations
    .filter((s) => data.now.some((v) => v.stationId === s.id))
    .slice(0, data.basis === "zona" ? 3 : undefined);
  if (!stations.length) return null;
  const at = Date.parse(data.generatedAt);

  return (
    <section className="surface mt-3 p-5" aria-labelledby="adesso">
      <h2 id="adesso" className="text-xl font-semibold tracking-tight">Adesso</h2>
      <p className="mt-1 text-sm text-muted">
        Ultimo valore orario pubblicato da ARPAT, provvisorio. Non tutte le centraline misurano tutto, e le polveri
        sono quasi ovunque solo una media al giorno.
      </p>
      <ul className="mt-3 divide-y divide-hair">
        {stations.map((s) => (
          <li key={s.id} className="py-3">
            <p className="text-sm font-semibold">
              {pointName(s)}
              {s.distanceKm != null && data.basis === "zona" ? (
                <span className="font-normal text-muted"> · a {fmtValue(s.distanceKm)} km</span>
              ) : null}
            </p>
            <ul className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
              {data.now.filter((v) => v.stationId === s.id).map((v) => (
                <li key={v.substance} className="rounded-2xl bg-paper px-3 py-2">
                  <span className="block text-xs text-muted">{SUBSTANCE_LABEL[v.substance] ?? v.substance}</span>
                  <span className="text-2xl font-semibold">{fmtValue(v.value)}</span>{" "}
                  <span className="text-xs text-muted">{v.unit}</span>
                  <span className={`block text-[11px] ${at - Date.parse(v.ts) > STALE ? "text-over" : "text-muted"}`}>
                    {at - Date.parse(v.ts) > STALE ? "fermo, " : ""}
                    {fmtStamp(v.ts)}
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
