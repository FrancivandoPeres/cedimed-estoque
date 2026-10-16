"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

/**
 * A recepção de quem acabou de entrar, no meio da tela.
 *
 * Aparece uma vez por login, não a cada visita ao painel: quem vai ao mapa e
 * volta não é recebido de novo. Quem controla isso é o endereço com que o
 * login entrega a pessoa aqui.
 *
 * Usa o `dialog` do próprio navegador, como o resto do sistema: o foco fica
 * preso dentro dele e o Esc fecha, sem precisar escrever nada disso.
 */
export function WelcomeOverlay({
  greeting,
  name,
  phrase,
  today,
}: {
  greeting: string;
  name: string;
  phrase: string;
  today: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  function entrar() {
    dialogRef.current?.close();
    // Tira o aviso do endereço: recarregar a página não recebe de novo.
    window.history.replaceState(null, "", window.location.pathname);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="boas-vindas"
      onCancel={entrar}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-[var(--radius-panel)] border border-line bg-surface p-0 text-ink backdrop:bg-scrim/70"
    >
      <div className="p-6 sm:p-7">
        <span
          aria-hidden="true"
          className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-panel)] bg-rail"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="2.5" y="3.5" width="19" height="17" rx="2" stroke="#ffffff" strokeWidth="1.8" />
            <path d="M2.5 9.5h19M9 3.5v17" stroke="#ffffff" strokeWidth="1.8" />
            <rect x="4.3" y="12" width="3.4" height="3.2" fill="#f2b400" />
          </svg>
        </span>

        <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.14em] text-steel first-letter:uppercase">
          {today}
        </p>

        <h2 id="boas-vindas" className="font-signage mt-1 text-2xl font-bold sm:text-3xl">
          {greeting}, {name}
        </h2>

        <p className="mt-3 text-pretty leading-relaxed text-ink-soft">{phrase}</p>

        {/* Faixa de demarcação de piso: o único amarelo do sistema. */}
        <div className="floor-marking mt-6 h-1.5" aria-hidden="true" />

        {/* O botão do sistema, não um à mão: vem com a troca de cor ao passar o
            mouse e a transição, iguais às dos outros botões principais. */}
        <Button type="button" size="lg" onClick={entrar} autoFocus className="mt-6 w-full">
          Entendido
        </Button>
      </div>
    </dialog>
  );
}
