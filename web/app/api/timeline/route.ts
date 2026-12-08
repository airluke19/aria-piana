import type { NextRequest } from "next/server";
import { ApiError, handle, json, pollutantParam } from "@/lib/api";
import { CIVIC, certifiedYears, listPlaces, resolveSelection } from "@/lib/queries";
import { rows } from "@/lib/db";
import { EVENT_LABEL, type TimelineItem } from "@/lib/domain";

export const dynamic = "force-dynamic";

const LIMIT = 500;

export function GET(request: NextRequest) {
  return handle(async () => {
    const params = request.nextUrl.searchParams;
    const places = await listPlaces();
    const selection = await resolveSelection(places, params);
    const type = params.get("type") || null;
    // "sforamento": ogni giorno ufficiale oltre un valore giornaliero (legge o UE 2030).
    if (type && type !== "sforamento" && !Object.hasOwn(EVENT_LABEL, type)) {
      throw new ApiError(400, `type: sforamento | ${Object.keys(EVENT_LABEL).join(" | ")}`);
    }
    const year = params.get("year") || null;
    if (year && !/^(19|20)\d\d$/.test(year)) throw new ApiError(400, "year: AAAA");
    const pollutant = params.get("pollutant") ? pollutantParam(params) : null;
    const items = await rows<TimelineItem>(
      `SELECT * FROM (
         SELECT e.id, e.day_local AS day, e.place_id AS "placeId", coalesce(p.name, initcap(s0.comune)) AS "placeName",
                e.type, e.tier, e.subject,
                e.pollutant, e.value_ugm3 AS value, e.threshold_ugm3 AS threshold,
                ARRAY(SELECT s.name FROM stations s WHERE s.id = ANY(e.station_ids) ORDER BY s.name) AS stations,
                e.rule_version AS "ruleVersion", NULL::json AS document
         FROM timeline_events e LEFT JOIN places p ON p.id = e.place_id LEFT JOIN stations s0 ON s0.id = e.subject
         UNION ALL
         SELECT d.id, d.doc_date, d.place_id, p.name, 'documento', NULL, '', NULL, NULL, NULL, '{}', NULL,
                json_build_object('docType', d.doc_type, 'title', d.title, 'summary', d.summary,
                                  'sourceUrl', d.source_url)
         FROM civic_documents d JOIN places p ON p.id = d.place_id
       ) AS t
       WHERE ($1::text[] IS NULL
              OR (tier = 'official' AND subject = ANY($5))
              OR (tier IS DISTINCT FROM 'official' AND "placeId" = ANY($1)))
         AND ($2::text IS NULL OR type = $2
              OR ($2 = 'sforamento' AND type IN ('superamento_legge', 'sopra_ue2030')))
         AND ($3::int IS NULL OR extract(year FROM day) = $3)
         AND ($4::text IS NULL OR pollutant = $4)
         ${CIVIC ? "" : "AND tier IS DISTINCT FROM 'civic'"}
       ORDER BY day DESC, id DESC LIMIT ${LIMIT}`,
      [selection?.placeIds ?? null, type, year, pollutant, selection?.officialIds ?? null],
    );
    return json({ generatedAt: new Date().toISOString(), places, certifiedYears: await certifiedYears(), civicEnabled: CIVIC, items, truncated: items.length === LIMIT });
  });
}
