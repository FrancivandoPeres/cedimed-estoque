import { eq, inArray } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import { loginAttempts } from "@/db/schema";

/**
 * Trava de tentativas de login.
 *
 * Sem ela, quem descobrir um e-mail pode testar senhas sem limite. Contamos os
 * erros por e-mail (protege a conta) e por endereço de origem (protege contra
 * quem varre vários e-mails). Passando do limite, a chave fica travada por um
 * tempo; um acerto zera a contagem.
 *
 * O contador fica no banco, e não na memória, porque a Vercel roda várias
 * instâncias: em memória ele seria zerado a cada instância nova.
 */

type Db = typeof Database;

export const LOGIN_LIMIT = {
  /** Erros tolerados antes de travar. */
  maxFailures: 5,
  /** Quanto tempo a chave fica travada. */
  blockMinutes: 15,
  /** Erros antigos são esquecidos depois disso. */
  windowMinutes: 15,
} as const;

const MINUTE = 60_000;

export interface LoginBlock {
  /** Minutos que faltam para liberar (sempre ≥ 1). */
  minutesLeft: number;
}

function keysFor(email: string, ip: string | null) {
  const keys = [`email:${email}`];
  if (ip) keys.push(`ip:${ip}`);
  return keys;
}

/** Diz se o e-mail ou a origem estão travados neste momento. */
export async function checkLoginBlock(
  db: Db,
  email: string,
  ip: string | null,
  now: Date = new Date(),
): Promise<LoginBlock | null> {
  const rows = await db
    .select({ blockedUntil: loginAttempts.blockedUntil })
    .from(loginAttempts)
    .where(inArray(loginAttempts.key, keysFor(email, ip)));

  const until = rows
    .map((row) => row.blockedUntil)
    .filter((date): date is Date => date !== null && date.getTime() > now.getTime())
    .sort((a, b) => b.getTime() - a.getTime())[0];

  if (!until) return null;
  return { minutesLeft: Math.max(1, Math.ceil((until.getTime() - now.getTime()) / MINUTE)) };
}

/** Registra um erro de senha e trava a chave quando o limite é atingido. */
export async function registerLoginFailure(
  db: Db,
  email: string,
  ip: string | null,
  now: Date = new Date(),
): Promise<LoginBlock | null> {
  const windowStart = new Date(now.getTime() - LOGIN_LIMIT.windowMinutes * MINUTE);
  let block: LoginBlock | null = null;

  for (const key of keysFor(email, ip)) {
    // Ler e gravar dentro da transação: duas tentativas ao mesmo tempo não
    // conseguem contar o mesmo erro duas vezes nem pular o limite.
    const travou = await db.transaction(async (tx) => {
      const [atual] = await tx
        .select({ failures: loginAttempts.failures, lastFailureAt: loginAttempts.lastFailureAt })
        .from(loginAttempts)
        .where(eq(loginAttempts.key, key))
        .for("update");

      // Erro antigo demais: a contagem recomeça.
      const recente = atual && atual.lastFailureAt >= windowStart;
      const failures = recente ? atual.failures + 1 : 1;
      const blockedUntil =
        failures >= LOGIN_LIMIT.maxFailures
          ? new Date(now.getTime() + LOGIN_LIMIT.blockMinutes * MINUTE)
          : null;

      await tx
        .insert(loginAttempts)
        .values({ key, failures, lastFailureAt: now, blockedUntil })
        .onConflictDoUpdate({
          target: loginAttempts.key,
          set: { failures, lastFailureAt: now, blockedUntil },
        });

      return blockedUntil !== null;
    });

    if (travou) block = { minutesLeft: LOGIN_LIMIT.blockMinutes };
  }

  return block;
}

/** Acertou a senha: a contagem some. */
export async function clearLoginFailures(db: Db, email: string, ip: string | null): Promise<void> {
  await db.delete(loginAttempts).where(inArray(loginAttempts.key, keysFor(email, ip)));
}
