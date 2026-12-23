import type { StockItemStatus } from "@/db/schema";
import { cn } from "@/lib/cn";
import { formatIsoDate } from "@/lib/format";
import { describeDaysUntilExpiry, type ExpiryState } from "@/modules/inventory/expiry";
import { STOCK_STATUS_DESCRIPTIONS, STOCK_STATUS_LABELS } from "@/modules/inventory/labels";
import { EXPIRY_STYLE } from "./expiry-style";

const STATUS_CLASSES: Record<StockItemStatus, string> = {
  AVAILABLE: "bg-stock-soft text-stock",
  QUARANTINE: "bg-signal-soft text-attention-ink",
  BLOCKED: "bg-danger-soft text-danger",
};

/**
 * A situação que a pessoa lê na tela. Lote vencido continua com o campo
 * "disponível" no banco, mas não pode sair: a tela diz isso e aponta o que fazer.
 */
export function SituacaoDoLote({
  status,
  expiry,
}: {
  status: StockItemStatus;
  expiry: ExpiryState;
}) {
  if (status === "AVAILABLE" && expiry === "EXPIRED") {
    return (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex h-6 items-center whitespace-nowrap rounded-full bg-danger-soft px-2.5 text-xs font-semibold text-danger">
          Vencido · não pode sair
        </span>
        <span className="text-xs text-danger">
          Não vai para cliente. Defina o destino em Situação (ex.: aguardando descarte).
        </span>
      </span>
    );
  }
  return <StockStatusBadge status={status} />;
}

export function StockStatusBadge({ status }: { status: StockItemStatus }) {
  return (
    <span
      title={STOCK_STATUS_DESCRIPTIONS[status]}
      className={cn(
        "inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold",
        STATUS_CLASSES[status],
      )}
    >
      {STOCK_STATUS_LABELS[status]}
    </span>
  );
}

/** Selo do nível de validade (Atenção, Alerta, Crítico, Vencido). */
export function ExpiryBadge({ state, className }: { state: ExpiryState; className?: string }) {
  if (state === "OK") return null;
  const style = EXPIRY_STYLE[state];
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center whitespace-nowrap rounded-full px-2 text-xs font-semibold",
        style.fill,
        style.onFill,
        className,
      )}
    >
      {style.label}
    </span>
  );
}

/**
 * Data de validade com o nível de atenção e quantos dias faltam.
 * `inline` põe tudo em uma linha (tabelas largas); o padrão empilha data e selo.
 */
export function ExpiryText({
  date,
  state,
  inline = false,
}: {
  date: string;
  state: ExpiryState;
  inline?: boolean;
}) {
  if (state === "OK") {
    return <span className="tabular whitespace-nowrap">{formatIsoDate(date)}</span>;
  }
  if (inline) {
    return (
      <span className="tabular flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={cn("whitespace-nowrap font-semibold", EXPIRY_STYLE[state].ink)}>
          {formatIsoDate(date)}
        </span>
        <ExpiryBadge state={state} />
        <span className="whitespace-nowrap text-xs text-ink-soft">{describeDaysUntilExpiry(date)}</span>
      </span>
    );
  }
  return (
    <span className="tabular block">
      <span className={cn("block whitespace-nowrap font-semibold", EXPIRY_STYLE[state].ink)}>
        {formatIsoDate(date)}
      </span>
      <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink-soft [.text-right_&]:justify-end">
        <ExpiryBadge state={state} />
        {describeDaysUntilExpiry(date)}
      </span>
    </span>
  );
}
