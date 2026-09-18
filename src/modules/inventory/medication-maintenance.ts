import { and, asc, eq, isNull } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import { batches, medications, stockItems, stockMovements } from "@/db/schema";
import { medicationSearchName } from "./medication-name";

type Db = typeof Database;

/** Preenche a chave de comparação dos produtos cadastrados antes dela existir. Idempotente. */
export async function backfillMedicationSearchNames(database: Db): Promise<number> {
  const pending = await database
    .select({ id: medications.id, name: medications.name })
    .from(medications)
    .where(isNull(medications.searchName));
  for (const row of pending) {
    await database
      .update(medications)
      .set({ searchName: medicationSearchName(row.name) })
      .where(eq(medications.id, row.id));
  }
  return pending.length;
}

export interface DuplicateGroup {
  keeper: { id: string; code: string; name: string };
  duplicates: { id: string; code: string; name: string }[];
}

/** Produtos com o mesmo nome (após normalização). O primeiro cadastrado é o que vale. */
export async function findDuplicateMedications(database: Db): Promise<DuplicateGroup[]> {
  const rows = await database
    .select({
      id: medications.id,
      code: medications.code,
      name: medications.name,
      searchName: medications.searchName,
    })
    .from(medications)
    .orderBy(asc(medications.createdAt), asc(medications.code));

  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = row.searchName ?? medicationSearchName(row.name);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  return [...groups.values()]
    .filter((group) => group.length > 1)
    .map(([keeper, ...duplicates]) => ({
      keeper: { id: keeper.id, code: keeper.code, name: keeper.name },
      duplicates: duplicates.map(({ id, code, name }) => ({ id, code, name })),
    }));
}

export class MergeConflictError extends Error {}

/**
 * Junta um produto duplicado ao primeiro cadastro sem perder estoque nem histórico:
 * lotes passam para o produto que vale; lote de mesmo número é unificado
 * (somando quantidades na mesma posição); o cadastro duplicado é removido.
 */
export async function mergeMedicationInto(
  database: Db,
  keeperId: string,
  duplicateId: string,
): Promise<{ movedBatches: number; mergedBatches: number }> {
  return database.transaction(async (tx) => {
    const duplicateBatches = await tx.select().from(batches).where(eq(batches.medicationId, duplicateId));
    let movedBatches = 0;
    let mergedBatches = 0;

    for (const batch of duplicateBatches) {
      const [twin] = await tx
        .select()
        .from(batches)
        .where(and(eq(batches.medicationId, keeperId), eq(batches.batchNumber, batch.batchNumber)));

      if (!twin) {
        await tx.update(batches).set({ medicationId: keeperId }).where(eq(batches.id, batch.id));
        movedBatches++;
        continue;
      }

      if (twin.expiryDate !== batch.expiryDate) {
        throw new MergeConflictError(
          `Lote ${batch.batchNumber} existe nos dois cadastros com validades diferentes (${twin.expiryDate} e ${batch.expiryDate}). Corrija manualmente.`,
        );
      }

      const items = await tx.select().from(stockItems).where(eq(stockItems.batchId, batch.id));
      for (const item of items) {
        const [same] = await tx
          .select()
          .from(stockItems)
          .where(and(eq(stockItems.batchId, twin.id), eq(stockItems.positionId, item.positionId)));
        if (same) {
          await tx
            .update(stockItems)
            .set({ quantity: same.quantity + item.quantity })
            .where(eq(stockItems.id, same.id));
          await tx.delete(stockItems).where(eq(stockItems.id, item.id));
        } else {
          await tx.update(stockItems).set({ batchId: twin.id }).where(eq(stockItems.id, item.id));
        }
      }
      await tx.update(stockMovements).set({ batchId: twin.id }).where(eq(stockMovements.batchId, batch.id));
      await tx.delete(batches).where(eq(batches.id, batch.id));
      mergedBatches++;
    }

    const [stillStocked] = await tx
      .select({ id: stockItems.id })
      .from(stockItems)
      .innerJoin(batches, eq(batches.id, stockItems.batchId))
      .where(eq(batches.medicationId, keeperId))
      .limit(1);
    if (stillStocked) {
      await tx.update(medications).set({ active: true }).where(eq(medications.id, keeperId));
    }

    await tx.delete(medications).where(eq(medications.id, duplicateId));
    return { movedBatches, mergedBatches };
  });
}
