import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import { deleteStockItem, StockItemNotFoundError } from "./delete-stock-item";
import type { RegisterStockInput } from "./register-schema";
import { registerStock } from "./register-stock";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb({ positions: 2 });
});
afterAll(() => t.cleanup());

const input = (overrides: Partial<RegisterStockInput> = {}): RegisterStockInput => ({
  name: "Paracetamol 500mg",
  medicationId: undefined,
  invoiceNumber: "128449",
  invoiceSeries: "1",
  supplierName: "Dimed S/A Distribuidora",
  supplierCnpj: "92665611000177",
  batchNumber: "12",
  quantity: 200,
  expiryDate: "2027-02-28",
  positionId: t.positionIds["C1-A1-P01"],
  status: "AVAILABLE",
  notes: null,
  ...overrides,
});

const medication = () => t.db.query.medications.findFirst();

describe("deleteStockItem", () => {
  it("mantém o medicamento ativo enquanto houver estoque em outra posição", async () => {
    const first = await registerStock(t.db, input(), t.userId);
    await registerStock(t.db, input({ positionId: t.positionIds["C1-A1-P02"], quantity: 5 }), t.userId);

    const result = await deleteStockItem(t.db, first.stockItemId, t.userId);

    expect(result.medicationDeactivated).toBe(false);
    expect((await medication())?.active).toBe(true);
    expect(await t.db.$count(schema.stockItems)).toBe(1);
  });

  it("registra ajuste no histórico e desativa o medicamento sem estoque", async () => {
    const [remaining] = await t.db.select({ id: schema.stockItems.id }).from(schema.stockItems);
    const result = await deleteStockItem(t.db, remaining.id, t.userId);

    expect(result.medicationDeactivated).toBe(true);
    expect((await medication())?.active).toBe(false);
    expect(await t.db.$count(schema.stockItems)).toBe(0);
    expect(await t.db.$count(schema.batches)).toBe(1);

    const adjustments = await t.db
      .select()
      .from(schema.stockMovements)
      .where(eq(schema.stockMovements.type, "ADJUSTMENT"));
    expect(adjustments.map((m) => m.quantity).sort((a, b) => a - b)).toEqual([5, 200]);
  });

  it("recusa excluir um registro que não existe mais", async () => {
    await expect(deleteStockItem(t.db, "nao-existe", t.userId)).rejects.toBeInstanceOf(
      StockItemNotFoundError,
    );
  });

  it("reativa o produto (mesmo código) quando ele é cadastrado de novo", async () => {
    const result = await registerStock(t.db, input({ quantity: 10 }), t.userId);
    expect(result.medicationCode).toBe("MED-01");
    expect((await medication())?.active).toBe(true);
    expect(await t.db.$count(schema.medications)).toBe(1);
  });
});
