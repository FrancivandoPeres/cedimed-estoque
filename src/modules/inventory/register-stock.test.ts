import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import type { RegisterStockInput } from "./register-schema";
import { InventoryRuleError, registerStock } from "./register-stock";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb({ corridors: 2, levels: 2, positions: 4 });
});
afterAll(() => t.cleanup());

const input = (overrides: Partial<RegisterStockInput> = {}): RegisterStockInput => ({
  name: "Paracetamol 500mg",
  medicationId: undefined,
  // Já normalizado: o schema entrega o CNPJ só com os dígitos e a nota sem zeros.
  invoiceNumber: "128449",
  invoiceSeries: "1",
  supplierName: "Dimed S/A Distribuidora",
  supplierCnpj: "92665611000177",
  batchNumber: "L1",
  quantity: 100,
  expiryDate: "2027-05-10",
  positionId: t.positionIds["C1-A1-P03"],
  status: "AVAILABLE",
  notes: null,
  ...overrides,
});

describe("registerStock", () => {
  it("no primeiro cadastro gera o código do produto e registra a entrada", async () => {
    const result = await registerStock(t.db, input(), t.userId);
    expect(result).toMatchObject({
      positionCode: "C1-A1-P03",
      merged: false,
      medicationCode: "MED-01",
      createdMedication: true,
    });

    const item = await t.db.query.stockItems.findFirst({
      where: eq(schema.stockItems.id, result.stockItemId),
    });
    expect(item?.quantity).toBe(100);
    expect(await t.db.$count(schema.stockMovements)).toBe(1);
  });

  it("soma a quantidade quando o mesmo lote entra na mesma posição", async () => {
    const result = await registerStock(t.db, input({ quantity: 20 }), t.userId);
    expect(result.merged).toBe(true);
    expect(await t.db.$count(schema.medications)).toBe(1);
    expect(await t.db.$count(schema.batches)).toBe(1);

    const item = await t.db.query.stockItems.findFirst({
      where: eq(schema.stockItems.id, result.stockItemId),
    });
    expect(item?.quantity).toBe(120);
  });

  it("reaproveita o produto escolhido na busca em uma nova remessa", async () => {
    const product = await t.db.query.medications.findFirst();
    const result = await registerStock(
      t.db,
      input({
        name: "qualquer texto",
        medicationId: product!.id,
        batchNumber: "L2",
        positionId: t.positionIds["C2-A2-P04"],
      }),
      t.userId,
    );
    expect(result).toMatchObject({ medicationCode: "MED-01", createdMedication: false });
    expect(await t.db.$count(schema.medications)).toBe(1);
  });

  it("não duplica o produto quando o nome muda só em acento, caixa ou espaços", async () => {
    const result = await registerStock(
      t.db,
      input({ name: "  PARACETAMOL 500 mg ", batchNumber: "L3" }),
      t.userId,
    );
    expect(result).toMatchObject({ medicationCode: "MED-01", createdMedication: false });
    expect(await t.db.$count(schema.medications)).toBe(1);
  });

  it("dá o próximo código da sequência a um produto diferente", async () => {
    const result = await registerStock(
      t.db,
      input({ name: "Dipirona 1g", batchNumber: "D1" }),
      t.userId,
    );
    expect(result).toMatchObject({ medicationCode: "MED-02", createdMedication: true });
    const dipirona = await t.db.query.medications.findFirst({
      where: eq(schema.medications.code, "MED-02"),
    });
    expect(dipirona?.searchName).toBe("dipirona 1g");
  });

  it("recusa lote existente com validade diferente", async () => {
    const error = await registerStock(t.db, input({ expiryDate: "2030-01-01" }), t.userId).catch(
      (e) => e,
    );
    expect(error).toBeInstanceOf(InventoryRuleError);
    expect(error.field).toBe("expiryDate");
  });

  it("recusa produto escolhido que não existe mais", async () => {
    await expect(
      registerStock(t.db, input({ medicationId: "nao-existe" }), t.userId),
    ).rejects.toMatchObject({ field: "name" });
  });

  it("recusa posição bloqueada sem gravar nada", async () => {
    const blocked = t.positionIds["C2-A1-P01"];
    await t.db
      .update(schema.positions)
      .set({ status: "BLOCKED" })
      .where(eq(schema.positions.id, blocked));
    const before = await t.db.$count(schema.medications);

    await expect(
      registerStock(t.db, input({ name: "Produto novo", positionId: blocked }), t.userId),
    ).rejects.toMatchObject({ field: "positionId" });
    expect(await t.db.$count(schema.medications)).toBe(before);
  });

  it("junta na mesma nota os vários medicamentos de uma remessa", async () => {
    const nota = { invoiceNumber: "777001", invoiceSeries: "2" };
    await registerStock(t.db, input({ batchNumber: "NF1", ...nota }), t.userId);
    await registerStock(
      t.db,
      input({ batchNumber: "NF2", name: "Outro produto", ...nota }),
      t.userId,
    );

    const notas = await t.db
      .select()
      .from(schema.invoices)
      .where(eq(schema.invoices.number, "777001"));
    expect(notas).toHaveLength(1);

    const lotes = await t.db
      .select({ invoiceId: schema.batches.invoiceId, numero: schema.batches.batchNumber })
      .from(schema.batches);
    const daNota = lotes.filter((l) => l.invoiceId === notas[0].id).map((l) => l.numero);
    expect(daNota.sort()).toEqual(["NF1", "NF2"]);
  });

  it("mesmo número de nota de fornecedores diferentes são notas diferentes", async () => {
    const nota = { invoiceNumber: "555000", invoiceSeries: "1" };
    await registerStock(t.db, input({ batchNumber: "NF3", ...nota }), t.userId);
    await registerStock(
      t.db,
      input({
        batchNumber: "NF4",
        ...nota,
        supplierCnpj: "11444777000161",
        supplierName: "Outra Distribuidora",
      }),
      t.userId,
    );

    const notas = await t.db
      .select()
      .from(schema.invoices)
      .where(eq(schema.invoices.number, "555000"));
    expect(notas).toHaveLength(2);
  });

  it("guarda de quem veio a remessa e reaproveita o fornecedor pelo CNPJ", async () => {
    const origem = { supplierCnpj: "11222333000181", supplierName: "Pharma Distribuidora" };
    await registerStock(t.db, input({ batchNumber: "LF1", ...origem }), t.userId);
    await registerStock(t.db, input({ batchNumber: "LF2", ...origem }), t.userId);

    const fornecedores = await t.db
      .select()
      .from(schema.suppliers)
      .where(eq(schema.suppliers.cnpj, "11222333000181"));
    expect(fornecedores).toHaveLength(1);

    const lote = await t.db.query.batches.findFirst({
      where: eq(schema.batches.batchNumber, "LF2"),
    });
    expect(lote?.supplierId).toBe(fornecedores[0].id);
  });
});
