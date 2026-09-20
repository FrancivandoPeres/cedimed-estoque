"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { NavIcon } from "./nav-icon";
import type { NavItem } from "./navigation";

function matches(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Só o item mais específico fica ativo (/medicamentos/novo não acende /medicamentos). */
function activeHref(pathname: string, items: NavItem[]) {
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
      <ul className="flex gap-1 overflow-x-auto [scrollbar-width:none] lg:flex-col lg:overflow-visible">
        {items.map((item) => {
          if (item.availableInPhase) {
            return (
              <li key={item.href}>
                <span
                  aria-disabled="true"
                  title={`Disponível na fase ${item.availableInPhase}`}
                  className="flex h-10 cursor-not-allowed items-center gap-3 whitespace-nowrap rounded-[var(--radius-panel)] px-3 text-sm text-rail-ink/35"
                >
                  <NavIcon name={item.icon} />
                  <span>{item.label}</span>
                  <span className="ml-auto hidden text-xs lg:inline">Fase {item.availableInPhase}</span>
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
                  "relative flex h-10 items-center gap-3 whitespace-nowrap rounded-[var(--radius-panel)] px-3 text-sm transition-colors",
                  active
                    ? "bg-rail-ink/10 font-semibold text-rail-ink"
                    : "text-rail-ink/75 hover:bg-rail-ink/5 hover:text-rail-ink",
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 bottom-0 h-0.5 bg-signal lg:inset-x-auto lg:inset-y-2 lg:left-0 lg:h-auto lg:w-1"
                  />
                )}
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
                {badges[item.href] ? (
                  <span
                    aria-label={`${badges[item.href]} aguardando`}
                    className="tabular ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-signal px-1.5 text-xs font-bold text-ink"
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
