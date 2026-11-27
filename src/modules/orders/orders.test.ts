import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import type { RegisterStockInput } from "@/modules/inventory/register-schema";
import { registerStock } from "@/modules/inventory/register-stock";
import { InsufficientStockError, withdrawStock } from "@/modules/inventory/withdraw-stock";
import { NovoPedidoSchema } from "./order-schema";
import {
  disponibilidadeParaPedido,
  adicionarItem,
  cancelarPedido,
  concluirPedido,
  criarPedido,
  PedidoError,
  removerItem,
} from "./orders";

let t: TestDb;
/** Paracetamol: 50 em P01 e 30 em P02. Dipirona: 40 em P03. */
let paraA: string;
let paraB: string;
let dipi: string;
let paracetamolId: string;
let dipironaId: string;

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

// CPF e telefone são obrigatórios para abrir o pedido: o padrão já os traz.
const cliente = (overrides: Record<string, string> = {}) =>
  NovoPedidoSchema.parse({
    customerName: "Clínica Bem Estar",
    customerDocument: "529.982.247-25",
    customerPhone: "(51) 99999-8888",
    ...overrides,
  });

beforeEach(async () => {
  t = await createTestDb({ positions: 4 });
  ({ stockItemId: paraA } = await registerStock(t.db, entry(), t.userId));
  ({ stockItemId: paraB } = await registerStock(
    t.db,
    entry({ batchNumber: "L002", quantity: 30, positionId: t.positionIds["C1-A1-P02"] }),
    t.userId,
  ));
  ({ stockItemId: dipi } = await registerStock(
    t.db,
    entry({ name: "Dipirona 1g", batchNumber: "D001", quantity: 40, positionId: t.positionIds["C1-A1-P03"] }),
    t.userId,
  ));
  const meds = await t.db.select().from(schema.medications);
  paracetamolId = meds.find((m) => m.name.startsWith("Paracetamol"))!.id;
  dipironaId = meds.find((m) => m.name.startsWith("Dipirona"))!.id;
});
afterEach(() => t.cleanup());

const quantidade = async (id: string) =>
  (await t.db.query.stockItems.findFirst({ where: eq(schema.stockItems.id, id) }))?.quantity;
const eventos = (orderId: string) =>
  t.db.select().from(schema.orderEvents).where(eq(schema.orderEvents.orderId, orderId));
const pedido = async (id: string) =>
  (await t.db.select().from(schema.orders).where(eq(schema.orders.id, id)))[0];

describe("abrir pedido", () => {
  it("numera em sequência e registra quem abriu", async () => {
    const a = await criarPedido(t.db, cliente(), t.userId);
    const b = await criarPedido(t.db, cliente({ customerName: "Maria Souza" }), t.userId);
    expect([a.number, b.number]).toEqual([1, 2]);
    const [ev] = await eventos(a.id);
    expect(ev).toMatchObject({ type: "CREATED", userId: t.userId });
  });

  it("reaproveita o cliente pelo nome, sem acento nem caixa, e mantém o telefone que já estava", async () => {
    await criarPedido(t.db, cliente({ customerPhone: "(51) 3333-4444" }), t.userId);
    await criarPedido(
      t.db,
      cliente({ customerName: "CLINICA bem estar", customerPhone: "(51) 99999-8888" }),
      t.userId,
    );
    const todos = await t.db.select().from(schema.customers);
    expect(todos).toHaveLength(1);
    expect(todos[0].phone).toBe("5133334444");
  });

  it("mesmo nome com documentos diferentes são clientes diferentes", async () => {
    await criarPedido(t.db, cliente({ customerName: "João Silva", customerDocument: "529.982.247-25" }), t.userId);
    await criarPedido(t.db, cliente({ customerName: "João Silva", customerDocument: "111.444.777-35" }), t.userId);
    expect(await t.db.select().from(schema.customers)).toHaveLength(2);
  });

  it("exige CPF ou CNPJ e telefone para abrir o pedido", () => {
    expect(NovoPedidoSchema.safeParse({ customerName: "Ana" }).success).toBe(false);
    expect(
      NovoPedidoSchema.safeParse({ customerName: "Ana", customerDocument: "529.982.247-25" }).success,
    ).toBe(false);
    expect(
      NovoPedidoSchema.safeParse({ customerName: "Ana", customerPhone: "(51) 99999-8888" }).success,
    ).toBe(false);
  });

  it("recusa CPF com dígito errado", () => {
    expect(NovoPedidoSchema.safeParse({ customerName: "Ana", customerDocument: "529.982.247-26" }).success).toBe(
      false,
    );
  });
});

describe("itens do pedido", () => {
  it("não deixa o mesmo medicamento duas vezes", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 10 }, t.userId);
    await expect(
      adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 5 }, t.userId),
    ).rejects.toBeInstanceOf(PedidoError);
  });

  it("tira item sem separação e registra no histórico", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 10 }, t.userId);
    const [item] = await t.db.select().from(schema.orderItems);
    await removerItem(t.db, p.id, item.id, t.userId);
    expect(await t.db.select().from(schema.orderItems)).toHaveLength(0);
    expect((await eventos(p.id)).map((e) => e.type)).toEqual(["CREATED", "ITEM_ADDED", "ITEM_REMOVED"]);
  });
});

describe("separar para o pedido", () => {
  it("a saída fica ligada ao pedido e baixa o estoque", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 60 }, t.userId);
    await withdrawStock(
      t.db,
      { lines: [{ stockItemId: paraA, quantity: 50 }, { stockItemId: paraB, quantity: 10 }], orderId: p.id },
      t.userId,
    );
    expect(await quantidade(paraA)).toBe(0);
    expect(await quantidade(paraB)).toBe(20);
    const saidas = await t.db.select().from(schema.stockMovements).where(eq(schema.stockMovements.orderId, p.id));
    expect(saidas).toHaveLength(2);
  });

  it("não deixa separar mais do que o pedido pede — e nada sai", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 20 }, t.userId);
    await withdrawStock(t.db, { lines: [{ stockItemId: paraA, quantity: 15 }], orderId: p.id }, t.userId);
    await expect(
      withdrawStock(t.db, { lines: [{ stockItemId: paraB, quantity: 10 }], orderId: p.id }, t.userId),
    ).rejects.toThrow("só mais 5 unidades");
    expect(await quantidade(paraB)).toBe(30);
  });

  it("recusa pedido já concluído", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 20 }, t.userId);
    await withdrawStock(t.db, { lines: [{ stockItemId: paraA, quantity: 20 }], orderId: p.id }, t.userId);
    await concluirPedido(t.db, p.id, t.userId);
    await expect(
      withdrawStock(t.db, { lines: [{ stockItemId: dipi, quantity: 1 }], orderId: p.id }, t.userId),
    ).rejects.toBeInstanceOf(PedidoError);
    expect(await quantidade(dipi)).toBe(40);
  });

  it("as travas de sempre continuam: saldo da posição", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, p.id, { medicationId: dipironaId, quantity: 40 }, t.userId);
    await expect(
      withdrawStock(t.db, { lines: [{ stockItemId: dipi, quantity: 41 }], orderId: p.id }, t.userId),
    ).rejects.toBeInstanceOf(InsufficientStockError);
  });

  it("item com separação não pode ser tirado", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 20 }, t.userId);
    await withdrawStock(t.db, { lines: [{ stockItemId: paraA, quantity: 5 }], orderId: p.id }, t.userId);
    const [item] = await t.db.select().from(schema.orderItems);
    await expect(removerItem(t.db, p.id, item.id, t.userId)).rejects.toBeInstanceOf(PedidoError);
  });
});

describe("fechar o pedido", () => {
  it("conclui registrando o que ficou incompleto, e depois não aceita mais nada", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 20 }, t.userId);
    await adicionarItem(t.db, p.id, { medicationId: dipironaId, quantity: 5 }, t.userId);
    await withdrawStock(t.db, { lines: [{ stockItemId: paraA, quantity: 20 }], orderId: p.id }, t.userId);
    await concluirPedido(t.db, p.id, t.userId);

    expect(await pedido(p.id)).toMatchObject({ status: "DONE", closedBy: t.userId });
    const fim = (await eventos(p.id)).find((e) => e.type === "DONE");
    expect(fim?.detail).toContain("Dipirona 1g (faltaram 5)");

    await expect(
      withdrawStock(t.db, { lines: [{ stockItemId: dipi, quantity: 1 }], orderId: p.id }, t.userId),
    ).rejects.toBeInstanceOf(PedidoError);
    await expect(
      adicionarItem(t.db, p.id, { medicationId: dipironaId, quantity: 1 }, t.userId),
    ).rejects.toBeInstanceOf(PedidoError);
  });

  it("não conclui pedido sem nenhuma separação", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 20 }, t.userId);
    await expect(concluirPedido(t.db, p.id, t.userId)).rejects.toBeInstanceOf(PedidoError);
  });

  it("cancela com motivo enquanto nada saiu", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await cancelarPedido(t.db, p.id, "Cliente desistiu", t.userId);
    expect(await pedido(p.id)).toMatchObject({ status: "CANCELED", cancelReason: "Cliente desistiu" });
  });

  it("cancelar depois de separar devolve cada unidade à posição de onde saiu", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 80 }, t.userId);
    await withdrawStock(
      t.db,
      { lines: [{ stockItemId: paraA, quantity: 50 }, { stockItemId: paraB, quantity: 10 }], orderId: p.id },
      t.userId,
    );
    // P01 zerou e o produto ainda tem P02; agora tudo volta.
    expect(await quantidade(paraA)).toBe(0);

    const { devolvidas } = await cancelarPedido(t.db, p.id, "Cliente desistiu", t.userId);
    expect(devolvidas).toBe(60);
    expect(await quantidade(paraA)).toBe(50);
    expect(await quantidade(paraB)).toBe(30);

    const retornos = await t.db
      .select()
      .from(schema.stockMovements)
      .where(eq(schema.stockMovements.type, "RETURN"));
    expect(retornos).toHaveLength(2);
    expect(retornos.every((r) => r.orderId === p.id && r.toPositionId)).toBe(true);
    expect(await pedido(p.id)).toMatchObject({ status: "CANCELED" });
    const cancelado = (await eventos(p.id)).find((e) => e.type === "CANCELED");
    expect(cancelado?.detail).toContain("60 unidades voltaram ao estoque");
  });

  it("devolve mesmo quando o registro da posição foi apagado, e reativa o produto", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, p.id, { medicationId: dipironaId, quantity: 40 }, t.userId);
    await withdrawStock(t.db, { lines: [{ stockItemId: dipi, quantity: 40 }], orderId: p.id }, t.userId);
    await t.db.delete(schema.stockItems).where(eq(schema.stockItems.id, dipi));
    expect((await t.db.select().from(schema.medications).where(eq(schema.medications.id, dipironaId)))[0].active).toBe(false);

    await cancelarPedido(t.db, p.id, "Erro de digitação", t.userId);
    const [volta] = await t.db.select().from(schema.stockItems).where(eq(schema.stockItems.positionId, t.positionIds["C1-A1-P03"]));
    expect(volta).toMatchObject({ quantity: 40, status: "AVAILABLE" });
    expect((await t.db.select().from(schema.medications).where(eq(schema.medications.id, dipironaId)))[0].active).toBe(true);
  });

  it("pedido concluído não se cancela", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 20 }, t.userId);
    await withdrawStock(t.db, { lines: [{ stockItemId: paraA, quantity: 20 }], orderId: p.id }, t.userId);
    await concluirPedido(t.db, p.id, t.userId);
    await expect(cancelarPedido(t.db, p.id, "Desistiu", t.userId)).rejects.toBeInstanceOf(PedidoError);
    expect(await quantidade(paraA)).toBe(30);
  });
});

describe("não se promete o que não há", () => {
  it("recusa item maior que o estoque liberado", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    // Paracetamol: 50 + 30 = 80 liberadas.
    await expect(
      adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 81 }, t.userId),
    ).rejects.toThrow("Só há 80 unidades");
    await adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 80 }, t.userId);
  });

  it("lote vencido e lote retido não contam", async () => {
    await registerStock(
      t.db,
      entry({ batchNumber: "VELHO", quantity: 278, expiryDate: "2020-01-01", positionId: t.positionIds["C1-A1-P04"] }),
      t.userId,
    );
    const [retido] = await t.db
      .update(schema.stockItems)
      .set({ status: "QUARANTINE" })
      .where(eq(schema.stockItems.id, paraB))
      .returning();
    expect(retido.status).toBe("QUARANTINE");

    const d = await disponibilidadeParaPedido(t.db, paracetamolId);
    expect(d).toMatchObject({ liberadas: 50, vencidas: 278, retidas: 30, reservadas: 0, disponivel: 50 });

    const p = await criarPedido(t.db, cliente(), t.userId);
    await expect(
      adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 51 }, t.userId),
    ).rejects.toThrow("278 vencidas e 30 retidas não podem ir para cliente");
  });

  it("o que outro pedido aberto reservou não é prometido de novo", async () => {
    const a = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, a.id, { medicationId: dipironaId, quantity: 30 }, t.userId);
    const b = await criarPedido(t.db, cliente({ customerName: "Maria Souza" }), t.userId);
    await expect(
      adicionarItem(t.db, b.id, { medicationId: dipironaId, quantity: 11 }, t.userId),
    ).rejects.toThrow("30 já estão reservadas para outros pedidos abertos");
    await adicionarItem(t.db, b.id, { medicationId: dipironaId, quantity: 10 }, t.userId);
  });

  it("pedido cancelado devolve a reserva", async () => {
    const a = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, a.id, { medicationId: dipironaId, quantity: 40 }, t.userId);
    await cancelarPedido(t.db, a.id, "Desistiu", t.userId);
    expect((await disponibilidadeParaPedido(t.db, dipironaId)).disponivel).toBe(40);
  });

  it("lote vencido não sai para pedido, mesmo pedido à força", async () => {
    const { stockItemId: velho } = await registerStock(
      t.db,
      entry({ batchNumber: "VELHO", quantity: 278, expiryDate: "2020-01-01", positionId: t.positionIds["C1-A1-P04"] }),
      t.userId,
    );
    const p = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, p.id, { medicationId: paracetamolId, quantity: 10 }, t.userId);
    await expect(
      withdrawStock(t.db, { lines: [{ stockItemId: velho, quantity: 5 }], orderId: p.id }, t.userId),
    ).rejects.toThrow("vencido e não pode ir para o cliente");
    expect(await quantidade(velho)).toBe(278);
  });
});

describe("separar pelo mapa para pedido sem o remédio", () => {
  it("o remédio entra no pedido com a quantidade separada", async () => {
    const p = await criarPedido(t.db, cliente(), t.userId);
    await withdrawStock(t.db, { lines: [{ stockItemId: paraA, quantity: 12 }], orderId: p.id }, t.userId);

    const [item] = await t.db.select().from(schema.orderItems);
    expect(item).toMatchObject({ orderId: p.id, medicationId: paracetamolId, quantity: 12 });
    expect(await quantidade(paraA)).toBe(38);
    expect((await eventos(p.id)).map((e) => e.type)).toContain("ITEM_ADDED");
  });

  it("bloqueia quando a caixa já está prometida a outro pedido", async () => {
    // Dipirona: 40 no estoque, todas reservadas para o pedido A.
    const a = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, a.id, { medicationId: dipironaId, quantity: 40 }, t.userId);
    const b = await criarPedido(t.db, cliente({ customerName: "Maria Souza" }), t.userId);

    await expect(
      withdrawStock(t.db, { lines: [{ stockItemId: dipi, quantity: 1 }], orderId: b.id }, t.userId),
    ).rejects.toThrow("reservadas para outros pedidos abertos");
    expect(await quantidade(dipi)).toBe(40);
    expect(await t.db.select().from(schema.orderItems)).toHaveLength(1);
  });

  it("libera o que sobra além das reservas", async () => {
    const a = await criarPedido(t.db, cliente(), t.userId);
    await adicionarItem(t.db, a.id, { medicationId: dipironaId, quantity: 30 }, t.userId);
    const b = await criarPedido(t.db, cliente({ customerName: "Maria Souza" }), t.userId);

    await expect(
      withdrawStock(t.db, { lines: [{ stockItemId: dipi, quantity: 11 }], orderId: b.id }, t.userId),
    ).rejects.toBeInstanceOf(PedidoError);
    await withdrawStock(t.db, { lines: [{ stockItemId: dipi, quantity: 10 }], orderId: b.id }, t.userId);
    expect(await quantidade(dipi)).toBe(30);
  });
});
