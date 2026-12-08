"use client";
import { useState } from "react";
import { PlacePicker } from "@/components/PlacePicker";
import { Segmented, Status } from "@/components/ui";
import { selectionQuery, useChoice } from "@/components/useChoice";
import { useLive } from "@/components/useLive";
import { Where } from "@/components/Where";
import { POLLUTANTS, POLLUTANT_LABEL, type Overview } from "@/lib/domain";

export default function Mappa() {
  const [stored, choice, update] = useChoice();
  const [picked, setPicked] = useState<string | null>(null);
  const { data, updatedAt, error } = useLive<Overview>(
    stored ? `/api/overview?${selectionQuery(choice)}&pollutant=${choice.pollutant}&window=30d` : null,
  );
  const current = data && (data.place?.id ?? "") === choice.place && data.province === choice.province ? data : null;

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Dove si misura</h1>
      <p className="mt-1 max-w-2xl text-base text-muted">Ogni numero del sito viene da uno di questi punti. Toccane uno per evidenziarlo.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <PlacePicker places={data?.places ?? []} province={choice.province} place={choice.place} onChange={update} />
        <Segmented label="Inquinante" value={choice.pollutant} onChange={(pollutant) => update({ pollutant })} options={POLLUTANTS.map((p) => [p, POLLUTANT_LABEL[p]] as const)} />
      </div>
      <div className="mt-2"><Status updatedAt={updatedAt} error={error} /></div>
      {current ? (
        <section className="surface mt-3 p-3 md:p-5">
          {current.basis === "zona" ? (
            <p className="mb-3 px-2 text-sm">
              {current.place!.name} non ha una centralina: questi sono i punti della {current.zone}.
            </p>
          ) : null}
          <Where data={current} regime={choice.regime} selected={picked} onSelect={setPicked} />
        </section>
      ) : (
        <div className="surface mt-3 h-96 p-5 text-sm text-muted">{error ?? "Lettura in corso"}</div>
      )}
    </>
  );
}
