import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

/**
 * Ensaio de restauração: prova que a cópia de segurança volta.
 *
 *   npm run db:ensaio
 *   npm run db:ensaio -- data/backups/cedimed-2026-10-28-18-11-10.json
 *
 * Sem argumento, usa a cópia mais recente de `data/backups`. Aceita o arquivo
 * solto (`.json`) ou compactado (`.json.gz`), que é o formato guardado na
 * nuvem — assim o ensaio exercita exatamente o arquivo que seria baixado no
 * dia do aperto.
 *
 * **Não toca no banco de verdade.** A restauração acontece num Postgres
 * descartável que nasce e morre dentro deste processo (PGlite), com as
 * migrações do projeto aplicadas do zero. Rodar isto não tem risco nenhum:
 * nada é lido nem escrito no Supabase.
 *
 * Por que existe, se já há teste de restauração na suíte: o teste usa dados
 * que ele mesmo inventa, com formato garantido. Este ensaio usa o arquivo
 * real, com os dados reais — é o que pega uma data que virou texto, um campo
 * novo que ninguém pôs na lista, um acento que se perdeu na gravação.
 */
const PASTA = "data/backups";

function copiaMaisRecente() {
  const arquivos = readdirSync(PASTA)
    .filter((nome) => nome.endsWith(".json") || nome.endsWith(".json.gz"))
    .sort();
  const escolhido = arquivos.at(-1);
  if (!escolhido) throw new Error(`Nenhuma cópia encontrada em ${PASTA}. Rode npm run db:backup.`);
  return join(PASTA, escolhido);
}

function lerCopia(caminho: string) {
  const bruto = readFileSync(caminho);
  const texto = caminho.endsWith(".gz") ? gunzipSync(bruto).toString("utf8") : bruto.toString("utf8");
  return JSON.parse(texto);
}

async function main() {
  const caminho = process.argv[2] ?? copiaMaisRecente();
  const copia = lerCopia(caminho);

  const linhas = Object.values(copia.tabelas as Record<string, unknown[]>).reduce(
    (total, t) => total + t.length,
    0,
  );
  console.log(`Arquivo:   ${caminho}`);
  console.log(`Gerado em: ${copia.geradoEm}`);
  console.log(`Migração:  ${copia.migracao ?? "(não registrada)"}`);
  console.log(`Linhas:    ${linhas}\n`);

  // Importado aqui dentro para o processo não abrir conexão com o banco real
  // só por carregar o arquivo: este ensaio nunca fala com o Supabase.
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const schema = await import("../schema");
  const { restoreDatabase, verifyRestore } = await import("../backup");

  console.log("Levantando um Postgres descartável e aplicando as migrações…");
  const pglite = new PGlite();
  const db = drizzle(pglite, { schema: { ...schema } });
  await migrate(db, { migrationsFolder: "./drizzle" });

  console.log("Restaurando a cópia…\n");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await restoreDatabase(db as any, copia);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const conferencia = await verifyRestore(db as any, copia);

  for (const t of conferencia.tabelas) {
    if (t.esperado === 0 && t.encontrado === 0) continue;
    const marca = t.esperado === t.encontrado ? "ok" : `DIVERGE (esperado ${t.esperado})`;
    console.log(`  ${t.nome.padEnd(18)} ${String(t.encontrado).padStart(5)}  ${marca}`);
  }

  await pglite.close();

  if (!conferencia.ok) {
    throw new Error(
      `A cópia NÃO volta inteira. Diverge em: ${conferencia.divergencias.map((d) => d.nome).join(", ")}`,
    );
  }
  console.log("\nA cópia volta inteira. O backup serve.");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\nEnsaio falhou:", (error as Error).message);
    process.exit(1);
  });
