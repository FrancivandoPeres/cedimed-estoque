"use client";

import { avisarQueSalvou } from "@/components/shell/salvo";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  type CancelarApelidoState,
  cancelarApelidoAction,
} from "@/modules/access/actions";
import { janela } from "@/components/ui/janela";

/**
 * Cancelar o apelido de alguém, no canto do cartão que mostra a troca.
 *
 * Fica aqui, e não na tela da pessoa, porque é aqui que a T.I. lê o que foi
 * escolhido. Ver o apelido e poder recusá-lo no mesmo lugar é o que torna a
 * moderação possível sem virar expedição.
 *
 * A confirmação sobe por cima do cartão em vez de levar para outra tela: a
 * T.I. está varrendo uma lista, e perder o lugar na lista a cada decisão
 * tornaria a varredura cansativa o bastante para não ser feita.
 */
export function CancelarApelido({
  targetUserId,
  apelido,
  nomeDoCadastro,
  email,
}: {
  targetUserId: string;
  apelido: string;
  nomeDoCadastro: string;
  email: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [aberto, setAberto] = useState(false);

  return (
    <>
      {/* Abaixo da linha, encostado à direita. */}
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={() => {
            setAberto(true);
            dialogRef.current?.showModal();
          }}
          className="inline-flex min-h-11 items-center rounded-[var(--radius-panel)] border border-line px-2.5 py-1 text-xs font-semibold lg:min-h-0 text-ink transition-colors hover:border-danger hover:bg-danger-soft hover:text-danger"
        >
          Cancelar apelido
          <span className="sr-only"> de {nomeDoCadastro}</span>
        </button>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby={`cancelar-${targetUserId}`}
        onClose={() => setAberto(false)}
        className={janela("md")}
      >
        {aberto && (
          <Formulario
            targetUserId={targetUserId}
            apelido={apelido}
            nomeDoCadastro={nomeDoCadastro}
            email={email}
            onClose={() => dialogRef.current?.close()}
          />
        )}
      </dialog>
    </>
  );
}

function Formulario({
  targetUserId,
  apelido,
  nomeDoCadastro,
  email,
  onClose,
}: {
  targetUserId: string;
  apelido: string;
  nomeDoCadastro: string;
  email: string;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<CancelarApelidoState, FormData>(
    cancelarApelidoAction,
    undefined,
  );

  // Cancelou: fecha, e a lista atrás já volta sem o apelido.
  useEffect(() => {
    if (state?.cancelado) {
      avisarQueSalvou(`Apelido "${state.cancelado.apelido}" cancelado.`);
      onClose();
    }
  }, [state, onClose]);

  return (
    <form action={action} className="flex flex-col">
      <input type="hidden" name="targetUserId" value={targetUserId} />

      <header className="border-b border-line px-6 pb-4 pt-6">
        <h2 id={`cancelar-${targetUserId}`} className="font-signage text-2xl font-bold">
          Cancelar este apelido?
        </h2>
      </header>

      <div className="px-6 py-5">
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-steel line-through">{apelido}</span>
          <span aria-hidden="true" className="text-steel">
            &rarr;
          </span>
          <span className="font-signage text-lg font-bold text-ink">{nomeDoCadastro}</span>
        </p>
        <p className="mt-0.5 break-all text-xs text-steel">na conta {email}</p>

        <p className="mt-4 text-sm leading-relaxed text-ink-soft">
          A conta volta a usar o nome do cadastro, e a pessoa recebe um recado pedindo que use
          nome ou sobrenome. Ela pode escolher outro apelido depois.
        </p>

        <p className="mt-3 text-sm text-steel">
          Fica registrado aqui mesmo, com o seu nome e o motivo.
        </p>
      </div>

      <footer className="border-t border-line px-6 py-4">
        {state?.error && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {state.error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            Deixar como está
          </Button>
          <Button type="submit" variant="danger" disabled={pending}>
            {pending ? "Cancelando…" : "Cancelar o apelido"}
          </Button>
        </div>
      </footer>
    </form>
  );
}
