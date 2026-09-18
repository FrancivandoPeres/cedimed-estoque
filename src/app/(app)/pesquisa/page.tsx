import type { Metadata } from "next";
import { SearchForm } from "@/components/inventory/search-form";
import { ExpiryText, StockStatusBadge } from "@/components/inventory/stock-badges";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { formatNumber, plural } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { searchStock } from "@/modules/inventory/queries";
import { formatPositionLabel } from "@/modules/warehouse/position-code";
import { mapUrl } from "@/modules/warehouse/map-url";

export const metadata: Metadata = { title: "Pesquisar" };

export default async function SearchPage({ searchParams }: PageProps<"/pesquisa">) {
  await requirePermission("stock:read");
  const { q } = await searchParams;
  const term = typeof q === "string" ? q.trim() : "";
  const results = term ? await searchStock(term, 100) : [];

  return (
    <>
      <PageHeader title="Pesquisar" description="Encontre onde cada medicamento está guardado." />

      <div className="max-w-2xl">
        <SearchForm action="/pesquisa" defaultValue={term} autoFocus={!term} />
      </div>

      <div className="mt-6">
        {!term ? (
          <p className="text-steel">Digite o nome, o código, o lote ou o código da posição (ex.: C3-A2-P07).</p>
        ) : results.length === 0 ? (
          <Panel className="max-w-2xl">
            <EmptyState title={`Nenhum medicamento encontrado para "${term}"`}>
              Confira a grafia ou tente pelo código ou lote.
            </EmptyState>
          </Panel>
        ) : (
          <>
            <p className="mb-3 text-sm text-steel" aria-live="polite">
              {plural(results.length, "resultado", "resultados")} para “{term}”
            </p>
            <ul className="grid gap-4 lg:grid-cols-2">
              {results.map((item) => (
                <li
                  key={item.stockItemId}
                  className="flex flex-col rounded-[var(--radius-panel)] border border-line bg-surface"
                >
                  <div className="flex items-start justify-between gap-3 px-5 pt-4">
                    <div className="min-w-0">
                      <h2 className="font-signage text-xl font-bold">{item.medicationName}</h2>
                      <p className="tabular text-xs text-steel">Código {item.medicationCode}</p>
                    </div>
                    <StockStatusBadge status={item.status} />
                  </div>

                  <dl className="tabular grid grid-cols-3 gap-3 px-5 py-4 text-sm">
                    <div>
                      <dt className="text-steel">Quantidade</dt>
                      <dd className="font-semibold">{formatNumber(item.quantity)}</dd>
                    </div>
                    <div>
                      <dt className="text-steel">Lote</dt>
                      <dd className="font-semibold">{item.batchNumber}</dd>
                    </div>
                    <div>
                      <dt className="text-steel">Validade</dt>
                      <dd>
                        <ExpiryText date={item.expiryDate} state={item.expiry} />
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line bg-floor/50 px-5 py-3">
                    <div className="min-w-0">
                      <p className="font-signage tabular text-2xl font-bold leading-tight">
                        {item.location.positionCode}
                      </p>
                      <p className="text-sm text-steel">
                        Corredor {item.location.corridor}, Andar {item.location.level}, Posição{" "}
                        {formatPositionLabel(item.location.position)}
                      </p>
                    </div>
                    <ButtonLink href={mapUrl.position(item.location.positionCode)}>Ver no mapa</ButtonLink>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}
