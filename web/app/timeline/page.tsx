"use client";
import { useEffect, useRef, useState } from "react";
import { PlacePicker } from "@/components/PlacePicker";
import { Segmented, Status } from "@/components/ui";
import { selectionQuery, useChoice } from "@/components/useChoice";
import { useLive } from "@/components/useLive";
import { YearTable } from "@/components/YearTable";
import { GUIDE } from "@/lib/guide";
import { atPlace,
  POLLUTANTS, PROVINCE_LABEL, REGIME_LABEL, THRESHOLDS, elapsedDays, fmtLongDay, fmtValue, stationLabel,
  type Exceedances, type Place, type Regime, type TimelineItem,
} from "@/lib/domain";

interface Payload {
  places: Place[];
  items: TimelineItem[];
}

type Cell = Exceedances["cells"][number];

/** Un risultato per anno: la centralina peggiore o, per i comuni senza, la più vicina. */
function perYear(data: Exceedances, regime: Regime) {
  const limits = THRESHOLDS[regime][data.pollutant];
  const judge = (cell: Cell) => {
    const days = limits.daily == null ? null : regime === "law" ? cell.overLaw : cell.overEu;
    const complete = cell.validDays / elapsedDays(cell.year, data.today) >= 0.75;
    const over = (days != null && days > limits.dailyAllowed!) || (complete && limits.annual != null && cell.mean > limits.annual);
    return { cell, days, complete, over };
  };
  return [...new Set(data.cells.map((c) => c.year))].map((year) =>
    data.cells
      .filter((c) => c.year === year)
      .map(judge)
      .sort((a, b) =>
        Number(b.complete) - Number(a.complete) ||
        (data.distances[a.cell.stationId] ?? 0) - (data.distances[b.cell.stationId] ?? 0) ||
        Number(b.over) - Number(a.over) ||
        (b.days ?? 0) - (a.days ?? 0) ||
        b.cell.mean - a.cell.mean,
      )[0],
  );
}

export default function Sforamenti() {
  const [stored, choice, update] = useChoice();
  const { pollutant, regime } = choice;
  const limits = THRESHOLDS[regime][pollutant];
  const where = selectionQuery(choice);
  const [picked, setPicked] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const list = useRef<HTMLElement>(null);

  const totals = useLive<Exceedances>(stored ? `/api/exceedances?pollutant=${pollutant}&${where}` : null);
  const table = totals.data?.pollutant === pollutant ? totals.data : null;
  const results = table ? perYear(table, regime) : [];
  // Come in home: si parte dall'ultimo anno certificato.
  const current =
    results.find((r) => r.cell.year === picked) ??
    results.find((r) => table!.certifiedYears.includes(r.cell.year)) ??
    results[0];
  const year = current?.cell.year;

  const events = useLive<Payload>(stored && year ? `/api/timeline?${where}&year=${year}&pollutant=${pollutant}&type=sforamento` : null);
  const documents = useLive<Payload>(stored ? `/api/timeline?${where}&type=documento` : null);
  const days = (events.data?.items ?? []).filter(
    (e) => e.stations.includes(current?.cell.name ?? "") && e.value! > limits.daily!,
  );

  useEffect(() => setAll(false), [year, where, pollutant, regime]);

  const place = table?.place;
  const verdict = (r: (typeof results)[number]) => {
    const running = r.cell.year === Number(table!.today.slice(0, 4));
    if (r.over) return "Limite superato";
    if (!r.complete) return "Dati incompleti";
    return running ? "Per ora entro il limite" : "Entro il limite";
  };
  const tone = (r: (typeof results)[number]) => (r.over ? "bg-alarm text-white" : r.complete ? "bg-calm text-white" : "surface");
  const name = (cell: Cell) =>
    `${stationLabel(cell.name)}${table!.distances[cell.stationId] != null ? `, a ${fmtValue(table!.distances[cell.stationId])} km` : ""}`;

  return (
    <>
      <section className="rounded-[28px] bg-brand px-5 py-6 text-white md:px-8 md:py-8" aria-labelledby="titolo">
        <h1 id="titolo" className="max-w-3xl text-3xl leading-tight font-semibold tracking-tight md:text-5xl">
          Quante volte si è sforato {place ? atPlace(place) : `in provincia di ${PROVINCE_LABEL[choice.province]}`}?
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-relaxed">
          Anno per anno. Verde: entro il limite. Rosso: limite superato. Tocca un anno per vedere i giorni.
        </p>
        <div className="mt-4 text-ink">
          <PlacePicker places={events.data?.places ?? documents.data?.places ?? []} province={choice.province} place={choice.place} onChange={update} />
        </div>
      </section>

      <div className="mt-4 flex flex-wrap gap-2">
        <Segmented label="Inquinante" value={pollutant} onChange={(p) => update({ pollutant: p })} options={POLLUTANTS.map((p) => [p, GUIDE[p].name] as const)} />
        <Segmented label="Soglie" value={regime} onChange={(r) => update({ regime: r })} options={[["law", REGIME_LABEL.law], ["eu2030", REGIME_LABEL.eu2030]]} />
      </div>
      <p className="mt-3 max-w-2xl text-base">
        <strong>{GUIDE[pollutant].name}.</strong> {GUIDE[pollutant].short}{" "}
        {limits.daily != null
          ? `Il numero grande conta i giorni sopra ${limits.daily} µg/m³: ne sono ammessi ${limits.dailyAllowed} l'anno. Conta anche la media dell'anno (limite ${limits.annual}).`
          : `Non c'è un limite sul singolo giorno: il numero grande è la media dell'anno (limite ${limits.annual} µg/m³).`}
        {regime === "eu2030" ? " Sono i valori da rispettare dal 2030, applicati agli anni passati solo per confronto." : ""}
      </p>
      <div className="mt-1"><Status updatedAt={totals.updatedAt} error={totals.error ?? events.error} /></div>

      {!table ? (
        <p className="surface mt-3 p-5 text-sm text-muted">Lettura in corso</p>
      ) : !results.length ? (
        <p className="surface mt-3 p-5 text-sm text-muted">Nessun giorno valido registrato.</p>
      ) : (
        <ul className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-5" aria-label="Anni">
          {results.map((r) => (
            <li key={r.cell.year} className="flex">
              <button
                type="button"
                aria-pressed={r.cell.year === year}
                onClick={() => {
                  setPicked(r.cell.year);
                  list.current?.scrollIntoView({ behavior: "smooth" });
                }}
                className={`flex w-full flex-col rounded-3xl p-4 text-left ${tone(r)} ${r.cell.year === year ? "ring-4 ring-ink" : ""}`}
              >
                <span className="text-base font-semibold">
                  {r.cell.year}
                  {table.certifiedYears.includes(r.cell.year) ? "" : " · provvisorio"}
                </span>
                <span className="text-5xl font-semibold tracking-tighter">{r.days ?? fmtValue(r.cell.mean)}</span>
                <span className="text-sm">{r.days != null ? `${r.days === 1 ? "giorno" : "giorni"} sopra ${limits.daily}` : "µg/m³ di media"}</span>
                <span className="mt-2 text-sm font-semibold">{verdict(r)}</span>
                <span className="text-xs opacity-90">{name(r.cell)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {current && table ? (
        <section ref={list} className="surface mt-4 scroll-mt-20 p-5" aria-labelledby="giorni">
          <h2 id="giorni" className="text-xl font-semibold tracking-tight">
            {year}: {verdict(current).toLowerCase()}
          </h2>
          <p className="mt-1 text-sm text-muted">
            Centralina {name(current.cell)} · media dell&apos;anno {fmtValue(current.cell.mean)} µg/m³ (limite {limits.annual}) ·{" "}
            {current.cell.validDays} giorni di dati ·{" "}
            {table.certifiedYears.includes(year!) ? "validati ARPAT" : "provvisori"}
          </p>
          {limits.daily == null ? null : !events.data ? (
            <p className="mt-3 text-sm text-muted">Lettura in corso</p>
          ) : days.length === 0 ? (
            <p className="mt-3 text-sm">Nessun giorno sopra {limits.daily} µg/m³.</p>
          ) : (
            <>
              <ul className="mt-3 divide-y divide-hair">
                {(all ? days : days.slice(0, 8)).map((e) => (
                  <li key={e.id} className="flex min-h-12 items-center justify-between gap-4">
                    <span className="text-sm">{fmtLongDay(e.day)}</span>
                    <span className="text-base font-semibold text-over">
                      {fmtValue(e.value)} <span className="text-xs font-normal text-muted">µg/m³</span>
                    </span>
                  </li>
                ))}
              </ul>
              {days.length > 8 ? (
                <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 min-h-12 w-full rounded-full border border-hair text-sm font-medium">
                  {all ? "Mostra meno" : `Mostra tutti i ${days.length} giorni`}
                </button>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      {table && results.length ? (
        <details className="surface group mt-3 px-3 sm:px-5">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-2 text-sm font-semibold sm:px-0">
            Confronta tutte le centraline
            <span aria-hidden className="text-muted group-open:rotate-45">+</span>
          </summary>
          <div className="pb-4">
            <YearTable data={table} regime={regime} selected={String(year)} onSelect={(y) => setPicked(Number(y))} />
          </div>
        </details>
      ) : null}

      {documents.data?.items.length ? (
        <section className="surface mt-3 p-5" aria-labelledby="documenti">
          <h2 id="documenti" className="text-base font-semibold">Documenti</h2>
          {documents.data.items.map((e) => (
            <div key={e.id} className="mt-3">
              <p className="text-sm font-medium">{e.document!.title}</p>
              <p className="text-xs text-muted">{fmtLongDay(e.day)} · {e.placeName} · {e.document!.docType}</p>
              <p className="text-sm leading-relaxed whitespace-pre-line">{e.document!.summary}</p>
              <a href={e.document!.sourceUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center text-sm break-all text-official underline">
                {e.document!.sourceUrl}
              </a>
            </div>
          ))}
        </section>
      ) : null}
    </>
  );
}
