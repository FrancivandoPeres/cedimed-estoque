import Link from "next/link";
import type { MapCorridor } from "@/modules/warehouse/map-types";
import { mapUrl } from "@/modules/warehouse/map-url";
import { cn } from "@/lib/cn";

interface Crumb {
  label: string;
  href?: string;
}

/** Trilha de níveis do mapa: cada nível anterior é um link para "afastar o zoom". */
export function MapBreadcrumb({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Nível do mapa" className="mb-4">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={crumb.label} className="flex items-center gap-2">
              {crumb.href && !last ? (
                <Link href={crumb.href} className="text-steel underline-offset-4 hover:text-ink hover:underline">
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current={last ? "location" : undefined} className="font-semibold text-ink">
                  {crumb.label}
                </span>
              )}
              {!last && (
                <svg viewBox="0 0 16 16" className="size-3.5 text-steel/70" aria-hidden="true">
                  <path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                </svg>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Troca rápida de corredor sem voltar ao mapa geral. */
export function CorridorSwitcher({
  corridors,
  current,
}: {
  corridors: MapCorridor[];
  current: number;
}) {
  return (
    <nav aria-label="Corredores" className="flex flex-wrap gap-1.5">
      {corridors.map((corridor) => {
        const active = corridor.number === current;
        return (
          <Link
            key={corridor.id}
            href={mapUrl.corridor(corridor.number)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "tabular inline-flex h-9 items-center rounded-[var(--radius-panel)] border px-3 text-sm font-semibold",
              active
                ? "border-ink bg-ink text-on-ink"
                : "border-line bg-surface text-ink-soft hover:border-steel",
            )}
          >
            C{corridor.number}
          </Link>
        );
      })}
    </nav>
  );
}
