import type { StockMovementType } from "@/db/schema";

export const MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  ENTRY: "Entrada",
  EXIT: "Saída",
  TRANSFER: "Transferência",
  ADJUSTMENT: "Ajuste",
  STATUS: "Situação",
};

/** Ordem de exibição nos filtros (sem importar o schema do banco no cliente). */
export const MOVEMENT_TYPE_OPTIONS = Object.keys(MOVEMENT_TYPE_LABELS) as StockMovementType[];

export const MOVEMENT_TYPE_CLASSES: Record<StockMovementType, string> = {
  ENTRY: "bg-stock-soft text-stock",
  EXIT: "bg-warning-soft text-warning-ink",
  TRANSFER: "bg-floor-deep text-ink-soft",
  ADJUSTMENT: "bg-floor-deep text-ink-soft",
  STATUS: "bg-signal-soft text-attention-ink",
};
