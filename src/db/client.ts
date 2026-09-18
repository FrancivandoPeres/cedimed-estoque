import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Variáveis que podem trazer a conexão do Postgres. A integração Supabase da
 * Vercel injeta `POSTGRES_URL`; localmente usamos `DATABASE_URL`.
 */
const URL_VARS = ["DATABASE_URL", "POSTGRES_URL", "SUPABASE_DATABASE_URL"] as const;

export function databaseUrl(): string {
  for (const name of URL_VARS) {
    const value = process.env[name];
    if (value) return value;
  }
  throw new Error(
    `Falta a conexão do banco. Defina ${URL_VARS[0]} (ou ${URL_VARS[1]}) com a URL do Postgres do Supabase.`,
  );
}

function createDb() {
  const client = postgres(databaseUrl(), {
    // O pooler de transação do Supabase (porta 6543) não aceita prepared statements.
    prepare: false,
    // Uma conexão por instância: funções serverless são muitas e efêmeras.
    max: Number(process.env.DATABASE_POOL_MAX ?? (process.env.NODE_ENV === "production" ? 1 : 5)),
    idle_timeout: 20,
    connect_timeout: 15,
    // O Postgres avisa "já existe, pulando" a cada migração; não é erro.
    onnotice: () => {},
  });
  return drizzle(client, { schema });
}

type Db = ReturnType<typeof createDb>;

// Reaproveita a conexão entre recarregamentos do servidor de desenvolvimento e
// entre invocações da mesma instância na Vercel.
const globalForDb = globalThis as unknown as { cedimedDb?: Db };

export const db: Db = globalForDb.cedimedDb ?? createDb();

globalForDb.cedimedDb = db;
