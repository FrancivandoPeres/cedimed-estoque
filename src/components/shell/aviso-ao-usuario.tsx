"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { marcarAvisoLidoAction } from "@/modules/access/actions";

/**
 * Recado do sistema para quem está entrando.
 *
 * Aparece uma vez. O texto mora aqui, não no banco: o banco guarda só o tipo
 * e o detalhe, então mudar a redação vale para todos, inclusive para os
 * recados que já estão esperando.
 *
 * O tom importa tanto quanto o conteúdo. A pessoa não fez nada de errado no
 * sentido grave — escolheu um apelido que não serve —, e o recado precisa
 * dizer isso sem repreender: o que ela tem de fazer é escolher outro, ou
 * deixar como está.
 */
export function AvisoAoUsuario({
  id,
  apelido,
  nomeDoCadastro,
}: {
  id: string;
  /** O apelido que foi retirado; null em recados antigos sem detalhe. */
  apelido: string | null;
  nomeDoCadastro: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="aviso-ao-usuario"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-[var(--radius-panel)] border border-line bg-surface p-0 text-ink backdrop:bg-scrim/70"
    >
      <form action={marcarAvisoLidoAction} className="p-6 sm:p-7">
        <input type="hidden" name="aviso" value={id} />

        <span
          aria-hidden="true"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-signal-soft"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 8.5v5M12 16.8v.2"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="text-attention-ink"
            />
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" className="text-attention-ink" />
          </svg>
        </span>

        <h2 id="aviso-ao-usuario" className="font-signage mt-4 text-2xl font-bold">
          Seu apelido foi retirado
        </h2>

        <p className="mt-2 text-pretty leading-relaxed text-ink-soft">
          {apelido ? (
            <>
              A T.I. retirou o apelido{" "}
              <span className="font-semibold text-ink">{apelido}</span> da sua conta. Você voltou a
              aparecer como{" "}
              <span className="font-semibold text-ink">{nomeDoCadastro}</span>.
            </>
          ) : (
            <>
              A T.I. retirou o apelido da sua conta. Você voltou a aparecer como{" "}
              <span className="font-semibold text-ink">{nomeDoCadastro}</span>.
            </>
          )}
        </p>

        <p className="mt-3 text-pretty leading-relaxed text-ink-soft">
          Você pode escolher outro em <span className="font-semibold text-ink">Meu perfil</span> —
          use seu nome ou sobrenome. Ou deixe o nome do cadastro, que já está valendo.
        </p>

        <Button type="submit" size="lg" autoFocus className="mt-6 w-full">
          Entendido
        </Button>
      </form>
    </dialog>
  );
}
