import "server-only";
import { and, count, desc, eq, gte, inArray, lte, type SQL, sql } from "drizzle-orm";
import { unionAll } from "drizzle-orm/pg-core";
import { db as conexaoPadrao } from "@/db/client";
import { treatmentNameSql } from "@/db/sql";
import { type MovementRow, movementRowsByIds } from "./movements-queries";
import {
  batches,
  STOCK_MOVEMENT_TYPES,
  type StockMovementType,
  stockMovements,
  STRUCTURE_EVENT_TYPES,
  type StructureEventType,
  structureEvents,
  users,
} from "@/db/schema";

/**
 * A linha do tempo do galpão: as movimentações de lote e as mudanças na
 * estrutura física, juntas e em ordem.
 *
 * São duas tabelas porque são dois fatos diferentes — `stock_movements` exige
 * lote e quantidade maior que zero, e corredor não tem nem um nem outro. Mas
 * para quem confere o que aconteceu no estoque isso é detalhe de banco: a
 * pergunta é "o que mexeu aqui, quando e por quem", e a resposta tem de vir
 * numa lista só, sem nada escapar.
 *
 * O jeito de unir importa. Buscar as duas e juntar em memória quebraria a
 * paginação: a página 2 precisaria saber o que ficou de fora da página 1 em
 * cada fonte. Aqui o banco une só o identificador e a data das duas tabelas,
 * ordena e corta a página — e só então se busca o detalhe dos poucos
 * identificadores que sobraram.
 */

export const TIMELINE_PAGE_SIZE = 25;

export type TimelineFilterType = StockMovementType | StructureEventType;

export function isStructureType(value: string): value is StructureEventType {
  return (STRUCTURE_EVENT_TYPES as readonly string[]).includes(value);
}

export function isMovementType(value: string): value is StockMovementType {
  return (STOCK_MOVEMENT_TYPES as readonly string[]).includes(value);
}

export interface TimelineFilters {
  medicationId?: string;
  userId?: string;
  type?: TimelineFilterType;
  /** Datas ISO (AAAA-MM-DD), inclusive nas duas pontas. */
  from?: string;
  to?: string;
  page?: number;
}

export interface StructureRow {
  id: string;
  createdAt: Date;
  type: StructureEventType;
  corridorNumber: number;
  levelCount: number;
  positionCount: number;
  firstCode: string;
  lastCode: string;
  userName: string;
  userEmail: string;
}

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

/**
 * Quando o filtro de estrutura entra, as movimentações de lote saem — e
 * vice-versa. Filtrar por "Corredor criado" e ainda ver entradas de remédio
 * seria o filtro não filtrando.
 */
export function wantsMovements(filters: TimelineFilters): boolean {
  return !filters.type || isMovementType(filters.type);
}

/** Estrutura não tem medicamento: filtrar por um medicamento a exclui. */
export function wantsStructure(filters: TimelineFilters): boolean {
  if (filters.medicationId) return false;
  return !filters.type || isStructureType(filters.type);
}

function movementWhere(filters: TimelineFilters): SQL | undefined {
  const conditions: (SQL | undefined)[] = [];
  if (filters.medicationId) conditions.push(eq(batches.medicationId, filters.medicationId));
  if (filters.userId) conditions.push(eq(stockMovements.userId, filters.userId));
  if (filters.type && isMovementType(filters.type)) {
    conditions.push(eq(stockMovements.type, filters.type));
  }
  if (filters.from && isoDate.test(filters.from)) {
    conditions.push(gte(stockMovements.createdAt, dayStart(filters.from)));
  }
  if (filters.to && isoDate.test(filters.to)) {
    conditions.push(lte(stockMovements.createdAt, dayEnd(filters.to)));
  }
  return conditions.length > 0 ? and(...conditions) : undefined;
}

function structureWhere(filters: TimelineFilters): SQL | undefined {
  const conditions: (SQL | undefined)[] = [];
  if (filters.userId) conditions.push(eq(structureEvents.userId, filters.userId));
  if (filters.type && isStructureType(filters.type)) {
    conditions.push(eq(structureEvents.type, filters.type));
  }
  if (filters.from && isoDate.test(filters.from)) {
    conditions.push(gte(structureEvents.createdAt, dayStart(filters.from)));
  }
  if (filters.to && isoDate.test(filters.to)) {
    conditions.push(lte(structureEvents.createdAt, dayEnd(filters.to)));
  }
  return conditions.length > 0 ? and(...conditions) : undefined;
}

/** `M` para movimentação de lote, `E` para mudança de estrutura. */
export interface TimelineKey {
  id: string;
  fonte: "M" | "E";
}

/**
 * Os identificadores da página pedida, já ordenados e cortados pelo banco.
 * Devolve também o total, para a tela saber quantas páginas existem.
 */
export async function timelineKeys(
  filters: TimelineFilters,
  db: typeof conexaoPadrao = conexaoPadrao,
): Promise<{ keys: TimelineKey[]; total: number; page: number; pageCount: number }> {
  const page = Math.max(1, Math.trunc(filters.page ?? 1));

  const deMovimentos = db
    .select({
      id: stockMovements.id,
      createdAt: stockMovements.createdAt,
      fonte: sql<string>`'M'`.as("fonte"),
    })
    .from(stockMovements)
    .innerJoin(batches, eq(batches.id, stockMovements.batchId))
    .where(movementWhere(filters));

  const deEstrutura = db
    .select({
      id: structureEvents.id,
      createdAt: structureEvents.createdAt,
      fonte: sql<string>`'E'`.as("fonte"),
    })
    .from(structureEvents)
    .where(structureWhere(filters));

  /*
   * Quando um lado está excluído pelo filtro, a consulta dele nem é montada:
   * uma união com um ramo impossível custaria uma varredura à toa.
   */
  const unida =
    wantsMovements(filters) && wantsStructure(filters)
      ? unionAll(deMovimentos, deEstrutura)
      : wantsMovements(filters)
        ? deMovimentos
        : deEstrutura;

  const [{ total }] = await db
    .select({ total: count() })
    .from(sql`(${unida}) as linha_do_tempo`);

  const pageCount = Math.max(1, Math.ceil(total / TIMELINE_PAGE_SIZE));
  const current = Math.min(page, pageCount);

  const linhas = await db
    .select({
      id: sql<string>`linha_do_tempo.id`,
      fonte: sql<string>`linha_do_tempo.fonte`,
    })
    .from(sql`(${unida}) as linha_do_tempo`)
    .orderBy(
      desc(sql`linha_do_tempo.created_at`),
      desc(sql`linha_do_tempo.id`),
    )
    .limit(TIMELINE_PAGE_SIZE)
    .offset((current - 1) * TIMELINE_PAGE_SIZE);

  return {
    keys: linhas.map((l) => ({ id: l.id, fonte: l.fonte === "E" ? "E" : "M" })),
    total,
    page: current,
    pageCount,
  };
}

export type TimelineRow =
  | ({ kind: "MOVEMENT" } & MovementRow)
  | ({ kind: "STRUCTURE" } & StructureRow);

export interface TimelinePage {
  rows: TimelineRow[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
}

/**
 * A página da linha do tempo, já montada: as duas fontes intercaladas na
 * ordem que o banco decidiu.
 *
 * A ordem vem das chaves, não do resultado das buscas de detalhe — elas
 * voltam cada uma na sua ordem, e remontar pela chave é o que mantém a
 * cronologia intacta.
 */
export async function listTimeline(
  filters: TimelineFilters = {},
  db: typeof conexaoPadrao = conexaoPadrao,
): Promise<TimelinePage> {
  const { keys, total, page, pageCount } = await timelineKeys(filters, db);

  const [movimentos, estruturas] = await Promise.all([
    movementRowsByIds(
      keys.filter((k) => k.fonte === "M").map((k) => k.id),
      db,
    ),
    structureRows(
      keys.filter((k) => k.fonte === "E").map((k) => k.id),
      db,
    ),
  ]);

  const porId = new Map<string, TimelineRow>();
  for (const linha of movimentos) porId.set(linha.id, { kind: "MOVEMENT", ...linha });
  for (const linha of estruturas) porId.set(linha.id, { kind: "STRUCTURE", ...linha });

  return {
    rows: keys.map((k) => porId.get(k.id)).filter((linha): linha is TimelineRow => Boolean(linha)),
    total,
    page,
    pageCount,
    pageSize: TIMELINE_PAGE_SIZE,
  };
}

/** O detalhe dos eventos de estrutura de uma página, pelos identificadores. */
export async function structureRows(
  ids: string[],
  db: typeof conexaoPadrao = conexaoPadrao,
): Promise<StructureRow[]> {
  if (ids.length === 0) return [];
  return db
    .select({
      id: structureEvents.id,
      createdAt: structureEvents.createdAt,
      type: structureEvents.type,
      corridorNumber: structureEvents.corridorNumber,
      levelCount: structureEvents.levelCount,
      positionCount: structureEvents.positionCount,
      firstCode: structureEvents.firstCode,
      lastCode: structureEvents.lastCode,
      // O mesmo par nome + e-mail das movimentações: apelido pode repetir, e-mail não.
      userName: treatmentNameSql(users.name, users.displayName),
      userEmail: users.email,
    })
    .from(structureEvents)
    .innerJoin(users, eq(users.id, structureEvents.userId))
    .where(inArray(structureEvents.id, ids));
}
