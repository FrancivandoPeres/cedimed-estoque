import type { Metadata } from "next";
import Link from "next/link";
import { BarraDeSeparacao, OrderStatusBadge } from "@/components/orders/order-status-badge";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import type { OrderStatus } from "@/db/schema";
import { cn } from "@/lib/cn";
import { formatDateTime, formatNumber, plural } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import { listarPedidos } from "@/modules/orders/queries";

export const metadata: Metadata = { title: "Pedidos" };

const FILTROS = [
  { chave: "abertos", rotulo: "Abertos", status: "OPEN", vazio: "Nenhum pedido aberto" },
  { chave: "concluidos", rotulo: "Concluídos", status: "DONE", vazio: "Nenhum pedido concluído" },
  { chave: "cancelados", rotulo: "Cancelados", status: "CANCELED", vazio: "Nenhum pedido cancelado" },
  { chave: "todos", rotulo: "Todos", status: undefined, vazio: "Nenhum pedido ainda" },
] as const satisfies readonly {
  chave: string;
  rotulo: string;
  status: OrderStatus | undefined;
  vazio: string;
}[];

export default async function PedidosPage({ searchParams }: PageProps<"/pedidos">) {
  const user = await requirePermission("stock:read");
  const podeMontar = can(user, "stock:move");
  const { situacao } = await searchParams;
  const filtro = FILTROS.find((f) => f.chave === situacao) ?? FILTROS[0];
  const pedidos = await listarPedidos(filtro.status);

  return (
    <>
      <PageHeader
        title="Pedidos"
        description="O que cada cliente pediu, e o que já saiu para ele — lote por lote."
        actions={
          // No celular, os dois dividem a linha; Clientes é a consulta, Novo pedido a ação.
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <ButtonLink href="/pedidos/clientes" variant="secondary" className={podeMontar ? undefined : "col-span-2"}>
              Clientes
            </ButtonLink>
            {podeMontar && <ButtonLink href="/pedidos/novo">Novo pedido</ButtonLink>}
          </div>
        }
      />

      {/* Quatro abas do mesmo tamanho: no celular cabem numa linha, sem rolar para o lado. */}
      <nav aria-label="Situação do pedido" className="mb-5 grid grid-cols-4 gap-1 rounded-[var(--radius-panel)] bg-floor-deep p-1 sm:inline-grid">
        {FILTROS.map((f) => {
          const ativo = f.chave === filtro.chave;
          return (
            <Link
              key={f.chave}
              href={f.chave === "abertos" ? "/pedidos" : `/pedidos?situacao=${f.chave}`}
              aria-current={ativo ? "page" : undefined}
              className={cn(
                "flex h-11 items-center justify-center rounded-[calc(var(--radius-panel)-2px)] px-2 text-sm font-semibold transition-colors sm:px-4 lg:h-9",
                ativo ? "bg-surface text-ink shadow-sm" : "text-ink-soft hover:text-ink",
              )}
            >
              {f.rotulo}
            </Link>
          );
        })}
      </nav>

      {pedidos.length === 0 ? (
        <Panel>
          <EmptyState
            title={filtro.vazio}
          >
            {podeMontar && filtro.status === "OPEN"
              ? "Quando um cliente pedir, toque em Novo pedido e vá colocando os itens."
              : "Os pedidos aparecem aqui conforme forem registrados."}
          </EmptyState>
        </Panel>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {pedidos.map((p) => (
            <li key={p.id}>
              <Link
                href={`/pedidos/${p.id}`}
                className="block rounded-[var(--radius-panel)] border border-line bg-surface px-5 py-4 transition-colors hover:border-steel"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-signage tabular text-sm font-bold text-steel">
                    Pedido nº {p.number}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <OrderStatusBadge status={p.status} />
                  </span>
                </div>
                <p className="font-signage mt-1 text-xl font-bold leading-tight text-ink">{p.customerName}</p>

                <div className="mt-3">
                  <BarraDeSeparacao separadas={p.separadas} pedidas={p.pedidas} />
                  <p className="tabular mt-1.5 flex flex-wrap justify-between gap-x-3 text-sm text-steel">
                    <span>
                      <span className="font-semibold text-ink">{formatNumber(p.separadas)}</span> de{" "}
                      {formatNumber(p.pedidas)} unidades separadas
                    </span>
                    <span>{plural(p.itens, "item", "itens")}</span>
                  </p>
                </div>

                <p className="mt-3 border-t border-line pt-2.5 text-xs text-steel">
                  Aberto por {p.createdByName} em {formatDateTime(p.createdAt)}
                  {p.closedAt && ` · ${p.status === "DONE" ? "concluído" : "cancelado"} em ${formatDateTime(p.closedAt)}`}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
