import { and, asc, eq, like } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import { batches, medications, positions, stockItems, stockMovements } from "@/db/schema";
import { formatIsoDate } from "@/lib/format";
import { INVENTORY_RULES } from "@/config/inventory";
import { cleanMedicationName, medicationSearchName, nextMedicationCode } from "./medication-name";
import type { RegisterStockField, RegisterStockInput } from "./register-schema";

type Db = typeof Database;

/** Violação de regra de negócio, associada ao campo do formulário que a causou. */
export class InventoryRuleError extends Error {
  constructor(
    readonly field: RegisterStockField,
    message: string,
  ) {
    super(message);
    this.name = "InventoryRuleError";
  }
}

export interface RegisterStockResult {
  stockItemId: string;
  positionCode: string;
  /** true quando o lote já estava na posição e a quantidade foi somada. */
  merged: boolean;
  medicationCode: string;
  /** true quando o produto foi cadastrado agora (código gerado). */
  createdMedication: boolean;
}


/**
 * Registra a entrada de um medicamento em uma posição, sem duplicar cadastros:
 * - produto é o escolhido na busca ou o de mesmo nome; produto novo recebe código automático;
 * - lote é identificado por medicamento + número do lote;
 * - se o lote já está na posição, a quantidade é somada.
 * Toda entrada gera uma movimentação ENTRY.
 */
export async function registerStock(
  database: Db,
  input: RegisterStockInput,
  userId: string,
): Promise<RegisterStockResult> {
  return database.transaction(async (tx) => {
    const position = await tx.query.positions.findFirst({
      where: eq(positions.id, input.positionId),
    });
    if (!position) throw new InventoryRuleError("positionId", "Posição não encontrada.");
    if (position.status !== "ACTIVE") {
      throw new InventoryRuleError("positionId", `A posição ${position.code} está bloqueada.`);
    }

    const medication = await resolveMedication(tx, input);

    let batch = await tx.query.batches.findFirst({
      where: and(
        eq(batches.medicationId, medication.id),
        eq(batches.batchNumber, input.batchNumber),
      ),
    });
    if (batch && batch.expiryDate !== input.expiryDate) {
      throw new InventoryRuleError(
        "expiryDate",
        `O lote ${input.batchNumber} já está cadastrado com validade ${formatIsoDate(batch.expiryDate)}.`,
      );
    }
    if (!batch) {
      [batch] = await tx
        .insert(batches)
        .values({
          medicationId: medication.id,
          batchNumber: input.batchNumber,
          expiryDate: input.expiryDate,
        })
        .returning();
    }

    const existing = await tx.query.stockItems.findFirst({
      where: and(eq(stockItems.batchId, batch.id), eq(stockItems.positionId, position.id)),
    });

    let stockItemId: string;
    if (existing) {
      await tx
        .update(stockItems)
        .set({
          quantity: existing.quantity + input.quantity,
          status: input.status,
          notes: input.notes ?? existing.notes,
        })
        .where(eq(stockItems.id, existing.id));
      stockItemId = existing.id;
    } else {
      const [created] = await tx
        .insert(stockItems)
        .values({
          batchId: batch.id,
          positionId: position.id,
          quantity: input.quantity,
          status: input.status,
          notes: input.notes,
        })
        .returning({ id: stockItems.id });
      stockItemId = created.id;
    }

    await tx.insert(stockMovements).values({
      type: "ENTRY",
      batchId: batch.id,
      toPositionId: position.id,
      quantity: input.quantity,
      userId,
    });

    return {
      stockItemId,
      positionCode: position.code,
      merged: Boolean(existing),
      medicationCode: medication.code,
      createdMedication: medication.created,
    };
  });
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Produto do cadastro, sem nunca duplicar:
 * 1. o produto escolhido na busca; ou
 * 2. um produto com o mesmo nome (ignorando acento, caixa e espaços) — vale o primeiro cadastrado; ou
 * 3. um produto novo, com o próximo código da sequência.
 */
async function resolveMedication(tx: Tx, input: RegisterStockInput) {
  const searchName = medicationSearchName(input.name);

  let medication = input.medicationId
    ? await tx.query.medications.findFirst({ where: eq(medications.id, input.medicationId) })
    : await tx.query.medications.findFirst({
        where: eq(medications.searchName, searchName),
        orderBy: asc(medications.createdAt),
      });

  if (input.medicationId && !medication) {
    throw new InventoryRuleError("name", "O produto escolhido não existe mais. Busque o nome de novo.");
  }

  if (medication) {
    if (!medication.active) {
      // Produto que tinha saído do estoque voltando a ser guardado.
      await tx.update(medications).set({ active: true }).where(eq(medications.id, medication.id));
    }
    return { ...medication, created: false };
  }

  const existingCodes = await tx
    .select({ code: medications.code })
    .from(medications)
    .where(like(medications.code, `${INVENTORY_RULES.medicationCode.prefix}%`));
  [medication] = await tx
    .insert(medications)
    .values({
      code: nextMedicationCode(existingCodes.map((row) => row.code)),
      name: cleanMedicationName(input.name),
      searchName,
    })
    .returning();
  return { ...medication, created: true };
}
