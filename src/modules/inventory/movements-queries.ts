import "server-only";
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  inArray,
  lte,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db/client";
import { alphabetical, treatmentNameSql } from "@/db/sql";
import {
  batches,
  customers,
  medications,
  orders,
  positions,
  type StockMovementType,
  stockMovements,
  structureEvents,
  suppliers,
  users,
} from "@/db/schema";

export const MOVEMENTS_PAGE_SIZE = 25;

export interface MovementFilters {
  medicationId?: string;
  userId?: string;
  type?: StockMovementType;
  /** Datas ISO (AAAA-MM-DD), inclusive nas duas pontas. */
  from?: string;
  to?: string;
  page?: number;
}

export interface MovementRow {
  id: string;
  createdAt: Date;
  type: StockMovementType;
  medicationName: string;
  medicationCode: string;
  batchNumber: string;
  expiryDate: string;
  /** De quem o lote veio; nulo nos lotes anteriores ao cadastro de fornecedor. */
  supplierName: string | null;
  quantity: number;
  quantityBefore: number | null;
  quantityAfter: number | null;
  fromPositionCode: string | null;
  toPositionCode: string | null;
  userName: string;
  /** Identifica a pessoa sem ambiguidade: é único e só a T.I. altera. */
  userEmail: string;
  reason: string | null;
  /** Saída feita para um pedido: qual, e para quem. */
  orderId: string | null;
  orderNumber: number | null;
  customerName: string | null;
}

export interface MovementPage {
  rows: MovementRow[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
}

const fromPosition = alias(positions, "from_position");
const toPosition = alias(positions, "to_position");

/** Início do dia (00:00) e fim do dia (23:59:59) no fuso local. */
function dayStart(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}
function dayEnd(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999);
}

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

function buildWhere(filters: MovementFilters): SQL | undefined {
  const conditions: (SQL | undefined)[] = [];
  if (filters.medicationId) conditions.push(eq(batches.medicationId, filters.medicationId));
  if (filters.userId) conditions.push(eq(stockMovements.userId, filters.userId));
  if (filters.type) conditions.push(eq(stockMovements.type, filters.type));
  if (filters.from && isoDate.test(filters.from)) {
    conditions.push(gte(stockMovements.createdAt, dayStart(filters.from)));
  }
  if (filters.to && isoDate.test(filters.to)) {
    conditions.push(lte(stockMovements.createdAt, dayEnd(filters.to)));
  }
  return conditions.length > 0 ? and(...conditions) : undefined;
}

/**
 * Movimentações em ordem cronológica inversa, com paginação.
 * Registros antigos podem não ter saldo anterior/posterior: vêm como null.
 */
/**
 * O detalhe das movimentações de uma página, pelos identificadores.
 *
 * Separado de `listMovements` porque a tela de Movimentações mostra também as
 * mudanças de estrutura: quem decide quais linhas entram na página é a união
 * das duas fontes (ver timeline-queries.ts), e só depois se busca o detalhe
 * dos poucos identificadores escolhidos.
 */
export async function movementRowsByIds(
  ids: string[],
  conexao: typeof db = db,
): Promise<MovementRow[]> {
  if (ids.length === 0) return [];
  return selectMovements(conexao).where(inArray(stockMovements.id, ids));
}

function selectMovements(conexao: typeof db = db) {
  return conexao
    .select({
      id: stockMovements.id,
      createdAt: stockMovements.createdAt,
      type: stockMovements.type,
      medicationName: medications.name,
      medicationCode: medications.code,
      batchNumber: batches.batchNumber,
      expiryDate: batches.expiryDate,
      supplierName: suppliers.name,
      quantity: stockMovements.quantity,
      quantityBefore: stockMovements.quantityBefore,
      quantityAfter: stockMovements.quantityAfter,
      fromPositionCode: fromPosition.code,
      toPositionCode: toPosition.code,
      /*
       * O nome que a pessoa escolheu em Meu perfil. Trocou lá, troca aqui na
       * mesma hora — ter dois nomes para a mesma pessoa, um no menu e outro
       * no rastro, confunde mais do que protege.
       *
       * O que impede confusão é o e-mail logo abaixo, nesta mesma célula: ele
       * ninguém escolhe sozinho, e é por ele que se sabe de qual conta saiu a
       * movimentação, mesmo que dois apelidos coincidam.
       */
      userName: treatmentNameSql(users.name, users.displayName),
      userEmail: users.email,
      reason: stockMovements.reason,
      orderId: stockMovements.orderId,
      orderNumber: orders.number,
      customerName: customers.name,
    })
    .from(stockMovements)
    .innerJoin(batches, eq(batches.id, stockMovements.batchId))
    // À esquerda: movimentação de lote antigo, sem fornecedor, não some do histórico.
    .leftJoin(suppliers, eq(suppliers.id, batches.supplierId))
    .innerJoin(medications, eq(medications.id, batches.medicationId))
    .innerJoin(users, eq(users.id, stockMovements.userId))
    .leftJoin(fromPosition, eq(fromPosition.id, stockMovements.fromPositionId))
    .leftJoin(toPosition, eq(toPosition.id, stockMovements.toPositionId))
    .leftJoin(orders, eq(orders.id, stockMovements.orderId))
    .leftJoin(customers, eq(customers.id, orders.customerId))
    .$dynamic();
}

export async function listMovements(filters: MovementFilters = {}): Promise<MovementPage> {
  const where = buildWhere(filters);
  const page = Math.max(1, Math.trunc(filters.page ?? 1));

  const [{ total }] = await db
    .select({ total: count() })
    .from(stockMovements)
    .innerJoin(batches, eq(batches.id, stockMovements.batchId))
    .where(where);

  const pageCount = Math.max(1, Math.ceil(total / MOVEMENTS_PAGE_SIZE));
  const current = Math.min(page, pageCount);

  const rows = await selectMovements()
    .where(where)
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
    .limit(MOVEMENTS_PAGE_SIZE)
    .offset((current - 1) * MOVEMENTS_PAGE_SIZE);

  return { rows, total, page: current, pageCount, pageSize: MOVEMENTS_PAGE_SIZE };
}

/** Opções dos filtros: só quem realmente aparece nas movimentações. */
export async function getMovementFilterOptions() {
  const [medicationOptions, userOptions] = await Promise.all([
    // groupBy no lugar de selectDistinct: o Postgres exige que a chave de
    // ordenação esteja entre as colunas selecionadas/agrupadas.
    db
      .select({ id: medications.id, name: medications.name, code: medications.code })
      .from(medications)
      .innerJoin(batches, eq(batches.medicationId, medications.id))
      .innerJoin(stockMovements, eq(stockMovements.batchId, batches.id))
      .groupBy(medications.id, medications.name, medications.code)
      .orderBy(asc(alphabetical(medications.name))),
    db
      // O filtro lista as pessoas pelo mesmo nome que a tabela mostra.
      .select({
        id: users.id,
        name: treatmentNameSql(users.name, users.displayName),
        email: users.email,
      })
      .from(users)
      /*
       * Quem aparece na lista também aparece no filtro — e a lista traz as
       * mudanças de estrutura. Com um innerJoin só nas movimentações, quem
       * nunca mexeu em lote mas acrescentou um corredor ficaria de fora do
       * filtro, e não haveria como procurar o que ele fez.
       */
      .where(
        or(
          exists(
            db
              .select({ um: sql`1` })
              .from(stockMovements)
              .where(eq(stockMovements.userId, users.id)),
          ),
          exists(
            db
              .select({ um: sql`1` })
              .from(structureEvents)
              .where(eq(structureEvents.userId, users.id)),
          ),
        ),
      )
      .groupBy(users.id, users.name, users.displayName, users.email)
      .orderBy(asc(sql`lower(coalesce(${users.displayName}, ${users.name}))`)),
  ]);
  return { medicationOptions, userOptions };
}
