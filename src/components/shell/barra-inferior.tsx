"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CAMADA } from "@/components/ui/camadas";
import { cn } from "@/lib/cn";
import { activeHref } from "./app-nav";
import { ALTERNAR_MENU } from "./mobile-menu";
import { NavIcon } from "./nav-icon";
import type { NavItem } from "./navigation";

/** Um quarto da largura do celular não comporta "Lotes retidos" sem quebrar. */
const ROTULO_CURTO: Record<string, string> = {
  "/pesquisa": "Pesquisar",
  "/mapa": "Mapa",
  "/lotes-retidos": "Retidos",
};

const ITEM =
  "relative flex h-full flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors";

/**
 * A barra de atalhos presa no pé da tela, só no celular.
 *
 * Os operadores usam mais o celular do que o computador, e no celular o
 * polegar alcança o pé da tela, não o topo. Antes, trocar de tela era subir
 * até o topo, abrir o Menu e achar o item numa lista de onze. Agora as três
 * telas do dia a dia estão a um toque, e o Menu, para o resto, também.
 *
 * Recebe só os itens que a pessoa pode abrir — a mesma filtragem do menu —, e
 * a largura de cada botão se ajusta a quantos sobraram.
 */
export function BarraInferior({
  items,
  badges = {},
}: {
  items: NavItem[];
  badges?: Record<string, number>;
}) {
  const pathname = usePathname();
  const atual = activeHref(pathname, items);

  return (
    <nav
      // Não "Atalhos": o Painel já tem uma navegação com esse nome.
      aria-label="Navegação rápida"
      className={cn(
        CAMADA.barraInferior,
        "fixed inset-x-0 bottom-0 border-t border-rail-ink/10 bg-rail text-rail-ink lg:hidden",
        // A faixa do gesto do iPhone fica por baixo dos botões, não em cima.
        "pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]",
      )}
    >
      <ul
        className="grid h-16"
        style={{ gridTemplateColumns: `repeat(${items.length + 1}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const ativo = item.href === atual;
          const aviso = badges[item.href] ?? 0;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={ativo ? "page" : undefined}
                className={cn(
                  ITEM,
                  ativo ? "text-rail-ink" : "text-rail-ink/65 hover:text-rail-ink",
                )}
              >
                {/* A mesma faixa amarela do menu, aqui deitada no topo do botão. */}
                {ativo && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-5 top-0 h-1 rounded-b-full bg-signal"
                  />
                )}
                <span className="relative">
                  <NavIcon name={item.icon} />
                  {aviso > 0 && (
                    <span
                      aria-hidden="true"
                      className="tabular absolute -right-3.5 -top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-signal px-1 text-[0.6875rem] font-bold leading-none text-on-signal ring-2 ring-rail"
                    >
                      {aviso > 99 ? "99+" : aviso}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate px-1">
                  {ROTULO_CURTO[item.href] ?? item.label}
                </span>
                {aviso > 0 && <span className="sr-only">({aviso})</span>}
              </Link>
            </li>
          );
        })}

        <li>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event(ALTERNAR_MENU))}
            aria-controls="menu-principal"
            className={cn(ITEM, "w-full text-rail-ink/65 hover:text-rail-ink")}
          >
            <svg width="20" height="20" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M2 4h12M2 8h12M2 12h12"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            Menu
          </button>
        </li>
      </ul>
    </nav>
  );
}
