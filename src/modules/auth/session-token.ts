import { jwtVerify, SignJWT } from "jose";
import type { UserRole } from "@/db/schema";

export const SESSION_COOKIE = "cedimed_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 10; // um turno de trabalho

export interface SessionPayload {
  userId: string;
  role: UserRole;
  /**
   * A linha desta sessão em `sessions`. É ela que o Sair cancela no banco;
   * sem ela, sair só apagaria o cookie, e uma cópia dele continuaria valendo.
   * Ausente em cartão emitido antes da tabela existir — e a DAL o recusa.
   */
  sessionId?: string;
  /**
   * Quando o cartão foi assinado, em segundos (o `iat` do JWT).
   *
   * É o que permite recusar sessões antigas sem manter lista de quem está
   * dentro: a conta guarda a data de corte, e qualquer cartão assinado antes
   * dela deixa de valer. Ausente em cartão emitido antes deste campo existir
   * — e a DAL trata ausência como "velho demais", que é o lado seguro.
   */
  issuedAt?: number;
}

function secretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET ausente ou curto demais (mínimo de 32 caracteres).");
  }
  return new TextEncoder().encode(secret);
}

export async function encryptSession(payload: SessionPayload) {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

export async function decryptSession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (typeof payload.userId !== "string" || typeof payload.role !== "string") return null;
    return {
      userId: payload.userId,
      role: payload.role as UserRole,
      sessionId: typeof payload.sessionId === "string" ? payload.sessionId : undefined,
      issuedAt: typeof payload.iat === "number" ? payload.iat : undefined,
    };
  } catch {
    return null;
  }
}
