import type { Metadata } from "next";
import Link from "next/link";
import { ExpiryText } from "@/components/inventory/stock-badges";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { STOCK_MOVEMENT_TYPES, STRUCTURE_EVENT_TYPES } from "@/db/schema";
import { cn } from "@/lib/cn";
import { formatDateTime, formatIsoDate, formatNumber, plural } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { getExpiryState } from "@/modules/inventory/expiry";
import { MOVEMENT_TYPE_CLASSES, TIMELINE_TYPE_LABELS } from "@/modules/inventory/movement-labels";
import { getMovementFilterOptions } from "@/modules/inventory/movements-queries";
import {
  listTimeline,
  type TimelineFilters,
  type TimelineFilterType,
} from "@/modules/inventory/timeline-queries";
import { mapUrl } from "@/modules/warehouse/map-url";
import { MovementFiltersForm } from "./filters-form";

export const metadata: Metadata = { title: "Movimentações de estoque" };

/** Tipos que o filtro aceita: movimentação de lote e mudança de estrutura. */
const TIPOS_DA_LINHA = [...STOCK_MOVEMENT_TYPES, ...STRUCTURE_EVENT_TYPES] as readonly string[];

function readFilters(params: Record<string, string | string[] | undefined>): TimelineFilters {
  const one = (key: string) => {
    const value = params[key];
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  };
  const type = one("tipo");
  const page = Number(one("pagina"));
  return {
    medicationId: one("medicamento"),
    userId: one("usuario"),
    type: type && TIPOS_DA_LINHA.includes(type) ? (type as TimelineFilterType) : undefined,
    from: one("de"),
    to: one("ate"),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Mantém os filtros ao trocar de página. */
function pageHref(params: Record<string, string | string[] | undefined>, page: number) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string" && value.trim() && key !== "pagina") query.set(key, value);
  }
  query.set("pagina", String(page));
  return `/movimentacoes?${query}`;
}

export default async function MovementsPage({ searchParams }: PageProps<"/movimentacoes">) {
  await requirePermission("reports:read");
  const params = await searchParams;
  const filters = readFilters(params);

  const [{ rows, total, page, pageCount }, options] = await Promise.all([
    listTimeline(filters),
    getMovementFilterOptions(),
  ]);

  const hasFilters = Boolean(
    filters.medicationId || filters.userId || filters.type || filters.from || filters.to,
  );

  return (
    <>
      <PageHeader
        title="Movimentações de estoque"
        description={`${plural(total, "movimentação registrada", "movimentações registradas")}${
          hasFilters ? " com os filtros aplicados" : ""
        }.`}
      />

      {/* key: ao trocar/limpar filtros o formulário é remontado e os campos acompanham a URL. */}
      <MovementFiltersForm
        key={`${filters.medicationId}|${filters.userId}|${filters.type}|${filters.from}|${filters.to}`}
        medications={options.medicationOptions}
        users={options.userOptions}
        current={{
          medicamento: filters.medicationId ?? "",
          usuario: filters.userId ?? "",
          tipo: filters.type ?? "",
          de: filters.from ?? "",
          ate: filters.to ?? "",
        }}
      />

      <Panel className="mt-4">
        {rows.length === 0 ? (
          <EmptyState title={hasFilters ? "Nenhuma movimentação com esses filtros" : "Nenhuma movimentação registrada"}>
            {hasFilters
              ? "Ajuste o período, o medicamento ou o tipo e filtre de novo."
              : "Entradas, saídas e ajustes aparecem aqui assim que acontecerem."}
          </EmptyState>
        ) : (
          <>
            {/* Celular: cada movimentação vira um cartão, sem rolagem lateral. */}
            <ul className="divide-y divide-line md:hidden">
              {rows.map((row) => {
                /*
                  Mudança de estrutura não tem lote, quantidade nem saldo. Em
                  vez de um cartão com metade dos campos vazios, ela ganha o
                  seu: o que mudou no galpão, e quem mudou.
                */
                if (row.kind === "STRUCTURE") {
                  return (
                    <li key={row.id} className="px-4 py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-ink">Corredor {row.corridorNumber}</p>
                          <p className="tabular text-xs text-steel">
                            {formatDateTime(row.createdAt)}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold",
                            MOVEMENT_TYPE_CLASSES[row.type],
                          )}
                        >
                          {TIMELINE_TYPE_LABELS[row.type]}
                        </span>
                      </div>
                      <p className="tabular mt-2 text-sm text-steel">
                        {row.levelCount} {row.levelCount === 1 ? "andar" : "andares"},{" "}
                        {formatNumber(row.positionCount)}{" "}
                        {row.positionCount === 1 ? "posição" : "posições"}
                        {row.firstCode && (
                          <>
                            {" "}
                            — <span className="font-signage font-bold text-ink">{row.firstCode}</span>{" "}
                            a <span className="font-signage font-bold text-ink">{row.lastCode}</span>
                          </>
                        )}
                      </p>
                      <p className="mt-2 text-xs text-steel">
                        <span className="min-w-0">
                          {row.userName} <span className="break-all">({row.userEmail})</span>
                        </span>
                      </p>
                    </li>
                  );
                }

                const position = row.fromPositionCode ?? row.toPositionCode;
                return (
                  <li key={row.id} className="px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-ink">{row.medicationName}</p>
                        <p className="tabular text-xs text-steel">
                          {row.medicationCode} · {formatDateTime(row.createdAt)}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold",
                          MOVEMENT_TYPE_CLASSES[row.type],
                        )}
                      >
                        {TIMELINE_TYPE_LABELS[row.type]}
                      </span>
                    </div>

                    <dl className="tabular mt-2 grid grid-cols-3 gap-2 text-sm">
                      <div>
                        <dt className="text-xs text-steel">Quantidade</dt>
                        <dd className="font-semibold">
                          {row.type === "ENTRY" ? "+" : row.type === "EXIT" ? "−" : ""}
                          {formatNumber(row.quantity)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-steel">Lote</dt>
                        <dd className="font-semibold">{row.batchNumber}</dd>
                        {row.type === "ENTRY" && row.supplierName && (
                          <dd className="mt-0.5 truncate text-xs font-normal text-steel">
                            {row.supplierName}
                          </dd>
                        )}
                      </div>
                      <div>
                        <dt className="text-xs text-steel">Saldo</dt>
                        <dd>
                          {row.quantityBefore === null || row.quantityAfter === null ? (
                            <span className="text-steel">—</span>
                          ) : (
                            <>
                              <span className="text-steel">{formatNumber(row.quantityBefore)} → </span>
                              <span className="font-semibold">{formatNumber(row.quantityAfter)}</span>
                            </>
                          )}
                        </dd>
                      </div>
                    </dl>

                    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-steel">
                      {position && (
                        <Link
                          href={mapUrl.position(position)}
                          className="font-signage tabular rounded-[var(--radius-slot)] bg-floor px-2 py-0.5 text-sm font-bold text-ink"
                        >
                          {position}
                        </Link>
                      )}
                      <span>Validade {formatIsoDate(row.expiryDate)}</span>
                      {/*
                        Nome e e-mail juntos: o nome pode repetir entre duas
                        pessoas, o e-mail não. Quem lê o rastro precisa saber
                        de qual conta saiu a movimentação.
                      */}
                      <span className="min-w-0">
                        {row.userName} <span className="break-all">({row.userEmail})</span>
                      </span>
                    </p>
                    {row.reason && <p className="mt-1 text-xs text-steel">{row.reason}</p>}
                  </li>
                );
              })}
            </ul>

            <div className="relative hidden overflow-x-auto md:block">
            <table className="w-full min-w-[62rem] text-left text-sm">
              {/*
                A ordem segue a pergunta que a pessoa faz ao ler uma linha: o
                que aconteceu (tipo), com o quê (medicamento, lote, validade),
                quanto (quantidade, saldo), onde (posição), quem e quando. A
                data fica no fim de propósito — ela situa o registro, mas é a
                última coisa que se procura quando se está conferindo estoque.

                O respiro maior (px-5) é das colunas das pontas, que encostam
                na borda da tabela; as do meio usam px-4.
              */}
              <thead className="border-b border-line bg-floor text-steel">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Tipo</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Medicamento</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Lote</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Validade</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Quantidade</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Saldo</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Posição</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Usuário</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Data e hora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => {
                  /*
                    A linha de estrutura não preenche Medicamento, Lote,
                    Validade, Quantidade, Saldo nem Posição — ela não fala de
                    lote. Em vez de seis células vazias, que o olho lê como
                    dado faltando, uma só atravessa as seis e conta o que
                    mudou. Tipo, quem e quando continuam alinhados com o
                    resto da tabela, que é o que se compara ao percorrer a
                    coluna de baixo para cima.
                  */
                  if (row.kind === "STRUCTURE") {
                    return (
                      <tr key={row.id} className="align-top hover:bg-floor/60">
                        <td className="px-5 py-3">
                          <span
                            className={cn(
                              "inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold",
                              MOVEMENT_TYPE_CLASSES[row.type],
                            )}
                          >
                            {TIMELINE_TYPE_LABELS[row.type]}
                          </span>
                        </td>
                        <td colSpan={6} className="px-4 py-3">
                          <p className="font-semibold text-ink">Corredor {row.corridorNumber}</p>
                          <p className="tabular text-xs text-steel">
                            {row.levelCount} {row.levelCount === 1 ? "andar" : "andares"},{" "}
                            {formatNumber(row.positionCount)}{" "}
                            {row.positionCount === 1 ? "posição" : "posições"}
                            {row.firstCode && (
                              <>
                                {" "}
                                —{" "}
                                <span className="font-signage font-bold text-ink">
                                  {row.firstCode}
                                </span>{" "}
                                a{" "}
                                <span className="font-signage font-bold text-ink">
                                  {row.lastCode}
                                </span>
                              </>
                            )}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="block font-medium text-ink">{row.userName}</span>
                          <span className="block text-xs text-steel">{row.userEmail}</span>
                        </td>
                        <td className="tabular whitespace-nowrap px-5 py-3">
                          {formatDateTime(row.createdAt)}
                        </td>
                      </tr>
                    );
                  }

                  const position = row.fromPositionCode ?? row.toPositionCode;
                  return (
                    <tr key={row.id} className="align-top hover:bg-floor/60">
                      <td className="px-5 py-3">
                        <span
                          className={cn(
                            "inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold",
                            MOVEMENT_TYPE_CLASSES[row.type],
                          )}
                        >
                          {TIMELINE_TYPE_LABELS[row.type]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{row.medicationName}</p>
                        <p className="tabular text-xs text-steel">{row.medicationCode}</p>
                        {row.reason && <p className="mt-1 max-w-56 text-xs text-steel">{row.reason}</p>}
                      </td>
                      {/* Só na entrada: numa transferência, de onde o lote veio é ruído. */}
                      <td className="tabular px-4 py-3">
                        {row.batchNumber}
                        {row.type === "ENTRY" && row.supplierName && (
                          <span className="mt-0.5 block text-xs text-steel">{row.supplierName}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <ExpiryText date={row.expiryDate} state={getExpiryState(row.expiryDate)} inline />
                      </td>
                      <td className="tabular px-4 py-3 text-right font-semibold">
                        {row.type === "ENTRY" ? "+" : row.type === "EXIT" ? "−" : ""}
                        {formatNumber(row.quantity)}
                      </td>
                      <td className="tabular whitespace-nowrap px-4 py-3">
                        {row.quantityBefore === null || row.quantityAfter === null ? (
                          <span className="text-steel">—</span>
                        ) : (
                          <>
                            <span className="text-steel">{formatNumber(row.quantityBefore)} → </span>
                            <span className="font-semibold">{formatNumber(row.quantityAfter)}</span>
                          </>
                        )}
                      </td>
                      <td className="font-signage tabular px-4 py-3 font-semibold">
                        {position ? (
                          <Link href={mapUrl.position(position)} className="underline-offset-4 hover:underline">
                            {position}
                          </Link>
                        ) : (
                          <span className="font-sans font-normal text-steel">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="block font-medium text-ink">{row.userName}</span>
                        <span className="block text-xs text-steel">{row.userEmail}</span>
                      </td>
                      <td className="tabular whitespace-nowrap px-5 py-3">
                        {formatDateTime(row.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </Panel>

      {pageCount > 1 && (
        <nav aria-label="Páginas" className="mt-4 flex items-center justify-between gap-4">
          <p className="tabular text-sm text-steel">
            Página {page} de {pageCount}
          </p>
          <div className="flex gap-2">
            <ButtonLink
              href={pageHref(params, page - 1)}
              variant="secondary"
              aria-disabled={page === 1}
              className={cn(page === 1 && "pointer-events-none opacity-50")}
            >
              Anterior
            </ButtonLink>
            <ButtonLink
              href={pageHref(params, page + 1)}
              variant="secondary"
              aria-disabled={page === pageCount}
              className={cn(page === pageCount && "pointer-events-none opacity-50")}
            >
              Próxima
            </ButtonLink>
          </div>
        </nav>
      )}
    </>
  );
}
