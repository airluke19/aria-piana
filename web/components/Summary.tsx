"use client";
import {
  POLLUTANTS, POLLUTANT_PLAIN, THRESHOLDS, elapsedDays, fmtValue, pointName,
  type Overview, type Pollutant, type Regime, type Station, type YearTotal,
} from "@/lib/domain";

interface Line {
  pollutant: Pollutant;
  station: Station | null;
  total: YearTotal | null;
  days: number | null;
  complete: boolean;
  over: boolean;
}

/**
 * Una riga per inquinante. Nel comune o in provincia vale la centralina con il risultato peggiore;
 * quando il comune non ha centraline, la più vicina della sua zona.
 */
function lines(data: Overview, regime: Regime): Line[] {
  const official = data.stations.filter((s) => s.tier === "official");
  return POLLUTANTS.map((pollutant) => {
    const limits = THRESHOLDS[regime][pollutant];
    const candidates = official.flatMap((station) => {
      const total = data.summary.find((t) => t.stationId === station.id && t.pollutant === pollutant);
      if (!total) return [];
      const days = limits.daily == null ? null : regime === "law" ? total.overLaw : total.overEu;
      const complete = total.validDays / elapsedDays(data.year, data.today) >= 0.75;
      const over =
        (days != null && days > limits.dailyAllowed!) || (complete && limits.annual != null && total.mean > limits.annual);
      return [{ pollutant, station, total, days, complete, over }];
    });
    // Prima le serie complete; poi il superamento, i giorni oltre soglia e la media.
    candidates.sort((a, b) =>
      Number(b.complete) - Number(a.complete) ||
      (data.basis === "zona" ? a.station.distanceKm! - b.station.distanceKm! : 0) ||
      Number(b.over) - Number(a.over) ||
      (b.days ?? 0) - (a.days ?? 0) ||
      b.total.mean - a.total.mean,
    );
    return candidates[0] ?? { pollutant, station: null, total: null, days: null, complete: false, over: false };
  });
}

export function Summary({
  data, regime, selected, onSelect,
}: {
  data: Overview;
  regime: Regime;
  selected: Pollutant;
  onSelect: (pollutant: Pollutant) => void;
}) {
  return (
    <ul className="mt-3 divide-y divide-hair">
      {lines(data, regime).map(({ pollutant, station, total, days, complete, over }) => {
        const limits = THRESHOLDS[regime][pollutant];
        const verdict = !total ? "Nessun dato" : over ? "Limite superato" : complete ? "Entro il limite" : "Dati incompleti";
        return (
          <li key={pollutant}>
            <button
              type="button"
              aria-pressed={selected === pollutant}
              onClick={() => onSelect(pollutant)}
              className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-2xl px-3 py-4 text-left md:grid-cols-[13rem_minmax(0,1fr)_10rem] ${
                selected === pollutant ? "bg-paper" : "hover:bg-paper"
              }`}
            >
              <span className="text-base font-semibold">{POLLUTANT_PLAIN[pollutant]}</span>
              <span
                className={`col-start-2 row-start-1 justify-self-end rounded-full px-3 py-1 text-xs font-semibold md:col-start-3 ${
                  over ? "bg-over text-surface" : "border border-hair"
                }`}
              >
                {verdict}
              </span>
              <span className="col-span-2 md:col-span-1 md:col-start-2 md:row-start-1">
                {total ? (
                  <>
                    <span className="flex items-baseline gap-2">
                      <span className={`text-4xl font-semibold tracking-tight ${over || days ? "text-over" : ""}`}>
                        {days ?? fmtValue(total.mean)}
                      </span>
                      <span className="text-sm">
                        {days != null
                          ? `${days === 1 ? "giorno" : "giorni"} sopra ${limits.daily} µg/m³ (ammessi ${limits.dailyAllowed})`
                          : `µg/m³ in media nell'anno (limite ${limits.annual})`}
                      </span>
                    </span>
                    <span className="block text-xs text-muted">
                      {pointName(station!)}
                      {station!.distanceKm != null && data.basis === "zona" ? `, a ${fmtValue(station!.distanceKm)} km` : ""}
                      {days != null ? ` · media dell'anno ${fmtValue(total.mean)} (limite ${limits.annual})` : " · nessun limite sul singolo giorno"}
                      {!complete ? ` · solo ${total.validDays} giorni di dati` : ""}
                    </span>
                  </>
                ) : (
                  <span className="text-sm text-muted">Nessun campione valido nel {data.year}</span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
