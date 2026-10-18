import "server-only";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db/client";
import { userPermissions, users } from "@/db/schema";
import {
  can,
  effectivePermissions,
  isPermission,
  type Permission,
  type PermissionOverride,
} from "./permissions";
import { decryptSession, SESSION_COOKIE } from "./session-token";

/**
 * Camada de acesso a dados da autenticação. Toda página, ação e consulta
 * protegida passa por aqui — o proxy faz apenas o redirecionamento otimista.
 */
export const getCurrentUser = cache(async () => {
  const session = await decryptSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;

  // Uma consulta só: o usuário e os ajustes individuais de acesso dele.
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      displayName: users.displayName,
      email: users.email,
      role: users.role,
      active: users.active,
      permission: userPermissions.permission,
      granted: userPermissions.granted,
    })
    .from(users)
    .leftJoin(userPermissions, eq(userPermissions.userId, users.id))
    .where(eq(users.id, session.userId));

  const first = rows[0];
  if (!first?.active) return null;

  const overrides: PermissionOverride[] = rows
    .filter((row) => isPermission(row.permission))
    .map((row) => ({ permission: row.permission as Permission, granted: row.granted! }));

  /**
   * Papel e ajustes vêm do banco, não do token: conceder ou retirar acesso vale
   * já na requisição seguinte, sem esperar a sessão expirar e sem derrubar
   * ninguém. Desativar alguém corta o acesso na mesma hora, pelo `active`.
   */
  return {
    id: first.id,
    name: first.name,
    displayName: first.displayName,
    email: first.email,
    role: first.role,
    active: first.active,
    permissions: effectivePermissions(first.role, overrides),
  };
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user, permission)) redirect("/sem-permissao");
  return user;
}
