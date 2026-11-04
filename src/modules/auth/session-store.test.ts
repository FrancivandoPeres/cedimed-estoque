import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, type TestDb } from "@/test/test-db";
import { AUSENCIA_MAXIMA_MS } from "./ausencia";
import { abrirSessao, encerrarSessao, registrarSinal, sessaoAberta } from "./session-store";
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
    // No mesmo instante: o que derruba é o Sair, não a ausência.
    await encerrarSessao(t.db, id, t.userId, agora);

    expect(sessaoAberta(await linha(id), agora)).toBe(false);
  });

  it("um aviso atrasado não ressuscita quem saiu", async () => {
    const id = await abrirSessao(t.db, t.userId, agora);
    await encerrarSessao(t.db, id, t.userId, agora);
    await registrarSinal(t.db, id, t.userId, agora);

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

  it("passado o prazo, a sessão não vale mesmo com a tela aberta avisando", async () => {
    const id = await abrirSessao(t.db, t.userId, agora);
    const depoisDoPrazo = new Date(agora.getTime() + SESSION_TTL_SECONDS * 1000 + 1000);
    // A tela avisou um instante antes: o que derruba é o prazo, não a ausência.
    await registrarSinal(t.db, id, t.userId, new Date(depoisDoPrazo.getTime() - 1000));

    expect(sessaoAberta(await linha(id), depoisDoPrazo)).toBe(false);
  });

  describe("celular largado", () => {
    const MINUTO = 60 * 1000;

    it("até 5 minutos fora da tela, a sessão continua", async () => {
      const id = await abrirSessao(t.db, t.userId, agora);
      expect(AUSENCIA_MAXIMA_MS).toBe(5 * MINUTO);

      expect(sessaoAberta(await linha(id), new Date(agora.getTime() + 5 * MINUTO))).toBe(true);
    });

    it("passou de 5 minutos sem aviso da tela, pede a senha de novo", async () => {
      const id = await abrirSessao(t.db, t.userId, agora);

      expect(sessaoAberta(await linha(id), new Date(agora.getTime() + 5 * MINUTO + 1000))).toBe(
        false,
      );
    });

    it("com a tela aberta avisando, a sessão segue horas a fio", async () => {
      const id = await abrirSessao(t.db, t.userId, agora);
      // Um aviso por minuto durante duas horas, como a tela à vista faz.
      for (let minuto = 1; minuto <= 120; minuto += 1) {
        await registrarSinal(t.db, id, t.userId, new Date(agora.getTime() + minuto * MINUTO));
      }

      expect(sessaoAberta(await linha(id), new Date(agora.getTime() + 121 * MINUTO))).toBe(true);
    });

    it("o aviso de uma pessoa não renova a sessão de outra", async () => {
      const marina = await outraPessoa();
      const daMarina = await abrirSessao(t.db, marina, agora);

      await registrarSinal(t.db, daMarina, t.userId, new Date(agora.getTime() + 4 * MINUTO));

      expect(
        sessaoAberta(await linha(daMarina), new Date(agora.getTime() + 6 * MINUTO)),
      ).toBe(false);
    });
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
