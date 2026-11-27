import "server-only";
import { and, eq, gt, ne, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { ordenarRetidos } from "./held-order";
import {
  batches,
  invoices,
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
  /** Nota fiscal que trouxe o lote; nulo nos lotes anteriores à nota. */
  invoice: { number: string; series: string } | null;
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

/**
 * Lotes retidos, em ordem de prioridade de saída: o que vence antes vem
 * primeiro e, dentro da mesma faixa de urgência, a quarentena na frente do
 * bloqueio. A regra e o porquê moram em held-order.ts.
 *
 * A ordenação é feita em memória porque a faixa de validade depende da data
 * de hoje, e são algumas dezenas de linhas — não compensa um CASE de datas no
 * SQL que ninguém consegue ler nem testar sozinho.
 */
export async function listHeldStock(agora = new Date()): Promise<HeldStock[]> {
  const retidos = await db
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
      pendingRequestBy: users.name,
      pendingRequestAt: releaseRequests.createdAt,
      invoiceNumber: invoices.number,
      invoiceSeries: invoices.series,
    })
    .from(stockItems)
    .innerJoin(batches, eq(batches.id, stockItems.batchId))
    // À esquerda: lote sem nota (anterior à nota fiscal) continua na lista.
    .leftJoin(invoices, eq(invoices.id, batches.invoiceId))
    .innerJoin(medications, eq(medications.id, batches.medicationId))
    .innerJoin(positions, eq(positions.id, stockItems.positionId))
    .leftJoin(
      releaseRequests,
      and(eq(releaseRequests.stockItemId, stockItems.id), eq(releaseRequests.status, "PENDING")),
    )
    .leftJoin(users, eq(users.id, releaseRequests.requestedBy))
    .where(held);

  return ordenarRetidos(retidos, agora).map(({ invoiceNumber, invoiceSeries, ...lote }) => ({
    ...lote,
    invoice: invoiceNumber && invoiceSeries ? { number: invoiceNumber, series: invoiceSeries } : null,
  }));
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
