import "server-only";
import { and, asc, eq, gt, lte, sql } from "drizzle-orm";
import { INVENTORY_RULES } from "@/modules/inventory/inventory-rules";
import { db } from "@/db/client";
import { batches, medications, positions, type StockItemStatus, stockItems } from "@/db/schema";
import { expiryThresholds } from "@/modules/inventory/expiry";
import { ordenarPorUrgencia } from "@/modules/inventory/expiry-order";

/**
 * Os dois alertas do painel — validade e estoque baixo — em um só lugar,
 * porque o painel mostra o começo da lista e a tela própria mostra tudo.
 * A mesma consulta serve aos dois: muda só o limite.
 */

/** Lote em estoque já dentro da faixa de atenção da validade (ou vencido). */
export interface ExpiringStock {
  stockItemId: string;
  medicationId: string;
  medicationName: string;
  medicationCode: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  positionCode: string;
  positionSector: string | null;
  status: StockItemStatus;
}

/** Medicamento ativo abaixo do estoque mínimo. */
export interface LowStockAlert {
  medicationId: string;
  name: string;
  code: string;
  units: number;
  minStock: number;
}

const inStock = gt(stockItems.quantity, 0);

/** Do que vence primeiro para o que vence depois. `limit` corta a lista do painel. */
export async function listExpiringStock(
  limit?: number,
  now: Date = new Date(),
): Promise<ExpiringStock[]> {
  const { attentionLimit } = expiryThresholds(now);

  const linhas = await db
    .select({
      stockItemId: stockItems.id,
      medicationId: medications.id,
      medicationName: medications.name,
      medicationCode: medications.code,
      batchNumber: batches.batchNumber,
      expiryDate: batches.expiryDate,
      quantity: stockItems.quantity,
      positionCode: positions.code,
      positionSector: positions.sector,
      status: stockItems.status,
    })
    .from(stockItems)
    .innerJoin(batches, eq(batches.id, stockItems.batchId))
    .innerJoin(medications, eq(medications.id, batches.medicationId))
    .innerJoin(positions, eq(positions.id, stockItems.positionId))
    .where(and(inStock, lte(batches.expiryDate, attentionLimit)))
    .orderBy(asc(batches.expiryDate), asc(medications.name));

  /**
   * A prioridade é decidida aqui, e não no SQL, porque depende da data de
   * hoje — e o corte do painel vem depois dela de propósito: cortar antes
   * entregaria os sete primeiros por data, que é justamente a ordem errada.
   * A faixa de atenção limita a consulta a algumas dezenas de linhas, então
   * ordenar em memória não custa nada.
   */
  const ordenadas = ordenarPorUrgencia(linhas, now);
  return limit === undefined ? ordenadas : ordenadas.slice(0, limit);
}

const unitsByMedication = db
  .select({
    medicationId: batches.medicationId,
    units: sql<number>`sum(${stockItems.quantity})`.as("units"),
  })
  .from(stockItems)
  .innerJoin(batches, eq(batches.id, stockItems.batchId))
  .groupBy(batches.medicationId)
  .as("units_by_medication");

const effectiveMin = sql<number>`coalesce(${medications.minStock}, ${INVENTORY_RULES.defaultMinStock})`;
const medicationUnits = sql<number>`coalesce(${unitsByMedication.units}, 0)`;

/**
 * Quem está mais perto de faltar aparece primeiro: a ordem é a fração do
 * mínimo que ainda resta, não o número solto — 0 de 20 é mais grave do que
 * 80 de 100, mesmo sendo um número menor.
 */
export async function listLowStock(
  limit?: number,
): Promise<{ items: LowStockAlert[]; total: number }> {
  const query = db
    .select({
      medicationId: medications.id,
      name: medications.name,
      code: medications.code,
      units: medicationUnits,
      minStock: effectiveMin,
      total: sql<number>`count(*) over ()`,
    })
    .from(medications)
    .leftJoin(unitsByMedication, eq(unitsByMedication.medicationId, medications.id))
    .where(and(eq(medications.active, true), sql`${medicationUnits} < ${effectiveMin}`))
    .orderBy(
      sql`${medicationUnits}::float8 / greatest(${effectiveMin}, 1)`,
      asc(medicationUnits),
      asc(medications.name),
    );

  const rows = await (limit === undefined ? query : query.limit(limit));

  return {
    total: Number(rows[0]?.total ?? 0),
    items: rows.map((row) => ({
      medicationId: row.medicationId,
      name: row.name,
      code: row.code,
      units: Number(row.units),
      minStock: Number(row.minStock),
    })),
  };
}
