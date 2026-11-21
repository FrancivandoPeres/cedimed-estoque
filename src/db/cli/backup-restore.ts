import { readFileSync } from "node:fs";
import { loadScriptEnv } from "./load-env";

/**
 * Devolve uma cópia de segurança ao banco e confere o que voltou.
 *
 *   npm run db:restore -- data/backups/cedimed-2026-10-15-00-22-06.json
 *   npm run db:restore -- <arquivo> --substituir
 *
 * Sem `--substituir`, o banco precisa estar vazio: restaurar por cima de
 * estoque em uso apagaria o que está lá. Antes de restaurar, aplique as
 * migrações até a versão anotada no arquivo.
 *
 * Rode isto de tempos em tempos contra um banco descartável, mesmo sem
 * precisar: cópia que ninguém restaurou não é cópia, é esperança.
 */
async function main() {
  loadScriptEnv();

  const caminho = process.argv[2];
  const substituir = process.argv.includes("--substituir");
  if (!caminho) {
    throw new Error("Informe o arquivo: npm run db:restore -- data/backups/arquivo.json");
  }

  const { db } = await import("../client");
  const { restoreDatabase, verifyRestore, wipeDatabase } = await import("../backup");

  const copia = JSON.parse(readFileSync(caminho, "utf8"));
  console.log(`Arquivo de ${copia.geradoEm}, migração ${copia.migracao ?? "(não registrada)"}.\n`);

  if (substituir) {
    console.log("Esvaziando o banco antes de restaurar…");
    await wipeDatabase(db);
  }

  await restoreDatabase(db, copia);

  const conferencia = await verifyRestore(db, copia);
  for (const t of conferencia.tabelas) {
    if (t.esperado === 0 && t.encontrado === 0) continue;
    const marca = t.esperado === t.encontrado ? "ok" : "DIVERGE";
    console.log(`  ${t.nome.padEnd(18)} ${String(t.encontrado).padStart(5)}  ${marca}`);
  }

  if (!conferencia.ok) {
    throw new Error(
      `Restauração incompleta em: ${conferencia.divergencias.map((d) => d.nome).join(", ")}`,
    );
  }
  console.log("\nTudo confere com o arquivo.");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Restauração falhou:", (error as Error).message);
    process.exit(1);
  });
