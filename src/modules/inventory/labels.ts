import type { StockItemStatus } from "@/db/schema";

export const STOCK_STATUS_LABELS: Record<StockItemStatus, string> = {
  AVAILABLE: "Disponível",
  QUARANTINE: "Em quarentena",
  BLOCKED: "Bloqueado",
};

/** Explicação de cada situação, para quem cadastra saber o que escolher. */
export const STOCK_STATUS_DESCRIPTIONS: Record<StockItemStatus, string> = {
  AVAILABLE: "Pode ser separado e entregue normalmente.",
  QUARANTINE:
    "Chegou mas ainda não foi liberado: aguardando conferência, laudo do fornecedor ou inspeção. Está na prateleira, mas não deveria sair.",
  BLOCKED:
    "Não pode sair: suspeita de avaria, recall do fabricante, lote sob investigação ou aguardando descarte.",
};

/** Ordem de exibição nos formulários (sem importar o schema do banco no cliente). */
export const STOCK_STATUS_OPTIONS = Object.keys(STOCK_STATUS_LABELS) as StockItemStatus[];
