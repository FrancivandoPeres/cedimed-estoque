import type { OrderEventType, OrderStatus } from "@/db/schema";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  OPEN: "Aberto",
  DONE: "Concluído",
  CANCELED: "Cancelado",
};

export const ORDER_EVENT_LABELS: Record<OrderEventType, string> = {
  CREATED: "Pedido aberto",
  ITEM_ADDED: "Item colocado",
  ITEM_REMOVED: "Item tirado",
  DONE: "Pedido concluído",
  CANCELED: "Pedido cancelado",
};
