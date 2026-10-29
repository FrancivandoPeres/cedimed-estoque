import { eq } from "drizzle-orm";
import * as z from "zod";
import type { db as Database } from "@/db/client";
import { accessAuditLog, users } from "@/db/schema";
import { AccountNameValue } from "@/modules/auth/account-name";
import { type AccessHolder, can } from "@/modules/auth/permissions";
import { assertNomeLivre } from "./nome-em-uso";
import { REASON_MAX, REASON_MIN } from "./rules";

type Db = typeof Database;

/**
 * Corrigir o nome do cadastro de uma conta.
 *
 * Fica fora da hierarquia de propósito. `canManageUser` impede mexer em quem
 * está acima e em si mesmo, o que é certo para acesso — mas nome não entrega
 * poder nenhum, e com aquela regra o nome do dono seria o único do sistema
 * impossível de arrumar, já que não há ninguém acima dele.
 *
 * Em troca, toda correção vai para o livro-razão com autor, antes, depois e
 * motivo. Quem pode corrigir não pode corrigir em silêncio.
 */
export function canRenameUser(actor: AccessHolder): boolean {
  return can(actor, "users:rename");
}

export { ACCOUNT_NAME_MAX_LENGTH } from "@/modules/auth/account-name";

/** O mesmo nome que a pessoa escreve em Meu perfil, mais o motivo que a T.I. deve. */
export const AccountNameSchema = z.object({
  name: AccountNameValue,
  reason: z
    .string({ error: "Escreva o motivo da correção." })
    .trim()
    .min(REASON_MIN, { error: `Explique o motivo em pelo menos ${REASON_MIN} caracteres.` })
    .max(REASON_MAX, { error: `Use no máximo ${REASON_MAX} caracteres.` }),
});

export class UserNotFoundError extends Error {
  constructor() {
    super("Essa conta não existe mais. Atualize a página.");
    this.name = "UserNotFoundError";
  }
}

export interface RenameResult {
  previousName: string;
  newName: string;
  /** Falso quando o nome digitado era igual ao que já estava lá. */
  changed: boolean;
}

/**
 * Grava o nome novo e a linha do livro-razão na mesma transação: ou as duas
 * coisas acontecem, ou nenhuma. Nunca existe nome trocado sem registro.
 */
export async function renameUser(
  database: Db,
  actorId: string,
  targetUserId: string,
  input: { name: string; reason: string },
): Promise<RenameResult> {
  return database.transaction(async (tx) => {
    const [target] = await tx
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(eq(users.id, targetUserId));

    if (!target) throw new UserNotFoundError();
    if (target.name === input.name) {
      return { previousName: target.name, newName: input.name, changed: false };
    }

    // Vale para a T.I. também: se ela pudesse criar o nome repetido, a
    // garantia de que "Pedido por Fulano" aponta para uma pessoa só cairia
    // pelo outro lado.
    await assertNomeLivre(tx, input.name, targetUserId);

    await tx.update(users).set({ name: input.name }).where(eq(users.id, targetUserId));
    await tx.insert(accessAuditLog).values({
      actorId,
      targetUserId,
      action: "NAME_CHANGED",
      permission: null,
      previousValue: target.name,
      newValue: input.name,
      reason: input.reason,
    });

    return { previousName: target.name, newName: input.name, changed: true };
  });
}
