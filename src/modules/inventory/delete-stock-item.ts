import { eq } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import { batches, medications, stockItems, stockMovements } from "@/db/schema";
import { deactivateMedicationIfEmpty } from "./medication-activation";

type Db = typeof Database;

export class StockItemNotFoundError extends Error {
  constructor() {
    super("Este registro não existe mais. Atualize a página.");
    this.name = "StockItemNotFoundError";
  }
}

export interface DeleteStockItemResult {
  medicationName: string;
  positionId: string;
  /** true quando o medicamento ficou sem estoque em qualquer posição e foi desativado. */
  medicationDeactivated: boolean;
}

/**
 * Exclui uma linha de estoque (um lote em uma posição) sem apagar o histórico:
 * - registra um ADJUSTMENT com a quantidade retirada;
 * - mantém lote e medicamento (referenciados pelas movimentações);
 * - desativa o medicamento se ele não tiver mais estoque em lugar nenhum.
 */
export async function deleteStockItem(
  database: Db,
  stockItemId: string,
  userId: string,
): Promise<DeleteStockItemResult> {
  return database.transaction(async (tx) => {
    const [item] = await tx
      .select({
        id: stockItems.id,
        quantity: stockItems.quantity,
        positionId: stockItems.positionId,
        batchId: stockItems.batchId,
        medicationId: medications.id,
        medicationName: medications.name,
      })
      .from(stockItems)
      .innerJoin(batches, eq(batches.id, stockItems.batchId))
      .innerJoin(medications, eq(medications.id, batches.medicationId))
      .where(eq(stockItems.id, stockItemId))
      .limit(1);
    if (!item) throw new StockItemNotFoundError();

    if (item.quantity > 0) {
      await tx.insert(stockMovements).values({
        type: "ADJUSTMENT",
        batchId: item.batchId,
        fromPositionId: item.positionId,
        quantity: item.quantity,
        reason: "Registro excluído",
        userId,
      });
    }

    await tx.delete(stockItems).where(eq(stockItems.id, item.id));

    const medicationDeactivated = await deactivateMedicationIfEmpty(tx, item.medicationId);

    return {
      medicationName: item.medicationName,
      positionId: item.positionId,
      medicationDeactivated,
    };
  });
}
