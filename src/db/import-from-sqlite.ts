import { createClient } from "@libsql/client";
import postgres from "postgres";
import { loadScriptEnv } from "./load-env";

/**
 * Leva os dados do banco SQLite antigo para o Postgres (Supabase), uma única vez.
 *
 *   npm run db:migrate            # cria as tabelas no Postgres
 *   npm run db:import-sqlite      # copia os dados
 *
 * Nada é apagado: o arquivo SQLite continua intacto e o script se recusa a
 * rodar se o Postgres já tiver dados, para não duplicar nem sobrescrever.
 */

/** Ordem de cópia: uma tabela só entra depois daquelas de quem ela depende. */
const TABLES = [
  { name: "users", booleans: ["active"], dates: ["created_at", "updated_at"] },
  { name: "warehouses", booleans: ["active"], dates: ["created_at", "updated_at"] },
  { name: "corridors", booleans: [], dates: ["created_at", "updated_at"] },
  { name: "levels", booleans: [], dates: ["created_at", "updated_at"] },
  { name: "positions", booleans: [], dates: ["created_at", "updated_at"] },
  { name: "medications", booleans: ["active"], dates: ["created_at", "updated_at"] },
  { name: "batches", booleans: [], dates: ["created_at", "updated_at"] },
  { name: "stock_items", booleans: [], dates: ["created_at", "updated_at"] },
  { name: "stock_movements", booleans: [], dates: ["created_at"] },
  {
    name: "release_requests",
    booleans: [],
    dates: ["created_at", "updated_at", "decided_at"],
  },
] as const;

const CHUNK = 250;

/** O SQLite guardava as datas como segundos desde 1970 e os sim/não como 0 e 1. */
function convert(
  row: Record<string, unknown>,
  booleans: readonly string[],
  dates: readonly string[],
) {
  const out: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(row)) {
    const value = typeof raw === "bigint" ? Number(raw) : raw;
    if (value === null || value === undefined) {
      out[key] = null;
    } else if (booleans.includes(key)) {
      out[key] = Number(value) !== 0;
    } else if (dates.includes(key)) {
      out[key] = new Date(Number(value) * 1000);
    } else {
      out[key] = value;
    }
  }
  return out;
}

async function main() {
  loadScriptEnv();

  const source = process.env.SQLITE_URL ?? "file:./data/cedimed.db";
  const target = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (!target) throw new Error("Defina DATABASE_URL com a conexão do Postgres (Supabase).");
  if (target.startsWith("file:")) throw new Error("DATABASE_URL ainda aponta para o SQLite.");

  const sqlite = createClient({ url: source });
  const sql = postgres(target, { prepare: false, max: 1 });

  try {
    // Nada é sobrescrito: se já houver dados no destino, o script para aqui.
    const ocupadas: string[] = [];
    for (const { name } of TABLES) {
      const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from ${sql(name)}`;
      if (n > 0) ocupadas.push(`${name} (${n})`);
    }
    if (ocupadas.length > 0 && !process.argv.includes("--force")) {
      throw new Error(
        `O Postgres já tem dados em: ${ocupadas.join(", ")}. ` +
          "Confira antes de continuar; use --force só se tiver certeza.",
      );
    }

    const copiadas: string[] = [];

    // Tudo numa transação: ou a base inteira entra, ou nada entra.
    await sql.begin(async (tx) => {
      for (const { name, booleans, dates } of TABLES) {
        const result = await sqlite.execute(`select * from ${name}`);
        const rows = result.rows.map((row) =>
          convert(row as unknown as Record<string, unknown>, booleans, dates),
        );
        if (rows.length === 0) {
          copiadas.push(`${name}: 0`);
          continue;
        }
        const columns = Object.keys(rows[0]);
        for (let i = 0; i < rows.length; i += CHUNK) {
          const chunk = rows.slice(i, i + CHUNK);
          await tx`insert into ${tx(name)} ${tx(chunk, ...columns)}`;
        }
        copiadas.push(`${name}: ${rows.length}`);
      }
    });

    // Confere o que chegou do outro lado.
    console.log("Copiado para o Postgres:");
    for (const { name } of TABLES) {
      const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from ${sql(name)}`;
      const esperado = copiadas.find((linha) => linha.startsWith(`${name}:`));
      console.log(`  ${name.padEnd(18)} ${n}  (origem ${esperado?.split(": ")[1]})`);
    }
    console.log("\nO arquivo SQLite não foi alterado.");
  } finally {
    sqlite.close();
    await sql.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
