import "server-only";
import { POLLUTANTS, WINDOWS, type Pollutant, type WindowKey } from "./domain";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiError) return json({ error: err.message }, err.status);
    console.error(err);
    return json({ error: "Database non disponibile o errore interno" }, 503);
  }
}

export function pollutantParam(params: URLSearchParams): Pollutant {
  const value = params.get("pollutant") || "pm10";
  if (!POLLUTANTS.includes(value as Pollutant)) throw new ApiError(400, "pollutant: pm10 | pm25 | no2");
  return value as Pollutant;
}

export function windowParam(params: URLSearchParams): WindowKey {
  const value = params.get("window") || "30d";
  if (!Object.hasOwn(WINDOWS, value)) throw new ApiError(400, "window: 7d | 30d | 90d | 365d");
  return value as WindowKey;
}
