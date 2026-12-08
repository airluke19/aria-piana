import "server-only";
import { Pool, types } from "pg";

types.setTypeParser(1082, (v) => v); // date: resta 'YYYY-MM-DD', senza fusi

const globalPool = globalThis as unknown as { ariaPool?: Pool };

export const pool =
  globalPool.ariaPool ?? (globalPool.ariaPool = new Pool({ max: 5, connectionTimeoutMillis: 5000 }));

export async function rows<T>(text: string, values: unknown[] = []): Promise<T[]> {
  return (await pool.query(text, values)).rows as T[];
}
