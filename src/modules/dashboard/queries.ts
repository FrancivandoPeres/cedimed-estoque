import "server-only";
import { and, count, countDistinct, eq, gt, sql } from "drizzle-orm";
import { INVENTORY_RULES } from "@/config/inventory";
import { db } from "@/db/client";
import { batches, medications, positions, stockItems } from "@/db/schema";
import {
  type ExpiringStock,
  listExpiringStock,
  listLowStock,
  type LowStockAlert,
} from "@/modules/inventory/alert-queries";
import { type ExpiryAlertState, expiryThresholds } from "@/modules/inventory/expiry";
import { getHeldStockTotals, type HeldStockTotals } from "@/modules/inventory/held-queries";

export interface DashboardSummary {
  medications: number;
  units: number;
  positions: { total: number; occupied: number; available: number };
  /** Linhas de estoque (lote × posição) em cada nível de validade. */
  expiry: { counts: Record<ExpiryAlertState, number>; total: number; next: ExpiringStock[] };
  lowStock: { count: number; items: LowStockAlert[] };
  /** Lotes retidos: todo mundo precisa enxergar o que está parado. */
  /** Totais dos lotes retidos (a lista fica na tela própria). */
  held: HeldStockTotals;
  rules: typeof INVENTORY_RULES;
}

/**
 * Quantas linhas cada lista do painel mostra. O painel é um resumo: passando
 * disso, a tela própria do alerta (`/vencimentos`, `/estoque-baixo`) é o lugar
 * de ver a lista inteira.
 */
export const DASHBOARD_LIST_LIMIT = 7;

export async function getDashboardSummary(now: Date = new Date()): Promise<DashboardSummary> {
  const { today, criticalLimit, warningLimit, attentionLimit } = expiryThresholds(now);
  const inStock = gt(stockItems.quantity, 0);

  const countWhen = (condition: ReturnType<typeof sql>) =>
    sql<number>`coalesce(sum(case when ${condition} then 1 else 0 end), 0)`;
  const expiry = batches.expiryDate;

  const [
    [medicationCount],
    [unitRow],
    [positionCount],
    [occupiedCount],
    [expiryCounts],
    nextExpiring,
    lowStock,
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
    listExpiringStock(DASHBOARD_LIST_LIMIT, now),
    listLowStock(DASHBOARD_LIST_LIMIT),
  ]);

  const held = await getHeldStockTotals();

  const totalPositions = positionCount.value;
  const occupied = occupiedCount.value;
  const counts = {
    ATTENTION: Number(expiryCounts.ATTENTION),
    WARNING: Number(expiryCounts.WARNING),
    CRITICAL: Number(expiryCounts.CRITICAL),
    EXPIRED: Number(expiryCounts.EXPIRED),
  };

  return {
    medications: medicationCount.value,
    units: Number(unitRow.value),
    positions: { total: totalPositions, occupied, available: totalPositions - occupied },
    expiry: {
      counts,
      // Os quatro níveis somados são exatamente as linhas listadas em /vencimentos.
      total: counts.ATTENTION + counts.WARNING + counts.CRITICAL + counts.EXPIRED,
      next: nextExpiring,
    },
    lowStock: { count: lowStock.total, items: lowStock.items },
    held,
    rules: INVENTORY_RULES,
  };
}
