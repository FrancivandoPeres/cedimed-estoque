import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WithdrawStockButton } from "@/components/inventory/withdraw-stock-button";
import { FecharPedido, RemoverItem } from "@/components/orders/acoes-do-pedido";
import { AdicionarItem } from "@/components/orders/adicionar-item";
import { BotaoPdfDoPedido } from "@/components/orders/pdf-do-pedido";
import {
  BarraDeSeparacao,
  OrderStatusBadge,
} from "@/components/orders/order-status-badge";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import {
  formatDateTime,
  formatIsoDate,
  formatNumber,
  plural,
} from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import { getMedicationStock } from "@/modules/inventory/queries";
import { mapUrl } from "@/modules/warehouse/map-url";
import { ORDER_EVENT_LABELS } from "@/modules/orders/labels";
import { formatDocument, formatPhone } from "@/modules/orders/order-schema";
import { detalhePedido } from "@/modules/orders/queries";
import { db } from "@/db/client";
import {
  disponibilidadeParaPedido,
  explicarDisponibilidade,
} from "@/modules/orders/orders";

export const metadata: Metadata = { title: "Pedido" };

export default async function PedidoPage({
  params,
}: PageProps<"/pedidos/[id]">) {
  const user = await requirePermission("stock:read");
  const { id } = await params;
  const pedido = await detalhePedido(id);
  if (!pedido) notFound();

  const aberto = pedido.status === "OPEN";
  const podeMexer = aberto && can(user, "stock:move");
  const pedidas = pedido.itens.reduce((s, i) => s + i.quantity, 0);
  const separadas = pedido.itens.reduce((s, i) => s + i.separadas, 0);
  const incompletos = pedido.itens
    .filter((i) => i.faltam > 0)
    .map((i) => ({ name: i.name, faltam: i.faltam }));

  /*
    O estoque pode ter mudado depois que o item entrou no pedido (outra saída,
    um lote que venceu ou foi retido). Item que pede mais do que ainda pode ir
    para este cliente ganha o aviso ali mesmo, antes de alguém ir ao galpão.
  */
  const faltaEstoque = new Map<string, string>();
  if (aberto) {
    for (const item of pedido.itens.filter((i) => i.faltam > 0)) {
      const d = await disponibilidadeParaPedido(db, item.medicationId, {
        exceto: pedido.id,
      });
      if (item.faltam > d.disponivel)
        faltaEstoque.set(item.id, explicarDisponibilidade(item.name, d));
    }
  }

  // Onde cada medicamento está guardado agora, para o link de mapa dentro do próprio item.
  const ondeFica = new Map<string, string[]>();
  if (aberto) {
    for (const medicationId of new Set(pedido.itens.map((i) => i.medicationId))) {
      const linhas = await getMedicationStock(medicationId);
      ondeFica.set(
        medicationId,
        [...new Set(linhas.map((l) => l.location.positionCode))].sort(),
      );
    }
  }

  // Histórico único: os eventos do pedido e cada separação, na ordem em que aconteceram.
  const historico = [
    ...pedido.eventos.map((e) => ({
      id: e.id,
      quando: e.createdAt,
      titulo: ORDER_EVENT_LABELS[e.type],
      detalhe: e.detail,
      quem: e.userName,
      tom:
        e.type === "CANCELED"
          ? "danger"
          : e.type === "DONE"
            ? "stock"
            : "steel",
      // No mesmo instante, o item entra antes de ser separado, e o fechamento vem por último.
      ordem: e.type === "CANCELED" || e.type === "DONE" ? 2 : 0,
    })),
    ...pedido.saidas.map((s) => ({
      id: s.id,
      quando: s.createdAt,
      titulo: "Separado",
      // O rastro de lote até o cliente: lote, validade e de onde saiu.
      detalhe: `${s.medicationName} — ${formatNumber(s.quantity)} unidades do lote ${s.batchNumber} (validade ${formatIsoDate(s.expiryDate)}), de ${s.positionCode ?? "—"}`,
      quem: s.userName,
      tom: "signal",
      ordem: 1,
    })),
  ].sort(
    (a, b) => a.quando.getTime() - b.quando.getTime() || a.ordem - b.ordem,
  );

  return (
    <>
      <Link
        href="/pedidos"
        className="mb-3 inline-flex min-h-11 items-center text-sm font-semibold text-steel hover:text-ink lg:min-h-0"
      >
        ← Pedidos
      </Link>
      <PageHeader
        title={`Pedido nº ${pedido.number}`}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {/* Para quem é, logo abaixo do número: no celular o cartão do cliente fica lá embaixo. */}
            <span className="w-full text-lg font-semibold text-ink">
              {pedido.customer.name}
            </span>
            <OrderStatusBadge status={pedido.status} />
            <span>
              Aberto por {pedido.createdByName} em{" "}
              {formatDateTime(pedido.createdAt)}
            </span>
          </span>
        }
        actions={
          // Pedido cancelado não tem PDF: não há o que entregar.
          pedido.status !== "CANCELED" && (
            <BotaoPdfDoPedido orderId={pedido.id} numero={pedido.number} />
          )
        }
      />

      {pedido.status !== "OPEN" && (
        <div
          role="status"
          className={cn(
            "mb-5 rounded-[var(--radius-panel)] border px-4 py-3 text-sm",
            pedido.status === "DONE"
              ? "border-stock/30 bg-stock-soft text-stock"
              : "border-line bg-floor-deep text-ink",
          )}
        >
          <p className="font-semibold">
            {pedido.status === "DONE" ? "Pedido concluído" : "Pedido cancelado"}{" "}
            por {pedido.closedByName} em{" "}
            {pedido.closedAt && formatDateTime(pedido.closedAt)}.
          </p>
          {pedido.cancelReason && (
            <p className="mt-0.5 text-ink-soft">
              Motivo: {pedido.cancelReason}
            </p>
          )}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="space-y-5">
          {/* ─── Itens ─── */}
          <Panel title="Itens" count={pedido.itens.length}>
            <div className="px-5 pb-1 pt-4">
              <BarraDeSeparacao separadas={separadas} pedidas={pedidas} />
              <p className="tabular mt-1.5 text-sm text-steel">
                <span className="font-semibold text-ink">
                  {formatNumber(separadas)}
                </span>{" "}
                de {formatNumber(pedidas)} unidades separadas
              </p>
            </div>

            {pedido.itens.length === 0 ? (
              <p className="px-5 py-6 text-center text-steel">
                {podeMexer
                  ? "Nenhum item ainda. Coloque o primeiro aqui embaixo."
                  : "Nenhum item neste pedido."}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {pedido.itens.map((item) => {
                  const completo = item.faltam === 0;
                  return (
                    <li key={item.id} className="px-5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-ink">{item.name}</p>
                          <p className="tabular text-xs text-steel">
                            Código {item.code}
                          </p>
                        </div>
                        {completo ? (
                          <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-stock-soft px-2.5 text-xs font-semibold text-stock">
                            Separado
                          </span>
                        ) : (
                          <span className="tabular inline-flex h-6 shrink-0 items-center rounded-full bg-signal-soft px-2.5 text-xs font-semibold text-attention-ink">
                            Faltam {formatNumber(item.faltam)}
                          </span>
                        )}
                      </div>

                      <dl className="tabular mt-3 grid grid-cols-3 gap-2 text-sm">
                        <div>
                          <dt className="text-xs text-steel">Pedido</dt>
                          <dd className="font-semibold">
                            {formatNumber(item.quantity)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-steel">Separado</dt>
                          <dd className="font-semibold">
                            {formatNumber(item.separadas)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-steel">Faltam</dt>
                          <dd
                            className={cn(
                              "font-semibold",
                              item.faltam > 0 && "text-attention-ink",
                            )}
                          >
                            {formatNumber(item.faltam)}
                          </dd>
                        </div>
                      </dl>

                      {(ondeFica.get(item.medicationId) ?? []).length > 0 && (
                        <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-steel">
                          <span>Onde está:</span>
                          {(ondeFica.get(item.medicationId) ?? []).map((code) => (
                            <Link
                              key={code}
                              href={mapUrl.position(code)}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Ver ${code} no mapa, em outra aba`}
                              className="inline-flex items-center gap-1 rounded-[var(--radius-slot)] border border-line bg-floor px-2 py-0.5 font-semibold text-ink hover:bg-signal-soft"
                            >
                              <span aria-hidden="true">Mapa ·</span>
                              <span className="font-signage tabular">{code}</span>
                              <span aria-hidden="true">↗</span>
                            </Link>
                          ))}
                        </p>
                      )}

                      {faltaEstoque.has(item.id) && (
                        <p
                          role="note"
                          className="mt-3 rounded-[var(--radius-slot)] bg-danger-soft px-3 py-2 text-sm text-danger"
                        >
                          <span className="font-semibold">
                            Estoque não cobre este item.
                          </span>{" "}
                          {faltaEstoque.get(item.id)}
                        </p>
                      )}

                      {podeMexer &&
                        (item.faltam > 0 || item.separadas === 0) && (
                          // No celular: Separar ocupa a largura (é a ação do dia); Tirar fica ao lado, discreto.
                          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                            {item.faltam > 0 && (
                              <WithdrawStockButton
                                aparencia="botao"
                                className="flex-1 sm:flex-none"
                                medicationId={item.medicationId}
                                medicationName={item.name}
                                medicationCode={item.code}
                                pedido={{
                                  id: pedido.id,
                                  numero: pedido.number,
                                  faltam: item.faltam,
                                  cliente: pedido.customer.name,
                                }}
                              />
                            )}
                            {item.separadas === 0 && (
                              <RemoverItem
                                orderId={pedido.id}
                                itemId={item.id}
                                nome={item.name}
                              />
                            )}
                          </div>
                        )}
                    </li>
                  );
                })}
              </ul>
            )}

            {podeMexer && (
              <div className="border-t border-line p-4 sm:p-5">
                <AdicionarItem orderId={pedido.id} />
              </div>
            )}
          </Panel>

          {/* O lote e a posição de cada separação ficam no Histórico, ao lado. */}
          {podeMexer && (
            <FecharPedido
              orderId={pedido.id}
              numero={pedido.number}
              podeConcluir={pedido.saidas.length > 0}
              separadas={separadas}
              incompletos={incompletos}
            />
          )}
        </div>

        <div className="space-y-5">
          {/* ─── Cliente ─── */}
          <Panel title="Cliente">
            <div className="space-y-2 px-5 py-4 text-sm">
              <p className="font-signage text-xl font-bold leading-tight">
                {pedido.customer.name}
              </p>
              {pedido.customer.document && (
                <p className="tabular text-ink-soft">
                  {pedido.customer.document.length === 14 ? "CNPJ" : "CPF"}{" "}
                  {formatDocument(pedido.customer.document)}
                </p>
              )}
              {pedido.customer.phone && (
                <p>
                  <a
                    href={`tel:${pedido.customer.phone}`}
                    className="tabular inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4 lg:min-h-0"
                  >
                    {formatPhone(pedido.customer.phone)}
                  </a>
                </p>
              )}
              {pedido.notes && (
                <p className="rounded-[var(--radius-slot)] bg-floor px-3 py-2 text-ink-soft">
                  {pedido.notes}
                </p>
              )}
              <Link
                href={`/pedidos/clientes/${pedido.customer.id}`}
                className="inline-flex min-h-11 items-center gap-1 font-semibold text-ink underline-offset-4 hover:underline lg:min-h-0 lg:pt-1"
              >
                Ver tudo deste cliente <span aria-hidden="true">→</span>
              </Link>
            </div>
          </Panel>

          {/* ─── Histórico ─── */}
          <Panel title="Histórico" count={historico.length}>
            <ol className="space-y-0 px-5 py-4">
              {historico.map((h, i) => (
                <li key={h.id} className="relative pb-4 pl-6 last:pb-0">
                  {i < historico.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="absolute left-[5px] top-3 h-full w-px bg-line"
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute left-0 top-1.5 size-[11px] rounded-full border-2 border-surface",
                      h.tom === "danger" && "bg-danger",
                      h.tom === "stock" && "bg-stock",
                      h.tom === "signal" && "bg-signal",
                      h.tom === "steel" && "bg-steel",
                    )}
                  />
                  <p className="text-sm font-semibold text-ink">{h.titulo}</p>
                  {h.detalhe && (
                    <p className="text-sm text-ink-soft">{h.detalhe}</p>
                  )}
                  <p className="text-xs text-steel">
                    {h.quem}, {formatDateTime(h.quando)}
                  </p>
                </li>
              ))}
            </ol>
          </Panel>
          <p className="px-1 text-xs text-steel">
            {plural(historico.length, "registro", "registros")}. Nada aqui é
            apagado ou alterado.
          </p>
        </div>
      </div>
    </>
  );
}
