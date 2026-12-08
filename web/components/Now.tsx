"use client";
import { GUIDE } from "@/lib/guide";
import {
  POLLUTANTS, THRESHOLDS, fmtDay, fmtValue, pointName, validationLabel,
  type Overview, type Pollutant, type Station,
} from "@/lib/domain";

/** Soglia sul giorno: il limite di legge dove esiste, altrimenti il valore UE 2030. */
function dailyThreshold(pollutant: Pollutant) {
  const law = THRESHOLDS.law[pollutant].daily;
  return law != null ? { value: law, name: "limite di legge" } : { value: THRESHOLDS.eu2030[pollutant].daily!, name: "soglia UE 2030" };
}

interface Reading {
  pollutant: Pollutant;
  station: Station | null;
  day: string | null;
  mean: number | null;
  history: { day: string; mean: number }[];
}

/** Il dato più recente; a parità di giorno il più alto. Nei comuni senza centralina, la più vicina. */
export function readings(data: Overview): Reading[] {
  return POLLUTANTS.map((pollutant) => {
    const rows = data.recent.filter((r) => r.pollutant === pollutant);
    const last = rows.map((r) => ({ ...r, station: data.stations.find((s) => s.id === r.stationId)! })).filter((r) => r.station);
    last.sort((a, b) =>
      (data.basis === "zona" ? a.station.distanceKm! - b.station.distanceKm! : 0) ||
      b.day.localeCompare(a.day) ||
      b.mean - a.mean,
    );
    const best = last[0];
    if (!best) return { pollutant, station: null, day: null, mean: null, history: [] };
    const history = rows.filter((r) => r.stationId === best.stationId).sort((a, b) => a.day.localeCompare(b.day));
    return { pollutant, station: best.station, day: best.day, mean: best.mean, history };
  });
}

function sentence(list: Reading[]) {
  const known = list.filter((r) => r.mean != null);
  if (!known.length) return "Non ci sono dati recenti per questa scelta.";
  const over = known.filter((r) => r.mean! > dailyThreshold(r.pollutant).value);
  if (over.length) {
    return `Attenzione: ${over.map((r) => `${GUIDE[r.pollutant].name} sopra la soglia il ${fmtDay(r.day!)}`).join(", ")}.`;
  }
  return known.length === 3
    ? "Gli ultimi dati sono sotto le soglie del giorno per tutti e tre gli inquinanti."
    : `Gli ultimi dati disponibili (${known.map((r) => GUIDE[r.pollutant].name).join(", ")}) sono sotto le soglie del giorno.`;
}

export function Now({ data, onPick }: { data: Overview; onPick: (pollutant: Pollutant) => void }) {
  const list = readings(data);
  return (
    <section aria-label="Ultimi dati" className="mt-4">
      <p className="text-xl leading-snug font-semibold tracking-tight md:text-2xl" role="status">
        {sentence(list)}
      </p>
      <ul className="mt-3 grid gap-3 md:grid-cols-3">
        {list.map((r) => {
          const limit = dailyThreshold(r.pollutant);
          const over = r.mean != null && r.mean > limit.value;
          const tone = r.mean == null ? "surface" : over ? "bg-alarm text-white" : "bg-calm text-white";
          const top = Math.max(limit.value, ...r.history.map((h) => h.mean));
          return (
            <li key={r.pollutant} className="flex">
              <button type="button" onClick={() => onPick(r.pollutant)} className={`flex w-full flex-col rounded-[26px] p-5 text-left ${tone}`}>
                <span className="text-lg font-semibold">{GUIDE[r.pollutant].name}</span>
                <span className="text-sm opacity-90">{GUIDE[r.pollutant].short}</span>
                {r.mean == null ? (
                  <span className="mt-4 text-base">Nessun dato negli ultimi 14 giorni</span>
                ) : (
                  <>
                    <span className="mt-3 flex items-baseline gap-1.5">
                      <span className="text-6xl font-semibold tracking-tighter">{fmtValue(r.mean)}</span>
                      <span className="text-sm opacity-90">µg/m³</span>
                    </span>
                    <span className="text-base font-semibold">
                      {over ? "Sopra" : "Sotto"} {limit.name === "limite di legge" ? "il limite di legge" : "la soglia UE 2030"} di {limit.value}
                    </span>
                    {r.history.length > 1 ? (
                      <span aria-hidden className="mt-3 flex h-10 items-end gap-0.5">
                        {r.history.map((h) => (
                          <span key={h.day} className={`flex-1 rounded-sm bg-white ${h.mean > limit.value ? "" : "opacity-40"}`} style={{ height: `${Math.max(8, (h.mean / top) * 100)}%` }} />
                        ))}
                      </span>
                    ) : null}
                    {r.history.length > 1 ? (
                      <span className="mt-1 text-[11px] opacity-90">Ultimi 14 giorni. Barra piena: sopra {limit.value}.</span>
                    ) : null}
                    <span className="mt-2 text-xs opacity-90">
                      {r.day === data.today ? "Media di oggi, giorno non ancora finito" : `Media del ${fmtDay(r.day!)}`} ·{" "}
                      {pointName(r.station!)}
                      {data.basis === "zona" ? `, a ${fmtValue(r.station!.distanceKm)} km` : ""} ·{" "}
                      {validationLabel(r.day!, data.certifiedYears)}
                    </span>
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
