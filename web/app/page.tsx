"use client";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { Chart, baseOption } from "@/components/Chart";
import { Explain } from "@/components/Explain";
import { PlacePicker, selectClass } from "@/components/PlacePicker";
import { Live } from "@/components/Live";
import { Now, readings } from "@/components/Now";
import { ParticleScale } from "@/components/ParticleScale";
import { GUIDE } from "@/lib/guide";
import { Summary } from "@/components/Summary";
import { usePalette } from "@/components/theme";
import { Segmented, Status } from "@/components/ui";
import { selectionQuery, useChoice, type Choice } from "@/components/useChoice";
import { useLive } from "@/components/useLive";
import { Where } from "@/components/Where";
import { atPlace,
  POLLUTANTS, POLLUTANT_LABEL, PROVINCE_LABEL, REGIME_LABEL, SOURCE_LABEL, THRESHOLDS, fmtDay, fmtLongDay, fmtTime,
  fmtValue, pointName, validationLabel,
  type Overview,
} from "@/lib/domain";

const WINDOW_OPTIONS = [["7d", "7 g"], ["30d", "30 g"], ["90d", "90 g"], ["365d", "1 anno"]] as const;

export default function Home() {
  const [stored, choice, update] = useChoice();
  const [year, setYear] = useState("");
  const url = stored
    ? `/api/overview?${selectionQuery(choice)}&pollutant=${choice.pollutant}&window=${choice.window}&year=${year}`
    : null;
  const { data, updatedAt, error } = useLive<Overview>(url);
  const current = data && (data.place?.id ?? "") === choice.place && data.province === choice.province ? data : null;

  return (
    <>
      <section className="rounded-[28px] bg-brand px-5 py-6 text-white md:px-8 md:py-8" aria-labelledby="titolo">
        <h1 id="titolo" className="max-w-3xl text-3xl leading-tight font-semibold tracking-tight md:text-5xl">
          Che aria si respira {current?.place ? atPlace(current.place.name) : `in provincia di ${PROVINCE_LABEL[choice.province]}`}?
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-relaxed">
          Le misure delle centraline ARPAT, spiegate: com&apos;è andata negli ultimi giorni e quante volte si sono superati i limiti.
        </p>
        <div className="mt-4 text-ink">
          <PlacePicker places={data?.places ?? []} province={choice.province} place={choice.place} onChange={update} />
        </div>
        <Link href="/guida" className="mt-2 inline-flex min-h-11 items-center font-medium underline underline-offset-4">
          Prima volta? Come si legge, in un minuto
        </Link>
      </section>
      <div className="mt-2">
        <Status updatedAt={updatedAt} error={error} />
      </div>
      {current ? (
        <Board key={`${current.province}-${current.place?.id}`} data={current} choice={choice} update={update} onYear={setYear} />
      ) : (
        <div className="surface mt-3 h-[28rem] p-6 text-sm text-muted">{error ?? "Lettura in corso"}</div>
      )}
      <section className="surface mt-3 p-5 md:p-7" aria-labelledby="capire">
        <h2 id="capire" className="text-xl font-semibold tracking-tight">Che cosa sono PM10, PM2.5 e NO2</h2>
        <div className="mt-3 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
          <dl className="space-y-3">
            {POLLUTANTS.map((p) => (
              <div key={p}>
                <dt className="font-semibold">{GUIDE[p].name}</dt>
                <dd className="text-sm leading-relaxed text-muted">{GUIDE[p].short} {GUIDE[p].from}</dd>
              </div>
            ))}
          </dl>
          <ParticleScale />
        </div>
        <Link href="/guida" className="mt-3 inline-flex min-h-12 items-center rounded-full bg-brand px-6 font-semibold text-white">
          Apri la guida completa
        </Link>
      </section>
      <Explain pollutant={choice.pollutant} />
    </>
  );
}

function intro(data: Overview) {
  const official = data.stations.filter((s) => s.tier === "official").length;
  if (data.basis === "provincia") {
    return `Provincia di ${PROVINCE_LABEL[data.province]}: ${official} centraline ARPAT. Nei riquadri il dato più recente (a parità di giorno il più alto); nel riepilogo dell'anno la centralina con il risultato peggiore.`;
  }
  if (data.basis === "zona") {
    return `${data.place!.name} non ha una centralina ARPAT. Per la qualità dell'aria fa parte della ${data.zone}: i dati sono della centralina più vicina di quella zona, non misurati a ${data.place!.name}.`;
  }
  return official === 1
    ? `${data.place!.name}: 1 centralina ARPAT nel comune.`
    : `${data.place!.name}: ${official} centraline ARPAT. Nei riquadri il dato più recente (a parità di giorno il più alto); nel riepilogo dell'anno la centralina con il risultato peggiore.`;
}

function Board({
  data, choice, update, onYear,
}: {
  data: Overview;
  choice: Choice;
  update: (patch: Partial<Choice>) => void;
  onYear: (year: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const onSelect = useCallback((id: string) => setPicked(id), []);
  const measuring = data.stations.filter((s) => s.pollutants.includes(data.pollutant));
  const cited = readings(data).find((r) => r.pollutant === data.pollutant)?.station;
  const station = measuring.find((s) => s.id === picked) ?? measuring.find((s) => s.id === cited?.id) ?? measuring.find((s) => s.tier === "official") ?? measuring[0] ?? null;
  const years = data.years.includes(data.year) ? data.years : [data.year, ...data.years];

  return (
    <>
      <Now
        data={data}
        onPick={(pollutant) => {
          update({ pollutant });
          document.getElementById("giorni")?.scrollIntoView({ behavior: "smooth" });
        }}
      />
      <p className="mt-3 max-w-3xl text-sm text-muted">{intro(data)}</p>
      <Live data={data} />

      <section className="surface mt-3 p-3 md:p-5" aria-labelledby="sforamenti">
        <div className="flex flex-wrap items-center justify-between gap-2 px-2">
          <h2 id="sforamenti" className="text-xl font-semibold tracking-tight">
            Quante volte si è sforato
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Anno" className={selectClass} value={data.year} onChange={(e) => onYear(e.target.value)}>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}, {data.certifiedYears.includes(y) ? "certificato" : y === Number(data.today.slice(0, 4)) ? "provvisorio, fino a oggi" : "provvisorio"}
                </option>
              ))}
            </select>
            <Segmented
              label="Soglie"
              value={choice.regime}
              options={[["law", REGIME_LABEL.law], ["eu2030", REGIME_LABEL.eu2030]]}
              onChange={(regime) => update({ regime })}
            />
          </div>
        </div>
        <p className="px-2 pt-2 text-sm">
          {data.certifiedYears.includes(data.year) ? (
            <><strong>{data.year}: dati certificati.</strong> Archivio ARPAT a validazione conclusa.</>
          ) : (
            <><strong className="text-over">{data.year}: dati provvisori.</strong> ARPAT non ha ancora concluso la validazione e può correggerli.</>
          )}
        </p>
        <Summary data={data} regime={choice.regime} selected={choice.pollutant} onSelect={(pollutant) => update({ pollutant })} />
        <p className="px-3 text-sm text-muted">
          Entro il limite di legge non vuol dire senza rischi: l&apos;Organizzazione mondiale della sanità raccomanda valori più bassi.
        </p>
        <Link href="/timeline" className="flex min-h-11 items-center px-3 text-sm text-official underline">
          Tutti gli anni e tutti i giorni di sforamento
        </Link>
      </section>

      <Daily data={data} choice={choice} update={update} stationId={station?.id ?? null} onStation={onSelect} />

      <section className="surface mt-3 p-3 md:p-5" aria-labelledby="dove">
        <h2 id="dove" className="px-2 text-xl font-semibold tracking-tight">
          Dove si misura
        </h2>
        <p className="mb-3 px-2 text-sm text-muted">
          Ogni numero viene da uno di questi punti. Toccare un punto per vederne l&apos;andamento.
        </p>
        <Where data={data} selected={station?.id ?? null} onSelect={onSelect} />
      </section>
    </>
  );
}

function Daily({
  data, choice, update, stationId, onStation,
}: {
  data: Overview;
  choice: Choice;
  update: (patch: Partial<Choice>) => void;
  stationId: string | null;
  onStation: (id: string) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const onScrub = useCallback((index: number | null) => setHover(index), []);
  const palette = usePalette();
  const station = data.stations.find((s) => s.id === stationId) ?? null;
  const limits = THRESHOLDS[choice.regime][data.pollutant];
  const byDay = useMemo(() => new Map(station?.series.map((d) => [d.day, d])), [station]);

  const option = useMemo(() => {
    const base = baseOption(data.days.map(fmtDay), palette);
    const color = station?.tier === "civic" ? palette.civic : palette.official;
    return {
      ...base,
      // La soglia resta visibile anche quando i valori sono bassi.
      yAxis: {
        ...(base.yAxis as object),
        max: (e: { max: number }) => Math.ceil((Math.max(e.max, limits.daily ?? 0, 10) * 1.15) / 10) * 10,
      },
      series: [
        {
          type: "bar",
          barMaxWidth: 18,
          itemStyle: { color, borderRadius: [3, 3, 0, 0] },
          data: data.days.map((day) => {
            const v = byDay.get(day);
            if (!v || v.status !== "valid" || v.mean == null) return null;
            return limits.daily != null && v.mean > limits.daily ? { value: v.mean, itemStyle: { color: palette.over } } : v.mean;
          }),
          markLine:
            limits.daily != null
              ? {
                  silent: true,
                  symbol: "none",
                  lineStyle: { color: palette.over, type: "dashed" },
                  label: { position: "insideEndTop", color: palette.over, textBorderWidth: 0, formatter: `${limits.daily}` },
                  data: [{ yAxis: limits.daily }],
                }
              : undefined,
        },
      ],
    };
  }, [data, station, byDay, limits, palette]);

  const hoverDay = hover != null ? (data.days[hover] ?? null) : null;
  const shown = hoverDay ? (byDay.get(hoverDay) ?? null) : (station?.latest ?? null);
  const valid = shown?.status === "valid" && shown.mean != null ? shown : null;
  const over = valid && limits.daily != null && valid.mean! > limits.daily;
  // Il bollettino dà un valore al giorno per il particolato; il resto è orario.
  const daily = station?.tier === "official" && data.pollutant !== "no2";
  const expected = daily ? 1 : 24;
  const done = shown ? Math.round((shown.coverage / 100) * expected) : 0;
  const run = data.runs[station?.tier ?? "official"];
  const measuring = data.stations.filter((s) => s.pollutants.includes(data.pollutant));

  return (
    <section id="giorni" className="surface mt-3 min-w-0 scroll-mt-20 p-5 md:p-7" aria-label="Lettura">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight">Giorno per giorno</h2>
        <Segmented
          label="Inquinante"
          value={data.pollutant}
          options={POLLUTANTS.map((p) => [p, POLLUTANT_LABEL[p]] as const)}
          onChange={(pollutant) => update({ pollutant })}
        />
      </div>
      {measuring.length > 1 ? (
        <select aria-label="Punto di misura" className={`${selectClass} mt-3`} value={station?.id} onChange={(e) => onStation(e.target.value)}>
          {measuring.map((s) => (
            <option key={s.id} value={s.id}>
              {pointName(s)}{s.tier === "civic" ? " (sensore privato)" : ""}
            </option>
          ))}
        </select>
      ) : null}

      <div className="mt-3 min-h-[8rem]">
        {valid ? (
          <>
            <p className="flex items-baseline gap-2">
              <span className={`text-7xl font-semibold tracking-tighter ${over ? "text-over" : ""}`}>{fmtValue(valid.mean)}</span>
              <span className="text-lg text-muted">µg/m³</span>
            </p>
            <p className="text-sm text-muted">
              Media 24 h · {fmtLongDay(valid.day)} · {pointName(station!)} · {SOURCE_LABEL[station!.source]} ·{" "}
              {station!.tier === "civic" ? "non certificato" : validationLabel(valid.day, data.certifiedYears)}
            </p>
            {limits.daily != null ? (
              <p className={`text-sm font-medium ${over ? "text-over" : ""}`}>
                {over ? "Sopra" : "Sotto"} il limite del giorno di {limits.daily} µg/m³
              </p>
            ) : (
              <p className="text-sm">Per {POLLUTANT_LABEL[data.pollutant]} non c&apos;è un limite sul singolo giorno.</p>
            )}
          </>
        ) : (
          <>
            <p className="pt-4 text-2xl font-medium tracking-tight">
              Nessun campione valido{station ? ` · ${done}/${expected} ${daily ? "giorno" : "h"}` : ""}
            </p>
            <p className="mt-1 text-sm text-muted">
              {hoverDay ? fmtLongDay(hoverDay) : `${POLLUTANT_LABEL[data.pollutant]}`}
              {run ? ` · Ultimo tentativo ${fmtTime(run.startedAt)}` : ""}
            </p>
          </>
        )}
      </div>

      <Chart
        option={option}
        onScrub={onScrub}
        label={`Medie giornaliere di ${POLLUTANT_LABEL[data.pollutant]}, ultimi ${data.days.length} giorni`}
      />
      <div className="mt-3 flex justify-end">
        <Segmented label="Periodo" value={choice.window} options={WINDOW_OPTIONS} onChange={(window) => update({ window })} />
      </div>
    </section>
  );
}
