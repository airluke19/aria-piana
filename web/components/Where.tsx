"use client";
import { Points } from "./Points";
import { StationMap } from "./StationMap";
import { dailyThreshold, isStale, type Overview } from "@/lib/domain";

/** Mappa ed elenco dei punti di misura. */
export function Where({
  data, selected, onSelect,
}: {
  data: Overview;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const limit = dailyThreshold(data.pollutant).value;
  // Stessi colori della home: sotto la soglia, sopra, nessun dato recente.
  const colors = Object.fromEntries(
    data.stations.map((s) => {
      const mean = s.latest && !isStale(s.latest.day, data.today) ? s.latest.mean : null;
      return [s.id, mean == null ? "#8a8a8e" : mean > limit ? "#a8261d" : "#0d6b57"];
    }),
  );
  return (
    <>
      <StationMap colors={colors} stations={data.stations} place={data.place} selected={selected} onSelect={onSelect} />
      <div className={`mt-4 grid gap-5 ${data.civicEnabled ? "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}>
        <Points data={data} tier="official" selected={selected} onSelect={onSelect} />
        {data.civicEnabled ? <Points data={data} tier="civic" selected={selected} onSelect={onSelect} /> : null}
      </div>
    </>
  );
}
