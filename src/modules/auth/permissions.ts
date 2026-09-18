import type { UserRole } from "@/db/schema";

/**
 * Capacidades do sistema. O histórico de movimentações (`reports:read`) é visível a todos:
 * a rastreabilidade é para a equipe inteira ver. O código verifica capacidades, nunca papéis:
 * para criar ou ajustar um papel, altere apenas ROLE_PERMISSIONS.
 */
export const PERMISSIONS = [
  "stock:read",
  "stock:write",
  "stock:delete",
  "stock:move",
  /** Pedir mudança de situação do lote (quarentena, bloqueio, liberação). */
  "status:request",
  /** Aprovar ou recusar a liberação de um lote retido. */
  "status:approve",
  "structure:manage",
  "reports:read",
  "users:manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  OWNER: PERMISSIONS,
  ADMIN: PERMISSIONS,
  MANAGER: [
    "stock:read",
    "stock:write",
    "stock:delete",
    "stock:move",
    "status:request",
    "status:approve",
    "reports:read",
  ],
  /** Supervisor do estoque: opera o estoque e aprova liberações. */
  SUPERVISOR: [
    "stock:read",
    "stock:write",
    "stock:delete",
    "stock:move",
    "status:request",
    "status:approve",
    "reports:read",
  ],
  EMPLOYEE: ["stock:read", "stock:move", "status:request", "reports:read"],
};

export const ROLE_LABELS: Record<UserRole, string> = {
  OWNER: "CEO",
  ADMIN: "Administrador",
  MANAGER: "Gerente",
  SUPERVISOR: "Supervisor do estoque",
  EMPLOYEE: "Funcionário",
};

export function can(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
