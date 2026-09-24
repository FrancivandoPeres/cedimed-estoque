import type { Metadata } from "next";
import Link from "next/link";
import { MapLegend } from "@/components/map/map-legend";
import { WarehouseOverview } from "@/components/map/warehouse-overview";
import { NavIcon } from "@/components/shell/nav-icon";
import { NAV_ITEMS } from "@/components/shell/navigation";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel, PanelMore } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import { formatLongToday, formatNumber } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import { DASHBOARD_LIST_LIMIT, getDashboardSummary } from "@/modules/dashboard/queries";
import { EXPIRY_STYLE } from "@/components/inventory/expiry-style";
import { ExpiryText } from "@/components/inventory/stock-badges";
import { EXPIRY_ALERT_STATES, getExpiryState } from "@/modules/inventory/expiry";
import { getWarehouseMap } from "@/modules/warehouse/queries";

export const metadata: Metadata = { title: "Painel" };

const SHORTCUT_HREFS = ["/mapa", "/medicamentos/novo", "/medicamentos", "/pesquisa"];

export default async function DashboardPage() {
  const user = await requirePermission("stock:read");
  const [summary, map] = await Promise.all([getDashboardSummary(), getWarehouseMap()]);
  const shortcuts = SHORTCUT_HREFS.map((href) => NAV_ITEMS.find((i) => i.href === href)!).filter(
    (item) => can(user.role, item.permission),
  );

  // Unidades liberadas = tudo menos o que está retido.
  const availableUnits = summary.units - summary.held.units;
  const share = (value: number) =>
    summary.units > 0 ? Math.round((value / summary.units) * 100) : 0;

  const indicators = [
    { label: "Medicamentos cadastrados", value: formatNumber(summary.medications) },
    {
      label: "Posições ocupadas",
      value: `${formatNumber(summary.positions.occupied)} de ${formatNumber(summary.positions.total)}`,
    },
    { label: "Posições disponíveis", value: formatNumber(summary.positions.available) },
    {
      label: "Lotes retidos (quarentena ou bloqueio)",
      value: formatNumber(summary.held.count),
      tone: summary.held.count > 0 ? "text-danger" : undefined,
      href: summary.held.count > 0 ? "/lotes-retidos" : undefined,
    },
    {
      label: "Medicamentos com estoque baixo",
      value: formatNumber(summary.lowStock.count),
      tone: summary.lowStock.count > 0 ? "text-warning-ink" : undefined,
      href: summary.lowStock.count > 0 ? "/estoque-baixo" : undefined,
    },
  ];

  return (
    <>
      <PageHeader
        title="Painel"
        description={<span className="first-letter:uppercase">{formatLongToday()}</span>}
        actions={<ButtonLink href="/mapa">Abrir mapa do estoque</ButtonLink>}
      />

      <nav aria-label="Atalhos" className="mb-6">
        <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-line bg-line md:grid-cols-4">
          {shortcuts.map((item) => (
            <li key={item.href} className="bg-surface">
              {item.availableInPhase ? (
                <span
                  aria-disabled="true"
                  className="flex h-full cursor-not-allowed items-center gap-3 px-4 py-3.5 text-steel/60"
                >
                  <NavIcon name={item.icon} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{item.label}</span>
                    <span className="block text-xs">Fase {item.availableInPhase}</span>
                  </span>
                </span>
              ) : (
                <Link
                  href={item.href}
                  className="flex h-full items-center gap-3 px-4 py-3.5 text-ink hover:bg-signal-soft"
                >
                  <NavIcon name={item.icon} />
                  <span className="text-sm font-semibold">{item.label}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      </nav>

      <Panel
        title={map ? `Mapa: ${map.name}` : "Mapa do estoque"}
        action={
          <Link href="/mapa" className="text-sm font-semibold text-ink underline-offset-4 hover:underline">
            Ver mapa completo
          </Link>
        }
      >
        {map && map.corridors.length > 0 ? (
          <div className="p-3 sm:p-4">
            <WarehouseOverview map={map} dense />
            <MapLegend className="mt-4 px-1" />
          </div>
        ) : (
          <EmptyState title="Nenhuma estrutura física cadastrada">
            Rode <code>npm run db:seed</code> para criar os corredores, andares e posições
            definidos em <code>src/config/warehouse-layout.ts</code>.
          </EmptyState>
        )}
      </Panel>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title="Resumo do estoque" className="lg:col-span-2 xl:col-span-1">
          {/* Quanto existe, quanto pode sair e quanto está parado — de relance. */}
          <div className="border-b border-line px-5 py-4">
            <p className="text-sm text-steel">Unidades em estoque</p>
            <p className="font-signage tabular text-4xl font-bold leading-none">
              {formatNumber(summary.units)}
            </p>

            <div
              aria-hidden="true"
              className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-floor-deep"
            >
              <span
                className="bg-stock"
                style={{ width: `${share(availableUnits)}%` }}
              />
              <span
                className="bg-attention"
                style={{ width: `${share(summary.held.quarantineUnits)}%` }}
              />
              <span
                className="bg-danger"
                style={{ width: `${share(summary.held.blockedUnits)}%` }}
              />
            </div>

            <dl className="tabular mt-3 space-y-2 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="flex items-center gap-2 text-steel">
                  <span aria-hidden="true" className="size-2.5 rounded-full bg-stock" />
                  Disponíveis para saída
                </dt>
                <dd className="font-semibold text-ink">
                  {formatNumber(availableUnits)}
                  <span className="ml-1 text-xs font-normal text-steel">
                    {share(availableUnits)}%
                  </span>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="flex items-center gap-2 text-steel">
                  <span aria-hidden="true" className="size-2.5 rounded-full bg-attention" />
                  Em quarentena
                </dt>
                <dd className="font-semibold text-attention-ink">
                  {formatNumber(summary.held.quarantineUnits)}
                  <span className="ml-1 text-xs font-normal text-steel">
                    {share(summary.held.quarantineUnits)}%
                  </span>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="flex items-center gap-2 text-steel">
                  <span aria-hidden="true" className="size-2.5 rounded-full bg-danger" />
                  Bloqueadas
                </dt>
                <dd className="font-semibold text-danger">
                  {formatNumber(summary.held.blockedUnits)}
                  <span className="ml-1 text-xs font-normal text-steel">
                    {share(summary.held.blockedUnits)}%
                  </span>
                </dd>
              </div>
            </dl>

            {summary.held.units > 0 && (
              <p className="mt-3 border-t border-line pt-2 text-xs text-steel">
                <span className="font-semibold text-ink">{formatNumber(summary.held.units)}</span>{" "}
                unidades paradas, sem poder sair.
              </p>
            )}
          </div>

          <dl className="tabular divide-y divide-line">
            {indicators.map((item) => (
              <div key={item.label} className="flex items-baseline justify-between gap-4 px-5 py-3">
                <dt className="text-sm text-steel">{item.label}</dt>
                <dd className={cn("text-lg font-bold", item.tone)}>
                  {item.href ? (
                    <Link href={item.href} className="underline-offset-4 hover:underline">
                      {item.value}
                    </Link>
                  ) : (
                    item.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <h3 className="border-y border-line bg-floor/60 px-5 py-2 text-sm font-semibold text-ink-soft">
            Validade dos lotes em estoque
          </h3>
          <dl className="tabular divide-y divide-line">
            {EXPIRY_ALERT_STATES.map((state) => {
              const style = EXPIRY_STYLE[state];
              const value = summary.expiry.counts[state];
              return (
                <div key={state} className="flex items-center justify-between gap-4 px-5 py-3">
                  <dt className="flex items-center gap-2.5 text-sm text-steel">
                    <span aria-hidden="true" className={cn("h-3.5 w-5 rounded-[var(--radius-slot)]", style.fill)} />
                    <span>
                      <span className="font-semibold text-ink">{style.label}</span> ({style.range})
                    </span>
                  </dt>
                  <dd className={cn("text-lg font-bold", value > 0 && style.ink)}>{formatNumber(value)}</dd>
                </div>
              );
            })}
          </dl>
        </Panel>
        <Panel
          title="Próximos do vencimento"
          titleHref="/vencimentos"
          count={summary.expiry.total}
          footer={
            summary.expiry.total > DASHBOARD_LIST_LIMIT && (
              <PanelMore
                href="/vencimentos"
                hidden={summary.expiry.total - DASHBOARD_LIST_LIMIT}
                label={`os ${formatNumber(summary.expiry.total)} lotes`}
              />
            )
          }
        >
          {summary.expiry.next.length === 0 ? (
            <EmptyState title="Nenhum lote vence nos próximos meses">
              Lotes com validade em até {summary.rules.expiryLevels.attentionDays} dias aparecem aqui.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {summary.expiry.next.map((item) => {
                const state = getExpiryState(item.expiryDate);
                return (
                  <li key={item.stockItemId} className="flex items-center justify-between gap-4 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{item.medicationName}</p>
                      <p className="tabular text-sm text-steel">
                        Lote {item.batchNumber} em{" "}
                        <span className="whitespace-nowrap">{item.positionCode}</span>
                      </p>
                    </div>
                    <div className="shrink-0 text-right text-sm">
                      <ExpiryText date={item.expiryDate} state={state} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel
          title="Estoque baixo"
          titleHref="/estoque-baixo"
          count={summary.lowStock.count}
          footer={
            summary.lowStock.count > DASHBOARD_LIST_LIMIT && (
              <PanelMore
                href="/estoque-baixo"
                hidden={summary.lowStock.count - DASHBOARD_LIST_LIMIT}
                label={`os ${formatNumber(summary.lowStock.count)} medicamentos`}
              />
            )
          }
        >
          {summary.lowStock.items.length === 0 ? (
            <EmptyState title="Nenhum medicamento abaixo do mínimo">
              O mínimo padrão é de {summary.rules.defaultMinStock} unidades por medicamento.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {summary.lowStock.items.map((item) => (
                <li key={item.medicationId} className="flex items-center justify-between gap-4 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{item.name}</p>
                    <p className="tabular text-sm text-steel">Código {item.code}</p>
                  </div>
                  <p className="tabular shrink-0 text-right text-sm">
                    <span className="font-semibold text-warning-ink">{formatNumber(item.units)}</span>
                    <span className="text-steel"> de {formatNumber(item.minStock)} mín.</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
