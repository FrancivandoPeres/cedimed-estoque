import type { Metadata } from "next";
import Link from "next/link";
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
        <dl className="mb-6 grid gap-3 sm:grid-cols-3">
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
              className="flex items-center gap-3 rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3"
            >
              <span aria-hidden="true" className={cn("h-10 w-1.5 rounded-full", card.bar)} />
              <div>
                <dt className="text-sm text-steel">{card.label}</dt>
                <dd className={cn("font-signage tabular text-2xl font-bold leading-tight", card.tone)}>
                  {card.value}
                  <span className="ml-2 text-xs font-normal text-steel">{card.detail}</span>
                </dd>
              </div>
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
                    </div>
                    <StockStatusBadge status={item.status} />
                  </div>

                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Link
                      href={mapUrl.position(item.positionCode)}
                      className="font-signage tabular rounded-[var(--radius-slot)] bg-floor px-2 py-0.5 text-sm font-bold text-ink hover:bg-signal-soft"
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

                  <p className="mt-auto text-xs">
                    {item.pendingRequestBy ? (
                      <span className="font-semibold text-attention-ink">
                        Liberação pedida por {item.pendingRequestBy}
                        {item.pendingRequestAt ? `, ${formatDateTime(item.pendingRequestAt)}` : ""} —
                        aguardando aprovação
                      </span>
                    ) : (
                      <span className="text-steel">{STOCK_STATUS_DESCRIPTIONS[item.status]}</span>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>
    </>
  );
}
