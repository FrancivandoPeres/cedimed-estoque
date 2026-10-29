import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import { assertNomeLivre, NomeEmUsoError } from "./nome-em-uso";

/**
 * O que estes testes seguram: em Liberações e em Lotes retidos o pedido
 * aparece como "Pedido por Fulano", só o nome, sem e-mail ao lado. Se dois
 * cadastros pudessem ter o mesmo nome, quem aprova não saberia de quem é o
 * pedido — e num distribuidor de medicamento isso não pode ser ambíguo.
 */

let t: TestDb;
let anaId: string;
let brunoId: string;

beforeAll(async () => {
  t = await createTestDb();

  const [ana] = await t.db
    .insert(schema.users)
    .values({ name: "Ana Souza", email: "ana@cedimed.local", passwordHash: "x", role: "EMPLOYEE" })
    .returning({ id: schema.users.id });
  anaId = ana.id;

  const [bruno] = await t.db
    .insert(schema.users)
    .values({ name: "Bruno Lima", email: "bruno@cedimed.local", passwordHash: "x", role: "EMPLOYEE" })
    .returning({ id: schema.users.id });
  brunoId = bruno.id;
});

afterAll(() => t.cleanup());

describe("assertNomeLivre", () => {
  it("deixa passar um nome que ninguém usa", async () => {
    await expect(assertNomeLivre(t.db, "Carla Dias", brunoId)).resolves.toBeUndefined();
  });

  it("deixa a pessoa manter o próprio nome", async () => {
    // Salvar o perfil sem mexer no nome não pode esbarrar na própria conta.
    await expect(assertNomeLivre(t.db, "Ana Souza", anaId)).resolves.toBeUndefined();
  });

  it("recusa o nome de outra conta", async () => {
    await expect(assertNomeLivre(t.db, "Ana Souza", brunoId)).rejects.toBeInstanceOf(
      NomeEmUsoError,
    );
  });

  it("recusa mesmo com caixa e espaço diferentes", async () => {
    // Sem isto, "ana souza" passaria ao lado de "Ana Souza" e o problema
    // voltaria escrito de outro jeito.
    await expect(assertNomeLivre(t.db, "ana souza", brunoId)).rejects.toBeInstanceOf(NomeEmUsoError);
    await expect(assertNomeLivre(t.db, "  ANA SOUZA  ", brunoId)).rejects.toBeInstanceOf(
      NomeEmUsoError,
    );
  });

  it("continua recusando o nome de uma conta desativada", async () => {
    // O histórico de quem saiu não some: herdar o nome confundiria o rastro.
    await t.db.insert(schema.users).values({
      name: "Diego Rocha",
      email: "diego@cedimed.local",
      passwordHash: "x",
      role: "EMPLOYEE",
      active: false,
    });
    await expect(assertNomeLivre(t.db, "Diego Rocha", brunoId)).rejects.toBeInstanceOf(
      NomeEmUsoError,
    );
  });

  it("explica o que fazer, em vez de só recusar", async () => {
    await expect(assertNomeLivre(t.db, "Ana Souza", brunoId)).rejects.toThrow(/sobrenome/i);
  });
});
