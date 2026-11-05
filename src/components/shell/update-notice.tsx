"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { CAMADA } from "@/components/ui/camadas";
import { cn } from "@/lib/cn";
import { shouldNotifyUpdate } from "@/lib/version";

/** De quanto em quanto tempo pergunta ao servidor. Ninguém precisa saber no mesmo segundo. */
const INTERVALO_MS = 3 * 60 * 1000;

/**
 * Avisa que a T.I. publicou um ajuste, no canto inferior direito.
 *
 * Nunca recarrega sozinho: quem está no meio do cadastro, com a nota já
 * digitada, perderia tudo. O aviso espera o clique pelo tempo que precisar.
 *
 * Só pergunta com a aba à vista — aba esquecida ao fundo não precisa consultar
 * o servidor a cada três minutos.
 */
export function UpdateNotice({ carregada }: { carregada: string | null }) {
  const [mudou, setMudou] = useState(false);

  useEffect(() => {
    if (!carregada) return;
    let cancelado = false;

    async function conferir() {
      if (document.visibilityState !== "visible") return;
      try {
        /*
         * O instante no endereço força resposta nova. Só `cache: no-store` não
         * bastou: a borda da Vercel chegou a servir uma cópia da publicação
         * anterior, e o aviso simplesmente não apareceria.
         */
        const resposta = await fetch(`/api/versao?t=${Date.now()}`, { cache: "no-store" });
        if (!resposta.ok) return;
        const { versao } = (await resposta.json()) as { versao: string | null };
        if (!cancelado && shouldNotifyUpdate(carregada, versao)) setMudou(true);
      } catch {
        // Rede oscilando não é motivo para avisar nada; tenta de novo depois.
      }
    }

    const relogio = setInterval(conferir, INTERVALO_MS);
    document.addEventListener("visibilitychange", conferir);
    return () => {
      cancelado = true;
      clearInterval(relogio);
      document.removeEventListener("visibilitychange", conferir);
    };
  }, [carregada]);

  if (!mudou) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      /*
       * No celular ocupa a largura entre as margens; no computador vira o
       * cartão no canto. A distância do pé respeita a faixa do aparelho
       * (`safe-area`), senão em telefone com barra inferior o botão fica
       * embaixo dela e não dá para clicar. No celular sobe também acima da
       * barra de atalhos — a medida dela (`--altura-barra-inferior`) já traz
       * a faixa do aparelho dentro.
       */
      className={cn(CAMADA.aviso, "fixed inset-x-4 bottom-[max(1rem,calc(var(--altura-barra-inferior)+0.75rem))] animate-[zoom-in_260ms_cubic-bezier(0.2,0.8,0.2,1)] rounded-[var(--radius-panel)] border border-signal bg-surface p-4 shadow-[0_12px_32px_-12px_rgb(21_33_44/0.45)] sm:inset-x-auto sm:right-4 sm:max-w-sm")}
    >
      <p className="font-semibold text-ink">Chegou coisa nova no sistema</p>
      <p className="mt-0.5 text-sm text-steel">A T.I. fez um ajuste. Atualize quando puder.</p>
      <div className="mt-3 flex items-center gap-4">
        <Button type="button" onClick={() => window.location.reload()}>
          Atualizar agora
        </Button>
        <button
          type="button"
          onClick={() => setMudou(false)}
          className="text-sm text-steel underline-offset-4 transition-colors hover:text-ink hover:underline"
        >
          Agora não
        </button>
      </div>
    </div>
  );
}
