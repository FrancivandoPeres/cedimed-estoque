import "server-only";
import { and, asc, count, desc, eq, gte, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db/client";
import {
  type AccessAuditAction,
  accessAuditLog,
  userPermissions,
  type UserRole,
  users,
} from "@/db/schema";
import {
  effectivePermissions,
  isPermission,
  type Permission,
  type PermissionOverride,
  ROLE_RANK,
} from "@/modules/auth/permissions";

export interface ManagedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
  /** Capacidades que a pessoa realmente tem hoje (papel + ajustes). */
  permissions: Permission[];
  /** Os ajustes individuais em si, para a matriz marcar o que destoa do papel. */
  overrides: PermissionOverride[];
  /** Quantos ajustes individuais destoam do papel. */
  overrideCount: number;
}

/** Todo mundo, do cargo mais alto ao mais baixo, com o acesso já resolvido. */
export async function listManagedUsers(): Promise<ManagedUser[]> {
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      active: users.active,
      createdAt: users.createdAt,
      lastLoginAt: users.lastLoginAt,
      permission: userPermissions.permission,
      granted: userPermissions.granted,
    })
    .from(users)
    .leftJoin(userPermissions, eq(userPermissions.userId, users.id))
    .orderBy(asc(users.name));

  const byId = new Map<string, Omit<ManagedUser, "permissions" | "overrideCount"> & {
    overrides: PermissionOverride[];
  }>();

  for (const row of rows) {
    const entry = byId.get(row.id) ?? {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      active: row.active,
      createdAt: row.createdAt,
      lastLoginAt: row.lastLoginAt,
      overrides: [] as PermissionOverride[],
    };
    if (isPermission(row.permission)) {
      entry.overrides.push({ permission: row.permission, granted: row.granted! });
    }
    byId.set(row.id, entry);
  }

  return [...byId.values()]
    .map(({ overrides, ...user }) => ({
      ...user,
      permissions: effectivePermissions(user.role, overrides),
      overrides,
      overrideCount: overrides.length,
    }))
    .sort((a, b) => ROLE_RANK[b.role] - ROLE_RANK[a.role] || a.name.localeCompare(b.name, "pt-BR"));
}

export async function getManagedUser(userId: string): Promise<ManagedUser | null> {
  const all = await listManagedUsers();
  return all.find((user) => user.id === userId) ?? null;
}

export interface AccessAuditEntry {
  id: string;
  action: AccessAuditAction;
  permission: string | null;
  previousValue: string | null;
  newValue: string | null;
  reason: string;
  createdAt: Date;
  actorName: string;
  /** O nome de quem fez também pode ser trocado; o e-mail não. */
  actorEmail: string;
  actorRole: UserRole;
  targetId: string;
  targetName: string;
  /**
   * Apelido que a conta usa HOJE. A tela compara com o `newValue` da linha
   * para saber se aquele apelido ainda está valendo: cancelar um apelido que
   * já foi trocado por outro seria desfazer o passado, não o presente.
   */
  targetDisplayName: string | null;
  /** Identifica a conta sem ambiguidade — dois nomes podem ser iguais. */
  targetEmail: string;
  targetRole: UserRole;
}

const actorUser = alias(users, "actor_user");
const targetUser = alias(users, "target_user");

/**
 * Histórico de alterações de acesso, do mais recente ao mais antigo.
 * `targetUserId` restringe ao histórico de uma pessoa.
 */
export async function listAccessAudit({
  targetUserId,
  actions,
  limit = 200,
}: {
  targetUserId?: string;
  /** Tipos de alteração a mostrar; vazio ou ausente traz tudo. */
  actions?: readonly AccessAuditAction[];
  limit?: number;
} = {}): Promise<AccessAuditEntry[]> {
  const base = db
    .select({
      id: accessAuditLog.id,
      action: accessAuditLog.action,
      permission: accessAuditLog.permission,
      previousValue: accessAuditLog.previousValue,
      newValue: accessAuditLog.newValue,
      reason: accessAuditLog.reason,
      createdAt: accessAuditLog.createdAt,
      actorName: actorUser.name,
      actorEmail: actorUser.email,
      actorRole: actorUser.role,
      targetId: targetUser.id,
      targetName: targetUser.name,
      targetDisplayName: targetUser.displayName,
      targetEmail: targetUser.email,
      targetRole: targetUser.role,
    })
    .from(accessAuditLog)
    .innerJoin(actorUser, eq(actorUser.id, accessAuditLog.actorId))
    .innerJoin(targetUser, eq(targetUser.id, accessAuditLog.targetUserId))
    .$dynamic();

  const condicoes = [
    targetUserId ? eq(accessAuditLog.targetUserId, targetUserId) : undefined,
    actions && actions.length > 0 ? inArray(accessAuditLog.action, actions) : undefined,
  ].filter((c) => c !== undefined);

  const filtered = condicoes.length > 0 ? base.where(and(...condicoes)) : base;

  return filtered.orderBy(desc(accessAuditLog.createdAt)).limit(limit);
}

export const NOMES_POR_PAGINA = 10;

export interface PaginaDeAuditoria {
  entries: AccessAuditEntry[];
  total: number;
  page: number;
  pageCount: number;
}

/**
 * O mesmo histórico, em páginas.
 *
 * `listAccessAudit` continua existindo para quem quer um pedaço do começo —
 * o histórico de uma pessoa na tela dela, por exemplo, onde uma lista curta
 * basta e paginar atrapalharia. Esta é para a tela que lista tudo e precisa
 * parar de crescer.
 *
 * A contagem roda junto com a busca, e não depois: a tela mostra "página 2 de
 * 6" e o 6 precisa ser do mesmo instante que as linhas, senão o número
 * promete uma página que já não existe.
 */
export async function listAccessAuditPage(
  {
    actions,
    page = 1,
    pageSize = NOMES_POR_PAGINA,
    desde,
  }: {
    actions?: readonly AccessAuditAction[];
    page?: number;
    pageSize?: number;
    /**
     * Mostra só o que veio deste instante em diante. É assim que a tela do
     * Histórico dos Nomes começa na última limpeza, sem nada ser apagado.
     */
    desde?: Date | null;
  } = {},
  conexao: typeof db = db,
): Promise<PaginaDeAuditoria> {
  const condicoes = [
    actions && actions.length > 0 ? inArray(accessAuditLog.action, actions) : undefined,
    desde ? gte(accessAuditLog.createdAt, desde) : undefined,
  ].filter((c) => c !== undefined);
  const onde = condicoes.length > 0 ? and(...condicoes) : undefined;

  const [{ total }] = await conexao
    .select({ total: count() })
    .from(accessAuditLog)
    .where(onde);

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const atual = Math.min(Math.max(1, Math.trunc(page)), pageCount);

  const entries = await conexao
    .select({
      id: accessAuditLog.id,
      action: accessAuditLog.action,
      permission: accessAuditLog.permission,
      previousValue: accessAuditLog.previousValue,
      newValue: accessAuditLog.newValue,
      reason: accessAuditLog.reason,
      createdAt: accessAuditLog.createdAt,
      actorName: actorUser.name,
      actorEmail: actorUser.email,
      actorRole: actorUser.role,
      targetId: targetUser.id,
      targetName: targetUser.name,
      targetDisplayName: targetUser.displayName,
      targetEmail: targetUser.email,
      targetRole: targetUser.role,
    })
    .from(accessAuditLog)
    .innerJoin(actorUser, eq(actorUser.id, accessAuditLog.actorId))
    .innerJoin(targetUser, eq(targetUser.id, accessAuditLog.targetUserId))
    .where(onde)
    // O id desempata linhas do mesmo instante: sem ele, duas gravadas no
    // mesmo segundo podem trocar de lugar entre uma página e outra, e uma
    // delas aparece duas vezes enquanto a outra some.
    .orderBy(desc(accessAuditLog.createdAt), desc(accessAuditLog.id))
    .limit(pageSize)
    .offset((atual - 1) * pageSize);

  return { entries, total, page: atual, pageCount };
}
