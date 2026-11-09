import type { OrderStatus } from "@/db/schema";
import { cn } from "@/lib/cn";
import { ORDER_STATUS_LABELS } from "@/modules/orders/labels";

const CLASSES: Record<OrderStatus, string> = {
  // Aberto pede atenção: tem gente esperando por ele.
  OPEN: "bg-signal-soft text-attention-ink",
  DONE: "bg-stock-soft text-stock",
  CANCELED: "bg-floor-deep text-ink-soft",
};

export function OrderStatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold",
        CLASSES[status],
        className,
      )}
    >
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}

/** Barra do quanto já saiu do que foi pedido. */
export function BarraDeSeparacao({ separadas, pedidas }: { separadas: number; pedidas: number }) {
  const parte = pedidas > 0 ? Math.min(1, separadas / pedidas) : 0;
  return (
    <div
      className="h-2 overflow-hidden rounded-full bg-floor-deep"
      role="img"
      aria-label={`${separadas} de ${pedidas} unidades separadas`}
    >
      <div
        className={cn("h-full rounded-full", parte >= 1 ? "bg-stock" : "bg-signal")}
        style={{ width: `${Math.round(parte * 100)}%` }}
      />
    </div>
  );
}
