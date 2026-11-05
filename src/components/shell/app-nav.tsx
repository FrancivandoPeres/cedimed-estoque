"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { NavIcon } from "./nav-icon";
import type { NavItem } from "./navigation";

/**
 * O texto do item, que some quando o menu está recolhido.
 *
 * Opacidade e não `hidden`: o item inteiro continua com 17rem de largura, e o
 * menu só revela mais dele ao abrir. Se o texto saísse do fluxo, os ícones
 * mudariam de posição no meio da animação.
 *
 * No celular nada disso vale — lá o menu abre inteiro, por botão.
 */
const TEXTO_DO_MENU =
  "lg:opacity-0 lg:transition-opacity lg:group-data-[aberto=sim]:opacity-100 motion-reduce:lg:transition-none";

function matches(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Só o item mais específico fica ativo (/medicamentos/novo não acende /medicamentos).
 * Exportada porque a barra de baixo do celular acende pela mesma regra.
 */
export function activeHref(pathname: string, items: NavItem[]) {
  return items
    .filter((item) => matches(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

export function AppNav({
  items,
  badges = {},
}: {
  items: NavItem[];
  /** Avisos por endereço, como pedidos de liberação aguardando. */
  badges?: Record<string, number>;
}) {
  const pathname = usePathname();
  const current = activeHref(pathname, items);

  return (
    <nav aria-label="Principal" className="min-w-0">
      {/* Vertical também no celular: lá a lista vive dentro do menu que abre. */}
      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          if (item.availableInPhase) {
            return (
              <li key={item.href}>
                <span
                  aria-disabled="true"
                  title={`Disponível na fase ${item.availableInPhase}`}
                  className="flex h-11 cursor-not-allowed items-center gap-3 whitespace-nowrap lg:h-10 rounded-[var(--radius-panel)] px-3 text-sm text-rail-ink/35"
                >
                  <NavIcon name={item.icon} />
                  <span className={TEXTO_DO_MENU}>{item.label}</span>
                  <span className={cn("ml-auto hidden text-xs lg:inline", TEXTO_DO_MENU)}>
                    Fase {item.availableInPhase}
                  </span>
                </span>
              </li>
            );
          }

          const active = item.href === current;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-11 items-center gap-3 whitespace-nowrap rounded-[var(--radius-panel)] px-3 text-sm transition-colors lg:h-10",
                  active
                    ? "bg-rail-ink/10 font-semibold text-rail-ink"
                    : "text-rail-ink/75 hover:bg-rail-ink/5 hover:text-rail-ink",
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-2 left-0 w-1 bg-signal"
                  />
                )}
                <span className="relative shrink-0">
                  <NavIcon name={item.icon} />
                  {/*
                    Com o menu recolhido o número fica fora do corte, então o
                    aviso vira um ponto em cima do ícone. Sem ele, a T.I.
                    passaria o dia sem saber que há lote esperando decisão.
                  */}
                  {badges[item.href] ? (
                    <span
                      aria-hidden="true"
                      className="absolute -right-0.5 -top-0.5 hidden size-2 rounded-full bg-signal ring-2 ring-rail lg:block lg:group-data-[aberto=sim]:hidden"
                    />
                  ) : null}
                </span>
                <span className={TEXTO_DO_MENU}>{item.label}</span>
                {badges[item.href] ? (
                  <span
                    aria-label={`${badges[item.href]} aguardando`}
                    className={cn(
                      "tabular ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-signal px-1.5 text-xs font-bold text-ink",
                      TEXTO_DO_MENU,
                    )}
                  >
                    {badges[item.href]}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
