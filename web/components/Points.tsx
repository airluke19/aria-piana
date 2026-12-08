"use client";
import {
  FLAG_LABEL, POLLUTANT_LABEL, SOURCE_LABEL, fmtLongDay, isStale, TIER_LABEL, THRESHOLDS, fmtDay, fmtStamp, fmtTime, fmtValue, stationKind, pointName,
  type Overview, type Regime, type Tier,
} from "@/lib/domain";

/** Elenco dei punti di misura, separati tra ufficiale e civico. */
export function Points({
  data, tier, regime, selected, onSelect,
}: {
  data: Overview;
  tier: Tier;
  regime: Regime;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const list = data.stations.filter((s) => s.tier === tier);
  const limit = THRESHOLDS[regime][data.pollutant].daily;
  const run = data.runs[tier];
  return (
    <section className="min-w-0" aria-label={TIER_LABEL[tier]}>
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <span className={`size-2.5 rounded-sm ${tier === "official" ? "bg-official" : "bg-civic"}`} />
        {tier === "official" ? "Centraline ufficiali ARPAT" : "Sensori civici di privati"}
      </h3>
      {list.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          {tier === "official" ? "Nessuna centralina." : "Nessun sensore civico entro il raggio del comune."}
          {run ? ` Ultimo tentativo ${fmtTime(run.startedAt)}.` : " Mai interrogato."}
        </p>
      ) : (
        <ul className="mt-1 divide-y divide-hair">
          {list.map((s) => {
            const stale = s.latest != null && isStale(s.latest.day, data.today);
            const recent = stale ? null : s.latest;
            const over = limit != null && recent?.mean != null && recent.mean > limit;
            return (
              <li key={s.id} className="flex items-start gap-3 py-1">
                <button
                  type="button"
                  aria-pressed={selected === s.id}
                  onClick={() => onSelect(s.id)}
                  className={`min-w-0 flex-1 rounded-2xl px-3 py-2 text-left ${selected === s.id ? "bg-paper" : "hover:bg-paper"}`}
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 text-sm font-semibold">
                      {pointName(s)}
                    </span>
                    <span className={`shrink-0 text-xl font-semibold ${over ? "text-over" : ""}`}>{fmtValue(recent?.mean)}</span>
                  </span>
                  <span className="block text-xs text-muted">
                    {stationKind(s)}
                    {s.distanceKm != null ? ` · a ${fmtValue(s.distanceKm)} km` : ""}
                  </span>
                  <span className="block text-xs text-muted">
                    {SOURCE_LABEL[s.source]} · misura {s.pollutants.map((p) => POLLUTANT_LABEL[p]).join(", ") || "—"}
                  </span>
                  <span className="block text-xs text-muted">
                    {recent
                      ? `${POLLUTANT_LABEL[data.pollutant]}: media del ${fmtDay(recent.day)}`
                      : stale
                        ? `${POLLUTANT_LABEL[data.pollutant]}: ferma, ultimo giorno valido ${fmtLongDay(s.latest!.day)}`
                        : `${POLLUTANT_LABEL[data.pollutant]}: nessun giorno intero valido`}
                    {(data.pollutant === "no2" || s.tier === "civic") && s.lastAt
                      ? ` · ultima lettura ${fmtValue(s.lastValue)}, ${fmtStamp(s.lastAt)}`
                      : ""}
                    {s.lastFlags.length ? ` · ${s.lastFlags.map((f) => FLAG_LABEL[f] ?? f).join(", ")}` : ""}
                  </span>
                </button>
                <a
                  href={`https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lon}#map=17/${s.lat}/${s.lon}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 shrink-0 items-center text-xs text-official underline"
                >
                  Dov&apos;è
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
