import { eq, inArray } from "drizzle-orm";
import * as z from "zod";
import type { db as Database } from "@/db/client";
import { positions } from "@/db/schema";

type Db = typeof Database;

export const SECTOR_MAX_LENGTH = 28;

/** Nome do setor como será exibido: sem espaços sobrando; vazio limpa a etiqueta. */
export function cleanSector(value: string): string | null {
  const clean = value.trim().replace(/\s+/g, " ").slice(0, SECTOR_MAX_LENGTH);
  return clean || null;
}

export const SaveSectorsSchema = z.object({
  sectors: z
    .array(
      z.object({
        positionId: z.string().min(1),
        sector: z
          .string()
          .max(80, { error: `Use no máximo ${SECTOR_MAX_LENGTH} caracteres.` })
          .transform(cleanSector),
      }),
    )
    .min(1, { error: "Nenhuma posição foi informada." })
    .max(100, { error: "Muitas posições de uma vez." }),
});

export class PositionNotFoundError extends Error {
  constructor() {
    super("Alguma posição não existe mais. Atualize a página.");
    this.name = "PositionNotFoundError";
  }
}

/**
 * Grava o setor (etiqueta) de várias posições de uma vez.
 * Campo vazio apaga a etiqueta. Só altera posições que realmente mudaram.
 */
export async function savePositionSectors(
  database: Db,
  entries: { positionId: string; sector: string | null }[],
): Promise<number> {
  return database.transaction(async (tx) => {
    const ids = entries.map((entry) => entry.positionId);
    const current = await tx
      .select({ id: positions.id, sector: positions.sector })
      .from(positions)
      .where(inArray(positions.id, ids));

    if (current.length !== new Set(ids).size) throw new PositionNotFoundError();
    const bySector = new Map(current.map((row) => [row.id, row.sector]));

    let changed = 0;
    for (const entry of entries) {
      if (bySector.get(entry.positionId) === entry.sector) continue;
      await tx
        .update(positions)
        .set({ sector: entry.sector })
        .where(eq(positions.id, entry.positionId));
      changed++;
    }
    return changed;
  });
}
