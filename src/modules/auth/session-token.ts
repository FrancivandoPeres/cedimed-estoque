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
  /** Fim do prazo do cartão, em segundos (o `exp` do JWT). */
  expiresAt?: number;
  /**
   * Quando a senha foi digitada de novo por esta pessoa, em segundos. Ações
   * sensíveis (dar saída, liberar, excluir) só valem se isto for recente — é o
   * que impede o celular passado de mão em mão de agir em nome de outro.
   */
  reauthAt?: number;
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

/**
 * Assina de novo o cartão mantendo a data de emissão e o fim do prazo
 * originais. Confirmar a senha não pode estender a sessão de 10 horas.
 */
export async function encryptSessionComPrazo(
  payload: SessionPayload,
  issuedAt: number,
  expiresAt: number,
) {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(issuedAt)
    .setExpirationTime(expiresAt)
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
      expiresAt: typeof payload.exp === "number" ? payload.exp : undefined,
      reauthAt: typeof payload.reauthAt === "number" ? payload.reauthAt : undefined,
    };
  } catch {
    return null;
  }
}
