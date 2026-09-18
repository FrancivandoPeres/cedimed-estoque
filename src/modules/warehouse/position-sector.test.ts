import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import {
  cleanSector,
  PositionNotFoundError,
  SaveSectorsSchema,
  savePositionSectors,
} from "./position-sector";

let t: TestDb;
beforeEach(async () => {
  t = await createTestDb({ positions: 3 });
});
afterEach(() => t.cleanup());

const sectorOf = async (code: string) =>
  (await t.db.query.positions.findFirst({ where: eq(schema.positions.code, code) }))?.sector;

describe("savePositionSectors", () => {
  it("grava a etiqueta de várias posições e conta só o que mudou", async () => {
    const changed = await savePositionSectors(t.db, [
      { positionId: t.positionIds["C1-A1-P01"], sector: "Analgésicos" },
      { positionId: t.positionIds["C1-A1-P02"], sector: "Antibióticos" },
    ]);

    expect(changed).toBe(2);
    expect(await sectorOf("C1-A1-P01")).toBe("Analgésicos");
    expect(await sectorOf("C1-A1-P03")).toBeNull();

    // Reenviar o mesmo valor não altera nada.
    expect(
      await savePositionSectors(t.db, [
        { positionId: t.positionIds["C1-A1-P01"], sector: "Analgésicos" },
      ]),
    ).toBe(0);
  });

  it("campo vazio apaga a etiqueta", async () => {
    await savePositionSectors(t.db, [{ positionId: t.positionIds["C1-A1-P01"], sector: "Injetáveis" }]);
    await savePositionSectors(t.db, [{ positionId: t.positionIds["C1-A1-P01"], sector: null }]);
    expect(await sectorOf("C1-A1-P01")).toBeNull();
  });

  it("recusa posição inexistente sem alterar as outras", async () => {
    await expect(
      savePositionSectors(t.db, [
        { positionId: t.positionIds["C1-A1-P01"], sector: "Analgésicos" },
        { positionId: "nao-existe", sector: "Outro" },
      ]),
    ).rejects.toBeInstanceOf(PositionNotFoundError);
    expect(await sectorOf("C1-A1-P01")).toBeNull();
  });
});

describe("limpeza do texto", () => {
  it("tira espaços sobrando e trata vazio como sem etiqueta", () => {
    expect(cleanSector("  Analgésicos   fortes ")).toBe("Analgésicos fortes");
    expect(cleanSector("   ")).toBeNull();
    expect(cleanSector("x".repeat(40))).toHaveLength(28);
  });

  it("o schema entrega o texto já limpo", () => {
    const parsed = SaveSectorsSchema.parse({
      sectors: [{ positionId: "p1", sector: "  Refrigerados  " }],
    });
    expect(parsed.sectors[0].sector).toBe("Refrigerados");
  });
});
