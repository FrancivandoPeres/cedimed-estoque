import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import {
  backfillMedicationSearchNames,
  findDuplicateMedications,
  MergeConflictError,
  mergeMedicationInto,
} from "./medication-maintenance";

let t: TestDb;
beforeEach(async () => {
  t = await createTestDb({ positions: 2 });
});
afterEach(() => t.cleanup());

/** Reproduz cadastros antigos: códigos digitados à mão e sem chave de comparação. */
async function legacyProduct(code: string, name: string, createdAt: Date) {
  const [row] = await t.db
    .insert(schema.medications)
    .values({ code, name, createdAt, updatedAt: createdAt })
    .returning();
  return row;
}

async function stock(medicationId: string, batchNumber: string, expiryDate: string, position: string, quantity: number) {
  const [batch] = await t.db
    .insert(schema.batches)
    .values({ medicationId, batchNumber, expiryDate })
    .returning();
  await t.db
    .insert(schema.stockItems)
    .values({ batchId: batch.id, positionId: t.positionIds[position], quantity });
  await t.db
    .insert(schema.stockMovements)
    .values({ type: "ENTRY", batchId: batch.id, toPositionId: t.positionIds[position], quantity, userId: t.userId });
  return batch;
}

describe("duplicidade de produtos", () => {
  it("o primeiro cadastro vale e a duplicata é juntada sem perder estoque nem histórico", async () => {
    const first = await legacyProduct("MED-01", "Paracetamol 500mg", new Date("2026-09-16T11:17:00"));
    const second = await legacyProduct("MED-33", "Paracetamol 500mg", new Date("2026-09-16T13:56:00"));
    await legacyProduct("MED-02", "Paracetamol 250mg", new Date("2026-09-16T11:28:00"));
    await stock(first.id, "12", "2027-02-28", "C1-A1-P01", 200);
    const lot66 = await stock(second.id, "66", "2028-05-01", "C1-A1-P01", 2000);

    expect(await backfillMedicationSearchNames(t.db)).toBe(3);
    const groups = await findDuplicateMedications(t.db);
    expect(groups).toHaveLength(1);
    expect(groups[0].keeper.code).toBe("MED-01");
    expect(groups[0].duplicates.map((d) => d.code)).toEqual(["MED-33"]);

    await mergeMedicationInto(t.db, first.id, second.id);

    expect(await t.db.query.medications.findFirst({ where: eq(schema.medications.id, second.id) })).toBeUndefined();
    const movedLot = await t.db.query.batches.findFirst({ where: eq(schema.batches.id, lot66.id) });
    expect(movedLot?.medicationId).toBe(first.id);
    expect(await t.db.$count(schema.stockItems)).toBe(2);
    expect(await t.db.$count(schema.stockMovements)).toBe(2);
    expect(await findDuplicateMedications(t.db)).toHaveLength(0);
  });

  it("unifica o mesmo lote dos dois cadastros somando na mesma posição", async () => {
    const first = await legacyProduct("MED-01", "Dipirona 1g", new Date("2026-01-01"));
    const second = await legacyProduct("MED-09", "dipirona 1G", new Date("2026-02-01"));
    await stock(first.id, "D1", "2027-01-01", "C1-A1-P01", 10);
    await stock(second.id, "D1", "2027-01-01", "C1-A1-P01", 5);
    await stock(second.id, "D1-B", "2027-06-01", "C1-A1-P02", 7);

    const result = await mergeMedicationInto(t.db, first.id, second.id);

    expect(result).toEqual({ movedBatches: 1, mergedBatches: 1 });
    const items = await t.db.select().from(schema.stockItems);
    expect(items.map((i) => i.quantity).sort((a, b) => a - b)).toEqual([7, 15]);
    expect(await t.db.$count(schema.stockMovements)).toBe(3);
  });

  it("não junta quando o mesmo lote tem validades diferentes e não altera nada", async () => {
    const first = await legacyProduct("MED-01", "Dipirona 1g", new Date("2026-01-01"));
    const second = await legacyProduct("MED-09", "Dipirona 1g", new Date("2026-02-01"));
    await stock(first.id, "D1", "2027-01-01", "C1-A1-P01", 10);
    await stock(second.id, "D1", "2028-01-01", "C1-A1-P02", 5);

    await expect(mergeMedicationInto(t.db, first.id, second.id)).rejects.toBeInstanceOf(MergeConflictError);
    expect(await t.db.$count(schema.medications)).toBe(2);
    expect(await t.db.$count(schema.batches)).toBe(2);
  });
});
