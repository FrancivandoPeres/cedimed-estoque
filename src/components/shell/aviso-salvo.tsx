"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CAMADA } from "@/components/ui/camadas";
import { cn } from "@/lib/cn";
import { EVENTO_SALVO, vibrarQueSalvou } from "./salvo";

/** Tempo da faixa na tela: dá para ler de relance, e sai antes de atrapalhar. */
const DURACAO_MS = 3500;

/**
 * A faixa verde de "salvo", no pé da tela, logo acima da barra de atalhos do
 * celular. Quem a chama é `avisarQueSalvou` (salvo.ts), de qualquer tela.
 *
 * Mora no layout, e não em cada tela, porque a janela que salvou costuma
 * sumir junto com o que salvou: o registro excluído sai da lista e leva o
 * próprio botão. Aqui a faixa sobrevive à tela se refazendo.
 *
 * É popover pelo mesmo motivo da faixa de sem internet: janela aberta mora
 * numa camada acima de qualquer `z-index`, e a faixa precisa aparecer mesmo
 * com uma ainda fechando por baixo.
 */
export function AvisoSalvo() {
  const [aviso, setAviso] = useState<{ texto: string; vez: number } | null>(null);
  const faixaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let vez = 0;
    let relogio: ReturnType<typeof setTimeout> | undefined;
    function mostrar(evento: Event) {
      const texto = (evento as CustomEvent<string>).detail;
      if (!texto) return;
      vez += 1;
      setAviso({ texto, vez });
      clearTimeout(relogio);
      relogio = setTimeout(() => setAviso(null), DURACAO_MS);
    }
    window.addEventListener(EVENTO_SALVO, mostrar);
    return () => {
      clearTimeout(relogio);
      window.removeEventListener(EVENTO_SALVO, mostrar);
    };
  }, []);

  useEffect(() => {
    const faixa = faixaRef.current;
    if (!aviso || !faixa || typeof faixa.showPopover !== "function") return;
    if (faixa.matches(":popover-open")) faixa.hidePopover();
    faixa.showPopover();
  }, [aviso]);

  /*
    O cadastro de entrada termina mandando para o mapa, na posição que recebeu
    o lote (`/mapa?posicao=…&registrado=…`). O mapa já confirma por escrito
    ("Medicamento salvo em …") e destaca o lote; daqui só vem a vibração, como
    nas outras telas que já escrevem o sucesso.

    O `registrado` fica no endereço: é ele que mantém o aviso e o destaque do
    mapa. O efeito só roda quando o valor muda — "Atualizar a tela" não vibra
    de novo.
  */
  const registrado = useSearchParams().get("registrado");
  useEffect(() => {
    if (registrado) vibrarQueSalvou();
  }, [registrado]);

  return (
    <>
      {aviso && (
        <div
          ref={faixaRef}
          popover="manual"
          className={cn(
            CAMADA.aviso,
            // Desfaz o centro da tela que o navegador dá a todo popover: aqui
            // é uma faixa no pé, centrada, acima da barra de atalhos.
            "fixed inset-x-4 bottom-[max(1rem,calc(var(--altura-barra-inferior)+0.75rem))] top-auto mx-auto my-0 w-fit max-w-md overflow-visible",
            "rounded-[var(--radius-panel)] border-0 bg-stock px-4 py-3 text-on-ink shadow-[0_12px_32px_-12px_rgb(0_0_0/0.55)]",
          )}
        >
          <p
            key={aviso.vez}
            role="status"
            className="flex items-center gap-2.5 text-sm font-semibold motion-safe:animate-subir"
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="size-5 shrink-0"
            >
              <path d="m4.5 10.5 3.5 3.5 7.5-8" />
            </svg>
            {aviso.texto}
          </p>
        </div>
      )}
    </>
  );
}
