"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { UserNoticeType } from "@/db/schema";
import { marcarAvisoLidoAction } from "@/modules/access/actions";

/**
 * Recado do sistema para quem está entrando.
 *
 * Aparece uma vez. O texto mora aqui, não no banco: o banco guarda só o tipo
 * e o detalhe, então mudar a redação vale para todos, inclusive para os
 * recados que já estão esperando.
 *
 * O tom importa tanto quanto o conteúdo. Em nenhum destes casos a pessoa fez
 * algo de errado em sentido grave — escolheu um apelido que não serve, perdeu
 * a senha, teve o e-mail corrigido. O recado diz o que mudou e o que fazer,
 * sem repreender.
 */
export function AvisoAoUsuario({
  id,
  tipo,
  detalhe,
  nomeDoCadastro,
}: {
  id: string;
  tipo: UserNoticeType;
  /** O que o recado precisa citar: o apelido retirado, o e-mail novo. */
  detalhe: string | null;
  nomeDoCadastro: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const { titulo, corpo } = textoDoAviso(tipo, detalhe, nomeDoCadastro);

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
          {titulo}
        </h2>

        {corpo}

        <Button type="submit" size="lg" autoFocus className="mt-6 w-full">
          Entendido
        </Button>
      </form>
    </dialog>
  );
}

function Paragrafo({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-pretty leading-relaxed text-ink-soft">{children}</p>;
}

function Forte({ children }: { children: ReactNode }) {
  return <span className="font-semibold text-ink">{children}</span>;
}

function textoDoAviso(
  tipo: UserNoticeType,
  detalhe: string | null,
  nomeDoCadastro: string,
): { titulo: string; corpo: ReactNode } {
  if (tipo === "EMAIL_CHANGED_BY_TI") {
    return {
      titulo: "Seu e-mail de entrada mudou",
      corpo: (
        <>
          <Paragrafo>
            A T.I. trocou o e-mail com que você entra no sistema
            {detalhe ? (
              <>
                {" "}
                para <Forte>{detalhe}</Forte>.
              </>
            ) : (
              "."
            )}
          </Paragrafo>
          <Paragrafo>
            Da próxima vez, entre com ele. <Forte>Sua senha continua a mesma.</Forte>
          </Paragrafo>
        </>
      ),
    };
  }

  if (tipo === "PASSWORD_RESET_BY_TI") {
    return {
      titulo: "Sua senha foi trocada",
      corpo: (
        <>
          <Paragrafo>
            A T.I. definiu uma senha nova para a sua conta e entregou a você. É com ela que você
            entra a partir de agora.
          </Paragrafo>
          <Paragrafo>
            Se não foi você quem pediu, <Forte>procure a T.I. agora</Forte>.
          </Paragrafo>
        </>
      ),
    };
  }

  return {
    titulo: "Seu apelido foi retirado",
    corpo: (
      <>
        <Paragrafo>
          {detalhe ? (
            <>
              A T.I. retirou o apelido <Forte>{detalhe}</Forte> da sua conta. Você voltou a
              aparecer como <Forte>{nomeDoCadastro}</Forte>.
            </>
          ) : (
            <>
              A T.I. retirou o apelido da sua conta. Você voltou a aparecer como{" "}
              <Forte>{nomeDoCadastro}</Forte>.
            </>
          )}
        </Paragrafo>
        <Paragrafo>
          Você pode escolher outro em <Forte>Meu perfil</Forte> — use seu nome ou sobrenome. Ou
          deixe o nome do cadastro, que já está valendo.
        </Paragrafo>
      </>
    ),
  };
}
