import { getTableName, is, Table } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RegisterStockInput } from "@/modules/inventory/register-schema";
import { registerStock } from "@/modules/inventory/register-stock";
import { createTestDb, type TestDb } from "@/test/test-db";
import { dumpDatabase, restoreDatabase, TABLE_ORDER, verifyRestore, wipeDatabase } from "./backup";
import * as schema from "./schema";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb({ corridors: 2, levels: 2, positions: 4 });
});
afterAll(() => t.cleanup());

const entrada = (overrides: Partial<RegisterStockInput> = {}): RegisterStockInput => ({
  name: "Paracetamol 500mg",
  medicationId: undefined,
  invoiceNumber: "500",
  invoiceSeries: "1",
  supplierName: "Dimed S/A Distribuidora",
  supplierCnpj: "92665611000177",
  batchNumber: "B1",
  quantity: 100,
  expiryDate: "2027-05-10",
  positionId: t.positionIds["C1-A1-P01"],
  status: "AVAILABLE",
  notes: null,
  ...overrides,
});

describe("TABLE_ORDER", () => {
  it("cobre todas as tabelas do schema — backup que esquece uma não serve", () => {
    const noSchema = Object.values(schema)
      .filter((valor) => is(valor, Table))
      .map((tabela) => getTableName(tabela))
      .sort();

    expect([...TABLE_ORDER].map((t) => t.nome).sort()).toEqual(noSchema);
  });
});

describe("ensaio de restauração", () => {
  it("salva, apaga tudo e devolve o banco exatamente como estava", async () => {
    await registerStock(t.db, entrada(), t.userId);
    await registerStock(
      t.db,
      entrada({
        batchNumber: "B2",
        name: "Amoxicilina 500mg",
        positionId: t.positionIds["C1-A1-P02"],
      }),
      t.userId,
    );

    const copia = await dumpDatabase(t.db);

    // O arquivo vai para o disco como texto: datas viram string no caminho.
    // Restaurar a partir do objeto em memória esconderia justamente esse erro.
    const comoSaiDoArquivo = JSON.parse(JSON.stringify(copia));

    expect(copia.tabelas.users).toHaveLength(1);
    expect(copia.tabelas.positions).toHaveLength(16);
    expect(copia.tabelas.batches).toHaveLength(2);

    await wipeDatabase(t.db);
    expect(await t.db.$count(schema.stockMovements)).toBe(0);
    expect(await t.db.$count(schema.users)).toBe(0);

    await restoreDatabase(t.db, comoSaiDoArquivo);

    const conferencia = await verifyRestore(t.db, comoSaiDoArquivo);
    expect(conferencia.divergencias).toEqual([]);
    expect(conferencia.ok).toBe(true);
  });

  it("devolve os vínculos, não só as contagens", async () => {
    const lote = await t.db.query.batches.findFirst({
      where: (b, { eq }) => eq(b.batchNumber, "B1"),
    });
    expect(lote?.supplierId).toBeTruthy();
    expect(lote?.invoiceId).toBeTruthy();

    const fornecedor = await t.db.query.suppliers.findFirst();
    expect(fornecedor?.cnpj).toBe("92665611000177");

    // Data volta como Date, não como texto: é o erro que o round-trip em JSON esconde.
    expect(fornecedor?.createdAt).toBeInstanceOf(Date);
  });

  it("recusa restaurar por cima de banco com dados, para não apagar sem querer", async () => {
    const copia = await dumpDatabase(t.db);
    await expect(restoreDatabase(t.db, copia)).rejects.toThrow(/não está vazio/i);
  });
});
