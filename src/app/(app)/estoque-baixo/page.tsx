import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { INVENTORY_RULES } from "@/modules/inventory/inventory-rules";
import { cn } from "@/lib/cn";
import { formatNumber, plural } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import { listLowStock } from "@/modules/inventory/alert-queries";

export const metadata: Metadata = { title: "Estoque baixo" };

export default async function LowStockPage() {
  const user = await requirePermission("stock:read");
  const { items } = await listLowStock();

  const missing = items.reduce((sum, item) => sum + (item.minStock - item.units), 0);
  const empty = items.filter((item) => item.units === 0).length;

  return (
    <>
      <PageHeader
        title="Estoque baixo"
        description={
          items.length > 0
            ? `${plural(items.length, "medicamento", "medicamentos")} abaixo do mínimo, do mais perto de faltar ao menos urgente.`
            : `O mínimo padrão é de ${INVENTORY_RULES.defaultMinStock} unidades por medicamento.`
        }
        actions={
          can(user, "stock:write") && (
            <ButtonLink href="/medicamentos/novo">Cadastrar entrada</ButtonLink>
          )
        }
      />

      {items.length > 0 && (
        <dl className="mb-6 grid gap-3 sm:grid-cols-3">
          {[
            {
              label: "Abaixo do mínimo",
              value: formatNumber(items.length),
              detail: items.length === 1 ? "medicamento" : "medicamentos",
              tone: "text-warning-ink",
              bar: "bg-warning",
            },
            {
              label: "Unidades faltando",
              value: formatNumber(missing),
              detail: "para todos voltarem ao mínimo",
              tone: "text-ink",
              bar: "bg-ink",
            },
            {
              label: "Sem nenhuma unidade",
              value: formatNumber(empty),
              detail: empty === 1 ? "medicamento zerado" : "medicamentos zerados",
              tone: empty > 0 ? "text-danger" : "text-steel",
              bar: empty > 0 ? "bg-danger" : "bg-line",
            },
          ].map((card) => (
            <div
              key={card.label}
              className="flex items-center gap-3 rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3"
            >
              <span aria-hidden="true" className={cn("h-10 w-1.5 rounded-full", card.bar)} />
              <div className="min-w-0">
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
          <EmptyState title="Nenhum medicamento abaixo do mínimo">
            Todo medicamento ativo tem pelo menos o seu estoque mínimo. O mínimo padrão é de{" "}
            {INVENTORY_RULES.defaultMinStock} unidades.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((item) => {
              const share = Math.min(100, Math.round((item.units / Math.max(item.minStock, 1)) * 100));
              const zeroed = item.units === 0;
              return (
                <li key={item.medicationId} className="px-5 py-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <div className="min-w-0">
                      <Link
                        href={`/medicamentos?q=${encodeURIComponent(item.code)}`}
                        className="truncate font-semibold text-ink underline-offset-4 hover:underline"
                      >
                        {item.name}
                      </Link>
                      <p className="tabular text-xs text-steel">Código {item.code}</p>
                    </div>
                    <p className="tabular shrink-0 text-right text-sm">
                      <span
                        className={cn("font-semibold", zeroed ? "text-danger" : "text-warning-ink")}
                      >
                        {formatNumber(item.units)}
                      </span>
                      <span className="text-steel"> de {formatNumber(item.minStock)} mín.</span>
                      <span className="block text-xs text-steel">
                        faltam {formatNumber(item.minStock - item.units)}
                      </span>
                    </p>
                  </div>

                  {/* Quanto do mínimo ainda existe: a barra mostra o tamanho do buraco. */}
                  <div
                    aria-hidden="true"
                    className="mt-2 h-2 overflow-hidden rounded-full bg-floor-deep"
                  >
                    <span
                      className={cn("block h-full", zeroed ? "bg-danger" : "bg-warning")}
                      style={{ width: `${share}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </>
  );
}
