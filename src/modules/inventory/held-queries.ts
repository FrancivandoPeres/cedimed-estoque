import "server-only";
import { and, asc, eq, gt, ne, sql } from "drizzle-orm";
import { treatmentNameSql } from "@/db/sql";
import { db } from "@/db/client";
import {
  batches,
  medications,
  positions,
  releaseRequests,
  type StockItemStatus,
  stockItems,
  users,
} from "@/db/schema";

/** Lote que não pode sair: em quarentena ou bloqueado. */
export interface HeldStock {
  stockItemId: string;
  medicationName: string;
  medicationCode: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  positionCode: string;
  positionSector: string | null;
  status: StockItemStatus;
  /** Quem pediu a liberação, quando há pedido aguardando decisão. */
  pendingRequestBy: string | null;
  pendingRequestAt: Date | null;
}

export interface HeldStockTotals {
  count: number;
  units: number;
  quarantine: number;
  quarantineUnits: number;
  blocked: number;
  blockedUnits: number;
}

const held = and(gt(stockItems.quantity, 0), ne(stockItems.status, "AVAILABLE"));

/** Lotes retidos, do mais urgente (bloqueado) ao resto, em ordem de posição. */
export async function listHeldStock(): Promise<HeldStock[]> {
  return db
    .select({
      stockItemId: stockItems.id,
      medicationName: medications.name,
      medicationCode: medications.code,
      batchNumber: batches.batchNumber,
      expiryDate: batches.expiryDate,
      quantity: stockItems.quantity,
      positionCode: positions.code,
      positionSector: positions.sector,
      status: stockItems.status,
      pendingRequestBy: treatmentNameSql(users.name, users.displayName),
      pendingRequestAt: releaseRequests.createdAt,
    })
    .from(stockItems)
    .innerJoin(batches, eq(batches.id, stockItems.batchId))
    .innerJoin(medications, eq(medications.id, batches.medicationId))
    .innerJoin(positions, eq(positions.id, stockItems.positionId))
    .leftJoin(
      releaseRequests,
      and(eq(releaseRequests.stockItemId, stockItems.id), eq(releaseRequests.status, "PENDING")),
    )
    .leftJoin(users, eq(users.id, releaseRequests.requestedBy))
    .where(held)
    .orderBy(
      // Bloqueado primeiro: é o caso mais grave.
      sql`case when ${stockItems.status} = 'BLOCKED' then 0 else 1 end`,
      asc(positions.code),
      asc(medications.name),
    );
}

/** Totais para o resumo do painel e para o aviso no menu. */
export async function getHeldStockTotals(): Promise<HeldStockTotals> {
  const countIf = (status: StockItemStatus) =>
    sql<number>`coalesce(sum(case when ${stockItems.status} = ${status} then 1 else 0 end), 0)`;
  const unitsIf = (status: StockItemStatus) =>
    sql<number>`coalesce(sum(case when ${stockItems.status} = ${status} then ${stockItems.quantity} else 0 end), 0)`;

  const [row] = await db
    .select({
      count: sql<number>`count(*)`,
      units: sql<number>`coalesce(sum(${stockItems.quantity}), 0)`,
      quarantine: countIf("QUARANTINE"),
      quarantineUnits: unitsIf("QUARANTINE"),
      blocked: countIf("BLOCKED"),
      blockedUnits: unitsIf("BLOCKED"),
    })
    .from(stockItems)
    .where(held);

  return {
    count: Number(row.count),
    units: Number(row.units),
    quarantine: Number(row.quarantine),
    quarantineUnits: Number(row.quarantineUnits),
    blocked: Number(row.blocked),
    blockedUnits: Number(row.blockedUnits),
  };
}
