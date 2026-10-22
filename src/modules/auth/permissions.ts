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
  /**
   * Acrescentar um corredor ao galpão pela tela do mapa.
   *
   * Separada de `structure:manage` de propósito, e a separação é o pedido: a
   * empresa monta uma estante nova e quem está no galpão precisa cadastrá-la
   * hoje, sem abrir chamado. Mas acrescentar não é mexer — daqui não sai
   * remoção nenhuma, porque posição removida pode ter medicamento guardado e
   * seu código já está impresso em etiqueta. Quem retira é a T.I., no banco.
   *
   * Por isso o gerente ganha esta, e não `structure:manage`.
   */
  "structure:extend",
  "reports:read",
  /**
   * Baixar o relatório da operação em PDF. Nasce só do dono: é papel que sai
   * do sistema e circula fora dele — em reunião, no contador, no banco —, e
   * quem opera o galpão não precisa disso para trabalhar.
   */
  "reports:export",
  "users:manage",
  /**
   * Corrigir o nome do cadastro de uma conta. Fora da hierarquia de propósito:
   * quem a tem corrige o nome de qualquer um, inclusive o do dono e o próprio.
   * Corrigir um nome não entrega poder nenhum — e sem essa exceção o nome do
   * dono seria o único do sistema impossível de arrumar.
   */
  "users:rename",
  /**
   * Remover um corredor do galpão. Só da T.I., e nem o dono tem.
   *
   * É a contrapartida de `structure:extend`: o galpão cresce pela mão de quem
   * opera, e encolhe só pela mão de quem cuida do sistema. E encolhe pouco —
   * o banco só deixa apagar posição que nunca guardou nada, porque o código
   * dela já está em etiqueta e em movimentação antiga.
   */
  "structure:remove",
  /**
   * Cancelar o apelido que alguém escolheu para si e devolver o nome do
   * cadastro. Só da T.I., e nem o dono tem.
   *
   * O apelido é escolha da pessoa, e continua sendo — isto não é editar o
   * apelido dos outros, é retirar o que não é nome nem sobrenome. Quem é
   * dono da empresa manda no estoque; quem cuida do sistema é que zela pelo
   * que fica escrito nele.
   */
  "users:moderate-name",
  /** Abrir o livro-razão: toda alteração de conta e de acesso, de todo mundo. */
  "audit:read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && (PERMISSIONS as readonly string[]).includes(value);
}

/**
 * Só do dono. O relatório é papel da empresa: sai do sistema e circula fora
 * dele, em reunião, no contador, no banco. Quem administra o sistema não
 * precisa disso para administrar o sistema.
 */
const DO_DONO: readonly Permission[] = ["reports:export"];

/**
 * Só da T.I. A Gestão da T.I. é a tela de quem cuida do sistema, e nem o dono
 * entra: é dele que o registro também guarda os passos, e quem é vigiado não
 * guarda a chave do próprio registro.
 *
 * Remover corredor mora aqui pelo mesmo motivo de fundo: desfazer estrutura é
 * trabalho de quem cuida do sistema, não de quem o usa — por mais alto que
 * esteja na empresa.
 */
const DA_TI: readonly Permission[] = ["audit:read", "structure:remove", "users:moderate-name"];

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  /** O dono tem tudo, menos a tela da T.I. — e tem o relatório, que é só dele. */
  OWNER: PERMISSIONS.filter((p) => !DA_TI.includes(p)),
  /** Gugu / TI: administra o sistema inteiro, menos o papel que é da empresa. */
  TI_ADMIN: PERMISSIONS.filter((p) => !DO_DONO.includes(p)),
  /** Administrador: opera tudo e gerencia acessos, e só isso. */
  ADMIN: PERMISSIONS.filter(
    (p) => !DO_DONO.includes(p) && !DA_TI.includes(p) && p !== "users:rename",
  ),
  /**
   * Gerente: opera o estoque, aprova liberações e acrescenta corredor quando a
   * empresa monta estante nova. É o que o separa do supervisor — até aqui os
   * dois papéis tinham a mesma lista.
   */
  MANAGER: [
    "stock:read",
    "stock:write",
    "stock:delete",
    "stock:move",
    "status:request",
    "status:approve",
    "structure:extend",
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
  TI_ADMIN: "Gugu / TI",
  ADMIN: "Administrador",
  MANAGER: "Gerente",
  SUPERVISOR: "Supervisor do estoque",
  EMPLOYEE: "Funcionário",
};

/**
 * Forma curta, para quando o perfil aparece logo abaixo ou ao lado do nome da
 * pessoa. "Gugu" com "Gugu / TI" embaixo repete o nome sem informar nada; ali
 * basta "TI". O rótulo cheio continua valendo onde o assunto é o perfil em si —
 * a escolha de perfil, a auditoria, os avisos de hierarquia.
 */
export const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  OWNER: "CEO",
  TI_ADMIN: "TI",
  ADMIN: "Administrador",
  MANAGER: "Gerente",
  SUPERVISOR: "Supervisor do estoque",
  EMPLOYEE: "Funcionário",
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  OWNER: "Dono do sistema. Só ele pode mexer no acesso da TI.",
  TI_ADMIN:
    "Administra o sistema inteiro e cuida dos acessos da equipe: concede, ajusta e retira permissões conforme a empresa pedir.",
  ADMIN: "Administra o sistema, mas não mexe nos acessos de ninguém.",
  MANAGER:
    "Opera o estoque, decide os pedidos de liberação e acrescenta corredor quando o galpão cresce.",
  SUPERVISOR: "Opera o estoque e decide os pedidos de liberação.",
  EMPLOYEE: "Consulta o estoque, movimenta e pede liberação de lote retido.",
};

/**
 * Altura do papel na hierarquia, e a ordem em que as pessoas são listadas.
 *
 * Uma regra só governa tudo: ninguém mexe no acesso de quem está no mesmo
 * degrau ou acima. Ela impede alguém de se promover, de rebaixar um colega de
 * mesmo nível — e, com a TI no topo, é ela que garante que o CEO não tire
 * acesso nenhum da TI. Não existe exceção escrita em lugar nenhum: a TI fica
 * fora do alcance dele porque está acima, e é só isso.
 *
 * Como ninguém atribui um papel que não seja abaixo do seu, também segue daí
 * que nem o CEO nem a própria TI criam uma TI nova pela tela — isso é trabalho
 * de banco, com `npm run user:create`.
 */
export const ROLE_RANK: Record<UserRole, number> = {
  TI_ADMIN: 110,
  OWNER: 100,
  ADMIN: 80,
  MANAGER: 60,
  SUPERVISOR: 40,
  EMPLOYEE: 20,
};

/** Ordem de exibição: do mais alto ao mais baixo. */
export const ROLES_BY_RANK: UserRole[] = (Object.keys(ROLE_RANK) as UserRole[]).sort(
  (a, b) => ROLE_RANK[b] - ROLE_RANK[a],
);


/** Ajuste individual gravado por cima do papel (concede ou retira uma capacidade). */
export interface PermissionOverride {
  permission: Permission;
  granted: boolean;
}

/**
 * Quem o sistema considera na hora de autorizar: o papel dá a base e os ajustes
 * individuais escrevem por cima. Sempre use `permissions`, nunca o papel puro.
 */
export interface AccessHolder {
  role: UserRole;
  permissions: readonly Permission[];
}

/** O que o papel dá por padrão, sem ajuste individual nenhum. */
export function roleCan(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * Capacidades que a pessoa realmente tem: base do papel, mais as concedidas,
 * menos as retiradas. A ordem da lista acompanha PERMISSIONS, para o resultado
 * ser estável e fácil de comparar.
 */
/**
 * Capacidades que vêm do papel e só dele — ajuste individual não as concede
 * nem as retira.
 *
 * O livro-razão é a prova de quem mexeu no quê: se fosse concedível, quem
 * gerencia acessos poderia se dar a leitura do próprio registro, ou tirá-la
 * de quem deveria conferir. O relatório em papel é da empresa, não da
 * operação, e nasce com o dono.
 *
 * A regra vale na leitura, aqui, e não só na hora de gravar. Protegendo só a
 * gravação, um ajuste antigo — de antes de a capacidade virar do papel —
 * continuaria valendo calado e contradizendo a regra de hoje.
 */
export const ROLE_ONLY_PERMISSIONS: readonly Permission[] = [
  "audit:read",
  "reports:export",
  "structure:remove",
  "users:moderate-name",
];

export function effectivePermissions(
  role: UserRole,
  overrides: readonly PermissionOverride[] = [],
): Permission[] {
  const effective = new Set<Permission>(ROLE_PERMISSIONS[role]);
  for (const { permission, granted } of overrides) {
    if (!isPermission(permission)) continue;
    if (ROLE_ONLY_PERMISSIONS.includes(permission)) continue;
    if (granted) effective.add(permission);
    else effective.delete(permission);
  }
  return PERMISSIONS.filter((permission) => effective.has(permission));
}

/** A pergunta que o sistema faz antes de deixar alguém entrar ou agir. */
export function can(user: AccessHolder, permission: Permission): boolean {
  return user.permissions.includes(permission);
}

/**
 * Ajustes que sobraram depois de comparar o que a pessoa deve ter com o que o
 * papel já dá: o que o papel entrega não vira ajuste, para a tabela não encher
 * de linha redundante quando o papel muda.
 */
export function overridesFor(
  role: UserRole,
  desired: readonly Permission[],
): PermissionOverride[] {
  return PERMISSIONS.filter((permission) => desired.includes(permission) !== roleCan(role, permission))
    .map((permission) => ({ permission, granted: desired.includes(permission) }));
}
