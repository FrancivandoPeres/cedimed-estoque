import type { Permission } from "@/modules/auth/permissions";

export type NavIcon =
  | "panel"
  | "map"
  | "hold"
  | "list"
  | "add"
  | "search"
  | "history"
  | "check"
  | "truck"
  | "users"
  | "ledger"
  | "order";

export interface NavItem {
  label: string;
  href: string;
  icon: NavIcon;
  permission: Permission;
  /** Fase em que a tela será entregue; enquanto definido, o item aparece desabilitado. */
  availableInPhase?: number;
}

/**
 * As telas que ganham lugar na barra de baixo do celular, nesta ordem. São as
 * que o operador abre o dia inteiro no galpão; o resto fica no Menu, a um
 * toque. Mora aqui, e não em barra-inferior.tsx: o layout, que roda no
 * servidor, precisa ler a lista, e valor de arquivo "use client" não chega
 * inteiro ao servidor.
 */
export const HREFS_DA_BARRA = ["/pesquisa", "/mapa", "/lotes-retidos"] as const;

export const NAV_ITEMS: NavItem[] = [
  { label: "Painel", href: "/", icon: "panel", permission: "stock:read" },
  { label: "Mapa do estoque", href: "/mapa", icon: "map", permission: "stock:read" },
  { label: "Pedidos", href: "/pedidos", icon: "order", permission: "stock:read" },
  { label: "Lotes retidos", href: "/lotes-retidos", icon: "hold", permission: "stock:read" },
  { label: "Medicamentos", href: "/medicamentos", icon: "list", permission: "stock:read" },
  { label: "Cadastrar medicamento", href: "/medicamentos/novo", icon: "add", permission: "stock:write" },
  { label: "Pesquisar", href: "/pesquisa", icon: "search", permission: "stock:read" },
  { label: "Liberações", href: "/liberacoes", icon: "check", permission: "status:approve" },
  { label: "Fornecedores", href: "/fornecedores", icon: "truck", permission: "stock:read" },
  { label: "Movimentações", href: "/movimentacoes", icon: "history", permission: "reports:read" },
  { label: "Usuários e acessos", href: "/usuarios", icon: "users", permission: "users:manage" },
  { label: "Gestão da T.I.", href: "/usuarios/auditoria", icon: "ledger", permission: "audit:read" },
];
