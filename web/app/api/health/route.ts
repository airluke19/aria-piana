import { handle, json } from "@/lib/api";
import { rows } from "@/lib/db";
import { lastRun } from "@/lib/queries";
import type { Health } from "@/lib/domain";

export const dynamic = "force-dynamic";

// Oltre questi minuti senza un esito positivo la sorgente è "ferma".
const STALE_MINUTES: Record<string, number> = {
  arpat: 150, arpat_validato: 2200, sensorcommunity: 30, openmeteo: 150,
};

export function GET() {
  return handle(async () => {
    const adapters = await Promise.all(
      Object.entries(STALE_MINUTES).map(async ([adapter, minutes]) => {
        const run = await lastRun(adapter);
        const [ok] = await rows<{ at: Date; rows: number }>(
          `SELECT started_at AS at, rows_written AS rows FROM adapter_runs
           WHERE adapter = $1 AND status = 'ok' ORDER BY started_at DESC LIMIT 1`,
          [adapter],
        );
        return {
          adapter,
          lastRun: run,
          lastSuccess: ok?.at.toISOString() ?? null,
          rows: ok?.rows ?? null,
          stale: run?.status !== "disabled" && (!ok || Date.now() - ok.at.getTime() > minutes * 60_000),
        };
      }),
    );
    const [counts] = await rows<Health["counts"]>(
      `SELECT (SELECT count(*)::int FROM measurements) AS measurements,
              (SELECT count(*)::int FROM stations WHERE tier = 'official') AS official,
              (SELECT count(*)::int FROM stations WHERE tier = 'civic') AS civic,
              (SELECT max(ts_utc) FROM measurements) AS "lastMeasurement"`,
    );
    const body: Health = { ok: true, generatedAt: new Date().toISOString(), adapters, counts };
    return json(body);
  });
}
