import { and, asc, eq, like } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import {
  batches,
  invoices,
  medications,
  positions,
  stockItems,
  stockMovements,
  suppliers,
} from "@/db/schema";
import { cleanSupplierName, supplierSearchName } from "@/modules/suppliers/name";
import { formatIsoDate } from "@/lib/format";
import { INVENTORY_RULES } from "@/modules/inventory/inventory-rules";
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
    const supplier = await resolveSupplier(tx, input);
    const invoice = await resolveInvoice(tx, input, supplier.id);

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
          supplierId: supplier.id,
          invoiceId: invoice.id,
        })
        .returning();
    } else if (!batch.supplierId || !batch.invoiceId) {
      // Lote cadastrado antes da origem existir: a entrada de agora diz de onde veio.
      await tx
        .update(batches)
        .set({
          supplierId: batch.supplierId ?? supplier.id,
          invoiceId: batch.invoiceId ?? invoice.id,
        })
        .where(eq(batches.id, batch.id));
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
 * Fornecedor da remessa. O CNPJ é a identidade: encontra o cadastro existente
 * ou cria um novo. O nome do cadastro não é sobrescrito — quem já está no
 * sistema continua com a grafia registrada, e uma digitação diferente na
 * entrada de hoje não renomeia a empresa para trás no histórico.
 */
async function resolveSupplier(tx: Tx, input: RegisterStockInput) {
  const existing = await tx.query.suppliers.findFirst({
    where: eq(suppliers.cnpj, input.supplierCnpj),
  });
  if (existing) {
    if (!existing.active) {
      await tx.update(suppliers).set({ active: true }).where(eq(suppliers.id, existing.id));
    }
    return existing;
  }

  const [created] = await tx
    .insert(suppliers)
    .values({
      cnpj: input.supplierCnpj,
      name: cleanSupplierName(input.supplierName),
      searchName: supplierSearchName(input.supplierName),
    })
    .returning();
  return created;
}

/**
 * Nota fiscal da remessa. Uma nota traz vários medicamentos: o segundo item
 * encontra a nota que já existe em vez de criar uma repetida. A identidade é
 * número + série dentro do fornecedor — duas distribuidoras emitem notas com o
 * mesmo número sem conflito.
 */
async function resolveInvoice(tx: Tx, input: RegisterStockInput, supplierId: string) {
  const existing = await tx.query.invoices.findFirst({
    where: and(
      eq(invoices.supplierId, supplierId),
      eq(invoices.number, input.invoiceNumber),
      eq(invoices.series, input.invoiceSeries),
    ),
  });
  if (existing) return existing;

  const [created] = await tx
    .insert(invoices)
    .values({
      supplierId,
      number: input.invoiceNumber,
      series: input.invoiceSeries,
    })
    .returning();
  return created;
}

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
