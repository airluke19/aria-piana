"use client";
import { useMemo, useState } from "react";
import { Chart, baseOption } from "@/components/Chart";
import { Segmented, Status } from "@/components/ui";
import { usePalette } from "@/components/theme";
import { Ranking } from "@/components/Ranking";
import { useLive } from "@/components/useLive";
import {
  POLLUTANTS, POLLUTANT_LABEL, REGIME_LABEL, THRESHOLDS, TIER_LABEL, fmtDay, fmtValue,
  type Compare, type DayValue, type Pollutant, type Regime, type Tier, type WindowKey,
} from "@/lib/domain";

export default function Confronto() {
  // Il grafico viene creato solo quando si apre: da chiuso non avrebbe larghezza.
  const [open, setOpen] = useState(false);
  return (
    <>
      <Ranking />
      <details className="group mt-3" onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="surface flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 text-sm font-semibold">
          Andamento giorno per giorno tra comuni
          <span aria-hidden className="text-muted group-open:rotate-45">+</span>
        </summary>
        {open ? <DayByDay /> : null}
      </details>
    </>
  );
}

const placeColor = (palette: ReturnType<typeof usePalette>, id: string, all: { id: string }[]) =>
  palette.series[all.findIndex((p) => p.id === id) % palette.series.length];

function DayByDay() {
  const [pollutant, setPollutant] = useState<Pollutant>("pm10");
  const [window, setWindow] = useState<WindowKey>("30d");
  const [regime, setRegime] = useState<Regime>("law");
  const [chosen, setChosen] = useState(["it-fi-firenze", "it-po-prato", "it-pt-pistoia", "it-pt-montale"]);
  const palette = usePalette();
  const { data, updatedAt, error } = useLive<Compare>(`/api/compare?pollutant=${pollutant}&window=${window}`);
  const places = data?.places.filter((p) => chosen.includes(p.id)) ?? [];

  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2">
        <Segmented label="Inquinante" value={pollutant} onChange={setPollutant} options={POLLUTANTS.map((p) => [p, POLLUTANT_LABEL[p]] as const)} />
        <Segmented label="Periodo" value={window} onChange={setWindow} options={[["7d", "7 g"], ["30d", "30 g"], ["90d", "90 g"], ["365d", "1 anno"]]} />
        <Segmented label="Soglie" value={regime} onChange={setRegime} options={[["law", REGIME_LABEL.law], ["eu2030", REGIME_LABEL.eu2030]]} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {data?.allPlaces.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={chosen.includes(p.id)}
            onClick={() => setChosen((c) => (c.includes(p.id) ? c.filter((x) => x !== p.id) : [...c, p.id]))}
            className={`flex min-h-11 items-center gap-2 rounded-full border border-hair px-4 text-sm ${chosen.includes(p.id) ? "bg-surface font-medium" : "text-muted"}`}
          >
            <span className="size-2.5 rounded-sm" style={{ background: chosen.includes(p.id) ? placeColor(palette, p.id, data.allPlaces) : palette.grid }} />
            {p.name}
          </button>
        ))}
      </div>
      <div className="mt-2"><Status updatedAt={updatedAt} error={error} /></div>
      {data ? (
        (["official", "civic"] as const).map((tier) =>
          tier === "civic" && (pollutant === "no2" || !data.civicEnabled) ? null : (
            <TierBlock key={tier} tier={tier} data={data} places={places} regime={regime} />
          ),
        )
      ) : (
        <div className="surface mt-3 p-5 text-sm text-muted">{error ?? "Lettura in corso"}</div>
      )}
    </>
  );
}

function TierBlock({ tier, data, places, regime }: { tier: Tier; data: Compare; places: Compare["places"]; regime: Regime }) {
  const [hover, setHover] = useState<number | null>(null);
  const palette = usePalette();
  const limit = THRESHOLDS[regime][data.pollutant].daily;
  const valid = (list: DayValue[]) => list.filter((d) => d.status === "valid" && d.mean != null);

  const option = useMemo(() => {
    const base = baseOption(data.days.map(fmtDay), palette);
    return {
      ...base,
      tooltip: { trigger: "axis", showContent: false, axisPointer: { type: "line" } },
      series: places.map((p, i) => {
        const byDay = new Map(p[tier].filter((d) => d.status === "valid").map((d) => [d.day, d.mean]));
        return {
          name: p.name,
          type: "line",
          step: "middle",
          symbolSize: 4,
          showSymbol: byDay.size < 15,
          lineStyle: { width: 1.75, color: placeColor(palette, p.id, data.allPlaces) },
          itemStyle: { color: placeColor(palette, p.id, data.allPlaces) },
          data: data.days.map((d) => byDay.get(d) ?? null),
          markLine: i === 0 && limit != null
            ? { silent: true, symbol: "none", lineStyle: { color: palette.over, type: "dashed" }, label: { show: false }, data: [{ yAxis: limit }] }
            : undefined,
        };
      }),
    };
  }, [data, places, tier, limit, palette]);

  const hasData = places.some((p) => valid(p[tier]).length > 0);
  const day = hover != null ? data.days[hover] : null;

  return (
    <section className="surface mt-3 p-5" aria-label={TIER_LABEL[tier]}>
      <h2 className="text-sm font-semibold">{TIER_LABEL[tier]}</h2>
      {hasData ? (
        <Chart option={option} onScrub={setHover} label={`Confronto ${TIER_LABEL[tier]}`} />
      ) : (
        <p className="py-6 text-sm text-muted">Nessun giorno valido nel periodo.</p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th className="py-2 font-normal">Luogo</th>
              <th className="py-2 text-right font-normal">{day ? fmtDay(day) : "Media periodo"}</th>
              <th className="py-2 text-right font-normal">Giorni validi</th>
              <th className="py-2 text-right font-normal">{limit != null ? `Oltre ${limit}` : "Soglia 24 h"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hair">
            {places.map((p) => {
              const days = valid(p[tier]);
              const value = day
                ? (days.find((d) => d.day === day)?.mean ?? null)
                : days.length ? days.reduce((a, d) => a + d.mean!, 0) / days.length : null;
              return (
                <tr key={p.id}>
                  <td className="py-2.5">{p.name}</td>
                  <td className="py-2.5 text-right font-semibold">{fmtValue(value)}</td>
                  <td className="py-2.5 text-right">{days.length}/{data.days.length}</td>
                  <td className="py-2.5 text-right">{limit != null && days.length ? days.filter((d) => d.mean! > limit).length : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">
        µg/m³ · {tier === "official" ? "ARPAT Toscana. Media delle centraline del comune, calcolata da Aria Piana; i dati dell'anno in corso sono provvisori." : "Sensor.Community, non certificato"}
      </p>
    </section>
  );
}
