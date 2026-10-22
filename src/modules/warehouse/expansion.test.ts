import { asc, eq } from "drizzle-orm";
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

  it("grava quem acrescentou, na mesma transação", async () => {
    const criado = await acrescentarCorredor(t.db, warehouseId, t.userId);

    const [evento] = await t.db.select().from(schema.structureEvents);
    expect(evento).toMatchObject({
      type: "CORRIDOR_ADDED",
      corridorNumber: criado.numero,
      levelCount: 3,
      positionCount: 24,
      firstCode: "C3-A1-P01",
      lastCode: "C3-A3-P08",
      userId: t.userId,
    });
  });

  it("cria o corredor seguinte igual aos outros, sem ninguém escolher medida", async () => {
    const criado = await acrescentarCorredor(t.db, warehouseId, t.userId);

    expect(criado).toEqual({ numero: 3, andares: 3, posicoes: 8, criadas: 24 });

    const corredor = await t.db.query.corridors.findFirst({
      where: eq(schema.corridors.number, 3),
    });
    expect(corredor).toBeDefined();
  });

  it("endereça as posições novas pela mesma regra de código do resto do galpão", async () => {
    await acrescentarCorredor(t.db, warehouseId, t.userId);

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

    await acrescentarCorredor(t.db, warehouseId, t.userId);

    const depois = await t.db.select({ code: schema.positions.code }).from(schema.positions);
    const sobreviveram = depois.map((p) => p.code);
    for (const { code } of antes) expect(sobreviveram).toContain(code);
    expect(depois).toHaveLength(antes.length + 24);
  });

  it("acrescenta um atrás do outro, todos do mesmo tamanho", async () => {
    const terceiro = await acrescentarCorredor(t.db, warehouseId, t.userId);
    const quarto = await acrescentarCorredor(t.db, warehouseId, t.userId);

    expect([terceiro.numero, quarto.numero]).toEqual([3, 4]);
    expect(quarto).toMatchObject({ andares: 3, posicoes: 8, criadas: 24 });
  });

  it("para no teto de corredores em vez de deixar o galpão crescer sem fim", async () => {
    const faltam = LIMITES_DO_CORREDOR.corredores - 2;
    for (let i = 0; i < faltam; i++) await acrescentarCorredor(t.db, warehouseId, t.userId);

    await expect(acrescentarCorredor(t.db, warehouseId, t.userId)).rejects.toBeInstanceOf(EstruturaError);
  });

  it("avisa quando o estoque não existe mais", async () => {
    await expect(acrescentarCorredor(t.db, "nao-existe", t.userId)).rejects.toBeInstanceOf(EstruturaError);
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
    const { numero } = await acrescentarCorredor(t.db, warehouseId, t.userId);

    expect(await motivoParaNaoRemover(t.db, warehouseId, numero)).toBeNull();
    // Era o último, então ninguém precisou descer de número.
    expect(await removerCorredor(t.db, warehouseId, numero, t.userId)).toEqual({
      numero: 3,
      posicoes: 24,
      renumerados: [],
    });

    expect(
      await t.db.query.corridors.findFirst({ where: eq(schema.corridors.number, 3) }),
    ).toBeUndefined();
    const sobraram = await t.db.select({ code: schema.positions.code }).from(schema.positions);
    expect(sobraram.every((p) => !p.code.startsWith("C3-"))).toBe(true);
  });

  it("não mexe nos corredores vizinhos", async () => {
    const { numero } = await acrescentarCorredor(t.db, warehouseId, t.userId);
    const antes = await t.db.select({ code: schema.positions.code }).from(schema.positions);

    await removerCorredor(t.db, warehouseId, numero, t.userId);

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
    await expect(removerCorredor(t.db, warehouseId, 1, t.userId)).rejects.toBeInstanceOf(EstruturaError);

    // E a prova de que nada foi apagado por tentar.
    expect(
      await t.db.query.corridors.findFirst({ where: eq(schema.corridors.number, 1) }),
    ).toBeDefined();
  });

  it("recusa deixar o estoque sem corredor nenhum", async () => {
    await removerCorredor(t.db, warehouseId, 2, t.userId);

    const motivo = await motivoParaNaoRemover(t.db, warehouseId, 1);
    expect(motivo).toMatch(/único corredor/i);
    await expect(removerCorredor(t.db, warehouseId, 1, t.userId)).rejects.toBeInstanceOf(EstruturaError);
  });

  /**
   * O pedido do dono: sequência sem buraco. Com 1..5, tirar o 4 faz o 5 virar
   * 4 — quem anda no galpão conta as estantes em ordem, e um salto de número
   * é convite a ir à estante errada.
   */
  it("fecha o buraco: os corredores acima descem um número", async () => {
    await acrescentarCorredor(t.db, warehouseId, t.userId); // 3
    await acrescentarCorredor(t.db, warehouseId, t.userId); // 4
    await acrescentarCorredor(t.db, warehouseId, t.userId); // 5

    const removido = await removerCorredor(t.db, warehouseId, 3, t.userId);

    expect(removido.renumerados).toEqual([
      { de: 4, para: 3 },
      { de: 5, para: 4 },
    ]);

    const numeros = (
      await t.db
        .select({ number: schema.corridors.number })
        .from(schema.corridors)
        .orderBy(asc(schema.corridors.number))
    ).map((c) => c.number);
    expect(numeros).toEqual([1, 2, 3, 4]);
  });

  it("o endereço das posições acompanha o número novo", async () => {
    await acrescentarCorredor(t.db, warehouseId, t.userId); // 3
    await acrescentarCorredor(t.db, warehouseId, t.userId); // 4

    await removerCorredor(t.db, warehouseId, 3, t.userId);

    const codigos = (
      await t.db.select({ code: schema.positions.code }).from(schema.positions)
    ).map((p) => p.code);

    // O que era C4 virou C3; não sobrou endereço nenhum do número antigo.
    expect(codigos).toContain("C3-A1-P01");
    expect(codigos).toContain("C3-A3-P08");
    expect(codigos.some((c) => c.startsWith("C4-"))).toBe(false);
    // E nenhum endereço repetido, que é o que o banco não deixaria passar.
    expect(new Set(codigos).size).toBe(codigos.length);
  });

  it("a renumeração fica registrada, de → para", async () => {
    await acrescentarCorredor(t.db, warehouseId, t.userId); // 3
    await acrescentarCorredor(t.db, warehouseId, t.userId); // 4

    await removerCorredor(t.db, warehouseId, 3, t.userId);

    const [renumeracao] = await t.db
      .select()
      .from(schema.structureEvents)
      .where(eq(schema.structureEvents.type, "CORRIDOR_RENUMBERED"));

    expect(renumeracao).toMatchObject({ previousNumber: 4, corridorNumber: 3, userId: t.userId });
  });

  /**
   * O perigo que a renumeração traz, e a razão de ela ser condicional: descer
   * o número troca o endereço das posições. Se o corredor de cima já guardou
   * medicamento, a etiqueta impressa na prateleira passaria a discordar do
   * sistema, e quem fosse buscar iria à estante errada.
   */
  it("recusa renumerar corredor de cima que já foi usado", async () => {
    // O corredor 1 do galpão de teste já tem estoque; o 2 fica livre.
    const [{ id: medicationId }] = await t.db
      .insert(schema.medications)
      .values({ name: "Dipirona 500mg", code: "MED-002" })
      .returning({ id: schema.medications.id });
    const [{ id: batchId }] = await t.db
      .insert(schema.batches)
      .values({ medicationId, batchNumber: "L002", expiryDate: "2030-01-01" })
      .returning({ id: schema.batches.id });
    await t.db
      .insert(schema.stockItems)
      .values({ batchId, positionId: t.positionIds["C2-A1-P01"], quantity: 10 });

    // Um corredor 3 novo e limpo. Remover o 3 não mexe em ninguém: tudo bem.
    await acrescentarCorredor(t.db, warehouseId, t.userId);
    expect(await motivoParaNaoRemover(t.db, warehouseId, 3)).toBeNull();

    // Mas o corredor 2, que tem estoque, está acima do 1. Remover o 1 exigiria
    // renumerar o 2 — e isso não pode.
    const motivo = await motivoParaNaoRemover(t.db, warehouseId, 1);
    expect(motivo).toMatch(/já foi usado|já foram usados/i);
    await expect(removerCorredor(t.db, warehouseId, 1, t.userId)).rejects.toBeInstanceOf(
      EstruturaError,
    );

    // E nada se mexeu por ter tentado.
    const numeros = (
      await t.db
        .select({ number: schema.corridors.number })
        .from(schema.corridors)
        .orderBy(asc(schema.corridors.number))
    ).map((c) => c.number);
    expect(numeros).toEqual([1, 2, 3]);
  });

  it("remover o último não renumera ninguém", async () => {
    const criado = await acrescentarCorredor(t.db, warehouseId, t.userId);
    const removido = await removerCorredor(t.db, warehouseId, criado.numero, t.userId);

    expect(removido.renumerados).toEqual([]);
  });

  it("avisa quando o corredor já não existe", async () => {
    expect(await motivoParaNaoRemover(t.db, warehouseId, 99)).toMatch(/não existe/i);
    await expect(removerCorredor(t.db, warehouseId, 99, t.userId)).rejects.toBeInstanceOf(EstruturaError);
  });

  /**
   * Remover o último e acrescentar de novo devolve o mesmo número — e isso é
   * correto justamente porque só se remove corredor que nunca foi usado: não
   * há etiqueta nem histórico apontando para o código que volta a existir.
   */
  /**
   * A propriedade que justifica a tabela existir: o registro da remoção não
   * pode apontar para o corredor removido, senão some junto com ele — e some
   * justamente o que mais importa guardar.
   */
  it("o registro da remoção sobrevive ao corredor que descreve", async () => {
    const criado = await acrescentarCorredor(t.db, warehouseId, t.userId);
    await removerCorredor(t.db, warehouseId, criado.numero, t.userId);

    expect(
      await t.db.query.corridors.findFirst({ where: eq(schema.corridors.number, 3) }),
    ).toBeUndefined();

    const eventos = await t.db
      .select()
      .from(schema.structureEvents)
      .orderBy(asc(schema.structureEvents.createdAt));

    expect(eventos).toHaveLength(2);
    expect(eventos.map((e) => e.type)).toEqual(["CORRIDOR_ADDED", "CORRIDOR_REMOVED"]);
    expect(eventos.every((e) => e.corridorNumber === 3)).toBe(true);
    expect(eventos.every((e) => e.userId === t.userId)).toBe(true);
  });

  it("o registro guarda o tamanho e os endereços, que já não existem no banco", async () => {
    const criado = await acrescentarCorredor(t.db, warehouseId, t.userId);
    await removerCorredor(t.db, warehouseId, criado.numero, t.userId);

    const [, remocao] = await t.db
      .select()
      .from(schema.structureEvents)
      .orderBy(asc(schema.structureEvents.createdAt));

    expect(remocao).toMatchObject({
      levelCount: 3,
      positionCount: 24,
      firstCode: "C3-A1-P01",
      lastCode: "C3-A3-P08",
    });
  });

  it("o número removido volta a ser o próximo, por nunca ter sido usado", async () => {
    const criado = await acrescentarCorredor(t.db, warehouseId, t.userId);
    await removerCorredor(t.db, warehouseId, criado.numero, t.userId);
    const denovo = await acrescentarCorredor(t.db, warehouseId, t.userId);

    expect(denovo.numero).toBe(criado.numero);
  });
});
