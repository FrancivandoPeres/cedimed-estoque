import type { Metadata } from "next";
import Link from "next/link";
import { ALVO_DE_TOQUE } from "@/components/ui/alvo-de-toque";
import { EXPIRY_STYLE } from "@/components/inventory/expiry-style";
import { ExpiryBadge, StockStatusBadge } from "@/components/inventory/stock-badges";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { INVENTORY_RULES } from "@/modules/inventory/inventory-rules";
import { cn } from "@/lib/cn";
import { formatIsoDate, formatNumber, plural } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { listExpiringStock } from "@/modules/inventory/alert-queries";
import {
  describeDaysUntilExpiry,
  EXPIRY_ALERT_STATES,
  type ExpiryAlertState,
  getExpiryState,
} from "@/modules/inventory/expiry";
import { mapUrl } from "@/modules/warehouse/map-url";

export const metadata: Metadata = { title: "Próximos do vencimento" };

const { attentionDays } = INVENTORY_RULES.expiryLevels;

/** Nível na URL em português: o link pode ser lido e mandado para alguém. */
const LEVEL_PARAM: Record<ExpiryAlertState, string> = {
  EXPIRED: "vencido",
  CRITICAL: "critico",
  WARNING: "alerta",
  ATTENTION: "atencao",
};

/** Do mais grave para o menos grave — é a ordem em que a equipe age. */
const LEVELS_BY_URGENCY: ExpiryAlertState[] = [...EXPIRY_ALERT_STATES].reverse();

function parseLevel(value: string | string[] | undefined): ExpiryAlertState | undefined {
  return LEVELS_BY_URGENCY.find((state) => LEVEL_PARAM[state] === value);
}

export default async function ExpiringStockPage({ searchParams }: PageProps<"/vencimentos">) {
  await requirePermission("stock:read");
  const { nivel } = await searchParams;
  const level = parseLevel(nivel);

  const lines = (await listExpiringStock()).map((item) => ({
    ...item,
    state: getExpiryState(item.expiryDate) as ExpiryAlertState,
  }));
  const counts = Object.fromEntries(
    EXPIRY_ALERT_STATES.map((state) => [state, lines.filter((l) => l.state === state).length]),
  ) as Record<ExpiryAlertState, number>;

  const shown = level ? lines.filter((line) => line.state === level) : lines;

  return (
    <>
      <PageHeader
        title="Próximos do vencimento"
        description={
          lines.length > 0
            ? /*
               * A ordem precisa estar escrita, senão quem abre a tela procura
               * o critério e não acha — ainda mais aqui, onde o vencido deixou
               * de vir primeiro e isso contraria o que o olho espera.
               */
              `${plural(lines.length, "lote", "lotes")} com validade em até ${attentionDays} dias. Primeiro o que ainda dá tempo de salvar, do mais apertado ao mais folgado; depois o que já venceu.`
            : `Lotes com validade em até ${attentionDays} dias aparecem aqui.`
        }
      />

      {lines.length > 0 && (
        <nav aria-label="Filtrar por nível" className="mb-6">
          {/*
            No celular, os quatro numa linha só: em dois por dois ocupavam quase
            meia tela antes do primeiro lote, e com alturas desiguais, porque o
            Vencido tinha uma linha a mais. Ali a faixa de dias sai do botão e
            vai para a linha de baixo, uma vez para os quatro. Do tablet para
            cima, o quadro de sempre.
          */}
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-4">
            {LEVELS_BY_URGENCY.map((state) => {
              const style = EXPIRY_STYLE[state];
              const active = level === state;
              return (
                <li key={state}>
                  <Link
                    href={active ? "/vencimentos" : `/vencimentos?nivel=${LEVEL_PARAM[state]}`}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "flex h-full min-w-0 flex-col items-start gap-1.5 rounded-[var(--radius-panel)] border bg-surface px-2.5 py-2.5 hover:border-steel sm:flex-row sm:items-center sm:gap-3 sm:px-4 sm:py-3",
                      active ? "border-ink ring-1 ring-ink" : "border-line",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn("h-1 w-6 rounded-full sm:h-10 sm:w-1.5", style.fill)}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-xs text-steel sm:text-sm">
                        {style.label}{" "}
                        <span className="sr-only sm:not-sr-only sm:text-xs sm:whitespace-nowrap">
                          ({style.range})
                        </span>
                      </span>
                      <span
                        className={cn(
                          "font-signage tabular block text-xl font-bold leading-tight sm:text-2xl",
                          counts[state] > 0 ? style.ink : "text-steel",
                        )}
                      >
                        {formatNumber(counts[state])}
                        <span className="block text-xs font-normal text-steel sm:ml-2 sm:inline">
                          {counts[state] === 1 ? "lote" : "lotes"}
                        </span>
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-steel sm:hidden" aria-hidden="true">
            {LEVELS_BY_URGENCY.map((state) => `${EXPIRY_STYLE[state].label}: ${EXPIRY_STYLE[state].range}`).join(" · ")}
          </p>
          {level && (
            <p className="mt-3 text-sm text-steel">
              Mostrando só o nível {EXPIRY_STYLE[level].label}.{" "}
              <Link
                href="/vencimentos"
                className="font-semibold text-ink underline underline-offset-4"
              >
                Ver todos os níveis
              </Link>
            </p>
          )}
        </nav>
      )}

      {shown.length === 0 ? (
        <Panel>
          {level ? (
            <EmptyState title={`Nenhum lote no nível ${EXPIRY_STYLE[level].label}`}>
              Nenhum lote em estoque está a {EXPIRY_STYLE[level].range} do vencimento.
            </EmptyState>
          ) : (
            <EmptyState title="Nenhum lote vence nos próximos meses">
              Todo o estoque tem validade acima de {attentionDays} dias.
            </EmptyState>
          )}
        </Panel>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((item) => {
            const style = EXPIRY_STYLE[item.state];
            return (
              <li
                key={item.stockItemId}
                className="flex flex-col gap-2 rounded-[var(--radius-panel)] border border-line bg-surface p-4"
              >
                {/* Faixa do nível: a cor diz a urgência antes mesmo de ler a data. */}
                <span aria-hidden="true" className={cn("h-1 w-10 rounded-full", style.fill)} />

                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">{item.medicationName}</p>
                    <p className="tabular text-xs text-steel">
                      {item.medicationCode} · lote {item.batchNumber} ·{" "}
                      {formatNumber(item.quantity)} unidades
                    </p>
                  </div>
                  <ExpiryBadge state={item.state} />
                </div>

                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link
                    href={mapUrl.position(item.positionCode)}
                    className={`${ALVO_DE_TOQUE} font-signage tabular rounded-[var(--radius-slot)] bg-floor px-2 py-0.5 text-sm font-bold text-ink hover:bg-signal-soft`}
                  >
                    {item.positionCode}
                  </Link>
                  {item.positionSector && (
                    <span className="text-xs font-semibold uppercase tracking-wide text-steel">
                      {item.positionSector}
                    </span>
                  )}
                  {item.status !== "AVAILABLE" && <StockStatusBadge status={item.status} />}
                </p>

                <p className="tabular mt-auto flex items-baseline gap-2">
                  <span className={cn("text-lg font-bold leading-none", style.ink)}>
                    {formatIsoDate(item.expiryDate)}
                  </span>
                  <span className="text-xs text-steel">
                    {describeDaysUntilExpiry(item.expiryDate)}
                  </span>
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
