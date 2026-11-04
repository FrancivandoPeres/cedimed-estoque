import "server-only";
import { cookies } from "next/headers";
import { db } from "@/db/client";
import { abrirSessao, encerrarSessao } from "./session-store";
import {
  decryptSession,
  encryptSession,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  type SessionPayload,
} from "./session-token";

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
