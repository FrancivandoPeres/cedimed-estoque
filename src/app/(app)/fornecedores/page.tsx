import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { db } from "@/db/client";
import { formatDateTime, formatNumber } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { formatCnpj } from "@/modules/suppliers/cnpj";
import { getSupplierTotals, listSuppliers } from "@/modules/suppliers/queries";

export const metadata: Metadata = { title: "Fornecedores" };

/** Dia e hora juntos: saber que entrou hoje às 20h58 é diferente de saber que entrou hoje. */
function formatDate(date: Date | null) {
  return date ? formatDateTime(date) : "—";
}

export default async function SuppliersPage() {
  await requirePermission("stock:read");
  const [suppliers, totals] = await Promise.all([listSuppliers(db), getSupplierTotals(db)]);

  if (suppliers.length === 0) {
    return (
      <>
        <PageHeader title="Fornecedores" />
        <Panel>
          <EmptyState title="Nenhum fornecedor ainda">
            O fornecedor é cadastrado junto com a entrada, na tela de cadastrar medicamento. O
            primeiro que você registrar aparece aqui.
          </EmptyState>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Fornecedores"
        description="De quem a CEDIMED compra, e o que entrou por cada um."
      />

      <dl className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Fornecedores", value: totals.suppliers },
          { label: "Notas lançadas", value: totals.invoices },
          { label: "Medicamentos", value: totals.medications },
          { label: "Unidades em estoque", value: totals.units },
        ].map((tile) => (
          <div
            key={tile.label}
            className="rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3"
          >
            <dt className="text-xs text-steel">{tile.label}</dt>
            <dd className="tabular mt-0.5 text-2xl font-bold text-ink">
              {formatNumber(tile.value)}
            </dd>
          </div>
        ))}
      </dl>

      {/* No celular, cartões; no computador, a tabela com as contagens alinhadas. */}
      <div className="flex flex-col gap-3 md:hidden">
        {suppliers.map((s) => (
          <Link
            key={s.id}
            href={`/fornecedores/${s.id}`}
            className="rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3 hover:border-steel"
          >
            <p className="font-semibold text-ink">{s.name}</p>
            <p className="tabular text-xs text-steel">{formatCnpj(s.cnpj)}</p>
            <dl className="tabular mt-2.5 grid grid-cols-4 gap-2 text-sm">
              <div>
                <dt className="text-xs text-steel">Notas</dt>
                <dd className="font-semibold">{s.invoices}</dd>
              </div>
              <div>
                <dt className="text-xs text-steel">Lotes</dt>
                <dd className="font-semibold">{s.batches}</dd>
              </div>
              <div>
                <dt className="text-xs text-steel">Produtos</dt>
                <dd className="font-semibold">{s.medications}</dd>
              </div>
              <div>
                <dt className="text-xs text-steel">Unidades</dt>
                <dd className="font-semibold">{formatNumber(s.units)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-steel">Última entrada em {formatDate(s.lastEntryAt)}</p>
          </Link>
        ))}
      </div>

      <div className="hidden overflow-x-auto rounded-[var(--radius-panel)] border border-line bg-surface md:block">
        <table className="w-full min-w-[46rem] text-left text-sm">
          <thead className="border-b border-line bg-floor text-steel">
            <tr>
              <th scope="col" className="px-5 py-2.5 font-semibold">
                Fornecedor
              </th>
              <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                Qnt de Notas
              </th>
              <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                Lotes
              </th>
              <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                Qnt de Medicamentos
              </th>
              <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                Unidades hoje
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                Última entrada
              </th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((s) => (
              <tr key={s.id} className="border-t border-line first:border-t-0 hover:bg-floor/60">
                <td className="px-5 py-3">
                  <Link
                    href={`/fornecedores/${s.id}`}
                    className="font-semibold text-ink underline-offset-4 hover:underline"
                  >
                    {s.name}
                  </Link>
                  <span className="tabular block text-xs text-steel">{formatCnpj(s.cnpj)}</span>
                </td>
                <td className="tabular px-4 py-3 text-right">{s.invoices}</td>
                <td className="tabular px-4 py-3 text-right">{s.batches}</td>
                <td className="tabular px-4 py-3 text-right">{s.medications}</td>
                <td className="tabular px-4 py-3 text-right font-semibold">
                  {formatNumber(s.units)}
                </td>
                <td className="tabular px-4 py-3">{formatDate(s.lastEntryAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
