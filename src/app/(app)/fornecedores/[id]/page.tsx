import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExpiryText } from "@/components/inventory/stock-badges";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { db } from "@/db/client";
import { formatNumber } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { getExpiryState } from "@/modules/inventory/expiry";
import { formatCnpj } from "@/modules/suppliers/cnpj";
import { getSupplierDetail } from "@/modules/suppliers/queries";

export const metadata: Metadata = { title: "Fornecedor" };

export default async function SupplierPage({ params }: PageProps<"/fornecedores/[id]">) {
  await requirePermission("stock:read");
  const { id } = await params;
  const supplier = await getSupplierDetail(db, id);
  if (!supplier) notFound();

  return (
    <>
      <nav aria-label="Trilha" className="mb-3 text-sm text-steel">
        <Link href="/fornecedores" className="underline-offset-4 hover:text-ink hover:underline">
          Fornecedores
        </Link>
        <span className="px-1.5 text-line">/</span>
        <span className="font-semibold text-ink">{supplier.name}</span>
      </nav>

      <PageHeader
        title={supplier.name}
        description={
          <span className="tabular">
            CNPJ {formatCnpj(supplier.cnpj)} · cadastrado em{" "}
            {supplier.createdAt.toLocaleDateString("pt-BR")}
          </span>
        }
      />

      {supplier.invoices.length === 0 ? (
        <Panel>
          <EmptyState title="Nada entrou por este fornecedor ainda">
            As notas aparecem aqui conforme as remessas forem cadastradas.
          </EmptyState>
        </Panel>
      ) : (
        <div className="flex flex-col gap-5">
          {supplier.invoices.map((invoice) => (
            <section
              key={invoice.id ?? "sem-nota"}
              className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface"
              aria-label={invoice.number ? `Nota ${invoice.number}` : "Lotes sem nota"}
            >
              <header className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 border-b border-line bg-floor px-5 py-3">
                <h2 className="tabular font-semibold text-ink">
                  {invoice.number ? (
                    <>
                      Nota {invoice.number}
                      <span className="font-normal text-steel"> · série {invoice.series}</span>
                    </>
                  ) : (
                    <span className="text-steel">Sem nota registrada</span>
                  )}
                </h2>
                <p className="text-xs text-steel">
                  {invoice.number
                    ? `Entrada em ${invoice.entryAt.toLocaleDateString("pt-BR")} · ${invoice.items.length} ${invoice.items.length === 1 ? "medicamento" : "medicamentos"}`
                    : "Lotes cadastrados antes de a nota fiscal ser exigida"}
                </p>
              </header>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[44rem] text-left text-sm">
                  <thead className="border-b border-line text-steel">
                    <tr>
                      <th scope="col" className="px-5 py-2.5 font-semibold">
                        Medicamento
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Lote
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Validade
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                        Unidades
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Posição
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((item, index) => (
                      <tr
                        key={`${item.batchNumber}-${item.stockItemId ?? index}`}
                        className="border-t border-line"
                      >
                        <td className="px-5 py-2.5">
                          <span className="font-semibold text-ink">{item.medicationName}</span>
                          <span className="tabular block text-xs text-steel">
                            {item.medicationCode}
                          </span>
                        </td>
                        <td className="tabular px-4 py-2.5">{item.batchNumber}</td>
                        <td className="px-4 py-2.5">
                          <ExpiryText
                            date={item.expiryDate}
                            state={getExpiryState(item.expiryDate)}
                            inline
                          />
                        </td>
                        <td className="tabular px-4 py-2.5 text-right font-semibold">
                          {formatNumber(item.quantity)}
                        </td>
                        <td className="tabular px-4 py-2.5">
                          {item.positionCode ? (
                            <Link
                              href={`/mapa?posicao=${item.positionCode}`}
                              className="underline-offset-4 hover:underline"
                            >
                              {item.positionCode}
                            </Link>
                          ) : (
                            <span className="text-steel">sem estoque</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
