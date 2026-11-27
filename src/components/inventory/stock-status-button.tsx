"use client";

import { vibrarQueSalvou } from "@/components/shell/salvo";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  ConfirmarSenhaDialog,
  useConfirmacaoDeSenha,
} from "@/components/shell/confirmar-senha-dialog";
import { StockStatusBadge } from "@/components/inventory/stock-badges";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import type { StockItemStatus } from "@/db/schema";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import {
  changeStockStatusAction,
  requestReleaseAction,
  type StatusActionState,
} from "@/modules/inventory/status-actions";
import { STOCK_STATUS_DESCRIPTIONS, STOCK_STATUS_LABELS } from "@/modules/inventory/labels";
import { NOTE_MAX } from "@/modules/inventory/stock-status";
import { janela } from "@/components/ui/janela";

interface Props {
  stockItemId: string;
  medicationName: string;
  batchNumber: string;
  positionCode: string;
  status: StockItemStatus;
  /** true = pode liberar direto (gerente, administrador, proprietário). */
  canApprove: boolean;
  /** Já existe pedido aguardando decisão. */
  pendingRequest: { requestedBy: string; createdAt: Date } | null;
  className?: string;
}

/** Mudar a situação do lote: reter, liberar ou pedir liberação — sempre com motivo. */
export function StockStatusButton({ className, ...props }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          dialogRef.current?.showModal();
        }}
        title={`Mudar a situação do lote ${props.batchNumber} em ${props.positionCode}`}
        className={cn(
          "inline-flex min-h-11 items-center whitespace-nowrap font-semibold text-ink underline-offset-4 hover:underline lg:min-h-0",
          className,
        )}
      >
        Situação
        <span className="sr-only">
          {" "}
          do lote {props.batchNumber} em {props.positionCode}
        </span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={`situacao-${props.stockItemId}`}
        onClose={() => setIsOpen(false)}
        className={janela("lg")}
      >
        {isOpen && <StatusForm {...props} onClose={() => dialogRef.current?.close()} />}
      </dialog>
    </>
  );
}

function StatusForm({
  stockItemId,
  medicationName,
  batchNumber,
  positionCode,
  status,
  canApprove,
  pendingRequest,
  onClose,
}: Props & { onClose: () => void }) {
  const isAvailable = status === "AVAILABLE";
  // Quem não pode aprovar não libera: envia pedido.
  const asksApproval = !isAvailable && !canApprove;

  const [target, setTarget] = useState<StockItemStatus>(isAvailable ? "QUARANTINE" : "AVAILABLE");
  const [state, action, pending] = useActionState<StatusActionState, FormData>(
    asksApproval ? requestReleaseAction : changeStockStatusAction,
    undefined,
  );

  // Deu certo: fecha e a tela já volta com a situação nova.
  useEffect(() => {
    if (state?.message) {
      vibrarQueSalvou();
      const timer = setTimeout(onClose, 1600);
      return () => clearTimeout(timer);
    }
  }, [state, onClose]);

  const options: StockItemStatus[] = isAvailable ? ["QUARANTINE", "BLOCKED"] : ["AVAILABLE"];

  const formRef = useRef<HTMLFormElement>(null);
  const senha = useConfirmacaoDeSenha(state, formRef);

  return (
    <>
    <form ref={formRef} action={action} className="p-6">
      <input type="hidden" name="stockItemId" value={stockItemId} />
      {!asksApproval && <input type="hidden" name="toStatus" value={target} />}

      <h2 id={`situacao-${stockItemId}`} className="font-signage text-2xl font-bold">
        {asksApproval ? "Pedir liberação do lote" : "Mudar a situação do lote"}
      </h2>
      <p className="mt-1 text-sm">
        <span className="font-semibold">{medicationName}</span>
        <span className="tabular text-steel">
          {" "}
          — lote {batchNumber}, em {positionCode}
        </span>
      </p>

      <p className="mt-3 flex items-center gap-2 text-sm text-steel">
        Situação agora: <StockStatusBadge status={status} />
      </p>

      {state?.message ? (
        <p
          role="status"
          className="mt-4 rounded-[var(--radius-panel)] border border-stock/30 bg-stock-soft px-4 py-3 text-sm font-semibold text-stock"
        >
          {state.message}
        </p>
      ) : pendingRequest ? (
        <div className="mt-4 rounded-[var(--radius-panel)] border border-line bg-floor px-4 py-3 text-sm">
          <p className="font-semibold text-ink">Já existe um pedido aguardando aprovação</p>
          <p className="mt-1 text-steel">
            Pedido por {pendingRequest.requestedBy} em {formatDateTime(pendingRequest.createdAt)}.
            {canApprove
              ? " Você pode aprovar na tela de Liberações."
              : " Assim que um supervisor aprovar, o lote fica disponível."}
          </p>
        </div>
      ) : (
        <>
          {!asksApproval && (
            <fieldset className="mt-4">
              <legend className="mb-1.5 text-sm font-semibold">Nova situação</legend>
              <div className="space-y-2">
                {options.map((option) => (
                  <label
                    key={option}
                    className="flex cursor-pointer gap-2.5 rounded-[var(--radius-panel)] border border-line p-3 hover:border-steel has-checked:border-ink has-checked:bg-signal-soft/40"
                  >
                    <input
                      type="radio"
                      name="novaSituacao"
                      value={option}
                      checked={target === option}
                      onChange={() => setTarget(option)}
                      className="mt-0.5 size-4 shrink-0 accent-ink"
                    />
                    <span>
                      <span className="block text-sm font-semibold">
                        {STOCK_STATUS_LABELS[option]}
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-steel">
                        {STOCK_STATUS_DESCRIPTIONS[option]}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <div className="mt-4">
            <label htmlFor={`nota-${stockItemId}`} className="mb-1.5 block text-sm font-semibold">
              Motivo <span className="font-normal text-steel">(obrigatório)</span>
            </label>
            <textarea
              id={`nota-${stockItemId}`}
              name="note"
              rows={3}
              required
              maxLength={NOTE_MAX}
              autoFocus
              placeholder={
                asksApproval || target === "AVAILABLE"
                  ? "Ex.: laudo do fornecedor conferido, lote liberado pela qualidade"
                  : "Ex.: aguardando laudo do fornecedor"
              }
              className={`${inputClasses} h-auto py-2`}
            />
            <p className="mt-1 text-xs text-steel">
              {asksApproval
                ? "O motivo vai para o supervisor aprovar e fica registrado no histórico."
                : "Fica registrado no histórico de movimentações, com o seu nome e a data."}
            </p>
          </div>

          {state?.error && (
            <p role="alert" className="mt-3 text-sm text-danger">
              {state.error}
            </p>
          )}
        </>
      )}

      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
          {state?.message || pendingRequest ? "Fechar" : "Cancelar"}
        </Button>
        {!state?.message && !pendingRequest && (
          <Button type="submit" disabled={pending}>
            {pending
              ? "Enviando…"
              : asksApproval
                ? "Enviar pedido"
                : target === "AVAILABLE"
                  ? "Liberar lote"
                  : "Salvar situação"}
          </Button>
        )}
      </div>
    </form>
    <ConfirmarSenhaDialog
      aberta={senha.aberta}
      onConfirmado={senha.confirmado}
      onFechar={senha.fechar}
    />
    </>
  );
}
