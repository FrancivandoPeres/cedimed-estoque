import { loadScriptEnv } from "./load-env";

/**
 * Encontra produtos cadastrados em duplicidade (mesmo nome com códigos diferentes)
 * e junta cada duplicata ao primeiro cadastro.
 *
 *   npm run db:merge-duplicates             → só mostra o que seria feito
 *   npm run db:merge-duplicates -- --aplicar → executa
 */
async function main() {
  loadScriptEnv();
  const apply = process.argv.includes("--aplicar");
  const { db } = await import("../client");
  const { backfillMedicationSearchNames, findDuplicateMedications, mergeMedicationInto } =
    await import("@/modules/inventory/medication-maintenance");

  await backfillMedicationSearchNames(db);
  const groups = await findDuplicateMedications(db);

  if (groups.length === 0) {
    console.log("Nenhum produto duplicado encontrado.");
    return;
  }

  for (const { keeper, duplicates } of groups) {
    console.log(`\n"${keeper.name}": vale o primeiro cadastro ${keeper.code}`);
    for (const duplicate of duplicates) {
      if (!apply) {
        console.log(`  ${duplicate.code} ("${duplicate.name}") seria juntado a ${keeper.code}`);
        continue;
      }
      try {
        const result = await mergeMedicationInto(db, keeper.id, duplicate.id);
        console.log(
          `  ${duplicate.code} juntado a ${keeper.code}: ${result.movedBatches} lote(s) transferido(s), ${result.mergedBatches} unificado(s). Cadastro ${duplicate.code} removido.`,
        );
      } catch (error) {
        console.error(`  ${duplicate.code} NÃO foi juntado: ${(error as Error).message}`);
      }
    }
  }

  if (!apply) console.log("\nNada foi alterado. Rode com --aplicar para executar.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
