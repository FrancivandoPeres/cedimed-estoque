"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CAMADA } from "@/components/ui/camadas";
import { cn } from "@/lib/cn";
import { avisarQueSalvou, EVENTO_SALVO } from "./salvo";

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
    o lote (`/mapa?posicao=…&registrado=…`). A confirmação vem aqui, na
    chegada: a janela do cadastro já não existe mais para dizer nada.

    Fica neste componente, e depois da escuta acima, de propósito: efeitos
    rodam na ordem em que estão escritos, e num componente filho rodariam
    antes da escuta — o aviso sairia para ninguém ouvir.

    Depois de avisar, o `registrado` sai do endereço — senão recarregar a
    tela, ou voltar para ela, avisaria de novo uma entrada que não aconteceu
    de novo.
  */
  const parametros = useSearchParams();
  const pathname = usePathname();
  const registrado = parametros.get("registrado");
  const posicao = parametros.get("posicao");
  useEffect(() => {
    if (!registrado) return;
    avisarQueSalvou(posicao ? `Entrada registrada em ${posicao}.` : "Entrada registrada.");
    const resto = new URLSearchParams(parametros.toString());
    resto.delete("registrado");
    const busca = resto.toString();
    const endereco = `${pathname}${busca ? `?${busca}` : ""}${window.location.hash}`;
    // `null`, e não o estado atual: só assim o Next percebe a troca e para
    // de ver o `registrado` (com o estado dele, ele toma a chamada por sua).
    window.history.replaceState(null, "", endereco);
  }, [registrado, posicao, parametros, pathname]);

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
