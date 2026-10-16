import type { Metadata } from "next";
import Link from "next/link";
import { ExpiryText, StockStatusBadge } from "@/components/inventory/stock-badges";
import { cn } from "@/lib/cn";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { formatDateTime, formatNumber, plural } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { getExpiryState } from "@/modules/inventory/expiry";
import {
  listDecidedReleaseRequests,
  listPendingReleaseRequests,
} from "@/modules/inventory/release-queries";
import { mapUrl } from "@/modules/warehouse/map-url";
import { DecideReleaseForm } from "./decide-form";

export const metadata: Metadata = { title: "Liberações" };

export default async function ReleasesPage() {
  await requirePermission("status:approve");
  const [pending, decided] = await Promise.all([
    listPendingReleaseRequests(),
    listDecidedReleaseRequests(),
  ]);

  return (
    <>
      <PageHeader
        title="Liberações"
        description={
          pending.length > 0
            ? `${plural(pending.length, "pedido aguarda", "pedidos aguardam")} a sua decisão.`
            : "Pedidos da equipe para liberar lotes em quarentena ou bloqueados."
        }
      />

      <Panel title="Aguardando decisão">
        {pending.length === 0 ? (
          <EmptyState title="Nenhum pedido aguardando">
            Quando alguém pedir a liberação de um lote retido, o pedido aparece aqui.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {pending.map((request) => (
              <li key={request.id} className="px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{request.medicationName}</p>
                    <p className="tabular text-xs text-steel">
                      {request.medicationCode} · lote {request.batchNumber} ·{" "}
                      {formatNumber(request.quantity)} unidades
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <Link
                        href={mapUrl.position(request.positionCode)}
                        className="font-signage tabular rounded-[var(--radius-slot)] bg-floor px-2 py-0.5 font-bold text-ink"
                      >
                        {request.positionCode}
                      </Link>
                      {request.positionSector && (
                        <span className="text-xs font-semibold uppercase tracking-wide text-steel">
                          {request.positionSector}
                        </span>
                      )}
                      {/*
                       * De onde vai para onde: quem decide precisa ver o efeito
                       * de aprovar, não só a situação de agora. A janela de
                       * mudar situação já mostra assim; aqui faltava.
                       */}
                      <span className="inline-flex items-center gap-1.5">
                        <StockStatusBadge status={request.currentStatus} />
                        <span aria-hidden="true" className="text-steel">
                          →
                        </span>
                        <span className="sr-only">passa a</span>
                        <StockStatusBadge status="AVAILABLE" />
                      </span>
                      <ExpiryText
                        date={request.expiryDate}
                        state={getExpiryState(request.expiryDate)}
                        inline
                      />
                    </p>
                  </div>
                  {/*
                   * No celular isto fica abaixo do lote, e quebrar em duas
                   * linhas só gasta altura: vai tudo numa linha, separado por
                   * traço. No computador o bloco volta a ser coluna à direita,
                   * onde a data embaixo do nome cabe bem.
                   */}
                  <p className="tabular shrink-0 text-xs text-steel sm:text-right">
                    Pedido por <span className="font-semibold text-ink">{request.requestedBy}</span>
                    <span className="sm:hidden"> - </span>
                    <span className="sm:block">{formatDateTime(request.createdAt)}</span>
                  </p>
                </div>

                <blockquote className="mt-3 rounded-[var(--radius-panel)] border-l-4 border-signal bg-floor px-4 py-2.5 text-sm text-ink-soft">
                  {request.note}
                </blockquote>

                <DecideReleaseForm requestId={request.id} medicationName={request.medicationName} />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {decided.length > 0 && (
        <Panel title="Decididos recentemente" className="mt-6">
          <ul className="divide-y divide-line">
            {decided.map((request) => (
              <li
                key={request.id}
                className={cn(
                  // A barra colorida deixa o resultado legível de relance, sem ler.
                  "border-l-4 px-5 py-4",
                  request.status === "APPROVED" ? "border-stock" : "border-danger",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{request.medicationName}</p>
                    <p className="tabular text-xs text-steel">
                      lote {request.batchNumber} · {request.positionCode}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold",
                      request.status === "APPROVED"
                        ? "bg-stock-soft text-stock"
                        : "bg-danger-soft text-danger",
                    )}
                  >
                    {request.status === "APPROVED" ? "Aprovado" : "Recusado"}
                  </span>
                </div>

                {(request.note || request.decisionNote) && (
                  <div className="mt-2.5 border-l-2 border-line pl-3 text-sm text-steel">
                    {request.note && <p>{request.note}</p>}
                    {request.decisionNote && (
                      <p className="mt-0.5">
                        <span className="font-semibold text-ink">Decisão:</span>{" "}
                        {request.decisionNote}
                      </p>
                    )}
                  </div>
                )}

                {/*
                 * Pedido e decisão numa frase só, na ordem em que aconteceram.
                 * Antes eram duas linhas empilhadas à direita, com o mesmo peso
                 * do resto — o olho não tinha por onde começar.
                 */}
                <p className="tabular mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-steel">
                  <span>
                    <span className="font-semibold text-ink">{request.requestedBy}</span> pediu em{" "}
                    {formatDateTime(request.createdAt)}
                  </span>
                  <span aria-hidden="true" className="text-line">
                    →
                  </span>
                  <span>
                    <span className="font-semibold text-ink">{request.decidedBy ?? "—"}</span>{" "}
                    {request.status === "APPROVED" ? "aprovou" : "recusou"}
                    {request.decidedAt ? ` em ${formatDateTime(request.decidedAt)}` : ""}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
