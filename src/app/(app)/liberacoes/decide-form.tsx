"use client";

import { vibrarQueSalvou } from "@/components/shell/salvo";
import { useActionState, useRef } from "react";
import {
  ConfirmarSenhaDialog,
  useConfirmacaoDeSenha,
} from "@/components/shell/confirmar-senha-dialog";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { decideReleaseAction, type StatusActionState } from "@/modules/inventory/status-actions";
import { NOTE_MAX } from "@/modules/inventory/stock-status";

/** Aprovar (liberando o lote) ou recusar, com observação opcional da decisão. */
export function DecideReleaseForm({
  requestId,
  medicationName,
}: {
  requestId: string;
  medicationName: string;
}) {
  const [state, action, pending] = useActionState<StatusActionState, FormData>(
    async (anterior, dados) => {
      const resultado = await decideReleaseAction(anterior, dados);
      if (resultado?.message) vibrarQueSalvou();
      return resultado;
    },
    undefined,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const senha = useConfirmacaoDeSenha(state, formRef);

  if (state?.message) {
    return (
      <p
        role="status"
        className="mt-3 rounded-[var(--radius-panel)] border border-stock/30 bg-stock-soft px-4 py-2.5 text-sm font-semibold text-stock"
      >
        {state.message}
      </p>
    );
  }

  return (
    <>
    <form ref={formRef} action={action} className="mt-3 flex flex-wrap items-end gap-3">
      <input type="hidden" name="requestId" value={requestId} />
      <div className="min-w-56 flex-1">
        <label htmlFor={`decisao-${requestId}`} className="mb-1 block text-xs text-steel">
          Observação da decisão (opcional)
        </label>
        <input
          id={`decisao-${requestId}`}
          name="note"
          type="text"
          maxLength={NOTE_MAX}
          placeholder="Ex.: laudo conferido com a qualidade"
          className={inputClasses}
        />
      </div>
      <div className="flex gap-2">
        <Button
          type="submit"
          name="decision"
          value="REJECT"
          variant="secondary"
          disabled={pending}
        >
          Recusar
        </Button>
        <Button type="submit" name="decision" value="APPROVE" disabled={pending}>
          {pending ? "Registrando…" : "Aprovar e liberar"}
          <span className="sr-only"> {medicationName}</span>
        </Button>
      </div>
      {state?.error && (
        <p role="alert" className="w-full text-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
    <ConfirmarSenhaDialog
      aberta={senha.aberta}
      onConfirmado={senha.confirmado}
      onFechar={senha.fechar}
    />
    </>
  );
}
