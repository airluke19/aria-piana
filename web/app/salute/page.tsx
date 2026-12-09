"use client";
import { Status } from "@/components/ui";
import { useLive } from "@/components/useLive";
import { SOURCE_LABEL, fmtStamp, type Health } from "@/lib/domain";

function state(a: Health["adapters"][number]) {
  if (!a.lastRun) return "Mai eseguito";
  if (a.lastRun.status === "disabled") return "Disattivato";
  if (a.lastRun.status === "error") return "Errore";
  return a.stale ? "Fermo" : "Regolare";
}

export default function Salute() {
  const { data, updatedAt, error } = useLive<Health>("/api/health");
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Stato dei dati</h1>
      <div className="mt-2"><Status updatedAt={updatedAt} error={error} /></div>
      {data ? (
        <>
          <div className="surface mt-3 divide-y divide-hair">
            {data.adapters.map((a) => (
              <section key={a.adapter} className="grid gap-1 p-5 md:grid-cols-[14rem_1fr]">
                <div>
                  <h2 className="text-sm font-semibold">{SOURCE_LABEL[a.adapter]}</h2>
                  <p className={`text-sm ${state(a) === "Regolare" ? "text-muted" : "font-medium text-over"}`}>{state(a)}</p>
                </div>
                <div className="min-w-0 text-sm text-muted">
                  <p>
                    {a.lastRun ? `Ultimo tentativo ${fmtStamp(a.lastRun.startedAt)}` : "Nessun tentativo"}
                    {a.lastRun?.httpStatus ? ` · HTTP ${a.lastRun.httpStatus}` : ""}
                  </p>
                  <p>{a.lastSuccess ? `Ultimo esito positivo ${fmtStamp(a.lastSuccess)} · ${a.rows} righe` : "Nessun esito positivo"}</p>
                  {a.lastRun?.message ? <p className="break-words">{a.lastRun.message}</p> : null}
                </div>
              </section>
            ))}
          </div>
          <p className="surface mt-3 p-5 text-sm">
            circa {data.counts.measurements.toLocaleString("it-IT")} misure · {data.counts.official} stazioni ufficiali ·{" "}
            {data.counts.civic} nodi civici
            {data.counts.lastMeasurement ? ` · ultima misura ${fmtStamp(data.counts.lastMeasurement)}` : ""}
          </p>
        </>
      ) : (
        <div className="surface mt-3 p-5 text-sm text-muted">{error ?? "Lettura in corso"}</div>
      )}
    </>
  );
}
