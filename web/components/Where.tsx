"use client";
import { Points } from "./Points";
import { StationMap } from "./StationMap";
import type { Overview, Regime } from "@/lib/domain";

/** Mappa ed elenco dei punti di misura. */
export function Where({
  data, regime, selected, onSelect,
}: {
  data: Overview;
  regime: Regime;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <>
      <StationMap stations={data.stations} place={data.place} selected={selected} onSelect={onSelect} />
      <div className={`mt-4 grid gap-5 ${data.civicEnabled ? "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}>
        <Points data={data} tier="official" regime={regime} selected={selected} onSelect={onSelect} />
        {data.civicEnabled ? <Points data={data} tier="civic" regime={regime} selected={selected} onSelect={onSelect} /> : null}
      </div>
    </>
  );
}
