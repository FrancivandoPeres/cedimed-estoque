import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import {
  desde,
  resumoDasContas,
  topEntradas,
  topFornecedores,
  topParados,
  topSaidas,
} from "./queries";

/**
 * Um galpão pequeno e inventado, montado para as perguntas da tela da T.I.:
 *
 *   Dipirona   saiu muito e há pouco tempo
 *   Insulina   saiu pouco
 *   Soro       tem estoque e nunca saiu — o caso que o ranking de parados existe para pegar
 *   Heparina   saiu, mas há 200 dias (fora da janela)
 */
let t: TestDb;
let agora: Date;
let userId: string;
const med: Record<string, string> = {};

const dias = (n: number) => new Date(agora.getTime() - n * 24 * 60 * 60 * 1000);

beforeAll(async () => {
  t = await createTestDb();
  agora = new Date("2026-10-18T12:00:00Z");
  userId = t.userId;

  const posicoes = Object.values(t.positionIds);

  const [forte, fraco] = await t.db
    .insert(schema.suppliers)
    .values([
      { name: "Panpharma", cnpj: "11111111111111", searchName: "panpharma" },
      { name: "Profarma", cnpj: "22222222222222", searchName: "profarma" },
    ])
    .returning({ id: schema.suppliers.id });

  const notas = await t.db
    .insert(schema.invoices)
    .values([
      { supplierId: forte.id, number: "1", series: "1" },
      { supplierId: forte.id, number: "2", series: "1" },
      { supplierId: fraco.id, number: "9", series: "1" },
    ])
    .returning({ id: schema.invoices.id });

  const criados = await t.db
    .insert(schema.medications)
    .values([
      { code: "MED-01", name: "Dipirona 500mg", searchName: "dipirona 500mg" },
      { code: "MED-02", name: "Insulina NPH", searchName: "insulina nph" },
      { code: "MED-03", name: "Soro fisiológico", searchName: "soro fisiologico" },
      { code: "MED-04", name: "Heparina", searchName: "heparina" },
    ])
    .returning({ id: schema.medications.id, code: schema.medications.code });
  for (const m of criados) med[m.code] = m.id;

  const lotes = await t.db
    .insert(schema.batches)
    .values([
      { medicationId: med["MED-01"], batchNumber: "L1", expiryDate: "2027-12-31", supplierId: forte.id, invoiceId: notas[0].id },
      { medicationId: med["MED-02"], batchNumber: "L2", expiryDate: "2027-12-31", supplierId: forte.id, invoiceId: notas[1].id },
      // Soro parado E vencendo: o pior caso que a tela precisa gritar.
      { medicationId: med["MED-03"], batchNumber: "L3", expiryDate: "2026-11-05", supplierId: fraco.id, invoiceId: notas[2].id },
      { medicationId: med["MED-04"], batchNumber: "L4", expiryDate: "2028-12-31", supplierId: fraco.id, invoiceId: notas[2].id },
    ])
    .returning({ id: schema.batches.id, batchNumber: schema.batches.batchNumber });
  const lote = Object.fromEntries(lotes.map((l) => [l.batchNumber, l.id]));

  await t.db.insert(schema.stockItems).values([
    { batchId: lote.L1, positionId: posicoes[0], quantity: 100 },
    { batchId: lote.L2, positionId: posicoes[1], quantity: 200 },
    { batchId: lote.L3, positionId: posicoes[2], quantity: 900 },
    { batchId: lote.L4, positionId: posicoes[3], quantity: 50 },
  ]);

  await t.db.insert(schema.stockMovements).values([
    // Entradas: a Panpharma entrou com duas notas, a Profarma com uma.
    { type: "ENTRY", batchId: lote.L1, quantity: 600, userId, createdAt: dias(20) },
    { type: "ENTRY", batchId: lote.L2, quantity: 300, userId, createdAt: dias(20) },
    { type: "ENTRY", batchId: lote.L3, quantity: 900, userId, createdAt: dias(20) },
    // Saídas dentro da janela de 30 dias.
    { type: "EXIT", batchId: lote.L1, quantity: 300, userId, createdAt: dias(5) },
    { type: "EXIT", batchId: lote.L1, quantity: 200, userId, createdAt: dias(2) },
    { type: "EXIT", batchId: lote.L2, quantity: 100, userId, createdAt: dias(3) },
    // Saída antiga: existe, mas está fora da janela.
    { type: "EXIT", batchId: lote.L4, quantity: 40, userId, createdAt: dias(200) },
  ]);
});

afterAll(() => t.cleanup());

describe("topSaidas", () => {
  it("ordena pelo que mais saiu no período", async () => {
    const r = await topSaidas(t.db, 30, agora);
    expect(r[0].name).toBe("Dipirona 500mg");
    expect(r[0].units).toBe(500);
    expect(r[1].name).toBe("Insulina NPH");
    expect(r[1].units).toBe(100);
  });

  it("conta as vezes separado do volume: uma saída de 500 não é o mesmo que cinco de 100", async () => {
    const r = await topSaidas(t.db, 30, agora);
    expect(r[0].vezes).toBe(2);
    expect(r[1].vezes).toBe(1);
  });

  it("ignora o que saiu antes da janela", async () => {
    const r = await topSaidas(t.db, 30, agora);
    expect(r.map((x) => x.name)).not.toContain("Heparina");
  });

  it("a janela maior alcança a saída antiga", async () => {
    const r = await topSaidas(t.db, 365, agora);
    expect(r.map((x) => x.name)).toContain("Heparina");
  });
});

describe("topParados", () => {
  it("o que nunca saiu vem primeiro", async () => {
    const r = await topParados(t.db, 30, agora);
    expect(r[0].name).toBe("Soro fisiológico");
    expect(r[0].saiu).toBe(0);
    expect(r[0].diasParado).toBeNull();
  });

  /**
   * É esta linha que paga a tela: 900 unidades paradas vencendo em novembro.
   * Sem a validade aqui, "parado" é só uma curiosidade.
   */
  it("mostra a validade mais apertada do que está parado", async () => {
    const r = await topParados(t.db, 30, agora);
    expect(r[0].emEstoque).toBe(900);
    expect(r[0].validade).not.toBe("OK");
  });

  it("quem só saiu há muito tempo conta como parado, com os dias desde a última saída", async () => {
    const r = await topParados(t.db, 30, agora);
    const heparina = r.find((x) => x.name === "Heparina");
    expect(heparina?.saiu).toBe(0);
    expect(heparina?.diasParado).toBe(200);
  });

  it("quem está saindo bem fica no fim da lista, não no começo", async () => {
    const r = await topParados(t.db, 30, agora);
    expect(r[0].name).not.toBe("Dipirona 500mg");
  });
});

describe("topFornecedores", () => {
  it("ordena por quantidade de notas: pedir mais é comprar mais vezes", async () => {
    const r = await topFornecedores(t.db, 30, agora);
    expect(r[0].name).toBe("Panpharma");
    expect(r[0].notas).toBe(2);
    expect(r[1].name).toBe("Profarma");
    expect(r[1].notas).toBe(1);
  });

  it("soma as unidades recebidas", async () => {
    const r = await topFornecedores(t.db, 30, agora);
    expect(r[0].units).toBe(900);
  });

  /**
   * As duas pernas do ranking: comprar mais vezes e comprar nota mais cheia.
   * A Panpharma mandou duas notas com dois medicamentos; a Profarma, uma nota
   * com um. Empatam em unidades (900 cada) e é por notas e produtos que se
   * desempata — se fosse só unidades, a ordem seria sorteio.
   */
  it("conta os produtos diferentes que vieram nas notas", async () => {
    const r = await topFornecedores(t.db, 30, agora);
    expect(r[0].produtos).toBe(2);
    expect(r[1].produtos).toBe(1);
  });

  it("desempata por produtos quando as unidades são iguais", async () => {
    const r = await topFornecedores(t.db, 30, agora);
    expect(r[0].units).toBe(r[1].units);
    expect(r[0].name).toBe("Panpharma");
  });
});

describe("resumoDasContas", () => {
  it("conta quem nunca entrou", async () => {
    const r = await resumoDasContas(t.db, agora);
    expect(r.ativas).toBeGreaterThan(0);
    expect(r.nuncaEntraram).toBeGreaterThan(0);
  });

  it("separa quem entrou mas sumiu há mais de 30 dias", async () => {
    await t.db.update(schema.users).set({ lastLoginAt: dias(40) });
    const r = await resumoDasContas(t.db, agora);
    expect(r.parados).toBeGreaterThan(0);
    expect(r.nuncaEntraram).toBe(0);
  });
});

describe("desde", () => {
  it("anda para trás o número de dias pedido", () => {
    expect(desde(30, new Date("2026-10-18T00:00:00Z")).toISOString().slice(0, 10)).toBe("2026-09-18");
  });
});

describe("topEntradas", () => {
  /**
   * Entrada e saída saem da mesma consulta, então este teste existe para
   * garantir que o tipo é mesmo o que separa as duas — e não, digamos, uma
   * cópia que alguém esqueceu de trocar.
   */
  it("ranqueia o que mais entrou, não o que mais saiu", async () => {
    const r = await topEntradas(t.db, 30, agora);
    expect(r[0].name).toBe("Soro fisiológico");
    expect(r[0].units).toBe(900);
  });

  it("não confunde saída com entrada", async () => {
    const entradas = await topEntradas(t.db, 30, agora);
    const saidas = await topSaidas(t.db, 30, agora);
    // A dipirona lidera as saídas e nem aparece no topo das entradas.
    expect(saidas[0].name).toBe("Dipirona 500mg");
    expect(entradas[0].name).not.toBe("Dipirona 500mg");
  });

  it("a heparina nunca teve entrada registrada e fica de fora", async () => {
    const r = await topEntradas(t.db, 365, agora);
    expect(r.map((x) => x.name)).not.toContain("Heparina");
  });
});
