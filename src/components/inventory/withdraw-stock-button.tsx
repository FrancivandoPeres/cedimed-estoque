"use client";

import { vibrarQueSalvou } from "@/components/shell/salvo";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { ExpiryText, StockStatusBadge } from "@/components/inventory/stock-badges";
import { STOCK_STATUS_DESCRIPTIONS } from "@/modules/inventory/labels";
import { Button, buttonClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { formatNumber, plural } from "@/lib/format";
import { type WithdrawStockState, withdrawStockAction } from "@/modules/inventory/actions";
import type { StockLine } from "@/modules/inventory/queries";
import { janela, JANELA_CONTEUDO_ROLAVEL } from "@/components/ui/janela";

interface Props {
  medicationId: string;
  medicationName: string;
  medicationCode: string;
  /** Posição clicada na lista: vem marcada por padrão. */
  preferredStockItemId?: string;
  className?: string;
  /**
   * `link` (padrão) é o "Saída" de texto das listas, ao lado de Situação e
   * Excluir. `botao` é o botão cheio, para quando a saída é a ação principal
   * do cartão — como no resultado da pesquisa.
   */
  aparencia?: "link" | "botao";
}

function ExitIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-4 shrink-0"
    >
      {/* Caixa com seta saindo. */}
      <path d="M13 4H5v16h8" />
      <path d="M18 12H9" />
      <path d="m15 8 4 4-4 4" />
    </svg>
  );
}

/**
 * Saída (separação) de um medicamento. Mostra todas as posições que têm estoque
 * dele; o usuário escolhe manualmente de qual (ou de quais) retirar.
 */
export function WithdrawStockButton({ className, aparencia = "link", ...props }: Props) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const shouldRefresh = useRef(false);

  function handleClose() {
    setIsOpen(false);
    if (shouldRefresh.current) {
      shouldRefresh.current = false;
      // Atualiza a lista (e o mapa) com os novos saldos.
      router.refresh();
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          dialogRef.current?.showModal();
        }}
        title={`Registrar saída de ${props.medicationName}`}
        className={
          aparencia === "botao"
            ? buttonClasses("primary", cn("whitespace-nowrap", className))
            : cn(
                // 44px de altura no celular: aqui "Saída" fica a um dedo de "Excluir".
                "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap font-semibold text-ink underline-offset-4 hover:underline lg:min-h-0",
                className,
              )
        }
      >
        <ExitIcon />
        {aparencia === "botao" ? "Dar saída" : "Saída"}
        <span className="sr-only">de {props.medicationName}</span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={`saida-${props.medicationId}`}
        onClose={handleClose}
        className={janela("3xl")}
      >
        {isOpen && (
          <WithdrawForm
            {...props}
            onDone={() => {
              shouldRefresh.current = true;
            }}
            onClose={() => dialogRef.current?.close()}
          />
        )}
      </dialog>
    </>
  );
}

function WithdrawForm({
  medicationId,
  medicationName,
  medicationCode,
  preferredStockItemId,
  onDone,
  onClose,
}: Props & { onDone: () => void; onClose: () => void }) {
  const [lines, setLines] = useState<StockLine[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [state, action, pending] = useActionState<WithdrawStockState, FormData>(
    withdrawStockAction,
    undefined,
  );
  const success = state?.success;

  // Posições com estoque deste medicamento, sempre atualizadas ao abrir.
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/medicamentos/${medicationId}/estoque`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { lines: StockLine[] }) => setLines(data.lines))
      .catch((e) => {
        if ((e as Error).name !== "AbortError") setLoadError(true);
      });
    return () => controller.abort();
  }, [medicationId]);

  useEffect(() => {
    if (success) {
      vibrarQueSalvou();
      onDone();
    }
  }, [success, onDone]);

  // Só lote disponível pode sair; quarentena e bloqueado ficam retidos.
  const available = (lines ?? []).filter((line) => line.status === "AVAILABLE");
  const held = (lines ?? []).filter((line) => line.status !== "AVAILABLE");
  const nothingAvailable = lines !== null && lines.length > 0 && available.length === 0;

  // Campo preenchido conta como intenção: 0 e valores inválidos viram erro, não silêncio.
  const entries = available
    .filter((line) => (amounts[line.stockItemId] ?? "") !== "")
    .map((line) => ({ line, requested: Number(amounts[line.stockItemId]) }));

  const invalid = entries.filter(
    ({ line, requested }) =>
      !Number.isInteger(requested) || requested <= 0 || requested > line.quantity,
  );
  const total = entries.reduce((sum, { requested }) => sum + requested, 0);
  const canSubmit = entries.length > 0 && invalid.length === 0;

  const payload = JSON.stringify(
    entries.map(({ line, requested }) => ({ stockItemId: line.stockItemId, quantity: requested })),
  );

  const clientError = invalid.length
    ? invalid[0].requested > invalid[0].line.quantity
      ? `A quantidade informada é maior que o estoque disponível na posição ${invalid[0].line.location.positionCode}.`
      : "Informe um número inteiro maior que zero."
    : null;

  return (
    <form action={action} className={`flex ${JANELA_CONTEUDO_ROLAVEL} flex-col`}>
      <input type="hidden" name="lines" value={payload} />

      <header className="border-b border-line px-6 pb-4 pt-6">
        <h2 id={`saida-${medicationId}`} className="font-signage text-2xl font-bold">
          Registrar saída
        </h2>
        <p className="mt-1">
          <span className="font-semibold">{medicationName}</span>
          <span className="tabular text-sm text-steel"> — código {medicationCode}</span>
        </p>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
        {success ? (
          <>
            <p
              role="status"
              className="rounded-[var(--radius-panel)] border border-stock/30 bg-stock-soft px-4 py-3 text-sm font-semibold text-stock"
            >
              Saída registrada com sucesso. {formatNumber(success.quantity)} unidades foram retiradas
              do estoque.
            </p>
            <ul className="tabular mt-3 divide-y divide-line rounded-[var(--radius-panel)] border border-line text-sm">
              {success.lines.map((line) => (
                <li key={line.stockItemId} className="flex flex-wrap justify-between gap-2 px-4 py-2.5">
                  <span>
                    <span className="font-signage font-bold">{line.positionCode}</span>
                    <span className="text-steel"> lote {line.batchNumber}</span>
                  </span>
                  <span>
                    <span className="font-semibold">−{formatNumber(line.quantity)}</span>
                    <span className="text-steel">
                      {" "}
                      ({formatNumber(line.quantityBefore)} → {formatNumber(line.quantityAfter)})
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : loadError ? (
          <p role="alert" className="text-sm text-danger">
            Não foi possível carregar as posições. Feche e tente de novo.
          </p>
        ) : !lines ? (
          <p className="py-6 text-center text-steel" aria-live="polite">
            Carregando posições…
          </p>
        ) : lines.length === 0 ? (
          <p className="py-6 text-center text-steel">
            Este medicamento não tem estoque em nenhuma posição.
          </p>
        ) : nothingAvailable ? (
          // Nada liberado: o aviso ocupa o lugar do formulário, no meio da tela.
          <div role="alert" className="px-2 py-8 text-center">
            <p className="mx-auto flex size-12 items-center justify-center rounded-full bg-danger-soft text-2xl font-bold text-danger">
              !
            </p>
            <h3 className="font-signage mt-3 text-xl font-bold">
              Este medicamento não pode ter saída
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-ink-soft">
              Nenhum lote está disponível para separação. Verifique a situação do lote antes de
              retirar.
            </p>
            <ul className="mx-auto mt-4 max-w-md space-y-2 text-left">
              {held.map((line) => (
                <li
                  key={line.stockItemId}
                  className="rounded-[var(--radius-panel)] border border-line px-3 py-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-signage tabular font-bold">
                      {line.location.positionCode}
                      <span className="tabular ml-2 text-xs font-normal text-steel">
                        lote {line.batchNumber}, {formatNumber(line.quantity)} unidades
                      </span>
                    </span>
                    <StockStatusBadge status={line.status} />
                  </div>
                  <p className="mt-1 text-xs text-steel">
                    {STOCK_STATUS_DESCRIPTIONS[line.status]}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <p className="mb-2 text-sm text-steel">
              Escolha de qual posição retirar. É possível usar mais de uma na mesma saída.
            </p>
            {/* Celular: cada posição vira um cartão com o seu campo de quantidade. */}
            <ul className="space-y-2 md:hidden">
              {available.map((line) => {
                const value = amounts[line.stockItemId] ?? "";
                const requested = Number(value);
                const lineInvalid =
                  value !== "" &&
                  (!Number.isInteger(requested) || requested <= 0 || requested > line.quantity);
                return (
                  <li
                    key={line.stockItemId}
                    className={cn(
                      "rounded-[var(--radius-panel)] border border-line p-3",
                      line.stockItemId === preferredStockItemId && "bg-signal-soft/60",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="font-signage tabular block font-bold">
                          {line.location.positionCode}
                        </span>
                        <span className="block text-xs text-steel">
                          Corredor {line.location.corridor}, Andar {line.location.level}, lote{" "}
                          {line.batchNumber}
                        </span>
                        <span className="mt-1 block text-xs">
                          <ExpiryText date={line.expiryDate} state={line.expiry} inline />
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-xs text-steel">Disponível</span>
                        <span className="tabular block font-semibold">
                          {formatNumber(line.quantity)}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <label
                        htmlFor={`qtd-m-${line.stockItemId}`}
                        className="text-sm font-semibold"
                      >
                        Retirar
                      </label>
                      <input
                        id={`qtd-m-${line.stockItemId}`}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={line.quantity}
                        step={1}
                        placeholder="0"
                        value={value}
                        onChange={(e) =>
                          setAmounts((prev) => ({ ...prev, [line.stockItemId]: e.target.value }))
                        }
                        aria-invalid={lineInvalid}
                        className={`${inputClasses} tabular h-11 w-28`}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="relative hidden overflow-x-auto rounded-[var(--radius-panel)] border border-line md:block">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="border-b border-line bg-floor text-steel">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Localização</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Lote</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Validade</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">Disponível</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Retirar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {available.map((line) => {
                    const value = amounts[line.stockItemId] ?? "";
                    const requested = Number(value);
                    const lineInvalid =
                      value !== "" &&
                      (!Number.isInteger(requested) || requested <= 0 || requested > line.quantity);
                    return (
                      <tr
                        key={line.stockItemId}
                        className={cn(
                          "align-middle",
                          line.stockItemId === preferredStockItemId && "bg-signal-soft/60",
                        )}
                      >
                        <td className="px-4 py-2.5">
                          <span className="font-signage tabular block font-bold">
                            {line.location.positionCode}
                          </span>
                          <span className="block text-xs text-steel">
                            Corredor {line.location.corridor}, Andar {line.location.level}
                          </span>
                        </td>
                        <td className="tabular px-3 py-2.5">{line.batchNumber}</td>
                        <td className="px-3 py-2.5">
                          <ExpiryText date={line.expiryDate} state={line.expiry} inline />
                        </td>
                        <td className="tabular px-3 py-2.5 text-right font-semibold">
                          {formatNumber(line.quantity)}
                        </td>
                        <td className="px-4 py-2.5">
                          <label htmlFor={`qtd-${line.stockItemId}`} className="sr-only">
                            Quantidade a retirar de {line.location.positionCode}
                          </label>
                          <input
                            id={`qtd-${line.stockItemId}`}
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={line.quantity}
                            step={1}
                            placeholder="0"
                            value={value}
                            autoFocus={line.stockItemId === preferredStockItemId}
                            onChange={(e) =>
                              setAmounts((prev) => ({ ...prev, [line.stockItemId]: e.target.value }))
                            }
                            aria-invalid={lineInvalid}
                            className={`${inputClasses} tabular h-10 w-24`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {held.length > 0 && (
              <div className="mt-4 rounded-[var(--radius-panel)] border border-line bg-floor/60 p-3">
                <p className="text-sm font-semibold text-ink">
                  {plural(held.length, "posição retida", "posições retidas")}: não pode sair
                </p>
                <ul className="mt-2 space-y-1.5">
                  {held.map((line) => (
                    <li key={line.stockItemId} className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-signage tabular font-bold">
                        {line.location.positionCode}
                      </span>
                      <span className="tabular text-xs text-steel">
                        lote {line.batchNumber}, {formatNumber(line.quantity)} unidades
                      </span>
                      <StockStatusBadge status={line.status} />
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-steel">
                  Verifique a situação do lote antes de separar.
                </p>
              </div>
            )}

            <div className="mt-4">
              <label htmlFor={`obs-${medicationId}`} className="mb-1.5 block text-sm font-semibold">
                Observação <span className="font-normal text-steel">(opcional)</span>
              </label>
              <input
                id={`obs-${medicationId}`}
                name="reason"
                type="text"
                maxLength={200}
                placeholder="Ex.: separação para o setor de enfermagem"
                className={inputClasses}
              />
            </div>
          </>
        )}
      </div>

      <footer className="border-t border-line px-6 py-4">
        {nothingAvailable && !success ? (
          <div className="flex justify-end">
            <Button type="button" onClick={onClose}>
              Fechar
            </Button>
          </div>
        ) : success ? (
          <div className="flex justify-end">
            <Button type="button" onClick={onClose}>
              Concluir
            </Button>
          </div>
        ) : (
          <>
            <p className="mb-3 text-sm" aria-live="polite">
              {clientError || state?.error ? (
                <span role="alert" className="text-danger">
                  {clientError ?? state?.error}
                </span>
              ) : canSubmit ? (
                <span className="text-ink-soft">
                  Confirmar saída de <span className="font-semibold">{formatNumber(total)}</span>{" "}
                  unidades de {medicationName}
                  {entries.length === 1
                    ? ` da posição ${entries[0].line.location.positionCode}?`
                    : ` de ${plural(entries.length, "posição", "posições")}?`}
                </span>
              ) : (
                <span className="text-steel">Informe a quantidade em pelo menos uma posição.</span>
              )}
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
                Cancelar
              </Button>
              <Button type="submit" disabled={pending || !canSubmit}>
                {pending ? "Registrando…" : "Confirmar saída"}
              </Button>
            </div>
          </>
        )}
      </footer>
    </form>
  );
}
