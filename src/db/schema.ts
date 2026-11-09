import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date()),
};

// ─── Usuários ──────────────────────────────────────────────────────────────

/** `TI_ADMIN` é o "Gugu / TI": administra o sistema e cuida dos acessos da equipe. */
export const USER_ROLES = [
  "OWNER",
  "TI_ADMIN",
  "ADMIN",
  "MANAGER",
  "SUPERVISOR",
  "EMPLOYEE",
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const users = pgTable("users", {
  id: id(),
  /** Nome da conta — quem responde pelo acesso. Só a T.I. altera. */
  name: text("name").notNull(),
  /**
   * Como a pessoa pede para ser chamada; nulo em quem nunca escolheu, e aí
   * vale o `name`. Separado para a troca de apelido não apagar o nome de quem
   * assinou cada movimentação. Ver modules/auth/display-name.ts.
   */
  displayName: text("display_name"),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: USER_ROLES }).notNull(),
  active: boolean("active").notNull().default(true),
  /** Carimbado a cada login bem-sucedido; nulo em quem nunca entrou. */
  lastLoginAt: timestamp("last_login_at", { withTimezone: true, mode: "date" }),
  /**
   * Sessão emitida antes deste instante não vale mais.
   *
   * A sessão é um cartão assinado que o navegador guarda por dez horas, e o
   * servidor não tem lista de quem está dentro para riscar um nome. Então a
   * conta carrega a data de corte: quando a T.I. troca a senha de alguém, o
   * corte avança, e todo cartão emitido antes dele deixa de ser aceito na
   * requisição seguinte.
   *
   * Sem isto, trocar a senha de quem saiu da empresa não tiraria o acesso
   * dela — a aba aberta continuaria trabalhando até o cartão vencer sozinho.
   */
  sessionsValidFrom: timestamp("sessions_valid_from", { withTimezone: true, mode: "date" }),
  ...timestamps,
});

/**
 * Ajuste de acesso de uma pessoa específica, por cima do que o papel já dá.
 * `granted: true` concede uma capacidade que o papel não tem; `false` retira
 * uma que ele tem. Sem linha aqui, vale o papel — é o caso da maioria.
 */
export const userPermissions = pgTable(
  "user_permissions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Capacidade de `PERMISSIONS` (ex.: "reports:read"). */
    permission: text("permission").notNull(),
    granted: boolean("granted").notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("user_permissions_user_permission_uq").on(t.userId, t.permission),
    index("user_permissions_user_idx").on(t.userId),
  ],
);

// ─── Auditoria de acesso (livro-razão, somente inserção) ───────────────────

export const ACCESS_AUDIT_ACTIONS = [
  "ROLE_CHANGED",
  "PERMISSION_GRANTED",
  "PERMISSION_REVOKED",
  /** Ajuste individual apagado: a pessoa volta a seguir o papel. */
  "PERMISSION_RESET",
  "USER_ACTIVATED",
  "USER_DEACTIVATED",
  /** Nome do cadastro corrigido — quem responde pela conta mudou de nome. */
  "NAME_CHANGED",
  /** A própria pessoa trocou o nome pelo qual quer ser chamada. */
  "DISPLAY_NAME_CHANGED",
  /**
   * A T.I. limpou a tela do Histórico dos Nomes.
   *
   * Não apaga nada: é uma marca de onde a tela passa a começar. As trocas
   * anteriores continuam gravadas e voltam a aparecer em "ver tudo". A marca
   * entra no próprio livro-razão porque limpar a vista também é um ato, e ato
   * de quem guarda o registro é o que mais precisa ficar registrado.
   */
  "NAME_HISTORY_CLEARED",
  /** A T.I. trocou o e-mail de login de alguém. */
  "EMAIL_CHANGED",
  /**
   * A T.I. definiu uma senha nova para alguém que perdeu a sua.
   *
   * O registro guarda que houve troca, quem fez e por quê — nunca a senha,
   * nem a antiga nem a nova. Livro-razão que guardasse senha seria uma
   * segunda cópia do que o `password_hash` existe para não ter.
   */
  "PASSWORD_RESET",
  /**
   * A própria pessoa trocou a senha, em Meu perfil. Separado do
   * PASSWORD_RESET porque a pergunta de quem lê o registro é outra: ali, por
   * que a T.I. mexeu; aqui, só que a pessoa trocou. Também sem senha nenhuma.
   */
  "PASSWORD_CHANGED",
] as const;
export type AccessAuditAction = (typeof ACCESS_AUDIT_ACTIONS)[number];

/**
 * Quem mexeu no acesso de quem, quando e por quê. Nunca é alterado nem
 * apagado: é a prova de que a mudança foi pedida e por quem foi feita.
 */
export const accessAuditLog = pgTable(
  "access_audit_log",
  {
    id: id(),
    actorId: text("actor_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    targetUserId: text("target_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    action: text("action", { enum: ACCESS_AUDIT_ACTIONS }).notNull(),
    /** Capacidade afetada, quando a ação é sobre uma permissão. */
    permission: text("permission"),
    /** Valor antes e depois, em texto, para o registro se explicar sozinho. */
    previousValue: text("previous_value"),
    newValue: text("new_value"),
    /** Justificativa escrita por quem alterou (obrigatória). */
    reason: text("reason").notNull(),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("access_audit_target_idx").on(t.targetUserId, t.createdAt),
    index("access_audit_created_idx").on(t.createdAt),
    index("access_audit_actor_idx").on(t.actorId),
  ],
);

// ─── Estrutura física: ESTOQUE → CORREDOR → ANDAR → POSIÇÃO ────────────────

export const WAREHOUSE_TYPES = ["GENERAL", "REFRIGERATED", "CONTROLLED"] as const;
export type WarehouseType = (typeof WAREHOUSE_TYPES)[number];

export const warehouses = pgTable("warehouses", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  type: text("type", { enum: WAREHOUSE_TYPES }).notNull().default("GENERAL"),
  codePrefix: text("code_prefix"),
  active: boolean("active").notNull().default(true),
  ...timestamps,
});

export const corridors = pgTable(
  "corridors",
  {
    id: id(),
    warehouseId: text("warehouse_id")
      .notNull()
      .references(() => warehouses.id, { onDelete: "restrict" }),
    number: integer("number").notNull(),
    name: text("name"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("corridors_warehouse_number_uq").on(t.warehouseId, t.number),
    check("corridors_number_positive", sql`${t.number} > 0`),
  ],
);

export const levels = pgTable(
  "levels",
  {
    id: id(),
    corridorId: text("corridor_id")
      .notNull()
      .references(() => corridors.id, { onDelete: "restrict" }),
    number: integer("number").notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("levels_corridor_number_uq").on(t.corridorId, t.number),
    check("levels_number_positive", sql`${t.number} > 0`),
  ],
);

export const POSITION_STATUSES = ["ACTIVE", "BLOCKED", "INACTIVE"] as const;
export type PositionStatus = (typeof POSITION_STATUSES)[number];

export const positions = pgTable(
  "positions",
  {
    id: id(),
    levelId: text("level_id")
      .notNull()
      .references(() => levels.id, { onDelete: "restrict" }),
    number: integer("number").notNull(),
    /** Gerado pelo sistema (ex.: C3-A2-P07). Nunca digitado pelo usuário. */
    code: text("code").notNull(),
    /** Setor escrito pela equipe do estoque (ex.: "Analgésicos"). Etiqueta da prateleira. */
    sector: text("sector"),
    status: text("status", { enum: POSITION_STATUSES }).notNull().default("ACTIVE"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("positions_level_number_uq").on(t.levelId, t.number),
    uniqueIndex("positions_code_uq").on(t.code),
    check("positions_number_positive", sql`${t.number} > 0`),
  ],
);

// ─── Catálogo: MEDICAMENTO → LOTE ──────────────────────────────────────────

export const medications = pgTable(
  "medications",
  {
    id: id(),
    /** Gerado automaticamente no primeiro cadastro (ex.: MED-05). */
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    /** Chave de comparação (sem acento/caixa/espaços extras) que impede produto duplicado. */
    searchName: text("search_name"),
    /** Estoque mínimo próprio; nulo usa INVENTORY_RULES.defaultMinStock. */
    minStock: integer("min_stock"),
    active: boolean("active").notNull().default(true),
    ...timestamps,
  },
  (t) => [
    index("medications_name_idx").on(t.name),
    index("medications_search_name_idx").on(t.searchName),
  ],
);

/**
 * Fornecedor: de quem a remessa veio. Fica em cadastro próprio, e não como
 * texto no lote, porque são sempre os mesmos distribuidores — digitado a cada
 * entrada, o mesmo fornecedor viraria várias empresas escritas de jeitos
 * diferentes, e o CNPJ perderia o valor de identificar alguém.
 */
export const suppliers = pgTable(
  "suppliers",
  {
    id: id(),
    /** Só os catorze dígitos; a máscara é da tela (ver modules/suppliers/cnpj.ts). */
    cnpj: text("cnpj").notNull().unique(),
    name: text("name").notNull(),
    /** Chave de comparação (sem acento/caixa/espaços extras), como em medications. */
    searchName: text("search_name"),
    active: boolean("active").notNull().default(true),
    ...timestamps,
  },
  (t) => [
    index("suppliers_name_idx").on(t.name),
    index("suppliers_search_name_idx").on(t.searchName),
  ],
);

/**
 * Nota fiscal de entrada. Uma nota traz vários medicamentos, então ela é um
 * registro próprio: o segundo item da mesma remessa encontra a nota que já
 * existe em vez de criar uma repetida. É isso que permite perguntar depois
 * "o que veio na nota 128449?" — e é onde o XML da NF-e vai se pendurar,
 * quando o financeiro entrar.
 *
 * Identidade: número + série dentro do mesmo fornecedor. Duas distribuidoras
 * emitem notas com o mesmo número sem nenhum conflito entre elas.
 */
export const invoices = pgTable(
  "invoices",
  {
    id: id(),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    /** Só dígitos, sem zero à esquerda (ver RegisterStockSchema). */
    number: text("number").notNull(),
    series: text("series").notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("invoices_supplier_number_series_uq").on(t.supplierId, t.number, t.series),
    index("invoices_supplier_idx").on(t.supplierId),
  ],
);

export const batches = pgTable(
  "batches",
  {
    id: id(),
    medicationId: text("medication_id")
      .notNull()
      .references(() => medications.id, { onDelete: "restrict" }),
    batchNumber: text("batch_number").notNull(),
    /** Data ISO (AAAA-MM-DD), sem fuso horário. */
    expiryDate: text("expiry_date").notNull(),
    /**
     * De quem esta remessa veio. Aceita nulo no banco por causa dos lotes
     * cadastrados antes de o fornecedor existir; para entrada nova, o
     * formulário exige (ver RegisterStockSchema).
     */
    supplierId: text("supplier_id").references(() => suppliers.id, { onDelete: "restrict" }),
    /** Em qual nota esta remessa chegou. Nulo nos lotes anteriores à nota fiscal. */
    invoiceId: text("invoice_id").references(() => invoices.id, { onDelete: "restrict" }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("batches_medication_number_uq").on(t.medicationId, t.batchNumber),
    index("batches_expiry_idx").on(t.expiryDate),
    index("batches_supplier_idx").on(t.supplierId),
    index("batches_invoice_idx").on(t.invoiceId),
  ],
);

// ─── Estoque: quanto de qual lote está em qual posição ─────────────────────

export const STOCK_ITEM_STATUSES = ["AVAILABLE", "QUARANTINE", "BLOCKED"] as const;
export type StockItemStatus = (typeof STOCK_ITEM_STATUSES)[number];

export const stockItems = pgTable(
  "stock_items",
  {
    id: id(),
    batchId: text("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "restrict" }),
    positionId: text("position_id")
      .notNull()
      .references(() => positions.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    status: text("status", { enum: STOCK_ITEM_STATUSES }).notNull().default("AVAILABLE"),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("stock_items_batch_position_uq").on(t.batchId, t.positionId),
    index("stock_items_position_idx").on(t.positionId),
    check("stock_items_quantity_non_negative", sql`${t.quantity} >= 0`),
  ],
);

// ─── Pedidos: quem levou o quê (registro, sem valores) ────────────────────

/**
 * Cliente de um pedido: pessoa ou empresa. Cadastro próprio, como o
 * fornecedor, para o mesmo cliente não virar vários escritos de jeitos
 * diferentes — e para "o que o cliente X já levou?" ter resposta.
 *
 * CPF/CNPJ e telefone são opcionais: no balcão, às vezes só há o nome.
 */
export const customers = pgTable(
  "customers",
  {
    id: id(),
    name: text("name").notNull(),
    /** Chave de comparação (sem acento/caixa/espaços extras), como em medications. */
    searchName: text("search_name").notNull(),
    /** Só os dígitos: 11 (CPF) ou 14 (CNPJ). */
    document: text("document"),
    /** Só os dígitos, com DDD. */
    phone: text("phone"),
    ...timestamps,
  },
  (t) => [
    index("customers_search_name_idx").on(t.searchName),
    uniqueIndex("customers_document_uq").on(t.document),
  ],
);

export const ORDER_STATUSES = ["OPEN", "DONE", "CANCELED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Pedido de um cliente: a lista do que ele quer, que a equipe vai separando.
 * Não guarda preço nem pagamento — é o registro físico de o que saiu, de qual
 * lote, para quem. É ele que responde "quem recebeu o lote L8557X?" no dia em
 * que um lote precisar ser recolhido.
 *
 * Nunca é apagado: cancelado continua aqui, com o motivo.
 */
export const orders = pgTable(
  "orders",
  {
    id: id(),
    /** Número para as pessoas (Pedido nº 15): sequencial, nunca reaproveitado. */
    number: integer("number").notNull().unique(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    status: text("status", { enum: ORDER_STATUSES }).notNull().default("OPEN"),
    notes: text("notes"),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    /** Quem concluiu ou cancelou, e quando. */
    closedBy: text("closed_by").references(() => users.id, { onDelete: "restrict" }),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "date" }),
    cancelReason: text("cancel_reason"),
    ...timestamps,
  },
  (t) => [
    index("orders_status_created_idx").on(t.status, t.createdAt),
    index("orders_customer_idx").on(t.customerId),
  ],
);

/** Um medicamento do pedido e quanto o cliente quer dele. */
export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    medicationId: text("medication_id")
      .notNull()
      .references(() => medications.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    ...timestamps,
  },
  (t) => [
    // O mesmo medicamento aparece uma vez só no pedido: a quantidade é uma.
    uniqueIndex("order_items_order_medication_uq").on(t.orderId, t.medicationId),
    check("order_items_quantity_positive", sql`${t.quantity} > 0`),
  ],
);

export const ORDER_EVENT_TYPES = ["CREATED", "ITEM_ADDED", "ITEM_REMOVED", "DONE", "CANCELED"] as const;
export type OrderEventType = (typeof ORDER_EVENT_TYPES)[number];

/**
 * O histórico do pedido: quem abriu, quem pôs e tirou cada item, quem concluiu
 * ou cancelou. As separações não entram aqui — cada uma já é uma movimentação
 * de saída, com o pedido marcado (`stock_movements.order_id`). Somente inserção.
 */
export const orderEvents = pgTable(
  "order_events",
  {
    id: id(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    type: text("type", { enum: ORDER_EVENT_TYPES }).notNull(),
    /** Texto pronto para a tela: "Dipirona 500mg — 30 unidades", o motivo do cancelamento… */
    detail: text("detail"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamps.createdAt,
  },
  (t) => [index("order_events_order_idx").on(t.orderId, t.createdAt)],
);

// ─── Movimentações (livro-razão, somente inserção) ─────────────────────────

export const STOCK_MOVEMENT_TYPES = [
  "ENTRY",
  "EXIT",
  "TRANSFER",
  "ADJUSTMENT",
  /** Mudança de situação do lote (liberação, quarentena, bloqueio). */
  "STATUS",
  /** Pedido cancelado: o que tinha sido separado volta para a posição de onde saiu. */
  "RETURN",
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: id(),
    type: text("type", { enum: STOCK_MOVEMENT_TYPES }).notNull(),
    batchId: text("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "restrict" }),
    fromPositionId: text("from_position_id").references(() => positions.id, {
      onDelete: "restrict",
    }),
    toPositionId: text("to_position_id").references(() => positions.id, {
      onDelete: "restrict",
    }),
    quantity: integer("quantity").notNull(),
    /** Saldo da posição antes e depois da movimentação (nulo em registros antigos). */
    quantityBefore: integer("quantity_before"),
    quantityAfter: integer("quantity_after"),
    reason: text("reason"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    /** Saída feita para um pedido: liga o lote ao cliente que o recebeu. */
    orderId: text("order_id").references(() => orders.id, { onDelete: "restrict" }),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("stock_movements_order_idx").on(t.orderId),
    index("stock_movements_batch_idx").on(t.batchId),
    index("stock_movements_created_idx").on(t.createdAt),
    // Filtros da tela de movimentações.
    index("stock_movements_type_created_idx").on(t.type, t.createdAt),
    index("stock_movements_user_idx").on(t.userId),
    check("stock_movements_quantity_positive", sql`${t.quantity} > 0`),
  ],
);

// ─── Pedidos de liberação (quarentena/bloqueado → disponível) ──────────────

export const RELEASE_REQUEST_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type ReleaseRequestStatus = (typeof RELEASE_REQUEST_STATUSES)[number];

export const releaseRequests = pgTable(
  "release_requests",
  {
    id: id(),
    stockItemId: text("stock_item_id")
      .notNull()
      .references(() => stockItems.id, { onDelete: "cascade" }),
    /** Situação do lote quando a liberação foi pedida. */
    fromStatus: text("from_status", { enum: STOCK_ITEM_STATUSES }).notNull(),
    /** Justificativa de quem pediu (obrigatória). */
    note: text("note").notNull(),
    requestedBy: text("requested_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: text("status", { enum: RELEASE_REQUEST_STATUSES }).notNull().default("PENDING"),
    /** Quem aprovou ou recusou, e o que escreveu. */
    decidedBy: text("decided_by").references(() => users.id, { onDelete: "restrict" }),
    decidedAt: timestamp("decided_at", { withTimezone: true, mode: "date" }),
    decisionNote: text("decision_note"),
    ...timestamps,
  },
  (t) => [
    index("release_requests_status_idx").on(t.status, t.createdAt),
    index("release_requests_item_idx").on(t.stockItemId),
  ],
);

// ─── Tentativas de login (trava contra ataque de força bruta) ──────────────

/**
 * Contador de tentativas erradas por chave (e-mail ou endereço de origem).
 * Fica no banco, e não na memória, porque a Vercel roda várias instâncias:
 * um contador em memória seria zerado a cada nova instância.
 */
export const loginAttempts = pgTable("login_attempts", {
  /** "email:fulano@..." ou "ip:200.0.0.1". */
  key: text("key").primaryKey(),
  failures: integer("failures").notNull().default(0),
  /** Até quando a chave está travada; nulo = liberada. */
  blockedUntil: timestamp("blocked_until", { withTimezone: true, mode: "date" }),
  lastFailureAt: timestamp("last_failure_at", { withTimezone: true, mode: "date" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/**
 * Uma linha por login. O cookie carrega o `id` daqui, e a DAL só aceita o
 * cookie enquanto a linha existir sem `revoked_at` e dentro do prazo.
 *
 * Sem ela, sair só apagava o cookie do navegador: quem tivesse copiado o
 * cookie antes continuava dentro até ele vencer, dez horas depois. Agora sair
 * marca a linha, e o cookie copiado morre junto com o original.
 *
 * É por sessão, e não por conta, de propósito: sair no computador do balcão
 * não derruba o celular da mesma pessoa. Derrubar todas é o
 * `users.sessions_valid_from`, que a troca de senha avança.
 *
 * `last_seen_at` está sem uso. Sustentava a regra de pedir a senha depois de
 * cinco minutos fora da tela, que a empresa decidiu não ter. Ficou na tabela
 * porque tirá-la seria outra migração no banco de produção por uma coluna
 * que não atrapalha; se a regra voltar, ela já está aqui.
 */
export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamps.createdAt,
    /** O mesmo prazo do cookie: passou daqui, não vale nem sem revogação. */
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    /** Sem uso — ver o comentário da tabela. */
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "date" })
      .notNull()
      .$defaultFn(() => new Date()),
    /** Quando a pessoa saiu; nulo enquanto a sessão está aberta. */
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

// ─── Mudanças na estrutura física (somente inserção) ───────────────────────

export const STRUCTURE_EVENT_TYPES = [
  "CORRIDOR_ADDED",
  "CORRIDOR_REMOVED",
  /** Corredor que desceu de número porque um anterior saiu. */
  "CORRIDOR_RENUMBERED",
] as const;
export type StructureEventType = (typeof STRUCTURE_EVENT_TYPES)[number];

/**
 * Quem criou e quem apagou corredor, e quando. Nasce da mesma exigência das
 * movimentações: nada no galpão acontece sem ficar registrado.
 *
 * Não cabia em `stock_movements` — lá `batch_id` é obrigatório e `quantity`
 * tem de ser maior que zero, porque aquela tabela conta a vida de um lote de
 * medicamento. Corredor não tem lote nem quantidade. As duas aparecem juntas
 * na tela de Movimentações, numa linha do tempo só.
 *
 * Repare no que NÃO há aqui: referência a `corridors.id`. Seria o natural, e
 * seria errado — ao remover o corredor, a linha que registra a remoção iria
 * junto, e some justamente o que mais importa guardar. Por isso o número, os
 * andares e as posições ficam gravados soltos, como estavam no momento do
 * fato. O registro sobrevive ao que ele descreve.
 */
export const structureEvents = pgTable(
  "structure_events",
  {
    id: id(),
    type: text("type", { enum: STRUCTURE_EVENT_TYPES }).notNull(),
    warehouseId: text("warehouse_id")
      .notNull()
      .references(() => warehouses.id, { onDelete: "restrict" }),
    /** Número do corredor como ficou. Não é chave estrangeira. */
    corridorNumber: integer("corridor_number").notNull(),
    /** Só na renumeração: o número que o corredor tinha antes. */
    previousNumber: integer("previous_number"),
    levelCount: integer("level_count").notNull(),
    positionCount: integer("position_count").notNull(),
    /** Primeiro e último endereço, para o registro falar sozinho (ex.: C5-A1-P01). */
    firstCode: text("first_code").notNull(),
    lastCode: text("last_code").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("structure_events_created_idx").on(t.createdAt),
    index("structure_events_user_idx").on(t.userId),
    check("structure_events_corridor_positive", sql`${t.corridorNumber} > 0`),
  ],
);

// ─── Avisos para uma pessoa (somente inserção, com leitura marcada) ────────

export const USER_NOTICE_TYPES = [
  "DISPLAY_NAME_RESET",
  /** A T.I. trocou o e-mail com que a pessoa entra. */
  "EMAIL_CHANGED_BY_TI",
  /** A T.I. definiu uma senha nova para a pessoa. */
  "PASSWORD_RESET_BY_TI",
] as const;
export type UserNoticeType = (typeof USER_NOTICE_TYPES)[number];

/**
 * Recado do sistema para uma pessoa, mostrado na próxima vez que ela abrir
 * uma tela.
 *
 * O texto não é guardado aqui, só o tipo e o detalhe. Recado gravado por
 * extenso envelhece: muda a redação, e o que já foi enviado continua com a
 * frase velha. Guardando o tipo, a frase mora na tela e vale para todos.
 */
export const userNotices = pgTable(
  "user_notices",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    type: text("type", { enum: USER_NOTICE_TYPES }).notNull(),
    /** O que o recado precisa citar — por ora, o apelido retirado. */
    detail: text("detail"),
    /** Quando a pessoa deu por lida; nulo enquanto não viu. */
    readAt: timestamp("read_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamps.createdAt,
  },
  (t) => [index("user_notices_pendentes_idx").on(t.userId, t.readAt)],
);
