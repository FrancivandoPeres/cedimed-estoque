import { and, eq, ne, notInArray } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import { accessAuditLog, userPermissions, users } from "@/db/schema";
import {
  effectivePermissions,
  isPermission,
  type Permission,
  type PermissionOverride,
  overridesFor,
} from "@/modules/auth/permissions";
import {
  type AccessChangeInput,
  AccessRuleError,
  type Actor,
  applyRoleOnlyPermissions,
  assertChangeAllowed,
  type PlannedChange,
  type TargetUser,
} from "./rules";

type Db = typeof Database;

export interface AccessChangeResult {
  changes: PlannedChange[];
  /** Como o acesso ficou depois de gravar. */
  permissions: Permission[];
}

/**
 * Grava a alteração de acesso e a auditoria na mesma transação: ou as duas
 * coisas acontecem, ou nenhuma. Nunca existe mudança de acesso sem registro de
 * quem fez e por quê.
 *
 * A checagem de regra é refeita aqui dentro, com os dados relidos do banco, e
 * não com o que veio do formulário: entre a tela carregar e o botão ser
 * apertado, o alvo pode ter sido promovido, desativado ou alterado por outra
 * pessoa. Quem decide é o estado de agora.
 */
export async function applyAccessChange(
  database: Db,
  actor: Actor,
  targetUserId: string,
  pedido: AccessChangeInput,
): Promise<AccessChangeResult> {
  /**
   * As capacidades de papel seguem o papel, venha o que vier no formulário.
   * Normalizado aqui, antes de tudo: é o único caminho por onde uma alteração
   * de acesso chega ao banco, então um pedido forjado não tem por onde passar.
   */
  const input: AccessChangeInput = {
    ...pedido,
    permissions: applyRoleOnlyPermissions(pedido.role, pedido.permissions),
  };

  return database.transaction(async (tx) => {
    const target = await loadTarget(tx as unknown as Db, targetUserId);
    const otherActiveManagers = await countOtherActiveManagers(tx as unknown as Db, targetUserId);

    const changes = assertChangeAllowed(actor, target, input, { otherActiveManagers });

    // 1. Perfil e situação.
    if (input.role !== target.role || input.active !== target.active) {
      await tx
        .update(users)
        .set({ role: input.role, active: input.active })
        .where(eq(users.id, targetUserId));
    }

    /**
     * 2. Ajustes individuais. Só sobra linha para o que destoa do papel novo:
     * se a pessoa sobe de perfil e passa a ter a capacidade por direito, o
     * ajuste antigo some em vez de ficar guardado repetindo o que já vale.
     */
    const desired = overridesFor(input.role, input.permissions);
    await syncOverrides(tx as unknown as Db, targetUserId, desired);

    // 3. Auditoria: uma linha por mudança, com o antes e o depois.
    const reason = input.reason.trim();
    await tx.insert(accessAuditLog).values(
      changes.map((change) => ({
        actorId: actor.id,
        targetUserId,
        action: change.action,
        permission: change.permission,
        previousValue: change.previousValue,
        newValue: change.newValue,
        reason,
      })),
    );

    return { changes, permissions: effectivePermissions(input.role, desired) };
  });
}

/** Lê o alvo com os ajustes individuais dele, já resolvidos em capacidades. */
export async function loadTarget(database: Db, userId: string): Promise<TargetUser> {
  const rows = await database
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      active: users.active,
      permission: userPermissions.permission,
      granted: userPermissions.granted,
    })
    .from(users)
    .leftJoin(userPermissions, eq(userPermissions.userId, users.id))
    .where(eq(users.id, userId));

  const first = rows[0];
  if (!first) throw new AccessRuleError("SELF_MANAGEMENT", "Usuário não encontrado.");

  const overrides: PermissionOverride[] = rows
    .filter((row) => isPermission(row.permission))
    .map((row) => ({ permission: row.permission as Permission, granted: row.granted! }));

  return {
    id: first.id,
    name: first.name,
    email: first.email,
    role: first.role,
    active: first.active,
    permissions: effectivePermissions(first.role, overrides),
  };
}

/**
 * Quantas OUTRAS pessoas ativas podem gerenciar acessos. Conta o papel e os
 * ajustes individuais juntos: quem recebeu `users:manage` por ajuste conta, e
 * quem teve a capacidade retirada por ajuste não conta, mesmo sendo do papel.
 */
export async function countOtherActiveManagers(
  database: Db,
  exceptUserId: string,
): Promise<number> {
  const rows = await database
    .select({
      role: users.role,
      permission: userPermissions.permission,
      granted: userPermissions.granted,
      id: users.id,
    })
    .from(users)
    .leftJoin(userPermissions, eq(userPermissions.userId, users.id))
    .where(and(eq(users.active, true), ne(users.id, exceptUserId)));

  const byUser = new Map<string, { role: (typeof rows)[number]["role"]; overrides: PermissionOverride[] }>();
  for (const row of rows) {
    const entry = byUser.get(row.id) ?? { role: row.role, overrides: [] };
    if (isPermission(row.permission)) {
      entry.overrides.push({ permission: row.permission as Permission, granted: row.granted! });
    }
    byUser.set(row.id, entry);
  }

  let count = 0;
  for (const { role, overrides } of byUser.values()) {
    if (effectivePermissions(role, overrides).includes("users:manage")) count += 1;
  }
  return count;
}

/** Deixa a tabela de ajustes exatamente com as linhas pedidas, sem sobra. */
async function syncOverrides(
  database: Db,
  userId: string,
  desired: readonly PermissionOverride[],
): Promise<void> {
  const keep = desired.map((o) => o.permission);

  await database
    .delete(userPermissions)
    .where(
      keep.length === 0
        ? eq(userPermissions.userId, userId)
        : and(
            eq(userPermissions.userId, userId),
            notInArray(userPermissions.permission, keep),
          ),
    );

  for (const { permission, granted } of desired) {
    await database
      .insert(userPermissions)
      .values({ userId, permission, granted })
      .onConflictDoUpdate({
        target: [userPermissions.userId, userPermissions.permission],
        set: { granted, updatedAt: new Date() },
      });
  }
}
