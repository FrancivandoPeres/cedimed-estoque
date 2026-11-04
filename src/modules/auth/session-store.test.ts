import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import { abrirSessao, encerrarSessao, sessaoAberta } from "./session-store";
import { SESSION_TTL_SECONDS } from "./session-token";

let t: TestDb;
beforeEach(async () => {
  t = await createTestDb();
});
afterEach(() => t.cleanup());

const agora = new Date("2026-11-03T10:00:00Z");
const HORA = 60 * 60 * 1000;

async function linha(id: string) {
  const [sessao] = await t.db.select().from(schema.sessions).where(eq(schema.sessions.id, id));
  return sessao;
}

async function outraPessoa() {
  const [row] = await t.db
    .insert(schema.users)
    .values({ name: "Marina Alves", email: "marina@cedimed.local", passwordHash: "x", role: "MANAGER" })
    .returning({ id: schema.users.id });
  return row!.id;
}

describe("sessões no banco", () => {
  it("o login abre uma sessão que vale pelo mesmo prazo do cookie", async () => {
    const id = await abrirSessao(t.db, t.userId, agora);
    const sessao = await linha(id);

    expect(sessao?.userId).toBe(t.userId);
    expect(sessao?.expiresAt.getTime()).toBe(agora.getTime() + SESSION_TTL_SECONDS * 1000);
    expect(sessaoAberta(sessao, agora)).toBe(true);
  });

  it("depois do Sair, a sessão não vale mais — nem para uma cópia do cookie", async () => {
    const id = await abrirSessao(t.db, t.userId, agora);
    await encerrarSessao(t.db, id, t.userId, agora);

    expect(sessaoAberta(await linha(id), agora)).toBe(false);
  });


  it("sair num aparelho não derruba o outro", async () => {
    const balcao = await abrirSessao(t.db, t.userId, agora);
    const celular = await abrirSessao(t.db, t.userId, agora);

    await encerrarSessao(t.db, balcao, t.userId, agora);

    expect(sessaoAberta(await linha(balcao), agora)).toBe(false);
    expect(sessaoAberta(await linha(celular), agora)).toBe(true);
  });

  it("ninguém encerra a sessão de outra pessoa", async () => {
    const marina = await outraPessoa();
    const daMarina = await abrirSessao(t.db, marina, agora);

    await encerrarSessao(t.db, daMarina, t.userId, agora);

    expect(sessaoAberta(await linha(daMarina), agora)).toBe(true);
  });

  it("até o fim do prazo a sessão vale, mesmo sem uso — não há regra de ausência", async () => {
    const id = await abrirSessao(t.db, t.userId, agora);
    const quaseNoFim = new Date(agora.getTime() + SESSION_TTL_SECONDS * 1000 - 1000);

    expect(sessaoAberta(await linha(id), quaseNoFim)).toBe(true);
  });

  it("passado o prazo, a sessão não vale mesmo sem ter saído", async () => {
    const id = await abrirSessao(t.db, t.userId, agora);
    const depoisDoPrazo = new Date(agora.getTime() + SESSION_TTL_SECONDS * 1000 + 1000);

    expect(sessaoAberta(await linha(id), depoisDoPrazo)).toBe(false);
  });

  it("sessão inexistente não vale", () => {
    expect(sessaoAberta(undefined, agora)).toBe(false);
  });

  it("o login seguinte apaga as sessões vencidas da pessoa, e só as dela", async () => {
    const marina = await outraPessoa();
    const velha = await abrirSessao(t.db, t.userId, agora);
    const velhaDaMarina = await abrirSessao(t.db, marina, agora);

    const amanha = new Date(agora.getTime() + 24 * HORA);
    await abrirSessao(t.db, t.userId, amanha);

    expect(await linha(velha)).toBeUndefined();
    expect(await linha(velhaDaMarina)).toBeDefined();
  });
});
