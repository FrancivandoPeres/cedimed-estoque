import type { Metadata } from "next";
import Link from "next/link";
import { ALVO_DE_TOQUE } from "@/components/ui/alvo-de-toque";
import { ExpiryText, StockStatusBadge } from "@/components/inventory/stock-badges";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import { formatDateTime, formatNumber, plural } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { getExpiryState } from "@/modules/inventory/expiry";
import { getHeldStockTotals, listHeldStock } from "@/modules/inventory/held-queries";
import { STOCK_STATUS_DESCRIPTIONS } from "@/modules/inventory/labels";
import { mapUrl } from "@/modules/warehouse/map-url";

export const metadata: Metadata = { title: "Lotes retidos" };

export default async function HeldStockPage() {
  await requirePermission("stock:read");
  const [items, totals] = await Promise.all([listHeldStock(), getHeldStockTotals()]);

  return (
    <>
      <PageHeader
        title="Lotes retidos"
        description={
          totals.count > 0
            ? /*
               * A ordem precisa estar escrita: sem isso, quem olha a lista não
               * sabe por que um lote está no topo e fica procurando o critério.
               */
              `${plural(totals.count, "lote", "lotes")} sem poder sair, ${formatNumber(totals.units)} unidades paradas. Em ordem de urgência: o que vence antes vem primeiro e, no mesmo prazo, a quarentena na frente — é a que ainda pode ser liberada.`
            : "Lotes em quarentena ou bloqueados aparecem aqui."
        }
      />

      {totals.count > 0 && (
        /*
          Três lado a lado já no celular. Empilhados, os três quadros ocupavam
          quase meia tela antes do primeiro lote; compactos, cabem numa linha e
          a lista aparece logo.
        */
        <dl className="mb-4 grid grid-cols-3 gap-2 sm:mb-6 sm:gap-3">
          {[
            {
              label: "Unidades paradas",
              value: formatNumber(totals.units),
              detail: plural(totals.count, "lote", "lotes"),
              tone: "text-ink",
              bar: "bg-ink",
            },
            {
              label: "Em quarentena",
              value: formatNumber(totals.quarantineUnits),
              detail: plural(totals.quarantine, "lote", "lotes"),
              tone: "text-attention-ink",
              bar: "bg-attention",
            },
            {
              label: "Bloqueadas",
              value: formatNumber(totals.blockedUnits),
              detail: plural(totals.blocked, "lote", "lotes"),
              tone: "text-danger",
              bar: "bg-danger",
            },
          ].map((card) => (
            <div
              key={card.label}
              className="flex min-w-0 flex-col items-start gap-1.5 rounded-[var(--radius-panel)] border border-line bg-surface px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3 sm:px-4 sm:py-3"
            >
              <span
                aria-hidden="true"
                className={cn("h-1 w-6 rounded-full sm:h-10 sm:w-1.5", card.bar)}
              />
              <div className="min-w-0">
                <dt className="text-xs leading-tight text-steel sm:text-sm">{card.label}</dt>
                <dd
                  className={cn(
                    "font-signage tabular text-xl font-bold leading-tight sm:text-2xl",
                    card.tone,
                  )}
                >
                  {card.value}
                  <span className="block text-xs font-normal text-steel sm:ml-2 sm:inline">
                    {card.detail}
                  </span>
                </dd>
              </div>
            </div>
          ))}
        </dl>
      )}

      {/*
        O que cada situação quer dizer, uma vez só. Antes a explicação vinha
        repetida em cada cartão — a mesma frase vinte vezes, e no celular cada
        repetição empurrava o próximo lote para fora da tela. A etiqueta do
        cartão é a mesma daqui, e é ela que liga o lote à explicação.
      */}
      {totals.count > 0 && (
        <dl className="mb-6 space-y-2 text-sm">
          {(["QUARANTINE", "BLOCKED"] as const)
            .filter((status) => (status === "QUARANTINE" ? totals.quarantine : totals.blocked) > 0)
            .map((status) => (
              <div key={status} className="flex items-start gap-2.5">
                <dt className="shrink-0">
                  <StockStatusBadge status={status} />
                </dt>
                <dd className="leading-snug text-steel">{STOCK_STATUS_DESCRIPTIONS[status]}</dd>
              </div>
            ))}
        </dl>
      )}

      <Panel>
        {items.length === 0 ? (
          <EmptyState title="Nenhum lote retido">
            Todo o estoque está liberado para saída. Lotes colocados em quarentena ou bloqueados
            aparecem aqui para toda a equipe ver.
          </EmptyState>
        ) : (
          /*
           * Divisória por borda, e o cartão sem fundo próprio (o do painel já
           * basta): quando a divisa entre linhas cai em pixel fracionário, o
           * fundo do cartão seguinte, pintado depois, cobria a borda do
           * anterior e a linha inteira sumia. A margem negativa empurra a borda
           * da última linha e coluna para fora, onde o overflow-hidden corta —
           * sobra só a borda do painel.
           */
          <div className="overflow-hidden rounded-[var(--radius-panel)]">
            <ul className="-mr-px -mb-px grid sm:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => (
                <li
                  key={item.stockItemId}
                  className="flex flex-col gap-2 border-r border-b border-line p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{item.medicationName}</p>
                      <p className="tabular text-xs text-steel">
                        {item.medicationCode} · lote {item.batchNumber} ·{" "}
                        {formatNumber(item.quantity)} unidades
                      </p>
                      {item.invoice && (
                        <p className="tabular text-xs text-steel">
                          Nota fiscal{" "}
                          <span className="font-semibold text-ink">{item.invoice.number}</span> ·
                          série {item.invoice.series}
                        </p>
                      )}
                    </div>
                    <StockStatusBadge status={item.status} />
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
                    <ExpiryText
                      date={item.expiryDate}
                      state={getExpiryState(item.expiryDate)}
                      inline
                    />
                  </p>

                  {/* Só o que é deste lote. O que a situação significa está no topo. */}
                  {item.pendingRequestBy && (
                    <p className="mt-auto text-xs font-semibold text-attention-ink">
                      Liberação pedida por {item.pendingRequestBy}
                      {item.pendingRequestAt ? `, ${formatDateTime(item.pendingRequestAt)}` : ""} —
                      aguardando aprovação
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>
    </>
  );
}
