import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BotaoPdfDoPedido } from "@/components/orders/pdf-do-pedido";
import {
  BarraDeSeparacao,
  OrderStatusBadge,
} from "@/components/orders/order-status-badge";
import { ALVO_DE_TOQUE } from "@/components/ui/alvo-de-toque";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import {
  formatDate,
  formatDateTime,
  formatIsoDate,
  formatNumber,
  plural,
} from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { formatDocument, formatPhone } from "@/modules/orders/order-schema";
import { detalheCliente } from "@/modules/orders/queries";

export const metadata: Metadata = { title: "Cliente" };

export default async function ClientePage({
  params,
}: PageProps<"/pedidos/clientes/[id]">) {
  await requirePermission("stock:read");
  const { id } = await params;
  const ficha = await detalheCliente(id);
  if (!ficha) notFound();
  const { cliente, pedidos, recebido } = ficha;

  const totalRecebido = recebido.reduce((s, r) => s + r.quantity, 0);
  const medicamentos = new Set(recebido.map((r) => r.medicationCode)).size;
  const abertos = pedidos.filter((p) => p.status === "OPEN").length;

  return (
    <>
      <Link
        href="/pedidos/clientes"
        className="mb-3 inline-flex min-h-11 items-center text-sm font-semibold text-steel hover:text-ink lg:min-h-0"
      >
        ← Clientes
      </Link>
      <PageHeader
        title={cliente.name}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {cliente.document && (
              <span className="tabular">
                {cliente.document.length === 14 ? "CNPJ" : "CPF"}{" "}
                {formatDocument(cliente.document)}
              </span>
            )}
            {cliente.phone && (
              <a
                href={`tel:${cliente.phone}`}
                className="tabular inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4 lg:min-h-0"
              >
                {formatPhone(cliente.phone)}
              </a>
            )}
            <span>Cliente desde {formatDate(cliente.createdAt)}</span>
          </span>
        }
      />

      {/* O resumo em quatro números: no celular, dois por linha. */}
      <dl className="tabular mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Pedidos", formatNumber(pedidos.length)],
          ["Abertos", formatNumber(abertos)],
          ["Unidades recebidas", formatNumber(totalRecebido)],
          ["Medicamentos diferentes", formatNumber(medicamentos)],
        ].map(([rotulo, valor]) => (
          <div
            key={rotulo}
            className="rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3"
          >
            <dt className="text-xs text-steel">{rotulo}</dt>
            <dd className="font-signage text-2xl font-bold">{valor}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        {/* ─── Pedidos ─── */}
        <Panel title="Pedidos" count={pedidos.length}>
          {pedidos.length === 0 ? (
            <EmptyState title="Nenhum pedido">
              Os pedidos deste cliente aparecem aqui.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {pedidos.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/pedidos/${p.id}`}
                    className={`block px-5 pt-3.5 transition-colors hover:bg-floor/60 ${p.status === "CANCELED" ? "pb-3.5" : "pb-1"}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-signage font-bold text-ink">
                        Pedido nº {p.number}
                      </span>
                      <OrderStatusBadge status={p.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-steel">
                      {formatDateTime(p.createdAt)} ·{" "}
                      {plural(p.itens, "item", "itens")}
                      {p.closedAt &&
                        ` · ${p.status === "DONE" ? "concluído" : "cancelado"} em ${formatDate(p.closedAt)}`}
                    </p>
                    <div className="mt-2">
                      <BarraDeSeparacao
                        separadas={p.separadas}
                        pedidas={p.pedidas}
                      />
                      <p className="tabular mt-1 text-xs text-steel">
                        {formatNumber(p.separadas)} de {formatNumber(p.pedidas)}{" "}
                        unidades separadas
                      </p>
                    </div>
                  </Link>
                  {/* Fora do link da linha: um link não pode ficar dentro do outro.
                      Pedido cancelado não tem PDF: não há o que entregar. */}
                  {p.status !== "CANCELED" && (
                    <div className="flex justify-end px-5 pb-2 lg:pb-3">
                      <BotaoPdfDoPedido
                        orderId={p.id}
                        numero={p.number}
                        discreto
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* ─── O que recebeu: lote por lote ─── */}
        <Panel title="O que recebeu" count={recebido.length}>
          {recebido.length === 0 ? (
            <EmptyState title="Nada recebido ainda">
              Cada separação feita para um pedido deste cliente aparece aqui,
              com o lote.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {recebido.map((r) => (
                <li
                  key={r.id}
                  className="flex items-start justify-between gap-4 px-5 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{r.medicationName}</p>
                    <p className="tabular text-steel">
                      Lote{" "}
                      <span className="font-semibold text-ink">
                        {r.batchNumber}
                      </span>{" "}
                      · validade {formatIsoDate(r.expiryDate)}
                    </p>
                    <p className="text-xs text-steel">
                      {formatDateTime(r.createdAt)} ·{" "}
                      <Link
                        href={`/pedidos/${r.orderId}`}
                        className={`${ALVO_DE_TOQUE} font-semibold text-ink underline underline-offset-4`}
                      >
                        Pedido nº {r.orderNumber}
                      </Link>{" "}
                      · separado por {r.userName}
                    </p>
                  </div>
                  <p className="tabular font-signage shrink-0 text-lg font-bold">
                    {formatNumber(r.quantity)}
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
