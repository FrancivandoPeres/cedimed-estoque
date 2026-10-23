import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import { listAccessAuditPage, NOMES_POR_PAGINA } from "./queries";

let t: TestDb;
let gugu: string;
let alvo: string;

const TROCA_DE_NOME = ["NAME_CHANGED", "DISPLAY_NAME_CHANGED"] as const;

beforeEach(async () => {
  t = await createTestDb({ positions: 1 });
  [{ id: gugu }] = await t.db
    .insert(schema.users)
    .values({ name: "Gugu", email: "gugu@t.local", passwordHash: "x", role: "TI_ADMIN" })
    .returning({ id: schema.users.id });
  [{ id: alvo }] = await t.db
    .insert(schema.users)
    .values({ name: "Maria", email: "maria@t.local", passwordHash: "x", role: "EMPLOYEE" })
    .returning({ id: schema.users.id });
});
afterEach(() => t.cleanup());

/** Grava `quantas` trocas de nome, uma por segundo, da mais antiga à mais nova. */
async function gravarTrocas(quantas: number) {
  const base = new Date("2026-01-01T12:00:00Z").getTime();
  for (let i = 0; i < quantas; i++) {
    await t.db.insert(schema.accessAuditLog).values({
      actorId: gugu,
      targetUserId: alvo,
      action: "DISPLAY_NAME_CHANGED",
      permission: null,
      previousValue: `nome ${i}`,
      newValue: `nome ${i + 1}`,
      reason: `troca ${i}`,
      createdAt: new Date(base + i * 1000),
    });
  }
}

describe("listAccessAuditPage", () => {
  it("dez cabem numa página só — a barra nem precisa aparecer", async () => {
    await gravarTrocas(NOMES_POR_PAGINA);

    const p = await listAccessAuditPage({ actions: TROCA_DE_NOME }, t.db);

    expect(p.total).toBe(10);
    expect(p.pageCount).toBe(1);
    expect(p.entries).toHaveLength(10);
  });

  /** O pedido do dono: a décima primeira troca abre a página 2. */
  it("a décima primeira troca abre a segunda página", async () => {
    await gravarTrocas(NOMES_POR_PAGINA + 1);

    const p1 = await listAccessAuditPage({ actions: TROCA_DE_NOME, page: 1 }, t.db);
    const p2 = await listAccessAuditPage({ actions: TROCA_DE_NOME, page: 2 }, t.db);

    expect(p1.pageCount).toBe(2);
    expect(p1.entries).toHaveLength(10);
    expect(p2.entries).toHaveLength(1);
  });

  it("a mais recente vem primeiro, e a mais antiga sobra para o fim", async () => {
    await gravarTrocas(11);

    const p1 = await listAccessAuditPage({ actions: TROCA_DE_NOME, page: 1 }, t.db);
    const p2 = await listAccessAuditPage({ actions: TROCA_DE_NOME, page: 2 }, t.db);

    expect(p1.entries[0].reason).toBe("troca 10");
    expect(p2.entries[0].reason).toBe("troca 0");
  });

  /**
   * O que mais machuca numa paginação: uma linha aparecer duas vezes enquanto
   * outra some. Acontece quando a ordenação empata e o banco desempata de um
   * jeito a cada consulta — por isso o id entra na ordem, depois da data.
   */
  it("nenhuma linha some nem repete ao virar as páginas", async () => {
    await gravarTrocas(25);

    const vistos = new Set<string>();
    const primeira = await listAccessAuditPage({ actions: TROCA_DE_NOME }, t.db);
    for (let n = 1; n <= primeira.pageCount; n++) {
      const p = await listAccessAuditPage({ actions: TROCA_DE_NOME, page: n }, t.db);
      for (const e of p.entries) vistos.add(e.id);
    }

    expect(primeira.pageCount).toBe(3);
    expect(vistos.size).toBe(25);
  });

  it("linhas gravadas no mesmo instante não embaralham entre páginas", async () => {
    const mesmoSegundo = new Date("2026-01-01T12:00:00Z");
    for (let i = 0; i < 15; i++) {
      await t.db.insert(schema.accessAuditLog).values({
        actorId: gugu,
        targetUserId: alvo,
        action: "DISPLAY_NAME_CHANGED",
        permission: null,
        previousValue: "a",
        newValue: "b",
        reason: `empate ${i}`,
        createdAt: mesmoSegundo,
      });
    }

    const vistos = new Set<string>();
    for (let n = 1; n <= 2; n++) {
      const p = await listAccessAuditPage({ actions: TROCA_DE_NOME, page: n }, t.db);
      for (const e of p.entries) vistos.add(e.id);
    }

    expect(vistos.size).toBe(15);
  });

  it("página além do fim devolve a última, em vez de uma lista vazia", async () => {
    await gravarTrocas(11);

    const p = await listAccessAuditPage({ actions: TROCA_DE_NOME, page: 999 }, t.db);

    expect(p.page).toBe(2);
    expect(p.entries).toHaveLength(1);
  });

  it("sem nenhuma troca, continua existindo uma página", async () => {
    const p = await listAccessAuditPage({ actions: TROCA_DE_NOME }, t.db);

    expect(p).toMatchObject({ total: 0, page: 1, pageCount: 1 });
    expect(p.entries).toHaveLength(0);
  });
});
