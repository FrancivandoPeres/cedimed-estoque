import { and, eq, gte, sql } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import {
  batches,
  medications,
  positions,
  type StockItemStatus,
  stockItems,
  stockMovements,
} from "@/db/schema";
import { StockItemNotFoundError } from "./delete-stock-item";
import { deactivateMedicationIfEmpty } from "./medication-activation";
import type { WithdrawStockInput } from "./withdraw-schema";

type Db = typeof Database;

/** Pedido maior que o saldo da posição (inclusive quando outra pessoa retirou antes). */
export class InsufficientStockError extends Error {
  constructor(
    readonly positionCode: string,
    readonly available: number,
  ) {
    super(
      available > 0
        ? `A quantidade informada é maior que o estoque disponível na posição ${positionCode}. Restam ${available} unidades.`
        : `A quantidade informada é maior que o estoque disponível na posição ${positionCode}. Não há mais unidades nesta posição.`,
    );
    this.name = "InsufficientStockError";
  }
}

/** Lote que não está disponível (em quarentena ou bloqueado) não pode ter saída. */
export class UnavailableStockError extends Error {
  constructor(
    readonly positionCode: string,
    readonly status: StockItemStatus,
  ) {
    super(
      `O lote em ${positionCode} está ${status === "QUARANTINE" ? "em quarentena" : "bloqueado"} e não pode ter saída. Verifique a situação do lote antes de separar.`,
    );
    this.name = "UnavailableStockError";
  }
}

/** Uma saída trata de um único medicamento (posições diferentes do mesmo produto). */
export class MixedMedicationError extends Error {
  constructor() {
    super("Todas as posições de uma saída devem ser do mesmo medicamento.");
    this.name = "MixedMedicationError";
  }
}

export interface WithdrawnLine {
  stockItemId: string;
  positionCode: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
}

export interface WithdrawStockResult {
  medicationName: string;
  medicationCode: string;
  /** Soma retirada de todas as posições. */
  quantity: number;
  lines: WithdrawnLine[];
  /** true quando o produto ficou sem estoque em qualquer posição. */
  medicationDeactivated: boolean;
}

/**
 * Registra a saída (separação) de unidades de uma ou mais posições.
 *
 * Cada posição é baixada com um UPDATE condicional (`quantidade >= retirada`), então
 * duas saídas simultâneas nunca deixam o estoque negativo: a segunda não encontra
 * saldo e é recusada. Tudo acontece em uma transação — se uma posição falhar,
 * nenhuma outra é alterada. Cada posição gera a sua própria movimentação EXIT.
 */
export async function withdrawStock(
  database: Db,
  input: WithdrawStockInput,
  userId: string,
): Promise<WithdrawStockResult> {
  return database.transaction(async (tx) => {
    const lines: WithdrawnLine[] = [];
    let medicationId = "";
    let medicationName = "";
    let medicationCode = "";

    for (const requested of input.lines) {
      const [item] = await tx
        .select({
          id: stockItems.id,
          status: stockItems.status,
          batchId: stockItems.batchId,
          batchNumber: batches.batchNumber,
          expiryDate: batches.expiryDate,
          positionId: stockItems.positionId,
          positionCode: positions.code,
          medicationId: medications.id,
          medicationName: medications.name,
          medicationCode: medications.code,
        })
        .from(stockItems)
        .innerJoin(batches, eq(batches.id, stockItems.batchId))
        .innerJoin(medications, eq(medications.id, batches.medicationId))
        .innerJoin(positions, eq(positions.id, stockItems.positionId))
        .where(eq(stockItems.id, requested.stockItemId))
        .limit(1);
      if (!item) throw new StockItemNotFoundError();

      if (medicationId && medicationId !== item.medicationId) throw new MixedMedicationError();
      // Só sai o que está disponível: quarentena e bloqueado ficam retidos.
      if (item.status !== "AVAILABLE") throw new UnavailableStockError(item.positionCode, item.status);
      medicationId = item.medicationId;
      medicationName = item.medicationName;
      medicationCode = item.medicationCode;

      // Só desconta se o saldo ainda cobrir a retirada: a checagem é a própria gravação.
      const [updated] = await tx
        .update(stockItems)
        .set({ quantity: sql`${stockItems.quantity} - ${requested.quantity}` })
        .where(and(eq(stockItems.id, item.id), gte(stockItems.quantity, requested.quantity)))
        .returning({ quantity: stockItems.quantity });

      if (!updated) {
        const [current] = await tx
          .select({ quantity: stockItems.quantity })
          .from(stockItems)
          .where(eq(stockItems.id, item.id));
        throw new InsufficientStockError(item.positionCode, current?.quantity ?? 0);
      }

      const quantityBefore = updated.quantity + requested.quantity;

      await tx.insert(stockMovements).values({
        type: "EXIT",
        batchId: item.batchId,
        fromPositionId: item.positionId,
        quantity: requested.quantity,
        quantityBefore,
        quantityAfter: updated.quantity,
        reason: input.reason,
        userId,
      });

      lines.push({
        stockItemId: item.id,
        positionCode: item.positionCode,
        batchNumber: item.batchNumber,
        expiryDate: item.expiryDate,
        quantity: requested.quantity,
        quantityBefore,
        quantityAfter: updated.quantity,
      });
    }

    return {
      medicationName,
      medicationCode,
      quantity: lines.reduce((sum, line) => sum + line.quantity, 0),
      lines,
      medicationDeactivated: await deactivateMedicationIfEmpty(tx, medicationId),
    };
  });
}
