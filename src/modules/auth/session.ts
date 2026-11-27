import "server-only";
import { cookies } from "next/headers";
import { db } from "@/db/client";
import { abrirSessao, encerrarSessao } from "./session-store";
import {
  decryptSession,
  encryptSession,
  encryptSessionComPrazo,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  type SessionPayload,
} from "./session-token";

/**
 * Por quanto tempo uma senha digitada vale para as ações sensíveis. Curto de
 * propósito: cobre uma sequência de saídas, e não uma manhã inteira no celular
 * de outra pessoa.
 */
export const JANELA_DE_SENHA_SEGUNDOS = 5 * 60;

/** A senha foi digitada de novo há pouco tempo, neste aparelho? */
export async function senhaConfirmadaRecentemente(): Promise<boolean> {
  const session = await decryptSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session?.reauthAt) return false;
  const agora = Math.floor(Date.now() / 1000);
  return agora - session.reauthAt <= JANELA_DE_SENHA_SEGUNDOS;
}

/**
 * Registra no cartão que a senha foi confirmada agora. Mantém o prazo da
 * sessão: confirmar a senha não estende as 10 horas.
 */
export async function registrarConfirmacaoDeSenha(): Promise<boolean> {
  const store = await cookies();
  const session = await decryptSession(store.get(SESSION_COOKIE)?.value);
  if (!session?.sessionId || !session.issuedAt || !session.expiresAt) return false;

  const agora = Math.floor(Date.now() / 1000);
  const token = await encryptSessionComPrazo(
    { ...session, reauthAt: agora },
    session.issuedAt,
    session.expiresAt,
  );
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.max(0, session.expiresAt - agora),
  });
  return true;
}

export async function createSession(payload: Omit<SessionPayload, "sessionId" | "issuedAt">) {
  const sessionId = await abrirSessao(db, payload.userId);
  const token = await encryptSession({ ...payload, sessionId });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

/**
 * Encerra a sessão no banco antes de apagar o cookie. Só apagar o cookie
 * limpava este navegador e mais nada: uma cópia do cookie continuava valendo.
 */
export async function deleteSession() {
  const store = await cookies();
  const session = await decryptSession(store.get(SESSION_COOKIE)?.value);
  if (session?.sessionId) await encerrarSessao(db, session.sessionId, session.userId);
  store.delete(SESSION_COOKIE);
}
