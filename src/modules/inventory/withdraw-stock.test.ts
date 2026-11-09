import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { pedidoDeTeste } from "@/test/pedido-de-teste";
import { createTestDb, type TestDb } from "@/test/test-db";
import { StockItemNotFoundError } from "./delete-stock-item";
import type { RegisterStockInput } from "./register-schema";
import { registerStock } from "./register-stock";
import { WithdrawStockSchema } from "./withdraw-schema";
import {
  InsufficientStockError,
  MixedMedicationError,
  UnavailableStockError,
  withdrawStock,
} from "./withdraw-stock";

let t: TestDb;
/** Paracetamol em três posições: 50, 30 e 70 unidades. */
let posA: string;
let posB: string;
let posC: string;
/** Pedido aberto de Paracetamol: toda saída é para um pedido. */
let ped: string;

const entry = (overrides: Partial<RegisterStockInput> = {}): RegisterStockInput => ({
  name: "Paracetamol 500mg",
  medicationId: undefined,
  invoiceNumber: "128449",
  invoiceSeries: "1",
  supplierName: "Dimed S/A Distribuidora",
  supplierCnpj: "92665611000177",
  batchNumber: "L001",
  quantity: 50,
  expiryDate: "2027-10-01",
  positionId: t.positionIds["C1-A1-P01"],
  status: "AVAILABLE",
  notes: null,
  ...overrides,
});

beforeEach(async () => {
  t = await createTestDb({ positions: 4 });
  ({ stockItemId: posA } = await registerStock(t.db, entry(), t.userId));
  ({ stockItemId: posB } = await registerStock(
    t.db,
    entry({ batchNumber: "L002", expiryDate: "2027-05-01", quantity: 30, positionId: t.positionIds["C1-A1-P02"] }),
    t.userId,
  ));
  ({ stockItemId: posC } = await registerStock(
    t.db,
    entry({ batchNumber: "L003", expiryDate: "2027-12-01", quantity: 70, positionId: t.positionIds["C1-A1-P03"] }),
    t.userId,
  ));
  const [med] = await t.db.select().from(schema.medications);
  ped = await pedidoDeTeste(t, med.id);
});
afterEach(() => t.cleanup());

const quantityOf = async (id: string) =>
  (await t.db.query.stockItems.findFirst({ where: eq(schema.stockItems.id, id) }))?.quantity;
const exits = () =>
  t.db.select().from(schema.stockMovements).where(eq(schema.stockMovements.type, "EXIT"));

describe("withdrawStock — uma posição", () => {
  it("desconta e registra a movimentação com lote, validade e saldo antes/depois", async () => {
    const result = await withdrawStock(t.db, { orderId: ped, lines: [{ stockItemId: posA, quantity: 20 }] }, t.userId);

    expect(result).toMatchObject({
      medicationName: "Paracetamol 500mg",
      medicationCode: "MED-01",
      quantity: 20,
      medicationDeactivated: false,
    });
    expect(result.lines[0]).toMatchObject({
      positionCode: "C1-A1-P01",
      batchNumber: "L001",
      expiryDate: "2027-10-01",
      quantityBefore: 50,
      quantityAfter: 30,
    });
    expect(await quantityOf(posA)).toBe(30);

    const [movement] = await exits();
    expect(movement).toMatchObject({ quantity: 20, quantityBefore: 50, quantityAfter: 30, userId: t.userId });
    expect(movement.fromPositionId).toBe(t.positionIds["C1-A1-P01"]);
  });

  it("recusa quantidade maior que o disponível na posição, sem alterar o estoque", async () => {
    const error = await withdrawStock(
      t.db,
      { orderId: ped, lines: [{ stockItemId: posB, quantity: 31 }] },
      t.userId,
    ).catch((e) => e);

    expect(error).toBeInstanceOf(InsufficientStockError);
    expect(error.message).toContain("maior que o estoque disponível na posição C1-A1-P02");
    expect(await quantityOf(posB)).toBe(30);
    expect(await exits()).toHaveLength(0);
  });

  it("recusa registro que não existe mais", async () => {
    await expect(
      withdrawStock(t.db, { orderId: ped, lines: [{ stockItemId: "nao-existe", quantity: 1 }] }, t.userId),
    ).rejects.toBeInstanceOf(StockItemNotFoundError);
  });
});

describe("withdrawStock — várias posições", () => {
  it("retira de duas posições e atualiza cada saldo individualmente", async () => {
    const result = await withdrawStock(
      t.db,
      {
        orderId: ped,
        lines: [
          { stockItemId: posA, quantity: 40 },
          { stockItemId: posB, quantity: 20 },
        ],
        reason: "Separação para enfermagem",
      },
      t.userId,
    );

    expect(result.quantity).toBe(60);
    expect(result.lines.map((l) => [l.positionCode, l.quantityBefore, l.quantityAfter])).toEqual([
      ["C1-A1-P01", 50, 10],
      ["C1-A1-P02", 30, 10],
    ]);
    expect(await quantityOf(posA)).toBe(10);
    expect(await quantityOf(posB)).toBe(10);
    expect(await quantityOf(posC)).toBe(70);

    const movements = await exits();
    expect(movements).toHaveLength(2);
    expect(movements.every((m) => m.reason === "Separação para enfermagem")).toBe(true);
  });

  it("não grava nada quando uma das posições não tem saldo", async () => {
    const error = await withdrawStock(
      t.db,
      {
        orderId: ped,
        lines: [
          { stockItemId: posA, quantity: 50 },
          { stockItemId: posB, quantity: 40 },
        ],
      },
      t.userId,
    ).catch((e) => e);

    expect(error).toBeInstanceOf(InsufficientStockError);
    expect(await quantityOf(posA)).toBe(50);
    expect(await quantityOf(posB)).toBe(30);
    expect(await exits()).toHaveLength(0);
  });

  it("recusa posições de medicamentos diferentes", async () => {
    const outro = await registerStock(
      t.db,
      entry({ name: "Dipirona 1g", batchNumber: "D1", positionId: t.positionIds["C1-A1-P04"] }),
      t.userId,
    );

    await expect(
      withdrawStock(
        t.db,
        { orderId: ped, lines: [{ stockItemId: posA, quantity: 1 }, { stockItemId: outro.stockItemId, quantity: 1 }] },
        t.userId,
      ),
    ).rejects.toBeInstanceOf(MixedMedicationError);
    expect(await quantityOf(posA)).toBe(50);
  });

  it("zera as posições e desativa o produto sem estoque", async () => {
    const result = await withdrawStock(
      t.db,
      {
        orderId: ped,
        lines: [
          { stockItemId: posA, quantity: 50 },
          { stockItemId: posB, quantity: 30 },
          { stockItemId: posC, quantity: 70 },
        ],
      },
      t.userId,
    );

    expect(result.medicationDeactivated).toBe(true);
    expect((await t.db.query.medications.findFirst())?.active).toBe(false);
    expect(await quantityOf(posA)).toBe(0);
  });
});

describe("withdrawStock — situação do lote", () => {
  it.each([
    ["QUARANTINE" as const, "em quarentena"],
    ["BLOCKED" as const, "bloqueado"],
  ])("recusa saída de lote %s sem alterar nada", async (status, texto) => {
    await t.db
      .update(schema.stockItems)
      .set({ status })
      .where(eq(schema.stockItems.id, posA));

    const error = await withdrawStock(
      t.db,
      { orderId: ped, lines: [{ stockItemId: posA, quantity: 1 }] },
      t.userId,
    ).catch((e) => e);

    expect(error).toBeInstanceOf(UnavailableStockError);
    expect(error.message).toContain(texto);
    expect(error.message).toContain("Verifique a situação do lote");
    expect(await quantityOf(posA)).toBe(50);
    expect(await exits()).toHaveLength(0);
  });

  it("uma posição retida cancela a saída inteira", async () => {
    await t.db
      .update(schema.stockItems)
      .set({ status: "BLOCKED" })
      .where(eq(schema.stockItems.id, posB));

    await expect(
      withdrawStock(
        t.db,
        {
          orderId: ped,
          lines: [
            { stockItemId: posA, quantity: 10 },
            { stockItemId: posB, quantity: 10 },
          ],
        },
        t.userId,
      ),
    ).rejects.toBeInstanceOf(UnavailableStockError);

    expect(await quantityOf(posA)).toBe(50);
    expect(await quantityOf(posB)).toBe(30);
    expect(await exits()).toHaveLength(0);
  });
});

describe("withdrawStock — concorrência", () => {
  it("duas saídas seguidas nunca deixam o estoque negativo", async () => {
    await withdrawStock(t.db, { orderId: ped, lines: [{ stockItemId: posA, quantity: 40 }] }, t.userId);
    // Segunda pessoa ainda via 50 na tela e pede 40.
    await expect(
      withdrawStock(t.db, { orderId: ped, lines: [{ stockItemId: posA, quantity: 40 }] }, t.userId),
    ).rejects.toBeInstanceOf(InsufficientStockError);

    expect(await quantityOf(posA)).toBe(10);
    expect(await exits()).toHaveLength(1);
  });

  it("saídas simultâneas da mesma posição não ultrapassam o saldo", async () => {
    const results = await Promise.allSettled([
      withdrawStock(t.db, { orderId: ped, lines: [{ stockItemId: posC, quantity: 40 }] }, t.userId),
      withdrawStock(t.db, { orderId: ped, lines: [{ stockItemId: posC, quantity: 40 }] }, t.userId),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await quantityOf(posC)).toBe(30);
    expect(await exits()).toHaveLength(1);
  });
});

describe("WithdrawStockSchema", () => {
  const parse = (quantity: unknown) =>
    WithdrawStockSchema.safeParse({ orderId: "p", lines: [{ stockItemId: "x", quantity }], reason: "" });

  it("aceita apenas números inteiros positivos", () => {
    expect(parse(20).success).toBe(true);
    expect(parse("20").success).toBe(true);
    expect(parse(0).error?.issues[0].message).toBe("A quantidade deve ser maior que zero.");
    expect(parse(-5).error?.issues[0].message).toBe("A quantidade deve ser maior que zero.");
    expect(parse(2.5).error?.issues[0].message).toBe("A quantidade deve ser um número inteiro.");
    expect(parse("").error?.issues[0].message).toBe("Informe a quantidade a retirar.");
    expect(parse("abc").error?.issues[0].message).toBe("Informe a quantidade a retirar.");
  });

  it("exige ao menos uma posição e recusa posição repetida", () => {
    expect(WithdrawStockSchema.safeParse({ orderId: "p", lines: [] }).error?.issues[0].message).toBe(
      "Informe a quantidade em pelo menos uma posição.",
    );
    expect(
      WithdrawStockSchema.safeParse({
        orderId: "p",
        lines: [
          { stockItemId: "x", quantity: 1 },
          { stockItemId: "x", quantity: 2 },
        ],
      }).error?.issues[0].message,
    ).toBe("A mesma posição foi informada duas vezes.");
  });

  it("deixa a observação opcional", () => {
    const base = { orderId: "p", lines: [{ stockItemId: "x", quantity: 1 }] };
    expect(WithdrawStockSchema.parse(base).reason).toBeUndefined();
    expect(WithdrawStockSchema.parse({ ...base, reason: " Separação " }).reason).toBe("Separação");
  });

  it("não aceita saída sem pedido", () => {
    expect(
      WithdrawStockSchema.safeParse({ lines: [{ stockItemId: "x", quantity: 1 }] }).error?.issues[0].message,
    ).toBe("Escolha para qual pedido é a separação.");
  });
});
