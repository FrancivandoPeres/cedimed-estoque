import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import {
  avisoPendente,
  cancelarApelido,
  ContaNaoEncontradaError,
  limparHistoricoDeNomes,
  marcarAvisoLido,
  marcoDaLimpeza,
  SemApelidoError,
} from "./moderate-display-name";
import { listAccessAuditPage } from "./queries";

let t: TestDb;
let gugu: string;
let funcionario: string;

beforeEach(async () => {
  t = await createTestDb({ positions: 1 });
  [{ id: gugu }] = await t.db
    .insert(schema.users)
    .values({
      name: "Francivando Peres",
      email: "gugu@t.local",
      passwordHash: "x",
      role: "TI_ADMIN",
    })
    .returning({ id: schema.users.id });
  [{ id: funcionario }] = await t.db
    .insert(schema.users)
    .values({
      name: "Maria Aparecida Souza",
      displayName: "Xandão da Massa",
      email: "maria@t.local",
      passwordHash: "x",
      role: "EMPLOYEE",
    })
    .returning({ id: schema.users.id });
});
afterEach(() => t.cleanup());

const conta = async (id: string) =>
  (await t.db.query.users.findFirst({ where: eq(schema.users.id, id) }))!;

describe("cancelarApelido", () => {
  it("devolve o nome do cadastro", async () => {
    const r = await cancelarApelido(t.db, gugu, funcionario);

    expect(r).toEqual({ apelido: "Xandão da Massa", nomeDoCadastro: "Maria Aparecida Souza" });
    expect((await conta(funcionario)).displayName).toBeNull();
    // O nome do cadastro não é tocado: é dele que o rastro depende.
    expect((await conta(funcionario)).name).toBe("Maria Aparecida Souza");
  });

  it("registra no livro-razão quem cancelou, e o que saiu", async () => {
    await cancelarApelido(t.db, gugu, funcionario);

    const [linha] = await t.db
      .select()
      .from(schema.accessAuditLog)
      .where(eq(schema.accessAuditLog.action, "DISPLAY_NAME_CHANGED"));

    expect(linha).toMatchObject({
      actorId: gugu,
      targetUserId: funcionario,
      previousValue: "Xandão da Massa",
      newValue: null,
    });
    expect(linha.reason).toMatch(/T\.I\. cancelou/i);
  });

  it("deixa um recado para a pessoa, citando o apelido que saiu", async () => {
    await cancelarApelido(t.db, gugu, funcionario);

    const aviso = await avisoPendente(t.db, funcionario);
    expect(aviso).toMatchObject({ type: "DISPLAY_NAME_RESET", detail: "Xandão da Massa" });
  });

  it("o recado é só de quem o recebeu", async () => {
    await cancelarApelido(t.db, gugu, funcionario);

    expect(await avisoPendente(t.db, gugu)).toBeNull();
  });

  it("recusa quando a conta já usa o nome do cadastro", async () => {
    await cancelarApelido(t.db, gugu, funcionario);

    await expect(cancelarApelido(t.db, gugu, funcionario)).rejects.toBeInstanceOf(SemApelidoError);
  });

  it("avisa quando a conta não existe", async () => {
    await expect(cancelarApelido(t.db, gugu, "nao-existe")).rejects.toBeInstanceOf(
      ContaNaoEncontradaError,
    );
  });

  /**
   * As três coisas são uma só: ou o apelido sai, o registro entra e o recado
   * nasce, ou nada acontece. Apelido cancelado em silêncio faria a pessoa
   * escolher o próximo no escuro.
   */
  it("nada acontece pela metade quando a conta não existe", async () => {
    await expect(cancelarApelido(t.db, gugu, "nao-existe")).rejects.toThrow();

    expect(await t.db.select().from(schema.accessAuditLog)).toHaveLength(0);
    expect(await t.db.select().from(schema.userNotices)).toHaveLength(0);
  });
});

describe("marcarAvisoLido", () => {
  it("o recado lido não volta a aparecer", async () => {
    await cancelarApelido(t.db, gugu, funcionario);
    const aviso = (await avisoPendente(t.db, funcionario))!;

    await marcarAvisoLido(t.db, funcionario, aviso.id);

    expect(await avisoPendente(t.db, funcionario)).toBeNull();
  });

  /**
   * O identificador do recado viaja até o navegador, e de lá volta. Quem
   * quisesse poderia devolver o de outra pessoa — a condição confere o dono,
   * em vez de confiar no que chegou.
   */
  it("ninguém dá por lido o recado de outra pessoa", async () => {
    await cancelarApelido(t.db, gugu, funcionario);
    const aviso = (await avisoPendente(t.db, funcionario))!;

    await marcarAvisoLido(t.db, gugu, aviso.id);

    expect(await avisoPendente(t.db, funcionario)).not.toBeNull();
  });
});

describe("limparHistoricoDeNomes", () => {
  async function trocas(quantas: number) {
    for (let i = 0; i < quantas; i++) {
      await t.db.insert(schema.accessAuditLog).values({
        actorId: funcionario,
        targetUserId: funcionario,
        action: "DISPLAY_NAME_CHANGED",
        permission: null,
        previousValue: `a${i}`,
        newValue: `b${i}`,
        reason: `troca ${i}`,
      });
    }
  }

  /** A promessa escrita na tela: a linha fica. Limpar é sobre a vista. */
  it("não apaga uma linha sequer do banco", async () => {
    await trocas(5);

    await limparHistoricoDeNomes(t.db, gugu);

    const guardadas = await t.db
      .select()
      .from(schema.accessAuditLog)
      .where(eq(schema.accessAuditLog.action, "DISPLAY_NAME_CHANGED"));
    expect(guardadas).toHaveLength(5);
  });

  it("conta quantas saíram da vista", async () => {
    await trocas(7);

    expect(await limparHistoricoDeNomes(t.db, gugu)).toEqual({ ocultadas: 7 });
  });

  it("deixa a marca com quem limpou e quando", async () => {
    await trocas(3);

    await limparHistoricoDeNomes(t.db, gugu);

    const [marca] = await t.db
      .select()
      .from(schema.accessAuditLog)
      .where(eq(schema.accessAuditLog.action, "NAME_HISTORY_CLEARED"));
    expect(marca).toMatchObject({ actorId: gugu, previousValue: "3" });
  });

  it("a partir da marca, a tela começa do zero", async () => {
    await trocas(4);
    await limparHistoricoDeNomes(t.db, gugu);

    const marco = await marcoDaLimpeza(t.db);
    const visiveis = await listAccessAuditPage(
      { actions: ["NAME_CHANGED", "DISPLAY_NAME_CHANGED"], desde: marco },
      t.db,
    );

    expect(visiveis.total).toBe(0);
  });

  it("o que vem depois da limpeza aparece normalmente", async () => {
    await trocas(4);
    await limparHistoricoDeNomes(t.db, gugu);
    await trocas(2);

    const marco = await marcoDaLimpeza(t.db);
    const visiveis = await listAccessAuditPage(
      { actions: ["NAME_CHANGED", "DISPLAY_NAME_CHANGED"], desde: marco },
      t.db,
    );

    expect(visiveis.total).toBe(2);
  });

  /** "Ver tudo" é a prova de que nada se perdeu. */
  it("sem a marca, tudo continua lá", async () => {
    await trocas(4);
    await limparHistoricoDeNomes(t.db, gugu);

    const tudo = await listAccessAuditPage(
      { actions: ["NAME_CHANGED", "DISPLAY_NAME_CHANGED"] },
      t.db,
    );

    expect(tudo.total).toBe(4);
  });

  it("limpar de novo move a marca para a limpeza mais recente", async () => {
    await trocas(3);
    await limparHistoricoDeNomes(t.db, gugu);
    await trocas(2);
    const segunda = await limparHistoricoDeNomes(t.db, gugu);

    // A segunda conta as 5 que existem, não só as 2 de depois da primeira:
    // ela é sobre o que some da vista agora, e a vista é o banco inteiro.
    expect(segunda.ocultadas).toBe(5);

    const marco = await marcoDaLimpeza(t.db);
    const visiveis = await listAccessAuditPage(
      { actions: ["NAME_CHANGED", "DISPLAY_NAME_CHANGED"], desde: marco },
      t.db,
    );
    expect(visiveis.total).toBe(0);
  });

  it("sem limpeza nenhuma, não há marca", async () => {
    await trocas(2);

    expect(await marcoDaLimpeza(t.db)).toBeNull();
  });
});
