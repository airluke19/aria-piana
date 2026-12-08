import "server-only";
import { rows } from "./db";
import { ApiError } from "./api";
import {
  PROVINCE_LABEL, WINDOWS,
  type Basis, type DayValue, type Place, type Pollutant, type Province, type Run, type Station, type Tier,
  type WindowKey,
} from "./domain";

export const RULE_VERSION = "qc-v1";
/** Sensori di privati: non certificati, mostrati solo se attivati esplicitamente. */
export const CIVIC = process.env.CIVIC_ENABLED === "true";

/** Anni coperti dall'archivio ARPAT validato. */
export const certifiedYears = async () =>
  (await rows<{ year: number }>("SELECT DISTINCT year FROM certified_years ORDER BY 1 DESC")).map((r) => r.year);

export const listPlaces = () =>
  rows<Place>(`SELECT id, name, region_code AS "regionCode", province_code AS "provinceCode",
                      civic_radius_km AS "civicRadiusKm", lat, lon, zone,
                      EXISTS (SELECT 1 FROM stations s WHERE s.place_id = places.id AND s.tier = 'official') AS "hasStation"
               FROM places ORDER BY name`);

export async function findPlace(places: Place[], id: string): Promise<Place> {
  const place = places.find((p) => p.id === id);
  if (!place) throw new ApiError(404, "Luogo sconosciuto");
  return place;
}

export interface Selection {
  province: Province;
  place: Place | null;
  basis: Basis;
  zone: string | null;
  placeIds: string[];
  officialIds: string[];
  civicIds: string[];
}

/** place ha la precedenza su province. null se non è stato chiesto nessuno dei due. */
export async function resolveSelection(places: Place[], params: URLSearchParams): Promise<Selection | null> {
  const placeId = params.get("place");
  const asked = params.get("province");
  if (!placeId && !asked) return null;
  const place = placeId ? await findPlace(places, placeId) : null;
  const province = (place?.provinceCode ?? asked) as Province;
  if (!Object.hasOwn(PROVINCE_LABEL, province)) throw new ApiError(400, "province: PO | PT | FI");

  const placeIds = place ? [place.id] : places.filter((p) => p.provinceCode === province).map((p) => p.id);
  const ids = async (text: string, value: string | string[]) =>
    (await rows<{ id: string }>(text, [value])).map((r) => r.id);
  let basis: Basis = place ? "comune" : "provincia";
  let officialIds = place
    ? await ids("SELECT id FROM stations WHERE tier = 'official' AND place_id = $1", place.id)
    : await ids("SELECT id FROM stations WHERE tier = 'official' AND province_code = $1", province);
  if (place && officialIds.length === 0) {
    basis = "zona";
    officialIds = await ids("SELECT id FROM stations WHERE tier = 'official' AND zone = $1", place.zone);
  }
  const civicIds = CIVIC
    ? await ids("SELECT id FROM stations WHERE tier = 'civic' AND place_id = ANY($1)", placeIds)
    : [];
  return { province, place, basis, zone: place?.zone ?? null, placeIds, officialIds, civicIds };
}

/** Giorni locali della finestra, dal più vecchio a oggi. */
export async function windowDays(window: WindowKey): Promise<string[]> {
  const result = await rows<{ day: string }>(
    `SELECT d::date AS day FROM generate_series(
       (now() AT TIME ZONE 'Europe/Rome')::date - $1::int + 1,
       (now() AT TIME ZONE 'Europe/Rome')::date, interval '1 day') AS d`,
    [WINDOWS[window]],
  );
  return result.map((r) => r.day);
}

const DAY_COLUMNS = `day_local AS day, mean_ugm3 AS mean, coverage_pct AS coverage,
                     sample_count AS samples, qc_status AS status`;

export const placeSeries = (placeId: string, tier: Tier, pollutant: Pollutant, from: string) =>
  rows<DayValue>(
    `SELECT ${DAY_COLUMNS} FROM daily_rollups
     WHERE place_id = $1 AND tier = $2 AND pollutant = $3 AND day_local >= $4 AND rule_version = $5
     ORDER BY day_local`,
    [placeId, tier, pollutant, from, RULE_VERSION],
  );

export async function lastRun(adapter: string): Promise<Run | null> {
  const [run] = await rows<Run>(
    `SELECT started_at AS "startedAt", status, http_status AS "httpStatus", message
     FROM adapter_runs WHERE adapter = $1 ORDER BY started_at DESC LIMIT 1`,
    [adapter],
  );
  return run ?? null;
}

type Base = Omit<Station, "pollutants" | "latest" | "today" | "series" | "lastAt" | "lastValue" | "lastFlags">;

/** Punti di misura con la loro serie per l'inquinante scelto, ordinati per distanza o per comune. */
export async function stations(ids: string[], pollutant: Pollutant, days: string[], place: Place | null): Promise<Station[]> {
  if (!ids.length) return [];
  const today = days[days.length - 1];
  const [base, measured, series, latest, last] = await Promise.all([
    rows<Base>(
      `SELECT s.id, s.tier, s.name, coalesce(p.name, initcap(s.comune), '') AS comune, s.station_type AS type,
              s.source, s.lat, s.lon,
              CASE WHEN $2::float8 IS NULL THEN NULL ELSE
                2 * 6371 * asin(sqrt(power(sin(radians(s.lat - $2) / 2), 2)
                  + cos(radians($2)) * cos(radians(s.lat)) * power(sin(radians(s.lon - $3) / 2), 2)))
              END AS "distanceKm"
       FROM stations s LEFT JOIN places p ON p.id = s.place_id
       WHERE s.id = ANY($1) ORDER BY "distanceKm" NULLS LAST, comune, s.name`,
      [ids, place?.lat ?? null, place?.lon ?? null],
    ),
    rows<{ id: string; pollutant: Pollutant }>(
      `SELECT DISTINCT station_id AS id, pollutant FROM station_rollups
       WHERE station_id = ANY($1) AND sample_count > 0`,
      [ids],
    ),
    rows<DayValue & { id: string }>(
      `SELECT station_id AS id, ${DAY_COLUMNS} FROM station_rollups
       WHERE station_id = ANY($1) AND pollutant = $2 AND day_local >= $3 AND rule_version = $4 ORDER BY day_local`,
      [ids, pollutant, days[0], RULE_VERSION],
    ),
    rows<DayValue & { id: string }>(
      `SELECT DISTINCT ON (station_id) station_id AS id, ${DAY_COLUMNS} FROM station_rollups
       WHERE station_id = ANY($1) AND pollutant = $2 AND rule_version = $3 AND qc_status = 'valid'
       ORDER BY station_id, day_local DESC`,
      [ids, pollutant, RULE_VERSION],
    ),
    rows<{ id: string; ts: Date; value: number; flags: string[] }>(
      `SELECT s.id, m.ts_utc AS ts, m.value_ugm3 AS value, m.qc_flags AS flags
       FROM unnest($1::text[]) AS s(id)
       CROSS JOIN LATERAL (SELECT ts_utc, value_ugm3, qc_flags FROM measurements
         WHERE station_id = s.id AND pollutant = $2 AND value_ugm3 IS NOT NULL
         ORDER BY ts_utc DESC LIMIT 1) m`,
      [ids, pollutant],
    ),
  ]);
  const strip = ({ id: _, ...value }: DayValue & { id: string }): DayValue => value;
  return base.map((s) => {
    const own = series.filter((d) => d.id === s.id).map(strip);
    const best = latest.find((d) => d.id === s.id);
    const point = last.find((m) => m.id === s.id);
    return {
      ...s,
      pollutants: measured.filter((m) => m.id === s.id).map((m) => m.pollutant),
      latest: best ? strip(best) : null,
      today: own.find((d) => d.day === today) ?? null,
      series: own,
      lastAt: point?.ts.toISOString() ?? null,
      lastValue: point?.value ?? null,
      lastFlags: point?.flags ?? [],
    };
  });
}
