"use client";
import { useState } from "react";
import { selectClass } from "./PlacePicker";
import { Segmented, Status } from "./ui";
import { useChoice } from "./useChoice";
import { useLive } from "./useLive";
import { GUIDE } from "@/lib/guide";
import {
  POLLUTANTS, REGIME_LABEL, THRESHOLDS, elapsedDays, fmtValue, stationLabel, type Exceedances,
} from "@/lib/domain";

/** Le centraline delle tre province in ordine, per un anno. Nessuna media tra centraline. */
export function Ranking() {
  const [stored, choice, update] = useChoice();
  const { pollutant, regime } = choice;
  const limits = THRESHOLDS[regime][pollutant];
  const [picked, setPicked] = useState<number | null>(null);
  const { data, updatedAt, error } = useLive<Exceedances>(stored ? `/api/exceedances?pollutant=${pollutant}` : null);
  const table = data?.pollutant === pollutant ? data : null;
  const years = [...new Set(table?.cells.map((c) => c.year) ?? [])];
  const year = picked != null && years.includes(picked) ? picked : (years.find((y) => table!.certifiedYears.includes(y)) ?? years[0]);

  const rows = (table?.cells.filter((c) => c.year === year) ?? []).map((c) => {
    const days = limits.daily == null ? null : regime === "law" ? c.overLaw : c.overEu;
    const complete = c.validDays / elapsedDays(c.year, table!.today) >= 0.75;
    const over = (days != null && days > limits.dailyAllowed!) || (complete && limits.annual != null && c.mean > limits.annual);
    return { ...c, days, complete, over, score: days ?? c.mean };
  });
  rows.sort((a, b) => Number(b.complete) - Number(a.complete) || b.score - a.score || b.mean - a.mean);
  const top = Math.max(1, ...rows.map((r) => r.score));
  const full = rows.filter((r) => r.complete);
  const first = full.filter((r) => fmtValue(r.score) === fmtValue(full[0].score));
  const exceeded = full.filter((r) => r.over).length;
  const point = (r: (typeof rows)[number]) => (stationLabel(r.name) === r.comune ? "" : stationLabel(r.name));
  const where = (r: (typeof rows)[number]) => (point(r) ? `${r.comune} (${point(r)})` : r.comune);

  return (
    <>
      <section className="rounded-[28px] bg-brand px-5 py-6 text-white md:px-8 md:py-8" aria-labelledby="titolo">
        <h1 id="titolo" className="max-w-3xl text-3xl leading-tight font-semibold tracking-tight md:text-5xl">
          Dove si è sforato di più?
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-relaxed">
          Le centraline di Firenze, Pistoia e Prato in classifica. Verde: entro il limite. Rosso: limite superato.
        </p>
      </section>

      <div className="mt-4 flex flex-wrap gap-2">
        <Segmented label="Inquinante" value={pollutant} onChange={(p) => update({ pollutant: p })} options={POLLUTANTS.map((p) => [p, GUIDE[p].name] as const)} />
        <Segmented label="Soglie" value={regime} onChange={(r) => update({ regime: r })} options={[["law", REGIME_LABEL.law], ["eu2030", REGIME_LABEL.eu2030]]} />
        <select aria-label="Anno" className={selectClass} value={year ?? ""} onChange={(e) => setPicked(Number(e.target.value))}>
          {years.map((y) => <option key={y} value={y}>{y}, {table!.certifiedYears.includes(y) ? "certificato" : "provvisorio"}</option>)}
        </select>
      </div>
      <div className="mt-1"><Status updatedAt={updatedAt} error={error} /></div>

      {full.length ? (
        <p className="mt-2 max-w-3xl text-xl leading-snug font-semibold tracking-tight" role="status">
          Nel {year} {limits.daily != null ? `più giorni sopra ${limits.daily} µg/m³` : "la media più alta"}:{" "}
          {first.map(where).join(", ")}, {limits.daily != null ? `${first[0].score} giorni` : `${fmtValue(first[0].score)} µg/m³`}.{" "}
          {exceeded === 0 ? "Nessuna centralina con dati completi ha superato il limite." : `Centraline oltre il limite: ${exceeded} su ${full.length}.`}
        </p>
      ) : null}
      <p className="mt-1 max-w-2xl text-sm text-muted">
        {limits.daily != null
          ? `Il numero conta i giorni sopra ${limits.daily} µg/m³ (ammessi ${limits.dailyAllowed} l'anno).`
          : `Non c'è un limite sul giorno: il numero è la media dell'anno (limite ${limits.annual} µg/m³).`}
        {regime === "eu2030" ? " Valori da rispettare dal 2030, applicati solo per confronto." : ""} Le centraline di
        traffico e di fondo misurano situazioni diverse: la classificazione ARPAT è sulla pagina Mappa.
      </p>

      <ol className="surface mt-3 divide-y divide-hair px-4" aria-label="Classifica">
        {!table ? <li className="py-4 text-sm text-muted">Lettura in corso</li> : null}
        {rows.map((r) => (
          <li key={r.stationId} className="py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">
                <span className="text-base font-semibold">{r.comune}</span>{" "}
                <span className="text-xs text-muted">{point(r)}</span>
              </span>
              <span className="shrink-0 text-2xl font-semibold">{r.days ?? fmtValue(r.mean)}</span>
            </div>
            <div aria-hidden className="mt-1 h-2.5 rounded-full bg-paper">
              <div
                className={`h-full rounded-full ${!r.complete ? "bg-muted" : r.over ? "bg-alarm" : "bg-calm"}`}
                style={{ width: `${(r.score / top) * 100}%` }}
              />
            </div>
            <p className={`mt-1 text-xs ${r.over ? "font-semibold text-over" : "text-muted"}`}>
              {r.over ? "Limite superato" : r.complete ? "Entro il limite" : `Dati incompleti: ${r.validDays} giorni, fuori classifica`} · media
              dell&apos;anno {fmtValue(r.mean)}
            </p>
          </li>
        ))}
      </ol>
    </>
  );
}
