"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";
import { CAMADA } from "@/components/ui/camadas";
import { cn } from "@/lib/cn";

/**
 * A faixa do menu no computador: recolhida em 4rem, aberta quando o mouse
 * chega perto.
 *
 * Isto podia ser só `hover:` no CSS, e por um tempo foi. O problema aparece ao
 * escolher uma tela: o clique deixa o foco no link, o menu entende que ainda
 * está sendo usado e fica aberto por cima da tela nova — esperando um clique
 * em outro lugar para sair da frente. Quem escolheu uma tela quer vê-la
 * inteira, não negociar com o menu.
 *
 * Por isso o estado vive aqui, num lugar só: trocou de tela, fecha. Para abrir
 * de novo, leve o mouse até a faixa.
 *
 * O menu aberto flutua por cima do conteúdo em vez de empurrá-lo — se
 * empurrasse, o mapa do galpão se redesenharia a cada passagem do mouse.
 */
export function SideRail({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);

  /*
   * Escolheu uma tela: o menu sai da frente sozinho. O ajuste acontece na
   * própria renderização, não num efeito — assim a tela nova já nasce com o
   * menu recolhido, sem piscar aberta antes.
   */
  const [telaAnterior, setTelaAnterior] = useState(pathname);
  if (telaAnterior !== pathname) {
    setTelaAnterior(pathname);
    setAberto(false);
  }

  return (
    <aside
      data-aberto={aberto ? "sim" : "nao"}
      onMouseEnter={() => setAberto(true)}
      onMouseLeave={() => setAberto(false)}
      /*
       * Teclado: quem chega de Tab precisa ver onde está. `:focus-visible` é
       * o que separa isso do clique de mouse — clicar num link também dá foco
       * a ele, e era esse foco que mantinha o menu aberto depois da navegação.
       */
      onFocus={(evento) => {
        if (evento.target instanceof Element && evento.target.matches(":focus-visible")) {
          setAberto(true);
        }
      }}
      onBlur={(evento) => {
        if (!evento.currentTarget.contains(evento.relatedTarget)) setAberto(false);
      }}
      className={cn(
        "group bg-rail text-rail-ink lg:fixed lg:inset-y-0 lg:left-0 lg:overflow-hidden lg:transition-[width] lg:duration-200 motion-reduce:lg:transition-none",
        CAMADA.menu,
        aberto ? "lg:w-[17rem]" : "lg:w-16",
      )}
    >
      {/*
        O conteúdo mantém 17rem sempre, e é o corte que muda: a faixa só revela
        mais do que já estava lá, então nada se reposiciona ao abrir.
      */}
      <div className="lg:flex lg:h-dvh lg:w-[17rem] lg:flex-col">{children}</div>
    </aside>
  );
}
