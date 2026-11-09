import type { Metadata } from "next";
import Link from "next/link";
import { SearchForm } from "@/components/inventory/search-form";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { formatDate, formatNumber, plural } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { formatDocument } from "@/modules/orders/order-schema";
import { listarClientesResumo } from "@/modules/orders/queries";

export const metadata: Metadata = { title: "Clientes" };

// Ordem de lista telefônica: sem diferença entre maiúscula, minúscula e acento.
const ordemAlfabetica = new Intl.Collator("pt-BR", {
  sensitivity: "base",
  numeric: true,
});

/** Letra do grupo: "Ácido" fica no A; nome que começa com número ou símbolo vai para "#". */
function letraInicial(nome: string) {
  const letra = nome
    .trim()
    .charAt(0)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase();
  return /[A-Z]/.test(letra) ? letra : "#";
}

export default async function ClientesPage({
  searchParams,
}: PageProps<"/pedidos/clientes">) {
  await requirePermission("stock:read");
  const { q } = await searchParams;
  const termo = typeof q === "string" ? q.trim() : "";
  const clientes = (await listarClientesResumo(termo)).sort((a, b) =>
    ordemAlfabetica.compare(a.name, b.name),
  );
  const grupos = new Map<string, typeof clientes>();
  for (const c of clientes) {
    const letra = letraInicial(c.name);
    grupos.set(letra, [...(grupos.get(letra) ?? []), c]);
  }

  return (
    <>
      <Link
        href="/pedidos"
        className="mb-3 inline-flex min-h-11 items-center text-sm font-semibold text-steel hover:text-ink lg:min-h-0"
      >
        ← Pedidos
      </Link>
      <PageHeader
        title="Clientes"
        description="Quem já pediu, o que pediu e o que recebeu — lote por lote."
      />

      <div className="mb-2 max-w-2xl">
        <SearchForm
          action="/pedidos/clientes"
          defaultValue={termo}
          label="Pesquisar cliente"
          placeholder="Nome, CPF/CNPJ ou lote"
          live
        />
      </div>
      <p className="mb-5 max-w-2xl text-sm text-steel">
        Pelo número do lote aparecem os clientes que receberam aquele lote —
        útil se um lote precisar ser recolhido.
      </p>

      {clientes.length === 0 ? (
        <Panel>
          <EmptyState
            title={
              termo
                ? `Nenhum cliente encontrado para "${termo}"`
                : "Nenhum cliente ainda"
            }
          >
            {termo
              ? "Confira a grafia, ou tente pelo CPF/CNPJ ou pelo lote."
              : "O cliente é cadastrado junto com o primeiro pedido dele."}
          </EmptyState>
        </Panel>
      ) : (
        <>
          {termo && (
            <p className="mb-3 text-sm text-steel" aria-live="polite">
              {plural(clientes.length, "cliente", "clientes")} para “{termo}”
            </p>
          )}
          {[...grupos].map(([letra, doGrupo]) => (
            <section
              key={letra}
              aria-labelledby={`letra-${letra}`}
              className="mb-6"
            >
              <h2
                id={`letra-${letra}`}
                className="font-signage mb-2 border-b border-line pb-1 text-lg font-bold text-steel"
              >
                {letra}
              </h2>
              <ul className="grid gap-3 lg:grid-cols-2">
                {doGrupo.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/pedidos/clientes/${c.id}`}
                      className="block rounded-[var(--radius-panel)] border border-line bg-surface px-5 py-4 transition-colors hover:border-steel"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-signage text-xl font-bold leading-tight text-ink">
                            {c.name}
                          </p>
                          {c.document && (
                            <p className="tabular mt-0.5 text-xs text-steel">
                              {c.document.length === 14 ? "CNPJ" : "CPF"}{" "}
                              {formatDocument(c.document)}
                            </p>
                          )}
                        </div>
                      </div>
                      {c.pedidos > 0 && (
                        <ul
                          className="mt-2.5 flex flex-wrap gap-1.5 text-xs font-semibold"
                          aria-label="Pedidos por situação"
                        >
                          {(
                            [
                              [
                                c.abertos,
                                "aberto",
                                "abertos",
                                "bg-signal-soft text-attention-ink",
                              ],
                              [
                                c.concluidos,
                                "concluído",
                                "concluídos",
                                "bg-floor text-ink",
                              ],
                              [
                                c.cancelados,
                                "cancelado",
                                "cancelados",
                                "bg-floor text-steel",
                              ],
                            ] as const
                          )
                            .filter(([n]) => n > 0)
                            .map(([n, um, varios, cor]) => (
                              <li
                                key={um}
                                className={`tabular inline-flex h-6 items-center rounded-full px-2.5 ${cor}`}
                              >
                                {plural(n, um, varios)}
                              </li>
                            ))}
                        </ul>
                      )}
                      <dl className="tabular mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-sm">
                        <div>
                          <dt className="text-xs text-steel">Pedidos</dt>
                          <dd className="font-semibold">
                            {formatNumber(c.pedidos)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-steel">Recebeu</dt>
                          <dd className="font-semibold">
                            {formatNumber(c.recebidas)} un.
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-steel">Último pedido</dt>
                          <dd className="font-semibold">
                            {c.ultimoPedido ? formatDate(c.ultimoPedido) : "—"}
                          </dd>
                          {/* Como o último pedido terminou: concluído, cancelado ou ainda aberto. */}
                          {c.ultimoStatus && (
                            <dd className="mt-1">
                              <OrderStatusBadge status={c.ultimoStatus} />
                            </dd>
                          )}
                        </div>
                      </dl>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  );
}
