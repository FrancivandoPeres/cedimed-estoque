import "server-only";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { batches, corridors, levels, positions, stockItems, warehouses } from "@/db/schema";
import { getExpiryState } from "@/modules/inventory/expiry";
import {
  type MapCorridor,
  type MapLevel,
  type MapPosition,
  mergeStats,
  summarize,
  type WarehouseMap,
} from "./map-types";

/** Estoque padrão: o primeiro ativo cadastrado. */
export async function getDefaultWarehouse() {
  return db.query.warehouses.findFirst({
    where: eq(warehouses.active, true),
    orderBy: asc(warehouses.createdAt),
  });
}

/**
 * Árvore completa ESTOQUE → CORREDOR → ANDAR → POSIÇÃO com a ocupação de cada
 * posição, em uma única consulta agregada.
 */
export async function getWarehouseMap(warehouseId?: string): Promise<WarehouseMap | null> {
  const warehouse = warehouseId
    ? await db.query.warehouses.findFirst({ where: eq(warehouses.id, warehouseId) })
    : await getDefaultWarehouse();
  if (!warehouse) return null;

  const rows = await db
    .select({
      corridorId: corridors.id,
      corridorNumber: corridors.number,
      corridorName: corridors.name,
      levelId: levels.id,
      levelNumber: levels.number,
      id: positions.id,
      number: positions.number,
      code: positions.code,
      sector: positions.sector,
      status: positions.status,
      itemCount: sql<number>`count(${stockItems.id})`,
      medicationCount: sql<number>`count(distinct ${batches.medicationId})`,
      units: sql<number>`coalesce(sum(${stockItems.quantity}), 0)`,
      // O que está guardado mas não pode sair: quarentena e bloqueio.
      heldUnits: sql<number>`coalesce(sum(case when ${stockItems.status} <> 'AVAILABLE' then ${stockItems.quantity} else 0 end), 0)`,
      nearestExpiry: sql<string | null>`min(${batches.expiryDate})`,
    })
    .from(positions)
    .innerJoin(levels, eq(levels.id, positions.levelId))
    .innerJoin(corridors, eq(corridors.id, levels.corridorId))
    .leftJoin(
      stockItems,
      and(eq(stockItems.positionId, positions.id), gt(stockItems.quantity, 0)),
    )
    .leftJoin(batches, eq(batches.id, stockItems.batchId))
    .where(eq(corridors.warehouseId, warehouse.id))
    // Uma chave por tabela: o Postgres só deduz as demais colunas a partir da
    // chave primária da própria tabela.
    .groupBy(corridors.id, levels.id, positions.id)
    .orderBy(asc(corridors.number), asc(levels.number), asc(positions.number));

  const now = new Date();
  const corridorMap = new Map<string, MapCorridor>();
  const levelMap = new Map<string, MapLevel>();

  for (const row of rows) {
    let corridor = corridorMap.get(row.corridorId);
    if (!corridor) {
      corridor = {
        id: row.corridorId,
        number: row.corridorNumber,
        name: row.corridorName,
        levels: [],
        stats: summarize([]),
      };
      corridorMap.set(row.corridorId, corridor);
    }

    let level = levelMap.get(row.levelId);
    if (!level) {
      level = { id: row.levelId, number: row.levelNumber, positions: [], stats: summarize([]) };
      levelMap.set(row.levelId, level);
      corridor.levels.push(level);
    }

    const position: MapPosition = {
      id: row.id,
      number: row.number,
      code: row.code,
      sector: row.sector,
      status: row.status,
      itemCount: Number(row.itemCount),
      medicationCount: Number(row.medicationCount),
      units: Number(row.units),
      heldUnits: Number(row.heldUnits),
      expiry: row.nearestExpiry ? getExpiryState(row.nearestExpiry, now) : null,
    };
    level.positions.push(position);
  }

  const corridorList = [...corridorMap.values()];
  for (const corridor of corridorList) {
    for (const level of corridor.levels) level.stats = summarize(level.positions);
    corridor.stats = mergeStats(corridor.levels.map((l) => l.stats));
  }

  return {
    id: warehouse.id,
    code: warehouse.code,
    name: warehouse.name,
    type: warehouse.type,
    codePrefix: warehouse.codePrefix,
    corridors: corridorList,
    stats: mergeStats(corridorList.map((c) => c.stats)),
  };
}
