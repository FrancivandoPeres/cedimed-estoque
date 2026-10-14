import { and, asc, countDistinct, desc, eq, gt, max, sql, sum } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import { alphabetical } from "@/db/sql";
import { batches, invoices, medications, positions, stockItems, suppliers } from "@/db/schema";

type Db = typeof Database;

/** Uma linha da aba Fornecedores: quem é, e o que já entrou por ele. */
export interface SupplierSummary {
  id: string;
  cnpj: string;
  name: string;
  invoices: number;
  batches: number;
  medications: number;
  /** Unidades em estoque hoje, não o total histórico comprado. */
  units: number;
  lastEntryAt: Date | null;
}

/**
 * De quem a CEDIMED compra, com o que entrou por cada um.
 *
 * As contagens usam `distinct` porque as junções multiplicam linhas: um lote em
 * três posições apareceria como três lotes. A soma de unidades não precisa
 * disso — cada item de estoque pertence a um lote só, então nada se repete.
 */
export async function listSuppliers(database: Db): Promise<SupplierSummary[]> {
  const rows = await database
    .select({
      id: suppliers.id,
      cnpj: suppliers.cnpj,
      name: suppliers.name,
      invoices: countDistinct(batches.invoiceId),
      batches: countDistinct(batches.id),
      medications: countDistinct(batches.medicationId),
      units: sum(stockItems.quantity),
      lastEntryAt: max(batches.createdAt),
    })
    .from(suppliers)
    .leftJoin(batches, eq(batches.supplierId, suppliers.id))
    .leftJoin(stockItems, and(eq(stockItems.batchId, batches.id), gt(stockItems.quantity, 0)))
    .groupBy(suppliers.id)
    .orderBy(asc(alphabetical(suppliers.name)));

  return rows.map((row) => ({
    ...row,
    units: Number(row.units ?? 0),
    lastEntryAt: row.lastEntryAt ? new Date(row.lastEntryAt) : null,
  }));
}

export interface SupplierInvoiceItem {
  stockItemId: string | null;
  medicationName: string;
  medicationCode: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  positionCode: string | null;
}

export interface SupplierInvoice {
  id: string | null;
  /** Nulo no grupo dos lotes cadastrados antes de a nota existir. */
  number: string | null;
  series: string | null;
  entryAt: Date;
  items: SupplierInvoiceItem[];
}

export interface SupplierDetail {
  id: string;
  cnpj: string;
  name: string;
  createdAt: Date;
  invoices: SupplierInvoice[];
}

/**
 * Um fornecedor por dentro: as notas dele, cada uma com os medicamentos que
 * trouxe. Lotes anteriores ao cadastro de nota ficam num grupo sem número, no
 * fim — some-los seria esconder estoque que existe na prateleira.
 */
export async function getSupplierDetail(database: Db, id: string): Promise<SupplierDetail | null> {
  const supplier = await database.query.suppliers.findFirst({ where: eq(suppliers.id, id) });
  if (!supplier) return null;

  const rows = await database
    .select({
      invoiceId: invoices.id,
      invoiceNumber: invoices.number,
      invoiceSeries: invoices.series,
      batchCreatedAt: batches.createdAt,
      stockItemId: stockItems.id,
      medicationName: medications.name,
      medicationCode: medications.code,
      batchNumber: batches.batchNumber,
      expiryDate: batches.expiryDate,
      quantity: stockItems.quantity,
      positionCode: positions.code,
    })
    .from(batches)
    .innerJoin(medications, eq(medications.id, batches.medicationId))
    .leftJoin(invoices, eq(invoices.id, batches.invoiceId))
    .leftJoin(stockItems, and(eq(stockItems.batchId, batches.id), gt(stockItems.quantity, 0)))
    .leftJoin(positions, eq(positions.id, stockItems.positionId))
    .where(eq(batches.supplierId, id))
    .orderBy(desc(batches.createdAt), asc(alphabetical(medications.name)));

  const grupos = new Map<string, SupplierInvoice>();
  for (const row of rows) {
    const chave = row.invoiceId ?? "sem-nota";
    let grupo = grupos.get(chave);
    if (!grupo) {
      grupo = {
        id: row.invoiceId,
        number: row.invoiceNumber,
        series: row.invoiceSeries,
        entryAt: row.batchCreatedAt,
        items: [],
      };
      grupos.set(chave, grupo);
    }
    grupo.items.push({
      stockItemId: row.stockItemId,
      medicationName: row.medicationName,
      medicationCode: row.medicationCode,
      batchNumber: row.batchNumber,
      expiryDate: row.expiryDate,
      quantity: row.quantity ?? 0,
      positionCode: row.positionCode,
    });
  }

  // O grupo sem nota vai para o fim, por último na leitura.
  const lista = [...grupos.values()].sort((a, b) => {
    if (!a.id) return 1;
    if (!b.id) return -1;
    return b.entryAt.getTime() - a.entryAt.getTime();
  });

  return {
    id: supplier.id,
    cnpj: supplier.cnpj,
    name: supplier.name,
    createdAt: supplier.createdAt,
    invoices: lista,
  };
}

/** Números do topo da aba, somando os fornecedores. */
export async function getSupplierTotals(database: Db) {
  const [row] = await database
    .select({
      suppliers: countDistinct(suppliers.id),
      invoices: countDistinct(invoices.id),
    })
    .from(suppliers)
    .leftJoin(invoices, eq(invoices.supplierId, suppliers.id));

  const [stock] = await database
    .select({
      medications: countDistinct(batches.medicationId),
      units: sql<string>`coalesce(sum(${stockItems.quantity}), 0)`,
    })
    .from(batches)
    .innerJoin(stockItems, and(eq(stockItems.batchId, batches.id), gt(stockItems.quantity, 0)));

  return {
    suppliers: row?.suppliers ?? 0,
    invoices: row?.invoices ?? 0,
    medications: stock?.medications ?? 0,
    units: Number(stock?.units ?? 0),
  };
}
