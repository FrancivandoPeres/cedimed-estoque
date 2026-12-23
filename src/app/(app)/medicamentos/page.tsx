import type { Metadata } from "next";
import Link from "next/link";
import { DeleteStockItemButton } from "@/components/inventory/delete-stock-item-button";
import { SearchForm } from "@/components/inventory/search-form";
import { WithdrawStockButton } from "@/components/inventory/withdraw-stock-button";
import { ExpiryText, SituacaoDoLote } from "@/components/inventory/stock-badges";
import { ALVO_DE_TOQUE } from "@/components/ui/alvo-de-toque";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { formatNumber, plural } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import { searchStock } from "@/modules/inventory/queries";
import { mapUrl } from "@/modules/warehouse/map-url";

export const metadata: Metadata = { title: "Medicamentos" };

export default async function MedicationsPage({ searchParams }: PageProps<"/medicamentos">) {
  const user = await requirePermission("stock:read");
  const { q } = await searchParams;
  const term = typeof q === "string" ? q : "";
  const lines = await searchStock(term, 500);
  const canDelete = can(user, "stock:delete");
  const canWithdraw = can(user, "stock:move");

  return (
    <>
      <PageHeader
        title="Medicamentos"
        description={`${plural(lines.length, "registro", "registros")} em estoque, em ordem alfabética.`}
        actions={
          can(user, "stock:write") && (
            <ButtonLink href="/medicamentos/novo">Cadastrar medicamento</ButtonLink>
          )
        }
      />

      <div className="mb-4 max-w-md">
        <SearchForm action="/medicamentos" defaultValue={term} label="Filtrar medicamentos" live />
      </div>

      <Panel>
        {lines.length === 0 ? (
          term ? (
            <EmptyState title={`Nada encontrado para "${term}"`}>
              Confira a grafia ou busque pelo código, lote ou posição.
            </EmptyState>
          ) : (
            <EmptyState title="Nenhum medicamento em estoque">
              Cadastre o primeiro medicamento para vê-lo aqui e no mapa.
            </EmptyState>
          )
        ) : (
          <>
            {/* Celular: cada registro vira um cartão, sem rolagem lateral. */}
            <ul className="divide-y divide-line md:hidden">
              {lines.map((line) => (
                <li key={line.stockItemId} className="px-4 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{line.medicationName}</p>
                      <p className="tabular text-xs text-steel">{line.medicationCode}</p>
                    </div>
                    <Link
                      href={mapUrl.position(line.location.positionCode)}
                      className={`${ALVO_DE_TOQUE} font-signage tabular shrink-0 rounded-[var(--radius-slot)] bg-floor px-2 py-1 text-sm font-bold text-ink`}
                    >
                      {line.location.positionCode}
                    </Link>
                  </div>

                  <dl className="tabular mt-2 grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <dt className="text-xs text-steel">Quantidade</dt>
                      <dd className="font-semibold">{formatNumber(line.quantity)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-steel">Lote</dt>
                      <dd className="font-semibold">{line.batchNumber}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-steel">Validade</dt>
                      <dd>
                        <ExpiryText date={line.expiryDate} state={line.expiry} inline />
                      </dd>
                    </div>
                  </dl>

                  {line.notes && <p className="mt-2 text-xs text-steel">{line.notes}</p>}

                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
                    <SituacaoDoLote status={line.status} expiry={line.expiry} />
                    <span className="ml-auto flex items-center gap-5">
                      {canWithdraw && line.status === "AVAILABLE" && line.expiry !== "EXPIRED" && (
                        <WithdrawStockButton
                          medicationId={line.medicationId}
                          medicationName={line.medicationName}
                          medicationCode={line.medicationCode}
                          preferredStockItemId={line.stockItemId}
                        />
                      )}
                      {canDelete && (
                        <DeleteStockItemButton
                          stockItemId={line.stockItemId}
                          medicationName={line.medicationName}
                          batchNumber={line.batchNumber}
                          quantity={line.quantity}
                          positionCode={line.location.positionCode}
                        />
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>

            <div className="relative hidden overflow-x-auto md:block">
            <table className="w-full min-w-[52rem] text-left text-sm">
              <thead className="border-b border-line bg-floor text-steel">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Medicamento</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Lote</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Validade</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Quantidade</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Localização</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-5 py-3"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {lines.map((line) => (
                  <tr key={line.stockItemId} className="align-top hover:bg-floor/60">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-ink">{line.medicationName}</p>
                      <p className="tabular text-xs text-steel">{line.medicationCode}</p>
                      {line.notes && <p className="mt-1 max-w-xs text-xs text-steel">{line.notes}</p>}
                    </td>
                    <td className="tabular px-4 py-3">{line.batchNumber}</td>
                    <td className="px-4 py-3">
                      <ExpiryText date={line.expiryDate} state={line.expiry} />
                    </td>
                    <td className="tabular px-4 py-3 text-right font-semibold">
                      {formatNumber(line.quantity)}
                    </td>
                    <td className="font-signage tabular px-4 py-3 text-base font-semibold">
                      {line.location.positionCode}
                    </td>
                    <td className="px-4 py-3">
                      <SituacaoDoLote status={line.status} expiry={line.expiry} />
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-4">
                        <Link
                          href={mapUrl.position(line.location.positionCode)}
                          className="whitespace-nowrap font-semibold text-ink underline-offset-4 hover:underline"
                        >
                          Ver no mapa
                        </Link>
                        {canWithdraw && line.status === "AVAILABLE" && line.expiry !== "EXPIRED" && (
                          <WithdrawStockButton
                            medicationId={line.medicationId}
                            medicationName={line.medicationName}
                            medicationCode={line.medicationCode}
                            preferredStockItemId={line.stockItemId}
                          />
                        )}
                        {canDelete && (
                          <DeleteStockItemButton
                            stockItemId={line.stockItemId}
                            medicationName={line.medicationName}
                            batchNumber={line.batchNumber}
                            quantity={line.quantity}
                            positionCode={line.location.positionCode}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
