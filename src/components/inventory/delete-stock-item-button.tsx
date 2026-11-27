"use client";

import { avisarQueSalvou } from "@/components/shell/salvo";
import { useActionState, useRef } from "react";
import {
  ConfirmarSenhaDialog,
  useConfirmacaoDeSenha,
} from "@/components/shell/confirmar-senha-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { type DeleteStockItemState, deleteStockItemAction } from "@/modules/inventory/actions";
import { janela } from "@/components/ui/janela";

interface Props {
  stockItemId: string;
  medicationName: string;
  batchNumber: string;
  quantity: number;
  positionCode: string;
  className?: string;
}

/** Exclusão com confirmação: mostra exatamente o que sai do estoque antes de apagar. */
export function DeleteStockItemButton({
  stockItemId,
  medicationName,
  batchNumber,
  quantity,
  positionCode,
  className,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState<DeleteStockItemState, FormData>(
    async (anterior, dados) => {
      const resultado = await deleteStockItemAction(anterior, dados);
      // Excluiu: a linha sai da lista e leva esta janela junto, sem dizer
      // nada. A faixa de "salvo" mora no layout e sobrevive a isso.
      if (!resultado?.error) avisarQueSalvou(`Registro excluído: ${medicationName}, lote ${batchNumber}.`);
      return resultado;
    },
    undefined,
  );
  const titleId = `excluir-${stockItemId}`;

  const formRef = useRef<HTMLFormElement>(null);
  const senha = useConfirmacaoDeSenha(state, formRef);

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        className={cn(
          "inline-flex min-h-11 items-center whitespace-nowrap font-semibold text-danger underline-offset-4 hover:underline lg:min-h-0",
          className,
        )}
      >
        Excluir
        <span className="sr-only">
          {" "}
          {medicationName}, lote {batchNumber}, em {positionCode}
        </span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className={janela("md")}
      >
        <form ref={formRef} action={action} className="p-6">
          <input type="hidden" name="stockItemId" value={stockItemId} />
          <h2 id={titleId} className="font-signage text-2xl font-bold">
            Excluir registro?
          </h2>
          <p className="mt-2 text-base font-normal text-ink-soft">
            <strong className="font-semibold text-ink">{medicationName}</strong>, lote{" "}
            <span className="tabular">{batchNumber}</span>, com{" "}
            <span className="tabular">{formatNumber(quantity)}</span> unidades em{" "}
            <span className="tabular whitespace-nowrap font-semibold text-ink">{positionCode}</span> sairá do estoque.
          </p>
          <p className="mt-2 text-sm font-normal text-steel">
            A exclusão fica registrada no histórico de movimentações.
          </p>

          {state?.error && (
            <p role="alert" className="mt-4 rounded-[var(--radius-slot)] bg-danger-soft px-3 py-2 text-sm text-danger">
              {state.error}
            </p>
          )}

          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => dialogRef.current?.close()}
              disabled={pending}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="danger" disabled={pending} autoFocus>
              {pending ? "Excluindo…" : "Excluir registro"}
            </Button>
          </div>
        </form>
        <ConfirmarSenhaDialog
          aberta={senha.aberta}
          onConfirmado={senha.confirmado}
          onFechar={senha.fechar}
        />
      </dialog>
    </>
  );
}
