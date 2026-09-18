import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export const DEFAULT_DATABASE_URL = "file:./data/cedimed.db";

function createDb() {
  const client = createClient({
    url: process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL,
    authToken: process.env.DATABASE_AUTH_TOKEN,
  });
  return drizzle(client, { schema });
}

type Db = ReturnType<typeof createDb>;

// Reaproveita a conexão entre recarregamentos do servidor de desenvolvimento.
const globalForDb = globalThis as unknown as { cedimedDb?: Db };

export const db: Db = globalForDb.cedimedDb ?? createDb();

if (process.env.NODE_ENV !== "production") globalForDb.cedimedDb = db;
