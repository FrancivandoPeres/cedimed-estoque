import "server-only";
import { and, asc, count, countDistinct, eq, gt, lte, sql } from "drizzle-orm";
import { INVENTORY_RULES } from "@/config/inventory";
import { db } from "@/db/client";
import { batches, medications, positions, stockItems } from "@/db/schema";
import { type ExpiryAlertState, expiryThresholds } from "@/modules/inventory/expiry";
import { getHeldStockTotals, type HeldStockTotals } from "@/modules/inventory/held-queries";

export interface ExpiryAlert {
  stockItemId: string;
  medicationName: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  positionCode: string;
}

export interface LowStockAlert {
  medicationId: string;
  name: string;
  code: string;
  units: number;
  minStock: number;
}

export interface DashboardSummary {
  medications: number;
  units: number;
  positions: { total: number; occupied: number; available: number };
  /** Linhas de estoque (lote × posição) em cada nível de validade. */
  expiry: { counts: Record<ExpiryAlertState, number>; next: ExpiryAlert[] };
  lowStock: { count: number; items: LowStockAlert[] };
  /** Lotes retidos: todo mundo precisa enxergar o que está parado. */
  /** Totais dos lotes retidos (a lista fica na tela própria). */
  held: HeldStockTotals;
  rules: typeof INVENTORY_RULES;
}

const LIST_LIMIT = 5;

export async function getDashboardSummary(now: Date = new Date()): Promise<DashboardSummary> {
  const { today, criticalLimit, warningLimit, attentionLimit } = expiryThresholds(now);
  const inStock = gt(stockItems.quantity, 0);

  const countWhen = (condition: ReturnType<typeof sql>) =>
    sql<number>`coalesce(sum(case when ${condition} then 1 else 0 end), 0)`;
  const expiry = batches.expiryDate;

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

  const [
    [medicationCount],
    [unitRow],
    [positionCount],
    [occupiedCount],
    [expiryCounts],
    nextExpiring,
    lowStockRows,
  ] = await Promise.all([
    db.select({ value: count() }).from(medications).where(eq(medications.active, true)),
    db
      .select({ value: sql<number>`coalesce(sum(${stockItems.quantity}), 0)` })
      .from(stockItems),
    db.select({ value: count() }).from(positions).where(eq(positions.status, "ACTIVE")),
    db
      .select({ value: countDistinct(stockItems.positionId) })
      .from(stockItems)
      .innerJoin(positions, eq(positions.id, stockItems.positionId))
      .where(and(inStock, eq(positions.status, "ACTIVE"))),
    db
      .select({
        EXPIRED: countWhen(sql`${expiry} < ${today}`),
        CRITICAL: countWhen(sql`${expiry} >= ${today} and ${expiry} <= ${criticalLimit}`),
        WARNING: countWhen(sql`${expiry} > ${criticalLimit} and ${expiry} <= ${warningLimit}`),
        ATTENTION: countWhen(sql`${expiry} > ${warningLimit} and ${expiry} <= ${attentionLimit}`),
      })
      .from(stockItems)
      .innerJoin(batches, eq(batches.id, stockItems.batchId))
      .where(inStock),
    db
      .select({
        stockItemId: stockItems.id,
        medicationName: medications.name,
        batchNumber: batches.batchNumber,
        expiryDate: batches.expiryDate,
        quantity: stockItems.quantity,
        positionCode: positions.code,
      })
      .from(stockItems)
      .innerJoin(batches, eq(batches.id, stockItems.batchId))
      .innerJoin(medications, eq(medications.id, batches.medicationId))
      .innerJoin(positions, eq(positions.id, stockItems.positionId))
      .where(and(inStock, lte(batches.expiryDate, attentionLimit)))
      .orderBy(asc(batches.expiryDate), asc(medications.name))
      .limit(LIST_LIMIT),
    db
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
      .orderBy(asc(medicationUnits), asc(medications.name))
      .limit(LIST_LIMIT),
  ]);

  const held = await getHeldStockTotals();

  const totalPositions = positionCount.value;
  const occupied = occupiedCount.value;

  return {
    medications: medicationCount.value,
    units: Number(unitRow.value),
    positions: { total: totalPositions, occupied, available: totalPositions - occupied },
    expiry: {
      counts: {
        ATTENTION: Number(expiryCounts.ATTENTION),
        WARNING: Number(expiryCounts.WARNING),
        CRITICAL: Number(expiryCounts.CRITICAL),
        EXPIRED: Number(expiryCounts.EXPIRED),
      },
      next: nextExpiring,
    },
    lowStock: {
      count: Number(lowStockRows[0]?.total ?? 0),
      items: lowStockRows.map((row) => ({
        medicationId: row.medicationId,
        name: row.name,
        code: row.code,
        units: Number(row.units),
        minStock: Number(row.minStock),
      })),
    },
    held,
    rules: INVENTORY_RULES,
  };
}
