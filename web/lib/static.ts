import { WINDOWS, type WindowKey } from "./domain";

/**
 * Versione per GitHub Pages: al posto delle API ci sono file generati da scripts/snapshot.py.
 * Qui si fa quello che farebbe il server: scegliere il file, l'anno e la finestra.
 */
export const STATIC = process.env.NEXT_PUBLIC_STATIC === "1";
const BASE = process.env.NEXT_PUBLIC_BASE ?? "";

async function file(name: string, signal: AbortSignal) {
  const response = await fetch(`${BASE}/data/${name}.json`, { cache: "no-cache", signal });
  if (!response.ok) throw new Error(`risposta ${response.status}`);
  return response.json();
}

type Row = { day: string; placeId: string | null };

export async function staticRead(url: string, signal: AbortSignal): Promise<unknown> {
  const { pathname, searchParams } = new URL(url, "http://static");
  const view = pathname.split("/").pop()!;
  const place = searchParams.get("place");
  const province = searchParams.get("province");
  const key = place || province || "all";
  const pollutant = searchParams.get("pollutant") || "pm10";
  const window = (searchParams.get("window") || "30d") as WindowKey;

  if (view === "health") return file("health", signal);
  if (view === "exceedances") return file(`exceedances/${key}-${pollutant}`, signal);
  if (view === "compare") {
    const data = await file(`compare/${pollutant}`, signal);
    const days: string[] = data.days.slice(-WINDOWS[window]);
    const cut = (list: Row[]) => list.filter((d) => d.day >= days[0]);
    return {
      ...data, window, days,
      places: data.places.map((p: { official: Row[]; civic: Row[] }) => ({ ...p, official: cut(p.official), civic: cut(p.civic) })),
    };
  }
  if (view === "overview") {
    const data = await file(`overview/${key}-${pollutant}`, signal);
    const days: string[] = data.days.slice(-WINDOWS[window]);
    const year = Number(searchParams.get("year")) || data.year;
    return {
      ...data, window, days, year,
      summary: data.summaries[year] ?? [],
      stations: data.stations.map((s: { series: Row[] }) => ({ ...s, series: s.series.filter((d) => d.day >= days[0]) })),
    };
  }
  if (searchParams.get("type") === "documento") {
    const data = await file("documents", signal);
    const prefix = `it-${province?.toLowerCase()}-`;
    return { ...data, items: data.items.filter((d: Row) => (place ? d.placeId === place : d.placeId?.startsWith(prefix))) };
  }
  const data = await file(`timeline/${key}-${pollutant}`, signal);
  const year = searchParams.get("year");
  return { ...data, items: data.items.filter((d: Row) => !year || d.day.startsWith(year)) };
}
