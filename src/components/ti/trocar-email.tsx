"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  type CredencialState,
  trocarEmailAction,
} from "@/modules/access/credenciais-actions";

/**
 * Trocar o e-mail com que alguém entra.
 *
 * O diálogo abre por cima da lista em vez de levar para outra tela: a T.I.
 * está varrendo contas, e perder o lugar na lista a cada ajuste faria a
 * varredura custar mais do que vale.
 */
export function TrocarEmail({
  targetUserId,
  nome,
  email,
}: {
  targetUserId: string;
  nome: string;
  email: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setAberto(true);
          dialogRef.current?.showModal();
        }}
        className="rounded-[var(--radius-slot)] border border-line px-2.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-steel hover:bg-floor"
      >
        Trocar e-mail
        <span className="sr-only"> de {nome}</span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={`email-${targetUserId}`}
        onClose={() => setAberto(false)}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-[var(--radius-panel)] border border-line bg-surface p-0 text-left text-ink backdrop:bg-scrim/70"
      >
        {aberto && (
          <Formulario
            targetUserId={targetUserId}
            nome={nome}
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
  nome,
  email,
  onClose,
}: {
  targetUserId: string;
  nome: string;
  email: string;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<CredencialState, FormData>(
    trocarEmailAction,
    undefined,
  );

  useEffect(() => {
    if (state?.mensagem) onClose();
  }, [state, onClose]);

  return (
    <form action={action} className="flex flex-col">
      <input type="hidden" name="targetUserId" value={targetUserId} />

      <header className="border-b border-line px-6 pb-4 pt-6">
        <h2 id={`email-${targetUserId}`} className="font-signage text-2xl font-bold">
          Trocar o e-mail de login
        </h2>
        <p className="mt-1 text-sm text-steel">De {nome}</p>
      </header>

      <div className="flex flex-col gap-4 px-6 py-5">
        <div>
          <span className="text-xs font-semibold text-steel">E-mail de hoje</span>
          <p className="tabular mt-1 break-all rounded-[var(--radius-slot)] border border-line bg-floor px-3 py-2 text-sm text-steel">
            {email}
          </p>
        </div>

        <div>
          <label htmlFor={`novo-${targetUserId}`} className="text-xs font-semibold text-steel">
            E-mail novo
          </label>
          <input
            id={`novo-${targetUserId}`}
            name="email"
            type="email"
            required
            autoComplete="off"
            defaultValue=""
            className="tabular mt-1 h-11 w-full rounded-[var(--radius-slot)] border border-line bg-surface px-3 text-sm text-ink outline-offset-2 focus:outline focus:outline-2 focus:outline-signal"
          />
          <p className="mt-1.5 text-xs text-steel">
            Precisa ser de alguém sem conta: dois logins iguais o sistema recusa.
          </p>
        </div>

        <div>
          <label htmlFor={`motivo-${targetUserId}`} className="text-xs font-semibold text-steel">
            Motivo (fica registrado)
          </label>
          <input
            id={`motivo-${targetUserId}`}
            name="reason"
            type="text"
            required
            className="mt-1 h-11 w-full rounded-[var(--radius-slot)] border border-line bg-surface px-3 text-sm text-ink outline-offset-2 focus:outline focus:outline-2 focus:outline-signal"
          />
        </div>

        <div className="border-t border-line pt-4">
          <label htmlFor={`confirma-${targetUserId}`} className="text-xs font-semibold text-steel">
            Confirme com a SUA senha
          </label>
          <input
            id={`confirma-${targetUserId}`}
            name="confirmation"
            type="password"
            required
            autoComplete="current-password"
            className="mt-1 h-11 w-full rounded-[var(--radius-slot)] border border-line bg-surface px-3 text-sm text-ink outline-offset-2 focus:outline focus:outline-2 focus:outline-signal"
          />
        </div>

        <p className="text-sm leading-relaxed text-ink-soft">
          A senha não muda. Da próxima entrada em diante, {nome} usa o e-mail novo — e é avisada
          disso dentro do sistema, para não descobrir na porta.
        </p>
      </div>

      <footer className="border-t border-line px-6 py-4">
        {state?.erro && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {state.erro}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Trocando…" : "Trocar e-mail"}
          </Button>
        </div>
      </footer>
    </form>
  );
}
