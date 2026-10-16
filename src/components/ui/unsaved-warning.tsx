"use client";

import { useEffect } from "react";

/**
 * Avisa antes de a página sair com coisa digitada e não salva.
 *
 * Existe por um motivo concreto: quando a T.I. publica uma versão nova, o
 * Next recarrega a página sozinho na próxima navegação — e quem estava com o
 * cadastro meio preenchido perderia tudo sem nem perceber. Com isto, o
 * navegador pergunta antes, e a pessoa pode ficar e terminar.
 *
 * Também cobre o resto da vida real: fechar a aba sem querer, clicar num link
 * por engano, o celular matar a página.
 *
 * O navegador não deixa escolher o texto da pergunta — ela é padrão dele.
 */
export function UnsavedWarning({ when }: { when: boolean }) {
  useEffect(() => {
    if (!when) return;

    function avisar(evento: BeforeUnloadEvent) {
      evento.preventDefault();
      // Navegadores antigos ainda exigem um valor de retorno para perguntar.
      evento.returnValue = "";
    }

    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [when]);

  return null;
}
