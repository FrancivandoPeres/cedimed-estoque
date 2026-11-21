import { and, eq } from "drizzle-orm";
import type { WarehouseLayout } from "@/modules/warehouse/warehouse-layout";
import type { db as Database } from "@/db/client";
import { corridors, levels, positions, warehouses } from "@/db/schema";
import { buildPositionCode } from "./position-code";

type Db = typeof Database;

export interface ProvisioningReport {
  warehouse: string;
  created: { warehouses: number; corridors: number; levels: number; positions: number };
}

/**
 * Garante no banco a estrutura descrita no layout. Idempotente e não destrutivo:
 * cria apenas o que falta e nunca altera nem remove registros existentes.
 */
export async function provisionWarehouse(
  db: Db,
  layout: WarehouseLayout,
): Promise<ProvisioningReport> {
  return db.transaction(async (tx) => {
    const created = { warehouses: 0, corridors: 0, levels: 0, positions: 0 };

    created.warehouses += (
      await tx
        .insert(warehouses)
        .values({
          code: layout.code,
          name: layout.name,
          type: layout.type,
          codePrefix: layout.codePrefix,
        })
        .onConflictDoNothing()
        .returning({ id: warehouses.id })
    ).length;

    const warehouse = await tx.query.warehouses.findFirst({
      where: eq(warehouses.code, layout.code),
    });
    if (!warehouse) throw new Error(`Estoque ${layout.code} não pôde ser provisionado.`);

    for (const corridorLayout of layout.corridors) {
      const corridor = await ensure(
        () =>
          tx
            .insert(corridors)
            .values({ warehouseId: warehouse.id, number: corridorLayout.number })
            .onConflictDoNothing()
            .returning({ id: corridors.id }),
        () =>
          tx.query.corridors.findFirst({
            where: and(
              eq(corridors.warehouseId, warehouse.id),
              eq(corridors.number, corridorLayout.number),
            ),
          }),
        () => created.corridors++,
      );

      for (const levelLayout of corridorLayout.levels) {
        const level = await ensure(
          () =>
            tx
              .insert(levels)
              .values({ corridorId: corridor.id, number: levelLayout.number })
              .onConflictDoNothing()
              .returning({ id: levels.id }),
          () =>
            tx.query.levels.findFirst({
              where: and(eq(levels.corridorId, corridor.id), eq(levels.number, levelLayout.number)),
            }),
          () => created.levels++,
        );

        const rows = Array.from({ length: levelLayout.positions }, (_, i) => ({
          levelId: level.id,
          number: i + 1,
          code: buildPositionCode(
            { corridor: corridorLayout.number, level: levelLayout.number, position: i + 1 },
            warehouse.codePrefix,
          ),
        }));
        if (rows.length > 0) {
          created.positions += (
            await tx.insert(positions).values(rows).onConflictDoNothing().returning({
              id: positions.id,
            })
          ).length;
        }
      }
    }

    return { warehouse: warehouse.code, created };
  });
}

async function ensure<T extends { id: string }>(
  insert: () => Promise<{ id: string }[]>,
  find: () => Promise<T | undefined>,
  onCreated: () => void,
): Promise<{ id: string }> {
  const [inserted] = await insert();
  if (inserted) {
    onCreated();
    return inserted;
  }
  const existing = await find();
  if (!existing) throw new Error("Registro de estrutura física não encontrado após inserção.");
  return existing;
}
