"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

/**
 * Confirmação de que o corredor saiu do mapa, no meio da tela.
 *
 * Quem remove um corredor chega ao mapa geral e precisa de uma resposta: o
 * mapa com um corredor a menos, sozinho, é ambíguo — pode ser a remoção que
 * deu certo, ou a página que não recarregou. Este aviso fecha essa dúvida.
 *
 * Usa o `dialog` do navegador, como o resto do sistema: o foco fica preso
 * dentro dele e o Esc fecha, sem precisar escrever nada disso. Ao sair, tira
 * o aviso do endereço — recarregar a página não confirma de novo uma remoção
 * que já foi confirmada.
 */
export function CorridorRemovedNotice({
  numero,
  desceram,
}: {
  numero: number;
  /** Quantos corredores desceram de número para fechar o buraco. */
  desceram: number;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  function fechar() {
    dialogRef.current?.close();
    window.history.replaceState(null, "", window.location.pathname);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="corredor-removido"
      onCancel={fechar}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-[var(--radius-panel)] border border-line bg-surface p-0 text-ink backdrop:bg-scrim/70"
    >
      <div className="p-6">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-stock-soft"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M4.5 12.5l5 5 10-11"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-stock"
            />
          </svg>
        </span>

        <h2 id="corredor-removido" className="font-signage mt-4 text-2xl font-bold">
          Corredor {numero} removido
        </h2>

        <p className="mt-2 text-pretty leading-relaxed text-ink-soft">
          Ele e todas as posições dele saíram do mapa.
          {desceram > 0 ? (
            <>
              {" "}
              {desceram === 1
                ? "O corredor que vinha depois dele desceu"
                : `Os ${desceram} corredores que vinham depois dele desceram`}{" "}
              um número, e o endereço das posições acompanhou — a numeração segue seguida, sem
              buraco.
            </>
          ) : (
            <>
              {" "}
              Era o último, então nenhum outro mudou de número.
            </>
          )}
        </p>

        <Button type="button" size="lg" onClick={fechar} autoFocus className="mt-6 w-full">
          Entendido
        </Button>
      </div>
    </dialog>
  );
}
