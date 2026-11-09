import type { StockMovementType, StructureEventType } from "@/db/schema";

export const MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  ENTRY: "Entrada",
  EXIT: "Saída",
  TRANSFER: "Transferência",
  ADJUSTMENT: "Ajuste",
  STATUS: "Situação",
  RETURN: "Devolução",
};

/**
 * Mudanças na estrutura do galpão, que correm na mesma linha do tempo das
 * movimentações de lote. Não são movimentação de medicamento — e é por isso
 * que têm rótulo próprio em vez de se disfarçarem de uma.
 */
export const STRUCTURE_EVENT_LABELS: Record<StructureEventType, string> = {
  CORRIDOR_ADDED: "Corredor criado",
  CORRIDOR_REMOVED: "Corredor removido",
  CORRIDOR_RENUMBERED: "Corredor renumerado",
};

/** O que a tela trata como um tipo só, na ordem em que o filtro oferece. */
export type TimelineType = StockMovementType | StructureEventType;

export const TIMELINE_TYPE_LABELS: Record<TimelineType, string> = {
  ...MOVEMENT_TYPE_LABELS,
  ...STRUCTURE_EVENT_LABELS,
};

/** Ordem de exibição nos filtros (sem importar o schema do banco no cliente). */
export const MOVEMENT_TYPE_OPTIONS = Object.keys(TIMELINE_TYPE_LABELS) as TimelineType[];

export const MOVEMENT_TYPE_CLASSES: Record<TimelineType, string> = {
  ENTRY: "bg-stock-soft text-stock",
  EXIT: "bg-warning-soft text-warning-ink",
  TRANSFER: "bg-floor-deep text-ink-soft",
  ADJUSTMENT: "bg-floor-deep text-ink-soft",
  STATUS: "bg-signal-soft text-attention-ink",
  RETURN: "bg-stock-soft text-stock",
  // A estrutura usa o amarelo da sinalização de piso: fala do galpão, não do lote.
  CORRIDOR_ADDED: "bg-signal-soft text-attention-ink",
  CORRIDOR_REMOVED: "bg-danger-soft text-danger",
  CORRIDOR_RENUMBERED: "bg-floor-deep text-ink-soft",
};
