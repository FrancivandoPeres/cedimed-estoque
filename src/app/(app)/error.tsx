"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";

/**
 * Quando uma tela ou uma ação não consegue falar com o servidor.
 *
 * A causa mais comum no galpão é o sinal: a pessoa confirma uma saída num
 * canto sem rede, ou com rede fraca demais para a resposta voltar. Aí a
 * pergunta que importa não é técnica, é "salvou ou não salvou?" — e a tela
 * responde a verdade: pode não ter salvado, confira antes de repetir. Repetir
 * às cegas uma saída que entrou daria baixa em dobro.
 *
 * Antes esta tela mandava rodar `npm run db:setup`, o que só faz sentido para
 * quem está montando o sistema, não para quem o usa.
 */
export default function AppError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  // Lido no efeito: no primeiro desenho o servidor não sabe se há rede.
  const [semInternet, setSemInternet] = useState(false);

  useEffect(() => {
    const atualizar = () => setSemInternet(!navigator.onLine);
    atualizar();
    window.addEventListener("online", atualizar);
    window.addEventListener("offline", atualizar);
    return () => {
      window.removeEventListener("online", atualizar);
      window.removeEventListener("offline", atualizar);
    };
  }, []);

  return (
    <Panel className="mx-auto max-w-lg">
      <div role="alert" className="px-6 py-8">
        <h1 className="font-signage text-2xl font-bold">
          {semInternet ? "Sem internet" : "Não foi possível falar com o sistema"}
        </h1>
        <p className="mt-2 text-steel">
          {semInternet
            ? "O celular está sem sinal. Espere a internet voltar e toque em Tentar de novo."
            : "A resposta não chegou — pode ser o sinal fraco ou o sistema ocupado."}
        </p>
        <p className="mt-3 rounded-[var(--radius-panel)] bg-floor px-3.5 py-3 text-sm text-ink">
          <strong>Se você estava salvando algo</strong> (uma saída, um cadastro), ele pode não ter
          sido registrado. Confira na tela antes de fazer de novo, para não registrar duas vezes.
        </p>
        <Button className="mt-6" onClick={() => retry()} disabled={semInternet}>
          Tentar de novo
        </Button>
      </div>
    </Panel>
  );
}
