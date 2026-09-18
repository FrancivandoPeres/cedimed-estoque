import "server-only";
import { alias } from "drizzle-orm/sqlite-core";
import { asc, count, desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import {
  batches,
  medications,
  positions,
  releaseRequests,
  type ReleaseRequestStatus,
  type StockItemStatus,
  stockItems,
  users,
} from "@/db/schema";

export interface ReleaseRequestRow {
  id: string;
  createdAt: Date;
  status: ReleaseRequestStatus;
  fromStatus: StockItemStatus;
  note: string;
  requestedBy: string;
  decidedBy: string | null;
  decidedAt: Date | null;
  decisionNote: string | null;
  medicationName: string;
  medicationCode: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  positionCode: string;
  positionSector: string | null;
  /** Situação atual do lote (pode ter mudado desde o pedido). */
  currentStatus: StockItemStatus;
}

const requester = alias(users, "requester");
const decider = alias(users, "decider");

function baseQuery() {
  return db
    .select({
      id: releaseRequests.id,
      createdAt: releaseRequests.createdAt,
      status: releaseRequests.status,
      fromStatus: releaseRequests.fromStatus,
      note: releaseRequests.note,
      requestedBy: requester.name,
      decidedBy: decider.name,
      decidedAt: releaseRequests.decidedAt,
      decisionNote: releaseRequests.decisionNote,
      medicationName: medications.name,
      medicationCode: medications.code,
      batchNumber: batches.batchNumber,
      expiryDate: batches.expiryDate,
      quantity: stockItems.quantity,
      positionCode: positions.code,
      positionSector: positions.sector,
      currentStatus: stockItems.status,
    })
    .from(releaseRequests)
    .innerJoin(stockItems, eq(stockItems.id, releaseRequests.stockItemId))
    .innerJoin(batches, eq(batches.id, stockItems.batchId))
    .innerJoin(medications, eq(medications.id, batches.medicationId))
    .innerJoin(positions, eq(positions.id, stockItems.positionId))
    .innerJoin(requester, eq(requester.id, releaseRequests.requestedBy))
    .leftJoin(decider, eq(decider.id, releaseRequests.decidedBy));
}

/** Pedidos aguardando decisão, do mais antigo para o mais novo (quem espera há mais tempo primeiro). */
export async function listPendingReleaseRequests(): Promise<ReleaseRequestRow[]> {
  return baseQuery()
    .where(eq(releaseRequests.status, "PENDING"))
    .orderBy(asc(releaseRequests.createdAt));
}

/** Últimos pedidos já decididos, para consulta. */
export async function listDecidedReleaseRequests(limit = 20): Promise<ReleaseRequestRow[]> {
  return baseQuery()
    .where(eq(releaseRequests.status, "APPROVED"))
    .union(baseQuery().where(eq(releaseRequests.status, "REJECTED")))
    .orderBy(desc(releaseRequests.decidedAt))
    .limit(limit);
}

/** Quantidade de pedidos aguardando: é o aviso que aparece no menu. */
export async function countPendingReleaseRequests(): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(releaseRequests)
    .where(eq(releaseRequests.status, "PENDING"));
  return row.total;
}
