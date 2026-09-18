import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "@/test/test-db";
import {
  checkLoginBlock,
  clearLoginFailures,
  LOGIN_LIMIT,
  registerLoginFailure,
} from "./rate-limit";

const EMAIL = "alvo@cedimed.local";
const IP = "200.0.0.1";

let t: TestDb;
beforeEach(async () => {
  t = await createTestDb();
});
afterEach(() => t.cleanup());

/** Erra a senha `times` vezes seguidas, um minuto entre cada tentativa. */
async function errar(times: number, start: Date, email = EMAIL, ip: string | null = IP) {
  let last = null;
  for (let i = 0; i < times; i++) {
    const now = new Date(start.getTime() + i * 60_000);
    last = await registerLoginFailure(t.db, email, ip, now);
  }
  return last;
}

describe("trava de tentativas de login", () => {
  const start = new Date("2026-09-18T10:00:00Z");

  it("deixa errar até o limite e só então trava", async () => {
    const antes = await errar(LOGIN_LIMIT.maxFailures - 1, start);
    expect(antes).toBeNull();

    const agora = new Date(start.getTime() + (LOGIN_LIMIT.maxFailures - 1) * 60_000);
    expect(await checkLoginBlock(t.db, EMAIL, IP, agora)).toBeNull();

    const travou = await errar(LOGIN_LIMIT.maxFailures, start);
    expect(travou).not.toBeNull();
    expect(await checkLoginBlock(t.db, EMAIL, IP, agora)).not.toBeNull();
  });

  it("libera sozinha quando o tempo de castigo passa", async () => {
    await errar(LOGIN_LIMIT.maxFailures, start);
    const fim = new Date(start.getTime() + (LOGIN_LIMIT.blockMinutes + 10) * 60_000);
    expect(await checkLoginBlock(t.db, EMAIL, IP, fim)).toBeNull();
  });

  it("trava o e-mail mesmo quando o ataque vem de vários endereços", async () => {
    for (let i = 0; i < LOGIN_LIMIT.maxFailures; i++) {
      await registerLoginFailure(t.db, EMAIL, `10.0.0.${i}`, new Date(start.getTime() + i * 60_000));
    }
    const agora = new Date(start.getTime() + LOGIN_LIMIT.maxFailures * 60_000);
    expect(await checkLoginBlock(t.db, EMAIL, "10.0.0.99", agora)).not.toBeNull();
  });

  it("trava o endereço mesmo quando o atacante troca de e-mail", async () => {
    for (let i = 0; i < LOGIN_LIMIT.maxFailures; i++) {
      await registerLoginFailure(t.db, `alvo${i}@cedimed.local`, IP, new Date(start.getTime() + i * 60_000));
    }
    const agora = new Date(start.getTime() + LOGIN_LIMIT.maxFailures * 60_000);
    expect(await checkLoginBlock(t.db, "outro@cedimed.local", IP, agora)).not.toBeNull();
  });

  it("esquece erros antigos: tentativas espaçadas não travam", async () => {
    for (let i = 0; i < LOGIN_LIMIT.maxFailures * 2; i++) {
      const now = new Date(start.getTime() + i * (LOGIN_LIMIT.windowMinutes + 1) * 60_000);
      expect(await registerLoginFailure(t.db, EMAIL, IP, now)).toBeNull();
    }
  });

  it("acertar a senha zera a contagem", async () => {
    await errar(LOGIN_LIMIT.maxFailures - 1, start);
    await clearLoginFailures(t.db, EMAIL, IP);

    // Depois de zerar, o limite recomeça do começo.
    const depois = new Date(start.getTime() + 10 * 60_000);
    const antes = await errar(LOGIN_LIMIT.maxFailures - 1, depois);
    expect(antes).toBeNull();
  });
});
