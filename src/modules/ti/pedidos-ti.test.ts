import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import { topClientes, topSaidas } from "./queries";

/**
 * Os pedidos na tela da T.I.:
 *
 *   Clínica   dois pedidos concluídos há pouco: 300 + 20 un, dois remédios
 *   Hospital  um pedido concluído há pouco: 100 un
 *   Farmácia  pedido cancelado — as 999 un voltaram ao estoque
 *   Posto     pedido ainda aberto — 50 un separadas, não entregues
 *   Asilo     pedido concluído há 100 dias, fora da janela de 30
 */
let t: TestDb;
const agora = new Date("2026-11-09T12:00:00Z");
const dias = (n: number) => new Date(agora.getTime() - n * 24 * 60 * 60 * 1000);

beforeAll(async () => {
  t = await createTestDb();
  const userId = t.userId;

  const [dipirona, insulina] = await t.db
    .insert(schema.medications)
    .values([
      { code: "MED-01", name: "Dipirona 500mg", searchName: "dipirona 500mg" },
      { code: "MED-02", name: "Insulina NPH", searchName: "insulina nph" },
    ])
    .returning({ id: schema.medications.id });
  const [l1, l2] = await t.db
    .insert(schema.batches)
    .values([
      {
        medicationId: dipirona.id,
        batchNumber: "L1",
        expiryDate: "2028-12-31",
      },
      {
        medicationId: insulina.id,
        batchNumber: "L2",
        expiryDate: "2028-12-31",
      },
    ])
    .returning({ id: schema.batches.id });

  const nomes = ["Clínica", "Hospital", "Farmácia", "Posto", "Asilo"];
  const clientes = await t.db
    .insert(schema.customers)
    .values(nomes.map((name) => ({ name, searchName: name.toLowerCase() })))
    .returning({ id: schema.customers.id, name: schema.customers.name });
  const cliente = Object.fromEntries(clientes.map((c) => [c.name, c.id]));

  const pedido = async (
    numero: number,
    nome: string,
    status: schema.OrderStatus,
    fechadoHa: number | null,
  ) => {
    const [p] = await t.db
      .insert(schema.orders)
      .values({
        number: numero,
        customerId: cliente[nome],
        status,
        createdBy: userId,
        closedBy: fechadoHa === null ? null : userId,
        closedAt: fechadoHa === null ? null : dias(fechadoHa),
      })
      .returning({ id: schema.orders.id });
    return p.id;
  };
  const c1 = await pedido(1, "Clínica", "DONE", 5);
  const c2 = await pedido(2, "Clínica", "DONE", 2);
  const h1 = await pedido(3, "Hospital", "DONE", 3);
  const f1 = await pedido(4, "Farmácia", "CANCELED", 1);
  const p1 = await pedido(5, "Posto", "OPEN", null);
  const a1 = await pedido(6, "Asilo", "DONE", 100);

  const saida = (
    orderId: string,
    batchId: string,
    quantity: number,
    ha: number,
  ) => ({
    type: "EXIT" as const,
    batchId,
    quantity,
    userId,
    orderId,
    createdAt: dias(ha),
  });
  await t.db
    .insert(schema.stockMovements)
    .values([
      saida(c1, l1.id, 300, 6),
      saida(c2, l2.id, 20, 2),
      saida(h1, l1.id, 100, 3),
      saida(f1, l1.id, 999, 2),
      saida(p1, l1.id, 50, 1),
      saida(a1, l1.id, 70, 101),
    ]);
});

afterAll(() => t.cleanup());

describe("topClientes", () => {
  it("ordena por unidades entregues em pedidos concluídos", async () => {
    const r = await topClientes(t.db, 30, agora);
    expect(r.map((c) => [c.name, c.units])).toEqual([
      ["Clínica", 320],
      ["Hospital", 100],
    ]);
  });

  it("conta pedidos e medicamentos diferentes", async () => {
    const [clinica] = await topClientes(t.db, 30, agora);
    expect(clinica).toMatchObject({ pedidos: 2, medicamentos: 2 });
  });

  it("deixa de fora pedido cancelado, aberto e concluído fora da janela", async () => {
    const nomes = (await topClientes(t.db, 30, agora)).map((c) => c.name);
    expect(nomes).not.toContain("Farmácia");
    expect(nomes).not.toContain("Posto");
    expect(nomes).not.toContain("Asilo");
  });

  it("a janela maior alcança o pedido concluído há 100 dias", async () => {
    const nomes = (await topClientes(t.db, 365, agora)).map((c) => c.name);
    expect(nomes).toContain("Asilo");
  });
});

describe("topSaidas com pedidos", () => {
  it("não conta como saída o que voltou ao estoque por pedido cancelado", async () => {
    const [dipirona] = await topSaidas(t.db, 30, agora);
    // 300 (Clínica) + 100 (Hospital) + 50 (Posto, aberto: já saiu da prateleira).
    // Os 999 da Farmácia, cancelado, não entram.
    expect(dipirona.units).toBe(450);
  });
});
