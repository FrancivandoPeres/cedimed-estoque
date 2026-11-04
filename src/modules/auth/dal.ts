import "server-only";
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db/client";
import { sessions, userPermissions, users } from "@/db/schema";
import {
  can,
  effectivePermissions,
  isPermission,
  type Permission,
  type PermissionOverride,
} from "./permissions";
import { sessaoAberta } from "./session-store";
import { decryptSession, SESSION_COOKIE } from "./session-token";

/**
 * Camada de acesso a dados da autenticação. Toda página, ação e consulta
 * protegida passa por aqui — o proxy faz apenas o redirecionamento otimista.
 */
export const getCurrentUser = cache(async () => {
  const session = await decryptSession((await cookies()).get(SESSION_COOKIE)?.value);
  // Cookie sem sessão no banco é de antes de a tabela existir: não há como
  // saber se a pessoa já saiu dele, então não vale.
  if (!session?.sessionId) return null;

  // Uma consulta só: o usuário, a sessão do cookie e os ajustes de acesso dele.
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      displayName: users.displayName,
      email: users.email,
      role: users.role,
      active: users.active,
      sessionsValidFrom: users.sessionsValidFrom,
      sessionRevokedAt: sessions.revokedAt,
      sessionExpiresAt: sessions.expiresAt,
      sessionLastSeenAt: sessions.lastSeenAt,
      permission: userPermissions.permission,
      granted: userPermissions.granted,
    })
    .from(users)
    // A sessão precisa ser desta conta: o número de outra não abre esta.
    .innerJoin(
      sessions,
      and(eq(sessions.id, session.sessionId), eq(sessions.userId, users.id)),
    )
    .leftJoin(userPermissions, eq(userPermissions.userId, users.id))
    .where(eq(users.id, session.userId));

  const first = rows[0];
  if (!first?.active) return null;
  if (sessaoVencida(first.sessionsValidFrom, session.issuedAt)) return null;
  // Saiu por esta sessão (Sair), passou do prazo ou ficou mais de cinco
  // minutos fora da tela: o cookie, e qualquer cópia dele, para de valer.
  if (
    !sessaoAberta({
      revokedAt: first.sessionRevokedAt,
      expiresAt: first.sessionExpiresAt,
      lastSeenAt: first.sessionLastSeenAt,
    })
  ) {
    return null;
  }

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
    /** A sessão deste cookie, para o sinal da tela aberta renovar. */
    sessionId: session.sessionId,
    name: first.name,
    displayName: first.displayName,
    email: first.email,
    role: first.role,
    active: first.active,
    permissions: effectivePermissions(first.role, overrides),
  };
});

/**
 * A sessão foi emitida antes do corte da conta?
 *
 * O corte avança quando a T.I. define uma senha nova para alguém. A partir
 * daí, a aba que a pessoa tinha aberta para de ser aceita — trocar a senha e
 * deixar a sessão viva seria trocar a fechadura sem recolher a chave.
 *
 * A comparação é em segundos cheios dos dois lados, que é a unidade do `iat`.
 * Quem entra depois da troca não é derrubado por arredondamento: entrando no
 * mesmo segundo do corte, os dois valores empatam, e empate não vence. Folga
 * maior que isso não protegeria ninguém — deixaria passar sessão nascida
 * antes do corte, que é exatamente a que precisa cair.
 *
 * Sobra um segundo de imprecisão, herdado do `iat`: quem entrou na mesma
 * fração de segundo em que a senha foi trocada continua valendo. Fechar isso
 * exigiria numerar as sessões na conta, e a diferença prática é nenhuma —
 * ninguém escolhe o instante em que a T.I. troca uma senha.
 */
export function sessaoVencida(corte: Date | null, emitidaEm: number | undefined): boolean {
  if (!corte) return false;
  // Cartão sem data de emissão é de antes deste campo existir: não vale mais.
  if (emitidaEm === undefined) return true;
  return emitidaEm < Math.floor(corte.getTime() / 1000);
}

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
