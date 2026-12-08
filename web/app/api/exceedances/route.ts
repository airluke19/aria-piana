import type { NextRequest } from "next/server";
import { handle, json, pollutantParam } from "@/lib/api";
import { rows } from "@/lib/db";
import { RULE_VERSION, certifiedYears, listPlaces, resolveSelection, stations } from "@/lib/queries";
import { THRESHOLDS, type Exceedances } from "@/lib/domain";

export const dynamic = "force-dynamic";

/** Giorni oltre soglia e media annua, per anno e stazione ufficiale. */
export function GET(request: NextRequest) {
  return handle(async () => {
    const params = request.nextUrl.searchParams;
    const pollutant = pollutantParam(params);
    const selection = await resolveSelection(await listPlaces(), params);
    const cells = await rows<Exceedances["cells"][number]>(
      `SELECT extract(year FROM r.day_local)::int AS year, s.id AS "stationId", s.name,
              coalesce((SELECT p.name FROM places p WHERE p.id = s.place_id), initcap(s.comune), '') AS comune,
              count(*)::int AS "validDays", avg(r.mean_ugm3) AS mean,
              count(*) FILTER (WHERE r.mean_ugm3 > $3::float8)::int AS "overLaw",
              count(*) FILTER (WHERE r.mean_ugm3 > $4::float8)::int AS "overEu"
       FROM station_rollups r JOIN stations s ON s.id = r.station_id
       WHERE s.tier = 'official' AND r.pollutant = $1 AND r.qc_status = 'valid' AND r.rule_version = $2
         AND CASE WHEN $5::text[] IS NULL THEN s.province_code IN ('FI', 'PT', 'PO') ELSE s.id = ANY($5) END
       GROUP BY s.id, 1 ORDER BY 1 DESC, 3`,
      [pollutant, RULE_VERSION, THRESHOLDS.law[pollutant].daily, THRESHOLDS.eu2030[pollutant].daily, selection?.officialIds ?? null],
    );
    const [{ today }] = await rows<{ today: string }>(`SELECT (now() AT TIME ZONE 'Europe/Rome')::date AS today`);
    // Comune senza centralina: serve la distanza per scegliere la più vicina, come in home.
    const distances: Record<string, number> = {};
    if (selection?.basis === "zona") {
      const found = await stations(selection.officialIds, pollutant, [today], selection.place);
      for (const s of found) distances[s.id] = s.distanceKm!;
    }
    const body: Exceedances = {
      place: selection?.place?.name ?? null, distances,
      generatedAt: new Date().toISOString(), today, pollutant, cells, certifiedYears: await certifiedYears(),
    };
    return json(body);
  });
}
