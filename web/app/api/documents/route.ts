import { createHash, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { ApiError, handle, json } from "@/lib/api";
import { rows } from "@/lib/db";

export const dynamic = "force-dynamic";

const MAX_BODY = 16_384;
const digest = (s: string) => createHash("sha256").update(s).digest();

function authorize(request: NextRequest) {
  const token = process.env.ADMIN_TOKEN ?? "";
  if (token.length < 16) throw new ApiError(503, "ADMIN_TOKEN non configurato (minimo 16 caratteri)");
  const given = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  if (!timingSafeEqual(digest(given), digest(token))) throw new ApiError(401, "Token non valido");
}

function text(body: Record<string, unknown>, key: string, max: number): string {
  const value = body[key];
  if (typeof value !== "string" || !value.trim() || value.length > max || value.includes("\0")) {
    throw new ApiError(400, `${key}: testo obbligatorio, massimo ${max} caratteri`);
  }
  return value.trim();
}

export function POST(request: NextRequest) {
  return handle(async () => {
    authorize(request);
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) throw new ApiError(413, "Corpo troppo grande");
    const raw = await request.text();
    if (raw.length > MAX_BODY) throw new ApiError(413, "Corpo troppo grande");
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new ApiError(400, "JSON non valido");
    }
    if (!body || typeof body !== "object") throw new ApiError(400, "Atteso un oggetto JSON");

    const date = text(body, "doc_date", 10);
    const parsed = new Date(`${date}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || !parsed.toISOString().startsWith(date)) {
      throw new ApiError(400, "doc_date: AAAA-MM-GG");
    }
    const url = text(body, "source_url", 500);
    if (!URL.canParse(url) || !["http:", "https:"].includes(new URL(url).protocol)) {
      throw new ApiError(400, "source_url: indirizzo http(s)");
    }
    const placeId = text(body, "place_id", 64);
    const [place] = await rows("SELECT 1 FROM places WHERE id = $1", [placeId]);
    if (!place) throw new ApiError(400, "place_id sconosciuto");

    const [created] = await rows<{ id: string }>(
      `INSERT INTO civic_documents (place_id, doc_date, doc_type, title, summary, source_url)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [placeId, date, text(body, "doc_type", 40), text(body, "title", 200), text(body, "summary", 2000), url],
    );
    return json({ id: created.id }, 201);
  });
}
