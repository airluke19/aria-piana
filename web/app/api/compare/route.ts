import type { NextRequest } from "next/server";
import { handle, json, pollutantParam, windowParam } from "@/lib/api";
import { rows } from "@/lib/db";
import { CIVIC, findPlace, listPlaces, placeSeries, windowDays } from "@/lib/queries";
import type { Compare } from "@/lib/domain";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return handle(async () => {
    const params = request.nextUrl.searchParams;
    const pollutant = pollutantParam(params);
    const window = windowParam(params);
    const all = await listPlaces();
    const ids = [...new Set((params.get("places") ?? "").split(",").filter(Boolean))];
    const measured = await rows<{ id: string }>(`SELECT DISTINCT place_id AS id FROM daily_rollups ${CIVIC ? "" : "WHERE tier = 'official'"}`);
    const available = all.filter((p) => measured.some((m) => m.id === p.id));
    const selected = ids.length ? await Promise.all(ids.map((id) => findPlace(all, id))) : available;
    const days = await windowDays(window);
    const places = await Promise.all(
      selected.map(async (place) => ({
        ...place,
        official: await placeSeries(place.id, "official", pollutant, days[0]),
        civic: CIVIC ? await placeSeries(place.id, "civic", pollutant, days[0]) : [],
      })),
    );
    const body: Compare = { generatedAt: new Date().toISOString(), allPlaces: available, pollutant, window, days, places, civicEnabled: CIVIC };
    return json(body);
  });
}
