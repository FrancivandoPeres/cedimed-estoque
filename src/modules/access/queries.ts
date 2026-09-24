import "server-only";
import { asc, desc, eq } from "drizzle-orm";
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
  actorRole: UserRole;
  targetId: string;
  targetName: string;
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
  limit = 200,
}: { targetUserId?: string; limit?: number } = {}): Promise<AccessAuditEntry[]> {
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
      actorRole: actorUser.role,
      targetId: targetUser.id,
      targetName: targetUser.name,
      targetRole: targetUser.role,
    })
    .from(accessAuditLog)
    .innerJoin(actorUser, eq(actorUser.id, accessAuditLog.actorId))
    .innerJoin(targetUser, eq(targetUser.id, accessAuditLog.targetUserId))
    .$dynamic();

  const filtered = targetUserId
    ? base.where(eq(accessAuditLog.targetUserId, targetUserId))
    : base;

  return filtered.orderBy(desc(accessAuditLog.createdAt)).limit(limit);
}
