"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { avisarQueSalvou } from "@/components/shell/salvo";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { janela } from "@/components/ui/janela";
import { formatNumber } from "@/lib/format";
import {
  type AcaoPedidoState,
  cancelarPedidoAction,
  concluirPedidoAction,
  removerItemAction,
} from "@/modules/orders/actions";
import { REASON_MAX } from "@/modules/orders/order-schema";

/**
 * "Tirar" um item: pede confirmação ali mesmo, sem janela — é um item só, e
 * a confirmação em dois toques já impede o toque por engano.
 */
export function RemoverItem({ orderId, itemId, nome }: { orderId: string; itemId: string; nome: string }) {
  const [confirmando, setConfirmando] = useState(false);
  const [state, action, pending] = useActionState<AcaoPedidoState, FormData>(async (anterior, dados) => {
    const resultado = await removerItemAction(anterior, dados);
    if (resultado?.feito) avisarQueSalvou(`${nome} tirado do pedido.`);
    return resultado;
  }, undefined);

  if (!confirmando) {
    return (
      <button
        type="button"
        onClick={() => setConfirmando(true)}
        className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-danger underline-offset-4 hover:underline lg:min-h-0"
      >
        Tirar<span className="sr-only"> {nome} do pedido</span>
      </button>
    );
  }
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="itemId" value={itemId} />
      <span className="text-sm text-ink">Tirar do pedido?</span>
      <Button type="button" variant="secondary" onClick={() => setConfirmando(false)} disabled={pending}>
        Não
      </Button>
      <Button type="submit" variant="danger" disabled={pending}>
        {pending ? "Tirando…" : "Sim, tirar"}
      </Button>
      {state?.error && (
        <p role="alert" className="w-full text-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}

export interface ItemIncompleto {
  name: string;
  faltam: number;
}

/**
 * Os dois jeitos de fechar o pedido. Concluir só aparece depois de alguma
 * separação. Cancelar está sempre lá: o que já foi separado volta ao estoque.
 */
export function FecharPedido({
  orderId,
  numero,
  podeConcluir,
  separadas,
  incompletos,
}: {
  orderId: string;
  numero: number;
  podeConcluir: boolean;
  /** Unidades já separadas: ao cancelar, voltam ao estoque. */
  separadas: number;
  incompletos: ItemIncompleto[];
}) {
  const concluirRef = useRef<HTMLDialogElement>(null);
  const cancelarRef = useRef<HTMLDialogElement>(null);

  return (
    <div className="grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
      <Button type="button" variant="secondary" onClick={() => cancelarRef.current?.showModal()}>
        Cancelar pedido
      </Button>
      {podeConcluir && (
        <Button type="button" onClick={() => concluirRef.current?.showModal()}>
          Concluir pedido
        </Button>
      )}

      <dialog ref={concluirRef} aria-labelledby="concluir-titulo" className={janela("md")}>
        <Concluir orderId={orderId} numero={numero} incompletos={incompletos} onClose={() => concluirRef.current?.close()} />
      </dialog>
      <dialog ref={cancelarRef} aria-labelledby="cancelar-titulo" className={janela("md")}>
        <Cancelar orderId={orderId} numero={numero} separadas={separadas} onClose={() => cancelarRef.current?.close()} />
      </dialog>
    </div>
  );
}

function Concluir({
  orderId,
  numero,
  incompletos,
  onClose,
}: {
  orderId: string;
  numero: number;
  incompletos: ItemIncompleto[];
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<AcaoPedidoState, FormData>(concluirPedidoAction, undefined);
  useEffect(() => {
    if (state?.feito) {
      avisarQueSalvou(`Pedido nº ${numero} concluído.`);
      onClose();
    }
  }, [state, numero, onClose]);

  return (
    <form action={action} className="p-6">
      <input type="hidden" name="orderId" value={orderId} />
      <h2 id="concluir-titulo" className="font-signage text-2xl font-bold">
        Concluir o pedido nº {numero}?
      </h2>
      {incompletos.length === 0 ? (
        <p className="mt-2 text-ink-soft">Todos os itens foram separados. Depois de concluído, o pedido não muda mais.</p>
      ) : (
        <div className="mt-3 rounded-[var(--radius-panel)] border border-signal/50 bg-signal-soft/60 px-4 py-3 text-sm">
          <p className="font-semibold text-attention-ink">Ainda falta separar:</p>
          <ul className="mt-1 list-disc pl-5 text-ink">
            {incompletos.map((i) => (
              <li key={i.name}>
                {i.name} — {formatNumber(i.faltam)} unidades
              </li>
            ))}
          </ul>
          <p className="mt-2 text-ink-soft">Concluindo assim, fica registrado que esses itens não foram entregues completos.</p>
        </div>
      )}
      {state?.error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {state.error}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
          Voltar
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Concluindo…" : "Concluir pedido"}
        </Button>
      </div>
    </form>
  );
}

function Cancelar({
  orderId,
  numero,
  separadas,
  onClose,
}: {
  orderId: string;
  numero: number;
  separadas: number;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<AcaoPedidoState, FormData>(cancelarPedidoAction, undefined);
  useEffect(() => {
    if (state?.feito) {
      avisarQueSalvou(`Pedido nº ${numero} cancelado.`);
      onClose();
    }
  }, [state, numero, onClose]);

  return (
    <form action={action} className="p-6">
      <input type="hidden" name="orderId" value={orderId} />
      <h2 id="cancelar-titulo" className="font-signage text-2xl font-bold">
        Cancelar o pedido nº {numero}?
      </h2>
      {separadas > 0 ? (
        <p className="mt-3 rounded-[var(--radius-panel)] border border-stock/30 bg-stock-soft px-4 py-3 text-sm text-stock">
          <span className="font-semibold">
            {formatNumber(separadas)} {separadas === 1 ? "unidade separada volta" : "unidades separadas voltam"} ao estoque
          </span>
          , no mesmo lote e na mesma posição do mapa de onde saíram.
        </p>
      ) : (
        <p className="mt-2 text-ink-soft">Nada saiu do estoque para ele.</p>
      )}
      <p className="mt-2 text-sm text-ink-soft">O pedido continua no histórico, marcado como cancelado.</p>
      <label htmlFor="motivo-cancelamento" className="mb-1.5 mt-4 block text-sm font-semibold">
        Motivo
      </label>
      <textarea
        id="motivo-cancelamento"
        name="reason"
        rows={3}
        maxLength={REASON_MAX}
        required
        placeholder="Ex.: cliente desistiu"
        className={`${inputClasses} h-auto py-2`}
      />
      {state?.error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
          Voltar
        </Button>
        <Button type="submit" variant="danger" disabled={pending}>
          {pending ? "Cancelando…" : "Cancelar pedido"}
        </Button>
      </div>
    </form>
  );
}
