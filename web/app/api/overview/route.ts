import type { NextRequest } from "next/server";
import { ApiError, handle, json, pollutantParam, windowParam } from "@/lib/api";
import { rows } from "@/lib/db";
import { CIVIC, RULE_VERSION, certifiedYears, lastRun, listPlaces, resolveSelection, stations, windowDays } from "@/lib/queries";
import { THRESHOLDS, type Overview, type YearTotal } from "@/lib/domain";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return handle(async () => {
    const params = new URLSearchParams(request.nextUrl.searchParams);
    if (!params.get("place") && !params.get("province")) params.set("province", "PO");
    const pollutant = pollutantParam(params);
    const window = windowParam(params);
    const places = await listPlaces();
    const selection = (await resolveSelection(places, params))!;
    const days = await windowDays(window);
    const today = days[days.length - 1];
    const asked = params.get("year");
    if (asked && !/^20\d\d$/.test(asked)) throw new ApiError(400, "year: AAAA");
    // Senza richiesta esplicita si apre l'ultimo anno certificato.
    const certified = await certifiedYears();
    const year = Number(asked || certified[0] || today.slice(0, 4));
    const ids = [...selection.officialIds, ...selection.civicIds];

    const now = await rows<Overview["now"][number]>(
      `SELECT station_id AS "stationId", substance, ts_utc AS ts, value, unit FROM latest_values
       WHERE station_id = ANY($1) ORDER BY substance`,
      [selection.officialIds],
    );

    const [list, recent, summary, years, official, civic] = await Promise.all([
      stations(ids, pollutant, days, selection.place),
      // Ultimi 14 giorni validi di ogni inquinante, per il quadro in cima alla pagina.
      rows<Overview["recent"][number]>(
        `SELECT station_id AS "stationId", pollutant, day_local AS day, mean_ugm3 AS mean FROM station_rollups
         WHERE station_id = ANY($1) AND rule_version = $2 AND qc_status = 'valid' AND day_local >= $3::date - 14`,
        [selection.officialIds, RULE_VERSION, today],
      ),
      rows<YearTotal>(
        `SELECT station_id AS "stationId", pollutant, count(*)::int AS "validDays", avg(mean_ugm3) AS mean,
                count(*) FILTER (WHERE mean_ugm3 > CASE pollutant WHEN 'pm10' THEN $4::float8 END)::int AS "overLaw",
                count(*) FILTER (WHERE mean_ugm3 > CASE pollutant WHEN 'pm10' THEN $5::float8
                                   WHEN 'pm25' THEN $6::float8 ELSE $7::float8 END)::int AS "overEu"
         FROM station_rollups
         WHERE station_id = ANY($1) AND qc_status = 'valid' AND rule_version = $2
           AND day_local >= make_date($3, 1, 1) AND day_local < make_date($3 + 1, 1, 1)
         GROUP BY 1, 2`,
        [ids, RULE_VERSION, year, THRESHOLDS.law.pm10.daily, THRESHOLDS.eu2030.pm10.daily,
          THRESHOLDS.eu2030.pm25.daily, THRESHOLDS.eu2030.no2.daily],
      ),
      rows<{ year: number }>(
        `SELECT DISTINCT extract(year FROM day_local)::int AS year FROM station_rollups
         WHERE station_id = ANY($1) AND qc_status = 'valid' ORDER BY 1 DESC`,
        [ids],
      ),
      lastRun("arpat"),
      lastRun("sensorcommunity"),
    ]);
    const body: Overview = {
      generatedAt: new Date().toISOString(),
      places,
      province: selection.province,
      place: selection.place,
      basis: selection.basis,
      zone: selection.zone,
      pollutant, window, today, days, year,
      years: years.map((y) => y.year),
      stations: list,
      now,
      recent,
      summary,
      runs: { official, civic },
      certifiedYears: certified,
      civicEnabled: CIVIC,
    };
    return json(body);
  });
}
