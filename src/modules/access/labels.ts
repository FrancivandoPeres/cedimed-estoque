import { type AccessAuditAction, type UserRole, USER_ROLES } from "@/db/schema";
import { type Permission, ROLE_LABELS } from "@/modules/auth/permissions";

/**
 * As capacidades agrupadas por módulo do sistema, do jeito que a tela mostra.
 * Cada uma diz, em português de gente, o que libera e onde aparece — quem
 * concede acesso precisa entender o que está entregando.
 */
export interface PermissionInfo {
  permission: Permission;
  label: string;
  description: string;
  /** Telas que a capacidade destrava, para quem concede saber o efeito. */
  where: string;
}

export interface PermissionGroup {
  module: string;
  description: string;
  permissions: PermissionInfo[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    module: "Estoque",
    description: "O dia a dia do depósito: consultar, dar entrada, movimentar e apagar registro.",
    permissions: [
      {
        permission: "stock:read",
        label: "Visualizar",
        description: "Ver painel, mapa, medicamentos e pesquisa. É o acesso mínimo ao sistema.",
        where: "Painel, Mapa do estoque, Medicamentos, Pesquisar",
      },
      {
        permission: "stock:write",
        label: "Cadastrar e dar entrada",
        description: "Cadastrar medicamento, registrar entrada de lote e nomear setores da prateleira.",
        where: "Cadastrar medicamento, Mapa do estoque",
      },
      {
        permission: "stock:move",
        label: "Montar e separar pedidos",
        description: "Abrir pedidos e separar as unidades de cada um. Nada sai do estoque sem pedido.",
        where: "Pedidos, Mapa do estoque, Pesquisa, Medicamentos",
      },
      {
        permission: "stock:delete",
        label: "Excluir registro",
        description: "Apagar um registro de estoque inteiro de uma posição. Ação sem volta.",
        where: "Medicamentos, Mapa do estoque",
      },
    ],
  },
  {
    module: "Situação dos lotes",
    description: "Reter um lote (quarentena ou bloqueio) e decidir quando ele volta a poder sair.",
    permissions: [
      {
        permission: "status:request",
        label: "Reter e pedir liberação",
        description: "Pôr um lote em quarentena ou bloqueio e pedir a liberação de um lote retido.",
        where: "Mapa do estoque, Lotes retidos",
      },
      {
        permission: "status:approve",
        label: "Aprovar liberação",
        description: "Decidir os pedidos da fila e liberar um lote retido direto, sem pedir a ninguém.",
        where: "Liberações",
      },
    ],
  },
  {
    module: "Estrutura física",
    description: "Os corredores, andares e posições do depósito.",
    permissions: [
      {
        permission: "structure:extend",
        label: "Acrescentar corredor",
        description:
          "Cadastrar um corredor novo no mapa quando a empresa monta estante nova. Sai sempre igual aos que já existem, sem medida para escolher. Só acrescenta: corredor criado não se remove pela tela, nem por quem o criou — tirar é trabalho de banco, com a T.I.",
        where: "Mapa do estoque",
      },
      {
        permission: "structure:manage",
        label: "Gerenciar estrutura",
        description: "Criar e ajustar corredores, andares e posições do estoque.",
        where: "Mapa do estoque",
      },
    ],
  },
  {
    module: "Relatórios",
    description: "O histórico do que aconteceu no estoque.",
    permissions: [
      {
        permission: "reports:read",
        label: "Ver movimentações",
        description: "Consultar o histórico de entradas, saídas, transferências e mudanças de situação.",
        where: "Movimentações",
      },
    ],
  },
  {
    module: "Acessos",
    description: "Quem entra no sistema e o que cada um pode fazer.",
    permissions: [
      {
        permission: "users:manage",
        label: "Gerenciar acessos",
        description:
          "Abrir a área de usuários, alterar perfis e conceder ou retirar permissões. É a capacidade do Gugu / TI.",
        where: "Usuários",
      },
      {
        permission: "users:rename",
        label: "Corrigir nome de cadastro",
        description:
          "Arrumar o nome de quem responde por uma conta — inclusive o do dono e o próprio. Não entrega poder nenhum, e toda correção fica registrada na Gestão da T.I. com motivo.",
        where: "Usuários",
      },
    ],
  },
];

/*
 * `audit:read` não aparece aqui de propósito. Esta lista é o cardápio do que
 * se concede e se retira na tela de acessos, e o livro-razão não é disso: ele
 * vem com o papel do dono e da T.I. e não sai. Ver ROLE_ONLY_PERMISSIONS, em
 * rules.ts, onde a regra mora e é defendida no servidor.
 *
 * Mas o registro guarda linhas antigas que falam dele, de quando ainda era
 * concedível. Sem um nome aqui, essas linhas voltariam a mostrar o código
 * cru para quem lê. Registro não se reescreve; o que se dá a ele é leitura.
 *
 * `structure:remove` está fora pelo mesmo motivo: remover corredor é da T.I.
 * e não se concede a ninguém. Acrescentar, que é o que a equipe faz no dia a
 * dia, continua no cardápio acima.
 */
const NOMES_FORA_DO_CARDAPIO: Record<string, string> = {
  "audit:read": "Acessos: Ler o registro da T.I.",
  "structure:remove": "Estrutura física: Remover corredor",
  "users:moderate-name": "Acessos: Cancelar apelido",
};

export const AUDIT_ACTION_LABELS: Record<AccessAuditAction, string> = {
  ROLE_CHANGED: "Perfil alterado",
  PERMISSION_GRANTED: "Permissão concedida",
  PERMISSION_REVOKED: "Permissão retirada",
  PERMISSION_RESET: "Ajuste individual removido",
  USER_ACTIVATED: "Acesso reativado",
  USER_DEACTIVATED: "Acesso desativado",
  NAME_CHANGED: "Nome do cadastro corrigido",
  DISPLAY_NAME_CHANGED: "Nome de tratamento trocado",
  NAME_HISTORY_CLEARED: "Tela limpa pela T.I.",
  EMAIL_CHANGED: "E-mail de login trocado",
  PASSWORD_RESET: "Senha definida pela T.I.",
  PASSWORD_CHANGED: "Senha trocada pela própria pessoa",
};

/**
 * O antes/depois da auditoria é gravado cru (`MANAGER`, `permitido`), que é o
 * certo para o registro: não depende de rótulo que possa mudar depois. Na
 * leitura, o papel vira o nome que a equipe usa.
 */
export function describeAuditValue(value: string | null): string {
  if (!value) return "";
  return USER_ROLES.includes(value as UserRole) ? ROLE_LABELS[value as UserRole] : value;
}

const PERMISSION_NAMES = new Map(
  PERMISSION_GROUPS.flatMap((group) =>
    group.permissions.map((info) => [info.permission, `${group.module}: ${info.label}`] as const),
  ),
);

/**
 * Nome da capacidade em português — "Estoque: Cadastrar e dar entrada".
 * O código (`stock:write`) é assunto do banco e da auditoria gravada; quem lê a
 * tela não precisa aprender nomenclatura interna para decidir um acesso.
 */
export function permissionLabel(permission: string | null | undefined): string {
  if (!permission) return "";
  return PERMISSION_NAMES.get(permission as Permission) ?? NOMES_FORA_DO_CARDAPIO[permission] ?? permission;
}

/** Verde para o que libera, vermelho para o que tira. */
export const AUDIT_ACTION_TONES: Record<AccessAuditAction, string> = {
  ROLE_CHANGED: "bg-signal-soft text-attention-ink",
  PERMISSION_GRANTED: "bg-stock-soft text-stock",
  PERMISSION_REVOKED: "bg-danger-soft text-danger",
  PERMISSION_RESET: "bg-floor-deep text-ink-soft",
  USER_ACTIVATED: "bg-stock-soft text-stock",
  USER_DEACTIVATED: "bg-danger-soft text-danger",
  NAME_CHANGED: "bg-signal-soft text-attention-ink",
  DISPLAY_NAME_CHANGED: "bg-floor-deep text-ink-soft",
  NAME_HISTORY_CLEARED: "bg-signal-soft text-attention-ink",
  EMAIL_CHANGED: "bg-signal-soft text-attention-ink",
  PASSWORD_RESET: "bg-danger-soft text-danger",
  PASSWORD_CHANGED: "bg-floor-deep text-ink-soft",
};
