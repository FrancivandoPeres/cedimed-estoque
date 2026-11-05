import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { SENHA_MIN } from "@/modules/access/credenciais";
import { createTestDb, type TestDb } from "@/test/test-db";
import { sessaoVencida } from "./dal";
import { hashPassword, verifyPassword } from "./password";
import { TrocaDeSenhaSchema, trocarMinhaSenha } from "./trocar-senha";

const NOVA = "uma frase que so eu sei";

describe("o formulário da troca", () => {
  const valido = { atual: "senha-de-hoje-123", nova: NOVA, repetida: NOVA };

  it("aceita a troca bem preenchida", () => {
    expect(TrocaDeSenhaSchema.safeParse(valido).success).toBe(true);
  });

  it("exige a senha atual", () => {
    const r = TrocaDeSenhaSchema.safeParse({ ...valido, atual: "" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["atual"]);
  });

  it("recusa senha nova curta", () => {
    const curta = "x".repeat(SENHA_MIN - 1);
    const r = TrocaDeSenhaSchema.safeParse({ ...valido, nova: curta, repetida: curta });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["nova"]);
  });

  it("recusa quando a repetição não bate", () => {
    const r = TrocaDeSenhaSchema.safeParse({ ...valido, repetida: `${NOVA}!` });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["repetida"]);
  });

  it("recusa a senha nova igual à atual", () => {
    const r = TrocaDeSenhaSchema.safeParse({ atual: NOVA, nova: NOVA, repetida: NOVA });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["nova"]);
  });
});

describe("gravar a senha nova", () => {
  let t: TestDb;
  beforeEach(async () => {
    t = await createTestDb();
  });
  afterEach(() => t.cleanup());

  const agora = new Date("2026-11-04T10:00:00Z");

  async function conta() {
    const [linha] = await t.db.select().from(schema.users).where(eq(schema.users.id, t.userId));
    return linha!;
  }

  it("a senha nova passa a valer", async () => {
    await trocarMinhaSenha(t.db, t.userId, await hashPassword(NOVA), agora);

    expect(await verifyPassword(NOVA, (await conta()).passwordHash)).toBe(true);
  });

  it("derruba as sessões abertas antes da troca, nos outros aparelhos", async () => {
    const emitidaAntes = Math.floor(agora.getTime() / 1000) - 60;
    await trocarMinhaSenha(t.db, t.userId, await hashPassword(NOVA), agora);

    expect(sessaoVencida((await conta()).sessionsValidFrom, emitidaAntes)).toBe(true);
  });

  it("a sessão reaberta logo depois da troca continua valendo", async () => {
    await trocarMinhaSenha(t.db, t.userId, await hashPassword(NOVA), agora);
    const emitidaDepois = Math.floor(agora.getTime() / 1000);

    expect(sessaoVencida((await conta()).sessionsValidFrom, emitidaDepois)).toBe(false);
  });

  it("fica no livro-razão, sem a senha", async () => {
    await trocarMinhaSenha(t.db, t.userId, await hashPassword(NOVA), agora);

    const registros = await t.db
      .select()
      .from(schema.accessAuditLog)
      .where(eq(schema.accessAuditLog.action, "PASSWORD_CHANGED"));
    expect(registros).toHaveLength(1);
    expect(registros[0]).toMatchObject({
      actorId: t.userId,
      targetUserId: t.userId,
      previousValue: null,
      newValue: null,
    });
    expect(JSON.stringify(registros[0])).not.toContain(NOVA);
  });
});
