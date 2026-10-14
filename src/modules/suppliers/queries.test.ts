import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerStock } from "@/modules/inventory/register-stock";
import type { RegisterStockInput } from "@/modules/inventory/register-schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import { getSupplierDetail, listSuppliers } from "./queries";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb({ corridors: 2, levels: 2, positions: 4 });
});
afterAll(() => t.cleanup());

const DIMED = { supplierName: "Dimed S/A Distribuidora", supplierCnpj: "92665611000177" };
const OUTRA = { supplierName: "Outra Distribuidora", supplierCnpj: "11222333000181" };

const input = (overrides: Partial<RegisterStockInput> = {}): RegisterStockInput => ({
  name: "Paracetamol 500mg",
  medicationId: undefined,
  invoiceNumber: "100",
  invoiceSeries: "1",
  ...DIMED,
  batchNumber: "L1",
  quantity: 100,
  expiryDate: "2027-05-10",
  positionId: t.positionIds["C1-A1-P01"],
  status: "AVAILABLE",
  notes: null,
  ...overrides,
});

beforeAll(async () => {
  // Dimed: 2 notas, 3 lotes, 2 medicamentos, 330 unidades.
  await registerStock(t.db, input({ batchNumber: "D1", quantity: 100 }), t.userId);
  await registerStock(
    t.db,
    input({ batchNumber: "D2", quantity: 80, positionId: t.positionIds["C1-A1-P02"] }),
    t.userId,
  );
  await registerStock(
    t.db,
    input({
      invoiceNumber: "200",
      name: "Amoxicilina 500mg",
      batchNumber: "D3",
      quantity: 150,
      positionId: t.positionIds["C1-A1-P03"],
    }),
    t.userId,
  );
  // Outra: 1 nota, 1 lote, 1 medicamento, 40 unidades.
  await registerStock(
    t.db,
    input({
      ...OUTRA,
      invoiceNumber: "900",
      name: "Omeprazol 20mg",
      batchNumber: "O1",
      quantity: 40,
      positionId: t.positionIds["C2-A1-P01"],
    }),
    t.userId,
  );
});

describe("listSuppliers", () => {
  it("conta notas, lotes, medicamentos e unidades sem multiplicar pelas junções", async () => {
    const lista = await listSuppliers(t.db);
    const dimed = lista.find((f) => f.cnpj === DIMED.supplierCnpj);

    expect(dimed).toMatchObject({
      name: "Dimed S/A Distribuidora",
      invoices: 2,
      batches: 3,
      medications: 2,
      units: 330,
    });
  });

  it("separa os fornecedores e ordena por nome", async () => {
    const lista = await listSuppliers(t.db);
    expect(lista.map((f) => f.name)).toEqual([
      "Dimed S/A Distribuidora",
      "Outra Distribuidora",
    ]);
    expect(lista.find((f) => f.cnpj === OUTRA.supplierCnpj)).toMatchObject({
      invoices: 1,
      batches: 1,
      medications: 1,
      units: 40,
    });
  });
});

describe("getSupplierDetail", () => {
  it("entrega as notas do fornecedor com os itens de cada uma", async () => {
    const lista = await listSuppliers(t.db);
    const dimed = lista.find((f) => f.cnpj === DIMED.supplierCnpj)!;

    const detalhe = await getSupplierDetail(t.db, dimed.id);
    expect(detalhe?.name).toBe("Dimed S/A Distribuidora");
    expect(detalhe?.invoices.map((n) => n.number)).toEqual(["200", "100"]);

    const nota100 = detalhe?.invoices.find((n) => n.number === "100");
    expect(nota100?.items.map((i) => i.batchNumber).sort()).toEqual(["D1", "D2"]);
    expect(nota100?.items[0].positionCode).toBeTruthy();
  });

  it("devolve nulo para fornecedor que não existe", async () => {
    expect(await getSupplierDetail(t.db, "nao-existe")).toBeNull();
  });
});
