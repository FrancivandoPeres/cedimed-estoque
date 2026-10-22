import { and, eq, isNull } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import { accessAuditLog, userNotices, users } from "@/db/schema";

type Db = typeof Database;

/**
 * Cancelar o apelido que alguém escolheu para si.
 *
 * O apelido é escolha da pessoa, e continua sendo. Isto não edita o apelido
 * de ninguém — só retira o que não é nome nem sobrenome e devolve o nome do
 * cadastro, que é o que a T.I. registrou quando criou a conta.
 *
 * Três coisas acontecem juntas, numa transação só: o apelido sai, o
 * livro-razão recebe a linha, e a pessoa recebe um recado. Separadas, daria
 * para cancelar o apelido de alguém sem ela ficar sabendo por quê — e o
 * próximo apelido que ela escolhesse seria um chute no escuro.
 */

export class SemApelidoError extends Error {
  constructor() {
    super("Esta conta já usa o nome do cadastro. Não há apelido para cancelar.");
    this.name = "SemApelidoError";
  }
}

export class ContaNaoEncontradaError extends Error {
  constructor() {
    super("Essa conta não existe mais. Atualize a página.");
    this.name = "ContaNaoEncontradaError";
  }
}

export interface ApelidoCancelado {
  /** O apelido que saiu, para a tela poder citá-lo. */
  apelido: string;
  /** O nome que volta a valer. */
  nomeDoCadastro: string;
}

export async function cancelarApelido(
  database: Db,
  actorId: string,
  targetUserId: string,
): Promise<ApelidoCancelado> {
  return database.transaction(async (tx) => {
    const [alvo] = await tx
      .select({ id: users.id, name: users.name, displayName: users.displayName })
      .from(users)
      .where(eq(users.id, targetUserId));

    if (!alvo) throw new ContaNaoEncontradaError();
    if (!alvo.displayName) throw new SemApelidoError();

    await tx.update(users).set({ displayName: null }).where(eq(users.id, targetUserId));

    await tx.insert(accessAuditLog).values({
      actorId,
      targetUserId,
      action: "DISPLAY_NAME_CHANGED",
      permission: null,
      previousValue: alvo.displayName,
      newValue: null,
      reason: "A T.I. cancelou o apelido: só nome ou sobrenome.",
    });

    /*
     * O recado guarda o apelido retirado para a tela poder citá-lo. Sem isso,
     * quem abrisse o sistema leria "seu apelido foi cancelado" sem saber qual
     * — e ele já teria sumido do perfil.
     */
    await tx.insert(userNotices).values({
      userId: targetUserId,
      type: "DISPLAY_NAME_RESET",
      detail: alvo.displayName,
    });

    return { apelido: alvo.displayName, nomeDoCadastro: alvo.name };
  });
}

export interface AvisoPendente {
  id: string;
  type: "DISPLAY_NAME_RESET";
  detail: string | null;
}

/** O recado mais antigo que a pessoa ainda não leu; null quando não há. */
export async function avisoPendente(
  database: Db,
  userId: string,
): Promise<AvisoPendente | null> {
  const [aviso] = await database
    .select({ id: userNotices.id, type: userNotices.type, detail: userNotices.detail })
    .from(userNotices)
    .where(and(eq(userNotices.userId, userId), isNull(userNotices.readAt)))
    .orderBy(userNotices.createdAt)
    .limit(1);

  return aviso ?? null;
}

/**
 * Marca como lido. Confere o dono do recado na própria condição: ninguém dá
 * por lido o recado de outra pessoa, nem mandando o identificador na mão.
 */
export async function marcarAvisoLido(
  database: Db,
  userId: string,
  noticeId: string,
): Promise<void> {
  await database
    .update(userNotices)
    .set({ readAt: new Date() })
    .where(and(eq(userNotices.id, noticeId), eq(userNotices.userId, userId)));
}
