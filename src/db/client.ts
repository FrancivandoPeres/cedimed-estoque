import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

/**
 * Conexão com o Postgres do Supabase.
 *
 * O driver é o `pg`, e não o `postgres-js`, por um motivo concreto: o
 * `postgres-js` manda várias consultas simultâneas pela mesma conexão
 * (pipelining). Isso não funciona com o pooler de transação do Supabase, que
 * entrega uma conexão do servidor por transação — as consultas se atropelam e
 * a página trava até o banco cancelar por tempo esgotado. O `pg` enfileira:
 * uma conexão carrega uma consulta por vez e as demais esperam a vez.
 */

/**
 * Variáveis que podem trazer a conexão. A integração Supabase da Vercel injeta
 * `POSTGRES_URL`; localmente aceitamos também `DATABASE_URL`.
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
  const url = new URL(databaseUrl());
  // O `sslmode` da URL faria o `pg` exigir um certificado assinado por uma
  // autoridade pública, que o pooler do Supabase não usa. A conexão continua
  // criptografada; o que não fazemos é conferir o certificado do servidor.
  //
  // A exceção é `sslmode=disable`, escrito de propósito na URL: só o banco de
  // ensaio local (uma cópia dos dados rodando nesta máquina) usa, porque ele
  // não fala SSL. O Supabase nunca recebe esse valor.
  const semSsl = url.searchParams.get("sslmode") === "disable";
  url.searchParams.delete("sslmode");

  const pool = new Pool({
    connectionString: url.toString(),
    ssl: semSsl ? false : { rejectUnauthorized: false },
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 15_000,
  });

  // Uma conexão que cai sozinha (o pooler recicla) não pode derrubar o processo.
  pool.on("error", (error) => {
    console.error("Conexão com o banco caiu:", error.message);
  });

  return drizzle(pool, { schema });
}

type Db = ReturnType<typeof createDb>;

// Reaproveita a conexão entre recarregamentos do servidor de desenvolvimento e
// entre invocações da mesma instância na Vercel.
const globalForDb = globalThis as unknown as { cedimedDb?: Db };

export const db: Db = globalForDb.cedimedDb ?? createDb();

globalForDb.cedimedDb = db;
