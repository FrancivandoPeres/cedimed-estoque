import type { AccessAuditAction, UserRole } from "@/db/schema";
import {
  type AccessHolder,
  can,
  isPermission,
  type Permission,
  PERMISSIONS,
  ROLE_LABELS,
  ROLE_ONLY_PERMISSIONS,
  ROLE_RANK,
  roleCan,
  ROLES_BY_RANK,
} from "@/modules/auth/permissions";

/**
 * As regras de quem pode mexer no acesso de quem. São funções puras de
 * propósito: a tela, a ação do servidor e os testes olham exatamente para as
 * mesmas regras, e nenhuma decisão de segurança mora dentro de um componente.
 *
 * Os quatro freios que sustentam tudo:
 *
 * 1. Ninguém mexe no próprio acesso — nem para se promover, nem para se travar
 *    de fora por engano.
 * 2. Só se mexe em quem está abaixo na hierarquia (ROLE_RANK), nunca em quem
 *    está no mesmo degrau ou acima. Com a TI no topo, é esta regra — e não uma
 *    exceção escrita à parte — que impede o CEO de tirar acesso da TI.
 * 3. Só se concede ou retira uma capacidade que a própria pessoa tem. Ninguém
 *    cria poder que não possui.
 * 4. O sistema nunca fica sem alguém ativo capaz de gerenciar acessos.
 */

export const ACCESS_ERROR_CODES = [
  "NOT_A_MANAGER",
  "SELF_MANAGEMENT",
  "OUTRANKED",
  "ROLE_TOO_HIGH",
  "UNKNOWN_ROLE",
  "PERMISSION_CEILING",
  "LAST_MANAGER",
  "REASON_REQUIRED",
  "CONFIRMATION_REQUIRED",
  "NOTHING_TO_CHANGE",
] as const;
export type AccessErrorCode = (typeof ACCESS_ERROR_CODES)[number];

export class AccessRuleError extends Error {
  constructor(
    readonly code: AccessErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AccessRuleError";
  }
}

/** Quem faz a alteração. */
export interface Actor extends AccessHolder {
  id: string;
}

/** Quem sofre a alteração, como está hoje. */
export interface TargetUser extends AccessHolder {
  id: string;
  name: string;
  email: string;
  active: boolean;
}

export interface AccessChangeInput {
  role: UserRole;
  /** Conjunto final desejado: o que a pessoa deve poder depois da alteração. */
  permissions: readonly Permission[];
  active: boolean;
  reason: string;
  /** E-mail do alvo, digitado por extenso, quando a alteração é crítica. */
  confirmation?: string;
}

export const REASON_MIN = 5;
export const REASON_MAX = 500;

/**
 * Capacidades que mudam o patamar de quem as recebe. Conceder uma delas é
 * alteração crítica e passa pela confirmação por extenso.
 */
export const ELEVATED_PERMISSIONS: readonly Permission[] = [
  "users:manage",
  "structure:manage",
  /*
   * Acrescentar corredor entra aqui não por patamar, mas por não ter volta: o
   * que ela cria não se remove por tela nenhuma. Conceder a alguém fora do
   * papel dela é decisão que merece o e-mail digitado por extenso.
   */
  "structure:extend",
  "stock:delete",
  "status:approve",
];

/*
 * ROLE_ONLY_PERMISSIONS mora em modules/auth/permissions.ts, junto do
 * `effectivePermissions` que a faz valer na leitura. Aqui ela só é reexportada
 * porque é nesta tela que a regra aparece: a matriz não oferece essas
 * capacidades, e o pedido que tentasse mexer nelas é normalizado antes de
 * gravar. Para mudar quem as tem, muda-se o papel da pessoa — e isso fica
 * registrado na Gestão da T.I.
 */
export { ROLE_ONLY_PERMISSIONS };

/**
 * Devolve o pedido com as capacidades de papel forçadas ao que o papel diz,
 * ignorando o que veio no formulário.
 *
 * A tela não as oferece, mas tela não é defesa: um pedido forjado tentaria
 * conceder assim mesmo. É aqui que isso morre.
 */
export function applyRoleOnlyPermissions(
  role: UserRole,
  permissions: readonly Permission[],
): Permission[] {
  const resto = permissions.filter((p) => !ROLE_ONLY_PERMISSIONS.includes(p));
  const doPapel = ROLE_ONLY_PERMISSIONS.filter((p) => roleCan(role, p));
  return [...resto, ...doPapel];
}

// ─── Quem pode mexer em quem ───────────────────────────────────────────────

export function outranks(actor: AccessHolder, role: UserRole): boolean {
  return ROLE_RANK[actor.role] > ROLE_RANK[role];
}

export function canManageUser(actor: Actor, target: Pick<TargetUser, "id" | "role">): boolean {
  if (!can(actor, "users:manage")) return false;
  if (actor.id === target.id) return false;
  return outranks(actor, target.role);
}

export function assertCanManageUser(
  actor: Actor,
  target: Pick<TargetUser, "id" | "role" | "name">,
): void {
  if (!can(actor, "users:manage")) {
    throw new AccessRuleError("NOT_A_MANAGER", "Seu acesso não inclui a gestão de acessos.");
  }
  if (actor.id === target.id) {
    throw new AccessRuleError(
      "SELF_MANAGEMENT",
      "Ninguém altera o próprio acesso. Peça a quem está acima de você na hierarquia.",
    );
  }
  if (!outranks(actor, target.role)) {
    throw new AccessRuleError(
      "OUTRANKED",
      `${target.name} é ${ROLE_LABELS[target.role]} e está no seu nível ou acima. Só quem está acima pode alterar esse acesso.`,
    );
  }
}

/** Papéis que esta pessoa pode atribuir: só os abaixo do dela. */
export function assignableRoles(actor: AccessHolder): UserRole[] {
  return ROLES_BY_RANK.filter((role) => outranks(actor, role));
}

/** Capacidades que esta pessoa pode conceder ou retirar: só as que ela tem. */
export function grantablePermissions(actor: AccessHolder): Permission[] {
  return PERMISSIONS.filter(
    (permission) => can(actor, permission) && !ROLE_ONLY_PERMISSIONS.includes(permission),
  );
}

// ─── O que a alteração faz, item por item ──────────────────────────────────

export interface PlannedChange {
  action: AccessAuditAction;
  permission: Permission | null;
  previousValue: string | null;
  newValue: string | null;
  /** Exige confirmação por extenso antes de valer. */
  critical: boolean;
  /** Frase pronta para a tela de confirmação e para a auditoria. */
  summary: string;
}

/**
 * Compara o estado atual com o desejado e devolve exatamente o que muda.
 * Nada aqui grava: quem grava é `applyAccessChange`, depois de `assertChangeAllowed`.
 */
export function planAccessChange(target: TargetUser, input: AccessChangeInput): PlannedChange[] {
  const changes: PlannedChange[] = [];

  if (input.role !== target.role) {
    changes.push({
      action: "ROLE_CHANGED",
      permission: null,
      previousValue: target.role,
      newValue: input.role,
      critical: true,
      summary: `Perfil de ${ROLE_LABELS[target.role]} para ${ROLE_LABELS[input.role]}`,
    });
  }

  if (input.active !== target.active) {
    changes.push({
      action: input.active ? "USER_ACTIVATED" : "USER_DEACTIVATED",
      permission: null,
      previousValue: target.active ? "ativo" : "inativo",
      newValue: input.active ? "ativo" : "inativo",
      // Desativar tira o acesso na hora; reativar é devolver o que já existia.
      critical: !input.active,
      summary: input.active ? "Reativar o acesso" : "Desativar o acesso",
    });
  }

  /**
   * As permissões são comparadas contra o papel NOVO: mudar de perfil já move a
   * base, e só vira ajuste individual o que destoa dela depois da mudança.
   */
  for (const permission of PERMISSIONS) {
    const before = target.permissions.includes(permission);
    const after = input.permissions.includes(permission);
    if (before === after) continue;

    changes.push({
      action: after ? "PERMISSION_GRANTED" : "PERMISSION_REVOKED",
      permission,
      previousValue: before ? "permitido" : "bloqueado",
      newValue: after ? "permitido" : "bloqueado",
      critical:
        permission === "users:manage" || (after && ELEVATED_PERMISSIONS.includes(permission)),
      summary: `${after ? "Conceder" : "Retirar"} ${permission}`,
    });
  }

  return changes;
}

export function hasCriticalChange(changes: readonly PlannedChange[]): boolean {
  return changes.some((change) => change.critical);
}

// ─── A porteira: nada é gravado sem passar por aqui ────────────────────────

export interface ChangeContext {
  /**
   * Quantos OUTROS usuários ativos (fora o alvo) podem gerenciar acessos.
   * Zero significa que tirar esse acesso do alvo tranca o sistema.
   */
  otherActiveManagers: number;
}

export function assertChangeAllowed(
  actor: Actor,
  target: TargetUser,
  input: AccessChangeInput,
  context: ChangeContext,
): PlannedChange[] {
  assertCanManageUser(actor, target);

  if (!ROLE_RANK[input.role]) {
    throw new AccessRuleError("UNKNOWN_ROLE", "Perfil inexistente.");
  }
  if (!outranks(actor, input.role)) {
    throw new AccessRuleError(
      "ROLE_TOO_HIGH",
      `Você não pode atribuir o perfil ${ROLE_LABELS[input.role]}: ele está no seu nível ou acima.`,
    );
  }
  for (const permission of input.permissions) {
    if (!isPermission(permission)) {
      throw new AccessRuleError("PERMISSION_CEILING", `Capacidade desconhecida: ${permission}.`);
    }
  }

  const changes = planAccessChange(target, input);
  if (changes.length === 0) {
    throw new AccessRuleError("NOTHING_TO_CHANGE", "Nada mudou nesse acesso.");
  }

  // Teto: só se mexe no que a própria pessoa tem. Vale para conceder e retirar.
  for (const change of changes) {
    if (change.permission && !can(actor, change.permission)) {
      throw new AccessRuleError(
        "PERMISSION_CEILING",
        `Você não pode mexer em ${change.permission}, porque o seu acesso não inclui essa capacidade.`,
      );
    }
  }

  // Trava contra o sistema ficar sem ninguém para gerenciar acessos.
  const targetKeepsManaging = input.active && input.permissions.includes("users:manage");
  const targetManagedBefore = target.active && target.permissions.includes("users:manage");
  if (targetManagedBefore && !targetKeepsManaging && context.otherActiveManagers === 0) {
    throw new AccessRuleError(
      "LAST_MANAGER",
      `${target.name} é a única pessoa ativa que pode gerenciar acessos. Dê esse acesso a outra pessoa antes de tirar dele.`,
    );
  }

  const reason = input.reason.trim();
  if (reason.length < REASON_MIN || reason.length > REASON_MAX) {
    throw new AccessRuleError(
      "REASON_REQUIRED",
      `Escreva o motivo da alteração (de ${REASON_MIN} a ${REASON_MAX} caracteres). Ele fica registrado.`,
    );
  }

  /**
   * Confirmação de alteração crítica: o e-mail do alvo, digitado por extenso.
   * A conferência é aqui, no servidor — a tela pedir não protege nada sozinha.
   */
  if (hasCriticalChange(changes)) {
    const typed = input.confirmation?.trim().toLowerCase() ?? "";
    if (typed !== target.email.trim().toLowerCase()) {
      throw new AccessRuleError(
        "CONFIRMATION_REQUIRED",
        `Esta alteração é crítica. Digite o e-mail ${target.email} para confirmar.`,
      );
    }
  }

  return changes;
}
