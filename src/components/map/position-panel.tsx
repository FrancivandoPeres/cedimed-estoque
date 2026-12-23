import { DeleteStockItemButton } from "@/components/inventory/delete-stock-item-button";
import { StockStatusButton } from "@/components/inventory/stock-status-button";
import { ExpiryBadge, ExpiryText, SituacaoDoLote } from "@/components/inventory/stock-badges";
import { WithdrawStockButton } from "@/components/inventory/withdraw-stock-button";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatNumber, plural } from "@/lib/format";
import { worstExpiryState } from "@/modules/inventory/expiry";
import type { PositionDetail, StockLineWithRelease } from "@/modules/inventory/queries";
import { formatCnpj } from "@/modules/suppliers/cnpj";
import { formatPositionLabel } from "@/modules/warehouse/position-code";

interface MedicationGroup {
  medicationId: string;
  name: string;
  code: string;
  units: number;
  lots: StockLineWithRelease[];
}

/** Agrupa os lotes por medicamento, preservando a ordem alfabética da consulta. */
function groupByMedication(items: StockLineWithRelease[]): MedicationGroup[] {
  const groups = new Map<string, MedicationGroup>();
  for (const item of items) {
    let group = groups.get(item.medicationId);
    if (!group) {
      group = {
        medicationId: item.medicationId,
        name: item.medicationName,
        code: item.medicationCode,
        units: 0,
        lots: [],
      };
      groups.set(item.medicationId, group);
    }
    group.units += item.quantity;
    group.lots.push(item);
  }
  return [...groups.values()];
}

/**
 * Os números da faixa do cabeçalho: corredor, andar, posição e os totais.
 *
 * `font-signage` é a mesma fonte do código da posição logo ao lado e das
 * etiquetas do galpão — número que se lê de longe, e não texto corrido.
 * `tabular` mantém os algarismos da mesma largura, para 775 e 1.479 não
 * dançarem de lugar quando a tela troca de posição.
 */
const NUMERO_DA_FAIXA = "font-signage tabular mt-0.5 block text-2xl font-bold leading-none text-ink";

/**
 * Detalhamento da posição: localização e medicamentos guardados, em ordem alfabética.
 * Cada medicamento aparece uma vez, com os seus lotes listados abaixo.
 */
export function PositionPanel({
  detail,
  highlightItemId,
  canWrite,
  canDelete,
  canWithdraw,
  canChangeStatus,
  canApproveStatus,
  className,
}: {
  detail: PositionDetail;
  highlightItemId?: string;
  canWrite: boolean;
  canDelete: boolean;
  canWithdraw: boolean;
  canChangeStatus: boolean;
  canApproveStatus: boolean;
  className?: string;
}) {
  const groups = groupByMedication(detail.items);
  const units = groups.reduce((sum, g) => sum + g.units, 0);

  return (
    <section
      aria-labelledby="posicao-titulo"
      className={cn(
        "animate-zoom-in rounded-[var(--radius-panel)] border border-line bg-surface",
        className,
      )}
    >
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 border-b border-line px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-end gap-x-10 gap-y-3">
          <div>
            <p className="text-sm text-steel">Posição</p>
            <h2 id="posicao-titulo" className="font-signage tabular text-4xl font-bold leading-none">
              {detail.code}
            </h2>
            {detail.sector && (
              <p className="mt-1 text-sm font-semibold uppercase tracking-wide text-ink-soft">
                {detail.sector}
              </p>
            )}
          </div>
          {/*
            O rótulo tinha 14px e o número 16px: quase o mesmo tamanho, e por
            isso nada se destacava — a faixa inteira parecia miúda. O número é
            o dado; o rótulo só diz de que ele é. Agora o número vem na fonte
            de sinalização, do tamanho que se lê de longe, e o rótulo fica
            discreto por cima dele.
          */}
          <dl className="flex gap-x-9 gap-y-3 text-sm">
            <div>
              <dt className="text-steel">Corredor</dt>
              <dd className={NUMERO_DA_FAIXA}>{detail.corridor}</dd>
            </div>
            <div>
              <dt className="text-steel">Andar</dt>
              <dd className={NUMERO_DA_FAIXA}>{detail.level}</dd>
            </div>
            <div>
              <dt className="text-steel">Posição</dt>
              <dd className={NUMERO_DA_FAIXA}>{formatPositionLabel(detail.number)}</dd>
            </div>
          </dl>
          {groups.length > 0 && (
            <dl className="flex gap-x-9 gap-y-3 border-line text-sm sm:border-l sm:pl-9">
              <div>
                <dt className="text-steel">Medicamentos</dt>
                <dd className={NUMERO_DA_FAIXA}>{groups.length}</dd>
              </div>
              <div>
                <dt className="text-steel">Lotes</dt>
                <dd className={NUMERO_DA_FAIXA}>{detail.items.length}</dd>
              </div>
              <div>
                <dt className="text-steel">Unidades</dt>
                <dd className={NUMERO_DA_FAIXA}>{formatNumber(units)}</dd>
              </div>
            </dl>
          )}
        </div>

        {canWrite && detail.status === "ACTIVE" && (
          <ButtonLink
            href={`/medicamentos/novo?posicao=${encodeURIComponent(detail.code)}`}
            variant="secondary"
          >
            Cadastrar nesta posição
          </ButtonLink>
        )}
      </header>

      {detail.status !== "ACTIVE" && (
        <p className="border-b border-line bg-floor-deep px-6 py-2 text-sm font-semibold text-ink-soft">
          Posição bloqueada para novas entradas.
        </p>
      )}

      {groups.length === 0 ? (
        <p className="px-6 py-8 text-center text-steel">Esta posição está livre.</p>
      ) : (
        <>
          {/* Celular: medicamento e seus lotes em cartões, sem rolagem lateral. */}
          <div className="divide-y divide-line md:hidden">
            {groups.map((group) => (
              <section key={group.medicationId} className="px-4 py-3.5">
                <p className="font-semibold text-ink">{group.name}</p>
                <p className="tabular flex flex-wrap items-center gap-x-2 text-xs text-steel">
                  <span>Código {group.code}</span>
                  <span>
                    {plural(group.lots.length, "lote", "lotes")}, {formatNumber(group.units)} unidades
                  </span>
                  {group.lots.length > 1 && (
                    <ExpiryBadge state={worstExpiryState(group.lots.map((l) => l.expiry))} />
                  )}
                </p>

                <ul className="mt-2 space-y-2">
                  {group.lots.map((lot) => (
                    <li
                      key={lot.stockItemId}
                      className={cn(
                        "rounded-[var(--radius-panel)] border border-line px-3 py-2.5",
                        lot.stockItemId === highlightItemId && "bg-signal-soft",
                      )}
                    >
                      <dl className="tabular grid grid-cols-3 gap-2 text-sm">
                        <div>
                          <dt className="text-xs text-steel">Lote</dt>
                          <dd className="font-semibold">{lot.batchNumber}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-steel">Quantidade</dt>
                          <dd className="font-semibold">{formatNumber(lot.quantity)}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-steel">Validade</dt>
                          <dd>
                            <ExpiryText date={lot.expiryDate} state={lot.expiry} inline />
                          </dd>
                        </div>
                        {/*
                         * Linha inteira: espremido num terço da largura, nome de
                         * distribuidora vira "Farmácia Com…" e não serve para nada.
                         */}
                        {(lot.supplier || lot.invoice) && (
                          <div className="col-span-3 flex flex-wrap gap-x-6 gap-y-2">
                            {lot.supplier && (
                              <div>
                                <dt className="text-xs text-steel">Fornecedor</dt>
                                <dd className="text-sm">{lot.supplier.name}</dd>
                              </div>
                            )}
                            {lot.invoice && (
                              <div>
                                <dt className="text-xs text-steel">Nota</dt>
                                <dd className="text-sm">
                                  {lot.invoice.number} · série {lot.invoice.series}
                                </dd>
                              </div>
                            )}
                          </div>
                        )}
                      </dl>
                      {lot.notes && <p className="mt-1.5 text-xs text-steel">{lot.notes}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
                        <SituacaoDoLote status={lot.status} expiry={lot.expiry} />
                        {lot.pendingRelease && (
                          <span className="text-xs text-attention-ink">
                            Liberação pedida por {lot.pendingRelease.requestedBy}
                          </span>
                        )}
                        <span className="ml-auto flex items-center gap-5 text-sm">
                          {canWithdraw && lot.status === "AVAILABLE" && lot.expiry !== "EXPIRED" && (
                            <WithdrawStockButton
                              medicationId={lot.medicationId}
                              medicationName={lot.medicationName}
                              medicationCode={lot.medicationCode}
                              preferredStockItemId={lot.stockItemId}
                            />
                          )}
                          {canChangeStatus && (
                            <StockStatusButton
                              stockItemId={lot.stockItemId}
                              medicationName={lot.medicationName}
                              batchNumber={lot.batchNumber}
                              positionCode={detail.code}
                              status={lot.status}
                              canApprove={canApproveStatus}
                              pendingRequest={lot.pendingRelease}
                            />
                          )}
                          {canDelete && (
                            <DeleteStockItemButton
                              stockItemId={lot.stockItemId}
                              medicationName={lot.medicationName}
                              batchNumber={lot.batchNumber}
                              quantity={lot.quantity}
                              positionCode={detail.code}
                            />
                          )}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <div className="relative hidden overflow-x-auto md:block">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="border-b border-line bg-floor text-steel">
              <tr>
                <th scope="col" className="px-6 py-2.5 font-semibold">Lote</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Validade</th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">Quantidade</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Status</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Observações</th>
                <th scope="col" className="px-6 py-2.5">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            {groups.map((group) => (
              <tbody key={group.medicationId} className="border-b border-line last:border-b-0">
                <tr className="bg-floor/40">
                  <th scope="rowgroup" colSpan={6} className="px-6 pb-2 pt-3 text-left font-normal">
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-base font-semibold text-ink">{group.name}</span>
                      <span className="tabular text-xs text-steel">Código {group.code}</span>
                      <span className="tabular text-xs text-steel">
                        {plural(group.lots.length, "lote", "lotes")}, {formatNumber(group.units)}{" "}
                        unidades
                      </span>
                      {group.lots.length > 1 && (
                        <ExpiryBadge state={worstExpiryState(group.lots.map((l) => l.expiry))} />
                      )}
                    </span>
                  </th>
                </tr>
                {group.lots.map((lot) => (
                  <tr
                    key={lot.stockItemId}
                    className={cn("align-top", lot.stockItemId === highlightItemId && "bg-signal-soft")}
                  >
                    {/* O fornecedor é contexto do lote, não coluna própria: a tabela já tem seis. */}
                    <td className="tabular px-6 py-2.5 font-semibold">
                      {lot.batchNumber}
                      {lot.supplier && (
                        <span
                          title={formatCnpj(lot.supplier.cnpj)}
                          className="mt-0.5 block text-xs font-normal text-steel"
                        >
                          {lot.supplier.name}
                          {lot.invoice && ` · nota ${lot.invoice.number}, série ${lot.invoice.series}`}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <ExpiryText date={lot.expiryDate} state={lot.expiry} inline />
                    </td>
                    <td className="tabular px-4 py-2.5 text-right font-semibold">
                      {formatNumber(lot.quantity)}
                    </td>
                    <td className="px-4 py-2.5">
                      <SituacaoDoLote status={lot.status} expiry={lot.expiry} />
                        {lot.pendingRelease && (
                          <span className="text-xs text-attention-ink">
                            Liberação pedida por {lot.pendingRelease.requestedBy}
                          </span>
                        )}
                    </td>
                    <td className="max-w-56 px-4 py-2.5 text-ink-soft">{lot.notes ?? "—"}</td>
                    <td className="px-6 py-2.5">
                      <div className="flex justify-end gap-4">
                        {canWithdraw && lot.status === "AVAILABLE" && lot.expiry !== "EXPIRED" && (
                          <WithdrawStockButton
                            medicationId={lot.medicationId}
                            medicationName={lot.medicationName}
                            medicationCode={lot.medicationCode}
                            preferredStockItemId={lot.stockItemId}
                          />
                        )}
                        {canChangeStatus && (
                          <StockStatusButton
                            stockItemId={lot.stockItemId}
                            medicationName={lot.medicationName}
                            batchNumber={lot.batchNumber}
                            positionCode={detail.code}
                            status={lot.status}
                            canApprove={canApproveStatus}
                            pendingRequest={lot.pendingRelease}
                          />
                        )}
                        {canDelete && (
                        <DeleteStockItemButton
                          stockItemId={lot.stockItemId}
                          medicationName={lot.medicationName}
                          batchNumber={lot.batchNumber}
                          quantity={lot.quantity}
                          positionCode={detail.code}
                        />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
          </div>
        </>
      )}
    </section>
  );
}
