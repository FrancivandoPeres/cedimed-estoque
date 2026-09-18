import { and, eq, gt } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import { batches, medications, stockItems } from "@/db/schema";

type Db = typeof Database;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Desativa o produto quando ele não tem mais estoque em nenhuma posição.
 * Ele volta a ficar ativo (com o mesmo código) na próxima entrada.
 */
export async function deactivateMedicationIfEmpty(tx: Tx, medicationId: string): Promise<boolean> {
  const remaining = await tx
    .select({ id: stockItems.id })
    .from(stockItems)
    .innerJoin(batches, eq(batches.id, stockItems.batchId))
    .where(and(eq(batches.medicationId, medicationId), gt(stockItems.quantity, 0)))
    .limit(1);

  if (remaining.length > 0) return false;

  await tx.update(medications).set({ active: false }).where(eq(medications.id, medicationId));
  return true;
}
