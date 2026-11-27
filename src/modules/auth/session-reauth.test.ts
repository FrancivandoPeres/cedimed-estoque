import { beforeAll, describe, expect, it } from "vitest";
import { decryptSession, encryptSession, encryptSessionComPrazo } from "./session-token";

beforeAll(() => {
  process.env.SESSION_SECRET = "teste-de-sessao-com-mais-de-trinta-e-dois-caracteres";
});

describe("confirmação de senha no cartão da sessão", () => {
  it("guarda o momento da confirmação e o devolve ao ler o cartão", async () => {
    const agora = Math.floor(Date.now() / 1000);
    const token = await encryptSessionComPrazo(
      { userId: "u1", role: "EMPLOYEE", sessionId: "s1", reauthAt: agora },
      agora - 600,
      agora + 36_000,
    );
    const lido = await decryptSession(token);
    expect(lido?.reauthAt).toBe(agora);
  });

  it("não estende o prazo: mantém o fim original da sessão", async () => {
    const emissao = Math.floor(Date.now() / 1000) - 3600;
    const fim = emissao + 36_000;
    const token = await encryptSessionComPrazo(
      { userId: "u1", role: "EMPLOYEE", sessionId: "s1", reauthAt: emissao + 3000 },
      emissao,
      fim,
    );
    const lido = await decryptSession(token);
    expect(lido?.issuedAt).toBe(emissao);
    expect(lido?.expiresAt).toBe(fim);
  });

  it("cartão antigo, sem confirmação, não traz reauthAt", async () => {
    const token = await encryptSession({ userId: "u1", role: "EMPLOYEE", sessionId: "s1" });
    const lido = await decryptSession(token);
    expect(lido?.reauthAt).toBeUndefined();
  });
});
