"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState, useTransition } from "react";
import { cn } from "@/lib/cn";
import { mostrarAviso } from "./salvo";

/**
 * No celular o menu abre por botão, abaixo da marca.
 *
 * Antes era uma faixa que rolava para o lado: item fora da vista não existe,
 * e o gesto horizontal briga com a rolagem da página — basta o dedo sair um
 * pouco do eixo para a tela inteira andar junto.
 *
 * No computador nada disso vale: a coluna da esquerda continua sempre aberta.
 */
/**
 * O botão Menu da barra de baixo (barra-inferior.tsx) abre este mesmo menu,
 * e não um segundo: dois menus seriam duas listas para manter iguais. A barra
 * avisa por este evento, e o menu, lá no topo, se abre e traz a tela até ele.
 */
export const ALTERNAR_MENU = "cedimed:alternar-menu";

export function MobileMenu({
  brand,
  quemEstaLogado,
  children,
}: {
  brand: ReactNode;
  /**
   * O nome de quem está logado, entre a marca e o botão Menu — só no celular.
   *
   * O celular passa de mão em mão no galpão, e a pergunta "em qual login eu
   * estou?" precisa de resposta sem abrir nada: dar saída na conta de outra
   * pessoa põe o nome errado na movimentação. É o nome de tratamento (o que a
   * pessoa escolheu em Meu perfil), o mesmo do rodapé do menu.
   */
  quemEstaLogado?: string;
  children: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const pathname = usePathname();
  // Aberto pela barra de baixo: a tela sobe até o menu e o foco vai junto.
  const abertoPelaBarra = useRef(false);

  useEffect(() => {
    function alternar() {
      abertoPelaBarra.current = true;
      setAberto((estava) => !estava);
    }
    window.addEventListener(ALTERNAR_MENU, alternar);
    return () => window.removeEventListener(ALTERNAR_MENU, alternar);
  }, []);

  useEffect(() => {
    const pelaBarra = abertoPelaBarra.current;
    abertoPelaBarra.current = false;
    if (!aberto || !pelaBarra) return;
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: suave ? "smooth" : "auto" });
    /*
      O primeiro item do menu recebe o foco: quem usa leitor de tela fica
      sabendo que o menu abriu. Link, e não "o primeiro campo": a busca do
      computador vem antes na lista e está escondida no celular — campo
      escondido não recebe foco, e o foco se perderia calado.
    */
    document.querySelector<HTMLElement>("#menu-principal a")?.focus({ preventScroll: true });
  }, [aberto]);

  /*
   * Escolheu uma tela: o menu sai da frente sozinho. O ajuste acontece na
   * própria renderização, não num efeito — assim a lista já sai fechada no
   * primeiro desenho da tela nova, sem piscar aberta antes.
   */
  const [telaAnterior, setTelaAnterior] = useState(pathname);
  if (telaAnterior !== pathname) {
    setTelaAnterior(pathname);
    setAberto(false);
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3 px-4 py-3 lg:px-5 lg:py-6">
        {/* A marca não encolhe: quem cede espaço, num celular estreito, é o nome. */}
        <div className="shrink-0">{brand}</div>

        {quemEstaLogado && (
          // Até duas linhas, e não uma cortada: "Franciv…" não diz de quem é a
          // conta, "Francivando / Souza Peres" diz. Cabe na altura do botão.
          <p className="line-clamp-2 min-w-0 flex-1 break-words text-center text-sm font-semibold leading-tight text-rail-ink lg:hidden">
            <span className="sr-only">Logado como </span>
            {quemEstaLogado}
          </p>
        )}

        <button
          type="button"
          onClick={() => setAberto((estava) => !estava)}
          aria-expanded={aberto}
          aria-controls="menu-principal"
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-[var(--radius-panel)] border border-rail-ink/20 bg-rail-ink/5 px-3 text-sm font-semibold text-rail-ink transition-colors hover:bg-rail-ink/10 lg:hidden"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            {aberto ? (
              <path
                d="M3.5 3.5l9 9M12.5 3.5l-9 9"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            ) : (
              <path
                d="M2 4h12M2 8h12M2 12h12"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            )}
          </svg>
          {/*
            Abaixo de 360px fica só o ícone: o espaço vai para o nome de quem
            está logado, que senão quebraria no meio da palavra. A palavra
            continua para o leitor de tela, e a barra de baixo tem o Menu escrito.
          */}
          <span className="max-[359px]:sr-only">{aberto ? "Fechar" : "Menu"}</span>
        </button>
      </div>

      {/*
        No computador esta é a parte que cede quando a janela é baixa.

        O `aside` do menu corta o que passa da altura da tela (precisa cortar,
        é o que faz a faixa estreitar sem a lista escapar pelos lados), e sem
        `min-h-0` um filho de flex se recusa a encolher abaixo do próprio
        conteúdo: a lista empurrava o rodapé para fora e o corte o engolia —
        nome, cargo e os botões Meu perfil / Sair / tema sumiam, sem barra de
        rolagem para alcançá-los. Com as onze telas da T.I. o menu pede uns
        757px, mais do que um notebook 1366×768 tem para dar.

        Agora é a lista que rola, e o rodapé fica sempre no lugar.
      */}
      <div
        id="menu-principal"
        className={cn(
          "px-2 pb-2 lg:block lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-3",
          aberto ? "block border-t border-rail-ink/10 pt-2" : "hidden",
        )}
      >
        <Atualizar onAtualizou={() => setAberto(false)} />
        {children}
      </div>
    </>
  );
}

/**
 * "Atualizar a tela", no alto do menu do celular.
 *
 * Instalado na tela de início, o CEDIMED abre sem a barra do navegador — e,
 * no iPhone, sem o gesto de puxar a tela para recarregar. Quando um colega
 * dava saída do outro lado do galpão, o saldo na mão do operador ficava velho
 * e não havia como renová-lo sem fechar o aplicativo.
 *
 * Traz de novo os dados da tela (`router.refresh`), sem recarregar a página:
 * o que estiver digitado num formulário continua lá. Terminou, o menu fecha e
 * a faixa confirma — sem isso, numa tela que não mudou, o toque pareceria
 * não ter feito nada.
 */
function Atualizar({ onAtualizou }: { onAtualizou: () => void }) {
  const router = useRouter();
  const [atualizando, iniciar] = useTransition();
  const pediu = useRef(false);

  useEffect(() => {
    if (atualizando || !pediu.current) return;
    pediu.current = false;
    onAtualizou();
    mostrarAviso("Tela atualizada.");
  }, [atualizando, onAtualizou]);

  function atualizar() {
    // Sem internet não há o que buscar; a faixa de sem-internet.tsx já diz isso.
    if (!navigator.onLine) {
      navigator.vibrate?.(200);
      return;
    }
    pediu.current = true;
    iniciar(() => router.refresh());
  }

  return (
    <div className="px-1 pb-2 lg:hidden">
      <button
        type="button"
        onClick={atualizar}
        disabled={atualizando}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-panel)] border border-rail-ink/15 bg-rail-ink/5 px-3 text-sm font-semibold text-rail-ink transition-colors hover:bg-rail-ink/10 disabled:opacity-70"
      >
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={cn("size-4 shrink-0", atualizando && "motion-safe:animate-spin")}
        >
          <path d="M16 10a6 6 0 1 1-1.76-4.24" />
          <path d="M16 3.5V6h-2.5" />
        </svg>
        {atualizando ? "Atualizando…" : "Atualizar a tela"}
      </button>
    </div>
  );
}
