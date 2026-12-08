"use client";
import { useState } from "react";
import { PlacePicker } from "@/components/PlacePicker";
import { Segmented, Status } from "@/components/ui";
import { selectionQuery, useChoice } from "@/components/useChoice";
import { useLive } from "@/components/useLive";
import { Where } from "@/components/Where";
import { atPlace, POLLUTANTS, POLLUTANT_LABEL, PROVINCE_LABEL, type Overview } from "@/lib/domain";

export default function Mappa() {
  const [stored, choice, update] = useChoice();
  const [picked, setPicked] = useState<string | null>(null);
  const { data, updatedAt, error } = useLive<Overview>(
    stored ? `/api/overview?${selectionQuery(choice)}&pollutant=${choice.pollutant}&window=30d` : null,
  );
  const current = data && (data.place?.id ?? "") === choice.place && data.province === choice.province ? data : null;

  return (
    <>
      <section className="rounded-[28px] bg-brand px-5 py-6 text-white md:px-8 md:py-8" aria-labelledby="titolo">
        <h1 id="titolo" className="max-w-3xl text-3xl leading-tight font-semibold tracking-tight md:text-5xl">
          Dove si misura l&apos;aria {current?.place ? atPlace(current.place.name) : `in provincia di ${PROVINCE_LABEL[choice.province]}`}?
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-relaxed">
          Verde: ultimo dato sotto la soglia del giorno. Rosso: sopra. Grigio: nessun dato recente.
        </p>
        <div className="mt-4 text-ink">
          <PlacePicker places={data?.places ?? []} province={choice.province} place={choice.place} onChange={update} />
        </div>
      </section>
      <div className="mt-4 flex">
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
          <Where data={current} selected={picked} onSelect={setPicked} />
        </section>
      ) : (
        <div className="surface mt-3 h-96 p-5 text-sm text-muted">{error ?? "Lettura in corso"}</div>
      )}
    </>
  );
}
