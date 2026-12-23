import type { Metadata } from "next";
import Link from "next/link";
import { SearchForm } from "@/components/inventory/search-form";
import { ExpiryText, SituacaoDoLote } from "@/components/inventory/stock-badges";
import { WithdrawStockButton } from "@/components/inventory/withdraw-stock-button";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { formatNumber, plural } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import { cn } from "@/lib/cn";
import { searchStock } from "@/modules/inventory/queries";
import { formatPositionLabel } from "@/modules/warehouse/position-code";
import { mapUrl } from "@/modules/warehouse/map-url";

export const metadata: Metadata = { title: "Pesquisar" };

/** O que existe hoje no estoque, para quem abre a pesquisa sem saber o que procurar. */
async function listarProdutosEmEstoque() {
  const linhas = await searchStock("", 200);
  const porProduto = new Map<string, { nome: string; codigo: string; unidades: number }>();
  for (const linha of linhas) {
    const atual = porProduto.get(linha.medicationId);
    if (atual) atual.unidades += linha.quantity;
    else
      porProduto.set(linha.medicationId, {
        nome: linha.medicationName,
        codigo: linha.medicationCode,
        unidades: linha.quantity,
      });
  }
  return [...porProduto.values()];
}

export default async function SearchPage({ searchParams }: PageProps<"/pesquisa">) {
  const user = await requirePermission("stock:read");
  const podeDarSaida = can(user, "stock:move");
  const { q } = await searchParams;
  const term = typeof q === "string" ? q.trim() : "";
  const results = term ? await searchStock(term, 100) : [];
  const produtos = term ? [] : await listarProdutosEmEstoque();

  return (
    <>
      <PageHeader title="Pesquisar" description="Encontre onde cada medicamento está guardado." />

      <div className="max-w-2xl">
        <SearchForm action="/pesquisa" defaultValue={term} autoFocus={!term} live />
      </div>

      <div className="mt-6">
        {!term ? (
          <div className="max-w-2xl">
            <p className="text-steel">
              Os resultados aparecem enquanto você digita. Procure pelo nome, pelo código, pelo
              lote, pelo número da nota fiscal ou pelo código da posição (ex.: C3-A2-P07).
            </p>

            {produtos.length > 0 && (
              <>
                <h2 className="mt-7 text-sm font-semibold text-ink">No estoque agora</h2>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {produtos.map((produto) => (
                    <li key={produto.codigo}>
                      <Link
                        href={`/pesquisa?q=${encodeURIComponent(produto.nome)}`}
                        className="flex items-baseline gap-2 rounded-[var(--radius-panel)] border border-line bg-surface px-3 py-2 text-sm hover:border-steel"
                      >
                        <span className="font-semibold text-ink">{produto.nome}</span>
                        <span className="tabular text-xs text-steel">
                          {formatNumber(produto.unidades)} un.
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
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
              {results.map((item) => {
                // Só lote liberado sai; retido mostra só o caminho do mapa.
                const comSaida = podeDarSaida && item.status === "AVAILABLE" && item.expiry !== "EXPIRED";
                return (
                <li
                  key={item.stockItemId}
                  className="flex flex-col rounded-[var(--radius-panel)] border border-line bg-surface"
                >
                  <div className="flex items-start justify-between gap-3 px-5 pt-4">
                    <div className="min-w-0">
                      <h2 className="font-signage text-xl font-bold">{item.medicationName}</h2>
                      <p className="tabular text-xs text-steel">Código {item.medicationCode}</p>
                    </div>
                    <SituacaoDoLote status={item.status} expiry={item.expiry} />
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
                  {item.invoice && (
                    <p className="tabular -mt-2 px-5 pb-4 text-xs text-steel">
                      Nota fiscal{" "}
                      <span className="font-semibold text-ink">{item.invoice.number}</span> · série{" "}
                      {item.invoice.series}
                    </p>
                  )}

                  {/*
                    Onde está e o que fazer. No celular a posição fica em cima e
                    os botões embaixo, lado a lado e do mesmo tamanho — o dedo
                    acha os dois sem mirar. Do `sm` para cima, a posição à
                    esquerda e os botões à direita, na mesma linha.

                    "Separar" é o botão cheio: pesquisar e separar para um
                    pedido é o caminho mais comum do dia. "Ver no mapa" vira o
                    secundário.
                  */}
                  <div className="mt-auto flex flex-col gap-3 border-t border-line bg-floor/50 px-5 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-signage tabular text-2xl font-bold leading-tight">
                        {item.location.positionCode}
                      </p>
                      <p className="text-sm text-steel">
                        Corredor {item.location.corridor}, Andar {item.location.level}, Posição{" "}
                        {formatPositionLabel(item.location.position)}
                      </p>
                    </div>
                    <div className={cn("grid gap-2 sm:flex sm:shrink-0", comSaida ? "grid-cols-2" : "grid-cols-1")}>
                      {comSaida && (
                        <WithdrawStockButton
                          aparencia="botao"
                          medicationId={item.medicationId}
                          medicationName={item.medicationName}
                          medicationCode={item.medicationCode}
                          preferredStockItemId={item.stockItemId}
                        />
                      )}
                      <ButtonLink
                        href={mapUrl.position(item.location.positionCode)}
                        variant={comSaida ? "secondary" : "primary"}
                      >
                        Ver no mapa
                      </ButtonLink>
                    </div>
                  </div>
                </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </>
  );
}
