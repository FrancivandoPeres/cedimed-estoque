"use client";

import { useEffect } from "react";
import {
  AUSENCIA_MAXIMA_MS,
  INTERVALO_DO_SINAL_MS,
  LOGIN_POR_AUSENCIA,
} from "@/modules/auth/ausencia";

/**
 * Pede a senha de novo quando a pessoa fica mais de cinco minutos fora da
 * tela — trocou de app, bloqueou o celular, deixou a aba no fundo.
 *
 * Enquanto a tela está à vista, avisa o servidor a cada minuto que continua
 * ali. Fora da vista, para de avisar, e é isso que derruba a sessão no
 * servidor: a garantia não depende deste componente, que o celular pode ter
 * congelado. O que ele faz é não deixar a pessoa voltar para uma página que
 * já não vale — e ir direto para o login, com o porquê escrito.
 *
 * Não desenha nada.
 */
export function GuardaDeAusencia() {
  useEffect(() => {
    let saindo = false;
    let escondidaDesde: number | null = document.visibilityState === "hidden" ? Date.now() : null;

    function voltarAoLogin() {
      if (saindo) return;
      saindo = true;
      // `replace`: o Voltar do celular não deve trazer a página de volta.
      window.location.replace(LOGIN_POR_AUSENCIA);
    }

    async function sinal() {
      if (saindo || document.visibilityState !== "visible") return;
      try {
        const resposta = await fetch("/api/sessao/sinal", { method: "POST", cache: "no-store" });
        if (resposta.status === 401) voltarAoLogin();
      } catch {
        // Rede oscilando não derruba ninguém: o próximo aviso tenta de novo.
      }
    }

    function mudouVisibilidade() {
      if (document.visibilityState === "hidden") {
        escondidaDesde = Date.now();
        return;
      }
      // Voltou. Se ficou fora além do limite, nem pergunta: vai para o login.
      if (escondidaDesde !== null && Date.now() - escondidaDesde > AUSENCIA_MAXIMA_MS) {
        voltarAoLogin();
        return;
      }
      escondidaDesde = null;
      void sinal();
    }

    /*
      O navegador do celular às vezes devolve a página guardada inteira, sem
      recarregar (o cache de ida e volta). Ela volta sem passar por
      `visibilitychange`; quem decide se ainda vale é o servidor.
    */
    function voltouDoCache(evento: PageTransitionEvent) {
      if (evento.persisted) void sinal();
    }

    void sinal();
    const relogio = setInterval(sinal, INTERVALO_DO_SINAL_MS);
    document.addEventListener("visibilitychange", mudouVisibilidade);
    window.addEventListener("pageshow", voltouDoCache);
    return () => {
      clearInterval(relogio);
      document.removeEventListener("visibilitychange", mudouVisibilidade);
      window.removeEventListener("pageshow", voltouDoCache);
    };
  }, []);

  return null;
}
