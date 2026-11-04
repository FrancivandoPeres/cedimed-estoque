import { and, eq, isNull, lt } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import { sessions } from "@/db/schema";
import { SESSION_TTL_SECONDS } from "./session-token";

/**
 * As sessões no banco: abrir no login, encerrar no Sair, e a pergunta que a
 * DAL faz a cada requisição — esta sessão ainda vale?
 *
 * Recebe o banco por parâmetro, como a trava de login, para os testes rodarem
 * contra o Postgres em memória sem cookie nem requisição.
 */

type Db = typeof Database;

/** Abre a sessão de um login e devolve o identificador que vai no cookie. */
export async function abrirSessao(db: Db, userId: string, agora: Date = new Date()) {
  /*
    Sessão vencida não serve para nada e só ocupa linha. A limpeza é de quem
    está entrando, e só das dele: cada login varre o próprio rastro, sem
    rotina agendada e sem tocar em sessão de mais ninguém.
  */
  await db.delete(sessions).where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, agora)));

  const [sessao] = await db
    .insert(sessions)
    .values({
      userId,
      createdAt: agora,
      expiresAt: new Date(agora.getTime() + SESSION_TTL_SECONDS * 1000),
    })
    .returning({ id: sessions.id });

  return sessao!.id;
}

/**
 * O Sair: marca a sessão como encerrada. Daqui em diante o cookie — e
 * qualquer cópia dele — é recusado pela DAL.
 *
 * Confere o dono junto com o identificador: quem chega aqui só encerra a
 * própria sessão, mesmo que o cookie trouxesse o número de outra.
 */
export async function encerrarSessao(
  db: Db,
  sessionId: string,
  userId: string,
  agora: Date = new Date(),
): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: agora })
    .where(
      and(eq(sessions.id, sessionId), eq(sessions.userId, userId), isNull(sessions.revokedAt)),
    );
}

/**
 * A sessão ainda vale? Precisa existir, não ter sido encerrada e estar no
 * prazo.
 *
 * O prazo é conferido aqui também, e não só no cookie: o banco é a fonte da
 * verdade, e a regra fica escrita onde a decisão é tomada.
 */
export function sessaoAberta(
  sessao: { revokedAt: Date | null; expiresAt: Date } | null | undefined,
  agora: Date = new Date(),
): boolean {
  if (!sessao) return false;
  if (sessao.revokedAt) return false;
  return sessao.expiresAt.getTime() > agora.getTime();
}
