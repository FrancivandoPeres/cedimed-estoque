import "server-only";
import { and, asc, eq, gt, inArray, or, type SQL } from "drizzle-orm";
import { db } from "@/db/client";
import { alphabetical, contains } from "@/db/sql";
import {
  batches,
  corridors,
  invoices,
  levels,
  medications,
  positions,
  releaseRequests,
  stockItems,
  suppliers,
  users,
  warehouses,
} from "@/db/schema";
import { type ExpiryState, getExpiryState } from "./expiry";

export interface StockLine {
  stockItemId: string;
  medicationId: string;
  medicationName: string;
  medicationCode: string;
  batchNumber: string;
  expiryDate: string;
  expiry: ExpiryState;
  quantity: number;
  status: (typeof stockItems.$inferSelect)["status"];
  notes: string | null;
  /** De quem a remessa veio; nulo nos lotes cadastrados antes do fornecedor existir. */
  supplier: { name: string; cnpj: string } | null;
  /** Nota fiscal que trouxe a remessa; nulo nos lotes anteriores à nota. */
  invoice: { number: string; series: string } | null;
  location: {
    positionCode: string;
    corridor: number;
    level: number;
    position: number;
  };
}

const byName = alphabetical(medications.name);

function stockLineQuery(where: SQL | undefined) {
  return db
    .select({
      stockItemId: stockItems.id,
      medicationId: medications.id,
      medicationName: medications.name,
      medicationCode: medications.code,
      batchNumber: batches.batchNumber,
      expiryDate: batches.expiryDate,
      quantity: stockItems.quantity,
      status: stockItems.status,
      notes: stockItems.notes,
      supplierName: suppliers.name,
      supplierCnpj: suppliers.cnpj,
      invoiceNumber: invoices.number,
      invoiceSeries: invoices.series,
      positionCode: positions.code,
      corridor: corridors.number,
      level: levels.number,
      position: positions.number,
    })
    .from(stockItems)
    .innerJoin(batches, eq(batches.id, stockItems.batchId))
    // À esquerda: lote antigo, sem fornecedor registrado, não pode sumir da lista.
    .leftJoin(suppliers, eq(suppliers.id, batches.supplierId))
    // Também à esquerda: lote sem nota (anterior à nota fiscal) continua na lista.
    .leftJoin(invoices, eq(invoices.id, batches.invoiceId))
    .innerJoin(medications, eq(medications.id, batches.medicationId))
    .innerJoin(positions, eq(positions.id, stockItems.positionId))
    .innerJoin(levels, eq(levels.id, positions.levelId))
    .innerJoin(corridors, eq(corridors.id, levels.corridorId))
    .where(and(gt(stockItems.quantity, 0), where))
    .orderBy(asc(byName), asc(batches.expiryDate), asc(positions.code));
}

function toStockLine(row: Awaited<ReturnType<typeof stockLineQuery>>[number], now: Date): StockLine {
  const {
    positionCode,
    corridor,
    level,
    position,
    supplierName,
    supplierCnpj,
    invoiceNumber,
    invoiceSeries,
    ...rest
  } = row;
  return {
    ...rest,
    expiry: getExpiryState(row.expiryDate, now),
    supplier: supplierName && supplierCnpj ? { name: supplierName, cnpj: supplierCnpj } : null,
    invoice: invoiceNumber && invoiceSeries ? { number: invoiceNumber, series: invoiceSeries } : null,
    location: { positionCode, corridor, level, position },
  };
}

/**
 * Busca linhas de estoque por nome ou código do medicamento, lote ou código da posição.
 * Sem termo, lista tudo. Resultado sempre em ordem alfabética do medicamento.
 */
export async function searchStock(term = "", limit = 200): Promise<StockLine[]> {
  const q = term.trim();
  // A nota é guardada sem zeros à esquerda: `000128449` tem de achar `128449`.
  const numeroDaNota = /^\d+$/.test(q) ? q.replace(/^0+/, "") : "";
  const filter = q
    ? or(
        contains(medications.name, q),
        contains(medications.code, q),
        contains(batches.batchNumber, q),
        contains(positions.code, q),
        numeroDaNota ? contains(invoices.number, numeroDaNota) : undefined,
      )
    : undefined;

  const rows = await stockLineQuery(filter).limit(limit);
  const now = new Date();
  return rows.map((row) => toStockLine(row, now));
}

/**
 * Todas as posições que têm estoque deste medicamento, com lote, validade e saldo.
 * Usada na saída: o usuário escolhe manualmente de qual posição retirar.
 */
export async function getMedicationStock(medicationId: string): Promise<StockLine[]> {
  const now = new Date();
  const rows = await stockLineQuery(eq(batches.medicationId, medicationId));
  return rows.map((row) => toStockLine(row, now));
}

export interface StockLineWithRelease extends StockLine {
  /** Pedido de liberação aguardando decisão, quando existe. */
  pendingRelease: { requestedBy: string; createdAt: Date } | null;
}

export interface PositionDetail {
  id: string;
  code: string;
  sector: string | null;
  number: number;
  status: (typeof positions.$inferSelect)["status"];
  corridor: number;
  level: number;
  warehouseName: string;
  items: StockLineWithRelease[];
}

export async function getPositionDetail(code: string): Promise<PositionDetail | null> {
  const [position] = await db
    .select({
      id: positions.id,
      code: positions.code,
      sector: positions.sector,
      number: positions.number,
      status: positions.status,
      corridor: corridors.number,
      level: levels.number,
      warehouseName: warehouses.name,
    })
    .from(positions)
    .innerJoin(levels, eq(levels.id, positions.levelId))
    .innerJoin(corridors, eq(corridors.id, levels.corridorId))
    .innerJoin(warehouses, eq(warehouses.id, corridors.warehouseId))
    .where(eq(positions.code, code.trim().toUpperCase()))
    .limit(1);
  if (!position) return null;

  const now = new Date();
  const rows = await stockLineQuery(eq(stockItems.positionId, position.id));
  const items = rows.map((row) => toStockLine(row, now));

  const pending = await db
    .select({
      stockItemId: releaseRequests.stockItemId,
      requestedBy: users.name,
      createdAt: releaseRequests.createdAt,
    })
    .from(releaseRequests)
    .innerJoin(users, eq(users.id, releaseRequests.requestedBy))
    .where(
      and(
        eq(releaseRequests.status, "PENDING"),
        inArray(
          releaseRequests.stockItemId,
          items.map((item) => item.stockItemId),
        ),
      ),
    );
  const byItem = new Map(pending.map((row) => [row.stockItemId, row]));

  return {
    ...position,
    items: items.map((item) => {
      const request = byItem.get(item.stockItemId);
      return {
        ...item,
        pendingRelease: request
          ? { requestedBy: request.requestedBy, createdAt: request.createdAt }
          : null,
      };
    }),
  };
}
