import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import {
  avisoPendente,
  cancelarApelido,
  ContaNaoEncontradaError,
  marcarAvisoLido,
  SemApelidoError,
} from "./moderate-display-name";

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
