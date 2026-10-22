import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import {
  acrescentarCorredor,
  EstruturaError,
  formatoACopiar,
  formatosDoEstoque,
  LIMITES_DO_CORREDOR,
  motivoParaNaoRemover,
  PADRAO_DO_CORREDOR,
  proximoNumero,
  removerCorredor,
} from "./expansion";

let t: TestDb;
let warehouseId: string;

describe("proximoNumero", () => {
  it("começa no 1 quando o estoque não tem corredor nenhum", () => {
    expect(proximoNumero([])).toBe(1);
  });

  it("continua a contagem a partir do último", () => {
    expect(proximoNumero([1, 2, 3, 4])).toBe(5);
  });

  it("não reaproveita número de buraco: o maior manda", () => {
    // O corredor 3 pode ter sido removido pela T.I., mas o código C3-A1-P01
    // ainda está impresso na etiqueta e gravado em movimentação antiga.
    // Reaproveitar o 3 faria o endereço velho apontar para prateleira nova.
    expect(proximoNumero([1, 2, 4])).toBe(5);
  });

  it("não se perde com a lista fora de ordem", () => {
    expect(proximoNumero([4, 1, 3, 2])).toBe(5);
  });
});

describe("formatoACopiar", () => {
  it("copia o formato do último corredor, que é o vizinho do novo", () => {
    expect(
      formatoACopiar([
        { andares: 3, posicoes: 8 },
        { andares: 3, posicoes: 8 },
      ]),
    ).toEqual({ andares: 3, posicoes: 8 });
  });

  it("segue o último mesmo quando o galpão tem estante diferente no meio", () => {
    expect(
      formatoACopiar([
        { andares: 3, posicoes: 8 },
        { andares: 5, posicoes: 12 },
      ]),
    ).toEqual({ andares: 5, posicoes: 12 });
  });

  it("cai no padrão de fábrica quando não há o que copiar", () => {
    expect(formatoACopiar([])).toEqual(PADRAO_DO_CORREDOR);
  });

  it("ignora corredor vazio em vez de criar estante sem posição", () => {
    expect(formatoACopiar([{ andares: 0, posicoes: 0 }])).toEqual(PADRAO_DO_CORREDOR);
  });
});

describe("acrescentarCorredor", () => {
  // Só este bloco fala com o banco. Os de cima são regra pura, e subir um
  // Postgres para cada um deles custava mais do que o teste inteiro.
  beforeEach(async () => {
    t = await createTestDb({ corridors: 2, levels: 3, positions: 8 });
    const estoque = await t.db.query.warehouses.findFirst();
    warehouseId = estoque!.id;
  });
  afterEach(() => t.cleanup());

  it("lê o formato do galpão como ele está no banco", async () => {
    expect(await formatosDoEstoque(t.db, warehouseId)).toEqual([
      { numero: 1, andares: 3, posicoes: 8 },
      { numero: 2, andares: 3, posicoes: 8 },
    ]);
  });

  it("cria o corredor seguinte igual aos outros, sem ninguém escolher medida", async () => {
    const criado = await acrescentarCorredor(t.db, warehouseId);

    expect(criado).toEqual({ numero: 3, andares: 3, posicoes: 8, criadas: 24 });

    const corredor = await t.db.query.corridors.findFirst({
      where: eq(schema.corridors.number, 3),
    });
    expect(corredor).toBeDefined();
  });

  it("endereça as posições novas pela mesma regra de código do resto do galpão", async () => {
    await acrescentarCorredor(t.db, warehouseId);

    const codigos = (
      await t.db.select({ code: schema.positions.code }).from(schema.positions)
    ).map((p) => p.code);

    expect(codigos).toContain("C3-A1-P01");
    expect(codigos).toContain("C3-A3-P08");
    // Nem um andar a mais, nem uma posição a mais do que os vizinhos têm.
    expect(codigos).not.toContain("C3-A4-P01");
    expect(codigos).not.toContain("C3-A1-P09");
  });

  it("não mexe em nada do que já estava no galpão", async () => {
    const antes = await t.db.select({ code: schema.positions.code }).from(schema.positions);

    await acrescentarCorredor(t.db, warehouseId);

    const depois = await t.db.select({ code: schema.positions.code }).from(schema.positions);
    const sobreviveram = depois.map((p) => p.code);
    for (const { code } of antes) expect(sobreviveram).toContain(code);
    expect(depois).toHaveLength(antes.length + 24);
  });

  it("acrescenta um atrás do outro, todos do mesmo tamanho", async () => {
    const terceiro = await acrescentarCorredor(t.db, warehouseId);
    const quarto = await acrescentarCorredor(t.db, warehouseId);

    expect([terceiro.numero, quarto.numero]).toEqual([3, 4]);
    expect(quarto).toMatchObject({ andares: 3, posicoes: 8, criadas: 24 });
  });

  it("para no teto de corredores em vez de deixar o galpão crescer sem fim", async () => {
    const faltam = LIMITES_DO_CORREDOR.corredores - 2;
    for (let i = 0; i < faltam; i++) await acrescentarCorredor(t.db, warehouseId);

    await expect(acrescentarCorredor(t.db, warehouseId)).rejects.toBeInstanceOf(EstruturaError);
  });

  it("avisa quando o estoque não existe mais", async () => {
    await expect(acrescentarCorredor(t.db, "nao-existe")).rejects.toBeInstanceOf(EstruturaError);
  });
});

describe("removerCorredor", () => {
  beforeEach(async () => {
    t = await createTestDb({ corridors: 2, levels: 3, positions: 8 });
    const estoque = await t.db.query.warehouses.findFirst();
    warehouseId = estoque!.id;
  });
  afterEach(() => t.cleanup());

  it("apaga o corredor que nunca foi usado, com andares e posições", async () => {
    const { numero } = await acrescentarCorredor(t.db, warehouseId);

    expect(await motivoParaNaoRemover(t.db, warehouseId, numero)).toBeNull();
    expect(await removerCorredor(t.db, warehouseId, numero)).toEqual({ numero: 3, posicoes: 24 });

    expect(
      await t.db.query.corridors.findFirst({ where: eq(schema.corridors.number, 3) }),
    ).toBeUndefined();
    const sobraram = await t.db.select({ code: schema.positions.code }).from(schema.positions);
    expect(sobraram.every((p) => !p.code.startsWith("C3-"))).toBe(true);
  });

  it("não mexe nos corredores vizinhos", async () => {
    const { numero } = await acrescentarCorredor(t.db, warehouseId);
    const antes = await t.db.select({ code: schema.positions.code }).from(schema.positions);

    await removerCorredor(t.db, warehouseId, numero);

    const depois = (
      await t.db.select({ code: schema.positions.code }).from(schema.positions)
    ).map((p) => p.code);
    for (const { code } of antes) {
      if (!code.startsWith("C3-")) expect(depois).toContain(code);
    }
    expect(depois).toHaveLength(48);
  });

  /**
   * O caso que mais importa: o corredor está vazio HOJE, mas já guardou
   * medicamento. O código das posições dele está em etiqueta e em movimentação
   * antiga, e apagá-las deixaria o histórico apontando para o nada.
   */
  it("recusa corredor que está vazio agora mas já guardou medicamento", async () => {
    const [{ id: medicationId }] = await t.db
      .insert(schema.medications)
      .values({ name: "Dipirona 500mg", code: "MED-001" })
      .returning({ id: schema.medications.id });
    const [{ id: batchId }] = await t.db
      .insert(schema.batches)
      .values({ medicationId, batchNumber: "L001", expiryDate: "2030-01-01" })
      .returning({ id: schema.batches.id });
    // Quantidade zero: a prateleira está vazia, mas a linha de estoque existe.
    await t.db
      .insert(schema.stockItems)
      .values({ batchId, positionId: t.positionIds["C1-A1-P01"], quantity: 0 });

    const motivo = await motivoParaNaoRemover(t.db, warehouseId, 1);
    expect(motivo).toMatch(/já guardou medicamento/i);
    await expect(removerCorredor(t.db, warehouseId, 1)).rejects.toBeInstanceOf(EstruturaError);

    // E a prova de que nada foi apagado por tentar.
    expect(
      await t.db.query.corridors.findFirst({ where: eq(schema.corridors.number, 1) }),
    ).toBeDefined();
  });

  it("recusa deixar o estoque sem corredor nenhum", async () => {
    await removerCorredor(t.db, warehouseId, 2);

    const motivo = await motivoParaNaoRemover(t.db, warehouseId, 1);
    expect(motivo).toMatch(/único corredor/i);
    await expect(removerCorredor(t.db, warehouseId, 1)).rejects.toBeInstanceOf(EstruturaError);
  });

  it("avisa quando o corredor já não existe", async () => {
    expect(await motivoParaNaoRemover(t.db, warehouseId, 99)).toMatch(/não existe/i);
    await expect(removerCorredor(t.db, warehouseId, 99)).rejects.toBeInstanceOf(EstruturaError);
  });

  /**
   * Remover o último e acrescentar de novo devolve o mesmo número — e isso é
   * correto justamente porque só se remove corredor que nunca foi usado: não
   * há etiqueta nem histórico apontando para o código que volta a existir.
   */
  it("o número removido volta a ser o próximo, por nunca ter sido usado", async () => {
    const criado = await acrescentarCorredor(t.db, warehouseId);
    await removerCorredor(t.db, warehouseId, criado.numero);
    const denovo = await acrescentarCorredor(t.db, warehouseId);

    expect(denovo.numero).toBe(criado.numero);
  });
});
