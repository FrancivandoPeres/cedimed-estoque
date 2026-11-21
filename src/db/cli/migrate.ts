import { loadScriptEnv } from "./load-env";

async function main() {
  loadScriptEnv();
  // Importação dinâmica: a conexão só é criada depois que as variáveis foram carregadas.
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { db } = await import("../client");

  await migrate(db, { migrationsFolder: "./drizzle" });

  // Ajustes de dados que dependem de código (não cabem em SQL puro). Idempotentes.
  const { backfillMedicationSearchNames } = await import("@/modules/inventory/medication-maintenance");
  const filled = await backfillMedicationSearchNames(db);

  console.log(
    `Migrações aplicadas${filled ? ` (${filled} produto(s) atualizado(s))` : ""}. Nenhum dado existente foi removido.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
