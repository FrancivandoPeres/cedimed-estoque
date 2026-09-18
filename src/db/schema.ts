import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date()),
};

// ─── Usuários ──────────────────────────────────────────────────────────────

export const USER_ROLES = ["OWNER", "ADMIN", "MANAGER", "SUPERVISOR", "EMPLOYEE"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const users = sqliteTable("users", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: USER_ROLES }).notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  ...timestamps,
});

// ─── Estrutura física: ESTOQUE → CORREDOR → ANDAR → POSIÇÃO ────────────────

export const WAREHOUSE_TYPES = ["GENERAL", "REFRIGERATED", "CONTROLLED"] as const;
export type WarehouseType = (typeof WAREHOUSE_TYPES)[number];

export const warehouses = sqliteTable("warehouses", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  type: text("type", { enum: WAREHOUSE_TYPES }).notNull().default("GENERAL"),
  codePrefix: text("code_prefix"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  ...timestamps,
});

export const corridors = sqliteTable(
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

export const levels = sqliteTable(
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

export const positions = sqliteTable(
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

export const medications = sqliteTable(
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
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    ...timestamps,
  },
  (t) => [
    index("medications_name_idx").on(t.name),
    index("medications_search_name_idx").on(t.searchName),
  ],
);

export const batches = sqliteTable(
  "batches",
  {
    id: id(),
    medicationId: text("medication_id")
      .notNull()
      .references(() => medications.id, { onDelete: "restrict" }),
    batchNumber: text("batch_number").notNull(),
    /** Data ISO (AAAA-MM-DD), sem fuso horário. */
    expiryDate: text("expiry_date").notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("batches_medication_number_uq").on(t.medicationId, t.batchNumber),
    index("batches_expiry_idx").on(t.expiryDate),
  ],
);

// ─── Estoque: quanto de qual lote está em qual posição ─────────────────────

export const STOCK_ITEM_STATUSES = ["AVAILABLE", "QUARANTINE", "BLOCKED"] as const;
export type StockItemStatus = (typeof STOCK_ITEM_STATUSES)[number];

export const stockItems = sqliteTable(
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

// ─── Movimentações (livro-razão, somente inserção) ─────────────────────────

export const STOCK_MOVEMENT_TYPES = [
  "ENTRY",
  "EXIT",
  "TRANSFER",
  "ADJUSTMENT",
  /** Mudança de situação do lote (liberação, quarentena, bloqueio). */
  "STATUS",
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export const stockMovements = sqliteTable(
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
    createdAt: timestamps.createdAt,
  },
  (t) => [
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

export const releaseRequests = sqliteTable(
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
    decidedAt: integer("decided_at", { mode: "timestamp" }),
    decisionNote: text("decision_note"),
    ...timestamps,
  },
  (t) => [
    index("release_requests_status_idx").on(t.status, t.createdAt),
    index("release_requests_item_idx").on(t.stockItemId),
  ],
);
