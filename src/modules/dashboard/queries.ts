import "server-only";
import { and, count, countDistinct, eq, gt, lte, sql } from "drizzle-orm";
import { INVENTORY_RULES } from "@/config/inventory";
import { db } from "@/db/client";
import { batches, medications, positions, stockItems } from "@/db/schema";
import {
  type ExpiringStock,
  listExpiringStock,
  listLowStock,
  type LowStockAlert,
} from "@/modules/inventory/alert-queries";
import { expiryThresholds } from "@/modules/inventory/expiry";
import { getHeldStockTotals, type HeldStockTotals } from "@/modules/inventory/held-queries";

export interface DashboardSummary {
  medications: number;
  units: number;
  positions: { total: number; occupied: number; available: number };
  /** Lotes em estoque já dentro da faixa de atenção da validade. */
  expiry: { total: number; next: ExpiringStock[] };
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
  const { attentionLimit } = expiryThresholds(now);
  const inStock = gt(stockItems.quantity, 0);

  const [
    [medicationCount],
    [unitRow],
    [positionCount],
    [occupiedCount],
    [expiryCount],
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
    // Quantos lotes em estoque já entraram na faixa de atenção — é o número
    // ao lado do título do painel, e o mesmo que /vencimentos lista.
    db
      .select({ value: count() })
      .from(stockItems)
      .innerJoin(batches, eq(batches.id, stockItems.batchId))
      .where(and(inStock, lte(batches.expiryDate, attentionLimit))),
    listExpiringStock(DASHBOARD_LIST_LIMIT, now),
    listLowStock(DASHBOARD_LIST_LIMIT),
  ]);

  const held = await getHeldStockTotals();

  const totalPositions = positionCount.value;
  const occupied = occupiedCount.value;

  return {
    medications: medicationCount.value,
    units: Number(unitRow.value),
    positions: { total: totalPositions, occupied, available: totalPositions - occupied },
    expiry: { total: Number(expiryCount.value), next: nextExpiring },
    lowStock: { count: lowStock.total, items: lowStock.items },
    held,
    rules: INVENTORY_RULES,
  };
}
